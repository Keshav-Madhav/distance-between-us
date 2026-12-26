# DBU's recorded sounds: cut, cleaned, levelled, encoded. Loops crossfaded seamless (loop.py's way); one-shots trimmed
# with fades. Raw files in ~/Downloads/DBU-audio/raw (never shipped); WAV cuts in cuts/; MP3s into the game's
# public/sfx/rec/.   python3 -I proc.py [name...]
import subprocess, sys, os, numpy as np
HOME = os.environ.get("DBU_AUDIO", os.path.expanduser("~/Downloads/DBU-audio"))
OUT = os.path.expanduser('~/Repositories/distance-between-us/public/sfx/rec')
os.makedirs(OUT, exist_ok=True); os.makedirs(HOME + '/cuts', exist_ok=True)
SR = 44100
ENG = 'highpass=f=30,lowpass=f=8000,treble=g=-4:f=4500'
BED = 'highpass=f=75,highpass=f=75,lowpass=f=10000,treble=g=-2:f=6000'
HIT = 'highpass=f=25,lowpass=f=12000'
# name: (file, start, length, crossfade (0 = one-shot), channels, filters, level: loops dB RMS / one-shots dB peak)
L = {
  'eng_core':   ('engine_spool.ogg', 54, 8, 1.0, 1, ENG, -20),
  'eng_idle':   ('engine_idle.wav', 27, 8, 1.0, 1, ENG, -20),
  'eng_blast':  ('engine_idle.wav', 54.5, 5, 0.8, 1, ENG, -20),
  'burner':     ('afterburner.ogg', 11, 7, 1.0, 2, 'highpass=f=25,lowpass=f=7000', -20),
  'wind_soft':  ('wind_desert.wav', 25, 14, 1.5, 2, BED, -22),
  'wind_hard':  ('wind_mountain.wav', 10, 14, 1.5, 2, BED, -22),
  'bed_desert': ('amb_desert.wav', 53, 16, 2.0, 2, BED, -24),
  'bed_ice':    ('wind_blizzard.wav', 138, 16, 2.0, 2, BED, -24),
  'bed_lava':   ('amb_lava.WAV', 82, 16, 2.0, 2, BED, -24),
  'bed_forest': ('amb_meadow.ogg', 24, 16, 2.0, 2, BED, -24),
  'bed_stream': ('amb_stream.wav', 28, 16, 2.0, 2, BED, -24),
  'bed_jungle': ('amb_jungle.wav', 22, 16, 2.0, 2, BED, -24),
  'bed_city':   ('amb_city.wav', 30, 16, 2.0, 2, BED, -24),
  'bed_rain':   ('amb_city_rain.wav', 95, 16, 2.0, 2, BED, -24),
  'bed_jrain':  ('amb_rain_thunder.wav', 0.3, 7.5, 1.0, 2, 'highpass=f=50,lowpass=f=7000,treble=g=-4:f=5000', -24),
  'bed_neon':   ('neon_buzz.ogg', 36, 8, 1.0, 1, 'highpass=f=60,lowpass=f=6000', -24),
  'x_large':    ('expl_large.wav', 0, 3.7, 0, 2, HIT, -2),
  'x_med':      ('expl_med.wav', 0, 3.1, 0, 2, HIT, -2),
  'x_far':      ('expl_far.wav', 0, 3.7, 0, 2, HIT, -2),
  'crash':      ('crash_metal.wav', 0, 2.5, 0, 1, HIT, -2),
  'debris':     ('debris_metal.wav', 0, 4.8, 0, 2, HIT, -2),
  'gravel':     ('gravel_hit.wav', 0, 1.0, 0, 2, HIT, -2),
  'dirt':       ('dirt_collapse.wav', 0.1, 3.9, 0, 2, HIT, -2),
  'splash':     ('splash.wav', 0, 3.8, 0, 2, HIT, -2),
  'ice_break':  ('ice_shatter.wav', 2.85, 5.6, 0, 2, HIT, -2),
  'thunder':    ('thunder_crack.wav', 0, 8.2, 0, 2, HIT, -2),
  'flyby':      ('flyby_f16.wav', 0.8, 4.7, 0, 2, 'highpass=f=30,lowpass=f=9000,treble=g=-3:f=5000', -2),
  'missile':    ('missile.ogg', 0, 2.8, 0, 1, HIT, -3),
  'gun':        ('gunfire.ogg', 0, 1.6, 0, 1, 'highpass=f=60,lowpass=f=9000', -3),
  'zap':        ('zap.wav', 0.4, 1.6, 0, 1, 'highpass=f=80,lowpass=f=7000', -6),
}
def dec(src, st, ln, ch, af):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(st), '-t', str(ln), '-i', HOME + '/raw/' + src, '-af', af, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).copy()
names = sys.argv[1:] or list(L)
for name in names:
    src, st, ln, xf, ch, af, lev = L[name]
    if xf > 0:
        a = dec(src, st, ln + xf, ch, af)
        n, X = int(round(ln * SR)), int(round(xf * SR))
        y = a[:n].copy(); t = (np.arange(X) + 0.5) / X
        y[:X] = a[:X] * np.sin(np.pi / 2 * t)[:, None] + a[n:n + X] * np.cos(np.pi / 2 * t)[:, None]
        rms = 20 * np.log10(np.sqrt(np.mean(y ** 2)) + 1e-9); y *= 10 ** ((lev - rms) / 20)
        pk = np.abs(y).max()
        if pk > 0.89: y *= 0.89 / pk  # (never clipped: the loudest loops held under -1 dBFS)
    else:
        y = dec(src, st, ln, ch, af)
        fi, fo = int(0.004 * SR), int(len(y) * 0.18)
        y[:fi] *= np.linspace(0, 1, fi)[:, None]
        y[-fo:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, fo)))[:, None]
        y *= 10 ** (lev / 20) / (np.abs(y).max() + 1e-9)
    wav = f'{HOME}/cuts/{name}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'pcm_f32le', wav], input=y.astype(np.float32).tobytes(), check=True)
    mp3 = f'{OUT}/{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '128k' if ch == 2 else '96k', mp3], check=True)
    seam = np.abs(y[0] - y[-1]).mean() if xf > 0 else 0; d = np.abs(np.diff(y, axis=0)).mean()
    print(f'{name:11s} {len(y)/SR:5.2f}s {ch}ch rms {20*np.log10(np.sqrt(np.mean(y**2))+1e-9):6.1f} pk {20*np.log10(np.abs(y).max()+1e-9):5.1f} dB{"  seam %.4f/%.4f" % (seam, d) if xf else ""}  {os.path.getsize(mp3)//1024} KB')
