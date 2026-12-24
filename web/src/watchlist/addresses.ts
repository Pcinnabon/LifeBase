/** The addresses of the section's pages. */
export const listAddress = (watchlistId: string) => `/watchlist/${watchlistId}`

export const titleAddress = (watchlistId: string, titleId: string) =>
  `/watchlist/${watchlistId}/titles/${titleId}`

export const editAddress = (watchlistId: string, titleId: string) =>
  `/watchlist/${watchlistId}/titles/${titleId}/edit`

export const addAddress = (watchlistId: string) =>
  `/watchlist/${watchlistId}/add`

export const settingsAddress = (watchlistId: string) =>
  `/watchlist/${watchlistId}/settings`

export const inviteAddress = (watchlistId: string) =>
  `/watchlist/${watchlistId}/invite`

export const labelsAddress = (watchlistId: string) =>
  `/watchlist/${watchlistId}/labels`
