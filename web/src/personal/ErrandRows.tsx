import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ErrandPerson } from '@/api/generated'
import { Block, Row, RowButton } from '@/components/Block'
import { useFriends } from '@/profile/useFriends'
import { lasts, type Draft, type DraftChange } from './draft'
import { NEW_LABEL } from './LabelView'
import { REPEAT } from './RepeatView'
import {
  ImportanceSheet,
  LabelsSheet,
  SwitchRow,
  WhenSheet,
  WhoSheet,
} from './sheets'
import { useLabels } from './useErrandData'
import { ROWS, type RowName, type useSheet } from './useSheet'
import type { useView } from './useView'
import { repeatShortText, whenText } from './words'

/**
 * What an errand has besides its name: a row for each thing with its value now, and a tap
 * to change it. The same on a new errand and on one that is there.
 */
export function ErrandRows({
  draft,
  today,
  sheet: [sheet, setSheet],
  view,
  once,
  person,
  only,
  onChange,
  children,
}: {
  draft: Draft
  today: string
  sheet: ReturnType<typeof useSheet>
  view: ReturnType<typeof useView>
  /** An errand of a series: another day is only for this one. */
  once?: boolean
  /** Who has it, when that is not one of the friends any more. */
  person?: ErrandPerson | null
  /** The rows to show; without it all of them. */
  only?: readonly RowName[]
  /** Without it the rows only show. */
  onChange?: (change: DraftChange) => void
  /** More rows after them. */
  children?: ReactNode
}) {
  const { t, i18n } = useTranslation('personal')
  const { language } = i18n
  const { items = [] } = useLabels()
  const { friends } = useFriends()
  const given =
    friends.find(({ id }) => id === draft.personId) ??
    (person?.id === draft.personId ? person : undefined)
  const values: Record<RowName, string> = {
    labels:
      items
        .filter(({ id }) => draft.labelIds.includes(id))
        .map(({ name }) => name)
        .join(', ') || t('labels.nothing'),
    when: draft.date
      ? whenText(
          {
            date: draft.date,
            time: draft.time || null,
            end: lasts(draft) ? draft.end : null,
            deadline: draft.deadline,
          },
          today,
          language,
          t,
        )
      : t('when.someday'),
    repeat: draft.repeat
      ? repeatShortText(draft.repeat, language, t)
      : t('repeat.no'),
    whose: given?.display_name ?? t('whose.i'),
    importance: t(`importance.short.${draft.importance}`),
  }
  const names = only ?? ROWS
  const close = () => setSheet(null)
  return (
    <>
      <Block rows>
        {names.map((name) => {
          const row = {
            plain: true,
            title: t(`fields.${name}`),
            // A long value wraps instead of pushing the name away.
            value: (
              <span className="block max-w-[52vw] text-right break-words md:max-w-80">
                {values[name]}
              </span>
            ),
          }
          // Of what has a start and an end: under what says when it comes.
          const busy =
            name === 'repeat' && onChange && draft.date && lasts(draft) ? (
              <SwitchRow
                row
                title={t('fields.busy')}
                text={t('fields.busyHint')}
                checked={draft.busy}
                onChange={(value) => onChange({ busy: value })}
              />
            ) : null
          const shown = onChange ? (
            <RowButton
              {...row}
              aria-haspopup={name === 'repeat' ? undefined : 'dialog'}
              onClick={() =>
                name === 'repeat' ? view.open(REPEAT) : setSheet(name)
              }
            />
          ) : (
            <Row {...row} />
          )
          return (
            <Fragment key={name}>
              {shown}
              {busy}
            </Fragment>
          )
        })}
        {children}
      </Block>
      {onChange && sheet === 'labels' ? (
        <LabelsSheet
          chosen={draft.labelIds}
          onChange={onChange}
          onNew={() => view.open(NEW_LABEL)}
          onClose={close}
        />
      ) : null}
      {onChange && sheet === 'when' ? (
        <WhenSheet
          draft={draft}
          today={today}
          once={once}
          onChange={onChange}
          onClose={close}
        />
      ) : null}
      {onChange && sheet === 'whose' ? (
        <WhoSheet chosen={draft.personId} onChange={onChange} onClose={close} />
      ) : null}
      {onChange && sheet === 'importance' ? (
        <ImportanceSheet
          chosen={draft.importance}
          dated={draft.date !== ''}
          onChange={onChange}
          onClose={close}
        />
      ) : null}
    </>
  )
}
