// 율동 따라하기 게임: 폰 전면 카메라 자세 인식 → 가운데 내 캐릭터가 따라 움직이고 박자마다 판정.
// 카메라 영상은 기기 안에서만 처리하고 어디로도 보내지 않는다.
import { char, shadow, ell, fs, rr, lerp, INK } from './chars.js';
import { pose, blend, NAME, SUB, COL, direction, judge, trackPose } from './moves.js';

const W = 720, H = 1280;
const Q = new URLSearchParams(location.search);
const DEMO_Q = Q.has('demo'), SONG_KEY = Q.get('song') || '2_jingle';
const MODES = [{ name: '2026 송페스티벌', keys: ['1_birth', '2_jingle', '3_angels', '4_glory', '5_finale'] },
  { name: '청운유치부 성탄찬양', keys: ['k1_baby', 'k2_shalom'] }];
let modeIdx = MODES.findIndex(m => m.keys.includes(SONG_KEY)); if (modeIdx < 0) modeIdx = 0;
let KEYS = MODES[modeIdx].keys, songIdx = Math.max(0, KEYS.indexOf(SONG_KEY)), loadingSong = false;
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const WIN = 0.32; // 판정 창(초): 박자 앞뒤
// 속도: 음악을 느리게 틀면 캐릭터·판정도 노래 시간 기준이라 함께 느려진다(음높이는 유지).
const SPEEDS = [[0.6, '아주 천천히'], [0.75, '천천히'], [0.9, '조금 천천히'], [1, '원래 속도']];
let speedIdx = (() => { const q = parseFloat(Q.get('speed')); if (q) { const i = SPEEDS.findIndex(s => s[0] === q); if (i >= 0) return i; }
  const v = +(localStorage.getItem('danceSpeed') ?? 1); return v >= 0 && v < SPEEDS.length ? v : 1; })();
function applySpeed() { const r = SPEEDS[speedIdx][0]; if (ytp && ytp.setPlaybackRate) ytp.setPlaybackRate(r); audio.defaultPlaybackRate = r; audio.playbackRate = r; audio.preservesPitch = true; audio.webkitPreservesPitch = true; }

const cv = document.getElementById('c'), c = cv.getContext('2d');
const video = document.getElementById('v');
const audio = new Audio();
// ---------- 유튜브 곡(유치부 모드): 음원을 따로 올리지 않고 원본 영상을 게임 화면 안에서 재생
let ytp = null, ytApi = null, ytLast = -1, ytBase = 0, ytAt = 0, ytOut = 0, playStart = 0;
const YT_BOX = [30, 226, 548, 308]; // 캔버스 좌표(x,y,w,h)
const ytWrap = document.getElementById('ytwrap');
function ytLoadApi() {
  if (!ytApi) ytApi = new Promise(res => { window.onYouTubeIframeAPIReady = res; const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc); });
  return ytApi;
}
async function ytPrepare(id) {
  await ytLoadApi();
  if (ytp) { ytp.cueVideoById(id); return; }
  await new Promise(res => { ytp = new YT.Player('yt', { videoId: id, width: '100%', height: '100%', playerVars: { playsinline: 1, controls: 0, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3 }, events: { onReady: res } }); });
}
function ytPlace(show) {
  if (!show) { ytWrap.style.left = '-2000px'; return; }
  const r = cv.getBoundingClientRect(), k = r.width / W, [x, y, w, h] = YT_BOX;
  Object.assign(ytWrap.style, { left: r.left + x * k + 'px', top: r.top + y * k + 'px', width: w * k + 'px', height: h * k + 'px' });
}
function mTime() {
  if (!song.yt) return audio.currentTime;
  if (!ytp || !ytp.getCurrentTime) return 0;
  const r = ytp.getCurrentTime(), now = performance.now();
  if (r !== ytLast) { ytLast = r; ytBase = r; ytAt = now; }
  if (ytp.getPlayerState() !== 1) return Math.max(r, ytOut === r ? r : r);
  const tt = Math.min(ytBase + (now - ytAt) / 1000 * (ytp.getPlaybackRate() || 1), ytBase + .6);
  ytOut = Math.max(ytOut, tt); if (ytOut > tt + .3) ytOut = tt; return ytOut;
}
function mPlay() {
  playStart = performance.now(); ytOut = 0;
  if (song.yt) { if (!ytp) return; ytp.seekTo(0, true); applySpeed(); ytp.playVideo(); }
  else { audio.currentTime = 0; applySpeed(); audio.play(); }
}
function mPause() { if (song.yt) { ytp && ytp.pauseVideo && ytp.pauseVideo(); } else audio.pause(); }
function mEnded() { return song.yt ? (ytp && ytp.getPlayerState && ytp.getPlayerState() === 0) : audio.ended; }
function ytStuck() { return song.yt && ytp && performance.now() - playStart > 2500 && ![1, 3].includes(ytp.getPlayerState()); }
let song, G, state = 'title', demo = DEMO_Q, msg = '', landmarker = null;
let me = null;             // 내 자세 {L,R,sway,tilt,t}
let frames = [];           // 판정용 기록
let tapAny = null, res = null, buttons = [], camOn = true, calibOk = 0, countStart = 0, lastLm = null;

// ---------- 화면 크기
function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1), s = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px'; cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', fit); fit();

// ---------- 곡
async function loadSong() {
  loadingSong = true; const s = await (await fetch(`data/${KEYS[songIdx]}.json`)).json();
  if (s.yt) { audio.removeAttribute('src'); try { await ytPrepare(s.yt); } catch (e) { console.error(e); } }
  song = s; loadingSong = false; G = song.grid; if (!s.yt) { audio.src = song.audio; audio.preload = 'auto'; } applySpeed();
}
function bp(t) { // 시간 → 박 번호(연속)
  if (t <= G[0]) return 0; for (let i = 1; i < G.length; i++) if (t < G[i]) return i - 1 + (t - G[i - 1]) / (G[i] - G[i - 1]);
  return G.length - 1;
}
function segAt(t) { let j = 0; song.segs.forEach((g, i) => { if (t >= g.t0 - 1e-6) j = i; }); return j; }
function refState(t) {
  const j = segAt(t), g = song.segs[j], p = Math.max(0, (bp(t) - g.i0) / g.per);
  if (song.track && g.mv === 'follow') return { g, p, P: trackPose(song.track, t) }; // 유치부: 영상 속 선생님 자세 그대로
  let P = pose(g.mv, g.mv === 'end' ? t - g.t0 : p);
  if (j > 0 && t < g.t0 + .24) { const q = song.segs[j - 1]; P = blend(pose(q.mv, (bp(g.t0) - q.i0) / q.per), P, smooth((t - g.t0) / .24)); }
  return { g, p, P };
}
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

// ---------- 카메라 + 자세 인식
async function startCamera() {
  msg = '카메라 켜는 중…';
  const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  video.srcObject = st; await video.play();
  msg = '자세 인식 모델 불러오는 중…';
  const { FilesetResolver, PoseLandmarker } = await import(`${MP}/vision_bundle.mjs`);
  const fsr = await FilesetResolver.forVisionTasks(`${MP}/wasm`);
  const opts = d => ({ baseOptions: { modelAssetPath: MODEL, delegate: d }, runningMode: 'VIDEO', numPoses: 1 });
  try { landmarker = await PoseLandmarker.createFromOptions(fsr, opts('GPU')); }
  catch (e) { landmarker = await PoseLandmarker.createFromOptions(fsr, opts('CPU')); }
  msg = '';
}
let lastVT = -1;
function readPose(now) {
  if (!landmarker || video.readyState < 2 || video.currentTime === lastVT) return;
  lastVT = video.currentTime;
  const r = landmarker.detectForVideo(video, now), lm = r.landmarks && r.landmarks[0];
  lastLm = lm || null;
  if (!lm) { me = null; return; }
  const vw = video.videoWidth, vh = video.videoHeight, P = i => [(1 - lm[i].x) * vw, lm[i].y * vh], vis = i => (lm[i].visibility ?? 1);
  if (vis(11) < .5 || vis(12) < .5) { me = null; return; }
  const sl = P(11), sr = P(12), w = Math.hypot(sr[0] - sl[0], sr[1] - sl[1]); // 거울 화면: 내 왼쪽 어깨(11)가 화면 왼쪽
  if (w < 8) { me = null; return; }
  const S = [(sl[0] + sr[0]) / 2, (sl[1] + sr[1]) / 2], k = 120 / w;
  const toC = p => [Math.max(-260, Math.min(260, (p[0] - S[0]) * k)), Math.max(-440, Math.min(60, (p[1] - S[1]) * k - 138))];
  const L = vis(15) > .3 ? toC(P(15)) : (me ? me.L : [-92, -70]), R = vis(16) > .3 ? toC(P(16)) : (me ? me.R : [92, -70]);
  const lean = Math.max(-.4, Math.min(.4, Math.atan2(sr[1] - sl[1], sr[0] - sl[0])));
  const nose = (P(0)[0] - S[0]) * k / 120;
  const sway = lean + nose * .35;
  const sh = w / vw;
  setMe(L, R, sway, lean, sh);
}
function setMe(L, R, sway, lean, sh = .3) {
  const a = .55;
  if (!me) me = { L, R, sway, lean, sh };
  else { me.L = [lerp(me.L[0], L[0], a), lerp(me.L[1], L[1], a)]; me.R = [lerp(me.R[0], R[0], a), lerp(me.R[1], R[1], a)]; me.sway = lerp(me.sway, sway, a); me.lean = lerp(me.lean, lean, a); me.sh = sh; }
}
function demoPose(t) { // 체험 모드: 정답 자세 + 약간의 흔들림을 '내 자세'로
  const { P } = refState(t + .05), n = () => (Math.random() - .5) * 10;
  setMe([P.lh[0] + n(), P.lh[1] + n()], [P.rh[0] + n(), P.rh[1] + n()], P.lean, P.lean);
}

// ---------- 무대(한 번만 그림)
const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
(function drawBg() {
  const b = bg.getContext('2d'); let gr = b.createLinearGradient(0, 0, 0, 560); gr.addColorStop(0, '#121a3a'); gr.addColorStop(1, '#2a2f66'); b.fillStyle = gr; b.fillRect(0, 0, W, 560);
  gr = b.createLinearGradient(0, 540, 0, 1010); gr.addColorStop(0, '#5a3522'); gr.addColorStop(1, '#b0743f'); b.fillStyle = gr; b.fillRect(0, 540, W, 480);
  b.strokeStyle = 'rgba(58,34,22,.45)'; b.lineWidth = 2; b.beginPath();
  for (let i = -10; i <= 10; i++) { b.moveTo(360 + i * 46, 540); b.lineTo(360 + i * 150, 1010); } b.stroke();
  gr = b.createRadialGradient(360, 820, 0, 360, 820, 420); gr.addColorStop(0, 'rgba(255,217,160,.25)'); gr.addColorStop(1, 'rgba(255,217,160,0)'); b.fillStyle = gr; b.fillRect(0, 400, W, 620);
  for (const x of [40, 680]) for (let k = 0; k < 3; k++) { const w = 46 - k * 11, y = 560 - k * 30; b.beginPath(); b.moveTo(x - w, y); b.lineTo(x + w, y); b.lineTo(x, y - 50); b.closePath(); b.fillStyle = '#2f7a4c'; b.fill(); b.strokeStyle = INK; b.lineWidth = 3; b.stroke(); }
})();
const LIGHTS = Array.from({ length: 13 }, (_, i) => [30 + i * 55, 196 + 16 * Math.sin(i / 12 * Math.PI * 3) ** 2]);
function lights(beat) {
  c.strokeStyle = '#1d2a1d'; c.lineWidth = 3; c.beginPath(); LIGHTS.forEach(([x, y], i) => (i ? c.lineTo(x, y - 8) : c.moveTo(x, y - 8))); c.stroke();
  LIGHTS.forEach(([x, y], i) => { const on = (Math.floor(beat) + i) % 2 === 0, col = ['#ff5a5a', '#ffd45a', '#6fe08a', '#6fb6ff'][i % 4]; c.beginPath(); ell(c, x, y, 7, 9); fs(c, on ? col : '#3a3a44', 2.5); });
}

// ---------- 글자
function text(s, x, y, size, col = '#fff', al = 'center', font = 'GO', a = 1) {
  c.save(); c.globalAlpha = a; c.font = `${font === 'HAN' ? '' : 'bold '}${size}px ${font === 'HAN' ? '"Black Han Sans"' : '"Gothic A1"'}, sans-serif`;
  c.textAlign = al; c.textBaseline = 'alphabetic'; c.fillStyle = col; c.fillText(s, x, y); const w = c.measureText(s).width; c.restore(); return w;
}
function fitSize(s, size, font, maxw) { c.font = `${font === 'HAN' ? '' : 'bold '}${size}px ${font === 'HAN' ? '"Black Han Sans"' : '"Gothic A1"'}`; const w = c.measureText(s).width; return w > maxw ? size * maxw / w : size; }
function panel(x, y, w, h, r, col) { c.beginPath(); rr(c, x, y, w, h, r); c.fillStyle = col; c.fill(); c.beginPath(); }
function button(label, x, y, w, h, col, cb, size = 44, tc = '#101830') { panel(x, y, w, h, h / 2, col); text(label, x + w / 2, y + h / 2 + size * .36, size, tc); buttons.push({ x, y, w, h, cb }); }
function heart(x, y, r) { c.save(); c.translate(x, y); c.scale(r, r); c.beginPath(); c.moveTo(0, 30); c.bezierCurveTo(-60, -6, -36, -52, 0, -24); c.bezierCurveTo(36, -52, 60, -6, 0, 30); c.closePath(); c.restore(); c.fillStyle = '#ff5a87'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); c.beginPath(); }
function star(x, y, r) { c.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * .28 : r, a0 = i * Math.PI / 4; c.lineTo(x + q * Math.sin(a0), y - q * Math.cos(a0)); } c.closePath(); c.fillStyle = '#fff27a'; c.fill(); c.beginPath(); }
function drawFx(fx, x, y, s) {
  for (const [k, fx_, fy, v] of fx) {
    const X = x + fx_ * s, Y = y + fy * s;
    if (k === 'heart') heart(X, Y, 1.0 * s * v); else if (k === 'star') star(X, Y, 30 * s * v);
    else if (k === 'burst') { c.strokeStyle = `rgba(255,255,200,${v})`; c.lineWidth = 5 * s; c.beginPath(); for (let q = 0; q < 6; q++) { const a0 = q * Math.PI / 3 + .3; c.moveTo(X + 40 * s * Math.cos(a0), Y + 40 * s * Math.sin(a0)); c.lineTo(X + 70 * s * Math.cos(a0), Y + 70 * s * Math.sin(a0)); } c.stroke(); c.beginPath(); }
  }
}

// ---------- 플레이 화면
const GUIDES = [[112, 880, .66, 'rab'], [608, 880, .66, 'ham3']]; // 내 캐릭터 양쪽 대각선 뒤, 잘 보이는 가이드
const BACK = [[130, 560, .40, 'ham', 'santa'], [250, 560, .40, 'rab'], [370, 560, .40, 'ham3'], [490, 560, .40, 'rab2', 'santa'], [610, 560, .40, 'ham2']];
let pops = [];   // 판정 글자
let score = 0, combo = 0, maxCombo = 0, counts = { great: 0, good: 0, miss: 0, none: 0 }, hitIdx = 0;
function resetGame() { score = 0; combo = 0; maxCombo = 0; counts = { great: 0, good: 0, miss: 0, none: 0 }; hitIdx = 0; pops = []; frames = []; }
function doJudging(t) {
  while (hitIdx < song.hits.length && t > song.hits[hitIdx].t + WIN) {
    const h = song.hits[hitIdx++], fr = frames.filter(f => Math.abs(f.t - h.t) <= WIN), s = judge(h.mv, h.k, fr, song.track);
    let kind;
    if (s === null) { kind = 'none'; combo = 0; }
    else if (s >= .7) { kind = 'great'; combo++; score += 100 + Math.min(combo, 20) * 5; }
    else if (s >= .35) { kind = 'good'; combo++; score += 50; }
    else { kind = 'miss'; combo = 0; }
    counts[kind]++; maxCombo = Math.max(maxCombo, combo); pops.push({ kind, t });
  }
  frames = frames.filter(f => f.t > t - 2);
}
function topBand(t, g, p) {
  panel(10, 8, W - 20, 156, 22, 'rgba(13,20,48,.92)');
  const mv = g.mv, col = COL[mv], k = Math.floor(p);
  if (mv === 'end') { text('마무리!', 30, 86, 70, col, 'left', 'HAN'); text('참 잘했어요!', 32, 140, 34, '#fff', 'left'); }
  else {
    const nm = NAME[mv], sz = fitSize(nm, 70, 'HAN', 330), w = text(nm, 30, 86, sz, col, 'left', 'HAN');
    const n = Math.floor(g.hits + 1e-6); text(`×${n}`, 30 + w + 12, 82, 40, '#fff', 'left');
    const dr = direction(mv, Math.floor(p + .3)), sw = text(SUB[mv], 32, 140, 30, '#dfe6ff', 'left'); if (dr) text(dr, 32 + sw + 14, 140, 32, col, 'left');
  }
  const nx = g.next, warn = nx && g.hits - p <= 2;
  panel(500, 18, 206, 136, 18, warn ? hexA(COL[nx], .25 + .3 * (.5 + .5 * Math.cos(Math.PI * 2 * p))) : 'rgba(255,255,255,.07)');
  if (nx) { text(warn ? '곧 바뀌어요!' : '다음 동작', 603, 56, 26, warn ? '#fff' : '#9aa6c8'); const nm = NAME[nx]; text(nm, 603, 120, fitSize(nm, 46, 'HAN', 186), COL[nx], 'center', 'HAN'); }
  else text('끝!', 603, 110, 56, '#ffd45a', 'center', 'HAN');
  // 1~8 카운트 (띠 아래)
  for (let i = 0; i < 8; i++) {
    const x = 150 + i * 60, y = 196, cur = mv !== 'end' && k % 8 === i, pop = cur ? 1 + .25 * Math.exp(-(p - k) * 6) : 1;
    c.beginPath(); c.arc(x, y, 22 * pop, 0, 7); c.fillStyle = cur ? col : 'rgba(13,20,48,.75)'; c.fill(); c.beginPath();
    text(String(i + 1), x, y + 11 * pop, 30 * pop, cur ? '#101830' : '#9aa6c8', 'center', 'HAN');
  }
}
function hexA(h, a) { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function bottomBand(t) {
  panel(0, 1010, W, 270, 0, 'rgba(13,20,48,.94)');
  const L = song.lyrics; let cur = null, nxt = null;
  L.forEach(([a, e, s], i) => { const end = i + 1 < L.length ? Math.min(L[i + 1][0], e + 1.2) : e + 1.2; if (t >= a - .15 && t < end) { cur = s; nxt = i + 1 < L.length ? L[i + 1][2] : null; } });
  if (!cur) { const up = L.find(l => l[0] > t); nxt = up && up[0] - t < 4 ? up[2] : null; }
  if (cur) text(cur, 360, 1078, fitSize(cur, 46, 'GO', 680), '#fff'); else text(t < L[0][0] ? '곧 노래가 시작돼요' : '간주 중에도 계속!', 360, 1076, 36, '#c9d3f0');
  if (nxt) text('다음  ' + nxt, 360, 1124, fitSize('다음  ' + nxt, 26, 'GO', 680), '#8f9bbd');
  // 점수 줄
  text(`점수 ${score}`, 40, 1200, 40, '#ffd45a', 'left', 'HAN'); text(combo > 1 ? `${combo} 콤보!` : '', 680, 1200, 40, '#7fd6ff', 'right', 'HAN');
  const prog = Math.min(1, t / song.dur); panel(40, 1228, 640, 14, 7, 'rgba(255,255,255,.12)'); panel(40, 1228, 640 * prog, 14, 7, '#ffd45a');
}
function drawMe(t) {
  const x = 360, y = 985, s = 1.08;
  shadow(c, x, y, s, .35);
  if (!me) { char(c, 'ham', x, y, s, t, { a: .35, eyes: 'o', mouth: 's', head: 'santa' }); return; }
  const last = pops.length ? pops[pops.length - 1] : null, fresh = last && t - last.t < .6;
  if (fresh && last.kind === 'great') { const gr = c.createRadialGradient(x, y - 200, 0, x, y - 200, 300); gr.addColorStop(0, 'rgba(255,230,120,.45)'); gr.addColorStop(1, 'rgba(255,230,120,0)'); c.fillStyle = gr; c.fillRect(x - 320, y - 520, 640, 560); }
  char(c, 'ham', x, y, s, t, { lh: me.L, rh: me.R, lean: me.lean * .9, tilt: (me.sway - me.lean) * .8, armfront: Math.max(me.L[1], me.R[1]) > -170 ? 1 : 0, eyes: '^', mouth: 'D', head: 'santa' });
}
function drawPops(t) {
  pops = pops.filter(p => t - p.t < .9);
  const p = pops[pops.length - 1]; if (!p) return;
  const u = (t - p.t) / .9, sc = 1 + .4 * Math.exp(-u * 10), lab = { great: '좋아요!', good: '굿!', miss: '아쉬워요', none: '안 보여요' }[p.kind];
  const col = { great: '#ffd45a', good: '#7fd6ff', miss: '#c9b8d8', none: '#ff8f8f' }[p.kind];
  c.save(); c.translate(360, song.yt ? 612 : 330); c.scale(sc, sc); c.lineWidth = 10; c.strokeStyle = 'rgba(13,20,48,.9)'; c.font = '72px "Black Han Sans", sans-serif'; c.textAlign = 'center';
  c.globalAlpha = 1 - smooth((u - .6) / .4); c.strokeText(lab, 0, 0); c.fillStyle = col; c.fillText(lab, 0, 0); c.restore();
}
function drawCamMini() {
  if (!camOn || demo || video.readyState < 2) return;
  const x = 590, y = 232, w = 120, h = 160;
  c.save(); c.beginPath(); rr(c, x, y, w, h, 14); c.clip(); c.translate(x + w, y); c.scale(-1, 1);
  const vw = video.videoWidth, vh = video.videoHeight, s = Math.max(w / vw, h / vh); c.drawImage(video, (w - vw * s) / 2, (h - vh * s) / 2, vw * s, vh * s);
  c.restore(); c.beginPath(); rr(c, x, y, w, h, 14); c.strokeStyle = me ? '#6fe08a' : '#ff8f8f'; c.lineWidth = 4; c.stroke(); c.beginPath();
}
function play(now) {
  const t = mTime();
  if (demo) demoPose(t); else readPose(now);
  if (me) frames.push({ t, L: me.L, R: me.R, sway: me.sway });
  doJudging(t);
  const { g, p, P } = refState(t);
  c.drawImage(bg, 0, 0); lights(bp(t) / 2);
  if (!song.yt) for (const [x, y, s, kd, hd] of BACK) { shadow(c, x, y, s, .3); char(c, kd, x, y, s, t, { ...P, head: hd }); drawFx(P.fx, x, y, s); }
  else { panel(YT_BOX[0] - 6, YT_BOX[1] - 6, YT_BOX[2] + 12, YT_BOX[3] + 12, 16, 'rgba(13,20,48,.9)'); text('선생님 영상', YT_BOX[0] + YT_BOX[2] / 2, YT_BOX[1] + YT_BOX[3] / 2, 30, '#8f9bbd'); }
  for (const [x, y, s, kd] of GUIDES) { shadow(c, x, y, s, .32); char(c, kd, x, y, s, t, { ...P, head: 'santa' }); drawFx(P.fx, x, y, s); }
  drawMe(t); drawPops(t); topBand(t, g, p); drawCamMini(); bottomBand(t);
  const wy = song.yt ? 560 : 420;
  if (!me && !demo) { panel(110, wy, 500, 70, 35, 'rgba(13,20,48,.85)'); text('몸이 안 보여요! 조금 뒤로', 360, wy + 48, 32, '#ff8f8f'); }
  if (ytStuck()) { panel(60, 560, 600, 90, 45, '#ffd45a'); text('화면을 눌러 노래 시작', 360, 620, 40, '#101830', 'center', 'HAN'); tapAny = () => { ytp.playVideo(); playStart = performance.now(); }; }
  if (mEnded() || t >= song.dur - .05) { mPause(); state = 'result'; }
}

// ---------- 다른 화면
function titleScreen() {
  c.drawImage(bg, 0, 0); lights(performance.now() / 500);
  for (const [x, y, s, kd, hd] of BACK) { shadow(c, x, y, s); char(c, kd, x, y, s, performance.now() / 1000, { ...pose('wave', performance.now() / 700), head: hd }); }
  panel(40, 556, 640, 694, 36, 'rgba(13,20,48,.92)');
  text('율동 따라하기', 360, 622, 56, '#ffd45a', 'center', 'HAN');
  MODES.forEach((m, i) => button(m.name, 56 + i * 308, 642, 300, 62, i === modeIdx ? '#ffd45a' : 'rgba(255,255,255,.12)', () => {
    if (loadingSong || i === modeIdx) return; modeIdx = i; KEYS = MODES[i].keys; songIdx = 0; loadSong(); }, fitSize(m.name, 28, 'GO', 270), i === modeIdx ? '#101830' : '#c9d3f0'));
  const st = loadingSong ? '불러오는 중…' : `${song.num}번  ${song.title}`; text(st, 360, 766, fitSize(st, 38, 'GO', 420), '#fff');
  const pick = d => () => { if (loadingSong) return; songIdx = (songIdx + d + KEYS.length) % KEYS.length; loadSong(); };
  button('◀', 56, 722, 84, 64, '#c9d3f0', pick(-1)); button('▶', 580, 722, 84, 64, '#c9d3f0', pick(1));
  const [sr, sn] = SPEEDS[speedIdx], sl = `속도: ${sn} (${sr}배)`; text(sl, 360, 844, fitSize(sl, 34, 'GO', 420), '#7fd6ff');
  const spd = d => () => { speedIdx = Math.max(0, Math.min(SPEEDS.length - 1, speedIdx + d)); localStorage.setItem('danceSpeed', speedIdx); applySpeed(); };
  button('－', 56, 802, 84, 64, '#7fd6ff', spd(-1)); button('＋', 580, 802, 84, 64, '#7fd6ff', spd(1));
  text('폰을 세워 두고 1.5~2m 뒤에 서세요', 360, 894, 28, '#c9d3f0'); text('카메라 영상은 폰 밖으로 보내지 않아요', 360, 932, 24, '#8f9bbd');
  button('카메라로 시작', 120, 960, 480, 96, '#ffd45a', () => begin(false));
  button('체험 모드(카메라 없이)', 120, 1076, 480, 96, '#7fd6ff', () => begin(true));
  if (msg) text(msg, 360, 1214, 26, '#ff8f8f');
}
async function begin(isDemo) {
  demo = isDemo; resetGame(); me = null;
  if (!demo) {
    state = 'loading';
    try { await startCamera(); state = 'calib'; calibOk = 0; }
    catch (e) { console.error(e); state = 'title'; msg = e && e.name === 'NotAllowedError' ? '카메라 권한을 허용해 주세요' : '카메라를 켤 수 없어요 (' + (e && e.name || e) + ')'; }
  } else { state = 'count'; countStart = performance.now(); }
}
function loadingScreen() { c.drawImage(bg, 0, 0); panel(60, 520, 600, 200, 30, 'rgba(13,20,48,.92)'); text(msg || '준비 중…', 360, 635, 34, '#fff'); }
function calibScreen(now) {
  readPose(now); c.fillStyle = '#0d1430'; c.fillRect(0, 0, W, H);
  const x = 60, y = 160, w = 600, h = 800;
  c.save(); c.beginPath(); rr(c, x, y, w, h, 30); c.clip(); c.translate(x + w, y); c.scale(-1, 1);
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480, s = Math.max(w / vw, h / vh), ox = (w - vw * s) / 2, oy = (h - vh * s) / 2;
  if (video.readyState >= 2) c.drawImage(video, ox, oy, vw * s, vh * s);
  if (lastLm) { // 뼈대
    c.strokeStyle = '#6fe08a'; c.lineWidth = 6; c.beginPath();
    for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]]) { c.moveTo(ox + lastLm[a].x * vw * s, oy + lastLm[a].y * vh * s); c.lineTo(ox + lastLm[b].x * vw * s, oy + lastLm[b].y * vh * s); }
    c.stroke(); c.beginPath();
  }
  c.restore();
  const wristsOk = lastLm && (lastLm[15].visibility ?? 1) > .5 && (lastLm[16].visibility ?? 1) > .5;
  const ok = me && wristsOk && me.sh > .1 && me.sh < .5;
  calibOk = ok ? calibOk + 1 : 0;
  text('상반신과 두 손이 보이게 서 주세요', 360, 80, 36, '#fff');
  text(ok ? '좋아요! 그대로 있어요' : (!me ? '몸이 안 보여요' : (!wristsOk ? '두 손이 보이게 해 주세요' : (me.sh >= .5 ? '조금 뒤로 가 주세요' : '조금 앞으로 와 주세요'))), 360, 130, 32, ok ? '#6fe08a' : '#ffd45a');
  panel(60, 990, 600 * Math.min(1, calibOk / 40), 16, 8, '#6fe08a');
  button('바로 시작', 180, 1060, 360, 90, '#7fd6ff', () => { state = 'count'; countStart = performance.now(); });
  if (calibOk > 40) { state = 'count'; countStart = performance.now(); }
}
function countScreen(now) {
  if (!demo) readPose(now);
  const u = (now - countStart) / 1000;
  c.drawImage(bg, 0, 0); lights(u * 2); drawMe(0); topBand(0, song.segs[0], 0); bottomBand(0); drawCamMini();
  const n = 3 - Math.floor(u); text(n > 0 ? String(n) : '시작!', 360, 520, 160, '#ffd45a', 'center', 'HAN');
  if (u >= 3) { state = 'play'; mPlay(); }
}
function resultScreen() {
  c.drawImage(bg, 0, 0); panel(40, 200, 640, 900, 36, 'rgba(13,20,48,.94)');
  const total = song.hits.length, rate = (counts.great + counts.good * .5) / total, stars = rate > .8 ? 3 : rate > .55 ? 2 : rate > .3 ? 1 : 0;
  text('참 잘했어요!', 360, 300, 72, '#ffd45a', 'center', 'HAN');
  for (let i = 0; i < 3; i++) { c.globalAlpha = i < stars ? 1 : .2; star(230 + i * 130, 400, 54); c.globalAlpha = 1; }
  text(`점수 ${score}`, 360, 540, 64, '#fff', 'center', 'HAN');
  text(`좋아요 ${counts.great}   굿 ${counts.good}   아쉬워요 ${counts.miss + counts.none}`, 360, 620, 32, '#c9d3f0');
  text(`최고 콤보 ${maxCombo}`, 360, 680, 32, '#7fd6ff');
  text(`속도: ${SPEEDS[speedIdx][1]} (${SPEEDS[speedIdx][0]}배)`, 360, 730, 26, '#8f9bbd');
  char(c, 'ham', 360, 960, .7, performance.now() / 1000, { ...pose('end', performance.now() / 1000), head: 'santa' });
  button('다시 하기', 120, 1000, 480, 84, '#ffd45a', () => { mPause(); begin(demo); });
}

// ---------- 루프·입력
function loop(now) {
  buttons = []; tapAny = null; c.clearRect(0, 0, W, H);
  ytPlace(song && song.yt && state === 'play');
  if (!song) { c.fillStyle = '#0d1430'; c.fillRect(0, 0, W, H); }
  else if (state === 'title') titleScreen();
  else if (state === 'loading') loadingScreen();
  else if (state === 'calib') calibScreen(now);
  else if (state === 'count') countScreen(now);
  else if (state === 'play') play(now);
  else if (state === 'result') resultScreen();
  requestAnimationFrame(loop);
}
cv.addEventListener('pointerdown', e => {
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  for (const b of buttons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.cb(); return; }
  if (tapAny) tapAny();
});
window.__game = { get state() { return state; }, get score() { return score; }, get counts() { return counts; }, audio, begin, mTime, get song() { return song; }, get ytp() { return ytp; }, get hitIdx() { return hitIdx; } };
await document.fonts.load('40px "Black Han Sans"'); await document.fonts.load('bold 40px "Gothic A1"');
await loadSong(); requestAnimationFrame(loop);
