import { Component, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { dropSavedQueries } from '@/api/persist'
import { Entry } from '@/auth/Entry'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { reloadPage } from '@/lib/reload'
import { useOnline } from '@/pwa/online'
import { useUpdateOffer } from '@/pwa/updateOffer'
import { navItems } from './navigation'
import { Page } from './Page'

/**
 * Something threw while it was drawn. The button loads the page again with fresh data
 * from the server, because the data saved on the device may be the cause; offline that
 * data is all there is, so it stays. Workout changes not sent yet are never touched. A
 * new version that waits starts at the same time: it may hold the fix.
 */
export function Broken({ title }: { title?: string }) {
  const { t } = useTranslation()
  const online = useOnline()
  const update = useUpdateOffer()
  const reload = async () => {
    if (online) await dropSavedQueries()
    if (update) update()
    else reloadPage()
  }
  return (
    <Summary
      alert
      art={<UnavailableArt />}
      title={title ?? t('broken.title')}
      text={online ? t('broken.text') : t('broken.offline')}
    >
      <Button onClick={() => void reload()}>{t('broken.reload')}</Button>
    </Summary>
  )
}

/** Instead of a shared screen of the portal (Today, Sections, Profile). Its bar and the
 * menu stay, so there is always a way on. */
export function PageBroken() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const here = navItems([]).find(
    ({ path }) =>
      pathname === path || (path !== '/' && pathname.startsWith(`${path}/`)),
  )
  return (
    <Page title={here ? t(here.labelKey) : 'LifeBase'} profile offline="">
      <Broken />
    </Page>
  )
}

/** Instead of the whole website: the frame around the pages threw, or a page outside the
 * portal. It needs neither the member nor the router. */
export function SiteBroken() {
  const { t } = useTranslation()
  return (
    <Entry className="justify-center">
      <Broken title={t('broken.site')} />
    </Entry>
  )
}

/** Around everything: catches what the router cannot, for example its own failure. */
export class SiteBoundary extends Component<
  { children: ReactNode },
  { broken: boolean }
> {
  override state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  override render() {
    return this.state.broken ? <SiteBroken /> : this.props.children
  }
}
