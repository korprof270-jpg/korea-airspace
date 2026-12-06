// 드론 태그 메뉴: ui.js 의 UI 클래스에 화면·동작을 덧붙인다 (installTagUI). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  설정 화면(sel.mode === "tag"): ① 15단계 격자(잠김·열림·별·최고 점수) ② 맵 ③ 규칙·옵션 → 비행 시작
//  결과 화면: 이긴 단계면 '다음 단계' 버튼, 늘 '단계 목록으로' 버튼
import { settings, FLIGHT_MODES, FLIGHT_MODE_INFO, DRONE_CLASSES } from "../config.js";
import { MAPS } from "../maps/index.js";
import { CAMERA_NAMES } from "../player.js";
import { RANKS } from "../ranks.js";
import { VAR, TAG_N, TAC_NAME, tagStars, tagBest, tagUnlocked } from "./taglevels.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const starStr = (n) => "★".repeat(n) + `<i>${"★".repeat(3 - n)}</i>`;
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
const C = "#ffc23a";

const RULE = "링 안에 머물러 점령하세요. 점령한 링마다 초당 1점 — 먼저 목표 점수에 닿는 팀이 이깁니다.";
const LEGEND = "링 색: 흰색 = 주인 없음 · 파랑 = 우리 · 빨강 = 적 · 호가 차오르는 중 · 호박색 = 양쪽이 겨루는 중";

const T = {
  s_tag() {
    const s = this.sel, v = (s.tagVar = "team"), V = VAR[v], list = V.list;
    let maxOpen = 1;
    while (maxOpen < TAG_N && tagUnlocked(v, maxOpen + 1)) maxOpen++;
    const key = `tagLv_${v}`, n = Math.max(1, Math.min(maxOpen, s[key] | 0 || maxOpen)); s[key] = n;
    const L = list[n - 1], mp = MAPS[L.map] || { name: L.map };
    this.game.thumbs.want("map", [...new Set(list.map((x) => x.map))]);
    const cells = list.map((x, i) => {
      const k = i + 1, open = tagUnlocked(v, k), st = tagStars(v, k), best = tagBest(v, k);
      return `<button class="tlv ${k === n ? "on" : ""} ${open ? "" : "lock"} ${st ? "done" : ""}" data-a="taglv" data-v="${k}" ${open ? "" : "disabled"} aria-label="${k}단계 ${esc(x.name)}${open ? "" : " (잠김)"}">
        <b>${open ? k : "🔒"}</b><span class="tn">${esc(x.name)}</span><span class="stars">${starStr(st)}</span>${best ? `<em>${best}</em>` : ""}</button>`;
    }).join("");
    const tacs = L.tac.map((k) => TAC_NAME[k]).join(" · ");
    const info = [["맵", mp.name], ["편", `나 + AI 3 대 적 ${L.foes}${L.aces || L.jets ? ` (에이스 ${L.aces}${L.jets ? ` · 전투기 ${L.jets}` : ""})` : ""}`], ["목표 · 시간", `${L.target}점 · ${fmt(L.time)}`],
      ["링", `반지름 ${L.R}m · 한 기 점령 ${L.cap}초${L.mv ? ` · 가운데 링이 ${L.mv}초마다 이동` : ""}`], ["적 작전", `${tacs}${L.focus ? " · 집중 사격" : ""}`]];
    const best = tagBest(v, n);
    const infoHtml = `<div class="tinfo"><div class="tt"><b>${n}단계 · ${esc(L.name)}</b><span class="stars">${starStr(tagStars(v, n))}</span>${best ? `<small>최고 ${best}점</small>` : ""}</div>${info.map(([a, b]) => `<div class="tr"><span>${a}</span><b>${esc(b)}</b></div>`).join("")}</div>`;
    let opts = `<p class="hint2">${RULE}<br>${LEGEND}<br>별: 승리 · 목표의 25% 이상 앞섬 · 50% 이상 앞섬</p>`;
    opts += `<div class="opt"><label>비행 모드</label>${this.seg("flightMode", FLIGHT_MODES.map((k) => [k, FLIGHT_MODE_INFO[k].label]), settings.flightMode, "set")}</div>`;
    opts += `<div class="opt"><label>시점</label>${this.seg("camera", Object.entries(CAMERA_NAMES), settings.camera, "set")}</div>`;
    opts += `<div class="opt"><label>기체</label><button class="ghost" data-a="go" data-v="hangar">🛠 ${esc(DRONE_CLASSES[settings.drone.cls].name)} — 정비소에서 바꾸기</button></div>`;
    const thumb = `<div class="grid wide"><div class="card sel">${this._thumb("map", L.map)}<div class="nm">${esc(mp.name)}</div><div class="ds">${esc(mp.desc || "")}</div></div></div>`;
    return `<div class="screen split tagscr" style="--c:${C}">
      <style>
        .tagscr .tgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
        .tagscr .tlv{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:74px;padding:8px 9px;border-radius:10px;border:2px solid #0b0f1a;background:rgba(14,20,36,.88);color:#fff;text-align:left;cursor:pointer;box-shadow:0 3px 0 #0b0f1a}
        .tagscr .tlv b{font-size:20px;line-height:1}
        .tagscr .tlv .tn{font-size:11.5px;color:#c8d3e2;line-height:1.25;font-weight:700}
        .tagscr .tlv .stars{font-size:12px}
        .tagscr .tlv em{position:absolute;top:7px;right:8px;font-size:10.5px;font-style:normal;color:#ffd24a;font-weight:700}
        .tagscr .tlv.done{background:color-mix(in srgb,var(--c) 10%,rgba(14,20,36,.9))}
        .tagscr .tlv.on{border-color:var(--c);box-shadow:0 3px 0 #0b0f1a,inset 0 0 0 1px var(--c);background:color-mix(in srgb,var(--c) 20%,rgba(14,20,36,.9))}
        .tagscr .tlv.lock{opacity:.45;cursor:not-allowed}
        .tagscr .tinfo{border:2px solid #0b0f1a;border-radius:12px;background:rgba(14,20,36,.88);padding:10px 12px;margin-top:10px}
        .tagscr .tinfo .tt{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}
        .tagscr .tinfo .tt b{font-size:16px} .tagscr .tinfo .tt small{color:#ffd24a;font-weight:700}
        .tagscr .tinfo .tr{display:flex;justify-content:space-between;gap:12px;font-size:13px;padding:3px 0;border-top:1px solid rgba(255,255,255,.07)}
        .tagscr .tinfo .tr span{color:#9fb0c6;flex:none} .tagscr .tinfo .tr b{text-align:right;font-weight:700}
        @media (max-width:760px),(max-height:500px){.tagscr .tgrid{grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:6px}.tagscr .tlv{min-height:62px;padding:6px 7px}.tagscr .tlv b{font-size:17px}.tagscr .tlv .tn{font-size:10.5px}}
      </style>
      <div class="pane" data-scroll>
        <div class="head"><button class="back" data-a="back">← 뒤로</button><h2><span class="en">DRONE TAG</span>드론 태그 · 링 점령전</h2></div>
        ${this._step(1, "단계 (앞 단계를 이기면 열림)", `${n}단계`, `<div class="tgrid">${cells}</div>${infoHtml}`)}
        ${this._step(2, "맵", mp.name, thumb)}
        ${this._step(3, "규칙 · 옵션", "", opts)}
        <div class="startbar"><span class="sum">${esc(V.short)} ${n}단계 · ${esc(mp.name)} · ${esc(DRONE_CLASSES[settings.drone.cls].name)} · ${FLIGHT_MODE_INFO[settings.flightMode].label}</span>
          <button class="primary" data-a="start">비행 시작 <span aria-hidden="true">→</span></button></div>
      </div>
      <div class="rcol"><div class="stage" data-stage></div></div>
    </div>`;
  },
  a_tagvar(v) { if (!VAR[v]) return; this.sel.tagVar = v; this._persist(); this.redraw(); },
  a_taglv(v) {
    const k = Math.max(1, Math.min(TAG_N, v | 0)), tv = VAR[this.sel.tagVar] ? this.sel.tagVar : "team";
    if (!tagUnlocked(tv, k)) return;
    this.sel[`tagLv_${tv}`] = k; this._persist(); this.redraw();
  },
  _tagCfg(v, n) { return { mode: "dronetag", map: VAR[v].list[n - 1].map, tagVar: v, tagLevel: n, difficulty: "normal" }; },
  _tagStart() {
    const v = VAR[this.sel.tagVar] ? this.sel.tagVar : "team", n = this.sel[`tagLv_${v}`] | 0 || 1;
    if (!tagUnlocked(v, n)) return;
    this.game.startSession(this._tagCfg(v, n));
  },
  a_tagnext(v) {
    const last = this.game.lastCfg || {}, tv = VAR[last.tagVar] ? last.tagVar : "team", k = Math.max(1, Math.min(TAG_N, v | 0));
    if (!tagUnlocked(tv, k)) return;
    Object.assign(this.sel, { mode: "tag", tagVar: tv, [`tagLv_${tv}`]: k }); this._persist();
    this.game.startSession(this._tagCfg(tv, k));
  },
  a_tagmenu() {
    const last = this.game.lastCfg || {};
    Object.assign(this.sel, { mode: "tag", tagVar: VAR[last.tagVar] ? last.tagVar : this.sel.tagVar }); this._persist();
    this._group = "mission";
    this.game.quit(); this.show("setup");
  },
};

export function installTagUI(UI) {
  Object.assign(UI.prototype, T);
  const P = UI.prototype, setup = P.s_setup, start = P.a_start, result = P.s_result;
  P.s_setup = function (...a) { return this.sel.mode === "tag" ? this.s_tag() : setup.apply(this, a); };
  P.a_start = function (...a) { return this.sel.mode === "tag" ? this._tagStart() : start.apply(this, a); };
  // 결과 화면: 다음 단계 · 단계 목록 버튼을 버튼 줄 맨 앞에 넣는다
  P.s_result = function (r, ...a) {
    const html = result.call(this, r, ...a);
    if (!r || !r.tag) return html;
    const t = r.tag, btn = (t.next ? `<button class="primary" data-a="tagnext" data-v="${t.next}">다음 단계: ${t.next}단계 · ${esc(t.nextName)} →</button>` : "") + `<button data-a="tagmenu">단계 목록으로</button>`;
    const out = t.next ? html.replace('class="primary" data-a="restart"', 'class="" data-a="restart"') : html;
    return out.replace('<div class="list">', `<div class="list">${btn}`);
  };
}
