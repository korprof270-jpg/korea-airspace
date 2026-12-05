// 지역 맵: 네온 시티 지하 — 지하철·하수도 (돌파 작전 6~7단계, 실내·지하형 좁은 맵)
//  네온 시티 아래로 이어진 방과 터널의 연결망. 2m 격자 위에 방을 겹쳐 짓는다(city-r2-cave.js), 장식은 city-r2-rooms.js
//  · 남서: 민방위 대피 기지(출발)          · 서: 중앙 환승역(2호선·5호선 승강장, 중2층 연결 다리)   · 북서: 침수된 하수 합류 교차점(수문 셋)
//  · 북: 환기 수직구(하늘빛이 떨어지는 사각 수직구 셋, 대형 환기 팬)        · 가운데: 빗물 저류조(기둥의 대성당, 결전장)
//  · 북동: 적이 뚫은 거대 굴착 공동(요새 자리, TBM 커터 머리)             · 동: 지하 변전소   · 남동: 지하상가   · 남: 차량기지(멈춘 열차)
//  · 남서쪽 사이: 버려진 옛 역(유령역)
//  주 비행로(폭 24~28m 터널)는 LANES + lane() 유도등. 좁은 지름길: 하수 관거 물길 위·중2층 다리 밑·수직구 철망 구멍·환기 덕트
//  천장은 큰 방 26~46m, 터널 16~20m. 바닥은 0 (선로 바닥 -1.1, 저류조 -2.6, 하수 물길 -3.6), 수면 -1.5
//  돌파 작전: def.land 가 있으면 작전 반경을 넓히지 않는다 → 요새는 반경 size-70 의 북동 굴착 공동 안, 결전장은 저류조 북동쪽
//  실내 맵(indoor): 돌파 작전은 함선·초거대 보스를 내지 않고 방 크기에 맞는 실내 보스를 쓴다 (strike.js · bossdefs.js)
//  지상 출구 광장(city-r2-surface.js): 저류조 동쪽 비상 수직구로 오르면 나오는 하늘이 트인 밤의 도심. 작전 7(묶음 최종전)은 두 단계 —
//    1단계 지하 빗물 저류조에서 졸개·중간 보스를 모두 치우고, 2단계 지상에서 공성·최종 보스 (def.surface, strike.js _goSurf)
import { MAG, CYA, YEL, GRN, ORG, VIO, RED, WARM, Signs, icon, neonText } from "../city-kit.js";
import { lane } from "../lanes.js";
import { Cave, TOP } from "./city-r2-cave.js";
import { decorate } from "./city-r2-rooms.js";
import { surface, SURF, INNER, SHAFT, SURF_FIN, SURF_GATE, SURF_SP, SURF_K, inShaft, onBlock } from "./city-r2-surface.js";

export const WATER_Y = -1.5;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
// 테마 번호 (격자 칸마다 바닥·벽 마감·천장 재질)
export const TH = { tunnel: 0, metro: 1, sewer: 2, cistern: 3, depot: 4, mall: 5, power: 6, dig: 7, shelter: 8, old: 9, vent: 10, bed: 11, chan: 12 };
const THEMES = [
  { floor: [0x3e4148, "std:concrete", 6], wall: [0x5a5f68, "std:concrete", 6], ceil: [0x4e525d, "shell:concrete", 8], skirt: 0x2a2d33 },   // 터널
  { floor: [0x8a8e96, "std:panel", 3], wall: [0xc4c8cc, "std:panel", 3], ceil: [0x575d69, "shell:panel", 6], skirt: 0x30343c },          // 역
  { floor: [0x4a4a42, "std:wetasphalt", 6], wall: [0x6e5848, "std:brick", 4], ceil: [0x6f5d4e, "shell:brick", 4], skirt: 0x2e2a26 },     // 하수 관거
  { floor: [0x50555a, "std:concrete", 8], wall: [0x6a6e74, "std:concrete", 8], ceil: [0x6f757e, "shell:concrete", 10] },                  // 저류조
  { floor: [0x4c4d52, "std:concrete", 6], wall: [0x6a7078, "std:corrug", 4], ceil: [0x4c515a, "shell:panel", 8], skirt: 0x8a7a2a },      // 차량기지
  { floor: [0x9a9ca4, "std:panel", 4], wall: [0x2a2c36, "std:panel", 4], ceil: [0x333642, "shell:panel", 6] },                            // 지하상가
  { floor: [0x5c626a, "std:panel", 4], wall: [0x4e5a66, "std:concrete", 6], ceil: [0x484f5a, "shell:concrete", 8], skirt: 0x8a7a2a },    // 변전소
  { floor: [0x5a5046, "std:dirt", 8], wall: [0x6e665c, "std:concrete", 7], ceil: [0x695e54, "shell:concrete", 9], skirt: 0x3a342e },                             // 굴착 공동
  { floor: [0x5c6470, "std:panel", 4], wall: [0x6a8070, "std:concrete", 6], ceil: [0x57606c, "shell:concrete", 8], skirt: 0x2f5a3e },    // 대피 기지
  { floor: [0x6a645a, "std:panel", 2], wall: [0xb8ae94, "std:brick", 2], ceil: [0x575148, "shell:concrete", 6], skirt: 0x4a3a2a },       // 유령역
  { floor: [0x4c5056, "std:concrete", 6], wall: [0x5c6168, "std:concrete", 8], ceil: [0x5a6069, "shell:concrete", 8] },                   // 환기 수직구
  { floor: [0x3a3632, "std:dirt", 3], wall: [0xc4c8cc, "std:panel", 3], ceil: [0x575d69, "shell:panel", 6] },                             // 역 선로 바닥(자갈)
  { floor: [0x2a2e2a, "std:wetasphalt", 6], wall: [0x6e5848, "std:brick", 4], ceil: [0x6f5d4e, "shell:brick", 4], skirt: 0x2e2a26 },     // 하수 물길 바닥
];

// 방 배치 (x0, x1, z0, z1, 천장, 바닥, 테마). 북 = -z
function layout(cv) {
  const R = (n, x0, x1, z0, z1, c, f, th, o) => cv.room(n, x0, x1, z0, z1, c, f, th, o);
  R("shelter", -206, -128, 128, 206, 22, 0, TH.shelter);
  R("tunS", -128, -46, 148, 176, 18, 0, TH.tunnel, { axis: "x" });
  R("depot", -46, 114, 118, 206, 26, 0, TH.depot);
  R("tunW", -184, -156, 26, 128, 18, 0, TH.tunnel, { axis: "z" });
  R("station", -206, -96, -72, 30, 32, 0, TH.metro);
  R("culvert", -176, -148, -114, -72, 16, 0, TH.sewer, { axis: "z" });
  R("sewer", -206, -108, -206, -114, 24, -3.6, TH.chan);
  R("drain", -108, -56, -178, -152, 16, 0, TH.sewer, { axis: "x" });
  R("vent", -56, 14, -206, -118, 34, 0, TH.vent);
  R("tunVF", 14, 40, -178, -152, 18, 0, TH.tunnel, { axis: "x" });
  R("tunVC", -36, -10, -118, -72, 18, 0, TH.tunnel, { axis: "z" });
  R("cistern", -80, 40, -72, 84, 38, -2.6, TH.cistern);
  R("breach", 20, 64, -64, -20, 40, 0, TH.dig);
  R("fort", 40, 204, -204, -40, 46, 0, TH.dig);
  R("tunP", -96, -80, -34, -8, 18, 0, TH.tunnel, { axis: "x" });
  R("tunCD", -10, 16, 84, 118, 18, 0, TH.tunnel, { axis: "z" });
  R("tunE", 40, 130, 0, 28, 20, 0, TH.tunnel, { axis: "x" });
  R("power", 130, 206, -22, 84, 28, 0, TH.power);
  R("tunSF", 150, 176, -40, -22, 18, 0, TH.tunnel, { axis: "z" });
  R("tunSM", 156, 182, 84, 112, 18, 0, TH.tunnel, { axis: "z" });
  R("mall", 118, 206, 112, 206, 22, 0, TH.mall);
  R("tunDM", 110, 122, 150, 176, 20, 0, TH.depot);
  R("ghost", -150, -90, 36, 108, 20, 0, TH.old);
  R("tunGW", -156, -150, 56, 84, 16, 0, TH.tunnel);
  R("tunGC", -90, -80, 56, 84, 16, 0, TH.tunnel);
  // 하늘로 뚫린 수직구(환기 셋 + 지하상가 천창)
  R("shaftA", -48, -32, -200, -184, 78, 0, TH.vent);
  R("shaftB", -14, 2, -200, -184, 78, 0, TH.vent);
  R("shaftC", -30, -14, -152, -136, 78, 0, TH.vent);
  R("mallSky", 154, 170, 152, 168, 48, 0, TH.mall);
  R("shaftUp", SHAFT[0], SHAFT[1], SHAFT[2], SHAFT[3], TOP, -2.6, TH.vent);   // 지상 광장으로 뚫린 비상 수직구 (천장 = 암반 윗면 → 판 없이 하늘로)
  // 바닥만 다른 곳: 역 선로 넷 · 하수 통로(물 위 보도) · 관거·배수 터널 물길
  for (const [z0, z1] of [[-66, -58], [-46, -38], [0, 8], [20, 28]]) R("bed", -206, -96, z0, z1, 0, -1.1, TH.bed, { sub: true });
  for (const r of [[-206, -108, -206, -200], [-206, -168, -120, -114], [-156, -108, -120, -114], [-206, -200, -206, -114], [-114, -108, -206, -168], [-114, -108, -162, -114], [-160, -156, -206, -114], [-206, -108, -162, -158]])
    R("walk", r[0], r[1], r[2], r[3], 0, 0, TH.sewer, { sub: true });
  R("chan", -168, -156, -114, -72, 0, -3.6, TH.chan, { sub: true });
  R("chan", -108, -56, -168, -162, 0, -3.6, TH.chan, { sub: true });
}

// ── 주 비행로 (유도등) — strikelanes.js 의 city_r2 와 같은 값 ──
export const LANES = [
  { pts: [[-150, 162], [-128, 162], [-46, 162], [10, 162]], color: 0x5ff0ff, width: 20 },          // 남부 본선: 대피 기지 ↔ 차량기지
  { pts: [[-170, 140], [-170, 28], [-166, -20]], color: 0x5ff0ff, width: 20 },                     // 서부 본선: 대피 기지 ↔ 환승역
  { pts: [[-162, -30], [-162, -72], [-162, -114], [-158, -140]], color: 0xffb347, width: 18 },     // 하수 관거: 환승역 ↔ 하수 교차점
  { pts: [[-140, -165], [-108, -165], [-56, -165], [-30, -165]], color: 0xffb347, width: 18 },     // 북부 배수 터널: 하수 ↔ 환기 수직구
  { pts: [[-23, -140], [-23, -118], [-23, -72], [-23, -40]], color: 0x9fe8ff, width: 18 },         // 수직구 ↔ 저류조
  { pts: [[-130, -21], [-96, -21], [-80, -21], [-40, -10]], color: 0x9fe8ff, width: 18 },          // 펌프 터널: 환승역 ↔ 저류조
  { pts: [[3, 50], [3, 84], [3, 118], [10, 150]], color: 0x9fe8ff, width: 18 },                    // 저류조 ↔ 차량기지
  { pts: [[20, 14], [40, 14], [130, 14], [160, 20]], color: 0xffe14a, width: 20 },                 // 공동구: 저류조 ↔ 변전소
  { pts: [[169, 50], [169, 84], [169, 112], [160, 140]], color: 0xff7ad6, width: 18 },             // 변전소 ↔ 지하상가
  { pts: [[80, 163], [116, 163], [140, 160]], color: 0xff7ad6, width: 18 },                        // 차량기지 ↔ 지하상가
  { pts: [[-170, 70], [-150, 70], [-90, 70], [-80, 70], [-50, 56]], color: 0x7dffa0, width: 18 },  // 유령역: 서부 본선 ↔ 저류조
  { pts: [[-10, -165], [14, -165], [40, -165], [50, -160]], color: 0xff5a5a, width: 18 },          // 수직구 ↔ 굴착 공동(적 요새)
  { pts: [[163, 0], [163, -22], [163, -40], [160, -50]], color: 0xff5a5a, width: 18 },             // 변전소 ↔ 굴착 공동
  { pts: [[0, -4], [20, -24], [42, -42], [50, -50]], color: 0xff5a5a, width: 22 },                 // 저류조 ↔ 굴착 돌파구 ↔ 굴착 공동
];

// 간판 도안 (city-kit Signs: 넓은 칸 15 · 세로 칸 8 · 큰 칸 2)
const S = (id, text, icn, fg, frame, kind) => ({ id, text, icon: icn, fg, frame, kind });
const SIGNS = [
  S("xfer", ["환승역", "TRANSFER"], "train", 0xffffff, CYA), S("line2", ["2호선", "LINE 2"], "train", GRN, GRN), S("line5", ["5호선", "LINE 5"], "train", VIO, VIO),
  S("exit", ["비상구", "EXIT"], "arrow", GRN, GRN), S("shelter", ["대피소", "SHELTER"], "flag", 0xffffff, 0x2f8cff), S("sewer", ["하수 관거", "SEWER"], "warn", YEL, ORG),
  S("cistern", ["빗물 저류조", "RESERVOIR"], "warn", CYA, CYA), S("power", ["변전소", "SUBSTATION"], "bolt", YEL, YEL), S("mall", ["지하상가", "UNDERMALL"], "star", MAG, CYA),
  S("depot", ["차량기지", "DEPOT"], "train", ORG, YEL), S("plaza", ["네온 광장", "NEON PLAZA"], "star", MAG, CYA), S("vent", ["환기구", "VENT"], "wheel", CYA, 0xffffff), S("danger", ["위험", "DANGER"], "warn", RED, RED),
  S("oldstn", ["천변", "RIVERSIDE"], "train", 0xffe9b0, 0xb08850), S("cafe", ["카페", "CAFE"], "cup", 0xffffff, CYA), S("mart", ["24시 마트", "24H MART"], "bolt", YEL, CYA),
  S("t0", ["분식", "SNACK"], "bowl", YEL, ORG, "tall"), S("t1", ["노래방", "KARAOKE"], "note", MAG, VIO, "tall"), S("t2", ["PC방", "PC"], "bolt", CYA, VIO, "tall"), S("t3", ["약국", "PHARMACY"], "cross", GRN, GRN, "tall"),
  S("t4", ["꽃집", "FLOWER"], "heart", 0xff8ad0, GRN, "tall"), S("t5", ["게임", "ARCADE"], "star", MAG, CYA, "tall"), S("t6", ["찻집", "TEA"], "cup", 0xffd9a0, RED, "tall"), S("t7", ["안경", "GLASSES"], "star", 0xffffff, CYA, "tall"),
  {
    id: "map", kind: "big", draw(g, W, H, ko) {   // 지하철 노선도
      g.fillStyle = "#0b0e16"; g.fillRect(0, 0, W, H);
      const L = [["#35ff7a", [[30, 60], [200, 60], [260, 120], [480, 120]]], ["#9b6bff", [[120, 230], [120, 140], [260, 120], [330, 40]]], ["#ffe14a", [[30, 200], [180, 200], [300, 200], [480, 190]]], ["#21d4fd", [[400, 30], [400, 120], [360, 200], [360, 240]]]];
      g.lineCap = g.lineJoin = "round";
      for (const [c, P] of L) { g.strokeStyle = c; g.lineWidth = 9; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); for (const [x, y] of P) { g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, 7, 0, 6.3); g.fill(); } }
      g.fillStyle = "#fff"; g.beginPath(); g.arc(260, 120, 13, 0, 6.3); g.fill(); g.strokeStyle = "#0b0e16"; g.lineWidth = 4; g.stroke();
      neonText(g, ko ? "네온 시티 지하철" : "NEON CITY METRO", W / 2, 22, 22, "#ffffff", 360);
    },
  },
  {
    id: "ad", kind: "big", draw(g, W, H, ko) {   // 지하상가 전광판 (네온 시티 생중계)
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#07102c"); gr.addColorStop(1, "#2a0b34"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 22; i++) { const h = 30 + ((i * 97) % 110), x = 10 + i * 23; g.fillStyle = ["#21d4fd", "#ff2bd6", "#ffe14a", "#35ff7a"][i % 4]; g.globalAlpha = 0.75; g.fillRect(x, H - 14 - h, 15, h); }
      g.globalAlpha = 1; icon(g, "drone", 70, 70, 80, "#ffe14a");
      neonText(g, ko ? "네온 시티" : "NEON CITY", W / 2 + 30, 70, 62, "#ffffff", 380);
      neonText(g, ko ? "지하상가 영업 중" : "UNDERMALL OPEN", W / 2, 132, 30, "#ff2bd6", 400);
    },
  },
];

function build(w) {
  const cv = new Cave();
  layout(cv);
  cv.surf = SURF;
  cv.build(w, THEMES);
  // 지형 높이: 열린 칸은 지하 바닥, 지상 광장 사각형 안의 암반 칸은 광장 바닥(TOP), 그 밖 암반은 0 (충돌체가 막는다)
  w.col.setTerrain((x, z) => { const k = cv.idx(x, z); if (k < 0) return 0; if (cv.ceil[k] > 0) return cv.floor[k]; return cv.inSurf(x, z) ? TOP : 0; });
  // 게임 쪽 지면 높이(w.h — 자리 고르기·지상 유닛 걸음·보스 기술·떨어진 아이템): 지상 결전 동안(def._surf) 지상 사각형 안은
  //  밑에 지하 방이 있는 칸도 광장 바닥(TOP) — 지상 적·보스가 지하 바닥 높이로 떨어지거나 지하에 나오지 않게 (수직구 구멍만 지하 바닥)
  //  y(실제 높이)를 주면 그 높이의 층: 광장 바닥보다 6m 넘게 아래(지하)면 지하 바닥 — 지하에 있는 내 기체·윙맨·카메라는 그대로
  //  물리 충돌 지형(col.heightFn)은 바꾸지 않는다 (광장 바닥은 천장 판 충돌체가 받친다)
  w.def._surf = false;   // 판마다 새로: 앞 판의 지상 결전 표시가 남지 않게
  w.h = (x, z, y) => { const f = w.col.height(x, z); return w.def._surf && f < TOP - 1 && !(y < TOP - 6) && cv.inSurf(x, z) && !inShaft(x, z) ? TOP : f; };
  w.water(WATER_Y, 0x14363f);
  const K = new Signs(w, SIGNS, 0.9);
  decorate(w, cv, K, { TH, LANES, WATER_Y });
  surface(w, K);
  for (const L of LANES) lane(w, L.pts, { color: L.color, width: L.width, minY: WATER_Y + 0.25, up: 0.12 });
  K.finish(0);                 // 간판 밝기 고정(깜빡임 없음)
  DEF._cave = cv;
}

// 지역 맵은 돌파 작전 전용이라 레이스 코스·피사체는 없다(빈 목록)
const DEF = {
  id: "city_r2",
  real: "indoor",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "네온 시티 지하",
  desc: "네온 시티 아래 지하철·하수도. 환승역과 침수된 하수 교차점, 기둥이 늘어선 빗물 저류조, 적이 뚫은 굴착 공동으로 이어지는 좁은 지하 연결망",
  size: 220,
  bounds: [206, 206, 44],   // 실내 벽·천장 안쪽: 코인·깃발처럼 자리를 고르는 코드가 바깥에 놓지 않게 (방 사이 암반은 충돌체로 막힘)
  ceiling: 170,             // 지상 광장 하늘 천장 (지하는 방마다 천장 판이 막는다. 광장 둘레 빌딩은 이보다 높다)
  indoor: true,             // 실내 맵: 돌파 작전이 함선·초거대 유닛을 내지 않고, 보스·유닛 크기를 방에 맞춘다
  // 지상 출구 광장: y 광장 바닥 · fin 요새 · gate 결전(요새 안뜰) · sp 다시 나오는 자리 · shaft 수직구(아래 바닥 y0) · siegeK 요새 크기 배율
  surface: { y: TOP, rect: SURF, inner: INNER, fin: SURF_FIN, gate: SURF_GATE, sp: SURF_SP, shaft: { x: (SHAFT[0] + SHAFT[1]) / 2, z: (SHAFT[2] + SHAFT[3]) / 2, y0: -2.6, via: "빗물 저류조", door: [18, 80] }, siegeK: SURF_K },
  seed: 6207,
  region: { base: "city", ops: [6, 7] },
  // 열린 바닥(방·터널) 위인지 — 적 배치가 암반 속을 고르지 않게. 이 값이 있으면 돌파 작전도 반경을 넓히지 않는다(요새는 북동 굴착 공동 안)
  //  this._surf(돌파 작전이 지상 결전(최종전 2단계) 동안 켠다): 지상 바닥만 — 수직구 구멍·빌딩 자리는 뺀다 (지하 방 위 칸도 이때는 w.h 가 광장 바닥)
  land(x, z) {
    const cv = DEF._cave; if (!cv) return false;
    if (this && this._surf) return x >= INNER[0] + 2 && x <= INNER[1] - 2 && z >= INNER[2] + 2 && z <= INNER[3] - 2 && !inShaft(x, z, 3) && !onBlock(x, z, 3);
    return cv.open(x, z);
  },
  // 그 자리의 실내 공간: 바닥·천장 높이와 좁은 쪽 폭 (보스·유닛 크기를 맞출 때). 지상 광장은 하늘 천장
  space(x, z) {
    const cv = DEF._cave; if (!cv) return null;
    if (!cv.open(x, z) || (this && this._surf && cv.inSurf(x, z) && !inShaft(x, z))) return cv.inSurf(x, z) ? { floor: TOP, ceil: DEF.ceiling, w: 120, sky: true } : null;   // 지상: 하늘이 트였다
    const f = cv.floorAt(x, z), c = cv.ceilAt(x, z) >= TOP ? DEF.ceiling : cv.ceilAt(x, z);
    const run = (dx, dz) => { let d = 0; while (d < 160 && cv.open(x + dx * (d + 2), z + dz * (d + 2))) d += 2; return d; };
    return { floor: f, ceil: c, w: Math.min(run(1, 0) + run(-1, 0), run(0, 1) + run(0, -1)) + 2 };
  },
  // HUD 고정 안내(hud.js): 지하에서 비상 수직구(지상 출구)가 120m 안이면 작은 초록 표지 (화면 밖이면 가장자리 화살표)
  //  돌파 작전 길 안내선이 이미 수직구로 이끄는 중이면 겹치지 않게 뺀다
  hudHint(h, s) {
    const S = DEF.surface, sh = S.shaft, p = s.player.body.pos, m = s.mode;
    if (p.y > S.y - 4 || (m.guide && m.guide.viaShaft && m.guide.P && m.guide.on)) return;
    const d = Math.hypot(p.x - sh.x, p.z - sh.z);
    if (d > 120) return;
    const q = DEF._hintP || (DEF._hintP = p.clone());
    q.set(sh.x, sh.y0 + 10, sh.z);
    h.fade(clamp01((120 - d) / 20));
    h.marker(q, s.camera, "#5dff8a", "지상 출구 ▲", d);
    h.fade(1);
  },
  env: {
    night: true, noStars: true, noWind: true, noShadow: true, cloud: 0, sky: { top: 0x0c1016, horizon: 0x18202a, bottom: 0x080a0e }, sunDir: [0.3, 1, 0.22], sunColor: 0xffe8cc, sun: 1.15, sunDisc: 0,
    hemi: 1.3, hemiSky: 0xb8c8dc, hemiGround: 0x6a5c4a, fog: { color: 0x141a20, near: 120, far: 520 }, envIntensity: 0.7,
    glow: 1.7, windowGlow: 1.0, bloom: { strength: 0.4, radius: 0.5, threshold: 0.92 }, exposure: 1.15,
  },
  spawn: { pos: [-167, 0.4, 167], yaw: -90 },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-167, 167], red: [110, -110], startOffset: 18, depots: [[-150, -19], [-38, 44], [34, 160], [166, 30]] },
  strike: { turrets: [[-150, -40], [-157, -160], [-21, -160], [166, 40], [34, 150]], core: [-38, 44] },
  supply: { depot: [-167, 167], camps: [[-150, -19], [-38, 44], [34, 160]] },
  convoy: { speed: 6.5, path: [[-170, 0, 120], [-170, 0, 40], [-120, 0, 70], [-80, 0, 70], [-40, 0, 50], [3, 0, 60], [3, 0, 118], [40, 0, 162], [90, 0, 163]] },
  boss: { pos: [-20, 22, 10] },
};

export default DEF;
