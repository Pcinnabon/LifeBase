import { useState } from 'react'

/** What an errand has besides its name, in the order it is shown. */
export const ROWS = ['labels', 'when', 'repeat', 'whose', 'importance'] as const
export type RowName = (typeof ROWS)[number]

/** The sheet over an errand that is open. The page keeps it: a new label is made on
 * another screen, and the sheet is there again after it. */
export const useSheet = () => useState<Exclude<RowName, 'repeat'> | null>(null)
