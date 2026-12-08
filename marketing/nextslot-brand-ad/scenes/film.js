// NextSlot · "What comes next" — 30 s brand film, Tabletop App Flythrough treatment, one take.
// 1 The business they built (0–4.3)   2 Busier (4.3–9.2)   3 The bigger question (9.2–14.2)
// 4 NextSlot enters: the real Analytics screen on the phone (14.2–23.8)   5 The possibility: a composed desk, room to grow (23.8–30)
import * as THREE from 'three';
import { seg, clamp, lerp, ss, eio, eo, ei, back } from '/core/lib.js';
import { V } from './anim.js';
import * as P from './props.js';
import * as S from './screens.js';
import { LAND } from './world.js';
export { VO } from './vo.js';
export const DUR = 30;

// ── layout on the desk: [x, z, rotY]
export const AT = {
  diary: [-.06, .22, -.05], phone: [.3, .17, .06], pen: [-.02, .47, .1], cup: [-.3, -.12, .4], cards: [-.33, .5, .25], jar: [-.43, .06, 0],
  sticky: [-.2, .475, -.12], slip: [.235, .455, -.32],
};
const PHI = AT.phone[2];

// ── the screen's three stops (CSS px on the 390 × 844 phone screen) and how the content scrolls
const L = { kpis: { x: 195, y: 470 }, busy: { x: 195, y: 435 }, quiet: { x: 222, y: 420 }, nexty: { x: 195, y: 250 } };
export const SCROLL = [[0, 0], [16.05, 0], [16.55, 1025], [17.6, 1025], [18.05, 590], [22.5, 590], [23.3, 0]];
const scrollAt = t => { for (let i = 1; i < SCROLL.length; i++) { const [t0, a] = SCROLL[i - 1], [t1, b] = SCROLL[i]; if (t < t1) return lerp(a, b, eio(seg(t, t0, t1))); } return SCROLL[SCROLL.length - 1][1]; };

// ── sound cues (foley.py reads these)
const EV = [
  { t: .35, type: 'room' },
  { t: 4.86, type: 'wake' }, ...S.MSGS.map(m => ({ t: m[0], type: 'buzz' })),
  { t: 5.25, type: 'write', dur: .55 }, { t: 6.15, type: 'strike' }, { t: 6.45, type: 'write', dur: .35 }, { t: 7.35, type: 'write', dur: .55 }, { t: 8.05, type: 'write', dur: .3 },
  { t: 6.6, type: 'place', k: .6 }, { t: 7.8, type: 'place', k: .5 },
  { t: 14.05, type: 'unlock' }, { t: 16.3, type: 'scroll' }, { t: 17.85, type: 'scroll' },
  { t: 20.8, type: 'lift' }, { t: 21.5, type: 'close' }, { t: 22.75, type: 'place', k: .45 }, { t: 22.95, type: 'scroll', k: .5 },
  { t: 26.45, type: 'logo' },
];

// ── on-screen words (DOM, drawn by supers.js); ink: 'dark' over the stone, 'light' over the phone's screen
export const SUPERS = [
  { t0: 1.1, t1: 4.1, lines: ['YOU BUILT', 'THE BUSINESS.'], gold: 'BUSINESS.' },
  { t0: 5.0, t1: 8.9, lines: ['MORE TO MANAGE.', 'MORE TO THINK ABOUT.'], stagger: 1.35, land: { pos: 'r' } },
  { t0: 12.2, t1: 14.25, lines: ['WHAT COMES NEXT?'], gold: 'NEXT?', land: { lines: ['WHAT COMES', 'NEXT?'], pos: 'r' } },   // 16:9: two lines on the right, clear of the cup as the camera dives
  { t0: 14.6, t1: 16.42, lines: ['UNDERSTAND', 'YOUR BUSINESS.'], gold: 'UNDERSTAND', ink: 'light', land: { pos: 'r' } },
  { t0: 16.45, t1: 17.9, lines: ['SEE THE', 'OPPORTUNITIES.'], gold: 'SEE', ink: 'light', land: { pos: 'r' } },
  { t0: 17.95, t1: 20.9, lines: ['DECIDE WHAT', 'COMES NEXT.'], gold: 'DECIDE', ink: 'light', land: { pos: 'r' } },
  { t0: 23.9, t1: 26.45, lines: ['YOU BUILT THE BUSINESS.', 'NOW BUILD WHAT', 'COMES NEXT.'], gold: 'NEXT.', at: [0, 1.3, 1.48], size: 60,
    land: { lines: ['YOU BUILT', 'THE BUSINESS.', 'NOW BUILD WHAT', 'COMES NEXT.'], at: [0, .18, 1.3, 1.48] } },
];
export const LOCKUP = { t0: 26.45, tag: 27.45, url: 27.8 };
export const NOTE = { t0: 14.6, t1: 21.6, text: 'Sample data · Analytics and Nexty tips: Professional plan' };

// ── light: the sun climbs a little through the film (17° → 24°) and the room warms toward the end
export function light(t) {
  const el = lerp(17, 24, ss(seg(t, 0, DUR))) * Math.PI / 180, az = -2.62;
  return { dir: new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)), sun: 3.5 + .5 * ss(seg(t, 9, 16)), hemi: .6 + .08 * ss(seg(t, 14, 24)) };
}

// screen point (CSS px) → world
const P0 = new THREE.Vector3(AT.phone[0], 0, AT.phone[1]);
export function screenPt(x, y, top = .0177) {
  const u = (x / S.SCR.w - .5) * .14, v = (y / S.SCR.h - .5) * .303, c = Math.cos(PHI), s = Math.sin(PHI);
  return new THREE.Vector3(P0.x + u * c + v * s, top, P0.z - u * s + v * c);
}

const imgs = Object.fromEntries(await Promise.all([['header', 'analytics-header'], ['content', 'analytics-content'], ['nav', 'analytics-nav']].map(async ([k, f]) => [k, await S.loadImage(`screenshots/${f}.png`)])));

export async function build(ctx) {
  const { world } = ctx, sc = world.scene;
  ctx.fx = { flash: 0, focusAt: null, front: 0, aper: 2 };
  const place = (o, [x, z, r], y = 0) => { o.position.set(x, y, z); o.rotation.y = r; sc.add(o); return o; };

  // diary
  const pages = { left: S.diaryPage('left'), right: S.diaryPage('right') };
  pages.left.draw(0); pages.right.draw(0);
  const diary = place(P.diary(world, pages.left.cv, pages.right.cv), AT.diary);
  // phone
  const scr = await S.phoneScreen(imgs);
  scr.draw({ mode: 'off', t: 0, scroll: 0, mix: 0, wake: 0 });
  const phone = place(P.phone(world, scr.cv), AT.phone);
  // the rest
  const cup = place(P.cup(world), AT.cup);
  const pen = place(P.pen(world), AT.pen);
  const cards = place(P.cards(world, S.businessCard()), AT.cards);
  place(P.jar(), AT.jar);
  const sticky = place(P.sheet(world, S.stickyNote(), .13, .13, '#f1e3b9'), AT.sticky);
  const slip = place(P.sheet(world, S.slip(), .096, .23, '#fbfaf6'), AT.slip);

  // live subjects for the camera
  const fixed = v => () => v.clone();
  ctx.subj = {
    open: fixed(V(-.2, .03, .1)), diary: fixed(V(-.07, .01, .22)),
    s2a: fixed(V(-.1, .01, .2)), s2b: fixed(V(.08, .01, .2)), phoneN: fixed(screenPt(195, 380)), wide1: fixed(V(.02, 0, .05)),
    wideV: fixed(V(-.03, 0, -.2)), wideL: fixed(V(-.42, 0, .08)),
    kpi: fixed(screenPt(L.kpis.x, L.kpis.y)), busy: fixed(screenPt(L.busy.x, L.busy.y)), quiet: fixed(screenPt(L.quiet.x, L.quiet.y)), nexty: fixed(screenPt(L.nexty.x, L.nexty.y)),
    pull: fixed(V(.17, 0, .2)), tidy: fixed(V(-.1, 0, .26)),
    finalV: fixed(V(-.03, 0, -.22)), finalL: fixed(V(-.36, 0, .17)),
  };
  ctx.ev.push(...EV);
  // what the viewer reads in the world (for the reading-time check): the three screen stops
  const box = (x0, y0, x1, y1) => () => [screenPt(x0, y0), screenPt(x1, y0), screenPt(x0, y1), screenPt(x1, y1)];
  ctx.read = [
    // the KPI tiles and the heatmap are glimpses (the supers carry the message there): listed, not timed
    ['kpis', 'Collected Completed Per hour Fill rate Rebooked Visits', 14.85, 16.05, box(16, 255, 374, 685), true],
    ['busy', 'When are you busiest?', 16.55, 17.6, box(16, 261, 374, 610), true],
    // Nexty's tip is the payoff: it has to be readable
    ['nexty', 'Nexty says: Tue 14–16 rarely gets booked', 18.05, 21.2, box(16, 173, 374, 392)],
  ];

  return function update(t) {
    // diary: handwriting, then it closes (the right half folds over) once the clutter has gone
    if (pages.left.draw(t)) diary.userData.leftFace.userData.tex.needsUpdate = true;
    if (pages.right.draw(t)) diary.userData.rightFace.userData.tex.needsUpdate = true;
    const close = eio(seg(t, 21.5, 22.35));
    diary.userData.right.rotation.z = Math.PI * close;
    // the sticky note and the slip are set down in scene 2 and lifted away before the diary closes
    for (const [o, at, tin, tout] of [[sticky, AT.sticky, 6.25, 20.9], [slip, AT.slip, 7.45, 20.75]]) {
      const pin = eo(seg(t, tin, tin + .35)), pout = ei(seg(t, tout, tout + .45));
      o.visible = t >= tin && pout < 1;
      o.position.set(at[0] - .06 * pout, .16 * (1 - pin) + .5 * pout, at[1] - .25 * pout);
      o.rotation.set(-.25 * (1 - pin) + .2 * pout, at[2] + .5 * (1 - pin) - .3 * pout, .1 * (1 - pin));
    }
    // the pen comes to rest beside the closed diary, parallel to it
    const pp = eio(seg(t, 22.15, 22.8));
    pen.position.set(lerp(AT.pen[0], .02, pp), 0, lerp(AT.pen[1], .23, pp)); pen.rotation.y = lerp(AT.pen[2], Math.PI / 2 - .05, pp);
    // the cards straighten
    cards.rotation.y = lerp(AT.cards[2], .02, eio(seg(t, 22.3, 22.9)));
    // phone screen: off → lock screen (wakes as the first message comes in) → NextSlot's Analytics
    const wake = ss(seg(t, 4.85, 5.05)), mix = ss(seg(t, 13.95, 14.45));
    if (scr.draw({ mode: wake > 0 ? 'on' : 'off', t, scroll: scrollAt(t), mix, wake })) phone.userData.tex.needsUpdate = true;
    // focus: the opening pulls focus from the cup to the diary; later, sharp everywhere that matters
    ctx.fx.front = t < 4.6 ? 1 : 0;
    ctx.fx.aper = t < 4.6 ? 3.2 : 2;
    ctx.fx.focusAt = t < 4.6 ? new THREE.Vector3().lerpVectors(V(-.3, .1, -.12), V(-.06, .01, .22), ss(seg(t, 1.3, 2.6))) : null;
  };
}
