import { useState } from 'react'
import { useCreateStorageCategory } from '@/api/generated'
import { sameName } from '@/components/names'
import { useCategories } from './categories'
import { useRefreshStorage } from './useRefreshStorage'

/** The category of a form: one of the known ones, or one whose name is being typed. */
export function useCategoryChoice(
  value: string | null,
  onChange: (id: string | null) => void,
) {
  const { categories } = useCategories()
  const refresh = useRefreshStorage()
  // Null: no new one is being typed.
  const [draft, setDraft] = useState<string | null>(null)
  const create = useCreateStorageCategory()
  const name = draft?.trim() ?? ''
  /** Makes the typed one and chooses it. The form calls it too, so that a name which was
   * typed and not confirmed is not lost. Undefined: it was not saved. */
  const settle = async (): Promise<string | null | undefined> => {
    if (!name) {
      setDraft(null)
      return value
    }
    try {
      // The one that is there already is simply chosen.
      const { id } =
        sameName(categories, name) ??
        (await create.mutateAsync({ data: { name } }))
      await refresh()
      setDraft(null)
      onChange(id)
      return id
    } catch {
      return undefined
    }
  }
  return {
    value,
    categories,
    draft,
    pending: create.isPending,
    error: create.error,
    choose: (id: string) => onChange(id === value ? null : id),
    type: (text: string | null) => {
      create.reset()
      setDraft(text)
    },
    settle,
  }
}
