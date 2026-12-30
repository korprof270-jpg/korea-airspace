// 레이싱: 게이트(또는 경로 체크포인트)를 순서대로 통과. AI 라이벌, 랩 타임, 기록 저장
import * as THREE from "../../vendor/three.module.min.js";
import { Mode } from "./base.js";
import { Gate, orientGates, GATE_SCALE } from "../world.js";
import { buildDrone, botLook } from "../dronemodel.js";
import { settings, submitRecord, records, fmtTime, clamp } from "../config.js";
import { RaceGuide } from "./raceguide.js";
import * as GP from "../garage.js";

const PACE = { easy: 0.42, normal: 0.62, hard: 0.86 }, RACE_PACE = 0.87;   // 레이싱은 난이도를 고르지 않는다: 보통과 어려움 사이로 고정 (이야기 임무만 임무에 정한 값)
const NAMES = ["번개", "솔개", "매", "바람", "혜성", "제비", "유성"];
const LEDS = [0xff3b4a, 0x3f9bff, 0xffc400, 0xb765ff, 0x35ff9a, 0xff7a2a, 0xff5fc0];   // 라이벌의 LED · 궤적 빛깔
const RIVALS = 7;   // 자유 레이싱: 첫 게이트를 지나면 합류하는 봇 수

// LED 궤적: 기체마다 지나온 길을 LED 빛깔의 가는 빛줄기로 남긴다 (밝기 일정 · 뒤로 갈수록 서서히 옅어진다). 모든 기체를 한 번에 그린다
const TN = 72, TSTEP = 0.8;   // 점 수 · 점 간격(m) → 꼬리 길이 약 57 m
class LedTrails {
  constructor(scene, cols) {
    const K = cols.length, n = K * TN * 2; this.scene = scene; this.K = K; this.T = cols.map(() => ({ n: 0 }));
    this.pos = new Float32Array(n * 3); this.dir = new Float32Array(n * 3); this.a = new Float32Array(n);
    const side = new Float32Array(n), col = new Float32Array(n * 3), idx = [], c = new THREE.Color();
    for (let k = 0; k < K; k++) {
      c.set(cols[k]);
      for (let i = 0; i < TN; i++) { const q = (k * TN + i) * 2; side[q] = -1; side[q + 1] = 1; for (const v of [q, q + 1]) col.set([c.r, c.g, c.b], v * 3); if (i < TN - 1) idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const g = (this.g = new THREE.BufferGeometry()), dyn = (a, s) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute("position", dyn(this.pos, 3)); g.setAttribute("aDir", dyn(this.dir, 3)); g.setAttribute("aA", dyn(this.a, 1));
    g.setAttribute("aSide", new THREE.BufferAttribute(side, 1)); g.setAttribute("aCol", new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aDir; attribute vec3 aCol; attribute float aA; attribute float aSide; varying vec3 vC; varying float vA; varying float vS;
        void main() { vec3 v = cameraPosition - position; float d = length( v ); vec3 s = cross( aDir, v ); s /= max( length( s ), 1e-4 );
          vC = aCol; vS = aSide; vA = aA * smoothstep( 0.8, 4.0, d ); gl_Position = projectionMatrix * viewMatrix * vec4( position + s * aSide * max( 0.055, d * 0.0032 ), 1.0 ); }`,
      fragmentShader: `varying vec3 vC; varying float vA; varying float vS;
        void main() { float e = 1.0 - abs( vS ), core = smoothstep( 0.55, 0.95, e ); gl_FragColor = vec4( ( vC * ( e * e * 0.8 + core * 0.9 ) + vec3( core * 0.22 ) ) * vA, 1.0 ); }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  reset(k) { this.T[k].n = 0; this.a.fill(0, k * TN * 2, (k + 1) * TN * 2); }
  // 0 번 점이 기체 자리, 뒤로 갈수록 지나온 자리. 크게 튀면(재출발) 처음부터 다시 잇는다
  push(k, x, y, z) {
    const t = this.T[k], P = this.pos, D = this.dir, o = k * TN * 6;
    const set = (i, a, b, c) => { const q = o + i * 6; P[q] = P[q + 3] = a; P[q + 1] = P[q + 4] = b; P[q + 2] = P[q + 5] = c; };
    if (!t.n) { for (let i = 0; i < TN; i++) set(i, x, y, z); t.n = 1; }
    let d = Math.hypot(x - P[o + 6], y - P[o + 7], z - P[o + 8]);
    if (d > 12) { this.reset(k); return; }
    if (d >= TSTEP) { P.copyWithin(o + 6, o, o + (TN - 1) * 6); D.copyWithin(o + 6, o, o + (TN - 1) * 6); t.n = Math.min(TN, t.n + 1); }
    set(0, x, y, z);
    const q1 = o + 6; let dx = x - P[q1], dy = y - P[q1 + 1], dz = z - P[q1 + 2]; d = Math.hypot(dx, dy, dz);
    if (d > 0.02) { dx /= d; dy /= d; dz /= d; for (let i = 0; i < 2; i++) { const q = o + i * 6; D[q] = D[q + 3] = dx; D[q + 1] = D[q + 4] = dy; D[q + 2] = D[q + 5] = dz; } }
    for (let i = 0; i < TN; i++) { const f = i < t.n ? 1 - i / Math.max(8, t.n - 1) : 0, q = (k * TN + i) * 2; this.a[q] = this.a[q + 1] = Math.max(0, f) * 0.85; }
  }
  flush() { for (const n of ["position", "aDir", "aA"]) this.g.attributes[n].needsUpdate = true; }
  dispose() { this.scene.remove(this.mesh); this.g.dispose(); this.m.dispose(); }
}
const DIV = 40;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3(), _t2 = new THREE.Vector3();
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const GREEN = "#35ff7a";

// 틀이 벽에 닿는 좁은 자리는 게이트마다 배율(k)을 1.4 까지 낮춘다.
// 게이트를 1.4배로 키우면서, 예전 코스에서 틀이 벽·구조물에 닿게 된 게이트는 게이트 면 안에서 조금(최대 3 m) 옮겨 비킨다.
// 틀 위 표본점이 막힌 수가 예전 크기 때보다 늘었을 때만 움직이고, 가장 덜 옮기면서 가장 덜 막히는 자리를 고른다.
function nudgeGates(defs, w) {
  const col = w.col, qa = new THREE.Quaternion(), ea = new THREE.Euler(), P = new THREE.Vector3(), C = new THREE.Vector3();
  const local = (d, k) => {
    const t = d.t || "square", out = [];
    if (t === "ring" || t === "hoop") { const R = (d.r || (t === "hoop" ? 5 : 1.9)) * k + 0.2; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; out.push([Math.cos(a) * R, Math.sin(a) * R]); } }
    else if (t === "arch") { const R = (d.r || 3.2) * k + 0.2; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; out.push([Math.cos(a) * R, Math.sin(a) * R]); } }
    else if (t === "flag") { const hw = (d.w || 5) * k / 2, h = (d.h || 6) * k; for (let i = 0; i < 8; i++) out.push([-hw, 0.5 + (h - 0.5) * i / 7], [hw, 0.5 + (h - 0.5) * i / 7]); }
    else { const hw = (d.w || (t === "flag" ? 5 : 3.4)) * k / 2 * 1.04, hh = (d.h || (t === "flag" ? 6 : 3.0)) * k / 2 * 1.04; for (let i = 0; i < 8; i++) { const f = i / 8; out.push([-hw + 2 * hw * f, -hh], [hw, -hh + 2 * hh * f], [hw - 2 * hw * f, hh], [-hw, hh - 2 * hh * f]); } }
    return out;
  };
  for (const d of defs) {
    if (d.t === "zone") continue;
    ea.set((d.pitch || 0) * Math.PI / 180, (d.yaw || 0) * Math.PI / 180, 0, "YXZ"); qa.setFromEuler(ea);
    const rx = new THREE.Vector3(1, 0, 0).applyQuaternion(qa), ry = new THREE.Vector3(0, 1, 0).applyQuaternion(qa);
    const count = (pts, dx, dy) => { let n = 0; for (const [x, y] of pts) { P.set(d.p[0] + rx.x * (x + dx) + ry.x * (y + dy), d.p[1] + rx.y * (x + dx) + ry.y * (y + dy), d.p[2] + rx.z * (x + dx) + ry.z * (y + dy)); if (col.blocked(P, 0.25)) n++; } return n; };
    const hole = (k) => { let n = 0; if (d.t === "flag") return 0; for (const [x, y] of local(d, k)) { P.set(d.p[0] + (rx.x * x + ry.x * y) * 0.6, d.p[1] + (rx.y * x + ry.y * y) * 0.6, d.p[2] + (rx.z * x + ry.z * y) * 0.6); if (col.blocked(P, 0.6)) n++; } return n; };
    const h14 = hole(1.4); d.k = [GATE_SCALE, 1.6].find((k) => count(local(d, k), 0, 0) === 0 && hole(k) <= h14) || 1.4;   // 틀도 구멍 안쪽도 더 막히지 않을 때만 키운다
    if (d.k > 1.4) continue;
    const big = local(d, 1.4), base = count(big, 0, 0);
    if (base <= 1) continue;
    const was = count(local(d, 1), 0, 0);
    if (base <= was + 1) continue;
    let best = null;
    for (let dx = -3; dx <= 3.01; dx += 0.75) for (let dy = -3; dy <= 3.01; dy += 0.75) {
      const n = count(big, dx, dy); if (n >= base) continue;
      C.set(d.p[0] + rx.x * dx + ry.x * dy, d.p[1] + rx.y * dx + ry.y * dy, d.p[2] + rx.z * dx + ry.z * dy);
      if (col.blocked(C, 1.2)) continue;
      const dist = Math.hypot(dx, dy), score = n * 10 + dist;
      if (!best || score < best.score) best = { score, x: C.x, y: C.y, z: C.z };
    }
    if (best) d.p = [+best.x.toFixed(1), +best.y.toFixed(1), +best.z.toFixed(1)];
  }
}

// 통과 지점(zone): 원이나 네모 틀을 띄우지 않고, 그 자리의 지형 단면을 그대로 지나간다 (골짜기 벽 사이 · 건물 틈 · 다리 밑).
// 게이트 자리에서 좌우로 벽이 나올 때까지(최대 FW), 칸마다 위아래로 막힐 때까지(위 FU · 아래는 땅까지, 최대 FD) 재어 뚫린 모양을 구한다.
// 출발선과 깃발·아치, 게이트를 직접 짜 둔 트랙(fixed)의 네모 게이트만 그대로 둔다
const FS = 1;
function terrainFaces(defs, w, fixed, long) {
  const FW = long ? 24 : 14, FU = long ? 16 : 9, FD = long ? 40 : 26;   // 맵 전체를 도는 코스는 통과 폭도 넓다
  const col = w.col, P = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), X = new THREE.Vector3(), Y = new THREE.Vector3();
  defs.forEach((d, i) => {
    const t = d.t || "square";
    if (i === 0 || t === "flag" || t === "arch" || (fixed && t === "square")) return;
    const steep = Math.abs(d.pitch || 0) > 22; if (!steep) d.pitch = 0;   // 내리꽂는 자리만 기운 면
    q.setFromEuler(e.set((d.pitch || 0) * Math.PI / 180, (d.yaw || 0) * Math.PI / 180, 0, "YXZ")); X.set(1, 0, 0).applyQuaternion(q); Y.set(0, 1, 0).applyQuaternion(q);
    const hit = (x, y, r = 0.15) => col.blocked(P.set(d.p[0] + X.x * x + Y.x * y, d.p[1] + X.y * x + Y.y * y, d.p[2] + X.z * x + Y.z * y), r);
    // 너무 좁은 자리면 같은 면 안에서 조금(최대 3.2 m) 옮겨 가장 트인 곳을 고른다
    const room = (x, y) => { if (hit(x, y, 0.8)) return -1; let m = 4; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let k = 0.5; while (k < m && !hit(x + a * k, y + b * k, 0.05)) k += 0.5; m = Math.min(m, k); } return m; };
    if (room(0, 0) < 3) {
      let best = room(0, 0), bx = 0, by = 0;
      for (let x = -3.2; x <= 3.21; x += 0.8) for (let y = -2.4; y <= 3.21; y += 0.8) { const s = room(x, y) - Math.hypot(x, y) * 0.15; if (s > best + 0.2) { best = s; bx = x; by = y; } }
      if (bx || by) d.p = [d.p[0] + X.x * bx + Y.x * by, d.p[1] + X.y * bx + Y.y * by, d.p[2] + X.z * bx + Y.z * by];
    }
    const side = (s) => { let x = 0; while (x < FW && !hit(s * (x + FS), 0)) x += FS; return x; };
    const run = (x, s, max) => { let y = 0; while (y < max) { if (hit(x, s * (y + 0.5), 0.05)) return [y + 0.4, 1]; y += 0.5; } return [max, 0]; };
    const L = side(-1), R = side(1), lo = [], hi = [], sb = [], st = [];
    for (let x = -L; x <= R + 1e-6; x += FS) { const a = run(x, -1, steep ? FU : FD), b = run(x, 1, FU); lo.push(-a[0]); sb.push(a[1]); hi.push(b[0]); st.push(b[1]); }
    if (lo.length < 3) return;   // 자리가 막혀 있으면 원래 게이트를 둔다
    Object.assign(d, { t: "zone", face: { x0: -L, dx: FS, lo, hi, sb, st, wl: L < FW, wr: R < FW } });
  });
}

export class RaceMode extends Mode {
  constructor(session, cfg) {
    super(session, cfg);
    const map = session.map; this.track = [...(map.courses || []), ...map.tracks].find((t) => t.id === cfg.track) || (map.courses || map.tracks)[0];
    this.loop = this.track.loop !== false;
    this.laps = this.loop ? (cfg.laps || this.track.laps || 3) : 1;
    this.title = `레이싱 · ${this.track.name}`;
    this.next = 0;           // 다음 게이트 인덱스
    this.passed = 0;         // 통과한 게이트 총수
    this.lap = 0;
    this.lapStart = 0;
    this.lapTimes = [];
    this.bots = [];
    this.lastGate = null;
    this.cueT = 0;           // 마지막 게이트 통과(또는 출발) 후 지난 시간 — 방향 안내 강조용
    this.split = 0;          // 직전 구간 기록 표시용
    this._cueOff = false;    // 다음 게이트가 화면 밖이라 방향 안내가 떠 있는지
    this._ob = { pos: new THREE.Vector3(), label: "", color: GREEN, pill: true };
    this.recKey = `race:${session.map.id}:${this.track.id}:${this.laps}`;
    this.lapKey = `lap:${session.map.id}:${this.track.id}`;
  }

  start() {
    const s = this.s, w = s.world;
    const path = this.track.path, defs = this.track.gates.map((g) => ({ ...g }));
    if (path) for (const d of defs) { const m = path.length, a = path[(d.i + m - 1) % m], b = path[(d.i + 1) % m]; d.p = d.p || path[d.i]; d.yaw = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])) * 180 / Math.PI; }
    orientGates(defs, this.loop); terrainFaces(defs, w, this.track.fixed, !!path);
    nudgeGates(defs, w);
    this.gates = defs.map((d, i) => new Gate(d, w, i));
    const n = this.gates.length;
    const g0 = this.gates[0];

    // 출발 위치: 지정값 또는 첫 게이트 앞 16m
    let pos, yaw;
    if (this.track.start) { pos = new THREE.Vector3(...this.track.start.pos); yaw = (this.track.start.yaw || 0) * Math.PI / 180; }
    else {
      const f = _a.copy(g0.fwd); f.y = 0; f.normalize();
      pos = g0.center(new THREE.Vector3()).addScaledVector(f, -16);
      pos.y = w.h(pos.x, pos.z) + 0.3;
      yaw = Math.atan2(-f.x, -f.z);
    }
    this.placePlayer(pos, yaw);

    // 레이싱 라인(봇 경로)
    const pts = path ? path.map((q) => new THREE.Vector3(...q)) : this.gates.map((g) => g.center(new THREE.Vector3()));
    if (!this.loop) pts.unshift(pos.clone().add(new THREE.Vector3(0, 1.5, 0)));
    this.curve = new THREE.CatmullRomCurve3(pts, this.loop, "centripetal");
    const segs = path ? pts.length : n; // 열린 경로: 점 n+1개 → 구간 n개
    this.curve.arcLengthDivisions = segs * DIV;
    const lens = this.curve.getLengths(segs * DIV);
    this.L = lens[lens.length - 1];
    this.sGate = this.gates.map((_, i) => lens[(path ? defs[i].i : this.loop ? i : i + 1) * DIV]);
    // 타임어택 제한 시간: 직접 주거나(limit), 코스 길이에 대한 배율(limitK, 1 = 평균 10m/s)로
    this.tlim = this.cfg.limit || (this.cfg.limitK ? Math.round((this.L * this.laps) / 10 * this.cfg.limitK + 5) : 0);

    // 라이벌
    const story = !!this.cfg.story, count = clamp(this.cfg.rivals ?? (story ? 3 : RIVALS), 0, RIVALS);
    this.joined = story;   // 이야기 임무는 함께 출발, 자유 레이싱은 첫 게이트를 지나면 합류
    const pace = this.cfg.story ? PACE[this.cfg.difficulty] || PACE.normal : RACE_PACE;
    for (let i = 0; i < count; i++) {
      const model = buildDrone({ ...botLook("racer", i % 2), ledColor: "#" + LEDS[i].toString(16).padStart(6, "0"), ledMode: "solid" }, 1.8, { halo: LEDS[i] });
      model.visible = this.joined;
      w.scene.add(model);
      w.rider(model, [[0, 0, 0, 0.4, 0.16, 0.4]], "rival");
      this.bots.push({
        name: NAMES[i], model, v: 0, lat: (i % 2 ? 1 : -1) * (1.4 + Math.floor(i / 2) * 0.9), up: 0.4 * (i % 3),
        d: this.loop ? -(9 + i * 4.5) : 2 + i * 3, skill: pace * (0.94 + ((i * 37) % 10) * 0.012),
        pos: new THREE.Vector3(), av: new THREE.Vector3(), finished: 0, count: 0, roll: 0,
      });
    }
    this._moveBots(0);
    this.trails = new LedTrails(w.scene, [settings.drone.ledColor || "#3dff7c", ...LEDS.slice(0, count)]);
    this._states();
    // 월드 안내(흐르는 화살표·표지)
    this.guide = new RaceGuide(this);
    this._guideTarget();
  }

  // 안내선이 따라갈 레이싱 라인 구간: 직전 게이트(또는 출발점) → 다음 게이트
  _guideTarget() {
    if (!this.guide) return;
    const n = this.gates.length, g = this.gates[this.next];
    if (!g || this.state === "done") return this.guide.setTarget(null);
    let sA, sB = this.sGate[this.next];
    if (this.loop) {
      if (this.next === 0) { sB = this.L; sA = this.passed ? this.sGate[n - 1] : Math.max(this.sGate[n - 1], this.L - 40); }
      else sA = this.sGate[this.next - 1];
    } else sA = this.next ? this.sGate[this.next - 1] : 0;
    this.guide.setTarget(g, sA, sB);
  }

  _states() {
    const n = this.gates.length;
    const total = this.loop ? this.laps * n + 1 : n;
    this.gates.forEach((g, i) => {
      if (this.passed >= total) return g.setState("done");
      if (i === this.next) g.setState("next");
      else if (i === (this.next + 1) % n && (this.loop || this.next + 1 < n) && this.passed + 1 < total) g.setState("after");
      else g.setState(!this.loop && i < this.next ? "done" : "idle");
    });
  }

  // 라이벌 합류: 첫 게이트를 지난 순간 바로 뒤에서 같은 속도로 따라붙는다
  _join() {
    if (this.joined || !this.bots.length) return;
    this.joined = true;
    const g = this.loop ? 0 : this.sGate[0], v = clamp(this.s.player.body.vel.length(), 9, 26), gap = this.loop ? 2.8 : Math.min(2.8, (g - 1) / (this.bots.length + 1));
    this.bots.forEach((b, i) => { b.d = g - 3 - i * gap; b.v = v; b.model.visible = true; b.av.set(0, 0, 0); });
    this._moveBots(0);
    this.s.hud.toast(`라이벌 ${this.bots.length}대가 같이 달려요`, "#ffb86b", 1.8);
  }
  // 코스 위에서 내가 있는 거리 (라이벌이 너무 멀어지지 않게 속도를 조금 맞추는 데 쓴다)
  _myD() {
    const n = this.gates.length, p = this.playerProgress(), i = Math.floor(p), f = p - i;
    if (!this.loop) { const a = i ? this.sGate[Math.min(i, n) - 1] : 0; return a + ((this.sGate[Math.min(i, n - 1)] || this.L) - a) * f; }
    if (i < 1) return 0; const k = (i - 1) % n, a = this.sGate[k]; return Math.floor((i - 1) / n) * this.L + a + ((k + 1 < n ? this.sGate[k + 1] : this.L) - a) * f;
  }

  onGo() { this.lapStart = 0; this.cueT = 0; }

  physicsStep(p0, p1) {
    if (this.state !== "run") return;
    const g = this.gates[this.next];
    if (!g) return;
    const n = this.gates.length, near = (q) => { const a = q.center(_a), f = q.fwd, d0 = (p0.x - a.x) * f.x + (p0.y - a.y) * f.y + (p0.z - a.z) * f.z, d1 = (p1.x - a.x) * f.x + (p1.y - a.y) * f.y + (p1.z - a.z) * f.z; return d0 < 0 && d1 >= 0 && a.distanceToSquared(p1) < 900; };
    const hit = (q) => q.crossed(p0, p1) || (!!this.track.path && near(q));   // 긴 코스는 지점 둘레 30 m 안으로만 지나도 인정
    if (!hit(g)) {
      // 한 지점을 비껴 지나 그다음 지점을 통과하면 둘 다 인정 (출발선은 건너뛸 수 없다)
      const g2 = this.track.path && this.passed && this.next && this.gates[(this.next + 1) % n]; if (!g2 || !hit(g2)) return;
      this.passed++; this.next = (this.next + 1) % n; return this._pass(g2);
    }
    this._pass(g);
  }

  _pass(g) {
    const s = this.s, n = this.gates.length;
    this.passed++;
    this.lastGate = g;
    this.cueT = 0;
    s.game.sound.play("gate");
    GP.ev("gate");
    if (this.passed === 1) this._join();
    if (this.loop && this.next === 0 && this.passed > 1) {
      // 한 바퀴 완료
      const lt = this.time - this.lapStart;
      this.lapTimes.push(lt);
      this.lapStart = this.time;
      this.lap++;
      const best = submitRecord(this.lapKey, lt, true);
      s.game.sound.play("lap");
      s.hud.toast(`랩 ${this.lap}  ${fmtTime(lt)}${best ? "  ★ 내 최고 기록" : ""}`, best ? "#ffd24a" : "#fff", 2);
      if (this.lap >= this.laps) return this._finish();
    }
    if (!this.loop && this.passed >= n) return this._finish();
    this.next = (this.next + 1) % n;
    this._states();
    this._guideTarget();
  }

  _finish() {
    this._states();
    if (this.guide) this.guide.setTarget(null);
    const total = this.time;
    const rank = (this.rank = 1 + this.bots.filter((b) => b.finished && b.finished < total).length);
    const rec = submitRecord(this.recKey, total, true);
    const lines = [
      { label: "기록", value: fmtTime(total) },
      { label: "순위", value: `${rank} / ${this.bots.length + 1}` },
    ];
    if (this.lapTimes.length) lines.push({ label: "베스트 랩", value: fmtTime(Math.min(...this.lapTimes)) });
    lines.push({ label: "최고 기록", value: fmtTime(records[this.recKey]) });
    const lim = this.tlim;
    if (lim) { lines.unshift({ label: "제한 시간", value: fmtTime(lim) }); return this.finish({ title: "침투 성공!", lines, record: rec, win: true, stars: total <= lim * 0.72 ? 3 : total <= lim * 0.86 ? 2 : 1 }); }
    this.finish({ title: rank === 1 ? "우승!" : "완주!", lines, record: rec, win: true, stars: rank === 1 ? 3 : rank === 2 ? 2 : 1 });
  }

  respawnPoint() {
    const g = this.lastGate;
    if (!g) return this.s.player.spawn;
    const pos = g.center(new THREE.Vector3()).addScaledVector(g.fwd, 1.5);
    const f = _a.copy(g.fwd); f.y = 0;
    if (f.lengthSq() < 0.01) f.set(0, 0, -1);
    return { pos, yaw: Math.atan2(-f.x, -f.z) };
  }

  _moveBots(dt) {
    if (!this.joined) return;
    const n = this.gates.length, me = this.s.player.body.pos, myD = dt > 0 && !this.cfg.story && this.state === "run" ? this._myD() : null;
    for (const b of this.bots) {
      if (dt > 0 && !b.finished) {
        // 앞쪽 곡률로 코너 속도 제한
        const u0 = this._u(b.d + 5), u1 = this._u(b.d + 11);
        this.curve.getTangentAt(u0, _t); this.curve.getTangentAt(u1, _t2);
        const kappa = _t.distanceTo(_t2) / 6;
        const sk = b.skill * (myD === null ? 1 : 1 - clamp((b.d - myD - 8) / 45, -0.4, 1) * 0.24), vmax = 31 * sk, alat = 30 * sk * sk + 4;   // 앞서면 조금 늦추고 뒤처지면 조금 서두른다
        const vt = Math.min(vmax, Math.sqrt(alat / Math.max(kappa, 1e-4)));
        b.v += clamp(vt - b.v, -24 * dt, 13 * b.skill * dt + 2 * dt);
        b.d += b.v * dt;
        const end = this.loop ? this.laps * this.L : this.L;
        if (b.d >= end) { b.d = end + 0.01; b.finished = this.time; this.s.hud.feed(`${b.name} 완주`, "#ffb86b"); }
      }
      const u = this._u(b.d);
      this.curve.getPointAt(u, b.pos);
      this.curve.getTangentAt(u, _t);
      // 좌우 간격을 두고 비행(게이트 근처에서는 중앙으로)
      _x.crossVectors(_t, UP).normalize();
      let near = 1;
      for (const sg of this.sGate) { const dd = Math.abs(((b.d % this.L) + this.L) % this.L - sg); near = Math.min(near, Math.min(dd, this.L - dd) / 9); }
      const k = clamp(near, 0.12, 1);
      b.pos.addScaledVector(_x, b.lat * k * 0.7).addScaledVector(UP, b.up * k * 0.56);   // 게이트가 커진 만큼 라이벌 간격도 조금 더 넓게
      // 내 기체와 겹치지 않게 옆으로 비켜 난다 (가까울수록 많이, 부드럽게)
      _a.copy(b.pos).sub(me); const al = _a.dot(_t); _a.addScaledVector(_t, -al); let pd = _a.length(); if (pd < 0.05) { _a.copy(_x).multiplyScalar(Math.sign(b.lat)); pd = 1; }
      _a.multiplyScalar(Math.max(0, 1.7 - pd) * clamp(1.6 - Math.abs(al) / 5, 0, 1) / pd);
      b.av.lerp(_a, dt ? Math.min(1, dt * 7) : 0); b.pos.add(b.av);
      // 자세: 진행 방향 + 뱅크 + 전진 기울기
      this.curve.getTangentAt(this._u(b.d + 2), _t2);
      const turn = _t.x * _t2.z - _t.z * _t2.x;
      b.roll += (clamp(turn * b.v * 0.9, -1.1, 1.1) - b.roll) * Math.min(1, dt * 6 + (dt ? 0 : 1));
      _z.copy(_t).negate();
      _x.crossVectors(UP, _z).normalize();
      _y.copy(UP).multiplyScalar(Math.cos(b.roll)).addScaledVector(_x, Math.sin(b.roll));
      _y.addScaledVector(_t, clamp(b.v / 40, 0, 0.7)).normalize();
      _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y);
      _m.makeBasis(_x, _y, _z);
      b.model.position.copy(b.pos);
      b.model.quaternion.setFromRotationMatrix(_m);
      b.model.userData.tick(dt, 0.35 + b.v / 45, this.s.time);
      // 진행도(순위 계산용)
      if (this.loop) {
        if (b.d < 0) b.count = b.d / 100;
        else {
          const lap = Math.floor(b.d / this.L), r = b.d - lap * this.L;
          let c = 0; for (const sg of this.sGate) if (sg <= r) c++;
          const s0 = this.sGate[c - 1], s1 = c < n ? this.sGate[c] : this.L;
          b.count = lap * n + c + (r - s0) / (s1 - s0);
        }
      } else {
        let c = 0; for (const sg of this.sGate) if (sg <= b.d) c++;
        const s0 = c ? this.sGate[c - 1] : 0, s1 = c < n ? this.sGate[c] : this.L + 1;
        b.count = c + (b.d - s0) / (s1 - s0);
      }
    }
  }

  _u(d) { return this.loop ? (((d % this.L) + this.L) % this.L) / this.L : clamp(d / this.L, 0, 1); }

  playerProgress() {
    const g = this.gates[this.next], n = this.gates.length;
    if (!g || this.state === "done") return this.passed + 1;
    const prev = this.lastGate ? this.lastGate.center(_a) : this.s.player.spawn.pos;
    const seg = Math.max(1, prev.distanceTo(g.center(_b)));
    return this.passed + clamp(1 - this.s.player.body.pos.distanceTo(_b) / seg, 0, 0.99);
  }

  update(dt) {
    super.update(dt);
    this._moveBots(this.state === "run" || this.state === "done" ? dt : 0);
    if (this.trails) {
      const p = this.s.player.body.pos; if (this.state !== "countdown") this.trails.push(0, p.x, p.y, p.z);
      if (this.joined) this.bots.forEach((b, i) => { if (!b.finished) this.trails.push(i + 1, b.pos.x, b.pos.y, b.pos.z); });
      this.trails.flush();
    }
    // 타임어택(스토리 침투 임무): 제한 시간을 넘기면 실패
    if (this.tlim && this.state === "run" && this.time > this.tlim) {
      if (this.guide) this.guide.setTarget(null);
      this.s.game.sound.play("fail");
      return this.finish({ title: "시간 초과", sub: "늦었어요. 경보가 울렸어요", win: false, stars: 0, lines: [{ label: "통과 게이트", value: `${this.passed} / ${this.gates.length * (this.loop ? this.laps : 1)}` }] });
    }
    // 다음 게이트는 일정한 밝기로 켠다 (깜박임 없음 — setState 가 정한 세기 그대로)
    this.cueT += dt;
    if (this.guide) this.guide.update(dt, this.s.time, this.s.player.body.pos, this.s.camera);
  }

  // HUD 목표: 다음 게이트 (방향 안내가 거리를 대신 보여 줄 때는 조준선 아래 거리판을 숨긴다)
  hudObjective() {
    const g = this.gates && this.gates[this.next];
    if (!g || this.state === "done") return null;
    const o = this._ob, n = this.gates.length;
    g.center(o.pos);
    o.label = `${g.type === "zone" ? "통과 지점" : "게이트"} ${this.next + 1}/${n}`;
    o.pill = !this._cueOff;
    return o;
  }

  hud(h) {
    const u = h.u, L = h.L, s = this.s, n = this.gates.length, g = h.g;
    this.hudCountdown(h);
    if (h.lvl === "off") return;
    const full = h.lvl === "full", run = this.state === "run";
    if (this.tlim) { const left = Math.max(0, this.tlim - this.time); h.timer(fmtTime(left), left < 10 ? "#ff6b5a" : "#fff", "#ff5a1f"); }
    else h.timer(fmtTime(this.time), "#fff", "#ff5a1f");

    // 왼쪽 위: 랩 · 게이트 진행 · 최고 기록
    const gi = this.loop ? (this.passed ? ((this.passed - 1) % n) + 1 : 0) : this.passed;
    const pw = (this.loop ? 184 : 204) * u, ph = (full ? 70 : 36) * u, x = L.l, y = L.t;
    h.plate(x, y, pw, ph, { accent: "#ff5a1f", skew: full ? 0.1 : 0.2 });
    h.text(this.loop ? "랩" : "구간", x + 20 * u, y + 20 * u, { size: 12, base: "middle", color: "#b4c2d4", shadow: false });
    h.text(this.loop ? `${Math.min(this.lap + 1, this.laps)}/${this.laps}` : "주행", x + (this.loop ? 44 : 52) * u, y + 19 * u, { size: this.loop ? 24 : 18, base: "middle", mono: this.loop, shadow: false });
    h.text(`${gi}/${n}`, x + pw - 12 * u, y + 19 * u, { size: 18, align: "right", base: "middle", mono: true, color: GREEN, shadow: false });
    if (!h.simple) h.text("게이트", x + pw - 12 * u - (String(gi).length + String(n).length + 1) * 11.5 * u, y + 20 * u, { size: 11, align: "right", base: "middle", color: "#b4c2d4", shadow: false });
    if (full) {
      // 게이트 진행 칸
      const bx = x + 16 * u, bw = pw - 32 * u, by = y + 36 * u, bh = 8 * u;
      if (n <= 24) {
        const gap = 2 * u, sw = (bw - gap * (n - 1)) / n, blink = 1;   // 다음 칸도 깜박이지 않고 늘 흰색
        for (let i = 0; i < n; i++) {
          const done = i < gi;
          const next = i === this.next && this.state !== "done";
          g.fillStyle = "#0a0f1c"; g.fillRect(bx + i * (sw + gap) - 1 * u, by - 1 * u, sw + 2 * u, bh + 2 * u);
          g.fillStyle = next ? (blink ? "#ffffff" : GREEN) : done ? GREEN : "rgba(255,255,255,0.18)";
          g.fillRect(bx + i * (sw + gap), by, sw, bh);
        }
      } else h.bar(bx, by, bw, bh, gi / n, GREEN);
      const best = records[this.recKey];
      h.text(`최고 ${best ? fmtTime(best) : "--:--.--"}`, x + 14 * u, y + 59 * u, { size: 12, base: "middle", color: "#ffd24a", shadow: false });
      if (this.lapTimes.length) h.text(`직전 랩 ${fmtTime(this.lapTimes[this.lapTimes.length - 1])}`, x + pw - 12 * u, y + 59 * u, { size: 11, align: "right", base: "middle", color: "#b4c2d4", shadow: false });
    }

    if (full && this.loop) this._map(h, x, y + ph + 8 * u, 118 * u);

    // 오른쪽 위: 순위
    if (this.bots.length && this.joined) {
      const my = this.playerProgress();
      const rank = 1 + this.bots.filter((b) => b.count > my).length, first = rank === 1;
      const rw = 118 * u, rh = 46 * u, rx = L.r - rw, ry = L.trY;
      h.plate(rx, ry, rw, rh, { accent: first ? "#ffd24a" : "#8fa0b8", side: "right", skew: 0.16 });
      h.text(`${rank}`, rx + 50 * u, ry + 25 * u, { size: 34, align: "right", base: "middle", color: first ? "#ffd24a" : "#fff", shadow: false });
      h.text(`/ ${this.bots.length + 1}위`, rx + 56 * u, ry + 29 * u, { size: 14, base: "middle", color: "#b4c2d4", shadow: false });
      // 이름은 바로 앞 라이벌 하나만 (여럿이 겹쳐 길을 가리지 않게)
      if (full) { let nb = null, nd = 90; for (const b of this.bots) { const d = b.pos.distanceTo(s.camera.position); if (b.count > my && d < nd) { nd = d; nb = b; } } if (nb) h.bracket(nb.pos, s.camera, 0.7, "rgba(255,184,107,0.9)", nb.name); }
    }

    // 다음 게이트 안내
    const gt = this.gates[this.next];
    this._cueOff = false;
    if (gt && this.state !== "done") {
      const c = gt.center(_a), d = c.distanceTo(s.player.body.pos);
      if (h.vis("gateArrow")) {
        // 통과 직후·출발 전에는 강조, 화면 밖이면 항상 큰 화살표로 방향·거리 표시
        const recent = this.cueT < 2.4 || this.state === "countdown";
        const pop = run ? clamp(1 - this.cueT / 0.45, 0, 1) : 0;
        const sc = h.cue(c, s.camera, { color: GREEN, dist: d, pop, force: recent });
        this._cueOff = !sc.on;
        if (sc.on) this._gateMark(h, sc);
      } else {
        const sc = h.project(c, s.camera, h._s);
        if (sc.on) this._gateMark(h, sc);
      }
    }
  }

  // 코스 지도: 지나온 길은 초록, 남은 길은 흰색 · 나(세모) · 라이벌(점) · 출발선
  _map(h, x, y, sz) {
    const g = h.g, u = h.u, P = this._mp || (this._mp = this.track.path || Array.from({ length: 120 }, (_, i) => this.curve.getPointAt(i / 120).toArray())); let M = this._mm;
    if (!M) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of P) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[2]); d = Math.max(d, q[2]); } M = this._mm = { cx: (a + b) / 2, cz: (c + d) / 2, r: Math.max(b - a, d - c) / 2 }; }
    const k = (sz / 2 - 9 * u) / M.r, X = (v) => x + sz / 2 + (v - M.cx) * k, Y = (v) => y + sz / 2 + (v - M.cz) * k;
    h.plate(x, y, sz, sz, { accent: "#8fa0b8", skew: 0 });
    const m = P.length, cur = this.guide && this.passed ? Math.round(this._u(this.guide.s || 0) * m) : 0;
    const run = (a, b, col, lw) => { g.beginPath(); for (let i = a; i <= b; i++) { const q = P[i % m]; i === a ? g.moveTo(X(q[0]), Y(q[2])) : g.lineTo(X(q[0]), Y(q[2])); } g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = "round"; g.stroke(); };
    run(0, m, "rgba(6,10,16,0.9)", 5 * u); run(cur, m, "rgba(232,238,246,0.85)", 2.2 * u); if (cur > 0) run(0, cur, GREEN, 2.2 * u);
    const p0 = P[0], p1 = P[1], a0 = Math.atan2(p1[2] - p0[2], p1[0] - p0[0]) + Math.PI / 2; g.beginPath(); g.moveTo(X(p0[0]) - Math.cos(a0) * 5 * u, Y(p0[2]) - Math.sin(a0) * 5 * u); g.lineTo(X(p0[0]) + Math.cos(a0) * 5 * u, Y(p0[2]) + Math.sin(a0) * 5 * u); g.strokeStyle = "#ff8a1e"; g.lineWidth = 2.6 * u; g.stroke();
    if (this.joined) this.bots.forEach((b, i) => { g.beginPath(); g.arc(X(b.pos.x), Y(b.pos.z), 2.2 * u, 0, Math.PI * 2); g.fillStyle = "#" + LEDS[i].toString(16).padStart(6, "0"); g.fill(); });
    const p = this.s.player.body.pos, f = this.s.camera.getWorldDirection(_b), a = Math.atan2(f.z, f.x), r = 6 * u, mx = X(p.x), my = Y(p.z); g.beginPath(); g.moveTo(mx + Math.cos(a) * r, my + Math.sin(a) * r); g.lineTo(mx + Math.cos(a + 2.5) * r, my + Math.sin(a + 2.5) * r); g.lineTo(mx + Math.cos(a - 2.5) * r, my + Math.sin(a - 2.5) * r); g.closePath(); h.fill2("#ffffff", 2);
  }

  // 화면 안의 다음 통과 지점: 멀 때만 작은 점 하나 (가까우면 지형 위의 면이 보인다)
  _gateMark(h, sc) {
    const g = h.g, u = h.u; if (this.gates[this.next].center(_a).distanceTo(this.s.player.body.pos) < 45) return;
    g.beginPath(); g.arc(sc.x, sc.y, 3.2 * u, 0, Math.PI * 2); h.fill2(GREEN, 2);
  }

  dispose() {
    for (const b of this.bots) { this.s.world.scene.remove(b.model); b.model.userData.dispose(); }
    if (this.trails) this.trails.dispose();
    if (this.guide) { this.guide.dispose(); this.guide = null; }
  }
}
