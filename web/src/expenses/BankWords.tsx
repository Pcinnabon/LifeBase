import { useTranslation } from 'react-i18next'

/** What the bank has printed about an operation, whole: the payee, the purpose and the
 * rest each on a line of its own ("Payee: Anna K."). */
export function BankWords({ text }: { text: string }) {
  const { t } = useTranslation('expenses')
  const lines = linesOf(text)
  if (lines.length < 2) {
    return (
      <p className="text-sm/5 wrap-anywhere text-muted-foreground">
        {t('questions.bank', { text })}
      </p>
    )
  }
  return (
    <div className="grid gap-1 text-sm/5 wrap-anywhere">
      <p className="text-muted-foreground">{t('questions.bankWords')}</p>
      <dl className="grid gap-1">
        {lines.map(([name, value], index) => (
          <div key={index}>
            {name ? (
              <dt className="inline text-muted-foreground">{name} </dt>
            ) : null}
            <dd className="inline">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** A capital word with a colon begins a line; one without a value stays with the next. */
function linesOf(text: string): [name: string, value: string][] {
  const lines: [string, string][] = []
  for (const part of text.split(/\s+(?=\p{Lu}[\p{L}_]*:)/u)) {
    const [, name = '', value] = /^(\p{Lu}[\p{L}_]*:)?\s*(.*)$/su.exec(part)!
    const last = lines.at(-1)
    if (last && !last[1])
      lines[lines.length - 1] = [`${last[0]} ${name}`, value]
    else lines.push([name, value])
  }
  return lines
}
