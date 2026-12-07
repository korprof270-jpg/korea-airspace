// 함대전 메뉴 화면 (ui.js 의 UI 클래스에 덧붙인다 — installFleetWar). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  · 설정 화면(sel.mode === "fleetwar") = 태양계 홀로그램(fleetwarholo.js) + 옆 패널
//  · 저장이 없으면 수도 고르기: 홀로그램에서 행성을 누르면 옆 패널에 크기·생김새·특성·적 수도·출발 난이도 → '시작' 으로 전쟁을 연다
//  · 준비: 상점 카드를 눌러 전대 구입 → 행성을 눌러 전선을 고르고 '기함 이동'으로 기함을 보낸 뒤, 대기 칸의 전대를 누르면 그 편대의 호위가 된다 (끌어다 행성에 놓아도 된다). 전선의 전대를 누르면 대기 칸으로
//  · '전투 시작' → 싸움이 벌어진 전선 목록: 한 곳에 출격(실시간, modes/fleetwar.js · 그 행성의 전투 맵)하거나 모두 자동 → 홀로그램 전투 재생 → 라운드 결과
//  · 진행은 fleetwarcore.js 가 records 에 저장한다 (이어 하기)
import * as FW from "./fleetwarcore.js";
import * as GP from "./garage.js";
import { Holo, HOLO_BLOOM } from "./fleetwarholo.js";
import "./modes/fleetwar.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const SIDE = ["#4fe0ff", "#ff6a4a", "#9aa6ff"], SNAME = ["연합", "기계 함대", "에일 수비대"];
const TIERC = ["", "#9fb0c6", "#5fe08a", "#4fa8ff", "#c58cff", "#ffd24a"];
const pw = (x) => (Math.round(x * 10) / 10).toFixed(1);

const CSS = `
.fwscr{color:#e4f1ff;overflow:hidden!important;--cy:#4fd8ff;--ln:rgba(79,216,255,.28);--pn:rgba(5,12,26,.93)}
.fwscr button{font:inherit;cursor:pointer;color:inherit}
.fwscr .fwh{display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top) + 5px) calc(env(safe-area-inset-right) + 10px) 5px calc(env(safe-area-inset-left) + 10px);flex:none;background:linear-gradient(180deg,rgba(3,8,18,.95),rgba(3,8,18,.6));border-bottom:1px solid var(--ln)}
.fwscr .fwh h2{margin:0 4px 0 0;font-size:17px;font-weight:900;letter-spacing:.02em}
.fwscr .tg{font-size:12.5px;font-weight:800;color:#8fb2d6;padding:4px 9px;border-radius:7px;background:rgba(79,216,255,.08);border:1px solid var(--ln);white-space:nowrap}
.fwscr .tg b{color:#fff}
.fwscr .tg.gold b{color:#ffd24a}.fwscr .tg.gold small{color:#8fb2d6;font-weight:700;margin-left:4px}
.fwscr .sp{flex:1}
.fwscr .hpb{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:900}
.fwscr .hpb i{display:block;width:74px;height:8px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden}
.fwscr .hpb i u{display:block;height:100%;background:var(--c);border-radius:4px}
.fwscr .hpb span{color:var(--c);min-width:20px;text-align:center}
.fwscr .hpb em{font-style:normal;color:#5d7896;font-size:11px}
.fwscr .bk,.fwscr .gh{min-height:40px;min-width:44px;padding:0 12px;border-radius:9px;border:1px solid var(--ln);background:rgba(10,24,48,.9);font-weight:800;font-size:13px}
.fwscr .fwb{flex:1;min-height:0;display:flex}
.fwscr .fwl{flex:1;min-width:0;display:flex;flex-direction:column;position:relative}
.fwscr .fwholo{flex:1;min-height:0;position:relative;touch-action:none;overflow:hidden;background:repeating-linear-gradient(180deg,rgba(120,200,255,.035) 0 1px,transparent 1px 3px)}
.fwscr .fwlab{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:1;pointer-events:none;text-align:center;white-space:nowrap;font-size:12px;font-weight:900;text-shadow:0 0 6px #020611,0 1px 2px #020611;line-height:1.15}
.fwscr .fwlab b{display:block;color:var(--c)}
.fwscr .fwlab b small{font-size:10px;color:#9fc0e0;font-weight:700;margin-left:3px}
.fwscr .fwlab span{display:inline-block;font-size:11px;padding:0 5px;border-radius:5px;background:rgba(3,8,18,.7);margin-top:1px}
.fwscr .fwlab span i{font-style:normal}
.fwscr .fwtr{position:absolute;left:8px;top:6px;display:flex;gap:4px;flex-wrap:wrap;pointer-events:none;max-width:calc(100% - 16px)}
.fwscr .fwtr span{font-size:11px;font-weight:800;padding:3px 7px;border-radius:6px;background:rgba(3,8,18,.72);border:1px solid rgba(255,255,255,.1);color:#6d86a3}
.fwscr .fwtr span.on{color:var(--c);border-color:var(--c)}
.fwscr .fwtr span b{margin-left:3px}
.fwscr .fwmsg{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);padding:6px 12px;border-radius:8px;background:rgba(3,8,18,.9);border:1px solid var(--ln);font-size:12.5px;font-weight:800;color:#ffd9a0;pointer-events:none;white-space:nowrap}
.fwscr .fwskip{position:absolute;right:8px;bottom:8px;min-height:44px;padding:0 14px;border-radius:9px;border:1px solid var(--ln);background:rgba(10,24,48,.9);font-weight:800;font-size:13px}
.fwscr .fwdock{flex:none;display:flex;flex-direction:column;gap:5px;padding:6px calc(8px) calc(env(safe-area-inset-bottom) + 6px) calc(env(safe-area-inset-left) + 8px);background:var(--pn);border-top:1px solid var(--ln)}
.fwscr .fwdock.off{pointer-events:none;opacity:.45}
.fwscr .fwrow{display:flex;gap:5px;align-items:stretch}
.fwscr .fwrow>label{flex:none;width:30px;display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:800;color:#6d8fb5;writing-mode:vertical-rl;letter-spacing:.1em}
.fwscr .card{flex:1 1 0;min-width:0;height:48px;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:0 6px;border-radius:8px;border:1px solid var(--tc);background:linear-gradient(180deg,rgba(18,34,62,.95),rgba(8,16,32,.95));text-align:left;overflow:hidden}
.fwscr .card>span{display:flex;align-items:center;gap:5px;justify-content:space-between;width:100%}
.fwscr .card .sh{transform:scale(.8);transform-origin:left center;margin-right:-4px}
.fwscr .card:disabled{opacity:.4}
.fwscr .card.sold{border-style:dashed;border-color:rgba(255,255,255,.1);background:none}
.fwscr .card .nm{flex:1;font-size:12.5px;font-weight:900;white-space:nowrap}
.fwscr .card .tt{overflow:hidden;min-width:0;font-size:10px;font-weight:800;white-space:nowrap;letter-spacing:-.03em}
.fwscr .card .co{font-size:11.5px;font-weight:900;color:#ffd24a;flex:none}
.fwscr .act{flex:none;width:66px;height:48px;border-radius:8px;border:1px solid var(--ln);background:rgba(10,24,48,.95);font-size:11.5px;font-weight:800;line-height:1.25}
.fwscr .act b{display:block;color:#ffd24a;font-size:12px}
.fwscr .act:disabled{opacity:.4}
.fwscr .act.on{background:#7a2a20;border-color:#ff8a70}
.fwscr .slot{flex:none;width:50px;height:46px;border-radius:8px;border:1px dashed rgba(120,170,220,.22)}
.fwscr .fwu{flex:none;width:50px;height:46px;border-radius:8px;border:1px solid var(--tc);background:linear-gradient(180deg,rgba(18,34,62,.95),rgba(8,16,32,.95));display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:0;position:relative;touch-action:none}
.fwscr .fwu.foe{border-color:rgba(255,106,74,.5);background:rgba(50,14,10,.7)}
.fwscr .fwu.neu{border-color:rgba(181,140,255,.5);background:rgba(30,16,50,.7)}
.fwscr .fwu small{font-size:10px;font-weight:800;line-height:1;white-space:nowrap}
.fwscr .fwu .st{position:absolute;left:0;right:0;top:1px;font-size:8.5px;line-height:1;color:#ffd24a;text-align:center;letter-spacing:-1px}
.fwscr .fwu.drag{opacity:.35}
.fwscr .sh{display:block;flex:none;background:var(--tc);clip-path:polygon(0 50%,22% 8%,100% 26%,100% 74%,22% 92%)}
.fwscr .sh.k-cv{width:20px;height:9px}.fwscr .sh.k-dd{width:24px;height:6px;clip-path:polygon(0 50%,100% 0,100% 100%)}
.fwscr .sh.k-sp{width:14px;height:14px;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.fwscr .sh.k-cr{width:26px;height:11px}.fwscr .sh.k-ca{width:30px;height:9px;clip-path:polygon(0 20%,100% 0,100% 100%,0 80%)}
.fwscr .sh.k-bb{width:32px;height:14px}.fwscr .sh.k-fl{width:42px;height:18px;clip-path:polygon(0 50%,30% 6%,100% 0,90% 50%,100% 100%,30% 94%)}
.fwscr .sh.k-pl{width:14px;height:14px;clip-path:polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%)}
.fwscr .fwside{flex:none;width:226px;display:flex;flex-direction:column;gap:6px;min-height:0;padding:6px calc(env(safe-area-inset-right) + 8px) calc(env(safe-area-inset-bottom) + 6px) 8px;background:var(--pn);border-left:1px solid var(--ln)}
.fwscr .fwcard{flex:1;min-height:0;overflow-y:auto}
.fwscr .fwcard h3{margin:0;font-size:17px;text-transform:none;letter-spacing:0;display:flex;align-items:center;gap:6px;color:var(--c)}
.fwscr .fwcard h3 small{font-size:11px;font-weight:800;padding:2px 6px;border-radius:5px;background:rgba(255,255,255,.08);color:#cfe0f5}
.fwscr .fwcard .bn{font-size:11.5px;color:#8fb2d6;font-weight:700;margin:1px 0 5px}
.fwscr .fwcard .hd{display:flex;justify-content:space-between;align-items:baseline;font-size:11.5px;font-weight:800;color:#8fb2d6;margin:5px 0 3px;padding-top:4px;border-top:1px solid rgba(255,255,255,.07)}
.fwscr .fwcard .hd b{color:var(--c);font-size:13px}
.fwscr .fwcard .us{display:flex;gap:3px;flex-wrap:wrap;min-height:46px}
.fwscr .fwcard .us .none{font-size:11.5px;color:#5d7896;align-self:center}
.fwscr .fwcard .nt{font-size:11.5px;color:#ffb48a;font-weight:700;margin-top:5px}
.fwscr .go{flex:none;min-height:48px;border-radius:10px;border:1px solid #9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c;font-weight:900;font-size:16px}
.fwscr .go:disabled{opacity:.4}
.fwscr .go small{display:block;font-size:10.5px;font-weight:800;opacity:.8}
.fwscr .fwov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(2,6,14,.55);z-index:5;padding:8px}
.fwscr .fwbox{width:min(500px,100%);max-height:100%;overflow-y:auto;border:1px solid var(--cy);border-radius:12px;background:rgba(6,14,30,.96);padding:12px 14px}
.fwscr .fwbox h3{margin:0 0 8px;font-size:18px;text-align:center}
.fwscr .fwbox p{margin:0 0 10px;font-size:12.5px;color:#b9d2ec;text-align:center;line-height:1.45}
.fwscr .btns{display:flex;gap:8px;margin-top:8px}
.fwscr .btns button{flex:1;min-height:46px;border-radius:10px;border:1px solid var(--ln);font-weight:900;font-size:15px;background:rgba(18,36,66,.95)}
.fwscr .btns button.pri{border-color:#9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c}
.fwscr .seg2{display:flex;gap:6px;margin:4px 0 8px}
.fwscr .seg2 button{flex:1;min-height:44px;border-radius:9px;border:1px solid var(--ln);background:rgba(18,36,66,.95);color:#b9d2ec;font-weight:800}
.fwscr .seg2 button.on{background:#14507a;color:#fff;border-color:#9ff0ff}
.fwscr .fr{display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid rgba(255,255,255,.07);font-size:13px;font-weight:800}
.fwscr .fr .n{flex:none;width:92px;color:var(--c)}.fwscr .fr .n small{display:block;font-size:10.5px;color:#8fb2d6}
.fwscr .fr .vs{flex:1;display:flex;align-items:center;gap:5px;min-width:0}
.fwscr .fr .vs i{flex:1;height:8px;border-radius:4px;background:#ff6a4a;overflow:hidden;display:block}
.fwscr .fr .vs i u{display:block;height:100%;background:#4fd8ff}
.fwscr .fr .vs b{flex:none;min-width:26px;text-align:center}
.fwscr .fr button{flex:none;min-width:64px;min-height:44px;border-radius:9px;border:1px solid #9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c;font-weight:900;font-size:14px}
.fwscr .fr .rs{flex:1;text-align:right}.fwscr .fr .dm{flex:none;min-width:44px;text-align:right;font-size:12px;color:#8fb2d6}
.fwscr .sum{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;color:#b9d2ec;padding-top:6px;border-top:1px solid rgba(255,255,255,.07)}
.fwscr .sum b{color:#ffd24a}
.fwghost{position:fixed;z-index:99;pointer-events:none;width:50px;height:46px;border-radius:8px;border:1px solid #9ff0ff;background:rgba(18,50,84,.9);display:flex;align-items:center;justify-content:center;transform:translate(-50%,-70%)}
.fwghost .sh{display:block;background:#9ff0ff;width:26px;height:11px;clip-path:polygon(0 50%,22% 8%,100% 26%,100% 74%,22% 92%)}
.fwscr .fwu small em,.fwscr .card .nm em{font-style:normal;font-size:9.5px;color:#9fc0e0;margin-left:2px}
.fwscr .fwu.flg{background:linear-gradient(180deg,rgba(60,46,10,.95),rgba(24,18,6,.95))}
.fwscr .fwbench{flex:1;min-width:0;display:flex;gap:5px;overflow-x:auto;scrollbar-width:none}
.fwscr .fwcard .kv{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;color:#8fb2d6;padding:5px 0;border-top:1px solid rgba(255,255,255,.07)}
.fwscr .fwcard .kv b{color:#e4f1ff;text-align:right}.fwscr .fwcard .kv i{font-style:normal}
.fwscr .fbs{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}
.fwscr .fbtn{flex:1 1 96px;min-height:42px;border-radius:8px;border:1px solid #ffd24a;background:rgba(60,46,10,.9);font-size:12px;font-weight:900;line-height:1.2}
.fwscr .fbtn small{display:block;font-size:10.5px;color:#d9c48a;font-weight:700}
@media (max-width:620px){.fwscr .fwb{flex-direction:column}.fwscr .fwside{width:auto;max-height:36%;border-left:0;border-top:1px solid var(--ln)}.fwscr .tg.opt{display:none}}
`;

// 함선 칩 (대기 칸 · 전선). cls: "" 내 것 · "foe" · "neu"
const chip = (u, attr = "", cls = "") => { const S = u.k === "pl" ? FW.PLAT : FW.SHIPS[u.k], fl = u.k === "fl", nm = fl ? "기함" : S.name; return `<${attr ? "button" : "span"} class="fwu ${cls}${fl ? " flg" : ""}" style="--tc:${cls === "foe" ? SIDE[1] : cls === "neu" ? SIDE[2] : fl ? "#ffd24a" : TIERC[S.cost || 1]}" ${attr} aria-label="${nm}${u.s > 1 ? ` ★${u.s}` : ""}">${u.s > 1 ? `<span class="st">${"★".repeat(u.s)}</span>` : ""}<i class="sh k-${u.k}"></i><small>${u.n ? `포대 ${u.n}` : nm}${!fl && S.q > 1 ? `<em>×${S.q}</em>` : ""}</small></${attr ? "button" : "span"}>`; };
const traitTxt = (k) => FW.SHIPS[k].tr.map((t) => `<span style="color:${FW.TRAITS[t].c}">${FW.TRAITS[t].name}</span>`).join(" ");
const ROMAN = ["I", "II", "III", "IV"];
const km = (n) => n.toLocaleString("en-US");
// 행성 종류 이름·설명 (수도면 수도 것을 앞에)
const kind = (st, i) => { const h = st ? FW.isHome(st, i) : -1, T = FW.TRAIT[FW.PLANETS[i].trait]; return h >= 0 ? { name: FW.CAPITAL.name, txt: `${FW.CAPITAL.txt} · ${T.txt}` } : T; };

const T = {
  // 성계 통일 보상은 한 전쟁에 한 번 (어느 길로 끝나든 성계도를 열 때 지급)
  _fwState() { const st = FW.load(); if (st && st.over === "win" && !st.paid) { st.paid = 1; FW.store(st); GP.addPoints(Math.round(GP.FW_WIN_PTS * (GP.FW_PTS_K[st.diff] || 1)), "성계 통일"); } return st; },

  // 홀로그램에 넘길 상태: 준비 단계의 지금 배치
  _fwView(st, u) {
    const prep = st.phase === "prep" && !st.over && !u.play && !u.report;
    return { home: st.home, planets: st.planets.map((P, i) => {
      const pl = FW.platforms(st, i), a = FW.at(st, 0, i), e = FW.at(st, 1, i), g = !e.length && P.owner === 2 ? P.g : [];
      return { owner: P.owner, sel: u.sel === i, can: prep && FW.canPlace(st, 0, i),
        a: { side: 0, list: a, plat: P.owner === 0 ? pl : 0 },
        b: { side: e.length ? 1 : P.owner === 2 ? 2 : 1, list: e.length ? e : g, plat: P.owner === 1 || (P.owner === 2 && g.length) ? pl : 0 } };
    }) };
  },
  // 수도 고르기 화면: 고른 행성 = 내 색, 맞은편 = 적 색
  _fwPickView(sel) {
    const I = FW.startInfo(sel), no = { side: 0, list: [], plat: 0 };
    return { home: I.ok ? [sel, I.enemy] : null, planets: FW.PLANETS.map((_, i) => ({ owner: I.ok && i === sel ? 0 : I.ok && i === I.enemy ? 1 : 2, sel: i === sel, can: false, a: no, b: no })) };
  },
  // 전투 재생용: 라운드가 시작될 때의 모습
  _fwPre(st, u, rep) {
    const v = this._fwView(st, u);
    for (const p of v.planets) { p.b = { side: 1, list: [], plat: 0 }; p.sel = false; p.can = false; }
    for (const f of rep.fronts) { const p = v.planets[f.p]; p.owner = f.own0; p.a = { side: f.as || 0, list: f.a, plat: f.plat[0] }; p.b = { side: f.bs, list: f.b, plat: f.plat[1] }; }
    for (let i = 0; i < 7; i++) if (!rep.fronts.some((f) => f.p === i) && st.planets[i].owner !== 0) { const P = st.planets[i]; v.planets[i].a = { side: 0, list: [], plat: 0 }; v.planets[i].b = { side: P.owner, list: P.owner === 2 ? P.g : [], plat: P.owner === 2 && !P.g.length ? 0 : FW.platforms(st, i) }; }
    return v;
  },
  _fwPlay(rep) {
    const u = this._fw, st = FW.load();
    if (!rep || !st) return this.redraw();
    u.play = rep; u.report = null;
    this.redraw();
    this._holo.sync(this._fwPre(st, u, rep));
    this._holo.play(rep, () => { u.play = null; u.report = rep; if (this.screen === "setup" && this.sel.mode === "fleetwar") this.redraw(); });
  },

  s_fleetwar() {
    const u = (this._fw = this._fw || { sel: -1, pick: 2, diff: "normal" });
    if (!this._holo) { this._holo = new Holo(); this._fwInput(); }
    const st = this._fwState(), head = (extra = "") => `<div class="fwh"><button class="bk" data-a="back" aria-label="뒤로">←</button><h2>함대전</h2>${extra}</div>`;
    this._fwLab = null;
    if (!st) {
      // ── 수도 행성 고르기: 행성을 누르고 '시작' ──
      const i = u.pick >= 0 && u.pick < 7 ? u.pick : (u.pick = 2), D = FW.PLANETS[i], I = FW.startInfo(i), TR = FW.TRAIT[D.trait];
      this._holo.sync(this._fwPickView(i));
      const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
      const card = `<h3 style="--c:#fff">${esc(D.name)}<small>${TR.name}</small></h3><div class="bn">지름 ${km(D.km)} km<br>${D.feat}</div>
        ${kv("행성", TR.txt)}${I.ok ? kv("수도", FW.CAPITAL.txt) + kv("적 수도", `<i style="color:${SIDE[1]}">${esc(FW.PLANETS[I.enemy].name)}</i> · ${I.hops}항로`) + kv("출발 난이도", "★".repeat(I.rate) + "☆".repeat(3 - I.rate)) : `<div class="nt">한가운데 요새 — 수도로 삼을 수 없습니다</div>`}`;
      return `<div class="screen fwscr"><style>${CSS}</style>${head(`<span class="tg">수도 행성 선택</span>`)}<div class="fwb"><div class="fwl"><div class="fwholo">${this._fwLabels(null)}</div></div>
        <div class="fwside"><div class="fwcard">${card}</div><div class="seg2">${FW.DIFFS.map(([k, n]) => `<button data-a="fwdiff" data-v="${k}" class="${u.diff === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <button class="go" data-a="fwstart" ${I.ok ? "" : "disabled"}>시작<small>${I.ok ? `수도 ${esc(D.name)}` : "다른 행성 선택"}</small></button></div></div></div>`;
    }
    if (!(u.sel >= 0 && u.sel < 7)) u.sel = st.home[0];
    if (u.play && u.play !== st.last) u.play = null;
    if (u.report && u.report !== st.last) u.report = null;
    const S = st.sides[0], sel = u.sel, P = st.planets[sel], D = FW.PLANETS[sel], prep = st.phase === "prep" && !st.over && !u.play && !u.report;
    if (!u.play) this._holo.sync(this._fwView(st, u));
    // ── 겹쳐 뜨는 창 ──
    let ov = "";
    if (u.confirmNew) ov = `<div class="fwov"><div class="fwbox"><h3>새 전쟁</h3><p>지금 진행을 지우고 수도 행성부터 다시 고릅니다.</p><div class="btns"><button data-a="fwnewno">취소</button><button class="pri" data-a="fwnewyes">새로 시작</button></div></div></div>`;
    else if (u.play) ov = "";
    else if (u.report) {
      const r = u.report, rows = r.fronts.map((f) => {
        const mine = f.a.length && !f.as, lostMine = f.own0 === 0 && f.own1 !== 0, took = f.own0 !== 0 && f.own1 === 0;
        const txt = took ? "점령" : lostMine ? "함락" : mine ? (f.win ? "방어 성공" : f.own0 === 0 ? "함락" : "공격 실패") : f.own0 === 0 ? "방어 성공" : f.own1 === 1 && f.own0 !== 1 ? "적이 점령" : "적 공격 실패";
        const good = took || (f.own0 === 0 && f.own1 === 0), bad = lostMine || (mine && !f.win);
        return `<div class="fr" style="--c:${SIDE[f.own1]}"><span class="n">${esc(FW.PLANETS[f.p].name)}${f.flown ? "<small>출격</small>" : ""}</span><span class="rs" style="color:${good ? "#7fe0a0" : bad ? "#ff9a8a" : "#b9d2ec"}">${txt}</span><span class="dm">${f.dmg[0] ? `나 −${f.dmg[0]}` : f.dmg[1] ? `적 −${f.dmg[1]}` : ""}</span></div>`;
      }).join("");
      const inc = r.inc;
      ov = `<div class="fwov"><div class="fwbox"><h3>${r.over ? (r.over === "win" ? "승리" : "패배") : `${r.round}라운드 결과`}</h3>${rows || `<p>전투 없음</p>`}
        <div class="sum"><span>지휘력 ${r.hp0[0]} → <b style="color:${SIDE[0]}">${st.hp[0]}</b> · 적 ${r.hp0[1]} → <b style="color:${SIDE[1]}">${st.hp[1]}</b></span>${inc ? `<span>수입 <b>+${inc.total}</b> (기본 ${inc.base}${inc.interest ? ` · 이자 ${inc.interest}` : ""}${inc.planet ? ` · 행성 ${inc.planet}` : ""}${inc.win ? ` · 승리 ${inc.win}` : ""})</span>` : ""}</div>
        <div class="btns"><button class="pri" data-a="fwok">확인</button></div></div></div>`;
    } else if (st.over) {
      ov = `<div class="fwov"><div class="fwbox"><h3>${st.over === "win" ? "태양계 통일 — 승리" : st.planets[st.home[0]].owner !== 0 ? `수도 ${esc(FW.PLANETS[st.home[0]].name)} 함락 — 패배` : "지휘력 소진 — 패배"}</h3>
        <p>${st.round}라운드 · 전선 승리 ${st.stats.won} · 패배 ${st.stats.lost} · 출격 ${st.stats.flown}회</p>
        <div class="btns"><button class="pri" data-a="fwnewyes">새 전쟁</button></div></div></div>`;
    } else if (st.phase === "pick" && st.pend) {
      const rows = st.pend.fronts.filter(FW.joinable).map((f) => { const [a, b] = FW.frontPower(f);
        return `<div class="fr" style="--c:${SIDE[f.own]}"><span class="n">${esc(FW.PLANETS[f.p].name)}<small>${f.own === 0 ? "방어" : "공격"} · ${SNAME[f.bs]}</small></span><span class="vs"><b style="color:${SIDE[0]}">${pw(a)}</b><i><u style="width:${Math.round((a / (a + b)) * 100)}%"></u></i><b style="color:${SIDE[f.bs]}">${pw(b)}</b></span><button data-a="fwfly" data-v="${f.p}">출격</button></div>`; }).join("");
      ov = `<div class="fwov"><div class="fwbox"><h3>전투 ${st.round}라운드</h3>${rows}<div class="btns"><button data-a="fwauto">모두 자동</button></div></div></div>`;
    }
    // ── 특성 ──
    const tc = FW.traitCounts(st, 0);
    const traits = FW.TRAIT_KEYS.map((k) => { const TR = FW.TRAITS[k], n = tc[k], l = FW.traitLevel(k, n), next = TR.at[Math.min(l, TR.at.length - 1)];
      return `<span class="${l ? "on" : ""}" style="--c:${TR.c}">${TR.name}<b>${n}/${next}</b>${l ? ` +${Math.round(TR.v[l - 1] * 100)}%` : ""}</span>`; }).join("");
    // ── 상점 · 대기 칸 ──
    const lc = FW.lvlCost(st, 0), cap = FW.escortCap(st, 0), bn = FW.bench(st), FL = FW.flags(st, 0), fc = FW.flagCost(st, 0);
    const shop = S.shop.map((k, i) => { if (!k) return `<span class="card sold"></span>`; const Sh = FW.SHIPS[k];
      return `<button class="card" style="--tc:${TIERC[Sh.cost]}" data-a="fwbuy" data-v="${i}" ${S.gold < Sh.cost ? "disabled" : ""}><span><i class="sh k-${k}"></i><span class="nm">${Sh.name}${Sh.q > 1 ? `<em>×${Sh.q}</em>` : ""}</span></span><span><span class="tt">${traitTxt(k)}</span><span class="co">◆${Sh.cost}</span></span></button>`; }).join("");
    const bench = bn.map((x) => chip(x, `data-a="fwu" data-v="${x.id}" data-b="1"`)).join("") + Array.from({ length: Math.max(0, FW.BENCH_CAP - bn.length) }, () => `<span class="slot"></span>`).join("");
    const dock = `<div class="fwdock${prep ? "" : " off"}">
      <div class="fwrow">${shop}<button class="act" data-a="fwroll" ${S.gold < FW.REROLL ? "disabled" : ""}>새로 고침<b>◆${FW.REROLL}</b></button><button class="act" data-a="fwlvl" ${!lc || S.gold < lc ? "disabled" : ""}>지휘 ${S.lvl}단계<b>${lc ? `◆${lc}` : "최대"}</b></button></div>
      <div class="fwrow"><div class="fwbench">${bench}</div><button class="act" data-a="fwbuild" ${!fc || S.gold < fc ? "disabled" : ""}>기함 건조<b>${fc ? `◆${fc}` : "최대"}</b></button><button class="act${u.sell ? " on" : ""}" data-a="fwsell">판매<b>${u.sell ? "함선 선택" : "끔"}</b></button></div></div>`;
    // ── 전선 패널 ──
    const mine = FW.at(st, 0, sel), foe = FW.at(st, 1, sel), gar = !foe.length && P.owner === 2 ? P.g : [], pl = FW.platforms(st, sel), can = FW.canPlace(st, 0, sel), K = kind(st, sel), myFlag = FW.flagAt(st, 0, sel);
    const m0 = FW.listPower(FW.fitted(st, 0, mine), P.owner === 0 ? pl : 0), opp = foe.length ? foe : gar, oPl = P.owner === 1 || (P.owner === 2 && gar.length) ? pl : 0, m1 = FW.listPower(FW.fitted(st, foe.length ? 1 : 2, opp), oPl);
    const plat = (n, cls) => (n ? chip({ k: "pl", s: 1, n }, "", cls) : "");
    // 기함이 없는 곳: 옮겨 올 기함을 고른다
    const mv = !myFlag && can && prep ? `<div class="fbs">${FL.map((f, i) => `<button class="fbtn" data-a="fwflag" data-v="${f.id}">기함 ${ROMAN[i]} 이동<small>${f.at >= 0 ? esc(FW.PLANETS[f.at].name) : "대기"}</small></button>`).join("")}</div>` : "";
    const card = `<h3 style="--c:${SIDE[P.owner]}">${esc(D.name)}<small>${K.name}</small></h3><div class="bn">${SNAME[P.owner]} · ${K.txt}<br>${D.feat}</div>
      <div class="hd" style="--c:${SIDE[0]}"><span>내 편대 · 호위 ${FW.shipsOf(mine)}/${cap}</span><b>${pw(m0)}</b></div>
      <div class="us">${mine.map((x) => chip(x, `data-a="fwu" data-v="${x.id}"`)).join("") + plat(P.owner === 0 ? pl : 0, "")}${!mine.length && !(P.owner === 0 && pl) && !mv ? `<span class="none">배치 불가</span>` : ""}</div>${mv}
      <div class="hd" style="--c:${SIDE[foe.length ? 1 : P.owner === 2 ? 2 : 1]}"><span>${foe.length ? SNAME[1] : gar.length ? SNAME[2] : "상대"}${opp.length ? ` · ${FW.shipsOf(opp) + (opp.some((x) => x.k === "fl") ? 1 : 0)}척` : ""}</span><b>${pw(m1)}</b></div>
      <div class="us">${opp.map((x) => chip(x, "", foe.length ? "foe" : "neu")).join("") + plat(oPl, foe.length || P.owner === 1 ? "foe" : "neu")}${!opp.length && !oPl ? `<span class="none">없음</span>` : ""}</div>
      ${!can ? `<div class="nt">${sel === st.home[1] && P.owner === 1 ? "이웃 행성 둘을 차지해야 공격할 수 있습니다" : "내 행성과 이어진 곳이 아닙니다"}</div>` : ""}`;
    const io = FW.income(st, 0);
    const hpv = u.play ? u.play.hp0 : st.hp, hp = (i, n) => `<span class="hpb" style="--c:${SIDE[i]}"><em>${n}</em><i><u style="width:${Math.round((hpv[i] / FW.START_HP) * 100)}%"></u></i><span>${hpv[i]}</span></span>`;
    const tags = `<span class="tg"><b>${u.play ? u.play.round : st.round}</b> 라운드</span>${hp(0, "나")}${hp(1, "적")}<span class="tg opt">행성 <b>${FW.owned(st, 0)}</b>/7</span><span class="sp"></span><span class="tg gold"><b>◆ ${u.play ? u.play.gold0 : S.gold}</b>${u.play ? "" : `<small>+${io.total}</small>`}</span><button class="gh" data-a="fwnew">새 전쟁</button>`;
    const msg = u.msg && performance.now() - u.msgT < 1800 ? `<div class="fwmsg">${esc(u.msg)}</div>` : "";
    return `<div class="screen fwscr"><style>${CSS}</style>${head(tags)}
      <div class="fwb"><div class="fwl"><div class="fwholo">${this._fwLabels(st)}<div class="fwtr">${traits}</div>${msg}${u.play ? `<button class="fwskip" data-a="fwskip">건너뛰기</button>` : ""}</div>${dock}${ov}</div>
      <div class="fwside"><div class="fwcard">${card}</div><button class="go" data-a="fwgo" ${prep ? "" : "disabled"}>전투 시작<small>편대 ${FL.filter((f) => f.at >= 0).length}/${FL.length}</small></button></div></div></div>`;
  },
  // 행성 이름표 (자리는 fwFrame 이 매 프레임 맞춘다). 이름은 행성 이름 그대로
  _fwLabels(st) {
    const I = st ? null : FW.startInfo(this._fw.pick);
    return FW.PLANETS.map((D, i) => {
      const owner = st ? st.planets[i].owner : I.ok && i === this._fw.pick ? 0 : I.ok && i === I.enemy ? 1 : 2;
      let pwr = "";
      if (st && !(this._fw.play)) {
        const P = st.planets[i], pl = FW.platforms(st, i), a = FW.at(st, 0, i), e = FW.at(st, 1, i), g = !e.length && P.owner === 2 ? P.g : [];
        const pa = FW.listPower(FW.fitted(st, 0, a), P.owner === 0 && (a.length || e.length) ? pl : 0), pb = FW.listPower(FW.fitted(st, e.length ? 1 : 2, e.length ? e : g), (P.owner === 1 && (a.length || e.length)) || (P.owner === 2 && g.length) ? pl : 0);
        if (pa || pb) pwr = `<span>${pa ? `<i style="color:${SIDE[0]}">${pw(pa)}</i>` : ""}${pa && pb ? " : " : ""}${pb ? `<i style="color:${SIDE[e.length ? 1 : P.owner === 2 ? 2 : 1]}">${pw(pb)}</i>` : ""}</span>`;
      }
      const tag = st ? kind(st, i).name : I.ok && i === this._fw.pick ? "내 수도" : I.ok && i === I.enemy ? "적 수도" : FW.TRAIT[D.trait].name;
      return `<div class="fwlab" data-p="${i}" style="--c:${SIDE[owner]}"><b>${esc(D.name)}<small>${tag}</small></b>${pwr}</div>`;
    }).join("");
  },
  // main.js 가 메뉴 3D 대신 부른다: 함대전 화면이면 홀로그램을 그리고 true
  fwFrame(dt) {
    if (this.screen !== "setup" || this.sel.mode !== "fleetwar" || !this._holo) return false;
    const el = this.root.querySelector(".fwholo"); if (!el) return false;
    const r = el.getBoundingClientRect(), H = this._holo;
    H.frame(Math.min(0.05, dt), { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, innerWidth, innerHeight);
    const labs = this._fwLab || (this._fwLab = [...el.querySelectorAll(".fwlab")]), o = {};
    for (const L of labs) { const i = +L.dataset.p; H.screen(i, o); L.style.transform = `translate(${Math.round(o.x - r.left)}px,${Math.round(o.y - r.top - o.r * (i === 5 ? 1.5 : 1.15) - 4)}px) translate(-50%,-100%)`; }
    this.game.draw(H.scene, H.camera, HOLO_BLOOM, 1);
    return true;
  },
  // 홀로그램 입력: 끌어서 돌리기 · 두 손가락/휠 확대 · 눌러서 고르기 / 대기 칸 함선을 행성으로 끌어다 놓기
  _fwInput() {
    const pts = new Map(); let moved = 0, pinch = 0, drag = null;
    const inHolo = (e) => this.screen === "setup" && this.sel.mode === "fleetwar" && e.target.closest && e.target.closest(".fwholo") && !e.target.closest("button, .fwbox");
    this.root.addEventListener("pointerdown", (e) => {
      const b = e.target.closest && e.target.closest(".fwu[data-b]");
      if (b && this.sel.mode === "fleetwar") { drag = { id: +b.dataset.v, x: e.clientX, y: e.clientY, el: b, ghost: null }; return; }
      if (!inHolo(e)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) moved = 0; pinch = 0;
    });
    addEventListener("pointermove", (e) => {
      if (drag) {
        if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 12) { drag.ghost = document.createElement("div"); drag.ghost.className = "fwghost"; drag.ghost.innerHTML = `<i class="sh"></i>`; document.body.appendChild(drag.ghost); drag.el.classList.add("drag"); }
        if (drag.ghost) { drag.ghost.style.left = e.clientX + "px"; drag.ghost.style.top = e.clientY + "px"; }
        return;
      }
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) this._holo.zoomBy(pinch / Math.max(1, d)); pinch = d; moved = 99; }
      else { moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) this._holo.drag(dx, dy); }
    });
    const up = (e) => {
      if (drag) {
        const d = drag; drag = null;
        if (d.ghost) { d.ghost.remove(); d.el.classList.remove("drag"); this._fwSkipClick = performance.now(); const el = document.elementFromPoint(e.clientX, e.clientY); if (el && el.closest(".fwholo")) { const i = this._holo.pick(e.clientX, e.clientY); if (i >= 0) this._fwPlace(d.id, i); } }
        return;
      }
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId); pinch = 0;
      if (!pts.size && moved <= 8 && e.type === "pointerup") { if (this._fw.play) return this._holo.skip(); const i = this._holo.pick(e.clientX, e.clientY); if (i >= 0) { this.game.sound.play("click"); this.a_fwp(i); } }
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    this.root.addEventListener("wheel", (e) => { if (inHolo(e)) { e.preventDefault(); this._holo.zoomBy(e.deltaY > 0 ? 1.08 : 0.93); } }, { passive: false });
  },
  _fwErr(msg) { const u = this._fw; if (msg) { u.msg = msg; u.msgT = performance.now(); clearTimeout(u.msgTm); u.msgTm = setTimeout(() => { const e = this.root.querySelector(".fwmsg"); if (e) e.remove(); }, 1800); } else u.msg = ""; return !msg; },
  _fwDo(fn) { const st = this._fwState(); if (!st) return; const ok = this._fwErr(fn(st)); if (ok) { if (st.note) { this._fwErr(st.note); st.note = ""; } FW.store(st); } this.redraw(); },
  _fwPlace(id, p) { this._fw.sel = p; this._fwDo((st) => FW.place(st, id, p)); },
  _fwReset() { Object.assign(this._fw, { sel: -1, play: null, report: null, confirmNew: false, sell: false, msg: "", seen: 0 }); },

  a_fwdiff(v) { this._fw.diff = v; this.redraw(); },
  // 고른 행성을 수도로 삼아 전쟁을 시작한다
  a_fwstart() { const u = this._fw; if (FW.load() || !FW.startInfo(u.pick).ok) return; FW.store(FW.newState(u.diff, u.pick)); this._fwReset(); this.redraw(); },
  a_fwnew() { this._fw.confirmNew = true; this.redraw(); },
  a_fwnewno() { this._fw.confirmNew = false; this.redraw(); },
  a_fwnewyes() { const st = FW.load(); if (st) this._fw.pick = st.home[0]; FW.clear(); this._fwReset(); this.redraw(); },
  a_fwp(v) { if (FW.load()) this._fw.sel = v | 0; else this._fw.pick = v | 0; this.redraw(); },
  a_fwbuy(v) { this._fwDo((st) => FW.buy(st, v | 0)); },
  a_fwroll() { this._fwDo((st) => FW.reroll(st)); },
  a_fwlvl() { this._fwDo((st) => FW.levelUp(st)); },
  a_fwbuild() { this._fwDo((st) => FW.buildFlag(st)); },
  a_fwflag(v) { const u = this._fw; this._fwDo((st) => FW.moveFlag(st, +v, u.sel)); },
  a_fwsell() { this._fw.sell = !this._fw.sell; this.redraw(); },
  // 함선 칩: 판매 중이면 판다 · 대기 칸의 전대는 고른 전선으로 · 전선의 전대는 대기 칸으로 (기함은 다른 행성을 고른 뒤 '기함 이동')
  a_fwu(v) {
    if (performance.now() - (this._fwSkipClick || 0) < 300) return;
    const u = this._fw, id = +v;
    this._fwDo((st) => { const x = st.sides[0].units.find((q) => q.id === id); if (!x) return ""; if (u.sell) return FW.sell(st, id); if (x.k === "fl") return "옮길 행성을 고르고 '기함 이동'"; return x.at < 0 ? FW.place(st, id, u.sel) : FW.bench(st).length >= FW.BENCH_CAP ? "대기 칸이 가득 찼습니다" : FW.place(st, id, -1); });
  },
  a_fwgo() {
    const st = this._fwState(); if (!st || st.phase !== "prep" || st.over) return;
    this._fw.sell = false;
    FW.startBattle(st);
    if (st.phase === "pick") this.redraw(); else this._fwPlay(st.last);   // 출격할 전선이 없으면 바로 재생
  },
  a_fwauto() {
    const st = this._fwState(); if (!st || st.phase !== "pick") return;
    const rep = FW.finishRound(st, null);
    if (rep) { const fights = rep.fronts.filter((f) => f.fight && f.bs === 1 && !f.as), won = fights.some((f) => f.win); if (fights.length) GP.addPoints(Math.round(GP.FW_AUTO_PTS[won ? 1 : 0] * (GP.FW_PTS_K[st.diff] || 1)), "자동 전투"); }   // 직접 출격보다 적게
    this._fwPlay(rep);
  },
  a_fwskip() { this._holo.skip(); },
  a_fwok() { this._fw.report = null; this.redraw(); },
  // 출격: 그 행성의 전투 맵에서 실시간으로
  a_fwfly(v) {
    const st = this._fwState(), cfg = st && FW.battleCfg(st, v | 0); if (!cfg) return;
    this.game.startSession({ mode: "fleetwar", map: FW.mapId(cfg.p), fw: cfg, difficulty: st.diff });
  },
  // 전투 결과 화면 → 성계도: 방금 끝난 라운드를 재생한다
  a_fwmap() {
    this.sel.mode = "fleetwar"; this._persist(); this._group = "mission";
    this.game.quit(); this.show("setup");
    const st = FW.load();
    if (st && st.last && st.last.flown >= 0 && this._fw && this._fw.seen !== st.last.round) { this._fw.sel = st.last.flown; this._fwPlay(st.last); }
    if (st && st.last) this._fw.seen = st.last.round;
  },
};

export const FW_META = { name: "함대전", en: "FLEET WAR", c: "#4aa8ff" };

export function installFleetWar(UI) {
  Object.assign(UI.prototype, T);
  const P = UI.prototype, setup = P.s_setup, result = P.s_result;
  P.s_setup = function (...a) { return this.sel.mode === "fleetwar" ? this.s_fleetwar() : setup.apply(this, a); };
  // 전투 결과 화면: '다시 하기' 대신 '성계도로'
  P.s_result = function (r, ...a) {
    const html = result.call(this, r, ...a);
    if (!r || !r.fleetwar) return html;
    return html.replace(/<button class="[^"]*" data-a="restart">[^<]*<\/button>/, `<button class="primary" data-a="fwmap">성계도로</button>`);
  };
}
