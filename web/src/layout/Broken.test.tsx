import { onlineManager } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBKeyRange, indexedDB } from 'fake-indexeddb'
import { get, set } from 'idb-keyval'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  resetSavedQueries,
  savedDataStorage,
  SAVED_DATA_KEY,
} from '@/api/persist'
import i18n from '@/i18n'
import { loadPages, PagesNotLoaded } from '@/lib/loadPages'
import { reloadPage } from '@/lib/reload'
import { offerUpdate, resetUpdateOffer } from '@/pwa/updateOffer'
import { demoUser, fakeApi, json } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'
import * as timeZone from '@/timezone/useDeviceTimeZone'
import { OUTBOX_KEY } from '@/workouts/outbox'
import { SiteBoundary } from './Broken'

vi.mock('@/lib/reload')

beforeEach(() => {
  vi.stubGlobal('indexedDB', indexedDB)
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
  // React and the router write every caught error to the console.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  onlineManager.setOnline(true)
  resetSavedQueries()
  resetUpdateOffer()
  vi.mocked(reloadPage).mockClear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The plan and the day's programs in a shape the pages do not know: drawing them throws. */
function breakToday(user = demoUser()) {
  fakeApi(user, ({ path }) =>
    path === '/api/v1/workouts/today'
      ? json(200, { date: '2026-03-04', programs: [{ old: true }] })
      : path.startsWith('/api/v1/plan/day')
        ? json(200, { old: true })
        : undefined,
  )
}

const reloadButton = () =>
  screen.findByRole('button', { name: 'Reload the page' })

describe('a page that throws', () => {
  it('gives way to our own page and leaves the menu in place', async () => {
    breakToday()
    const events = userEvent.setup()
    renderRoute('/')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This page broke',
    )
    expect(document.body).not.toHaveTextContent(/TypeError|undefined/)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Today')

    const [side] = screen.getAllByRole('navigation')
    await events.click(within(side).getByRole('link', { name: 'Profile' }))
    expect(await screen.findByText('@demo_user')).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps the bar and the cross of its section', async () => {
    breakToday()
    renderRoute('/workouts')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This page broke',
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Workouts',
    )
    expect(screen.getByRole('link', { name: 'Close section' })).toBeVisible()
  })

  it('speaks Russian', async () => {
    breakToday(demoUser({ locale: 'ru' }))
    await i18n.changeLanguage('ru')
    renderRoute('/')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('broken.title', { lng: 'ru' }),
    )
  })
})

describe('reloading a broken page', () => {
  it('forgets the saved server data, never the changes not sent yet', async () => {
    await savedDataStorage.setItem(SAVED_DATA_KEY, 'old data')
    await set(OUTBOX_KEY, 'a tick')
    breakToday()
    const events = userEvent.setup()
    renderRoute('/')
    await events.click(await reloadButton())
    await waitFor(() => expect(reloadPage).toHaveBeenCalledOnce())
    expect(await get(SAVED_DATA_KEY)).toBeUndefined()
    expect(await get(OUTBOX_KEY)).toBe('a tick')
    // A late save must not bring the data back before the page is loaded again.
    await savedDataStorage.setItem(SAVED_DATA_KEY, 'old data')
    expect(await get(SAVED_DATA_KEY)).toBeUndefined()
  })

  it('keeps the saved data offline: there is nothing to replace it with', async () => {
    await savedDataStorage.setItem(SAVED_DATA_KEY, 'old data')
    breakToday()
    const events = userEvent.setup()
    renderRoute('/')
    const button = await reloadButton()
    onlineManager.setOnline(false)
    expect(
      await screen.findByText(/try again once you’re back online/),
    ).toBeVisible()
    await events.click(button)
    await waitFor(() => expect(reloadPage).toHaveBeenCalledOnce())
    expect(await get(SAVED_DATA_KEY)).toBe('old data')
  })

  it('starts a new version that waits', async () => {
    const apply = vi.fn()
    offerUpdate(apply)
    breakToday()
    const events = userEvent.setup()
    renderRoute('/')
    await events.click(await reloadButton())
    await waitFor(() => expect(apply).toHaveBeenCalledOnce())
    expect(reloadPage).not.toHaveBeenCalled()
  })
})

describe('the frame of the website', () => {
  it('has a page of its own when it throws', async () => {
    vi.spyOn(timeZone, 'useDeviceTimeZone').mockImplementation(() => {
      throw new Error('frame')
    })
    fakeApi(demoUser())
    renderRoute('/')
    expect(await screen.findByRole('alert')).toHaveTextContent('LifeBase broke')
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('catches what the router cannot', () => {
    function Throws(): never {
      throw new Error('outside')
    }
    render(
      <SiteBoundary>
        <Throws />
      </SiteBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('LifeBase broke')
  })
})

describe('the pages of a section', () => {
  it('are told apart from a mistake in them when they do not load', async () => {
    const cause = new TypeError('Failed to fetch')
    await expect(loadPages(Promise.reject(cause))).rejects.toEqual(
      new PagesNotLoaded(cause),
    )
    await expect(loadPages(Promise.resolve('pages'))).resolves.toBe('pages')
  })
})
