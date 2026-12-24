import { useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import {
  rateTitle,
  removeTitleRating,
  updateTitle,
  useGetTitle,
  type TitleResponse,
  type TitleStatus,
  type TitleUpdate,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { showToast } from '@/components/toastStore'
import { errorMessage } from '@/i18n/errors'
import { useRefreshEntries } from '../cache'

function isTitles({ queryKey }: { queryKey: QueryKey }): boolean {
  return (
    typeof queryKey[0] === 'string' && queryKey[0].startsWith('/api/v1/titles')
  )
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isTitle(value: unknown, id: string): value is TitleResponse {
  return isObject(value) && value.id === id && 'watchlist_id' in value
}

/** A title in anything cached: one title, a page of them, several pages. */
function findIn(data: unknown, id: string): TitleResponse | undefined {
  if (isTitle(data, id)) return data
  if (!isObject(data)) return undefined
  const parts = Array.isArray(data.pages) ? data.pages : data.items
  if (!Array.isArray(parts)) return undefined
  for (const part of parts) {
    const found = findIn(part, id)
    if (found) return found
  }
  return undefined
}

/** The same data with the title changed. */
function changeIn(
  data: unknown,
  id: string,
  changes: Partial<TitleResponse>,
): unknown {
  if (isTitle(data, id)) return { ...data, ...changes }
  if (!isObject(data)) return data
  for (const name of ['pages', 'items']) {
    const parts = data[name]
    if (Array.isArray(parts)) {
      return {
        ...data,
        [name]: parts.map((part: unknown) => changeIn(part, id, changes)),
      }
    }
  }
  return data
}

/** One title. What the list has already loaded is shown at once, also without a network. */
export function useTitle(titleId: string) {
  const client = useQueryClient()
  return useGetTitle(titleId, {
    query: {
      enabled: titleId !== '',
      placeholderData: () => {
        for (const [, data] of client.getQueriesData({ predicate: isTitles })) {
          const found = findIn(data, titleId)
          if (found) return found
        }
        return undefined
      },
    },
  })
}

/** Ratings of a title after the member's own one has changed. */
function withRating(
  title: TitleResponse,
  userId: string,
  rating: number | null,
): Partial<TitleResponse> {
  const others = title.ratings.filter((given) => given.user_id !== userId)
  const ratings =
    rating === null ? others : [...others, { user_id: userId, rating }]
  return {
    my_rating: rating,
    ratings,
    rating_count: ratings.length,
    average_rating: ratings.length
      ? ratings.reduce((sum, given) => sum + given.rating, 0) / ratings.length
      : null,
  }
}

/**
 * Changes of the title's card. They are on the screen at once and are saved behind it, one
 * after another in the order of the taps; if that fails, the old value comes back and a
 * message says why.
 */
export function useTitleActions(title: TitleResponse) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const me = useCurrentUser()
  const client = useQueryClient()
  const refresh = useRefreshEntries()
  const queue = useRef({ last: Promise.resolve(), waiting: 0 })

  const show = (changes: Partial<TitleResponse>) =>
    client.setQueriesData({ predicate: isTitles }, (data: unknown) =>
      changeIn(data, title.id, changes),
    )
  async function change(
    changes: Partial<TitleResponse>,
    send: () => Promise<TitleResponse | void>,
  ): Promise<boolean> {
    const turn = queue.current
    const before = Object.fromEntries(
      Object.entries(title).filter(([field]) => field in changes),
    )
    turn.waiting += 1
    // An answer that is on its way knows nothing of the change.
    void client.cancelQueries({ predicate: isTitles })
    show(changes)
    const saving = turn.last.then(send)
    turn.last = saving.then(
      () => undefined,
      () => undefined,
    )
    try {
      const saved = await saving
      // A newer change is on the screen while it waits for its turn.
      if (saved && turn.waiting === 1) show(saved)
      return true
    } catch (error) {
      show(before)
      showToast({
        section: 'watchlist',
        failed: true,
        text: s('card.notSaved', { reason: errorMessage(t, error) }),
      })
      return false
    } finally {
      turn.waiting -= 1
      if (turn.waiting === 0) void refresh()
    }
  }
  const update = (changes: Pick<TitleUpdate, 'season' | 'episode'>) =>
    change(changes, () => updateTitle(title.id, changes))

  return {
    setStatus: (status: TitleStatus) =>
      change({ status }, () => updateTitle(title.id, { status })),
    rate: (rating: number | null) =>
      change(withRating(title, me.id, rating), () =>
        rating === null
          ? removeTitleRating(title.id)
          : rateTitle(title.id, { rating }),
      ),
    /** One more episode watched, with a way back in the message. */
    async nextEpisode() {
      const before = { season: title.season, episode: title.episode }
      const place = {
        season: title.season ?? 1,
        episode: (title.episode ?? 0) + 1,
      }
      if (!(await update(place))) return
      showToast({
        section: 'watchlist',
        text: s('card.place', place),
        action: { label: s('card.undo'), onSelect: () => void update(before) },
      })
    },
  }
}
