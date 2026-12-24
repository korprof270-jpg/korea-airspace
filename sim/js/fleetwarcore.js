// 함대전 (미션 모드 "fleetwar") — 규칙과 전투 계산만 둔다. 화면·3D 와 무관 (fleetwarui.js · fleetwarmap.js · fleetwarholo.js · modes/fleetwar.js · tools/dev/fleetwar-bot.mjs 가 쓴다)
//  · 태양계 행성 7개를 하나씩 점령한다 (열린 행성 = 점령하지 않은 행성 가운데 안쪽 두 곳 · 바깥일수록 적이 세다). 행성마다 이야기가 이어진다(STORY: 보급 → 중계 → 조선소 → 광산 → 사령관 추적 → 근위 연대 → 본체)
//  · 행성 하나 = 궤도 전황(orbit, 구역 5~7개의 그래프). 구역마다 아군/적 병력·우세 게이지가 시간에 따라 자동으로 흐른다 (orbitStep). 구역 승패가 이웃 구역에 번진다
//    아군 기지 구역이 적에게 넘어가면 패배, 적 핵심 구역(기함/요새)을 함락하거나 모든 구역을 장악하면 행성 정복. 핵심 구역은 이웃 구역을 먼저 장악해야 들어갈 수 있다
//  · 구역에 들어가면 초대규모 함대전(B: 양 진영 대형함 수십 척 + 전투기 수백 기). 플레이어는 FPV 드론으로 직접 싸운다(modes/fleetwar.js). 함선 약점(포탑·엔진·실드 발생기·함교) 파괴가 격침에 보태진다
//    구역 전투는 시나리오(SCEN)대로 2~4단계로 진행 — 지원 함대 워프·측면 매복·거대 기함 출현·아군 대함대 도착 같은 반전과, 제한 시간 안에 중계함/보급선/비컨/재머를 부수면 상황이 바뀌는 분기(타임어택)가 있다
//  · 아군 기함 주포 지원(집속 레이저): 표적을 지시하면 충전 → 발사. 구역당 1~3회
//  · 저장: records.fleetwar (v 19 — 예전 저장은 버린다). 전투는 화면에 들어와 있는 동안만 진행되고 저장하지 않는다(나가면 그 구역은 철수)
import { records, save } from "./config.js";

export const VER = 19;
export const DIFFS = [["easy", "쉬움"], ["normal", "보통"], ["mid", "중상"], ["hard", "어려움"]];
export const DEFAULT_DIFF = "mid";   // 난이도 선택 없음: 보통과 어려움 사이로 고정
export const PLANETS = [
  { name: "Mercury", km: 4879, r: 0.55 },
  { name: "Venus", km: 12104, r: 0.88 },
  { name: "Earth", km: 12756, r: 0.92 },
  { name: "Mars", km: 6792, r: 0.68 },
  { name: "Jupiter", km: 142984, r: 1.8 },
  { name: "Saturn", km: 120536, r: 1.45 },
  { name: "Neptune", km: 49528, r: 1.12 },
];
const PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
function rnd(o) { let t = (o.seed = (o.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function wpick(o, keys, w) { let s = 0; for (const x of w) s += x; let v = rnd(o) * s; for (let i = 0; i < keys.length; i++) if ((v -= w[i]) < 0) return keys[i]; return keys[keys.length - 1]; }
function shuffle(o, a) { for (let i = a.length - 1; i > 0; i--) { const j = (rnd(o) * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ── 전장과 함급 ──
//  ARENA = 전장 상자의 절반 크기(가로 x · 높이 y · 세로 z). 우리 편은 −x 쪽 · 적은 +x 쪽에서 시작한다
export const ARENA = { x: 5600, y: 1500, z: 3600 };
//  len 길이 · hp 선체 · sh 보호막 · v 최고 속도 · tr 최대 선회(rad/초) · lag 선회가 붙는 데 걸리는 시간(클수록 무겁다) · pw 전력 값
//  bm 주포(레이저: dmg 한 번 · rng 사거리 · chg 충전 초 · dur 쏘는 초) · tu 부포탑(dmg 한 발 · rng · cd 간격 · n 포탑 수) · ms 미사일(n 발 · dmg · cd · rng)
export const CL = {
  flag: { name: "기함", len: 250, hp: 2200, sh: 1500, v: 64, tr: 0.2, lag: 1.1, pw: 10, bm: { dmg: 560, rng: 2300, chg: 6, dur: 1.6 }, tu: { dmg: 12, rng: 1000, cd: 0.5, n: 6 }, ms: { n: 6, dmg: 70, cd: 12, rng: 2500 }, hang: 20 },
  bat: { name: "전함", len: 190, hp: 1500, sh: 900, v: 76, tr: 0.26, lag: 0.9, pw: 6, bm: { dmg: 360, rng: 2000, chg: 7, dur: 1.4 }, tu: { dmg: 10, rng: 900, cd: 0.55, n: 4 }, ms: { n: 4, dmg: 60, cd: 13, rng: 2200 }, hang: 14 },
  cru: { name: "순양함", len: 130, hp: 720, sh: 400, v: 108, tr: 0.4, lag: 0.7, pw: 3, bm: { dmg: 150, rng: 1700, chg: 6, dur: 1.2 }, tu: { dmg: 8, rng: 800, cd: 0.5, n: 3 }, ms: { n: 3, dmg: 50, cd: 12, rng: 1900 }, hang: 8 },
  des: { name: "구축함", len: 86, hp: 280, sh: 150, v: 150, tr: 0.7, lag: 0.45, pw: 1.2, bm: null, tu: { dmg: 6, rng: 700, cd: 0.45, n: 2 }, ms: { n: 3, dmg: 45, cd: 10, rng: 1600 }, hang: 3 },
  car: { name: "항모", len: 170, hp: 1000, sh: 560, v: 64, tr: 0.22, lag: 1.0, pw: 4, bm: null, tu: { dmg: 6, rng: 760, cd: 0.6, n: 3 }, ms: null, hang: 44 },
  sta: { name: "정거장", len: 360, hp: 7000, sh: 4000, v: 0, tr: 0, lag: 1, pw: 0, bm: { dmg: 380, rng: 2300, chg: 8, dur: 1.5 }, tu: { dmg: 10, rng: 1000, cd: 0.4, n: 8 }, ms: { n: 6, dmg: 60, cd: 11, rng: 2400 }, hang: 24 },
  fi: { name: "전투기", len: 16, hp: 32, sh: 0, v: 430, tr: 2.6, lag: 0.12, pw: 0.08 },
};
const HPK = 3.6;   // 함선 내구 배율 (전투가 몇 분 이어지게)
const HPC = { des: 0.5, cru: 0.72 };   // 작은 함선은 더 쉽게 가라앉는다: 전장 여기저기서 폭발이 이어지고 그만큼 증원이 채운다
const FI_DMG = 3.0, FI_RNG = 520, FI_CD = 0.11, FI_VS_CAP = 0.2, TU_VS_FI = 1.5;
export const CAPK = ["flag", "bat", "cru", "des", "car"];   // 대형함(전력에 센다)

// ── 난이도 · 수치 ──
//  n 적 전력 배율 · lives 지휘력 · agg 적 공세 · tac 적 판단 간격 배율 · iq 적 판단의 오차(작을수록 정확) · fnt 양동 빈도 · rep 계획 다시 짜는 간격 배율 · gat 집결 때 이만큼 모이면 출발
const AK = { iq: 0.3, fnt: 0.4, rep: 1, gat: 0.7 };   // 아군 지휘관의 값
const DK = { easy: { n: 0.78, lives: 5, agg: 0.9, iq: 0.9, fnt: 0.1, rep: 1.4, gat: 0.4 }, normal: { n: 1.0, lives: 4, agg: 1, iq: 0.45, fnt: 0.5, rep: 1, gat: 0.65 }, mid: { n: 1.12, lives: 4, agg: 1.05, iq: 0.27, fnt: 0.6, rep: 0.9, gat: 0.7 }, hard: { n: 1.3, lives: 3, agg: 1.15, iq: 0.1, fnt: 0.8, rep: 0.75, gat: 0.8 } };
const FOE_K = [0.84, 0.9, 0.94, 0.96, 0.96, 0.98, 1.0];
export const durOf = (p) => 540 + p * 20;

// 적 지휘관 성향: dw = 난이도별 비중 · w = 계획 비중
export const FSTY = {
  rush: { name: "공세 집중", tip: "한 축으로 몰아치는 편", dw: { easy: 0.8, normal: 1.2, hard: 1.2 }, w: { assault: 4, raid: 1, flank: 1, defend: 0.5, mass: 1.5 } },
  spread: { name: "분산 견제", tip: "여러 곳을 동시에 흔드는 편", dw: { easy: 1.5, normal: 1, hard: 0.9 }, w: { assault: 1, raid: 4, flank: 1.5, defend: 1, mass: 0.5 } },
  ambush: { name: "우회 기습", tip: "빈틈을 돌아 후방을 노리는 편", dw: { easy: 0.5, normal: 1, hard: 1.3 }, w: { assault: 1, raid: 1.5, flank: 4, defend: 0.8, mass: 1 } },
  turtle: { name: "방어 우선", tip: "지키다가 역습하는 편", dw: { easy: 1.8, normal: 0.8, hard: 0.4 }, w: { assault: 1, raid: 1, flank: 0.7, defend: 4, mass: 2 } },
  mass: { name: "증원 집중", tip: "한꺼번에 모아 치는 편", dw: { easy: 0.6, normal: 1, hard: 1.2 }, w: { assault: 1.5, raid: 0.5, flank: 1, defend: 1, mass: 4 } },
};
export const aiOf = (diff) => { const { iq, fnt, rep, gat } = DK[diff] || DK.normal; return { iq, fnt, rep, gat }; };
export const FPLAN = { assault: "집중 공세", raid: "견제", flank: "우회", defend: "방어", mass: "집결" };

// ══════════════════════════════════════════════════════════════════════════
//  이야기 · 구역 · 시나리오
// ══════════════════════════════════════════════════════════════════════════
// 행성마다: why 왜 이 행성인가 · pro 브리핑 두 줄(c 지휘 · o 관제) · epi 정복 뒤 한 줄
export const STORY = [
  { why: "수성 집속기는 우리 함대의 주유소다. 그걸 뺏겼다.", pro: ["c|기름이 사흘치야. 주유소부터 되찾자.", "o|하늘이 온통 재건대 배예요."], epi: "주유소를 되찾았다. 이제 멀리 갈 수 있다." },
  { why: "금성 구름 속에 놈들 전화국이 숨어 있다.", pro: ["o|구름 밑에 놈들 전화국이 있어요.", "c|전화선부터 끊자. 서로 말 못 하게."], epi: "전화선이 끊겼다. 놈들은 이제 서로 딴소리를 한다." },
  { why: "달 뒤편, 우리 집 뒷마당에서 새 배가 나온다.", pro: ["c|뒷마당에 조선소라니. 부수러 가자.", "o|배 만드는 자리가 열두 개예요."], epi: "조선소가 멈췄다. 새 배는 더 안 나온다." },
  { why: "화성 위성 광산이 놈들 밥줄이다. 실어 나르는 길을 끊자.", pro: ["o|광산에서 쇳덩이를 계속 날라요.", "c|쌀이 떨어지면 밥도 못 짓지."], epi: "길이 막혔다. 놈들 공장도 손을 놨다." },
  { why: "명령을 내리던 놈이 목성에 있다. 쫓아간다.", pro: ["o|명령이 목성에서 나오고 있어요.", "c|폭풍 뒤에 숨었네. 끌어내자."], epi: "잡고 보니 심부름꾼이었다. 진짜는 해왕성에 있다." },
  { why: "토성 고리 뒤에 근위 연대가 버티고 있다. 마지막 문지기다.", pro: ["c|고리 뒤에 숨어 봤자 다 보여.", "o|여기만 넘으면 해왕성이에요."], epi: "문지기가 달아났다. 해왕성까지 길이 뚫렸다." },
  { why: "해왕성에서 오메가 2호기가 거의 다 됐다. 눈뜨기 전에 부순다.", pro: ["o|저게 오메가 2호기예요. 진짜 커요.", "c|눈뜨기 전에 끝내자. 전부 나간다."], epi: "오메가 2호기가 가라앉았다. 이제 아무도 명령하지 않는다." },
];
// 구역: [이름, 지형(fwzones 틀), 시나리오, 한 줄 브리핑]. 맨 앞 = 아군 기지 · 맨 뒤 = 적 핵심
const ZN = [
  [["수성 저궤도 방어선", "open", "ambush", "아군 기지 앞. 적 정찰대가 붙었다"], ["일몰선 정박지", "shade", "relay", "그늘에서 신호를 돌리는 중계함"], ["집속기 외곽", "glare", "escort", "보급 항모를 집속기까지 호위"], ["태양 집속기 허브", "dock", "jammer", "재머가 아군 포격을 막고 있다"], ["적 전초 기함", "hq", "hunt", "전초 함대 기함이 허브를 쥐고 있다"]],
  [["금성 구름 방어선", "acid", "recon", "구름 속 적 동향부터 정찰한다"], ["구름 아래 중계대", "storm", "relay", "중계 위성을 지키는 전대"], ["열풍 항로", "heat", "supply", "적 보급선이 지나는 항로"], ["중계 위성군", "relay", "beacon", "워프 비컨이 증원을 부른다"], ["중계 모함", "hq", "giant", "중계 모함에 거대 기함이 숨었다"]],
  [["지구 저궤도 방어선", "open", "reversal", "앞마당이다. 지원이 몰려온다"], ["달 뒤편 그늘", "shade", "flank", "그늘 속에 매복한 전대"], ["라그랑주 정박지", "lane", "escort", "수송 항모를 지켜 정박지로"], ["소행성 잔해대", "debris", "supply", "잔해 속 적 보급선"], ["달 뒤 건조대", "dock", "siege", "건조대 방어 요새"], ["신조 기함 건조대", "hq", "hunt", "갓 나온 기함이 건조대를 지킨다"]],
  [["화성 저궤도 방어선", "open", "beacon", "적 비컨이 증원 경로를 연다"], ["포보스 광산", "mine", "jammer", "광산 재머가 포격을 막는다"], ["데이모스 잔해", "rock", "relay", "잔해 사이 중계함"], ["먼지 폭풍대", "dust", "flank", "폭풍 속 측면 매복"], ["광석 호송로", "lane", "supply", "원료 호송선을 끊는다"], ["광산 요새", "hq", "siege", "광산을 지키는 요새"]],
  [["목성 궤도 방어선", "open", "escort", "정찰 항모를 안전하게 들인다"], ["이오 화산 그늘", "heat", "beacon", "화산 그늘의 워프 비컨"], ["에우로파 얼음대", "ice", "jammer", "얼음 사이 재머함"], ["대적점 폭풍", "storm", "recon", "폭풍 속 신호점을 찾는다"], ["가니메데 정박지", "dock", "giant", "정박지에 거대 기함 출현"], ["추적 대상 기함", "hq", "hunt", "명령을 내린 함대 기함"]],
  [["토성 궤도 방어선", "open", "jammer", "방어선에 재머가 깔렸다"], ["고리 안쪽 파편대", "ice", "flank", "고리 파편 속 매복"], ["고리 바깥 항로", "lane", "escort", "항모를 고리 밖으로 호위"], ["엔셀라두스 얼음", "ice", "relay", "얼음 위성의 중계함"], ["타이탄 구름", "acid", "ambush", "구름 속 소수 전대 기습"], ["고리 틈 요새", "well", "siege", "고리 틈에 박힌 요새"], ["근위 연대 기함", "hq", "reversal", "근위 연대 본진"]],
  [["해왕성 궤도 방어선", "open", "supply", "적 보급선을 먼저 끊는다"], ["트리톤 외곽", "ice", "beacon", "트리톤 뒤의 워프 비컨"], ["푸른 폭풍대", "storm", "ambush", "폭풍 속 기습"], ["암흑 파편대", "shade", "flank", "어둠 속 매복"], ["자기 우물", "magnet", "jammer", "자기장 재머"], ["오메가 2호기 선체", "well", "siege", "미완성 선체를 지키는 요새"], ["사령 기함 '심연'", "hq", "giant", "재건대 마지막 기함"]],
];
// 구역 그래프 (구역 수별)
const GRAPH = { 5: [[1, 2], [0, 3], [0, 3], [1, 2, 4], [3]], 6: [[1, 2], [0, 3], [0, 4], [1, 4, 5], [2, 3, 5], [3, 4]], 7: [[1, 2], [0, 3], [0, 4], [1, 4, 5], [2, 3, 5], [3, 4, 6], [5]] };
// 궤도 배치: 구역이 행성 주위의 실제 자리에 놓인다 — 저궤도(원형 궤도선 위) · 위성 뒤편/곁 · 라그랑주점 L1~L5(행성-위성, 행성-태양 기준) · 고리 평면
//  sun: 태양 방향(도, xz 평면 · 0=오른쪽 · 90=화면 앞쪽). moons: n 이름 · a 궤도 반지름 · ph 처음 각도(도) · sp 각속도(rad/s) · sz 크기 · col 빛깔
//  zones: ["orb", 반지름, 각도] 원궤도 · ["moon", 위성, 바깥으로, 옆으로] 위성 곁 · ["L", 위성, 1~5] 라그랑주점 · ["sun", 거리] 태양 쪽(+)/반대쪽(−) 라그랑주점 · ["ring", 반지름, 각도] 고리 위
//  rings: 그릴 궤도선 반지름 ([반지름, 위성 번호 또는 -1]) — 구역 자리에 쓰이는 궤도는 자동으로 그린다
export const ORBIT = [
  { sun: -10, moons: [], zones: [["orb", 3.2, 175], ["orb", 4.5, 286.5], ["orb", 4.5, 238.5], ["sun", 4.1], ["sun", 7.9]] },
  { sun: -5, moons: [], zones: [["orb", 3.3, 175], ["orb", 4.4, -669.3], ["orb", 3.6, -728], ["orb", 4.5, -482.1], ["sun", 7.5]] },
  { sun: 200, moons: [{ n: "달", a: 4.9, ph: -47, sp: 0.012, sz: 0.34, col: 0xb8b4aa }], zones: [["orb", 3.3, 175], ["moon", 0, 0.5, -3.2], ["L", 0, 1], ["L", 0, 5], ["L", 0, 2], ["moon", 0, -0.7, 3.4]] },
  { sun: 200, moons: [{ n: "포보스", a: 5.3, ph: 130, sp: 0.05, sz: 0.2, col: 0x8a7a6a }, { n: "데이모스", a: 4.4, ph: -19, sp: 0.022, sz: 0.17, col: 0x9a8c7c }], zones: [["orb", 3.4, 215], ["moon", 0, 0.4, 1], ["moon", 1, -0.1, -3.3], ["orb", 3.1, -4.6], ["orb", 7.4, -37.6], ["moon", 1, 1.2, 2.1]] },
  { sun: 200, moons: [{ n: "이오", a: 5, ph: 184, sp: 0.03, sz: 0.28, col: 0xd8c070 }, { n: "에우로파", a: 5.2, ph: 140, sp: 0.02, sz: 0.26, col: 0xd8d4c8 }, { n: "가니메데", a: 5.5, ph: -47, sp: 0.014, sz: 0.36, col: 0x9a948a }], zones: [["orb", 3.6, 170], ["moon", 0, 1, -1], ["moon", 1, -0.2, -3.1], ["orb", 7.3, -12.9], ["moon", 2, -1, 0.1], ["L", 2, 4]] },
  { sun: 200, moons: [{ n: "엔셀라두스", a: 4.5, ph: 317, sp: 0.025, sz: 0.18, col: 0xeef4ff }, { n: "타이탄", a: 5.2, ph: -120, sp: 0.012, sz: 0.34, col: 0xd8a860 }], zones: [["orb", 5.6, 175], ["ring", 3.5, 143], ["orb", 5, -258.3], ["moon", 0, 1.8, 0.6], ["moon", 1, -0.6, 1.4], ["ring", 3.9, -140.9], ["L", 1, 4]] },
  { sun: 200, moons: [{ n: "트리톤", a: 5, ph: 31, sp: -0.016, sz: 0.3, col: 0xe6d8d0 }], zones: [["orb", 3.3, 175], ["moon", 0, 0.3, -3.2], ["orb", 7.4, 138], ["orb", 4.5, 111.6], ["L", 0, 5], ["L", 0, 2], ["moon", 0, -1.1, 2.4]] },
];
const KOR = ["수성", "금성", "지구", "화성", "목성", "토성", "해왕성"];
// 구역 자리를 한 줄로 (구역 이름표 · 위성 이름표 옆에 작게)
export function zoneTag(p, i) {
  const O = ORBIT[p], z = O.zones[i], mn = (m) => O.moons[m].n;
  if (z[0] === "orb") return z[1] < 4 ? "저궤도" : z[1] < 6 ? "중궤도" : "고궤도";
  if (z[0] === "ring") return "고리 위";
  if (z[0] === "moon") return z[2] > 0.5 ? `${mn(z[1])} 뒤편` : `${mn(z[1])} 곁`;
  if (z[0] === "L") return `${KOR[p]}–${mn(z[1])} L${z[2]}`;
  return z[1] < 0 ? "태양 반대 L2" : z[1] < 6 ? "태양 쪽 L1" : "태양 쪽 외곽";
}
const D2R = Math.PI / 180;
const _kw = (r) => 0.002 * Math.pow(3.2 / r, 1.5);   // 궤도 각속도(rad/s): 안쪽이 빠르다
// 위성 m 의 자리 (t 초)
export function moonPos(p, m, t = 0, o = [0, 0, 0]) { const M = ORBIT[p].moons[m], a = M.ph * D2R + M.sp * t; o[0] = Math.cos(a) * M.a; o[1] = 0; o[2] = Math.sin(a) * M.a; return o; }
export function zonePos(p, i, t = 0, o = [0, 0, 0]) {
  const O = ORBIT[p], [k, a, b, c] = O.zones[i];
  if (k === "orb" || k === "ring") { const ang = b * D2R + _kw(a) * t; o[0] = Math.cos(ang) * a; o[1] = 0; o[2] = Math.sin(ang) * a; return o; }
  if (k === "sun") { const sa = O.sun * D2R; o[0] = Math.cos(sa) * a; o[1] = 0; o[2] = Math.sin(sa) * a; return o; }
  const M = moonPos(p, a, t, [0, 0, 0]), len = Math.hypot(M[0], M[2]), ux = M[0] / len, uz = M[2] / len;
  if (k === "moon") { o[0] = M[0] + ux * b - uz * c; o[1] = 0; o[2] = M[2] + uz * b + ux * c; return o; }
  // L
  if (b === 1) { o[0] = M[0] * 0.68; o[2] = M[2] * 0.68; } else if (b === 2) { o[0] = M[0] * 1.3; o[2] = M[2] * 1.3; } else if (b === 3) { o[0] = -M[0]; o[2] = -M[2]; }
  else { const r = (b === 4 ? 60 : -60) * D2R, cs = Math.cos(r), sn = Math.sin(r); o[0] = M[0] * cs - M[2] * sn; o[2] = M[0] * sn + M[2] * cs; }
  o[1] = 0; return o;
}
const _zc = [];
export const zonesOf = (p) => _zc[p] || (_zc[p] = ZN[p].map(([name, k, scen, brief], i, a) => ({ i, name, k, scen, brief, adj: GRAPH[a.length][i], pos: zonePos(p, i), core: i === a.length - 1, home: i === 0 })));

// ── 시나리오: 구역 전투의 단계 ──
//  ph(종류, 수, 옵션): air 적 전투기 격추 · tur 적 함선 포탑 파괴 · gen 표적함 실드 발생기 파괴 · eng 표적함 엔진 파괴 · sink 표시된 함선 격침(ref) · esc 수송 항모 호위(초) · pts 신호점 통과 · sur 버티기(초)
//  옵션: op 작전명 · say 하달 한 줄 · tl 제한 시간(타임어택) · ref 표적 · on 단계 시작 사건 · ok/no 타임어택 성공/실패 사건
//  사건: { e: "warp", sd, size: mid|big, far, flank, delay, tag, alert } · { e: "cut" } · { e: "ally", size, delay, alert } · { e: "giant", delay, alert } · { e: "cn", v } · { e: "noRe" } · { e: "rep" } · { e: "say", t }
const ph = (k, n, o = {}) => Object.assign({ k, n }, o);
export const SCEN = {
  ambush: { name: "기습과 지원", tg: "cru", ph: () => [
    ph("air", 60, { say: "c|몇 척 안 돼. 전투기부터 치우자." }),
    ph("tur", 4, { say: "o|포대부터요. 친구들 부를지도 몰라요.", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 16, tag: "sup", alert: "적 지원 함대 워프 감지" }] }),
    ph("sur", 45, { op: "지원 함대 대응", say: "c|떼로 온다! 이 악물고 버텨.", on: [{ e: "ally", size: "big", delay: 36, alert: "아군 대함대 도착 예정" }] }),
    ph("sink", 1, { ref: "tg", say: "c|자, 이제 저 큰 배다." })] },
  relay: { name: "중계함 차단", tg: "cru", ph: () => [
    ph("air", 30, { say: "c|중계함 앞 날파리부터 치워." }),
    ph("sink", 1, { ref: "relay", tl: 150, op: "중계함 격파", say: "o|저 배가 전화하고 있어요. 빨리 끊어요!", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 142, tag: "sup", alert: "150초 안에 중계 차단" }],
      ok: [{ e: "cut" }, { e: "say", t: "o|끊었어요! 아무도 안 와요." }], no: [{ e: "say", t: "c|통화가 끝나 버렸네. 떼로 온다." }] }),
    ph("tur", 4, { say: "o|큰 배 이빨부터 뽑아요." }),
    ph("sink", 1, { ref: "tg" })] },
  supply: { name: "보급선 차단", tg: "bat", ph: () => [
    ph("air", 60, { say: "c|보급선 경호원부터 치워." }),
    ph("sink", 1, { ref: "supply", tl: 160, op: "보급 항모 격침", say: "o|저 배가 놈들 정비소예요. 부숴요!",
      ok: [{ e: "noRe" }, { e: "say", t: "o|정비소 문 닫았어요. 이제 못 고쳐요." }], no: [{ e: "rep" }, { e: "warp", sd: 1, size: "mid", far: 1, delay: 4, alert: "적 보급 증원 도착" }, { e: "say", t: "c|늦었어. 놈들 다시 쌩쌩해진다." }] }),
    ph("gen", 1, { say: "o|등에 파란 거 보여요? 거길 쏴요." }),
    ph("sink", 1, { ref: "tg" })] },
  jammer: { name: "재머 파괴", tg: "bat", ph: () => [
    ph("air", 60, { say: "c|시끄러운 배가 있네. 주변부터 치워." }),
    ph("sink", 1, { ref: "jam", op: "재머함 격파", say: "o|잡음 때문에 주포를 못 쏴요.", ok: [{ e: "cn", v: 1 }, { e: "say", t: "o|조용해졌어요! 이제 주포 쏠게요." }] }),
    ph("eng", 1, { say: "o|꽁무니 불꽃부터 꺼요. 못 도망가게." }),
    ph("sink", 1, { ref: "tg", say: "c|주포 불러. 저놈한테 한 방 먹이자." })] },
  beacon: { name: "비컨 차단", tg: "cru", ph: () => [
    ph("air", 60, { say: "c|비컨 앞부터 치우자." }),
    ph("sink", 1, { ref: "bcn", tl: 150, op: "워프 비컨 파괴", say: "o|비컨이 등대처럼 친구들을 불러요.", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 142, tag: "sup", alert: "150초 안에 비컨 파괴" }],
      ok: [{ e: "cut" }, { e: "say", t: "o|등대 꺼졌어요. 이제 길 잃었을걸요." }], no: [{ e: "say", t: "c|길이 났다. 손님 더 온다." }] }),
    ph("gen", 1, { say: "o|큰 배 등에 파란 거, 거기예요." }),
    ph("sink", 1, { ref: "tg" })] },
  escort: { name: "항모 호위", tg: "cru", ph: () => [
    ph("esc", 70, { op: "수송 항모 호위", say: "c|저 항모 잃으면 우린 걸어가야 돼.", ok: [{ e: "ally", size: "mid", delay: 2, alert: "아군 증원 도착" }], on: [{ e: "warp", sd: 1, size: "mid", far: 0, flank: 1, delay: 20, alert: "적 요격대 접근" }] }),
    ph("air", 40, { say: "o|우리 애들 나와요. 길 좀 터 줘요." }),
    ph("sink", 1, { ref: "tg" })] },
  flank: { name: "측면 매복", tg: "bat", ph: () => [
    ph("air", 60, { say: "c|눈앞에 있는 놈부터." }),
    ph("tur", 4, { say: "o|포대부터요. 옆이 좀 찜찜해요.", on: [{ e: "warp", sd: 1, size: "mid", far: 0, flank: 1, delay: 12, alert: "측면 매복 감지" }] }),
    ph("gen", 1, { op: "방어막 해제", say: "c|옆구리 맞았네. 그래도 큰 배부터." }),
    ph("sink", 1, { ref: "tg" })] },
  giant: { name: "거대 기함 출현", tg: "flag", ph: () => [
    ph("air", 60, { say: "c|기함 경호원부터 떼어 내." }),
    ph("gen", 1, { say: "o|기함 등에 파란 거, 그게 방패예요." }),
    ph("eng", 1, { say: "c|꽁무니를 쏴. 다리부터 묶자.", on: [{ e: "giant", delay: 8, alert: "거대 기함 워프 감지" }] }),
    ph("sink", 1, { ref: "tg", say: "c|산이 하나 왔네. 주포 불러." })] },
  recon: { name: "정찰과 반전", tg: "cru", ph: () => [
    ph("pts", 3, { op: "신호점 정찰", say: "o|세 군데만 슥 훑고 와요. 몰래요." }),
    ph("air", 60, { say: "c|들켰네. 쫓아오는 놈부터 떨궈.", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 12, alert: "적 대함대 워프 감지" }] }),
    ph("sink", 1, { ref: "tg", say: "c|겁먹지 마. 큰 배만 보고 가.", on: [{ e: "ally", size: "big", delay: 20, alert: "아군 대함대 도착 예정" }] })] },
  reversal: { name: "열세 뒤집기", tg: "bat", ph: () => [
    ph("air", 60, { say: "c|쪽수로 밀리네. 머릿수부터 줄이자." }),
    ph("sur", 50, { op: "아군 도착까지 버티기", say: "o|우리 편 다 오고 있어요. 조금만요!", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 5, alert: "적 대함대 워프 감지" }, { e: "ally", size: "big", delay: 36, alert: "아군 대함대 도착 예정" }] }),
    ph("sink", 1, { ref: "tg", say: "c|이제 우리 차례다. 밀어." })] },
  hunt: { name: "기함 사냥", tg: "flag", ph: () => [
    ph("air", 40, { say: "c|기함 앞 날파리부터 치워." }),
    ph("gen", 1, { say: "o|기함 등에 파란 거, 그게 방패예요." }),
    ph("eng", 1, { say: "c|꽁무니 불꽃을 꺼. 못 도망가게." }),
    ph("sink", 1, { ref: "tg", say: "c|이제 기함이다. 주포도 아끼지 마." })] },
  siege: { name: "요새 공성", tg: "sta", ph: () => [
    ph("air", 40, { say: "c|요새 앞 벌떼부터 치우자." }),
    ph("tur", 6, { say: "o|요새 이빨부터 하나씩 뽑아요.", on: [{ e: "warp", sd: 1, size: "mid", far: 1, delay: 18, alert: "요새 수비대 워프 감지" }] }),
    ph("gen", 1, { say: "c|방패를 깨자. 파란 장치야." }),
    ph("sink", 1, { ref: "tg", say: "c|저 덩어리를 무너뜨리자. 주포 불러." })] },
};
export const PHT = {
  front: ["전선 돌파", "좌 · 중 · 우 전선을 끝까지 밀어낸다"],
  air: ["제공권 확보", "적 전투기 {n}기 격추"], tur: ["방어망 제거", "적 함선의 포대 {n}곳 침묵"], gen: ["방어막 해제", "표적함 등의 푸른 장치를 타격"], eng: ["기동 봉쇄", "표적함 후미의 추진 불꽃을 타격"],
  sink: ["표적 격침", "표시된 함선 격침"], esc: ["수송 항모 호위", "항모를 {n}초 지켜라"], pts: ["신호점 정찰", "신호점 {n}곳 통과"], sur: ["버티기", "{n}초 버텨라"],
};
export const REFN = { tg: "표적함", relay: "중계함", supply: "보급 항모", jam: "재머함", bcn: "비컨함" };
export const SCEN_KEYS = Object.keys(SCEN);

// ── 저장 ──
export function load() { const s = records.fleetwar; return s && s.v === VER ? s : null; }
export function store(s) { records.fleetwar = s; save(); }
export function clear() { delete records.fleetwar; save(); }
export function newState(diff = DEFAULT_DIFF, seed = (Math.random() * 2 ** 31) | 0) {
  const st = { v: VER, diff: DK[diff] ? diff : DEFAULT_DIFF, seed, lives: 0, done: [0, 0, 0, 0, 0, 0, 0], tries: [0, 0, 0, 0, 0, 0, 0], at: -1, orb: null, stats: { won: 0, lost: 0 }, over: "", paid: 0, part: 0 };
  st.lives = DK[st.diff].lives;
  return st;
}
export const maxLives = (st) => DK[st.diff].lives;
export const conquered = (st) => st.done.reduce((a, b) => a + b, 0);
// 열린 행성: 점령하지 않은 행성 가운데 안쪽 두 곳
export function isOpen(st, i) { if (st.done[i] || st.over) return false; let n = 0; for (let j = 0; j < i; j++) if (!st.done[j]) n++; return n < 2; }

// ══════════════════════════════════════════════════════════════════════════
//  궤도 전황 (orbit): 행성 하나의 구역 그래프. 1초마다 한 칸씩 흐른다
//  구역 z: a 아군 병력 · e 적 병력 · c 우세 게이지(−100 적 … +100 아군) · own 주인(1 아군 · −1 적 · 0 교착)
// ══════════════════════════════════════════════════════════════════════════
export function newOrbit(st, p) {
  const K = DK[st.diff] || DK.mid, o = { seed: (st.seed ^ Math.imul(p + 1, 0x9e3779b1) ^ Math.imul(st.tries[p] + 1, 0x85ebca6b)) | 0 };
  const Zd = zonesOf(p), Pk = (0.9 + 0.13 * p) * K.n;
  const O = { p, seed: o.seed, diff: st.diff, t: 0, acc: 0, mv: 0, Pk, agg: K.agg, Z: [], over: null, ev: [], in: -1, zw: 0, zl: 0, rs: o.seed };
  Zd.forEach((d, i) => {
    const near = Zd[0].adj.includes(i);
    const z = { i, a: 0, e: 0, c: 0, own: 0, hot: 0, fought: 0 };
    if (d.home) { z.a = 14; z.c = 100; z.own = 1; } else if (d.core) { z.e = 15 * Pk; z.c = -100; z.own = -1; } else { z.a = near ? 4 : 1.5; z.e = (near ? 3.2 : 5) * Pk * (0.85 + rnd(o) * 0.3); z.c = 100 * (z.a - z.e) / (z.a + z.e); z.own = z.c > 55 ? 1 : z.c < -55 ? -1 : 0; }
    O.Z.push(z);
  });
  return O;
}
export function enter(st, p) {
  if (!isOpen(st, p)) return "아직 갈 수 없습니다";
  st.at = p; if (!st.orb || st.orb.p !== p) st.orb = newOrbit(st, p);
  return "";
}
export function leave(st) { st.at = -1; st.orb = null; }
const gaugeOwn = (z) => (z.c >= 55 ? 1 : z.c <= -55 ? -1 : Math.abs(z.c) < 20 ? 0 : z.own);
export function orbitStep(O, dt, skip = -1) {
  if (O.over) return;
  O.t += dt; O.acc += dt;
  while (O.acc >= 1 && !O.over) { O.acc -= 1; tick(O, skip); }
}
function tick(O, skip) {
  const Zd = zonesOf(O.p), Z = O.Z, o = { get seed() { return O.rs; }, set seed(v) { O.rs = v; } };
  const lastOwn = Z.map((z) => z.own);
  for (const z of Z) {
    if (z.i === skip) continue;
    if (z.a > 0.05 && z.e > 0.05) { const da = Math.min(z.a, z.e * 0.032 * O.agg), de = Math.min(z.e, z.a * 0.034); z.a -= da; z.e -= de; z.hot = 1; } else z.hot = 0;
    const tot = z.a + z.e;
    if (tot > 0.05) z.c += (100 * (z.a - z.e) / tot - z.c) * 0.18;
    z.own = gaugeOwn(z);
  }
  const home = Z[0], core = Z[Z.length - 1];
  if (home.own === 1 && home.i !== skip) home.a = Math.min(26, home.a + 0.3);
  if (core.own === -1 && core.i !== skip) core.e = Math.min(30 * O.Pk, core.e + 0.36 * O.Pk * O.agg);
  for (const z of Z) if (z.i !== skip && !Zd[z.i].home && !Zd[z.i].core && z.own !== 0 && Zd[z.i].k !== "open") { if (z.own === 1) z.a = Math.min(12, z.a + 0.05); else z.e = Math.min(14 * O.Pk, z.e + 0.07 * O.Pk); }
  if (++O.mv % 9 === 0) {
    for (const side of [1, -1]) {
      for (const z of Z) {
        const f = side === 1 ? z.a : z.e; if (z.i === skip || f < 3.6) continue;
        if (side === -1 && rnd(o) > 0.62 * O.agg) continue;
        let best = -1, bs = -1e9;
        for (const j of Zd[z.i].adj) {
          const n = Z[j]; if (j === skip) continue;
          const mine = side === 1 ? n.a : n.e, foe = side === 1 ? n.e : n.a;
          let s = foe * 1.4 - mine * 0.5 + (n.own === side ? 0.5 : n.own === 0 ? 2.5 : 3.5) + rnd(o) * 1.5;
          if (n.own === side && foe < 0.5) s -= 6;
          if (s > bs) { bs = s; best = j; }
        }
        if (best < 0 || bs < 1.2) continue;
        const keep = (side === 1 && z.i === 0) ? 6 : (side === -1 && Zd[z.i].core) ? 7 * O.Pk : 2;
        const m = Math.min(f * 0.5, f - keep); if (m < 1) continue;
        if (side === 1) { z.a -= m; Z[best].a += m; } else { z.e -= m; Z[best].e += m; }
      }
    }
  }
  Z.forEach((z, i) => { if (z.own !== lastOwn[i] && i !== skip) O.ev.push({ t: "own", i, own: z.own, from: lastOwn[i] }); });
  judge(O);
}
function judge(O) {
  const Z = O.Z, home = Z[0], core = Z[Z.length - 1];
  if (home.own === -1 && home.c < -60) O.over = { win: false, why: "home" };
  else if (core.own === 1 && core.c > 60) O.over = { win: true, why: "core" };
  else if (Z.every((z) => z.own === 1)) O.over = { win: true, why: "all" };
}
// 들어갈 수 있는 구역인가. 돌려주는 값: "" 이면 가능, 아니면 이유
export function zoneBlock(O, i) {
  const Z = O.Z, z = Z[i], Zd = zonesOf(O.p);
  if (O.over) return "전황이 끝났습니다";
  if (z.own === 1 && z.e < 0.4) return "이미 장악한 구역입니다";
  if (!Zd[i].home && !Zd[i].adj.some((j) => Z[j].own === 1)) return "인접 구역을 먼저 장악해야 합니다";
  return "";
}
export const orbitPower = (O) => { let a = 0, e = 0; for (const z of O.Z) { a += z.a; e += z.e; } return [a, e]; };

// 구역 전투 결과를 궤도 전황에 반영한다. res: win | lose | abort
export function zoneResult(O, i, res, ratioA = 0.6) {
  const z = O.Z[i], Zd = zonesOf(O.p); z.fought++;
  if (res === "win") {
    z.e = 0; z.a = Math.max(z.a, 2.5 + 5 * Math.max(0.2, ratioA)); z.c = 100; z.own = 1; O.zw++;
    for (const j of Zd[i].adj) { const n = O.Z[j]; n.e = Math.max(0, n.e - 1.8); if (n.own !== 1) n.c += 18; }
    O.ev.push({ t: "won", i });
  } else {
    z.a *= 0.35; z.e += 1.8 * O.Pk; z.c = Math.min(z.c, -35); z.own = gaugeOwn(z); O.zl++;
    for (const j of Zd[i].adj) { const n = O.Z[j]; if (n.own === 1) n.a = Math.max(0, n.a - 1.2); }
  }
  O.in = -1; judge(O);
}
// 행성 하나 끝: 정산. 돌려주는 값 = { p, win, took, over, lives, t, zw, zl, why, epi }
export function finishOrbit(st, forced) {
  const O = st.orb; if (!O) return null;
  if (!O.over && forced) O.over = { win: false, why: forced };
  if (!O.over) return null;
  const p = O.p, win = O.over.win;
  if (win) { st.done[p] = 1; st.stats.won++; if (conquered(st) === 7) st.over = "win"; }
  else { st.lives--; st.stats.lost++; st.tries[p]++; if (st.lives <= 0) st.over = "lose"; }
  const rep = { p, win, took: win, over: st.over, why: O.over.why, lives: st.lives, t: Math.round(O.t), zw: O.zw, zl: O.zl, epi: win ? STORY[p].epi : "" };
  st.at = -1; st.orb = null;
  return rep;
}

// ══════════════════════════════════════════════════════════════════════════
//  전투 (B): 한 판. 시간은 step(B, dt) 로 흐른다
//  B.S 함선(대형함 · 정거장, id = 번호) · B.FI 전투기 · B.M 미사일 · B.F 함대 · B.me 우리 기함 · B.in 우리 기함의 조종 입력
//  B.ev 화면에 알릴 사건(B.wantEv 가 켜져 있을 때만 쌓는다)
// ══════════════════════════════════════════════════════════════════════════
// 함대 구성(함급 목록 · 첫째가 대장)
const TPL = [["flag", "cru", "des", "des"], ["bat", "bat", "cru"], ["cru", "cru", "cru", "des", "des"], ["car", "car", "des", "des"], ["cru", "cru", "des", "des", "des"]];
const FNAME = ["기함 함대", "전함 전대", "순양 전대", "항모 전단", "기동 전대"];
const WAVE = [["cru", "cru", "des", "des"], ["bat", "cru", "des"], ["car", "cru", "des", "des"], ["cru", "cru", "des"]];
const HOME = [[-3500, 0, 0], [3200, 0, 0]];   // 진영의 본진
const FPOS = [[0, 0, 0], [320, 80, -900], [320, -60, 900], [-420, 140, -1700], [-300, -120, 1700]];   // 본진 기준 함대 자리(앞 +x 쪽 기준, 적은 부호를 뒤집는다)
const STA = [[-4700, 0, 0], [4500, 0, 0]];
const fwd = (s, o) => { const c = Math.cos(s.pit); o.x = Math.sin(s.yaw) * c; o.y = Math.sin(s.pit); o.z = Math.cos(s.yaw) * c; return o; };
const _f = { x: 0, y: 0, z: 0 }, _g = { x: 0, y: 0, z: 0 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function mkShip(B, side, k, fl, x, y, z, yaw) {
  const C = CL[k], hk = HPK * (HPC[k] || 1), s = { id: B.S.length, side, k, fl, x, y, z, yaw, pit: 0, rol: 0, sp: C.v * 0.35, yr: 0, pr: 0, hp: C.hp * hk, hpM: C.hp * hk, sh: C.sh * hk, shM: C.sh * hk, shT: 99, r: C.len * 0.5, dead: 0,
    tgt: -1, fT: rnd(B) * 0.6, fc: [], ff: [], bc: 0.2 + rnd(B) * 0.4, bT: 0, bt: -1, bx: 0, by: 0, bz: 0, tcd: rnd(B) * 0.5, mcd: 3 + rnd(B) * 8, fi: 0, fh: C.hang || 0, lcd: 0, rcd: 0, warp: 0, slot: [0, 0, 0], thr: 0.7, bdmg: 1, mine: 0, lk: 1, vk: 1, tuk: 1, nosh: 0, wp: wpOf(k) };
  B.S.push(s); return s;
}
function mkFleet(B, side, tpl, name, x, y, z, yaw, warp = 0) {
  const f = { id: B.F.length, side, name, ships: [], lead: -1, ord: null, mine: 0, rein: warp ? 1 : 0, eng: 0 };
  tpl.forEach((k, i) => {
    const col = i % 2 ? 1 : -1, row = Math.ceil(i / 2), s = mkShip(B, side, k, f.id, x, y, z, yaw);
    s.slot = [i ? col * (150 + row * 40) * 2.2 : 0, i ? (rnd(B) - 0.5) * 120 : 0, i ? -(160 + row * 190) * 2.2 : 0]; f.ships.push(s.id); if (warp) s.warp = 2.4 + i * 0.5;
  });
  f.lead = f.ships[0]; B.F.push(f); place(B, f, x, y, z, yaw); return f;
}
// 함대를 대장 자리(x, y, z)와 방향 yaw 에 맞춰 대형으로 세운다
function place(B, f, x, y, z, yaw) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  for (const id of f.ships) { const s = B.S[id], [lx, ly, lz] = s.slot; s.x = x + lx * cs + lz * sn; s.y = y + ly; s.z = z - lx * sn + lz * cs; s.yaw = yaw; s.pit = 0; }
}
const scaleTpl = (B, tpl, m) => { const out = []; tpl.forEach((k, i) => { if (!i) { out.push(k); return; } let n = Math.floor(m) + (rnd(B) < m - Math.floor(m) ? 1 : 0); if (k === "car" && m < 1) n = 1; for (let j = 0; j < Math.max(n, k === "des" ? 0 : 1); j++) out.push(k); }); return out; };

// 구역 전투를 만든다. spec = zoneSpec() 의 결과
export function makeBattle(spec) {
  const p = spec.p, K = DK[spec.diff] || DK.mid;
  const B = { p, seed: spec.seed ^ 0x5bd1e995, t: 0, dur: 600 + p * 15, diff: spec.diff, strat: "", S: [], FI: [], M: [], F: [], ev: [], pev: [], sch: [], wantEv: false, over: null, K, fk: [0, 0], wk: { tur: 0, gen: 0, eng: 0, brg: 0 }, ref: {}, br: {}, noRe: 0, rep: 0, auto: 1,
    in: { dthr: 0, yaw: 0, pit: 0, fire: 1, msl: 1 }, lock: -1, kills: 0, mkill: 0, lost: 0, mdmg: 0, aces: 0, fid: 0, rq: [[], []], pwT: [1, 1], nid: 0, sk: 0, spec };
  const sc = SCEN[spec.scen] || SCEN.ambush;
  const mA = clamp(0.5 + spec.a / 8, 0.55, 1.6), mE = clamp(0.5 + spec.e / 8, 0.55, 1.7) * K.n * FOE_K[p];
  for (const sd of [0, 1]) { const s = mkShip(B, sd, "sta", -1, STA[sd][0], 0, STA[sd][2], sd ? -PI / 2 : PI / 2); if (sd && sc.tg !== "sta") { s.hp *= 0.55; s.hpM *= 0.55; s.sh *= 0.55; s.shM *= 0.55; } s.sp = 0; B[sd ? "foeSta" : "mySta"] = s.id; }
  for (let sd = 0; sd < 2; sd++) for (let i = 0; i < 5; i++) {
    const sg = sd ? -1 : 1, H = HOME[sd], P = FPOS[i], yaw = sd ? -PI / 2 : PI / 2;
    const tpl = i === 0 ? TPL[i].slice() : scaleTpl(B, TPL[i], sd ? mE : mA);
    const van = i === 1 || i === 2, f = mkFleet(B, sd, tpl, FNAME[i], van ? -sg * 330 : H[0] * 0.3 + P[0] * sg, H[1] + P[1], van ? (i === 1 ? -480 : 520) - sg * 200 : H[2] + P[2] * sg * 0.8, yaw); f.mine = sd === 0 ? 1 : 0;
  }
  B.me = B.S[B.F[0].lead]; B.me.me = 1; B.me.thr = 0.6; B.me.sp = CL.flag.v * 0.4; for (const k of ["hp", "hpM", "sh", "shM"]) B.me[k] *= 1.45;
  B.foeFlag = B.S[B.F.find((f) => f.side === 1).lead].id;
  for (let i = 0; i < 3; i++) B.rq[0].push({ t: 110 + i * 105, tpl: WAVE[i % 4].slice() });
  for (let i = 0; i < 4; i++) B.rq[1].push({ t: 80 + i * 88 / K.agg, tpl: scaleTpl(B, WAVE[i % 4], mE), name: "증원 함대" });
  B.fc = { sd: 1, style: wpick(B, Object.keys(FSTY), Object.keys(FSTY).map((k) => FSTY[k].dw[spec.diff] ?? (FSTY[k].dw.normal + FSTY[k].dw.hard) / 2)), plan: "", next: 2, hist: [], K };
  B.ac = { sd: 0, style: "rush", plan: "", next: 2, hist: [], K: AK };
  for (const sd of [0, 1]) { B.pwT[sd] = 0; for (const s of B.S) if (s.side === sd && CAPK.includes(s.k)) B.pwT[sd] += CL[s.k].pw; for (const w of B.rq[sd]) for (const k of w.tpl) B.pwT[sd] += CL[k].pw; }
  B.fr = [0, 1, 2].map(() => ({ v: 0, r: 0, b: 0, st: 0, v0: 0, nt: 25, a: 0, e: 0, me: 0 })); B.frT = 0; B.stT = [30, 34]; B.pw0 = [power(B, 0), power(B, 1)]; B.dr = { x: 0, z: 0, on: 0 };
  initScen(B, sc);
  return B;
}
const ev = (B, e) => { if (B.wantEv && B.ev.length < 400) B.ev.push(e); };

// ── 전력 ──
export const isCap = (s) => CAPK.includes(s.k);
export function power(B, sd) { let a = 0; for (const s of B.S) if (!s.dead && s.side === sd && isCap(s) && !s.warp) a += CL[s.k].pw * Math.max(0, (s.hp + s.sh * 0.4) / (s.hpM + s.shM * 0.4)); return a; }
export const ratio = (B, sd) => power(B, sd) / Math.max(1, B.pwT[sd]);
export const fleetPower = (B, f) => { let a = 0; for (const id of f.ships) { const s = B.S[id]; if (!s.dead) a += CL[s.k].pw * Math.max(0, (s.hp + s.sh * 0.4) / (s.hpM + s.shM * 0.4)); } return a; };
export const fleetAlive = (B, f) => f.ships.filter((id) => !B.S[id].dead).length;
export const fleetHp = (B, f) => { let a = 0, b = 0; for (const id of f.ships) { const s = B.S[id]; b += s.hpM + s.shM; if (!s.dead) a += s.hp + s.sh; } return b ? a / b : 0; };
export const fleetPos = (B, f, o = { x: 0, y: 0, z: 0 }) => { let n = 0; o.x = o.y = o.z = 0; for (const id of f.ships) { const s = B.S[id]; if (s.dead) continue; o.x += s.x; o.y += s.y; o.z += s.z; n++; } if (n) { o.x /= n; o.y /= n; o.z /= n; } o.n = n; return o; };
export const myFleets = (B) => B.F.filter((f) => f.mine);
export const fleetLead = (B, f) => { const l = B.S[f.lead]; if (l && !l.dead) return l; for (const id of f.ships) if (!B.S[id].dead) { f.lead = id; return B.S[id]; } return null; };

// ── 피해 ──
function hurt(B, e, dmg, src) {
  if (e.dead || e.warp > 0) return;
  if (e.lk !== undefined) dmg *= e.lk;
  if (e.me && B.fr && !B.fr.some((L) => L.st === -1)) dmg *= 0.25;   // 우리 기함은 전선이 버티는 동안 뒤에서 보호받는다
  if (src && src.me && isCap(e)) B.mdmg += dmg;
  e.shT = 0;
  if (e.sh > 0) { const a = Math.min(e.sh, dmg); e.sh -= a; dmg -= a; }
  if (dmg > 0) e.hp -= dmg;
  if (e.hp <= 0) kill(B, e, src);
}
function kill(B, e, src) {
  e.dead = 1; e.hp = 0; e.bT = 0; ev(B, { t: "kill", id: e.id, k: e.k, side: e.side, x: e.x, y: e.y, z: e.z });
  if (!isCap(e) && e.k !== "sta") return;
  if (B.fr && e.k !== "sta") { const L = B.fr[laneAt(e.z)]; L.b += (e.side ? 0.09 : -0.08) * Math.sqrt(CL[e.k].pw); }
  if (e.side === 1) { B.kills++; if (src && (src.me || src.mfi)) B.mkill++; if (e.id === B.foeFlag) B.aces++; } else B.lost++;
}
function hurtFi(B, f, dmg) { if (f.dead) return; f.hp -= dmg; if (f.hp <= 0) { f.dead = 1; f.dT = B.t; B.fk[f.side]++; ev(B, { t: "fkill", id: f.id, x: f.x, y: f.y, z: f.z, side: f.side }); const c = B.S[f.home]; if (c && !c.dead) c.fi = Math.max(0, c.fi - 1); } }
const acc = (d, r) => clamp(1.0 - (d / r) * 0.65, 0.3, 1);

// ── 움직임 ──
//  함선: 방향(yaw · pit)이 선회 속도 한도 안에서 늦게 따라가고, 속도도 가속 한도 안에서 오른다 — 큰 함선일수록 무겁다
function steer(s, tx, ty, tz, vw, dt, K = 1) {
  const C = CL[s.k], dx = tx - s.x, dy = ty - s.y, dz = tz - s.z, h = Math.hypot(dx, dz);
  let ey = wrap(Math.atan2(dx, dz) - s.yaw), ep = clamp(Math.atan2(dy, h), -1.1, 1.1) - s.pit;
  if (h < 1e-3) ey = 0;
  const tr = C.tr * (s.hp < s.hpM * 0.3 ? 0.7 : 1) * K, lg = Math.min(1, dt / C.lag);
  s.yr += (clamp(ey * 1.5, -tr, tr) - s.yr) * lg; s.pr += (clamp(ep * 1.5, -tr * 0.7, tr * 0.7) - s.pr) * lg;
  advance(s, vw, dt, K);
}
function advance(s, vw, dt, K = 1) {
  const C = CL[s.k], ac = C.v * (s.k === "fi" ? 2 : 0.3) * K;
  s.yaw = wrap(s.yaw + s.yr * dt); s.pit = clamp(s.pit + s.pr * dt, -1.2, 1.2);
  vw *= (s.vk ?? 1); s.sp += clamp(vw - s.sp, -ac * dt * 1.4, ac * dt);
  fwd(s, _f); s.x += _f.x * s.sp * dt; s.y += _f.y * s.sp * dt; s.z += _f.z * s.sp * dt;
  s.rol += (clamp(-s.yr / Math.max(0.1, C.tr) * 0.55, -0.7, 0.7) - s.rol) * Math.min(1, dt * 2.2);
  // 전장 가장자리: 안쪽으로 돌린다
  const A = ARENA; if (Math.abs(s.x) > A.x || Math.abs(s.y) > A.y || Math.abs(s.z) > A.z) { s.x = clamp(s.x, -A.x * 1.04, A.x * 1.04); s.y = clamp(s.y, -A.y * 1.05, A.y * 1.05); s.z = clamp(s.z, -A.z * 1.04, A.z * 1.04); }
}

// ── 명령 ──
//  ord = { k: "move" | "atk" | "follow" | "hold", x, y, z, tf(적 함대 번호) | tgt(함선 번호), src: "me" | "ai", then(도착 뒤 명령) }
export function order(B, ids, o) {
  for (const id of ids) { const f = B.F[id]; if (!f || !f.mine || f.side !== 0 || id === 0) continue; if (!o) { f.ord = null; continue; } f.ord = Object.assign({ src: "me", t: B.t }, o); f.held = 0; ev(B, { t: "ord", f: id }); }
  return "";
}
export const orderOk = (B, id) => { const f = B.F[id]; return !!(f && f.mine && id !== 0 && fleetAlive(B, f)); };
function nearestFoeFleet(B, sd, x, y, z, noise = 0) {
  let best = null, bd = 1e12;
  for (const f of B.F) { if (f.side === sd) continue; const p = fleetPos(B, f, _g); if (!p.n) continue; const d = Math.hypot(p.x - x, p.y - y, p.z - z) * (1 + noise * rnd(B)); if (d < bd) { bd = d; best = f; } }
  return best;
}
// 함대의 길잡이(대장)가 가야 할 곳과 그곳에서 설 거리 · 속도 배율
function goalOf(B, f, L) {
  const o = f.ord; let g = null;
  if (!o) return null;
  if (o.k === "line") { const sg = f.side ? -1 : 1, back = GAP + (f.lb || 0) + (f.ships.includes(B.foeFlag) ? 420 : 0); return { x: laneX(B, f.ln) - sg * back, y: f.ly || 0, z: LZ[f.ln] + (f.lo || 0), stand: 240, mv: 1, atk: 1 }; }
  if (o.k === "move") { g = { x: o.x, y: o.y, z: o.z, stand: 220, mv: 1 }; }
  else if (o.k === "follow") { const t = B.S[o.tgt]; if (!t || t.dead) { f.ord = null; return null; } fwd(t, _f); g = { x: t.x - _f.x * 500, y: t.y, z: t.z - _f.z * 500, stand: 160, mv: 1, rel: t }; }
  else if (o.k === "atk") {
    let t = o.tgt >= 0 ? B.S[o.tgt] : null;
    if (!t || t.dead) { const tf = o.tf >= 0 ? B.F[o.tf] : null; if (tf && fleetAlive(B, tf)) { const p = fleetPos(B, tf, _g); g = { x: p.x, y: p.y, z: p.z, stand: 0, tf }; } else { f.ord = o.then ? Object.assign({ src: o.src, t: B.t }, o.then) : null; return goalOf(B, f, L); } }
    else g = { x: t.x, y: t.y, z: t.z, stand: 0, tgt: t };
    const C = CL[L.k], rg = (C.bm ? C.bm.rng : C.ms ? C.ms.rng : C.tu.rng) * 0.62;
    g.stand = rg + (g.tgt ? g.tgt.r : 150) * 0.4; g.mv = 1; g.atk = 1;
  } else if (o.k === "hold") { g = { x: L.x, y: L.y, z: L.z, stand: 1e9, mv: 0 }; }
  return g;
}
function fleetStep(B, f, dt) {
  const L = fleetLead(B, f); if (!L) return;
  f.eng = 0; for (const id of f.ships) { const s = B.S[id]; if (!s.dead && s.fc.length && s.fc[0].d < 1700) { f.eng = 1; break; } }
  if (L.me) return;   // 우리 기함은 플레이어(시험에서는 자동 조종)가 몬다
  const g = goalOf(B, f, L), K = f.side === 0 ? (B.strat === "raid" ? 1.18 : 1) : 1;
  if (!g) { // 명령이 없다: 제자리에서 가까운 적을 향해 천천히
    const t = L.fc[0] ? B.S[L.fc[0].id] : null; if (t) steer(L, t.x, t.y, t.z, CL[L.k].v * 0.25, dt, K); else steer(L, L.x + Math.sin(L.yaw) * 500, L.y, L.z + Math.cos(L.yaw) * 500, CL[L.k].v * 0.2, dt, K); return;
  }
  const d = Math.hypot(g.x - L.x, g.y - L.y, g.z - L.z), V = CL[L.k].v;
  let vw = V * 0.85;
  if (g.mv === 0) vw = 0; else if (d < g.stand) vw = f.eng ? V * 0.12 : V * clamp(d / Math.max(g.stand, 200), 0, 0.5) * 0.6; else if (d < g.stand + 500) vw = V * (0.3 + 0.55 * (d - g.stand) / 500);
  if (g.mv === 0 && L.fc[0]) { const t = B.S[L.fc[0].id]; steer(L, t.x, t.y, t.z, 0, dt, K); L.sp *= 1 - dt * 0.8; }
  else if (d < g.stand && g.atk) { const t = g.tgt || (L.fc[0] && B.S[L.fc[0].id]); if (t) steer(L, t.x, t.y, t.z, vw, dt, K); else steer(L, g.x, g.y, g.z, vw, dt, K); }
  else steer(L, g.x, g.y, g.z, vw, dt, K);
  // 도착
  if (f.ord && f.ord.k === "move" && d < (f.ord.r0 || 0) + 260) { const o = f.ord; if (o.then) { f.ord = Object.assign({ src: o.src, t: B.t }, o.then); } else { f.ord = { k: "hold", src: o.src, t: B.t, hold: 1 }; } }
  if (f.ord && f.ord.hold && B.t - f.ord.t > 26 && f.ord.src === "me") f.ord = null;   // 우리 명령으로 도착한 함대는 잠시 뒤 자동으로
}
// 대장이 아닌 함선: 대형 자리를 따라간다 (대장의 수평 방향을 기준)
function followStep(B, s, dt, K) {
  const f = B.F[s.fl], L = fleetLead(B, f); if (!L || L === s) return;
  const cs = Math.cos(L.yaw), sn = Math.sin(L.yaw), lx = s.slot[0], lz = s.slot[2], tx = L.x + lx * cs + lz * sn, tz = L.z - lx * sn + lz * cs, ty = L.y + s.slot[1];
  const d = Math.hypot(tx - s.x, ty - s.y, tz - s.z), V = CL[s.k].v;
  const vw = clamp(L.sp + d * 0.35, 0, V * 1.1);
  if (d < 90 && L.sp < 12) { const t = s.fc[0] ? B.S[s.fc[0].id] : null; if (t && t.k !== "sta" && s.fc[0].d < 1500) { steer(s, t.x, t.y, t.z, 0, dt, K); s.sp *= 1 - dt; return; } }
  steer(s, d < 60 ? s.x + Math.sin(L.yaw) * 200 : tx, d < 60 ? s.y : ty, d < 60 ? s.z + Math.cos(L.yaw) * 200 : tz, vw, dt, K);
}

// ── 사격 ──
//  주변의 적을 정리해 둔다(s.fc = 대형함 · 정거장, s.ff = 전투기 — 가까운 순 몇 개)
function refoe(B, s) {
  const fc = [], ff = [], R = 2900, sd = 1 - s.side;
  for (const e of B.S) { if (e.dead || e.side !== sd || e.warp > 0) continue; const d = Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z); if (d < R) fc.push({ id: e.id, d }); }
  fc.sort((a, b) => a.d - b.d); if (fc.length > 6) fc.length = 6;
  for (const e of B.FI) { if (e.dead || e.side !== sd) continue; const d = Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z); if (d < 1100) ff.push({ id: e.id, d }); }
  ff.sort((a, b) => a.d - b.d); if (ff.length > 4) ff.length = 4;
  s.fc = fc; s.ff = ff;
}
function rayHits(B, s, ox, oy, oz, dx, dy, dz, rng, out) {
  out.length = 0;
  for (const e of B.S) {
    if (e.dead || e.side === s.side || e.warp > 0) continue;
    const rx = e.x - ox, ry = e.y - oy, rz = e.z - oz, t = rx * dx + ry * dy + rz * dz; if (t < 0 || t > rng + e.r) continue;
    const px = rx - dx * t, py = ry - dy * t, pz = rz - dz * t, d2 = px * px + py * py + pz * pz, R = e.r * 0.8 + 28; if (d2 > R * R) continue;
    out.push({ e, t });
  }
  out.sort((a, b) => a.t - b.t); return out;
}
const _hits = [];
function beamTick(B, s, dt) {
  const C = CL[s.k], bm = C.bm, o = s.k === "sta" ? 0 : 0;
  fwd(s, _f); const ox = s.x + _f.x * s.r * 0.9, oy = s.y + _f.y * s.r * 0.9, oz = s.z + _f.z * s.r * 0.9;
  let dx = _f.x, dy = _f.y, dz = _f.z;
  if (!s.me) { const t = s.bt >= 0 ? B.S[s.bt] : null; if (t && !t.dead) { const d = Math.hypot(t.x - ox, t.y - oy, t.z - oz) || 1; dx = (t.x - ox) / d; dy = (t.y - oy) / d; dz = (t.z - oz) / d; } }
  else if (B.lock >= 0) { const t = B.S[B.lock]; if (t && !t.dead) { const d = Math.hypot(t.x - ox, t.y - oy, t.z - oz) || 1, ux = (t.x - ox) / d, uy = (t.y - oy) / d, uz = (t.z - oz) / d, dot = ux * dx + uy * dy + uz * dz; if (dot > 0.992) { dx += (ux - dx) * 0.8; dy += (uy - dy) * 0.8; dz += (uz - dz) * 0.8; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; } } }
  const hits = rayHits(B, s, ox, oy, oz, dx, dy, dz, bm.rng, _hits);
  const per = (bm.dmg * s.bdmg * (s.side === 0 && B.strat === "spear" ? 1.12 : 1)) / bm.dur;
  let end = bm.rng;
  for (let i = 0; i < hits.length && i < 4; i++) { hurt(B, hits[i].e, per * dt / (1 + i * 0.45), s); if (i === 0) end = Math.min(bm.rng, hits[i].t); }
  if (!hits.length && s.me) { /* 허공 */ }
  s.bx = ox + dx * end; s.by = oy + dy * end; s.bz = oz + dz * end; s.bdx = dx; s.bdy = dy; s.bdz = dz;
}
function fireTurrets(B, s, dt) {
  const C = CL[s.k], tu = C.tu; if (!tu) return;
  if ((s.tcd -= dt) > 0) return;
  s.tcd = tu.cd * (0.8 + rnd(B) * 0.4);
  const fi = s.ff[0], cp = s.fc[0], bonus = (s.tuk ?? 1);
  // 미사일 요격 (가끔)
  if (B.M.length && rnd(B) < 0.25) for (const m of B.M) { if (m.dead || m.side === s.side) continue; if (Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z) < 650) { if (rnd(B) < 0.35) { m.dead = 1; ev(B, { t: "mboom", x: m.x, y: m.y, z: m.z }); } ev(B, { t: "tr", a: s.id, x: m.x, y: m.y, z: m.z, side: s.side }); return; } }
  if (fi && fi.d < tu.rng && (!cp || cp.d > tu.rng * 0.6 || rnd(B) < 0.7)) {
    const e = B.FI[fi.id]; hurtFi(B, e, tu.dmg * tu.n * TU_VS_FI * 0.5 * acc(fi.d, tu.rng) * bonus * (0.6 + rnd(B) * 0.8)); ev(B, { t: "tr", a: s.id, f: e.id, x: e.x, y: e.y, z: e.z, side: s.side }); return;
  }
  if (cp && cp.d < tu.rng * (B.S[cp.id].k === "sta" ? 1.3 : 1)) { const e = B.S[cp.id]; hurt(B, e, tu.dmg * tu.n * 0.5 * acc(cp.d, tu.rng) * bonus, s); ev(B, { t: "tr", a: s.id, b: e.id, x: e.x, y: e.y, z: e.z, side: s.side, n: tu.n }); }
}
function launchMsl(B, s, t) {
  const ms = CL[s.k].ms; fwd(s, _f);
  for (let i = 0; i < ms.n; i++) B.M.push({ side: s.side, x: s.x + _f.x * s.r * 0.4 + (rnd(B) - 0.5) * s.r * 0.5, y: s.y + (rnd(B) - 0.5) * 40, z: s.z + _f.z * s.r * 0.4 + (rnd(B) - 0.5) * s.r * 0.5, vx: _f.x * 160, vy: _f.y * 160 + 90, vz: _f.z * 160, tgt: t.id, t: 0, dmg: ms.dmg * (s.side === 0 && B.strat === "spear" ? 1.12 : 1), dead: 0, src: s.me ? 1 : 0, id: B.nid++ });
  ev(B, { t: "msl", a: s.id, b: t.id, n: ms.n });
}
function fireMissiles(B, s, dt) {
  const ms = CL[s.k].ms; if (!ms) return;
  if ((s.mcd -= dt) > 0) return;
  const t = s.fc[0] && B.S[s.fc[0].id]; if (!t || s.fc[0].d > ms.rng || s.fc[0].d < 350 || B.M.length > 140) { s.mcd = 1.2; return; }
  s.mcd = ms.cd * (0.85 + rnd(B) * 0.3); launchMsl(B, s, t);
}
function missileStep(B, dt) {
  for (let i = B.M.length - 1; i >= 0; i--) {
    const m = B.M[i]; if (m.dead) { B.M[i] = B.M[B.M.length - 1]; B.M.pop(); continue; }
    m.t += dt; let t = B.S[m.tgt];
    if (!t || t.dead) { // 가까운 적으로 바꾼다
      t = null; let bd = 1500; for (const e of B.S) if (!e.dead && e.side !== m.side && !e.warp) { const d = Math.hypot(e.x - m.x, e.y - m.y, e.z - m.z); if (d < bd) { bd = d; t = e; } } if (t) m.tgt = t.id; else if (m.t > 5) { m.dead = 1; continue; }
    }
    if (t) {
      const dx = t.x - m.x, dy = t.y - m.y, dz = t.z - m.z, d = Math.hypot(dx, dy, dz) || 1, sp = Math.hypot(m.vx, m.vy, m.vz) || 1, V = Math.min(620, sp + 360 * dt), k = Math.min(1, dt * 2.6);
      m.vx += ((dx / d) * V - m.vx) * k; m.vy += ((dy / d) * V - m.vy) * k; m.vz += ((dz / d) * V - m.vz) * k;
      if (d < t.r * 0.55 + 20) { hurt(B, t, m.dmg, m.src ? B.me : null); ev(B, { t: "mhit", x: m.x, y: m.y, z: m.z, id: t.id, side: m.side }); m.dead = 1; continue; }
    }
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    if (m.t > 9) m.dead = 1;
  }
}
// 전투기 편대
function fighterStep(B, f, dt) {
  const C = CL.fi, home = B.S[f.home], sd = f.side;
  if ((f.tT -= dt) <= 0) {   // 표적 다시 고르기
    f.tT = 0.6 + rnd(B) * 0.6; let t = null, bd = 950;
    for (const e of B.FI) { if (e.dead || e.side === sd) continue; const d = Math.hypot(e.x - f.x, e.y - f.y, e.z - f.z); if (d < bd) { bd = d; t = e; } }
    if (t) { f.tf = t.id; f.tc = -1; } else {
      f.tf = -1; let b2 = 2600; const ox = home && !home.dead ? home.x : f.x, oy = home && !home.dead ? home.y : f.y, oz = home && !home.dead ? home.z : f.z;
      for (const e of B.S) { if (e.dead || e.side === sd || e.warp > 0) continue; const d = Math.hypot(e.x - ox, e.y - oy, e.z - oz) * (e.k === "car" ? 0.7 : e.k === "des" ? 0.9 : 1); if (d < b2) { b2 = d; t = e; } }
      f.tc = t ? t.id : -1;
    }
  }
  let tx, ty, tz, tv = 0;
  const T = f.tf >= 0 ? B.FI[f.tf] : null, S = f.tc >= 0 ? B.S[f.tc] : null;
  if (T && !T.dead) { const d = Math.hypot(T.x - f.x, T.y - f.y, T.z - f.z), lead = d / C.v * 0.8; tx = T.x + (T.vx || 0) * lead; ty = T.y + (T.vy || 0) * lead; tz = T.z + (T.vz || 0) * lead; tv = 1; f.mode = 0; }
  else if (S && !S.dead) {
    const d = Math.hypot(S.x - f.x, S.y - f.y, S.z - f.z);
    if (f.mode === 1) { f.bk -= dt; tx = f.x + f.bx * 600; ty = f.y + f.by * 600; tz = f.z + f.bz * 600; if (f.bk <= 0) f.mode = 0; }
    else { tx = S.x + f.off[0] * S.r; ty = S.y + f.off[1] * S.r * 0.5; tz = S.z + f.off[2] * S.r; if (d < S.r * 0.7 + 70) { f.mode = 1; f.bk = 1.6 + rnd(B) * 1.2; const a = rnd(B) * 6.28, e = (rnd(B) - 0.5) * 0.8; fwd(f, _f); f.bx = _f.x * 0.7 + Math.cos(a) * 0.5; f.by = _f.y * 0.5 + Math.sin(e); f.bz = _f.z * 0.7 + Math.sin(a) * 0.5; const l = Math.hypot(f.bx, f.by, f.bz); f.bx /= l; f.by /= l; f.bz /= l; } }
    tv = 1;
  } else if (home && !home.dead) { const a = B.t * 0.18 + f.ph; tx = home.x + Math.cos(a) * (home.r * 2.2); ty = home.y + Math.sin(a * 1.3) * 160; tz = home.z + Math.sin(a) * (home.r * 2.2); tv = 0.6; }
  else { f.hp -= dt * 2; if (f.hp <= 0) hurtFi(B, f, 99); tx = f.x + Math.sin(f.yaw) * 500; ty = f.y; tz = f.z + Math.cos(f.yaw) * 500; tv = 0.4; }
  const px = f.x, py = f.y, pz = f.z;
  steer(f, tx, ty, tz, C.v * (tv >= 1 ? 0.95 : tv) * (f.mode === 1 ? 1 : 1) * (sd === 0 && B.strat === "raid" ? 1.1 : 1), dt);
  f.vx = (f.x - px) / dt; f.vy = (f.y - py) / dt; f.vz = (f.z - pz) / dt;
  // 사격
  if ((f.cd -= dt) <= 0) {
    f.cd = FI_CD * (0.8 + rnd(B) * 0.5);
    fwd(f, _f); const bonus = sd === 0 && B.strat === "spear" ? 1.12 : 1;
    if (T && !T.dead) { const dx = T.x - f.x, dy = T.y - f.y, dz = T.z - f.z, d = Math.hypot(dx, dy, dz); if (d < FI_RNG && (dx * _f.x + dy * _f.y + dz * _f.z) / d > 0.93) { if (rnd(B) < 0.34) hurtFi(B, T, FI_DMG * 2.2 * bonus); if ((B.sk++ & 3) === 0) ev(B, { t: "fg", a: f.id, f: T.id, x: T.x, y: T.y, z: T.z, side: sd }); } }
    else if (S && !S.dead && f.mode === 0) { const dx = S.x - f.x, dy = S.y - f.y, dz = S.z - f.z, d = Math.hypot(dx, dy, dz); if (d < FI_RNG + S.r * 0.4 && (dx * _f.x + dy * _f.y + dz * _f.z) / d > 0.9) { hurt(B, S, FI_DMG * FI_VS_CAP * bonus * 1.6, null); if ((B.sk++ & 3) === 0) ev(B, { t: "fg", a: f.id, b: S.id, x: S.x, y: S.y, z: S.z, side: sd }); } }
  }
}
const FI_MAX = [80, 190], FI_RE = 1.6;   // 한편이 한꺼번에 띄우는 전투기 수(우리 · 적) · 적 격납고가 채워지는 빠르기
function launch(B, c, n) {
  let on = 0; for (const f of B.FI) if (!f.dead && f.side === c.side) on++;
  for (let i = 0; i < n && on < FI_MAX[c.side] && c.fh > 0; i++, on++) {
    let slot = B.FI.length; if (slot > 160) { const q = B.fiN || 0; for (let j = 0; j < B.FI.length; j++) { const k = (q + j) % B.FI.length, o = B.FI[k]; if (o.dead && B.t - o.dT > 4) { slot = k; B.fiN = k + 1; break; } } }   // 떨어진 지 오래된 자리를 다시 쓴다
    fwd(c, _f); const a = rnd(B) * 6.28, f = { id: slot, side: c.side, k: "fi", home: c.id, x: c.x + _f.x * c.r * 0.5 + Math.cos(a) * c.r * 0.3, y: c.y + (rnd(B) - 0.5) * 40, z: c.z + _f.z * c.r * 0.5 + Math.sin(a) * c.r * 0.3, yaw: c.yaw, pit: 0, rol: 0, sp: 250, yr: 0, pr: 0, hp: CL.fi.hp, dead: 0, tT: rnd(B) * 0.5, tf: -1, tc: -1, cd: rnd(B) * 0.2, mode: 0, bk: 0, off: [rnd(B) - 0.5, rnd(B) - 0.5, rnd(B) - 0.5], ph: rnd(B) * 6.28, vx: 0, vy: 0, vz: 0, bx: 0, by: 0, bz: 0 };
    B.FI[slot] = f; c.fi++; c.fh--; ev(B, { t: "launch", id: f.id, side: c.side, c: c.id });
  }
}
// ── 증원 ──
function reinforce(B, sd, w) {   // 맡을 줄을 먼저 고르고, 그 전선 바로 뒤로 워프해 온다
  const sg = sd ? -1 : 1, f = mkFleet(B, sd, w.tpl, w.name || "증원 함대", HOME[sd][0], 0, 0, sd ? -PI / 2 : PI / 2, 1);
  f.ln = lanePick(B, f); f.lo = (rnd(B) - 0.5) * 900; f.ly = (rnd(B) - 0.5) * 420; f.lb = rnd(B) * 260;
  place(B, f, clamp(laneX(B, f.ln) - sg * (1500 + rnd(B) * 500), -5000, 5000), f.ly, LZ[f.ln] + f.lo, sd ? -PI / 2 : PI / 2);
  f.mine = sd === 0 ? 1 : 0;
  for (const id of f.ships) ev(B, { t: "warp", id, side: sd });
}
// 줄어든 만큼 새 함대가 온다: 전투의 규모를 끝까지 유지한다 (돌파당한 줄이 많을수록 뜸해진다)
function streamTick(B, dt) {
  for (const sd of [0, 1]) {
    if ((B.stT[sd] -= dt) > 0) continue; const lost = B.fr.filter((L) => L.st === (sd ? 1 : -1)).length; B.stT[sd] = (sd ? 24 / B.K.agg : 26) * (1 + lost * 0.6);
    if (B.rq[sd].length && B.t < 60 || B.over || power(B, sd) > B.pw0[sd] * 0.8 || B.S.filter((s) => !s.dead && s.side === sd).length > 26) continue;
    reinforce(B, sd, { tpl: (sd ? scaleTpl(B, WAVE[(rnd(B) * 4) | 0], Math.min(1.5, B.pw0[1] / Math.max(1, B.pw0[0]))) : WAVE[(rnd(B) * 4) | 0].slice()) });
  }
}

// ── 전선 ──
//  좌 · 중 · 우 세 줄. v 는 −1(우리 진영 앞) … +1(적 진영 앞). 두 함대는 줄마다 전선을 사이에 두고 마주 서서 쏘고, 전선이 움직이면 따라 나아가거나 물러난다
//  움직이는 힘: 그 줄의 병력 차이 + 격침 + 드론의 활약(b, 서서히 사라진다). −1 이면 붕괴(그 줄의 적이 우리 기함으로 향한다), 세 줄 모두 +1 이면 승리
export const LANEN = ["좌측", "중앙", "우측"];
const LZ = [-1700, 0, 1700], FRX = 2500, GAP = 620;
export const laneX = (B, i) => B.fr[i].v * FRX;
export const laneAt = (z) => (z < -850 ? 0 : z > 850 ? 2 : 1);
export const frontAvg = (B) => (B.fr[0].v + B.fr[1].v + B.fr[2].v) / 3;
export function laneBoost(B, z, k) { if (B.fr) { const L = B.fr[laneAt(z)]; L.b = Math.min(1.4, L.b + k); } }
function lanePick(B, f) {   // 새 함대가 맡을 줄: 가까우면서 우리 편이 얇은 곳. 증원은 밀리는 줄 먼저
  const p = fleetPos(B, f, _g), sg = f.side ? -1 : 1, own = [0, 0, 0]; let bi = 1, bs = 1e9;
  for (const q of B.F) if (q !== f && q.side === f.side && q.ln >= 0 && fleetAlive(B, q)) own[q.ln] += fleetPower(B, q);
  for (let i = 0; i < 3; i++) { if (f.rein && B.fr[i].st === (f.side ? 1 : 0) && f.side) continue; const sc = own[i] * 0.12 + Math.abs(p.z - LZ[i]) / (f.rein ? 5000 : 900) + B.fr[i].v * sg * (f.rein ? 1.2 : 0); if (sc < bs) { bs = sc; bi = i; } }
  return bi;
}
function frontTick(B, dt) {
  for (const f of B.F) if (f.ln === undefined && f.ships.length && f.id !== 0) { f.ln = f.ships.includes(B.foeFlag) ? 1 : lanePick(B, f); f.lo = (rnd(B) - 0.5) * 700; f.ly = (rnd(B) - 0.5) * 360; f.lb = rnd(B) * 260;
    if (f.name === FNAME[1] || f.name === FNAME[2]) { f.lb = -GAP - 60 - rnd(B) * 160; f.lo = (f.side ? -430 : 430) + (rnd(B) - 0.5) * 160; f.ly = (f.side ? 130 : -90) + (rnd(B) - 0.5) * 120; } }   // 전함 · 순양 전대는 앞장서서 적 전열 속으로 파고든다 (서로 비켜 엇갈려 선다)
  const P = [[0, 0], [0, 0], [0, 0]];
  for (const e of B.S) { if (e.dead || e.warp > 0 || !isCap(e)) continue; const i = laneAt(e.z); if (Math.abs(e.x - laneX(B, i)) > 2300) continue; P[i][e.side] += CL[e.k].pw * (0.35 + 0.65 * Math.max(0, e.hp / e.hpM)) * (0.5 + 0.5 * e.tuk); }
  B.fr.forEach((L, i) => {
    const [a, e] = P[i], me = B.dr && B.dr.on && laneAt(B.dr.z) === i && Math.abs(B.dr.x - laneX(B, i)) < 1900 ? 1 : 0; L.a = a; L.e = e; L.me = me;
    L.b = Math.max(-1, Math.min(1.4, L.b)); L.b -= L.b * dt * 0.09;
    const want = clamp((a - e) / (a + e + 4), -0.8, 0.8) * 0.0052 + L.b * 0.0092 + me * 0.0014;
    L.r += (want - L.r) * Math.min(1, dt * 0.6); L.v = clamp(L.v + L.r * dt, -1, 1);
    const st = L.v >= 0.995 ? 1 : L.v <= -0.995 ? -1 : L.st === 1 && L.v > 0.8 ? 1 : L.st === -1 && L.v < -0.8 ? -1 : 0;
    if (st !== L.st) {
      if (st === 1) { B.pev.push({ t: "note", txt: `${LANEN[i]} 전선 돌파`, res: 1 }); B.fr.forEach((q) => { if (q !== L) q.b += 0.35; }); }
      else if (st === -1) B.pev.push({ t: "alert", sd: 1, txt: `${LANEN[i]} 전선 붕괴 · 기함 위험`, delay: 0, big: false });
      else if (L.st === -1) B.pev.push({ t: "note", txt: `${LANEN[i]} 전선 회복` });
      L.st = st;
    } else if (B.t > L.nt && Math.abs(L.v - L.v0) > 0.3) { B.pev.push({ t: "note", txt: `${LANEN[i]} 전선 ${L.v > L.v0 ? "전진" : "후퇴"}`, sd: L.v > L.v0 ? 0 : 1 }); L.v0 = L.v; L.nt = B.t + 14; }
  });
  // 줄을 맡은 함대의 명령: 평소에는 전선을 지키고, 붕괴한 줄의 적은 우리 기함을, 돌파한 줄의 아군은 적 기함을 노린다
  if ((B.frT -= dt) > 0) return; B.frT = 1;
  for (const f of B.F) {
    if (f.id === 0 || f.ln === undefined || !fleetAlive(B, f) || f.ord && f.ord.src === "me" || f.sup && B.t - f.sup < 21) continue;
    const st = B.fr[f.ln].st, foe = f.side ? B.me : B.S[B.foeFlag];
    if (st === (f.side ? -1 : 1) && foe && !foe.dead) { if (!f.ord || f.ord.tgt !== foe.id) f.ord = { k: "atk", tf: -1, tgt: foe.id, src: "ai", t: B.t }; }
    else if (!f.ord || f.ord.k !== "line") f.ord = { k: "line", src: "ai", t: B.t };
  }
}

// ── 지휘관 ──
//  계획 하나 = 함대마다 명령을 내린다(처음 몇 번은 모여서 나아간다). 명령은 도착(이동) · 표적 격파(공격)까지 이어지고, 교전 중이던 함대는 계획이 바뀌어도 대개 그대로 싸운다
function aiFleets(B, sd) { return B.F.filter((f) => f.side === sd && fleetAlive(B, f) && !(f.ord && f.ord.src === "me") && f.id !== 0); }
const fpos = (B, f) => { const p = fleetPos(B, f, _g); return [p.x, p.y, p.z]; };
function plan(B, C) {
  const sd = C.sd, K = C.K, sg = sd ? -1 : 1, me = aiFleets(B, sd); if (!me.length) return;
  const sta = B.S[sd ? B.foeSta : B.mySta], home = sta && !sta.dead ? sta : { x: HOME[sd][0], y: 0, z: 0 }, first = !C.hist.length;
  const W = Object.assign({}, FSTY[C.style].w), myP = power(B, sd), foeP = power(B, 1 - sd), rel = myP / Math.max(0.5, foeP);
  if (rel < 0.7) { W.defend *= 2.5; W.mass *= 1.6; W.assault *= 0.6; } else if (rel > 1.3) { W.assault *= 1.8; W.defend *= 0.4; } else W.defend *= 0.5;
  let threatened = false; if (sta && !sta.dead && sta.fc && sta.fc[0] && sta.fc[0].d < 2600) { W.defend *= 3; threatened = true; }
  if (B.t > B.dur * 0.65 && rel > 1) W.assault *= 1.6;
  const pk = Object.keys(W), pl = first ? "mass" : wpick(B, pk, pk.map((k) => W[k])); C.plan = pl; C.hist.push(pl);
  const cen = { x: 0, y: 0, z: 0 }; for (const f of me) { const p = fleetPos(B, f, _g); cen.x += p.x / me.length; cen.y += p.y / me.length; cen.z += p.z / me.length; }
  const foeMain = nearestFoeFleet(B, sd, cen.x, cen.y, cen.z, K.iq * 0.4);
  const keep = (f) => f.eng && f.ord && f.ord.k === "atk" && f.ord.tf >= 0 && B.F[f.ord.tf] && fleetAlive(B, B.F[f.ord.tf]) && rnd(B) < 0.7;
  const goal = () => (sd ? { k: "atk", tf: -1, tgt: B.me.id } : { k: "atk", tf: -1, tgt: B.foeSta });
  const atk = (f, tf) => { f.ord = Object.assign(tf ? { k: "atk", tf: tf.id, tgt: -1 } : goal(), { src: "ai", t: B.t }); };
  const mv = (f, x, y, z, then) => { f.ord = { k: "move", x, y, z, r0: 0, src: "ai", t: B.t, then: then || null }; };
  const atkNear = (f) => atk(f, nearestFoeFleet(B, sd, ...fpos(B, f), K.iq * 0.5));
  const thenAtk = (tf) => (tf ? { k: "atk", tf: tf.id, tgt: -1 } : goal());
  const flankPt = () => ({ x: -sg * 800 + (sd ? -1 : 1) * 0, y: (rnd(B) - 0.5) * 500, z: (rnd(B) < 0.5 ? 1 : -1) * 3000 });
  const stage = (f, i) => mv(f, sg * -1 * 0 + (sd ? 1600 : -1900) + (rnd(B) - 0.5) * 500, (rnd(B) - 0.5) * 300, ((i % 5) - 2) * 700 + (rnd(B) - 0.5) * 300, thenAtk(foeMain));
  if (pl === "assault") { for (const f of me) { if (keep(f)) continue; if (foeMain && rnd(B) < 0.55) atk(f, foeMain); else atkNear(f); } }
  else if (pl === "mass") { me.forEach((f, i) => stage(f, i)); }
  else if (pl === "defend") { for (const f of me) { if (keep(f)) continue; const fo = nearestFoeFleet(B, sd, home.x, 0, 0), p = fo && fleetPos(B, fo); if (fo && p && Math.hypot(p.x - home.x, p.z - home.z) < 3400) atk(f, fo); else mv(f, home.x + sg * 1100, (rnd(B) - 0.5) * 300, (rnd(B) - 0.5) * 1800); } }
  else if (pl === "raid") {
    const fast = me.slice().sort((a, b) => CL[B.S[b.lead].k].v - CL[B.S[a.lead].k].v).slice(0, Math.max(1, me.length >> 2));
    me.forEach((f, i) => { if (keep(f)) return; if (fast.includes(f)) { const fp = flankPt(), car = B.F.find((q) => q.side !== sd && fleetAlive(B, q) && q.ships.some((id) => B.S[id].k === "car" && !B.S[id].dead)); mv(f, fp.x, fp.y, fp.z, thenAtk(car || foeMain)); } else stage(f, i); });
  } else if (pl === "flank") {
    const ord = me.slice().sort((a, b) => fleetPower(B, b) - fleetPower(B, a)), f0 = ord[0], fp = flankPt(), ff = B.F.find((q) => q.side !== sd && fleetAlive(B, q) && q.ships.includes(sd ? B.me.id : B.foeFlag));
    mv(f0, fp.x, fp.y, fp.z, thenAtk(ff || foeMain)); ord.slice(1).forEach((f) => { if (!keep(f)) atk(f, foeMain); });
  }
  // 적 기함 함대는 뒤를 지킨다 (공세 · 집결이 아닐 때)
  if (sd === 1 && !["assault", "mass"].includes(pl)) { const ff = B.F.find((q) => q.side === 1 && q.ships.includes(B.foeFlag)); if (ff && fleetAlive(B, ff)) mv(ff, home.x - 1200, 0, (rnd(B) - 0.5) * 900); }
  // 양동: 한 함대가 엉뚱한 곳으로 향하다 방향을 바꾼다
  if (me.length > 3 && !first && !threatened && pl !== "defend" && rnd(B) < K.fnt * 0.45) { const f = me[(rnd(B) * me.length) | 0], fp = flankPt(); mv(f, fp.x * 0.6, fp.y, fp.z, thenAtk(foeMain)); }
  C.next = B.t + (first ? 38 : 34 + rnd(B) * 22) * K.rep;
}
function cmdTick(B, C) { if (B.t >= C.next) plan(B, C); }
// 모이는 계획: 충분히 모였으면 공세로
function massTick(B, C) {}

// ── 전투를 dt 초 진행한다 ──
export function step(B, dt) {
  if (B.over) return;
  B.t += dt;
  B.in.msl = 1; B.in.fire = 1;
  scenTick(B, dt); mileTick(B); cannonTick(B, dt);
  // 증원
  for (const sd of [0, 1]) { const q = B.rq[sd]; while (q.length && B.t >= q[0].t) reinforce(B, sd, q.shift()); }
  // 지휘관
  frontTick(B, dt); streamTick(B, dt);
  // 우리 기함 조종
  playerStep(B, B.me, dt);
  // 함대 · 함선
  for (const f of B.F) fleetStep(B, f, dt);
  const sK = (sd) => (sd === 0 && B.strat === "wall" ? 2 : 1);
  for (const s of B.S) {
    if (s.dead) continue;
    if (s.warp > 0) { s.warp -= dt; continue; }
    const C = CL[s.k];
    if ((s.fT -= dt) <= 0) { s.fT = 0.5 + rnd(B) * 0.3; refoe(B, s); }
    if (s.k !== "sta" && !s.me && s.fl >= 0) { const f = B.F[s.fl]; if (f.lead !== s.id) followStep(B, s, dt, f.side === 0 && B.strat === "raid" ? 1.18 : 1); else if (B.auto === undefined) { /* 대장은 fleetStep 이 몬다 */ } }
    // 보호막 재생 · 정거장 수리
    s.shT += dt; if (s.shT > 5 && s.sh < s.shM && !s.nosh) s.sh = Math.min(s.shM, s.sh + s.shM * 0.025 * sK(s.side) * dt);
    if (s.k !== "sta" && s.hp < s.hpM) { const st = B.S[s.side ? B.foeSta : B.mySta]; if (st && !st.dead && !(s.side && B.noRe) && Math.hypot(st.x - s.x, st.y - s.y, st.z - s.z) < 800) s.hp = Math.min(s.hpM, s.hp + s.hpM * 0.012 * dt); }
    // 주포
    if (C.bm) {
      if (s.bT > 0) { s.bT -= dt; beamTick(B, s, dt); if (s.bT <= 0) { s.bT = 0; s.bc = 0; } }
      else {
        const bm = C.bm; s.bc = Math.min(1, s.bc + dt / bm.chg);
        if (!s.me && s.bc >= 1) {   // 자동 사격: 사거리 안의 대형함 가운데 가장 가까운 것
          const e = s.fc[0] && B.S[s.fc[0].id]; if (e && s.fc[0].d < bm.rng * 0.95) { fwd(s, _f); const dx = e.x - s.x, dy = e.y - s.y, dz = e.z - s.z, d = s.fc[0].d; if ((dx * _f.x + dy * _f.y + dz * _f.z) / d > (s.k === "sta" ? -1 : -0.2)) { s.bT = bm.dur; s.bt = e.id; s.bdmg = 1; ev(B, { t: "beam", id: s.id, big: s.k === "flag" || s.k === "sta" ? 1.6 : s.k === "bat" ? 1.2 : 1 }); } }
        }
      }
    }
    fireTurrets(B, s, dt); if (C.ms && !s.me) fireMissiles(B, s, dt);
    if (s.side && B.rep && s.hp < s.hpM) s.hp = Math.min(s.hpM, s.hp + s.hpM * 0.004 * dt);
    if (C.hang) {
      if (s.fh > 0 && s.fi < C.hang && (s.lcd -= dt) <= 0 && (s.fc[0] && s.fc[0].d < 3200 || s.ff.length || B.t < 2)) { s.lcd = 0.5; launch(B, s, 2); }
      if (s.fh + s.fi < C.hang && !(s.side && B.noRe) && (s.rcd -= dt) <= 0) { s.rcd = (s.k === "car" ? 1.6 : 2.6) / (s.side ? FI_RE : 1); s.fh++; }
    }
  }
  for (const f of B.FI) if (!f.dead) fighterStep(B, f, dt);
  // 전투기 정리 (죽은 것은 목록에서 빼지 않는다 — id 가 번호이므로 가끔 한꺼번에 줄인다)
  if (B.FI.length > 400 && B.t - (B.fiClean || 0) > 20) { B.fiClean = B.t; /* id 유지를 위해 비우지 않는다 */ }
  missileStep(B, dt);
  // 전력 · 승패
  B.pwA = ratio(B, 0); B.pwE = ratio(B, 1);
  winCheck(B);
}
function playerStep(B, s, dt) {
  if (s.dead) return; const C = CL.flag, I = B.in;
  if (!B.auto) {
    s.thr = clamp(s.thr + I.dthr * dt * 0.6, -0.3, 1); I.dthr = 0;
    const lg = Math.min(1, dt / C.lag);
    s.yr += (clamp(I.yaw, -1, 1) * C.tr - s.yr) * lg; s.pr += (clamp(I.pit, -1, 1) * C.tr * 0.75 - s.pr) * lg;
    advance(s, s.thr * C.v * (B.strat === "raid" ? 1.18 : 1), dt);
  } else {
    // 자동 조종(시험 · 봇): 아군 대형함의 중심에서 조금 앞에 서서 가장 가까운 대형함을 향한다
    let cx = 0, cy = 0, cz = 0, n = 0; for (const q of B.S) if (!q.dead && q.side === 0 && q !== s && isCap(q) && q.k !== "des") { cx += q.x; cy += q.y; cz += q.z; n++; }
    if (n) { cx /= n; cy /= n; cz /= n; } else { cx = s.x; cy = s.y; cz = s.z; }
    const e = s.fc[0] && B.S[s.fc[0].id] || B.S[B.foeFlag];
    if (e && !e.dead) {
      const d = Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z), hx = e.x - cx, hz = e.z - cz, hl = Math.hypot(hx, hz) || 1, gx = laneX(B, 1) - 880, gz = 0, gd = Math.hypot(gx - s.x, gz - s.z);
      if (gd < 260) steer(s, e.x, e.y, e.z, C.v * 0.12, dt, 1); else steer(s, gx, 0, gz, gd > 300 ? C.v * 0.75 : C.v * 0.2, dt, 1);
    }
  }
  // 미사일: 누르면 잠근 적(없으면 가장 가까운 적)에게 일제 사격
  if (s.mcd > 0) s.mcd -= dt;
  if (I.msl) { I.msl = 0; const t = B.lock >= 0 && B.S[B.lock] && !B.S[B.lock].dead ? B.S[B.lock] : s.fc[0] && B.S[s.fc[0].id]; if (s.mcd <= 0 && t && B.M.length < 140) { s.mcd = CL.flag.ms.cd; launchMsl(B, s, t); } }
  // 주포: 충전은 자동 · 누르면 발사 (절반 넘게 찼을 때부터 · 덜 찬 만큼 약하다)
  if (s.bT > 0) return;
  let ok = I.fire && s.bc >= 0.5 && C.bm;
  if (ok && B.auto) { const e = s.fc[0] && B.S[s.fc[0].id]; if (!e) ok = false; else { fwd(s, _f); const d = s.fc[0].d; ok = d < C.bm.rng * 0.95 && (((e.x - s.x) * _f.x + (e.y - s.y) * _f.y + (e.z - s.z) * _f.z) / d) > 0.985; } }
  if (ok) { s.bT = C.bm.dur; s.bdmg = s.bc; s.bt = -1; ev(B, { t: "beam", id: s.id, big: 1.9 * (0.6 + 0.4 * s.bc) }); }
}
// 우리 기함의 주포를 쏜다(UI 가 누르는 순간 한 번)
export function fireMain(B) { B.in.fire = 1; }
export const mslReady = (B) => B.me.mcd <= 0;
function winCheck(B) {
  if (B.over) return;
  const a = B.pwA, e = B.pwE, done = progress(B) >= 1;
  if (B.pl && B.pl[B.pl.length - 1] && B.ph.i >= B.pl.length) B.over = { win: true, why: "obj" };
  else if (e < 0.02 && B.t > 60) B.over = { win: true, why: "fleet" };
  else if (B.fr.every((L) => L.st === 1)) B.over = { win: true, why: "front" };
  else if (B.me.dead) B.over = { win: false, why: "flag" };
  else if (B.fr.every((L) => L.st === -1) || a < 0.01 && B.t > 60) B.over = { win: false, why: "collapse" };
  else if (B.t >= B.dur) B.over = { win: done || frontAvg(B) > 0.2, why: "time" };
}

// ══════════════════════════════════════════════════════════════════════════
//  구역 시나리오 진행 · 약점 · 주포 지원  (B: 구역 전투)
// ══════════════════════════════════════════════════════════════════════════
const WPN = { flag: [4, 3, 1, 1], bat: [4, 3, 1, 1], cru: [3, 2, 1, 1], des: [2, 2, 0, 0], car: [3, 3, 1, 1], sta: [6, 0, 2, 1] };
const wpOf = (k) => { const w = WPN[k]; return w ? { tur: w[0], eng: w[1], gen: w[2], brg: w[3] } : null; };
const WAVES = { mid: [["bat", "cru", "cru", "des", "des"], ["cru", "cru", "car", "des"]], big: [["bat", "bat", "cru", "cru", "des", "des"], ["bat", "cru", "cru", "car", "des", "des"], ["cru", "cru", "cru", "des", "des", "des"]] };
// 시나리오 준비: 표적 · 참조 함선을 정하고 첫 단계를 시작한다
function initScen(B, sc) {
  const used = new Set(), pick = (sd, k) => { for (const s of B.S) if (!s.dead && s.side === sd && s.k === k && !used.has(s.id)) { used.add(s.id); return s; } return null; };
  const tg = sc.tg === "flag" ? B.S[B.foeFlag] : sc.tg === "sta" ? B.S[B.foeSta] : pick(1, sc.tg) || pick(1, "cru") || pick(1, "bat") || B.S[B.foeFlag];
  used.add(tg.id); B.tg = tg; B.ref.tg = tg.id; tg.tag = "tg";
  const refs = { relay: () => pick(1, "des"), supply: () => pick(1, "car"), jam: () => pick(1, "cru") || pick(1, "des"), bcn: () => pick(1, "des") };
  const L = (B.pl = sc.ph()); L.push(ph("front", 100, { say: "c|다 같이 밀자. 뒤에 아무도 남지 마." }));   // 마지막은 언제나 전선 돌파
  for (const P of L) { if (P.ref && P.ref !== "tg" && B.ref[P.ref] === undefined) { const s = refs[P.ref](); if (s) { B.ref[P.ref] = s.id; s.tag = P.ref; } } }
  for (const P of L) P.v = 0;
  B.sinkIdx = L.findIndex((P) => P.k === "sink" && P.ref === "tg");
  B.ph = { i: -1, n: L.length, t0: 0, ms: 0 };
  B.cn = { cred: 0, max: 3, st: "idle", t: 0, dur: 0, tgt: -1, from: -1, mark: 0, cd: 0, used: 0, lock: L.some((P) => P.ref === "jam") ? 1 : 0, ready: 0 };
  tg.lk = 0.15;
  startPhase(B, 0);
}
function startPhase(B, i) {
  const P = B.pl[i]; B.ph.i = i; B.ph.t0 = B.t; P.t0 = B.t;
  P.b0 = P.k === "air" ? B.fk[1] : P.k === "tur" ? B.wk.tur : 0; P.v = 0; P.res = undefined;
  if (P.k === "esc") { const c = B.S.find((s) => !s.dead && s.side === 0 && s.k === "car"); B.esc = c ? c.id : -1; if (c) { c.tag = "esc"; for (const k of ["hp", "hpM", "sh", "shM"]) c[k] *= 1.6; } }
  B.pev.push({ t: "ph", i, k: P.k, n: P.n, op: P.op || PHT[P.k][0], ln: (P.ref && P.ref !== "tg" ? REFN[P.ref] + " 격침" : PHT[P.k][1]).replace("{n}", P.n), say: P.say || "", tl: P.tl || 0, ref: P.ref ? B.ref[P.ref] : -1, N: B.pl.length });
  if (P.k === "pts") B.pv = 0;
  for (const e of P.on || []) fx(B, e);
  // 아군 지원: 표시된 함선을 아군 함대가 공격한다
  allySupport(B, P);
}
function allySupport(B, P) {
  const id = P.ref ? B.ref[P.ref] : -1; if (id === undefined || id < 0) return;
  const t = B.S[id]; if (!t || t.dead) return;
  let n = 0; for (const f of B.F) { if (!f.mine || f.id === 0 || !fleetAlive(B, f)) continue; if (n++ >= 1) break; f.sup = B.t; f.ord = { k: "atk", tf: -1, tgt: id, src: "ai", t: B.t, then: null }; }
  P.sup = B.t;
}
function spawnWave(B, sd, size, o = {}) {
  const sg = sd ? -1 : 1, list = WAVES[size] || WAVES.mid, flank = o.flank, z = flank ? (rnd(B) < 0.5 ? 1 : -1) * 2800 : (rnd(B) - 0.5) * 2600;
  const x = o.far ? (sd ? 5300 : -5300) : flank ? 800 : (sd ? 4200 : -4200), y = (rnd(B) - 0.5) * 500;
  const out = [];
  list.forEach((tpl, i) => {
    const f = mkFleet(B, sd, tpl.slice(), `${sd ? "적" : "아군"} ${size === "big" ? "대함대" : "증원"} ${i + 1}`, x + (i - 1) * sg * 260, y + (i % 2 ? 120 : -100), z + (i - 1) * 700, sd ? -PI / 2 : PI / 2, 1);
    f.mine = sd === 0 ? 1 : 0; f.rein = 1;
    for (const id of f.ships) { const s = B.S[id]; s.warp = (o.far ? 8 : 3) + (rnd(B) * 1.5) + i * 0.4; s.fwarp = s.warp; if (sd) { s.hp *= 1; } ev(B, { t: "warp", id, side: sd, far: o.far ? 1 : 0 }); }
    if (flank) f.ord = { k: "atk", tf: -1, tgt: sd ? B.me.id : B.foeSta, src: "ai", t: B.t };
    out.push(f);
  });
  B.pwT[sd] += out.reduce((a, f) => a + f.ships.reduce((q, id) => q + (CAPK.includes(B.S[id].k) ? CL[B.S[id].k].pw : 0), 0), 0);
  return out;
}
const say = (B, t) => B.pev.push({ t: "say", l: t });
function fx(B, e) {
  if (e.e === "warp" || e.e === "ally") {
    const sd = e.e === "ally" ? 0 : e.sd;
    B.sch.push({ t: B.t + (e.delay || 0), sd, size: e.size, far: e.far, flank: e.flank, tag: e.tag || "", giant: 0 });
    if (e.alert) B.pev.push({ t: "alert", sd, txt: e.alert, delay: e.delay || 0, big: e.size === "big" });
  } else if (e.e === "giant") {
    B.sch.push({ t: B.t + (e.delay || 0), sd: 1, size: "giant", far: 1, tag: "sup", giant: 1 });
    if (e.alert) B.pev.push({ t: "alert", sd: 1, txt: e.alert, delay: e.delay || 0, big: true });
  } else if (e.e === "cut") {
    const n = B.sch.length; B.sch = B.sch.filter((q) => q.tag !== "sup"); B.rq[1] = B.rq[1].filter((q) => q.tag !== "sup");
    B.br.cut = 1; if (n !== B.sch.length) B.pev.push({ t: "note", txt: "적 지원 함대 워프 취소" });
  } else if (e.e === "cn") { B.cn.cred = Math.min(B.cn.max, B.cn.cred + (e.v || 1)); B.cn.lock = 0; B.pev.push({ t: "note", txt: "기함 주포 지원 가능" }); }
  else if (e.e === "noRe") { B.noRe = 1; B.br.noRe = 1; B.pev.push({ t: "note", txt: "적 수리·재출격 중단" }); }
  else if (e.e === "rep") { B.rep = 1; B.br.rep = 1; }
  else if (e.e === "say") say(B, e.t);
}
function schedTick(B) {
  for (let i = B.sch.length - 1; i >= 0; i--) {
    const q = B.sch[i]; if (B.t < q.t) continue; B.sch.splice(i, 1);
    if (q.giant) {
      const f = mkFleet(B, 1, ["flag", "cru", "cru", "des"], "거대 기함 함대", 5300, 100, (rnd(B) - 0.5) * 1800, -PI / 2, 1);
      for (const id of f.ships) { const s = B.S[id]; s.warp = 9 + (id & 3) * 0.4; s.fwarp = s.warp; ev(B, { t: "warp", id, side: 1, far: 1 }); }
      const g = B.S[f.lead]; g.hp *= 1.6; g.hpM *= 1.6; g.sh *= 1.4; g.shM *= 1.4; g.giant = 1; B.pwT[1] += 14; B.pev.push({ t: "arrive", sd: 1, txt: "거대 기함 출현", giant: 1, id: g.id });
      continue;
    }
    const sd = q.sd, K = B.K;
    spawnWave(B, sd, q.size, q);
    B.pev.push({ t: "arrive", sd, txt: sd ? (q.size === "big" ? "적 대함대 도착" : "적 증원 도착") : "아군 증원 도착", big: q.size === "big" });
    void K;
  }
}
// 단계 진행값
function phaseVal(B, P) {
  switch (P.k) {
    case "air": return B.fk[1] - P.b0;
    case "tur": return B.wk.tur - P.b0;
    case "gen": return B.tg.wp.gen <= 0 ? 1 : 0;
    case "eng": return B.tg.wp.eng <= 0 ? 1 : 0;
    case "sink": { const s = B.S[B.ref[P.ref]]; return !s || s.dead ? 1 : 0; }
    case "esc": { const c = B.S[B.esc]; return c && !c.dead ? Math.min(P.n, B.t - P.t0) : 0; }
    case "front": return B.fr.every((L) => L.st === 1) ? 100 : Math.min(99, (frontAvg(B) + 1) * 50);
    case "pts": return B.pv || 0;
    case "sur": return Math.min(P.n, B.t - P.t0);
  }
  return 0;
}
export function progress(B) {
  if (!B.pl) return 0;
  let a = 0; const n = B.pl.length;
  for (let i = 0; i < n; i++) { const P = B.pl[i]; a += i < B.ph.i ? 1 : i === B.ph.i ? Math.min(1, phaseVal(B, P) / P.n) : 0; }
  return a / n;
}
function scenTick(B, dt) {
  if (!B.pl || B.ph.i >= B.pl.length) return;
  schedTick(B);
  // 표적함 잠금: 앞 단계가 끝나기 전에는 쉽게 가라앉지 않는다
  const tg = B.tg; if (tg && !tg.dead) tg.lk = B.ph.i < B.sinkIdx ? 0.14 : 1;
  const P = B.pl[B.ph.i], v = phaseVal(B, P); P.v = v;
  // 아군 지원 갱신 (20초마다)
  if (P.sup !== undefined && B.t - P.sup > 20) allySupport(B, P);
  // 타임어택
  let done = v >= P.n, failed = false;
  if (P.tl && !done && B.t - P.t0 >= P.tl) { done = true; failed = true; }
  if (P.k === "esc") { const c = B.S[B.esc]; if (!c || c.dead) { B.over = { win: false, why: "esc" }; return; } }
  if (!done) return;
  for (const e of (failed ? P.no : P.ok) || []) fx(B, e);
  P.res = !failed; for (const L of B.fr) L.v = clamp(L.v + (failed ? -0.1 : 0.06), -0.99, 0.99);
  B.pev.push({ t: "phdone", i: B.ph.i, ok: !failed, tl: P.tl || 0 });
  B.br[P.ref || P.k] = failed ? 0 : 1;
  if (B.ph.i + 1 >= B.pl.length) { B.over = { win: true, why: "plot" }; B.ph.i = B.pl.length; return; }
  startPhase(B, B.ph.i + 1);
}
// 마일스톤(25/50/75/100%) · 주포 충전 점수
function mileTick(B) {
  const pr = progress(B), m = Math.floor(pr * 4 + 1e-6);
  if (m > B.ph.ms) { B.ph.ms = m; B.pev.push({ t: "ms", v: m * 25 }); if (m === 1 || m === 2) { B.cn.cred = Math.min(B.cn.max, B.cn.cred + 1); if (!B.cn.lock) B.pev.push({ t: "note", txt: "기함 주포 충전 가능" }); } }
}
// ── 플레이어 활약 (modes/fleetwar.js 가 부른다) ──
export function weakHit(B, id, kind) {
  const s = B.S[id]; if (!s || s.dead || !s.wp || s.wp[kind] <= 0) return false;
  s.wp[kind]--; B.wk[kind]++; laneBoost(B, s.z, kind === "brg" ? 0.35 : 0.22);
  const hull = (f) => { s.hp -= s.hpM * f; if (s.hp <= 0) kill(B, s, B.me); };
  if (kind === "tur") { s.tuk = Math.max(0.15, s.tuk * 0.72); hull(0.025); }
  else if (kind === "gen") { s.sh = 0; s.nosh = 1; hull(0.04); }
  else if (kind === "eng") { s.vk = s.wp.eng <= 0 ? 0.12 : s.vk * 0.62; hull(0.06); }
  else if (kind === "brg") { s.tuk *= 0.7; hull(0.16); }
  ev(B, { t: "wp", id, kind });
  return true;
}
// 드론 격추 반영: 가까운 적(아군) 전투기를 하나 떨어뜨린다
export function fighterDown(B, side, x, y, z) {
  let best = null, bd = 1e12;
  for (const f of B.FI) { if (f.dead || f.side !== side) continue; const d = (f.x - x) ** 2 + (f.y - y) ** 2 + (f.z - z) ** 2; if (d < bd) { bd = d; best = f; } }
  if (best) hurtFi(B, best, 999);
  if (side === 1) laneBoost(B, z, 0.1);
  return !!best;
}
export function visitPoint(B) { B.pv = (B.pv || 0) + 1; }
// 함선 전체에 주는 직접 피해 (드론 레이저가 선체에 맞았다)
export function hullHit(B, id, dmg) { const s = B.S[id]; if (s && !s.dead && s.warp <= 0) hurt(B, s, dmg, B.me); }
// 한 방에 가라앉힌다 (동력로 폭발 · 적 기함 주포) · 다른 선체와 부딪힘 (f: 최대 내구의 비율, die: 가라앉을 수 있는가)
export function sink(B, id) { const s = B.S[id]; if (s && !s.dead) kill(B, s, s.side ? B.me : null); }
export function ram(B, id, f, die = true) { const s = B.S[id]; if (!s || s.dead || s.warp > 0) return; s.sh = Math.max(0, s.sh - s.shM * f); s.hp = Math.max(die ? 0 : s.hpM * 0.1, s.hp - s.hpM * f); s.shT = 0; if (s.hp <= 0) kill(B, s, s.side ? B.me : null); }
export const hullPct = (s) => (s.hp + s.sh) / (s.hpM + s.shM);

// ── 아군 기함 주포 지원 ──
//  aim(B, 표적 번호, dt): 드론이 표적을 겨눈 채 2.2초 버티면 '표적 지시' 완료 → 6초 충전 → 2.4초 발사. 구역당 크레딧 1~3 · 쿨다운 45초
export function cannonSrc(B) { const m = B.S[B.me.id]; if (m && !m.dead) return m; for (const s of B.S) if (!s.dead && s.side === 0 && (s.k === "bat" || s.k === "sta")) return s; return null; }
export function cannonReady(B) { const c = B.cn; return !!c && c.st === "idle" && c.cd <= 0 && c.cred > 0 && !c.lock && !!cannonSrc(B); }
export function cannonAim(B, id, dt) {
  const c = B.cn; if (!c || c.st !== "idle") return;
  const t = id >= 0 ? B.S[id] : null;
  if (!cannonReady(B) || !t || t.dead || t.side !== 1 || !isCap(t) && t.k !== "sta" || t.warp > 0) { c.mark = Math.max(0, c.mark - dt * 2); c.mid = -1; return; }
  if (c.mid !== id) { c.mid = id; c.mark = 0; }
  c.mark += dt;
  if (c.mark >= 2.2) { const from = cannonSrc(B); c.st = "charge"; c.t = 0; c.dur = 6; c.tgt = id; c.from = from.id; c.cred--; c.used++; c.mark = 0; ev(B, { t: "cn", st: "charge", id }); B.pev.push({ t: "cn", st: "charge" }); }
}
function cannonTick(B, dt) {
  const c = B.cn; if (!c) return;
  if (c.cd > 0) c.cd -= dt;
  if (c.st === "idle") return;
  const from = B.S[c.from], tg = B.S[c.tgt];
  if (!from || from.dead || !tg || tg.dead) { if (c.st === "charge" && (!from || from.dead)) { c.cred++; } c.st = "idle"; c.cd = 10; c.tgt = -1; return; }
  c.t += dt;
  if (c.st === "charge" && c.t >= c.dur) { c.st = "fire"; c.t = 0; c.dur = 2.4; B.pev.push({ t: "cn", st: "fire" }); ev(B, { t: "cn", st: "fire", id: c.tgt }); }
  else if (c.st === "fire") {
    // 빔 방향: 포구 → 표적 (경로 위의 적 대형함 최대 3척)
    const dx = tg.x - from.x, dy = tg.y - from.y, dz = tg.z - from.z, d = Math.hypot(dx, dy, dz) || 1, ux = dx / d, uy = dy / d, uz = dz / d;
    c.dx = ux; c.dy = uy; c.dz = uz; c.len = d + tg.r;
    const hits = rayHits(B, from, from.x, from.y, from.z, ux, uy, uz, c.len + 80, []);
    const env = Math.min(1, c.t / 0.5) * Math.min(1, (c.dur - c.t) / 0.5);
    hits.forEach((h, i) => {
      if (i >= 3) return; const e = h.e, total = (e.hpM + e.shM) * (e === tg ? 1.0 : 0.5) / Math.pow(i + 1, 0.4);
      const per = total * dt / c.dur * (0.4 + 0.6 * env);
      const floor = e === B.tg && B.ph.i < B.sinkIdx ? e.hpM * 0.1 : 0;
      if (e.sh > 0) { const a = Math.min(e.sh, per); e.sh -= a; e.shT = 0; e.hp -= (per - a) } else e.hp -= per;
      if (e.hp < floor) e.hp = floor;
      if (e.hp <= 0) kill(B, e, B.me);
    });
    if (c.t >= c.dur) { c.st = "idle"; c.cd = 45; c.tgt = -1; }
  }
}

// ── 판 끝 정산 ──
export function zoneOutcome(B) {
  const o = B.over || { win: false, why: "retreat" };
  return { win: !!o.win, why: o.why, t: Math.round(B.t), kills: B.kills, lost: B.lost, fk: B.fk[1], wk: B.wk.tur + B.wk.gen + B.wk.eng + B.wk.brg, pr: Math.round(progress(B) * 100), ratio: [Math.round(ratio(B, 0) * 100), Math.round(ratio(B, 1) * 100)], br: B.br, cn: B.cn ? B.cn.used : 0 };
}
export { ratio as ratio_ };

// ── 시험·봇 ──
//  드론 대신 규칙 봇: 몇 초마다 가까운 적 함선의 약점을 하나씩 부수고, 전투기를 떨어뜨리고, 신호점을 지나고, 표적을 지시해 주포 지원을 부른다
export function autoDrone(B, o = {}) {
  const dt = o.dt || 0.25;
  B._ad = (B._ad || 0) + dt; if (B._ad < (o.every || 5)) return; B._ad = 0;
  const wl = B.fr.indexOf(B.fr.reduce((a, b) => (b.v < a.v ? b : a))); B.dr = { x: laneX(B, wl), z: LZ[wl], on: 1 };   // 가장 밀리는 줄을 돕는다
  const all = B.S.filter((s) => !s.dead && s.side === 1 && s.wp && s.warp <= 0), near = all.filter((s) => laneAt(s.z) === wl), foes = near.length ? near : all;
  const P = B.pl && B.pl[B.ph.i];
  if (P && P.k === "pts") visitPoint(B);
  const tgt = (P && (P.k === "gen" || P.k === "eng") && B.tg && !B.tg.dead) ? B.tg : foes[(rnd(B) * foes.length) | 0];
  if (tgt) { for (const k of P && P.k === "eng" ? ["eng"] : P && P.k === "gen" ? ["gen"] : ["tur", "tur", "eng", "gen", "brg"]) if (weakHit(B, tgt.id, k)) break; }
  fighterDown(B, 1, tgt ? tgt.x : 0, tgt ? tgt.y : 0, tgt ? tgt.z : 0); fighterDown(B, 1, 0, 0, 0);
  if (o.cannon && B.cn && cannonReady(B) && B.tg && !B.tg.dead) cannonAim(B, B.tg.id, 3);
  const rf = P && P.ref && B.S[B.ref[P.ref]]; if (rf && !rf.dead && o.focus !== false) hullHit(B, rf.id, 900);
}
export function runZone(spec, o = {}) {
  const B = makeBattle(spec); B.auto = 1; const dt = o.dt || 0.25;
  while (!B.over) { step(B, dt); if (!o.passive) autoDrone(B, { dt, cannon: o.cannon !== false, every: o.every }); B.ev.length = 0; B.pev.length = 0; }
  return B;
}
// 구역의 전투 사양: 궤도 전황의 병력 · 시나리오
export function zoneSpec(st, i) {
  const O = st.orb, z = O.Z[i], d = zonesOf(O.p)[i];
  return { p: O.p, zi: i, seed: (O.seed ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(z.fought + 1, 0x27d4eb2f)) | 0, diff: st.diff, scen: d.scen, a: Math.max(2, z.a), e: Math.max(2.5, z.e), core: d.core, k: d.k };
}
