/*
 * The showcase's pages, grouped as in the menu: a page's key names its menu entry
 * (nav.<key>) and its texts, its path is the address after #/. Plain data, so the
 * screenshot tests (e2e-showcase/) go through the same list; pages.tsx adds the
 * components.
 */

export const PAGE_GROUPS = [
  { key: 'start', pages: [{ key: 'overview', path: '' }] },
  {
    key: 'foundations',
    pages: [
      { key: 'colors', path: 'colors' },
      { key: 'typography', path: 'typography' },
      { key: 'shape', path: 'shape' },
      { key: 'motion', path: 'motion' },
      { key: 'icons', path: 'icons' },
      { key: 'illustrations', path: 'illustrations' },
    ],
  },
  {
    key: 'components',
    pages: [
      { key: 'buttons', path: 'buttons' },
      { key: 'fields', path: 'fields' },
      { key: 'chips', path: 'chips' },
      { key: 'selection', path: 'selection' },
      { key: 'overlays', path: 'overlays' },
      { key: 'cards', path: 'cards' },
      { key: 'frame', path: 'frame' },
    ],
  },
  {
    key: 'sections',
    pages: [
      { key: 'journey', path: 'navigation' },
      { key: 'arrival', path: 'welcome' },
      { key: 'setup', path: 'onboarding' },
      { key: 'today', path: 'today' },
      { key: 'member', path: 'profile' },
      { key: 'sections', path: 'sections' },
    ],
  },
] as const

export type PageKey = (typeof PAGE_GROUPS)[number]['pages'][number]['key']

export const PAGE_LIST = PAGE_GROUPS.flatMap((group) => [...group.pages])
