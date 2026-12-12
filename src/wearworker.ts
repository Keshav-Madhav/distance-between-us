// The course's wear drawn off the main thread (src/wear.ts), handed back as an ImageBitmap.
import { drawWear, type WearIn } from './wear'
self.onmessage = (e: MessageEvent<WearIn>) => {
  const d = e.data
  const cv = new OffscreenCanvas(d.W, d.H)
  drawWear(cv.getContext('2d')!, d)
  const bmp = cv.transferToImageBitmap()
  ;(self as unknown as Worker).postMessage(bmp, [bmp])
}
