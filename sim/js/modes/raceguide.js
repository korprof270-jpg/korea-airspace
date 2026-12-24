// 레이싱 안내(월드)
//  · 길 화살표: 내 기체 바로 아래에서 시작해 레이싱 라인으로 이어지고, 다음 지점 너머까지 멀리 보여 준다. 급한 굽이 앞은 주황
//  · 코스 표지(긴 코스): 길 양옆의 깃발과 굽이 바깥쪽의 방향판. 땅 가까이 나는 구간에만 세운다
// 화살표는 설정 hud.guideLine 으로 켜고 끈다. 만든 것은 dispose() 에서 모두 치운다
import * as THREE from "../../vendor/three.module.min.js";
import { settings, clamp } from "../config.js";
import { gateTheme, gateClock } from "../world.js";

const MAXN = 44, SPACING = 4;   // 화살표 수 · 간격(m) → 약 175 m 앞까지
const FLOW = 7;                   // 흐르는 속도(m/s)
const DROP = 1.5;                 // 레이싱 라인보다 낮춰 위에서 내려다보이게 한다
const JOIN = 34;                  // 기체 밑에서 라인으로 붙는 거리(m)
const STEP = 3;                   // 라인 표본 간격(m)
const GREEN = new THREE.Color(0x25ff6a), ORANGE = new THREE.Color(0xff6a1e);

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _t = new THREE.Vector3(), _o = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _s = new THREE.Vector3();
const _m = new THREE.Matrix4(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

// 갈매기(＞) 모양 판. -Z 가 진행 방향, +Y 가 면. grow 만큼 부풀리면 외곽선용 껍질
function chevronGeo(grow = 0) {
  const g = grow, sh = new THREE.Shape();
  sh.moveTo(0, 0.55 + g * 1.5);
  sh.lineTo(0.85 + g, -0.15 + g * 0.4);
  sh.lineTo(0.85 + g, -0.5 - g);
  sh.lineTo(0, 0.2 - g * 1.2);
  sh.lineTo(-0.85 - g, -0.5 - g);
  sh.lineTo(-0.85 - g, -0.15 + g * 0.4);
  sh.closePath();
  const depth = 0.08 + g * 2, geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); geo.translate(0, -depth / 2, 0);
  return geo;
}

function boardTex() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 96; const g = c.getContext("2d");
  g.fillStyle = "#15181d"; g.fillRect(0, 0, 256, 96); g.strokeStyle = "#e8e4da"; g.lineWidth = 6; g.strokeRect(3, 3, 250, 90);
  g.strokeStyle = "#ff8a1e"; g.lineWidth = 17; g.lineJoin = "miter";
  for (let i = 0; i < 3; i++) { const x = 40 + i * 68; g.beginPath(); g.moveTo(x, 18); g.lineTo(x + 34, 48); g.lineTo(x, 78); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class RaceGuide {
  constructor(mode) {
    this.mode = mode; this.world = mode.s.world;
    const scene = this.world.scene, night = !!this.world.night, w = this.world;
    this.gate = null; this.junk = []; GREEN.setHex(gateTheme(w).c);   // 길 화살표도 맵 빛깔을 따른다

    // 레이싱 라인 표본: 자리 · 굽은 정도
    const L = mode.L, N = (this.N = Math.max(8, Math.round(L / STEP))); this.ds = L / N;
    this.P = new Float32Array((N + 1) * 3); this.K = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) { mode.curve.getPointAt(i / N, _p).toArray(this.P, i * 3); }
    for (let i = 0; i <= N; i++) {
      this.at((i - 2) * this.ds, _p); this.at(i * this.ds, _q); this.at((i + 2) * this.ds, _o);
      _t.subVectors(_q, _p).normalize(); _z.subVectors(_o, _q).normalize(); this.K[i] = _t.angleTo(_z) / (2 * this.ds);
    }

    this.geo = chevronGeo(0); this.hullGeo = chevronGeo(0.07);
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(night ? 1.15 : 1), fog: false });
    this.hullMat = new THREE.MeshBasicMaterial({ color: 0x14100a, side: THREE.BackSide, fog: false });
    this.inst = new THREE.InstancedMesh(this.geo, this.mat, MAXN);
    this.hull = new THREE.InstancedMesh(this.hullGeo, this.hullMat, MAXN);
    for (let i = 0; i < MAXN; i++) this.inst.setColorAt(i, GREEN);
    for (const m of [this.inst, this.hull]) { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.visible = false; }
    scene.add(this.inst, this.hull);
    if (mode.track.path) this._dress(w, scene);
  }

  // 라인 위 거리 s 의 자리
  at(s, out) {
    const L = this.mode.L, P = this.P, N = this.N; s = this.mode.loop ? ((s % L) + L) % L : clamp(s, 0, L);
    const f = s / this.ds, i = Math.min(N - 1, f | 0), k = f - i, a = i * 3;
    return out.set(P[a] + (P[a + 3] - P[a]) * k, P[a + 1] + (P[a + 4] - P[a + 1]) * k, P[a + 2] + (P[a + 5] - P[a + 2]) * k);
  }
  bend(s) { const L = this.mode.L; s = this.mode.loop ? ((s % L) + L) % L : clamp(s, 0, L); return this.K[Math.min(this.N, Math.round(s / this.ds))]; }

  // 길가 깃발과 굽이 방향판
  _dress(w, scene) {
    const posts = [], boards = [], L = this.mode.L, water = w.waterY ?? -1e9;
    const spot = (s, side, off, high) => {
      this.at(s - 2, _p); this.at(s + 2, _q); _t.subVectors(_q, _p).setY(0).normalize(); this.at(s, _p);
      for (const o of off) {
        const x = _p.x - _t.z * side * o, z = _p.z + _t.x * side * o, y = w.h(x, z);
        if (_p.y - y > high || _p.y - y < 0.5 || y < water + 0.2 || w.offLand(x, z)) continue;
        if (w.col.solidAt(_o.set(x, y + 1.6, z), 0.9)) continue;
        return { x, y, z, yaw: Math.atan2(-_t.x, -_t.z) };
      }
      return null;
    };
    let last = -99;
    for (let s = 0; s < L; s += 9) {
      this.at(s - 12, _p); this.at(s, _q); this.at(s + 12, _o); const ax = _q.x - _p.x, az = _q.z - _p.z, bx = _o.x - _q.x, bz = _o.z - _q.z;
      const turn = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);   // + : 오른쪽으로 굽는다
      if (Math.abs(turn) < 0.26 || s - last < 17) continue;
      const q = spot(s, turn > 0 ? -1 : 1, [13, 10, 7.5], 20); if (q) { boards.push({ ...q, r: turn > 0 }); last = s; }
    }
    for (let s = 14; s < L - 10; s += 27) for (const side of [-1, 1]) { const q = spot(s, side, [12, 9.5, 7], 15); if (q && !boards.some((b) => Math.hypot(b.x - q.x, b.z - q.z) < 5)) posts.push({ ...q, side }); }
    const add = (geo, mat, list, put, tint) => { if (!list.length) { geo.dispose(); mat.dispose(); return; } const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => { put(q); m.setMatrixAt(i, _m); if (tint) m.setColorAt(i, tint(q)); }); m.computeBoundingSphere(); scene.add(m); this.junk.push(m, geo, mat); };
    const e = new THREE.Euler(), q4 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), mk = (x, y, z, yaw, tilt = 0) => _m.compose(_s.set(x, y, z), q4.setFromEuler(e.set(tilt, yaw, 0, "YXZ")), one);
    const all = posts.map((q) => ({ ...q, h: 3.6 })).concat(boards.flatMap((b) => [-1.9, 1.9].map((d) => ({ ...b, x: b.x + Math.cos(b.yaw) * d, z: b.z - Math.sin(b.yaw) * d }))));
    add(new THREE.CylinderGeometry(0.06, 0.075, 3.8, 6), new THREE.MeshLambertMaterial({ color: 0x3a3f47 }), all, (q) => mk(q.x, q.y + 1.7, q.z, 0));
    // 깃발: 길 안쪽을 보는 세로 배너
    const fl = new THREE.Shape(); fl.moveTo(0, 0); fl.lineTo(0, 2.5); fl.quadraticCurveTo(0.95, 2.35, 0.9, 1.5); fl.lineTo(0.55, 0.1); fl.closePath();
    add(new THREE.ShapeGeometry(fl), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, emissive: 0x3a1c08, emissiveIntensity: w.night ? 1 : 0.4 }), posts, (q) => mk(q.x, q.y + 1.05, q.z, q.yaw + (q.side > 0 ? 0 : Math.PI)), (q) => _c.set(q.side > 0 ? 0xff7a22 : 0xe9e6df));
    const tex = boardTex(); this.junk.push(tex);
    for (const r of [true, false]) {
      const geo = new THREE.PlaneGeometry(4.6, 1.72); if (!r) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
      add(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: w.night ? 0.55 : 0.18 }), boards.filter((b) => b.r === r), (q) => mk(q.x, q.y + 2.7, q.z, q.yaw));
    }
    this.dress = { posts: posts.length, boards: boards.length };
  }

  // 다음 지점과 라인 구간[sA, sB]을 정한다 (gate=null 이면 숨김)
  setTarget(gate, sA = 0, sB = 1) { this.gate = gate || null; this.sA = sA; this.sB = sB; if (!gate) this.inst.visible = this.hull.visible = false; }

  // 내가 라인 어디쯤인지: 지금 구간 둘레에서 가장 가까운 자리
  find(pos) {
    let bs = this.sA, bd = 1e12;
    for (let s = this.sA - 24; s <= this.sB + 6; s += this.ds) { const d = this.at(s, _p).distanceToSquared(pos); if (d < bd) { bd = d; bs = s; } }
    this.off = Math.sqrt(bd); return (this.s = bs);
  }

  update(dt, time, pos, cam) {
    gateClock(dt);
    const g = this.gate; if (!g) return;
    let s0 = this.find(pos);
    const on = settings.hud.guideLine !== false && this.mode.state !== "done";
    this.inst.visible = this.hull.visible = on; if (!on) return;
    // 지점을 비껴 지나쳤으면 그 지점 앞으로 돌아가는 길을 보여 준다
    g.center(_q); const past = (pos.x - _q.x) * g.fwd.x + (pos.y - _q.y) * g.fwd.y + (pos.z - _q.z) * g.fwd.z > 0.4 && s0 > this.sB - 40; if (past) s0 = this.sB - 26;
    const w = this.world, L = this.mode.L, end = this.mode.loop ? 1e9 : L, join = Math.min(60, JOIN + this.off * 0.4);
    this.at(s0, _o); _o.set(pos.x - _o.x, pos.y - 0.2 - _o.y, pos.z - _o.z);   // 라인에서 벗어난 만큼
    const f = (time * FLOW) % SPACING, line = (d, out) => { this.at(s0 + d, out); const k = clamp(1 - d / join, 0, 1), e = k * k * (3 - 2 * k); out.addScaledVector(_o, e); out.y = Math.max(out.y - DROP, w.h(out.x, out.z) + 0.4); return out; };
    let n = 0;
    for (let i = 0; i < MAXN; i++) {
      const d = 3.2 + f + i * SPACING; if (s0 + d > end - 1) break;
      line(d, _p); line(d + 2.5, _q); _t.subVectors(_q, _p); if (_t.lengthSq() < 1e-4) continue; _t.normalize();
      const dc = _p.distanceTo(cam.position);
      const sc = clamp((d - 2) / 4, 0, 1) * clamp((MAXN * SPACING - d) / 30, 0, 1) * clamp(0.95 + dc / 60, 0.95, 2.8) * clamp((dc - 2.4) / 3, 0, 1); if (sc < 0.02) continue;
      // 바닥에 눕혀 놓은 듯한 화살표를 카메라 쪽으로 조금만 세운다 (멀리서도 모양이 읽힌다)
      _z.copy(_t).negate(); _y.copy(cam.position).sub(_p).normalize().multiplyScalar(0.55).add(UP); _y.addScaledVector(_t, -_y.dot(_t)); if (_y.lengthSq() < 0.01) _y.set(1, 0, 0); _y.normalize();
      _x.crossVectors(_y, _z);
      _m.makeBasis(_x, _y, _z).scale(_s.setScalar(sc)).setPosition(_p);
      this.inst.setMatrixAt(n, _m); this.hull.setMatrixAt(n, _m);
      this.inst.setColorAt(n, _c.copy(GREEN).lerp(ORANGE, clamp((Math.max(this.bend(s0 + d), this.bend(s0 + d + 8)) - 0.018) / 0.022, 0, 1)));
      n++;
    }
    this.inst.count = this.hull.count = n;
    this.inst.instanceMatrix.needsUpdate = this.hull.instanceMatrix.needsUpdate = this.inst.instanceColor.needsUpdate = true;
  }

  dispose() {
    const scene = this.world.scene; scene.remove(this.inst, this.hull); this.inst.dispose(); this.hull.dispose();
    for (const o of [this.geo, this.hullGeo, this.mat, this.hullMat]) o.dispose();
    for (const o of this.junk) { if (o.isObject3D) scene.remove(o); o.dispose(); }
  }
}
