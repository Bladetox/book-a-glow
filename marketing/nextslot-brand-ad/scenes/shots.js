// The one take: [t, target (Vector3 | subject name), dist, az, el, fov, target offset?, {ease}?] and shakes [t, amp, decay].
// az 0 = the camera on the +z side looking toward −z (the far edge of the desk is the top of the frame).
// Both cuts share the moves on the objects (the vertical field of view is the same, so the phone reads at the same size);
// the wide frames differ: the vertical cut keeps the open stone above the objects, the 16:9 cut keeps it to their left.
import { AT } from './film.js';
import { LAND } from './world.js';
import { seg, eio, lerp } from '/core/lib.js';
const R = { ease: 1 }, PHI = AT.phone[2];
// lens shift [t, x px, y px]: the vertical cut keeps the subject a little below centre (the words live above it);
// the 16:9 cut lowers the opening and scene 2 (clear of the words) and slides the phone left in scene 4 (the words sit on the right, over open stone)
const OFFK = LAND
  ? [[0, 0, -170], [4.4, 0, -170], [5.4, 0, -160], [9.2, 0, -160], [10.6, 0, 0], [14.3, 0, 0], [14.9, 200, 0], [20.45, 200, 0], [21.5, 0, 0]]
  : [[0, 0, -70]];
export const OFFY = t => {
  if (t <= OFFK[0][0]) return OFFK[0].slice(1);
  for (let i = 1; i < OFFK.length; i++) { const [t0, x0, y0] = OFFK[i - 1], [t1, x1, y1] = OFFK[i]; if (t < t1) { const u = eio(seg(t, t0, t1)); return [lerp(x0, x1, u), lerp(y0, y1, u)]; } }
  return OFFK[OFFK.length - 1].slice(1);
};
const wide = LAND ? ['wideL', 1.7] : ['wideV', 2.72], fin = LAND ? ['finalL', 1.62] : ['finalV', 2.8];
export const KEYS = [
  // 1 the business they built: low from the left, across the cup to the open diary (focus pulls from cup to diary)
  [0.0, 'open', .95, -.95, .46, 30],
  [4.3, 'diary', .98, -.62, .7, 32, null, R],
  // 2 busier: a slow truck across the diary as it fills, then closer on the phone as the messages stack up
  [5.3, 's2a', 1.0, -.22, .9, 34],
  [6.9, 's2b', 1.0, -.1, .95, 34],
  [8.75, 'phoneN', .62, .03, 1.0, 34, null, R],
  // 3 the bigger question: pull back and rise until the desk shows how much open space there is
  [10.4, 'wide1', 1.4, .02, 1.18, 34],
  [12.4, wide[0], wide[1], 0, 1.38, 34],
  [13.55, wide[0], wide[1] * 1.02, 0, 1.4, 34, null, R],
  // 4 NextSlot: down onto the phone, three stops on the real screen
  [14.75, 'kpi', .47, PHI, 1.22, 34],
  [15.95, 'kpi', .44, PHI, 1.25, 34, null, R],
  [16.5, 'busy', .46, PHI, 1.24, 34],
  [17.5, 'quiet', .42, PHI, 1.23, 34, null, R],
  [18.15, 'nexty', .44, PHI, 1.2, 34],
  [20.45, 'nexty', .4, PHI, 1.16, 34, null, R],
  // … then across to the diary as the clutter lifts away and it closes, the pen settling beside it
  [21.3, 'pull', 1.0, -.02, 1.08, 34],
  [22.5, 'tidy', 1.45, -.12, .98, 34],
  // 5 the possibility: rise over the whole desk, composed, with room to grow
  // (vertical: settle on the tidy desk, then rise; 16:9: straight to the wide frame, the desk on the right and the open stone on the left for the words)
  ...(LAND ? [
    [24.0, fin[0], fin[1] * 1.03, -.03, 1.44, 34],
  ] : [
    [23.2, 'tidy', 1.5, -.14, 1.02, 34, null, R],
    [26.2, fin[0], fin[1], -.02, 1.48, 34],
  ]),
  [30.0, fin[0], fin[1] * .985, 0, 1.5, 34],
];
export const SHAKES = [];
