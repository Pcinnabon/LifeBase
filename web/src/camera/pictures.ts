import { decodeQR } from 'qr/decode.js'

export interface Picture {
  width: number
  height: number
  data: Uint8ClampedArray
}

const drawingOf = (canvas: HTMLCanvasElement) =>
  canvas.getContext('2d', { willReadFrequently: true })

/** The middle of what the camera sees now, cut the way the page shows it: `ratio` is the
 * height for a width of one. No wider than `widest`, or null while there is no picture. */
export function middleOf(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  ratio: number,
  widest: number,
): Picture | null {
  const { videoWidth, videoHeight } = video
  const drawing = drawingOf(canvas)
  if (!videoWidth || !videoHeight || !drawing) return null
  const width = Math.min(videoWidth, videoHeight / ratio)
  const height = width * ratio
  canvas.width = Math.round(Math.min(width, widest))
  canvas.height = Math.round(canvas.width * ratio)
  drawing.drawImage(
    video,
    (videoWidth - width) / 2,
    (videoHeight - height) / 2,
    width,
    height,
    0,
    0,
    canvas.width,
    canvas.height,
  )
  return drawing.getImageData(0, 0, canvas.width, canvas.height)
}

/** The longest side of the picture that is read: a phone's photo is far larger, and a code
 * in the corner of a whole receipt still needs some detail. */
const SIDES = [1000, 1800, 600] as const

/** Reads a photo in several sizes until there is a code. `read` draws the photo as it is,
 * or turned on its side. */
export async function readPhoto(
  file: Blob,
  read: (draw: (turned?: boolean) => Picture) => string | null,
): Promise<string | null> {
  let photo: ImageBitmap
  try {
    photo = await createImageBitmap(file)
  } catch {
    return null
  }
  try {
    for (const side of SIDES) {
      const scale = Math.min(1, side / Math.max(photo.width, photo.height))
      const width = Math.max(1, Math.round(photo.width * scale))
      const height = Math.max(1, Math.round(photo.height * scale))
      const text = read((turned = false) => {
        const canvas = document.createElement('canvas')
        canvas.width = turned ? height : width
        canvas.height = turned ? width : height
        const drawing = drawingOf(canvas)
        if (!drawing) throw new Error('The browser does not draw')
        if (turned) {
          drawing.translate(height, 0)
          drawing.rotate(Math.PI / 2)
        }
        drawing.drawImage(photo, 0, 0, width, height)
        return drawing.getImageData(0, 0, canvas.width, canvas.height)
      })
      if (text !== null) return text
    }
    return null
  } catch {
    return null
  } finally {
    photo.close()
  }
}

/** The text of a QR code, or null: the decoder throws when there is none. */
export function readSquare(picture: Picture, timeLimit: number): string | null {
  try {
    return decodeQR(picture, { timeLimit })
  } catch {
    return null
  }
}
