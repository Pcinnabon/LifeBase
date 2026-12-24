import ru from '../src/showcase/locales/ru/showcase.json' with { type: 'json' }
import { expect, test, type Locator, type Page } from '@playwright/test'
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

test('the theme follows the system until one is chosen', async ({ page }) => {
  await open(page, 'colors', { theme: 'light' })
  const theme = page.getByRole('tablist', { name: 'Theme' })
  const html = page.locator('html')
  await theme.getByRole('tab', { name: 'System' }).click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(html).toHaveClass(/dark/)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html).not.toHaveClass(/dark/)
  await theme.getByRole('tab', { name: 'Dark' }).click()
  await expect(html).toHaveClass(/dark/)
})

test('full screen shows the page alone', async ({ page }) => {
  await open(page, 'cards', { theme: 'light' })
  await page.getByRole('button', { name: 'Full screen', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Cards' })).toBeVisible()
  await expect(page.getByRole('slider')).toHaveCount(0)
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.getByRole('button', { name: 'Exit full screen' }).click()
  await expect(page.getByRole('slider')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cards' })).toBeVisible()
})

test('a drawing moves at the chosen speed', async ({ page }) => {
  await open(page, 'illustrations', { theme: 'dark' })
  const light = page.locator('[data-scene="door"] [data-part="light"]').first()
  await expect(light).toHaveCSS('animation-duration', '0s')
  await page.goto('/#/illustrations?lang=en&theme=dark&scale=1')
  await expect(light).toHaveCSS('animation-name', 'twinkle')
  await expect(light).not.toHaveCSS('animation-duration', '0s')
})

for (const theme of ['light', 'dark'] as const) {
  test(`a field is a line drawn from the left in the ${theme} theme`, async ({
    page,
  }) => {
    await open(page, 'fields', { theme })
    const main = page.locator('main')
    /** `drawn` is how much of the coloured line is there: all of it while typing or
     * with a wrong value, none at rest. */
    async function check(field: Locator, drawn: '0%' | '100%') {
      await expect(field).toHaveCSS('font-size', '17px')
      await expect(field).toHaveCSS('border-top-width', '0px')
      await expect(field).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await expect(field).toHaveCSS('outline-style', 'none')
      await expect(field).toHaveCSS(
        'background-size',
        new RegExp('^' + drawn + ' 2px, 100% 1px'),
      )
    }
    for (const name of ['Display name', 'Username']) {
      const field = main.getByLabel(name, { exact: true })
      await check(field, '0%')
      await field.focus()
      await check(field, '100%')
      await field.blur()
      await check(field, '0%')
    }
    const weight = main.getByLabel(/weight/i)
    await expect(weight).toHaveAttribute('aria-invalid', 'true')
    await check(weight, '100%')
    await weight.fill('70')
    await weight.blur()
    await check(weight, '0%')
  })
}

test('three choices stay on one row of a narrow phone', async ({ page }) => {
  await open(page, 'selection', { theme: 'light', lang: 'ru' })
  const main = page.locator('main')
  const choices = main
    .getByRole('group', { name: ru.controls.theme })
    .getByRole('button')
  await expect(choices).toHaveCount(3)
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 740 })
    const rows = await choices.evaluateAll((nodes) =>
      nodes.map((node) => {
        const text = node.querySelector('span')
        return {
          top: node.getBoundingClientRect().top,
          cut: text !== null && text.scrollWidth > text.clientWidth,
        }
      }),
    )
    expect(new Set(rows.map((row) => row.top)).size).toBe(1)
    expect(rows.some((row) => row.cut)).toBe(false)
  }
  const dark = choices.filter({ hasText: ru.controls.themes.dark })
  await dark.click()
  await expect(dark).toHaveAttribute('aria-pressed', 'true')
})
