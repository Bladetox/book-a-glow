// Everything printed or written in the world, drawn with Canvas 2D:
//   the diary's week (handwriting that writes itself on, a booking crossed out and moved), a business card, a sticky note,
//   a card-machine slip, and the phone: screen off → lock screen with messages → the real NextSlot Analytics screen
//   (screenshots of the app's own components, scrolled inside the phone's frame).
import * as K from './cards.js';
import { seg, clamp, eo, eio } from '/core/lib.js';
const { COL, txt, HAND, BODY, SANS } = K;

// ── Diary: a week to view. Entries are fictional props (first names reduced to initials).
// w: when the entry writes itself on (null = already there); cross: when a line strikes it through
export const DAYS = {
  left: [['MONDAY', '24'], ['TUESDAY', '25'], ['WEDNESDAY', '26']],
  right: [['THURSDAY', '27'], ['FRIDAY', '28'], ['SATURDAY', '29']],
};
export const ENTRIES = {
  left: [
    [{ s: '9:00   Gel overlay – T.' }, { s: '11:30  Brows – K.' }, { s: '14:00  Lash lift – N.' }, { s: '16:30  Brows – F.', w: 5.25 }],
    [{ s: '10:00  Refill – A.' }, { s: '' }, { s: '' }, { s: '16:30  Gel – M.' }],   // Tuesday afternoon stays empty
    [{ s: '9:30   Lash lift – S.' }, { s: '12:00  Brows – L.' }, { s: '15:00  Refill – P.' }, { s: 'full?', w: 8.05, x: 150, rot: -.06 }],
  ],
  right: [
    [{ s: '10:00  Gel – R.' }, { s: '13:30  Lash lift – J.' }, { s: 'call Q. re deposit', w: 7.35, x: 46 }],
    [{ s: '9:00   Brows – D.' }, { s: '11:00  Refill – B.' }, { s: '15:00  Gel – Z.' }],
    [{ s: '8:30   Lash lift – N.' }, { s: '10:00  Gel – T.', cross: 6.15, move: { s: '→ 3pm', w: 6.45 } }, { s: '12:00  Brows – C.' }],
  ],
};
const PW = 250, PH = 350, PS = 4;   // a page: 250 × 350 logical px (0.25 × 0.35 units), drawn at 4×

export function diaryPage(side) {
  const [cv, c] = K.canvas(PW, PH, PS);
  let last = '';
  function draw(t) {
    // state key: which entries are partly or fully written, how far each cross-out has gone (quantised)
    const ent = ENTRIES[side];
    const q = v => Math.round(clamp(v) * 24) / 24;
    const key = ent.flat().map(e => `${e.w != null ? q(seg(t, e.w, e.w + .55)) : 1}${e.cross != null ? q(seg(t, e.cross, e.cross + .22)) : 0}${e.move ? q(seg(t, e.move.w, e.move.w + .35)) : 0}`).join('');
    if (key === last) return false; last = key;
    c.clearRect(0, 0, PW, PH);
    c.fillStyle = COL.paper; c.fillRect(0, 0, PW, PH);
    K.grain(c, PW, PH, side === 'left' ? 3 : 7, 3000, 'rgba(60,45,25,.05)', 'rgba(255,255,255,.4)');
    // gutter shade toward the spine
    const gx = side === 'left' ? PW : 0, gr = c.createLinearGradient(gx, 0, side === 'left' ? PW - 40 : 40, 0);
    gr.addColorStop(0, 'rgba(90,70,40,.22)'); gr.addColorStop(1, 'rgba(90,70,40,0)'); c.fillStyle = gr; c.fillRect(0, 0, PW, PH);
    const x0 = side === 'left' ? 20 : 26, x1 = side === 'left' ? PW - 26 : PW - 20;
    txt(c, 'NOVEMBER', x0, 16, { size: 7.5, wt: 600, col: COL.goldDim, ls: 2 });
    DAYS[side].forEach(([d, n], i) => {
      const y0 = 30 + i * 106;
      txt(c, n, x0, y0 + 9, { size: 13, wt: 700, font: SANS, col: COL.ink });
      txt(c, d, x0 + 22, y0 + 10, { size: 7, wt: 600, col: COL.mute, ls: 1.6 });
      c.fillStyle = COL.paperLine; c.fillRect(x0, y0 + 19, x1 - x0, 1.2);
      for (let k = 1; k <= 4; k++) { c.fillStyle = 'rgba(200,190,170,.45)'; c.fillRect(x0, y0 + 19 + k * 20, x1 - x0, .6); }
      ent[i].forEach((e, k) => {
        if (!e.s) return;
        const y = y0 + 32 + k * 20 + (e.y || 0), x = x0 + 2 + (e.x || 0);
        const p = e.w != null ? seg(t, e.w, e.w + .55) : 1;
        if (p <= 0) return;
        c.save(); c.translate(x, y); c.rotate(e.rot || -.012);
        c.font = `500 17px ${HAND}`; const tw = c.measureText(e.s).width;
        c.beginPath(); c.rect(-2, -14, (tw + 4) * p, 28); c.clip();
        txt(c, e.s, 0, 0, { size: 17, wt: 500, font: HAND, col: COL.pen });
        c.restore();
        if (e.cross != null) {
          const pc = seg(t, e.cross, e.cross + .22);
          if (pc > 0) { c.strokeStyle = COL.pen; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 2, y + 1); c.lineTo(x - 2 + (tw + 4) * pc, y - 1.5); c.stroke(); }
          if (e.move) {
            const pm = seg(t, e.move.w, e.move.w + .35);
            if (pm > 0) { c.save(); c.translate(x + tw + 10, y + 1); c.rotate(-.03); c.font = `600 17px ${HAND}`; const mw = c.measureText(e.move.s).width; c.beginPath(); c.rect(-2, -14, (mw + 4) * pm, 28); c.clip(); txt(c, e.move.s, 0, 0, { size: 17, wt: 600, font: HAND, col: '#8a2f22' }); c.restore(); }
          }
        }
      });
    });
    return true;
  }
  return { cv, draw };
}

// ── Business card (top of the stack): black stock, gold foil
export function businessCard() {
  const [cv, c] = K.canvas(170, 100, 6);
  c.fillStyle = '#151412'; c.fillRect(0, 0, 170, 100);
  K.grain(c, 170, 100, 5, 900, 'rgba(0,0,0,.25)', 'rgba(255,255,255,.035)');
  c.strokeStyle = COL.gold; c.lineWidth = .9; c.beginPath(); c.arc(85, 38, 11, 0, 7); c.stroke();
  txt(c, 'S', 85, 38.5, { size: 11, wt: 700, font: SANS, col: COL.gold, align: 'center' });
  txt(c, 'BY APPOINTMENT', 85, 66, { size: 6.4, wt: 600, col: COL.gold, align: 'center', ls: 2.2 });
  c.fillStyle = 'rgba(184,139,82,.7)'; c.fillRect(70, 74, 30, .6);
  return cv;
}
// ── Sticky note and card-machine slip (fictional)
export function stickyNote() {
  const [cv, c] = K.canvas(130, 130, 5);
  c.fillStyle = '#f1e3b9'; c.fillRect(0, 0, 130, 130);
  const g = c.createLinearGradient(0, 0, 0, 26); g.addColorStop(0, 'rgba(160,120,50,.16)'); g.addColorStop(1, 'rgba(160,120,50,0)'); c.fillStyle = g; c.fillRect(0, 0, 130, 26);
  K.grain(c, 130, 130, 9, 1400, 'rgba(90,60,20,.05)', 'rgba(255,255,255,.3)');
  c.save(); c.translate(14, 44); c.rotate(-.05);
  txt(c, 'Call back K.', 0, 0, { size: 21, wt: 600, font: HAND, col: COL.pen });
  txt(c, 'Sat or Mon?', 0, 26, { size: 21, wt: 600, font: HAND, col: COL.pen });
  txt(c, 'restock tint!', 0, 56, { size: 19, wt: 500, font: HAND, col: '#8a2f22' });
  c.restore(); return cv;
}
export function slip() {
  const [cv, c] = K.canvas(96, 230, 5);
  c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, 96, 230);
  K.grain(c, 96, 230, 13, 1600, 'rgba(0,0,0,.03)', 'rgba(255,255,255,.5)');
  const m = (s, y, o = {}) => txt(c, s, 48, y, { size: o.size || 7.2, wt: o.wt || 500, col: '#2b2b2b', align: 'center', ls: o.ls ?? .8, font: BODY });
  m('CARD PAYMENT', 22, { wt: 700, size: 8, ls: 1.6 }); m('- - - - - - - - - - - - -', 34);
  m('SALE', 50); m('R 350.00', 66, { size: 12, wt: 700, ls: .4 }); m('APPROVED', 84, { wt: 700 });
  m('24/11  08:04', 100); m('- - - - - - - - - - - - -', 114); m('CUSTOMER COPY', 128);
  return cv;
}

// ── Phone screen: 390 × 844 CSS px at 3× (the size the app was captured at)
export const SCR = { w: 390, h: 844, s: 3, status: 47, header: 64, nav: 56, home: 34 };
SCR.content = SCR.h - SCR.status - SCR.header - SCR.nav - SCR.home;   // the scrolling window: 643 px

// Messages on the lock screen (fictional): [time they arrive, title, body]
export const MSGS = [[5.0, 'New message', 'Hi! Can I move Saturday to 3pm?'], [6.05, 'New message', 'Do you have anything tomorrow afternoon?'], [7.1, 'New message', 'Sent the deposit. Can you confirm?']];

export async function phoneScreen(imgs) {
  const { w, h, s } = SCR, [cv, c] = K.canvas(w, h, s);
  const [lockCv, lc] = K.canvas(w, h, s), [appCv, ac] = K.canvas(w, h, s);
  let last = '';
  function statusBar(x, time) {
    txt(x, time, 32, 25, { size: 15, wt: 600, col: '#fff' });
    x.fillStyle = '#fff'; for (let i = 0; i < 4; i++) x.fillRect(w - 98 + i * 5.2, 29 - (i + 1) * 2.6, 3.4, (i + 1) * 2.6);   // signal
    x.strokeStyle = '#fff'; x.lineWidth = 1.8; x.lineCap = 'round';
    for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(w - 66, 30, 3 + i * 3.6, -Math.PI * .75, -Math.PI * .25); x.stroke(); }   // wi-fi
    x.lineWidth = 1.2; K.rr(x, w - 50, 19, 24, 12, 3.5); x.stroke(); x.fillRect(w - 25, 23, 1.8, 4.5); x.fillRect(w - 48, 21, 15, 8);   // battery
  }
  function homeBar(x) { x.fillStyle = 'rgba(255,255,255,.85)'; K.rr(x, w / 2 - 67, h - 13, 134, 5, 2.5); x.fill(); }
  function drawLock(t) {
    lc.clearRect(0, 0, w, h);
    const g = lc.createRadialGradient(w * .5, h * .32, 20, w * .5, h * .45, h * .8);
    g.addColorStop(0, '#3a3024'); g.addColorStop(.5, '#1a1612'); g.addColorStop(1, '#0a0908'); lc.fillStyle = g; lc.fillRect(0, 0, w, h);
    statusBar(lc, '');
    txt(lc, 'Monday 24 November', w / 2, 112, { size: 17, wt: 500, col: 'rgba(255,255,255,.82)', align: 'center' });
    txt(lc, '8:15', w / 2, 178, { size: 86, wt: 300, col: 'rgba(255,255,255,.94)', align: 'center', font: 'INV, sans-serif' });
    // messages stack under the clock, newest on top; each slides down into place
    const shown = MSGS.filter(m => t >= m[0]);
    shown.slice().reverse().forEach((m, i) => {
      const p = eo(seg(t, m[0], m[0] + .32)), yTarget = 300 + i * 88, y = yTarget - (1 - p) * 40;
      lc.globalAlpha = p;
      lc.fillStyle = 'rgba(255,255,255,.16)'; K.rr(lc, 14, y, w - 28, 76, 20); lc.fill();
      lc.fillStyle = '#7a705f'; K.rr(lc, 26, y + 17, 40, 40, 10); lc.fill();
      lc.fillStyle = '#fff'; lc.beginPath(); lc.ellipse(46, y + 35, 11, 8.5, 0, 0, 7); lc.fill(); lc.beginPath(); lc.moveTo(39, y + 40); lc.lineTo(36, y + 47); lc.lineTo(44, y + 42); lc.fill();
      txt(lc, m[1], 78, y + 27, { size: 15, wt: 600, col: '#fff' });
      txt(lc, 'now', w - 30, y + 27, { size: 13, wt: 500, col: 'rgba(255,255,255,.6)', align: 'right' });
      txt(lc, m[2], 78, y + 50, { size: 15, wt: 500, col: 'rgba(255,255,255,.9)' });
      lc.globalAlpha = 1;
    });
    homeBar(lc);
  }
  // the app: status bar, NextSlot's admin header, the Analytics content scrolled by `sc` CSS px, the bottom navigation
  function drawApp(sc) {
    ac.fillStyle = '#000'; ac.fillRect(0, 0, w, h);
    statusBar(ac, '8:42');
    ac.drawImage(imgs.header, 0, SCR.status, w, SCR.header);
    const top = SCR.status + SCR.header, iw = imgs.content.width, ih = imgs.content.height, k = iw / w;
    const sy = Math.max(0, Math.min(ih / k - SCR.content, sc));
    ac.save(); ac.beginPath(); ac.rect(0, top, w, SCR.content); ac.clip();
    ac.drawImage(imgs.content, 0, sy * k, iw, SCR.content * k, 0, top, w, SCR.content); ac.restore();
    ac.drawImage(imgs.nav, 0, top + SCR.content, w, SCR.nav);
    ac.fillStyle = '#000'; ac.fillRect(0, h - SCR.home, w, SCR.home); homeBar(ac);
  }
  // st: { mode: 'off' | 'lock' | 'app', t, scroll, mix (lock → app crossfade 0…1), wake (0…1 screen brightness) }
  function draw(st) {
    const key = `${st.mode}|${st.mix < 1 ? MSGS.map(m => Math.round(clamp(seg(st.t, m[0], m[0] + .32)) * 12)).join('') : ''}|${Math.round(st.scroll * 2) / 2}|${Math.round(st.mix * 30)}|${Math.round(st.wake * 30)}`;
    if (key === last) return false; last = key;
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    if (st.mode === 'off' || st.wake <= 0) return true;
    c.globalAlpha = st.wake;
    if (st.mix < 1) { drawLock(st.t); c.drawImage(lockCv, 0, 0, w, h); }
    if (st.mix > 0) { drawApp(st.scroll); c.globalAlpha = st.wake * st.mix; c.drawImage(appCv, 0, 0, w, h); }
    c.globalAlpha = 1;
    return true;
  }
  return { cv, draw };
}

export function loadImage(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image ' + src)); i.src = src; }); }
export { eio };
