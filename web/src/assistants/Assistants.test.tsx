import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AssistantPermission,
  type AssistantConnectionResponse,
  type AssistantConnectionUpdate,
  type UserResponse,
} from '@/api/generated'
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

/** The latest first: receipts, a refused change nobody has a name for, and old answers. */
const ACTIONS = Array.from({ length: 25 }, (_, index) => ({
  id: `a${index}`,
  created_at: new Date(Date.UTC(2026, 11, 20, 10) - index * 3_600_000)
    .toISOString()
    .replace('.000', ''),
  operation:
    ['add_expense_receipts', 'something_new'][index] ??
    'answer_expense_question',
  status_code: index === 1 ? 403 : 200,
}))

const isUpdate = (body: unknown): body is AssistantConnectionUpdate =>
  JSON.stringify(body).startsWith('{"permissions":')

function fakeAssistants(
  connections: AssistantConnectionResponse[] = [],
  actions: typeof ACTIONS = ACTIONS,
  asked: AssistantPermission[] = Object.values(AssistantPermission),
): FakeRoutes {
  let mine = connections
  return ({ method, path, body }) => {
    if (path.includes('/actions')) {
      const { searchParams } = new URL(path, 'http://localhost')
      const offset = Number(searchParams.get('offset') ?? 0)
      const limit = Number(searchParams.get('limit'))
      return json(200, {
        items: actions.slice(offset, offset + limit),
        total: actions.length,
        limit,
        offset,
      })
    }
    if (path.startsWith('/api/v1/assistant/connections')) {
      if (method === 'GET')
        return json(200, { ...page(mine), address: ADDRESS })
      if (method === 'PATCH') {
        if (!isUpdate(body)) return json(422, {})
        const { permissions } = body
        mine = mine.map((one) => ({ ...one, permissions }))
        return json(200, mine[0])
      }
      if (method === 'DELETE') {
        mine = []
        return new Response(null, { status: 204 })
      }
      const connection = {
        ...claude,
        id: 'two',
        name: 'My program',
        kind: 'key' as const,
        last_used_at: null,
      }
      // One at a time.
      mine = [connection]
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
        permissions: asked,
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

/** The switches of one section. */
const area = (name: string) => within(screen.getByRole('group', { name }))

/** Whoever uses these sections of the demo. */
const withSections = (...enabled_sections: UserResponse['enabled_sections']) =>
  demoUser({ enabled_sections })

describe('the assistant in the profile', () => {
  it('gives the address and names the assistants that fit', async () => {
    const { events, copied } = open('/profile')
    await events.click(
      await screen.findByRole('link', { name: 'AI assistant' }),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Copy address' }),
    )
    expect(copied).toEqual([ADDRESS])
    expect(
      screen.getByText(/ChatGPT, Gemini and Claude work now/),
    ).toBeInTheDocument()
  })

  it('makes a key that is shown once and opens the sections in use', async () => {
    const { events, copied, calls } = open(
      '/profile/assistants',
      fakeAssistants([], []),
      withSections('expenses', 'workouts'),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Create key' }),
    )
    const sheet = within(await screen.findByRole('dialog', { name: 'New key' }))
    const create = sheet.getByRole('button', { name: 'Create key' })
    expect(create).toBeDisabled()
    expect(sheet.queryByRole('group', { name: 'Watchlists' })).toBeNull()
    expect(
      area('Workouts').getByRole('switch', { name: /Delete/ }),
    ).toBeChecked()
    await events.type(sheet.getByLabelText('Name'), 'My program')
    for (const name of ['Plan of the day', 'Workouts'])
      await events.click(
        area(name).getByRole('switch', { name: new RegExp(name) }),
      )
    // A closed section has nothing more to choose.
    expect(area('Workouts').getAllByRole('switch')).toHaveLength(1)
    await events.click(area('Expenses').getByRole('switch', { name: /Add/ }))
    await events.click(create)

    await screen.findByRole('dialog', { name: 'Instructions are ready' })
    expect(calls.find(({ method }) => method === 'POST')?.body).toEqual({
      name: 'My program',
      permissions: ['expenses:read', 'expenses:delete'],
    })
    expect(document.body).not.toHaveTextContent('lbk_made-up')
    await events.click(
      screen.getByRole('button', { name: 'Copy instructions' }),
    )
    expect(copied.at(-1)).toContain('lbk_made-up')
    await events.click(screen.getByRole('button', { name: 'Done' }))
    expect(
      await screen.findByRole('heading', { name: 'My program' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/^Until /)).toBeInTheDocument()
    expect(screen.getByText('Not yet')).toBeInTheDocument()
    expect(screen.getByText(/Done\. Write to it/)).toBeInTheDocument()
  })

  it('shows the text when the browser does not copy', async () => {
    const { events } = open('/profile/assistants')
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error())
    await events.click(
      await screen.findByRole('button', { name: 'Create key' }),
    )
    await events.type(await screen.findByLabelText('Name'), 'My program')
    await events.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Create key',
      }),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Copy instructions' }),
    )
    expect(
      await screen.findByLabelText('Instructions with the key'),
    ).toHaveValue('Instructions with lbk_made-up')
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t copy')
  })

  it('keeps the form when the key was not made', async () => {
    const routes = fakeAssistants()
    const { events } = open('/profile/assistants', (request) =>
      request.method === 'POST'
        ? json(500, { error: { code: 'internal_error' } })
        : routes(request),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Create key' }),
    )
    await events.type(await screen.findByLabelText('Name'), 'My program')
    await events.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Create key',
      }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The key wasn’t created',
    )
    expect(screen.getByLabelText('Name')).toHaveValue('My program')
  })

  it('shows what the assistant did, all of it on demand', async () => {
    const { events } = open('/profile/assistants', fakeAssistants([claude]))
    expect(
      await screen.findByRole('heading', { name: 'Claude' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Added receipts')).toBeInTheDocument()
    expect(screen.getByText('Another change · failed')).toBeInTheDocument()
    expect(screen.getAllByText('Answered a question')).toHaveLength(1)
    expect(screen.getByText('Expenses (see, add)')).toBeInTheDocument()

    await events.click(screen.getByRole('button', { name: 'Show all · 25' }))
    const sheet = within(
      await screen.findByRole('dialog', { name: 'What it has changed' }),
    )
    await waitFor(() =>
      expect(sheet.getAllByText('Answered a question')).toHaveLength(18),
    )
    await events.click(sheet.getByRole('button', { name: 'Show more' }))
    await waitFor(() =>
      expect(sheet.getAllByText('Answered a question')).toHaveLength(23),
    )
    expect(sheet.queryByRole('button', { name: 'Show more' })).toBeNull()
  })

  it('warns that a new one takes the place of the former', async () => {
    const { events } = open('/profile/assistants', fakeAssistants([claude]))
    const another = await screen.findByRole('button', {
      name: 'Connect another one',
    })
    expect(another).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Copy address' })).toBeNull()
    await events.click(another)
    expect(
      screen.getByText(/A new one replaces Claude, which loses access/),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Create key' }))
    expect(
      await screen.findByText(/Claude is connected now/),
    ).toBeInTheDocument()
    await events.type(screen.getByLabelText('Name'), 'My program')
    await events.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Create key',
      }),
    )
    await events.click(await screen.findByRole('button', { name: 'Done' }))
    expect(
      await screen.findByRole('heading', { name: 'My program' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Claude' })).toBeNull()
  })

  it('opens and closes sections without connecting again', async () => {
    const { events, calls } = open(
      '/profile/assistants',
      fakeAssistants([claude]),
      withSections('storage', 'health'),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Change what it may do' }),
    )
    await screen.findByRole('dialog', { name: 'What it may do' })
    // Turned off in the profile, but open to the assistant: it can be closed.
    await events.click(
      area('Expenses').getByRole('switch', { name: /Expenses/ }),
    )
    const save = screen.getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    expect(screen.getByText(/Open at least one section/)).toBeInTheDocument()
    await events.click(
      area('Home and kitchen').getByRole('switch', { name: /Home/ }),
    )
    await events.click(save)
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    // Once in the menu, once in what is allowed now.
    await waitFor(() =>
      expect(screen.getAllByText('Home and kitchen')).toHaveLength(2),
    )
    expect(screen.queryByText('Expenses (see, add)')).toBeNull()
    expect(calls.find(({ method }) => method === 'PATCH')?.body).toEqual({
      permissions: ['storage:read', 'storage:write', 'storage:delete'],
    })
  })

  it('says when the change was not saved', async () => {
    const routes = fakeAssistants([claude])
    const { events } = open('/profile/assistants', (request) =>
      request.method === 'PATCH'
        ? json(500, { error: { code: 'internal_error' } })
        : routes(request),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Change what it may do' }),
    )
    await events.click(await screen.findByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved')
    await events.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('disconnects it after a question', async () => {
    const { events, calls } = open(
      '/profile/assistants',
      fakeAssistants([claude]),
    )
    await events.click(
      await screen.findByRole('button', { name: 'Disconnect' }),
    )
    const question = within(await screen.findByRole('alertdialog'))
    expect(question.getByText('Disconnect Claude?')).toBeInTheDocument()
    await events.click(question.getByRole('button', { name: 'Disconnect' }))
    expect(
      await screen.findByText('Assistant disconnected'),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Create key' }),
    ).toBeInTheDocument()
    expect(calls.some(({ method }) => method === 'DELETE')).toBe(true)
  })

  it('tries again when the page did not load', async () => {
    let isDown = true
    const routes = fakeAssistants()
    const { events } = open('/profile/assistants', (request) =>
      isDown && request.path.startsWith('/api/v1/assistant')
        ? json(503, { error: { code: 'internal_error' } })
        : routes(request),
    )
    const retry = await screen.findByRole(
      'button',
      { name: 'Try again' },
      { timeout: 10_000 },
    )
    isDown = false
    await events.click(retry)
    expect(
      await screen.findByRole('button', { name: 'Create key' }),
    ).toBeInTheDocument()
  }, 15_000)
})

describe('a request of an assistant', () => {
  const REQUEST = '/connect?client_id=made-up&state=x'

  it('lets the member choose and goes back', async () => {
    const assign = vi.fn<(url: string) => void>()
    vi.stubGlobal('location', { assign, origin: 'http://localhost:3000' })
    const { events, calls } = open(
      REQUEST,
      fakeAssistants(),
      withSections('expenses', 'health'),
    )
    expect(
      await screen.findByRole('heading', { name: 'Connect Claude?' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/go back to claude\.ai/)).toBeInTheDocument()
    expect(screen.queryByText(/is connected now/)).toBeNull()
    // What is about the body opens only when the member says so.
    expect(
      area('Health').getByRole('switch', { name: /Health/ }),
    ).not.toBeChecked()
    await events.click(
      area('Plan of the day').getByRole('switch', { name: /Plan/ }),
    )
    await events.click(area('Expenses').getByRole('switch', { name: /Add/ }))
    await events.click(area('Expenses').getByRole('switch', { name: /Delete/ }))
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

  it('offers only what was asked for and needs one open section', async () => {
    const { events } = open(
      REQUEST,
      fakeAssistants([], [], ['health:read', 'health:write']),
      withSections('expenses'),
    )
    const connect = await screen.findByRole('button', { name: 'Connect' })
    expect(connect).toBeDisabled()
    await events.click(area('Health').getByRole('switch', { name: /Health/ }))
    expect(connect).toBeEnabled()
    expect(area('Health').queryByRole('switch', { name: /Delete/ })).toBeNull()
  })

  it('names the assistant whose place it takes', async () => {
    open(REQUEST, fakeAssistants([{ ...claude, name: 'Former' }]))
    expect(
      await screen.findByText(/Former is connected now\. It loses access/),
    ).toBeInTheDocument()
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

  it.each(['check', 'answer'])(
    'asks to sign in again when the session has ended before the %s',
    async (step) => {
      const routes = fakeAssistants()
      const { events } = open(REQUEST, (request) => {
        const isStep = request.path.endsWith(
          step === 'check' ? '/requests/check' : '/assistant/requests',
        )
        if (!isStep) return routes(request)
        // From now on the server knows nobody.
        void fetch('/api/v1/auth/logout')
        return json(401, { error: { code: 'not_authenticated' } })
      })
      if (step === 'answer') {
        await events.click(
          await screen.findByRole('button', { name: 'Connect' }),
        )
      }
      expect(
        await screen.findByRole('link', { name: 'Sign in with Google' }),
      ).toBeInTheDocument()
      expect(screen.queryByText('Can’t be connected')).toBeNull()
      expect(waitingRequest()).toBe(REQUEST)
    },
  )

  it('waits for the first run of a new member', async () => {
    open(REQUEST, fakeAssistants(), demoUser({ onboarding_completed_at: null }))
    await waitFor(() => expect(waitingRequest()).toBe(REQUEST))
    expect(
      screen.queryByRole('heading', { name: 'Connect Claude?' }),
    ).toBeNull()
  })

  it('forgets an old request', () => {
    const kept = { search: '?x=1', at: Date.now() - 60 * 60_000 }
    sessionStorage.setItem('lifebase:connect', JSON.stringify(kept))
    expect(waitingRequest()).toBeNull()
    sessionStorage.setItem('lifebase:connect', '{broken')
    expect(waitingRequest()).toBeNull()
  })
})
