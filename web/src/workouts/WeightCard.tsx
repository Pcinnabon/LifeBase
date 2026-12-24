import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useGetBodyWeightStats, type BodyWeightStats } from '@/api/generated'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { errorMessage } from '@/i18n/errors'
import { kgNumber, signedKgNumber } from './bodyWeight'
import { dateText } from './format'
import { WeightForm } from './WeightForm'

const MONTH = { period: 'month' } as const

/** The day's body weight card: the latest weight, today's entry and the goal. */
export function WeightCard() {
  const { t } = useTranslation()
  const stats = useGetBodyWeightStats(MONTH)

  return (
    <Card className="h-full">
      <CardHeader>
        <CardDescription>{t('workouts.weight.title')}</CardDescription>
        {stats.data ? <LatestWeight stats={stats.data} /> : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {stats.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, stats.error)}
          </p>
        ) : null}
        {stats.data ? (
          <WeightForm
            // A new answer from the API (another day, another weight) starts the form again.
            key={`${stats.data.last}-${stats.data.latest?.date}-${stats.data.latest?.weight_kg}`}
            today={stats.data.last}
            kg={
              stats.data.latest?.date === stats.data.last
                ? stats.data.latest.weight_kg
                : undefined
            }
          />
        ) : null}
        <Button asChild variant="secondary">
          <Link to="/workouts/weight">{t('workouts.weight.open')}</Link>
        </Button>
      </CardContent>
    </Card>
  )
}

function LatestWeight({ stats }: { stats: BodyWeightStats }) {
  const { t, i18n } = useTranslation()
  const { latest, previous } = stats
  if (!latest) {
    return <CardTitle>{t('workouts.weight.none')}</CardTitle>
  }
  return (
    <>
      <CardTitle className="text-2xl tabular-nums">
        {t('workouts.weight.kg', {
          weight: kgNumber(latest.weight_kg, i18n.language),
        })}
      </CardTitle>
      <CardDescription>
        {latest.date === stats.last
          ? t('workouts.weight.recordedToday')
          : t('workouts.weight.recordedOn', {
              date: dateText(latest.date, i18n.language),
            })}
        {previous
          ? ` · ${t('workouts.weight.sincePrevious', {
              change: signedKgNumber(
                latest.weight_kg - previous.weight_kg,
                i18n.language,
              ),
            })}`
          : null}
      </CardDescription>
      <GoalText stats={stats} />
    </>
  )
}

/** How far the latest weight is from the goal, when the member set one. */
export function GoalText({ stats }: { stats: BodyWeightStats }) {
  const { t, i18n } = useTranslation()
  if (stats.goal_kg === null || stats.to_goal_kg === null) {
    return null
  }
  return (
    <CardDescription>
      {stats.to_goal_kg === 0
        ? t('workouts.weight.goalReached')
        : t('workouts.weight.toGoal', {
            change: signedKgNumber(stats.to_goal_kg, i18n.language),
            goal: kgNumber(stats.goal_kg, i18n.language),
          })}
    </CardDescription>
  )
}
