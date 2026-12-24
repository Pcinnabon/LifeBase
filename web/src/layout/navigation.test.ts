import { describe, expect, it } from 'vitest'
import { enabledSections, SECTIONS } from '@/sections'
import { isFullScreen, navItems, sectionAt } from './navigation'

describe('navigation', () => {
  it('shows Today, every section, the section catalogue and the profile by default', () => {
    expect(navItems().map((item) => item.path)).toEqual([
      '/',
      '/watchlist',
      '/workouts',
      '/sections',
      '/profile',
    ])
  })

  it('shows only the sections the user enabled', () => {
    expect(navItems(['workouts']).map((item) => item.path)).toEqual([
      '/',
      '/workouts',
      '/sections',
      '/profile',
    ])
    expect(enabledSections([])).toEqual([])
    expect(enabledSections()).toEqual(SECTIONS)
  })

  it('knows the section of a page', () => {
    expect(sectionAt('/workouts/stats')?.id).toBe('workouts')
    expect(sectionAt('/watchlist')?.id).toBe('watchlist')
    expect(sectionAt('/watchlists-of-others')).toBeUndefined()
    expect(sectionAt('/profile')).toBeUndefined()
  })

  it('hides the menu while a workout is open or a program is edited', () => {
    expect(isFullScreen('/workouts/sessions/1')).toBe(true)
    expect(isFullScreen('/workouts/programs/1/edit')).toBe(true)
    expect(isFullScreen('/workouts/programs/1')).toBe(false)
  })
})
