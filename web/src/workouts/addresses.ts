/** The addresses of the section's pages. */
export const TODAY = '/workouts'
export const PROGRAMS = '/workouts/programs'
export const CALENDAR = '/workouts/calendar'
export const STATS = '/workouts/stats'
export const ORDER = '/workouts/order'
export const WEIGHT = '/workouts/weight'
export const SAMPLES = '/workouts/new/samples'
export const NEW_BY_ASSISTANT = '/workouts/new/assistant'
export const NEW_PREVIEW = '/workouts/new/preview'
export const NEW_EDITOR = '/workouts/new/edit'

export const sessionAddress = (workoutId: string) =>
  `/workouts/sessions/${workoutId}`

export const programAddress = (programId: string) =>
  `/workouts/programs/${programId}`

export const editAddress = (programId: string) =>
  `/workouts/programs/${programId}/edit`

/** Updating a program with an assistant. */
export const updateAddress = (programId: string) =>
  `/workouts/programs/${programId}/assistant`

/** The calendar open at a day. */
export const dayAddress = (day: string) =>
  `${CALENDAR}?month=${day.slice(0, 7)}&day=${day}`

/** The statistics of one program. */
export const statsAddress = (programId: string) =>
  `${STATS}?program=${programId}`
