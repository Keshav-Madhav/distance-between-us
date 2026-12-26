# Real reverb spaces for DBU from OpenAIR (CC BY 4.0, University of York) and a Freesound CC0 street: a B-format
# measurement decoded to stereo (W ± 0.7·Y), resampled to 44.1 kHz, cut from just before its onset to where it has
# decayed 60 dB (at most MAXLEN s), rumble and the harsh top filtered, faded out, energy-normalised; MP3 into the game.
import subprocess, os, numpy as np
HOME = os.environ.get('DBU_AUDIO', os.path.expanduser('~/Downloads/DBU-audio'))
OUT = os.path.expanduser('~/Repositories/distance-between-us/public/sfx/rec')
SR = 44100
IRS = {
  'ir_canyon': ('ir/canyon/trollers-gill/b-format/dales_site2_4way_bformat.wav', 'bf', 3.2),
  'ir_forest': ('ir/forest_snow/koli-national-park-winter/b-format/koli_snow_site1_4way_bformat.wav', 'bf', 2.2),
  'ir_street': ('raw/ir_street.ogg', 'st', 2.6),
}
for name, (src, kind, maxlen) in IRS.items():
    ch = 4 if kind == 'bf' else 2
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{HOME}/{src}', '-af', 'highpass=f=60,lowpass=f=8000', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).reshape(-1, ch)
    st = np.stack([a[:, 0] + 0.7 * a[:, 2], a[:, 0] - 0.7 * a[:, 2]], 1) if kind == 'bf' else a.copy()
    env = np.abs(st).max(1); pk = env.max(); on = int(np.argmax(env > pk * 0.03))
    st = st[max(0, on - int(0.002 * SR)):].copy()
    # (The direct sound out — the first 4 ms after its onset — the reflections only, faded in over 3 ms: a send's
    #  reverb, not a second copy of the dry sound. Outdoors the direct was 30-40 dB over everything after it.)
    d0, d1 = int(0.006 * SR), int(0.009 * SR)
    st[:d0] = 0; st[d0:d1] *= np.linspace(0, 1, d1 - d0)[:, None]
    # Decay: a 20 ms energy envelope; the end where it is 60 dB under its peak.
    w = int(0.02 * SR); e = np.array([np.mean(st[i:i + w] ** 2) for i in range(0, len(st) - w, w)]); edb = 10 * np.log10(e / e.max() + 1e-12)
    end = min(len(st), int(maxlen * SR), (int(np.argmax(edb < -50)) * w if (edb < -50).any() else len(st)))
    st = st[:end].copy()
    fo = int(len(st) * 0.3); st[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo))[:, None] ** 2
    st /= np.sqrt(np.sum(st ** 2) / 2) * 8
    t60 = (int(np.argmax(edb < -50)) * w / SR) if (edb < -50).any() else float('nan')
    wav = f'{HOME}/cuts/{name}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', wav], input=st.astype(np.float32).tobytes(), check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '128k', f'{OUT}/{name}.mp3'], check=True)
    print(f'{name}: {len(st)/SR:.2f}s (decay to -50 dB at {t60:.2f}s), peak {20*np.log10(np.abs(st).max()):.1f} dB, {os.path.getsize(f"{OUT}/{name}.mp3")//1024} KB')
