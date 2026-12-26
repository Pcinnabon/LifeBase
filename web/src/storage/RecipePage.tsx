import { keepPreviousData } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'
import {
  useCreateMeal,
  useDeleteRecipe,
  useGetRecipe,
  useGetStorageOverview,
  type RecipeResponse,
} from '@/api/generated'
import { Block, Row } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { errorMessage } from '@/i18n/errors'
import { useLeaveTo } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import { RECIPES } from './addresses'
import { amountText } from './amounts'
import { menuDays, useDayName } from './days'
import { Portions } from './Portions'
import { stepsOf } from './recipeText'
import { InnerPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'

/** A dish: counted for as many as will eat, with what is missing at home. */
export function RecipePage() {
  const { recipeId = '' } = useParams()
  const [search, setSearch] = useSearchParams()
  const asked = Number(search.get('portions'))
  const portions = Number.isInteger(asked) && asked > 0 ? asked : undefined
  const recipe = useGetRecipe(
    recipeId,
    { portions },
    { query: { placeholderData: keepPreviousData } },
  )
  const { data } = recipe
  const { t } = useTranslation('storage')
  return (
    <InnerPage title={data?.name ?? t('recipes.title')} back={RECIPES}>
      {data ? (
        <Dish
          recipe={data}
          portions={portions ?? data.portions}
          onPortions={(value) =>
            setSearch({ portions: String(value) }, { replace: true })
          }
        />
      ) : recipe.isError ? (
        <LoadFailed
          error={recipe.error}
          onRetry={() => void recipe.refetch()}
        />
      ) : (
        <PageLoading shape="rows" />
      )}
    </InnerPage>
  )
}

function Dish({
  recipe,
  portions,
  onPortions,
}: {
  recipe: RecipeResponse
  portions: number
  onPortions: (portions: number) => void
}) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const leaveTo = useLeaveTo()
  const [deleting, setDeleting] = useState(false)
  const remove = useDeleteRecipe({
    mutation: {
      onSuccess: () => {
        leaveTo(RECIPES)
        return refresh()
      },
    },
  })
  return (
    <>
      <Block
        title={
          recipe.minutes
            ? t('menu.minutes', { count: recipe.minutes })
            : undefined
        }
      >
        <Portions value={portions} onChange={onPortions} />
        <ToMenu recipeId={recipe.id} portions={portions} />
      </Block>
      <Block rows title={t('recipes.ingredients')}>
        {recipe.ingredients.map((one) => {
          const state = one.missing
            ? t('recipes.missingOne')
            : one.soon
              ? t('recipes.soonOne')
              : one.optional
                ? t('recipes.optional')
                : null
          return (
            <Row
              key={one.item_id}
              title={one.name}
              detail={
                state ? (
                  <span className={cn(one.missing && 'text-destructive')}>
                    {state}
                  </span>
                ) : null
              }
              value={
                one.amount && one.unit
                  ? amountText(one.amount, one.unit, t, i18n.language)
                  : undefined
              }
            />
          )
        })}
      </Block>
      {recipe.text ? (
        <Block title={t('recipes.steps')}>
          <Steps lines={stepsOf(recipe.text)} />
        </Block>
      ) : null}
      {online ? (
        <Button
          variant="destructive"
          className="mx-4 md:mx-0 md:justify-self-start"
          onClick={() => setDeleting(true)}
        >
          {t('recipes.delete')}
        </Button>
      ) : null}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t('recipes.deleteTitle', { name: recipe.name })}
        text={t('recipes.deleteText')}
        confirm={t('recipes.delete')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate({ recipeId: recipe.id })}
      />
    </>
  )
}

/** What to do, one thing after another. */
function Steps({ lines }: { lines: string[] }) {
  if (lines.length === 1) return <p className="break-words">{lines[0]}</p>
  return (
    <ol className="grid list-decimal gap-2 pl-5.5 break-words">
      {lines.map((line, index) => (
        <li key={index}>{line}</li>
      ))}
    </ol>
  )
}

function ToMenu({
  recipeId,
  portions,
}: {
  recipeId: string
  portions: number
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const today = useGetStorageOverview().data?.today
  const dayName = useDayName(today ?? '')
  const [chosen, choose] = useState<string | null>(null)
  const add = useCreateMeal({
    mutation: {
      onSuccess: () => {
        showToast({ text: s('recipes.addedToMenu'), section: 'storage' })
        return refresh()
      },
    },
  })
  if (!today) return null
  const day = chosen ?? today
  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <Label htmlFor="recipe-day">{s('menu.day')}</Label>
        <NativeSelect
          id="recipe-day"
          className="w-full"
          value={day}
          onChange={({ target }) => choose(target.value)}
        >
          {menuDays(today).map((one) => (
            <NativeSelectOption key={one} value={one}>
              {dayName(one)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {add.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, add.error)}
        </p>
      ) : null}
      <Button
        className="md:justify-self-start"
        disabled={!online}
        pending={add.isPending}
        onClick={() =>
          add.mutate({ data: { recipe_id: recipeId, date: day, portions } })
        }
      >
        {s('recipes.toMenu')}
      </Button>
    </div>
  )
}
