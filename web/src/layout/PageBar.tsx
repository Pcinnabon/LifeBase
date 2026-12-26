import { ArrowLeft, X } from 'lucide-react'
import { useEffect, type ReactNode, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { Section } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { useGoBack } from './goBack'
import { syncStatusBar } from './statusBar'
import { useFold } from './useFold'

/** Whose colour a page takes. */
export type PageTone = Section

export interface PageBarProps {
  title: string
  /** A second, smaller line under the title. */
  sub?: ReactNode
  /** The section whose colour the bar takes; without one the bar is white. */
  section?: PageTone
  /** Keeps the bar white inside a section (the main task of Today has scrolled away). */
  plain?: boolean
  /** One level up; a page opened from there goes back in the history (goBack.ts). */
  back?: string
  /** Leaves the section. */
  close?: string
  /** What the cross says to a screen reader when it does not close the section. */
  closeLabel?: string
  /** False when the page has a heading of its own. */
  heading?: boolean
  /** On a phone the title stands large on its own line and folds into the row while the
   * page scrolls. */
  large?: boolean
  /** The parts of a section (BarParts): they stand in the place of the title, which only
   * a screen reader hears then. */
  parts?: ReactNode
  /** A field that takes the place of the title on a phone (BarSearch with `cover`). */
  search?: ReactNode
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
  closeLabel,
  heading = true,
  large = false,
  parts,
  search,
  tools,
  tabs,
  strip,
}: PageBarProps) {
  const { t } = useTranslation()
  useEffect(syncStatusBar, [section, plain])
  const goBack = useGoBack()
  const { bar, big } = useFold(large ? title : undefined)
  const Title = heading ? 'h1' : 'div'
  // Leaving to the page this one was opened from does not make the history longer.
  const leave = (event: MouseEvent, to: string) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return
    if (goBack(to)) event.preventDefault()
  }
  return (
    <header
      ref={bar}
      className="page-bar"
      data-section={section}
      data-plain={plain ? '' : undefined}
      data-large={large ? '' : undefined}
    >
      <div className="page-bar-row" data-nested={back ? '' : undefined}>
        {back ? (
          <Button asChild variant="ghost" size="icon">
            <Link
              to={back}
              aria-label={t('common.back')}
              onClick={(event) => leave(event, back)}
            >
              <ArrowLeft />
            </Link>
          </Button>
        ) : null}
        <div className="page-bar-name">
          <Title className="page-bar-title">{title}</Title>
          {sub ? <p className="page-bar-sub">{sub}</p> : null}
        </div>
        {parts}
        {search}
        {tools}
        {close ? (
          <Button asChild variant="ghost" size="icon">
            <Link
              to={close}
              aria-label={closeLabel ?? t('nav.close')}
              onClick={(event) => leave(event, close)}
            >
              <X />
            </Link>
          </Button>
        ) : null}
      </div>
      {large ? (
        // The row above has the same name for a screen reader.
        <div ref={big} aria-hidden="true" className="page-bar-big">
          <b>{title}</b>
          {sub ? <span>{sub}</span> : null}
        </div>
      ) : null}
      {tabs}
      {strip}
    </header>
  )
}
