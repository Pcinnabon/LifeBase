import { Scene } from './Scene'

/** A film strip with a play button: the first watchlist. */
export function MovieNightArt() {
  return (
    <Scene name="movie-night">
      <rect
        x="46"
        y="43"
        width="148"
        height="94"
        rx="12"
        fill="var(--scene-paper)"
      />
      <path d="M46 65h148M46 116h148M64 43v22m25-22v22m25-22v22m25-22v22m25-22v22M64 116v21m25-21v21m25-21v21m25-21v21m25-21v21" />
      <g data-part="play">
        <circle cx="120" cy="90" r="34" fill="var(--scene-fill)" />
        <path d="M112 75v30l23-15z" fill="var(--scene-paper)" />
      </g>
    </Scene>
  )
}
