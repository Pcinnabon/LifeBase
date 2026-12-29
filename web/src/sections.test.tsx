import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { Section } from '@/api/generated'
import { resources } from '@/i18n'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { fakeWeights } from '@/test/fakeWeights'
import { renderRoute } from '@/test/render'
import tokens from '../../design/tokens.json'
import { health, SECTIONS, watchlist, workouts } from './sections'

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
      for (const key of [section.title, section.summary, section.disabled]) {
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

it('enables Health, opens the first weight and keeps the records when it is disabled', async () => {
  const calls = fakeApi(
    demoUser({ enabled_sections: [], completed_section_setups: [] }),
    fakeWeights(),
  )
  const events = userEvent.setup()
  const { router } = renderRoute('/sections')
  await events.click(
    await screen.findByRole('button', { name: 'Enable: Health' }),
  )
  expect(
    await screen.findByRole('heading', { name: 'First weigh-in' }),
  ).toBeInTheDocument()
  expect(router.state.location.pathname).toBe(health.path)

  await router.navigate('/sections')
  await events.click(
    await screen.findByRole('button', {
      name: 'Disable Health',
    }),
  )
  const dialog = within(await screen.findByRole('dialog'))
  expect(
    dialog.getByText(
      new RegExp(resources.en.translation.sections.health.disabled),
    ),
  ).toBeInTheDocument()
  await events.click(dialog.getByRole('button', { name: 'Disable' }))
  expect(
    await screen.findByRole('button', { name: 'Enable: Health' }),
  ).toBeInTheDocument()
  expect(
    calls
      .filter(({ method }) => method !== 'GET')
      .map(({ method, path, body }) => ({ method, path, body })),
  ).toEqual(
    [[health.id], []].map((enabled_sections) => ({
      method: 'PATCH',
      path: '/api/v1/auth/me',
      body: { enabled_sections },
    })),
  )
})

it('opens setup on the first visit to workouts', async () => {
  fakeApi(demoUser({ completed_section_setups: [] }))
  renderRoute(workouts.path)
  expect(
    await screen.findByRole('heading', {
      name: 'Where would you like to start?',
    }),
  ).toBeVisible()
})

it('marks a section on trial, enabled or not', async () => {
  fakeApi(demoUser({ enabled_sections: [] }))
  renderRoute('/sections')
  const { title } = resources.en.translation.sections.expenses
  const row = (await screen.findByText(title)).closest('[data-section]')
  expect(row).toHaveTextContent(`${title}${resources.en.translation.nav.trial}`)
  expect(screen.getAllByText(resources.en.translation.nav.trial)).toHaveLength(
    SECTIONS.filter(({ trial }) => trial).length,
  )
  // The button names the section alone.
  expect(
    screen.getByRole('button', { name: `Enable: ${title}` }),
  ).toBeInTheDocument()
})
