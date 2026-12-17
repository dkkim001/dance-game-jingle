// 햄스터·토끼 캐릭터: dance-guide/chars.py의 char()를 Canvas2D로 옮긴 것(쓰는 옵션만).
// (x,y)는 두 발 사이 바닥, 크기 1이면 키 약 330. lh/rh = 화면 왼쪽/오른쪽 손 위치(캐릭터 좌표).
export const INK = '#3a2620';
export const PAL = {
  ham: { f: '#e39a4f', b: '#fff0d8', e: '#f7b9a0', s: '#b86a34' }, ham2: { f: '#b9794a', b: '#f7e3c8', e: '#e9a58f', s: '#8a5230' },
  ham3: { f: '#f0c987', b: '#fffaf0', e: '#f5b9a5', s: '#cc9a58' }, rab: { f: '#f3eef2', b: '#ffffff', e: '#f3a3b3', s: '#c9bdd0' },
  rab2: { f: '#b8aebf', b: '#f2ecf4', e: '#eaa0b2', s: '#8c8097' }, rab3: { f: '#d9b79a', b: '#fbefe2', e: '#eea596', s: '#b08a6c' },
};
export const lerp = (a, b, k) => a + (b - a) * k;
export function ell(c, x, y, rx, ry, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(rx, ry); c.moveTo(1, 0); c.arc(0, 0, 1, 0, Math.PI * 2); c.restore();
}
export function fs(c, col, w = 6, ink = INK) {
  c.fillStyle = col; c.fill();
  if (w) { c.strokeStyle = ink; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
  c.beginPath();
}
export function rr(c, x, y, w, h, r) {
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function limb(c, x0, y0, x1, y1, bend, w, col) {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x1 - x0, dy = y1 - y0, L = Math.max(1, Math.hypot(dx, dy));
  const cx = mx - dy / L * bend, cy = my + dx / L * bend; c.lineCap = 'round';
  for (const [ww, cc] of [[w + 11, INK], [w, col]]) {
    c.beginPath(); c.moveTo(x0, y0);
    c.bezierCurveTo(lerp(x0, cx, .67), lerp(y0, cy, .67), lerp(x1, cx, .67), lerp(y1, cy, .67), x1, y1);
    c.lineWidth = ww; c.strokeStyle = cc; c.stroke();
  }
  c.beginPath();
}
export function shadow(c, x, y, s, a = .3) { c.beginPath(); ell(c, x, y, 92 * s, 15 * s); c.fillStyle = `rgba(13,5,26,${a})`; c.fill(); c.beginPath(); }

export function char(c, kind, x, y, s, t, k = {}) {
  const P = PAL[kind], rab = kind.startsWith('rab'), g = (n, d) => (k[n] === undefined ? d : k[n]);
  const lh = g('lh', [-92, -70]), rh = g('rh', [92, -70]), lf = g('lf', 0), rf = g('rf', 0), sq = g('sq', 0), bend = g('bend', 16);
  c.save(); c.globalAlpha = g('a', 1); c.translate(x, y); c.scale(s, s); c.scale(1 + sq, 1 - sq); c.rotate(g('lean', 0)); c.beginPath();
  for (const [sg, l] of [[-1, lf], [1, rf]]) { ell(c, sg * 38, -10 - l, 36, 18, sg * .06 - l * .004 * sg); fs(c, P.f); }
  const body = () => { c.beginPath(); c.moveTo(-58, -165); c.bezierCurveTo(-92, -110, -98, -22, -52, -16); c.bezierCurveTo(-20, -10, 20, -10, 52, -16); c.bezierCurveTo(98, -22, 92, -110, 58, -165); c.closePath(); };
  body(); fs(c, P.f);
  c.save(); body(); c.clip(); c.beginPath(); ell(c, 0, -72, 58, 62); fs(c, P.b, 0);
  c.moveTo(34, -170); c.bezierCurveTo(62, -110, 62, -40, 20, 0); c.lineTo(110, 0); c.lineTo(110, -170); c.closePath(); c.fillStyle = 'rgba(42,20,48,.20)'; c.fill(); c.restore(); c.beginPath();
  const arms = () => { for (const [sg, h, sh] of [[-1, lh, [-60, -138]], [1, rh, [60, -138]]]) { limb(c, sh[0], sh[1], h[0], h[1], sg * bend, 26, P.f); ell(c, h[0], h[1], 19, 18); fs(c, P.f); } };
  if (!g('armfront')) arms();
  const sc = rab ? '#3fa89c' : '#f2b33d';
  // head
  c.save(); c.translate(0, -160); c.rotate(g('tilt', 0)); c.translate(0, -58);
  const er = .05 * Math.sin(t * 3 + x);
  if (rab) {
    for (const sg of [-1, 1]) {
      c.save(); c.translate(sg * 40, -66); c.rotate(sg * .14 + er);
      if (sg === 1) {
        ell(c, 0, -46, 24, 58); fs(c, P.f); ell(c, 0, -44, 11, 40); fs(c, P.e, 0);
        c.save(); c.translate(4, -92); c.rotate(1.9 + er); ell(c, 0, -32, 23, 46); fs(c, P.f); c.restore();
      } else { ell(c, 0, -70, 24, 84); fs(c, P.f); ell(c, 0, -66, 11, 60); fs(c, P.e, 0); }
      c.restore();
    }
  } else for (const sg of [-1, 1]) { ell(c, sg * 72, -72, 31, 31); fs(c, P.f); ell(c, sg * 72, -70, 17, 17); fs(c, P.e, 0); }
  const hd = () => {
    c.beginPath();
    if (rab) { c.moveTo(0, -88); c.bezierCurveTo(70, -90, 104, -42, 100, 4); c.bezierCurveTo(98, 50, 54, 74, 0, 74); c.bezierCurveTo(-54, 74, -98, 50, -100, 4); c.bezierCurveTo(-104, -42, -70, -90, 0, -88); }
    else { c.moveTo(0, -88); c.bezierCurveTo(66, -90, 98, -50, 104, -4); c.bezierCurveTo(126, 20, 112, 72, 58, 76); c.bezierCurveTo(30, 80, -30, 80, -58, 76); c.bezierCurveTo(-112, 72, -126, 20, -104, -4); c.bezierCurveTo(-98, -50, -66, -90, 0, -88); }
    c.closePath();
  };
  hd(); fs(c, P.f); c.save(); hd(); c.clip(); c.beginPath();
  if (rab) { ell(c, 0, 40, 62, 40); fs(c, P.b, 0); }
  else { for (const sg of [-1, 1]) { ell(c, sg * 50, 42, 60, 46); fs(c, P.b, 0); } c.moveTo(-13, -92); c.lineTo(13, -92); c.lineTo(6, -38); c.lineTo(-6, -38); c.closePath(); fs(c, P.s, 0); }
  c.moveTo(58, -100); c.bezierCurveTo(96, -40, 96, 40, 40, 90); c.lineTo(150, 90); c.lineTo(150, -100); c.closePath(); c.fillStyle = 'rgba(42,20,48,.14)'; c.fill(); c.restore(); c.beginPath();
  let ey = g('eyes', 'o'); const lk = g('look', 0), ly = g('looky', 0);
  if (ey === 'o' && Math.floor(t * 24 + x) % 97 < 4) ey = '-';
  for (const sg of [-1, 1]) {
    const ex = sg * 41 + lk * 7, e_y = -6 + ly * 6; c.strokeStyle = INK; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath();
    if (ey === 'o') { ell(c, ex, e_y, 12, 16); fs(c, INK, 0); ell(c, ex + 4, e_y - 6, 4.5, 5); fs(c, '#ffffff', 0); }
    else if (ey === '^') { c.moveTo(ex - 15, e_y + 6); c.bezierCurveTo(ex - 8, e_y - 12, ex + 8, e_y - 12, ex + 15, e_y + 6); c.stroke(); }
    else if (ey === '-') { c.moveTo(ex - 14, e_y + 2); c.lineTo(ex + 14, e_y + 2); c.stroke(); }
    else if (ey === '*') { for (let i = 0; i < 10; i++) { const q = i % 2 === 0 ? 20 : 9, a0 = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(ex + q * Math.cos(a0), e_y + q * Math.sin(a0)); } c.closePath(); fs(c, '#ffd23f', 4); }
    c.beginPath(); ell(c, sg * 72, 24, 15, 9); c.fillStyle = 'rgba(255,143,143,.5)'; c.fill(); c.beginPath();
  }
  ell(c, lk * 5, 16, 9, 6.5); fs(c, rab ? '#e07a8c' : '#7a3f3a', 0);
  const mx = lk * 5, m = g('mouth', 'D');
  if (m === 'D') {
    const w_ = 30, h_ = 21, o = .85 + .15 * Math.sin(Math.floor(t * 12) * 1.9);
    const mp = () => { c.beginPath(); c.moveTo(mx - w_, 28); c.bezierCurveTo(mx - w_, 28 + h_ * 2 * o, mx + w_, 28 + h_ * 2 * o, mx + w_, 28); c.closePath(); };
    mp(); fs(c, '#7c2430', 5); c.save(); mp(); c.clip(); c.beginPath(); ell(c, mx, 32 + h_ * 1.8 * o, w_ * .8, h_ * .7); fs(c, '#ff8d8d', 0); c.restore(); c.beginPath();
  } else { c.strokeStyle = INK; c.lineWidth = 5.5; c.moveTo(mx - 17, 27); c.bezierCurveTo(mx - 12, 38, mx - 3, 36, mx, 27); c.bezierCurveTo(mx + 3, 36, mx + 12, 38, mx + 17, 27); c.stroke(); c.beginPath(); }
  if (rab) { c.rect(mx - 8, 28, 16, 13); fs(c, '#ffffff', 3.5); }
  if (g('head') === 'santa') {
    c.moveTo(-66, -74); c.bezierCurveTo(-50, -150, 20, -170, 84, -112); c.bezierCurveTo(56, -112, 60, -92, 66, -74); c.closePath(); fs(c, '#d8343a');
    rr(c, -78, -90, 156, 28, 14); fs(c, '#fff6ea'); ell(c, 88, -106, 16, 16); fs(c, '#fff6ea');
  }
  c.restore(); c.beginPath();
  // scarf
  c.moveTo(-66, -172); c.bezierCurveTo(-40, -150, 40, -150, 66, -172); c.bezierCurveTo(82, -150, 70, -136, 54, -134); c.bezierCurveTo(20, -122, -20, -122, -54, -134); c.bezierCurveTo(-70, -136, -82, -150, -66, -172); c.closePath(); fs(c, sc);
  const w = Math.sin(t * 5 + x) * 6; c.moveTo(30, -136); c.lineTo(62, -140); c.lineTo(72 + w, -78); c.lineTo(38 + w, -74); c.closePath(); fs(c, sc);
  if (g('armfront')) arms();
  c.restore(); c.beginPath();
}
