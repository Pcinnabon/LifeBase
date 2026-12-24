import { onlineManager } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CreatedInviteResponse, InvitedPerson } from '@/api/generated'
import { hideToast } from '@/components/toastStore'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'

afterEach(() => {
  onlineManager.setOnline(true)
  for (let id = 0; id < 50; id += 1) hideToast(id)
  vi.unstubAllGlobals()
})

const LIMIT = 2
const link = (id: string): CreatedInviteResponse => ({
  id,
  created_at: '2026-01-01T00:00:00Z',
  expires_at: '2026-01-08T12:00:00Z',
  token: id,
  url: `http://localhost:3000/invite/${id}`,
})
const page = (items: unknown[], total = items.length) =>
  json(200, { total, limit: 100, offset: 0, items })

/** An in-memory backend for links to LifeBase. */
function fakeAppInvites(
  ids: string[] = [],
  people: InvitedPerson[] = [],
  total?: number,
): FakeRoutes {
  let links = ids.map(link)
  return ({ method, path }) => {
    if (path.startsWith('/api/v1/app-invites/people'))
      return page(people, total)
    if (!path.startsWith('/api/v1/app-invites')) return undefined
    if (method === 'GET') return page(links)
    if (method === 'DELETE') {
      links = links.filter(({ id }) => !path.endsWith(id))
      return new Response(null, { status: 204 })
    }
    if (links.length >= LIMIT) {
      return json(409, { error: { code: 'invite_limit_reached' } })
    }
    const created = link(`new${links.length}`)
    links = [created, ...links]
    return json(201, created)
  }
}

function open(routes: FakeRoutes, path = '/profile/invite') {
  const calls = fakeApi(demoUser(), routes)
  return { calls, events: userEvent.setup(), ...renderRoute(path) }
}

describe('inviting to LifeBase', () => {
  it('is in the profile and gives a link that is shown once', async () => {
    const { events } = open(fakeAppInvites(), '/profile')
    await events.click(
      await screen.findByRole('link', { name: 'Invite to LifeBase' }),
    )
    expect(await screen.findByText('No active links')).toBeInTheDocument()
    expect(screen.getByText('Nobody yet')).toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'Create invite' }))
    const ready = within(
      await screen.findByRole('dialog', { name: 'Link ready' }),
    )
    expect(ready.getByLabelText('Link')).toHaveValue(
      'http://localhost:3000/invite/new0',
    )
    await events.click(ready.getByRole('button', { name: 'Done' }))
    expect(
      await screen.findByRole('button', { name: /Revoke/ }),
    ).toHaveTextContent('Until January 8')
  })

  it('stops at the limit until a link is revoked', async () => {
    const { events, calls } = open(fakeAppInvites(['one', 'two']))
    const create = await screen.findByRole('button', { name: 'Create invite' })
    await events.click(create)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '2 links are open, the most allowed.',
    )
    expect(create).toBeDisabled()

    await events.click(screen.getAllByRole('button', { name: /Revoke/ })[0])
    const question = within(await screen.findByRole('alertdialog'))
    await events.click(question.getByRole('button', { name: 'Revoke' }))
    expect(await screen.findByText('Invite revoked')).toBeInTheDocument()
    expect(create).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(calls).toContainEqual(
      expect.objectContaining({
        method: 'DELETE',
        path: '/api/v1/app-invites/one',
      }),
    )
  })

  it('shows who came, and says when that is not everyone', async () => {
    const leo: InvitedPerson = {
      display_name: 'Leo Marsh',
      username: 'leo_demo',
      default_avatar: null,
      avatar_url: null,
      joined_at: '2026-05-12T12:00:00Z',
    }
    open(fakeAppInvites([], [leo], 120))
    const row = await screen.findByText('Leo Marsh')
    expect(row).toHaveTextContent('@leo_demo · May 12, 2026')
    expect(screen.getByText('The latest is shown.')).toBeInTheDocument()
  })

  it('needs a network to create a link', async () => {
    open(fakeAppInvites())
    const create = await screen.findByRole('button', { name: 'Create invite' })
    onlineManager.setOnline(false)
    await waitFor(() => expect(create).toBeDisabled())
  })

  it('says when the links did not load', async () => {
    open(({ path }) =>
      path.startsWith('/api/v1/app-invites')
        ? json(403, { error: { code: 'internal_error' } })
        : undefined,
    )
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText('No active links')).not.toBeInTheDocument()
  })
})
