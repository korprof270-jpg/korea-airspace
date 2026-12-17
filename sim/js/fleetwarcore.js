// 함대전 (미션 모드 "fleetwar") — 규칙만 둔다. 화면·3D 와 무관 (fleetwarui.js · fleetwarmap.js · tools/dev/fleetwar-bot.mjs 가 쓴다)
//  · 태양계 행성 7개(Mercury … Neptune)를 하나씩 점령한다. 열린 행성 = 아직 점령하지 않은 행성 가운데 안쪽 두 곳. 바깥으로 갈수록 적이 세다(위협 1~7)
//  · 행성 하나 = 영토 22~30곳의 전역 지도. 영토는 구면 보로노이로 나눈 뒤 평면(가로 WORLD.W × 세로 WORLD.D)에 펼쳐 놓는다(영토마다 S[i].p = [x, z]). 3~6곳은 진입 불가(극지 빙원 · 분화구 · 방사능 지대 …)다.
//    갈 수 있는 영토 19~24곳이 전장이고 항로로 이어진다(진입 불가 영토는 항로가 없고, 남은 영토는 늘 하나로 이어져 우회할 수 있다). 전장마다 우세도(−100 적 … +100 아군)가 있다
//  · 개전: 아군은 본진과 그 앞 전장 둘만 가진다(소수 함대). 적 본진은 가장 먼 곳에 숨어 있고, 두 편 모두 증원 함대가 시간이 지나며 들어온다(적은 바깥쪽 전장으로). 나머지는 미정 · 안개
//    우세도 ≥ 50 이면 아군 점령, ≤ −50 이면 적 점령, 점령한 쪽의 우세가 0 을 넘어가면 교착. 전장은 항로로 이어져 있다
//  · 양쪽 함대(함대 하나 = 주력함 + 호위함 + 드론 편대)가 저절로 움직이며 싸운다. 같은 전장에 양쪽이 있으면 서로 전력이 깎이고 우세도가 센 쪽으로 기운다
//    전력이 바닥난 함대는 물러나 아군 전장에서 고치고, 격파되면 얼마 뒤 본진에서 다시 나온다
//  · 승리: 제한 시간(행성당 13~15분 — 함대전 화면에 들어와 있는 시간)이 끝났을 때 점령한 전장이 더 많은 쪽. 적 본진을 점령하면 바로 승리, 내 본진을 잃으면 바로 패배
//    이기면 그 행성 점령. 지면 지휘력이 하나 줄고, 0 이 되면 전쟁이 끝난다
//  · 지휘관 전략: 행성에 들어가면 셋 가운데 하나를 고른다(집중 돌파 · 전선 유지 · 기습 우회 · 기동 타격 · 보급 우선). 전역 방침·보정이 달라진다
//  · 달성 목표: 행성마다 셋. 전쟁 전체에서 달성한 수에 따라 추가 포인트(GOAL_TIERS)
//  · 지역 전투: 영토를 눌러 '전투 개시/지휘' 로 들어간다 — 함장 시점. 넓은 전장 지도(rbStart · RB.W × RB.D)에서 턴제로 싸운다: 명령 단계(시간 정지)에 함대마다 이동 · 공격 · 방어 · 수리를 명령하고 '턴 진행' 을 누르면 실행 단계(12초)가 실시간으로 재생된다. 턴 수(RB.MAXT) 안에 끝낸다
//    승리하면 그 영토를 점령하고 적 함대가 물러난다. 승리 목표는 영토마다 하나(본진 점령 · 기함 격파 · 우세 유지)
//  · 전술 카드: 손패 넷 · 에너지. 고른 전장에 쓰는 지원(화력 지원 · 궤도 포격 · 정찰 · 급속 전개 · 교란 · 사수)과 전체 지원(재정비 · 예비대)
//  · 시야: 아군 전장 · 아군 함대가 있는 전장 · 아군 전장과 이어진 전장 · 정찰한 전장만 보인다. 나머지 전장의 적 전력은 알 수 없다
//  · 내 함대: 기함 함대 하나(T.F[0])는 맵에서 골라 이동할 전장과 임무(점령 · 방어 · 정찰 · 지원)를 직접 정한다(orderFleet). 나머지 아군은 자동 지휘
//    적 함대는 위치와 규모만 보인다 — 가는 곳(행선지)은 정찰한 전장에서만 알 수 있다(scanned). 아군의 이동 경로는 늘 보인다
//  · 저장: records.fleetwar (v 15 — 예전 저장은 버린다). 전역은 st.th 에 통째로 담겨 있다(이어 하기). 영토는 S[i].p(평면 자리) · S[i].v(구 위 중심) 로 남긴다
import { records, save } from "./config.js";

export const VER = 16;
export const DIFFS = [["easy", "쉬움"], ["normal", "보통"], ["mid", "중상"], ["hard", "어려움"]];
export const DEFAULT_DIFF = "mid";   // 난이도 선택 없음: 보통과 어려움 사이로 고정
// 타일 지형: spd 이동 · rng 사거리 · dout 주는 피해 · din 받는 피해 · rate 공격 속도 · regen 초당 내구(비율, 음수면 깎인다) · hide 은폐 · mine 기뢰 · block 통행 불가 · dh 고도 보정
export const TT = {
  open: { name: "열린 궤도", txt: "효과 없음" },
  lane: { name: "궤도 항로", txt: "이동 +45%", spd: 1.45 },
  glare: { name: "태양 섬광", txt: "사거리 −25%", rng: 0.75, dh: 0.5 },
  heat: { name: "열기 지대", txt: "초당 내구 −1%", regen: -0.01, dh: -0.4 },
  shade: { name: "그늘", txt: "받는 피해 −20% · 은폐", din: 0.8, hide: 1, dh: -0.5 },
  acid: { name: "산성 구름", txt: "받는 피해 +20%", din: 1.2, dh: -0.35 },
  cloud: { name: "짙은 구름", txt: "은폐 · 사거리 −15%", hide: 1, rng: 0.85, dh: 0.45 },
  relay: { name: "중계 위성", txt: "사거리 +25%", rng: 1.25, dh: 0.9 },
  dust: { name: "먼지 폭풍", txt: "주는 피해 −25% · 은폐", dout: 0.75, hide: 1, dh: 0.4 },
  storm: { name: "가스 폭풍", txt: "주는 피해 −20% · 초당 내구 −0.8%", dout: 0.8, regen: -0.008, dh: 0.75 },
  magnet: { name: "자기권", txt: "공격 속도 −20%", rate: 0.8 },
  debris: { name: "고리 잔해", txt: "받는 피해 −25% · 이동 −30%", din: 0.75, spd: 0.7, dh: 0.4 },
  mine: { name: "기뢰밭", txt: "들어서면 피해" , mine: 1 },
  ice: { name: "얼음 구름", txt: "이동 −35% · 공격 속도 −15%", spd: 0.65, rate: 0.85, dh: 0.6 },
  well: { name: "중력 우물", txt: "이동 −55%", spd: 0.45, dh: -1.5 },
  dock: { name: "수리 정거장", txt: "초당 내구 +1.5%", regen: 0.015 },
  rock: { name: "암석대", txt: "지나갈 수 없다", block: 1, dh: 1.5 },
};
export const TK = Object.keys(TT);
// 행성: r = 성계도 위 반지름
export const PLANETS = [
  { name: "Mercury", km: 4879, r: 0.55 },
  { name: "Venus", km: 12104, r: 0.88 },
  { name: "Earth", km: 12756, r: 0.92 },
  { name: "Mars", km: 6792, r: 0.68 },
  { name: "Jupiter", km: 142984, r: 1.8 },
  { name: "Saturn", km: 120536, r: 1.45 },
  { name: "Neptune", km: 49528, r: 1.12 },
];


// ── 구면 영토 ──
//  행성 하나 = 구 표면 전체. 영토 자리(site)를 구 위에 고르게 뿌리고(릴랙스) 방향마다 가장 가까운 자리로 영토를 정한다 — 가장자리는 잡음으로 일렁인다(불규칙한 구면 보로노이, 육각에 가까운 모양)
//  닿아 있는 영토끼리 항로. 진입 불가 영토(극지 빙원 · 분화구 · 방사능 지대 …)는 항로에서 빠지고, 남은 영토는 늘 하나로 이어진다 (우회 가능)
const PI = Math.PI;
export const N_PLAY = [19, 19, 20, 21, 22, 23, 24];   // 갈 수 있는 영토 수 (진입 불가 포함 전체 22~30)
export const BLOCKED = {
  ice: { name: "극지 빙원", txt: "얼어붙은 극지" }, crater: { name: "거대 분화구", txt: "깊게 파인 지대" }, rad: { name: "방사능 지대", txt: "치명적 방사선" },
  storm: { name: "폭풍 핵", txt: "항행 불가 폭풍" }, lava: { name: "용암 지대", txt: "끓는 지표" },
};
export const BK = Object.keys(BLOCKED);
const BLKP = [["ice", "ice", "crater"], ["lava", "storm", "crater"], ["ice", "ice", "rad", "storm"], ["ice", "ice", "crater", "lava"], ["storm", "storm", "rad", "rad", "storm"], ["ice", "ice", "storm", "rad", "crater"], ["ice", "ice", "storm", "storm", "rad", "crater"]];
// 행성마다 영토 지형 종류의 비중 (이름 · 보정 · 전장 지형의 틀이 여기서 갈린다)
const PK = [
  { rock: 3, shade: 2, glare: 2, heat: 2, lane: 1, open: 3 }, { cloud: 4, acid: 3, lane: 1, open: 3, heat: 1 }, { relay: 3, mine: 2, shade: 1, debris: 3, lane: 2, open: 3 },
  { rock: 3, shade: 1, dust: 4, mine: 2, lane: 2, open: 2 }, { storm: 4, magnet: 3, well: 2, lane: 2, open: 2 }, { debris: 4, rock: 2, mine: 2, well: 2, lane: 2, open: 2 },
  { ice: 3, cloud: 2, storm: 3, well: 1, rock: 2, lane: 1, open: 2 },
];
const h3 = (x, y, z, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(s, 2246822519); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function vn3(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(xi, yi, zi, s), h3(xi + 1, yi, zi, s), ux), L(h3(xi, yi + 1, zi, s), h3(xi + 1, yi + 1, zi, s), ux), uy), L(L(h3(xi, yi, zi + 1, s), h3(xi + 1, yi, zi + 1, s), ux), L(h3(xi, yi + 1, zi + 1, s), h3(xi + 1, yi + 1, zi + 1, s), ux), uy), uz);
}
// 방향(x, y, z)이 속한 영토: 방향을 잡음으로 살짝 비틀고(가장자리가 구불구불) 가장 가까운 자리를 찾는다. out = { id, d1, d2 } (d = 내적, 클수록 가깝다)
const WARP = 0.15;
export function cellAt(D, x, y, z, out) {
  const s = D.ws, f = 2.2, g = 6.5;
  let a = vn3(x * f + 3.1, y * f + 7.7, z * f + 1.3, s) - 0.5 + (vn3(x * g + 1.7, y * g + 4.2, z * g + 8.8, s + 9) - 0.5) * 0.3, b = vn3(x * f + 9.2, y * f + 2.4, z * f + 5.8, s + 1) - 0.5 + (vn3(x * g + 6.1, y * g + 2.9, z * g + 3.3, s + 10) - 0.5) * 0.3, c = vn3(x * f + 6.6, y * f + 4.1, z * f + 8.9, s + 2) - 0.5 + (vn3(x * g + 2.2, y * g + 9.4, z * g + 5.1, s + 11) - 0.5) * 0.3;
  let px = x + a * WARP * 2, py = y + b * WARP * 2, pz = z + c * WARP * 2; const l = 1 / Math.hypot(px, py, pz); px *= l; py *= l; pz *= l;
  const S = D.S, n = D.n; let b1 = -2, b2 = -2, i1 = 0;
  for (let i = 0; i < n; i++) { const d = px * S[i * 3] + py * S[i * 3 + 1] + pz * S[i * 3 + 2]; if (d > b1) { b2 = b1; b1 = d; i1 = i; } else if (d > b2) b2 = d; }
  out.id = i1; out.d1 = b1; out.d2 = b2; return out;
}
// 영토 지도 격자(가로 192 × 세로 96) — 텍스처와 같은 방향 규약 (구 uv: u = 경도, v = 위도)
const GW = 192, GH = 96, GD = new Float32Array(GW * GH * 3), GWT = new Float32Array(GW * GH);
for (let iy = 0; iy < GH; iy++) for (let ix = 0; ix < GW; ix++) { const th = (1 - (iy + 0.5) / GH) * PI, ph = ((ix + 0.5) / GW) * 2 * PI, o = (iy * GW + ix) * 3; GD[o] = -Math.cos(ph) * Math.sin(th); GD[o + 1] = Math.cos(th); GD[o + 2] = Math.sin(ph) * Math.sin(th); GWT[iy * GW + ix] = Math.sin(th); }
const FIBN = 2200, FIB = (() => { const a = new Float32Array(FIBN * 3), g = PI * (3 - Math.sqrt(5)); for (let i = 0; i < FIBN; i++) { const y = 1 - (2 * (i + 0.5)) / FIBN, r = Math.sqrt(1 - y * y), ph = i * g; a[i * 3] = Math.cos(ph) * r; a[i * 3 + 1] = y; a[i * 3 + 2] = Math.sin(ph) * r; } return a; })();
// 영토 자리 N 개: 앞의 pin 개는 극(고정) · 나머지는 가장 먼 후보를 하나씩 놓은 뒤 릴랙스(영토 크기를 고르게)
function genSites(o, N, pin) {
  const S = new Float32Array(N * 3); let n = 0;
  for (; n < pin; n++) { S[n * 3] = 0; S[n * 3 + 1] = n ? -1 : 1; S[n * 3 + 2] = 0; }
  for (; n < N; n++) { let bd = -1, bx = 0, by = 1, bz = 0; for (let c = 0; c < 26; c++) { const y = rnd(o) * 2 - 1, a = rnd(o) * 2 * PI, r = Math.sqrt(1 - y * y), x = Math.cos(a) * r, z = Math.sin(a) * r; let md = 9; for (let j = 0; j < n; j++) { const d = 1 - (x * S[j * 3] + y * S[j * 3 + 1] + z * S[j * 3 + 2]); if (d < md) md = d; } if (md > bd) { bd = md; bx = x; by = y; bz = z; } } S[n * 3] = bx; S[n * 3 + 1] = by; S[n * 3 + 2] = bz; }
  for (let it = 0; it < 5; it++) {
    const acc = new Float32Array(N * 3);
    for (let i = 0; i < FIBN; i++) { const x = FIB[i * 3], y = FIB[i * 3 + 1], z = FIB[i * 3 + 2]; let b = -2, bi = 0; for (let j = 0; j < N; j++) { const d = x * S[j * 3] + y * S[j * 3 + 1] + z * S[j * 3 + 2]; if (d > b) { b = d; bi = j; } } acc[bi * 3] += x; acc[bi * 3 + 1] += y; acc[bi * 3 + 2] += z; }
    for (let j = pin; j < N; j++) { const l = Math.hypot(acc[j * 3], acc[j * 3 + 1], acc[j * 3 + 2]); if (l > 1e-6) { S[j * 3] = acc[j * 3] / l; S[j * 3 + 1] = acc[j * 3 + 1] / l; S[j * 3 + 2] = acc[j * 3 + 2] / l; } }
  }
  return S;
}
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vnorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const r4 = (a) => a.map((x) => Math.round(x * 1e4) / 1e4);
export const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, vdot(a, b))));
// 영토 사이 항로 길이(전역 이동 시간 · 길 찾기에 쓰는 값): 평면 거리의 절반
const edgeLen = (A, B) => Math.hypot(A.p[0] - B.p[0], A.p[1] - B.p[1]) * 0.5;

// ── 난수 (상태의 seed 를 굴린다) ──
function rnd(o) { let t = (o.seed = (o.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const ri = (o, n) => (rnd(o) * n) | 0;
function wpick(o, keys, w) { let s = 0; for (const x of w) s += x; let v = rnd(o) * s; for (let i = 0; i < keys.length; i++) if ((v -= w[i]) < 0) return keys[i]; return keys[keys.length - 1]; }
function shuffle(o, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(o, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ── 난이도 · 수치 ──
//  n 적 함대 전력 배율 · lives 지휘력 · agg 적 공세 · tac 적 전술 간격 배율
//  iq 적 판단의 오차(작을수록 정확) · fnt 양동 빈도 · rep 전략 다시 짜는 간격 배율 · gat 집결 때 이만큼 모이면 출발 · big 공세에 쓰는 함대 비율
const DK = { easy: { n: 1.1, lives: 5, agg: 0.9, tac: 1.5, iq: 0.9, fnt: 0.1, rep: 1.4, gat: 0.4, big: 0.7 }, normal: { n: 2.0, lives: 4, agg: 1, tac: 1, iq: 0.45, fnt: 0.6, rep: 1, gat: 0.65, big: 1 }, mid: { n: 2.7, lives: 4, agg: 1.05, tac: 0.88, iq: 0.27, fnt: 0.8, rep: 0.9, gat: 0.75, big: 1.05 }, hard: { n: 3.4, lives: 3, agg: 1.1, tac: 0.75, iq: 0.12, fnt: 1, rep: 0.8, gat: 0.85, big: 1.1 } };
const FOE_K = [0.84, 0.97, 0.95, 0.98, 1.02, 1.05, 1.02], NSEC = [15, 16, 17, 18, 19, 20, 21], NFOE = [11, 12, 13, 14, 15, 16, 17], NALLY = [11, 12, 13, 14, 15, 16, 17];
// 개전 때 있는 함대(기함 말고) · 나머지는 증원으로: [아군, 적] 첫 도착(초) · 도착 간격(초)
const N0A = 5, N0E = 2, REIN_T0 = [22, 46], REIN_GAP = [21, 38];
export const durOf = (p) => 900 + p * 25;
export const KD = 0.0085, TAU = 46, CAP_T = 34, OWN_AT = 50, FLEE = 0.26, BACK = 0.72, REGEN = 0.007, RESPAWN = 55, SPD = 3.5, THINK = 2.5;
export const E_MAX = 6, E_START = 3, E_RATE = 22, HAND = 4, REFILL = 4, DECK_MAX = 14;
export const RB_CD = [12, 14];   // 지역 전투를 지거나 물러난 뒤 다시 들어가기까지(초) — 패배 · 철수
export const WORLD = { W: 520, D: 330 };   // 전역 지도(평면)의 크기

// 전장 이름: 행성마다 지형 종류 → 이름 (없으면 open)
const SECN = [
  { rock: "크레이터 능선", shade: "영구 그늘", glare: "백열 고원", heat: "용암 균열", lane: "저궤도 항로", open: "수성 저궤도" },
  { cloud: "황산 구름층", acid: "산성 폭풍대", lane: "상층 기류", open: "금성 상층 궤도" },
  { relay: "중계 위성망", mine: "기뢰 띠", shade: "달 그림자", debris: "우주 쓰레기대", lane: "정지 궤도 항로", open: "지구 저궤도" },
  { rock: "메사 암석대", shade: "협곡 그늘", dust: "먼지 폭풍대", mine: "포보스 기뢰밭", lane: "마리너 항로", open: "화성 궤도" },
  { well: "대적점 중심", storm: "폭풍 띠", magnet: "자기권", lane: "제트 기류", open: "목성 상층" },
  { debris: "고리 잔해대", lane: "카시니 틈", rock: "얼음 암괴대", mine: "기뢰 고리", well: "양치기 위성 궤도", open: "고리 바깥 궤도" },
  { ice: "얼음 구름대", cloud: "암모니아 구름", storm: "초음속 폭풍대", well: "대흑점", rock: "얼음 기둥 숲", lane: "극궤도 항로", open: "해왕성 외곽" },
];
// 전장 지형 보정: def 지키는 쪽이 받는 피해 · atk 양쪽 화력 · reg 수리 · txt 한 줄
const SMOD = {
  open: {}, lane: { txt: "이동 빠름" }, dock: { reg: 2, txt: "수리 빠름" }, hq: { reg: 2.2, def: 0.6, txt: "본진 · 수리" },
  rock: { def: 0.78, txt: "방어 유리" }, debris: { def: 0.8, txt: "방어 유리" }, ice: { def: 0.85, atk: 0.9, txt: "방어 유리" }, shade: { def: 0.82, txt: "은폐" },
  cloud: { atk: 0.85, txt: "화력 감소" }, dust: { atk: 0.82, txt: "화력 감소" }, storm: { atk: 0.8, txt: "화력 감소" }, acid: { def: 1.15, txt: "피해 증가" }, heat: { def: 1.12, txt: "피해 증가" },
  glare: { atk: 0.9, txt: "화력 감소" }, magnet: { atk: 0.88, txt: "화력 감소" }, mine: { def: 0.85, txt: "방어 유리" }, well: { atk: 1.12, txt: "화력 증가" }, relay: { atk: 1.15, txt: "화력 증가" },
};
// FPV 출격 승리 조건: name · txt(한 줄) · w 전장 지형별 가중(없으면 1)
export const OBJ = {
  hunt: { name: "함선 격파", txt: "적 호위함을 격파" },
  capital: { name: "주력함 격침", txt: "적 주력함을 격침", w: { open: 2, lane: 1.5, hq: 2 } },
  ace: { name: "적장 격파", txt: "적 지휘관 기체를 격파", w: { storm: 1.6, cloud: 1.6, dust: 1.6, hq: 1.5 } },
  convoy: { name: "수송선 저격", txt: "빠져나가기 전에 수송선을 격침", w: { lane: 2.5, open: 1.5 } },
  escort: { name: "수송선 호위", txt: "아군 수송선을 지킨다", w: { lane: 2, dock: 2 } },
  base: { name: "숨겨진 기지", txt: "후보 가운데 진짜 기지를 파괴", w: { rock: 2.5, debris: 2.2, ice: 2.2, shade: 2.5, well: 1.6 } },
  hold: { name: "생존", txt: "제한 시간 동안 버틴다", w: { mine: 2, heat: 1.6, acid: 1.6 } },
  point: { name: "지점 점령", txt: "표시된 지점을 차지", w: { relay: 2, well: 1.6, magnet: 1.6, glare: 1.6 } },
  relay: { name: "통신탑 파괴", txt: "통신탑을 모두 파괴", w: { relay: 2.5, rock: 1.4, hq: 2, magnet: 1.6 } },
  block: { name: "증원 차단", txt: "적 증원을 막는다", w: { lane: 2, hq: 1.5, open: 1.3 } },
};
export const OKEYS = Object.keys(OBJ);
export const sectorMod = (S) => SMOD[S.k] || SMOD.open;
// 지휘관 전략
export const STRATS = {
  spear: { name: "집중 돌파", txt: "한 축으로 몰아친다 · 공세 우세 +30%", tip: "추천: 적 본진 방향의 한 축으로 전진" },
  wall: { name: "전선 유지", txt: "지키며 버틴다 · 아군 전장 피해 −25% · 수리 +50%", tip: "추천: 아군 전장을 지키며 기회를 본다" },
  flank: { name: "기습 우회", txt: "적 후방 전장에 함대 둘이 먼저 자리 잡는다", tip: "추천: 후방 선발대와 본대로 양쪽에서" },
  raid: { name: "기동 타격", txt: "아군 함대 이동 +25% · 지역 전투 화력 +10%", tip: "추천: 빈틈을 빠르게 찌른다" },
  supply: { name: "보급 우선", txt: "에너지 +40% · 증원 빠름", tip: "추천: 카드를 아끼지 말고 쓴다" },
};
// 달성 목표: n(행성 순번) → 필요한 수
export const GOALS = {
  sec: { name: (n) => `전장 ${n}곳 점령`, n: (p, ns) => Math.min(ns - 1, Math.ceil(ns * 0.5)) },
  region: { name: (n) => `지역 전투 승리 ${n}회`, n: (p) => 2 + (p > 3 ? 1 : 0) },
  ace: { name: (n) => `적 기함 격침 ${n}회`, n: () => 1 },
  pts: { name: (n) => `지역 거점 ${n}곳 점령`, n: (p) => 5 + p },
  hq: { name: () => "3분 넘게 남기고 적 본진 점령", n: () => 1 },
  kill: { name: (n) => `적 함대 ${n}개 격파`, n: (p) => 5 + p },
  keep: { name: () => "전장을 하나도 내주지 않기", n: () => 1 },
};
export const GOAL_PTS = 150, GOAL_TIERS = [[4, 400], [8, 800], [12, 1500], [16, 2500], [20, 4000]];   // 목표 하나마다 · 전쟁 전체 달성 수 단계(수, 포인트)
// 전술 카드: 전장에 끌어다 놓는다. buff 1 = 그 전장의 아군에게 · 0 = 그 전장의 적에게. dur 초 동안 그 전장의 싸움에 얹힌다 (mods). 같은 효과는 시간만 다시 채운다
export const CARDS = {
  fire: { name: "화력 집중", cost: 1, rar: 0, sec: 1, buff: 1, dur: 45, ic: "✦", txt: "아군 화력 +35%" },
  guard: { name: "방어 태세", cost: 1, rar: 0, sec: 1, buff: 1, dur: 60, ic: "⬢", txt: "아군 피해 −40%" },
  repair: { name: "야전 수리", cost: 1, rar: 0, sec: 1, buff: 1, dur: 45, ic: "✚", txt: "아군 전력 회복" },
  rush: { name: "급속 전개", cost: 1, rar: 0, sec: 1, buff: 1, dur: 40, ic: "➤", txt: "아군 이동 2배 · 증원 호출" },
  scan: { name: "정찰", cost: 1, rar: 0, sec: 1, buff: 0, dur: 90, ic: "◉", txt: "시야 확보 · 적 피해 +15%" },
  smoke: { name: "연막", cost: 1, rar: 0, sec: 1, buff: 0, dur: 45, ic: "☁", txt: "적 점령 속도 절반" },
  jam: { name: "교란", cost: 2, rar: 1, sec: 1, buff: 0, dur: 60, ic: "≋", txt: "적 화력 −30%" },
  snare: { name: "항로 봉쇄", cost: 2, rar: 1, sec: 1, buff: 0, dur: 60, ic: "⊘", txt: "적 이동 절반 · 수리 불가" },
  strike: { name: "궤도 포격", cost: 2, rar: 1, sec: 1, buff: 0, dur: 30, ic: "☄", txt: "적 전력 −8% · 지속 피해" },
  surge: { name: "총공세", cost: 3, rar: 2, sec: 1, buff: 1, dur: 40, ic: "▲", txt: "아군 화력 +25% · 우세 변화 +50%" },
};
export const FOE_TAC = { strike: "포격", push: "공세", reserve: "증원" };   // 적 전술 이름
export const CKEYS = Object.keys(CARDS);
const START_DECK = ["fire", "fire", "guard", "repair", "scan", "smoke", "jam", "strike"];

// ── 저장 ──
export function load() { const s = records.fleetwar; return s && s.v === VER ? s : null; }
export function store(s) { records.fleetwar = s; save(); }
export function clear() { delete records.fleetwar; save(); }

export function newState(diff = DEFAULT_DIFF, seed = (Math.random() * 2 ** 31) | 0) {
  const st = { v: VER, diff: DK[diff] ? diff : DEFAULT_DIFF, seed, lives: 0, done: [0, 0, 0, 0, 0, 0, 0], tries: [0, 0, 0, 0, 0, 0, 0], at: -1, th: null, deck: START_DECK.slice(),
    goals: 0, tier: 0, stats: { won: 0, lost: 0, swon: 0 }, over: "", paid: 0, part: 0 };
  st.lives = DK[st.diff].lives;
  return st;
}
export const maxLives = (st) => DK[st.diff].lives;
export const conquered = (st) => st.done.reduce((a, b) => a + b, 0);
// 열린 행성: 점령하지 않은 행성 가운데 안쪽 두 곳
export function isOpen(st, i) { if (st.done[i] || st.over) return false; let n = 0; for (let j = 0; j < i; j++) if (!st.done[j]) n++; return n < 2; }

// ── 평면 배치 ──
//  구 위의 영토 중심 V[i](단위 벡터)를 평면(W × D 상자)에 펼친다: 진입 불가 영토 하나의 맞은편을 극으로 한 등거리 투영을 처음 모양으로 놓고, 영토 사이의 구면 거리를 되도록 지키도록 다듬는다(가까운 쌍일수록 무겁게).
//  그 영토가 평면 가장자리 둘레로 펼쳐지므로 항로는 거의 겹치지 않는다. 후보 극마다 해 보고 항로가 가장 덜 겹치는 배치를 쓴다. 가로가 긴 상자에 맞춰 돌리고 늘린다
const segX = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
function crossings(P, edges) {
  let n = 0;
  for (let a = 0; a < edges.length; a++) for (let b = a + 1; b < edges.length; b++) { const [i, j] = edges[a], [k, l] = edges[b]; if (i === k || i === l || j === k || j === l) continue; if (segX(P[i], P[j], P[k], P[l])) n++; }
  return n;
}
function crossNode(P, edges, mine) { let n = 0; for (const e of mine) for (const f of edges) { if (e === f || e[0] === f[0] || e[0] === f[1] || e[1] === f[0] || e[1] === f[1]) continue; if (segX(P[e[0]], P[e[1]], P[f[0]], P[f[1]])) n++; } return n; }
function layout2d(V, edges, poles, o) {
  const N = V.length, DD = [];
  for (let i = 0; i < N; i++) { DD.push([]); for (let j = 0; j < N; j++) DD[i].push(Math.max(0.05, angle(V[i], V[j]))); }
  let best = null;
  for (const c0 of poles) {
    const c = vnorm(c0), a0 = Math.abs(c[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const e1 = vnorm([a0[1] * c[2] - a0[2] * c[1], a0[2] * c[0] - a0[0] * c[2], a0[0] * c[1] - a0[1] * c[0]]), e2 = [c[1] * e1[2] - c[2] * e1[1], c[2] * e1[0] - c[0] * e1[2], c[0] * e1[1] - c[1] * e1[0]];
    let P = V.map((v) => { const th = angle(v, c), x = vdot(v, e1), y = vdot(v, e2), l = Math.hypot(x, y) || 1; return [(x / l) * th, (y / l) * th]; });
    // 다듬기: 구면 거리에 가깝게 조금씩 옮기되, 항로가 겹치게 되는 이동은 받아들이지 않는다
    const inc = V.map((_, i) => edges.filter((e) => e[0] === i || e[1] === i));
    const crossAt = (i) => crossNode(P, edges, inc[i]);
    for (let it = 0; it < 90; it++) for (let i = 0; i < N; i++) {
      let sx = 0, sy = 0, sw = 0;
      for (let j = 0; j < N; j++) { if (j === i) continue; const d = DD[i][j], w = 1 / (d * d * d), dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], l = Math.hypot(dx, dy) || 1e-3; sx += w * (P[j][0] + (d * dx) / l); sy += w * (P[j][1] + (d * dy) / l); sw += w; }
      const old = P[i], c0 = crossAt(i); P[i] = [old[0] + (sx / sw - old[0]) * 0.4, old[1] + (sy / sw - old[1]) * 0.4];
      if (crossAt(i) > c0) P[i] = old;
    }
    const cr = crossings(P, edges); let st = 0; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]) - DD[i][j]; st += (d * d) / (DD[i][j] * DD[i][j]); }
    const sc = cr * 1000 + st; if (!best || sc < best.sc) best = { sc, P, cr };
  }
  let P = best.P, mx = 0, mz = 0; for (const q of P) { mx += q[0]; mz += q[1]; } mx /= N; mz /= N;
  // 내 본진(0) → 적 본진(1) 이 오른쪽을 향하게 돌린다
  const th = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]), ct = Math.cos(-th), st2 = Math.sin(-th);
  P = P.map((q) => { const x = q[0] - mx, z = q[1] - mz; return [x * ct - z * st2, x * st2 + z * ct]; });
  const bx = WORLD.W / 2 - 46, bz = WORLD.D / 2 - 40; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
  const ex = Math.max(1e-3, x1 - x0), ez = Math.max(1e-3, z1 - z0), su = Math.min((2 * bx) / ex, (2 * bz) / ez), sx = Math.min(su * 1.5, (2 * bx) / ex), sz = Math.min(su * 1.5, (2 * bz) / ez);
  P = P.map((q) => [(q[0] - (x0 + x1) / 2) * sx, (q[1] - (z0 + z1) / 2) * sz]);
  // 너무 가까운 쌍은 벌린다 (항로가 겹치게 되는 이동은 받아들이지 않는다)
  const inc = P.map((_, i) => edges.filter((e) => e[0] === i || e[1] === i));
  for (let it = 0; it < 24; it++) for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const dx = P[j][0] - P[i][0], dz = P[j][1] - P[i][1], d = Math.hypot(dx, dz) || 1e-3, need = 42; if (d >= need) continue;
    const k = ((need - d) / d) * 0.5, oi = P[i], oj = P[j], c0 = crossNode(P, edges, inc[i]) + crossNode(P, edges, inc[j]);
    P[i] = [oi[0] - dx * k, oi[1] - dz * k]; P[j] = [oj[0] + dx * k, oj[1] + dz * k];
    if (crossNode(P, edges, inc[i]) + crossNode(P, edges, inc[j]) > c0) { P[i] = oi; P[j] = oj; }
  }
  let md = 1e9; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) md = Math.min(md, Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]));
  return { P, cr: crossings(P, edges), md };
}

// ── 전역 만들기 ──
// 영토 배치: 구 위에 자리를 놓고 → 격자에서 영토 면적 · 닿는 이웃 · 중심을 구한 뒤 → 진입 불가 영토를 고른다(남은 영토가 이어져야 한다) → 내 본진 · 적 본진(걸어서 가장 먼 곳)
function genSectors(o, p, ws) {
  const nP = N_PLAY[p], kinds = BLKP[p], m = kinds.length, N = nP + m, pin = kinds.filter((k) => k === "ice").length >= 2 ? 2 : 0, hmin = nP >= 22 ? 4 : 3;
  const ordK = kinds.slice().sort((a, b) => (b === "ice") - (a === "ice"));   // 극 자리(앞 둘)에 빙원
  for (let at = 0; at < 80; at++) {
    const D = { ws, n: N, S: genSites(o, N, pin) }, id = new Uint8Array(GW * GH), out = {}, cnt = new Int32Array(N * N), area = new Float64Array(N), cen = new Float64Array(N * 3);
    for (let i = 0; i < GW * GH; i++) { cellAt(D, GD[i * 3], GD[i * 3 + 1], GD[i * 3 + 2], out); id[i] = out.id; area[out.id] += GWT[i]; cen[out.id * 3] += GD[i * 3] * GWT[i]; cen[out.id * 3 + 1] += GD[i * 3 + 1] * GWT[i]; cen[out.id * 3 + 2] += GD[i * 3 + 2] * GWT[i]; }
    if (area.some((a) => a < 4)) continue;   // 사라진 영토가 있으면 다시
    for (let iy = 0; iy < GH; iy++) for (let ix = 0; ix < GW; ix++) { const a = id[iy * GW + ix], b = id[iy * GW + ((ix + 1) % GW)], c = iy + 1 < GH ? id[(iy + 1) * GW + ix] : a; if (a !== b) { cnt[a * N + b]++; cnt[b * N + a]++; } if (a !== c) { cnt[a * N + c]++; cnt[c * N + a]++; } }
    const adj = Array.from({ length: N }, (_, i) => { const L = []; for (let j = 0; j < N; j++) if (j !== i && cnt[i * N + j] >= 5) L.push(j); return L; });
    // 진입 불가 영토: 앞 둘(극) 빙원 · 나머지는 서로 닿지 않게(되도록) 흩어 놓고 남은 영토가 이어지는지 본다
    let bl = null;
    for (let tr = 0; tr < 60 && !bl; tr++) {
      const B = new Set(); for (let k = 0; k < pin; k++) B.add(k);
      const free = []; for (let i = pin; i < N; i++) free.push(i); shuffle(o, free);
      let need = m - pin; for (const i of free) { if (!need) break; if (tr < 40 && adj[i].some((j) => B.has(j))) continue; B.add(i); need--; }
      if (B.size !== m) continue;
      const play = []; for (let i = 0; i < N; i++) if (!B.has(i)) play.push(i);
      const seen = new Set([play[0]]), q = [play[0]]; for (let h = 0; h < q.length; h++) for (const j of adj[q[h]]) if (!B.has(j) && !seen.has(j)) { seen.add(j); q.push(j); }
      if (seen.size === play.length) bl = B;
    }
    if (!bl) continue;
    const play = []; for (let i = 0; i < N; i++) if (!bl.has(i)) play.push(i);
    const cv = (i) => vnorm([cen[i * 3], cen[i * 3 + 1], cen[i * 3 + 2]]);
    // 내 본진: 적도 가까운 곳(경도는 무작위)
    const lon = rnd(o) * 2 * PI, lat = (rnd(o) < 0.5 ? -1 : 1) * (0.1 + rnd(o) * 0.25), tg = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
    let home = play[0], hd = -9; for (const i of play) { const d = vdot(cv(i), tg); if (d > hd) { hd = d; home = i; } }
    const dist = new Int16Array(N).fill(-1), q = [home]; dist[home] = 0; for (let h = 0; h < q.length; h++) for (const j of adj[q[h]]) if (!bl.has(j) && dist[j] < 0) { dist[j] = dist[q[h]] + 1; q.push(j); }
    const far = play.filter((i) => i !== home).map((i) => ({ i, d: dist[i], a: angle(cv(i), cv(home)) })).sort((a, b) => b.d - a.d || b.a - a.a);
    const mxd = far[0].d, top = far.filter((x) => x.d >= mxd), hq = top[ri(o, top.length)].i;
    if (dist[hq] < (at < 40 ? hmin : 3)) continue;
    // 번호: 0 = 내 본진 · 1 = 적 본진 · 나머지
    const ord = [home, hq, ...play.filter((i) => i !== home && i !== hq)], idx = new Map(ord.map((g, k) => [g, k]));
    // 평면 배치: 갈 수 있는 영토 · 진입 불가 영토 모두 (진입 불가 영토의 맞은편을 극으로 후보를 겨룬다)
    const allG = [...ord, ...[...bl].sort((a, b) => a - b)], gi = new Map(allG.map((g, k) => [g, k])), edges = []; for (const g of ord) for (const j of adj[g]) if (!bl.has(j) && g < j) edges.push([gi.get(g), gi.get(j)]);
    const poles = [...bl].map((g) => cv(g).map((x) => -x)); poles.push([0, 1, 0], [0, -1, 0]);
    const LY = layout2d(allG.map((g) => cv(g)), edges, poles, o); let PL = LY.P;
    if (LY.cr > 0 || LY.md < 28) continue;
    const pp = (k) => [Math.round(PL[k][0] * 10) / 10, Math.round(PL[k][1] * 10) / 10];
    const S = ord.map((g, i) => ({ i, v: r4(cv(g)), p: pp(i), hq: i < 2 ? i + 1 : 0, c: i === 0 ? 100 : i === 1 ? -100 : 0, own: i === 0 ? 1 : i === 1 ? -1 : 0,
      nb: adj[g].filter((j) => !bl.has(j)).map((j) => idx.get(j)).sort((a, b) => a - b), fx: {}, k: "open", name: "", kn: 0, eg: 0, ar: Math.round(area[g]) }));
    const bk = [...bl].sort((a, b) => a - b).map((g, j) => ({ i: nP + j, v: r4(cv(g)), p: pp(ord.length + j), k: j < pin ? "ice" : "", name: "", nb: [] }));
    const rest = ordK.filter((k, j) => j >= pin); shuffle(o, rest); bk.forEach((b, j) => { if (!b.k) b.k = rest[j - pin]; b.name = BLOCKED[b.k].name; });
    // 지형 종류 · 이름: 종류마다 쓸수록 비중이 줄어 겹치지 않게. 이름이 겹치면 방위를 붙인다
    const used = {}, kn = {}, W = PK[p];
    for (const s of S) {
      if (s.hq) { s.k = "hq"; s.name = s.hq === 1 ? "아군 본진" : "적 본진"; }
      else { const ks = Object.keys(W), k = wpick(o, ks, ks.map((x) => W[x] / (1 + 1.6 * (kn[x] || 0)))); kn[k] = (kn[k] || 0) + 1; s.k = k; s.name = SECN[p][k] || SECN[p].open; (used[s.name] = used[s.name] || []).push(s); }
    }
    for (const L of Object.values(used)) if (L.length > 1) {
      const mx = L.reduce((a, s) => a + s.p[0], 0) / L.length, mz = L.reduce((a, s) => a + s.p[1], 0) / L.length, dx = L.map((s) => s.p[0] - mx), dz = L.map((s) => s.p[1] - mz);
      const wide = Math.max(...dx.map(Math.abs)) >= Math.max(...dz.map(Math.abs)), tag = {};
      L.forEach((s, j) => { const t = wide ? (dx[j] < 0 ? "서" : "동") : dz[j] < 0 ? "남" : "북"; tag[t] = (tag[t] || 0) + 1; s.name += " " + t + (tag[t] > 1 ? tag[t] : ""); });
    }
    return { S, BL: bk, cr: LY.cr };
  }
  throw new Error("fleetwar: sector layout failed " + p);
}
// 전장 a 에서 b 까지 항로 걸음 수 (못 가면 99). pass(s) 가 false 인 전장은 지나지 않는다
export function hops(T, a, b, pass) { if (a === b) return 0; const D = new Int8Array(T.S.length).fill(-1), q = [a]; D[a] = 0; for (let h = 0; h < q.length; h++) for (const j of T.S[q[h]].nb) if (D[j] < 0 && (!pass || j === b || pass(T.S[j]))) { D[j] = D[q[h]] + 1; if (j === b) return D[j]; q.push(j); } return 99; }
function mkFleet(T, side, at, pw, flag) { const f = { id: T.F.length, side, at, to: -1, pg: 0, str: 1, pw, flag: flag ? 1 : 0, st: "idle", tk: rnd(T) * THINK, dead: 0, fast: 1, eng: -1 }; T.F.push(f); return f; }
// 전략 후보 셋과 달성 목표 셋 (행성 · 시도마다 다르다)
function offer(o, p, ns) {
  const strats = shuffle(o, Object.keys(STRATS)).slice(0, 3), pool = shuffle(o, ["region", "ace", "pts", "hq", "kill", "keep"]).slice(0, 2);
  return { strats, goals: ["sec", ...pool].map((k) => ({ k, n: GOALS[k].n(p, ns), v: 0, ok: 0 })) };
}
// 행성 p 의 전역을 새로 만든다 (전략을 고르기 전 — T.strat === "")
function genTheater(st, p) {
  const K = DK[st.diff], o = { seed: (st.seed ^ Math.imul(p + 1, 0x9e3779b1) ^ Math.imul(st.tries[p] + 1, 0x85ebca6b)) | 0 }, ws = o.seed, G = genSectors(o, p, ws);
  const T = { p, seed: o.seed, sid: o.seed, t: 0, dur: durOf(p), S: G.S, BL: G.BL, cr: G.cr, F: [], ev: [], strat: "", over: null, energy: E_START, eT: 0, hand: [], pile: [], refill: [], used: 0,
    rbCd: 0, rb: null, rbN: 0, foeTac: 50 * K.tac + rnd(o) * 20, lostSec: 0, kills: 0, swon: 0, aces: 0, pts: 0, diff: st.diff, ai: [{ t: 0 }, { t: 1.2 }] };
  T.seed = o.seed;
  Object.assign(T, offer(T, p, T.S.length));
  // 개전: 아군은 본진과 그 앞 전장 하나만 가진다 (소수 함대). 적은 본진(어디인지 모른다)과 그 앞 전장 하나. 나머지는 미정 · 안개
  const D0 = T.S.map((s) => hops(T, s.i, 0)), D1 = T.S.map((s) => hops(T, s.i, 1));
  const fwd = T.S[0].nb.slice().sort((a, b) => D1[a] - D1[b] || a - b)[0], out = T.S[1].nb.slice().sort((a, b) => D0[a] - D0[b] || a - b)[0];
  T.S[fwd].c = 70; T.S[fwd].own = 1; T.S[out].c = -70; T.S[out].own = -1;
  T.fc = { style: wpick(o, Object.keys(FSTY), Object.keys(FSTY).map((k) => (FSTY[k].dw[st.diff] ?? (FSTY[k].dw.normal + FSTY[k].dw.hard) / 2))), plan: "", next: 14 + rnd(o) * 16, upd: 0, pAt: 0, tfs: [], nid: 0, hist: [], emg: -99, last3: 0, hint: 0 };
  T.br = { t: -99, n: 0, q: [], k: {}, log: [], cur: null, u: 0, ghost: [], hq: 0, seen: {} };
  T.lg = []; T.lgn = 0; T.ord = null;
  mkFleet(T, 0, 0, 2, 1); mkFleet(T, 1, 1, 2 * K.n * FOE_K[p], 1);
  for (let i = 0; i < N0A; i++) mkFleet(T, 0, i < 2 ? 0 : fwd, 1);
  for (let i = 0; i < N0E; i++) mkFleet(T, 1, i < 2 ? 1 : out, K.n * FOE_K[p]);
  // 증원: 늦게 들어오는 함대의 도착 시각. 적은 윤곽 바깥쪽 끝의 전장으로 들어온다
  const mx = Math.max(...D0); T.ent = T.S.filter((s) => D0[s.i] >= mx - 1 && s.i !== 0).map((s) => s.i);
  T.rq = [[], []]; { let ta = REIN_T0[0], te = REIN_T0[1]; for (let i = N0A; i < NALLY[p]; i++) { T.rq[0].push(Math.round(ta)); ta += REIN_GAP[0] * (0.8 + rnd(o) * 0.4); } for (let i = N0E; i < NFOE[p]; i++) { T.rq[1].push(Math.round(te)); te += REIN_GAP[1] * (0.8 + rnd(o) * 0.4) / K.agg; } }
  for (const s of T.S) s.kn = 0; reveal(T, true);
  T.hand = shuffle(T, st.deck.map((_, i) => i)); T.pile = T.hand.splice(HAND); T.deck = st.deck.slice();
  return T;
}
// 행성으로 들어간다 / 성계도로 나온다
export function enter(st, p) { if (!isOpen(st, p)) return "아직 갈 수 없습니다"; st.at = p; if (!st.th || st.th.p !== p || st.th.over) st.th = genTheater(st, p); st.th.ev = []; return ""; }
export function leave(st) { st.at = -1; }
// 전략을 고른다 (전역이 흐르기 시작한다)
export function choose(st, k) {
  const T = st.th; if (!T || T.strat || !T.strats.includes(k)) return false;
  T.strat = k;
  if (k === "flank") {
    // 적 후방(적 본진에서 두 걸음 떨어진, 아직 임자 없는 전장) 가운데 내 본진에서 가장 먼 곳에 함대 둘이 먼저 가 있다 (본진 자리는 드러나지 않는다)
    const c = T.S.filter((s) => !s.hq && s.own === 0 && hops(T, s.i, 1) === 2).sort((a, b) => hops(T, b.i, 0) - hops(T, a.i, 0) || a.i - b.i)[0];
    if (c) { c.c = 60; c.own = 1; c.kn = 1; c.fx.scan = 60; const L = T.F.filter((f) => f.side === 0 && !f.flag).slice(-2); for (const f of L) f.at = c.i; for (const f of T.F) if (f.side === 1 && f.at === c.i && !f.flag) f.at = 1; reveal(T, true); }
  } else if (k === "supply") T.energy = E_MAX;
  const [a, b] = count(T);
  briefQ(T, "start", "개전", `전장 ${T.S.length}곳 · 아군 ${a} · 미확인 ${T.S.length - a}`, STRATS[k].tip, 3, 1e9);
  return true;
}
const SK = (T, k) => T.strat === k;

// ── 전역 진행 ──
const ev = (T, e) => { if (T.ev.length < 60) T.ev.push(e); };
// 전투 로그: 한 줄씩 짧게 { n, t, a(글), k(g 좋음 · b 나쁨 · n 소식) }. 같은 키는 cool 초 안에 다시 쓰지 않는다. 화면은 최근 몇 줄만 흘린다
function lg(T, a, k = "n", key = "", cool = 12) {
  if (!T.lg) return; const key2 = key || a; T.lk = T.lk || {}; if (T.t - (T.lk[key2] === undefined ? -1e9 : T.lk[key2]) < cool) return; T.lk[key2] = T.t;
  T.lg.push({ n: ++T.lgn, t: Math.round(T.t * 10) / 10, a, k }); if (T.lg.length > 14) T.lg.shift();
}
// 이름: 아직 본 적 없는 전장은 이름을 모른다
export const nameOf = (T, s) => (T.S[s].kn ? T.S[s].name : "미확인 전장");
// 본 적 있는 전장 표시 (지금 보이는 전장은 알게 된다). init 이면 소리 없이
function reveal(T, init) { for (const S of T.S) if (!S.kn && visible(T, S.i)) { S.kn = 1; if (!init) lg(T, S.hq === 2 ? "적 본진 확인" : `${S.name} 확인`, "n", "k" + S.i, 1e9); } }
// 함대 증원: side 편의 새 함대가 들어온다 (적은 윤곽 바깥쪽 끝의 전장으로 · 아군은 본진으로)
function spawn(T, side) {
  const K = DK[T.diff]; let at = 0;
  if (side) { const L = T.ent.filter((j) => T.S[j].own !== 1); const pool = L.length ? L : [1]; at = pool[ri(T, pool.length)]; }
  const f = mkFleet(T, side, at, side ? K.n * FOE_K[T.p] : 1);
  ev(T, { t: "warp", f: f.id });
  if (!side) lg(T, "아군 증원 합류", "g", "ra", 5);
  else if (visible(T, at)) lg(T, `적 증원 · ${nameOf(T, at)}`, "b", "re" + at, 8);
  else lg(T, "외곽에서 적 증원 감지", "n", "rx", 20);
}
export const power = (f) => (f.dead ? 0 : f.pw * f.str);
// 전장 s 의 [아군, 적] 전력(와 있는 함대만)
export function forces(T, s) { let a = 0, b = 0; for (const f of T.F) if (!f.dead && f.at === s && f.to < 0) { if (f.side) b += power(f); else a += power(f); } return [a, b]; }
// 보이는가: 아군 전장 · 아군 함대가 있는 전장 · 아군 전장과 이어진 전장 · 정찰한 전장
export function visible(T, s) { const S = T.S[s]; if (S.own === 1 || S.fx.scan > T.t) return true; for (const f of T.F) if (!f.dead && f.side === 0 && f.at === s && f.to < 0) return true; for (const j of S.nb) if (T.S[j].own === 1) return true; return false; }
// 전장 s 에 걸린 효과가 싸움에 주는 보정 (상한 있음). a* = 아군 · b* = 적
export function mods(T, s) {
  const F = T.S[s].fx, t = T.t, o = (k) => F[k] > t;
  return { aAtk: Math.min(1.6, (o("fire") ? 1.35 : 1) * (o("surge") ? 1.25 : 1)), aDef: o("guard") ? 0.6 : 1, aReg: o("repair") ? 1 : 0, aFast: o("rush") ? 2 : 1,
    bAtk: o("jam") ? 0.7 : 1, bDef: o("scan") ? 1.15 : 1, bSlow: o("snare") ? 0.5 : 1, burn: o("strike") ? 1 : 0, bCap: o("smoke") ? 0.5 : 1, ctl: o("surge") ? 1.5 : 1 };
}
// 전장 s 에 지금 걸린 효과: [{ k, left, dur }]
export function effects(T, s) { const out = [], F = T.S[s].fx; for (const k in F) if (CARDS[k] && F[k] > T.t) out.push({ k, left: F[k] - T.t, dur: CARDS[k].dur }); return out; }
// 카드 k 를 전장 s 에 놓을 수 있는가: 되면 "", 안 되면 까닭
export function cardOk(T, k, s) {
  const C = CARDS[k], S = T.S[s]; if (!C || !S) return "전장에 끌어다 놓으세요";
  if (C.buff) { if (S.own !== 1 && !T.F.some((f) => f.side === 0 && !f.dead && (f.at === s || f.to === s))) return "아군이 없는 전장입니다"; }
  else if (k !== "scan" && !visible(T, s)) return "보이지 않는 전장입니다";
  return "";
}
export const count = (T) => { let a = 0, b = 0; for (const s of T.S) { if (s.own === 1) a++; else if (s.own === -1) b++; } return [a, b]; };
// 들어갈 수 있는가(전투 개시 · 지휘): 아군 함대가 와 있거나 아군 전장과 이어진 전장 (조용한 아군 전장은 빼고). 되면 "", 안 되면 까닭
export function canEnter(T, s) {
  const S = T.S[s], [a, b] = forces(T, s);
  if (T.over || !T.strat) return "지금은 나갈 수 없습니다";
  if (T.rbCd > T.t) return "재정비 중입니다";
  if (S.own === 1 && S.c >= 100 && b <= 0) return "조용한 전장입니다";
  if (!(a > 0 || S.own === 1 || S.nb.some((j) => T.S[j].own === 1))) return "너무 깊은 전장입니다";
  return "";
}
function setOwn(T, S, own) {
  if (S.own === own) return;
  const was = S.own; S.own = own; reveal(T);
  if (was === 1) T.lostSec++;
  if (own === 1) lg(T, `${nameOf(T, S.i)} 점령`, "g", "o" + S.i);
  else if (was === 1) lg(T, `${nameOf(T, S.i)} ${own === -1 ? "상실" : "우세 상실"}`, "b", "o" + S.i);
  else if (own === -1 && S.kn && visible(T, S.i)) lg(T, `적이 ${nameOf(T, S.i)} 점령`, "b", "o" + S.i);
  ev(T, { t: "own", s: S.i, own, was });
  if (T.fc && (was === -1 || own === -1)) T.fc.next = Math.min(T.fc.next, Math.max(T.t + 4 + rnd(T) * 5, T.fc.pAt + 38));
  briefOwn(T, S, own, was);
  if (S.hq === 2 && own === 1) T.over = { win: true, why: "hq" };
  else if (S.hq === 1 && own === -1) T.over = { win: false, why: "hq" };
}
export function addControl(T, s, d) { const S = T.S[s]; if (S.hq && d * (S.hq === 1 ? -1 : 1) > 0) d *= 0.55; S.c = clamp(S.c + d, -100, 100); if (S.c >= OWN_AT) setOwn(T, S, 1); else if (S.c <= -OWN_AT) setOwn(T, S, -1); else if ((S.own === 1 && S.c < 0) || (S.own === -1 && S.c > 0)) setOwn(T, S, 0); }
function killFleet(T, f) { if (!f.side && f.flag) T.ord = null; f.dead = 1; f.str = 0; f.to = -1; f.st = "idle"; f.respT = T.t + RESPAWN * (f.side === 0 && SK(T, "supply") ? 0.6 : 1) * (f.flag ? 1.5 : 1); if (f.side) T.kills++; ev(T, { t: "die", f: f.id, at: f.at, side: f.side }); if (!f.side) lg(T, `아군 함대 격침 · ${nameOf(T, f.at)}`, "b"); else if (visible(T, f.at)) lg(T, `적 함대 격파 · ${nameOf(T, f.at)}`, "g"); }
function hitFleet(T, f, d) { if (f.dead) return; f.str -= d; if (f.str <= 0.03) killFleet(T, f); }
function go(T, f, to, fast = 1) {
  if (to === f.at) return; const from = f.at; f.to = to; f.pg = 0; f.fast = fast;
  if (f.side && visible(T, from)) {   // 보이는 적 함대의 움직임: 정찰한 곳에서만 행선지를 알 수 있다 (아니면 움직임만)
    const sc = scanned(T, f), n = T.F.filter((o) => o.side === 1 && !o.dead && o.to === to).length;
    lg(T, sc ? `적 함대${n > 1 ? " " + n + "개" : ""} → ${nameOf(T, to)}` : "적 함대 이동 감지", "n", sc ? "m" + to : "mf" + from, 24);
  }
}
// 적 함대 f 의 행선지를 아는가: 가는 중이고 출발지나 도착지를 정찰해 두었을 때만
export const scanned = (T, f) => f.to >= 0 && (T.S[f.at].fx.scan > T.t || T.S[f.to].fx.scan > T.t);
// ── 내 함대(기함 함대): 맵에서 정한 임무 ──
//  점령 = 가서 그 전장을 차지할 때까지(차지하면 방어로) · 방어 = 가서 머문다 · 정찰 = 가서 시야를 확보한 뒤 본진으로 돌아온다 · 지원 = 빠르게 가서 머문다
export const ORD = { take: { name: "점령", txt: "가서 차지한다" }, hold: { name: "방어", txt: "가서 머문다" }, scout: { name: "정찰", txt: "시야를 얻고 돌아온다" }, aid: { name: "지원", txt: "빠르게 합류한다" } };
export const ORDK = Object.keys(ORD);
export const myFleet = (T) => T.F[0];
// 지금 정해진 경로: 전장 번호들 (가는 중이면 도착지부터). 없으면 []
export function ordPath(T) { const f = T.F[0], O = T.ord; if (!O || !f || f.dead) return []; const a = f.to >= 0 ? f.to : f.at, r = a === O.goal ? [] : route(T, a, O.goal); return f.to >= 0 ? [f.to, ...r] : r; }
// 명령: goal 전장 · mode 임무 (mode 를 안 주면 적/중립 전장은 점령 · 아군 전장은 방어). 되면 "", 안 되면 까닭
export function orderFleet(T, goal, mode = "") {
  const f = T.F[0], S = T.S[goal];
  if (!S || T.over || !T.strat) return "지금은 명령할 수 없습니다";
  if (!f || f.dead) return "함대가 없습니다";
  if (f.st === "fix" && f.str < FLEE) return "함대가 물러나 정비 중입니다";
  const from = f.to >= 0 ? f.to : f.at; if (from !== goal && !route(T, from, goal).length) return "갈 수 없는 전장입니다";
  const m = ORD[mode] ? mode : S.own === 1 ? "hold" : "take";
  T.ord = { goal, mode: m, t0: Math.round(T.t), arr: -1 };
  lg(T, `내 함대 → ${nameOf(T, goal)} · ${ORD[m].name}`, "g", "ord", 0);
  return "";
}
export function cancelOrder(T) { if (T.ord) { T.ord = null; lg(T, "내 함대 명령 해제 — 본진으로", "n", "ord", 0); } }
function ordStep(T, f) {
  const O = T.ord, S = T.S[f.at];
  if (f.at !== O.goal) { const r = route(T, f.at, O.goal); if (!r.length) { T.ord = null; return; } go(T, f, r[0], O.mode === "aid" ? 1.4 : T.S[r[0]].k === "lane" || S.k === "lane" ? 1.3 : 1); return; }
  if (O.arr < 0) O.arr = Math.round(T.t);
  if (O.mode === "scout") { S.fx.scan = Math.max(S.fx.scan || 0, T.t + 30); reveal(T); if (T.t - O.arr > 14) { T.ord = null; lg(T, "정찰 끝 — 본진으로", "n", "ord", 0); } }
  else if (O.mode === "take" && S.own === 1 && S.c >= OWN_AT) { O.mode = "hold"; lg(T, `${S.name} 점령 — 방어 중`, "g", "ord", 0); }
}
// 편 side 의 함대 판단: 지키기 · 치기 · 앞으로 나가기 · 물러나 고치기
function think(T, f) {
  if (f.rb) return;   // 지역 전투에 나가 있는 함대
  const side = f.side, me = side ? -1 : 1, S = T.S[f.at], [a, b] = forces(T, f.at), mine = side ? b : a, foe = side ? a : b, hqI = side ? 1 : 0, foeHq = side ? 0 : 1;
  const agg = side ? DK[T.diff].agg * (0.9 + T.p * 0.03) : SK(T, "wall") ? 0.75 : 1;
  // 물러나기: 전력이 바닥나면 가까운 아군 전장으로
  if (f.st === "fix") { if (f.str >= BACK) f.st = "idle"; else if (S.own === me && foe <= 0) return; }
  if (f.str < FLEE && !(f.flag && f.at === hqI)) {
    f.st = "fix"; if (!side && f.flag && T.ord) { T.ord = null; lg(T, "내 함대 후퇴 — 명령 해제", "b", "ord", 0); }
    if (S.own === me && foe <= 0) return;
    let best = -1, bs = 1e9; for (const j of S.nb) { const N = T.S[j], fo = forces(T, j)[side ? 0 : 1]; const sc = (N.own === me ? 0 : 5) + fo * 3 + hops(T, j, hqI); if (sc < bs) { bs = sc; best = j; } }
    if (best >= 0) go(T, f, best);
    return;
  }
  if (!side && f.flag && T.ord) { ordStep(T, f); return; }   // 내 함대: 정해 준 임무가 먼저 (싸우는 중에도 임무를 따른다)
  if (foe > 0 && !(f.st === "fix")) { if (!(mine < foe * 0.45 && S.own !== me)) return; }   // 싸우는 중 (크게 밀리는 남의 전장이면 빠진다)
  if (f.flag) { if (f.at !== hqI) go(T, f, T.S[f.at].nb.slice().sort((x, y) => hops(T, x, hqI) - hops(T, y, hqI))[0]); return; }   // 기함은 본진을 지킨다
  if (side && f.tf >= 0) {   // 적 지휘관의 명령: 다음 걸음으로 간다 (닿았으면 머문다). 앞이 너무 두꺼우면 한 번 머뭇거린다
    if (f.nx >= 0) { const nf = forces(T, f.nx)[0]; if (DK[T.diff].iq < 0.6 && nf > (mine + 0.3) * 2.4 && rnd(T) < 0.6) return; go(T, f, f.nx, T.S[f.nx].k === "lane" || S.k === "lane" ? 1.3 : 1); }
    return;
  }
  // 머무는 값: 전선의 아군 전장을 혼자 지키고 있으면 높다
  const front = (N) => N.nb.some((j) => T.S[j].own !== me), alone = (j) => !T.F.some((o) => o !== f && !o.dead && o.side === side && (o.to < 0 ? o.at === j : o.to === j));
  let bestV = S.own === me ? (front(S) ? (alone(f.at) ? 1.05 : 0.45) : 0.05) : S.c * me < OWN_AT ? 1.3 : 0.3, best = -1;
  if (S.hq && S.own === me && alone(f.at)) bestV = 1.6;
  const spearPath = !side && SK(T, "spear") ? T.spear || (T.spear = spearRoute(T)) : null;
  for (const j of S.nb) {
    const N = T.S[j], fr = forces(T, j), nf = fr[side ? 0 : 1], nm = fr[side ? 1 : 0], going = T.F.filter((o) => o !== f && !o.dead && o.side === side && o.to === j).length, seen = side ? true : visible(T, j);
    let v;
    if (N.own === me) v = nf > 0 || T.F.some((o) => !o.dead && o.side !== side && o.to === j) ? 1.5 + (N.hq ? 2 : 0) - nm * 0.25 - going * 0.3 : front(N) && !front(S) ? 0.5 - (nm + going) * 0.12 : hops(T, j, foeHq) < hops(T, f.at, foeHq) && !front(S) ? 0.25 : -1;
    else { v = (1.0 + (N.hq ? 0.5 : 0) - (seen ? nf : 0.9) * 0.55 + Math.min(2, nm + going) * 0.28 + (N.own === 0 ? 0.15 : 0)) * agg; if (spearPath && spearPath.includes(j)) v *= 1.45; if (nf > (nm + going * 0.8 + f.str * f.pw) * 1.5) v -= 0.6; }
    v += rnd(T) * 0.16;
    if (v > bestV) { bestV = v; best = j; }
  }
  if (best >= 0) go(T, f, best, T.S[best].k === "lane" || S.k === "lane" ? 1.3 : 1);
}
// ── 적 지휘관 ──
//  · 판마다(시드) 성향이 하나 정해지고, 그 성향에 상황 판단(전력 차 · 거리 · 본진 위협 · 남은 시간)을 얹어 몇십 초마다 전략을 다시 짠다: 집중 공세 · 견제 · 우회 · 방어 · 집결
//  · 전략 하나 = 부대(TF) 몇 개: 함대들이 집결지에 모였다가(gather) 목표로 간다(go). 양동: 한 함대가 엉뚱한 곳으로 향하다 방향을 바꾼다
//  · 난이도가 판단 오차(iq) · 양동 빈도 · 다시 짜는 간격 · 집결 정도를 정한다. 함대 이동은 think() 가 f.nx(다음 걸음)를 따른다
export const FSTY = {
  rush: { name: "공세 집중", tip: "한 축으로 몰아치는 편", dw: { easy: 0.8, normal: 1.2, hard: 1.2 }, w: { assault: 4, raid: 1, flank: 1, defend: 0.5, mass: 1.5 } },
  spread: { name: "분산 견제", tip: "여러 전장을 동시에 흔드는 편", dw: { easy: 1.5, normal: 1, hard: 0.9 }, w: { assault: 1, raid: 4, flank: 1.5, defend: 1, mass: 0.5 } },
  ambush: { name: "우회 기습", tip: "빈틈을 돌아 후방을 노리는 편", dw: { easy: 0.5, normal: 1, hard: 1.3 }, w: { assault: 1, raid: 1.5, flank: 4, defend: 0.8, mass: 1 } },
  turtle: { name: "방어 우선", tip: "지키다가 역습하는 편", dw: { easy: 1.8, normal: 0.8, hard: 0.4 }, w: { assault: 1, raid: 1, flank: 0.7, defend: 4, mass: 2 } },
  mass: { name: "증원 집중", tip: "한꺼번에 모아 치는 편", dw: { easy: 0.6, normal: 1, hard: 1.2 }, w: { assault: 1.5, raid: 0.5, flank: 1, defend: 1, mass: 4 } },
};
export const aiOf = (diff) => { const { iq, fnt, rep, gat, big } = DK[diff] || DK.normal; return { iq, fnt, rep, gat, big }; };   // 적 지휘관의 난이도 값(시험용)
export const FPLAN = { assault: "집중 공세", raid: "견제", flank: "우회", defend: "방어", mass: "집결" };
// 항로를 따라 a → b 까지 걸어갈 전장 번호들(a 는 뺀다). av[j] = 전장 j 를 지나는 데 더 드는 값(피하고 싶은 곳)
export function route(T, a, b, av) {
  const n = T.S.length, D = new Float32Array(n).fill(1e9), P = new Int8Array(n).fill(-1), done = new Uint8Array(n); D[a] = 0;
  for (;;) {
    let u = -1, m = 1e9; for (let i = 0; i < n; i++) if (!done[i] && D[i] < m) { m = D[i]; u = i; }
    if (u < 0 || u === b) break; done[u] = 1;
    for (const j of T.S[u].nb) { const w = D[u] + edgeLen(T.S[u], T.S[j]) / 40 + (av ? av[j] : 0); if (w < D[j]) { D[j] = w; P[j] = u; } }
  }
  const out = []; if (D[b] >= 1e9) return out; for (let c = b; c !== a; c = P[c]) out.unshift(c); return out;
}
// 적이 보는 아군 전력(전장마다 · 가는 중이면 도착지로 센다). 판단 오차 iq 를 얹는다
function perceived(T, K) { const per = T.S.map(() => 0); for (const f of T.F) if (!f.dead && !f.side) per[f.to >= 0 ? f.to : f.at] += power(f); return per.map((v) => v * (1 + (rnd(T) - 0.5) * 2 * K.iq)); }
// 적 본진이 받는 위협(아군 전력 + 이어진 전장의 전력 + 본진이 이미 흔들리는지)
const foeHqThreat = (T, per) => per[1] + T.S[1].nb.reduce((a, j) => a + per[j] * 0.7, 0) + (T.S[1].own !== -1 ? 3 : 0);
// 공세 목표: 아군 전장 · 교착 전장 가운데 약하고 가깝고 값진 곳
function foeGoal(T, per, from, K, style) {
  let best = -1, bs = -1e9;
  for (const S of T.S) {
    if (S.own === -1) continue;
    const d = Math.min(...from.map((a) => hops(T, a, S.i)));
    const v = (S.hq === 1 ? (style === "rush" ? 2.4 : style === "ambush" ? 2.1 : 1.3) : 0.8) + (S.own === 1 ? 0.7 : 0.3) - per[S.i] * 0.55 - d * 0.14 - Math.max(0, S.c) * 0.004 + rnd(T) * 0.4 * (0.4 + K.iq);
    if (v > bs) { bs = v; best = S.i; }
  }
  return best;
}
function foePlan(T) {
  const C = T.fc, K = DK[T.diff], left = T.dur - T.t, st = FSTY[C.style], [ca, cb] = count(T);
  const free = T.F.filter((f) => f.side === 1 && !f.dead && !f.flag && f.st !== "fix" && f.str >= 0.4).sort((a, b) => power(b) - power(a));
  for (const f of T.F) if (f.side === 1) { f.tf = -1; f.nx = -1; }
  C.tfs.length = 0; C.pAt = T.t;
  if (free.length < 1) { C.plan = "defend"; C.next = T.t + 20; return; }
  const per = perceived(T, K), myTot = per.reduce((a, b) => a + b, 0), enTot = free.reduce((a, f) => a + power(f), 0), ratio = enTot / Math.max(0.3, myTot), thr = foeHqThreat(T, per);
  const w = Object.assign({}, st.w);
  if (ratio < 0.75) { w.defend *= 2; w.mass *= 1.6; w.assault *= 0.5; w.raid *= 0.8; } else if (ratio > 1.35) { w.assault *= 1.5; w.raid *= 1.2; w.flank *= 1.2; w.defend *= 0.6; }
  if (thr > 2.2) w.defend *= 4;
  if (left < 200) { if (cb <= ca) { w.assault *= 2.2; w.flank *= 1.6; w.defend *= 0.4; } else { w.defend *= 2.2; w.assault *= 0.5; } }
  if (free.length < 3) { w.assault *= 0.4; w.mass *= 0.5; }
  const lp = C.hist[C.hist.length - 1]; if (lp) w[lp] *= 0.45;
  const keys = Object.keys(w), plan = wpick(T, keys, keys.map((k) => w[k]));
  const at0 = (L) => { const c = {}; let b = L[0].at, bn = 0; for (const f of L) { c[f.at] = (c[f.at] || 0) + 1; if (c[f.at] > bn) { bn = c[f.at]; b = f.at; } } return b; };
  const mk = (k, goal, L, o) => { const tf = Object.assign({ id: C.nid++, k, goal, stage: -1, ph: "go", t0: T.t, tmax: 50, fl: L.map((f) => f.id), av: null, fe: null, then: -1 }, o); C.tfs.push(tf); for (const f of L) { f.tf = tf.id; f.nx = -1; } return tf; };
  const holdSec = () => { let b = 1, bs = -1; for (const S of T.S) if (S.own === -1) { const v = S.nb.reduce((a, j) => a + per[j], 0) + (S.hq ? 0.8 : 0); if (v > bs) { bs = v; b = S.i; } } return b; };
  const rest = (L) => { if (L.length) mk("hold", plan === "defend" ? 1 : holdSec(), L, {}); };
  if (plan === "assault" || plan === "flank") {
    const nA = clamp(Math.round(free.length * (0.6 + rnd(T) * 0.2) * K.big), Math.min(2, free.length), free.length), main = free.slice(0, nA), c0 = at0(main);
    let goal, av = null;
    if (plan === "flank") {
      av = per.map((v, j) => v * 1.3 + (T.S[j].own === 1 ? 0.6 : 0));
      let bs = -1e9; goal = -1; for (const S of T.S) { if (S.own === -1) continue; const v = 1.4 - per[S.i] * 0.5 + (S.hq === 1 ? (C.style === "ambush" ? 1.2 : 0.5) : 0) - hops(T, S.i, 0) * 0.18 + rnd(T) * 0.45 * (0.4 + K.iq); if (v > bs) { bs = v; goal = S.i; } }
    } else goal = foeGoal(T, per, main.map((f) => f.at), K, C.style);
    if (goal < 0) goal = 0;
    const path = route(T, c0, goal, av), stage = path.length >= 2 ? path[path.length - 2] : c0, gather = main.length >= 3 && path.length >= 2;
    let L = main, decoy = null;
    // 양동: 한 함대(큰 공세면 둘)가 다른 곳으로 향하다 방향을 바꾼다
    if (main.length >= 4 && rnd(T) < K.fnt * 0.4 * (C.style === "ambush" ? 1.6 : 1)) {
      let A = -1, bs = -1e9; for (const S of T.S) { if (S.own === -1 || S.i === goal) continue; const v = (S.hq === 1 ? 1.4 : 0.6) + (S.own === 1 ? 0.4 : 0) - hops(T, c0, S.i) * 0.1 + rnd(T) * 0.5; if (v > bs) { bs = v; A = S.i; } }
      if (A >= 0) { decoy = main.slice(-(main.length >= 6 ? 2 : 1)); L = main.filter((f) => !decoy.includes(f)); mk("assault", A, decoy, { fe: { until: T.t + 34 + rnd(T) * 20 }, then: goal, tmax: 0 }); }
    }
    mk(plan === "flank" ? "flank" : "assault", goal, L, { stage, ph: gather ? "gather" : "go", tmax: 45 + 8 * path.length + (decoy ? 18 : 0), av });
    rest(free.slice(nA));
  } else if (plan === "raid") {
    const m = clamp(Math.round(free.length / 2), 2, C.style === "spread" ? 5 : 3), pool = free.slice(), tg = [];
    const cand = T.S.filter((S) => S.own !== -1).map((S) => ({ i: S.i, v: 1 - per[S.i] * 0.8 + rnd(T) * 0.55 + (S.hq === 1 ? (C.style === "spread" ? -0.6 : 0.2) : 0) - Math.min(...pool.map((f) => hops(T, f.at, S.i))) * 0.12 })).sort((a, b) => b.v - a.v);
    for (const c of cand) { if (tg.length >= m) break; tg.push(c.i); }
    tg.forEach((g, k) => { pool.sort((a, b) => hops(T, a.at, g) - hops(T, b.at, g)); const L = pool.splice(0, k === 0 && pool.length > tg.length + 1 ? 2 : 1); if (L.length) mk("raid", g, L, {}); });
    rest(pool);
  } else if (plan === "defend") {
    const g = thr > 2.2 ? 1 : holdSec(), n = Math.max(2, Math.ceil(free.length * 0.7));
    mk("hold", g, free.slice(0, n), {}); rest(free.slice(n));
  } else {
    // 집결: 앞쪽 적 전장에 모두 모였다가, 다 모이면 공세 목표를 정해 출발한다
    let stage = 1, bs = -1e9; for (const S of T.S) if (S.own === -1) { const v = -hops(T, S.i, 0) * 0.5 - per[S.i] * 0.8 + (S.hq ? -1.5 : 0) + rnd(T) * 0.4; if (v > bs) { bs = v; stage = S.i; } }
    mk("mass", -1, free, { stage, ph: "gather", tmax: 70 + rnd(T) * 20 });
  }
  C.plan = plan; C.hist.push(plan); if (C.hist.length > 6) C.hist.shift();
  C.next = T.t + (85 + rnd(T) * 70) * K.rep * (plan === "mass" ? 1.35 : plan === "raid" ? 0.8 : 1);
  foeTFs(T);
}
// 부대 유지: 집결 → 출발 · 양동 방향 전환 · 목표 점령 · 길 찾기 (2초마다)
function foeTFs(T) {
  const C = T.fc, K = DK[T.diff], ids = new Set();
  for (let q = C.tfs.length - 1; q >= 0; q--) {
    const tf = C.tfs[q];
    tf.fl = tf.fl.filter((i) => { const f = T.F[i]; return !f.dead && f.side === 1 && f.tf === tf.id; });
    const L = tf.fl.map((i) => T.F[i]);
    if (!L.length) { C.tfs.splice(q, 1); C.next = Math.min(C.next, Math.max(T.t + 5, C.pAt + 22)); continue; }
    ids.add(tf.id);
    if (tf.ph === "gather") {
      const here = L.filter((f) => f.at === tf.stage && f.to < 0).length;
      if (here >= Math.ceil(L.length * K.gat) || T.t > tf.t0 + tf.tmax) {
        tf.ph = "go";
        if (tf.k === "mass") { tf.k = "assault"; tf.goal = foeGoal(T, perceived(T, K), L.map((f) => f.at), K, C.style); if (tf.goal < 0) tf.goal = 0; C.next = Math.max(C.next, T.t + 40); }
      }
    }
    if (tf.fe && (T.t >= tf.fe.until || (T.t > tf.t0 + 18 && L.every((f) => f.to < 0 && hops(T, f.at, tf.goal) <= 1)))) {
      tf.fe = null; tf.goal = tf.then; tf.ph = "go"; tf.av = null;
      if (L.some((f) => visible(T, f.at) && !T.S[f.at].hq)) briefQ(T, "fe" + tf.id, "동향", "적 함대 방향 전환", "양동이었을 수 있다 — 본대 움직임 확인", 2, 1e9);
    }
    const g = tf.goal;
    if (g >= 0 && (tf.k === "assault" || tf.k === "flank") && tf.ph === "go" && T.S[g].own === -1 && L.every((f) => f.at === g)) { tf.k = "hold"; C.next = Math.min(C.next, Math.max(T.t + 8, C.pAt + 22)); }
    if (g >= 0 && tf.k === "raid" && T.S[g].own === -1 && L.every((f) => f.at === g && f.to < 0)) {
      let b = -1, bs = 1e9; for (const j of T.S[g].nb) { const S = T.S[j]; if (S.own === -1) continue; const v = forces(T, j)[0] + hops(T, j, 0) * 0.1 + rnd(T) * 0.4; if (v < bs) { bs = v; b = j; } }
      if (b >= 0) tf.goal = b; else tf.k = "hold";
    }
    const dest = tf.ph === "gather" ? tf.stage : tf.goal;
    for (const f of L) f.nx = f.to >= 0 || dest < 0 || dest === f.at ? -1 : (route(T, f.at, dest, tf.av)[0] ?? -1);
  }
  for (const f of T.F) if (f.side === 1 && f.tf >= 0 && !ids.has(f.tf)) { f.tf = -1; f.nx = -1; }
  // 본진이 위험하면 곧바로 다시 짠다 · 마지막 3분은 총력
  if (C.plan !== "defend" && T.t - C.emg > 50 && foeHqThreat(T, perceived(T, K)) > 3.6) { C.emg = T.t; C.next = Math.min(C.next, Math.max(T.t + 1, C.pAt + 15)); }
  if (T.dur - T.t < 200 && !C.last3) { C.last3 = 1; C.next = Math.min(C.next, T.t + 4); }
}
function foeCmd(T) { const C = T.fc; if (!C) return; if (T.t >= C.upd) { C.upd = T.t + 2; foeTFs(T); } if (T.t >= C.next) foePlan(T); }

// ── 브리핑 ──
//  전황을 짧은 글 카드로 알린다: T.br.cur = { n, tag, a, b, t } (화면은 n 이 바뀌면 카드를 보여 준다 · 소리·캐릭터 없음). 지금 보이는 정보로만 쓴다 — 모르는 것은 '미확인' · 추정
//  같은 글은 다시 쓰지 않고(key 마다 쉬는 시간 · 최근 글 대조), 카드 사이에 간격을 둔다(중요할수록 짧게). 우선순위 3 경보 · 2 위협/상실/동향 · 1 점령/시간 · 0 정세
const COMP = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
const compass = (dx, dz) => COMP[(Math.round(Math.atan2(dx, -dz) / (PI / 4)) + 8) % 8];
// 평면 위 좌표에서 본 방위 (동 = +x · 북 = −z)
const dirP = (a, b) => compass(b[0] - a[0], b[1] - a[1]);
const dirOf = (A, B) => dirP(A.p, B.p);
function briefQ(T, key, tag, a, b, pri, cool = 60, ttl = pri >= 2 ? 30 : 20, need = -1) {
  const B = T.br; if (!B || T.t - (B.k[key] === undefined ? -1e9 : B.k[key]) < cool) return;
  B.k[key] = T.t; if (B.q.some((x) => x.a === a)) return;
  B.q.push({ tag, a, b: b || "", pri, t: T.t, ttl, need });
}
function briefFlush(T) {
  const B = T.br; B.q = B.q.filter((x) => T.t - x.t <= x.ttl && (x.need < 0 || visible(T, x.need))); if (!B.q.length) return;   // 기다리는 사이 안 보이게 된 곳의 소식은 버린다
  B.q.sort((x, y) => y.pri - x.pri || x.t - y.t); const q = B.q[0];
  if (T.t - B.t < (q.pri >= 3 ? 7 : q.pri >= 2 ? 16 : q.pri >= 1 ? 26 : 38)) return;
  if (q.pri < 3 && B.log.filter((x) => T.t - x.t < 120).length >= 5) return;   // 2분에 다섯 장까지 (경보는 예외)
  B.q.shift();
  if (B.log.some((x) => x.a === q.a && T.t - x.t < 150)) return;
  B.cur = { n: ++B.n, tag: q.tag, a: q.a, b: q.b, t: T.t }; B.t = T.t; B.log.push({ a: q.a, b: q.b, tag: q.tag, t: T.t }); if (B.log.length > 10) B.log.shift();
}
// 시작 개요 (전략을 고르기 전에도 보인다): [줄…] — 적 본진은 방향 단서만
export function briefOverview(T) {
  const [a, b] = count(T), cnt = {}; for (const S of T.S) if (!S.hq && S.k !== "open") cnt[S.k] = (cnt[S.k] || 0) + 1;
  const kinds = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x]).slice(0, 2).map((k) => `${TT[k].name}${SMOD[k] && SMOD[k].txt ? `(${SMOD[k].txt})` : ""}`);
  return [`전장 ${T.S.length}곳 · 아군 ${a} · 미확인 ${T.S.length - a}`, `적 본진 위치 미확인 — 외곽에서 진입`, kinds.length ? `지형: ${kinds.join(" · ")}` : "지형: 열린 궤도 위주"];
}
function briefOwn(T, S, own, was) {
  if (T.over || !T.br) return;
  const seen = visible(T, S.i);
  if (own === 1) briefQ(T, "own" + S.i + "a", "점령", `${S.name} — 아군 점령`, S.hq ? "" : was === -1 ? "적 전장 탈취. 반격에 대비" : "다음 목표를 고를 차례", 1, 25);
  else if (was === 1) briefQ(T, "own" + S.i + "l", "상실", `${S.name} — ${own === -1 ? "적 점령" : "우세 상실"}`, own === -1 ? "인접 전장 경계 · 되찾으려면 함대를 보낸다" : "교착 상태 — 카드 지원이면 되찾는다", S.hq ? 3 : 2, 25);
  else if (own === -1 && seen) briefQ(T, "own" + S.i + "e", "동향", `${S.name} — 적 점령`, "", 1, 40);
}
function briefStep(T) {
  const B = T.br; if (!B) return;
  if (T.t < B.u) return briefFlush(T);
  B.u = T.t + 1;
  const left = T.dur - T.t, [ca, cb] = count(T), st = ca > cb ? "앞섬" : ca < cb ? "뒤짐" : "동률", vis = (s) => visible(T, s), nm = (s) => T.S[s].name;
  const en = T.F.filter((f) => f.side === 1 && !f.dead && (vis(f.at) || (f.to >= 0 && vis(f.to))));
  // 본진 경보: 본진이나 이어진 전장에 보이는 적
  { let tot = 0, where = -1, wp = 0; for (const f of en) { const s = f.to >= 0 && scanned(T, f) ? f.to : f.at; if (s === 0 || T.S[0].nb.includes(s)) { tot += power(f) * (s === 0 ? 1.4 : 1); if (power(f) > wp) { wp = power(f); where = s; } } }
    if (tot >= 1.1 && where >= 0) briefQ(T, "hq", "경보", `본진 위협 — ${nm(where)}에 적 접근`, "추천: 방어 카드 · 본진 쪽에 함대 집결", 3, 55); }
  // 위협받는 아군 전장
  for (const S of T.S) if (S.own === 1 && !S.hq) { let e = 0, m = 0; for (const f of T.F) if (!f.dead && (f.side && f.to >= 0 && !scanned(T, f) ? f.at : f.to >= 0 ? f.to : f.at) === S.i) { if (f.side) e += power(f); else m += power(f); } if (e > 0 && e > m * 0.8) briefQ(T, "th" + S.i, "경계", `${S.name} — 적 ${e > 2.5 ? "대부대" : "함대"} 접근`, m > 0 ? "추천: 방어 태세 · 화력 집중" : "아군 함대 없음 — 카드 지원이 급하다", 2, 60); }
  // 적 이동 감지 (보이는 함대만 · 위치와 규모만 — 행선지는 정찰한 전장에서만)
  { const g = {}; for (const f of en) if (f.to >= 0) { const k = scanned(T, f) ? "s" + f.to : "f" + f.at, o = (g[k] = g[k] || { n: 0, p: 0, d: f.to, sc: scanned(T, f) }); o.n++; o.p += power(f); }
    for (const k in g) { const o = g[k]; if (o.n >= 2 || o.p >= 2.4) briefQ(T, "mv" + k, "동향", o.sc ? `적 ${o.n}개 함대 → ${nm(o.d)}` : `적 ${o.n}개 함대 이동 감지 · 규모 ${o.p.toFixed(1)}`, o.sc ? (T.S[o.d].own === 1 ? "추천: 지원 카드 · 함대 대비" : "추천: 빈 틈의 전장을 압박") : "행선지 미확인 — 정찰 카드 추천", 2, 70, 30, o.sc && vis(o.d) ? o.d : -1); }
    B.ghost = []; }
  // 적 본진 확인
  if (!B.hq && vis(1)) { B.hq = 1; briefQ(T, "hqs", "정세", `적 본진 확인 — ${dirOf(T.S[0], T.S[1])}쪽`, "본진을 점령하면 즉시 승리", 1, 1e9); }
  // 남은 시간
  for (const b of [600, 300, 180, 60]) if (left <= b && left > b - 30) briefQ(T, "t" + b, "시간", `남은 ${b / 60}분 — 점령 ${ca} : ${cb} ${st}`, ca > cb ? (b <= 180 ? "우세 유지 — 전선 수비에 집중" : "앞섰다 — 전선을 지킨다") : ca < cb ? "뒤짐 — 약한 적 전장을 노릴 것" : "동률 — 중립 전장 선점이 갈림길", 1, 1e9, 20);
  // 적 성향 추정 (한 번)
  if (!T.fc.hint && T.t > 240) { T.fc.hint = 1; briefQ(T, "hint", "정세", `적 지휘관 성향 추정 — ${FSTY[T.fc.style].name}`, FSTY[T.fc.style].tip, 1, 1e9); }
  // 정세 요약 (약 90초마다)
  if (T.t > (B.sum || 40)) {
    B.sum = T.t + 80 + (B.n % 3) * 12;
    const opt = [], weak = T.S.filter((S) => S.own !== 1 && !S.hq && vis(S.i) && forces(T, S.i)[1] < 0.6 && S.nb.some((j) => T.S[j].own === 1));
    if (weak.length) { const S = weak[B.n % weak.length]; opt.push(`${S.name} — 방어가 약하다. 노릴 만하다`); }
    const fight = T.S.filter((S) => vis(S.i) && forces(T, S.i)[0] > 0 && forces(T, S.i)[1] > 0);
    if (fight.length) opt.push(`교전 중: ${fight.slice(0, 2).map((S) => S.name).join(" · ")}`);
    if (en.length < 2) opt.push("적 주력 위치 미확인 — 정찰 카드 추천");
    else { const cv = [0, 1].map((k) => en.reduce((a, f) => a + T.S[f.to >= 0 && scanned(T, f) ? f.to : f.at].p[k], 0) / en.length); opt.push(`적 함대 ${dirP(T.S[0].p, cv)}쪽에 ${en.length}개 확인 (그 밖은 미확인)`); }
    briefQ(T, "sum" + Math.floor(T.t / 60), "정세", `점령 ${ca} : ${cb} ${st} · 남은 ${Math.max(1, Math.round(left / 60))}분`, opt[B.n % opt.length] || "", 0, 30, 40);
  }
  briefFlush(T);
}
// 집중 돌파의 축: 내 본진에서 적 본진까지 가장 짧은 길
function spearRoute(T) { const D = T.S.map((s) => hops(T, s.i, 1)), out = []; let cur = 0; while (cur !== 1 && out.length < 12) { cur = T.S[cur].nb.slice().sort((a, b) => D[a] - D[b] || T.S[a].c - T.S[b].c)[0]; out.push(cur); } return out; }
// 적 전술: 가끔 포격 · 화력 지원 · 예비대
function foeTactic(T) {
  const K = DK[T.diff], r = rnd(T) ** (T.fc && T.fc.style === "mass" ? 0.6 : T.fc && T.fc.style === "turtle" ? 1.4 : 1);
  T.foeTac = T.t + (62 + rnd(T) * 30) * K.tac * (1 - T.p * 0.03);
  if (r < 0.4) { let best = -1, bs = 0; T.S.forEach((s) => { const [a, b] = forces(T, s.i); if (a > 0 && b > 0 && a > bs) { bs = a; best = s.i; } }); if (best >= 0) { for (const f of T.F) if (f.side === 0 && f.at === best && f.to < 0 && !f.dead) hitFleet(T, f, 0.14); ev(T, { t: "tac", k: "strike", s: best, side: 1 }); return; } }
  if (r < 0.75) { const L = T.S.filter((s) => s.own !== -1 && forces(T, s.i)[1] > 0); if (L.length) { const s = L[ri(T, L.length)]; addControl(T, s.i, -14); ev(T, { t: "tac", k: "push", s: s.i, side: 1 }); return; } }
  const d = T.F.find((f) => f.side === 1 && f.dead); if (d) { d.respT = T.t; ev(T, { t: "tac", k: "reserve", s: 1, side: 1 }); }
}
function goalTick(T) {
  const [a] = count(T), left = T.dur - T.t;
  for (const g of T.goals) {
    const v = g.k === "sec" ? a : g.k === "region" ? T.swon : g.k === "ace" ? T.aces : g.k === "pts" ? T.pts : g.k === "kill" ? T.kills : g.k === "hq" ? (T.over && T.over.win && T.over.why === "hq" && left >= 180 ? 1 : 0) : g.k === "keep" ? (T.lostSec ? 0 : T.over && T.over.win ? 1 : 0) : 0;
    if (g.k === "sec") g.v = Math.max(g.v, v); else g.v = v;
    if (!g.ok && g.v >= g.n) { g.ok = 1; ev(T, { t: "goal", k: g.k }); }
  }
}
// 전역을 dt 초 진행한다 (전략을 고르기 전 · 끝난 뒤에는 흐르지 않는다)
export function step(T, dt) {
  if (T.over || !T.strat) return;
  T.t += dt;
  // 증원
  for (const side of [0, 1]) { const q = T.rq[side], k = side === 0 && SK(T, "supply") ? 1.3 : 1; while (q.length && T.t * k >= q[0]) { q.shift(); spawn(T, side); } }
  // 에너지 · 손패 채우기
  if (T.energy < E_MAX) { T.eT += dt * (SK(T, "supply") ? 1.4 : 1); if (T.eT >= E_RATE) { T.eT -= E_RATE; T.energy++; } } else T.eT = 0;
  for (let k = T.refill.length - 1; k >= 0; k--) if (T.refill[k].t <= T.t) { const r = T.refill.splice(k, 1)[0]; if (!T.pile.length) { T.pile = shuffle(T, T.deck.map((_, i) => i).filter((i) => !T.hand.includes(i))); } if (T.pile.length) T.hand[r.i] = T.pile.shift(); }
  // 이동 · 되살아나기
  for (const f of T.F) {
    if (f.dead) { if (T.t >= f.respT) { f.dead = 0; f.str = 0.65; f.at = f.side ? 1 : 0; f.to = -1; f.st = "idle"; ev(T, { t: "warp", f: f.id }); if (!f.side) lg(T, "아군 함대 복귀", "g", "rb", 8); else if (visible(T, 1)) lg(T, "적 함대 복귀", "n", "rc", 8); } continue; }
    if (f.to >= 0) { const A = T.S[f.at], B = T.S[f.to]; f.pg += (dt * SPD * f.fast * (!f.side && SK(T, "raid") ? 1.25 : 1) * (f.side ? (A.fx.snare > T.t || B.fx.snare > T.t ? 0.5 : 1) : (A.fx.rush > T.t || B.fx.rush > T.t ? 2 : 1))) / Math.max(8, edgeLen(A, B)); if (f.pg >= 1) { f.at = f.to; f.to = -1; f.pg = 0; f.fast = 1; } }
  }
  // 전장마다: 교전 · 우세도 · 수리
  for (const S of T.S) {
    if (T.rb && !T.rb.over && T.rb.s === S.i) continue;   // 지역 전투 중인 영토는 전역에서 멈춰 있다 (결과를 받아 반영한다)
    let a = 0, b = 0, na = 0, nb = 0;
    for (const f of T.F) if (!f.dead && f.at === S.i && f.to < 0) { if (f.side) { b += power(f); nb++; } else { a += power(f); na++; } }
    const M = SMOD[S.k] || SMOD.open, atk = M.atk || 1, X = mods(T, S.i), fight = a > 0 && b > 0;
    if (fight !== !!S.eg) {   // 교전 시작 · 끝 (아군이 있는 전장만 알려 준다)
      if (fight) { S.eg = 1; lg(T, `${nameOf(T, S.i)} 교전`, "n", "e" + S.i, 10); }
      else { S.eg = 0; if (a > 0) lg(T, `${nameOf(T, S.i)} 교전 승리`, "g", "w" + S.i, 4); else if (b > 0 && S.own !== 1) lg(T, `${nameOf(T, S.i)} 교전 패배`, "b", "w" + S.i, 4); else if (b > 0) lg(T, `${nameOf(T, S.i)} 아군 철수`, "b", "w" + S.i, 4); }
    }
    if (fight) {
      const defA = (S.own === 1 ? (M.def || 1) * (SK(T, "wall") ? 0.75 : 1) : 1) * X.aDef, defB = (S.own === -1 ? M.def || 1 : 1) * X.bDef, ae = a * X.aAtk, be = b * X.bAtk;
      const da = KD * be * atk * defA * dt, db = KD * ae * atk * defB * dt;
      for (const f of T.F) if (!f.dead && f.at === S.i && f.to < 0) { hitFleet(T, f, (f.side ? db / nb : da / na) / f.pw); if (!f.dead) f.eng = 1; }
      const d = ((ae - be) / (ae + be)) * (100 / TAU) * dt;
      addControl(T, S.i, d > 0 ? d * X.ctl * (SK(T, "spear") ? 1.3 : 1) : d * X.bCap);
    } else {
      if (a > 0) addControl(T, S.i, Math.min(1, a) * (100 / CAP_T) * dt * X.ctl * (SK(T, "spear") && S.own !== 1 ? 1.3 : 1));
      else if (b > 0) addControl(T, S.i, -Math.min(1, b) * (100 / CAP_T) * dt * X.bCap);
      for (const f of T.F) if (!f.dead && f.at === S.i && f.to < 0) { f.eng = -1; const me = f.side ? -1 : 1; if (S.own === me && f.str < 1 && !(f.side && X.bSlow < 1)) f.str = Math.min(1, f.str + REGEN * (M.reg || 1) * (f.side === 0 && SK(T, "wall") ? 1.5 : 1) * dt); }
    }
    if (X.aReg || X.burn) for (const f of T.F) if (!f.dead && f.at === S.i && f.to < 0) { if (f.side) { if (X.burn) hitFleet(T, f, 0.004 * dt); } else if (X.aReg && f.str < 1) f.str = Math.min(1, f.str + 0.012 * dt); }
    if (T.over) break;
  }
  reveal(T);
  // 판단
  if (!T.over) for (const f of T.F) if (!f.dead && f.to < 0 && (f.tk -= dt) <= 0) { f.tk = THINK * (0.8 + rnd(T) * 0.4); think(T, f); }
  if (!T.over) foeCmd(T);
  if (!T.over && T.t >= T.foeTac) foeTactic(T);
  // 시간 종료: 점령한 전장 수로 판정 (같으면 우세도 합)
  if (!T.over && T.t >= T.dur) { const [a, b] = count(T); let sum = 0; for (const s of T.S) sum += s.c; T.over = { win: a > b || (a === b && sum > 0), why: "time" }; }
  goalTick(T);
  briefStep(T);
}
// 손패 i 의 카드를 쓴다. 전장 카드면 sec 이 있어야 한다. 돌려주는 값: 안 되면 까닭, 되면 ""
export function playCard(T, i, sec = -1) {
  if (T.over || !T.strat) return "";
  const di = T.hand[i], k = di >= 0 ? T.deck[di] : null; if (!k) return "";
  const C = CARDS[k];
  if (T.energy < C.cost) return "에너지가 모자랍니다";
  const why = cardOk(T, k, sec); if (why) return why;
  const S = T.S[sec];
  S.fx[k] = T.t + C.dur;
  if (k === "strike") { for (const f of T.F) if (f.side === 1 && !f.dead && f.at === sec && f.to < 0) hitFleet(T, f, 0.08); }
  else if (k === "rush") { const L = T.F.filter((f) => f.side === 0 && !f.dead && !f.flag && f.to < 0 && f.at !== sec && f.st !== "fix" && T.S[f.at].nb.includes(sec)).sort((x, y) => forces(T, x.at)[1] - forces(T, y.at)[1] || y.str - x.str); if (L.length) { go(T, L[0], sec, 1.4); L[0].tk = 8; } }
  T.energy -= C.cost; T.hand[i] = -1; T.refill.push({ i, t: T.t + REFILL }); T.used++;
  ev(T, { t: "tac", k, s: sec, side: 0 });
  return "";
}

// ── 지역 전투 ──
//  영토 하나를 직접 지휘한다. 넓은 평면 + 3D 지형(산 · 계곡 · 고원 — 영토 시드와 지형 종류가 모양을 정한다) 위에서 양쪽 함대가 실시간으로 움직이고 싸운다.
//  · 거점(5~9곳): 두 본거지 + 사이의 거점. 거점 안의 전력이 앞서면 점령이 차오른다. 점령한 거점 수 · 격파 수가 전과 게이지(0~100)를 채운다
//  · 승리: 본진 점령(적 거점을 차지) · 기함 격파 · 우세 유지(시간 종료 때 게이지) — 영토마다 하나. 한쪽이 전멸하거나 시간이 끝나면 우세로 가른다
//  · 명령(턴): 24초마다 13초 동안 명령 창이 열린다. 창이 열려 있는 동안 정한 명령은 '대기' 상태로 쌓이고, 확정하거나 창이 닫히면 한꺼번에 적용된다. 건너뛰면 이전 명령을 그대로 이어 간다
//    이동(지점으로) · 공격(적 함대나 거점을 친다) · 방어(자리를 지킨다 · 피해 감소) · 수리(물러나 고친다 · 이동 느림 · 화력 낮음). 실시간은 멈추지 않는다
//  · 안개: 적 함대는 아군의 시야 안에서만 보인다. 규모(함대 수)만 알려 주고 행선지는 알 수 없다. 적 지휘관은 전역과 같은 성향(T.fc.style)으로 움직인다
//  · 전역과의 연결: 그 영토에 있던 전역 함대가 그대로 나온다(fid). 끝나면 남은 전력이 전역 함대에 돌아가고, 이기면 영토를 점령한다. 그동안 그 영토는 전역에서 멈춰 있다 (T.rb)
//  전장 크기는 V2.14 의 15배(면적)다: 가로 190 → 740 · 세로 140 → 546. 속도 · 사거리 · 시야 · 거점 반지름은 그 규모에 맞춰 키웠다
export const RB = { W: 1100, D: 810, EXEC: 12, MAXT: 18, TS: 1.5, RNG: 46, VIS: 125, RP: 28, SPD: 21, KDR: 0.019, EN: 0.25, HK: 1.7, HZ: 2.4 };   // 턴제: 명령 단계(시간 정지) → 실행 단계(EXEC 초 재생) · MAXT 턴 안에 끝낸다 · TS 전투 진행 배율
export const RBOBJ = {
  base: { name: "본진 점령", txt: "적 거점을 점령" },
  ace: { name: "기함 격파", txt: "적 기함을 격파" },
  time: { name: "우세 유지", txt: "시간 안에 앞선다" },
};
export const RBORD = {
  hold: { name: "대기", txt: "제자리에서 맞선다" }, move: { name: "이동", txt: "지점으로 간다" }, atk: { name: "공격", txt: "적 함대·거점을 친다" },
  def: { name: "방어", txt: "자리를 지킨다 · 피해 감소" }, rep: { name: "수리", txt: "물러나 고친다 · 화력 낮음" },
};
// 지형 종류별 높이 특성: amp 높이 · rg 잔 굴곡 · pl 고원 계단 · cn 협곡 · mt 산맥 · bs 분지(가운데 오목)
const RBT = {
  open: { amp: 8, rg: 0.5, pl: 0.2, cn: 0.3, mt: 0.25 }, lane: { amp: 6, rg: 0.35, pl: 0.15, cn: 0.6, mt: 0.1 }, hq: { amp: 9, rg: 0.4, pl: 0.55, cn: 0.2, mt: 0.25 },
  rock: { amp: 15, rg: 0.8, pl: 0.55, cn: 0.35, mt: 0.65 }, shade: { amp: 12, rg: 0.6, pl: 0.35, cn: 0.5, mt: 0.4 }, glare: { amp: 10, rg: 0.4, pl: 0.7, cn: 0.15, mt: 0.2 },
  heat: { amp: 11, rg: 0.9, pl: 0.3, cn: 0.6, mt: 0.4 }, cloud: { amp: 7, rg: 0.3, pl: 0.3, cn: 0.2, mt: 0.15 }, acid: { amp: 9, rg: 0.55, pl: 0.2, cn: 0.4, mt: 0.3 },
  relay: { amp: 9, rg: 0.4, pl: 0.6, cn: 0.2, mt: 0.25 }, mine: { amp: 8, rg: 0.7, pl: 0.2, cn: 0.3, mt: 0.3 }, debris: { amp: 10, rg: 0.8, pl: 0.3, cn: 0.3, mt: 0.45 },
  dust: { amp: 11, rg: 0.6, pl: 0.4, cn: 0.4, mt: 0.35 }, storm: { amp: 8, rg: 0.5, pl: 0.15, cn: 0.2, mt: 0.2 }, magnet: { amp: 10, rg: 0.5, pl: 0.4, cn: 0.3, mt: 0.35 },
  well: { amp: 7, rg: 0.3, pl: 0.1, cn: 0.1, mt: 0.1, bs: 1 }, ice: { amp: 13, rg: 0.7, pl: 0.35, cn: 0.45, mt: 0.5 },
};
export const rbAmp = (R) => (RBT[R.k] || RBT.open).amp * RB.HK;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hn2 = (R, x, z, f, s) => vn3(x * f, 0.37, z * f, R.ws + s);
// 지형 높이(거점 자리는 평평하게 고르기 전의 값)
export function rbRaw(R, x, z) {
  const K = RBT[R.k] || RBT.open, u = x / RB.HZ + R.ox, v = z / RB.HZ + R.oz;
  let h = hn2(R, u, v, 0.021, 0) * 0.52 + hn2(R, u, v, 0.047, 1) * 0.26 + hn2(R, u, v, 0.11, 2) * 0.1 * (0.5 + K.rg) + hn2(R, u, v, 0.26, 3) * 0.05 * K.rg;
  const r = 1 - Math.abs(2 * hn2(R, u + 40, v - 20, 0.03, 4) - 1); h += r * r * r * K.mt * 0.85;
  const q = h * 5, fl = Math.floor(q); h = h * (1 - K.pl) + ((fl + sm(0.3, 0.7, q - fl)) / 5) * K.pl;
  h -= K.cn * 0.55 * (1 - sm(6, 34, Math.abs(z - R.cz - 62 * Math.sin((x * 0.034 * 2.4) / RB.HZ + R.ph))));
  if (K.bs) h -= 0.55 * (1 - sm(34, 210, Math.hypot(x * 0.8, z)));
  return Math.max(0, h) * K.amp * 1.2 * RB.HK;
}
export function rbHeight(R, x, z) {
  let h = rbRaw(R, x, z);
  for (const p of R.P) { const d = Math.hypot(x - p.x, z - p.z), w = 1 - sm(RB.RP * 0.65, RB.RP * 1.7, d); if (w > 0) h += (p.h - h) * w; }
  return h;
}
const rbPw = (u) => u.pw * (0.35 + 0.65 * Math.max(0, u.hp));
const rlg = (R, a, k = "n") => { R.lg.push({ n: ++R.ln, t: Math.round(R.t * 10) / 10, a, k }); if (R.lg.length > 10) R.lg.shift(); };
const rev = (R, e) => { if (R.ev.length < 80) R.ev.push(e); };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function rbMk(R, side, o) {
  const u = Object.assign({ id: R.U.length, side, flag: 0, pw: 1, hp: 1, x: 0, z: 0, yaw: side ? -PI / 2 : PI / 2, sp: 0, mode: "hold", tx: 0, tz: 0, tgt: -1, tp: -1, path: null, po: null, fid: -1, dead: 0, eng: 0, fg: -1, fgT: 0, kills: 0, tk: rnd(R) * 2, name: "", wp: 0, by: -1, yr: 0 }, o);
  u.tx = u.x; u.tz = u.z; R.U.push(u); return u;
}
const rbSlot = (R, side, k, spread = 1) => { const B = R.P[side]; return { x: B.x + (side ? -1 : 1) * (16 + (k % 2) * 20), z: B.z + ((k >> 1) - 1.0 + (k % 2) * 0.5) * 34 * spread }; };
// 영토 s 로 지역 전투를 연다. 돌려주는 값 = R (안 되면 null)
export function rbStart(st, s) {
  const T = st.th; if (!T || T.rb || canEnter(T, s)) return null;
  const S = T.S[s], K = DK[T.diff], p = T.p; T.rbN = (T.rbN || 0) + 1;
  const o = { seed: (T.seed ^ Math.imul(s + 1, 0x2545f491) ^ Math.imul(T.rbN, 0x9e3779b1)) | 0 };
  const R = { v: 1, s, p, k: RBT[S.k] ? S.k : "open", ws: o.seed, seed: o.seed ^ 0x3c6ef372, ox: rnd(o) * 500, oz: rnd(o) * 500, ph: rnd(o) * 6.28, cz: (rnd(o) - 0.5) * 36, t: 0, dur: RB.MAXT * RB.EXEC, tp: "plan", xt: 0, turn: 0, maxT: RB.MAXT, obj: "", U: [], P: [], rq: [[], []], g: [0, 0], ev: [], lg: [], ln: 0, over: null, vis: {}, pend: {}, skip: -1, wo: 1,
    ai: { next: 7, plan: "", hist: [] }, scan: 0, visT: 0, kills: 0, lost: 0, name: S.name, hq: S.hq, own0: S.own, c0: Math.round(S.c) };
  R.obj = S.hq === 2 ? "base" : wpick(R, ["base", "ace", "time"], [4, 3, 2 + (S.k === "open" ? 1 : 0)]);
  // 거점: 본거지 둘 + 사이의 거점 (서로 떨어지게)
  const nP = wpick(R, [6, 7, 8, 9, 10, 11], [1.2, 2.6, 3, 2.4, 1.6, 0.8]);
  R.P.push({ i: 0, x: -RB.W * 0.38 + rnd(R) * 24, z: (rnd(R) - 0.5) * 160, c: 100, own: 1, base: 1, name: "아군 거점", h: 0 });
  R.P.push({ i: 1, x: RB.W * 0.38 - rnd(R) * 24, z: (rnd(R) - 0.5) * 160, c: -100, own: -1, base: 2, name: S.hq === 2 ? "적 본진" : "적 거점", h: 0 });
  for (let i = 2; i < nP; i++) {
    let bx = 0, bz = 0, bs = -1e9;
    for (let c = 0; c < 48; c++) { const x = (rnd(R) - 0.5) * RB.W * 0.6, z = (rnd(R) - 0.5) * RB.D * 0.82; let md = 1e9; for (const q of R.P) md = Math.min(md, Math.hypot(x - q.x, z - q.z)); const sc = Math.min(md, 150) + rnd(R) * 26 - (md < 110 ? 150 : 0); if (sc > bs) { bs = sc; bx = x; bz = z; } }
    R.P.push({ i, x: bx, z: bz, c: Math.round(clamp(S.c * 0.35, -40, 40)), own: 0, base: 0, name: "거점 " + "가나다라마바사아자차"[i - 2], h: 0 });
  }
  const amp = rbAmp(R); for (const q of R.P) q.h = clamp(rbRaw(R, q.x, q.z), amp * 0.14, amp * 0.72);
  // 부대: 그 영토에 있던 전역 함대가 먼저 나온다. 모자라면 지원 함대
  const fa = T.F.filter((f) => !f.dead && f.at === s && f.to < 0 && f.side === 0).sort((a, b) => b.flag - a.flag || b.pw * b.str - a.pw * a.str).slice(0, 9), fe = T.F.filter((f) => !f.dead && f.at === s && f.to < 0 && f.side === 1).sort((a, b) => b.pw * b.str - a.pw * a.str).slice(0, 9);
  const nA = clamp(fa.length + 4, 6, 9), nE = clamp(fe.length + (S.own === -1 ? 3 : 2) + (S.hq === 2 ? 1 : 0) + (p >= 4 ? 1 : 0) + 2, 7, 10), epw = (1 + (K.n * FOE_K[p] - 1) * RB.EN) * 0.78;
  const listA = [], listE = [];
  for (let i = 0; i < nA; i++) { const f = fa[i]; listA.push(f ? { fid: f.id, pw: f.pw, hp: clamp(f.str, 0.15, 1), flag: f.flag } : { pw: 1, hp: 1, flag: 0 }); }
  for (let i = 0; i < nE; i++) { const f = fe[i]; listE.push(f ? { fid: f.id, pw: 1 + (f.pw - 1) * RB.EN, hp: clamp(f.str, 0.2, 1), flag: 0 } : { pw: epw * (0.92 + rnd(R) * 0.16), hp: 1, flag: 0 }); }
  if (R.obj === "ace" || S.hq === 2) { listE.sort((a, b) => b.pw - a.pw); listE[0].flag = 1; if (R.obj === "ace" && !listA.some((x) => x.flag)) { listA.sort((a, b) => b.pw - a.pw); listA[0].flag = 1; } }
  const mk = (side, L, n0, t0, gap) => {
    L.forEach((d, i) => {
      const nm = side ? (d.flag ? "적 기함" : "적 " + (i + 1)) : d.flag ? "기함" : i + 1 + "함대";
      const spec = Object.assign({}, d, { name: nm, pw: d.pw * (d.flag ? 1.3 : 1) });
      if (i < n0) { const u = rbMk(R, side, Object.assign({}, spec, rbSlot(R, side, i))); if (side === 0) { u.mode = "hold"; } }
      else R.rq[side].push({ t: Math.round(t0 + (i - n0) * gap * (0.85 + rnd(R) * 0.3)), spec });
    });
  };
  mk(0, listA, Math.min(nA, Math.max(4, Math.ceil(nA * 0.7))), 24, 18); mk(1, listE, Math.min(nE, Math.max(4, Math.ceil(nE * 0.7))), 20 / K.agg, 22 / K.agg);
  for (const f of fa.concat(fe)) f.rb = 1;
  R.nE0 = nE; R.nA0 = nA;
  R.vis = {}; rbVision(T, R);
  rlg(R, `${RBOBJ[R.obj].name} · 거점 ${R.P.length}곳`, "n");
  T.rb = R; return R;
}
// 턴제: 명령 단계(시간이 멈춘다 · 제한 없음) → '턴 진행' 으로 확정하면 실행 단계(EXEC 초 동안 실시간으로 재생) → 다시 명령 단계. open = 지금 명령할 수 있다
export function rbTurn(R) {
  const open = !R.over && R.tp === "plan";
  return { n: R.turn, open, left: 0, next: open ? 0 : Math.max(0, RB.EXEC - R.xt), ph: R.xt, max: R.maxT, exec: R.tp === "exec" };
}
export const rbSeen = (R, u) => u.side === 0 || !!R.vis[u.id];
// 명령을 '대기' 상태로 쌓는다 (창이 열려 있을 때). 돌려주는 값: 안 되면 까닭
export function rbOrder(T, uid, mode, o = {}) {
  const R = T.rb; if (!R || R.over) return "지금은 명령할 수 없습니다";
  const u = R.U[uid]; if (!u || u.side !== 0 || u.dead) return "함대가 없습니다";
  const tn = rbTurn(R); if (!tn.open) return "실행 중에는 명령할 수 없습니다";
  const X = RB.W / 2 - 12, Z = RB.D / 2 - 12, c = { mode, tx: u.x, tz: u.z, tgt: -1, tp: -1, path: null };
  if (mode === "move") { if (o.x === undefined) return "지점을 누르세요"; c.tx = clamp(o.x, -X, X); c.tz = clamp(o.z, -Z, Z); }
  else if (mode === "atk") {
    if (o.tp >= 0 && R.P[o.tp]) { c.tp = o.tp; c.tx = R.P[o.tp].x; c.tz = R.P[o.tp].z; }
    else if (o.tgt >= 0 && R.U[o.tgt] && R.U[o.tgt].side === 1 && !R.U[o.tgt].dead) { if (!R.vis[o.tgt]) return "보이지 않는 함대입니다"; c.tgt = o.tgt; c.tx = R.U[o.tgt].x; c.tz = R.U[o.tgt].z; }
    else return "적 함대나 거점을 누르세요";
  } else if (mode === "def") { if (o.x !== undefined) { c.tx = clamp(o.x, -X, X); c.tz = clamp(o.z, -Z, Z); } }
  else if (mode === "rep") { const B = R.P.filter((q) => q.own === 1).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z))[0] || R.P[0]; c.tx = B.x + 14; c.tz = B.z + (u.z > B.z ? 20 : -20); if (o.x !== undefined) { c.tx = clamp(o.x, -X, X); c.tz = clamp(o.z, -Z, Z); } }
  else return "알 수 없는 명령입니다";
  R.pend[uid] = c; return "";
}
export function rbCancelPend(R, uid) { delete R.pend[uid]; }
const rbApply = (u, c) => { u.mode = c.mode; u.tx = c.tx; u.tz = c.tz; u.tgt = c.tgt; u.tp = c.tp; u.path = c.path; };
// 쌓아 둔 명령을 적용한다 (확정 · 창이 닫힐 때)
export function rbCommit(R) { let n = 0; for (const k in R.pend) { const u = R.U[+k]; if (u && !u.dead && u.side === 0) { rbApply(u, R.pend[k]); n++; } } R.pend = {}; return n; }
const rbGo = (R) => { if (R.tp === "plan" && !R.over) { R.tp = "exec"; R.xt = 0; } };
export function rbConfirm(R) { if (R.tp !== "plan") return; rbCommit(R); rbGo(R); }   // 턴 진행: 명령을 적용하고 실행 단계로
export function rbSkip(R) { if (R.tp !== "plan") return; R.pend = {}; rbGo(R); }   // 명령 없이 진행: 쌓아 둔 것을 버리고 이전 명령을 잇는다
// 규모: 알려 주는 것은 함대 수와 대략의 전력뿐
export function rbSizes(R) {
  let na = 0, ne = 0, pa = 0, pe = 0;
  for (const u of R.U) if (!u.dead) { if (u.side) { ne++; pe += rbPw(u); } else { na++; pa += rbPw(u); } }
  const qa = R.rq[0].length, qe = R.rq[1].length; for (const q of R.rq[0]) pa += q.spec.pw * q.spec.hp; for (const q of R.rq[1]) pe += q.spec.pw * q.spec.hp;
  const lab = (v) => (v <= 0 ? "없음" : v < 2.2 ? "약함" : v < 4.5 ? "보통" : v < 7.5 ? "강함" : "매우 강함");
  return { na, ne, qa, qe, pa, pe, label: lab(pe), me: lab(pa) };
}
// 시야: 아군 함대(와 점령한 거점) 가까이의 적만 보인다. 낮은 곳의 함대는 가까이 가야 보이고, 높은 곳에서는 멀리 본다
function rbVision(T, R) {
  const X = TT[T.S[R.s].k] || {}, base = RB.VIS * (X.hide ? 0.75 : 1), amp = rbAmp(R), vis = {};
  const eye = R.U.filter((u) => !u.dead && !u.side && u.wp <= 0);
  for (const e of R.U) {
    if (e.dead || !e.side) continue;
    if (R.scan > R.t) { vis[e.id] = 1; continue; }
    const low = rbHeight(R, e.x, e.z) < amp * 0.22 ? 0.78 : 1;
    for (const a of eye) { if (Math.hypot(a.x - e.x, a.z - e.z) < base * low * (a.mode === "def" ? 1.1 : 1)) { vis[e.id] = 1; break; } }
    if (!vis[e.id]) for (const q of R.P) if (q.own === 1 && Math.hypot(q.x - e.x, q.z - e.z) < RB.RP + 34) { vis[e.id] = 1; break; }
  }
  R.vis = vis;
}
function rbSpawn(T, R, side, spec) {
  const k = R.U.filter((u) => u.side === side).length, sl = rbSlot(R, side, k, 1.15), u = rbMk(R, side, Object.assign({}, spec, { x: sl.x + (rnd(R) - 0.5) * 14, z: sl.z + (rnd(R) - 0.5) * 18, wp: 1.1 }));
  if (side) R.ai.next = Math.min(R.ai.next, R.t + 3);
  rev(R, { t: "warp", u: u.id }); if (!side) rlg(R, "아군 증원 도착", "g"); else if (R.vis && Math.hypot(u.x - R.P[0].x, u.z - R.P[0].z) < 300) rlg(R, "적 증원 감지", "b");
  return u;
}
const rbTar = (R, u) => R.U[u.tgt] && !R.U[u.tgt].dead ? R.U[u.tgt] : null;
function rbKill(T, R, u, by) {
  u.dead = 1; u.hp = 0; u.mode = "hold"; u.sp = 0; if (by) by.kills++;
  rev(R, { t: "die", u: u.id, x: u.x, z: u.z, flag: u.flag, side: u.side });
  if (u.side) { R.g[0] += u.flag ? 12 : 6; R.kills++; if (u.flag) T.aces++; rlg(R, u.flag ? "적 기함 격침" : "적 함대 격파", "g"); } else { R.g[1] += u.flag ? 12 : 6; R.lost++; rlg(R, u.flag ? "기함 격침" : `${u.name} 격침`, "b"); }
}
// ── 적 지휘관 (지역 전투) ──
//  전역의 성향(T.fc.style)을 그대로 쓴다: 몇십 초마다 전략을 다시 짜고 함대마다 명령을 낸다. 난이도가 판단 오차(iq) · 공세 비율을 정한다
function rbOrdE(R, u, mode, tx, tz, o = {}) { u.mode = mode; u.tx = tx; u.tz = tz; u.tgt = o.tgt ?? -1; u.tp = o.tp ?? -1; u.path = o.path || null; u.po = { mode, tx, tz, tgt: u.tgt, tp: u.tp, path: u.path }; }
function rbPlan(T, R) {
  const K = DK[T.diff], C = T.fc, st = FSTY[C.style], E = R.U.filter((u) => u.side === 1 && !u.dead && u.mode !== "rep" && u.hp > 0.3), A = R.U.filter((u) => !u.side && !u.dead);
  R.ai.next = R.t + (14 + rnd(R) * 8) * K.rep * (C.style === "turtle" ? 1.3 : 1);
  if (!E.length) return;
  const noise = K.iq * 12, per = (v) => v + (rnd(R) - 0.5) * noise, myP = E.reduce((a, u) => a + rbPw(u), 0), foP = A.reduce((a, u) => a + rbPw(u), 0), ratio = myP / Math.max(0.3, foP);
  const w = Object.assign({}, st.w);
  if (ratio < 0.75) { w.defend *= 2; w.mass *= 1.6; w.assault *= 0.5; w.raid *= 0.8; } else if (ratio > 1.35) { w.assault *= 1.5; w.raid *= 1.2; w.flank *= 1.2; w.defend *= 0.6; }
  const hq = R.P[1], base = R.P[0], thr = A.reduce((a, u) => a + (Math.hypot(u.x - hq.x, u.z - hq.z) < 150 ? rbPw(u) : 0), 0);
  if (thr > 1.6) w.defend *= 3.5;
  if (R.dur - R.t < 60) { if (R.g[1] <= R.g[0]) { w.assault *= 2; w.raid *= 1.5; w.defend *= 0.4; } else { w.defend *= 2; w.assault *= 0.6; } }
  if (E.length < 3) { w.assault *= 0.5; w.mass *= 0.6; }
  const lp = R.ai.hist[R.ai.hist.length - 1]; if (lp) w[lp] *= 0.5;
  const keys = Object.keys(w); let plan = wpick(R, keys, keys.map((k) => w[k])); if (R.ai.mass) { plan = "assault"; R.ai.mass = 0; }
  const near = (u, L) => L.slice().sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z));
  const big = clamp(Math.round(E.length * (0.62 + rnd(R) * 0.2) * K.big), Math.min(2, E.length), E.length), mainG = E.slice().sort((a, b) => rbPw(b) - rbPw(a)).slice(0, big), restG = E.filter((u) => !mainG.includes(u));
  const holdAt = (u, q) => rbOrdE(R, u, "def", q.x + (q.x > 0 ? -14 : 14), q.z + (u.id % 2 ? 20 : -20));
  const tgtPt = () => { let b = base, bs = -1e9; for (const q of R.P) { if (q.own === -1) continue; const pf = A.reduce((a, u) => a + (Math.hypot(u.x - q.x, u.z - q.z) < 80 ? rbPw(u) : 0), 0), d = Math.hypot(q.x - hq.x, q.z - hq.z); const v = (q.base === 1 ? (C.style === "rush" || C.style === "ambush" ? 2.2 : 1.1) : 0.9) + (q.own === 1 ? 0.5 : 0.2) - pf * 0.5 - d * 0.0016 + rnd(R) * 0.5 * (0.4 + K.iq); if (v > bs) { bs = v; b = q; } } return b; };
  if (plan === "assault" || plan === "flank") {
    const g = tgtPt();
    if (plan === "flank") {
      const sz = (rnd(R) < 0.5 ? -1 : 1) * RB.D * 0.36, wp = { x: 0, z: sz }, nf = Math.min(mainG.length, mainG.length >= 4 ? 2 : 1), fl = mainG.slice(0, nf);
      for (const u of fl) rbOrdE(R, u, "atk", base.x, base.z, { tp: 0, path: [[per(wp.x), per(wp.z)]] });
      for (const u of mainG.slice(nf)) rbOrdE(R, u, "atk", g.x, g.z, { tp: g.i });
    } else for (const u of mainG) rbOrdE(R, u, "atk", g.x, g.z, { tp: g.i });
    for (const u of restG) holdAt(u, hq);
  } else if (plan === "raid") {
    const pool = E.slice(), cand = R.P.filter((q) => q.own !== -1).sort((a, b) => Math.hypot(a.x - hq.x, a.z - hq.z) - Math.hypot(b.x - hq.x, b.z - hq.z)), m = Math.min(pool.length - (pool.length > 3 ? 1 : 0), Math.max(2, cand.length));
    if (!cand.length) cand.push(base);
    for (let k = 0; k < m && pool.length; k++) { const q = cand[k % cand.length], u = near(q, pool)[0]; pool.splice(pool.indexOf(u), 1); rbOrdE(R, u, "atk", q.x, q.z, { tp: q.i }); }
    for (const u of pool) holdAt(u, hq);
  } else if (plan === "defend") {
    const mine = R.P.filter((q) => q.own === -1); if (!mine.length) mine.push(hq);
    E.forEach((u, k) => holdAt(u, mine[k % mine.length]));
  } else {
    const q = R.P.filter((x) => x.own !== 1 && !x.base).sort((a, b) => Math.hypot(a.x - hq.x, a.z - hq.z) - Math.hypot(b.x - hq.x, b.z - hq.z))[0] || hq, sx = (hq.x + q.x) / 2 + 16;
    E.forEach((u, k) => rbOrdE(R, u, "move", sx + (k % 2) * 18, q.z + (k - E.length / 2) * 26));
    R.ai.next = R.t + 13 + rnd(R) * 4; R.ai.mass = 1;
  }
  R.ai.plan = plan; R.ai.hist.push(plan); if (R.ai.hist.length > 5) R.ai.hist.shift();
}
function rbMicro(T, R, u) {
  const K = DK[T.diff];
  if (u.mode === "rep") { if (u.hp >= 0.7 && u.po) { Object.assign(u, { mode: u.po.mode, tx: u.po.tx, tz: u.po.tz, tgt: u.po.tgt, tp: u.po.tp, path: u.po.path }); } return; }
  if (u.hp < FLEE) { const q = R.P.filter((x) => x.own === -1).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z))[0] || R.P[1]; u.mode = "rep"; u.tx = q.x - 14; u.tz = q.z + (u.id % 2 ? 16 : -16); u.tgt = -1; u.tp = -1; u.path = null; return; }
  // 가까이 온 아군 함대가 있으면 맞선다 (지키는 중이면 더 멀리서도)
  if (u.mode === "def" || u.mode === "hold") { let b = null, bd = RB.RNG * 1.5; for (const a of R.U) if (!a.side && !a.dead) { const d = Math.hypot(a.x - u.x, a.z - u.z); if (d < bd) { bd = d; b = a; } } if (b && rbPw(u) > rbPw(b) * 0.7 * (1.1 - K.iq * 0.3)) { u.mode = "atk"; u.tgt = b.id; u.tp = -1; u.path = null; } }
  else if (u.mode === "atk" && u.tgt >= 0 && !rbTar(R, u)) { u.tgt = -1; if (u.tp < 0) { const hq = R.P[1]; u.mode = "def"; u.tx = hq.x - 16; u.tz = hq.z; } }
}
// ── FPV 출격 선택 (지역 전투) ──
//  명령 단계에서 함대마다 '교전 시: 자동/출격' 을 정해 둔다(u.sq). 실행 단계에서 출격 함대가 공격 명령으로 적과 처음 맞붙으면 R.sq 가 서고 시간이 멈춘다(일시정지).
//  선택: 자동 전투(rbSortieAuto) → 그대로 이어서 · 출격(rbSortieGo) → 교전 지점의 지형·적 규모로 FPV 전투 → rbSortieEnd 로 결과를 반영하고 같은 턴으로 돌아온다. 턴마다 한 번.
export const SORTIE_PTS = 60, RBSQ = { WIN: 0.85, SPLASH: 0.22, FAIL: 0.4, ABORT: 0.12 };
const FPV_K = { easy: 0.8, normal: 1, mid: 1.1, hard: 1.2 };
export function rbSortieSet(R, uid, on) { const u = R && R.U[uid]; if (!u || u.side || u.dead || R.over || R.tp !== "plan") return false; u.sq = on ? 1 : 0; return true; }
export function rbSortieAuto(T) { const R = T.rb; if (!R || !R.sq) return false; R.sq = null; rlg(R, "자동 전투로 진행", "n"); return true; }
export function rbSortieGo(T) {
  const R = T.rb, q = R && R.sq; if (!q) return null; const e = R.U[q.eid], u = R.U[q.uid]; if (!e || !u || e.dead || u.dead) { R.sq = null; return null; }
  const S = T.S[R.s], near = R.U.filter((x) => !x.dead && x.side === 1 && Math.hypot(x.x - e.x, x.z - e.z) < RB.RNG * 1.6), mine = R.U.filter((x) => !x.dead && !x.side && Math.hypot(x.x - u.x, x.z - u.z) < RB.RNG * 1.6);
  const pw = near.reduce((a, x) => a + rbPw(x), 0), ks = OKEYS.filter((k) => !(k === "escort" && S.hq === 2)), w = ks.map((k) => (OBJ[k].w && OBJ[k].w[S.k]) || 1);
  const obj = wpick(R, ks, w), foe = clamp((0.62 + Math.min(near.length, 5) * 0.12 + Math.min(pw, 6) * 0.06 + (e.flag ? 0.2 : 0) + T.p * 0.03) * (FPV_K[T.diff] || 1), 0.6, 1.9);
  const ally = clamp(0.6 + Math.min(mine.length, 4) * 0.08 + rbPw(u) * 0.3, 0.5, 1.6);
  q.st = "fly"; q.obj = obj; q.foe = foe; q.ally = ally;
  return { p: T.p, s: R.s, obj, foe, ally, name: S.name, k: R.k, hq: S.hq, rb: 1, ei: S.i === undefined ? R.s : S.i };
}
// 결과: win 이면 교전한 적 함대가 크게 다치거나 격침(근처 적도 조금) · fail 이면 내 함대가 다친다 · abort(철수)는 조금만
export function rbSortieEnd(T, res) {
  const R = T.rb, q = R && R.sq; if (!q) return null; R.sq = null;
  const e = R.U[q.eid], u = R.U[q.uid], out = { res, kill: 0, hit: 0 };
  if (res === "win") {
    for (const x of R.U) {
      if (x.dead || !x.side) continue;
      const d = x === e ? RBSQ.WIN : Math.hypot(x.x - e.x, x.z - e.z) < RB.RNG * 1.3 ? RBSQ.SPLASH : 0; if (!d) continue;
      x.hp -= d; out.hit++; if (x.hp <= (x === e ? 0.3 : 0.02)) { rbKill(T, R, x, u); out.kill++; }
    }
    rlg(R, e && e.dead ? "출격 성공 — 적 함대 격침" : "출격 성공 — 적 함대 큰 피해", "g");
  } else {
    if (u && !u.dead) { u.hp = Math.max(0.05, u.hp - (res === "fail" ? RBSQ.FAIL : RBSQ.ABORT)); out.hit = 1; }
    rlg(R, res === "fail" ? "출격 실패 — 함대 피해" : "출격 철수", "b");
  }
  return out;
}
// ── 진행 ──
const RBF = { move: 0.7, atk: 1.15, def: 1, hold: 1, rep: 0.3 };
export function rbStep(T, dt) {
  const R = T.rb; if (!R || R.over || R.tp !== "exec" || R.sq) return;   // R.sq = 출격 선택 중: 시간이 멈춘다 (일시정지)
  dt = Math.min(dt, 1.2, RB.EXEC - R.xt); const n = Math.max(1, Math.ceil(dt / 0.1)); let k = 0; for (let i = 0; i < n && !R.over && !R.sq; i++, k++) rbOne(T, R, dt / n);
  R.xt += dt * (k / n);
  if (!R.over && R.xt >= RB.EXEC - 1e-6) { R.tp = "plan"; R.xt = 0; R.turn++; R.pend = {}; rlg(R, `턴 ${R.turn + 1}/${R.maxT} 명령 단계`, "n"); }
}
function rbOne(T, R, dt) {
  R.t += dt; const dts = dt * RB.TS, K = DK[T.diff], S = T.S[R.s], M = SMOD[S.k] || SMOD.open, X = TT[S.k] || {}, amp = rbAmp(R), U = R.U;
  // 증원 (함대 전이)
  for (const side of [0, 1]) { const q = R.rq[side]; while (q.length && R.t >= q[0].t) rbSpawn(T, R, side, q.shift().spec); }
  // 적 지휘관
  if (R.t >= R.ai.next) rbPlan(T, R);
  for (const u of U) if (u.side && !u.dead && (u.tk -= dt) <= 0) { u.tk = 2.4 * (0.8 + rnd(R) * 0.4); rbMicro(T, R, u); }
  // 이동
  const rngK = X.rng || 1, spdK = X.spd || 1;
  for (const u of U) {
    if (u.dead) continue;
    if (u.wp > 0) { u.wp -= dt; u.sp *= 0.97; u.x += Math.sin(u.yaw) * 16 * dt * Math.max(0, u.wp); continue; }
    let dx = u.tx - u.x, dz = u.tz - u.z, stop = 4.5, aim = null, spd = RB.SPD * (u.flag ? 0.72 : 1) * spdK * (!u.side && SK(T, "raid") ? 1.25 : 1);
    if (u.path && u.path.length) { dx = u.path[0][0] - u.x; dz = u.path[0][1] - u.z; if (Math.hypot(dx, dz) < 16) { u.path.shift(); } }
    else if (u.mode === "atk") {
      const t = rbTar(R, u);
      if (t) { dx = t.x - u.x; dz = t.z - u.z; const d = Math.hypot(dx, dz), st = RB.RNG * rngK * 0.72; stop = st; aim = t; if (d < st) { dx = dz = 0; } }
      else if (u.tp >= 0) { const q = R.P[u.tp]; dx = q.x - u.x; dz = q.z - u.z; stop = RB.RP * 0.45; }
      else { dx = u.tx - u.x; dz = u.tz - u.z; }
    }
    const d = Math.hypot(dx, dz);
    if (u.mode === "rep") spd *= 0.45; else if (u.mode === "def" || u.mode === "hold") spd *= 0.8;
    if (u.mode === "move" && d < stop) { u.mode = "hold"; }
    let want = u.yaw, tsp = 0;
    if (d > stop) { want = Math.atan2(dx, dz); const da = wrapA(want - u.yaw); tsp = spd * (0.3 + 0.7 * Math.max(0, Math.cos(da))); }
    else if (aim) { want = Math.atan2(aim.x - u.x, aim.z - u.z) + PI / 2.6; }
    else if (u.fg >= 0 && u.fgT > 0 && U[u.fg] && !U[u.fg].dead) { want = Math.atan2(U[u.fg].x - u.x, U[u.fg].z - u.z) + PI / 2.6; }
    const turn = u.flag ? 0.55 : 0.95, dy = wrapA(want - u.yaw), pr = u.yaw; u.yaw = wrapA(u.yaw + clamp(dy, -turn * dt, turn * dt)); u.yr = ((u.yaw - pr + 3 * PI) % (2 * PI) - PI) / Math.max(dt, 1e-3);
    u.sp += (tsp - u.sp) * Math.min(1, dt * 1.5);
    u.x += Math.sin(u.yaw) * u.sp * dt; u.z += Math.cos(u.yaw) * u.sp * dt;
  }
  // 겹침 밀어내기 · 경계
  for (let i = 0; i < U.length; i++) { const a = U[i]; if (a.dead) continue; for (let j = i + 1; j < U.length; j++) { const b = U[j]; if (b.dead) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), need = (a.flag || b.flag ? 20 : 14); if (d < need && d > 1e-3) { const k = ((need - d) / d) * 0.5 * Math.min(1, dt * 3); a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } } }
  const BX = RB.W / 2 - 8, BZ = RB.D / 2 - 8; for (const u of U) if (!u.dead) { u.x = clamp(u.x, -BX, BX); u.z = clamp(u.z, -BZ, BZ); }
  // 교전: 함대마다 하나를 겨눈다 (명령한 표적이 사거리 안이면 그쪽 · 아니면 가장 가까운 적)
  const dmgIn = new Float32Array(U.length), ho = S.own === 1 ? 1 : S.own === -1 ? -1 : 0;
  for (const u of U) {
    u.eng = Math.max(0, u.eng - dt); u.fgT = Math.max(0, u.fgT - dt); if (u.dead || u.wp > 0) continue;
    let b = null; const rng = RB.RNG * rngK;
    const t = u.mode === "atk" ? rbTar(R, u) : null;
    if (t && Math.hypot(t.x - u.x, t.z - u.z) < rng * 1.12 && t.wp <= 0) b = t;
    else { let bd = rng; for (const e of U) if (!e.dead && e.side !== u.side && e.wp <= 0) { const d = Math.hypot(e.x - u.x, e.z - u.z); if (d < bd) { bd = d; b = e; } } }
    if (!b) { u.fg = -1; continue; }
    const was = u.fg; u.fg = b.id; u.fgT = 0.7; u.eng = 6; b.eng = 6;
    if (!R.sq && !u.side && u.sq && u.mode === "atk" && was < 0 && R.sqT !== R.turn && b.side) { R.sq = { uid: u.id, eid: b.id, st: "ask" }; R.sqT = R.turn; rev(R, { t: "sq", u: u.id, e: b.id }); rlg(R, `${u.name} 교전 개시 — 출격 선택`, "n"); }
    const el = 1 + clamp((rbHeight(R, u.x, u.z) - rbHeight(R, b.x, b.z)) / (amp * 1.2), -0.5, 0.5) * 0.5;
    const hold = (b.side === 1 ? ho === -1 : ho === 1) ? M.def || 1 : 1;
    const d = RB.KDR * rbPw(u) * (RBF[u.mode] || 1) * (M.atk || 1) * (X.dout || 1) * (X.din || 1) * (X.rate || 1) * el * (b.mode === "def" ? 0.72 : 1) * hold * (u.side ? K.agg : SK(T, "raid") ? 1.1 : 1);
    dmgIn[b.id] += (d * dts) / b.pw; b.by = u.id;
  }
  for (const u of U) if (!u.dead && dmgIn[u.id] > 0) { u.hp -= dmgIn[u.id]; if (u.hp <= 0.02) rbKill(T, R, u, R.U[u.by]); }
  // 수리 · 지형 회복
  for (const u of U) {
    if (u.dead) continue; let g = (X.regen || 0) * dts;
    if (u.mode === "rep") g += 0.012 * dts * (u.eng > 0 ? 0.4 : 1) * (M.reg || 1) * (R.P.some((q) => q.own === (u.side ? -1 : 1) && Math.hypot(q.x - u.x, q.z - u.z) < RB.RP) ? 1.7 : 1);
    else if (!u.eng && u.hp < 1) g += REGEN * 0.4 * (M.reg || 1) * dts * (u.side ? 0 : (SK(T, "wall") ? 1.5 : 1));
    if (g) u.hp = clamp(u.hp + g, 0.02, 1);
  }
  // 거점
  let held = [0, 0];
  for (const q of R.P) {
    let a = 0, b = 0; for (const u of U) if (!u.dead && u.wp <= 0 && Math.hypot(u.x - q.x, u.z - q.z) < RB.RP) { const w = rbPw(u) * (u.mode === "rep" ? 0.5 : u.mode === "def" ? 1.25 : 1); if (u.side) b += w; else a += w; }
    let d = 0; if (a > 0 && b > 0) d = ((a - b) / (a + b)) * (100 / 20) * dts; else if (a > 0) d = Math.min(1.3, a) * (100 / 26) * dts; else if (b > 0) d = -Math.min(1.3, b) * (100 / 26) * dts;
    if (q.base && d * (q.base === 1 ? -1 : 1) > 0) d *= 0.7;
    q.c = clamp(q.c + d, -100, 100); q.hot = a > 0 && b > 0 ? 1 : 0;
    const was = q.own, own = q.c >= OWN_AT ? 1 : q.c <= -OWN_AT ? -1 : (was === 1 && q.c < 0) || (was === -1 && q.c > 0) ? 0 : was;
    if (own !== was) { q.own = own; if (own === 1 && !q.base) T.pts++; rev(R, { t: "pt", i: q.i, own }); rlg(R, own === 1 ? `${q.name} 점령` : own === -1 ? `적이 ${q.name} 점령` : `${q.name} 교착`, own === 1 ? "g" : "b"); }
    if (q.own === 1) held[0]++; else if (q.own === -1) held[1]++;
  }
  const gk = 0.55 / R.P.length; R.g[0] = Math.min(100, R.g[0] + held[0] * gk * dts); R.g[1] = Math.min(100, R.g[1] + held[1] * gk * dts);
  if ((R.visT -= dt) <= 0) { R.visT = 0.3; rbVision(T, R); }
  // 승패
  const aA = U.filter((u) => !u.dead && !u.side).length + R.rq[0].length, aE = U.filter((u) => !u.dead && u.side).length + R.rq[1].length;
  let over = null;
  if (!aE) over = { res: "win", why: "wipe" }; else if (!aA) over = { res: "lose", why: "wipe" };
  else if (R.obj === "base" && R.P[1].own === 1) over = { res: "win", why: "base" };
  else if (R.obj === "base" && R.P[0].own === -1) over = { res: "lose", why: "base" };
  else if (R.obj === "ace") { const fe = U.find((u) => u.side && u.flag), fa = U.find((u) => !u.side && u.flag); if (fe && fe.dead) over = { res: "win", why: "ace" }; else if (fa && fa.dead) over = { res: "lose", why: "ace" }; }
  if (!over && R.g[0] >= 100) over = { res: "win", why: "time" }; else if (!over && R.g[1] >= 100) over = { res: "lose", why: "time" };
  if (!over && R.t >= R.dur) { const pa = U.reduce((a, u) => a + (!u.dead && !u.side ? rbPw(u) : 0), 0), pe = U.reduce((a, u) => a + (!u.dead && u.side ? rbPw(u) : 0), 0), d = R.g[0] - R.g[1]; over = { res: d > 3 || (Math.abs(d) <= 3 && pa >= pe) ? "win" : "lose", why: "time" }; }
  if (over) { R.over = over; R.pend = {}; rlg(R, over.res === "win" ? "작전 성공" : "작전 실패", over.res === "win" ? "g" : "b"); rev(R, { t: "end", res: over.res }); }
}
// 지역 전투를 마친다. forced = "abort"(철수). 돌려주는 값 = { res, why, s, obj, own0, own1, dc, kills, lost, t }
export function rbFinish(st, forced = "") {
  const T = st.th, R = T && T.rb; if (!R) return null;
  const res = forced || (R.over ? R.over.res : "abort"), S = T.S[R.s], c0 = S.c, own0 = S.own;
  for (const u of R.U) {
    if (u.fid < 0) { if (u.dead && u.side) T.kills++; continue; }
    const f = T.F[u.fid]; if (!f) continue; f.rb = 0;
    if (f.dead) continue;
    if (u.dead) hitFleet(T, f, 2); else f.str = clamp(u.hp, 0.06, 1);
  }
  for (const f of T.F) f.rb = 0;
  T.rb = null;
  if (!T.over) {
    const away = (side) => { for (const f of T.F) if (!f.dead && f.side === side && f.at === S.i && f.to < 0) { const nb = S.nb.slice().sort((a, b) => (T.S[b].own === (side ? -1 : 1)) - (T.S[a].own === (side ? -1 : 1)) || forces(T, a)[side ? 1 : 0] - forces(T, b)[side ? 1 : 0]); if (nb.length) { f.at = nb[0]; f.tk = 4; } } };
    if (res === "win") { away(1); addControl(T, S.i, 400); T.swon++; st.stats.swon++; goalTick(T); }
    else if (res === "lose") { away(0); addControl(T, S.i, -26); T.rbCd = Math.max(T.rbCd, T.t + RB_CD[0]); }
    else { addControl(T, S.i, -8); T.rbCd = Math.max(T.rbCd, T.t + RB_CD[1]); }
  }
  return { res, why: R.over ? R.over.why : "abort", s: R.s, obj: R.obj, own0, own1: S.own, dc: Math.round(S.c - c0), kills: R.kills, lost: R.lost, t: Math.round(R.t) };
}

// ── 전역 끝 정산 ──
// 돌려주는 값 = { p, win, why, took(점령), over("" | "win" | "lose"), sec: [아군, 적], goals(이번에 달성한 수), goalList, tiers: [새로 넘은 단계 포인트…], card(새 카드), lives }
export function finishTheater(st) {
  const T = st.th; if (!T || !T.over || T.closed) return null;
  T.closed = 1; goalTick(T);
  const p = T.p, win = T.over.win, sec = count(T), got = T.goals.filter((g) => g.ok).length, tiers = [];
  st.goals += got;
  while (st.tier < GOAL_TIERS.length && st.goals >= GOAL_TIERS[st.tier][0]) tiers.push(GOAL_TIERS[st.tier++][1]);
  let card = null;
  if (win) { st.done[p] = 1; st.stats.won++; if (st.deck.length < DECK_MAX) { const o = { seed: T.seed ^ 0x51ed }; card = wpick(o, CKEYS, CKEYS.map((k) => [5, 3, 2][CARDS[k].rar])); st.deck.push(card); } if (conquered(st) === 7) st.over = "win"; }
  else { st.lives--; st.stats.lost++; st.tries[p]++; if (st.lives <= 0) st.over = "lose"; }
  const rep = { p, win, why: T.over.why, took: win, over: st.over, sec, goals: got, goalList: T.goals.map((g) => ({ k: g.k, n: g.n, ok: g.ok })), tiers, card, lives: st.lives, t: Math.round(T.t), swon: T.swon };
  st.at = -1; st.th = null;
  return rep;
}
// 시험·봇용: 전략을 고르고 끝까지 돌린다. bot(T) 를 주면 1초마다 부른다
export function runToEnd(st, bot, dt = 0.5) { const T = st.th; if (!T.strat) choose(st, T.strats[0]); let acc = 0; while (!T.over) { step(T, dt); if (T.rb) rbStep(T, dt); T.ev.length = 0; if (bot && (acc += dt) >= 1) { acc = 0; bot(T); } } }
