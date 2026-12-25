/**
 * A made-up backend for the browser tests, run by Playwright (playwright.config.ts) as a
 * plain Node server; Vite's preview server forwards /api to it (API_PROXY_TARGET).
 *
 * A real server rather than page.route: in WebKit, Playwright stops intercepting the
 * requests of a page once a service worker controls it, so they would reach whatever
 * listens on the default backend port.
 *
 * Whether the visitor is signed in comes from a cookie the test sets (fakeApi.ts), so
 * tests running side by side do not share state.
 */
import { createServer, type ServerResponse } from 'node:http'
import { FAKE_API_PORT, SIGNED_IN_COOKIE, demoUser } from './fakeData.ts'

const notAuthenticated = { error: { code: 'not_authenticated', details: [] } }

function send(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(body))
}

const server = createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname
  const signedIn = (request.headers.cookie ?? '')
    .split(';')
    .some((cookie) => cookie.trim() === `${SIGNED_IN_COOKIE}=1`)
  if (path === '/api/v1/health') return send(response, 200, { status: 'ok' })
  if (path === '/api/v1/auth/me') {
    return signedIn
      ? send(response, 200, demoUser)
      : send(response, 401, notAuthenticated)
  }
  if (path === '/api/v1/feedback') {
    // The form is taken only with a real JPEG: the website draws the photo anew.
    const parts: Buffer[] = []
    request.on('data', (part: Buffer) => parts.push(part))
    request.on('end', () => {
      const form = Buffer.concat(parts)
      const photo = form.indexOf('Content-Type: image/jpeg\r\n\r\n')
      const start = Buffer.from([0xff, 0xd8, 0xff])
      const drawn = photo > 0 && form.indexOf(start, photo) === photo + 28
      send(response, drawn ? 201 : 422, {
        id: 'made-up',
        created_at: '2026-01-01T00:00:00Z',
      })
    })
    return
  }
  if (path === '/api/v1/auth/refresh') {
    return send(response, 401, notAuthenticated)
  }
  return send(response, 404, { error: { code: 'not_found', details: [] } })
})

server.listen(FAKE_API_PORT, '127.0.0.1')
