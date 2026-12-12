// The course's wear drawn off the main thread (src/wear.ts), handed back as an ImageBitmap — and then as a PNG of the same
// pixels, for the page to keep (Course.wearTextureAsync: later boots decode it instead of drawing).
import { drawWear, type WearIn } from './wear'
self.onmessage = (e: MessageEvent<WearIn>) => {
  const d = e.data
  const cv = new OffscreenCanvas(d.W, d.H)
  drawWear(cv.getContext('2d')!, d)
  // (The PNG's snapshot is taken now, before the canvas is handed over; it is encoded after.)
  const png = typeof cv.convertToBlob === 'function' ? cv.convertToBlob({ type: 'image/png' }) : null
  const bmp = cv.transferToImageBitmap()
  ;(self as unknown as Worker).postMessage(bmp, [bmp])
  if (png) png.then((b) => (self as unknown as Worker).postMessage(b), () => (self as unknown as Worker).postMessage(null))
  else (self as unknown as Worker).postMessage(null)
}
