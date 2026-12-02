// 돌파 작전 · 비행로 그래프: 주 비행로(strikelanes.js)로 구역 사이 이웃을 정하고, 구역에서 구역으로 가는 길을 비행로를 따라 잡는다
//  · 마디 = 비행로 꺾은 점 + 구역이 비행로에 닿는 점 + 구역 중심. 비행로 끝이 다른 비행로 가까이(25m) 오면 서로 잇는다
//  · 이웃: 한 구역에서 비행로를 따라가다 다른 구역을 처음 만나면 이웃 (그 구역을 지나쳐 더 가지 않는다)
//  · 비행로에 닿지 않는 구역(옛 안쪽 구역 등)은 가까운 구역 둘을 이웃으로 더한다
const ATTACH = 32, JOIN = 25, NEAR_MIN = 2;

const segProj = (px, pz, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2));
  const x = a[0] + dx * t, z = a[1] + dz * t;
  return { x, z, t, d: Math.hypot(px - x, pz - z) };
};

export class StrikeRoute {
  // lanes: [[ [x,z], ... ], ...] · zones: [{x,z,r}, ...]
  constructor(lanes, zones) {
    this.zones = zones;
    const N = (this.N = []), E = (this.E = []);
    const node = (x, z, zi = -1) => { N.push({ x, z, zi }); E.push([]); return N.length - 1; };
    const edge = (i, j) => { if (i === j) return; const d = Math.hypot(N[i].x - N[j].x, N[i].z - N[j].z); E[i].push([j, d]); E[j].push([i, d]); };
    this.zn = zones.map((z, i) => node(z.x, z.z, i));
    // 비행로 선분마다 끼워 넣을 점(비행로 잇는 점·구역이 닿는 점)을 모았다가, t 순서대로 꿰어 잇는다
    const L = (lanes || []).filter((l) => l && l.length >= 2).map((pts) => ({ pts, id: pts.map((p) => node(p[0], p[1])), ins: pts.slice(1).map(() => []) }));
    const nearSeg = (x, z, l, lim) => { let best = null; for (let k = 0; k < l.pts.length - 1; k++) { const q = segProj(x, z, l.pts[k], l.pts[k + 1]); if (q.d < lim && (!best || q.d < best.d)) best = { ...q, k }; } return best; };
    for (const l of L) for (const e of [0, l.pts.length - 1]) {
      const p = l.pts[e];
      for (const o of L) { if (o === l) continue; const q = nearSeg(p[0], p[1], o, JOIN); if (q) { const m = node(q.x, q.z); o.ins[q.k].push([q.t, m]); edge(l.id[e], m); } }
    }
    this.onLane = zones.map(() => false);
    zones.forEach((z, zi) => {
      for (const l of L) {
        const q = nearSeg(z.x, z.z, l, (z.r || 25) + ATTACH); if (!q) continue;
        const m = node(q.x, q.z); N[m].az = zi; l.ins[q.k].push([q.t, m]); edge(this.zn[zi], m); this.onLane[zi] = true;
      }
    });
    for (const l of L) for (let k = 0; k < l.id.length - 1; k++) {
      const seq = [l.id[k], ...l.ins[k].sort((a, b) => a[0] - b[0]).map((x) => x[1]), l.id[k + 1]];
      for (let i = 0; i < seq.length - 1; i++) edge(seq[i], seq[i + 1]);
    }
    // 이웃
    const links = (this.links = zones.map(() => new Set()));
    zones.forEach((z, zi) => { for (const j of this._reach(zi)) { links[zi].add(j); links[j].add(zi); } });
    zones.forEach((z, zi) => {
      if (links[zi].size >= NEAR_MIN) return;
      const near = zones.map((o, j) => [j, Math.hypot(o.x - z.x, o.z - z.z)]).filter(([j]) => j !== zi && !links[zi].has(j)).sort((a, b) => a[1] - b[1]);
      for (const [j] of near.slice(0, NEAR_MIN - links[zi].size)) { links[zi].add(j); links[j].add(zi); }
    });
  }
  // 구역 zi 에서 비행로를 따라 처음 만나는 다른 구역들
  _reach(zi) {
    const N = this.N, E = this.E, dist = new Map([[this.zn[zi], 0]]), out = new Set(), q = [[0, this.zn[zi]]];
    while (q.length) {
      q.sort((a, b) => b[0] - a[0]);
      const [d, i] = q.pop();
      if (d > dist.get(i)) continue;
      const hit = N[i].zi >= 0 ? N[i].zi : N[i].az ?? -1;
      if (hit >= 0 && hit !== zi) { out.add(hit); continue; }   // 다른 구역(또는 그 구역이 비행로에 닿는 점)을 만나면 거기서 멈춘다
      if (d > 900) continue;
      for (const [j, w] of E[i]) { const nd = d + w; if (nd < (dist.get(j) ?? 1e9)) { dist.set(j, nd); q.push([nd, j]); } }
    }
    return out;
  }
  // (x,z) 에서 구역 toZi 까지 비행로를 따르는 꺾은 점 목록 [[x,z], ...] (마지막 = 구역 중심). 길이 너무 돌아가면 곧장 간다
  path(x, z, toZi, fromZi = -1) {
    const N = this.N, E = this.E, goal = this.zn[toZi], T = this.zones[toZi];
    const direct = Math.hypot(T.x - x, T.z - z);
    const src = [];
    if (fromZi >= 0) src.push([this.zn[fromZi], Math.hypot(N[this.zn[fromZi]].x - x, N[this.zn[fromZi]].z - z)]);
    // 지금 자리에서 가까운 비행로 마디(80m 안)도 출발점으로
    N.forEach((n, i) => { if (n.zi < 0) { const d = Math.hypot(n.x - x, n.z - z); if (d < 80) src.push([i, d]); } });
    if (!src.length) return [[T.x, T.z]];
    const dist = new Map(), prev = new Map(), q = [];
    for (const [i, d] of src) if (d < (dist.get(i) ?? 1e9)) { dist.set(i, d); prev.set(i, -1); q.push([d, i]); }
    while (q.length) {
      q.sort((a, b) => b[0] - a[0]);
      const [d, i] = q.pop();
      if (d > dist.get(i)) continue;
      if (i === goal) break;
      for (const [j, w] of E[i]) { const nd = d + w; if (nd < (dist.get(j) ?? 1e9)) { dist.set(j, nd); prev.set(j, i); q.push([nd, j]); } }
    }
    if (!dist.has(goal) || dist.get(goal) > direct * 1.9 + 80) return [[T.x, T.z]];
    const pts = [];
    for (let i = goal; i >= 0; i = prev.get(i)) pts.push([N[i].x, N[i].z]);
    pts.reverse();
    // 너무 촘촘한 점과 출발점 바로 옆 점은 덜어 낸다
    const out = [];
    for (const p of pts) { const l = out.length ? out[out.length - 1] : [x, z]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 18) out.push(p); }
    if (!out.length || out[out.length - 1][0] !== T.x || out[out.length - 1][1] !== T.z) out.push([T.x, T.z]);
    return out;
  }
}
