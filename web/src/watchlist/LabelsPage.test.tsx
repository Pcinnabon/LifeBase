import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { demoLabel, demoTitle } from '@/test/fakeTitles'
import { demoWatchlist } from '@/test/fakeWatchlists'
import { bodies, openWatchlist } from '@/test/openWatchlist'

const list = demoWatchlist('Movie night', { my_role: 'member' })

async function openLabels() {
  const cinema = demoLabel(list.id, 'Cinema', { color: 'blue' })
  const page = openWatchlist(`/watchlist/${list.id}/labels`, [list], {
    titles: [demoTitle(list.id, 'Demo Film', { labels: [cinema] })],
    labels: [cinema],
  })
  await screen.findByRole('button', { name: /Cinema/ })
  return page
}

const LABELS = /label/
const openedWindow = async (name: string) =>
  within(await screen.findByRole('dialog', { name }))

describe('the labels of a watchlist', () => {
  it('adds one in a colour', async () => {
    const { calls, events } = await openLabels()
    await events.click(screen.getByRole('button', { name: 'Add label' }))
    const form = await openedWindow('New label')
    expect(form.getByLabelText('Name')).toHaveFocus()
    expect(form.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.type(form.getByLabelText('Name'), 'Weekend')
    await events.click(form.getByRole('radio', { name: 'Green' }))
    await events.click(form.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByRole('button', { name: /Weekend/ }),
    ).toHaveTextContent('0 titles')
    expect(bodies(calls, 'POST', LABELS)).toEqual([
      { name: 'Weekend', color: 'green' },
    ])
  })

  it('renames and recolours one', async () => {
    const { calls, events } = await openLabels()
    const row = screen.getByRole('button', { name: /Cinema/ })
    expect(row).toHaveTextContent('1 title')
    await events.click(row)
    const form = await openedWindow('Edit label')
    const name = form.getByLabelText('Name')
    expect(name).toHaveValue('Cinema')
    expect(name).not.toHaveFocus()
    expect(form.getByRole('radio', { name: 'Blue' })).toBeChecked()
    await events.clear(name)
    await events.type(name, 'Big screen')
    await events.click(form.getByRole('radio', { name: 'Pink' }))
    await events.click(form.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByRole('button', { name: /Big screen/ }),
    ).toBeVisible()
    expect(bodies(calls, 'PATCH', LABELS)).toEqual([
      { name: 'Big screen', color: 'pink' },
    ])
  })

  it('closes without a change', async () => {
    const { calls, events } = await openLabels()
    await events.click(screen.getByRole('button', { name: /Cinema/ }))
    const form = await openedWindow('Edit label')
    await events.type(form.getByLabelText('Name'), ' and popcorn')
    expect(
      form.queryByRole('button', { name: 'Cancel' }),
    ).not.toBeInTheDocument()
    await events.click(form.getByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('button', { name: /Cinema/ })).toBeVisible()
    expect(bodies(calls, 'PATCH', LABELS)).toEqual([])
  })

  it('refuses a name the list already has', async () => {
    const { events } = await openLabels()
    await events.click(screen.getByRole('button', { name: 'Add label' }))
    const form = await openedWindow('New label')
    await events.type(form.getByLabelText('Name'), 'Cinema')
    await events.click(form.getByRole('button', { name: 'Save' }))
    expect(
      await form.findByText('This list already has a label with this name.'),
    ).toBeVisible()
  })

  it('deletes one after saying where it is used', async () => {
    const { calls, events } = await openLabels()
    await events.click(screen.getByRole('button', { name: /Cinema/ }))
    const form = await openedWindow('Edit label')
    await events.click(form.getByRole('button', { name: 'Delete' }))
    const question = within(await screen.findByRole('alertdialog'))
    expect(question.getByText(/from 1 title\. The title stays/)).toBeVisible()
    await events.click(question.getByRole('button', { name: 'Delete' }))
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /Cinema/ }),
      ).not.toBeInTheDocument(),
    )
    expect(screen.getByText(/Mark titles your own way/)).toBeVisible()
    expect(bodies(calls, 'DELETE', LABELS)).toHaveLength(1)
  })
})
