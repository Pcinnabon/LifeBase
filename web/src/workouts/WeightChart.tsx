import { useTranslation } from 'react-i18next'
import {
  CartesianGrid,
  Line,
  LineChart,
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
import { kgNumber } from './bodyWeight'
import { dateText } from './format'

interface WeightChartProps {
  points: BodyWeightResponse[]
  goalKg: number | null
  /** A smaller chart, for a summary card. */
  compact?: boolean
}

/** A short day for the axis, for example "2 Mar". */
function shortDay(isoDate: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`))
}

/**
 * The period's weights as a line, with the goal as a dashed line. Loaded on demand:
 * the chart library is the biggest part of this page.
 */
export default function WeightChart({
  points,
  goalKg,
  compact = false,
}: WeightChartProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const config = {
    weight_kg: { label: t('workouts.weight.title'), color: 'var(--workouts)' },
  } satisfies ChartConfig
  const values = points.map((point) => point.weight_kg)
  if (goalKg !== null) {
    values.push(goalKg)
  }
  // Room above and below, so a flat line does not stick to an edge.
  const low = Math.floor(Math.min(...values) - 1)
  const high = Math.ceil(Math.max(...values) + 1)

  return (
    <ChartContainer
      config={config}
      className={`aspect-auto w-full ${compact ? 'h-32' : 'h-64'}`}
      role="img"
      aria-label={t('workouts.weight.chartLabel')}
    >
      <LineChart data={points} margin={{ left: 0, right: 12, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          minTickGap={24}
          tickFormatter={(value: string) => shortDay(value, language)}
        />
        <YAxis
          domain={[low, high]}
          tickLine={false}
          axisLine={false}
          width={40}
          tickFormatter={(value: number) => kgNumber(value, language)}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const day: unknown = payload[0]?.payload?.date
                return typeof day === 'string' ? dateText(day, language) : null
              }}
              formatter={(value) =>
                typeof value === 'number'
                  ? t('workouts.weight.kg', {
                      weight: kgNumber(value, language),
                    })
                  : null
              }
            />
          }
        />
        {goalKg !== null ? (
          <ReferenceLine
            y={goalKg}
            stroke="var(--muted-foreground)"
            strokeDasharray="4 4"
            label={{
              value: t('workouts.weight.goalLine'),
              position: 'insideTopRight',
              fill: 'var(--muted-foreground)',
              fontSize: 12,
            }}
          />
        ) : null}
        <Line
          dataKey="weight_kg"
          type="monotone"
          stroke="var(--color-weight_kg)"
          strokeWidth={2}
          dot={points.length <= 40}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  )
}
