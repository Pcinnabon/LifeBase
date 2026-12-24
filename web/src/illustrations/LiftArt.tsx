import { Scene } from './Scene'

/** A dumbbell: the first activity, and a workout that did not count. */
export function LiftArt() {
  return (
    <Scene name="lift">
      <g data-part="bar">
        <g transform="rotate(-24 120 90)" fill="var(--scene-paper)">
          <rect x="28" y="81" width="184" height="18" rx="8" />
          <g fill="var(--scene-fill)">
            <rect x="45" y="54" width="21" height="72" rx="6" />
            <rect x="66" y="39" width="24" height="102" rx="8" />
            <rect x="150" y="39" width="24" height="102" rx="8" />
            <rect x="174" y="54" width="21" height="72" rx="6" />
          </g>
        </g>
      </g>
      <path d="M35 154h158m-91-104 6-20m-17 26-8-14" strokeWidth="3" />
    </Scene>
  )
}
