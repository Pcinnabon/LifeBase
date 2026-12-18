import { expect, test, type Page } from '@playwright/test'
import { PAGE_LIST } from '../src/showcase/pageList.ts'

/*
 * Every page of the showcase in both themes, compared with its reference picture.
 * Motion is off (scale=0), so every picture shows the final state of every motion.
 * After an intended change, make new references: npm --prefix web run showcase:update.
 */

async function open(
  page: Page,
  path: string,
  { theme, lang = 'en' }: { theme: 'light' | 'dark'; lang?: 'en' | 'ru' },
) {
  await page.goto(`/#/${path}?lang=${lang}&theme=${theme}&scale=0`)
  await expect(page.locator('main h1')).toBeVisible()
  // Fonts load when a page first needs their alphabet: wait until they are drawn.
  await page.evaluate(() => document.fonts.ready)
}

for (const theme of ['light', 'dark'] as const) {
  for (const { key, path } of PAGE_LIST) {
    test(`${key} in the ${theme} theme`, async ({ page }) => {
      await open(page, path, { theme })
      if (key === 'icons') {
        await expect(page.locator('main img')).toHaveJSProperty(
          'naturalWidth',
          192,
        )
      }
      // The page's content only: the header and the menu have a picture of their own.
      await expect(page.locator('main')).toHaveScreenshot(`${key}-${theme}.png`)
    })
  }
}

test('Russian texts and the Cyrillic alphabet', async ({ page }) => {
  await open(page, 'typography', { theme: 'light', lang: 'ru' })
  await expect(page.locator('main')).toHaveScreenshot('typography-ru.png')
})

test('the header and the menu', async ({ page }) => {
  await open(page, 'colors', { theme: 'light' })
  await expect(page).toHaveScreenshot('shell.png')
})

test('an open dialog', async ({ page }) => {
  await open(page, 'overlays', { theme: 'light' })
  await page.getByRole('button', { name: 'Open a dialog' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page).toHaveScreenshot('dialog.png')
})

test('an open bottom sheet', async ({ page }) => {
  await open(page, 'overlays', { theme: 'dark' })
  await page.getByRole('button', { name: 'Open a sheet' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page).toHaveScreenshot('sheet.png')
})

test('a menu opened from a card', async ({ page }) => {
  await open(page, 'overlays', { theme: 'light' })
  await page.getByRole('button', { name: 'More actions' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(page).toHaveScreenshot('menu.png')
})

test('side by side shows a phone and a desktop in the chosen theme', async ({
  page,
  isMobile,
}) => {
  test.skip(
    isMobile,
    'A phone shows one page; side by side needs a wide screen',
  )
  await page.goto('/#/buttons?lang=en&view=side&theme=dark')
  const frames = page.locator('iframe')
  await expect(frames).toHaveCount(2)
  await expect(frames.nth(0)).toHaveAttribute('title', 'Phone')
  await expect(frames.nth(1)).toHaveAttribute('title', 'Desktop')
  for (const i of [0, 1]) {
    const frame = page.frameLocator('iframe').nth(i)
    await expect(frame.getByRole('heading', { name: 'Buttons' })).toBeVisible()
    // Each frame shows the theme chosen outside it.
    await expect(frame.locator('html')).toHaveClass(/dark/)
  }
})
