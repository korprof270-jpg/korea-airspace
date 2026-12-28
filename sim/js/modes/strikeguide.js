// 돌파 작전 · 길 안내선 (설정 "길 안내선" settings.hud.pathGuide, 기본 켜짐) — 사용자 피드백 "미션 위치가 실내에서 기둥으로 보니 벽 뚫고 보여서 위치가 어디인지 가늠이 안돼"
//  · 다음 구역(이동 단계)·임무 목표(교전 중 45m 밖)까지 실제로 갈 수 있는 길을 잡아, 그 길 위에 빛 갈매기 화살표(＞)만 띄운다 (잇는 선 없음 — 사용자 요청)
//    - 실내 맵(def.indoor): 2m 격자 길 찾기. 열린 칸(지하 방·터널, def._cave 또는 def.land)만, 기둥·열차 같은 충돌체를 피하고, 벽에서 먼 가운데·주 비행로(LANES) 칸을 더 좋아한다
//      지상 출구 광장(def.surface)과 층이 다르면 비상 수직구로 오르내린다 (수직 구간은 화살표가 위·아래를 가리킨다)
//    - 실외 맵: 주 비행로 그래프(strikeroute.js) 길을 지형 위 5m 로
//    - 화살표는 조종석 가운데 바로 앞에서 나와 길에 합쳐지고 150m 앞까지 보인다(가까이는 작게, 멀리서는 서서히), 1.8초에 한 칸씩 앞으로 천천히 흐른다(깜빡임 없음). 보통 깊이 판정 → 벽 너머로 비치지 않는다
//    - 길에서 40m 넘게 벗어나거나 목표가 옮겨 가면 다시 잡는다
//  · HUD: 다음 꺾임 안내("← 왼쪽 터널 · 32m", "↑ 수직구로 상승") · 길 따라 남은 거리 · 층 차이("▲ 위층 +24m")
//  · 목표 표시: 화면 안 목표에 마름모 — 보이면 꽉 찬 마름모, 벽 뒤면 속이 빈 흐린 점선 마름모 + "벽 뒤" (실내는 길 따라 거리)
//  strike.js 는 installGuide(StrikeMode.prototype) 한 줄로 붙인다 (update·hud·hudObjective·dispose 를 감싼다)
import * as THREE from "../../vendor/three.module.min.js";
import { clamp, settings } from "../config.js";
import { LANES } from "./strikelanes.js";

const V3 = THREE.Vector3;
const CS = 2;                     // 길 찾기 격자 칸(m)
const SHOW0 = 6, SHOW1 = 7.5, HIDE0 = 120, HIDE1 = 150;   // 화살표: 길 따라 6→9m 에서 나타나고 120→150m 에서 사라진다
const CYCLE = 1.8;                // 화살표가 한 칸 흐르는 시간(초)
const STRAY = 40;                 // 길에서 이만큼 벗어나면 다시 잡는다(m)
const MAXN = 44;                  // 화살표 최대 수
const COL = new THREE.Color(0xc8fbff);
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _m4 = new THREE.Matrix4(), _col = new THREE.Color();
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ── 실내 길 찾기 격자 (맵마다 한 번) ──
class NavGrid {
  constructor(w, lanes) {
    const def = w.def, cv = def._cave, col = w.col;
    const half = (this.half = cv ? 220 : Math.ceil((def.size || 220) / CS) * CS), N = (this.N = (half * 2) / CS);
    const ny = (this.y = new Float32Array(N * N)), fl = (this.f = new Float32Array(N * N)), ok = (this.ok = new Uint8Array(N * N));
    const p = new V3();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -half + (i + 0.5) * CS, z = -half + (j + 0.5) * CS, k = j * N + i;
      let f, c;
      if (cv) { const q = cv.idx(x, z); if (q < 0 || cv.ceil[q] <= 0) continue; f = cv.floor[q]; c = cv.ceil[q]; }
      else {
        if (def.land && !def.land(x, z)) continue;
        f = w.h(x, z); p.set(x, f + 1, z); c = f + 30;
        for (let y = f + 3; y < f + 30; y += 2) { p.y = y; if (col.solidAt(p, 0.2)) { c = y; break; } }
      }
      const H = Math.min(c - f, 60);
      if (H < 4) continue;
      // 나는 높이: 방 높이 40%(3~8m). 막혀 있으면(열차·기둥 받침) 70% 높이로, 그래도 막히면 못 지나는 칸
      //  안내선은 바닥 가까이(2~2.5m, 위에서 내려다보는 바닥 화살표)에 그리고, 낮은 장애물(열차 등) 위 칸은 그 윗면 높이로
      for (const y of [f + clamp(H * 0.33, 3, 7), f + Math.min(H * 0.7, 10)]) { p.set(x, y, z); if (!col.solidAt(p, 1.0)) { ny[k] = y; fl[k] = f; ok[k] = 1; break; } }
      if (ok[k]) { let y = f + clamp(H * 0.12, 2, 2.5); p.set(x, y, z); while (y < ny[k] && col.solidAt(p, 0.6)) { y += 1; p.y = y; } ny[k] = Math.min(y, ny[k]); }
    }
    // 벽까지 거리(칸, 최대 10): 막힌 칸에서 퍼지는 너비 우선
    const clr = (this.clr = new Uint8Array(N * N).fill(10)), q = new Int32Array(N * N);
    let h0 = 0, h1 = 0;
    for (let k = 0; k < N * N; k++) if (!ok[k]) { clr[k] = 0; q[h1++] = k; }
    while (h0 < h1) {
      const k = q[h0++], i = k % N, j = (k / N) | 0, d = clr[k] + 1;
      if (d >= 10) continue;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const kk = jj * N + ii; if (clr[kk] > d) { clr[kk] = d; q[h1++] = kk; }
      }
    }
    // 주 비행로 근처 칸(6m 안)은 조금 더 좋아한다 → 유도등 터널을 따른다
    const ln = (this.lane = new Uint8Array(N * N));
    for (const L of lanes || []) for (let s = 0; s < L.length - 1; s++) {
      const [ax, az] = L[s], [bx, bz] = L[s + 1], len = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t <= len; t += 1) {
        const x = ax + ((bx - ax) * t) / Math.max(len, 1e-3), z = az + ((bz - az) * t) / Math.max(len, 1e-3);
        for (let dz = -6; dz <= 6; dz += 2) for (let dx = -6; dx <= 6; dx += 2) { const k = this.idx(x + dx, z + dz); if (k >= 0) ln[k] = 1; }
      }
    }
    this.g = new Float32Array(N * N); this.from = new Int32Array(N * N); this.seen = new Uint32Array(N * N); this.shut = new Uint32Array(N * N); this.stamp = 0;
  }
  idx(x, z) { const i = Math.floor((x + this.half) / CS), j = Math.floor((z + this.half) / CS), N = this.N; return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; }
  cx(k) { return -this.half + ((k % this.N) + 0.5) * CS; }
  cz(k) { return -this.half + (((k / this.N) | 0) + 0.5) * CS; }
  // (x, z) 에서 가장 가까운 지날 수 있는 칸 (24m 안)
  near(x, z) {
    const k0 = this.idx(x, z);
    if (k0 >= 0 && this.ok[k0]) return k0;
    let best = -1, bd = 1e9;
    for (let r = 1; r <= 12 && best < 0; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const k = this.idx(x + di * CS, z + dj * CS); if (k < 0 || !this.ok[k]) continue;
      const d = di * di + dj * dj; if (d < bd) { bd = d; best = k; }
    }
    return best;
  }
  // A*: 칸 번호 목록 (못 찾으면 null)
  find(s, t) {
    if (s < 0 || t < 0) return null;
    const N = this.N, g = this.g, from = this.from, seen = this.seen, shut = this.shut, ok = this.ok, clr = this.clr, ln = this.lane;
    const st = ++this.stamp, tx = t % N, tz = (t / N) | 0;
    const hk = [], hv = [];
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hv[p] <= v) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    const pop = () => {
      const top = hk[0], lk = hk.pop(), lv = hv.pop(), n = hk.length;
      if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hv[c + 1] < hv[c]) c++; if (hv[c] >= lv) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; }
      return top;
    };
    const H = (k) => Math.hypot((k % N) - tx, ((k / N) | 0) - tz) * 0.9;
    seen[s] = st; g[s] = 0; from[s] = -1; push(s, H(s));
    let n = 0;
    while (hk.length && n++ < 400000) {
      const k = pop();
      if (k === t) break;
      if (shut[k] === st) continue;   // 이미 닫은 칸(더 나쁜 값으로 다시 들어온 것)
      shut[k] = st;
      const i = k % N, j = (k / N) | 0, gk = g[k];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const kk = jj * N + ii; if (!ok[kk]) continue;
        if (di && dj && (!ok[j * N + ii] || !ok[jj * N + i])) continue;   // 모서리 자르지 않기
        const c = (di && dj ? 1.4142 : 1) * (1 + 2.2 / clr[kk]) * (ln[kk] ? 0.8 : 1);
        const v = gk + c;
        if (seen[kk] === st && g[kk] <= v) continue;
        seen[kk] = st; g[kk] = v; from[kk] = k; push(kk, v + H(kk));
      }
    }
    if (seen[t] !== st) return null;
    const out = [];
    for (let k = t; k >= 0; k = from[k]) out.push(k);
    return out.reverse();
  }
}

// 꺾은선 점을 (거의) 일정 간격으로 다시 찍는다
function resample(P, step) {
  const out = [P[0].clone()];
  let carry = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], L = a.distanceTo(b);
    let t = step - carry;
    while (t <= L) { out.push(a.clone().lerp(b, t / L)); t += step; }
    carry = L - (t - step);
  }
  if (out[out.length - 1].distanceTo(P[P.length - 1]) > 0.3) out.push(P[P.length - 1].clone());
  return out;
}
// 점 목록 단순화 (더글러스-포이커, 수평·수직 모두)
function simplify(P, eps) {
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const st = [[0, P.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let best = -1, bd = eps;
    _a.subVectors(P[b], P[a]); const L2 = _a.lengthSq() || 1;
    for (let i = a + 1; i < b; i++) {
      _b.subVectors(P[i], P[a]); const t = clamp(_b.dot(_a) / L2, 0, 1);
      const d = _c.copy(P[a]).addScaledVector(_a, t).distanceTo(P[i]);
      if (d > bd) { bd = d; best = i; }
    }
    if (best >= 0) { keep[best] = 1; st.push([a, best], [best, b]); }
  }
  return P.filter((_, i) => keep[i]);
}

export class StrikeGuide {
  constructor(m) {
    this.m = m; this.w = m.s.world;
    this.indoor = !!this.w.def.indoor;
    this.P = null; this.S = null;   // 길 꺾은선(촘촘) · 누적 길이
    this.ev = [];                    // 꺾임·수직 구간 안내 [{ s, text, up }]
    this.goal = null; this.gp = new V3(); this.gy = 0; this.gr = 0;
    this.sMe = 0; this.left = 0; this.ahead = new V3(); this.recT = 0; this.objT = 0; this.losT = 0; this.losV = true;
    this._ob = { pos: null }; this._f0 = new V3(); this._fw = new V3(); this._f1 = new V3(); this._f2 = new V3(); this._f3 = new V3();
    // 화살표: 평평한 갈매기 하나(+z 를 가리킴)를 인스턴스로
    const sh = new THREE.Shape([[0, 0.62], [1, -0.12], [1, -0.56], [0, 0.18], [-1, -0.56], [-1, -0.12]].map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ShapeGeometry(sh); geo.rotateX(Math.PI / 2);   // 모양의 y(앞) → +z
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAXN);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, COL);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.count = 0; this.mesh.userData.keep = true;
    this.w.scene.add(this.mesh);
    this.size = this.indoor ? 2.1 : 3; this.gap = this.indoor ? 5 : 9;
  }
  get on() { return !(settings.hud && settings.hud.pathGuide === false); }
  get nav() {
    if (this._nav === undefined) {
      const t0 = performance.now();
      this._nav = this.indoor ? new NavGrid(this.w, LANES[this.m.s.map.id] || []) : null;
      this.navMs = performance.now() - t0;
    }
    return this._nav;
  }

  // 지금 안내할 목표: 이동 단계 = 다음 구역, 교전 = 임무 목표(45m 밖일 때)
  _goal(dt) {
    const m = this.m, me = m.me;
    if (!m.st || !m.target || m.state !== "run" || !me.alive || m.out || m.cut || m.endT > 0) return null;
    if (m.phase !== "rest" && m.phase !== "fight") return null;
    if ((this.objT -= dt) <= 0 || this._ph !== m.phase || this._si !== m.si) {
      this.objT = 0.5; this._ph = m.phase; this._si = m.si;
      const o = m.missionObjective(this._ob);
      this.css = (o && o.color) || "#8ff4ff";
      this._fg = m.phase === "fight" && o && o.pos && o.pos.distanceTo(me.pos) > 45 ? { p: o.pos, r: 8, zone: false } : null;
    }
    if (m.phase === "rest") { const gg = m.gateGoal(); if (gg) return { p: gg.pos, r: 10, zone: false }; const vg = m.viaGoal && m.viaGoal(); if (vg) return { p: vg.p, r: 55, zone: true, zi: vg.zi }; return { p: m.target, r: m.enterR || 50, zone: true }; }   // 장벽이 막고 있으면 그 목표로 안내
    return this._fg;
  }
  // 층: 지상 출구 광장 위인가 (def.surface)
  _top(p) { const S = this.w.def.surface; return !!S && p.y > S.y - 4 && (!S.rect || (p.x >= S.rect[0] && p.x <= S.rect[1] && p.z >= S.rect[2] && p.z <= S.rect[3])); }

  // 길 다시 잡기
  _plan(from) {
    const g = this.goal, w = this.w, G = g.p, S = w.def.surface, nav = this.nav;
    let pts = [];
    this.viaShaft = false;
    const ground = (x, z, up = 3) => new V3(x, w.h(x, z) + up, z);
    const gridLeg = (a, bx, bz) => {   // 실내 격자 길: a → (bx, bz)
      const path = nav.find(nav.near(a.x, a.z), nav.near(bx, bz));
      if (!path) return [a.clone(), new V3(bx, a.y, bz)];
      const out = path.map((k) => new V3(nav.cx(k), nav.y[k], nav.cz(k)));
      // 칸 계단을 고르게: 이웃 평균 (끝점은 그대로)
      for (let it = 0; it < 3; it++) for (let i = 1; i < out.length - 1; i++) { const p = out[i]; p.x = (out[i - 1].x + p.x * 2 + out[i + 1].x) / 4; p.z = (out[i - 1].z + p.z * 2 + out[i + 1].z) / 4; p.y = (out[i - 1].y + p.y * 2 + out[i + 1].y) / 4; }
      const a2 = a.clone(); if (Math.abs(a2.y - out[0].y) < 15) a2.y = out[0].y;   // 바닥에 앉아 있을 때 첫 구간이 '상승' 안내가 되지 않게
      out.unshift(a2);
      return out;
    };
    if (nav) {
      const sh = S && S.shaft, meTop = this._top(from), gTop = sh && G.y > S.y - 6;
      const navY = (x, z, d) => { const k = nav.near(x, z); return k >= 0 ? nav.y[k] : d; };
      if (sh && meTop !== gTop) {   // 층이 다르면 비상 수직구로
        this.viaShaft = true;
        const bot = new V3(sh.x, sh.y0 + 2.5, sh.z), top = new V3(sh.x, S.y + 3, sh.z);
        if (!meTop) {
          const inShaft = Math.hypot(from.x - sh.x, from.z - sh.z) < 9;
          pts = inShaft ? [from.clone()] : gridLeg(from, sh.x, sh.z);
          if (!inShaft || from.y < bot.y) pts.push(bot);
          pts.push(top, new V3(G.x, S.y + 2.5, G.z));
        } else {
          pts = [from.clone(), top, bot];
          pts = pts.concat(gridLeg(bot, G.x, G.z).slice(1));
        }
      } else if (meTop) pts = [from.clone(), new V3(G.x, S.y + 2.5, G.z)];
      else pts = gridLeg(from, G.x, G.z);
      this.gy = gTop ? S.y + 2.5 : navY(G.x, G.z, G.y + 2.5);
    } else {
      const m = this.m, zi = g.zone && g.zi !== undefined && m.route ? g.zi : g.zone && m.st.zi !== undefined && m.route ? m.st.zi : -1;
      const path = zi >= 0 ? m.route.path(from.x, from.z, zi) : [[G.x, G.z]];
      pts = [from.clone()].concat(path.map(([x, z]) => ground(x, z)));
      pts[pts.length - 1].set(G.x, Math.max(G.y, w.h(G.x, G.z)) + 3, G.z);
      pts = resample(pts, 3);
      pts[0].y = Math.min(pts[0].y, w.h(pts[0].x, pts[0].z) + 3);
      for (const p of pts) p.y = Math.max(p.y, w.h(p.x, p.z) + 3);
      for (let it = 0; it < 4; it++) for (let i = 1; i < pts.length - 1; i++) pts[i].y = Math.max(w.h(pts[i].x, pts[i].z) + 2.5, (pts[i - 1].y + pts[i].y * 2 + pts[i + 1].y) / 4);
      this.gy = pts[pts.length - 1].y;
    }
    let P = resample(pts, 2);
    // 가까운 길목까지 뒤로 갔다가 내 옆을 다시 지나는 되돌이는 잘라낸다: 앞쪽 200m 안에서 나와 가까운 마지막 자리부터 시작
    if (!nav) { let j = 0; for (let i = 1; i < Math.min(P.length - 2, 100); i++) if (Math.hypot(P[i].x - from.x, P[i].z - from.z) < 16) j = i; if (j > 6) P = [P[0]].concat(P.slice(j + 3)); }
    // 목표 구역 안에서 구조물(요새 등)에 닿으면 거기서 끝낸다 (안내선이 건물 속으로 들어가지 않게)
    { const R = g.zone ? this.m.enterR || 50 : 12, col = w.col; const cut = P.findIndex((p, i) => i > 2 && Math.hypot(p.x - G.x, p.z - G.z) < R && col.blocked(p, 0.5)); if (cut > 2) P = P.slice(0, cut); }
    const Sx = new Float32Array(P.length);
    for (let i = 1; i < P.length; i++) Sx[i] = Sx[i - 1] + P[i].distanceTo(P[i - 1]);
    this.P = P; this.S = Sx; this.sMe = 0; this._iMe = 0; this.gp.copy(G);
    // 꺾임·수직 구간 안내
    const V = simplify(P, this.indoor ? 3.5 : 8), ev = (this.ev = []);
    const sAt = (v) => Sx[P.indexOf(v)];
    for (let i = 1; i < V.length; i++) {
      const a = V[i - 1], b = V[i]; _a.subVectors(b, a); const L = _a.length(), dy = _a.y;
      if (L > 6 && Math.abs(dy) > 12 && Math.abs(dy) > L * 0.7) { ev.push({ s: sAt(a), s1: sAt(b), dy, text: dy > 0 ? (this.indoor ? "↑ 수직구로 상승" : "↑ 위로 상승") : this.indoor ? "↓ 수직구로 하강" : "↓ 아래로 하강", up: true }); continue; }
      if (i >= V.length - 1) continue;
      const c = V[i + 1]; _b.subVectors(c, b);
      if (Math.abs(_b.y) > _b.length() * 0.7) continue;   // 다음이 수직 구간이면 그쪽 안내가 맡는다
      const ax = _a.x, az = _a.z, bx = _b.x, bz = _b.z, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la < 2 || lb < 2) continue;
      const cr = (ax * bz - az * bx) / (la * lb), dt = (ax * bx + az * bz) / (la * lb), ang = Math.atan2(cr, dt) * 57.3;
      if (Math.abs(ang) < 32) continue;
      const word = this.indoor ? "터널" : "";
      ev.push({ s: sAt(b), text: ang < 0 ? `← 왼쪽${word ? " " + word : "으로"}` : `→ 오른쪽${word ? " " + word : "으로"}`, sharp: Math.abs(ang) > 100 });
    }
  }

  // 길 위 거리 s 의 점·방향
  _at(s, out, dir) {
    const P = this.P, S = this.S;
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (S[mid] <= s) lo = mid; else hi = mid; }
    const L = S[hi] - S[lo] || 1, t = clamp((s - S[lo]) / L, 0, 1);
    out.copy(P[lo]).lerp(P[hi], t);
    if (dir) { const a = Math.max(0, lo - 1), b = Math.min(P.length - 1, hi + 1); dir.subVectors(P[b], P[a]).normalize(); }
    return out;
  }

  update(dt) {
    const m = this.m, me = m.me;
    const g = (this.goal = this._goal(dt));
    this.lvlOn = !!(m.s.hud && m.s.hud.lvl !== "off");
    const show = g && this.on && this.lvlOn;
    if (!g) { this.P = null; this.mesh.count = 0; return; }
    // 길 다시 잡기: 목표가 바뀌었거나 옮겨 갔거나, 길에서 벗어났거나
    this.recT -= dt;
    const moved = !this.P || this.gp.distanceTo(g.p) > (g.zone ? 4 : 25);
    if (moved && (!this.P || this.recT <= 0 || g.zone)) { this._plan(me.pos); this.recT = g.zone ? 0.5 : 2; }
    // 내 위치를 길에 투영 (지난 자리 근처부터, 뒤로는 조금만)
    const P = this.P, S = this.S;
    let best = -1, bd = 1e18;
    const i0 = Math.max(0, this._iMe - 30 || 0), i1 = Math.min(P.length - 1, (this._iMe || 0) + 120);
    for (let i = i0; i <= i1; i++) { const d = P[i].distanceToSquared(me.pos); if (d < bd) { bd = d; best = i; } }
    if (Math.sqrt(bd) > STRAY * 0.6) for (let i = 0; i < P.length; i++) { const d = P[i].distanceToSquared(me.pos); if (d < bd) { bd = d; best = i; } }
    this._iMe = best; this.sMe = S[best];
    // 길에서 벗어나면 다시 잡는다 (크게 벗어나면 — 다시 출격 등 — 곧바로)
    if (Math.sqrt(bd) > STRAY && (this.recT <= 0 || Math.sqrt(bd) > STRAY * 2)) { this._plan(me.pos); this.recT = 1; this._iMe = 0; this.sMe = 0; }
    const Lt = this.S[this.S.length - 1];
    this.left = Math.max(0, Lt - this.sMe - (g.zone ? m.enterR || 50 : 0));
    for (const e of this.ev) if (e.up) this.left = Math.max(this.left, e.s1 - this.sMe);   // 수직구를 다 오르기 전에는 구역에 든 것이 아니다
    this._at(Math.min(Lt, this.sMe + 30), this.ahead);
    this._draw(show);
  }

  // 화살이 지나는 선: 조종석 가운데 바로 앞(계기판 바로 위)에서 시작해, 보는 쪽으로 나갔다가 J m 앞에서 길에 합쳐진다.
  //  길이 옆이나 뒤에 있어도 화살은 늘 화면 가운데에서 나와 가야 할 쪽으로 휜다
  _flow(r, J, out, dir) {
    if (r >= J) return this._at(this.sMe + r, out, dir);
    const t = clamp((r - SHOW0) / (J - SHOW0), 0, 1) ** 1.4, u = 1 - t, A = this._f0, B = this._f1, C = this._f2, D = this._f3;
    out.set(0, 0, 0).addScaledVector(A, u * u * u).addScaledVector(B, 3 * u * u * t).addScaledVector(C, 3 * u * t * t).addScaledVector(D, t * t * t);
    dir.set(0, 0, 0).addScaledVector(A, -u * u).addScaledVector(B, u * u - 2 * u * t).addScaledVector(C, 2 * u * t - t * t).addScaledVector(D, t * t).normalize();
    return out;
  }
  _draw(show) {
    const cam = this.m.s.camera, mesh = this.mesh;
    if (!show || !cam) { mesh.count = 0; return; }
    const S = this.S, Lt = S[S.length - 1], s0 = this.sMe, gap = this.gap * 0.7, sz = this.size;
    const ph = ((this.m.s.time / CYCLE) % 1) * gap;
    let n = 0;
    const J = Math.min(this.indoor ? 16 : 40, Lt - s0 - 1);
    if (J < SHOW0 + 2) { mesh.count = 0; return; }   // 다 왔다
    { const f = cam.getWorldDirection(this._fw), up = _c.set(0, 1, 0).applyQuaternion(cam.quaternion);
      // 시작점: 계기판 바로 위(시선 27도 아래). 낮게 날면 땅에 묻히지 않게 그만큼 가까이서 작게 시작한다
      const lk = this._lk = clamp((cam.position.y - this.w.h(cam.position.x, cam.position.z) - 0.25) / 2.7, 0.3, 1), k = J * 0.3;
      this._f0.copy(cam.position).addScaledVector(f, 5 * lk).addScaledVector(up, -2.6 * lk); this._f1.copy(this._f0).addScaledVector(f, k);
      this._at(s0 + J, this._f3, _d); this._f2.copy(this._f3).addScaledVector(_d, -k);
      // 갈 곳이 뒤쪽이면 가까운 옆으로 돌아 나간다 (머리 위로 넘어가지 않게)
      { const to = _b.subVectors(this._f3, cam.position).setY(0).normalize(), fx = f.x, fz = f.z, q = Math.hypot(fx, fz) || 1, back = clamp(0.3 - (to.x * fx + to.z * fz) / q, 0, 1); if (back > 0) { const sd = (-fz * to.x + fx * to.z) >= 0 ? 1 : -1, w = back * J * 0.75 * sd; this._f1.x += (-fz / q) * w * 0.25; this._f1.z += (fx / q) * w * 0.25; this._f2.x += (-fz / q) * w; this._f2.z += (fx / q) * w; } }
      for (const p of [this._f0, this._f1, this._f2]) p.y = Math.max(p.y, this.w.h(p.x, p.z) + (p === this._f0 ? 0.2 : 1.2)); }
    for (let s = Math.floor((s0 + SHOW0) / gap) * gap + ph; s < Math.min(Lt - 2, s0 + HIDE1) && n < MAXN; s += gap) {
      const r = s - s0; if (r < SHOW0) continue;
      const k = smooth(SHOW0, SHOW1, r) * (1 - smooth(HIDE0, HIDE1, r)) * smooth(0, 6, Lt - s);
      if (k <= 0.01) continue;
      this._flow(r, J, _a, _d);
      if (_d.dot(this._fw) < 0 && _a.distanceTo(cam.position) < 10 && r > J * 0.5) continue;   // 되돌아오는 부분은 내 코앞을 스치지 않게
      this._frame(_a, _d, cam);   // _c = 면의 법선, _e = 옆
const z = sz * Math.min(1, clamp(_a.distanceTo(cam.position) / 5.6, 0.3, 1) * 0.3 + Math.max(0, _a.distanceTo(cam.position) - SHOW0) / 40);   // 코앞은 작게 — 앞을 가리지 않는다
      _m4.makeBasis(_e.multiplyScalar(z), _c, _b.copy(_d).multiplyScalar(z)); _m4.setPosition(_a);
      mesh.setMatrixAt(n, _m4);
      mesh.setColorAt(n, _col.copy(COL).multiplyScalar(1.5 * k));
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // 화살의 면: 길 방향 d 를 축으로, 법선은 '위 + 카메라 쪽 절반' 에서 d 성분을 뺀 것
  //  → 수평 구간은 바닥에 누운 화살(길을 따라 봐도 옆면만 보이지 않는다), 수직 구간은 카메라를 향해 선 화살
  _frame(p, d, cam) {
    _b.subVectors(cam.position, p).normalize();
    _c.set(0, 1, 0).addScaledVector(_b, 1.3);
    _c.addScaledVector(d, -_c.dot(d));
    if (_c.lengthSq() < 1e-5) _c.set(1, 0, 0).addScaledVector(d, -d.x);
    _c.normalize();
    _e.crossVectors(_c, d).normalize();
  }

  // 다음 안내 (거리 포함) — 시험 도구도 읽는다
  next() {
    if (!this.P) return null;
    const e = this.ev.find((x) => (x.up ? x.s1 - 3 : x.s) > this.sMe + 2);
    if (e && e.up && this.sMe >= e.s - 2) return { text: e.text, d: Math.max(0, e.s1 - this.sMe), up: true, climb: true };   // 수직구 안: 남은 높이
    if (e) return { text: e.text, d: e.s - this.sMe, up: !!e.up };
    return { text: "↑ 직진", d: this.left, end: true };
  }
  // 목표 쪽 점: 화면 화살표(cue)가 가리킬 곳 — 길 따라 30m 앞
  cuePoint() { return this.P ? this.ahead : null; }

  hud(h) {
    const m = this.m, g = this.goal;
    if (!g || !this.P || h.lvl === "off") return;
    const u = h.u, cam = m.s.camera, me = m.me;
    // 목표 마름모: 보이면 꽉 차게, 벽 뒤면 속 빈 점선
    const gp = _a.set(g.p.x, this.indoor || g.zone ? this.gy : g.p.y, g.p.z), css = this.css || "#8ff4ff";
    const lp = this._losP || (this._losP = new V3(1e9, 0, 0));
    if (m.s.time - this.losT > 0.25 || m.s.time < this.losT || lp.distanceToSquared(cam.position) > 9) {   // 목표 자리(바닥 화살 높이·5m 위·구역이면 반경 안쪽 네 점) 가운데 하나라도 보이면 '보임'
      this.losT = m.s.time; lp.copy(cam.position); const col = m.s.world.col, R = g.zone ? Math.min(14, (m.enterR || 40) * 0.3) : 0;
      this.losV = false;
      for (const [ox, oy, oz] of [[0, 0, 0], [0, 5, 0], [R, 2, 0], [-R, 2, 0], [0, 2, R], [0, 2, -R]]) { if (!R && ox + oz) continue; if (col.visible(cam.position, _b.set(gp.x + ox, gp.y + oy, gp.z + oz), 1.5)) { this.losV = true; break; } }
    }
    const s = h.project(gp, cam, this._s || (this._s = {}));
    if (s.on && (g.zone || (m.bar && m.bar.kind === "vent"))) {   // 임무 표적은 사각 표적(combathud.keyMark)이 맡는다 — 마름모는 갈 곳에만
      // 또렷하게(사용자 요청): 더 큰 마름모·굵은 먹선, 거리 숫자는 크게 흰색 먹선 글자. 벽 뒤면 굵은 점선 (고정 — 깜빡임 없음)
      const r = 9 * u, x = s.x, y = s.y, gg = h.g;
      gg.beginPath(); gg.moveTo(x, y - r * 1.2); gg.lineTo(x + r, y); gg.lineTo(x, y + r * 1.2); gg.lineTo(x - r, y); gg.closePath();
      if (this.losV) { h.fade(0.75); h.fill2(css, 3.2); }
      else { h.fade(0.9); gg.setLineDash([5 * u, 3 * u]); h.stroke2(css, 3.2 * u); gg.setLineDash([]); }
      h.fade(1);
      const dTxt = this.indoor ? `길 ${Math.round(this.left)}m` : `${Math.round(me.pos.distanceTo(g.p))}m`;
      if (!h.simple) h.text(dTxt, x, y + r * 1.2 + 15 * u, { size: 13, align: "center", base: "middle", mono: true, color: "#fff" });
    }
    if (!this.on) return;
    // 다음 꺾임·층 안내: 늘 떠 있는 안내판 대신, 새 꺾임이 다음 안내가 될 때와 25m 앞으로 다가왔을 때 한 줄씩 (h.say — 거리 표시 아래 ~2.6초)
    const nx = this.next(); if (!nx || nx.end) { this._sayE = null; return; }
    const ev = this.ev.find((x) => (x.up ? x.s1 - 3 : x.s) > this.sMe + 2), soon = !nx.climb && nx.d < 25;
    const key = ev ? `${ev.s}|${soon ? 1 : 0}` : null;
    if (key && key !== this._sayE && me.alive) { this._sayE = key; h.say(nx.climb ? nx.text : `${nx.text} ${Math.round(nx.d)}m`, soon ? "#ffffff" : this.css || "#bff8ff"); }
  }

  dispose() {
    this.w.scene.remove(this.mesh);
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
  }
}

export function installGuide(P) {
  const up = P.update, hud = P.hud, dis = P.dispose, hob = P.hudObjective;
  P.update = function (dt) {
    up.call(this, dt);
    if (this.state === "done" || !this.s || !this.s.world) return;
    if (!this.guide) this.guide = new StrikeGuide(this);
    this.guide.update(dt);
  };
  P.hud = function (h) {
    const G = this.guide, cp = G && G.on && G.goal && G.goal.zone ? G.cuePoint() : null;
    if (!cp) { hud.call(this, h); if (G) G.hud(h); return; }
    // 이동 안내 화면 화살표(cue)가 벽을 뚫은 직선 대신 길 따라 앞쪽을 가리키게, 거리는 길 따라 남은 거리
    const c0 = h.cue, me = this;
    h.cue = function (p, cam, o = {}) { if (p === me.target) return c0.call(this, cp, cam, G.indoor ? Object.assign({}, o, { dist: G.left }) : o); return c0.call(this, p, cam, o); };   // 거리: 실내만 길 따라 남은 거리 (목표 한 줄·거리 표시와 같은 값)
    try { hud.call(this, h); } finally { h.cue = c0; }
    G.hud(h);
  };
  P.hudObjective = function () {
    const r = hob.call(this);
    if (!r) return r;
    r.pill = true;
    const G = this.guide;
    const aim = this.combat.aim || (this.combat.lock && this.combat.lockT > 0.12);
    // 이동 단계(실내): 목표 거리 = 길 따라 남은 거리, 방위 = 길 따라 30m 앞
    if (G && G.P && G.goal && G.goal.zone && this.phase === "rest" && G.indoor && !aim) {
      r.dist = G.left; r.pos = G.ahead;
      if (!/수직구/.test(r.label)) r.label = this.st.name;
    }
    return r;
  };
  P.dispose = function () { if (this.guide) { this.guide.dispose(); this.guide = null; } dis.call(this); };
}
