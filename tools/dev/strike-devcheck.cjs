// 돌파 작전 장치 좌표 검사: 맵마다 돌파 작전을 열어 strikezones.js 의 dev 점이 구조물 속이 아닌지, 땅 위인지, 비행 한계 안인지 본다
//  + 구역 이웃(비행로 그래프)을 찍는다.  사용: node tools/dev/strike-devcheck.cjs [맵 ...]
const { chromium } = require("playwright");
const ALL = ["city", "canyon", "factory", "snow", "island", "moon", "empire", "airbase", "orbit", "outpost", "vault", "foundry", "spaceport", "frost", "ail", "aildune", "ailsea", "ailwood", "ailsky"];
(async () => {
  const maps = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  let bad = 0;
  for (const id of maps) {
    const r = await page.evaluate(async (id) => {
      const g = window.__game; g.ui.hide(); g.frame = () => {};
      const { ZONES } = await import("/js/modes/strikezones.js");
      const { MAPS } = await import("/js/maps/index.js");
      if (g.session) { g.session.dispose(); g.session = null; }
      const { Session } = await import("/js/session.js");
      const s = (g.session = new Session(g, { mode: "strike", map: id, op: 1, difficulty: "normal" })); g.state = "play";
      const m = s.mode, w = s.world, lim = w.size - 2, out = [];
      const chk = (zn, tag, q) => {
        const p = m._devP(q), gh = w.h(p.x, p.z), r = Math.max(Math.abs(p.x), Math.abs(p.z));   // 비행 한계: 축마다 ±(size-2)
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
        d.pts.forEach((q, i) => (nb += chk(z.name, `${d.k}#${i + 1}`, q)));
        if (d.pick) nb += chk(z.name, "pick", d.pick);
        if (d.drop) nb += chk(z.name, "drop", d.drop);
        if (m.zones && !m.zones.includes(z)) out.push(`  (참고) ${z.name}: 이 맵 돌파 작전에서 빠진 구역(본진·출발 근처)`);
      }
      const links = m.route ? m.zones.map((z, i) => `${z.name}${m.route.onLane[i] ? "" : "*"} → ${[...m.route.links[i]].map((j) => m.zones[j].name).join(", ")}`) : ["(구역 목록 없음)"];
      s.dispose(); g.session = null;
      return { out, nb, links };
    }, id);
    bad += r.nb;
    console.log(`== ${id}\n` + r.out.join("\n") + "\n  이웃:\n   " + r.links.join("\n   "));
  }
  console.log(`\n문제 ${bad}건` + (errs.length ? `\n오류: ${errs.slice(0, 5).join(" | ")}` : ""));
  await b.close();
})();
