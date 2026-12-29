import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { InvitePreview } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { fakeWatchlists } from '@/test/fakeWatchlists'
import { renderRoute } from '@/test/render'
import { unreliable } from '@/test/unreliable'

afterEach(() => {
  vi.unstubAllGlobals()
})

function preview(changes: Partial<InvitePreview> = {}): InvitePreview {
  return {
    watchlist_id: '00000000-0000-4000-9000-0000000000aa',
    watchlist_name: 'Movie night',
    member_count: 2,
    inviter: {
      display_name: 'Demo Friend',
      username: 'demo_friend',
      default_avatar: null,
      avatar_url: null,
    },
    expires_at: '2026-01-08T00:00:00Z',
    already_member: false,
    ...changes,
  }
}

describe('the invite page', () => {
  it.each([
    ['a watchlist', { previews: { abc123: preview() } }],
    ['LifeBase', { appLinks: { abc123: 'demo_friend' } }],
  ])(
    'tells a visitor who invites them to %s and keeps the link through sign-in',
    async (_name, data) => {
      const calls = fakeApi(null, fakeWatchlists([], data))
      renderRoute('/invite/abc123')
      expect(
        await screen.findByText('@demo_friend invites you'),
      ).toBeInTheDocument()
      // What the watchlist is called is told after sign-in.
      expect(calls.map(({ path }) => path)).not.toContain(
        '/api/v1/invites/abc123',
      )
      expect(
        screen.getByRole('link', { name: 'Sign in with Google' }),
      ).toHaveAttribute('href', '/api/v1/auth/google/start?invite=abc123')
      const events = userEvent.setup()
      await events.click(screen.getByRole('link', { name: 'Privacy Policy' }))
      await events.click(screen.getAllByRole('button', { name: 'Back' })[0])
      expect(
        await screen.findByRole('link', { name: 'Sign in with Google' }),
      ).toHaveAttribute('href', '/api/v1/auth/google/start?invite=abc123')
    },
  )

  it('tells a visitor that a link does not work, and still lets them sign in', async () => {
    fakeApi(null)
    renderRoute('/invite/expired')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This invite link does not work',
    )
    expect(screen.queryByText(/invites you/)).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Sign in with Google' }),
    ).toBeInTheDocument()
  })

  it('tells a member that a link to LifeBase is for new people', async () => {
    const calls = fakeApi(
      demoUser(),
      fakeWatchlists([], {
        appLinks: { abc123: 'demo_friend', own: demoUser().username },
      }),
    )
    const events = userEvent.setup()
    const { unmount } = renderRoute('/invite/abc123')
    const name = 'You’re already in LifeBase'
    const dialog = await screen.findByRole('dialog', { name })
    expect(dialog).toHaveTextContent('@demo_friend invites you')
    expect(dialog).toHaveTextContent('The link still works')
    await events.click(within(dialog).getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls.filter(({ method }) => method !== 'GET')).toEqual([])
    unmount()

    renderRoute('/invite/own')
    expect(await screen.findByRole('dialog', { name })).not.toHaveTextContent(
      'invites you',
    )
  })

  // https://github.com/Pcinnabon/LifeBase/issues/372
  unreliable(
    'asks over Today who invites where, and joining says so',
    async () => {
      const calls = fakeApi(
        demoUser(),
        fakeWatchlists([], { previews: { abc123: preview() } }),
      )
      const events = userEvent.setup()
      const { router } = renderRoute('/invite/abc123')

      const dialog = await screen.findByRole('dialog', { name: 'Movie night' })
      expect(router.state.location.pathname).toBe('/')
      expect(dialog).toHaveTextContent('Demo Friend invites you to a watchlist')
      expect(dialog).toHaveTextContent('Members will see your name')

      await events.click(within(dialog).getByRole('button', { name: 'Join' }))
      expect(await screen.findByText('You joined Movie night')).toBeVisible()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(calls).toContainEqual({
        method: 'POST',
        path: '/api/v1/invites/abc123/accept',
        body: null,
      })
      // The profile is read again: joining enabled the watchlist section.
      expect(
        calls.filter((call) => call.path === '/api/v1/auth/me').length,
      ).toBeGreaterThan(1)
    },
  )

  it('leads a member to the watchlist', async () => {
    const invite = preview({ already_member: true, inviter: null })
    fakeApi(demoUser(), fakeWatchlists([], { previews: { abc123: invite } }))
    const events = userEvent.setup()
    const { router } = renderRoute('/invite/abc123')
    const dialog = await screen.findByRole('dialog', { name: 'Movie night' })
    expect(dialog).toHaveTextContent('You’re already a member')
    expect(
      within(dialog).queryByRole('button', { name: 'Join' }),
    ).not.toBeInTheDocument()
    await events.click(
      within(dialog).getByRole('button', { name: 'Open the list' }),
    )
    expect(router.state.location.pathname).toBe(
      `/watchlist/${invite.watchlist_id}`,
    )
  })

  it('explains a link that does not work', async () => {
    fakeApi(demoUser(), fakeWatchlists([]))
    const events = userEvent.setup()
    renderRoute('/invite/expired')
    expect(
      await screen.findByRole('dialog', { name: 'This invitation has ended' }),
    ).toHaveTextContent('Ask for a new one')
    await events.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('offers to try again when the invitation did not load', async () => {
    let broken = true
    const lists = fakeWatchlists([], { previews: { abc123: preview() } })
    fakeApi(demoUser(), (call) =>
      broken && call.path.startsWith('/api/v1/invites/')
        ? Response.json({ error: { code: 'internal_error' } }, { status: 500 })
        : lists(call),
    )
    const events = userEvent.setup()
    renderRoute('/invite/abc123')
    await screen.findByRole('dialog', { name: 'Could not load' })
    broken = false
    await events.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('dialog', { name: 'Movie night' }),
    ).toBeInTheDocument()
  })

  it('lets the person decline for now', async () => {
    fakeApi(demoUser(), fakeWatchlists([], { previews: { abc123: preview() } }))
    const events = userEvent.setup()
    const { router } = renderRoute('/invite/abc123')
    await events.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // It does not come back with a reload.
    expect(router.state.location.state).toBeNull()
  })

  it('waits until a new person has finished the first run', async () => {
    fakeApi(
      demoUser({ onboarding_completed_at: null }),
      fakeWatchlists([], { previews: { abc123: preview() } }),
    )
    const events = userEvent.setup()
    renderRoute('/invite/abc123')
    await events.click(await screen.findByRole('button', { name: 'Next' }))
    await events.click(screen.getByRole('button', { name: 'Next' }))
    await events.click(screen.getByRole('button', { name: 'Finish' }))
    await events.click(await screen.findByRole('link', { name: 'Today' }))
    expect(
      await screen.findByRole('dialog', { name: 'Movie night' }),
    ).toBeInTheDocument()
  })
})
