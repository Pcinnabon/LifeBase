import {
  useLocation,
  useNavigate,
  useSearchParams,
  type Location,
} from 'react-router'
import { openedFrom, useLeaveTo } from '@/layout/goBack'

const VIEW = 'view'

function withView({ pathname, search }: Location, view: string | null): string {
  const params = new URLSearchParams(search)
  if (view === null) params.delete(VIEW)
  else params.set(VIEW, view)
  return pathname + (params.size > 0 ? `?${params}` : '')
}

/**
 * A whole screen that belongs to the page under it: how a new errand repeats, a new label.
 * It has an address, so Back closes it, and the page keeps what was typed.
 */
export function useView() {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const leave = useLeaveTo()
  const base = withView(location, null)
  return {
    view: params.get(VIEW),
    /** The page under it. */
    base,
    open: (view: string) =>
      void navigate(withView(location, view), { state: openedFrom(location) }),
    close: () => leave(base),
  }
}
