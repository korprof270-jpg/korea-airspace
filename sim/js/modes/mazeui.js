// 미로찾기 메뉴: ui.js 의 UI 클래스에 화면·동작을 덧붙인다 (installMazeUI). ui.js 쪽은 미션 목록의 카드 하나와 이 설치 호출만 둔다
//  설정 화면(sel.mode === "maze"): 역할(탈출 · 추격) → 단계 12칸(잠김·별) + 고른 단계의 미로 그림(점이 깔린 평면도) → 시작
//  결과 화면: 이긴 단계면 '다음 단계', 늘 '단계 목록으로'
import { TILES } from "../menutiles.js";
import { MAZE_N, ROLES, STAGES, mazeStars, mazeBest, mazeUnlocked, mazeSvg, layoutOf } from "./mazelevels.js";

if (!TILES.maze) TILES.maze = TILES.survival;   // 미션 목록 카드 그림: 전용 타일이 없어 실내(격납고) 그림을 같이 쓴다

const starStr = (n) => "★".repeat(n) + `<i>${"★".repeat(3 - n)}</i>`;
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const C = "#5ad1ff";
const role = (s) => (ROLES[s.mazeRole] ? s.mazeRole : "esc");

const T = {
  s_maze() {
    const s = this.sel, r = (s.mazeRole = role(s)), list = STAGES[r];
    let maxOpen = 1;
    while (maxOpen < MAZE_N && mazeUnlocked(r, maxOpen + 1)) maxOpen++;
    const key = `mazeLv_${r}`, n = Math.max(1, Math.min(maxOpen, s[key] | 0 || maxOpen)); s[key] = n;
    const { S, dots } = layoutOf(r, n), best = mazeBest(r, n);
    const cells = list.map((_, i) => {
      const k = i + 1, open = mazeUnlocked(r, k), st = mazeStars(r, k);
      return `<button class="mlv ${k === n ? "on" : ""} ${open ? "" : "lock"}" data-a="mazelv" data-v="${k}" ${open ? "" : "disabled"} aria-label="${k}단계${open ? "" : " (잠김)"}"><b>${open ? k : "🔒"}</b><span class="stars">${starStr(st)}</span></button>`;
    }).join("");
    const chips = (r === "esc" ? [["점", dots.length], ["추격자", S.foes], ["목숨", S.lives]] : [["점", dots.length], ["탈출자", S.foes], ["시간", fmt(S.time)]])
      .map(([a, b]) => `<span><i>${a}</i><b>${b}</b></span>`).join("");
    return `<div class="screen split mazescr" style="--c:${C}">
      <style>
        .mazescr .mgrid{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-top:12px}
        .mazescr .mlv{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:58px;border-radius:10px;border:2px solid #0b0f1a;background:rgba(14,20,36,.88);color:#fff;cursor:pointer;box-shadow:0 3px 0 #0b0f1a}
        .mazescr .mlv b{font-size:20px;line-height:1} .mazescr .mlv .stars{font-size:11px}
        .mazescr .mlv.on{border-color:var(--c);box-shadow:0 3px 0 #0b0f1a,inset 0 0 0 1px var(--c);background:color-mix(in srgb,var(--c) 20%,rgba(14,20,36,.9))}
        .mazescr .mlv.lock{opacity:.45;cursor:not-allowed}
        .mazescr .minfo{display:flex;align-items:center;gap:14px;margin-top:12px;padding:10px 12px;border:2px solid #0b0f1a;border-radius:12px;background:rgba(14,20,36,.88)}
        .mazescr .mzmap{height:104px;width:auto;max-width:176px;flex:none}
        .mazescr .mgo{margin-left:auto;flex:none;min-height:48px;padding:0 22px;font-size:17px;background:linear-gradient(135deg,color-mix(in srgb,var(--c) 80%,#fff),var(--c))}
        .mazescr .mchips{display:flex;flex-wrap:wrap;gap:8px 16px;font-size:14px}
        .mazescr .mchips span{display:flex;gap:6px;align-items:baseline} .mazescr .mchips i{font-style:normal;color:#9fb0c6} .mazescr .mchips b{font-size:17px}
        .mazescr .mchips .bt{color:#ffd24a}
        .mazescr .seg button{min-height:44px;min-width:96px}
        @media (max-height:500px){.mazescr .mlv{min-height:48px}.mazescr .mzmap{height:84px;max-width:150px}.mazescr .mgrid{gap:6px;margin-top:8px}.mazescr .minfo{margin-top:8px;padding:6px 10px}}
      </style>
      <div class="pane" data-scroll>
        <div class="head"><button class="back" data-a="back">← 뒤로</button><h2><span class="en">MAZE</span>미로찾기</h2></div>
        ${this.seg("mazeRole", Object.entries(ROLES).map(([k, v]) => [k, v.name]), r, "mazerole")}
        <div class="mgrid">${cells}</div>
        <div class="minfo">${mazeSvg(r, n, C)}<div class="mchips"><span><b>${n}단계</b></span>${chips}${best ? `<span class="bt"><i>최고</i><b>${fmt(best)}</b></span>` : ""}</div><button class="primary mgo" data-a="start">시작 <span aria-hidden="true">→</span></button></div>
      </div>
      <div class="rcol"><div class="stage" data-stage></div></div>
    </div>`;
  },
  a_mazerole(v) { if (!ROLES[v]) return; this.sel.mazeRole = v; this._persist(); this.redraw(); },
  a_mazelv(v) {
    const r = role(this.sel), k = Math.max(1, Math.min(MAZE_N, v | 0));
    if (!mazeUnlocked(r, k)) return;
    this.sel[`mazeLv_${r}`] = k; this._persist(); this.redraw();
  },
  _mazeCfg(r, n) { return { mode: "maze", map: `maze${n}`, mazeRole: r, mazeLevel: n, difficulty: "normal" }; },
  _mazeStart() {
    const r = role(this.sel), n = this.sel[`mazeLv_${r}`] | 0 || 1;
    if (!mazeUnlocked(r, n)) return;
    this.game.startSession(this._mazeCfg(r, n));
  },
  a_mazenext(v) {
    const last = this.game.lastCfg || {}, r = ROLES[last.mazeRole] ? last.mazeRole : "esc", k = Math.max(1, Math.min(MAZE_N, v | 0));
    if (!mazeUnlocked(r, k)) return;
    Object.assign(this.sel, { mode: "maze", mazeRole: r, [`mazeLv_${r}`]: k }); this._persist();
    this.game.startSession(this._mazeCfg(r, k));
  },
  a_mazemenu() {
    const last = this.game.lastCfg || {};
    Object.assign(this.sel, { mode: "maze", mazeRole: ROLES[last.mazeRole] ? last.mazeRole : role(this.sel) }); this._persist();
    this._group = "mission";
    this.game.quit(); this.show("setup");
  },
};

export function installMazeUI(UI) {
  Object.assign(UI.prototype, T);
  const P = UI.prototype, setup = P.s_setup, start = P.a_start, result = P.s_result, sub = P.a_sub;
  P.s_setup = function (...a) { return this.sel.mode === "maze" ? this.s_maze() : setup.apply(this, a); };
  P.a_start = function (...a) { return this.sel.mode === "maze" ? this._mazeStart() : start.apply(this, a); };
  P.a_sub = function (v, ...a) { if (v === "maze") this._group = "mission"; return sub.call(this, v, ...a); };   // 뒤로 = 미션 목록
  P.s_result = function (r, ...a) {
    const html = result.call(this, r, ...a);
    if (!r || !r.maze) return html;
    const t = r.maze, btn = (t.next ? `<button class="primary" data-a="mazenext" data-v="${t.next}">다음 단계 →</button>` : "") + `<button data-a="mazemenu">단계 목록으로</button>`;
    const out = t.next ? html.replace('class="primary" data-a="restart"', 'class="" data-a="restart"') : html;
    return out.replace('<div class="list">', `<div class="list">${btn}`);
  };
}
