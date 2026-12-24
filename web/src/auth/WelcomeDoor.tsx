/** The lights in the doorway: a path and its place in the uneven order they come up in. */
const WELCOME = [
  [
    'M130 59.7q-.945 5.355-6.3 6.3q5.355.945 6.3 6.3q.945-5.355 6.3-6.3q-5.355-.945-6.3-6.3z',
    0.55,
  ],
  [
    'M106 81.8q-.63 3.57-4.2 4.2q3.57.63 4.2 4.2q.63-3.57 4.2-4.2q-3.57-.63-4.2-4.2z',
    0.85,
  ],
  [
    'M134 100.15q-.578 3.273-3.85 3.85q3.273.578 3.85 3.85q.578-3.273 3.85-3.85q-3.273-.578-3.85-3.85z',
    0.2,
  ],
  [
    'M110 118.4q-.84 4.76-5.6 5.6q4.76.84 5.6 5.6q.84-4.76 5.6-5.6q-4.76-.84-5.6-5.6z',
    1,
  ],
  ['M114.4 62a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z', 0.45],
  ['M126.4 132a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z', 1.2],
] as const

const READY = [
  [
    'M126 54.7q.945 5.355 6.3 6.3q-5.355.945-6.3 6.3q-.945-5.355-6.3-6.3q5.355-.945 6.3-6.3z',
    0.2,
  ],
  [
    'M106 69.8q.63 3.57 4.2 4.2q-3.57.63-4.2 4.2q-.63-3.57-4.2-4.2q3.57-.63 4.2-4.2z',
    1,
  ],
  [
    'M133 117.4q.84 4.76 5.6 5.6q-4.76.84-5.6 5.6q-.84-4.76-5.6-5.6q4.76-.84 5.6-5.6z',
    0.45,
  ],
  [
    'M105 115.1q.585 3.315 3.9 3.9q-3.315.585-3.9 3.9q-.585-3.315-3.9-3.9q3.315-.585 3.9-3.9z',
    1.2,
  ],
  ['M137.4 76a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z', 0.55],
  ['M117.4 136a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z', 0.85],
] as const

/** An open door with lights inside: sign-in, and, with a tick, the end of the first run.
 * Colours and motion are in web/src/styles/art.css. */
export function Door({ ready = false }: { ready?: boolean }) {
  return (
    <svg
      data-scene="door"
      viewBox="0 0 240 180"
      aria-hidden="true"
      className="h-auto w-full"
      fill="none"
      stroke="var(--scene-line)"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g transform="translate(240 0) scale(-1 1)">
        <path d="M90 152V46q0-4 4-4h52q4 0 4 4v106M150 42l25-8q4-1.2 4 3v124q0 4-4 3l-25-10M168.6 100a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0zM30 152h60M190 152h20M44 130h26l-3 19q-.5 3-3.5 3h-13q-3 0-3.5-3z" />
        <path
          data-part="leaves"
          d="M57 130c-1-12 3-20 11-25M57 130c-4-8-10-12-18-11"
          stroke="var(--art-leaf)"
        />
      </g>
      <g stroke="var(--art-star)">
        {(ready ? READY : WELCOME).map(([d, i]) => (
          <path key={d} data-part="light" style={{ '--i': i }} d={d} />
        ))}
        {ready ? (
          <path
            data-part="tick"
            d="m109 98 8 9 15-18"
            strokeWidth="2.4"
            pathLength={1}
          />
        ) : null}
      </g>
    </svg>
  )
}
