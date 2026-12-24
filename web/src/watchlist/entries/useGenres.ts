import { useTranslation } from 'react-i18next'
import { useListGenres } from '@/api/generated'
import { genreName } from './words'

/** The genres in alphabetical order. */
export function useGenres() {
  const { i18n } = useTranslation()
  const genres = useListGenres({ query: { staleTime: Infinity } })
  return [...(genres.data ?? [])]
    .map((genre) => ({ id: genre.id, name: genreName(genre, i18n.language) }))
    .sort((a, b) => a.name.localeCompare(b.name, i18n.language))
}
