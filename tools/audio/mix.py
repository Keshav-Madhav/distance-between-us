# Loudness (LUFS-ish RMS dB), peak, brightness (centroid) and the share of energy in bands — sub <120, low 120-600,
# mid 600-3k, presence 3-6k, high >6k (the user's ears) — of recorded game clips.
import subprocess, sys, numpy as np
for path in sys.argv[1:]:
    sr = 48000
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
    if len(x) < sr: print(path, 'too short', len(x)); continue
    x = x[int(0.3 * sr):]
    rms = 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9); pk = 20 * np.log10(np.abs(x).max() + 1e-9)
    sp = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2; f = np.fft.rfftfreq(len(x), 1 / sr); tot = sp.sum()
    bands = [(0, 120), (120, 600), (600, 3000), (3000, 6000), (6000, 24000)]
    sh = [sp[(f >= a) & (f < b)].sum() / tot * 100 for a, b in bands]
    cen = (sp * f).sum() / tot
    print(f'{path.split("/")[-1]:28s} {len(x)/sr:4.1f}s rms {rms:6.1f} pk {pk:5.1f} dB  centroid {cen:5.0f} Hz | sub {sh[0]:4.1f}% low {sh[1]:4.1f}% mid {sh[2]:4.1f}% pres {sh[3]:4.1f}% high {sh[4]:4.2f}%')
