/** What a page passes to the page of all lists when its watchlist is not there any more:
 * the name, if the member has seen it. */
export interface LostState {
  lost: string
}

/** The name from the state of the address; undefined when nothing was lost. */
export function lostName(state: unknown): string | undefined {
  return typeof state === 'object' &&
    state !== null &&
    'lost' in state &&
    typeof state.lost === 'string'
    ? state.lost
    : undefined
}
