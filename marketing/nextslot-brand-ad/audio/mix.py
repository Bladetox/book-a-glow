"""Voice-over + music + foley → one stereo mix, 48 kHz, exactly the film's length, about −16 LUFS (scripts/master.sh lifts it to −14).
The voice leads; the music dips 9 dB under it (an ambient bed, not a song to fight) and breathes back up where nobody speaks; the foley sits under the voice.
Usage: mix.py <score.wav> <foley.wav> <out.wav> [foley_gain_db]   (the voice comes from audio/vo/ and audio/vo/timeline.json)"""
import sys, os, wave
import numpy as np
sys.path.insert(0, os.path.join(os.environ['LIB'], 'core/audio'))
from sfx import SR, limit

def read(p):   # any PCM width (the score is 24-bit): let ffmpeg decode to float
    import subprocess
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').astype(np.float64).reshape(-1, 2)
m, f = read(sys.argv[1]), read(sys.argv[2]); g = 10 ** (float(sys.argv[4] if len(sys.argv) > 4 else -3) / 20)
N = int(float(os.environ.get('DUR', 30)) * SR); mix = np.zeros((N, 2))
f = f[:N] * g
for c in range(2): f[:, c] = limit(f[:, c], .35)
# the voice track, placed on the film clock
import json, soundfile as sf
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TL = json.load(open(os.path.join(ROOT, 'audio/vo/timeline.json')))['lines']; vo = np.zeros((N, 2)); act = np.zeros(N)
for l in TL:
    x, sr = sf.read(os.path.join(ROOT, 'audio/vo', l['id'] + '.wav'))
    if x.ndim > 1: x = x.mean(1)
    x = np.interp(np.arange(int(len(x) * SR / sr)) * sr / SR, np.arange(len(x)), x)
    s = int(l['t0'] * SR); n = min(len(x), N - s); vo[s:s + n] += x[:n, None]; act[s:s + n] = 1
# ducking envelope: −9 dB while the voice speaks (in 0.15 s before, back up 0.4 s after), 0 dB in the gaps
duck = np.ones(N); k = np.where(act > 0)[0]
from scipy.ndimage import maximum_filter1d, uniform_filter1d
a = maximum_filter1d(act, size=int(.5 * SR)); a = uniform_filter1d(a, size=int(.3 * SR)); duck = 1 - a * (1 - 10 ** (-9 / 20))
m = m[:N] if len(m) >= N else np.vstack([m, np.zeros((N - len(m), 2))])
vo *= 10 ** (-20.5 / 20) / max(1e-9, np.sqrt(np.mean(vo[act > 0] ** 2)))   # voice RMS ≈ −20.5 dBFS while speaking
mix += m * duck[:, None] * 1.1 + f * (1 - .3 * a)[:, None] + vo

fade = int(.25 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
for c in range(2): mix[:, c] = limit(mix[:, c], .8)
# bring the mix to about −16 LUFS (mux.sh lifts it to −14) and keep the peaks under −3 dBFS
def lufs(x):
    import subprocess, tempfile, re
    with tempfile.NamedTemporaryFile(suffix='.wav') as tf:
        with wave.open(tf.name, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
        err = subprocess.run(['ffmpeg', '-nostats', '-i', tf.name, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', err)[-1])
for _ in range(2):
    mix *= 10 ** ((-16.0 - lufs(mix)) / 20)
    for c in range(2): mix[:, c] = limit(limit(mix[:, c], .7, .004), .72, .0015)
print('mix loudness', lufs(mix), 'LUFS')
with wave.open(sys.argv[3], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes())
print('wrote', sys.argv[3], 'peak', round(np.abs(mix).max(), 3))
