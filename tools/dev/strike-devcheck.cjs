// 돌파 작전 장치 좌표 검사: 맵마다 돌파 작전을 열어 strikezones.js 의 dev 점이 구조물 속이 아닌지, 땅 위인지, 비행 한계 안인지 본다
//  + 구역 이웃(비행로 그래프)을 찍는다.  사용: node tools/dev/strike-devcheck.cjs [맵 ...]
const { chromium } = require("playwright");
const ALL = ["city", "city_r1", "city_r2", "city_r3", "canyon_r1", "canyon_r2", "canyon_r3", "airbase_r1", "airbase_r2", "airbase_r3", "island_r1", "island_r2", "island_r3", ...["factory", "snow", "frost", "outpost", "spaceport", "vault", "foundry", "empire", "orbit", "ail", "aildune", "ailwood", "ailsea", "ailsky"].flatMap((b) => [1, 2, 3].map((k) => `${b}_r${k}`)).filter((i) => !["factory_r2", "snow_r2", "frost_r2", "outpost_r2", "spaceport_r2", "orbit_r2", "ail_r2"].includes(i)), "canyon", "factory", "snow", "island", "moon", "empire", "airbase", "orbit", "outpost", "vault", "foundry", "spaceport", "frost", "ail", "aildune", "ailsea", "ailwood", "ailsky"];
(async () => {
  const maps = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  let bad = 0;
  for (const id of maps) {
    const r = await page.evaluate(async (id) => {
      const g = window.__game; g.ui.hide(); g.frame = () => {};
      const { ZONES } = await import("/js/modes/strikezones.js");
      const { MAPS } = await import("/js/maps/index.js");
      if (!MAPS[id]) return { skip: true };
      if (g.session) { g.session.dispose(); g.session = null; }
      const { Session } = await import("/js/session.js"); const out = [];
      // 맵 id 가 실제로 불려 오는 작전(지역 맵은 그 묶음 첫 작전, 기본맵은 13) — op 1 이면 기본·다른 지역 맵이 지역 맵 city_r1 로 바뀐다
      const op = { r1: 1, r2: 6, r3: 8 }[(/_(r\d+)$/.exec(id) || [])[1]] || 13;
      const s = (g.session = new Session(g, { mode: "strike", map: id, op, difficulty: "normal" })); g.state = "play";
      if (s.world.def && s.world.def.id && s.world.def.id !== id) out.push(`  (주의) 작전 ${op} 에서 ${id} 대신 ${s.world.def.id} 맵이 열림`);
      const m = s.mode, w = s.world, lim = w.size - 2;
      const chk = (zn, tag, q) => {
        const p = tag.includes("#") ? m._devFree(m._devP(q)) : m._devP(q), gh = w.h(p.x, p.z), r = Math.max(Math.abs(p.x), Math.abs(p.z));   // 비행 한계: 축마다 ±(size-2)
        const prob = [];
        if (w.col.blocked(p, 2.2)) prob.push("구조물 속");
        if (p.y - gh < 1.5) prob.push(`땅에 묻힘(${(p.y - gh).toFixed(1)})`);
        if (r > lim) prob.push(`한계 밖 r=${r.toFixed(0)}>${lim}`);
        out.push(`${prob.length ? "✗" : "✓"} ${zn} ${tag} (${p.x.toFixed(0)},${p.y.toFixed(0)},${p.z.toFixed(0)}) 지상+${(p.y - gh).toFixed(0)} ${prob.join(" ")}`);
        return prob.length;
      };
      let nb = 0;
      for (const z of ZONES[id] || []) {
        if (!z.dev) continue;
        const d = z.dev;
        if (d.k === "carry" || d.pick || d.drop) { out.push(`✗ ${z.name}: 옛 화물 운반(carry) 자료가 남아 있음`); nb++; }
        d.pts.forEach((q, i) => (nb += chk(z.name, `${d.k}#${i + 1}`, q)));
        // 실내 장치 임무(strikeindoor.js): 제어반·코어·탈출로·선로 표본
        const floor = (x, z) => { const sp = m._space && m._space(x, z); return sp && sp.floor !== undefined ? sp.floor : w.h(x, z); };
        const along = (P, step, f) => { for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / step)); for (let k = i ? 1 : 0; k <= n; k++) f(ax + (bx - ax) * k / n, az + (bz - az) * k / n, i); } };
        if (d.k === "breach") {
          d.doors.forEach((o, i) => { nb += chk(z.name, `문${i + 1} 제어반(${o.how})`, o.panel); if (w.col.blocked(m._devP([o.room[0], floor(o.room[0], o.room[1]) + 6, o.room[1]]), 2)) { out.push(`✗ ${z.name} 문${i + 1} 방 자리가 구조물 속`); nb++; } });
          const c = d.core, cy = (c[3] ? w.h(c[0], c[2]) : c[1]);
          if (w.col.blocked(m._devP([c[0], Math.max(cy, floor(c[0], c[2])) + 4, c[2]]), 2)) { out.push(`✗ ${z.name} 코어 자리가 구조물 속`); nb++; } else out.push(`✓ ${z.name} 코어 (${c[0]},${c[2]}) · 문 ${d.doors.length}개`);
        }
        if (d.k === "collapse") {
          let hit = [], n = 0;
          along(d.route, 4, (x, zz) => { n++; const p = m._devP([x, floor(x, zz) + (d.ry || 7), zz]); if (w.col.blocked(p, 2)) hit.push(`(${x.toFixed(0)},${zz.toFixed(0)})`); });
          out.push(`${hit.length ? "✗" : "✓"} ${z.name} 탈출로 표본 ${n}개${hit.length ? " 막힘 " + hit.slice(0, 6).join(" ") : ""}`); nb += hit.length ? 1 : 0;
        }
        if (d.k === "train") {
          let hit = [], n = 0;
          along(d.track, 3, (x, zz) => { n++; const y = d.ty !== undefined ? d.ty : floor(x, zz); for (const h of [1.6, 4.4]) if (w.col.blocked(m._devP([x, y + h, zz]), 1.5)) { hit.push(`(${x.toFixed(0)},${zz.toFixed(0)},+${h})`); break; } });
          out.push(`${hit.length ? "✗" : "✓"} ${z.name} 선로 표본 ${n}개(차체 높이 1.6·4.4, 반경 1.5)${hit.length ? " 막힘 " + hit.slice(0, 6).join(" ") : ""}`); nb += hit.length ? 1 : 0;
        }
        if (m.zones && !m.zones.includes(z)) out.push(`  (참고) ${z.name}: 이 맵 돌파 작전에서 빠진 구역(본진·출발 근처)`);
      }
      const links = m.route ? m.zones.map((z, i) => `${z.name}${m.route.onLane[i] ? "" : "*"} → ${[...m.route.links[i]].map((j) => m.zones[j].name).join(", ")}`) : ["(구역 목록 없음)"];
      s.dispose(); g.session = null;
      return { out, nb, links };
    }, id);
    if (r.skip) { console.log(`== ${id} 없는 맵 — 건너뜀`); continue; }
    bad += r.nb;
    console.log(`== ${id}\n` + r.out.join("\n") + "\n  이웃:\n   " + r.links.join("\n   "));
  }
  console.log(`\n문제 ${bad}건` + (errs.length ? `\n오류: ${errs.slice(0, 5).join(" | ")}` : ""));
  await b.close();
})();
