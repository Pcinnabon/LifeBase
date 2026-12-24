import { Scene } from './Scene'

/** Scales and a tick: the first weight. */
export function BalanceArt() {
  return (
    <Scene name="balance">
      <rect
        x="50"
        y="30"
        width="140"
        height="120"
        rx="28"
        fill="var(--scene-paper)"
      />
      <path
        d="M79 56Q120 32 161 56L149 82Q120 68 91 82Z"
        fill="var(--scene-fill)"
      />
      <path d="M120 76l14-22M88 103v25m64-25v25" strokeWidth="5" />
      <circle cx="182" cy="129" r="23" fill="var(--scene-paper)" />
      <path
        data-part="tick"
        pathLength="1"
        d="m171 128 8 8 14-16"
        strokeWidth="4"
      />
    </Scene>
  )
}
