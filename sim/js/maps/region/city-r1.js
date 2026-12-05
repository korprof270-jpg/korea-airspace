// 지역 맵: 네온 시티 외곽 — 교외 고속도로·물류단지 (돌파 작전 1~5단계, V1.85~)
//  해 진 뒤 도심으로 들어가는 길목. 북동 지평선에 네온 시티 스카이라인과 하늘탑이 빛난다(닿을 수 없는 원경)
//  · 남서: 휴게소(아군 출발 기지)         · 서: 국도변 주유소·모텔 거리, 공장       · 북서: 물류센터(하역 창고·하역 갠트리)
//  · 북: 컨테이너 야적장과 레일 갠트리 크레인  · 가운데: 70m 물류 관제탑            · 고가 A(동서, 12m) × 고가 B(남북, 22m) 분기점과 고리 램프
//  · 남동: 요금소(B 가 땅으로 내려온 곳)    · 동: 변전소와 북쪽으로 뻗는 송전탑 줄    · 남서~남: 배수 운하(x -120)와 화물 인입선 철교(z 110), 외곽 주택가
//  · 돌파 작전 반경(520)까지: 서 비닐하우스 들판 · 남 아파트 단지 · 북 물류 창고 줄 · 동 공장들. 북동 맵 밖은 적 요새 자리로 비운다
//  구조: city-r1-roads.js(길·물·고가·요금소·철길) · city-r1-places.js(구역 랜드마크) · city-r1-outer.js(채움·바깥·원경·차량) · city-r1-kit.js(공용 도구)
import { MAG, Signs, icon, neonText } from "../city-kit.js";
import { lane } from "../lanes.js";
import { rng } from "../../config.js";
import { ZONES } from "../../modes/strikezones.js";
import { keeper } from "./city-r1-kit.js";
import { ground, roads, expressways, tollPlaza, railway } from "./city-r1-roads.js";
import { logistics, containerYard, controlTower, strip, canalBanks, substation, pylons, restArea } from "./city-r1-places.js";
import { infill, streetside, beyond, skyline, traffic, beacons } from "./city-r1-outer.js";

// 주 비행로(유도등) — 폭 20m 이상, 구역과 구역을 잇는다. strikelanes.js 의 city_r1 칸과 같은 값
export const LANES = [
  { pts: [[-270, 40], [270, 40]], color: 0x5ff0ff },                          // 국도: 주유소 ↔ 관제탑 ↔ 변전소 (B 경사 상판 아래 12m)
  { pts: [[-215, 200], [-250, 170], [-250, -200]], color: 0xffe14a },         // 서쪽 길: 휴게소 ↔ 주유소 ↔ 물류센터
  { pts: [[-92, 240], [-92, -150], [-60, -185]], color: 0xff7ad6 },           // 운하 둑길: 운하 철교 ↔ 야적장 (고가 A 아래)
  { pts: [[-200, 205], [-92, 205]], color: 0x7dffa0 },                        // 휴게소 진입로 → 운하 둑길
  { pts: [[-20, 40], [-20, -180], [-30, -205]], color: 0xffb04a },            // 물류 축: 관제탑 ↔ 야적장 (고가 A 아래)
  { pts: [[-20, -50], [50, -50], [205, -65]], color: 0x5ff0ff },              // 분기점 길: 관제탑 쪽 → 고리 램프 안 → B 아래 → 송전탑
  { pts: [[160, 170], [160, -200], [165, -260]], color: 0xffe14a },           // 동쪽 길: 요금소 옆 ↔ 변전소 ↔ 송전탑 → 북동 길목(요새 쪽)
  { pts: [[-92, 145], [160, 145]], color: 0x7dffa0 },                         // 남쪽 길: 운하 철교 ↔ 요금소 ↔ 동쪽 길
  { pts: [[-250, -185], [-60, -185], [-30, -205]], color: 0xb08aff },         // 물류단지 안길: 물류센터 ↔ 야적장 (운하 다리 위)
];

// 간판 도안: 고속도로 녹색 표지(큰 칸) + 가로 간판. 아틀라스 한 장에 가로 15칸이라 둘로 나눈다
const S = (id, text, icn, fg, frame, kind) => ({ id, text, icon: icn, fg, frame, kind });
// 늘여 붙이는 띠 간판: 표시 가로세로비 A 에 맞춰 글자를 좁혀 그린다(늘여도 찌그러지지 않게)
const band = (id, text, fg, frame, A, icn) => ({
  id, draw(g, W, H, ko) {
    g.fillStyle = "#0a0c14"; g.fillRect(0, 0, W, H);
    g.save(); g.scale(2 / A, 1);
    const LW = (W * A) / 2, t = Array.isArray(text) ? text[ko ? 0 : 1] : text;
    g.strokeStyle = frame; g.lineWidth = 6; g.shadowColor = frame; g.shadowBlur = 8; g.strokeRect(6, 6, LW - 12, H - 12); g.shadowBlur = 0;
    let x0 = 0;
    if (icn) { icon(g, icn, H * 0.55, H / 2, H * 0.6, frame); x0 = H * 0.9; }
    neonText(g, t, (x0 + LW) / 2, H / 2 + 2, H * 0.56, fg, LW - x0 - 28);
    g.restore();
  },
});
// 고속도로 표지(녹색 판, 흰 테두리·글자·화살표): lines = [[한글, 영문], ...], arrow 방향(도, 0 = 위)
const hw = (id, lines, arrow, A, kind = "big") => ({
  id, kind, draw(g, W, H, ko) {
    g.fillStyle = "#0f5a34"; g.fillRect(0, 0, W, H);
    g.save(); g.scale(2 / A, 1);
    const LW = (W * A) / 2, m = H * 0.06;
    g.strokeStyle = "#e8f2ea"; g.lineWidth = H * 0.03; g.strokeRect(m, m, LW - 2 * m, H - 2 * m);
    g.fillStyle = "#f2f6f2"; g.textAlign = "left"; g.textBaseline = "middle";
    lines.forEach((l, i) => { const t = l[ko ? 0 : 1], sz = H * (i ? 0.2 : 0.3); g.font = `800 ${sz}px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif`; g.fillText(t, m * 3, H * (lines.length > 1 ? 0.34 + i * 0.34 : 0.5), LW - H * 1.3); });
    g.translate(LW - H * 0.55, H / 2); g.rotate((arrow * Math.PI) / 180);
    g.beginPath(); g.moveTo(0, -H * 0.32); g.lineTo(H * 0.22, -H * 0.06); g.lineTo(H * 0.08, -H * 0.06); g.lineTo(H * 0.08, H * 0.3); g.lineTo(-H * 0.08, H * 0.3); g.lineTo(-H * 0.08, -H * 0.06); g.lineTo(-H * 0.22, -H * 0.06); g.closePath(); g.fill();
    g.restore();
  },
});
const SIGNS_A = [
  hw("hwA", [["네온 시티 도심", "NEON CITY"], ["순환대로 · 12km", "RING BLVD 12km"]], 45, 3.55),
  hw("hwB", [["물류단지 · 요금소", "LOGISTICS · TOLL"], ["외곽 국도", "OUTER ROAD"]], 135, 3.55),
  hw("hwC", [["네온 시티 북부", "NEON CITY NORTH"], ["9km", "9km"]], 0, 3.27, "wide"),
  band("toll", ["네온 시티 요금소", "NEON CITY TOLL"], "#ffffff", "#21d4fd", 8.7), band("hipass", ["하이패스", "HI-PASS"], "#8cf0ff", "#2f8cff", 2.9),
  band("hub", ["물류센터", "LOGISTICS"], "#ffffff", "#21d4fd", 4.3, "arrow"), band("auto", ["자동화 창고", "AUTO STORAGE"], "#21d4fd", "#21d4fd", 4),
  band("yard", ["컨테이너 터미널", "CONTAINER YARD"], "#ffe14a", "#ff7a1a", 5), band("ctrl", ["물류 관제탑", "HUB CONTROL"], "#ffffff", "#ff2bd6", 4, "star"),
  band("gas", ["주유소", "GAS STATION"], "#ffffff", "#35ff7a", 7.8), band("mart", ["24시 편의점", "24H STORE"], "#ffe14a", "#35ff7a", 5, "cup"),
  {
    id: "price", draw(g, W, H, ko) {
      g.fillStyle = "#0a0c14"; g.fillRect(0, 0, W, H);
      neonText(g, ko ? "주유소" : "GAS", W / 2, H * 0.2, H * 0.24, "#35ff7a", W * 0.9);
      const rows = [[ko ? "휘발유" : "GAS", "1,689"], [ko ? "경유" : "DIESEL", "1,542"]];
      rows.forEach(([k, v], i) => { neonText(g, k, W * 0.24, H * (0.52 + i * 0.3), H * 0.18, "#ffffff", W * 0.4); neonText(g, v, W * 0.7, H * (0.52 + i * 0.3), H * 0.24, "#ff3040", W * 0.5); });
    },
  },
  band("diner", ["기사 식당", "DINER"], "#ffd9a0", "#ff7a1a", 5.4, "bowl"), band("motel", ["모텔 별빛", "STARLIGHT MOTEL"], "#ffffff", "#ff2bd6", 6.3, "moon"),
  band("pump", ["배수 펌프장", "PUMP STATION"], "#8cf0ff", "#21d4fd", 5), band("danger", ["고압 위험", "HIGH VOLT"], "#ffe14a", "#ffe14a", 2, "warn"),
  band("power", ["변전소", "SUBSTATION"], "#ffffff", "#ffe14a", 4, "bolt"),
  S("t_motel", ["모텔", "MOTEL"], "moon", 0xffffff, MAG, "tall"),
];
const SIGNS_B = [
  band("rest", ["외곽 휴게소", "REST AREA"], "#ffffff", "#2f8cff", 4, "cup"), band("post", ["드론 택배", "DRONE POST"], "#ffe14a", "#ff7a1a", 4.6, "drone"),
  band("store", ["편의점", "STORE"], "#ffffff", "#35ff7a", 4.6), band("mega", ["창고형 마트", "MEGA MART"], "#ffe14a", "#ff3040", 4.3, "star"),
  S("a101", "101", null, 0xfff0d0, null), S("a102", "102", null, 0xfff0d0, null), S("a103", "103", null, 0xfff0d0, null), S("a104", "104", null, 0xfff0d0, null),
];

function build(w) {
  const sa = new Signs(w, SIGNS_A), sb = new Signs(w, SIGNS_B);
  const K = { beacons: [], signs: { add: (id, ...a) => (sa.uv[id] ? sa : sb).add(id, ...a) } };
  const keep = keeper(LANES.map((l) => l.pts), ZONES[DEF.id] || []);
  const saved = w.rand;
  w.rand = rng(DEF.seed);
  try {
    ground(w); roads(w);
    expressways(w, K, keep); tollPlaza(w, K); railway(w, K, keep);
    logistics(w, K); containerYard(w, K); controlTower(w, K); strip(w, K); canalBanks(w, K, keep);
    substation(w, K); pylons(w, K); restArea(w, K, keep);
    infill(w, K, keep); beyond(w, K); skyline(w, K);
    streetside(w, K, keep);                                   // 구조물을 다 지은 뒤(겹침 검사)
    for (const l of LANES) lane(w, l.pts, { color: l.color, width: 22, minY: 0, up: 0.08 });
  } finally { w.rand = saved; }
  sa.finish(0); sb.finish(0);                                 // 간판 밝기 고정(깜빡임 없음)
  traffic(w); beacons(w, K);
}

const DEF = {
  id: "city_r1",
  real: "urban",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "네온 시티 외곽",
  desc: "해 진 뒤의 교외 고속도로 분기점과 물류단지. 요금소·컨테이너 야적장·관제탑·송전탑 너머로 도심 불빛이 보인다",
  size: 280,
  ceiling: 160,
  seed: 4127,
  env: {
    night: true, stars: true, sky: { top: 0x0a1230, horizon: 0x5a3462, bottom: 0x141428 }, sunDir: [0.55, 0.26, -0.62], sunColor: 0xffa878, sun: 0.95,
    hemi: 1.2, hemiSky: 0x7078c0, hemiGround: 0x3a3048, fog: { color: 0x2a2244, near: 260, far: 1050 }, glow: 1.9, windowGlow: 1.1, horizonGlow: 0x4a1a48,
  },
  spawn: { pos: [-200, 0.4, 192], yaw: 0 },
  build,
  tracks: [],
  combat: { blue: [-200, 200], red: [200, -200], depots: [[-35, 5], [100, 145], [-195, -170], [205, -65]] },
  strike: { turrets: [[-30, -205], [50, -50], [205, 35], [-205, 40], [100, 145], [-120, 150]], core: [205, -65] },
  supply: { depot: [-195, 205], camps: [[100, 145], [-35, 5], [205, 35]] },
  convoy: { speed: 8, path: [[-250, 0, 200], [-250, 0, 40], [-20, 0, 40], [160, 0, 40], [160, 0, -120], [160, 0, -200]] },
  boss: { pos: [200, 30, -200] },
};

export default DEF;
