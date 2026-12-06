// 함대전 메뉴: 성계도 화면 (ui.js 의 UI 클래스에 덧붙인다 — installFleetWar). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  · 설정 화면(sel.mode === "fleetwar") = 성계도. 행성을 눌러 고르고, 이어진 행성을 누르면 이동(전체 · 절반). '턴 종료'로 진행
//  · 내가 낀 전투가 생기면 창이 뜬다: 출격(실시간 전투, modes/fleetwar.js) 또는 자동 전투
//  · 전투 결과 화면에는 '성계도로' 단추를 넣는다. 진행은 fleetwarcore.js 가 records 에 저장한다 (이어 하기)
import * as FW from "./fleetwarcore.js";
import * as GP from "./garage.js";
import { battleCfg } from "./modes/fleetwar.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const SIDE = ["#4aa8ff", "#ff5a4a", "#b58cff"], SNAME = ["연합", "기계 함대", "에일 수비대"];
const W = 1000, H = 500;
const px = (p) => [70 + p.x * (W - 140), 46 + p.y * (H - 110)];
const comp = (f) => FW.KEYS.filter((k) => f[k]).map((k) => `<span class="fk"><i class="k-${k}"></i>${f[k]}</span>`).join("") || `<span class="fk none">–</span>`;
const compTxt = (f) => FW.KEYS.filter((k) => f[k]).map((k) => `${FW.CLS[k].name} ${f[k]}`).join(" · ") || "없음";

const CSS = `
.fwscr{background:radial-gradient(120% 90% at 50% 40%,#0c1630 0%,#060a16 70%,#03050c 100%);color:#e8f0ff;overflow:hidden!important}
.fwscr .fwh{display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top) + 6px) calc(env(safe-area-inset-right) + 12px) 4px calc(env(safe-area-inset-left) + 12px);flex:none}
.fwscr .fwh h2{margin:0;font-size:18px;font-weight:900}
.fwscr .fwh .tg{font-size:13px;font-weight:800;color:#9fb0c6;padding:4px 9px;border-radius:8px;background:rgba(255,255,255,.07)}
.fwscr .fwh .tg b{color:#fff}
.fwscr .fwh .sp{flex:1}
.fwscr button{font:inherit;cursor:pointer}
.fwscr .bk,.fwscr .gh{min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:2px solid #0b0f1a;background:rgba(20,30,54,.9);color:#e8f0ff;font-weight:800;font-size:13px}
.fwscr .fwb{flex:1;min-height:0;display:flex;gap:8px;padding:0 calc(env(safe-area-inset-right) + 10px) calc(env(safe-area-inset-bottom) + 8px) calc(env(safe-area-inset-left) + 10px)}
.fwscr .fwmap{flex:1;min-width:0;position:relative}
.fwscr .fwmap svg{width:100%;height:100%;display:block;touch-action:manipulation}
.fwscr .fwside{flex:none;width:228px;display:flex;flex-direction:column;gap:6px;min-height:0}
.fwscr .fwcard{border:2px solid #0b0f1a;border-radius:12px;background:rgba(14,20,36,.9);padding:9px 10px;overflow-y:auto;flex:1;min-height:0}
.fwscr .fwcard h3{margin:0 0 2px;font-size:17px;display:flex;align-items:center;gap:7px}
.fwscr .fwcard h3 small{font-size:11.5px;font-weight:800;padding:2px 7px;border-radius:6px;background:rgba(255,255,255,.1);color:#cfe0f5}
.fwscr .fwcard .ow{font-size:12px;font-weight:800;margin-bottom:6px}
.fwscr .fwcard .row{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;padding:4px 0;border-top:1px solid rgba(255,255,255,.07)}
.fwscr .fwcard .row span{color:#9fb0c6;flex:none}.fwscr .fwcard .row b{text-align:right}
.fwscr .fwcard .hint{font-size:12px;color:#9fb0c6;margin-top:6px}
.fwscr .fwcard .ord{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12.5px;font-weight:700;margin-top:5px;padding:3px 3px 3px 8px;border-radius:8px;background:rgba(74,168,255,.14)}
.fwscr .fwcard .ord button{min-width:40px;min-height:40px;border:0;background:none;color:#ff9a8a;font-size:17px;font-weight:900}
.fwscr .fwcard .log{font-size:12px;color:#cfe0f5;padding:2px 0}
.fwscr .mv{display:flex;gap:6px;margin-top:8px}
.fwscr .mv button{flex:1;min-height:44px;border-radius:10px;border:2px solid #0b0f1a;background:#1d4f86;color:#fff;font-weight:900;font-size:14px}
.fwscr .mv button.x{flex:none;width:52px;background:rgba(40,50,74,.9);color:#cfd8e8}
.fwscr .end{min-height:48px;border-radius:12px;border:2px solid #0b0f1a;background:#35c46a;color:#04140a;font-weight:900;font-size:16px;box-shadow:0 3px 0 #0b0f1a;flex:none}
.fwscr .end:disabled{opacity:.4}
.fwscr .fk{display:inline-flex;align-items:center;gap:3px;margin-left:7px;font-weight:800}
.fwscr .fk i{display:inline-block;background:currentColor;clip-path:polygon(0 50%,30% 0,100% 20%,100% 80%,30% 100%)}
.fwscr .fk .k-bb{width:20px;height:10px}.fwscr .fk .k-cr{width:15px;height:8px}.fwscr .fk .k-cv{width:10px;height:6px}
.fwscr .fwov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.72);z-index:5;padding:10px}
.fwscr .fwbox{width:min(520px,100%);max-height:100%;overflow-y:auto;border:2px solid #0b0f1a;border-radius:14px;background:#0f1830;padding:14px 16px;box-shadow:0 6px 0 #0b0f1a}
.fwscr .fwbox h3{margin:0 0 8px;font-size:20px;text-align:center}
.fwscr .vs{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;margin-bottom:10px}
.fwscr .vs .sd{border-radius:10px;padding:8px 10px;background:rgba(255,255,255,.06);border-left:4px solid var(--sc);font-size:13px}
.fwscr .vs .sd b{display:block;font-size:13px;color:var(--sc);margin-bottom:3px}
.fwscr .vs .sd .pw{font-size:22px;font-weight:900;color:#fff}
.fwscr .vs .sd .cm{font-size:12px;color:#cfe0f5}
.fwscr .vs em{font-style:normal;font-weight:900;color:#7f8da3}
.fwscr .btns{display:flex;gap:8px}
.fwscr .btns button{flex:1;min-height:48px;border-radius:12px;border:2px solid #0b0f1a;font-weight:900;font-size:15px;background:rgba(40,54,84,.95);color:#e8f0ff;box-shadow:0 3px 0 #0b0f1a}
.fwscr .btns button.go{background:#35c46a;color:#04140a}
.fwscr .seg2{display:flex;gap:6px;margin:6px 0 12px}
.fwscr .seg2 button{flex:1;min-height:44px;border-radius:10px;border:2px solid #0b0f1a;background:rgba(40,54,84,.95);color:#cfd8e8;font-weight:800}
.fwscr .seg2 button.on{background:#1d4f86;color:#fff;border-color:#7fd0ff}
.fwscr .fwbox p{margin:0 0 10px;font-size:13px;color:#cfe0f5;text-align:center}
.fwscr svg text{font-family:inherit;pointer-events:none}
.fwscr svg .hit{cursor:pointer}
@media (max-height:430px){.fwscr .fwh h2{font-size:16px}.fwscr .fwside{width:212px}.fwscr .fwcard{padding:7px 9px}.fwscr .end{min-height:44px}}
@media (max-width:620px){.fwscr .fwb{flex-direction:column}.fwscr .fwside{width:auto;flex:none;max-height:46%}}
`;

const T = {
  // 성계 통일 보상은 한 전쟁에 한 번 (어느 길로 끝나든 성계도를 열 때 지급)
  _fwState() { const st = FW.load(); if (st && st.over === "win" && !st.paid) { st.paid = 1; FW.store(st); GP.addPoints(Math.round(GP.FW_WIN_PTS * (GP.FW_PTS_K[st.diff] || 1)), "성계 통일"); } return st; },
  s_fleetwar() {
    const u = (this._fw = this._fw || { sel: null, dst: null, diff: "normal" });
    const st = this._fwState();
    const head = (extra = "") => `<div class="fwh"><button class="bk" data-a="back" aria-label="뒤로">←</button><h2>함대전</h2>${extra}</div>`;
    if (!st) {
      return `<div class="screen fwscr"><style>${CSS}</style>${head()}<div class="fwb"><div class="fwmap">${this._fwMap(FW.newState("normal"), u, true)}
        <div class="fwov"><div class="fwbox"><h3>행성 7개를 모두 차지하라</h3><p>함대를 옮겨 행성을 점령하고, 전투에는 직접 출격할 수 있습니다. 수도를 잃으면 패배합니다.</p>
        <div class="seg2">${FW.DIFFS.map(([k, n]) => `<button data-a="fwdiff" data-v="${k}" class="${u.diff === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <div class="btns"><button class="go" data-a="fwstart">시작</button></div></div></div></div></div></div>`;
    }
    if (u.sel !== null && !st.planets[u.sel]) u.sel = null;
    const P = st.planets, sel = u.sel, busy = !!st.battle || !!st.over;
    let ov = "";
    if (u.confirmNew) {
      ov = `<div class="fwov"><div class="fwbox"><h3>새 전쟁</h3><p>지금 진행을 지우고 처음부터 시작합니다.</p><div class="btns"><button data-a="fwnewno">취소</button><button class="go" data-a="fwnewyes">새로 시작</button></div></div></div>`;
    } else if (u.res) {
      const r = u.res, mineAtk = r.atk === 0, won = mineAtk ? r.win : !r.win;
      ov = `<div class="fwov"><div class="fwbox"><h3>${esc(FW.PLANETS[r.p].name)} ${won ? (mineAtk ? "점령" : "방어 성공") : mineAtk ? "공격 실패" : "함락"}</h3>
        <div class="vs"><div class="sd" style="--sc:${SIDE[0]}"><b>남은 함선</b><div class="cm">${compTxt(mineAtk ? r.ra : r.rd)}</div></div><em>VS</em><div class="sd" style="--sc:${SIDE[mineAtk ? r.def : r.atk]}"><b>남은 함선</b><div class="cm">${compTxt(mineAtk ? r.rd : r.ra)}</div></div></div>
        <div class="btns"><button class="go" data-a="fwok">확인</button></div></div></div>`;
    } else if (st.battle) {
      const b = st.battle, mineAtk = b.atk === 0, mf = mineAtk ? b.af : b.df, tf = mineAtk ? b.df : b.af, ts = mineAtk ? b.def : b.atk;
      const mp = FW.power(mf) + (mineAtk ? 0 : b.plat * FW.PLAT_PW), tp = FW.power(tf) + (mineAtk ? b.plat * FW.PLAT_PW : 0);
      ov = `<div class="fwov"><div class="fwbox"><h3>${esc(FW.PLANETS[b.p].name)} ${mineAtk ? "공격" : "방어"}</h3>
        <div class="vs"><div class="sd" style="--sc:${SIDE[0]}"><b>${SNAME[0]}</b><div class="pw">${mp}</div><div class="cm">${compTxt(mf)}${!mineAtk && b.plat ? ` · 포대 ${b.plat}` : ""}</div></div><em>VS</em>
        <div class="sd" style="--sc:${SIDE[ts]}"><b>${SNAME[ts]}</b><div class="pw">${tp}</div><div class="cm">${compTxt(tf)}${mineAtk && b.plat ? ` · 포대 ${b.plat}` : ""}</div></div></div>
        <div class="btns"><button data-a="fwauto">자동 전투</button><button class="go" data-a="fwfly">출격</button></div></div></div>`;
    } else if (st.over) {
      ov = `<div class="fwov"><div class="fwbox"><h3>${st.over === "win" ? "성계 통일 — 승리" : "수도 함락 — 패배"}</h3>
        <p>${st.turn}턴 · 전투 ${st.stats.battles}회 · 격침 ${st.stats.sunk}척 · 손실 ${st.stats.lost}척</p>
        <div class="btns"><button class="go" data-a="fwnewyes">새 전쟁</button></div></div></div>`;
    }
    // 옆 패널
    let card = "";
    if (sel === null) {
      card = `<h3>성계도</h3>${st.log.length ? st.log.slice(-6).map((l) => `<div class="log">· ${esc(l)}</div>`).join("") : `<div class="hint">우리 행성을 누른 뒤, 이어진 행성을 눌러 함대를 보냅니다.</div>`}`;
    } else {
      const p = P[sel], D = FW.PLANETS[sel], tr = FW.TRAIT[D.trait], av = p.owner === 0 ? FW.avail(st, sel) : null;
      card = `<h3>${esc(D.name)}<small>${tr.name}</small></h3><div class="ow" style="color:${SIDE[p.owner]}">${SNAME[p.owner]}</div>
        <div class="row"><span>함대</span><b>${compTxt(p.g)}</b></div>
        ${tr.plat ? `<div class="row"><span>방어 포대</span><b>${tr.plat}</b></div>` : ""}
        <div class="row"><span>턴마다</span><b>${p.owner === 2 ? "–" : FW.PROD[D.trait]}</b></div>`;
      if (p.owner === 0 && !busy) {
        if (u.dst !== null) card += `<div class="hint"><b style="color:#fff">${esc(D.name)} → ${esc(FW.PLANETS[u.dst].name)}</b></div><div class="mv"><button data-a="fwmove" data-v="1">전체</button><button data-a="fwmove" data-v="0.5">절반</button><button class="x" data-a="fwmove" data-v="0" aria-label="취소">✕</button></div>`;
        else if (FW.count(av)) card += `<div class="hint">보낼 곳을 누르세요 · 남은 함선 ${FW.count(av)}</div>`;
        for (const o of st.orders) if (o.from === sel) card += `<div class="ord"><span>→ ${esc(FW.PLANETS[o.to].name)} · ${FW.count(o.f)}척</span><button data-a="fwcancel" data-v="${o.to}" aria-label="명령 취소">✕</button></div>`;
      }
    }
    const tags = `<span class="tg"><b>${st.turn}</b>턴</span><span class="tg">행성 <b>${FW.owned(st, 0)}</b> / 7</span><span class="sp"></span><button class="gh" data-a="fwnew">새 전쟁</button>`;
    return `<div class="screen fwscr"><style>${CSS}</style>${head(tags)}
      <div class="fwb"><div class="fwmap">${this._fwMap(st, u, false)}${ov}</div>
      <div class="fwside"><div class="fwcard">${card}</div><button class="end" data-a="fwend" ${busy ? "disabled" : ""}>턴 종료</button></div></div></div>`;
  },

  // 성계도 그림 (SVG): 항로 · 이동 명령 화살표 · 행성(주인 색 고리, 함선 수)
  _fwMap(st, u, dim) {
    const P = st.planets, sel = u.sel, nb = sel !== null && P[sel].owner === 0 && !st.battle && !st.over ? FW.neighbors(sel) : [];
    let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="성계도"${dim ? ' style="opacity:.35"' : ""}><defs>`;
    FW.PLANETS.forEach((D, i) => { s += `<radialGradient id="fwg${i}" cx="35%" cy="32%" r="75%"><stop offset="0" stop-color="hsl(${D.hue} 70% 72%)"/><stop offset="0.55" stop-color="hsl(${D.hue} 55% 42%)"/><stop offset="1" stop-color="hsl(${D.hue} 60% 14%)"/></radialGradient>`; });
    s += `<marker id="fwar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#7fd0ff"/></marker></defs>`;
    // 별 먼지 (고정)
    for (let i = 0; i < 60; i++) { const x = (i * 197.3) % W, y = (i * 113.7 + (i % 7) * 31) % H; s += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${i % 5 ? 0.9 : 1.6}" fill="#9fb8ff" opacity="${i % 3 ? 0.25 : 0.5}"/>`; }
    for (const [a, b] of FW.LANES) {
      const [x1, y1] = px(FW.PLANETS[a]), [x2, y2] = px(FW.PLANETS[b]);
      const hot = sel !== null && (a === sel || b === sel) && nb.length;
      s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${hot ? "#7fd0ff" : "#3a4a6a"}" stroke-width="${hot ? 4 : 3}" stroke-dasharray="${hot ? "" : "2 9"}" stroke-linecap="round" opacity="${hot ? 0.8 : 0.9}"/>`;
    }
    for (const o of st.orders) {
      const [x1, y1] = px(FW.PLANETS[o.from]), [x2, y2] = px(FW.PLANETS[o.to]), d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d;
      const ax = x1 + ux * 58, ay = y1 + uy * 58, bx = x2 - ux * 64, by = y2 - uy * 64, mx = (ax + bx) / 2, my = (ay + by) / 2;
      s += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#7fd0ff" stroke-width="7" marker-end="url(#fwar)" stroke-linecap="round"/><circle cx="${mx}" cy="${my}" r="18" fill="#0f2a4a" stroke="#7fd0ff" stroke-width="2.5"/><text x="${mx}" y="${my + 7}" text-anchor="middle" font-size="20" font-weight="900" fill="#fff">${FW.count(o.f)}</text>`;
    }
    FW.PLANETS.forEach((D, i) => {
      const [x, y] = px(D), p = P[i], c = SIDE[p.owner], r = D.trait === "capital" ? 42 : 35, on = sel === i, tgt = nb.includes(i), n = FW.count(p.g);
      s += `<g>`;
      if (tgt) s += `<circle cx="${x}" cy="${y}" r="${r + 15}" fill="none" stroke="#7fd0ff" stroke-width="2.5" stroke-dasharray="5 6" opacity="0.9"/>`;
      if (on) s += `<circle cx="${x}" cy="${y}" r="${r + 13}" fill="none" stroke="#fff" stroke-width="3"/>`;
      s += `<circle cx="${x}" cy="${y}" r="${r + 6}" fill="none" stroke="${c}" stroke-width="5"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#fwg${i})"/>`;
      s += `<g transform="translate(${x} ${y}) scale(1.3) translate(${-x} ${-y})">`;
      if (D.trait === "fort") s += `<path d="M${x - 11} ${y + 9}v-15h6v5h4v-5h6v5h-4v-5h10v15z" transform="translate(-3 0)" fill="#fff" opacity="0.9"/>`;
      else if (D.trait === "yard") s += `<path d="M${x - 13} ${y + 2}l8 -9h14l4 9l-4 7h-16z" fill="#fff" opacity="0.9"/>`;
      else if (D.trait === "mine") s += `<path d="M${x} ${y - 12}l11 12l-11 12l-11 -12z" fill="#fff" opacity="0.9"/>`;
      else s += `<path d="M${x} ${y - 14}l4 9l10 1l-7.5 7l2.5 10l-9 -5.5l-9 5.5l2.5 -10l-7.5 -7l10 -1z" fill="#fff" opacity="0.92"/>`;
      s += `</g>`;
      s += `<text x="${x}" y="${y + r + 30}" text-anchor="middle" font-size="21" font-weight="900" fill="#e8f0ff" stroke="#03050c" stroke-width="4" paint-order="stroke">${esc(D.name)}</text>`;
      s += `<g transform="translate(${x + r - 2} ${y - r + 2})"><circle r="19" fill="#0b0f1a" stroke="${c}" stroke-width="3"/><text y="7.5" text-anchor="middle" font-size="22" font-weight="900" fill="#fff">${n}</text></g>`;
      s += `<circle class="hit" cx="${x}" cy="${y}" r="${r + 20}" fill="transparent" data-a="fwp" data-v="${i}"/></g>`;
    });
    return s + `</svg>`;
  },

  a_fwdiff(v) { this._fw.diff = v; this.redraw(); },
  a_fwstart() { FW.store(FW.newState(this._fw.diff)); Object.assign(this._fw, { sel: 0, dst: null, res: null, confirmNew: false }); this.redraw(); },
  a_fwnew() { this._fw.confirmNew = true; this.redraw(); },
  a_fwnewno() { this._fw.confirmNew = false; this.redraw(); },
  a_fwnewyes() { FW.clear(); Object.assign(this._fw, { sel: null, dst: null, res: null, confirmNew: false }); this.redraw(); },
  a_fwp(v) {
    const st = this._fwState(), u = this._fw, i = v | 0;
    if (!st || st.battle || st.over) return;
    if (u.sel !== null && u.sel !== i && st.planets[u.sel].owner === 0 && FW.neighbors(u.sel).includes(i) && FW.count(FW.avail(st, u.sel)) + st.orders.filter((o) => o.from === u.sel && o.to === i).length > 0) u.dst = i;
    else { u.sel = u.sel === i && u.dst === null ? null : i; u.dst = null; }
    this.redraw();
  },
  a_fwmove(v) {
    const st = this._fwState(), u = this._fw, part = +v;
    if (st && u.sel !== null && u.dst !== null) { if (part > 0) { FW.order(st, u.sel, u.dst, part); FW.store(st); } else u.sel = u.dst; }   // ✕ = 보내지 않고 그 행성을 본다
    u.dst = null; this.redraw();
  },
  a_fwcancel(v) { const st = this._fwState(); if (st && this._fw.sel !== null) { FW.cancel(st, this._fw.sel, v | 0); FW.store(st); } this.redraw(); },
  a_fwend() { const st = this._fwState(); if (!st) return; this._fw.dst = null; this._fw.sel = null; FW.endTurn(st); this.redraw(); },
  a_fwauto() {
    const st = this._fwState(); if (!st || !st.battle) return;
    const r = (this._fw.res = FW.resolve(st)), mineWin = r && (r.atk === 0 ? r.win : !r.win);
    if (r) GP.addPoints(Math.round(GP.FW_AUTO_PTS[mineWin ? 1 : 0] * (GP.FW_PTS_K[st.diff] || 1)), "자동 전투");   // 직접 출격보다 적게
    this.redraw();
  },
  a_fwok() { this._fw.res = null; this.redraw(); },
  a_fwfly() {
    const st = this._fwState(); if (!st || !st.battle) return;
    this.game.startSession({ mode: "fleetwar", map: "fw_space", fw: battleCfg(st), difficulty: st.diff });
  },
  a_fwmap() {
    this.sel.mode = "fleetwar"; this._persist(); this._group = "mission";
    if (this._fw) Object.assign(this._fw, { sel: null, dst: null, res: null });
    this.game.quit(); this.show("setup");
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
