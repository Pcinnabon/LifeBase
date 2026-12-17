/** Helpers of the translation tests: every language has the same keys. */

export type Tree = { [key: string]: string | readonly string[] | Tree }

/** "a.b_one" -> "a.b": plural forms differ between languages (Russian has more). */
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/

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

/** The keys without plural suffixes, sorted. */
export function baseKeys(keys: Map<string, string>): string[] {
  return [
    ...new Set([...keys.keys()].map((k) => k.replace(PLURAL_SUFFIX, ''))),
  ].sort()
}
