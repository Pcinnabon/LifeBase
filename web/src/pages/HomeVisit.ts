let firstUser: string | undefined
/** Onboarding tasks survive route changes until this app session ends. */
export function markFirstVisit(id: string | undefined) {
  firstUser = id
}
export function isFirstVisit(id: string) {
  return firstUser === id
}
