import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useCookMeal,
  useDeleteMeal,
  useUncookMeal,
  useUpdateMeal,
  type MealCooked,
  type MealResponse,
} from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { recipeAddress } from './addresses'
import { menuDays, useDayName } from './days'
import { Portions } from './Portions'
import { useRefreshStorage } from './useRefreshStorage'

/** A dish of the menu: cooked, for more people, on another day. Every change is saved at
 * once. */
export function MealSheet({
  meal,
  today,
  onCooked,
  onClose,
}: {
  meal: MealResponse
  today: string
  onCooked: (result: MealCooked) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const state = openedFrom(useLocation())
  const refresh = useRefreshStorage()
  const dayName = useDayName(today)
  const [removing, setRemoving] = useState(false)
  const update = useUpdateMeal({ mutation: { onSuccess: refresh } })
  const uncook = useUncookMeal({ mutation: { onSuccess: refresh } })
  const cook = useCookMeal({
    mutation: {
      onSuccess: (result) => {
        onCooked(result)
        return refresh()
      },
    },
  })
  const remove = useDeleteMeal({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  const error = update.error ?? cook.error ?? uncook.error
  const busy = !online || update.isPending || cook.isPending || uncook.isPending
  const mealId = meal.id
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <div className="grid gap-1 pr-10">
            <DialogTitle>{meal.name}</DialogTitle>
            <p className="text-sm/5 text-muted-foreground">
              {meal.cooked
                ? s('menu.cooked')
                : meal.missing.length > 0
                  ? s('menu.missing', { names: meal.missing.join(', ') })
                  : s('menu.ready')}
            </p>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, error)}
            </p>
          ) : null}
          {meal.cooked ? null : (
            <>
              <Portions
                value={
                  update.isPending
                    ? (update.variables.data.portions ?? meal.portions)
                    : meal.portions
                }
                disabled={busy}
                onChange={(portions) =>
                  update.mutate({ mealId, data: { portions } })
                }
              />
              <div className="grid gap-1">
                <Label htmlFor="meal-day">{s('menu.day')}</Label>
                <NativeSelect
                  id="meal-day"
                  className="w-full"
                  value={meal.date}
                  disabled={busy}
                  onChange={({ target }) =>
                    update.mutate({ mealId, data: { date: target.value } })
                  }
                >
                  {menuDays(today).map((day) => (
                    <NativeSelectOption key={day} value={day}>
                      {dayName(day)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </>
          )}
          <DialogFooter>
            {meal.cooked ? (
              <Button
                variant="secondary"
                disabled={busy}
                pending={uncook.isPending}
                onClick={() => uncook.mutate({ mealId })}
              >
                {s('menu.uncook')}
              </Button>
            ) : (
              <Button
                disabled={busy}
                pending={cook.isPending}
                onClick={() => cook.mutate({ mealId })}
              >
                {s('menu.cook')}
              </Button>
            )}
            <Button asChild variant="secondary">
              <Link
                to={`${recipeAddress(meal.recipe_id)}?portions=${meal.portions}`}
                state={state}
              >
                {s('menu.open')}
              </Link>
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                remove.reset()
                // A cooked dish brings its food back, so that is asked.
                if (meal.cooked) setRemoving(true)
                else remove.mutate({ mealId })
              }}
            >
              {s('menu.remove')}
            </Button>
          </DialogFooter>
          {remove.error && !removing ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, remove.error)}
            </p>
          ) : null}
        </div>
        <ConfirmDialog
          open={removing}
          onOpenChange={setRemoving}
          title={s('menu.remove')}
          text={s('menu.removeCooked')}
          confirm={s('menu.remove')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate({ mealId })}
        />
      </DialogContent>
    </Dialog>
  )
}
