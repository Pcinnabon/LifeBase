import { Scene } from './Scene'

/** A list with the first line ticked: the first errands. */
export function ErrandsArt() {
  return (
    <Scene name="errands">
      <rect
        x="62"
        y="28"
        width="104"
        height="126"
        rx="12"
        fill="var(--scene-paper)"
      />
      <path d="M94 28v-8h40v8" />
      <circle cx="84" cy="62" r="8" fill="var(--scene-fill)" />
      <circle cx="84" cy="92" r="8" />
      <circle cx="84" cy="122" r="8" />
      <path d="M104 62h44m-44 30h34m-34 30h40" strokeWidth="5" />
      <circle cx="170" cy="122" r="28" fill="var(--scene-fill)" />
      <path
        data-part="tick"
        pathLength="1"
        d="m157 122 9 9 17-19"
        strokeWidth="5"
      />
    </Scene>
  )
}
