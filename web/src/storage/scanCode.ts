import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap'
import GlobalHistogramBinarizer from '@zxing/library/esm/core/common/GlobalHistogramBinarizer'
import EAN13Reader from '@zxing/library/esm/core/oned/EAN13Reader'
import EAN8Reader from '@zxing/library/esm/core/oned/EAN8Reader'
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource'
import { decodeQR } from 'qr/decode.js'

interface Picture {
  width: number
  height: number
  data: Uint8ClampedArray
}

const READERS = [new EAN13Reader(), new EAN8Reader()]

/** The digits of a bar code, or null. Twelve digits (UPC) come with a zero in front. */
export function readBars({ width, height, data }: Picture): string | null {
  const grey = new Uint8ClampedArray(width * height)
  for (let at = 0; at < grey.length; at += 1) {
    const pixel = at * 4
    // Green counts twice: near enough to how bright it looks.
    grey[at] = (data[pixel] + 2 * data[pixel + 1] + data[pixel + 2]) >> 2
  }
  const bitmap = new BinaryBitmap(
    new GlobalHistogramBinarizer(new RGBLuminanceSource(grey, width, height)),
  )
  for (const reader of READERS) {
    try {
      return reader.decode(bitmap).getText()
    } catch {
      // The reader throws when there is no such code.
    }
  }
  return null
}

function readSquare(picture: Picture, timeLimit: number): string | null {
  try {
    return decodeQR(picture, { timeLimit })
  } catch {
    return null
  }
}

/** The camera's middle is read, as wide as it is shown: bars need the width. */
const FRAME_WIDTH = 1000
export const FRAME_RATIO = 3 / 4

/** What the camera sees now. The QR code of a receipt is looked for only when asked: it
 * takes longer than bars. */
export function scanFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  withReceipt: boolean,
): string | null {
  const { videoWidth, videoHeight } = video
  const drawing = canvas.getContext('2d', { willReadFrequently: true })
  if (!videoWidth || !drawing) return null
  const width = Math.min(videoWidth, videoHeight / FRAME_RATIO)
  const height = width * FRAME_RATIO
  canvas.width = Math.round(Math.min(width, FRAME_WIDTH))
  canvas.height = Math.round(canvas.width * FRAME_RATIO)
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
  const picture = drawing.getImageData(0, 0, canvas.width, canvas.height)
  return readBars(picture) ?? (withReceipt ? readSquare(picture, 150) : null)
}

/** A phone's photo is far larger than a code needs, and a small code needs more. */
const SIDES = [1000, 1800, 600] as const

/** The code in a photo, whichever way the photo is turned. */
export async function scanPhoto(file: Blob): Promise<string | null> {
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
      for (const turned of [false, true]) {
        const canvas = document.createElement('canvas')
        canvas.width = turned ? height : width
        canvas.height = turned ? width : height
        const drawing = canvas.getContext('2d', { willReadFrequently: true })
        if (!drawing) return null
        if (turned) {
          drawing.translate(height, 0)
          drawing.rotate(Math.PI / 2)
        }
        drawing.drawImage(photo, 0, 0, width, height)
        const picture = drawing.getImageData(0, 0, canvas.width, canvas.height)
        const code =
          readBars(picture) ?? (turned ? null : readSquare(picture, 600))
        if (code !== null) return code
      }
    }
    return null
  } finally {
    photo.close()
  }
}
