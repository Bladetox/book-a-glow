// NextSlot · "Two studios" — a Tabletop App Flythrough film, vertical 1080×1920, 39.5 s. One take over a dotted paper mat on an oak desk.
// A ruler splits the desk. Behind it, a studio run on chats and a paper diary; in front, the same studio on NextSlot. Both grow through
// three stages (10 clients, 40 clients, then "how do I grow from here?"). Behind the ruler, a queue forms, a tower of chat bubbles topples
// and the next step is a pile of guesses; in front, every client lies down into the calendar, a dashboard appears, and Nexty reads it and
// says what to do (the booking page reorders). All names and counts are illustrative.
import * as THREE from 'three';
import { card, dotPatch, pill, rbox } from './world.js';
import { makeMonster } from './voxel.js';
import * as K from './cards.js';
import { clamp, seg, ss, eo, ei, eio, back, hash, V, arc, pop, beatBounce, squash, hops } from './anim.js';
import { VO, DUR as VDUR } from './vo.js';

export const DUR = VDUR;
export const END = { subEnd: VDUR };
export { VO };
export const HAZE = '#e9e3d8';
const C = K.COL, TOP = .005, PH = .009, YAX = V(0, 1, 0);
const ICON = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'nextslot-icon.png'; });

// ── timeline (film seconds, on the 120 BPM grid; cued to the voice in vo.js) ──
const Lv = id => VO.find(v => v.id === id);
export const T = {
  popW: 1.0, popN: 1.5,
  s1: 9.0,                     // stage 1: three clients a side, one per beat
  s2W: 12.0,                   // stage 2 behind the ruler: six clients on eighths
  clock: 12.6, wobble: 14.4, topple: 14.9,
  s2N: 15.75,                  // stage 2 in front: six clients, half a beat apart
  coins: 16.3, full: 18.7,
  slips: 21.0, dash: 23.6,      // stage 3: guesses behind the ruler; a dashboard slides in, in front
  blank: 26.6,                  // "numbers mean nothing": a grey question floats over the dashboard
  nexty: 29.6, press: 32.0, reorder: 32.3,   // Nexty lands on the dashboard; its action is pressed; the booking page reorders
  quiet: 33.1, titleDrop: 33.6, titleLand: 33.85,
};

// ── the desk: one column of cards per half, laid out in depth so the vertical frame holds each half ──
export const MAT = [1.8, 3.0];
const RULER_Z = -.03;
export const CARDS = {
  diaryW: { c: V(-.05, 0, -1.04), w: .34, h: .4, yaw: .04 },     // behind the ruler: a paper diary
  phoneW: { c: V(-.05, 0, -.53), w: .3, h: .56, yaw: -.03 },     // and a phone full of chats
  phoneN: { c: V(-.05, 0, .43), w: .3, h: .56, yaw: .03 },       // in front: the booking page
  calN: { c: V(-.05, 0, 1.02), w: .38, h: .46, yaw: -.03 },      // and the calendar
  dash: { c: V(.4, 0, 1.0), w: .34, h: .46, yaw: -.06 },         // the dashboard (stage 3)
  nexty: { c: V(.41, 0, 1.11), w: .34, h: .27, yaw: -.08 },       // Nexty's card, which lands on the dashboard
};
export const at = (n, u, v, y = TOP) => { const d = CARDS[n]; return V(u / 1000 - d.w / 2, y, v / 1000 - d.h / 2).applyAxisAngle(YAX, d.yaw).add(d.c); };

// ── pixel art ──
const toArt = (rows, pal) => { const cells = []; rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') cells.push([i, j, pal[ch]]); })); return { w: rows[0].length, h: rows.length, cells }; };
const PERSON = [
  '..HHHHHH..', '.HHHHHHHH.', 'HHSSSSSSHH', 'HSSSSSSSSH', 'HSKSSSSKSH', 'HSKSSSSKSH', 'HSSSSSSSSH', 'HSSSMMSSSH', 'HHSSSSSSHH',
  '.H.SSSS.H.', '..RRRRRR..', '.RRRRRRRR.', '.RRRRRRRR.', '..LL..LL..'];
// the stylist: an apron over the top, a comb in the pocket
const STYLIST = [
  '..HHHHHH..', '.HHHHHHHH.', 'HHSSSSSSHH', 'HSSSSSSSSH', 'HSKSSSSKSH', 'HSKSSSSKSH', 'HSSSSSSSSH', 'HSSSMMSSSH', '.HSSSSSSH.',
  '...SSSS...', '.RAAAAAAR.', 'RRAAAAAARR', 'RRAAAABARR', '..AAAAAA..', '..LL..LL..'];
const BUBBLE = ['.WWWWWWW.', 'WWWWWWWWW', 'WGWWGWWGW', 'WWWWWWWWW', '.WWWWWWW.', '.WW......'];
const people = [   // [hair, skin, top]
  ['#3a2618', '#c98f68', '#e08f8a'], ['#1b1410', '#8a5a3c', '#7fb0c8'], ['#6b4226', '#e2b48f', '#a7c48a'], ['#111', '#6e4630', '#d9a441'],
  ['#4a2f22', '#b77d5a', '#c39bd3'], ['#2a1c14', '#9c6a48', '#f0b38a'], ['#c08a4a', '#f0c8a8', '#8fb3e8'], ['#1b1410', '#7a4e34', '#e3c06b'], ['#3a2618', '#d4a07c', '#9fd0b8']];
const personArt = (k, rows = PERSON, apron = null) => { const [h, s, r] = people[k % people.length]; return toArt(rows, { H: h, S: s, K: '#0d0d0d', M: '#b5525e', R: r, L: '#2b2420', A: apron || C.ink, B: C.gold }); };

// ── card art ──
function frame(c) {
  const w = 300, h = 560;
  c.clearRect(0, 0, w, h);
  c.fillStyle = C.ink; K.rr(c, 0, 0, w, h, 36); c.fill();
  c.fillStyle = '#fbf8f3'; K.rr(c, 11, 11, w - 22, h - 22, 27); c.fill();
  c.fillStyle = C.ink; K.rr(c, w / 2 - 36, 20, 72, 14, 7); c.fill();
  K.txt(c, '09:41', 30, 30, { size: 16, wt: 700 });
  for (let i = 0; i < 4; i++) { c.fillStyle = C.ink; c.fillRect(214 + i * 7, 36 - (i + 1) * 4, 5, (i + 1) * 4); }
  c.strokeStyle = C.ink; c.lineWidth = 2; K.rr(c, 246, 24, 26, 13, 3); c.stroke(); c.fillStyle = C.ink; c.fillRect(249, 27, 15, 7);
}
// the chat phone: a list of conversations, each one a booking being negotiated; the unread count climbs
const CHATS = [['Thandi', 'Is Saturday open?'], ['Mia', 'What time works?'], ['Zanele', 'Can I pay cash?'], ['Ayesha', 'Running 20 min late!'], ['Lerato', 'Can we move to 3?'], ['Nomsa', 'Still on for today?']];
function drawChats(c, st) {
  frame(c); const w = 300;
  K.txt(c, 'Chats', 24, 84, { size: 30, wt: 800, font: K.SANS });
  c.fillStyle = st.unread > 99 ? C.red : C.ink; K.rr(c, 176, 66, 104, 36, 18); c.fill();
  K.txt(c, `${st.unread} unread`, 228, 85, { size: 16, wt: 800, font: K.BODY, col: '#fff', align: 'center' });
  c.fillStyle = C.line; c.fillRect(20, 116, w - 40, 2);
  CHATS.forEach(([n, m], k) => {
    const y = 130 + k * 68, unread = k < st.rows;
    c.fillStyle = ['#d9a441', '#7fb0c8', '#a7c48a', '#c39bd3', '#e08f8a', '#f0b38a'][k]; c.beginPath(); c.arc(46, y + 30, 20, 0, 7); c.fill();
    K.txt(c, n, 78, y + 20, { size: 17, wt: 800, font: K.BODY });
    K.txt(c, m, 78, y + 44, { size: 14, wt: 600, font: K.BODY, col: C.mute });
    if (unread) { c.fillStyle = C.ink; c.beginPath(); c.arc(266, y + 30, 13, 0, 7); c.fill(); K.txt(c, String(2 + ((k * 5 + st.rows) % 7)), 266, y + 31, { size: 13, wt: 800, font: K.BODY, col: '#fff', align: 'center' }); }
  });
}
// the paper diary: handwriting, crossings-out, arrows
function drawDiaryW(c, st) {
  const w = 340, h = 400;
  K.cardBase(c, w, h, null, null, { bg: '#fbf6e9' });
  K.txt(c, 'November', 26, 40, { size: 26, wt: 800, font: K.SANS, col: '#3b3226' });
  c.strokeStyle = '#d9cdb5'; c.lineWidth = 1.5; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(22, 74 + i * 36); c.lineTo(w - 22, 74 + i * 36); c.stroke(); }
  c.strokeStyle = '#2f4f8a'; c.lineCap = 'round'; c.lineWidth = 3;
  for (let i = 0; i < (st.full ? 9 : 5); i++) {     // pen scribbles: a time and a name per line
    const y = 64 + i * 36; c.beginPath(); let x = 30; c.moveTo(x, y);
    for (let k = 0; k < 6 + (i * 7) % 9; k++) { x += 12 + (k * 13 + i * 7) % 14; c.lineTo(x, y - 6 + ((k + i) % 3) * 5); }
    c.stroke();
    if ((i * 3) % 4 === 1) { c.strokeStyle = C.red; c.beginPath(); c.moveTo(26, y - 2); c.lineTo(x + 6, y - 4); c.stroke(); c.strokeStyle = '#2f4f8a'; }
  }
  if (st.full) { c.fillStyle = '#2f4f8a'; K.txt(c, '?', 300, 140, { size: 40, wt: 800, font: K.SANS, col: C.red }); K.txt(c, '!!', 296, 262, { size: 32, wt: 800, font: K.SANS, col: C.red }); }
}
// the booking page, with this month's count at the foot
function drawBook(c, st) {
  frame(c); const w = 300;
  c.fillStyle = C.ink; c.beginPath(); c.arc(46, 82, 20, 0, 7); c.fill();
  K.txt(c, 'G', 46, 83, { size: 22, wt: 800, font: K.SANS, col: '#fff', align: 'center' });
  K.txt(c, 'Glow Studio', 76, 74, { size: 22, wt: 800, font: K.SANS });
  K.txt(c, 'Book online', 77, 98, { size: 14, wt: 600, col: C.mute });
  c.fillStyle = C.line; c.fillRect(20, 124, w - 40, 2);
  const SV = [['Gel Overlay', 'R320'], ['Brow Lamination', 'R380'], ['Lash Lift & Tint', 'R450']];
  (st.re ? [SV[2], SV[0], SV[1]] : SV).forEach(([n, p], k) => {
    const y = 140 + k * 74, hi = st.re && k === 0;
    c.fillStyle = hi ? '#f3e7d6' : '#fff'; K.rr(c, 18, y, w - 36, 62, 14); c.fill(); c.strokeStyle = hi ? C.accent : C.line; c.lineWidth = hi ? 3 : 2; K.rr(c, 18, y, w - 36, 62, 14); c.stroke();
    K.txt(c, n, 34, y + 31, { size: 17, wt: 700, font: K.BODY }); K.txt(c, p, 266, y + 31, { size: 16, wt: 800, font: K.BODY, col: C.accentDk, align: 'right' });
  });
  // this month
  c.fillStyle = C.ink; K.rr(c, 18, 380, w - 36, 150, 20); c.fill();
  K.txt(c, 'THIS MONTH', 38, 412, { size: 13, wt: 800, col: '#cdbfa9', ls: 2 });
  K.txt(c, String(st.n), 36, 468, { size: 58, wt: 800, font: K.SANS, col: '#fff' });
  K.txt(c, 'bookings', 38 + (st.n >= 10 ? 72 : 46), 470, { size: 20, wt: 700, font: K.BODY, col: '#fff' });
  if (st.paid) { c.fillStyle = C.green; K.rr(c, 36, 492, 168, 28, 14); c.fill(); K.txt(c, 'DEPOSITS PAID', 120, 507, { size: 13, wt: 800, col: '#fff', align: 'center', ls: 1 }); }
}
// the calendar: this month, 6 days × 7 rows; filled cells are bookings
const CAL = { x0: 22, y0: 104, cw: 54, ch: 46, gap: 4 };
export const calCell = k => ({ col: k % 6, row: Math.floor(k / 6) });
const calXY = k => { const { col, row } = calCell(k); return [CAL.x0 + col * (CAL.cw + CAL.gap), CAL.y0 + row * (CAL.ch + CAL.gap)]; };
function drawCal(c, st) {
  const w = 380, h = 460;
  K.cardBase(c, w, h, null, null);
  c.fillStyle = C.accent; c.fillRect(24, 26, 15, 15);
  K.txt(c, 'CALENDAR', 50, 34, { size: 17, wt: 800, col: C.ink, ls: 3 });
  K.txt(c, 'November', 26, 70, { size: 23, wt: 800, font: K.SANS });
  ['M', 'T', 'W', 'T', 'F', 'S'].forEach((d, i) => K.txt(c, d, CAL.x0 + i * (CAL.cw + CAL.gap) + CAL.cw / 2, 94, { size: 13, wt: 800, font: K.BODY, col: C.mute, align: 'center' }));
  for (let k = 0; k < 42; k++) {
    const [x, y] = calXY(k), on = k < st.n;
    c.fillStyle = on ? C.accent : '#f1ebe0'; K.rr(c, x, y, CAL.cw, CAL.ch, 8); c.fill();
    if (on) { c.fillStyle = '#fff'; c.fillRect(x + 8, y + 12, CAL.cw - 22, 5); c.fillRect(x + 8, y + 24, CAL.cw - 30, 5); }
  }
}
// the dashboard: numbers, a chart. Accurate, and on their own, silent
function drawDash(c, st) {
  const w = 340, h = 460;
  K.cardBase(c, w, h, null, null);
  c.fillStyle = C.ink; c.fillRect(24, 26, 15, 15);
  K.txt(c, 'DASHBOARD', 50, 34, { size: 17, wt: 800, col: C.ink, ls: 3 });
  K.txt(c, 'November', 26, 70, { size: 23, wt: 800, font: K.SANS });
  const tile = (x, y, k, v) => { c.fillStyle = '#f6f1e8'; K.rr(c, x, y, 140, 74, 12); c.fill(); K.txt(c, k, x + 14, y + 22, { size: 12, wt: 800, col: C.mute, ls: 1 }); K.txt(c, v, x + 14, y + 52, { size: 26, wt: 800, font: K.SANS }); };
  tile(22, 92, 'REVENUE', 'R16 880'); tile(176, 92, 'BOOKINGS', '40'); tile(22, 176, 'REBOOKING', '41%'); tile(176, 176, 'AVG BOOKING', 'R422');
  K.txt(c, 'BOOKINGS BY SERVICE', 24, 282, { size: 12, wt: 800, col: C.mute, ls: 1 });
  [['Gel Overlay', 19], ['Brow Lamination', 12], ['Lash Lift & Tint', 9]].forEach(([n, v], k) => { const y = 300 + k * 50;
    K.txt(c, n, 24, y + 14, { size: 14, wt: 700, font: K.BODY }); c.fillStyle = C.ink; K.rr(c, 24, y + 24, v * 14, 14, 4); c.fill(); K.txt(c, String(v), 30 + v * 14, y + 32, { size: 13, wt: 800, font: K.BODY, col: C.mute }); });
}
// Nexty: reads the numbers and says what to do (the real "Revenue Per Minute Gap" insight and its "Reorder Services" action)
function drawNexty(c, st) {
  const w = 340, h = 270;
  K.cardBase(c, w, h, null, null, { bg: '#1e1a16', ink: '#fff', rule: '#3a332b', dark: 1 });
  c.fillStyle = C.gold; c.beginPath(); c.arc(36, 34, 11, 0, 7); c.fill();
  K.txt(c, 'NEXTY · IMPORTANT', 56, 35, { size: 13, wt: 800, col: '#d9c9ae', ls: 2 });
  K.txt(c, 'Revenue Per Minute Gap', 22, 74, { size: 22, wt: 800, font: K.SANS, col: '#fff' });
  K.txt(c, 'Lash Lift & Tint earns 1.9× more', 22, 108, { size: 15, wt: 600, font: K.BODY, col: '#e9dfcf' });
  K.txt(c, 'per minute than Gel Overlay.', 22, 130, { size: 15, wt: 600, font: K.BODY, col: '#e9dfcf' });
  K.txt(c, 'Move it to the top of your booking', 22, 160, { size: 15, wt: 800, font: K.BODY, col: C.gold });
  K.txt(c, 'page. Under 30 seconds.', 22, 182, { size: 15, wt: 800, font: K.BODY, col: C.gold });
  c.fillStyle = st.pressed ? C.accentDk : C.accent; K.rr(c, 22, 206, 176, 42, 21); c.fill();
  K.txt(c, st.done ? 'Done ✓' : 'Reorder Services', 110, 228, { size: 16, wt: 800, font: K.BODY, col: '#fff', align: 'center' });
  K.txt(c, 'Professional plan', 318, 228, { size: 11, wt: 700, col: '#a89a85', align: 'right' });
}

export function build(ctx) {
  const { world, ev } = ctx, scene = world.scene;
  ctx.fx = { flash: 0 };
  const mat = (col, r = .5, extra = {}) => new THREE.MeshStandardMaterial({ color: col, roughness: r, ...extra });
  const cv = {}, cd = {}, state = {};
  const mk = (n, draw, init, thick) => { const d = CARDS[n], [c, x] = K.canvas(d.w * 1000, d.h * 1000, 3.4); cv[n] = x; draw(x, init); state[n] = JSON.stringify(init); const g = card(world, c, d.w, d.h, thick); g.position.copy(d.c); g.rotation.y = d.yaw; scene.add(g); cd[n] = g; };
  const re = (n, draw, st) => { const k = JSON.stringify(st); if (k === state[n]) return; state[n] = k; draw(cv[n], st); cd[n].userData.redraw(); };
  mk('diaryW', drawDiaryW, {}, .007); mk('phoneW', drawChats, { unread: 12, rows: 2 }, PH);
  mk('phoneN', drawBook, { n: 0 }, PH); mk('calN', drawCal, { n: 0 }); mk('dash', drawDash, {}); mk('nexty', drawNexty, {}, .006);

  // the ruler that splits the desk, with printed ticks; plates on each side
  { const [c, x] = K.canvas(1700, 50, 2); x.fillStyle = '#e7d6b8'; x.fillRect(0, 0, 1700, 50); x.fillStyle = '#5b4a36';
    for (let i = 0; i <= 170; i++) x.fillRect(i * 10, 0, 1.5, i % 10 ? (i % 5 ? 10 : 16) : 24);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .05), new THREE.MeshStandardMaterial({ map: world.tex(c), roughness: .6 })); top.rotation.x = -Math.PI / 2; top.position.set(0, .0061, RULER_Z);
    const body = new THREE.Mesh(rbox(1.7, .006, .05, .002), mat('#e0cdaa', .6)); body.position.set(0, .003, RULER_Z); body.castShadow = body.receiveShadow = true; scene.add(body, top); }
  const plates = [];
  const plate = (s, col, p) => { const [c, x] = K.canvas(380, 44, 3); K.txt(x, s, 2, 24, { size: 27, wt: 800, col, ls: 2.5, font: K.SANS });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.38, .044), new THREE.MeshStandardMaterial({ map: world.tex(c), transparent: true, roughness: .9 })); m.rotation.x = -Math.PI / 2; m.position.copy(p); scene.add(m); plates.push(m); };
  plate('WITHOUT A SYSTEM', C.mute, V(-.07, .0004, RULER_Z - .062));
  plate('WITH NEXTSLOT', C.accentDk, V(-.07, .0004, RULER_Z + .062));

  // the late-night tent card behind the ruler (stage 2): it folds up from the paper
  const tent = new THREE.Group(); scene.add(tent);
  const TENT = { w: .18, h: .068, lean: .2 };
  { const [c, x] = K.canvas(640, 240, 1); x.fillStyle = C.card; x.fillRect(0, 0, 640, 240); K.grain(x, 640, 240, 9, 3000); x.fillStyle = C.red; x.fillRect(0, 0, 18, 240);
    K.txt(x, '11:40 PM', 60, 112, { size: 120, wt: 800, font: K.SANS, ls: 2 }); K.txt(x, 'STILL REPLYING', 64, 200, { size: 36, wt: 700, col: C.red, ls: 6 });
    const face = new THREE.MeshStandardMaterial({ map: world.tex(c), roughness: .8 }), plain = new THREE.MeshStandardMaterial({ color: C.card, roughness: .85 });
    const f = new THREE.Mesh(new THREE.BoxGeometry(TENT.w, TENT.h, .0012), [plain, plain, plain, plain, face, plain]), b = new THREE.Mesh(new THREE.BoxGeometry(TENT.w, TENT.h, .0012), plain);
    const dz = Math.sin(TENT.lean) * TENT.h / 2, hy = Math.cos(TENT.lean) * TENT.h / 2;
    f.position.set(0, hy, dz); f.rotation.x = -TENT.lean; b.position.set(0, hy, -dz); b.rotation.x = TENT.lean; f.castShadow = b.castShadow = true; tent.add(f, b);
    tent.position.set(.36, 0, -.82); tent.rotation.y = -.15; }

  // desk props: a mug behind, scissors and a comb in front (it is a stylist's desk)
  { const mug = new THREE.Group(); const cup = new THREE.Mesh(new THREE.CylinderGeometry(.05, .046, .095, 40, 1, true), mat('#efe6da', .45, { side: THREE.DoubleSide })); cup.position.y = .0475; mug.add(cup);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(.046, 40), mat('#efe6da', .45)); bottom.rotation.x = -Math.PI / 2; bottom.position.y = .002; mug.add(bottom);
    const tea = new THREE.Mesh(new THREE.CircleGeometry(.047, 40), mat('#9b6b3f', .25)); tea.rotation.x = -Math.PI / 2; tea.position.y = .08; mug.add(tea);
    mug.position.set(-.55, 0, -1.1); mug.traverse(o => o.castShadow = o.receiveShadow = true); scene.add(mug);
    const comb = new THREE.Group(); const spine = new THREE.Mesh(rbox(.14, .006, .016, .002), mat('#2a241e', .4)); comb.add(spine);
    for (let i = 0; i < 16; i++) { const tooth = new THREE.Mesh(rbox(.003, .004, .02, .001), mat('#2a241e', .4)); tooth.position.set(-.065 + i * .0087, 0, .017); comb.add(tooth); }
    comb.position.set(-.55, .003, 1.25); comb.rotation.y = .5; comb.traverse(o => o.castShadow = true); scene.add(comb); }
  // soft lamp pools
  { const [c, x] = K.canvas(512, 512, 1); const g = x.createRadialGradient(256, 256, 10, 256, 256, 250); g.addColorStop(0, 'rgba(255,220,170,1)'); g.addColorStop(1, 'rgba(255,220,170,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    const lm = new THREE.MeshBasicMaterial({ map: world.tex(c), transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (const [px, pz, s] of [[-.1, -.6, 1.3], [-.1, .7, 1.3]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), lm); m.rotation.x = -Math.PI / 2; m.position.set(px, .0003, pz); m.renderOrder = 1; scene.add(m); } }

  // ── cast ──
  const CELLP = .0052;
  const stylistW = makeMonster(personArt(0, STYLIST), CELLP, 'stylistW', .9), stylistN = makeMonster(personArt(0, STYLIST), CELLP, 'stylistN', .9);
  [stylistW, stylistN].forEach(m => scene.add(m.root));
  const PLs = { W: V(.17, 0, -.17), N: V(.17, 0, .11) };

  // clients: nine on each side. Behind the ruler they queue in front of the phone; in front they hop onto the phone, then into the calendar
  const CELLC = .0042, NC = 9;
  const arrive = k => k < 3 ? T.s1 + k * .5 : null;                 // stage 1: quarter notes
  const arriveW = k => k < 3 ? arrive(k) : T.s2W + (k - 3) * .25;   // stage 2 behind: eighths
  const arriveN = k => k < 3 ? arrive(k) : T.s2N + (k - 3) * .375;  // stage 2 in front: dotted eighths (steady, no rush)
  const ENTRY_W = V(-.82, 0, -.15), ENTRY_N = V(-.82, 0, .1);
  const QUEUE = k => V(.0 - k * .066, 0, -.2 + (k % 2) * .012);
  const clientsW = [...Array(NC)].map((_, k) => makeMonster(personArt(k), CELLC, 'cw' + k, .9)), clientsN = [...Array(NC)].map((_, k) => makeMonster(personArt(k + 3), CELLC, 'cn' + k, .9));
  [...clientsW, ...clientsN].forEach(m => scene.add(m.root));
  // the calendar cells each front client fills: stage 1 fills 10 (3, 3, 4), stage 2 fills 30 (5 each)
  const fillTo = k => k < 3 ? [3, 6, 10][k] : 10 + (k - 2) * 5;
  const cellAt = k => { const [x, y] = calXY(k); return at('calN', x + CAL.cw / 2, y + CAL.ch / 2, TOP); };
  const landN = k => arriveN(k) + .9;          // lands on the calendar cell (then lies down)
  // chat bubbles: two per client in stage 1, three per client in stage 2; they fly from the phone to a tower and stack
  const BUB = [];
  for (let k = 0; k < NC; k++) { const n = k < 3 ? 2 : 3; for (let j = 0; j < n; j++) BUB.push({ t: arriveW(k) + .35 + j * .125 }); }
  const TOWER = V(-.32, 0, -.42), STEP = .029;
  const bubbles = BUB.map((b, i) => { const m = makeMonster(toArt(BUBBLE, { W: '#d7e5f2', G: '#5f7690' }), .0048, 'bub' + i, .6); scene.add(m.root); return m; });
  // stage 3 behind the ruler: the next step is a pile of guesses, and a red question
  const SLIPS = [['Raise prices?', V(.4, 0, -.66), .2], ['Post more?', V(.5, 0, -.44), -.15], ['Which service pays?', V(.36, 0, -.28), .1]];
  const slips = SLIPS.map(([s, p, yaw]) => { const [c, x] = K.canvas(250, 90, 3); x.fillStyle = '#fff3c4'; x.fillRect(0, 0, 250, 90); K.grain(x, 250, 90, 3, 600); K.txt(x, s, 14, 48, { size: 22, wt: 800, font: K.BODY, col: '#3b3226' });
    const g = card(world, c, .25, .09, .0015); g.position.copy(p); g.rotation.y = yaw; scene.add(g); return g; });
  const huh = pill(world, '?', { h: .05, size: 60, bg: C.red, font: K.SANS, wt: 800 }); huh.castShadow = false;
  const paidPill = pill(world, 'DEPOSITS PAID', { h: .03, size: 40, bg: C.green, font: K.SANS, wt: 800 }); paidPill.castShadow = false;
  const blank = pill(world, '?', { h: .06, size: 60, bg: '#9a9184', font: K.SANS, wt: 800 }); blank.castShadow = false;
  const late = pill(world, '11:40 PM · STILL REPLYING', { h: .03, size: 40, bg: C.ink, font: K.SANS, wt: 800 }); late.castShadow = false;
  const illus = pill(world, 'ILLUSTRATIVE', { h: .02, size: 34, bg: C.ink, font: K.SANS, wt: 800 }); illus.castShadow = false;
  // coins: deposits stacking beside the calendar
  const NCOIN = 10, coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(.022, .022, .006, 28), new THREE.MeshStandardMaterial({ color: C.gold, roughness: .35, metalness: .3 }), NCOIN); coins.castShadow = true; scene.add(coins);
  const COINS = V(.185, 0, .74);

  // the closing title: a big paper card that lands on the ruler
  const BIG = { w: .64, h: .3, c: V(-.04, 0, RULER_Z), yaw: .02 };
  const bigTitle = new THREE.Group(); scene.add(bigTitle);
  { const [c, x] = K.canvas(640, 300, 3.4); x.fillStyle = C.card; K.rr(x, 0, 0, 640, 300, 22); x.fill(); K.grain(x, 640, 300, 13, 5000);
    x.drawImage(ICON, 30, 22, 112, 112);
    x.font = `800 84px ${K.SANS}`; x.letterSpacing = '-3px'; x.textBaseline = 'middle'; x.textAlign = 'left';
    x.fillStyle = '#000'; x.fillText('Next', 158, 82); const nw = x.measureText('Next').width; x.fillStyle = '#b88b52'; x.fillText('Slot', 158 + nw - 2, 82); x.letterSpacing = '0px';
    K.txt(x, 'Grow on answers,', 32, 178, { size: 40, wt: 800, font: K.SANS }); K.txt(x, 'not guesses.', 32, 222, { size: 40, wt: 800, font: K.SANS });
    K.txt(x, 'Start free at nextslot.co.za', 32, 272, { size: 26, wt: 800, font: K.SANS, col: C.accentDk });
    const g = card(world, c, BIG.w, BIG.h, .007); bigTitle.add(g); bigTitle.position.copy(BIG.c); bigTitle.rotation.y = BIG.yaw; }
  const bigAt = (u, v, y = .0075) => V(u / 1000 - BIG.w / 2, y, v / 1000 - BIG.h / 2).applyAxisAngle(YAX, BIG.yaw).add(BIG.c);

  // impact ripples
  const RIP = [{ t: T.topple + .3, x: TOWER.x, z: TOWER.z, amp: .014, speed: .8 }, { t: T.titleLand, x: BIG.c.x, z: BIG.c.z, amp: .014, speed: .8 }];
  const skip = (x, z) => Object.values(CARDS).some(d => { const q = V(x - d.c.x, 0, z - d.c.z).applyAxisAngle(YAX, -d.yaw); return Math.abs(q.x) < d.w / 2 + .01 && Math.abs(q.z) < d.h / 2 + .01; }) || Math.abs(z - RULER_Z) < .04;
  const dots = [dotPatch(world, TOWER.x, TOWER.z, .45, RIP.slice(0, 1), skip), dotPatch(world, BIG.c.x, BIG.c.z, .55, RIP.slice(1), skip)];

  // ── text in the world meant to be read: [id, text, t0, t1, corners()] ──
  const uv = (n, u0, v0, u1, v1, y = PH) => () => [at(n, u0, v0, y), at(n, u1, v0, y), at(n, u0, v1, y), at(n, u1, v1, y)];
  const pillBox = m => () => { m.updateMatrixWorld(); const hw = m.w / 2, hh = m.geometry.parameters.height / 2; return [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]].map(([x, y]) => V(x, y, 0).applyMatrix4(m.matrixWorld)); };
  const plateBox = (m, w) => () => [-1, 1].flatMap(sx => [-1, 1].map(sz => m.position.clone().add(V(sx * w / 2, 0, sz * .03))));
  ctx.read = [
    ['plates', 'WITHOUT A SYSTEM WITH NEXTSLOT', .6, 4.0, () => [...plateBox(plates[0], .36)(), ...plateBox(plates[1], .3)()]],
    ['unread', 'unread', 4.4, 15.3, uv('phoneW', 176, 66, 280, 102)],
    ['month', '40 bookings', T.full, 21.0, uv('phoneN', 30, 430, 220, 490)],
    ['late', '11:40 PM · STILL REPLYING', T.clock + .3, T.topple, pillBox(late)],
    ['dash', 'REVENUE R16 880 BOOKINGS 40 REBOOKING 41% AVG BOOKING R422', T.dash + .6, T.nexty, uv('dash', 20, 90, 320, 250, TOP)],
    ['nexty1', 'Revenue Per Minute Gap', T.nexty + .3, T.quiet + .3, uv('nexty', 20, 56, 300, 90, .007)],
    ['nexty2', 'Move it to the top of your booking page.', T.nexty + .5, T.quiet + .3, uv('nexty', 20, 146, 320, 196, .007)],
    ['title', 'Grow on answers, not guesses.', T.titleLand + .1, DUR + 1, () => [bigAt(30, 150), bigAt(500, 150), bigAt(30, 240), bigAt(500, 240)]],
    ['cta', 'Start free at nextslot.co.za', T.titleLand + .1, DUR + 1, () => [bigAt(30, 258), bigAt(420, 258), bigAt(30, 286), bigAt(420, 286)]],
  ];

  // ── sound events ──
  ev.push({ t: .5, type: 'land', v: .5 }, { t: T.popW, type: 'pop', k: 0, big: 1 }, { t: T.popN, type: 'pop', k: 2, big: 1 });
  for (let k = 0; k < NC; k++) {
    ev.push({ t: arriveW(k), type: 'pop', k: k % 7 }, { t: arriveW(k) + .3, type: 'land', v: .25 });
    ev.push({ t: arriveN(k), type: 'pop', k: (k + 2) % 7 }, { t: arriveN(k) + .5, type: 'hop', k }, { t: landN(k), type: 'slot', k }, { t: landN(k) + .2, type: 'fill', k });
  }
  BUB.forEach((b, i) => ev.push({ t: b.t, type: 'msg', k: i }));
  ev.push({ t: T.clock, type: 'tent' }, { t: T.wobble, type: 'wobble' }, { t: T.topple, type: 'topple' },
    ...[...Array(NCOIN)].map((_, i) => ({ t: T.coins + i * .25, type: 'coin', k: i })), { t: T.full, type: 'paid' },
    ...SLIPS.map((_, i) => ({ t: T.slips + i * .25, type: 'slip' })), { t: T.slips + .9, type: 'nope' },
    { t: T.dash, type: 'slide' }, { t: T.blank, type: 'blank' }, { t: T.nexty - .25, type: 'drop' }, { t: T.nexty, type: 'land', v: .6 }, { t: T.nexty + .05, type: 'nexty' },
    { t: T.press, type: 'stamp' }, { t: T.reorder, type: 'reorder' }, { t: T.titleDrop, type: 'drop' }, { t: T.titleLand, type: 'titleLand' });

  // ── subjects for the camera ──
  const topOfTower = t => TOWER.clone().setY(Math.min(BUB.filter(b => t >= b.t + .4).length, 24) * STEP * .55 + .05);
  Object.assign(ctx.subj, {
    mid: () => V(-.03, .03, -.03), back: () => V(-.05, .02, -.74), front: () => V(-.05, .02, .74), tower: topOfTower,
    stage: () => V(-.12, .02, -.02), dash: () => at('dash', 170, 250, .01), act: () => V(.2, .02, .76), guess: () => V(.3, .03, -.45), final: () => V(.0, 0, .0),
  });

  // ── per frame ──
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  return t => {
    // screens
    const nW = BUB.filter(b => t >= b.t + .3).length;
    re('phoneW', drawChats, { unread: Math.min(156, 12 + Math.round(nW * 6.5)), rows: Math.min(6, 2 + Math.floor(nW / 3)) });
    re('diaryW', drawDiaryW, { full: t >= T.s2W + 1 ? 1 : 0 });
    let filled = 0; for (let k = 0; k < NC; k++) if (t >= landN(k) + .2) filled = fillTo(k);
    re('calN', drawCal, { n: filled });
    re('phoneN', drawBook, { n: filled, paid: t >= T.full ? 1 : 0, re: t >= T.reorder ? 1 : 0 });
    re('nexty', drawNexty, { pressed: t >= T.press && t < T.press + .25 ? 1 : 0, done: t >= T.press + .25 ? 1 : 0 });
    // the dashboard slides in from the right edge at stage 3; Nexty's card drops onto it
    { const p = eio(seg(t, T.dash, T.dash + .5)); cd.dash.visible = t >= T.dash - .01; cd.dash.position.x = CARDS.dash.c.x + (1 - p) * .7; }
    { const f = seg(t, T.nexty - .3, T.nexty), d = t - T.nexty; cd.nexty.visible = t >= T.nexty - .3;
      cd.nexty.position.y = .0055 + (1 - ei(f)) * .35 + (d > 0 && d < .3 ? .008 * Math.sin(Math.PI * d / .3) * (1 - d / .3) : 0); }

    // plates in the opening and the wide shots
    { const a = Math.max(seg(t, .5, .9) * (1 - seg(t, 4.0, 4.3)), seg(t, 8.6, 9.0) * (1 - seg(t, 11.9, 12.2)), seg(t, 20.4, 20.8) * (1 - seg(t, 24.0, 24.3)), seg(t, T.quiet, T.quiet + .4)); plates.forEach(m => { m.visible = a > .01; m.material.opacity = a; }); }

    // the two stylists: identical, one on each half
    { const pw = pop(t, T.popW, .45, .05), pn = pop(t, T.popN, .45, .05), bw = beatBounce(t, T.popW + .6, DUR, .008), bn = beatBounce(t, T.popN + .6, DUR, .008, .25);
      // behind the ruler she slumps as the night goes on; in front she keeps the beat
      const slump = Math.max(ss(seg(t, T.clock, T.clock + .6)) * (1 - ss(seg(t, T.topple + 1.5, T.topple + 2.2))), ss(seg(t, T.slips + .9, T.slips + 1.4)) * .8);
      stylistW.set({ pos: PLs.W.clone().add(V(0, pw.y + (slump ? 0 : bw.y), 0)), vis: t >= T.popW, e: pw.e, hinge: pw.hinge, sq: pw.sq * (slump ? 1 - .12 * slump : bw.sq), tiltX: .25 * slump, yaw: -.2 });
      stylistN.set({ pos: PLs.N.clone().add(V(0, pn.y + bn.y, 0)), vis: t >= T.popN, e: pn.e, hinge: pn.hinge, sq: pn.sq * bn.sq, yaw: -.2 });
      stylistW.blink(slump > .5 ? true : (t % 2.3) < .12); stylistN.blink((t + .9) % 2.1 < .12);
    }

    // clients behind the ruler: pop at the left edge, one hop into the queue, then wait (impatient bounce)
    clientsW.forEach((m, k) => { const t0 = arriveW(k), P0 = pop(t, t0, .3, .03);
      const h = hops(t, [{ t0: t0 + .3, t1: t0 + .7, from: ENTRY_W, to: QUEUE(k), h: .06 }], ENTRY_W);
      const wait = t > t0 + .8 ? beatBounce(t, t0 + .8, DUR, .006, k * .13) : { y: 0, sq: 1 };
      const pos = h.pos.clone(); pos.y += P0.y + wait.y;
      m.set({ pos, vis: t >= t0, e: P0.e, hinge: P0.hinge, sq: squash(t, h.lands, h.takeoffs, h.air) * P0.sq * wait.sq, yaw: h.air !== null ? .8 : -.15 });
      m.blink((t + k * .37) % 2.4 < .12); });
    // clients in front: pop at the left edge, hop onto the booking page, hop into the calendar, lie down into a cell
    clientsN.forEach((m, k) => { const t0 = arriveN(k), P0 = pop(t, t0, .3, .03), cell = cellAt(Math.min(41, fillTo(k) - 1));
      const onPhone = at('phoneN', 150 + (k % 3 - 1) * 70, 300, PH);
      const h = hops(t, [{ t0: t0 + .3, t1: t0 + .55, from: ENTRY_N, to: onPhone, h: .05 }, { t0: t0 + .55, t1: landN(k), from: onPhone, to: cell, h: .08 }], ENTRY_N);
      const flat = ss(seg(t, landN(k) + .05, landN(k) + .3));
      const pos = h.pos.clone(); pos.y += P0.y;
      m.set({ pos, vis: t >= t0 && flat < .98, e: Math.min(P0.e, 1 - flat), hinge: Math.min(P0.hinge, 1 - flat), sq: squash(t, h.lands, h.takeoffs, h.air) * P0.sq, scale: 1 - .4 * flat, yaw: h.air !== null ? .5 : 0 }); });

    // chat bubbles: pop out of the phone, arc onto the tower, stack; the tower wobbles and topples
    const phoneTop = at('phoneW', 150, 280, PH + .02);
    bubbles.forEach((m, i) => { const t0 = BUB[i].t, f = seg(t, t0, t0 + .4), rest = TOWER.clone().setY(i * STEP);
      rest.x += Math.sin(i * 2.3) * .006; rest.z += Math.cos(i * 1.7) * .006;
      let pos = phoneTop.clone().lerp(rest, eio(f)); pos.y += .12 * arc(f);
      let spinX = 0, spinZ = 0, tiltZ = 0;
      const wob = t > T.wobble && t < T.topple ? Math.sin((t - T.wobble) * 18) * seg(t, T.wobble, T.topple) * .012 * i : 0;
      pos.x += wob;
      if (t >= T.topple) {   // the topple: every bubble flies out along its own direction, tumbling, and lands on the paper
        const d = t - T.topple, a = i * 2.39996, dir = V(Math.cos(a) * .7 - .3, 0, Math.sin(a) * .5 + .25), r = .06 + .012 * i;
        const u = Math.min(d / (.35 + .015 * i), 1);
        pos = rest.clone().add(dir.multiplyScalar(r * eo(u))); pos.y = Math.max(.003, rest.y * (1 - u * u) + .05 * arc(u));
        spinX = (1 - (1 - u) ** 2) * (1.2 + hash(i) * 2); spinZ = (1 - (1 - u) ** 2) * (hash(i * 3) - .5) * 3;
      }
      m.set({ pos, vis: t >= t0, e: 1, hinge: 1, sq: 1, yaw: Math.sin(i * 1.9) * .25, spinX, spinZ, tiltZ: tiltZ + Math.sin(i * 2.7) * .06 });
    });
    // the late-night tag rides the top of the tower until it topples
    { const p = back(seg(t, T.clock, T.clock + .25), 2.2), top = topOfTower(t); late.visible = t >= T.clock && t < T.topple + .1; late.scale.setScalar(Math.max(.001, p * (1 - ss(seg(t, T.topple - .1, T.topple + .1))))); late.position.set(top.x + .02, top.y * 2 - .02 + .06, top.z); late.face(ctx.camera); }
    // the late-night tent folds up behind the diary (seen in the wide shots)
    { const p = back(seg(t, T.clock, T.clock + .35), 1.8); tent.visible = t >= T.clock; tent.scale.set(1, Math.max(.001, p), 1); }

    // coins (deposits) stack beside the calendar, one per beat
    for (let i = 0; i < NCOIN; i++) { const t0 = T.coins + i * .25, f = seg(t, t0 - .25, t0), p = COINS.clone().setY(.003 + i * .0062);
      const pos = p.clone(); pos.y += (1 - ei(f)) * .25; m4.compose(t >= t0 - .25 ? pos : V(0, -1, 0), q.identity(), V(1, 1, 1).multiplyScalar(t >= t0 - .25 ? 1 : 1e-4)); coins.setMatrixAt(i, m4); }
    coins.instanceMatrix.needsUpdate = true;
    { const p = back(seg(t, T.full, T.full + .25), 2.2); paidPill.visible = t >= T.full && t < 20.9; paidPill.scale.setScalar(Math.max(.001, p * (1 - ss(seg(t, 20.6, 20.9))))); paidPill.position.set(-.05, .1, .76); paidPill.face(ctx.camera); }
    { const p = back(seg(t, 9.6, 9.85), 2.2); illus.visible = t >= 9.6 && t < 12.0; illus.scale.setScalar(Math.max(.001, p * (1 - ss(seg(t, 11.7, 12.0))))); illus.position.set(-.02, .085, -.08); illus.face(ctx.camera); }
    // stage 3 behind the ruler: paper slips drop, a red question rises
    slips.forEach((g, i) => { const t0 = T.slips + i * .25, f = seg(t, t0 - .2, t0); g.visible = t >= t0 - .2; g.position.y = (1 - ei(f)) * .2; g.rotation.z = (1 - f) * .3; });
    { const p = back(seg(t, T.blank, T.blank + .25), 2.2); blank.visible = t >= T.blank && t < T.nexty - .3; blank.scale.setScalar(Math.max(.001, p * (1 - ss(seg(t, T.nexty - .5, T.nexty - .3))))); blank.position.copy(at('dash', 250, 120, .1)); blank.face(ctx.camera); }
    { const p = back(seg(t, T.slips + .9, T.slips + 1.15), 2.2); huh.visible = t >= T.slips + .9 && t < T.quiet; huh.scale.setScalar(Math.max(.001, p)); huh.position.set(.46, .14, -.58); huh.face(ctx.camera); }

    for (const d of dots) d.update(t);
    // the title card falls onto the ruler and squashes; the late tent folds away
    { const p = seg(t, T.titleDrop, T.titleLand), d = t - T.titleLand;
      bigTitle.visible = t >= T.titleDrop; bigTitle.position.y = (1 - ei(p)) * .8 + (d > 0 && d < .35 ? .012 * Math.sin(Math.PI * d / .35) * (1 - d / .35) : 0);
      const sq = d > 0 && d < .2 ? 1 - .25 * Math.sin(Math.PI * d / .2) : 1; bigTitle.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)); }
  };
}
