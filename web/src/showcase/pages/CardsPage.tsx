import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Block, Page, PageHeader } from '../parts'

export function CardsPage() {
  const { t } = useTranslation('showcase')
  const exercises = t('cards.workout.exercises', { returnObjects: true })
  return (
    <Page>
      <PageHeader title={t('cards.title')} intro={t('cards.intro')} />
      <Block title={t('cards.parts.title')} note={t('cards.parts.note')}>
        <div className="grid gap-3 lg:grid-cols-2">
          <Card data-section="workouts">
            <CardHeader>
              <CardTitle>{t('cards.workout.title')}</CardTitle>
              <CardDescription>{t('cards.workout.meta')}</CardDescription>
              <CardAction>
                <Badge variant="secondary">{t('cards.workout.badge')}</Badge>
              </CardAction>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-1.5 text-sm">
                {exercises.map((line) => (
                  <li key={line} className="flex justify-between gap-3">
                    <span>{line.split(' · ')[0]}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {line.split(' · ')[1]}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button>{t('cards.workout.action')}</Button>
            </CardFooter>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('cards.simple.title')}</CardTitle>
              <CardDescription>{t('cards.simple.text')}</CardDescription>
            </CardHeader>
            <CardFooter className="gap-2">
              <Button variant="secondary">{t('cards.simple.action')}</Button>
              <Button variant="ghost">{t('cards.simple.later')}</Button>
            </CardFooter>
          </Card>
        </div>
      </Block>
    </Page>
  )
}
