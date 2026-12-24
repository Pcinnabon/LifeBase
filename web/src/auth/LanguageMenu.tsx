import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChoiceRow } from '@/components/Choices'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { nativeLanguageName, SUPPORTED_LOCALES } from '@/i18n/locale'

/** The language before sign-in: a short button that opens the list of languages. */
export function LanguageMenu() {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className="-mr-2 gap-1 px-2"
          aria-label={`${t('language.label')}: ${t('language.native')}`}
        >
          {i18n.language.toUpperCase()}
          <ChevronDown className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{t('language.label')}</DialogTitle>
        <div className="-mx-3 grid gap-2">
          {SUPPORTED_LOCALES.map((locale) => (
            <ChoiceRow
              key={locale}
              selected={i18n.language === locale}
              onSelect={() => {
                void i18n.changeLanguage(locale)
                setOpen(false)
              }}
            >
              <span lang={locale}>{nativeLanguageName(t, locale)}</span>
            </ChoiceRow>
          ))}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.cancel')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
