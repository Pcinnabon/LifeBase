import { useState } from 'react'
import { ChevronRight, Ellipsis } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { useCurrentUser, useSaveProfile } from '@/auth/session'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { errorMessage } from '@/i18n/errors'
import { SECTIONS, type Section } from '@/sections'

export function SectionsPage() {
  const { t } = useTranslation()
  const { enabled_sections: enabled } = useCurrentUser()
  const save = useSaveProfile()
  const navigate = useNavigate()
  const [selected, select] = useState<Section>()
  function name(section: Section) {
    return t(section.id === 'watchlist' ? 'nav.movies' : section.title)
  }
  function update(section: Section, enable: boolean) {
    const next = enable
      ? [...enabled, section.id]
      : enabled.filter((id) => id !== section.id)
    save.mutate(
      { data: { enabled_sections: next } },
      {
        onSuccess: () => {
          select(undefined)
          if (enable) void navigate(section.path)
        },
      },
    )
  }
  const error = save.isError && (
    <p role="alert" className="text-destructive">
      {errorMessage(t, save.error)}
    </p>
  )
  return (
    <div className="screen-in mx-auto grid max-w-2xl gap-3">
      {[true, false].map((active) =>
        SECTIONS.filter((s) => enabled.includes(s.id) === active).map(
          (section) => {
            const Icon = section.icon
            const content = (
              <>
                <span className="rounded-md bg-tone p-3 text-on-tone">
                  <Icon />
                </span>
                <span className="flex min-w-32 flex-1 flex-col gap-1">
                  <strong className="font-heading text-sm">
                    {name(section)}
                  </strong>
                  <span className="text-sm text-muted-foreground">
                    {t(section.summary)}
                  </span>
                </span>
                {active ? (
                  <ChevronRight size={18} />
                ) : (
                  <span className="rounded-md bg-tone-container px-3 py-2 text-sm font-medium text-on-tone-container">
                    {t('nav.enable')}
                  </span>
                )}
              </>
            )
            const classes =
              'flex min-w-0 flex-1 flex-wrap items-center gap-3 p-2 text-left'
            return (
              <div
                key={section.id}
                data-section={section.id}
                className="flex items-center rounded-lg border bg-card p-2 text-card-foreground hover:border-tone"
              >
                {active ? (
                  <Link to={section.path} className={classes}>
                    {content}
                  </Link>
                ) : (
                  <button
                    className={classes}
                    disabled={save.isPending}
                    onClick={() => update(section, true)}
                  >
                    {content}
                  </button>
                )}
                {active && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={save.isPending}
                        aria-label={t('nav.options', { name: name(section) })}
                      >
                        <Ellipsis />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem
                        onSelect={() => {
                          save.reset()
                          select(section)
                        }}
                      >
                        {t('nav.disable')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            )
          },
        ),
      )}
      {!selected && error}
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) {
            save.reset()
            select(undefined)
          }
        }}
      >
        {selected && (
          <DialogContent>
            <DialogTitle>
              {t('nav.confirm', { name: name(selected) })}
            </DialogTitle>
            <DialogDescription>{t('nav.keep')}</DialogDescription>
            {error}
            <DialogFooter>
              <Button variant="secondary" onClick={() => select(undefined)}>
                {t('common.cancel')}
              </Button>
              <Button
                disabled={save.isPending}
                onClick={() => update(selected, false)}
              >
                {t('nav.disable')}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
