import type { Register, ThemeColors, ThemeSetArgs, ThemeSound, ThemeStyle } from 'claude-code'

import { makeColors } from './make-colors.js'
import { SCENE } from './scene.js'

// HelmOS Grid: a black glass console with cyan hairlines and glow, set in
// monospace, over a slow perspective grid. A dark-only look.

const CYAN = '#00e5ff'
const ICE = '#dcfbff'

const { theme, problems } = makeColors({
  label: 'HelmOS Grid',
  id: 'helmos-grid',
  only: 'dark',
  contrast: 'more',
  roles: { accent: CYAN, danger: '#ff3d5e', success: '#2bffa3', warning: '#ffb020', pro: '#8f9bff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#000000',
        'surface-1': '#020a0d',
        'surface-2': '#041116',
        'surface-3': '#07171d',
        'text-primary': ICE,
        'text-secondary': '#a3e4ec',
        'text-muted': '#6fb4be',
      },
      // The brightest stop is what the app's hairlines and borders are mixed from,
      // so a pale cyan here tints every divider in the app.
      stops: { 0: '#c2faff' },
    },
    git: {
      added: '#2bffa3',
      removed: '#ff3d5e',
      modified: CYAN,
      merged: '#8f9bff',
      closed: '#ff3d5e',
      conflicting: '#ffb020',
      draft: '#6fb4be',
    },
  },
})

// Message colors for any place that draws messages without `style`.
const colors: ThemeColors = {
  ...theme,
  inputs: {
    ...theme.inputs,
    dark: {
      ...theme.inputs.dark,
      'bg-user-message': '#00141a',
      'text-user-message': '#e6fdff',
      'bg-assistant-message': '#010507',
      'text-assistant-message': ICE,
    },
  },
}

// A frame for Claude's replies: a faint cyan hairline all round, with bright
// corner brackets, sliced so it fits a message of any size.
const BRACKET = 1.5
const replyFrame = {
  vector: {
    viewBox: 48,
    slice: 12,
    paths: [
      { d: 'M0 0H48V48H0Z', color: '#010507' },
      { d: 'M0.5 0.5H47.5V47.5H0.5Z', strokeWidth: 1, color: '#00e5ff47' },
      { d: 'M0.75 10V0.75H10', strokeWidth: BRACKET, color: CYAN },
      { d: 'M38 0.75H47.25V10', strokeWidth: BRACKET, color: CYAN },
      { d: 'M47.25 38V47.25H38', strokeWidth: BRACKET, color: CYAN },
      { d: 'M10 47.25H0.75V38', strokeWidth: BRACKET, color: CYAN },
    ],
  },
} as const

const STYLE: ThemeStyle = {
  Text: { fontFamily: ['mono'], fontSize: 14, lineHeight: 22, letterSpacing: 0.2 },
  Heading: { fontFamily: ['mono'], fontWeight: 'semibold', letterSpacing: 2, color: CYAN },
  UserMessage: {
    color: '#e6fdff',
    backgroundColor: '#00141a',
    borderColor: CYAN,
    borderWidth: 1,
    radius: 2,
    paddingX: 14,
    paddingY: 10,
    shadow: { blur: 14, color: '#00e5ff55' },
  },
  AssistantMessage: {
    color: ICE,
    backgroundColor: '#010507',
    fill: replyFrame,
    paddingX: 16,
    paddingY: 12,
    shadow: { blur: 18, color: '#00e5ff26' },
  },
  ToolUse: {
    color: '#7fe9f5',
    fontFamily: ['code'],
    backgroundColor: '#000a0d',
    borderColor: '#00e5ff59',
    borderWidth: 1,
    radius: 0,
    paddingX: 8,
  },
}

// Opt-in sound (the speaker button in the title bar): a low hum with soft
// synth blips. Quiet by design.
const SOUND: ThemeSound = {
  ambience: {
    layers: [
      { wave: 'sine', notes: ['A1', 'E2'], drone: true, gain: 0.12, filter: { type: 'lowpass', hz: 320 } },
      { wave: 'brown', drone: true, gain: 0.05, filter: { type: 'lowpass', hz: 500 } },
      { wave: 'sine', notes: ['E6', 'A6', 'B6'], scatter: 0.06, gain: 0.04, attack: 0.01, release: 0.6 },
    ],
    reverb: 0.3,
  },
  cues: {
    send: { layers: [{ wave: 'square', notes: ['A5'], glide: 7, gain: 0.12, release: 0.09, filter: { type: 'lowpass', hz: 2400 } }] },
    tool: { layers: [{ wave: 'sine', notes: ['E6'], gain: 0.08, release: 0.05 }] },
    done: { layers: [{ wave: 'triangle', notes: ['E5', 'B5'], step: 0.08, gain: 0.18, release: 0.25 }], reverb: 0.25 },
    ask: { layers: [{ wave: 'triangle', notes: ['B5', 'B5'], step: 0.12, gain: 0.16, release: 0.12 }] },
    error: { layers: [{ wave: 'saw', notes: ['E3', 'C3'], step: 0.12, gain: 0.12, release: 0.2, filter: { type: 'lowpass', hz: 900 } }] },
    compact: { layers: [{ wave: 'sine', notes: ['B5'], glide: -12, gain: 0.12, release: 0.4 }] },
  },
}

const BASE: ThemeSetArgs = {
  colors,
  overrideColorScheme: 'dark',
  backdrop: { scene: 'helmos-grid', glass: { blur: 12, tint: '#000000', opacity: 0.74 } },
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    // Each attempt drops the newest part a build may not know yet.
    const attempts: ThemeSetArgs[] = [
      { ...BASE, style: STYLE, sound: SOUND },
      { ...BASE, style: STYLE },
      BASE,
    ]

    for (const look of attempts) {
      try {
        const set = await $.theme.set(look)

        if (!set.isDrawn) {
          $.ui.log(`helmos-grid: ${set.reason}`)
        }
        break
      } catch (error) {
        $.ui.log(`helmos-grid: ${String(error)}`)
      }
    }

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== 'helmos-grid') {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)

    return <Svg source={SCENE} alt="A cyan perspective grid running to a glowing horizon" isInteractive />
  })
}
