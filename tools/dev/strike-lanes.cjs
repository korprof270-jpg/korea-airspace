// 돌파 작전 주 비행로 데이터 생성: 각 맵 *-outer.js 의 LANES 를 브라우저에서 읽어 [x,z] 꺾은선 목록으로 sim/js/modes/strikelanes.js 에 적는다
//  사용: (서버가 8765 에 떠 있을 때) node tools/dev/strike-lanes.cjs
//  네온 시티는 LANES 를 내보내지 않으므로 city-outer.js lanes() 를 그대로 옮겨 적는다
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const MAPS = ["canyon", "factory", "snow", "island", "moon", "empire", "airbase", "orbit", "outpost", "vault", "foundry", "spaceport", "frost", "ail", "aildune", "ailsea", "ailwood", "ailsky"];
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage();
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const out = await page.evaluate(async (MAPS) => {
    const res = {};
    for (const id of MAPS) {
      const m = await import(`/js/maps/${id}-outer.js`);
      const L = m.LANES; if (!L) continue;
      const arr = Array.isArray(L) ? L : Object.values(L);
      res[id] = arr.map((l) => (Array.isArray(l) ? l : l.pts).map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]));
    }
    // 네온 시티(city-outer.js lanes()): 순환대로 · 천변 물길 · 북대로 · 남대로
    const R = 34, c = 220, loop = [], DEG = Math.PI / 180;
    for (const [qx, qz, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let i = 0; i <= 6; i += 2) { const a = (a0 + i * 15) * DEG; loop.push([Math.round(qx * (c - R) + Math.cos(a) * R), Math.round(qz * (c - R) + Math.sin(a) * R)]); }
    loop.push(loop[0]);
    res.city = [loop, [[-298, 60], [298, 60]], [[-30, -296], [-30, 45]], [[30, 75], [30, 262]]];
    return res;
  }, MAPS);
  let s = "// 돌파 작전 · 맵별 주 비행로(유도등) 꺾은선 [x,z] — tools/dev/strike-lanes.cjs 가 각 맵 *-outer.js 의 LANES 에서 만든 파일 (손으로 고치지 말고 다시 생성)\n";
  s += "//  strikeroute.js 가 이것으로 구역 사이 이웃(비행로로 이어진 곳)과 이동 경로를 정한다\nexport const LANES = {\n";
  for (const [id, ls] of Object.entries(out)) s += `  ${id}: ${JSON.stringify(ls)},\n`;
  s += "};\n";
  fs.writeFileSync(path.join(__dirname, "../../sim/js/modes/strikelanes.js"), s);
  console.log(Object.entries(out).map(([k, v]) => `${k}:${v.length}`).join(" "));
  await b.close();
})();
