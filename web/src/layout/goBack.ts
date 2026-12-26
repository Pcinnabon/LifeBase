import { useLocation, useNavigate, type Location } from 'react-router'
import { sectionAt } from './navigation'

/** What a link to a page one level down passes on: the address it was opened from. */
export interface OpenedFrom {
  from: string
}

export function openedFrom({ pathname, search }: Location): OpenedFrom {
  return { from: pathname + search }
}

function pathOf(address: string): string {
  return address.split('?')[0]
}

/** The address a page was opened from, or the one it belongs to. */
export function openerOf({ state }: Location, otherwise: string): string {
  const opener: unknown = state
  return typeof opener === 'object' &&
    opener !== null &&
    'from' in opener &&
    typeof opener.from === 'string'
    ? opener.from
    : otherwise
}

/** Whether a page was opened from this address, whatever its filters were. */
export function isOpenedFrom(location: Location, address: string): boolean {
  const opener = openerOf(location, '')
  return opener !== '' && pathOf(opener) === pathOf(address)
}

/**
 * Where the arrow of a page leads: one level up. A page that was opened right from a
 * shared screen (a reminder on Today) returns there, as the phone's own Back does.
 */
export function useBackTarget(up: string | undefined): string | undefined {
  const opener = openerOf(useLocation(), '')
  return up && opener && !sectionAt(pathOf(opener)) ? opener : up
}

/**
 * One level up. A page opened from there goes back in the history, so the list keeps its
 * place and its filters. Returns false when the page was opened in another way: then the
 * caller goes to the address.
 */
export function useGoBack() {
  const location = useLocation()
  const navigate = useNavigate()
  return (to: string): boolean => {
    if (!isOpenedFrom(location, to)) return false
    void navigate(-1)
    return true
  }
}

/** The same for a page that is done (saved, deleted): it always leaves, and Back does not
 * return to it. */
export function useLeaveTo() {
  const goBack = useGoBack()
  const navigate = useNavigate()
  return (to: string) => {
    if (!goBack(to)) void navigate(to, { replace: true })
  }
}
