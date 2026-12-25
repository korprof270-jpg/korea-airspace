// 함대전 (미션 모드 "fleetwar") — 규칙과 전투 계산만 둔다. 화면·3D 와 무관 (fleetwarui.js · fleetwarmap.js · fleetwarholo.js · modes/fleetwar.js · tools/dev/fleetwar-bot.mjs 가 쓴다)
//  · 태양계 행성 7개를 하나씩 점령한다 (열린 행성 = 점령하지 않은 행성 가운데 안쪽 두 곳 · 바깥일수록 적이 세다). 행성마다 이야기가 이어진다(STORY: 보급 → 중계 → 조선소 → 광산 → 사령관 추적 → 근위 연대 → 본체)
//  · 행성 하나 = 지역 24~36곳의 지도(orbit). 우리 · 휴마 연합 다섯 나라 · 기계제국이 땅을 나눠 갖고 차례마다 모두 함께 움직인다 (planTurn 계획 → 우리 명령 orderTo → endTurn 결과)
//    기계제국은 모두의 적이다. 나라와는 우리가 하기에 따라 동맹 · 중립 · 적대가 된다(rel). 나라마다 함대 5~8개를 거느리고 함선 수 · 역할 · 능력치가 다르다(fleetform.js NATIONS · ROLES)
//    우리 기지(0)를 뺏기면 패배, 기계제국 본거지(마지막 지역)를 우리나 동맹이 차지하면 행성 정복
//  · 싸움이 붙은 땅에 드론으로 참전하면 초대규모 함대전(B: 양 진영 대형함 수십 척 + 전투기 수백 기). 플레이어는 FPV 드론으로 직접 싸운다(modes/fleetwar.js). 함선 약점(포탑·엔진·실드 발생기·함교) 파괴가 격침에 보태진다
//    구역 전투는 시나리오(SCEN)대로 2~4단계로 진행 — 지원 함대 워프·측면 매복·거대 기함 출현·아군 대함대 도착 같은 반전과, 제한 시간 안에 중계함/보급선/비컨/재머를 부수면 상황이 바뀌는 분기(타임어택)가 있다
//  · 아군 기함 주포 지원(집속 레이저): 표적을 지시하면 충전 → 발사. 구역당 1~3회
//  · 저장: records.fleetwar (v 19 — 예전 저장은 버린다). 전투는 화면에 들어와 있는 동안만 진행되고 저장하지 않는다(나가면 그 구역은 철수)
import * as FF from "./fleetform.js";
import * as FH from "./fleetform.js";
export { FF };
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
  com: { name: "통신함", mk: "큰 접시 안테나", job: "함대에 지시를 전한다", out: "지시와 증원이 늦어진다", lost: ["우리 지시가 늦어진다", "적 지시가 늦어진다"], say: "c|접시 달린 배가 놈들 입이야. 접시부터 부숴." },
  rad: { name: "레이더함", mk: "돌아가는 넓은 판", job: "멀리 있는 적을 찾아 준다", out: "포와 미사일이 멀리 못 나간다", lost: ["우리 포가 멀리 못 쏜다", "적 포가 멀리 못 쏜다"], say: "o|빙빙 도는 판 보이죠? 그게 놈들 눈이에요." },
  shd: { name: "방패함", mk: "육각 틀", job: "앞줄 배들이 받는 피해를 줄인다", out: "앞줄이 맨몸이 된다", lost: ["우리 앞줄 방패가 꺼졌다", "적 앞줄 방패가 꺼졌다"], say: "c|육각 틀 단 배가 앞줄을 감싸 준다. 고리를 깨." },
  aa: { name: "방공함", mk: "촘촘한 작은 포", job: "미사일과 전투기를 막는다", out: "미사일과 전투기가 그대로 들어온다", lost: ["우리 하늘이 뚫렸다", "적 하늘이 열렸다"], say: "o|작은 포가 다닥다닥한 배예요. 저게 우리 전투기를 다 잡아요." },
  rep: { name: "수리함", mk: "노란 줄 크레인", job: "뒤에서 다친 배를 고친다", out: "다친 배를 못 고친다", lost: ["우리 배를 못 고친다", "적이 배를 못 고친다"], say: "o|뒤에서 고쳐 주는 배가 있어요. 팔부터 떼요." },
  ew: { name: "교란함", mk: "뾰족한 가시", job: "날아오는 미사일을 빗나가게 한다", out: "미사일이 제대로 맞는다", lost: ["적 미사일이 바로 들어온다", "우리 미사일이 제대로 맞는다"], say: "o|저 배 때문에 우리 미사일이 자꾸 빗나가요." },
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
  { why: "수성 집속기는 우리 함대의 주유소다. 그걸 뺏겼다.", pro: ["c|기름이 사흘치야. 주유소부터 되찾자.", "o|하늘이 온통 재건대 배예요."], epi: "주유소를 되찾았다. 이제 멀리 갈 수 있다." },
  { why: "금성 구름 속에 놈들 전화국이 숨어 있다.", pro: ["o|구름 밑에 놈들 전화국이 있어요.", "c|전화선부터 끊자. 서로 말 못 하게."], epi: "전화선이 끊겼다. 놈들은 이제 서로 딴소리를 한다." },
  { why: "달 뒤편, 우리 집 뒷마당에서 새 배가 나온다.", pro: ["c|뒷마당에 조선소라니. 부수러 가자.", "o|배 만드는 자리가 열두 개예요."], epi: "조선소가 멈췄다. 새 배는 더 안 나온다." },
  { why: "화성 위성 광산이 놈들 밥줄이다. 실어 나르는 길을 끊자.", pro: ["o|광산에서 쇳덩이를 계속 날라요.", "c|쌀이 떨어지면 밥도 못 짓지."], epi: "길이 막혔다. 놈들 공장도 손을 놨다." },
  { why: "명령을 내리던 놈이 목성에 있다. 쫓아간다.", pro: ["o|명령이 목성에서 나오고 있어요.", "c|폭풍 뒤에 숨었네. 끌어내자."], epi: "잡고 보니 심부름꾼이었다. 진짜는 해왕성에 있다." },
  { why: "토성 고리 뒤에 근위 연대가 버티고 있다. 마지막 문지기다.", pro: ["c|고리 뒤에 숨어 봤자 다 보여.", "o|여기만 넘으면 해왕성이에요."], epi: "문지기가 달아났다. 해왕성까지 길이 뚫렸다." },
  { why: "해왕성에서 오메가 2호기가 거의 다 됐다. 눈뜨기 전에 부순다.", pro: ["o|저게 오메가 2호기예요. 진짜 커요.", "c|눈뜨기 전에 끝내자. 전부 나간다."], epi: "오메가 2호기가 가라앉았다. 이제 아무도 명령하지 않는다." },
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
// ── 지역 ── 행성 하나를 24~36곳으로 나눈다. 맨 앞 = 우리 기지, 맨 뒤 = 기계제국 본거지. ZN 의 나머지는 이름난 곳, PLN 은 그 사이를 채우는 땅
const PLN = [
  ["칼로리스 분지", "렘브란트 분지", "톨스토이 분지", "베토벤 분지", "라흐마니노프", "호쿠사이", "카이퍼 분화구", "드뷔시 분화구", "라파엘 고원", "고야 벌판", "바흐 분화구", "호메로스 벌판", "셰익스피어 평원", "르누아르", "뭉크 분화구", "모네 벌판", "세잔 분화구", "쇼팽 분화구", "북극 얼음 구덩이", "비글 절벽", "디스커버리 절벽"],
  ["이슈타르 대륙", "아프로디테 대륙", "맥스웰 산", "락슈미 고원", "라다 대지", "마트 화산", "사파스 화산", "굴라 화산", "시프 화산", "베타 고지", "알파 고지", "테미스 고지", "아탈란타 평원", "귀네비어 평원", "니오베 평원", "세드나 평원", "라비니아 평원", "헬렌 평원", "다이애나 협곡", "포베 고지", "아틀라 고지", "레다 평원"],
  ["서쪽 항만", "붉은 협곡", "설산 고개", "빙하 벌판", "남쪽 열도", "화산섬", "산호 해협", "큰강 하구", "갈대 벌판", "소금 호수", "검은 숲", "돌다리 계곡", "등대곶", "안개 분지", "긴 모래톱", "철광 고원", "바람 언덕", "옛 비행장", "댐 호수", "방파제", "넓은 갯벌", "북쪽 만", "외딴 봉우리", "초록 초원"],
  ["올림푸스 산", "아르시아 산", "파보니스 산", "아스크레우스 산", "엘리시움 고원", "매리너 계곡", "헬라스 분지", "아르기레 분지", "이시디스 평원", "유토피아 평원", "아시달리아 평원", "크리세 평원", "시르티스 고원", "타르시스 고원", "게일 분화구", "예제로 분화구", "메리디아니 평원", "아라비아 대지", "노아키스 대지", "시메리아 대지", "시레눔 대지", "아마조니스 평원", "알바 화산", "카세이 협곡", "멜라스 협곡"],
  ["북극 소용돌이", "남극 소용돌이", "북쪽 온대 띠", "흰 구름 띠", "붉은 띠", "갈색 타원", "하얀 타원", "작은 붉은 점", "암모니아 구름층", "번개 골", "푸른 창", "적도 급류", "남쪽 급류", "칼리스토 길목", "아말테아 고리", "테베 길목", "메티스 길목", "구름 절벽", "천둥 벌판", "회오리 골짜기", "노란 구름바다", "깊은 구름 골", "남쪽 온대 띠", "북쪽 급류", "연기 고리", "히말리아 길목", "긴 꼬리 구름"],
  ["육각 폭풍", "A 고리", "B 고리", "C 고리", "F 고리", "카시니 틈", "엥케 틈", "미마스 그늘", "테티스 길목", "디오네 절벽", "레아 벌판", "이아페토스", "히페리온", "포이베", "판도라 길목", "프로메테우스 길목", "야누스", "에피메테우스", "판 틈새", "아틀라스 길목", "용의 폭풍", "하얀 반점", "적도 띠", "남극 소용돌이", "북쪽 급류", "진주 구름 띠", "금빛 구름바다", "고리 그림자"],
  ["큰 검은 점", "작은 검은 점", "빠른 흰 구름", "흰 구름 띠", "남극 소용돌이", "메탄 구름층", "애덤스 고리", "르베리에 고리", "갈레 고리", "라셀 고리", "아라고 고리", "네레이드", "프로테우스", "라리사", "갈라테아", "데스피나", "탈라사", "나이아드", "히포캠프", "할리메데", "사오", "프사마테", "네소", "다이아몬드 비", "북쪽 급류", "서늘한 안개", "푸른 심연", "얼음 구름바다", "남쪽 급류", "깊은 골", "짙은 소용돌이"],
];
const SCB = { ambush: "작은 전대가 지키고 있다", relay: "중계함이 신호를 돌린다", supply: "보급선이 드나든다", jammer: "재머가 포격을 막고 있다", beacon: "워프 비컨이 증원을 부른다", escort: "수송 항모를 지켜야 한다", flank: "측면에 매복이 있다", recon: "적의 움직임부터 살펴야 한다", reversal: "적의 수가 많다" };
// 지형이 지키는 쪽에 주는 힘
const TKD = { open: 0, lane: 0, glare: -0.05, heat: 0, rock: 0.15, debris: 0.12, ice: 0.15, shade: 0.1, mine: 0.2, cloud: 0.08, storm: 0.1, dust: 0.1, acid: 0.1, dock: 0.18, relay: 0.12, hq: 0.3, well: 0.22, magnet: 0.15 };
const EPK = [0.92, 0.98, 1.16, 1.24, 1.16, 1.16, 1.26];   // 행성마다 기계제국의 세기
export const REGN = [24, 26, 28, 30, 32, 34, 36], MAPW = 34.8, MAPH = 19.2;
const _zc = [];
export function zonesOf(p) {
  if (_zc[p]) return _zc[p]; const n = REGN[p], o = { seed: 7331 + p * 977 }, X = MAPW / 2 - 1.5, Y = MAPH / 2 - 1.35, P = Array.from({ length: n }, () => [(rnd(o) * 2 - 1) * X, (rnd(o) * 2 - 1) * Y]);
  // 고르게 퍼뜨린다: 가까운 땅의 무게중심으로 여러 번 옮긴다
  const gx = 72, gy = 40, near = (x, y) => { let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = (P[i][0] - x) ** 2 + (P[i][1] - y) ** 2; if (d < bd) { bd = d; b = i; } } return b; }, cx = (a) => (a + 0.5) / gx * 2 * X - X, cy = (b) => (b + 0.5) / gy * 2 * Y - Y;
  for (let t = 0; t < 7; t++) { const S = P.map(() => [0, 0, 0]); for (let a = 0; a < gx; a++) for (let b = 0; b < gy; b++) { const x = cx(a), y = cy(b), q = S[near(x, y)]; q[0] += x; q[1] += y; q[2]++; } P.forEach((q, i) => { if (S[i][2]) { q[0] = S[i][0] / S[i][2]; q[1] = S[i][1] / S[i][2]; } }); }
  for (const q of P) { q[0] = clamp(q[0] + (rnd(o) - 0.5) * 1.5, -X, X); q[1] = clamp(q[1] + (rnd(o) - 0.5) * 1.3, -Y, Y); }
  const ad = P.map(() => new Set()), g = []; for (let a = 0; a < gx; a++) for (let b = 0; b < gy; b++) g[a * gy + b] = near(cx(a), cy(b)); const E = {};
  for (let a = 0; a < gx; a++) for (let b = 0; b < gy; b++) for (const q of [a + 1 < gx ? (a + 1) * gy + b : -1, b + 1 < gy ? a * gy + b + 1 : -1]) { const i = g[a * gy + b], j = q < 0 ? i : g[q]; if (i !== j) { const k = Math.min(i, j) * 99 + Math.max(i, j); E[k] = (E[k] || 0) + 1; } }
  for (const k in E) if (E[k] > 2) { const i = (k / 99) | 0, j = k % 99; ad[i].add(j); ad[j].add(i); }
  // 자리: 맨 왼쪽이 기지, 맨 오른쪽이 본거지, 이름난 곳은 그 사이에
  const Q = P.map((_, i) => i), by = (f) => Q.splice(Q.reduce((b, v, k) => (f(P[v]) < f(P[Q[b]]) ? k : b), 0), 1)[0], N = ZN[p], ord = [by((q) => q[0] + Math.abs(q[1]) * 0.5)], last = by((q) => -q[0] + Math.abs(q[1]) * 0.5), nm = [N[0]];
  for (let k = 1; k < N.length - 1; k++) { const tx = -8 + 17 * k / (N.length - 1), ty = (k % 2 ? 1 : -1) * 3.6; ord.push(by((q) => (q[0] - tx) ** 2 + (q[1] - ty) ** 2)); nm.push(N[k]); }
  const KD = [...new Set(N.slice(1, -1).map((z) => z[1])), "open", "lane"], SK = Object.keys(SCB), PN = PLN[p].slice(); Q.sort((a, b) => P[a][0] - P[b][0]); Q.forEach((v, k) => { ord.push(v); const s = SK[(k * 4 + p) % SK.length]; nm.push([PN.length ? PN.splice((rnd(o) * PN.length) | 0, 1)[0] : `외곽 ${k + 1}`, KD[(rnd(o) * KD.length) | 0], s, SCB[s]]); });
  ord.push(last); nm.push(N[N.length - 1]); const at = []; ord.forEach((v, k) => { at[v] = k; });
  return (_zc[p] = ord.map((v, i) => ({ i, name: nm[i][0], k: nm[i][1], scen: nm[i][2], brief: nm[i][3], adj: [...ad[v]].map((j) => at[j]).sort((a, b) => a - b), pos: P[v], core: i === n - 1, home: i === 0, key: i > 0 && i < N.length - 1, def: TKD[nm[i][1]] || 0 })));
}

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
  sink: ["표적 격침", "표시된 함선 격침"], esc: ["수송 항모 호위", "항모를 {n}초 지켜라"], pts: ["신호점 정찰", "신호점 {n}곳 통과"], sur: ["버티기", "{n}초 버텨라"], mod: ["장비 파괴", ""],
};
export const REFN = { tg: "표적함", relay: "중계함", supply: "보급 항모", jam: "재머함", bcn: "비컨함" };
export const SCEN_KEYS = Object.keys(SCEN);

// ── 저장 ──
export function load() {   // 없어진 함대는 이어받는 함대로. 예전 지도(지역 5~7곳)에서 싸우던 행성은 처음부터 다시 연다
  const s = records.fleetwar; if (!s || s.v !== VER) return null; const f = FF.fsOf(s); if (FF.OLDFL[f.last]) f.last = FF.OLDFL[f.last];
  if (s.orb && s.orb.v !== 4) { s.orb = null; s.at = -1; } return s;
}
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
//  행성 전쟁 (st.orb = O): 지역 24~36곳을 우리 · 다섯 나라 · 기계제국이 나눠 갖고 차례마다 함께 움직인다
//  주인 own: 1 우리 · −1 기계제국 · 0 주인 없음 · 2~6 나라(FF.NATIONS[own − 2]). 지역 z = { own, n 수비 병력, sh 사서 둔 함선 }
//  함대 f = { own, at, n 병력, m 최대, to, path, k } — k: mv 이동 · at 공격 · aid 돕기. 지도 위 전투는 차례가 끝날 때 한꺼번에 판가름난다
//  관계 O.rel[나라] −100~100: 50 부터 동맹(함께 싸우고 길을 내준다), −40 부터 적대. 기계제국은 모두의 적이다
// ══════════════════════════════════════════════════════════════════════════
export const ME = 1, EMP = -1, isNat = (o) => o > 1, natBy = (o) => FF.NATIONS[o - 2] || null;
// 이름 뒤에 붙는 말: 받침이 있으면 앞엣것
const jo = (s, a, b) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return s + (c >= 0 && c < 11172 && c % 28 ? a : b); };
const orr = (O) => ({ get seed() { return O.rs; }, set seed(v) { O.rs = v; } });
export const WING = 2, FN = 10;   // 스스로 움직이는 우리 함대 수, 함대의 병력
export const SHOP = { des: { n: "구축함", c: 8, a: 1.5, d: "빠르다. 전투기를 잘 막는다" }, cru: { n: "순양함", c: 15, a: 3, d: "화력과 맷집이 고르다" }, bat: { n: "전함", c: 26, a: 6, d: "포가 세고 단단하다. 느리다" } };
const EMPN = ["톱니 전단", "쇠사슬 전단", "잿빛 전단", "송곳 전단"], EMPR = [6, 6, 7, 7, 8, 8, 9], NATP = [[0, 1, 4], [1, 3, 2], [0, 3, 4], [3, 2, 0, 4], [1, 0, 2, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4]];
const relOf = (O, o) => (O.rel[o] ?? 0);
export const relS = (O, o) => (relOf(O, o) >= 50 ? "동맹" : relOf(O, o) <= -40 ? "적대" : "중립");
const pk = (a, b) => Math.min(a, b) + "" + Math.max(a, b);
export const allied = (O, a, b) => a === b || (a === ME && isNat(b) && relOf(O, b) >= 50) || (b === ME && isNat(a) && relOf(O, a) >= 50);
export const foes = (O, a, b) => a !== b && (a === EMP || b === EMP || a === ME && relOf(O, b) <= -40 || b === ME && relOf(O, a) <= -40 || isNat(a) && isNat(b) && !!O.war[pk(a, b)]);
const chRel = (O, o, v) => { if (isNat(o)) O.rel[o] = clamp(Math.round((relOf(O, o) + v) * 10) / 10, -100, 100); };

export function newOrbit(st, p) {
  const K = DK[st.diff] || DK.mid, seed = (st.seed ^ Math.imul(p + 1, 0x9e3779b1) ^ Math.imul(st.tries[p] + 1, 0x85ebca6b)) | 0, Zd = zonesOf(p), n = Zd.length, Pk = EPK[p] * K.n;
  const O = { v: 4, p, seed, rs: seed, diff: st.diff, t: 0, Pk, agg: K.agg, Z: Zd.map((_, i) => ({ i, own: 0, n: 0, fought: 0 })), F: [], fid: 0, rel: {}, war: {}, kn: {}, sc: [], turn: 0, log: [], over: null, in: -1, zw: 0, zl: 0, form: "sig", nats: NATP[p].map((k) => k + 2), cap: {} }, o = orr(O);
  const old = st.rel || {}; FF.NATIONS.forEach((N, k) => { O.rel[k + 2] = clamp(Math.round(old[k + 2] === undefined ? N.rel : N.rel * 0.3 + old[k + 2] * 0.7), -100, 100); }); if (O.nats.length > 2) O.war[pk(O.nats[1], O.nats[2])] = 1;
  // 수도: 서로 가장 먼 곳부터. 거기서 가까운 땅을 하나씩 넓혀 간다
  O.cap[ME] = 0; O.cap[EMP] = n - 1; O.Z[0].own = ME; O.Z[n - 1].own = EMP; const D2 = (a, b) => Math.hypot(Zd[a].pos[0] - Zd[b].pos[0], Zd[a].pos[1] - Zd[b].pos[1]);
  for (const k of O.nats) { let b = -1, bs = -1; for (let i = 1; i < n - 1; i++) { const s = Math.min(...Object.values(O.cap).map((c) => D2(i, c) * (c === 0 || c === n - 1 ? 0.85 : 1))) + rnd(o) * 0.6; if (s > bs) { bs = s; b = i; } } O.cap[k] = b; O.Z[b].own = k; }
  const Q = { [ME]: p > 3 ? 5 : 4, [EMP]: EMPR[p] }; for (const k of O.nats) Q[k] = p > 4 ? 4 : 4 + (p > 2 && k === O.nats[0] ? 1 : 0);
  for (let g = 0; g < 12; g++) for (const w of [ME, ...O.nats, EMP]) { const own = O.Z.filter((z) => z.own === w); if (own.length >= Q[w]) continue; let b = -1, bd = 1e9; for (const z of own) for (const j of Zd[z.i].adj) if (!O.Z[j].own) { const d = D2(j, O.cap[w]) + D2(j, z.i) * 0.2; if (d < bd) { bd = d; b = j; } } if (b >= 0) O.Z[b].own = w; }
  for (const z of O.Z) { const c = Object.values(O.cap).includes(z.i), r = 0.85 + rnd(o) * 0.3; z.n = z.own === ME ? (c ? 9 : 3.5) : z.own === EMP ? (c ? 11 * Pk : 4 * Pk * r) : z.own ? (c ? 5.5 : 1.8 * r) : 2.2 * r; z.n = Math.round(z.n * 10) / 10; }
  const mk = (own, at, m, nm, s, fl = "") => { O.F.push({ id: O.fid++, own, at, n: m, m, nm, fl, st: s, to: -1, path: null, k: "", fix: 0, form: ["atk", "def", "str"][(rnd(o) * 3) | 0] }); };
  // 나라 함대: 나라마다 5~8개. 함선 수와 역할에 따라 힘과 능력치가 다르고, 수도부터 제 땅에 나눠 선다
  for (const k of O.nats) { const N = natBy(k), own = O.Z.filter((z) => z.own === k).sort((a, b) => (b.i === O.cap[k]) - (a.i === O.cap[k])); N.fl.forEach(([n, r, sh], j) => { const T = FF.ROLES[r], q = T.st; mk(k, own[j % own.length].i, Math.round(sh * (0.38 + 0.03 * p) * 10) / 10, n + " 함대", { a: N.a + q[0], d: N.d + q[1], s: N.s + q[2], t: N.t + q[3] }); const f = O.F[O.F.length - 1]; f.r = r; f.sh = sh; f.form = T.f || N.best; }); }
  const X = FF.FOES[p], E = O.Z.filter((z) => z.own === EMP); for (let i = 0; i < 3 + (p > 3 ? 1 : 0); i++) { mk(EMP, i ? E[(i * 2 + 1) % E.length].i : n - 1, Math.round(8.5 * Pk), i ? EMPN[i - 1] : X.n, { a: X.a, d: X.d, s: X.s, t: X.t }); if (!i) O.F[O.F.length - 1].form = X.best; }
  return O;
}
// 우리 함대의 실제 능력치 = 기본 + 강화
export function syncFl(st) { const O = st.orb; if (!O || !O.F) return; const f0 = st.orb.flt; for (const f of O.F) if (f.own === ME) { const F = FF.fleetById(f.fl); if (!F) continue; const L = (fleetOf(st, f.fl), st.fl.L[f.fl] || {}); f.nm = F.n; f.st = { a: F.a + (L.atk | 0) * 0.75, d: F.d + (L.def | 0) * 0.75, s: F.s + (L.spd | 0) * 0.35, t: F.t + (L.trn | 0) * 0.5 }; } fleetOf(st, f0); }
export function pickFleet(st, id) { const O = st.orb; O.flt = id; O.F = O.F.filter((f) => f.own !== ME); O.F.unshift({ id: O.fid++, own: ME, at: 0, n: FN, m: FN, nm: "", fl: id, st: null, to: -1, path: null, k: "", fix: 0 });
  const L = FF.FLEETS.filter((q) => q.id !== id), s = Math.abs(O.seed) % L.length, own = O.Z.filter((z) => z.own === ME && z.i); for (let j = 0; j < WING; j++) O.F.splice(1 + j, 0, { id: O.fid++, own: ME, at: own[j % own.length].i, n: FN * 0.9, m: FN * 0.9, nm: "", fl: L[(s + j * 2) % L.length].id, auto: 1, st: null, to: -1, path: null, k: "", fix: 0 });
  syncFl(st); planTurn(O); }
export const myFl = (O) => O.F.filter((f) => f.own === ME);
export const myF = (O) => O.F.find((f) => f.own === ME && !f.auto);   // 내가 지휘하는 함대
export function enter(st, p) {
  if (!isOpen(st, p)) return "아직 갈 수 없습니다";
  st.at = p; if (!st.orb || st.orb.p !== p) st.orb = newOrbit(st, p); syncFl(st);
  return "";
}
export function leave(st) { if (st.orb) st.rel = st.orb.rel; st.at = -1; st.orb = null; }
export function orbitStep(O, dt) { if (!O.over) O.t += dt; }

// ── 정찰과 안개 ── 우리 땅 · 동맹 땅과 그 이웃, 함대 둘레, 이번 차례에 정찰한 곳만 병력이 보인다
export const vis = (O, i) => { const w = O.Z[i].own; if (w === ME || allied(O, ME, w) || O.sc.includes(i)) return true; const A = zonesOf(O.p)[i].adj; return A.some((j) => O.Z[j].own === ME) || O.F.some((f) => f.own === ME && !f.fix && (f.at === i || A.includes(f.at))); };
export const fleetsAt = (O, i) => O.F.filter((f) => f.at === i && !f.fix);
export const know = (O, i) => (vis(O, i) ? { n: O.Z[i].n, f: fleetsAt(O, i).reduce((a, f) => a + f.n, 0), t: O.turn, now: 1 } : O.kn[i] || null);
const look = (O) => { for (const z of O.Z) if (vis(O, z.i)) O.kn[z.i] = { n: z.n, f: fleetsAt(O, z.i).reduce((a, f) => a + f.n, 0), t: O.turn }; };

// ── 함대 이동 ── 우리와 동맹의 땅을 따라 간다. 끝이 남의 땅이면 공격(또는 돕기)
export const stepOf = (f) => (f.r ? f.r === "fast" : f.st.s >= 7) ? 3 : 2;
export function reachOf(O, f) {
  const Zd = zonesOf(O.p), R = { [f.at]: [f.at] }, Q = [f.at], M = stepOf(f); if (f.fix || O.over) return {};
  while (Q.length) { const i = Q.shift(), P = R[i]; if (P.length > M || (i !== f.at && !allied(O, f.own, O.Z[i].own))) continue; for (const j of Zd[i].adj) if (!R[j]) { R[j] = [...P, j]; Q.push(j); } }
  return R;
}
// 기계제국이나 다른 적의 공격이 이 지역으로 오는가. all 이면 못 본 것까지
export const attacks = (O, i, all) => O.F.filter((f) => f.k === "at" && f.to === i && f.own !== ME && O.Z[i].own && foes(O, f.own, O.Z[i].own) && (all || vis(O, f.at)));
export const threat = (O, i, all) => attacks(O, i, all).reduce((a, f) => a + atkP(O, f), 0);
export const orderKind = (O, f, i) => { const w = O.Z[i].own; return allied(O, f.own, w) ? "mv" : isNat(w) && !foes(O, f.own, w) && f.own === ME && attacks(O, i).length ? "aid" : "at"; };
export function orderTo(O, f, i, k) { const P = reachOf(O, f)[i]; if (!P) return false; if (i === f.at) { f.to = -1; f.path = null; f.k = ""; return true; } f.to = i; f.path = P; f.k = k || orderKind(O, f, i); return true; }
export const clearTo = (f) => { f.to = -1; f.path = null; f.k = ""; delete f.act; delete f.tg; delete f.jn; };
// ── 내 함대의 명령 ── mv 이동 · at 공격 · def 방어 · amb 매복 · bom 폭격. i 는 갈 곳이나 표적
//  방어: 그 땅에서 35% 단단하다 · 매복: 그 땅과 옆의 우리 땅에 적이 오면 뒤를 친다 · 폭격: 자리를 지키며 옆 땅의 적을 줄인다
export const CMD = { mv: "이동", at: "공격", def: "방어", amb: "매복", bom: "폭격" };
// 그 명령을 내릴 수 있는 곳들 [{ i, r 승산, hit 적이 오는 땅, war 치면 적이 되는 나라 }]
export function targets(O, k) {
  const f = myF(O), Zd = zonesOf(O.p), L = []; if (!f || f.fix || O.over) return L; const R = reachOf(O, f), nat = (i) => (isNat(O.Z[i].own) && !foes(O, ME, O.Z[i].own) ? O.Z[i].own : 0);
  const E = O.Z[O.Z.length - 1], D = (i) => Math.hypot(Zd[i].pos[0] - Zd[E.i].pos[0], Zd[i].pos[1] - Zd[E.i].pos[1]);
  const V = (q) => Math.min(q.r, 1.5) * 2 - (q.r < 1.02 ? 4 : 0) - D(q.i) * 0.08 + (q.i === E.i && q.r >= 1.05 ? 9 : 0);   // 이길 만한 곳 가운데 본거지에 가까운 곳부터
  if (k === "bom") { for (const i of Zd[f.at].adj) if (!allied(O, ME, O.Z[i].own)) L.push({ i, war: nat(i), n: O.Z[i].n + fleetsAt(O, i).reduce((a, q) => a + q.n, 0) }); return L.sort((a, b) => !!a.war - !!b.war || b.n - a.n); }
  for (const s in R) {
    const i = +s, w = O.Z[i].own, al = allied(O, ME, w), hit = attacks(O, i).length > 0;
    if (k === "at") { if (!al) L.push({ i, war: nat(i), r: vis(O, i) ? odds(O, i, [f, ...wings(O, i)]).r : 0 }); }
    else if (k === "mv") { if (al && i !== f.at) L.push({ i, hit, d: D(i) }); }
    else if (k === "def") { if (al ? w === ME || hit : isNat(w) && hit) L.push({ i, hit, here: i === f.at }); }
    else if (k === "amb") { if (w === ME) L.push({ i, here: i === f.at, hit: hit || Zd[i].adj.some((j) => O.Z[j].own === ME && attacks(O, j).length) }); }
  }
  return k === "at" ? L.sort((a, b) => !!a.war - !!b.war || V(b) - V(a)) : k === "mv" ? L.sort((a, b) => a.d - b.d) : L.sort((a, b) => !!b.hit - !!a.hit || !!b.here - !!a.here);
}
// 함께 칠 수 있는 우리 편 함대: 닿는 곳에 있고 다른 싸움에 나서지 않은 함대
const wings = (O, i) => O.F.filter((g) => g.own === ME && g.auto && !g.fix && g.n >= g.m * 0.5 && (g.k !== "at" || g.jn) && reachOf(O, g)[i]);
export function command(O, k, i) {
  const f = myF(O); if (!f || !targets(O, k).some((q) => q.i === i)) return false; undo(O); if (k === "bom") { f.act = "bom"; f.tg = i; return true; }
  if (i !== f.at) orderTo(O, f, i, k === "at" ? "at" : ""); if (k === "at") for (const g of wings(O, i)) { orderTo(O, g, i, "at"); g.jn = 1; } else if (k !== "mv") f.act = k; return true;
}
export function undo(O) { const f = myF(O); if (f) clearTo(f); for (const g of O.F) if (g.jn) clearTo(g); }
export const orderOf = (O) => { const f = myF(O); return !f ? null : f.act === "bom" ? { k: "bom", i: f.tg } : f.act ? { k: f.act, i: f.to >= 0 ? f.to : f.at } : f.to >= 0 ? { k: f.k === "at" ? "at" : f.k === "aid" ? "def" : "mv", i: f.to } : null; };
// 이 지역으로 보낼 만한 우리 함대: 가까운 순
export const canSend = (O, i) => myFl(O).filter((f) => !f.auto && f.at !== i && reachOf(O, f)[i]).sort((a, b) => reachOf(O, a)[i].length - reachOf(O, b)[i].length);

// ── 힘 ── 능력치 5 를 기준으로 한 점에 4%
const sk = (v) => 1 + (v - 5) * 0.04;
const formOf = (O, f) => (f.own === ME ? FF.BASEFORM(O.form, FF.fleetById(f.fl)) : f.form);
const atkP = (O, f) => f.n * sk(f.st.a) * (f.r === "dash" ? 1.15 : 1);
export const formAt = (O, i) => { const L = fleetsAt(O, i).filter((f) => f.own === O.Z[i].own).sort((a, b) => b.n - a.n)[0]; return L ? formOf(O, L) : ["def", "str", "atk"][((O.seed >>> 0) + i * 7 + (O.turn >> 2)) % 3]; };
const EDG = { 1: 1.15, 0: 1, [-1]: 0.87 };
// 본진까지 우리 땅이 이어져 있는가 (끊기면 보급이 없다)
export const linkedTo = (O, w, i) => { const c = O.cap[w]; if (c === undefined || O.Z[c].own !== w) return false; const Zd = zonesOf(O.p), S = new Set([i]), Q = [i]; while (Q.length) { const a = Q.pop(); if (a === c) return true; for (const j of Zd[a].adj) if (!S.has(j) && allied(O, w, O.Z[j].own)) { S.add(j); Q.push(j); } } return false; };
// 한 싸움의 양쪽 힘. A 공격 함대들 → { a, d, enc 포위, cut 보급 끊김, ally 거드는 동맹, edge }
export function clash(O, i, A, own = A[0] ? A[0].own : ME) {
  const Zd = zonesOf(O.p)[i], z = O.Z[i], w = z.own, home = O.cap[w] === i, D = O.F.filter((f) => !f.fix && (f.at === i && (f.own === w || allied(O, f.own, w)) && (f.to < 0 || f.k !== "at") || f.to === i && f.k === "aid" && f.done || f.act === "amb" && f.to < 0 && allied(O, f.own, w) && Zd.adj.includes(f.at))), amb = D.some((f) => f.act === "amb"), a0 = A.reduce((s, f) => s + atkP(O, f), 0);
  const lead = A.slice().sort((x, y) => y.n - x.n)[0], df = D[0] ? formOf(O, D[0]) : formAt(O, i), af = lead ? formOf(O, lead) : "str", edge = FF.edgeOf(af, df), enc = clamp(Zd.adj.filter((j) => allied(O, own, O.Z[j].own)).length - 1, 0, 4) * 0.1, cut = w && !linkedTo(O, w, i);
  const help = (who, foe) => { let s = 0; const S = new Set(); for (const j of [...Zd.adj, i]) for (const f of O.F) if (f.at === j && !f.fix && allied(O, f.own, who) && !A.includes(f) && !D.includes(f) && f.own !== foe) { if (f.own !== who) { s += f.n * 0.4; S.add(f.own); } else if (f.r === "gun" && f.k !== "at") s += f.n * 0.4; } return { s, S: [...S] }; }, ha = help(own, w), hd = help(w || 99, own);
  const sg = lead && lead.own === ME && O.form === "sig" ? 1.04 : 1;
  const td = Zd.def > 0 && A.some((f) => f.r === "air") ? Zd.def / 2 : Zd.def, a = (a0 + ha.s) * (1 + enc) * EDG[edge] * sg * (amb ? 0.88 : 1), d = (z.n * (1 + td + (home ? 0.25 : 0)) + D.reduce((s, f) => s + f.n * sk(f.st.d) * (f.r === "wall" ? 1.25 : 1) * (f.act === "def" ? 1.35 : f.act === "amb" ? 1.4 : 1) * (1 + td * 0.5) * (f.own === ME && O.form === "sig" ? 1.04 : 1), 0) + hd.s) * (cut ? 0.8 : 1);
  return { a, d: Math.max(0.5, d), enc, cut, edge, ally: ha.S, dally: hd.S, D, af, df, amb };
}
// 화면에 보일 승산: 우세 · 백중 · 열세
export const oddsN = (r) => (r >= 1.2 ? "우세" : r >= 0.88 ? "백중" : "열세");
export function odds(O, i, A) { const c = clash(O, i, A); return { r: c.a / c.d, ...c }; }

// ── 다른 나라와 기계제국의 계획 ──
export function planTurn(O) {
  const Zd = zonesOf(O.p), Z = O.Z, o = orr(O), K = DK[O.diff] || DK.mid; O.turn++; O.sc = []; for (const f of O.F) clearTo(f); let onMe = 0; const maxMe = O.turn < 3 ? 0 : O.p > 2 || O.turn > 8 ? 2 : 1;
  for (const f of O.F) {
    if (f.own !== EMP || f.fix || f.n < f.m * 0.5) continue; const R = reachOf(O, f), L = [], cap = O.cap[f.own], ncap = Zd[cap].adj, fear = f.own === EMP ? 0.95 : 1.05;
    // 본거지 곁에 적이 와 있으면 돌아와 지킨다
    const near = O.F.some((g) => foes(O, g.own, f.own) && !g.fix && ncap.includes(g.at)); if (near && f.at !== cap && R[cap] && !O.F.some((g) => g !== f && g.own === f.own && (g.at === cap || g.to === cap))) { orderTo(O, f, cap); continue; }
    if (near && f.at === cap && !O.F.some((g) => g !== f && g.own === f.own && g.at === cap)) continue;
    for (const k in R) {
      const i = +k, z = Z[i]; if (i === f.at || allied(O, f.own, z.own) || z.own && !foes(O, f.own, z.own) || O.F.some((g) => g !== f && g.own === f.own && g.to === i)) continue; if (z.own === ME && f.own === EMP && onMe >= maxMe) continue; if (z.own === ME && Zd[i].home && O.turn < 7) continue;
      const c = clash(O, i, [f]), r = c.a / (c.d * (1 + (rnd(o) - 0.5) * 2 * K.iq)); if (r < fear) continue;
      L.push({ i, s: Math.min(r, 2) + (Zd[i].key ? 0.5 : 0) + (z.own === EMP ? 0.7 : 0) + (z.own === ME ? 0.5 * O.agg : 0) + (z.own === ME && isNat(f.own) ? 0.6 : 0) + (O.cap[z.own] === i ? 0.8 : 0) - (R[k].length - 2) * 0.2 + rnd(o) * 0.9 });
    }
    L.sort((a, b) => b.s - a.s); if (L[0]) { orderTo(O, f, L[0].i, "at"); if (Z[L[0].i].own === ME && f.own === EMP) onMe++; continue; }
    // 칠 곳이 없으면 맞닿은 전선으로 옮긴다
    const front = Object.keys(R).map(Number).filter((i) => i !== f.at && allied(O, f.own, Z[i].own) && Zd[i].adj.some((j) => foes(O, f.own, Z[j].own) || !Z[j].own)); const me = Zd[f.at].adj.some((j) => foes(O, f.own, Z[j].own)); if (!me && front.length) orderTo(O, f, front[(rnd(o) * front.length) | 0]);
  }
  for (const k of [...O.nats, ME]) if (O.cap[k] !== undefined) natPlan(O, k, o, K);
  look(O);
}
// 나라의 계획: 여러 함대가 힘을 모아 한 곳을 친다(한 차례에 두 곳까지). 남은 함대는 수도를 지키거나 비어 있는 전선으로 간다
function natPlan(O, k, o, K) {
  const Zd = zonesOf(O.p), Z = O.Z, cap = O.cap[k], M = O.F.filter((f) => f.own === k && (k !== ME || f.auto) && !f.fix && f.n >= f.m * 0.5), R = new Map(M.map((f) => [f, reachOf(O, f)])), free = () => M.filter((f) => f.to < 0 && !f.stay); for (const f of M) f.stay = 0;
  const danger = O.F.some((g) => foes(O, g.own, k) && !g.fix && Zd[cap].adj.includes(g.at)), L0 = M.slice().sort((a, b) => (b.r === "wall") - (a.r === "wall") || (b.at === cap) - (a.at === cap)); { let need = danger ? 2 : k === ME ? 0 : 1; for (const f of L0) if (need && R.get(f)[cap]) { need--; f.stay = 1; if (f.at !== cap) orderTo(O, f, cap); } }
  let onMe = 0; for (let g = 0; g < 2; g++) {
    const T = new Set(), L = []; for (const f of free()) for (const i in R.get(f)) T.add(+i);
    for (const i of T) {
      const z = Z[i]; if (allied(O, k, z.own) || i === O.cap[EMP] && (k === ME || !allied(O, ME, k)) || z.own && !foes(O, k, z.own) || O.F.some((q) => q.own === k && q.to === i) || z.own === ME && (onMe || O.turn < 3 || Zd[i].home && O.turn < 7)) continue;
      const C = free().filter((f) => R.get(f)[i]).sort((a, b) => R.get(a)[i].length - R.get(b)[i].length || b.n - a.n), A = []; let r = 0; const q = 1 + (rnd(o) - 0.5) * 2 * K.iq; for (const f of C.slice(0, 4)) { A.push(f); const c = clash(O, i, A); if ((r = c.a / (c.d * q)) >= 1.15) break; } if (r < 1.05) continue;
      L.push({ i, A, s: Math.min(r, 2) - A.length * 0.15 + (Zd[i].key ? 0.5 : 0) + (z.own === EMP ? 0.7 : 0) + (z.own === ME ? 0.5 * O.agg : 0) + (O.cap[z.own] === i ? 0.8 : 0) + rnd(o) * 0.9 });
    }
    L.sort((a, b) => b.s - a.s); if (!L[0]) break; for (const f of L[0].A) orderTo(O, f, L[0].i, "at"); if (Z[L[0].i].own === ME) onMe++;
  }
  for (const f of free()) { const edge = (i) => Zd[i].adj.some((j) => foes(O, k, Z[j].own) || !Z[j].own), cnt = (i) => M.reduce((a, g) => a + (g !== f && (g.to >= 0 ? g.to === i : g.at === i) ? 1 : 0), 0), c = Object.keys(R.get(f)).map(Number).filter((i) => Z[i].own === k).map((i) => ({ i, s: (edge(i) ? 1 : 0) - cnt(i) * 0.7 + (i === f.at ? 0.4 : 0) + rnd(o) * 0.2 })).sort((a, b) => b.s - a.s)[0]; if (c && c.i !== f.at) orderTo(O, f, c.i); }
  for (const f of M) delete f.stay;
}
export const landOf = (O, w) => O.Z.reduce((a, z) => a + (z.own === w ? 1 : 0), 0);

// ── 차례를 끝낸다 ── i 는 내가 드론으로 싸운 곳(없으면 −1). O.rep = 이번에 벌어진 일(지도가 이걸 보고 움직임과 싸움을 보여 준다)
export function endTurn(O, i = -1, res = "", ratio = 0.6) {
  const Zd = zonesOf(O.p), Z = O.Z, o = orr(O), rep = (O.rep = { mv: [], bt: [] }), lg = (O.log = []), PT = { v: 0 }, live = (f) => f.n > 0.3, seen = Z.map((_, k) => vis(O, k)), name = (w) => (w === ME ? "우리" : w === EMP ? "기계제국" : w ? natBy(w).s2 : ""); for (const f of O.F) f.done = 0; rep.n0 = Object.fromEntries(O.F.map((f) => [f.id, f.n])); rep.z0 = Z.map((z) => z.n); rep.bm = [];
  const go = (f) => { rep.mv.push({ f: f.id, path: f.path }); };
  const back = (f, from) => { const h = Zd[from].adj.find((j) => Z[j].own === f.own); f.at = h !== undefined ? h : O.cap[f.own] ?? 0; clearTo(f); };
  const hurt = (f, q) => { f.n = Math.max(0, f.n * (1 - q * clamp(1.12 - f.st.t * 0.02, 0.6, 1))); if (f.n < f.m * 0.22) { f.n = f.m * 0.22; f.fix = 3; f.at = O.cap[f.own] ?? 0; clearTo(f); return 1; } return 0; };
  // 0) 폭격: 옆 땅의 적을 줄인다
  for (const f of O.F) if (f.act === "bom") { const z = Z[f.tg], q = clamp(0.3 * sk(f.st.a) * (f.n / f.m), 0.12, 0.5); rep.bm.push({ f: f.id, i: f.tg }); z.n = Math.max(0.5, z.n * (1 - q)); for (const g of O.F) if (g.at === f.tg && !g.fix && !allied(O, g.own, ME)) g.n = Math.max(g.m * 0.25, g.n * (1 - q * 0.6)); if (isNat(z.own) && !foes(O, ME, z.own)) chRel(O, z.own, -35); PT.v += 3; lg.push({ i: f.tg, sd: 1, t: `폭격으로 ${Math.round(q * 100)}% 줄였다` }); }
  // 1) 이동과 돕기는 싸움보다 먼저 닿는다
  for (const f of O.F) if (f.to >= 0 && f.k !== "at") { go(f); if (f.k === "mv" && allied(O, f.own, Z[f.to].own)) { const a = f.act; f.at = f.to; clearTo(f); if (a) f.act = a; } else if (f.k === "aid") f.done = 1; }
  // 2) 싸움: 우리 공격 → 드론으로 막은 곳 → 나머지. 먼저 맞아 물러난 함대의 공격은 없던 일이 된다
  const G = [], add = (f) => { let g = G.find((q) => q.to === f.to && q.own === f.own); if (!g) G.push((g = { to: f.to, own: f.own, A: [] })); g.A.push(f); }; for (const f of O.F) if (f.k === "at") add(f); G.sort((a, b) => (b.own === ME) - (a.own === ME) || (b.to === i) - (a.to === i) || (b.own > 1) - (a.own > 1));
  for (const g of G) {
    const z = Z[g.to], w = z.own, A = g.A.filter((f) => f.k === "at" && f.to === g.to && !f.fix && live(f)); if (!A.length || allied(O, g.own, w)) { for (const f of A) clearTo(f); continue; } if (isNat(w) && g.own !== EMP && g.own !== ME && !foes(O, g.own, w)) { for (const f of A) clearTo(f); continue; }
    const c = clash(O, g.to, A, g.own), mine = g.own === ME, drone = i === g.to && (mine || w === ME || c.D.some((f) => f.own === ME)), sp = 0.24 - 0.008 * Math.min(12, A[0].st.t), win = drone ? (mine ? res === "win" : res !== "win") : c.a * (1 + (rnd(o) - 0.5) * sp) >= c.d, r = drone ? (win ? Math.max(1.3, c.a / c.d) : Math.min(0.75, c.a / c.d)) : c.a / c.d, sup = c.ally, wasMe = w === ME || c.D.some((f) => f.own === ME), aid = c.D.filter((f) => f.k === "aid");
    if (mine && isNat(w)) { const was = allied(O, ME, w); chRel(O, w, was ? -80 : -35); for (const n of O.nats) if (n !== w) chRel(O, n, O.war[pk(n, w)] ? 8 : -4); }
    rep.bt.push({ i: g.to, own: g.own, d: w, win: win ? 1 : 0, from: A.map((f) => f.at), f: A.map((f) => f.id), df: c.D.map((f) => f.id), see: seen[g.to] || mine ? 1 : 0 }); z.fought++; for (const f of A) go(f);
    const la = drone && mine ? (1 - ratio) * 0.7 : win ? clamp(0.3 / r, 0.06, 0.34) : clamp(0.42 / Math.max(0.5, r) * 0.8, 0.3, 0.6), ld = drone && !mine ? (1 - ratio) * 0.7 : win ? clamp(0.3 * r, 0.35, 0.7) : clamp(0.3 * r, 0.05, 0.3);
    if (win) {
      for (const f of c.D) { if (!hurt(f, ld)) { if (f.k === "aid") clearTo(f); else back(f, g.to); } } let s = 0; for (const f of A) { const gone = hurt(f, la); if (!gone) { f.at = g.to; s += f.n; } clearTo(f); }
      z.own = g.own; z.n = Math.max(1.2, Math.round((g.own === EMP ? 1.4 + s * 0.12 : 2 + s * 0.15) * 10) / 10); z.sh = null; delete z.hot; if (w !== ME && w && O.cap[w] === g.to) { const L = Z.filter((q) => q.own === w).sort((a, b) => b.n - a.n)[0]; if (L) O.cap[w] = L.i; else { delete O.cap[w]; O.F = O.F.filter((f) => f.own !== w); if (isNat(w)) lg.push({ i: g.to, sd: 0, t: `${name(w)} 함대가 이 행성을 떠났다` }); } }
      if (mine && w === EMP) for (const j of Zd[g.to].adj) if (isNat(Z[j].own)) chRel(O, Z[j].own, 3);
    } else { for (const f of A) { hurt(f, la); clearTo(f); } for (const f of c.D) { hurt(f, ld); if (f.k === "aid") clearTo(f); } z.n = Math.max(0.6, z.n * (1 - ld * 0.8)); }
    if (!win) for (const f of aid) if (isNat(w)) chRel(O, w, 26);
    if (win) for (const f of aid) if (isNat(w)) chRel(O, w, 12);
    if (mine) { O[win ? "zw" : "zl"]++; PT.v += win ? 6 + Math.min(12, c.d * 0.75) : 3; } else if (wasMe) { O[win ? "zl" : "zw"]++; PT.v += win ? 2 : 5 + Math.min(9, c.a * 0.6); }
    const who = name(g.own); if (mine) lg.push({ i: g.to, sd: win ? 1 : -1, t: win ? "차지했다" : "밀려났다" }); else if (w === ME) lg.push({ i: g.to, sd: win ? -1 : 1, t: win ? `${who}에게 뺏겼다` : c.amb ? `매복에 걸린 ${jo(who, "을", "를")} 물리쳤다` : `${jo(who, "을", "를")} 막아 냈다` }); else if (aid.length || c.dally.includes(ME)) lg.push({ i: g.to, sd: win ? -1 : 1, t: win ? `${jo(name(w), "을", "를")} 돕다 밀렸다` : `${jo(name(w), "을", "를")} 지켜 냈다` }); else if (seen[g.to] && win) lg.push({ i: g.to, sd: 0, t: w ? `${jo(who, "이", "가")} ${name(w)} 땅을 뺏었다` : `${jo(who, "이", "가")} 자리를 잡았다` });
  }
  for (const f of O.F) if (f.k === "aid") { chRel(O, Z[f.to].own, 6); clearTo(f); }
  // 3) 채우기: 이어진 땅은 병력이 늘고, 함대는 제 땅에서 고쳐진다. 기계제국 본거지는 딸린 땅이 줄면 함께 약해진다
  for (const z of Z) { if (!z.own) continue; const c = O.cap[z.own] === z.i, L = linkedTo(O, z.own, z.i), e = z.own === EMP, k = e ? O.Pk : 1, cap = (c ? (e ? (4.5 + landOf(O, EMP) * 0.95) * clamp(1.3 - O.turn * 0.015, 0.6, 1) : z.own === ME ? 12 : 8) : (Zd[z.i].key ? 6.5 : 5) * (z.own > 1 ? 0.55 : 1)) * k; if (z.n < cap && L) z.n = Math.min(cap, z.n + (c ? 0.9 : 0.45) * k); else if (c && e && z.n > cap) z.n = Math.max(cap, z.n - 1); z.n = Math.round(z.n * 10) / 10; }
  for (const f of O.F) { if (f.fix) { f.at = O.cap[f.own] ?? f.at; f.fix--; } const w = Z[f.at].own; if (!allied(O, f.own, w)) { back(f, f.at); } f.n = Math.round(Math.min(f.m, f.n + f.m * (f.fix || f.at === O.cap[f.own] ? 0.16 : w === f.own ? 0.09 : 0.05) * (f.own === EMP ? 0.85 + 0.03 * O.p : f.r === "main" ? 1.5 : 1)) * 10) / 10; }
  // 기계제국은 오래 끌수록 함대를 늘린다. 나라끼리의 다툼도 때때로 바뀐다
  if (O.cap[EMP] !== undefined && O.turn % (O.p > 3 ? 8 : 10) === 0 && O.F.filter((f) => f.own === EMP).length < 4 + (O.p > 3 ? 1 : 0)) { const X = FF.FOES[O.p]; O.F.push({ id: O.fid++, own: EMP, at: O.cap[EMP], n: Math.round(7 * O.Pk), m: Math.round(8.5 * O.Pk), nm: EMPN[O.F.length % 4], fl: "", st: { a: X.a, d: X.d, s: X.s, t: X.t }, to: -1, path: null, k: "", fix: 0, form: ["atk", "def", "str"][(rnd(o) * 3) | 0] }); lg.push({ i: O.cap[EMP], sd: -1, t: "기계제국이 새 함대를 냈다" }); }
  if (O.turn % 6 === 0) { const N = O.nats.filter((k) => O.cap[k] !== undefined); O.war = {}; if (N.length > 1 && landOf(O, EMP) < Z.length * 0.4) { const a = (rnd(o) * N.length) | 0, b = (a + 1 + ((rnd(o) * (N.length - 1)) | 0)) % N.length; O.war[pk(N[a], N[b])] = 1; } }
  // 관계는 가만두면 식고, 우리가 너무 커지면 이웃이 경계한다
  { const m = landOf(O, ME), avg = Z.length / (O.nats.length + 2); for (const k of O.nats) { const b = O.cap[k] !== undefined && Z.some((z) => z.own === k && Zd[z.i].adj.some((j) => Z[j].own === ME)); chRel(O, k, (relOf(O, k) >= 50 ? -0.8 : 0) + (b && m > avg * 1.8 ? -1.5 : 0)); } }
  O.pt = Math.round((PT.v + landOf(O, ME) * 0.45) * 1.3);   // 싸움에서 번 것 + 우리 땅에서 들어오는 것
  judge(O); if (!O.over) planTurn(O);
}
function judge(O) {
  const Z = O.Z, core = Z[Z.length - 1];
  if (Z[0].own !== ME) O.over = { win: false, why: "home" };
  else if (core.own !== EMP && allied(O, ME, core.own)) O.over = { win: true, why: "core" };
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
  { n: "태양 폭발", d: "때때로 모든 배의 방패가 벗겨진다", tip: "방패가 없다. 지금 쏴라", cn: "그늘막", cd: "태양 폭발에도 우리 방패는 멀쩡하다", say: "o|태양이 터져요! 다들 방패 날아가요.", T0: 38, C: 72, D: 14 },
  { n: "산성비", d: "비가 오면 방패 없는 배부터 녹는다", tip: "방패 벗겨진 적부터 노려라", cn: "코팅제", cd: "산성비에 우리 배는 안 녹는다", say: "c|비 온다. 맞으면 배가 녹아.", T0: 34, C: 66, D: 18 },
  { n: "지상 포격", d: "지구 방어포가 우리를 거든다", tip: "지구에서 쏘아 올린다", cn: "포대 증설", cd: "지상 포격이 두 배가 된다", say: "o|지상에서 쏴 준대요. 비켜 계세요!", T0: 42, C: 60, D: 8 },
  { n: "모래 폭풍", d: "먼지가 끼면 함포가 잘 안 맞는다", tip: "가까이 붙어서 싸워라", cn: "먼지 안경", cd: "모래 폭풍에도 우리 포는 잘 맞는다", say: "c|먼지 온다. 안 보이면 붙어서 쏴.", T0: 36, C: 70, D: 20 },
  { n: "중력 파도", d: "목성이 배를 아래로 끌어당긴다", tip: "전열이 흐트러진다", cn: "무거운 닻", cd: "중력 파도에 우리 배는 안 끌려간다", say: "o|배가 가라앉아요! 목성이 당기고 있어요.", T0: 40, C: 68, D: 14 },
  { n: "고리 파편", d: "고리에서 바위가 쏟아져 들어온다", tip: "바위를 피해라", cn: "파편 몰이", cd: "바위가 적 쪽으로만 날아간다", say: "c|바위 쏟아진다! 고개 숙여.", T0: 32, C: 58, D: 12 },
  { n: "초속 돌풍", d: "바람이 불면 모두 훨씬 빨라진다", tip: "바람을 타고 파고들어라", cn: "순풍 돛", cd: "돌풍이 불면 우리만 빨라진다", say: "o|바람 불어요! 꽉 잡으세요.", T0: 34, C: 64, D: 16 },
];
const DEPQ = ["des:aa", "cru", "cru:shd", "bat"];
// 포인트와 강화는 행성이 바뀌어도 쌓인다. st.fl = { bp 포인트, L: { 함대: { atk, def, spd, trn } } } · lv 는 지금 고른 함대(id)의 단계
export const fleetOf = (st, id) => {
  const f = st.fl && typeof st.fl === "object" ? st.fl : (st.fl = {}), fs = FF.fsOf(st), at = id || st.orb && st.orb.flt || fs.last || "pole"; f.bp = Math.max(0, +f.bp || 0);
  if (!f.L) {   // 예전 저장: 행성마다 새로 모으던 강화와 훈장을 옮긴다
    const o = f.lv && typeof f.lv === "object" ? f.lv : {}, v = {}; for (const k in UPG) v[k] = f.v20 ? o[k] | 0 : Math.ceil((o[k] | 0) * 3.3); f.L = { [at]: v };
    for (const q in fs.up || {}) { const u = fs.up[q], t = f.L[q] || (f.L[q] = {}); for (const [a, b] of [["a", "atk"], ["d", "def"], ["s", "spd"], ["t", "trn"]]) t[b] = (t[b] | 0) + 2 * (u[a] | 0); }
    f.bp += 12 * (fs.pt | 0); delete fs.up; delete fs.pt; delete f.v20; delete f.up; delete f.q; delete f.n;
  }
  for (const q in FF.OLDFL) if (f.L[q]) { for (const k in UPG) for (let n = Math.min(f.L[q][k] | 0, UPG[k].max) - 1; n >= 0; n--) f.bp += Math.floor(UPG[k].c + UPG[k].s * n); delete f.L[q]; }   // 없어진 함대에 쓴 포인트는 돌려준다
  f.lv = f.L[at] || (f.L[at] = {}); for (const k in UPG) f.lv[k] = clamp(f.lv[k] | 0, 0, UPG[k].max); return f;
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
// ── 통신 ── 이번 차례에 지도 위로 뜨는 말들 [{ f 말하는 함대, who, t, me 지휘관 }]. 적은 말하지 않는다
const ro = (w) => { const c = (w.charCodeAt(w.length - 1) - 0xac00) % 28; return w + (c > 0 && c !== 8 ? "으로" : "로"); };
export function radio(O) {
  const L = [], f = myF(O), Zd = zonesOf(O.p), nm = (i) => Zd[i].name, pick = (A, s) => A[Math.abs((s * 7 + O.turn) | 0) % A.length], say = (g, t) => L.push({ f: g.id, who: g.nm, t }); if (!f || O.over) return L;
  const home = attacks(O, 0), best = targets(O, "at").find((q) => !q.war && q.r >= 1.05), hit = O.Z.find((z) => z.i && z.own === ME && attacks(O, z.i).length), core = Zd.length - 1, cp = (t) => L.push({ f: f.id, who: "", me: 1, t });
  if (home.length) cp("기지로 적이 오고 있어요. 돌아가서 막아야 합니다."); else if (f.fix) cp(`배를 고치는 중입니다. ${f.fix}차례만 기다려 주세요.`); else if (f.n < f.m * 0.45) cp("배가 많이 상했어요. 기지 쪽으로 빠져서 고치는 게 좋겠습니다."); else if (best && best.i === core) cp("본거지가 약해졌어요. 지금 치면 끝낼 수 있습니다."); else if (hit) cp(`${nm(hit.i)} 쪽으로 적이 옵니다. 그 옆에 매복하면 뒤를 칠 수 있어요.`); else if (best) cp(`${nm(best.i)}, 지금이면 이길 수 있어요.`); else cp(pick(targets(O, "bom").some((q) => !q.war) ? ["정면은 버겁습니다. 먼저 폭격해서 수를 줄이죠.", "저쪽 수가 많아요. 매복하고 있다가 나오면 치는 건 어때요?"] : ["여기는 조용하네요. 앞쪽으로 자리를 옮겨 보죠.", "당장 부딪힐 적은 없어요. 배를 고칠 시간은 벌었습니다.", "주변 함대들이 먼저 움직이고 있어요. 우리도 앞으로 가 볼까요?"], 0));
  const near = (g) => Math.hypot(Zd[g.at].pos[0] - Zd[f.at].pos[0], Zd[g.at].pos[1] - Zd[f.at].pos[1]), G = O.F.filter((g) => g !== f && !g.fix && vis(O, g.at) && g.own !== EMP && !foes(O, g.own, ME)).sort((a, b) => !!b.auto - !!a.auto || allied(O, b.own, ME) - allied(O, a.own, ME) || near(a) - near(b)); let n = 0;
  for (const g of G) {
    if (n >= 4) break; const to = g.to >= 0 ? nm(g.to) : "", s = g.id, me = g.own === ME;
    if (g.k === "at" && O.Z[g.to].own !== ME) say(g, g.r === "fast" ? pick([`${ro(to)} 먼저 들어간다. 늦지 마라.`, `길이 비었다. ${ro(to)} 빠진다.`], s) : g.r === "gun" ? `${to}, 사거리에 들어왔다. 쏘기 시작한다.` : g.r === "air" ? `전투기부터 띄운다. 목표는 ${to}.` : pick([`${ro(to)} 간다. 뒤를 부탁한다.`, `우리가 ${jo(to, "을", "를")} 치겠다.`, me ? `${to} 쪽은 우리가 맡을게요.` : `${to}에서 한판 붙는다.`], s));
    else if (g.k === "mv") say(g, pick([`${ro(to)} 자리를 옮긴다.`, `${to} 쪽이 비었다. 우리가 채운다.`], s)); else if (g.r === "wall" || g.auto) say(g, pick([`${nm(g.at)}, 여기는 우리가 지킨다.`, "아직 조용하다. 계속 지켜보겠다."], s)); else continue; n++;
  }
  return L;
}
// 지금 드론으로 참전할 수 있는 땅들: 내 함대가 닿는 싸움. 명령한 곳이 맨 앞
export const dronesAt = (O) => { const od = orderOf(O), f = myF(O), R = f ? reachOf(O, f) : {}; return O.Z.map((z) => z.i).filter((i) => (od && od.i === i || attacks(O, i).length && R[i] && allied(O, ME, O.Z[i].own) || R[i] && (!O.Z[i].own || foes(O, ME, O.Z[i].own))) && !zoneBlock(O, i)).sort((a, b) => (od && od.i === b) - (od && od.i === a) || attacks(O, b).length - attacks(O, a).length).slice(0, 6); };
// 드론으로 참전할 수 있는 곳인가. 돌려주는 값: "" 이면 가능, 아니면 이유
export function zoneBlock(O, i) {
  const w = O.Z[i].own; if (O.over) return "전황이 끝났습니다";
  if (w === ME) return attacks(O, i).length ? "" : "지금은 조용하다";
  if (!myFl(O).some((f) => f.to === i) && !canSend(O, i).length) return "닿는 함대가 없다";
  if (allied(O, ME, w) && !attacks(O, i).length) return "동맹의 땅이다"; return "";
}
// 드론 출격 전에: 내 함대를 그곳으로 보낸다 (공격 또는 방어)
export function commit(O, i) { const od = orderOf(O); if (od && od.i === i && od.k !== "bom" && od.k !== "mv" || command(O, "at", i) || command(O, "def", i)) return; const f = canSend(O, i)[0]; if (f) { undo(O); orderTo(O, f, i); if (f.k === "mv") f.k = "aid"; } }
// 드론으로 싸운 결과를 반영하고 차례를 끝낸다. res: win | lose
export function zoneResult(O, i, res, ratioA = 0.6) { O.in = -1; endTurn(O, i, res, clamp(ratioA, 0.1, 1)); }
// 행성 하나 끝: 정산. 돌려주는 값 = { p, win, took, over, lives, t, zw, zl, why, epi }
export function finishOrbit(st, forced) {
  const O = st.orb; if (!O) return null;
  if (!O.over && forced) O.over = { win: false, why: forced };
  if (!O.over) return null;
  const p = O.p, win = O.over.win;
  if (win) { st.done[p] = 1; st.stats.won++; if (conquered(st) === 7) st.over = "win"; }
  else { st.lives--; st.stats.lost++; st.tries[p]++; if (st.lives <= 0) st.over = "lose"; }
  const rep = { p, win, took: win, over: st.over, why: O.over.why, lives: st.lives, t: Math.round(O.t), zw: O.zw, zl: O.zl, epi: win ? STORY[p].epi : "" };
  st.rel = O.rel; st.at = -1; st.orb = null;
  return rep;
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
  const k = kOf(tk), rl = rOf(tk), C = CL[k], hk = HPK * (HPC[k] || 1) * (side ? 1.2 * FOE_UP[B.p] : 1), s = { id: B.S.length, side, k, fl, x, y, z, yaw, pit: 0, rol: 0, sp: C.v * 0.35, yr: 0, pr: 0, hp: C.hp * hk, hpM: C.hp * hk, sh: C.sh * hk, shM: C.sh * hk, shT: 99, r: C.len * 0.5, dead: 0,
    tgt: -1, fT: rnd(B) * 0.6, fc: [], ff: [], bc: 0.2 + rnd(B) * 0.4, bT: 0, bt: -1, bx: 0, by: 0, bz: 0, tcd: rnd(B) * 0.5, mcd: 3 + rnd(B) * 8, fi: 0, fh: C.hang || 0, lcd: 0, rcd: 0, warp: 0, slot: [0, 0, 0], thr: 0.7, bdmg: 1, mine: 0, lk: 1, vk: 1, tuk: 1, nosh: 0, wp: wpOf(k), rl, cov: 1, covBy: -1, hid: 0, fixT: -1 };
  if (rl) { s.wp.mod = 1; s.mh = s.hpM * 0.4; }
  B.S.push(s); return s;
}
// 대형에 맞춰 함대 안의 자리를 다시 매긴다
function formSlots(B, f) { const F = B.fm && B.fm[f.side]; for (const id of f.ships) { const s = B.S[id]; s.slot = F ? FF.shape(F.form, s.slot0, s.k, s.rl) : s.slot0.slice(); } const o = B.S[f.ships[0]].slot.slice(); for (const id of f.ships) { const q = B.S[id].slot; for (let j = 0; j < 3; j++) q[j] -= o[j]; } }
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
  for (const id of f.ships) { const s = B.S[id], [lx, ly, lz] = s.slot; s.x = x + lx * cs + lz * sn; s.y = y + ly; s.z = z - lx * sn + lz * cs; s.yaw = yaw; s.pit = 0; }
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
  const p = spec.p, K = DK[spec.diff] || DK.mid;
  const B = { p, seed: spec.seed ^ 0x5bd1e995, t: 0, dur: (600 + p * 15) * (spec.cmd ? 1.2 : 1), diff: spec.diff, strat: "", S: [], FI: [], M: [], F: [], ev: [], pev: [], sch: [], wantEv: false, over: null, K, fk: [0, 0], wk: { tur: 0, gen: 0, eng: 0, brg: 0 }, ref: {}, br: {}, noRe: 0, rep: 0, auto: 1,
    in: { dthr: 0, yaw: 0, pit: 0, fire: 1, msl: 1 }, lock: -1, kills: 0, mkill: 0, lost: 0, mdmg: 0, aces: 0, fid: 0, rq: [[], []], pwT: [1, 1], nid: 0, sk: 0, spec, hex: spec.cmd || spec.hex ? 1 : 0, terr: null };
  B.terr = FF.terrOf(p, (spec.seed ^ Math.imul(spec.zi + 1, 0x9e3779b1)) | 0);
  const sc = SCEN[spec.scen] || SCEN.ambush;
  const mA = clamp(0.5 + spec.a / 8, 0.55, 1.6), mE = clamp(0.5 + spec.e / 8, 0.55, 1.7) * K.n * FOE_K[p];
  for (const sd of [0, 1]) { const s = mkShip(B, sd, "sta", -1, STA[sd][0], 0, STA[sd][2], sd ? -PI / 2 : PI / 2); if (sd && sc.tg !== "sta") { s.hp *= 0.55; s.hpM *= 0.55; s.sh *= 0.55; s.shM *= 0.55; } s.sp = 0; if (B.hex) s.x *= 1.14; B[sd ? "foeSta" : "mySta"] = s.id; }
  // 대형과 이름난 함대: B.fm[편] = { form 바탕 대형, sig 고유 대형, q 훈련도, st 능력치 }
  const dA = FF.depOf(spec.dep), dE = spec.foe || FF.foeDeploy(p, !!spec.core, spec.diff, B.seed, ""), FL = FF.fleetById(spec.flt && spec.flt.id);
  B.fm = [{ form: FF.BASEFORM(dA.form, FL), sig: dA.form === "sig" && FL ? FL.sig : null, q: spec.flt ? FF.drillOf(spec.flt.t) : 0.6, st: spec.flt || null, F: FL, cells: dA.cells, re: 0 }, { form: dE.form, sig: null, q: dE.q, st: dE.st, F: null, cells: dE.cells, re: 0 }]; B.fxT = 0;
  for (let sd = 0; sd < 2; sd++) for (let i = 0; i < 5; i++) {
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
  for (let i = 0; i < 3; i++) B.rq[0].push({ t: 110 + i * 105, tpl: WAVE[i % 4].slice() });
  for (let i = 0; i < 4; i++) B.rq[1].push({ t: (80 + i * 88 / K.agg) * B.up.late, tpl: scaleTpl(B, i % 2 ? WAVE[i % 4] : FTPL[p], mE), name: "증원 함대" });
  B.fc = { sd: 1, style: wpick(B, Object.keys(FSTY), Object.keys(FSTY).map((k) => FSTY[k].dw[spec.diff] ?? (FSTY[k].dw.normal + FSTY[k].dw.hard) / 2)), plan: "", next: 2, hist: [], K };
  B.ac = { sd: 0, style: "rush", plan: "", next: 2, hist: [], K: AK };
  for (const sd of [0, 1]) { B.pwT[sd] = 0; for (const s of B.S) if (s.side === sd && CAPK.includes(s.k)) B.pwT[sd] += CL[s.k].pw; for (const w of B.rq[sd]) for (const k of w.tpl) B.pwT[sd] += CL[kOf(k)].pw; }
  B.fr = [0, 1, 2].map(() => ({ v: 0, r: 0, b: 0, st: 0, v0: 0, nt: 25, a: 0, e: 0, me: 0 })); B.frT = 0; B.stT = [30, 34]; B.pw0 = [power(B, 0), power(B, 1)]; B.dr = { x: 0, z: 0, on: 0 };
  B.rl = [{}, {}]; B.rl0 = [{}, {}]; B.rk = [1, 1]; B.lag = [0, 0]; B.raid = [null, null]; B.rdT = [40, 58]; B.rlT = 0; for (const s of B.S) if (s.rl) B.rl0[s.side][s.rl] = (B.rl0[s.side][s.rl] || 0) + 1; roleTick(B, 9); bossInit(B);
  { let q = (spec.seed ^ 0x2f6e2b1) | 0; const r = () => { q = (q + 0x6d2b79f5) | 0; let t = Math.imul(q ^ (q >>> 15), q | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; { const C = FH.CREW.filter((id) => FH.heroById(id).n !== WHO), n = (r() * C.length) | 0; B.cd = [0, 1, 2].map((i) => C[(i + n) % C.length]); } B.hq = spec.hero ? spec.hero.map((h) => ({ ...h })) : FH.planHeroes(r, B.cd); }
  initScen(B, sc); for (let i = 0; i < 90; i++) apart(B, 0.1); formTick(B, 9);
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
  if (src && src.fa && !src.me) dmg *= src.fa; if (e.fd) dmg *= e.fd;
  if (e.mkT > B.t) dmg *= 1.6;
  if (EASE[B.p] !== 1) dmg *= e.side ? EASE[B.p] : 1 / EASE[B.p];
  if (!e.side && !e.me) dmg *= 1.14;   // 적 포가 조금 더 맵다
  if (!e.side) dmg *= FOE_UP[B.p];
  if (!e.side && B.gm) dmg *= B.gm.dmg; else if (e.side && B.up) dmg *= B.up.gun;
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
    const r = B.raid[sd]; if (r && (B.t > r.end || !roleOn(B.S[r.id]))) B.raid[sd] = null;
    if ((B.rdT[sd] -= dt) > 0) continue; B.rdT[sd] = (sd ? 62 / B.K.agg : 74) + rnd(B) * 24; if (B.lag[sd]) B.rdT[sd] *= 1.7;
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
  if (o.k === "line" && B.hex && f.cell >= 0) { const H = FF.HX[f.cell]; return { x: H.x, y: f.ly || 0, z: H.z, stand: 200, mv: 1, atk: 1 }; }
  if (o.k === "line") { const sg = f.side ? -1 : 1, back = GAP + (B.hex ? 0 : 110) + (f.lb || 0) + (f.cell === undefined && f.ships.includes(B.foeFlag) ? 420 : 0); return { x: laneX(B, f.ln) - sg * back, y: f.ly || 0, z: LZ[f.ln] + (f.lo || 0), stand: 240, mv: 1, atk: 1 }; }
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
  if (B.hex && !f.eng) vw *= CRZ;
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
  const f = B.F[s.fl], L = fleetLead(B, f); if (!L || L === s) return;
  const cs = Math.cos(L.yaw), sn = Math.sin(L.yaw), lx = s.slot[0] - L.slot[0], lz = s.slot[2] - L.slot[2]; let tx = L.x + lx * cs + lz * sn, tz = L.z - lx * sn + lz * cs, ty = L.y + s.slot[1] - L.slot[1];
  const q = B.fm[s.side].q, wb = (1 - q) * (B.t < (f.shk || 0) || B.t < B.fm[s.side].re ? 520 : 260) * (B.cmd ? 0.3 : 1); K *= 0.65 + 0.6 * q; tx += Math.sin(B.t * 0.31 + s.id * 2.1) * wb; ty += Math.sin(B.t * 0.23 + s.id * 1.3) * wb * 0.4; tz += Math.cos(B.t * 0.27 + s.id * 3.7) * wb;   // 훈련이 덜 되면 줄이 비뚤다
  const d = Math.hypot(tx - s.x, ty - s.y, tz - s.z), V = CL[s.k].v;
  const vw = clamp(L.sp + d * 0.35, 0, V * (B.hex && !f.eng ? 1.9 : 1.1));
  if (B.cmd && B.hex) { const a = L.sp < 14 ? 190 : 70; s.pk = d < a + (s.pk ? 150 : 0) && L.sp < 14 ? 1 : 0; if (s.pk) park(s, faceOf(B, s), dt, K); else if (d < 70) steer(s, s.x + Math.sin(L.yaw) * 300, s.y, s.z + Math.cos(L.yaw) * 300, L.sp, dt, K); else helm(s, tx, ty, tz, vw, dt, K, !f.eng); return; }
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
    for (const s of own) { s.warp = 1.6 + (s.id & 3) * 0.25; s.fwarp = s.warp; s.sp = 0; ev(B, { t: "warp", id: s.id, side: sd, in: 1 }); } fx({ f: f.id, g: 0.3, d: 0.6 }, 11);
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
const LZ = [-1700, 0, 1700], FRX = 2500, GAP = 820, OPEN = 460;   // OPEN: 직접 참전은 이만큼 더 떨어져서 시작하고, 서로 다가가며 붙는다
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
  // 줄을 맡은 함대의 명령: 평소에는 전선을 지키고, 붕괴한 줄의 적은 우리 기함을, 돌파한 줄의 아군은 적 기함을 노린다
  if ((B.frT -= dt) > 0) return; B.frT = 1;
  for (const f of B.F) {
    if (B.lag[f.side] && ((B.t | 0) + f.id) % 5) continue;   // 통신이 끊기면 명령이 늦게 닿는다
    if (f.id === 0 || f.ret || f.ln === undefined || !fleetAlive(B, f) || f.ord && f.ord.src === "me" || f.sup && B.t - f.sup < 21) continue;
    const st = B.fr[f.ln].st, foe = f.side ? B.me : B.S[B.foeFlag];
    if (st === (f.side ? -1 : 1) && foe && !foe.dead && !(B.hex && !f.side)) { if (!f.ord || f.ord.tgt !== foe.id) f.ord = { k: "atk", tf: -1, tgt: foe.id, src: "ai", t: B.t }; }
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
export function step(B, dt) {
  if (B.over) return;
  B.t += dt;
  B.in.msl = 1; B.in.fire = 1;
  rockStep(B, dt); roleTick(B, dt); raidTick(B, dt); retreatTick(B, dt); bossTick(B, dt); heroTick(B, dt); wxTick(B, dt); formTick(B, dt); foeForm(B, dt); if (B.hex) hexTick(B, dt); if (B.cmd) { helmTick(B, dt); planTick(B, dt); } else answerForm(B); ramTick(B, dt); scenTick(B, dt); mileTick(B); if (B.wantEv) commsTick(B, dt); cannonTick(B, dt);
  // 증원
  for (const sd of [0, 1]) { const q = B.rq[sd]; while (q.length && B.t >= q[0].t) reinforce(B, sd, q.shift()); }
  // 지휘관
  frontTick(B, dt); streamTick(B, dt);
  // 우리 기함 조종
  playerStep(B, B.me, dt);
  apart(B, dt);
  // 함대 · 함선
  for (const f of B.F) fleetStep(B, f, dt);
  const sK = (sd) => (sd === 0 && B.strat === "wall" ? 2 : 1);
  for (const s of B.S) {
    if (s.dead) continue;
    if (s.warp > 0) { s.warp -= dt; continue; }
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
function wpOf(k) { const w = WPN[k]; return w ? { tur: w[0], eng: w[1], gen: w[2], brg: w[3] } : null; }
const WAVES = { mid: [["bat", "cru", "cru:shd", "des", "des"], ["cru", "cru", "car", "des:aa"]], big: [["bat", "bat", "cru", "cru:shd", "des", "des"], ["bat", "cru", "cru", "car", "des:aa", "des"], ["cru", "cru", "cru", "des", "des", "des"]] };
// 시나리오 준비: 표적 · 참조 함선을 정하고 첫 단계를 시작한다
function initScen(B, sc) {
  const used = new Set(), pick = (sd, k) => { for (const s of B.S) if (!s.dead && s.side === sd && s.k === k && !s.rl && !used.has(s.id)) { used.add(s.id); return s; } return null; };
  const tg = sc.tg === "flag" ? B.S[B.foeFlag] : sc.tg === "sta" ? B.S[B.foeSta] : pick(1, sc.tg) || pick(1, "cru") || pick(1, "bat") || B.S[B.foeFlag];
  used.add(tg.id); B.tg = tg; B.ref.tg = tg.id; tg.tag = "tg";
  const prl = (r) => { const s = B.S.find((s) => !s.dead && s.side === 1 && s.rl === r && !used.has(s.id)); if (s) used.add(s.id); return s; };
  const refs = { relay: () => prl("com") || pick(1, "des"), supply: () => pick(1, "car"), jam: () => prl("ew") || pick(1, "cru") || pick(1, "des"), bcn: () => pick(1, "des") };
  const L = (B.pl = sc.ph()); L.push(ph("front", 100, { say: "c|다 같이 밀자. 뒤에 아무도 남지 마." }));   // 마지막은 언제나 전선 돌파
  if (B.spec.core && B.foeFlag !== tg.id) { B.ref.boss = B.foeFlag; used.add(B.foeFlag); L.splice(L.length - 1, 0, ph("sink", 1, { ref: "boss", op: `${BOSSN[B.p]} 격침`, say: "c|두목 나왔다. 저놈 잡으면 끝이야." })); }
  for (const P of L) { if (P.ref && P.ref !== "tg" && B.ref[P.ref] === undefined) { const s = refs[P.ref](); if (s) { B.ref[P.ref] = s.id; s.tag = P.ref; } } }
  // 역할 함선 하나를 노리는 단계를 끼운다: 무엇을 부수면 무엇이 달라지는지 싸우면서 익힌다
  { const R = ["com", "rad", "shd", "rep", "ew"].filter((r) => B.S.some((s) => s.side === 1 && s.rl === r && !used.has(s.id))); if (R.length) { const r = R[((B.spec.zi || 0) + B.p * 2) % R.length], s = prl(r); B.ref["r_" + r] = s.id; const at = L.length - 2 > 1 ? 2 : 1; L.splice(L[at] && L[at].tl ? 1 : at, 0, ph("mod", 1, { ref: "r_" + r, op: `${ROLE[r].name} 무력화`, ln: `${ROLE[r].mk} 파괴`, say: ROLE[r].say })); } }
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
  B.pev.push({ t: "ph", i, k: P.k, n: P.n, op: P.op || PHT[P.k][0], ln: P.ln || (P.ref && P.ref !== "tg" ? REFN[P.ref] + " 격침" : PHT[P.k][1]).replace("{n}", P.n), say: P.say || "", tl: P.tl || 0, ref: P.ref ? B.ref[P.ref] : -1, N: B.pl.length });
  if (P.k === "pts") B.pv = 0;
  for (const e of P.on || []) fx(B, e);
  // 아군 지원: 표시된 함선을 아군 함대가 공격한다
  allySupport(B, P);
}
function allySupport(B, P) {
  const id = P.ref ? B.ref[P.ref] : -1; if (id === undefined || id < 0) return;
  const t = B.S[id]; if (!t || t.dead) return;
  let n = 0; if (!B.hex) for (const f of B.F) { if (!f.mine || f.id === 0 || !fleetAlive(B, f)) continue; if (n++ >= 1) break; f.sup = B.t; f.ord = { k: "atk", tf: -1, tgt: id, src: "ai", t: B.t, then: null }; }
  P.sup = B.t;
}
function spawnWave(B, sd, size, o = {}) {
  const sg = sd ? -1 : 1, list = WAVES[size] || WAVES.mid, flank = o.flank, z = flank ? (rnd(B) < 0.5 ? 1 : -1) * 2800 : (rnd(B) - 0.5) * 2600;
  const x0 = o.far ? (sd ? 5300 : -5300) : flank ? 800 : (sd ? 4200 : -4200), x = flank ? x0 : warpAt(B, sd, x0), y = (rnd(B) - 0.5) * 500;
  const out = [];
  list.forEach((tpl, i) => {
    const f = mkFleet(B, sd, tpl.slice(), `${sd ? "적" : "아군"} ${size === "big" ? "대함대" : "증원"} ${i + 1}`, x + (i - 1) * sg * 260, y + (i % 2 ? 120 : -100), z + (i - 1) * 700, sd ? -PI / 2 : PI / 2, 1);
    f.mine = sd === 0 ? 1 : 0; f.rein = 1;
    for (const id of f.ships) { const s = B.S[id]; s.warp = (o.far ? 8 : 3) + (rnd(B) * 1.5) + i * 0.4; s.fwarp = s.warp; if (sd) { s.hp *= 1; } ev(B, { t: "warp", id, side: sd, far: o.far ? 1 : 0, in: 1, big: 1 }); }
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
  rush: { n: "총돌격", T: 24, tip: "통신함을 치면 멈춘다", say: "c|떼로 몰려온다! 통신함 접시부터 떼." },
  gate: { n: "워프 문", T: 60, tip: "문지기함 고리를 부숴라", say: "o|고리 두 겹인 배가 문을 열고 있어요. 그거 부숴야 끝나요." },
  wall: { n: "철벽", T: 46, tip: "방패함 둘을 멈춰라", say: "o|주함에 안 먹혀요! 옆에 육각 틀 단 배 둘부터요." },
  fog: { n: "방해 안개", T: 30, tip: "교란함 가시를 부숴라", say: "o|앞이 안 보여요. 가시 달린 배가 뿌리는 거예요." },
  blink: { n: "뒤로 돌기", T: 8, tip: "뒤쪽을 조심해라", say: "c|주함이 사라졌다? 뒤다, 뒤!" },
  swarm: { n: "벌 떼", T: 26, tip: "전투기부터 떨궈라", say: "c|벌집 터졌다. 우리 기함 지켜." },
  rams: { n: "들이받기", T: 40, tip: "뿔 달린 배를 막아라", say: "c|뿔 달린 놈들이 들이받으러 온다! 막아!" },
  pull: { n: "끌어당기기", T: 20, tip: "주함 등의 파란 장치를 쏴라", say: "o|우리 배가 끌려가요! 주함 등에 파란 거 쏴요." },
  heal: { n: "주함 수리", T: 24, tip: "수리함 팔을 떼라", say: "o|주함을 고치고 있어요. 크레인 달린 배부터요." },
};
function bossInit(B) {
  const core = B.spec.core, zi = B.spec.zi || 0, kit = BKIT[B.p], n = core ? kit.length : Math.min(kit.length, 1 + Math.round(zi / (zonesOf(B.p).length - 1) * 2.4)), f = B.S[B.foeFlag], k = core ? 1.9 : 1.35;
  for (const q of ["hp", "hpM", "sh", "shM"]) f[q] *= k;
  B.gm = { dmg: 1 }; B.bs = { kit: core ? kit.slice() : kit.map((_, i) => kit[(i + zi) % kit.length]).slice(0, n), i: 0, next: 48, cur: null, ph: 0, N: 0, name: B.spec.nat && B.spec.foe ? B.spec.foe.n.replace(" 함대", "") + " 기함" : BOSSN[B.p] };   // 나라 함대와 싸울 때는 그 함대의 기함
 
}
export const bossShip = (B) => { let g = null; for (const s of B.S) if (!s.dead && s.side === 1 && s.k === "flag" && (s.giant || !g)) g = s; return g; };
const foeRole = (B, r) => B.S.filter((s) => s.side === 1 && s.rl === r && !s.dead && s.wp.mod > 0);
function callNear(B, tpl, name, b, dx, dz) { const f = mkFleet(B, 1, tpl, name, b.x + dx, b.y + 60, b.z + dz, -PI / 2, 1); f.rein = 1; f.ln = laneAt(b.z); f.lo = dz * 0.4; f.ly = 60; f.lb = 300; for (const id of f.ships) { const s = B.S[id]; s.warp = 2.6 + rnd(B); s.fwarp = s.warp; ev(B, { t: "warp", id, side: 1 }); } return f; }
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
  else if (k === "blink") { const f = B.F[b.fl], sg = rnd(B) < 0.5 ? 1 : -1; c.back = f.ord; if (B.hex) f.cell = undefined; for (const id of f.ships) { const s = B.S[id]; if (s.dead) continue; ev(B, { t: "warp", id, side: 1 }); s.x = -1500 + s.slot[2] * 0.6; s.z = sg * 1900 + s.slot[0] * 0.8; s.y = b.y + s.slot[1]; s.yaw = sg > 0 ? PI * 0.8 : PI * 0.2; s.warp = 4 + (id & 3) * 0.4; s.fwarp = s.warp; s.sp = 0; } }
}
function gmStop(B, c, broke) { B.gm.dmg = 1; for (const s of B.S) { if (s.vb) s.vb = 0; if (s.hid > 1) s.hid = 0; } if (broke) { B.gmk = (B.gmk || 0) + 1; B.pev.push({ t: "note", txt: `${GMK[c.k].n} 저지`, sd: 0, res: 1 }); for (const L of B.fr) L.b += 0.12; } B.bs.cur = null; B.bs.next = B.t + Math.max(16, (B.spec.core ? 26 : 38) - B.p * 1.2) / B.K.agg; }
function bossTick(B, dt) {
  const bs = B.bs, b = bs && bossShip(B); if (!b) { if (bs && bs.cur) gmStop(B, bs.cur, 0); return; }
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
      const f = mkFleet(B, 1, ["flag", "cru", "cru", "des"], "거대 기함 함대", warpAt(B, 1, 5300) + (B.hex ? 0 : 500), 100, (rnd(B) - 0.5) * 1800, -PI / 2, 1);
      for (const id of f.ships) { const s = B.S[id]; s.warp = 9 + (id & 3) * 0.4; s.fwarp = s.warp; ev(B, { t: "warp", id, side: 1, far: 1, in: 1, big: 1 }); }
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
    case "mod": { const s = B.S[B.ref[P.ref]]; return !s || s.dead || s.wp.mod <= 0 ? 1 : 0; }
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
  P.res = !failed; if (!failed) B.bp = (B.bp || 0) + BPM * BPK; for (const L of B.fr) L.v = clamp(L.v + (failed ? -0.1 : 0.06), -0.99, 0.99);
  B.pev.push({ t: "phdone", i: B.ph.i, ok: !failed, tl: P.tl || 0 });
  B.br[P.ref || P.k] = failed ? 0 : 1;
  if (B.ph.i + 1 >= B.pl.length) { B.over = { win: true, why: "plot" }; B.ph.i = B.pl.length; return; }
  startPhase(B, B.ph.i + 1);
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
let WHO = ""; export const setWho = (n) => { WHO = n || ""; };   // 내가 고른 파일럿은 지휘관으로 나오지 않는다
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
  while (!B.over) { step(B, dt); if (!o.passive) autoDrone(B, { dt, cannon: o.cannon !== false, every: o.every }); if (o.cmd >= 2) { B.botK = o.cmd === 3 ? 0.5 : 0; autoCmd(B, dt); } B.ev.length = 0; B.pev.length = 0; }
  return B;
}
// 드론으로 싸울 전투의 사양: 지도 위 양쪽의 힘 · 지역의 시나리오. nat 은 상대 나라의 배 모양
export function zoneSpec(st, i) {
  const O = st.orb, z = O.Z[i], d = zonesOf(O.p)[i], w = z.own, def = w === ME || allied(O, ME, w) || myFl(O).some((f) => f.to === i && f.k === "aid"), In = def ? attacks(O, i, true) : [], own = In.length ? In.slice().sort((a, b) => b.n - a.n)[0].own : EMP, A = def ? In.filter((f) => f.own === own) : myFl(O).filter((f) => f.to === i);
  const c = clash(O, i, A, def ? own : ME), foe = def ? own : w, N = natBy(foe), my = (def ? myFl(O).find((f) => !f.auto && (f.at === i || f.to === i)) : A.find((f) => !f.auto)) || myF(O), wg = (def ? myFl(O) : A).find((f) => f.auto && (f.to === i || f.at === i)), id = my ? my.fl : O.flt, core = d.core && foe === EMP, sd = (O.seed ^ Math.imul(i + 1, 7919) ^ Math.imul(z.fought + 1, 104729)) | 0, L = (def ? A : fleetsAt(O, i)).slice().sort((a, b) => b.n - a.n)[0], F = FF.foeDeploy(O.p, core, st.diff, sd, O.last || "");
  if (N) { F.st = L ? { ...L.st } : { a: N.a, d: N.d, s: N.s, t: N.t }; F.q = FF.drillOf(F.st.t); F.n = L ? L.nm : N.nat; F.say = L && L.r ? FF.ROLES[L.r].say : N.say; } else if (L && !core) F.n = L.nm;
  return { p: O.p, zi: i, seed: (O.seed ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(z.fought + 1, 0x27d4eb2f)) | 0, diff: st.diff, scen: d.scen, a: clamp(def ? c.d : c.a, 2, 14), e: clamp(def ? c.a : c.d, 4.5 + O.p * 0.3, 16), core, k: d.k, up: upSpec(st, id), sh: wg ? ["bat", "cru", "des", "des"] : null, shn: wg ? wg.nm : "", flt: FF.statOf(st, id), dep: FF.depOf({ ...(st.dep || {}), form: O.form }), foe: F, nat: N ? N.look : "" };
}
