import { Check, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ChoiceChip } from '@/components/Choices'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { CATEGORY_NAME_MAX } from './limits'
import type { useCategoryChoice } from './useCategoryChoice'

/** One category, in one tap; a second tap takes it back. The last chip makes a new one in
 * its own place, without another window. */
export function CategoryChips({
  choice: { value, categories, draft, pending, error, choose, type, settle },
}: {
  choice: ReturnType<typeof useCategoryChoice>
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const label = s('item.category')
  return (
    <div>
      <p className="pb-1 text-sm/5 text-muted-foreground">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1">
        {categories.map(({ id, name, icon: Icon }) => (
          <ChoiceChip
            key={id}
            selected={id === value}
            onSelect={() => choose(id)}
          >
            <span className="inline-flex items-center gap-2">
              <Icon aria-hidden="true" className="size-4.5 shrink-0" />
              {name}
            </span>
          </ChoiceChip>
        ))}
        {draft !== null ? (
          <span className="inline-flex h-10 max-w-full items-center rounded-md bg-muted pl-3.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
            <input
              // At least 16 px: a phone zooms the page into a smaller one.
              className="w-36 min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground"
              aria-label={s('categories.new')}
              placeholder={s('categories.placeholder')}
              value={draft}
              maxLength={CATEGORY_NAME_MAX}
              autoComplete="off"
              enterKeyHint="done"
              autoFocus
              disabled={pending}
              onChange={({ target }) => type(target.value)}
              onBlur={() => {
                if (!draft.trim()) type(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  // Not the whole form.
                  event.preventDefault()
                  void settle()
                } else if (event.key === 'Escape') {
                  // Not the window.
                  event.stopPropagation()
                  type(null)
                }
              }}
            />
            <button
              type="button"
              className="grid size-10 shrink-0 place-items-center rounded-md outline-none focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-35"
              aria-label={s('categories.add')}
              disabled={pending || !draft.trim()}
              onClick={() => void settle()}
            >
              <Check aria-hidden="true" className="size-5" />
            </button>
          </span>
        ) : online ? (
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-3.5 text-sm/5 text-muted-foreground outline-none hover:brightness-[0.96] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus"
            onClick={() => type('')}
          >
            <Plus aria-hidden="true" className="size-4 shrink-0" />
            {s('categories.own')}
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="pt-1 text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
    </div>
  )
}
