import { useTranslation } from 'react-i18next'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts'
import type { BodyWeightResponse } from '@/api/generated'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { dateText } from '@/workouts/format'
import { chartScale, middleDay, roomFor, timeOf } from './chartScale'
import { kgNumber } from './weight'

const LINE = 'var(--on-tone-container)'
/** Text on the line and its shade: the paper shows around it. */
const HALO = {
  fill: LINE,
  stroke: 'var(--card)',
  strokeWidth: 4,
  strokeLinejoin: 'round',
  paintOrder: 'stroke',
  fontWeight: 700,
} as const

const HEIGHT = 190
const TOP = 12
const BOTTOM = 8
/** What the words over the goal's line take. */
const GOAL_WORDS = 24
const SCALE_WIDTH = 46

/** Only the last weight is a point, with its value. The place comes from the chart. */
function LastPoint({
  cx,
  cy,
  index,
  last,
  text,
  above,
}: {
  cx?: number
  cy?: number
  index?: number
  last: number
  text: string
  above: boolean
}) {
  if (index !== last || cx === undefined || cy === undefined) return null
  return (
    <g>
      <circle cx={cx} cy={cy} r="5" fill={LINE} />
      <text
        x={cx + 4}
        y={above ? cy - 12 : cy + 21}
        textAnchor="end"
        fontSize="14"
        {...HALO}
      >
        {text}
      </text>
    </g>
  )
}

/** A short day for the scale: "2 Mar", with the year when the days are of several. */
function shortDay(isoDate: string, language: string, year: boolean): string {
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    ...(year ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/**
 * The weights of a period as a line over real days, the last one with its value, and the
 * goal as a dashed line at its own height. Loaded on demand: the chart library is the
 * biggest part of the section.
 */
export default function WeightChart({
  points,
  goalKg,
}: {
  /** Oldest first, at least two. */
  points: BodyWeightResponse[]
  goalKg: number | null
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('health')
  const { language } = i18n
  const config = {
    kg: { label: t('weight.label'), color: LINE },
  } satisfies ChartConfig
  const { low, high, ticks } = chartScale(
    points.map(({ weight_kg }) => weight_kg),
    goalKg,
  )
  const data = points.map(({ date, weight_kg }) => ({
    date,
    time: timeOf(date),
    kg: weight_kg,
  }))
  const first = points[0].date
  const last = points[points.length - 1]
  const middle = middleDay(first, last.date)
  const years = first.slice(0, 4) !== last.date.slice(0, 4)
  // Under its point, unless the bottom or the goal's line is there.
  const at = (kg: number) => (kg - low) / (high - low)
  // A goal above every weight stands at the top edge: its words need their own room.
  const top =
    goalKg === null
      ? TOP
      : Math.max(TOP, roomFor(GOAL_WORDS, 1 - at(goalKg), HEIGHT - BOTTOM))
  const above =
    at(last.weight_kg) < 0.2 ||
    (goalKg !== null &&
      goalKg <= last.weight_kg &&
      at(last.weight_kg) - at(goalKg) < 0.2)
  return (
    <figure
      role="img"
      aria-label={s('chart')}
      className="grid gap-1.5 text-xs text-foreground"
    >
      <ChartContainer
        config={config}
        className="aspect-auto w-full"
        style={{ height: HEIGHT }}
      >
        <AreaChart
          data={data}
          margin={{ left: 4, right: 0, top, bottom: BOTTOM }}
        >
          <defs>
            <linearGradient id="weight-shade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={LINE} stopOpacity="0.24" />
              <stop offset="1" stopColor={LINE} stopOpacity="0" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--outline-variant)" />
          <XAxis
            hide
            type="number"
            dataKey="time"
            domain={['dataMin', 'dataMax']}
          />
          <YAxis
            orientation="right"
            domain={[low, high]}
            ticks={ticks}
            interval={0}
            width={SCALE_WIDTH}
            tickMargin={14}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 13 }}
            tickFormatter={(value: number) => kgNumber(value, language)}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => {
                  const day: unknown = payload[0]?.payload?.date
                  return typeof day === 'string'
                    ? dateText(day, language)
                    : null
                }}
                formatter={(value) =>
                  typeof value === 'number'
                    ? t('weight.kg', { weight: kgNumber(value, language) })
                    : null
                }
              />
            }
          />
          <Area
            dataKey="kg"
            type="linear"
            stroke={LINE}
            strokeWidth={2.5}
            fill="url(#weight-shade)"
            fillOpacity={1}
            isAnimationActive={false}
            activeDot={{ r: 5, fill: LINE, strokeWidth: 0 }}
            dot={
              <LastPoint
                last={data.length - 1}
                text={kgNumber(last.weight_kg, language)}
                above={above}
              />
            }
          />
          {goalKg === null ? null : (
            <ReferenceLine
              y={goalKg}
              stroke={LINE}
              strokeWidth={1.75}
              strokeDasharray="7 5"
              label={{
                value: s('goalLine', { weight: kgNumber(goalKg, language) }),
                position: 'insideBottomLeft',
                fontSize: 13,
                ...HALO,
              }}
            />
          )}
        </AreaChart>
      </ChartContainer>
      <div
        aria-hidden="true"
        className="flex justify-between"
        style={{ paddingRight: SCALE_WIDTH }}
      >
        {[first, middle, last.date].map((day) =>
          day ? <span key={day}>{shortDay(day, language, years)}</span> : null,
        )}
      </div>
    </figure>
  )
}
