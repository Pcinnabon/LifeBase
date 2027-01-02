import type {
  CartPutAway,
  HouseholdInvitePreview,
  HouseholdMemberResponse,
  MealResponse,
  RecipeData,
  RecipeResponse,
  RecipesCheck,
  ShoppingLineResponse,
  StockBarcodeFound,
  StockCheck,
  StockItemCreate,
  StockItemDetails,
  StockItemResponse,
  StockItemUpdate,
  StockLevel,
  StockMovementResponse,
  StockScanLine,
  StockUnit,
  StorageCategoryResponse,
  StorageOrderResponse,
  StorageOverview,
  StorageReceiptAnswer,
  StorageReceiptResponse,
  StorageReceiptRowResponse,
  StorageRuleResponse,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

/** The member's today in the fake API. */
export const STORAGE_TODAY = '2026-12-25'

/** An item as the fake keeps it: the rest is counted, as in the API. */
export interface FakeItem extends Pick<
  StockItemDetails,
  | 'id'
  | 'name'
  | 'category_id'
  | 'unit'
  | 'amount'
  | 'level'
  | 'minimum'
  | 'enough'
  | 'habit'
  | 'ask'
  | 'pack'
  | 'shelf_days'
  | 'expires_on'
  | 'days_left'
  | 'doubtful'
  | 'history'
  | 'names'
  | 'barcodes'
  | 'photo_url'
  | 'by_order'
  | 'order_url'
> {
  /** All that is left came in packages of this size. */
  packed?: number | null
}

interface FakeMark {
  id: string
  item_id: string | null
  text: string | null
  /** How much was asked for by hand. */
  amount?: number | null
  checked: boolean
  hidden: boolean
}

type FakeMeal = Pick<
  MealResponse,
  'id' | 'date' | 'recipe_id' | 'portions' | 'cooked'
> & {
  /** What it has taken out. */
  taken?: [string, number][]
}

export interface FakeRecipe extends RecipeData {
  id: string
}

export interface FakeOrder extends Omit<StorageOrderResponse, 'item'> {
  item_id: string | null
}

export interface FakeStorage {
  today: string
  orders: FakeOrder[]
  categories: StorageCategoryResponse[]
  items: FakeItem[]
  receipts: StorageReceiptResponse[]
  rules: StorageRuleResponse[]
  recipes: FakeRecipe[]
  meals: FakeMeal[]
  marks: FakeMark[]
  members: HouseholdMemberResponse[]
  /** No more things fit. */
  isFull?: boolean
  /** No more people fit. */
  full?: boolean
  /** What a link to somebody's storage opens; none: it does not work. */
  invite?: HouseholdInvitePreview
  /** The receipts of the last days that Expenses has to give. */
  earlier?: StorageReceiptResponse[]
  /** What the member's receipts call the goods, by their bar codes. */
  printed?: Record<string, string>
  /** How much of an item receipts have brought today, by its id. */
  received?: Record<string, number>
  /** What the next answer of an assistant holds; without it the text is read as JSON. */
  read?: RecipesCheck
}

let last = 0
/** Unlike the ids of other fakes, so that the two can stand side by side. */
const newId = () =>
  `00000000-0000-4000-9000-${String((last += 1)).padStart(12, '0')}`

const CODES = [
  'dairy',
  'meat',
  'produce',
  'bakery',
  'grocery',
  'drinks',
  'frozen',
  'cleaning',
  'hygiene',
]
const categoryId = (code: string) =>
  `00000000-0000-4000-9100-${String(CODES.indexOf(code) + 1).padStart(12, '0')}`

const NOTHING = { names: [], barcodes: [] }

export function fakeItem(
  name: string,
  { category, ...changes }: Partial<FakeItem> & { category?: string } = {},
): FakeItem {
  return {
    id: newId(),
    name,
    category_id: category ? categoryId(category) : null,
    unit: 'pcs',
    amount: changes.unit === null ? null : 0,
    level: null,
    minimum: null,
    enough: null,
    habit: null,
    ask: true,
    pack: null,
    shelf_days: null,
    expires_on: null,
    days_left: null,
    doubtful: false,
    history: [],
    names: [],
    barcodes: [],
    photo_url: null,
    by_order: false,
    order_url: null,
    ...changes,
  }
}

export function emptyStorage(): FakeStorage {
  return {
    today: STORAGE_TODAY,
    categories: CODES.map((code) => ({
      id: categoryId(code),
      code,
      name: null,
    })),
    items: [],
    receipts: [],
    rules: [],
    recipes: [],
    meals: [],
    marks: [],
    orders: [],
    members: [
      {
        display_name: 'Demo User',
        username: 'demo_user',
        default_avatar: null,
        avatar_url: null,
        me: true,
      },
    ],
  }
}

export function fakeRow(
  printed_name: string | null,
  offer: Partial<NonNullable<StorageReceiptRowResponse['offer']>> = {},
  quantity = 1,
): StorageReceiptRowResponse {
  return {
    id: newId(),
    printed_name,
    quantity,
    state: 'open',
    item_name: null,
    offer: {
      skip: false,
      item_id: null,
      item_name: null,
      name: '',
      unit: 'pcs',
      pack: 1,
      category_id: null,
      shelf_days: null,
      ...offer,
    },
  }
}

/** A household with a little of everything. */
export function sampleStorage(): FakeStorage {
  const data = emptyStorage()
  const cream = fakeItem('Cream', {
    category: 'dairy',
    unit: 'g',
    amount: 200,
    shelf_days: 7,
    expires_on: '2026-12-26',
  })
  const milk = fakeItem('Milk', {
    category: 'dairy',
    unit: 'ml',
    amount: 900,
    pack: 900,
    days_left: 0,
    doubtful: true,
    habit: { amount: 1800, days: 7, last_on: '2026-12-16' },
    names: ['Milk "Meadow" 0.9 l'],
    barcodes: [{ id: newId(), code: '4870000000012', pack: 900 }],
  })
  const eggs = fakeItem('Eggs', {
    category: 'dairy',
    amount: 4,
    minimum: 5,
    enough: 12,
    pack: 10,
  })
  const chicken = fakeItem('Chicken', {
    category: 'meat',
    unit: 'g',
    amount: 800,
  })
  const rice = fakeItem('Rice', {
    category: 'grocery',
    unit: null,
    level: 'enough',
  })
  const tomatoes = fakeItem('Tomatoes', { category: 'produce', unit: 'g' })
  data.items.push(cream, milk, eggs, chicken, rice, tomatoes)
  data.recipes.push(
    {
      id: newId(),
      name: 'Chicken with rice',
      portions: 2,
      minutes: 40,
      text: '1. Fry.\n2. Stew.',
      ingredients: [
        { name: 'Chicken', amount: 400, unit: 'g', optional: false },
        { name: 'Rice', amount: null, unit: null, optional: false },
        { name: 'Cream', amount: 100, unit: 'g', optional: true },
      ],
    },
    {
      id: newId(),
      name: 'Tomato soup',
      portions: 2,
      minutes: 30,
      text: null,
      ingredients: [
        { name: 'Tomatoes', amount: 500, unit: 'g', optional: false },
      ],
    },
  )
  data.meals.push({
    id: newId(),
    date: data.today,
    recipe_id: data.recipes[0].id,
    portions: 2,
    cooked: false,
  })
  const rows = [
    fakeRow(
      'Milk "Meadow" 0.9 l',
      { item_id: milk.id, name: 'Milk', unit: 'ml', pack: 900 },
      2,
    ),
    fakeRow('Bag', { skip: true, name: 'Bag' }),
    fakeRow(null),
  ]
  data.receipts.push({
    id: newId(),
    date: '2026-12-24',
    seller: 'Birch',
    open: rows.length,
    rows,
  })
  return data
}

const SOON = 3
const PORTIONS = 2

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** The endpoints of Storage in memory: what the pages send changes what they get. */
export function fakeStorage(data: FakeStorage): FakeRoutes {
  const missing = () => json(404, { error: { code: 'storage_not_found' } })
  const byName = <Named extends { name: string }>(rows: Named[]) =>
    [...rows].sort((a, b) => a.name.localeCompare(b.name))
  const itemOf = (id: string | null | undefined) =>
    data.items.find((one) => one.id === id)
  const named = (name: string) =>
    data.items.find((one) => one.name.toLowerCase() === name.toLowerCase())

  const isHome = ({ unit, amount, level }: FakeItem) =>
    unit === null ? level === 'enough' || level === 'low' : !!amount
  /** With so much left it is time to buy; null: it is not offered. */
  const buyAt = ({ unit, minimum, enough }: FakeItem) =>
    unit === null || (minimum === 0 && !enough) ? null : (minimum ?? 0)
  const isLow = (item: FakeItem) => {
    const at = buyAt(item)
    return item.unit === null
      ? item.level === 'low' || item.level === 'none'
      : at !== null &&
          (item.amount ?? 0) <= at &&
          (!!item.minimum || !!item.enough || item.history.length > 0)
  }
  /** The one that is furthest on its way says the most. */
  const STAGES = ['to_order', 'ordered', 'ready', 'received']
  const openOrder = (itemId: string) =>
    data.orders
      .filter((one) => one.item_id === itemId && one.state !== 'received')
      .sort((a, b) => STAGES.indexOf(b.state) - STAGES.indexOf(a.state))[0]
  const orderOf = ({ item_id: itemId, ...order }: FakeOrder) => {
    const item = itemOf(itemId)
    return {
      ...order,
      unit: item ? item.unit : order.unit,
      pack: order.pack ?? item?.pack ?? null,
      item: item
        ? {
            id: item.id,
            name: item.name,
            unit: item.unit,
            pack: item.pack,
            photo_url: item.photo_url,
          }
        : null,
    }
  }
  const shown = ({
    history,
    names: _names,
    barcodes: _barcodes,
    packed,
    ...item
  }: FakeItem): StockItemResponse => ({
    ...item,
    order: openOrder(item.id) ?? null,
    buy_at: buyAt({ ...item, history, ...NOTHING }),
    packages:
      packed && item.unit !== 'pcs' && (item.amount ?? 0) >= 2 * packed
        ? { count: Math.floor(item.amount! / packed), size: packed }
        : null,
    expires_on: isHome({ ...item, history, ...NOTHING })
      ? item.expires_on
      : null,
    at_home: isHome({ ...item, history, ...NOTHING }),
    low: isLow({ ...item, history, ...NOTHING }),
  })
  const details = (item: FakeItem): StockItemDetails => {
    const state = shown(item)
    return {
      ...state,
      lots: state.expires_on
        ? [{ expires_on: state.expires_on, amount: item.amount }]
        : [],
      history: item.history,
      names: item.names,
      barcodes: item.barcodes,
      recipes: data.recipes
        .filter((one) =>
          one.ingredients.some((row) => row.name === item.name && row.amount),
        )
        .map(({ name }) => name),
    }
  }
  const rowsOf = ({ name }: FakeItem) =>
    data.recipes.flatMap(({ ingredients }) =>
      ingredients.filter((row) => row.name === name),
    )
  const write = (
    item: FakeItem,
    delta: number | null,
    level: StockLevel | null,
    reason: StockMovementResponse['reason'],
    expires: string | null = null,
    meal: string | null = null,
  ) => {
    if (delta !== null) item.amount = Math.max(0, (item.amount ?? 0) + delta)
    if (level !== null) item.level = level
    if ((delta ?? 0) > 0 || level === 'enough') {
      item.expires_on =
        expires ??
        (item.shelf_days && item.category_id !== categoryId('frozen')
          ? addDays(data.today, item.shelf_days)
          : null)
    }
    // Somebody has just looked.
    item.doubtful = false
    item.days_left = null
    // A mark in the list is about what was at home then.
    data.marks = data.marks.filter((mark) => mark.item_id !== item.id)
    item.history = [
      {
        id: newId(),
        date: data.today,
        delta,
        level,
        reason,
        expires_on: expires,
        member: data.members[0].display_name,
        meal,
      },
      ...item.history,
    ]
  }
  const create = (body: StockItemCreate) => {
    const { amount, level, expires_on: expires, ...values } = body
    const packed = body.pack
    const item = fakeItem(body.name, {
      ...values,
      unit: body.unit === undefined ? 'pcs' : body.unit,
      packed,
      amount: body.unit === null ? null : 0,
    })
    data.items.push(item)
    if (amount) write(item, amount, null, 'manual', expires)
    else if (level) write(item, null, level, 'manual', expires)
    return item
  }

  // ---- Recipes ----
  const need = (amount: number, portions: number, of: number) =>
    Math.ceil((amount * portions) / of)
  const lacks = (
    { name, amount, optional }: RecipeData['ingredients'][number],
    portions: number,
    of: number,
  ) => {
    const item = named(name)
    if (optional || !item) return false
    if (item.unit === null || !amount) return !isHome(item)
    return (item.amount ?? 0) < need(amount, portions, of)
  }
  const recipeOf = (recipe: FakeRecipe, asked?: number): RecipeResponse => {
    const portions = asked ?? recipe.portions
    const ingredients = recipe.ingredients.flatMap((row) => {
      const item = named(row.name)
      if (!item) return []
      const { expires_on: until } = shown(item)
      return [
        {
          item_id: item.id,
          name: item.name,
          amount: row.amount
            ? need(row.amount, portions, recipe.portions)
            : null,
          unit: item.unit,
          optional: row.optional ?? false,
          missing: lacks(row, portions, recipe.portions),
          soon: until !== null && until <= addDays(data.today, SOON - 1),
        },
      ]
    })
    return {
      ...recipe,
      minutes: recipe.minutes ?? null,
      text: recipe.text ?? null,
      portions,
      ingredients,
      missing: ingredients.filter((one) => one.missing).length,
      soon: ingredients.filter((one) => one.soon).length,
    }
  }
  const mealOf = (meal: FakeMeal): MealResponse => {
    const recipe = data.recipes.find(({ id }) => id === meal.recipe_id)!
    const { taken: _taken, ...rest } = meal
    return {
      ...rest,
      name: recipe.name,
      minutes: recipe.minutes ?? null,
      missing: meal.cooked
        ? []
        : recipe.ingredients
            .filter((row) => lacks(row, meal.portions, recipe.portions))
            .map(({ name }) => named(name)!.name),
    }
  }
  const usualPortions = () => data.meals.at(-1)?.portions ?? PORTIONS

  // ---- The shopping list ----
  const shopping = (byOrder = false): ShoppingLineResponse[] => {
    const needs = new Map<
      string,
      { amount: number; meal: string; by: string }
    >()
    for (const meal of [...data.meals].sort((a, b) =>
      a.date.localeCompare(b.date),
    )) {
      if (meal.cooked || meal.date < data.today) continue
      const recipe = data.recipes.find(({ id }) => id === meal.recipe_id)!
      for (const row of recipe.ingredients) {
        const item = named(row.name)
        if (!item || row.optional) continue
        const known = needs.get(item.id)
        const amount = row.amount
          ? need(row.amount, meal.portions, recipe.portions)
          : 0
        needs.set(item.id, {
          meal: known?.meal ?? recipe.name,
          by: known?.by ?? meal.date,
          amount: (known?.amount ?? 0) + amount,
        })
      }
    }
    const lines: ShoppingLineResponse[] = []
    for (const item of data.items) {
      const mark = data.marks.find((one) => one.item_id === item.id)
      const wanted = needs.get(item.id)
      const left = (item.amount ?? 0) - (wanted?.amount ?? 0)
      const at = buyAt(item)
      const lack =
        at !== null && (item.minimum || item.enough) && left <= at
          ? Math.max(item.enough ?? 0, at + 1) - left
          : -left
      const forMeal =
        wanted !== undefined &&
        (item.unit === null
          ? !isHome(item)
          : (item.amount ?? 0) < wanted.amount)
      const byHand = !!mark && !mark.hidden
      if (byOrder !== (item.by_order && !byHand)) continue
      if (openOrder(item.id) && !byHand) continue
      if (mark?.hidden || (!forMeal && !isLow(item) && !byHand)) continue
      const step = item.pack ?? (item.unit === 'pcs' ? 1 : 100)
      lines.push({
        item_id: item.id,
        row_id: mark?.id ?? null,
        name: item.name,
        unit: item.unit,
        amount:
          item.unit === null
            ? null
            : mark?.amount
              ? mark.amount
              : lack > 0
                ? Math.ceil(lack / step) * step
                : item.pack,
        pack: item.pack,
        category_id: item.category_id,
        reason: forMeal ? 'meal' : isLow(item) ? 'low' : 'manual',
        meal: forMeal ? wanted.meal : null,
        need_by: forMeal ? wanted.by : null,
        checked: mark?.checked ?? false,
        left: item.amount,
        enough: item.enough || null,
        photo_url: item.photo_url,
        order_url: item.order_url,
      })
    }
    for (const mark of data.marks) {
      if (!mark.text || byOrder) continue
      lines.push({
        item_id: null,
        row_id: mark.id,
        name: mark.text,
        unit: null,
        amount: null,
        pack: null,
        category_id: null,
        reason: 'manual',
        meal: null,
        need_by: null,
        checked: mark.checked,
        left: null,
        enough: null,
        photo_url: null,
        order_url: null,
      })
    }
    return lines.sort((a, b) => Number(a.checked) - Number(b.checked))
  }
  const list = () => json(200, { today: data.today, items: shopping() })
  const markOf = (itemId: string) => {
    const known = data.marks.find((one) => one.item_id === itemId)
    if (known) return known
    const mark = {
      id: newId(),
      item_id: itemId,
      text: null,
      checked: false,
      hidden: false,
    }
    data.marks.push(mark)
    return mark
  }

  const scanned = (
    code: string,
    item?: FakeItem,
    pack = 1,
  ): StockBarcodeFound => {
    const received = item && data.received?.[item.id]
    return {
      code,
      item: item ? shown(item) : null,
      pack,
      weight: null,
      name: data.printed?.[code] ?? null,
      received: received ?? null,
      received_on: received ? data.today : null,
    }
  }

  const overview = (): StorageOverview => {
    const items = byName(data.items).map(shown)
    const open = data.receipts.filter((receipt) => receipt.open > 0)
    return {
      today: data.today,
      at_home: items.filter((one) => one.at_home).length,
      soon: items
        .filter(
          ({ expires_on: until }) =>
            until !== null && until <= addDays(data.today, SOON),
        )
        .sort((a, b) => a.expires_on!.localeCompare(b.expires_on!)),
      low: items.filter((one) => one.low),
      doubtful: items.filter((one) => one.doubtful).slice(0, 3),
      to_buy: shopping().filter((line) => !line.checked).length,
      to_order:
        shopping(true).length +
        data.orders.filter(({ state }) => state === 'to_order').length,
      to_pick_up: data.orders.filter(({ state }) => state === 'ready').length,
      receipts: open.length,
      receipt_rows: open.reduce((sum, receipt) => sum + receipt.open, 0),
      members: data.members.length,
      empty: data.items.length === 0 && open.length === 0,
    }
  }

  const answer = (rows: StorageReceiptAnswer[]) => {
    for (const { row_id: rowId, skip, item_id: itemId, ...said } of rows) {
      const receipt = data.receipts.find((one) =>
        one.rows.some(({ id }) => id === rowId),
      )
      const row = receipt?.rows.find(({ id }) => id === rowId)
      if (!receipt || !row) continue
      receipt.open -= 1
      const item = skip ? null : (itemOf(itemId) ?? create(said.item!))
      row.state = item ? 'added' : 'skipped'
      row.item_name = item?.name ?? null
      if (item) {
        const amount = Math.round(row.quantity * (said.pack ?? 1))
        if (item.unit === null) write(item, null, 'enough', 'receipt')
        else write(item, amount, null, 'receipt')
      }
      if (said.remember !== false && row.printed_name) {
        data.rules.push({
          id: newId(),
          name: row.printed_name,
          item_name: item?.name ?? null,
        })
        item?.names.push(row.printed_name)
      }
    }
    const open = data.receipts.filter((receipt) => receipt.open > 0)
    return json(200, {
      receipts: data.receipts,
      open: open.reduce((sum, receipt) => sum + receipt.open, 0),
    })
  }

  return ({ method, path, body }) => {
    const url = new URL(path, 'http://site')
    if (!url.pathname.startsWith('/api/v1/storage/')) return undefined
    const query = url.searchParams
    const [what, id, act] = url.pathname
      .replace('/api/v1/storage/', '')
      .split('/')
    const words = (query.get('q') ?? '').toLowerCase()
    const page = (rows: unknown[], more: object = {}) => {
      const limit = Number(query.get('limit') ?? 50)
      const offset = Number(query.get('offset') ?? 0)
      return json(200, {
        ...more,
        total: rows.length,
        limit,
        offset,
        items: rows.slice(offset, offset + limit),
      })
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends what the API takes
    const sent = body as never
    const done = () => new Response(null, { status: 204 })
    if (id === 'rows') {
      const receipt = data.receipts.find((one) =>
        one.rows.some((row) => row.id === act),
      )
      const row = receipt?.rows.find((one) => one.id === act)
      if (!receipt || !row) return missing()
      receipt.open += 1
      Object.assign(row, { state: 'open', item_name: null })
      data.rules = data.rules.filter(({ name }) => name !== row.printed_name)
      return json(200, receipt)
    }
    if (id === 'invites' && act) {
      return data.invite
        ? json(200, data.invite)
        : json(404, { error: { code: 'household_invite_not_found' } })
    }
    const route = [method, what, id ? (act ?? '*') : null]
      .filter(Boolean)
      .join(' ')

    switch (route) {
      case 'GET overview':
        return json(200, overview())
      case 'GET categories':
        return json(200, { items: data.categories })
      case 'POST categories': {
        const { name } = sent as { name: string }
        const category = { id: newId(), code: null, name }
        data.categories.push(category)
        return json(201, category)
      }
      case 'PATCH categories *':
      case 'DELETE categories *': {
        const category = data.categories.find((one) => one.id === id)
        if (!category) return missing()
        if (method === 'PATCH') {
          category.name = (sent as { name: string }).name
          return json(200, category)
        }
        data.categories = data.categories.filter((one) => one !== category)
        return done()
      }

      case 'GET items':
        return page(
          byName(data.items)
            .map(shown)
            .filter(
              (one) =>
                one.name.toLowerCase().includes(words) &&
                (!query.has('at_home') ||
                  String(one.at_home) === query.get('at_home')),
            ),
        )
      case 'POST items':
        if (named((sent as StockItemCreate).name))
          return json(409, { error: { code: 'storage_name_exists' } })
        if (data.isFull)
          return json(409, { error: { code: 'storage_limit_reached' } })
        return json(201, details(create(sent)))
      case 'GET items *': {
        if (id === 'hint') {
          return json(200, {
            unit: 'ml',
            category_id: categoryId('dairy'),
            shelf_days: 6,
          })
        }
        const item = itemOf(id)
        return item ? json(200, details(item)) : missing()
      }
      case 'GET minimum': {
        // A third in whole packages; eggs one by one.
        const step =
          query.get('unit') === 'pcs' ? 1 : Number(query.get('pack') ?? 100)
        const parts = Number(query.get('enough')) / step
        const third = Math.max(Math.round(parts / 3), parts >= 2 ? 1 : 0)
        return json(200, { amount: third * step })
      }
      case 'POST items check': {
        const item = itemOf(id)
        if (!item) return missing()
        const { answer: said }: StockCheck = sent
        if (said === 'not_needed') item.ask = false
        if (said === 'run_out') {
          if (item.unit === null) write(item, null, 'none', 'inventory')
          else write(item, -(item.amount ?? 0), null, 'inventory')
        }
        item.doubtful = false
        return json(200, details(item))
      }
      case 'PATCH items *': {
        const item = itemOf(id)
        if (!item) return missing()
        const { recount, ...said } = sent as StockItemUpdate
        if (said.unit !== undefined && said.unit !== item.unit) {
          if (item.history.length > 0 && !recount)
            return json(409, { error: { code: 'storage_unit_in_use' } })
          const empty = {
            minimum: null,
            enough: null,
            pack: null,
            packed: null,
          }
          Object.assign(item, empty, {
            amount: said.unit ? 0 : null,
            level: null,
            history: [],
          })
          for (const row of rowsOf(item)) Object.assign(row, { amount: null })
        }
        Object.assign(item, said)
        if (recount)
          write(
            item,
            recount.amount ?? null,
            recount.level ?? null,
            'inventory',
          )
        return json(200, details(item))
      }
      case 'DELETE items *':
        data.items = data.items.filter((one) => one.id !== id)
        return done()
      case 'PUT items photo':
      case 'DELETE items photo': {
        const item = itemOf(id)
        if (!item) return missing()
        item.photo_url =
          method === 'PUT' ? `/api/v1/storage/photos/${newId()}` : null
        return json(200, details(item))
      }
      case 'POST items changes': {
        const item = itemOf(id)
        if (!item) return missing()
        const {
          kind,
          amount,
          level,
          pack,
          expires_on: expires,
        } = sent as {
          kind: 'add' | 'take' | 'set'
          amount?: number
          level?: StockLevel
          pack?: number | null
          expires_on?: string
        }
        if (kind === 'add' && pack) {
          item.packed = !item.amount || item.packed === pack ? pack : null
          item.pack = pack
        }
        const there = item.amount ?? 0
        if (item.unit === null) write(item, null, level ?? null, 'manual')
        else if (kind === 'add')
          write(item, amount ?? 0, null, 'manual', expires ?? null)
        else if (kind === 'take')
          write(item, -Math.min(there, amount ?? 0), null, 'manual')
        else write(item, (amount ?? 0) - there, null, 'inventory')
        return json(200, details(item))
      }
      case 'DELETE movements *': {
        const item = data.items.find((one) =>
          one.history.some((row) => row.id === id),
        )
        if (!item) return missing()
        const row = item.history.find((one) => one.id === id)!
        item.history = item.history.filter((one) => one !== row)
        if (row.delta) item.amount = Math.max(0, (item.amount ?? 0) - row.delta)
        if (row.level)
          item.level = item.history.find((one) => one.level)?.level ?? null
        return done()
      }

      case 'GET barcodes *': {
        const digits = id.replace(/^0+/, '')
        if (!/^\d{8,14}$/.test(id))
          return json(422, { error: { code: 'storage_barcode_invalid' } })
        const found = data.items
          .flatMap((item) => item.barcodes.map((one) => ({ item, ...one })))
          .find(({ code }) => code.replace(/^0+/, '') === digits)
        return json(200, scanned(id, found?.item, found?.pack))
      }
      case 'PUT barcodes *': {
        const { item_id: itemId, pack } = sent as {
          item_id: string
          pack: number
        }
        const item = itemOf(itemId)
        if (!item) return missing()
        item.barcodes.push({ id: newId(), code: id, pack })
        return json(200, scanned(id, item, pack))
      }
      case 'DELETE barcodes *': {
        for (const item of data.items)
          item.barcodes = item.barcodes.filter((one) => one.id !== id)
        return done()
      }
      case 'POST scans': {
        const { lines } = sent as { lines: StockScanLine[] }
        for (const line of lines) {
          const item = itemOf(line.item_id)
          if (!item) return missing()
          if (item.unit === null) write(item, null, 'enough', 'scan')
          else write(item, line.amount ?? 0, null, 'scan', line.expires_on)
        }
        return json(200, { items: lines.length })
      }

      case 'GET receipts':
        return page(data.receipts)
      case 'POST receipts *': {
        if (id === 'import') {
          const receipts = data.earlier ?? []
          data.receipts.push(...receipts)
          data.earlier = []
          return json(200, { receipts: receipts.length })
        }
        return answer((sent as { rows: StorageReceiptAnswer[] }).rows)
      }
      case 'GET rules':
        return page(byName(data.rules))
      case 'DELETE rules *':
        data.rules = data.rules.filter((one) => one.id !== id)
        return done()

      case 'GET shopping':
        return query.get('by_order') === 'true'
          ? json(200, { today: data.today, items: shopping(true) })
          : list()
      case 'POST shopping': {
        const {
          item_id: itemId,
          text,
          amount,
        } = sent as {
          item_id?: string
          text?: string
          amount?: number | null
        }
        const item = itemOf(itemId) ?? (text ? named(text) : undefined)
        if (item) Object.assign(markOf(item.id), { hidden: false, amount })
        else if (text) {
          data.marks.push({
            id: newId(),
            item_id: null,
            text,
            checked: false,
            hidden: false,
          })
        }
        return list()
      }
      case 'POST shopping *': {
        if (id === 'finish') {
          const cart = shopping().filter((line) => line.checked)
          let added = 0
          for (const said of (sent as CartPutAway).lines) {
            const line = cart.find((one) =>
              said.item_id
                ? one.item_id === said.item_id
                : one.row_id === said.row_id,
            )
            if (!line) continue
            const item = said.item
              ? create({ ...said.item, amount: 0 })
              : itemOf(line.item_id)
            data.marks = data.marks.filter((one) => one.id !== line.row_id)
            if (!item) continue
            added += 1
            const { amount, expires_on: expires } = said
            if (item.unit === null)
              write(item, null, 'enough', 'shopping', expires)
            else write(item, amount ?? 0, null, 'shopping', expires)
          }
          return json(200, { added })
        }
        const {
          item_id: itemId,
          row_id: rowId,
          state,
        } = sent as {
          item_id?: string
          row_id?: string
          state: 'open' | 'checked' | 'removed'
        }
        const mark = itemId
          ? markOf(itemId)
          : data.marks.find((one) => one.id === rowId)
        if (!mark) return missing()
        mark.checked = state === 'checked'
        mark.hidden = state === 'removed'
        if (mark.hidden && mark.text)
          data.marks = data.marks.filter((one) => one !== mark)
        return list()
      }

      case 'GET orders': {
        const state = query.get('state') ?? 'to_order'
        return page(
          data.orders.filter((one) => one.state === state).map(orderOf),
          { today: data.today },
        )
      }
      case 'POST orders':
      case 'PATCH orders *': {
        const known = data.orders.find((one) => one.id === id)
        if (id && !known) return missing()
        const order: FakeOrder = {
          id: newId(),
          name: '',
          amount: null,
          unit: null,
          pack: null,
          url: null,
          note: null,
          state: 'to_order',
          item_id: null,
          ...known,
          ...(sent as Partial<FakeOrder>),
          received_on: null,
        }
        if (known?.state === 'received' && order.state !== 'received') {
          // A mistake: what it brought goes too.
          const item = itemOf(order.item_id)
          if (item?.unit) item.amount = (item.amount ?? 0) - (order.amount ?? 0)
        }
        if (!known) {
          order.item_id ??= named(order.name)?.id ?? null
          const item = itemOf(order.item_id)
          order.url ??= item?.order_url ?? null
          order.amount ??=
            shopping(item?.by_order).find((line) => line.item_id === item?.id)
              ?.amount ?? null
        }
        data.orders = known
          ? data.orders.map((one) => (one === known ? order : one))
          : [...data.orders, order]
        return json(known ? 200 : 201, orderOf(order))
      }
      case 'POST orders receive': {
        const order = data.orders.find((one) => one.id === id)
        if (!order) return missing()
        const { item_id: itemId, amount = null } = sent as {
          item_id?: string
          amount?: number | null
        }
        const item = itemOf(itemId)
        if (item) {
          write(
            item,
            item.unit ? amount : null,
            item.unit ? null : 'enough',
            'shopping',
          )
          item.order_url ??= order.url
          Object.assign(order, { item_id: item.id, amount })
        }
        Object.assign(order, { state: 'received', received_on: data.today })
        return json(200, orderOf(order))
      }
      case 'DELETE orders *':
        data.orders = data.orders.filter((one) => one.id !== id)
        return done()

      case 'GET recipes':
        return page(
          data.recipes
            .filter((one) => one.name.toLowerCase().includes(words))
            .map((one) => recipeOf(one))
            .sort((a, b) => b.soon - a.soon || a.missing - b.missing),
        )
      case 'GET recipes *': {
        if (id === 'assistant-request') {
          const home = byName(data.items).filter(isHome)
          return json(200, {
            text: [
              `Portions: ${query.get('portions') ?? usualPortions()}`,
              `Wishes: ${query.get('wishes') || '-'}`,
              ...home.map((one) => `- ${one.name}`),
            ].join('\n'),
          })
        }
        const recipe = data.recipes.find((one) => one.id === id)
        const portions = Number(query.get('portions')) || undefined
        return recipe ? json(200, recipeOf(recipe, portions)) : missing()
      }
      case 'POST recipes *': {
        if (id === 'check') {
          if (data.read) return json(200, data.read)
          const { text } = sent as { text: string }
          const found = /\{[\s\S]*\}/.exec(text)
          try {
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double
            const read = JSON.parse(found?.[0] ?? '') as {
              recipes?: RecipeData[]
            }
            return json(
              200,
              read.recipes?.length
                ? {
                    problem: null,
                    recipes: read.recipes,
                    updates: read.recipes
                      .map(({ name }) => name)
                      .filter((name) =>
                        data.recipes.some((one) => one.name === name),
                      ),
                  }
                : { problem: 'foreign', recipes: [] },
            )
          } catch {
            const problem = found ? 'broken' : 'no_json'
            return json(200, { problem, recipes: [] })
          }
        }
        const { recipes } = sent as { recipes: RecipeData[] }
        for (const recipe of recipes) {
          for (const { name, unit } of recipe.ingredients) {
            if (!named(name)) create({ name, unit: unit ?? null })
          }
          data.recipes = data.recipes.filter(
            (one) => one.name.toLowerCase() !== recipe.name.toLowerCase(),
          )
          data.recipes.push({ ...recipe, id: newId() })
        }
        return json(201, { added: recipes.length })
      }
      case 'DELETE recipes *':
        data.recipes = data.recipes.filter((one) => one.id !== id)
        data.meals = data.meals.filter((one) => one.recipe_id !== id)
        return done()

      case 'GET meals':
        return json(200, {
          today: data.today,
          portions: usualPortions(),
          items: data.meals.map(mealOf),
        })
      case 'POST meals': {
        const { portions, ...values } = sent as {
          recipe_id: string
          date: string
          portions?: number
        }
        const meal = {
          id: newId(),
          ...values,
          portions: portions ?? usualPortions(),
          cooked: false,
        }
        data.meals.push(meal)
        return json(201, mealOf(meal))
      }
      case 'PATCH meals *':
      case 'DELETE meals *':
      case 'POST meals cooked':
      case 'DELETE meals cooked': {
        const meal = data.meals.find((one) => one.id === id)
        if (!meal) return missing()
        const recipe = data.recipes.find((one) => one.id === meal.recipe_id)!
        if (method === 'PATCH') {
          Object.assign(meal, sent)
          return json(200, mealOf(meal))
        }
        if (method === 'POST') {
          const taken: { name: string; amount: number; unit: StockUnit }[] = []
          const asked: { item_id: string; name: string }[] = []
          meal.taken = []
          for (const row of recipe.ingredients) {
            const item = named(row.name)
            if (!item || !isHome(item)) continue
            if (item.unit === null) {
              asked.push({ item_id: item.id, name: item.name })
            } else if (row.amount) {
              const amount = Math.min(
                item.amount ?? 0,
                need(row.amount, meal.portions, recipe.portions),
              )
              write(item, -amount, null, 'recipe', null, recipe.name)
              meal.taken.push([item.id, amount])
              taken.push({ name: item.name, amount, unit: item.unit })
            }
          }
          meal.cooked = true
          return json(200, { meal: mealOf(meal), taken, asked })
        }
        for (const [itemId, amount] of meal.taken ?? []) {
          const item = itemOf(itemId)
          if (item) item.amount = (item.amount ?? 0) + amount
        }
        meal.cooked = false
        meal.taken = []
        if (act) return json(200, mealOf(meal))
        data.meals = data.meals.filter((one) => one !== meal)
        return done()
      }

      case 'GET household':
        return json(200, { members: data.members, full: data.full ?? false })
      case 'POST household *': {
        if (id === 'invites') {
          return json(201, {
            url: `https://lifebase.example.test/storage/join/${'x'.repeat(32)}`,
            expires_at: `${addDays(data.today, 7)}T12:00:00Z`,
          })
        }
        const { leave } = sent as { leave: boolean }
        if (data.invite?.in_use && !leave)
          return json(409, { error: { code: 'household_in_use' } })
        // A link works once.
        data.invite = undefined
        return json(200, { members: data.members, full: data.full ?? false })
      }
      case 'DELETE household *':
        data.members = data.members.filter((one) => one.me)
        return done()
      default:
        return undefined
    }
  }
}
