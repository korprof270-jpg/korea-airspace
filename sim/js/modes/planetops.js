// 점령전의 작전 상황 (planetwar.js 가 부른다)
//  · RoadNav: 지역 맵의 길(map.siege.road)과 막히지 않은 땅을 8m 격자로 떠서 전차가 다닐 길을 찾는다. 길 위가 가장 싸므로 되도록 길로 다닌다
//  · 성문과 대형: 요새 성문(gate)이 부서져야 안쪽 전차대가 나온다. 수비대는 병과마다 줄을 맞춰 서 있다가(form) 가까운 부대부터 차례로 움직인다(release)
//  · 지형 배치(terrain · post · patrol): 길 양옆 높은 턱과 지붕에는 포탑 · 저격 로봇, 큰길에는 전차 순찰대, 길목 하늘에는 드론
//  · 거점(spread · _outs): 지도 전역에 흩어진 검문소 · 포대 · 주차장 · 보급소 · 통신소(w.outs, planetkit.js)에 포탑과 소부대를 두고, 도로에는 수송 행렬이 오간다. 멀리 있는 것은 재워 둔다
//  · Ops: 전차 대열 증원 · 이동 중 매복 · 지휘소의 지원 호출 · 아군 폭격. 한꺼번에 살아 있는 적은 CAP 를 넘지 않고, 남은 수비대는 길로 뒤따라 들어온다
//  · Raid(보급 끊기) · Hunt(지휘관 암살): 정면 돌파 대신 고를 수 있는 작전. 진지 셋과 대장을 다 상대하지 않고도 이긴다
import * as THREE from "../../vendor/three.module.min.js";
const V3 = THREE.Vector3, _p = new V3(), _q = new V3(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot;
export const TANK = new Set(["tank", "lighttank", "heavytank", "missiletank"]);
const CS = 8, HALF = 272, N = Math.round(HALF * 2 / CS), CAP = 38;

// 여러 조각으로 된 모형을 색을 입힌 한 덩어리로 굽는다 (모형 기준 좌표)
function bake(root) {
  const P = [], Nn = [], C = [], inv = new THREE.Matrix4(), M = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new V3(); root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
  root.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.normal) return; for (let q = o; q !== root; q = q.parent) if (!q.visible) return; const mt = Array.isArray(o.material) ? o.material[0] : o.material; if (mt.transparent && mt.opacity < 0.95 || mt.blending === THREE.AdditiveBlending) return; const g = o.geometry, ix = g.index, a = g.attributes.position, b = g.attributes.normal, k = mt.vertexColors && g.attributes.color, c = mt.color || { r: 0.5, g: 0.5, b: 0.5 }; M.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(M);
    for (let i = 0, n = ix ? ix.count : a.count; i < n; i++) { const j = ix ? ix.getX(i) : i; v.fromBufferAttribute(a, j).applyMatrix4(M); P.push(v.x, v.y, v.z); v.fromBufferAttribute(b, j).applyMatrix3(nm).normalize(); Nn.push(v.x, v.y, v.z); C.push(Math.min(1, c.r * (k ? k.getX(j) : 1)), Math.min(1, c.g * (k ? k.getY(j) : 1)), Math.min(1, c.b * (k ? k.getZ(j) : 1))); } });
  const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); G.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3)); G.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return G;
}

export class RoadNav {
  constructor(w, road, pts = []) {
    this.w = w; this.road = road && road.length > 1 ? road : null; this.cost = new Float32Array(N * N); this.y = new Float32Array(N * N); this.on = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) this.y[k] = w.def.land ? w.def.height(this.cx(k), this.cz(k)) : w.h(this.cx(k), this.cz(k));
    const land = w.def.land, H = (x, z, y) => (land ? (land(x, z) ? w.def.height(x, z) : y) : w.h(x, z)); /* 뜬 갑판: 허공 쪽은 경사로 치지 않는다 */
    for (let k = 0; k < N * N; k++) {
      const x = this.cx(k), z = this.cz(k), y = this.y[k], s = Math.max(Math.abs(H(x + 4, z, y) - H(x - 4, z, y)), Math.abs(H(x, z + 4, y) - H(x, z - 4, y))) / 8, rd = this.road ? this.dist(x, z) : 99;
      let ok = s < (rd < 6 ? 0.75 : 0.5) && !(w.def.wet !== undefined && y <= w.def.wet) && !(w.waterY !== undefined && y <= w.waterY + 0.6) && !(w.def.land && !w.def.land(x, z)); if (ok) ok = !w.col.blocked(_p.set(x, y + 3.4, z), rd < 6 ? 1.9 : 2.6);
      this.on[k] = rd < 6 ? 1 : 0; this.cost[k] = ok ? (rd < 6 ? 1 : rd < 14 ? 2.4 : 4.2) + s * 6 : 0;
    }
    // 이어진 땅끼리 번호를 매긴다. 건물 사이에 갇힌 작은 자리(30칸 미만)는 전차가 못 쓰는 땅으로 친다
    this.cp = new Int16Array(N * N); this.pts = pts; this.label(true);
    this.g = new Float32Array(N * N); this.from = new Int32Array(N * N); this.heap = [];
  }
  // 이어진 땅 번호를 다시 매긴다 (성문이 닫히거나 열릴 때마다). trim: 처음 한 번, 너무 작은 땅은 지운다
  label(trim) {
    this.cp.fill(0); this.sz = [0]; const { cost, y, cp, pts } = this, Q = []; for (let s = 0; s < N * N; s++) { if (!cost[s] || cp[s]) continue; const id = this.sz.length; let n = 0; Q.length = 0; Q.push(s); cp[s] = id; const L = []; while (Q.length) { const k = Q.pop(); L.push(k); n++; const i = k % N; for (const q of [i ? k - 1 : -1, i < N - 1 ? k + 1 : -1, k - N, k + N]) if (q >= 0 && q < N * N && cost[q] && !cp[q] && Math.abs(y[q] - y[k]) <= 4.6) { cp[q] = id; Q.push(q); } }
      if (trim && n < 30 && !(n >= 10 && L.some((k) => pts.some((p) => hyp(this.cx(k) - p.x, this.cz(k) - p.z) < 24)))) { for (const k of L) cost[k] = 0; n = 0; } /* 좁은 섬 위의 진지는 작아도 쓴다 */ this.sz.push(n); }
  }
  cx(k) { return ((k % N) + 0.5) * CS - HALF; }
  cz(k) { return (((k / N) | 0) + 0.5) * CS - HALF; }
  at(x, z) { return clamp(((x + HALF) / CS) | 0, 0, N - 1) + clamp(((z + HALF) / CS) | 0, 0, N - 1) * N; }
  dist(x, z) { let b = 1e9; const R = this.road; for (let i = 1; i < R.length; i++) { const [ax, az] = R[i - 1], dx = R[i][0] - ax, dz = R[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); b = Math.min(b, hyp(x - ax - dx * t, z - az - dz * t)); } return b; }
  // 가까운 다닐 수 있는 칸. 길이 가까우면 길 위로 (used: 이미 누가 차지한 칸)
  snap(x, z, used, comp) { let b = -1, bd = 1e9; const c = this.at(x, z), ci = c % N, cj = (c / N) | 0; for (let j = Math.max(0, cj - 9); j <= Math.min(N - 1, cj + 9); j++) for (let i = Math.max(0, ci - 9); i <= Math.min(N - 1, ci + 9); i++) { const k = i + j * N; if (!this.cost[k] || used && used.has(k) || comp && this.cp[k] !== comp) continue; const d = hyp(this.cx(k) - x, this.cz(k) - z) + (this.on[k] ? 0 : 26) + this.cost[k] + (this.sz[this.cp[k]] < 400 ? 40 : 0); if (d < bd) { bd = d; b = k; } } return b; }
  _push(k, f) { const H = this.heap; let i = H.length; H.push([f, k]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }
  _pop() { const H = this.heap, r = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[c], H[i]] = [H[i], H[c]]; i = c; } } return r; }
  // a → b 칸 길. 닿지 못하면 null. avoid: 잠깐 피할 칸
  find(a, b, avoid = -1) {
    if (a < 0 || b < 0) return null; const { cost, g, from, y } = this, bx = b % N, bz = (b / N) | 0; g.fill(1e9); from.fill(-1); this.heap.length = 0; g[a] = 0; this._push(a, 0);
    while (this.heap.length) {
      const [f, k] = this._pop(); if (k === b) break; const i = k % N, j = (k / N) | 0; if (f > g[k] + hyp(i - bx, j - bz) + 1e-3) continue;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= N || v >= N) continue; const q = u + v * N; if (!cost[q] || Math.abs(y[q] - y[k]) > 4.6 || di && dj && (!cost[i + v * N] || !cost[u + j * N])) continue; const n = g[k] + hyp(di, dj) * (cost[q] + (q === avoid ? 40 : 0)); if (n < g[q] - 1e-4) { g[q] = n; from[q] = k; this._push(q, n + hyp(u - bx, v - bz)); } }
    }
    if (from[b] < 0 && a !== b) return null; const L = []; for (let k = b; k >= 0; k = from[k]) L.push(k); return L.reverse();
  }
  // 전차 한 대의 이번 걸음 목표점. want: 가고 싶은 자리
  steer(u, want, dt, now) {
    const p = u.group.position, S = u.nv || (u.nv = { P: null, i: 0, d: -1, t: 0, av: -1 }); S.t -= dt; if (S.lk === undefined || (S.lk -= dt) < 0) { S.lk = 0.6; const a = this.at(p.x, p.z); if (this.cost[a]) S.cp = this.cp[a]; S.w = this.snap(want.x, want.z, null, S.cp); }
    if ((!S.P || S.w !== S.d || S.re) && S.t <= 0) { S.t = 1.1 + Math.random() * 0.6; S.d = S.w; S.re = 0; let a = this.at(p.x, p.z); if (!this.cost[a]) a = this.snap(p.x, p.z, null, S.cp); S.P = this.find(a, S.w, S.av); S.i = S.P && S.P.length > 1 ? 1 : 0; S.av = -1; }
    if (!S.P) return null; while (S.i < S.P.length - 1 && hyp(this.cx(S.P[S.i]) - p.x, this.cz(S.P[S.i]) - p.z) < 6.5) S.i++;
    const k = S.P[S.i], o = S.o || (S.o = { x: 0, z: 0 }); o.x = this.cx(k); o.z = this.cz(k); o.end = S.i >= S.P.length - 1; return o;
  }
}

export class Ops {
  constructor(m) { this.m = m; this.nav = new RoadNav(m.s.world, m.sg.road, m.pts); this.bombs = []; this.jets = null; this.wait = []; this.used = new Set(); this.pops = []; this.F = m.s.world.forts || []; this.pl = []; this.falls = []; this.O = []; this.cv = []; }
  get alive() { let n = 0; for (const a of this.m.combat.actors) if (a.alive && a.team === 1 && !a.outFar && (a.kind === "bot" || a.unit && a.unit.root === a)) n++; return n; }
  // 새 진지: 수비대는 맵이 정한 부대의 세 배. 다 세우지 않고 일부는 길로 뒤따라 온다
  garrison(P) {
    this.P = P; this.t = 0; this.done = {}; this.used.clear(); this.took = []; this.pl = []; this.opT = P.gate ? undefined : 0; this.wait = []; this.col = null; const room = Math.max(5, CAP - 14 - this.alive); const m = this.m, L = P.u.slice(), T = P.u.filter((u) => TANK.has(u)), R = P.u.filter((u) => !TANK.has(u) && !/frigate|destroyer|cruiser|carrier/.test(u)), G = [...T, ...R];
    if (G.length) for (let k = 0, n = P.u.length * 3 + Math.min(4, m.lv >> 1); k < n; k++) (k < P.u.length * 2 && L.length < room ? L : this.wait).push(k % 3 === 1 && this.nav.road ? ["tank", "lighttank", "heavytank"][k % 9 / 3 | 0] || "tank" : G[k % G.length]);
    this.amb = m.pi > 0 ? 1 : 0; return L;
  }
  // ── 대형 ── 같은 병과끼리 넷씩 묶어 간격을 두고 세운다. 앞줄 전차 · 가운데 로봇 · 뒷줄 포대. 돌려주는 값: L 과 같은 차례의 자리(없으면 null)
  form(P, L, out = 0) {
    const w = this.m.s.world, F = this.F[this.m.pi], a0 = F ? F.ang : Math.atan2(this.m.cur.z - P.z, this.m.cur.x - P.x), R = F ? F.R : 56, res = L.map(() => null), took = this.took || (this.took = []), q = _p, blk = [...P.T, P.core].filter(Boolean);
    const G = { tank: [], gun: [], bot: [] }; L.forEach((u, i) => { if (/frigate|destroyer|cruiser|carrier/.test(u)) return; G[u === "missiletank" || u === "mortarbot" || u === "aa" ? "gun" : TANK.has(u) ? "tank" : "bot"].push(i); });
    const SH = { tank: [[0, -9], [0, 9], [-19, -9], [-19, 9]], wedge: [[0, 0], [-14, -14], [-14, 14], [-28, 0]], gun: [[0, -24], [0, -8], [0, 8], [0, 24]], bot: [[0, -21], [0, -7], [0, 7], [0, 21]] }; let no = 0;
    const land = w.def.land, H = (x, z) => (land ? w.def.height(x, z) : w.h(x, z)), fit = (x, z, tank) => { if (Math.abs(x) > 262 || Math.abs(z) > 262 || land && !land(x, z)) return false; if (tank && !this.nav.cost[this.nav.at(x, z)]) return false; const y = H(x, z); if (w.def.wet !== undefined && y < w.def.wet || w.waterY !== undefined && y < w.waterY + 0.8 || Math.abs(H(x + 4, z) - H(x - 4, z)) > 4.4 || Math.abs(H(x, z + 4) - H(x, z - 4)) > 4.4) return false; if (w.col.blocked(q.set(x, y + 3.4, z), tank ? 3 : 2.4)) return false; for (const t of took) if (hyp(t[0] - x, t[1] - z) < 13.2) return false; for (const b of blk) if (hyp(b.pos.x - x, b.pos.z - z) < 9) return false; return true; };
    for (const k of ["tank", "gun", "bot"]) for (let i = 0; i < G[k].length; i += 4) {
      const I = G[k].slice(i, i + 4), S = k === "tank" && no % 2 ? SH.wedge : SH[k], ot = out || k === "tank" && no === 1 && F && F.gate ? 1 : 0, want = ot ? R + 34 : k === "tank" ? R - 22 : k === "gun" ? 6 : R - 34; let best = null, bs = -1e9;
      for (let da = 0; da <= 12; da++) for (const sg of da ? [1, -1] : [1]) for (let r = ot ? R + 26 : -6; r <= (ot ? R + 62 : R - 10); r += 6) for (const tw of [0, 0.5, -0.5]) {
        const a = a0 + sg * da * 0.24, cx = P.x + Math.cos(a) * r, cz = P.z + Math.sin(a) * r, b = a0 + tw + (r > 16 ? sg * da * 0.12 : 0), fx = Math.cos(b), fz = Math.sin(b), Q = I.map((_, j) => [cx + fx * S[j][0] - fz * S[j][1], cz + fz * S[j][0] + fx * S[j][1]]), n = Q.filter(([x, z]) => fit(x, z, k === "tank")).length, s = n * 40 - Math.abs(r - want) * 0.5 - da * 2.2 - Math.abs(tw) * 6 - (k === "gun" && da < 2 && r > 20 ? 8 : 0); if (s > bs) { bs = s; best = { Q, b, n }; }
      }
      if (!best || !best.n) continue; const g = no++; I.forEach((id, j) => { const [x, z] = best.Q[j]; if (!fit(x, z, k === "tank")) return; res[id] = { p: new V3(x, w.h(x, z), z), b: best.b, g, k }; }); I.forEach((id) => { if (res[id]) took.push([res[id].p.x, res[id].p.z]); });
    }
    // 넷이 함께 설 자리가 없던 것은 앞을 보고 맞춘 바둑판 칸에 하나씩 (간격은 그대로)
    const fx = Math.cos(a0), fz = Math.sin(a0), C = []; for (let r = -48; r <= R + 58; r += 15) for (let v = -60; v <= 60; v += 15) C.push([r, v, Math.abs(r - R * 0.35) + Math.abs(v) * 0.7 + (Math.abs(r - R) < 14 ? 60 : 0)]); C.sort((a, b) => a[2] - b[2]);
    for (const k of ["tank", "gun", "bot"]) { let g = -1; for (const i of G[k]) { if (res[i]) continue; for (const [r, v] of C) { const x = P.x + fx * r - fz * v, z = P.z + fz * r + fx * v; if (!fit(x, z, k === "tank")) continue; if (g < 0) g = no++; res[i] = { p: new V3(x, w.h(x, z), z), b: a0, g, k }; took.push([x, z]); break; } } }
    return res;
  }
  // ── 지형에 맞춘 배치 ── 이 진지로 들어가는 길을 훑어 어디에 무엇을 둘지 정한다
  //  · 길 양옆의 높은 턱 · 지붕: 포탑과 저격 로봇이 내려다본다  · 길: 전차 순찰대가 줄지어 오간다  · 길 위 하늘: 드론이 우리 편대와 맞붙는다
  //  늘리는 것이 아니라 진지 안에 서 있던 수비대에서 덜어 내어 내보낸다
  terrain(P, L, i) {
    const m = this.m, w = m.s.world, F = this.F[i], R = F ? F.R : 52, a = m.cur, n = this.nav, S = []; let W = [[a.x, a.z], [P.x, P.z]];
    if (n.road) { const rd = n.road, nr = (x, z) => { let b = 1e9, q = 0; for (let k = 1; k < rd.length; k++) { const [ax, az] = rd[k - 1], dx = rd[k][0] - ax, dz = rd[k][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = hyp(x - ax - dx * t, z - az - dz * t); if (d < b) { b = d; q = k - 1 + t; } } return q; }, at = (q) => { const k = Math.min(rd.length - 2, q | 0), t = q - k; return [rd[k][0] + (rd[k + 1][0] - rd[k][0]) * t, rd[k][1] + (rd[k + 1][1] - rd[k][1]) * t]; }, q0 = nr(a.x, a.z), q1 = nr(P.x, P.z), sg = q1 > q0 ? 1 : -1; W = [at(q0)]; for (let k = sg > 0 ? Math.floor(q0) + 1 : Math.ceil(q0) - 1; sg > 0 ? k < q1 : k > q1; k += sg) W.push(rd[k].slice(0, 2)); W.push(at(q1)); }
    for (let k = 1; k < W.length; k++) { const [x0, z0] = W[k - 1], dx = W[k][0] - x0, dz = W[k][1] - z0, l = hyp(dx, dz); for (let d = 0; d < l; d += 8) S.push([x0 + dx * d / l, z0 + dz * d / l, dx / l, dz / l]); }
    const land = w.def.land, H = (x, z) => (land ? (land(x, z) ? w.def.height(x, z) : -999) : w.h(x, z)), top = (x, z, y) => { for (let q = y + 46; q > y + 8; q -= 1.5) if (w.col.solidAt(_p.set(x, q, z), 0.8)) return q + 0.8; return -999; }, C = [];
    const near = (x, z) => this.O.some((q) => q.o.tops.some((t) => hyp(t.x - x, t.z - z) < 15)) || this.m.pts.some((q, k) => hyp(q.x - x, q.z - z) < ((this.F[k] || { R: 44 }).R) + 7);
    for (const [x, z, fx, fz] of S) {
      if (hyp(x - a.x, z - a.z) < 40 || hyp(x - P.x, z - P.z) < R + 4) continue; const y0 = H(x, z); if (y0 < -900) continue;
      for (const sd of [1, -1]) for (let o = 14; o <= 74; o += 4) {
        const X = x - fz * o * sd, Z = z + fx * o * sd; if (Math.abs(X) > 262 || Math.abs(Z) > 262 || near(X, Z)) continue; const g = H(X, Z); if (g < -900 || w.waterY !== undefined && g < w.waterY + 1) continue; let y = g, roof = 0; const flat = Math.abs(H(X + 3, Z) - H(X - 3, Z)) < 3 && Math.abs(H(X, Z + 3) - H(X, Z - 3)) < 3;
        if (g - y0 < 6 || !flat || w.col.solidAt(_p.set(X, g + 4, Z), 2.4)) { const t = top(X, Z, Math.max(g, y0)); if (t < -900) continue; const e = [top(X + 2.6, Z, y0), top(X - 2.6, Z, y0), top(X, Z + 2.6, y0), top(X, Z - 2.6, y0)]; if (e.some((v) => Math.abs(v - t) > 1.6)) continue; y = t; roof = 1; }
        const up = y - y0; if (up < 6 || up > 50) continue; const from = new V3(X, y + 6, Z); if (!w.col.visible(from, _q.set(x, y0 + 9, z), 2)) continue;
        C.push({ x: X, z: Z, y, roof, sd, up, rx: x, rz: z, s: 30 - Math.abs(o - 26) * 0.5 - Math.abs(up - 16) * 0.5 - roof * 3 }); break;
      }
    }
    C.sort((p, q) => q.s - p.s); const X = [], far = (q, L2, d) => L2.every((t) => hyp(t.x - q.x, t.z - q.z) > d), want = Math.min(4, 2 + (m.lv >= 4 ? 1 : 0) + (i ? 1 : 0)); for (const alt of [1, 0]) for (const q of C) { if (X.length >= want) break; if (!X.includes(q) && far(q, X, 30) && (!alt || !X.length || X[X.length - 1].sd !== q.sd)) X.push(q); }
    const N = C.filter((q) => !q.roof && far(q, X, 16)).reduce((l, q) => (l.length < 2 && far(q, l, 24) ? [...l, q] : l), []);
    // 순찰로: 출발지 쪽 길목에서 성문 앞까지
    let path = null; { const A = S.find(([x, z]) => hyp(x - a.x, z - a.z) > 34), B = [...S].reverse().find(([x, z]) => hyp(x - P.x, z - P.z) > R + 13); if (A && B) { const k0 = n.snap(A[0], A[1]), k1 = k0 < 0 ? -1 : n.snap(B[0], B[1], null, n.cp[k0]); const q = n.find(k0, k1); if (q && q.length > 5) path = q; }
      if (!path && n.road) {   /* 앞길이 짧거나 막혀 있으면 진지 옆을 지나는 도로에서 가장 긴 토막 */
        let b = null, cur = []; const rd = n.road, end = () => { if (cur.length > (b ? b.length : 6)) b = cur; cur = []; }; for (let k = 1; k < rd.length; k++) { const [x0, z0] = rd[k - 1], l = hyp(rd[k][0] - x0, rd[k][1] - z0); for (let d = 0; d < l; d += 6) { const x = x0 + (rd[k][0] - x0) * d / l, z = z0 + (rd[k][1] - z0) * d / l, dp = hyp(x - P.x, z - P.z), c = n.at(x, z); if (dp > R + 13 && dp < 175 && hyp(x - a.x, z - a.z) > 30 && Math.abs(x) < 262 && Math.abs(z) < 262 && n.cost[c]) { if (cur[cur.length - 1] !== c) cur.push(c); } else end(); } } end();
        if (b) { const q = n.find(b[0], b[b.length - 1]); if (q && q.length > 5) path = q; } } }
    // 하늘: 진지 앞 길목 위
    { const B = [...S].reverse().find(([x, z]) => hyp(x - P.x, z - P.z) > R + 34) || S[S.length >> 1] || [P.x, P.z]; let y = -999; for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) y = Math.max(y, w.h(B[0] + u * 16, B[1] + v * 16)); this.air = new V3(B[0], Math.max(y + 34, P.v.y + 34), B[1]); }
    // 수비대에서 덜어 낸다: 포탑 수만큼, 그리고 전차 넷은 순찰로
    for (let k = L.length - 1, d = X.length; k > 1 && d > 0; k--) if (!/frigate|destroyer|cruiser|carrier|sniper/.test(L[k])) { L.splice(k, 1); d--; }
    const T = []; if (path) { const pick = (Q) => { for (let k = Q.length - 1; k >= 0 && T.length < 4; k--) if (/^(tank|lighttank|heavytank)$/.test(Q[k])) T.push(Q.splice(k, 1)[0]); }; pick(L); pick(this.wait); }
    return { X, N, T, path };
  }
  // 저격 로봇은 턱 위에, 포탑은 턱과 지붕에
  post(P, L, FM, TR) {
    const m = this.m, c = m.combat; let k = 0; L.forEach((u, j) => { const q = u === "sniperbot" && !(P.hi && P.hi.length) && TR.N[k]; if (!q) return; k++; FM[j] = { p: new V3(q.x, q.y, q.z), b: Math.atan2(q.rz - q.z, q.rx - q.x), keep: 1 }; });
    P.X = TR.X.map((q) => { const a = c.spawnTurret(q.x, q.z, 1, { name: q.roof ? "옥상 포탑" : "절벽 포탑", hp: 120 * m.hpK, range: 95 + m.lv * 2, y: q.y }); a.pw = null; return a; }); if (k) this.nHi = k;
    const both = TR.X.some((q) => q.sd > 0) && TR.X.some((q) => q.sd < 0), rf = TR.X.filter((q) => q.roof).length; const t = TR.X.length > 1 && rf * 2 > TR.X.length ? ["o", "길가 지붕마다 포탑이 있습니다. 하나씩 끄면서 가세요."] : both ? ["c", "길 양쪽 턱에 포탑이 있어. 한쪽부터 끄고 지나가."] : TR.X.length ? ["c", "길 옆 높은 데서 포탑이 내려다봐. 그것부터 꺼."] : TR.path && TR.T.length > 1 ? ["o", "큰길로 전차가 순찰을 돕니다. 뒤를 잡으면 쉬워요."] : null; if (t) m._say(t[0], t[1], 7);
  }
  // 턱 위에 선 저격 로봇: 그 자리를 떠나지 않는다
  perch(a, o) { const n = this.pl; this.pl = []; this.hold(a, { ...o, g: 0, k: "bot" }); this.pl = n; }
  // 순찰대: 길을 따라 줄지어 오간다. 조종사가 다가오거나 맞으면 싸움으로 넘어간다
  patrol(P, TR) {
    this.pt = null; const m = this.m, n = this.nav, Q = TR.path; if (!Q || TR.T.length < 2) { for (const u of TR.T) { const a = m._unit(u, P, 3, null); if (a) P.U.push(a); } return; }
    const mid = Q.length >> 1, O = []; TR.T.forEach((u, i) => { const k = Q[clamp(mid + 3 - i * 2, 0, Q.length - 1)], x = n.cx(k), z = n.cz(k), a = m._unit(u, P, i, null, new V3(x, m.s.world.h(x, z), z)); if (a) { P.U.push(a); O.push(a); const t = Q[Math.min(Q.length - 1, clamp(mid + 3 - i * 2, 0, Q.length - 1) + 1)]; a.unit.yaw = Math.atan2(-(n.cx(t) - x), -(n.cz(t) - z)); a.unit.group.rotation.y = a.unit.yaw; } }); this.pt = { L: O, Q, d: 1, t: 0 };
  }
  _patrol(dt, me) { if (this.pt && this._march(this.pt, dt, me)) this.pt = null; for (let i = this.cv.length - 1; i >= 0; i--) if (this._march(this.cv[i], dt, me)) this.cv.splice(i, 1); }
  // 줄지어 길을 오간다. 끝났으면(싸움으로 넘어갔거나 전멸) true
  _march(p, dt, me) {
    const n = this.nav, L = p.L.filter((a) => a.alive); if (!L.length) return true; if (L.some((a) => { const d = hyp(a.pos.x - me.x, a.pos.z - me.z); a.outFar = !!p.far && d > 150; return d < 78 && !this.m.quiet || d < 130 && a.hp < a.maxHp * 0.9; })) {   /* 멀리서 날아온 함대 포탄에는 대열을 지킨다 */ for (const a of L) { a.outFar = false; a.unit.march = null; a.unit.pat = null; a.unit.home.copy(a.unit.group.position); } return true; }
    const Q = p.Q, e = p.d > 0 ? Q.length - 1 : 0, O = p.d > 0 ? L : L.slice().reverse(); p.t += dt; O.forEach((a, i) => { const k = Q[clamp(e - p.d * i * 2, 0, Q.length - 1)]; a.unit.march = { x: n.cx(k), z: n.cz(k) }; }); const f = O[0].unit.group.position; if (hyp(f.x - n.cx(Q[e]), f.z - n.cz(Q[e])) < 15 || p.t > (p.far ? 110 : 60)) { p.d = -p.d; p.t = 0; } return false;
  }
  // ── 지도 전역 ── 거점마다 포탑과 소부대, 그리고 거점 사이를 오가는 수송 행렬 둘
  spread() {
    const m = this.m, w = m.s.world, c = m.combat, S = w.outs || [], n = this.nav, U = { check: ["tank", "aa"], gun: ["aa", "missiletank"], park: ["tank", "heavytank", "lighttank"], depot: ["mortarbot", "lighttank"], relay: ["sniperbot", "aa"], watch: ["sniperbot", "mortarbot"], barge: [] }, H = (x, z) => (w.def.land ? w.def.height(x, z) : w.h(x, z));
    this.O = S.map((o) => {
      const q = { o, T: [], U: [], on: true, t: Math.random() * 0.3, x: o.x, z: o.z }; for (const t of o.tops) { const a = c.spawnTurret(t.x, t.z, 1, { name: "거점 포탑", hp: 115 * m.hpK, range: 72 + m.lv, y: t.y }); a.pw = null; a.ai.skill *= 0.5; q.T.push(a); }
      const L = U[o.k].concat(m.lv >= 5 && o.k !== "barge" ? ["tank"] : []), P = { x: o.x, z: o.z, ang: 0, v: new V3(o.x, w.h(o.x, o.z), o.z) }; let s = 0;
      for (const u of L) for (; s < o.slots.length; s++) { const [x, z] = o.slots[s]; if (Math.abs(x) > 258 || Math.abs(z) > 258 || w.def.land && !w.def.land(x, z)) continue; const y = H(x, z); if (w.def.wet !== undefined && y < w.def.wet || w.waterY !== undefined && y < w.waterY + 0.8 || TANK.has(u) && !n.cost[n.at(x, z)] || Math.abs(H(x + 4, z) - H(x - 4, z)) > 4.4 || Math.abs(H(x, z + 4) - H(x, z - 4)) > 4.4 || w.col.blocked(_q.set(x, y + 3.4, z), TANK.has(u) ? 3 : 2.4)) continue;
        const a = m._unit(u, P, s, null, new V3(x, w.h(x, z), z)); if (a) { const k = this.pl; this.pl = []; this.hold(a, { p: new V3(x, w.h(x, z), z), b: o.a, g: 0, k: "out" }); this.pl = k; a.pos.set(x, w.h(x, z) + 2, z); a.out = 1; q.U.push(a); } s++; break; }
      return q;
    });
    // 수송 행렬: 서로 먼 두 거점을 길로 잇는다
    const E = S.map((o) => n.snap(o.x, o.z)).filter((k) => k >= 0), R = []; for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) if (n.cp[E[i]] === n.cp[E[j]]) R.push([E[i], E[j], hyp(n.cx(E[i]) - n.cx(E[j]), n.cz(E[i]) - n.cz(E[j]))]); R.sort((a, b) => b[2] - a[2]); const used = [];
    for (const [a, b, d] of R) { if (this.cv.length >= 2 || d < 90) break; if (used.some((k) => [a, b].some((e) => hyp(n.cx(k) - n.cx(e), n.cz(k) - n.cz(e)) < 60))) continue; const Q = n.find(a, b); if (!Q || Q.length < 12) continue; used.push(a, b);
      const L = [], mid = Q.length >> 1; ["lighttank", "tank", "missiletank", "tank"].forEach((u, i) => { const k = Q[clamp(mid + 3 - i * 2, 0, Q.length - 1)], x = n.cx(k), z = n.cz(k); if (hyp(x - m.home.x, z - m.home.z) < 90) return; const t = m._unit(u, { x, z, ang: 0, v: new V3(x, 0, z) }, i, null, new V3(x, m.s.world.h(x, z), z)); if (t) { t.out = 1; t.outFar = true; L.push(t); } }); if (L.length) this.cv.push({ L, Q, d: 1, t: 0, far: 1 }); }
    this.nO = this.O.length; for (const q of this.O) q.t = 0; this._outs(0, m.home);
  }
  // 재우고 깨우기. 자는 동안은 움직이지 않는 모형으로 바꿔 종류마다 한 번에 그린다
  _nap(a, on, key) {
    a.targetable = on; const g = a.unit ? a.unit.group : a.model; g.visible = on; const X = this.nap || (this.nap = {}); let q = X[key]; if (!q) { if (on) return; const geo = bake(g); q = X[key] = { L: new Map(), m: new THREE.InstancedMesh(geo, this.napM || (this.napM = new THREE.MeshLambertMaterial({ vertexColors: true })), 72) }; q.m.frustumCulled = false; q.m.userData.lod = false; q.m.count = 0; this.m.s.world.scene.add(q.m); }
    if (on) q.L.delete(a); else { g.updateMatrixWorld(true); q.L.set(a, g.matrixWorld.clone()); } let n = 0; for (const M of q.L.values()) if (n < 72) q.m.setMatrixAt(n++, M); q.m.count = n; q.m.instanceMatrix.needsUpdate = true;
  }
  // 거점 돌보기: 멀면 재우고, 다가오거나 맞으면 부대를 푼다. 거점을 다 치우면 함대가 숨을 돌린다
  _outs(dt, me) {
    const m = this.m; for (const q of this.O) {
      if (q.dead || (q.t -= dt) > 0) continue; q.t = 0.2 + Math.random() * 0.1; const d = hyp(q.x - me.x, q.z - me.z), on = q.on ? d < 235 : d < 205;
      if (on !== q.on) { q.on = on; for (const a of q.T) if (a.alive) this._nap(a, on, "turret"); for (const a of q.U) if (a.alive) this._nap(a, on, a.utype); }
      let n = 0, hit = d < 62 && !m.quiet; for (const a of q.T) if (a.alive) n++; for (const a of q.U) { a.outFar = d > 130; if (a.alive) n++; if (d < 130 && a.hp < a.maxHp * 0.9) hit = true; }
      if (hit && !q.go) { q.go = 1; q.U.forEach((a) => { if (a.alive && a.unit) { a.unit.hold = undefined; a.unit.pat = null; a.unit.goal = null; } }); }
      if (!n) { q.dead = 1; this.dO = (this.dO | 0) + 1; if (q.go || q.T.some((a) => a.hp <= 0)) { m.fr = Math.min(Math.max(m.fr, m.fr0), m.fr + 0.015); m.s.hud.toast("적 거점 제압", "#bfe8ff", 1.6, 20); if (q.o.k === "relay" && !this.cut) { this.cut = 1; m._say("o", "통신소가 꺼졌습니다. 적이 지원을 부르지 못해요."); } } }
    }
  }
  // 드론이 맞붙는 하늘. 성문이 뚫리면 싸움이 진지 위로 옮겨 간다
  airAt() { return this.opT === undefined && this.air || !this.P || this.P.gate ? (this.opT === undefined ? this.air : null) : this.t < 60 ? this.air : null; }
  // 대형 자리에 세운다: 풀릴 때까지 그 자리에서 앞을 보고 쏘기만 한다
  hold(a, o) { const u = a.unit; if (!u) return; u.hold = o.b; u.slot = { x: o.p.x, z: o.p.z }; { const g = u.group.position, dx = o.p.x - g.x, dy = o.p.y - g.y, dz = o.p.z - g.z; g.copy(o.p); a.pos.x += dx; a.pos.y += dy; a.pos.z += dz; } u.yaw = Math.atan2(-Math.cos(o.b), -Math.sin(o.b)); u.group.rotation.y = u.yaw; u.home.copy(o.p); (this.pl[o.g] || (this.pl[o.g] = { L: [], k: o.k, t: -1 })).L.push(a); }
  // 부대를 하나씩 푼다: 성문이 부서졌거나, 맞았거나, 조종사가 가까이 왔을 때. 한 부대 안에서도 앞에서부터 조금씩 늦게 움직인다
  release(dt, me) {
    const gate = this.P.gate && this.P.gate.alive; let k = 0; for (const p of this.pl) { if (!p || p.go) continue; if (p.t < 0) { let hit = false; for (const a of p.L) { const d = hyp(a.pos.x - me.x, a.pos.z - me.z); if (d < (gate ? 46 : 62) || d < 125 && (!a.alive || a.hp < a.maxHp * 0.9)) hit = true; }   /* 멀리서 떨어지는 함대 포탄에는 대열을 지킨다 */
      if (hit || !gate && (this.P.gate ? this.opT > 3 + k * 4 : this.t > 30 + k * 5)) p.t = 0; k++; continue; }
      p.t += dt; let left = 0; p.L.forEach((a, i) => { const u = a.unit; if (!a.alive || u.hold === undefined) return; if (p.t > i * 0.7) { u.hold = undefined; u.pat = null; u.goal = null; } else left++; }); if (!left) p.go = 1; }
  }
  // ── 성문짝 ── 두 짝. 부서지면 안쪽으로 넘어가 가라앉는다
  gate(P, i) {
    const F = this.F[i], g = F && F.gate; if (!g) return null; const m = this.m, w = m.s.world, c = m.combat, S = this.gm || (this.gm = { b: new THREE.BoxGeometry(1, 1, 1), M: {} }), mt = (h, e) => S.M[h + "" + e] || (S.M[h + "" + e] = e ? new THREE.MeshBasicMaterial({ color: h }) : new THREE.MeshStandardMaterial({ color: h, roughness: 0.72, metalness: 0.45 })), G = new THREE.Group(), lv = []; G.position.set(g.x, g.y, g.z); G.rotation.y = -g.a;
    for (const s of [-1, 1]) { const L = new THREE.Group(); L.position.z = s * g.w / 4; const B = (x, y, z, a, b, d, h, e = 0) => { const q = new THREE.Mesh(S.b, mt(h, e)); q.position.set(x, y, z); q.scale.set(a, b, d); q.castShadow = !e; L.add(q); }; const H = g.h, W = g.w / 2 - 0.1; B(0, H / 2 - 1, 0, 1.3, H + 2, W, 0x4a4d52); B(0.75, H / 2, 0, 0.5, H * 0.92, W * 0.9, 0x5e5a54); for (const y of [0.16, 0.5, 0.84]) B(1.05, H * y, 0, 0.6, 0.9, W, 0x33363b); for (const z of [-0.36, 0, 0.36]) B(1.05, H / 2, W * z, 0.55, H * 0.94, 0.7, 0x3a3d42); B(1.2, H * 0.67, 0, 0.3, 0.7, W * 0.7, 0xb8862a); B(1.2, H * 0.33, 0, 0.3, 0.35, W * 0.7, 0xff8a4a, 1); G.add(L); lv.push(L); }
    w.scene.add(G); const q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -g.a), col = w.col.addBox(new V3(g.x, g.y + g.h / 2 - 1, g.z), new V3(1.2, g.h / 2 + 1, g.w / 2), q), a = c.addProp(new THREE.Object3D(), { name: "성문", team: 1, radius: 5.5, hitR: 5, hp: 430 * m.hpK, maxHp: 430 * m.hpK, collider: col }); a.pos.set(g.x, g.y + g.h * 0.5, g.z); col.owner = a; a.pwGate = 1; a.leaf = lv; a.grp = G; a.gi = i;
    a.nk = []; const n = this.nav, X = Math.cos(g.a), Z = Math.sin(g.a); for (let k = 0; k < N * N; k++) { const dx = n.cx(k) - g.x, dz = n.cz(k) - g.z, u = dx * X + dz * Z, v = -dx * Z + dz * X; if (Math.abs(u) < 7 && Math.abs(v) < g.w / 2 + 6 && n.cost[k]) { a.nk.push([k, n.cost[k]]); n.cost[k] = 0; } } (this.gates || (this.gates = [])).push(a); n.label(); return a;
  }
  opened(a) { for (const [k, c] of a.nk) this.nav.cost[k] = c; this.nav.label(); this.opT = 0; this.falls.push({ a, t: 0 }); const m = this.m, p = a.pos; m.s.fx.destroy(p, 3); if (m.s.fx.dust) m.s.fx.dust(p, 2.6); m._say(m.pi % 2 ? "o" : "c", m.pi === 0 ? "문 열렸다! 안에 있던 전차가 나올 거야." : m.pi === 1 ? "성문이 뚫렸어요. 이제 포대를 끄면 됩니다." : "마지막 문이야. 안쪽 포대만 정리하자."); m.s.hud.toast("성문 돌파", "#ffe2a0", 2, 28); for (const p2 of this.pl) if (p2 && !p2.go && p2.k === "tank" && p2.t < 0) { p2.t = 0; break; } }
  _fall(dt) { for (const f of this.falls) { f.t += dt; const u = Math.min(1, f.t / 1.1), e = u * u; f.a.leaf.forEach((L, i) => { L.rotation.z = e * (1.45 + i * 0.06); L.rotation.y = (i ? 1 : -1) * e * 0.12; }); if (f.t > 5) f.a.grp.position.y -= dt * 0.8; if (f.t > 9) { f.a.grp.visible = false; f.d = 1; } } if (this.falls.length && this.falls[0].d) this.falls.shift(); }
  // 전차는 길 위에 세우고 길 찾기를 붙인다
  spot(x, z, cp) { const k = this.nav.snap(x, z, this.used, cp); if (k < 0) return null; this.used.add(k); return new V3(this.nav.cx(k), this.m.s.world.h(this.nav.cx(k), this.nav.cz(k)), this.nav.cz(k)); }
  hook(a) { if (a && a.unit && TANK.has(a.utype)) { a.unit.nav = this.nav; a.unit.nv = null; } return a; }
  // 진지까지 길로 90~190m 떨어진, 조종사에게서 먼 칸
  _mouth(P) {
    const n = this.nav, me = this.m.me.pos, R = (this.F[this.m.pts.indexOf(P)] || { R: 50 }).R, b0 = n.snap(P.x, P.z), T = [], by = new Map();
    // 진지에 닿아 있는 땅이 여럿이면(절벽 · 벽 사이) 가까운 땅부터 차례로 본다
    for (let k = 0; k < N * N; k++) { if (!n.cost[k]) continue; const d = hyp(n.cx(k) - P.x, n.cz(k) - P.z), c = n.cp[k], q = by.get(c); if (d < R - 8 && (!q || d < q[1])) by.set(c, [k, d]); }
    for (const [k] of [...by.values()].filter((q) => q[1] < 50).sort((a, b) => a[1] - b[1])) if (!T.some((t) => n.cp[t] === n.cp[k])) T.push(k);
    if (b0 >= 0 && hyp(n.cx(b0) - P.x, n.cz(b0) - P.z) < 50 && !T.some((t) => n.cp[t] === n.cp[b0])) T.push(b0);
    // 도로 위 먼 곳이 먼저, 없으면 도로 밖이나 조금 가까운 곳
    const near = (b) => hyp(n.cx(b) - P.x, n.cz(b) - P.z) < 34, I = T.filter(near), D = new Int16Array(N * N);
    for (const [road, lo, far, A] of [[1, 9, 80, I], [0, 9, 80, I], [0, 6, 50, I], [0, 3, 30, I], [1, 9, 80, T], [0, 6, 50, T]]) for (const b of A) {   /* lo: 길로 몇 칸 이상 떨어진 데서 (한 칸 8m). 멀리 돌아오는 길은 고르지 않는다 */
      D.fill(-1); D[b] = 0; const Q = [b]; for (let h = 0; h < Q.length; h++) { const k = Q[h], i = k % N; if (D[k] > 26) break; for (const q of [i ? k - 1 : -1, i < N - 1 ? k + 1 : -1, k - N, k + N]) if (q >= 0 && q < N * N && n.cost[q] && D[q] < 0 && Math.abs(n.y[q] - n.y[k]) <= 4.6) { D[q] = D[k] + 1; Q.push(q); } }
      let best = -1, bs = -1e9; const want = Math.max(lo + 1, R / 8 + 7); for (const k of Q) { if (D[k] < lo || road && n.road && !n.on[k]) continue; const x = n.cx(k), z = n.cz(k), q = hyp(x - me.x, z - me.z); if (q < far) continue; const s = Math.min(q, 150) * 0.04 - Math.abs(D[k] - want); if (s > bs) { bs = s; best = k; } }
      if (best < 0) continue; const path = n.find(best, b); if (path && path.length > 2) return path;
    }
    return null;
  }
  // 전차 대열이 길을 따라 들어온다
  column(P, L, say) {
    const m = this.m, n = this.nav, path = this._mouth(P); if (!path || !L.length) return false; const U = [];
    L.slice(0, 6).forEach((u, i) => { const k = path[Math.min(i * 2, path.length - 1)], a = m._unit(u, P, i, null, new V3(n.cx(k), m.s.world.h(n.cx(k), n.cz(k)), n.cz(k))); if (!a) return; const d = this.spot(P.x + rnd(-28, 28), P.z + rnd(-28, 28), n.cp[k]); if (d) { a.unit.home.copy(d); a.unit.march = { x: d.x, z: d.z }; } P.U.push(a); U.push(a); });
    if (!U.length) return false; this.col = U; if (say) { m._say(...say); m.s.hud.toast("적 전차 대열", "#ff8a6a", 2, 26); } return true;
  }
  // 바위 뒤에 숨어 있던 적이 길 양옆에서 튀어나온다
  ambush(P) {
    const m = this.m, c = m.combat, w = m.s.world, me = m.me.pos, dx = P.x - me.x, dz = P.z - me.z, L = hyp(dx, dz) || 1, fx = dx / L, fz = dz / L, n = 5 + Math.min(4, m.lv); this.amb = 0; m.ev.amb = (m.ev.amb | 0) + 1;
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, x = me.x + fx * (46 + i * 7) - fz * s * (34 + i * 3), z = me.z + fz * (46 + i * 7) + fx * s * (34 + i * 3), y = Math.max(w.h(x, z), 0) + 7, p = new V3(x, y, z); if (w.col.blocked(p, 2)) p.y += 14; const a = c.spawnBot({ kind: i % 4 === 3 ? "ace" : i % 3 === 2 ? "kamikaze" : "grunt", team: 1, temp: true, hpScale: 0.7 + m.lv * 0.05, pos: p }); if (a) { a.ai.home = new V3(P.x, P.v.y, P.z); m.D.push(a); m.s.fx.smoke(p, 5, 2.2, 0.1, 2); } }
    for (const s of [-1, 1]) { const q = c.units.groundSpot(me.x + fx * 82 - fz * s * 44, me.z + fz * 82 + fx * s * 44, 24, 5).clone(), a = m._unit(s > 0 ? "sniperbot" : "aa", P, 0, null, q); if (a) P.U.push(a); }
    m._say("o", m.pi === 1 ? "매복입니다! 양옆에서 나와요!" : "또 숨어 있었어요. 좌우를 조심하세요!"); m.s.hud.toast("매복", "#ff8a6a", 2, 28); m.s.game.sound.play("whoosh", 0.7);
  }
  // ── 아군 폭격 ── 폭격기 셋이 줄지어 지나가며 표적 줄기에 폭탄을 뿌린다. 조종사는 다치지 않는다
  strike(from, to, say) {
    if (this.jets) return false; const m = this.m, w = m.s.world, d = new V3(to.x - from.x, 0, to.z - from.z), L = Math.max(30, d.length()); if (d.lengthSq() < 1) d.set(m.dirF.x, 0, m.dirF.z); d.normalize(); const mid = new V3((from.x + to.x) / 2, 0, (from.z + to.z) / 2); let y = 0; for (let i = -3; i <= 3; i++) y = Math.max(y, w.h(clamp(mid.x + d.x * i * 60, -500, 500), clamp(mid.z + d.z * i * 60, -500, 500)));
    const J = [0, 1, 2].map((i) => { const s = m._ship("des", 0, m.pw.nat || ""); s.st = "jet"; s.g.scale.setScalar(s.len * 0.5); s.g.rotation.y = Math.atan2(d.x, d.z); m.fleet2.push(s); return { s, o: [(i - 1) * 15, -Math.abs(i - 1) * 20], n: 0 }; });
    this.jets = { J, mid, d, L, y: y + 62, u: -330, v: 105 }; if (say) m._say(...say); m.s.hud.toast("아군 폭격", "#8fdcff", 2, 26); return true;
  }
  _jet(dt) {
    const m = this.m, S = this.jets; if (S) {
      S.u += S.v * dt; for (const j of S.J) { const u = S.u + j.o[1], g = j.s.g; g.position.set(S.mid.x + S.d.x * u + S.d.z * j.o[0], S.y + Math.max(0, u - S.L / 2 - 60) * 0.25 + Math.max(0, -u - S.L / 2 - 90) * 0.2, S.mid.z + S.d.z * u - S.d.x * j.o[0]); const lead = 33, a = u + lead; if (j.n < 7 && a > -S.L / 2 + j.n * S.L / 6) { j.n++; this._drop(g.position, S.d); } }
      if (!S.snd && S.u > -170) { S.snd = 1; m.s.game.sound.play("whoosh", 1); } if (S.u > 420) { for (const j of S.J) { j.s.st = "gone"; j.s.g.visible = false; } this.jets = null; }
    }
    for (let i = this.bombs.length - 1; i >= 0; i--) { const b = this.bombs[i]; b.v.y -= 95 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 2; const p = b.m.position, h = m.s.world.h(p.x, p.z); if (p.y > h + 0.6) continue; b.m.visible = false; this.bombs.splice(i, 1); this.pool.push(b.m); p.y = h + 1; this._hit(p); }
  }
  _drop(p, d) {
    const w = this.m.s.world; if (!this.pool) { this.pool = []; this.bg = new THREE.SphereGeometry(1, 8, 6); this.bg.scale(0.32, 0.32, 1.05); this.bm = new THREE.MeshLambertMaterial({ color: 0x3c4650 }); for (let i = 0; i < 24; i++) { const q = new THREE.Mesh(this.bg, this.bm); q.visible = false; q.userData.lod = false; w.scene.add(q); this.pool.push(q); } this.all = this.pool.slice(); }
    const q = this.pool.pop(); if (!q) return; q.visible = true; q.position.copy(p); q.position.y -= 3; q.rotation.set(0, Math.atan2(d.x, d.z), 0); this.bombs.push({ m: q, v: new V3(d.x * 30, -8, d.z * 30) });
  }
  _hit(p) {
    const m = this.m, c = m.combat; m.s.fx.destroy(p, 1.7); if (m.s.fx.dust) m.s.fx.dust(p, 1.6); if (!(this.sT > m.s.time)) { this.sT = m.s.time + 0.16; c.snd.playAt("explode", p, m.s.camera, 0.9, 0.85, 420); }
    for (const a of c.actors.slice()) { if (!a.alive || a.team !== 1 || a.isStageBoss || a.bossPart || a.invulnerable) continue; const d = hyp(a.pos.x - p.x, a.pos.z - p.z); if (d > 19 || Math.abs(a.pos.y - p.y) > 22) continue; const k = (1 - d / 26) * (a.kind === "core" || a.kind === "turret" ? 0.3 : 1); if (!m._hold(a)) c.damage(a, 190 * k * m.hpK, m.gun(), p); }
  }
  // ── 상황 ──
  tick(dt) {
    this._jet(dt); this._fall(dt); const m = this.m; this._outs(dt, m.me.pos); this._patrol(dt, m.me.pos); if (m.phase !== "fight" || !this.P) { if (m.phase === "boss" && !this.jets) { this.bt = (this.bt || 0) + dt; if (this.bt > 24 && !this.bossB) { this.bossB = 1; const T = m.pts[2].U.filter((a) => a.alive), q = T.length ? T[0].pos : m.C; this.strike(new V3(q.x - m.dirF.x * 40, 0, q.z - m.dirF.z * 40), new V3(q.x + m.dirF.x * 40, 0, q.z + m.dirF.z * 40), ["c", "주변에 남은 놈들은 폭격기가 맡을게. 대장만 봐!"]); } } return; }
    const P = this.P, D = this.done, tl = P.T.filter((a) => a.alive).length, dm = hyp(m.me.pos.x - P.x, m.me.pos.z - P.z), n = this.alive; this.t += dt; if (this.opT !== undefined) this.opT += dt; this.release(dt, m.me.pos);
    if (this.amb && this.t > 2 && dm < P.gap * 0.62 && dm > 62) this.ambush(P);
    // 포탑이 절반 무너지거나 오래 끌면 뒤에 있던 전차가 길로 들어온다
    if (!D.col && this.wait.length && n < CAP - 3 && (tl <= P.T.length / 2 || this.t > 45) && dm < 170 && (D.cw = (D.cw || 0) - dt) < 0 && !(P.gate && P.gate.alive && this.t < 90)) { D.cw = 4; D.cn = (D.cn | 0) + 1; if (D.cn > 4) D.col = 1; const W = this.wait, L = [...W.filter((u) => TANK.has(u)), "tank", "lighttank", "tank"].slice(0, 5); if (this.column(P, L, ["o", m.pi === 0 ? "적 전차가 길을 따라 옵니다." : m.pi === 1 ? "또 전차 대열이에요. 길 쪽을 보세요." : "마지막 전차 부대가 길로 들어와요."])) { D.col = 1; D.colT = this.t; this.wait = W.filter((u) => !TANK.has(u)); } else if (D.col) { /* 섬이라 전차가 못 온다: 드론 편대가 대신 온다 */ this.wait = W.filter((u) => !TANK.has(u)); m.dLeft += 6; m.dT = 0; m._say("o", "섬이라 전차는 못 와요. 대신 드론 편대가 날아옵니다."); } }
    // 대열이 길에 늘어섰을 때 폭격
    if (D.colT && !D.bomb && this.t > D.colT + 6) { const L = this.col.filter((a) => a.alive); D.bomb = 1; if (L.length > 1) this.strike(L[L.length - 1].pos.clone(), L[0].pos.clone(), ["c", m.pi === 0 ? "길에 줄지어 있네. 폭격기 보낼게, 비켜 있어!" : m.pi === 1 ? "한 번 더 폭격할게. 길에서 떨어져!" : "폭격기 마지막 한 번이야. 잘 써!"]); }
    // 남은 보병 로봇은 조금씩 채운다
    if (this.wait.length && n < CAP - 10 && this.t > 12 && (this.wT = (this.wT || 0) - dt) < 0) { this.wT = 3.5; const i = this.wait.findIndex((u) => !TANK.has(u)); if (i >= 0) { const a = m._unit(this.wait.splice(i, 1)[0], P, 5 + this.wait.length, null); if (a) P.U.push(a); } }
    // 지휘소가 오래 살아 있으면 드론을 더 부른다
    if (!D.call && !this.cut && P.core.alive && this.t > 70 && dm < 160) { D.call = 1; m.dLeft += 8; m.dT = 0; m._say("o", "지휘소가 지원을 부르고 있어요. 저것부터 꺼야 합니다."); m.s.hud.toast("적 지원 호출", "#ff8a6a", 2, 26); }
  }
  dispose() { const sc = this.m.s.world.scene; for (const k in this.nap || {}) { sc.remove(this.nap[k].m); this.nap[k].m.geometry.dispose(); this.nap[k].m.dispose(); } if (this.napM) this.napM.dispose(); for (const q of this.all || []) sc.remove(q); if (this.bg) { this.bg.dispose(); this.bm.dispose(); } for (const a of this.gates || []) sc.remove(a.grp); if (this.gm) { this.gm.b.dispose(); for (const k in this.gm.M) this.gm.M[k].dispose(); } }
}

// ══ 작전: 보급 끊기 ══ 흩어진 거점에 있는 시설 다섯을 부순다. 진지와 대장은 건드리지 않아도 된다
//  · 시설마다 하는 일이 달라 끄는 순서가 곧 작전이다. 시간이 다 되면 적 본대가 와서 함대가 빠르게 무너진다
const ROLE = [
  { k: "comm", nm: "통신소", d: "끄면 추격대가 멈춘다", ok: "추격대가 더는 안 온다", see: ["relay", "watch"] },
  { k: "ammo", nm: "탄약고", d: "끄면 함대가 덜 맞는다", ok: "적 포격이 절반으로 줄었다", see: ["gun"] },
  { k: "fuel", nm: "연료 창고", d: "끄면 적함 둘이 떨어진다", ok: "연료가 끊긴 적함이 떨어진다", see: ["depot"] },
  { k: "yard", nm: "정비소", d: "끄면 적 본대가 1분 늦는다", ok: "적 본대가 1분 늦어진다", see: ["park"] },
  { k: "food", nm: "보급고", d: "끄면 기체가 다 고쳐진다", ok: "기체를 고치고 재출격이 하나 늘었다", see: ["check"] },
];
export class Raid {
  constructor(m) { this.m = m; this.off = {}; this.t = 0; this.T = 300 - Math.min(60, m.lv * 6); this.hT = 26; this.L = []; this._pick(); }
  _pick() {
    const m = this.m, w = m.s.world, O = m.ops.O.filter((q) => hyp(q.x - m.home.x, q.z - m.home.z) > 95), S = []; while (S.length < 5 && S.length < O.length) { let b = null, bs = -1; for (const q of O) { if (S.includes(q)) continue; const d = Math.min(...S.map((t) => hyp(t.x - q.x, t.z - q.z)), hyp(q.x - m.home.x, q.z - m.home.z)); if (d > bs) { bs = d; b = q; } } S.push(b); }
    const R = ROLE.slice(), G = []; for (const q of S) { const i = R.findIndex((r) => r.see.includes(q.o.k)); if (i >= 0) G.push([q, R.splice(i, 1)[0]]); else G.push([q, null]); } for (const g of G) { if (!g[1]) g[1] = R.shift(); this._put(g[0], g[1]); }
  }
  // 거점 안 빈자리에 시설을 세운다. 떠 있는 포대에는 포탑 옆 갑판에 얹는다
  _put(q, r) {
    const m = this.m, w = m.s.world, c = m.combat, o = q.o; let x, z, y; if (o.k === "barge") { x = o.x + 6; z = o.z - 3.4; y = o.tops[0].y - 2.6; }
    else { const F = (u, v) => [o.x + Math.cos(o.a) * u - Math.sin(o.a) * v, o.z + Math.sin(o.a) * u + Math.cos(o.a) * v], ok = ([a, b]) => { if (w.def.land && !w.def.land(a, b)) return false; const h = w.h(a, b); if (w.def.wet !== undefined && h < w.def.wet || w.waterY !== undefined && h < w.waterY + 0.8) return false; return ![5, 9].some((e) => w.col.blocked(_q.set(a, h + e, b), 4)) && !q.U.some((s) => hyp(s.pos.x - a, s.pos.z - b) < 9); }; let p = null; for (const u of [[14, 0], [14, 12], [14, -12], [22, 6], [22, -8], [2, 0], [26, 24], [26, -24], [-4, 24], [-4, -24], [-26, 8], [-26, -8]]) { const e = F(...u); if (ok(e)) { p = e; break; } } for (let r = 16; !p && r < 48; r += 6) for (let i = 0; i < 12 && !p; i++) { const e = [o.x + Math.cos(i * 0.524) * r, o.z + Math.sin(i * 0.524) * r]; if (ok(e)) p = e; } if (!p) { const e = c.openSpot(o.x, o.z); p = [e.x, e.z]; } [x, z] = p; y = w.h(x, z); }
    const g = this._model(r.k); g.position.set(x, y - 0.4, z); g.rotation.y = -o.a; w.scene.add(g); const hp = 430 * m.hpK, col = w.col.addBox(new V3(x, y + 4, z), new V3(3.6, 4.4, 3.6), new THREE.Quaternion()), a = c.addProp(new THREE.Object3D(), { name: r.nm, team: 1, radius: 4.6, hitR: 5, hp, maxHp: hp, collider: col }); a.pos.set(x, y + 4.5, z); col.owner = a; a.store = r; this.L.push({ a, g, r, q });
  }
  _model(k) {
    if (!this.gb) { this.gb = new THREE.BoxGeometry(1, 1, 1); this.gc = new THREE.CylinderGeometry(1, 1, 1, 14); this.M = {}; this.geo = []; } const G = new THREE.Group(), mt = (h) => this.M[h] || (this.M[h] = new THREE.MeshStandardMaterial({ color: h, roughness: 0.8, metalness: 0.35 })), B = (x, y, z, a, b, c, h, rx = 0, rz = 0) => { const q = new THREE.Mesh(this.gb, mt(h)); q.position.set(x, y, z); q.scale.set(a, b, c); q.rotation.set(rx, 0, rz); G.add(q); }, C = (x, y, z, r, h, c, rx = 0) => { const q = new THREE.Mesh(this.gc, mt(c)); q.position.set(x, y, z); q.scale.set(r, h, r); q.rotation.x = rx; G.add(q); };
    B(0, 0.5, 0, 8.4, 1, 8.4, 0x3c3a36); if (k === "fuel") { for (const s of [-1, 1]) { C(0, 3.6, s * 2, 1.8, 7.4, 0x7a4028, Math.PI / 2 * 0); C(0, 5.4, s * 2, 1.9, 0.6, 0xc08a30); C(0, 7.6, s * 2, 1.2, 0.7, 0x4a3a30); } B(2.4, 3, 0, 0.5, 0.5, 5, 0x9a9080); B(2.4, 1.8, 0, 0.5, 2.6, 0.5, 0x9a9080); }
    else if (k === "comm") { B(-1, 2.8, 0, 4, 4, 6, 0x565a56); C(1.8, 6, 0, 0.45, 11, 0x8a8478); for (const y of [6, 8.5, 11]) B(1.8, y, 0, 0.35, 0.35, 5 - y * 0.25, 0xb05a34); C(-1, 6.2, 0, 2.3, 0.5, 0x9a9488, 0.7); B(-1, 5.1, 0, 0.5, 1.4, 0.5, 0x3c3a36); }
    else if (k === "ammo") { for (let i = 0; i < 9; i++) B(-2.6 + (i % 3) * 2.6, 2 + (i > 5 ? 2.1 : 0), i > 5 ? 0 : (i / 3 | 0) * 3.4 - 1.7, 2.3, 2, 2.9, i % 2 ? 0x5a5c3c : 0x6c6a44); for (const x of [-2.6, 0, 2.6]) B(x, 2, 1.72, 2.36, 0.35, 3, 0xc0702c); C(0, 6.6, 0, 0.8, 5, 0x6a3428, Math.PI / 2); }
    else if (k === "yard") { B(0, 6.6, 0, 7.8, 0.6, 7.8, 0x6a4432); for (const x of [-3.4, 3.4]) for (const z of [-3.4, 3.4]) B(x, 3.6, z, 0.6, 6, 0.6, 0x4a4640); B(0, 2.4, 0, 3, 2, 5, 0x5c6058); C(0, 3.8, 0.6, 1.2, 1, 0x5c6058); B(0, 7.2, 0, 1.2, 0.8, 8, 0xb8862a); }
    else { B(0, 3.6, 0, 6.6, 5.4, 6.6, 0x6e6250); B(0, 6.6, 0, 7.4, 0.7, 7.4, 0x4a3c30); B(3.4, 2.6, 0, 0.4, 3.4, 3, 0x9a5a30); for (const z of [-2, 2]) B(3.45, 5.3, z, 0.3, 0.7, 1.4, 0xd8c8a0); }
    const q = bake(G), o = new THREE.Mesh(q, this.vm || (this.vm = new THREE.MeshLambertMaterial({ vertexColors: true }))); this.geo.push(q); o.scale.setScalar(1.15); o.castShadow = true; return o;
  }
  hello() { return [["c", "정면은 안 가도 돼. 물자만 끊으면 저놈들은 못 버텨."], ["o", "시설 다섯 곳이 흩어져 있습니다. 무엇부터 끌지가 중요해요."], ["o", "통신소가 살아 있으면 추격대가 계속 옵니다."]]; }
  start() { const m = this.m; m.phase = "op"; m.pi = 0; m.phT = 0; m.cur = m.home.clone(); }
  get left() { return this.L.filter((q) => q.a.alive); }
  drain() { const n = this.left.length, W = 1.6 + n * 0.55; return this.T <= 0 ? 60 : W * (this.off.ammo ? 0.5 : 1); }
  tick(dt) {
    const m = this.m; this.T -= dt; if (this.T < 60 && !this.w1) { this.w1 = 1; m._say("o", "적 본대가 1분 뒤면 도착합니다. 서두르세요!"); }
    if (this.T <= 0 && !this.big) { this.big = 1; m._foeWarp(["bat", "car", "cru"], ["c", "본대가 왔어. 오래 못 버텨. 남은 것만 빨리 끄고 나가자!"], "적 본대 도착"); }
    if (!this.off.comm && (this.hT -= dt) < 0) { this.hT = 44; this._chase(4 + Math.min(4, m.lv >> 1)); if (!this.c1) { this.c1 = 1; m._say("o", "추격대가 붙었습니다. 통신소를 끄면 멈춥니다."); } }
    if (this.big && (this.bT = (this.bT ?? 8) - dt) < 0) { this.bT = 22; this._chase(5); }
  }
  // 조종사 뒤쪽 하늘에서 드론이 따라붙는다
  _chase(n) { const m = this.m, p = m.me.pos, w = m.s.world, a0 = Math.random() * 6.28; m.D = (m.D || []).filter((a) => a.alive); for (let i = 0; i < n && m.D.length < 12; i++) { const a = a0 + i * 0.22, x = clamp(p.x + Math.cos(a) * 115, -280, 280), z = clamp(p.z + Math.sin(a) * 115, -280, 280), b = m.combat.spawnBot({ kind: i % 4 === 3 ? "ace" : i % 3 === 2 ? "jet" : "grunt", team: 1, temp: true, hpScale: 0.65 + m.lv * 0.05, pos: new V3(x, Math.max(w.h(x, z), p.y - 10) + 26, z) }); if (b) { b.ai.home = p.clone(); m.D.push(b); } } m.s.hud.toast("추격대", "#ff8a6a", 1.8, 24); }
  killed(a) {
    const q = this.L.find((e) => e.a === a), m = this.m; if (!q || m.over) return; q.g.visible = false; m.s.fx.destroy(a.pos, 3.4); m.s.game.sound.play("bigkill"); (m.burn = m.burn || []).push({ p: a.pos.clone().setY(a.pos.y - 4), t: 0 });
    const k = q.r.k; this.off[k] = 1; m.s.hud.toast(q.r.ok, "#ffe2a0", 2.4, 26); if (k === "fuel") { m._foeDrop(); m._foeDrop(); } else if (k === "yard") { if (!this.big) { this.T += 60; if (this.T > 60) this.w1 = 0; } } else if (k === "food") { m.me.hp = m.me.maxHp; m.lives++; }
    const n = this.left.length; if (!n) m._win("보급이 끊겼어. 이제 저 진지는 며칠 못 버텨."); else if (n === 2) m._say("c", "두 곳 남았어. 거의 다 왔다.");
  }
  aim() { const p = this.m.me.pos; let b = null, bd = 1e9; for (const q of this.left) { const d = q.a.pos.distanceTo(p); if (d < bd) { bd = d; b = q; } } return b; }
  objective(o) { const q = this.aim(); if (!q) return null; o.pos = q.a.pos; o.label = q.r.nm; o.color = "#ffb070"; return o; }
  hud(h) { const m = this.m, q = this.aim(), T = Math.max(0, Math.ceil(this.T)); if (!q) return; h.objLine(`${q.r.nm} — ${q.r.d}`, "#ffe2b8", `${this.L.length - this.left.length}/${this.L.length}`); for (const e of this.left) h.bracket(e.a.pos, m.s.camera, 6, "#ffb070", e === q ? "" : e.r.nm, 0.7, 1.5); this.line = [T ? `적 본대 ${(T / 60) | 0}:${String(T % 60).padStart(2, "0")}` : "적 본대 도착", T > 60 ? "#ffd9a0" : "#ff8a6a"]; }
  dispose() { const sc = this.m.s.world.scene; for (const q of this.L) sc.remove(q.g); for (const g of this.geo || []) g.dispose(); if (this.gb) { this.gb.dispose(); this.gc.dispose(); for (const k in this.M) this.M[k].dispose(); this.vm.dispose(); } }
}

// ══ 작전: 지휘관 암살 ══ 함대 없이 혼자 숨어들어 대장만 잡고 빠져나온다
//  · 들키기 전(m.quiet)에는 적이 조종사를 겨누지 않는다. 가까이서 오래 보이거나 총을 쏘면 경계가 차고, 다 차면 들킨다
//  · 들키지 않고 치는 대장은 세 배로 아프다. 대장이 알아채면 그때부터는 제대로 된 싸움이다
export class Hunt {
  constructor(m) { this.m = m; this.see = 0; this.sT = 0; this.al = 0; this.eng = 0; this.out = 0; m.quiet = true; this.v = new V3(); }
  hello() { return [["c", "이번엔 혼자야. 함대는 뒤에서 기다릴게. 들키지만 마."], ["o", "낮게 날고 언덕이나 건물 뒤로 다니면 잘 안 보입니다."], ["o", "들키기 전에 대장을 치면 피해가 세 배예요. 끝나면 이 자리로 돌아오세요."]]; }
  start() {
    const m = this.m, B = m.sg.boss, w = m.s.world; m.phase = "op"; m.pi = 0; m.phT = 0; m.cur = m.home.clone(); m.lives = 2; m.C = new V3(B.x, w.h(B.x, B.z), B.z); m.boss = []; m.bossQ = B.L.slice(0, 1); m.bossN = 1; m._boss(true); this.b = m.boss[0]; if (this.b) { this.b.maxHp = this.b.hp = Math.round(this.b.hp * 0.72); this.b.guardK = 3; }
    const P = { x: B.x, z: B.z, ang: 0, v: m.C }; let U = m.pts[2].u.filter((u) => !/frigate|destroyer|cruiser|carrier/.test(u)).slice(0, 4); if (!U.length) U = ["aa", "sniperbot"]; U.forEach((u, i) => m._unit(u, P, i, null)); m.D = []; for (let i = 0; i < 4 + Math.min(3, m.lv >> 1); i++) { const p = m.pts[i % 3], a = m.combat.spawnBot({ kind: "grunt", team: 1, temp: true, hpScale: 0.7, pos: new V3(p.x + (i - 2) * 14, p.v.y + 36, p.z + 20) }); if (a) { a.ai.home = p.v.clone(); m.D.push(a); } }
  }
  // 지금 나를 볼 수 있는 적의 눈. 땅에 붙어 날면 보이는 거리가 절반이 된다
  _look(dt) {
    if ((this.sT -= dt) > 0) return this.rate || 0; this.sT = 0.16; const m = this.m, w = m.s.world, p = m.me.pos, low = p.y - w.h(p.x, p.z) < 14 ? 0.42 : 1, k = m.ops.cut ? 0.85 : 1; let r = 0; this.eye = null; let bd = 1e9; if (!m.me.alive) return (this.rate = 0);
    for (const a of m.combat.actors) { if (!a.alive || a.team !== 1 || a.targetable === false || !(a.kind === "turret" || a.kind === "bot" || a.unit && a.unit.root === a)) continue; const R = (a.kind === "turret" ? 78 : a.isStageBoss ? 60 : 66) * low * k, d = a.pos.distanceTo(p); if (d > R || !w.col.visible(this.v.copy(a.pos).setY(a.pos.y + 2.5), p, 2, a.collider)) continue; r += 0.05 + (1 - d / R) * 0.26; if (d < bd) { bd = d; this.eye = a; } } return (this.rate = Math.min(0.42, r));
  }
  drain() { return 0; }
  tick(dt) {
    const m = this.m, r = this._look(dt), B = this.b, near = B && B.alive && B.pos.distanceTo(m.me.pos) < 105; m.me.targetable = !m.quiet;
    if (this.out) { if (hyp(m.me.pos.x - m.home.x, m.me.pos.z - m.home.z) < 48 && m.me.alive) m._win("잘 빠져나왔어. 대장 없는 진지는 이제 아무것도 못 해."); return; }
    if (m.quiet) { this.see = clamp(this.see + (r > 0 ? r : -0.2) * dt, 0, 1); if (this.see > 0.5 && !this.t1) { this.t1 = 1; m._say("o", "눈치채려 합니다. 낮게 내려가서 숨으세요!"); } if (this.see >= 1) this._alarm(near); return; }
    if (this.eng) { for (const b of m.brains) b.update(dt); m.brains = m.brains.filter((b) => b.alive); return; } if (near && r > 0) { this._wake(); return; }
    this.al = r > 0 ? 0 : this.al + dt; this.see = clamp(1 - this.al / (m.ops.cut ? 5 : 9), 0, 1); if (this.see <= 0) { m.quiet = true; this.t1 = 0; if (B && B.alive) B.guardK = 3; m.s.hud.toast("적이 놓쳤다", "#8fffc8", 2, 26); }
  }
  _alarm(near) { const m = this.m; m.quiet = false; m.me.targetable = true; this.see = 1; this.al = 0; if (this.b) this.b.guardK = 1; this.n = (this.n | 0) + 1; m.s.hud.toast("들켰다", "#ff8a6a", 2.2, 30); if (near || this.b && this.b.hp < this.b.maxHp) this._wake(); else m._say("c", this.n > 1 ? "또 들켰어! 숨어서 따돌려." : "들켰어! 눈에서 벗어나면 다시 조용해질 거야."); if (!m.ops.cut) Raid.prototype._chase.call({ m }, 2 + Math.min(4, this.n + (m.lv >> 2))); }
  _wake() { if (this.eng || !this.b || !this.b.alive) return; this.eng = 1; this.b.guardK = 1; this.m._bossWake(); this.m._say("c", "대장이 알아챘어. 이제 숨을 필요 없어, 끝내!"); }
  hit(a, n, k) { const m = this.m; if (k !== m.me || !m.quiet || n <= 0 || this.out) return; this.see += a.isStageBoss || a.bossPart ? n / this.b.maxHp * 2.4 : 0.035; }
  killed(a) { const m = this.m; if (a !== this.b || m.over) return; this.out = 1; this.eng = 1; m.brains = []; m.quiet = false; m.me.targetable = true; m.cur = m.C.clone(); m.phT = 0; m._say("c", "잡았어! 다 몰려오기 전에 처음 자리로 돌아와!"); m.s.hud.toast("상륙 지점으로 빠져나가라", "#7fe6ff", 3, 28); Raid.prototype._chase.call({ m }, 6 + Math.min(4, m.lv >> 1)); }
  objective(o) { const m = this.m; if (this.out) { o.pos = (this.hp || (this.hp = m.home.clone())); o.label = "빠져나갈 곳"; o.color = "#7fe6ff"; return o; } if (!this.b || !this.b.alive) return null; o.pos = this.b.pos; o.label = "대장"; o.color = "#ff7a62"; return o; }
  hud(h) { const m = this.m; h.objLine(this.out ? "처음 자리로 빠져나가라" : m.quiet ? "들키지 말고 대장에게 다가가라" : this.eng ? "대장을 쓰러뜨려라" : "적의 눈에서 벗어나라", m.quiet || this.out ? "#bfeaff" : "#ffc0a8"); if (m.quiet && this.eye && this.eye.alive) h.bracket(this.eye.pos, m.s.camera, 4.5, "#ff9a70", "", 0.7, 1.5); this.line = null; }
  dispose() { this.m.me && (this.m.me.targetable = true); }
}
