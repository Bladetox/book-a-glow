// Palette, fonts and Canvas 2D helpers for everything printed or written in the film.
// NextSlot's colours: black, champagne gold (site #B88B52, app #c8a46b), warm cream; the desk is a warm stone.
import { hash } from '/core/lib.js';
export { hash };
export const COL = {
  stone: '#d6cab6', ink: '#14120f', paper: '#f6f1e6', paperLine: '#e4dccd', pen: '#25283a', penFaint: 'rgba(37,40,58,.55)',
  gold: '#b88b52', goldApp: '#c8a46b', goldLight: '#f5cd8b', goldDim: '#94672f', leather: '#1a1815', black: '#0b0b0b', mute: '#51483d',
};
export const SANS = 'MS, sans-serif', BODY = 'IN, sans-serif', HAND = 'CV, cursive';

export function canvas(w, h, s = 2) {
  const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
  const x = c.getContext('2d'); x.scale(s, s); return [c, x];
}
export const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
export function txt(c, s, x, y, o = {}) {
  c.font = `${o.wt || 500} ${o.size || 20}px ${o.font || BODY}`; c.fillStyle = o.col || COL.ink;
  c.textAlign = o.align || 'left'; c.textBaseline = o.base || 'middle';
  c.letterSpacing = (o.ls || 0) + 'px'; c.fillText(s, x, y); c.letterSpacing = '0px';
  return c.measureText(s).width;
}
// fine paper grain, deterministic (every render of a canvas is the same)
export function grain(c, w, h, seed = 1, n = null, dark = 'rgba(51,40,28,.035)', light = 'rgba(255,255,255,.5)') {
  n = n || Math.round(w * h / 55);
  for (let i = 0; i < n; i++) {
    const x = hash(i * 1.37 + seed) * w, y = hash(i * 2.11 + seed * 3.7) * h, r = .6 + hash(i * 5.3 + seed) * 1.1;
    c.fillStyle = hash(i * 7.7 + seed) < .5 ? dark : light; c.fillRect(x, y, r, r);
  }
}
