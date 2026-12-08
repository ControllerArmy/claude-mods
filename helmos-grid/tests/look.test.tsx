import type { ThemeSetArgs } from 'claude-code'
import { expect, test } from 'claude-code/testing'

const BACKDROP = {
  plugin: 'helmos-grid',
  component: 'Backdrop',
  requestId: 'backdrop',
  props: {
    scene: 'helmos-grid',
    plugin: 'helmos-grid',
    glass: { blur: 12, tint: '#000000', opacity: 0.74 },
    overrideColorScheme: 'dark',
  },
} as const

test('session start sets the whole look in one call', async ($, on) => {
  const sets: ThemeSetArgs[] = []

  on('theme.set', (_, e) => {
    sets.push(e)

    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(sets.length).toBe(1)
  const look = sets[0]
  expect(look?.overrideColorScheme).toBe('dark')
  expect(look?.backdrop && 'scene' in look.backdrop ? look.backdrop.scene : undefined).toBe('helmos-grid')
  expect(look?.style?.Text?.fontFamily?.[0]).toBe('mono')
  expect(look?.colors?.inputs.dark?.['bg-user-message']).toBe('#00141a')
  expect(look?.sound).toBeDefined()
})

test('a build that refuses sound still gets the style', async ($, on) => {
  const sets: ThemeSetArgs[] = []

  on('theme.set', (_, e) => {
    if (e.sound !== undefined) {
      throw new Error('sound is not known to this build')
    }
    sets.push(e)

    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(sets.length).toBe(1)
  expect(sets[0]?.style).toBeDefined()
})

test('the grid draws as the backdrop on desktop and mobile', async $ => {
  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BACKDROP, surface })
    const svg = await ui.find({ type: 'Svg' })

    expect(svg).toBeDefined()
    await ui.unmount()
  }
})
