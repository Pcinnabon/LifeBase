import { Check, Copy } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { Button } from '@/components/ui/button'

/** Copies a text and says so on the button itself. */
export function CopyButton({
  text,
  label,
  copied: done,
  onCopied,
  onFailed,
  ...props
}: Omit<ComponentProps<typeof Button>, 'onClick' | 'children'> & {
  text: string
  label: string
  /** The word on the button after copying. */
  copied: string
  onCopied?: () => void
  /** The browser refused: the page offers another way. */
  onFailed?: () => void
}) {
  const [copied, setCopied] = useState<string | null>(null)
  // Another text (the program was changed meanwhile) can be copied again.
  const isDone = copied === text
  return (
    <Button
      {...props}
      onClick={() => {
        // Without HTTPS a browser has no clipboard at all: that is a refusal too.
        const copying = async () => navigator.clipboard.writeText(text)
        copying().then(
          () => {
            setCopied(text)
            onCopied?.()
          },
          () => onFailed?.(),
        )
      }}
    >
      {isDone ? <Check /> : <Copy />}
      {isDone ? done : label}
    </Button>
  )
}
