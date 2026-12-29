import { keepPreviousData } from '@tanstack/react-query'
import { ChefHat, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { getListRecipesQueryOptions } from '@/api/generated'
import { Block, RowLink } from '@/components/Block'
import { SearchField } from '@/components/SearchField'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { ShelfArt } from '@/illustrations/ShelfArt'
import { openedFrom } from '@/layout/goBack'
import { ASSISTANT, recipeAddress } from './addresses'
import { useRecipeText } from './recipeText'
import { SectionPage } from './SectionPage'
import { usePages } from './usePages'

const PAGE = 100

/** The dishes an assistant has suggested. First what uses the food that spoils. */
export function RecipesPage() {
  const { t } = useTranslation('storage')
  const state = openedFrom(useLocation())
  const describe = useRecipeText()
  const [search, setSearch] = useState('')
  const words = search.trim()
  const {
    first: recipes,
    items,
    left,
    showMore,
    startOver,
  } = usePages(PAGE, (part) =>
    getListRecipesQueryOptions(
      { ...(words ? { q: words } : {}), ...part },
      { query: { placeholderData: keepPreviousData } },
    ),
  )
  const { data } = recipes
  const notFound = data !== undefined && items.length === 0 && words !== ''
  const ask = (variant?: 'secondary') => (
    <Button asChild variant={variant}>
      <Link to={ASSISTANT} state={state}>
        <Sparkles />
        {t('recipes.assistant')}
      </Link>
    </Button>
  )
  return (
    <SectionPage tab="recipes">
      {!data ? (
        recipes.isError ? (
          <LoadFailed
            error={recipes.error}
            onRetry={() => void recipes.refetch()}
          />
        ) : (
          <PageLoading shape="rows" />
        )
      ) : data.total === 0 && !words ? (
        <Summary
          art={<ShelfArt />}
          title={t('recipes.empty')}
          text={t('recipes.emptyText')}
        >
          {ask()}
        </Summary>
      ) : (
        <>
          <Block
            className={notFound ? 'bg-transparent pb-0' : undefined}
            actions={notFound ? null : ask('secondary')}
          >
            <SearchField
              label={t('recipes.search')}
              value={search}
              onChange={(value) => {
                setSearch(value)
                startOver()
              }}
            />
          </Block>
          {notFound ? (
            <Summary
              art={<ChooseArt />}
              title={t('recipes.notFound')}
              text={t('recipes.notFoundText')}
            >
              {ask()}
              <Button variant="secondary" onClick={() => setSearch('')}>
                {t('recipes.showAll')}
              </Button>
            </Summary>
          ) : (
            <Block rows>
              {items.map((recipe) => (
                <RowLink
                  key={recipe.id}
                  to={recipeAddress(recipe.id)}
                  state={state}
                  icon={ChefHat}
                  title={recipe.name}
                  detail={describe(recipe)}
                />
              ))}
            </Block>
          )}
          {left > 0 ? (
            <Button
              variant="secondary"
              className="mx-4 md:mx-0"
              onClick={showMore}
            >
              {t('home.more', { left })}
            </Button>
          ) : null}
        </>
      )}
    </SectionPage>
  )
}
