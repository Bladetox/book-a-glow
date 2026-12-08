"""Foley for NextSlot · "What comes next": restrained, close and real. A quiet room, a pen on paper, a phone buzzing on stone,
paper set down and lifted, a diary closing, a fingertip on glass, three soft air moves with the camera (where scripts/camspeed.mjs
measures the fastest moves: 4.4 s, 13.8 s, 20.6 s), and a low bloom under the logo. No UI bleeps, no notification chimes.
Usage: foley.py <events.json> <out.wav>   (events come from the page: node $LIB/core/render/events.mjs <ad> --out ...)"""
import sys, os, json, wave
import numpy as np
sys.path.insert(0, os.path.join(os.environ['LIB'], 'core/audio'))
from sfx import SR, t_, env_exp, bp, lp, hp, noise, norm, add

ev = json.load(open(sys.argv[1]))['ev']
DUR = float(os.environ.get('DUR', 30)); N = int(DUR * SR); out = np.zeros((N, 2))
R = np.random.default_rng(23)

def tick(v=1.0, f=2200):   # a small, dry contact: fingertip or pen tip on a hard surface
    d = .05; tt = t_(d)
    return norm(hp(noise(d), 1500) * env_exp(d, .0018) + np.sin(2 * np.pi * f * tt) * env_exp(d, .004) * .3 + np.sin(2 * np.pi * 240 * tt) * env_exp(d, .006) * .4) * v
def buzz(v=1.0):           # a phone vibrating twice on stone: motor hum with a light rattle, short and low
    d = .62; tt = t_(d); env = np.zeros_like(tt)
    for a, b in ((0, .2), (.32, .52)):
        m = (tt >= a) & (tt < b); env[m] = np.sin(np.pi * (tt[m] - a) / (b - a)) ** .5
    motor = sum(np.sin(2 * np.pi * 165 * h * tt) / h for h in (1, 2, 3, 4)) * (1 + .3 * np.sin(2 * np.pi * 33 * tt))
    rattle = bp(noise(d), 300, 2200) * (.5 + .5 * np.sign(np.sin(2 * np.pi * 165 * tt))) * .35
    return norm(lp(motor + rattle, 1800) * env) * v
def scratch(d, v=1.0, seed=1):   # pen on paper: strokes of band-limited noise, a nib's grain
    r = np.random.default_rng(seed); x = bp(noise(d), 1800, 7500); tt = t_(d); e = np.zeros_like(tt); s = 0.0
    while s < d:
        L = .05 + r.random() * .09; m = (tt >= s) & (tt < s + L); e[m] = np.sin(np.pi * (tt[m] - s) / L) * (.6 + .4 * r.random()); s += L + r.random() * .035
    grain = 1 + .5 * bp(noise(d), 40, 120) / 3
    return norm(x * e * grain) * v
def paper(d=.3, v=1.0):    # paper moving through air: a soft rustle
    tt = t_(d); return norm(bp(noise(d), 700, 5000) * np.sin(np.pi * tt / d) ** 2 * (1 + .6 * bp(noise(d), 8, 30) / 2)) * v
def settle(v=1.0):         # paper or card set down on stone: a soft low pat and a short rustle
    d = .18; tt = t_(d)
    return norm(lp(noise(d), 900) * env_exp(d, .012) + np.sin(2 * np.pi * 120 * tt) * env_exp(d, .02) * .5 + bp(noise(d), 2000, 6000) * env_exp(d, .03) * .2) * v
def swipe(d=.32, v=1.0):   # a fingertip sliding on glass
    tt = t_(d); return norm(bp(noise(d), 1200, 6000) * np.sin(np.pi * tt / d) ** 1.5) * v
def book(v=1.0):           # a leather-bound diary closing: the air between the pages, then the cover meeting the block
    d = .95; tt = t_(d); air = bp(noise(d), 200, 2500) * (tt / d) ** 2.2 * (tt < .82)
    tb = np.clip(tt - .82, 0, None); thud = lp(noise(d), 450) * np.exp(-tb / .035) * (tt >= .82) + np.sin(2 * np.pi * 95 * tb) * np.exp(-tb / .06) * (tt >= .82) * .8
    slap = hp(noise(d), 1800) * np.exp(-tb / .006) * (tt >= .82) * .25
    return norm(air * .35 + thud + slap) * v
def air(d, v=1.0, lo=250, hi=2200):   # a camera move: a soft, low air movement, never a whoosh-zap
    n = noise(d); tt = t_(d); o = np.zeros_like(n)
    for i in range(0, len(n), 480):
        j = min(len(n), i + 480); f = lo + (hi - lo) * np.sin(np.pi * i / len(n)) ** 2
        o[i:j] = bp(n[max(0, i - 2400):j], f * .6, f * 1.4)[-(j - i):]
    return norm(o * np.sin(np.pi * tt / d) ** 2) * v
def bloom(v=1.0):          # under the logo: a breath of air rising into it, then a low warm thump
    d = 2.2; tt = t_(d); pre = .7
    rise = bp(noise(d), 300, 3000) * np.clip(tt / pre, 0, 1) ** 3 * (tt < pre)
    tb = np.clip(tt - pre, 0, None); body = np.sin(2 * np.pi * 58 * tb * (1 - .1 * tb)) * np.exp(-tb / .45) * (tt >= pre)
    return norm(rise * .25 + body) * v

for e in sorted(ev, key=lambda e: e['t']):
    t, ty, k = e['t'], e['type'], e.get('k', 1.0); pan = float(R.uniform(-.25, .25))
    if ty == 'room': pass   # the room tone is laid over the whole film below
    elif ty == 'wake': add(out, tick(.025, 1800), t, 1, .35)
    elif ty == 'buzz': add(out, buzz(.06), t, 1, .35)
    elif ty == 'write': add(out, scratch(e.get('dur', .5), .05, int(t * 100)), t, 1, -.15)
    elif ty == 'strike': add(out, scratch(.2, .06, 77), t, 1, -.1)
    elif ty == 'place': add(out, paper(.25, .05 * k), t - .25, 1, pan); add(out, settle(.22 * k), t, 1, pan)
    elif ty == 'unlock': add(out, tick(.035, 2600), t, 1, .3)
    elif ty == 'scroll': add(out, swipe(.34, .075 * k), t - .05, 1, .3)
    elif ty == 'lift': add(out, paper(.4, .075), t, 1, -.2); add(out, paper(.35, .06), t + .15, 1, .25)
    elif ty == 'close': add(out, book(.36), t, 1, -.15)
    elif ty == 'logo': add(out, bloom(.16), t - .7, 1, 0)
    else: print('no sound for', ty)
# camera moves: three soft air movements where the camera travels fastest
for t0, d, v in ((4.35, .85, .06), (13.7, 1.05, .085), (20.5, .7, .06)):
    add(out, air(d, v), t0, 1, float(R.uniform(-.3, .3)))
# a quiet room under everything: warm low air and the faintest high hiss, fading in from black
rt = lp(noise(DUR), 320) * .05 + hp(noise(DUR), 5000) * .003
rt *= np.clip(np.arange(N) / (1.2 * SR), 0, 1)[:len(rt)]
out[:len(rt)] += np.stack([rt, np.roll(rt, 900)], 1)[:N]
peak = np.abs(out).max(); print('foley peak', round(peak, 3))
if peak > .98: out *= .98 / peak
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes())
print('wrote', sys.argv[2])
