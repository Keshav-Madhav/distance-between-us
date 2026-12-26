# 100 ms loudness (dB below the file's peak window) of short files: where a sound starts, peaks and dies.
import subprocess, sys, numpy as np
for path in sys.argv[1:]:
    sr = 16000
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
    w = sr // 10; n = len(x) // w
    db = np.array([20 * np.log10(np.sqrt(np.mean(x[i*w:(i+1)*w] ** 2)) + 1e-9) for i in range(n)])
    db -= db.max()
    print(f'== {path.split("/")[-1]} {len(x)/sr:.1f}s peak@{db.argmax()/10:.1f}s: ' + ' '.join(f'{v:.0f}' for v in db))
