import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

function health(version: string, build: string) {
  return new Response(
    JSON.stringify({ status: 'ok', app: 'LifeBase', version, build }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

async function openAbout() {
  renderRoute('/profile')
  const title = await screen.findByRole('heading', { name: 'About the app' })
  const footer = title.closest('footer')
  if (!footer) throw new Error('no footer')
  return within(footer)
}

describe('About the app', () => {
  it("shows the website's and the server's release", async () => {
    fakeApi(demoUser())
    const about = await openAbout()
    await vi.waitFor(() =>
      expect(about.getAllByText(`${APP_VERSION} (build dev)`)).toHaveLength(2),
    )
    expect(about.getByText('Website')).toBeInTheDocument()
    expect(about.getByText('Server')).toBeInTheDocument()
    expect(about.queryByText(/different releases/)).not.toBeInTheDocument()
  })

  it('tells when the server runs another release', async () => {
    fakeApi(demoUser(), (call) =>
      call.path === '/api/v1/health'
        ? health('99.0.0', 'abcdef012345')
        : undefined,
    )
    const about = await openAbout()
    expect(
      await about.findByText('99.0.0 (build abcdef012345)'),
    ).toBeInTheDocument()
    expect(about.getByText(/different releases/)).toBeInTheDocument()
  })

  it('links to the release notes when the build names them', async () => {
    vi.stubEnv('VITE_CHANGELOG_URL', 'https://example.test/releases')
    fakeApi(demoUser())
    const about = await openAbout()
    expect(about.getByRole('link', { name: "What's new" })).toHaveAttribute(
      'href',
      'https://example.test/releases',
    )
  })

  it('has the privacy policy and the TMDB notice', async () => {
    fakeApi(demoUser())
    const about = await openAbout()
    expect(about.queryByRole('link', { name: "What's new" })).toBeNull()
    expect(about.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      '/privacy',
    )
    expect(about.getByText(/not endorsed, certified/)).toBeInTheDocument()
  })

  it('says the server release is unknown for a server without versions', async () => {
    fakeApi(demoUser(), (call) =>
      call.path === '/api/v1/health'
        ? new Response(JSON.stringify({ status: 'ok', app: 'LifeBase' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        : undefined,
    )
    const about = await openAbout()
    expect(await about.findByText('unknown')).toBeInTheDocument()
    expect(about.queryByText(/different releases/)).not.toBeInTheDocument()
  })

  it('says the server release is unknown when it does not answer', async () => {
    fakeApi(demoUser(), (call) =>
      call.path === '/api/v1/health'
        ? new Response(
            JSON.stringify({ error: { code: 'service_unavailable' } }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            },
          )
        : undefined,
    )
    const about = await openAbout()
    expect(await about.findByText('unknown')).toBeInTheDocument()
  })
})
