import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { fakeApi } from './fakeApi.ts'

// The built website in WebKit with an iPhone's screen: what can be checked of iOS
// without an iPhone (pwa-check skill, section 7).

/** Errors the page throws or logs, collected while a test runs. */
function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    // A refused API answer (401 before sign-in) is logged by WebKit as a failed
    // resource load; it is expected and not an error of the page.
    if (
      message.type() === 'error' &&
      !/status of 40[14]/.test(message.text())
    ) {
      errors.push(message.text())
    }
  })
  return errors
}

/** Waits until the service worker is installed and controls the page. */
async function waitForServiceWorker(page: Page): Promise<void> {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  if (
    !(await page.evaluate(() => navigator.serviceWorker.controller !== null))
  ) {
    await page.reload()
  }
  await expect
    .poll(() =>
      page.evaluate(() => navigator.serviceWorker.controller !== null),
    )
    .toBe(true)
}

test('a signed-out visitor sees the welcome screen without errors', async ({
  page,
  context,
}) => {
  await fakeApi(context, { signedIn: false })
  const errors = collectErrors(page)
  await page.goto('/')
  await expect(
    page.getByRole('link', { name: 'Sign in with Google' }),
  ).toBeVisible()
  expect(errors).toEqual([])
})

test('fonts are files of the website, never a part of its CSS', () => {
  // The Content-Security-Policy (deploy/caddy/) refuses a font from a data: address.
  const assets = fileURLToPath(new URL('../dist/assets/', import.meta.url))
  const css = readdirSync(assets)
    .filter((name) => name.endsWith('.css'))
    .map((name) => readFileSync(join(assets, name), 'utf8'))
    .join('')
  expect(css).toContain('.woff2')
  expect(css).not.toMatch(/data:(font|application\/(x-)?font)/)
})

test('is installable: manifest, home screen icon and service worker', async ({
  page,
  context,
  request,
}) => {
  await fakeApi(context, { signedIn: false })
  await page.goto('/')

  const manifestHref = await page
    .locator('link[rel="manifest"]')
    .getAttribute('href')
  const manifest = await (await request.get(manifestHref ?? '')).json()
  expect(manifest).toMatchObject({
    display: 'standalone',
    start_url: '/',
    scope: '/',
  })

  const iconHref = await page
    .locator('link[rel="apple-touch-icon"]')
    .getAttribute('href')
  const icon = await request.get(iconHref ?? '')
  expect(icon.ok()).toBe(true)
  expect(icon.headers()['content-type']).toBe('image/png')

  await waitForServiceWorker(page)
  // Only the app shell is cached: no API answers in the service worker's caches.
  const cacheNames = await page.evaluate(() => caches.keys())
  expect(cacheNames.length).toBeGreaterThan(0)
  for (const name of cacheNames) expect(name).toMatch(/^workbox-precache/)
})

test('opens without a network and shows the data loaded last', async ({
  page,
  context,
}) => {
  await fakeApi(context, { signedIn: true })
  const errors = collectErrors(page)
  await page.goto('/')
  await expect(page.getByText('Choose your sections')).toBeVisible()
  await waitForServiceWorker(page)
  // The query cache is written to IndexedDB at most once a second.
  await page.waitForTimeout(1500)

  await context.setOffline(true)
  await page.reload()

  // The page comes from the service worker, the data from IndexedDB.
  await expect(page.getByText('Choose your sections')).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: 'You’re offline' }),
  ).toBeVisible()
  // The bottom tab bar is there and inside the screen.
  const tabBar = page.getByRole('navigation').last()
  await expect(tabBar).toBeInViewport()
  expect(errors.filter((error) => !/network|Load failed/i.test(error))).toEqual(
    [],
  )
})

test('sends feedback with a photo that Safari draws anew', async ({
  page,
  context,
}) => {
  await fakeApi(context, { signedIn: true })
  const errors = collectErrors(page)
  await page.goto('/profile/feedback')
  await page.getByRole('textbox', { name: 'What happened' }).fill('Demo')
  await page.getByTestId('photo-files').setInputFiles('public/pwa-512x512.png')
  await expect(
    page.getByRole('button', { name: 'Remove photo 1' }),
  ).toBeVisible()
  // The Content-Security-Policy (deploy/caddy/) lets the thumbnail in as a blob.
  await expect(page.locator('img[src^="blob:"]')).toHaveJSProperty(
    'naturalWidth',
    512,
  )
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Thank you, your message is sent')).toBeVisible()
  expect(errors).toEqual([])
})
