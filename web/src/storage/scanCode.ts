import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap'
import GlobalHistogramBinarizer from '@zxing/library/esm/core/common/GlobalHistogramBinarizer'
import EAN13Reader from '@zxing/library/esm/core/oned/EAN13Reader'
import EAN8Reader from '@zxing/library/esm/core/oned/EAN8Reader'
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource'
import {
  middleOf,
  readPhoto,
  readSquare,
  type Picture,
} from '@/camera/pictures'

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

/** The camera's middle is read, as wide as it is shown: bars need the width. */
const FRAME_WIDTH = 1000
const FRAME_RATIO = 3 / 4

/** What the camera sees now. The QR code of a receipt is looked for only when asked: it
 * takes longer than bars. */
export function scanFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  withReceipt: boolean,
): string | null {
  const picture = middleOf(video, canvas, FRAME_RATIO, FRAME_WIDTH)
  if (!picture) return null
  return readBars(picture) ?? (withReceipt ? readSquare(picture, 150) : null)
}

/** The code in a photo, whichever way the photo is turned. */
export const scanPhoto = (file: Blob): Promise<string | null> =>
  readPhoto(file, (draw) => {
    const picture = draw()
    return readBars(picture) ?? readSquare(picture, 600) ?? readBars(draw(true))
  })
