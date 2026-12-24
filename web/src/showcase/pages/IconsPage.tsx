import {
  BellIcon,
  CalendarIcon,
  ChartColumnIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClapperboardIcon,
  DownloadIcon,
  DumbbellIcon,
  HeartPulseIcon,
  HouseIcon,
  LayoutGridIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  Share2Icon,
  StarIcon,
  TimerIcon,
  Trash2Icon,
  UploadIcon,
  UserIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import appIcon from '../../../public/pwa-192x192.png'
import { Logo } from '@/components/Logo'
import { PlusOneIcon } from '@/components/PlusOneIcon'
import { TickIcon } from '@/components/TickIcon'
import { Block, Page, PageHeader } from '../parts'

/** The icons of the screens: lucide's, in one colour, with the style's line width. */
const ICONS: [string, LucideIcon][] = [
  ['house', HouseIcon],
  ['layout-grid', LayoutGridIcon],
  ['clapperboard', ClapperboardIcon],
  ['dumbbell', DumbbellIcon],
  ['heart-pulse', HeartPulseIcon],
  ['user', UserIcon],
  ['search', SearchIcon],
  ['plus', PlusIcon],
  ['plus-one', PlusOneIcon],
  ['pencil', PencilIcon],
  ['trash-2', Trash2Icon],
  ['share-2', Share2Icon],
  ['download', DownloadIcon],
  ['upload', UploadIcon],
  ['calendar', CalendarIcon],
  ['chart-column', ChartColumnIcon],
  ['timer', TimerIcon],
  ['bell', BellIcon],
  ['star', StarIcon],
  ['settings', SettingsIcon],
  ['check', CheckIcon],
  ['x', XIcon],
  ['chevron-right', ChevronRightIcon],
  ['chevron-down', ChevronDownIcon],
]

const TILE =
  'flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3'

export function IconsPage() {
  const { t } = useTranslation('showcase')
  return (
    <Page>
      <PageHeader title={t('icons.title')} intro={t('icons.intro')} />
      <Block title={t('icons.logo')}>
        <div className="flex flex-wrap items-center gap-4">
          {[16, 20, 24, 32, 64].map((size) => (
            <Logo key={size} size={size} />
          ))}
          <Logo size={32} monochrome />
          <img
            src={appIcon}
            width={64}
            height={64}
            alt=""
            className="rounded-xl"
          />
        </div>
      </Block>
      <Block title={t('icons.set')}>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
          {ICONS.map(([name, Icon]) => (
            <li key={name} className={TILE}>
              <Icon className="size-6" strokeWidth={1.8} aria-hidden />
              <code className="text-center text-xs text-muted-foreground">
                {name}
              </code>
            </li>
          ))}
        </ul>
      </Block>
      <Block title={t('icons.tick.title')} note={t('icons.tick.note')}>
        <div className={`${TILE} w-fit`}>
          <TickIcon className="size-6" />
          <code className="text-xs text-muted-foreground">TickIcon</code>
        </div>
      </Block>
    </Page>
  )
}
