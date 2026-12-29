import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { demoUser, fakeApi, type FakeRoutes } from './fakeApi'
import { fakeExpenses, sampleExpenses, type FakeExpenses } from './fakeExpenses'
import { combine } from './fakePrograms'
import { renderRoute } from './render'

/** A page of the section with the fake API under it. What the member copies is in
 * `copied`; `before` answers instead of the fake API. */
export function openExpenses(
  path: string,
  changes: Partial<FakeExpenses> = {},
  {
    user = demoUser(),
    before,
  }: { user?: ReturnType<typeof demoUser>; before?: FakeRoutes } = {},
) {
  // The day of the fake data; `vi.useRealTimers` puts the clock back.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:00:00Z') })
  const data = { ...sampleExpenses(), ...changes }
  const routes = fakeExpenses(data)
  const calls = fakeApi(user, before ? combine(before, routes) : routes)
  const events = userEvent.setup({ applyAccept: false })
  const copied: string[] = []
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation((text) => {
    copied.push(text)
    return Promise.resolve()
  })
  return { data, calls, events, copied, ...renderRoute(path) }
}

export type Calls = ReturnType<typeof fakeApi>

/** What the page has changed, in the order it did. */
export const changesOf = (calls: Calls) =>
  calls.filter(({ method }) => method !== 'GET')
export const requestsOf = (calls: Calls) =>
  changesOf(calls).map(({ method, path }) => `${method} ${path}`)

/** The fields of the last file that was sent. */
export function lastForm(): Record<string, FormDataEntryValue> {
  const bodies = vi.mocked(fetch).mock.calls.map(([, init]) => init?.body)
  const form = bodies.findLast((body) => body instanceof FormData)
  return Object.fromEntries(form ?? [])
}

export const button = (name: string | RegExp) =>
  screen.getByRole('button', { name })
export const findButton = (name: string | RegExp) =>
  screen.findByRole('button', { name })
export const findLink = (name: string | RegExp) =>
  screen.findByRole('link', { name })
export const findTitle = (name: string | RegExp) =>
  screen.findByRole('heading', { name })
/** The browser's file chooser behind a button. */
export const picker = (label: string) =>
  screen.getByLabelText<HTMLInputElement>(label, { selector: 'input' })
