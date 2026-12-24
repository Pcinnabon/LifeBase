import type {
  BodyWeightPeriod,
  BodyWeightPut,
  BodyWeightResponse,
  BodyWeightStats,
} from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

/** The member's today in the fake API. */
export const WEIGHT_TODAY = '2026-03-04'

const PERIOD_DAYS: Record<Exclude<BodyWeightPeriod, 'all'>, number> = {
  month: 30,
  quarter: 91,
  year: 365,
}

function daysBefore(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - days)
  return date.toISOString().slice(0, 10)
}

const round = (kg: number) => Math.round(kg * 100) / 100

/** Body weights and the goal in memory, summarised as the API does. */
export function fakeWeights(
  initial: BodyWeightResponse[] = [],
  initialGoal: number | null = null,
): FakeRoutes {
  // Newest first, as the API lists them.
  let weights = [...initial].sort((a, b) => b.date.localeCompare(a.date))
  let goal = initialGoal

  const stats = (period: BodyWeightPeriod): BodyWeightStats => {
    const oldest = weights.at(-1)?.date
    const first =
      period === 'all'
        ? (oldest ?? WEIGHT_TODAY)
        : daysBefore(WEIGHT_TODAY, PERIOD_DAYS[period] - 1)
    const points = weights.filter((item) => item.date >= first).reverse()
    const values = points.map((point) => point.weight_kg)
    const latest = weights[0] ?? null
    return {
      period,
      first,
      last: WEIGHT_TODAY,
      points,
      change_kg: values.length ? round(values.at(-1)! - values[0]) : null,
      min_kg: values.length ? Math.min(...values) : null,
      max_kg: values.length ? Math.max(...values) : null,
      latest,
      previous: weights[1] ?? null,
      goal_kg: goal,
      to_goal_kg:
        goal !== null && latest ? round(goal - latest.weight_kg) : null,
    }
  }

  return ({ method, path, body }) => {
    const url = new URL(path, 'http://site')
    if (url.pathname === '/api/v1/stats/body-weight') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a known period
      const period = (url.searchParams.get('period') ??
        'quarter') as BodyWeightPeriod
      return json(200, stats(period))
    }
    if (url.pathname === '/api/v1/body-weights' && method === 'GET') {
      const limit = Number(url.searchParams.get('limit') ?? 50)
      const offset = Number(url.searchParams.get('offset') ?? 0)
      return json(200, {
        items: weights.slice(offset, offset + limit),
        total: weights.length,
        limit,
        offset,
      })
    }
    const day = /^\/api\/v1\/body-weights\/([\d-]+)$/.exec(url.pathname)?.[1]
    if (day && method === 'PUT') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a BodyWeightPut
      const { weight_kg, moved_from } = body as BodyWeightPut
      const row = { date: day, weight_kg }
      weights = [
        row,
        ...weights.filter(({ date }) => date !== day && date !== moved_from),
      ].sort((a, b) => b.date.localeCompare(a.date))
      return json(200, row)
    }
    if (day && method === 'DELETE') {
      weights = weights.filter((item) => item.date !== day)
      return new Response(null, { status: 204 })
    }
    if (url.pathname === '/api/v1/body-weight-goal') {
      if (method === 'PUT') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a goal
        goal = (body as BodyWeightPut).weight_kg
        return json(200, { weight_kg: goal })
      }
      if (method === 'DELETE') {
        goal = null
        return new Response(null, { status: 204 })
      }
    }
    return undefined
  }
}
