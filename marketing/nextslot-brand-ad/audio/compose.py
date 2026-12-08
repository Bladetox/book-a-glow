"""Score for NextSlot · "What comes next" (30 s brand film). Cinematic ambient with a subtle electronic pulse; D major, about 96 BPM.
Cue map (documentation/storyboard.md):
  1 the business they built (0–4.3)   warm piano, a soft string pad on Dadd9; no pulse
  2 busier (4.3–9.2)                  a quiet synth pulse in eighths joins (Bm7, Gmaj7): more going on, not anxious
  3 the bigger question (9.2–14.3)    the pulse thins to quarters and stops at 11.6; Asus4 hangs under WHAT COMES NEXT?;
                                      13.5–14.3 is a held breath (pad tail and room tone only)
  4 NextSlot (14.3–23.8)              the pulse returns, a low heartbeat under it; D → Bm7 → Gmaj9 → Em7 → Asus4 → A
  5 the possibility (23.8–30)         pulse out; Bm7, Gmaj7, then the Dadd9 resolution on the logo (26.45) with a bell; rings clean to the end
Sampled instruments: piano (Salamander, CC BY 3.0), strings and bowed vibraphone, hand chimes (VSCO 2 CE / VCSL, CC0).
The pulse, the synth pad and the sub are synthesised here. Run with the library venv: LIB=... $LIB/.venv/bin/python -I audio/compose.py"""
import sys, os, json
LIB = os.environ['LIB']; sys.path.insert(0, LIB)
import numpy as np, soundfile as sf
from core.audio import sampler as S
from core.audio.sfx import SR, add, t_, env_exp, lp
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S.seed(11)
DUR = json.load(open(os.path.join(ROOT, 'audio/vo/timeline.json')))['dur']
EIGHTH = 60 / 96 / 2
LOGO, BREATH = 26.45, (13.5, 14.3)

# chords: [t0, name, bass, voicing]
CH = [
    [0.0, 'Dadd9', 'D2', ['A3', 'D4', 'E4', 'F#4']],
    [4.3, 'Bm7', 'B1', ['F#3', 'A3', 'D4', 'B4']],
    [6.8, 'Gmaj7', 'G1', ['D3', 'F#3', 'B3', 'D4']],
    [9.2, 'Em9', 'E2', ['B3', 'D4', 'F#4', 'G4']],
    [11.6, 'Asus4', 'A1', ['E3', 'A3', 'D4', 'E4']],
    [14.3, 'Dmaj9', 'D2', ['A3', 'C#4', 'E4', 'F#4']],
    [16.5, 'Bm7', 'B1', ['F#3', 'A3', 'D4', 'F#4']],
    [18.0, 'Gmaj9', 'G1', ['D3', 'F#3', 'A3', 'B3']],
    [20.2, 'Em7', 'E2', ['B3', 'D4', 'E4', 'G4']],
    [21.8, 'Asus4', 'A1', ['E3', 'A3', 'D4', 'E4']],
    [22.8, 'A', 'A1', ['E3', 'A3', 'C#4', 'E4']],
    [24.0, 'Bm7', 'B1', ['F#3', 'A3', 'D4', 'F#4']],
    [25.3, 'Gmaj7', 'G1', ['D3', 'F#3', 'B3', 'D4']],
    [LOGO, 'Dadd9', 'D2', ['A3', 'D4', 'E4', 'F#4']],
]
def chord_at(t):
    c = CH[0]
    for k in CH:
        if k[0] <= t: c = k
    return c
def span(i): return CH[i][0], (CH[i + 1][0] if i + 1 < len(CH) else DUR)

ev = []
def E(t, inst, p, d, v, pan=0., **kw): ev.append(dict(t=t, inst=inst, pitch=p, dur=d, vel=v, pan=pan, **kw))

# strings: a soft pad on every chord (cellos on the bass an octave up, violas on the voicing), violins only in 4 and 5
for i, (t0, nm, bass, vc) in enumerate(CH):
    a, b = span(i); d = b - a + .15
    if BREATH[0] <= a < BREATH[1]: continue
    lift = 1.0 if a < 14.3 else 1.2
    E(a, 'cellos', S.name(S.midi(bass) + 12), d, .2 * lift, -.25, attack=.6, release=.9)
    for j, p in enumerate(vc[:3]): E(a, 'violas', p, d, .15 * lift, [-.15, .1, .3][j], attack=.7, release=.9)
    if a >= 14.3: E(a, 'violins', S.name(S.midi(vc[-1]) + 12), d, .12 if a < LOGO else .16, .2, attack=.9, release=1.2)
# the Asus4 under WHAT COMES NEXT? fades into the held breath instead of stopping
E(11.6, 'vibraphone_bowed', 'E5', 2.4, .22, .2, release=1.4); E(11.6, 'vibraphone_bowed', 'A5', 2.2, .16, -.2, release=1.4)

# piano: a few notes, never a melody that competes with the voice
PIANO = [
    (0.15, 'F#5', .5), (0.9, 'E5', .36), (1.55, 'D5', .4), (2.6, 'A4', .34),        # 1: warm, unhurried
    (3.6, 'F#5', .3), (4.3, 'B4', .34), (4.3, 'D5', .26),
    (6.8, 'D5', .3), (6.8, 'B4', .24), (8.3, 'F#5', .26),                            # 2: just the changes
    (9.2, 'G5', .3), (9.9, 'F#5', .26), (10.6, 'D5', .28), (11.6, 'E5', .3),        # 3: the question
    (12.45, 'A5', .34),                                                               #    WHAT COMES NEXT? hangs on A
    (14.3, 'F#5', .4), (14.3, 'A4', .28), (14.95, 'E5', .32), (15.6, 'C#5', .3),    # 4: understand
    (16.5, 'D5', .34), (17.2, 'F#5', .3),                                            #    see the opportunities
    (18.0, 'B4', .3), (18.0, 'D5', .3), (18.65, 'A5', .3),                           #    decide
    (20.2, 'G5', .28), (20.9, 'E5', .26), (21.8, 'D5', .3), (22.8, 'C#5', .32), (23.3, 'E5', .28),
    (24.0, 'F#5', .3), (25.3, 'D5', .3), (25.9, 'B4', .24),                          # 5
]
for t, p, v in PIANO: E(t, 'piano', p, 1.6, v, .1)
# the logo: the resolution, rolled, with a bell above it
for k, p in enumerate(['D3', 'A3', 'D4', 'F#4', 'A4', 'E5']): E(LOGO + .045 * k, 'piano', p, DUR - LOGO - .3, .36 - .02 * k, -.15 + .06 * k)
E(LOGO + .02, 'hand_chimes', 'F#5', 2.5, .3, .2); E(LOGO + .55, 'hand_chimes', 'A5', 2.2, .2, -.2)
E(LOGO, 'contrabass', 'D2', DUR - LOGO - .2, .3, 0, attack=.25, release=1.0)

mus = S.render(ev, dur=DUR + 2)
N = len(mus)

# ── synthesised layers: the pulse (filtered saw plucks on chord tones), a warm synth pad, a low heartbeat
hz = lambda p: 440 * 2 ** ((S.midi(p) - 69) / 12)
def pluck(f, d=.3, v=1.0, bright=1.0):
    tt = t_(d); x = np.zeros_like(tt)
    for k in range(1, 40):
        if k * f > 9000: break
        x += np.sin(2 * np.pi * k * f * tt) / k * np.exp(-tt / (.11 * bright / k ** .75))   # higher harmonics die first: a closing low-pass
    x *= (1 - np.exp(-tt / .003)) * env_exp(d, .16)
    return (x / max(1e-9, np.abs(x).max()) * v).astype(np.float32)
def pad(fs, d, v=1.0, att=1.2, rel=1.4):
    tt = t_(d + rel); x = np.zeros_like(tt)
    for f in fs:
        for cents in (-6, 0, 7):
            g = f * 2 ** (cents / 1200)
            for k in range(1, 16):
                if k * g > 2400: break
                x += np.sin(2 * np.pi * k * g * tt + k * cents) / k * np.exp(-k * g / 900)
    e = np.minimum(1, tt / att) ** 2; e[tt > d] *= np.exp(-(tt[tt > d] - d) / (rel / 4))
    x *= e
    return (x / max(1e-9, np.abs(x).max()) * v).astype(np.float32)
def heart(v=1.0):
    d = .45; tt = t_(d); f = 52 + 30 * np.exp(-tt / .04)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .12) * (1 - np.exp(-tt / .004)) * v).astype(np.float32)

def pulse_density(t):   # 0 none, 1 quarters, 2 eighths
    if 4.6 <= t < 9.2 or 16.5 <= t < 23.2: return 2
    if 9.2 <= t < 11.6 or 14.6 <= t < 16.5: return 1
    return 0
PAT = [0, 2, 1, 3, 0, 2, 3, 1]
k = 0; t = 4.6
while t < DUR:
    dn = pulse_density(t)
    if dn and (dn == 2 or k % 2 == 0):
        c = chord_at(t); tones = sorted(S.midi(p) for p in c[3]); m = tones[PAT[k % 8] % len(tones)] + 12
        ramp = min(1, (t - 4.6) / 1.5) if t < 9.2 else 1.0
        v = (.05 if t < 14.3 else .06) * (1.25 if k % 4 == 0 else 1) * ramp
        add(mus, pluck(440 * 2 ** ((m - 69) / 12), .32, v, 1.0 if t < 14.3 else 1.25), t, 1, -.35 if k % 2 else .35)
        # a quiet delayed echo, the other side: space, not busyness
        add(mus, pluck(440 * 2 ** ((m - 69) / 12), .32, v * .35, .8), t + EIGHTH * 1.5, 1, .35 if k % 2 else -.35)
    k += 1; t = 4.6 + k * EIGHTH
# synth pad: under scene 2–4, never under the logo's acoustic resolution
for i, (t0, nm, bass, vc) in enumerate(CH):
    a, b = span(i)
    if a < 4.3 or a >= LOGO or BREATH[0] <= a < BREATH[1]: continue
    add(mus, pad([hz(p) for p in vc[:3]], b - a, .05 if a < 14.3 else .06, att=.9 if a != 14.3 else .35, rel=1.2), a, 1, 0)
# heartbeat: half-time under scene 4 only
t = 14.3
while t < 23.2:
    add(mus, heart(.11 if t < 16.5 else .13), t, 1, 0); t += EIGHTH * 4
# a low swell into NextSlot (the end of the held breath) and the sub under the logo
sw = t_(1.0); x = np.sin(2 * np.pi * 36.7 * sw) * (sw / 1.0) ** 2 * .12; add(mus, x.astype(np.float32), BREATH[1] - 1.0, 1, 0)
add(mus, heart(.18), LOGO, 1, 0)

# the held breath: everything except tails ducks to near-silence between 13.5 and 14.3
g = np.ones(N); tt = np.arange(N) / SR
g = np.where((tt > BREATH[0]) & (tt < BREATH[1]), .35 + .65 * np.clip(np.abs(tt - (BREATH[0] + BREATH[1]) / 2) / .4 - 1, 0, 1), g)
mus *= g[:, None].astype(np.float32)

mus = S.room(mus, size=.55, mix=.22, damp=.6)[:int(DUR * SR)]
fade = int(.9 * SR); mus[-fade:] *= (np.linspace(1, 0, fade) ** 2)[:, None]
mus *= .5 / max(1e-9, np.abs(mus).max())
os.makedirs(os.path.join(ROOT, 'audio/music'), exist_ok=True)
sf.write(os.path.join(ROOT, 'audio/music/score.wav'), mus, SR, subtype='PCM_24')
json.dump([{'t0': c[0], 'chord': c[1], 'notes': [S.midi(p) for p in c[3]], 'root': S.midi(c[2])} for c in CH], open(os.path.join(ROOT, 'audio/music/harmony.json'), 'w'), indent=1)
print('score ok', round(len(mus) / SR, 2), 's;', S.credits(sorted({e['inst'] for e in ev})))
