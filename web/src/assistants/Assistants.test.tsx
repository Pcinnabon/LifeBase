import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistantConnectionResponse, UserResponse } from '@/api/generated'
import { hideToast } from '@/components/toastStore'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'
import { waitingRequest } from './pending'

beforeEach(() => sessionStorage.clear())
afterEach(() => {
  for (let id = 0; id < 50; id += 1) hideToast(id)
  vi.unstubAllGlobals()
})

const ADDRESS = 'https://lifebase.example.test/mcp'
const claude: AssistantConnectionResponse = {
  id: 'one',
  name: 'Claude',
  kind: 'link',
  permissions: ['expenses:read', 'expenses:write'],
  created_at: '2026-12-01T10:00:00Z',
  last_used_at: '2026-12-20T10:00:00Z',
  expires_at: '2027-02-20T10:00:00Z',
}
const page = (items: unknown[]) => ({
  items,
  total: items.length,
  limit: 100,
  offset: 0,
})

function fakeAssistants(
  connections: AssistantConnectionResponse[] = [],
): FakeRoutes {
  let mine = connections
  return ({ method, path, body }) => {
    if (path.includes('/actions')) {
      return json(
        200,
        page([
          {
            id: 'a1',
            created_at: '2026-12-20T10:00:00Z',
            operation: 'add_expense_receipts',
            status_code: 201,
          },
          {
            id: 'a2',
            created_at: '2026-12-20T09:00:00Z',
            operation: 'something_new',
            status_code: 403,
          },
        ]),
      )
    }
    if (path.startsWith('/api/v1/assistant/connections')) {
      if (method === 'GET')
        return json(200, { ...page(mine), address: ADDRESS })
      if (method === 'DELETE') {
        mine = []
        return new Response(null, { status: 204 })
      }
      const connection = {
        ...claude,
        id: 'two',
        name: 'Claude Code',
        kind: 'key' as const,
      }
      mine = [...mine, connection]
      return json(201, {
        connection,
        key: 'lbk_made-up',
        text: 'Instructions with lbk_made-up',
      })
    }
    if (path === '/api/v1/assistant/requests/check') {
      if (!JSON.stringify(body).includes('client_id'))
        return json(400, { error: { code: 'assistant_request_invalid' } })
      return json(200, {
        name: 'Claude',
        host: 'claude.ai',
        local: false,
        permissions: ['expenses:read', 'expenses:write', 'expenses:delete'],
      })
    }
    if (path === '/api/v1/assistant/requests') {
      return json(200, { url: 'https://claude.ai/back?code=made-up' })
    }
    return undefined
  }
}

function open(
  path: string,
  routes: FakeRoutes = fakeAssistants(),
  user: UserResponse | null = demoUser(),
) {
  const calls = fakeApi(user, routes)
  const events = userEvent.setup()
  const copied: string[] = []
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation((text) => {
    copied.push(text)
    return Promise.resolve()
  })
  return { calls, events, copied, ...renderRoute(path) }
}

describe('connected assistants in the profile', () => {
  it('gives the address and makes a key that is shown once', async () => {
    const { events, copied, calls } = open('/profile')
    await events.click(
      await screen.findByRole('link', { name: 'AI assistants' }),
    )
    expect(await screen.findByText('None yet')).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Copy address' }))
    expect(copied).toEqual([ADDRESS])

    await events.click(screen.getByRole('button', { name: 'Create key' }))
    const sheet = within(await screen.findByRole('dialog', { name: 'New key' }))
    expect(sheet.getByRole('button', { name: 'Create' })).toBeDisabled()
    // Deleting is off until the member turns it on; reading cannot be turned off.
    expect(sheet.getByRole('switch', { name: /Delete/ })).not.toBeChecked()
    expect(sheet.getByRole('switch', { name: /See/ })).toBeDisabled()
    await events.type(sheet.getByLabelText('Name'), 'Claude Code')
    await events.click(sheet.getByRole('switch', { name: /Delete/ }))
    await events.click(sheet.getByRole('button', { name: '30 days' }))
    await events.click(sheet.getByRole('button', { name: 'Create' }))

    await screen.findByRole('dialog', { name: 'Instructions are ready' })
    expect(calls.find(({ method }) => method === 'POST')?.body).toEqual({
      name: 'Claude Code',
      days: 30,
      permissions: ['expenses:read', 'expenses:write', 'expenses:delete'],
    })
    await events.click(
      screen.getByRole('button', { name: 'Copy instructions' }),
    )
    expect(copied.at(-1)).toContain('lbk_made-up')
    await events.click(screen.getByRole('button', { name: 'Done' }))
    expect(
      await screen.findByRole('button', { name: /Claude Code/ }),
    ).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('lbk_made-up')
  })

  it('shows what an assistant did and disconnects it', async () => {
    const { events, calls } = open(
      '/profile/assistants',
      fakeAssistants([claude]),
    )
    await events.click(await screen.findByRole('button', { name: /Claude/ }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Claude' }))
    expect(await sheet.findByText('Added receipts')).toBeInTheDocument()
    expect(sheet.getByText('Another change')).toBeInTheDocument()
    expect(sheet.getByText('failed')).toBeInTheDocument()
    await events.click(sheet.getByRole('button', { name: 'Disconnect' }))
    const question = within(await screen.findByRole('alertdialog'))
    await events.click(question.getByRole('button', { name: 'Disconnect' }))
    expect(await screen.findByText('None yet')).toBeInTheDocument()
    expect(calls.some(({ method }) => method === 'DELETE')).toBe(true)
  })
})

describe('a request of an assistant', () => {
  const REQUEST = '/connect?client_id=made-up&state=x'

  it('lets the member choose and goes back', async () => {
    const assign = vi.fn<(url: string) => void>()
    vi.stubGlobal('location', { assign, origin: 'http://localhost:3000' })
    const { events, calls } = open(REQUEST)
    expect(
      await screen.findByRole('heading', { name: 'Connect Claude?' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/go back to claude\.ai/)).toBeInTheDocument()
    await events.click(screen.getByRole('switch', { name: /Add/ }))
    await events.click(screen.getByRole('button', { name: 'Connect' }))
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        'https://claude.ai/back?code=made-up',
      ),
    )
    expect(calls.at(-1)?.body).toEqual({
      params: { client_id: 'made-up', state: 'x' },
      permissions: ['expenses:read'],
    })
  })

  it('says no', async () => {
    const assign = vi.fn<(url: string) => void>()
    vi.stubGlobal('location', { assign, origin: 'http://localhost:3000' })
    const { events, calls } = open(REQUEST)
    await events.click(
      await screen.findByRole('button', { name: 'Don’t connect' }),
    )
    await waitFor(() => expect(assign).toHaveBeenCalled())
    expect(calls.at(-1)?.body).toMatchObject({ permissions: [] })
  })

  it('stops at a request that is not in order', async () => {
    open('/connect')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Can’t be connected',
    )
    expect(screen.queryByRole('button', { name: 'Connect' })).toBeNull()
  })

  it('waits while a visitor signs in, then goes on', async () => {
    const visitor = open(REQUEST, fakeAssistants(), null)
    await screen.findByRole('link', { name: 'Sign in with Google' })
    expect(waitingRequest()).toBe(REQUEST)
    visitor.unmount()

    // Google brings them back to Today.
    open('/')
    expect(
      await screen.findByRole('heading', { name: 'Connect Claude?' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(waitingRequest()).toBeNull())
  })

  it('forgets an old request', () => {
    const kept = { search: '?x=1', at: Date.now() - 60 * 60_000 }
    sessionStorage.setItem('lifebase:connect', JSON.stringify(kept))
    expect(waitingRequest()).toBeNull()
    sessionStorage.setItem('lifebase:connect', '{broken')
    expect(waitingRequest()).toBeNull()
  })
})
