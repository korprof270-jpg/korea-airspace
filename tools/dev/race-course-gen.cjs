// 레이싱 코스 만들기: 맵 전체를 도는 큰 코스를 충돌 구조에서 찾아 sim/js/maps/racelong.js 로 저장한다
//  PORT=… node tools/dev/race-course-gen.cjs <맵,맵,…|all> <조각 저장 폴더>   (sim/ 을 PORT 로 띄워 둔 상태)
//  node tools/dev/race-course-gen.cjs pack <조각 폴더>                        (조각들을 racelong.js 로 묶는다)
const fs = require("fs"), path = require("path"), OUT = path.join(__dirname, "../../sim/js/maps/racelong.js");
if (process.argv[2] === "pack") {
  const dir = process.argv[3], all = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) all[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, f)));
  const body = Object.entries(all).map(([id, ts]) => `  ${id}: [\n${ts.map((t) => "    " + JSON.stringify(t)).join(",\n")}\n  ]`).join(",\n");
  fs.writeFileSync(OUT, `// 맵 전체를 도는 레이싱 코스. tools/dev/race-course-gen.cjs 가 만든 자료 (손으로 고치지 말 것)\n// len: 한 바퀴 길이(m) · path: 레이싱 라인 (12 m 간격, 닫힌 길) · gates[].i: 그 통과 지점이 놓인 path 번호, 0 번은 출발선 깃발\nexport const RACE_LONG = {\n${body}\n};\n`);
  console.log(Object.keys(all).length, "맵"); process.exit(0);
}
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 320, height: 180 } });
  p.on("pageerror", (e) => console.log("ERR", e.stack.slice(0, 300)));
  await p.goto(`http://localhost:${process.env.PORT}/index.html`); await p.waitForFunction(() => !!window.__game);
  const ids = process.argv[2] === "all" ? await p.evaluate(async () => { const M = await import("/js/maps/index.js"); return [...M.RACE_MAP_LIST, ...M.MAP_LIST].map((m) => m.id); }) : process.argv[2].split(",");
  for (const id of ids) {
    const r = await p.evaluate(async (map) => {
      const g = window.__game; g.ui.hide(); g.frame = () => {}; if (g.session) { g.session.dispose(); g.session = null; }
      const { Session } = await import("/js/session.js"), M = (await import("/js/maps/index.js")).MAPS[map], T = await import("/vendor/three.module.min.js");
      const s = g.session = new Session(g, { mode: "race", map, track: M.tracks[0].id, laps: 1, rivals: 0, tier: "normal" }), w = s.world, col = w.col, V = T.Vector3;
      const water = w.waterY ?? w.def.water?.y ?? w.def.waterY ?? null, S = w.size, C = 8, H = 5, lim = S * 0.9, N = Math.floor(lim / C), top = Math.min(w.ceiling - 14, 190), P = new V();
      const ground = (x, z) => { const h = w.flyH(x, z); return water !== null ? Math.max(h, water) : h; };
      const gc = new Map(), G = (i, k) => { const q = i * 4096 + k; let v = gc.get(q); if (v === undefined) gc.set(q, v = ground(i * C, k * C)); return v; };
      const clear = (x, y, z, r = 12) => { P.set(x, y, z); return Math.min(col.nearest(P, r), y - ground(x, z)); };
      const cc = new Map(), used = new Map(), K = (i, j, k) => ((i + 200) * 400 + (k + 200)) * 100 + j;
      // 칸 비용: 막히면 0. 땅·건물 가까이 낮게 나는 길을 좋아하고 높이 뜨는 길은 비싸다
      const cost = (i, j, k) => {
        const q = K(i, j, k); let v = cc.get(q); if (v !== undefined) return v;
        const y = j * H + Y0, gy = G(i, k), a = y - gy;
        if (Math.abs(i) > N || Math.abs(k) > N || y > top || a < 5) v = 0;
        else { const c = clear(i * C, y, k * C); v = c < 4.6 ? 0 : (c < 6.5 ? 1.7 : c < 11.5 ? 0.92 : 1.05) * (1 + (Math.max(0, a - 14) / 26) ** 2); }
        cc.set(q, v); return v;
      };
      let lo = 1e9; for (let i = -N; i <= N; i += 2) for (let k = -N; k <= N; k += 2) lo = Math.min(lo, G(i, k)); const Y0 = Math.floor(lo) + 2, J = Math.ceil((top - Y0) / H);
      const nb = []; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let d = -1; d <= 1; d++) if (a || c) nb.push([a, d, c, Math.hypot(a * C, d * H * 1.7, c * C)]);
      const astar = (A, B, goalR) => {   // A → B 칸 (heap A*)
        const open = [], g0 = new Map(), from = new Map(), h = (i, j, k) => Math.hypot((i - B[0]) * C, (j - B[1]) * H, (k - B[2]) * C) * 0.92;
        const push = (e) => { let i = open.push(e) - 1; while (i) { const q = (i - 1) >> 1; if (open[q][0] <= e[0]) break; open[i] = open[q]; i = q; } open[i] = e; };
        const pop = () => { const t = open[0], e = open.pop(); if (open.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1][0] < open[c][0]) c++; if (open[c][0] >= e[0]) break; open[i] = open[c]; i = c; } open[i] = e; } return t; };
        push([h(...A), ...A]); g0.set(K(...A), 0); let n = 0;
        while (open.length && n++ < 90000) {
          const [, i, j, k] = pop(), q = K(i, j, k), gq = g0.get(q);
          if (Math.hypot(i - B[0], k - B[2]) <= goalR) { const o = [[i, j, k]]; let c = q; while (from.has(c)) { const f = from.get(c); o.push(f); c = K(...f); } return o.reverse(); }
          if (gq === -1) continue; g0.set(q, -1); const gv = done.get(q) ?? gq;
          for (const [a, d, c, L] of nb) { const x = i + a, y = j + d, z = k + c; if (y < 0 || y > J) continue; const m = cost(x, y, z); if (!m) continue; const e = K(x, y, z); if (g0.get(e) === -1) continue; const t = gv + L * m * (1 + (used.get(x * 4096 + z) || 0)); if (t < (g0.get(e) ?? 1e18)) { g0.set(e, t); done.set(e, t); from.set(e, [i, j, k]); push([t + h(x, y, z), x, y, z]); } }
        }
        return null;
      };
      let done = new Map();
      const near = (x, z) => { let best = null; for (let r = 0; r <= 7 && !best; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue; const i = Math.round(x / C) + a, k = Math.round(z / C) + c; for (let j = 0; j <= J; j++) { const m = cost(i, j, k); if (m) { const sc = m + r * 0.05; if (!best || sc < best[1]) best = [[i, j, k], sc]; break; } } } return best && best[0]; };
      const build = (pts) => {
        used.clear(); const W = pts.map(([x, z]) => near(x, z)).filter(Boolean); if (W.length < 5) return null;
        let path = [], cur = W[0];
        for (let i = 1; i <= W.length; i++) {
          done = new Map(); const last = i === W.length, seg = astar(cur, last ? W[0] : W[i], last ? 0 : 1.5); if (!seg) { if (last) return null; continue; }
          for (const q of path.slice(-6).concat(seg)) { if (last) break; }
          // 지나온 길 옆은 비싸게: 코스가 겹쳐 헷갈리지 않게 한다
          const old = path.length ? path[Math.max(0, path.length - 8)] : null; path = path.concat(seg.slice(path.length ? 1 : 0)); cur = seg[seg.length - 1];
          used.clear(); const E = path.length - 7; for (let q = i === 1 ? 7 : 0; q < E; q++) { if (q < 7) continue; const [x, , z] = path[q]; for (let a = -5; a <= 5; a++) for (let c = -5; c <= 5; c++) { const d = Math.hypot(a, c); if (d <= 5) { const e = (x + a) * 4096 + z + c; used.set(e, Math.max(used.get(e) || 0, 5 * (1 - d / 6))); } } }
        }
        let Q = path.map(([i, j, k]) => new V(i * C, j * H + Y0, k * C)); if (Q[0].distanceTo(Q[Q.length - 1]) < 1) Q.pop();
        // 부드럽게 (여유가 4.6 m 아래로 줄지 않는 한)
        const smooth = (n, w0) => { for (let r = 0; r < n; r++) for (let i = 0; i < Q.length; i++) { const a = Q[(i + Q.length - 1) % Q.length], c = Q[(i + 1) % Q.length], m = a.clone().add(c).multiplyScalar(0.5).lerp(Q[i], 1 - w0), k0 = clear(m.x, m.y, m.z, 8); if (k0 >= 4.4 || k0 >= clear(Q[i].x, Q[i].y, Q[i].z, 8)) Q[i] = m; } };
        const resample = (d) => { const c = new T.CatmullRomCurve3(Q, true, "centripetal"); c.arcLengthDivisions = Q.length * 8; const n = Math.round(c.getLength() / d); Q = Array.from({ length: n }, (_, i) => c.getPointAt(i / n)); };
        // 벽에 붙은 점은 트인 쪽으로 민다
        const push = (n) => { for (let r = 0; r < n; r++) for (const q of Q) { const k0 = clear(q.x, q.y, q.z, 8); if (k0 >= 5) continue; let bx = null, bk = k0; for (const [a, d, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0, 0.7], [-0.7, 0, 0.7], [0.7, 0, -0.7], [-0.7, 0, -0.7]]) { const e = clear(q.x + a, q.y + d, q.z + c, 8); if (e > bk + 0.02) { bk = e; bx = [a, d, c]; } } if (bx) { q.x += bx[0] * 0.8; q.y += bx[1] * 0.8; q.z += bx[2] * 0.8; } } };
        smooth(60, 0.6); resample(9); smooth(120, 0.6); resample(9); push(6); smooth(80, 0.6); resample(9); push(8); smooth(14, 0.5); push(4); resample(12);
        // 마무리: 너무 급한 굽이는 펴고, 이은 곡선이 벽에 가까운 자리는 트인 쪽으로 민다
        for (let r = 0; r < 26; r++) {
          const m = Q.length, at = (i) => Q[(i + m) % m];
          for (let i = 0; i < m; i++) { const a = at(i - 1), q = Q[i], c = at(i + 1), u = q.clone().sub(a), v = c.clone().sub(q), R = Math.min(u.length(), v.length()) / Math.max(1e-3, u.angleTo(v)); if (R > 17) continue; for (const e of [i, i - 1, i + 1]) { const x = at(e), t = at(e - 1).clone().add(at(e + 1)).multiplyScalar(0.5).lerp(x, 0.45); if (clear(t.x, t.y, t.z, 8) >= 3.9) x.copy(t); } }
          const cv = new T.CatmullRomCurve3(Q, true, "centripetal");
          for (let i = 0; i < m; i++) for (const f of [0, 0.25, 0.5, 0.75]) { const q = cv.getPoint((i + f) / m), k0 = clear(q.x, q.y, q.z, 8); if (k0 >= 3.6) continue; let bx = null, bk = k0; for (const [a, d, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0, 0.7], [-0.7, 0, 0.7], [0.7, 0, -0.7], [-0.7, 0, -0.7]]) { const e = clear(q.x + a * 1.5, q.y + d * 1.5, q.z + c * 1.5, 8); if (e > bk + 0.02) { bk = e; bx = [a, d, c]; } } if (bx) for (const [e, g] of [[i, 1 - f], [i + 1, f]]) { const x = at(e); x.x += bx[0] * g; x.y += bx[1] * g; x.z += bx[2] * g; } }
        }
        const n = Q.length, wrap = (i) => ((i % n) + n) % n;
        // 출발선: 낮고 평평하고 앞뒤가 트인 땅 위
        let bi = -1, bs = 1e9; for (let i = 0; i < n; i++) { const q = Q[i], gy = w.h(q.x, q.z), t = Q[wrap(i + 3)].clone().sub(Q[wrap(i - 3)]).setY(0).normalize(); if (q.y - gy > 16 || (water !== null && gy < water + 0.4) || w.offLand(q.x, q.z)) continue; let ok = 0; for (const d of [-22, -16, -10, 0, 10]) { const x = q.x + t.x * d, z = q.z + t.z * d, gg = w.h(x, z); ok += Math.abs(gg - gy) * 1.5; for (const e of [1.6, 3.5, 6]) if (col.solidAt(P.set(x, gg + e, z), 1.4)) ok += 25; if (water !== null && gg < water + 0.3 || w.offLand(x, z)) ok += 60; }
          const turn = Q[wrap(i + 8)].clone().sub(q).setY(0).normalize().dot(q.clone().sub(Q[wrap(i - 5)]).setY(0).normalize()); ok += (1 - turn) * 40 + (q.y - gy) * 0.8; if (ok < bs) { bs = ok; bi = i; } }
        if (bi < 0) return { bad: "출발선 없음" };
        Q = Q.slice(bi).concat(Q.slice(0, bi)); const q0 = Q[0], g00 = w.h(q0.x, q0.z); Q[0] = new V(q0.x, g00 + Math.max(4, Math.min(q0.y - g00, 6)), q0.z);
        // 통과 지점: 약 80 m 마다, 굽은 곳은 조금 더 촘촘히
        const I = [0]; { let last = 0; for (let i = 1; i < n; i++) { const d = (i - last) * 12, a = Q[i].clone().sub(Q[wrap(i - 2)]).normalize(), c = Q[wrap(last + 2)].clone().sub(Q[last]).normalize(); if ((d >= 90 || (d >= 60 && a.dot(c) < 0.6)) && (n - i) * 12 > 48) { I.push(i); last = i; } } }
        const c = new T.CatmullRomCurve3(Q, true, "centripetal"); c.arcLengthDivisions = n * 12; const len = c.getLength(); let bend = 0, worst = 99, bad = 0;
        for (let i = 0; i < 1500; i++) { const q = c.getPointAt(i / 1500), k = clear(q.x, q.y, q.z, 8); worst = Math.min(worst, k); if (k < 3) bad++; }
        { const m = Math.round(len / 6); for (let i = 0; i < m; i++) bend = Math.max(bend, c.getTangentAt(i / m).angleTo(c.getTangentAt((i + 1) % m / m)) / 6); }
        const f1 = (v) => +v.toFixed(1), path3 = Q.map((q) => [f1(q.x), f1(q.y), f1(q.z)]), gates = I.map((i, k) => k ? { t: "square", i } : { t: "flag", i: 0, p: [f1(Q[0].x), f1(g00), f1(Q[0].z)], w: 10, h: 6, cy: f1(Q[0].y - g00) });
        const hs = Q.map((q) => q.y - ground(q.x, q.z)).sort((a, d) => a - d);
        return { gates, path: path3, bad: 0, nbad: bad, len: Math.round(len), worst: f1(worst), R: Math.round(1 / bend), startCost: Math.round(bs), hmed: Math.round(hs[n >> 1]), hmax: Math.round(hs[n - 1]) };
      };
      const ring = (n, f) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + 0.3, r = f(i, a), k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.6; return [Math.cos(a) * r * S * k, Math.sin(a) * r * S * k].map((v) => Math.max(-lim + 4, Math.min(lim - 4, v))); });
      const best = (fs, want) => { let o = null, log = []; for (const f of fs) { const r = build(f); if (!r || r.bad) { log.push(r ? r.bad : "길 없음"); continue; } const sc = r.startCost * 0.5 + Math.max(0, 4 - r.worst) * 25 + r.nbad * 2 + Math.max(0, 16 - r.R) * 6 + Math.abs(r.len - want) / 25 + r.hmed; if (!o || sc < o.sc) o = { ...r, sc }; } return o || { bad: log.join() }; };
      const A = best([[9, 0.8], [9, 0.72], [9, 0.86], [12, 0.8], [7, 0.76], [12, 0.68]].map(([n, r]) => ring(n, (i) => r + 0.05 * Math.sin(i * 2.4))), S * 6);
      // 그랜드 투어: 맵을 여러 줄로 훑고 한쪽 끝을 따라 돌아온다 (길이 서로 겹치지 않는다)
      const snake = (rows, rot, mir) => { const o = [], z0 = -0.84, dz = 1.68 / (rows - 1); for (let r = 0; r < rows; r++) { const z = z0 + r * dz, xs = [-0.36, 0.06, 0.46, 0.84]; for (const x of r % 2 ? xs.reverse() : xs) o.push([x, z]); } o.push([-0.84, 0.84], [-0.84, 0.3], [-0.84, -0.3], [-0.84, -0.84]); return o.map(([x, z]) => { if (mir) z = -z; for (let i = 0; i < rot; i++) [x, z] = [-z, x]; return [x * lim * 0.97, z * lim * 0.97]; }); };
      const B = best([[4, 0], [4, 1], [4, 2], [4, 3], [4, 0, 1], [4, 1, 1], [4, 2, 1], [4, 3, 1]].map((q) => snake(...q)), S * 9.5);
      return { A, B, S, water };
    }, id);
    const sh = (t) => t.bad ? "실패 " + t.bad : `L${t.len} n${t.gates.length} 여유${t.worst}(${t.nbad}) R${t.R} 출발${t.startCost} 높이${t.hmed}/${t.hmax}`;
    console.log(id, "S" + r.S, "물" + r.water, "|", sh(r.A), "|", sh(r.B));
    fs.writeFileSync(path.join(process.argv[3], id + ".json"), JSON.stringify([["loop", "외곽 일주", 2, r.A], ["grand", "그랜드 투어", 3, r.B]].filter((x) => !x[3].bad).map(([tid, name, level, t]) => ({ id: tid, name, level, len: t.len, laps: 2, path: t.path, gates: t.gates }))));
  }
  await b.close();
})().catch((e) => { console.log(e); process.exit(1); });
