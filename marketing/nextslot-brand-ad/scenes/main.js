// NextSlot · "What comes next" (Tabletop App Flythrough). One take over a stone desk; 1080×1920 or 1920×1080 (the page size decides).
// Page contract for the renderer: render(t), DUR, READY, EV (sound cues), TEXTS(t) (what is meant to be read, for the reading-time check).
import * as THREE from 'three';
import { makeWorld, W, H, LAND } from './world.js';
import { makePost } from './post.js';
import { makeRig } from './camera.js';
import { makeSupers } from './supers.js';
import { KEYS, SHAKES, OFFY } from './shots.js';
import * as F from './film.js';

const FPS = 30, SHUTTER = .3;   // light motion blur: only fast camera moves streak, and only a little
const Q = new URLSearchParams(location.search);
window.DUR = F.DUR;
document.body.classList.toggle('land', LAND);
await Promise.all(['800 40px MS', '700 40px MS', '500 20px IN', '600 20px IN', '700 20px IN', '300 40px INV', '500 20px CV', '600 20px CV'].map(f => document.fonts.load(f)));

const world = makeWorld(), { renderer, scene, camera, sun, hemi } = world;
const ev = [];
const ctx = { world, subj: {}, ev, camera };
const update = await F.build(ctx);
const rig = makeRig(ctx, camera, KEYS, SHAKES, OFFY);
const sup = makeSupers(F);
const post = makePost(renderer, scene, camera, W, H);
post.grade.uniforms.amt.value = .16; post.grade.uniforms.warm.value = .05; post.grade.uniforms.lift.value.set(.004, .003, .002); post.grade.uniforms.contrast.value = .12; post.grade.uniforms.sat.value = 1.04;
post.bloom.strength = .1; post.bloom.threshold = 1.05;

const tmp = new THREE.Vector3();
function applyAt(t, jx, jy) {
  update(t);
  const { tg, d } = rig.apply(t, jx, jy);
  const L = F.light(t);
  sun.intensity = L.sun; hemi.intensity = L.hemi;
  sun.target.position.copy(tg); sun.position.copy(tg).addScaledVector(L.dir, 4);
  const hs = Math.min(3, Math.max(.3, d * 1.05));
  Object.assign(sun.shadow.camera, { left: -hs, right: hs, top: hs, bottom: -hs, near: .1, far: 10 }); sun.shadow.camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const fp = tmp.copy(ctx.fx.focusAt || tg).applyMatrix4(camera.matrixWorldInverse);
  post.dof.focus = Math.max(.05, -fp.z) * (ctx.fx.focusAt ? 1.02 : 1.25); post.dof.aper = ctx.fx.aper; post.dof.maxCoc = ctx.fx.front ? 7 : 5; post.dof.front = ctx.fx.front;
}
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
let TC = 0;
post.accum.N = +(Q.get('n') || 16);
// the shutter adapts to the camera's speed: a streak never exceeds ~8 px, so even a fast move keeps its subject legible
let SH = SHUTTER;
const q0 = new THREE.Quaternion(), p0 = new THREE.Vector3();
function shutterAt(t) {
  const h = .02; applyAt(t - h, 0, 0); q0.copy(camera.quaternion); p0.copy(camera.position); const d0 = rig.target(t - h).distanceTo(p0);
  applyAt(t + h, 0, 0); const ang = q0.angleTo(camera.quaternion) + camera.position.distanceTo(p0) / Math.max(.05, d0);
  const pxPerSec = ang / (2 * h) * H / (camera.fov * Math.PI / 180);
  return Math.max(.02, Math.min(SHUTTER, 8 * FPS / Math.max(1, pxPerSec)));
}
post.accum.setSub = (i, n) => applyAt(TC + ((i + .5) / n - .5) * SH / FPS, halton(i + 1, 2) - .5, halton(i + 1, 3) - .5);

// ?text=1 (the reading-time check): words and camera only, no WebGL frame (TEXTS projects the screen stops itself)
const TEXT_ONLY = Q.get('text') === '1';
window.render = t => { TC = t; sup.render(t); if (TEXT_ONLY) return; SH = shutterAt(t); post.composer.render(); };
// what the viewer is meant to read: the supers and lockup (DOM) plus the screen stops listed in ctx.read, projected to screen boxes
const proj = new THREE.Vector3();
window.TEXTS = t => {
  sup.render(t); const out = sup.texts(t);
  applyAt(t, 0, 0); camera.updateMatrixWorld();
  for (const [id, text, t0, t1, corners, pass] of ctx.read) {
    if (t < t0 || t >= t1) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, behind = false;
    for (const p of corners()) { proj.copy(p).project(camera); if (proj.z > 1) behind = true; const x = (proj.x + 1) / 2 * W, y = (1 - proj.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (!behind) out.push({ id, text, x0, y0, x1, y1, pass: !!pass });
  }
  return out;
};
window.EV = ev;
applyAt(0, 0, 0); renderer.compile(scene, camera);
window.READY = true;
window.DBG = (t, names = []) => { applyAt(t, 0, 0); const r = { cam: camera.position.toArray().map(v => +v.toFixed(3)), tg: rig.target(t).toArray().map(v => +v.toFixed(3)) }; for (const n of names) r[n] = ctx.subj[n](t).toArray().map(v => +v.toFixed(3)); return r; };
