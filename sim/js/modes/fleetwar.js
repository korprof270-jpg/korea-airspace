// 함대전 전투 (게임 모드 "fleetwar") — 성계도(fleetwarcore.js)의 전선 하나를 실시간으로 치른다. cfg.fw = { p, atk, mine: [{ id, k, s, hk, dk }], theirs: [...], plat: [내 포대, 상대 포대], style }
//  · 우주 전장(전용 맵 fw_space): 양쪽 함대(초계함 … 기함 · 방어 포대, ★ 단계만큼 크고 세다)가 전열을 이루어 포격전. 내 드론은 그 사이를 날며 싸운다
//  · 화면에 뜨는 함선은 품질 단계마다 한계가 있고(높음 12 · 보통 9 · 낮음 6척/편), 넘는 함선은 예비로 남아 빈자리가 나면 뛰어든다
//  · 함대 명령 네 가지: 집중(조준한 적함을 모두가 노린다) · 돌격(붙어서 싸운다: 화력↑ 피해↑) · 교전(기본) · 방어(물러나 버틴다: 피해↓)
//    화면 아래 가운데 단추 또는 [T][Y][U][O]
//  · 끝: 한쪽 함선이 모두 가라앉으면 끝. 5분이 지나면 남은 전력으로 판정. 승패와 남은 함선이 성계도 정산(FW.finishRound)으로 돌아간다
//  · 그리기: 선체는 종류마다 InstancedMesh(재질 4개) — 함선 수와 상관없이 그리기 호출이 늘지 않는다. 포탄·광선은 풀을 돌려 쓴다
//  · 번쩍임 없음: 폭발은 그 자리의 빛만, 화면 전체 섬광·슬로모션·점멸은 쓰지 않는다
import * as THREE from "../../vendor/three.module.min.js";
import { registerMode } from "../session.js";
import { CombatMode } from "./combatmode.js";
import { drawCombatHud } from "../combathud.js";
import { TEAM_CSS } from "../combat.js";
import { MAPS } from "../maps/index.js";
import { fleetMats, turretGeos, allyShip, eiaShip, ailShip } from "../fleetmodels.js";
import { toonMat } from "../toon.js";
import * as FW from "../fleetwarcore.js";

const V3 = THREE.Vector3, PI = Math.PI;
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _s = new V3(), _e = new THREE.Euler(), _col = new THREE.Color();
const UP = new V3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ── 전용 맵: 별·지구·보랏빛 행성이 걸린 빈 우주. 바닥은 보이지 않는다(낮게 내려가면 밀어 올린다) ──
const MID = 320;   // 전장 가운데 고도
const SPACE = {
  id: "fw_space", name: "성계 전장", desc: "", size: 640, ceiling: 620, seed: 733,
  env: {
    stars: true, cloud: 0, noWind: true, noShadow: true,
    sky: { top: 0x000004, horizon: 0x03040c, bottom: 0x000000 }, sunDir: [-0.6, 0.55, -0.58], sunColor: 0xfff4e4, sun: 3.5, sunDisc: 2.4,
    hemi: 0.85, hemiSky: 0x9fb8ff, hemiGround: 0x4a6aa0, toon: { sun: 0.66, fill: 0.3 },
    fog: { color: 0x05070f, near: 900, far: 3600 }, exposure: 1.0, glow: 2.0, bloom: { strength: 0.34, radius: 0.5, threshold: 0.92 }, look: { scatter: 0.06, shafts: 0.08 },
  },
  spawn: { pos: [-260, MID, 0], yaw: -90 },
  thumb: { pos: [-200, MID + 40, 200], look: [0, MID, 0] },
  combat: { blue: [-240, 0], red: [240, 0] },
  build(w) {
    w.col.setTerrain(() => 0);
    // 떠다니는 바위: 전장 가운데 띠에 드문드문 (엄폐 · 거리감)
    const r = w.rand;
    for (let i = 0; i < 16; i++) {
      const x = (r() * 2 - 1) * 150, z = (r() * 2 - 1) * 420, y = MID + (r() * 2 - 1) * 150, s = 7 + r() * r() * 22;
      w.blob(x, y, z, s * (0.8 + r() * 0.5), s * (0.6 + r() * 0.4), s * (0.8 + r() * 0.5), [0x6f675c, 0x5a5560, 0x7a6e60][i % 3], { mat: "std:rock", grad: [0.6, 1.1] });
    }
  },
};
MAPS[SPACE.id] = SPACE;

// ── 함선 제원은 fleetwarcore.js (SHIPS · PLAT) ──
const SPEC = { ...FW.SHIPS, pl: FW.PLAT };
const STAR_SC = [1, 1, 1.12, 1.26];
const TIER = { low: { cap: 6, shot: 90, deco: 14, bot: [2, 3] }, med: { cap: 9, shot: 170, deco: 30, bot: [3, 4] }, high: { cap: 12, shot: 280, deco: 54, bot: [4, 6] } };
const SHOT_V = 300, TIME_LIMIT = 300;
const TCOL = { ally: 0x7fd0ff, eia: 0xff6a4a, ail: 0xd070ff };
const ORDERS = { focus: "집중", charge: "돌격", engage: "교전", hold: "방어" };
const OK = { charge: { rng: 0.5, out: 1.2, inn: 1.25, spd: 1.3 }, engage: { rng: 0.82, out: 1, inn: 1, spd: 1 }, hold: { rng: 1, out: 0.9, inn: 0.7, spd: 0.9 } };
const DIFF_K = { easy: 0.8, normal: 1, hard: 1.2 };
const S_heal = (sh) => sh.S.heal > 0;
const NAMES = { ally: "연합", eia: "기계 함대", ail: "에일" };

// ── 하늘: 싸우는 행성(빛깔 = 성계도의 그 행성)이 발아래를 채우고, 사방에 별. 가벼운 셰이더 하나 ──
function buildSky(w, hue) {
  const sun = w.sunDir.clone(), list = [], R = 2300;
  const base = new THREE.Color().setHSL(hue / 360, 0.55, 0.42), dark = new THREE.Color().setHSL(((hue + 25) % 360) / 360, 0.5, 0.2), lite = new THREE.Color().setHSL(((hue + 340) % 360) / 360, 0.45, 0.7);
  const pm = new THREE.ShaderMaterial({
    fog: false, uniforms: { sunDir: { value: sun }, cA: { value: base }, cB: { value: dark }, cC: { value: lite } },
    vertexShader: `varying vec3 vN; varying vec3 vL; varying vec3 vW; void main(){ vL = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vL; varying vec3 vW; uniform vec3 sunDir, cA, cB, cC;
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float n = n3(vL * 5.0) * 0.6 + n3(vL * 13.0 + 3.0) * 0.4;
        float band = 0.5 + 0.5 * sin(vL.y * 14.0 + n * 5.0);
        vec3 c = mix(cB, cA, smoothstep(0.35, 0.6, n));
        c = mix(c, cC, smoothstep(0.62, 0.8, n * 0.6 + band * 0.4) * 0.6);
        float l = dot(normalize(vN), sunDir), k = l > 0.3 ? 1.0 : l > 0.05 ? 0.72 : l > -0.1 ? 0.36 : 0.07;
        vec3 v = normalize(cameraPosition - vW);
        float f = 1.0 - max(dot(normalize(vN), v), 0.0);
        vec3 col = c * k + mix(cC, vec3(0.6, 0.8, 1.0), 0.5) * pow(f, 3.0) * 0.55 * smoothstep(-0.2, 0.3, l);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 40), pm);
  planet.position.set(0.1, -0.74, 0.66).normalize().multiplyScalar(2900); planet.rotation.z = 0.3;
  list.push(planet);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(((hue + 180) % 360) / 360, 0.15, 0.42), fog: false }));
  moon.position.set(-0.7, 0.32, -0.6).normalize().multiplyScalar(3000);
  list.push(moon);
  // 별: 하늘 굽기는 위쪽 반구만 별을 그리므로 아래·옆을 채운다 (고정된 점 — 반짝이지 않는다)
  const N = 1500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), c = new THREE.Color();
  let sd = 9781; const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < N; i++) {
    const uu = r() * 2 - 1, a = r() * PI * 2, q = Math.sqrt(1 - uu * uu), RR = 3600;
    pos[i * 3] = Math.cos(a) * q * RR; pos[i * 3 + 1] = uu * RR; pos[i * 3 + 2] = Math.sin(a) * q * RR;
    c.setHSL(r() < 0.2 ? 0.08 : r() < 0.4 ? 0.75 : 0.6, 0.5, 0.25 + r() * r() * 0.6); col.set([c.r, c.g, c.b], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); sg.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
  stars.renderOrder = -5; list.push(stars);
  for (const m of list) { m.frustumCulled = false; w.scene.add(m); }
  return { planet, dispose() { for (const m of list) { w.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } } };
}

// 인스턴스용 효과 재질: fleetmodels 의 효과 셰이더에 인스턴스 행렬만 끼운다
function instFx(mat) {
  const m = mat.clone();
  m.vertexShader = m.vertexShader.replace("modelViewMatrix * vec4(", "modelViewMatrix * instanceMatrix * vec4(");
  return m;
}
// 방어 포대: 팔각 몸통 + 고리 + 포신 넷 (한 덩어리, 정점 색)
function platformGeo(style) {
  const P = style === "ally" ? [0xdfe5ee, 0x2f6fb0, 0x8d97a8] : style === "eia" ? [0x3a404c, 0xff2a3a, 0x23272f] : [0x6a3480, 0xd070ff, 0x41205a];
  const parts = [], put = (g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, "YXZ")), new V3(1, 1, 1))); parts.push([g, new THREE.Color(c)]); };
  put(new THREE.CylinderGeometry(9, 11, 7, 8), P[0]);
  put(new THREE.CylinderGeometry(5, 7, 5, 8), P[2], 0, 6);
  put(new THREE.CylinderGeometry(6.5, 3, 6, 8), P[2], 0, -6.5);
  put(new THREE.TorusGeometry(15, 0.9, 6, 20), P[1], 0, 0, 0, PI / 2);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2; put(new THREE.BoxGeometry(1.2, 1.2, 12), P[2], Math.sin(a) * 12, 1.5, Math.cos(a) * 12, 0, a); }
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; put(new THREE.BoxGeometry(1, 1, 8), P[0], Math.sin(a) * 12, 0, Math.cos(a) * 12, 0, a); }
  let n = 0; for (const [g] of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const [g, c] of parts) { const k = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); for (let i = 0; i < k; i++) col.set([c.r, c.g, c.b], (o + i) * 3); o += k; g.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

// ── 함대 전투 모의 ──
class Armada {
  constructor(mode, fw) {
    this.mode = mode; this.s = mode.s; this.c = mode.combat; this.w = this.s.world; this.fx = this.s.fx;
    const q = this.s.game.q === "ultra" ? "high" : this.s.game.q || "med";
    this.T = TIER[q] || TIER.med; this.q = q;
    this.style = ["ally", fw.style === "ail" ? "ail" : "eia"];
    this.dk = DIFF_K[fw.diff] || 1;
    this.mats = fleetMats();
    this.fxMat = instFx(this.mats.fx);
    this.platMat = toonMat({ color: 0xffffff, vertexColors: true, spec: 0.4, shine: 60 });
    this.ships = []; this.t = 0;
    this.order = ["engage", "engage"]; this.focus = [null, null]; this.focusT = [0, 0]; this.focusCD = 0;
    const big1st = (L) => L.slice().sort((a, b) => SPEC[b.k].pw * b.s - SPEC[a.k].pw * a.s);
    this.reserve = [big1st(fw.mine), big1st(fw.theirs)];   // 아직 뜨지 않은 함선 (큰 것부터)
    this.lost = [0, 0];
    this.plat = [fw.plat[0] | 0, fw.plat[1] | 0];
    this.arriveT = [3, 3];
    this.batches = {};
    const scene = this.w.scene;
    // 선체 묶음: (편, 크기)마다 InstancedMesh 넷 + 포탑 둘
    for (const side of [0, 1]) for (const big of [false, true]) {
      const st = this.style[side], model = (st === "ally" ? allyShip : st === "eia" ? eiaShip : ailShip)(big, this.mats, 3 + side * 10 + (big ? 1 : 0));
      const ud = model.userData, cap = big ? this.T.cap : this.T.cap + 2, meshes = [];
      ud.coneGeo.dispose(); ud.coneMat.dispose();   // 탐조등 원뿔은 쓰지 않는다
      for (const key of ["metal", "matte", "glow", "fx"]) {
        const src = ud.meshes[key]; if (!src) continue;
        const im = new THREE.InstancedMesh(src.geometry, key === "fx" ? this.fxMat : this.mats[key], cap);
        im.frustumCulled = false; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (key === "fx") im.renderOrder = 3;
        for (let i = 0; i < cap; i++) im.setMatrixAt(i, ZERO);
        scene.add(im); meshes.push(im);
        if (key === "fx") src.material.dispose();
      }
      const tg = turretGeos(st), TN = ud.turrets.length;
      const tb = new THREE.InstancedMesh(tg.body, this.mats.metal, cap * TN), tr = new THREE.InstancedMesh(tg.barrel, this.mats.matte, cap * TN);
      for (const im of [tb, tr]) { im.frustumCulled = false; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < cap * TN; i++) im.setMatrixAt(i, ZERO); scene.add(im); }
      const tl = ud.turrets.map((t) => { _q.setFromAxisAngle(UP, t.rest); if (t.under) _q.multiply(_q2.setFromAxisAngle(new V3(0, 0, 1), PI)); return { body: new THREE.Matrix4().compose(t.p, _q, _s.setScalar(t.s)).clone(), barrel: new THREE.Matrix4().compose(_a.set(0, 0.95, -0.9).multiplyScalar(t.s).applyQuaternion(_q).add(t.p), _q, _s.setScalar(t.s)).clone() }; });
      this.batches[side + (big ? "b" : "s")] = { used: new Set(), meshes, tb, tr, tl, TN, cap, free: Array.from({ length: cap }, (_, i) => cap - 1 - i), L: ud.L, W: ud.W, H: ud.H, boxes: ud.boxes, geos: [tg.body, tg.barrel] };
    }
    for (const side of [0, 1]) {
      if (!this.plat[side]) continue;
      const geo = platformGeo(this.style[side]), im = new THREE.InstancedMesh(geo, this.platMat, 4);
      im.frustumCulled = false; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 4; i++) im.setMatrixAt(i, ZERO); scene.add(im);
      this.batches[side + "p"] = { used: new Set(), meshes: [im], cap: 4, free: [3, 2, 1, 0], L: 30, W: 30, H: 18, boxes: [[0, 0, 0, 10, 8, 10]], geos: [geo] };
    }
    // 포탄: 가늘고 긴 가산 상자 인스턴스
    const sg = new THREE.BoxGeometry(1, 1, 1); sg.translate(0, 0, 0.5);
    this.shotM = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), this.T.shot);
    this.shotM.frustumCulled = false; this.shotM.count = 0; this.shotM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shotM.renderOrder = 20; scene.add(this.shotM);
    this.shots = []; for (let i = 0; i < this.T.shot; i++) this.shots.push({ on: false, delay: 0, t: 0, T: 1, from: new V3(), to: new V3(), q: new THREE.Quaternion(), col: new THREE.Color(), w: 1, len: 10, tgt: null, src: null, dmg: 0, hit: true });
    this.shotI = 0;
    // 주포 광선: 미리 만든 가산 원통 (부드럽게 켜졌다 꺼진다)
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); this.beamGeo.rotateX(PI / 2); this.beamGeo.translate(0, 0, 0.5);
    this.beams = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 21; scene.add(m);
      this.beams.push({ m, on: false, t: 0, src: null, tgt: null, done: false });
    }
    // 멀리 뒤엉킨 함재기 떼 (장식): 편마다 인스턴스 하나
    this.deco = [];
    const dg = new THREE.ConeGeometry(0.7, 3.2, 4); dg.rotateX(-PI / 2);
    for (const side of [0, 1]) {
      const n = this.T.deco, im = new THREE.InstancedMesh(dg, new THREE.MeshBasicMaterial({ color: new THREE.Color(TCOL[this.style[side]]).multiplyScalar(1.5), fog: false }), n);
      im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im);
      const list = []; for (let i = 0; i < n; i++) list.push({ c: new V3(rnd(-170, 170), MID + rnd(-110, 110), rnd(-330, 330)), R: rnd(40, 110), ph: rnd(0, 6.28), sp: rnd(0.25, 0.5) * (Math.random() < 0.5 ? -1 : 1), tilt: rnd(-0.6, 0.6), k: rnd(1.3, 2.4) });
      this.deco.push({ im, list });
    }
    this.decoGeo = dg; this.shotGeo = sg;
    this.flakT = 2; this.cmdT = 5; this.sepT = 0;
    // 처음 배치: 포대 → 큰 함선부터
    for (const side of [0, 1]) for (let i = 0; i < this.plat[side]; i++) this._spawn(side, "pl", false, i);
    for (const side of [0, 1]) { let n = 0; while (this.reserve[side].length && n < this.T.cap && this._spawn(side, this.reserve[side][0].k, false, n, this.reserve[side][0])) { this.reserve[side].shift(); n++; } }
  }

  _slot(side, type, i) {
    const sg = side ? 1 : -1, row = i % 3, colI = Math.floor(i / 3), lat = (colI % 2 ? 1 : -1) * Math.ceil(colI / 2) * 150 + (row - 1) * 46;
    if (type === "pl") return new V3(sg * 360, MID + (i - 1) * 90, (i - 1) * 170);
    return new V3(sg * (200 + row * 62 + (SPEC[type].big ? 50 : SPEC[type].pw <= 1 ? -36 : 0)), MID + (row - 1) * 84 + (colI % 2 ? 22 : -22), clamp(lat, -400, 400));
  }
  // 함선 하나 띄우기. warp: 전장 뒤쪽에서 뛰어든다
  _spawn(side, type, warp, slotI, unit) {
    const S = SPEC[type], bk = side + (type === "pl" ? "p" : S.big ? "b" : "s"), B = this.batches[bk];
    if (!B || !B.free.length) return null;
    const idx = B.free.pop(), sg = side ? 1 : -1, st = this.style[side];
    B.used.add(idx); this._count(B);
    const i = slotI ?? this.ships.filter((x) => x.side === side && x.type !== "pl").length;
    const home = this._slot(side, type, i), node = new THREE.Object3D();
    this.w.scene.add(node);
    const star = unit ? unit.s : 1, hp = S.hp * (unit ? FW.STAR_HP[star] * unit.hk : 1) * (side ? this.dk : 1);
    const actor = this.c.addProp(node, { name: `${NAMES[st]} ${S.name}${star > 1 ? " " + "★".repeat(star) : ""}`, team: side, radius: (type === "pl" ? 15 * S.sc : B.L * S.sc * STAR_SC[star] * 0.36), hp, maxHp: hp, static: true, targetable: !!side, flagship: true, armor: 1 });
    actor.ai = { lastHit: null, lastHitT: 0 };
    const sc = S.sc * STAR_SC[star], hi = this.q === "high";
    const boxes = type === "pl" ? B.boxes : hi ? B.boxes.slice(0, S.big ? 6 : 2) : [[0, 0, 0, B.W * 0.42, B.H * 0.32, B.L * 0.44]];
    const cols = this.w.rider(node, boxes.map((b) => [b[0], b[1], b[2], b[3] * sc, b[4] * sc, b[5] * sc]), side ? "enemy" : "mover");
    for (const cc of cols) cc.owner = actor;
    actor.colliders = cols;
    const sh = { side, type, S, B, idx, sg, actor, unit: unit || null, dk: unit ? FW.STAR_DMG[star] * unit.dk : 1, healT: 1, node, home, pos: home.clone(), vel: new V3(), yaw: side ? PI / 2 : -PI / 2, roll: 0, pitch: 0, tgt: null, tgtT: rnd(0, 1), cool: rnd(1, 3), beamT: rnd(6, 12), orb: Math.random() < 0.5 ? 1 : -1,
      alive: true, slotI: i, deadT: 0, warpT: warp ? 1.1 : 0, sc, R: (type === "pl" ? 16 * sc : B.L * sc * 0.5), smokeT: 0, bob: rnd(0, 6.28), lastHp: hp };
    if (warp) { sh.pos.x = sg * 560; sh.vel.set(-sg * 60, 0, 0); this.fx.ring(sh.pos, TCOL[st], 30 * sc + 14, 0.8); }
    actor.fwShip = sh;
    this.ships.push(sh);
    this._place(sh);
    return sh;
  }
  _place(sh) {
    const B = sh.B, k = sh.deadT > 0 ? Math.max(0.001, 1 - Math.max(0, sh.deadT - 3.2) / 0.8) : 1, wz = sh.warpT > 0 ? 1 + sh.warpT * 2.2 : 1;
    _e.set(sh.pitch, sh.yaw, sh.roll, "YXZ"); _q.setFromEuler(_e);
    _m.compose(sh.pos, _q, _s.set(sh.sc * k, sh.sc * k, sh.sc * k * wz));
    for (const im of B.meshes) im.setMatrixAt(sh.idx, _m);
    if (B.TN) for (let i = 0; i < B.TN; i++) { B.tb.setMatrixAt(sh.idx * B.TN + i, _m2.multiplyMatrices(_m, B.tl[i].body)); B.tr.setMatrixAt(sh.idx * B.TN + i, _m2.multiplyMatrices(_m, B.tl[i].barrel)); }
    B.dirty = true;
    sh.node.position.copy(sh.pos); sh.node.quaternion.copy(_q);
    sh.actor.pos.copy(sh.pos); sh.actor.vel.copy(sh.vel);
  }
  _hide(sh) {
    const B = sh.B;
    for (const im of B.meshes) im.setMatrixAt(sh.idx, ZERO);
    if (B.TN) for (let i = 0; i < B.TN; i++) { B.tb.setMatrixAt(sh.idx * B.TN + i, ZERO); B.tr.setMatrixAt(sh.idx * B.TN + i, ZERO); }
    B.dirty = true; B.free.push(sh.idx); B.free.sort((a, b) => b - a); B.used.delete(sh.idx); this._count(B);
  }
  // 그릴 인스턴스 수 = 쓰는 칸 가운데 가장 큰 번호 + 1 (빈 칸까지 그리지 않는다)
  _count(B) { let n = 0; for (const i of B.used) if (i + 1 > n) n = i + 1; for (const im of B.meshes) im.count = n; if (B.TN) { B.tb.count = n * B.TN; B.tr.count = n * B.TN; } }

  alive(side, movingOnly = false) { let n = 0; for (const sh of this.ships) if (sh.alive && sh.side === side && !(movingOnly && sh.type === "pl")) n++; return n; }
  // 남은 함선 (예비 포함): 성계도로 돌아갈 수
  survivors(side) { const f = this.reserve[side].map((u) => u.id); for (const sh of this.ships) if (sh.alive && sh.side === side && sh.unit) f.push(sh.unit.id); return f; }
  platsLeft(side) { let n = 0; for (const sh of this.ships) if (sh.alive && sh.side === side && sh.type === "pl") n++; return n; }
  strength(side) { let p = this.reserve[side].reduce((a, u) => a + SPEC[u.k].pw * u.s, 0); for (const sh of this.ships) if (sh.alive && sh.side === side) p += sh.S.pw * (sh.unit ? sh.unit.s : 1) * (0.35 + 0.65 * sh.actor.hp / sh.actor.maxHp); return p; }
  total(side) { return this.reserve[side].length + this.alive(side); }

  setOrder(side, o) { if (OK[o]) this.order[side] = o; }
  setFocus(side, sh, dur = 22) { if (!sh || !sh.alive || sh.side === side) return false; this.focus[side] = sh; this.focusT[side] = dur; return true; }

  _pick(sh) {
    const f = this.focus[sh.side];
    if (f && f.alive && (sh.type !== "pl" || f.pos.distanceTo(sh.pos) < sh.S.rng * 1.2)) return f;
    let best = null, bs = 1e9;
    for (const o of this.ships) {
      if (!o.alive || o.side === sh.side || o.warpT > 0) continue;
      let d = o.pos.distanceTo(sh.pos);
      if (o === sh.tgt) d *= 0.75;
      if (o.type === "pl") d *= 1.25;
      if (d < bs) { bs = d; best = o; }
    }
    return best;
  }

  update(dt, live) {
    this.t += dt;
    this.mats.fx.uniforms.uT.value = this.t; this.fxMat.uniforms.uT.value = this.t;
    const me = this.c.player;
    for (const side of [0, 1]) if (this.focusT[side] > 0 && ((this.focusT[side] -= dt) <= 0 || !this.focus[side] || !this.focus[side].alive)) { this.focus[side] = null; this.focusT[side] = 0; }
    if (this.focusCD > 0) this.focusCD -= dt;
    if (live) { this._command(dt); this._reinforce(dt); }
    for (const sh of this.ships) {
      if (!sh.alive) { if (sh.deadT > 0) this._dying(sh, dt); continue; }
      if (sh.actor.hp <= 0 || !sh.actor.alive) { this._sink(sh); continue; }
      this._move(sh, dt, live);
      if (live && sh.warpT <= 0) { this._fire(sh, dt, me); if (S_heal(sh) && (sh.healT -= dt) <= 0) { sh.healT = 1; this._heal(sh); } }
      // 크게 상한 함선: 연기
      if (sh.actor.hp < sh.actor.maxHp * 0.45 && (sh.smokeT -= dt) <= 0) { sh.smokeT = this.q === "low" ? 0.9 : 0.45; if (sh.pos.distanceToSquared(this.s.camera.position) < 500 * 500) this.fx.smoke(_a.set(rnd(-0.3, 0.3) * sh.R, rnd(0, 4), rnd(-0.6, 0.6) * sh.R).applyAxisAngle(UP, sh.yaw).add(sh.pos), 2.5 + sh.sc * 4, 2.2, 0.1, 1.5); }
      this._place(sh);
    }
    if ((this.sepT -= dt) <= 0) { this.sepT = 0.25; this._separate(); }
    for (const k in this.batches) { const B = this.batches[k]; if (!B.dirty) continue; B.dirty = false; for (const im of B.meshes) im.instanceMatrix.needsUpdate = true; if (B.TN) { B.tb.instanceMatrix.needsUpdate = true; B.tr.instanceMatrix.needsUpdate = true; } }
    this._shots(dt, live);
    this._beams(dt);
    this._deco(dt);
    if (live) this._flak(dt, me);
  }

  // 적 지휘: 전력 비에 따라 돌격·교전·방어, 가끔 우리 함선 하나를 집중
  _command(dt) {
    if ((this.cmdT -= dt) > 0) return;
    this.cmdT = rnd(6, 9);
    const r = this.strength(1) / Math.max(1, this.strength(0));
    this.order[1] = r > 1.25 ? "charge" : r < 0.7 && this.plat[1] ? "hold" : "engage";
    if (!this.focus[1] && Math.random() < 0.45) {
      let best = null, bs = 2;
      for (const sh of this.ships) if (sh.alive && sh.side === 0) { const k = sh.actor.hp / sh.actor.maxHp + (sh.type === "pl" ? 0.5 : 0); if (k < bs) { bs = k; best = sh; } }
      if (best) this.setFocus(1, best, 14);
    }
  }
  // 예비 함선: 빈자리가 나면 뒤에서 뛰어든다
  _reinforce(dt) {
    for (const side of [0, 1]) {
      if (!this.reserve[side].length || this.alive(side, true) >= this.T.cap) { this.arriveT[side] = Math.min(this.arriveT[side], 2.5); continue; }
      if ((this.arriveT[side] -= dt) > 0) continue;
      this.arriveT[side] = 4;
      const u = this.reserve[side].find((x) => this.batches[side + (SPEC[x.k].big ? "b" : "s")].free.length);
      if (!u) continue;
      // 가라앉은 함선이 쓰던 자리 가운데 빈 곳
      const used = new Set(this.ships.filter((x) => x.alive && x.side === side && x.type !== "pl").map((x) => x.slotI));
      let si = 0; while (used.has(si)) si++;
      const sh = this._spawn(side, u.k, true, si, u);
      if (sh) { this.reserve[side].splice(this.reserve[side].indexOf(u), 1); if (side === 0) this.mode.note("증원 도착", "#7fd0ff"); }
    }
  }

  _move(sh, dt, live) {
    const S = sh.S;
    if (sh.warpT > 0) { sh.warpT -= dt; sh.pos.addScaledVector(sh.vel, dt); sh.vel.multiplyScalar(1 - dt * 1.6); return; }
    if (sh.type === "pl") { sh.yaw += dt * 0.12; return; }
    const O = OK[this.order[sh.side]];
    if (live && (sh.tgtT -= dt) <= 0) { sh.tgtT = rnd(1.4, 2.6); sh.tgt = this._pick(sh); }
    const t = sh.tgt && sh.tgt.alive ? sh.tgt : null, goal = _a;
    if (!t || !live) goal.copy(sh.home);
    else if (this.order[sh.side] === "hold") { goal.copy(sh.home); goal.x += sh.sg * 60; }
    else {
      // 표적에서 내 쪽으로 사거리만큼 떨어진 자리 + 옆으로 흐르는 궤도
      _b.copy(sh.pos).sub(t.pos); _b.y *= 0.3; const d = _b.length() || 1; _b.multiplyScalar(1 / d);
      _c.crossVectors(_b, UP).normalize();
      goal.copy(t.pos).addScaledVector(_b, S.rng * O.rng).addScaledVector(_c, sh.orb * 55);
      goal.y = sh.home.y + (t.pos.y - MID) * 0.35;
      if (Math.abs(goal.z) > 420) sh.orb = -Math.sign(goal.z);
    }
    goal.y += Math.sin(this.t * 0.3 + sh.bob) * 3;
    goal.x = clamp(goal.x, -520, 520); goal.z = clamp(goal.z, -480, 480); goal.y = clamp(goal.y, 150, 520);
    _b.copy(goal).sub(sh.pos); const d = _b.length(), vmax = S.spd * O.spd;
    _b.multiplyScalar(vmax / Math.max(d, 30));
    sh.vel.lerp(_b, Math.min(1, dt * 0.55));
    sh.pos.addScaledVector(sh.vel, dt);
    // 뱃머리: 움직일 때는 진행 방향, 멈춰 싸울 때는 표적에 옆구리
    const sp = Math.hypot(sh.vel.x, sh.vel.z);
    let want = sh.yaw;
    if (sp > S.spd * 0.45 || !t) { if (sp > 0.5) want = Math.atan2(-sh.vel.x, -sh.vel.z); }
    else { const a = Math.atan2(-(t.pos.x - sh.pos.x), -(t.pos.z - sh.pos.z)); want = Math.abs(wrap(a + PI / 2 - sh.yaw)) < Math.abs(wrap(a - PI / 2 - sh.yaw)) ? a + PI / 2 : a - PI / 2; }
    const dy = wrap(want - sh.yaw), st = clamp(dy, -S.turn * dt, S.turn * dt);
    sh.yaw += st;
    sh.roll += (clamp(-dy * 0.5, -0.16, 0.16) - sh.roll) * Math.min(1, dt * 0.9);
    sh.pitch += (clamp(sh.vel.y * 0.02, -0.08, 0.08) - sh.pitch) * Math.min(1, dt * 0.8);
  }
  // 수리함: 1초마다 가장 많이 상한 아군 함선을 고친다
  _heal(sh) {
    let best = null, bk = 0.98;
    for (const o of this.ships) if (o.alive && o.side === sh.side && o.type !== "pl") { const k = o.actor.hp / o.actor.maxHp; if (k < bk) { bk = k; best = o; } }
    if (best) best.actor.hp = Math.min(best.actor.maxHp, best.actor.hp + sh.S.heal * (sh.unit ? sh.unit.s : 1));
  }
  // 겹친 함선은 서로 밀어낸다
  _separate() {
    const L = this.ships;
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (!a.alive || a.warpT > 0) continue;
      for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (!b.alive || b.warpT > 0) continue;
        _a.copy(a.pos).sub(b.pos); _a.y *= 2; const d = _a.length(), need = (a.R + b.R) * 0.8;
        if (d >= need || d < 0.01) continue;
        _a.multiplyScalar((need - d) / d * 0.5); _a.y *= 0.5;
        if (a.type !== "pl") a.vel.addScaledVector(_a, 0.35); if (b.type !== "pl") b.vel.addScaledVector(_a, -0.35);
      } }
  }

  _hullPoint(sh, out) { return out.set(rnd(-0.3, 0.3) * sh.B.W * sh.sc, rnd(-0.2, 0.3) * sh.B.H * sh.sc, rnd(-0.4, 0.4) * sh.B.L * sh.sc).applyAxisAngle(UP, sh.yaw).add(sh.pos); }
  _shot(src, tgt, from, to, col, w, len, dmg, delay, hit) {
    const s = this.shots[this.shotI]; this.shotI = (this.shotI + 1) % this.shots.length;
    s.on = true; s.delay = delay; s.t = 0; s.from.copy(from); s.to.copy(to); s.T = Math.max(0.08, from.distanceTo(to) / SHOT_V);
    _m.lookAt(to, from, UP); s.q.setFromRotationMatrix(_m);
    s.col.set(col); s.w = w; s.len = len; s.tgt = tgt; s.src = src; s.dmg = dmg; s.hit = hit;
  }
  _fire(sh, dt, me) {
    const S = sh.S, O = OK[this.order[sh.side]];
    if (sh.type === "pl" && (sh.tgtT -= dt) <= 0) { sh.tgtT = 2; sh.tgt = this._pick(sh); }
    const t = sh.tgt;
    if (!t || !t.alive) return;
    const d = t.pos.distanceTo(sh.pos);
    if ((sh.cool -= dt) <= 0 && d < S.rng * 1.25) {
      sh.cool = S.cd * rnd(0.85, 1.2);
      const col = TCOL[this.style[sh.side]], acc = clamp(1.15 - d / (S.rng * 2.2), 0.45, 0.9);
      for (let i = 0; i < S.n; i++) {
        const hit = Math.random() < acc;
        this._hullPoint(sh, _c); this._hullPoint(t, _d);
        if (!hit) _d.add(_b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(t.R * 1.3 + 14)).addScaledVector(_b.copy(_d).sub(_c).normalize(), 120);
        this._shot(sh, t, _c, _d, col, 0.9 + S.pw * 0.2, 16 + S.pw * 3, S.dmg * sh.dk * O.out * (sh.side ? this.dk : 1), i * 0.07, hit);
      }
      if (sh.pos.distanceToSquared(this.s.camera.position) < 260 * 260) this.c.snd.playAt("elaser", sh.pos, this.s.camera, 0.35, 0.6 + 0.25 / S.pw, 260);
    }
    // 전함·기함 주포 광선
    if (S.beam && (sh.beamT -= dt) <= 0 && d < S.rng * 1.3) {
      const b = this.beams.find((x) => !x.on);
      sh.beamT = rnd(9, 13);
      if (b) { b.on = true; b.t = 0; b.src = sh; b.tgt = t; b.done = false; b.m.material.color.set(TCOL[this.style[sh.side]]); b.dmg = S.beam * sh.dk * O.out * (sh.side ? this.dk : 1); }
    }
  }
  _hurt(t, dmg, src) {
    if (!t.alive) return;
    const a = t.actor;
    a.hp -= dmg * OK[this.order[t.side]].inn * (1 + this.t / 120);   // 오래 끌수록 피해가 커져 전투가 5분 안에 끝난다
    if (a.ai && src) { a.ai.lastHit = src.actor; a.ai.lastHitT = 4; }
    if (a.hp <= 0) this._sink(t, src);
  }
  _shots(dt, live) {
    let n = 0;
    const cam = this.s.camera.position;
    for (const s of this.shots) {
      if (!s.on) continue;
      if (s.delay > 0) { s.delay -= dt; continue; }
      s.t += dt;
      if (s.t >= s.T) {
        s.on = false;
        if (s.hit && s.tgt && live) {
          if (s.tgt.fwPlayer) this.c.damage(s.tgt.fwPlayer, s.dmg, s.src ? s.src.actor : null, s.to);
          else { this._hurt(s.tgt, s.dmg, s.src); if (s.to.distanceToSquared(cam) < 380 * 380 && Math.random() < 0.6) this.fx.spark(s.to, s.col.getHex(), 5); }
        }
        continue;
      }
      _a.lerpVectors(s.from, s.to, s.t / s.T);
      _m.compose(_a, s.q, _s.set(s.w, s.w, Math.min(s.len, s.from.distanceTo(_a) + 0.5)));
      this.shotM.setMatrixAt(n, _m); this.shotM.setColorAt(n, s.col); n++;
    }
    this.shotM.count = n;
    this.shotM.instanceMatrix.needsUpdate = true; if (this.shotM.instanceColor) this.shotM.instanceColor.needsUpdate = true;
  }
  _beams(dt) {
    for (const b of this.beams) {
      if (!b.on) continue;
      b.t += dt;
      const T = 1.5, k = b.t / T;
      if (k >= 1 || !b.src.alive) { b.on = false; b.m.visible = false; continue; }
      _a.set(0, 0, -b.src.B.L * b.src.sc * 0.42).applyAxisAngle(UP, b.src.yaw).add(b.src.pos);
      _b.copy(b.tgt.pos);
      const len = _a.distanceTo(_b), env = Math.sin(k * PI);   // 천천히 밝아졌다 사그라든다
      b.m.visible = true; b.m.position.copy(_a); b.m.lookAt(_b); b.m.scale.set(1 + env * 2.6, 1 + env * 2.6, len);
      b.m.material.opacity = 0.75 * env;
      if (!b.done && k > 0.5) { b.done = true; if (b.tgt.alive) { this._hurt(b.tgt, b.dmg, b.src); if (_b.distanceToSquared(this.s.camera.position) < 450 * 450) this.fx.explosion(_b, 1.6); } }
    }
  }
  _deco(dt) {
    for (const D of this.deco) {
      let i = 0;
      for (const f of D.list) {
        f.ph += f.sp * dt;
        const c = Math.cos(f.ph), s = Math.sin(f.ph);
        _a.set(c * f.R, Math.sin(f.ph * 1.7) * f.R * 0.35 * f.tilt, s * f.R * 0.8).add(f.c);
        _b.set(-s * f.R, Math.cos(f.ph * 1.7) * f.R * 0.6 * f.tilt, c * f.R * 0.8).multiplyScalar(Math.sign(f.sp)).add(_a);
        _m.lookAt(_b, _a, UP); _q.setFromRotationMatrix(_m);
        D.im.setMatrixAt(i++, _m.compose(_a, _q, _s.setScalar(f.k)));
      }
      D.im.instanceMatrix.needsUpdate = true;
    }
  }
  // 적함 근접 방어 사격: 가까이 온 내 드론을 노린다. 빠르게 옆으로 움직이면 잘 맞지 않는다
  _flak(dt, me) {
    if (!me || !me.alive || (this.flakT -= dt) > 0) return;
    this.flakT = rnd(0.5, 0.9) / this.dk;
    let best = null, bd = 1e9;
    for (const sh of this.ships) if (sh.alive && sh.side === 1 && sh.warpT <= 0) { const d = sh.pos.distanceTo(me.pos) - sh.R; if (d < 150 && d < bd) { bd = d; best = sh; } }
    if (!best) return;
    const sp = me.vel.length(), p = clamp(0.5 - sp / 55 + (bd < 40 ? 0.12 : 0), 0.07, 0.5);
    for (let i = 0; i < 2; i++) {
      const hit = i === 0 && Math.random() < p;
      this._hullPoint(best, _c);
      _d.copy(me.pos).addScaledVector(me.vel, Math.min(0.5, bd / SHOT_V));
      if (!hit) _d.add(_b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(5)).addScaledVector(_b.copy(_d).sub(_c).normalize(), 60);
      this._shot(best, { fwPlayer: me, alive: true }, _c, _d, 0xffd28a, 0.3, 6, 7 * this.dk, i * 0.1, hit);
    }
  }

  _sink(sh, src) {
    if (!sh.alive) return;
    sh.alive = false; sh.deadT = 0.001; sh.actor.hp = 0;
    if (sh.actor.alive) { sh.actor.alive = false; if (this.c.lock === sh.actor) { this.c.lock = null; this.c.lockT = 0; } }
    sh.actor.targetable = false; sh.node.visible = false;
    if (sh.type !== "pl") this.lost[sh.side]++;
    for (const b of this.beams) if (b.on && b.src === sh) { b.on = false; b.m.visible = false; }
    const near = sh.pos.distanceToSquared(this.s.camera.position) < 700 * 700;
    if (near) { this.fx.explosion(sh.pos, 2 + sh.sc * 3); this.fx.ring(sh.pos, 0xffd9b0, sh.R * 1.6, 0.9); }
    this.c.snd.playAt("explode", sh.pos, this.s.camera, 0.9, 0.7, 700);
    this.mode.onShipDown(sh, src);
  }
  // 가라앉는 중: 기울며 처지고, 선체 여기저기서 터지다가 마지막에 크게 터지고 사라진다
  _dying(sh, dt) {
    const t0 = sh.deadT; sh.deadT += dt;
    if (sh.deadT >= 4) { sh.deadT = -1; this._hide(sh); this.w.scene.remove(sh.node); return; }
    sh.vel.multiplyScalar(1 - dt * 0.4); sh.vel.y -= dt * 2.2;
    sh.pos.addScaledVector(sh.vel, dt);
    sh.roll += dt * 0.11 * sh.orb; sh.pitch -= dt * 0.05;
    const near = sh.pos.distanceToSquared(this.s.camera.position) < 600 * 600;
    if (near && Math.floor(sh.deadT / 0.35) !== Math.floor(t0 / 0.35) && sh.deadT < 3.2) { this._hullPoint(sh, _a); this.fx.explosion(_a, 0.8 + sh.sc * 1.2); this.fx.smoke(_a, 3 + sh.sc * 4, 2.4, 0.08, 2); }
    if (t0 < 3.2 && sh.deadT >= 3.2) {
      if (near) { this.fx.destroy(sh.pos, 2.5 + sh.sc * 3.5); this.fx.debrisBurst(sh.pos, 0x4a505e, this.q === "low" ? 8 : 18, 22, 0.8 + sh.sc); }
      this.c.snd.playAt("farboom", sh.pos, this.s.camera, 1, 1, 900);
    }
    this._place(sh);
  }

  dispose() {
    const sc = this.w.scene;
    for (const k in this.batches) { const B = this.batches[k]; for (const im of [...B.meshes, B.tb, B.tr]) if (im) { sc.remove(im); im.dispose(); } for (const g of B.geos || []) g.dispose(); }
    for (const k in this.batches) for (const im of this.batches[k].meshes) im.geometry.dispose();
    sc.remove(this.shotM); this.shotM.dispose(); this.shotM.material.dispose(); this.shotGeo.dispose();
    for (const b of this.beams) { sc.remove(b.m); b.m.material.dispose(); } this.beamGeo.dispose();
    for (const D of this.deco) { sc.remove(D.im); D.im.material.dispose(); D.im.dispose(); } this.decoGeo.dispose();
    for (const sh of this.ships) sc.remove(sh.node);
    this.mats.dispose(); this.fxMat.dispose(); this.platMat.dispose();
  }
}

// ── 모드 ──
export class FleetWarMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg);
    const mk = (...ks) => ks.map((k, i) => ({ id: -1 - i, k, s: 1, hk: 1, dk: 1 }));
    const b = cfg.fw || { p: 3, atk: 0, mine: mk("bb", "cr", "cr", "cv"), theirs: mk("bb", "cr", "cr", "cv"), plat: [0, 0], style: "eia", diff: "normal" };
    this.fw = b;
    cfg.faction = b.style === "ail" ? "ail" : undefined;
    this.title = `${FW.PLANETS[b.p].name} ${b.atk === 0 ? "공격" : "방어"}`;
    this.ambience = null; this.chatter = null; this.drama = null;   // 지상 전장 분위기·무전·반전 사건은 쓰지 않는다
    this.endT = -1; this.myKills = 0; this.notes = [];
  }

  start() {
    const c = this.initCombat({ onKill: (a, k) => this._onKill(a, k), onDamage: (a, amt, k) => { if (a.fwShip && k && !k.isPlayer) a.hp = Math.min(a.maxHp, a.hp + amt); },   // 함재 드론은 함선에 피해를 주지 못한다 (함선은 함포와 내 드론만)
      spawnPoint: (a) => this._spawnPt(a), botGoal: (a) => this._botGoal(a) });
    c.barkNext = Infinity;   // 적 무전 없음
    this.sky = buildSky(this.s.world, FW.PLANETS[this.fw.p].hue);
    this.arm = new Armada(this, this.fw);
    const sp = this._spawnPt(this.me);
    this.placePlayer(sp.pos, sp.yaw);
    // 함재 드론: 우리 편대와 적 편대
    const T = this.arm.T, dk = DIFF_K[this.fw.diff] || 1;
    this.bots = [[], []];
    const air = (L) => Math.min(2, L.filter((u) => SPEC[u.k].tr.includes("air")).length);   // 항모·기함 한 척마다 함재 드론 +1 (둘까지)
    for (let i = 0; i < T.bot[0] + air(this.fw.mine); i++) this.bots[0].push(c.spawnBot({ kind: "ace", team: 0, respawns: true, name: `편대 ${i + 1}`, pos: this._spawnPt({ team: 0 }).pos }));
    const ne = Math.round(T.bot[1] * (dk > 1 ? 1.25 : dk < 1 ? 0.75 : 1)) + air(this.fw.theirs);
    for (let i = 0; i < ne; i++) this.bots[1].push(c.spawnBot({ kind: i % 3 === 2 ? "jet" : i % 4 === 3 ? "ace" : "grunt", team: 1, respawns: true, pos: this._spawnPt({ team: 1 }).pos }));
    this._buildCmd();
  }
  onGo() { try { this.s.game.music.setBoss(true); } catch (_) { /* 곡 전환 실패는 무시 */ } }

  _anchor(side) {
    let best = null;
    for (const sh of this.arm.ships) if (sh.alive && sh.side === side && sh.warpT <= 0 && (!best || sh.S.pw > best.S.pw)) best = sh;
    return best;
  }
  _spawnPt(a) {
    const side = a.team === 1 ? 1 : 0, sh = this.arm && this._anchor(side), sg = side ? 1 : -1;
    const pos = sh ? sh.pos.clone().add(new V3(-sg * (sh.R * 0.4 + 20) + rnd(-8, 8), sh.B.H * sh.sc * 0.6 + 16 + rnd(0, 8), rnd(-20, 20))) : new V3(sg * 260 + rnd(-10, 10), MID + rnd(-10, 20), rnd(-30, 30));
    return { pos, yaw: side ? PI / 2 : -PI / 2 };
  }
  // 표적이 없는 함재 드론은 자기 편 주력함 둘레를 돈다 (기본 배회는 지면 가까이로 내려가므로)
  _botGoal(a) {
    if (a.ai.target || a.ai.goal) return null;
    const g = a.fwG || (a.fwG = new V3()), sh = this._anchor(a.team === 1 ? 1 : 0), ph = this.time * 0.25 + a.id;
    if (sh) g.set(Math.cos(ph) * 70, 26 + Math.sin(ph * 0.7) * 14, Math.sin(ph) * 70).add(sh.pos); else g.set(0, MID, 0);
    return g;
  }
  _onKill(a, k) {
    if (a.fwShip) { this.arm._sink(a.fwShip, null); if (k && k.isPlayer) { this.myKills++; this.note(`${a.fwShip.S.name} 격침`, "#ffd24a"); } }
  }
  onShipDown(sh, src) { void src; if (sh.side === 0) this.note(`${sh.S.name} 손실`, "#ff8a7a"); }
  note(text, color) { this.s.hud.toast(text, color, 1.6, 20); }

  // ── 함대 명령 ──
  command(k) {
    const A = this.arm, c = this.combat;
    if (this.state !== "run" || !A) return;
    if (k === "focus") {
      if (A.focusCD > 0) return;
      const t = c.lock || c.aim, sh = t && t.fwShip;
      if (!sh || !A.setFocus(0, sh)) { this.note("적함을 조준하세요", "#b4c2d4"); return; }
      A.focusCD = 10; this.note(`집중 사격 — ${sh.S.name}`, "#ffd24a");
    } else if (OK[k] && A.order[0] !== k) { A.setOrder(0, k); this.note(ORDERS[k], "#7fd0ff"); }
    this.s.game.sound.play("confirm");
    this._syncCmd();
  }
  _buildCmd() {
    const el = (this.cmdEl = document.createElement("div"));
    el.id = "fwcmd";
    el.innerHTML = `<style>
      #fwcmd{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 50px);transform:translateX(-50%);display:flex;gap:6px;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none}
      #fwcmd[hidden]{display:none}
      #fwcmd button{min-width:54px;height:44px;padding:0 10px;border-radius:10px;border:2px solid rgba(11,15,26,.8);background:rgba(14,22,40,.55);color:#dbe6f5;font:800 13px/1 inherit;cursor:pointer}
      #fwcmd button small{display:block;font-size:9px;font-weight:700;color:#7f8da3;margin-top:3px}
      #fwcmd button.on{background:#1d4f86;border-color:#7fd0ff;color:#fff}
      #fwcmd button.fc.on{background:#6a5210;border-color:#ffd24a}
      #fwcmd button:disabled{opacity:.45}
      @media (pointer:coarse){#fwcmd button small{display:none}}
    </style>` + [["focus", "T"], ["charge", "Y"], ["engage", "U"], ["hold", "O"]].map(([k, key]) => `<button data-k="${k}" class="${k === "focus" ? "fc" : ""}">${ORDERS[k]}<small>${key}</small></button>`).join("");
    el.addEventListener("pointerdown", (e) => { const b = e.target.closest("button"); e.preventDefault(); e.stopPropagation(); if (b && this.s.game.state === "play") this.command(b.dataset.k); });
    el.hidden = true;
    document.body.insertBefore(el, document.getElementById("ui"));   // 터치 스틱 위 · 메뉴 화면 아래
    this._vis = setInterval(() => { const show = this.s.game.state === "play" && this.state === "run"; if (el.hidden === show) el.hidden = !show; }, 150);   // 일시정지·결과 화면에서는 숨긴다 (멈춘 동안에는 update 가 돌지 않는다)
    this._key = (e) => { const k = { KeyT: "focus", KeyY: "charge", KeyU: "engage", KeyO: "hold" }[e.code]; if (k && !e.repeat && this.s.game.state === "play") this.command(k); };
    addEventListener("keydown", this._key);
    this._syncCmd();
  }
  _syncCmd() {
    if (!this.cmdEl) return;
    const A = this.arm;
    for (const b of this.cmdEl.querySelectorAll("button")) { const k = b.dataset.k; b.classList.toggle("on", k === "focus" ? !!A.focus[0] : A.order[0] === k); }
  }

  update(dt) {
    super.update(dt);
    const A = this.arm, s = this.s, b = s.player.body;
    if (this.state === "countdown") { A.update(dt, false); return; }
    A.update(dt, this.state === "run");
    // 보이지 않는 바닥 대신: 낮게 내려가면 부드럽게 밀어 올린다
    if (b.pos.y < 110) b.vel.y += (110 - b.pos.y) * 0.9 * dt + 12 * dt;
    if ((this._syncT = (this._syncT || 0) - dt) <= 0) { this._syncT = 0.3; this._syncCmd(); }
    if (this.state !== "run") return;
    const n0 = A.total(0), n1 = A.total(1);
    if (this.endT < 0 && (n0 === 0 || n1 === 0)) { this.endT = this.time + 2.6; this._win = n1 === 0; }
    if (this.endT < 0 && this.time >= TIME_LIMIT) { this.endT = this.time; this._win = null; }
    if (this.endT >= 0 && this.time >= this.endT) this._end(this._win);
  }
  // 시험·개발용: 지금 전력으로 바로 끝낸다 (win: true 내 승리 · false 패배 · null 남은 전력으로 판정)
  forceEnd(win = null) { if (this.state === "done") return; if (this.state === "countdown") { this.state = "run"; } this._end(win); }

  _end(win) {
    const A = this.arm, b = this.fw, name = FW.PLANETS[b.p].name;
    if (win === null) { const s0 = A.strength(0), s1 = A.strength(1); win = s0 === s1 ? b.atk !== 0 : s0 > s1; }   // 시간 종료: 남은 전력으로 판정 (같으면 지키는 쪽)
    const mine = win ? A.survivors(0) : [], theirs = win ? [] : A.survivors(1);
    if (win && !mine.length && b.atk === 0) win = false;   // 공격 쪽이 한 척도 남지 않으면 점령할 수 없다
    const sunk = Math.min(b.theirs.length, A.lost[1]);
    // 성계도 정산 (이 전선이 아직 대기 중일 때만) — 나머지 전선은 자동으로 풀린다
    const st = FW.load();
    let over = null, round = false;
    if (st && st.phase === "pick" && st.pend && st.pend.fronts.some((f) => f.p === b.p) && !this.cfg.fwTest) { st.stats.sunk += sunk; FW.finishRound(st, { p: b.p, win, a: mine, b: theirs }); over = st.over; round = true; }
    this.finish({
      win, title: win ? (b.atk === 0 ? `${name} 점령` : `${name} 방어 성공`) : b.atk === 0 ? `${name} 공격 실패` : `${name} 함락`,
      sub: this.title,
      lines: [{ label: "남은 함선", value: `${win ? mine.length : 0}척` }, { label: "잃은 함선", value: `${Math.min(b.mine.length, A.lost[0])}척` }, { label: "격침", value: `${sunk}척` }, { label: "내가 격침", value: `${this.myKills}척` }],
      fleetwar: { win, over, round, p: b.p, sunk, my: this.myKills, diff: this.cfg.difficulty || b.diff || "normal" },
    });
  }

  hudObjective() {
    const o = super.hudObjective();
    if (o) return o;
    const A = this.arm, f = A && A.focus[0];
    if (!f || !f.alive) return null;
    const ob = this._fo || (this._fo = { pos: null, label: "", color: "#ffd24a", pill: true });
    ob.pos = f.pos; ob.label = f.S.name;
    return ob;
  }

  hud(h) {
    drawCombatHud(this.combat, h);
    if (this.cut) return;
    this.hudCountdown(h);
    const A = this.arm;
    if (h.lvl === "off" || !A) return;
    const u = h.u, L = h.L, g = h.g, left = Math.max(0, TIME_LIMIT - this.time);
    h.timer(`${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`, left < 30 ? "#ff6b5a" : "#fff", null);
    // 위 가운데: 양쪽 전력 (남은 척수 + 전력 막대)
    const tw = 50 * u, th = 34 * u, ty = L.t + 2 * u;
    if (!this._p0) this._p0 = [Math.max(1, A.strength(0)), Math.max(1, A.strength(1))];
    for (let t = 0; t < 2; t++) {
      const x = t === 0 ? L.cx - 52 * u - tw : L.cx + 52 * u, col = TEAM_CSS[t], n = A.total(t), k = clamp(A.strength(t) / this._p0[t], 0, 1);
      h.plate(x, ty, tw, th, { accent: col, side: t ? "right" : undefined, skew: 0.14 });
      h.text(`${n}`, x + tw / 2 + (t ? 4 : -4) * u, ty + th / 2 - 3 * u, { size: 22, align: "center", base: "middle", mono: true, color: "#fff", shadow: false });
      const bx = x + (t ? 10 : 4) * u, bw = tw - 14 * u, by = ty + th - 7 * u;
      g.fillStyle = "rgba(255,255,255,0.16)"; g.fillRect(bx, by, bw, 3 * u);
      g.fillStyle = col; g.fillRect(t ? bx + bw * (1 - k) : bx, by, bw * k, 3 * u);
    }
    // 집중 표적 표시
    const f = A.focus[0];
    if (f && f.alive && this.me.alive) h.bracket(f.pos, this.s.camera, f.R * 0.5, "#ffd24a", "집중");
  }

  dispose() {
    clearInterval(this._vis);
    if (this.cmdEl) { this.cmdEl.remove(); this.cmdEl = null; }
    if (this._key) removeEventListener("keydown", this._key);
    if (this.arm) this.arm.dispose();
    if (this.sky) this.sky.dispose();
    super.dispose();
  }
}

registerMode("fleetwar", FleetWarMode);
