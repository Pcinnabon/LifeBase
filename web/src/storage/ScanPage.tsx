import { Minus, Plus, Trash2 } from 'lucide-react'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router'
import {
  createStockItem,
  ErrorCode,
  findStockBarcode,
  getStockHint,
  linkStockBarcode,
  useGetStockItem,
  usePutAwayScanned,
} from '@/api/generated'
import { hasCode } from '@/api/http'
import { useCurrentUser } from '@/auth/session'
import { Block, RowButton } from '@/components/Block'
import { Field } from '@/components/Field'
import { PageLoading } from '@/components/PageLoading'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { openedFrom, openerOf, useLeaveTo } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { expenses } from '@/sections'
import { pastDayText } from '@/workouts/format'
import { OVERVIEW } from './addresses'
import { amountText } from './amounts'
import { CodeCamera } from './CodeCamera'
import { usualPack, type RowAnswer } from './receiptAnswers'
import { RowSheet } from './RowSheet'
import { ScannedSheet } from './ScannedSheet'
import {
  keepScanned,
  lineOf,
  readScanned,
  toAdd,
  withLine,
  type Scanned,
} from './scanned'
import { InnerPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'

const isReceipt = (code: string) => /^https?:/i.test(code)

/** For a purchase without a receipt: package after package in front of the camera, then
 * everything goes into the storage at once. With `?item=` it ties one code to an item. */
export function ScanPage() {
  const { t } = useTranslation('storage')
  const [params] = useSearchParams()
  const itemId = params.get('item')
  const back = openerOf(useLocation(), OVERVIEW)
  return (
    <InnerPage
      title={t(itemId ? 'scan.linkTitle' : 'scan.title')}
      back={back}
      offline={itemId ? undefined : t('scan.offline')}
    >
      {itemId ? <LinkOne itemId={itemId} back={back} /> : <Many back={back} />}
    </InnerPage>
  )
}

/** Three ways to give a code: the camera, a photo, the digits. */
function Codes({
  paused,
  pending,
  problem,
  onCode,
}: {
  paused: boolean
  pending: boolean
  /** The last code was not found out. */
  problem: unknown
  onCode: (code: string) => void
}) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('storage')
  const file = useRef<HTMLInputElement>(null)
  const [typing, setTyping] = useState(false)
  const [digits, setDigits] = useState('')
  const [noCode, setNoCode] = useState(false)
  const error = noCode
    ? t('scan.noCode')
    : problem
      ? errorMessage(common, problem)
      : null
  // Wrong digits are corrected where they are typed.
  const isMistyped =
    typing && hasCode(problem, ErrorCode.storage_barcode_invalid)
  const readPhoto = async (photo: File) => {
    const { scanPhoto } = await import('./scanCode')
    const code = await scanPhoto(photo)
    setNoCode(code === null)
    if (code !== null) onCode(code)
  }
  return (
    <Block>
      <CodeCamera
        paused={paused}
        onCode={(code) => {
          setNoCode(false)
          onCode(code)
        }}
      />
      <input
        ref={file}
        type="file"
        hidden
        accept="image/*"
        aria-label={t('scan.photo')}
        onChange={({ target }) => {
          const [photo] = target.files ?? []
          target.value = ''
          if (photo) void readPhoto(photo)
        }}
      />
      {error && !isMistyped ? (
        <p role="alert" className="text-sm/5 text-destructive">
          {error}
        </p>
      ) : null}
      {typing ? (
        <form
          noValidate
          className="flex items-start gap-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            if (!digits.trim() || pending) return
            setNoCode(false)
            onCode(digits.trim())
          }}
        >
          <Field
            className="flex-1"
            label={t('scan.digits')}
            value={digits}
            error={isMistyped ? error : undefined}
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="done"
            autoFocus
            onChange={({ target }) => setDigits(target.value)}
          />
          <Button
            type="submit"
            className="mt-3"
            pending={pending}
            disabled={!digits.trim()}
          >
            {t('scan.find')}
          </Button>
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-2 md:flex">
          <Button variant="secondary" onClick={() => file.current?.click()}>
            {t('scan.photo')}
          </Button>
          <Button variant="secondary" onClick={() => setTyping(true)}>
            {t('scan.type')}
          </Button>
        </div>
      )}
    </Block>
  )
}

/** Looks codes up one at a time, in the order they were seen. */
function useLookUp(onFound: (code: string) => Promise<void>) {
  const [waiting, setWaiting] = useState(0)
  const [problem, setProblem] = useState<unknown>(null)
  const queue = useRef(Promise.resolve())
  const lookUp = (code: string) => {
    setProblem(null)
    setWaiting((count) => count + 1)
    queue.current = queue.current
      .then(() => onFound(code))
      .catch(setProblem)
      .finally(() => setWaiting((count) => count - 1))
  }
  return { lookUp, problem, pending: waiting > 0 }
}

/** What the member says a code is: the item is made when it is new, and remembered. */
async function learn(code: string, answer: RowAnswer) {
  const { choice, item, pack } = answer
  const id =
    choice === 'known' && item
      ? item.id
      : (
          await createStockItem({
            name: answer.name.trim(),
            unit: answer.unit,
            category_id: answer.categoryId,
            shelf_days: answer.shelfDays,
            pack: answer.unit ? pack : null,
          })
        ).id
  return linkStockBarcode(code, { item_id: id, pack })
}

/** A new code as an answer to start from. */
async function firstAnswer(name: string | null): Promise<RowAnswer> {
  const hint = name ? await getStockHint({ name }) : null
  const unit = hint ? hint.unit : 'pcs'
  return {
    choice: 'new',
    item: null,
    name: name ?? '',
    unit,
    pack: usualPack(unit),
    categoryId: hint?.category_id ?? null,
    shelfDays: hint?.shelf_days ?? null,
    remember: true,
  }
}

interface Asked {
  code: string
  times: number
  answer: RowAnswer
}

/** The window for a code nobody knows. */
function AskSheet({
  asked,
  onLearned,
  onClose,
}: {
  asked: Asked
  onLearned: (line: Scanned) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const refresh = useRefreshStorage()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  return (
    <RowSheet
      code={asked.code}
      title={asked.answer.name}
      quantity={asked.times}
      answer={asked.answer}
      saving={saving}
      error={error}
      onSave={(answer) => {
        setSaving(true)
        setError(null)
        learn(asked.code, answer)
          .then((found) => {
            onLearned(lineOf(found, asked.times))
            return refresh()
          })
          .catch((problem: unknown) => {
            setSaving(false)
            setError(errorMessage(t, problem))
          })
      }}
      onClose={onClose}
    />
  )
}

function Many({ back }: { back: string }) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const leaveTo = useLeaveTo()
  const location = useLocation()
  const { enabled_sections: enabled } = useCurrentUser()
  const [lines, setLines] = useState(readScanned)
  const [asked, setAsked] = useState<Asked | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<string | null>(null)
  useEffect(() => keepScanned(lines), [lines])
  const { lookUp, problem, pending } = useLookUp(async (code) => {
    const found = await findStockBarcode(code)
    setLines((now) => withLine(now, lineOf(found)))
    navigator.vibrate?.(60)
  })
  // A receipt may have come since the list was left.
  useEffect(() => {
    for (const { code, item } of readScanned()) {
      if (!item) continue
      findStockBarcode(code)
        .then(({ received, received_on: receivedOn }) =>
          setLines((now) =>
            now.map((one) =>
              one.item?.id === item.id
                ? { ...one, received: received ?? 0, receivedOn }
                : one,
            ),
          ),
        )
        // The list still works without it.
        .catch(() => undefined)
    }
  }, [])
  const known = lines.filter(({ item }) => item !== null)
  const unknown = lines.length - known.length
  const ready = known.filter((line) => !line.item?.unit || toAdd(line) > 0)
  const put = usePutAwayScanned({
    mutation: {
      onSuccess: ({ items }) => {
        showToast({
          text: s('scan.added', { count: items }),
          section: 'storage',
        })
        const left = lines.filter(({ item }) => item === null)
        setLines(left)
        keepScanned(left)
        if (left.length === 0) leaveTo(back)
        return refresh()
      },
    },
  })
  const ask = async ({ code, times, name }: Scanned) =>
    setAsked({ code, times, answer: await firstAnswer(name) })
  const change = (code: string, changes: Partial<Scanned>) =>
    setLines(
      lines.map((one) => (one.code === code ? { ...one, ...changes } : one)),
    )
  const remove = (code: string) =>
    setLines(lines.filter((one) => one.code !== code))
  const chosen = lines.find(({ code }) => code === open)
  return (
    <>
      <Codes
        paused={
          asked !== null || chosen !== undefined || put.isPending || !online
        }
        pending={pending}
        problem={problem}
        onCode={(code) => (isReceipt(code) ? setReceipt(code) : lookUp(code))}
      />
      {receipt && enabled.includes('expenses') ? (
        <section
          role="status"
          className="grid gap-3 rounded-xl bg-tone-container px-4 py-4 text-on-tone-container md:px-7"
        >
          <p className="font-semibold">
            {s('scan.receipt')}
            <small className="mt-0.5 block text-sm/5 font-normal">
              {s('scan.receiptText')}
            </small>
          </p>
          <Button asChild>
            <Link
              to={`${expenses.path}/add`}
              state={{ ...openedFrom(location), receipt }}
            >
              {s('home.receipt')}
            </Link>
          </Button>
        </section>
      ) : null}
      {lines.length > 0 ? (
        <Block
          rows
          title={s('scan.list')}
          actions={
            <>
              {unknown > 0 ? (
                <p className="w-full text-sm/5 text-muted-foreground">
                  {s('scan.unknownLeft', { count: unknown })}
                </p>
              ) : null}
              {put.error ? (
                <p role="alert" className="w-full text-sm text-destructive">
                  {errorMessage(t, put.error)}
                </p>
              ) : null}
              <Button
                disabled={!online || ready.length === 0}
                pending={put.isPending}
                onClick={() =>
                  put.mutate({
                    data: {
                      lines: ready.map((line) => ({
                        item_id: line.item!.id,
                        amount: line.item!.unit ? toAdd(line) : null,
                        pack: line.item!.unit ? line.pack : null,
                        expires_on: line.expiresOn,
                      })),
                    },
                  })
                }
              >
                {s('scan.put', { count: ready.length })}
              </Button>
            </>
          }
        >
          {lines.map((line) =>
            line.item ? (
              <Known
                key={line.code}
                line={line}
                onOpen={() => setOpen(line.code)}
                onTotal={(total) => change(line.code, { total })}
                onRemove={() => remove(line.code)}
              />
            ) : (
              <div key={line.code} className="flex items-center gap-2">
                <RowButton
                  className="min-w-0 flex-1"
                  title={line.name ?? s('scan.unknown')}
                  detail={line.code}
                  value={
                    <span className="font-semibold text-on-tone-container">
                      {s('scan.fill')}
                    </span>
                  }
                  end={null}
                  aria-haspopup="dialog"
                  onClick={() => void ask(line)}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="-mr-3"
                  aria-label={s('scan.remove', { name: line.code })}
                  onClick={() => remove(line.code)}
                >
                  <Trash2 />
                </Button>
              </div>
            ),
          )}
        </Block>
      ) : null}
      <p role="status" className="sr-only">
        {lines[0]?.item
          ? `${lines[0].item.name}, ${lineText(lines[0], s, i18n.language)}`
          : (lines[0]?.code ?? '')}
      </p>
      {asked ? (
        <AskSheet
          asked={asked}
          onLearned={(line) => {
            setLines((now) =>
              withLine(
                now.filter(({ code }) => code !== asked.code),
                line,
              ),
            )
            setAsked(null)
          }}
          onClose={() => setAsked(null)}
        />
      ) : null}
      {chosen?.item ? (
        <ScannedSheet
          line={chosen}
          onSave={(changes) => {
            change(chosen.code, changes)
            setOpen(null)
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  )
}

function lineText(
  line: Scanned,
  s: ReturnType<typeof useTranslation<'storage'>>['t'],
  language: string,
): string {
  const unit = line.item?.unit
  if (!unit) return s('level.enough')
  return amountText(toAdd(line), unit, s, language)
}

/** What will be added and how much of it; a tap says it exactly. */
function Known({
  line,
  onOpen,
  onTotal,
  onRemove,
}: {
  line: Scanned
  onOpen: () => void
  onTotal: (total: number) => void
  onRemove: () => void
}) {
  const { t, i18n } = useTranslation('storage')
  const { item, pack, total, received, receivedOn, expiresOn } = line
  if (!item) return null
  const isLast = toAdd(line) <= pack
  const day = (date: string) =>
    pastDayText(date, new Date().toLocaleDateString('sv'), i18n.language)
  const count = toAdd(line) / pack
  const isMany = item.unit !== 'pcs' && Number.isInteger(count) && count > 1
  const details = [
    line.weight !== null && item.unit === 'g' && pack === line.weight
      ? t('scan.weighed')
      : null,
    item.unit && isMany
      ? t('pack.left', {
          count,
          size: amountText(pack, item.unit, t, i18n.language),
        })
      : null,
    received > 0 && receivedOn
      ? t('scan.received', {
          amount: item.unit
            ? amountText(received, item.unit, t, i18n.language)
            : '',
          day: day(receivedOn),
        })
      : null,
    expiresOn ? t('sheet.until', { day: day(expiresOn) }) : null,
  ].filter(Boolean)
  return (
    <div className="flex items-center gap-1">
      <RowButton
        className="min-w-0 flex-1"
        title={item.name}
        detail={details.join(' · ')}
        value={
          <b className="text-base font-semibold text-foreground">
            {lineText(line, t, i18n.language)}
          </b>
        }
        end={null}
        aria-haspopup="dialog"
        onClick={onOpen}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label={t(isLast ? 'scan.remove' : 'scan.fewer', {
          name: item.name,
        })}
        onClick={() => (isLast ? onRemove() : onTotal(total - pack))}
      >
        {isLast ? <Trash2 /> : <Minus />}
      </Button>
      {item.unit ? (
        <Button
          variant="ghost"
          size="icon"
          className="-mr-3"
          aria-label={t('scan.more', { name: item.name })}
          onClick={() => onTotal(Math.max(total, received) + pack)}
        >
          <Plus />
        </Button>
      ) : null}
    </div>
  )
}

/** A code for an item that is known already, from its card. */
function LinkOne({ itemId, back }: { itemId: string; back: string }) {
  const { t } = useTranslation('storage')
  const leaveTo = useLeaveTo()
  const online = useOnline()
  const { data: item } = useGetStockItem(itemId)
  const [asked, setAsked] = useState<Asked | null>(null)
  const [isLinked, setIsLinked] = useState(false)
  const leave = useEffectEvent(() => {
    showToast({ text: t('scan.linked'), section: 'storage' })
    leaveTo(back)
  })
  // Only once the window is gone: an open one keeps the member on the page.
  useEffect(() => {
    if (isLinked) leave()
  }, [isLinked])
  const { lookUp, problem, pending } = useLookUp(async (code) => {
    // Refuses what is not a code of goods.
    const found = await findStockBarcode(code)
    if (!item) return
    navigator.vibrate?.(60)
    setAsked({
      code: found.code,
      times: 1,
      answer: {
        ...(await firstAnswer(null)),
        choice: 'known',
        item,
        pack: item.pack ?? 1,
      },
    })
  })
  if (!item) return <PageLoading shape="rows" />
  return (
    <>
      <Block>
        <p>{t('scan.linkText', { name: item.name })}</p>
      </Block>
      <Codes
        paused={asked !== null || !online}
        pending={pending}
        problem={problem}
        onCode={(code) => {
          if (!isReceipt(code)) lookUp(code)
        }}
      />
      {asked ? (
        <AskSheet
          asked={asked}
          onLearned={() => {
            setAsked(null)
            setIsLinked(true)
          }}
          onClose={() => setAsked(null)}
        />
      ) : null}
    </>
  )
}
