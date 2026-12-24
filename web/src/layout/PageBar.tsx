import { ArrowLeft, X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { Section } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { syncStatusBar } from './statusBar'

/** Whose colour a page takes. Health is not a section of its own yet, only a task. */
export type PageTone = Section | 'health'

export interface PageBarProps {
  title: string
  /** A second, smaller line under the title. */
  sub?: ReactNode
  /** The section whose colour the bar takes; without one the bar is white. */
  section?: PageTone
  /** Keeps the bar white inside a section (the main task of Today has scrolled away). */
  plain?: boolean
  /** One level up. */
  back?: string
  /** Leaves the section. */
  close?: string
  /** False when the page has a heading of its own. */
  heading?: boolean
  /** Actions at the right end: a save check, an icon, the member's picture. */
  tools?: ReactNode
  /** Tabs of the section (BarTabs). */
  tabs?: ReactNode
  /** What has to stay in sight: the offline strip, the progress of a workout. */
  strip?: ReactNode
}

/** The one top bar of every page. Its look is in web/src/styles/frame.css. */
export function PageBar({
  title,
  sub,
  section,
  plain = !section,
  back,
  close,
  heading = true,
  tools,
  tabs,
  strip,
}: PageBarProps) {
  const { t } = useTranslation()
  useEffect(syncStatusBar, [section, plain])
  const Title = heading ? 'h1' : 'div'
  return (
    <header
      className="page-bar"
      data-section={section}
      data-plain={plain ? '' : undefined}
    >
      <div className="page-bar-row" data-nested={back ? '' : undefined}>
        {back ? (
          <Button asChild variant="ghost" size="icon">
            <Link to={back} aria-label={t('common.back')}>
              <ArrowLeft />
            </Link>
          </Button>
        ) : null}
        <div className="min-w-0 flex-1">
          <Title className="page-bar-title">{title}</Title>
          {sub ? <p className="page-bar-sub">{sub}</p> : null}
        </div>
        {tools}
        {close ? (
          <Button asChild variant="ghost" size="icon">
            <Link to={close} aria-label={t('nav.close')}>
              <X />
            </Link>
          </Button>
        ) : null}
      </div>
      {tabs}
      {strip}
    </header>
  )
}
