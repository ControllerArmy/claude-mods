import type { ToolInfo } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { countdown, dayLabel, when } from '../hooks/calendar.js'

// 4:00 PM on Tuesday Dec 8 2026, Pacific time.
const NOW = Date.parse('2026-12-08T16:00:00-08:00')

const SERVER = 'a7bd3b5b-9447-4402-8d01-3063fce88ced'
const SCHOOL = 'school@group.calendar.google.com'
const HOLIDAYS = 'en.usa#holiday@group.v.calendar.google.com'
const FAMILY = 'family123@group.calendar.google.com'
const OTHER = 'other@example.com'

const CALENDAR_TOOL: ToolInfo = {
  name: `mcp__${SERVER}__list_events`,
  description: 'Returns events on the given calendar matching all specified constraints.',
  mcp: true,
}

const PRIMARY = {
  summary: 'me@example.com',
  timeZone: 'America/Los_Angeles',
  events: [
    {
      id: 'standup',
      summary: 'Standup',
      start: { dateTime: '2026-12-08T16:05:00-08:00' },
      end: { dateTime: '2026-12-08T16:20:00-08:00' },
      htmlLink: 'https://www.google.com/calendar/event?eid=standup',
    },
    {
      id: 'holiday',
      summary: 'Company holiday',
      start: { date: '2026-12-08' },
      end: { date: '2026-12-09' },
    },
    {
      id: 'declined',
      summary: 'Declined sync',
      start: { dateTime: '2026-12-08T16:25:00-08:00' },
      end: { dateTime: '2026-12-08T16:45:00-08:00' },
      attendees: [{ self: true, responseStatus: 'declined' }],
    },
    {
      id: 'haircut',
      summary: "Men's Haircut",
      location: 'Chop Shop Barber Co',
      start: { dateTime: '2026-12-09T16:15:00-08:00' },
      end: { dateTime: '2026-12-09T17:15:00-08:00' },
    },
  ],
}

// Another calendar, which writes its times in the zone it is asked for.
function school(timeZone: unknown) {
  const isLocal = timeZone === 'America/Los_Angeles'

  return {
    summary: 'School',
    timeZone: 'America/Los_Angeles',
    events: [
      {
        id: 'calc',
        summary: 'Calc',
        location: 'College Hall 126\n502 E Boone Ave',
        start: { dateTime: isLocal ? '2026-12-09T08:00:00-08:00' : '2026-12-09T16:00:00Z' },
        end: { dateTime: isLocal ? '2026-12-09T08:50:00-08:00' : '2026-12-09T16:50:00Z' },
      },
    ],
  }
}

// One event a calendar holds, in the Pacific zone the primary calendar names.
function single(id: string, title: string, start: string, end: string) {
  return {
    summary: id,
    timeZone: 'America/Los_Angeles',
    events: [{ id, summary: title, start: { dateTime: start }, end: { dateTime: end } }],
  }
}

const CALENDARS = {
  calendars: [
    { id: HOLIDAYS, summary: 'Holidays in United States' },
    { id: 'me@example.com', summary: 'me@example.com' },
    { id: SCHOOL, summary: 'School' },
    { id: FAMILY, summary: 'Family' },
    { id: OTHER, summary: OTHER },
  ],
}

const BAND = {
  plugin: 'calendar-bar',
  component: 'AbovePrompt',
  requestId: 'band',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 6,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 6 },
    view: {},
  },
} as const

type On = Parameters<TestBody>[1]
// What `shown` needs of a mounted drawing, on any surface.
type Mounted = { findAll: (query: { type?: string }) => Promise<readonly { type: string; text: string }[]> }

/** The bar's words as drawn, its links' labels among them, in order. */
async function shown(ui: Mounted): Promise<string> {
  const all = await ui.findAll({})

  return all
    .filter(one => one.type === 'Text' || one.type === 'Link')
    .map(one => one.text)
    .join('')
}
type Call = { server: string; tool: string; calendarId?: unknown; timeZone?: unknown }

function engine(on: On, calls: Call[], tools: ToolInfo[] = [CALENDAR_TOOL]) {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('tool.list', () => ({ value: tools }))
  on('mcp.call', (_, e) => {
    calls.push({ server: e.server, tool: e.tool, calendarId: e.args.calendarId, timeZone: e.args.timeZone })

    if (e.server !== SERVER) {
      throw new Error(`no server named ${e.server}`)
    }

    const reply =
      e.tool === 'list_calendars'
        ? CALENDARS
        : e.args.calendarId === SCHOOL
          ? school(e.args.timeZone)
          : e.args.calendarId === FAMILY
            ? single('dinner', 'Family dinner', '2026-12-10T18:00:00-08:00', '2026-12-10T19:00:00-08:00')
            : e.args.calendarId === OTHER
              ? single('call', "Other's call", '2026-12-09T18:00:00-08:00', '2026-12-09T18:30:00-08:00')
              : e.args.calendarId === undefined || e.args.calendarId === 'me@example.com'
                ? PRIMARY
                : { events: [] }

    return { value: { content: [{ type: 'text', text: JSON.stringify(reply) }], isError: false } }
  })
}

test('words for when an event starts', () => {
  expect(when('2026-12-08T16:05:00-08:00', NOW)).toBe('4:05 PM')
  expect(when('2026-12-09T09:00:00-08:00', NOW)).toBe('Tomorrow 9:00 AM')
  expect(when('2026-12-11T12:30:00-08:00', NOW)).toBe('Fri 12:30 PM')
  expect(dayLabel('2026-12-24T12:00:00-08:00', NOW)).toBe('Dec 24')
  expect(countdown('2026-12-08T16:05:00-08:00', NOW)).toBe('in 5m')
  expect(countdown('2026-12-08T19:00:00-08:00', NOW)).toBe('in 3h')
  expect(countdown('2026-12-08T19:10:00-08:00', NOW)).toBe('in 3h 10m')
  expect(countdown('2026-12-10T16:00:00-08:00', NOW)).toBe(null)
})

test('every calendar is read, in the primary calendar’s time zone', async ($, on) => {
  const calls: Call[] = []
  const clock = mock.clock(on, { now: NOW })
  engine(on, calls)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()

  const reads = calls.filter(call => call.tool === 'list_events')
  // The primary calendar is read once, though list_calendars names it too.
  expect(reads.map(call => call.calendarId ?? 'primary').sort()).toEqual(['primary', SCHOOL, FAMILY, OTHER].sort())
  expect(reads.find(call => call.calendarId === SCHOOL)?.timeZone).toBe('America/Los_Angeles')
  // Google's holiday calendar holds all-day events alone: not read.
  expect(calls.some(call => call.calendarId === HOLIDAYS)).toBe(false)
})

test('the bar sits in the strip above the prompt, on every surface', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on, [])

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()

  for (const surface of ['terminal', 'desktop', 'mobile', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    const words = await shown(ui)

    expect((await ui.find({ type: 'Link' }))?.text).toBe('Standup')
    expect(words).toContain('📅 Next Standup · 4:05 PM · in 5m')
    expect(words).not.toContain('Company holiday')
    expect(words).not.toContain('Declined')
    expect(await ui.find({ type: 'Button', key: 'refresh' })).toBeDefined()
    await ui.unmount()
  }
})

test('the bar steps aside while a survey holds the strip', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on, [])

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()

  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, hasSurvey: true }, surface: 'desktop' })

  expect(await ui.find({ type: 'Link' })).toBeUndefined()
  await ui.unmount()
})

test('an event on another calendar comes next when it is sooner', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on, [])

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()
  // Ten minutes on: Standup is under way, the declined sync is skipped, and
  // Calc at 8 AM on the School calendar beats the 4:15 PM haircut.
  await clock.advance(10 * 60_000)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const words = await shown(ui)

  expect(words).toContain('● Now Standup until 4:20 PM')
  expect(words).toContain('Next Calc · Tomorrow 8:00 AM')
  expect(words).not.toContain('Haircut')
  await ui.unmount()
})

test('with no calendar connected, the bar says how to get one', async ($, on) => {
  const calls: Call[] = []
  const clock = mock.clock(on, { now: NOW })
  engine(on, calls, [])

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()

  // It tried the usual connector name once, and it was not there.
  expect(calls.map(call => call.server)).toEqual(['claude.ai Google Calendar'])

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  expect(await shown(ui)).toContain('Connect Google Calendar')
  await ui.unmount()
})

test('/next-event lists what is coming up, from every calendar', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on, [])

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()

  const ran = await $.command.run({
    command: 'next-event',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

  expect(ran.text).toContain('4:05 PM: Standup')
  expect(ran.text).toContain('Tomorrow 8:00 AM: Calc @ College Hall 126')
  expect(ran.text).toContain("Tomorrow 4:15 PM: Men's Haircut @ Chop Shop Barber Co")
  expect(ran.text).not.toContain('Declined sync')
})

test(
  'calendars the setting names are left out, by name or id, in any case',
  { options: { skipCalendars: 'family, Other@Example.com' } },
  async ($, on) => {
    const calls: Call[] = []
    const clock = mock.clock(on, { now: NOW })
    engine(on, calls)

    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await clock.settle()

    const reads = calls.filter(call => call.tool === 'list_events')
    expect(reads.map(call => call.calendarId ?? 'primary').sort()).toEqual(['primary', SCHOOL].sort())

    const ran = await $.command.run({
      command: 'next-event',
      args: '',
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 100 },
    })

    expect(ran.text).toContain('Calc')
    expect(ran.text).not.toContain('Family dinner')
    expect(ran.text).not.toContain("Other's call")
  },
)

test('with no setting, every calendar shows up in /next-event', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on, [])

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()

  const ran = await $.command.run({
    command: 'next-event',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

  expect(ran.text).toContain("Tomorrow 6:00 PM: Other's call")
  expect(ran.text).toContain('Thu 6:00 PM: Family dinner')
})
