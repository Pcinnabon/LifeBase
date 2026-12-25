import { decodeQR } from 'qr/decode.js'

/** The longest side of the picture that is read: a phone's photo is far larger, and a
 * code in the corner of a whole receipt still needs some detail. */
const SIDES = [1000, 1800, 600] as const

/** The text of the QR code in a photo, or null when there is none to read. */
export async function scanQr(file: Blob): Promise<string | null> {
  let picture: ImageBitmap
  try {
    picture = await createImageBitmap(file)
  } catch {
    return null
  }
  try {
    for (const side of SIDES) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height))
      const width = Math.max(1, Math.round(picture.width * scale))
      const height = Math.max(1, Math.round(picture.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const drawing = canvas.getContext('2d', { willReadFrequently: true })
      if (!drawing) return null
      drawing.drawImage(picture, 0, 0, width, height)
      try {
        const { data } = drawing.getImageData(0, 0, width, height)
        return decodeQR({ width, height, data }, { timeLimit: 600 })
      } catch {
        // Not found at this size: the next one.
      }
    }
    return null
  } finally {
    picture.close()
  }
}
