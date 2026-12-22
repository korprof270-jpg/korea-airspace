// 보스 등장 연출: 카메라 컷(보스 전신이 보이는 구도) + 원형(아키타입)별 고유 등장 동작 + 먼지·파편·그림자 + 등장음
//  · 컷: 조종사 시점 → (부드럽게) 보스 전신이 보이는 자리 → 정지감 있는 구도에서 등장 동작 → 부드럽게 조종사 시점으로 돌아온다
//    보스 약 5.4초 · 중간 보스 약 3초 (combatmode.js bossIntro). 그동안 전투는 멈춘다 (탄·피해 없음). 슬로모션 없음
//  · 구도: 보스 실제 크기(바운딩 박스)와 카메라 화면비로 거리·높이·FOV 를 계산해 전신이 레터박스·이름 카드 위 화면 안에 들어오게 한다.
//    후보 자리를 여럿 두고(거리·높이·방위) 지형·건물에 가리거나 몸이 일부만 보이는 자리는 버린다 (보스 몸의 여섯 점으로 시야 검사)
//  · 등장 동작은 '보이는 몸'(유닛 그룹·드론 모델)만 옮긴다. 판정 위치·충돌 상자·체력은 그대로이고, 컷이 끝나면 제자리로 돌아와 있다
//    동작 종류 (원형마다 다르다):
//      drop    육중한 강하·착지 (strider)            hover   추진기로 내려앉아 다리를 편다 (walker)
//      unfold  접힌 채 내려와 다리를 뻗는다 (tripod)  leap    옆에서 크게 도약해 미끄러지며 착지 (hound·scorpion)
//      dangle  천장 쪽에서 실에 매달려 내려온다 (spider)   biped   착지 → 웅크렸다 일어서며 몸을 돌린다 (brawler·knight·sniper)
//      burrow  땅을 뚫고 솟는다: 돌려 뚫기(borer) · 몸을 휘며(serpent·centipede) · 기울여(crawler)
//      descend 구름 위에서 내려온다: 천천히 돌며(warden) · 빠르게 돌다 멈춤(gyro) · 묵직하게(blimp) · 펼치며(swarm·hive)
//      flyin   날아 들어온다: 급강하 선회(raptor) · 감속·기수 들기(heli) · 수직 하강(tilt) · 크게 휘어 지나기(wing) · 변신하며(morph)
//      wake    교전 전부터 서 있던(미리 놓인) 보스: 제자리에서 웅크렸다 일어선다 / 떠오르며 수평을 잡는다 (a.introWake)
//  · 효과(모두 한 번 그리고 사라진다): 땅에 드리운 그림자(고정 밝기, 가까워질수록 짙어짐) · 먼지·충격 고리·파편·잔해 낙하 · 추진기 불꽃
//  · 화면 번쩍임·섬광 없음: 레터박스는 서서히 들어오고, 효과는 먼지·파편·카메라 흔들림뿐
//  · 건너뛰기: 화면 탭 · 아무 키 · 사격 버튼. 같은 이름의 보스는 한 판에 한 번만 컷을 보여 준다
import * as THREE from "../../vendor/three.module.min.js";
import { settings } from "../config.js";
import { modelHigh } from "../modeltier.js";
import { indoorSpace } from "./bossdefs.js";

const V3 = THREE.Vector3, _v = new V3(), _w = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _box = new THREE.Box3(), _p = new V3();
const STYLE = {
  strider: "drop", walker: "drop", tripod: "drop", hound: "drop", spider: "drop",
  brawler: "biped", knight: "biped", sniper: "biped",
  crawler: "burrow", borer: "burrow", serpent: "burrow", centipede: "burrow", scorpion: "burrow",
  warden: "descend", gyro: "descend", blimp: "descend", swarm: "descend", hive: "descend",
  lord: "descend", lordA: "descend",
  raptor: "flyin", heli: "flyin", tilt: "flyin", wing: "flyin", morph: "flyin",
};
// 원형별 세부 동작: mv 동작 이름 + 매개변수 (hit 착지 시각 · sq 착지 눌림 · crouch 웅크림 · turn 돌려 세우는 각 · spin 도는 양 · wv 휘는 폭 …)
const MV = {
  strider: { mv: "drop", hit: 0.6, sq: 0.2, tilt: 0.12 },
  walker: { mv: "hover", hit: 0.82, sq: 0.06 },
  tripod: { mv: "unfold", hit: 0.58, sq: 0.1 },
  hound: { mv: "leap", hit: 0.62, sq: 0.14 },
  scorpion: { mv: "leap", hit: 0.66, sq: 0.1 },
  spider: { mv: "dangle", hit: 0.74, sq: 0.1 },
  brawler: { mv: "biped", hit: 0.56, sq: 0.18, crouch: 0.34, turn: 1.0 },
  knight: { mv: "biped", hit: 0.7, sq: 0.07, crouch: 0.2, turn: 0.7, slow: 1 },
  sniper: { mv: "biped", hit: 0.62, sq: 0.05, crouch: 0.42, turn: 1.55, slow: 1 },
  crawler: { mv: "burrow", wv: 0.03, tilt: 0.24 },
  borer: { mv: "burrow", wv: 0.02, spin: 9.4, tilt: 0.05 },
  serpent: { mv: "burrow", wv: 0.22, tilt: 0.4 },
  centipede: { mv: "burrow", wv: 0.16, tilt: 0.3 },
  warden: { mv: "descend", spin: 1.6, tilt: 0.1 },
  gyro: { mv: "descend", spin: 9.4, tilt: 0.05 },
  blimp: { mv: "descend", slow: 1, tilt: 0.035 },
  swarm: { mv: "descend", grow: 0.3, tilt: 0.04 },
  hive: { mv: "descend", grow: 0.55, spin: 0.7, tilt: 0.05 },
  raptor: { mv: "flyin", bank: 0.85, flare: 0.3 },
  heli: { mv: "flyin", bank: 0.25, flare: 0.5 },
  tilt: { mv: "vtol", bank: 0.12, flare: 0.1 },
  wing: { mv: "flyin", bank: 1.1, flare: 0.12, wide: 1.9 },
  morph: { mv: "morph", bank: 0.4, flare: 0.2 },
};
const FALLBACK = { drop: { mv: "drop", hit: 0.62, sq: 0.16, tilt: 0.1 }, biped: { mv: "biped", hit: 0.62, sq: 0.16, crouch: 0.3, turn: 1.25 }, burrow: { mv: "burrow", wv: 0.045, tilt: 0.16 }, descend: { mv: "descend", tilt: 0.14, spin: 0.5 }, flyin: { mv: "flyin", bank: 0.85, flare: 0.3 } };
const GROUND_MV = new Set(["hover", "unfold", "leap", "dangle"]);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const outCubic = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const outBack = (x) => { x = clamp(x, 0, 1); const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
// 스프링 착지: 눌렸다 살짝 되돌아온다 (x: 착지 뒤 시간, 0~1)
const spring = (x) => (x <= 0 ? 0 : Math.exp(-x * 7.5) * Math.cos(x * 17));

// 보이는 몸(보이는 메시, 가산 혼합 효과 제외)만의 바운딩 박스: 갈아입힌 보스는 원래 차체가 숨은 채 같은 그룹에 남아 있다
const _gb = new THREE.Box3();
export function visibleBounds(obj, out = new THREE.Box3()) {
  out.makeEmpty(); obj.updateWorldMatrix(true, true);
  const st = [obj];
  while (st.length) {
    const n = st.pop();
    if (!n.visible) continue;
    if (n.isMesh && n.geometry && !(n.material && !Array.isArray(n.material) && n.material.blending === THREE.AdditiveBlending)) {
      const g = n.geometry; if (!g.boundingBox) g.computeBoundingBox();
      if (g.boundingBox && !g.boundingBox.isEmpty()) out.union(_gb.copy(g.boundingBox).applyMatrix4(n.matrixWorld));
    }
    for (let i = 0; i < n.children.length; i++) st.push(n.children[i]);
  }
  return out;
}

// 한 판에 한 번: 같은 이름(뒤 번호 제외)의 보스는 다시 컷을 보여 주지 않는다
export function introSeen(mode, name) {
  const S = mode._introSeen || (mode._introSeen = new Set()), key = String(name || "").replace(/\s+\d+$/, "");
  if (S.has(key)) return true;
  S.add(key); return false;
}
export const introStyle = (arch) => STYLE[arch] || null;

export class BossIntro {
  // k: 컷 상태 { t, dur, a, mid, ... } (combatmode.js bossIntro 가 만든다)
  constructor(mode, k) {
    const s = mode.s, a = k.a, w = s.world;
    this.m = mode; this.s = s; this.k = k; this.a = a; this.w = w;
    const br = mode.brains ? mode.brains.find((b) => b.a === a) : null, T = br && br.T;
    this.T = T || null;
    this.obj = a.unit ? a.unit.group : a.model || null;
    this.P = (a.unit ? a.unit.group.position : a.pos).clone();   // 보이는 몸의 제자리 (지상 = 발밑)
    this.H = T ? T.M.H : (a.radius || 4) * 1.4; this.R = T ? T.M.R : a.bodyR || a.radius || 4;
    const gy = w.h(this.P.x, this.P.z, this.P.y + 1);
    this.gy = gy; this.alt = this.P.y - gy;
    let st = T ? STYLE[T.def.arch] || (T.type === "ground" ? "drop" : T.type === "ship" ? "descend" : "flyin") : null;
    if (!st) st = !this.obj || a.static || a.kind === "core" || a.kind === "turret" ? "none" : a.unit ? ((br && br.type === "ship") || this.alt > 14 ? "descend" : "drop") : "flyin";
    if (a.introWake && st !== "none") st = "wake";   // 교전 전부터 서 있던(미리 놓인) 보스: 하늘·땅속에서 오지 않고 제자리에서 깨어난다
    this.land = st === "wake" ? !!a.unit && !((br && br.type === "ship") || this.alt > 14) : st === "drop" || st === "biped" || st === "burrow";
    this.style = st; this.arch = T ? T.def.arch : a.unit ? "unit" : a.botKind || a.kind;
    const ar = T && MV[T.def.arch], base = st === "wake" ? STYLE[T && T.def.arch] || "drop" : st;
    this.pr = ar && (st === "wake" || ar.mv === "vtol" || ar.mv === "morph" || FALLBACK[st]) ? ar : FALLBACK[base] || { mv: base };   // 동작 매개변수
    this.ground = this.land || GROUND_MV.has(this.pr.mv);
    // 실내: 방 높이 안에서만 움직인다
    const indoor = !!(br && br.indoor) || !!(w.def && w.def.space && w.def.space(this.P.x, this.P.z));
    const sp = indoor ? indoorSpace(w, this.P.x, this.P.z) : null, room = sp ? Math.max(1, sp.ceil - this.P.y - this.H * (this.ground ? 1.05 : 0.6)) : 1e9;
    this.indoor = indoor;
    this.Hd = Math.min(room, st === "descend" ? Math.max(42, this.H * 2.6) : st === "flyin" ? 26 : Math.max(30, this.H * 2.6));
    // 날아 들어오는 쪽: 조종사 반대편(보스 뒤)에서
    const pp = s.player.body.pos;
    this.back = new V3(this.P.x - pp.x, 0, this.P.z - pp.z); if (this.back.lengthSq() < 1) this.back.set(0, 0, -1); this.back.normalize();
    this.far = indoor ? Math.min(22, sp ? sp.w * 0.4 : 22) : Math.max(75, this.R * 7);
    if (this.pr.wide && !indoor) this.far *= this.pr.wide;
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.fxK = modelHigh() ? 1 : w.quality === "low" ? 0.3 : 0.5;   // 파티클: 보통·낮음에서는 줄인다
    this.dustC = (T && T.th && T.th.fl && ((T.th.fl.fissure && T.th.fl.fissure.puff) || (T.th.fl.wave && T.th.fl.wave.puff))) || 0x8a7d6c;
    this.base = { p: new V3(), q: new THREE.Quaternion(), s: new V3() }; this.applied = false; this.ev = {}; this.fxT = 0;
    this.off = new V3();
    this._extras();
    this.rdy = false; this.chk = 0.6; this.tgt = null; this.tPrev = 0;   // 구도는 첫 갱신 때 정한다 (소환 직후에는 유닛 그룹이 아직 제자리에 놓이기 전이다)
    // 건너뛰기: 화면 탭 · 아무 키 (Esc 는 일시정지라 제외)
    this.skip = false;
    this._on = (e) => {
      if (mode.cut !== k) return this._unlisten();
      if (e.type === "keydown" && (e.repeat || e.key === "Escape")) return;
      if (k.t > 0.3) this.skip = true;
    };
    if (typeof window !== "undefined") { window.addEventListener("keydown", this._on); window.addEventListener("pointerdown", this._on); }
  }
  _unlisten() { if (typeof window !== "undefined" && this._on) { window.removeEventListener("keydown", this._on); window.removeEventListener("pointerdown", this._on); } this._on = null; }

  // 땅 그림자 · 매달린 실: 컷이 끝나면 치운다 (고정 밝기 — 깜박임 없음)
  _extras() {
    const sc = this.w.scene;
    if (!sc || this.style === "none" || this.style === "burrow" || this.indoor) return;
    const g = new THREE.CircleGeometry(1, 28); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.shadow = new THREE.Mesh(g, m); this.shadow.renderOrder = 2; this.shadow.frustumCulled = false; this.shadow.visible = false; sc.add(this.shadow);
    if (this.pr.mv === "dangle") {
      const tg = new THREE.BoxGeometry(1, 1, 1); tg.translate(0, 0.5, 0);
      this.thread = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0x20242c, fog: false })); this.thread.visible = false; this.thread.frustumCulled = false; sc.add(this.thread);
    }
  }
  _dropExtras() {
    for (const k of ["shadow", "thread"]) { const o = this[k]; if (!o) continue; o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); this[k] = null; }
  }

  // 첫 갱신: 몸이 제자리에 놓인 뒤 크기를 재고 카메라 자리를 고른다
  _ready() {
    if (this.rdy) return; this.rdy = true;
    const o = this.obj, w = this.w;
    this.P.copy(o ? o.position : this.a.pos);
    this.gy = w.h(this.P.x, this.P.z, this.P.y + 1); this.alt = this.P.y - this.gy;
    this._measure(); this._cam();
  }

  // 보스 몸의 실제 크기(바운딩 박스): 제자리 상태에서 잰다. 이상한 값(효과 메시가 커서 등)은 모델 추정치로 되돌린다
  _measure() {
    const o = this.obj, R0 = this.R, H0 = this.H, est = Math.max(H0, R0 * 2);
    let sx = R0 * 2, sy = H0, sz = R0 * 2, cx = 0, cy = this.ground ? H0 * 0.5 : 0, cz = 0;
    if (o) {
      try {
        o.updateWorldMatrix(true, true);
        visibleBounds(o, _box);
        if (!_box.isEmpty()) {
          const bx = _box.max.x - _box.min.x, by = _box.max.y - _box.min.y, bz = _box.max.z - _box.min.z, mx = Math.max(bx, by, bz);
          if (isFinite(mx) && mx > est * 0.4 && mx < est * 9) {
            sx = bx; sy = by; sz = bz;
            cx = (_box.min.x + _box.max.x) / 2 - this.P.x; cy = (_box.min.y + _box.max.y) / 2 - this.P.y; cz = (_box.min.z + _box.max.z) / 2 - this.P.z;
          }
        }
      } catch (_) { /* 잴 수 없으면 추정치 */ }
    }
    if (!this.ground) { const d = Math.hypot(sx, sz) * 0.9; if (d > Math.max(sx, sz)) sx = sz = d; }   // 도는 함선·비행체: 어느 쪽을 향해도 들어오게 둥글게 잡는다
    this.size = new V3(sx, sy, sz); this.ctr = new V3(cx, cy, cz);
  }

  // 화면에 몸이 들어오는 거리: 위·아래 레터박스와 이름 카드를 뺀 가운데 영역(세로 56% · 가로 82%)에 맞춘다
  _fitDist(fov) {
    const asp = Math.max(0.5, (this.s.camera && this.s.camera.aspect) || 16 / 9), tv = Math.tan((fov * Math.PI) / 360);
    const { x: sx, y: sy, z: sz } = this.size, wd = Math.hypot(sx, sz) * 0.82;
    const dv = (sy * 1.1) / (0.56 * 2 * tv), dh = (wd * 1.08) / (0.82 * 2 * tv * asp);
    return Math.max(dv, dh) + Math.hypot(sx, sz) * 0.22;
  }

  // 한 후보 방향(방위 an · 높이각 pit)에서 몸이 화면의 안전 영역(레터박스 아래 · 이름 카드 위 · 좌우 여백)에 꼭 맞는 거리와 조준점을 구한다.
  // 바운딩 박스 여덟 모서리를 실제로 투영해 보며 맞춘다 (원근 때문에 가까운 모서리가 더 커 보이는 것까지 반영)
  _place(C, an, pit, d0) {
    const cam = this._pc || (this._pc = new THREE.PerspectiveCamera(this.fov, 16 / 9, 0.5, 4000)), w = this.w;
    cam.fov = this.fov; cam.aspect = Math.max(0.5, (this.s.camera && this.s.camera.aspect) || 16 / 9); cam.updateProjectionMatrix();
    const tv = Math.tan((this.fov * Math.PI) / 360), hx = this.size.x / 2, hy = this.size.y / 2, hz = this.size.z / 2, cp = Math.cos(pit);
    let dist = d0, shift = 0.165 * d0 * tv, pos = _v, look = _w;
    const minD = Math.hypot(hx, hz) * 1.05 + 1;
    for (let it = 0; it < 6; it++) {
      pos.set(C.x + Math.sin(an) * cp * dist, C.y + Math.sin(pit) * dist - this.size.y * 0.1, C.z + Math.cos(an) * cp * dist);
      pos.y = Math.max(pos.y, w.h(pos.x, pos.z, C.y) + 2.6);
      look.set(C.x, C.y - shift, C.z);
      cam.position.copy(pos); cam.lookAt(look); cam.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9, behind = false;
      for (const sx of [-hx, hx]) for (const sy of [-hy, hy]) for (const sz of [-hz, hz]) {
        _p.set(C.x + sx, C.y + sy, C.z + sz).project(cam);
        if (_p.z > 1) behind = true;
        x0 = Math.min(x0, _p.x); x1 = Math.max(x1, _p.x); y0 = Math.min(y0, _p.y); y1 = Math.max(y1, _p.y);
      }
      if (behind) { dist *= 1.35; continue; }
      const sc = Math.max((y1 - y0) / 1.14, (x1 - x0) / 1.7), cy = (y1 + y0) / 2;
      if (Math.abs(sc - 1) < 0.04 && Math.abs(cy - 0.16) < 0.04) break;
      dist = Math.max(minD, dist * clamp(sc, 0.75, 1.4));
      shift -= (cy - 0.16) * dist * tv;   // 몸이 너무 높이 앉았으면 조준점을 올려(shift 를 줄여) 몸을 화면 아래로 내린다
    }
    return { pos: pos.clone(), look: look.clone(), dist };
  }

  // 카메라 자리: 후보(높이 × 방위 × 거리 여유)를 돌며 지형·건물에 가리지 않고 몸 전체가 보이는 자리를 고른다
  _cam() {
    const r = this._search();
    this.look = r.look.clone(); this.lookOff = r.look.clone().sub(this.P); this.camOff = r.p.clone().sub(this.P);
    this.camP = r.p.clone(); this.camD = new V3().subVectors(this.look, r.p).normalize();
    this.camOk = r.vis >= 5; this.camDist = r.dist; this.camVis = r.vis;
  }
  _search() {
    const a = this.a, w = this.w, P = this.P, pp = this.s.player.body.pos;
    this.fov = 50;
    const d0 = this._fitDist(this.fov), base = Math.atan2(pp.x - P.x, pp.z - P.z);
    const C = new V3(P.x + this.ctr.x, P.y + this.ctr.y, P.z + this.ctr.z);
    const sk = a.unit || null, sy = this.size.y, wd = Math.hypot(this.size.x, this.size.z) * 0.4;
    const top = C.y + sy * 0.42, bot = Math.max(C.y - sy * 0.42, this.gy + 0.6);
    let best = null, bestScore = -1e9, perfect = false;
    const dists = [1, 1.3, 1.7, 2.2], pitches = [0.03, 0.2, 0.4, 0.65, 0.95], azs = [0.55, -0.55, 0.95, -0.95, 0.15, -0.15, 1.45, -1.45, 2.2, -2.2, Math.PI];
    for (let di = 0; di < dists.length && !perfect; di++) for (let pi = 0; pi < pitches.length && !perfect; pi++) for (let ai = 0; ai < azs.length; ai++) {
      const an = base + azs[ai] * this.side, pl = this._place(C, an, pitches[pi], d0 * dists[di]);
      if (w.col.blocked(pl.pos, 1.6)) continue;
      const rx = Math.cos(an) * wd, rz = -Math.sin(an) * wd;
      let vis = 0;
      for (const [px, py, pz] of [[C.x, C.y, C.z], [C.x, top, C.z], [C.x, bot, C.z], [C.x + rx, C.y, C.z + rz], [C.x - rx, C.y, C.z - rz], [C.x - Math.sin(an) * wd, C.y, C.z - Math.cos(an) * wd]]) {
        if (w.col.visible(pl.pos, _p.set(px, py, pz), 3, sk)) vis++;
      }
      // 눈높이가 너무 높아 내려다보는 그림이 되거나 너무 멀어지는 것은 감점
      const score = vis * 10 - di * 1.4 - pi * 0.9 - ai * 0.05 + (pl.pos.y - C.y > sy * 0.9 ? -2 : 0);
      if (score > bestScore) { bestScore = score; best = { p: pl.pos, look: pl.look, vis, dist: pl.dist }; }
      if (vis === 6 && di + pi <= 4) { perfect = true; break; }
    }
    if (!best) { const an = base + 0.5 * this.side, pl = this._place(C, an, 0.3, d0); best = { p: pl.pos, look: pl.look, vis: 0, dist: pl.dist }; }
    return best;
  }
  // 컷 동안 몸 모양이 바뀌거나(마디가 늘어나는 열차·지네, 날개를 펴는 기체) 도는 함선·비행체가 기둥·벽 뒤로 들어가면,
  // 0.25초마다 제자리 상태의 크기를 다시 재서 구도를 다시 맞추고(거리·조준점), 가려지면 다른 자리를 찾아 부드럽게 옮겨 간다
  _adapt() {
    const w = this.w, P = this.P, sk = this.a.unit || null;
    if (this.obj) {
      try {
        visibleBounds(this.obj, _box);
        if (!_box.isEmpty()) {
          const bx = _box.max.x - _box.min.x, by = _box.max.y - _box.min.y, bz = _box.max.z - _box.min.z, est = Math.max(this.H, this.R * 2), mx = Math.max(bx, by, bz);
          if (isFinite(mx) && mx > est * 0.4 && mx < est * 9) {
            let sx = bx, sz = bz; if (!this.ground) { const d = Math.hypot(sx, sz) * 0.9; if (d > Math.max(sx, sz)) sx = sz = d; }
            this.size.set(Math.max(sx, this.size.x * 0.97), by, Math.max(sz, this.size.z * 0.97));   // 줄어드는 것은 천천히 (구도가 흔들리지 않게)
            this.ctr.set((_box.min.x + _box.max.x) / 2 - P.x, (_box.min.y + _box.max.y) / 2 - P.y, (_box.min.z + _box.max.z) / 2 - P.z);
          }
        }
      } catch (_) { /* 못 재면 이전 값 */ }
    }
    const pos = _v.copy(P).add(this.camOff), C = _w.copy(P).add(this.ctr);
    // 가운데 · 위 · 좌우 끝 네 곳 가운데 세 곳 이상 보여야 한다
    const px = pos.x - C.x, pz = pos.z - C.z, pl0 = Math.hypot(px, pz) || 1, lx = (-pz / pl0) * this.size.x * 0.4, lz = (px / pl0) * this.size.x * 0.4;
    let seeN = 0; const cx = C.x, cy = C.y, cz = C.z;
    if (w.col.visible(pos, C, 3, sk)) seeN += 1.5;
    if (w.col.visible(pos, _p.set(cx, cy + this.size.y * 0.4, cz), 3, sk)) seeN++;
    if (w.col.visible(pos, _p.set(cx + lx, cy, cz + lz), 3, sk)) seeN++;
    if (w.col.visible(pos, _p.set(cx - lx, cy, cz - lz), 3, sk)) seeN++;
    const seen = !w.col.blocked(pos, 1.2) && seeN >= 3.5;
    if (!seen) { const r = this._search(); this.tgt = { cam: r.p.clone().sub(P), look: r.look.clone().sub(P) }; return; }
    const dv = _p.copy(pos).sub(C), dist = dv.length(), pit = Math.asin(clamp(dv.y / Math.max(dist, 1e-3), -1, 1)), an = Math.atan2(dv.x, dv.z);
    const pl = this._place(C.clone(), an, pit, dist);
    const c1 = pl.pos.clone().sub(P), l1 = pl.look.clone().sub(P);
    if (c1.distanceTo(this.camOff) > 0.6 || l1.distanceTo(this.lookOff) > 0.6) this.tgt = { cam: c1, look: l1 };
  }
  _glide(dt) {
    if (!this.tgt) return;
    const a = 1 - Math.exp(-dt * 3.2), t = this.tgt;
    this.camOff.lerp(t.cam, a); this.lookOff.lerp(t.look, a);
    if (this.camOff.distanceToSquared(t.cam) < 0.04 && this.lookOff.distanceToSquared(t.look) < 0.04) this.tgt = null;
  }

  // 유닛 갱신 전에: 지난 프레임에 얹은 등장 동작을 걷어낸다 (게임 쪽 코드는 늘 제자리만 본다)
  pre() {
    if (!this.applied) return;
    const o = this.obj, b = this.base;
    o.position.copy(b.p); o.quaternion.copy(b.q); o.scale.copy(b.s); this.applied = false;
  }
  // 유닛 갱신 뒤에: 등장 동작을 얹는다. e: 0(시작) → 1(제자리)
  post(e, dt) {
    const o = this.obj, off = this.off.set(0, 0, 0), b = this.base;
    this._ready();
    if (o) { b.p.copy(o.position); b.q.copy(o.quaternion); b.s.copy(o.scale); this.P.copy(b.p); this.look.copy(b.p).add(this.lookOff); }   // 컷 중에도 조금 움직이는 보스(궤도 비행)를 따라간다
    if (!o || this.style === "none" || e >= 1) { this._shadow(); this._events(1, dt); return; }
    let rx = 0, ry = 0, rz = 0, sy = 1, sxz = 1, sgrow = 1;
    const st = this.style, Hd = this.Hd, pr = this.pr, mv = pr.mv, H = this.H, R = this.R;
    if (st === "wake") {
      if (this.land) { const up = outBack(e / 0.62); sy = 0.78 + 0.22 * up; sxz = 1 + 0.05 * (1 - up); rx = 0.13 * (1 - sm(e / 0.62)); ry = -0.5 * this.side * (1 - sm(e / 0.8)); }   // 웅크렸다 일어서며 돌아본다
      else { const f = outCubic(e); off.y = -Math.min(H * 0.45, 7) * (1 - f); rz = 0.2 * this.side * (1 - sm(e)); rx = 0.12 * (1 - f); }                                             // 가라앉아 있다가 떠오르며 수평을 잡는다
    } else if (mv === "drop" || mv === "biped") {
      const HIT = pr.hit, f = clamp(e / HIT, 0, 1), x = Math.max(0, (e - HIT) / (1 - HIT));
      off.y = Hd * (1 - f * f);
      const sq = e >= HIT ? spring(x) : 0;   // 착지 충격: 눌렸다 되돌아온다
      sy = 1 - pr.sq * sq; sxz = 1 + pr.sq * 0.45 * sq;
      if (mv === "biped") {
        const up = outBack(x / (pr.slow ? 1 : 0.85));
        if (e >= HIT) sy = 1 - pr.crouch + pr.crouch * up - pr.sq * sq * 0.3; else sy = 1 - pr.crouch * sm((e - 0.25) / (HIT - 0.25));   // 웅크려 내려와 일어선다
        ry = -pr.turn * this.side * (1 - sm((e - HIT + 0.1) / (1 - HIT + 0.1)));                    // 몸을 돌려 세운다
        rx = 0.08 * (1 - f);
      } else rx = pr.tilt * (1 - f);
    } else if (mv === "hover") {
      const HIT = pr.hit, f = clamp(e / HIT, 0, 1), x = Math.max(0, (e - HIT) / (1 - HIT));
      off.y = Hd * (1 - outCubic(f)); _w.set(-this.back.z, 0, this.back.x); off.addScaledVector(_w, Math.sin(f * 6.0) * R * 0.1 * (1 - f));   // 추진기로 천천히 내려앉으며 조금 흔들린다
      rz = 0.05 * Math.sin(f * 7) * (1 - f); rx = 0.07 * (1 - f);
      const u = e >= HIT ? outBack(x * 1.3) : 0;
      sy = e >= HIT ? 0.88 + 0.12 * u : 1 - 0.12 * sm(f * 1.1); sxz = 1 + (e >= HIT ? 0.06 * (1 - u) : 0.06 * sm(f));   // 내려앉는 동안 다리를 접었다가 닿으면 편다
    } else if (mv === "unfold") {
      const HIT = pr.hit, f = clamp(e / HIT, 0, 1), x = Math.max(0, (e - HIT) / (1 - HIT));
      off.y = Hd * (1 - f * f); rx = 0.09 * (1 - f);
      const u = outBack(x * 1.05);
      sy = e >= HIT ? 0.5 + 0.5 * u : 0.5; sxz = e >= HIT ? 1 + 0.18 * (1 - u) : 1.18;   // 접힌 채 내려와, 닿은 뒤 다리를 뻗어 일어선다
      if (e >= HIT) sy -= pr.sq * spring(x) * 0.6;
    } else if (mv === "leap") {
      const HIT = pr.hit, u = clamp(e / HIT, 0, 1), x = Math.max(0, (e - HIT) / (1 - HIT)), L = this.far * 0.55;
      const ar = Math.min(Hd, Math.max(H * 1.1, 16));
      off.addScaledVector(this.back, L * (1 - sm(u)) * 0.85 + L * 0.15 * (1 - u)); _w.set(-this.back.z, 0, this.back.x); off.addScaledVector(_w, this.side * L * 0.35 * (1 - sm(u)));
      off.y = ar * 4 * u * (1 - u);                                                    // 포물선으로 뛰어든다
      if (e < HIT) { rx = 0.38 * (0.5 - u); rz = this.side * 0.28 * Math.sin(Math.PI * u); }
      const slide = e >= HIT ? 1 - outCubic(x * 1.2) : 0; off.addScaledVector(this.back, -slide * R * 0.7);   // 착지해서 앞으로 미끄러진다
      const sq = e >= HIT ? spring(x) : 0; sy = 1 - pr.sq * sq; sxz = 1 + pr.sq * 0.4 * sq;
      if (e >= HIT) rx = -0.12 * slide;
    } else if (mv === "dangle") {
      const HIT = pr.hit, u = clamp(e / HIT, 0, 1), x = Math.max(0, (e - HIT) / (1 - HIT));
      off.y = e < HIT ? Hd * (1 - outCubic(u)) : 0;
      rz = 0.1 * Math.sin(u * 10) * (1 - u); rx = 0.14 * (1 - u); ry = Math.sin(u * 4.5) * 0.5 * (1 - u);
      const sq = e >= HIT ? spring(x) : 0; sy = 1 - pr.sq * sq - (e < HIT ? 0.12 * (1 - u) : 0); sxz = 1 + pr.sq * 0.5 * sq + (e < HIT ? 0.1 * (1 - u) : 0);   // 매달려 다리를 오므렸다가 닿으며 벌린다
    } else if (mv === "burrow") {
      const x = clamp(e / 0.86, 0, 1), f = 1 - (1 - x) * (1 - x), sh = (1 - f) * R * 0.045;
      off.y = -H * 1.08 * (1 - f);
      off.x = Math.sin(e * 61) * sh; off.z = Math.cos(e * 47) * sh;
      rx = -pr.tilt * (1 - f); rz = 0.05 * Math.sin(e * 23) * (1 - f);
      if (pr.wv) { _w.set(-this.back.z, 0, this.back.x); off.addScaledVector(_w, Math.sin(e * 11) * R * pr.wv * 4 * (1 - f)); rz += Math.sin(e * 11 + 1) * pr.wv * 1.4 * (1 - f); }   // 몸을 휘며 솟는다
      if (pr.spin) ry = pr.spin * (1 - sm(x)) * this.side;                                                                                                                      // 돌려 뚫으며 솟는다
    } else if (mv === "descend") {
      const f = outCubic(pr.slow ? Math.min(1, e / 0.98) : e), g = pr.slow ? Math.pow(f, 0.8) : f;
      off.y = Hd * (1 - g); off.addScaledVector(this.back, Hd * 0.35 * (1 - g));
      rx = pr.tilt * (1 - g); ry = -0.45 * this.side * (1 - sm(e)) - (pr.spin || 0) * this.side * (1 - sm(clamp(e / 0.95, 0, 1))); rz = 0.06 * Math.sin(e * 5) * (1 - g);
      if (pr.grow) sgrow = pr.grow + (1 - pr.grow) * outBack(clamp((e - 0.08) / 0.8, 0, 1));   // 접혀 있던 몸을 펼치며 내려온다
    } else if (mv === "flyin" || mv === "vtol" || mv === "morph") {
      const f = outCubic(e), g = 1 - f;
      if (mv === "vtol") {   // 수직 이착륙: 위에서 거의 곧게 내려와 자세를 맞춘다
        off.y = Hd * 1.1 * g; off.addScaledVector(this.back, this.far * 0.25 * g * g); rz = 0.05 * Math.sin(e * 6) * g; rx = -0.08 * Math.sin(e * Math.PI);
      } else {
        off.addScaledVector(this.back, this.far * g); off.y = Hd * g * g + Math.sin(e * Math.PI) * Hd * 0.12;
        _w.set(-this.back.z, 0, this.back.x); off.addScaledVector(_w, this.side * this.far * 0.3 * g * g);
        if (pr.wide) off.addScaledVector(_w, this.side * this.far * 0.22 * Math.sin(Math.PI * clamp(e * 1.15, 0, 1)) * g);
        rz = pr.bank * this.side * Math.sin(Math.PI * clamp(e * 1.15, 0, 1)) * (1 - e * 0.4);   // 기울여 돌아 들어온다
        rx = pr.flare * Math.sin(Math.PI * clamp((e - 0.55) / 0.45, 0, 1));                      // 끝에서 기수를 든다
      }
      if (mv === "morph") { const u = outBack(clamp((e - 0.1) / 0.8, 0, 1)); rx += 1.1 * (1 - u); sgrow = 0.72 + 0.28 * u; sy = 0.8 + 0.2 * u; }   // 접힌 모습에서 펼치며 변신
    }
    o.position.add(off);
    if (rx || ry || rz) o.quaternion.multiply(_q.setFromEuler(_e.set(rx, ry, rz, "YXZ")));
    if (sy !== 1 || sxz !== 1 || sgrow !== 1) { o.scale.x *= sxz * sgrow; o.scale.z *= sxz * sgrow; o.scale.y *= sy * sgrow; }
    if (this.thread) { const t = this.thread, top = o.position.y + H * 0.9, len = Math.max(0, Hd * 1.4 + H * 3 - (o.position.y - this.P.y)), rr = Math.max(0.08, R * 0.012); t.visible = e < pr.hit - 0.02; t.position.set(o.position.x, top, o.position.z); t.scale.set(rr, len, rr); }
    this._shadow();
    this.applied = true;
    this._events(e, dt);
  }

  // 땅 그림자: 몸 바로 아래 어두운 원. 가까워질수록 커지고 짙어진다. 고정 밝기로 천천히 변할 뿐이고, 카메라가 돌아갈 때(mix) 함께 사라진다
  _shadow() {
    const sh = this.shadow, o = this.obj; if (!sh) return;
    const hh = o ? o.position.y - this.w.h(o.position.x, o.position.z, o.position.y) : 1e9, reach = Math.max(14, this.R * 6), k = clamp(1 - hh / reach, 0, 1), fade = Math.sqrt(clamp(this.k.mix, 0, 1));
    if (!o || k <= 0.02 || fade <= 0.01) { sh.visible = false; return; }
    const rr = Math.max(2, this.R * (0.7 + 0.45 * k));
    sh.visible = true; sh.position.set(o.position.x, this.w.h(o.position.x, o.position.z, o.position.y) + 0.12, o.position.z); sh.scale.set(rr, 1, rr);
    sh.material.opacity = 0.3 * (0.3 + 0.7 * k) * fade;
  }

  // 먼지·파편·소리 (번쩍임 없음)
  _events(e, dt) {
    const s = this.s, fx = s.fx, snd = s.game.sound, ev = this.ev, st = this.style, K = this.fxK, R = this.R, P = this.P, pr = this.pr, mv = pr.mv;
    const vol = this.k.mid ? 0.7 : 1, gy = this.gy, HIT = pr.hit || 0.62;
    const ringDust = (n, sz, sp, rr) => {
      for (let i = 0; i < n; i++) { const an = Math.random() * 6.283, r = rr * (0.6 + Math.random() * 0.5); _v.set(P.x + Math.cos(an) * r, 0, P.z + Math.sin(an) * r); _v.y = this.w.h(_v.x, _v.z, gy + 1) + 0.4; fx.dust(_v, 2, sz, sp, this.dustC, 1.5); }
    };
    // 충격 고리 두 겹 + 먼지 고리 + 파편 + 뒤따르는 잔해 낙하 (한 번)
    const slam = (strong) => {
      _v.set(P.x, gy + 0.5, P.z);
      ringDust(Math.round(16 * K * strong) + 3, clamp(R * 0.5, 1.2, 5), clamp(R * 0.9, 3, 12), R * 0.8);
      fx.debrisBurst(_v, 0x6a6258, Math.round(18 * K * strong) + 2, clamp(R * 1.3, 8, 20), clamp(R * 0.07, 0.3, 0.8));
      fx.ring(_v, this.dustC, R * 2.2 * (0.7 + 0.3 * strong), 0.7); ev.ring2 = 0.18; ev.rubble = 0.5;
    };
    if (st === "none") { if (!ev.hit && e >= 0.5) { ev.hit = true; snd.play("bossthud", 0.6 * vol); } return; }
    if (ev.ring2 > 0 && (ev.ring2 -= dt) <= 0) { _v.set(P.x, gy + 0.5, P.z); fx.ring(_v, this.dustC, R * 3.2, 0.9); ev.ring2 = -1; }
    if (ev.rubble > 0 && K > 0.3) {   // 몸에서 떨어진 잔해가 잠깐 떨어진다
      ev.rubble -= dt;
      if (Math.random() < dt * 14) { _v.set(P.x + (Math.random() - 0.5) * R * 1.6, gy + clamp(this.H * 0.9, 3, 14), P.z + (Math.random() - 0.5) * R * 1.6); fx.debrisBurst(_v, 0x5a5248, 2, 2, clamp(R * 0.05, 0.2, 0.6)); }
    }
    if (st === "wake") {
      if (!ev.hit && e >= 0.5) {
        ev.hit = true; snd.play("bossthud", (this.land ? 0.8 : 0.55) * vol, 0, this.land ? 1 : 1.15); s.feel.addTrauma(this.k.mid ? 0.15 : 0.28);
        if (this.land || this.alt < 40) ringDust(Math.round(10 * K) + 2, clamp(R * 0.42, 1.2, 4.5), clamp(R * 0.7, 3, 9), R * 0.9);
      }
      return;
    }
    if (!ev.start) {
      ev.start = true;
      if (mv === "burrow") snd.play("bossrumble", 0.9 * vol);
      else if (mv === "descend" || mv === "vtol" || mv === "hover") snd.play("bossdescend", 0.8 * vol);
      else if (mv === "flyin" || mv === "morph") snd.play("bosswhoosh", 0.8 * vol);
      else snd.play("bosswhoosh", 0.45 * vol, 0, 0.6);
    }
    this.fxT -= dt;
    const tick = this.fxT <= 0; if (tick) this.fxT = 0.05 / Math.max(0.3, K);
    if (mv === "drop" || mv === "biped" || mv === "unfold" || mv === "leap" || mv === "dangle" || mv === "hover") {
      if (!ev.hit && e >= HIT) {
        ev.hit = true;
        const heavy = mv === "drop" ? 1 : mv === "biped" ? 0.9 : mv === "hover" ? 0.45 : mv === "dangle" ? 0.5 : 0.75;
        snd.play("bossthud", vol * (0.5 + 0.5 * heavy), 0, mv === "hover" ? 0.85 : 1); s.feel.addTrauma((this.k.mid ? 0.3 : 0.5) * (0.4 + 0.6 * heavy)); if (s.feel.rumble) s.feel.rumble(0.8 * heavy, 0.5, 260);
        slam(heavy);
      }
      if (mv === "hover" && tick && e < HIT) {   // 추진기 바람 먼지·불꽃
        _v.set(P.x + (Math.random() - 0.5) * R, gy + 0.6, P.z + (Math.random() - 0.5) * R); fx.dust(_v, 1, clamp(R * 0.45, 1.2, 4.5), clamp(R * 0.9, 3, 9), this.dustC, 1.4);
        if (this.obj && Math.random() < 0.6) { _w.set(P.x + (Math.random() - 0.5) * R * 0.8, this.obj.position.y + 0.5, P.z + (Math.random() - 0.5) * R * 0.8); fx.flame(_w, clamp(R * 0.12, 0.4, 1.4), 0.4, 0.2); }
      }
      if (mv === "dangle" && tick && e < HIT && this.obj) { _w.set(this.obj.position.x, this.obj.position.y + this.H * 0.4, this.obj.position.z); fx.dust(_w, 1, clamp(R * 0.2, 0.6, 2), 0.6, 0x8a8a90, 0.9); }
      if (ev.hit && tick && e < 0.9) ringDust(1, clamp(R * 0.4, 1, 4), 2, R * 1.1);
    } else if (mv === "burrow") {
      if (tick && e < 0.86) {
        ringDust(Math.round(2 * K) + 1, clamp(R * 0.42, 1.2, 4.5), clamp(R * 0.6, 3, 9), R * 0.75);
        if (Math.random() < 0.7) { _v.set(P.x + (Math.random() - 0.5) * R, gy + 0.6, P.z + (Math.random() - 0.5) * R); fx.debrisBurst(_v, 0x5e554a, Math.round(3 * K) + 1, clamp(R * 1.2, 8, 18), clamp(R * 0.06, 0.25, 0.7)); }
        s.feel.addTrauma(0.035);
      }
      if (!ev.hit && e >= 0.8) { ev.hit = true; snd.play("bossthud", 0.9 * vol); s.feel.addTrauma(this.k.mid ? 0.25 : 0.4); if (s.feel.rumble) s.feel.rumble(0.7, 0.5, 240); _v.set(P.x, gy + 0.5, P.z); fx.ring(_v, this.dustC, R * 2, 0.7); ringDust(Math.round(10 * K) + 2, clamp(R * 0.5, 1.2, 5), clamp(R * 0.8, 3, 10), R); ev.ring2 = 0.2; ev.rubble = 0.6; }
    } else if (mv === "descend") {
      // 구름을 뚫고 내려온다: 선체 둘레에 옅은 구름 덩이
      if (tick && e < 0.7 && this.obj) {
        const o = this.obj.position;
        for (let i = 0; i < Math.round(2 * K) + 1; i++) { const an = Math.random() * 6.283; _v.set(o.x + Math.cos(an) * R * 0.9, o.y + (Math.random() - 0.2) * this.H * 0.5, o.z + Math.sin(an) * R * 0.9); fx.dust(_v, 1, clamp(R * 0.55, 2, 7), 1.5, 0xb9c2cc, 1.6); }
      }
      if (!ev.hit && e >= 0.82) {
        ev.hit = true; snd.play("bossthud", 0.7 * vol, 0, 0.85); s.feel.addTrauma(this.k.mid ? 0.15 : 0.25);
        if (this.alt < 70) ringDust(Math.round(10 * K) + 2, clamp(R * 0.45, 1.2, 4.5), clamp(R * 0.8, 3, 10), R * 0.9);   // 내리누르는 바람에 바닥 먼지
      }
    } else if (mv === "flyin" || mv === "vtol" || mv === "morph") {
      if (tick && e < 0.85 && this.obj) {   // 날개 끝 구름 + 엔진 불꽃
        const o = this.obj.position; _v.set(o.x, o.y, o.z).addScaledVector(this.back, R * 0.6); fx.dust(_v, 1, clamp(R * 0.3, 0.8, 3), 0.8, 0xaab2bc, 0.9);
        if (Math.random() < 0.5) { _w.copy(_v).addScaledVector(this.back, R * 0.3); fx.flame(_w, clamp(R * 0.1, 0.3, 1.2), 0.35, 0.2); }
      }
      if (!ev.hit && e >= 0.8) { ev.hit = true; snd.play("bossthud", 0.55 * vol, 0, 1.15); s.feel.addTrauma(this.k.mid ? 0.12 : 0.2); if (this.alt < 40) ringDust(Math.round(8 * K) + 2, clamp(R * 0.4, 1, 4), clamp(R * 0.8, 3, 9), R); }
    }
  }

  // 컷 카메라 (session.js debugCam): mix 0 = 조종사 시점 · 1 = 보스 앞. push 0~1 = 컷 진행.
  // 구도는 정지감 있게: 아주 천천히 돌며 살짝 다가선다 (이징; 끝에서 맞춘 구도 그대로). 등장 동작은 조금만 따라 본다
  cam(mix, push) {
    this._ready();
    const dt = clamp(this.k.t - this.tPrev, 0, 0.1); this.tPrev = this.k.t;
    if (this.style !== "none" && dt > 0 && this.rdy) { this.chk -= dt; if (this.chk <= 0 && !this.applied) { this.chk = 0.25; this._adapt(); } this._glide(dt); }
    const still = settings.fx && settings.fx.reduceMotion, o = this.off, w = this.w;
    const t = still ? 0 : sm(push);
    const f = still ? 0 : this.style === "flyin" ? 0.1 : this.style === "burrow" ? 0.12 : 0.26;
    const ang = this.side * 0.2 * (t - 0.4), zm = 1 + 0.07 * (1 - t), ca = Math.cos(ang), sa = Math.sin(ang);
    const lx = this.look.x + o.x * f, ly = this.look.y + o.y * f, lz = this.look.z + o.z * f;
    const ox = this.camOff.x - this.lookOff.x, oy = this.camOff.y - this.lookOff.y, oz = this.camOff.z - this.lookOff.z;
    const x = lx + (ox * ca + oz * sa) * zm, z = lz + (-ox * sa + oz * ca) * zm;
    const y = Math.max(ly + oy * zm, w.h(x, z, ly) + 2.4);
    return { pos: [x, y, z], look: [lx, ly, lz], fov: this.fov + 3 * (1 - t), mix };
  }

  end() { this.pre(); this._unlisten(); this._dropExtras(); }
}
