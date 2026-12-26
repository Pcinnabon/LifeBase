import { keepPreviousData } from '@tanstack/react-query'
import { ChefHat, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { useListRecipes } from '@/api/generated'
import { Block, RowLink } from '@/components/Block'
import { SearchField } from '@/components/SearchField'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ShelfArt } from '@/illustrations/ShelfArt'
import { openedFrom } from '@/layout/goBack'
import { ASSISTANT, recipeAddress } from './addresses'
import { useRecipeText } from './recipeText'
import { SectionPage } from './SectionPage'

/** The dishes an assistant has suggested. First what uses the food that spoils. */
export function RecipesPage() {
  const { t } = useTranslation('storage')
  const state = openedFrom(useLocation())
  const describe = useRecipeText()
  const [search, setSearch] = useState('')
  const words = search.trim()
  const recipes = useListRecipes(
    { limit: 100, offset: 0, ...(words ? { q: words } : {}) },
    { query: { placeholderData: keepPreviousData } },
  )
  const { data } = recipes
  const ask = (
    <Button asChild>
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
          {ask}
        </Summary>
      ) : (
        <>
          <Block actions={ask}>
            <SearchField
              label={t('recipes.search')}
              value={search}
              onChange={setSearch}
            />
          </Block>
          {data.items.length > 0 ? (
            <Block rows>
              {data.items.map((recipe) => (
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
          ) : (
            <Block>
              <p className="py-6 text-center text-muted-foreground">
                {t('recipes.notFound')}
              </p>
            </Block>
          )}
        </>
      )}
    </SectionPage>
  )
}
