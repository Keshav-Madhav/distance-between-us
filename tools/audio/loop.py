# Cut a seamless loop: [start, start+len) of a recording, its next `xf` seconds crossfaded (equal power) into its head,
# so the last sample flows into the first. Filters (ffmpeg -af) applied first; written as 32-bit float WAV.
#   python3 -I loop.py in out start len xf [ch] [sr] [af]
import subprocess, sys, numpy as np, wave, struct
src, out, st, ln, xf = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
ch = int(sys.argv[6]) if len(sys.argv) > 6 else 2
sr = int(sys.argv[7]) if len(sys.argv) > 7 else 44100
af = sys.argv[8] if len(sys.argv) > 8 else 'anull'
raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(st), '-t', str(ln + xf), '-i', src, '-af', af, '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
a = np.frombuffer(raw, np.float32).reshape(-1, ch).copy()
L, X = int(round(ln * sr)), int(round(xf * sr))
if len(a) < L + X: sys.exit(f'too short: {len(a)/sr:.2f}s < {(L+X)/sr:.2f}s')
y = a[:L].copy()
t = (np.arange(X) + 0.5) / X
wi, wo = np.sin(np.pi / 2 * t)[:, None], np.cos(np.pi / 2 * t)[:, None]
y[:X] = a[:X] * wi + a[L:L + X] * wo
# Seam check: the jump from the last sample to the first vs the typical sample-to-sample step.
d = np.abs(np.diff(y, axis=0)).mean()
seam = np.abs(y[0] - y[-1]).mean()
pk = np.abs(y).max()
# Written as raw float and wrapped by ffmpeg (no soundfile module here).
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-i', '-', '-c:a', 'pcm_f32le', out], input=y.astype(np.float32).tobytes(), check=True)
print(f'{out.split("/")[-1]}: {L/sr:.2f}s {ch}ch {sr}Hz peak {20*np.log10(pk+1e-9):.1f} dBFS | seam step {seam:.4f} vs typical {d:.4f}')
