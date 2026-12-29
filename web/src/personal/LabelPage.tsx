import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router'
import {
  useDeleteErrandLabel,
  useListErrands,
  type ErrandLabelResponse,
  type ListErrandsParams,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowLink } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { openedFrom, useLeaveTo } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { todayIn } from '@/workouts/format'
import { doneAddress, HOME, NEW, newAddress } from './addresses'
import { ErrandBlock, ListState } from './ErrandList'
import { LabelView } from './LabelView'
import { MoreMenu } from './MoreMenu'
import { ListPage } from './SectionPage'
import { useErrands, useLabels } from './useErrandData'
import { useFinish } from './useFinish'
import { useRefreshErrands } from './useRefreshErrands'
import { useView } from './useView'

const EDIT = 'edit-label'

/** The errands of one label, or those without any. */
export function LabelPage() {
  const { t } = useTranslation('personal')
  const { labelId } = useParams()
  const { items, error } = useLabels()
  const { view } = useView()
  const label = items?.find(({ id }) => id === labelId)
  if (!labelId) {
    return (
      <ListPage
        title={t('unlabelled.title')}
        place="unlabelled"
        add={{ label: t('add.errand'), to: NEW }}
      >
        <Errands of={{ unlabelled: true }} done="none" />
      </ListPage>
    )
  }
  if (!label) {
    return (
      <ListPage title={t('labels.one')}>
        {items ? (
          <Block>
            <p>{t('labels.gone')}</p>
          </Block>
        ) : error ? (
          <LoadFailed error={error} />
        ) : (
          <PageLoading shape="rows" />
        )}
      </ListPage>
    )
  }
  if (view === EDIT) return <LabelView key={labelId} label={label} />
  return (
    <ListPage
      key={labelId}
      title={label.name}
      place={{ label: labelId }}
      tools={<LabelMenu label={label} />}
      add={{
        label: t('add.labelled', { name: label.name }),
        to: newAddress({ label: labelId }),
      }}
    >
      <Errands of={{ label_id: labelId }} done={labelId} labels />
    </ListPage>
  )
}

function Errands({
  of,
  done,
  labels,
}: {
  of: ListErrandsParams
  done: string
  labels?: boolean
}) {
  const { t } = useTranslation('personal')
  const location = useLocation()
  const today = todayIn(useCurrentUser().timezone)
  const list = useErrands(of)
  const closed = useListErrands({ ...of, view: 'closed', limit: 1 })
  const finishing = useFinish()
  return (
    <>
      <ListState list={list} none={t('list.none')}>
        <ErrandBlock
          errands={list.items}
          finishing={finishing}
          today={today}
          labels={labels}
        />
      </ListState>
      {closed.data?.total ? (
        <Block rows>
          <RowLink
            plain
            to={doneAddress(done)}
            state={openedFrom(location)}
            title={t('done.title')}
            value={closed.data.total}
          />
        </Block>
      ) : null}
      {finishing.dialog}
    </>
  )
}

function LabelMenu({ label }: { label: ErrandLabelResponse }) {
  const { t } = useTranslation('personal')
  const online = useOnline()
  const { open } = useView()
  const leave = useLeaveTo()
  const refresh = useRefreshErrands()
  const [deleting, setDeleting] = useState(false)
  const remove = useDeleteErrandLabel({
    mutation: {
      onSuccess: () => {
        leave(HOME)
        return refresh()
      },
    },
  })
  if (!online) return null
  return (
    <>
      <MoreMenu
        label={t('labels.menu')}
        title={label.name}
        actions={[
          { icon: Pencil, title: t('labels.edit'), onSelect: () => open(EDIT) },
          {
            icon: Trash2,
            title: t('labels.delete'),
            onSelect: () => setDeleting(true),
          },
        ]}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t('labels.deleteTitle')}
        text={t('labels.kept')}
        confirm={t('labels.delete')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate({ labelId: label.id })}
      />
    </>
  )
}
