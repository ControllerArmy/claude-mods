import type { McpToolResult } from 'claude-code'

import type { CalEvent, Feed } from '../types'

// Pure helpers: reading the Google Calendar connector's reply, and saying
// when an event is in words. Times are read in the offset Google wrote them
// in (the calendar's own time zone), so no time-zone database is needed.

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY_MS = 86_400_000

type RawEvent = {
  id?: string
  summary?: string
  status?: string
  eventType?: string
  location?: string
  htmlLink?: string
  start?: { dateTime?: string; date?: string }
  end?: { dateTime?: string; date?: string }
  attendees?: { self?: boolean; responseStatus?: string }[]
}

type Parts = { y: number; mo: number; d: number; h: number; mi: number; offsetMin: number }

const ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|([+-])(\d{2}):?(\d{2}))$/

export function partsOf(iso: string): Parts | null {
  const m = ISO.exec(iso)

  if (m === null) {
    return null
  }

  const offsetMin = m[6] === 'Z' ? 0 : (m[7] === '-' ? -1 : 1) * (Number(m[8]) * 60 + Number(m[9]))

  return {
    y: Number(m[1]),
    mo: Number(m[2]),
    d: Number(m[3]),
    h: Number(m[4]),
    mi: Number(m[5]),
    offsetMin,
  }
}

/** The connector's reply as data: its structured content, else the JSON in its first text block. */
export function readReply(result: McpToolResult): unknown {
  if (result.structuredContent !== undefined && result.structuredContent !== null) {
    return result.structuredContent
  }

  const text = firstText(result)

  return text === null ? {} : JSON.parse(text)
}

export function firstText(result: McpToolResult): string | null {
  const block = result.content.find(one => one.type === 'text' && typeof one.text === 'string')

  return block?.text ?? null
}

/**
 * The timed events of a `list_events` reply, earliest first. All-day events,
 * cancelled ones and ones you declined are left out.
 */
export function toEvents(reply: unknown): CalEvent[] {
  const list = (reply as { events?: unknown } | null)?.events

  if (!Array.isArray(list)) {
    return []
  }

  const events: CalEvent[] = []

  for (const item of list as RawEvent[]) {
    const start = item?.start?.dateTime
    const end = item?.end?.dateTime

    if (start === undefined || end === undefined || partsOf(start) === null || partsOf(end) === null) {
      continue
    }
    if (item.status === 'cancelled' || item.eventType === 'WORKING_LOCATION') {
      continue
    }
    if (item.attendees?.some(one => one.self === true && one.responseStatus === 'declined')) {
      continue
    }

    events.push({
      id: item.id ?? `${start}|${item.summary ?? ''}`,
      title: item.summary?.trim() || '(No title)',
      start,
      end,
      // A location can run several lines (a room, then a street address).
      location: item.location?.split('\n')[0]?.trim() || null,
      link: item.htmlLink ?? null,
    })
  }

  return events.sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
}

export type Glance = {
  /** The event under way now (the latest to start, if several overlap). */
  current: CalEvent | null
  /** The first event that starts after now. */
  next: CalEvent | null
  /** How many more start at the same moment as `next`. */
  alsoAtNext: number
}

export function glance(events: readonly CalEvent[], now: number): Glance {
  let current: CalEvent | null = null

  for (const one of events) {
    if (Date.parse(one.start) <= now && now < Date.parse(one.end)) {
      current = one
    }
  }

  const upcoming = events.filter(one => Date.parse(one.start) > now)
  const next = upcoming[0] ?? null
  const alsoAtNext = next === null ? 0 : upcoming.filter(one => Date.parse(one.start) === Date.parse(next.start)).length - 1

  return { current, next, alsoAtNext }
}

/** `4:15 PM`, as the calendar's clock reads. */
export function clockTime(iso: string): string {
  const p = partsOf(iso)

  if (p === null) {
    return ''
  }

  return `${p.h % 12 || 12}:${String(p.mi).padStart(2, '0')} ${p.h < 12 ? 'AM' : 'PM'}`
}

/** `Today`, `Tomorrow`, a weekday within the week, else `Dec 18`. */
export function dayLabel(iso: string, now: number): string {
  const p = partsOf(iso)

  if (p === null) {
    return ''
  }

  const here = new Date(now + p.offsetMin * 60_000)
  const today = Date.UTC(here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate())
  const day = Date.UTC(p.y, p.mo - 1, p.d)
  const days = Math.round((day - today) / DAY_MS)

  if (days === 0) {
    return 'Today'
  }
  if (days === 1) {
    return 'Tomorrow'
  }
  if (days > 1 && days < 7) {
    return WEEKDAYS[new Date(day).getUTCDay()] ?? ''
  }

  return `${MONTHS[p.mo - 1] ?? ''} ${p.d}`
}

/** `4:15 PM` today, else `Tomorrow 4:15 PM`, `Wed 4:15 PM` or `Dec 18 4:15 PM`. */
export function when(iso: string, now: number): string {
  const day = dayLabel(iso, now)

  return day === 'Today' ? clockTime(iso) : `${day} ${clockTime(iso)}`
}

/** Whole minutes from now until `iso`, rounded up. */
export function minutesUntil(iso: string, now: number): number {
  return Math.ceil((Date.parse(iso) - now) / 60_000)
}

/** `in 25m`, `in 3h 10m`, `now`; null a day or more out. */
export function countdown(iso: string, now: number): string | null {
  const minutes = minutesUntil(iso, now)

  if (minutes <= 0) {
    return 'now'
  }
  if (minutes < 60) {
    return `in ${minutes}m`
  }
  if (minutes < 24 * 60) {
    const h = Math.floor(minutes / 60)
    const m = minutes % 60

    return m === 0 ? `in ${h}h` : `in ${h}h ${m}m`
  }

  return null
}

/** Cuts a title to `max` characters with an ellipsis. */
export function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`
}

/** The time zone a `list_events` reply was written in, if it says. */
export function replyTimeZone(reply: unknown): string | null {
  const zone = (reply as { timeZone?: unknown } | null)?.timeZone

  return typeof zone === 'string' && zone !== '' ? zone : null
}

/** One calendar on the account: its id, and the name Google Calendar shows for it. */
export type CalendarRef = { id: string; name: string }

/**
 * The calendars of a `list_calendars` reply worth reading: every one but
 * Google's own read-only ones (holidays and the like, all-day events alone).
 */
export function calendarsOf(reply: unknown): CalendarRef[] {
  const list = (reply as { calendars?: unknown } | null)?.calendars

  if (!Array.isArray(list)) {
    return []
  }

  const calendars: CalendarRef[] = []

  for (const one of list as { id?: unknown; summary?: unknown }[]) {
    const id = one?.id

    if (typeof id !== 'string' || id === '' || id.endsWith('@group.v.calendar.google.com')) {
      continue
    }

    calendars.push({ id, name: typeof one.summary === 'string' ? one.summary : id })
  }

  return calendars
}

/** The `skipCalendars` setting as a list: names or ids, split on commas, any case. */
export function skipListOf(setting: unknown): string[] {
  if (typeof setting !== 'string') {
    return []
  }

  return setting
    .split(',')
    .map(one => one.trim().toLowerCase())
    .filter(one => one !== '')
}

/** Whether the setting names this calendar, by its id or its name. */
export function isSkipped(calendar: CalendarRef, skip: readonly string[]): boolean {
  return skip.includes(calendar.id.toLowerCase()) || skip.includes(calendar.name.toLowerCase())
}

/** Events from several calendars as one list, earliest first; the same event on two calendars once. */
export function mergeEvents(lists: readonly CalEvent[][]): CalEvent[] {
  const seen = new Set<string>()
  const merged: CalEvent[] = []

  for (const one of lists.flat()) {
    const key = `${one.id}|${Date.parse(one.start)}`

    if (!seen.has(key)) {
      seen.add(key)
      merged.push(one)
    }
  }

  return merged.sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
}

export const NO_CALENDAR = 'no-calendar'
const SOON_MINUTES = 10

/** One run of the bar's text: its words, and how it is drawn. */
export type Seg = {
  text: string
  tone?: 'accent' | 'warning' | 'success' | 'dim'
  isBold?: boolean
  /** The event's page in Google Calendar, where the surface can draw a link. */
  link?: string
}

/** What the bar says, as runs of text; every placement draws the same. */
export function barLine(feed: Feed, now: number, titleRoom: number): Seg[] {
  if (feed.problem === NO_CALENDAR) {
    return [{ text: '📅 Connect Google Calendar to see your next event here', tone: 'dim' }]
  }
  if (feed.fetchedAt === null) {
    const words = feed.problem === null ? 'Loading your calendar…' : `Calendar unavailable: ${feed.problem}`

    return [{ text: `📅 ${words}`, tone: 'dim' }]
  }

  const { current, next, alsoAtNext } = glance(feed.events, now)
  const stale = feed.problem === null ? '' : ' · offline'

  if (current === null && next === null) {
    return [{ text: `📅 Nothing on your calendar for the next 7 days${stale}`, tone: 'dim' }]
  }

  const line: Seg[] = []
  const title = (one: CalEvent): Seg => ({
    text: clip(one.title, titleRoom),
    isBold: true,
    ...(one.link === null ? {} : { link: one.link }),
  })

  if (current !== null) {
    line.push(
      { text: '● Now ', tone: 'success', isBold: true },
      title(current),
      { text: ` until ${clockTime(current.end)}`, tone: 'dim' },
    )
    if (next !== null) {
      line.push({ text: '  │  ', tone: 'dim' })
    }
  }

  if (next !== null) {
    const isSoon = minutesUntil(next.start, now) <= SOON_MINUTES
    const details = [
      when(next.start, now),
      countdown(next.start, now),
      current === null && next.location !== null ? clip(next.location, 32) : null,
    ].filter((part): part is string => part !== null && part !== '')

    line.push(
      { text: current === null ? '📅 Next ' : 'Next ', tone: isSoon ? 'warning' : 'accent', isBold: true },
      title(next),
      { text: `${alsoAtNext > 0 ? ` (+${alsoAtNext})` : ''} · ${details.join(' · ')}`, tone: isSoon ? 'warning' : 'dim' },
    )
  }

  if (stale !== '') {
    line.push({ text: stale, tone: 'dim' })
  }

  return line
}
