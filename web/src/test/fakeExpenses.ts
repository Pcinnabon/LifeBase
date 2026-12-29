import type {
  ExpenseAnswer,
  ExpenseBankCheck,
  ExpenseBankResponse,
  ExpenseBankWrite,
  ExpenseCategoryResponse,
  ExpenseCategoryUpdate,
  ExpenseImportResponse,
  ExpenseKind,
  ExpenseOverview,
  ExpenseProductUpdate,
  ExpenseQuestionResponse,
  ExpenseReceiptItemResponse,
  ExpenseReceiptRead,
  ExpenseReceiptResponse,
  ExpenseReceiptsAdded,
  ExpenseReceiptsCheck,
  ExpenseRuleResponse,
  ExpenseRuleUpdate,
  ExpenseStatementCheck,
  ExpenseStatementResponse,
  ExpenseTransactionCreate,
  ExpenseTransactionDetails,
  ExpenseTransactionUpdate,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

/** The member's today in the fake API. */
export const EXPENSES_TODAY = '2026-12-24'

export interface FakeProduct {
  id: string
  name: string | null
  category_id: string | null
}

export interface FakeExpenses {
  today: string
  categories: ExpenseCategoryResponse[]
  transactions: ExpenseTransactionDetails[]
  products: FakeProduct[]
  rules: ExpenseRuleResponse[]
  statements: ExpenseStatementResponse[]
  /** What the next uploads bring, one after another; the last one stays. */
  uploads?: ExpenseImportResponse[]
  /** What an answer of an assistant finds in a statement. */
  found?: Partial<ExpenseStatementCheck>
  banks: ExpenseBankResponse[]
  /** What the next template finds. */
  tried?: Partial<ExpenseBankCheck>
  /** What the next link to a receipt brings. */
  receipt?: ExpenseReceiptResponse
  /** What the next answer of an assistant holds. */
  read?: Partial<ExpenseReceiptsCheck>
  /** What came of adding its receipts. */
  readAdded?: ExpenseReceiptsAdded
}

export const RECEIPTS_REQUEST = 'Read these receipts.'
export const STATEMENT_REQUEST = 'Find what is missing.'
export const BANK_REQUEST = 'Describe this statement.'

export const FREEDOM: ExpenseBankResponse = {
  id: 'freedom',
  name: 'Freedom',
  own: false,
}

const id = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

export function fakeCategory(
  number: number,
  code: string | null,
  changes: Partial<ExpenseCategoryResponse> = {},
): ExpenseCategoryResponse {
  return {
    id: id(100 + number),
    code,
    name: null,
    icon: 'dots',
    limit_minor: null,
    ...changes,
  }
}

export const GROCERIES = fakeCategory(1, 'groceries', { icon: 'cart' })
export const CAFES = fakeCategory(2, 'cafes', { icon: 'coffee' })
export const ALCOHOL = fakeCategory(3, 'alcohol', { icon: 'wine' })

export function fakeTransaction(
  number: number,
  changes: Partial<ExpenseTransactionDetails>,
): ExpenseTransactionDetails {
  return {
    id: id(number),
    date: EXPENSES_TODAY,
    amount_minor: -100000,
    currency: 'KZT',
    kind: 'expense',
    source: 'statement',
    review: null,
    name: `Shop ${number}`,
    item: null,
    details: null,
    note: null,
    category_id: null,
    key: null,
    pending: false,
    cash: false,
    account_name: 'Card',
    account_digits: '1234',
    seller_id: null,
    receipt: null,
    alike: 0,
    ...changes,
    items_count: changes.receipt?.items.length ?? 0,
  }
}

const MILK: FakeProduct = { id: id(501), name: 'Milk 1 l', category_id: null }
const WINE: FakeProduct = {
  id: id(502),
  name: 'Red wine',
  category_id: ALCOHOL.id,
}
const UNNAMED: FakeProduct = { id: id(503), name: null, category_id: null }

function item(
  { id: product_id, name, category_id }: FakeProduct,
  quantity: number,
  total_minor: number,
): ExpenseReceiptItemResponse {
  return {
    product_id,
    name,
    printed_name: name,
    category_id,
    quantity,
    total_minor,
  }
}

/** What came of a statement: everything was read and added. */
export function fakeImport(
  changes: Partial<ExpenseImportResponse> = {},
): ExpenseImportResponse {
  return {
    status: 'added',
    account_name: 'Freedom',
    last_digits: ['1234'],
    first: '2026-11-01',
    last: '2026-11-30',
    count: 12,
    added: 12,
    repeated: 0,
    to_review: 0,
    questions: 0,
    gap_minor: 0,
    currency: 'KZT',
    lines: [],
    lines_total: 0,
    request: null,
    ...changes,
  }
}

/** A receipt an assistant has read. */
export function fakeRead(
  changes: Partial<ExpenseReceiptRead> = {},
): ExpenseReceiptRead {
  return {
    seller: 'Birch',
    seller_bin: null,
    address: '1 Example Street',
    date: EXPENSES_TODAY,
    time: '18:05',
    total_minor: 187000,
    currency: 'KZT',
    refund: false,
    cash: false,
    category_id: GROCERIES.id,
    items: [
      { name: 'Milk 1 l', quantity: 2, total_minor: 112000 },
      { name: null, quantity: 1, total_minor: 75000 },
    ],
    known: false,
    here: false,
    ...changes,
  }
}

export function fakeReceipt(
  number: number,
  transaction_id: string,
  changes: Partial<ExpenseReceiptResponse> = {},
): ExpenseReceiptResponse {
  return {
    id: id(700 + number),
    transaction_id,
    seller: 'Birch LLP',
    seller_bin: '000140000001',
    address: '1 Example Street',
    date: EXPENSES_TODAY,
    time: '18:05',
    total_minor: 500000,
    currency: 'KZT',
    items: [
      item(MILK, 2, 120000),
      item(WINE, 1, 300000),
      item(UNNAMED, 1, 80000),
    ],
    ...changes,
  }
}

/** A made-up month with open questions, and the one before it. */
export function sampleExpenses(): FakeExpenses {
  // A copy: the fake API changes what it is given.
  return structuredClone<FakeExpenses>({
    today: EXPENSES_TODAY,
    categories: [
      { ...GROCERIES, limit_minor: 400000 },
      { ...CAFES, limit_minor: 100000 },
      ALCOHOL,
    ],
    products: [MILK, WINE, UNNAMED],
    rules: [
      {
        id: id(801),
        about: 'merchant',
        key: 'shop:birch',
        name: 'Birch',
        kind: 'expense',
        category_id: GROCERIES.id,
        answered_at: '2026-11-12T10:00:00Z',
      },
    ],
    banks: [FREEDOM],
    statements: [
      {
        id: id(601),
        created_at: '2026-12-24T10:00:00Z',
        account_name: 'Card',
        last_digits: '1234',
        period_first: '2026-11-01',
        period_last: '2026-12-24',
        added: 7,
        repeated: 0,
        unread: 0,
        gap_minor: 0,
        currency: 'KZT',
      },
    ],
    transactions: [
      fakeTransaction(1, {
        name: 'Birch',
        key: 'shop:birch',
        amount_minor: -500000,
        category_id: GROCERIES.id,
        details: 'BIRCH 14 KZ',
        receipt: fakeReceipt(1, id(1)),
      }),
      fakeTransaction(2, {
        name: 'Corner cafe',
        key: 'shop:corner cafe',
        date: '2026-12-23',
        amount_minor: -150000,
        category_id: CAFES.id,
      }),
      fakeTransaction(3, {
        name: 'KIOSK',
        key: 'shop:kiosk',
        date: '2026-12-22',
        amount_minor: -30000,
        review: 'merchant',
        details: 'KIOSK 7 ALMATY KZ',
      }),
      fakeTransaction(4, {
        name: 'KIOSK',
        key: 'shop:kiosk',
        date: '2026-12-20',
        amount_minor: -20000,
        review: 'merchant',
        details: 'KIOSK 7 ALMATY KZ',
      }),
      fakeTransaction(5, {
        name: 'Anna K',
        key: 'to:anna k',
        date: '2026-12-19',
        amount_minor: -40000,
        kind: 'transfer',
        review: 'person',
      }),
      fakeTransaction(6, {
        name: 'Salary',
        key: 'from:example soft',
        date: '2026-12-05',
        amount_minor: 9000000,
        kind: 'income',
      }),
      fakeTransaction(7, {
        name: 'Birch',
        key: 'shop:birch',
        date: '2026-11-10',
        amount_minor: -600000,
        category_id: GROCERIES.id,
      }),
    ],
  })
}

const isSpending = (kind: ExpenseKind) =>
  kind === 'expense' || kind === 'refund'
const sum = (values: number[]) => values.reduce((all, one) => all + one, 0)

const sellerOf = ({ kind, key, name }: ExpenseTransactionDetails) =>
  isSpending(kind) && !/^(to|from|word):/.test(key ?? '')
    ? encodeURIComponent(name.toLowerCase())
    : null

/** The section in memory: the same answers as the API, for tests of the pages. */
export function fakeExpenses(
  data: FakeExpenses = sampleExpenses(),
): FakeRoutes {
  let next = 9000
  const newId = () => id((next += 1))
  const { today } = data
  data.transactions.sort((a, b) => b.date.localeCompare(a.date))
  const refused = (status: number, code: string) =>
    json(status, { error: { code } })
  const missing = () => refused(404, 'expense_not_found')
  const gone = () => new Response(null, { status: 204 })

  const monthOf = (month: string) =>
    data.transactions.filter(({ date }) => date.startsWith(month))
  const spentOf = (items: ExpenseTransactionDetails[]) =>
    -sum(items.filter((one) => isSpending(one.kind)).map((o) => o.amount_minor))
  const productOf = (productId: string) =>
    data.products.find((product) => product.id === productId)

  /** What a purchase adds to each category: the products of its receipt can go apart. */
  const parts = (one: ExpenseTransactionDetails): [string | null, number][] => {
    let rest = -one.amount_minor
    const split: [string | null, number][] = []
    for (const { product_id, total_minor } of one.receipt?.items ?? []) {
      const own = productOf(product_id)?.category_id
      if (!own || own === one.category_id) continue
      split.push([own, total_minor])
      rest -= total_minor
    }
    return [[one.category_id, rest], ...split]
  }

  const questions = (): ExpenseQuestionResponse[] => {
    const found = new Map<string, ExpenseQuestionResponse>()
    for (const one of data.transactions) {
      if (!one.review || !one.key) continue
      const known = found.get(one.key)
      const asked = {
        id: one.id,
        date: one.date,
        amount_minor: one.amount_minor,
        details: one.details,
      }
      if (known) {
        known.count += 1
        known.amount_minor += one.amount_minor
        known.transactions.push(asked)
      } else {
        found.set(one.key, {
          about: one.review,
          key: one.key,
          name: one.name,
          details: one.details,
          count: 1,
          amount_minor: one.amount_minor,
          currency: one.currency,
          last_date: one.date,
          suggested_category_id: null,
          transactions: [asked],
        })
      }
    }
    // What does not count without an answer goes first.
    const last = ({ about }: ExpenseQuestionResponse) =>
      about === 'merchant' ? 1 : 0
    return [...found.values()].sort(
      (a, b) =>
        last(a) - last(b) ||
        Math.abs(b.amount_minor) - Math.abs(a.amount_minor),
    )
  }

  const shift = (month: string, by: number) => {
    const [year, number] = month.split('-').map(Number)
    return new Date(Date.UTC(year, number - 1 + by, 1))
      .toISOString()
      .slice(0, 7)
  }

  const recurring = () => {
    const byKey = new Map<string, ExpenseTransactionDetails[]>()
    for (const one of data.transactions) {
      if (one.kind !== 'expense' || !one.key) continue
      byKey.set(one.key, [...(byKey.get(one.key) ?? []), one])
    }
    const days = (one: string, other: string) =>
      (Date.parse(one) - Date.parse(other)) / 86_400_000
    return [...byKey]
      .flatMap(([key, rows]) => {
        const [last] = rows
        const monthly = rows
          .slice(1)
          .every(({ date }, index) =>
            [28, 29, 30, 31].includes(days(rows[index].date, date)),
          )
        if (rows.length < 3 || !monthly) return []
        return [
          {
            key,
            name: last.name,
            category_id: last.category_id,
            amount_minor: -last.amount_minor,
            last_date: last.date,
            next_date: `${shift(last.date.slice(0, 7), 1)}${last.date.slice(7)}`,
          },
        ]
      })
      .sort((a, b) => a.next_date.localeCompare(b.next_date))
  }

  const overview = (month: string): ExpenseOverview => {
    const items = monthOf(month)
    const going = month === today.slice(0, 7)
    const earlier = monthOf(shift(month, -1)).filter(
      ({ date }) => !going || date.slice(8) <= today.slice(8),
    )
    const totals = new Map<string | null, number>()
    for (const { id: known, limit_minor } of data.categories) {
      if (limit_minor !== null) totals.set(known, 0)
    }
    for (const one of items.filter(({ kind }) => isSpending(kind))) {
      for (const [category, spent] of parts(one)) {
        totals.set(category, (totals.get(category) ?? 0) + spent)
      }
    }
    const first = data.transactions
      .map(({ date }) => date.slice(0, 7))
      .sort()[0]
    const months = Array.from({ length: 12 }, (_, back) =>
      shift(month, back - 11),
    ).filter((one) => one === month || one >= (first ?? month))
    const [year, number] = month.split('-').map(Number)
    return {
      month,
      today,
      currency: 'KZT',
      spent_minor: spentOf(items),
      income_minor: sum(
        items
          .filter(({ kind }) => kind === 'income')
          .map(({ amount_minor }) => amount_minor),
      ),
      before_minor: first && first < month ? spentOf(earlier) : null,
      categories: [...totals]
        .map(([category_id, spent_minor]) => ({
          category_id,
          spent_minor,
          limit_minor:
            data.categories.find((one) => one.id === category_id)
              ?.limit_minor ?? null,
        }))
        .sort((a, b) => b.spent_minor - a.spent_minor),
      days: Array.from(
        { length: new Date(Date.UTC(year, number, 0)).getUTCDate() },
        (_, day) =>
          spentOf(
            items.filter(({ date }) => Number(date.slice(8)) === day + 1),
          ),
      ),
      months: months.map((one) => ({
        month: one,
        spent_minor: spentOf(monthOf(one)),
        income_minor: 0,
      })),
      recurring: recurring(),
      other_currencies: [],
      questions: questions().length,
      transactions: items.length,
      empty: data.transactions.length === 0,
      last_month: data.transactions[0]?.date.slice(0, 7) ?? null,
      statement_month: data.statements[0]?.period_last?.slice(0, 7) ?? null,
    }
  }

  const sameText = (a: string | null | undefined, b: string) =>
    a?.toLowerCase() === b.toLowerCase()
  /** What a transaction was for: the rows of its receipt, or the item of a manual one. */
  const boughtIn = (
    one: ExpenseTransactionDetails,
  ): ExpenseReceiptItemResponse[] => {
    if (one.receipt) return one.receipt.items
    const product = data.products.find(({ name }) => name && name === one.item)
    if (!product || one.kind !== 'expense') return []
    return [
      {
        product_id: product.id,
        name: product.name,
        printed_name: null,
        category_id: product.category_id,
        quantity: 1,
        total_minor: -one.amount_minor,
      },
    ]
  }
  /** The item as the member calls it already, or a new product. */
  const itemOf = (typed: string | null | undefined) => {
    if (!typed) return null
    const known = data.products.find(({ name }) => sameText(name, typed))
    if (known) return known.name
    data.products = [
      ...data.products,
      { id: newId(), name: typed, category_id: null },
    ]
    return typed
  }
  const purchases = () =>
    data.transactions.flatMap((one) =>
      boughtIn(one).map((bought) => ({ one, bought })),
    )
  const productTotal = (product: FakeProduct, first = '') => {
    const rows = purchases().filter(
      ({ one, bought }) =>
        bought.product_id === product.id && one.date >= first,
    )
    if (rows.length === 0) return null
    const dates = rows.map(({ one }) => one.date).sort()
    const [last] = rows
    return {
      id: product.id,
      name: product.name,
      category_id: product.category_id,
      spent_minor: sum(rows.map(({ bought }) => bought.total_minor)),
      quantity: sum(rows.map(({ bought }) => bought.quantity)),
      purchases: rows.length,
      last_date: dates[dates.length - 1],
      last_seller: last.one.receipt?.seller ?? last.one.name,
      last_price_minor: Math.round(
        last.bought.total_minor / last.bought.quantity,
      ),
      first_date: dates[0],
      currency: 'KZT',
      rows,
    }
  }
  const productDetails = (product: FakeProduct) => {
    const found = productTotal(product)
    if (!found) return missing()
    const { rows, ...total } = found
    return json(200, {
      ...total,
      history: rows.map(({ one, bought }) => ({
        transaction_id: one.id,
        date: one.date,
        seller: one.receipt?.seller ?? one.name,
        printed_name: bought.printed_name,
        quantity: bought.quantity,
        total_minor: bought.total_minor,
        currency: one.currency,
      })),
    })
  }

  /** Shops by their names; an id is the name itself. */
  const sellers = (first = '') => {
    const found = new Map<string, ExpenseTransactionDetails[]>()
    for (const one of data.transactions) {
      const seller = sellerOf(one)
      if (!seller || one.date < first) continue
      found.set(seller, [...(found.get(seller) ?? []), one])
    }
    return [...found]
      .map(([seller, rows]) => {
        const paid = rows.filter(({ amount_minor }) => amount_minor < 0)
        return {
          id: seller,
          name: rows[0].name,
          category_id: rows.find((one) => one.category_id)?.category_id ?? null,
          currency: 'KZT',
          spent_minor: spentOf(rows),
          purchases: paid.length,
          average_minor: Math.round(
            -sum(paid.map(({ amount_minor }) => amount_minor)) /
              Math.max(1, paid.length),
          ),
          last_date: rows[0].date,
          rows,
        }
      })
      .sort((a, b) => b.spent_minor - a.spent_minor)
  }
  const sellerDetails = (seller: ReturnType<typeof sellers>[number]) => {
    const { rows, ...total } = seller
    const months = new Map<string, number>()
    for (let back = 11; back >= 0; back -= 1) {
      const month = shift(today.slice(0, 7), -back)
      if (month < rows[rows.length - 1].date.slice(0, 7)) continue
      months.set(
        month,
        spentOf(rows.filter(({ date }) => date.startsWith(month))),
      )
    }
    const sold = new Map<string, ExpenseReceiptItemResponse[]>()
    for (const bought of rows.flatMap(boughtIn)) {
      const known = sold.get(bought.product_id) ?? []
      sold.set(bought.product_id, [...known, bought])
    }
    return {
      ...total,
      first_date: rows[rows.length - 1].date,
      today,
      addresses: [
        ...new Set(rows.flatMap((one) => one.receipt?.address ?? [])),
      ],
      months: [...months].map(([month, spent_minor]) => ({
        month,
        spent_minor,
      })),
      products: [...sold]
        .map(([product_id, items]) => ({
          id: product_id,
          name: productOf(product_id)?.name ?? null,
          spent_minor: sum(items.map(({ total_minor }) => total_minor)),
          quantity: sum(items.map(({ quantity }) => quantity)),
          purchases: items.length,
        }))
        .sort((a, b) => b.spent_minor - a.spent_minor),
      history: rows.slice(0, 100).map(details),
    }
  }

  const details = (one: ExpenseTransactionDetails) => ({
    ...one,
    name: one.name || (one.item ?? ''),
    seller_id: sellerOf(one),
    items_count: one.receipt?.items.length ?? 0,
    alike: one.review
      ? 0
      : data.transactions.filter(
          (other) =>
            other !== one &&
            one.key !== null &&
            other.key === one.key &&
            !other.review &&
            other.category_id === one.category_id,
        ).length,
    receipt: one.receipt && {
      ...one.receipt,
      items: one.receipt.items.map((bought) => ({
        ...bought,
        name: productOf(bought.product_id)?.name ?? null,
      })),
    },
  })

  const aboutOf = (key: string) =>
    data.transactions.find((one) => one.key === key && one.review)?.review ??
    data.rules.find((rule) => rule.key === key)?.about ??
    'merchant'
  /** Settles what is open with the key, or only one of it, and remembers the answer. */
  const learn = (answer: ExpenseAnswer) => {
    const { key, kind, category_id = null, name, transaction_id } = answer
    const about = aboutOf(key)
    const open = data.transactions.filter(
      (one) =>
        one.key === key &&
        one.review &&
        (!transaction_id || one.id === transaction_id),
    )
    for (const one of open) {
      one.kind = kind === 'expense' && one.amount_minor > 0 ? 'refund' : kind
      one.category_id = category_id
      if (name) one.name = name
      if (typeof answer.note === 'string') one.note = answer.note || null
      one.review = null
    }
    if (answer.remember !== false && open.length > 0) {
      const learned = {
        id: data.rules.find((rule) => rule.key === key)?.id ?? newId(),
        about,
        key,
        name: name ?? open[0].name,
        kind,
        category_id,
        answered_at: `${today}T10:00:00Z`,
      }
      data.rules = [learned, ...data.rules.filter((rule) => rule.key !== key)]
    }
    return open.length
  }
  const settledBy = ({ key, kind, category_id }: ExpenseRuleResponse) =>
    data.transactions.filter(
      (one) =>
        one.key === key &&
        !one.review &&
        one.kind === kind &&
        one.category_id === category_id,
    )
  /** How it was before every answer, to take one back. */
  const before = new Map<string, Pick<FakeExpenses, 'transactions' | 'rules'>>()

  return ({ method, path, body }) => {
    const url = new URL(path, 'http://site')
    const [, route] = /^\/api\/v1\/expenses\/(.*)$/.exec(url.pathname) ?? []
    if (route === undefined) return undefined
    const query = url.searchParams
    const [what, which, action] = route.split('/')
    const page = (items: unknown[], more: object = {}) => {
      const limit = Number(query.get('limit') ?? 50)
      const offset = Number(query.get('offset') ?? 0)
      return json(200, {
        items: items.slice(offset, offset + limit),
        total: items.length,
        limit,
        offset,
        ...more,
      })
    }
    const words = query.get('q')?.toLowerCase()

    if (what === 'overview') {
      return json(200, overview(query.get('month') ?? today.slice(0, 7)))
    }

    if (what === 'suggestions') {
      const income = query.get('kind') === 'income'
      const rows = data.transactions.filter((one) =>
        income ? one.kind === 'income' : isSpending(one.kind),
      )
      // The most used first, the ones written by hand before the rows of receipts.
      const named = (found: [string | null, string | null, number][]) => {
        const times = new Map<string, [string | null, number]>()
        for (const [name, category, weight] of found) {
          if (!name) continue
          const [known, count] = times.get(name) ?? [null, 0]
          times.set(name, [known ?? category, count + weight])
        }
        return [...times]
          .sort(([, [, a]], [, [, b]]) => b - a)
          .map(([name, [category_id]]) => ({ name, category_id }))
      }
      return json(200, {
        places: named(
          income
            ? rows.map((one) => [one.name, null, 1])
            : sellers().flatMap(({ name, category_id, purchases: count }) => [
                [name, category_id, count],
              ]),
        ),
        items: named(
          income
            ? rows.map((one) => [one.item ?? null, null, 1])
            : purchases().map(({ one, bought }) => [
                productOf(bought.product_id)?.name ?? null,
                productOf(bought.product_id)?.category_id ?? null,
                one.item ? 1000 : 1,
              ]),
        ),
      })
    }

    if (what === 'transactions' && !which) {
      if (method === 'POST') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends this body
        const created = body as ExpenseTransactionCreate
        const one = fakeTransaction(0, {
          ...created,
          id: newId(),
          item: itemOf(created.item),
          note: created.note ?? null,
          category_id: created.category_id ?? null,
          source: 'manual',
          cash: true,
          account_name: null,
          account_digits: null,
          amount_minor:
            created.kind === 'income'
              ? created.amount_minor
              : -created.amount_minor,
        })
        data.transactions = [one, ...data.transactions].sort((a, b) =>
          b.date.localeCompare(a.date),
        )
        return json(201, details(one))
      }
      /** The product it was found by, when nothing else of it has the words. */
      const foundBy = (one: ExpenseTransactionDetails) => {
        const has = (text?: string | null) =>
          !!words && !!text?.toLowerCase().includes(words)
        if (!words || [one.name, one.item, one.details].some(has)) return null
        const names = one.receipt?.items.map(
          ({ product_id }) => productOf(product_id)?.name,
        )
        return names?.find(has) ?? null
      }
      const [month, kind, category] = [
        query.get('month'),
        query.get('kind'),
        query.get('category_id'),
      ]
      return page(
        data.transactions
          .filter(
            (one) =>
              (!month || one.date.startsWith(month)) &&
              (!query.get('key') || one.key === query.get('key')) &&
              (!kind ||
                one.kind === kind ||
                (kind === 'expense' && one.kind === 'refund')) &&
              (!category || parts(one).some(([own]) => own === category)) &&
              (query.get('without_category') !== 'true' ||
                (isSpending(one.kind) && !one.category_id)) &&
              (!words ||
                [
                  one.name,
                  one.item,
                  one.details,
                  one.note,
                  ...(one.receipt?.items ?? []).map(
                    ({ product_id }) => productOf(product_id)?.name,
                  ),
                ].some((text) => text?.toLowerCase().includes(words))),
          )
          .map((one) => ({ ...details(one), found_product: foundBy(one) })),
      )
    }
    if (what === 'transactions') {
      const one = data.transactions.find((known) => known.id === which)
      if (!one) return missing()
      if (method === 'DELETE') {
        data.transactions = data.transactions.filter((known) => known !== one)
        return gone()
      }
      if (method === 'PATCH') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends this body
        const sent = body as ExpenseTransactionUpdate
        const {
          remember,
          past,
          amount_minor,
          note,
          item: typed,
          ...changes
        } = sent
        const alike = past
          ? data.transactions.filter(
              (other) =>
                other.key === one.key &&
                !other.review &&
                other.category_id === one.category_id,
            )
          : []
        const { kind, category_id } = changes
        for (const other of alike) Object.assign(other, { kind, category_id })
        const review = one.review ?? 'merchant'
        Object.assign(one, changes, {
          ...(changes.kind ? { review: null } : {}),
          ...(typed === undefined ? {} : { item: itemOf(typed) }),
          ...(note === undefined ? {} : { note: note || null }),
          ...(amount_minor
            ? {
                amount_minor:
                  (changes.kind ?? one.kind) === 'income'
                    ? amount_minor
                    : -amount_minor,
              }
            : {}),
        })
        if (remember && one.key) {
          one.review = review
          learn({
            key: one.key,
            kind: one.kind === 'refund' ? 'expense' : one.kind,
            category_id: one.category_id,
            name: one.name,
          })
        }
      }
      return json(200, details(one))
    }

    if (what === 'questions') return page(questions())
    if (what === 'answers' && method === 'DELETE') {
      const was = before.get(which)
      if (!was) return missing()
      Object.assign(data, was)
      return gone()
    }
    if (what === 'answers') {
      const answerId = newId()
      const { transactions, rules } = data
      before.set(answerId, structuredClone({ transactions, rules }))
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends this body
      const updated = learn(body as ExpenseAnswer)
      return updated > 0
        ? json(200, { id: answerId, updated, left: questions().length })
        : missing()
    }
    if (what === 'rules') {
      if (method === 'DELETE') {
        data.rules = data.rules.filter((rule) => rule.id !== which)
        return gone()
      }
      const shown = (rule: ExpenseRuleResponse) => ({
        ...rule,
        settled: settledBy(rule).length,
      })
      const rule = data.rules.find((known) => known.id === which)
      if (rule && method === 'PATCH') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends this body
        const { kind, category_id = null, past } = body as ExpenseRuleUpdate
        const held = past ? settledBy(rule) : []
        for (const one of held) Object.assign(one, { kind, category_id })
        Object.assign(rule, { kind, category_id })
        return json(200, { rule: shown(rule), updated: held.length })
      }
      return page(
        data.rules
          .filter(({ name }) => !words || name.toLowerCase().includes(words))
          .map(shown),
      )
    }

    if (what === 'categories') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends this body
      const changes = body as ExpenseCategoryUpdate
      const category = data.categories.find((known) => known.id === which)
      if (
        changes?.name &&
        data.categories.some(
          (known) => known !== category && known.name === changes.name,
        )
      ) {
        return refused(409, 'expense_category_exists')
      }
      if (method === 'POST') {
        const created: ExpenseCategoryResponse = {
          id: newId(),
          code: null,
          name: changes.name ?? null,
          icon: changes.icon ?? 'dots',
          limit_minor: changes.limit_minor ?? null,
        }
        data.categories = [...data.categories, created]
        return json(201, created)
      }
      if (category && method === 'PATCH') {
        Object.assign(category, changes)
        return json(200, category)
      }
      if (category && method === 'DELETE') {
        data.categories = data.categories.filter((known) => known !== category)
        for (const one of data.transactions) {
          if (one.category_id !== category.id) continue
          one.category_id = null
          if (one.key) one.review = 'merchant'
        }
        return gone()
      }
      return json(200, { items: data.categories })
    }

    const days = { month: 30, quarter: 91, year: 365 }[
      query.get('period') ?? 'month'
    ]
    const from = new Date(`${today}T00:00:00Z`)
    from.setUTCDate(from.getUTCDate() - (days ?? 1) + 1)
    const first = days ? from.toISOString().slice(0, 10) : ''

    if (what === 'sellers' && which) {
      const seller = sellers().find(
        (known) => known.id === decodeURIComponent(which) || known.id === which,
      )
      return seller ? json(200, sellerDetails(seller)) : missing()
    }
    if (what === 'sellers') {
      return page(
        sellers(first).filter(
          ({ name }) => !words || name.toLowerCase().includes(words),
        ),
      )
    }
    if (what === 'products' && !which) {
      return page(
        data.products
          .filter(({ name }) => !words || name?.toLowerCase().includes(words))
          .flatMap((product) => productTotal(product, first) ?? [])

          .sort((a, b) => b.spent_minor - a.spent_minor),
      )
    }
    if (what === 'products') {
      const product = productOf(which)
      if (!product) return missing()
      if (action === 'merge') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends this body
        const { other_id } = body as { other_id: string }
        for (const { bought } of purchases()) {
          if (bought.product_id === other_id) bought.product_id = product.id
        }
        const other = productOf(other_id)
        product.name ??= other?.name ?? null
        for (const one of data.transactions) {
          if (one.item && one.item === other?.name) one.item = product.name
        }
        data.products = data.products.filter((one) => one.id !== other_id)
      } else if (method === 'PATCH') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends this body
        const change = body as ExpenseProductUpdate
        for (const one of data.transactions) {
          if (change.name && one.item === product.name) one.item = change.name
        }
        Object.assign(product, change)
      }
      return productDetails(product)
    }

    if (what === 'banks') {
      if (which === 'assistant-request') {
        return json(200, { text: BANK_REQUEST })
      }
      if (which === 'check') return json(200, { ...data.tried })
      if (method === 'DELETE') {
        data.banks = data.banks.filter((one) => one.id !== which)
        return gone()
      }
      if (method === 'POST' || method === 'PUT') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends this body
        const { template } = body as ExpenseBankWrite
        const bank = {
          id: which || id(700 + data.banks.length),
          name: template.bank,
          own: true,
        }
        data.banks = [...data.banks.filter((one) => one.id !== which), bank]
        return json(method === 'POST' ? 201 : 200, bank)
      }
      return json(200, { items: data.banks })
    }
    if (what === 'statements') {
      if (which === 'check') {
        return json(200, {
          problem: null,
          line: null,
          mistakes: [],
          whole: false,
          found: [],
          found_total: 0,
          refused: [],
          gap_minor: null,
          currency: 'KZT',
          lines: [],
          lines_total: 0,
          seen: '',
          ...data.found,
        } satisfies ExpenseStatementCheck)
      }
      if (method === 'POST') {
        const [result, ...rest] = data.uploads ?? []
        if (!result) return refused(400, 'statement_unknown')
        if (rest.length > 0) data.uploads = rest
        if (result.status === 'added' && result.added > 0) {
          data.statements = [
            {
              id: newId(),
              created_at: `${today}T10:00:00Z`,
              account_name: result.account_name,
              last_digits: result.last_digits[0] ?? '',
              period_first: result.first,
              period_last: result.last,
              added: result.added,
              repeated: result.repeated,
              unread: result.lines_total,
              gap_minor: result.gap_minor,
              currency: result.currency,
            },
            ...data.statements,
          ]
        }
        return json(201, result)
      }
      if (method === 'DELETE') {
        data.statements = data.statements.filter((one) => one.id !== which)
        return gone()
      }
      return page(data.statements)
    }
    if (what === 'receipts') {
      if (which === 'assistant-request') {
        return json(200, { text: RECEIPTS_REQUEST })
      }
      if (which === 'check') {
        return json(200, { today: data.today, ...data.read })
      }
      if (which === 'batch') {
        return data.readAdded
          ? json(201, data.readAdded)
          : refused(422, 'expense_future_date')
      }
      if (method === 'DELETE') {
        const one = data.transactions.find((had) => had.receipt?.id === which)
        if (!one) return missing()
        one.receipt = null
        if (one.source === 'receipt') {
          data.transactions = data.transactions.filter((had) => had !== one)
        }
        return gone()
      }
      const { receipt } = data
      if (!receipt) return refused(400, 'receipt_link_unknown')
      const one = data.transactions.find(
        (known) => known.id === receipt.transaction_id,
      )
      if (one?.receipt) return refused(409, 'receipt_exists')
      if (one) one.receipt = receipt
      return json(201, { receipt, matched: !!one })
    }
    return undefined
  }
}
