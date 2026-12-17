import * as React from 'react'
import { useSearchParams } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { TickIcon } from '@/components/TickIcon'
import { PopcornIllustration } from '@/illustrations/Popcorn'
import { useTheme } from '@/theme/useTheme'
import {
  GENRE_CLASSES,
  LABEL_CLASSES,
  STATUS_CLASSES,
  ratingClasses,
} from '@/watchlist/entries/colors'
import './motionVariants.css'

/*
 * The base components with made-up content, for design reviews (development only; the
 * route exists only in `npm run dev`). Every specimen has a code (K1, K3·B, ...) that
 * review comments refer to. Motion variants sit side by side; a control slows every
 * animation down five times. Step 9.5 turns this into the published showcase.
 * Text here is a developer tool's, not product UI, so it is not translated.
 */

const SECTIONS = [
  { code: 'brand', section: undefined },
  { code: 'watchlist', section: 'watchlist' },
  { code: 'workouts', section: 'workouts' },
  { code: 'health', section: 'health' },
] as const

const VARIANTS = ['a', 'b', 'c'] as const
type Variant = (typeof VARIANTS)[number]

function Group({
  code,
  title,
  children,
}: {
  code: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-5">
      <h2 className="text-base">
        <span className="mr-2 text-on-primary-container">{code}</span>
        {title}
      </h2>
      {children}
    </section>
  )
}

function Specimen({
  code,
  note,
  children,
  ...props
}: {
  code: string
  note?: string
  children: React.ReactNode
} & React.ComponentProps<'div'>) {
  return (
    <div
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
      {...props}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
        <span className="font-semibold text-foreground">{code}</span>
        {note && <span className="text-muted-foreground">{note}</span>}
      </div>
      {children}
    </div>
  )
}

function Variants({
  code,
  notes,
  attribute,
  render,
}: {
  code: string
  notes: Record<Variant, string>
  attribute: string
  render: (variant: Variant) => React.ReactNode
}) {
  const variants = VARIANTS.filter((v) => notes[v] !== '')
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {variants.map((v) => (
        <Specimen
          key={v}
          code={`${code}·${v.toUpperCase()}`}
          note={notes[v]}
          {...{ [`data-v-${attribute}`]: v }}
        >
          {render(v)}
        </Specimen>
      ))}
    </div>
  )
}

function Replay({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="self-start"
      onClick={onClick}
    >
      Replay
    </Button>
  )
}

/** A workout set tile: the number, then a tick once done. */
function SetTile({ n }: { n: number }) {
  const [done, setDone] = React.useState(false)
  return (
    <button
      type="button"
      data-slot="button"
      data-done={done}
      onClick={() => setDone(!done)}
      className="flex size-12 items-center justify-center rounded-md border border-input text-base font-medium tabular-nums transition-[color,background-color,border-color,transform] duration-(--duration-press) ease-standard active:scale-[0.97] data-[done=true]:border-tone data-[done=true]:bg-tone data-[done=true]:text-on-tone"
      aria-pressed={done}
    >
      {done ? <TickIcon className="size-6" /> : n}
    </button>
  )
}

function DialogDemo({ variant }: { variant: Variant }) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button
        variant="secondary"
        className="self-start"
        onClick={() => setOpen(true)}
      >
        Open dialog
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-motion={variant}>
          <DialogTitle>Leave the watchlist?</DialogTitle>
          <DialogDescription>
            Your ratings in “Movie night” are removed. The entries stay.
          </DialogDescription>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setOpen(false)}>Leave</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function SheetDemo({ ms }: { ms: number }) {
  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button variant="secondary" className="self-start">
          Open sheet
        </Button>
      </DrawerTrigger>
      <DrawerContent
        style={{ '--duration-sheet': `calc(${ms}ms * var(--motion-scale))` }}
      >
        <DrawerHeader>
          <DrawerTitle>Interstellar</DrawerTitle>
          <DrawerDescription>Movie · 2014 · Adventure, Drama</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-2 overflow-y-auto px-4 text-sm text-muted-foreground">
          {Array.from({ length: 12 }, (_, i) => (
            <p key={i}>
              Line {i + 1} of a long entry, to scroll inside the sheet before it
              moves.
            </p>
          ))}
        </div>
        <DrawerFooter>
          <Button>Mark as watched</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}

const LIST = [
  'Interstellar',
  'Your Name.',
  'Breaking Bad',
  'Avatar: The Last Airbender',
  'A film recommended by a friend',
  'Spirited Away',
]

function ListDemo() {
  const [round, setRound] = React.useState(0)
  return (
    <>
      <ul key={round} className="flex flex-col gap-1.5">
        {LIST.map((title, i) => (
          <li
            key={title}
            className="animate-item-in rounded-md border border-border px-3 py-2 text-sm"
            style={{ '--i': i }}
          >
            {title}
          </li>
        ))}
      </ul>
      <Replay onClick={() => setRound(round + 1)} />
    </>
  )
}

function IllustrationDemo() {
  const [round, setRound] = React.useState(0)
  return (
    <>
      <PopcornIllustration key={round} className="h-40 w-full" />
      <Replay onClick={() => setRound(round + 1)} />
    </>
  )
}

function Catalogue() {
  const [tab, setTab] = React.useState('today')
  return (
    <div className="flex flex-col gap-6">
      <Group code="K1" title="Buttons in the brand and each section's tone">
        <div className="grid gap-3 lg:grid-cols-2">
          {SECTIONS.map(({ code, section }) => (
            <Specimen key={code} code={`K1 · ${code}`} data-section={section}>
              <div className="flex flex-wrap gap-2">
                <Button>Main action</Button>
                <Button variant="secondary">Soft</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="link">Link</Button>
                <Button variant="destructive">Delete</Button>
                <Button disabled>Disabled</Button>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Checkbox defaultChecked aria-label="Checked" />
                <Switch defaultChecked aria-label="On" />
                <Badge>Badge</Badge>
                <Badge variant="secondary">Soft badge</Badge>
              </div>
            </Specimen>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Press variants: hold a button to compare.
        </p>
        <Variants
          code="K1"
          attribute="press"
          notes={{
            a: 'shrinks to 97 %',
            b: 'shrinks to 94 % and darkens',
            c: 'moves down 1 px',
          }}
          render={() => (
            <div className="flex flex-wrap gap-2">
              <Button>Main action</Button>
              <Button variant="secondary">Soft</Button>
            </div>
          )}
        />
      </Group>

      <Group code="K2" title="Fields and chips">
        <div className="grid gap-3 lg:grid-cols-2">
          <Specimen code="K2·1" note="fields">
            <Input placeholder="Search by title" />
            <Input aria-invalid defaultValue="An invalid value" />
            <Textarea placeholder="A note for the members" />
          </Specimen>
          <Specimen code="K2·2" note="statuses, genres, labels">
            <div className="flex flex-wrap gap-1.5">
              {(['want', 'now', 'pause', 'done'] as const).map((s) => (
                <span
                  key={s}
                  className={`rounded-sm px-1.5 py-0.5 text-xs font-medium ${STATUS_CLASSES[s]}`}
                >
                  {s}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['Drama', 'Comedy', 'Science Fiction'].map((g) => (
                <span
                  key={g}
                  className={`rounded-sm px-1.5 py-0.5 text-xs font-medium ${GENRE_CLASSES}`}
                >
                  {g}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(LABEL_CLASSES).map(([code, classes]) => (
                <span
                  key={code}
                  className={`rounded-sm px-1.5 py-0.5 text-xs font-medium ${classes}`}
                >
                  # {code}
                </span>
              ))}
            </div>
          </Specimen>
          <Specimen code="K2·3" note="ratings 1-10">
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 10 }, (_, i) => (
                <span
                  key={i}
                  className={`flex size-8 items-center justify-center rounded-sm text-sm font-semibold tabular-nums ${ratingClasses(i + 1)}`}
                >
                  {i + 1}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 10 }, (_, i) => (
                <span
                  key={i}
                  className="flex size-8 items-center justify-center rounded-sm text-sm font-semibold tabular-nums"
                  style={{
                    background: `var(--rating-${i + 1}-container)`,
                    color: `var(--on-rating-${i + 1}-container)`,
                  }}
                >
                  {i + 1}
                </span>
              ))}
            </div>
          </Specimen>
        </div>
      </Group>

      <Group code="K3" title="A tick: the checkbox and a workout set">
        <Variants
          code="K3"
          attribute="tick"
          notes={{
            a: 'the line is drawn',
            b: 'the tick pops in',
            c: 'drawn while the box pulses',
          }}
          render={() => (
            <div
              className="flex flex-wrap items-center gap-3"
              data-section="workouts"
            >
              <Checkbox aria-label="A" />
              <Checkbox aria-label="B" />
              <SetTile n={1} />
              <SetTile n={2} />
              <SetTile n={3} />
            </div>
          )}
        />
      </Group>

      <Group code="K4" title="Switch">
        <Variants
          code="K4"
          attribute="switch"
          notes={{
            a: 'slides',
            b: 'the thumb stretches while pressed',
            c: 'slides with a small overshoot',
          }}
          render={() => (
            <div className="flex items-center gap-4">
              <Switch aria-label="Sound" />
              <Switch aria-label="Vibration" defaultChecked />
            </div>
          )}
        />
      </Group>

      <Group code="K5" title="Tabs">
        <Variants
          code="K5"
          attribute="tabs"
          notes={{
            a: 'the indicator slides',
            b: 'the chosen tab lights up in place',
            c: '',
          }}
          render={() => (
            <div className="flex flex-col gap-3" data-section="workouts">
              <Tabs value={tab} onValueChange={setTab}>
                <TabsList className="w-full">
                  <TabsTrigger value="today">Today</TabsTrigger>
                  <TabsTrigger value="programs">Programs</TabsTrigger>
                  <TabsTrigger value="calendar">Calendar</TabsTrigger>
                  <TabsTrigger value="stats">Statistics</TabsTrigger>
                </TabsList>
              </Tabs>
              <Tabs value={tab} onValueChange={setTab}>
                <TabsList variant="line" className="w-full">
                  <TabsTrigger value="today">Today</TabsTrigger>
                  <TabsTrigger value="programs">Programs</TabsTrigger>
                  <TabsTrigger value="calendar">Calendar</TabsTrigger>
                  <TabsTrigger value="stats">Statistics</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          )}
        />
      </Group>

      <Group code="K6" title="Dialog">
        <Variants
          code="K6"
          attribute="dialog"
          notes={{
            a: 'fades in and grows from 96 %',
            b: 'rises 8 px',
            c: 'only fades',
          }}
          render={(v) => <DialogDemo variant={v} />}
        />
      </Group>

      <Group code="K7" title="Sheet on a phone (swipe it down)">
        <Variants
          code="K7"
          attribute="sheet"
          notes={{ a: '320 ms (the token)', b: '500 ms (vaul’s own)', c: '' }}
          render={(v) => <SheetDemo ms={v === 'a' ? 320 : 500} />}
        />
      </Group>

      <Group code="K8" title="A list appearing">
        <Variants
          code="K8"
          attribute="list"
          notes={{
            a: 'rises and fades in, one after another',
            b: 'only fades in, slower one after another',
            c: 'all at once',
          }}
          render={() => <ListDemo />}
        />
      </Group>

      <Group code="K9" title="An illustration: the empty Watchlist">
        <Variants
          code="K9"
          attribute="illustration"
          notes={{
            a: 'the details come in one by one',
            b: 'a slow push-in, the details fade in',
            c: 'both',
          }}
          render={() => <IllustrationDemo />}
        />
      </Group>
    </div>
  )
}

export function ComponentsPage() {
  const [params, setParams] = useSearchParams()
  const { mode, setMode } = useTheme()
  const slow = params.get('slow') === '1'
  const frame = params.get('frame')

  React.useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--motion-scale', slow ? '5' : '1')
    return () => {
      root.style.removeProperty('--motion-scale')
    }
  }, [slow])

  if (frame) {
    return (
      <main className="p-4">
        <Catalogue />
      </main>
    )
  }

  const layout = params.get('layout') ?? 'both'
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    next.set(key, value)
    setParams(next)
  }
  const frameSrc = `/dev/components?frame=1${slow ? '&slow=1' : ''}`
  return (
    <div className="flex min-h-svh flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-4 text-lg">Components and motion</h1>
        <Button
          variant={slow ? 'default' : 'outline'}
          size="sm"
          onClick={() => set('slow', slow ? '0' : '1')}
        >
          Slow motion ×5
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}
        >
          Theme: {mode}
        </Button>
        <Tabs value={layout} onValueChange={(v) => set('layout', v)}>
          <TabsList>
            <TabsTrigger value="both">Phone and desktop</TabsTrigger>
            <TabsTrigger value="page">This window</TabsTrigger>
          </TabsList>
        </Tabs>
      </header>
      {layout === 'page' ? (
        <Catalogue />
      ) : (
        <div className="flex flex-1 gap-4">
          {/* oxlint-disable-next-line react/iframe-missing-sandbox -- this same page in a frame: it needs scripts and the shared theme setting */}
          <iframe
            key={`phone-${frameSrc}-${mode}`}
            title="Phone, 390 px"
            src={frameSrc}
            className="h-[calc(100svh-6rem)] w-[390px] shrink-0 rounded-xl border border-border"
          />
          {/* oxlint-disable-next-line react/iframe-missing-sandbox -- as above */}
          <iframe
            key={`desktop-${frameSrc}-${mode}`}
            title="Desktop"
            src={frameSrc}
            className="h-[calc(100svh-6rem)] min-w-0 flex-1 rounded-xl border border-border"
          />
        </div>
      )}
    </div>
  )
}
