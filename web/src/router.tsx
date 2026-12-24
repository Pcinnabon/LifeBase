import { watchlist, workouts } from '@/sections'
import { lazy } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { SessionGate } from '@/auth/SessionGate'
import { WelcomePage } from '@/auth/WelcomePage'
import { AppLayout } from '@/layout/AppLayout'
import { SectionLayout } from '@/layout/SectionLayout'
import { SectionsPage } from '@/pages/SectionsPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { OnboardingRoute } from '@/pages/OnboardingPage'
import { PrivacyPage, TermsPage } from '@/pages/LegalPage'
import { ProfilePage } from '@/pages/ProfilePage'
import { InvitePage } from '@/watchlist/InvitePage'
import { SectionFailed, SectionFrame } from '@/watchlist/SectionFrame'
import { AddPracticePage } from '@/workouts/AddPracticePage'
import { AddProgramPage } from '@/workouts/AddProgramPage'
import { ArchivePage } from '@/workouts/ArchivePage'
import { CalendarPage } from '@/workouts/CalendarPage'
import { EditProgramPage } from '@/workouts/EditProgramPage'
import { ProgramPage } from '@/workouts/ProgramPage'
import { WorkoutSessionPage } from '@/workouts/WorkoutSessionPage'
import { WorkoutOrderPage } from '@/workouts/WorkoutOrderPage'
import { WorkoutsPage } from '@/workouts/WorkoutsPage'
import { StatsPage } from '@/workouts/StatsPage'
import { WeightPage } from '@/workouts/WeightPage'
import { WorkoutsSetupRoute } from '@/workouts/WorkoutsSetupPage'

/** A page of Watchlists: they are one file of the build, loaded when the section opens. */
function watchlistPage(name: keyof typeof import('@/watchlist/pages')) {
  const Page = lazy(async () => {
    const pages = await import('@/watchlist/pages')
    return { default: pages[name] }
  })
  return <Page />
}

export const routes: RouteObject[] = [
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
          { index: true, element: <HomePage /> },
          {
            path: watchlist.path,
            element: <SectionFrame />,
            errorElement: <SectionFailed />,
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
            element: <SectionLayout />,
            children: [
              { path: workouts.path, element: <WorkoutsPage /> },
              { path: workouts.setupPath, element: <WorkoutsSetupRoute /> },
              { path: 'workouts/new', element: <AddProgramPage /> },
              { path: 'workouts/practices/new', element: <AddPracticePage /> },
              { path: 'workouts/archive', element: <ArchivePage /> },
              { path: 'workouts/calendar', element: <CalendarPage /> },
              { path: 'workouts/weight', element: <WeightPage /> },
              { path: 'workouts/stats', element: <StatsPage /> },
              {
                path: 'workouts/sessions/:sessionId',
                element: <WorkoutSessionPage />,
              },
              {
                path: 'workouts/programs/:programId',
                element: <ProgramPage />,
              },
              {
                path: 'workouts/programs/:programId/edit',
                element: <EditProgramPage />,
              },
            ],
          },
          { path: 'workouts/order', element: <WorkoutOrderPage /> },
          {
            path: 'sections',
            element: <SectionsPage />,
          },
          { path: 'profile/*', element: <ProfilePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]

export function createRouter() {
  return createBrowserRouter(routes)
}
