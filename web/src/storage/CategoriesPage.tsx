import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ErrorCode,
  useCreateStorageCategory,
  useDeleteStorageCategory,
  useUpdateStorageCategory,
} from '@/api/generated'
import { hasCode } from '@/api/http'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { LoadFailed } from '@/components/LoadFailed'
import { sameName } from '@/components/names'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { SETTINGS } from './addresses'
import { useCategories, type Category } from './categories'
import { CATEGORY_NAME_MAX } from './limits'
import { InnerPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'

/** What the household sorts its things by. */
export function CategoriesPage() {
  const { t } = useTranslation('storage')
  const online = useOnline()
  const { query, categories } = useCategories()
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
          {categories.map((category) => (
            <RowButton
              key={category.id}
              icon={category.icon}
              title={category.name}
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
  const { t: s } = useTranslation('storage')
  const refresh = useRefreshStorage()
  const [name, setName] = useState(category?.name ?? '')
  const [deleting, setDeleting] = useState(false)
  const mutation = {
    onSuccess: () => {
      onClose()
      return refresh()
    },
  }
  const create = useCreateStorageCategory({ mutation })
  const update = useUpdateStorageCategory({ mutation })
  const remove = useDeleteStorageCategory({ mutation })
  const pending = create.isPending || update.isPending
  const error = create.error ?? update.error
  // The API keeps only codes of the starting ones, so their names are compared here.
  const same = sameName(useCategories().categories, name)
  const isTaken =
    hasCode(error, ErrorCode.storage_name_exists) ||
    (same !== undefined && same.id !== category?.id)
  const trimmed = name.trim()
  const changed = trimmed !== (category?.name ?? '')
  const submit = () => {
    if (!trimmed || pending || isTaken) return
    // A starting category keeps its translated name until it is renamed.
    if (!changed) onClose()
    else if (category) {
      update.mutate({ categoryId: category.id, data: { name: trimmed } })
    } else create.mutate({ data: { name: trimmed } })
  }
  return (
    <GuardedSheet
      changed={changed}
      text={s('categories.unsaved')}
      canSave={trimmed !== '' && !isTaken}
      saving={pending}
      onSave={submit}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          submit()
        }}
      >
        <DialogTitle>
          {s(category ? 'categories.edit' : 'categories.new')}
        </DialogTitle>
        {error && !isTaken ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <Field
          label={s('item.name')}
          value={name}
          maxLength={CATEGORY_NAME_MAX}
          autoComplete="off"
          error={isTaken ? t('errors.storage_name_exists') : undefined}
          onChange={({ target }) => {
            setName(target.value)
            create.reset()
            update.reset()
          }}
        />
        <DialogFooter>
          <Button
            type="submit"
            pending={pending}
            disabled={!trimmed || isTaken}
          >
            {t('common.save')}
          </Button>
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={pending}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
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
