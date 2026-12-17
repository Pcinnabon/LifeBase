import * as React from 'react'
import { SearchIcon } from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { TickIcon } from '@/components/TickIcon'
import { RatingPicker } from '@/watchlist/entries/RatingPicker'
import { PopcornIllustration } from '@/illustrations/Popcorn'
import { useTheme } from '@/theme/useTheme'
import './fieldHover.css'
import {
  GENRE_CLASSES,
  LABEL_CLASSES,
  STATUS_CLASSES,
  ratingClasses,
} from '@/watchlist/entries/colors'

/*
 * The base components with made-up content, for design reviews (development only; the
 * route exists only in `npm run dev`). Every specimen has a code (K1, K3, ...) that
 * review comments refer to. A slider scales every duration, to judge the speed of
 * motion. Step 9.5 turns this into the published showcase.
 * Text here is a developer tool's, not product UI, so it is not translated.
 */

const SECTIONS = [
  { code: 'brand', section: undefined },
  { code: 'watchlist', section: 'watchlist' },
  { code: 'workouts', section: 'workouts' },
  { code: 'health', section: 'health' },
] as const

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

/** A workout set tile: the number gives way to a drawn tick once the set is done. */
function SetTile({ n }: { n: number }) {
  const [done, setDone] = React.useState(false)
  return (
    <button
      type="button"
      data-slot="button"
      data-done={done}
      onClick={() => setDone(!done)}
      className="group/set grid size-12 place-items-center rounded-md border border-input text-base font-medium tabular-nums transition-[color,background-color,border-color,scale] duration-(--duration-press) ease-standard active:scale-[0.95] data-[done=true]:border-tone data-[done=true]:bg-tone data-[done=true]:text-on-tone"
      aria-pressed={done}
    >
      <span className="col-start-1 row-start-1 transition-[opacity,scale] duration-(--duration-fast) ease-standard group-data-[done=true]/set:scale-50 group-data-[done=true]/set:opacity-0">
        {n}
      </span>
      <TickIcon drawn={done} className="col-start-1 row-start-1 size-6" />
    </button>
  )
}

function DialogDemo() {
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
        <DialogContent>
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

function SheetDemo() {
  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button variant="secondary" className="self-start">
          Open sheet
        </Button>
      </DrawerTrigger>
      <DrawerContent>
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

/** A small form: a labelled field, a search, a choice, a note and an error. */
function Fields() {
  const id = React.useId()
  // Red only once the member typed something wrong, never before.
  const [weight, setWeight] = React.useState('72.4')
  const invalid =
    weight.trim() !== '' && !(Number(weight.replace(',', '.')) > 0)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`}>Display name</Label>
        <Input id={`${id}-name`} defaultValue="Alex" />
      </div>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Search"
          placeholder="Search by title"
          className="pl-8"
        />
      </div>
      <NativeSelect aria-label="Kind" defaultValue="movie">
        <NativeSelectOption value="movie">Movie</NativeSelectOption>
        <NativeSelectOption value="series">Series</NativeSelectOption>
      </NativeSelect>
      <Textarea aria-label="Note" placeholder="A note for the members" />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-weight`}>Body weight, kg</Label>
        <Input
          id={`${id}-weight`}
          inputMode="decimal"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-weight-error` : undefined}
        />
        {invalid && (
          <p id={`${id}-weight-error`} className="text-xs text-destructive">
            Enter a weight above zero.
          </p>
        )}
      </div>
    </div>
  )
}

function RatingDemo({ tint }: { tint: 'chosen' | 'own' }) {
  const [value, setValue] = React.useState<number | null>(null)
  return (
    <div data-section="watchlist">
      <RatingPicker
        value={value}
        onChange={setValue}
        label="Your rating"
        tint={tint}
      />
    </div>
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
        <Specimen
          code="K1"
          note="hold a button: it shrinks to 95 % and darkens"
        >
          <div className="flex flex-wrap gap-2">
            <Button>Main action</Button>
            <Button variant="secondary">Soft</Button>
          </div>
        </Specimen>
      </Group>

      <Group code="K2" title="Fields and chips">
        <div className="grid gap-3 lg:grid-cols-2">
          <Specimen
            code="K2·1"
            note="filled, a line along the bottom; type 0 or less for an error"
          >
            <Fields />
          </Specimen>
          <Specimen
            code="K2·2"
            note="to compare: hover fills the field light green"
            data-v-hover="fill"
          >
            <Fields />
          </Specimen>
          <Specimen code="K2·3" note="statuses, genres, labels">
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
          <Specimen code="K2·4" note="ratings 1-10">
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
        <Specimen code="K3" note="the tick is drawn and taken back">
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
        </Specimen>
      </Group>

      <Group code="K4" title="Switch">
        <Specimen code="K4" note="the thumb slides">
          <div className="flex items-center gap-4">
            <Switch aria-label="Sound" />
            <Switch aria-label="Vibration" defaultChecked />
          </div>
        </Specimen>
      </Group>

      <Group code="K5" title="Tabs">
        <Specimen code="K5" note="the indicator slides">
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
        </Specimen>
      </Group>

      <Group code="K6" title="Dialog">
        <Specimen code="K6" note="fades in and grows from 96 %">
          <DialogDemo />
        </Specimen>
      </Group>

      <Group code="K7" title="Sheet on a phone (swipe it down)">
        <Specimen code="K7" note="320 ms, swipe it down on a phone">
          <SheetDemo />
        </Specimen>
      </Group>

      <Group code="K8" title="A list appearing">
        <Specimen code="K8" note="rises and fades in, one after another">
          <ListDemo />
        </Specimen>
      </Group>

      <Group code="K9" title="An illustration: the empty Watchlist">
        <Specimen code="K9" note="a slow push-in, the details fade in">
          <IllustrationDemo />
        </Specimen>
      </Group>

      <Group code="K10" title="Rating an entry">
        <div className="grid gap-3 lg:grid-cols-2">
          <Specimen code="K10·A" note="lit in the chosen rating's colour">
            <RatingDemo tint="chosen" />
          </Specimen>
          <Specimen code="K10·B" note="each lit in its own colour">
            <RatingDemo tint="own" />
          </Specimen>
        </div>
      </Group>
    </div>
  )
}

/** Every duration times this factor: --motion-scale on the page and in both frames. */
function useMotionScale(
  scale: number,
  frames: React.RefObject<HTMLIFrameElement | null>[],
) {
  React.useEffect(() => {
    const roots = [
      document.documentElement,
      ...frames.map((f) => f.current?.contentDocument?.documentElement),
    ]
    for (const root of roots) {
      root?.style.setProperty('--motion-scale', String(scale))
    }
  })
  React.useEffect(
    () => () => {
      document.documentElement.style.removeProperty('--motion-scale')
    },
    [],
  )
}

export function ComponentsPage() {
  const [params, setParams] = useSearchParams()
  const { mode, setMode } = useTheme()
  const scale = Number(params.get('scale') ?? '1') || 1
  const frame = params.get('frame')
  const phone = React.useRef<HTMLIFrameElement>(null)
  const desktop = React.useRef<HTMLIFrameElement>(null)
  useMotionScale(scale, [phone, desktop])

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
    setParams(next, { replace: true })
  }
  const frameSrc = '/dev/components?frame=1'
  const onFrameLoad = (event: React.SyntheticEvent<HTMLIFrameElement>) =>
    event.currentTarget.contentDocument?.documentElement.style.setProperty(
      '--motion-scale',
      String(scale),
    )
  return (
    <div className="flex min-h-svh flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-4 text-lg">Components and motion</h1>
        <label className="flex items-center gap-2 text-sm">
          Durations ×
          <input
            type="range"
            min={0.5}
            max={3}
            step={0.1}
            value={scale}
            onChange={(e) => set('scale', e.target.value)}
            className="w-40 accent-on-primary-container"
          />
          <span className="w-8 font-semibold tabular-nums">
            {scale.toFixed(1)}
          </span>
        </label>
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
            key={`phone-${mode}`}
            ref={phone}
            onLoad={onFrameLoad}
            title="Phone, 390 px"
            src={frameSrc}
            className="h-[calc(100svh-6rem)] w-[390px] shrink-0 rounded-xl border border-border"
          />
          {/* oxlint-disable-next-line react/iframe-missing-sandbox -- as above */}
          <iframe
            key={`desktop-${mode}`}
            ref={desktop}
            onLoad={onFrameLoad}
            title="Desktop"
            src={frameSrc}
            className="h-[calc(100svh-6rem)] min-w-0 flex-1 rounded-xl border border-border"
          />
        </div>
      )}
    </div>
  )
}
