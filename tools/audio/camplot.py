# The craft's on-screen height per camera setting: plotted (anonymised labels optional) and scored — jitter (RMS of the
# frame-to-frame change of its screen velocity, per second²), drift (5–95% range), and the share of jitter in the air.
import json, sys, numpy as np
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
d = json.load(open(sys.argv[1])); out = sys.argv[2]; labels = dict(x.split('=') for x in sys.argv[3:]) if len(sys.argv) > 3 else {}
fig, axs = plt.subplots(len(d), 1, figsize=(13, 2.3 * len(d)), sharex=True, sharey=True)
for ax, (k, rows) in zip(np.atleast_1d(axs), d.items()):
    a = np.array(rows); t = a[:, 0] / 1000; y = a[:, 1]; air = a[:, 2]
    import os
    T0, T1 = float(os.environ.get('T0', 2.5)), float(os.environ.get('T1', 1e9))
    m = (t > T0) & (t < T1); t, y, air = t[m], y[m], air[m]
    # Resample to 60 Hz for comparable derivatives.
    tt = np.arange(t[0], t[-1], 1 / 60); yy = np.interp(tt, t, y); aa = np.interp(tt, t, air)
    acc = np.diff(yy, 2) * 3600
    jit = np.sqrt(np.mean(acc ** 2)); rng = np.percentile(yy, 95) - np.percentile(yy, 5)
    hp = yy - np.convolve(yy, np.ones(15) / 15, mode='same')
    print(f'{k:8s} jitter {jit:7.2f} /s²  drift range {rng:.3f}  fast wobble rms {np.sqrt(np.mean(hp[10:-10] ** 2)):.4f}  ({len(yy)} samples)')
    ax.plot(tt, yy, lw=0.9, color='#2a6f97'); ax.fill_between(tt, -1, 1, where=aa > 0.5, color='#f4a261', alpha=0.25, step='mid')
    ax.set_ylabel(labels.get(k, k), rotation=0, ha='right', va='center', fontsize=12); ax.set_ylim(-0.6, 0.2); ax.grid(alpha=0.3)
np.atleast_1d(axs)[-1].set_xlabel('seconds (orange: craft in the air)')
fig.suptitle("The craft's height on screen (NDC y) through a race", fontsize=12); fig.tight_layout(); fig.savefig(out, dpi=90)
