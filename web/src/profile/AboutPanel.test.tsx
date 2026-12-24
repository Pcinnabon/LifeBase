import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function versions() {
  renderRoute('/profile/about')
  return screen.findByRole('contentinfo', { name: 'Versions' })
}

function answerHealth(status: number, body: object) {
  fakeApi(demoUser(), ({ path }) =>
    path === '/api/v1/health'
      ? new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
      : undefined,
  )
}

describe('About the app', () => {
  it("shows the website's and the server's release", async () => {
    answerHealth(200, {
      status: 'ok',
      app: 'LifeBase',
      version: '99.0.0',
      build: 'abcdef012345',
    })
    const text = await versions()
    await waitFor(() =>
      expect(text).toHaveTextContent(`Website ${APP_VERSION}Server 99.0.0`),
    )
  })

  it('says that the server does not answer', async () => {
    answerHealth(503, { error: { code: 'service_unavailable' } })
    const text = await versions()
    await waitFor(() => expect(text).toHaveTextContent('Server unavailable'))
  })

  it('leads to the release notes and the documents', async () => {
    vi.stubEnv('VITE_CHANGELOG_URL', 'https://example.test/releases')
    fakeApi(demoUser())
    await versions()
    const link = (name: string) => screen.getByRole('link', { name })
    expect(link("What's new")).toHaveAttribute(
      'href',
      'https://example.test/releases',
    )
    expect(link('Privacy')).toHaveAttribute('href', '/privacy')
    expect(link('Terms of use')).toHaveAttribute('href', '/terms')
  })

  it('leaves out the release notes when the build does not name them', async () => {
    fakeApi(demoUser())
    await versions()
    expect(screen.queryByRole('link', { name: "What's new" })).toBeNull()
  })

  it('credits TMDB as the source of movie data', async () => {
    fakeApi(demoUser())
    await versions()
    await userEvent.click(screen.getByRole('button', { name: 'TMDB' }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByRole('img', { name: 'TMDB' })).toBeInTheDocument()
    expect(
      dialog.getByText(/uses TMDB and the TMDB APIs but is not endorsed/),
    ).toBeInTheDocument()
  })
})
