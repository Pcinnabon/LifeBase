import { useTranslation } from 'react-i18next'
import type { GenreResponse, TitleResponse } from '@/api/generated'

/** Genres by name in the language of the interface. */
export function genreName(genre: GenreResponse, language: string): string {
  return language === 'ru' ? genre.name_ru : genre.name_en
}

/** The name inside a line of text: "science fiction", but still "TV". */
export function inText(name: string): string {
  return name.replace(/\p{L}+/gu, (word) =>
    word === word.toUpperCase() ? word : word.toLowerCase(),
  )
}

/** An average with one digit after the point, "8.0" in English and "8,0" in Russian. */
export function averageText(rating: number, language: string): string {
  return rating.toLocaleString(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

/** A date without a time ("2026-03-02") in words. */
export function dayText(isoDate: string, language: string): string {
  const text = new Intl.DateTimeFormat(language, {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
  // Russian ends the date with a shortened word for "year", which a sentence repeats.
  return text.replace(/\s\S\.$/, '')
}

/** Lines that describe a title. */
export function useTitleWords() {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const language = i18n.language
  const genres = (list: GenreResponse[], count: number) =>
    list
      .slice(0, count)
      .map((genre) => inText(genreName(genre, language)))
      .join(', ')
  const line = (...parts: (string | number | null)[]) =>
    parts.filter((part) => part !== null && part !== '').join(' · ')
  return {
    /** Under a poster: "1963 · mystery"; a series that is being watched "S2 E4". */
    short: (title: TitleResponse) =>
      (title.status === 'now' || title.status === 'pause') &&
      title.season !== null &&
      title.episode !== null
        ? s('list.place', { season: title.season, episode: title.episode })
        : line(title.year, genres(title.genres, 1)),
    /** On the card: "Film · 1963 · mystery, comedy". */
    full: (title: Pick<TitleResponse, 'kind' | 'year' | 'genres'>) =>
      line(
        t(`entries.kind.${title.kind}`),
        title.year,
        genres(title.genres, 3),
      ),
  }
}
