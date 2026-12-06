// 메뉴 점검: 게임 모드(카드 넉 장 + 서바이벌 미션 종류) · 돌파 작전 · 연습 모드 · 스토리(그림 타일) — 클릭으로 따라가며
//  1) 메인의 세 카드에서 각 메뉴로 들어간다 (타일 수·이름)
//  2) 타일을 누르면 기존 화면(모드 설정·훈련·자유 비행·장 안쪽)으로 이어지고, 뒤로 가기로 타일 화면에 돌아온다
//  3) 잠긴 타일은 disabled 이고 눌러도 화면이 바뀌지 않는다 (처음 시작 기록 기준)
//  4) 돌파 작전: 진영 고르기 · 인원 전환 · 시작(출격 설정 확인, 실제 출격은 막음) · 처음부터/이어하기
//  5) 키보드: 방향키 이동 + Enter 선택, Esc 뒤로
//  6) 844x390 · 1280x720 · 390x844 스크린샷 → tools/dev/shots/menu-d-*.png · menu-game3-*.png(게임 모드 · 서바이벌) (진행 기록을 조금 채운 상태)
//  사용: node tools/dev/menu-d-check.cjs   (PORT 환경 변수, 기본 8766 · sim/ 에서 python3 -m http.server 8766)
const { chromium } = require("playwright");
const path = require("path");
const PORT = process.env.PORT || 8766;
const SHOTS = path.join(__dirname, "shots");
// [이름, 폭, 높이, 터치] — 폰 세로(터치)는 rotate.js 가 화면을 가로로 돌려 그린다. 터치 없는 세로 창은 위아래로 쌓인다
const VPS = [["844x390", 844, 390, true], ["1280x720", 1280, 720, false], ["390x844", 390, 844, true], ["390x844-pc", 390, 844, false]];
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  let fails = 0;
  const chk = (ok, msg) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) fails++; };
  for (const [tag, w, h, touch] of VPS) {
    console.log(`── ${tag}`);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`http://localhost:${PORT}/index.html`);
    await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); window.__cfgs = []; g.startSession = (c) => window.__cfgs.push(c); g.ui.show("main"); });
    const st = () => page.evaluate(() => { const u = window.__game.ui; return { screen: u.screen, dm: (document.querySelector(".dmenu") || { className: "" }).className.replace(/screen|dmenu/g, "").trim(), gm: !!document.querySelector(".screen.hub.group .hcards.wide.n4"), mode: u.sel.mode, sv: u.sel.svType, course: u.sel.course, fs: u.sel.fs, stab: u.sel.stab, det: !!u._stDetail, camp: u.sel.camp, party: u.sel.party }; });
    const tiles = () => page.$$eval(".dtile", (els) => els.map((e) => ({ name: e.querySelector(".dbar b").textContent, sub: (e.querySelector(".dbar small") || {}).textContent || "", dis: e.disabled, cur: e.classList.contains("cur"), lock: !!e.querySelector(".dlock"), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width })));
    const click = async (sel) => { await page.click(sel); await page.waitForTimeout(60); };
    const back = () => click(".dback, .head .back, .hhead .back");
    const small = async () => page.$$eval(".dmenu button", (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).map((e) => e.textContent.trim() || e.getAttribute("aria-label")));
    const hscroll = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll(".dmenu, .dmenu *")].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "hidden" && getComputedStyle(e).overflowX !== "clip" && e.tagName !== "B"));

    // ── 게임 모드: 카드 넉 장 (레이싱 · 서바이벌 · 드론 태그 · 깃발뺏기)
    const cards = () => page.$$eval(".hub.group .hcard", (els) => els.map((e) => ({ v: e.dataset.v, name: e.querySelector(".htx b").textContent, text: e.querySelector(".htx").textContent.trim(), cur: e.classList.contains("cur"), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width,
      pic: getComputedStyle(e.querySelector(".dimg")).backgroundImage.includes("tiles.webp"), fit: e.querySelector(".htx b").scrollWidth <= e.querySelector(".htx b").clientWidth + 1 })));
    await click('.hcard[data-v="game"]');
    let s = await st(), t = await cards();
    chk(s.screen === "group" && s.gm, `게임 모드 진입 (${s.screen})`);
    chk(t.map((x) => x.name).join(",") === "레이싱,서바이벌,드론 태그,깃발뺏기", `게임 모드 카드 4장: ${t.map((x) => x.name).join(",")}`);
    chk(t.every((x) => x.text === x.name), "카드에는 이름만 (설명·영어 라벨 없음)");
    chk(t.every((x) => x.pic && x.fit), "카드마다 아틀라스 그림 · 이름이 잘리지 않음");
    chk(Math.min(...t.map((x) => Math.min(x.w, x.h))) >= 100, `그림이 보이는 카드 크기 (가장 짧은 변 ${Math.round(Math.min(...t.map((x) => Math.min(x.w, x.h))))}px)`);
    chk(t.every((x) => x.h >= 44 && x.w >= 44) && !(await page.$(".dmenu")) && (await page.$eval(".hub.group .back", (e) => e.getBoundingClientRect().height >= 44)), "카드·뒤로 단추 44px 이상 · 그림 타일 화면 아님");
    await click('.hub.group .hcard[data-v="race"]'); s = await st();
    chk(s.screen === "setup" && s.mode === "race" && !s.dm, "레이싱 → 모드 설정");
    await back(); s = await st(); chk(s.screen === "group" && s.gm, "뒤로 → 게임 모드");
    const same = await page.evaluate(() => { const g = window.__game.ui, cs = (el) => { const c = getComputedStyle(el); return [c.borderRadius, c.borderTopWidth, c.boxShadow, c.fontFamily].join("|"); };
      const a = cs(document.querySelector(".hub.group .hcard")), bg = getComputedStyle(document.querySelector(".screen.hub")).backgroundImage, fs = getComputedStyle(document.querySelector(".hub.group .hcard .htx b")).fontSize;
      g.show("main"); const r = [a === cs(document.querySelector(".hcard")), bg === getComputedStyle(document.querySelector(".screen.hub")).backgroundImage, fs === getComputedStyle(document.querySelector(".hcard .htx b")).fontSize]; g._group = "game"; g.show("group"); return r; });
    chk(same.every(Boolean), `메인 메뉴 카드와 같은 모양(테두리·그림자·글꼴) · 같은 배경 · 같은 이름 글자 크기 [${same}]`);
    await click('.hub.group .hcard[data-v="tag"]'); s = await st(); chk(s.screen === "setup" && s.mode === "tag", "드론 태그 → 설정");
    await back();
    await click('.hub.group .hcard[data-v="ctf"]'); s = await st(); chk(s.screen === "setup" && s.mode === "ctf", "깃발뺏기 → 설정");
    await back();

    // ── 서바이벌: ① 미션 종류(팀 파이트 · 돌파 작전) → ② 맵 → ③ 옵션
    const kinds = () => page.$$eval('[data-step="1"] .kindcard', (els) => els.map((e) => ({ v: e.dataset.v, text: e.textContent.trim(), sel: e.classList.contains("sel"), h: e.getBoundingClientRect().height, pic: getComputedStyle(e.querySelector(".dimg")).backgroundImage.includes("tiles.webp") })));
    await click('.hub.group .hcard[data-v="survival"]'); s = await st(); let k = await kinds();
    chk(s.screen === "setup" && s.mode === "survival" && s.sv === "tf" && !s.dm, "서바이벌 → 모드 설정 (팀 파이트가 펼쳐진다)");
    chk(k.map((x) => x.text).join(",") === "팀 파이트,돌파 작전" && k[0].sel && !k[1].sel && k.every((x) => x.pic && x.h >= 44), `1단계 미션 종류: ${k.map((x) => x.text + (x.sel ? "(선택)" : "")).join(" · ")}`);
    chk((await page.textContent('[data-step="1"] h3')) === "미션 종류" && (await page.$('[data-step="2"] .mapcard')) !== null && (await page.$('[data-step="3"] .opt')) !== null, "2단계 맵 · 3단계 옵션");
    chk(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "서바이벌 화면: 가로 넘침 없음");
    await click('.kindcard[data-v="strike"]'); s = await st();
    chk(s.dm.includes("dm-strike") && s.sv === "strike", "돌파 작전 카드 → 돌파 작전 그림 타일");
    await back(); s = await st(); k = await kinds();
    chk(s.screen === "setup" && !s.dm && s.sv === "tf" && k.length === 2, "뒤로 → 서바이벌 미션 종류");
    await back(); s = await st(); chk(s.screen === "group" && s.gm, "뒤로 → 게임 모드");

    // ── 돌파 작전
    await click('.hub.group .hcard[data-v="survival"]'); await click('.kindcard[data-v="strike"]'); s = await st(); t = await tiles();
    chk(s.dm.includes("dm-strike") && s.mode === "survival" && s.sv === "strike", "돌파 작전 진입");
    chk(t.map((x) => x.name).join(",") === "지구,기계제국,에일", `진영 타일: ${t.map((x) => x.name + (x.dis ? "(잠김)" : "") + (x.sub ? " " + x.sub : "")).join(" · ")}`);
    chk(t[1].dis && t[2].dis && t[1].lock && t[2].lock && !t[0].dis, "처음 기록: 기계제국·에일 잠김(자물쇠·disabled)");
    await page.click('.dtile[disabled]', { force: true }).catch(() => {}); await page.waitForTimeout(60);
    s = await st(); chk(s.dm.includes("dm-strike") && s.camp === "earth", "잠긴 타일을 눌러도 그대로");
    chk((await page.$$eval(".dfoot button", (els) => els.map((e) => e.textContent))).join(",") === "시작", "진행 없음: 시작 하나");
    await click('.dtabs [data-v="coop"]'); s = await st(); chk(s.party === "coop", "인원 → 협동");
    await click('.dtabs [data-v="solo"]'); s = await st(); chk(s.party === "solo", "인원 → 혼자");
    await click(".dfoot .go");
    let cfg = await page.evaluate(() => window.__cfgs.pop());
    chk(cfg && cfg.mode === "strike" && cfg.camp === "earth" && cfg.op === 1 && cfg.run, `시작 → 지구 미션 1 출격 설정 (${cfg && cfg.mode} ${cfg && cfg.camp} ${cfg && cfg.op})`);
    await back(); await back(); s = await st(); chk(s.screen === "group" && s.gm, "뒤로 두 번 → 게임 모드");
    await back(); s = await st(); chk(s.screen === "main", "뒤로 → 메인");

    // ── 연습 모드
    await click('.hcard[data-v="practice"]'); s = await st(); t = await tiles();
    chk(s.dm.includes("dm-practice") && t.map((x) => x.name).join(",") === "비행훈련,트릭 연습,자유 비행", `연습 모드 타일: ${t.map((x) => x.name + (x.sub ? " " + x.sub : "")).join(" · ")}`);
    await click('.dtile[data-v="training"]'); s = await st(); chk(s.screen === "setup" && s.mode === "training" && s.course !== "trick", "비행훈련 → 훈련 화면");
    await back();
    await click('.dtile[data-v="trick"]'); s = await st(); chk(s.screen === "setup" && s.mode === "training" && s.course === "trick", "트릭 연습 → 트릭 과정");
    await back(); s = await st(); chk(s.dm.includes("dm-practice") && (await tiles())[1].cur, "뒤로 → 연습 모드 (트릭 강조)");
    await click('.dtile[data-v="free"]'); s = await st(); chk(s.screen === "setup" && s.mode === "freestyle" && s.fs === "free", "자유 비행 → 설정");
    await back(); await back(); s = await st(); chk(s.screen === "main", "뒤로 → 메인");

    // ── 스토리
    await click('.hcard[data-v="story"]'); s = await st(); t = await tiles();
    chk(s.dm.includes("dm-story") && t.length === 8, `스토리 장 타일 ${t.length}개: ${t.map((x) => x.name).join(" · ")}`);
    chk(t.slice(1).every((x) => x.dis && x.lock) && !t[0].dis && t[0].cur, "처음 기록: 1장만 열림·강조, 나머지 잠김");
    await page.click('.dtile[disabled]', { force: true }).catch(() => {}); await page.waitForTimeout(60);
    s = await st(); chk(s.dm.includes("dm-story") && !s.det, "잠긴 장을 눌러도 그대로");
    await click('.dtile[data-v="c1"]'); s = await st();
    chk(s.screen === "setup" && s.det && !s.dm && (await page.$(".screen.story .stages")) !== null, "1장 → 단계·브리핑 화면");
    await back(); s = await st(); chk(s.dm.includes("dm-story") && !s.det, "뒤로 → 장 타일");
    await click('.dtabs [data-v="bond"]'); s = await st(); chk(s.stab === "bond" && !s.dm, "인연 탭 → 인연 화면");
    await back(); s = await st(); chk(s.dm.includes("dm-story") && s.stab === "main", "뒤로 → 장 타일");
    await click('.dtabs [data-v="end"]'); s = await st(); chk(s.stab === "end", "엔딩 탭 → 엔딩 목록");
    await page.click('.stabs [data-v="main"]'); await page.waitForTimeout(60); s = await st(); chk(s.dm.includes("dm-story"), "본편 탭 → 장 타일");
    await back(); s = await st(); chk(s.screen === "main", "뒤로 → 메인");

    // ── 키보드: 게임 모드에서 방향키 + Enter, Esc
    await click('.hcard[data-v="game"]');
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__game.padui._clear(); });
    const foc = () => page.evaluate(() => (document.activeElement || {}).dataset ? document.activeElement.dataset.v : null);
    // 방향키: 메인 메뉴와 같이 카드 차례대로 (오른쪽·아래 = 다음, 왼쪽·위 = 이전, 끝에서 처음으로)
    const press = async (key) => { await page.keyboard.press(key); await page.waitForTimeout(40); return foc(); };
    chk((await press("ArrowRight")) === "race", `첫 방향키 = 첫 카드 (${await foc()})`);
    const walk = [["ArrowRight", "survival"], ["ArrowDown", "tag"], ["ArrowDown", "ctf"], ["ArrowRight", "race"], ["ArrowUp", "ctf"], ["ArrowLeft", "tag"], ["ArrowLeft", "survival"]];
    const got = []; for (const [key] of walk) got.push(await press(key));
    chk(got.join(",") === walk.map((x) => x[1]).join(","), `방향키로 카드 사이 이동: ${got.join(" → ")}`);
    await page.keyboard.press("Enter"); await page.waitForTimeout(80); s = await st();
    chk(s.screen === "setup" && s.mode === "survival" && s.sv === "tf", "Enter → 서바이벌 설정");
    await page.keyboard.press("Escape"); await page.waitForTimeout(80); s = await st(); chk(s.screen === "group", "Esc → 게임 모드");
    // 게임패드: 첫 입력 = 첫 카드(레이싱), 방향으로 다른 카드까지 갔다가 돌아와 확인 단추
    await page.waitForTimeout(900);   // 카드 등장(0.6초)이 끝난 뒤
    const padAt = await page.evaluate(() => { const p = window.__game.padui, at = () => (p.cur && p.cur.isConnected ? p.cur.dataset.v : null); document.activeElement && document.activeElement.blur(); p._clear();
      p._nav("down"); const first = at(), seen = new Set([first]); for (const d of ["down", "down", "down", "up", "up", "up", "right", "down", "left", "up"]) { p._nav(d); seen.add(at()); }
      for (const d of ["left", "up", "right", "down", "left", "up", "right", "down"]) { if (at() === "race") break; p._nav(d); } return [first, ["race", "survival", "tag", "ctf"].filter((v) => seen.has(v)).length, at(), [...seen].join("/")]; });
    chk(padAt[0] === "race" && padAt[1] === 4 && padAt[2] === "race", `게임패드 첫 입력 = 첫 카드, 방향으로 카드 사이 이동 (${padAt.join(" · ")})`);
    await page.evaluate(() => window.__game.padui._nav("ok")); await page.waitForTimeout(80); s = await st();
    chk(s.screen === "setup" && s.mode === "race", `게임패드 확인 → ${s.mode} 설정`);
    await page.evaluate(() => window.__game.padui._nav("back")); await page.waitForTimeout(80); s = await st(); chk(s.screen === "group", "게임패드 뒤로 → 게임 모드");
    await page.keyboard.press("Escape"); await page.waitForTimeout(80);

    // ── 진행 기록을 채운 상태: 스토리 1~3장 완료 · 4장 2단계, 지구 미션 6 목숨 5 → 잠김 표시·진행 숫자·처음부터/이어하기
    await page.evaluate(async () => {
      const C = await import("/js/config.js"), SY = await import("/js/story.js");
      for (const st of SY.story().flat) if (["c1", "c2", "c3"].includes(st.chapter.id) || st.id === "c4a-1") C.records[`hs:${st.id}`] = 3;
      C.records["strikeCamp:earth"] = { v: 1, m: 6, pts: 300, up: {}, lives: 5, cont: 0 }; C.save();
      const u = window.__game.ui; u.sel.chapter = "c4"; u.sel.camp = "earth"; u.sel.mode = "race"; u._persist(); u.show("main");
    });
    await click('.hcard[data-v="game"]'); await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SHOTS, `menu-game3-${tag}.png`) });
    chk(!(await hscroll()), "게임 모드: 가로 넘침 없음");
    await click('.hub.group .hcard[data-v="survival"]'); await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SHOTS, `menu-game3-survival-${tag}.png`) });
    const sm = await page.$$eval(".screen.split .kindcard, .screen.split .back", (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).map((e) => `${e.className} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    chk(!sm.length, `서바이벌: 종류 카드·뒤로 단추 44px 이상 ${sm}`);
    await click('.kindcard[data-v="strike"]'); await page.waitForTimeout(400);
    t = await tiles(); chk(t[0].sub === "5 / 15 · 목숨 5", `지구 진행 표시: ${t[0].sub}`);
    chk((await page.$$eval(".dfoot button", (els) => els.map((e) => e.textContent))).join(",") === "처음부터,이어하기", "진행 있음: 처음부터 · 이어하기");
    await page.screenshot({ path: path.join(SHOTS, `menu-d-strike-${tag}.png`) });
    chk(!(await small()).length, `돌파 작전: 작은 터치 대상 없음 ${await small()}`);
    await click('.dfoot [data-a="strikenew"]');
    chk((await page.textContent('.dfoot [data-a="strikenew"]')) === "지우고 처음부터?", "처음부터 한 번 → 확인 문구");
    await click('.dfoot .go'); cfg = await page.evaluate(() => window.__cfgs.pop());
    chk(cfg && cfg.op === 6, `이어하기 → 미션 ${cfg && cfg.op}`);
    await page.evaluate(() => window.__game.ui.show("group"));
    await back();
    await click('.hcard[data-v="practice"]'); await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, `menu-d-practice-${tag}.png`) });
    await back();
    await click('.hcard[data-v="story"]'); await page.waitForTimeout(400);
    t = await tiles();
    chk(t[3].cur && t[3].sub.includes("/") && t[0].sub === "완료" && t[4].dis, `스토리 진행 표시: ${t.map((x) => x.name + " " + (x.dis ? "잠김" : x.sub)).join(" · ")}`);
    await page.screenshot({ path: path.join(SHOTS, `menu-d-story-${tag}.png`) });
    chk(!(await small()).length, `스토리: 작은 터치 대상 없음 ${await small()}`);
    chk(!(await hscroll()), "스토리: 가로 넘침 없음");
    chk(!errs.length, `페이지 오류 없음 ${errs.slice(0, 3).join(" | ")}`);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `실패 ${fails}건` : "menu-d ok");
  process.exit(fails ? 1 : 0);
})();
