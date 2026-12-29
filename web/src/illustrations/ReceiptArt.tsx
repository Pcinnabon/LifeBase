import { Scene } from './Scene'

/** A receipt with its rows and a coin: the first statement. */
export function ReceiptArt() {
  return (
    <Scene name="receipt">
      <path
        d="M66 26h92v126l-15-10-15 10-16-10-15 10-16-10-15 10Z"
        fill="var(--scene-paper)"
      />
      <path d="M84 52h34m-34 22h56M84 96h44" strokeWidth="5" />
      <circle cx="170" cy="118" r="30" fill="var(--scene-fill)" />
      <path
        data-part="tick"
        pathLength="1"
        d="m156 118 10 10 18-20"
        strokeWidth="5"
      />
    </Scene>
  )
}
