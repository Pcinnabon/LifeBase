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
      const text = read(drawing, 600)
      if (text !== null) return text
    }
    return null
  } finally {
    picture.close()
  }
}

/** The side of a camera's frame that is read: a code there fills most of the picture. */
const FRAME = 800

/** The text of the code the camera sees now, or null. Reads the middle square: that is
 * what the page shows. */
export function scanFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): string | null {
  const { videoWidth, videoHeight } = video
  const side = Math.min(videoWidth, videoHeight)
  const drawing = canvas.getContext('2d', { willReadFrequently: true })
  if (!side || !drawing) return null
  canvas.width = canvas.height = Math.min(side, FRAME)
  drawing.drawImage(
    video,
    (videoWidth - side) / 2,
    (videoHeight - side) / 2,
    side,
    side,
    0,
    0,
    canvas.width,
    canvas.height,
  )
  return read(drawing, 150)
}

function read(drawing: CanvasRenderingContext2D, timeLimit: number) {
  const { width, height } = drawing.canvas
  try {
    const { data } = drawing.getImageData(0, 0, width, height)
    return decodeQR({ width, height, data }, { timeLimit })
  } catch {
    // The decoder throws when there is no code.
    return null
  }
}
