// 메뉴 점검: 첫 페이지(5줄)와 모든 하위 메뉴가 같은 양식인지 — 클릭으로 따라가며
//  1) 첫 페이지 카드 5장 → 레이싱·서바이벌은 설정 화면으로, 연습·미션·스토리는 목록으로
//  2) 하위 메뉴는 모두 같은 틀: .screen.hub.lm + 머리줄(← 뒤로 + 영문 라벨·제목) 같은 자리·크기·글꼴, 목록 칸은 첫 페이지와 같은 .hcard, 아래 단추줄(.startbar)도 같은 자리
//  3) 연습: 비행훈련 · 트릭 연습 · 자유 비행 / 미션: 돌파 작전 · 함대전 · 미로찾기 (드론 태그는 메뉴 어디에도 없다)
//  4) 잠긴 칸(스토리 장 · 돌파 작전 진영)은 disabled 이고 눌러도 화면이 바뀌지 않는다
//  5) 돌파 작전: 인원 전환 · 시작(출격 설정 확인, 실제 출격은 막음) · 처음부터/이어하기
//  6) 키보드(방향키 + Enter, Esc) · 게임패드 이동, 가로 넘침 · 글자 잘림 · 44px 미만 터치 대상 없음
//  7) 스크린샷 → tools/dev/shots/submenu-*.png (진행 기록을 조금 채운 상태)
//  사용: PORT=8775 VP=844x390 node tools/dev/menu-d-check.cjs   (sim/ 에서 python3 -m http.server 8775)
const { chromium } = require("playwright");
const path = require("path");
const PORT = process.env.PORT || 8766;
const SHOTS = path.join(__dirname, "shots");
// [이름, 폭, 높이, 터치] — 폰 세로(터치)는 rotate.js 가 화면을 가로로 돌려 그린다. 터치 없는 세로 창은 위아래로 쌓인다
const VPS = [["844x390", 844, 390, true], ["1280x720", 1280, 720, false], ["390x844", 390, 844, true], ["390x844-pc", 390, 844, false]].filter((v) => !process.env.VP || process.env.VP.split(",").includes(v[0]));
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  let fails = 0;
  const chk = (ok, msg) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) fails++; };
  for (const [tag, w, h, touch] of VPS) {
    console.log(`── ${tag}`);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`http://localhost:${PORT}/index.html`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!window.__game, null, { timeout: 180000 });
    await page.evaluate(() => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); window.__cfgs = []; g.startSession = (c) => window.__cfgs.push(c); g.ui.show("main"); });
    const st = () => page.evaluate(() => { const u = window.__game.ui; return { screen: u.screen, lm: [...(document.querySelector(".screen") || { classList: [] }).classList].filter((c) => c.startsWith("lm-")).join(" "), isLm: !!document.querySelector(".screen.hub.lm"), mode: u.sel.mode, sv: u.sel.svType, course: u.sel.course, fs: u.sel.fs, stab: u.sel.stab, det: !!u._stDetail, camp: u.sel.camp, party: u.sel.party }; });
    const rows = () => page.$$eval(".screen .hcard", (els) => els.map((e) => ({ v: e.dataset.v, name: e.querySelector(".htx b").textContent, sub: (e.querySelector(".hbadge") || {}).textContent || "", dis: e.disabled, cur: e.classList.contains("cur"), lock: !!e.querySelector(".dlock"), h: e.getBoundingClientRect().height })));
    const click = async (sel) => { await page.click(sel); await page.waitForTimeout(70); };
    const back = () => click(".hhead .back");
    const goMain = async () => { await page.evaluate(() => { const u = window.__game.ui; u._group = null; u._stDetail = false; u.sel.stab = "main"; u.show("main"); }); await page.waitForTimeout(150); };
    // 가로 넘침 · 글자 잘림(… 으로 줄어든 이름) · 44px 미만 터치 대상
    // 세로 폰은 rotate.js 가 화면 전체를 90도 돌려 가로로 쓴다 → 돌았으면 위·아래를 가로로 읽는다
    const hscroll = () => page.evaluate(() => { const rot = document.body.classList.contains("rot"); const W = rot ? innerWidth : document.documentElement.clientWidth; const ex = (r) => (rot ? [r.top, r.bottom] : [r.left, r.right]); const sc = document.querySelector(".screen"); return (!rot && document.documentElement.scrollWidth > innerWidth) || (sc && sc.scrollWidth > sc.clientWidth + 1 && !rot) || [...document.querySelectorAll(".screen .hcard, .screen .opt, .screen .startbar, .screen .hhead, .screen .lsh")].some((e) => { const r = e.getBoundingClientRect(); const [a, z] = ex(r); return r.width && (z > W + 1 || a < -1); }); });
    const clipped = () => page.$$eval(".screen .htx b, .screen .htx small, .screen .hbadge, .screen .hhead h2, .screen .hseg button", (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width && e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent.trim().slice(0, 14)));
    const small = () => page.$$eval(".screen button", (els) => els.filter((e) => { const r = e.getBoundingClientRect(); const vis = r.width && r.height && getComputedStyle(e).visibility !== "hidden"; return vis && (r.width < 44 || r.height < 44); }).map((e) => (e.textContent.trim() || e.getAttribute("aria-label") || "").slice(0, 12)));
    // 머리줄 · 단추줄의 자리와 크기 (화면 사이에 같아야 한다)
    const geo = () => page.evaluate(() => {
      const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)].join(","); };
      const bk = document.querySelector(".hhead .back"), h2 = document.querySelector(".hhead h2"), sb = document.querySelector(".startbar .primary");
      return { back: r(bk), h2top: h2 && Math.round(h2.getBoundingClientRect().top), h2fs: h2 && getComputedStyle(h2).fontSize, h2ff: h2 && getComputedStyle(h2).fontFamily, go: sb && Math.round(sb.getBoundingClientRect().bottom) + "," + Math.round(sb.getBoundingClientRect().right), cardFont: (document.querySelector(".hcard .htx b") ? getComputedStyle(document.querySelector(".hcard .htx b")).fontFamily : null) };
    });
    const sameFrame = async (name, ref) => {
      const g = await geo();
      chk(g.back === ref.back && g.h2fs === ref.h2fs && g.h2ff === ref.h2ff && g.h2top === ref.h2top, `${name}: 머리줄 같은 자리·크기·글꼴 (${g.back} · ${g.h2fs})`);
      if (g.go && ref.go) chk(g.go === ref.go, `${name}: 시작 단추 같은 자리 (${g.go})`);
      return g;
    };
    const frameOk = async (name) => {
      const ok = await page.evaluate(() => !!document.querySelector(".screen.hub.lm .hhead .back") && !!document.querySelector(".screen.hub.lm .hhead h2 .en") && !document.querySelector(".screen.split, .dmenu"));
      chk(ok, `${name}: 통일 틀(.hub.lm · 머리줄 · 영문 라벨) 사용, 옛 .split/.dmenu 없음`);
    };
    const common = async (name) => {
      chk(!(await hscroll()), `${name}: 가로 넘침 없음`);
      const c = await clipped(); chk(!c.length, `${name}: 글자 잘림 없음 ${c}`);
      const sm = await small(); chk(!sm.length, `${name}: 작은 터치 대상 없음 ${sm}`);
    };

    // ── 첫 페이지: 연습 · 스토리 · 레이싱 · 미션 · 서바이벌 (한 줄씩)
    let s = await st(), t = await rows();
    chk(s.screen === "main" && t.map((x) => x.name).join(",") === "연습 모드,스토리 모드,레이싱,미션,서바이벌", `첫 페이지 카드 5장: ${t.map((x) => x.name).join(",")}`);
    chk(t.every((x) => x.h >= 44), "첫 페이지 카드 44px 이상");
    chk(!(await page.evaluate(() => document.body.innerText.includes("드론 태그"))), "첫 페이지에 드론 태그 없음");
    await common("첫 페이지");

    // ── 기준 틀: 연습 모드
    await click('.hcard[data-v="practice"]'); s = await st(); t = await rows();
    chk(s.screen === "group" && s.isLm && t.map((x) => x.name).join(",") === "비행훈련,트릭 연습,자유 비행", `연습 모드 목록: ${t.map((x) => x.name + (x.sub ? " " + x.sub : "")).join(" · ")}`);
    await frameOk("연습"); await common("연습");
    const ref = await geo();
    await page.screenshot({ path: path.join(SHOTS, `submenu-practice-${tag}.png`) });
    await click('.hcard[data-v="training"]'); s = await st();
    chk(s.screen === "setup" && s.mode === "training" && s.course !== "trick" && s.isLm, "비행훈련 → 훈련 화면 (통일 틀)");
    await frameOk("훈련"); await sameFrame("훈련", { ...ref, go: null }); await common("훈련");
    await page.screenshot({ path: path.join(SHOTS, `submenu-training-${tag}.png`) });
    await back(); s = await st(); chk(s.screen === "group", "뒤로 → 연습 모드");
    await click('.hcard[data-v="trick"]'); s = await st(); chk(s.screen === "setup" && s.mode === "training" && s.course === "trick", "트릭 연습 → 트릭 과정");
    await back(); s = await st(); t = await rows(); chk(s.screen === "group" && t[1].cur, "뒤로 → 연습 모드 (트릭 강조)");
    await click('.hcard[data-v="free"]'); s = await st(); chk(s.screen === "setup" && s.mode === "freestyle" && s.fs === "free", "자유 비행 → 설정");
    await frameOk("자유 비행"); await sameFrame("자유 비행", { ...ref, go: null }); await common("자유 비행");
    await page.screenshot({ path: path.join(SHOTS, `submenu-free-${tag}.png`) });
    await back(); await back(); s = await st(); chk(s.screen === "main", "뒤로 → 첫 페이지");

    // ── 레이싱 (첫 페이지에서 바로 설정)
    await click('.hcard[data-v="race"]'); s = await st();
    chk(s.screen === "setup" && s.mode === "race" && s.isLm, "레이싱 → 설정 화면 (통일 틀)");
    chk((await page.$$('.screen [data-step="1"] .hcard.cur')).length === 1 && (await page.$('[data-step="2"] .hcard')) !== null && (await page.$('[data-step="3"] .opt')) !== null, "맵 · 코스 고르는 칸(첫 페이지와 같은 .hcard) · 옵션 줄");
    await frameOk("레이싱"); const gr = await sameFrame("레이싱", { ...ref, go: null }); await common("레이싱");
    await page.screenshot({ path: path.join(SHOTS, `submenu-race-${tag}.png`) });
    await click(".startbar .primary");
    if (await page.$("[data-ovl]")) await click('[data-ovl] [data-a="diffpick"][data-v="normal"]');   // AI 라이벌이 있으면 난이도 창이 먼저 뜬다
    const cfgR = await page.evaluate(() => window.__cfgs.pop());
    chk(cfgR && cfgR.mode === "race", `비행 시작 → 레이싱 출격 설정 (${cfgR && cfgR.mode})`);
    const goRef = gr.go || (await geo()).go;
    await back(); s = await st(); chk(s.screen === "main", "뒤로 → 첫 페이지");

    // ── 서바이벌 = 팀 파이트
    await click('.hcard[data-v="survival"]'); s = await st();
    chk(s.screen === "setup" && s.mode === "survival" && s.sv === "tf" && s.isLm, "서바이벌 → 팀 파이트 설정 (통일 틀)");
    chk((await page.$('[data-step="1"] .opt')) !== null && !(await page.$(".kindcard")), "옵션 줄 (미션 종류 칸 없음)");
    await frameOk("서바이벌"); const gs = await sameFrame("서바이벌", { ...ref, go: goRef }); await common("서바이벌");
    chk(gs.go === goRef, "레이싱·서바이벌 시작 단추 같은 자리");
    await page.screenshot({ path: path.join(SHOTS, `submenu-survival-${tag}.png`) });
    await back(); s = await st(); chk(s.screen === "main", "뒤로 → 첫 페이지");

    // ── 미션 목록 → 돌파 작전
    await click('.hcard[data-v="mission"]'); s = await st(); t = await rows();
    chk(s.screen === "group" && s.isLm && t.map((x) => x.name).join(",") === "돌파 작전,함대전,미로찾기", `미션 목록: ${t.map((x) => x.name).join(",")}`);
    chk(!(await page.evaluate(() => document.body.innerText.includes("드론 태그"))), "미션 목록에 드론 태그 없음");
    await frameOk("미션"); await sameFrame("미션", { ...ref, go: null }); await common("미션");
    await page.screenshot({ path: path.join(SHOTS, `submenu-mission-${tag}.png`) });
    await click('.hcard[data-v="strike"]'); s = await st(); t = await rows();
    chk(s.lm.includes("lm-strike") && s.mode === "survival" && s.sv === "strike", "돌파 작전 진입");
    chk(t.map((x) => x.name).join(",") === "지구,기계제국,에일", `진영 목록: ${t.map((x) => x.name + (x.dis ? "(잠김)" : "") + (x.sub ? " " + x.sub : "")).join(" · ")}`);
    chk(t[1].dis && t[2].dis && t[1].lock && t[2].lock && !t[0].dis && t[0].cur, "처음 기록: 기계제국·에일 잠김(자물쇠·disabled), 지구 선택됨(✓)");
    await page.click(".hcard[disabled]", { force: true }).catch(() => {}); await page.waitForTimeout(60);
    s = await st(); chk(s.lm.includes("lm-strike") && s.camp === "earth", "잠긴 칸을 눌러도 그대로");
    chk((await page.$$eval(".startbar button", (els) => els.map((e) => e.textContent.trim()))).length === 1, "진행 없음: 시작 단추 하나");
    await frameOk("돌파 작전"); await sameFrame("돌파 작전", { ...ref, go: goRef }); await common("돌파 작전");
    await click('.hseg [data-k="party"][data-v="coop"]'); s = await st(); chk(s.party === "coop", "인원 → 협동");
    await click('.hseg [data-k="party"][data-v="solo"]'); s = await st(); chk(s.party === "solo", "인원 → 혼자");
    await click(".startbar .primary");
    let cfg = await page.evaluate(() => window.__cfgs.pop());
    chk(cfg && cfg.mode === "strike" && cfg.camp === "earth" && cfg.op === 1 && cfg.run, `시작 → 지구 미션 1 출격 설정 (${cfg && cfg.mode} ${cfg && cfg.camp} ${cfg && cfg.op})`);
    await back(); s = await st(); chk(s.screen === "group", "뒤로 → 미션 목록");
    await back(); s = await st(); chk(s.screen === "main", "뒤로 → 첫 페이지");

    // ── 스토리: 장 목록
    await click('.hcard[data-v="story"]'); s = await st(); t = await rows();
    chk(s.lm.includes("lm-story") && t.length === 8, `스토리 장 ${t.length}줄: ${t.map((x) => x.name).join(" · ")}`);
    chk(t.slice(1).every((x) => x.dis && x.lock) && !t[0].dis && t[0].cur, "처음 기록: 1장만 열림·✓, 나머지 잠김");
    await frameOk("스토리"); await sameFrame("스토리", { ...ref, go: null }); await common("스토리");
    await page.screenshot({ path: path.join(SHOTS, `submenu-story-${tag}.png`) });
    await page.click(".hcard[disabled]", { force: true }).catch(() => {}); await page.waitForTimeout(60);
    s = await st(); chk(s.lm.includes("lm-story") && !s.det, "잠긴 장을 눌러도 그대로");
    await click('.hcard[data-v="c1"]'); s = await st();
    chk(s.screen === "setup" && s.det && s.lm.includes("lm-detail") && (await page.$('.screen [data-step="1"] .hcard')) !== null, "1장 → 단계·브리핑 화면 (통일 틀)");
    await frameOk("스토리 1장"); await sameFrame("스토리 1장", { ...ref, go: goRef }); await common("스토리 1장");
    await page.screenshot({ path: path.join(SHOTS, `submenu-storydetail-${tag}.png`) });
    await back(); s = await st(); chk(s.lm.includes("lm-story") && !s.det && s.stab === "main", "뒤로 → 장 목록");
    await click('.hseg [data-v="bond"]'); s = await st(); chk(s.stab === "bond" && s.isLm, "인연 탭 → 인연 화면");
    await common("인연"); await page.screenshot({ path: path.join(SHOTS, `submenu-bond-${tag}.png`) });
    await back(); s = await st(); chk(s.lm.includes("lm-story") && s.stab === "main", "뒤로 → 장 목록");
    await click('.hseg [data-v="end"]'); s = await st(); chk(s.stab === "end", "엔딩 탭 → 엔딩 목록");
    await common("엔딩");
    await page.click('.hseg [data-v="main"]'); await page.waitForTimeout(70); s = await st(); chk(s.lm.includes("lm-story") && s.stab === "main", "본편 탭 → 장 목록");
    await back(); s = await st(); chk(s.screen === "main", "뒤로 → 첫 페이지");

    // ── 키보드 · 게임패드: 첫 페이지는 카드 차례대로, 하위 메뉴는 방향으로 가까운 칸
    await goMain(); await page.waitForTimeout(800);
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__game.padui._clear(); });
    const foc = () => page.evaluate(() => (document.activeElement || {}).dataset ? document.activeElement.dataset.v : null);
    const press = async (key) => { await page.keyboard.press(key); await page.waitForTimeout(40); return foc(); };
    chk((await press("ArrowRight")) === "practice", `첫 방향키 = 첫 카드 (${await foc()})`);
    const walk = [["ArrowRight", "story"], ["ArrowDown", "race"], ["ArrowDown", "mission"], ["ArrowDown", "survival"], ["ArrowDown", "practice"], ["ArrowUp", "survival"]];
    const got = []; for (const [key] of walk) got.push(await press(key));
    chk(got.join(",") === walk.map((x) => x[1]).join(","), `방향키로 카드 사이 이동: ${got.join(" → ")}`);
    await page.keyboard.press("Enter"); await page.waitForTimeout(80); s = await st();
    chk(s.screen === "setup" && s.mode === "survival" && s.sv === "tf", "Enter → 서바이벌 설정");
    await page.keyboard.press("Escape"); await page.waitForTimeout(80); s = await st(); chk(s.screen === "main", "Esc → 첫 페이지");
    // 하위 메뉴(연습) 키보드: 아래로 이동 + Enter
    await click('.hcard[data-v="practice"]'); await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__game.padui._clear(); });
    await page.keyboard.press("ArrowDown"); await page.waitForTimeout(40);
    const k1 = await foc(); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(40); const k2 = await foc();
    chk(k1 && k2 && k1 !== k2, `연습 목록: 방향키로 칸 사이 이동 (${k1} → ${k2})`);
    await page.keyboard.press("Enter"); await page.waitForTimeout(80); s = await st(); chk(s.screen === "setup", `연습 목록: Enter → 설정 (${s.mode})`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(80); s = await st(); chk(s.screen === "group", "Esc → 연습 목록");
    await page.keyboard.press("Escape"); await page.waitForTimeout(80); s = await st(); chk(s.screen === "main", "Esc → 첫 페이지");
    // 게임패드: 첫 입력 = 첫 카드, 방향으로 다른 카드까지, 확인 · 뒤로
    await page.waitForTimeout(900);
    const padAt = await page.evaluate(() => { const p = window.__game.padui, at = () => (p.cur && p.cur.isConnected ? p.cur.dataset.v : null); document.activeElement && document.activeElement.blur(); p._clear();
      p._nav("down"); const first = at(), seen = new Set([first]); for (const d of ["down", "down", "down", "down", "up", "up", "up", "up"]) { p._nav(d); seen.add(at()); }
      for (const d of ["down", "down", "down", "down", "down", "down"]) { if (at() === "race") break; p._nav(d); } return [first, ["practice", "story", "race", "mission", "survival"].filter((v) => seen.has(v)).length, at(), [...seen].join("/")]; });
    chk(padAt[0] === "practice" && padAt[1] === 5 && padAt[2] === "race", `게임패드 첫 입력 = 첫 카드, 방향으로 카드 사이 이동 (${padAt.join(" · ")})`);
    await page.evaluate(() => window.__game.padui._nav("ok")); await page.waitForTimeout(80); s = await st();
    chk(s.screen === "setup" && s.mode === "race", `게임패드 확인 → ${s.mode} 설정`);
    await page.evaluate(() => window.__game.padui._nav("back")); await page.waitForTimeout(80); s = await st(); chk(s.screen === "main", "게임패드 뒤로 → 첫 페이지");

    // ── 진행 기록을 채운 상태: 스토리 1~3장 완료 · 4장 2단계, 지구 미션 6 목숨 5 → 진행 숫자 · 처음부터/이어하기
    await page.evaluate(async () => {
      const C = await import("/js/config.js"), SY = await import("/js/story.js");
      for (const st of SY.story().flat) if (["c1", "c2", "c3"].includes(st.chapter.id) || st.id === "c4a-1") C.records[`hs:${st.id}`] = 3;
      C.records["strikeCamp:earth"] = { v: 1, m: 6, pts: 300, up: {}, lives: 5, cont: 0 }; C.save();
      const u = window.__game.ui; u.sel.chapter = "c4"; u.sel.camp = "earth"; u.sel.mode = "race"; u._persist(); u.show("main");
    });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SHOTS, `submenu-main-${tag}.png`) });
    await click('.hcard[data-v="mission"]'); await click('.hcard[data-v="strike"]'); await page.waitForTimeout(500);
    t = await rows(); chk(t[0].sub === "5 / 15 · 목숨 5", `지구 진행 표시: ${t[0].sub}`);
    chk((await page.$$eval(".startbar button", (els) => els.map((e) => e.textContent.trim().replace(/\s*→$/, "")))).join(",") === "처음부터,이어하기 (미션 6)", "진행 있음: 처음부터 · 이어하기");
    await page.screenshot({ path: path.join(SHOTS, `submenu-strike-${tag}.png`) });
    await common("돌파 작전(진행)");
    await click('.startbar [data-a="strikenew"]');
    chk((await page.textContent('.startbar [data-a="strikenew"]')) === "지우고 처음부터?", "처음부터 한 번 → 확인 문구");
    await click(".startbar .primary"); cfg = await page.evaluate(() => window.__cfgs.pop());
    chk(cfg && cfg.op === 6, `이어하기 → 미션 ${cfg && cfg.op}`);
    await goMain(); await click('.hcard[data-v="story"]'); await page.waitForTimeout(400);
    t = await rows();
    chk(t[3].cur && t[3].sub.includes("/") && t[0].sub === "완료" && t[4].dis, `스토리 진행 표시: ${t.map((x) => x.name + " " + (x.dis ? "잠김" : x.sub)).join(" · ")}`);
    await page.screenshot({ path: path.join(SHOTS, `submenu-story-progress-${tag}.png`) });
    await common("스토리(진행)");

    const plSmall = () => page.$$eval(".pl-b, .pl-sk button, .pl-rs button, [data-a^='pl']", (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).map((e) => e.textContent.trim()));
    // ── 파일럿: 정비소 화면 · 경험치/레벨/능력치/스킬 해금 · 보상 카드 · 저장·옛 저장 · 이름·코드(가짜 공유 DB)
    await page.evaluate(() => { const g = window.__game; g.ui.show("hangar"); });
    await page.waitForTimeout(500);
    await page.click('.hg-c[data-v="pilot"]'); await page.waitForTimeout(300);
    chk((await page.$$(".pl-st")).length === 5 && (await page.$$(".pl-sk")).length >= 10, "정비소 > 파일럿: 능력치 5줄 · 스킬 목록");
    chk(!(await hscroll()), "파일럿 화면: 가로 넘침 없음"); chk(!(await plSmall()).length, `파일럿 화면: 새 단추 44px 이상 ${await plSmall()}`);
    await page.screenshot({ path: path.join(SHOTS, `pilot-${tag}.png`) });
    const pv = await page.evaluate(async () => {
      const GP = await import("/js/garage.js"), C = await import("/js/config.js"), RW = await import("/js/rewardui.js");
      const o = {};
      o.lv0 = GP.pilotLv(); o.free0 = GP.pilotFree();
      GP.addPoints(2000); o.lv1 = GP.pilotLv(); o.free1 = GP.pilotFree(); o.xpOk = GP.pilotXp().xp > 300;
      o.base = GP.loadout(null, null, { pilot: false }).rate; GP.pilotAlloc("aim", 1); GP.pilotAlloc("aim", 1);
      o.on = GP.loadout().rate; o.off = GP.loadout(null, null, { pilot: false }).rate; o.pvpBase = GP.baseLoadout().rate;
      o.hp0 = GP.loadout(null, null, { pilot: false }).hp; GP.pilotAlloc("tough", 1); o.hp1 = GP.loadout().hp;
      for (let i = 0; i < 12; i++) GP.pilotAlloc("aim", 1); o.aimMax = GP.pilotStat("aim");
      o.free2 = GP.pilotFree(); GP.pilotReset(); o.spent = GP.pilotSpent(); o.free3 = GP.pilotFree();
      o.buyLow = GP.skillBuy("swarm"); C.records.gp.pts = 99999; o.buyLow2 = GP.skillBuy("swarm");
      C.records.gp.pl.xp = 99999; o.lvMax = GP.pilotLv(); o.buyHi = GP.skillBuy("swarm"); o.has = GP.pilotHas("overload");
      C.records.gp.pl.pt = { aim: 10, agi: 10, tough: 10, focus: 10, rec: 10 }; const Lh = GP.loadout(); o.cap = Lh.hp <= 2.5 + 1e-9 && Lh.rate <= 1.2 + 1e-9 && Lh.guard >= -0.6 - 1e-9 && Lh.thrust <= 0.5 + 1e-9;
      GP.pilotBegin({ mode: "race" }); GP.takeGains(); C.records.gp.pl.xp = 0; C.records.gp.pl.pt = {}; const r = GP.onResult({ mode: "race" }, { stars: 2, win: true });
      o.gainXp = r.got.xp; o.card = RW.rewardCards(r, null, true).includes("파일럿");
      GP.pilotBegin({ mode: "training" }); const x0 = GP.pilotXp().xp; GP.addPoints(500); o.practice = GP.pilotXp().xp === x0; GP.pilotBegin({ mode: "race" });
      C.records.gp.pl.xp = 400; C.records.gp.pl.pt = { aim: 3 }; C.save();
      let sv = {}; for (const k of Object.keys(localStorage)) { try { const j = JSON.parse(localStorage.getItem(k)); if (j && j.records && j.records.gp) sv = j; } catch (_) { /* 다른 키 */ } }
      o.saved = !!(sv.records && sv.records.gp && sv.records.gp.pl && sv.records.gp.pl.xp === 400 && sv.records.gp.pl.pt.aim === 3);
      const old = JSON.parse(JSON.stringify(C.records.gp)); delete old.pl; old.pts = 777; C.records.gp = old;
      o.migLv = GP.pilotLv(); o.migPts = GP.points(); o.migStat = GP.pilotSpent();
      C.records.gp = { ...C.records.gp, pl: { xp: "abc", pt: { aim: 99, zzz: 5 }, acct: { name: 1 } } }; o.badLv = GP.pilotLv(); o.badSpent = GP.pilotSpent();
      return o;
    });
    chk(pv.lv0 === 1 && pv.free0 === 0 && pv.lv1 >= 4 && pv.free1 === (pv.lv1 - 1) * 2 && pv.xpOk, `경험치·레벨: 시작 Lv.${pv.lv0} → 포인트 2000 뒤 Lv.${pv.lv1} (능력치 포인트 ${pv.free1})`);
    chk(pv.on > pv.base && pv.off === pv.base && pv.pvpBase <= pv.base + 1e-9 && pv.hp1 > pv.hp0, `능력치 적용: 연사 ${pv.base.toFixed(3)} → ${pv.on.toFixed(3)} · 대전(끔) ${pv.off.toFixed(3)} · PvP 기본 ${pv.pvpBase} · 내구 ${pv.hp0.toFixed(3)} → ${pv.hp1.toFixed(3)}`);
    chk(pv.aimMax <= 10 && pv.free2 >= 0 && pv.spent === 0 && pv.free3 === (pv.lv1 - 1) * 2, `분배 한도(단계 ${pv.aimMax}/10 · 남은 포인트 ${pv.free2}) · 초기화 → 쓴 포인트 ${pv.spent}`);
    chk(!pv.buyLow && !pv.buyLow2 && pv.buyHi && pv.has && pv.lvMax === 20, `스킬 해금: Lv 부족이면 구입 불가(포인트 있어도) · Lv.${pv.lvMax} 에서 구입 · 패시브 적용`);
    chk(pv.cap, "능력치 합계 상한(파츠와 합쳐도) 지켜짐");
    chk(pv.gainXp > 0 && pv.card && pv.practice, `결과: 경험치 +${pv.gainXp} · 보상 카드 표시 · 연습은 경험치 없음`);
    chk(pv.saved && pv.migLv === 1 && pv.migStat === 0 && pv.migPts === 777 && pv.badLv === 1 && pv.badSpent === 0, `저장·옛 저장: 저장됨 ${pv.saved} · 옛 저장 Lv.${pv.migLv} 포인트 유지 ${pv.migPts} · 손상 값 Lv.${pv.badLv}`);
    await page.evaluate(() => { window.__game.ui.tab = "pilot"; window.__game.ui.show("settings"); }); await page.waitForTimeout(1500);
    chk(await page.evaluate(() => { const r = document.querySelector('[data-a="plreg"]'), l = document.querySelector('[data-a="pllogin"]'); return !!r && r.disabled && l.disabled && /이 기기에만/.test(document.body.innerText); }), "DB 없음: 등록·로그인 비활성 + 기기 저장 안내");
    await page.screenshot({ path: path.join(SHOTS, `pilot-settings-${tag}.png`) });
    chk(!(await hscroll()), "설정 > 파일럿: 가로 넘침 없음"); chk(!(await plSmall()).length, `설정 > 파일럿: 새 단추 44px 이상 ${await plSmall()}`);
    const ac = await page.evaluate(async () => {
      const GP = await import("/js/garage.js"), C = await import("/js/config.js"), o = {};
      const store = new Map();
      const mk = (path) => ({ get: async () => ({ exists: store.has(path), data: () => store.get(path) }), set: async (d) => { store.set(path, JSON.parse(JSON.stringify(d))); }, delete: async () => { store.delete(path); },
        acquire: async ({ holder }) => ({ acquired: true, holder }) });
      window.claude = { use: async (n) => (n === "db" ? { doc: mk } : null) };
      GP.pilotDbReset();
      const reset = (xp, pt) => { C.records.gp = { ...C.records.gp, pl: { xp, pt } }; };
      reset(400, { aim: 2 });
      o.badName = (await GP.pilotRegister("a", "abc123")).ok; o.badCode = (await GP.pilotRegister("조종사킴", "12")).ok;
      const r1 = await GP.pilotRegister("조종사 킴", "abc123"); o.reg = r1.ok; o.acct = !!GP.pilotAcct();
      o.plain = !JSON.stringify([...store.values()]).includes("abc123");
      const doc = [...store.values()][0]; o.doc = !!doc && doc.name === "조종사 킴" && /^[0-9a-f]{64}$/.test(doc.h) && doc.p.xp === 400;
      GP.pilotLogout(); const dup = await GP.pilotRegister("조종사킴", "zzzz99"); o.dup = !dup.ok && /사용 중/.test(dup.msg);
      reset(0, {});
      const bad = await GP.pilotLogin("조종사킴", "wrong1"); o.badLogin = !bad.ok && !GP.pilotAcct();
      o.noName = !(await GP.pilotLogin("없는사람", "abc123")).ok;
      const ok = await GP.pilotLogin("조종사킴", "abc123"); o.login = ok.ok && GP.pilotXp().xp === 400 && GP.pilotStat("aim") === 2 && !!GP.pilotAcct();
      GP.addPoints(1000); await GP.acctSync(); o.sync = [...store.values()][0].p.xp > 400 && [...store.values()][0].p.xp === GP.pilotXp().xp;
      const k = [...store.keys()][0], d = store.get(k); d.p.xp = 1500; store.set(k, d); await GP.acctSync(); o.pull = GP.pilotXp().xp === 1500;
      d.p.xp = 1e12; d.p.pt = { aim: 99, rec: -4 }; d.p.own = ["swarm", "zzz"]; store.set(k, d); await GP.acctSync(); o.clamp = GP.pilotLv() === 20 && GP.pilotStat("aim") <= 10 && GP.pilotStat("rec") === 0;
      o.wrongChange = !(await GP.pilotChange("조종사킴", "nope11", "new4567")).ok;
      const cc = await GP.pilotChange("조종사킴", "abc123", "new4567"); o.changeCode = cc.ok && !(await GP.pilotLogin("조종사킴", "abc123")).ok;
      GP.pilotLogout(); o.reLogin = (await GP.pilotLogin("조종사킴", "new4567")).ok;
      const rn = await GP.pilotChange("에이스킴", "new4567", ""); o.rename = rn.ok && store.size === 1 && GP.pilotAcct().name === "에이스킴";
      o.oldGone = !(await GP.pilotLogin("조종사킴", "new4567")).ok;
      GP.pilotLogout(); delete window.claude; GP.pilotDbReset();
      return o;
    });
    chk(!ac.badName && !ac.badCode && ac.reg && ac.acct && ac.plain && ac.doc, "이름·코드: 잘못된 입력 거절 · 등록 · 코드는 해시만 저장(평문 없음) · 문서 모양");
    chk(ac.dup && ac.badLogin && ac.noName && ac.login, "중복 이름 거절(공백·대소문자 무시) · 코드 틀림·없는 이름 거절 · 다른 기기 로그인 시 진행 내려받기");
    chk(ac.sync && ac.pull && ac.clamp, "동기화: 바뀐 진행 올림 · 원격이 앞서면 받음 · 이상한 값은 범위로 깎음");
    chk(ac.wrongChange && ac.changeCode && ac.reLogin && ac.rename && ac.oldGone, "코드 변경(현재 코드 확인) · 이름 변경(옛 문서 삭제)");
    // ── 드론 태그: 저장된 sel.mode 가 tag 여도 메뉴에 나오지 않고 기본 모드로 돌아간다
    chk(await page.evaluate(() => { const u = window.__game.ui; return !Object.values(document.querySelectorAll("*")).some((e) => /드론 태그/.test(e.textContent || "") && e.children.length === 0); }), "화면 어디에도 '드론 태그' 글자 없음");
    chk(!errs.length, `페이지 오류 없음 ${errs.slice(0, 3).join(" | ")}`);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `실패 ${fails}건` : "menu-d ok");
  process.exit(fails ? 1 : 0);
})();
