import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Block } from '@/components/Block'
import { CopyButton } from '@/components/CopyButton'
import { Field } from '@/components/Field'
import { Step } from '@/components/Step'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/pwa/online'
import { TEXT } from './look'

/** Two ways to connect an assistant: by the address of LifeBase, and by a key. */
export function Ways({
  address,
  onKey,
}: {
  address: string
  /** Opens the sheet of a new key (NewKeySheet.tsx). */
  onKey: () => void
}) {
  const { t: s } = useTranslation('assistants')
  const online = useOnline()
  return (
    <>
      <Block title={s('link.title')}>
        <p className={TEXT}>{s('link.text')}</p>
        <ol className="grid gap-4">
          <Step number={1} title={s('link.step1')}>
            <CopyLine address={address} />
          </Step>
          <Step number={2} title={s('link.step2')} text={s('link.step2Text')} />
          <Step number={3} title={s('link.step3')} text={s('link.step3Text')} />
        </ol>
        <p className="text-sm/5 text-muted-foreground">{s('link.which')}</p>
      </Block>
      <Block title={s('key.title')}>
        <p className={TEXT}>{s('key.text')}</p>
        <Button
          variant="secondary"
          className="md:min-w-44 md:justify-self-start"
          disabled={!online}
          onClick={onKey}
        >
          {s('key.create')}
        </Button>
      </Block>
    </>
  )
}

/** The address and copying it; when the browser refuses, it can be selected by hand. */
function CopyLine({ address }: { address: string }) {
  const { t: s } = useTranslation('assistants')
  const [failed, setFailed] = useState(false)
  return (
    <Field
      readOnly
      className="w-full"
      inputClassName="pr-12"
      label={s('link.address')}
      value={address}
      error={failed ? s('copyFailed') : undefined}
      onFocus={(event) => event.target.select()}
    >
      <CopyButton
        variant="ghost"
        size="icon"
        className="absolute right-0 bottom-1"
        text={address}
        label={s('link.copy')}
        copied={s('copied')}
        onCopied={() => setFailed(false)}
        onFailed={() => setFailed(true)}
      />
    </Field>
  )
}
