import { keepPreviousData } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useCreateMeal, useListRecipes } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { SearchField } from '@/components/SearchField'
import { Skeleton } from '@/components/Skeleton'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { ASSISTANT } from './addresses'
import { Portions } from './Portions'
import { useRecipeText } from './recipeText'
import { useRefreshStorage } from './useRefreshStorage'

/** A dish for a day: first for how many, then a tap on the dish. */
export function ChooseDish({
  title,
  day,
  portions: usual,
  onClose,
}: {
  title: string
  day: string
  portions: number
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const describe = useRecipeText()
  const [portions, setPortions] = useState(usual)
  const [search, setSearch] = useState('')
  const words = search.trim()
  const recipes = useListRecipes(
    { limit: 100, offset: 0, ...(words ? { q: words } : {}) },
    { query: { placeholderData: keepPreviousData } },
  )
  const create = useCreateMeal({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  const error = create.error ?? recipes.error
  const none = recipes.data?.total === 0 && !words
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <DialogTitle className="pr-10">{title}</DialogTitle>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, error)}
            </p>
          ) : null}
          {none ? (
            <>
              <p className="text-muted-foreground">{s('menu.chooseEmpty')}</p>
              <Button asChild>
                <Link to={ASSISTANT}>{s('recipes.assistant')}</Link>
              </Button>
            </>
          ) : (
            <>
              <Portions value={portions} onChange={setPortions} />
              <SearchField
                label={s('recipes.search')}
                value={search}
                onChange={setSearch}
              />
              {recipes.data ? (
                <div className="divide-y divide-(--outline-variant)">
                  {recipes.data.items.map((recipe) => (
                    <RowButton
                      key={recipe.id}
                      title={recipe.name}
                      detail={describe(recipe)}
                      disabled={!online || create.isPending}
                      onClick={() =>
                        create.mutate({
                          data: { recipe_id: recipe.id, date: day, portions },
                        })
                      }
                    />
                  ))}
                  {recipes.data.items.length === 0 ? (
                    <p className="py-4 text-muted-foreground">
                      {s('recipes.notFound')}
                    </p>
                  ) : null}
                </div>
              ) : recipes.isPending ? (
                <Skeleton shape="rows" count={3} />
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
