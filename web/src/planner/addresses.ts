import { planner } from '@/sections'

export const PLANNER = planner.path
export const CALENDAR = `${PLANNER}/calendar`
export const SOMEDAY = `${PLANNER}/someday`
export const SETTINGS = `${PLANNER}/settings`

/** A day of the plan; without one, today. */
export const dayAddress = (day?: string) =>
  day ? `${PLANNER}?day=${day}` : PLANNER

/** Adding something: for a day, or for some day without one. */
export const addAddress = (day?: string, start?: string) => {
  const query = new URLSearchParams()
  if (day) query.set('day', day)
  if (start) query.set('start', start)
  return `${PLANNER}/add${query.size ? `?${query}` : ''}`
}

export const editAddress = (id: string) => `${PLANNER}/items/${id}`
