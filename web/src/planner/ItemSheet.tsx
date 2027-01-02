import {
  ArrowRight,
  CalendarClock,
  CalendarX,
  Check,
  Inbox,
  Pencil,
  Plus,
  SkipForward,
  Sunrise,
  Trash2,
  Undo2,
  UserRound,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import {
  useCreatePlanItem,
  useUpdatePlanItem,
  type PlanItemResponse,
} from '@/api/generated'
import { Row, RowButton, RowLink } from '@/components/Block'
import { ChoiceChip } from '@/components/Choices'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { sentence } from '@/workouts/format'
import { editAddress } from './addresses'
import { useItemDetail } from './useItemDetail'
import { useDayName } from './useDayName'
import { useItemActions } from './useItemActions'
import { usePeople } from './usePeople'
import { useRefreshPlan } from './useRefreshPlan'

/** An item: what it is, its steps, and everything one can do with it. */
export function ItemSheet({
  item,
  onClose,
}: {
  item: PlanItemResponse
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('planner')
  const online = useOnline()
  const location = useLocation()
  const dayName = useDayName()
  const detail = useItemDetail()(item)
  const actions = useItemActions(onClose)
  const [adding, setAdding] = useState(false)
  const [declining, setDeclining] = useState(false)
  const open = item.status === 'planned'
  // A friend has it: whoever does it marks it.
  const away =
    item.mine && item.assignee !== null && item.handover !== 'declined'
  const when = [item.day ? dayName(item.day) : t('days.someday'), item.start]
  const busy = actions.pending
  // It only takes up its hours: nothing to mark, to do first or to hand over.
  const work = item.kind === 'work'
  return (
    <>
      <Dialog open onOpenChange={(shown) => (shown ? null : onClose())}>
        <DialogContent sheet>
          <DialogTitle>{item.title}</DialogTitle>
          <DialogDescription>
            {sentence(when.filter(Boolean).join(', '), i18n.language)}
            <br />
            {detail}
            {item.note ? (
              <>
                <br />
                {item.note}
              </>
            ) : null}
            {item.handover === 'declined' && item.handover_note ? (
              <>
                <br />
                {t('sheet.reason', { note: item.handover_note })}
              </>
            ) : null}
          </DialogDescription>
          {item.steps.length > 0 ? (
            <div className="divide-y divide-(--outline-variant)">
              {item.steps.map((step) => (
                <Row
                  key={step.id}
                  plain
                  icon={step.status === 'done' ? Check : Plus}
                  title={step.title}
                  detail={[
                    step.assignee?.display_name,
                    step.handover === 'declined'
                      ? t('steps.declined')
                      : t(`steps.${step.status === 'done' ? 'done' : 'open'}`),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                />
              ))}
            </div>
          ) : null}
          {!online ? (
            <p className="text-sm text-muted-foreground">{t('offline')}</p>
          ) : declining ? (
            <Decline
              onSend={(note) => actions.answer(item, false, note)}
              onCancel={() => setDeclining(false)}
            />
          ) : adding ? (
            <StepForm parent={item} onDone={() => setAdding(false)} />
          ) : (
            <>
              <div className="grid gap-2 empty:hidden">
                {!item.mine && item.handover === 'given' && open ? (
                  <Button
                    disabled={busy}
                    onClick={() => actions.answer(item, true)}
                  >
                    {t('sheet.take')}
                  </Button>
                ) : null}
                {item.completion === 'section' ||
                away ||
                (work && item.status !== 'skipped') ? null : open ? (
                  <Button
                    variant={
                      !item.mine && item.handover === 'given'
                        ? 'secondary'
                        : 'default'
                    }
                    disabled={busy}
                    onClick={() => actions.finish(item)}
                  >
                    <Check aria-hidden="true" />
                    {t('sheet.done')}
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => actions.reopen(item)}
                  >
                    <Undo2 aria-hidden="true" />
                    {t('sheet.reopen')}
                  </Button>
                )}
              </div>
              <div className="divide-y divide-(--outline-variant)">
                {item.link ? (
                  <RowLink
                    plain
                    icon={ArrowRight}
                    end={null}
                    to={item.link}
                    state={openedFrom(location)}
                    title={t('sheet.open', {
                      section: t(`sources.${item.source_section}`),
                    })}
                  />
                ) : null}
                {open && item.mine ? (
                  <>
                    <RowButton
                      plain
                      icon={CalendarClock}
                      end={null}
                      title={t('sheet.later')}
                      disabled={busy}
                      onClick={() => actions.postpone(item, 'later')}
                    />
                    {item.fixed_day ? null : (
                      <>
                        <RowButton
                          plain
                          icon={Sunrise}
                          end={null}
                          title={t('sheet.tomorrow')}
                          disabled={busy}
                          onClick={() => actions.postpone(item, 'tomorrow')}
                        />
                        {item.day && item.kind !== 'routine' ? (
                          <RowButton
                            plain
                            icon={Inbox}
                            end={null}
                            title={t('sheet.someday')}
                            disabled={busy}
                            onClick={() => actions.postpone(item, 'someday')}
                          />
                        ) : null}
                      </>
                    )}
                    <RowLink
                      plain
                      icon={Pencil}
                      end={null}
                      title={t('sheet.time')}
                      to={editAddress(item.id)}
                      state={openedFrom(location)}
                    />
                    {item.parent_id === null && !work ? (
                      <RowButton
                        plain
                        icon={Plus}
                        end={null}
                        title={t('sheet.step')}
                        onClick={() => setAdding(true)}
                      />
                    ) : null}
                    {work ? null : <Hand item={item} onDone={onClose} />}
                    {away ? null : (
                      <RowButton
                        plain
                        icon={SkipForward}
                        end={null}
                        title={t('sheet.skip')}
                        disabled={busy}
                        onClick={() => actions.skip(item)}
                      />
                    )}
                  </>
                ) : null}
                {open && !item.mine ? (
                  <RowButton
                    plain
                    icon={CalendarX}
                    end={null}
                    title={t('sheet.decline')}
                    onClick={() => setDeclining(true)}
                  />
                ) : null}
                {item.mine ? (
                  <RowButton
                    plain
                    icon={Trash2}
                    end={null}
                    className="text-destructive"
                    title={t(
                      item.created_by === 'section'
                        ? 'sheet.remove'
                        : 'sheet.delete',
                    )}
                    disabled={busy}
                    onClick={() => actions.remove(item)}
                  />
                ) : null}
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="ghost">{t('sheet.close')}</Button>
                </DialogClose>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      {actions.dialog}
    </>
  )
}

/** Who does it: the member or one of the people who agreed to exchange items. */
function Hand({
  item,
  onDone,
}: {
  item: PlanItemResponse
  onDone: () => void
}) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('planner')
  const people = usePeople()
  const [open, setOpen] = useState(false)
  const refresh = useRefreshPlan()
  const update = useUpdatePlanItem({
    mutation: {
      onSuccess: () => {
        onDone()
        return refresh()
      },
    },
  })
  if (people.length === 0 || item.completion === 'section') return null
  const current =
    item.assignee && item.handover !== 'declined' ? item.assignee.user_id : null
  const give = (assignee_id: string | null) =>
    update.mutate({ itemId: item.id, data: { assignee_id } })
  return (
    <div>
      <RowButton
        plain
        icon={UserRound}
        end={null}
        aria-expanded={open}
        title={t('sheet.hand')}
        value={current ? item.assignee?.display_name : t('hand.me')}
        onClick={() => setOpen(!open)}
      />
      {open ? (
        <div className="flex flex-wrap gap-2 pb-3">
          <ChoiceChip
            selected={current === null}
            disabled={update.isPending}
            onSelect={() => give(null)}
          >
            {t('hand.me')}
          </ChoiceChip>
          {people.map((person) => (
            <ChoiceChip
              key={person.user_id}
              selected={current === person.user_id}
              disabled={update.isPending}
              onSelect={() => give(person.user_id)}
            >
              {person.display_name}
            </ChoiceChip>
          ))}
        </div>
      ) : null}
      {update.error ? (
        <p role="alert" className="pb-3 text-sm text-destructive">
          {errorMessage(common, update.error)}
        </p>
      ) : null}
    </div>
  )
}

/** Something that has to be done first, perhaps by another person. */
function StepForm({
  parent,
  onDone,
}: {
  parent: PlanItemResponse
  onDone: () => void
}) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('planner')
  const people = usePeople()
  const refresh = useRefreshPlan()
  const [title, setTitle] = useState('')
  const [who, setWho] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  const create = useCreatePlanItem({
    mutation: {
      onSuccess: () => {
        onDone()
        return refresh()
      },
    },
  })
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (!title.trim()) {
          setMissing(true)
          return
        }
        create.mutate({
          data: {
            title: title.trim(),
            parent_id: parent.id,
            assignee_id: who,
            // An hour before, when the hour of the parent is known.
            due_before_min: parent.start ? 60 : null,
          },
        })
      }}
    >
      <Field
        autoFocus
        label={t('steps.title')}
        value={title}
        maxLength={200}
        hint={parent.start ? t('steps.due') : undefined}
        error={missing && !title.trim() ? t('form.noTitle') : undefined}
        onChange={({ target }) => setTitle(target.value)}
      />
      {people.length > 0 ? (
        <div
          role="group"
          aria-label={t('sheet.hand')}
          className="flex flex-wrap gap-2"
        >
          <ChoiceChip selected={who === null} onSelect={() => setWho(null)}>
            {t('hand.me')}
          </ChoiceChip>
          {people.map((person) => (
            <ChoiceChip
              key={person.user_id}
              selected={who === person.user_id}
              onSelect={() => setWho(person.user_id)}
            >
              {person.display_name}
            </ChoiceChip>
          ))}
        </div>
      ) : null}
      {create.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(common, create.error)}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" pending={create.isPending}>
          {t('steps.add')}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          {common('common.cancel')}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Giving an item back, with a word for its owner. */
function Decline({
  onSend,
  onCancel,
}: {
  onSend: (note: string) => void
  onCancel: () => void
}) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('planner')
  const [note, setNote] = useState('')
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        onSend(note.trim())
      }}
    >
      <Field
        autoFocus
        label={t('decline.note')}
        hint={t('decline.hint')}
        value={note}
        maxLength={1000}
        onChange={({ target }) => setNote(target.value)}
      />
      <DialogFooter>
        <Button type="submit">{t('decline.send')}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {common('common.cancel')}
        </Button>
      </DialogFooter>
    </form>
  )
}
