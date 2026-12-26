import { useId } from 'react'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

/** Whether the answer is also for everything that comes later. */
export function Remember({
  label,
  text,
  checked,
  onChange,
}: {
  label: string
  /** What will happen. */
  text: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-base font-medium">
          {label}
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
