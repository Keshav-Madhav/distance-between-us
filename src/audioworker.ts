// Builds the sound's generated buffers off the main thread (src/audiogen.ts).
import { genAudio } from './audiogen'
// (A build mark: changes this worker's bytes, and so its file name — GitHub Pages had kept a 0-byte copy of the last one.)
;(self as unknown as { dbuRev?: number }).dbuRev = 2
self.onmessage = (e: MessageEvent<number>) => {
  const a = genAudio(e.data)
  ;(self as unknown as Worker).postMessage(a, [a.ir[0].buffer, a.ir[1].buffer, a.noise.buffer, a.brown.buffer, a.smooth.buffer, a.crackle[0].buffer, a.crackle[1].buffer])
}
