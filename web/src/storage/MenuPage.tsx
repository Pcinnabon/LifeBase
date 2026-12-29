import { Check, ChefHat, Plus } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  useGetStorageOverview,
  useListMeals,
  type MealCooked,
  type MealList,
  type MealResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/pwa/online'
import { RECIPES } from './addresses'
import { ChooseDish } from './ChooseDish'
import { CookedSheet } from './CookedSheet'
import { menuDays, useDayName } from './days'
import { ItemRow } from './ItemRow'
import { ItemSheet } from './ItemSheet'
import { MealSheet } from './MealSheet'
import { SectionPage } from './SectionPage'

/** The dishes of a week. What they need and is not at home goes to the shopping list. */
export function MenuPage() {
  const menu = useListMeals()
  return (
    <SectionPage tab="menu">
      {menu.data ? (
        <Week menu={menu.data} />
      ) : menu.isError ? (
        <LoadFailed error={menu.error} onRetry={() => void menu.refetch()} />
      ) : (
        <PageLoading shape="rows" />
      )}
    </SectionPage>
  )
}

function Week({ menu }: { menu: MealList }) {
  const { t } = useTranslation('storage')
  const online = useOnline()
  const dayName = useDayName(menu.today)
  const [adding, add] = useState<string | null>(null)
  const [chosen, choose] = useState<string | null>(null)
  const [cooked, setCooked] = useState<MealCooked | null>(null)
  const meal = menu.items.find(({ id }) => id === chosen)
  return (
    <>
      {menuDays(menu.today).map((day) => {
        const meals = menu.items.filter(({ date }) => date === day)
        return (
          <Fragment key={day}>
            <Block rows title={dayName(day)}>
              {meals.map((one) => (
                <MealRow
                  key={one.id}
                  meal={one}
                  onOpen={() => choose(one.id)}
                />
              ))}
              {online ? (
                <div className="py-1">
                  <Button
                    variant="ghost"
                    className="-ml-3"
                    aria-haspopup="dialog"
                    aria-label={`${t('menu.add')}: ${dayName(day)}`}
                    onClick={() => add(day)}
                  >
                    <Plus />
                    {t('menu.add')}
                  </Button>
                </div>
              ) : meals.length === 0 ? (
                <p className="py-3 text-muted-foreground">{t('menu.empty')}</p>
              ) : null}
            </Block>
            {day === menu.today ? <EatFirst today={day} /> : null}
          </Fragment>
        )
      })}
      {adding ? (
        <ChooseDish
          title={dayName(adding)}
          day={adding}
          portions={menu.portions}
          onClose={() => add(null)}
        />
      ) : null}
      {meal ? (
        <MealSheet
          meal={meal}
          today={menu.today}
          onCooked={(result) => {
            choose(null)
            setCooked(result)
          }}
          onClose={() => choose(null)}
        />
      ) : null}
      {cooked ? (
        <CookedSheet result={cooked} onClose={() => setCooked(null)} />
      ) : null}
    </>
  )
}

/** What spoils soon, next to the dish of today: it may well be the next one. */
function EatFirst({ today }: { today: string }) {
  const { t } = useTranslation('storage')
  const [open, setOpen] = useState<string | null>(null)
  const soon = useGetStorageOverview().data?.soon ?? []
  return (
    <>
      {soon.length > 0 ? (
        <Block
          rows
          title={t('menu.soon')}
          actions={
            <Button asChild variant="secondary">
              <Link to={RECIPES}>{t('menu.soonCook')}</Link>
            </Button>
          }
        >
          {soon.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              today={today}
              onOpen={() => setOpen(item.id)}
            />
          ))}
        </Block>
      ) : null}
      {open ? (
        <ItemSheet id={open} today={today} onClose={() => setOpen(null)} />
      ) : null}
    </>
  )
}

function MealRow({ meal, onOpen }: { meal: MealResponse; onOpen: () => void }) {
  const { t } = useTranslation('storage')
  const detail = meal.cooked
    ? t('menu.cooked')
    : meal.missing.length > 0
      ? t('menu.missing', { names: meal.missing.join(', ') })
      : t('menu.ready')
  return (
    <RowButton
      icon={meal.cooked ? Check : ChefHat}
      title={meal.name}
      detail={detail}
      value={t('menu.portions', { count: meal.portions })}
      aria-haspopup="dialog"
      onClick={onOpen}
    />
  )
}
