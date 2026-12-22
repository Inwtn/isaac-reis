"""The site's music, written and played here: python scripts/music/make.py out.wav
(then encoded to public/audio/flute.mp3, see scripts/music/encode.ps1).

An original piece in the manner of Chinese contemplative music: a xiao, the low end-blown bamboo flute, sings the whole
way through in long joined phrases; under it a warm held harmony; a second, lower xiao joins now and then; and a guqin
speaks only while the flute takes its breath, always a small complete figure and never a stray note. D zhi mode
(D E G A B), about 54 beats a minute, steady and quiet, nothing sudden. It begins and ends in silence, so it can loop."""
import sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt, sosfiltfilt

SR = 44100
BEAT = 60 / 54
rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((np.asarray(m, float) - 69) / 12)
D4, E4, G4, A4, B4, D5, E5, G5, A5 = 62, 64, 67, 69, 71, 74, 76, 79, 81
smooth = lambda x: (lambda k: k * k * (3 - 2 * k))(np.clip(x, 0, 1))


def slow_noise(n, cut):
    """noise that wanders no faster than `cut` Hz, about -1..1: the small unsteadiness of a living player"""
    k = max(8, int(n / SR * cut * 2) + 4)
    return np.interp(np.arange(n), np.linspace(0, n, k), rng.standard_normal(k)) * 0.6


def band(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)


def low(x, cut, order=2):
    return sosfilt(butter(order, cut, 'low', fs=SR, output='sos'), x)


# ---------- the xiao: one breath is one unbroken sound, the fingers only change its pitch ----------
def breath(notes, level=1.0, dark=0.0):
    """notes: (midi, beats, how). how: '' slurred, 's' a slow slide into it, 'g' a quick grace note from above"""
    durs = np.array([b for _, b, _ in notes], float) * BEAT
    durs[-2:] *= 1.05  # a phrase leans back a little as it ends
    on = np.concatenate([[0], np.cumsum(durs)])
    tail = 0.7
    n = int((on[-1] + tail) * SR)
    t = np.arange(n) / SR
    p = np.full(n, float(notes[0][0]))
    dip = np.ones(n)
    for i in range(1, len(notes)):
        a, (b, _, how), at = notes[i - 1][0], notes[i], on[i]
        g = 0.24 if how == 's' else 0.075
        p += (b - a) * smooth((t - at + g / 2) / g)
        dip *= 1 - (0.08 if how == 's' else 0.17) * np.exp(-((t - at) / 0.04) ** 2)
        if how == 'g':
            up = 3 if b % 12 in (4, 11) else 2  # the next note up in the mode
            p += up * smooth((t - at - 0.02) / 0.03) * (1 - smooth((t - at - 0.10) / 0.05))
    p -= 0.45 * (1 - smooth(t / 0.22))                      # the breath finds the note from just below
    p -= 0.22 * smooth((t - on[-1] + 0.05) / tail)          # and lets it sink at the end
    p += 0.03 * slow_noise(n, 1.2)
    # vibrato: only on the long notes, only after they have been held a while, slow and shallow
    depth = np.zeros(n)
    for i, d in enumerate(durs):
        if d > 1.5:
            x = (t - on[i]) / d
            depth += smooth((x - 0.3) / 0.35) * (1 - smooth((x - 0.92) / 0.08)) * min(1, d / 3.5)
    vib = np.sin(2 * np.pi * np.cumsum(4.5 + 0.25 * slow_noise(n, 0.6)) / SR)
    p += 0.15 * depth * vib
    f = hz(p)
    # loudness: a soft start, one long swell over the whole phrase, a soft end
    x = t / on[-1]
    L = (0.62 + 0.38 * np.sin(np.pi * np.clip(x, 0, 1) ** 0.85)) * smooth(t / 0.32) * (1 - smooth((t - on[-1] + 0.35) / (tail + 0.33)))
    L = L * dip * (1 + 0.05 * slow_noise(n, 2)) * (1 + 0.07 * depth * vib)
    # the tone: a strong fundamental, an octave and a twelfth, little above. Softer is also darker
    amp = np.array([1, .40, .23, .085, .05, .022, .012, .006])
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.zeros(n)
    reg = np.clip(440 / f, 0.5, 1.5)
    for k, a in enumerate(amp):
        h = k + 1
        air = 1 + min(0.22, 0.03 * h) * slow_noise(n, 22)
        y += a * (1 - dark * min(1, k * 0.4)) * np.clip(L, 0, 2) ** (1 + 0.38 * k) * reg ** (0.45 * k) * air * np.sin(h * ph + k * 0.7)
    # the air: a little hiss round the tone, a touch more as the breath starts
    w = rng.standard_normal(n)
    puff = 1 + 1.6 * np.exp(-((t - 0.09) / 0.09) ** 2)
    tuned = low(rng.standard_normal(n), 55) * np.sin(ph) + 0.8 * low(rng.standard_normal(n), 70) * np.sin(2 * ph)
    y += (0.036 * band(w, 700, 3600) + 0.55 * tuned) * np.sqrt(np.clip(L, 0, 1)) * puff * (1 - 0.4 * dark)
    y += 0.35 * band(y, 520, 1150, 1)                       # the bamboo
    return low(y, 5200) * 0.2 * level


# ---------- the held harmony: many soft voices, no edge to them, breathing in and out ----------
def pad(chord, dur):
    att, rel = 2.6, 4.2
    n = int((dur + rel) * SR)
    t = np.arange(n) / SR
    env = smooth(t / att) * (1 - smooth((t - dur) / rel))
    out = np.zeros((2, n))
    for j, m in enumerate(chord):
        w = (0.95 if j == 0 else 0.62) * (0.8 if m > 60 else 1)
        for c in (0, 1):
            for det in (-0.045, 0.05):
                ph = 2 * np.pi * np.cumsum(hz(m + det * (1.3 if c else 1) + 0.02 * slow_noise(n, 0.3))) / SR + rng.random() * 6.28
                for h, a in ((1, 1), (2, .30), (3, .12), (4, .045), (5, .02)):
                    out[c] += w * a * np.sin(h * ph)
    return low(out, 900) * env * (1 + 0.06 * np.sin(2 * np.pi * 0.11 * t)) * 0.024


# ---------- the guqin: silk over wood, low and round, plucked by the flesh of the finger ----------
def qin(m, loud=1.0, slide=0.0):
    n = int(6.5 * SR)
    t = np.arange(n) / SR
    p = m + slide * smooth((t - 0.45) / 0.4) + 0.05 * np.sin(2 * np.pi * 3.1 * t) * smooth((t - 0.7) / 0.6) * np.exp(-t / 2)
    f0 = hz(p)
    y = np.zeros(n)
    for h in range(1, 15):
        f = h * f0 * np.sqrt(1 + 0.00006 * h * h)
        if hz(m) * h > 5000:
            break
        a = abs(np.sin(np.pi * h * 0.23)) / h ** 1.35
        y += a * np.exp(-t * (0.55 + 0.16 * h ** 1.35)) * np.sin(2 * np.pi * np.cumsum(f) / SR)
    y *= smooth(t / 0.012) * (1 - smooth((t - 5.2) / 1.3))
    y += 0.25 * band(y, 130, 330, 1)
    return low(y, 1900) * 0.14 * loud


def bowl(f=293.66):
    n = int(13 * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for r, a, d in ((1, 1, 4.2), (2.71, .28, 2.4), (5.15, .06, 1.1)):
        for det in (-0.0014, 0.0016):
            y += a * np.exp(-t / d) * np.sin(2 * np.pi * f * r * (1 + det) * t)
    return y * smooth(t / 0.05) * (1 - smooth((t - 10) / 3)) * 0.017


# ---------- the piece ----------
DD, GG, EM, CC, AS = (38, 45, 50, 57, 64), (43, 50, 55, 59), (40, 47, 55, 59, 62), (36, 48, 55, 62, 64), (45, 52, 57, 62)
S = ''
# each phrase is 16 beats: its notes (then the player breathes), the harmony under it, and the second xiao if it is there
P = {
    1: ([(A4, 3, S), (B4, 1, S), (D5, 4, 's'), (B4, 1.5, S), (A4, .5, S), (G4, 1, S), (A4, 3.6, 'g')], [(DD, 8), (GG, 4), (DD, 4)], None),
    2: ([(G4, 2, S), (A4, 1, S), (B4, 1, S), (A4, 2, 'g'), (G4, 1, S), (E4, 1, S), (D4, 5, 's')], [(GG, 4), (AS, 4), (DD, 8)], None),
    3: ([(D4, 1, S), (E4, 1, S), (G4, 2, S), (A4, 3, 's'), (B4, 1, S), (D5, 2, S), (E5, 2, 'g'), (D5, 2.8, S)], [(DD, 4), (GG, 4), (EM, 4), (GG, 4)], None),
    4: ([(E5, 1.5, S), (D5, .5, S), (B4, 2, S), (A4, 1, S), (G4, 1, S), (A4, 2, 'g'), (G4, 1, S), (E4, 1, S), (D4, 4.6, 's')], [(EM, 4), (AS, 4), (DD, 8)], [(B4 - 12, 4, S), (A4 - 12, 4, S), (A4 - 12, 5, S)]),
    5: ([(D5, 3, S), (E5, 1, S), (G5, 4, 's'), (E5, 1, S), (D5, 1, S), (B4, 1, S), (D5, 3.4, 'g')], [(GG, 4), (CC, 4), (EM, 4), (GG, 4)], [(B4 - 12, 4, S), (E4, 4, S), (E4, 3, S), (D4, 3.4, S)]),
    6: ([(A5, 3.5, S), (G5, .5, S), (E5, 2, S), (G5, 1, S), (E5, 1, S), (D5, 2, 's'), (B4, 1, S), (A4, 3.2, S)], [(DD, 4), (EM, 4), (GG, 4), (DD, 4)], [(D4, 4, S), (E4, 4, S), (D4, 3, S), (D4, 3.2, S)]),
    7: ([(B4, 2, S), (D5, 1, S), (E5, 1, S), (D5, 2, 'g'), (B4, 1, S), (A4, 1, S), (G4, 2, 's'), (A4, 1, S), (B4, 3.2, S)], [(EM, 4), (GG, 4), (CC, 4), (EM, 4)], None),
    8: ([(A4, 2, S), (G4, 1, S), (E4, 1, S), (G4, 2, 's'), (E4, 1, S), (D4, 1, S), (E4, 2, 'g'), (D4, 4.4, S)], [(DD, 4), (CC, 4), (AS, 2), (DD, 6)], None),
    9: ([(A4, 2.5, S), (B4, .5, S), (D5, 2, S), (E5, 3, 's'), (D5, 1, S), (B4, 1, S), (A4, 4, 'g')], [(DD, 4), (EM, 4), (GG, 2), (DD, 6)], [(D4, 4, S), (E4, 4, S), (D4, 5.5, S)]),
    10: ([(B4, 2, S), (A4, 1, S), (G4, 1, S), (A4, 3, 'g'), (G4, 1, S), (E4, 2, S), (D4, 6, 's')], [(GG, 4), (AS, 4), (EM, 2), (DD, 10)], None),
}
# the guqin, in the breaths: (beats after the start of the phrase, [(note, beats later, loudness, slide)])
Q = {
    2: (12.9, [(50, 0, .9, 0), (57, .5, .7, 0), (62, 1, .75, 0)]),
    4: (13.0, [(38, 0, 1, 0), (50, .5, .7, 0), (57, 1, .7, 0), (62, 1.5, .75, 0), (64, 2.5, .8, -2)]),
    6: (14.0, [(45, 0, .85, 0), (52, .5, .65, 0), (57, 1, .7, 0)]),
    8: (13.0, [(38, 0, 1, 0), (45, .5, .7, 0), (52, 1, .7, 0), (57, 1.5, .75, 0), (62, 2.5, .75, 0)]),
}
REST = {4: 3, 8: 3}  # beats of quiet between the parts


def reverb():
    n = int(5 * SR)
    t = np.arange(n) / SR
    ir = np.zeros((2, n))
    for lo, hi, rt in ((60, 350, 3.6), (350, 1400, 3.4), (1400, 3600, 2.3), (3600, 8000, 1.2)):
        for c in (0, 1):
            ir[c] += band(rng.standard_normal(n), lo, hi) * 10 ** (-3 * t / rt)
    ir *= smooth(t / 0.03)
    ir = np.concatenate([np.zeros((2, int(0.028 * SR))), ir], 1)
    return ir / np.sqrt((ir ** 2).sum(1, keepdims=True))


def play(job):
    """one sound, made on its own (each has its own seed, so the piece comes out the same every time)"""
    global rng
    seed, fn, args = job
    rng = np.random.default_rng(seed)
    return fn(*args)


def main(path):
    total = 6 * BEAT + sum(16 + REST.get(k, 0) for k in P) * BEAT + 13
    N = int(total * SR)
    dry, wet = np.zeros((2, N)), np.zeros((2, N))
    stems, score = {}, []
    put = lambda name, sound, at, pan=0.0, d=1.0, r=0.5: score.append((name, sound, at, pan, d, r))

    def mix(name, y, at, pan, d, r):
        i = int(at * SR)
        y = np.atleast_2d(y)[:, :max(0, N - i)]
        g = np.array([[np.cos((pan + 1) * np.pi / 4)], [np.sin((pan + 1) * np.pi / 4)]]) * 1.414
        s = y if y.shape[0] == 2 else y * g
        dry[:, i:i + s.shape[1]] += s * d
        wet[:, i:i + s.shape[1]] += s * r
        stems.setdefault(name, np.zeros(N))[i:i + s.shape[1]] += s.mean(0)

    put('bowl', (bowl,), 0.3, 0.2, 0.7, 0.6)
    put('pad', (pad, DD, 6 * BEAT), 0.2, r=0.4)
    for m, b, l in ((38, 1.5, .8), (45, 2, .6), (50, 2.5, .65), (57, 3, .7)):
        put('qin', (qin, m, l), b * BEAT, 0.28, 0.75, 0.42)
    t0 = 4.6 * BEAT
    for k, (notes, chords, second) in P.items():
        put('xiao', (breath, notes), t0, -0.08, 0.72, 0.52)
        if second:
            put('xiao2', (breath, second, 0.42, 0.5), t0, 0.3, 0.5, 0.6)
        b = 0
        for i, (ch, d) in enumerate(chords):
            last = i == len(chords) - 1
            put('pad', (pad, ch, (d + (REST.get(k, 0) if last else 0)) * BEAT), t0 + b * BEAT - 0.9, r=0.4)
            b += d
        if k in Q:
            at, fig = Q[k]
            for m, dt, l, sl in fig:
                put('qin', (qin, m, l, sl), t0 + (at + dt) * BEAT + rng.uniform(-.012, .012), 0.28, 0.75, 0.42)
        if k in (4, 8):
            put('bowl', (bowl,), t0 + 16.4 * BEAT, 0.2, 0.7, 0.6)
        t0 += (16 + REST.get(k, 0)) * BEAT
    for m, b, l in ((38, 0, .8), (45, .5, .6), (50, 1, .6), (57, 1.5, .65), (62, 2.5, .6)):  # the last word is the guqin's, very low
        put('qin', (qin, m, l), t0 - 1.6 * BEAT + b * BEAT * 1.15, 0.28, 0.7, 0.5)

    with ProcessPoolExecutor(6) as pool:
        for (name, _, *how), y in zip(score, pool.map(play, [(100 + i, x[1][0], x[1][1:]) for i, x in enumerate(score)])):
            mix(name, y, *how)
    ir = reverb()
    out = dry + np.stack([fftconvolve(wet[c], ir[c])[:N] for c in (0, 1)]) * 0.9
    out = sosfiltfilt(butter(2, 45, 'high', fs=SR, output='sos'), out)
    t = np.arange(N) / SR
    out *= smooth(t / 1.5) * (1 - smooth((t - total + 6) / 5.8))
    # quiet in the file itself: an iPhone ignores the volume a page asks for
    out *= 10 ** (-28 / 20) / np.sqrt(np.mean(out[:, SR * 8:-SR * 15] ** 2))
    out = np.tanh(out * 1.1) / 1.1
    print('seconds', round(total, 1), 'peak', round(20 * np.log10(np.abs(out).max()), 1), 'dB')
    import wave
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((out.T * 32767).astype('<i2').tobytes())
    if len(sys.argv) > 2:
        np.savez(sys.argv[2], **{k: v[::1].astype('f4') for k, v in stems.items()})


if __name__ == '__main__':
    main(sys.argv[1])
