// The on-screen words, the brand lockup and the sample-data note: DOM layers over the WebGL canvas (they render with the page).
// A super rises 14 px and fades in over 0.4 s, lines one after another; it fades out over 0.3 s.
import { seg, ss, eo } from '/core/lib.js';
import { LAND } from './world.js';
// a cue may carry `at` (per-line delays), `size` (a smaller type size in px for the vertical cut, to keep a long line inside the mobile-safe
// margins) and `land: { lines, at, pos }`: other line breaks, per-line delays or the right-hand side ('r') for the 16:9 cut
export function makeSupers(F) {
  const scrim = document.getElementById('scrim'), el = document.getElementById('super'), lock = document.getElementById('lock'), note = document.getElementById('note');
  note.textContent = F.NOTE.text;
  let cur = null;
  const linesOf = c => (LAND && c.land?.lines) || c.lines;
  const delayOf = (c, i) => (LAND && c.land?.at) ? c.land.at[i] : c.at ? c.at[i] : i * (c.stagger || .18);
  function render(t) {
    const cue = F.SUPERS.find(c => t >= c.t0 && t < c.t1);
    if (cue !== cur) {
      cur = cue; el.innerHTML = '';
      el.className = cue ? (cue.ink === 'light' ? 'light' : 'dark') + (LAND && cue.land?.pos === 'r' ? ' r' : '') : '';
      if (cue) linesOf(cue).forEach(s => { const d = document.createElement('div'); d.className = 'ln'; if (cue.size && !LAND) d.style.fontSize = cue.size + 'px';
        d.innerHTML = s.split(' ').map(w => w === cue.gold ? `<span class="g">${w}</span>` : w).join(' '); el.appendChild(d); });
    }
    if (cue) {
      const out = 1 - ss(seg(t, cue.t1 - .3, cue.t1));
      [...el.children].forEach((d, i) => { const dl = delayOf(cue, i), p = eo(seg(t, cue.t0 + dl, cue.t0 + dl + .45)); d.style.opacity = p * out; d.style.transform = `translateY(${(1 - p) * 14}px)`; });
    }
    // behind light words (over the phone's dark screen), a soft dark scrim keeps them clean of the interface behind
    const lit = F.SUPERS.filter(c => c.ink === 'light').reduce((m, c) => Math.max(m, Math.min(ss(seg(t, c.t0 - .25, c.t0 + .15)), 1 - ss(seg(t, c.t1 - .1, c.t1 + .3)))), 0);
    scrim.style.opacity = lit;
    // lockup: icon and wordmark, then the line, then the address
    const L = F.LOCKUP, a = eo(seg(t, L.t0, L.t0 + .6)), b = eo(seg(t, L.tag, L.tag + .5)), c = eo(seg(t, L.url, L.url + .5));
    lock.style.display = t >= L.t0 ? 'flex' : 'none';
    lock.querySelector('.mark').style.opacity = a; lock.querySelector('.mark').style.transform = `translateY(${(1 - a) * 16}px) scale(${.96 + .04 * a})`;
    lock.querySelector('.tag').style.opacity = b; lock.querySelector('.tag').style.transform = `translateY(${(1 - b) * 10}px)`;
    lock.querySelector('.url').style.opacity = c;
    const n = Math.min(ss(seg(t, F.NOTE.t0, F.NOTE.t0 + .4)), 1 - ss(seg(t, F.NOTE.t1 - .3, F.NOTE.t1)));
    note.style.opacity = n; note.style.display = n > 0 ? 'block' : 'none';
  }
  // reading boxes for the reading-time check
  function texts(t) {
    const out = [];
    if (cur) { const r = el.getBoundingClientRect(); out.push({ id: 'super' + F.SUPERS.indexOf(cur), text: cur.lines.join(' '), x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }); }
    if (t >= F.LOCKUP.t0) { const r = lock.getBoundingClientRect(); out.push({ id: 'lockup', text: 'NextSlot Make room to grow nextslot.co.za', x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }); }
    return out;
  }
  return { render, texts };
}
