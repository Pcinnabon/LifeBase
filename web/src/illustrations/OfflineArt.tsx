import { Scene } from './Scene'

/** Two plugs that do not meet under a cloud: no network. */
export function OfflineArt() {
  return (
    <Scene name="offline">
      <path
        fill="var(--scene-paper)"
        d="M62 92c-40 0-32-47-3-48 7-38 62-37 72-5 33-9 49 41 14 53z"
      />
      <path data-part="arc" d="M79 60q24-18 49 0" />
      <path data-part="arc" d="M89 70q15-11 29 0" />
      <path d="M101 80h4M31 145q-3-25 31-25h26m64 0h35q23 0 23 25" />
      <g data-part="plug-left">
        <path d="M68 107h23v26H68z" fill="var(--scene-fill)" />
        <path d="M91 114h12m-12 12h12" />
      </g>
      <g data-part="plug-right">
        <path d="M151 107h23v26h-23z" fill="var(--scene-fill)" />
        <path d="M139 114h12m-12 12h12" />
      </g>
      <path
        data-part="spark"
        d="M121 108v-9m-6 35-5 8m17-8 5 8m-20-31-7-6m25 6 7-6"
      />
    </Scene>
  )
}
