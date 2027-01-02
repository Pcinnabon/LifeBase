import { useTranslation } from 'react-i18next'
import { AssistantPermission, type Section } from '@/api/generated'
import { SECTIONS } from '@/sections'

/** What an assistant can be let into: a section, or the plan of the day, which is not one. */
export type Area = Section | 'plan'

/** Three permissions for every area, by these words. Reading comes with any of the others. */
export const KINDS = ['read', 'write', 'delete'] as const
export type Kind = (typeof KINDS)[number]

const ALL = Object.values(AssistantPermission)
const AREAS: readonly Area[] = ['plan', ...SECTIONS.map(({ id }) => id)]

/** About the body: open only when the member says so themselves. */
const CLOSED_AT_FIRST: readonly Area[] = ['health']

const permission = (area: Area, kind: Kind) =>
  `${area}:${kind}` as AssistantPermission

/** The areas a member chooses from: of what is asked for, the sections they use. What is open
 * already stays in the list, so that it can be closed. */
export function areasOf(
  offered: readonly AssistantPermission[],
  enabled: readonly Section[],
  open: readonly AssistantPermission[] = [],
): Area[] {
  const asked = AREAS.filter((area) => isOpen(offered, area))
  const used = asked.filter(
    (area) => area === 'plan' || enabled.includes(area) || isOpen(open, area),
  )
  return used.length > 0 ? used : asked
}

export const isOpen = (value: readonly AssistantPermission[], area: Area) =>
  value.includes(permission(area, 'read'))

export const isAllowed = (
  value: readonly AssistantPermission[],
  area: Area,
  kind: Kind,
) => value.includes(permission(area, kind))

/** What stands in the switches before the member touches them. */
export function suggested(
  offered: readonly AssistantPermission[],
  areas: readonly Area[],
): AssistantPermission[] {
  return ALL.filter(
    (one) =>
      offered.includes(one) &&
      areas.some(
        (area) => one.startsWith(`${area}:`) && !CLOSED_AT_FIRST.includes(area),
      ),
  )
}

/** An area opens with everything that is offered in it, and closes as a whole. */
export function withArea(
  value: readonly AssistantPermission[],
  offered: readonly AssistantPermission[],
  area: Area,
  on: boolean,
): AssistantPermission[] {
  const isOfArea = (one: AssistantPermission) => one.startsWith(`${area}:`)
  return ALL.filter((one) =>
    isOfArea(one) ? on && offered.includes(one) : value.includes(one),
  )
}

export function withKind(
  value: readonly AssistantPermission[],
  area: Area,
  kind: Kind,
  on: boolean,
): AssistantPermission[] {
  const changed = permission(area, kind)
  return ALL.filter((one) => (one === changed ? on : value.includes(one)))
}

/** The name of an area. */
export function useAreaTitle() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('assistants')
  return (area: Area) =>
    area === 'plan' ? s('may.plan') : t(`sections.${area}.title`)
}

/** What is open in one line: "Expenses, Workouts (see)". */
export function usePermissionsLine() {
  const { t } = useTranslation('assistants')
  const title = useAreaTitle()
  return (permissions: readonly AssistantPermission[]) =>
    AREAS.filter((area) => isOpen(permissions, area))
      .map((area) => {
        const kinds = KINDS.filter((kind) => isAllowed(permissions, area, kind))
        if (kinds.length === KINDS.length) return title(area)
        const words = kinds.map((kind) => t(`may.${kind}Short`)).join(', ')
        return `${title(area)} (${words})`
      })
      .join(', ')
}
