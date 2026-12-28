import { Scene } from './Scene'

/** Two people side by side and a tick between them: friends. */
export function FriendsArt() {
  return (
    <Scene name="friends">
      <path d="M46 144q0-46 40-46t40 46Z" fill="var(--scene-paper)" />
      <circle cx="86" cy="66" r="24" fill="var(--scene-paper)" />
      <path d="M114 144q0-46 40-46t40 46Z" fill="var(--scene-fill)" />
      <circle cx="154" cy="66" r="24" fill="var(--scene-fill)" />
      <path
        data-part="tick"
        pathLength="1"
        d="m107 34 10 10 18-20"
        strokeWidth="5"
      />
    </Scene>
  )
}
