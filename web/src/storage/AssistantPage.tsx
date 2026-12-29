import { keepPreviousData } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import {
  useAddRecipes,
  useCheckRecipes,
  useGetRecipesRequest,
  useListMeals,
  type RecipeData,
  type RecipesCheck,
} from '@/api/generated'
import { AssistantSteps } from '@/assistant/AssistantSteps'
import {
  askWhole,
  brokenAnswer,
  noteAbout,
  type Failure,
} from '@/assistant/failure'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Step } from '@/components/Step'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { RECIPES } from './addresses'
import { Portions } from './Portions'
import { InnerPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'

const WISHES_MAX = 300
/** The API takes a text of a million characters. */
const MAX_TEXT = 1_000_000

/** What the member feels like this time. */
interface Wish {
  portions: number
  wishes: string
}

/** The value once it has stopped changing. */
function useSettled<Value>(value: Value): Value {
  const [settled, settle] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => settle(value), 400)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

/** Dishes from what is at home, by any AI assistant: a request goes out as a text, the
 * recipes come back the same way, and the member looks them through. */
export function AssistantPage() {
  const { t } = useTranslation('storage')
  const usual = useListMeals()
  const [wish, setWish] = useState<Wish | null>(null)
  const [found, setFound] = useState<RecipesCheck | null>(null)
  return (
    <InnerPage title={t('assistant.title')} back={RECIPES}>
      {found ? (
        <Found check={found} onBack={() => setFound(null)} />
      ) : usual.data ? (
        <Steps
          wish={wish ?? { portions: usual.data.portions, wishes: '' }}
          onWish={setWish}
          onFound={setFound}
        />
      ) : usual.isError ? (
        <LoadFailed error={usual.error} onRetry={() => void usual.refetch()} />
      ) : (
        <PageLoading shape="rows" />
      )}
    </InnerPage>
  )
}

/** Why there are no recipes to show, and what to do. */
function useFailure() {
  const { t } = useTranslation('storage')
  return (check: RecipesCheck): Failure | null => {
    if (!check.problem) return null
    const broken = brokenAnswer(check, (name) =>
      t('assistant.cutNear', { name }),
    )
    const reason =
      broken ??
      t(
        check.problem === 'too_many'
          ? 'assistant.tooMany'
          : 'assistant.foreign',
      )
    return {
      text: `${reason} ${broken ? askWhole() : t('assistant.sendAgain')}`,
      note: noteAbout(reason),
    }
  }
}

function Steps({
  wish: { portions, wishes },
  onWish,
  onFound,
}: {
  wish: Wish
  onWish: (wish: Wish) => void
  onFound: (check: RecipesCheck) => void
}) {
  const { t } = useTranslation('storage')
  const failureOf = useFailure()
  const asked = useSettled(wishes.trim())
  const request = useGetRecipesRequest(
    { portions, wishes: asked },
    { query: { placeholderData: keepPreviousData } },
  )
  // What is copied is the request for what is typed now.
  const isReady = !request.isPlaceholderData && asked === wishes.trim()
  const [answer, setAnswer] = useState('')
  const check = useCheckRecipes({
    mutation: {
      onSuccess: (read) => {
        if (!read.problem) onFound(read)
      },
    },
  })
  const send = (text: string) => {
    setAnswer(text)
    check.mutate({ data: { text } })
  }
  return (
    <AssistantSteps
      before={
        <Step
          number={1}
          title={t('assistant.wishes')}
          text={t('assistant.wishesText')}
        >
          <div className="grid w-full gap-3">
            <Portions
              value={portions}
              onChange={(value) => onWish({ portions: value, wishes })}
            />
            <Field
              label={t('assistant.wishesLabel')}
              hint={t('assistant.wishesHint')}
              value={wishes}
              maxLength={WISHES_MAX}
              autoComplete="off"
              onChange={({ target }) =>
                onWish({ portions, wishes: target.value })
              }
            />
          </div>
        </Step>
      }
      request={isReady ? (request.data?.text ?? null) : null}
      requestFailed={
        request.error
          ? { error: request.error, onRetry: () => void request.refetch() }
          : undefined
      }
      words={{
        fileName: t('assistant.fileName'),
        request: t('assistant.request'),
        sendTitle: t('assistant.sendTitle'),
        send: t('assistant.send'),
        load: t('assistant.load'),
      }}
      maxLength={MAX_TEXT}
      checking={check.isPending}
      failure={check.data ? failureOf(check.data) : null}
      error={check.error}
      onAnswer={send}
      onRetry={() => send(answer)}
    />
  )
}

/** The dishes of the answer, to look through before they are stored. */
function Found({
  check: { recipes = [], updates = [] },
  onBack,
}: {
  check: RecipesCheck
  onBack: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const navigate = useNavigate()
  const refresh = useRefreshStorage()
  const id = useId()
  const [off, setOff] = useState<ReadonlySet<number>>(new Set())
  const chosen = recipes.filter((_, index) => !off.has(index))
  const save = useAddRecipes({
    mutation: {
      onSuccess: ({ added }) => {
        showToast({
          text: s('assistant.saved', { count: added }),
          section: 'storage',
        })
        void navigate(RECIPES, { replace: true })
        return refresh()
      },
    },
  })
  const describe = ({ name, minutes, ingredients }: RecipeData) =>
    [
      minutes ? s('menu.minutes', { count: minutes }) : null,
      s('assistant.products', { count: ingredients.length }),
      updates.includes(name) ? s('assistant.updates') : null,
    ]
      .filter(Boolean)
      .join(' · ')
  return (
    <Block
      rows
      title={s('assistant.found', { count: recipes.length })}
      actions={
        <>
          {save.error ? (
            <p role="alert" className="w-full text-sm text-destructive">
              {errorMessage(t, save.error)}
            </p>
          ) : null}
          <Button
            disabled={!online || chosen.length === 0}
            pending={save.isPending}
            onClick={() => save.mutate({ data: { recipes: chosen } })}
          >
            {s('assistant.save', { count: chosen.length })}
          </Button>
          <Button variant="ghost" disabled={save.isPending} onClick={onBack}>
            {t('common.back')}
          </Button>
        </>
      }
    >
      <p className="pt-1 pb-3 text-sm/5 text-muted-foreground">
        {s('assistant.foundText')}
      </p>
      {recipes.map((recipe, index) => (
        <div key={recipe.name + index} className="flex items-start gap-4 py-3">
          <Checkbox
            id={`${id}-${index}`}
            checked={!off.has(index)}
            onCheckedChange={(checked) => {
              const next = new Set(off)
              if (checked === true) next.delete(index)
              else next.add(index)
              setOff(next)
            }}
          />
          <label
            htmlFor={`${id}-${index}`}
            className="min-w-0 flex-1 font-medium break-words"
          >
            {recipe.name}
            <small className="mt-0.75 block text-sm/5 font-normal text-muted-foreground">
              {describe(recipe)}
            </small>
          </label>
        </div>
      ))}
    </Block>
  )
}
