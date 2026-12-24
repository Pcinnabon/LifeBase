import type { Section } from '@/api/generated'
import { useCurrentUser, useSaveProfile } from '@/auth/session'

/** Marks the first visit to a section as done, once something was created there or the
 * start was skipped. */
export function useFirstVisit(section: Section) {
  const user = useCurrentUser()
  const save = useSaveProfile()
  const done = user.completed_section_setups
  const first = !done.includes(section)
  return {
    first,
    save,
    finish: (onSuccess?: () => void) => {
      if (!first) return
      save.mutate(
        { data: { completed_section_setups: [...done, section] } },
        { onSuccess },
      )
    },
  }
}
