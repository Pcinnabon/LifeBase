import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fitPixels, shrinkPhoto } from './photo'

/** What the fake canvas was asked for, in order. */
let steps: string[] = []
const revoked = vi.fn()

function fakePicture(
  size: { width: number; height: number } | null,
  /** The size of the JPEG by its quality. */
  bytes: (quality: number) => number = () => 10,
) {
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = size?.width ?? 0
      naturalHeight = size?.height ?? 0
      decode() {
        return size ? Promise.resolve() : Promise.reject(new Error('Not one'))
      }
    },
  )
  vi.mocked(vi.spyOn(HTMLCanvasElement.prototype, 'getContext'), {
    partial: true,
  }).mockReturnValue({
    fillRect: () => steps.push('fill'),
    drawImage: (...args: unknown[]) =>
      steps.push(`draw ${args.slice(3).join('x')}`),
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
    (callback, type, quality) => {
      steps.push(`encode ${quality}`)
      callback(new Blob([new Uint8Array(bytes(Number(quality)))], { type }))
    },
  )
}

beforeEach(() => {
  steps = []
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = revoked
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const file = new File(['x'], 'photo.png', { type: 'image/png' })

describe('fitting a photo', () => {
  it('keeps a screenshot and shrinks a camera photo in the same shape', () => {
    expect(fitPixels(1080, 2400)).toEqual({ width: 1080, height: 2400 })
    const { width, height } = fitPixels(8000, 6000)
    expect(width * height).toBeLessThanOrEqual(3_000_000)
    expect(width / height).toBeCloseTo(4 / 3, 2)
    expect(fitPixels(30_000_000, 1).height).toBe(1)
  })
})

describe('shrinking a photo', () => {
  it('draws it anew on white, as a JPEG', async () => {
    fakePicture({ width: 800, height: 600 })
    const photo = await shrinkPhoto(file)
    expect(photo.type).toBe('image/jpeg')
    expect(steps).toEqual(['fill', 'draw 800x600', 'encode 0.9'])
    expect(revoked).toHaveBeenCalledWith('blob:photo')
  })

  it('lowers the quality until three photos fit into one request', async () => {
    fakePicture({ width: 800, height: 600 }, (quality) => quality * 3_000_000)
    expect((await shrinkPhoto(file)).size).toBe(1_500_000)
    expect(steps.slice(2)).toEqual(['encode 0.9', 'encode 0.75', 'encode 0.5'])
  })

  it('refuses a file that is not a picture', async () => {
    fakePicture(null)
    await expect(shrinkPhoto(file)).rejects.toThrow('Not one')
    expect(revoked).toHaveBeenCalledWith('blob:photo')
  })
})
