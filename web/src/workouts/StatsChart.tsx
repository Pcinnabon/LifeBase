import { useTranslation } from 'react-i18next'
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import type { StatsBucket, StatsPeriodPart } from '@/api/generated'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { partText } from './statsFormat'

interface StatsChartProps {
  parts: StatsPeriodPart[]
  bucket: StatsBucket
  label: string
}

/**
 * Counted, partial and missed days of each week or month as stacked bars, with the
 * scheduled days as a dashed target line. Loaded on demand with the page.
 */
export default function StatsChart({ parts, bucket, label }: StatsChartProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const config = {
    done: { label: t('workouts.stats.done'), color: 'var(--workouts)' },
    partial: {
      label: t('workouts.stats.partial'),
      color: 'color-mix(in oklab, var(--workouts) 40%, transparent)',
    },
    missed: { label: t('workouts.stats.missed'), color: 'var(--destructive)' },
    scheduled: {
      label: t('workouts.stats.targetLine'),
      color: 'var(--muted-foreground)',
    },
  } satisfies ChartConfig

  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-56 w-full"
      role="img"
      aria-label={label}
    >
      <ComposedChart data={parts} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="first"
          tickLine={false}
          axisLine={false}
          minTickGap={16}
          tickFormatter={(value: string) => partText(value, bucket, language)}
        />
        <YAxis
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width={28}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const first: unknown = payload[0]?.payload?.first
                return typeof first === 'string'
                  ? partText(first, bucket, language, true)
                  : null
              }}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="done"
          stackId="days"
          fill="var(--color-done)"
          isAnimationActive={false}
        />
        <Bar
          dataKey="partial"
          stackId="days"
          fill="var(--color-partial)"
          isAnimationActive={false}
        />
        <Bar
          dataKey="missed"
          stackId="days"
          fill="var(--color-missed)"
          radius={[3, 3, 0, 0]}
          isAnimationActive={false}
        />
        <Line
          dataKey="scheduled"
          type="step"
          stroke="var(--color-scheduled)"
          strokeDasharray="4 4"
          dot={false}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ChartContainer>
  )
}
