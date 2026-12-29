import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { useGetErrandHome } from '@/api/generated'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ErrandsArt } from '@/illustrations/ErrandsArt'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { ASSISTANT, NEW } from './addresses'
import { HomeMenu } from './HomeMenu'
import { LabelView, NEW_LABEL } from './LabelView'
import { FirstPage } from './SectionPage'
import { TodayPage } from './TodayPage'
import { useLabels } from './useErrandData'
import { useView } from './useView'
import { useWide } from './useWide'

/** The first page: today, plans, friends and the labels. */
export function HomePage() {
  const { t } = useTranslation('personal')
  const online = useOnline()
  const location = useLocation()
  const wide = useWide()
  const { view } = useView()
  const home = useGetErrandHome()
  const labels = useLabels()
  if (view === NEW_LABEL) return <LabelView />
  if (home.data?.empty && labels.items?.length === 0) {
    const state = openedFrom(location)
    return (
      <FirstPage>
        <Summary
          art={<ErrandsArt />}
          title={t('emptyTitle')}
          text={t('emptyText')}
        >
          {online ? (
            <>
              <Button asChild>
                <Link to={NEW} state={state}>
                  {t('add.first')}
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link to={ASSISTANT} state={state}>
                  {t('assistant.open')}
                </Link>
              </Button>
            </>
          ) : null}
        </Summary>
      </FirstPage>
    )
  }
  if (wide) return <TodayPage />
  return (
    <FirstPage add={{ label: t('add.errand'), to: NEW }}>
      <HomeMenu />
    </FirstPage>
  )
}
