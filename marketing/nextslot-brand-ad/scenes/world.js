// The tabletop: renderer, a honed travertine desk in low morning sun, a soft pool of window light, and small builders.
// Scale: 1 unit ≈ 0.5 m (the phone is 0.15 wide). The desk top is y = 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as K from './cards.js';

export const W = window.innerWidth || 1080, H = window.innerHeight || 1920;
export const LAND = W > H;   // the 16:9 cut

export function makeWorld() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H); document.body.prepend(renderer.domElement);
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const ANISO = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  const HAZE = new THREE.Color(K.COL.stone).multiplyScalar(.9); scene.background = HAZE; scene.fog = new THREE.FogExp2(HAZE, .06);
  const camera = new THREE.PerspectiveCamera(34, W / H, .005, 60);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .32;
  const hemi = new THREE.HemisphereLight(0xd2dcf2, 0xf1e2cc, .62);   // cool sky, warm bounce off the stone
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd9ad, 3.6);   // early sun through a window: warm and low
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.00012; sun.shadow.normalBias = .0005; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const tex = (cv, srgb = true) => { const x = new THREE.CanvasTexture(cv); if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = ANISO; return x; };

  // honed travertine: one 1.6-unit tile, repeated; a faint relief from the same picture
  const st = tex(stoneTile()); st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(16 / 1.6, 16 / 1.6);
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ map: st, roughness: .58, metalness: 0 }));
  desk.rotation.x = -Math.PI / 2; desk.receiveShadow = true; scene.add(desk);

  // window light: a soft warm pool on the stone, slightly brighter where the sun falls (additive, no shadow)
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), new THREE.MeshBasicMaterial({ map: tex(radial(512, 'rgba(255,236,205,.55)')), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .32 }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(-.25, .0004, -.15); pool.rotation.z = .35; scene.add(pool);

  return { renderer, scene, camera, sun, hemi, ANISO, tex, pool };
}

function radial(px, inner) {
  const [c, x] = K.canvas(px, px, 1), g = x.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
  g.addColorStop(0, inner); g.addColorStop(.55, inner.replace(/[\d.]+\)$/, '.22)')); g.addColorStop(1, 'rgba(255,236,205,0)');
  x.fillStyle = g; x.fillRect(0, 0, px, px); return c;
}

// travertine: warm sand base, large soft mottling, faint horizontal bedding veins, fine pits (deterministic)
function stoneTile(px = 2048) {
  const [c, x] = K.canvas(px, px, 1);
  x.fillStyle = K.COL.stone; x.fillRect(0, 0, px, px);
  const h = K.hash;
  for (let i = 0; i < 90; i++) {   // mottling: big soft blobs, a little lighter or darker
    const cx = h(i * 3.1) * px, cy = h(i * 7.7) * px, r = 120 + h(i * 1.9) * 380, light = h(i * 5.3) < .5;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, light ? 'rgba(250,244,232,.10)' : 'rgba(150,126,96,.07)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; for (const dx of [-px, 0, px]) for (const dy of [-px, 0, px]) { x.save(); x.translate(dx, dy); x.fillRect(cx - r, cy - r, 2 * r, 2 * r); x.restore(); }
  }
  for (let v = 0; v < 26; v++) {   // bedding veins along x, wrapping
    const y0 = h(v * 11.3) * px, a = .03 + h(v * 2.7) * .05, amp = 4 + h(v * 4.1) * 14, ph = h(v) * 6.28;
    x.strokeStyle = `rgba(140,112,80,${a})`; x.lineWidth = 1 + h(v * 9.1) * 3; x.beginPath();
    for (let i = 0; i <= px; i += 16) x.lineTo(i, y0 + Math.sin(i / px * 6.283 * (1 + v % 3) + ph) * amp);
    x.stroke();
  }
  K.grain(x, px, px, 11, 90000, 'rgba(110,88,60,.07)', 'rgba(255,252,244,.10)');
  for (let i = 0; i < 1400; i++) {   // pits
    const px0 = h(i * 1.3 + 4) * px, py0 = h(i * 2.9 + 8) * px, r = .8 + h(i * 6.1) * 2.6;
    x.fillStyle = `rgba(120,98,70,${.08 + h(i * 3.3) * .16})`; x.beginPath(); x.ellipse(px0, py0, r * 1.8, r, 0, 0, 7); x.fill();
  }
  return c;
}

export const rbox = (w, h, d, r = .003, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, r);
