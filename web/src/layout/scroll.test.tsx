import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** jsdom does not scroll: the window only remembers where it was asked to go. */
function scrollableWindow() {
  let place = 0
  vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => place)
  vi.stubGlobal('scrollTo', (_x: number, y: number) => {
    place = y
  })
  return { to: (y: number) => (place = y), at: () => place }
}

it('opens every page at its top and returns to the old place on Back', async () => {
  const scroll = scrollableWindow()
  const program = demoProgram()
  fakeApi(demoUser(), combine(fakePrograms([program]), fakeWorkouts([])))
  const { router } = renderRoute('/workouts/programs')
  const row = await screen.findByRole('link', { name: /^Home basics/ })
  scroll.to(640)

  await userEvent.click(row)
  expect(await screen.findByRole('heading', { name: '0 of 12' })).toBeVisible()
  expect(scroll.at()).toBe(0)
  scroll.to(300)

  await act(() => router.navigate(-1))
  await screen.findByRole('link', { name: /^Home basics/ })
  await waitFor(() => expect(scroll.at()).toBe(640))
  // A sideways step of the same page (its archive, a day) leaves the page where it is.
  await act(() =>
    router.navigate('?archive', { replace: true, preventScrollReset: true }),
  )
  expect(scroll.at()).toBe(640)
})
