"""Score for NextSlot · "Two studios" (Tabletop App Flythrough). 39.5 s, 120 BPM, G major, a bar = 2 s.
Cue map (TREATMENT.md §6): bars 1–4 marimba and pizzicato, light; stage 1 (from 8.8 s) the shaker joins; stage 2 behind the ruler (12–14.4 s)
the groove thickens in E minor, then a near-silence (14.45–14.9) before the topple; in front (15.6 s on) it resolves and claps join; stage 3
(the guesses, 20.6 s) thins to pad and bass in E minor; the dashboard (24.4 s) a held, unresolved pad; Nexty (29.6 s) brings the groove back;
a near-silence 33.1–33.6; the title (33.85) gets the theme and the final chord. Run with the library venv: LIB=... python -I audio/compose.py"""
import sys, os, json
LIB = os.environ['LIB']; sys.path.insert(0, LIB)
import numpy as np, soundfile as sf
from core.audio import sampler as S
from core.audio.sfx import SR, add, t_, env_exp
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S.seed(31)
DUR = json.load(open(os.path.join(ROOT, 'vo/timeline.json')))['dur']
BAR = 2.0; BEAT = .5
CH = ['G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'C', 'Em', 'D', 'G', 'G', 'C', 'G']
PAD = {'G': ['G3', 'B3', 'D4'], 'D': ['A3', 'D4', 'F#4'], 'Em': ['G3', 'B3', 'E4'], 'C': ['G3', 'C4', 'E4'], 'Am': ['A3', 'C4', 'E4']}
ROOT_ = {'G': 'G2', 'D': 'D2', 'Em': 'E2', 'C': 'C2', 'Am': 'A2'}
TOPPLE, TITLE = 14.9, 33.85
quiet = lambda t: 14.45 <= t < TOPPLE or 33.1 <= t < TITLE
THEME = {17: [(0, 'D6', 1), (1, 'B5', .5), (1.5, 'D6', .5), (2, 'G6', 1.5), (3.5, 'F#6', .5)],
         18: [(0, 'E6', 1), (1, 'D6', .5), (1.5, 'B5', .5), (2, 'C6', 2)],
         19: [(0, 'B5', 1), (1, 'D6', 1), (2, 'G6', 2)]}
ev = []
def E(t, inst, p, d, v, pan=0., **kw): ev.append(dict(t=t, inst=inst, pitch=p, dur=d, vel=v, pan=pan, **kw))
for b, ch in enumerate(CH):
    t0 = b * BAR
    if t0 >= DUR: break
    if b < 17:
        for i, p in enumerate(PAD[ch]): E(t0, 'violas' if i else 'cellos', p, BAR + .1, .18 if b not in (6, 10, 11, 12, 13) else .26, [-.3, 0, .3][i], attack=.4, release=.5)
    tones = sorted(S.midi(p) + 12 for p in PAD[ch])
    if b in THEME:
        for bt, n, d in THEME[b]:
            if not quiet(t0 + bt * BEAT): E(t0 + bt * BEAT, 'marimba', n, max(.2, d * BEAT), .74, .05); (d >= 1.5) and E(t0 + bt * BEAT, 'vibraphone', n, d * BEAT, .3, -.1)
    elif b < 17 and not (10 <= b < 15):   # the guesses and the dashboard: no marimba, just pad and bass
        dense = 6 <= b < 8 or b >= 15          # sixteenths when the business is busy, and again once Nexty has the answer
        step = BEAT / 4 if dense else BEAT / 2
        pat = [0, 2, 1, 2]
        for k in range(int(BAR / step)):
            t = t0 + k * step
            if quiet(t): continue
            E(t, 'marimba', S.name(tones[pat[k % 4]] + (12 if k % 8 == 4 else 0)), .25, .3 + (.08 if k % 4 == 0 else 0), .12)
    # plucked bass from bar 1, shaker from stage 1, claps in front (bars 8–9) and stage 3 (bars 10–13)
    if b < 17:
        for k in (0, 2, 3):
            t = t0 + k * BEAT
            if not quiet(t): E(t, 'contrabass_pizz', ROOT_[ch] if k != 3 else S.name(S.midi(ROOT_[ch]) + 7), .4, .68 if k == 0 else .5)
    if 4 <= b < 10 or 15 <= b < 17:
        for k in range(8):
            t = t0 + k * BEAT / 2
            if not quiet(t): E(t, 'shaker', 'down' if k % 2 == 0 else 'up', None, .15 + (.06 if k % 2 == 0 else 0), .35)
    if 8 <= b < 10 or 15 <= b < 17:
        for k in (1, 3):
            t = t0 + k * BEAT
            if not quiet(t): E(t, 'claps', 'solo', None, .32, -.2)
# hits on the picture
E(1.0, 'glockenspiel', 'D6', .8, .32, .2); E(1.5, 'glockenspiel', 'G6', .8, .32, -.2)      # the two stylists
E(TOPPLE, 'timpani', 'E2', 1.4, .55); E(TOPPLE, 'sus_cymbal', 'hit', None, .2)               # the topple
E(18.7, 'glockenspiel', 'B6', 1.0, .34, .2)                                                    # deposits paid
E(29.6, 'glockenspiel', 'D6', 1.0, .36, .2); E(29.75, 'glockenspiel', 'G6', 1.0, .3, .2)     # Nexty lands
for k, p in enumerate(['G5', 'B5', 'D6']): E(32.3 + k * .125, 'glockenspiel', p, .7, .3, -.2 + .2 * k)   # the page reorders
E(TITLE, 'timpani', 'G2', 2.5, .45); E(TITLE, 'sus_cymbal', 'hit', None, .22)
for p in ['G4', 'B4', 'D5', 'G5']: E(TITLE + 4.0, 'vibraphone', p, DUR - TITLE - 4.4, .26)
for p in ['G3', 'D4']: E(TITLE, 'horn', p, DUR - TITLE - .5, .22, 0, attack=.3, release=.6)
E(TITLE, 'contrabass', 'G2', DUR - TITLE - .5, .34, 0, attack=.2, release=.6)
mus = S.render(ev, dur=DUR)
def kick(v):
    d = .22; tt = t_(d); f = 60 + 70 * np.exp(-tt / .03)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .07) * v).astype(np.float32)
for b in [*range(2, 10), 15, 16]:
    for k in (0, 2):
        t = b * BAR + k * BEAT
        if not quiet(t): add(mus, kick(.34 if k == 0 else .24), t, 1, 0)
for t in (TOPPLE, TITLE): add(mus, kick(.5), t, 1, 0)
mus = S.room(mus, size=.3, mix=.12)
fade = int(.5 * SR); mus[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
mus *= .5 / max(1e-9, np.abs(mus).max())
os.makedirs(os.path.join(ROOT, 'music'), exist_ok=True)
sf.write(os.path.join(ROOT, 'music/score.wav'), mus[:int(DUR * SR)], SR, subtype='PCM_24')
json.dump([{'bar': b, 't0': b * BAR, 'chord': ch, 'notes': [S.midi(p) for p in PAD[ch]], 'root': S.midi(ROOT_[ch])} for b, ch in enumerate(CH)], open(os.path.join(ROOT, 'music/harmony.json'), 'w'))
print('score ok', S.credits(sorted({e['inst'] for e in ev})))
