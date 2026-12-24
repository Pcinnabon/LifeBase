import { Scene } from './Scene'

/** Two cards drop into an open tray: choose what to use. */
export function ChooseArt() {
  return (
    <Scene name="choose">
      <path fill="var(--scene-paper)" d="M43 108 60 80h120l17 28" />
      <g transform="rotate(-12 92 70)">
        <g data-part="card">
          <rect
            x="62"
            y="35"
            width="62"
            height="73"
            rx="7"
            fill="var(--scene-paper)"
          />
          <path d="M76 51h32M76 61h18" />
          <path fill="var(--scene-fill)" d="m86 72 17 9-17 9z" />
        </g>
      </g>
      <g transform="rotate(12 151 75)">
        <g data-part="card">
          <rect
            x="119"
            y="43"
            width="58"
            height="62"
            rx="6"
            fill="var(--scene-fill)"
          />
          <path d="M148 55v26m-13-13h26" />
        </g>
      </g>
      <path
        fill="var(--scene-fill)"
        d="M43 106h47l11 13h38l11-13h47v32q0 6-6 6H49q-6 0-6-6z"
      />
    </Scene>
  )
}
