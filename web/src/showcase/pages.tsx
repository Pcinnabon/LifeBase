import { SetupPage } from './pages/SetupPage'
import { ArrivalPage } from './pages/ArrivalPage'
import { JourneyPage, ProfileJourney } from './pages/JourneyPage'
import type * as React from 'react'
import { PAGE_GROUPS, type PageKey } from './pageList'
import { ButtonsPage } from './pages/ButtonsPage'
import { CardsPage } from './pages/CardsPage'
import { ChipsPage } from './pages/ChipsPage'
import { ColorsPage } from './pages/ColorsPage'
import { FieldsPage } from './pages/FieldsPage'
import { FramePage } from './pages/FramePage'
import { IconsPage } from './pages/IconsPage'
import { IllustrationsPage } from './pages/IllustrationsPage'
import { MotionPage } from './pages/MotionPage'
import { OverlaysPage } from './pages/OverlaysPage'
import { OverviewPage } from './pages/OverviewPage'
import { SectionsPage } from './pages/SectionsPage'
import { SelectionPage } from './pages/SelectionPage'
import { ShapePage } from './pages/ShapePage'
import { TypographyPage } from './pages/TypographyPage'

/** Every page of pageList.ts with its component. */
const COMPONENTS: Record<PageKey, React.ComponentType> = {
  journey: JourneyPage,
  today: () => <JourneyPage today />,
  member: ProfileJourney,
  arrival: ArrivalPage,
  setup: SetupPage,
  overview: OverviewPage,
  colors: ColorsPage,
  typography: TypographyPage,
  shape: ShapePage,
  motion: MotionPage,
  icons: IconsPage,
  illustrations: IllustrationsPage,
  buttons: ButtonsPage,
  fields: FieldsPage,
  chips: ChipsPage,
  selection: SelectionPage,
  overlays: OverlaysPage,
  cards: CardsPage,
  frame: FramePage,
  sections: SectionsPage,
}

const withComponent = (page: { key: PageKey; path: string }) => ({
  ...page,
  Component: COMPONENTS[page.key],
})

export const SHOWCASE_GROUPS = PAGE_GROUPS.map((group) => ({
  key: group.key,
  pages: group.pages.map(withComponent),
}))

export const PAGES = SHOWCASE_GROUPS.flatMap((group) => group.pages)
