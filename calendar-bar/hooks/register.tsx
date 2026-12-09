import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, TextProps } from 'claude-code'

import type { CalEvent, Feed } from '../types'
import {
  NO_CALENDAR,
  barLine,
  calendarsOf,
  clip,
  clockTime,
  firstText,
  glance,
  isSkipped,
  mergeEvents,
  readReply,
  replyTimeZone,
  skipListOf,
  toEvents,
  when,
} from './calendar.js'
import type { Seg } from './calendar.js'

// Calendar bar: your next Google Calendar event, in the strip directly above
// the prompt. It reads every calendar on your Google account (but the ones the
// `skipCalendars` setting names) through the Google Calendar connector the
// session already has, every five minutes, and redraws the countdown on a tick.

const REFRESH_MS = 5 * 60_000
const TICK_MS = 30_000
// Tried when no connected tool looks like a calendar: the connector's name in a
// terminal session.
const FALLBACK_SERVER = 'claude.ai Google Calendar'
const LIST_ARGS = { orderBy: 'startTime', pageSize: 25 }

const EMPTY: Feed = { events: [], fetchedAt: null, problem: null }
// Change the tag when Feed's fields change: it declines what an earlier
// version stored, which outlives a reload.
const feed = atom({ plugin: 'calendar-bar', key: 'feed' } as const, EMPTY, { shape: 'feed-1' })
const clock = atom({ plugin: 'calendar-bar', key: 'now' } as const, 0)

type Candidate = { name: string; isListed: boolean }

// The server that answered last; looked for again after a failure. Module
// variables start over on a reload, which only means one more look.
let server: string | null = null
let inFlight: Promise<void> | null = null
// The `skipCalendars` setting, lower-cased; set as the module registers.
let skip: string[] = []

function reasonOf(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)

  return clip(text.split('\n')[0]?.trim() || 'unknown error', 80)
}

async function candidates($: EngineInterface): Promise<Candidate[]> {
  if (server !== null) {
    return [{ name: server, isListed: true }]
  }

  let listed: string[] = []

  try {
    const tools = await $.tool.list()
    const calendars = tools.filter(
      tool =>
        tool.mcp &&
        tool.name.startsWith('mcp__') &&
        tool.name.endsWith('__list_events') &&
        /calendar/i.test(`${tool.name} ${tool.description}`),
    )
    calendars.sort((a, b) => Number(/google/i.test(b.name)) - Number(/google/i.test(a.name)))
    listed = calendars.map(tool => tool.name.slice('mcp__'.length, -'__list_events'.length))
  } catch {
    // Fall through to the usual name.
  }

  return [...listed.map(name => ({ name, isListed: true })), { name: FALLBACK_SERVER, isListed: false }]
}

/**
 * The other calendars' events, each read in the primary calendar's time zone
 * so every time on the bar is local. A calendar that fails is left out.
 */
async function otherCalendars(
  $: EngineInterface,
  name: string,
  timeZone: string | null,
  primaryId: string | null,
): Promise<CalEvent[][]> {
  let ids: string[] = []

  try {
    const listed = await $.mcp.call(name, 'list_calendars', {})
    const calendars = listed.isError ? [] : calendarsOf(readReply(listed))
    ids = calendars.filter(one => one.id !== primaryId && !isSkipped(one, skip)).map(one => one.id)
  } catch (error) {
    $.ui.log(`calendar-bar: couldn't list your calendars: ${reasonOf(error)}`)
  }

  return Promise.all(
    ids.map(async calendarId => {
      try {
        const args = timeZone === null ? { ...LIST_ARGS, calendarId } : { ...LIST_ARGS, calendarId, timeZone }
        const result = await $.mcp.call(name, 'list_events', args)

        return result.isError ? [] : toEvents(readReply(result))
      } catch {
        return []
      }
    }),
  )
}

async function fetchFeed($: EngineInterface): Promise<void> {
  let problem = NO_CALENDAR

  for (const candidate of await candidates($)) {
    try {
      // The primary calendar first: its reply names the time zone to read the rest in.
      const result = await $.mcp.call(candidate.name, 'list_events', LIST_ARGS)

      if (result.isError) {
        problem = clip(firstText(result) ?? 'the calendar refused the request', 80)
        continue
      }

      const reply = readReply(result)
      // A primary calendar's reply is titled with its id, unless renamed.
      const summary = (reply as { summary?: unknown } | null)?.summary
      const primaryId = typeof summary === 'string' ? summary : null
      const others = await otherCalendars($, candidate.name, replyTimeZone(reply), primaryId)
      const primary = primaryId !== null && isSkipped({ id: primaryId, name: primaryId }, skip) ? [] : toEvents(reply)
      const events = mergeEvents([primary, ...others])
      const fetchedAt = await $.clock.now()
      server = candidate.name
      await update($, feed, () => ({ events, fetchedAt, problem: null }))
      await update($, clock, () => fetchedAt)

      return
    } catch (error) {
      // A name that was never listed and fails is simply not there.
      if (candidate.isListed) {
        problem = reasonOf(error)
      }
    }
  }

  server = null
  await update($, feed, old => ({ ...old, problem }))
}

function refresh($: EngineInterface): Promise<void> {
  inFlight ??= fetchFeed($)
    .catch(error => $.ui.log(`calendar-bar: ${reasonOf(error)}`))
    .finally(() => {
      inFlight = null
    })

  return inFlight
}

async function tick($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  await update($, clock, () => now)
}

async function lineFor($: EngineInterface, titleRoom: number): Promise<Seg[]> {
  const state = await read($, feed)
  const now = (await read($, clock)) || (await $.clock.now())

  return barLine(state, now, titleRoom)
}

function toneProps(seg: Seg): TextProps {
  const look: TextProps = seg.isBold === true ? { weight: 'semibold' } : {}

  if (seg.tone === 'dim') {
    return { ...look, dimColor: true }
  }
  if (seg.tone === 'accent') {
    return { ...look, color: 'claude' }
  }
  if (seg.tone !== undefined) {
    return { ...look, color: seg.tone }
  }

  return look
}

export const register: Register = (on, options) => {
  skip = skipListOf(options.skipCalendars)

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'next-event',
      description: 'Refresh the calendar bar and list your next events',
    })
    void tick($)
    void refresh($)
    $.clock.every(REFRESH_MS, () => void refresh($))
    $.clock.every(TICK_MS, () => void tick($))

    return next(e)
  })

  on('command.run', { command: 'next-event' }, async $ => {
    await refresh($)
    const { events, problem } = await read($, feed)
    const now = await $.clock.now()

    if (problem === NO_CALENDAR) {
      return { text: 'No Google Calendar connector found. Connect Google Calendar, then run /next-event again.' }
    }
    if (problem !== null && events.length === 0) {
      return { text: `Couldn't load your calendar: ${problem}` }
    }

    const { current } = glance(events, now)
    const upcoming = events.filter(one => Date.parse(one.start) > now).slice(0, 5)
    const lines: string[] = []

    if (current !== null) {
      lines.push(`- Now: ${current.title} (until ${clockTime(current.end)})`)
    }
    for (const one of upcoming) {
      const place = one.location === null ? '' : ` @ ${one.location}`
      lines.push(`- ${when(one.start, now)}: ${one.title}${place}`)
    }

    if (lines.length === 0) {
      return { text: 'Nothing on your calendar for the next 7 days.' }
    }

    return { text: `Next on your calendar:\n${lines.join('\n')}` }
  })

  // The bar itself: one row in the band directly above the prompt, on every
  // surface. It steps aside while a survey holds the band.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    const { Box, Button, Link, Text } = $.ui.resolve(e)
    const line = await lineFor($, Math.max(12, Math.floor(e.props.bodyColumns / 3)))

    return (
      <Box flexDirection="row">
        {line.map(seg =>
          seg.link === undefined ? (
            <Text {...toneProps(seg)} wrap="truncate-end">
              {seg.text}
            </Text>
          ) : (
            <Link href={seg.link} label={seg.text} />
          ),
        )}
        <Text> </Text>
        <Button key="refresh" label="↻" plain onPress={() => refresh($)} />
      </Box>
    )
  })
}
