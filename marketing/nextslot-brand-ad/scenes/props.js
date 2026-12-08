// The objects on the desk, built from primitives and lathe profiles: a leather diary (opens, closes), a phone,
// a cappuccino cup on its saucer, a lacquer pen, a stack of business cards, a cream jar, a sticky note, a card-machine slip.
// Units: 1 ≈ 0.5 m. Each builder returns a THREE.Group whose origin sits on the desk (y = 0) at the object's centre.
import * as THREE from 'three';
import { rbox } from './world.js';
import * as K from './cards.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
export const MAT = {
  leather: () => new THREE.MeshStandardMaterial({ color: K.COL.leather, roughness: .64, metalness: 0 }),
  pageEdge: () => new THREE.MeshStandardMaterial({ color: '#efe6d3', roughness: .9 }),
  gilt: () => new THREE.MeshStandardMaterial({ color: '#c9a25f', roughness: .32, metalness: .9 }),
  gold: () => new THREE.MeshStandardMaterial({ color: '#cfa767', roughness: .26, metalness: 1 }),
  lacquer: () => new THREE.MeshStandardMaterial({ color: '#0e0d0c', roughness: .16, metalness: .25 }),
  ceramic: () => new THREE.MeshStandardMaterial({ color: '#f5f2ec', roughness: .2, metalness: 0 }),
  graphite: () => new THREE.MeshStandardMaterial({ color: '#1d1c1b', roughness: .32, metalness: .65 }),
};
const shadowy = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };

// a flat printed face: a plane lying on top of something at height y
export function face(world, cv, w, h, y, opt = {}) {
  const tex = world.tex(cv);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: opt.rough ?? .85, transparent: !!opt.transparent, metalness: 0 }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; m.userData.tex = tex;
  return m;
}

// ── Diary: an open week-to-view, black leather, gilt page edges. right.rotation.z: 0 open … π closed (the right half folds onto the left).
export function diary(world, leftCv, rightCv, { pw = .25, ph = .35, block = .011, cover = .004 } = {}) {
  const g = new THREE.Group(), top = cover + block;
  const half = (sx, cv) => {
    const h = new THREE.Group();
    const cv0 = new THREE.Mesh(rbox(pw + .008, cover, ph + .014, .0018), MAT.leather()); cv0.position.set(sx * (pw / 2 + .002), cover / 2, 0);
    const pages = new THREE.Mesh(rbox(pw - .002, block, ph, .0012), [MAT.pageEdge(), MAT.pageEdge(), MAT.pageEdge(), MAT.pageEdge(), MAT.gilt(), MAT.gilt()].map(m => m));
    pages.position.set(sx * pw / 2, cover + block / 2, 0);
    const f = face(world, cv, pw - .004, ph - .004, top + .0003); f.position.x = sx * pw / 2;
    h.add(cv0, pages, f); h.userData.face = f;
    return h;
  };
  const L = half(-1, leftCv);
  const R = new THREE.Group(); R.position.y = top + .0006;   // the hinge runs along the spine at page height
  const r = half(1, rightCv); r.position.y = -(top + .0006); R.add(r); R.userData.face = r.userData.face;
  // ribbon marker, lying across the right page
  const rib = new THREE.Mesh(new THREE.PlaneGeometry(.0045, .2), new THREE.MeshStandardMaterial({ color: '#a8854f', roughness: .45, metalness: .35, side: THREE.DoubleSide }));
  rib.rotation.x = -Math.PI / 2; rib.rotation.z = .08; rib.position.set(.03, top + .0008 - (top + .0006), .1); R.add(rib);
  g.add(L, R); shadowy(g);
  g.userData = { left: L, right: R, leftFace: L.userData.face, rightFace: R.userData.face, top };
  return g;
}

// ── Phone: graphite body (a rounded slab with softened edges), black glass, and a screen that shows a canvas
// (emissive, so it glows, and still reflects the room on its glass)
function slab(w, d, t, r, bevel) {
  const sh = new THREE.Shape(), x0 = -w / 2 + bevel, z0 = -d / 2 + bevel, ww = w - 2 * bevel, dd = d - 2 * bevel, rr = r - bevel;
  sh.moveTo(x0 + rr, z0); sh.lineTo(x0 + ww - rr, z0); sh.quadraticCurveTo(x0 + ww, z0, x0 + ww, z0 + rr); sh.lineTo(x0 + ww, z0 + dd - rr);
  sh.quadraticCurveTo(x0 + ww, z0 + dd, x0 + ww - rr, z0 + dd); sh.lineTo(x0 + rr, z0 + dd); sh.quadraticCurveTo(x0, z0 + dd, x0, z0 + dd - rr); sh.lineTo(x0, z0 + rr); sh.quadraticCurveTo(x0, z0, x0 + rr, z0);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: t - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 12 });
  geo.rotateX(Math.PI / 2); geo.translate(0, t - bevel, 0);   // extruded along −y from the top face; the slab spans y 0…t
  geo.computeVertexNormals(); return geo;
}
export function phone(world, screenCv, { w = .152, d = .316, t = .017, sw = .14, sh = .303 } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(slab(w, d, t, .024, .004), MAT.graphite()); g.add(body);
  const glassGeo = new THREE.ShapeGeometry((() => { const s = new THREE.Shape(), r = .021, x0 = -(w - .006) / 2, z0 = -(d - .006) / 2, ww = w - .006, dd = d - .006;
    s.moveTo(x0 + r, z0); s.lineTo(x0 + ww - r, z0); s.quadraticCurveTo(x0 + ww, z0, x0 + ww, z0 + r); s.lineTo(x0 + ww, z0 + dd - r); s.quadraticCurveTo(x0 + ww, z0 + dd, x0 + ww - r, z0 + dd);
    s.lineTo(x0 + r, z0 + dd); s.quadraticCurveTo(x0, z0 + dd, x0, z0 + dd - r); s.lineTo(x0, z0 + r); s.quadraticCurveTo(x0, z0, x0 + r, z0); return s; })(), 16);
  glassGeo.rotateX(Math.PI / 2);
  const glass = new THREE.Mesh(glassGeo, new THREE.MeshStandardMaterial({ color: '#030303', roughness: .08, metalness: 0, side: THREE.DoubleSide })); glass.position.y = t + .0002; g.add(glass);
  const tex = world.tex(screenCv);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1, roughness: .08, metalness: 0, transparent: true, alphaMap: roundedAlpha(world, sw, sh, .017) }));
  scr.rotation.x = -Math.PI / 2; scr.position.y = t + .0007; g.add(scr);
  shadowy(g); scr.castShadow = false; glass.castShadow = false;
  g.userData = { tex, screen: scr, top: t + .0007, sw, sh };
  return g;
}
function roundedAlpha(world, w, h, r) {
  const s = 1000, [c, x] = K.canvas(w * s, h * s, 1); x.fillStyle = '#000'; x.fillRect(0, 0, w * s, h * s);
  x.fillStyle = '#fff'; K.rr(x, 0, 0, w * s, h * s, r * s); x.fill(); return world.tex(c, false);
}

// ── Cappuccino cup and saucer (lathe), crema on top
export function cup(world) {
  const g = new THREE.Group();
  const sau = [[0, 0], [.062, 0], [.068, .004], [.128, .013], [.15, .024], [.148, .028], [.128, .019], [.072, .012], [0, .011]];
  const saucer = new THREE.Mesh(new THREE.LatheGeometry(sau.map(([r, y]) => V2(r, y)), 64), MAT.ceramic()); g.add(saucer);
  const prof = [[0, .012], [.044, .012], [.05, .009], [.06, .016], [.078, .045], [.088, .085], [.092, .118], [.092, .124], [.088, .125], [.085, .117], [.081, .085], [.07, .046], [.054, .026], [0, .023]];
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => V2(r, y)), 72), MAT.ceramic()); g.add(body);
  const [cv, x] = K.canvas(256, 256, 2), gr = x.createRadialGradient(128, 128, 8, 128, 128, 128);
  gr.addColorStop(0, '#d9b58a'); gr.addColorStop(.35, '#c79a68'); gr.addColorStop(.75, '#8a5a35'); gr.addColorStop(1, '#5a3820');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(245,226,196,.55)'; x.lineWidth = 7; for (let i = 0; i < 3; i++) { x.beginPath(); x.ellipse(128, 132 - i * 4, 52 - i * 15, 40 - i * 12, 0, 0, 7); x.stroke(); }   // a soft latte heart-ish swirl
  const crema = new THREE.Mesh(new THREE.CircleGeometry(.083, 48), new THREE.MeshStandardMaterial({ map: world.tex(cv), roughness: .35 }));
  crema.rotation.x = -Math.PI / 2; crema.position.y = .108; g.add(crema);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(.03, .0085, 14, 32, Math.PI * 1.15), MAT.ceramic());
  handle.position.set(.098, .07, 0); handle.rotation.z = -Math.PI * .575; g.add(handle);
  return shadowy(g);
}

// ── Pen: black lacquer barrel, gold clip, ring and nib; lies along x
export function pen(world, len = .27) {
  const g = new THREE.Group(), r = .0088;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .92, len * .62, 32), MAT.lacquer()); barrel.rotation.z = Math.PI / 2; barrel.position.x = -len * .05;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.04, len * .34, 32), MAT.lacquer()); cap.rotation.z = Math.PI / 2; cap.position.x = len * .43 - len * .05;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.07, r * 1.07, .006, 32), MAT.gold()); ring.rotation.z = Math.PI / 2; ring.position.x = len * .26 - len * .05;
  const nib = new THREE.Mesh(new THREE.ConeGeometry(r * .92, len * .09, 32), MAT.gold()); nib.rotation.z = Math.PI / 2; nib.position.x = -len * .36 - len * .05 - len * .045 + .001;
  const end = new THREE.Mesh(new THREE.SphereGeometry(r * 1.04, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), MAT.gold()); end.rotation.z = -Math.PI / 2; end.position.x = len * .6 - len * .05;
  const clip = new THREE.Mesh(rbox(len * .26, .003, .005, .0012), MAT.gold()); clip.position.set(len * .45 - len * .05, r + .0025, 0);
  g.add(barrel, cap, ring, nib, end, clip); g.children.forEach(m => { m.position.y += r; });
  return shadowy(g);
}

// ── Business cards: a loose stack, black stock with gold print on top
export function cards(world, topCv, n = 6) {
  const g = new THREE.Group(), w = .17, d = .1, t = .0026;
  for (let i = 0; i < n; i++) {
    const c = new THREE.Mesh(rbox(w, t, d, .001, 1), new THREE.MeshStandardMaterial({ color: '#151412', roughness: .7 }));
    c.position.set((K.hash(i * 3.3) - .5) * .006, t / 2 + i * t, (K.hash(i * 5.1) - .5) * .006); c.rotation.y = (K.hash(i * 7.9) - .5) * .05; g.add(c);
  }
  const f = face(world, topCv, w - .001, d - .001, n * t + .0002, { rough: .55 }); f.position.copy(g.children[n - 1].position).setY(n * t + .0002); f.rotation.z = g.children[n - 1].rotation.y; g.add(f);
  return shadowy(g);
}

// ── Serum bottle: amber glass, black dropper bulb, gold collar
export function bottle() {
  const g = new THREE.Group();
  const glass = [[0, 0], [.03, 0], [.034, .006], [.034, .088], [.028, .1], [.013, .106], [.013, .114], [0, .114]];
  const b = new THREE.Mesh(new THREE.LatheGeometry(glass.map(([r, y]) => V2(r, y)), 48), new THREE.MeshStandardMaterial({ color: '#8f5420', roughness: .06, metalness: 0, transparent: true, opacity: .86 }));
  const col = new THREE.Mesh(new THREE.CylinderGeometry(.017, .017, .024, 40), MAT.gold()); col.position.y = .124;
  const bulbP = [[0, .136], [.014, .136], [.0155, .15], [.014, .168], [.009, .178], [0, .18]];
  const bulb = new THREE.Mesh(new THREE.LatheGeometry(bulbP.map(([r, y]) => V2(r, y)), 40), new THREE.MeshStandardMaterial({ color: '#111', roughness: .55 }));
  g.add(b, col, bulb);
  return shadowy(g);
}

// ── Cream jar: a small, low cosmetic jar (frosted warm-white glass, gold lid): the beauty-business object, low enough never to rise into the words
export function jar() {
  const g = new THREE.Group(), r = .046, h = .034;
  const bodyP = [[0, 0], [r - .004, 0], [r, .004], [r, h - .002], [r - .006, h]];
  const body = new THREE.Mesh(new THREE.LatheGeometry(bodyP.map(([x, y]) => V2(x, y)), 64), new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: .38, metalness: 0 }));
  const lidP = [[0, h], [r + .001, h], [r + .002, h + .003], [r + .002, h + .015], [r - .001, h + .018], [0, h + .018]];
  const lid = new THREE.Mesh(new THREE.LatheGeometry(lidP.map(([x, y]) => V2(x, y)), 64), MAT.gold());
  g.add(body, lid);
  return shadowy(g);
}

// ── Paper: a sticky note or a card-machine slip (a thin sheet with print)
export function sheet(world, cv, w, d, color = '#ffffff') {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.BoxGeometry(w, .0008, d), new THREE.MeshStandardMaterial({ color, roughness: .9 })); s.position.y = .0004;
  const f = face(world, cv, w, d, .0009);
  g.add(s, f); return shadowy(g);
}
