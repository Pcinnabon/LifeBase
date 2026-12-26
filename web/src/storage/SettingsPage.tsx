import {
  Bell,
  BookOpenCheck,
  ReceiptText,
  Shapes,
  UserPlus,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import {
  useCreateHouseholdInvite,
  useGetHousehold,
  useLeaveHousehold,
  type HouseholdInviteResponse,
} from '@/api/generated'
import { Block, Row, RowLink } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CopyButton } from '@/components/CopyButton'
import { LoadFailed } from '@/components/LoadFailed'
import { NoteField } from '@/components/NoteField'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { UserAvatar } from '@/profile/UserAvatar'
import { useOnline } from '@/pwa/online'
import { dayMonthText } from '@/workouts/format'
import { OVERVIEW, CATEGORIES, RECEIPTS, REMINDERS, RULES } from './addresses'
import { InnerPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'

/** Who shares the storage, and what the section can be adjusted with. */
export function SettingsPage() {
  const { t } = useTranslation('storage')
  const state = openedFrom(useLocation())
  return (
    <InnerPage title={t('settings.title')} back={OVERVIEW}>
      <People />
      <Block rows>
        <RowLink
          to={CATEGORIES}
          state={state}
          icon={Shapes}
          title={t('categories.title')}
          detail={t('settings.categoriesText')}
        />
        <RowLink
          to={RULES}
          state={state}
          icon={BookOpenCheck}
          title={t('settings.rules')}
          detail={t('settings.rulesText')}
        />
        <RowLink
          to={RECEIPTS}
          state={state}
          icon={ReceiptText}
          title={t('settings.receipts')}
          detail={t('settings.receiptsText')}
        />
        <RowLink
          to={REMINDERS}
          state={state}
          icon={Bell}
          title={t('reminders.title')}
          detail={t('reminders.text')}
        />
      </Block>
    </InnerPage>
  )
}

function People() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const navigate = useNavigate()
  const refresh = useRefreshStorage()
  const household = useGetHousehold()
  const [invited, setInvited] = useState<HouseholdInviteResponse | null>(null)
  const [leaving, setLeaving] = useState(false)
  const invite = useCreateHouseholdInvite({
    mutation: { onSuccess: setInvited },
  })
  const leave = useLeaveHousehold({
    mutation: {
      onSuccess: () => {
        void navigate(OVERVIEW, { replace: true })
        return refresh()
      },
    },
  })
  const { data } = household
  if (!data) {
    return household.isError ? (
      <LoadFailed
        error={household.error}
        onRetry={() => void household.refetch()}
      />
    ) : (
      <PageLoading shape="rows" />
    )
  }
  return (
    <Block
      rows
      title={s('settings.people')}
      actions={
        <>
          <p className="w-full text-sm/5 text-muted-foreground">
            {data.full
              ? s('settings.full', { limit: data.members.length })
              : s('settings.peopleText')}
          </p>
          {invite.error ? (
            <p role="alert" className="w-full text-sm text-destructive">
              {errorMessage(t, invite.error)}
            </p>
          ) : null}
          <Button
            variant="secondary"
            disabled={!online || data.full}
            pending={invite.isPending}
            onClick={() => invite.mutate()}
          >
            <UserPlus />
            {s('settings.invite')}
          </Button>
          {data.members.length > 1 ? (
            <Button
              variant="ghost"
              disabled={!online}
              onClick={() => setLeaving(true)}
            >
              {s('settings.leave')}
            </Button>
          ) : null}
        </>
      }
    >
      {data.members.map((member) => (
        <Row
          key={member.username}
          media={<UserAvatar user={member} className="size-11" />}
          title={member.display_name}
          detail={member.me ? s('settings.me') : null}
        />
      ))}
      {invited ? (
        <InviteReady invite={invited} onClose={() => setInvited(null)} />
      ) : null}
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title={s('settings.leaveTitle')}
        text={s('settings.leaveText')}
        confirm={s('settings.leave')}
        pending={leave.isPending}
        error={leave.error}
        onConfirm={() => leave.mutate()}
      />
    </Block>
  )
}

/** The link is shown once: the server keeps only its hash. */
function InviteReady({
  invite: { url, expires_at: expires },
  onClose,
}: {
  invite: HouseholdInviteResponse
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('storage')
  const [refused, setRefused] = useState(false)
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet>
        <DialogTitle>{t('settings.inviteReady')}</DialogTitle>
        <DialogDescription>
          {t('settings.inviteText', {
            date: dayMonthText(expires.slice(0, 10), i18n.language),
          })}
        </DialogDescription>
        <NoteField
          readOnly
          label={t('settings.link')}
          value={url}
          spellCheck={false}
          className="min-h-20 pt-7 pb-3 break-all"
          onFocus={({ target }) => target.select()}
        />
        <p className="text-sm/5 text-muted-foreground">{t('settings.seen')}</p>
        {refused ? (
          <p role="alert" className="text-sm text-destructive">
            {t('settings.copyFailed')}
          </p>
        ) : null}
        <DialogFooter>
          <CopyButton
            text={url}
            label={t('settings.copy')}
            copied={t('settings.copied')}
            onFailed={() => setRefused(true)}
          />
          <Button variant="ghost" onClick={onClose}>
            {t('settings.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
