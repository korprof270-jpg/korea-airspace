// 함대전 (미션 모드 "fleetwar") — 규칙과 전투 계산만 둔다. 화면·3D 와 무관 (fleetwarui.js · fleetwarmap.js · fleetwarholo.js · fleettacview.js · tools/dev/fleetwar-bot.mjs 가 쓴다)
//  · 태양계 전쟁(war): 행성 일곱의 겉면 칸 + 그 사이를 채우는 육각 우주 칸(mapOf)이 전장 하나. 우리 · 휴마 연합 나라들 · 기계제국이 땅을 나눠 갖고 턴을 넘길 때마다 모두 함께 움직인다(warStep)
//    내 함대 하나에만 명령한다(command: 이동 · 공격 · 방어 · 매복 · 폭격). 나머지 함대는 특징에 따라 스스로 움직인다. 이동 시간은 기동력과 땅에 따라 다르고(stepT), 옆이나 뒤에서 치면 더 세다(sideOf · FLK)
//    기계제국 본거지를 무너뜨리면 승리, 우리 기지를 뺏기거나 30분(WAR_T)이 지나면 패배. 이기면 다음 전쟁이 한 단계 어렵고 판도 새로 짜인다(finishWar). 함대 강화와 점수는 이어진다
//    기계제국은 모두의 적이다. 나라와는 우리가 하기에 따라 동맹 · 중립 · 적대가 된다(rel). 나라마다 함대 수 · 역할 · 능력치가 다르다(fleetform.js NATIONS · ROLES)
//  · 내 함대가 적 함대와 맞닿으면 시간이 멈추고 전투판으로 들어간다(ctSpec → fleettac.js → ctEnd). 화면은 턴마다 TN 초씩만 흘린다
//  · B(makeBattle · step)는 점령전의 하늘 싸움과 규칙 점검이 쓰는 큰 함대 전투다. 함선 약점(포탑·엔진·실드 발생기·함교) 파괴가 격침에 보태진다
//    구역 전투는 시나리오(SCEN)대로 2~4단계로 진행 — 지원 함대 워프·측면 매복·거대 기함 출현·아군 대함대 도착 같은 반전과, 제한 시간 안에 중계함/보급선/비컨/재머를 부수면 상황이 바뀌는 분기(타임어택)가 있다
//  · 아군 기함 주포 지원(집속 레이저): 표적을 지시하면 충전 → 발사. 구역당 1~3회
//  · 저장: records.fleetwar (v 19 — 그전 저장은 버리고, 행성별로 싸우던 저장은 함대 강화만 남기고 새 전쟁으로 연다). 드론 전투는 저장하지 않는다(나가면 그 싸움은 하던 대로 이어진다)
import * as FF from "./fleetform.js";
import * as FH from "./fleetform.js";
export { FF };
import { records, save } from "./config.js";
import * as TC from "./fleettac.js";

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
  flag: { name: "기함", len: 250, hp: 2200, sh: 1500, v: 64, tr: 0.2, lag: 1.1, pw: 10, bm: { dmg: 560, rng: 3150, chg: 6, dur: 1.6 }, tu: { dmg: 12, rng: 1450, cd: 0.5, n: 6 }, ms: { n: 6, dmg: 70, cd: 12, rng: 3250 }, hang: 20 },
  bat: { name: "전함", len: 190, hp: 1500, sh: 900, v: 76, tr: 0.26, lag: 0.9, pw: 6, bm: { dmg: 360, rng: 2750, chg: 7, dur: 1.4 }, tu: { dmg: 10, rng: 1300, cd: 0.55, n: 4 }, ms: { n: 4, dmg: 60, cd: 13, rng: 2850 }, hang: 14 },
  cru: { name: "순양함", len: 130, hp: 720, sh: 400, v: 108, tr: 0.4, lag: 0.7, pw: 3, bm: { dmg: 150, rng: 2350, chg: 6, dur: 1.2 }, tu: { dmg: 8, rng: 1150, cd: 0.5, n: 3 }, ms: { n: 3, dmg: 50, cd: 12, rng: 2450 }, hang: 8 },
  des: { name: "구축함", len: 86, hp: 280, sh: 150, v: 150, tr: 0.7, lag: 0.45, pw: 1.2, bm: null, tu: { dmg: 6, rng: 1000, cd: 0.45, n: 2 }, ms: { n: 3, dmg: 45, cd: 10, rng: 2100 }, hang: 3 },
  car: { name: "항모", len: 170, hp: 1000, sh: 560, v: 64, tr: 0.22, lag: 1.0, pw: 4, bm: null, tu: { dmg: 6, rng: 1100, cd: 0.6, n: 3 }, ms: null, hang: 44 },
  sta: { name: "정거장", len: 360, hp: 7000, sh: 4000, v: 0, tr: 0, lag: 1, pw: 0, bm: { dmg: 380, rng: 3150, chg: 8, dur: 1.5 }, tu: { dmg: 10, rng: 1450, cd: 0.4, n: 8 }, ms: { n: 6, dmg: 60, cd: 11, rng: 3100 }, hang: 24 },
  fi: { name: "전투기", len: 16, hp: 32, sh: 0, v: 430, tr: 2.6, lag: 0.12, pw: 0.08 },
};
// ── 함선의 역할 ──
//  같은 선체라도 맡은 일이 다르다. 역할 함선에는 눈에 띄는 장비(안테나 · 레이더 · 고리 · 크레인 …)가 있고, 장비가 부서지거나 배가 가라앉으면 그쪽 함대가 그 능력을 잃는다
//  com 지시가 빨라진다 · rad 멀리서 정확히 쏜다 · shd 앞줄을 방패로 감싼다 · aa 미사일과 전투기를 막는다 · rep 다친 배를 고친다 · ew 날아오는 미사일을 빗나가게 한다
export const ROLE = {
  com: { name: "통신함", mk: "큰 접시 안테나", job: "함대에 지시를 전한다", out: "지시와 증원이 늦어진다", lost: ["우리 지시가 늦어진다", "적 지시가 늦어진다"], say: "c|큰 안테나 단 배가 통신함이야. 부수면 적 명령이 늦어져." },
  rad: { name: "레이더함", mk: "돌아가는 넓은 판", job: "멀리 있는 적을 찾아 준다", out: "포와 미사일이 멀리 못 나간다", lost: ["우리 포가 멀리 못 쏜다", "적 포가 멀리 못 쏜다"], say: "o|넓은 판이 도는 배가 레이더함이에요. 부수면 적 포가 멀리 못 쏴요." },
  shd: { name: "방패함", mk: "육각 틀", job: "앞줄 배들이 받는 피해를 줄인다", out: "앞줄이 맨몸이 된다", lost: ["우리 앞줄 방패가 꺼졌다", "적 앞줄 방패가 꺼졌다"], say: "c|육각 틀 달린 방패함이 앞줄을 감싸고 있어. 저것부터 치우자." },
  aa: { name: "방공함", mk: "촘촘한 작은 포", job: "미사일과 전투기를 막는다", out: "미사일과 전투기가 그대로 들어온다", lost: ["우리 하늘이 뚫렸다", "적 하늘이 열렸다"], say: "o|방공함 때문에 우리 전투기가 접근을 못 해요. 처리해 주세요." },
  rep: { name: "수리함", mk: "노란 줄 크레인", job: "뒤에서 다친 배를 고친다", out: "다친 배를 못 고친다", lost: ["우리 배를 못 고친다", "적이 배를 못 고친다"], say: "o|뒤쪽 수리함이 부서진 배를 계속 고치고 있어요. 먼저 막아야 해요." },
  ew: { name: "교란함", mk: "뾰족한 가시", job: "날아오는 미사일을 빗나가게 한다", out: "미사일이 제대로 맞는다", lost: ["적 미사일이 바로 들어온다", "우리 미사일이 제대로 맞는다"], say: "o|교란함 때문에 미사일이 계속 빗나가요. 저 배를 멈춰 주세요." },
};
// 적만 쓰는 배: 충각함 · 미사일함 · 저격함 · 문지기함 (행성이 깊어질수록 섞여 나온다)
Object.assign(ROLE, {
  ram: { name: "충각함", mk: "두꺼운 뿔", job: "우리 배로 돌진해 들이받는다", out: "들이받지 못한다", foe: 1 },
  mis: { name: "미사일함", mk: "등에 진 발사통", job: "미사일을 쏟아붓는다", out: "미사일을 못 쏜다", foe: 1 },
  snp: { name: "저격함", mk: "배보다 긴 포", job: "멀리서 큰 포를 쏜다", out: "긴 포를 못 쏜다", foe: 1 },
  gat: { name: "문지기함", mk: "이중 고리", job: "워프 문을 열어 함대를 부른다", out: "문이 닫힌다", foe: 1 },
});
const FOEMIX = [["ram"], ["mis"], ["snp", "ram"], ["ram", "mis"], ["mis", "snp"], ["ram", "snp", "mis"], ["ram", "mis", "snp"]], RHULL = { des: "ram", cru: "mis", bat: "snp" };
const SNPB = { dmg: 520, rng: 4100, chg: 10, dur: 2 };
const bmOf = (s) => (s.rl === "snp" && s.wp.mod > 0 ? SNPB : CL[s.k].bm);
// 적 편성을 행성에 맞게 섞는다
function foeMix(B, tpl) { const M = FOEMIX[B.p], q = 0.2 + 0.035 * B.p; let n = 0; return tpl.map((k, i) => { const r = RHULL[k]; if (!r || !M.includes(r) || i === 0 && k !== "bat" || n >= 2 || rnd(B) > q) return k; n++; return k + ":" + r; }); }
const kOf = (t) => { const i = t.indexOf(":"); return i < 0 ? t : t.slice(0, i); }, rOf = (t) => { const i = t.indexOf(":"); return i < 0 ? "" : t.slice(i + 1); };
const HPK = 3.6;   // 함선 내구 배율 (전투가 몇 분 이어지게)
const HPC = { des: 0.5, cru: 0.72 };   // 작은 함선은 더 쉽게 가라앉는다: 전장 여기저기서 폭발이 이어지고 그만큼 증원이 채운다
const FI_DMG = 3.0, FI_RNG = 520, FI_CD = 0.11, FI_VS_CAP = 0.2, TU_VS_FI = 1.5;
export const CAPK = ["flag", "bat", "cru", "des", "car"];   // 대형함(전력에 센다)

// ── 난이도 · 수치 ──
//  n 적 전력 배율 · lives 지휘력 · agg 적 공세 · tac 적 판단 간격 배율 · iq 적 판단의 오차(작을수록 정확) · fnt 양동 빈도 · rep 계획 다시 짜는 간격 배율 · gat 집결 때 이만큼 모이면 출발
const AK = { iq: 0.3, fnt: 0.4, rep: 1, gat: 0.7 };   // 아군 지휘관의 값
const DK = { easy: { n: 0.78, lives: 5, agg: 0.9, iq: 0.9, fnt: 0.1, rep: 1.4, gat: 0.4 }, normal: { n: 1.0, lives: 4, agg: 1, iq: 0.45, fnt: 0.5, rep: 1, gat: 0.65 }, mid: { n: 1.12, lives: 4, agg: 1.05, iq: 0.27, fnt: 0.6, rep: 0.9, gat: 0.7 }, hard: { n: 1.3, lives: 3, agg: 1.15, iq: 0.1, fnt: 0.8, rep: 0.75, gat: 0.8 } };
// 행성이 뒤로 갈수록 적의 체력과 화력이 오른다: 쌓아 온 강화를 따라잡고 조금 더 앞선다
const FOE_UP = [0.9, 1.02, 1.14, 1.26, 1.35, 1.44, 1.5];
const FOE_K = [0.9, 1.0, 1.08, 1.14, 1.2, 1.25, 1.24];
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
  { why: "수성 태양 집속기를 기계제국이 쥐고 있어. 우리 함대가 쓰던 동력이 거기서 나와.", pro: ["c|집속기를 못 찾으면 사흘 뒤엔 함대가 멈춰.", "o|수성 궤도에 적 함대가 넓게 깔려 있어요."], epi: "집속기를 되찾았어. 이제 함대가 다시 멀리 나갈 수 있어." },
  { why: "금성 구름 아래에 적 중계 기지가 있어. 여기만 없애면 적 함대끼리 연락을 못 해.", pro: ["o|금성 구름층에서 적 교신이 계속 잡혀요.", "c|중계 기지부터 끊자. 구름 속이니까 떨어지지 마."], epi: "적 교신이 끊겼어. 함대마다 따로 놀기 시작했네." },
  { why: "달 뒤편에 적 조선소가 생겼어. 놔두면 지구 바로 앞에서 새 함대가 나올 거야.", pro: ["c|지구 코앞에서 배를 찍어 내고 있어. 그냥 둘 순 없잖아.", "o|건조대 열두 개 가운데 아홉 개가 돌아가고 있어요."], epi: "조선소를 부쉈어. 지구 앞이 조용해졌네." },
  { why: "화성 위성에 있는 광산이 적 함대에 자재를 대고 있어. 수송로를 끊자.", pro: ["o|광산에서 나가는 수송선이 하루 스무 척이에요.", "c|수송로만 막으면 적은 부서진 배를 못 고쳐."], epi: "수송로를 끊었어. 적 공장이 하나둘 멈추고 있대." },
  { why: "공격 명령이 목성에서 나오고 있어. 지휘 함대를 찾아서 잡자.", pro: ["o|명령 신호를 따라가니 목성 폭풍 뒤였어요.", "c|거기 숨어 있었네. 폭풍 뚫고 들어가자."], epi: "지휘 함대를 잡았어. 그런데 진짜 사령부는 해왕성이래." },
  { why: "토성 고리를 근위 함대가 막고 있어. 여길 넘어야 해왕성으로 갈 수 있어.", pro: ["c|근위 함대야. 지금까지랑은 다를 거야.", "o|고리 파편이 많아요. 부딪히지 않게 조심하세요."], epi: "근위 함대가 물러났어. 해왕성까지 길이 열렸네." },
  { why: "해왕성에서 오메가 2호기를 만들고 있어. 완성되면 막을 방법이 없어.", pro: ["o|오메가 2호기, 선체가 거의 다 올라갔어요.", "c|움직이기 전에 부수자. 이번 한 번에 끝내는 거야."], epi: "오메가 2호기를 부쉈어. 기계제국 명령도 멎었고. 고생했어." },
];
// 이름난 지역: [이름, 지형(fwzones 틀), 시나리오, 한 줄 브리핑]. 맨 앞 = 우리 기지 · 맨 뒤 = 기계제국 본거지
const ZN = [
  [["수성 저궤도 방어선", "open", "ambush", "아군 기지 앞. 적 정찰대가 붙었다"], ["일몰선 정박지", "shade", "relay", "그늘에서 신호를 돌리는 중계함"], ["집속기 외곽", "glare", "escort", "보급 항모를 집속기까지 호위"], ["태양 집속기 허브", "dock", "jammer", "재머가 아군 포격을 막고 있다"], ["적 전초 기함", "hq", "hunt", "전초 함대 기함이 허브를 쥐고 있다"]],
  [["금성 구름 방어선", "acid", "recon", "구름 속 적 동향부터 정찰한다"], ["구름 아래 중계대", "storm", "relay", "중계 위성을 지키는 전대"], ["열풍 항로", "heat", "supply", "적 보급선이 지나는 항로"], ["중계 위성군", "relay", "beacon", "워프 비컨이 증원을 부른다"], ["중계 모함", "hq", "giant", "중계 모함에 거대 기함이 숨었다"]],
  [["지구 저궤도 방어선", "open", "reversal", "앞마당이다. 지원이 몰려온다"], ["달 뒤편 그늘", "shade", "flank", "그늘 속에 매복한 전대"], ["라그랑주 정박지", "lane", "escort", "수송 항모를 지켜 정박지로"], ["소행성 잔해대", "debris", "supply", "잔해 속 적 보급선"], ["달 뒤 건조대", "dock", "siege", "건조대 방어 요새"], ["신조 기함 건조대", "hq", "hunt", "갓 나온 기함이 건조대를 지킨다"]],
  [["화성 저궤도 방어선", "open", "beacon", "적 비컨이 증원 경로를 연다"], ["포보스 광산", "mine", "jammer", "광산 재머가 포격을 막는다"], ["데이모스 잔해", "rock", "relay", "잔해 사이 중계함"], ["먼지 폭풍대", "dust", "flank", "폭풍 속 측면 매복"], ["광석 호송로", "lane", "supply", "원료 호송선을 끊는다"], ["광산 요새", "hq", "siege", "광산을 지키는 요새"]],
  [["목성 궤도 방어선", "open", "escort", "정찰 항모를 안전하게 들인다"], ["이오 화산 그늘", "heat", "beacon", "화산 그늘의 워프 비컨"], ["에우로파 얼음대", "ice", "jammer", "얼음 사이 재머함"], ["대적점 폭풍", "storm", "recon", "폭풍 속 신호점을 찾는다"], ["가니메데 정박지", "dock", "giant", "정박지에 거대 기함 출현"], ["추적 대상 기함", "hq", "hunt", "명령을 내린 함대 기함"]],
  [["토성 궤도 방어선", "open", "jammer", "방어선에 재머가 깔렸다"], ["고리 안쪽 파편대", "ice", "flank", "고리 파편 속 매복"], ["고리 바깥 항로", "lane", "escort", "항모를 고리 밖으로 호위"], ["엔셀라두스 얼음", "ice", "relay", "얼음 위성의 중계함"], ["타이탄 구름", "acid", "ambush", "구름 속 소수 전대 기습"], ["고리 틈 요새", "well", "siege", "고리 틈에 박힌 요새"], ["근위 연대 기함", "hq", "reversal", "근위 연대 본진"]],
  [["해왕성 궤도 방어선", "open", "supply", "적 보급선을 먼저 끊는다"], ["트리톤 외곽", "ice", "beacon", "트리톤 뒤의 워프 비컨"], ["푸른 폭풍대", "storm", "ambush", "폭풍 속 기습"], ["암흑 파편대", "shade", "flank", "어둠 속 매복"], ["자기 우물", "magnet", "jammer", "자기장 재머"], ["오메가 2호기 선체", "well", "siege", "미완성 선체를 지키는 요새"], ["사령 기함 '심연'", "hq", "giant", "재건대 마지막 기함"]],
];
// ── 땅 이름 ── ZN 이름난 전장(지형과 시나리오)
const SCB = { ambush: "적이 아직 방심하고 있다", relay: "중계함이 지원을 부르고 있다", supply: "보급 항모가 머물고 있다", jammer: "재머가 아군 주포를 막는다", beacon: "워프 비컨으로 증원이 들어온다", escort: "아군 수송 항모를 지켜야 한다", flank: "옆에 매복이 있을지 모른다", recon: "적 규모를 먼저 확인해야 한다", reversal: "적이 훨씬 많다" };
// 지형이 지키는 쪽에 주는 힘
const TKD = { open: 0, lane: 0, glare: -0.05, heat: 0, rock: 0.15, debris: 0.12, ice: 0.15, shade: 0.1, mine: 0.2, cloud: 0.08, storm: 0.1, dust: 0.1, acid: 0.1, dock: 0.18, relay: 0.12, hq: 0.3, well: 0.22, magnet: 0.15 };

// ── 시나리오: 구역 전투의 단계 ──
//  ph(종류, 수, 옵션): air 적 전투기 격추 · tur 적 함선 포탑 파괴 · gen 표적함 실드 발생기 파괴 · eng 표적함 엔진 파괴 · sink 표시된 함선 격침(ref) · esc 수송 항모 호위(초) · pts 신호점 통과 · sur 버티기(초)
//      mark 표적을 겨눠 함대 일제 사격을 부른다(초) · lane 밀리는 전선 하나를 앞으로 민다 · flee 달아나는 배를 세운다 · grd 아군 배 지키기(초, who 고를 배 · back 물러나는 전대 · at 적이 그 배로 몰려온다)
//  옵션: op 작전명 · say 하달 한 줄 · tl 제한 시간(타임어택) · ref 표적 · on 단계 시작 사건 · ok/no 타임어택 성공/실패 사건
//  사건: { e: "warp", sd, size: mid|big, far, flank, delay, tag, alert } · { e: "cut" } · { e: "ally", size, delay, alert } · { e: "giant", delay, alert } · { e: "cn", v } · { e: "noRe" } · { e: "rep" } · { e: "say", t }
const ph = (k, n, o = {}) => Object.assign({ k, n }, o);
export const SCEN = {
  ambush: { name: "기습과 지원", tg: "cru", ph: () => [
    ph("mark", 8, { ref: "tg", op: "기습 포격 유도", say: "c|아직 우릴 못 봤어. 큰 배에 조준 붙여 줘. 다 같이 한꺼번에 쏠게." }),
    ph("lane", 100, { say: "c|정신없을 때 밀어붙이자. 전대 옆에 붙어.", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 40, tag: "sup", alert: "적 지원 함대 워프 감지" }] }),
    ph("sur", 45, { op: "지원 함대 막기", say: "o|적 지원 함대가 도착해요. 우리 지원이 올 때까지만 버텨 주세요.", on: [{ e: "ally", size: "big", delay: 30, alert: "아군 대함대 도착 예정" }] }),
    ph("sink", 1, { ref: "tg", say: "c|지원도 왔으니까 끝내자. 지휘하던 배를 잡아." })] },
  relay: { name: "중계함 차단", tg: "cru", ph: () => [
    ph("sink", 1, { ref: "relay", tl: 150, op: "중계함 격파", say: "o|저 중계함이 지원을 요청하고 있어요. 신호가 나가기 전에 막아야 해요.", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 142, tag: "sup", alert: "150초 뒤 적 지원 도착" }],
      ok: [{ e: "cut" }, { e: "say", t: "o|신호 끊겼습니다. 적 지원은 오지 않아요." }], no: [{ e: "say", t: "c|신호가 나갔어. 곧 지원이 올 거야. 대형 유지해." }] }),
    ph("lane", 100, { say: "c|적은 지금 서로 연락이 안 돼. 밀 수 있을 때 밀자." }),
    ph("mark", 8, { ref: "tg", say: "o|함대 포격 준비됐어요. 큰 배를 조준해 주세요." }),
    ph("sink", 1, { ref: "tg" })] },
  supply: { name: "보급선 차단", tg: "bat", ph: () => [
    ph("flee", 1, { ref: "supply", tl: 130, op: "보급 항모 도주 차단", say: "o|보급 항모가 빠져나가요! 엔진을 부수거나 격침해 주세요.",
      ok: [{ e: "noRe" }, { e: "say", t: "o|보급 항모를 잡았어요. 적은 이제 수리도 재출격도 못 해요." }], no: [{ e: "rep" }, { e: "warp", sd: 1, size: "mid", far: 1, delay: 6, alert: "적 보급 증원 도착" }, { e: "say", t: "c|놓쳤어. 저 항모, 증원 데리고 돌아올 거야." }] }),
    ph("grd", 45, { who: ["rep", "car"], op: "아군 수리함 지키기", at: 1, say: "c|이번엔 우리 수리함을 노리네. 옆에 붙어서 막아 줘." }),
    ph("gen", 1, { say: "o|전함 등 쪽에 푸른 장치가 보호막을 만들고 있어요." }),
    ph("sink", 1, { ref: "tg" })] },
  jammer: { name: "재머 파괴", tg: "bat", ph: () => [
    ph("sink", 1, { ref: "jam", op: "재머함 격파", say: "o|재머 때문에 주포 조준이 안 잡혀요. 저 배부터 부탁드려요.", ok: [{ e: "cn", v: 1 }, { e: "say", t: "o|조준 돌아왔어요. 이제 주포를 쓸 수 있어요." }] }),
    ph("mark", 8, { ref: "tg", say: "c|이제 조준이 돼. 전함을 찍어 줘. 우리가 맞출게." }),
    ph("eng", 1, { op: "전함 발 묶기", say: "c|전함이 물러나고 있어. 뒤쪽 엔진을 부숴서 세우자." }),
    ph("sink", 1, { ref: "tg", say: "c|멈췄어. 마무리하자." })] },
  beacon: { name: "비컨 차단", tg: "cru", ph: () => [
    ph("sink", 1, { ref: "bcn", tl: 150, op: "워프 비컨 파괴", say: "o|워프 비컨이 켜졌어요. 적 함대가 저걸 보고 들어와요.", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 142, tag: "sup", alert: "150초 뒤 적 지원 도착" }],
      ok: [{ e: "cut" }, { e: "say", t: "o|비컨 꺼졌습니다. 오던 함대가 되돌아갔어요." }], no: [{ e: "say", t: "c|비컨을 못 껐네. 적이 더 올 거야, 뭉쳐 있자." }] }),
    ph("grd", 45, { who: ["com", "rad", "car"], op: "아군 통신함 지키기", at: 1, say: "o|적이 우리 통신함으로 몰려가요. 잃으면 명령이 늦어져요." }),
    ph("lane", 100, { say: "c|막아 냈어. 이제 우리 차례야." }),
    ph("sink", 1, { ref: "tg" })] },
  escort: { name: "항모 호위", tg: "cru", ph: () => [
    ph("esc", 70, { op: "수송 항모 호위", say: "c|저 항모에 우리 병력이 다 타고 있어. 절대 잃으면 안 돼.", ok: [{ e: "ally", size: "mid", delay: 2, alert: "아군 증원 도착" }], on: [{ e: "warp", sd: 1, size: "mid", far: 0, flank: 1, delay: 20, alert: "적 요격대 접근" }] }),
    ph("lane", 100, { say: "o|항모에서 전대가 다 나왔어요. 앞길을 열어 주세요." }),
    ph("sink", 1, { ref: "tg", say: "c|요격대 보낸 배가 저기 있네. 잡고 끝내자." })] },
  flank: { name: "측면 매복", tg: "bat", ph: () => [
    ph("lane", 100, { say: "c|앞이 너무 비었는데. 옆 조심하면서 가자.", on: [{ e: "warp", sd: 1, size: "mid", far: 0, flank: 1, delay: 45, alert: "측면 매복 감지" }] }),
    ph("grd", 40, { who: ["bat", "cru"], back: 1, op: "다친 전대 후퇴 엄호", at: 1, say: "c|옆에서 맞은 전대를 뒤로 뺄게. 빠질 때까지 엄호해 줘.", ok: [{ e: "ally", size: "mid", delay: 45, alert: "후퇴했던 전대 복귀" }] }),
    ph("mark", 8, { ref: "tg", say: "o|전대는 무사히 빠졌어요. 이제 매복을 지휘한 전함을 조준해 주세요." }),
    ph("sink", 1, { ref: "tg" })] },
  giant: { name: "거대 기함 출현", tg: "flag", ph: () => [
    ph("lane", 100, { say: "c|기함까지 가려면 앞줄부터 걷어내야 해." }),
    ph("gen", 1, { say: "o|기함 등에 있는 푸른 장치가 보호막이에요. 그것부터요." }),
    ph("mark", 8, { ref: "tg", say: "c|보호막이 내려갔어. 조준 붙여 줘. 한꺼번에 쏠게.", on: [{ e: "giant", delay: 20, alert: "거대 기함 워프 감지" }] }),
    ph("sink", 1, { ref: "tg", say: "c|저 큰 게 붙기 전에 먼저 온 기함을 끝내야 해." })] },
  recon: { name: "정찰과 반전", tg: "cru", ph: () => [
    ph("pts", 3, { op: "신호점 정찰", say: "o|신호가 세 군데서 잡혀요. 가까이 가서 확인해 주세요." }),
    ph("grd", 40, { who: ["rad", "cru"], back: 1, op: "정찰 전대 철수 엄호", at: 1, say: "c|들켰네. 정찰 전대부터 뺄게. 뒤 좀 봐 줘.", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 26, alert: "적 대함대 워프 감지" }] }),
    ph("lane", 100, { say: "o|적 위치는 다 받았어요. 우리 대함대가 출발했어요.", on: [{ e: "ally", size: "big", delay: 14, alert: "아군 대함대 도착 예정" }] }),
    ph("sink", 1, { ref: "tg", say: "c|이제 수가 비슷해졌어. 지휘함 잡고 끝내자." })] },
  reversal: { name: "열세 뒤집기", tg: "bat", ph: () => [
    ph("grd", 40, { who: ["bat", "cru"], back: 1, op: "앞줄 후퇴 엄호", at: 1, say: "c|적이 너무 많아. 앞줄을 물려서 다시 세울게. 시간 좀 벌어 줘." }),
    ph("sur", 45, { op: "아군 도착까지 버티기", say: "o|지원 함대가 오고 있어요. 그때까지 전선만 지켜 주세요.", on: [{ e: "warp", sd: 1, size: "big", far: 1, delay: 5, alert: "적 대함대 워프 감지" }, { e: "ally", size: "big", delay: 34, alert: "아군 대함대 도착 예정" }] }),
    ph("lane", 100, { say: "c|지원이 왔어. 다들, 이제 되갚아 주자." }),
    ph("sink", 1, { ref: "tg", say: "c|저 전함이 버티고 있어서 못 넘어가. 치우자." })] },
  hunt: { name: "기함 사냥", tg: "flag", ph: () => [
    ph("lane", 100, { say: "c|기함을 잡으려면 길부터 내야 해. 한쪽을 뚫자." }),
    ph("gen", 1, { say: "o|기함 등의 푸른 장치를 부수면 보호막이 사라져요." }),
    ph("eng", 1, { op: "기함 도주 차단", say: "c|기함이 도망치려고 해. 엔진부터 부숴 줘." }),
    ph("mark", 8, { ref: "tg", say: "o|기함이 멈췄어요. 조준만 붙여 주시면 함대가 쏠게요." }),
    ph("sink", 1, { ref: "tg", say: "c|거의 다 됐어. 숨 돌릴 틈 주지 마." })] },
  siege: { name: "요새 공성", tg: "sta", ph: () => [
    ph("tur", 6, { say: "o|요새 포대가 살아 있으면 우리 전함이 못 다가가요.", on: [{ e: "warp", sd: 1, size: "mid", far: 1, delay: 18, alert: "요새 수비대 워프 감지" }] }),
    ph("grd", 45, { who: ["bat"], op: "공성 전함 지키기", at: 1, say: "c|우리 전함이 요새를 겨누는 중이야. 쏠 때까지 지켜 줘." }),
    ph("gen", 1, { say: "o|요새 보호막은 푸른 장치에서 나와요." }),
    ph("mark", 8, { ref: "tg", op: "요새 포격 유도", say: "c|보호막이 꺼졌어. 요새를 조준해 줘. 다 같이 쏘자." }),
    ph("sink", 1, { ref: "tg", say: "c|벽이 갈라졌어. 무너질 때까지 때리자." })] },
};
// 불리한 싸움의 특별 목표: 전선을 다 밀지 않아도 이것만 해내면 이긴다 (solo: 뒤에 전선 돌파를 붙이지 않는다 · need: 해내야 할 단계 수)
const XSC = {
  // 메인: 수비 함대 → 적 지원(동맹도 온다) → 함대 보스. 보스가 없는 요새는 요새를 무너뜨리면 끝난다
  x_main: { name: "행성 함대전", tg: "sta", solo: 1, ph: (B) => {
    const s = B.spec, al = s.al || [], b = s.mb >= 0 ? BOSS[s.mb] : null, A = al.length;
    return [
      ph("tur", s.last ? 8 : 6, { op: "방어 포대 부수기", say: s.last ? "o|본거지 포대가 살아 있으면 우리 배가 못 다가가요. 포대부터 부숴 주세요." : "o|요새 포대가 우리 전함을 막고 있어요. 포대부터 부숴 주세요.", on: [{ e: "warp", sd: 1, size: "mid", delay: 30, alert: "적 지원 함대 감지" }, ...(A ? [{ e: "ally", size: "mid", delay: 14, alert: `${al[0]} 함대 도착 예정` }] : [])] }),
      ph("sur", 50, { op: "지원 함대 막기", say: "c|적 지원이 한꺼번에 들어와. 밀리는 줄부터 도와줘.", on: [{ e: "warp", sd: 1, size: s.mb > 1 ? "big" : "mid", far: 1, delay: 6, alert: "적 대함대 워프 감지" }, { e: "ally", size: A > 1 ? "big" : "mid", delay: A ? 20 : 32, alert: A > 1 ? `${al[1]} 함대 도착 예정` : "아군 지원 도착 예정" }] }),
      ...(b ? [ph("sink", 1, { ref: "boss", op: `${b.n} 격침`, ln: "함대 보스를 무너뜨린다", say: "c|큰 게 온다. 다들 흩어져!", on: [{ e: "giant", delay: 9, alert: `함대 보스 ${b.n} 접근` }, ...(A > 2 ? [{ e: "ally", size: "big", delay: 30, alert: `${al[2]} 함대 도착 예정` }] : [])] })]
        : [ph("gen", 1, { say: "o|요새 보호막은 푸른 장치에서 나와요." }), ph("sink", 1, { ref: "tg", op: "요새 격파", say: "c|보호막이 꺼졌어. 다 같이 때리자." })])];
  } },
  x_cap: { name: "지휘함 사냥", tg: "flag", solo: 1, less: 2, need: 2, ph: () => [
    ph("gen", 1, { tl: 150, must: 1, op: "지휘함 보호막 해제", say: "c|저 많은 배를 다 상대할 순 없어. 지휘함만 노리자. 등에 있는 푸른 장치부터 부숴 줘.", on: [{ e: "warp", sd: 1, size: "mid", far: 0, flank: 1, delay: 45, alert: "적 호위대 접근" }] }),
    ph("sink", 1, { ref: "tg", tl: 170, must: 1, op: "지휘함 격침", say: "c|보호막이 내려갔어. 다른 배는 내버려 두고 저것만 쳐." })] },
  x_pir: { name: "해적 두목", tg: "flag", soft: 0.5, solo: 1, need: 2, ph: () => [
    ph("gen", 1, { tl: 150, must: 1, op: "두목 배 보호막 해제", say: "c|두목 배만 잡으면 나머지는 흩어질 거야. 등에 있는 푸른 장치부터 부숴 줘." }),
    ph("sink", 1, { ref: "tg", tl: 200, must: 1, op: "두목 배 격침", say: "c|보호막이 꺼졌어. 이제 몰아붙이자." })] },
  x_hold: { name: "끝까지 버티기", tg: "bat", solo: 1, less: 2, need: 1, ph: () => [
    ph("sur", 210, { op: "끝까지 버티기", say: "o|적이 우리보다 훨씬 많아요. 3분 30초만 버티면 본대가 와요. 밀리는 줄부터 도와주세요.", on: [{ e: "warp", sd: 1, size: "mid", far: 1, delay: 40, alert: "적 증원 워프 감지" }, { e: "warp", sd: 1, size: "big", far: 1, delay: 95, alert: "적 대함대 워프 감지" }, { e: "ally", size: "mid", delay: 120, alert: "아군 선발대 도착 예정" }, { e: "warp", sd: 1, size: "mid", far: 0, flank: 1, delay: 150, alert: "적 측면 증원 감지" }] })] },
  x_out: { name: "포위 탈출", tg: "cru", solo: 1, need: 2, ph: () => [
    ph("grd", 42, { who: ["car", "rep"], back: 1, at: 1, op: "첫째 전대 탈출", say: "c|포위당했어. 싸워서 이길 생각 말고 전대부터 하나씩 빼내자. 셋 가운데 둘만 살리면 돼." }),
    ph("grd", 42, { who: ["bat", "cru"], back: 1, at: 1, op: "둘째 전대 탈출", say: "o|다음 전대가 빠집니다. 쫓아오는 배를 막아 주세요." }),
    ph("grd", 42, { who: ["cru", "des"], back: 1, at: 1, op: "셋째 전대 탈출", say: "c|마지막이야. 다 나가면 우리도 바로 뜬다." })] },
};
export const ZOP = {
  front: { n: "정면 승부", d: "전선을 끝까지 밀어 적 함대를 무너뜨린다", g: "이기면 적 함대 격파" },
  cap: { n: "지휘함 사냥", d: "적은 병력으로 파고들어 지휘함만 잡는다", g: "이기면 가까운 적 함대 셋이 흩어진다", w: "지휘함 격침" },
  pir: { n: "해적 두목", d: "두목 배를 잡는다", g: "", w: "해적 두목을 잡았다" },
  hold: { n: "끝까지 버티기", d: "훨씬 많은 적을 3분 30초 동안 막는다", g: "이기면 적은 반으로 줄고 우리는 모두 회복한다", w: "버텨 냈다" },
  out: { n: "포위 탈출", d: "전대 셋 가운데 둘을 빼낸다", g: "이기면 함대를 살려 기지로 돌아간다", w: "탈출 성공" },
};
export function zoneOps(O, i) { const b = btAt(O, i); if (!b) return ["front"]; const { A, E, ze } = sides(O, b), a = A.reduce((s, f) => s + atkP(O, f), 0), e = E.reduce((s, f) => s + defP(f), 0); if (!E.length || ze.some((c) => O.cap[EMP] === c)) return ["front"]; const L = ["front", "cap", "hold"]; if (a < e * 0.9 && A.some((f) => f.own === ME && !f.auto)) L.push("out"); return L; }
export const PHT = {
  front: ["전선 돌파", "좌 · 중 · 우 전선을 끝까지 밀어낸다"],
  mark: ["포격 유도", "표적을 {n}초 조준하면 함대가 쏜다"], lane: ["전선 밀기", "그쪽 적을 치면 아군이 전진한다"], flee: ["도주 차단", "빠져나가기 전에 엔진을 부순다"], grd: ["아군 지키기", "{n}초 동안 지켜라"],
  air: ["제공권 확보", "적 전투기 {n}기 격추"], tur: ["방어망 제거", "적 함선의 포대 {n}곳 침묵"], gen: ["방어막 해제", "표적함 등의 푸른 장치를 타격"], eng: ["기동 봉쇄", "표적함 후미의 추진 불꽃을 타격"],
  sink: ["표적 격침", "표시된 함선 격침"], esc: ["수송 항모 호위", "항모를 {n}초 지켜라"], pts: ["신호점 정찰", "신호점 {n}곳 통과"], sur: ["버티기", "{n}초 버텨라"], mod: ["장비 파괴", ""],
};
export const REFN = { tg: "표적함", relay: "중계함", supply: "보급 항모", jam: "재머함", bcn: "비컨함" };
export const SCEN_KEYS = Object.keys(SCEN);

// ── 저장 ── wl 전쟁 단계 · wt 진 횟수 · fl 포인트와 함대 강화(전쟁이 바뀌어도 남는다) · part 받을 파츠
export function load() {   // 없어진 함대는 이어받는 함대로. 행성을 하나씩 정복하던 예전 진행은 1차 전쟁부터 다시 연다(강화와 포인트는 그대로)
  const s = records.fleetwar; if (!s || s.v !== VER) return null; const f = FF.fsOf(s); if (FF.OLDFL[f.last]) f.last = FF.OLDFL[f.last];
  if (!s.wl) { s.wl = 1; s.wt = 0; s.orb = null; s.at = -1; s.part = 0; s.over = ""; s.stats = { won: 0, lost: 0 }; for (const k of ["done", "tries", "lives", "paid"]) delete s[k]; }
  if (s.orb && s.orb.v !== 9) { s.orb = null; s.at = -1; } return s;
}
export function store(s) { records.fleetwar = s; save(); }
export function clear() { delete records.fleetwar; save(); }
export function newState(diff = DEFAULT_DIFF, seed = (Math.random() * 2 ** 31) | 0) { return { v: VER, diff: DK[diff] ? diff : DEFAULT_DIFF, seed, wl: 1, wt: 0, at: -1, orb: null, stats: { won: 0, lost: 0 }, over: "", part: 0 }; }

// ══════════════════════════════════════════════════════════════════════════
//  태양계 전쟁 (st.orb = O): 태양계 전체가 전장 하나다. 시간은 계속 흐른다(warStep). 멈추고 빠르게 돌리는 것은 화면이 한다
//  지도 mapOf(ms): 우주는 육각 칸, 행성은 요새 하나. 행성 둘레의 타일(P.ring)을 절반 넘게 쥐면 요새가 열린다(openF). 전쟁마다 ms 가 달라 행성 자리와 진영이 바뀐다
//  칸 C = { i, p 요새가 있는 행성(우주 −1), rg 둘레 타일이면 그 행성, near 가까운 행성, pos, n 위쪽, adj, adj2, name, k, scen, brief, def }
//  주인 own: 1 우리 · −1 기계제국 · 0 없음 · 2~6 나라(FF.NATIONS[own − 2]). 칸의 상태 z = { own, n 수비 병력(행성 칸만), h 마지막으로 맞은 때 }
//  함대 f = { own, c 있는 칸, nx 가는 칸, pr 0~1, path, od 명령 { k, i, f }, h 바라보는 쪽, n 병력, m 최대, fo 맞서는 함대, fix 다시 나올 때까지(초) }
//  싸움: 옆 칸의 적을 쏜다. 맞는 쪽이 바라보는 방향을 기준으로 옆에서 치면 35%, 뒤에서 치면 75% 더 아프다
//  본거지가 무너지면 끝난다. 14분이 지나면 양쪽 본거지가 차츰 약해지고, 30분 안에 본거지를 못 무너뜨리면 진다
// ══════════════════════════════════════════════════════════════════════════
export const ME = 1, EMP = -1, isNat = (o) => o > 1, natBy = (o) => FF.NATIONS[o - 2] || null;
const jo = (s, a, b) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return s + (c >= 0 && c < 11172 && c % 28 ? a : b); };   // 받침이 있으면 앞엣것
const orr = (O) => ({ get seed() { return O.rs; }, set seed(v) { O.rs = v; } });
export const PNAME = ["수성", "금성", "지구", "화성", "목성", "토성", "해왕성"];
export const PR = [1.9, 2.5, 2.6, 2.2, 4.4, 3.6, 3], HEXR = 2, HOV = 0.62;
// 해가 가운데, 행성은 공전 궤도(OR) 위에 둥글게. 자리(각도)는 전쟁마다 다르고 서로 너무 붙지 않는다
export const SUNR = 4.6, OR = [12.5, 19, 26, 31.5, 38, 43.5, 47], MR = 53;
export const WARN_T = 840, WAR_T = 1800, FLK = [1, 1.35, 1.75], FLN = ["정면", "측면", "후방"];
const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: (a) => Math.hypot(a[0], a[1], a[2]), nrm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
const _maps = {};
export function mapOf(ms) {
  if (_maps[ms]) return _maps[ms]; const o = { seed: ms | 0 }, sg = rnd(o) < 0.5 ? 1 : -1, C = [];
  let P = null, bg = -1; for (let t = 0; t < 240 && bg < 9.5; t++) {
    const a0 = rnd(o) * 6.283, Q = OR.map((R, i) => { const a = a0 + sg * i * 2.4 + (rnd(o) - 0.5) * 2.2; return { i, r: PR[i], pos: [Math.cos(a) * R, 0, Math.sin(a) * R], c: [] }; });
    let m = 99; for (const p of Q) for (const q of Q) if (q.i > p.i) m = Math.min(m, Math.hypot(p.pos[0] - q.pos[0], p.pos[2] - q.pos[2]) - p.r - q.r); if (m > bg) { bg = m; P = Q; }
  }
  // 행성마다 요새 하나(c). 둘레의 육각 타일(ring)을 절반 넘게 쥐어야 요새를 칠 수 있다
  for (const p of P) { const z = ZN[p.i][(rnd(o) * (ZN[p.i].length - 1)) | 0], s = z[2] && SCB[z[2]] ? z[2] : Object.keys(SCB)[p.i % Object.keys(SCB).length]; p.ring = []; p.c.push(C.length); C.push({ i: C.length, p: p.i, near: p.i, n: [0, 1, 0], pos: [p.pos[0], p.r + 0.06, p.pos[2]], adj: [], name: `${PNAME[p.i]} 요새`, k: z[1], scen: s, brief: SCB[s], def: 0.1 }); }
  // 우주: 육각 칸. 행성이 있는 자리는 비운다
  const DX = Math.sqrt(3) * HEXR, DZ = 1.5 * HEXR, n0 = C.length, SP = ["open", "lane", "rock", "debris"], SK = Object.keys(SCB);
  for (let b = -18; b <= 18; b++) for (let a = -16; a <= 16; a++) {
    const x = DX * (a + (b & 1) / 2), z = DZ * b; if (Math.hypot(x, z) > MR || Math.hypot(x, z) < SUNR + 2.2) continue; const D = P.map((p) => Math.hypot(p.pos[0] - x, p.pos[2] - z) - p.r); if (Math.min(...D) < 1.2) continue;
    const q = D.map((d, i) => [d, i]).sort((u, v) => u[0] - v[0]), s = SK[Math.abs(a * 3 + b * 5 + 160) % SK.length], k = SP[Math.abs(a * 7 + b * 3 + 200) % 4];
    C.push({ i: C.length, p: -1, near: q[0][1], n: [0, 1, 0], pos: [x, 0, z], adj: [], name: q[0][0] < 4 ? `${PNAME[q[0][1]]} 궤도` : `${PNAME[Math.min(q[0][1], q[1][1])]}·${PNAME[Math.max(q[0][1], q[1][1])]} 항로`, k, scen: s, brief: SCB[s], def: TKD[k] || 0 });
  }
  for (let i = n0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) if (Math.hypot(C[i].pos[0] - C[j].pos[0], C[i].pos[2] - C[j].pos[2]) < DX * 1.05) { C[i].adj.push(j); C[j].adj.push(i); }
  for (let i = n0; i < C.length; i++) { const p = P[C[i].near], d = V.sub(C[i].pos, p.pos); if (V.len(d) - p.r > 3.7) continue; p.ring.push(i); C[i].rg = p.i; C[i].adj.push(p.c[0]); C[p.c[0]].adj.push(i); }
  for (const p of P) { p.ring.sort((a, b) => Math.atan2(C[a].pos[2] - p.pos[2], C[a].pos[0] - p.pos[0]) - Math.atan2(C[b].pos[2] - p.pos[2], C[b].pos[0] - p.pos[0])); p.ring.forEach((c, k) => { C[c].name = `${PNAME[p.i]} 궤도 ${k + 1}구역`; }); }
  for (const c of C) { const S = new Set(); for (const j of c.adj) for (const k of C[j].adj) if (k !== c.i && !c.adj.includes(k)) S.add(k); c.adj2 = [...S]; }
  return (_maps[ms] = { C, P, n0 });
}
export const cellsOf = (O) => mapOf(O.ms).C, planetsOf = (O) => mapOf(O.ms).P;

const relOf = (O, o) => (O.rel[o] ?? 0);
export const relS = (O, o) => (relOf(O, o) >= 50 ? "동맹" : relOf(O, o) <= -40 ? "적대" : "중립");
const pk = (a, b) => Math.min(a, b) + "" + Math.max(a, b);
export const allied = (O, a, b) => a === b || (a === ME && isNat(b) && relOf(O, b) >= 50) || (b === ME && isNat(a) && relOf(O, a) >= 50);
export const foes = (O, a, b) => a !== b && !!a && !!b && (a === EMP || b === EMP || a === ME && relOf(O, b) <= -40 || b === ME && relOf(O, a) <= -40 || isNat(a) && isNat(b) && !!O.war[pk(a, b)]);
const chRel = (O, o, v) => { if (!isNat(o) || cdOn(O, "hate")) return; const a = relS(O, o); O.rel[o] = clamp(Math.round((relOf(O, o) + v) * 10) / 10, -100, 100); const b = relS(O, o); if (a !== b && O.cap[o] !== undefined) { note(O, `${natBy(o).s2} · ${b}`, b === "동맹" ? 1 : b === "적대" ? -1 : 0); if (b === "동맹") { const f = O.F.find((q) => q.own === o && !q.fix); if (f) tell(O, f, "오늘부터 같은 편이다. 도울 일이 있으면 말해라."); } } };
// 화면에 알릴 일: ev 는 그림(지도가 비운다) · nt 한 줄 알림 · msg 통신
const EV = (O, e) => { if (O.ev.length < 60) O.ev.push(e); }, note = (O, t, sd = 0, i = -1) => { if (O.nt.length < 6) O.nt.push({ t, sd, i }); };
const tell = (O, f, t, me) => { if (!me && (f.own === EMP || isNat(f.own) && foes(O, ME, f.own)) || O.msg.length > 3) return; O.msg.push({ f: f.id, who: f.nm, t, me: me ? 1 : 0, at: Math.round(O.t) }); };
const pick = (O, A) => A[(rnd(orr(O)) * A.length) | 0];

// ── 전쟁을 연다 ── wl 이 오를수록 기계제국이 행성을 더 쥐고 함대가 늘고 세진다. 나라는 그만큼 줄어든다
const EMPN = ["톱니 전단", "쇠사슬 전단", "잿빛 전단", "송곳 전단", "망치 전단", "못 전단", "칼날 전단", "무쇠 전단"], EHQ = [6, 0, 5, 1, 4, 3];
export const FN = 10;
export const warK = (lv) => 0.98 + 0.036 * Math.min(lv - 1, 16);
// ══ 도전 조건과 연구소 ══
//  st.cd 다음 전쟁에 걸 조건들. 출발할 때 O.cd 로 옮겨 적는다. 별(s)이 많을수록 이겼을 때 설계도를 많이 받는다
//  st.lab = { n 설계도, lg 가진 전설 함선, le 데려가는 배, cm { 지휘관: 단계 }, ce 태운 지휘관, rs { 연구: 단계 }, cl 한 번이라도 이긴 조건 }. 전쟁에서 져도 그대로 남는다
export const CDN = {
  fix: { n: "수리 없음", s: 2, d: "내 함대가 저절로 회복되지 않는다" },
  dbl: { n: "적 함대 두 배", s: 3, d: "요새 병력도 1.5배가 된다" },
  hate: { n: "모두가 적", s: 2, d: "모든 나라가 우리를 공격한다" },
  rush: { n: "70턴 안에", s: 2, d: "70턴 안에 본거지를 무너뜨려야 한다" },
  lone: { n: "지원 없음", s: 1, d: "우리 편 함대 둘이 빠진다" },
  dark: { n: "좁은 시야", s: 1, d: "바로 옆 칸까지만 보인다" },
};
export const cdStar = (cd) => Object.keys(CDN).reduce((a, k) => a + (cd && cd[k] ? CDN[k].s : 0), 0);
export const cdPay = (s) => 1 + Math.floor(s * (s + 3) / 4);
export const LEG = {
  yeo: { n: "여명호", ty: "전함", c: 12, k: "bat", m: { a: 3 }, sk: { k: "snipe", n: "장거리 저격", cd: 30 }, d: "공격 상승 · 큰 적함을 저격" },
  whl: { n: "흰고래호", ty: "항모", c: 13, k: "car", m: { a: 1.5, d: 1.5 }, sk: { k: "wing", n: "일제 출격", cd: 30 }, d: "공격과 방어 상승 · 전투기 출격" },
  yus: { n: "유성호", ty: "순양함", c: 14, k: "cru", m: { s: 1.8 }, sk: { k: "rush", n: "돌격 신호", cd: 36 }, d: "이동 상승 · 우리 편 돌격" },
  bas: { n: "바위섬호", ty: "전함", c: 18, k: "bat", m: { d: 3.4 }, sk: { k: "wall", n: "보호막 전개", cd: 36 }, d: "방어 크게 상승 · 보호막 회복" },
};
export const CMC = [4, 8, 14], CMS = ["harin", "doyun", "baek", "bau"];
export const RES = {
  sup: { n: "보급", d: "내 함대 회복 속도 +20%" }, eng: { n: "도약 엔진", d: "이동 시간 −6%" }, rad: { n: "정찰", d: "이벤트가 보이는 거리 +1칸" },
  hid: { n: "위장", d: "매복의 첫 사격 +15%" }, frt: { n: "요새 공학", d: "우리 요새 수비 병력 +20%" }, ana: { n: "전과 분석", d: "전쟁 뒤 전투 포인트 +20%" },
};
export const RSC = [3, 6, 10];
export function labOf(st) { const L = st.lab && typeof st.lab === "object" ? st.lab : (st.lab = {}); L.n = Math.max(0, L.n | 0); for (const k of ["lg", "cm", "rs", "cl"]) if (!L[k] || typeof L[k] !== "object") L[k] = {}; if (L.le && !L.lg[L.le]) L.le = ""; if (L.ce && !L.cm[L.ce]) L.ce = ""; return L; }
// 값: 다 올렸으면 0
export const labCost = (st, t, k) => { const L = labOf(st); return t === "lg" ? (L.lg[k] ? 0 : LEG[k].c) : (t === "cm" ? CMC : RSC)[L[t][k] | 0] || 0; };
export function labBuy(st, t, k) { const L = labOf(st), c = labCost(st, t, k); if (!c || L.n < c) return false; L.n -= c; if (t === "lg") { L.lg[k] = 1; L.le = k; } else { L[t][k] = (L[t][k] | 0) + 1; if (t === "cm" && !L.ce) L.ce = k; } syncFl(st); return true; }
export function labUse(st, t, k) { const L = labOf(st), f = t === "lg" ? "le" : "ce"; if (!L[t][k]) return false; L[f] = L[f] === k ? "" : k; syncFl(st); return true; }
export function setCd(st, k) { const c = st.cd || (st.cd = {}); if (c[k]) delete c[k]; else if (CDN[k]) c[k] = 1; }
const cdOn = (O, k) => !!(O.cd && O.cd[k]), rx = (O, k) => (O.rx && O.rx[k]) | 0;
// 턴: 지도의 시간은 한 턴에 TN 초씩만 흐른다. 초로 센 시간은 화면에 턴으로 보여 준다
export const TN = 20, turnN = (s) => Math.max(1, Math.ceil(s / TN - 1e-6)), leftT = (O) => (warT(O) === Infinity ? -1 : Math.max(0, Math.ceil((warT(O) - O.t) / TN - 1e-6)));
const mine = (f) => f.own === ME && !f.auto && !f.fake;
export const warT = (O) => (cdOn(O, "rush") ? 70 * TN : Infinity);   // 제한 시간은 도전 조건을 걸었을 때만 있다
const labSt = (st) => { const L = labOf(st), o = { a: 0, d: 0, s: 0 }, g = L.le && LEG[L.le]; if (g) for (const k in g.m) o[k] += g.m[k]; const h = L.ce && FH.heroById(L.ce); if (h) { const w = L.cm[L.ce] > 2 ? 1.5 : 1; o.a += (h.cmd.g || 0) * 25 * w; o.d += (h.cmd.d || 0) * 25 * w; o.s += (h.cmd.v || 0) * 10 * w; } return o; };
function applyCd(st) {   // 출발하는 순간 조건을 전쟁에 건다
  const O = st.orb, C = cellsOf(O); O.cd = { ...(st.cd || {}) };
  if (O.cd.hate) for (const w of O.nats) O.rel[w] = -100;
  if (O.cd.dbl) for (const z of O.Z) if (z.own === EMP) z.n *= 1.5;
  if (O.cd.dbl) for (const f of O.F.filter((q) => q.own === EMP)) { const at = new Set(O.F.map((q) => q.c)), free = (j) => C[j].p < 0 && !at.has(j) && C[j].rg !== O.hm[ME], j = C[f.c].adj.find(free) ?? C[f.c].adj2.find(free); if (j === undefined) continue; const g = mkF(O, EMP, j, f.m, EMPN[(f.id * 3 + 1) % 8], { ...f.st }, { form: f.form, sh: f.sh, r: f.r }); if (f.once) g.once = 1; }
}

export function newWar(st) {
  const lv = st.wl, seed = (st.seed ^ Math.imul(lv + 1, 0x9e3779b1) ^ Math.imul((st.wt | 0) + 1, 0x85ebca6b)) | 0, ms = seed & 0x7fffffff, M = mapOf(ms), C = M.C, k = warK(lv);
  const O = { v: 9, lv, ms, seed, rs: seed, t: 0, K: k, Z: C.map(() => ({ own: 0, n: 0, h: -99 })), F: [], fid: 1, rel: {}, war: {}, cap: {}, hm: {}, nats: [], bt: [], vs: [], ev: [], nt: [], msg: [], over: null, zw: 0, zl: 0, pt: 0, form: "sig", tgt: 0, tgT: 0, adT: 14, bT: 0, in: -1 }, o = orr(O);
  // 행성 나누기: 우리는 늘 지구, 본거지와 그 가까이는 기계제국, 나머지는 나라들. 지구 말고는 전쟁이 열릴 때 이미 싸우고 있다 (front)
  const e = EHQ[(lv - 1) % 6], ne = Math.min(2 + ((lv - 1) / 5 | 0), 3), me = 2, by = [0, 1, 3, 4, 5, 6].sort((a, b) => V.len(V.sub(M.P[a].pos, M.P[e].pos)) - V.len(V.sub(M.P[b].pos, M.P[e].pos))), hold = by.slice(0, ne);
  const rest = [0, 1, 2, 3, 4, 5, 6].filter((p) => p !== me && !hold.includes(p)), N = FF.NATIONS.map((_, j) => j + 2); while (N.length > rest.length) N.splice((rnd(o) * N.length) | 0, 1);
  const cap = (p, own) => { O.cap[own] = M.P[p].c[0]; O.hm[own] = p; }, rt = (p, j) => M.P[p].ring[j % M.P[p].ring.length];
  const take = (p, own, g) => { O.Z[M.P[p].c[0]].own = own; O.Z[M.P[p].c[0]].n = g; for (const i of M.P[p].ring) O.Z[i].own = own; };
  O.fk = 0;
  hold.forEach((p) => take(p, EMP, GAR(O, EMP, 0))); take(me, ME, 3); cap(e, EMP); cap(me, ME); O.Z[O.cap[EMP]].n = GAR(O, EMP, 1); O.Z[O.cap[ME]].n = GAR(O, ME, 1);
  FF.NATIONS.forEach((q, j) => { const old = (st.rel || {})[j + 2]; O.rel[j + 2] = clamp(Math.round(old === undefined ? q.rel : q.rel * 0.5 + old * 0.4), -30, 45); });
  for (const p of rest) { const w = N.splice((rnd(o) * N.length) | 0, 1)[0]; if (!w) break; O.nats.push(w); take(p, w, 9); cap(p, w); const Q = natBy(w); Q.fl.slice(0, 3 + (lv > 4 ? 1 : 0)).forEach(([n, r, sh], j) => { const T = FF.ROLES[r], q = T.st; mkF(O, w, rt(p, j * 2), sh * 0.9 * k, n + " 함대", { a: Q.a + q[0], d: Q.d + q[1], s: Q.s + q[2], t: Q.t + q[3] }, { r, sh, form: T.f || Q.best }); }); }
  // 교전 중인 행성: p 의 둘레 가운데 이웃한 n 칸을 w 편이 쥐고, 그 함대가 상대 함대 바로 옆에서 싸우고 있다
  const front = (p, w, n, mk) => { const R = M.P[p].ring, at = new Set(O.F.map((f) => f.c)); let b = null; for (const i of R) { if (at.has(i)) continue; const e = O.F.find((f) => foes(O, w, f.own) && C[i].adj.includes(f.c)); if (e) { b = [i, e]; break; } } if (!b) { const e = O.F.find((f) => foes(O, w, f.own) && R.includes(f.c)), i = R.find((q) => !at.has(q) && R.some((j) => !at.has(j) && C[q].adj.includes(j))); if (!e) return; if (i === undefined) { const q = C[e.c].adj.find((j) => C[j].p < 0 && !at.has(j)); if (q === undefined) return; b = [q, e]; } else { e.c = R.find((j) => !at.has(j) && C[i].adj.includes(j)); at.add(e.c); b = [i, e]; } } const T = [b[0]]; for (let g = 0; g < T.length && T.length < n; g++) for (const j of C[T[g]].adj) if (T.length < n && R.includes(j) && !at.has(j) && !T.includes(j)) T.push(j); for (const j of R) if (T.length < n && !at.has(j) && !T.includes(j)) T.push(j); for (const j of T) O.Z[j].own = w; const f = mk(b[0]), e = b[1]; f.od = { k: "at", i: e.c, f: e.id }; e.od = { k: "at", i: f.c, f: f.id }; f.tg = e.c; e.tg = f.c; f.tk = e.tk = 0; f.fr = e.fr = 1; };
  if (lv > 2 && O.nats.length > 1) O.war[pk(O.nats[0], O.nats[1])] = 1;
  hold.forEach((p) => { const X = FF.FOES[p]; empF(O, rt(p, 0), X, X.n); }); for (let j = 0; j < 2 + Math.min(4, ((lv + 2) / 5) | 0); j++) { const p = hold[j % hold.length], X = FF.FOES[(p + j + 1) % 7]; empF(O, rt(p, j + 2), X, EMPN[(j + lv) % 8]); }
  O.nats.forEach((w, j) => { const p = O.hm[w], X = FF.FOES[(p + 2) % 7]; front(p, EMP, Math.floor(M.P[p].ring.length * 0.4), (c) => { const f = empF(O, c, X, EMPN[(j + lv + 5) % 8]); f.n = f.m = Math.round(f.m * 7) / 10; f.once = lv < 6 ? 1 : 0; return f; }); });
  if (O.nats.length) hold.forEach((p, j) => { const w = O.nats[j % O.nats.length], Q = natBy(w), [n, r, sh] = Q.fl[Q.fl.length - 1 - (j / O.nats.length | 0)], T = FF.ROLES[r], q = T.st; front(p, w, 2, (c) => mkF(O, w, c, sh * 0.9 * k, n + " 함대", { a: Q.a + q[0], d: Q.d + q[1], s: Q.s + q[2], t: Q.t + q[3] }, { r, sh, form: T.f || Q.best })); });
  return O;
}
// 요새의 병력: 본거지는 더 많다
const GAR = (O, w, hq) => (w === EMP ? (hq ? 15 : 8.5) * O.K * (cdOn(O, "dbl") ? 1.5 : 1) : w === ME ? (hq ? 16 : 8) * Math.max(1, O.K) * (1 + 0.2 * rx(O, "frt")) : hq ? 9 : 7);
const mkF = (O, own, c, m, nm, s, x = {}) => { const f = { id: O.fid++, own, c, nx: -1, pr: 0, T: 1, path: [], od: null, h: [1, 0, 0], n: Math.round(m * 10) / 10, m: Math.round(m * 10) / 10, nm, st: s, fo: -1, tk: rnd(orr(O)) * 4, fix: 0, ht: -99, form: "str", sh: 6, r: "main", ...x }; f.h = own === EMP ? [-1, 0, 0] : [1, 0, 0]; O.F.push(f); return f; };
const empF = (O, c, X, nm) => mkF(O, EMP, c, 9 * O.K, nm, { a: X.a, d: X.d, s: X.s, t: X.t }, { form: X.best, sh: 7, r: "main" });
// 우리 함대의 실제 능력치 = 기본 + 강화
export function syncFl(st) { const O = st.orb; if (!O || !O.F) return; const f0 = O.flt, X = labSt(st); O.rx = { ...labOf(st).rs }; for (const f of O.F) if (f.own === ME && !f.fake) { const F = FF.fleetById(f.fl); if (!F) continue; const L = f.auto ? {} : fleetOf(st, f.fl).lv; f.nm = f.auto ? F.n : FF.MYNM; f.form = FF.BASEFORM("sig", F); f.st = { a: F.a + (L.atk | 0) * 0.75, d: F.d + (L.def | 0) * 0.75, s: F.s + (L.spd | 0) * 0.35, t: F.t + (L.trn | 0) * 0.5 }; if (!f.auto) { for (const k in X) f.st[k] += X[k]; f.jp = 1 - 0.06 * rx(O, "eng"); } } fleetOf(st, f0); }
export function pickFleet(st, id) {   // 내 함대 + 스스로 움직이는 우리 함대 둘(하나는 나를 따르고 하나는 집 쪽을 지킨다)
  const O = st.orb; O.flt = id; O.F = O.F.filter((f) => f.own !== ME); const P = planetsOf(O)[O.hm[ME]].ring.slice(), k = Math.max(1, O.K), L = FF.FLEETS.filter((q) => q.id !== id && q.id !== "pole"), s = Math.abs(O.seed) % L.length;
  P.sort((a, b) => V.len(V.sub(cellsOf(O)[a].pos, cellsOf(O)[O.cap[EMP]].pos)) - V.len(V.sub(cellsOf(O)[b].pos, cellsOf(O)[O.cap[EMP]].pos)));
  const f = mkF(O, ME, P[0], FN, "", null, { fl: id, sh: 8 }); applyCd(st); for (let j = 0; j < (cdOn(O, "lone") ? 0 : 2); j++) mkF(O, ME, P[(j * 2 + 1) % P.length], FN * 0.9 * k, "", null, { fl: L[(s + j * 2) % L.length].id, auto: j + 1, sh: 6 }); O.F.unshift(O.F.splice(O.F.indexOf(f), 1)[0]);
  syncFl(st); look(O); const E = natBy(O.nats[0]); tell(O, f, STORY[O.hm[EMP]].why, 1); tell(O, f, `${PNAME[O.hm[EMP]]}에 있는 기계제국 본거지를 무너뜨리면 우리가 이겨. 거기까지 스무 번쯤은 싸워야 할 거야. 하나씩 가자.`, 1); cpNew(O); if (E) { const g = O.F.find((q) => q.own === O.nats[0]); tell(O, g, `${jo(E.s2, "이", "가")} ${PNAME[O.hm[O.nats[0]]]}에서 기계제국과 싸우는 중이다. 둘레를 일부 빼앗겼지만 요새는 지키고 있다.`); }
}
export const myFl = (O) => O.F.filter((f) => f.own === ME), myF = (O) => O.F.find((f) => f.own === ME && !f.auto), fById = (O, id) => O.F.find((f) => f.id === id);
export function enter(st) { st.at = 0; if (!st.orb) st.orb = newWar(st); syncFl(st); return st.orb; }
export function leave(st) { st.at = -1; st.orb = null; }
// 행성 p 의 둘레 타일을 w 편이 몇 개 쥐었는가 { n, N 전체, need 요새를 치려면 있어야 할 수 }
// 기계제국 요새 앞에서는 적대하지 않는 나라가 쥔 타일도 우리 몫으로 친다 (함께 싸우는 중이다)
export const ringOf = (O, w, p) => { const P = planetsOf(O)[p], L = P.ring, e = w === ME && O.Z[P.c[0]].own === EMP; return { n: L.reduce((a, i) => a + (O.Z[i].own && (allied(O, w, O.Z[i].own) || e && isNat(O.Z[i].own) && !foes(O, ME, O.Z[i].own)) ? 1 : 0), 0), N: L.length, need: Math.ceil(L.length / 2) }; };
// 기계제국 본거지는 바깥 요새를 먼저 무너뜨려야 열린다 { n 무너뜨린 수, need }
export const coreGate = (O) => ({ n: O.cp ? O.cp.n : 0, need: CPS.length - 1 });
export const openF = (O, w, i) => { const p = cellsOf(O)[i].p; if (p < 0) return true; if (O.cap[EMP] === i && coreGate(O).n < coreGate(O).need) return false; if (w === ME && O.cp && O.cp.L.some((q) => q.i === i)) return true; const r = ringOf(O, w, p); return r.n >= r.need; };

// ── 보이는 곳 ── 우리와 동맹의 칸 · 함대 둘레 두 칸
function look(O) { const C = cellsOf(O), S = new Uint8Array(C.length); O.Z.forEach((z, i) => { if (z.own && allied(O, ME, z.own)) { S[i] = 1; if (z.own === ME || C[i].p < 0) for (const j of C[i].adj) S[j] = 1; } }); for (const f of O.F) if (!f.fix && allied(O, ME, f.own)) { S[f.c] = 1; for (const j of C[f.c].adj) S[j] = 1; if (!cdOn(O, "dark")) for (const j of C[f.c].adj2) S[j] = 1; } for (const f of O.F) if (!f.fix && f.tg >= 0 && isNat(f.own) && !foes(O, ME, f.own)) S[f.c] = S[f.tg] = 1;   /* 나라들이 싸우는 곳은 소식이 들어온다 */ O.vs = Array.from(S); }
export const vis = (O, i) => !!O.vs[i];
export const seeF = (O, f) => !f.fix && O.rdr > O.t && f.own === EMP || !f.fix && !(f.hid && foes(O, ME, f.own)) && (allied(O, ME, f.own) || !!O.vs[f.c] || f.nx >= 0 && !!O.vs[f.nx]);
export const fleetsAt = (O, i) => O.F.filter((f) => f.c === i && !f.fix);
const foesAt = (O, w, i, all) => O.F.filter((f) => !f.fix && f.c === i && foes(O, w, f.own) && (all || !f.hid));

// ── 길 ── 기동력이 높을수록 한 칸을 빨리 건넌다. 행성 겉면은 조금 더 걸린다
export const stepT = (f, C, j) => clamp(8.4 - 0.62 * f.st.s, 2.1, 7.4) * (f.r === "fast" ? 0.75 : 1) * (C[j].p >= 0 ? 1.25 : 1) * (f.jp || 1);
const open = (O, f, j, C, own = f.own) => { const z = O.Z[j]; for (const g of O.F) if (!g.fix && (g.c === j || g.nx === j) && foes(O, own, g.own) && !g.hid && (own !== ME || seeF(O, g))) return false; return C[j].p < 0 || !z.own || allied(O, own, z.own) || z.n <= 0 && foes(O, own, z.own); };
export function reach(O, f, max = 45) {   // { 칸: { t 걸리는 시간(초), b 앞 칸 } }
  const C = cellsOf(O), s = f.nx >= 0 ? f.nx : f.c, R = { [s]: { t: f.nx >= 0 ? (1 - f.pr) * f.T : 0, b: -1, n: 0 } }, XS = new Set(f.own === ME && !f.auto && !f.fake ? (O.xe || []).filter((e) => e.s).map((e) => e.i) : []), Q = [s], H = new Set(), D = new Set(); for (const g of O.F) if (!g.fix && foes(O, f.own, g.own) && !g.hid && (f.own !== ME || seeF(O, g))) { H.add(g.c); if (g.nx >= 0) H.add(g.nx); }
  while (Q.length) { let b = 0; for (let k = 1; k < Q.length; k++) if (R[Q[k]].t < R[Q[b]].t) b = k; const i = Q.splice(b, 1)[0]; if (D.has(i)) continue; D.add(i); if (XS.has(i) && i !== s) continue;   /* 보이는 이벤트 칸은 가로지르지 않는다. 그 칸을 골랐을 때만 들어간다 */ for (const j of C[i].adj) { if (D.has(j) || H.has(j)) continue; const z = O.Z[j]; if (C[j].p >= 0 && z.own && !allied(O, f.own, z.own) && !(z.n <= 0 && foes(O, f.own, z.own))) continue; const t = R[i].t + stepT(f, C, j); if (t <= max && (!R[j] || t < R[j].t - 1e-6)) { R[j] = { t, b: i, n: R[i].n + 1 }; Q.push(j); } } }
  return R;
}
const pathTo = (R, i) => { const P = []; for (let k = i; R[k] && R[k].b >= 0; k = R[k].b) P.unshift(k); return P; };
// 맞는 쪽이 보기에 어디서 오는가: 0 정면 · 1 옆 · 2 뒤
const sideP = (C, e, c, j) => { const d = V.dot(e.h, V.nrm(V.sub(C[j].pos, C[c].pos))); return d > 0.3 ? 0 : d < -0.75 ? 2 : 1; };
export const sideOf = (O, e, f) => sideP(cellsOf(O), e, e.c, f.c);
// 적의 칸으로 다가갈 자리: 가깝고, 될 수 있으면 옆이나 뒤
function approach(O, f, i, R, two) { const C = cellsOf(O), E = foesAt(O, f.own, i).sort((a, b) => b.n - a.n)[0]; let b = null; for (const j of two ? [...C[i].adj, ...C[i].adj2] : C[i].adj) { const q = R[j]; if (!q) continue; const sd = E ? sideP(C, E, i, j) : 0, s = q.t - sd * 5.5 + O.F.reduce((a, g) => a + (g !== f && !g.fix && g.c === j ? 3 : 0), 0); if (!b || s < b.s) b = { j, t: q.t, sd, s }; } return b; }

// ── 힘 ── 능력치 5 를 기준으로 한 점에 4%
const sk = (v) => 1 + (v - 5) * 0.04, EDG = { 1: 1.15, 0: 1, [-1]: 0.87 };
const oldK = (O) => clamp(1 - Math.max(0, O.t - WARN_T) / 1150, 0.3, 1);   // 오래 끌면 본거지가 약해진다
export const wallOf = (O, i) => { const C = cellsOf(O), z = O.Z[i]; let k = 1 + (C[i].def || 0); if (C[i].p >= 0 && z.own) { const r = ringOf(O, z.own, C[i].p); k += r.n / r.N * 0.8; if (O.cap[z.own] === i) k = (k + (z.own === ME ? 1.1 : 0.7)) * oldK(O); } return k; };
const atkP = (O, f) => f.n * sk(f.st.a) * (f.bst > O.t ? 1.25 : 1) * (f.r === "dash" ? 1.15 : 1), defP = (f) => f.n * sk(f.st.d) * (f.r === "wall" ? 1.25 : 1);
const holdP = (O, w, i) => (cellsOf(O)[i].p >= 0 && foes(O, w, O.Z[i].own) ? O.Z[i].n * wallOf(O, i) * 0.8 : 0) + foesAt(O, w, i).reduce((a, g) => a + defP(g), 0);
export const oddsN = (r) => (r >= 1.25 ? "우세" : r >= 0.85 ? "백중" : "열세");

// ── 명령 ── mv 이동 · at 공격 · def 방어 · amb 매복 · bom 폭격. targets 는 고를 수 있는 칸들 [{ i, t 걸리는 시간, r 승산, sd 치는 방향, war 치면 적이 되는 나라 }]
export const CMD = { sg: "점령전", mv: "이동", at: "공격", def: "방어", amb: "매복", bom: "폭격", dec: "가짜 함대" };
const RT = 48, wings = (O, i) => O.F.filter((g) => g.own === ME && g.auto === 1 && !g.fix && g.n > g.m * 0.4);
// 칠 수 있는 적 요새 [{ i, p, n 차지한 둘레, need, t 둘레까지 걸리는 시간, lock 본거지가 아직 닫혔다, core }] 가까운 순
export function fortsOf(O, all) {   // all: 아직 적이 아닌 나라의 요새도 (war 치면 적이 되는 나라)
  const f = myF(O), C = cellsOf(O); if (!f || f.fix) return []; const R = reach(O, f, 400), L = []; for (const P of planetsOf(O)) { const i = P.c[0], w = O.Z[i].own; if (!w || allied(O, ME, w) || !all && !foes(O, ME, w)) continue; const r = ringOf(O, ME, P.i), core = w === EMP && O.cap[EMP] === i, T = P.ring.flatMap((c) => [c, ...C[c].adj]).filter((c) => R[c]).map((c) => R[c].t); L.push({ i, p: P.i, n: r.n, need: r.need, t: T.length ? Math.min(...T) / 2.5 : 99, core, war: foes(O, ME, w) ? 0 : w, lock: core && coreGate(O).n < coreGate(O).need }); }
  return L.sort((a, b) => a.lock - b.lock || a.t - b.t);
}
// 요새전 명령: 둘레로 가서 모자란 타일을 차례로 밟고, 막아선 함대는 치고, 절반을 넘기면 요새 옆에 선다
function siegeGo(O, f, C) {
  const o = f.od; if (!o || o.k !== "sg" || f.nx >= 0 || f.path.length || O.t < (f.sgT || 0)) return; const P = planetsOf(O)[C[o.i].p]; if (!foes(O, ME, O.Z[o.i].own)) { f.od = null; return; }
  const go = openF(O, ME, o.i); if (go && C[f.c].adj.includes(o.i)) { if (f.n > f.m * 0.25) f.od = null; return; } if (f.tg >= 0) return; f.sgT = O.t + 0.6; const R = reach(O, f, 400), near = (L) => L.filter((c) => R[c] && c !== f.c && open(O, f, c, C)).sort((a, b) => R[a].t - R[b].t)[0];
  const c = near(go ? C[o.i].adj : P.ring.filter((q) => !(O.Z[q].own && allied(O, ME, O.Z[q].own)) && !(isNat(O.Z[q].own) && !foes(O, ME, O.Z[q].own)))); if (c !== undefined) { f.path = pathTo(R, c); return; }
  let b = null; for (const g of O.F) if (!g.fix && !g.hid && foes(O, ME, g.own) && C[g.c].near === P.i) { const q = approach(O, f, g.c, R); if (q && q.j !== f.c && (!b || q.t < b.t)) b = q; } if (b) f.path = pathTo(R, b.j);   /* 남은 타일을 적 함대가 막고 있다 */
}
// 스테이지로 가는 명령: 그 자리나 바로 옆 칸에 닿으면 판이 열린다
function stGo(O, f, C) {
  const o = f.od; if (!o || o.k !== "st" || f.nx >= 0 || f.path.length || O.t < (f.sgT || 0)) return; const q = O.cp && O.cp.L[o.x]; if (!q) { f.od = null; return; } o.i = q.i;
  if (f.c === q.i || C[f.c].adj.includes(q.i)) { f.od = null; O.ct = { st: o.x, e: -1, by: 0, sd: 0, amb: 0 }; return; } if (f.tg >= 0) return; f.sgT = O.t + 0.6; const R = reach(O, f, 900), T = [q.i, ...C[q.i].adj].filter((c) => R[c] && c !== f.c && open(O, f, c, C)).sort((a, b) => R[a].t - R[b].t)[0]; if (T !== undefined) { f.path = pathTo(R, T); return; }
  let b = null; for (const g of O.F) if (!g.fix && !g.hid && foes(O, ME, g.own)) { const a = approach(O, f, g.c, R); if (a && a.j !== f.c && (!b || a.t < b.t)) b = a; } if (b) f.path = pathTo(R, b.j);   /* 적 함대가 길을 막고 있으면 그 함대부터 친다 */
}
// 그 칸(또는 바로 옆)까지 몇 턴인가
export function stTurn(O, i) { const f = myF(O), C = cellsOf(O); if (!f || f.c === i || C[f.c].adj.includes(i)) return 0; const R = reach(O, f, 900), t = Math.min(...[i, ...C[i].adj].map((c) => (R[c] ? R[c].t : 1e9))); return t > 1e8 ? 9 : Math.max(1, Math.ceil(t / TN - 1e-6)); }
export function targets(O, k) {
  const f = myF(O), C = cellsOf(O), L = []; if (!f || f.fix || O.over) return L; if (k === "go") return O.bt.filter((b) => b.me).map((b) => ({ i: b.i }));
  const R = reach(O, f, RT), here = f.nx < 0 ? f.c : -1; if (k !== "sg" && k !== "dec") for (const i in R) if (R[i].n > STEPN) delete R[i];   /* 한 번에 세 칸까지 */
  if (k === "sg") return fortsOf(O).filter((q) => !q.lock);
  if (k === "dec") { if (O.dcT > O.t || O.F.some((g) => g.fake && g.own === ME)) return L; for (const i in R) if (+i !== here && C[i].p < 0) L.push({ i: +i, t: R[i].t }); return L; }
  if (k === "mv") { for (const i in R) if (+i !== here && open(O, f, +i, C)) L.push({ i: +i, t: R[i].t }); return L; }
  if (k === "def" || k === "amb") { for (const i in R) { const w = O.Z[i].own; if (k === "def" ? allied(O, ME, w) : C[i].p < 0 || w === ME) L.push({ i: +i, t: R[i].t, here: +i === here }); } return L; }
  const S = new Set(); for (const g of O.F) if (!g.fix && !g.hid && !allied(O, ME, g.own) && seeF(O, g)) S.add(g.c);
  const pw = atkP(O, f) + wings(O).reduce((a, g) => a + atkP(O, g) * 0.8, 0);
  for (const i of S) { const E = O.F.filter((g) => !g.fix && g.c === i && !allied(O, ME, g.own) && seeF(O, g)), w = C[i].p >= 0 && O.Z[i].own && !allied(O, ME, O.Z[i].own) ? O.Z[i].own : E[0] ? E[0].own : 0; if (!w) continue; const q = approach(O, f, i, R, k === "bom"); if (!q) continue; const d = (C[i].p >= 0 ? O.Z[i].n * wallOf(O, i) * 0.8 : 0) + E.reduce((a, g) => a + defP(g), 0); L.push({ i, t: q.t, sd: E.length ? q.sd : 0, r: pw * FLK[E.length ? q.sd : 0] / Math.max(0.5, d), war: isNat(w) && !foes(O, ME, w) ? w : 0, fl: E.length ? E[0].id : 0 }); }
  return L.sort((a, b) => !!a.war - !!b.war || a.t - b.t);
}
export function command(O, k, i) {
  if (k === "st") { const f = myF(O); if (!f || f.fix || !O.cp || !O.cp.L[i]) return false; undo(O); f.od = { k, i: O.cp.L[i].i, x: i }; f.sgT = 0; stGo(O, f, cellsOf(O)); return true; }
  const f = myF(O), q = (k === "sg" ? fortsOf(O, 1).filter((x) => !x.lock) : targets(O, k)).find((x) => x.i === i); if (!f || !q) return false; if (k === "dec") return decoy(O, f, i); undo(O); f.od = { k, i }; if (q.war) { O.rel[q.war] = Math.min(relOf(O, q.war), 0); chRel(O, q.war, -60); for (const n of O.nats) if (n !== q.war) chRel(O, n, -8); }
  if (q.fl) f.od.f = q.fl; f.sgT = 0; if (k !== "sg") route(O, f); else f.path = []; if (k === "at") for (const g of wings(O)) { g.od = { k: "at", i, f: q.fl, jn: 1 }; route(O, g); } return true;
}
export function undo(O) { const f = myF(O); if (!f) return; f.od = null; f.path = []; f.hid = 0; for (const g of O.F) if (g.od && g.od.jn) { g.od = null; g.path = []; } }
export const orderOf = (O) => { const f = myF(O); return f && f.od ? { ...f.od, t: etaOf(O, f) } : null; };
const hasteOf = (f) => (mine(f) ? 1.5 : 1);   // 내 함대는 한 턴에 세 칸을 다 간다
export const etaOf = (O, f) => { const C = cellsOf(O); return ((f.nx >= 0 ? (1 - f.pr) * f.T : 0) + f.path.reduce((a, j) => a + stepT(f, C, j), 0)) / hasteOf(f); };
// 명령에 맞는 길을 새로 낸다. 갈 길이 없으면 false
function route(O, f) { const o = f.od, C = cellsOf(O); if (!o) return false; if (o.k === "sg" || o.k === "st") { f.path = []; f.sgT = 0; return true; } const R = reach(O, f, 400), at = f.nx >= 0 ? f.nx : f.c; if (o.k === "at" || o.k === "bom") { const two = o.k === "bom" || f.r === "gun"; if (f.nx < 0 && (C[f.c].adj.includes(o.i) || two && C[f.c].adj2.includes(o.i)) && !f.fresh) { f.path = []; return true; } const q = approach(O, f, o.i, R, two); if (!q) return false; f.path = pathTo(R, q.j); return true; } if (!R[o.i]) return at === o.i; f.path = pathTo(R, o.i); return true; }

// ── 시간이 흐른다 ──
export function warStep(O, dt) {
  if (O.over || !O.F.length) return; const C = cellsOf(O); if (O.xq) xePick(O, { pir: "push", rep: "fix", ast: "dig", amb: "meet", sos: "save", pact: "yes", sal: "skim", gate: "skip", obs: "scan" }[O.xq.k]);   /* 화면은 고를 때까지 부르지 않는다. 봇은 무난한 쪽을 고른다 */ if (O.ct) ctAuto(O); if (!O.cp) cpNew(O); O.t += dt; O.fi = O.fi || {}; const FR = [];
  for (const f of O.F) if (f.fix > 0 && (f.fix -= dt) <= 0) { f.fix = 0; const c = O.cap[f.own]; if (c === undefined) { f.gone = 1; continue; } f.c = c; f.n = f.m * (f.own === ME && !f.auto && cdOn(O, "fix") ? 0.6 : 0.85); f.od = null; f.path = []; f.nx = -1; if (f.own === ME) tell(O, f, f.auto ? "수리를 마쳤다. 전선으로 돌아간다." : "함대를 다시 세웠다. 이번엔 정면을 피하자.", !f.auto); EV(O, { t: "warp", c, own: f.own }); }
  if (O.F.some((f) => f.gone)) O.F = O.F.filter((f) => !f.gone);
  tricks(O, dt, C); xeTick(O, dt, C);
  { const f = myF(O); if (f && !f.fix) { siegeGo(O, f, C); stGo(O, f, C); } }
  for (const f of O.F) if (!f.fix) { move(O, f, dt, C); }
  for (const f of O.F) if (!f.fix && f.nx < 0) { const t = aim(O, f, C); if (t >= 0 && !quiet(O, f, t)) { FR.push([f, t]); } else f.tg = -1; }
  for (const [f, t] of FR) if (!O.ct) fire(O, f, t, dt, C);
  for (const f of O.F) if (!f.fix && f.n <= f.m * 0.04 + 0.12) fall(O, f);
  heal(O, dt, C);
  if ((O.bT -= dt) <= 0) { O.bT = 0.3; look(O); fights(O, FR, C); planetTurn(O); if (O.t > O.tgT) aimEmp(O); }
  for (const f of O.F) if (!f.fix && !f.fake && (f.own !== ME || f.auto) && !(f.od && f.od.k === "amb" && O.t < (f.ambT || 0)) && (f.tk -= dt) <= 0) { f.tk = 2.2 + rnd(orr(O)) * 2; think(O, f, C); }
  if ((O.adT -= dt) <= 0) { O.adT = 24 + rnd(orr(O)) * 12; advise(O, C); } judge(O);
}
function turn(f, d, k) { const a = V.nrm(d), q = [f.h[0] + (a[0] - f.h[0]) * k, f.h[1] + (a[1] - f.h[1]) * k, f.h[2] + (a[2] - f.h[2]) * k]; f.h = V.len(q) < 0.05 ? V.nrm([f.h[0] + a[2] * 0.3, f.h[1], f.h[2] - a[0] * 0.3]) : V.nrm(q); }
function move(O, f, dt, C) {
  if (f.nx < 0) {
    const o = f.od; if (o && o.f) { const e = fById(O, o.f); if (!e || e.fix || f.own === ME && !seeF(O, e)) { delete o.f; if (o.k === "at" && !(C[o.i].p >= 0 && foes(O, f.own, O.Z[o.i].own))) { f.od = null; f.path = []; } } else if (e.c !== o.i) { o.i = e.c; f.path = []; if (!route(O, f)) f.od = null; } }   // 쫓던 함대가 옮겨 가면 따라간다
    if (!f.path.length || f.wtT > O.t) return; if (mine(f)) { const n = Math.floor(O.t / TN); if (f.mt !== n) { f.mt = n; f.ms = 0; } if (f.ms >= STEPN) return; }   /* 한 턴에 세 칸까지 */ const j = f.path[0]; if (!C[f.c].adj.includes(j)) { f.path = []; if (f.od) route(O, f); return; }
    if (f.own !== ME || f.auto) { if (!(f.od && f.od.k === "run") && C[f.c].adj.some((k) => foesAt(O, f.own, k).some((g) => g.nx < 0)) && !(f.od && f.od.k === "at" && f.path.length > 0 && f.od.i === j)) return; }   // 길에서 적을 만나면 먼저 싸운다
    if (!open(O, f, j, C)) { f.wt = (f.wt || 0) + dt; if (f.wt > 0.6) { f.wt = 0; f.path = []; if (f.od && !route(O, f)) f.od = null; } return; }
    if (mine(f)) f.ms++; f.path.shift(); f.nx = j; f.pr = 0; f.T = stepT(f, C, j); f.wt = 0; f.hid = 0; f.fresh = 0;
  }
  turn(f, V.sub(C[f.nx].pos, C[f.c].pos), Math.min(1, dt * 3)); f.pr += dt / f.T * hasteOf(f); if (f.pr < 1) return; const j = f.nx; f.lc = f.c; f.c = j; f.nx = -1; f.pr = 0; take(O, f, j, C); if (f.own === ME && !f.auto && !f.fake) xeHit(O, f, j);
  if (f.od && f.od.i === j && !f.path.length) { const k = f.od.k; if (k === "mv" || k === "at" || k === "run") f.od = null; else if (k === "amb") f.hid = foesAt(O, f.own, j).length || C[j].adj.some((q) => foesAt(O, f.own, q).length) ? 0 : 1; }
}
export const ownN = (o) => (o === ME ? "우리" : o === EMP ? "기계제국" : o ? natBy(o).s2 : "빈 땅"); const josaG = (s) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return c % 28 ? "이" : "가"; };
// 행성 하나: 주인(top)은 요새를 쥔 쪽. A 는 둘레 타일을 누가 몇 개 쥐었는지 [{ o 주인, n }] 많은 순
export function planetOwn(O, p) { const n = {}, P = planetsOf(O)[p]; for (const c of P.ring) { const w = O.Z[c].own; n[w] = (n[w] || 0) + 1; } return { A: Object.keys(n).map((o) => ({ o: +o, n: n[o] })).sort((a, b) => b.n - a.n || b.o - a.o), top: O.Z[P.c[0]].own, N: P.ring.length }; }
// 전쟁의 판세: 요새 5(본거지 8) · 둘레 타일 0.35 · 함대 힘 1.1. a 우리(동맹 포함) · e 기계제국 · n 나머지 나라 · tr 지난 한 분의 흐름
export function sway(O) {
  const C = cellsOf(O), v = { a: 0, e: 0, n: 0 }, k = (o) => (o === EMP ? "e" : allied(O, ME, o) ? "a" : "n"), me = { l: 0, f: 0 }, en = { l: 0, f: 0 };
  O.Z.forEach((z, i) => { if (z.own && C[i].rg >= 0) v[k(z.own)] += 0.35; if (!z.own || C[i].p < 0) return; v[k(z.own)] += O.cap[z.own] === i ? 8 : 5; if (z.own === ME) me.l++; else if (z.own === EMP) en.l++; }); for (const f of O.F) if (!f.fix && !f.fake) { v[k(f.own)] += f.n * 1.1; if (f.own === ME) me.f++; else if (f.own === EMP) en.f++; }
  const s = v.a / Math.max(1, v.a + v.e), H = O.sw || (O.sw = []); if (!H.length || O.t - H.at(-1)[0] > 5) { H.push([Math.round(O.t), Math.round(s * 1000) / 1000]); if (H.length > 13) H.shift(); } const d = s - H[0][1];
  return { ...v, s, me, en, tr: d > 0.025 ? 1 : d < -0.025 ? -1 : 0, w: s > 0.56 ? "우세" : s > 0.42 ? "팽팽" : "열세" };
}
// 행성의 주인이 바뀌면 알린다
function planetTurn(O) { const L = O.pw || (O.pw = PNAME.map((_, p) => planetOwn(O, p).top)); PNAME.forEach((n, p) => { const w = planetOwn(O, p).top; if (!w || w === L[p]) return; const q = L[p]; L[p] = w; note(O, w === ME ? `${n} 확보` : `${jo(n, "은", "는")} 이제 ${ownN(w)} 땅${q === ME ? " · 우리가 밀려났다" : ""}`, allied(O, ME, w) ? 1 : -1, planetsOf(O)[p].c[0]); EV(O, { t: "pl", c: planetsOf(O)[p].c[0], p, own: w }); }); }
// 빈 칸에 들어서면 우리 것이 된다
function take(O, f, j, C) {
  if (f.fake) return; const z = O.Z[j], w = z.own; if (allied(O, f.own, w) && w || w && !foes(O, f.own, w)) return; z.own = f.own; if (C[j].p < 0) {   // 둘레 타일: 절반을 넘기면 요새가 열린다
    if (!(C[j].rg >= 0)) return; EV(O, { t: "tile", c: j, own: f.own }); if (f.own === ME && !f.auto) for (const q of C[j].adj) if (C[q].rg === C[j].rg && (!O.Z[q].own || foes(O, ME, O.Z[q].own)) && !foesAt(O, ME, q).length) { O.Z[q].own = ME; EV(O, { t: "tile", c: q, own: ME }); }   /* 내 함대는 옆 타일까지 함께 차지한다 */
    const p = C[j].rg, F = planetsOf(O)[p].c[0], q = O.Z[F].own; if (f.own === ME) { O.pt += f.auto ? 0.5 : 2; const r = ringOf(O, ME, p); if (q && !allied(O, ME, q)) note(O, r.n === r.need && openF(O, ME, F) ? `${C[F].name}를 칠 수 있다` : r.n < r.need ? `${PNAME[p]} 둘레 ${r.n}/${r.need} 점령` : `${PNAME[p]} 둘레 ${r.n}칸 점령`, 1, j); } else if (q === ME && foes(O, ME, f.own)) { const r = ringOf(O, f.own, p); if (r.n === r.need) note(O, `${C[F].name}가 포위당했다`, -1, j); }
    return; }
  if (w === EMP && O.cap[EMP] !== j) { O.fk = (O.fk | 0) + 1; }
  z.n = GAR(O, f.own, 0) * 0.35; z.h = O.t; for (const c of planetsOf(O)[C[j].p].ring) if (O.Z[c].own === w && !O.F.some((g) => g.c === c && !g.fix && g.own === w)) O.Z[c].own = f.own; EV(O, { t: "cap", c: j, own: f.own }); const mine = f.own === ME;
  if (mine) { O.zw++; O.pt += f.auto ? 8 : 20; if (!f.auto) note(O, `${C[j].name} 함락${w ? ` · ${ownN(w)} 땅` : ""}`, 1, j); if (w === EMP) for (const n of O.nats) chRel(O, n, 5); if (f.auto) tell(O, f, `${jo(C[j].name, "을", "를")} 함락했다. 다음 목표로 이동한다.`); } else if (w === ME) { O.zl++; note(O, `${ownN(f.own)}${josaG(ownN(f.own))} 우리 ${C[j].name} 함락`, -1, j); } else if (isNat(f.own) && w === EMP) tell(O, f, `${C[j].name}에서 기계제국을 몰아냈다.`);
  if (w && O.cap[w] === j) { delete O.cap[w]; if (isNat(w)) { note(O, `${natBy(w).s2} 함락 · 수도를 ${ownN(f.own)}${josaG(ownN(f.own))} 차지`, -1, j); for (const g of O.F) if (g.own === w) g.gone = 1; O.Z.forEach((q) => { if (q.own === w) { q.own = 0; q.n *= 0.5; } }); O.F = O.F.filter((g) => !g.gone); O.nats = O.nats.filter((n) => n !== w); } }
}
// 어디를 쏘는가: 명령한 칸이 먼저, 아니면 옆 칸의 적 함대
function aim(O, f, C) {
  if (f.fake) return -1; const o = f.od, c = C[f.c], far = f.r === "gun" || o && o.k === "bom"; if (o && (o.k === "at" || o.k === "bom") && !f.path.length) { const i = o.i, ok = c.adj.includes(i) || far && c.adj2.includes(i); if (ok) { if (foesAt(O, f.own, i).length || C[i].p >= 0 && foes(O, f.own, O.Z[i].own) && O.Z[i].n > 0 && openF(O, f.own, i)) return i; if (c.adj.includes(i) && o.k === "at") { f.path = [i]; return -1; } f.od = null; } else if (!route(O, f)) f.od = null; if (f.od && !ok) return -1; }
  if (o && o.k === "run" || f.path.length && f.own === ME && !f.auto) return -1;
  const e = fById(O, f.fo); if (e && !e.fix && !e.hid && foes(O, f.own, e.own) && (c.adj.includes(e.c) || f.r === "gun" && c.adj2.includes(e.c))) return e.c; let b = null; for (const j of c.adj) for (const g of foesAt(O, f.own, j)) if (!b || g.n < b.n) b = g; if (!b && f.r === "gun") for (const j of c.adj2) for (const g of foesAt(O, f.own, j)) if (!b || g.n < b.n) b = g; if (b) { f.fo = b.id; return b.c; } return -1;
}
const KF = 0.036, KG = 0.026;
// ══ 교전 ══ 내 함대가 적 함대와 맞닿으면 지도가 멈추고 전투판(fleettac.js)으로 들어간다. 한 턴에 한 번뿐이다
//  O.ct = { e 적 함대, by 0 내가 걸었다 · 1 적이 걸었다, sd 어디서 쳤나, amb 1 우리 매복 · -1 적이 뒤를 잡았다, pir 해적 }
const quiet = (O, f, i) => { const m = myF(O); if (!m || !(m.sf > O.t)) return false; return f === m ? foesAt(O, ME, i).length > 0 : m.c === i && foes(O, ME, f.own) && !foesAt(O, f.own, i).some((g) => g !== m); };
function meet(O, f, E) {
  const by = mine(f) ? 0 : 1, m = by ? E : f, e = by ? f : E; if (m.sf > O.t) return; const sd = by ? sideOf(O, m, f) : E.foo > O.t ? 2 : sideOf(O, E, f), amb = f.hid ? (by ? -1 : 1) : by && sd === 2 ? -1 : 0;
  O.ct = { e: e.id, by, sd: by ? 0 : sd, amb }; f.hid = E.hid = 0; m.tg = e.c; m.fo = e.id; EV(O, { t: "amb", c: e.c }); if (amb > 0) tell(O, m, "걸려들었어. 지금이야!", 1);
}
// 전투판에 올릴 함대들. 둘레 한 칸 안의 적 하나와 우리 편 하나가 거든다
export function ctSpec(O) {
  const q = O.ct, m = myF(O), C = cellsOf(O), K = Math.max(1, O.K) ** 0.6; if (!q || !m) return null; if (q.st !== undefined || q.fo >= 0) return stSpec(O, q, m); const nm = (f, k) => ({ id: f.id, own: f.own, nm: f.nm, fl: f.fl || "", r: f.r, st: { ...f.st }, n: f.n * clamp(f.m / ((mine(f) ? FN : 9 * O.K)), 0.5, 1), m: f.m, bst: f.bst > O.t ? 1.25 : 1, k: k * (dry(O, f) ? 0.88 : 1), look: isNat(f.own) ? natBy(f.own).look : "" }), o = { lv: O.lv, seed: (O.seed ^ Math.imul(Math.round(O.t * 10) + 11, 0x9e3779b1)) | 0, by: q.by | 0, sd: q.sd | 0, amb: q.amb | 0, p: Math.max(0, C[m.c].near ?? O.hm[ME]), c: m.c, pt: O.cp ? O.cp.pt : [] };
  if (q.pir) return { ...o, pir: 1, a: [nm(m, 1)], e: [{ id: -9, own: -9, nm: "해적선단", fl: "", r: "dash", st: { a: 7 + O.lv * 0.3, d: 5 + O.lv * 0.3, s: 7, t: 5 }, n: 7.5, m: 10, k: 1, cm: "", look: "" }] };
  const e = fById(O, q.e); if (!e) return null; const by = (f) => C[m.c].adj.includes(f.c) || C[e.c].adj.includes(f.c) || f.c === e.c, on = O.F.filter((f) => f !== m && f !== e && !f.fix && !f.fake && !f.hid && f.nx < 0 && f.n > f.m * 0.25 && by(f)).sort((a, b) => b.n - a.n), fort = C[e.c].p >= 0 && allied(O, e.own, O.Z[e.c].own) ? 1.12 : 1;
  return { ...o, a: [m, ...on.filter((f) => allied(O, ME, f.own)).slice(0, 1)].map((f) => nm(f, mine(f) ? 1 : K)), e: [e, ...on.filter((f) => foes(O, ME, f.own) && (f.own === e.own || allied(O, f.own, e.own))).slice(0, 1)].map((f) => nm(f, K * fort)) };
}
// 불리하면 다른 목표를 고를 수 있다
export function ctOps(s) { if (s.op) return [s.op]; if (s.pir) return ["front"]; const v = (L) => L.reduce((a, f) => a + f.n / f.m * f.k * sk(f.st.a) * sk(f.st.d), 0), r = v(s.a) / Math.max(0.1, v(s.e)); return r < 0.95 ? ["front", "hold", "out"] : ["front"]; }
export const ctAuto = (O) => { const s = ctSpec(O); if (!s) { O.ct = null; return null; } const T = TC.autoRun(TC.makeTac({ ...s, op: s.op || "front" })); ctEnd(O, T); return T; };
// 전투판의 결과를 지도에 옮긴다
export function ctEnd(O, T) {
  const q = O.ct, m = myF(O), C = cellsOf(O); O.ct = null; if (!q || !m) return; const od = m.od, go = () => { if (od && !m.fix && !["at", "amb", "run"].includes(od.k)) command(O, od.k, od.k === "st" ? od.x : od.i); };   /* 이기면 가던 길을 마저 간다 */ const ov = T.over || { win: false, draw: 1 }, L = T.dr ? [{ id: m.id, k: T.k }] : TC.left(T), me = L[0], te = (Math.floor(O.t / TN + 1e-6) + 1) * TN; m.sf = te; m.od = null; m.path = []; m.fo = m.tg = -1; m.hid = 0; m.ht = O.t; O.bt = O.bt.filter((b) => !b.f.includes(m.id));
  if (q.st !== undefined || q.fo >= 0) return stEnd(O, q, T, ov, me, m);
  if (q.pir) { m.n = Math.max(m.m * 0.2, m.n * me.k); if (ov.win) m.n = Math.min(m.m, m.n + m.m * 0.15); xePick(O, ov.win ? "win" : "lose"); if (ov.win) go(); return; }
  const flee = (f, k) => { f.n = Math.max(f.m * 0.12, f.n * k); f.ht = O.t; f.hid = 0; f.fo = f.tg = -1; const R = reach(O, f, 200); let t = -1, bt = 1e9; for (const c in R) if (C[c].p >= 0 && allied(O, f.own, O.Z[c].own) && R[c].t < bt) { bt = R[c].t; t = +c; } f.od = t >= 0 ? { k: "run", i: t } : null; f.path = t >= 0 ? pathTo(R, t) : []; };
  for (const g of L.slice(1)) { const f = fById(O, g.id); if (!f || f.fix) continue; const dead = g.out || g.k <= 0.01; if (g.sd) { if (dead) { f.hf = m.id; f.n = 0; fall(O, f); } else if (ov.win) flee(f, g.k * (T.op === "hold" ? 0.5 : 0.8)); else { f.n = Math.max(f.m * 0.15, f.n * g.k); f.ht = O.t; f.sf = te; } } else if (dead) { f.hf = q.e; f.n = 0; fall(O, f); } else f.n = Math.max(f.m * 0.15, f.n * g.k); }
  if (ov.win && T.op === "out") { m.n = Math.max(m.m * 0.5, m.n * me.k); m.c = O.cap[ME] ?? m.c; m.nx = -1; EV(O, { t: "warp", c: m.c, own: ME }); O.pt += 5; loot(O, 1.2); }
  else if (ov.win) { m.n = T.op === "hold" ? m.m : Math.min(m.m, Math.max(m.m * 0.35, m.n * me.k + m.m * 0.2)); O.pt += 4; loot(O, T.op === "hold" ? 1.4 : 1); go(); }
  else if (ov.draw) { m.n = Math.max(m.m * 0.15, m.n * me.k * (ov.why === "ret" ? 0.85 : 1)); m.sf = te + TN; const b = C[m.c].adj.filter((j) => C[j].p < 0 && open(O, m, j, C) && !O.F.some((f) => !f.fix && f.c === j)).sort((x, y) => V.len(V.sub(C[y].pos, C[fById(O, q.e).c].pos)) - V.len(V.sub(C[x].pos, C[fById(O, q.e).c].pos)))[0]; if (b !== undefined) m.c = b; note(O, "교전에서 물러났다", -1, m.c); }
  else { m.hf = q.e; m.n = 0; fall(O, m); O.pt += 3; } look(O); judge(O);
}
function fire(O, f, i, dt, C) {
  const z = O.Z[i], L = foesAt(O, f.own, i), bom = f.od && f.od.k === "bom", E = L.find((g) => g.id === f.fo) || L.sort((a, b) => b.n - a.n)[0]; if (E && !E.fake && !f.fake && !bom && (mine(f) || mine(E))) return meet(O, f, E); f.tg = i; turn(f, V.sub(C[i].pos, C[f.c].pos), Math.min(1, dt * (0.5 + 0.08 * f.st.s))); if (f.hid) { f.hid = 0; f.bs = 7; EV(O, { t: "amb", c: f.c }); if (f.own === ME) tell(O, f, "적이 들어왔다. 전 함대 사격!", !f.auto); } if (f.bs > 0) f.bs -= dt;
  let p = KF * f.n * sk(f.st.a) * (f.bst > O.t ? 1.25 : 1) * (f.r === "dash" ? 1.15 : 1) * (f.bs > 0 ? 1.9 * (f.own === ME && !f.auto ? 1 + 0.15 * rx(O, "hid") : 1) : 1) * (bom ? (E ? 0.2 : 0.6) : 1) * (dry(O, f) ? 0.7 : 1) * (f.own !== ME && !(E ? E.own === ME : z.own === ME) ? (O.t < 130 ? 0.15 : 1) : 1) * dt;   /* 우리가 끼지 않은 싸움은 처음 2분 남짓 팽팽하다. 도우러 갈 시간이 있다 */
  const g = C[i].p >= 0 && foes(O, f.own, z.own) && z.n > 0 && openF(O, f.own, i);
  if (E) { f.fo = E.id; const sd = E.foo > O.t ? 2 : sideOf(O, E, f), q = E.od && E.od.k === "def" && E.nx < 0, k = (q ? [1, 1.15, 1.35] : FLK)[sd]; f.sd = sd; let d = p * (g ? 0.65 : 1) * k * EDG[FF.edgeOf(f.form, E.form)] / (sk(E.st.d) * (E.r === "wall" ? 1.25 : 1) * (q ? 1.35 : 1) * (1 + (C[i].p >= 0 && allied(O, E.own, z.own) ? (C[i].def || 0) : 0) * 0.6)); if (O.t < 130 && f.own !== ME && E.own !== ME) d = clamp(E.n - E.m * 0.45, 0, d); if (E.fake) return fooled(O, f, E, dt); E.n -= d; E.ht = O.t; E.hf = f.id; if (E.fo < 0 || !fById(O, E.fo)) E.fo = f.id; O.fi[i] = O.t; } else f.sd = 0;
  if (g) { z.n = Math.max(0, z.n - p * (E ? 0.35 : 1) / wallOf(O, i)); z.h = O.t; if (!bom || C[f.c].adj.includes(i)) { f.n -= KG * z.n * (O.cap[z.own] === i ? 0.6 : 1) * dt / sk(f.st.d); f.ht = O.t; } if (z.own === ME && !(O.wrn > O.t)) { O.wrn = O.t + 25; note(O, `${C[i].name} 피격`, -1, i); } }
}
function fall(O, f) {
  const C = cellsOf(O), k = fById(O, f.hf); EV(O, { t: "die", c: f.c, id: f.id, own: f.own }); f.fix = f.once || f.own === EMP && k && mine(k) ? 1e9 : f.own === ME ? (f.auto ? 40 : 22) : f.own === EMP ? clamp(75 - O.lv * 3 - O.t / 60, 38, 75) : 70; f.n = 0; f.od = null; f.path = []; f.nx = -1; f.hid = 0; f.fo = -1; f.tg = -1; if (O.cap[f.own] !== undefined) f.c = O.cap[f.own];
  if (k && allied(O, ME, k.own) && !allied(O, ME, f.own)) { O.pt += k.own !== ME ? 1 : k.auto ? 4 : 11; if (k.own === ME) { O.zw++; if (!k.auto) note(O, `${f.nm} 격파`, 1, k.c); if (f.own === EMP) for (const n of O.nats) chRel(O, n, 7); } }
  if (f.own === ME) { O.zl++; if (!f.auto) note(O, "내 함대 격파 · 기지에서 재편성", -1); } for (const g of O.F) if (g.fo === f.id) g.fo = -1;
}
function heal(O, dt, C) {
  for (const f of O.F) if (!f.fix && f.n < f.m && O.t - f.ht > 4 && !f.fake && !dry(O, f) && !(f.own === ME && !f.auto && cdOn(O, "fix"))) { const z = O.Z[f.c], own = allied(O, f.own, z.own); f.n = Math.min(f.m, f.n + f.m * dt * (own && C[f.c].p >= 0 ? 0.04 : own && C[f.c].rg >= 0 && allied(O, f.own, O.Z[planetsOf(O)[C[f.c].rg].c[0]].own) ? 0.024 : own ? 0.008 : 0.003) * (f.r === "main" ? 1.2 : 1) * (f.own === ME && !f.auto ? 1 + 0.2 * rx(O, "sup") : 1)); }
  O.Z.forEach((z, i) => { if (z.own && C[i].p >= 0 && cutP(O, z.own, C[i].p)) { z.n = Math.max(z.n - z.n * 0.007 * dt, Math.min(z.n, GAR(O, z.own, 0) * 0.35)); return; } if (!z.own || C[i].p < 0 || O.t - z.h < 9) return; const hq = O.cap[z.own] === i, e = z.own === EMP ? O.K : 1, cap = GAR(O, z.own, hq), r = ringOf(O, z.own, C[i].p); if (z.n < cap) z.n = Math.min(cap, z.n + dt * (hq ? 0.05 : 0.035) * e * (r.n >= r.need ? 1 : 0.3)); });   /* 포위되면 병력이 잘 채워지지 않는다 */
}
// 이어진 싸움을 한 덩어리로 묶는다: bt = [{ i 가운데 칸, cs 칸들, f 함대들, t0, me 우리 편이 끼었는가 }]
function fights(O, FR, C) {
  const G = []; for (const [f, t] of FR) { const S = [f.c, t], ids = [f.id, ...foesAt(O, f.own, t).map((g) => g.id)], hit = G.filter((g) => S.some((c) => g.cs.includes(c))); const b = { cs: S, f: ids, w: { [t]: 1 } }; for (const g of hit) { b.cs.push(...g.cs); b.f.push(...g.f); for (const k in g.w) b.w[k] = (b.w[k] || 0) + g.w[k]; G.splice(G.indexOf(g), 1); } G.push(b); }
  O.bt = G.map((b) => { const f = [...new Set(b.f)], cs = [...new Set(b.cs)], old = O.bt.find((q) => q.f.some((x) => f.includes(x))), i = old && b.w[old.i] ? old.i : +Object.keys(b.w).sort((x, y) => b.w[y] - b.w[x] || C[y].p - C[x].p)[0], own = f.map((x) => fById(O, x)).filter(Boolean); return { i, cs, f, t0: old ? old.t0 : O.t, me: own.some((g) => g.own === ME && !g.fake) && (own.some((g) => foes(O, ME, g.own) && !g.fake) || cs.some((c) => C[c].p >= 0 && foes(O, ME, O.Z[c].own))) || cs.some((c) => O.Z[c].own === ME && C[c].p >= 0) ? 1 : 0, see: own.some((g) => seeF(O, g)) ? 1 : 0 }; });
  for (const b of O.bt) if (b.me) for (const id of b.f) { const g = fById(O, id); if (g && isNat(g.own) && !foes(O, ME, g.own)) chRel(O, g.own, 0.12); }   // 함께 싸우면 가까워진다
}
// 기계제국이 노리는 상대: 돌아가며 바뀐다
function aimEmp(O) { const o = orr(O), L = [ME, ...O.nats], w = L.map((k) => (k === ME ? (O.t < 200 ? 0 : 0.8 + 0.06 * O.lv) : 1)); let r = rnd(o) * w.reduce((a, b) => a + b, 0), k = 0; while (k < L.length - 1 && (r -= w[k]) > 0) k++; O.tgt = L[k]; O.tgT = O.t + 80 + rnd(o) * 60; if (O.tgt === ME) { const f = myF(O); if (f) tell(O, f, pick(O, ["기계제국 함대가 우리 쪽으로 방향을 틀었어. 기지를 비우지 마.", "적의 다음 목표는 우리야. 오는 길목에 매복해 두자."]), 1); } }

// ── 스스로 움직이는 함대 ── 힘을 모아 이길 만한 곳을 치고, 다치면 돌아가 고친다
function think(O, f, C) {
  const Z = O.Z, own = f.own, o = orr(O), hq = O.cap[own]; if (f.fr) { if (O.t < 130 && C[f.c].adj.some((j) => foesAt(O, own, j).length)) return; f.fr = 0; } if (f.od && f.od.k === "run") { if (f.nx < 0 && !f.path.length || f.n > f.m * 0.85) f.od = null; else return; } if (f.od && f.od.jn && f.n > f.m * 0.35) return; const hurt = f.n < f.m * (own === EMP ? 0.27 : 0.32), busy = f.tg >= 0;
  if (hurt && !(hq === f.c)) { const R = reach(O, f, 80); let b = -1, bt = 1e9; for (const i in R) if (C[i].p >= 0 && allied(O, own, Z[i].own) && !C[i].adj.some((j) => foesAt(O, own, j).length) && R[i].t < bt) { bt = R[i].t; b = +i; } if (b >= 0 && b !== f.c) { f.od = { k: "run", i: b }; f.path = pathTo(R, b); f.fo = -1; if (own === ME && f.auto) tell(O, f, "피해가 크다. 기지로 돌아가 수리하겠다."); return; } }
  if (busy || hurt) return; if (f.n < f.m * 0.7 && C[f.c].p >= 0 && allied(O, own, Z[f.c].own)) return; if (f.nx >= 0 && f.od && f.path.length > 3) return;
  const R = reach(O, f, own === EMP ? 110 : 80), pw = atkP(O, f), me = myF(O), P = planetsOf(O), L = [], guard = isNat(own) && O.F.find((g) => g.own === own) === f, warT = isNat(own) ? 1.05 : 0.95;
  const pal = (i) => O.F.reduce((a, g) => a + (g !== f && !g.fix && allied(O, own, g.own) && (g.od && g.od.k === "at" && g.od.i === i || g.tg === i) ? atkP(O, g) : 0), 0), idle = O.F.filter((g) => g !== f && g.own === own && !g.fix && !(g.od && g.od.k !== "mv") && g.tg < 0 && g.n > g.m * 0.6 && !(own === ME && !g.auto));
  const S = new Set(); for (const g of O.F) if (!g.fix && !g.hid && foes(O, own, g.own)) S.add(g.c);   /* 요새의 주인은 스테이지에서만 바뀐다 */
  const hot = P[O.hm[own]] ? new Set(P[O.hm[own]].c.flatMap((c) => [c, ...C[c].adj])) : new Set();   // 집 둘레
  for (const i of S) {
    const q = approach(O, f, i, R, f.r === "gun"); if (!q) continue; const w = Z[i].own, core = C[i].p >= 0 && O.cap[w] === i, fl = foesAt(O, own, i), home = hot.has(i) && fl.length; if (core && w === EMP && own !== ME && !allied(O, ME, own)) continue; if (core && w === EMP && !(me && (me.od && me.od.k === "at" && me.od.i === i || me.tg === i))) continue; if (own === EMP && O.t < 200 && (w === ME || fl.some((g) => g.own === ME)) && !home) continue; if (guard && !home && q.t > 22) continue; if (own === ME && f.auto === 2 && !home && q.t > 30) continue;
    const d = holdP(O, own, i), p = pal(i), near = idle.reduce((a, g) => a + (V.len(V.sub(C[g.c].pos, C[i].pos)) < 14 ? atkP(O, g) * 0.8 : 0), 0), r = (pw * FLK[fl.length ? q.sd : 0] + p + Math.min(near, pw * 1.5)) / Math.max(0.4, d); if (r < warT * (home ? 0.75 : 1)) continue;
    L.push({ i, fl: fl[0] ? fl[0].id : 0, s: Math.min(r, 1.9) + (home ? 1.6 : 0) + (core ? 0.9 : 0) + (p ? 0.7 : 0) + (own === EMP && (w === O.tgt || fl.some((g) => g.own === O.tgt)) ? 0.9 : 0) - q.t / 38 + (C[i].p >= 0 ? 0.35 : 0) + (fl[0] && fl[0].fake ? 1.4 : 0) + rnd(o) * 0.5 });
  }
  L.sort((a, b) => b.s - a.s); const b = L[0]; if (b && !(own === ME && f.auto === 1 && me && !me.fix && b.s < 1.2)) { if (f.od && f.od.k === "at" && f.od.i === b.i) return; f.od = { k: "at", i: b.i, f: C[b.i].p < 0 ? b.fl : 0 }; if (!route(O, f)) f.od = null; else if (own !== EMP && Z[b.i].own === EMP && C[b.i].p >= 0 && rnd(o) < 0.5) tell(O, f, pick(O, [`${jo(C[b.i].name, "을", "를")} 공격한다.`, `${C[b.i].name}를 친다. 측면을 엄호해 달라.`])); return; }
  if (f.od && f.od.k === "at") { f.od = null; f.path = []; }
  // 칠 곳이 없으면 둘레 타일부터 넓힌다: 제국은 노리는 상대의 행성, 우리 쪽은 내가 있는 행성, 지키는 함대는 집 둘레의 빼앗긴 타일
  if (!f.od) { let t = -1, bs = -1e9; for (const p of P) { const w = Z[p.c[0]].own, mineP = allied(O, own, w), hm = p.i === O.hm[own]; if (!mineP && !foes(O, own, w)) continue; if ((guard || own === ME && f.auto === 2) && !hm) continue; if (!mineP && own === EMP && w === ME && O.t < 200) continue; if (!mineP && O.cap[EMP] === p.c[0] && own !== ME && !allied(O, own, ME)) continue; const near = own === ME && f.auto === 1 && me && !me.fix && C[me.c].near === p.i, r = ringOf(O, own, p.i); if (own === ME && f.auto === 1 && !near) continue; for (const i of p.ring) { const z = Z[i].own; if (allied(O, own, z) && z || z && !foes(O, own, z) || !R[i] || O.F.some((g) => g !== f && !g.fix && allied(O, own, g.own) && (g.c === i || g.od && g.od.i === i))) continue; const s = -R[i].t + (mineP ? 14 : 0) + (w === O.tgt && own === EMP ? 16 : 0) + (r.n >= r.need ? -16 : 6) + rnd(o) * 5; if (s > bs) { bs = s; t = i; } } } if (t >= 0) { f.od = { k: "mv", i: t }; f.path = pathTo(R, t); return; } }
  // 그것도 없으면: 첫째 함대는 나를 따르고, 나머지는 노리는 행성 쪽 길목으로 나간다
  if (f.od) return; let g = -1; if (own === ME && f.auto === 1 && me && !me.fix) { if (!C[me.c].adj.includes(f.c) && me.c !== f.c) { const J = C[me.c].adj.filter((j) => R[j]).sort((x, y) => R[x].t - R[y].t)[0]; if (J !== undefined) g = J; } } else if (guard || own === ME) { if (!hot.has(f.c) || f.n < f.m * 0.9 && C[f.c].p < 0) g = hq; } else { const T = own === EMP ? O.hm[O.tgt] : O.hm[EMP], tp = P[T] && P[T].pos; if (tp) { let bd = V.len(V.sub(C[f.c].pos, tp)) - 1; for (const i in R) if (R[i].t < 26 && C[i].p < 0 && !O.F.some((x) => x.c === +i && x !== f)) { const d = V.len(V.sub(C[i].pos, tp)); if (d < bd && d > P[T].r + 5.6) { bd = d; g = +i; } } } if (own === EMP && O.t > 200 && rnd(o) < 0.4) { const n = (O.sl || []).find((q) => q.o === ME && !(q.cut > O.t) && R[q.m]); if (n) g = n.m; } }
  if (g >= 0 && g !== f.c && R[g]) { f.od = { k: "mv", i: g }; f.path = pathTo(R, g); }
}
// ── 지휘관의 조언 ── 지금 무엇을 하면 좋은지
function advise(O, C) {
  const f = myF(O); if (!f || f.fix) return; const hc = O.cap[ME], hp = O.hm[ME], near = O.F.filter((g) => !g.fix && !g.hid && foes(O, ME, g.own) && seeF(O, g)), home = near.filter((g) => C[g.c].near === hp && V.len(V.sub(C[g.c].pos, C[hc].pos)) < PR[hp] + 7.5), T = targets(O, "at"), od = f.od;
  if (home.length && C[f.c].near !== hp) return tell(O, f, `${PNAME[hp]} 앞에 적 함대 ${home.length}개가 와 있어. 기지부터 지켜야 해.`, 1);
  if (f.n < f.m * 0.35) return tell(O, f, "남은 배가 얼마 없어. 우리 행성으로 물러나서 고치자.", 1);
  if (f.tg >= 0) { const e = fById(O, f.fo); if (e && f.sd === 0) return tell(O, f, pick(O, ["정면이라 잘 안 먹혀. 다음엔 옆이나 뒤로 돌아서 쳐 봐.", "이대로면 양쪽 다 지쳐. 옆 칸으로 돌아가는 게 나아."]), 1); if (e) return tell(O, f, `${FLN[f.sd]}을 잡았어. 이대로 계속 공격해.`, 1); }
  if (od && od.k === "amb" && f.hid) return tell(O, f, "적이 아직 우릴 못 봤어. 옆 칸에 들어올 때까지 기다리자.", 1);
  const s = T.find((q) => q.sd > 0 && q.r > 1 && !q.war); if (s) { const e = fById(O, s.fl); return tell(O, f, `${e ? e.nm : "적"}이 ${s.sd === 2 ? "등" : "옆구리"}을 보이고 있어. 지금 가면 닿아.`.replace("옆구리을", "옆구리를"), 1); }
  { const n = (O.sl || []).find((q) => q.o === EMP && !(q.cut > O.t)); if (n && rnd(orr(O)) < 0.5) return tell(O, f, `${PNAME[n.p]} 요새는 본거지에서 물자를 받아. 길목에 서 있으면 저쪽이 말라 갈 거야.`, 1); }
  const w = T.filter((q) => !q.war && C[q.i].p >= 0 && q.r > 1.2)[0]; if (w) return tell(O, f, `${jo(C[w.i].name, "은", "는")} 둘레가 뚫렸어. 지금 요새로 들어가면 함락할 수 있어.`, 1);
  const b = O.bt.find((q) => !q.me && q.see && q.f.some((id) => { const g = fById(O, id); return g && isNat(g.own) && !foes(O, ME, g.own); })); if (b) return tell(O, f, `${C[b.i].name}에서 ${natBy(b.f.map((id) => fById(O, id)).find((g) => g && isNat(g.own)).own).s2} 함대가 싸우고 있어. 도와주면 동맹이 될지도 몰라.`, 1);
  tell(O, f, pick(O, [`${PNAME[O.hm[EMP]]}까지 한 번에 가긴 멀어. 중간 행성을 점령하면 거기서 고칠 수 있어.`, "행성이나 아래 점령전 단추를 누르면 가까운 적 요새로 가. 둘레 타일부터 차지하고 들어가자.", "적이 지나갈 길목에 매복해 두자. 걸리면 저쪽은 배를 잃고 시작해."]), 1);
}
// ══ 칸 이벤트 ══
//  우주 칸 곳곳에 일이 숨어 있다. 내 함대가 STEPN 칸 안으로 다가가면 무슨 일인지 보이고, 그 칸에 들어서면 고를 때까지 시간이 멈춘다(O.xq)
//  O.xe = [{ i 칸, k 종류, w 관련된 나라, s 보인다 }] · O.xq 지금 고르고 있는 이벤트
export const STEPN = 3, XEV = {
  pir: { n: "우주 해적", c: 0xff8a4a, d: "해적선이 길을 막고 통행료를 내라고 한다.", o: [["fight", "맞서 싸운다", "해적선단과 맞붙는다. 이기면 전투 포인트와 전리품"], ["push", "함대로 밀어낸다", "배를 15% 잃는다. 전투 포인트 +10"], ["pay", "통행료를 낸다", "전투 포인트 −8"]] },
  rep: { n: "떠돌이 수리함", c: 0x7dffb0, d: "수리함 한 척이 일감을 찾고 있다. 한 가지만 부탁할 수 있다.", o: [["fix", "배를 고친다", "병력 +45%"], ["gun", "함포를 손본다", "5턴 동안 공격 +25%"]] },
  ast: { n: "소행성 무리", c: 0xc8b08a, d: "바위가 떼로 날아온다.", o: [["wait", "지나갈 때까지 기다린다", "한 턴 멈춘다. 잃는 배는 없다"], ["dash", "뚫고 지나간다", "절반은 멀쩡하고, 절반은 배를 18% 잃는다"], ["dig", "함포로 부순다", "배를 6% 잃는다. 전투 포인트 +8"]] },
  amb: { n: "기계제국 습격", c: 0xff5a48, d: "숨어 있던 기계제국 함대가 뒤를 잡았다.", o: [["meet", "뱃머리를 돌려 맞선다", "적 함대 하나와 싸운다. 전투 포인트 +10"], ["flee", "온 길로 물러난다", "배를 10% 잃고 싸움은 피한다"]] },
  sos: { n: "구조 신호", c: 0x8fc8ff, d: "{n} 배들이 고장 나 떠다니고 있다.", o: [["save", "끌고 나온다", "배를 12% 잃는다. {n}와 사이가 크게 좋아진다"], ["fuel", "연료를 나눠 준다", "전투 포인트 −8. 사이가 조금 좋아진다"], ["skip", "그냥 지나간다", "사이가 조금 나빠진다"]] },
  pact: { n: "동맹 제안", c: 0x9fe08a, d: "{n} 사절이 함께 싸우자고 한다.", o: [["yes", "손을 잡는다", "{n}와 동맹이 된다. 다른 나라들은 싫어한다"], ["gift", "선물만 받는다", "전투 포인트 +10"]] },
  sal: { n: "난파선", c: 0xb8c4cc, d: "부서진 큰 배가 떠 있다. 안쪽에 불이 남아 있다.", o: [["deep", "안까지 뒤진다", "열에 일곱은 전투 포인트 +18, 아니면 배를 15% 잃는다"], ["skim", "겉만 훑는다", "전투 포인트 +6"]] },
  gate: { n: "버려진 워프 문", c: 0xb79cff, d: "아직 움직이는 워프 문이다. 한 번은 쓸 수 있을 것 같다.", o: [["fwd", "적진 앞으로", "가까운 적 요새 앞까지 바로 간다"], ["home", "지구로", "기지로 바로 돌아간다"], ["skip", "두고 간다", ""]] },
  obs: { n: "버려진 관측소", c: 0x8ff0ff, d: "장비가 아직 살아 있다. 한 번 켜면 꺼진다.", o: [["scan", "적을 찾는다", "3턴 동안 모든 적 함대가 보인다"], ["lie", "거짓 신호를 보낸다", "우리를 노리던 적이 다른 곳으로 간다"]] },
};
const XEW = [["pir", 3], ["ast", 3], ["sal", 3], ["rep", 2.4], ["amb", 2.4], ["sos", 2], ["pact", 1], ["gate", 1.2], ["obs", 1.4]], XEN = 46, XED = STEPN * 2 * HEXR * 0.88;
const near3 = (C, a, b, m = 1) => V.len(V.sub(C[a].pos, C[b].pos)) < XED * m;
export const xeAt = (O, i) => (O.xe || []).find((e) => e.i === i && e.s);
export const xeText = (O, e, t) => t.replace(/\{n\}와/g, () => jo(natBy(e.w).s2, "과", "와")).replace(/\{n\}/g, () => (e.w ? natBy(e.w).s2 : ""));
function xeAdd(O, C, far) {
  const o = orr(O), n0 = mapOf(O.ms).n0, me = myF(O); for (let t = 0; t < 30; t++) {
    const i = n0 + ((rnd(o) * (C.length - n0)) | 0); if (O.xe.some((e) => e.i === i || C[i].adj.includes(e.i)) || me && (i === me.c || far && near3(C, i, me.c)) || O.F.some((f) => f.c === i) || C[i].rg === O.hm[ME]) continue;
    const W = XEW.reduce((a, q) => a + q[1], 0); let r = rnd(o) * W, k = "ast"; for (const q of XEW) if ((r -= q[1]) <= 0) { k = q[0]; break; }
    const e = { i, k }; if (k === "sos" || k === "pact") { const L = O.nats.filter((w) => relOf(O, w) < (k === "pact" ? 50 : 90) && relOf(O, w) > (k === "pact" ? -20 : -100)); if (!L.length) e.k = "sal"; else e.w = L[(rnd(o) * L.length) | 0]; }
    O.xe.push(e); return;
  }
}
function xeTick(O, dt, C) {
  if (!O.xe) { O.xe = []; for (let j = 0; j < XEN; j++) xeAdd(O, C); O.xT = 25; } const me = myF(O); if ((O.xT -= dt) <= 0) { O.xT = 25; if (O.xe.length < XEN) xeAdd(O, C, 1); }
  if (me && !me.fix && O.xc !== me.c) { O.xc = me.c; for (const e of O.xe) if (!e.s && near3(C, me.c, e.i, (cdOn(O, "dark") ? 0.4 : 1) + rx(O, "rad") / 3)) e.s = 1; }
}
function xeHit(O, f, j) { const n = (O.xe || []).findIndex((e) => e.i === j); if (n < 0) return; const e = O.xe.splice(n, 1)[0]; if ((e.k === "sos" || e.k === "pact") && O.cap[e.w] === undefined) e.k = "sal"; O.xq = e; }
// 고른 대로 일이 벌어진다. 드론으로 나간 해적 싸움은 win / lose 로 돌아온다
export function xePick(O, a) {
  const e = O.xq, f = myF(O), C = cellsOf(O), o = orr(O); if (!e) return ""; if (a === "fight") return "fight"; O.xq = null; if (!f || f.fix) return ""; let s = "", g = 1;
  const cut = (k) => { f.n = Math.max(f.m * 0.12, f.n * (1 - k)); }, pt = (n) => { O.pt += n; }, hop = (t) => { f.c = t; f.nx = -1; f.pr = 0; f.path = []; f.od = null; f.hid = 0; f.fo = f.tg = -1; O.xc = -1; EV(O, { t: "warp", c: t, own: ME }); };
  if (a === "win") { pt(8); loot(O, 1.3); s = "해적 두목을 잡았다"; } else if (a === "lose") { cut(0.3); g = -1; s = "해적에게 배를 빼앗겼다"; }
  else if (a === "push") { cut(0.15); pt(10); s = "해적을 쫓아냈다 · 전투 포인트 +10"; } else if (a === "pay") { pt(-8); s = "통행료를 냈다"; g = 0; }
  else if (a === "fix") { f.n = Math.min(f.m, f.n + f.m * 0.45); s = "배를 고쳤다 · 병력 +45%"; } else if (a === "gun") { f.bst = O.t + 100; s = "함포를 손봤다 · 5턴 동안 공격 +25%"; }
  else if (a === "wait") { f.wtT = O.t + TN; s = "바위가 지나가기를 기다린다"; g = 0; } else if (a === "dash") { if (rnd(o) < 0.5) s = "무사히 빠져나왔다"; else { cut(0.18); g = -1; s = "바위에 부딪혀 배를 잃었다"; } } else if (a === "dig") { cut(0.06); pt(8); s = "바위를 부쉈다 · 전투 포인트 +8"; }
  else if (a === "flee") { cut(0.1); f.path = []; f.od = null; const b = C[f.c].adj.find((j) => j === f.lc && open(O, f, j, C)) ?? C[f.c].adj.find((j) => C[j].p < 0 && open(O, f, j, C)); if (b !== undefined) { f.path = [b]; f.od = { k: "mv", i: b }; } s = "습격을 피해 물러났다"; g = -1; }
  else if (a === "meet") { const L = [...C[f.c].adj, ...C[f.c].adj2].filter((j) => C[j].p < 0 && !O.F.some((q) => !q.fix && (q.c === j || q.nx === j))), j = L[(rnd(o) * Math.min(4, L.length)) | 0]; f.path = []; f.od = null; if (j !== undefined) { const X = FF.FOES[(O.hm[EMP] + O.F.length) % 7], h = empF(O, j, X, EMPN[(rnd(o) * 8) | 0]); h.n = h.m = Math.round(h.m * 5) / 10; h.once = 1; f.h = V.nrm(V.sub(C[j].pos, C[f.c].pos)); h.h = f.h.map((v) => -v); h.od = { k: "at", i: f.c, f: f.id }; h.tk = 14; EV(O, { t: "warp", c: j, own: EMP }); f.od = { k: "at", i: j, f: h.id }; } pt(10); s = "기계제국 함대가 나타났다"; g = -1; }
  else if (a === "save") { cut(0.12); chRel(O, e.w, 38); s = `${natBy(e.w).s2} 배를 구했다`; } else if (a === "fuel") { pt(-8); chRel(O, e.w, 18); s = `${natBy(e.w).s2}에 연료를 나눠 줬다`; } else if (a === "skip" && e.k === "sos") { chRel(O, e.w, -8); s = "구조 신호를 지나쳤다"; g = -1; }
  else if (a === "yes") { chRel(O, e.w, 100 - relOf(O, e.w) > 0 ? Math.max(0, 62 - relOf(O, e.w)) : 0); for (const w of O.nats) if (w !== e.w) chRel(O, w, -12); s = `${jo(natBy(e.w).s2, "과", "와")} 손을 잡았다`; } else if (a === "gift") { pt(10); s = "선물을 받았다 · 전투 포인트 +10"; }
  else if (a === "deep") { if (rnd(o) < 0.7) { pt(18); s = "쓸 만한 부품을 찾았다 · 전투 포인트 +18"; } else { cut(0.15); g = -1; s = "안에 남은 탄약이 터졌다"; } } else if (a === "skim") { pt(6); s = "부품을 챙겼다 · 전투 포인트 +6"; }
  else if (a === "fwd") { const Q = fortsOf(O).find((q) => !q.lock), E = Q && Q.i, P = E !== undefined && planetsOf(O)[C[E].p], t = P && P.ring.flatMap((c) => C[c].adj).filter((c) => C[c].p < 0 && !(C[c].rg >= 0) && open(O, f, c, C) && !O.F.some((q) => !q.fix && q.c === c))[0]; if (t !== undefined && t !== false) { hop(t); s = `${PNAME[C[E].p]} 앞으로 건너왔다`; } else { s = "워프 문이 열리지 않는다"; g = 0; } }
  else if (a === "home") { const t = planetsOf(O)[O.hm[ME]].ring.find((c) => !O.F.some((q) => !q.fix && q.c === c)); if (t !== undefined) hop(t); s = "지구로 돌아왔다"; }
  else if (a === "scan") { O.rdr = O.t + 60; s = "3턴 동안 모든 적 함대가 보인다"; }
  else if (a === "lie") { let n = 0; for (const q of O.F) if (q.own === EMP && !q.fix && q.tg < 0 && q.od && (q.od.k === "at" || q.od.k === "amb")) { q.od = null; q.path = []; q.hid = 0; q.tk = 16; n++; } O.tgt = O.nats[0] || 0; O.tgT = O.t + 90; s = n ? "적이 거짓 신호를 쫓아간다" : "신호를 보냈다. 한동안 우리를 노리지 않는다"; }
  { const G = { win: ["bp", "전투 포인트 8", "해적 두목이 갖고 있었다"], push: ["bp", "전투 포인트 10", "해적이 버리고 갔다"], fix: ["fix", "병력 +45%", "수리함이 배를 고쳤다"], gun: ["gun", "손본 함포", "5턴 동안 공격 +25%"], dig: ["bp", "전투 포인트 8", "바위 속에서 나왔다"], save: ["ally", natBy(e.w) && natBy(e.w).s2, "사이가 크게 좋아졌다"], yes: ["ally", natBy(e.w) && natBy(e.w).s2, "동맹이 됐다"], gift: ["bp", "전투 포인트 10", "사절이 두고 간 선물"], skim: ["bp", "전투 포인트 6", "난파선에서 챙겼다"], scan: ["scan", "적 함대 위치", "3턴 동안 모두 보인다"] }[a]; if (a === "deep" && g > 0) gain(O, "bp", "전투 포인트 18", "난파선 안쪽에서 찾았다"); else if (G) gain(O, G[0], G[1], G[2], G[0] === "ally" ? { w: e.w } : {}); }
  if (s) note(O, s, g, f.c); return s;
}
// ══ 보급선과 속임수 ══
//  보급선 O.sl = [{ o 주인, p 행성, i 요새, L 지나는 칸, m 길목, cut 이때까지 끊김 }]: 본거지에서 바깥 요새로 이어진다. 길목에 적 함대가 서면 끊긴다
//  끊긴 행성: 요새 병력이 줄고, 그 둘레의 함대는 공격이 약해지고 고치지 못한다
const cutP = (O, w, p) => (O.sl || []).some((q) => q.o === w && q.p === p && q.cut > O.t), dry = (O, f) => cutP(O, f.own, cellsOf(O)[f.c].near);
export const lineAt = (O, i) => (O.sl || []).find((q) => q.o === EMP && q.L.includes(i));
function lines(O, C) {
  const key = O.Z.reduce((s, z, i) => (C[i].p >= 0 ? s + z.own + "," : s), "") + O.cap[EMP] + "," + O.cap[ME]; if (O.slK === key) return; O.slK = key; const old = O.sl || []; O.sl = [];
  for (const w of [EMP, ME]) { const h = O.cap[w]; if (h === undefined) continue; const B = { [h]: -1 }, Q = [h]; while (Q.length) { const i = Q.shift(); if (i !== h && C[i].p >= 0) continue; for (const j of C[i].adj) if (B[j] === undefined) { B[j] = i; Q.push(j); } }
    O.Z.forEach((z, i) => { if (C[i].p < 0 || z.own !== w || i === h || B[i] === undefined) return; const L = []; for (let k = B[i]; k >= 0 && k !== h; k = B[k]) L.push(k); const S = L.filter((c) => !(C[c].rg >= 0)), m = (S.length ? S : L)[((S.length ? S : L).length / 2) | 0], q = old.find((x) => x.i === i && x.o === w); O.sl.push({ o: w, p: C[i].p, i, L, m, cut: q ? q.cut : 0 }); }); }
}
function tricks(O, dt, C) {
  if ((O.trT = (O.trT || 0) - dt) > 0) return; const D = 0.4; O.trT = D; lines(O, C); const me = myF(O), o = orr(O);
  for (const q of O.sl) { const on = O.F.some((f) => !f.fix && !f.fake && f.nx < 0 && foes(O, q.o, f.own) && (f.own === ME || f.own === EMP || allied(O, ME, f.own)) && q.L.includes(f.c)); if (!on) continue; if (!(q.cut > O.t)) { note(O, q.o === EMP ? `${PNAME[q.p]} 요새의 보급을 끊었다` : `우리 ${PNAME[q.p]} 요새의 보급이 끊겼다`, q.o === EMP ? 1 : -1, q.m); if (q.o === EMP) { O.pt += 5; if (me) tell(O, me, pick(O, ["보급선을 막았어. 저 요새는 이제 배를 못 고쳐.", "물자가 끊겼어. 서두르지 말고 저쪽이 약해지길 기다리자."]), 1); } else if (me) tell(O, me, "적이 우리 보급로에 들어왔어. 저 함대부터 쫓아내자.", 1); } q.cut = O.t + 22; }
  for (const f of O.F) if (f.fake && !f.fix && ((f.lt -= D) <= 0 || f.own === EMP && !f.path.length && f.nx < 0 && f.lt < 60)) f.gone = 1;
  for (const f of O.F) if (f.hid && f.own === EMP && O.t > f.ambT) { f.hid = 0; f.od = null; }
  // 숨은 함대: 가까이 가면 수상한 기척이 잡히고, 멈춰서 살피면 드러난다
  O.sus = (O.sus || []).filter((s) => { const f = fById(O, s.f); return f && f.hid && f.c === s.i; });
  if (me && !me.fix) for (const f of O.F) if (f.hid && f.own === EMP && (C[me.c].adj2.includes(f.c) || C[me.c].adj.includes(f.c) || me.path.some((c) => C[c].adj.includes(f.c)))) { if (!O.sus.some((s) => s.f === f.id)) { O.sus.push({ i: f.c, f: f.id, v: 0 }); tell(O, me, pick(O, ["저 칸이 너무 조용해. 바로 들어가지 말고 멈춰서 살펴보자.", "앞쪽에 뭔가 숨은 것 같아. 잠깐 서서 확인하자."]), 1); } const s = O.sus.find((x) => x.f === f.id); if (me.nx < 0 && !me.path.length && me.tg < 0 && (C[me.c].adj2.includes(f.c) || C[me.c].adj.includes(f.c)) && (s.v += D) > 4) { f.hid = 0; f.foo = O.t + 16; f.od = null; f.tk = 6; EV(O, { t: "amb", c: f.c }); note(O, "숨어 있던 적을 찾았다 · 지금 치면 크게 다친다", 1, f.c); O.pt += 6; } }
  if (me && !me.fix) for (const f of O.F) if (f.fake && f.own === EMP && !f.sd1 && seeF(O, f) && (f.sn = (f.sn || 0) + D) > 5) { f.sd1 = 1; tell(O, me, pick(O, [`${f.nm}, 배는 많은데 엔진 불빛이 흐려. 가짜일지도 몰라.`, `${jo(f.nm, "은", "는")} 어딘가 이상해. 눌러서 확인해 봐.`]), 1); }
  // 기계제국의 수: 매복하거나 가짜를 보낸다. 전쟁 단계가 오를수록 잦다
  if (O.t < 150 || !me || me.fix || O.t < (O.fxT || 0)) return; O.fxT = O.t + 105 - Math.min(40, O.lv * 4) + rnd(o) * 40; const E = O.F.filter((f) => f.own === EMP && !f.fix && !f.fake && f.nx < 0 && f.tg < 0 && f.n > f.m * 0.6 && !f.hid); if (!E.length) return;
  if (rnd(o) < 0.55) { let b = null; const W = new Set([...me.path.slice(2, 7), ...O.sl.filter((q) => q.o === EMP).flatMap((q) => [q.m, ...C[q.m].adj]), ...C[me.c].adj2]); for (const f of E) { const R = reach(O, f, 60); for (const i of W) if (C[i].p < 0 && R[i] && i !== me.c && !C[me.c].adj.includes(i) && !O.F.some((g) => !g.fix && g.c === i && g !== f)) { const s = R[i].t + (me.path.includes(i) ? -12 : 0) + rnd(o) * 10; if (!b || s < b.s) b = { f, i, s, R }; } } if (b) { b.f.od = { k: "amb", i: b.i }; b.f.path = pathTo(b.R, b.i); b.f.ambT = O.t + 110; if (b.f.c === b.i) b.f.hid = 1; } }
  else if (!O.F.some((f) => f.fake && f.own === EMP)) { const f = E[(rnd(o) * E.length) | 0], T = planetsOf(O)[O.hm[ME]].ring[(rnd(o) * planetsOf(O)[O.hm[ME]].ring.length) | 0], g = mkF(O, EMP, f.c, f.m, EMPN[(rnd(o) * 8) | 0], { ...f.st }, { form: f.form, sh: f.sh, fake: 1, lt: 95 }), R = reach(O, g, 400); g.od = { k: "mv", i: T }; g.path = R[T] ? pathTo(R, T) : []; if (!g.path.length) g.gone = 1; }
}
// 내 함대가 가짜를 내보낸다: 적은 진짜인 줄 알고 몰려온다. 쏘기 시작하면 곧 들통나고, 속은 함대는 한동안 등을 보인다
function decoy(O, f, i) { const g = mkF(O, ME, f.nx >= 0 ? f.nx : f.c, f.m, "가짜 함대", { ...f.st }, { auto: 9, sh: f.sh, form: f.form, fake: 1, lt: 75 }), R = reach(O, g, 400); g.n = Math.round(f.m * 5.5) / 10; g.h = f.h.slice(); g.od = { k: "mv", i }; g.path = pathTo(R, i); O.dcT = O.t + 100; tell(O, f, "가짜를 내보냈어. 적이 저쪽을 보는 동안 옆으로 돌자.", 1); return true; }
function fooled(O, f, E, dt) { E.ht = O.t; O.fi[E.c] = O.t; if ((E.ft = (E.ft || 0) + dt) < 5) return; E.gone = 1; E.fix = 1e9; f.fo = f.tg = -1; f.od = null; f.path = []; EV(O, { t: "amb", c: E.c }); if (E.own === ME) { f.foo = O.t + 18; f.tk = 3; note(O, "적이 가짜 함대에 속았다 · 지금 치면 크게 다친다", 1, f.c); O.pt += 6; } else if (f.own === ME && !f.auto) { f.foo = O.t + 10; note(O, "가짜 함대였다", -1, f.c); } }
export const decoyT = (O) => (O.F.some((g) => g.fake && g.own === ME) ? -1 : Math.max(0, Math.ceil((O.dcT || 0) - O.t)));
function judge(O) {
  if (O.over) return; if (O.cap[ME] === undefined) O.over = { win: false, why: "home" }; else if (O.cap[EMP] === undefined) O.over = { win: true, why: "core" };
  else if (O.t >= warT(O)) O.over = { win: false, why: "time" };
}

// ══ 전투 포인트 ══
//  임무를 해내거나 적함을 격침하면 모인다(배율은 직접 참전과 지휘가 한 판에 비슷하게 벌도록 맞춘 값). 그 행성에서만 쌓인다
//  UPG 내 함대의 능력치를 올린다(궤도 화면 · 전장 지도). ACT 전투 중에 바로 쓰는 지원
export const UPG = {
  atk: { n: "공격", d: "포격 +3%", c: 6, s: 1.5, max: 20 },
  def: { n: "방어", d: "장갑 · 보호막 +3%", c: 6, s: 1.5, max: 20 },
  spd: { n: "기동", d: "이동 속도 +2%", c: 5, s: 1.2, max: 20 },
  trn: { n: "훈련", d: "대형 유지 +1.5%", c: 5, s: 1.2, max: 20 },
};
// 전투 중 지원: c 포인트 · s 같은 전투에서 다시 쓸 때마다 더 드는 값 · cd 다시 쓸 때까지(초)
export const ACT = {
  call: { n: "지원 함대", d: "함대가 워프해 온다", c: 14, s: 8, cd: 30 },
  gun: { n: "집중 포화", d: "20초 동안 화력 +25%", c: 8, s: 4, cd: 40 },
  sh: { n: "보호막 충전", d: "모든 배의 보호막을 채운다", c: 8, s: 4, cd: 40 },
  join: { n: "중간 참전", d: "드론을 타고 전장에 들어간다", c: 10, s: 0, cd: 0 },
};
export const BPV = { des: 1, cru: 2, car: 3, bat: 3, flag: 6, sta: 6 }, BPM = 4, BPK = 1.25;   // BPK: 얻는 포인트 전체의 배율
// 행성마다 다른 환경: 전투 도중 되풀이해 찾아온다. n 이름 · d 한 줄 · tip 하는 법 · cn/cd 그 행성에서만 나오는 카드 · T0 첫 시각 · C 간격 · D 길이
export const WX = [
  { n: "태양 폭발", d: "때때로 모든 배의 방패가 벗겨진다", tip: "방패가 없다. 지금 쏴라", cn: "그늘막", cd: "태양 폭발에도 우리 방패는 멀쩡하다", say: "o|태양 폭발이에요! 모든 배의 보호막이 벗겨져요.", T0: 38, C: 72, D: 14 },
  { n: "산성비", d: "비가 오면 방패 없는 배부터 녹는다", tip: "방패 벗겨진 적부터 노려라", cn: "코팅제", cd: "산성비에 우리 배는 안 녹는다", say: "c|산성비야. 보호막 벗겨진 배는 뒤로 빼자.", T0: 34, C: 66, D: 18 },
  { n: "지상 포격", d: "지구 방어포가 우리를 거든다", tip: "지구에서 쏘아 올린다", cn: "포대 증설", cd: "지상 포격이 두 배가 된다", say: "o|지구 방어포가 지원 사격을 시작해요. 사선에서 비켜 주세요.", T0: 42, C: 60, D: 8 },
  { n: "모래 폭풍", d: "먼지가 끼면 함포가 잘 안 맞는다", tip: "가까이 붙어서 싸워라", cn: "먼지 안경", cd: "모래 폭풍에도 우리 포는 잘 맞는다", say: "c|모래 폭풍이야. 멀리선 안 맞으니까 가까이 붙어서 쏴.", T0: 36, C: 70, D: 20 },
  { n: "중력 파도", d: "목성이 배를 아래로 끌어당긴다", tip: "전열이 흐트러진다", cn: "무거운 닻", cd: "중력 파도에 우리 배는 안 끌려간다", say: "o|목성 중력이 세졌어요! 고도가 떨어지니 출력을 올리세요.", T0: 40, C: 68, D: 14 },
  { n: "고리 파편", d: "고리에서 바위가 쏟아져 들어온다", tip: "바위를 피해라", cn: "파편 몰이", cd: "바위가 적 쪽으로만 날아간다", say: "c|고리 파편이 쏟아진다! 부딪히지 않게 피해!", T0: 32, C: 58, D: 12 },
  { n: "초속 돌풍", d: "바람이 불면 모두 훨씬 빨라진다", tip: "바람을 타고 파고들어라", cn: "순풍 돛", cd: "돌풍이 불면 우리만 빨라진다", say: "o|돌풍이 불어요. 평소보다 빨라지니 거리 조심하세요.", T0: 34, C: 64, D: 16 },
];
const DEPQ = ["des:aa", "cru", "cru:shd", "bat"];
// 포인트와 강화는 행성이 바뀌어도 쌓인다. st.fl = { bp 포인트, L: { me: { atk, def, spd, trn } } } · 스타일을 바꿔도 강화는 그대로다
export const fleetOf = (st, id) => {
  const f = st.fl && typeof st.fl === "object" ? st.fl : (st.fl = {}), fs = FF.fsOf(st), at = id || st.orb && st.orb.flt || fs.last || "pole"; f.bp = Math.max(0, +f.bp || 0);
  if (!f.L) {   // 예전 저장: 행성마다 새로 모으던 강화와 훈장을 옮긴다
    const o = f.lv && typeof f.lv === "object" ? f.lv : {}, v = {}; for (const k in UPG) v[k] = f.v20 ? o[k] | 0 : Math.ceil((o[k] | 0) * 3.3); f.L = { [at]: v };
    for (const q in fs.up || {}) { const u = fs.up[q], t = f.L[q] || (f.L[q] = {}); for (const [a, b] of [["a", "atk"], ["d", "def"], ["s", "spd"], ["t", "trn"]]) t[b] = (t[b] | 0) + 2 * (u[a] | 0); }
    f.bp += 12 * (fs.pt | 0); delete fs.up; delete fs.pt; delete f.v20; delete f.up; delete f.q; delete f.n;
  }
  for (const q in FF.OLDFL) if (f.L[q]) { for (const k in UPG) for (let n = Math.min(f.L[q][k] | 0, UPG[k].max) - 1; n >= 0; n--) f.bp += Math.floor(UPG[k].c + UPG[k].s * n); delete f.L[q]; }   // 없어진 함대에 쓴 포인트는 돌려준다
  if (!f.L.me) {   // 함대마다 따로 올리던 강화: 가장 많이 올린 것을 우리 함대 것으로 삼고 나머지는 포인트로 돌려준다
    const sum = (q) => { let n = 0; for (const k in UPG) n += f.L[q][k] | 0; return n; }, ks = Object.keys(f.L).sort((a, b) => sum(b) - sum(a) || (b === at) - (a === at)); const me = ks.length ? f.L[ks[0]] : {};
    for (const q of ks.slice(1)) for (const k in UPG) for (let n = Math.min(f.L[q][k] | 0, UPG[k].max) - 1; n >= 0; n--) f.bp += Math.floor(UPG[k].c + UPG[k].s * n); f.L = { me };
  }
  f.lv = f.L.me; for (const k in UPG) f.lv[k] = clamp(f.lv[k] | 0, 0, UPG[k].max); return f;
};
export const upCost = (st, k, id) => Math.floor(UPG[k].c + UPG[k].s * fleetOf(st, id).lv[k]);
export const canUp = (st, k, id) => { const f = fleetOf(st, id); return f.lv[k] >= UPG[k].max ? "최대" : f.bp < upCost(st, k, id) ? "포인트 부족" : ""; };
const upSpec = (st, id) => { const L = fleetOf(st, id).lv; return { gun: L.atk * 0.2, hull: L.def * 0.17, sh: L.def * 0.12, eng: L.spd * 0.16, trn: L.trn * 0.3 }; };
// 능력치를 하나 올린다. B 를 주면 싸우는 중인 전투에 바로 적용한다
export function buyUp(st, k, B, id) {
  if (!UPG[k] || canUp(st, k, id)) return false; const c = upCost(st, k, id), f = fleetOf(st, id); f.bp -= c; f.lv[k]++; syncFl(st); if (!B || B.over) return true;
  const u = upSpec(st), U = B.up, o = { hull: U.hull, sh: U.sh }; U.gun = 1 + 0.15 * u.gun; U.hull = 1 + 0.18 * u.hull; U.sh = 1 + 0.25 * u.sh; U.eng = 1 + 0.15 * u.eng;
  if (k === "def") for (const s of B.S) if (!s.side && !s.dead && s.k !== "sta") { const a = U.hull / o.hull, b = U.sh / o.sh; s.hpM *= a; s.shM *= b; s.hp = Math.min(s.hpM, s.hp * a + s.hpM * 0.08); s.sh = Math.min(s.shM, s.sh * b + s.shM * 0.08); }
  if (k === "spd") for (const s of B.S) if (!s.side && s.k !== "sta") s.eg = U.eng;
  if (k === "trn") B.fm[0].q = Math.min(1, B.fm[0].q + 0.015);
  return true;
}
// 전투 중 지원
export const actCost = (B, k) => ACT[k].c + ACT[k].s * ((B.act && B.act[k]) || 0);
export function canAct(st, k, B) {
  if (!B || B.over) return "종료"; if (k === "join" && !B.cmd) return "참전 중"; const w = B.acT && B.acT[k] > B.t ? Math.ceil(B.acT[k] - B.t) : 0; if (w) return `${w}초`;
  if (k === "call" && B.S.filter((s) => !s.dead && !s.side && isCap(s)).length > 34) return "가득"; return fleetOf(st).bp < actCost(B, k) ? "포인트 부족" : "";
}
export function useAct(st, k, B) {
  if (!ACT[k] || canAct(st, k, B)) return false; const f = fleetOf(st), A = B.act || (B.act = {}), T = B.acT || (B.acT = {}); f.bp -= actCost(B, k); const n = A[k] | 0; A[k] = n + 1; T[k] = B.t + ACT[k].cd;
  if (k === "call") { B.nearW = 1; reinforce(B, 0, { tpl: [DEPQ[Math.min(3, n + 1)], "cru", "des"], name: "지원군" }); B.nearW = 0; }
  else if (k === "gun") (B.hfx = B.hfx || []).push({ sd: 0, t: B.t + 20, g: 0.25 });
  else if (k === "sh") { for (const s of B.S) if (!s.side && !s.dead && s.k !== "sta") s.sh = Math.min(s.shM, s.sh + s.shM * 0.6); }
  else if (k === "join") joinFight(B);
  if (k !== "join") B.pev.push({ t: "note", txt: ACT[k].n, sd: 0, res: 1 }); return true;
}
// 지휘하던 전투에 드론으로 들어간다: 육각 구역의 자리를 줄과 뒷거리로 옮겨 적는다
export function joinFight(B) {
  B.cmd = 0; B.hex = 0; B.focus = -1; B.fp = null; for (const f of B.F) { f.od = ""; f.tf = -1; } B.spec = { ...B.spec, cmd: 0, hex: 0 };
  for (const f of B.F) { const L = fleetLead(B, f); if (!L) continue; f.row = FF.homeRow(f.side, FF.hexAt(L.x, L.z)); f.ln = laneAt(L.z); f.lb = FF.ROWB[f.row]; f.lo = clamp(L.z - LZ[f.ln], -400, 400); f.mv = 0; f.pk = 0; f.exp = 0; f.iso = 0; f.pal = 0; if (f.ord && f.ord.src !== "me") f.ord = { k: "line", src: "ai", t: B.t }; for (const id of f.ships) B.S[id].pk = 0; }
}
// ── 드론 참전 ── 싸움 하나(bt)를 직접 치른다. 그동안 지도의 시간은 멈춘다
export const btAt = (O, i) => O.bt.find((b) => b.i === i) || O.bt.find((b) => b.cs.includes(i));
export const zoneBlock = (O, i) => { const b = btAt(O, i); return O.over ? "전쟁이 끝났습니다" : !b ? "지금은 조용하다" : !b.me ? "우리 함대가 없는 싸움이다" : ""; };
const V3of = (C, i) => C[i].pos;
const sides = (O, b) => { const L = b.f.map((id) => fById(O, id)).filter((f) => f && !f.fix && !f.fake), E = L.filter((f) => foes(O, ME, f.own)), A = L.filter((f) => allied(O, ME, f.own)), z = b.cs.filter((c) => cellsOf(O)[c].p >= 0 && O.Z[c].n > 0); return { A, E, ze: z.filter((c) => foes(O, ME, O.Z[c].own)), za: z.filter((c) => allied(O, ME, O.Z[c].own)) }; };
// 드론으로 싸운 결과를 반영한다. res: win | lose · ratio 우리 쪽에 남은 힘
// 전리품: 직접 싸워 이길 때마다 하나가 무작위로 나온다. O.loot 는 화면에 보여 줄 목록, O.lb 는 받을 설계도. k 크기
const gain = (O, ic, n, d, x = {}) => { (O.loot || (O.loot = [])).push({ ic, n, d, ...x }); if (O.loot.length > 6) O.loot.shift(); };
export function loot(O, k = 1) {
  const f = myF(O), o = orr(O), q = (a, b) => Math.max(1, Math.round((a + rnd(o) * (b - a)) * k)), L = [["bp", 32], ["big", 6], ["lab", 18], ["gun", 14], ["scan", 12]]; if (f && !f.fix && f.n < f.m * 0.9) L.push(["fix", 20]);
  let r = rnd(o) * L.reduce((s, x) => s + x[1], 0), t = "bp"; for (const x of L) if ((r -= x[1]) < 0) { t = x[0]; break; } let n = "", d = "";
  if (t === "lab") { const v = q(1, 2.4); O.lb = (O.lb | 0) + v; n = `설계도 ${v}장`; d = "연구소에서 쓴다"; } else if (t === "gun" && f) { f.bst = Math.max(f.bst || 0, O.t) + 100; n = "새 포탄"; d = "5턴 동안 공격 +25%"; } else if (t === "scan") { O.rdr = Math.max(O.rdr || 0, O.t) + 60; n = "적 암호표"; d = "3턴 동안 모든 적 함대가 보인다"; }
  else if (t === "fix") { f.n = Math.min(f.m, f.n + f.m * 0.4); n = "수리 부품"; d = "내 함대 병력 +40%"; } else { const v = t === "big" ? q(45, 70) : q(10, 26); O.pt += v; n = `전투 포인트 ${v}`; d = t === "big" ? "적의 보급 창고를 통째로 찾았다" : "함대 강화에 쓴다"; }
  gain(O, t, n, d, { b: t === "big" ? 1 : 0 }); return t;
}

// ══ 스테이지 ══
//  전쟁 하나는 스무 스테이지다. 지도를 자유롭게 다니다가 표시된 자리에 닿으면 전투판이 열리고, 이기든 지든 다음으로 넘어간다. 마지막 본거지만 이길 때까지 다시 할 수 있다
//  O.cp = { n 지금 몇째(0~19), L 고를 수 있는 곳 [{ k, i 칸, p 행성, w 나라, pt 장비 }], pt 얻은 장비, cut 끊은 보급, hard 놓친 싸움, lost 무너진 나라 [{ w, p }], see 안내를 봤다 }
//  고른 것이 다음을 바꾼다: 구한 나라는 동맹이 되고 못 고른 나라는 무너진다 · 장비는 전쟁 내내 남는다 · 보급을 끊으면 다음 요새가 약해진다
//  장마다 앞의 세 임무는 우주에서 전투판으로 치르고(갈림길), 넷째가 메인: 행성 앞에서 드론으로 직접 싸우는 함대전이다. 앞에서 고른 것이 메인에 그대로 이어진다
const CPS = [["scout"], ["raid", "cut"], ["dual"], ["fort"], ["aid", "raid"], ["cut", "scout"], ["dual"], ["fort"], ["raid", "cut"], ["aid", "scout"], ["dual"], ["fort"], ["aid", "raid"], ["cut", "scout"], ["dual"], ["fort"], ["raid", "cut"], ["aid", "scout"], ["gate"], ["core"]];
// 이야기: 스테이지마다 두 마디. b 는 바로 앞에서 졌을 때 (c 편대장 · o 관제)
const CST = [
  { t: "첫 신호", a: ["o|화성 쪽에서 적 함대가 잡혔어요. 곧장 지구로 오고 있습니다.", "c|지구 앞에서 싸우면 늦어. 먼저 나가자."] },
  { t: "항로 기록", a: ["o|부순 배에서 항로 기록이 나왔어요. 정비창이랑 보급로 위치가 다 들어 있습니다.", "c|둘 다 치기엔 배가 모자라. 네가 골라."], b: ["o|적이 지구 가까이 들어왔어요. 그래도 항로 기록은 건졌습니다.", "c|괜찮아. 여기서 하나라도 되찾자."] },
  { t: "두 개의 구조 신호", a: ["o|두 나라에서 동시에 구조 요청이 왔어요. 서로 반대쪽이에요.", "c|한 곳밖에 못 가. 남은 쪽은 나중에 꼭 되찾자."] },
  { t: "첫 요새", a: ["c|구해 준 배들이 같이 가겠대. 이제 요새를 되찾을 차례야.", "o|'녹슨 왕관'이라는 큰 배가 지키고 있어요. 옆에 방패함을 끼고 다닙니다."], b: ["c|도와줄 배가 줄었어. 그래도 여길 못 뚫으면 지구가 계속 위험해.", "o|'녹슨 왕관'이라는 큰 배가 지키고 있어요. 옆에 방패함을 끼고 다닙니다."] },
  { t: "먼저 온 연락", a: ["o|요새를 되찾았다는 소문이 퍼졌나 봐요. 같이 싸우자는 연락이 왔습니다.", "c|도와주면 큰 싸움 때 와 줄 거야. 정비창을 치면 우리 배가 세지고."], b: ["o|요새는 아직 적의 손에 있어요. 그래도 같이 싸우자는 나라가 있습니다.", "c|고마운 일이네. 근데 정비창도 비어 있어. 어디로 갈까?"] },
  { t: "엇갈린 항로", a: ["o|수송함이 요새로 물자를 나르고 있어요. 다른 함대 하나는 지구 쪽으로 가고 있고요.", "c|수송함을 잡으면 요새가 약해져. 저 함대를 놔두면 뒤가 불안하고."] },
  { t: "넓어지는 불길", a: ["o|적이 전선을 넓혔어요. 또 두 곳이 한꺼번에 공격받고 있습니다.", "c|우리를 갈라놓으려는 거야. 한 곳만 확실하게 지키자."] },
  { t: "안개 속의 포", a: ["c|저 요새만 잡으면 이쪽 하늘은 우리 거야.", "o|'검은 톱니'가 지키고 있어요. 안개를 뿌리고 그 안에서 쏩니다."] },
  { t: "우리 차례", a: ["c|이제 우리가 밀어붙일 차례야.", "o|정비창도 보급로도 경비가 얇아졌어요. 지금이 기회예요."], b: ["c|요새는 놓쳤지만 멈추면 더 밀려. 계속 가자.", "o|정비창과 보급로, 한 곳은 칠 수 있어요."] },
  { t: "친구와 집", a: ["o|동맹국 함대가 적과 엉켜 있어요. 지구로 가는 적 함대도 하나 보입니다.", "c|친구를 도울지, 집을 지킬지. 난 네 판단을 따를게."] },
  { t: "보복", a: ["o|기계제국이 되갚으려고 두 나라를 한꺼번에 쳤어요.", "c|급해. 어디로 갈지 정해 줘."] },
  { t: "여왕의 둥지", a: ["o|요새 앞에 '잿빛 여왕'이 있어요. 전투기를 끝없이 내보내는 배예요.", "c|전투기만 쫓다간 끝이 없어. 몸통을 노리자."] },
  { t: "좁혀 오는 원", a: ["c|적이 우릴 둘러싸려고 해. 그 전에 힘을 모아 두자.", "o|도움을 청한 동맹국이 있고, 새 정비창도 찾았어요."], b: ["c|지난 싸움은 잊자. 적이 우릴 둘러싸려고 해.", "o|도움을 청한 동맹국이 있고, 새 정비창도 찾았어요."] },
  { t: "마지막 수송대", a: ["o|수송함이 마지막 요새로 가고 있어요. 그 뒤로 함대가 하나 더 나왔고요.", "c|끊을까, 막을까?"] },
  { t: "꺼져 가는 신호", a: ["o|두 나라가 포위됐어요. 이번이 마지막 구조 요청일 거예요.", "c|한 곳이라도 살리자. 본거지에 같이 갈 배야."] },
  { t: "길목", a: ["c|여기만 넘으면 본거지까지 길이 열려.", "o|'무쇠 심장'이 지키고 있어요. 뒤로 돌아 들어오는 배니까 등 뒤를 조심하세요."] },
  { t: "마지막 준비", a: ["o|본거지로 가는 길이 보여요. 준비할 시간은 한 번뿐이에요.", "c|장비냐, 보급이냐. 후회 안 할 쪽으로 골라."] },
  { t: "비어 있는 집", a: ["o|동맹국이 먼저 길을 열겠다고 나섰어요. 그런데 적도 지구로 함대를 보냈어요.", "c|다 왔는데 집이 비면 안 되지. 어느 쪽으로 갈래?"] },
  { t: "강철 울타리", a: ["c|본거지 앞에 배가 울타리처럼 늘어서 있네.", "o|'기계황제'가 직접 나올 수도 있어요. 여길 뚫어야 들어갈 수 있습니다."] },
  { t: "기계제국의 심장", a: ["c|여기가 끝이야. 지금까지 구한 배들이 다 와 줬어.", "o|들어가면 되돌아 나오기 어려워요. 준비됐으면 말해 주세요."], z: ["c|여기가 끝이야. 우리뿐이지만, 여기까지 온 것도 우리잖아.", "o|들어가면 되돌아 나오기 어려워요. 준비됐으면 말해 주세요."] },
];
export function cpStory(O) { const c = O.cp, S = CST[Math.min(c.n, CST.length - 1)], w = !c.h || c.h[c.n - 1] !== 0, al = O.nats.some((n) => allied(O, ME, n)); return { t: S.t, l: S.z && !al ? S.z : !w && S.b ? S.b : S.a }; }
// 이 장의 메인에 지금까지 쌓인 것
export function cpMain(O) { const c = O.cp, ch = chOf(c.n); return { left: Math.min(CPT - 1, ch * 4 + 3) - c.n, boss: BOSS[ch].n, core: ch === 4, al: O.nats.filter((w) => allied(O, ME, w)), cut: ch === 4 ? c.cuts * 4 : Math.min(2, c.cut) * 15, pt: c.pt, hard: c.hard }; }
export const CPN = ["지구 앞바다", "넓어지는 전선", "반격", "포위망", "기계제국"], CPT = CPS.length;
export const CPK = {
  scout: { n: "요격", op: "front", d: "지구로 내려오는 적 함대를 막는다", f: "적이 더 깊이 들어와 앞으로 만날 적이 늘어난다", u: "두고 가면 앞으로 만날 적이 늘어난다" },
  raid: { n: "거점 습격", op: "base", d: "적 정비창을 부수고 새 장비를 가져온다", f: "장비를 놓친다" },
  cut: { n: "보급로 차단", op: "cut", d: "수송함을 잡으면 다음 요새의 적이 15% 줄어든다", f: "물자가 그대로 지나간다" },
  dual: { n: "구원", op: "save", d: "{n} 정거장이 공격받고 있다. 고르지 않은 나라는 무너진다", f: "{n}도 무너진다" },
  aid: { n: "동맹 지원", op: "front", d: "{n} 함대와 나란히 싸운다", f: "{n}와 사이가 나빠진다", u: "두고 가면 {n}와 조금 멀어진다" },
  fort: { n: "행성 함대전", op: "siege", d: "드론을 몰고 {p} 앞 함대전에 뛰어든다. 적 지원과 함대 보스가 온다", f: "요새는 적의 손에 남고, 본거지의 적이 늘어난다" },
  gate: { n: "방어선 돌파", op: "front", d: "본거지 앞을 막은 함대를 뚫는다. 중간에 함대 보스가 온다", f: "그 함대가 본거지로 물러나 힘을 보탠다" },
  core: { n: "본거지 결전", op: "siege", d: "드론을 몰고 기계제국 본거지로 들어간다", f: "함대를 고쳐서 다시 올 수 있다" },
};
export const BOSS = [
  { n: "녹슨 왕관", r: "wall", l: ["여기까지 온 배는 많았다. 돌아간 배는 없지.", "겨우 껍데기를 벗겼을 뿐이다."] }, { n: "검은 톱니", r: "gun", l: ["작은 배들이 시끄럽군.", "이제 제대로 상대해 주마."] },
  { n: "잿빛 여왕", r: "air", l: ["내 아이들이 너희 배를 뜯어 먹을 거야.", "아직 둥지는 비지 않았어."] }, { n: "무쇠 심장", r: "fast", l: ["느리다. 너무 느려.", "심장은 아직 뛰고 있다."] },
  { n: "기계황제", r: "gun", l: ["이 별들은 원래 우리 것이었다.", "부서진 만큼 더 크게 일어나는 게 우리다."] },
];
export const chOf = (n) => Math.min(4, (n / 4) | 0), cpOf = (O) => O.cp || null;
export const cpText = (O, q, t) => t.replace(/\{n\}와/g, () => jo(natBy(q.w).s2, "과", "와")).replace(/\{n\}/g, () => (q.w ? natBy(q.w).s2 : "")).replace(/\{p\}/g, PNAME[q.p] || "");
// 행성 p 가까이에서 내 함대가 갈 만한 자리. 너무 멀면 가는 길 위로 당긴다
function cpSpot(O, p, no, C) {
  const f = myF(O), R = reach(O, f, 900), P = planetsOf(O)[p], o = orr(O), bad = (i) => C[i].p >= 0 || C[i].rg >= 0 || no.some((q) => q === i || C[i].adj.includes(q) || C[i].adj2.includes(q)) || O.F.some((g) => !g.fix && (g.c === i || C[i].adj.includes(g.c)) && foes(O, ME, g.own)) || (O.xe || []).some((e) => e.i === i);
  const D = (i) => V.len(V.sub(C[i].pos, P.pos)) - P.r, L = Object.keys(R).map(Number).filter((i) => i !== f.c && !C[f.c].adj.includes(i) && !bad(i)); if (!L.length) return f.c; L.sort((a, b) => D(a) - D(b)); let i = L[(rnd(o) * Math.min(5, L.length)) | 0];
  if (R[i].n > 8) { const W = pathTo(R, i).slice(4, 8).filter((c) => !bad(c)); if (W.length) i = W[W.length - 1]; else i = L.filter((c) => R[c].n >= 4 && R[c].n <= 8).sort((a, b) => D(a) - D(b))[0] ?? i; } return i;
}
const aidW = (O) => O.nats.filter((w) => O.cap[w] !== undefined && !foes(O, ME, w)).sort((a, b) => relOf(O, b) - relOf(O, a));
export function cpNew(O) {
  const c = O.cp || (O.cp = { n: 0, L: [], pt: [], cut: 0, hard: 0, cuts: 0, lost: [], see: 0 }), C = cellsOf(O), P = planetsOf(O), o = orr(O), A = aidW(O); c.L = []; c.see = 0; if (c.n >= CPT) return; let K = CPS[c.n].slice(); const no = [], out = P.filter((q) => O.Z[q.c[0]].own === EMP && O.cap[EMP] !== q.c[0]), emp = O.hm[EMP];
  if (K[0] === "dual" && A.length < 2) K = ["raid", "scout"]; if (K[0] === "aid" && !A.length) K = [K[1] === "raid" ? "cut" : "raid", K[1]]; if (K[0] === "fort" && !out.length) K = ["scout"];
  const add = (k, p, x = {}) => { const i = k === "fort" || k === "core" ? P[p].c[0] : cpSpot(O, p, no, C); no.push(i); c.L.push({ k, i, p, ...x }); };
  for (const k of K) {
    if (k === "dual") { const Q = A.slice(); for (let j = 0; j < 2; j++) { const w = Q.splice((rnd(o) * Q.length) | 0, 1)[0]; add(k, O.hm[w], { w }); } } else if (k === "aid") add(k, O.hm[A[0]], { w: A[0] });
    else if (k === "fort") { const R = reach(O, myF(O), 900), t = (q) => Math.min(...q.ring.map((i) => (R[i] ? R[i].t : 999))); for (const q of out.sort((a, b) => t(a) - t(b)).slice(0, 2)) { const l = c.lost.find((x) => x.p === q.i); add(k, q.i, l ? { w: l.w } : {}); } }
    else if (k === "raid") { const L = Object.keys(TC.PART).filter((q) => !c.pt.includes(q)); add(k, out.length ? out[(rnd(o) * out.length) | 0].i : emp, { pt: L.length ? L[(rnd(o) * L.length) | 0] : "" }); } else add(k, k === "scout" && c.n < 4 ? O.hm[ME] : emp);
  }
}
// 메인(행성) 전투: 드론으로 직접 싸운다. 전투판이 아니라 실시간 함대전(modes/fleetwar.js)으로 넘어간다
export const isDr = (O) => { const q = O.ct; return !!q && (q.fo >= 0 || q.st !== undefined && !!O.cp.L[q.st] && (O.cp.L[q.st].k === "fort" || O.cp.L[q.st].k === "core")); };
export function drSpec(st) {
  const O = st.orb, q = O.ct, c = O.cp, m = myF(O), free = q.st === undefined, Q = free ? { k: "fort", i: q.fo, p: cellsOf(O)[q.fo].p } : c.L[q.st], n = c.n, ch = chOf(n), core = Q.k === "core", id = m.fl || O.flt, sd = (O.seed ^ Math.imul(Q.i + 3 + (c.try | 0) * 17, 7919) ^ Math.imul(n + 1, 104729)) | 0, F = FF.foeDeploy(Q.p, core, st.diff, sd, O.last || "");
  const a = clamp(atkP(O, m), 4, 9), cut = core ? 1 - 0.04 * c.cuts - 0.05 * Math.min(4, c.try | 0) : 1 - 0.15 * Math.min(2, c.cut), e = clamp((4.2 + 0.26 * n + 0.3 * Math.min(10, O.lv - 1)) * cut * (1 + 0.03 * Math.min(4, c.hard)), 3, 14), up = upSpec(st, id), P = new Set(c.pt), ad = (k, v) => { up[k] = (up[k] || 0) + v; };
  if (P.has("gun")) ad("gun", 1); if (P.has("arm")) ad("hull", 1); if (P.has("eng")) ad("eng", 1); if (P.has("sco")) ad("can", 1); if (P.has("com")) ad("late", 1); if (P.has("rep")) ad("fix", 1); if (P.has("shd")) ad("sh", 1);
  const al = O.nats.filter((w) => allied(O, ME, w) && w !== Q.w).slice(0, core ? 3 : 2).map((w) => natBy(w).s2), L = labOf(st); F.n = `${PNAME[Q.p]} 수비대`;
  return { p: Q.p, lv: Math.max(1, Math.min(6, 1 + ch + ((O.lv - 1) >> 1))), zi: Q.i, zr: ch / 4, seed: sd, diff: st.diff, op: "main", scen: "x_main", a, e, core: false, k: core ? "hq" : "dock", up, sh: null, shn: "", flt: FF.statOf(st, id), leg: L.le || "", cm: L.ce ? { id: L.ce, lv: L.cm[L.ce] } : null, dep: FF.depOf({ ...(st.dep || {}), form: O.form }), foe: F, nat: "", mb: free ? -1 : ch, al, last: core ? 1 : 0 };
}
export function drEnd(O, rep) { const res = rep.res; ctEnd(O, { dr: 1, op: "siege", k: rep.ratio, over: { win: res === "win", draw: res === "abort", why: res === "win" ? "siege" : res === "abort" ? "ret" : "flag" } }); }
// 스테이지의 판: 누가 나오고, 무엇을 해야 하고, 몇째 턴에 누가 더 오는가
function stSpec(O, q, m) {
  const c = O.cp, n = c.n, ch = chOf(n), Q = q.st !== undefined ? c.L[q.st] : { k: "fort", i: q.fo, p: cellsOf(O)[q.fo].p }; if (!Q) return null; const free = q.st === undefined, S = CPK[Q.k], K0 = Math.max(1, O.K) ** 0.6, big = Q.k === "fort" || Q.k === "gate" || Q.k === "core", fin = Q.k === "core", K = K0 * (0.87 + Math.min(0.24, 0.13 * (O.lv - 1)) + (O.lv > 2 ? 0.008 : 0.0105) * n) * (1 + 0.03 * Math.min(4, c.hard)) * (cdOn(O, "dbl") ? 1.12 : 1) * (fin ? 1 - 0.04 * Math.min(5, c.try | 0) : n < 4 ? 0.97 : 1);   /* 본거지는 다시 갈 때마다 조금씩 지쳐 있다 */
  const X = FF.FOES[(Q.p + n + O.lv) % 7], cut = big ? 1 - 0.15 * Math.min(2, c.cut) : 1, foe = (nm, j, x = {}) => ({ id: -60 - j, own: EMP, nm, fl: "", r: "main", st: { a: X.a, d: X.d, s: X.s, t: X.t }, n: 10 * cut, m: 10, k: K, look: "", ...x }), E = (j) => EMPN[(n * 3 + j + O.lv) % 8];
  const nat = (w, j) => { const N = natBy(w), [nm, r] = N.fl[j % N.fl.length], q = FF.ROLES[r].st; return { id: -30 - w * 3 - j, own: w, nm: `${N.s2} ${nm} 함대`, fl: "", r, st: { a: N.a + q[0], d: N.d + q[1], s: N.s + q[2], t: N.t + q[3] }, n: 9.5, m: 10, k: K0 * (0.95 + 0.008 * n), look: N.look }; };
  const al = O.nats.filter((w) => allied(O, ME, w) && w !== Q.w), B = BOSS[ch], boss = { ...foe(B.n, 9, { boss: ch > 2 ? 3 : 2, r: B.r, cm: "" }) }, a = [{ id: m.id, own: ME, nm: m.nm, fl: m.fl || "", r: m.r, st: { ...m.st }, n: m.n, m: m.m, bst: m.bst > O.t ? 1.25 : 1, k: 1, look: "" }], rein = [], hx = (ch > 2 ? 1 : 0) + (O.lv >= 12 ? 1 : 0), dep = ["flag", "cru", "des", "bat"]; let e = [foe(E(0), 0)], tn = 0, x = Math.max(0, hx);
  const more = (at, sd, r, f, tp) => rein.push({ at, sd, r, f, tp });
  if (Q.k === "scout") { if (n > 4) more(3, 1, 0, foe(E(1), 1), ["cru", "des"]); }
  else if (Q.k === "raid") { e = [foe(E(0), 0, { tp: dep.slice(0, n > 8 ? 4 : 3) })]; tn = 1 + (n > 8 ? 1 : 0); more(4, 1, 5, foe(E(1), 1), n > 8 ? ["cru", "des"] : ["des", "des"]); }
  else if (Q.k === "cut") { e = [foe(E(0), 0, { tp: ["flag", "cru", "des", ...(n > 8 ? ["bat"] : [])] })]; }
  else if (Q.k === "dual") { a.push(nat(Q.w, 0)); e = [foe(E(0), 0), ...(n > 12 ? [foe(E(1), 1, { tp: ["cru"] })] : [])]; more(3, 1, 0, foe(E(2), 2), ["cru", "des"]); }
  else if (Q.k === "aid") { a.push(nat(Q.w, 0)); e = [foe(E(0), 0, { tp: ["flag", "bat", "cru", "des"] }), foe(E(1), 1)]; more(3, 1, 5, foe(E(2), 2), n > 14 ? ["bat", "des"] : ["des"]); }
  else if (Q.k === "fort") { e = [free ? foe(E(0), 0) : { ...boss, tp: ["flag", "bat", "cru", "des"] }]; tn = free ? 2 : 1 + (ch > 2 ? 1 : 0); if (!free) more(4, 1, 0, foe(E(1), 1), ["cru", "des"]); }
  else if (Q.k === "gate") { e = [foe(E(0), 0, { tp: ["flag", "bat", "cru", "des"] })]; more(4, 1, 2, { ...boss }, ["flag", "bat", "cru"]); }
  else { e = [{ ...boss, n: 10 * Math.max(0.7, 1 - 0.04 * c.cuts - 0.06 * Math.min(4, c.try | 0)) }, foe(E(1), 1)]; tn = 2; more(4, 1, 0, foe(E(2), 2), ["cru", "des"]); x = 1; }
  if (big) al.slice(0, fin ? 3 : 1).forEach((w, j) => more(2 + j * 2, 0, j % 2 ? 5 : 0, nat(w, j), ["cru", "bat", "des"].slice(0, fin || Q.k === "gate" ? 3 : 2))); else if (al.length && n % 2) more(4, 0, 0, nat(al[n % al.length], 1), ["cru"]);
  const ter = { scout: [3, 2, 1], raid: [5, 1, 2], cut: [2, 3, 1], dual: [2, 1, 1], aid: [3, 3, 1], fort: [3, 1, 2], gate: [4, 2, 3], core: [2, 2, 2] }[Q.k];
  return { lv: O.lv, seed: (O.seed ^ Math.imul(n * 7 + (q.st | 0) + (c.try | 0) * 31 + 3, 0x9e3779b1)) | 0, by: 0, sd: 0, amb: 0, p: Q.p, c: m.c, a, e, op: S.op, x, tn, ter, rein, pt: c.pt, pk: Q.k === "cut" ? K * (1 + 0.02 * n) : K * (fin ? 1.08 : 0.95), sn: Q.w ? `${natBy(Q.w).s2} 정거장` : "", so: Q.w || 1, pn: `${PNAME[Q.p]} 수비대`, st: q.st, Q, boss: big && !free ? ch : -1, free: free ? 1 : 0 };
}
// 나라가 무너진다 · 되찾는다
function natFall(O, w) {
  const p = O.hm[w], P = planetsOf(O)[p], i = P.c[0]; O.Z.forEach((z) => { if (z.own === w) z.own = 0; }); O.Z[i].own = EMP; O.Z[i].n = GAR(O, EMP, 0); for (const c of P.ring) if (O.Z[c].own !== ME) O.Z[c].own = EMP; delete O.cap[w]; delete O.hm[w]; for (const g of O.F) if (g.own === w) g.gone = 1; O.F = O.F.filter((g) => !g.gone); O.nats = O.nats.filter((q) => q !== w); O.cp.lost.push({ w, p }); note(O, `${jo(natBy(w).s2, "이", "가")} 무너졌다`, -1, i); EV(O, { t: "cap", c: i, own: EMP });
}
function natBack(O, w, p) {
  const P = planetsOf(O)[p], i = P.c[0], N = natBy(w), at = new Set(O.F.map((f) => f.c)); O.cp.lost = O.cp.lost.filter((q) => q.w !== w); O.nats.push(w); O.cap[w] = i; O.hm[w] = p; O.Z[i].own = w; O.Z[i].n = 9; for (const c of P.ring) O.Z[c].own = w; O.rel[w] = Math.max(70, relOf(O, w));
  N.fl.slice(0, 2).forEach(([n, r, sh]) => { const c = P.ring.find((j) => !at.has(j)), T = FF.ROLES[r], q = T.st; if (c === undefined) return; at.add(c); mkF(O, w, c, sh * 0.9 * O.K, n + " 함대", { a: N.a + q[0], d: N.d + q[1], s: N.s + q[2], t: N.t + q[3] }, { r, sh, form: T.f || N.best }); }); note(O, `${jo(N.s2, "이", "가")} 돌아왔다 · 동맹`, 1, i);
}
function stEnd(O, q, T, ov, me, m) {
  const c = O.cp, Q = q.st !== undefined ? c.L[q.st] : { k: "fort", i: q.fo, p: cellsOf(O)[q.fo].p }, C = cellsOf(O), win = ov.win, free = q.st === undefined, n = c.n; if (!Q) return; const N = Q.w ? natBy(Q.w).s2 : "", bp = (v) => { v = Math.round(v); O.pt += v; gain(O, "bp", `전투 포인트 ${v}`, "함대 강화에 쓴다"); };
  if (win) m.n = clamp(m.n * me.k + m.m * 0.25, m.m * 0.45, m.m); else if (ov.draw) m.n = Math.max(m.m * 0.2, m.n * me.k * (ov.why === "ret" ? 0.9 : 1)); else { m.hf = -1; m.n = 0; fall(O, m); } O.zw += win ? 1 : 0; if (!win && ov.draw) O.zl++;
  if (free) { if (win) { const l = c.lost.find((x) => x.p === Q.p); siegeResult(O, Q.i, true, {}, 1); if (l) natBack(O, l.w, l.p); } c.L.some((x) => x.i === Q.i) && win && cpNew(O); look(O); judge(O); return; }
  if (win) {
    bp(6 + n * 0.8 + (Q.k === "scout" ? 8 : 0) + (Q.k === "fort" || Q.k === "gate" ? 10 : 0));
    if (Q.k === "raid") { if (Q.pt && !c.pt.includes(Q.pt)) { c.pt.push(Q.pt); gain(O, "p_" + Q.pt, TC.PART[Q.pt].n, TC.PART[Q.pt].d, { b: 1 }); } else loot(O, 1.6); }
    else if (Q.k === "cut") { c.cut++; c.cuts++; O.lb = (O.lb | 0) + 1; gain(O, "cut", "적 보급 차단", "다음 요새의 적이 15% 줄어든다", { b: 1 }); gain(O, "lab", "설계도 1장", "연구소에서 쓴다"); }
    else if (Q.k === "dual") { chRel(O, Q.w, Math.max(0, 65 - relOf(O, Q.w))); gain(O, "ally", `${N} 동맹`, "요새와 본거지를 칠 때 지원하러 온다", { w: Q.w, b: 1 }); }
    else if (Q.k === "aid") { chRel(O, Q.w, Math.max(0, 60 - relOf(O, Q.w))); gain(O, "ally", `${N} 동맹`, "요새와 본거지를 칠 때 지원하러 온다", { w: Q.w, b: 1 }); loot(O, 1); }
    else if (Q.k === "fort") { const l = c.lost.find((x) => x.p === Q.p); O.lb = (O.lb | 0) + 2; gain(O, "lab", "설계도 2장", "연구소에서 쓴다"); siegeResult(O, Q.i, true, {}, 1); gain(O, "fort", `${PNAME[Q.p]} 요새`, l ? `${jo(natBy(l.w).s2, "이", "가")} 돌아왔다` : "여기서도 함대를 고칠 수 있다", { p: Q.p, b: 1 }); if (l) natBack(O, l.w, l.p); }
    else if (Q.k === "gate") loot(O, 2); else if (Q.k === "scout") loot(O, 1);
  } else { if (Q.k === "aid") chRel(O, Q.w, -25); if (Q.k === "dual") natFall(O, Q.w); if (["scout", "fort", "gate"].includes(Q.k)) c.hard++; }
  if (Q.k !== "dual" && Q.k !== "fort") for (const x of c.L) if (x !== Q) { if (x.k === "scout") { c.hard++; note(O, "막지 않은 적 함대가 더 깊이 들어왔다", -1, x.i); } else if (x.k === "aid") chRel(O, x.w, -12); }
  if (Q.k === "dual") { for (const x of c.L) if (x !== Q && O.cap[x.w] !== undefined) { natFall(O, x.w); gain(O, "lost", `${natBy(x.w).s2} 함락`, "요새를 되찾으면 다시 돌아온다", { w: x.w, r: 1 }); } if (!win) gain(O, "lost", `${N} 함락`, "요새를 되찾으면 다시 돌아온다", { w: Q.w, r: 1 }); }
  if (Q.k === "core") { if (win) { delete O.cap[EMP]; O.Z[Q.i].own = ME; O.zw++; c.n = CPT; } else { c.try = (c.try | 0) + 1; c.see = 0; } look(O); judge(O); return; }
  if (Q.k === "fort") c.cut = 0; c.h = (c.h || []).concat(win ? 1 : 0); c.n++; look(O); cpNew(O); judge(O);
}
export function zoneResult(O, i, res, ratio = 0.6, op = "front") {
  const b = btAt(O, i); O.in = -1; if (!b) return; const { A, E, ze, za } = sides(O, b), win = res === "win"; ratio = clamp(ratio, 0.1, 1);
  if (win && op !== "front" && ZOP[op]) {
    const C = cellsOf(O), me = myF(O), flee = (f, k) => { f.n = Math.max(f.m * 0.12, f.n * k); f.ht = O.t; f.hid = 0; f.fo = f.tg = -1; const R = reach(O, f, 200); let t = -1, bt = 1e9; for (const c in R) if (C[c].p >= 0 && allied(O, f.own, O.Z[c].own) && R[c].t < bt) { bt = R[c].t; t = +c; } f.od = t >= 0 ? { k: "run", i: t } : null; f.path = t >= 0 ? pathTo(R, t) : []; };
    if (op === "cap") { const X = E.slice().sort((x, y) => y.n - x.n)[0], p = V3of(C, b.i); if (X) { X.hf = me ? me.id : -1; X.n = 0; fall(O, X); } for (const f of O.F.filter((f) => !f.fix && !f.fake && foes(O, ME, f.own)).sort((x, y) => V.len(V.sub(C[x.c].pos, p)) - V.len(V.sub(C[y.c].pos, p))).slice(0, 2)) flee(f, 0.55); for (const f of A) { f.n = Math.max(f.m * 0.35, f.n * 0.8); f.ht = -99; } }
    else if (op === "hold") { for (const f of A) { f.n = f.m; f.ht = -99; } for (const c of za) O.Z[c].n = Math.max(O.Z[c].n, GAR(O, O.Z[c].own, 0)); for (const f of E) flee(f, 0.5); }
    else for (const f of A) { f.n = Math.max(f.m * 0.8, f.n); f.ht = -99; if (f.own !== ME) continue; f.c = O.cap[ME] ?? f.c; f.nx = -1; f.path = []; f.od = null; f.fo = f.tg = -1; EV(O, { t: "warp", c: f.c, own: ME }); }
    O.pt += 5; loot(O, 1.3); O.bt = O.bt.filter((q) => q !== b); look(O); judge(O); return;
  }
  if (win) { const me = myF(O); for (const f of E) { f.hf = me ? me.id : -1; f.n = 0; fall(O, f); } for (const c of ze) { O.Z[c].n = O.cap[O.Z[c].own] === c ? O.Z[c].n * 0.25 : 0; O.Z[c].h = O.t; } for (const f of A) { f.n = Math.max(f.m * 0.3, f.n * (0.55 + 0.45 * ratio)); f.ht = -99; } O.pt += 4; loot(O); }
  else { for (const f of A) { f.n *= 0.35; f.ht = O.t; } for (const c of za) O.Z[c].n *= 0.5; for (const f of E) f.n *= 0.6 + 0.4 * ratio; O.pt += 4; } O.bt = O.bt.filter((q) => q !== b); judge(O);
}
// ── 요새전 ── 내 함대가 열린 요새 옆에 있으면 들어갈 수 있다. 그동안 지도의 시간은 멈춘다
export function siegeAt(O) { const f = myF(O), C = cellsOf(O); if (!f || f.fix || f.nx >= 0 || O.over) return -1; const i = C[f.c].adj.find((j) => C[j].p >= 0); return i !== undefined && O.Z[i].own && foes(O, ME, O.Z[i].own) && openF(O, ME, i) && f.n > f.m * 0.25 ? i : -1; }
export function siegeSpec(st, i) {
  const O = st.orb, C = cellsOf(O), f = myF(O), z = O.Z[i], P = planetsOf(O)[C[i].p], by = (g) => V.len(V.sub(C[g.c].pos, P.pos)) - P.r, q = (g) => ({ id: g.id, own: g.own, nm: g.nm, fl: g.fl || "", st: { ...g.st }, n: g.n, m: g.m, form: g.form, r: g.r, sh: g.sh });
  const A = O.F.filter((g) => g !== f && !g.fix && allied(O, ME, g.own) && g.n > g.m * 0.3 && by(g) < (g.own === ME ? 14 : 5)).sort((a, b) => (b.own === ME) - (a.own === ME) || by(a) - by(b)).slice(0, 2), E = O.F.filter((g) => !g.fix && foes(O, ME, g.own) && allied(O, z.own, g.own) && g.n > g.m * 0.3 && by(g) < 4.2).sort((a, b) => by(a) - by(b)).slice(0, 2);
  return { p: C[i].p, i, lv: O.lv, seed: (O.seed ^ Math.imul(Math.round(O.t * 10) + 7, 0x9e3779b1)) | 0, a: [f, ...A].map(q), e: E.map(q), g: z.n * 0.82 * oldK(O), core: O.cap[EMP] === i, eo: z.own, nat: isNat(z.own) ? natBy(z.own).s2 : "" };
}
// 결과를 전쟁에 옮긴다. rem = { 함대 번호: 남은 몫 }, hp 요새에 남은 병력의 몫
export function siegeResult(O, i, win, rem, hp = 1) {
  const C = cellsOf(O), me = myF(O); for (const id in rem) { const f = fById(O, +id); if (!f || f.fix) continue; const ours = allied(O, ME, f.own); f.n = f.m * rem[id]; f.ht = O.t; f.od = null; f.path = []; f.fo = f.tg = -1; if (!(rem[id] > 0.05)) { if (!ours && me) f.hf = me.id; fall(O, f); } else if (ours) f.n = Math.max(f.n, f.m * (win ? 0.4 : 0.25)); }
  const z = O.Z[i]; O.bt = O.bt.filter((b) => !b.cs.includes(i)); if (win) { if (O.rg) delete O.rg[C[i].p]; z.n = 0; O.pt += 6; loot(O, 1.6); for (const g of O.F) if (!g.fix && g.c === i && foes(O, ME, g.own)) { g.hf = me ? me.id : -1; fall(O, g); } take(O, me || { own: ME }, i, C); z.n = GAR(O, ME, 0) * 0.6; for (const c of planetsOf(O)[C[i].p].ring) if (!O.F.some((g) => g.c === c && !g.fix && foes(O, ME, g.own))) O.Z[c].own = ME; } else { z.n *= 0.7 + 0.28 * clamp(hp, 0, 1); z.h = O.t; O.pt += 4; } planetTurn(O); look(O); judge(O);
}
// ── 지역 점령전 ── 행성을 지역으로 나눠 하나씩 빼앗는다(maps/planets.js). 얻은 지역은 요새 주인이 바뀌기 전까지 남는다. 끝판 지역을 얻으면 행성이 넘어온다
export function regionsOf(O, i) { const p = cellsOf(O)[i].p, W = O.rg || (O.rg = {}), own = O.Z[i].own; if (!W[p] || W[p].own !== own) W[p] = { own, got: [] }; return W[p]; }
// 전장 지도에서 우리 지역이 바뀌었다. 처음 얻은 지역마다 포인트를 주고 요새 병력이 줄어든다
export function regionsSet(O, i, got) { const W = regionsOf(O, i), pd = W.pd || (W.pd = W.got.slice()); for (const r of got) if (!pd.includes(r)) { pd.push(r); O.Z[i].n *= 0.88; O.pt += 2; loot(O, 0.6); } W.got = got.slice(); }
// 전쟁 끝: 이기면 다음 전쟁은 한 단계 어렵고 판도 새로 짜인다. 지면 같은 단계를 새 판으로 다시 한다
export function finishWar(st, forced) {
  const O = st.orb; if (!O) return null; if (!O.over && forced) O.over = { win: false, why: forced }; if (!O.over) return null; const win = O.over.win, lv = O.lv; if (O.lb) labOf(st).n += O.lb; if (O.pt) fleetOf(st).bp += O.pt; O.lb = O.pt = 0;
  if (win) { st.stats.won++; st.wl = lv + 1; if (st.wl % 3 === 1) st.part = 1; } else { st.stats.lost++; st.wt = (st.wt | 0) + 1; }
  const rep = { lv, win, why: O.over.why, t: Math.round(O.t), zw: O.zw, zl: O.zl, epi: win ? STORY[O.hm[EMP]].epi : "", best: 0 }; if (win && (!st.bt || O.t < st.bt)) st.bt = Math.round(O.t); if (!cdOn(O, "hate")) st.rel = O.rel; if (win) { const L = labOf(st), s = cdStar(O.cd), nw = Object.keys(CDN).filter((k) => cdOn(O, k) && !L.cl[k]); for (const k of nw) L.cl[k] = 1; rep.s = s; rep.nw = nw; rep.lab = cdPay(s) + nw.length * 3; L.n += rep.lab; } else { rep.s = cdStar(O.cd); rep.nw = []; rep.lab = 0; } st.at = -1; st.orb = null; return rep;
}

// ══════════════════════════════════════════════════════════════════════════
//  전투 (B): 한 판. 시간은 step(B, dt) 로 흐른다
//  B.S 함선(대형함 · 정거장, id = 번호) · B.FI 전투기 · B.M 미사일 · B.F 함대 · B.me 우리 기함 · B.in 우리 기함의 조종 입력
//  B.ev 화면에 알릴 사건(B.wantEv 가 켜져 있을 때만 쌓는다)
// ══════════════════════════════════════════════════════════════════════════
// 함대 구성(함급 목록 · 첫째가 대장)
const TPL = [["flag", "cru", "des:aa", "des"], ["bat", "bat", "cru", "cru:shd"], ["cru", "cru", "des", "des", "cru:shd"], ["car", "car", "des:aa", "des"], ["cru:com", "cru:rad", "cru:rep", "cru:ew", "des", "des"]];
// 행성마다 다른 적 함대: 수성 쾌속 구축함 떼 · 금성 미사일함 · 지구 항모와 전투기 · 화성 충각함 · 목성 전함 벽 · 토성 방패 전열 · 해왕성 저격함과 정예
const FTPL = [["cru", "cru", "des", "des", "des", "des"], ["cru:mis", "cru:mis", "cru", "cru:shd"], ["car", "car", "des:aa", "cru"], ["des:ram", "des:ram", "cru", "cru", "des"], ["bat", "bat", "cru", "des"], ["cru:shd", "cru:shd", "cru", "des", "des"], ["bat:snp", "cru:mis", "cru", "des:ram", "des"]];
const FNAME = ["기함 함대", "전함 전대", "순양 전대", "항모 전단", "지원 전대"];
const WAVE = [["cru", "cru", "des", "des"], ["bat", "cru", "des"], ["car", "cru", "des:aa", "des"], ["cru", "cru:shd", "des"]];
// 함대 안의 자리 [옆, 위, 앞]: 구축함은 앞에서 가리고, 방패함은 앞줄 바로 뒤, 전함 · 순양함은 옆으로 늘어서 포를 겨누고, 방공함은 큰 배 위, 항모 · 통신 · 레이더 · 수리함은 맨 뒤
function slotOf(k, rl, n, lead) {
  const sd = n % 2 ? 1 : -1, r = (n >> 1) + 1;
  if (rl === "shd") return [sd * 300 * (n ? 1 : 0.4), -170, 420]; if (rl === "aa") return [sd * 430, 260, -120];
  if (rl === "com") return [0, 160, -650]; if (rl === "rad") return [660, 300, -650]; if (rl === "rep") return [-660, -60, -520]; if (rl === "ew") return [330, -260, -120]; if (rl === "mis") return [sd * 520, 120, -420 - 200 * (n >> 1)]; if (rl === "snp") return [sd * 420 * (n ? 1 : 0.5), 220, -300]; if (rl === "gat") return [0, 0, -300];
  if (k === "des") return [sd * (360 + (r - 1) * 460), (n % 3 - 1) * 170, 560]; if (k === "car") return [sd * 720 * r, -120, -420];
  return [sd * 640 * r, (r % 2 ? 1 : -1) * 130, k === "bat" ? -60 : 160 * (lead === "bat" ? -1 : 1)];
}
const HOME = [[-3500, 0, 0], [3200, 0, 0]];   // 진영의 본진
const FPOS = [[0, 0, 0], [320, 80, -900], [320, -60, 900], [-420, 140, -1700], [-1100, -60, 300]];   // 본진 기준 함대 자리(앞 +x 쪽 기준, 적은 부호를 뒤집는다)
const STA = [[-4700, 0, 0], [4500, 0, 0]];
const fwd = (s, o) => { const c = Math.cos(s.pit); o.x = Math.sin(s.yaw) * c; o.y = Math.sin(s.pit); o.z = Math.cos(s.yaw) * c; return o; };
const _f = { x: 0, y: 0, z: 0 }, _g = { x: 0, y: 0, z: 0 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function mkShip(B, side, tk, fl, x, y, z, yaw) {
  const k = kOf(tk), rl = rOf(tk), C = CL[k], hk = HPK * (HPC[k] || 1) * (side ? 1.2 * FOE_UP[B.tr] : 1), s = { id: B.S.length, side, k, fl, x, y, z, yaw, pit: 0, rol: 0, sp: C.v * 0.35, yr: 0, pr: 0, hp: C.hp * hk, hpM: C.hp * hk, sh: C.sh * hk, shM: C.sh * hk, shT: 99, r: C.len * 0.5, dead: 0,
    tgt: -1, fT: rnd(B) * 0.6, fc: [], ff: [], bc: 0.2 + rnd(B) * 0.4, bT: 0, bt: -1, bx: 0, by: 0, bz: 0, tcd: rnd(B) * 0.5, mcd: 3 + rnd(B) * 8, fi: 0, fh: C.hang || 0, lcd: 0, rcd: 0, warp: 0, slot: [0, 0, 0], thr: 0.7, bdmg: 1, mine: 0, lk: 1, vk: 1, tuk: 1, nosh: 0, wp: wpOf(k), rl, cov: 1, covBy: -1, hid: 0, fixT: -1 };
  if (rl) { s.wp.mod = 1; s.mh = s.hpM * 0.4; }
  B.S.push(s); return s;
}
// 대형에 맞춰 함대 안의 자리를 다시 매긴다
function formSlots(B, f) { const F = B.fm && B.fm[f.side]; for (const id of f.ships) { const s = B.S[id]; s.slot = F ? FF.shape(F.form, s.slot0, s.k, s.rl) : s.slot0.slice(); } const o = B.S[f.ships[0]].slot.slice(); for (const id of f.ships) { const q = B.S[id].slot; for (let j = 0; j < 3; j++) q[j] -= o[j]; } if (!B.hex) spreadSlots(B, f); }
// 한 전대 안에서 겹치는 자리를 벌린다: 대장은 그대로 두고 나머지를 좌우 · 앞뒤로 민다
function spreadSlots(B, f) {
  const L = f.ships.map((id) => B.S[id]); for (let n = 0; n < 40; n++) { let mv = 0; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i].slot, b = L[j].slot, R = (CL[L[i].k].len + CL[L[j].k].len) * 1.42; if (Math.abs(a[1] - b[1]) > R * 0.62) continue; let dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz); if (d >= R) continue; if (d < 1) { dx = j % 2 ? 1 : -1; dz = 0; d = 1; } const m = (R - d + 2) / d * (i ? 0.5 : 1); if (i) { a[0] -= dx * m; a[2] -= dz * m; } b[0] += dx * m; b[2] += dz * m; mv = 1; } if (!mv) break; }
}
function mkFleet(B, side, tpl0, name, x, y, z, yaw, warp = 0) {
  const tpl = side && !B.noMix && !tpl0.includes("flag") ? foeMix(B, tpl0) : tpl0;
  const f = { id: B.F.length, side, name, dep: 0, ships: [], lead: -1, ord: null, mine: 0, rein: warp ? 1 : 0, eng: 0 };
  const cnt = {}; tpl.forEach((k, i) => {
    const s = mkShip(B, side, k, f.id, x, y, z, yaw), q = s.rl || (s.k === "des" || s.k === "car" ? s.k : "ln"), n = cnt[q] || 0; if (i || s.rl) cnt[q] = n + 1;
    s.slot = i || s.rl ? slotOf(s.k, s.rl, n, kOf(tpl[0])).map((v) => v * (B.hex ? 1 : 1.18)) : [0, 0, 0]; f.ships.push(s.id); if (warp) s.warp = 2.4 + i * 0.5;
  });
  for (const id of f.ships) { const s = B.S[id]; s.slot0 = s.slot; }
  formSlots(B, f); f.row = 0;
  f.lead = f.ships[0]; B.F.push(f); place(B, f, x, y, z, yaw); return f;
}
// 함대를 대장 자리(x, y, z)와 방향 yaw 에 맞춰 대형으로 세운다
function place(B, f, x, y, z, yaw) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  for (const id of f.ships) { const s = B.S[id], [lx, ly, lz] = s.slot; s.x = x + lx * cs + lz * sn; s.y = y + ly; s.z = z - lx * sn + lz * cs; if (!B.hex) { s.x = clamp(s.x, -ARENA.x, ARENA.x); s.z = clamp(s.z, -ARENA.z, ARENA.z); } s.yaw = yaw; s.pit = 0; }
}
const scaleTpl = (B, tpl, m) => { const out = []; tpl.forEach((k, i) => { if (!i || k.includes(":")) { out.push(k); return; } let n = Math.floor(m) + (rnd(B) < m - Math.floor(m) ? 1 : 0); if (k === "car" && m < 1) n = 1; for (let j = 0; j < Math.max(n, k === "des" ? 0 : 1); j++) out.push(k); }); return out; };

// 전대를 판의 칸(열 * 3 + 줄)에 세운다. now 면 그 자리에 바로 놓고, 아니면 날아가서 선다
export function setCell(B, f, c, now) {
  const H = FF.HX[c]; f.cell = c; f.ly = (f.side ? 90 : -70) + ((f.id * 5) % 3 - 1) * 90; const sg = f.side ? -1 : 1, flag = B.S[f.lead].k === "flag";
  if (B.hex) { const L = fleetLead(B, f); f.mvD = now || !L ? 0 : Math.hypot(L.x - H.x, L.z - H.z); f.ln = laneAt(H.z); f.lb = f.lo = 0; f.hxT = B.t + 9; if (now) place(B, f, H.x, f.ly, H.z, f.side ? -PI / 2 : PI / 2); else { f.mvT = B.t; if (f.ord && f.ord.src !== "me") f.ord = { k: "line", src: "ai", t: B.t }; ev(B, { t: "ord", f: f.id }); } return; }
  // 직접 참전: 시작한 구역이 전열 · 중열 · 후열과 맡을 줄이 된다
  f.row = FF.homeRow(f.side, c); f.ln = [0, 0, 1, 1, 1, 2, 2][H.r]; f.lb = FF.ROWB[f.row]; f.lo = clamp(H.z - LZ[f.ln], -400, 400) + ((f.id * 7) % 5 - 2) * 40;
  if (now) place(B, f, -sg * ((flag ? FF.FLAGB[f.row] : GAP + f.lb) + OPEN), f.ly, LZ[f.ln] * 1.12 + f.lo, f.side ? -PI / 2 : PI / 2);
  else { f.mvT = B.t; if (f.ord && f.ord.src !== "me") f.ord = { k: "line", src: "ai", t: B.t }; ev(B, { t: "ord", f: f.id }); }
}
// 싸우는 도중에 대형을 바꾼다: 훈련이 덜 됐을수록 다시 서는 데 오래 걸린다
export function reform(B, sd, form) {
  const F = B.fm[sd], b = FF.BASEFORM(form, F.F), sig = form === "sig" && F.F ? F.F.sig : null; if (F.form === b && F.sig === sig) return false;
  F.form = b; F.sig = sig; F.re = B.t + 5 + (1 - F.q) * 22; for (const f of B.F) if (f.side === sd) formSlots(B, f); B.fxT = 0;
  B.pev.push({ t: "note", txt: `${sd ? "적" : "아군"} 대형 변경 · ${sig ? sig.n : FF.FORM[b].n}`, sd }); return true;
}
// 함대가 지금 대형을 얼마나 지키고 있는가 0~1
function cohOf(B, f) {
  const F = B.fm[f.side], L = B.S[f.lead]; if (!L || L.dead) return 0.4; const cs = Math.cos(L.yaw), sn = Math.sin(L.yaw); let e = 0, n = 0;
  for (const id of f.ships) { const s = B.S[id]; if (s.dead || s === L || s.warp > 0) continue; const x = s.slot[0] - L.slot[0], z = s.slot[2] - L.slot[2]; e += clamp(Math.hypot(L.x + x * cs + z * sn - s.x, L.z - x * sn + z * cs - s.z) / 1100, 0, 1); n++; }
  return (n ? 1 - 0.7 * e / n : 1) * (0.45 + 0.55 * F.q) * (B.t < F.re ? 0.4 : 1) * (B.t < (f.shk || 0) ? 0.35 : 1);
}
// 대형 보정을 함선에 얹는다: fa 주는 피해 · fd 받는 피해 · fv 속도
const ADVK = 0.25, ADVF = 0.23;   // 직접 참전에서 대형 상성의 무게: 포화 · 전선 밀기
export function formTick(B, dt) {
  if ((B.fxT -= dt) > 0) return; B.fxT = 0.5; { const w = (F) => (B.t < F.re ? 0.4 : 1); B.adv = FF.edgeOf(B.fm[0].form, B.fm[1].form); B.adv *= w(B.fm[B.adv > 0 ? 0 : 1]); } const E = [FF.EDGE[FF.edgeOf(B.fm[0].form, B.fm[1].form) + 1], FF.EDGE[FF.edgeOf(B.fm[1].form, B.fm[0].form) + 1]];
  const HM = heroMods(B);
  for (const f of B.F) {
    const F = B.fm[f.side]; const L0 = f.lead, L = fleetLead(B, f); if (!L) continue;
    const T = B.hex ? terrAt(B, L.x, L.z) : null; let tg = 1, td = 1; if (B.hex) { f.row = rowOf(B, f, L.x, L.z); if (B.cmd) { tacOf(B, f, L); if (B.t < (f.chg || 0)) tg *= 1.35; if (f.mv) { tg *= 0.85; td *= 1.1; } td *= f.iso ? 1.15 : 1 - 0.06 * Math.min(2, f.pal); const o = ODR[f.od]; if (o) { tg *= 1 + o.g; td *= 1 + o.d; } if (B.t < (f.brk || 0)) { tg *= 0.7; td *= 1.45; } tireOf(B, f, o); tg *= 1 - 0.34 * f.ft; td *= 1 + 0.24 * f.ft; } }
    if (L.id !== L0) { f.shk = B.t + (1 - F.q) * 30; if (F.q < 0.7) B.pev.push({ t: "note", txt: `${f.side ? "적" : "아군"} ${f.name} · 지휘함을 잃고 흩어진다`, sd: f.side }); formSlots(B, f); }
    f.coh = cohOf(B, f); const st = f.hst || F.st, M = HM[f.side], ow = B.hfx ? B.hfx.find((e) => e.f === f.id) : null;
    for (const id of f.ships) {
      const s = B.S[id]; if (s.dead) continue; const x = FF.shipFx(s.k, s.rl, f.row || 0, F.form, F.sig), m = (v) => (v > 0 ? v * f.coh * E[f.side] : v);
      s.fa = (1 + m(x.g)) * x.f * x.rg * (st ? 1 + (st.a - 5) * 0.035 : 1); s.fd = 1 / ((1 + m(x.d)) * x.f * x.rd * (st ? 1 + (st.d - 5) * 0.045 : 1) * (F.F && F.F.dodge ? 1 + F.F.dodge : 1)); s.fv = (1 + x.v * f.coh) * (st ? 1 + (st.s - 5) * 0.035 : 1);
      if (T) { s.fa *= 1 + T.g; s.fd /= 1 + T.d; s.fv *= 1 + T.v; if (T.h > 0 ? s.hp < s.hpM * 0.9 : s.hp > s.hpM * 0.25) s.hp += s.hpM * T.h * 0.5; }
      s.fa *= tg * M.g * (ow ? 1 + ow.g : 1); s.fd *= td / M.d / (ow && ow.d ? 1 + ow.d : 1); s.fv *= M.v; if (B.cmd && f.od) s.fv *= 1 + ODR[f.od].v;
    }
  }
}
// ── 육각 구역 (지휘만 할 때) ── 주인 없는 판 위에서 두 함대가 구역을 옮겨 다니며 싸운다
export const terrAt = (B, x, z) => { const k = B.terr[FF.hexAt(x, z)]; return k ? FF.TERR[B.p][k - 1] : null; };
export const terrHex = (B, c) => (B.terr[c] ? FF.TERR[B.p][B.terr[c] - 1] : null);
function rowOf(B, f, x, z) { if (!B.cmd) return FF.homeRow(f.side, FF.hexAt(x, z));   // 배치 중에는 시작한 줄로 본다
  let d = 1e9; for (const q of B.F) { if (q.side === f.side || !fleetAlive(B, q)) continue; const L = fleetLead(B, q); if (L && !(L.warp > 0)) d = Math.min(d, Math.hypot(L.x - x, L.z - z)); } return d < 2050 ? 0 : d < 2950 ? 1 : 2; }
// 전대의 처지: mv 이동 중 · chg 돌격(쐐기로 달려와 붙은 직후) · iso 고립 · pal 곁의 아군 전대 수 · exp 1 측면 / 2 후방을 내줬다
function tacOf(B, f, L) {
  const H = f.cell >= 0 ? FF.HX[f.cell] : null, was = f.mv; f.mv = H && Math.hypot(L.x - H.x, L.z - H.z) > 520 ? 1 : 0; f.pal = 0; f.exp = 0; let near = 1e9, pd = 1e9;
  for (const q of B.F) { if (q === f || q.ret || !fleetAlive(B, q)) continue; const l = fleetLead(B, q); if (!l || l.warp > 0) continue; const dx = l.x - L.x, dz = l.z - L.z, d = Math.hypot(dx, dz); if (q.side === f.side) { pd = Math.min(pd, d); if (d < 1350) f.pal++; } else { near = Math.min(near, d); if (d < 2300) f.exp = Math.max(f.exp, FF.sideOf(L.yaw, dx, dz)); } }
  f.iso = pd > 2300 && near < 2600 ? 1 : 0; if (was && (!f.mv || near < 1500) && f.mvD > 1300 && B.fm[f.side].form === "atk" && near < 2100) { f.chg = B.t + 10; f.mvD = 0; ev(B, { t: "chg", f: f.id }); }
}
// 구역까지 가는 데 걸리는 시간(초): 이끄는 배의 빠르기와 지나는 지형
export function hexEta(B, f, c) { const L = fleetLead(B, f), H = FF.HX[c]; if (!L) return 0; const d = Math.hypot(H.x - L.x, H.z - L.z), n = Math.max(1, Math.ceil(d / 400)), F = B.fm[f.side]; let t = 0; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, T = terrAt(B, L.x + (H.x - L.x) * k, L.z + (H.z - L.z) * k); t += d / n / (CL[L.k].v * 0.85 * (f.eng ? 1 : CRZ) * Math.max(0.3, (1 + FF.FORM[F.form].v * (f.coh || 0.8)) * (F.st ? 1 + (F.st.s - 5) * 0.035 : 1) * (1 + (T ? T.v : 0)))); } return t; }
const CRZ = 1.7;   // 싸우지 않고 옮길 때의 순항 배율
// 전대가 구역 c 에 섰을 때 얼마나 어울리는가 (자리 맞음 × 지형)
export function hexFit(B, f, c) { const H = FF.HX[c], T = terrHex(B, c), r = f.row; f.row = rowOf(B, f, H.x, H.z); const x = fleetFx(B, f).fit; f.row = r; return x * (T ? 1 + (T.g + T.d) * 0.5 + T.h * 30 : 1); }
const hexFree = (B, sd, c, f) => !B.F.some((q) => q !== f && q.side === sd && q.cell === c && !q.ret && fleetAlive(B, q));
const backF = (B, f) => { const L = fleetLead(B, f); return L && (L.k === "car" || f.name === FNAME[4]); };
// 다음에 설 구역: 표적까지 알맞은 거리 + 좋은 지형. step 은 한 번에 옮기는 칸 수
export function hexPick(B, f, t, step, noise) {
  const L = fleetLead(B, f), F = B.fm[f.side], c0 = f.cell >= 0 ? f.cell : FF.hexAt(L.x, L.z), fq = F.q, ps = []; for (const q of B.F) if (q !== f && q.side === f.side && !q.ret && fleetAlive(B, q)) { const l = fleetLead(B, q); if (l) ps.push(l); }
  const want = backF(B, f) ? 2500 : L.k === "flag" ? (f.side ? 2150 : 2700) : F.form === "def" ? 1750 : 1450; let b = c0, bs = -1e9;
  for (let c = 0; c < FF.HEXN; c++) {
    if (FF.hexDist(c, c0) > step * FF.HEXD + 60 || !hexFree(B, f.side, c, f)) continue; const H = FF.HX[c], T = terrHex(B, c), d = Math.hypot(H.x - t.x, H.z - t.z);
    let near = 1e9; for (const q of B.F) if (q.side !== f.side && fleetAlive(B, q)) { const l = fleetLead(B, q); if (l) near = Math.min(near, Math.hypot(l.x - H.x, l.z - H.z)); }
    let pd = 1e9; for (const l of ps) pd = Math.min(pd, Math.hypot(l.x - H.x, l.z - H.z)); const fk = d < 2600 && !backF(B, f) ? [0, 0.9, 1.5][FF.sideOf(t.yaw, H.x - t.x, H.z - t.z)] * fq : 0;   // 훈련된 함대일수록 옆과 뒤를 노리고 서로 떨어지지 않는다
    const s = fk - (pd > 2200 ? 0.9 * fq : 0) - Math.abs(d - want) / 420 + (T ? (T.g + T.d) * 3.2 + T.h * 120 : 0) - (near < 800 ? 1.2 : 0) + (F.form === "str" && !backF(B, f) ? Math.abs(H.z - t.z) / 2400 : 0) + (c === c0 ? 0.35 : 0) + rnd(B) * noise; if (s > bs) { bs = s; b = c; }
  }
  return b;
}
function hexTick(B, dt) {
  if ((B.hxT = (B.hxT || 0) - dt) > 0) return; B.hxT = 1;
  for (const f of B.F) {   // 증원처럼 자리가 없는 전대는 가까운 빈 구역을 맡는다. 아직 워프 중이면 그 자리로 바로 나온다
    if (f.ret || !fleetAlive(B, f)) continue; const L = fleetLead(B, f); if (f.cell === undefined) { let b = 0, bd = 1e12; for (let c = 0; c < FF.HEXN; c++) { const d = (FF.HX[c].x - L.x) ** 2 + (FF.HX[c].z - L.z) ** 2; if (d < bd && hexFree(B, f.side, c, f)) { bd = d; b = c; } } setCell(B, f, b, L.warp > 0.3); }
    if (!f.side && !B.cmd || B.t < 5 || B.t < (f.hxT || 0) || B.t < (f.man || 0) && !f.od || f.ord && f.ord.k !== "line") continue; if (f.od) { odStep(B, f, L); continue; }
    const F = B.fm[f.side], q = F.q, me = B.F.filter((o) => o.side !== f.side && !o.ret && fleetAlive(B, o)); if (!me.length) continue;   // 우리 전대도 따로 명령받지 않으면 스스로 나아가 싸운다
    if (L.k === "flag" && B.t < (!f.side ? 70 : F.form === "atk" ? 60 : 130)) continue;   // 적 기함은 처음에 뒤에서 지켜본다
    let t = null, bs = 1e9; for (const o of me) { const l = fleetLead(B, o), s = Math.hypot(l.x - L.x, l.z - L.z) * (F.form === "atk" ? 0.5 + 0.7 * fleetHp(B, o) : 1) * (l.me ? 1.25 : 1) * (1 + (1 - q) * rnd(B) * 0.5); if (s < bs) { bs = s; t = l; } }
    if (!f.side && B.focus >= 0 && B.S[B.focus] && !B.S[B.focus].dead) t = B.S[B.focus];
    const c = hexPick(B, f, t, 1.1, (1 - q) * 1.6 + (f.side ? 0 : 0.5)); if (c !== f.cell) setCell(B, f, c, false); f.hxT = B.t + (12 + (1 - q) * 14) / B.K.agg + rnd(B) * 5;
  }
}
// 배치 판에 보여 줄 한 전대의 보정 (완벽히 섰을 때가 아니라 훈련도까지 셈한 값): { g, d, fit }
export function fleetFx(B, f) {
  const F = B.fm[f.side], ed = FF.EDGE[FF.edgeOf(F.form, B.fm[1 - f.side].form) + 1], c = (0.45 + 0.55 * F.q) * ed; let g = 0, d = 0, fit = 0, w = 0;
  for (const id of f.ships) { const s = B.S[id], q = CL[s.k].pw; if (s.dead) continue; const x = FF.shipFx(s.k, s.rl, f.row || 0, F.form, F.sig); g += q * ((1 + (x.g > 0 ? x.g * c : x.g)) * x.f * x.rg - 1); d += q * ((1 + (x.d > 0 ? x.d * c : x.d)) * x.f * x.rd - 1); fit += q * x.f; w += q; }
  return w ? { g: g / w, d: d / w, fit: fit / w } : { g: 0, d: 0, fit: 1 };
}
export function forecast(B) { const o = [0, 0]; for (const f of B.F) { const x = fleetFx(B, f), st = B.fm[f.side].st; o[f.side] += fleetPower(B, f) * (1 + x.g) * (1 + x.d) * (st ? 1 + (st.a + st.d - 10) * 0.035 : 1); } return o; }
const buff = (B, s) => { s.hp *= B.up.hull; s.hpM *= B.up.hull; s.sh *= B.up.sh; s.shM *= B.up.sh; if (B.up.eng > 1) s.eg = B.up.eng; };
// 구역 전투를 만든다. spec = zoneSpec() 의 결과
export function makeBattle(spec) {
  const p = spec.p, K = DK[spec.diff] || DK.mid, tr = spec.lv ? Math.min(6, spec.lv) : p;   // tr 적의 세기: 전쟁 단계를 따른다
  const B = { p, tr, seed: spec.seed ^ 0x5bd1e995, t: 0, dur: (600 + p * 15) * (spec.cmd ? 1.2 : 1), diff: spec.diff, strat: "", S: [], FI: [], M: [], F: [], ev: [], pev: [], sch: [], wantEv: false, over: null, K, fk: [0, 0], wk: { tur: 0, gen: 0, eng: 0, brg: 0 }, ref: {}, br: {}, noRe: 0, rep: 0, auto: 1,
    in: { dthr: 0, yaw: 0, pit: 0, fire: 1, msl: 1 }, lock: -1, kills: 0, mkill: 0, lost: 0, mdmg: 0, aces: 0, fid: 0, rq: [[], []], pwT: [1, 1], nid: 0, sk: 0, spec, hex: spec.cmd || spec.hex ? 1 : 0, terr: null };
  B.terr = FF.terrOf(p, (spec.seed ^ Math.imul(spec.zi + 1, 0x9e3779b1)) | 0);
  const sc = SCEN[spec.scen] || XSC[spec.scen] || SCEN.ambush;
  const mA = clamp(0.5 + spec.a / 8, 0.55, 1.6), mE = clamp(0.5 + spec.e / 8, 0.55, 1.7) * K.n * FOE_K[tr];
  for (const sd of [0, 1]) { const s = mkShip(B, sd, "sta", -1, STA[sd][0], 0, STA[sd][2], sd ? -PI / 2 : PI / 2); if (sd && sc.tg !== "sta") { s.hp *= 0.55; s.hpM *= 0.55; s.sh *= 0.55; s.shM *= 0.55; } s.sp = 0; if (B.hex) s.x *= 1.14; B[sd ? "foeSta" : "mySta"] = s.id; }
  // 대형과 이름난 함대: B.fm[편] = { form 바탕 대형, sig 고유 대형, q 훈련도, st 능력치 }
  const dA = FF.depOf(spec.dep), dE = spec.foe || FF.foeDeploy(p, !!spec.core, spec.diff, B.seed, ""), FL = FF.fleetById(spec.flt && spec.flt.id);
  B.fm = [{ form: FF.BASEFORM(dA.form, FL), sig: dA.form === "sig" && FL ? FL.sig : null, q: spec.flt ? FF.drillOf(spec.flt.t) : 0.6, st: spec.flt || null, F: FL, cells: dA.cells, re: 0 }, { form: dE.form, sig: null, q: dE.q, st: dE.st, F: null, cells: dE.cells, re: 0 }]; B.fxT = 0;
  for (let sd = 0; sd < 2; sd++) for (let i = 0; i < 5; i++) {
    if (!sd && sc.less && i > sc.less) continue;   /* 불리한 싸움: 우리 전대는 몇 없다 */
    const sg = sd ? -1 : 1, H = HOME[sd], P = FPOS[i], yaw = sd ? -PI / 2 : PI / 2;
    const tpl = i === 0 ? TPL[i].slice() : scaleTpl(B, sd && i === 1 ? FTPL[p] : TPL[i], sd ? mE : mA);
    const f = mkFleet(B, sd, tpl, FNAME[i], 0, 0, 0, yaw); setCell(B, f, B.fm[sd].cells[i], true); f.mine = sd === 0 ? 1 : 0;
  }
  // 보강 카드
  { const u = spec.up || {}; B.up = { gun: 1 + 0.15 * (u.gun || 0), hang: 1 + 0.3 * (u.hang || 0), can: u.can || 0, hull: 1 + 0.18 * (u.hull || 0), sh: 1 + 0.25 * (u.sh || 0), eng: 1 + 0.15 * (u.eng || 0), fix: 0.0016 * (u.fix || 0), late: 1 + 0.3 * (u.late || 0), chain: u.chain || 0, last: u.last || 0, me: 1 + 0.25 * (u.me || 0), mh: 1 + 0.3 * (u.mh || 0), re: (u.re || 0) * 2, wx: u.wx || 0 };
    if (u.trn) B.fm[0].q = Math.min(1, B.fm[0].q + 0.05 * u.trn);
    if (u.dep) { const f = mkFleet(B, 0, DEPQ.slice(0, u.dep), "지원군", -1500, 150, -900, PI / 2); f.mine = 1; f.dep = 1; setCell(B, f, B.fm[0].cells[5], true); }
    if (spec.sh && spec.sh.length) { const f = mkFleet(B, 0, spec.sh, spec.shn, -1500, 150, -900, PI / 2); f.mine = 1; f.dep = 1; setCell(B, f, B.fm[0].cells[5], true); }   // 사서 배치한 함선
    for (const s of B.S) if (s.k !== "sta") { if (!s.side) buff(B, s); else if (u.amb) s.hp *= 1 - 0.12 * u.amb; } }
  B.me = B.S[B.F[0].lead]; B.me.me = 1; B.me.thr = 0.6; B.me.sp = CL.flag.v * 0.4; for (const k of ["hp", "hpM", "sh", "shM"]) B.me[k] *= 1.45;
  B.cmd = spec.cmd ? 1 : 0; B.focus = -1; B.foeFlag = B.S[B.F.find((f) => f.side === 1).lead].id;
  for (let i = 0; i < (sc.solo ? 0 : 3); i++) B.rq[0].push({ t: 110 + i * 105, tpl: WAVE[i % 4].slice() });
  for (let i = 0; i < 4; i++) B.rq[1].push({ t: (80 + i * 88 / K.agg) * B.up.late, tpl: scaleTpl(B, i % 2 ? WAVE[i % 4] : FTPL[p], mE), name: "증원 함대" });
  B.fc = { sd: 1, style: wpick(B, Object.keys(FSTY), Object.keys(FSTY).map((k) => FSTY[k].dw[spec.diff] ?? (FSTY[k].dw.normal + FSTY[k].dw.hard) / 2)), plan: "", next: 2, hist: [], K };
  B.ac = { sd: 0, style: "rush", plan: "", next: 2, hist: [], K: AK };
  for (const sd of [0, 1]) { B.pwT[sd] = 0; for (const s of B.S) if (s.side === sd && CAPK.includes(s.k)) B.pwT[sd] += CL[s.k].pw; for (const w of B.rq[sd]) for (const k of w.tpl) B.pwT[sd] += CL[kOf(k)].pw; }
  B.fr = [0, 1, 2].map(() => ({ v: 0, r: 0, b: 0, st: 0, v0: 0, nt: 25, a: 0, e: 0, me: 0 })); B.frT = 0; B.stT = [30, 34]; B.pw0 = [power(B, 0), power(B, 1)]; B.dr = { x: 0, z: 0, on: 0 };
  B.rl = [{}, {}]; B.rl0 = [{}, {}]; B.rk = [1, 1]; B.lag = [0, 0]; B.raid = [null, null]; B.rdT = [40, 58]; B.rlT = 0; for (const s of B.S) if (s.rl) B.rl0[s.side][s.rl] = (B.rl0[s.side][s.rl] || 0) + 1; roleTick(B, 9); bossInit(B);
  { let q = (spec.seed ^ 0x2f6e2b1) | 0; const r = () => { q = (q + 0x6d2b79f5) | 0; let t = Math.imul(q ^ (q >>> 15), q | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; { const C = FH.CREW.filter((id) => FH.heroById(id).n !== WHO), n = (r() * C.length) | 0; B.cd = [0, 1, 2].map((i) => C[(i + n) % C.length]); } if (spec.leg && LEG[spec.leg]) B.lg = { id: spec.leg, t: 14, f: -1 }; if (spec.cm) B.cm = { ...spec.cm, t: 30 }; B.hq = spec.hero ? spec.hero.map((h) => ({ ...h })) : FH.planHeroes(r, spec.cm ? [...B.cd, spec.cm.id] : B.cd); }
  initScen(B, sc); if (B.hex) for (let i = 0; i < 90; i++) apart(B, 0.1); else dressInit(B); formTick(B, 9);
  return B;
}
const ev = (B, e) => { if (B.wantEv && B.ev.length < 400) B.ev.push(e); };

// ── 간격 ──
//  화면의 함선은 길이의 5배로 그린다: 선체끼리 겹치지 않게 가까운 배를 서로 밀어 낸다 (위아래로 먼저 비킨다)
const FATK = { car: 0.8, sta: 1.0, flag: 0.62, bat: 0.72, cru: 0.5, des: 0.42 };
export function apart(B, dt) {
  const L = []; for (const s of B.S) if (!s.dead && s.warp <= 0) { fwd(s, _f); L.push([s, _f.x, _f.y, _f.z, CL[s.k].len * 1.45, CL[s.k].len * FATK[s.k], CL[s.k].len * 2.2]); }
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const p = L[i], q = L[j], a = p[0], b = q[0], X = b.x - a.x, Y = b.y - a.y, Z = b.z - a.z, R = p[6] + q[6]; if (X * X + Y * Y + Z * Z > R * R) continue;
    let bd = 1e12, bx = 0, by = 0, bz = 0; for (let u = -1; u <= 1; u += 0.5) for (let v = -1; v <= 1; v += 0.5) { const x = X + q[1] * q[4] * v - p[1] * p[4] * u, y = Y + q[2] * q[4] * v - p[2] * p[4] * u, z = Z + q[3] * q[4] * v - p[3] * p[4] * u, d = x * x + y * y + z * z; if (d < bd) { bd = d; bx = x; by = y; bz = z; } }
    const d = Math.sqrt(bd), need = p[5] + q[5] + 40; if (d >= need) continue;
    const sy = by || (a.id < b.id ? 1 : -1); by = sy + Math.sign(sy) * need * 0.7; const l = Math.hypot(bx, by, bz) || 1, wa = a.k === "sta" ? 0 : 1 / CL[a.k].len, wb = b.k === "sta" ? 0 : 1 / CL[b.k].len, W = wa + wb; if (!W) continue;
    const m = Math.min(need - d, 260 * dt * (0.25 + (need - d) / need)) / l; a.x -= bx * m * wa / W; a.y -= by * m * wa / W; a.z -= bz * m * wa / W; b.x += bx * m * wb / W; b.y += by * m * wb / W; b.z += bz * m * wb / W;
  }
}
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
const EASE = [1, 1.17, 1, 1, 1.29, 1.2, 1.115];   // 금성 · 목성은 조금 너그럽게
function hurt(B, e, dmg, src) {
  if (e.dead || e.warp > 0) return;
  if (e.lk !== undefined) dmg *= e.lk;
  if (src && src.leg) dmg *= 2.2; if (src && src.fa && !src.me) dmg *= src.fa; if (e.fd) dmg *= e.fd;
  if (e.mkT > B.t) dmg *= 1.6;
  if (EASE[B.p] !== 1) dmg *= e.side ? EASE[B.p] : 1 / EASE[B.p];
  if (!e.side && !e.me) dmg *= 1.14;   // 적 포가 조금 더 맵다
  if (!e.side) dmg *= FOE_UP[B.tr];
  if (!e.side && B.gm) dmg *= B.gm.dmg * (B.rgK || 1); else if (e.side && B.up) dmg *= B.up.gun;
  if (!(src && src.me)) dmg *= wxAim(B, e.side ? 0 : 1);
  if (!B.cmd && B.adv && e.k !== "sta") dmg *= 1 + (e.side ? 1 : -1) * B.adv * (src && src.me && e.side ? ADVK * 0.6 : ADVK);   // 직접 참전: 대형 상성이 포화의 무게를 가른다 (드론의 공격에도)
  if (B.cmd && e.side && e.k !== "sta") dmg *= e.id === B.focus ? CMDK * 2 : CMDK;   // 지휘만 할 때: 직접 지휘를 받는 함대가 더 잘 싸우고, 집중 표적에 포화가 모인다
  if (B.cmd && src && src.yaw !== undefined && src.x !== undefined && e.k !== "sta") { const i = FF.sideOf(e.yaw, src.x - e.x, src.z - e.z); dmg *= FF.FACE[B.fm[e.side].form][i] * (i && B.fm[1 - e.side].form === "str" ? 1.15 : 1); }   // 정면 · 측면 · 후방
  if (e.cov < 1) dmg *= e.cov;   // 방패함이 감싸 주는 배
  if (e.me && B.fr && !B.fr.some((L) => L.st === -1)) dmg *= [0.45, 0.25, 0.2][B.F[0].row || 0];   // 우리 기함은 전선이 버티는 동안 뒤에서 보호받는다
  if (src && src.me && isCap(e)) { B.mdmg += dmg; e.myD = (e.myD || 0) + dmg; }
  e.shT = 0;
  if (e.sh > 0) { const a = Math.min(e.sh, dmg); e.sh -= a; dmg -= a; }
  if (dmg > 0) { e.hp -= dmg; if (e.rl && e.wp.mod > 0 && !(src && src.me && src !== B.me) && (e.mh -= dmg * 0.3) <= 0) modBreak(B, e, 0); }
  if (e.hp <= 0) kill(B, e, src);
}
function kill(B, e, src) {
  if (e.life > 0) { bossRise(B, e); return; }
  if (!e.side && B.up && B.up.last && !e.lv && isCap(e)) { e.lv = 1; e.hp = e.hpM * 0.18; return; }   // 끝까지 버틴다: 한 척에 한 번
  const my = !B.cmd && e.side === 1 && (src && (src.me || src.mfi) || (e.myD || 0) > e.hpM * 0.25) ? 1 : 0, bp = e.side === 1 ? (BPV[e.k] || 0) * (B.cmd ? 0.17 : 0.44) * BPK : 0; B.bp = (B.bp || 0) + bp;
  e.dead = 1; e.hp = 0; e.bT = 0; ev(B, { t: "kill", id: e.id, k: e.k, side: e.side, x: e.x, y: e.y, z: e.z, my, bp });
  if (!isCap(e) && e.k !== "sta") return;
  if (B.fr && e.k !== "sta") { const L = B.fr[laneAt(e.z)]; L.b += (e.side ? 0.09 : -0.08) * Math.sqrt(CL[e.k].pw); }
  if (e.side === 1) { B.kills++; if (src && (src.me || src.mfi)) B.mkill++; if (e.id === B.foeFlag) B.aces++;
    if (B.up && B.up.chain && !B.inCh) { B.inCh = 1; for (const s of B.S) if (s.side === 1 && !s.dead && !s.warp && s.k !== "sta" && s !== e && Math.hypot(s.x - e.x, s.y - e.y, s.z - e.z) < 900) hurt(B, s, Math.min(s.hpM, e.hpM) * 0.1 * B.up.chain, null); B.inCh = 0; }   // 연쇄 폭발은 한 번만 번진다
  } else B.lost++;
}
// 역할 장비가 부서졌다 (by 1 = 내가 부쉈다)
function modBreak(B, s, by) { if (!s.rl || s.wp.mod <= 0) return; s.wp.mod = 0; if (by) laneBoost(B, s.z, 0.35); ev(B, { t: "mod", id: s.id, by }); B.rlT = 0; }
export const roleOn = (s) => !!s.rl && !s.dead && s.warp <= 0 && s.wp.mod > 0;
// 역할 효과: 1초마다 살아 있는 장비를 세고, 방패 · 수리 · 교란이 닿는 배를 정한다
function roleTick(B, dt) {
  if ((B.rlT -= dt) > 0) return; B.rlT = 1;
  for (const sd of [0, 1]) {
    const C = {}, L = B.S.filter((s) => !s.dead && s.side === sd && s.warp <= 0 && s.k !== "sta"), R = L.filter(roleOn), was = B.rl[sd]; for (const s of R) C[s.rl] = (C[s.rl] || 0) + 1;
    for (const k in ROLE) if (ROLE[k].lost && was[k] && !C[k] && B.t > 1) B.pev.push({ t: "note", txt: `${sd ? "적" : "아군"} ${ROLE[k].name} 침묵 · ${ROLE[k].lost[sd]}`, sd: sd ? 0 : 1 });
    B.rl[sd] = C; B.rk[sd] = B.rl0[sd].rad && !C.rad ? 0.72 : B.fm[sd].F && B.fm[sd].F.rng || 1; B.lag[sd] = B.rl0[sd].com && !C.com ? 1 : 0;
    for (const s of L) { s.cov = 1; s.covBy = -1; s.hid = 0; }
    for (const p of R) {
      if (p.rl === "shd") { let n = 0; for (const s of L.map((s) => [dist(s, p), s]).sort((a, b) => a[0] - b[0])) if (s[1] !== p && s[0] < 1500 && s[1].cov === 1 && n++ < 4) { s[1].cov = 0.58; s[1].covBy = p.id; } }
      else if (p.rl === "ew") { for (const s of L) if (dist(s, p) < 1700) s.hid = 1; }
      else if (p.rl === "rep") { let t = null, b = 0.86; for (const s of L) { if (s === p || s.me && sd === 0 && s.hp > s.hpM * 0.6 || dist(s, p) > 2600) continue; const h = s.hp / s.hpM; if (h < b) { b = h; t = s; } } p.fixT = t ? t.id : -1; if (t) t.hp = Math.min(t.hpM, t.hp + t.hpM * 0.011); }
    }
  }
}
// 노리기: 때때로 한쪽 전투기가 상대의 역할 함선으로 몰려간다. 우리 배가 노려지면 알려 준다
function raidTick(B, dt) {
  for (const sd of [0, 1]) {
    const r = B.raid[sd]; if (r && (B.t > r.end || !(r.esc ? !B.S[r.id].dead : roleOn(B.S[r.id])))) B.raid[sd] = null;
    if (r && r.esc && B.raid[sd] || (B.rdT[sd] -= dt) > 0) continue; B.rdT[sd] = (sd ? 62 / B.K.agg : 74) + rnd(B) * 24; if (B.lag[sd]) B.rdT[sd] *= 1.7;
    const L = B.S.filter((s) => s.side !== sd && roleOn(s) && s.rl !== "aa"); if (!L.length) continue; const W = { com: 3, rad: 2, rep: 2, shd: 1.5, ew: 1 }, t = wpick(B, L, L.map((s) => W[s.rl]));
    B.raid[sd] = { id: t.id, end: B.t + 34 }; if (sd) B.pev.push({ t: "alert", sd: 1, txt: `적 전투기가 ${ROLE[t.rl].name}으로 몰려간다`, delay: 0, big: false });
  }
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
// 지휘 전장의 조타: 머리를 돌린 만큼만 속도를 낸다(빙 돌지 않는다). 다 오면 멈춰 서서 yaw 쪽을 본다
function helm(s, x, y, z, vw, dt, K, fast) {
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), e = Math.abs(wrap(Math.atan2(dx, dz) - s.yaw)), k = e < 0.35 ? 1 : e > 1.5 ? 0.06 : Math.cos(e) * 0.85;
  steer(s, x, y, z, Math.min(vw * k, 10 + d * 0.4), dt, K * (fast ? 1.8 : 1.3));
}
function park(s, yaw, dt, K) { steer(s, s.x + Math.sin(yaw) * 900, s.y, s.z + Math.cos(yaw) * 900, 0, dt, K); s.sp *= Math.max(0, 1 - dt * 0.9); }
const faceOf = (B, s) => { const t = s.fc[0] && B.S[s.fc[0].id]; return t && !t.dead ? Math.atan2(t.x - s.x, t.z - s.z) : s.side ? -PI / 2 : PI / 2; };
function advance(s, vw, dt, K = 1) {
  const C = CL[s.k], ac = C.v * (s.k === "fi" ? 2 : 0.3) * K;
  s.yaw = wrap(s.yaw + s.yr * dt); s.pit = clamp(s.pit + s.pr * dt, -1.2, 1.2);
  vw *= (s.vk ?? 1) * (s.vb || 1); if (s.eg) vw *= s.eg; if (s.wv) vw *= s.wv; if (s.fv) vw *= s.fv; s.sp += clamp(vw - s.sp, -ac * dt * 1.4, ac * dt);
  fwd(s, _f); s.x += _f.x * s.sp * dt; s.y += _f.y * s.sp * dt; s.z += _f.z * s.sp * dt;
  s.rol += (clamp(-s.yr / Math.max(0.1, C.tr) * 0.55, -0.7, 0.7) - s.rol) * Math.min(1, dt * 2.2);
  // 전장 가장자리: 안쪽으로 돌린다
  const A = ARENA; if (Math.abs(s.x) > A.x || Math.abs(s.y) > A.y || Math.abs(s.z) > A.z) { const m = (s.sp + 90) * dt, q = (v, l) => v + clamp(clamp(v, -l, l) - v, -m, m); s.x = q(s.x, A.x * 1.04); s.y = q(s.y, A.y * 1.05); s.z = q(s.z, A.z * 1.04); }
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
  if (o.k === "line" && B.hex && f.cell >= 0) { const H = FF.HX[f.cell]; return { x: H.x, y: f.ly || 0, z: H.z, stand: 200, mv: 1, atk: 1 }; }
  if (o.k === "line") { const sg = f.side ? -1 : 1, back = GAP + (B.hex ? 0 : 110) + (f.lb || 0) + (f.cell === undefined && f.ships.includes(B.foeFlag) ? 420 : 0); const m = !B.hex && f.mn; return { x: laneX(B, f.ln) - sg * back + (m ? sg * m.x : 0), y: (f.ly || 0) + (m ? m.y : 0), z: LZ[f.ln] + (f.lo || 0) + (m ? m.z : 0), stand: m ? 160 : 240, mv: 1, atk: 1 }; }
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
const o_line = (f) => f.ord && f.ord.k === "line";
function fleetStep(B, f, dt) {
  const L = fleetLead(B, f); if (!L) return;
  f.eng = 0; for (const id of f.ships) { const s = B.S[id]; if (!s.dead && s.fc.length && s.fc[0].d < 1700) { f.eng = 1; break; } }
  if (L.me || f.jp) return;   // 우리 기함은 플레이어(시험에서는 자동 조종)가 몬다
  const g = goalOf(B, f, L), K = f.side === 0 ? (B.strat === "raid" ? 1.18 : 1) : 1;
  if (!g) { // 명령이 없다: 제자리에서 가까운 적을 향해 천천히
    const t = L.fc[0] ? B.S[L.fc[0].id] : null; if (t) steer(L, t.x, t.y, t.z, CL[L.k].v * 0.25, dt, K); else steer(L, L.x + Math.sin(L.yaw) * 500, L.y, L.z + Math.cos(L.yaw) * 500, CL[L.k].v * 0.2, dt, K); return;
  }
  const d = Math.hypot(g.x - L.x, g.y - L.y, g.z - L.z), V = CL[L.k].v;
  let vw = V * 0.85;
  if (B.hex && !f.eng) vw *= CRZ;
  if (!B.hex && B.drs) { L.sp = 0; return; }   // 줄을 다 맞출 때까지 기다린다
  if (!B.hex && !f.mn && o_line(f) && d < 900) { const t = L.fc[0] && B.S[L.fc[0].id], y0 = FACE0(f.side); glide(L, g.x, g.y, g.z, t && !t.dead && t.k !== "sta" ? y0 + clamp(wrap(Math.atan2(t.x - L.x, t.z - L.z) - y0), -0.32, 0.32) : y0, V * (f.eng ? 0.4 : 0.62), dt); return; }
  if (f.mn && d > g.stand) { helm(L, g.x, g.y, g.z, V * 1.45, dt, K * 1.15, false); return; }   // 기동 중: 크게 돌아 나간다
  if (B.cmd && B.hex && g.mv) { const h = Math.hypot(g.x - L.x, g.z - L.z), a = g.stand + (f.pk ? 220 : 0); f.pk = h < a ? 1 : 0; if (f.pk) park(L, faceOf(B, L), dt, K); else helm(L, g.x, g.y, g.z, vw, dt, K, !f.eng); return; }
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
  const f = B.F[s.fl], L = fleetLead(B, f); if (!L || L === s || f.jp && (!f.jp.o || f.jp.o[s.id]) || B.drs && s.df) return;
  const cs = Math.cos(L.yaw), sn = Math.sin(L.yaw), lx = s.slot[0] - L.slot[0], lz = s.slot[2] - L.slot[2]; let tx = L.x + lx * cs + lz * sn, tz = L.z - lx * sn + lz * cs, ty = L.y + s.slot[1] - L.slot[1];
  const q = B.fm[s.side].q, wb = (1 - q) * (B.t < (f.shk || 0) || B.t < B.fm[s.side].re ? 520 : 260) * (B.cmd ? 0.3 : B.t < (f.shk || 0) ? 0.8 : 0.32); K *= 0.65 + 0.6 * q; tx += Math.sin(B.t * 0.31 + s.id * 2.1) * wb; ty += Math.sin(B.t * 0.23 + s.id * 1.3) * wb * 0.4; tz += Math.cos(B.t * 0.27 + s.id * 3.7) * wb;   // 훈련이 덜 되면 줄이 비뚤다
  const d = Math.hypot(tx - s.x, ty - s.y, tz - s.z), V = CL[s.k].v;
  const vw = clamp(L.sp + d * 0.35, 0, Math.max(V * (B.hex && !f.eng ? 1.9 : f.mn || f.run ? 1.6 : 1.15), L.sp * 1.15));
  if (B.cmd && B.hex) { const a = L.sp < 14 ? 190 : 70; s.pk = d < a + (s.pk ? 150 : 0) && L.sp < 14 ? 1 : 0; if (s.pk) park(s, faceOf(B, s), dt, K); else if (d < 70) steer(s, s.x + Math.sin(L.yaw) * 300, s.y, s.z + Math.cos(L.yaw) * 300, L.sp, dt, K); else helm(s, tx, ty, tz, vw, dt, K, !f.eng); return; }
  if (!B.hex && d < 520 && L.sp < V * 1.2) { glide(s, tx, ty, tz, L.yaw, Math.max(V * 0.55, L.sp * 1.25), dt); return; }   // 가까우면 대장과 나란히 미끄러지며 자리를 지킨다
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
  if (B.cmd && !s.side && s.fl >= 0 && B.F[s.fl].tf >= 0) { const g = B.F[B.F[s.fl].tf], e = g && fleetLead(B, g), d = e && !e.dead && !(e.warp > 0) ? dist(e, s) : 1e9; if (d < 2300 && (!fc[0] || fc[0].id !== e.id)) fc.unshift({ id: e.id, d }); }
  if (B.cmd && !s.side && B.focus >= 0) { const e = B.S[B.focus], d = e && !e.dead && !(e.warp > 0) ? dist(e, s) : 1e9; if (d < 2300 && (!fc[0] || fc[0].id !== e.id)) fc.unshift({ id: e.id, d }); }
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
  const C = CL[s.k], bm = bmOf(s), o = s.k === "sta" ? 0 : 0;
  fwd(s, _f); const ox = s.x + _f.x * s.r * 0.9, oy = s.y + _f.y * s.r * 0.9, oz = s.z + _f.z * s.r * 0.9;
  let dx = _f.x, dy = _f.y, dz = _f.z;
  if (!s.me) { const t = s.bt >= 0 ? B.S[s.bt] : null; if (t && !t.dead) { const d = Math.hypot(t.x - ox, t.y - oy, t.z - oz) || 1; dx = (t.x - ox) / d; dy = (t.y - oy) / d; dz = (t.z - oz) / d; } }
  else if (B.lock >= 0) { const t = B.S[B.lock]; if (t && !t.dead) { const d = Math.hypot(t.x - ox, t.y - oy, t.z - oz) || 1, ux = (t.x - ox) / d, uy = (t.y - oy) / d, uz = (t.z - oz) / d, dot = ux * dx + uy * dy + uz * dz; if (dot > 0.992) { dx += (ux - dx) * 0.8; dy += (uy - dy) * 0.8; dz += (uz - dz) * 0.8; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; } } }
  const hits = rayHits(B, s, ox, oy, oz, dx, dy, dz, bm.rng * Math.max(1, B.rk[s.side]), _hits);
  const per = (bm.dmg * s.bdmg * (s.me && s.fa || 1) * (s.side === 0 && B.strat === "spear" ? 1.12 : 1)) / bm.dur;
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
  // 미사일 요격: 방공함은 훨씬 자주, 더 멀리서
  const AA = s.rl === "aa" && s.wp.mod > 0; if (B.M.length && rnd(B) < (AA ? 0.75 : 0.18)) for (const m of B.M) { if (m.dead || m.side === s.side) continue; if (Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z) < (AA ? 1300 : 600)) { if (rnd(B) < (AA ? 0.7 : 0.3)) { m.dead = 1; ev(B, { t: "mboom", x: m.x, y: m.y, z: m.z }); } ev(B, { t: "tr", a: s.id, x: m.x, y: m.y, z: m.z, side: s.side }); return; } }
  if (fi && fi.d < tu.rng && (!cp || cp.d > tu.rng * 0.6 || rnd(B) < 0.7)) {
    const e = B.FI[fi.id]; hurtFi(B, e, tu.dmg * tu.n * TU_VS_FI * (AA ? 1.6 : 0.42) * acc(fi.d, tu.rng) * bonus * (0.6 + rnd(B) * 0.8)); ev(B, { t: "tr", a: s.id, f: e.id, x: e.x, y: e.y, z: e.z, side: s.side }); return;
  }
  if (cp && cp.d < tu.rng * (B.S[cp.id].k === "sta" ? 1.3 : 1)) { const e = B.S[cp.id]; hurt(B, e, tu.dmg * tu.n * 0.5 * acc(cp.d, tu.rng) * bonus, s); ev(B, { t: "tr", a: s.id, b: e.id, x: e.x, y: e.y, z: e.z, side: s.side, n: tu.n }); }
}
function launchMsl(B, s, t) {
  const ms = CL[s.k].ms, N = s.rl === "mis" ? (s.wp.mod > 0 ? 9 : 0) : ms.n; if (!N) return; fwd(s, _f);
  for (let i = 0; i < N; i++) B.M.push({ side: s.side, x: s.x + _f.x * s.r * 0.4 + (rnd(B) - 0.5) * s.r * 0.5, y: s.y + (rnd(B) - 0.5) * 40, z: s.z + _f.z * s.r * 0.4 + (rnd(B) - 0.5) * s.r * 0.5, vx: _f.x * 160, vy: _f.y * 160 + 90, vz: _f.z * 160, tgt: t.id, t: 0, dmg: ms.dmg * (s.fa || 1) * (s.side === 0 && B.strat === "spear" ? 1.12 : 1), dead: 0, src: s.me ? 1 : 0, id: B.nid++ });
  ev(B, { t: "msl", a: s.id, b: t.id, n: ms.n });
}
function fireMissiles(B, s, dt) {
  const ms = CL[s.k].ms; if (!ms) return;
  if ((s.mcd -= dt) > 0) return;
  const t = s.fc[0] && B.S[s.fc[0].id]; if (!t || s.fc[0].d > ms.rng * (B.rk[s.side] < 1 ? 0.62 : 1) || s.fc[0].d < 350 || B.M.length > 140) { s.mcd = 1.2; return; }
  s.mcd = ms.cd * (0.85 + rnd(B) * 0.3); launchMsl(B, s, t);
}
function missileStep(B, dt) {
  for (let i = B.M.length - 1; i >= 0; i--) {
    const m = B.M[i]; if (m.dead) { B.M[i] = B.M[B.M.length - 1]; B.M.pop(); continue; }
    m.t += dt; let t = B.S[m.tgt];
    if (m.lost) t = null; else if (!t || t.dead) { // 가까운 적으로 바꾼다
      t = null; let bd = 1500; for (const e of B.S) if (!e.dead && e.side !== m.side && !e.warp) { const d = Math.hypot(e.x - m.x, e.y - m.y, e.z - m.z); if (d < bd) { bd = d; t = e; } } if (t) m.tgt = t.id; else if (m.t > 5) { m.dead = 1; continue; }
    }
    if (t) {
      const dx = t.x - m.x, dy = t.y - m.y, dz = t.z - m.z, d = Math.hypot(dx, dy, dz) || 1, sp = Math.hypot(m.vx, m.vy, m.vz) || 1, V = Math.min(620, sp + 360 * dt), k = Math.min(1, dt * 2.6);
      m.vx += ((dx / d) * V - m.vx) * k; m.vy += ((dy / d) * V - m.vy) * k; m.vz += ((dz / d) * V - m.vz) * k;
      if (t.hid && !m.jam && d < 520) { m.jam = 1; if (rnd(B) < (t.hid > 1 ? 0.85 : 0.5)) { m.vy += (rnd(B) < 0.5 ? 1 : -1) * 420; m.tgt = -1; m.t = Math.max(m.t, 5.5); m.lost = 1; } }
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
    f.tT = 0.6 + rnd(B) * 0.6; let t = null, bd = 1400;
    // 플레이어 가까이의 적 전투기 몇 대는 플레이어를 노리고 달려든다 (한꺼번에 덤비는 수는 난이도마다)
    const P = B.dr, was = f.tp; f.tp = 0;
    if (sd === 1 && P.on && P.y !== undefined && Math.hypot(P.x - f.x, P.y - f.y, P.z - f.z) < (was ? 2400 : 1500)) { let n = 0; for (const e of B.FI) if (e.tp && !e.dead) n++; if (n < (PN[B.spec && B.spec.diff] || 5)) { f.tp = 1; f.tf = f.tc = -1; } }
    const RD = B.raid[sd]; if (!f.tp && RD && f.id % 3 !== 0 && B.S[RD.id] && !B.S[RD.id].dead) { f.tf = -1; f.tc = RD.id; }
    else if (!f.tp) {
    for (const e of B.FI) { if (e.dead || e.side === sd) continue; const d = Math.hypot(e.x - f.x, e.y - f.y, e.z - f.z); if (d < bd) { bd = d; t = e; } }
    if (t) { f.tf = t.id; f.tc = -1; } else {
      f.tf = -1; let b2 = 2600; const ox = home && !home.dead ? home.x : f.x, oy = home && !home.dead ? home.y : f.y, oz = home && !home.dead ? home.z : f.z;
      for (const e of B.S) { if (e.dead || e.side === sd || e.warp > 0) continue; const d = Math.hypot(e.x - ox, e.y - oy, e.z - oz) * (e.k === "car" ? 0.7 : e.k === "des" ? 0.9 : 1); if (d < b2) { b2 = d; t = e; } }
      f.tc = t ? t.id : -1;
    }
    }
  }
  let tx, ty, tz, tv = 0;
  const T = f.tf >= 0 ? B.FI[f.tf] : null, S = f.tc >= 0 ? B.S[f.tc] : null;
  const P = f.tp && B.dr.on ? B.dr : null;
  if (P) {   // 달려들며 쏘고, 코앞에서 옆으로 빠졌다가 돌아서 다시 온다
    const d = Math.hypot(P.x - f.x, P.y - f.y, P.z - f.z), ld = d / C.v; tv = 0.62;
    if (f.mode === 1) { f.bk -= dt; tx = f.x + f.bx * 600; ty = f.y + f.by * 600; tz = f.z + f.bz * 600; tv = 0.8; if (f.bk <= 0) f.mode = 0; }
    else { tx = P.x + (P.vx || 0) * ld; ty = P.y + (P.vy || 0) * ld; tz = P.z + (P.vz || 0) * ld; if (d < 150) { f.mode = 1; f.bk = 1.3 + rnd(B) * 1.3; fwd(f, _f); const a = rnd(B) * 6.28; f.bx = _f.x * 0.8 + Math.cos(a) * 0.6; f.by = 0.25 + rnd(B) * 0.45; f.bz = _f.z * 0.8 + Math.sin(a) * 0.6; const l = Math.hypot(f.bx, f.by, f.bz); f.bx /= l; f.by /= l; f.bz /= l; } }
  } else if (T && !T.dead) { const d = Math.hypot(T.x - f.x, T.y - f.y, T.z - f.z), lead = d / C.v * 0.8; tx = T.x + (T.vx || 0) * lead; ty = T.y + (T.vy || 0) * lead; tz = T.z + (T.vz || 0) * lead; tv = 1; f.mode = 0; }
  else if (S && !S.dead) {
    const d = Math.hypot(S.x - f.x, S.y - f.y, S.z - f.z);
    if (f.mode === 1) { f.bk -= dt; tx = f.x + f.bx * 600; ty = f.y + f.by * 600; tz = f.z + f.bz * 600; if (f.bk <= 0) f.mode = 0; }
    else { tx = S.x + f.off[0] * S.r; ty = S.y + f.off[1] * S.r * 0.5; tz = S.z + f.off[2] * S.r; if (d < S.r * 0.7 + 70) { f.mode = 1; f.bk = 1.6 + rnd(B) * 1.2; const a = rnd(B) * 6.28, e = (rnd(B) - 0.5) * 0.8; fwd(f, _f); f.bx = _f.x * 0.7 + Math.cos(a) * 0.5; f.by = _f.y * 0.5 + Math.sin(e); f.bz = _f.z * 0.7 + Math.sin(a) * 0.5; const l = Math.hypot(f.bx, f.by, f.bz); f.bx /= l; f.by /= l; f.bz /= l; } }
    tv = 1;
  } else if (home && !home.dead) { const a = B.t * 0.18 + f.ph; tx = home.x + Math.cos(a) * (home.r * 2.2); ty = home.y + Math.sin(a * 1.3) * 160; tz = home.z + Math.sin(a) * (home.r * 2.2); tv = 0.6; }
  else { f.hp -= dt * 2; if (f.hp <= 0) hurtFi(B, f, 99); tx = f.x + Math.sin(f.yaw) * 500; ty = f.y; tz = f.z + Math.cos(f.yaw) * 500; tv = 0.4; }
  if (f.mode !== 1 && tv > 0.6) { const w = B.t * 2.1 + f.ph, q = P ? 45 : 110; tx += Math.cos(w) * q; ty += Math.sin(w * 1.3) * q * 0.7; tz += Math.sin(w) * q; }   // 곧게 날지 않고 흔들며 난다
  const px = f.x, py = f.y, pz = f.z;
  steer(f, tx, ty, tz, C.v * (tv >= 1 ? 0.95 : tv) * (f.mode === 1 ? 1 : 1) * (sd === 0 && B.strat === "raid" ? 1.1 : 1), dt);
  f.vx = (f.x - px) / dt; f.vy = (f.y - py) / dt; f.vz = (f.z - pz) / dt;
  // 사격
  if ((f.cd -= dt) <= 0) {
    f.cd = FI_CD * (0.8 + rnd(B) * 0.5);
    fwd(f, _f); const bonus = sd === 0 && B.strat === "spear" ? 1.12 : 1;
    if (P) { const dx = P.x - f.x, dy = P.y - f.y, dz = P.z - f.z, d = Math.hypot(dx, dy, dz); f.cd = 0.24 + rnd(B) * 0.12; if (f.mode === 0 && d > 120 && d < 1100 && (dx * _f.x + dy * _f.y + dz * _f.z) / d > 0.95 && B.wantEv) (B.pf || (B.pf = [])).push(f.id); }
    else if (T && !T.dead) { const dx = T.x - f.x, dy = T.y - f.y, dz = T.z - f.z, d = Math.hypot(dx, dy, dz); if (d < FI_RNG && (dx * _f.x + dy * _f.y + dz * _f.z) / d > 0.93) { if (rnd(B) < 0.34) hurtFi(B, T, FI_DMG * 2.2 * bonus); if ((B.sk++ & 3) === 0) ev(B, { t: "fg", a: f.id, f: T.id, x: T.x, y: T.y, z: T.z, side: sd }); } }
    else if (S && !S.dead && f.mode === 0) { const dx = S.x - f.x, dy = S.y - f.y, dz = S.z - f.z, d = Math.hypot(dx, dy, dz); if (d < FI_RNG + S.r * 0.4 && (dx * _f.x + dy * _f.y + dz * _f.z) / d > 0.9) { hurt(B, S, FI_DMG * FI_VS_CAP * bonus * 1.6, null); if ((B.sk++ & 3) === 0) ev(B, { t: "fg", a: f.id, b: S.id, x: S.x, y: S.y, z: S.z, side: sd }); } }
  }
}
const PN = { easy: 3, normal: 4, mid: 5, hard: 7 };   // 한꺼번에 플레이어에게 덤비는 전투기 수
export function fiKill(B, id) { const f = B.FI[id]; if (f && !f.dead) { hurtFi(B, f, 999); if (f.side === 1) laneBoost(B, f.z, 0.1); } }   // 플레이어가 쏘아 떨어뜨린 바로 그 전투기
const FI_MAX = [80, 190], FI_RE = 1.6;   // 한편이 한꺼번에 띄우는 전투기 수(우리 · 적) · 적 격납고가 채워지는 빠르기
function launch(B, c, n) {
  let on = 0; for (const f of B.FI) if (!f.dead && f.side === c.side) on++;
  for (let i = 0; i < n && on < FI_MAX[c.side] * (c.side || !B.up ? 1 : B.up.hang) && c.fh > 0; i++, on++) {
    let slot = B.FI.length; if (slot > 160) { const q = B.fiN || 0; for (let j = 0; j < B.FI.length; j++) { const k = (q + j) % B.FI.length, o = B.FI[k]; if (o.dead && B.t - o.dT > 4) { slot = k; B.fiN = k + 1; break; } } }   // 떨어진 지 오래된 자리를 다시 쓴다
    fwd(c, _f); const a = rnd(B) * 6.28, f = { id: slot, side: c.side, k: "fi", home: c.id, x: c.x + _f.x * c.r * 0.5 + Math.cos(a) * c.r * 0.3, y: c.y + (rnd(B) - 0.5) * 40, z: c.z + _f.z * c.r * 0.5 + Math.sin(a) * c.r * 0.3, yaw: c.yaw, pit: 0, rol: 0, sp: 250, yr: 0, pr: 0, hp: CL.fi.hp, dead: 0, tT: rnd(B) * 0.5, tf: -1, tc: -1, cd: rnd(B) * 0.2, mode: 0, bk: 0, off: [rnd(B) - 0.5, rnd(B) - 0.5, rnd(B) - 0.5], ph: rnd(B) * 6.28, vx: 0, vy: 0, vz: 0, bx: 0, by: 0, bz: 0 };
    B.FI[slot] = f; c.fi++; c.fh--; ev(B, { t: "launch", id: f.id, side: c.side, c: c.id });
  }
}
// ── 증원 ──
// 적 지휘관: 잘 훈련된 함대는 싸우는 도중에도 우리 대형을 보고 바꿔 선다
function foeForm(B, dt) {
  if ((B.ffT = (B.ffT ?? 75) - dt) > 0) return; const F = B.fm[1]; B.ffT = 70 + (1 - F.q) * 90; if (rnd(B) > F.q * F.q * 0.9) return;
  const want = Object.keys(FF.BEATS).find((k) => FF.BEATS[k] === B.fm[0].form); if (want && want !== F.form && reform(B, 1, want) && !B.cmd) B.ansT = B.t + 14 + (1 - B.fm[0].q) * 50;
}
// 직접 참전 중에는 적이 대형을 바꾸면 우리 함대가 알아서 받아친다. 훈련이 덜 된 함대는 늦다
function answerForm(B) { if (!B.ansT || B.t < B.ansT) return; B.ansT = 0; const w = Object.keys(FF.BEATS).find((k) => FF.BEATS[k] === B.fm[1].form); if (w && w !== B.fm[0].form) reform(B, 0, w); }
// 직접 참전: 증원은 내가 볼 수 있는 자리로 워프해 온다. 적은 내 앞쪽, 아군은 내 바로 옆이나 조금 뒤
const warpAt = (B, sd, x) => (B.hex || !B.dr || !B.dr.on ? x : sd ? Math.max(Math.min(x, B.dr.x + 2900), B.dr.x + 1500) : Math.max(x, B.dr.x - 500));
function reinforce(B, sd, w) {   // 맡을 줄을 먼저 고르고, 그 전선 바로 뒤로 워프해 온다
  const sg = sd ? -1 : 1, f = mkFleet(B, sd, w.tpl, w.name || "증원 함대", HOME[sd][0], 0, 0, sd ? -PI / 2 : PI / 2, 1);
  f.ln = lanePick(B, f); f.lo = (rnd(B) - 0.5) * 900; f.ly = (rnd(B) - 0.5) * 420; f.lb = rnd(B) * 260;
  if (B.hex) { let c = 0, bs = 1e9; for (let i = 0; i < FF.HOMEN; i++) { const h = sd ? FF.HEXN - 1 - i : i, s = Math.abs(FF.HX[h].z - LZ[f.ln]) + ((i / FF.HR) | 0) * -260; if (s < bs && hexFree(B, sd, h, f)) { bs = s; c = h; } } setCell(B, f, c, true); }
  else place(B, f, clamp(warpAt(B, sd, laneX(B, f.ln) - sg * (1500 + rnd(B) * 500)), -5000, 5000), f.ly, B.nearW && B.dr.on ? clamp(B.dr.z + (rnd(B) < 0.5 ? -1 : 1) * 700, -3000, 3000) : LZ[f.ln] + f.lo, sd ? -PI / 2 : PI / 2);
  f.mine = sd === 0 ? 1 : 0;
  for (const id of f.ships) { if (!sd) buff(B, B.S[id]); ev(B, { t: "warp", id, side: sd, in: 1 }); }
  if (!B.hex) B.pev.push({ t: "arrive", sd, txt: `${sd ? "적" : "아군"} ${f.ships.length}척 워프 도착`, sm: 1 });
  return f;
}
// ── 영웅 함대 (fleetform.js) ──
const heroOn = (B, f) => { const L = f.hero && !f.ret && fleetLead(B, f); return L && !(L.warp > 0) ? L : null; };
export const heroFleets = (B) => B.F.filter((f) => f.hero && !f.ret && fleetAlive(B, f));
function heroCome(B, q) {
  const h = FH.heroById(q.id); if (!h) return; B.noMix = 1; const pv = B.pev.length, f = reinforce(B, q.sd, { tpl: h.tpl, name: `${h.n} · ${h.fl}` }); B.noMix = 0; B.pev.length = pv;
  f.hero = h.id; f.hst = { a: h.a, d: h.d, s: h.s, t: h.t }; f.skT = B.t + 14; f.hl = f.lead; const L = B.S[f.lead]; for (const id of f.ships) { const s = B.S[id], m = (s === L ? (q.sd ? 0.95 : 1.8) : q.sd ? 0.8 : 1.25) * (h.hp || 1); for (const k of ["hp", "hpM", "sh", "shM"]) s[k] *= m; }   // 적은 수도 화력도 많으니 아군 영웅이 더 오래 버틴다
  B.pev.push({ t: "hero", sd: q.sd, id: h.id, k: L.k, txt: `${q.sd ? "적" : "아군"} 영웅 ${h.n} 합류` });
}
// 지금 걸려 있는 지휘 효과 · 기술 효과를 편마다 모은다 (formTick 이 함선에 얹는다)
function heroMods(B) {
  const o = [{ g: 1, d: 1, v: 1 }, { g: 1, d: 1, v: 1 }], add = (sd, e, w = 1) => { o[sd].g *= 1 + (e.g || 0) * w; o[sd].d *= 1 + (e.d || 0) * w; o[sd].v *= 1 + (e.v || 0) * w; };
  for (const f of B.F) if (f.hero && heroOn(B, f)) add(f.side, FH.heroById(f.hero).cmd, f.side ? 0.6 : 1);
  if (B.cm && !B.me.dead) add(0, FH.heroById(B.cm.id).cmd, B.cm.lv > 2 ? 1.5 : 1);
  if (B.hfx) { B.hfx = B.hfx.filter((e) => e.t > B.t); for (const e of B.hfx) if (e.f === undefined) add(e.sd, e); }
  return o;
}
const foesOf = (B, sd) => B.S.filter((s) => !s.dead && s.side !== sd && s.k !== "sta" && !(s.warp > 0) && isCap(s)), palsOf = (B, sd) => B.S.filter((s) => !s.dead && s.side === sd && s.k !== "sta" && !(s.warp > 0));
function heroSkill(B, f, L, h) {   // 쓸 만한 때가 아니면 false
  const sd = f.side, k = h.sk.k, E = foesOf(B, sd), P = palsOf(B, sd), own = f.ships.map((id) => B.S[id]).filter((s) => !s.dead), fx = (e, T) => { (B.hfx = B.hfx || []).push({ sd, t: B.t + T, ...e }); }; if (!E.length) return false;
  const near = E.map((s) => [dist(s, L), s]).sort((a, b) => a[0] - b[0]); if (near[0][0] > 3600 && k !== "fix" && k !== "wall") return false;
  if (k === "hold") fx({ d: 0.33 }, 10);
  else if (k === "rush") fx({ g: 0.2, v: 0.35 }, 10);
  else if (k === "jam") fx({ sd: 1 - sd, g: -0.25 }, 9);
  else if (k === "fix") { if (!P.some((s) => s.hp < s.hpM * 0.75)) return false; for (const s of P) s.hp = Math.min(s.hpM, s.hp + s.hpM * (s.me ? 0.05 : 0.11)); }
  else if (k === "wall") { if (!P.some((s) => s.sh < s.shM * 0.5)) return false; for (const s of P) s.sh = Math.min(s.shM, s.sh + s.shM * 0.3); }
  else if (k === "wing") { let n = 0; for (const s of own) if (s.k === "car") { launch(B, s, 9); n++; } if (!n) return false; }
  else if (k === "mark") { const t = near.filter((q) => q[0] < 3600 && !q[1].me).sort((a, b) => (a[1].hp + a[1].sh) - (b[1].hp + b[1].sh))[0]; if (!t) return false; t[1].mkT = B.t + 9; ev(B, { t: "beam", id: L.id, big: 1.2 }); }
  else if (k === "snipe") { const t = near.filter((q) => !q[1].me).sort((a, b) => b[1].hp - a[1].hp)[0]; if (!t) return false; L.bT = CL[L.k].bm.dur; L.bt = t[1].id; L.bdmg = 1; ev(B, { t: "beam", id: L.id, big: 2.2 }); hurt(B, t[1], t[1].hpM * 0.26, null); }
  else if (k === "rain") { for (const s of own) for (let i = 0; i < 2; i++) launchMsl(B, s, near[(rnd(B) * Math.min(3, near.length)) | 0][1]); }
  else if (k === "gate") { if (P.length > 32) return false; const g = mkFleet(B, sd, ["cru", "des"], "호위 전대", L.x, L.y + 90, L.z + (rnd(B) < 0.5 ? -700 : 700), L.yaw, 1); g.mine = sd ? 0 : 1; g.rein = 1; g.ln = laneAt(L.z); g.lo = 0; g.ly = 60; g.lb = 200; for (const id of g.ships) { if (!sd) buff(B, B.S[id]); ev(B, { t: "warp", id, side: sd, in: 1 }); } }
  else if (k === "blink") {
    const t = near[0][1], sg = sd ? 1 : -1, x = clamp(t.x + sg * -1100, -5000, 5000), z = clamp(t.z + (rnd(B) < 0.5 ? -1 : 1) * 900, -3000, 3000);
    if (B.hex) { let b = -1, bd = 1e12; for (let c = 0; c < FF.HEXN; c++) { const d = (FF.HX[c].x - x) ** 2 + (FF.HX[c].z - z) ** 2; if (d < bd && hexFree(B, sd, c, f)) { bd = d; b = c; } } if (b < 0) return false; setCell(B, f, b, true); f.man = B.t + 20; }
    else { place(B, f, x, t.y + 60, z, sd ? PI / 2 : -PI / 2); f.ln = laneAt(z); }
    for (const s of own) { s.warp = 1.6 + (s.id & 3) * 0.25; s.fwarp = s.wt = s.warp; s.jw = 1; s.sp = 0; ev(B, { t: "warp", id: s.id, side: sd, in: 1 }); } fx({ f: f.id, g: 0.3, d: 0.6 }, 11);
  }
  return true;
}
function heroTick(B, dt) {
  if (!B.hq) return; while (B.hq.length && B.t >= B.hq[0].t) heroCome(B, B.hq.shift());
  for (const f of B.F) {
    if (!f.hero || f.hdn) continue; const h = FH.heroById(f.hero), T = B.S[f.hl];
    if (T.dead) { f.hdn = 1; f.hero0 = f.hero; f.hero = null; if (T.gone) continue; if (f.side) B.bp = (B.bp || 0) + 4 * BPK; B.pev.push({ t: "note", txt: f.side ? `적 영웅 ${h.n} 격퇴 · 전투 포인트 +5` : `아군 영웅 ${h.n} 퇴함`, sd: f.side ? 0 : 1, res: f.side ? 1 : 0 }); continue; }
    if (B.t < f.skT) continue; const L = heroOn(B, f); if (!L || !heroSkill(B, f, L, h)) { f.skT = B.t + 3; continue; }
    f.skT = B.t + h.sk.cd; B.pev.push({ t: "note", txt: `${h.n} · ${h.sk.n}`, sd: f.side });
  }
}
// 태운 지휘관(2단계부터 고유 기술)과 데려온 전설 함선
function crewTick(B) {
  const c = B.cm, g = B.lg;
  if (c && c.lv > 1 && B.t >= c.t && !B.me.dead) { const h = FH.heroById(c.id), f = { id: B.F[0].id, side: 0, ships: B.S.filter((s) => !s.dead && !s.side && !(s.warp > 0)).map((s) => s.id) }; if (heroSkill(B, f, B.me, h)) { c.t = B.t + h.sk.cd * (c.lv > 2 ? 0.7 : 1); B.pev.push({ t: "note", txt: `${h.n} · ${h.sk.n}`, sd: 0 }); } else c.t = B.t + 3; }
  if (!g || B.t < g.t) return; const X = LEG[g.id];
  if (g.f < 0) { B.noMix = 1; const pv = B.pev.length, f = reinforce(B, 0, { tpl: [X.k], name: X.n }); B.noMix = 0; B.pev.length = pv; g.f = f.id; g.t = B.t + 14; f.leg = g.id; const s = B.S[f.lead]; s.leg = 1; for (const k of ["hp", "hpM", "sh", "shM"]) s[k] *= 3.2; return; }
  const f = B.F[g.f], L = f && B.S[f.lead]; if (!L || L.dead || f.ret) { B.lg = null; return; } if (L.warp > 0 || !heroSkill(B, f, L, X)) { g.t = B.t + 3; return; } g.t = B.t + X.sk.cd; B.pev.push({ t: "note", txt: `${X.n} · ${X.sk.n}`, sd: 0 });
}
// 줄어든 만큼 새 함대가 온다: 전투의 규모를 끝까지 유지한다 (돌파당한 줄이 많을수록 뜸해진다)
function streamTick(B, dt) {
  for (const sd of [0, 1]) {
    if ((B.stT[sd] -= dt) > 0) continue; const lost = B.fr.filter((L) => L.st === (sd ? 1 : -1)).length; B.stT[sd] = (sd ? 24 / B.K.agg * B.up.late : 26) * (1 + lost * 0.6) * (B.lag[sd] ? 1.6 : 1) * (B.live ? 1.5 : 1);
    if (B.rq[sd].length && B.t < 60 || B.over || power(B, sd) > B.pw0[sd] * 0.8 || B.S.filter((s) => !s.dead && s.side === sd).length > 26) continue;
    reinforce(B, sd, { tpl: (sd ? scaleTpl(B, rnd(B) < 0.5 ? FTPL[B.p] : WAVE[(rnd(B) * 4) | 0], Math.min(1.5, B.pw0[1] / Math.max(1, B.pw0[0]))) : WAVE[(rnd(B) * 4) | 0].slice()) });
  }
}

// ── 전선 ──
//  좌 · 중 · 우 세 줄. v 는 −1(우리 진영 앞) … +1(적 진영 앞). 두 함대는 줄마다 전선을 사이에 두고 마주 서서 쏘고, 전선이 움직이면 따라 나아가거나 물러난다
//  움직이는 힘: 그 줄의 병력 차이 + 격침 + 드론의 활약(b, 서서히 사라진다). −1 이면 붕괴(그 줄의 적이 우리 기함으로 향한다), 세 줄 모두 +1 이면 승리
export const LANEN = ["좌측", "중앙", "우측"];
const LZ = [-1700, 0, 1700], FRX = 2500, GAP = 820, OPEN = 900;   // OPEN: 직접 참전은 이만큼 더 떨어져서 시작하고, 서로 다가가며 붙는다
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
// ── 대열 ──
//  시작하면 전대마다 흩어져 들어온 배들이 제자리를 찾아 줄을 맞추고(DRS 초), 그다음 온 줄이 나란히 나아간다
export const DRS = 12;
const smo = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
function dressInit(B) {
  B.drs = 1; lineUp(B, 1);
  for (const f of B.F) { if (f.id && f.ln !== undefined) { const L = B.S[f.lead], sg = f.side ? -1 : 1; place(B, f, laneX(B, f.ln) - sg * (GAP + 110 + f.lb + OPEN), f.ly, LZ[f.ln] + f.lo, L.yaw); }
    f.ships.forEach((id, i) => { const s = B.S[id], q = i % 2 ? 1 : -1, sg = f.side ? -1 : 1; if (s === B.me) return; s.df = [-sg * (620 + i * 260), ((i * 37) % 5 - 2) * 90, q * (180 + i * 90)]; s.dT = 0.6 + Math.min(i, 8) * 0.6; s.x += s.df[0]; s.y += s.df[1]; s.z += s.df[2]; }); }
}
function dressTick(B, dt) {
  if (!B.drs) return; if (B.t > DRS) { B.drs = 0; for (const s of B.S) s.df = null; B.pev.push({ t: "note", txt: "대열 정렬 완료 · 전 함대 전진", res: 1 }); return; }
  for (const f of B.F) { const L = fleetLead(B, f); if (!L) continue; for (const id of f.ships) { const s = B.S[id]; if (s.dead || !s.df) continue; const D = DRS - s.dT - 2.2, a = smo((B.t - s.dT) / D), b = smo((B.t - dt - s.dT) / D), k = a - b; s.x -= s.df[0] * k; s.y -= s.df[1] * k; s.z -= s.df[2] * k; const w = k / Math.max(dt, 1e-3); s.sp = Math.max(s.sp * 0.9, Math.abs(s.df[0]) * w); s.rol += (clamp((s.df[2] > 0 ? 1 : -1) * w * 4, -0.45, 0.45) - s.rol) * Math.min(1, dt * 2); s.yr = s.pr = 0; } }
}
// 같은 줄의 전대끼리 앞뒤 · 위아래로 자리를 나눠 겹치지 않게 한다. 앞줄이 무너지면 뒤 전대가 당겨 선다
function lineUp(B, now) {
  for (const sd of [0, 1]) for (let i = 0; i < 3; i++) {
    const L = B.F.filter((f) => f.side === sd && f.id && f.ln === i && !f.ret && !f.run && f.ships.length && fleetAlive(B, f)); for (const f of L) f.lbO ??= f.lb || 0; L.sort((a, b) => a.lbO - b.lbO || a.id - b.id); const f0 = B.F[0], fx0 = !sd && f0.ln === i && fleetAlive(B, f0) ? f0.lb : 0; let d = 0;
    L.forEach((f, k) => { const big = f.ships.includes(B.foeFlag); if (k) d = Math.max(d + 700, big ? 760 : 0, fx0 && fx0 + 760); const lb = k ? d : Math.min(f.lbO, f.name === FNAME[3] || f.name === FNAME[4] ? (fx0 ? fx0 + 760 : 900) : fx0 ? 0 : 260), lo = L.length > 1 ? (k % 2 ? 1 : -1) * 190 * (i === 1 ? 1 : i ? 0.6 : -0.6) : 0, ly = [-70, 230, -330, 90][k % 4] + (sd ? 60 : 0); d = lb; if (now) { f.lb = lb; f.lo = lo; f.ly = ly; } else { f.lb += clamp(lb - f.lb, -60, 60); f.lo += clamp(lo - f.lo, -40, 40); f.ly += clamp(ly - f.ly, -40, 40); } });
  }
}
// 자리에서 미끄러져 줄을 맞춘다: 뱃머리는 yaw 를 보고, 몸은 (x, y, z) 로 천천히 옮긴다
function glide(s, x, y, z, yaw, v, dt) {
  const dx = x - s.x, dy = y - s.y, dz = z - s.z, d = Math.hypot(dx, dy, dz), m = d > 1 ? Math.min(d, Math.min(v, d * 0.55) * dt) / d : 0, e = wrap(yaw - s.yaw), tr = CL[s.k].tr;
  s.x += dx * m; s.y += dy * m; s.z += dz * m; s.yr += (clamp(e * 0.9, -tr, tr) - s.yr) * Math.min(1, dt * 1.6); s.yaw = wrap(s.yaw + s.yr * dt); s.pr = 0; s.pit += -s.pit * Math.min(1, dt * 1.2); s.rol += (clamp(-s.yr / Math.max(0.1, tr) * 0.4, -0.5, 0.5) - s.rol) * Math.min(1, dt * 2); s.sp = d > 1 ? Math.min(v, d * 0.55) : 0;
}
// ── 도약 ── 싸우던 전대가 가끔 적 옆으로 워프하거나 빠르게 치고 들어간다 (직접 참전). 한 전대는 두 번까지, 사이를 넉넉히 둔다
//  f.jp = { k: "warp" | "dash", t, T, x, y, z, yaw(설 자리), tf } · s.wc 워프 충전 0~1 · s.wo 빠져나가는 남은 시간 · s.dsh 고속 이동의 세기 0~1 (그리기는 fleetwarmap.js)
const JCH = 2, JOUT = 0.8, JMAX = 2, JGAP = 130;
function jumpOk(B, f) {
  if (!f.id || f.jp || f.ret || f.run || f.hero || f.ln === undefined || (f.jn || 0) >= JMAX || B.t < (f.jt || 0) || f.name === FNAME[3] || f.name === FNAME[4] || !f.ord || f.ord.k !== "line" || f.sup && B.t - f.sup < 25 || !fleetAlive(B, f)) return false;
  const rf = Object.values(B.ref), gm = B.bs && B.bs.cur && B.bs.cur.ids || []; let n = 0;
  for (const id of f.ships) { const s = B.S[id]; if (s.dead) continue; n++; if (s.tag || s.hnt || s.warp > 0 || id === B.foeFlag || id === B.esc || s === B.tg || rf.includes(id) || gm.includes(id)) return false; if (f.side && B.dr && B.dr.on && Math.hypot(s.x - B.dr.x, s.z - B.dr.z) < 1300) return false; }   // 내가 붙어서 싸우는 적은 달아나지 않는다
  return n > 0;
}
function jumpSpot(B, f, t) {   // 적 전대의 옆구리. 배 · 바위 · 드론과 겹치지 않는 자리만
  const sg = f.side ? -1 : 1;
  for (let i = 0; i < 10; i++) {
    const q = rnd(B) < 0.5 ? -1 : 1, x = clamp(t.x - sg * (100 + rnd(B) * 500), -4600, 4600), z = t.z + q * (1150 + rnd(B) * 350), y = clamp(t.y + (rnd(B) - 0.5) * 500, -700, 700); if (Math.abs(z) > 3100) continue;
    if (B.S.some((s) => !s.dead && s.fl !== f.id && Math.hypot(s.x - x, s.y - y, s.z - z) < 760) || B.R && B.R.some((k) => !k.dead && Math.hypot(k.x - x, k.y - y, k.z - z) < k.r + 520) || B.dr && B.dr.on && Math.hypot(B.dr.x - x, B.dr.z - z) < 620) continue;
    return { x, y, z, yaw: Math.atan2(t.x - x, t.z - z) };
  }
  return null;
}
function jumpStart(B, f) {
  const L = fleetLead(B, f), E = B.F.filter((q) => q.side !== f.side && !q.ret && !q.jp && fleetAlive(B, q)).map((q) => [q, fleetLead(B, q)]).filter(([, l]) => l && !(l.warp > 0) && l.k !== "sta").sort((a, b) => dist(a[1], L) - dist(b[1], L)).slice(0, 4); if (!E.length) return false;
  const lone = !B.F.some((q) => q !== f && q.side === f.side && q.ln === f.ln && !q.ret && fleetAlive(B, q)), [tf, t] = E[(rnd(B) * E.length) | 0], o = jumpSpot(B, f, t); if (!o || lone && laneAt(o.z) !== f.ln) return false;   // 혼자 지키던 줄은 비우지 않는다
  const d = Math.hypot(o.x - L.x, o.z - L.z), k = d < 900 ? "" : d < 3000 && rnd(B) < 0.55 ? "dash" : "warp"; if (!k) return false;
  const j = (f.jp = { k, t: 0, T: k === "dash" ? clamp(d / 430, 4, 6.4) : JCH, tf: tf.id, ...o }); f.jn = (f.jn || 0) + 1; f.jt = B.t + JGAP; f.mn = null;
  if (k === "dash") { const nx = (o.z - L.z) / d, nz = -(o.x - L.x) / d, u = rnd(B) < 0.5 ? 1 : -1, up = (rnd(B) < 0.7 ? 1 : -1) * 520; j.a = [L.x, L.y, L.z]; j.c = [(L.x + o.x) / 2 + nx * u * d * 0.22, clamp((L.y + o.y) / 2 + up, -900, 900), (L.z + o.z) / 2 + nz * u * d * 0.22]; j.ya = L.yaw; j.o = {}; for (const id of f.ships) { const s = B.S[id]; const q = [s.x - L.x, s.y - L.y, s.z - L.z, s.yaw]; if (!s.dead && Math.hypot(q[0], q[2]) < 1300) j.o[id] = q; } }   // 싸움터 위나 아래로 휘어 돈다
  ev(B, { t: "jump", k, id: L.id, side: f.side }); B.pev.push({ t: "note", txt: `${f.side ? "적" : "아군"} ${f.name} · ${k === "dash" ? "고속 돌입" : "측면 워프"}`, sd: f.side }); return true;
}
function jumpEnd(B, f) {
  const j = f.jp; f.jp = null; f.ln = laneAt(j.z); f.sup = B.t; f.mnT = 22; f.ord = { k: "atk", tf: j.tf, tgt: -1, src: "ai", t: B.t }; (B.hfx = B.hfx || []).push({ f: f.id, t: B.t + 8, g: 0.15 });
}
function jumpTick(B, dt) {
  for (const f of B.F) {
    const j = f.jp; if (!j) continue; j.t += dt; f.sup = B.t; const cs = Math.cos(j.yaw), sn = Math.sin(j.yaw), S = f.ships.map((id) => B.S[id]).filter((s) => !s.dead); if (!S.length) { f.jp = null; continue; }
    if (j.k === "warp") {
      let busy = 0; S.forEach((s, i) => {
        if (s.jd === j) { if (s.warp > 0) busy = 1; return; } busy = 1; const u = j.t - i * 0.28;
        if (u < JCH) { s.wc = clamp(u / JCH, 0, 1); s.sp *= 1 - 0.8 * dt; return; }
        s.wc = 0; s.wo = JCH + JOUT - u; if (s.wo > 0) return; s.wo = 0; s.jd = j; s.jw = 1; const [lx, ly, lz] = s.slot; s.x = j.x + lx * cs + lz * sn; s.y = j.y + ly; s.z = j.z - lx * sn + lz * cs; s.yaw = j.yaw; s.pit = s.yr = s.pr = s.sp = 0; s.warp = s.fwarp = s.wt = 2.1; ev(B, { t: "warp", id: s.id, side: s.side, in: 1 });
      });
      if (!busy) jumpEnd(B, f); continue;
    }
    const u = clamp(j.t / j.T, 0, 1), e = smo(u), e1 = 1 - e, a = j.a, c = j.c, px = e1 * e1 * a[0] + 2 * e1 * e * c[0] + e * e * j.x, py = e1 * e1 * a[1] + 2 * e1 * e * c[1] + e * e * j.y, pz = e1 * e1 * a[2] + 2 * e1 * e * c[2] + e * e * j.z, tx = e1 * (c[0] - a[0]) + e * (j.x - c[0]), tz = e1 * (c[2] - a[2]) + e * (j.z - c[2]), ty = e1 * (c[1] - a[1]) + e * (j.y - c[1]);
    const w0 = smo(u / 0.3), w1 = smo((u - 0.72) / 0.28), ty0 = Math.atan2(tx, tz), ym = j.ya + wrap(ty0 - j.ya) * w0, yw = ym + wrap(j.yaw - ym) * w1, C = Math.cos(yw), N = Math.sin(yw), g = Math.sin(PI * u), wo = smo(u * 1.4);
    for (const s of S) {
      const o = j.o[s.id]; if (!o) continue; const [lx, ly, lz] = s.slot, x = px + o[0] * (1 - wo) + (lx * C + lz * N) * wo, y = py + o[1] * (1 - wo) + ly * wo, z = pz + o[2] * (1 - wo) + (lz * C - lx * N) * wo, y0 = o[3] + wrap(yw - o[3]) * smo(u / 0.35), dy = wrap(y0 - s.yaw);
      s.sp = Math.hypot(x - s.x, y - s.y, z - s.z) / dt; s.x = x; s.y = y; s.z = z; s.yaw = wrap(y0); s.pit += (clamp(Math.atan2(ty, Math.hypot(tx, tz)), -0.5, 0.5) * g - s.pit) * Math.min(1, dt * 4); s.rol += (clamp(-dy / dt * 0.9, -0.75, 0.75) - s.rol) * Math.min(1, dt * 3); s.yr = s.pr = 0; s.dsh = g;
    }
    if (u >= 1) { for (const s of S) { s.dsh = 0; s.sp = CL[s.k].v; } jumpEnd(B, f); }
  }
  if (B.over || B.t < 36 || (B.jpT = (B.jpT ?? 4 + rnd(B) * 6) - dt) > 0) return; B.jpT = 5; if (B.F.some((f) => f.jp)) return;
  for (const sd of B.jpS ? [0, 1] : [1, 0]) { const L = B.F.filter((f) => f.side === sd && jumpOk(B, f)); if (!L.length || !jumpStart(B, L[(rnd(B) * L.length) | 0])) continue; B.jpS = sd; B.jpT = 17 + rnd(B) * 11; return; }
}
const FACE0 = (sd) => (sd ? -PI / 2 : PI / 2);
// 전대 기동: 줄을 지키다가 때때로 대열째 움직인다. sw 옆으로 크게 돌기 · up 위에서 덮치기 · dn 아래로 파고들기 · go 앞으로 치고 나가기
const MAN = { sw: [260, 60, 620], up: [240, 430, 160], dn: [240, -400, 160], go: [330, 0, 0] };
function manTick(B, dt) {
  for (const f of B.F) {
    if (f.ln === undefined || f.id === 0 || f.ret || f.run || f.name === FNAME[4] || f.name === FNAME[3] || f.ships.includes(B.foeFlag) || !f.ord || f.ord.k !== "line") { f.mn = null; continue; }
    if (f.mnT === undefined) f.mnT = 9 + rnd(B) * 16; if ((f.mnT -= dt) > 0) continue;
    if (f.mn) { f.mn = null; f.mnT = 10 + rnd(B) * 12; continue; }
    if (!fleetAlive(B, f)) continue; const k = wpick(B, ["sw", "up", "dn", "go"], B.fm[f.side].form === "str" ? [5, 2, 1, 1] : B.fm[f.side].form === "def" ? [1, 1, 1, 2] : [2, 2, 1, 4]), m = MAN[k], q = f.ln === 0 ? -1 : f.ln === 2 ? 1 : rnd(B) < 0.5 ? -1 : 1;
    f.mn = { k, x: m[0], y: m[1], z: m[2] * q * (0.8 + rnd(B) * 0.4) }; f.mnT = 17 + rnd(B) * 7; if (!f.side && f.id < 4) B.mvN = { f: f.id, k, t: B.t };
  }
}
function frontTick(B, dt) {
  for (const f of B.F) if (f.ln === undefined && f.ships.length && f.id !== 0) { f.ln = f.ships.includes(B.foeFlag) ? 1 : lanePick(B, f); f.lo = (rnd(B) - 0.5) * 700; f.ly = (rnd(B) - 0.5) * 360; f.lb = rnd(B) * 260;
    if (f.name === FNAME[1] || f.name === FNAME[2]) { f.lb = 940 - GAP + rnd(B) * 80; f.lo = (rnd(B) - 0.5) * 260; f.ly = (f.side ? 110 : -80) + (rnd(B) - 0.5) * 100; }   // 앞줄: 전함 · 순양 전대
    else if (f.name === FNAME[3]) f.lb = 1500; else if (f.name === FNAME[4]) { f.ln = 1; f.lb = 1350; f.lo = f.side ? 260 : -260; f.ly = 60; } }   // 뒷줄: 항모 · 지원 함선
  const P = [[0, 0], [0, 0], [0, 0]];
  for (const e of B.S) { if (e.dead || e.warp > 0 || !isCap(e)) continue; const i = laneAt(e.z); if (!B.hex && Math.abs(e.x - laneX(B, i)) > 2300) continue; P[i][e.side] += CL[e.k].pw * (0.35 + 0.65 * Math.max(0, e.hp / e.hpM)) * (0.5 + 0.5 * e.tuk); }
  B.fr.forEach((L, i) => {
    const [a, e] = P[i], me = B.dr && B.dr.on && laneAt(B.dr.z) === i && Math.abs(B.dr.x - laneX(B, i)) < 1900 ? 1 : 0; L.a = a; L.e = e; L.me = me;
    L.b = Math.max(-1, Math.min(1.4, L.b)); L.b -= L.b * dt * 0.09;
    const want = clamp((a * (B.lag[0] ? 0.82 : 1) - e * (B.lag[1] ? 0.82 : 1)) / (a + e + 4) + (B.cmd ? 0 : (B.adv || 0) * ADVF), -0.8, 0.8) * 0.0052 + L.b * 0.0092 + me * 0.0014;
    L.r += (want - L.r) * Math.min(1, dt * 0.6); L.v = clamp(L.v + L.r * dt, -1, 1);
    const st = L.v >= 0.995 ? 1 : L.v <= -0.995 ? -1 : L.st === 1 && L.v > 0.8 ? 1 : L.st === -1 && L.v < -0.8 ? -1 : 0;
    if (st !== L.st) {
      if (st === 1) { B.pev.push({ t: "note", txt: `${LANEN[i]} 전선 돌파`, res: 1 }); B.fr.forEach((q) => { if (q !== L) q.b += 0.35; }); }
      else if (st === -1) B.pev.push({ t: "alert", sd: 1, txt: `${LANEN[i]} 전선 붕괴 · 기함 위험`, delay: 0, big: false });
      else if (L.st === -1) B.pev.push({ t: "note", txt: `${LANEN[i]} 전선 회복` });
      L.st = st;
    } else if (B.t > L.nt && Math.abs(L.v - L.v0) > 0.3) { B.pev.push({ t: "note", txt: `${LANEN[i]} 전선 ${L.v > L.v0 ? "전진" : "후퇴"}`, sd: L.v > L.v0 ? 0 : 1 }); L.v0 = L.v; L.nt = B.t + 14; }
  });
  if (!B.hex && !B.drs) manTick(B, dt);
  // 줄을 맡은 함대의 명령: 평소에는 전선을 지키고, 붕괴한 줄의 적은 우리 기함을, 돌파한 줄의 아군은 적 기함을 노린다
  if ((B.frT -= dt) > 0) return; B.frT = 1; if (!B.hex) lineUp(B, 0);
  for (const f of B.F) {
    if (B.lag[f.side] && ((B.t | 0) + f.id) % 5) continue;   // 통신이 끊기면 명령이 늦게 닿는다
    if (f.id === 0 || f.ret || f.ln === undefined || !fleetAlive(B, f) || f.ord && (f.ord.src === "me" || f.ord.src === "run") || f.sup && B.t - f.sup < 21) continue;
    const st = B.fr[f.ln].st, foe = f.side ? B.me : B.S[B.foeFlag];
    if (st === (f.side ? -1 : 1) && foe && !foe.dead && !(B.hex && !f.side)) { if (!f.ord || f.ord.tgt !== foe.id) f.ord = { k: "atk", tf: -1, tgt: foe.id, src: "ai", t: B.t }; }
    else if (!f.ord || f.ord.k !== "line") f.ord = { k: "line", src: "ai", t: B.t };
  }
}

// ── 지휘관 ──
//  계획 하나 = 함대마다 명령을 내린다(처음 몇 번은 모여서 나아간다). 명령은 도착(이동) · 표적 격파(공격)까지 이어지고, 교전 중이던 함대는 계획이 바뀌어도 대개 그대로 싸운다
function aiFleets(B, sd) { return B.F.filter((f) => f.side === sd && fleetAlive(B, f) && !(f.ord && (f.ord.src === "me" || f.ord.src === "run")) && f.id !== 0); }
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

// ── 떠다니는 암석 ──
//  배는 앞에 있는 바위를 보고 옆이나 위아래로 돌아간다. 못 피하면 부딪힌다: 작은 바위는 밀려나거나 깨지고, 큰 바위에 부딪힌 배는 밀려나며 다친다
//  R = { x, y, z, r(반지름), vx, vy, vz, wx, wy, wz(도는 빠르기), on(움직이는 중), dead }
export function setRocks(B, L) {
  B.R = L.map((q, i) => ({ id: i, x: q.x, y: q.y, z: q.z, r: q.r, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, on: 0, dead: 0, cd: 0 }));
  for (let n = 0; n < 40; n++) { let hit = 0; for (const s of B.S) if (!s.dead && s.warp <= 0) for (const r of B.R) if (rockGap(s, r, 60) > 0) { hit = 1; const u = 30 / (Math.hypot(_rk.x, _rk.y, _rk.z) || 1); r.x += _rk.x * u; r.y += (_rk.y || 1) * u * 1.4; r.z += _rk.z * u; r.mv = 1; } if (!hit) break; }   // 시작할 때 배와 겹친 바위는 옆으로 비켜 놓는다
}
const _rk = { x: 0, y: 0, z: 0, u: 0 };
function rockGap(s, r, pad) {   // 선체(굵은 막대)와 바위가 겹친 깊이. _rk = 배에서 바위 쪽
  const L = CL[s.k].len, h = L * 2.05, w = L * FATK[s.k] * 0.8; fwd(s, _f); const X = r.x - s.x, Y = r.y - s.y, Z = r.z - s.z, u = clamp(X * _f.x + Y * _f.y + Z * _f.z, -h, h);
  _rk.x = X - _f.x * u; _rk.y = Y - _f.y * u; _rk.z = Z - _f.z * u; _rk.u = u; return r.r + w + pad - Math.hypot(_rk.x, _rk.y, _rk.z);
}
function rockStep(B, dt) {
  const R = B.R; if (!R) return;
  for (const s of B.S) {
    if (s.dead || s.warp > 0 || s.k === "sta") continue; const L = CL[s.k].len; s.rkT = Math.max(0, (s.rkT || 0) - dt);
    for (const r of R) {
      if (r.dead) continue; const X = r.x - s.x, Y = r.y - s.y, Z = r.z - s.z, D = r.r + L * 2.6 + 700; if (X * X + Y * Y + Z * Z > D * D) continue;
      const g = rockGap(s, r, 0), d = Math.hypot(_rk.x, _rk.y, _rk.z) || 1, nx = _rk.x / d, ny = _rk.y / d, nz = _rk.z / d;
      if (g > 0) {   // 부딪힘
        const ms = L * L * L * 0.12, mr = r.r * r.r * r.r, k = mr / (ms + mr), P = Math.min(g, 220 * dt + g * 0.15); s.x -= nx * P * k; s.y -= ny * P * k; s.z -= nz * P * k; r.x += nx * P * (1 - k); r.y += ny * P * (1 - k); r.z += nz * P * (1 - k);
        const vn = s.sp * (_f.x * nx + _f.y * ny + _f.z * nz) - (r.vx * nx + r.vy * ny + r.vz * nz); r.on = 1;
        const im = Math.max(vn, 6) * (1 - k) * 1.25 * Math.min(1, dt * 14); r.vx += nx * im; r.vy += ny * im; r.vz += nz * im; r.wx += nz * im * 0.004; r.wz -= nx * im * 0.004; r.wy += (rnd(B) - 0.5) * im * 0.003;
        if (s.rkT <= 0) {
          const v = Math.max(12, vn), px = r.x - nx * r.r, py = r.y - ny * r.r, pz = r.z - nz * r.r; s.rkT = 2.4; s.sp *= 1 - 0.45 * k; const f = clamp(0.006 + k * v * 0.0011, 0.004, 0.07); s.sh = Math.max(0, s.sh - s.shM * f * 1.5); s.hp = Math.max(s.hpM * 0.12, s.hp - s.hpM * f);
          const brk = r.r < 170 && mr < ms * 1.6 && v > 15; if (brk) { r.dead = 1; } ev(B, { t: "rock", id: s.id, rk: r.id, x: px, y: py, z: pz, r: r.r, brk, k: k });
        }
      } else if (g > -420 && s.sp > 4) {   // 피하기: 뱃머리를 돌리고 옆으로 흐른다
        const ah = X * _f.x + Y * _f.y + Z * _f.z; if (ah < -L * 1.2) continue; const u = (1 + g / 420) ** 2, q = 88 * u * dt * Math.min(1, s.sp / 40 + 0.25) * (ah > 0 ? 1 : 0.4); s.x -= nx * q * 0.8; s.y -= (ny || 0.3) * q * 1.15; s.z -= nz * q * 0.8;
        if (ah > 0) { const side = _f.z * X - _f.x * Z; s.yaw -= Math.sign(side || 1) * 0.1 * u * dt; }
      }
    }
  }
  for (const r of R) {
    if (r.dead || !r.on) continue; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; const q = Math.exp(-dt * 0.05); r.vx *= q; r.vy *= q; r.vz *= q; r.rx = (r.rx || 0) + r.wx * dt; r.ry = (r.ry || 0) + r.wy * dt; r.rz = (r.rz || 0) + r.wz * dt;
    for (const o of R) { if (o === r || o.dead) continue; const X = o.x - r.x, Y = o.y - r.y, Z = o.z - r.z, m = (o.r + r.r) * 0.92, d2 = X * X + Y * Y + Z * Z; if (d2 > m * m) continue; const d = Math.sqrt(d2) || 1, nx = X / d, ny = Y / d, nz = Z / d, a = r.r ** 3, b = o.r ** 3, v = (r.vx - o.vx) * nx + (r.vy - o.vy) * ny + (r.vz - o.vz) * nz; if (v <= 0) continue; o.on = 1; const j = 1.4 * v / (1 / a + 1 / b); r.vx -= nx * j / a; r.vy -= ny * j / a; r.vz -= nz * j / a; o.vx += nx * j / b; o.vy += ny * j / b; o.vz += nz * j / b; }
  }
  for (const f of B.FI) { if (f.dead) continue; for (const r of R) { if (r.dead) continue; const X = f.x - r.x, Y = f.y - r.y, Z = f.z - r.z, D = r.r + 70, d2 = X * X + Y * Y + Z * Z; if (d2 > D * D) continue; const d = Math.sqrt(d2) || 1, q = (D - d) * Math.min(1, dt * 7); f.x += X / d * q; f.y += Y / d * q; f.z += Z / d * q; } }
}
// ── 전투를 dt 초 진행한다 ──
// ── 갈림길 ── 직접 참전한 전투에서 몇 번, 전황을 보고 둘 중 하나를 고른다. 어느 쪽이 나은지는 그때의 전선 · 선체 · 지원에 달렸다. 안 고르면 함대가 하던 대로 싸운다
export const FORK = {
  rush: { t: (F) => `적이 ${LANEN[F.ln]}으로 몰린다`, a: ["막아선다", "그 줄을 지킨다"], b: ["빈 곳을 친다", "나머지 줄을 민다"], say: (F) => `c|적이 ${LANEN[F.ln]}으로 몰려와. 막을까, 비어 있는 쪽을 칠까?`,
    ok: ["몰려온 적을 막아 냈다", "비어 있던 줄을 밀어냈다"] },
  bait: { t: (F) => `${LANEN[F.ln]}의 적이 앞으로 나온다`, a: ["끌어들인다", "한꺼번에 쏜다"], b: ["맞선다", "바로 화력을 높인다"], say: () => "c|적이 너무 앞으로 나왔어. 끌어들여서 한 번에 칠 수도 있어.",
    ok: ["끌려온 적에게 일제 사격", "정면에서 맞붙는다"] },
  help: { t: () => "아군 증원이 길을 묻는다", a: ["바로 부른다", "지금 옆으로 온다"], b: ["뒤로 돌린다", "늦게 적 뒤를 친다"], say: () => "o|증원 함대가 근처에 왔어요. 바로 부를까요, 적 뒤로 돌릴까요?",
    ok: ["증원 함대 합류", "증원 함대가 적의 뒤로 돈다"] },
  open: { t: () => "적 포화가 잠깐 멎었다", a: ["몰아친다", "화력 ↑ 보호막 ↓"], b: ["숨을 고른다", "보호막을 채운다"], say: () => "o|적 포화가 잠깐 멎었어요. 몰아칠지, 보호막을 채울지 골라 주세요.",
    ok: ["모든 포를 앞으로", "보호막을 다시 채웠다"] },
};
export const FORKT = 14;
const FKL = ["open", "rush", "help", "bait"];
function forkTick(B, dt) {
  for (const q of B.fkq || []) if (!q.done && B.t >= q.t) {
    q.done = 1; const E = foesOf(B, 0);
    if (q.k === "volley") { for (const s of E) if (laneAt(s.z) === q.ln) { s.sh *= 0.2; s.hp -= Math.min(s.hp * 0.5, s.hpM * 0.09 * (s.lk ?? 1)); s.mkT = B.t + 20; } laneBoost(B, LZ[q.ln], 0.9); B.pev.push({ t: "note", txt: FORK.bait.ok[0], sd: 0, res: 1 }); }
    else if (q.k === "rear") { spawnWave(B, 0, "mid", { flank: 1 }); for (const s of E) { s.sh *= 0.4; s.mkT = B.t + 12; } for (const L of B.fr) L.b += 0.4; }
  }
  const F = B.fork; if (F) { if (B.t >= F.end) { B.fork = null; if (F.k === "rush") B.fr[F.ln].b -= 0.4; } return; }
  if ((B.fkT = (B.fkT ?? 42) - dt) > 0 || (B.fkN | 0) >= 4) return; B.fkT = 6;
  if (B.drs || B.sch && B.sch.length && B.t < 30 || !B.fr) return;
  let k = FKL[((B.spec.seed >>> 3) + (B.fkN | 0)) % 4]; if (k === "help" && !B.rq[0].length) k = "open";
  const E = foesOf(B, 0); if (!E.length) return; const n = [0, 0, 0]; for (const s of E) n[laneAt(s.z)] += CL[s.k].pw; const ln = n.indexOf(Math.max(...n));
  B.fork = { k, ln, t0: B.t, end: B.t + FORKT }; B.fkN = (B.fkN | 0) + 1; B.fkT = 62 + rnd(B) * 16; say(B, FORK[k].say(B.fork));
}
// 전황에 맞는 쪽: 밀리는 줄이면 막고 버티는 줄이면 빈 곳을 친다 · 무너지기 직전이면 물러나지 않는다 · 밀리면 증원을 바로 부른다 · 보호막이 넉넉하면 몰아친다
const forkBest = (B, F) => { const v = B.fr[F.ln].v, P = palsOf(B, 0); return F.k === "rush" ? (v < -0.1 ? 0 : 1) : F.k === "bait" ? (v < -0.35 ? 1 : 0) : F.k === "help" ? (frontAvg(B) < -0.15 ? 0 : 1) : palsOf(B, 0).reduce((a, s) => a + s.sh / s.shM, 0) / Math.max(1, palsOf(B, 0).length) > 0.6 ? 0 : 1; };
export function forkPick(B, i) {
  const F = B.fork; if (!F || B.over) return false; const ok = forkBest(B, F) === i; B.fork = null; B.fkR = (B.fkR | 0) + (ok ? 1 : 0);
  for (const q of B.fr) q.v = clamp(q.v + (ok ? 0.07 : -0.07), -0.95, 0.95); if (ok) { B.bp = (B.bp || 0) + 2; for (const s of palsOf(B, 0)) s.hp = Math.min(s.hpM, s.hp + s.hpM * 0.08); }
  B.pev.push({ t: "note", txt: ok ? "좋은 판단이었다 · 전투 포인트 +2" : "적이 그 틈을 파고든다", sd: ok ? 0 : 1, res: ok ? 1 : 0 }); const L = B.fr[F.ln], H = B.hfx = B.hfx || [], Q = B.fkq = B.fkq || []; B.fkP = (B.fkP | 0) + 1;
  if (F.k === "rush") { if (!i) { L.b += L.v < -0.1 ? 0.6 : 0.15; H.push({ sd: 0, t: B.t + 28, d: -0.35 }); } else { L.b -= L.v < -0.1 ? 0.95 : 0.4; for (const q of B.fr) if (q !== L) q.b += 0.75; } }
  else if (F.k === "bait") { if (!i) { L.b -= 0.35; Q.push({ k: "volley", ln: F.ln, t: B.t + 13 }); } else H.push({ sd: 0, t: B.t + 26, g: 0.35 }); }
  else if (F.k === "help") { const w = B.rq[0].shift(); if (!i) { B.nearW = 1; if (w) reinforce(B, 0, w); B.nearW = 0; } else Q.push({ k: "rear", t: B.t + 38 }); }
  else if (!i) { H.push({ sd: 0, t: B.t + 25, g: 0.55 }); for (const s of palsOf(B, 0)) s.sh *= 0.55; } else for (const s of palsOf(B, 0)) s.sh = Math.min(s.shM, s.sh + s.shM * 0.6);
  if (!(F.k === "bait" && !i)) B.pev.push({ t: "note", txt: FORK[F.k].ok[i ? 1 : 0], sd: 0, res: 1 }); return true;
}
export function step(B, dt) {
  if (B.over) return;
  B.t += dt;
  B.in.msl = 1; B.in.fire = 1;
  rockStep(B, dt); roleTick(B, dt); raidTick(B, dt); retreatTick(B, dt); bossTick(B, dt); heroTick(B, dt); crewTick(B); wxTick(B, dt); formTick(B, dt); foeForm(B, dt); if (B.hex) hexTick(B, dt); if (B.cmd) { helmTick(B, dt); planTick(B, dt); } else { answerForm(B); if (!B.hex) forkTick(B, dt); } ramTick(B, dt); scenTick(B, dt); mileTick(B); if (B.wantEv) commsTick(B, dt); cannonTick(B, dt);
  // 증원
  for (const sd of [0, 1]) { const q = B.rq[sd]; while (q.length && B.t >= q[0].t) reinforce(B, sd, q.shift()); }
  // 지휘관
  frontTick(B, dt); streamTick(B, dt);
  // 우리 기함 조종
  playerStep(B, B.me, dt);
  if (!B.drs) apart(B, dt); dressTick(B, dt);
  // 함대 · 함선
  for (const f of B.F) fleetStep(B, f, dt);
  if (!B.hex && !B.drs) jumpTick(B, dt);
  const sK = (sd) => (sd === 0 && B.strat === "wall" ? 2 : 1);
  for (const s of B.S) {
    if (s.dead) continue;
    if (s.warp > 0) { if (!B.hex) { s.x = clamp(s.x, -ARENA.x, ARENA.x); s.z = clamp(s.z, -ARENA.z, ARENA.z); } s.warp -= dt; if (s.warp <= 0) { s.sp = CL[s.k].v * 2.4; if (s.jw) s.jw = s.warp = 0; } continue; } if (s.wo > 0) continue;   // 튀어나온 기세로 조금 더 미끄러진다
    const C = CL[s.k];
    if ((s.fT -= dt) <= 0) { s.fT = (0.5 + rnd(B) * 0.3) * (B.lag[s.side] ? 2.4 : 1); refoe(B, s); }
    if (s.k !== "sta" && !s.me && s.fl >= 0) { const f = B.F[s.fl]; if (f.lead !== s.id) followStep(B, s, dt, f.side === 0 && B.strat === "raid" ? 1.18 : 1); else if (B.auto === undefined) { /* 대장은 fleetStep 이 몬다 */ } }
    // 보호막 재생 · 정거장 수리
    if (!s.side && s.k !== "sta" && B.up.fix && s.hp < s.hpM) s.hp = Math.min(s.hpM, s.hp + s.hpM * B.up.fix * dt);
    s.shT += dt; if (s.shT > 5 && s.sh < s.shM && !s.nosh) s.sh = Math.min(s.shM, s.sh + s.shM * 0.025 * sK(s.side) * dt);
    if (s.k !== "sta" && s.hp < s.hpM) { const st = B.S[s.side ? B.foeSta : B.mySta]; if (st && !st.dead && !(s.side && B.noRe) && Math.hypot(st.x - s.x, st.y - s.y, st.z - s.z) < 800) s.hp = Math.min(s.hpM, s.hp + s.hpM * 0.012 * dt); }
    // 주포
    if (C.bm) {
      if (s.bT > 0) { s.bT -= dt; beamTick(B, s, dt); if (s.bT <= 0) { s.bT = 0; s.bc = 0; } }
      else {
        const bm = bmOf(s); s.bc = Math.min(1, s.bc + dt / bm.chg);
        const F = B.fm[s.side], fl = s.fl >= 0 ? B.F[s.fl] : null;
        if (!s.me && fl && F.q >= 0.8 && s.bc >= 0.75 && fl.vT > B.t - 0.4) { const e = B.S[fl.vE]; if (e && !e.dead && dist(e, s) < bm.rng * 0.95) { s.bT = bm.dur; s.bt = e.id; s.bdmg = s.bc; ev(B, { t: "beam", id: s.id, big: 1 }); } }   // 훈련된 함대는 한 배가 쏘면 함께 쏜다
        else if (!s.me && s.bc >= 1) {   // 자동 사격: 사거리 안의 대형함 가운데 가장 가까운 것
          const e = s.fc[0] && B.S[s.fc[0].id]; if (e && s.fc[0].d < bm.rng * 0.95 * B.rk[s.side]) { fwd(s, _f); const dx = e.x - s.x, dy = e.y - s.y, dz = e.z - s.z, d = s.fc[0].d; if ((dx * _f.x + dy * _f.y + dz * _f.z) / d > (s.k === "sta" ? -1 : -0.2)) { s.bT = bm.dur; s.bt = e.id; s.bdmg = 1; if (fl) { fl.vT = B.t; fl.vE = e.id; } ev(B, { t: "beam", id: s.id, big: s.k === "flag" || s.k === "sta" ? 1.6 : s.k === "bat" ? 1.2 : 1 }); } }
        }
      }
    }
    fireTurrets(B, s, dt); if (C.ms && !s.me) fireMissiles(B, s, dt);
    if (s.side && B.rep && s.hp < s.hpM) s.hp = Math.min(s.hpM, s.hp + s.hpM * 0.004 * dt);
    if (C.hang) {
      if (s.fh > 0 && s.fi < C.hang && (s.lcd -= dt) <= 0 && (s.fc[0] && s.fc[0].d < 3200 || s.ff.length || B.t < 2)) { s.lcd = 0.5; launch(B, s, 2); }
      if (s.fh + s.fi < C.hang && !(s.side && B.noRe) && (s.rcd -= dt) <= 0) { s.rcd = (s.k === "car" ? 1.6 / (s.fa || 1) : 2.6) / (s.side ? FI_RE : B.fm[0].F && B.fm[0].F.hang || 1); s.fh++; }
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
      const d = Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z), hx = e.x - cx, hz = e.z - cz, hl = Math.hypot(hx, hz) || 1, gl = B.F[0].ln ?? 1, hx0 = B.hex && B.F[0].cell >= 0 ? FF.HX[B.F[0].cell] : null, gx = hx0 ? hx0.x : laneX(B, gl) - FF.FLAGB[B.F[0].row ?? 1], gz = hx0 ? hx0.z : LZ[gl], gd = Math.hypot(gx - s.x, gz - s.z);
      if (B.cmd && hx0) { const f = B.F[0]; f.pk = gd < 200 + (f.pk ? 220 : 0) ? 1 : 0; if (f.pk) park(s, faceOf(B, s), dt, 1); else helm(s, gx, 0, gz, C.v * (f.eng ? 0.85 : 0.85 * CRZ), dt, 1, !f.eng); }
      else if (gd < 260) steer(s, e.x, e.y, e.z, C.v * 0.12, dt, 1); else steer(s, gx, 0, gz, gd > 300 ? C.v * 0.75 : C.v * 0.2, dt, 1);
    }
  }
  // 미사일: 누르면 잠근 적(없으면 가장 가까운 적)에게 일제 사격
  if (s.mcd > 0) s.mcd -= dt;
  if (I.msl) { I.msl = 0; const t = B.lock >= 0 && B.S[B.lock] && !B.S[B.lock].dead ? B.S[B.lock] : s.fc[0] && B.S[s.fc[0].id]; if (s.mcd <= 0 && t && B.M.length < 140) { s.mcd = CL.flag.ms.cd; launchMsl(B, s, t); } }
  // 주포: 충전은 자동 · 누르면 발사 (절반 넘게 찼을 때부터 · 덜 찬 만큼 약하다)
  if (s.bT > 0) return;
  let ok = I.fire && s.bc >= 0.5 && C.bm;
  if (ok && B.auto) { const e = s.fc[0] && B.S[s.fc[0].id]; if (!e) ok = false; else { fwd(s, _f); const d = s.fc[0].d; ok = d < bmOf(s).rng * 0.95 && (((e.x - s.x) * _f.x + (e.y - s.y) * _f.y + (e.z - s.z) * _f.z) / d) > 0.985; } }
  if (ok) { s.bT = C.bm.dur; s.bdmg = s.bc; s.bt = -1; ev(B, { t: "beam", id: s.id, big: 1.9 * (0.6 + 0.4 * s.bc) }); }
}
// 우리 기함의 주포를 쏜다(UI 가 누르는 순간 한 번)
export function fireMain(B) { B.in.fire = 1; }
export const mslReady = (B) => B.me.mcd <= 0;
function winCheck(B) {
  if (B.over) return;
  const a = B.pwA, e = B.pwE, done = progress(B) >= 1;
  if (B.spec.mb >= 0) { const P = B.pl.at(-1); if (B.ph.i >= B.pl.length || B.ref.boss !== undefined && B.S[B.ref.boss].dead) B.over = { win: true, why: "obj" }; else if (B.me.dead) B.over = { win: false, why: "flag" }; else if (B.fr.every((L) => L.st === -1) || a < 0.01 && B.t > 60) B.over = { win: false, why: "collapse" }; else if (B.t >= B.dur) B.over = { win: false, why: "time" }; void P; return; }   /* 메인: 보스를 잡아야 끝난다 */
  if (B.pl && B.pl[B.pl.length - 1] && B.ph.i >= B.pl.length) B.over = { win: true, why: "obj" };
  else if (e < 0.02 && B.t > 60) B.over = { win: true, why: "fleet" };
  else if (B.fr.every((L) => L.st === 1) && (B.cmd || !B.pl || B.ph.i >= B.pl.length - 1) && !B.need) B.over = { win: true, why: "front" };
  else if (B.me.dead) B.over = { win: false, why: "flag" };
  else if (B.fr.every((L) => L.st === -1) || a < 0.01 && B.t > 60) B.over = { win: false, why: "collapse" };
  else if (B.t >= B.dur) B.over = { win: done || frontAvg(B) > 0.2, why: "time" };
}

// ══════════════════════════════════════════════════════════════════════════
//  구역 시나리오 진행 · 약점 · 주포 지원  (B: 구역 전투)
// ══════════════════════════════════════════════════════════════════════════
const WPN = { flag: [4, 3, 1, 1], bat: [4, 3, 1, 1], cru: [3, 2, 1, 1], des: [2, 2, 0, 0], car: [3, 3, 1, 1], sta: [6, 0, 2, 1] };
function wpOf(k) { const w = WPN[k]; return w ? { tur: w[0], eng: w[1], gen: w[2], brg: w[3] } : null; }
const WAVES = { hunt: [["cru", "cru", "des", "des"]], hunt2: [["bat", "cru", "des", "des"]], mid: [["bat", "cru", "cru:shd", "des", "des"], ["cru", "cru", "car", "des:aa"]], big: [["bat", "bat", "cru", "cru:shd", "des", "des"], ["bat", "cru", "cru", "car", "des:aa", "des"], ["cru", "cru", "cru", "des", "des", "des"]] };
// 시나리오 준비: 표적 · 참조 함선을 정하고 첫 단계를 시작한다
function initScen(B, sc) {
  const used = new Set(), pick = (sd, k) => { for (const s of B.S) if (!s.dead && s.side === sd && s.k === k && !s.rl && !used.has(s.id)) { used.add(s.id); return s; } return null; };
  const tg = sc.tg === "flag" ? B.S[B.foeFlag] : sc.tg === "sta" ? B.S[B.foeSta] : pick(1, sc.tg) || pick(1, "cru") || pick(1, "bat") || B.S[B.foeFlag];
  used.add(tg.id); B.tg = tg; B.ref.tg = tg.id; tg.tag = "tg"; if (sc.soft) for (const k of ["hp", "hpM", "sh", "shM"]) tg[k] *= sc.soft;
  const prl = (r) => { const s = B.S.find((s) => !s.dead && s.side === 1 && s.rl === r && !used.has(s.id)); if (s) used.add(s.id); return s; };
  const refs = { relay: () => prl("com") || pick(1, "des"), supply: () => pick(1, "car"), jam: () => prl("ew") || pick(1, "cru") || pick(1, "des"), bcn: () => pick(1, "des") };
  const L = (B.pl = sc.ph(B)); B.need = sc.need || 0; if (!sc.solo) L.push(ph("front", 100, { say: "c|남은 전선만 정리하면 돼. 다들, 앞으로 가자." }));   // 마지막은 언제나 전선 돌파
  if (B.spec.core && B.foeFlag !== tg.id) { B.ref.boss = B.foeFlag; used.add(B.foeFlag); L.splice(L.length - 1, 0, ph("sink", 1, { ref: "boss", op: `${BOSSN[B.p]} 격침`, say: "c|적 주함이 나왔어. 저 배만 잡으면 이 전쟁도 끝나." })); }
  for (const P of L) { if (P.ref && P.ref !== "tg" && B.ref[P.ref] === undefined) { const s = refs[P.ref] && refs[P.ref](); if (s) { B.ref[P.ref] = s.id; s.tag = P.ref; } } }
  // 역할 함선 하나를 노리는 단계를 끼운다: 무엇을 부수면 무엇이 달라지는지 싸우면서 익힌다
  if (!sc.solo) { const R = ["com", "rad", "shd", "rep", "ew"].filter((r) => B.S.some((s) => s.side === 1 && s.rl === r && !used.has(s.id))); if (R.length) { const r = R[((B.spec.zi || 0) + B.p * 2) % R.length], s = prl(r); B.ref["r_" + r] = s.id; const at = L.length - 2 > 1 ? 2 : 1; L.splice(L[at] && L[at].tl ? 1 : at, 0, ph("mod", 1, { ref: "r_" + r, op: `${ROLE[r].name} 무력화`, ln: `${ROLE[r].mk} 파괴`, say: ROLE[r].say })); } }
  for (const P of L) P.v = 0;
  B.sinkIdx = L.findIndex((P) => P.k === "sink" && P.ref === "tg");
  B.ph = { i: -1, n: L.length, t0: 0, ms: 0 };
  B.cn = { cred: 0, max: 3 + (B.up.can > 2 ? 1 : 0), fast: B.up.can, st: "idle", t: 0, dur: 0, tgt: -1, from: -1, mark: 0, cd: 0, used: 0, lock: L.some((P) => P.ref === "jam") ? 1 : 0, ready: 0 };
  tg.lk = 0.15;
  startPhase(B, 0);
}
function startPhase(B, i) {
  const P = B.pl[i]; B.ph.i = i; B.ph.t0 = B.t; P.t0 = B.t;
  P.b0 = P.k === "air" ? B.fk[1] : P.k === "tur" ? B.wk.tur : 0; P.v = 0; P.res = undefined;
  if (P.k === "esc") { const c = B.S.find((s) => !s.dead && s.side === 0 && s.k === "car"); B.esc = c ? c.id : -1; if (c) { c.tag = "esc"; for (const k of ["hp", "hpM", "sh", "shM"]) c[k] *= 1.6; } }
  if (P.k === "grd") grdStart(B, P);
  else if (P.k === "mark") P.m = 0;
  else if (P.k === "lane") { let k = 1, b = 9; B.fr.forEach((L, q) => { if (L.st !== 1 && L.v < b) { b = L.v; k = q; } }); P.lane = k; P.v0 = B.fr[k].v; P.v1 = clamp(P.v0 + 0.22, Math.min(0.05, P.v0 + 0.42), 0.9); P.op = `${LANEN[k]} 전선 밀기`; P.tl = 110; for (const f of B.F) if (!f.side && f.id && !f.sup && fleetAlive(B, f) && f.ln !== undefined && f.name === FNAME[2]) f.ln = k; }
  else if (P.k === "flee") { const s = B.S[B.ref[P.ref]], f = s && B.F[s.fl]; if (s && !s.dead) { const L = fleetLead(B, f); f.ord = { k: "move", x: 5400, y: L.y, z: L.z * 1.2, src: "run", t: B.t }; f.run = 1; } }
  B.pev.push({ t: "ph", i, k: P.k, n: P.n, op: P.op || PHT[P.k][0], ln: P.ln || (P.k === "sink" && P.ref && P.ref !== "tg" ? REFN[P.ref] + " 격침" : PHT[P.k][1]).replace("{n}", P.n), say: P.say || "", tl: P.tl || 0, ref: P.k === "grd" || P.k === "esc" ? B.esc : P.ref ? B.ref[P.ref] : -1, N: B.pl.length });
  if (P.k === "pts") B.pv = 0;
  for (const e of P.on || []) fx(B, e);
  // 아군 지원: 표시된 함선을 아군 함대가 공격한다
  allySupport(B, P);
}
//  쫓아온 추격함이 살아서 붙어 있는 만큼 지킬 배가 깎인다: 추격함을 먼저 떨궈야 산다
const BIT2 = 1.5, PSH = 0.003, GRDK = 2.2, BITE = +(globalThis.BT || 0.0062);
export const hunters = (B) => B.S.filter((s) => s.hnt && !s.dead && s.warp <= 0);
function biteTick(B, dt) {
  const c = B.S[B.esc]; if (!c || c.dead) return; let n = 0; for (const s of hunters(B)) if (dist(s, c) < 2100) { n++; if (rnd(B) < dt * 0.5) ev(B, { t: "beam", id: s.id, big: 0.8 }); }
  if (!n) return; let d = (c.hpM + c.shM) * BITE * (0.88 + 0.03 * B.tr) * Math.min(n, 7) * dt; c.shT = 0; const a = Math.min(c.sh, d); c.sh -= a; c.hp -= d - a; if (c.hp <= 0) kill(B, c, null);
}
// 지킬 배를 고른다: 원하는 역할 가운데 앞에 있는 것. 물러나는 전대는 그 자리에서 뒤로 빠진다
function grdStart(B, P) {
  const ok = (s) => !s.dead && !s.side && s.fl > 0 && s.id !== B.me.id && s.warp <= 0 && !B.F[s.fl].ret; let c = null;
  for (const w of [...(P.who || []), "bat", "cru", "car", "des"]) { const L = B.S.filter((s) => ok(s) && (s.rl === w || s.k === w)); if (L.length) { c = L.sort((a, b) => b.x - a.x)[0]; break; } }
  B.esc = c ? c.id : -1; if (!c) return; c.tag = "esc"; for (const k of ["hp", "hpM", "sh", "shM"]) c[k] *= GRDK; c.hp = Math.max(c.hp, c.hpM * 0.75);
  if (P.back) { const f = B.F[c.fl], L = fleetLead(B, f); f.ord = { k: "move", x: Math.max(-5200, L.x - 2600), y: L.y, z: L.z, src: "run", t: B.t }; f.run = 1; }
  if (P.at) { B.raid[1] = { id: c.id, end: B.t + P.n + 4, esc: 1 }; B.sch.push({ t: B.t + 5, sd: 1, size: "hunt", at: "esc", tag: "", giant: 0 }, { t: B.t + P.n * 0.45, sd: 1, size: "hunt2", at: "esc", tag: "", giant: 0, alert: "적 추격 전대가 또 온다" }); }
}
// 지금 단계에서 가리킬 배 (화면 표시 · 아군 편대 · 봇이 함께 쓴다)
export function phTgt(B) {
  const P = B.pl && B.pl[B.ph.i]; if (!P) return null; const ok = (s) => (s && !s.dead && !(s.warp > 0) ? s : null);
  if (P.k === "grd" || P.k === "esc") return ok(B.S[B.esc]); if (P.k === "gen" || P.k === "eng" || P.k === "tur") return ok(B.tg); if (P.ref) return ok(B.S[B.ref[P.ref]]);
  if (P.k === "lane") { const q = B.S[P.tg]; if (ok(q) && laneAt(q.z) === P.lane) return q; let b = null, bd = 1e9; for (const s of B.S) if (s.side === 1 && isCap(s) && ok(s) && laneAt(s.z) === P.lane) { const d = Math.hypot(s.x - B.dr.x, s.z - B.dr.z); if (d < bd) { bd = d; b = s; } } P.tg = b ? b.id : -1; return b; }
  return P.k === "air" || P.k === "pts" || P.k === "sur" || P.k === "front" ? null : ok(B.tg);
}
// 표적을 겨누고 있는 시간이 차면 아군 함대가 한꺼번에 쏜다
export function markAim(B, id, dt) {
  const P = B.pl && B.pl[B.ph.i]; if (!P || P.k !== "mark" || B.over) return; const t = B.S[B.ref[P.ref]]; if (!t || t.dead || t.warp > 0) return;
  P.on1 = id === t.id ? 1 : 0; P.m = clamp(P.m + (P.on1 ? dt : -dt * 0.35), 0, P.n); if (P.m >= P.n) salvo(B, t);
}
function salvo(B, t) {
  const L = B.S.filter((s) => !s.dead && !s.side && s.warp <= 0 && isCap(s) && dist(s, t) < 4200).sort((a, b) => dist(a, t) - dist(b, t)).slice(0, 14);
  L.forEach((s, i) => { const C = CL[s.k]; if (C.bm) { s.bT = C.bm.dur; s.bt = t.id; s.bdmg = 0.6; s.bc = 0; ev(B, { t: "beam", id: s.id, big: 1.3 }); } if (C.ms) for (let q = 0; q < 4; q++) { const d = dist(s, t) || 1, v = 520; B.M.push({ side: 0, x: s.x, y: s.y + 20, z: s.z, vx: (t.x - s.x) / d * v + (rnd(B) - 0.5) * 160, vy: 120 + q * 30, vz: (t.z - s.z) / d * v + (rnd(B) - 0.5) * 160, tgt: t.id, t: -i * 0.05, dmg: C.ms.dmg, dead: 0, src: s.id, id: B.nid++ }); } });
  const fl = t === B.tg && B.ph.i + 1 < B.sinkIdx ? 0.45 : 0.3; t.sh *= 0.15; t.shT = 0; t.hp = Math.max(t.hpM * fl, t.hp - t.hpM * (CNK[t.k] || 1) * 0.42); const f = t.fl >= 0 && B.F[t.fl]; if (f) f.shk = B.t + 16;
  B.pev.push({ t: "note", txt: `아군 ${L.length}척 일제 사격`, res: 1 }); ev(B, { t: "salvo", id: t.id });
}
function allySupport(B, P) {
  const id = P.ref ? B.ref[P.ref] : -1; if (id === undefined || id < 0) return;
  const t = B.S[id]; if (!t || t.dead) return;
  let n = 0; if (!B.hex) for (const f of B.F) { if (!f.mine || f.id === 0 || !fleetAlive(B, f)) continue; if (n++ >= 1) break; f.sup = B.t; f.ord = { k: "atk", tf: -1, tgt: id, src: "ai", t: B.t, then: null }; }
  P.sup = B.t;
}
const isCapOrSta = (s) => s.k === "sta" || CAPK.includes(s.k);
function spawnWave(B, sd, size, o = {}) {
  const sg = sd ? -1 : 1, list = WAVES[size] || WAVES.mid, flank = o.flank; let z = flank ? (rnd(B) < 0.5 ? 1 : -1) * 2800 : (rnd(B) - 0.5) * 2600;
  const x0 = o.far ? (sd ? 5300 : -5300) : flank ? 800 : (sd ? 4200 : -4200), x = flank ? x0 : warpAt(B, sd, x0), y0 = (rnd(B) - 0.5) * 500; let y = y0;
  if (!flank && !o.at) {   // 기지나 다른 배 위로 나오지 않게 가장 빈 자리를 고른다
    let bs = -1; const z0 = z; for (const dy of [0, 700, -700]) for (const dz of [0, 900, -900, 1800, -1800]) { const zz = clamp(z0 + dz, -2300, 2300); let m = 1300; for (const s of B.S) if (!s.dead && !(s.warp > 0) && isCapOrSta(s)) for (let i = -1; i <= 1; i++) m = Math.min(m, Math.hypot(s.x - x - i * sg * 260, s.y - y0 - dy, s.z - zz - i * 700) - s.r); m -= Math.abs(dz) * 0.06 + Math.abs(dy) * 0.12; if (m > bs) { bs = m; z = zz; y = y0 + dy; } }
  }
  const out = [];
  const q0 = o.at === "esc" && B.esc >= 0 ? B.S[B.esc] : null, qs = rnd(B) < 0.5 ? -1 : 1; if (o.at && (!q0 || q0.dead)) return out;
  list.forEach((tpl, i) => {
    const f = q0 ? mkFleet(B, sd, tpl.slice(), "적 추격 전대", clamp(q0.x + 1100, -5000, 5000), q0.y + 80, clamp(q0.z + qs * 1300, -3300, 3300), Math.atan2(-1100, -qs * 1300), 1) : mkFleet(B, sd, tpl.slice(), `${sd ? "적" : "아군"} ${size === "big" ? "대함대" : "증원"} ${i + 1}`, x + (i - 1) * sg * 260, y + (i % 2 ? 120 : -100), z + (i - 1) * 700, sd ? -PI / 2 : PI / 2, 1);
    f.mine = sd === 0 ? 1 : 0; f.rein = 1;
    for (const id of f.ships) { const s = B.S[id]; s.warp = (o.far ? 8 : 3) + (rnd(B) * 1.5) + i * 0.4; s.fwarp = s.warp; if (sd) { s.hp *= 1; } if (q0) { s.hnt = 1; for (const k of ["hp", "hpM", "sh", "shM"]) s[k] *= 0.5; } ev(B, { t: "warp", id, side: sd, far: o.far ? 1 : 0, in: 1, big: 1 }); }
    if (q0) f.ord = { k: "atk", tf: -1, tgt: q0.id, src: "run", t: B.t };
    if (flank) f.ord = { k: "atk", tf: -1, tgt: sd ? B.me.id : B.foeSta, src: "ai", t: B.t };
    out.push(f);
  });
  B.pwT[sd] += out.reduce((a, f) => a + f.ships.reduce((q, id) => q + (CAPK.includes(B.S[id].k) ? CL[B.S[id].k].pw : 0), 0), 0);
  return out;
}
// ── 행성 전황이 이 전장에 끼어든다 (modes/fleetwar.js 가 orbitStep 의 사건을 넘긴다) ──
export function zoneArrive(B, sd, n, from) { spawnWave(B, sd, n >= 5 ? "big" : "mid", { flank: sd && rnd(B) < 0.25 }); B.pev.push({ t: "arrive", sd, txt: `${sd ? "적" : "아군"} 증원 · ${from}에서 도착`, big: n >= 5 }); }
export function zoneLeave(B, sd, to) {   // 함대 하나가 뒤로 빠져 워프로 떠난다. 임무 표적 · 기함 · 지원 전대는 남는다
  const L = B.F.filter((f) => f.side === sd && f.id !== 0 && !f.ret && f.name !== FNAME[4] && fleetAlive(B, f) && f.ships.every((id) => { const s = B.S[id]; return s.dead || !s.tag && s.id !== B.foeFlag && s !== B.tg && s.warp <= 0; })); if (L.length < 3) return false;
  L.sort((a, b) => fleetHp(B, a) - fleetHp(B, b)); const f = L[0], p = fleetPos(B, f, _g); f.ret = B.t; f.ord = { k: "move", x: clamp(p.x + (sd ? 1 : -1) * (B.hex ? 800 : 2600), -5200, 5200), y: p.y, z: p.z, src: "ai", t: B.t };
  B.pev.push({ t: "note", txt: `${sd ? "적" : "아군"} 함대 퇴각 · ${to}`, sd: sd ? 0 : 1 }); return true;
}
function retreatTick(B) {
  for (const f of B.F) { if (!f.ret || f.out || B.t - f.ret < (B.hex ? 6 : 13)) continue; f.out = 1; for (const id of f.ships) { const s = B.S[id]; if (s.dead) continue; s.dead = 1; s.gone = 1; s.bT = 0; ev(B, { t: "warp", id, side: f.side }); } }
}
// ══ 적 주함: 두목 ══
//  주함은 다른 배보다 훨씬 튼튼하고, 시간이 지나거나 체력이 2/3 · 1/3 으로 깎일 때마다 재주를 부린다. 재주는 행성마다 다르고, 모두 끊는 방법이 있다
export const BOSSN = ["불볕호", "독안개호", "달그늘호", "붉은이빨호", "폭풍눈호", "고리지기호", "얼음왕호"];
const BKIT = [["rush", "blink"], ["fog", "wall"], ["swarm", "gate"], ["rams", "rush", "blink"], ["pull", "swarm", "heal"], ["wall", "heal", "rams"], ["blink", "gate", "fog", "pull"]];   // 행성마다 주함의 재주가 다르다 (첫째가 그 행성의 얼굴)
export const GMK = {
  rush: { n: "총돌격", T: 24, tip: "통신함을 치면 멈춘다", say: "c|다 같이 몰려온다! 통신함을 부수면 명령이 끊겨." },
  gate: { n: "워프 문", T: 60, tip: "문지기함 고리를 부숴라", say: "o|이중 고리를 단 배가 워프 문을 열고 있어요. 부술 때까지 계속 들어와요." },
  wall: { n: "철벽", T: 46, tip: "방패함 둘을 멈춰라", say: "o|주함에 공격이 안 통해요. 옆에 있는 방패함 두 척부터 멈춰 주세요." },
  fog: { n: "방해 안개", T: 30, tip: "교란함 가시를 부숴라", say: "o|안개 때문에 조준이 안 돼요. 가시 달린 교란함이 뿌리고 있어요." },
  blink: { n: "뒤로 돌기", T: 8, tip: "뒤쪽을 조심해라", say: "c|주함이 사라졌어. 뒤로 돌았나 봐, 뒤를 봐!" },
  swarm: { n: "전투기 떼", T: 26, tip: "전투기부터 떨궈라", say: "c|전투기가 쏟아져. 우리 기함으로 못 가게 막아!" },
  rams: { n: "들이받기", T: 40, tip: "뿔 달린 배를 막아라", say: "c|충각함이 들이받으러 온다! 닿기 전에 부숴!" },
  pull: { n: "끌어당기기", T: 20, tip: "주함 등의 파란 장치를 쏴라", say: "o|우리 배들이 주함으로 끌려가요! 주함 등의 푸른 장치를 쏴 주세요." },
  heal: { n: "주함 수리", T: 24, tip: "수리함 팔을 떼라", say: "o|수리함이 주함을 고치고 있어요. 먼저 떼어 내야 해요." },
};
function bossInit(B) {
  const core = B.spec.core, zi = B.spec.zi || 0, kit = BKIT[B.p], n = core ? kit.length : Math.min(kit.length, 1 + Math.round((B.spec.zr || 0) * 2.4)), f = B.S[B.foeFlag], k = core ? 1.9 : 1.35;
  for (const q of ["hp", "hpM", "sh", "shM"]) f[q] *= k;
  B.gm = { dmg: 1 }; B.bs = { kit: core ? kit.slice() : kit.map((_, i) => kit[(i + zi) % kit.length]).slice(0, n), i: 0, next: 48, cur: null, ph: 0, N: 0, name: B.spec.nat && B.spec.foe ? B.spec.foe.n.replace(" 함대", "") + " 기함" : BOSSN[B.p] };   // 나라 함대와 싸울 때는 그 함대의 기함
 
}
export const bossShip = (B) => { let g = null; for (const s of B.S) if (!s.dead && s.side === 1 && s.k === "flag" && (s.giant || !g)) g = s; return g; };
const foeRole = (B, r) => B.S.filter((s) => s.side === 1 && s.rl === r && !s.dead && s.wp.mod > 0);
function callNear(B, tpl, name, b, dx, dz) { const f = mkFleet(B, 1, tpl, name, b.x + dx, b.y + 60, b.z + dz, -PI / 2, 1); f.rein = 1; f.ln = laneAt(b.z); f.lo = dz * 0.4; f.ly = 60; f.lb = 300; for (const id of f.ships) { const s = B.S[id]; s.warp = 2.6 + rnd(B); s.fwarp = s.warp; ev(B, { t: "warp", id, side: 1 }); } return f; }
// 메인의 함대 보스: 한 번에 끝나지 않는다. 무너질 때마다 다시 일어나 더 거세지고 호위를 부른다
function bossCome(B, g) {
  const D = BOSS[B.spec.mb], k = [1.15, 1.2, 1.25, 1.35, 1.42][B.spec.mb]; for (const q of ["hp", "hpM", "sh", "shM"]) g[q] *= k; g.life = B.spec.mb > 2 ? 2 : 1; g.mb = 1; B.ref.boss = g.id; g.tag = "boss"; Object.assign(B.bs, { name: D.n, i: 0, ph: 0, cur: null, next: B.t + 40, kit: [["wall", "rush"], ["fog", "pull"], ["swarm", "gate"], ["blink", "rams", "heal"], ["rush", "gate", "wall", "pull", "swarm"]][B.spec.mb], life: g.life, rage: 0 }); B.pl.at(-1).ref = "boss"; B.pev.push({ t: "boss", n: D.n, l: D.l[0], id: g.id });
}
function bossRise(B, b) {
  const bs = B.bs, D = BOSS[B.spec.mb]; b.life--; bs.life = b.life; bs.rage++; b.hp = b.hpM * 0.72; b.sh = b.shM * 0.6; b.bT = 0; if (bs.cur) gmStop(B, bs.cur, 0); bs.ph = 0; bs.next = B.t + 7; B.rgK = 1 + 0.16 * bs.rage; for (const k of ["tur", "gen", "eng"]) if (b.wp[k] !== undefined) b.wp[k] = Math.max(b.wp[k], Math.ceil((WPN[b.k] ? WPN[b.k][{ tur: 0, eng: 1, gen: 2 }[k]] : 1) * 0.6));
  callNear(B, B.spec.mb > 1 ? ["cru", "des", "des"] : ["des", "des"], "호위 전대", b, -200, rnd(B) < 0.5 ? 900 : -900); B.pev.push({ t: "boss", n: D.n, l: D.l[bs.rage === 1 ? 1 : 0], id: b.id, re: bs.rage }); ev(B, { t: "rise", id: b.id });
}
function gmStart(B, k, b) {
  const G = GMK[k], bs = B.bs; bs.cur = { k, t: 0, T: G.T, ids: [], w: 0 }; bs.N++; const c = bs.cur;
  B.pev.push({ t: "alert", sd: 1, txt: `${bs.name} · ${G.n}`, delay: 0, big: true }); say(B, G.say);
  if (k === "rush") { if (!foeRole(B, "com").length) c.ids = callNear(B, ["cru:com", "des"], "지휘 전대", b, 500, 700).ships.slice(0, 1); else c.ids = foeRole(B, "com").map((s) => s.id); }
  else if (k === "gate") c.ids = callNear(B, ["cru:gat", "des", "des"], "문지기 전대", b, 300, rnd(B) < 0.5 ? 1500 : -1500).ships.slice(0, 1);
  else if (k === "wall") c.ids = [...callNear(B, ["cru:shd"], "방벽 전대", b, -300, 620).ships, ...callNear(B, ["cru:shd"], "방벽 전대", b, -300, -620).ships];
  else if (k === "fog") { c.ids = foeRole(B, "ew").map((s) => s.id); if (!c.ids.length) c.ids = callNear(B, ["cru:ew", "des"], "교란 전대", b, 400, 800).ships.slice(0, 1); }
  else if (k === "heal") { c.ids = foeRole(B, "rep").map((s) => s.id); if (!c.ids.length) c.ids = callNear(B, ["cru:rep", "des"], "수리 전대", b, 500, 600).ships.slice(0, 1); }
  else if (k === "rams") { const f = callNear(B, ["des:ram", "des:ram", "des:ram", "des:ram"].slice(0, 3 + (B.p > 4 ? 1 : 0)), "돌격 전대", b, -500, 0); c.ids = f.ships.slice(); }
  else if (k === "swarm") { let n = 0; for (const s of B.S) if (n < 34 && !s.dead && s.side === 1 && s.warp <= 0 && (s === b || s.k === "car")) { const q = s === b ? 18 : 8; launch(B, s, q); n += q; } B.raid[1] = { id: B.me.id, end: B.t + 26 }; }
  else if (k === "blink") { const f = B.F[b.fl], sg = rnd(B) < 0.5 ? 1 : -1; c.back = f.ord; if (B.hex) f.cell = undefined; for (const id of f.ships) { const s = B.S[id]; if (s.dead) continue; ev(B, { t: "warp", id, side: 1 }); s.x = -1500 + s.slot[2] * 0.6; s.z = sg * 1900 + s.slot[0] * 0.8; s.y = b.y + s.slot[1]; s.yaw = sg > 0 ? PI * 0.8 : PI * 0.2; s.warp = 4 + (id & 3) * 0.4; s.fwarp = s.wt = s.warp; s.jw = 1; s.sp = 0; } }
}
function gmStop(B, c, broke) { B.gm.dmg = 1; for (const s of B.S) { if (s.vb) s.vb = 0; if (s.hid > 1) s.hid = 0; } if (broke) { B.gmk = (B.gmk || 0) + 1; B.pev.push({ t: "note", txt: `${GMK[c.k].n} 저지`, sd: 0, res: 1 }); for (const L of B.fr) L.b += 0.12; } B.bs.cur = null; B.bs.next = B.t + Math.max(16, (B.spec.core ? 26 : 38) - B.p * 1.2) / B.K.agg; }
function bossTick(B, dt) {
  const bs = B.bs, b = bs && bossShip(B); if (B.spec.mb >= 0 && !(b && b.mb)) return; if (!b) { if (bs && bs.cur) gmStop(B, bs.cur, 0); return; }
  const h = (b.hp + b.sh) / (b.hpM + b.shM), c = bs.cur; bs.hp = h; bs.id = b.id;
  if (!c) {
    const q = h < 0.34 ? 2 : h < 0.67 ? 1 : 0;   // 체력 고비마다 바로 다음 재주
    if (b.warp <= 0 && (B.t > bs.next || q > bs.ph && B.t > 20)) { if (q > bs.ph) bs.ph = q; gmStart(B, bs.kit[bs.i++ % bs.kit.length], b); }
    return;
  }
  c.t += dt; const ok = (id) => { const s = B.S[id]; return s && !s.dead && s.wp.mod > 0; }, live = c.ids.filter(ok); let end = c.t >= c.T, broke = false;
  if (c.ids.length && !live.length && c.k !== "rams") broke = true;
  if (c.k === "rush") { B.gm.dmg = 1.28; for (const s of B.S) if (s.side === 1 && !s.dead) s.vb = 1.6; }
  else if (c.k === "gate") { const g = B.S[live[0]]; if (g && g.warp <= 0 && (c.w += dt) > 13) { c.w = 0; if (B.S.filter((s) => !s.dead && s.side === 1).length < 34) { const f = callNear(B, foeMix(B, rnd(B) < 0.5 ? ["cru", "des", "des"] : ["des", "des", "des"]), "문 너머 함대", g, -200, 0); f.lb = 200; } } }
  else if (c.k === "wall") b.cov = Math.min(b.cov, 0.12);
  else if (c.k === "fog") { for (const s of B.S) if (s.side === 1 && !s.dead) s.hid = 2; B.rk[0] = 0.62; }
  else if (c.k === "heal") { b.hp = Math.min(b.hpM, b.hp + b.hpM * 0.007 * dt); if (B.S[live[0]]) B.S[live[0]].fixT = b.id; }
  else if (c.k === "rams") { if (!c.ids.some((id) => !B.S[id].dead)) broke = true; }
  else if (c.k === "pull") { if (c.g0 === undefined) c.g0 = b.wp.gen; if (b.wp.gen < c.g0 || b.wp.gen <= 0 && c.t > 10) broke = true; for (const s of B.S) if (s.side === 0 && !s.dead && s.warp <= 0 && s.k !== "sta") { const d = Math.hypot(b.x - s.x, b.z - s.z) || 1; if (d > 900) { s.x += (b.x - s.x) / d * 52 * dt * (s.me ? 0.5 : 1); s.z += (b.z - s.z) / d * 52 * dt * (s.me ? 0.5 : 1); } s.vb = 0.6; } }
  if (broke || end) gmStop(B, c, broke);
}
// 충각함: 가까운 우리 대형함으로 속도를 올려 달려들고, 닿으면 함께 크게 다친다. 뿔이 부러지면 보통 배가 된다
function ramTick(B, dt) {
  for (const s of B.S) {
    if (s.rl !== "ram" || s.dead || s.warp > 0 || s.wp.mod <= 0) continue; if ((s.rmT = (s.rmT ?? 7 + rnd(B) * 9) - dt) > 0) continue;
    let t = B.S[s.rmId]; if (!t || t.dead || t.side) { let bd = 3400; t = null; for (const e of B.S) if (!e.dead && e.side === 0 && e.warp <= 0 && isCap(e)) { const d = dist(e, s) * (e.me ? 1.5 : 1); if (d < bd) { bd = d; t = e; } } s.rmId = t ? t.id : -1; if (!t) { s.rmT = 4; continue; } }
    steer(s, t.x, t.y, t.z, CL.des.v * 2.3, dt, 1.6); s.thr = 1.4;
    if (dist(s, t) < (s.r + t.r) * 1.1 + 90) { s.wp.mod = 0; ev(B, { t: "mod", id: s.id, by: 0 }); ev(B, { t: "mhit", x: (s.x + t.x) / 2, y: (s.y + t.y) / 2, z: (s.z + t.z) / 2, id: t.id, side: 1 }); ram(B, t.id, t.me ? 0.05 : 0.22, !t.me); ram(B, s.id, 0.5); }
  }
}
// 상황 통신: "c|…" 편대장 · "o|…" 관제. 같은 말은 한 전투에 한 번만
const say = (B, t) => {
  const M = B.sayS || (B.sayS = {}); if (M[t]) return; M[t] = 1; const [c, x] = t.split("|"), id = c === "c" ? (WHO === "서하린" ? "baek" : "harin") : "", f = id && B.cd && B.cd.includes(id) ? B.F[B.cd.indexOf(id) + 1] : null;
  B.cmL = B.cmR || 0; B.pev.push({ t: "com", id, f: f && fleetAlive(B, f) ? f.id : -1, fl: f ? f.name : id ? "편대장" : FH.OPER.fl, n: id ? FH.heroById(id).n : FH.OPER.n, txt: x });
};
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
      const f = mkFleet(B, 1, ["flag", "cru", "cru", "des"], B.spec.mb >= 0 ? "보스 함대" : "거대 기함 함대", warpAt(B, 1, 5300) + (B.hex ? 0 : 500), 100, (rnd(B) - 0.5) * 1800, -PI / 2, 1);
      for (const id of f.ships) { const s = B.S[id]; s.warp = 9 + (id & 3) * 0.4; s.fwarp = s.warp; ev(B, { t: "warp", id, side: 1, far: 1, in: 1, big: 1 }); }
      const g = B.S[f.lead]; g.hp *= 1.6; g.hpM *= 1.6; g.sh *= 1.4; g.shM *= 1.4; g.giant = 1; B.pwT[1] += 14; if (B.spec.mb >= 0) bossCome(B, g); else B.pev.push({ t: "arrive", sd: 1, txt: "거대 기함 출현", giant: 1, id: g.id });
      continue;
    }
    const sd = q.sd, K = B.K;
    spawnWave(B, sd, q.size, q);
    B.pev.push({ t: "arrive", sd, txt: q.at ? "적 추격 전대 도착" : sd ? (q.size === "big" ? "적 대함대 도착" : "적 증원 도착") : "아군 증원 도착", big: q.size === "big" });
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
    case "mod": { const s = B.S[B.ref[P.ref]]; return !s || s.dead || s.wp.mod <= 0 ? 1 : 0; }
    case "sink": { const s = B.S[B.ref[P.ref]]; return !s && P.ref === "boss" ? 0 : !s || s.dead ? 1 : 0; }
    case "mark": { const s = B.S[B.ref[P.ref]]; return !s || s.dead ? P.n : P.m; }
    case "lane": return B.fr[P.lane].st === 1 ? 100 : clamp((B.fr[P.lane].v - P.v0) / Math.max(0.05, P.v1 - P.v0) * 100, 0, 100);
    case "flee": { const s = B.S[B.ref[P.ref]]; return !s || s.dead && !s.gone || s.wp.eng <= 0 ? 1 : 0; }
    case "grd": case "esc": { const c = B.S[B.esc]; return c && !c.dead ? Math.min(P.n, B.t - P.t0) : 0; }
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
  if (P.k === "grd") biteTick(B, dt * (B.need ? BIT2 : 1));
  if (P.k === "sur" && B.need) for (const L of B.fr) if (L.st !== -1) L.v = Math.max(-1, L.v - dt * PSH * (1 + 0.05 * B.tr) * (0.6 + (B.t - P.t0) / 150));   /* 가만히 두면 밀린다: 급한 줄을 돌며 막아야 버틴다 */
  if (P.k === "grd" && !done) { const c = B.S[B.esc]; if (!c || c.dead) { done = true; failed = !!c; } }
  if (!done) return;
  for (const e of (failed ? P.no : P.ok) || []) fx(B, e);
  phEnd(B, P, failed);
  P.res = !failed; if (!failed) B.bp = (B.bp || 0) + BPM * BPK; for (const L of B.fr) L.v = clamp(L.v + (failed ? -0.1 : 0.06), -0.99, 0.99);
  B.pev.push({ t: "phdone", i: B.ph.i, ok: !failed, tl: P.tl || 0 });
  B.br[P.ref || P.k] = failed ? 0 : 1;
  if (failed && (P.must || B.need && B.pl.filter((q) => q.res === false).length > B.pl.length - B.need)) { B.over = { win: false, why: "obj" }; return; }
  if (B.ph.i + 1 >= B.pl.length) { B.over = { win: true, why: "plot" }; B.ph.i = B.pl.length; return; }
  startPhase(B, B.ph.i + 1);
}
// 전술 목표의 뒤끝: 지켜 낸 배는 힘을 되찾고, 물러난 전대는 워프로 빠지고, 놓친 배는 떠난다
function phEnd(B, P, failed) {
  if (P.k === "grd") { const c = B.S[B.esc]; B.raid[1] = null; for (const s of B.S) if (s.hnt) { s.hnt = 0; const f = B.F[s.fl]; if (f && f.ord && f.ord.src === "run") f.ord = null; } if (c && !c.dead) { c.tag = ""; c.sh = c.shM; const f = B.F[c.fl]; if (P.back) f.ret = B.t; for (const id of f.ships) { const s = B.S[id]; if (!s.dead) s.hp = Math.min(s.hpM, s.hp + s.hpM * 0.25); } } if (failed) { B.pev.push({ t: "note", txt: "지키던 배를 잃었다", sd: 1 }); for (const L of B.fr) L.b -= 0.15; } B.esc = -1; }
  else if (P.k === "flee") { const s = B.S[B.ref[P.ref]], f = s && B.F[s.fl]; if (f) { f.run = 0; if (failed) { f.ret = B.t - 20; retreatTick(B); } else f.ord = null; } }
  else if (P.k === "lane") { const L = B.fr[P.lane]; if (failed) L.b -= 0.25; else for (const q of B.fr) if (q !== L) q.b += 0.25; }
}
// 마일스톤(25/50/75/100%) · 주포 충전 점수
// ── 행성 환경 ──
function wxTick(B, dt) {
  const W = WX[B.p], w = B.wx || (B.wx = { on: 0, t: 0, nt: W.T0, k: 0, p: B.p }), safe = B.up.wx;
  if (B.p === 4 || B.p === 6) { const v = [wxSpd(B, 0), wxSpd(B, 1)]; for (const s of B.S) s.wv = v[s.side]; for (const f of B.FI) f.wv = v[f.side]; }
  if (!w.on) {
    w.k = Math.max(0, w.k - dt / 2.5); if (B.t < w.nt) return;
    w.on = 1; w.t = 0; w.s = 0; w.nt = B.t + W.C; B.pev.push({ t: "alert", sd: B.p === 2 ? 0 : 1, txt: W.n, delay: 0, big: false }); say(B, W.say);
    if (B.p === 5 && B.R) {   // 고리 파편: 가까운 바위들을 전장 안으로 던진다
      const L = B.R.filter((r) => !r.dead && r.r < 420).sort((a, b) => Math.hypot(b.x, b.y, b.z) - Math.hypot(a.x, a.y, a.z)).slice(0, 12); for (const r of L) { const E = B.S.filter((s) => !s.dead && !s.warp && s.k !== "sta" && (!safe || s.side)); if (!E.length) break; const e = E[(rnd(B) * E.length) | 0], X = e.x - r.x, Y = e.y - r.y, Z = e.z - r.z, d = Math.hypot(X, Y, Z) || 1, v = 190 + rnd(B) * 110; r.on = 1; r.vx = X / d * v; r.vy = Y / d * v; r.vz = Z / d * v; r.wx = rnd(B) - 0.5; r.wy = rnd(B) - 0.5; }
    }
  }
  w.t += dt; w.k = Math.min(1, w.k + dt / 2.5); if (w.t >= W.D) { w.on = 0; return; }
  if (B.p === 2) { if ((w.s -= dt) <= 0) { w.s = 0.9; const E = B.S.filter((s) => s.side === 1 && !s.dead && !s.warp && isCap(s)); if (E.length) { const e = E[(rnd(B) * E.length) | 0]; for (let i = 0; i < (safe ? 6 : 3); i++) B.M.push({ side: 0, x: e.x - 900 + (rnd(B) - 0.5) * 700, y: -2600, z: e.z + (rnd(B) - 0.5) * 700, vx: 60, vy: 420, vz: 0, tgt: e.id, t: 0, dmg: CL.cru.ms.dmg * 1.6, dead: 0, src: 0, id: B.nid++ }); } } return; }
  for (const s of B.S) {
    if (s.dead || s.warp > 0 || s.k === "sta" || safe && !s.side) continue;
    if (B.p === 0) { s.sh *= Math.exp(-dt * 0.5); s.shT = 0; }
    else if (B.p === 1) { if (s.sh > s.shM * 0.04) s.sh -= s.shM * 0.022 * dt; else if (s.hp > s.hpM * 0.12) s.hp -= s.hpM * 0.0045 * dt; s.shT = 0; }
    else if (B.p === 4) s.y -= 46 * dt * w.k;
  }
}
// 환경에 따른 함포 명중 · 속도 배율
const wxAim = (B, sd) => (B.wx && B.wx.on && B.p === 3 && !(B.up.wx && !sd) ? 0.55 : 1);
const wxSpd = (B, sd) => { const w = B.wx; if (!w || !w.k) return 1; return B.p === 6 && !(B.up.wx && sd) ? 1 + 0.6 * w.k : B.p === 4 && !(B.up.wx && !sd) ? 1 - 0.35 * w.k : 1; };
function mileTick(B) {
  const pr = progress(B), m = Math.floor(pr * 4 + 1e-6);
  if (m > B.ph.ms) { B.ph.ms = m; B.pev.push({ t: "ms", v: m * 25 }); if (m === 1 || m === 2) { B.cn.cred = Math.min(B.cn.max, B.cn.cred + 1); if (!B.cn.lock) B.pev.push({ t: "note", txt: "기함 주포 충전 가능" }); } }
}
// ── 플레이어 활약 (modes/fleetwar.js 가 부른다) ──
export function weakHit(B, id, kind) {
  const s = B.S[id]; if (!s || s.dead || !s.wp || s.wp[kind] <= 0) return false;
  s.wp[kind]--; B.wk[kind] = (B.wk[kind] || 0) + 1; laneBoost(B, s.z, kind === "brg" ? 0.35 : 0.22);
  const hull = (f) => { s.hp -= s.hpM * f; if (s.hp <= 0) kill(B, s, B.me); };
  if (kind === "tur") { s.tuk = Math.max(0.15, s.tuk * 0.72); hull(0.025); }
  else if (kind === "mod") { s.wp.mod = 1; modBreak(B, s, 1); hull(0.08); }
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
  if (c.mark >= 2.2) { const from = cannonSrc(B); c.st = "charge"; c.t = 0; c.dur = 6 - (c.fast || 0) * 0.5; c.tgt = id; c.from = from.id; c.cred--; c.used++; c.mark = 0; ev(B, { t: "cn", st: "charge", id }); B.pev.push({ t: "cn", st: "charge" }); }
}
// 지휘만 할 때: 배가 아니라 자리를 겨눈다. 떨어진 곳을 중심으로 범위 안의 적이 모두 휩쓸린다
export const BLASTR = 1000;
export function cannonAt(B, x, z) { const c = B.cn; if (!cannonReady(B)) return false; const from = cannonSrc(B); c.st = "charge"; c.t = 0; c.dur = 4.5 - (c.fast || 0) * 0.5; c.pt = { x, y: 0, z }; c.hit = 0; c.tgt = -1; c.from = from.id; c.cred--; c.used++; ev(B, { t: "cn", st: "charge", id: -1 }); B.pev.push({ t: "cn", st: "charge" }); return true; }
function blastAt(B, x, z) {
  ev(B, { t: "blast", x, y: 0, z, r: BLASTR });
  for (const e of B.S) {
    if (e.dead || !e.side || e.warp > 0) continue; const d = Math.hypot(e.x - x, e.z - z) - e.r * 0.5; if (d > BLASTR) continue; const k = 1 - 0.65 * clamp(d / BLASTR, 0, 1) ** 2, per = (e.hpM + e.shM) * (CNK[e.k] || 1) * 0.9 * k, a = Math.min(e.sh, per), floor = e === B.tg && B.ph.i < B.sinkIdx ? e.hpM * 0.1 : 0;
    e.sh -= a; e.shT = 0; e.hp = Math.max(floor, e.hp - (per - a)); if (e.hp <= 0) kill(B, e, B.me);
  }
  for (const f of B.FI) if (!f.dead && f.side && Math.hypot(f.x - x, f.z - z) < BLASTR) hurtFi(B, f, 1e4);
  for (const f of B.F) if (f.side && fleetAlive(B, f)) { const L = fleetLead(B, f); if (L && Math.hypot(L.x - x, L.z - z) < BLASTR) f.shk = B.t + 14; }   // 휩쓸린 전대는 한동안 줄이 흩어진다
}
const CNK = { flag: 0.5, sta: 0.4, bat: 0.6, car: 0.65, cru: 0.9 };   // 기함 주포 한 발이 깎는 몫: 큰 함선은 한 발로 가라앉지 않는다
function cannonTick(B, dt) {
  const c = B.cn; if (!c) return;
  if (c.cd > 0) c.cd -= dt;
  if (c.st === "idle") return;
  const from = B.S[c.from], tg = B.S[c.tgt];
  if (c.pt) {
    if (!from || from.dead) { if (c.st === "charge") c.cred++; c.pt = null; c.st = "idle"; c.cd = 10; return; } c.t += dt;
    if (c.st === "charge") { if (c.t >= c.dur) { c.st = "fire"; c.t = 0; c.dur = 2.2; B.pev.push({ t: "cn", st: "fire" }); } }
    else { const dx = c.pt.x - from.x, dy = c.pt.y - from.y, dz = c.pt.z - from.z, d = Math.hypot(dx, dy, dz) || 1; c.dx = dx / d; c.dy = dy / d; c.dz = dz / d; c.len = d; if (!c.hit && c.t > 0.6) { c.hit = 1; blastAt(B, c.pt.x, c.pt.z); } if (c.t >= c.dur) { c.st = "idle"; c.cd = 45; c.pt = null; } }
    return;
  }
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
      if (i >= 3) return; const e = h.e, total = (e.hpM + e.shM) * (e === tg ? CNK[e.k] || 1 : 0.5) / Math.pow(i + 1, 0.4);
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

// ── 지휘만 할 때 ── 드론 대신 함대가 임무를 해 나간다: 집중 표적 가까이에 우리 함선이 있으면 부위를 하나씩 부수고, 신호점도 함대가 지난다
const CMDK = 1.23;
export function setFocus(B, id) { const s = B.S[id]; B.focus = s && !s.dead && s.side === 1 && s.id !== B.focus ? id : -1; return B.focus; }
function helmTick(B, dt) {
  const t = B.focus >= 0 ? B.S[B.focus] : null; if (t && t.dead) B.focus = -1;
  if ((B.hmT = (B.hmT ?? 6) - dt) > 0) return; B.hmT = 7;
  const P = B.pl && B.pl[B.ph.i], n = (s, r) => { let k = 0; for (const a of B.S) if (!a.dead && !a.side && isCap(a) && !(a.warp > 0) && dist(a, s) < r) k++; return k; };
  if (P && P.k === "pts") visitPoint(B);
  if (t && !t.dead && !(t.warp > 0) && t.k !== "sta" && n(t, 2200) > 1) for (const k of P && P.k === "eng" ? ["eng"] : P && P.k === "gen" ? ["gen"] : ["tur", "gen", "eng", "brg"]) if (weakHit(B, t.id, k)) break;
}
// ══ 통신 ══ B.cd[i] 가 전대 i + 1 (전함 · 순양 · 항모)을 맡는다. B.rt 전투 시간이 실제 시간보다 몇 배 빠른가
let WHO = ""; export const setWho = (n) => { WHO = n || ""; }, whoC = () => (WHO === "서하린" ? "baek" : "harin");   // 내가 고른 파일럿은 지휘관으로 나오지 않는다
export function commsTick(B, dt) {
  if (!B.cd || B.over) return; const rt = B.cmd ? B.rt || 3 : 1, R = (B.cmR = (B.cmR || 0) + dt / rt); if (R < (B.cmN || 2.5)) return; B.cmN = R + 0.5;
  const M = B.cmS || (B.cmS = {}), gap = R - (B.cmL ?? -99), live = (f) => f && !f.side && !f.ret && fleetAlive(B, f), seat = (f) => (f && f.id > 0 && f.id < 4 && f.name === FNAME[f.id] ? B.cd[f.id - 1] : null), on = [1, 2, 3].filter((i) => live(B.F[i])), say = (k, id, v, cd, key) => { const T = FH.TALK[k], L = T[id] ?? T[""] ?? null; if (!L) return false; const kk = key || k; if (R < (M[kk] ?? -1)) return false; M[kk] = R + cd; return out(id && T[id] ? id : "", L, v); };
  const out = (id, tx, v) => { const f = id ? B.F[B.cd.indexOf(id) + 1] : null; B.cmL = R; B.pev.push({ t: "com", id, f: f ? f.id : v && v.fid !== undefined ? v.fid : -1, fl: f ? f.name : FH.OPER.fl, n: id ? FH.heroById(id).n : FH.OPER.n, txt: tx.replace(/\{(\w)\}/g, (_, c) => (v && v[c]) || "") }); return true; };
  const any = () => { if (!on.length) return ""; B.cmI = ((B.cmI ?? (B.seed >>> 3) % 3) + 1) % on.length; return B.cd[on[B.cmI] - 1]; };
  if (!B.cmO) { B.cmO = 1; say("o" + B.fm[0].form, any(), {}, 1e9); return; }
  if (gap < 5) return;
  const P = B.fp; if (B.cmd && P && P.at - B.t > 12 && B.cmP !== P) { B.cmP = P; const t = B.F[P.t], s = seat(t); const U = B.cmQ || (B.cmQ = {}), k = P.k + s; U[k] = (U[k] | 0) + 1; say(P.k, s && U[k] % 2 ? s : "", { t: t.name, e: B.F[P.f].name, fid: t.id }, 0); return; }
  if (B.cmd) for (const f of B.F) if (f.side && B.t < (f.brk || 0) - 12 && fleetAlive(B, f) && say("brk", any(), { e: f.name }, 24)) return;
  for (const i of [1, 2, 3]) if (!fleetAlive(B, B.F[i]) && !M["x" + i] && !B.F[i].ret) { M["x" + i] = 1; if (say("lost", any(), { t: B.F[i].name }, 1e9, "l" + i)) return; }
  if (gap < 11) return;
  const ed = FF.edgeOf(B.fm[0].form, B.fm[1].form), w = Object.keys(FF.BEATS).find((k) => FF.BEATS[k] === B.fm[1].form), pr = power(B, 0) / Math.max(1, power(B, 1));
  if (B.cmd) {
    if (ed < 0 && B.t > B.fm[0].re && say("fbad", any(), { f: FH.FORMR[w] }, 50)) return;
    for (const i of on) { const f = B.F[i], s = seat(f); if (!s || f.od === "rst") continue; if ((f.ft || 0) > 0.72 && say("tired", s, {}, 45, "t" + i)) return; if (f.exp === 2 && f.eng && B.fm[0].form !== "str" && say("back", s, {}, 50, "b" + i)) return; if (f.iso && say("iso", s, {}, 60, "i" + i)) return; }
  } else {
    if (ed < 0 && say("dbad", any(), {}, 120)) return; const lo = B.fr.findIndex((L) => L.v < -0.35 && L.st !== -1); if (lo >= 0 && say("lz", any(), { l: LANEN[lo] }, 40)) return;
  }
  if (!B.cmd && B.mvN) { const q = B.mvN; B.mvN = null; if (B.t - q.t < 6 && live(B.F[q.f]) && say("m" + q.k, seat(B.F[q.f]) || any(), {}, 45, "mv")) return; }
  if (cannonReady(B) && say("gun", any(), {}, 75)) return;
  if (gap < 19) return;
  if (B.t > 60 && pr > 1.6 && say("win", any(), {}, 90)) return; if (B.t > 60 && pr < 0.62 && say("lose", any(), {}, 70)) return;
  if (!B.cmd) { const hi = B.fr.findIndex((L) => L.v > 0.6); if (hi >= 0 && say("lw", any(), { l: LANEN[hi] }, 80)) return; }
  if (ed > 0 && say("fgood", any(), {}, 150)) return;
  const id = any(); if (!id) return; const C = FH.CHAT[id][B.cmd ? "c" : "d"], u = B.cmU || (B.cmU = {}), n = (u[id] = (u[id] ?? (B.seed >>> 5) % C.length) + 1); if (n - ((B.seed >>> 5) % C.length) <= C.length) out(id, C[n % C.length]); else B.cmL = R;
}
// ══ 지휘 ══
//  전대마다 내리는 명령: g 화력 · d 받는 피해 · v 속도 · ft 지치는 빠르기
export const ODR = {
  atk: { n: "돌격", ic: "▲", tip: "붙어서 몰아친다. 맞으면 더 아프다", g: 0.25, d: 0.16, v: 0.15, ft: 1.5 },
  def: { n: "사수", ic: "■", tip: "자리를 지키고 버틴다", g: -0.1, d: -0.27, v: 0, ft: 0.7 },
  flk: { n: "우회", ic: "↗", tip: "적의 옆과 뒤로 돌아간다", g: 0.05, d: 0.08, v: 0.3, ft: 1.1 },
  rst: { n: "재정비", ic: "↓", tip: "뒤로 빠져 쉬면서 고친다", g: -0.4, d: -0.05, v: 0.25, ft: 0 },
};
//  적의 작전: 미리 드러나고, at 이 되면 맞는 명령을 내렸는지로 갈린다
export const PLANS = {
  chg: { n: "돌격", s: (a, b) => `적 ${a}, ${b} 쪽으로 돌격 준비`, tip: "노려진 전대에 사수를 내리면 막아 낸다", ok: "적의 돌격을 막아 냈다", no: "돌격에 뚫렸다" },
  flk: { n: "우회", s: (a, b) => `적 ${a}, ${b}의 뒤로 돌아간다`, tip: "돌아가는 적을 표적으로 돌격하면 끊긴다", ok: "돌아가던 적을 끊었다", no: "뒤를 내줬다" },
  foc: { n: "집중 포화", s: (a, b) => `적의 포가 ${b}에 모인다`, tip: "노려진 전대를 재정비로 빼면 헛방이 된다", ok: "적의 포화가 빗나갔다", no: "포화를 그대로 맞았다" },
};
// 명령을 내린다. 같은 명령을 다시 내리면 거둔다
export function odr(B, f, k) { if (!ODR[k] || f.side || !fleetAlive(B, f)) return ""; f.od = f.od === k ? "" : k; f.odT = 0; f.man = 0; if (f.od !== "atk" && f.od !== "flk") f.tf = -1; if (k === "def" && f.od) { const L = fleetLead(B, f), c = FF.hexAt(L.x, L.z); if (c !== f.cell && hexFree(B, 0, c, f)) setCell(B, f, c, false); } return f.od; }
export function aimAt(B, f, id) { const t = B.F[id]; if (!t || !t.side || f.side) return false; f.tf = id; if (f.od !== "flk") f.od = "atk"; f.odT = 0; f.man = 0; return true; }
// 싸울수록 지친다. 떨어져 있으면 풀리고, 재정비하면 빨리 풀리며 배도 고쳐진다 (0.5초마다)
function tireOf(B, f, o) {
  const r = f.od === "rst"; f.ft = clamp((f.ft || 0) + 0.5 * (f.eng && !r ? (o ? o.ft : 1) * (f.side ? 0.6 : 1) / 170 : r ? -1 / 30 : -1 / 75), 0, 1);
  if (r && !f.eng) for (const id of f.ships) { const s = B.S[id]; if (!s.dead) { s.sh = Math.min(s.shM, s.sh + s.shM * 0.009); if (s.hp < s.hpM * 0.85) s.hp += s.hpM * 0.0016; } }
  if (r && f.ft <= 0.02 && !(B.fp && B.fp.t === f.id)) { f.od = ""; B.pev.push({ t: "note", txt: `${f.name} · 재정비 끝`, sd: 0 }); }
}
const nearFoe = (B, f, L) => { let b = null, bd = 1e9; for (const q of B.F) if (q.side !== f.side && !q.ret && fleetAlive(B, q)) { const l = fleetLead(B, q); if (!l || l.warp > 0) continue; const d = dist(l, L); if (d < bd) { bd = d; b = q; } } return b; };
export const tgtOf = (B, f) => { const t = f.tf >= 0 ? B.F[f.tf] : null; if (t && fleetAlive(B, t) && !t.ret) return t; f.tf = -1; const e = B.focus >= 0 ? B.S[B.focus] : null; if (e && !e.dead && e.fl >= 0) return B.F[e.fl]; const L = fleetLead(B, f); return L ? nearFoe(B, f, L) : null; };
// 명령대로 다음 구역을 고른다
function odStep(B, f, L) {
  if (f.od === "def" || B.t < (f.odT || 0)) return; f.odT = B.t + 7; const g = f.od === "rst" ? null : tgtOf(B, f), t = g && fleetLead(B, g); if (!t && f.od !== "rst") return; const c0 = f.cell; let b = c0, bs = -1e9;
  for (let c = 0; c < FF.HEXN; c++) {
    if (FF.hexDist(c, c0) > 2.1 * FF.HEXD || !hexFree(B, f.side, c, f)) continue; const H = FF.HX[c], T = terrHex(B, c); let near = 1e9; for (const q of B.F) if (q.side !== f.side && fleetAlive(B, q)) { const l = fleetLead(B, q); if (l) near = Math.min(near, Math.hypot(l.x - H.x, l.z - H.z)); }
    let s = (T ? (T.g + T.d) * 2 + T.h * 150 : 0) + (c === c0 ? 0.3 : 0) - (near < 700 ? 1.5 : 0);
    if (f.od === "rst") s += Math.min(near, 3000) / 500 - Math.max(0, H.x) / 1500; else { const d = Math.hypot(H.x - t.x, H.z - t.z); s -= Math.abs(d - (backF(B, f) ? 2200 : f.od === "atk" ? 1050 : 1350)) / 400; if (f.od === "flk" && d < 3200) s += [0, 1.8, 3.2][FF.sideOf(t.yaw, H.x - t.x, H.z - t.z)]; }
    if (s > bs) { bs = s; b = c; }
  }
  if (b !== c0) setCell(B, f, b, false);
}
// 적의 작전: 준비하는 동안 판에 드러난다. 맞게 받아치면 적이, 놓치면 우리 전대가 무너진다
function planTick(B, dt) {
  const P = B.fp, live = (f) => f && !f.ret && fleetAlive(B, f);
  if (P) {
    const f = B.F[P.f], t = B.F[P.t]; if (!live(f) || !live(t)) { B.fp = null; B.fpT = 14; return; }
    if (P.k === "chg" && !P.go && B.t > P.at - 14) { P.go = 1; planCell(B, f, fleetLead(B, t), 0); }
    if (B.t < P.at) return; const D = PLANS[P.k], ok = P.k === "chg" ? t.od === "def" : P.k === "foc" ? t.od === "rst" : B.F.some((q) => !q.side && live(q) && q.od === "atk" && tgtOf(B, q) === f);
    (ok ? f : t).brk = B.t + (ok ? 24 : 22); if (ok) B.plk = (B.plk || 0) + 1; else B.plm = (B.plm || 0) + 1; if (!ok && P.k !== "flk") for (const id of t.ships) { const s = B.S[id]; if (!s.dead) s.sh *= 0.5; }
    B.pev.push({ t: "note", txt: ok ? `${D.ok} · 적 ${f.name} 흔들린다` : `${t.name} · ${D.no}`, sd: ok ? 0 : 1, res: ok ? 1 : 0, plan: 1 }); f.man = B.t + 12; B.fp = null; B.fpT = (30 + rnd(B) * 18) * (1.3 - 0.06 * B.p) / B.K.agg; return;
  }
  if ((B.fpT = (B.fpT ?? 40) - dt) > 0) return; B.fpT = 6;
  const my = B.F.filter((f) => !f.side && f.id && live(f) && fleetLead(B, f) && !(fleetLead(B, f).warp > 0) && f.od !== "rst"); if (!my.length) return; let b = null, bs = -1e9;
  for (const e of B.F) { if (!e.side || !live(e) || B.t < (e.brk || 0)) continue; const l = fleetLead(B, e); if (!l || l.k === "flag" || l.warp > 0) continue; for (const f of my) { const d = dist(l, fleetLead(B, f)); if (d > 4200) continue; const s = -d / 1500 + (1 - fleetHp(B, f)) + rnd(B) * 1.6 - (B.t < (f.brk || 0) ? 2 : 0); if (s > bs) { bs = s; b = [e, f, d]; } } }
  if (!b) return; const [e, f] = b, k = backF(B, e) ? "foc" : wpick(B, ["chg", "flk", "foc"], [1, 1, 0.8]), at = B.t + 40;
  B.fp = { k, f: e.id, t: f.id, t0: B.t, at }; e.man = at + 4; if (k === "flk") planCell(B, e, fleetLead(B, f), 1);
  B.pev.push({ t: "alert", sd: 1, txt: PLANS[k].s(e.name, f.name), delay: 0, big: false, plan: 1 });
}
function planCell(B, f, t, back) { let b = -1, bs = -1e9; for (let c = 0; c < FF.HEXN; c++) { if (!hexFree(B, f.side, c, f)) continue; const H = FF.HX[c], d = Math.hypot(H.x - t.x, H.z - t.z); if (d > 2200) continue; const s = -Math.abs(d - (back ? 1300 : 950)) / 400 + (back ? [0, 1.5, 3][FF.sideOf(t.yaw, H.x - t.x, H.z - t.z)] : 0) - FF.hexDist(c, f.cell) / 3000; if (s > bs) { bs = s; b = c; } } if (b >= 0 && b !== f.cell) setCell(B, f, b, false); }
// ── 시험·봇 ──
//  지휘 봇: 표적을 짚고, 주포를 쏘고, 적이 대형을 바꾸면 받아치고, 밀리는 줄로 함대를 옮긴다
export function autoCmd(B, dt) {
  B._ac = (B._ac || 0) + dt; if (B._ac < 5) return; B._ac = 0;
  const P = B.pl && B.pl[B.ph.i], rf = P && P.ref && B.S[B.ref[P.ref]], ok = (s) => s && !s.dead && !(s.warp > 0), nr = B.S.filter((s) => ok(s) && s.side === 1 && isCap(s)).sort((a, b) => dist(a, B.me) - dist(b, B.me))[0], t = ok(rf) ? rf : ok(B.tg) && P && (P.k === "gen" || P.k === "eng") ? B.tg : nr;
  if (t && B.focus !== t.id) setFocus(B, t.id);
  if (B.fp && B._sk !== B.fp) { const Q = B.fp; if (B.botK && rnd(B) > B.botK) B._sk = Q; else { const f = B.F[Q.t], w = Q.k === "chg" ? "def" : "rst"; if (Q.k !== "flk") { if (f.od !== w) odr(B, f, w); f.bot = Q.at + 1; B._sk = Q; } else { const e = fleetLead(B, B.F[Q.f]); let b = null, d0 = 1e9; if (e) for (const q of B.F) if (!q.side && q.id && !q.ret && fleetAlive(B, q) && !backF(B, q)) { const l = fleetLead(B, q), d = l ? dist(l, e) : 1e9; if (d < d0) { d0 = d; b = q; } } if (b) { aimAt(B, b, Q.f); b.bot = Q.at + 1; } B._sk = Q; } } }
  for (const f of B.F) if (!f.side && f.id && !f.ret && fleetAlive(B, f) && B.t > (f.bot || 0)) { if (f.od && f.od !== "rst") odr(B, f, f.od); if ((f.ft || 0) > 0.7 && !f.od && !B.F.some((q) => !q.side && q.od === "rst")) odr(B, f, "rst"); }
  if (t && B.hex) for (const f of B.F) if (!f.side && !f.od && !f.ret && fleetAlive(B, f) && B.t > (f.hxT || 0)) { const L = fleetLead(B, f); let u = t, bd = dist(t, L) > 2600 ? 1e9 : 0; if (bd) for (const e of B.S) if (e.side && isCap(e) && !e.dead && !(e.warp > 0) && dist(e, B.me) < bd) { bd = dist(e, B.me); u = e; } const c = hexPick(B, f, u, 1.1, 0.1); f.man = B.t + 20; if (c !== f.cell) setCell(B, f, c, false); }
  if (B.cn && cannonReady(B)) { const c = ok(rf) ? rf : ok(B.tg) ? B.tg : t; if (c) B.cmd ? cannonAt(B, c.x, c.z) : cannonAim(B, c.id, 3); }
  const w = Object.keys(FF.BEATS).find((k) => FF.BEATS[k] === B.fm[1].form); if (w && w !== B.fm[0].form && B.t > B.fm[0].re) reform(B, 0, w);
}
//  드론 대신 규칙 봇: 몇 초마다 가까운 적 함선의 약점을 하나씩 부수고, 전투기를 떨어뜨리고, 신호점을 지나고, 표적을 지시해 주포 지원을 부른다
export function autoDrone(B, o = {}) {
  const dt = o.dt || 0.25;
  B._ad = (B._ad || 0) + dt; if (B._ad < (o.every || 5)) return; B._ad = 0;
  const wl = B.fr.indexOf(B.fr.reduce((a, b) => (b.v < a.v ? b : a))); B.dr = { x: laneX(B, wl), z: LZ[wl], on: 1 };   // 가장 밀리는 줄을 돕는다
  if (B.fork && o.fork !== false) { const F = B.fork, gd = forkBest(B, F); forkPick(B, o.fork === "rand" ? (rnd(B) < 0.5 ? 0 : 1) : o.fork === "bad" ? 1 - gd : gd); }
  const all = B.S.filter((s) => !s.dead && s.side === 1 && s.wp && s.warp <= 0), near = all.filter((s) => laneAt(s.z) === wl), foes = near.length ? near : all;
  const P = B.pl && B.pl[B.ph.i];
  if (P && P.k === "pts") visitPoint(B); if (P && P.k === "mark") markAim(B, B.ref[P.ref], (o.every || 5) * 0.6); if (P && P.k === "lane") B.dr = { x: laneX(B, P.lane), z: LZ[P.lane], on: 1 }; if (P && P.k === "flee") weakHit(B, B.ref[P.ref], "eng");
  const hn = P && P.k === "grd" ? hunters(B).sort((a, b) => a.hp + a.sh - b.hp - b.sh)[0] : null;
  const tgt = (P && (P.k === "gen" || P.k === "eng") && B.tg && !B.tg.dead) ? B.tg : hn ? hn : foes[(rnd(B) * foes.length) | 0];
  if (tgt) { for (const k of P && P.k === "eng" ? ["eng"] : P && P.k === "gen" ? ["gen"] : ["tur", "tur", "eng", "gen", "brg"]) if (weakHit(B, tgt.id, k)) break; }
  if (hn) hullHit(B, hn.id, 2200);
  fighterDown(B, 1, tgt ? tgt.x : 0, tgt ? tgt.y : 0, tgt ? tgt.z : 0); fighterDown(B, 1, 0, 0, 0);
  if (o.cannon && B.cn && cannonReady(B) && B.tg && !B.tg.dead) cannonAim(B, B.tg.id, 3);
  const rf = P && P.ref && B.S[B.ref[P.ref]]; if (rf && !rf.dead && o.focus !== false) hullHit(B, rf.id, 900);
}
export function runZone(spec, o = {}) {
  const B = makeBattle(spec); B.auto = 1; const dt = o.dt || 0.25;
  while (!B.over) { step(B, dt); if (!o.passive) autoDrone(B, { dt, cannon: o.cannon !== false, every: o.every, fork: o.fork }); if (o.cmd >= 2) { B.botK = o.cmd === 3 ? 0.5 : 0; autoCmd(B, dt); } B.ev.length = 0; B.pev.length = 0; }
  return B;
}
// 드론으로 싸울 전투의 사양: 지도 위 양쪽의 힘 · 칸의 지형과 시나리오. nat 은 상대 나라의 배 모양
export function zoneSpec(st, i, op = "front") {
  const O = st.orb, b = btAt(O, i), d = cellsOf(O)[b ? b.i : i], { A, E, ze, za } = b ? sides(O, b) : { A: [myF(O)], E: [], ze: [], za: [] }, big = E.slice().sort((x, y) => y.n - x.n)[0], own = big ? big.own : ze.length ? O.Z[ze[0]].own : EMP, N = natBy(own), my = A.find((f) => f.own === ME && !f.auto) || myF(O), wg = A.find((f) => f !== my), id = my ? my.fl : O.flt, core = ze.some((c) => O.cap[EMP] === c), p = d.near, sd = (O.seed ^ Math.imul(i + 1, 7919) ^ Math.imul(Math.round(O.t) + 1, 104729)) | 0;
  const F = FF.foeDeploy(p, core, st.diff, sd, O.last || ""), a = A.reduce((s, f) => s + atkP(O, f), 0) + za.reduce((s, c) => s + O.Z[c].n * 0.6, 0), e = E.reduce((s, f) => s + defP(f), 0) + ze.reduce((s, c) => s + O.Z[c].n * 0.6, 0), L = ZN[O.hm[EMP]].at(-1);
  if (N) { F.st = big ? { ...big.st } : { a: N.a, d: N.d, s: N.s, t: N.t }; F.q = FF.drillOf(F.st.t); F.n = big ? big.nm : N.nat; F.say = big && big.r ? FF.ROLES[big.r].say : N.say; } else if (big && !core) F.n = big.nm; if (op === "pir") F.n = "붉은 까마귀 해적단";
  return { p, lv: O.lv, zi: i, zr: core ? 1 : clamp((O.lv - 1) / 8, 0, 0.9), seed: sd, diff: st.diff, op, scen: core ? L[2] : op !== "front" ? "x_" + op : d.scen, a: op === "pir" ? 4 : op !== "front" ? clamp(a * 0.5, 3, 5) : clamp(a, 3, 14), e: op === "pir" ? 5 + Math.min(3, O.lv * 0.4) : op !== "front" ? clamp(Math.max(e, a) * 1.3, 11, 16) : clamp(e, Math.max(4.5 + Math.min(2, O.lv * 0.25), clamp(a, 3, 14) * Math.min(1.15, 0.5 + 0.075 * O.lv)), 16), core, k: core ? "hq" : d.k, up: upSpec(st, id), sh: wg ? ["bat", "cru", "des", "des"] : null, shn: wg ? wg.nm : "", flt: FF.statOf(st, id), leg: labOf(st).le || "", cm: labOf(st).ce ? { id: labOf(st).ce, lv: labOf(st).cm[labOf(st).ce] } : null, dep: FF.depOf({ ...(st.dep || {}), form: O.form }), foe: F, nat: N ? N.look : "" };
}
