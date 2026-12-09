# Calendar Bar

A status bar in Claude Code that shows your next Google Calendar event, with a live countdown.

```
📅 Next  Men's Haircut · Tomorrow 4:15 PM · Chop Shop Barber Co   ↻
● Now  Baja  until 7:30 PM  │  Next  Men's Haircut · Tomorrow 4:15 PM   ↻
```

- **Where it shows**: the strip directly above the prompt box, in the desktop app's Code tab, the terminal, VS Code and the mobile app. Claude Code gives mods no slot at the top of the window (in the desktop app a floating item can rise only about 14 rows above the prompt), so this is the bar's spot.
- **What it shows**: the next timed event in the coming 7 days from **every calendar on your Google account** (School, Family, shared ones), with its day, time, a countdown under 24 hours, and its location when there's room. Times are in your main calendar's time zone. While an event is under way it shows **Now** (and when it ends) beside **Next**.
- **Colors**: the label turns amber 10 minutes before an event starts and green while one is under way.
- **Click** the event title to open it in Google Calendar. Click **↻** to refresh right away.
- **`/next-event`** refreshes the bar and lists your next five events.

It skips all-day events, cancelled events, events you declined, and Google's own read-only calendars such as holidays.

## Setup

It needs the **Google Calendar connector** turned on for your Claude account. It finds the connector by itself and uses it with the sign-in Claude already holds: no API key or extra login. If the connector isn't on, the bar says so.

It checks your calendar every 5 minutes and updates the countdown every 30 seconds.

## Skip calendars

To leave calendars out, set **Calendars to skip** (`skipCalendars`): their names as Google Calendar shows them, or their calendar ids, separated by commas. Case doesn't matter. In a terminal session it's a row in `/config`; you can also set it in `~/.claude/settings.json`:

```json
{
  "pluginConfigs": {
    "calendar-bar@helm-mods": {
      "options": { "skipCalendars": "Family, someone@example.com" }
    }
  }
}
```

The change applies the next time the plugin loads (`/reload-plugins`, or a new session).

## Turn it off

Disable the plugin, or collapse the band with its `[-]`.
