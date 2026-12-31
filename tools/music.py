"""The award night's sounds, written and played by this file alone: no samples, no outside recordings, so nothing to license.
   python3 tools/music.py OUT_DIR award        writes roll and fan as wav
   for f in roll fan; do ffmpeg -y -i OUT/$f.wav -ar 32000 -codec:a libmp3lame -b:a 64k public/assets/audio/$f.mp3; done
   Without "award" it also plays m1 m2 m3, the menu tunes the game had before its two songs."""
import sys, wave
import numpy as np
SR = 32000
R = np.random.default_rng(11)
TAU = 2 * np.pi
def hz(m): return 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def n(s):  # 'F#4' -> midi
    k = NOTE[s[0]]; i = 1
    while s[i] in '#b': k += 1 if s[i] == '#' else -1; i += 1
    return k + 12 * (int(s[i:]) + 1)
def t_(d): return np.arange(int(d * SR)) / SR

class Song:
    def __init__(s, bpm, bars, tail=3.0, swing=0.0):
        s.st = 60 / bpm / 4; s.sw = swing; s.len = int((bars * 16 * s.st + tail) * SR); s.stem = {}
    def at(s, bar, step): return (bar * 16 + step + (s.sw if int(step) % 2 == 1 and float(step).is_integer() else 0)) * s.st
    def put(s, stem, x, t, g=1.0, pan=0.0, hum=0.004):
        b = s.stem.setdefault(stem, np.zeros((2, s.len))); i = int(max(0, t + R.normal(0, hum)) * SR); e = min(s.len, i + x.shape[-1])
        if e <= i: return
        if x.ndim == 1: a = (pan + 1) * np.pi / 4; b[0, i:e] += x[:e - i] * g * np.cos(a) * 1.414; b[1, i:e] += x[:e - i] * g * np.sin(a) * 1.414
        else: b[:, i:e] += x[:, :e - i] * g

def fade(x, a=0.002, r=0.02):
    n1, n2 = max(1, int(a * SR)), max(1, int(r * SR)); x = x.copy(); n1 = min(n1, x.shape[-1]); n2 = min(n2, x.shape[-1]); x[..., :n1] *= np.linspace(0, 1, n1); x[..., -n2:] *= np.linspace(1, 0, n2); return x
def eq(x, pts):
    """a smooth fixed curve: [(hz, db), …]"""
    N = x.shape[-1]; X = np.fft.rfft(x); f = np.maximum(np.fft.rfftfreq(N, 1 / SR), 10); X *= 10 ** (np.interp(np.log2(f), np.log2([p[0] for p in pts]), [p[1] for p in pts]) / 20); return np.fft.irfft(X, N)

# ───────── instruments ─────────
def pluck(m, d, bright=0.6, damp=0.996, body=True):
    """a plucked string: a burst of noise going round a delay line, one period at a time"""
    f = float(hz(m)); N = max(2, int(round(SR / f - 0.5))); L = int(d * SR); z = R.uniform(-1, 1, N); k = int(1 + (1 - bright) * 7); z = np.convolve(np.r_[z, z[:k]], np.ones(k) / k, 'same')[:N]; z -= z.mean()
    p = max(1, int(N * 0.18)); z = z - np.roll(z, p) * 0.7; out = np.empty(L + N); prev = z; i = 0; g = damp ** (N / 100)
    while i < L: out[i:i + N] = prev; prev = g * 0.5 * (prev + np.roll(prev, 1)); i += N
    x = out[:L]; x = x / (np.abs(x).max() + 1e-9); real = SR / (N + 0.5); r = f / real; x = np.interp(np.arange(int(L / r)) * r, np.arange(L), x); return fade(x, 0.001, min(0.06, d * 0.3))
def ep(m, d, v=0.7):
    """electric piano: a tine and a bell above it"""
    f = float(hz(m)); t = t_(d); e = np.exp(-t * (1.0 + f / 900)); md = np.sin(TAU * f * t) * (0.55 + 1.3 * v) * np.exp(-t * 3.2); x = np.sin(TAU * f * t + md) * e + 0.16 * v * np.sin(TAU * f * 14 * t) * np.exp(-t * 26) * (f * 14 < SR * 0.45) + 0.22 * np.sin(TAU * f * 2 * t) * e * np.exp(-t * 2); return fade(x * 0.7, 0.003, min(0.12, d * 0.4))
def mallet(m, d, v=0.8):
    """thumb piano: a warm bar with two odd overtones"""
    f = float(hz(m)); t = t_(d); x = np.sin(TAU * f * t) * np.exp(-t * 4.2) + 0.32 * np.sin(TAU * f * 2.0 * t + 0.4) * np.exp(-t * 7) + 0.20 * v * np.sin(TAU * f * 5.4 * t) * np.exp(-t * 24) * (f * 5.4 < SR * 0.45) + 0.05 * R.normal(0, 1, t.size) * np.exp(-t * 160); return fade(x * 0.8, 0.001, min(0.05, d * 0.3))
def additive(m, d, a, r, cut, cents=(0,), vib=0.0, bloom=0.0, odd=1.0, roll=1.0):
    """many sines under one moving lid: strings, brass, pads. cut is where the lid sits, bloom how fast it opens"""
    f0 = float(hz(m)); t = t_(d + r); L = t.size; env = np.minimum(1, t / max(a, 1e-3)); env = env ** 0.7; k = int(d * SR); env[k:] *= np.exp(-(t[k:] - d) * 5 / max(r, 0.02)); lid = cut * (1 - np.exp(-t / bloom) * 0.75 if bloom else np.ones(L)); out = np.zeros((2, L)); vb = vib * np.sin(TAU * 5.3 * t + R.uniform(0, 6)) * np.minimum(1, t / 0.35)
    for j, c in enumerate(cents):
        f = f0 * 2 ** ((c + vb) / 1200); ph = TAU * np.cumsum(f) / SR + R.uniform(0, 6) if vib else TAU * f0 * 2 ** (c / 1200) * t + R.uniform(0, 6); x = np.zeros(L)
        for h in range(1, 40):
            if f0 * h > min(SR * 0.45, cut * 3): break
            x += (odd if h % 2 == 0 else 1) * h ** -roll * np.exp(-(f0 * h / lid) ** 2) * np.sin(h * ph + h * h * 0.7)
        p = 0 if len(cents) == 1 else (j / (len(cents) - 1) - 0.5) * 1.3; q = (p + 1) * np.pi / 4; out[0] += x * np.cos(q); out[1] += x * np.sin(q)
    return fade(out * env / len(cents) ** 0.6, 0.002, 0.02)
def brass(m, d, v=0.8): return additive(m, d, 0.035, 0.12, 900 + 2600 * v, (-6, 5), vib=9, bloom=0.05, roll=0.75) * 0.5
def strings(m, d, v=0.7, a=0.12): return additive(m, d, a, 0.35, 1500 + 1800 * v, (-11, -3, 4, 12), vib=6, roll=1.0) * 0.5
def pad(m, d, cut=900): return additive(m, d, 0.5, 0.9, cut, (-9, 0, 9), roll=1.1) * 0.5
def bass(m, d, v=0.8, growl=0.5):
    f = float(hz(m)); t = t_(d); e = np.exp(-t * 1.6) * (0.75 + 0.25 * np.exp(-t * 18)); x = sum(h ** -1.15 * np.exp(-(f * h / (190 + 620 * growl * np.exp(-t * 9) + 90)) ** 2) * np.sin(TAU * f * h * t) for h in range(1, 14)); return fade(np.tanh(x * e * 1.5 * v) * 0.85, 0.004, min(0.05, d * 0.3))

# ───────── drums ─────────
def noise(d): return R.normal(0, 1, int(d * SR))
def band(x, lo, hi): return eq(np.r_[x, np.zeros(SR // 8)], [(10, -70), (lo * 0.6, -30), (lo, 0), (hi, 0), (min(hi * 1.6, 15900), -24), (16000, -40)])[:x.size]
def kick(v=1.0, lo=48, d=0.34): t = t_(d); f = lo + 95 * np.exp(-t * 42); return fade((np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * 9.5) + 0.18 * band(noise(d), 1500, 5000) * np.exp(-t * 240)) * v, 0.001, 0.03)
def snare(v=1.0, tone=188, d=0.22, wires=1.0): t = t_(d); return fade((0.55 * np.sin(TAU * tone * t) * np.exp(-t * 26) + 0.5 * wires * band(noise(d), 1600, 9000) * np.exp(-t * 21)) * v, 0.001, 0.02)
def rim(v=1.0): t = t_(0.09); return fade((np.sin(TAU * 1720 * t) * np.exp(-t * 95) + 0.6 * np.sin(TAU * 830 * t) * np.exp(-t * 70) + 0.25 * band(noise(0.09), 2500, 9000) * np.exp(-t * 150)) * 0.6 * v, 0.0005, 0.01)
def hat(v=1.0, d=0.05): t = t_(max(d * 3, 0.06)); return fade(band(noise(max(d * 3, 0.06)), 7000, 14500) * np.exp(-t / d * 1.6) * 0.32 * v, 0.0005, 0.01)
def shaker(v=1.0): d = 0.075; t = t_(d); return fade(band(noise(d), 4800, 12500) * np.sin(np.pi * np.minimum(1, t / d)) ** 1.6 * 0.30 * v, 0.004, 0.01)
def conga(m, v=1.0, slap=0.0): d = 0.30; t = t_(d); f = hz(m) * (1 + 0.10 * np.exp(-t * 45)); return fade((np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * (13 + 16 * slap)) + 0.35 * np.sin(TAU * np.cumsum(f) * 1.52 / SR) * np.exp(-t * 34) + (0.08 + 0.4 * slap) * band(noise(d), 900, 5200) * np.exp(-t * 120)) * 0.75 * v, 0.001, 0.02)
def talk(m, v=1.0, bend=5):  # the talking drum: squeezed, so its note climbs
    d = 0.42; t = t_(d); f = hz(m) * 2 ** (bend / 12 * np.sin(np.pi * np.minimum(1, t / 0.30)) ** 2); return fade((np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * 8.5) + 0.25 * np.sin(TAU * 2.2 * np.cumsum(f) / SR) * np.exp(-t * 20)) * 0.7 * v, 0.002, 0.03)
def bell(v=1.0): t = t_(0.20); return fade((np.sin(TAU * 845 * t) + 0.7 * np.sin(TAU * 1268 * t) + 0.3 * np.sin(TAU * 2530 * t)) * np.exp(-t * 26) * 0.32 * v, 0.0005, 0.02)
def clap(v=1.0): d = 0.24; t = t_(d); e = sum(np.where(t >= o, np.exp(-(t - o) * (150 if o < 0.024 else 26)), 0) for o in (0, 0.009, 0.018, 0.026)); return fade(band(noise(d), 1000, 7000) * e * 0.34 * v, 0.0005, 0.02)
def tom(m, v=1.0): d = 0.5; t = t_(d); f = hz(m) * (1 + 0.35 * np.exp(-t * 26)); return fade((np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * 7) + 0.12 * band(noise(d), 700, 4000) * np.exp(-t * 60)) * v, 0.001, 0.04)
def crash(v=1.0, d=2.6): t = t_(d); return fade(np.stack([band(noise(d), 3200, 14000), band(noise(d), 3000, 13500)]) * np.exp(-t * 1.9) * 0.20 * v, 0.002, 0.2)
def swell(d, v=1.0): t = t_(d); return fade(np.stack([band(noise(d), 2600, 12500), band(noise(d), 2400, 12000)]) * (t / d) ** 2.6 * 0.24 * v, 0.01, 0.02)
def claps(d, v=1.0):
    """an audience: thousands of hands, none of them together"""
    L = int(d * SR); x = np.zeros((2, L)); one = [band(noise(0.03), 700 + 500 * i, 3500 + 700 * i) * np.exp(-t_(0.03) * 170) for i in range(6)]
    for _ in range(int(d * 420)):
        i = int(R.uniform(0, L - 1000)); s = i / L; a = min(1, s * 9) * (1 - s) ** 0.8 * R.uniform(0.3, 1); p = R.uniform(0, 1); h = one[R.integers(6)]; x[0, i:i + h.size] += h * a * p; x[1, i:i + h.size] += h * a * (1 - p)
    return x * 0.12 * v

# ───────── the room and the desk ─────────
def verb(x, sec=1.6, dark=5000, pre=0.018):
    d = int(sec * 1.3 * SR); t = np.arange(d) / SR; h = np.stack([R.normal(0, 1, d), R.normal(0, 1, d)]) * np.exp(-t * 6.9 / sec); h = np.pad(h, ((0, 0), (int(pre * SR), 0))); h = eq(h, [(10, -40), (180, -14), (400, 0), (dark, -3), (min(dark * 2, 15000), -22), (16000, -40)]); h /= np.sqrt((h ** 2).sum(1, keepdims=True)); N = x.shape[1] + h.shape[1]; M = 1 << int(np.ceil(np.log2(N))); return np.fft.irfft(np.fft.rfft(x, M) * np.fft.rfft(h, M), M)[:, :x.shape[1]]
def echo(x, sec, fb=0.35, k=4):
    y = np.zeros_like(x); s = int(sec * SR)
    for i in range(1, k + 1): y[:, s * i:] += (x[::-1] if i % 2 else x)[:, :-s * i] * fb ** i
    return y
def duck(x, key, amt):  # everything leans back a little when the kick lands
    e = np.abs(key).max(0); w = int(0.012 * SR); e = np.convolve(e, np.ones(w) / w, 'same'); a = np.exp(-1 / (0.11 * SR)); b = e[::32].copy()
    for i in range(1, b.size): b[i] = max(b[i], b[i - 1] * a ** 32)
    g = 1 - amt * np.minimum(1, np.interp(np.arange(e.size), np.arange(b.size) * 32, b) / (b.max() + 1e-9)); return x * g
def rms(x): return float(np.sqrt((x ** 2).mean()))
def loud(x):  # level of the busy parts, weighted roughly as an ear hears it
    y = eq(x, [(10, -40), (60, -14), (120, -7), (400, -1), (1000, 0), (3000, 3), (8000, 1), (16000, -8)]); k = SR // 2; b = np.sqrt((y[:, :y.shape[1] // k * k].reshape(2, -1, k) ** 2).mean((0, 2))); return float(np.sqrt((b[b > b.max() * 0.3] ** 2).mean()))
def desk(s, mix, name, level=0.125, room=(1.6, 5000), show=False):
    """mix: stem -> (level 0..1 of its own loudness, room, echo seconds, duck). Every stem is first set to the same loudness."""
    out = np.zeros((2, s.len)); wet = np.zeros((2, s.len)); key = s.stem.get('kick', np.zeros((2, s.len)))
    for k, x in s.stem.items():
        g, rv, ec, dk = mix[k]; y = x * (0.1 * g / (loud(x) + 1e-9)); y = duck(y, key, dk) if dk else y; y = y + echo(y, ec) if ec else y; out += y; wet += y * rv
    out += verb(wet, *room); out = eq(out, [(10, -30), (32, -8), (50, -2.2), (120, -1.6), (250, -0.5), (900, 0.8), (3000, 2.2), (8000, 1.0), (16000, -1)]); out *= level / loud(out); out = np.tanh(out * 1.15) / 1.15; e = int(0.6 * SR); out[:, -e:] *= np.linspace(1, 0, e) ** 2; save(name, out); return out
def save(name, x):
    p = np.abs(x).max(); x = x * min(1, 0.92 / p); d = (np.clip(x, -1, 1).T * 32767).astype('<i2')
    with wave.open(f'{OUT}/{name}.wav', 'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes(d.tobytes())
    print(name, f'{x.shape[1] / SR:.1f}s peak {p:.2f} loud {loud(x):.3f}')
def tune(s, stem, voice, bar, L, g=1.0, pan=0.0, up=0, hold=1.0, extra=0.0, **k):
    """a line of notes: 'F#5:0-3 E5:3-6' inside one bar, a list for several bars"""
    for i, l in enumerate(L):
        for q in l.split():
            m, r = q.split(':'); a, b = map(float, r.split('-')); d = (b - a) * s.st * hold + extra; s.put(stem, voice(n(m) + up, d, **k), s.at(bar + i, a), g * R.uniform(0.86, 1.0), pan)

# ───────── 1. Floodlights: a highlife groove for the walk to the ground ─────────
def floodlights():
    s = Song(104, 33, 2.6); CH = {'Bm': ['B3', 'D4', 'F#4', 'A4', 'B4', 'D5'], 'G': ['B3', 'D4', 'G4', 'B4', 'D5', 'F#5'], 'D': ['A3', 'D4', 'F#4', 'A4', 'D5', 'F#5'], 'A': ['A3', 'C#4', 'E4', 'A4', 'C#5', 'E5']}; ROOT = {'Bm': 'B1', 'G': 'G1', 'D': 'D2', 'A': 'A1'}
    A, B = ['Bm', 'G', 'D', 'A'], ['G', 'A', 'Bm', 'D']; prog = A * 3 + A * 2 + B + A * 2; prog = prog[:32]
    for b, c in enumerate(prog):
        T = [n(x) for x in CH[c]]; full = 4 <= b < 20 or b >= 24; mid = 20 <= b < 24; last = b % 4 == 3
        for st, k in zip([0, 2, 3, 5, 6, 8, 10, 11, 13, 14], ([1, 3, 2, 4, 3, 5, 4, 3, 2, 3] if b % 2 == 0 else [2, 4, 3, 5, 4, 3, 5, 4, 3, 1])): s.put('gtr1', pluck(T[k], 0.42, 0.72, 0.992), s.at(b, st), R.uniform(0.7, 1.0) * (1 if st % 4 else 1.12), -0.45)
        if b >= 4 and not mid:
            for st in (2, 6, 10, 14) if b % 2 else (2, 6, 7, 10, 14):
                for k in (2, 4): s.put('gtr2', pluck(T[k] + (12 if T[k] < 62 else 0), 0.13, 0.55, 0.97), s.at(b, st), R.uniform(0.7, 0.95), 0.5)
        r = n(ROOT[c])
        if full:
            for st, d, m in ((0, 2.6, 0), (3, 2.6, 0), (6, 2.8, 7), (10, 1.8, 12), (12, 1.8, 7), (14, 1.6, 10 if c in ('Bm', 'A') else 9)): s.put('bass', bass(r + m, d * s.st, 0.8 if st else 0.95), s.at(b, st), 1.0 if st in (0, 6) else 0.85)
        elif mid: s.put('bass', bass(r, 13 * s.st, 0.7, 0.25), s.at(b, 0), 0.9)
        for st in range(16): s.put('shk', shaker([1, 0.45, 0.8, 0.5][st % 4]), s.at(b, st), 1 if b >= 2 else 0.7, 0.25)
        if full:
            for st, v in ((0, 1), (7, 0.55), (8, 0.92), (11, 0.7)): s.put('kick', kick(v), s.at(b, st), hum=0.001)
            for st, v in ((3, 0.85), (6, 1), (12, 1)) + (((14, 0.5), (15, 0.7)) if last else ()): s.put('rim', rim(v) if st < 12 or b < 8 else snare(v * 0.9, wires=0.7), s.at(b, st), hum=0.002, pan=-0.1)
            for st in (4, 12): s.put('hat', hat(0.9, 0.11), s.at(b, st + 2), 0.8, 0.15)
        if b >= 2:
            for st, m, sl in ((2, 62, 0), (5, 62, 1), (9, 55, 0), (10, 55, 0), (13, 62, 0), (15, 57, 0)): s.put('cng', conga(m, R.uniform(0.7, 1), sl), s.at(b, st), 1, -0.3)
        if last and b > 4: s.put('talk', talk(50, 1, 6), s.at(b, 8), 1, 0.35); s.put('talk', talk(53, 0.9, 7), s.at(b, 11), 1, 0.35); s.put('talk', talk(50, 0.8, 4), s.at(b, 14), 1, 0.35)
        if b >= 8 and full:
            for st in (0, 3, 6, 10, 12): s.put('bell', bell(0.9 if st in (0, 6) else 0.6), s.at(b, st), 1, 0.4)
        for m in (T[0], T[1], T[2], T[3]) if (mid or b >= 24 or b < 4) else (): s.put('pad', pad(m, 16 * s.st, 1000), s.at(b, 0), 0.9)
    L = ['F#5:0-3 E5:3-6 D5:6-8 B4:10-12 D5:12-14 E5:14-16', 'D5:0-6 B4:8-10 A4:10-12 B4:12-16', 'A4:2-4 D5:4-6 E5:6-8 F#5:8-12 A5:12-14 F#5:14-16', 'E5:0-6 C#5:8-10 D5:10-12 E5:12-16', 'F#5:0-3 A5:3-6 F#5:6-8 E5:10-12 D5:12-14 E5:14-16', 'D5:0-4 E5:4-6 D5:6-8 B4:8-14', 'A4:0-2 B4:2-4 D5:4-8 F#5:8-10 E5:10-12 D5:12-16', 'E5:0-3 D5:3-6 C#5:6-10 A4:10-16']
    tune(s, 'lead', mallet, 8, L, extra=0.5); M = ['B4:0-4 D5:4-8 G5:8-14 F#5:14-16', 'E5:0-8 C#5:8-12 E5:12-16', 'F#5:0-6 D5:6-8 B4:8-16', 'A4:0-4 D5:4-8 F#5:8-16']; tune(s, 'lead', mallet, 20, M, extra=0.6); tune(s, 'lead', mallet, 24, L, extra=0.5); tune(s, 'lead2', mallet, 24, L, up=-12, extra=0.4, g=0.8)
    H = ['', 'G4:6-7.5 G4:8-9.5 A4:11-12 B4:12-15.5', '', 'A4:6-7.5 A4:8-9.5 B4:11-12 C#5:12-15.5', '', 'B4:6-7.5 B4:8-9.5 A4:11-12 G4:12-15.5', '', 'C#5:6-7.5 C#5:8-9.5 D5:11-12 E5:12-15.5']
    for b0 in (16, 24): tune(s, 'horn', brass, b0, H[:4] if b0 == 16 else H, 1, 0.12); tune(s, 'horn', brass, b0, H[:4] if b0 == 16 else H, 0.7, -0.12, up=-12)
    e = s.at(32, 0); s.put('kick', kick(1), e); s.put('bass', bass(n('D2'), 2.4, 0.9), e); s.put('crash', crash(0.8), e)
    for i, m in enumerate(['D4', 'A4', 'D5', 'E5', 'F#5', 'A5']): s.put('gtr1', pluck(n(m), 2.4, 0.7, 0.997), e + i * 0.035, 1.1, -0.45 + i * 0.12)
    for m in ('D4', 'F#4', 'A4', 'E5'): s.put('pad', pad(n(m), 0.9, 1000), e, 1)
    s.put('lead', mallet(n('D6'), 1.6), e + 0.22, 0.8)
    return desk(s, dict(gtr1=(1.0, .10, 0, 0), gtr2=(.55, .12, 0, 0), bass=(.80, 0, 0, .30), kick=(.72, .03, 0, 0), rim=(.62, .16, 0, 0), hat=(.18, .05, 0, 0), shk=(.27, .06, 0, 0), cng=(.50, .14, 0, 0), talk=(.52, .22, 0, 0), bell=(.22, .16, 0, 0), pad=(.42, .25, 0, .25), lead=(.95, .20, 3 * s.st, 0), lead2=(.40, .15, 0, 0), horn=(.62, .24, 0, 0), crash=(.35, .2, 0, 0)), 'm1', room=(1.3, 5200))

# ───────── 2. Sunday League: slow keys for reading the post ─────────
def sunday():
    s = Song(80, 25, 3.4, swing=0.28); CH = {'F': ['A3', 'C4', 'E4', 'G4'], 'Em': ['G3', 'B3', 'D4', 'F#4'], 'Dm': ['F3', 'A3', 'C4', 'E4'], 'C': ['E3', 'G3', 'B3', 'D4'], 'Am': ['G3', 'C4', 'E4', 'B4'], 'G': ['F3', 'A3', 'B3', 'E4']}; ROOT = {'F': 'F1', 'Em': 'E1', 'Dm': 'D2', 'C': 'C2', 'Am': 'A1', 'G': 'G1'}; CH['Em'] = ['G3', 'B3', 'D4', 'E4']
    A, B = ['F', 'Em', 'Dm', 'C'], ['Am', 'Dm', 'G', 'C']; prog = A * 3 + B + A * 2
    for b, c in enumerate(prog):
        T = [n(x) for x in CH[c]]; r = n(ROOT[c]); on = b >= 2; soft = 12 <= b < 14
        for st, d, v in ((0, 6.5, 0.75), (7, 3, 0.5), (10, 6, 0.62)) if b % 2 == 0 else ((0, 9, 0.75), (10, 3, 0.5), (14, 2, 0.42)):
            for i, m in enumerate(T): s.put('keys', ep(m, d * s.st + 0.25, v), s.at(b, st) + i * 0.012, v, -0.25 + i * 0.16)
        if on:
            for st, d, m in ((0, 6, 0), (7, 2.5, 0), (10, 4, 7), (14, 1.8, 12)): s.put('bass', bass(r + m, d * s.st, 0.75, 0.22), s.at(b, st), 1 if st == 0 else 0.8)
            for st, v in ((0, 1), (7, 0.6), (10, 0.85)): s.put('kick', kick(v, 46, 0.3), s.at(b, st), hum=0.002)
            if not soft:
                for st in (4, 12): s.put('snr', snare(0.8, 172, 0.2, 0.8), s.at(b, st) + 0.012); s.put('snr', rim(0.5), s.at(b, st) + 0.012)
                if b % 4 == 3: s.put('snr', snare(0.4, 172, 0.12, 0.7), s.at(b, 15))
        for st in range(0, 16, 2) if on else (): s.put('hat', hat(0.9 if st % 4 == 0 else 0.6, 0.03), s.at(b, st + (0.55 if st % 4 == 2 else 0)), 1, 0.3)
        for st in range(16) if b >= 8 else (): s.put('shk', shaker([.9, .4, .7, .45][st % 4]), s.at(b, st), 1, -0.35)
        for m in T[1:]: s.put('pad', pad(m, 16 * s.st, 700), s.at(b, 0), 1)
    L = ['A4:2-4 C5:4-6 E5:6-12', 'G4:4-6 B4:6-8 D5:8-14', 'C5:0-2 D5:2-4 F5:4-8 E5:8-10 C5:10-14', 'D5:0-4 G4:4-6 B4:6-14', 'E5:2-4 G5:4-6 A5:6-10 G5:10-12 E5:12-16', 'D5:2-6 B4:6-8 G4:8-14', 'A4:0-2 C5:2-4 D5:4-6 E5:6-8 F5:8-12 A5:12-14 G5:14-16', 'E5:0-12']
    g = lambda m, d: pluck(m, d, 0.35, 0.9965); tune(s, 'gtr', g, 4, L, extra=0.5, pan=0.2); M = ['C5:0-3 E5:3-8 B4:8-14', 'A4:0-4 C5:4-6 F5:6-12 E5:12-16', 'D5:0-6 B4:6-8 A4:8-10 F4:10-14', 'G4:2-6 B4:6-8 D5:8-16']; tune(s, 'bells', mallet, 12, M, extra=0.7, pan=-0.2); tune(s, 'gtr', g, 16, L, extra=0.5, pan=0.2); tune(s, 'bells', mallet, 16, ['', 'D6:10-12 B5:12-16', '', 'G5:8-10 B5:10-12 D6:12-16', '', 'B5:10-12 D6:12-16', '', 'B5:4-6 G5:6-8 E5:8-14'], extra=0.7, pan=-0.25, g=0.6)
    e = s.at(24, 0)
    for i, m in enumerate(['C2', 'E3', 'G3', 'B3', 'D4', 'G4']): s.put('keys', ep(n(m), 3.0, 0.7), e + i * 0.03, 0.9, -0.3 + i * 0.12)
    s.put('bass', bass(n('C2'), 2.6, 0.7, 0.2), e); s.put('kick', kick(0.8, 46, 0.3), e); s.put('gtr', pluck(n('E5'), 2.6, 0.35, 0.998), e + 0.25, 0.7, 0.2)
    return desk(s, dict(keys=(1.0, .18, 0, .18), bass=(.78, 0, 0, .2), kick=(.58, .03, 0, 0), snr=(.46, .18, 0, 0), hat=(.15, .06, 0, 0), shk=(.10, .06, 0, 0), pad=(.36, .3, 0, .25), gtr=(.92, .22, 3 * s.st, 0), bells=(.50, .32, 3 * s.st, 0)), 'm2', room=(1.8, 4200))

# ───────── 3. Cup Night: strings, drums and brass ─────────
def cup():
    s = Song(124, 37, 3.6); CH = {'Dm': ['D3', 'A3', 'D4', 'F4', 'A4'], 'Bb': ['D3', 'Bb3', 'D4', 'F4', 'Bb4'], 'F': ['C3', 'A3', 'C4', 'F4', 'A4'], 'C': ['C3', 'G3', 'C4', 'E4', 'G4'], 'Gm': ['D3', 'Bb3', 'D4', 'G4', 'Bb4']}; ROOT = {'Dm': 'D2', 'Bb': 'Bb1', 'F': 'F1', 'C': 'C2', 'Gm': 'G1'}
    A, B = ['Dm', 'Bb', 'F', 'C'], ['Gm', 'Bb', 'F', 'C']; prog = A * 5 + B * 2 + A * 2
    for b, c in enumerate(prog):
        T = [n(x) for x in CH[c]]; r = n(ROOT[c]); full = 4 <= b < 20 or b >= 28; lift = 20 <= b < 28; big = b >= 28 or 12 <= b < 20
        O = [T[2], T[4], T[3], T[4]] * 4
        for st in range(16) if b >= 12 else range(0, 16, 2): s.put('ost', strings(O[st if b >= 12 else st // 2], 0.75 * s.st * (1 if b >= 12 else 1.7), 0.75 if st % 4 == 0 else 0.55, 0.012), s.at(b, st), 1 if st % 4 == 0 else 0.72, 0.25, 0.003)
        for m in T[1:4]: s.put('str', strings(m, 15.5 * s.st, 0.5 if not big else 0.8, 0.25), s.at(b, 0), 1)
        s.put('low', strings(r + 12, 15.5 * s.st, 0.4, 0.06), s.at(b, 0), 1, -0.2)
        if full or lift:
            for st in range(0, 16, 2): s.put('bass', bass(r + (12 if st in (6, 14) else 0), 1.7 * s.st, 0.8, 0.45), s.at(b, st), 1 if st % 8 == 0 else 0.8)
        if full:
            for st, v in ((0, 1), (6, 0.7), (8, 0.95), (11, 0.6)): s.put('kick', kick(v, 47, 0.32), s.at(b, st), hum=0.001)
            for st in (4, 12): s.put('snr', snare(0.95, 196, 0.24), s.at(b, st), hum=0.002); s.put('clp', clap(1), s.at(b, st), 1, 0.1)
            for st in range(0, 16, 2): s.put('hat', hat(0.85 if st % 4 == 2 else 0.5, 0.035), s.at(b, st), 1, 0.3)
        if lift or b < 4:
            for st, m, v in ((0, 38, 1), (3, 38, .6), (6, 41, .8), (8, 38, .9), (11, 43, .7), (14, 41, .8)): s.put('tom', tom(m, v * (0.7 if b < 4 else 1)), s.at(b, st), 1, (m - 40) * 0.12)
        if b in (3, 11, 19, 27, 31):
            for i, st in enumerate((8, 10, 12, 13, 14, 15)): s.put('tom', tom(48 - i * 2, 0.7 + i * 0.05), s.at(b, st), 1, 0.4 - i * 0.16)
            s.put('swl', swell(8 * s.st), s.at(b, 8), 1)
        if b in (4, 12, 20, 28, 32): s.put('crash', crash(1), s.at(b, 0))
    L = ['D4:0-6 F4:6-8 A4:8-15.5', 'Bb4:0-6 A4:6-8 F4:8-15.5', 'C5:0-6 A4:6-8 F4:8-12 G4:12-16', 'G4:0-12 E4:12-15.5', 'D4:0-4 A4:4-8 D5:8-15.5', 'D5:0-6 C5:6-8 Bb4:8-12 A4:12-16', 'A4:0-6 C5:6-8 F5:8-15.5', 'E5:0-6 D5:6-8 C5:8-15.5']
    tune(s, 'brs', brass, 12, L, 1, -0.1, hold=0.96); tune(s, 'brs', brass, 12, L, 0.55, 0.15, up=-12, hold=0.96); K = ['Bb4:0-8 D5:8-16', 'D5:0-6 C5:6-8 Bb4:8-16', 'A4:0-8 C5:8-16', 'G4:0-8 C5:8-12 E5:12-16', 'G5:0-8 D5:8-16', 'F5:0-6 D5:6-8 Bb4:8-16', 'C5:0-8 F5:8-16', 'E5:0-8 G5:8-16']; tune(s, 'vln', strings, 20, K, 1, 0.1, a=0.08); tune(s, 'vln', strings, 20, K, 0.6, -0.1, up=-12, a=0.08)
    tune(s, 'brs', brass, 28, L, 1, -0.1, hold=0.96); tune(s, 'brs', brass, 28, L, 0.55, 0.15, up=-12, hold=0.96); C2 = ['F4:0-6 A4:6-8 D5:8-15.5', 'D5:0-6 D5:6-8 Bb4:8-15.5', 'F5:0-6 C5:6-8 A4:8-12 C5:12-16', 'C5:0-12 G4:12-15.5', 'F4:0-4 D5:4-8 F5:8-15.5', 'F5:0-6 F5:6-8 D5:8-12 D5:12-16', 'C5:0-6 F5:6-8 A5:8-15.5', 'G5:0-6 G5:6-8 E5:8-15.5']; tune(s, 'vln', strings, 28, C2, 0.8, 0.2, up=12, a=0.05)
    e = s.at(36, 0); s.put('kick', kick(1, 47), e); s.put('crash', crash(1.1, 3.4), e); s.put('tom', tom(38, 1), e); s.put('bass', bass(n('D2'), 2.4, 0.9), e)
    for m in ('D3', 'A3', 'D4', 'F#4', 'A4', 'D5'): s.put('str', strings(n(m), 2.2, 0.8, 0.05), e, 1.1); s.put('brs', brass(n(m), 2.0, 0.8), e, 0.6)
    return desk(s, dict(ost=(.72, .16, 0, .2), str=(.62, .24, 0, .22), low=(.40, .1, 0, .15), bass=(.70, 0, 0, .3), kick=(.74, .05, 0, 0), snr=(.62, .2, 0, 0), clp=(.40, .22, 0, 0), hat=(.17, .05, 0, 0), tom=(.70, .22, 0, 0), swl=(.30, .2, 0, 0), crash=(.34, .2, 0, 0), brs=(1.0, .22, 0, 0), vln=(.80, .26, 0, 0)), 'm3', room=(2.0, 5200))

# ───────── the award: a drum roll, then the crown ─────────
def award():
    s = Song(120, 2, 0.2); T = 2.7
    for i in range(int(T * 26)): x = i / (T * 26); s.put('snr', snare(0.25 + 0.75 * x, 196, 0.13), i / 26, 1, 0.06 * (-1) ** i, 0.002)
    for i in range(14): s.put('tom', tom(34, 0.4 + 0.6 * i / 14), i * T / 14, 1)
    s.put('swl', swell(T, 1), 0, 1); s.len = int((T + 0.25) * SR); s.stem = {k: v[:, :s.len] for k, v in s.stem.items()}; desk(s, dict(snr=(.9, .16, 0, 0), tom=(.6, .2, 0, 0), swl=(.35, .1, 0, 0)), 'roll', room=(1.2, 5000))
    s = Song(112, 4, 1.0); L = ['A4:0-1.3 A4:1.33-2.6 A4:2.67-4 D5:4-10 A4:10-12 D5:12-13.3 E5:13.3-14.6 F#5:14.6-16', 'A5:0-8 G5:8-10 F#5:10-12 E5:12-16', 'F#5:0-15']; tune(s, 'brs', brass, 0, L, 1, -0.1, hold=0.95); tune(s, 'brs', brass, 0, ['F#4:0-1.3 F#4:1.33-2.6 F#4:2.67-4 A4:4-10 F#4:10-12 A4:12-13.3 C#5:13.3-14.6 D5:14.6-16', 'D5:0-8 B4:8-10 D5:10-12 C#5:12-16', 'D5:0-15'], 0.8, 0.15, hold=0.95); tune(s, 'brs', brass, 0, ['D4:0-1.3 D4:1.33-2.6 D4:2.67-4 F#4:4-10 D4:10-12 F#4:12-13.3 A4:13.3-14.6 A4:14.6-16', 'F#4:0-8 G4:8-10 A4:10-12 A4:12-16', 'A4:0-15'], 0.7, 0, hold=0.95)
    for b, ms in ((0, ['D3', 'A3', 'D4', 'F#4']), (1, ['D3', 'A3', 'D4', 'F#4']), (2, ['D3', 'A3', 'D4', 'A4'])):
        for m in ms: s.put('str', strings(n(m), 15 * s.st, 0.8, 0.05), s.at(b, 4 if b == 0 else 0), 1)
    for b, st, m in ((0, 0, 45), (0, 4, 38), (0, 12, 45), (1, 0, 38), (1, 8, 43), (1, 12, 45), (2, 0, 38)): s.put('tom', tom(m - 5, 1), s.at(b, st), 1)
    for b, st in ((0, 4), (2, 0)): s.put('crash', crash(1, 3), s.at(b, st))
    s.put('hands', claps(7.4), 0.5, 1); return desk(s, dict(brs=(1, .22, 0, 0), str=(.6, .25, 0, 0), tom=(.7, .2, 0, 0), crash=(.4, .2, 0, 0), hands=(.45, .12, 0, 0)), 'fan', room=(2.0, 5500))

if __name__ == '__main__':
    OUT = sys.argv[1]; W = sys.argv[2:] or ['m1', 'm2', 'm3', 'award']
    for k, f in dict(m1=floodlights, m2=sunday, m3=cup, award=award).items():
        if k in W: f()
