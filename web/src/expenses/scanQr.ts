import { middleOf, readPhoto, readSquare } from '@/camera/pictures'

/** The text of the QR code in a photo, or null when there is none to read. */
export const scanQr = (file: Blob): Promise<string | null> =>
  readPhoto(file, (draw) => readSquare(draw(), 600))

/** The side of a camera's frame that is read: a code there fills most of the picture. */
const FRAME = 800

/** The text of the code the camera sees now, or null. Reads the middle square: that is
 * what the page shows. */
export function scanFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): string | null {
  const picture = middleOf(video, canvas, 1, FRAME)
  return picture && readSquare(picture, 150)
}
