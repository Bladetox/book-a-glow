// The one take for "Two studios", framed for 1080×1920: [t, target (Vector3 | subject), dist, az, el, fov, target offset?, {ease}?] and shakes [t, amp, decay].
// az 0 = camera on the +z side looking toward −z: the half behind the ruler sits at the top of the frame, the half in front at the bottom.
import { DUR } from './vo.js';
import { V } from './anim.js';
const R = { ease: 1 };
export const KEYS = [
  // 1 fall onto the ruler: two identical stylists, one each side
  [0.0, 'mid', 2.3, .35, 1.2, 34],
  [0.6, 'mid', 1.42, .2, .78, 34],
  [3.7, 'mid', 1.4, .05, .8, 34, null, R],
  // 2 crane back: the chat phone and the diary
  [4.4, 'back', 1.5, .02, .98, 34],
  [6.35, 'back', 1.46, .0, 1.02, 34, null, R],
  // 3 whip forward: the booking page and the calendar
  [6.95, 'front', 1.55, .05, .98, 34],
  [8.5, 'front', 1.52, .02, 1.0, 34, null, R],
  // 4 stage 1 on both halves
  [9.2, 'stage', 1.55, .14, .82, 34],
  [11.8, 'stage', 1.5, .1, .85, 34, null, R],
  // 5 stage 2 behind: low on the bubble tower, then the topple
  [12.5, 'tower', .95, .4, .5, 34],
  [14.8, 'tower', 1.35, .32, .52, 34, null, R],
  [15.3, 'tower', 1.3, .28, .6, 34, null, R],
  // 6 whip forward: the calendar fills
  [15.95, 'front', 1.55, .06, .95, 34],
  [20.0, 'front', 1.5, .0, 1.02, 34, null, R],
  // 7 stage 3: both halves
  [21.0, 'final', 3.1, .1, 1.05, 34, V(.06, 0, 0)],
  [23.9, 'final', 3.0, .08, 1.08, 34, V(.06, 0, 0), R],
  // 8 push in: Studio invoices each stylist
  [24.7, 'studio', 1.22, -.06, .95, 34],
  [28.1, 'studio', 1.18, -.03, 1.0, 34, null, R],
  // 9 pull back over the whole desk; the title card lands on the ruler; hold
  [29.4, 'final', 3.35, .06, 1.12, 34],
  [DUR, 'final', 3.45, .04, 1.15, 34],
];
export const SHAKES = [[14.9, .004, 8], [29.0, .003, 9]];
