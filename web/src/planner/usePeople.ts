import { useListPlanPeople } from '@/api/generated'

/** One request shows them all: nobody has that many helpers. */
export const ALL = { limit: 100 } as const

/** The friends the member can hand items to. */
export const usePeople = () => useListPlanPeople(ALL).data?.items ?? []
