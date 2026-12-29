// The same limits the API checks; the website checks them first to answer at once.

/** Longest display name (DISPLAY_NAME_MAX_LENGTH in the backend). */
export const DISPLAY_NAME_MAX_LENGTH = 100

/** Largest avatar upload (MAX_UPLOAD_BYTES in the backend). */
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024

/** Longest feedback message (TEXT_MAX_LENGTH in the backend's feedback router). */
export const FEEDBACK_MAX_LENGTH = 4000

/** Most photos of one feedback message (MAX_PHOTOS in the backend). */
export const FEEDBACK_MAX_PHOTOS = 3

/** Nickname rules (stored in lower case; USERNAME_* in the backend). */
export const USERNAME_MAX_LENGTH = 30
export const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/

/** The nickname as the API stores it: without spaces, in lower case. */
export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase()
}
