import { screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Section } from '@/api/generated'
import { resources } from '@/i18n'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'
import tokens from '../../design/tokens.json'
import { SECTIONS, watchlist, workouts } from './sections'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('registers each API section exactly once with a colour and translated copy', () => {
  expect(SECTIONS.map(({ id }) => id).sort()).toEqual(
    Object.values(Section).sort(),
  )
  for (const section of SECTIONS) {
    for (const theme of Object.values(tokens.themes)) {
      expect(theme.section).toHaveProperty(section.id)
    }
    for (const { translation } of Object.values(resources)) {
      for (const key of [
        section.title,
        section.summary,
        section.disabled,
        section.emptyTitle,
        section.emptyText,
      ]) {
        expect(translation).toHaveProperty(key, expect.stringMatching(/\S/))
      }
    }
  }
})

it('offers disabled sections without loading their personal data', async () => {
  const calls = fakeApi(demoUser({ enabled_sections: [watchlist.id] }))
  renderRoute('/sections')
  const summary = await screen.findByText(
    resources.en.translation.sections.watchlist.summary,
  )
  const card = summary.closest('a')
  expect(card).toHaveAttribute('href', watchlist.path)
  expect(card?.closest('[data-section]')).toHaveAttribute(
    'data-section',
    watchlist.id,
  )
  expect(
    screen.queryByText(resources.en.translation.sections.workouts.summary),
  ).toBeInTheDocument()
  expect(calls.some(({ path }) => path.includes('/workouts/today'))).toBe(false)
})

it('opens setup on the first visit to workouts', async () => {
  fakeApi(demoUser({ completed_section_setups: [] }))
  renderRoute(workouts.path)
  expect(
    await screen.findByRole('heading', {
      name: resources.en.translation.workouts.setup.title,
    }),
  ).toBeVisible()
})
