import { health, watchlist, workouts } from '@/sections'
import { lazy } from 'react'
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  ScrollRestoration,
  type RouteObject,
} from 'react-router'
import { SessionGate } from '@/auth/SessionGate'
import { WelcomePage } from '@/auth/WelcomePage'
import { AppLayout } from '@/layout/AppLayout'
import { PageBroken, SiteBroken } from '@/layout/Broken'
import { SectionFailed, SectionFrame } from '@/layout/SectionFrame'
import { loadPages } from '@/lib/loadPages'
import { SectionsPage } from '@/pages/SectionsPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { OnboardingRoute } from '@/pages/OnboardingPage'
import { PrivacyPage, TermsPage } from '@/pages/LegalPage'
import { ProfilePage } from '@/pages/ProfilePage'
import { InvitePage } from '@/watchlist/InvitePage'

/** A page of Watchlists: they are one file of the build, loaded when the section opens. */
function watchlistPage(name: keyof typeof import('@/watchlist/pages')) {
  const Page = lazy(async () => {
    const pages = await loadPages(import('@/watchlist/pages'))
    return { default: pages[name] }
  })
  return <Page />
}

/** A page of Workouts, loaded the same way. */
function workoutsPage(name: keyof typeof import('@/workouts/pages')) {
  const Page = lazy(async () => {
    const pages = await loadPages(import('@/workouts/pages'))
    return { default: pages[name] }
  })
  return <Page />
}

/** A page of Health, loaded the same way. */
function healthPage(name: keyof typeof import('@/health/pages')) {
  const Page = lazy(async () => {
    const pages = await loadPages(import('@/health/pages'))
    return { default: pages[name] }
  })
  return <Page />
}

/** A page of the plan beside Today, loaded the same way. */
function planPage(name: keyof typeof import('@/planner/pages')) {
  const Page = lazy(async () => {
    const pages = await loadPages(import('@/planner/pages'))
    return { default: pages[name] }
  })
  return <Page />
}

const PLAN = { id: 'brand', title: 'nav.today' } as const

const pages: RouteObject[] = [
  // Open to everyone.
  { path: 'welcome', element: <WelcomePage /> },
  { path: 'privacy', element: <PrivacyPage /> },
  { path: 'terms', element: <TermsPage /> },
  { path: 'onboarding', element: <OnboardingRoute /> },
  // An invite link: visitors sign in from here, so it is outside the gate.
  { path: 'invite/:token', element: <InvitePage /> },
  // The portal itself: signed-in users who finished onboarding.
  {
    element: <SessionGate />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            errorElement: <PageBroken />,
            children: [
              { index: true, element: <HomePage /> },
              { path: 'sections', element: <SectionsPage /> },
              { path: 'profile/*', element: <ProfilePage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
          {
            path: 'plan',
            element: (
              <SectionFrame
                section={PLAN}
                shape="cards"
                className="max-w-260 md:px-8"
              />
            ),
            errorElement: <SectionFailed section={PLAN} />,
            children: [
              { index: true, element: <Navigate to="/" replace /> },
              { path: 'calendar', element: planPage('CalendarPage') },
              { path: 'someday', element: planPage('SomedayPage') },
              { path: 'add', element: planPage('AddPage') },
              { path: 'items/:itemId', element: planPage('EditPage') },
              { path: 'settings', element: planPage('SettingsPage') },
            ],
          },
          {
            path: watchlist.path,
            element: (
              <SectionFrame
                section={watchlist}
                shape="lists"
                className="max-w-310 md:px-8"
              />
            ),
            errorElement: <SectionFailed section={watchlist} />,
            children: [
              { index: true, element: watchlistPage('WatchlistsPage') },
              {
                path: ':watchlistId',
                element: watchlistPage('WatchlistPage'),
                // The card of a title is a part of the page of its watchlist.
                children: [{ path: 'titles/:titleId', element: null }],
              },
              {
                path: ':watchlistId/titles/:titleId/edit',
                element: watchlistPage('EditTitlePage'),
              },
              {
                path: ':watchlistId/add',
                element: watchlistPage('AddTitlePage'),
              },
              {
                path: ':watchlistId/settings',
                element: watchlistPage('SettingsPage'),
              },
              {
                path: ':watchlistId/invite',
                element: watchlistPage('InvitationsPage'),
              },
              {
                path: ':watchlistId/labels',
                element: watchlistPage('LabelsPage'),
              },
            ],
          },
          {
            path: workouts.path,
            element: <SectionFrame section={workouts} shape="cards" />,
            errorElement: <SectionFailed section={workouts} />,
            children: [
              { index: true, element: workoutsPage('TodayPage') },
              { path: 'setup', element: workoutsPage('SetupPage') },
              { path: 'programs', element: workoutsPage('ProgramsPage') },
              { path: 'calendar', element: workoutsPage('CalendarPage') },
              { path: 'stats', element: workoutsPage('StatsPage') },
              // The weight was a page of Workouts: links and bookmarks still open it.
              {
                path: 'weight',
                element: <Navigate to={health.path} replace />,
              },
              { path: 'order', element: workoutsPage('WorkoutOrderPage') },
              {
                path: 'sessions/:sessionId',
                element: workoutsPage('SessionPage'),
              },
              {
                path: 'programs/:programId',
                element: workoutsPage('ProgramPage'),
              },
              {
                path: 'programs/:programId/edit',
                element: workoutsPage('EditorPage'),
              },
              {
                path: 'programs/:programId/assistant',
                element: workoutsPage('UpdateByAssistantPage'),
              },
              {
                path: 'new/assistant',
                element: workoutsPage('NewByAssistantPage'),
              },
              { path: 'new/samples', element: workoutsPage('SamplesPage') },
              { path: 'new/preview', element: workoutsPage('PreviewPage') },
              { path: 'new/edit', element: workoutsPage('NewEditorPage') },
            ],
          },
          {
            path: health.path,
            element: (
              <SectionFrame
                section={health}
                shape="chart"
                className="max-w-260 md:px-8"
              />
            ),
            errorElement: <SectionFailed section={health} />,
            children: [
              { index: true, element: healthPage('HealthPage') },
              { path: 'before', element: healthPage('BeforePage') },
            ],
          },
        ],
      },
    ],
  },
]

/** A page starts at its top, and Back returns to the place the member left. */
export const routes: RouteObject[] = [
  {
    element: (
      <>
        <ScrollRestoration />
        <Outlet />
      </>
    ),
    errorElement: <SiteBroken />,
    children: pages,
  },
]

export function createRouter() {
  return createBrowserRouter(routes)
}
