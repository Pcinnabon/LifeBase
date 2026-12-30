import { Pencil, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useDeleteErrandTemplate,
  useListErrandTemplates,
  type ErrandTemplateResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/pwa/online'
import { InnerPage } from './SectionPage'
import { useLabels } from './useErrandData'
import { useRefreshErrands } from './useRefreshErrands'
import { repeatShortText } from './words'

/** The view (useView.ts) a new errand takes a template in. */
export const TEMPLATES = 'templates'

/** The errands kept as templates: a tap fills the new one. */
export function TemplatesView({
  back,
  onTake,
}: {
  back: string
  onTake: (template: ErrandTemplateResponse) => void
}) {
  const { t, i18n } = useTranslation('personal')
  const online = useOnline()
  const refresh = useRefreshErrands()
  const { items: labels = [] } = useLabels()
  const templates = useListErrandTemplates({ limit: 100 })
  // The rows are for taking; deleting is turned on in the bar.
  const [cleaning, setCleaning] = useState(false)
  const [deleting, setDeleting] = useState<ErrandTemplateResponse | null>(null)
  const remove = useDeleteErrandTemplate({
    mutation: {
      onSuccess: () => {
        setDeleting(null)
        return refresh()
      },
    },
  })
  const items = templates.data?.items
  return (
    <InnerPage
      title={t('templates.title')}
      back={back}
      tools={
        online && items?.length ? (
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={cleaning}
            aria-label={t('templates.clean')}
            onClick={() => setCleaning(!cleaning)}
          >
            <Pencil />
          </Button>
        ) : null
      }
    >
      {items?.length ? (
        <Block rows>
          {items.map((template) => {
            const { name, content } = template
            return (
              <RowButton
                key={template.id}
                plain
                end={cleaning ? X : undefined}
                aria-label={
                  cleaning ? t('templates.remove', { name }) : undefined
                }
                title={name}
                detail={
                  [
                    labels
                      .filter(({ id }) => content.label_ids?.includes(id))
                      .map((label) => label.name)
                      .join(', '),
                    content.steps?.length
                      ? t('row.steps', { count: content.steps.length })
                      : null,
                    content.repeat
                      ? repeatShortText(content.repeat, i18n.language, t)
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || null
                }
                onClick={() => {
                  if (cleaning) setDeleting(template)
                  else onTake(template)
                }}
              />
            )
          })}
        </Block>
      ) : items ? (
        <Block>
          <p>{t('templates.none')}</p>
        </Block>
      ) : templates.isError ? (
        <LoadFailed
          error={templates.error}
          onRetry={() => void templates.refetch()}
        />
      ) : (
        <PageLoading shape="rows" />
      )}
      <p className="px-4 text-sm/5 text-muted-foreground md:px-7">
        {t('templates.how')}
      </p>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title={t('templates.deleteTitle')}
        text={t('templates.deleteText')}
        confirm={t('labels.delete')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (deleting) remove.mutate({ templateId: deleting.id })
        }}
      />
    </InnerPage>
  )
}
