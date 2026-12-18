import ru from '../src/showcase/locales/ru/showcase.json' with { type: 'json' }
import appRu from '../src/locales/ru/translation.json' with { type: 'json' }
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
  await page.goto(
    `/#/${path}?lang=${lang}&theme=${theme}&scale=0${path === 'onboarding' ? '&avatar=avatar_08' : ''}`,
  )
  await expect(page.locator('main h1')).toBeVisible()
  // Fonts load when a page first needs their alphabet: wait until they are drawn.
  await page.evaluate(() => document.fonts.ready)
}

for (const theme of ['light', 'dark'] as const) {
  for (const { key, path } of PAGE_LIST) {
    test(`${key} in the ${theme} theme`, async ({ page }) => {
      await open(page, path, { theme })
      if (key === 'setup') {
        const images = page.locator('main img')
        await expect(images).toHaveCount(1)
        await expect
          .poll(() =>
            images.evaluateAll((nodes) =>
              nodes.every(
                (node) =>
                  node instanceof HTMLImageElement && node.naturalWidth > 0,
              ),
            ),
          )
          .toBe(true)
      }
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

test('navigation review: section setup, disabling and restoring', async ({
  page,
}) => {
  await open(page, 'navigation', { theme: 'light' })
  const main = page.locator('main')
  const click = (name: string | RegExp) =>
    main.getByRole('button', { name }).click()
  await click(/Weight log/)
  await expect(main.getByRole('navigation')).toHaveCount(0)
  await click('Skip')
  await click('Close section')
  await click(/Options.*Health/)
  const dialog = page.getByRole('dialog')
  const disable = () => dialog.getByRole('button', { name: 'Disable' }).click()
  await disable()
  await expect(dialog.getByText(/data stays safe/)).toBeVisible()
  await disable()
  await click(/Weight log/)
  await expect(main.getByText('First setup')).toHaveCount(0)
  await click('Close section')
  await main.locator('select').selectOption('error')
  await click('Retry')
  await expect(main.getByText('My sections')).toBeVisible()
  await main.locator('select').selectOption('first')
  await click('Choose sections')
  await expect(main.getByText('My sections')).toHaveCount(0)
})

test('profile theme follows the system and supports explicit overrides', async ({
  page,
}) => {
  await open(page, 'navigation', { theme: 'light', lang: 'ru' })
  await page
    .locator('main')
    .getByRole('button', { name: ru.journey.profile })
    .click()
  const picker = page
    .locator('main')
    .getByRole('button', { name: ru.journey.theme })
    .last()
  await picker.click()
  await page
    .getByRole('menuitemradio', { name: ru.controls.themes.system })
    .click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await picker.click()
  await page
    .getByRole('menuitemradio', { name: ru.controls.themes.dark })
    .click()
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('full screen hides review controls and keeps the current screen', async ({
  page,
}) => {
  await open(page, 'navigation', { theme: 'light' })
  await page.locator('main').getByRole('button', { name: 'Profile' }).click()
  await page.getByRole('button', { name: 'Full screen', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible()
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByText('N1', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('slider')).toHaveCount(0)
  await page.getByRole('button', { name: 'Exit full screen' }).click()
  await expect(page.getByRole('slider')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible()
})

test('welcome demo: privacy, retry and both invitations', async ({ page }) => {
  await open(page, 'welcome', { theme: 'light' })
  const main = page.locator('main')
  const click = (name: RegExp) => main.getByRole('button', { name }).click()
  await click(/privacy policy/i)
  await click(/^Back$/)
  const signIn = async () => {
    await click(/Sign in with Google/)
    await click(/^Continue$/)
  }
  await main.locator('select').selectOption('failed')
  await signIn()
  await expect(main.getByRole('alert')).toBeVisible()
  await click(/Try again/)
  await click(/^Continue$/)
  await expect(main.getByText(/set up your profile/)).toBeVisible()
  for (const mode of ['app', 'list']) {
    await main.locator('select').selectOption(mode)
    await signIn()
    await click(mode === 'app' ? /Join LifeBase/ : /Join the watchlist/)
    await expect(main.getByText('Invitation accepted')).toBeVisible()
  }
})

test('tall phone welcome: spacing and illustration motion', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout')
  await page.setViewportSize({ width: 448, height: 948 })
  await page.goto('/#/welcome?lang=ru&theme=dark&full=1&scale=0')
  const scene = page.locator('[data-part="scene"]')
  await expect(scene).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot('welcome-tall.png')
  await expect(scene).toHaveCSS('animation-duration', '0s')
  await page.goto('/#/welcome?lang=ru&theme=dark&full=1&scale=1')
  await expect(scene).toHaveCSS('animation-name', 'scene-push')
  await expect(scene).not.toHaveCSS('animation-duration', '0s')
  await expect(page.locator('[data-part="detail"]').last()).toHaveCSS(
    'animation-name',
    'part-fade',
  )
})

test('setup keeps choices on back and opens first section setup', async ({
  page,
}) => {
  await open(page, 'onboarding', { theme: 'light' })
  const main = page.locator('main')
  const click = (name: string | RegExp) =>
    main.getByRole('button', { name, exact: true }).click()
  await main.getByRole('textbox').first().fill('Robin')
  await click('Next')
  await click('Dark')
  await expect(page.locator('html')).toHaveClass(/dark/)
  await click('Back')
  await expect(main.getByRole('textbox').first()).toHaveValue('Robin')
  await click('Next')
  await click('Next')
  await main.getByRole('checkbox', { name: /Watchlist/ }).click()
  await expect(main.getByText(/You can enable sections later/)).toBeVisible()
  await click('Back')
  await click('Next')
  await expect(main.getByRole('checkbox', { name: /Watchlist/ })).toBeChecked()
  await click('Finish')
  await click('Sections')
  await click(/Films, series and shared lists/)
  await expect(main.getByText('First setup')).toBeVisible()
})

test('setup handles taken names, skipping and failed saves', async ({
  page,
}) => {
  await open(page, 'onboarding', { theme: 'light' })
  const main = page.locator('main')
  await main.locator('select').selectOption('taken')
  await expect(main.getByRole('button', { name: 'Next' })).toBeDisabled()
  await main.getByRole('textbox').last().fill('robin_42')
  await expect(main.getByRole('button', { name: 'Next' })).toBeEnabled()
  await main.locator('select').selectOption('failure')
  await main.getByRole('button', { name: 'Skip' }).click()
  await expect(main.getByRole('alert')).toBeVisible()
  await main.getByRole('button', { name: 'Retry' }).click()
  await expect(
    main.getByRole('button', { name: 'Choose sections' }),
  ).toBeVisible()
})

test('setup layout on a tall phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phone layout')
  await page.setViewportSize({ width: 430, height: 920 })
  await page.goto(
    '/#/onboarding?lang=ru&theme=light&full=1&scale=0&avatar=avatar_08',
  )
  await page.locator('main img').waitFor()
  await page.evaluate(() => document.fonts.ready)
  for (const step of [1, 2, 3]) {
    await expect(page).toHaveScreenshot('setup-step-' + step + '.png')
    if (step < 3)
      await page.getByRole('button', { name: appRu.common.next }).click()
  }
})

test('dark section menu has no neutral outline on Disable', async ({
  page,
}) => {
  await open(page, 'navigation', { theme: 'dark' })
  await page
    .locator('main')
    .getByRole('button', { name: /Options.*Workouts/ })
    .click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Disable' })).toHaveCSS(
    'border-top-color',
    'rgba(0, 0, 0, 0)',
  )
  await expect(dialog).toHaveScreenshot('dark-section-menu.png')
})

test('header shifts with Back and returns to its initial position', async ({
  page,
}) => {
  await open(page, 'navigation', { theme: 'light' })
  const main = page.locator('main')
  const title = main.locator('h1')
  const start = await title.evaluate((el) => el.getBoundingClientRect().left)
  await main.getByRole('button', { name: 'Profile', exact: true }).click()
  await expect(
    main.getByRole('heading', { name: 'Profile', exact: true }),
  ).toBeVisible()
  expect(
    await title.evaluate((el) => el.getBoundingClientRect().left),
  ).toBeGreaterThan(start)
  await main.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(
    main.getByRole('heading', { name: 'Sections', exact: true }),
  ).toBeVisible()
  expect(await title.evaluate((el) => el.getBoundingClientRect().left)).toBe(
    start,
  )
})

test('phone tabs disappear in sections and return after closing', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Bottom navigation is phone only')
  await open(page, 'navigation', { theme: 'light' })
  const main = page.locator('main')
  const nav = main.getByRole('navigation')
  const marker = nav.locator('[data-slot="navigation-indicator"]')
  const active = nav.locator('[aria-current]')
  const position = () => marker.evaluate((el) => el.getBoundingClientRect().x)
  const right = await position()
  await main.getByRole('button', { name: /Weight log/ }).click()
  await expect(nav).toBeHidden()
  await main.getByRole('button', { name: 'Skip' }).click()
  await expect(nav).toBeHidden()
  await expect(main.getByRole('button', { name: 'Profile' })).toHaveCount(0)
  await main.getByRole('button', { name: 'Close section' }).click()
  await expect(active).toHaveAccessibleName('Sections')
  await nav.getByRole('button', { name: 'Home' }).click()
  await expect(active).toHaveAccessibleName('Home')
  expect(await position()).toBeLessThan(right)
  await nav.getByRole('button', { name: 'Sections' }).click()
  await expect(active).toHaveAccessibleName('Sections')
  expect(await position()).toBe(right)
})

test('closing a section opened from Home returns to Today', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Direct section shortcuts are in the desktop sidebar')
  await open(page, 'navigation', { theme: 'light' })
  const main = page.locator('main')
  const nav = main.getByRole('navigation')
  await nav.getByRole('button', { name: 'Home' }).click()
  await nav.getByRole('button', { name: 'Workouts' }).click()
  await expect(
    main.getByRole('button', { name: 'Back', exact: true }),
  ).toHaveCount(0)
  await main.getByRole('button', { name: 'Close section' }).click()
  await expect(
    main.getByRole('heading', { name: 'Today', exact: true }),
  ).toBeVisible()
})
