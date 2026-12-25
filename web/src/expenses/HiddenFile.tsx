import type { RefObject } from 'react'

/** What a bank's statement and an assistant's answer come as. */
export const PDF = '.pdf,application/pdf'
export const ANSWER = '.json,.txt,.md,application/json,text/plain,text/markdown'

/** The browser's own way to choose files, behind a button of the page. */
export function HiddenFile({
  input,
  label,
  accept,
  multiple = false,
  onFiles,
}: {
  input: RefObject<HTMLInputElement | null>
  label: string
  accept: string
  multiple?: boolean
  onFiles: (files: File[]) => void
}) {
  return (
    <input
      ref={input}
      type="file"
      hidden
      multiple={multiple}
      aria-label={label}
      accept={accept}
      onChange={({ target }) => {
        const chosen = [...(target.files ?? [])]
        // The same file can be chosen again after it was corrected.
        target.value = ''
        if (chosen.length > 0) onFiles(chosen)
      }}
    />
  )
}
