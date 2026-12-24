import {
  createLucideIcon,
  ArrowDownToLine,
  EllipsisVertical,
  MonitorDown,
  Share,
  SquarePlus,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RowButton } from '@/components/Block'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useMediaQuery } from '@/lib/useMediaQuery'
import {
  deviceOf,
  openInstallWindow,
  useInstall,
  type Device,
} from '@/pwa/install'

/** The sign Chrome puts next to "Install app". Lucide has no such icon. */
const PhoneDown = createLucideIcon('phone-down', [
  ['path', { d: 'M12 3H6v18h11v-6', key: 'phone' }],
  ['path', { d: 'M17 3v8m-3.5-3.5L17 11l3.5-3.5', key: 'arrow' }],
])

/** "Install the app" in the menu of the profile; nothing inside the installed app. */
export function InstallRow() {
  const { t } = useTranslation('member')
  const { installed } = useInstall()
  const inApp = useMediaQuery('(display-mode: standalone)')
  const [guide, setGuide] = useState(false)
  if (installed || inApp) return null
  return (
    <>
      <RowButton
        plain
        icon={ArrowDownToLine}
        title={t('install.title')}
        onClick={() =>
          void openInstallWindow().then((opened) => setGuide(!opened))
        }
      />
      <Dialog open={guide} onOpenChange={setGuide}>
        <DialogContent sheet showCloseButton aria-describedby={undefined}>
          <DialogTitle>{t('install.title')}</DialogTitle>
          <Guide device={deviceOf(navigator)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

/** What to press, with the sign to look for. Phones have steps; on a computer the way
 * depends on the browser, so there each row is a browser. */
function Guide({ device }: { device: Device }) {
  const { t } = useTranslation('member')
  if (device === 'computer') {
    return (
      <ul className="grid gap-5">
        <Item
          title="Chrome, Edge"
          text={t('install.chromeText')}
          sign={MonitorDown}
        />
        <Item title={t('install.safari')} text={t('install.safariText')} />
        <Item title={t('install.firefox')} text={t('install.firefoxText')} />
      </ul>
    )
  }
  const signs: Record<typeof device, LucideIcon[]> = {
    ios: [Share, SquarePlus],
    android: [EllipsisVertical, PhoneDown],
  }
  const steps = [
    [t(`install.${device}.open`), t(`install.${device}.openText`)],
    [t(`install.${device}.choose`), t(`install.${device}.chooseText`)],
    [t(`install.${device}.confirm`), t(`install.${device}.confirmText`)],
  ]
  return (
    <>
      <ol className="grid gap-5">
        {steps.map(([title, text], index) => (
          <Item
            key={title}
            number={index + 1}
            title={title}
            text={text}
            sign={signs[device][index]}
          />
        ))}
      </ol>
      {device === 'ios' ? (
        <p className="text-sm/5 text-muted-foreground">
          {t('install.ios.hint')}
        </p>
      ) : null}
    </>
  )
}

function Item({
  number,
  title,
  text,
  sign: Sign,
}: {
  number?: number
  title: string
  text: string
  sign?: LucideIcon
}) {
  return (
    <li className="flex items-start gap-4">
      {number ? (
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-md bg-tone-container font-heading text-[0.9375rem] font-bold text-on-tone-container"
        >
          {number}
        </span>
      ) : null}
      <div className="grid min-w-0 flex-1 gap-0.5">
        <h3 className="pt-1 font-sans text-[1.0625rem]/6 font-semibold">
          {title}
        </h3>
        <p className="text-sm/5 text-muted-foreground">{text}</p>
      </div>
      {Sign ? (
        <span className="grid size-11 shrink-0 place-items-center rounded-md border border-(--outline-variant)">
          <Sign aria-hidden="true" className="size-6" />
        </span>
      ) : null}
    </li>
  )
}
