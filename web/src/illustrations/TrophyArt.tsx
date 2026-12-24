/** The leaves of the wreath: where each stands, its turn and size. */
const LEAVES: readonly [x: number, y: number, turn: number, size: number][] = [
  [70, 118, -120, 1.3],
  [170, 118, -60, 1.3],
  [64, 102, -105, 1.3],
  [176, 102, -75, 1.3],
  [62, 86, -95, 1.3],
  [178, 86, -85, 1.3],
  [63, 70, -85, 1.3],
  [177, 70, -95, 1.3],
  [72, 116, -30, 1.1],
  [168, 116, 210, 1.1],
  [66, 98, -15, 1.1],
  [174, 98, 195, 1.1],
  [64, 82, 0, 1.1],
  [176, 82, 180, 1.1],
]
const WIDTH = 1.8

/** A cup in a wreath: the workout counted. The wreath unfolds from the bottom up. */
export function TrophyArt() {
  return (
    <svg
      data-scene="trophy"
      aria-hidden="true"
      viewBox="0 0 240 180"
      className="h-auto w-full"
      fill="none"
      strokeWidth={WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        stroke="var(--scene-line)"
        d="M86 40h68c0 32-14 52-34 56-20-4-34-24-34-56zM91 47h58M116 96v10M124 96v10M113 106h14a3 3 0 0 1 0 6h-14a3 3 0 0 1 0-6zM115 112q0 8-7 12h24q-7-4-7-12M103 124h34a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3h-34a3 3 0 0 1-3-3v-2a3 3 0 0 1 3-3zM92 150v-14q0-4 4-4h48q4 0 4 4v14M40 150h160M111 62l6 6 12-12"
      />
      <g stroke="var(--scene-fill)">
        <path d="M84 128C64 116 58 88 66 58M156 128C176 116 182 88 174 58" />
        {LEAVES.map(([x, y, turn, size], index) => (
          <g
            key={index}
            transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}
          >
            <path
              data-part="leaf"
              strokeWidth={WIDTH / size}
              d="M0 0q5-5.5 11 0q-6 5.5-11 0z"
            />
          </g>
        ))}
      </g>
    </svg>
  )
}
