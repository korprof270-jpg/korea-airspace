// 돌파 작전 · 맵 기믹: 구역(보스전·방어전)마다 놓이는 쓸 수 있는 지형지물
//  · 네 갈래 (GIM_KINDS.cat)
//    fall 무너뜨리는 구조물 — 크레인·급수탑·굴뚝·바위 기둥. 쏘면(제 체력, 기울어짐·연기로 손상 표시) 쏜 쪽 반대로 쓰러진다(거꾸로 선 진자 — 서서히 빨라진다).
//         쓰러진 자리에 있던 적은 큰 피해, 보스는 큰 피해 + 휘청임(BossBrain.gimStagger). 선 충돌체는 꺼지고 누운 충돌체(엄폐물)가 생긴다
//    dev  가동 장치 — 바닥 고리 안에 1초 머물거나 제어반을 쏘면 켜진다(재사용 대기). turret 아군 포탑 · emp 보스 실드·패턴 정지 + 약점 노출 · wall 탄을 막는 방벽
//    haz  위험 지대 — fuel 연료 탱크(쏘면 0.9초 뒤 폭발) · vent 증기/용암 분출구(주기, 2초 예고) · hv 고압선(애자를 쏘면 끊어져 8초 감전 지대). 안에 있으면 나도 다친다
//    aid  생존 보조 — repair 수리대(고리 안에 낮게 머물면 회복, 충전량 한정) · cover 엄폐 블록 · smoke 연막(안에 있는 동안 적이 나를 놓친다)
//  · 글자 없이 알린다: 머리 위 마름모 표식(갈래마다 색·그림), 바닥 범위 고리, 손상 상태. 갈래마다 처음 가까이 갔을 때만 hud.say 한 줄
//  · 번쩍임·깜박임·슬로모션 없음: 밝기는 늘 일정하거나 0.3초 넘게 천천히 변한다. 전체 화면 효과 없음
//  · 자리: 구역 중심 둘레에서 씨앗 난수(맵 id + 구역 자리, 맵·모드 RNG 와 따로)로 고르고 충돌체·기울기·물을 피한다. 스테이지를 정할 때(_go) 놓고 다음 스테이지 때 거둔다
//    → 맵 생성 순서는 그대로. 협동: 같은 씨앗이라 자리는 모두 같고, 상태(부서짐·대기)는 저마다 (보스 피해는 기존 피해 동기화로 전해진다)
//  · 맵 표(GIM_MAPS): 맵마다 쓸 종류와 겉모습, 구역 이름별 지정(zones). 표에 없는 맵은 기믹이 없다 (나중에 표만 채우면 된다)
import * as THREE from "../../vendor/three.module.min.js";

const V3 = THREE.Vector3, _v = new V3(), _w = new V3(), _u = new V3(), _q = new THREE.Quaternion(), UP = new V3(0, 1, 0);
const mul32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const _col = new THREE.Color();
const HP1 = 1e6;   // 맞는 구(prop)의 겉 체력 — 실제 체력은 따로 센다 (격파 연출·점수·슬로모션이 붙지 않게)

// 갈래 색 (표식·고리)
export const GIM_CAT = { fall: 0xffb02e, dev: 0x35d8ff, haz: 0xff5a36, aid: 0x4dff8a };
// 처음 가까이 갔을 때 한 줄 (갈래마다 — 생존 보조는 종류마다). 기기에 적어 두고 모두 합쳐 세 번까지만 띄운다
const SAY = { fall: "◆ 쏘면 무너진다", dev: "◆ 고리에 머물면 가동", haz: "◆ 위험 지대", repair: "◆ 고리 안에서 수리", smoke: "◆ 연막 — 적이 놓친다" };
const SAY_MAX = 3, SAY_KEY = "fpv.gimSaid";
const saidLoad = () => { try { return JSON.parse(localStorage.getItem(SAY_KEY) || "{}") || {}; } catch (e) { return {}; } };
const saidSave = (o) => { try { localStorage.setItem(SAY_KEY, JSON.stringify(o)); } catch (e) { /* 저장 못 해도 그만 */ } };
// 종류별 수치 (시험·보고서가 읽는다)
export const GIM_KINDS = {
  crane: { cat: "fall", cell: 0, H: 34, W: 3.2, hp: 420 },
  tower: { cat: "fall", cell: 0, H: 22, W: 4.6, hp: 360 },
  chimney: { cat: "fall", cell: 0, H: 38, W: 3.8, hp: 460 },
  pillar: { cat: "fall", cell: 0, H: 26, W: 5.2, hp: 420 },
  turret: { cat: "dev", cell: 1, on: 20, cd: 45, range: 110 },
  emp: { cat: "dev", cell: 2, on: 6, cd: 40, R: 70, stun: 3 },
  wall: { cat: "dev", cell: 3, on: 15, cd: 30, W: 16, H: 8 },
  fuel: { cat: "haz", cell: 4, hp: 70, R: 22, fuse: 0.9 },
  vent: { cat: "haz", cell: 5, R: 6, H: 24, idle: 5, warn: 2, on: 2.5 },
  hv: { cat: "haz", cell: 6, hp: 60, L: 26, R: 4.5, on: 8 },
  repair: { cat: "aid", cell: 7, R: 7, rate: 14, charge: 160 },
  cover: { cat: "aid", cell: 8 },
  smoke: { cat: "aid", cell: 9, on: 7, cd: 40, R: 15 },
};
// 피해 (적 · 보스(최대 체력 비율, 최소값) · 나)
export const GIM_DMG = {
  fall: { foe: 600, boss: 0.26, bossMin: 400, me: 70, stag: 3.5 },   // 보스: 최대 체력 비율 (환경 이용은 막을 뚫는 큰 피해)
  fuel: { foe: 320, boss: 0.13, bossMin: 220, me: 45, stag: 2 },
  vent: { foe: 110, boss: 0.015, me: 24, stag: 1.5 },      // 초당
  hv: { foe: 130, boss: 0.03, me: 20, stag: 2.5 },         // 초당
};
// 맵 표: fall·haz·dev 는 그 맵에서 쓸 종류(앞의 것부터 돌려 쓴다) · skin 겉모습 · zones 구역 이름별 지정({ fall, haz, dev } 로 그 구역에서 쓸 종류를 바꾼다)
//  지역 맵(city_r1 …)은 따로 적지 않으면 기본맵 표를 쓴다. indoor: 천장이 있는 맵 — 무너뜨리는 구조물 없이 좁게 놓는다
const DEV3 = ["turret", "emp", "wall"];
export const GIM_MAPS = {
  city: {
    fall: ["crane", "tower"], haz: ["fuel", "hv"], dev: DEV3, skin: { rock: 0x8a8f99, vent: "steam" },
    zones: { "방송탑 광장": { haz: ["hv", "fuel"] }, "천변": { fall: ["tower", "crane"] }, "북쪽 돔": { haz: ["hv", "fuel"] } },
  },
  city_r2: { indoor: true, fall: [], haz: ["hv", "vent"], dev: DEV3, skin: { rock: 0x6c7480, vent: "steam" } },
  canyon: {
    fall: ["pillar", "tower"], haz: ["vent", "fuel"], dev: DEV3, skin: { rock: 0xb8683c, vent: "steam" },
    zones: { "후두 바위 정원": { fall: ["pillar", "pillar"] }, "폭포 골짜기": { haz: ["vent", "vent"] } },
  },
  factory: {
    fall: ["chimney", "crane"], haz: ["fuel", "hv", "vent"], dev: DEV3, skin: { rock: 0x8a8f99, vent: "steam" },
    zones: { "저장 탱크·파이프 랙": { haz: ["fuel", "fuel"] }, "컨테이너 야적장": { fall: ["crane", "crane"] }, "수로·사장교": { haz: ["hv", "fuel"] } },
  },
  island: {
    fall: ["pillar", "tower"], haz: ["vent", "fuel"], dev: DEV3, skin: { rock: 0x3a3436, vent: "lava" },
    zones: { "분화구": { haz: ["vent", "vent"] }, "용암 강": { haz: ["vent", "vent"] }, "용암 동굴": { haz: ["vent", "vent"] } },
  },
};
export const gimTable = (id) => GIM_MAPS[id] || GIM_MAPS[String(id).replace(/_r\d+$/, "")] || null;
// 스테이지 종류별 꾸러미: [갈래, 수] — 보스전(교전·최종전·공성)에 가장 많이
const KITS = {
  fight: [["fall", 2], ["haz", 2], ["dev", 2], ["repair", 1], ["smoke", 1], ["cover", 1]],
  final: [["fall", 2], ["haz", 2], ["dev", 3], ["repair", 1], ["smoke", 1], ["cover", 1]],
  siege: [["fall", 1], ["haz", 2], ["dev", 2], ["repair", 1], ["smoke", 1]],
  seize: [["fall", 1], ["haz", 1], ["dev", 2], ["repair", 1], ["cover", 1]],
  hold: [["fall", 1], ["haz", 1], ["dev", 2], ["repair", 1], ["cover", 1]],
  destroy: [["haz", 1], ["dev", 1], ["repair", 1], ["cover", 1]],
  chain: [["haz", 1], ["dev", 1], ["repair", 1]],
  infil: [["smoke", 1], ["cover", 1]],
  breach: [["repair", 1]], collapse: [["repair", 1]], train: [["repair", 1]],
};

// ── 모델 짓기: 조각을 색칠해 한 덩어리(빛 받는 것 · 빛나는 것)로 합친다 → 기믹 하나에 그리기 1~2회 ──
const MAT = {};
const mats = () => {
  if (!MAT.lit) {
    MAT.lit = new THREE.MeshLambertMaterial({ vertexColors: true });
    MAT.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  }
  return MAT;
};
class Kit {
  constructor() { this.b = { lit: [], glow: [] }; }
  add(geo, color, x, y, z, rx = 0, ry = 0, rz = 0, glow = false) {
    const g = geo.index ? geo.toNonIndexed() : geo, m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new V3(1, 1, 1));
    g.applyMatrix4(m);
    const c = new THREE.Color(color); if (glow) c.multiplyScalar(1.5);
    this.b[glow ? "glow" : "lit"].push({ p: g.attributes.position.array, n: g.attributes.normal.array, c });
    if (g !== geo) geo.dispose();
    return this;
  }
  box(sx, sy, sz, color, x, y, z, rx, ry, rz, glow) { return this.add(new THREE.BoxGeometry(sx, sy, sz), color, x, y, z, rx, ry, rz, glow); }
  cyl(rt, rb, h, color, x, y, z, rx, ry, rz, glow, seg = 10) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, rx, ry, rz, glow); }
  mesh(parent) {
    const M = mats(), out = [];
    for (const k of ["lit", "glow"]) {
      const L = this.b[k]; if (!L.length) continue;
      let n = 0; for (const e of L) n += e.p.length;
      const P = new Float32Array(n), N = new Float32Array(n), C = new Float32Array(n); let o = 0;
      for (const e of L) { P.set(e.p, o); N.set(e.n, o); for (let i = 0; i < e.p.length; i += 3) { C[o + i] = e.c.r; C[o + i + 1] = e.c.g; C[o + i + 2] = e.c.b; } o += e.p.length; }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("color", new THREE.BufferAttribute(C, 3));
      const m = new THREE.Mesh(g, M[k]); m.castShadow = k === "lit"; m.userData.keep = true; parent.add(m); out.push(m);
    }
    return out;
  }
}
// 제어반 기둥 (가동 장치·연막 공통): 기둥 + 빛나는 판
const post = (K, col) => { K.cyl(0.28, 0.4, 3, 0x3a424f, 0, 1.5, 0).box(1.9, 1.3, 0.5, 0x232a34, 0, 3.4, 0).box(1.5, 0.9, 0.56, col, 0, 3.4, 0, 0, 0, 0, true); };

const MODELS = {
  crane(K, d) {
    const H = d.H, Y = 0xe0a020;
    K.box(4.4, 1.2, 4.4, 0x6a6f78, 0, 0.6, 0);
    for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) K.box(0.32, H, 0.32, Y, x, H / 2, z);
    for (let y = 3; y < H - 1; y += 4) { K.box(2.1, 0.2, 0.2, Y, 0, y, -0.9).box(2.1, 0.2, 0.2, Y, 0, y, 0.9).box(0.2, 0.2, 2.1, Y, -0.9, y, 0).box(0.2, 0.2, 2.1, Y, 0.9, y, 0); K.box(0.18, 4.4, 0.18, 0xb88418, 0, y, -0.9, 0, 0, 0.46).box(0.18, 4.4, 0.18, 0xb88418, 0, y, 0.9, 0, 0, -0.46); }
    K.box(2.6, 2.2, 2.6, 0x2c3440, 0, H - 2.4, 0).box(1.2, 1.0, 2.7, 0x9fd8ff, 0.5, H - 2.2, 0, 0, 0, 0, true);
    K.box(24, 0.9, 1.3, Y, 9, H - 0.4, 0).box(8, 0.9, 1.3, Y, -6.5, H - 0.4, 0).box(3, 2, 2.2, 0x555b66, -9, H - 1.6, 0);
    K.box(0.2, 5, 0.2, 0x30343c, 0, H + 2.4, 0).box(0.14, 12.6, 0.14, 0x30343c, 6, H + 2.3, 0, 0, 0, 1.24).box(0.14, 7, 0.14, 0x30343c, -3.3, H + 2.3, 0, 0, 0, -1.0);
    K.box(4.6, 0.3, 4.6, 0xff3a2a, 0, 1.35, 0, 0, 0, 0, true);
  },
  tower(K, d) {
    const H = d.H, R = 4.2, y0 = H - 7;
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.785, x = Math.cos(a) * 3, z = Math.sin(a) * 3; K.box(0.4, y0 + 0.6, 0.4, 0x7a828f, x, y0 / 2, z); }
    for (const y of [y0 * 0.33, y0 * 0.66]) for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283; K.box(4.3, 0.22, 0.22, 0x666e7a, Math.cos(a) * 2.12, y, Math.sin(a) * 2.12, 0, -a + 1.5708, 0); }
    K.cyl(R, R * 0.9, 5.6, 0xa7b3c2, 0, y0 + 2.8, 0, 0, 0, 0, false, 12).cyl(0.3, R, 1.6, 0x7d8896, 0, y0 + 6.4, 0, 0, 0, 0, false, 12).cyl(R + 0.06, R + 0.06, 0.5, 0xff3a2a, 0, y0 + 1.2, 0, 0, 0, 0, true, 12);
    K.cyl(0.35, 0.35, y0, 0x59616d, 0, y0 / 2, 0);
  },
  chimney(K, d) {
    const H = d.H, n = 6, h = H / n;
    K.cyl(3.2, 3.4, 2, 0x6a6f78, 0, 1, 0, 0, 0, 0, false, 12);
    for (let i = 0; i < n; i++) { const r0 = 2.6 - (i / n) * 0.9, r1 = 2.6 - ((i + 1) / n) * 0.9; K.cyl(r1, r0, h, i % 2 ? 0xd8d2c8 : 0xb4402e, 0, h * (i + 0.5), 0, 0, 0, 0, false, 12); }
    K.cyl(1.9, 1.9, 0.5, 0x30343c, 0, H + 0.2, 0, 0, 0, 0, false, 12).cyl(2.7, 2.7, 0.4, 0xff3a2a, 0, 2.3, 0, 0, 0, 0, true, 12);
  },
  pillar(K, d, skin, R) {
    const H = d.H, c0 = new THREE.Color(skin.rock), n = 5; let y = 0;
    for (let i = 0; i < n; i++) { const h = (H * 0.84) / n, r0 = 2.9 - i * 0.28 + R() * 0.3, r1 = 2.7 - i * 0.28 + R() * 0.3, c = c0.clone().multiplyScalar(0.82 + R() * 0.3); K.cyl(r1, r0, h, c, (R() - 0.5) * 0.5, y + h / 2, (R() - 0.5) * 0.5, 0, R() * 3, 0, false, 7); y += h; }
    K.cyl(3.3, 3.9, H - y, c0.clone().multiplyScalar(1.12), 0, y + (H - y) / 2, 0, 0, R() * 3, 0, false, 7);
    K.cyl(3.5, 3.5, 0.35, 0xff3a2a, 0, 0.6, 0, 0, 0, 0, true, 7);   // 밑동의 금 (쏠 자리)
  },
  turret(K) { K.cyl(3.4, 3.8, 0.5, 0x2c3440, 0, 0.25, 0, 0, 0, 0, false, 12).cyl(3.5, 3.5, 0.16, 0x35d8ff, 0, 0.55, 0, 0, 0, 0, true, 12); },
  emp(K) {
    K.cyl(1.6, 2.2, 1.4, 0x2c3440, 0, 0.7, 0, 0, 0, 0, false, 8).cyl(0.5, 0.7, 6, 0x4a5362, 0, 4.4, 0, 0, 0, 0, false, 8);
    for (let i = 0; i < 3; i++) K.add(new THREE.TorusGeometry(1.5 - i * 0.25, 0.16, 6, 16), 0x35d8ff, 0, 3.2 + i * 1.5, 0, Math.PI / 2, 0, 0, true);
    K.add(new THREE.IcosahedronGeometry(0.9, 0), 0x9ff0ff, 0, 8.2, 0, 0, 0, 0, true);
  },
  wall(K, d) { for (const x of [-d.W / 2, d.W / 2]) K.cyl(0.6, 0.9, 2.2, 0x2c3440, x, 1.1, 0, 0, 0, 0, false, 8).cyl(0.3, 0.3, d.H - 2, 0x4a5362, x, d.H / 2 + 1, 0, 0, 0, 0, false, 6).box(0.5, d.H - 2.6, 0.5, 0x35d8ff, x, d.H / 2 + 1, 0, 0, 0.785, 0, true); },
  fuel(K) {
    K.box(6.6, 0.5, 5.4, 0x4a5362, 0, 0.25, 0);
    for (const z of [-1.5, 1.5]) { K.cyl(1.35, 1.35, 5.6, 0xc8342a, 0, 1.95, z, 0, 0, Math.PI / 2, false, 12).cyl(1.39, 1.39, 0.7, 0xffc21a, 0, 1.95, z, 0, 0, Math.PI / 2, true, 12); for (const x of [-2, 2]) K.box(0.4, 1.4, 2.4, 0x3a424f, x, 0.9, z); }
    K.cyl(0.14, 0.14, 3.2, 0x8a93a6, 2.2, 3.4, 0, 0, 0, Math.PI / 2).cyl(0.14, 0.14, 1.4, 0x8a93a6, 0.6, 3.9, 0);
  },
  vent(K, d, skin) {
    if (skin.vent === "lava") { K.add(new THREE.TorusGeometry(3.4, 1.1, 6, 12), 0x2a2224, 0, 0.3, 0, Math.PI / 2).cyl(2.9, 2.9, 0.3, 0xff6a1a, 0, 0.5, 0, 0, 0, 0, true, 12); }
    else { K.cyl(3.2, 3.6, 0.7, 0x4a5362, 0, 0.35, 0, 0, 0, 0, false, 12).cyl(2.6, 2.6, 0.2, 0x15181d, 0, 0.72, 0, 0, 0, 0, false, 12); for (let i = -2; i <= 2; i++) K.box(5, 0.16, 0.22, 0x8a93a6, 0, 0.86, i * 0.95); K.add(new THREE.TorusGeometry(3.4, 0.14, 5, 20), 0xffc21a, 0, 0.74, 0, Math.PI / 2, 0, 0, true); }
  },
  hv(K, d) {
    const L = d.L, H = 14;
    for (const x of [-L / 2, L / 2]) { K.box(0.5, H, 0.5, 0x7a828f, x, H / 2, 0).box(0.36, 0.36, 7, 0x7a828f, x, H - 0.8, 0).box(0.3, 0.3, 5, 0x7a828f, x, H - 3.4, 0).box(1.6, 0.6, 1.6, 0x555b66, x, 0.3, 0); for (const z of [-3, 0, 3]) K.cyl(0.26, 0.26, 0.9, 0x9ff0ff, x, H - 1.4, z, 0, 0, 0, true, 6); }
    K.box(1.3, 1.3, 1.3, 0x35d8ff, -L / 2, H + 0.4, 0, 0, 0.785, 0, true);   // 애자함 (쏠 자리)
  },
  repair(K, d) {
    K.cyl(d.R * 0.62, d.R * 0.7, 0.4, 0x2c3440, 0, 0.2, 0, 0, 0, 0, false, 6).box(3.4, 0.14, 1, 0x4dff8a, 0, 0.47, 0, 0, 0, 0, true).box(1, 0.14, 3.4, 0x4dff8a, 0, 0.47, 0, 0, 0, 0, true);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; K.cyl(0.22, 0.3, 2.4, 0x4a5362, Math.cos(a) * d.R * 0.6, 1.2, Math.sin(a) * d.R * 0.6); }
    K.cyl(0.42, 0.5, 7, 0x1c2129, -d.R * 0.6, 3.5, 0, 0, 0, 0, false, 8);
  },
  cover(K) { for (const [x, z, ry] of [[-5.6, 0.9, 0.3], [0, 0, 0], [5.6, 0.9, -0.3]]) K.box(5.2, 3.4, 1.3, 0x8f959c, x, 1.7, z, 0, ry, 0).box(5.3, 0.5, 1.5, 0x6d737b, x, 0.25, z, 0, ry, 0).box(5.24, 0.3, 1.34, 0x4dff8a, x, 2.9, z, 0, ry, 0, true); },
  smoke(K) { K.box(2.8, 0.4, 2.8, 0x2c3440, 0, 0.2, 0); for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) K.cyl(0.5, 0.5, 2.2, 0x8a93a6, x, 1.5, z, 0, 0, 0, false, 8).cyl(0.52, 0.52, 0.3, 0x4dff8a, x, 2.1, z, 0, 0, 0, true, 8); },
};

// 표식 그림판 (갈래·종류마다 한 칸): 마름모 테 안에 간단한 그림. 흰색으로 그리고 색은 점마다 입힌다
let ATLAS = null;
const atlas = () => {
  if (ATLAS) return ATLAS;
  const S = 64, cv = document.createElement("canvas"); cv.width = S * 4; cv.height = S * 4;
  const g = cv.getContext("2d"); g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineJoin = "round"; g.lineCap = "round";
  const draw = [
    (c) => { c.moveTo(-9, -12); c.lineTo(3, 6); c.moveTo(-12, 9); c.lineTo(12, 9); c.moveTo(3, 6); c.lineTo(8, -4); },              // 0 쓰러지는 기둥
    (c) => { c.rect(-8, -2, 12, 8); c.moveTo(4, 1); c.lineTo(13, -6); c.moveTo(-10, 10); c.lineTo(8, 10); },                       // 1 포탑
    (c) => { c.moveTo(3, -13); c.lineTo(-6, 1); c.lineTo(2, 1); c.lineTo(-3, 13); c.lineTo(8, -3); c.lineTo(0, -3); c.closePath(); }, // 2 번개
    (c) => { c.rect(-11, -10, 22, 20); c.moveTo(-11, 0); c.lineTo(11, 0); },                                                         // 3 방벽
    (c) => { c.moveTo(0, -13); c.quadraticCurveTo(11, 0, 6, 9); c.quadraticCurveTo(0, 14, -6, 9); c.quadraticCurveTo(-11, 0, 0, -13); }, // 4 불꽃
    (c) => { for (const x of [-7, 0, 7]) { c.moveTo(x, 11); c.quadraticCurveTo(x + 5, 4, x, -2); c.quadraticCurveTo(x - 5, -8, x, -12); } }, // 5 분출
    (c) => { c.moveTo(-13, -8); c.lineTo(13, -8); c.moveTo(2, -6); c.lineTo(-4, 3); c.lineTo(2, 3); c.lineTo(-2, 12); },             // 6 고압선
    (c) => { c.rect(-4, -12, 8, 24); c.rect(-12, -4, 24, 8); },                                                                     // 7 수리 (+)
    (c) => { c.moveTo(-12, 10); c.lineTo(-12, -6); c.lineTo(12, -6); c.lineTo(12, 10); },                                            // 8 엄폐
    (c) => { c.arc(-5, 2, 7, 0, 6.283); c.moveTo(13, 0); c.arc(6, 0, 7, 0, 6.283); c.moveTo(7, -7); c.arc(0, -7, 7, 0, 6.283); },    // 9 연막
  ];
  draw.forEach((fn, i) => {
    const cx = (i % 4) * S + S / 2, cy = Math.floor(i / 4) * S + S / 2;
    g.save(); g.translate(cx, cy);
    g.lineWidth = 5; g.beginPath(); g.moveTo(0, -28); g.lineTo(28, 0); g.lineTo(0, 28); g.lineTo(-28, 0); g.closePath(); g.fillStyle = "rgba(8,12,18,0.72)"; g.fill(); g.stroke();
    g.lineWidth = 3.5; g.beginPath(); g.scale(0.8, 0.8); fn(g); g.stroke();
    g.restore();
  });
  ATLAS = new THREE.CanvasTexture(cv); ATLAS.flipY = false;
  return ATLAS;
};
const MARK_MAX = 24;
// 종류별 곁 자리 (로컬 [x, z, 반경, 높이]): 놓을 때 여기도 비어 있어야 한다
const PTS = {
  hv: [[-13, 0, 1.3, 15], [13, 0, 1.3, 15], [-6.5, 0, 1.6, 12], [6.5, 0, 1.6, 12], [-9, -3, 1, 4], [9, 3, 1, 4]],
  wall: [[-8, 0, 1, 8], [8, 0, 1, 8], [-4, 0, 1, 8], [4, 0, 1, 8]],
  cover: [[-5.6, 0.9, 1.6, 4], [5.6, 0.9, 1.6, 4]],
};

export class StrikeGimmicks {
  constructor(m) {
    this.m = m; this.s = m.s; this.w = m.s.world; this.c = m.combat; this.me = m.me;
    this.T = gimTable(this.s.map.id);
    this.L = []; this.ev = []; this.said = {}; this.saidN = saidLoad(); this.smokeOn = false; this.low = this.w.quality === "low";
    this.key = ""; this.ringDirty = false; this.rings = null;
    if (!this.T) return;
    // 기믹 표적: 나만 쏠 수 있다 (적·윙맨은 노리지도 맞히지도 않는다 — 탄은 충돌체에 막힌다). 연막 안의 나는 적에게 보이지 않는다
    const c = this.c, h0 = (this.h0 = c.hostile), self = this;
    this.hWrap = c.hostile = function (a, b) {
      if (a.gim || b.gim) return a === c.player && !!b.gim && a.alive && b.alive;
      if (self.smokeOn && b === c.player && a.team !== b.team) return false;
      return h0.call(c, a, b);
    };
    // 표식: 점 하나에 한 칸 (그리기 1회). 크기는 거리에 따라 줄되 9~34px 사이
    const geo = new THREE.BufferGeometry();
    this.mp = new Float32Array(MARK_MAX * 3); this.mc = new Float32Array(MARK_MAX * 4); this.mk = new Float32Array(MARK_MAX);
    geo.setAttribute("position", new THREE.BufferAttribute(this.mp, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("tint", new THREE.BufferAttribute(this.mc, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("cell", new THREE.BufferAttribute(this.mk, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.markMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas() }, uH: { value: 540 } }, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: "attribute vec4 tint; attribute float cell; varying vec4 vT; varying float vC; uniform float uH; void main(){ vT = tint; vC = cell; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(3.4 * uH / max(1.0, -mv.z), uH * 0.02, uH * 0.062); }",
      fragmentShader: "uniform sampler2D map; varying vec4 vT; varying float vC; void main(){ vec2 c = vec2(mod(vC, 4.0), floor(vC / 4.0)); vec4 t = texture2D(map, (c + gl_PointCoord) / 4.0); if (t.a < 0.04) discard; gl_FragColor = vec4(mix(vec3(0.03, 0.05, 0.07), vT.rgb, t.r), t.a * vT.a); }",
    });
    this.marks = new THREE.Points(geo, this.markMat); this.marks.frustumCulled = false; this.marks.renderOrder = 5; this.marks.userData.keep = true;
    this.w.scene.add(this.marks);
  }
  log(k, what, o = {}) { if ((what === "down" || what === "boom") && o.foes > 0 && this.m && this.m.comms) this.m.comms.ev("gim"); this.ev.push(Object.assign({ k, what, t: +this.s.time.toFixed(2) }, o)); if (this.ev.length > 200) this.ev.shift(); }

  // ── 스테이지: 앞 스테이지 것을 거두고 이번 구역에 놓는다 (같은 구역·종류면 그대로 둔다 — 최종전 2단계 등) ──
  stage() {
    if (!this.T) return;
    const m = this.m, st = m.st, C = m.target;
    if (!st || !C) return this.clear();
    const key = `${st.type}|${Math.round(C.x)}|${Math.round(C.z)}|${st.surf ? 1 : 0}`;
    if (key === this.key) return;
    this.clear(); this.key = key;
    const T = this.T, tight = !!m.tight, R = mul32(hash(`${this.s.map.id}|${Math.round(C.x / 4)}|${Math.round(C.z / 4)}|${st.type}`));
    const Zo = (T.zones && T.zones[st.name]) || {};
    const kit = KITS[st.type] || KITS.fight;
    // 구역 크기: 실내는 방 폭에 맞춘다
    let r0 = 20, r1 = 58;
    if (tight) { const sp = m._space ? m._space(C.x, C.z) : null, wd = sp ? sp.w : 30; r0 = Math.min(9, wd * 0.2); r1 = clamp(wd * 0.45, 12, 34); }
    this.r0 = r0; this.r1 = r1; this.C = C.clone(); this.tightNow = tight;
    const pickN = { fall: 0, haz: 0, dev: 0 };
    for (const [cat, n] of kit) for (let i = 0; i < n; i++) {
      let k = cat;
      if (cat === "fall" || cat === "haz" || cat === "dev") {
        const list = Zo[cat] || T[cat] || []; if (!list.length) continue;
        const off = cat === "dev" ? Math.floor(R() * list.length) : 0;   // 장치는 구역마다 다른 것부터
        k = list[(off + pickN[cat]++) % list.length];
      }
      if (tight && GIM_KINDS[k].cat === "fall") continue;
      const g = this._place(k, R, Zo.at && Zo.at[k]);
      if (g) this.L.push(g);
    }
    this.ringDirty = true;
    this.log("stage", st.name, { n: this.L.length });
  }
  clear() {
    const sc = this.w.scene, col = this.w.col;
    for (const g of this.L) {
      if (g.root) { sc.remove(g.root); g.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== MAT.lit && o.material !== MAT.glow) o.material.dispose(); }); }
      for (const x of g.extra || []) { sc.remove(x); if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); }
      for (const c of g.cols) { c.off = true; const i = col.dyn.indexOf(c); if (i >= 0) col.dyn.splice(i, 1); }
      for (const a of g.acts) if (a) this.c.removeActor(a);
      if (g.tur) this.c.removeActor(g.tur);
    }
    this.L = []; this.key = ""; this.smokeOn = false; this.ringDirty = true;
  }
  dispose() {
    if (!this.T) return;
    this.clear(); this._rings();
    if (this.c.hostile === this.hWrap) this.c.hostile = this.h0;
    this.w.scene.remove(this.marks); this.marks.geometry.dispose(); this.markMat.dispose();
  }

  // ── 자리 고르기: 구역 중심 둘레, 평평하고 비어 있고 물이 아닌 곳. 다른 기믹·출발 자리와 떨어뜨린다 ──
  _spot(R, need, high, sep, rA, rB) {
    const w = this.w, col = w.col, C = this.C, lim = w.size - 12, sp = this.m.sp && this.m.sp.pos, wy = w.waterY;
    for (let i = 0; i < 110; i++) {
      const lax = i >= 70;   // 엄격하게 70번 → 그래도 없으면 조금 더 멀리·덜 평평한 곳도 (분화구·골짜기처럼 기운 구역)
      const a = R() * 6.283, r = rA + R() * (rB - rA) * (lax ? 1.8 : 1 + i / 90), x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
      if (Math.abs(x) > lim || Math.abs(z) > lim) continue;
      if (w.def.land && !w.def.land(x, z)) continue;
      const y = w.h(x, z);
      if (wy !== undefined && y < wy + 0.4) continue;
      if (Math.abs(y - C.y) > (this.tightNow ? 3 : lax ? 30 : 14)) continue;
      let flat = true;
      for (let k = 0; k < 6 && flat; k++) if (Math.abs(w.h(x + Math.cos(k * 1.047) * need, z + Math.sin(k * 1.047) * need) - y) > (lax ? 2.6 : 1.6)) flat = false;
      if (!flat) continue;
      let ok = true;
      for (let h = Math.min(2.5, need); h <= high && ok; h += Math.max(2.5, need * 0.9)) if (col.solidAt(_v.set(x, y + h, z), need)) ok = false;
      if (!ok || col.solidAt(_v.set(x, y + 1.2, z), need * 0.8)) continue;
      if (sp && Math.hypot(sp.x - x, sp.z - z) < 14) continue;
      if (this.L.some((g) => Math.hypot(g.pos.x - x, g.pos.z - z) < sep + (g.sep || 8)) || !this._free(x, z, need + 1.5)) continue;
      if (this.tightNow) { const s2 = this.m._space ? this.m._space(x, z) : null; if (s2 && s2.ceil - y < high) continue; }
      return new V3(x, y, z);
    }
    return null;
  }
  _place(k, R, at) {
    const d = GIM_KINDS[k], w = this.w, C = this.C, T = this.T, tight = this.tightNow;
    const need = k === "crane" || k === "chimney" ? 3.2 : k === "tower" || k === "pillar" ? 4.6 : k === "hv" ? 2.2 : k === "cover" ? 3 : k === "repair" ? 5 : 3.4;
    const high = d.cat === "fall" ? d.H + 2 : k === "hv" ? 16 : k === "wall" ? d.H : 7;
    let rA = this.r0, rB = this.r1;
    if (d.cat === "fall") { rA = Math.max(rA, 16); rB = Math.max(rB, 46); }   // 보스가 지나다니는 곳 가까이 (쓰러지면 안쪽에 닿게)
    if (k === "repair" || k === "smoke") { rA = Math.max(rA, tight ? this.r1 * 0.5 : 34); rB = Math.max(rB, tight ? this.r1 : 64); }   // 생존 보조는 바깥쪽
    let p = at ? new V3(at[0], w.h(at[0], at[1]), at[1]) : null, yaw = 0, off = null, toC = 0;
    if (p && w.col.solidAt(_v.set(p.x, p.y + 2, p.z), need * 0.8)) p = null;
    const faces = k === "cover" || k === "wall" || k === "turret", sw = d.cat === "dev" || k === "smoke";
    // 자리 + 방향: 양 끝(고압선 철탑·방벽 기둥·엄폐 블록)과 제어반 자리까지 비어 있고 평평해야 한다. 안 맞으면 방향을 돌려 보고, 그래도 안 되면 다른 자리
    for (let n = 0; n < 7; n++) {
      if (!p) p = this._spot(R, need, high, need + 4, rA, rB);
      if (!p) break;
      toC = Math.atan2(C.x - p.x, C.z - p.z);   // 중심 쪽 (yaw, +z 가 0)
      const y0 = faces ? toC : R() * 6.283; let ok = false;
      for (const dy of faces ? [0, 0.4, -0.4, 0.8, -0.8] : [0, 0.52, 1.05, 1.57, 2.09, 2.62]) {
        yaw = y0 + dy;
        if (!this._fits(k, p, yaw, PTS[k], true)) continue;
        if (!sw) { ok = true; break; }
        off = (k === "wall" ? [[0, -7], [0, -9]] : k === "turret" ? [[0, -6.5], [5.5, -4], [-5.5, -4]] : [[4.2, 0], [-4.2, 0], [0, 4.2], [0, -4.2]]).find((o) => this._fits(k, p, yaw, [[o[0], o[1], 1.4, 6]], true)) || null;
        if (off) { ok = true; break; }
      }
      if (ok) break;
      p = null;
    }
    if (!p) { this.log("skip", k); return null; }
    const g = { k, d, cat: d.cat, pos: p, yaw, cols: [], acts: [], extra: [], st: "ready", t: 0, cd: 0, sep: need, mark: 1 };
    // 차지하는 자리 (원들): 뒤에 놓이는 기믹이 여기에 겹치지 않는다
    { const c = Math.cos(yaw), s = Math.sin(yaw); g.fp = [[p.x, p.z, need]].concat((PTS[k] || []).concat(off ? [[off[0], off[1], 4.6]] : []).map(([lx, lz, r]) => [p.x + lx * c + lz * s, p.z - lx * s + lz * c, Math.max(r, 1.5)])); }
    const root = (g.root = new THREE.Group()); root.position.copy(p); root.rotation.y = g.yaw; root.userData.keep = true;
    const K = new Kit();
    MODELS[k](K, d, T.skin || {}, R);
    if (d.cat === "dev" || k === "smoke") {   // 제어반은 모델 옆(중심 반대쪽)에 — 고리 안에 서도 장치와 겹치지 않게
      const K2 = new Kit(); post(K2, GIM_CAT[d.cat]);
      const pg = new THREE.Group(); pg.position.set(off[0], 0, off[1]); K2.mesh(pg); root.add(pg);
      root.updateMatrixWorld(true);
      g.sw = new V3(off[0], 0, off[1]).applyMatrix4(root.matrixWorld); g.sw.y = w.h(g.sw.x, g.sw.z);
      pg.position.y = g.sw.y - p.y;
      g.panel = pg.children[pg.children.length - 1];
      g.acts.push(this._prop(g, g.sw.x, g.sw.y + 3.4, g.sw.z, 1.7));
      g.hold = 0;
      // 고리 안 채움 (머무는 동안 차오른다)
      const fill = new THREE.Mesh(new THREE.CircleGeometry(4.2, 28), new THREE.MeshBasicMaterial({ color: GIM_CAT[d.cat], transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }));
      fill.rotation.x = -Math.PI / 2; fill.position.set(g.sw.x, g.sw.y + 0.22, g.sw.z); fill.scale.setScalar(0.001); fill.userData.keep = true; this.w.scene.add(fill); g.extra.push(fill); g.fill = fill;
    }
    g.meshes = K.mesh(root);
    this.w.scene.add(root);
    root.updateMatrixWorld(true);
    this["_mk_" + d.cat](g, R);
    return g;
  }
  // 모델의 곁 자리들(로컬 [x, z, 반경, 높이])이 비어 있고 중심과 같은 높이인가
  // 이미 놓인 기믹이 차지한 자리와 겹치지 않는가
  _free(x, z, r) { for (const g of this.L) for (const f of g.fp || []) if (Math.hypot(f[0] - x, f[1] - z) < f[2] + r + 1) return false; return true; }
  _fits(k, p, yaw, pts, free) {
    if (!pts) return true;
    const w = this.w, col = w.col, c = Math.cos(yaw), s = Math.sin(yaw), wy = w.waterY;
    for (const [lx, lz, r, h] of pts) {
      const x = p.x + lx * c + lz * s, z = p.z - lx * s + lz * c, y = w.h(x, z);
      if (free && !this._free(x, z, r)) return false;
      if (Math.abs(y - p.y) > 1.5 || (wy !== undefined && y < wy + 0.4) || (w.def.land && !w.def.land(x, z))) return false;
      for (let hh = 1.4; hh <= h; hh += 2.4) if (col.solidAt(_v.set(x, p.y + hh, z), r)) return false;
    }
    return true;
  }
  _prop(g, x, y, z, r) {
    const a = this.c.addProp(new THREE.Object3D(), { name: "", team: 1, radius: r, hp: HP1, maxHp: HP1, static: true, gim: g, noTarget: true, radarHide: true });
    a.pos.set(x, y, z);
    return a;
  }
  _box(g, cx, cy, cz, hx, hy, hz, q, owner) {
    const c = this.w.col.addDynamic(new V3(hx, hy, hz), "gimmick");
    c.c.set(cx, cy, cz); if (q) { c.q.copy(q); c.qi.copy(q).invert(); }
    if (owner) c.owner = owner;
    g.cols.push(c);
    return c;
  }
  _mk_fall(g) {
    const d = g.d, p = g.pos;
    g.hp = g.max = d.hp * (this.m.lvl || 1); g.th = 0; g.om = 0; g.lean = 0; g.dir = new V3(0, 0, 1); g.stage = 0;
    const a = this._prop(g, p.x, p.y + 3, p.z, d.W * 0.5 + 0.8); g.acts.push(a);
    g.stand = this._box(g, p.x, p.y + d.H / 2, p.z, d.W / 2, d.H / 2, d.W / 2, null, a);
    g.markY = Math.min(d.H * 0.5, 14);
  }
  _mk_dev(g) {
    const d = g.d, p = g.pos, k = g.k;
    g.markY = k === "emp" ? 11 : 7;
    if (k === "turret") {
      const t = this.c.spawnTurret(p.x, p.z, 0, { name: "아군 포탑", hp: HP1, range: d.range, free: false });
      t.targetable = false; t.invulnerable = true; t.gimTur = true; g.tur = t;
    } else if (k === "wall") {
      const q = new THREE.Quaternion().setFromAxisAngle(UP, g.yaw);
      g.wallC = this._box(g, p.x, p.y + d.H / 2, p.z, d.W / 2, d.H / 2, 0.5, q); g.wallC.off = true;
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(d.W, d.H), new THREE.MeshBasicMaterial({ color: 0x35d8ff, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      wm.position.set(0, d.H / 2, 0); wm.visible = false; wm.userData.keep = true; g.root.add(wm); g.wallM = wm;
    } else if (k === "emp") {
      const wv = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 64), new THREE.MeshBasicMaterial({ color: 0x9ff0ff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      wv.rotation.x = Math.PI / 2; wv.position.set(p.x, p.y + 2.5, p.z); wv.visible = false; wv.userData.keep = true; this.w.scene.add(wv); g.extra.push(wv); g.wave = wv;
    }
  }
  _mk_haz(g, R) {
    const d = g.d, p = g.pos, k = g.k;
    g.markY = k === "hv" ? 17 : k === "vent" ? 6 : 6.5;
    if (k === "fuel") {
      g.hp = g.max = d.hp;
      const a = this._prop(g, p.x, p.y + 2, p.z, 3.3); g.acts.push(a);
      this._box(g, p.x, p.y + 1.7, p.z, 3.3, 1.7, 2.9, new THREE.Quaternion().setFromAxisAngle(UP, g.yaw), a);
    } else if (k === "vent") {
      g.t = R() * d.idle; g.ph = "idle"; g.lava = (this.T.skin || {}).vent === "lava";
      const col = g.lava ? 0xff7a2a : 0xe8f2ff;
      const tel = new THREE.Mesh(new THREE.CircleGeometry(d.R, 28), new THREE.MeshBasicMaterial({ color: g.lava ? 0xff5a1a : 0xffc21a, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false }));
      tel.rotation.x = -Math.PI / 2; tel.position.set(p.x, p.y + 0.3, p.z); tel.scale.setScalar(0.001); tel.userData.keep = true; this.w.scene.add(tel); g.extra.push(tel); g.tel = tel;
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(d.R * 0.5, d.R * 0.8, d.H, 14, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      jet.position.set(p.x, p.y + d.H / 2, p.z); jet.visible = false; jet.userData.keep = true; this.w.scene.add(jet); g.extra.push(jet); g.jet = jet;
    } else if (k === "hv") {
      g.hp = g.max = d.hp; g.ph = "up"; g.sep = d.L / 2 + 2;
      const cy = Math.cos(g.yaw), sy = Math.sin(g.yaw), ax = cy * d.L / 2, az = -sy * d.L / 2;   // 로컬 +x 방향
      g.A = new V3(p.x - ax, p.y, p.z - az); g.B = new V3(p.x + ax, p.y, p.z + az);
      const a = this._prop(g, g.A.x, p.y + 14.4, g.A.z, 1.8); g.acts.push(a);
      for (const e of [g.A, g.B]) this._box(g, e.x, p.y + 7, e.z, 0.6, 7, 0.6, null, a);
      // 전선 3가닥 (늘어진 꺾은선) — 끊어지면 땅으로 내려앉는다
      const KW = new Kit(), N = 8;
      for (const z of [-3, 0, 3]) for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N, x0 = (t0 - 0.5) * d.L, x1 = (t1 - 0.5) * d.L, s0 = 12.6 - 3.4 * (1 - (2 * t0 - 1) ** 2), s1 = 12.6 - 3.4 * (1 - (2 * t1 - 1) ** 2), L = Math.hypot(x1 - x0, s1 - s0);
        KW.box(L, 0.12, 0.12, 0x1a1d22, (x0 + x1) / 2, (s0 + s1) / 2, z, 0, 0, Math.atan2(s1 - s0, x1 - x0));
      }
      const wg = new THREE.Group(); KW.mesh(wg); g.root.add(wg); g.wires = wg;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(d.L, d.R * 2), new THREE.MeshBasicMaterial({ color: 0x6fe8ff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      strip.rotation.x = -Math.PI / 2; strip.position.set(0, 0.3, 0); strip.visible = false; strip.userData.keep = true; g.root.add(strip); g.strip = strip;
    }
  }
  _mk_aid(g) {
    const d = g.d, p = g.pos, k = g.k;
    g.markY = k === "repair" ? 9 : 6;
    if (k === "repair") {
      g.charge = d.charge;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 6, 10), new THREE.MeshBasicMaterial({ color: 0x4dff8a, toneMapped: false }));
      bar.userData.keep = true; g.root.add(bar); g.bar = bar; bar.position.set(-d.R * 0.6, 3.6, 0);
    } else if (k === "cover") {
      const q = new THREE.Quaternion();
      for (const [x, z, ry] of [[-5.6, 0.9, 0.3], [0, 0, 0], [5.6, 0.9, -0.3]]) { _v.set(x, 1.7, z).applyMatrix4(g.root.matrixWorld); q.setFromAxisAngle(UP, g.yaw + ry); this._box(g, _v.x, _v.y, _v.z, 2.6, 1.7, 0.65, q); }
      g.sep = 9;
    }
  }

  // ── 매 프레임 ──
  update(dt) {
    if (!this.T || !this.L.length) { this.smokeOn = false; if (this.ringDirty && this.T) this._rings(); return; }
    const me = this.me, c = this.c;
    this.smokeOn = false;
    for (const g of this.L) {
      // 맞은 만큼 (제 체력을 따로 센다)
      let hit = 0;
      for (const a of g.acts) if (a && a.hp < HP1) { hit += HP1 - a.hp; a.hp = HP1; }
      this["_up_" + g.cat](g, dt, hit);
      // 처음 가까이 갔을 때 한 줄
      const sk = SAY[g.cat] ? g.cat : g.k;
      if (SAY[sk] && !this.said[sk] && g.mark > 0.5 && me.alive && Math.hypot(me.pos.x - g.pos.x, me.pos.z - g.pos.z) < 42) {
        this.said[sk] = 1;
        if ((this.saidN[sk] | 0) < SAY_MAX) { this.saidN[sk] = (this.saidN[sk] | 0) + 1; saidSave(this.saidN); this.s.hud.say(SAY[sk], "#" + GIM_CAT[g.cat].toString(16).padStart(6, "0")); }
      }
    }
    this._marks();
    if (this.ringDirty) this._rings();
    if ((this.nearT = (this.nearT || 0) - dt) <= 0) { this.nearT = 0.5; this._bossNear(); }
  }
  // 보스가 쓸 수 있는 기믹(무너뜨리는 구조물·연료 탱크) 곁에 서 있으면 한 줄 (기기에 3번까지)
  _bossNear() {
    if (this.said.near) return;
    for (const g of this.L) {
      if (!(g.cat === "fall" || g.k === "fuel") || g.st !== "ready") continue;
      const R = g.cat === "fall" ? g.d.H * 0.8 : g.d.R * 0.8;
      for (const o of this._foes()) if (this._isBoss(o) && Math.hypot(o.pos.x - g.pos.x, o.pos.z - g.pos.z) < R) {
        this.said.near = 1;
        if ((this.saidN.near | 0) < SAY_MAX) { this.saidN.near = (this.saidN.near | 0) + 1; saidSave(this.saidN); this.s.hud.say("◆ 보스가 곁에 있다 — 쏴라!", "#ffb02e"); }
        return;
      }
    }
  }
  _isBoss(o) { return !!(o.isStageBoss || o.isMidBoss || o.stBoss || o.bossBar); }
  _brain(o) { return this.m.brains.find((b) => b.a === o) || null; }
  // 맞을 수 있는 적 (부위·약점·기믹은 빼고 몸통만)
  //  교전 전 미리 놓인 적(calm)은 건드리지 않는다 — 분출구가 혼자 터져 교전이 저절로 시작되지 않게
  *_foes() { const calm = this.m.calmOn; for (const o of this.c.actors) if (o.alive && o.team === 1 && !o.gim && !o.part && !o.weakOf && !o.bossPart && !o.remoteKill && !(calm && o.calm)) yield o; }
  _bodyR(o) { const b = this._brain(o); return Math.max(o.radius || 1, o.bodyR || 0, b && b.T && b.T.M ? b.T.M.R * 0.7 : 0); }
  // 한 번에 주는 피해 (보스는 최대 체력 비율). 돌려주는 값: 실제로 깎인 양
  _hurt(o, D, k = 1, why = "") {
    const boss = this._isBoss(o), br = boss ? this._brain(o) : null, air = !!br && br.type !== "ground", amt = (boss ? Math.max(D.bossMin || 0, o.maxHp * D.boss * (air ? 1.7 : 1)) : D.foe) * k, hp0 = o.hp;   // 공중 보스는 솟는 불길에 곧게 맞는다(쓸 기믹이 적어 더 크게)
    const gk = o.guardK;
    if (br) o.guardK = 1;   // 환경 피해는 보스 장치의 방어를 뚫는다 (bossparts.js BossRig)
    this.c.damage(o, amt, this.me.alive ? this.me : null, o.pos);
    if (br) o.guardK = gk;
    const got = hp0 - Math.max(0, o.hp);
    if (br && br.rig) { br.rig.envHit(got); br.rig.envBlast(o.pos, this._bodyR(o) + 12, 0.7); }   // 곁의 장치는 크게 상한다
    if (boss && why) { const b = this._brain(o); if (b && D.stag) b.gimStagger(D.stag); this.log(why, "boss", { name: o.name, dmg: Math.round(got), of: Math.round(o.maxHp), stag: b ? D.stag : 0, shielded: !!o.invulnerable }); }
    return got;
  }

  // ── 무너뜨리는 구조물 ──
  _up_fall(g, dt, hit) {
    const d = g.d, c = this.c, me = this.me, p = g.pos;
    if (g.st === "ready") {
      if (hit > 0) {
        g.hp -= hit;
        // 쏜 쪽 반대로 기운다 · 그쪽 가까이 보스가 있으면 보스 쪽으로
        _v.set(p.x - me.pos.x, 0, p.z - me.pos.z); if (_v.lengthSq() < 1) _v.set(0, 0, 1); _v.normalize();
        let best = null, bd = d.H + 8;
        for (const o of this._foes()) if (this._isBoss(o)) { const dd = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (dd < bd) { _w.set(o.pos.x - p.x, 0, o.pos.z - p.z).normalize(); if (_w.dot(_v) > 0.25) { bd = dd; best = _w.clone(); } } }
        g.dir.copy(best || _v);
        const stg = g.hp <= 0 ? 3 : g.hp < g.max * 0.33 ? 2 : g.hp < g.max * 0.66 ? 1 : 0;
        if (stg > g.stage) {
          g.stage = stg; g.lean = [0, 0.045, 0.1, 0.12][stg];
          _v.copy(p); _v.y += 1.5; c.fx.dust(_v, 6, 1.4, 3, 0x8a8478, 1.6); c.fx.debrisBurst(_v, 0x8a8478, 5, 7, 0.3);
          if (c.snd.playAt) c.snd.playAt("hitcrash", p, this.s.camera, 0.7);
          this.log("fall", "state", { k: g.k, stage: stg, hp: Math.round(Math.max(0, g.hp)) });
        }
        if (g.hp <= 0) { g.st = "fall"; g.th = Math.max(g.th, 0.02); g.om = 0.22; g.stand.off = true; g.mark = 0; this.ringDirty = true; for (const a of g.acts) a.targetable = false; this._tipMax(g); }
      }
      g.th += (g.lean - g.th) * Math.min(1, dt * 2.2);   // 손상 단계마다 조금씩 기운다 (천천히)
      if (g.stage > 0 && Math.random() < dt * (g.stage * 1.6)) { _v.set(p.x + (Math.random() - 0.5) * d.W, p.y + 1 + Math.random() * 3, p.z + (Math.random() - 0.5) * d.W); c.fx.smoke(_v, 1.2, 2.2, 0.2, 1); }
    } else if (g.st === "fall") {
      // 거꾸로 선 진자: 각가속도 = (3g/2H)·sinθ — 처음엔 느리고 갈수록 빨라진다
      g.om += ((3 * 9.8) / (2 * d.H)) * Math.sin(g.th) * 1.5 * dt; g.th += g.om * dt;
      if (Math.random() < dt * 9) { _v.set(p.x + (Math.random() - 0.5) * d.W * 1.4, p.y + 0.8, p.z + (Math.random() - 0.5) * d.W * 1.4); c.fx.dust(_v, 2, 1.3, 2.5, 0x8a8478, 1.4); }
      if (g.th >= g.thMax) { g.th = g.thMax; this._crash(g); }
    }
    _u.set(g.dir.z, 0, -g.dir.x);   // 쓰러지는 방향에 수직인 눕힘 축
    _q.setFromAxisAngle(_u, g.th); g.root.quaternion.setFromAxisAngle(UP, g.yaw).premultiply(_q);
  }
  // 어디까지 눕나: 기둥 길이를 따라 땅에 먼저 닿는 곳에서 멈춘다 (비탈 아래로는 더 눕고, 둔덕에는 걸친다)
  _tipMax(g) {
    const d = g.d, p = g.pos; let th = Math.PI * 0.75;
    for (let i = 2; i <= 8; i++) { const L = (i / 8) * d.H, dy = this.w.h(p.x + g.dir.x * L, p.z + g.dir.z * L) - p.y; th = Math.min(th, Math.PI / 2 - Math.asin(clamp(dy / L, -0.7, 0.95))); }
    g.thMax = Math.max(th - Math.asin(clamp((d.W * 0.4) / d.H, 0, 0.5)), 0.35);   // 제 굵기만큼 덜 눕는다
  }
  _crash(g) {
    const d = g.d, c = this.c, p = g.pos, me = this.me, D = GIM_DMG.fall, dir = g.dir;
    g.st = "down";
    const ax = _u.set(dir.x * Math.sin(g.th), Math.cos(g.th), dir.z * Math.sin(g.th)).clone();   // 기둥이 가리키는 방향
    // 먼지 · 파편: 기둥 길이를 따라 (화면을 덮는 섬광 없음)
    const steps = Math.ceil(d.H / (this.low ? 7 : 4));
    for (let i = 0; i <= steps; i++) {
      _v.copy(p).addScaledVector(ax, (i / steps) * d.H); _v.y = Math.max(_v.y - d.W * 0.3, this.w.h(_v.x, _v.z) + 0.6);
      c.fx.dust(_v, 5, 2.2, 5.5, 0x9a9284, 2.6); c.fx.smoke(_v, 2.2, 3, 0.34, 2.4);
      if (i % 2 === 0) c.fx.debrisBurst(_v, 0x8a8478, this.low ? 3 : 6, 9, 0.4);
    }
    if (c.snd.playAt) { c.snd.playAt("hitcrash", p, this.s.camera, 1); c.snd.playAt("farboom", p, this.s.camera, 0.9); }
    _v.copy(p).addScaledVector(ax, d.H * 0.5); c._blast(_v, 2);
    // 깔린 것: 기둥 선분(밑동 → 끝)에서 수평으로 폭 절반 + 4m 안, 높이는 기둥 위 12m 까지
    const A = p, Bx = p.x + ax.x * d.H, Bz = p.z + ax.z * d.H, hit = (o, pad) => {
      const dx = Bx - A.x, dz = Bz - A.z, L2 = dx * dx + dz * dz || 1, t = clamp(((o.pos.x - A.x) * dx + (o.pos.z - A.z) * dz) / L2, 0, 1), px = A.x + dx * t, pz = A.z + dz * t, py = A.y + ax.y * d.H * t;
      return Math.hypot(o.pos.x - px, o.pos.z - pz) < d.W / 2 + pad && o.pos.y - py < 12 + pad && o.pos.y - py > -8 - pad;
    };
    let nFoe = 0, bossDmg = 0;
    for (const o of [...this._foes()]) if (hit(o, 4 + this._bodyR(o))) { const got = this._hurt(o, D, 1, "collapse"); if (this._isBoss(o)) bossDmg += got; nFoe++; }
    if (me.alive && hit(me, 1.5)) { c.damage(me, D.me, null, p); this.log("collapse", "me", { dmg: D.me }); }
    this.log("collapse", "down", { k: g.k, foes: nFoe, bossDmg: Math.round(bossDmg) });
    // 누운 충돌체 (엄폐물): 기둥 방향으로 누운 상자
    const q = new THREE.Quaternion().setFromUnitVectors(_w.set(0, 0, 1), ax);
    g.lie = this._box(g, p.x + ax.x * d.H / 2, p.y + ax.y * d.H / 2 + d.W * 0.2, p.z + ax.z * d.H / 2, d.W / 2, d.W / 2, d.H / 2, q);
  }

  // ── 가동 장치 · 연막 (공통: 고리에 머물기 / 제어반 쏘기) ──
  _switch(g, dt, hit) {
    const me = this.me, d = g.d;
    if (g.st === "ready") {
      const inR = me.alive && Math.hypot(me.pos.x - g.sw.x, me.pos.z - g.sw.z) < 4.5 && me.pos.y - g.sw.y < 9 && me.pos.y - g.sw.y > -2;
      g.hold = clamp(g.hold + (inR ? dt : -dt * 2), 0, 1);
      if (hit > 0 || g.hold >= 1) { g.hold = 0; g.st = "on"; g.t = d.on; this.ringDirty = true; return true; }
    } else if (g.st === "on") { if ((g.t -= dt) <= 0) { g.st = "cd"; g.cd = d.cd; return false; } }
    else if (g.st === "cd") { if ((g.cd -= dt) <= 0) { g.st = "ready"; this.ringDirty = true; if (this.c.snd.playAt) this.c.snd.playAt("beep", g.sw, this.s.camera, 0.5); } }
    g.fill.scale.setScalar(Math.max(0.001, ease(g.hold)));
    // 표식 밝기: 준비 1 · 가동 중 1 · 대기 0.3 → 다 차면 1 (천천히)
    const want = g.st === "cd" ? 0.3 + 0.5 * (1 - g.cd / d.cd) : 1;
    g.mark += (want - g.mark) * Math.min(1, dt * 3);
    return null;
  }
  _up_dev(g, dt, hit) {
    const d = g.d, c = this.c, was = g.st, ev = this._switch(g, dt, hit), p = g.pos;
    if (ev === true) {
      this.s.game.sound.play(g.k === "emp" ? "emp" : "shieldup");
      if (g.k === "turret") { g.tur.targetable = true; this.log("device", "turret on", { sec: d.on }); }
      else if (g.k === "wall") { g.wallC.off = false; g.wallM.visible = true; g.wallM.scale.y = 0.01; this.log("device", "wall on", { sec: d.on }); }
      else if (g.k === "emp") {
        let nb = 0, ns = 0;
        for (const o of this._foes()) {
          if (Math.hypot(o.pos.x - p.x, o.pos.z - p.z) > d.R + this._bodyR(o)) continue;
          if (this._isBoss(o)) { const b = this._brain(o); if (b) { b.gimEmp(d.on); nb++; } }
          else if (o.kind === "bot" || o.kind === "turret") { o.stunT = Math.max(o.stunT || 0, d.stun); ns++; }
        }
        g.wave.visible = true; g.wt = 0;
        this.log("device", "emp", { bosses: nb, stunned: ns, sec: d.on });
      }
    } else if (ev === false || (was === "on" && g.st !== "on")) {
      if (g.k === "turret") { g.tur.targetable = false; g.tur.ai.target = null; }
      else if (g.k === "wall") { g.wallC.off = true; g.wallM.visible = false; }
    }
    if (g.k === "turret" && g.st === "on") g.tur.ai.cool -= dt * 3;   // 가동 중: 연사 4배
    if (g.k === "wall" && g.wallM.visible) g.wallM.scale.y = Math.min(1, g.wallM.scale.y + dt * 2.5), g.wallM.position.y = (d.H / 2) * g.wallM.scale.y, g.wallM.material.opacity = 0.32 * Math.min(1, g.t / 1.2 + 0.25);
    if (g.k === "emp" && g.wave.visible) {   // 퍼져 나가는 고리 하나 (1.1초, 옅어지며 사라진다)
      g.wt += dt; const k = g.wt / 1.1; g.wave.scale.set(1 + (d.R - 1) * ease(k), 1 + (d.R - 1) * ease(k), 30); g.wave.material.opacity = 0.7 * (1 - k) * Math.min(1, k * 6);
      if (k >= 1) g.wave.visible = false;
    }
    void c;
  }

  // ── 위험 지대 ──
  _zoneDps(g, D, dt0, inside, tag) {
    const c = this.c, me = this.me;
    if ((g.acc = (g.acc || 0) + dt0) < 0.25) return 0;   // 0.25초마다 한 번에 (피해 숫자·타격음이 매 프레임 쏟아지지 않게)
    const dt = g.acc; g.acc = 0;
    let n = 0;
    for (const o of [...this._foes()]) if (inside(o, this._bodyR(o))) {
      const boss = this._isBoss(o), br = boss ? this._brain(o) : null, gk = o.guardK;
      if (br) o.guardK = 1;   // 환경 피해는 보스 장치의 방어를 뚫는다
      c.damage(o, (boss ? o.maxHp * D.boss : D.foe) * dt, me.alive ? me : null, o.pos); n++;
      if (br) { o.guardK = gk; if (br.rig) br.rig.envHit(o.maxHp * D.boss * dt); }
      if (boss && !g.stagged) { g.stagged = true; const b = this._brain(o); if (b) b.gimStagger(D.stag); this.log(tag, "boss in", { name: o.name, stag: b ? D.stag : 0, dps: Math.round(o.maxHp * D.boss) }); }
    }
    if (me.alive && inside(me, 0.8)) { c.damage(me, D.me * dt, null, g.pos); g.meIn = (g.meIn || 0) + D.me * dt; }
    return n;
  }
  _up_haz(g, dt, hit) {
    const d = g.d, c = this.c, p = g.pos, me = this.me;
    if (g.k === "fuel") {
      if (g.st === "ready" && hit > 0) { g.hp -= hit; if (g.hp <= 0) { g.st = "fuse"; g.t = d.fuse; for (const a of g.acts) a.targetable = false; this.log("fuel", "fuse", { sec: d.fuse }); } }
      else if (g.st === "fuse") {
        _v.set(p.x + (Math.random() - 0.5) * 3, p.y + 2.6, p.z + (Math.random() - 0.5) * 3); c.fx.flame(_v, 1.3, 0.7, 0.8); if (Math.random() < 0.4) c.fx.smoke(_v, 1.2, 1.6, 0.1, 1);
        if ((g.t -= dt) <= 0) this._boom(g);
      }
    } else if (g.k === "vent") {
      g.t += dt;
      if (g.ph === "idle" && g.t >= d.idle) { g.ph = "warn"; g.t = 0; }
      else if (g.ph === "warn") {
        g.tel.scale.setScalar(Math.max(0.001, ease(g.t / d.warn)));   // 예고: 바닥 원이 2초 동안 차오른다
        if (Math.random() < dt * 6) { _v.set(p.x + (Math.random() - 0.5) * 3, p.y + 1, p.z + (Math.random() - 0.5) * 3); g.lava ? c.fx.flame(_v, 0.7, 0.8, 0.5) : c.fx.smoke(_v, 0.9, 1.4, 0.7, 0.8); }
        if (g.t >= d.warn) { g.ph = "on"; g.t = 0; g.stagged = false; g.jet.visible = true; if (c.snd.playAt) c.snd.playAt("whoosh", p, this.s.camera, 0.9); }
      } else if (g.ph === "on") {
        g.jet.material.opacity = (g.lava ? 0.34 : 0.22) * Math.min(1, g.t / 0.35, (d.on - g.t) / 0.5);
        const rate = this.low ? 10 : 22;
        if (Math.random() < dt * rate) { _v.set(p.x + (Math.random() - 0.5) * d.R, p.y + 1 + Math.random() * d.H * 0.6, p.z + (Math.random() - 0.5) * d.R); if (g.lava) { c.fx.flame(_v, 1.8, 1.0, 1.4); if (Math.random() < 0.3) c.fx.burst(_v, 0xff8a2a, 4, 9, 0.9, 0.3, 14); } else c.fx.smoke(_v, 2.2, 1.8, 0.78, 2); }
        this._zoneDps(g, GIM_DMG.vent, dt, (o, r) => Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < d.R + r && o.pos.y - p.y < d.H + r && o.pos.y - p.y > -3 - r, "vent");
        if (g.t >= d.on) { g.ph = "idle"; g.t = 0; g.jet.visible = false; g.tel.scale.setScalar(0.001); }
      }
    } else if (g.k === "hv") {
      if (g.ph === "up" && hit > 0) { g.hp -= hit; _v.copy(g.acts[0].pos); c.fx.spark(_v, 0x9ff0ff, 10); if (g.hp <= 0) { g.ph = "drop"; g.t = 0; for (const a of g.acts) a.targetable = false; if (c.snd.playAt) c.snd.playAt("hitglass", _v, this.s.camera, 0.9); this.log("hv", "cut", {}); } }
      else if (g.ph === "drop") {   // 전선이 0.8초 동안 내려앉는다
        g.t += dt; const k = ease(g.t / 0.8); g.wires.scale.y = 1 - 0.955 * k; g.strip.visible = true; g.strip.material.opacity = 0.3 * k;
        if (g.t >= 0.8) { g.ph = "live"; g.t = 0; g.stagged = false; this.ringDirty = true; }
      } else if (g.ph === "live") {
        g.t += dt;
        if (Math.random() < dt * (this.low ? 6 : 14)) { const t = Math.random(); _v.copy(g.A).lerp(g.B, t); _v.x += (Math.random() - 0.5) * 6; _v.z += (Math.random() - 0.5) * 6; _v.y = this.w.h(_v.x, _v.z) + 0.6; c.fx.spark(_v, 0x9ff0ff, 4); }
        const A = g.A, B = g.B, dx = B.x - A.x, dz = B.z - A.z, L2 = dx * dx + dz * dz;
        this._zoneDps(g, GIM_DMG.hv, dt, (o, r) => { const t = clamp(((o.pos.x - A.x) * dx + (o.pos.z - A.z) * dz) / L2, 0, 1); return Math.hypot(o.pos.x - A.x - dx * t, o.pos.z - A.z - dz * t) < d.R + r && o.pos.y - this.w.h(o.pos.x, o.pos.z) < 7 + r; }, "hv");
        g.strip.material.opacity = 0.3 * Math.min(1, (d.on - g.t) / 1.2);
        if (g.t >= d.on) { g.ph = "dead"; g.strip.visible = false; g.mark = 0; this.ringDirty = true; this.log("hv", "end", { me: Math.round(g.meIn || 0) }); }
      }
    }
    void me;
  }
  _boom(g) {
    const d = g.d, c = this.c, p = g.pos, me = this.me, D = GIM_DMG.fuel;
    g.st = "gone"; g.mark = 0; this.ringDirty = true;
    for (const col of g.cols) col.off = true;
    for (const m of g.meshes) m.visible = false;
    _v.set(p.x, p.y + 2, p.z);
    c.fx.explosion(_v, 2.2); for (let i = 0; i < (this.low ? 3 : 7); i++) { _w.set(_v.x + (Math.random() - 0.5) * 7, _v.y + Math.random() * 3, _v.z + (Math.random() - 0.5) * 7); c.fx.flame(_w, 2.2, 1.1, 1.6); }
    c.fx.debrisBurst(_v, 0xc8342a, this.low ? 6 : 14, 14, 0.45); for (let i = 0; i < 4; i++) c.fx.smoke(_v, 3, 3.4, 0.12, 4);
    if (c.fx.scorch) c.fx.scorch(p, 2.4);
    if (c.snd.playAt) c.snd.playAt("explode", p, this.s.camera, 1);
    c._blast(_v, 3);
    let n = 0, bossDmg = 0;
    for (const o of [...this._foes()]) { const dd = (this._isBoss(o) ? Math.hypot(o.pos.x - _v.x, o.pos.z - _v.z) : o.pos.distanceTo(_v)) - this._bodyR(o); if (dd < d.R) { const got = this._hurt(o, D, 1 - 0.6 * Math.max(0, dd) / d.R, "fuel"); if (this._isBoss(o)) bossDmg += got; n++; } }   // 보스는 폭발 기둥(위로 솟는 불길)이라 공중 보스도 위에 있으면 맞는다
    let meD = 0;
    if (me.alive) { const dd = me.pos.distanceTo(_v); if (dd < d.R) { meD = D.me * (1 - 0.7 * dd / d.R); c.damage(me, meD, null, _v); } }
    // 곁의 다른 연료 탱크도 불이 붙는다
    for (const o of this.L) if (o !== g && o.k === "fuel" && o.st === "ready" && o.pos.distanceTo(p) < d.R) { o.st = "fuse"; o.t = d.fuse * 0.7; }
    this.log("fuel", "boom", { foes: n, bossDmg: Math.round(bossDmg), me: Math.round(meD) });
  }

  // ── 생존 보조 ──
  _up_aid(g, dt, hit) {
    const d = g.d, me = this.me, c = this.c, p = g.pos;
    if (g.k === "repair") {
      if (g.charge > 0 && me.alive && me.hp < me.maxHp && Math.hypot(me.pos.x - p.x, me.pos.z - p.z) < d.R && me.pos.y - p.y < 10 && me.pos.y - p.y > -2) {
        const h = Math.min(d.rate * dt, g.charge, me.maxHp - me.hp); me.hp += h; g.charge -= h; g.healed = (g.healed || 0) + h;
        if (Math.random() < dt * 5) { _v.set(me.pos.x + (Math.random() - 0.5), me.pos.y - 0.6, me.pos.z + (Math.random() - 0.5)); c.fx.puff(_v, 0x4dff8a, 0.22, 0.6, 0.3); }
        if (g.charge <= 0) { g.mark = 0.25; this.ringDirty = true; this.log("repair", "empty", { healed: Math.round(g.healed) }); }
      }
      const k = Math.max(0.001, g.charge / d.charge); g.bar.scale.y = k; g.bar.position.y = 0.6 + 3 * k;   // 남은 충전량: 기둥의 초록 막대 길이
    } else if (g.k === "smoke") {
      const ev = this._switch(g, dt, hit);
      if (ev === true) { this.s.game.sound.play("whoosh"); this.log("smoke", "on", { sec: d.on }); for (const o of c.actors) if (o.ai && o.ai.target === me && o.team !== me.team) o.ai.target = null; }
      if (g.st === "on") {
        const rate = this.low ? 7 : 16;
        if (Math.random() < dt * rate) { const a = Math.random() * 6.283, r = Math.random() * d.R * 0.8; _v.set(p.x + Math.cos(a) * r, p.y + 1.5 + Math.random() * 7, p.z + Math.sin(a) * r); c.fx.smoke(_v, 4.2, 3.2, 0.62, 3); }
        if (me.alive && me.pos.distanceTo(_v.set(p.x, p.y + 4, p.z)) < d.R) { this.smokeOn = true; g.hid = (g.hid || 0) + dt; }
      }
    }
    void hit;
  }

  // ── 표식 (점) · 바닥 고리 (한 덩어리) ──
  _marks() {
    let n = 0; const col = _col;
    for (const g of this.L) {
      if (g.mark <= 0.02 || n >= MARK_MAX) continue;
      const y = g.cat === "fall" ? g.pos.y + g.markY : (g.sw ? g.sw.y : g.pos.y) + g.markY;
      let x = g.sw && g.k !== "emp" ? (g.pos.x + g.sw.x) / 2 : g.pos.x, z = g.sw && g.k !== "emp" ? (g.pos.z + g.sw.z) / 2 : g.pos.z;
      if (g.cat === "fall") { const cp = this.s.camera.position, dx = cp.x - x, dz = cp.z - z, L = Math.hypot(dx, dz) || 1, o = g.d.W * 0.5 + 1.6; x += (dx / L) * o; z += (dz / L) * o; }   // 기둥 속에 묻히지 않게 보는 쪽으로 내민다
      this.mp[n * 3] = x; this.mp[n * 3 + 1] = y; this.mp[n * 3 + 2] = z;
      col.set(GIM_CAT[g.cat]); this.mc[n * 4] = col.r; this.mc[n * 4 + 1] = col.g; this.mc[n * 4 + 2] = col.b; this.mc[n * 4 + 3] = clamp(g.mark, 0, 1);
      this.mk[n] = g.d.cell; n++;
    }
    const geo = this.marks.geometry; geo.setDrawRange(0, n);
    geo.attributes.position.needsUpdate = true; geo.attributes.tint.needsUpdate = true; geo.attributes.cell.needsUpdate = true;
    this.markMat.uniforms.uH.value = (this.s.hud && this.s.hud.H) || 540;
  }
  _rings() {
    this.ringDirty = false;
    const sc = this.w.scene;
    if (this.rings) { sc.remove(this.rings); this.rings.geometry.dispose(); this.rings.material.dispose(); this.rings = null; }
    const K = new Kit(), ring = (x, y, z, r, col, wd = 0.45) => { const ge = new THREE.RingGeometry(r - wd, r, 40); K.add(ge, col, x, y + 0.26, z, -Math.PI / 2, 0, 0, true); };
    for (const g of this.L) {
      const p = g.pos, col = GIM_CAT[g.cat];
      if (g.sw && g.st === "ready") ring(g.sw.x, g.sw.y, g.sw.z, 4.5, col);
      if (g.k === "fuel" && (g.st === "ready" || g.st === "fuse")) ring(p.x, p.y, p.z, g.d.R, col, 0.5);
      if (g.k === "vent") ring(p.x, p.y, p.z, g.d.R, col, 0.4);
      if (g.k === "repair" && g.charge > 0) ring(p.x, p.y, p.z, g.d.R, col, 0.5);
      if (g.k === "hv" && g.ph !== "dead") {   // 감전 지대 테두리 (긴 네모)
        const L = g.d.L, R = g.d.R, q = g.yaw;
        for (const s of [-1, 1]) { const ge = new THREE.PlaneGeometry(L, 0.4); K.add(ge, col, p.x + Math.sin(q) * s * R, p.y + 0.26, p.z + Math.cos(q) * s * R, -Math.PI / 2, q, 0, true); }
      }
    }
    if (!K.b.glow.length) return;
    const holder = new THREE.Group(), m = K.mesh(holder)[0];
    m.material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
    m.castShadow = false; m.renderOrder = 2; delete m.userData.keep;
    this.rings = m; sc.add(m);
  }

  // ── 시험·보고용 ──
  // 종류 하나를 더 놓는다 (시험: 꾸러미에 없는 종류도 보려고). 씨앗은 종류 이름에서
  add(k) { if (!this.T || !this.C) return null; const g = this._place(k, mul32(hash(`${this.key}|${k}|x`))); if (g) { this.L.push(g); this.ringDirty = true; } return g; }
  list() { return this.L.map((g) => ({ k: g.k, cat: g.cat, x: +g.pos.x.toFixed(1), y: +g.pos.y.toFixed(1), z: +g.pos.z.toFixed(1), st: g.st, ph: g.ph })); }
  // 자리가 구조물 속인가 (제 충돌체는 빼고 본다)
  inside(g) {
    const col = this.w.col, off = g.cols.map((c) => c.off); g.cols.forEach((c) => (c.off = true));
    const tc = g.tur && g.tur.collider, to = tc ? tc.off : false; if (tc) tc.off = true;
    const r = !!col.solidAt(_v.set(g.pos.x, g.pos.y + 1.5, g.pos.z), 1) || (g.sw ? !!col.solidAt(_v.set(g.sw.x, g.sw.y + 2, g.sw.z), 1) : false) || this.w.h(g.pos.x, g.pos.z) - g.pos.y > 0.5
      || (g.A ? !!col.solidAt(_v.set(g.A.x, g.A.y + 3, g.A.z), 0.8) || !!col.solidAt(_v.set(g.B.x, g.B.y + 3, g.B.z), 0.8) : false);
    g.cols.forEach((c, i) => (c.off = off[i])); if (tc) tc.off = to;
    return r;
  }
  // 맞힌 것으로 친다 (시험)
  shoot(g, dmg) { const a = g.acts[0]; if (a && a.targetable) a.hp -= dmg; }
}

// StrikeMode 에 붙인다: 스테이지를 정한 뒤(_go) 놓고, 매 프레임 돌리고, 끝날 때 거둔다
export function installGimmicks(P) {
  const go = P._go, up = P.update, dis = P.dispose;
  P._go = function (si, stOver) {
    go.call(this, si, stOver);
    if (!this.gim) this.gim = new StrikeGimmicks(this);
    this.gim.stage();
  };
  P.update = function (dt) {
    up.call(this, dt);
    if (this.gim && this.state === "run" && !(this.endT > 0)) this.gim.update(dt);
  };
  P.dispose = function () { if (this.gim) { this.gim.dispose(); this.gim = null; } dis.call(this); };
}
