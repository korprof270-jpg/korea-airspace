// 드론 태그 메뉴: ui.js 의 UI 클래스에 화면·동작을 덧붙인다 (installTagUI). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  설정 화면(sel.mode === "tag"): ① 방식(팀 코인 쟁탈 / 팩맨식 코인 수집) ② 15단계 격자(잠김·열림·별·최고 점수) ③ 단계 정보·옵션 → 비행 시작
//  결과 화면: 이긴 단계면 '다음 단계' 버튼, 늘 '단계 목록으로' 버튼
import { settings, FLIGHT_MODES, FLIGHT_MODE_INFO, DRONE_CLASSES } from "../config.js";
import { MAPS } from "../maps/index.js";
import { CAMERA_NAMES } from "../player.js";
import { RANKS } from "../ranks.js";
import { VAR, TAG_N, CHASER, STYLE_NAME, tagStars, tagBest, tagUnlocked } from "./taglevels.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const starStr = (n) => "★".repeat(n) + `<i>${"★".repeat(3 - n)}</i>`;
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
const C = "#ffc23a";

const RULES = {
  team: "5대5 팀전(나 + AI 아군 4기 대 AI 적 5기, 무기 사용 가능). 코인을 먹으면 '운반 중'이 되고, 아군 기지(파란 빛 기둥 착륙장) 위로 돌아오면 팀 점수로 입금됩니다. 운반 중에 격추되면 코인이 그 자리에 떨어져 누구나 주울 수 있습니다. 45초마다 큰 코인(10점)이 다툼 지점에 나타납니다. 시간이 끝났을 때 필요한 점수 차보다 더 앞서면 승리 · 별: 승리 / +6점 차 / +15점 차.",
  pac: "무기 없이 혼자. 구역에 깔린 코인을 모두 먹으면 단계 완료. 추격 드론에게 닿으면 목숨 하나를 잃습니다. 역습 코어(하늘색 결정)를 먹으면 잠깐 추격 드론이 파랗게 질려 달아나고, 들이받으면 격파됩니다(잠시 뒤 제 집에서 다시 나옴). 벽에 부서지면 목숨은 그대로 마지막 안전한 자리에서 다시. 별: 완료 / 기준 시간 안 / 기준 시간 안 + 목숨 그대로.",
};

const T = {
  s_tag() {
    const s = this.sel, v = VAR[s.tagVar] ? s.tagVar : (s.tagVar = "team"), V = VAR[v], list = V.list;
    let maxOpen = 1;
    while (maxOpen < TAG_N && tagUnlocked(v, maxOpen + 1)) maxOpen++;
    const key = `tagLv_${v}`, n = Math.max(1, Math.min(maxOpen, s[key] | 0 || maxOpen)); s[key] = n;
    const L = list[n - 1], mp = MAPS[L.map] || { name: L.map };
    const vcard = (id) => { const X = VAR[id], done = X.list.filter((_, i) => tagStars(id, i + 1) >= 1).length, st = X.list.reduce((q, _, i) => q + tagStars(id, i + 1), 0);
      return `<button class="card ${v === id ? "sel" : ""}" data-a="tagvar" data-v="${id}"><div class="ic">${X.icon}</div><div class="tag">${done} / ${TAG_N} 통과 · ★${st}</div><div class="nm">${X.name}</div><div class="ds">${id === "team" ? "5대5 팀전 · AI 아군 4기 · 무기 사용 · 운반·입금·떨어뜨리기 · 큰 코인" : "혼자 · 무기 없음 · 추격 드론 피하기 · 역습 코어 · 목숨"}</div></button>`; };
    const cells = list.map((x, i) => {
      const k = i + 1, open = tagUnlocked(v, k), st = tagStars(v, k), best = tagBest(v, k);
      return `<button class="tlv ${k === n ? "on" : ""} ${open ? "" : "lock"} ${st ? "done" : ""}" data-a="taglv" data-v="${k}" ${open ? "" : "disabled"} aria-label="${k}단계 ${esc(x.name)}${open ? "" : " (잠김)"}">
        <b>${open ? k : "🔒"}</b><span class="tn">${esc(x.name)}</span><span class="stars">${starStr(st)}</span>${best ? `<em>${best}</em>` : ""}</button>`;
    }).join("");
    let info;
    if (v === "team") {
      const grunts = 5 - L.aces - L.jets;
      info = [["맵", mp.name], ["제한 시간", fmt(L.time)], ["승리 조건", L.margin ? `${L.margin}점 차 초과` : "점수 앞서기"], ["적 편대", `에이스 ${L.aces} · 전투기 ${L.jets} · 일반 ${grunts} (기준 ${RANKS[L.rank]})`],
        ["적 성향", `${L.bankAt}개 들면 입금 · 사냥꾼 ${Math.round(5 * L.hunt)}기`], ["코인", `${L.coins}개 · 다툼 지점 ${L.hot}곳 · ${STYLE_NAME[L.style]}`]];
    } else {
      const cnt = {}; for (const c of L.chasers) cnt[c] = (cnt[c] || 0) + 1;
      info = [["맵", mp.name], ["코인", `${L.coins}개 · ${STYLE_NAME[L.style]}`], ["추격 드론", Object.entries(cnt).map(([k, m]) => `<i style="color:${CHASER[k].css};font-style:normal">${CHASER[k].name}</i>${m > 1 ? `×${m}` : ""}`).join(" · ") + ` · ${L.speed}m/s`],
        ["역습 코어", `${L.cores}개 · ${L.coreT}초`], ["목숨", "◆".repeat(L.lives)], ["시간", `기준 ${fmt(L.par)} · 제한 ${fmt(L.limit)}${L.rage ? " · 막바지에 추격 드론이 사나워짐" : ""}`]];
    }
    const best = tagBest(v, n);
    const infoHtml = `<div class="tinfo"><div class="tt"><b>${n}단계 · ${esc(L.name)}</b><span class="stars">${starStr(tagStars(v, n))}</span>${best ? `<small>최고 ${best}점</small>` : ""}</div>${info.map(([a, b]) => `<div class="tr"><span>${a}</span><b>${b.includes("<i") ? b : esc(b)}</b></div>`).join("")}</div>`;
    let opts = `<p class="hint2">${RULES[v]}${v === "pac" ? `<br>추격 드론 — ${Object.values(CHASER).map((c) => `<i style="color:${c.css};font-style:normal">${c.name}</i>: ${c.desc}`).join(" · ")}` : ""}</p>`;
    opts += `<div class="opt"><label>비행 모드</label>${this.seg("flightMode", FLIGHT_MODES.map((k) => [k, FLIGHT_MODE_INFO[k].label]), settings.flightMode, "set")}</div>`;
    opts += `<div class="opt"><label>시점</label>${this.seg("camera", Object.entries(CAMERA_NAMES), settings.camera, "set")}</div>`;
    opts += `<div class="opt"><label>기체</label><button class="ghost" data-a="go" data-v="hangar">🛠 ${esc(DRONE_CLASSES[settings.drone.cls].name)} — 정비소에서 바꾸기</button></div>`;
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
        <div class="head"><button class="back" data-a="back">← 뒤로</button><h2><span class="en">DRONE TAG</span>드론 태그</h2></div>
        ${this._step(1, "방식", V.name, `<div class="grid wide">${vcard("team")}${vcard("pac")}</div>`)}
        ${this._step(2, "단계 (앞 단계를 이기면 열림)", `${n}단계`, `<div class="tgrid">${cells}</div>${infoHtml}`)}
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
    this._group = "game";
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
