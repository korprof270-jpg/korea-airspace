// 돌파 작전 단계별 변형 맵: 맵(지형·구조물)은 같고, 작전마다 시간대·날씨·전황 구조물·출발/요새 쪽이 바뀐다
//  · 작전 1~15 (V1.85~): 묶음 1~5 / 6~7 / 8~12 는 그 테마의 지역 맵(maps/region/<base>-r1·r2·r3), 13~15 는 기본맵. 지역 맵이 아직 없으면 기본맵으로 (OP_GROUPS · strikeMapId)
//  · 변형 번호: 기본맵 표(ops 1~8)는 OP_GROUPS.base 로, 지역 맵 표는 작전 번호(없으면 묶음 안 순서)로, 표가 없으면 autoStage(OP_GROUPS.auto) — docs/map-redesign.md "15단계 매핑"
//  · Session 이 World 를 만들 때 stageDef(map, cfg) 를 거친다. 돌파 작전(cfg.mode === "strike")에서만 바뀌고 다른 모드는 기본맵 그대로
//  · 변형은 (맵, 작전 번호)만으로 정해진다 — 협동 손님도 같은 변형을 짓는다(무작위 씨앗을 쓰지 않음)
//  · 맵마다 손으로 쓴 8단계 표는 maps/stagevar/<맵>.js (목록: 아래 TABLES). 표가 없는 맵은 autoStage() 가 만든다
//  · 표의 형식·빌더 목록·규칙: docs/map-redesign.md "단계별 변형 작성법" · 검사: node tools/dev/stagevar-check.cjs [맵 ...]
//
// 한 단계(op)의 모양 — 모든 칸은 생략 가능
//  { name: "단계 이름", brief: "사령부 무전 한두 문장",
//    tod: "base"|"day"|"overcast"|"dawn"|"dusk"|"night"|"storm"|"siege"|"inferno"|"mist",   시간대 프리셋 (stagevar-kit.js TOD)
//    env: { ... },                    기본 env 위에 덮어쓸 값 (sky·fog 는 한 겹 합침, null 은 지우기)
//    weather: { kind, density, dir, wind, color, alpha, lightning } | null,   날씨 (kind: stagevar-kit.js WEATHER_KINDS)
//    start: "구역 이름" | [x, z],       출발 기지 (없으면 맵 기본 combat.blue)
//    fort: 각도(도, -40~40),            적 요새 방향을 기본(맵 기본 출발 기지 반대편 모서리 = 맵 밖에 비워 둔 곳)에서 돌린다. 요새는 늘 작전 구역 가장자리(반경 RE)에 선다
//    K: { ... },                      이 단계만의 색 묶음 덮어쓰기 (표 전체 K 위에)
//    overlay: [ { k: "빌더", at:[x,z] | where:"rim"|"lane"|"scatter"|"front"|"fort"|"near", zone, n, ...빌더 매개변수 }, ... ] 또는 (w, K, cx) => {}
//    auto: 0~5,                       자동 전황 구조물을 그 강도로 더 깐다 (0: 안 깜)
//    water: { dy },                   맵 수면(w.water)을 dy 만큼 올리거나 내린다 (침수·가뭄). |dy| ≤ 1.5
//    keep: [[x, z, r], ...] }         이 단계에서 따로 비워 둘 곳
import * as THREE from "../../vendor/three.module.min.js";
import { ZONES } from "../modes/strikezones.js";
import { LANES } from "../modes/strikelanes.js";
import { city, canyon, factory, snow, island, moon, airbase, frost } from "./stagevar/earth.js";
import { empire, orbit, outpost, vault, foundry, spaceport } from "./stagevar/machine.js";
import { ail, aildune, ailsea, ailwood, ailsky } from "./stagevar/ail.js";
import { city_r2, canyon_r2, airbase_r2, island_r2 } from "./stagevar/region-r2.js";
import { REGION_MAPS } from "./region/index.js";
import { H, RADIUS, TAG, pal, envFor, Weather, smokeColumns, searchlights, seedHelpers } from "./stagevar-kit.js";

// 표 목록: 맵 하나 = export 하나({ K, ops: { 1..8 } }), 진영마다 파일 하나. 지역 맵 표의 키는 지역 맵 id
const TABLES = { city, canyon, empire, factory, snow, island, moon, aildune, ailsea, ailwood, ailsky, airbase, orbit, outpost, vault, foundry, spaceport, frost, ail, city_r2, canyon_r2, airbase_r2, island_r2 };

export const STAGE_OPS = 30;   // 돌파 작전 작전 수 (modes/strike.js OPS 와 같게)
export const BASE_OPS = 8;     // 기본맵 손 표·자동 변형의 단계 수 (maps/stagevar/<맵>.js ops 1~8)
const SPACE = new Set(["moon", "orbit"]);

// ── 작전 묶음 (V1.85~, 사용자 결정): 1~5 외곽(r1) · 6~7 지하·내부(r2) · 8~12 경계(r3) · 13~15 심장부(기본맵) ──
//  tag: 지역 맵 id 꼬리(<base>_<tag>), null 은 기본맵 · fin: 묶음 최종전 작전
//  base: 이 묶음을 기본맵에서 할 때(지역 맵이 아직 없을 때) 쓰는 기본맵 표 번호(1~8) — 13~15 는 극적인 6·7·8
//  auto: 표 없는 지역 맵의 자동 변형 단계(AUTO 1~8) — 묶음 안에서 낮 → 저녁 → 밤 → 폭풍 → 공성처럼 흐른다
//  indoor: 실내·지하형 묶음 — 자동 변형에서 하늘색(시간대)·비·눈을 바꾸지 않는다
export const OP_GROUPS = [
  { tag: "r1", from: 1, to: 5, fin: 5, name: "외곽", base: [1, 2, 3, 4, 7], auto: [1, 3, 5, 6, 7] },
  { tag: "r2", from: 6, to: 7, fin: 7, name: "지하·내부", base: [5, 6], auto: [5, 7], indoor: true },
  { tag: "r3", from: 8, to: 12, fin: 12, name: "경계", base: [3, 4, 5, 6, 7], auto: [4, 5, 6, 7, 8] },
  { tag: null, from: 13, to: 15, fin: 15, name: "심장부", base: [6, 7, 8], auto: [6, 7, 8] },
  // 2막: 같은 네 묶음을 다른 맵·다른 시간대로 한 번 더 (1막에서 쓴 맵·변형 짝과 겹치지 않게)
  { tag: "r1", from: 16, to: 20, fin: 20, name: "외곽", base: [3, 4, 3, 5, 8], auto: [5, 7, 3, 6, 8] },
  { tag: "r2", from: 21, to: 22, fin: 22, name: "지하·내부", base: [7, 8], auto: [5, 7], indoor: true },
  { tag: "r3", from: 23, to: 27, fin: 27, name: "경계", base: [6, 5, 4, 7, 8], auto: [7, 4, 6, 5, 8] },
  { tag: null, from: 28, to: 30, fin: 30, name: "심장부", base: [6, 7, 8], auto: [6, 7, 8] },
];
export const opGroup = (op) => { const n = clamp(op | 0 || 1, 1, STAGE_OPS); return OP_GROUPS.find((g) => n >= g.from && n <= g.to); };
// 지역 맵 id → 기본맵 id (기본맵이면 그대로)
export const baseOf = (id) => { const m = REGION_MAPS[id]; return (m && m.region && m.region.base) || (m ? String(id).replace(/_r\d+$/, "") : id); };
// 작전 op 에서 실제로 불러올 맵 id: 그 묶음의 지역 맵이 있으면 지역 맵, 없으면 기본맵. (기본맵 id, 작전)만으로 정해진다 → 협동도 모두 같은 맵
export function strikeMapId(base, op) {
  const b = baseOf(base), g = opGroup(op), id = g.tag ? `${b}_${g.tag}` : b;
  return g.tag && REGION_MAPS[id] ? id : b;
}
// 묶음이 쓰는 지역 맵 (없으면 null) — 메뉴의 묶음 이름표
export const groupRegion = (base, g) => (g.tag && REGION_MAPS[`${baseOf(base)}_${g.tag}`]) || null;
// 2막(16~30): 미션 → { 실제 맵: 변형 번호 }. 줄거리의 구역이 적 본진·성문·출발 기지와 겹치지 않는 변형을 골라 둔 것 (tools/dev/plot-check.mjs --pick 이 계산한다)
export const PICK = {
  16: { frost_r1: 1, spaceport_r1: 1, ailsky_r1: 1 },
  17: { canyon_r1: 1, foundry_r1: 1, aildune_r1: 1 },
  18: { island_r1: 1, outpost_r1: 1, ailwood_r1: 1 },
  19: { snow_r1: 1, orbit_r1: 1, ailsea_r1: 1 },
  20: { airbase_r1: 5, vault_r1: 5, ail_r1: 5 },
  21: { island_r2: 1, empire_r2: 1, aildune_r2: 1 },
  22: { airbase_r2: 2, foundry_r2: 2, ailsky_r2: 2 },
  23: { city_r3: 1, outpost_r3: 1, ailwood_r3: 1 },
  24: { factory_r3: 1, spaceport_r3: 1, ail_r3: 1 },
  25: { canyon_r3: 1, vault_r3: 1, ailsea_r3: 1 },
  26: { island_r3: 1, orbit_r3: 1, aildune_r3: 1 },
  27: { airbase_r3: 5, empire_r3: 5, ailsky_r3: 5 },
  28: { canyon: 2, foundry: 2, ailwood: 2 },
  29: { airbase: 2, spaceport: 2, ailsea: 3 },
  30: { moon: 8, orbit: 8, ail: 7 },
};
// (실제 맵 def, 작전) → 변형 번호. region: 지역 맵인지 · v: 기본맵 표/자동 단계(1~8) · local: 묶음 안 순서(1~)
export function stageVar(def, op) {
  const n = clamp(op | 0 || 1, 1, STAGE_OPS), g = opGroup(n), local = n - g.from + 1, region = !!REGION_MAPS[def.id];
  const p = (PICK[n] || {})[def.id], v = (region ? g.auto : g.base)[local - 1] || clamp(n, 1, BASE_OPS);
  return { n, g, local: (region && p) || local, region, v: p || v };
}

// 돌파 작전 구역 반경 (strike.js 와 같은 식): 원래 반경 + 150~240m. 바깥이 허공·물인 맵(land)과 궤도 요새는 그대로
export const strikeSize = (def) => (!def.land && def.id !== "orbit" ? def.size + Math.min(240, Math.max(150, def.size * 0.9)) : def.size);

const mul32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 맵 테마 → 자동 변형의 날씨 (표가 없는 맵에 씀). 없으면 비
const THEME_WX = { snow: "snow", frost: "snow", canyon: "sand", outpost: "sand", aildune: "sand", island: "ash", foundry: "ash", empire: "ash", vault: "ash", moon: "dust", orbit: "debris", ailwood: "spores", ailsky: "storm", ail: "mist" };

// 표 찾기: TABLES[맵].ops[op] (+ 표 전체 K). 없으면 자동
//  op 은 돌파 작전 작전 번호(1~15). 기본맵 표는 변형 번호 v(OP_GROUPS.base)로, 지역 맵 표는 작전 번호 → 없으면 묶음 안 순서로 찾는다
//  돌려주는 spec.op 는 씨앗·표 번호(v 또는 지역 표 번호 — 같은 변형이면 같은 모습), spec.cop 는 작전 번호
export function stageSpec(def, op) {
  const T = TABLES[def.id], sv = stageVar(def, op);
  const key = sv.region ? (T && T.ops && T.ops[sv.n] ? sv.n : sv.local) : sv.v;
  if (!T || !T.ops || !T.ops[key]) {
    const auto = autoStage(def, sv.v);
    if (sv.region && sv.g.indoor) { auto.tod = "base"; auto.weather = sv.local > 1 ? { kind: "dust", density: 0.4 } : null; auto.auto = Math.min(auto.auto, 2); }   // 지하: 하늘·비 없음, 흙먼지만
    if (sv.region && def.surface && sv.n === sv.g.to) auto.surface = true;   // 실내 맵 묶음 최종전: 지상 출구 광장에서 (def.surface)
    return { ...auto, authored: false, op: sv.region ? sv.n : sv.v, cop: sv.n, v: sv.v, K: pal(auto.K) };
  }
  const o = T.ops[key];
  return { ...o, authored: true, op: key, cop: sv.n, v: sv.v, K: pal(Object.assign({}, T.K || {}, o.K || {})), auto: o.auto ?? 0 };
}

// 세계를 짓기 전에: 돌파 작전이면 env 를 바꾸고 build 뒤에 전황 구조물·날씨를 얹는 감싼 def 를 돌려준다
export function stageDef(map, cfg) {
  if (!cfg || cfg.mode !== "strike" || cfg.noStage) return map;
  const spec = stageSpec(map, cfg.op || 1);
  const def = Object.create(map);
  def.env = envFor(map.env || {}, spec.tod || "base", spec.env, SPACE.has(baseOf(map.id)));
  def.build = (w) => { map.build(w); applyStage(w, map, spec); };
  return def;
}

// 출발 기지·요새 방향·결전장: strike.js 가 그대로 쓴다 (겹침 검사와 같은 값이어야 해서 여기서 한 번만 계산)
export function strikeFrame(def, spec) {
  const Z = ZONES[def.id] || [], mc = def.combat || { blue: [-150, 150] };
  const zp = (v) => { if (Array.isArray(v)) return v; const z = typeof v === "string" && Z.find((q) => q.name === v); return z ? [z.x, z.z] : null; };
  const home = zp(spec.start) || mc.blue.slice(0, 2);
  const size = strikeSize(def), RE = size - 70, lim = size - 75;
  // 요새는 늘 기본 출발 기지(combat.blue) 반대편 모서리 쪽 — 맵 밖에 비워 둔 곳. 표의 fort(도)로 ±40° 안에서 돌릴 수 있다
  const fa = Math.atan2(mc.blue[1], mc.blue[0]) + Math.PI + (spec.fortJ || 0) + (clamp(+spec.fort || 0, -40, 40) * Math.PI) / 180;
  const fin = [clamp(Math.cos(fa) * RE, -lim, lim), clamp(Math.sin(fa) * RE, -lim, lim)];
  const ax = fin[0] - home[0], az = fin[1] - home[1], al = Math.hypot(ax, az) || 1;
  const gate = [fin[0] - (ax / al) * 125, fin[1] - (az / al) * 125];
  return { home, fortAng: fa, fin, gate, size, RE };
}

// ── 비워 둘 곳 (구역 중심·장치·비행로·출발·요새) ──
function keepOuts(def, frame, spec, w) {
  const circ = [], segs = [];
  const devP = (q) => [q[0], q[2]];
  for (const z of ZONES[def.id] || []) {
    circ.push([z.x, z.z, Math.max(z.r || 25, 32), "zone:" + z.name]);
    const d = z.dev;
    if (d) {
      for (const q of d.pts || []) circ.push([...devP(q), 14, "dev:" + z.name]);
      // 실내 장치 임무(strikeindoor.js): 방화문·제어반·방·코어 둘레, 탈출로·선로는 비행로처럼 띠로 비운다
      for (const o of d.doors || []) circ.push([o.p[0], o.p[1], o.w / 2 + 6, "door"], [...devP(o.panel), 12, "panel"], [o.room[0], o.room[1], 16, "room"]);
      if (d.core) circ.push([...devP(d.core), 16, "core"]);
      for (const P of [d.route, d.track]) if (P) for (let i = 1; i < P.length; i++) segs.push([P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]]);
    }
  }
  const sp = def.spawn && def.spawn.pos; if (sp) circ.push([sp[0], sp[2], 30, "spawn"]);
  const mc = def.combat || {};
  if (mc.blue) circ.push([mc.blue[0], mc.blue[1], 30, "blue"]);
  circ.push([frame.home[0], frame.home[1], 48, "home"], [frame.fin[0], frame.fin[1], 130, "fort"], [frame.gate[0], frame.gate[1], 58, "gate"]);
  for (const k of spec.keep || []) circ.push([k[0], k[1], k[2] || 20, "keep"]);
  for (const L of LANES[def.id] || []) for (let i = 1; i < L.length; i++) segs.push([L[i - 1][0], L[i - 1][1], L[i][0], L[i][1]]);
  void w;
  return { circ, segs, LANE_W: 13 };
}
const segDist = (x, z, s) => { const dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1, t = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / L2, 0, 1); return Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t); };

// 변형 문맥: 빌더·배치기가 쓴다
function makeCtx(w, def, spec, frame) {
  const ko = keepOuts(def, frame, spec, w), placed = [], skipped = [];
  const R = mul32(hashStr(def.id) ^ Math.imul(spec.op || 1, 2654435761));
  const lim = frame.size - 6, base = def.size;
  const cx = {
    w, def, spec, frame, ko, placed, skipped, R, smoke: [], beams: [], Z: ZONES[def.id] || [], lanes: LANES[def.id] || [], base,
    // (x,z) 둘레 r 이 비어 있어 구조물을 놓아도 되는지
    free(x, z, r, o = {}) {
      if (Math.abs(x) > lim - r || Math.abs(z) > lim - r) return false;
      if (def.land && !def.land(x, z)) return false;
      const h0 = w.h(x, z);
      if (w.waterY !== undefined && h0 < w.waterY + 0.4 && !o.water) return false;
      for (const c of ko.circ) if (Math.hypot(x - c[0], z - c[1]) < c[2] + r) return false;
      for (const s of ko.segs) if (segDist(x, z, s) < ko.LANE_W + r) return false;
      for (const p of placed) if (Math.hypot(x - p[0], z - p[1]) < r + p[2]) return false;
      if (o.solid !== false) {
        let hmin = h0, hmax = h0;
        const _p = cx._p || (cx._p = new THREE.Vector3());
        for (let i = 0; i < 9; i++) {
          const a = (i / 8) * Math.PI * 2, rr = i === 8 ? 0 : r * 0.75, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, h = w.h(px, pz);
          hmin = Math.min(hmin, h); hmax = Math.max(hmax, h);
          _p.set(px, h + 2.2, pz);
          const hit = w.col.hitBy(_p, 1.2);
          if (hit && hit !== true && hit.tag !== TAG) return false;
        }
        if (hmax - hmin > (o.slope ?? Math.max(2.5, r * 0.35))) return false;
      }
      return true;
    },
    take(x, z, r) { placed.push([x, z, r]); },
  };
  return cx;
}

// 배치: 항목 하나 → 놓을 자리 목록 [{x,z,ang}]
function spots(cx, e) {
  const R = cx.R, r = e.r0 ?? RADIUS[e.k] ?? 6, n = e.n ?? 1, out = [];
  const ok = (x, z) => cx.free(x, z, r, e);
  const zonesOf = () => { const names = e.zone ? [].concat(e.zone) : null; return cx.Z.filter((z) => !names || names.includes(z.name)); };
  const tries = (gen) => { for (let i = 0; i < n * 30 && out.length < n; i++) { const s = gen(i); if (s && ok(s.x, s.z)) { out.push(s); cx.take(s.x, s.z, r); } } };
  if (e.at) {
    const pts = Array.isArray(e.at[0]) ? e.at : [e.at];
    for (const p of pts) { if (e.force || ok(p[0], p[1])) { out.push({ x: p[0], z: p[1], ang: e.ang ?? 0 }); cx.take(p[0], p[1], r); } else cx.skipped.push(`${e.k}@${p[0].toFixed(0)},${p[1].toFixed(0)}`); }
    return out;
  }
  const W = e.where || "scatter";
  if (W === "rim") {
    const Zs = zonesOf();
    if (!Zs.length) return out;
    tries((i) => { const z = Zs[i % Zs.length], a = R() * Math.PI * 2, d = Math.max(z.r || 25, 32) + r + (e.gap ?? 4) + R() * 10; return { x: z.x + Math.cos(a) * d, z: z.z + Math.sin(a) * d, ang: -a / (Math.PI / 180) + 90 }; });
  } else if (W === "lane") {
    const L = cx.lanes; if (!L.length) return out;
    tries(() => { const P = L[Math.floor(R() * L.length)], i = 1 + Math.floor(R() * (P.length - 1)), t = R(), x0 = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, z0 = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t;
      const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], l = Math.hypot(dx, dz) || 1, s = R() < 0.5 ? -1 : 1, off = (e.off ?? 13 + r + 4) + R() * 8;
      return { x: x0 - (dz / l) * off * s, z: z0 + (dx / l) * off * s, ang: Math.atan2(-dz, dx) / (Math.PI / 180) }; });
  } else if (W === "near") {
    const c = e.near, rad = e.rad ?? 40;
    tries(() => { const a = R() * Math.PI * 2, d = (e.min ?? 0) + Math.sqrt(R()) * (rad - (e.min ?? 0)); return { x: c[0] + Math.cos(a) * d, z: c[1] + Math.sin(a) * d, ang: R() * 360 }; });
  } else if (W === "front" || W === "fort") {
    // front: 출발 → 요새 축을 따라 (t 0.25~0.9, 옆으로 ±160m) · fort: 요새를 둘러싼 띠 (요새에서 140~230m, 출발 쪽 반원)
    const F = cx.frame, hx = F.home[0], hz = F.home[1], ax = F.fin[0] - hx, az = F.fin[1] - hz, L = Math.hypot(ax, az) || 1, ux = ax / L, uz = az / L;
    tries(() => {
      if (W === "front") { const t = (e.t0 ?? 0.25) + R() * ((e.t1 ?? 0.9) - (e.t0 ?? 0.25)), s = (R() - 0.5) * 2 * (e.side ?? 160); return { x: hx + ux * L * t - uz * s, z: hz + uz * L * t + ux * s, ang: Math.atan2(uz, ux) / (Math.PI / 180) + 90 + (R() - 0.5) * 30 }; }
      const a = Math.atan2(-uz, -ux) + (R() - 0.5) * Math.PI * 1.1, d = (e.min ?? 140) + R() * ((e.max ?? 230) - (e.min ?? 140));
      return { x: F.fin[0] + Math.cos(a) * d, z: F.fin[1] + Math.sin(a) * d, ang: -a / (Math.PI / 180) + 90 };
    });
  } else {
    const rad = e.rad ?? cx.base * 0.95;
    tries(() => { const a = R() * Math.PI * 2, d = Math.sqrt(R()) * rad; return { x: Math.cos(a) * d, z: Math.sin(a) * d, ang: R() * 360 }; });
  }
  return out;
}

// 항목 하나 짓기
function buildEntry(cx, e, K) {
  const f = H[e.k];
  if (!f) { cx.skipped.push(`알 수 없는 빌더 ${e.k}`); return; }
  if (e.k === "wall" && !e.a) {   // 구역 둘레 성벽(호): zone 이름(들) 또는 "fortside"(요새에 가까운 구역 n 곳). 칸마다 비어 있는 곳에만
    let Zs = e.zone === "fortside" || !e.zone ? cx.Z.filter((z) => Math.hypot(z.x - cx.frame.fin[0], z.z - cx.frame.fin[1]) > 150 && Math.hypot(z.x - cx.frame.home[0], z.z - cx.frame.home[1]) > 120).sort((p, q) => Math.hypot(p.x - cx.frame.fin[0], p.z - cx.frame.fin[1]) - Math.hypot(q.x - cx.frame.fin[0], q.z - cx.frame.fin[1])).slice(0, e.n || 2) : cx.Z.filter((z) => [].concat(e.zone).includes(z.name));
    for (const z of Zs) {
      const rr = Math.max(z.r || 25, 32) + (e.gap ?? 16), a0 = ((e.a0 ?? 0) * Math.PI) / 180, a1 = ((e.a1 ?? 360) * Math.PI) / 180, n = Math.max(2, Math.round(((a1 - a0) * rr) / 12));
      for (let i = 0; i < n; i++) {
        if (i % 4 === 3) continue;   // 문: 네 칸마다 한 칸 비운다
        const t0 = a0 + ((a1 - a0) * i) / n, t1 = a0 + ((a1 - a0) * (i + 1)) / n, tm = (t0 + t1) / 2, mx = z.x + Math.cos(tm) * rr, mz = z.z + Math.sin(tm) * rr;
        if (!cx.free(mx, mz, 6.5, { slope: 6 })) continue;
        cx.take(mx, mz, 6);
        f(cx.w, z.x + Math.cos(t0) * rr, z.z + Math.sin(t0) * rr, { ...e, b: [z.x + Math.cos(t1) * rr, z.z + Math.sin(t1) * rr] }, K, cx);
      }
    }
    return;
  }
  if (e.k === "wall") {   // 성벽: a→b 를 통째로. 비워 둘 곳에 걸치는 칸은 자동으로 비운다
    const a = e.a, b = e.b, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12)), gaps = [...(e.gaps || [])];
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (!cx.free(x, z, 7, { solid: false })) gaps.push([i / n, (i + 1) / n]); else cx.take(x, z, 6); }
    f(cx.w, a[0], a[1], { ...e, b, gaps }, K, cx);
    return;
  }
  for (const s of spots(cx, e)) f(cx.w, s.x, s.z, { ...e, ang: e.ang ?? s.ang }, K, cx);
}

// ── 자동 전황 구조물: 강도 lv (1 외곽 경계 · 2 교전 흔적 · 3 점령·요새화 · 4 공성 · 5 불타는 결전) ──
export function autoOverlay(lv, theme) {
  if (!lv) return [];
  const cold = theme === "snow", L = [];
  const add = (k, where, n, o = {}) => L.push({ k, where, n, ...o });
  if (lv === 1) { add("banner", "rim", 4); add("barricade", "rim", 4); add("tower", "front", 2, { t0: 0.5, light: false }); add("depot", "rim", 2); }
  if (lv === 2) { add("crater", "scatter", 8, { r: 5 + 0 }); add("rubble", "scatter", 6); add("wreck", "lane", 5); add("smoke", "front", 4, { h: 80 }); add("barricade", "rim", 6); add("barbed", "rim", 4); add("flak", "front", 2); add("fire", "scatter", 3); add("banner", "rim", 3); }
  if (lv === 3) { add("barricade", "rim", 8); add("barbed", "rim", 6); add("flak", "rim", 4); add("tower", "rim", 4); add("bunker", "front", 3); add("banner", "rim", 5); add("hedgehogs", "lane", 4); add("searchlight", "front", 3); add("crater", "scatter", 4); add("smoke", "front", 3, { h: 70 }); add("wreck", "lane", 3); if (cold) add("ice", "scatter", 4); add("emblem", "front", 2); add("wall", "rim", 0, { zone: "fortside", n: 2, h: 6 }); }
  if (lv === 4) { add("flak", "fort", 6); add("tower", "fort", 4); add("bunker", "fort", 4); add("barricade", "fort", 6); add("hedgehogs", "fort", 4); add("searchlight", "fort", 4); add("banner", "fort", 4); add("barricade", "rim", 6); add("flak", "rim", 3); add("smoke", "front", 4, { h: 90 }); add("fire", "front", 3); add("crater", "front", 6); add("wreck", "lane", 3); add("emblem", "fort", 2); add("wall", "rim", 0, { zone: "fortside", n: 3, h: 8 }); }
  if (lv === 5) { add("fire", "scatter", 10); add("smoke", "scatter", 7, { h: 110, r: 8 }); add("rubble", "scatter", 10); add("crater", "scatter", 8); add("wreck", "lane", 6); add("flak", "fort", 4); add("tower", "fort", 3); add("banner", "fort", 4); add("emblem", "front", 3); add("barricade", "rim", 4); }
  return L;
}

// ── 표가 없는 맵의 자동 8단계: 시간대·날씨·출발 방향·전황 강도를 단계에 맞춰 ──
const AUTO = [
  { name: "외곽 침투", sub: "맑은 낮", tod: "base", wx: 0, lv: 1, rot: 0, depth: 1 },
  { name: "외곽 교란", sub: "흐린 오후", tod: "overcast", wx: 0.35, lv: 1, rot: 0.6, depth: 1 },
  { name: "전선 돌파", sub: "저녁 노을", tod: "dusk", wx: 0, lv: 2, rot: -0.6, depth: 0.85 },
  { name: "전선 확대", sub: "해 질 녘 포화", tod: "dusk", wx: 0.6, lv: 2, rot: 0.9, depth: 0.7 },
  { name: "점령지 잠입", sub: "한밤", tod: "night", wx: 0.8, lv: 3, rot: -0.9, depth: 0.55 },
  { name: "점령지 폭풍", sub: "폭풍우 밤", tod: "storm", wx: 1.2, lv: 3, rot: 0.5, depth: 0.4 },
  { name: "요새 공성", sub: "붉은 밤", tod: "siege", wx: 0.7, lv: 4, rot: -0.3, depth: 0.2 },
  { name: "최후의 결전", sub: "불타는 하늘", tod: "inferno", wx: 1, lv: 5, rot: 0, depth: 0.05 },
];
const WX_WORD = { rain: "비", storm: "폭풍우", snow: "눈", blizzard: "눈보라", ash: "잿가루", embers: "불티", sand: "모래바람", sandstorm: "모래폭풍", dust: "먼지", spores: "포자", mist: "안개", debris: "잔해 구름" };
export function autoStage(def, op) {
  const A = AUTO[op - 1], base = THEME_WX[def.id] || THEME_WX[baseOf(def.id)] || "rain", night0 = !!(def.env && def.env.night), space = SPACE.has(baseOf(def.id));
  // 날씨: 테마 날씨를 단계 세기로. 5~6단계는 더 거칠게, 8단계는 불티(진공 맵은 잔해)
  let kind = base, density = A.wx;
  if (op === 6) kind = { rain: "storm", snow: "blizzard", sand: "sandstorm" }[base] || base;
  if (op === 8) { kind = space ? "debris" : base === "snow" ? "blizzard" : "embers"; density = 0.9; }
  if (base === "storm" && op < 5) kind = "rain";
  const weather = density > 0 ? { kind, density } : null;
  let tod = A.tod;
  if (night0 && (tod === "dusk" || tod === "overcast")) tod = "base";
  if (base === "mist" && op === 4) tod = "mist";
  // 출발: 1단계는 기본 출발 기지, 뒤로 갈수록 기본 출발 방향을 좌우로 돌리며(rot) 맵 안쪽(depth)의 구역에서 — 점점 적진 깊숙이
  const Z = ZONES[def.id] || [], mc = def.combat || { blue: [-150, 150] }, aS = Math.atan2(mc.blue[1], mc.blue[0]), r0 = Math.hypot(mc.blue[0], mc.blue[1]);
  let start = null;   // def.lineStart(regionplan.js 맵): 구역이 출발 기지에서 요새 쪽으로 차례로 놓여 있어 출발 자리를 바꾸지 않는다
  if (!def.lineStart && op > 1 && Z.length >= 6) {
    const a = aS + A.rot, tx = Math.cos(a) * r0 * A.depth, tz = Math.sin(a) * r0 * A.depth;
    start = Z.slice().sort((p, q) => Math.hypot(p.x - tx, p.z - tz) - Math.hypot(q.x - tx, q.z - tz))[0].name;
  }
  const H0 = (hashStr(def.id) % 1000) / 1000;
  const sz = start ? Z.find((z) => z.name === start) : null;
  const where = sz ? `${sz.name} 쪽` : "출발 기지";
  const wtxt = weather ? `${WX_WORD[weather.kind] || "악천후"} 속에` : "시야가 트인 지금";
  const BRIEF = [
    `${where}에서 출발한다. 적 경계선이 아직 얇다. ${wtxt} 조용히 파고들어라.`,
    `${where}로 우회한다. 적 보급로를 끊어 외곽을 흔들어라.`,
    `해가 진다. ${where}부터 전선이 맞닿았다. 교전 흔적을 따라 밀고 들어가라.`,
    `${where}에서 반대편 전선을 연다. ${wtxt} 적 포화를 뚫어라.`,
    `적 점령지 한복판이다. 바리케이드와 감시탑 사이로 ${where}부터 침투한다.`,
    `${wtxt} 시야가 짧다. 요새화된 점령지를 ${where}부터 돌파하라.`,
    `적 본진 요새 앞이다. 방공 진지와 탐조등이 하늘을 덮었다. ${where}에서 공성을 시작한다.`,
    `${def.name || "작전 지역"} 전역이 불타고 있다. 마지막 결전이다. 모든 화력을 본진으로.`,
  ];
  return { op, name: `${A.name} · ${A.sub}`, brief: BRIEF[op - 1], tod, weather, start, fortJ: (H0 - 0.5) * 0.5, auto: A.lv, K: {} };
}

// ── 짓기 ──
// 평평하고 비어 있는 땅 (enemies.js groundSpot 과 같은 방식, 기본맵 구조물만 있을 때 · 돌파 작전 반경 기준). 씨앗 고정
function groundSpot(w, def, size, x, z, rad, need, R) {
  const p = new THREE.Vector3(), a2 = new THREE.Vector3();
  for (let i = 0; i < 60; i++) {
    const a = R() * 6.283, r = i ? R() * rad * (1 + i / 30) : 0;
    p.set(clamp(x + Math.cos(a) * r, -size + 20, size - 20), 0, clamp(z + Math.sin(a) * r, -size + 20, size - 20));
    if (def.land && i < 56 && !def.land(p.x, p.z)) continue;
    p.y = w.h(p.x, p.z);
    let flat = true;
    for (let k = 0; k < 6 && flat; k++) if (Math.abs(w.h(p.x + Math.cos(k * 1.047) * need, p.z + Math.sin(k * 1.047) * need) - p.y) > 2.2) flat = false;
    a2.copy(p); a2.y += need * 0.8 + 1;
    if (flat && !w.col.blocked(a2, need * 0.7)) return [p.x, p.z];
  }
  return [p.x, p.z];
}

export function applyStage(w, def, spec) {
  const frame = strikeFrame(def, spec);
  // 요새·결전장 자리를 기본맵 위에서 확정한다 (strike.js 가 그대로 쓴다 → 변형 구조물이 비워 둔 자리와 정확히 같다)
  { const R = mul32(hashStr(def.id + "#fort") ^ (spec.op || 1));
    frame.fin = groundSpot(w, def, frame.size, frame.fin[0], frame.fin[1], 30, 14, R);
    const ax = frame.fin[0] - frame.home[0], az = frame.fin[1] - frame.home[1], al = Math.hypot(ax, az) || 1;
    frame.gate = groundSpot(w, def, frame.size, frame.fin[0] - (ax / al) * 125, frame.fin[1] - (az / al) * 125, 30, 10, R); }
  const cx = makeCtx(w, def, spec, frame), K = spec.K || pal();
  seedHelpers(hashStr(def.id + ":" + (spec.op || 1)));
  // 실내 맵 묶음 최종전(spec.surface): 요새·결전장을 지상 출구 광장으로 (변형 구조물은 지하 요새 자리를 그대로 비워 둔다)
  const sf = spec.surface && def.surface ? def.surface : null;
  w.stage = { op: spec.cop ?? spec.op, v: spec.v ?? spec.op, region: !!REGION_MAPS[def.id], name: spec.name || "", brief: spec.brief || "", authored: !!spec.authored, home: frame.home, fortAng: frame.fortAng, fin: sf ? sf.fin.slice() : frame.fin, gate: sf ? sf.gate.slice() : frame.gate, surface: !!sf, ko: cx.ko, skipped: cx.skipped, placed: cx.placed, weather: spec.weather ? spec.weather.kind : null };
  if (spec.water && w.waterMesh && w.waterY !== undefined) { const dy = clamp(spec.water.dy || 0, -1.5, 1.5); w.waterMesh.position.y += dy; w.waterY += dy; }
  const list = [];
  if (typeof spec.overlay === "function") spec.overlay(w, K, cx);
  else if (Array.isArray(spec.overlay)) list.push(...spec.overlay);
  list.push(...autoOverlay(spec.auto || 0, THEME_WX[def.id] || THEME_WX[baseOf(def.id)] || "rain"));
  for (const e of list) { try { buildEntry(cx, e, K); } catch (err) { cx.skipped.push(`${e.k}: ${err.message}`); } }
  smokeColumns(w, cx.smoke);
  searchlights(w, cx.beams);
  if (spec.weather && spec.weather.kind) new Weather(w, spec.weather);
  if (spec.weather && (spec.weather.kind === "rain" || spec.weather.kind === "storm") && w.setWet) w.setWet(Math.max(0.75, w.env.wet || 0));   // 비: 바닥마다 웅덩이·반사 (gfx.js)
  return cx;
}
// 표 작성용: 문맥 함수 안에서 항목 하나를 지을 때 (overlay 를 함수로 쓸 때)
export const build = (cx, e) => buildEntry(cx, e, cx.spec.K || pal());
