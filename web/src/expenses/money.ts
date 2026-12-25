/** Money comes from the API in minor units (tiyn, cents) with its currency. */

/** "1 250 ₸", "1 250,50 ₸": the fraction only when there is one. `whole` drops it, for
 * totals; `signed` puts a plus before money that came. */
export function moneyText(
  minor: number,
  currency: string,
  language: string,
  { whole = false, signed = false } = {},
): string {
  const digits = whole || minor % 100 === 0 ? 0 : 2
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: signed ? 'exceptZero' : 'negative',
  })
    .format(minor / 100)
    .replace('-', '−')
}

/** The most the API accepts, in minor units. */
const MAX_MINOR = 10 ** 13

/** The typed sum in minor units, or null when it is not one. */
export function parseMoney(text: string): number | null {
  const plain = text.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(plain)) return null
  const minor = Math.round(Number(plain) * 100)
  return minor > 0 && minor <= MAX_MINOR ? minor : null
}

/** A sum as it stands in a field: "1250.5". */
export function moneyInput(minor: number, language: string): string {
  return new Intl.NumberFormat(language, {
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(minor / 100)
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/** The month of an address, when it is one. */
export function askedMonth(value: string | null): string | null {
  return value && MONTH.test(value) ? value : null
}

/** "December 2026" for "2026-12". */
export function monthText(month: string, language: string): string {
  const text = new Intl.DateTimeFormat(language, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(new Date(`${month}-01T00:00:00Z`))
    .replace(/\s?\u0433\.$/, '')
  return text.charAt(0).toLocaleUpperCase(language) + text.slice(1)
}

/** The month so many months away. */
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7)
}

/** How much of a product was bought: "2", "1.235". */
export function quantityText(quantity: number, language: string): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 3 }).format(
    quantity,
  )
}
