// 스토리 대화 장면 인물 배치 검사: 인물 하나·둘·셋·무전 구성을 실제 VN 으로 틀어 스프라이트 상자를 재고 규격 위반을 표시한다
//  사용: node tools/dev/vn-check.cjs [--tag before|after] [--quick] [--sheet] [--rep] [--sim <sim 폴더>]
//   (무대 페이지를 스스로 띄운다. --sim <sim 폴더> 로 다른 사본도 검사 가능)
//  --nocheck : 측정 없이 사진만
//  --sheet : 모든 인물을 1280x720 무대에 하나씩 세운 모음 사진 tools/dev/shots/vn-<tag>.png
//  --rep   : 대표 장면 사진 tools/dev/shots/vn-<tag>-<이름>.png
//  규격(STD): 화면 높이 vh 기준. 스프라이트 높이 0.30~0.84 vh, 머리 위가 0.10 vh 아래, 머리(위 35%)가 대사창·상단 버튼과 안 겹침,
//   두 스프라이트 몸통(가운데 70%) 가로 겹침은 좁은 쪽의 45% 이하, 화면 밖으로 안 나감, 화자는 항상 1명(밝게)이고 나머지는 어둡게, 같은 자리에 둘 금지
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const A = process.argv.slice(2);
const flag = (n) => A.includes("--" + n), val = (n, d) => { const i = A.indexOf("--" + n); return i >= 0 ? A[i + 1] : d; };
const TAG = val("tag", "after"), OUT = path.join(__dirname, "shots");
const VIEWS = [["844x390", 844, 390], ["1280x720", 1280, 720], ["390x844", 390, 844]];
const STD = { hMin: 0.30, hMax: 0.84, topMin: 0.10, overlapMax: 0.45 };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  // 게임 전체(3D)를 띄우지 않고, 대화 장면(VN)만 가벼운 무대 페이지에 올린다 — dev 서버 없이 이 스크립트가 직접 sim 폴더를 서빙한다
  const SIM = path.resolve(val("sim", path.join(__dirname, "..", "..", "sim")));
  const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
  const STAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/sim.css"><body style="margin:0;background:#000"><script type="module">import { VN } from "/js/vn.js"; window.__vn = new VN({}); window.__ready = true;</script>`;
  const server = require("http").createServer((req, res) => {
    const u = decodeURIComponent(req.url.split("?")[0]);
    if (u === "/__stage.html") { res.setHeader("content-type", "text/html"); return res.end(STAGE); }
    const f = path.join(SIM, u);
    if (!f.startsWith(SIM) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader("content-type", MIME[path.extname(f)] || "application/octet-stream"); fs.createReadStream(f).pipe(res);
  }).listen(0);
  await new Promise((r) => server.once("listening", r));
  const PORT_ = server.address().port;
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
  await page.goto(`http://localhost:${PORT_}/__stage.html`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });

  // 대본에서 실제로 같이 서는 조합을 뽑는다 (최근 10줄 안에 말한 인물)
  const cfg = await page.evaluate(async () => {
    const { SCENES } = await import("/js/scenes.js"), { ART } = await import("/img/story/chars/art.js");
    const flat = (L, out) => { for (const it of L || []) { if (typeof it === "string") out.push(it); else if (it.choice) for (const c of it.choice) flat(c.then, out); else if (it.if) { flat(it.then, out); flat(it.else, out); } } };
    const sets = new Map();
    for (const v of Object.values(SCENES)) for (const part of ["pre", "post"]) {
      const out = []; flat(v[part], out); let recent = [], n = 0;
      for (const s of out) {
        if (s === "@clear" || s.startsWith("@bg ")) { recent = []; continue; } if (s[0] === "@") continue;
        const i = s.indexOf("|"), w = s.slice(0, i).split(":")[0]; if (!w) continue; n++;
        recent = recent.filter((r) => n - r.n <= 10 && r.w !== w); const alive = [w, ...recent.map((r) => r.w)].filter((x) => ART[x]); recent.push({ w, n });
        const key = [...new Set(alive)].sort().join("+"), cur = sets.get(key) || { who: [...new Set(alive)].sort(), last: w, c: 0 }; cur.c++; cur.last = w; sets.set(key, cur);
      }
    }
    const all = [...sets.values()];
    const solo = Object.keys(ART).map((w) => ({ who: [w], last: w }));
    const pairs = all.filter((s) => s.who.length === 2);
    const trip = all.filter((s) => s.who.length === 3).sort((a, b) => b.c - a.c);
    const big = all.filter((s) => s.who.length >= 4).sort((a, b) => b.c - a.c);
    return { solo, pairs, trip, big, art: Object.keys(ART) };
  });
  const quick = flag("quick");
  const list = [];
  for (const s of cfg.solo) list.push({ kind: "solo", ...s });
  for (const s of cfg.pairs.slice(0, quick ? 10 : 999)) list.push({ kind: "pair", ...s });
  for (const s of cfg.trip.slice(0, quick ? 4 : 14)) list.push({ kind: "trio", ...s });
  for (const s of cfg.big.slice(0, quick ? 2 : 5)) list.push({ kind: "big", ...s });
  list.push({ kind: "radio", who: ["관제"], last: "관제" }, { kind: "radio", who: ["노을", "관제"], last: "관제" }, { kind: "radio", who: ["서하린", "관제", "에이아"], last: "에이아" });
  // 순서: 나열 순으로 한 번씩 말하고 마지막에 last 가 말한다
  const linesOf = (c) => { const ord = c.who.filter((w) => w !== c.last).concat(c.last); return ["@bg airbase", ...ord.concat([c.last]).map((w, i) => `${w}:${i % 2 ? "smile" : "normal"}|테스트 대사 ${i + 1}`)]; };

  const run = async (c) => {
    const lines = linesOf(c);
    await page.evaluate((lines) => { const vn = window.__vn; if (vn.el) vn.close(false); vn.play(lines, {}); vn.el.classList.add("in"); }, lines);
    const n = lines.filter((l) => l[0] !== "@").length;
    for (let i = 1; i < n; i++) { await page.evaluate(() => { const vn = window.__vn; vn._advance(); vn._advance(); }); await page.waitForTimeout(60); }
    await page.waitForFunction(() => [...document.querySelectorAll(".vn-ch")].every((e) => !e.dataset.src || (e.complete && e.style.visibility !== "hidden")), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(700);
    return page.evaluate(() => {
      const vw = innerWidth, vh = innerHeight, R = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const box = R(document.querySelector(".vn-box")), btn = R(document.querySelector(".vn-btns")), ttl = document.querySelector(".vn-title") ? R(document.querySelector(".vn-title")) : null;
      const chs = [...document.querySelectorAll(".vn-ch")].filter((e) => e.classList.contains("on") && getComputedStyle(e).opacity > 0.3 && getComputedStyle(e).visibility !== "hidden")
        .map((e) => {   // 상자 안에서 그림이 실제로 차지하는 영역 (object-fit: contain, 아래 맞춤)
          const r = R(e), nw = e.naturalWidth || 1, nh = e.naturalHeight || 1, k = Math.min(r.w / nw, r.h / nh), cw = nw * k, chh = nh * k;
          const q = { l: r.l + (r.w - cw) / 2, r: r.l + (r.w + cw) / 2, b: r.b, t: r.b - chh, w: cw, h: chh };
          return { who: e.dataset.who, dim: e.classList.contains("dim"), ...q, op: +getComputedStyle(e).opacity };
        });
      return { vw, vh, box, btn, ttl, chs };
    });
  };
  const ov = (a, b) => { const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t); return w > 0 && h > 0 ? w * h : 0; };
  const check = (c, m, vname) => {
    const bad = [], { vw, vh } = m, vis = m.chs;
    const portrait = vw < vh;
    for (const s of vis) {
      const hh = s.h / vh;
      if (hh < STD.hMin || hh > STD.hMax) bad.push(`${s.who} 높이 ${(hh * 100).toFixed(0)}%vh`);
      if (s.t / vh < STD.topMin) bad.push(`${s.who} 머리 위 ${(s.t / vh * 100).toFixed(0)}%vh`);
      if (s.l < -2 || s.r > vw + 2) bad.push(`${s.who} 화면 밖 ${s.l.toFixed(0)}..${s.r.toFixed(0)}`);
      const head = { l: s.l, r: s.r, t: s.t, b: s.t + s.h * 0.35 };
      if (ov(head, m.box) > 0) bad.push(`${s.who} 머리가 대사창과 겹침`);
      if (ov(head, m.btn) > 0 || (m.ttl && ov(head, m.ttl) > 0)) bad.push(`${s.who} 머리가 상단 버튼과 겹침`);
    }
    if (!portrait) for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i], q = vis[j], core = (x) => ({ l: x.l + x.w * 0.15, r: x.r - x.w * 0.15, w: x.w * 0.7 }), ca = core(a), cq = core(q), w = Math.min(ca.r, cq.r) - Math.max(ca.l, cq.l), nw = Math.min(ca.w, cq.w);   // 팔·무기·드론이 뻗은 가장자리는 빼고 몸통(가운데 70%)끼리 잰다
      if (w > 0 && w / nw > STD.overlapMax) bad.push(`${a.who}·${q.who} 가로 겹침 ${(w / nw * 100).toFixed(0)}%`);
      if (Math.abs((a.l + a.r) / 2 - (q.l + q.r) / 2) < 8) bad.push(`${a.who}·${q.who} 같은 자리`);
    }
    const speakerPortrait = c.last !== "관제";
    const bright = vis.filter((s) => !s.dim);
    if (speakerPortrait && vis.length && bright.length !== 1) bad.push(`화자 강조 ${bright.length}명`);
    if (speakerPortrait && vis.length && bright[0] && bright[0].who !== c.last) bad.push(`화자 아님 ${bright[0].who}`);
    const expect = c.who.filter((w) => cfg.art.includes(w)).length;
    return { bad, vis: vis.length, expect };
  };

  const rows = []; let nbad = 0;
  for (const [vname, w, h] of flag("nocheck") ? [] : VIEWS) {
    await page.setViewportSize({ width: w, height: h });
    for (const c of list) {
      const m = await run(c), r = check(c, m, vname);
      const sp = m.chs.map((s) => `${s.who}${s.dim ? "" : "*"}[${(s.h / m.vh * 100).toFixed(0)}%h top${(s.t / m.vh * 100).toFixed(0)} base${(s.b / m.vh * 100).toFixed(0)} x${((s.l + s.r) / 2 / m.vw * 100).toFixed(0)}%]`).join(" ");
      rows.push({ vname, kind: c.kind, who: c.who.join("+"), ...r, sp });
      if (r.bad.length) nbad++;
    }
  }
  // 표: 위반만 자세히, 나머지는 요약
  const by = {};
  for (const r of rows) { const k = r.vname + " " + r.kind; by[k] = by[k] || { n: 0, bad: 0 }; by[k].n++; if (r.bad.length) by[k].bad++; }
  for (const [k, v] of Object.entries(by)) console.log(`${k.padEnd(18)} 구성 ${v.n} · 위반 ${v.bad}`);
  const shown = rows.filter((r) => r.bad.length);
  for (const r of shown.slice(0, flag("all") ? 9999 : 40)) console.log(`✗ ${r.vname} ${r.kind} ${r.who}: ${[...new Set(r.bad)].join("; ")}`);
  if (shown.length > 40 && !flag("all")) console.log(`… 위반 구성 ${shown.length}개 (--all 로 전부)`);
  // 높이 측정 요약 (홀로 선 인물, 1280x720)
  console.log("\n-- 인물별 (1280x720, 혼자) --");
  for (const r of rows.filter((x) => x.vname === "1280x720" && x.kind === "solo")) console.log(`${r.who.padEnd(6)} ${r.sp}`);
  console.log(`\n구성 ${rows.length}개 · 위반 ${nbad}개`);
  fs.writeFileSync(path.join(OUT, `vn-check-${TAG}.json`), JSON.stringify(rows, null, 1));

  // 사진
  if (flag("sheet") || flag("rep")) {
    await page.setViewportSize({ width: 1280, height: 720 });
    const snap = async (c, name) => {
      await run(c);
      for (let t = 0; t < 3; t++) { try { await page.screenshot({ path: path.join(OUT, name), timeout: 60000 }); return; } catch (e) { console.log("사진 재시도", name); await page.waitForTimeout(1500); } }
    };
    if (flag("sheet")) {
      const dir = path.join(OUT, `_vn-${TAG}`); fs.mkdirSync(dir, { recursive: true });
      for (const c of list.filter((x) => x.kind === "solo")) await snap(c, `_vn-${TAG}/${c.who[0]}.png`);
      require("child_process").execFileSync("python3", ["-c", `
import sys,glob,os
from PIL import Image
d=sys.argv[1]; fs=sorted(glob.glob(d+'/*.png')); cols=6; W,H=427,240
rows=(len(fs)+cols-1)//cols; o=Image.new('RGB',(cols*W,rows*H),(0,0,0))
for i,f in enumerate(fs):
    o.paste(Image.open(f).convert('RGB').resize((W,H),Image.LANCZOS),((i%cols)*W,(i//cols)*H))
o.save(sys.argv[2])`, dir, path.join(OUT, `vn-${TAG}.png`)]);
      console.log("모음 사진:", path.join(OUT, `vn-${TAG}.png`));
    }
    if (flag("rep")) {
      const reps = { "pair-harin-yuri": ["서하린", "유리"], "pair-noeul-eia": ["노을", "에이아"], "pair-moa-doyun": ["모아", "차도윤"], "trio": ["서하린", "바우", "유리"], "trio-enemy": ["노을", "서하린", "바르가"], "radio": ["서하린", "관제"] };
      for (const [n, who] of Object.entries(reps)) await snap({ who, last: who[who.length - 1] }, `vn-${TAG}-${n}.png`);
      for (const [vn, w, h] of [VIEWS[0], VIEWS[2]]) { await page.setViewportSize({ width: w, height: h }); await snap({ who: ["서하린", "유리"], last: "유리" }, `vn-${TAG}-pair-${vn}.png`); }
    }
  }
  if (errs.length) console.log("페이지 오류:", errs.slice(0, 5));
  await b.close(); server.close();
})();
