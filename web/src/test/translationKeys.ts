/** Helpers of the translation tests: every language has the same keys. */

export type Tree = { [key: string]: string | readonly string[] | Tree }

/** "a.b_one" -> "a.b": plural forms and genders differ between languages (Russian has more). */
const FORM_SUFFIX = /_(zero|one|two|few|many|other|feminine|neuter)$/

function isList(value: readonly string[] | Tree): value is readonly string[] {
  return Array.isArray(value)
}

/** Every text of a translation file by its key; a list counts as one text per item. */
export function leaves(tree: Tree, prefix = ''): Map<string, string> {
  const result = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') {
      result.set(path, value)
    } else if (isList(value)) {
      value.forEach((text, i) => result.set(`${path}.${i}`, text))
    } else {
      for (const [leaf, text] of leaves(value, path)) {
        result.set(leaf, text)
      }
    }
  }
  return result
}

/** The keys without the suffixes of their forms, sorted. */
export function baseKeys(keys: Map<string, string>): string[] {
  return [
    ...new Set([...keys.keys()].map((k) => k.replace(FORM_SUFFIX, ''))),
  ].sort()
}
