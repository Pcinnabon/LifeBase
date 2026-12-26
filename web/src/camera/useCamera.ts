import { useEffect, useEffectEvent, useRef, useState } from 'react'

/** Reads the picture of a playing video: the text of a code, or null. */
export type FrameReader = (
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
) => string | null

/** The one camera of the website: it opens with the component, looks for a code by itself
 * and is off once the component goes. The picture stays on the device: nothing is recorded
 * or sent. */
export function useCamera({
  load,
  pause,
  once = false,
  onCode,
}: {
  /** The reader is large, so it comes when the camera is needed. */
  load: () => Promise<FrameReader>
  /** Between two looks at the picture, in milliseconds: often enough for a hand, seldom
   * enough for a battery. */
  pause: number
  /** The first code is the last one. */
  once?: boolean
  onCode: (code: string) => void
}) {
  const view = useRef<HTMLVideoElement>(null)
  const [failed, setFailed] = useState<'denied' | 'noCamera' | null>(null)
  const found = useEffectEvent(onCode)
  const loadReader = useEffectEvent(load)
  useEffect(() => {
    let closed = false
    let timer: number | undefined
    let stream: MediaStream | undefined
    const turnOff = () => {
      window.clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
    const start = async () => {
      try {
        const read = await loadReader()
        if (closed) return
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment',
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        })
        const video = view.current
        // The page may close while the browser asks for the permission.
        if (closed || !video) return turnOff()
        // Another app can take the camera away: a black picture would not say so.
        for (const track of stream.getTracks()) {
          track.addEventListener('ended', () => {
            window.clearTimeout(timer)
            setFailed('noCamera')
          })
        }
        video.srcObject = stream
        await video.play()
        const canvas = document.createElement('canvas')
        const look = () => {
          if (closed) return
          const code = read(video, canvas)
          if (code !== null) found(code)
          if (code === null || !once) timer = window.setTimeout(look, pause)
        }
        look()
      } catch (error) {
        turnOff()
        if (closed) return
        const isDenied =
          error instanceof DOMException && error.name === 'NotAllowedError'
        setFailed(isDenied ? 'denied' : 'noCamera')
      }
    }
    void start()
    return () => {
      closed = true
      turnOff()
    }
  }, [once, pause])
  return { view, failed }
}
