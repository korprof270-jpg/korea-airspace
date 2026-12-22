// 돌파 작전 줄거리 표 검사 (브라우저 없이): 구역이 그 맵에 있는가 · 장치 임무가 장치와 맞는가 · 단계 수 · 28자 · 같은 줄 · 맵 변형 중복.  사용: node tools/dev/plot-check.mjs
const st = { getItem: () => null, setItem() {} }; Object.assign(globalThis, { window: globalThis, Image: class {}, location: { search: "", hostname: "x", href: "http://x/" }, localStorage: st, document: { createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, documentElement: { style: {} }, querySelector: () => null } });
const J = "../../sim/js/", R = await import(J + "modes/strikerun.js"), Z = await import(J + "modes/strikezones.js"), V = await import(J + "maps/stagevar.js"), C = await import(J + "modes/strikecomms.js"), S = await import(J + "modes/strike.js"), M = await import(J + "maps/index.js"), MM = await import(J + "modes/strikemissions.js");
let bad = 0; const no = (t) => { bad++; console.log("✗", t); }, seen = new Map(), vs = new Map();
const RG = (await import(J + "maps/region/index.js")).REGION_MAPS, MAPD = (id) => M.MAPS[id] || RG[id];
// 출발 기지·본진·성문에 가까워 strike.js 가 빼는 구역 (같은 식)
const drop = (D, spec, P) => { const f = V.strikeFrame(D, spec), out = [], d = (q, p) => Math.hypot(q.x - p[0], q.z - p[1]); for (const sp of P.st) for (const nm of [sp.z, ...(sp.v || [])]) { const z = Z.ZONES[D.id].find((e) => e.name === nm); if (!z) continue; if (d(z, f.fin) <= 110) out.push([nm, "본진"]); else if (d(z, f.gate) <= 60) out.push([nm, "성문"]); else if (d(z, f.home) <= 50) out.push([nm, "출발 기지"]); } return out; };
if (process.argv.includes("--zones")) {   // 그 맵의 구역마다: 장치 · 어느 변형(2~8)에서 살아남는가
  for (const id of process.argv[process.argv.indexOf("--zones") + 1].split(",")) { console.log(id); for (const z of Z.ZONES[id]) { const ok = []; for (let v = 2; v <= 8; v++) { const D = MAPD(id); V.PICK[16] = { ...V.PICK[16], [id]: v }; if (!drop(D, V.stageSpec(D, 16), { st: [{ z: z.name }] }).length) ok.push(v); } console.log("  ", z.name, z.dev ? z.dev.k : "-", ok.join("")); } } process.exit(0);
}
if (process.argv.includes("--pick")) {   // 2막 변형 고르기: 구역이 하나도 안 빠지고, 이미 쓴 (맵, 변형)과 덜 겹치는 것
  const used = {}, pick = {}; const bump = (k) => (used[k] = (used[k] || 0) + 1);
  for (let n = 1; n <= 30; n++) for (const c of R.CAMPS) {
    const id = V.strikeMapId(R.campMap(c.id, n), n), D = MAPD(id), P = Z.plotOf(c.id, n), reg = !!RG[id]; delete (V.PICK[n] || {})[id];
    if (n <= 15) { bump(id + "#" + V.stageSpec(D, n).op); continue; }
    let best = null; const g = V.opGroup(n);
    for (let v = reg ? 1 : 2; v <= (reg ? g.to - g.from + 1 : 8); v++) {
      (V.PICK[n] = V.PICK[n] || {})[id] = v; const sp = V.stageSpec(D, n); if (n === 22 && reg && D.surface && !sp.surface) continue; if (n !== 22 && sp.surface) continue;
      const k = drop(D, sp, P), s = k.length * 100 + (used[id + "#" + sp.op] || 0) * 10 + (n === g.to ? 8 - v : 0) * 0.5; if (!best || s < best.s) best = { s, v, k, op: sp.op };
    }
    pick[n] = pick[n] || {}; pick[n][id] = best.v; V.PICK[n][id] = best.v; bump(id + "#" + best.op); if (best.k.length) console.log(`! ${c.id}:${n} ${id}: ${best.k.map((e) => e.join("←")).join(", ")}`);
  }
  console.log(Object.entries(pick).map(([n, o]) => `  ${n}: { ${Object.entries(o).map(([k, v]) => `${k}: ${v}`).join(", ")} },`).join("\n")); process.exit(0);
}
if (S.OPS.length !== R.RUN_N || V.STAGE_OPS !== R.RUN_N) no("미션 수가 서로 다름");
for (const c of R.CAMPS) for (let n = 1; n <= R.RUN_N; n++) {
  const base = R.campMap(c.id, n), id = V.strikeMapId(base, n), P = Z.plotOf(c.id, n), L = Z.ZONES[id] || [], O = S.OPS[n - 1], T = `${c.id}:${n} ${id}`;
  if (n > 15 && Z.ACT2[c.id][n - 16][0] !== id) no(`${T}: 메모한 맵 ${Z.ACT2[c.id][n - 16][0]}`);
  if (!P) { no(T + ": 줄거리 없음"); continue; }
  if (P.st.length !== O.stages - 1) no(`${T}: 구역 ${P.st.length} ≠ 단계 ${O.stages}-1`);
  for (const q of P.st) { const z = L.find((e) => e.name === q.z); if (!z) { no(`${T}: 구역 없음 ${q.z}`); continue; } if (MM.DEV_KINDS.slice(0, 6).includes(q.t) && !["recon", "rescue", "intercept", "escort", "chase"].includes(q.t) && !(z.dev && z.dev.k === q.t)) no(`${T}: ${q.z} 장치 ${z.dev && z.dev.k} ≠ ${q.t}`); for (const k of ["from", "to"]) if (q[k] && !L.find((e) => e.name === q[k])) no(`${T}: ${k} ${q[k]}`); }
  const D = MAPD(id); if (n > 15) for (const [z, y] of drop(D, V.stageSpec(D, n), P)) no(`${T}: ${z} 이(가) ${y} 과 가까워 빠짐`);
  const D0 = M.MAPS[id] || (await import(J + "maps/region/index.js")).REGION_MAPS[id], v = V.stageSpec(D0, n), key = `${id}#${v.op}`; if (vs.has(key)) console.log(`· 같은 변형: ${T} = ${vs.get(key)} (${key})`); else vs.set(key, `${c.id}:${n}`);
  const W = C.COMMS[c.id].m[n - 1]; if (W.i.length !== P.st.length) no(`${T}: 통신 ${W.i.length}`);
  if (n > 15) for (const l of [...W.s, ...W.e, ...W.i.flat()]) { const k = l.slice(2); if (k.length > 28) no(`${T}: ${k.length}자 ${k}`); if (seen.has(k)) no(`${T}: 같은 줄 ${k}`); seen.set(k, 1); }
}
console.log(bad ? `문제 ${bad}` : "문제 0"); process.exit(bad ? 1 : 0);
