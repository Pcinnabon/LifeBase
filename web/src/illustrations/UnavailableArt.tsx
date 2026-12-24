import { Scene } from './Scene'

/** A signpost and a magnifying glass with an exclamation mark: this did not load. */
export function UnavailableArt() {
  return (
    <Scene name="unavailable">
      <path d="M42 144h152M70 144l6-88 17 2-5 86" fill="var(--scene-paper)" />
      <path fill="var(--scene-fill)" d="m48 38 98 7 23 21-26 17-98-7z" />
      <path d="m64 58 57 4m-10-11 11 11-13 10" />
      <circle cx="154" cy="105" r="33" fill="var(--scene-paper)" />
      <path d="m178 129 23 22" strokeWidth="6" />
      <path data-part="mark" d="M154 88v20m0 11v1" strokeWidth="4" />
      <path
        d="M54 143q-12-30-27-21 1 15 27 21zm1-1q12-16 4-28-13 10-4 28z"
        fill="var(--scene-fill)"
      />
    </Scene>
  )
}
