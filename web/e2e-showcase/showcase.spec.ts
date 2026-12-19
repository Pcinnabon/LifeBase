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
  await page.goto(`/#/${path}?lang=${lang}&theme=${theme}&scale=0`)
  await expect(page.locator('main h1')).toBeVisible()
  // Fonts load when a page first needs their alphabet: wait until they are drawn.
  await page.evaluate(() => document.fonts.ready)
}

for (const theme of ['light', 'dark'] as const) {
  for (const { key, path } of PAGE_LIST) {
    test(`${key} in the ${theme} theme`, async ({ page }) => {
      await open(page, path, { theme })
      if (key === 'setup') {
        await expect(page.locator('main img')).toHaveCount(0)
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
  await page
    .locator('main')
    .getByRole('button', { name: new RegExp(ru.member.interface) })
    .click()
  const choices = page.locator('main [data-theme-choices]')
  await choices.getByRole('button', { name: ru.setup.system }).click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await choices.getByRole('button', { name: appRu.theme.dark }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  const main = page.locator('main')
  await main.getByRole('button', { name: ru.member.choose }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder(ru.member.search).fill(ru.member.cities.Moscow)
  await expect(
    dialog.getByRole('button', { name: /Europe\/Moscow/ }),
  ).toBeVisible()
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
  const back = main.getByRole('button', { name: 'Back', exact: true })
  await expect(back).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(back).toHaveCSS('height', '44px')
  await expect(
    main.getByRole('button', { name: 'Next', exact: true }),
  ).toHaveCSS('height', '44px')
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
  await expect(main.getByText('Wait for an invitation')).toHaveCount(0)
  await expect(main.getByText('Create a list')).toBeVisible()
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
  await page.goto('/#/onboarding?lang=ru&theme=light&full=1&scale=0')
  await page.locator('#demo-name').waitFor()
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

test('Today keeps progress and closes nested entries to their origin', async ({
  page,
}) => {
  await open(page, 'today', { theme: 'dark' })
  const main = page.locator('main')
  const click = (name: string | RegExp) =>
    main
      .getByRole('button', { name, exact: typeof name === 'string' })
      .first()
      .click()
  await expect(main.locator('[data-tile]')).toHaveCount(3)
  await expect(main.getByText('+1 episode')).toHaveCount(0)
  await click(/Continue watching.*North Wind/)
  await click(/North Wind/)
  await click('+1 episode')
  await expect(main.getByText('Season 2, episode 6')).toBeVisible()
  await click('Undo')
  await expect(main.getByRole('heading', { name: /North Wind/ })).toBeVisible()
  await click('Back')
  await expect(
    main.getByRole('heading', { name: /Watching now/ }),
  ).toBeVisible()
  await click(/North Wind/)
  await click('Close section')
  await expect(
    main.getByText('Season 2, episode 5', { exact: true }).first(),
  ).toBeVisible()
  await click('Sections')
  await click(/Films, series and shared lists/)
  await click(/Rate what you watched/)
  await click(/By the Sea/)
  await main
    .getByRole('group', { name: 'Rate what you watched' })
    .getByRole('button')
    .nth(7)
    .click()
  await click('Close section')
  await click('Home')
  await expect(main.getByText('Unrated · 1')).toBeVisible()
  await expect(main.locator('[data-tile]')).toHaveCount(3)
})

test('Today orders programs, logs a practice and validates weight', async ({
  page,
}) => {
  await open(page, 'today', { theme: 'light' })
  const main = page.locator('main')
  const click = (name: string | RegExp) =>
    main.getByRole('button', { name, exact: typeof name === 'string' }).click()
  await expect(main.getByText('Coordination')).toHaveCount(0)
  await expect(main.getByText('Choose workout')).toHaveCount(0)
  await expect(main.getByText('Workout settings')).toHaveCount(0)
  await click('Sections')
  await click(/Programs, practices and calendar/)
  await click('Workout settings')
  await click('Move up')
  await click('Close section')
  await page.reload()
  await expect(
    main.getByRole('heading', { name: 'Coordination' }),
  ).toBeVisible()
  await click('Sections')
  await click(/Programs, practices and calendar/)
  await click('Workout settings')
  await main.getByRole('button', { name: 'Start', exact: true }).nth(1).click()
  await click('Close section')
  await click('Home')
  await expect(main.getByRole('heading', { name: /Strength/ })).toBeVisible()
  await click('Skip day')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Rest day' })
    .click()
  await expect(
    main.getByRole('heading', { name: 'Coordination' }),
  ).toBeVisible()
  await main.getByRole('button', { name: 'Start', exact: true }).last().click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Short · 8 min/ })
    .click()
  await main.getByRole('checkbox', { name: 'Neck stretches' }).check()
  await main.getByRole('checkbox', { name: 'Arm circles' }).check()
  await click(/Finish/)
  await expect(main.locator('[data-tile]')).toHaveCount(3)
  const field = main.getByRole('textbox', { name: 'Weight today' })
  await field.fill('0')
  await click('Save weight')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await field.fill('72,4')
  await click('Save weight')
  await click('Sections')
  await click(/Programs, practices and calendar/)
  await expect(main.getByText(/Routine complete/)).toBeVisible()
  await expect(main.getByText('Saved · 72.4 kg')).toBeVisible()
})

test('Today handles first visits, movies, invitations and feed', async ({
  page,
}) => {
  await open(page, 'today', { theme: 'dark' })
  const main = page.locator('main')
  const mode = main.locator('select')
  const click = (name: string | RegExp) =>
    main.getByRole('button', { name, exact: typeof name === 'string' }).click()
  await mode.selectOption('newbie')
  await click(/Set up Workouts/)
  await click('Skip')
  await click('Close section')
  await expect(
    main.getByRole('button', { name: 'Create a list' }),
  ).toBeVisible()
  await click('Sign in again')
  await expect(main.getByText('All done for today')).toBeVisible()
  await mode.selectOption('films')
  await expect(main.getByText('+1 episode')).toHaveCount(0)
  await click(/Continue watching.*Dawn/)
  await expect(main.getByText('Summer Rain')).toBeVisible()
  await click('Close section')
  await click('Sections')
  await click(/Films, series and shared lists/)
  await click('Accept')
  await expect(main.getByRole('heading', { name: /Film club/ })).toBeVisible()
  await click('Close section')
  await expect(main.getByText('Accept')).toHaveCount(0)
  await click('Home')
  await click(/Mia added Dawn/)
  await expect(main.getByRole('heading', { name: /Dawn/ })).toBeVisible()
  await click('Close section')
  await mode.selectOption('error')
  await click('Retry')
  await expect(main.getByRole('heading', { name: /Feed/ })).toBeVisible()
})

test('Today expands the toolbar across the pane and collapses above seven events', async ({
  page,
}) => {
  await page.goto('/#/today?lang=en&theme=light&full=1&scale=0')
  const main = page.locator('main')
  const toolbar = main.locator('header.demo-toolbar')
  const pane = main.locator('.demo-screen-in')
  const task = main.locator('[data-tile="primary"]')
  await expect(main.locator('[data-event]')).toHaveCount(7)
  await expect(toolbar).toHaveAttribute('data-expanded', '')
  await expect(task).toBeInViewport()
  const color = await toolbar.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  )
  const height = await task.evaluate((el) => el.getBoundingClientRect().height)
  for (const fraction of [0.25, 0.75]) {
    // A programmatic scroll also triggers the browser's native snap.
    const offset = Math.round(height * fraction)
    await pane.evaluate((el, y) => {
      el.scrollTop = y
    }, offset)
    await expect
      .poll(() => pane.evaluate((el) => el.scrollTop))
      .toBeCloseTo(fraction < 0.5 ? 0 : height, 0)
  }
  expect((await task.boundingBox())?.width).toBe(
    (await toolbar.boundingBox())?.width,
  )
  await pane.evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect(toolbar).not.toHaveAttribute('data-expanded', '')
  await expect(toolbar).not.toHaveCSS('background-color', color)
  await expect(toolbar).toHaveCSS('height', '64px')
  // The sticky toolbar covers the last part of the task.
  const bounds = await toolbar.boundingBox()
  expect(
    await task.evaluate((el) => el.getBoundingClientRect().bottom),
  ).toBeLessThanOrEqual((bounds?.y ?? 0) + 64)
  await expect(task).toHaveJSProperty('inert', true)
  await expect(toolbar).toBeInViewport()
  await pane.evaluate((el) => (el.scrollTop = 0))
  await expect(toolbar).toHaveAttribute('data-expanded', '')
})

test('Russian fullscreen Today restores the feed position after opening an entry', async ({
  page,
}) => {
  await page.goto('/#/today?lang=ru&theme=dark&full=1&scale=0')
  const main = page.locator('main')
  const feed = main.getByRole('button', { name: new RegExp(ru.day.added) })
  await feed.scrollIntoViewIfNeeded()
  const pane = main.locator('.demo-screen-in')
  const position = await pane.evaluate((el) => el.scrollTop)
  await feed.click()
  await main.getByRole('button', { name: ru.journey.closeSection }).click()
  await expect(feed).toBeInViewport()
  await expect
    .poll(() => pane.evaluate((el) => el.scrollTop))
    .toBeCloseTo(position, 0)
})

for (const theme of ['light', 'dark'] as const) {
  test(
    'Rounded underlines on setup and weight fields in ' + theme,
    async ({ page }) => {
      await open(page, 'onboarding', { theme })
      const main = page.locator('main')
      const fields = main.getByRole('textbox')
      async function check(index: number, width: number) {
        const field = fields.nth(index)
        await expect(field).toHaveCSS(
          'height',
          (await field.getAttribute('id'))?.startsWith('demo-')
            ? '56px'
            : '48px',
        )
        await expect(field).toHaveCSS('font-size', '17px')
        await expect(field).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)')
        await expect(field).toHaveCSS('border-left-color', 'rgba(0, 0, 0, 0)')
        await expect(field).toHaveCSS('border-right-color', 'rgba(0, 0, 0, 0)')
        await expect(field).toHaveCSS('outline-style', 'none')
        await expect(field).toHaveCSS(
          'box-shadow',
          new RegExp('-' + width + 'px'),
        )
        await expect(field).not.toHaveCSS('border-bottom-left-radius', '0px')
      }
      for (const index of [0, 1]) {
        await fields.nth(index).blur()
        await check(index, 1)
        await fields.nth(index).focus()
        await check(index, 2)
      }
      await main.locator('select').selectOption('taken')
      await expect(fields.last()).toHaveAttribute('aria-invalid', 'true')
      await check(1, 2)
      await open(page, 'today', { theme })
      await main.getByRole('button', { name: 'Sections', exact: true }).click()
      await main
        .getByRole('button', { name: /Programs, practices and calendar/ })
        .click()
      await check(0, 1)
      await fields.first().fill('0')
      await check(0, 2)
      await main.getByRole('button', { name: 'Save weight' }).click()
      await expect(fields.first()).toHaveAttribute('aria-invalid', 'true')
      await check(0, 2)
    },
  )
}

test('Russian setup keeps all themes on one row without a profile picture', async ({
  page,
}) => {
  await page.goto('/#/onboarding?lang=ru&theme=light&full=1&scale=0')
  await page.locator('#demo-name').waitFor()
  const main = page.locator('main')
  await expect(main.locator('img')).toHaveCount(0)
  await expect(
    main.getByText(new RegExp(appRu.profile.avatar, 'i')),
  ).toHaveCount(0)
  await main.getByRole('button', { name: appRu.common.next }).click()
  const choices = main.locator('[data-theme-choices] button')
  await expect(choices).toHaveCount(3)
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 740 })
    const tops = await choices.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().top),
    )
    expect(new Set(tops).size).toBe(1)
    expect(
      await main.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true)
  }
  const system = main.getByRole('button', { name: ru.setup.system })
  await system.click()
  await expect(system).toHaveAttribute('aria-pressed', 'true')
})

test('profile saves details, recovers from errors and confirms nickname changes', async ({
  page,
  isMobile,
}) => {
  await open(page, 'profile', { theme: 'dark' })
  const main = page.locator('main')
  await main.locator('select').selectOption('failure')
  const button = (name: RegExp) => main.getByRole('button', { name })
  const toolbar = main.locator('header.demo-toolbar')
  await expect(toolbar).toHaveCSS('height', '64px')
  await expect(toolbar).toHaveCSS('border-bottom-width', '0px')
  await button(/Personal details/).click()
  await expect(toolbar).toHaveCSS('height', '64px')
  await expect(main.getByLabel(/Email/i).first()).toBeDisabled()
  await expect(main.locator('#demo-email')).toHaveCSS('height', '56px')
  if (isMobile) await expect(main.getByRole('navigation')).toHaveCount(0)
  await main.getByLabel('Display name').fill('Robin')
  await button(/Save name/).click()
  await expect(main.getByText(/Could not save/)).toBeVisible()
  await button(/Save name/).click()
  await expect(main.getByText('Saved', { exact: true })).toBeVisible()
  const nick = main.getByLabel('Nickname', { exact: true })
  await nick.fill('alex_demo')
  await expect(main.getByText('This nickname is taken.')).toBeVisible()
  await nick.fill('robin_17')
  await button(/Save nickname/).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Cancel').click()
  await button(/Save nickname/).click()
  await dialog.getByRole('button', { name: 'Change nickname' }).click()
  await expect(nick).toBeDisabled()
  await button(/^Back$/).click()
  await expect(button(/Robin.*robin_17/)).toBeVisible()
  if (isMobile) await expect(main.getByRole('navigation')).toHaveCount(1)
})

test('profile previews, crops and replaces the avatar without uploading it', async ({
  page,
}) => {
  await open(page, 'profile', { theme: 'light' })
  const main = page.locator('main')
  const button = (name: string) =>
    main.getByRole('button', { name, exact: true })
  const avatar = button('Avatar')
  await avatar.click()
  await expect(button('Remove picture')).toHaveCount(0)
  const file = main.locator('input[type=file]')
  await file.setInputFiles({
    name: 'broken.png',
    mimeType: 'image/png',
    buffer: Buffer.from('invalid'),
  })
  await expect(main.getByRole('alert')).toBeVisible()
  await file.setInputFiles('public/pwa-192x192.png')
  await main.getByRole('slider').fill('2')
  const photo = main.getByRole('img', { name: 'Avatar', exact: true })
  await expect(photo).toHaveCSS('width', '480px')
  const position = await photo.boundingBox()
  if (!position) throw new Error('Missing crop preview')
  await page.mouse.move(position.x + 240, position.y + 240)
  await page.mouse.down()
  await page.mouse.move(position.x + 270, position.y + 240)
  await page.mouse.up()
  await expect
    .poll(async () => (await photo.boundingBox())?.x)
    .toBeGreaterThan(position.x + 20)
  await button('Save').click()
  await expect(avatar.locator('img')).toHaveAttribute('src', /^data:image\/png/)
  await avatar.click()
  await button('Remove picture').click()
  await button('Avatar 2').click()
  await button('Save').click()
  await expect(avatar.locator('img')).not.toHaveAttribute(
    'src',
    /^data:image\/png/,
  )
  await button('Back').click()
  await expect(button('Profile').locator('img')).toHaveAttribute(
    'src',
    /avatar_02|data:image\/svg/,
  )
})

test('profile time zone, privacy and invitations', async ({ page }) => {
  await open(page, 'profile', { theme: 'light' })
  const main = page.locator('main')
  const click = (name: RegExp) => main.getByRole('button', { name }).click()
  await click(/Interface settings/)
  await click(/Select time zone/)
  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder('Search by city').fill('Tokyo')
  await dialog.getByRole('button', { name: /Asia\/Tokyo/ }).click()
  await expect(dialog).toBeHidden()
  await expect(main.getByText(/Asia\/Tokyo/)).toBeVisible()
  await click(/^Back$/)
  await click(/About the app/)
  await click(/Privacy policy/)
  await expect(main.locator('h1')).toContainText('Privacy policy')
  await click(/^Back$/)
  await click(/^Back$/)
  await main.locator('select').selectOption('empty')
  await click(/Invite to LifeBase/)
  await expect(main.getByText('No active invitations')).toBeVisible()
  await click(/Create invitation/)
  await expect(
    main.getByRole('img', { name: 'Invitation QR code' }),
  ).toBeVisible()
  await expect(main.locator('a[href*="invite="]')).toHaveCount(1)
  await click(/Revoke/)
  await expect(main.getByText('No active invitations')).toBeVisible()
})

test('profile confirms sign-out and allows cancellation of scheduled deletion', async ({
  page,
}) => {
  await open(page, 'profile', { theme: 'dark' })
  const main = page.locator('main')
  const click = (name: string) =>
    main.getByRole('button', { name, exact: true }).click()
  await click('Sign out')
  await page.getByRole('dialog').getByText('Cancel').click()
  await main.locator('select').selectOption('unsent')
  await click('Sign out')
  await page.getByRole('dialog').getByText('Sign out anyway').click()
  await click('Sign in again')
  await click('Account')
  await click('Delete account')
  const confirm = main.getByRole('button', { name: 'Delete account' }).last()
  await expect(confirm).toBeDisabled()
  await main.getByRole('textbox').fill('tester@example.test')
  await confirm.click()
  await expect(main.getByText(/Account deletion scheduled/)).toBeVisible()
  await click('Cancel deletion')
  await expect(
    main.getByRole('button', { name: /Personal details/ }),
  ).toBeVisible()
})
