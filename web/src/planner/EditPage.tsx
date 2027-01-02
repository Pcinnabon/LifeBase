import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router'
import {
  PlanImportance,
  PlanPlace,
  PlanWindow,
  useGetPlanItem,
  useUpdatePlanItem,
  type PlanItemResponse,
  type PlanItemUpdate,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { ChoiceChip, Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { TimeField } from '@/components/TimeField'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { openerOf, useLeaveTo } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { PLAN } from './addresses'
import { lengthText } from './clock'
import { InnerPage } from './PlanPage'
import { useRefreshPlan } from './useRefreshPlan'

/** When an item stands in the plan and how long it takes. What it is, is changed in its
 * section: an errand on its own page. */
export function EditPage() {
  const { t } = useTranslation('planner')
  const { itemId = '' } = useParams()
  const back = openerOf(useLocation(), PLAN)
  const item = useGetPlanItem(itemId)
  return (
    <InnerPage title={item.data?.title ?? t('sheet.time')} back={back}>
      {item.data ? (
        <Edit item={item.data} back={back} />
      ) : item.isError ? (
        <LoadFailed error={item.error} onRetry={() => void item.refetch()} />
      ) : (
        <PageLoading shape="cards" />
      )}
    </InnerPage>
  )
}

/** Lengths offered with one tap, in minutes. */
const LENGTHS = [10, 15, 30, 45, 60, 90, 120]

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-1">
      <legend className="text-sm text-muted-foreground">{title}</legend>
      {children}
    </fieldset>
  )
}

function Edit({ item, back }: { item: PlanItemResponse; back: string }) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('planner')
  const online = useOnline()
  const leave = useLeaveTo()
  const refresh = useRefreshPlan()
  const update = useUpdatePlanItem({
    mutation: {
      onSuccess: () => {
        leave(back)
        return refresh()
      },
    },
  })
  const { day: fixed, fixed_day, due_before_min } = item
  const [changes, setChanges] = useState<PlanItemUpdate>({})
  const values = { ...item, ...changes }
  const set = (next: PlanItemUpdate) =>
    setChanges((before) => ({ ...before, ...next }))
  const [checked, setChecked] = useState(false)
  const noDay = values.start !== null && !fixed_day && values.day === null
  const lengths = LENGTHS.includes(values.duration_min)
    ? LENGTHS
    : [...LENGTHS, values.duration_min].sort((a, b) => a - b)
  // How much an errand matters and its last day are on its own page.
  const own = item.source_section !== 'personal'
  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        setChecked(true)
        if (!noDay && !update.isPending) {
          update.mutate({ itemId: item.id, data: changes })
        }
      }}
    >
      <Block title={t('form.when')}>
        <div className="grid grid-cols-2 gap-4">
          {fixed_day && fixed ? null : (
            <Field
              type="date"
              label={t('form.day')}
              value={values.day ?? ''}
              error={checked && noDay ? t('form.noDay') : undefined}
              onChange={({ target }) => set({ day: target.value || null })}
            />
          )}
          <TimeField
            label={t('form.start')}
            value={values.start ?? ''}
            onChange={(start) => set({ start: start || null })}
          />
        </div>
        <p className="text-sm/5 text-muted-foreground">
          {t(fixed_day ? 'form.fixedHint' : 'form.whenHint')}
        </p>
        {item.kind === 'reminder' ? null : (
          <Group title={t('form.length')}>
            <div className="flex flex-wrap gap-1">
              {lengths.map((minutes) => (
                <ChoiceChip
                  key={minutes}
                  selected={values.duration_min === minutes}
                  onSelect={() => set({ duration_min: minutes })}
                >
                  {lengthText(t, minutes)}
                </ChoiceChip>
              ))}
            </div>
          </Group>
        )}
      </Block>
      {values.start === null ? (
        <Block title={t('form.free')}>
          <Group title={t('form.window')}>
            <Choices
              label={t('form.window')}
              value={values.window}
              onChange={(window) => set({ window })}
              options={Object.values(PlanWindow).map((value) => ({
                value,
                label: t(`windows.${value}`),
              }))}
            />
          </Group>
          {own ? (
            <Group title={t('form.importance')}>
              <Choices
                label={t('form.importance')}
                value={values.importance}
                onChange={(importance) => set({ importance })}
                options={Object.values(PlanImportance).map((value) => ({
                  value,
                  label: t(`importance.${value}`),
                }))}
              />
            </Group>
          ) : null}
          <Group title={t('form.place')}>
            <Choices
              label={t('form.place')}
              value={values.place}
              onChange={(place) => set({ place })}
              options={Object.values(PlanPlace).map((value) => ({
                value,
                label: t(`places.${value}`),
              }))}
            />
          </Group>
          {/* The due time of a step follows its parent. */}
          {own && due_before_min === null ? (
            <Field
              type="date"
              label={t('form.due')}
              value={values.due_day ?? ''}
              onChange={({ target }) => set({ due_day: target.value || null })}
            />
          ) : null}
        </Block>
      ) : null}
      <div className="grid gap-3 px-4 md:px-0">
        {update.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(common, update.error)}
          </p>
        ) : null}
        <Button type="submit" pending={update.isPending} disabled={!online}>
          {t('edit.submit')}
        </Button>
      </div>
    </form>
  )
}
