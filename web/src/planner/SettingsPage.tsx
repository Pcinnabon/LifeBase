import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  PlanSource,
  useCreatePlanChain,
  useDeletePlanChain,
  useGetPlanHours,
  useListPlanChains,
  usePutPlanChain,
  usePutPlanHours,
  type PlanChainResponse,
  type PlanHours,
} from '@/api/generated'
import { Block, Row, RowButton } from '@/components/Block'
import { ChoiceChip } from '@/components/Choices'
import { Field } from '@/components/Field'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { weekdayName, WEEKDAYS } from '@/workouts/format'
import { InnerPage } from './SectionPage'
import { ALL, usePeople } from './usePeople'
import { useRefreshPlan } from './useRefreshPlan'

/** The member's hours, what follows what, and the people who help. */
export function SettingsPage() {
  const { t } = useTranslation('planner')
  const hours = useGetPlanHours()
  return (
    <InnerPage title={t('settings.title')}>
      {hours.data ? (
        <>
          <Hours initial={hours.data} />
          <Chains />
          <People />
          <Block title={t('google.title')}>
            <p className="text-sm/5 text-muted-foreground">
              {t('google.text')}
            </p>
          </Block>
        </>
      ) : hours.isError ? (
        <LoadFailed error={hours.error} onRetry={() => void hours.refetch()} />
      ) : (
        <PageLoading shape="cards" />
      )}
    </InnerPage>
  )
}

/** A clock field cannot show "24:00": the end of the day is midnight there. */
const shownEnd = (end: string) => (end === '24:00' ? '00:00' : end)
const sentEnd = (end: string) => (end === '00:00' ? '24:00' : end)

function Hours({ initial }: { initial: PlanHours }) {
  const { t: common, i18n } = useTranslation()
  const { t } = useTranslation('planner')
  const online = useOnline()
  const refresh = useRefreshPlan()
  const [hours, setHours] = useState(initial)
  const set = (changes: Partial<PlanHours>) =>
    setHours((before) => ({ ...before, ...changes }))
  const save = usePutPlanHours({
    mutation: {
      onSuccess: () => {
        showToast({ section: 'planner', text: t('hours.saved') })
        return refresh()
      },
    },
  })
  const wrong =
    !hours.day_start ||
    !hours.work_start ||
    hours.day_start >= hours.day_end ||
    hours.work_start >= hours.work_end
  return (
    <Block title={t('hours.title')}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          if (!wrong) save.mutate({ data: hours })
        }}
      >
        <p className="text-sm/5 text-muted-foreground">{t('hours.text')}</p>
        <div className="grid grid-cols-2 gap-4">
          <Field
            type="time"
            label={t('hours.dayStart')}
            value={hours.day_start}
            onChange={({ target }) => set({ day_start: target.value })}
          />
          <Field
            type="time"
            label={t('hours.dayEnd')}
            value={shownEnd(hours.day_end)}
            onChange={({ target }) => set({ day_end: sentEnd(target.value) })}
          />
          <Field
            type="time"
            label={t('hours.workStart')}
            value={hours.work_start}
            onChange={({ target }) => set({ work_start: target.value })}
          />
          <Field
            type="time"
            label={t('hours.workEnd')}
            value={shownEnd(hours.work_end)}
            onChange={({ target }) => set({ work_end: sentEnd(target.value) })}
          />
        </div>
        <div
          role="group"
          aria-label={t('hours.workDays')}
          className="grid grid-cols-7 gap-1"
        >
          {WEEKDAYS.map((day) => (
            <ChoiceChip
              key={day}
              selected={hours.work_days.includes(day)}
              onSelect={() =>
                set({
                  work_days: hours.work_days.includes(day)
                    ? hours.work_days.filter((one) => one !== day)
                    : [...hours.work_days, day],
                })
              }
            >
              <span className="-mx-2 block text-center">
                {weekdayName(day, i18n.language)}
              </span>
            </ChoiceChip>
          ))}
        </div>
        {wrong ? (
          <p role="alert" className="text-sm text-destructive">
            {t('hours.wrong')}
          </p>
        ) : null}
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(common, save.error)}
          </p>
        ) : null}
        <Button
          type="submit"
          pending={save.isPending}
          disabled={wrong || !online || hours === initial}
        >
          {common('common.save')}
        </Button>
      </form>
    </Block>
  )
}

/** "After this, do that". */
function Chains() {
  const { t } = useTranslation('planner')
  const online = useOnline()
  const refresh = useRefreshPlan()
  const chains = useListPlanChains(ALL)
  const put = usePutPlanChain({ mutation: { onSettled: () => refresh() } })
  const [open, setOpen] = useState<PlanChainResponse | 'new' | null>(null)
  return (
    <Block title={t('chains.title')}>
      <p className="text-sm/5 text-muted-foreground">{t('chains.text')}</p>
      <div className="divide-y divide-(--outline-variant)">
        {chains.data?.items.map((chain) => (
          <div key={chain.id} className="flex items-center gap-3">
            <RowButton
              end={null}
              title={chain.title}
              detail={t('chains.after', {
                section: t(`sources.${chain.after_section}`),
              })}
              aria-haspopup="dialog"
              onClick={() => setOpen(chain)}
            />
            <Switch
              aria-label={t('chains.enabled', { title: chain.title })}
              checked={chain.enabled}
              disabled={put.isPending || !online}
              onCheckedChange={(enabled) => {
                const { id, ...data } = chain
                put.mutate({ chainId: id, data: { ...data, enabled } })
              }}
            />
          </div>
        ))}
      </div>
      <Button
        variant="secondary"
        aria-haspopup="dialog"
        disabled={!online}
        onClick={() => setOpen('new')}
      >
        <Plus aria-hidden="true" />
        {t('chains.add')}
      </Button>
      {open ? (
        <ChainSheet
          chain={open === 'new' ? undefined : open}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Block>
  )
}

function SourceSelect({
  label,
  value,
  onChange,
}: {
  label: string
  value: PlanSource
  onChange: (value: PlanSource) => void
}) {
  const { t } = useTranslation('planner')
  return (
    <label className="grid gap-1 text-sm text-muted-foreground">
      {label}
      <NativeSelect
        className="w-full"
        value={value}
        onChange={({ target }) => {
          const found = Object.values(PlanSource).find(
            (one) => one === target.value,
          )
          if (found) onChange(found)
        }}
      >
        {Object.values(PlanSource).map((source) => (
          <NativeSelectOption key={source} value={source}>
            {t(`sources.${source}`)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  )
}

function ChainSheet({
  chain,
  onClose,
}: {
  chain?: PlanChainResponse
  onClose: () => void
}) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('planner')
  const refresh = useRefreshPlan()
  const [title, setTitle] = useState(chain?.title ?? '')
  const [after, setAfter] = useState<PlanSource>(
    chain?.after_section ?? 'errands',
  )
  const [section, setSection] = useState<PlanSource>(
    chain?.section ?? 'errands',
  )
  const [checked, setChecked] = useState(false)
  const mutation = {
    onSuccess: () => {
      onClose()
      return refresh()
    },
  }
  const create = useCreatePlanChain({ mutation })
  const put = usePutPlanChain({ mutation })
  const remove = useDeletePlanChain({ mutation })
  const busy = create.isPending || put.isPending || remove.isPending
  const error = create.error ?? put.error ?? remove.error
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>{t(chain ? 'chains.edit' : 'chains.new')}</DialogTitle>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            setChecked(true)
            if (!title.trim() || busy) return
            const data = {
              title: title.trim(),
              after_section: after,
              // Another section has other kinds.
              after_kind:
                after === chain?.after_section ? chain.after_kind : null,
              section,
              duration_min: chain?.duration_min ?? 15,
              enabled: chain?.enabled ?? true,
            }
            if (chain) put.mutate({ chainId: chain.id, data })
            else create.mutate({ data })
          }}
        >
          <SourceSelect
            label={t('chains.when')}
            value={after}
            onChange={setAfter}
          />
          <Field
            label={t('chains.then')}
            value={title}
            maxLength={200}
            error={checked && !title.trim() ? t('form.noTitle') : undefined}
            onChange={({ target }) => setTitle(target.value)}
          />
          <SourceSelect
            label={t('chains.where')}
            value={section}
            onChange={setSection}
          />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(common, error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" pending={busy}>
              {common('common.save')}
            </Button>
            {chain ? (
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => remove.mutate({ chainId: chain.id })}
              >
                {t('chains.delete')}
              </Button>
            ) : null}
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                {common('common.cancel')}
              </Button>
            </DialogClose>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The friends items can be handed to. */
function People() {
  const { t } = useTranslation('planner')
  const people = usePeople()
  return (
    <Block title={t('people.title')}>
      <p className="text-sm/5 text-muted-foreground">
        {t(people.length > 0 ? 'people.text' : 'people.none')}
      </p>
      {people.length > 0 ? (
        <div className="divide-y divide-(--outline-variant)">
          {people.map((person) => (
            <Row
              key={person.user_id}
              title={person.display_name}
              detail={`@${person.username}`}
            />
          ))}
        </div>
      ) : null}
    </Block>
  )
}
