import type { PlanShiftCreate, PlanShiftResponse } from '@/api/generated'
import { json, type FakeRoutes } from './fakeApi'

/** A program's plan shifts in memory: a week is 3 workouts, the latest can be undone. */
export function fakeShifts(initial: PlanShiftResponse[] = []): FakeRoutes {
  let shifts = [...initial]
  return ({ method, path, body }) => {
    const match = /^\/api\/v1\/programs\/([^/]+)\/shifts(?:\/([^/]+))?$/.exec(
      path,
    )
    if (!match) {
      return undefined
    }
    const latest = (items: PlanShiftResponse[]) =>
      items.map((item, index) => ({ ...item, undoable: index === 0 }))
    if (method === 'GET') {
      return json(200, {
        items: shifts,
        total: shifts.length,
        limit: 50,
        offset: 0,
      })
    }
    if (method === 'POST') {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: the page sends a PlanShiftCreate
      const { action } = body as PlanShiftCreate
      const shift: PlanShiftResponse = {
        id: `shift-${shifts.length + 1}`,
        program_id: match[1],
        date: '2026-03-04',
        kind: 'manual',
        workouts: action === 'back' ? -3 : 3,
        break_days: null,
        undoable: true,
        created_at: '2026-03-04T10:00:00Z',
      }
      shifts = latest([shift, ...shifts])
      return json(201, shift)
    }
    if (method === 'DELETE') {
      shifts = latest(shifts.filter((item) => item.id !== match[2]))
      return new Response(null, { status: 204 })
    }
    return undefined
  }
}
