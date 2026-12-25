/** The plan is the first screen of LifeBase; its other pages stand under /plan. */
export const TODAY = '/'
const PLAN = '/plan'
export const CALENDAR = `${PLAN}/calendar`
export const SOMEDAY = `${PLAN}/someday`
export const SETTINGS = `${PLAN}/settings`

/** A day of the plan; without one, today. */
export const dayAddress = (day?: string) =>
  day ? `${TODAY}?day=${day}` : TODAY

/** Adding something: for a day, or for some day without one. */
export const addAddress = (day?: string, start?: string) => {
  const query = new URLSearchParams()
  if (day) query.set('day', day)
  if (start) query.set('start', start)
  return `${PLAN}/add${query.size ? `?${query}` : ''}`
}

export const editAddress = (id: string) => `${PLAN}/items/${id}`
