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
  [20.7, 'front', 1.5, .0, 1.02, 34, null, R],
  // 7 stage 3: close on the guesses behind the ruler, then whip forward to the dashboard as it slides in
  [21.2, 'guess', 1.4, .12, .9, 34],
  [23.4, 'guess', 1.35, .06, .95, 34, null, R],
  // 8 the dashboard: numbers, then a grey question
  [24.4, 'dash', 1.22, -.06, .95, 34],
  [29.0, 'dash', 1.16, -.03, 1.0, 34, null, R],
  // 9 Nexty lands on it; hold to read and press; then pull up so the card and the reordered booking page are both in frame
  [29.7, 'dash', 1.08, -.03, 1.02, 34],
  [32.3, 'dash', 1.06, -.02, 1.02, 34, null, R],
  [32.85, 'act', 2.05, .0, 1.0, 34],
  [33.4, 'act', 2.0, .0, 1.02, 34, null, R],
  // 10 pull back over the whole desk; the title card lands on the ruler; hold
  [34.4, 'final', 3.35, .06, 1.12, 34],
  [DUR, 'final', 3.45, .04, 1.15, 34],
];
export const SHAKES = [[14.9, .004, 8], [29.75, .002, 10], [33.85, .003, 9]];
