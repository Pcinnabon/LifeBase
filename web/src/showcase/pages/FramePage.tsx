import { useState, type ReactNode } from 'react'
import { Dumbbell, Plus, Scale, Settings, Settings2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Banner } from '@/components/Banner'
import { Skeleton } from '@/components/Skeleton'
import { Summary } from '@/components/Summary'
import { Toaster } from '@/components/Toaster'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { OfflineArt } from '@/illustrations/OfflineArt'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { BarAction } from '@/layout/BarAction'
import { BarSave } from '@/layout/BarSave'
import { BarSearch } from '@/layout/BarSearch'
import { BarStrip } from '@/layout/BarStrip'
import { BarTabs } from '@/layout/BarTabs'
import { PageBar, type PageTone } from '@/layout/PageBar'
import { HERO_BUTTON, HomeHero } from '@/pages/HomeHero'
import { Block, Page, PageHeader, Specimen } from '../parts'

const HERE = '/frame'
const none = () => undefined

/** A bar out of its page: it does not stick and is cut to a card's corners. */
function Bar({
  section,
  children,
}: {
  section?: PageTone
  children: ReactNode
}) {
  return (
    <div
      data-section={section}
      className="overflow-hidden rounded-xl [&>.page-bar]:static"
    >
      {children}
    </div>
  )
}

function Bars() {
  const { t } = useTranslation('showcase')
  const [tab, setTab] = useState('all')
  return (
    <div className="grid gap-3">
      <Bar>
        <PageBar
          heading={false}
          title={t('frame.bar.today')}
          tools={
            <span className="mr-2 grid size-10 place-items-center rounded-full bg-muted font-medium">
              A
            </span>
          }
        />
      </Bar>
      <Bar>
        <PageBar
          heading={false}
          title={t('frame.bar.details')}
          back={HERE}
          tools={<BarSave changed onSave={none} />}
        />
      </Bar>
      <Bar section="watchlist">
        <PageBar
          heading={false}
          section="watchlist"
          title={t('frame.bar.list')}
          sub={t('frame.bar.members')}
          large
          back={HERE}
          close={HERE}
          tools={
            <>
              <BarSearch label={t('frame.bar.search')} />
              <BarAction
                icon={Settings2}
                label={t('frame.bar.filters')}
                count={2}
                onSelect={none}
              />
              <BarAction
                main
                icon={Plus}
                label={t('frame.bar.add')}
                onSelect={none}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('frame.bar.settings')}
              >
                <Settings />
              </Button>
            </>
          }
          tabs={
            <BarTabs
              label={t('frame.bar.list')}
              current={tab}
              tabs={(['all', 'want', 'watched'] as const).map((id, index) => ({
                id,
                label: t(`frame.bar.${id}`),
                count: [9, 6, 3][index],
                onSelect: () => setTab(id),
              }))}
              pinned={
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label={t('frame.bar.filters')}
                >
                  <Settings2 />
                  <b aria-hidden="true">2</b>
                </Button>
              }
            />
          }
        />
      </Bar>
      <Bar section="watchlist">
        <PageBar
          heading={false}
          section="watchlist"
          title={t('frame.bar.add')}
          back={HERE}
          close={HERE}
          search={<BarSearch cover label={t('frame.bar.search')} />}
        />
      </Bar>
      <Bar section="workouts">
        <PageBar
          heading={false}
          section="workouts"
          title={t('frame.bar.workouts')}
          close={HERE}
          strip={
            <BarStrip
              title={t('frame.bar.offline')}
              text={t('frame.bar.reconnect')}
              action={{ label: t('frame.bar.refresh'), onSelect: none }}
            />
          }
        />
      </Bar>
    </div>
  )
}

/** The top bar, short messages, notices, loading and pages filled with a drawing. */
export function FramePage() {
  const { t } = useTranslation('showcase')
  return (
    <Page>
      <PageHeader title={t('frame.title')} intro={t('frame.intro')} />
      <Block title={t('frame.bar.title')} note={t('frame.bar.note')}>
        <Bars />
      </Block>
      <Block title={t('frame.hero.title')} note={t('frame.hero.note')}>
        <div className="grid gap-3 lg:grid-cols-2">
          {(
            [
              ['workouts', Dumbbell],
              ['health', Scale],
            ] as const
          ).map(([section, icon]) => (
            <Bar key={section} section={section}>
              <PageBar
                heading={false}
                section={section}
                title={t('frame.bar.today')}
              />
              <div data-hero="">
                <HomeHero
                  icon={icon}
                  category={t(`frame.hero.${section}.category`)}
                  title={t(`frame.hero.${section}.name`)}
                  detail={t(`frame.hero.${section}.detail`)}
                >
                  <Button className={HERO_BUTTON}>
                    {t(`frame.hero.${section}.action`)}
                  </Button>
                </HomeHero>
              </div>
            </Bar>
          ))}
        </div>
      </Block>
      <Block title={t('frame.messages.title')} note={t('frame.messages.note')}>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => showToast({ text: t('frame.messages.saved') })}
          >
            {t('frame.messages.short')}
          </Button>
          <Button
            variant="secondary"
            data-section="workouts"
            onClick={() =>
              showToast({
                text: t('frame.messages.skipped'),
                section: 'workouts',
                action: { label: t('frame.messages.undo'), onSelect: none },
              })
            }
          >
            {t('frame.messages.withAction')}
          </Button>
        </div>
        <Banner
          action={{ label: t('frame.messages.reload'), onSelect: none }}
          onClose={none}
        >
          {t('frame.messages.version')}
        </Banner>
        <Toaster />
      </Block>
      <Block title={t('frame.loading.title')} note={t('frame.loading.note')}>
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <Skeleton shape="cards" />
          <Skeleton shape="rows" count={3} />
          <Skeleton shape="month" />
          <Skeleton shape="chart" />
        </div>
      </Block>
      <Block title={t('frame.summary.title')} note={t('frame.summary.note')}>
        <div className="grid gap-3 lg:grid-cols-2">
          <Specimen>
            <Summary
              art={<UnavailableArt />}
              title={t('frame.summary.failed')}
              text={t('frame.summary.failedText')}
            >
              <Button>{t('frame.summary.retry')}</Button>
            </Summary>
          </Specimen>
          <Specimen data-section="workouts">
            <Summary
              art={<OfflineArt />}
              title={t('frame.bar.offline')}
              text={t('frame.summary.offlineText')}
            >
              <Button>{t('frame.summary.retry')}</Button>
            </Summary>
          </Specimen>
        </div>
      </Block>
    </Page>
  )
}
