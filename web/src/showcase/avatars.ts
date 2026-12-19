import type { DefaultAvatar } from '@/api/generated'

// The standalone showcase can run in a subfolder without the website's public root.
const pictures = import.meta.glob<string>('../../public/avatars/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
})
export function showcaseAvatar(code: DefaultAvatar) {
  return pictures[`../../public/avatars/${code}.svg`]
}
