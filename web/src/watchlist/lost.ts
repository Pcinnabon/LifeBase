/** What a page passes to the page of all lists when its watchlist is not there any more. */
export interface GoneState {
  /** Its ID: the page of all lists forgets it, once no open page can ask for it again. */
  gone: string
  /** Its name, if the member did not remove it themselves: a line says that it is gone.
   * Empty when the member never saw the name. */
  lost?: string
}

function text(state: unknown, key: keyof GoneState): string | undefined {
  if (typeof state !== 'object' || state === null) return undefined
  const value: unknown = Reflect.get(state, key)
  return typeof value === 'string' ? value : undefined
}

/** The name from the state of the address; undefined when nothing was lost. */
export const lostName = (state: unknown) => text(state, 'lost')

export const goneId = (state: unknown) => text(state, 'gone')
