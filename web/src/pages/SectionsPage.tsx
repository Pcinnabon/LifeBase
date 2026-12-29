import { Ellipsis } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useCurrentUser, useSaveProfile } from '@/auth/session'
import { Block, Row, RowLink } from '@/components/Block'
import { SectionName } from '@/components/SectionName'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Page } from '@/layout/Page'
import { SECTIONS, type Section } from '@/sections'

/** The catalogue: the member's sections and the ones that can be enabled. */
export function SectionsPage() {
  const { t } = useTranslation()
  const { enabled_sections: enabled } = useCurrentUser()
  const navigate = useNavigate()
  const enabling = useSaveProfile()
  const disabling = useSaveProfile()
  // The section whose button was pressed last: the error belongs to its row.
  const [asked, setAsked] = useState<Section>()
  const [leaving, setLeaving] = useState<Section>()
  const mine = SECTIONS.filter(({ id }) => enabled.includes(id))
  const available = SECTIONS.filter(({ id }) => !enabled.includes(id))

  const content = (section: Section) => ({
    icon: section.icon,
    title: <SectionName section={section} className="font-semibold" />,
    detail: t(section.summary),
    end: null,
    className: 'min-w-0 flex-1 py-0',
  })
  return (
    <Page title={t('nav.sections')} profile offline={t('nav.reconnect')}>
      {mine.length ? (
        <Block title={t('nav.mine')}>
          {mine.map((section) => (
            <div
              key={section.id}
              data-section={section.id}
              className="flex items-center gap-1"
            >
              <RowLink to={section.path} {...content(section)} />
              <Button
                variant="ghost"
                size="icon"
                className="-mr-3"
                aria-label={t('nav.options', { name: t(section.title) })}
                aria-haspopup="dialog"
                onClick={() => {
                  disabling.reset()
                  setLeaving(section)
                }}
              >
                <Ellipsis />
              </Button>
            </div>
          ))}
        </Block>
      ) : null}
      {available.length ? (
        <Block title={t('nav.available')}>
          {available.map((section) => (
            <div key={section.id} data-section={section.id}>
              <div className="flex items-center gap-2">
                <Row {...content(section)} />
                <Button
                  variant="secondary"
                  size="sm"
                  className="px-4"
                  aria-label={`${t('nav.enable')}: ${t(section.title)}`}
                  pending={enabling.isPending && asked === section}
                  disabled={enabling.isPending}
                  onClick={() => {
                    setAsked(section)
                    enabling.mutate(
                      { data: { enabled_sections: [...enabled, section.id] } },
                      { onSuccess: () => void navigate(section.path) },
                    )
                  }}
                >
                  {t('nav.enable')}
                </Button>
              </div>
              {enabling.isError && asked === section ? (
                <p role="alert" className="pt-1 text-sm/5 text-destructive">
                  {t('nav.enableFailed', { name: t(section.title) })}
                </p>
              ) : null}
            </div>
          ))}
        </Block>
      ) : null}
      <Dialog
        open={!!leaving}
        onOpenChange={(open) => {
          if (!open && !disabling.isPending) setLeaving(undefined)
        }}
      >
        {leaving ? (
          <DialogContent>
            <DialogTitle>
              {t('nav.confirm', { name: t(leaving.title) })}
            </DialogTitle>
            <DialogDescription>
              {t('nav.keep')} {t(leaving.disabled)}
            </DialogDescription>
            {disabling.isError ? (
              <p role="alert" className="text-sm/5 text-destructive">
                {t('nav.disableFailed')}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                pending={disabling.isPending}
                onClick={() =>
                  disabling.mutate(
                    {
                      data: {
                        enabled_sections: enabled.filter(
                          (id) => id !== leaving.id,
                        ),
                      },
                    },
                    { onSuccess: () => setLeaving(undefined) },
                  )
                }
              >
                {disabling.isError ? t('common.retry') : t('nav.disable')}
              </Button>
              <Button
                variant="ghost"
                disabled={disabling.isPending}
                onClick={() => setLeaving(undefined)}
              >
                {t('common.cancel')}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </Page>
  )
}
