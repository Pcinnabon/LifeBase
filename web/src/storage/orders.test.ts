import { describe, expect, it } from 'vitest'
import { hostOf, linkOf } from './orders'

describe('the link of an order', () => {
  it('is taken the way people paste it', () => {
    expect(linkOf(' shop.example.test/lamp ')).toBe(
      'https://shop.example.test/lamp',
    )
    expect(linkOf('http://shop.example.test')).toBe('http://shop.example.test')
  })

  it('is only a web address', () => {
    for (const text of [
      '',
      'a lamp',
      'lamp',
      'javascript:alert(1)',
      'file:///a.b',
    ])
      expect(linkOf(text), text).toBeNull()
  })

  it('says the shop', () => {
    expect(hostOf('https://www.shop.example.test/lamp?id=1')).toBe(
      'shop.example.test',
    )
    expect(hostOf(null)).toBeNull()
  })
})
