import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n, { resources } from '@/i18n'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'

afterEach(() => {
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
})

describe('WelcomePage', () => {
  it('is the public homepage: what LifeBase is, sign-in and the documents', async () => {
    fakeApi(null)
    const user = userEvent.setup()
    renderRoute('/welcome')

    expect(
      await screen.findByRole('link', { name: 'Sign in with Google' }),
    ).toHaveAttribute('href', '/api/v1/auth/google/start')
    expect(
      screen.getByRole('heading', { name: 'Everything you love in one place' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Share watchlists with friends')).toBeVisible()

    await user.click(screen.getByRole('link', { name: 'Terms of use' }))
    expect(
      screen.getByRole('heading', { name: 'Terms of use' }),
    ).toBeInTheDocument()
    // Back returns to where the document was opened from.
    await user.click(screen.getAllByRole('button', { name: 'Back' })[0])
    await user.click(
      await screen.findByRole('link', { name: 'Privacy Policy' }),
    )
    expect(
      screen.getByRole('heading', { name: 'Privacy policy' }),
    ).toBeInTheDocument()
  })

  it('says that the browser is on its way to Google and gives the button back', async () => {
    fakeApi(null)
    const user = userEvent.setup()
    renderRoute('/welcome')
    const link = await screen.findByRole('link', {
      name: 'Sign in with Google',
    })
    link.addEventListener('click', (event) => event.preventDefault())
    await user.click(link)
    expect(link).toHaveTextContent('Opening Google…')
    // The browser's "Back" shows the page as it was left.
    fireEvent(window, new Event('pageshow'))
    expect(link).toHaveTextContent('Sign in with Google')
  })

  it('waits for the network and checks it on request', async () => {
    fakeApi(null, ({ path }) =>
      path === '/api/v1/health' ? new Response('{}') : undefined,
    )
    const user = userEvent.setup()
    renderRoute('/welcome')
    await screen.findByRole('link', { name: 'Sign in with Google' })
    act(() => onlineManager.setOnline(false))
    expect(screen.getByRole('alert')).toHaveTextContent('Connect to sign in')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('link', { name: 'Sign in with Google' }),
    ).toBeInTheDocument()
  })

  it('explains why sign-in failed', async () => {
    fakeApi(null)
    renderRoute('/welcome?sign_in_error=registration_closed')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('errors.registration_closed'),
    )
    expect(
      screen.getByRole('link', { name: 'Use another account' }),
    ).toBeInTheDocument()
  })

  it('does not call a cancelled sign-in an error', async () => {
    fakeApi(null)
    renderRoute('/welcome?sign_in_error=sign_in_cancelled')
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Sign-in cancelled',
    )
    expect(
      screen.getByRole('link', { name: 'Sign in with Google' }),
    ).toBeInTheDocument()
  })

  it('shows a general message for an unknown code', async () => {
    fakeApi(null)
    renderRoute('/welcome?sign_in_error=something_new')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('errors.sign_in_failed'),
    )
  })

  it('switches the language before sign-in', async () => {
    fakeApi(null)
    const user = userEvent.setup()
    renderRoute('/welcome')
    await user.click(
      await screen.findByRole('button', { name: 'Language: English' }),
    )
    await user.click(
      screen.getByRole('button', {
        name: resources.ru.translation.language.native,
      }),
    )
    expect(i18n.language).toBe('ru')
    expect(
      screen.getByRole('link', {
        name: resources.ru.translation.auth.signInWithGoogle,
      }),
    ).toBeInTheDocument()
  })

  it('sends a signed-in user to the portal', async () => {
    fakeApi(demoUser())
    renderRoute('/welcome')
    expect(
      await screen.findByRole('heading', { name: 'Today' }),
    ).toBeInTheDocument()
  })
})
