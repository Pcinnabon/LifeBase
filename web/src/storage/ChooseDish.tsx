import { keepPreviousData } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { useCreateMeal, useListRecipes } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { SearchField } from '@/components/SearchField'
import { Skeleton } from '@/components/Skeleton'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { ASSISTANT } from './addresses'
import { useRecipeText } from './recipeText'
import { useRefreshStorage } from './useRefreshStorage'

/** A dish for a day, in one tap: for how many is changed on the dish itself. */
export function ChooseDish({
  title,
  day,
  portions,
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
  const state = openedFrom(useLocation())
  const refresh = useRefreshStorage()
  const describe = useRecipeText()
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
                <Link to={ASSISTANT} state={state}>
                  {s('recipes.assistant')}
                </Link>
              </Button>
            </>
          ) : (
            <>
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
                    <div className="grid gap-2 py-4">
                      <p className="pb-2 text-muted-foreground">
                        {s('menu.chooseNothing')}
                      </p>
                      <Button variant="secondary" onClick={() => setSearch('')}>
                        {s('recipes.showAll')}
                      </Button>
                      <Button asChild variant="secondary">
                        <Link to={ASSISTANT} state={state}>
                          {s('recipes.assistant')}
                        </Link>
                      </Button>
                    </div>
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
