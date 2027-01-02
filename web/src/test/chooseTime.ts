import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

/** Sets a time field (TimeField.tsx) to "HH:MM" through its window. */
export async function chooseTime(
  events: UserEvent,
  field: HTMLElement,
  time: string,
) {
  await events.click(field)
  const [hour, minute] = time.split(':')
  const turn = (wheel: string, name: string) =>
    events.click(
      within(screen.getByRole('listbox', { name: wheel })).getByText(name),
    )
  await turn('Hours', hour)
  await turn('Minutes', minute)
  await events.click(screen.getByRole('button', { name: 'Done' }))
}
