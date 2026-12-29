/** Picture formats an upload accepts. */
export const PICTURE_TYPES = 'image/jpeg,image/png,image/webp'

/** Most pixels of a photo that is sent (PHOTO_PIXELS in the backend): a phone's
 * screenshot fits as it is. */
const MAX_PIXELS = 3_000_000

/** Three photos and the text have to fit into one request, which Caddy limits to 6 MB. */
const MAX_BYTES = 1_800_000

const QUALITIES = [0.9, 0.75, 0.5, 0.3]

/** The size a picture is drawn with: the same shape, not more than MAX_PIXELS. */
export function fitPixels(width: number, height: number) {
  const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)))
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  }
}

function toJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))),
      'image/jpeg',
      quality,
    ),
  )
}

/**
 * A copy of the chosen picture that is small enough to send. Drawing it anew also drops
 * everything hidden in the file, such as the place where the photo was taken. Rejects
 * when the file is not a picture the browser can show.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth, naturalHeight } = image
    if (!naturalWidth || !naturalHeight) throw new Error('Empty picture')
    const { width, height } = fitPixels(naturalWidth, naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas unavailable')
    // JPEG has no transparency: without this it turns black. Safari cannot write WebP.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    let photo = await toJpeg(canvas, QUALITIES[0])
    for (const quality of QUALITIES.slice(1)) {
      if (photo.size <= MAX_BYTES) break
      photo = await toJpeg(canvas, quality)
    }
    return photo
  } finally {
    URL.revokeObjectURL(url)
  }
}
