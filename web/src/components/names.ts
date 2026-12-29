/** Letters as people type them: any case, the Russian yo without its dots. */
export const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/\u0451/g, '\u0435')
    .replace(/\s+/g, ' ')
    .trim()

/** The known name a member has typed, whatever its case. */
export function sameName<One extends { name: string }>(
  options: readonly One[],
  text: string,
): One | undefined {
  const typed = plain(text)
  return typed ? options.find(({ name }) => plain(name) === typed) : undefined
}
