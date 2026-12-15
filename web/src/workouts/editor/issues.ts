import { createContext, useContext } from 'react'
import type { Issue, Problem } from './draft'

/** The problems to show next to the fields (empty until the member tries to go on). */
export const IssuesContext = createContext<Issue[]>([])

/** The problem of exactly this field, if any. */
export function useIssue(path: string): Problem | undefined {
  return useContext(IssuesContext).find((issue) => issue.path === path)?.problem
}

/** True when anything inside this place has a problem. */
export function useHasIssues(prefix: string): boolean {
  return useContext(IssuesContext).some(
    (issue) => issue.path === prefix || issue.path.startsWith(`${prefix}.`),
  )
}
