// 점령전의 작전 상황 (planetwar.js 가 부른다)
//  · RoadNav: 지역 맵의 길(map.siege.road)과 막히지 않은 땅을 8m 격자로 떠서 전차가 다닐 길을 찾는다. 길 위가 가장 싸므로 되도록 길로 다닌다
//  · Ops: 전차 대열 증원 · 이동 중 매복 · 지휘소의 지원 호출 · 아군 폭격. 한꺼번에 살아 있는 적은 CAP 를 넘지 않고, 남은 수비대는 길로 뒤따라 들어온다
import * as THREE from "../../vendor/three.module.min.js";
const V3 = THREE.Vector3, _p = new V3(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot;
export const TANK = new Set(["tank", "lighttank", "heavytank", "missiletank"]);
const CS = 8, HALF = 272, N = Math.round(HALF * 2 / CS), CAP = 38;

export class RoadNav {
  constructor(w, road) {
    this.w = w; this.road = road && road.length > 1 ? road : null; this.cost = new Float32Array(N * N); this.y = new Float32Array(N * N); this.on = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) this.y[k] = w.def.land ? w.def.height(this.cx(k), this.cz(k)) : w.h(this.cx(k), this.cz(k));
    const land = w.def.land, H = (x, z, y) => (land ? (land(x, z) ? w.def.height(x, z) : y) : w.h(x, z)); /* 뜬 갑판: 허공 쪽은 경사로 치지 않는다 */
    for (let k = 0; k < N * N; k++) {
      const x = this.cx(k), z = this.cz(k), y = this.y[k], s = Math.max(Math.abs(H(x + 4, z, y) - H(x - 4, z, y)), Math.abs(H(x, z + 4, y) - H(x, z - 4, y))) / 8, rd = this.road ? this.dist(x, z) : 99;
      let ok = s < (rd < 6 ? 0.62 : 0.5) && !(w.waterY !== undefined && y <= w.waterY + 0.6) && !(w.def.land && !w.def.land(x, z)); if (ok) ok = !w.col.blocked(_p.set(x, y + 3.4, z), rd < 6 ? 1.9 : 2.6);
      this.on[k] = rd < 6 ? 1 : 0; this.cost[k] = ok ? (rd < 6 ? 1 : rd < 14 ? 2.4 : 4.2) + s * 6 : 0;
    }
    // 이어진 땅끼리 번호를 매긴다. 건물 사이에 갇힌 작은 자리(30칸 미만)는 전차가 못 쓰는 땅으로 친다
    this.cp = new Int16Array(N * N); this.sz = [0]; const { cost, y, cp } = this, Q = []; for (let s = 0; s < N * N; s++) { if (!cost[s] || cp[s]) continue; const id = this.sz.length; let n = 0; Q.length = 0; Q.push(s); cp[s] = id; const L = []; while (Q.length) { const k = Q.pop(); L.push(k); n++; const i = k % N; for (const q of [i ? k - 1 : -1, i < N - 1 ? k + 1 : -1, k - N, k + N]) if (q >= 0 && q < N * N && cost[q] && !cp[q] && Math.abs(y[q] - y[k]) <= 4.6) { cp[q] = id; Q.push(q); } } if (n < 30) { for (const k of L) cost[k] = 0; n = 0; } this.sz.push(n); }
    this.g = new Float32Array(N * N); this.from = new Int32Array(N * N); this.heap = [];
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
  constructor(m) { this.m = m; this.nav = new RoadNav(m.s.world, m.sg.road); this.bombs = []; this.jets = null; this.wait = []; this.used = new Set(); this.pops = []; }
  get alive() { let n = 0; for (const a of this.m.combat.actors) if (a.alive && a.team === 1 && (a.kind === "bot" || a.unit && a.unit.root === a)) n++; return n; }
  // 새 진지: 수비대는 맵이 정한 부대의 세 배. 다 세우지 않고 일부는 길로 뒤따라 온다
  garrison(P) {
    this.P = P; this.t = 0; this.done = {}; this.used.clear(); this.wait = []; this.col = null; const room = Math.max(5, CAP - 14 - this.alive); const m = this.m, L = P.u.slice(), T = P.u.filter((u) => TANK.has(u)), R = P.u.filter((u) => !TANK.has(u) && !/frigate|destroyer|cruiser|carrier/.test(u)), G = [...T, ...R];
    if (G.length) for (let k = 0, n = P.u.length * 3 + Math.min(4, m.lv >> 1); k < n; k++) (k < P.u.length * 2 && L.length < room ? L : this.wait).push(k % 3 === 1 && this.nav.road ? ["tank", "lighttank", "heavytank"][k % 9 / 3 | 0] || "tank" : G[k % G.length]);
    this.amb = m.pi > 0 ? 1 : 0; return L;
  }
  // 전차는 길 위에 세우고 길 찾기를 붙인다
  spot(x, z) { const k = this.nav.snap(x, z, this.used); if (k < 0) return null; this.used.add(k); return new V3(this.nav.cx(k), this.m.s.world.h(this.nav.cx(k), this.nav.cz(k)), this.nav.cz(k)); }
  hook(a) { if (a && a.unit && TANK.has(a.utype)) { a.unit.nav = this.nav; a.unit.nv = null; } return a; }
  // 진지까지 길로 90~190m 떨어진, 조종사에게서 먼 칸
  _mouth(P) {
    const n = this.nav, b = n.snap(P.x, P.z), me = this.m.me.pos; let best = -1, bs = -1e9; if (b < 0) return null; for (let k = 0; k < N * N; k += 1) { if (n.road && !n.on[k] || !n.cost[k] || n.cp[k] !== n.cp[b]) continue; const x = n.cx(k), z = n.cz(k), d = hyp(x - P.x, z - P.z), q = hyp(x - me.x, z - me.z); if (d < 70 || d > 220 || q < 80) continue; const s = q - Math.abs(d - 130) * 0.6; if (s > bs) { bs = s; best = k; } }
    if (best < 0) return null; const path = n.find(best, b); return path && path.length > 6 ? path : null;
  }
  // 전차 대열이 길을 따라 들어온다
  column(P, L, say) {
    const m = this.m, n = this.nav, path = this._mouth(P); if (!path || !L.length) return false; const U = [];
    L.slice(0, 6).forEach((u, i) => { const k = path[Math.min(i * 2, path.length - 1)], a = m._unit(u, P, i, null, new V3(n.cx(k), m.s.world.h(n.cx(k), n.cz(k)), n.cz(k))); if (!a) return; const d = this.spot(P.x + rnd(-28, 28), P.z + rnd(-28, 28)); if (d) { a.unit.home.copy(d); a.unit.march = { x: d.x, z: d.z }; } P.U.push(a); U.push(a); });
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
    this._jet(dt); const m = this.m; if (m.phase !== "fight" || !this.P) { if (m.phase === "boss" && !this.jets) { this.bt = (this.bt || 0) + dt; if (this.bt > 24 && !this.bossB) { this.bossB = 1; const T = m.pts[2].U.filter((a) => a.alive), q = T.length ? T[0].pos : m.C; this.strike(new V3(q.x - m.dirF.x * 40, 0, q.z - m.dirF.z * 40), new V3(q.x + m.dirF.x * 40, 0, q.z + m.dirF.z * 40), ["c", "주변에 남은 놈들은 폭격기가 맡을게. 대장만 봐!"]); } } return; }
    const P = this.P, D = this.done, tl = P.T.filter((a) => a.alive).length, dm = hyp(m.me.pos.x - P.x, m.me.pos.z - P.z), n = this.alive; this.t += dt;
    if (this.amb && this.t > 2 && dm < P.gap * 0.62 && dm > 62) this.ambush(P);
    // 포탑이 절반 무너지거나 오래 끌면 뒤에 있던 전차가 길로 들어온다
    if (!D.col && this.wait.length && n < CAP - 3 && (tl <= P.T.length / 2 || this.t > 45) && dm < 170) { D.col = 1; const W = this.wait, L = [...W.filter((u) => TANK.has(u)), "tank", "lighttank", "tank"].slice(0, 5); this.wait = W.filter((u) => !TANK.has(u)); if (this.column(P, L, ["o", m.pi === 0 ? "적 전차가 길을 따라 옵니다." : m.pi === 1 ? "또 전차 대열이에요. 길 쪽을 보세요." : "마지막 전차 부대가 길로 들어와요."])) D.colT = this.t; }
    // 대열이 길에 늘어섰을 때 폭격
    if (D.colT && !D.bomb && this.t > D.colT + 6) { const L = this.col.filter((a) => a.alive); D.bomb = 1; if (L.length > 1) this.strike(L[L.length - 1].pos.clone(), L[0].pos.clone(), ["c", m.pi === 0 ? "길에 줄지어 있네. 폭격기 보낼게, 비켜 있어!" : m.pi === 1 ? "한 번 더 폭격할게. 길에서 떨어져!" : "폭격기 마지막 한 번이야. 잘 써!"]); }
    // 남은 보병 로봇은 조금씩 채운다
    if (this.wait.length && n < CAP - 10 && this.t > 12 && (this.wT = (this.wT || 0) - dt) < 0) { this.wT = 3.5; const i = this.wait.findIndex((u) => !TANK.has(u)); if (i >= 0) { const a = m._unit(this.wait.splice(i, 1)[0], P, 5 + this.wait.length, null); if (a) P.U.push(a); } }
    // 지휘소가 오래 살아 있으면 드론을 더 부른다
    if (!D.call && P.core.alive && this.t > 70 && dm < 160) { D.call = 1; m.dLeft += 8; m.dT = 0; m._say("o", "지휘소가 지원을 부르고 있어요. 저것부터 꺼야 합니다."); m.s.hud.toast("적 지원 호출", "#ff8a6a", 2, 26); }
  }
  dispose() { const sc = this.m.s.world.scene; for (const q of this.all || []) sc.remove(q); if (this.bg) { this.bg.dispose(); this.bm.dispose(); } }
}
