import { keepPreviousData } from '@tanstack/react-query'
import { ClipboardPaste } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import {
  useAddRecipes,
  useCheckRecipes,
  useGetRecipesRequest,
  useListMeals,
  type RecipeData,
  type RecipesProblem,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { CopyButton } from '@/components/CopyButton'
import { Field } from '@/components/Field'
import { LoadFailed } from '@/components/LoadFailed'
import { NoteField } from '@/components/NoteField'
import { PageLoading } from '@/components/PageLoading'
import { PasteSheet } from '@/components/PasteSheet'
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
  const [found, setFound] = useState<RecipeData[] | null>(null)
  return (
    <InnerPage title={t('assistant.title')} back={RECIPES}>
      {found ? (
        <Found recipes={found} onBack={() => setFound(null)} />
      ) : usual.data ? (
        <Steps portions={usual.data.portions} onFound={setFound} />
      ) : usual.isError ? (
        <LoadFailed error={usual.error} onRetry={() => void usual.refetch()} />
      ) : (
        <PageLoading shape="rows" />
      )}
    </InnerPage>
  )
}

function Steps({
  portions: usual,
  onFound,
}: {
  portions: number
  onFound: (recipes: RecipeData[]) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const [portions, setPortions] = useState(usual)
  const [wishes, setWishes] = useState('')
  const asked = useSettled(wishes.trim())
  const request = useGetRecipesRequest(
    { portions, wishes: asked },
    { query: { placeholderData: keepPreviousData } },
  )
  // The text on the button is the one for what is typed now.
  const isReady =
    !!request.data && !request.isPlaceholderData && asked === wishes.trim()
  const text = request.data?.text ?? ''
  const [sent, setSent] = useState(false)
  const [refused, setRefused] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [problem, setProblem] = useState<RecipesProblem | null>(null)
  const check = useCheckRecipes({
    mutation: {
      onSuccess: (answer) => {
        setPasting(false)
        setProblem(answer.problem ?? null)
        if (!answer.problem) onFound(answer.recipes ?? [])
      },
    },
  })
  return (
    <>
      <Block>
        <ol className="grid gap-6">
          <Step
            number={1}
            title={s('assistant.wishes')}
            text={s('assistant.wishesText')}
          >
            <div className="grid w-full gap-3">
              <Portions value={portions} onChange={setPortions} />
              <Field
                label={s('assistant.wishesLabel')}
                hint={s('assistant.wishesHint')}
                value={wishes}
                maxLength={WISHES_MAX}
                autoComplete="off"
                onChange={({ target }) => setWishes(target.value)}
              />
            </div>
          </Step>
          <Step
            number={2}
            title={s('assistant.send')}
            text={s('assistant.sendText')}
          >
            {request.error ? (
              <p role="alert" className="w-full text-destructive">
                {errorMessage(t, request.error)}
              </p>
            ) : null}
            <CopyButton
              variant={sent ? 'secondary' : 'default'}
              disabled={!isReady}
              text={text}
              label={s('assistant.copy')}
              copied={s('assistant.copied')}
              onCopied={() => {
                setSent(true)
                setRefused(false)
              }}
              onFailed={() => setRefused(true)}
            />
            {refused ? (
              <div className="grid w-full gap-2">
                <p role="alert" className="text-sm text-destructive">
                  {s('assistant.copyFailed')}
                </p>
                <NoteField
                  readOnly
                  label={s('assistant.request')}
                  value={text}
                  spellCheck={false}
                  className="max-h-60 min-h-28 pt-7 pb-3"
                  onFocus={({ target }) => target.select()}
                />
              </div>
            ) : null}
          </Step>
          <Step
            number={3}
            title={s('assistant.load')}
            text={problem ? undefined : s('assistant.loadText')}
          >
            {problem ? (
              <p role="alert" className="w-full text-destructive">
                {s(`assistant.problem.${problem}`)}
              </p>
            ) : null}
            <Button
              variant={sent ? 'default' : 'secondary'}
              disabled={!online}
              onClick={() => {
                check.reset()
                setPasting(true)
              }}
            >
              <ClipboardPaste />
              {s('assistant.paste')}
            </Button>
          </Step>
        </ol>
      </Block>
      {pasting ? (
        <PasteSheet
          title={s('assistant.paste')}
          text={s('assistant.pasteText')}
          label={s('assistant.pasteLabel')}
          submit={s('assistant.check')}
          pending={check.isPending}
          error={check.error}
          onCheck={(answer) =>
            check.mutate({ data: { text: answer.slice(0, MAX_TEXT) } })
          }
          onClose={() => setPasting(false)}
        />
      ) : null}
    </>
  )
}

/** The dishes of the answer, to look through before they are stored. */
function Found({
  recipes,
  onBack,
}: {
  recipes: RecipeData[]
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
            {s('assistant.save')}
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
              {[
                recipe.minutes
                  ? s('menu.minutes', { count: recipe.minutes })
                  : null,
                recipe.ingredients.map(({ name }) => name).join(', '),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </label>
        </div>
      ))}
    </Block>
  )
}
