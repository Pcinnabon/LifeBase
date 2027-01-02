import { newAddress } from '@/personal/addresses'

/** The pages of the plan. It opens from the bar of Today. */
export const PLAN = '/plan'
export const CALENDAR = `${PLAN}/calendar`
export const SOMEDAY = `${PLAN}/someday`
export const SETTINGS = `${PLAN}/settings`

/** A day of the plan; without one, today. */
export const dayAddress = (day?: string) => (day ? `${PLAN}?day=${day}` : PLAN)

/** Something new is an errand: for a day, or for some day without one. */
export const addAddress = (date?: string, time?: string) =>
  newAddress({ ...(date ? { date } : {}), ...(date && time ? { time } : {}) })

/** When an item stands and how long it takes. */
export const editAddress = (id: string) => `${PLAN}/items/${id}`
