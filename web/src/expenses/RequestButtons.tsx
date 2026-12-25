import { Download } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CopyButton } from '@/components/CopyButton'
import { NoteField } from '@/components/NoteField'
import { Button } from '@/components/ui/button'
import { downloadText } from '@/lib/download'

/** The request for an assistant, out as a text or a file; selectable by hand where the
 * browser does not copy. */
export function RequestButtons({
  request,
  fileName,
  sent,
  onSent,
}: {
  request: string
  fileName: string
  /** It is out already: another button of the page is the main one now. */
  sent: boolean
  onSent: () => void
}) {
  const { t: s } = useTranslation('expenses')
  const [refused, setRefused] = useState(false)
  return (
    <>
      <CopyButton
        variant={sent ? 'secondary' : 'default'}
        text={request}
        label={s('assistant.copy')}
        copied={s('assistant.copied')}
        onCopied={() => {
          onSent()
          setRefused(false)
        }}
        onFailed={() => setRefused(true)}
      />
      <Button
        variant="secondary"
        onClick={() => {
          downloadText(fileName, request, 'text/plain')
          onSent()
        }}
      >
        <Download />
        {s('assistant.download')}
      </Button>
      {refused ? (
        <div className="grid w-full gap-2">
          <p role="alert" className="text-sm text-destructive">
            {s('assistant.copyFailed')}
          </p>
          <NoteField
            readOnly
            label={s('assistant.requestLabel')}
            value={request}
            spellCheck={false}
            className="max-h-60 min-h-28 pt-7 pb-3"
            onFocus={({ target }) => target.select()}
          />
        </div>
      ) : null}
    </>
  )
}
