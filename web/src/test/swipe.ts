import { createEvent, fireEvent } from '@testing-library/react'

/** A finger that goes through the points `[x, y]`, one every `every` milliseconds. */
export function swipe(
  target: Element,
  points: readonly (readonly [number, number])[],
  every = 100,
) {
  const send = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    index: number,
    time: number,
  ) => {
    const [clientX, clientY] = points[index]
    const touch = { clientX, clientY }
    const event = createEvent[type](target, {
      touches: type === 'touchEnd' ? [] : [touch],
      changedTouches: [touch],
    })
    Object.defineProperty(event, 'timeStamp', { value: time })
    fireEvent(target, event)
  }
  send('touchStart', 0, 0)
  for (let index = 1; index < points.length; index++) {
    send('touchMove', index, index * every)
  }
  return {
    end: () => send('touchEnd', points.length - 1, points.length * every),
  }
}
