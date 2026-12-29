import { Scene } from './Scene'

/** A bank statement with a tick: it was read; with `problem`, a mark and rows that fade:
 * something in it was not. */
export function StatementArt({ problem = false }: { problem?: boolean }) {
  return (
    <Scene name={problem ? 'statement-problem' : 'statement'}>
      <path
        d="M66 24h66l26 26v94q0 6-6 6H66q-6 0-6-6V30q0-6 6-6Z"
        fill="var(--scene-paper)"
      />
      <path d="M132 24v20q0 6 6 6h20Z" fill="var(--scene-fill)" />
      <path d="M76 46h34" strokeWidth="5" />
      <path d="M76 70h28m22 0h16M76 90h36m18 0h12" strokeWidth="4" />
      {problem ? (
        <>
          <path
            d="M76 110h40M76 130h28"
            strokeWidth="4"
            strokeDasharray="1 8"
          />
          <circle cx="164" cy="124" r="30" fill="var(--scene-paper)" />
          <path data-part="mark" d="M164 109v18m0 11v1" strokeWidth="5" />
        </>
      ) : (
        <>
          <path d="M76 110h24m-24 20h32" strokeWidth="4" />
          <circle cx="164" cy="124" r="30" fill="var(--scene-fill)" />
          <path
            data-part="tick"
            pathLength="1"
            d="m150 124 10 10 18-20"
            strokeWidth="5"
          />
        </>
      )}
    </Scene>
  )
}
