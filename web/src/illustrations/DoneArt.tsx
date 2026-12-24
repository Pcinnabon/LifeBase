import { useState } from 'react'
import { Scene } from './Scene'

/** How many shapes of the flag one wave goes through. */
const PHASES = 16

/** How far the cloth is off its line: it is fixed at the pole and swings wider towards
 * the free edge. */
function sway(x: number, phase: number): number {
  const u = (x - 67) / 43
  return (
    5 * Math.sin((u * Math.PI) / 2) * Math.sin(2 * Math.PI * (u * 0.85 - phase))
  )
}

/** One edge of the cloth. The curves follow the wave, so the edge has no corners. */
function edge(from: number, to: number, y: number, phase: number): string {
  const step = (to - from) / 4
  const slope = (x: number) => (sway(x + 0.1, phase) - sway(x - 0.1, phase)) * 5
  return [0, 1, 2, 3]
    .map((part) => {
      const a = from + step * part
      const b = a + step
      const points = [
        a + step / 3,
        y + sway(a, phase) + (slope(a) * step) / 3,
        b - step / 3,
        y + sway(b, phase) - (slope(b) * step) / 3,
        b,
        y + sway(b, phase),
      ]
      return `C${points.map((n) => n.toFixed(1)).join(' ')}`
    })
    .join('')
}

function cloth(phase: number): string {
  const right = (60 + sway(110, phase)).toFixed(1)
  return `M67 60V28${edge(67, 110, 28, phase)}V${right}${edge(110, 67, 60, phase)}Z`
}

function tick(phase: number): string {
  const points = [
    [78, 43],
    [85, 49],
    [98, 36],
  ] as const
  return `M${points.map(([x, y]) => `${x} ${(y + sway(x, phase)).toFixed(1)}`).join('L')}`
}

/** "Reduce motion" turns the site's motion scale to 0 (index.css). */
function moves(): boolean {
  const root = getComputedStyle(document.documentElement)
  return Number(root.getPropertyValue('--motion-scale')) > 0
}

/** One wave runs along the cloth every two seconds. CSS cannot turn off this kind of
 * animation, so it is not there at all when the device asks for less motion. */
function Wave({ shape }: { shape: (phase: number) => string }) {
  const [waving] = useState(moves)
  if (!waving) return null
  return (
    <animate
      attributeName="d"
      dur="2s"
      repeatCount="indefinite"
      values={Array.from({ length: PHASES + 1 }, (_, i) =>
        shape(i / PHASES),
      ).join(';')}
    />
  )
}

/** A flag with a tick on a mountain at sunrise: everything is done. */
export function DoneArt() {
  return (
    <Scene name="done">
      <g data-part="sun">
        <circle cx="151" cy="55" r="28" fill="var(--scene-fill)" />
        <path data-part="rays" d="M151 15v-7m31 17 6-6m3 36h9" />
      </g>
      <path data-part="cloud" d="M110 76q9-12 18-5 11-18 24 0h10" />
      <path
        d="M22 133q41-32 110-41 40-5 69 13"
        fill="var(--scene-paper)"
        stroke="var(--scene-line)"
      />
      <path d="M43 143 68 59l26 84M60 101l9-7 11 6" fill="var(--scene-paper)" />
      <path fill="var(--scene-fill)" d={cloth(0)}>
        <Wave shape={cloth} />
      </path>
      <path d={tick(0)} strokeWidth="3">
        <Wave shape={tick} />
      </path>
      <path d="M120 143q-26-12 15-21 42-9 8-30M167 119l39 10M40 143h149" />
    </Scene>
  )
}
