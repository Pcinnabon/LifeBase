import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

/** Whether the answer is also for everything that comes later. */
export function Remember({
  title,
  text,
  checked,
  onChange,
}: {
  title?: string
  /** What will happen. */
  text: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const { t } = useTranslation('expenses')
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-base font-medium">
          {title ?? t('fields.remember')}
        </Label>
        <p id={`${id}-text`} className="text-sm/5 text-muted-foreground">
          {text}
        </p>
      </div>
      <Switch
        id={id}
        size="lg"
        aria-describedby={`${id}-text`}
        checked={checked}
        onCheckedChange={onChange}
        className="mr-1"
      />
    </div>
  )
}
