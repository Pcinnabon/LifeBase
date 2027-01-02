import { useTranslation } from 'react-i18next'
import { Remember } from '@/components/Remember'
import { TEXT } from './look'

/** The one consent: the assistant can do whatever the member can, or nothing at all. What it
 * asks about first and what it never sees stand right under the switch. */
export function Everything({
  allowed,
  onChange,
}: {
  allowed: boolean
  onChange: (allowed: boolean) => void
}) {
  const { t: s } = useTranslation('assistants')
  return (
    <>
      <Remember
        label={s('may.title')}
        text={s('may.text')}
        checked={allowed}
        onChange={onChange}
      />
      <div className={`grid gap-2 ${TEXT}`}>
        <p>{s('may.asks')}</p>
        <p>{s('may.closed')}</p>
      </div>
    </>
  )
}
