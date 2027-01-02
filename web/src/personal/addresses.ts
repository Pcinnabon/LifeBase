import { personal } from '@/sections'

/** The addresses of the section's pages. */
export const HOME = personal.path
export const TODAY = `${HOME}/today`
export const PLANS = `${HOME}/plans`
export const GIVEN = `${HOME}/given`
export const UNLABELLED = `${HOME}/unlabelled`
export const SEARCH = `${HOME}/search`
export const DONE = `${HOME}/done`
export const NEW = `${HOME}/new`
export const SETTINGS = `${HOME}/settings`
export const ASSISTANT = `${HOME}/assistant`

export const labelAddress = (id: string) => `${HOME}/labels/${id}`
export const errandAddress = (id: string) => `${HOME}/errands/${id}`
export const editAddress = (id: string) => `${errandAddress(id)}/edit`
/** A new errand that knows its day, its time or its label already. */
export const newAddress = (given: {
  date?: string
  time?: string
  label?: string
}) => `${NEW}?${new URLSearchParams(given)}`
/** What is done: all of it, of one label, or without any ("none"). */
export const doneAddress = (label: string) => `${DONE}?label=${label}`
