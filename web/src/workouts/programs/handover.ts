/**
 * A program that is not saved yet travels between the pages (samples, an assistant's
 * answer, the preview, the editor) in the history entry, not in the browser's storage:
 * it goes when the member leaves, as the question before leaving says.
 */
import type { ProgramCheck, ProgramDocument } from '@/api/generated'

export interface Handover {
  /** A checked program, ready to be used. */
  document?: ProgramDocument
  /** What the check found: mistakes, fields left out, an old file. */
  check?: ProgramCheck
  /** The program it replaces, when it is not a new one. */
  programId?: string
}

/** What the page before passed on. */
export function handoverOf(state: unknown): Handover {
  if (typeof state !== 'object' || state === null || !('handover' in state)) {
    return {}
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the pages of this section write it
  return state.handover as Handover
}
