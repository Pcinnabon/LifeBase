import { useTranslation } from 'react-i18next'
import rawTokens from '../../../../design/tokens.json'
import { parseTokens } from '@/design/tokens'
import { Button } from '@/components/ui/button'
import { Block, Page, PageHeader, Replayable, Specimen } from '../parts'

const { motion } = parseTokens(rawTokens)

const DURATIONS = [
  'press',
  'fast',
  'base',
  'sheet',
  'draw',
  'appear',
  'scene',
] as const
const CURVES = ['out', 'draw', 'sheet'] as const

/** A curve as a small graph: time to the right, progress up. */
function Curve({ points }: { points: [number, number, number, number] }) {
  const [x1, y1, x2, y2] = points
  const p = (x: number, y: number) => `${4 + x * 52} ${56 - y * 52}`
  return (
    <svg viewBox="0 0 60 60" className="size-16 shrink-0" aria-hidden>
      <path
        d="M4 56H56M4 56V4"
        className="stroke-border"
        strokeWidth={1}
        fill="none"
      />
      <path
        d={`M${p(0, 0)}C${p(x1, y1)} ${p(x2, y2)} ${p(1, 1)}`}
        className="stroke-on-primary-container"
        strokeWidth={2.5}
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
}

export function MotionPage() {
  const { t } = useTranslation('showcase')
  const items = t('demo.titles', { returnObjects: true })
  return (
    <Page>
      <PageHeader title={t('motion.title')} intro={t('motion.intro')} />

      <Block title={t('motion.durations.title')}>
        <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
          {DURATIONS.map((name) => (
            <div
              key={name}
              className="grid grid-cols-[5rem_4rem_1fr] items-baseline gap-3 px-4 py-2.5 text-sm"
            >
              <code className="text-xs">{name}</code>
              <span className="font-semibold tabular-nums">
                {motion.duration[name]} ms
              </span>
              <span className="text-muted-foreground">
                {t(`motion.durations.${name}`)}
              </span>
            </div>
          ))}
        </div>
      </Block>

      <Block title={t('motion.curves.title')}>
        <div className="grid gap-3 sm:grid-cols-3">
          {CURVES.map((name) => (
            <Specimen key={name} className="flex-row items-center">
              <Curve points={motion.easing[name]} />
              <div className="flex flex-col gap-1">
                <code className="text-xs">{name}</code>
                <p className="text-sm text-muted-foreground">
                  {t(`motion.curves.${name}`)}
                </p>
              </div>
            </Specimen>
          ))}
        </div>
      </Block>

      <Block title={t('motion.press.title')} note={t('motion.press.note')}>
        <Specimen>
          <div className="flex flex-wrap gap-2">
            <Button>{t('buttons.main')}</Button>
            <Button variant="secondary">{t('buttons.soft')}</Button>
          </div>
        </Specimen>
      </Block>

      <Block title={t('motion.list.title')} note={t('motion.list.note')}>
        <Specimen className="max-w-md">
          <Replayable>
            {(round) => (
              <ul key={round} className="flex flex-col gap-1.5">
                {items.map((title, i) => (
                  <li
                    key={title}
                    className="animate-item-in rounded-md border border-border px-3 py-2 text-sm"
                    style={{ '--i': i }}
                  >
                    {title}
                  </li>
                ))}
              </ul>
            )}
          </Replayable>
        </Specimen>
      </Block>

      <Block title={t('motion.reduce.title')} note={t('motion.reduce.note')} />
    </Page>
  )
}
