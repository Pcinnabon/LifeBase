import { useMediaQuery } from '@/lib/useMediaQuery'

/** A computer shows the first page of the section beside the list that is open. */
export const useWide = () => useMediaQuery('(min-width: 60rem)')
