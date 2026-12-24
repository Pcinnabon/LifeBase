/** Limits the API enforces, mirrored so forms can stop too long input early. */
export const WATCHLIST_NAME_MAX_LENGTH = 100

export const TITLE_MAX_LENGTH = 300
export const NOTE_MAX_LENGTH = 2000
export const LABEL_NAME_MAX_LENGTH = 50

/** One request shows every watchlist: owners have at most 50, members rarely more. */
export const WATCHLISTS_PAGE = { limit: 100 } as const

/** A watchlist has at most 50 members and 20 open links: one request shows all. */
export const ALL_MEMBERS = { limit: 100 } as const

/** The people the owner knows. Whoever does not fit is found by username. */
export const PEOPLE_TO_INVITE = { limit: 100 } as const

export const YEAR_MIN = 1870
export const YEAR_MAX = 2200
/** A season or an episode. */
export const PLACE_MAX = 10000

/** One request shows them all: a watchlist has at most a hundred labels. */
export const ALL_LABELS = { limit: 100 } as const
