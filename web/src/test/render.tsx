import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '@/router'
import { ThemeProvider } from '@/theme/ThemeProvider'

export function testQueryClient(): QueryClient {
  // No retries, so errors show at once; changes are sent as in the app (queryClient.ts).
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false, networkMode: 'always' },
    },
  })
}

/** Renders a component with a fresh query cache. */
export function renderWithProviders(ui: ReactElement): RenderResult {
  return render(
    <QueryClientProvider client={testQueryClient()}>{ui}</QueryClientProvider>,
  )
}

/** Renders the whole app at an address, as a browser would; queryClient may come
 * with data already in it (for example restored from the device). */
export function renderRoute(
  path: string,
  queryClient: QueryClient = testQueryClient(),
): RenderResult & { router: ReturnType<typeof createMemoryRouter> } {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  )
  return { ...view, router }
}
