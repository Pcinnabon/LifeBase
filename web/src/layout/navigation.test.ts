import { describe, expect, it } from 'vitest'
import { enabledSections, SECTIONS } from '@/sections'
import { isOpen, navItems, sectionAt } from './navigation'

describe('navigation', () => {
  it('shows Today, every section, the section catalogue and the profile by default', () => {
    expect(navItems().map((item) => item.path)).toEqual([
      '/',
      '/watchlist',
      '/workouts',
      '/health',
      '/expenses',
      '/storage',
      '/personal',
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
    expect(sectionAt('/health/before')?.id).toBe('health')
    expect(sectionAt('/watchlists-of-others')).toBeUndefined()
    expect(sectionAt('/profile')).toBeUndefined()
    // The plan belongs to LifeBase itself.
    expect(sectionAt('/plan/calendar')).toBeUndefined()
  })

  it('keeps Today open on every page of the plan', () => {
    expect(isOpen('/', '/')).toBe(true)
    expect(isOpen('/', '/plan/calendar')).toBe(true)
    expect(isOpen('/', '/workouts')).toBe(false)
    expect(isOpen('/workouts', '/workouts/stats')).toBe(true)
    expect(isOpen('/workouts', '/workouts-of-others')).toBe(false)
  })
})
