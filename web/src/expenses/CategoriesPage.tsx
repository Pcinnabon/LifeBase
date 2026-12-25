import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ExpenseIcon,
  useCreateExpenseCategory,
  useDeleteExpenseCategory,
  useGetExpenseOverview,
  useUpdateExpenseCategory,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import { SETTINGS } from './addresses'
import { CATEGORY_ICONS, useCategories, type Category } from './categories'
import { moneyText } from './money'
import { PickTitle } from './PickTitle'
import { InnerPage } from './SectionPage'
import { useMoneyInput } from './useMoneyInput'
import { useRefreshExpenses } from './useRefreshExpenses'

const NAME_MAX = 50

/** The member's categories and how much they want to spend on each in a month. */
export function CategoriesPage() {
  const { t, i18n } = useTranslation('expenses')
  const online = useOnline()
  const { query, items } = useCategories()
  const currency = useGetExpenseOverview({}).data?.currency ?? 'KZT'
  const [editing, edit] = useState<Category | 'new' | null>(null)
  return (
    <InnerPage title={t('categories.title')} back={SETTINGS}>
      {query.data ? (
        <Block
          rows
          actions={
            online ? (
              <Button aria-haspopup="dialog" onClick={() => edit('new')}>
                {t('categories.add')}
              </Button>
            ) : null
          }
        >
          {items.map((category) => (
            <RowButton
              key={category.id}
              icon={category.icon}
              title={category.name}
              detail={
                category.source.limit_minor === null
                  ? undefined
                  : t('categories.limit')
              }
              value={
                category.source.limit_minor === null ? undefined : (
                  <b className="text-base font-semibold text-foreground">
                    {t('categories.upTo', {
                      sum: moneyText(
                        category.source.limit_minor,
                        currency,
                        i18n.language,
                      ),
                    })}
                  </b>
                )
              }
              {...(category.source.limit_minor === null ? {} : { end: null })}
              disabled={!online}
              aria-haspopup="dialog"
              onClick={() => edit(category)}
            />
          ))}
        </Block>
      ) : query.isError ? (
        <LoadFailed error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <PageLoading shape="rows" />
      )}
      {editing ? (
        <CategorySheet
          category={editing === 'new' ? undefined : editing}
          onClose={() => edit(null)}
        />
      ) : null}
    </InnerPage>
  )
}

function CategorySheet({
  category,
  onClose,
}: {
  category?: Category
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const refresh = useRefreshExpenses()
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState<ExpenseIcon>(
    category?.source.icon ?? ExpenseIcon.dots,
  )
  const limit = useMoneyInput(category?.source.limit_minor, true)
  const [deleting, setDeleting] = useState(false)
  const mutation = {
    onSuccess: () => {
      onClose()
      return refresh()
    },
  }
  const create = useCreateExpenseCategory({ mutation })
  const update = useUpdateExpenseCategory({ mutation })
  const remove = useDeleteExpenseCategory({ mutation })
  const pending = create.isPending || update.isPending
  const error = create.error ?? update.error
  const trimmed = name.trim()
  const renamed = trimmed !== (category?.name ?? '')
  const changed =
    renamed ||
    limit.changed ||
    icon !== (category?.source.icon ?? ExpenseIcon.dots)
  const submit = () => {
    if (!trimmed || !limit.check() || pending) return
    if (!category) {
      create.mutate({
        data: { name: trimmed, icon, limit_minor: limit.minor },
      })
    } else if (changed) {
      update.mutate({
        categoryId: category.id,
        data: {
          // A starting category keeps its translated name until it is renamed.
          ...(renamed ? { name: trimmed } : {}),
          icon,
          limit_minor: limit.minor,
        },
      })
    } else onClose()
  }
  return (
    <GuardedSheet
      changed={changed}
      text={s('categories.unsaved')}
      canSave={trimmed !== '' && limit.ok}
      saving={pending}
      onSave={submit}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          submit()
        }}
      >
        <DialogTitle>
          {s(category ? 'categories.edit' : 'categories.add')}
        </DialogTitle>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <Field
          label={s('fields.name')}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          onChange={({ target }) => setName(target.value)}
        />
        <Field
          {...limit.field}
          label={s('categories.limit')}
          hint={s('categories.limitHint')}
        />
        <PickTitle>{s('categories.iconTitle')}</PickTitle>
        <div
          role="group"
          aria-label={s('categories.icon')}
          className="-mx-1 flex flex-wrap gap-1"
        >
          {Object.values(ExpenseIcon).map((value) => {
            const Icon = CATEGORY_ICONS[value]
            return (
              <button
                key={value}
                type="button"
                aria-label={s(`icon.${value}`)}
                aria-pressed={value === icon}
                onClick={() => setIcon(value)}
                className={cn(
                  'grid size-11 place-items-center rounded-md outline-none focus-visible:outline-2 focus-visible:outline-focus',
                  value === icon && 'bg-tone text-on-tone',
                )}
              >
                <Icon aria-hidden="true" className="size-5.5" />
              </button>
            )
          })}
        </div>
        <DialogFooter>
          <Button type="submit" pending={pending} disabled={!trimmed}>
            {t('common.save')}
          </Button>
          {category ? (
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => setDeleting(true)}
            >
              {s('categories.delete')}
            </Button>
          ) : null}
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={pending}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </form>
      {category ? (
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title={s('categories.deleteTitle', { name: category.name })}
          text={s('categories.deleteText')}
          confirm={s('categories.delete')}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate({ categoryId: category.id })}
        />
      ) : null}
    </GuardedSheet>
  )
}
