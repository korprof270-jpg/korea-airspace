// 함대전 메뉴 화면 (ui.js 의 UI 클래스에 덧붙인다 — installFleetWar). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  · 성계도(sel.mode === "fleetwar"): 태양계 홀로그램(fleetwarholo.js) + 옆의 행성 목록. 열린 행성을 누르면 시점이 그 행성으로 날아들고(접근) 행성 맵으로 넘어간다
//  · 행성 맵(fleetwarmap.js) 준비 = 배치: 3D 지형을 둘러보고(타일을 누르면 지형 이름) 내 함선을 누른 뒤 시작 구역(밝게 표시된 아래쪽)의 칸을 눌러 자리를 정한다
//    아래 칸에서 편대 강화와 카드(새 카드 · 덱 강화)를 고친 뒤 전투 시작
//  · 전투(턴제): 명령 단계 — 내 함선을 눌러 고르고(전체 단추) 타일을 누르면 그리로 갈 길이 잡힌다 · 보이는 적을 누르면 쫓아가 친다 · 집결 = 주 전함 곁으로 · 후퇴 = 시작점으로
//    전술 카드는 누르면 바로 쓰고, 지점 카드는 카드를 누른 뒤 맵의 타일을 누른다. 실행을 누르면 한 턴(9초, ×2 면 절반) 동안 저절로 이동·교전하고 다시 명령 단계로 돌아온다
//    시점: 한 손가락/왼쪽 끌기 = 옮기기 · 두 손가락 = 돌리기·확대·기울이기 · 오른쪽 끌기 = 돌리기·기울이기 · 휠 = 확대 · ⌖ = 처음 시점. 작은 지도를 누르면 그리로 옮긴다
//    키보드: 방향키/WASD 옮기기 · Q/E 돌리기 · R/V 기울이기 · +/− 확대 · 0 처음 시점 · Space 실행 · 1~4 카드 · F 전체 · G 집결 · B 후퇴 · 마우스 오른쪽 단추 = 이동
//  · 진행은 fleetwarcore.js 가 records 에 저장한다 (이어 하기 — 전투 중이었다면 그 턴의 명령 단계부터). 보상은 포인트만 (garage.js FW_*)
import * as FW from "./fleetwarcore.js";
import * as GP from "./garage.js";
import { Holo, HOLO_BLOOM } from "./fleetwarholo.js";
import { HexMap, mapBloom, miniColors } from "./fleetwarmap.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const RARC = ["#9fb4cc", "#4fa8ff", "#c58cff"];
const XM = FW.XM, ZM = FW.ZM, MINI_W = (2 * FW.MW + 1) * 2, MINI_H = FW.MH * 2;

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
.fwscr .card.hand.arm{background:linear-gradient(180deg,#6a5416,#3a2c08);border-color:#ffe08a}
.fwscr .card.empty{border-style:dashed;border-color:rgba(255,255,255,.12);background:none}
.fwscr .act{flex:none;width:58px;height:50px;border-radius:8px;border:1px solid var(--ln);background:rgba(10,24,48,.95);font-size:11.5px;font-weight:800;line-height:1.25}
.fwscr .act b{display:block;color:#ffd24a;font-size:12px}.fwscr .act:disabled{opacity:.4}
.fwscr .fwside{flex:none;width:214px;display:flex;flex-direction:column;gap:5px;min-height:0;padding:6px calc(env(safe-area-inset-right) + 8px) calc(env(safe-area-inset-bottom) + 6px) 8px;background:var(--pn);border-left:1px solid var(--ln);position:relative;z-index:3;transition:opacity .35s}
.fwscr .fwcard{flex:1;min-height:0;overflow-y:auto}
.fwscr .kv{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;color:#8fb2d6;padding:4px 0;border-top:1px solid rgba(255,255,255,.07)}
.fwscr .kv b{color:#e4f1ff;text-align:right}.fwscr .kv i{font-style:normal}
.fwscr .pl{display:flex;align-items:center;gap:6px;width:100%;min-height:40px;padding:0 8px;margin-bottom:3px;border-radius:8px;border:1px solid rgba(120,170,220,.2);background:rgba(12,24,46,.8);font-size:13px;font-weight:900;text-align:left}
.fwscr .pl b{flex:1;color:var(--c)}.fwscr .pl small{font-size:11px;color:#8fb2d6;font-weight:800}
.fwscr .pl.open{border-color:#ffd24a}.fwscr .pl:disabled{opacity:.55}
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
.fwscr .bh .tm{min-width:62px;text-align:center;padding:2px 8px;border-radius:7px;background:rgba(3,8,18,.8);border:1px solid var(--ln)}
.fwscr .enr{flex:none;width:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:11px;font-weight:900;color:#8fd8ff}
.fwscr .enr div{display:flex;gap:2px}.fwscr .enr i{display:block;width:7px;height:16px;border-radius:2px;background:rgba(255,255,255,.12)}.fwscr .enr i.on{background:#4fd8ff}
.fwscr .fwfade{position:absolute;inset:0;background:#02050c;opacity:0;pointer-events:none;z-index:5;transition:opacity .35s ease}
.fwscr .fwfade.on{opacity:1}
.fwscr .fwfade.out{animation:fwfo .6s ease-out both}
@keyframes fwfo{from{opacity:1}to{opacity:0}}
.fwscr.appr .fwside,.fwscr.appr .fwlab{opacity:0}
@media (max-width:620px){.fwscr .fwb{flex-direction:column}.fwscr .fwside{width:auto;max-height:38%;border-left:0;border-top:1px solid var(--ln)}.fwscr .tg.opt{display:none}}

.fwscr .act.go{width:84px;border-color:#9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c;font-size:14px;font-weight:900}
.fwscr .act.on{background:#14507a;border-color:#9ff0ff}
.fwscr .card.hand{height:56px}
.fwscr .fwmini{position:absolute;right:8px;top:26px;width:46px;height:145px;border:1px solid var(--ln);border-radius:6px;background:rgba(3,8,18,.82);z-index:2;touch-action:none;image-rendering:pixelated}
.fwscr .fwholo.prep .fwmini{top:8px}
.fwscr .bh .bar.foe.unk u{background:#5d6f8c}
.fwscr .bh{right:62px}
.fwscr .tp{position:absolute;left:8px;right:62px;top:21px;height:3px;border-radius:2px;background:rgba(255,255,255,.08);overflow:hidden;z-index:2;pointer-events:none}
.fwscr .tp u{display:block;height:100%;width:0;background:#ffd24a;transition:width .15s linear}
.fwscr .fwvw{position:absolute;right:8px;top:178px;width:46px;height:40px;border-radius:8px;border:1px solid var(--ln);background:rgba(10,24,48,.9);font-size:18px;z-index:2}
.fwscr .fwholo.prep .fwvw{top:160px}
.fwscr .act.go:disabled{opacity:.5;background:rgba(10,24,48,.95);color:#8fb2d6;border-color:var(--ln)}
@media (min-height:560px){.fwscr .fwmini{width:64px;height:202px}.fwscr .fwvw{top:236px;width:64px}.fwscr .fwholo.prep .fwvw{top:218px}.fwscr .bh,.fwscr .tp{right:80px}}
`;

// 작은 지도 그림 버퍼(크기가 같으면 다시 쓴다)
let MINI_IM = null;
const u8 = (g, W, H) => (MINI_IM && MINI_IM.width === W && MINI_IM.height === H ? MINI_IM : (MINI_IM = g.createImageData(W, H)));
const lives = (st) => `<span class="tg life"><b>${"♥".repeat(Math.max(0, st.lives))}</b><i>${"♥".repeat(Math.max(0, FW.maxLives(st) - st.lives))}</i></span>`;

const T = {
  // 태양계 정복 보상은 한 전쟁에 한 번
  _fwState() { const st = FW.load(); if (st && st.over === "win" && !st.paid) { st.paid = 1; FW.store(st); GP.addPoints(Math.round(GP.FW_WIN_PTS * (GP.FW_PTS_K[st.diff] || 1)), "태양계 정복"); } return st; },
  _fwU() { return this._fw || (this._fw = { diff: "normal", tab: "fleet", B: null, P: null, pKey: "", sel: new Set(), speed: 1, arm: -1, report: null, confirmNew: false, deck: false, msg: "", appr: -1, fadeIn: false, acc: 0, endT: 0, keys: new Set(), miniT: 0, hudT: 0, foeSeen: false }); },
  _fwHead(inner, back = "back") { return `<div class="fwh"><button class="bk" data-a="${back}" aria-label="뒤로">←</button>${inner}</div>`; },
  _fwMsg() { const u = this._fw; return u.msg && performance.now() - u.msgT < 2000 ? `<div class="fwmsg">${esc(u.msg)}</div>` : ""; },
  _fwSay(msg) { const u = this._fw; if (!msg) return true; u.msg = msg; u.msgT = performance.now(); const h = this.root.querySelector(".fwholo"); if (h) { let e = h.querySelector(".fwmsg"); if (!e) { e = document.createElement("div"); e.className = "fwmsg"; h.appendChild(e); } e.textContent = msg; clearTimeout(u.msgTm); u.msgTm = setTimeout(() => { const q = this.root.querySelector(".fwmsg"); if (q) q.remove(); }, 2000); } return false; },

  s_fleetwar() {
    const u = this._fwU(), st = this._fwState();
    this._fwLab = null;
    if (u.B && (!st || st.at < 0)) u.B = null;
    if (!u.B && st && st.at >= 0 && !st.over && st.bat) { u.B = FW.restore(st); if (u.B) { u.sel.clear(); Object.assign(u, { arm: -1, acc: 0, endT: 0, hudT: 0, handKey: "", deck: false, foeSeen: u.B.bb[1].seen, ph: "cmd" }); if (this._map) this._map.reset(); } else { st.bat = null; FW.store(st); } }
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
    const labs = FW.PLANETS.map((D, i) => { const s = state(i); return `<div class="fwlab" data-p="${i}" style="--c:${col[s]}"><b>${D.name}</b><span>${s === "done" ? "점령" : s === "open" ? `위협 ${i + 1}` : "잠김"}</span></div>`; }).join("");
    const rows = FW.PLANETS.map((D, i) => { const s = state(i); return `<button class="pl ${s}" style="--c:${col[s]}" data-a="fwp" data-v="${i}" ${s === "open" ? "" : "disabled"}><b>${D.name}</b><small>${s === "done" ? "점령" : `위협 ${i + 1}`}</small></button>`; }).join("");
    let ov = "";
    if (u.confirmNew) ov = `<div class="fwov"><div class="fwbox"><h3>새 전쟁</h3><p>지금 진행을 지우고 처음부터 다시 시작합니다.</p><div class="btns"><button data-a="fwnewno">취소</button><button class="pri" data-a="fwnewyes">새로 시작</button></div></div></div>`;
    else if (u.report) ov = this._fwReport(st, u.report);
    else if (st && st.over) ov = `<div class="fwov"><div class="fwbox"><h3>${st.over === "win" ? "태양계 정복" : "지휘력 소진 — 패배"}</h3><p>행성 ${FW.conquered(st)}/7 · 승 ${st.stats.won} · 패 ${st.stats.lost}</p><div class="btns"><button class="pri" data-a="fwnewyes">새 전쟁</button></div></div></div>`;
    const tags = st ? `<span class="tg">정복 <b>${FW.conquered(st)}</b>/7</span>${lives(st)}<span class="sp"></span><span class="tg gold"><b>◆ ${st.gold}</b></span><button class="gh" data-a="fwnew">새 전쟁</button>` : `<span class="tg">행성 선택</span>`;
    const diff = st ? `<div class="kv"><span>난이도</span><b>${FW.DIFFS.find((d) => d[0] === st.diff)[1]}</b></div>` : `<div class="seg2">${FW.DIFFS.map(([k, n]) => `<button data-a="fwdiff" data-v="${k}" class="${u.diff === k ? "on" : ""}">${n}</button>`).join("")}</div>`;
    return `<div class="screen fwscr"><style>${CSS}</style>${this._fwHead(`<h2>함대전</h2>${tags}`)}<div class="fwb"><div class="fwl"><div class="fwholo map">${labs}${this._fwMsg()}</div></div>
      <div class="fwside"><div class="fwcard">${rows}</div>${diff}</div></div><div class="fwfade"></div>${ov}</div>`;
  },
  _fwReport(st, r) {
    const D = FW.PLANETS[r.p], g = r.gold;
    const title = r.over === "win" ? "태양계 정복" : r.took ? `${D.name} 점령` : r.over === "lose" ? "지휘력 소진 — 패배" : "패배";
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="fwov"><div class="fwbox"><h3 style="color:${r.win ? "#7fe6ff" : "#ff9a8a"}">${title}</h3>
      ${kv(D.name, `${r.win ? "승" : "패"} · ${r.turn}턴${r.why === "time" ? " · 판정" : ""}`)}
      ${kv("격침", `기함 ${r.lost[1]}`)}${kv("손실", `기함 ${r.lost[0]}`)}
      ${kv("골드", `<i style="color:#ffd24a">+${g.total}</i>`)}${kv("포인트", `+${r.pts}P`)}
      ${r.card ? kv("새 카드", FW.CARDS[r.card].name) : ""}${!r.win && !r.over ? kv("지휘력", `${"♥".repeat(Math.max(0, r.lives))}`) : ""}
      <div class="btns"><button class="pri" data-a="${r.over ? "fwnewyes" : "fwok"}">${r.over ? "새 전쟁" : r.took ? "성계도로" : "다시 준비"}</button></div></div></div>`;
  },

  // ── 행성 맵: 준비(배치) ──
  _fwMapView(st) {
    const q = this.game.q;
    if (this._map && this._map.q !== q) { this._map.dispose(); this._map = null; }
    if (!this._map) this._map = new HexMap(this.game.renderer, q);
    this._fwInput();
    const mp = this._map, fresh = mp.p !== st.at;
    mp.setPlanet(st.at);
    if (fresh) { mp.hover = -1; this._fwMiniC = miniColors(st.at); }
    return mp;
  },
  // 준비 화면의 전투(배치 단계에서 멈춰 있다). 편대나 적이 바뀌면 다시 만든다 — 배치는 st.dep 에 남아 있다
  _fwPreview(st, u) { const key = `${st.at}|${st.foe.seed}|${Object.values(st.fleet.up).join()}`; if (key !== u.pKey || !u.P) { u.pKey = key; u.P = FW.newBattle(st, true); if (this._map) this._map.reset(); } return u.P; },
  _fwPrepHtml(st, u) {
    const p = st.at, D = FW.PLANETS[p]; this._fwMapView(st); this._fwPreview(st, u);
    u.sel.clear(); u.arm = -1;
    let dock = "";
    if (u.tab === "card") {
      dock = st.cshop.map((k, i) => { if (!k) return `<span class="card sold"></span>`; const C = FW.CARDS[k], n = FW.CARD_BUY[C.rar]; return `<button class="card" style="--tc:${RARC[C.rar]}" data-a="fwcbuy" data-v="${i}" ${st.gold < n ? "disabled" : ""}><span><span class="nm">${C.name}</span><span class="co">◆${n}</span></span><span><span class="tt">${C.txt}</span></span></button>`; }).join("")
        + `<button class="act" data-a="fwdeck">덱<b>${st.deck.length}/${FW.DECK_MAX}</b></button>`;
    } else dock = Object.keys(FW.UPS).map((k) => { const c = FW.upCost(st, k), U = FW.UPS[k]; return `<button class="card" data-a="fwup" data-v="${k}" ${!c || st.gold < c ? "disabled" : ""}><span><span class="nm">${U.name}</span><span class="co">${c ? `◆${c}` : "최대"}</span></span><span><span class="tt">${U.txt}</span><span class="lv">${st.fleet.up[k]}단계</span></span></button>`; }).join("");
    const tabs = [["fleet", "편대"], ["card", "카드"]].map(([k, n]) => `<button class="tab${u.tab === k ? " on" : ""}" data-a="fwtab" data-v="${k}">${n}</button>`).join("");
    let ov = "";
    if (u.deck) ov = `<div class="fwov"><div class="fwbox"><h3>덱 ${st.deck.length}/${FW.DECK_MAX}</h3><div class="fwdk">${st.deck.map((c, i) => { const C = FW.CARDS[c.k], n = FW.cardUpCost(c); return `<button class="card" style="--tc:${RARC[C.rar]}" data-a="fwcup" data-v="${i}" ${!n || st.gold < n ? "disabled" : ""}><span><span class="nm">${C.name}</span><span class="en">${C.cost}</span></span><span><span class="tt">Lv${c.lv} · ${C.txt}</span><span class="co">${n ? `강화 ◆${n}` : "최대"}</span></span></button>`; }).join("")}</div><div class="btns"><button class="pri" data-a="fwdeck">닫기</button></div></div></div>`;
    if (u.report) ov = this._fwReport(st, u.report);
    const tags = `${lives(st)}<span class="tg opt">적 태세 <b>${FW.STANCE[st.foe.stance].name}</b></span><span class="tg opt"><b>${FW.turnsOf(p)}</b>턴</span><span class="sp"></span><span class="tg gold"><b>◆ ${st.gold}</b></span>`;
    const fade = u.fadeIn ? " out" : ""; u.fadeIn = false;
    return `<div class="screen fwscr"><style>${CSS}</style>${this._fwHead(`<h2>${D.name}<small>위협 ${p + 1}</small></h2>${tags}`, "fwleave")}
      <div class="fwb"><div class="fwl"><div class="fwholo bd prep"><canvas class="fwmini" width="${MINI_W}" height="${MINI_H}"></canvas><button class="fwvw" data-a="fwview" aria-label="처음 시점">⌖</button>${this._fwMsg()}</div><div class="fwdock">${tabs}${dock}<button class="act go" data-a="fwgo">전투 시작</button></div></div></div><div class="fwfade${fade}"></div>${ov}</div>`;
  },

  // ── 행성 맵: 전투 ──
  _fwHandHtml(u) {
    const B = u.B;
    return B.hand.map((di, i) => { if (di < 0) return `<span class="card hand empty"></span>`; const c = B.deck[di], C = FW.CARDS[c.k];
      return `<button class="card hand${u.arm === i ? " arm" : ""}" style="--tc:${RARC[C.rar]}" data-a="fwcard" data-v="${i}" data-c="${C.cost}"><span><span class="nm">${C.name}</span><span class="en">${C.cost}</span></span><span><span class="tt">${C.pt ? "◎ " : ""}${C.txt}</span><span class="lv">${c.lv > 1 ? "Lv" + c.lv : ""}</span></span></button>`; }).join("");
  },
  _fwBattleHtml(st, u) {
    const p = st.at, D = FW.PLANETS[p], B = u.B, run = B.phase === "run"; this._fwMapView(st);
    const tags = `<span class="sp"></span><button class="gh${u.speed > 1 ? " on" : ""}" data-a="fwspeed">×${u.speed}</button><button class="gh" data-a="fwskip">건너뛰기</button>`;
    return `<div class="screen fwscr"><style>${CSS}</style>${this._fwHead(`<h2>${D.name}<small>위협 ${p + 1}</small></h2>${tags}`)}
      <div class="fwb"><div class="fwl"><div class="fwholo bd"><div class="bh"><span style="color:#7fe6ff">아군</span><span class="bar me"><u style="width:100%"></u></span><span class="tm">턴 ${B.turn}/${B.turns}</span><span class="bar foe${u.foeSeen ? "" : " unk"}"><u style="width:100%"></u></span><span style="color:#ff9a8a">적</span></div><div class="tp"><u></u></div>
      <canvas class="fwmini" width="${MINI_W}" height="${MINI_H}"></canvas><button class="fwvw" data-a="fwview" aria-label="처음 시점">⌖</button></div>
      <div class="fwdock"><div class="enr"><div>${Array.from({ length: FW.E_MAX }, () => "<i></i>").join("")}</div>에너지</div><div class="fwhand" style="flex:1;display:flex;gap:5px;min-width:0">${this._fwHandHtml(u)}</div>
      <button class="act" data-a="fwall">전체</button><button class="act" data-a="fwrally">집결</button><button class="act" data-a="fwback">후퇴</button><button class="act go" data-a="fwexec" ${run ? "disabled" : ""}>${run ? "진행" : "실행"}</button></div></div></div><div class="fwfade"></div></div>`;
  },
  // 전투 화면의 숫자·단추 상태만 고친다 (화면을 통째로 다시 그리지 않는다)
  _fwHud(u) {
    const B = u.B, R = this.root, key = B.hand.join() + "|" + u.arm, cmd = B.phase === "cmd" && !B.over;
    if (key !== u.handKey) { u.handKey = key; const h = R.querySelector(".fwhand"); if (h) h.innerHTML = this._fwHandHtml(u); }
    for (const b of R.querySelectorAll(".card.hand[data-c]")) b.disabled = !cmd || B.energy < +b.dataset.c;
    R.querySelectorAll(".enr i").forEach((e, i) => e.classList.toggle("on", i < B.energy));
    const tm = R.querySelector(".bh .tm"); if (tm) tm.textContent = `턴 ${B.turn}/${B.turns}`;
    const tp = R.querySelector(".tp u"); if (tp) tp.style.width = (cmd ? 0 : Math.min(100, (B.tt / FW.TURN_T) * 100)) + "%";
    const a = R.querySelector(".bar.me u"), b = R.querySelector(".bar.foe u"), fb = B.bb[1];
    if (fb.seen && !u.foeSeen) { u.foeSeen = true; this._fwSay("적 주 전함 발견"); const w = R.querySelector(".bar.foe"); if (w) w.classList.remove("unk"); }
    if (a) a.style.width = Math.round((Math.max(0, B.bb[0].hp) / B.bb[0].max) * 100) + "%"; if (b && u.foeSeen) b.style.width = Math.round((Math.max(0, fb.hp) / fb.max) * 100) + "%";
    const all = R.querySelector('[data-a="fwall"]'); if (all) all.classList.toggle("on", u.sel.size > 0);
    const go = R.querySelector('[data-a="fwexec"]'); if (go) { go.disabled = !cmd; go.textContent = cmd ? "실행" : "진행"; }
    for (const k of ["fwrally", "fwback"]) { const e = R.querySelector(`[data-a="${k}"]`); if (e) e.disabled = !cmd; }
  },
  // 작은 지도(위가 적 쪽): 타일(안개) · 함선 · 지금 보는 범위
  _fwMini(B, mp, cv) {
    const g = cv.getContext("2d"), W = cv.width, H = cv.height, C = this._fwMiniC, vis = B.vis, im = u8(g, W, H), d = im.data, K = [0, 0.3, 1];
    d.fill(0); for (let i = 3; i < d.length; i += 4) d[i] = 255;
    for (let i = 0; i < FW.NT; i++) { const r = FW.trow(i), x0 = (2 * FW.tcol(i) + (r & 1)) * 2, v = vis[i], k = K[v]; for (let y = r * 2; y < r * 2 + 2; y++) for (let x = x0; x < x0 + 4; x++) { const o = (y * W + x) * 4; d[o] = v ? C[i * 3] * k + 8 : 6; d[o + 1] = v ? C[i * 3 + 1] * k + 10 : 9; d[o + 2] = v ? C[i * 3 + 2] * k + 16 : 16; } }
    g.putImageData(im, 0, 0);
    const kx = W / (XM + FW.SX), kz = H / (ZM + FW.SZ), X = (x) => (x + FW.SX / 2) * kx, Z = (z) => (z + FW.SZ / 2) * kz;
    for (const s of B.units) { if (!s.alive || (s.side && !s.seen)) continue; const q = s.k === "bb" ? 9 : 6; g.fillStyle = s.side ? "#ff5a40" : "#7fe6ff"; g.fillRect(X(s.x) - q / 2, Z(s.z) - q / 2, q, q); }
    const P = mp.viewPoly(); g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2; g.beginPath(); for (let k = 0; k < 4; k++) k ? g.lineTo(X(P[k * 2]), Z(P[k * 2 + 1])) : g.moveTo(X(P[0]), Z(P[1])); g.closePath(); g.stroke();
  },

  // main.js 가 메뉴 3D 대신 부른다: 함대전 화면이면 성계도나 행성 맵을 그리고 true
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
      if (u.appr >= 0) { const f = this.root.querySelector(".fwfade"); if (f) f.classList.toggle("on", H.appK > 0.84); }   // 접근 끝자락: 어둡게 잦아든 뒤 행성 맵이 밝아진다
      this.game.draw(H.scene, H.camera, HOLO_BLOOM, 1);
      return true;
    }
    const mp = this._map, B = u.B || u.P; if (!mp || !B) return false;
    if (mp.q !== this.game.q) { this.redraw(); return true; }   // 품질이 바뀌었다: 맵을 다시 만든다
    if (u.B) {
      if (!B.over) {
        if (B.phase === "run") { u.acc += dt * u.speed; while (u.acc >= 0.1 && !B.over && B.phase === "run") { FW.step(B, 0.1); u.acc -= 0.1; } }
        // 턴이 끝났다: 다음 명령 단계 (이 시점을 저장해 둔다)
        if (u.ph === "run" && B.phase === "cmd") { u.acc = 0; u.hudT = 0; this._fwSave(); this._fwSay(B.turn === B.turns ? "마지막 턴" : `턴 ${B.turn}`); }
        u.ph = B.phase;
      } else if ((u.endT += dt) > 2.6) { this._fwFinish(); return true; }
      for (const e of B.ev) if (e.t === "card" && e.side === 1) this._fwSay(`적 전술 · ${FW.CARDS[e.k].name}`);
      mp.events(B);
      for (const id of u.sel) if (!B.units[id].alive) u.sel.delete(id);
      if ((u.hudT -= dt) <= 0) { u.hudT = 0.15; this._fwHud(u); }
    }
    // 키보드로 시점 옮기기 · 돌리기 · 기울이기
    if (u.keys.size) { const k = u.keys, h = (a, b) => (k.has(a) || k.has(b) ? 1 : 0), v = mp.d * 0.9 * dt; mp.move((h("ArrowRight", "KeyD") - h("ArrowLeft", "KeyA")) * v, (h("ArrowUp", "KeyW") - h("ArrowDown", "KeyS")) * v); mp.rotate((h("KeyE", "KeyE") - h("KeyQ", "KeyQ")) * dt * 1.4, (h("KeyR", "KeyR") - h("KeyV", "KeyV")) * dt * 0.9); }
    mp.frame(dt, rect, innerWidth, innerHeight, B, u.sel);
    if ((u.miniT -= dt) <= 0) { u.miniT = 0.2; const cv = el.querySelector(".fwmini"); if (cv) this._fwMini(B, mp, cv); }
    this.game.draw(mp.scene, mp.camera, u.bloom && u.bloomQ === mp.q ? u.bloom : (u.bloomQ = mp.q, u.bloom = mapBloom(mp.q)), 1);
    return true;
  },
  // 턴 시작 시점의 전투를 저장한다 (이어 하기)
  _fwSave() { const u = this._fw, st = FW.load(); if (!u.B || !st || st.at < 0) return; st.bat = FW.snap(u.B); FW.store(st); },
  // 입력: 끌기 = 옮기기(성계도는 돌리기) · 두 손가락 = 돌리기·확대·기울이기 · 오른쪽 끌기 = 돌리기 · 휠 = 확대 · 눌러서 고르기/명령
  _fwInput() {
    if (this._fwIn) return; this._fwIn = true;
    const pts = new Map(); let moved = 0, pinch = 0, ang = 0, cy = 0, rot = false;
    const on = () => this.screen === "setup" && this.sel.mode === "fleetwar";
    const inHolo = (e) => on() && e.target.closest && e.target.closest(".fwholo") && !e.target.closest("button, .fwbox, .fwmini");
    const isMap = () => !this.root.querySelector(".fwholo.map");
    const view = () => (isMap() ? this._map : this._holo);
    const mini = (e) => { const cv = e.target.closest && e.target.closest(".fwmini"); if (!cv || !this._map) return false; const r = cv.getBoundingClientRect(); this._map.focus(((e.clientX - r.left) / r.width) * (XM + FW.SX) - FW.SX / 2, ((e.clientY - r.top) / r.height) * (ZM + FW.SZ) - FW.SZ / 2); return true; };
    let miniOn = false;
    this.root.addEventListener("pointerdown", (e) => {
      if (on() && this._fw.appr >= 0) { this._holo.skipApproach(); return; }
      if (on() && mini(e)) { miniOn = true; return; }
      if (!inHolo(e) || e.button === 1) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) { moved = 0; rot = e.button === 2; } pinch = 0;
    });
    addEventListener("pointermove", (e) => {
      if (miniOn) { if (!mini(e)) miniOn = false; return; }
      const p = pts.get(e.pointerId);
      if (!p) { const u = this._fw; if (on() && u && this._map && e.pointerType === "mouse") this._map.hover = (u.B ? u.arm >= 0 : u.sel.size) && inHolo(e) ? this._map.pickTile(e.clientX, e.clientY) : -1; return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      const V = view(); if (!V) return;
      if (pts.size >= 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x), my = (a.y + b.y) / 2;
        if (pinch) { V.zoomBy(pinch / Math.max(1, d)); if (isMap()) { let da = an - ang; da = Math.atan2(Math.sin(da), Math.cos(da)); V.rotate(-da, (my - cy) * 0.006); } }
        pinch = d; ang = an; cy = my; moved = 99;
      } else { moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) { if (!isMap()) V.drag(dx, dy); else if (rot) V.rotate(-dx * 0.006, dy * 0.005); else V.pan(dx, dy); } }
    });
    const up = (e) => {
      miniOn = false;
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId); pinch = 0;
      if (!pts.size && moved <= 8 && e.type === "pointerup" && on()) this._fwTap(e.clientX, e.clientY, rot);
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    this.root.addEventListener("wheel", (e) => { if (inHolo(e)) { e.preventDefault(); const V = view(); if (V) V.zoomBy(e.deltaY > 0 ? 1.1 : 0.91); } }, { passive: false });
    this.root.addEventListener("contextmenu", (e) => { if (inHolo(e)) e.preventDefault(); });
    const PAN = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "KeyR", "KeyV"];
    addEventListener("keydown", (e) => {
      const u = this._fw; if (!on() || !u || !this.root.querySelector(".fwholo.bd") || this.root.querySelector(".fwov") || e.target instanceof HTMLInputElement) return;
      if (PAN.includes(e.code)) { u.keys.add(e.code); e.preventDefault(); return; }
      if (e.code === "Equal" || e.code === "NumpadAdd") return void this._map.zoomBy(0.88);
      if (e.code === "Minus" || e.code === "NumpadSubtract") return void this._map.zoomBy(1.14);
      if (e.code === "Digit0" || e.code === "Home") return void this.a_fwview();
      if (!u.B || e.repeat) return;
      if (e.code === "Space") { e.preventDefault(); this.a_fwexec(); }
      else if (/^Digit[1-4]$/.test(e.code)) this.a_fwcard(+e.code.slice(5) - 1);
      else if (e.code === "KeyF") this.a_fwall(); else if (e.code === "KeyG") this.a_fwrally(); else if (e.code === "KeyB") this.a_fwback();
    });
    addEventListener("keyup", (e) => { if (this._fw) this._fw.keys.delete(e.code); });
    addEventListener("blur", () => { if (this._fw) this._fw.keys.clear(); });
  },
  // 타일 이름 한 줄 (못 본 타일은 미확인)
  _fwTile(B, i) { const T = FW.tileType(B.M, i), gone = T.mine && !B.mine[i], h = `고도 ${Math.round(B.M.h[i] * 10)}`; this._fwSay(!B.vis[i] ? "미확인" : gone ? `${FW.TT.open.name} · ${h}` : T.txt === "효과 없음" ? `${T.name} · ${h}` : `${T.name} · ${T.txt} · ${h}`); },
  _fwTap(x, y, moveOnly) {
    const u = this._fw;
    if (this.root.querySelector(".fwholo.map")) { const i = this._holo.pick(x, y); if (i >= 0) { this.game.sound.play("click"); this.a_fwp(i); } return; }
    const mp = this._map, st = FW.load(); if (!mp || !st || st.at < 0) return;
    const tile = mp.pickTile(x, y), B = u.B;
    // 배치: 내 함선을 누르고 시작 구역의 칸을 누른다
    if (!B) {
      const P = u.P; if (!P) return;
      const mine = mp.pickShip(x, y, P.units, 0);
      if (mine >= 0 && !(u.sel.size && tile >= 0 && !u.sel.has(mine) && P.units[mine].ti !== tile && moveOnly)) { this.game.sound.play("click"); const had = u.sel.has(mine); u.sel.clear(); if (!had) u.sel.add(mine); mp.hover = -1; return; }
      if (u.sel.size && tile >= 0) { if (this._fwSay(FW.place(P, [...u.sel][0], tile))) { this.game.sound.play("click"); st.dep = FW.deployed(P); FW.store(st); u.sel.clear(); mp.hover = -1; } return; }
      if (tile >= 0) this._fwTile(P, tile);
      return;
    }
    if (B.over) return;
    const cmd = B.phase === "cmd";
    // 지점 카드를 고른 채: 타일에 쓴다
    if (u.arm >= 0) { if (tile < 0) return; const i = u.arm; u.arm = -1; mp.hover = -1; if (this._fwSay(FW.playCard(B, i, tile))) this.game.sound.play("click"); this._fwHud(u); return; }
    // 내 함선을 누르면 고르기/빼기 · 고른 채 보이는 적을 누르면 공격 · 타일을 누르면 이동 (명령 단계에만)
    const dm = {}, df = {}, mine = moveOnly ? -1 : mp.pickShip(x, y, B.units, 0, dm), foe = u.sel.size ? mp.pickShip(x, y, B.units, 1, df) : -1;
    if (mine >= 0 && !(foe >= 0 && df.d < dm.d)) { this.game.sound.play("click"); u.sel.has(mine) ? u.sel.delete(mine) : u.sel.add(mine); return this._fwHud(u); }
    if (u.sel.size && cmd) {
      const to = foe >= 0 ? B.units[foe].ti : tile; if (to < 0) return;
      if (FW.order(B, [...u.sel], to, { foe, am: foe >= 0 })) this.game.sound.play("click"); else this._fwSay("갈 수 없는 곳입니다");
      return;
    }
    if (tile >= 0) this._fwTile(B, tile);
  },
  _fwDo(fn) { const st = this._fwState(); if (!st) return; const ok = this._fwSay(fn(st)); if (ok) FW.store(st); if (ok) this.redraw(); },
  _fwReset() { const u = this._fw; u.sel.clear(); Object.assign(u, { tab: "fleet", B: null, P: null, pKey: "", arm: -1, report: null, confirmNew: false, deck: false, msg: "", appr: -1 }); },

  a_fwdiff(v) { this._fw.diff = v; this.redraw(); },
  a_fwnew() { this._fw.confirmNew = true; this.redraw(); },
  a_fwnewno() { this._fw.confirmNew = false; this.redraw(); },
  a_fwnewyes() { FW.clear(); this._fwReset(); this.redraw(); },
  // 행성을 고른다: 열린 행성이면 접근 연출 → 행성 맵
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
      FW.store(s); Object.assign(u, { tab: "fleet", B: null, arm: -1, fadeIn: true });
      if (this._map) this._map.p = -1;
      this.redraw(); this._map.startIntro();
    });
  },
  a_fwleave() { const u = this._fw; if (u.B) return; this._fwDo((st) => { FW.leave(st); return ""; }); },
  a_fwtab(v) { this._fw.tab = v; this.redraw(); },
  a_fwup(v) { this._fwDo((st) => FW.upgrade(st, v)); },
  a_fwdeck() { this._fw.deck = !this._fw.deck; this.redraw(); },
  a_fwcup(v) { this._fwDo((st) => FW.cardUp(st, v | 0)); },
  a_fwcbuy(v) { this._fwDo((st) => FW.cardBuy(st, v | 0)); },
  a_fwview() { if (this._map) this._map.resetView(); },
  // 전투 시작: 지금 배치 그대로 첫 명령 단계로
  a_fwgo() {
    const u = this._fw, st = this._fwState(); if (!st || st.at < 0 || st.over || u.B) return;
    u.B = FW.newBattle(st); FW.begin(u.B); u.sel.clear(); Object.assign(u, { arm: -1, acc: 0, endT: 0, hudT: 0, handKey: "", deck: false, foeSeen: false, speed: u.speed || 1, ph: "cmd" });
    this._map.reset(); this._fwSave();
    this.redraw();
  },
  // 실행: 이번 턴의 명령대로 한 턴이 흘러간다
  a_fwexec() { const u = this._fw, B = u.B; if (!B || B.over || !FW.execute(B)) return; u.arm = -1; u.acc = 0; u.ph = "run"; this._map.hover = -1; this.game.sound.play("click"); this._fwHud(u); },
  a_fwcard(v) {
    const u = this._fw, B = u.B, i = v | 0; if (!B || B.over) return;
    const di = B.hand[i]; if (di < 0) return;
    const C = FW.CARDS[B.deck[di].k];
    if (B.phase !== "cmd") return;
    if (B.energy < C.cost) return void this._fwSay("에너지가 모자랍니다");
    if (C.pt) { u.arm = u.arm === i ? -1 : i; if (u.arm >= 0) this._fwSay("맵의 지점을 누르세요"); else this._map.hover = -1; }
    else { u.arm = -1; this._fwSay(FW.playCard(B, i)); }
    this._fwHud(u);
  },
  a_fwall() { const u = this._fw, B = u.B; if (!B) return; const L = B.units.filter((x) => x.alive && x.side === 0); if (u.sel.size >= L.length) u.sel.clear(); else for (const x of L) u.sel.add(x.id); this._fwHud(u); },
  // 집결: 모두 주 전함 곁으로 · 후퇴: 고른 함선(없으면 모두)이 시작점으로
  a_fwrally() { const B = this._fw.B; if (!B || B.over || B.phase !== "cmd") return; FW.order(B, B.units.filter((x) => x.alive && x.side === 0 && x.k === "fl").map((x) => x.id), B.bb[0].ti); },
  a_fwback() { const u = this._fw, B = u.B; if (!B || B.over || B.phase !== "cmd") return; FW.retreat(B, u.sel.size ? [...u.sel] : B.units.filter((x) => x.side === 0).map((x) => x.id)); },
  a_fwspeed() { const u = this._fw; u.speed = u.speed > 1 ? 1 : 2; const b = this.root.querySelector('[data-a="fwspeed"]'); if (b) { b.textContent = "×" + u.speed; b.classList.toggle("on", u.speed > 1); } },
  a_fwskip() { const u = this._fw; if (!u.B) return; if (!u.B.over) FW.runToEnd(u.B); this._fwFinish(); },
  // 전투 끝: 정산 · 포인트 · 결과 창
  _fwFinish() {
    const u = this._fw, B = u.B, st = FW.load(); if (!B || !st) { u.B = null; return this.redraw(); }
    u.B = null; u.arm = -1; u.sel.clear();
    const rep = FW.finishBattle(st, B), K = GP.FW_PTS_K[st.diff] || 1;
    rep.pts = Math.round(GP.FW_ROUND_PTS[rep.win ? 1 : 0] * K * (1 + 0.2 * rep.p)) + (rep.took ? Math.round(GP.FW_PLANET_PTS * K * (1 + 0.25 * rep.p)) : 0);
    FW.store(st);
    GP.addPoints(rep.pts, rep.took ? `${FW.PLANETS[rep.p].name} 점령` : "함대전 참전");
    u.report = rep; u.P = null; u.pKey = ""; this._map.reset(); this._map.hover = -1;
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
  // 뒤로: 전투 중엔 고른 카드·함선을 먼저 풀고, 행성 맵 준비 화면에서는 성계도로
  P.a_back = function (...a) {
    if (this.screen === "setup" && this.sel.mode === "fleetwar" && this.game.state !== "pause") {
      const u = this._fw, st = FW.load();
      if (u && u.B && (u.arm >= 0 || u.sel.size)) { if (u.arm >= 0) { u.arm = -1; this._map.hover = -1; } else u.sel.clear(); this._fwHud(u); return; }
      if (u && u.B) return back.apply(this, a);   // 전투는 그대로 둔 채 메뉴로 (돌아오면 이어서)
      if (u && u.appr >= 0) return; if (st && st.at >= 0 && !st.over) return this.a_fwleave();
    }
    return back.apply(this, a);
  };
}
