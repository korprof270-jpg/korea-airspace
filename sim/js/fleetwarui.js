// 함대전 메뉴 화면 (ui.js 의 UI 클래스에 덧붙인다 — installFleetWar). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  · 성계도(sel.mode === "fleetwar"): 태양계 홀로그램(fleetwarholo.js) + 옆의 행성 목록. 열린 행성을 누르면 시점이 그 행성으로 날아들고(접근) 행성 판으로 넘어간다
//  · 행성 판(fleetwarboard.js) 준비: 말을 눌러 고르고 내 칸을 눌러 옮긴다 · 구역을 눌러 지형과 적 정보를 본다(적 구역은 정찰해야 보인다)
//    아래 칸: 드론(구입 → 고른 기함의 격납고로) · 카드(이번 라운드 손패 · 새 카드 · 덱 강화) · 강화
//  · 전투: 자동으로 싸운다. 아래의 전술 카드만 쓴다(구역 카드는 카드를 누른 뒤 판의 구역을 누른다). 2배속 · 시점(추적/전체) · 건너뛰기
//  · 진행은 fleetwarcore.js 가 records 에 저장한다 (이어 하기). 보상은 포인트만 (garage.js FW_*)
import * as FW from "./fleetwarcore.js";
import * as GP from "./garage.js";
import { Holo, HOLO_BLOOM } from "./fleetwarholo.js";
import { Board, BOARD_BLOOM, STATE_COL } from "./fleetwarboard.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const RARC = ["#9fb4cc", "#4fa8ff", "#c58cff"], SNAME = { my: "아군", foe: "적", mid: "경합", unk: "미확인", "": "빈 구역" };
const km = (n) => n.toLocaleString("en-US");

const CSS = `
.fwscr{color:#e4f1ff;overflow:hidden!important;--cy:#4fd8ff;--ln:rgba(79,216,255,.28);--pn:rgba(5,12,26,.93);position:relative}
.fwscr button{font:inherit;cursor:pointer;color:inherit}
.fwscr .fwh{display:flex;align-items:center;gap:7px;padding:calc(env(safe-area-inset-top) + 4px) calc(env(safe-area-inset-right) + 10px) 4px calc(env(safe-area-inset-left) + 10px);flex:none;background:linear-gradient(180deg,rgba(3,8,18,.95),rgba(3,8,18,.6));border-bottom:1px solid var(--ln);position:relative;z-index:3}
.fwscr .fwh h2{margin:0 2px 0 0;font-size:17px;font-weight:900;letter-spacing:.02em;white-space:nowrap}
.fwscr .fwh h2 small{font-size:11.5px;color:#ffb48a;margin-left:5px;font-weight:800}
.fwscr .tg{font-size:12.5px;font-weight:800;color:#8fb2d6;padding:4px 9px;border-radius:7px;background:rgba(79,216,255,.08);border:1px solid var(--ln);white-space:nowrap}
.fwscr .tg b{color:#fff}.fwscr .tg.gold b{color:#ffd24a}.fwscr .tg.life b{color:#ff8a7a;letter-spacing:1px}.fwscr .tg.life i{font-style:normal;color:#3d5068;letter-spacing:1px}
.fwscr .sp{flex:1}
.fwscr .bk,.fwscr .gh{min-height:40px;min-width:44px;padding:0 12px;border-radius:9px;border:1px solid var(--ln);background:rgba(10,24,48,.9);font-weight:800;font-size:13px;white-space:nowrap}
.fwscr .gh.on{background:#14507a;border-color:#9ff0ff}
.fwscr .fwb{flex:1;min-height:0;display:flex}
.fwscr .fwl{flex:1;min-width:0;display:flex;flex-direction:column;position:relative}
.fwscr .fwholo{flex:1;min-height:0;position:relative;touch-action:none;overflow:hidden}
.fwscr .fwholo.map{background:repeating-linear-gradient(180deg,rgba(120,200,255,.035) 0 1px,transparent 1px 3px)}
.fwscr .fwlab{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:1;pointer-events:none;text-align:center;white-space:nowrap;font-size:12px;font-weight:900;text-shadow:0 0 6px #020611,0 1px 2px #020611;line-height:1.15;transition:opacity .35s}
.fwscr .fwlab b{display:block;color:var(--c)}
.fwscr .fwlab span{display:inline-block;font-size:10.5px;padding:0 5px;border-radius:5px;background:rgba(3,8,18,.7);margin-top:1px;color:#cfe0f5}
.fwscr .fwz{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:1;pointer-events:none;white-space:nowrap;font-size:10.5px;font-weight:900;padding:1px 6px;border-radius:6px;background:rgba(3,8,18,.72);border:1px solid var(--c);color:#e4f1ff;line-height:1.3}
.fwscr .fwz i{font-style:normal;color:var(--c);margin-right:3px}.fwscr .fwz u{text-decoration:none;color:#ff9a8a;margin-left:4px;letter-spacing:-1px}
.fwscr .fwz.known u{display:none}
.fwscr .fwz.mini{padding:0 4px;background:rgba(3,8,18,.5)}.fwscr .fwz.mini em{display:none}.fwscr .fwz em{font-style:normal}
.fwscr .fwmsg{position:absolute;left:50%;top:30px;transform:translateX(-50%);padding:6px 12px;border-radius:8px;background:rgba(3,8,18,.9);border:1px solid var(--ln);font-size:12.5px;font-weight:800;color:#ffd9a0;pointer-events:none;white-space:nowrap;z-index:2}
.fwscr .fwdock{flex:none;display:flex;gap:5px;align-items:stretch;padding:5px 8px calc(env(safe-area-inset-bottom) + 5px) calc(env(safe-area-inset-left) + 8px);background:var(--pn);border-top:1px solid var(--ln);position:relative;z-index:3}
.fwscr .tab{flex:none;width:46px;height:50px;border-radius:8px;border:1px solid var(--ln);background:rgba(10,24,48,.95);font-size:12px;font-weight:800;color:#8fb2d6}
.fwscr .tab.on{background:#14507a;color:#fff;border-color:#9ff0ff}
.fwscr .card{flex:1 1 0;min-width:0;height:50px;display:flex;flex-direction:column;justify-content:center;gap:3px;padding:0 7px;border-radius:8px;border:1px solid var(--tc,var(--ln));background:linear-gradient(180deg,rgba(18,34,62,.95),rgba(8,16,32,.95));text-align:left;overflow:hidden;position:relative}
.fwscr .card>span{display:flex;align-items:center;gap:5px;justify-content:space-between;width:100%}
.fwscr .card:disabled{opacity:.42}
.fwscr .card.sold{border-style:dashed;border-color:rgba(255,255,255,.1);background:none}
.fwscr .card .nm{flex:1;font-size:12.5px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fwscr .card .tt{overflow:hidden;min-width:0;font-size:10px;font-weight:700;white-space:nowrap;letter-spacing:-.03em;color:#9fc0e0;text-overflow:ellipsis}
.fwscr .card .co{font-size:11.5px;font-weight:900;color:#ffd24a;flex:none}
.fwscr .card .en{flex:none;min-width:18px;height:18px;border-radius:9px;background:#1b6fa0;color:#fff;font-size:11.5px;font-weight:900;text-align:center;line-height:18px}
.fwscr .card .lv{font-size:10px;color:#ffd24a;font-weight:900;flex:none}
.fwscr .card.hand{height:56px;border-width:1.5px}
.fwscr .card.mini{padding:0 5px;justify-content:center}
.fwscr .card.mini>span{width:auto;display:block}
.fwscr .card.mini .nm{flex:none;white-space:normal;word-break:keep-all;overflow:visible;font-size:11px;line-height:1.15;padding-right:10px}
.fwscr .card.mini .en{position:absolute;right:3px;top:3px;min-width:15px;height:15px;line-height:15px;font-size:10.5px}
.fwscr .card.mini .lv{position:absolute;right:4px;bottom:2px}
.fwscr .card.hand.arm{background:linear-gradient(180deg,#6a5416,#3a2c08);border-color:#ffe08a}
.fwscr .card.empty{border-style:dashed;border-color:rgba(255,255,255,.12);background:none}
.fwscr .act{flex:none;width:64px;height:50px;border-radius:8px;border:1px solid var(--ln);background:rgba(10,24,48,.95);font-size:11.5px;font-weight:800;line-height:1.25}
.fwscr .act b{display:block;color:#ffd24a;font-size:12px}.fwscr .act:disabled{opacity:.4}
.fwscr .dr{display:block;flex:none;width:15px;height:15px;background:var(--dc,#7fe0ff)}
.fwscr .dr.k-i{clip-path:polygon(50% 0,72% 100%,50% 78%,28% 100%)}.fwscr .dr.k-b{clip-path:polygon(50% 0,100% 100%,0 100%)}
.fwscr .dr.k-s{clip-path:polygon(25% 5%,75% 5%,100% 50%,75% 95%,25% 95%,0 50%)}.fwscr .dr.k-r{clip-path:polygon(36% 0,64% 0,64% 36%,100% 36%,100% 64%,64% 64%,64% 100%,36% 100%,36% 64%,0 64%,0 36%,36% 36%)}
.fwscr .fwside{flex:none;width:214px;display:flex;flex-direction:column;gap:5px;min-height:0;padding:6px calc(env(safe-area-inset-right) + 8px) calc(env(safe-area-inset-bottom) + 6px) 8px;background:var(--pn);border-left:1px solid var(--ln);position:relative;z-index:3;transition:opacity .35s}
.fwscr .fwcard{flex:1;min-height:0;overflow-y:auto}
.fwscr .fwcard h3{margin:0;font-size:16px;text-transform:none;letter-spacing:0;display:flex;align-items:center;gap:6px;color:var(--c,#fff)}
.fwscr .fwcard h3 small{font-size:11px;font-weight:800;padding:2px 6px;border-radius:5px;background:rgba(255,255,255,.08);color:#cfe0f5}
.fwscr .fwcard .bn{font-size:11.5px;color:#8fb2d6;font-weight:700;margin:1px 0 4px}
.fwscr .kv{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;color:#8fb2d6;padding:4px 0;border-top:1px solid rgba(255,255,255,.07)}
.fwscr .kv b{color:#e4f1ff;text-align:right}.fwscr .kv i{font-style:normal}
.fwscr .hg{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:4px 0}
.fwscr .hs{height:42px;border-radius:7px;border:1px solid rgba(120,170,220,.3);background:rgba(18,34,62,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:0;font-size:9.5px;font-weight:800;color:#ffd24a;line-height:1}
.fwscr .hs.e{border-style:dashed;background:none}
.fwscr .hs.foe{border-color:rgba(255,106,74,.45);background:rgba(50,14,10,.6)}
.fwscr .pl{display:flex;align-items:center;gap:6px;width:100%;min-height:40px;padding:0 8px;margin-bottom:3px;border-radius:8px;border:1px solid rgba(120,170,220,.2);background:rgba(12,24,46,.8);font-size:13px;font-weight:900;text-align:left}
.fwscr .pl b{flex:1;color:var(--c)}.fwscr .pl small{font-size:11px;color:#8fb2d6;font-weight:800}
.fwscr .pl.open{border-color:#ffd24a}.fwscr .pl:disabled{opacity:.55}
.fwscr .go{flex:none;min-height:46px;border-radius:10px;border:1px solid #9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c;font-weight:900;font-size:16px}
.fwscr .go:disabled{opacity:.4}
.fwscr .sc{width:100%;min-height:42px;margin-top:5px;border-radius:9px;border:1px solid #ffd24a;background:rgba(60,46,10,.9);font-size:13px;font-weight:900}
.fwscr .sc b{color:#ffd24a;margin-left:5px}.fwscr .sc:disabled{opacity:.4}
.fwscr .intel{flex:none;font-size:11.5px;font-weight:800;color:#8fb2d6;border-top:1px solid rgba(255,255,255,.07);padding-top:4px;line-height:1.5}
.fwscr .intel b{color:#ffb48a}.fwscr .intel i{font-style:normal;color:#5d7896}
.fwscr .fwov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(2,6,14,.6);z-index:6;padding:8px}
.fwscr .fwbox{width:min(480px,100%);max-height:100%;overflow-y:auto;border:1px solid var(--cy);border-radius:12px;background:rgba(6,14,30,.96);padding:12px 14px}
.fwscr .fwbox h3{margin:0 0 8px;font-size:19px;text-align:center;text-transform:none;letter-spacing:0}
.fwscr .fwbox p{margin:0 0 8px;font-size:12.5px;color:#b9d2ec;text-align:center;line-height:1.45}
.fwscr .btns{display:flex;gap:8px;margin-top:8px}
.fwscr .btns button{flex:1;min-height:46px;border-radius:10px;border:1px solid var(--ln);font-weight:900;font-size:15px;background:rgba(18,36,66,.95)}
.fwscr .btns button.pri{border-color:#9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c}
.fwscr .seg2{display:flex;gap:5px;flex:none}
.fwscr .seg2 button{flex:1;min-height:42px;border-radius:9px;border:1px solid var(--ln);background:rgba(18,36,66,.95);color:#b9d2ec;font-weight:800;font-size:13px}
.fwscr .seg2 button.on{background:#14507a;color:#fff;border-color:#9ff0ff}
.fwscr .fwdk{display:grid;grid-template-columns:repeat(2,1fr);gap:5px}
.fwscr .fwdk .card{height:48px;flex:none}
.fwscr .bh{position:absolute;left:8px;right:8px;top:6px;display:flex;align-items:center;gap:8px;pointer-events:none;z-index:2;font-size:12px;font-weight:900}
.fwscr .bh .bar{flex:1;height:9px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden;display:flex}
.fwscr .bh .bar u{display:block;height:100%;transition:width .3s}
.fwscr .bh .bar.me u{background:#4fe0ff}.fwscr .bh .bar.foe{justify-content:flex-end}.fwscr .bh .bar.foe u{background:#ff5a40}
.fwscr .bh .tm{min-width:44px;text-align:center;padding:2px 8px;border-radius:7px;background:rgba(3,8,18,.8);border:1px solid var(--ln)}
.fwscr .enr{flex:none;width:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:11px;font-weight:900;color:#8fd8ff}
.fwscr .enr div{display:flex;gap:2px}.fwscr .enr i{display:block;width:7px;height:16px;border-radius:2px;background:rgba(255,255,255,.12)}.fwscr .enr i.on{background:#4fd8ff}
.fwscr .fwfade{position:absolute;inset:0;background:#02050c;opacity:0;pointer-events:none;z-index:5;transition:opacity .35s ease}
.fwscr .fwfade.on{opacity:1}
.fwscr .fwfade.out{animation:fwfo .6s ease-out both}
@keyframes fwfo{from{opacity:1}to{opacity:0}}
.fwscr.appr .fwside,.fwscr.appr .fwlab{opacity:0}
@media (max-width:620px){.fwscr .fwb{flex-direction:column}.fwscr .fwside{width:auto;max-height:38%;border-left:0;border-top:1px solid var(--ln)}.fwscr .tg.opt{display:none}}
`;

const dIcon = (k, s = 1) => `<i class="dr k-${k}" style="--dc:${FW.DRONES[k].c}"></i>${s > 1 ? "★".repeat(s) : ""}`;
const lives = (st) => `<span class="tg life"><b>${"♥".repeat(Math.max(0, st.lives))}</b><i>${"♥".repeat(Math.max(0, FW.maxLives(st) - st.lives))}</i></span>`;
const droneSum = (list) => { const n = {}; for (const d of list) n[d.k] = (n[d.k] || 0) + 1; return FW.DKEYS.filter((k) => n[k]).map((k) => `${FW.DRONES[k].name} ${n[k]}`).join(" · ") || "드론 없음"; };

const T = {
  // 태양계 정복 보상은 한 전쟁에 한 번
  _fwState() { const st = FW.load(); if (st && st.over === "win" && !st.paid) { st.paid = 1; FW.store(st); GP.addPoints(Math.round(GP.FW_WIN_PTS * (GP.FW_PTS_K[st.diff] || 1)), "태양계 정복"); } return st; },
  _fwU() { return this._fw || (this._fw = { diff: "normal", piece: -1, zone: -1, tab: "drone", B: null, speed: 1, cam: "auto", arm: -1, report: null, confirmNew: false, deck: false, msg: "", units: [], appr: -1, fadeIn: false, acc: 0, endT: 0 }); },
  _fwHead(inner, back = "back") { return `<div class="fwh"><button class="bk" data-a="${back}" aria-label="뒤로">←</button>${inner}</div>`; },
  _fwMsg() { const u = this._fw; return u.msg && performance.now() - u.msgT < 2000 ? `<div class="fwmsg">${esc(u.msg)}</div>` : ""; },
  _fwSay(msg) { const u = this._fw; if (!msg) return true; u.msg = msg; u.msgT = performance.now(); const h = this.root.querySelector(".fwholo"); if (h) { let e = h.querySelector(".fwmsg"); if (!e) { e = document.createElement("div"); e.className = "fwmsg"; h.appendChild(e); } e.textContent = msg; clearTimeout(u.msgTm); u.msgTm = setTimeout(() => { const q = this.root.querySelector(".fwmsg"); if (q) q.remove(); }, 2000); } return false; },

  s_fleetwar() {
    const u = this._fwU(), st = this._fwState();
    this._fwLab = null;
    if (u.B && (!st || st.at < 0)) u.B = null;
    if (st && st.at >= 0 && !st.over) return u.B ? this._fwBattleHtml(st, u) : this._fwPrepHtml(st, u);
    return this._fwMapHtml(st, u);
  },

  // ── 성계도 ──
  _fwMapHtml(st, u) {
    if (!this._holo) this._holo = new Holo();
    this._fwInput();
    const state = (i) => (st ? (st.done[i] ? "done" : FW.isOpen(st, i) ? "open" : "lock") : i < 2 ? "open" : "lock");
    this._holo.sync({ planets: FW.PLANETS.map((_, i) => ({ st: state(i) })) });
    const col = { done: "#4fe0ff", open: "#ffd24a", lock: "#8a6a78" };
    const labs = FW.PLANETS.map((D, i) => { const s = state(i); return `<div class="fwlab" data-p="${i}" style="--c:${col[s]}"><b>${D.name}</b><span>${s === "done" ? "점령" : s === "open" ? `위협 ${i + 1}${st && st.wins[i] ? ` · ${st.wins[i]}/${D.need}` : ""}` : "잠김"}</span></div>`; }).join("");
    const rows = FW.PLANETS.map((D, i) => { const s = state(i); return `<button class="pl ${s}" style="--c:${col[s]}" data-a="fwp" data-v="${i}" ${s === "open" ? "" : "disabled"}><b>${D.name}</b><small>${s === "done" ? "점령" : `위협 ${i + 1} · 구역 ${D.zones.length}${st && st.wins[i] ? ` · ${st.wins[i]}/${D.need}` : ""}`}</small></button>`; }).join("");
    let ov = "";
    if (u.confirmNew) ov = `<div class="fwov"><div class="fwbox"><h3>새 전쟁</h3><p>지금 진행을 지우고 처음부터 다시 시작합니다.</p><div class="btns"><button data-a="fwnewno">취소</button><button class="pri" data-a="fwnewyes">새로 시작</button></div></div></div>`;
    else if (u.report) ov = this._fwReport(st, u.report);
    else if (st && st.over) ov = `<div class="fwov"><div class="fwbox"><h3>${st.over === "win" ? "태양계 정복" : "지휘력 소진 — 패배"}</h3><p>행성 ${FW.conquered(st)}/7 · ${st.stats.rounds}라운드 · 승 ${st.stats.won} · 패 ${st.stats.lost}</p><div class="btns"><button class="pri" data-a="fwnewyes">새 전쟁</button></div></div></div>`;
    const tags = st ? `<span class="tg">정복 <b>${FW.conquered(st)}</b>/7</span>${lives(st)}<span class="sp"></span><span class="tg gold"><b>◆ ${st.gold}</b></span><button class="gh" data-a="fwnew">새 전쟁</button>` : `<span class="tg">행성 선택</span>`;
    const diff = st ? `<div class="kv"><span>난이도</span><b>${FW.DIFFS.find((d) => d[0] === st.diff)[1]}</b></div>` : `<div class="seg2">${FW.DIFFS.map(([k, n]) => `<button data-a="fwdiff" data-v="${k}" class="${u.diff === k ? "on" : ""}">${n}</button>`).join("")}</div>`;
    return `<div class="screen fwscr"><style>${CSS}</style>${this._fwHead(`<h2>함대전</h2>${tags}`)}<div class="fwb"><div class="fwl"><div class="fwholo map">${labs}${this._fwMsg()}</div></div>
      <div class="fwside"><div class="fwcard">${rows}</div>${diff}</div></div><div class="fwfade"></div>${ov}</div>`;
  },
  _fwReport(st, r) {
    const D = FW.PLANETS[r.p], g = r.gold;
    const title = r.over === "win" ? "태양계 정복" : r.took ? `${D.name} 점령` : r.win ? "승리" : r.over === "lose" ? "지휘력 소진 — 패배" : "패배";
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="fwov"><div class="fwbox"><h3 style="color:${r.win ? "#7fe6ff" : "#ff9a8a"}">${title}</h3>
      ${kv(`${D.name} ${r.round}라운드`, `${r.win ? "승" : "패"} · ${r.t}초${r.why === "time" ? " · 판정" : ""}`)}
      ${kv("격침", `기함 ${r.lost[1].fl} · 드론 ${r.lost[1].dr}`)}${kv("손실", `기함 ${r.lost[0].fl} · 드론 ${r.lost[0].dr}`)}
      ${kv("골드", `<i style="color:#ffd24a">+${g.total}</i>${g.planet ? ` (점령 ${g.planet})` : ""}`)}${kv("포인트", `+${r.pts}P`)}
      ${r.card ? kv("새 카드", FW.CARDS[r.card].name) : ""}${!r.took && !r.over ? kv("점령", `${st.wins[r.p]}/${D.need}`) + (r.win ? "" : kv("지휘력", `${"♥".repeat(Math.max(0, r.lives))}`)) : ""}
      <div class="btns"><button class="pri" data-a="${r.over ? "fwnewyes" : "fwok"}">${r.over ? "새 전쟁" : r.took ? "성계도로" : "다음 라운드"}</button></div></div></div>`;
  },

  // ── 행성 판: 준비 ──
  _fwBoard(st) {
    if (!this._board) this._board = new Board();
    this._fwInput();
    const fresh = this._board.p !== st.at;
    this._board.setPlanet(st.at, this.game.q === "low");
    if (fresh) { const b = this._board; b.zoom = b.zoomTo = 1; b.az = 0; b.el = 0.66; }
    return this._board;
  },
  // 준비 화면의 말 목록 (전투 유닛과 같은 꼴). 내 말 id 0~8 · 적 100~108 · 격납된 드론 1000+ / 2000+
  _fwPrepUnits(st) {
    const out = [], p = st.at, put = (id, side, k, o, seen, bay) => {
      out.push({ id, side, k, s: 1, drone: false, x: o.x + 0.5, y: o.y + 0.5, hp: 1, max: 1, seen, alive: true, tgt: -1 });
      (bay || []).forEach((d, j) => { const a = (j / FW.HANGAR) * Math.PI * 2 + 0.4; out.push({ id: (side ? 2000 : 1000) + id * 10 + j, side, k: d.k, s: d.s, drone: true, dock: true, x: o.x + 0.5 + Math.cos(a) * 0.3, y: o.y + 0.5 + Math.sin(a) * 0.3, hp: 1, max: 1, seen, alive: true, tgt: -1 }); });
    };
    put(0, 0, "bb", st.fleet.bb, true); st.fleet.fl.forEach((f, i) => put(1 + i, 0, "fl", f, true, f.d));
    const F = st.foe, sc = (o) => st.scouted.includes(FW.zoneAt(p, o.x, o.y));
    put(100, 1, "bb", F.bb, sc(F.bb)); F.fl.forEach((f, i) => put(101 + i, 1, "fl", f, sc(f), f.d));
    return out;
  },
  _fwZoneLabs(st, states, mini) {
    return FW.zones(st.at).map((Z) => { const s = states[Z.i], th = s === "unk" ? FW.threat(st, Z.i) : 0; return `<div class="fwz${mini ? " mini" : ""}" data-z="${Z.i}" style="--c:${STATE_COL[s] || STATE_COL[""]}"><i>${Z.T.ic}</i><em>${esc(Z.name)}</em>${s === "unk" ? `<u>${th ? "▲".repeat(th) : "?"}</u>` : ""}</div>`; }).join("");
  },
  _fwPrepHtml(st, u) {
    const p = st.at, D = FW.PLANETS[p], Z = FW.zones(p), bd = this._fwBoard(st);
    u.units = this._fwPrepUnits(st);
    if (u.piece > 8) u.piece = -1;
    const states = Z.map((z) => FW.zoneState(st, z.i)), L = FW.pieces(st), pc = u.piece >= 0 ? L[u.piece] : null;
    bd.setZones(states, { selZone: u.zone, place: u.piece >= 0, tile: pc ? [pc.x, pc.y] : null });
    if (pc) bd.focus(pc.x + 0.5, pc.y + 0.5); else if (u.zone >= 0) bd.focus(Z[u.zone].cx, Z[u.zone].cy);
    // ── 옆 패널 ──
    let card = "";
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    if (u.piece === 0) card = `<h3 style="--c:#7fe6ff">주 전함</h3><div class="bn">격침되면 패배 · 멀리서 쏜다</div>${kv("선체", `${st.fleet.up.hull}단계`)}${kv("주포", `${st.fleet.up.gun}단계`)}${kv("구역", esc(Z[FW.zoneAt(p, pc.x, pc.y)].name))}`;
    else if (u.piece > 0) { const f = st.fleet.fl[u.piece - 1];
      card = `<h3 style="--c:#7fe6ff">기함 ${u.piece}<small>${f.d.length}/${FW.HANGAR}</small></h3><div class="bn">${esc(Z[FW.zoneAt(p, f.x, f.y)].name)} · ${Z[FW.zoneAt(p, f.x, f.y)].T.txt}</div>
        <div class="hg">${Array.from({ length: FW.HANGAR }, (_, j) => { const d = f.d[j]; return d ? `<button class="hs" data-a="fwsell" data-v="${j}" aria-label="${FW.DRONES[d.k].name} 판매">${dIcon(d.k, d.s)}</button>` : `<span class="hs e"></span>`; }).join("")}</div><div class="bn">드론을 누르면 판매</div>`; }
    else if (u.zone >= 0) { const z = Z[u.zone], s = states[u.zone];
      card = `<h3 style="--c:${STATE_COL[s]}"><span>${z.T.ic} ${esc(z.name)}</span><small>${SNAME[s]}</small></h3><div class="bn">${z.T.txt}</div>`;
      if (z.kind === "foe") {
        if (s === "unk") { const th = FW.threat(st, u.zone), c = FW.scoutCost(st); card += `${kv("위협", th ? "▲".repeat(th) : "낮음")}<button class="sc" data-a="fwscout" ${st.gold < c ? "disabled" : ""}>정찰<b>${c ? `◆${c}` : "무료"}</b></button>`; }
        else { const L2 = FW.foeIn(st, u.zone); card += L2.length ? L2.map((e) => (e.k === "bb" ? kv("주 전함", "1") : `<div class="kv"><span>기함</span><b>드론 ${e.d.length}</b></div><div class="hg">${e.d.map((d) => `<span class="hs foe">${dIcon(d.k, d.s)}</span>`).join("")}</div>`)).join("") : `<div class="bn">적 없음</div>`; }
      }
    } else card = `<h3>${D.name}<small>위협 ${p + 1}</small></h3><div class="bn">${D.feat}</div>${kv("편대", `전함 1 · 기함 ${FW.NFL} · 드론 ${FW.droneCount(st.fleet.fl)}`)}${kv("구역", Z.length)}<div class="bn">말을 눌러 고르고 내 칸을 눌러 옮긴다<br>적 구역은 정찰해야 보인다</div>`;
    const F = st.foe, known = st.scouted.length > 0;
    const intel = `<div class="intel">적 태세 ${known ? `<b>${FW.STANCE[F.stance].name}</b>` : "<i>?</i>"} · 전술 ${F.tac.map((t, i) => (i < st.tac ? `<b>${FW.CARDS[t.k].name}</b>` : "<i>?</i>")).join(" ")}</div>`;
    // ── 아래 칸 ──
    let dock = "";
    if (u.tab === "card") {
      dock = st.hand.map((di) => { const c = st.deck[di], C = FW.CARDS[c.k]; return `<span class="card mini" style="--tc:${RARC[C.rar]}"><span class="nm">${C.name}</span><span class="en">${C.cost}</span>${c.lv > 1 ? `<span class="lv">Lv${c.lv}</span>` : ""}</span>`; }).join("")
        + st.cshop.map((k, i) => { if (!k) return `<span class="card sold" style="flex:1.3 1 0"></span>`; const C = FW.CARDS[k], n = FW.CARD_BUY[C.rar]; return `<button class="card" style="--tc:${RARC[C.rar]};flex:1.3 1 0" data-a="fwcbuy" data-v="${i}" ${st.gold < n ? "disabled" : ""}><span><span class="nm">${C.name}</span></span><span><span class="co">◆${n}</span><span class="tt" style="flex:1;text-align:right">새 카드</span></span></button>`; }).join("")
        + `<button class="act" data-a="fwdeck">덱<b>${st.deck.length}/${FW.DECK_MAX}</b></button>`;
    } else if (u.tab === "up") {
      dock = Object.keys(FW.UPS).map((k) => { const c = FW.upCost(st, k), U = FW.UPS[k]; return `<button class="card" data-a="fwup" data-v="${k}" ${!c || st.gold < c ? "disabled" : ""}><span><span class="nm">${U.name}</span><span class="co">${c ? `◆${c}` : "최대"}</span></span><span><span class="tt">${U.txt}</span><span class="lv">${st.fleet.up[k]}단계</span></span></button>`; }).join("");
    } else {
      dock = st.shop.map((k, i) => { if (!k) return `<span class="card sold"></span>`; const d = FW.DRONES[k]; return `<button class="card" data-a="fwbuy" data-v="${i}" ${st.gold < d.cost ? "disabled" : ""}><span>${dIcon(k)}<span class="nm">${d.name}</span></span><span><span class="co">◆${d.cost}</span><span class="tt" style="flex:1;text-align:right">${d.tag}</span></span></button>`; }).join("")
        + `<button class="act" data-a="fwroll" ${st.gold < FW.REROLL ? "disabled" : ""}>새로 고침<b>◆${FW.REROLL}</b></button>`;
    }
    const tabs = [["drone", "드론"], ["card", "카드"], ["up", "강화"]].map(([k, n]) => `<button class="tab${u.tab === k ? " on" : ""}" data-a="fwtab" data-v="${k}">${n}</button>`).join("");
    let ov = "";
    if (u.deck) ov = `<div class="fwov"><div class="fwbox"><h3>덱 ${st.deck.length}/${FW.DECK_MAX}</h3><div class="fwdk">${st.deck.map((c, i) => { const C = FW.CARDS[c.k], n = FW.cardUpCost(c); return `<button class="card" style="--tc:${RARC[C.rar]}" data-a="fwcup" data-v="${i}" ${!n || st.gold < n ? "disabled" : ""}><span><span class="nm">${C.name}</span><span class="en">${C.cost}</span></span><span><span class="tt">Lv${c.lv} · ${C.txt}</span><span class="co">${n ? `강화 ◆${n}` : "최대"}</span></span></button>`; }).join("")}</div><div class="btns"><button class="pri" data-a="fwdeck">닫기</button></div></div></div>`;
    if (u.report) ov = this._fwReport(st, u.report);
    const tags = `<span class="tg"><b>${st.rounds[p] + 1}</b> 라운드 · 승 <b>${st.wins[p]}</b>/${D.need}</span>${lives(st)}<span class="sp"></span><span class="tg opt">정찰 <b>${st.free > 0 ? "무료" : `◆${FW.scoutCost(st)}`}</b></span><span class="tg gold"><b>◆ ${st.gold}</b></span>`;
    const fade = u.fadeIn ? " out" : ""; u.fadeIn = false;
    return `<div class="screen fwscr"><style>${CSS}</style>${this._fwHead(`<h2>${D.name}<small>위협 ${p + 1}</small></h2>${tags}`, "fwleave")}
      <div class="fwb"><div class="fwl"><div class="fwholo bd">${this._fwZoneLabs(st, states, false)}${this._fwMsg()}</div><div class="fwdock">${tabs}${dock}</div></div>
      <div class="fwside"><div class="fwcard">${card}</div>${intel}<button class="go" data-a="fwgo">전투 시작</button></div></div><div class="fwfade${fade}"></div>${ov}</div>`;
  },

  // ── 행성 판: 전투 ──
  _fwHandHtml(u) {
    const B = u.B;
    return B.hand.map((di, i) => { if (di < 0) return `<span class="card hand empty"></span>`; const c = B.deck[di], C = FW.CARDS[c.k];
      return `<button class="card hand${u.arm === i ? " arm" : ""}" style="--tc:${RARC[C.rar]}" data-a="fwcard" data-v="${i}" data-c="${C.cost}"><span><span class="nm">${C.name}</span><span class="en">${C.cost}</span></span><span><span class="tt">${C.zone ? "◎ " : ""}${C.txt}</span><span class="lv">${c.lv > 1 ? "Lv" + c.lv : ""}</span></span></button>`; }).join("");
  },
  _fwBattleHtml(st, u) {
    const p = st.at, D = FW.PLANETS[p], B = u.B; this._fwBoard(st);
    const states = FW.battleZones(B);
    const tags = `<span class="tg"><b>${st.rounds[p] + 1}</b> 라운드</span><span class="sp"></span><button class="gh${u.cam === "auto" ? " on" : ""}" data-a="fwcam">${u.cam === "auto" ? "추적" : "전체"}</button><button class="gh${u.speed > 1 ? " on" : ""}" data-a="fwspeed">×${u.speed}</button><button class="gh" data-a="fwskip">건너뛰기</button>`;
    return `<div class="screen fwscr"><style>${CSS}</style><div class="fwh"><h2>${D.name}<small>위협 ${p + 1}</small></h2>${tags}</div>
      <div class="fwb"><div class="fwl"><div class="fwholo bd"><div class="bh"><span style="color:#7fe6ff">아군</span><span class="bar me"><u style="width:100%"></u></span><span class="tm">0</span><span class="bar foe"><u style="width:100%"></u></span><span style="color:#ff9a8a">적</span></div>${this._fwZoneLabs(st, states, true)}</div>
      <div class="fwdock"><div class="enr"><div>${Array.from({ length: FW.E_MAX }, () => "<i></i>").join("")}</div>에너지</div><div class="fwhand" style="flex:1;display:flex;gap:5px;min-width:0">${this._fwHandHtml(u)}</div></div></div></div><div class="fwfade"></div></div>`;
  },
  // 전투 화면의 숫자·단추 상태만 고친다 (화면을 통째로 다시 그리지 않는다)
  _fwHud(u) {
    const B = u.B, R = this.root, key = B.hand.join() + "|" + u.arm;
    if (key !== u.handKey) { u.handKey = key; const h = R.querySelector(".fwhand"); if (h) h.innerHTML = this._fwHandHtml(u); }
    for (const b of R.querySelectorAll(".card.hand[data-c]")) b.disabled = B.energy < +b.dataset.c;
    R.querySelectorAll(".enr i").forEach((e, i) => e.classList.toggle("on", i < B.energy));
    const tm = R.querySelector(".bh .tm"); if (tm) tm.textContent = Math.max(0, Math.ceil(FW.BATTLE_T - B.t));
    const a = R.querySelector(".bar.me u"), b = R.querySelector(".bar.foe u"); if (a) a.style.width = Math.round(FW.power(B, 0) * 100) + "%"; if (b) b.style.width = Math.round(FW.power(B, 1) * 100) + "%";
    const states = FW.battleZones(B);
    this._board.setZones(states, { target: u.arm >= 0, mark: B.pend.map((q) => q.z) });
    for (const L of this._fwLab || []) { const s = states[+L.dataset.z]; L.style.setProperty("--c", STATE_COL[s] || STATE_COL[""]); L.classList.toggle("known", s !== "unk"); }
  },

  // main.js 가 메뉴 3D 대신 부른다: 함대전 화면이면 성계도나 행성 판을 그리고 true
  fwFrame(dt) {
    if (this.screen !== "setup" || this.sel.mode !== "fleetwar") return false;
    const el = this.root.querySelector(".fwholo"); if (!el) return false;
    const u = this._fw, r = el.getBoundingClientRect(), rect = { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, o = {};
    dt = Math.min(0.05, dt);
    if (el.classList.contains("map")) {
      const H = this._holo; if (!H) return false;
      H.frame(dt, rect, innerWidth, innerHeight);
      if (!el.isConnected) return true;   // 접근이 끝나 화면이 바뀌었다
      const labs = this._fwLab || (this._fwLab = [...el.querySelectorAll(".fwlab")]);
      for (const L of labs) { const i = +L.dataset.p; H.screen(i, o); L.style.transform = `translate(${Math.round(o.x - r.left)}px,${Math.round(o.y - r.top - o.r * (i === 5 ? 1.5 : 1.15) - 4)}px) translate(-50%,-100%)`; }
      if (u.appr >= 0) { const f = this.root.querySelector(".fwfade"); if (f) f.classList.toggle("on", H.appK > 0.84); }   // 접근 끝자락: 어둡게 잦아든 뒤 행성 판이 밝아진다
      this.game.draw(H.scene, H.camera, HOLO_BLOOM, 1);
      return true;
    }
    const bd = this._board; if (!bd) return false;
    const B = u.B;
    let units = u.units, now = 0;
    if (B) {
      if (!B.over) { u.acc += dt * u.speed; while (u.acc >= 0.1 && !B.over) { FW.step(B, 0.1); u.acc -= 0.1; } }
      else if ((u.endT += dt) > 1.7) { this._fwFinish(); return true; }
      for (const e of B.ev) { if (e.t === "card" && e.side === 1) this._fwSay(`적 전술 · ${FW.CARDS[e.k].name}`); if (e.t === "shot" && u.cam === "auto") { const a = B.units[e.a]; u.hotX += (a.x - u.hotX) * 0.04; u.hotY += (a.y - u.hotY) * 0.04; } }
      bd.events(B);
      if (u.cam === "auto") bd.focus(u.hotX, u.hotY);
      units = B.units; now = B.t;
      if ((u.hudT -= dt) <= 0) { u.hudT = 0.15; this._fwHud(u); }
    }
    bd.frame(dt, rect, innerWidth, innerHeight, units, B ? -1 : u.piece, now);
    const labs = this._fwLab || (this._fwLab = [...el.querySelectorAll(".fwz")]), Z = FW.zones(bd.p);
    for (const L of labs) { const z = Z[+L.dataset.z]; if (!z) continue; bd.toScreen(z.lx, z.ly, 0.02, o); L.style.transform = `translate(${Math.round(o.x - r.left)}px,${Math.round(o.y - r.top - (z.up ? 15 : 0))}px) translate(-50%,-50%)`; }
    this.game.draw(bd.scene, bd.camera, BOARD_BLOOM, 1);
    return true;
  },
  // 입력: 끌어서 돌리기 · 두 손가락/휠 확대 · 눌러서 고르기 (성계도 = 행성 · 판 = 말/칸/구역)
  _fwInput() {
    if (this._fwIn) return; this._fwIn = true;
    const pts = new Map(); let moved = 0, pinch = 0;
    const on = () => this.screen === "setup" && this.sel.mode === "fleetwar";
    const inHolo = (e) => on() && e.target.closest && e.target.closest(".fwholo") && !e.target.closest("button, .fwbox");
    const view = () => (this.root.querySelector(".fwholo.map") ? this._holo : this._board);
    this.root.addEventListener("pointerdown", (e) => {
      if (on() && this._fw.appr >= 0) { this._holo.skipApproach(); return; }
      if (!inHolo(e)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) moved = 0; pinch = 0;
    });
    addEventListener("pointermove", (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      const V = view(); if (!V) return;
      if (pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) V.zoomBy(pinch / Math.max(1, d)); pinch = d; moved = 99; }
      else { moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) V.drag(dx, dy); }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId); pinch = 0;
      if (!pts.size && moved <= 8 && e.type === "pointerup" && on()) this._fwTap(e.clientX, e.clientY);
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    this.root.addEventListener("wheel", (e) => { if (inHolo(e)) { e.preventDefault(); const V = view(); if (V) V.zoomBy(e.deltaY > 0 ? 1.08 : 0.93); } }, { passive: false });
  },
  _fwTap(x, y) {
    const u = this._fw;
    if (this.root.querySelector(".fwholo.map")) { const i = this._holo.pick(x, y); if (i >= 0) { this.game.sound.play("click"); this.a_fwp(i); } return; }
    const bd = this._board, st = FW.load(); if (!bd || !st || st.at < 0) return;
    const tile = bd.pickTile(x, y);
    if (u.B) {
      if (!tile) return;
      const z = FW.zoneAt(st.at, tile.c, tile.r);
      if (u.arm >= 0) { const i = u.arm; u.arm = -1; if (this._fwSay(FW.playCard(u.B, i, z))) this.game.sound.play("click"); this._fwHud(u); }
      else { u.cam = "free"; bd.focus(tile.x, tile.y); if (bd.zoomTo > 0.8) bd.zoomTo = 0.7; const b = this.root.querySelector('[data-a="fwcam"]'); if (b) { b.textContent = "전체"; b.classList.remove("on"); } }
      return;
    }
    // 칸에 내 말이 있으면 그 말 · 말을 고른 채 내 빈칸을 누르면 옮기기 · 그 밖에는 (선체를 눌렀으면 그 말, 아니면) 구역
    const on = tile ? FW.pieceAt(st, tile.c, tile.r) : -1, body = on < 0 && u.piece < 0 ? bd.pickShip(x, y, u.units) : -1;
    this.game.sound.play("click");
    if (on >= 0) { u.piece = u.piece === on ? -1 : on; u.zone = -1; return this.redraw(); }
    if (u.piece >= 0 && tile && tile.r < FW.MY_ROWS) return this._fwDo((s) => FW.place(s, u.piece, tile.c, tile.r));
    if (body >= 0 && body <= 8) { u.piece = body; u.zone = -1; return this.redraw(); }
    u.piece = -1; u.zone = tile ? FW.zoneAt(st.at, tile.c, tile.r) : -1; this.redraw();
  },
  _fwDo(fn) { const st = this._fwState(); if (!st) return; const ok = this._fwSay(fn(st)); if (ok) FW.store(st); if (ok) this.redraw(); },
  _fwReset() { Object.assign(this._fw, { piece: -1, zone: -1, tab: "drone", B: null, arm: -1, report: null, confirmNew: false, deck: false, msg: "", appr: -1 }); },

  a_fwdiff(v) { this._fw.diff = v; this.redraw(); },
  a_fwnew() { this._fw.confirmNew = true; this.redraw(); },
  a_fwnewno() { this._fw.confirmNew = false; this.redraw(); },
  a_fwnewyes() { FW.clear(); this._fwReset(); this.redraw(); },
  // 행성을 고른다: 열린 행성이면 접근 연출 → 행성 판
  a_fwp(v) {
    const u = this._fwU(), i = v | 0; if (u.appr >= 0 || u.report || u.confirmNew) return;
    let st = this._fwState();
    if (st && st.over) return;
    if (st ? !FW.isOpen(st, i) : i > 1) { this._fwSay(st && st.done[i] ? "점령한 행성입니다" : "아직 갈 수 없습니다"); return; }
    if (!st) { st = FW.newState(u.diff); FW.store(st); }
    u.appr = i;
    const scr = this.root.querySelector(".fwscr"); if (scr) scr.classList.add("appr");
    this._holo.approach(i, () => {
      u.appr = -1;
      const s = FW.load(); if (!s || FW.enter(s, i)) return this.redraw();
      FW.store(s); Object.assign(u, { piece: -1, zone: -1, tab: "drone", B: null, arm: -1, fadeIn: true });
      if (this._board) this._board.p = -1;
      this.redraw(); this._board.startIntro();
    });
  },
  a_fwleave() { const u = this._fw; if (u.B) return; this._fwDo((st) => { FW.leave(st); u.piece = u.zone = -1; return ""; }); },
  a_fwtab(v) { this._fw.tab = v; this.redraw(); },
  a_fwbuy(v) { const u = this._fw; this._fwDo((st) => FW.buy(st, v | 0, u.piece > 0 ? u.piece - 1 : -1)); },
  a_fwsell(v) { const u = this._fw; if (u.piece > 0) this._fwDo((st) => FW.sell(st, u.piece - 1, v | 0)); },
  a_fwroll() { this._fwDo((st) => FW.reroll(st)); },
  a_fwup(v) { this._fwDo((st) => FW.upgrade(st, v)); },
  a_fwdeck() { this._fw.deck = !this._fw.deck; this.redraw(); },
  a_fwcup(v) { this._fwDo((st) => FW.cardUp(st, v | 0)); },
  a_fwcbuy(v) { this._fwDo((st) => FW.cardBuy(st, v | 0)); },
  a_fwscout() { const u = this._fw; this._fwDo((st) => FW.scout(st, u.zone)); },
  // 전투 시작: 지금 배치로 자동 전투
  a_fwgo() {
    const u = this._fw, st = this._fwState(); if (!st || st.at < 0 || st.over || u.B) return;
    u.B = FW.newBattle(st); Object.assign(u, { piece: -1, zone: -1, arm: -1, acc: 0, endT: 0, hudT: 0, handKey: "", hotX: 4, hotY: 3.5, deck: false, speed: u.speed || 1 });
    this._board.reset(); this._board.zoomTo = u.cam === "auto" ? 0.8 : 1;
    this.redraw();
  },
  a_fwcard(v) {
    const u = this._fw, B = u.B, i = v | 0; if (!B || B.over) return;
    const di = B.hand[i]; if (di < 0) return;
    const C = FW.CARDS[B.deck[di].k];
    if (B.energy < C.cost) return void this._fwSay("에너지가 모자랍니다");
    if (C.zone) { u.arm = u.arm === i ? -1 : i; if (u.arm >= 0) this._fwSay("구역을 누르세요"); }
    else { u.arm = -1; this._fwSay(FW.playCard(B, i)); }
    this._fwHud(u);
  },
  a_fwspeed() { const u = this._fw; u.speed = u.speed > 1 ? 1 : 2; const b = this.root.querySelector('[data-a="fwspeed"]'); if (b) { b.textContent = "×" + u.speed; b.classList.toggle("on", u.speed > 1); } },
  a_fwcam() { const u = this._fw; u.cam = u.cam === "auto" ? "all" : "auto"; this._board.zoomTo = u.cam === "auto" ? 0.8 : 1; const b = this.root.querySelector('[data-a="fwcam"]'); if (b) { b.textContent = u.cam === "auto" ? "추적" : "전체"; b.classList.toggle("on", u.cam === "auto"); } },
  a_fwskip() { const u = this._fw; if (!u.B) return; if (!u.B.over) FW.runToEnd(u.B); this._fwFinish(); },
  // 전투 끝: 정산 · 포인트 · 결과 창
  _fwFinish() {
    const u = this._fw, B = u.B, st = FW.load(); if (!B || !st) { u.B = null; return this.redraw(); }
    u.B = null; u.arm = -1;
    const rep = FW.finishBattle(st, B), K = GP.FW_PTS_K[st.diff] || 1;
    rep.pts = Math.round(GP.FW_ROUND_PTS[rep.win ? 1 : 0] * K * (1 + 0.2 * rep.p)) + (rep.took ? Math.round(GP.FW_PLANET_PTS * K * (1 + 0.25 * rep.p)) : 0);
    FW.store(st);
    GP.addPoints(rep.pts, rep.took ? `${FW.PLANETS[rep.p].name} 점령` : `함대전 ${rep.win ? "승리" : "참전"}`);
    u.report = rep; this._board.reset(); this._board.zoomTo = 1;
    this.redraw();
  },
  // 결과 창을 닫는다. 점령했으면 성계도에서 그 행성에 아군 색 고리가 번진다
  a_fwok() { const u = this._fw, r = u.report; u.report = null; this.redraw(); if (r && r.took && this._holo) this._holo.pulse(r.p); },
};

export const FW_META = { name: "함대전", en: "FLEET WAR", c: "#4aa8ff" };

export function installFleetWar(UI) {
  Object.assign(UI.prototype, T);
  const P = UI.prototype, setup = P.s_setup, back = P.a_back;
  P.s_setup = function (...a) { return this.sel.mode === "fleetwar" ? this.s_fleetwar() : setup.apply(this, a); };
  // 뒤로: 전투 중엔 막고, 행성 판에서는 성계도로
  P.a_back = function (...a) {
    if (this.screen === "setup" && this.sel.mode === "fleetwar" && this.game.state !== "pause") { const u = this._fw, st = FW.load(); if (u && u.B) return; if (u && u.appr >= 0) return; if (st && st.at >= 0 && !st.over) return this.a_fwleave(); }
    return back.apply(this, a);
  };
}
