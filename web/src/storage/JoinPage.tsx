import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import {
  ErrorCode,
  useGetHouseholdInvite,
  useJoinHousehold,
} from '@/api/generated'
import { hasCode } from '@/api/http'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { ShelfArt } from '@/illustrations/ShelfArt'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { useOnline } from '@/pwa/online'
import { OVERVIEW } from './addresses'
import { InnerPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'

const hasEnded = (error: unknown) =>
  hasCode(error, ErrorCode.household_invite_not_found)

/** The address an invite link opens: one storage for the people of one home. */
export function JoinPage() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const { token = '' } = useParams()
  const online = useOnline()
  const navigate = useNavigate()
  const refresh = useRefreshStorage()
  // The link works once: asked about again after joining, it would be called broken. So it
  // is asked about once for every visit of the page.
  const invite = useGetHouseholdInvite(token, {
    query: { retry: false, staleTime: 'static', gcTime: 0 },
  })
  const join = useJoinHousehold({
    mutation: {
      onSuccess: async () => {
        await refresh()
        void navigate(OVERVIEW, { replace: true })
      },
    },
  })
  const { data } = invite
  const open = (
    <Button asChild>
      <Link to={OVERVIEW} replace>
        {s('join.open')}
      </Link>
    </Button>
  )
  let content
  if (hasEnded(invite.error) || hasEnded(join.error)) {
    content = (
      <Summary
        art={<UnavailableArt />}
        title={s('join.broken')}
        text={s('join.brokenText')}
      >
        {open}
      </Summary>
    )
  } else if (data?.mine) {
    content = (
      <Summary
        art={<ShelfArt />}
        title={s('join.mine')}
        text={s('join.mineText')}
      >
        {open}
      </Summary>
    )
  } else if (data) {
    content = (
      <Summary
        art={<ShelfArt />}
        caption={s('join.with', { names: data.members.join(', ') })}
        title={s('join.title')}
        text={s(data.in_use ? 'join.inUse' : 'join.text')}
      >
        {join.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, join.error)}
          </p>
        ) : null}
        <Button
          variant={data.in_use ? 'destructive' : 'default'}
          disabled={!online}
          pending={join.isPending}
          onClick={() => join.mutate({ data: { token, leave: data.in_use } })}
        >
          {s(data.in_use ? 'join.joinAnyway' : 'join.join')}
        </Button>
        <Button asChild variant={data.in_use ? 'secondary' : 'ghost'}>
          <Link to={OVERVIEW} replace>
            {s(data.in_use ? 'join.keep' : 'join.later')}
          </Link>
        </Button>
      </Summary>
    )
  } else if (invite.isError) {
    content = (
      <LoadFailed error={invite.error} onRetry={() => void invite.refetch()} />
    )
  } else {
    content = <PageLoading shape="rows" />
  }
  return (
    <InnerPage title={s('join.title')} back={OVERVIEW}>
      {content}
    </InnerPage>
  )
}
