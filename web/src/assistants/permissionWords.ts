import { useTranslation } from 'react-i18next'
import { AssistantPermission } from '@/api/generated'

/** What an assistant may do in Expenses. Reading comes with any of the others. */
export const PERMISSIONS = [
  AssistantPermission['expenses:read'],
  AssistantPermission['expenses:write'],
  AssistantPermission['expenses:delete'],
] as const

export const WORDS = {
  'expenses:read': 'read',
  'expenses:write': 'write',
  'expenses:delete': 'delete',
} as const satisfies Record<AssistantPermission, string>

/** What to send: reading always, each once, in one order. */
export const chosen = (allowed: readonly AssistantPermission[]) =>
  PERMISSIONS.filter((one) => one === 'expenses:read' || allowed.includes(one))

/** The permissions in one line: "See, add, delete". */
export function usePermissionsLine() {
  const { t } = useTranslation('assistants')
  return (permissions: readonly AssistantPermission[]) => {
    const line = PERMISSIONS.filter((one) => permissions.includes(one))
      .map((one) => t(`may.${WORDS[one]}Short`))
      .join(', ')
    return line.charAt(0).toUpperCase() + line.slice(1)
  }
}
