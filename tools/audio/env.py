# Per-second loudness (dB RMS) and brightness (spectral centroid, Hz) of audio files, plus the steadiest windows of a
# given length (lowest variation of loudness and centroid): where to cut a loop.   python3 -I env.py LEN file...
import subprocess, sys, numpy as np
L = float(sys.argv[1])
for path in sys.argv[2:]:
    sr = 16000
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32)
    n = len(x) // sr
    db, cen = [], []
    for i in range(n):
        s = x[i * sr:(i + 1) * sr]
        db.append(20 * np.log10(np.sqrt(np.mean(s * s)) + 1e-9))
        sp = np.abs(np.fft.rfft(s * np.hanning(len(s))))
        f = np.fft.rfftfreq(len(s), 1 / sr)
        cen.append(float((sp * f).sum() / (sp.sum() + 1e-9)))
    db, cen = np.array(db), np.array(cen)
    print(f'== {path.split("/")[-1]}  {len(x)/sr:.1f}s  peak {20*np.log10(np.abs(x).max()+1e-9):.1f} dBFS')
    if not __import__('os').environ.get('BRIEF'): print('   s:dB/centroid  ' + ' '.join(f'{i}:{db[i]:.0f}/{cen[i]:.0f}' for i in range(0, n, 2)))
    W = int(L)
    if n > W:
        sc = []
        for i in range(n - W + 1):
            d, c = db[i:i + W], cen[i:i + W]
            sc.append((np.std(d) + np.std(c) / 150, i, d.mean(), c.mean()))
        sc.sort()
        picks = []
        for s, i, m, c in sc:
            if all(abs(i - j) >= W for j, *_ in picks): picks.append((i, s, m, c))
            if len(picks) == 4: break
        print('   steadiest ' + str(W) + 's windows: ' + ', '.join(f'@{i}s (score {s:.2f}, {m:.0f} dB, {c:.0f} Hz)' for i, s, m, c in picks))
