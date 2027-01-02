import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { shrinkPhoto } from '@/lib/photo'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { fakeExpenses, sampleExpenses } from '@/test/fakeExpenses'
import { demoReminder, fakeReminders } from '@/test/fakeReminders'
import {
  emptyStorage,
  fakeItem,
  fakeStorage,
  sampleStorage,
  STORAGE_TODAY,
} from '@/test/fakeStorage'
import { renderRoute } from '@/test/render'
import { amountText, parseAmount } from './amounts'
import { habitText, oftenText } from './habit'
import { stepsOf } from './recipeText'
import { addStorageTexts, storageTexts } from './texts'

vi.mock('@/lib/photo', { spy: true })

beforeEach(() => {
  // jsdom draws nothing.
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
  vi.mocked(shrinkPhoto).mockImplementation((file) => Promise.resolve(file))
})

afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

const member = demoUser({
  enabled_sections: ['storage', 'expenses'],
  completed_section_setups: ['storage', 'expenses'],
})

function open(
  path = '/storage',
  data = sampleStorage(),
  user = member,
  reminders = fakeReminders(),
) {
  const storage = fakeStorage(data)
  const expenses = fakeExpenses(sampleExpenses())
  const calls = fakeApi(
    user,
    (call) => storage(call) ?? expenses(call) ?? reminders(call),
  )
  const events = userEvent.setup()
  const { router } = renderRoute(path)
  return { calls, events, router, data }
}

const changesOf = (calls: ReturnType<typeof fakeApi>) =>
  calls
    .filter(({ method }) => method !== 'GET')
    .map(({ method, path, body }) => [
      `${method} ${path.replace('/api/v1/storage/', '')}`,
      body,
    ])
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const findButton = (name: string | RegExp) =>
  screen.findByRole('button', { name })
const heading = (name: string | RegExp) =>
  screen.findByRole('heading', { name })
/** A block of the page by its title. */
const block = async (name: string) =>
  within((await heading(name)).closest('section')!)

/** The milk is at the minimum of the member, so it is on the list as well. */
function lastMilk() {
  const data = sampleStorage()
  const milk = data.items.find(({ name }) => name === 'Milk')!
  Object.assign(milk, { minimum: 900, doubtful: false })
  return data
}

describe('amounts', () => {
  it('are written and read the way people do', () => {
    addStorageTexts()
    const t = i18n.getFixedT('en', 'storage')
    expect(amountText(900, 'ml', t, 'en')).toBe('900 ml')
    expect(amountText(1500, 'g', t, 'en')).toBe('1.5 kg')
    expect(parseAmount('900', 'ml', t)).toBe(900)
    expect(parseAmount('1,5 kg', 'g', t)).toBe(1500)
    expect(parseAmount('0.9', 'ml', t)).toBe(900)
    expect(parseAmount('2.5', 'pcs', t)).toBeNull()
    expect(parseAmount('some', 'g', t)).toBeNull()
  })
})

describe('a habit', () => {
  it.each([
    [1, 'every day'],
    [4, 'every 4 days'],
    [7, 'once a week'],
    [14, 'every two weeks'],
    [30, 'once a month'],
    [45, 'every 45 days'],
    [61, 'every 2 months'],
    [180, 'every 6 months'],
  ])('of %i days is said the way people do', (days, words) => {
    addStorageTexts()
    expect(oftenText(days, i18n.getFixedT('en', 'storage'))).toBe(words)
  })

  it('needs no amount, and a date says more than a hundred days', () => {
    addStorageTexts()
    const t = i18n.getFixedT('en', 'storage')
    const habit = { amount: null, days: 180, last_on: '2026-08-10' }
    expect(habitText({ habit, unit: null }, STORAGE_TODAY, t, 'en')).toBe(
      'Usually every 6 months, last time August 10.',
    )
    expect(
      habitText({ habit: null, unit: 'g' }, STORAGE_TODAY, t, 'en'),
    ).toBeNull()
  })
})

describe('at home', () => {
  it('starts with what needs a look', async () => {
    open()
    expect(await heading('5 things')).toBeInTheDocument()
    expect((await block('Running out')).getByText('Eggs')).toBeInTheDocument()
    expect(screen.queryByText('Dairy and eggs')).not.toBeInTheDocument()
  })

  it('leaves what spoils to the kitchen, next to the dish of today', async () => {
    const { events, router } = open()
    await events.click(
      await screen.findByRole('link', { name: /^1 spoils soon\s*Cream/ }),
    )
    expect(router.state.location.pathname).toBe('/storage/menu')
    expect((await block('Eat first')).getByText('Cream')).toBeInTheDocument()
    expect(
      (await block('Today')).getByText('Chicken with rice'),
    ).toBeInTheDocument()
    await events.click(button(/^Cream/))
    expect(
      await screen.findByRole('dialog', { name: 'Cream' }),
    ).toBeInTheDocument()
  })

  it('keeps everything by category on a page of its own', async () => {
    const { events, router } = open()
    await events.click(await screen.findByRole('link', { name: 'At home' }))
    expect(router.state.location.pathname).toBe('/storage/stock')
    const dairy = await block('Dairy and eggs')
    expect(dairy.getAllByRole('button').map((row) => row.textContent)).toEqual([
      expect.stringContaining('Cream'),
      expect.stringContaining('Eggs'),
      expect.stringContaining('Milk'),
    ])
  })

  const milkOf = (data: ReturnType<typeof sampleStorage>) =>
    data.items.find(({ name }) => name === 'Milk')!
  const question = async () =>
    within(await screen.findByRole('group', { name: 'Milk' }))

  it('asks about what was not bought for a while', async () => {
    const { events, calls, data } = open()
    const asked = await question()
    expect(
      asked.getByText(
        'Usually 1.8 l once a week, last time 9 days ago. Is there any left?',
      ),
    ).toBeInTheDocument()
    await events.click(asked.getByRole('button', { name: 'Run out' }))
    expect(
      await screen.findByText('Run out. It is on the shopping list now'),
    ).toBeInTheDocument()
    expect((await block('Running out')).getByText('Milk')).toBeInTheDocument()
    expect(changesOf(calls)).toEqual([
      [`POST items/${milkOf(data).id}/check`, { answer: 'run_out' }],
    ])
  })

  it.each([
    ['Yes', "All right, I'll ask later", true],
    ['Not needed any more', /^I won't ask again/, false],
  ])('writes nothing off after "%s"', async (name, said, ask) => {
    const { events, data } = open()
    await events.click((await question()).getByRole('button', { name }))
    expect(await screen.findByText(said)).toBeInTheDocument()
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Is there any left?' }),
      ).not.toBeInTheDocument(),
    )
    expect(milkOf(data)).toMatchObject({ ask, amount: 900 })
    // The question can be turned off and on in the details.
    await events.click(screen.getByRole('link', { name: 'At home' }))
    await events.click(await findButton(/^Milk/))
    await events.click(await findButton('Edit'))
    const ask2 = await screen.findByRole('switch', {
      name: 'Ask whether there is some left',
    })
    expect(ask2.getAttribute('aria-checked')).toBe(String(ask))
    await events.click(ask2)
    await events.click(button('Save'))
    await waitFor(() => expect(milkOf(data).ask).toBe(!ask))
  })

  it('starts the minimum with a third of what is enough', async () => {
    const { events, data } = open('/storage/stock')
    const milk = fakeItem('Oat milk', {
      category: 'drinks',
      unit: 'ml',
      amount: 2500,
      pack: 500,
    })
    data.items.push(milk)
    await events.click(await findButton(/^Oat milk/))
    await events.click(await findButton(/^When to buy/))
    const sheet = within(
      await screen.findByRole('dialog', { name: 'When to buy: Oat milk' }),
    )
    expect(sheet.getByLabelText('Minimum, pcs')).toHaveValue('')
    // Cartons, the way they stand on the shelf.
    await events.type(sheet.getByLabelText('Maximum, pcs'), '12')
    await waitFor(() =>
      expect(sheet.getByLabelText('Minimum, pcs')).toHaveValue('4'),
    )
    expect(
      sheet.getByText('With 4 pcs left, buy up to 12 of 500 ml.'),
    ).toBeInTheDocument()
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(milk.enough).toBe(6000))
    // From now on it is a number of the member's.
    expect(milk.minimum).toBe(2000)
    expect(
      await findButton(
        /^When to buy.*With 4 pcs left, buy up to 12 of 500 ml\./,
      ),
    ).toBeInTheDocument()
    const card = within(screen.getByRole('dialog', { name: 'Oat milk' }))
    await events.type(card.getByLabelText('How much, ml'), '500')
    await events.click(card.getByRole('button', { name: 'Record' }))
    await waitFor(() => expect(milk.amount).toBe(2000))
    await events.keyboard('{Escape}')
    await events.click(await screen.findByRole('link', { name: /^To buy/ }))
    expect(await screen.findByText('4 of 12 pcs left')).toBeInTheDocument()
    expect(screen.getByText('8 pcs')).toBeInTheDocument()
  })

  it('says where a product without a minimum goes when it runs out', async () => {
    const data = emptyStorage()
    const honey = fakeItem('Honey', { category: 'grocery', amount: 2 })
    data.items.push(honey, fakeItem('Tea', { amount: 1, minimum: 0 }))
    const { events } = open('/storage/stock', data)
    await events.click(await findButton(/^Honey/))
    expect(
      await findButton(/With nothing left, it goes to the shopping list/),
    ).toBeInTheDocument()
    await events.click(button('Run out'))
    expect(
      await screen.findByText('Run out. It is on the shopping list now'),
    ).toBeInTheDocument()
    await events.keyboard('{Escape}')
    // One that is not watched is only among what has run out.
    await events.click(await findButton(/^Tea/))
    await events.click(button('Run out'))
    expect(
      await screen.findByText(/It is among what has run out/),
    ).toBeInTheDocument()
    await events.keyboard('{Escape}')
    await events.click(await screen.findByRole('link', { name: /^To buy/ }))
    expect(await screen.findByText('Honey')).toBeInTheDocument()
    expect(screen.queryByText('Tea')).not.toBeInTheDocument()
    expect(honey.history).toHaveLength(1)
  })

  it('makes a category in the form of a new product', async () => {
    const { events, data } = open('/storage')
    await events.click(await findButton('Add things'))
    await events.click(await findButton(/^Type it in/))
    await events.click(await findButton('Your own'))
    const field = screen.getByLabelText('New category')
    // Nothing typed: the chip comes back.
    await events.tab()
    expect(field).not.toBeInTheDocument()
    await events.click(button('Your own'))
    await events.type(screen.getByLabelText('New category'), 'Pets{Enter}')
    expect(await findButton('Pets')).toHaveAttribute('aria-pressed', 'true')
    expect(data.categories.at(-1)!.name).toBe('Pets')
    // One that is there already is chosen, not doubled.
    await events.click(button('Your own'))
    await events.type(screen.getByLabelText('New category'), 'drinks{Enter}')
    await waitFor(() =>
      expect(button('Drinks')).toHaveAttribute('aria-pressed', 'true'),
    )
    expect(data.categories.filter(({ code }) => !code)).toHaveLength(1)
  })

  it('keeps the minimum of the member whatever is enough', async () => {
    const { events, data } = open('/storage/stock')
    const chicken = data.items.find(({ name }) => name === 'Chicken')!
    const openSheet = async () => {
      await events.click(await findButton(/^When to buy/))
      return within(
        await screen.findByRole('dialog', { name: 'When to buy: Chicken' }),
      )
    }
    await events.click(await findButton(/^Chicken/))
    let sheet = await openSheet()
    await events.type(sheet.getByLabelText('Minimum, g'), '1.2 kg')
    // More than enough makes no sense.
    const enough = sheet.getByLabelText('Maximum, g')
    await events.type(enough, '1000')
    expect(
      sheet.getByText('The minimum has to be less than the maximum.'),
    ).toBeInTheDocument()
    expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.clear(enough)
    await events.type(enough, '2 kg')
    expect(sheet.getByLabelText('Minimum, g')).toHaveValue('1.2 kg')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect([chicken.enough, chicken.minimum]).toEqual([2000, 1200]),
    )
    // An empty one: when nothing is left.
    sheet = await openSheet()
    await events.clear(sheet.getByLabelText('Minimum, g'))
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(chicken.minimum).toBeNull())
    expect(
      await findButton(/With nothing left, buy up to 2 kg\./),
    ).toBeInTheDocument()
    sheet = await openSheet()
    await events.click(sheet.getByRole('button', { name: 'Do not suggest it' }))
    await waitFor(() =>
      expect([chicken.enough, chicken.minimum]).toEqual([null, 0]),
    )
    expect(
      await screen.findByText("It doesn't go to the shopping list by itself."),
    ).toBeInTheDocument()
  })

  it('counts a product in another way from now on', async () => {
    const { events, data } = open('/storage/stock')
    const chicken = data.items.find(({ name }) => name === 'Chicken')!
    Object.assign(chicken, { pack: 500, minimum: 300, names: ['Chicken'] })
    await events.click(await findButton(/^Chicken/))
    await events.type(await screen.findByLabelText('How much, g'), '100')
    await events.click(button('Record'))
    await waitFor(() => expect(chicken.history).toHaveLength(1))
    await events.keyboard('{Escape}')
    const edit = async () => {
      await events.click(await findButton(/^Chicken/))
      await events.click(await findButton('Edit'))
      return within(await screen.findByRole('dialog', { name: 'Edit' }))
    }
    let form = await edit()
    expect(form.queryByLabelText(/^How much there is now/)).toBeNull()
    await events.click(form.getByRole('button', { name: 'Volume' }))
    expect(form.getByText(/history of the product starts anew/)).toBeVisible()
    expect(form.getByText(/these recipes need: Chicken/)).toBeVisible()
    expect(form.getByText(/I will ask about this product again/)).toBeVisible()
    // The old size is no size in millilitres, and back it is one.
    expect(form.getByLabelText('Usual package, ml')).toHaveValue('')
    await events.click(form.getByRole('button', { name: 'Weight' }))
    expect(form.getByLabelText('Usual package, g')).toHaveValue('500')
    expect(form.queryByText(/starts anew/)).not.toBeInTheDocument()

    await events.click(form.getByRole('button', { name: 'Pieces' }))
    // Nothing is saved until it is said how much there is.
    await events.click(form.getByRole('button', { name: 'Save' }))
    expect(chicken.unit).toBe('g')
    await events.type(form.getByLabelText('How much there is now, pcs'), '2')
    await events.type(form.getByLabelText('Minimum, pcs'), '1')
    await events.type(form.getByLabelText('Maximum, pcs'), '3')
    expect(
      form.getByText('With 1 pc left, buy up to 3 pcs.'),
    ).toBeInTheDocument()
    await events.click(form.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(chicken).toMatchObject({
        unit: 'pcs',
        amount: 2,
        pack: null,
        minimum: 1,
        enough: 3,
      }),
    )
    expect(chicken.history).toHaveLength(1)
    expect(await findButton(/^Chicken\s*2 pcs/)).toBeInTheDocument()

    form = await edit()
    // The recipes have no amount of it any more.
    await events.click(form.getByRole('button', { name: 'By eye' }))
    expect(form.queryByText(/these recipes need/)).not.toBeInTheDocument()
    expect(form.queryByLabelText(/^Minimum/)).not.toBeInTheDocument()
    await events.click(form.getByRole('button', { name: 'Low' }))
    await events.click(form.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(chicken).toMatchObject({ unit: null, amount: null, level: 'low' }),
    )
  })

  it('is not offered to the list again when it is there', async () => {
    const { events } = open('/storage/stock')
    await events.click(await findButton(/^Chicken/))
    const card = within(await screen.findByRole('dialog', { name: 'Chicken' }))
    expect(
      card.getByRole('button', { name: 'To the shopping list' }),
    ).toBeInTheDocument()
    await events.click(card.getByRole('button', { name: 'Run out' }))
    expect(await card.findByText('To buy')).toBeInTheDocument()
    expect(
      card.queryByRole('button', { name: 'To the shopping list' }),
    ).not.toBeInTheDocument()
  })

  it('writes down what was taken and takes it back', async () => {
    const { events, data } = open('/storage/stock')
    await events.click(
      (await block('Meat and fish')).getByRole('button', { name: /Chicken/ }),
    )
    const card = within(await screen.findByRole('dialog', { name: 'Chicken' }))
    await events.type(card.getByLabelText('How much, g'), '0.3 kg')
    await events.click(card.getByRole('button', { name: 'Record' }))
    expect(await card.findByText('−300 g')).toBeInTheDocument()
    const chicken = data.items.find(({ name }) => name === 'Chicken')!
    expect(chicken.amount).toBe(500)
    await events.click(
      card.getByRole('button', { name: /^Take this back.*300 g/ }),
    )
    const sure = within(await screen.findByRole('alertdialog'))
    await events.click(sure.getByRole('button', { name: 'Take this back' }))
    await waitFor(() => expect(chicken.amount).toBe(800))
  })

  it('adds an item the way such things are kept', async () => {
    const { events, data } = open('/storage', emptyStorage())
    expect(await heading('What is at home?')).toBeInTheDocument()
    await events.click(button('Add things'))
    await events.click(await findButton(/^Type it in/))
    const form = within(await screen.findByRole('dialog'))
    await events.type(form.getByLabelText('Name'), 'Kefir')
    await events.tab()
    // The hint of the API: millilitres, dairy, six days.
    const size = await form.findByLabelText('Volume of one, ml')
    // Eight packages without a size say nothing yet.
    await events.clear(form.getByLabelText('How many'))
    await events.type(form.getByLabelText('How many'), '8')
    expect(form.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.type(size, '450')
    expect(form.getByText('3.6 l in all')).toBeInTheDocument()
    // The minimum starts with a third, in packages like the maximum.
    expect(form.getByLabelText('Minimum, pcs')).toHaveValue('')
    await events.type(form.getByLabelText('Maximum, pcs'), '6')
    await waitFor(() =>
      expect(form.getByLabelText('Minimum, pcs')).toHaveValue('2'),
    )
    // By the volume alone it is a third as well.
    await events.clear(size)
    await waitFor(() =>
      expect(form.getByLabelText('Minimum, ml')).toHaveValue(''),
    )
    await events.type(size, '450')
    await events.click(form.getByRole('button', { name: 'Save' }))
    expect(await heading('1 thing')).toBeInTheDocument()
    expect(data.items[0]).toMatchObject({
      name: 'Kefir',
      unit: 'ml',
      amount: 3600,
      pack: 450,
      enough: 2700,
      minimum: 900,
      shelf_days: 6,
    })
    await events.click(screen.getByRole('link', { name: 'At home' }))
    expect(await heading('Dairy and eggs')).toBeInTheDocument()

    // One is taken by a press, and the next purchase starts with the same size.
    await events.click(await findButton(/^Kefir\s*8 of 450 ml/))
    let card = within(await screen.findByRole('dialog', { name: 'Kefir' }))
    expect(card.getByLabelText('How much, ml')).toHaveValue('450')
    await events.click(card.getByRole('button', { name: 'Record' }))
    expect(await screen.findByText('7 of 450 ml')).toBeInTheDocument()
    card = within(screen.getByRole('dialog', { name: 'Kefir' }))
    expect(card.getByText(/^Eaten or used/)).toBeInTheDocument()
    await events.click(card.getByRole('button', { name: 'Top up' }))
    expect(card.getByText(/^More was bought/)).toBeInTheDocument()
    expect(card.getByLabelText('Volume of one, ml')).toHaveValue('450')
    await events.clear(card.getByLabelText('How many'))
    await events.type(card.getByLabelText('How many'), '3')
    await events.click(card.getByRole('button', { name: 'Record' }))
    await waitFor(() => expect(data.items[0].amount).toBe(4500))
  })

  it('switches to the kitchen in the bar', async () => {
    const { events, router } = open()
    const parts = within(
      await screen.findByRole('navigation', { name: 'Parts of the section' }),
    )
    const tabs = () =>
      within(screen.getByRole('navigation', { name: 'Pages of the section' }))
        .getAllByRole('link')
        .map(({ textContent }) => textContent?.replace(/[\s\d]+$/, ''))
    await waitFor(() =>
      expect(tabs()).toEqual(['Overview', 'At home', 'To buy', 'Orders']),
    )
    expect(parts.getByRole('link', { current: true })).toHaveTextContent(
      'Storage',
    )
    await events.click(parts.getByRole('link', { name: 'Kitchen' }))
    expect(router.state.location.pathname).toBe('/storage/menu')
    await waitFor(() => expect(tabs()).toEqual(['Menu', 'Recipes']))
  })

  it('offers to add what is not found', async () => {
    const { events } = open('/storage/stock')
    await events.type(await screen.findByLabelText('Find a product'), 'unicorn')
    expect(await heading('Nothing was found')).toBeInTheDocument()
    await events.click(button('Add “unicorn”'))
    const form = within(await screen.findByRole('dialog'))
    expect(form.getByLabelText('Name')).toHaveValue('unicorn')
    await events.click(form.getByRole('button', { name: 'Cancel' }))
    await events.click(button('Show everything'))
    expect(await findButton(/^Milk/)).toBeInTheDocument()
  })

  it('says what is wrong with a new thing where it is', async () => {
    const { events, data, router } = open('/storage')
    await events.click(await findButton('Add things'))
    await events.click(await findButton(/^Type it in/))
    const form = within(
      await screen.findByRole('dialog', { name: 'New thing' }),
    )
    await events.type(form.getByLabelText('Name'), 'Milk')
    await events.click(form.getByRole('button', { name: 'Save' }))
    expect(
      await form.findByText('There is one with this name already.'),
    ).toBeInTheDocument()
    expect(form.getByLabelText('Name')).toBeInvalid()
    expect(form.getByRole('button', { name: 'Save' })).toBeDisabled()

    data.isFull = true
    await events.type(form.getByLabelText('Name'), ' shake')
    await events.click(form.getByRole('button', { name: 'Save' }))
    expect(await form.findByRole('alert')).toHaveTextContent('is full')
    await events.click(form.getByRole('button', { name: /has run out/ }))
    await waitFor(() => expect(router.state.location.search).toBe('?show=gone'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows a long list by parts', async () => {
    const data = emptyStorage()
    for (let n = 1; n <= 230; n += 1)
      data.items.push(
        fakeItem(`Thing ${n}`, { category: 'grocery', amount: 1 }),
      )
    const { events } = open('/storage/stock', data)
    const shelf = await block('Groceries')
    await waitFor(() => expect(shelf.getAllByRole('button')).toHaveLength(200))
    await events.click(button('Show more · 30'))
    await waitFor(() => expect(shelf.getAllByRole('button')).toHaveLength(230))
    expect(
      screen.queryByRole('button', { name: /^Show more/ }),
    ).not.toBeInTheDocument()
  })
})

describe('the way out', () => {
  it('is a cross on the main pages and an arrow inside', async () => {
    const { events, router } = open('/storage/menu')
    await screen.findByRole('heading', { name: 'Today' })
    expect(
      screen.getByRole('link', { name: 'Close section' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Back' })).not.toBeInTheDocument()
    await events.click(screen.getByRole('link', { name: 'Settings' }))
    await events.click(await screen.findByRole('link', { name: 'Back' }))
    expect(router.state.location.pathname).toBe('/storage/menu')
  })

  it.each([
    'scan',
    'receipts',
    'settings',
    'categories',
    'reminders',
    'rules',
    'recipes/assistant',
  ])('is only an arrow on %s', async (page) => {
    open(`/storage/${page}`)
    expect(await screen.findByRole('link', { name: 'Back' })).toBeVisible()
    expect(
      screen.queryByRole('link', { name: 'Close section' }),
    ).not.toBeInTheDocument()
  })
})

describe('the card of an item', () => {
  it('has settings, and deleting under them after a question', async () => {
    const { events, data } = open('/storage/stock')
    await events.click(await findButton(/^Eggs/))
    await events.click(await findButton('Edit'))
    const form = within(await screen.findByRole('dialog', { name: 'Edit' }))
    expect(form.getByLabelText('Name')).toHaveValue('Eggs')
    await events.click(form.getByRole('button', { name: 'Delete' }))
    const question = within(
      await screen.findByRole('alertdialog', { name: 'Delete "Eggs"?' }),
    )
    expect(data.items.some(({ name }) => name === 'Eggs')).toBe(true)
    await events.click(question.getByRole('button', { name: 'Delete' }))
    await waitFor(() =>
      expect(data.items.some(({ name }) => name === 'Eggs')).toBe(false),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('receipts', () => {
  it('fill the storage after a look', async () => {
    const { events, data, calls } = open('/storage/receipts')
    expect(await heading(/^Birch/)).toBeInTheDocument()
    // The row without a name has to be named first.
    expect(button('All right')).toBeDisabled()
    await events.click(button(/A product without a name/))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByRole('switch', { name: 'Remember' })).toBeChecked()
    await events.type(sheet.getByLabelText('Name'), 'Sponges')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await events.click(await findButton('All right'))
    expect(await heading('Every receipt is sorted out')).toBeInTheDocument()
    const milk = data.items.find(({ name }) => name === 'Milk')!
    expect(milk.amount).toBe(2700)
    expect(data.items.some(({ name }) => name === 'Sponges')).toBe(true)
    expect(changesOf(calls)).toHaveLength(1)
    expect(data.receipts[0].rows.map(({ state }) => state)).toEqual([
      'added',
      'skipped',
      'added',
    ])
  })

  it('find the thing at home by a part of its name', async () => {
    const { events, calls, data } = open('/storage/receipts')
    await events.click(await findButton(/A product without a name/))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: /^In the storage/ }))
    const field = sheet.getByLabelText('Thing')
    await events.type(field, 'unicorn')
    expect(await sheet.findByText(/There is no such thing/)).toBeVisible()
    expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.clear(field)
    await events.type(field, 'egg')
    await events.click(await sheet.findByRole('option', { name: 'Eggs' }))
    expect(sheet.getByLabelText(/^How many are|^How much is one/)).toHaveValue(
      '1',
    )
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    expect(await findButton(/without a name\s*Eggs · 1 pc/)).toBeVisible()
    await events.click(button('All right'))
    const eggs = data.items.find(({ name }) => name === 'Eggs')!
    await waitFor(() =>
      expect(changesOf(calls).at(-1)).toEqual([
        'POST receipts/answers',
        {
          rows: expect.arrayContaining([
            expect.objectContaining({ item_id: eggs.id, pack: 1 }),
          ]),
        },
      ]),
    )
  })

  it('say that a refund goes out', async () => {
    const data = sampleStorage()
    const [receipt] = data.receipts
    receipt.rows = [{ ...receipt.rows[0], quantity: -1 }]
    open('/storage/receipts', data)
    expect(
      await findButton(/^Refund: Milk "Meadow".*Milk · 900 ml goes out/),
    ).toBeInTheDocument()
  })

  it('lead to Expenses while there are none', async () => {
    const data = sampleStorage()
    data.receipts = []
    open('/storage/receipts', data)
    expect(await heading('No receipts yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add a receipt' })).toHaveAttribute(
      'href',
      '/expenses/add',
    )
  })

  it('ask again about a sorted row', async () => {
    const data = sampleStorage()
    const [receipt] = data.receipts
    receipt.open = 0
    receipt.rows = [{ ...receipt.rows[0], state: 'added', item_name: 'Milk' }]
    const { events } = open('/storage/receipts', data)
    await events.click(await findButton(/Milk "Meadow"/))
    const sure = within(await screen.findByRole('alertdialog'))
    await events.click(sure.getByRole('button', { name: 'Ask again' }))
    expect(await findButton('All right')).toBeEnabled()
  })
})

describe('the shopping list', () => {
  it('counts itself, takes a line by hand and goes into the storage', async () => {
    const { events, data, router } = open('/storage/shopping', lastMilk())
    // Twelve eggs are enough, four are there: a whole pack.
    expect(await screen.findByText('10 pcs')).toBeInTheDocument()
    expect(screen.getByText('900 ml left')).toBeInTheDocument()
    await events.click(button(/Remove.*Milk/))
    await events.click(button('Remove'))
    await waitFor(() =>
      expect(screen.queryByText('Milk')).not.toBeInTheDocument(),
    )
    await events.type(
      screen.getByLabelText('Food or a household item'),
      'Batteries{Enter}',
    )
    // Its form opens at once and may be closed with nothing filled in.
    await screen.findByRole('dialog', { name: 'About it' })
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Volume', hidden: true }),
      ).toHaveAttribute('aria-pressed', 'true'),
    )
    await events.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Batteries')).toBeInTheDocument()
    expect(data.items.some(({ name }) => name === 'Batteries')).toBe(false)
    await events.click(screen.getByRole('checkbox', { name: /Eggs/ }))
    expect(
      await screen.findByRole('link', { name: 'Add a receipt' }),
    ).toHaveAttribute('href', '/expenses/add')
    await events.click(screen.getByRole('link', { name: 'Add a receipt' }))
    await events.click(await screen.findByRole('link', { name: 'Back' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/storage/shopping'),
    )
    await events.click(await findButton('Put away without a receipt'))
    // Nothing goes in before the member has seen how much.
    await screen.findByRole('dialog', { name: 'What was bought' })
    expect(data.items.find(({ name }) => name === 'Eggs')!.amount).toBe(4)
    await events.click(button('Put away: 1'))
    await waitFor(() =>
      expect(data.items.find(({ name }) => name === 'Eggs')!.amount).toBe(14),
    )
    await events.click(button(/Remove.*Batteries/))
    // Kept nowhere else.
    expect(screen.getByText(/only in the list/)).toBeInTheDocument()
    await events.click(button('Remove'))
    expect(await heading('Nothing to buy')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the menu' })).toHaveAttribute(
      'href',
      '/storage/menu',
    )
  })

  it('takes a new product with its amount and a category made on the spot', async () => {
    const { events, data } = open('/storage/shopping')
    await events.type(
      await screen.findByLabelText('Food or a household item'),
      'Cat food',
    )
    await events.click(button('Add to the list'))
    const sheet = within(
      await screen.findByRole('dialog', { name: 'About it' }),
    )
    expect(data.marks).toMatchObject([{ text: 'Cat food' }])
    expect(sheet.getByLabelText('Name')).toHaveValue('Cat food')
    await events.click(sheet.getByRole('button', { name: 'Volume' }))
    await events.click(sheet.getByRole('button', { name: 'Weight' }))
    await events.clear(sheet.getByLabelText('How many'))
    await events.type(sheet.getByLabelText('How many'), '6')
    await events.type(sheet.getByLabelText('Weight of one, g'), '85')
    // The chip becomes a field; what is typed is saved with the form.
    await events.click(sheet.getByRole('button', { name: 'Your own' }))
    await events.type(sheet.getByLabelText('New category'), 'Pets')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Cat food')).toBeInTheDocument()
    expect(screen.getByText('6 pcs')).toBeInTheDocument()
    const pets = data.categories.find(({ name }) => name === 'Pets')!
    // The words have become the product.
    await waitFor(() => expect(data.marks.some(({ text }) => text)).toBe(false))
    expect(data.items.find(({ name }) => name === 'Cat food')).toMatchObject({
      category_id: pets.id,
      amount: 0,
      pack: 85,
      unit: 'g',
    })
  })

  it('asks only how much to buy of a product that is kept already', async () => {
    const { events, data } = open('/storage/shopping')
    const before = data.items.length
    // Nothing typed yet: an empty form.
    await events.click(await findButton('Add to the list'))
    const sheet = within(
      await screen.findByRole('dialog', { name: 'Add to the list' }),
    )
    await events.type(sheet.getByLabelText('Name'), 'chicken')
    await events.tab()
    expect(await sheet.findByText(/left: 800 g/)).toBeInTheDocument()
    await events.clear(sheet.getByLabelText('Name'))
    await events.type(sheet.getByLabelText('Name'), 'tomatoes')
    await events.tab()
    expect(await sheet.findByText(/it has run out/)).toBeInTheDocument()
    await events.clear(sheet.getByLabelText('Name'))
    await events.type(sheet.getByLabelText('Name'), 'chicken')
    await events.tab()
    await sheet.findByText(/left: 800 g/)
    expect(sheet.queryByRole('group', { name: 'Category' })).toBeNull()
    await events.type(sheet.getByLabelText('Weight of one, g'), '1500')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('1.5 kg')).toBeInTheDocument()
    expect(data.items).toHaveLength(before)
  })

  it('ticks a row off only in its box; the row opens the product', async () => {
    const { events, data } = open('/storage/shopping')
    const eggs = data.items.find(({ name }) => name === 'Eggs')!
    eggs.photo_url = '/api/v1/storage/photos/eggs'
    await events.click(await findButton(/^Eggs/))
    const card = within(await screen.findByRole('dialog', { name: 'Eggs' }))
    expect(await card.findByText('Dairy and eggs')).toBeInTheDocument()
    expect(card.getByRole('img', { name: 'Photo: Eggs' })).toBeInTheDocument()
    expect(card.getByText('4 pcs of 12 pcs left')).toBeInTheDocument()
    // It is there already.
    expect(
      card.queryByRole('button', { name: 'To the shopping list' }),
    ).not.toBeInTheDocument()
    await events.keyboard('{Escape}')
    expect(screen.getByRole('checkbox', { name: /Eggs/ })).not.toBeChecked()
    expect(data.marks).toEqual([])
    // The cross asks, and no is no.
    await events.click(button(/Remove.*Eggs/))
    await events.click(button('Cancel'))
    expect(await findButton(/^Eggs/)).toBeInTheDocument()
    expect(data.marks).toEqual([])
  })

  it('makes a product of a line that was only words', async () => {
    const { events, data } = open('/storage/shopping')
    await events.type(
      await screen.findByLabelText('Food or a household item'),
      'Batteries{Enter}',
    )
    await screen.findByRole('dialog', { name: 'About it' })
    await events.keyboard('{Escape}')
    await events.click(await findButton(/^Batteries/))
    const sheet = within(
      await screen.findByRole('dialog', { name: 'About it' }),
    )
    expect(sheet.getByLabelText('Name')).toHaveValue('Batteries')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(data.marks.filter(({ text }) => text)).toHaveLength(0),
    )
    expect(data.items.at(-1)!.name).toBe('Batteries')
    expect(await screen.findAllByText('Batteries')).toHaveLength(1)
  })

  it('offers the amount of a product that is typed in the quick line', async () => {
    const { events, data } = open('/storage/shopping')
    const eggs = data.items.find(({ name }) => name === 'Eggs')!
    await events.type(
      await screen.findByLabelText('Food or a household item'),
      'eggs{Enter}',
    )
    const sheet = within(
      await screen.findByRole('dialog', { name: 'About it' }),
    )
    // As much as the list counts, and nothing that is known already.
    expect(sheet.getByLabelText('How many')).toHaveValue('10')
    expect(sheet.queryByRole('group', { name: 'Category' })).toBeNull()
    await events.clear(sheet.getByLabelText('How many'))
    await events.type(sheet.getByLabelText('How many'), '20')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('20 pcs')).toBeInTheDocument()
    expect(data.marks).toMatchObject([{ item_id: eggs.id, amount: 20 }])
  })

  it('goes shelf by shelf when it is long', async () => {
    const data = emptyStorage()
    for (const name of ['Milk', 'Cream', 'Cheese', 'Eggs'])
      data.items.push(fakeItem(name, { category: 'dairy', minimum: 1 }))
    for (const name of ['Beef', 'Fish', 'Ham'])
      data.items.push(fakeItem(name, { category: 'meat', minimum: 1 }))
    open('/storage/shopping', data)
    const meat = await block('Meat and fish')
    expect(meat.getAllByRole('checkbox')).toHaveLength(3)
  })
})

describe('orders', () => {
  const order = {
    amount: null,
    unit: null,
    pack: null,
    url: null,
    note: null,
    received_on: null,
    item_id: null,
  }
  type Events = ReturnType<typeof open>['events']
  /** Presses the button that names the next stage, and agrees. */
  const move = async (events: Events, label: string, yes: string) => {
    await events.click(await findButton(label))
    await events.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: yes,
      }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    )
  }

  it('go stage by stage and leave for the archive', async () => {
    const { events, data, router } = open('/storage/orders', emptyStorage())
    expect(await heading('Nothing to order')).toBeInTheDocument()
    // On the list at once; the form over it may be closed.
    await events.type(
      screen.getByLabelText('What to order'),
      'Water filters{Enter}',
    )
    const form = within(await screen.findByRole('dialog', { name: 'Order' }))
    expect(data.orders).toMatchObject([{ name: 'Water filters' }])
    await events.type(form.getByLabelText('Link'), 'not a link')
    await events.tab()
    expect(form.getByText(/does not look like/)).toBeInTheDocument()
    await events.clear(form.getByLabelText('Link'))
    await events.type(form.getByLabelText('Link'), 'shop.example.test/f')
    expect(
      form.getByRole('link', { name: 'Open shop.example.test' }),
    ).toHaveAttribute('href', 'https://shop.example.test/f')
    await events.type(form.getByLabelText('Note'), 'For the jug')
    await events.click(form.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('For the jug · shop.example.test'),
    ).toBeInTheDocument()
    // Nothing moves before the answer.
    await events.click(await findButton('Water filters: On the way'))
    await events.click(await findButton('Cancel'))
    expect(data.orders[0].state).toBe('to_order')
    await move(events, 'Water filters: On the way', 'Yes, on the way')
    expect(await heading('On the way')).toBeInTheDocument()
    await move(events, 'Water filters: To pick up', 'Yes, to pick up')
    expect(await heading('To pick up')).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: 'Orders 1' }),
    ).toBeInTheDocument()
    await events.click(await findButton('Water filters: Received'))
    await events.click(await findButton(/^Keep among the products/))
    const item = within(
      await screen.findByRole('dialog', { name: 'Keep among the products' }),
    )
    expect(item.getByLabelText('Name')).toHaveValue('Water filters')
    // Next time it comes to the orders by itself.
    expect(item.getByRole('button', { name: 'By order' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await waitFor(() =>
      expect(item.getByRole('button', { name: 'Volume' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    )
    await events.type(item.getByLabelText('Volume of one, ml'), '500')
    await events.click(item.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Added to the storage')).toBeInTheDocument()
    expect(data.items).toMatchObject([
      {
        name: 'Water filters',
        amount: 500,
        by_order: true,
        order_url: 'https://shop.example.test/f',
      },
    ])
    // Nothing that has come stays on the page; a mistake is taken back in the archive.
    expect(await heading('Nothing to order')).toBeInTheDocument()
    expect(screen.queryByText('Water filters')).not.toBeInTheDocument()
    await events.click(
      await screen.findByRole('link', { name: 'Archive of orders' }),
    )
    expect(router.state.location.pathname).toBe('/storage/orders/archive')
    await events.click(await findButton(/^Water filters/))
    await events.click(await findButton('To pick up'))
    await events.click(button('Save'))
    expect(await heading('The archive is empty so far')).toBeInTheDocument()
    expect(data.items[0].amount).toBe(0)
  })

  it('say how much only when the member wants it', async () => {
    const { events, data } = open('/storage/orders', emptyStorage())
    const write = async (words: string) => {
      await events.type(
        await screen.findByLabelText('What to order'),
        `${words}{Enter}`,
      )
      await screen.findByRole('dialog', { name: 'Order' })
    }
    // A chair is one chair: nothing about amounts is asked or kept.
    await write('Office chair')
    expect(screen.queryByLabelText('How many')).not.toBeInTheDocument()
    await events.type(screen.getByLabelText('Note'), 'Grey')
    await events.click(button('Save'))
    expect(await screen.findByText('Grey')).toBeInTheDocument()
    expect(data.orders).toMatchObject([{ amount: null, unit: null }])
    await write('Shampoo')
    await events.click(button('Say how many, a weight or a volume'))
    await events.click(button('Volume'))
    await events.type(screen.getByLabelText('How many'), '2')
    expect(button('Save')).toBeDisabled()
    await events.type(screen.getByLabelText('Volume of one, ml'), '400')
    await events.click(button('Save'))
    expect(await screen.findByText('2 pcs of 400 ml')).toBeInTheDocument()
    // It is asked about with the same numbers once it has come.
    await events.click(await findButton(/^Shampoo(?!:)/))
    expect(screen.getByLabelText('Volume of one, ml')).toHaveValue('400')
    await events.click(button('Received'))
    await events.click(button('Save'))
    await events.click(await findButton(/^Keep among the products/))
    expect(await screen.findByLabelText('Volume of one, ml')).toHaveValue('400')
    expect(screen.getByLabelText('How many')).toHaveValue('2')
    await events.click(button('Save'))
    await waitFor(() =>
      expect(data.items).toMatchObject([
        { name: 'Shampoo', unit: 'ml', amount: 800, pack: 400 },
      ]),
    )
  })

  it('take in what is always ordered and runs out', async () => {
    const data = emptyStorage()
    const rinse = fakeItem('Mouthwash', {
      category: 'hygiene',
      unit: 'ml',
      amount: 500,
      pack: 500,
      minimum: 500,
      enough: 1500,
      by_order: true,
      order_url: 'https://shop.example.test/rinse',
    })
    data.items.push(rinse)
    const { events, router } = open('/storage', data)
    // Among what runs out, like everything else, with a way to the orders alone.
    expect(
      (await block('Running out')).getByText('Mouthwash'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'To the shopping list' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Orders 1' })).toBeInTheDocument()
    await events.click(screen.getByRole('link', { name: 'To the orders' }))
    expect(router.state.location.pathname).toBe('/storage/orders')
    expect(
      await screen.findByText('2 pcs of 500 ml · 1 of 3 pcs left'),
    ).toBeInTheDocument()
    // Looked at and closed, it is still only counted.
    await events.click(await findButton(/^Mouthwash2/))
    expect(
      await screen.findByRole('link', { name: 'Open shop.example.test' }),
    ).toBeInTheDocument()
    await events.click(button('Save'))
    expect(data.orders).toHaveLength(0)
    await move(events, 'Mouthwash: On the way', 'Yes, on the way')
    expect(data.orders).toMatchObject([
      { item_id: rinse.id, amount: 1000, state: 'ordered' },
    ])
    // The storage knows that more is coming.
    await events.click(await screen.findByRole('link', { name: 'At home' }))
    expect(await screen.findByText('On the way')).toBeInTheDocument()
    await events.click(await screen.findByRole('link', { name: 'Orders' }))
    // Any stage by hand, in the order itself. About a product: how much has come.
    await events.click(await findButton(/^Mouthwash2/))
    await events.click(await findButton('Received'))
    await events.click(button('Save'))
    expect(data.orders[0].state).toBe('ordered')
    await events.click(await findButton(/^Keep among the products/))
    expect(await screen.findByLabelText('How many')).toHaveValue('2')
    await events.click(button('Save'))
    await waitFor(() => expect(rinse.amount).toBe(1500))
    expect(data.orders[0].state).toBe('received')
  })

  it('may bring nothing into the storage, or be deleted', async () => {
    const data = sampleStorage()
    data.items.push(
      fakeItem('Mouthwash', { unit: 'pcs', minimum: 1, by_order: true }),
    )
    data.orders.push(
      { ...order, id: 'chair', name: 'Chair', state: 'ready' },
      { ...order, id: 'rug', name: 'Rug', state: 'to_order' },
    )
    const count = data.items.length
    const { events } = open('/storage/orders', data)
    await events.click(await findButton('Chair: Received'))
    await events.click(await findButton(/^Don't keep/))
    await waitFor(() => expect(data.orders[0].state).toBe('received'))
    expect(data.items).toHaveLength(count)
    await waitFor(() =>
      expect(screen.queryByText('Chair')).not.toBeInTheDocument(),
    )
    await events.click(await findButton('Rug'))
    await events.click(await findButton('Delete'))
    await events.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Delete',
      }),
    )
    await waitFor(() => expect(data.orders).toHaveLength(1))
    // What is only counted is taken off the list, and stays in the storage.
    await events.click(await findButton(/^Mouthwash(?!:)/))
    await events.click(await findButton('Remove'))
    await events.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Remove',
      }),
    )
    expect(await heading('Nothing to order')).toBeInTheDocument()
    expect(data.items).toHaveLength(count)
  })
})

describe('the photo of a product', () => {
  const picture = new File(['x'], 'milk.png', { type: 'image/png' })
  const pick = (events: ReturnType<typeof open>['events']) =>
    events.upload(screen.getByTestId('item-photo'), picture)

  it('is added in the card, and taken off after a question', async () => {
    const { events, data } = open('/storage/stock')
    const milk = data.items.find(({ name }) => name === 'Milk')!
    await events.click(await findButton(/^Milk/))
    await findButton('Add a photo')
    await pick(events)
    expect(
      await screen.findByRole('img', { name: 'Photo: Milk' }),
    ).toHaveAttribute('src', milk.photo_url)
    await events.click(button('Remove the photo'))
    expect(milk.photo_url).not.toBeNull()
    await events.click(button('Remove the photo'))
    await waitFor(() => expect(milk.photo_url).toBeNull())
    expect(await findButton('Add a photo')).toBeInTheDocument()
  })

  it('goes with a new product', async () => {
    const { events, data } = open('/storage')
    await events.click(await findButton('Add things'))
    await events.click(await findButton(/^Type it in/))
    await events.type(screen.getByLabelText('Name'), 'Oat milk')
    await pick(events)
    expect(await screen.findByRole('img')).toHaveAttribute('src', 'blob:photo')
    await events.click(button('Save'))
    await waitFor(() =>
      expect(data.items.at(-1)).toMatchObject({
        name: 'Oat milk',
        photo_url: expect.stringContaining('/photos/'),
      }),
    )
  })

  it('has to be a picture', async () => {
    const { events } = open('/storage/stock')
    await events.click(await findButton(/^Milk/))
    await findButton('Add a photo')
    vi.mocked(shrinkPhoto).mockRejectedValueOnce(new Error('Not a picture'))
    await pick(events)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})

describe('the shopping mode', () => {
  const box = (name: RegExp) => screen.findByRole('checkbox', { name })

  it('has the list and nothing else, and keeps rows in their places', async () => {
    const { events, data, router } = open('/storage/shopping', lastMilk())
    await events.click(
      await screen.findByRole('link', { name: 'Shopping mode' }),
    )
    expect(router.state.location.pathname).toBe('/storage/shopping/shop')
    // The list stays on the screen until the code of this page has come.
    expect(await screen.findByRole('progressbar')).toBeInTheDocument()
    expect(await box(/Eggs/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull()
    expect(screen.getByText('10 pcs')).toBeInTheDocument()
    const names = () =>
      screen.getAllByRole('checkbox').map((one) => one.ariaLabel)
    const before = names()
    await events.click(await box(/Eggs/))
    expect(await box(/Eggs/)).toBeChecked()
    await waitFor(() => expect(data.marks[0].checked).toBe(true))
    expect(names()).toEqual(before)
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '1',
    )
    for (const one of screen.getAllByRole('checkbox', { checked: false }))
      await events.click(one)
    expect(await heading('Everything is in the cart')).toBeInTheDocument()
    await events.click(button('Put away without a receipt'))
    await events.click(await findButton(/^Put away: /))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/storage/shopping'),
    )
    expect(data.items.find(({ name }) => name === 'Eggs')!.amount).toBe(14)
  })

  it('shows the photo larger', async () => {
    const data = sampleStorage()
    data.items.find(({ name }) => name === 'Eggs')!.photo_url = '/eggs'
    const { events } = open('/storage/shopping/shop', data)
    await events.click(await findButton('Show the photo: Eggs'))
    expect(
      within(await screen.findByRole('dialog', { name: 'Eggs' })).getByRole(
        'img',
      ),
    ).toHaveAttribute('src', '/eggs')
  })

  it('folds a shelf away once everything on it is taken', async () => {
    const data = emptyStorage()
    for (const name of ['Milk', 'Cream', 'Cheese', 'Curd', 'Butter'])
      data.items.push(fakeItem(name, { category: 'dairy', minimum: 1 }))
    for (const name of ['Beef', 'Fish'])
      data.items.push(fakeItem(name, { category: 'meat', minimum: 1 }))
    const { events } = open('/storage/shopping/shop', data)
    await block('Meat and fish')
    await events.click(await box(/Beef/))
    expect(await box(/Beef/)).toBeChecked()
    await events.click(await box(/Fish/))
    await events.click(await findButton(/^In the cart/))
    expect(await box(/Beef/)).toBeChecked()
    // A slip is taken back there.
    await events.click(await box(/Beef/))
    await block('Meat and fish')
  })

  it('ticks without a network and sends it later', async () => {
    const { events, data } = open('/storage/shopping/shop', lastMilk())
    await box(/Eggs/)
    act(() => onlineManager.setOnline(false))
    await events.click(await box(/Eggs/))
    expect(await box(/Eggs/)).toBeChecked()
    expect(screen.getByText('1 change will sync later')).toBeInTheDocument()
    expect(data.marks).toEqual([])
    act(() => onlineManager.setOnline(true))
    await waitFor(() => expect(data.marks[0]?.checked).toBe(true))
    expect(await box(/Eggs/)).toBeChecked()
  })
})

describe('what was bought without a receipt', () => {
  /** A cart with one thing of every kind. */
  const bought = async () => {
    const data = emptyStorage()
    data.items.push(
      fakeItem('Eggs', { unit: 'pcs', amount: 0 }),
      fakeItem('Butter', { unit: 'g', amount: 0, pack: 200 }),
      fakeItem('Cheese', { unit: 'g', amount: 0 }),
      fakeItem('Tea', { unit: null, level: 'none' }),
    )
    const mark = { hidden: false, checked: true }
    const planned: Record<string, number> = { Eggs: 10, Butter: 400 }
    for (const { id, name } of data.items)
      data.marks.push({
        ...mark,
        id: `row-${name}`,
        item_id: id,
        text: null,
        amount: planned[name] ?? null,
      })
    data.marks.push({
      ...mark,
      id: 'row-napkins',
      item_id: null,
      text: 'Napkins',
      amount: null,
    })
    const opened = open('/storage/shopping', data)
    const { events } = opened
    await events.click(await findButton('Put away without a receipt'))
    await screen.findByRole('dialog', { name: 'What was bought' })
    const amount = (name: string) =>
      data.items.find((one) => one.name === name)?.amount
    return { ...opened, data, amount }
  }

  it('takes the numbers of the list, and asks where there is none', async () => {
    const { events, data, amount } = await bought()
    expect(button(/^Eggs10 pcs/)).toBeInTheDocument()
    expect(button(/^Butter.*2 of 200 g.*400 g/)).toBeInTheDocument()
    expect(button(/^Tea.*Enough/i)).toBeInTheDocument()
    expect(button(/^Cheese.*How much\?/)).toBeInTheDocument()
    expect(
      screen.getByText(/1 thing stays in the cart until you say/),
    ).toBeInTheDocument()
    await events.click(button('Eggs: more'))
    await events.click(button('Eggs: more'))
    await events.click(button('Butter: less'))
    await events.click(button('Put away: 3'))
    expect(await screen.findByText('3 purchases put away')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect([amount('Eggs'), amount('Butter'), amount('Cheese')]).toEqual([
      12, 200, 0,
    ])
    // Words are gone, the cheese still waits.
    expect(data.marks).toMatchObject([{ id: 'row-Cheese', checked: true }])
    expect(data.items.some(({ name }) => name === 'Napkins')).toBe(false)
  })

  it('takes the exact amount and the day it is good until', async () => {
    const { events, data, amount } = await bought()
    await events.click(button(/^Cheese.*How much/))
    const sheet = within(await screen.findByRole('dialog', { name: 'Cheese' }))
    const save = sheet.getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    await events.type(sheet.getByLabelText('Weight of one, g'), '0,3')
    fireEvent.change(sheet.getByLabelText('Good until'), {
      target: { value: '2026-12-30' },
    })
    await events.click(save)
    expect(button(/^CheeseUntil.*300 g/)).toBeInTheDocument()
    expect(screen.queryByText(/stays in the cart/)).not.toBeInTheDocument()
    await events.click(button('Put away: 4'))
    await waitFor(() => expect(amount('Cheese')).toBe(300))
    const cheese = data.items.find(({ name }) => name === 'Cheese')!
    expect(cheese.expires_on).toBe('2026-12-30')
  })

  it('keeps words as a thing when the member wants it', async () => {
    const { events, data } = await bought()
    await events.click(button(/^Napkins/))
    const sheet = within(await screen.findByRole('dialog', { name: 'Napkins' }))
    expect(sheet.queryByLabelText('How many')).not.toBeInTheDocument()
    await events.click(
      sheet.getByRole('button', { name: /^Keep it in the storage/ }),
    )
    await events.click(sheet.getByRole('button', { name: 'Pieces' }))
    const count = sheet.getByLabelText('How many')
    await events.clear(count)
    await events.type(count, '2')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    expect(button(/^NapkinsA new thing, 2 pcs/)).toBeInTheDocument()
    await events.click(button('Put away: 4'))
    await waitFor(() =>
      expect(data.items.find(({ name }) => name === 'Napkins')).toMatchObject({
        unit: 'pcs',
        amount: 2,
      }),
    )
  })

  it('puts what was not bought back on the list', async () => {
    const { events, data, amount } = await bought()
    await events.click(button('Cheese: not bought, back to the list'))
    await waitFor(() =>
      expect(data.marks.find(({ id }) => id === 'row-Cheese')!.checked).toBe(
        false,
      ),
    )
    expect(
      screen.getByRole('dialog', { name: 'What was bought' }),
    ).toBeInTheDocument()
    expect(button('Put away: 3')).toBeEnabled()
    // Nothing is stored by closing the window.
    await events.click(button('Cancel'))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(amount('Eggs')).toBe(0)
  })

  it('asks before what was typed is lost', async () => {
    const { events, amount } = await bought()
    await events.click(button('Eggs: more'))
    await events.click(button('Cancel'))
    expect(
      await screen.findByText('The purchases are not in the storage yet.'),
    ).toBeInTheDocument()
    expect(amount('Eggs')).toBe(0)
  })

  it('only crosses out when there is nothing to store', async () => {
    const data = emptyStorage()
    data.marks.push({
      id: 'row',
      item_id: null,
      text: 'Napkins',
      amount: null,
      hidden: false,
      checked: true,
    })
    const { events } = open('/storage/shopping', data)
    await events.click(await findButton('Put away without a receipt'))
    await events.click(await findButton('Cross out of the list'))
    expect(
      await screen.findByText('Crossed out of the list'),
    ).toBeInTheDocument()
    expect(data.marks).toEqual([])
  })
})

describe('the menu', () => {
  it('plans a dish in one tap, for as many as usual', async () => {
    const { events, data } = open('/storage/menu')
    await events.click(await findButton('Add a dish: Tomorrow'))
    const sheet = within(
      await screen.findByRole('dialog', { name: 'Tomorrow' }),
    )
    await events.type(sheet.getByLabelText('Find a recipe'), 'unicorn')
    expect(await sheet.findByText(/^No such recipe/)).toBeInTheDocument()
    await events.click(sheet.getByRole('button', { name: 'Show every recipe' }))
    await events.click(
      await sheet.findByRole('button', { name: /Tomato soup/ }),
    )
    expect(await screen.findByText('Missing: Tomatoes')).toBeInTheDocument()
    expect(data.meals[1]).toMatchObject({ date: '2026-12-26', portions: 2 })
  })

  it('takes the food out when the dish is cooked', async () => {
    const { events, data } = open('/storage/menu')
    await events.click(await findButton(/Chicken with rice/))
    const sheet = within(await screen.findByRole('dialog'))
    await events.click(sheet.getByRole('button', { name: 'More portions' }))
    await waitFor(() => expect(data.meals[0].portions).toBe(3))
    await events.click(sheet.getByRole('button', { name: 'Cooked it' }))
    const result = within(
      await screen.findByRole('dialog', { name: 'Chicken with rice' }),
    )
    expect(
      await result.findByText('Taken out: Chicken 600 g, Cream 150 g'),
    ).toBeInTheDocument()
    // Nobody measures rice.
    await events.click(
      within(result.getByRole('group', { name: 'Rice' })).getByRole('button', {
        name: 'Low',
      }),
    )
    await waitFor(() =>
      expect(data.items.find(({ name }) => name === 'Rice')!.level).toBe('low'),
    )
  })
})

describe('recipes', () => {
  it('are counted for the chosen number of portions', async () => {
    const { events, data } = open('/storage/recipes')
    await events.click(
      await screen.findByRole('link', { name: /Chicken with rice/ }),
    )
    const food = await block('Ingredients')
    expect(food.getByText('400 g')).toBeInTheDocument()
    for (let more = 0; more < 3; more += 1)
      await events.click(button('More portions'))
    expect(await screen.findByText('1 kg')).toBeInTheDocument()
    expect(await screen.findByText('missing')).toBeInTheDocument()
    await events.click(button('Add to the menu'))
    await waitFor(() => expect(data.meals).toHaveLength(2))
    expect(data.meals[1].portions).toBe(5)
  })

  it('have their steps one under another, whoever numbered them', async () => {
    expect(stepsOf('1. Cut.\n2) Fry 2 eggs.\n\n- Serve.')).toEqual([
      'Cut.',
      'Fry 2 eggs.',
      'Serve.',
    ])
    const { events } = open('/storage/recipes')
    await events.type(await screen.findByLabelText('Find a recipe'), 'unicorn')
    expect(await heading('Nothing was found')).toBeInTheDocument()
    await events.click(button('Show every recipe'))
    expect(
      await screen.findByRole('link', { name: /Tomato soup/ }),
    ).toBeInTheDocument()
  })

  it('come from an assistant and are looked through', async () => {
    const { events, data, router } = open('/storage/recipes/assistant')
    const copied = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue()
    await events.type(await screen.findByLabelText('Wishes'), 'no fish')
    const copy = await findButton('Copy the request')
    await waitFor(() => expect(copy).toBeEnabled())
    await events.click(copy)
    expect(copied.mock.calls[0][0]).toContain('Wishes: no fish')

    await events.click(button('Paste the text'))
    await events.click(await screen.findByLabelText(/assistant.s answer/))
    await events.paste('Sorry, no.')
    await events.click(button('Check'))
    expect(await screen.findByRole('alert')).toHaveTextContent('JSON')

    const dish = { portions: 2, minutes: 10, text: null }
    const recipes = [
      { ...dish, name: 'Omelette', ingredients: [{ name: 'Eggs', amount: 4 }] },
      { ...dish, name: 'Porridge', ingredients: [{ name: 'Oats' }] },
      { ...dish, name: 'Tomato soup', ingredients: [{ name: 'Tomatoes' }] },
    ]
    await events.click(button('Paste the text'))
    await events.click(await screen.findByLabelText(/assistant.s answer/))
    await events.paste(`Here: ${JSON.stringify({ recipes })}`)
    await events.click(button('Check'))
    await events.click(
      await screen.findByRole('checkbox', { name: /Porridge/ }),
    )
    expect(
      screen.getByText('10 min · 1 product · gets updated'),
    ).toBeInTheDocument()
    // A look back does not lose what was asked for.
    await events.click(button('Back'))
    expect(await screen.findByLabelText('Wishes')).toHaveValue('no fish')
    await events.click(button('Paste the text'))
    await events.click(await screen.findByLabelText(/assistant.s answer/))
    await events.paste(JSON.stringify({ recipes }))
    await events.click(button('Check'))
    await events.click(
      await screen.findByRole('checkbox', { name: /Porridge/ }),
    )
    await events.click(button('Save the recipes: 2'))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/storage/recipes'),
    )
    const names = data.recipes.map(({ name }) => name)
    expect(names).toContain('Omelette')
    expect(names).not.toContain('Porridge')
  })
})

describe('the household', () => {
  it('invites by a link shown once', async () => {
    const { events } = open('/storage/settings')
    expect(await screen.findByText('Demo User')).toBeInTheDocument()
    await events.click(button('Invite'))
    expect(await screen.findByLabelText('Link')).toHaveValue(
      `https://lifebase.example.test/storage/join/${'x'.repeat(32)}`,
    )
  })

  it('invites nobody once it is full', async () => {
    const data = sampleStorage()
    data.full = true
    open('/storage/settings', data)
    expect(await screen.findByText(/^A storage holds no more/)).toBeVisible()
    expect(button('Invite')).toBeDisabled()
  })

  it('warns before the own storage goes', async () => {
    const data = sampleStorage()
    data.invite = { members: ['Ann', 'Ben'], mine: false, in_use: true }
    const { events, calls, router } = open('/storage/join/some-token', data)
    expect(await screen.findByText(/Ann, Ben/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Keep mine' })).toHaveAttribute(
      'href',
      '/storage',
    )
    await events.click(button('Delete mine and join'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/storage'))
    expect(changesOf(calls)).toEqual([
      ['POST household/join', { token: 'some-token', leave: true }],
    ])
    // The used link is not asked about again: the page would call it broken.
    expect(calls.filter(({ path }) => path.includes('/invites/'))).toHaveLength(
      1,
    )
  })

  it('says when a link does not work', async () => {
    open('/storage/join/old')
    expect(await heading('The link does not work')).toBeInTheDocument()
  })

  it('has categories of its own', async () => {
    const { events, data } = open('/storage/categories')
    await events.click(await findButton('Add a category'))
    const name = await screen.findByLabelText('Name')
    await events.type(name, 'groceries')
    expect(name).toBeInvalid()
    expect(button('Save')).toBeDisabled()
    await events.clear(name)
    await events.type(name, 'Pets')
    await events.click(button('Save'))
    expect(await findButton('Pets')).toBeInTheDocument()
    expect(data.categories.at(-1)?.name).toBe('Pets')
  })

  it('forgets an answer about receipts', async () => {
    const data = sampleStorage()
    data.rules.push({ id: 'one', name: 'Bag', item_name: null })
    const { events } = open('/storage/rules', data)
    await events.click(await findButton(/Bag/))
    await events.click(button('Forget'))
    await waitFor(() => expect(data.rules).toEqual([]))
  })
})

describe('Today', () => {
  it('asks whether there is some left in a window over it', async () => {
    const data = sampleStorage()
    const kind = 'storage.check'
    const { events } = open(
      '/',
      data,
      undefined,
      fakeReminders(
        [demoReminder(kind, { trigger: 'waiting', repeat: null })],
        {
          [kind]: { title: 'Milk', count: 1 },
        },
      ),
    )
    // The main task of a day without a workout.
    expect(await heading('Milk')).toBeInTheDocument()
    expect(
      screen.getByText('Not bought for a while. Any left?'),
    ).toBeInTheDocument()
    await events.click(button('Answer'))
    const sheet = within(
      await screen.findByRole('dialog', { name: 'Is there any left at home?' }),
    )
    const milk = await sheet.findByRole('group', { name: 'Milk' })
    await events.click(within(milk).getByRole('button', { name: 'Run out' }))
    await waitFor(() =>
      expect(data.items.find(({ name }) => name === 'Milk')!.amount).toBe(0),
    )
  })

  it('leads to the section with what matters now, in Russian too', async () => {
    await i18n.changeLanguage('ru')
    const { events, router } = open('/', sampleStorage(), {
      ...member,
      locale: 'ru',
    })
    const links = await screen.findAllByRole('link', {
      name: new RegExp(i18n.t('sections.storage.title')),
    })
    await events.click(links[0])
    expect(router.state.location.pathname).toBe('/storage')
    expect(
      await screen.findByRole('button', {
        name: storageTexts.ru.home.addMany,
      }),
    ).toBeInTheDocument()
  })
})

/** What the camera sees, look by look, and what a photo has. */
const frames: (string | null)[] = []
const photo = vi.hoisted(() => ({ code: null as string | null }))
vi.mock('./scanCode', () => ({
  scanFrame: () => frames.shift() ?? null,
  scanPhoto: async () => photo.code,
}))

/** A camera of the browser, which jsdom does not have. */
function fakeCamera(answer: () => Promise<MediaStream>) {
  vi.stubGlobal(
    'navigator',
    Object.create(navigator, {
      mediaDevices: { value: { getUserMedia: answer } },
    }),
  )
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
}

const MILK = '4870000000012'
const NEW = '4870000000029'

describe('bar codes', () => {
  const stop = vi.fn<() => void>()
  const working = async () => {
    const track = Object.assign(new EventTarget(), { stop })
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: only the tracks are used
    return { getTracks: () => [track] } as unknown as MediaStream
  }
  afterEach(() => {
    frames.length = 0
    photo.code = null
    stop.mockClear()
    sessionStorage.clear()
  })
  const typeCode = async (
    events: ReturnType<typeof userEvent.setup>,
    code: string,
  ) => {
    const type = screen.queryByRole('button', { name: 'Type the digits' })
    if (type) await events.click(type)
    await events.type(
      screen.getByLabelText('Digits under the bar code'),
      `${code}{Enter}`,
    )
  }

  it('come from the camera one after another and go to storage at once', async () => {
    fakeCamera(working)
    // One look is not enough, and the same package in sight is not two.
    frames.push(MILK, MILK, MILK, NEW, null, NEW, NEW)
    const { events, calls, data, router } = open('/storage')
    await events.click(await findButton('Add things'))
    expect(screen.getByText(/Do not add them again/)).toBeInTheDocument()
    await events.click(await screen.findByRole('link', { name: /^Scan bar/ }))
    expect(await findButton(/^Milk\s*900 ml/)).toBeInTheDocument()
    expect(await findButton(/^Unknown bar code/)).toBeInTheDocument()
    await events.click(button('Milk: more'))
    expect(button(/^Milk\s*2 of 900 ml\s*1.8 l/)).toBeInTheDocument()

    // Nobody knows the other one yet: the member says what it is.
    await events.click(button(/^Unknown bar code/))
    const sheet = within(await screen.findByRole('dialog'))
    await events.type(sheet.getByLabelText('Name'), 'Tea')
    await events.click(sheet.getByRole('button', { name: 'Pieces' }))
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    expect(await findButton('Tea: more')).toBeInTheDocument()

    await events.click(button('Add to storage: 2'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/storage'))
    await waitFor(() => expect(stop).toHaveBeenCalled())
    const amountOf = (name: string) =>
      data.items.find((one) => one.name === name)
    expect(amountOf('Milk')?.amount).toBe(2700)
    expect(amountOf('Tea')?.barcodes[0].code).toBe(NEW)
    expect(changesOf(calls).at(-1)![0]).toBe('POST scans')
    expect(sessionStorage).toHaveLength(0)
  })

  it('do not add again what a receipt has brought', async () => {
    const data = sampleStorage()
    const milk = data.items.find(({ name }) => name === 'Milk')!
    data.received = { [milk.id]: 900 }
    const { events } = open('/storage/scan', data)
    // Without a camera the digits still work.
    expect(await screen.findByText(/camera did not open/)).toBeInTheDocument()
    await typeCode(events, MILK)
    expect(
      await screen.findByText(/900 ml already added by a receipt/),
    ).toBeInTheDocument()
    expect(button('Add to storage: 0')).toBeDisabled()
    await events.click(button('Milk: more'))
    await events.click(button('Add to storage: 1'))
    await waitFor(() => expect(milk.amount).toBe(1800))
  })

  it('take an exact amount and a date', async () => {
    const { events, calls } = open('/storage/scan')
    await screen.findByText(/camera did not open/)
    await typeCode(events, MILK)
    await events.click(await findButton(/^Milk\s*900 ml/))
    const sheet = within(await screen.findByRole('dialog', { name: 'Milk' }))
    const field = sheet.getByLabelText('Volume of one, ml')
    await events.clear(field)
    await events.type(field, '500')
    await events.type(sheet.getByLabelText('Good until'), '2026-12-30')
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await events.click(await findButton('Add to storage: 1'))
    await waitFor(() =>
      expect(changesOf(calls).at(-1)).toEqual([
        'POST scans',
        {
          lines: [
            expect.objectContaining({
              amount: 500,
              pack: 500,
              expires_on: '2026-12-30',
            }),
          ],
        },
      ]),
    )
  })

  it('refuse what is not a code of goods', async () => {
    const { events } = open('/storage/scan')
    await screen.findByText(/camera did not open/)
    await typeCode(events, '123')
    expect(await screen.findByText(/not a bar code of goods/)).toBeVisible()
    const field = screen.getByLabelText('Digits under the bar code')
    expect(field).toBeInvalid()
    expect(field).toHaveValue('123')
    expect(screen.queryByText('Scanned')).not.toBeInTheDocument()
  })

  it('give way to a receipt when its code comes into sight', async () => {
    fakeCamera(working)
    frames.push('https://receipt.example.test/?i=1')
    const { calls, events, router } = open('/storage/scan')
    await events.click(
      await screen.findByRole('link', { name: 'Add a receipt' }),
    )
    expect(router.state.location.pathname).toBe('/expenses/add')
    // It is sent at once, and once; the link can be corrected if it did not work.
    await events.click(await findButton('Correct the link'))
    expect(
      await screen.findByDisplayValue('https://receipt.example.test/?i=1'),
    ).toBeInTheDocument()
    expect(changesOf(calls)).toEqual([
      [
        'POST /api/v1/expenses/receipts',
        { url: 'https://receipt.example.test/?i=1' },
      ],
    ])
    expect(router.state.location.state).toEqual({ from: '/storage/scan' })
  })

  it('are read in a photo when the camera is closed', async () => {
    fakeCamera(() => Promise.reject(new DOMException('no', 'NotAllowedError')))
    const { events } = open('/storage/scan')
    expect(
      await screen.findByText(/may not use the camera/),
    ).toBeInTheDocument()
    const file = screen.getByLabelText('Photo of the bar code')
    await events.upload(file, new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByText(/^No code can be seen/)).toBeInTheDocument()
    photo.code = MILK
    await events.upload(file, new File(['x'], 'b.jpg', { type: 'image/jpeg' }))
    expect(await findButton('Milk: more')).toBeInTheDocument()
    expect(screen.queryByText(/^No code can be seen/)).not.toBeInTheDocument()
  })

  it('are linked and unlinked from the card of an item', async () => {
    const { events, data, router } = open('/storage/stock')
    const eggs = data.items.find(({ name }) => name === 'Eggs')!
    await events.click(await findButton(/^Eggs/))
    await events.click(
      await screen.findByRole('link', { name: 'Link a bar code' }),
    )
    expect(
      await screen.findByText(/will know "Eggs" by it/),
    ).toBeInTheDocument()
    await screen.findByText(/camera did not open/)
    await typeCode(events, NEW)
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByLabelText(/^How much is in one package/)).toHaveValue(
      '10',
    )
    await events.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/storage/stock'),
    )
    expect(eggs.barcodes).toEqual([
      { id: expect.any(String), code: NEW, pack: 10 },
    ])
    await events.click(await findButton(/^Eggs/))
    await events.click(await findButton(`Remove the bar code: ${NEW}`))
    await waitFor(() => expect(eggs.barcodes).toEqual([]))
  })
})
