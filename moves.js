// 동작 정의(dance-guide/guide.py의 pose()와 같음)와 판정 규칙.
// 좌표는 캐릭터 단위: 어깨 너비 120, 어깨 높이 y=-138, 위가 음수. lh/L = 화면 왼쪽 손.
import { lerp } from './chars.js';
export const NAME = { clap: '박수', wave: '좌우 흔들기', heart: '가슴 하트', point: '손 뻗기', twinkle: '반짝반짝', hooray: '두 팔 활짝', sled: '썰매 달리기', follow: '선생님 따라하기', end: '마무리' };
export const SUB = { clap: '가슴 앞에서 짝!', wave: '몸을 좌우로 살랑', heart: '가슴 앞에 하트', point: '한 손씩 비스듬히', twinkle: '어깨 옆에서 반짝반짝', hooray: '가슴에서 옆으로 활짝', sled: '고삐 잡고 콩콩', follow: '영상 속 선생님과 똑같이!', end: '참 잘했어요!' };
export const COL = { clap: '#ffd45a', wave: '#7fd6ff', heart: '#ff8fb5', point: '#a6f08f', twinkle: '#fff27a', hooray: '#ffb15a', sled: '#ff9a72', follow: '#7fd6ff', end: '#ffd45a' };
export function direction(mv, k) {
  if (mv === 'wave') return k % 2 === 0 ? '← 왼쪽' : '오른쪽 →';
  if (mv === 'point') return k % 2 === 0 ? '← 왼손' : '오른손 →';
  return '';
}
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const out = (t, a, b) => { const x = clamp((t - a) / (b - a)); return 1 - (1 - x) ** 3; };

export function pose(mv, p) {
  const k = Math.floor(p), u = p - k, e = Math.exp(-u * 7), fx = [];
  const P = { eyes: '^', mouth: 'D', lean: 0, tilt: 0, sq: 0, lf: 0, rf: 0, bend: 16 };
  if (mv === 'clap') {
    const sep = 14 + 74 * Math.sin(Math.PI * u) ** .8;
    Object.assign(P, { lh: [-sep, -112], rh: [sep, -112], sq: .05 * e, armfront: 1 });
    if (e > .15) fx.push(['burst', 0, -112, e]);
  } else if (mv === 'wave') {
    const sd = -Math.cos(Math.PI * p);
    Object.assign(P, { lh: [-112 + sd * 34, -108 - 10 * sd], rh: [112 + sd * 34, -108 + 10 * sd], lean: sd * .17, tilt: sd * .1, armfront: 1 });
  } else if (mv === 'heart') {
    const sd = -Math.cos(Math.PI * p) * .7;
    Object.assign(P, { lh: [-24, -122], rh: [24, -122], bend: 44, lean: sd * .09, tilt: sd * .06, armfront: 1 });
    fx.push(['heart', 0, -150, .9 + .25 * e]);
  } else if (mv === 'point') {
    const upL = k % 2 === 0, a = out(u, 0, .28);
    const hand = (sg, nowUp, wasUp) => { const down = [sg * 96, -92], up = [sg * 178, -232], s0 = wasUp ? up : down, s1 = nowUp ? up : down; return [lerp(s0[0], s1[0], a), lerp(s0[1], s1[1], a)]; };
    Object.assign(P, { lh: hand(-1, upL, !upL), rh: hand(1, !upL, upL), lean: (upL ? -1 : 1) * .07 * a, eyes: 'o', look: (upL ? -1 : 1) * .6, looky: -.4 });
    const h = upL ? P.lh : P.rh; if (a > .8) fx.push(['star', h[0] + (upL ? -30 : 30), h[1] - 30, .6 + .5 * e]);
  } else if (mv === 'twinkle') {
    const an = 2 * Math.PI * p * 2;
    Object.assign(P, { lh: [-136 + 12 * Math.cos(an), -182 + 12 * Math.sin(an)], rh: [136 - 12 * Math.cos(an), -182 + 12 * Math.sin(an)], sq: .03 * e, eyes: '*' });
    for (const sg of [-1, 1]) fx.push(['star', sg * 178, -238, .5 + .5 * e]);
  } else if (mv === 'hooray') {
    const d = Math.sin(Math.PI * u) ** 2;
    Object.assign(P, { lh: [lerp(-188, -40, d), lerp(-150, -120, d)], rh: [lerp(188, 40, d), lerp(-150, -120, d)], sq: .05 * e, armfront: 1 });
  } else if (mv === 'sled') {
    Object.assign(P, { lh: [-58, -100 + 30 * e], rh: [58, -100 + 30 * e], armfront: 1, sq: .07 * e, lf: 14 * e * (k % 2), rf: 14 * e * ((k + 1) % 2), eyes: 'o' });
  } else {
    Object.assign(P, { lh: [-180, -140], rh: [180, -140], armfront: 1 });
    for (const sg of [-1, 1]) fx.push(['star', sg * 210, -220, .8 + .2 * Math.sin(p * 3)]);
  }
  P.fx = fx; return P;
}
export function blend(a, b, k) {
  const r = { ...b };
  for (const key of ['lh', 'rh']) r[key] = [lerp(a[key][0], b[key][0], k), lerp(a[key][1], b[key][1], k)];
  for (const key of ['lean', 'tilt', 'sq', 'lf', 'rf', 'bend', 'look', 'looky']) r[key] = lerp(a[key] || 0, b[key] || 0, k);
  return r;
}

// ---- 판정: frames = 판정 시점 ±창 안의 내 자세들 {L:[x,y], R:[x,y], sway}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const inY = (y, a, b) => (y >= a && y <= b ? 1 : 0.25);
export function frameScore(mv, k, f) {
  const { L, R, sway } = f, mid = [(L[0] + R[0]) / 2, (L[1] + R[1]) / 2], d = dist(L, R);
  switch (mv) {
    case 'clap': return clamp((125 - d) / 60) * inY(mid[1], -320, 30);
    case 'wave': { const sd = k % 2 === 0 ? -1 : 1; return clamp((sway * sd) / 0.09); }
    case 'heart': return clamp((150 - d) / 60) * inY(mid[1], -280, -20);
    case 'point': { const tx = k % 2 === 0 ? -1 : 1, h = tx < 0 ? L : R; return clamp((h[0] * tx - 95) / 55) * clamp((-h[1] - 110) / 50); }
    case 'twinkle': return Math.min(clamp((Math.abs(L[0]) - 55) / 40), clamp((Math.abs(R[0]) - 55) / 40)) * inY(L[1], -330, -90) * inY(R[1], -330, -90);
    case 'hooray': return clamp((R[0] - L[0] - 190) / 110) * inY(mid[1], -290, -30);
    case 'sled': return clamp((150 - Math.abs(mid[0])) / 60) * clamp((185 - d) / 45) * inY(mid[1], -230, 30);
    default: return 0;
  }
}
// ---- 선생님 따라하기(유치부): 영상에서 뽑은 선생님 자세 track {fps, L:[x,y,...], R:[...], lean:[...]}
export function trackAt(tr, t) {
  const n = tr.lean.length, u = Math.max(0, Math.min(n - 1, t * tr.fps)), i = Math.min(n - 2, Math.floor(u)), a = u - i;
  const g = (A, j) => lerp(A[2 * i + j], A[2 * i + 2 + j], a);
  return { L: [g(tr.L, 0), g(tr.L, 1)], R: [g(tr.R, 0), g(tr.R, 1)], lean: lerp(tr.lean[i], tr.lean[i + 1], a) };
}
export function trackPose(tr, t) {
  const q = trackAt(tr, t);
  return { lh: q.L, rh: q.R, lean: q.lean, tilt: q.lean * .5, sq: 0, lf: 0, rf: 0, bend: 16, eyes: '^', mouth: 'D', armfront: Math.max(q.L[1], q.R[1]) > -170 ? 1 : 0, fx: [] };
}
const LAGS = [0, .12, .24, .36]; // 아이들은 선생님보다 조금 늦게 움직인다
function followScore(tr, f) {
  let best = 0;
  for (const lag of LAGS) { const q = trackAt(tr, f.t - lag), d = (dist(f.L, q.L) + dist(f.R, q.R)) / 2; best = Math.max(best, clamp((100 - d) / 50)); }
  return best;
}
export function judge(mv, k, frames, tr) {
  if (!frames.length) return null;
  if (mv === 'follow') { let b = 0; for (const f of frames) b = Math.max(b, followScore(tr, f)); return b; }
  let best = 0; for (const f of frames) best = Math.max(best, frameScore(mv, k, f));
  if (mv === 'sled') { // 콩콩: 손이 위아래로 움직였는지
    const ys = frames.map(f => (f.L[1] + f.R[1]) / 2); best *= clamp((Math.max(...ys) - Math.min(...ys)) / 26, .3, 1);
  }
  if (mv === 'twinkle') { // 손을 흔들었는지(가볍게)
    const xs = frames.map(f => f.L[0] - f.R[0]); best *= clamp((Math.max(...xs) - Math.min(...xs)) / 12, .5, 1);
  }
  return best;
}
