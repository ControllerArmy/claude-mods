/** One timed event, as the bar keeps it. */
export type CalEvent = {
  id: string
  title: string
  /** ISO 8601 with the calendar's UTC offset, as Google wrote it. */
  start: string
  end: string
  location: string | null
  link: string | null
}

/** What the last fetch brought back. */
export type Feed = {
  /** Timed events from now to a week out, earliest first. */
  events: CalEvent[]
  /** When the last fetch landed, or null before the first. */
  fetchedAt: number | null
  /** `no-calendar` when no Google Calendar connector is found, else why the last fetch failed. */
  problem: string | null
}

declare module 'claude-code' {
  interface PluginState {
    'calendar-bar': { feed: Shaped<Feed>; now: number }
  }
}
