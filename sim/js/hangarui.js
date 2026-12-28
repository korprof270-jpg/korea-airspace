// 정비소 화면: 왼쪽 3D 기체(드래그로 돌리고 휠·핀치로 확대, 아래에 상세 카드) + 오른쪽 분류 탭 · 아이템 목록/스킬 트리
// ui.js 의 UI 클래스에 메서드를 덧붙인다 (installHangar). 구매·장착·업그레이드는 garage.js, 미리보기는 ui.js 의 _pvApply 를 그대로 쓴다
import { settings, save, DRONE_CLASSES } from "./config.js";
import { FRAMES, CANOPIES, SKINS, LED_MODES, COLOR_PRESETS } from "./dronemodel.js";
import * as GP from "./garage.js";
import { faceCrop } from "./portraits.js";
import { story } from "./story.js";
import { hdEmblem } from "./gfx.js";   // 실사: 파일럿 등급 휘장
import * as SY from "./story.js";
import { toGame, gameRect } from "./rotate.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const P = (n) => `${Math.round(n).toLocaleString()}P`;
const TRAILS = { off: "끄기", "#ffffff": "흰색", "#ff5a1f": "주황", "#21d4fd": "하늘", "#ff2bd6": "분홍", "#3dff7c": "초록", "#ffc46a": "귀환 금빛", "#ff4a4a": "용광로 불씨", "#b98cff": "어미별 보라" };   // 뒤 셋: 돌파 작전 하드 완주 전용
// 분류: [id, 이름, 묶음]
const LOOK = [["frame", "프레임"], ["canopy", "덮개"], ["skin", "스킨"], ["preset", "색 조합"], ["paint", "페인트"], ["led", "LED"], ["trail", "꼬리빛"], ["cls", "기체 등급"]];
const SETS = [["theme", "테마"], ["fx", "무기 효과"]];
const KIND_NAME = { frame: "프레임", canopy: "덮개", skin: "스킨", led: "LED", trail: "꼬리빛", preset: "색 조합", paint: "페인트", theme: "테마", cls: "기체 등급" };
const LOOK_ICON = { frame: "✣", canopy: "🛸", skin: "🎨", preset: "🌈", paint: "🖌", led: "💡", trail: "☄", cls: "✈", theme: "★", fx: "✨", skill: "🌀", quest: "📜", pilot: "✪" };

// 외형 미리보기 조각 (ui.js 의 lookPatch 와 같다)
function patchOf(kind, v) {
  if (kind === "frame") return { frame: v };
  if (kind === "canopy") return { canopy: v };
  if (kind === "skin") return { skin: v };
  if (kind === "led") return { ledMode: v };
  if (kind === "trail") return { trail: v };
  if (kind === "cls") return { cls: v };
  if (kind === "preset") { const { name, desc, ...c } = COLOR_PRESETS[+v] || COLOR_PRESETS[0]; void name; void desc; return c; }
  if (kind === "theme") return { ...(GP.THEMES[v] ? GP.THEMES[v].look : {}) };
  return {};
}
// 능력치 계산용 외형 조각 (등급 보너스가 붙는 키만)
const statLook = (pt) => { const o = {}; for (const k of ["frame", "canopy", "skin", "ledMode", "trail"]) if (pt[k] !== undefined) o[k] = pt[k]; return o; };

// 아이템 이름 (보상 표시에도 쓴다)
export function itemName(kind, v) {
  if (kind.startsWith("part.")) { const Pt = GP.PARTS[kind.slice(5)]; return (Pt && Pt.variants[v] && Pt.variants[v].name) || v; }
  if (kind.startsWith("fx.")) { const F = GP.FX[kind.slice(3)]; return (F && F.items[v] && F.items[v].name) || v; }
  if (kind === "frame") return (FRAMES[v] || {}).name || v;
  if (kind === "canopy") return (CANOPIES[v] || {}).name || v;
  if (kind === "skin") return (SKINS[v] || {}).name || v;
  if (kind === "led") return LED_MODES[v] || v;
  if (kind === "trail") return TRAILS[v] || v;
  if (kind === "preset") return (COLOR_PRESETS[+v] || {}).name || v;
  if (kind === "theme") return (GP.THEMES[v] || {}).name || v;
  if (kind === "cls") return (DRONE_CLASSES[v] || {}).name || v;
  if (kind === "paint") return "커스텀 페인트";
  return v;
}
export const kindName = (kind) => (kind.startsWith("part.") ? (GP.PARTS[kind.slice(5)] || {}).name || "파츠" : kind.startsWith("fx.") ? (GP.FX[kind.slice(3)] || {}).name || "효과" : KIND_NAME[kind] || kind);
const gradeBadge = (g, cls = "") => { const G = GP.GRADES[g]; return G ? `<i class="hg-gb ${cls}" style="--gc:${G.c}">${G.name}</i>` : ""; };
const fmtVal = (k, v) => { const S = GP.STATS[k]; if (!S) return String(v); const n = S.pct ? Math.round(v * 1000) / 10 : Math.round(v * 10) / 10; return `${n > 0 ? "+" : ""}${n}${S.pct ? "%" : S.unit || ""}`; };
const chips = (e) => Object.entries(e || {}).filter(([, n]) => Math.abs(n) > 1e-9).map(([k, n]) => `<i class="${GP.statGood(k, n) ? "up" : "dn"}">${esc(GP.statText(k, n))}</i>`).join("");

// 결과 화면: 임무 보상 카드
export function dropCard(d) {
  if (!d) return "";
  const G = GP.GRADES[d.g] || GP.GRADES[0];
  if (d.kind === "pts") return `<div class="hgdrop" style="--gc:${G.c}"><span class="hgd-ic">ⓟ</span><span class="hgd-tx"><small>${gradeBadge(d.g)}</small><b>+${P(d.pts)}</b></span></div>`;
  const ic = d.kind.startsWith("part.") ? GP.PARTS[d.kind.slice(5)].icon : LOOK_ICON[d.kind] || "★";
  if (d.dup) return `<div class="hgdrop g${d.g}" style="--gc:${G.c}"><span class="hgd-ic">${ic}</span><span class="hgd-tx"><small>${gradeBadge(d.g)}</small><b>${esc(itemName(d.kind, d.v))}</b><em>${d.max ? `ⓟ +${Math.round(d.pts).toLocaleString()}` : "강화 재료 ×1"}</em></span></div>`;
  const b = GP.gradeBonus(d.kind, d.v);
  return `<div class="hgdrop g${d.g}" style="--gc:${G.c}"><span class="hgd-ic">${ic}</span>
    <span class="hgd-tx"><small>${gradeBadge(d.g)}</small><b>${esc(itemName(d.kind, d.v))}</b><em>${esc(kindName(d.kind))}${Object.keys(b).length ? ` · ${esc(GP.effText(b))}` : ""}</em></span></div>`;
}
// ★ 강화 표시: ★★☆☆☆
const starRow = (st) => `<span class="hg-stars" aria-label="★${st}/${GP.STAR_MAX}">${Array.from({ length: GP.STAR_MAX }, (_, i) => `<i class="${i < st ? "on" : ""}">★</i>`).join("")}</span>`;

// 화면 크기 클래스 (폰을 세로로 들면 rotate.js 가 화면을 돌리고 innerWidth/innerHeight 도 돌린 값을 준다)
const hgSize = () => (innerWidth <= 760 ? "nar" : innerHeight <= 560 ? "lo" : "");

const H = {
  // ── 화면 ──
  s_hangar() {
    this._hgInit();
    const cat = this._hgCat(), body = this._hgBody(cat);
    const nav = (id, label, extra = "") => `<button class="hg-c ${cat === id ? "on" : ""}" data-a="hgcat" data-v="${id}"><span class="ic">${extra.ic || LOOK_ICON[id] || "•"}</span><span class="nm">${label}</span>${extra.r || ""}</button>`;
    const parts = GP.SLOTS.map((s) => { const c = GP.partOf(s), g = GP.gradeOf(`part.${s}`, c.v), G = GP.GRADES[g]; return nav(`part.${s}`, GP.PARTS[s].short, { ic: GP.PARTS[s].icon, r: `<small class="lv" style="--gc:${G.c}">Lv.${c.lv}</small>` }); }).join("");
    const q = GP.quests(), qn = [...q.daily, ...q.weekly].filter((x) => !x.done).length;
    const cls = DRONE_CLASSES[settings.drone.cls] || DRONE_CLASSES.freestyle;
    const msg = this._gmsg ? `<div class="hg-msg ${this._gmsg.bad ? "bad" : ""}" role="status">${esc(this._gmsg.t)}</div>` : "";
    // 왼쪽: 3D 기체 무대(위 성능 막대 · 아래 상세 카드) · 오른쪽: 분류 탭 한 줄 + 목록/스킬 트리
    const det = body.det !== undefined ? `<div class="hg-card ${this._hgDetMin ? "min" : ""}"><button class="hg-dx" data-a="hgdet" aria-label="${this._hgDetMin ? "상세 펼치기" : "상세 접기"}">${this._hgDetMin ? "▴" : "▾"}</button><div class="hg-det">${body.det}</div></div>` : "";
    return `<div class="screen hg ${hgSize()}">
      <header class="hg-top">
        <button class="back" data-a="back">← 뒤로</button>
        <div class="hg-ttl"><span class="en">GARAGE</span><h2>정비소</h2><small>${esc(cls.name)}</small></div>
        <span class="sp"></span>
        <span class="pts">◆ ${P(GP.points())}</span><span class="md" title="훈장 (파츠·스킬 Lv.11~20 강화)">🎖 ${GP.medals()}</span>
      </header>
      <section class="hg-stage ${cat === "skill" ? "sk" : ""}" data-hgstage>
        <div class="hg-view" data-stage><div class="hg-tip">${cat === "skill" ? "스킬 연출 미리보기 · 드래그로 돌리기" : "드래그로 돌리기 · 휠·두 손가락으로 확대"}</div></div>
        ${cat === "skill" ? "" : this._hgRate()}
        ${body.tag || ""}
        ${cat === "skill" ? "" : `<div class="hg-vc"><button class="hg-vb" data-a="hgview" data-v="in" aria-label="확대">＋</button><button class="hg-vb" data-a="hgview" data-v="out" aria-label="축소">－</button><button class="hg-vb" data-a="hgview" data-v="reset" aria-label="시점 초기화">⟲</button></div>`}
        ${det}
      </section>
      <aside class="hg-side ${cat === "skill" ? "sk" : ""}">
        ${msg}
        <nav class="hg-nav" data-scroll-x>
          <div class="hg-g">${LOOK.map(([k, l]) => nav(k, l)).join("")}</div>
          <div class="hg-g">${SETS.map(([k, l]) => nav(k, l)).join("")}</div>
          <div class="hg-g">${parts}</div>
          <div class="hg-g">${nav("pilot", "파일럿", { r: `<small class="lv">Lv.${GP.pilotLv()}</small>` })}${nav("skill", "스킬")}${nav("quest", "퀘스트", { r: qn ? `<small class="nb">${qn}</small>` : "" })}</div>
        </nav>
        <div class="hg-lh"><h3>${esc(body.title)}</h3>${body.sub ? `<small>${body.sub}</small>` : ""}</div>
        <div class="hg-list" data-scroll>${body.list}</div>
      </aside>
    </div>`;
  },

  // 처음 한 번: 3D 무대 드래그·확대, 카드에 올리면 미리보기
  _hgInit() {
    if (this._hgReady) return;
    this._hgReady = true;
    const root = this.root, menu = () => this.game.menu, pts = new Map();
    let pinch = 0;
    // 상세 카드 위에서는 끌기·휠이 카드 스크롤이 되도록 무대 조작에서 뺀다
    const onStage = (e) => this.screen === "hangar" && e.target.closest && e.target.closest("[data-hgstage]") && !e.target.closest("button, .hg-card, input, label");
    root.addEventListener("pointerdown", (e) => {
      if (!onStage(e)) return;
      e.stopPropagation();   // ui.js 의 기본 드래그(좌우만)와 겹치지 않게
      pts.set(e.pointerId, toGame(e.clientX, e.clientY, {}));   // 폰을 세로로 들어 화면을 돌렸으면 돌린 뒤 좌표로
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    }, true);
    addEventListener("pointermove", (e) => {
      const p = pts.get(e.pointerId);
      if (!p || this.screen !== "hangar") return;
      const q = toGame(e.clientX, e.clientY, {});
      if (pts.size >= 2) {
        p.x = q.x; p.y = q.y;
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) menu().studioZoom(pinch / d);
        pinch = d; return;
      }
      menu().studioDrag(q.x - p.x, q.y - p.y);
      p.x = q.x; p.y = q.y;
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    root.addEventListener("wheel", (e) => { if (!onStage(e)) return; e.preventDefault(); menu().studioZoom(e.deltaY > 0 ? 1.1 : 1 / 1.1); }, { passive: false });
    // 카드에 마우스를 올리거나 패드·키보드로 초점을 주면 기체·비교 패널로 잠깐 미리 본다
    const hvOf = (e) => { const el = e.target.closest && e.target.closest("[data-hv]"); return el && root.contains(el) ? el.dataset.hv : null; };
    root.addEventListener("pointerover", (e) => { if (e.pointerType === "touch" || this.screen !== "hangar") return; const id = hvOf(e); if (id && id !== this._hgHov) this._hgHover((this._hgHov = id)); });
    root.addEventListener("pointerout", (e) => {
      if (!this._hgHov || this.screen !== "hangar") return;
      const to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("[data-hv]");
      if (to && to.dataset.hv === this._hgHov) return;
      if (hvOf(e) === this._hgHov) { this._hgHov = null; this._hgHover(null); }
    });
    root.addEventListener("focusin", (e) => { if (this.screen !== "hangar") return; const id = hvOf(e); if (id !== this._hgHov) { this._hgHov = id; this._hgHover(id); } });
  },

  // 지금 분류 (옛 탭 값에서 이어받는다)
  _hgCat() {
    const ok = (c) => c && (LOOK.some((x) => x[0] === c) || SETS.some((x) => x[0] === c) || c === "skill" || c === "quest" || c === "pilot" || (c.startsWith("part.") && GP.PARTS[c.slice(5)]));
    if (!ok(this._hc)) this._hc = this._gtab === "parts" ? `part.${this._pslot || GP.SLOTS[0]}` : this._gtab === "skill" || this._gtab === "quest" || this._gtab === "pilot" ? this._gtab : this._gtab === "theme" ? "theme" : this._gtab === "fx" ? "fx" : this._lcat && LOOK.some((x) => x[0] === this._lcat) ? this._lcat : "frame";
    const c = this._hc;
    this._gtab = c.startsWith("part.") ? "parts" : c === "skill" || c === "quest" || c === "pilot" ? c : c === "theme" || c === "fx" ? c : "look";
    if (c.startsWith("part.")) this._pslot = c.slice(5);
    if (LOOK.some((x) => x[0] === c)) this._lcat = c;
    return c;
  },
  // 고른 아이템 { kind, v } (없으면 지금 장착한 것)
  _hgEq(cat) {
    if (cat.startsWith("part.")) return GP.partOf(cat.slice(5)).v;
    if (cat === "fx") return null;
    if (cat === "theme") return Object.keys(GP.THEMES).find((id) => this._lon("theme", id)) || null;
    if (cat === "paint") return "on";
    return this._lids(cat).find((v) => this._lon(cat, v)) ?? null;
  },
  _hgSel(cat) {
    const s = this._hsel && this._hsel.cat === cat ? this._hsel : null;
    if (cat === "fx") { const k = s ? s.kind : `fx.${Object.keys(GP.FX)[0]}`, sl = k.slice(3); return { kind: k, v: s ? s.v : GP.fxEquipped(sl) }; }
    const kind = cat, v = s ? s.v : this._hgEq(cat);
    return { kind, v };
  },
  // 고른 아이템을 3D 기체에 반영 (미리보기 상태 정리)
  _hgSync(cat, sel) {
    const menu = this.game.menu;
    if (cat.startsWith("part.")) {
      const slot = cat.slice(5), cur = GP.partOf(slot).v;
      this._lpv = null; this._ppv = sel.v && sel.v !== cur ? { slot, v: sel.v } : null;
    } else if (cat === "skill" || cat === "quest" || cat === "pilot" || cat === "fx" || !sel.v) { this._lpv = null; this._ppv = null; }
    else { this._ppv = null; this._lpv = cat !== "paint" && this._lon(cat, sel.v) ? null : { kind: cat, v: sel.v }; }
    if (this._hgHovKey) { this._hgHovKey = null; this._ptKey = "?"; }
    this._pvApply();
    menu.studioOn(true);
    menu.studioFocus(cat.startsWith("part.") ? cat.slice(5) : null);
  },

  // ── 분류별 목록 · 상세 ──
  _hgBody(cat) {
    if (cat === "quest") { this._hgSync(cat, {}); return { title: "퀘스트 · 업적", sub: "달성하면 바로 포인트", list: this._hgQuest() }; }
    if (cat === "skill") { this._hgSync(cat, {}); return this._hgSkill(); }
    if (cat === "pilot") { this._hgSync(cat, {}); return this._hgPilot(); }
    const sel = this._hgSel(cat);
    this._hgSync(cat, sel);
    const items = this._hgItems(cat);
    const card = (it) => {
      const on = it.on, own = it.own, isSel = it.kind === sel.kind && it.v === sel.v, G = it.g !== null ? GP.GRADES[it.g] : null;
      const st = on ? `<i class="st eq">✔ 장착</i>` : own ? `<i class="st own">보유</i>` : it.lock ? `<i class="st lk">🔒</i>` : `<i class="st buy">◆ ${it.price.toLocaleString()}</i>`;
      return `<button class="hg-it ${isSel ? "sel" : ""} ${on ? "on" : ""} ${own ? "" : "lock"}" ${G ? `style="--gc:${G.c}"` : ""} data-a="hgsel" data-k="${it.kind}" data-v="${esc(it.v)}" data-hv="${it.kind}|${esc(it.v)}">
        <span class="tw">${it.thumb}${G ? gradeBadge(it.g, "c") : ""}${st}</span><b class="nm">${esc(it.name)}</b>${it.sub ? `<small class="sb">${esc(it.sub)}</small>` : ""}${it.stars >= 0 ? starRow(it.stars) : ""}</button>`;
    };
    let list;
    if (cat === "fx") list = Object.entries(GP.FX).map(([slot, F]) => `<h5 class="hg-sh">${F.name}</h5><div class="hg-grid sm">${items.filter((x) => x.kind === `fx.${slot}`).map(card).join("")}</div>`).join("");
    else list = `<div class="hg-grid ${cat.startsWith("part.") ? "pt" : cat === "cls" || cat === "theme" ? "wide" : ""}">${items.map(card).join("")}</div>`;
    const title = cat.startsWith("part.") ? `${GP.PARTS[cat.slice(5)].icon} ${GP.PARTS[cat.slice(5)].name}` : (LOOK.concat(SETS).find((x) => x[0] === cat) || [0, cat])[1];
    const owned = items.filter((x) => x.own).length;
    const sub = cat === "cls" ? "비행 성능이 달라집니다" : cat === "fx" ? "전투 연출 · 능력치 없음" : `${owned}/${items.length} 보유`;
    const it = sel.v !== null && sel.v !== undefined ? items.find((x) => x.kind === sel.kind && x.v === sel.v) : null;
    // 무대 왼쪽 위: 고른 아이템 이름표
    const tag = it ? `<div class="hg-tag" ${it.g !== null ? `style="--gc:${GP.GRADES[it.g].c}"` : ""}><small>${it.on ? "장착 중" : "미리보기"} · ${esc(kindName(it.kind))}</small><b>${esc(it.name)}</b>${it.g !== null ? gradeBadge(it.g) : ""}</div>` : "";
    return { title, sub, list, det: it ? this._hgDet(it) : `<p class="hg-empty">아이템을 골라 보세요</p>`, tag };
  },
  // 분류의 아이템 목록 (등급 순)
  _hgItems(cat) {
    const out = [];
    const look = (kind, v) => {
      const own = this._lown(kind, v), on = this._lon(kind, v), g = kind === "cls" ? null : GP.gradeOf(kind, v);
      let sub = "", lock = false;
      if (kind === "frame") sub = (GP.LOOK_FX.frame[v] && GP.LOOK_FX.frame[v].tag) || "";
      if (kind === "cls") sub = (DRONE_CLASSES[v].desc || "").split(".")[0];
      if (kind === "theme") { const t = GP.THEMES[v]; lock = !own && t.need && !SY.chapterDone(story().chapters.find((c) => c.id === t.need) || { stages: [] }); sub = t.desc; }
      const gift = GP.giftInfo(kind, v); if (gift) { lock = !own; sub = gift.how.replace("돌파 작전 ", "") + " 보상"; }   // 돌파 작전 하드·헬 완주 전용 (살 수 없다)
      return { kind, v, name: itemName(kind, v), g, own, on: kind === "paint" ? own : on, price: this._lprice(kind, v), sub, lock, thumb: this._ithumb(kind, v) };
    };
    if (cat.startsWith("part.")) {
      const slot = cat.slice(5), Pt = GP.PARTS[slot], cur = GP.partOf(slot).v;
      const ids = Object.keys(Pt.variants);
      for (const v of ids) {
        const V = Pt.variants[v], lv = GP.partLv(slot, v), key = `${slot}.${v}.${lv}`;
        out.push({ kind: cat, v, name: V.name, g: GP.gradeOf(cat, v), own: GP.variantOwns(slot, v), on: cur === v, price: V.price, sub: `${V.tag} · Lv.${lv}`, stars: V.price > 0 && GP.variantOwns(slot, v) ? GP.partStars(slot, v) : -1,
          thumb: `<span class="ith nopic"></span>` });
      }
    } else if (cat === "fx") {
      for (const [slot, F] of Object.entries(GP.FX)) for (const [v, x] of Object.entries(F.items)) {
        const c = x.color ? "#" + x.color.toString(16).padStart(6, "0") : x.rainbow ? "conic-gradient(#f55,#fd5,#5f8,#5df,#a5f,#f55)" : "#3a4560";
        out.push({ kind: `fx.${slot}`, v, name: x.name, g: GP.gradeOf(`fx.${slot}`, v), own: GP.fxOwns(slot, v), on: GP.fxEquipped(slot) === v, price: x.price, thumb: `<span class="ith fxd" style="--c:${c}"><i></i></span>` });
      }
    } else if (cat === "theme") for (const id of Object.keys(GP.THEMES)) out.push(look("theme", id));
    else {
      if (cat === "frame" || cat === "canopy") this.game.thumbs.want(cat, this._lids(cat));
      for (const v of this._lids(cat)) out.push(look(cat, v));
    }
    if (cat !== "cls" && cat !== "fx") out.sort((a, b) => (a.g ?? 0) - (b.g ?? 0));
    return out;
  },

  // 상세: 등급 · 설명 · 능력치 비교(현재 → 이 아이템) · 구매/장착/업그레이드
  _hgDet(it) {
    const kind = it.kind, v = it.v, pts = GP.points(), G = it.g !== null ? GP.GRADES[it.g] : null;
    const isPart = kind.startsWith("part."), slot = isPart ? kind.slice(5) : null, V = isPart ? GP.PARTS[slot].variants[v] : null;
    let desc = "", tag = "";
    if (isPart) { desc = V.desc; tag = V.tag; }
    else if (kind === "frame") { desc = FRAMES[v].desc; tag = (GP.LOOK_FX.frame[v] && GP.LOOK_FX.frame[v].tag) || ""; }
    else if (kind === "canopy") desc = CANOPIES[v].desc;
    else if (kind === "skin") desc = SKINS[v].desc;
    else if (kind === "led") desc = { solid: "늘 같은 밝기로 켜 둔다", off: "LED 를 끈 은밀 비행", blink: "느리게 켜졌다 어두워진다", rainbow: "무지개색이 천천히 흐른다", breathe: "숨 쉬듯 밝아졌다 어두워진다", strobe: "가끔 밝게 차오른다", police: "빨강과 파랑이 서서히 바뀐다" }[v] || "";
    else if (kind === "trail") desc = v === "off" ? "꼬리빛을 남기지 않는다" : "비행하는 동안 이 색의 꼬리빛을 남긴다";
    else if (kind === "preset") desc = COLOR_PRESETS[+v].desc || "프레임·포인트·프로펠러·LED 색을 한 번에 바꾼다";
    else if (kind === "theme") desc = `${GP.THEMES[v].desc} · 외형과 무기 효과를 한 번에`;
    else if (kind === "cls") desc = DRONE_CLASSES[v].desc;
    else if (kind === "paint") desc = "프레임·포인트·프로펠러·LED 색을 직접 칠한다";
    else if (kind.startsWith("fx.")) desc = "전투에서 보이는 연출만 바뀐다";

    // 능력치 비교
    let cmp = "", note = "";
    if (kind === "cls") {
      const A = DRONE_CLASSES[settings.drone.cls] || DRONE_CLASSES.freestyle, B = DRONE_CLASSES[v];
      const row = (nm, a, b, f, good = 1) => `<tr><th>${nm}</th><td>${f(a)}</td><td class="${Math.abs(b - a) < 1e-9 ? "" : (b - a) * good > 0 ? "up" : "dn"}">${f(b)}</td></tr>`;
      cmp = `<table class="hg-cmp"><thead><tr><th></th><th>현재</th><th>${it.on ? "현재" : "선택"}</th></tr></thead><tbody>${row("추력비", A.twr, B.twr, (x) => x.toFixed(1))}${row("최고 속도", A.pitchSpeed, B.pitchSpeed, (x) => `${x}m/s`)}${row("반응", A.rateTau, B.rateTau, (x) => `${Math.round(x * 1000)}ms`, -1)}${row("무게", A.mass, B.mass, (x) => `${Math.round(x * 1000)}g`, -1)}</tbody></table>`;
    } else if (isPart || GP.LOOK_KEY[kind] || kind === "theme") {
      const A = GP.loadout(), B = isPart ? GP.loadout({ slot, v }) : GP.loadout(null, statLook(patchOf(kind, v)));
      const keys = Object.keys(GP.STATS).filter((k) => Math.abs((B[k] || 0) - (A[k] || 0)) > 1e-9);
      if (keys.length) {
        cmp = `<table class="hg-cmp"><thead><tr><th>능력치</th><th>현재</th><th>바꾸면</th><th></th></tr></thead><tbody>${keys.map((k) => { const d = B[k] - A[k], good = GP.statGood(k, d); return `<tr><th>${GP.STATS[k].name}</th><td>${fmtVal(k, A[k])}</td><td class="${good ? "up" : "dn"}">${fmtVal(k, B[k])}</td><td class="d ${good ? "up" : "dn"}">${good ? "▲" : "▼"} ${fmtVal(k, d).replace(/^[+-]/, "")}</td></tr>`; }).join("")}</tbody></table>`;
      } else {
        // 바뀌는 것이 없으면(장착 중) 이 아이템이 주는 효과를 보여 준다
        const own = isPart ? (() => { const e = GP.partEffect(slot, v, GP.partLv(slot, v)); for (const [k, x] of Object.entries(GP.gradeBonus(kind, v))) e[k] = (e[k] || 0) + x; for (const [k, x] of Object.entries(GP.partStarBonus(slot, v, GP.partLv(slot, v)))) e[k] = (e[k] || 0) + x; return e; })()
          : (() => { const e = {}; const pt = statLook(patchOf(kind, v)); for (const [lk, x] of Object.entries(pt)) { const kk = Object.keys(GP.LOOK_KEY).find((q) => GP.LOOK_KEY[q] === lk); for (const [k, n] of Object.entries(GP.gradeBonus(kk, x))) e[k] = (e[k] || 0) + n; if (kk === "frame") for (const [k, n] of Object.entries(GP.lookFx("frame", x) || {})) e[k] = (e[k] || 0) + n; } return e; })();
        const ks = Object.keys(own).filter((k) => GP.STATS[k] && Math.abs(own[k]) > 1e-9);
        cmp = ks.length ? `<table class="hg-cmp one"><thead><tr><th>장착 효과</th><th></th></tr></thead><tbody>${ks.map((k) => `<tr><th>${GP.STATS[k].name}</th><td class="${GP.statGood(k, own[k]) ? "up" : "dn"}">${fmtVal(k, own[k])}</td></tr>`).join("")}</tbody></table>` : `<p class="hg-nt">능력치 변화 없음</p>`;
      }
    } else note = kind === "paint" || kind === "preset" || kind.startsWith("fx.") ? "외형 전용 · 능력치 없음" : "";
    const gb = G && !kind.startsWith("fx.") && kind !== "preset" && kind !== "paint" && kind !== "theme" ? GP.gradeBonus(kind, v) : {};
    const gbx = G ? (Object.keys(gb).length ? `<div class="hg-gbx" style="--gc:${G.c}"><b>${G.name} 등급 보너스</b>${chips(gb)}</div>` : kind.startsWith("fx.") || kind === "preset" || kind === "paint" || kind === "theme" ? "" : it.g ? `<div class="hg-gbx" style="--gc:${G.c}"><b>${G.name} 등급</b><i class="nt">등급 보너스 없음</i></div>` : "") : "";

    // 버튼
    const btn = [];
    const lack = (p) => (pts >= p ? "" : `<span class="why">${(p - pts).toLocaleString()}P 부족</span>`);
    if (isPart) {
      const own = it.own, lv = GP.partLv(slot, v), id = `${slot}.${v}`;
      if (it.on) btn.push(`<span class="hg-st eq">✔ 장착 중</span>`);
      else if (own) btn.push(`<button class="primary small" data-a="gpart" data-v="${id}">장착</button>`);
      else btn.push(`<button class="primary small buy" data-a="gpart" data-v="${id}" ${pts >= V.price ? "" : "disabled"}>구매 · ${P(V.price)}</button>${lack(V.price)}`);
      const PM = GP.PART_MAX, PT = GP.PART_PT_MAX, CAP = GP.upCap(), lvLock = lv >= CAP && lv < PM, next = lv < PM ? Object.fromEntries(Object.entries(V.per).map(([a, b]) => [a, b * (GP.perMul(lv + 1) - GP.perMul(lv))])) : null;   // Lv.6~10 은 per 의 60%, Lv.11~20 은 40%
      if (next && lv + 1 === 3) for (const [a, b] of Object.entries(V.b3)) next[a] = (next[a] || 0) + b;
      if (next && lv + 1 === 5) for (const [a, b] of Object.entries(V.b5)) next[a] = (next[a] || 0) + b;
      if (next && lv + 1 === PT) for (const [a, b] of Object.entries(V.b10)) next[a] = (next[a] || 0) + b;
      const cost = GP.upCost(slot, v, lv), md = GP.upMedals(lv), mds = GP.medals();
      // 단계 표시: 20칸 (1~5 · 6~10 금빛 · 11~20 훈장 단계 주황), 5칸마다 틈
      const lvRow = `<div class="hg-lv"><span class="pips p20">${Array.from({ length: PM }, (_, i) => `<i class="${i < lv ? "on" : i >= CAP ? "lkd" : ""} ${i >= PT ? "md" : i >= 5 ? "hi" : ""}"></i>`).join("")}</span><small>Lv.${lv}/${PM} · 단계마다 ${esc(GP.effText(V.per))}${lv >= PT ? " (11단계부터 40%)" : lv >= 5 ? " (6단계부터 60%)" : ""}</small></div>
        <div class="hg-ms"><i class="${lv >= 3 ? "on" : ""}">${lv >= 3 ? "✔" : "🔒"} 3단계 · ${esc(GP.effText(V.b3))}</i><i class="${lv >= 5 ? "on" : ""}">${lv >= 5 ? "✔" : "🔒"} 5단계 · ${esc(GP.effText(V.b5))}</i><i class="${lv >= PT ? "on" : ""}">${lv >= PT ? "✔" : "🔒"} ${PT}단계 · ${esc(GP.effText(V.b10))}</i><i class="${lv >= PM ? "on" : ""}">${lv >= PM ? "✔" : "🎖"} 11~${PM}단계 · 포인트 + 훈장으로 계속 성장</i></div>`;
      let up = "";
      if (!own) up = `<p class="hg-nt">구매하면 업그레이드할 수 있습니다</p>`;
      else if (lv < PM) {
        // 버튼에 두 비용을 함께: "Lv.12 → 13 · 8,400P + 🎖2". 하나라도 모자라면 끄고 무엇이 모자란지 적는다
        const why = lvLock ? `파일럿 Lv.${lv + 1} 필요` : [pts < cost ? `${(cost - pts).toLocaleString()}P 부족` : "", mds < md ? `훈장 🎖${md - mds} 부족` : ""].filter(Boolean).join(" · ");
        up = `<div class="hg-up"><button class="primary small up ${md ? "md" : ""}" data-a="gup" data-v="${id}" ${why ? "disabled" : ""}>업그레이드 Lv.${lv} → ${lv + 1} · ${P(cost)}${md ? ` + 🎖${md}` : ""}</button>${why ? `<span class="why">${why}${!lvLock && mds < md ? " (돌파 작전 3 이상 승리로 획득)" : ""}</span>` : ""}<small>다음: ${esc(GP.effText(next))}</small></div>`;
      } else up = `<p class="hg-nt mx">★ 최대 단계 Lv.${PM}</p>`;
      const side = (good) => Object.fromEntries(Object.entries(V.base || {}).filter(([k, x]) => GP.statGood(k, x) === good)), up1 = side(true), dn1 = side(false);
      const base = V.base ? `<div class="hg-trait pc">${Object.keys(up1).length ? `<span><b>장점</b>${chips(up1)}</span>` : ""}${Object.keys(dn1).length ? `<span><b class="dn">단점</b>${chips(dn1)}</span>` : ""}</div>` : "";
      return this._hgDetWrap(it, G, tag, desc, base + gbx + cmp + lvRow + this._hgStar(slot, v, own), btn.join("") + up);
    }
    if (kind.startsWith("fx.")) {
      const sl = kind.slice(3), x = GP.FX[sl].items[v];
      if (it.on) btn.push(`<span class="hg-st eq">✔ 장착 중</span>`);
      else if (it.own) btn.push(`<button class="primary small" data-a="hgfx" data-slot="${sl}" data-v="${v}">장착</button>`);
      else btn.push(`<button class="primary small buy" data-a="hgfx" data-slot="${sl}" data-v="${v}" ${pts >= x.price ? "" : "disabled"}>구매 · ${P(x.price)}</button>${lack(x.price)}`);
      return this._hgDetWrap(it, G, GP.FX[sl].name, desc, `<p class="hg-nt">${note}</p>`, btn.join(""));
    }
    // 외형 · 테마 · 기체 등급
    const chg = !it.on || kind === "paint";
    if (kind === "paint") {
      if (it.own) btn.push(`<div class="hg-paint">${[["frameColor", "프레임"], ["accentColor", "포인트"], ["propColor", "프로펠러"], ["ledColor", "LED"]].map(([k, l]) => `<label><input type="color" value="${settings.drone[k]}" data-set="drone.${k}"><span>${l}</span></label>`).join("")}</div>`);
      else btn.push(`<button class="primary small buy" data-a="glbuy" ${pts >= it.price ? "" : "disabled"}>구매 · ${P(it.price)}</button>${lack(it.price)}`);
    } else if (it.on) btn.push(`<span class="hg-st eq">✔ 장착 중</span>`);
    else if (it.lock && GP.giftInfo(kind, v)) btn.push(`<span class="hg-st lk">🔒 ${GP.giftInfo(kind, v).how} 보상</span>`);
    else if (it.lock) btn.push(`<span class="hg-st lk">🔒 ${GP.THEMES[v].need.startsWith("e") ? "에이아 연대기" : "별의 저편"} 클리어 필요</span>`);
    else if (it.own) btn.push(`<button class="primary small" data-a="glapply">${kind === "frame" || kind === "cls" || kind === "theme" ? "장착" : "적용"}</button>`);
    else btn.push(`<button class="primary small buy" data-a="glbuy" ${pts >= it.price ? "" : "disabled"}>구매 · ${P(it.price)}</button>${lack(it.price)}`);
    if (chg && kind !== "paint") btn.push(`<button class="ghost small" data-a="hgrevert">↺ 원래대로</button>`);
    if (kind === "canopy") btn.push(`<span class="hg-props">프로펠러 ${[["2", "2엽"], ["3", "3엽"]].map(([k, l]) => `<button class="chip ${String(settings.drone.props) === k ? "on" : ""}" data-a="set" data-k="drone.props" data-v="${k}">${l}</button>`).join("")}</span>`);
    return this._hgDetWrap(it, G, tag, desc, gbx + (cmp || (note ? `<p class="hg-nt">${note}</p>` : "")), btn.join(""));
  },
  // ★ 강화 줄: ★ · 재료 n/m · ★ 강화 버튼 (기본 부품은 없음)
  _hgStar(slot, v, own) {
    const V = GP.PARTS[slot].variants[v];
    if (!(V.price > 0)) return "";
    const st = GP.partStars(slot, v), mt = GP.partMats(slot, v), c = GP.starCost(st), pts = GP.points();
    const nx = c ? GP.partStarBonus(slot, v, GP.partLv(slot, v), 1) : null;
    const lk = own && c && st >= GP.starCap(), ok = own && c && !lk && mt >= c.mats && pts >= c.pts;
    return `<div class="hg-star" data-star="${slot}.${v}">${starRow(st)}<small class="mt">${c ? `재료 ${mt}/${c.mats}` : `★${GP.STAR_MAX}`}</small>
      ${c ? `<button class="small star" data-a="gstar" data-v="${slot}.${v}" ${ok ? "" : "disabled"}>${lk ? `파일럿 Lv.${GP.starNeed(st)} 필요` : `★ 강화 · ${P(c.pts)}`}</button>` : ""}
      ${nx ? `<small class="nx">★ +${Math.round(GP.STAR_K * 100)}% · ${esc(GP.effText(nx))}</small>` : ""}</div>`;
  },
  _hgDetWrap(it, G, tag, desc, mid, btns) {
    return `<div class="hg-dh" ${G ? `style="--gc:${G.c}"` : ""}>
        <div class="hg-dn">${G ? gradeBadge(it.g) : ""}<b>${esc(it.name)}</b>${tag ? `<i class="tag">${esc(tag)}</i>` : ""}</div>
        ${desc ? `<p class="hg-ds">${esc(desc)}</p>` : ""}</div>
      <div class="hg-dm">${mid}</div>
      <div class="hg-da">${btns}</div>`;
  },

  // 무대 아래: 종합 성능 막대 (현재 → 미리보기)
  _hgRate(hover) {
    let pv = null, lo = null;
    const h = hover || null;
    if (h && h.kind.startsWith("part.")) pv = { slot: h.kind.slice(5), v: h.v };
    else if (h) lo = statLook(patchOf(h.kind, h.v));
    else if (this._ppv) pv = this._ppv;
    else if (this._lpv) lo = statLook(patchOf(this._lpv.kind, this._lpv.v));
    const R0 = GP.ratings(GP.loadout()), R1 = pv || lo ? GP.ratings(GP.loadout(pv, lo)) : R0;
    const w = (x) => Math.round(Math.max(0, Math.min(1, (x - 0.5) / 1.3)) * 1000) / 10, pc = (x) => `${x >= 1 ? "+" : ""}${Math.round((x - 1) * 100)}%`;
    return `<div class="hg-rate">${GP.RATINGS.map(([k, nm]) => {
      const a = w(R0[k]), b = w(R1[k]), d = Math.round((R1[k] - R0[k]) * 100);
      return `<div class="hg-r"><span>${nm}</span><div class="bar"><i class="cur" style="width:${Math.min(a, b)}%"></i><i class="dl ${b >= a ? "up" : "dn"}" style="left:${Math.min(a, b)}%;width:${Math.abs(b - a)}%"></i></div><em>${d ? `<b class="${d > 0 ? "up" : "dn"}">${d > 0 ? "▲" : "▼"}${Math.abs(d)}</b>` : pc(R0[k])}</em></div>`;
    }).join("")}</div>`;
  },
  // 잠깐 올려 본 아이템: 기체 · 성능 막대 · 상세 패널을 그 아이템으로 (null 이면 고른 것으로 되돌린다)
  _hgHover(id) {
    if (this.screen !== "hangar") return;
    const cat = this._hc || "";
    let h = null;
    if (id) { const i = id.indexOf("|"); h = { kind: id.slice(0, i), v: id.slice(i + 1) }; }
    if (h && (h.kind === "cls" || h.kind === "paint")) h = null;
    const menu = this.game.menu;
    if (h && h.kind.startsWith("part.")) { this._pvApply({ slot: h.kind.slice(5), v: h.v }); }
    else if (h && !h.kind.startsWith("fx.")) {
      const key = `hv:${h.kind}:${h.v}`;
      if (this._ptKey !== key) { this._ptKey = key; this._hgHovKey = key; menu.setLook({ ...settings.drone, ...patchOf(h.kind, h.v) }, GP.partLook(this._ppv)); }
    } else { this._hgHovKey = null; this._pvApply(); }
    const rate = this.root.querySelector(".hg-rate");
    if (rate) rate.outerHTML = this._hgRate(h && !h.kind.startsWith("fx.") ? h : null);
    // 상세 패널
    const det = this.root.querySelector(".hg-det");
    if (det && cat !== "skill" && cat !== "quest") {
      const items = this._hgItems(cat), sel = this._hgSel(cat), want = h || sel, it = items.find((x) => x.kind === want.kind && x.v === want.v);
      if (it) { det.innerHTML = this._hgDet(it); det.classList.toggle("hov", !!h && !(h.kind === sel.kind && h.v === sel.v)); }
    }
  },

  // ── 스킬: 위 스킬 고르기 띠 + SP 막대 + 스킬 트리(아래 Lv.1 → 위 Lv.20). 분기는 두 노드 나란히, Lv.10·15·20 이정표는 금빛 한 노드,
  //  이어진 수치 강화 단계(Lv.6~9 · 11~14 · 16~19)는 한 줄로 접는다. 노드를 누르면 상세에서 사기·바꾸기 ──
  _hgSkill() {
    const eq = GP.skillEquipped(), pv = this._skPv || eq, ck = (c) => "#" + c.toString(16).padStart(6, "0"), pts = GP.points(), sp = GP.spPoints(), spP = GP.spPrice(), mds = GP.medals();
    const id = pv, k = GP.SKILLS[id], own = GP.skillOwns(id), on = eq === id, lv = GP.skillLv(id), br = GP.skillBr(id), MAX = GP.SKILL_MAX;
    const tabs = `<div class="hg-skt">${Object.entries(GP.SKILLS).map(([sid, sk]) => {
      const o = GP.skillOwns(sid);
      return `<button class="${pv === sid ? "sel" : ""} ${eq === sid ? "on" : ""} ${o ? "" : "lock"}" style="--k:${ck(sk.color)}" data-a="gskpv" data-v="${sid}" title="${esc(sk.name)}"><span class="ic">${sk.icon}</span><small>${eq === sid ? "장착" : o ? `Lv.${GP.skillLv(sid)}` : "🔒"}</small></button>`;
    }).join("")}</div>`;
    const spbar = `<div class="hg-spbar"><span class="spv" title="스킬 포인트"><i>◇</i> SP <b>${sp}</b></span><small>단계마다 SP · Lv.11~20 은 포인트·🎖도</small><button class="primary small" data-a="gsp" ${pts < spP ? "disabled" : ""}>SP +1 · ${P(spP)}</button></div>`;
    // 단계 t 의 비용 글 · 모자란 것
    const costTx = (t) => { const c = GP.skillCost(t); return `◇${c.sp} SP${c.pts ? ` + ${P(c.pts)}` : ""}${c.md ? ` + 🎖${c.md}` : ""}`; };
    const lackOf = (t) => { const c = GP.skillCost(t); if (t > GP.upCap()) return `파일럿 Lv.${t} 필요`; return [sp < c.sp ? `SP ${c.sp - sp} 부족` : "", pts < c.pts ? `${(c.pts - pts).toLocaleString()}P 부족` : "", mds < c.md ? `훈장 🎖${c.md - mds} 부족` : ""].filter(Boolean).join(" · "); };
    // 수치 강화 단계에서 오르는 수치 이름 (a-1 → b)
    const upTag = (a, b) => GP.skillRows(id).map(([key, nm]) => { const x = GP.skillStat(id, a - 1, br)[key], y = GP.skillStat(id, b, br)[key]; return x !== y ? nm : null; }).filter(Boolean).slice(0, 3).join(" · ") + " 상승";
    // 노드
    const sel = this._skNode && this._skNode.id === id ? this._skNode : null;
    const node = (t, c, o, kind = "") => {
      const fork = c >= 0, got = lv >= t, chosen = got && (!fork || GP.skillChoice(id, t) === c), alt = got && fork && !chosen, nx = own && t === lv + 1;
      const st = chosen ? "own" : alt ? "alt" : nx ? "nx" : "lock", isSel = sel && sel.lv === t && sel.c === c;
      const badge = chosen ? `<em class="ok">✔ 습득</em>` : alt ? `<em class="re">⇄ ${P(GP.RESPEC_COST[t])}</em>` : `<em class="${nx && !lackOf(t) ? "sp" : "sp no"}">${costTx(t)}</em>`;
      return `<button class="hg-nd ${st} ${isSel ? "sel" : ""} ${fork ? (c ? "b" : "a") : "one"} ${kind}" data-a="gsknode" data-v="${t}.${c}"><b>${fork ? `<i class="ab">${c ? "B" : "A"}</i>` : ""}${esc(o.name)}</b><small>${esc(o.tag)}</small>${badge}</button>`;
    };
    const row = (cls, tl, sm, nds) => `<div class="hg-tr ${cls}"><span class="tl"><b>${tl}</b>${sm ? `<small>${sm}</small>` : ""}</span><div class="nds">${nds}</div></div>`;
    const rows = [];
    rows.push(row("root on", "Lv.1", "", `<div class="hg-nd own one"><b>${k.icon} ${esc(k.name)}</b><small>${esc(k.tag)} · 기본</small><em class="ok">${own ? "✔ 보유" : `◆ ${P(k.price)}`}</em></div>`));
    for (let t = 2; t <= MAX; t++) {
      const f = GP.skillFork(id, t), m = GP.skillMs(id, t), nxRow = own && t === lv + 1;
      if (f) { rows.push(row(`fork ${lv >= t ? "on" : ""} ${nxRow ? "nx" : ""}`, `Lv.${t}`, "분기", `${node(t, 0, f[0])}<i class="or">또는</i>${node(t, 1, f[1])}`)); continue; }
      if (m) { rows.push(row(`ms ${lv >= t ? "on" : ""} ${nxRow ? "nx" : ""}`, `Lv.${t}`, "이정표", node(t, -1, { name: `★ ${m.name}`, tag: m.tag }, "ms"))); continue; }
      // 이어진 수치 강화 단계를 한 줄로 (분기·이정표 앞까지)
      let e = t; while (e < MAX && !GP.skillFork(id, e + 1) && !GP.skillMs(id, e + 1)) e++;
      const n = e - t + 1, done = Math.max(0, Math.min(n, lv - t + 1)), inR = own && lv + 1 >= t && lv + 1 <= e, pick = inR ? lv + 1 : lv >= e ? e : t;
      const tag = upTag(t, e), label = n > 1 ? `Lv.${t}–${e}` : `Lv.${t}`;
      let nd = node(pick, -1, { name: n > 1 ? `수치 강화 ×${n}` : "수치 강화", tag });
      if (n > 1) nd = nd.replace("</small>", `</small><span class="rg">${Array.from({ length: n }, (_, i) => `<i class="${i < done ? "on" : ""}"></i>`).join("")}<u>${done}/${n}</u></span>`);
      rows.push(row(`step ${n > 1 ? "rng" : ""} ${lv >= e ? "on" : done ? "half" : ""} ${inR ? "nx" : ""}`, label, "단계", nd));
      t = e;
    }
    const tree = `<div class="hg-tree ${own ? "" : "nown"}" style="--k:${ck(k.color)}">${rows.join("")}</div>${own ? "" : `<p class="hg-nt">스킬을 구매하면 트리를 올릴 수 있습니다</p>`}`;
    // 상세: 고른 노드 · 수치 비교 · 버튼
    const cur = GP.skillStat(id, lv, br);
    let cmpLv = lv < MAX ? lv + 1 : null, cmpBr = br.slice(), ndBox = "", ndAct = "";
    const nfi = GP.SKILL_FORK_LV.indexOf(lv + 1); if (!sel && nfi >= 0) cmpBr[nfi] = -1;   // 노드를 안 골랐으면 다음 분기 효과는 빼고 보여 준다
    const buyBtn = (t, c, nm) => { const why = lackOf(t); return `<button class="primary small up ${GP.skillCost(t).md ? "md" : ""}" data-a="gskup" data-v="${id}" data-c="${Math.max(0, c)}" ${why ? "disabled" : ""}>습득 Lv.${t - 1} → ${t}${nm ? ` · ${esc(nm)}` : ""} · ${costTx(t)}</button>${why ? `<span class="why">${why}</span>` : ""}`; };
    if (sel) {
      const f = GP.skillFork(id, sel.lv), m = GP.skillMs(id, sel.lv), o = f ? f[sel.c] : m, fi = GP.SKILL_FORK_LV.indexOf(sel.lv), got = lv >= sel.lv, chosen = got && (!f || GP.skillChoice(id, sel.lv) === sel.c);
      if (fi >= 0) cmpBr[fi] = sel.c;
      cmpLv = got ? lv : sel.lv;
      const rc = GP.RESPEC_COST[sel.lv];
      if (!own) ndAct = `<span class="hg-nt">스킬을 먼저 구매하세요</span>`;
      else if (chosen) ndAct = `<span class="hg-st eq">✔ 습득한 노드</span>`;
      else if (got) ndAct = `<button class="primary small re" data-a="gskre" data-v="${sel.lv}.${sel.c}" ${pts < rc ? "disabled" : ""}>⇄ 이 갈래로 바꾸기 · ${P(rc)}</button>${pts < rc ? `<span class="why">${(rc - pts).toLocaleString()}P 부족</span>` : ""}`;
      else if (sel.lv === lv + 1) ndAct = buyBtn(sel.lv, sel.c, o && o.name);
      else ndAct = `<span class="hg-nt">🔒 Lv.${lv + 1} 부터 차례로 올립니다</span>`;
      ndBox = `<div class="hg-ndx ${m ? "ms" : ""}"><small>Lv.${sel.lv} ${f ? `분기 ${sel.c ? "B" : "A"}` : m ? "이정표" : "단계"}</small><b>${esc(o ? o.name : "수치 강화")}</b><p>${esc(o ? o.desc : "이 단계는 고르는 것 없이 수치만 오른다.")}</p></div>`;
    }
    const nx = cmpLv ? GP.skillStat(id, cmpLv, cmpBr) : null;
    const rowsT = GP.skillRows(id).map(([key, nm, un]) => { const a = cur[key], b = nx ? nx[key] : a, d = b !== a, good = key === "cost" || key === "take" || key === "delay" ? b < a : b > a; return `<tr><th>${nm}</th><td>${a}${un}</td><td class="${d ? (good ? "up" : "dn") : ""}">${d ? `${b}${un}` : "–"}</td></tr>`; }).join("");
    let act = on ? `<span class="hg-st eq">✔ 장착 중</span>` : own ? `<button class="primary small" data-a="gskill" data-v="${id}">장착</button>` : `${GP.skillOpen(id) ? `<button class="primary small buy" data-a="gskill" data-v="${id}" ${pts < k.price ? "disabled" : ""}>구매 · ${P(k.price)}</button>` : `<button class="primary small buy" disabled>파일럿 Lv.${GP.skillReq(id)} 필요</button>`}`;
    // 노드를 고르지 않았을 때: 다음 단계가 분기가 아니면 바로 살 수 있게 (두 비용을 버튼에 함께)
    if (own && lv < MAX && !sel && nfi < 0) { const m = GP.skillMs(id, lv + 1); act += buyBtn(lv + 1, 0, m ? m.name : "수치 강화"); }
    else if (own && lv < MAX && !sel) act += `<span class="hg-nt">Lv.${lv + 1} 분기 — 트리에서 갈래를 고르세요</span>`;
    else if (own && lv >= MAX) act += `<span class="hg-nt mx">★ 최대 레벨 Lv.${MAX}</span>`;
    const picks = GP.SKILL_FORK_LV.filter((t) => lv >= t).map((t) => GP.skillFork(id, t)[GP.skillChoice(id, t)].name).concat(GP.SKILL_MS_LV.filter((t) => lv >= t).map((t) => `★ ${GP.skillMs(id, t).name}`));
    const det = `<div class="hg-dh" style="--gc:${ck(k.color)}"><div class="hg-dn"><b>${k.icon} ${k.name}</b><i class="tag">Lv.${lv}</i>${picks.map((n) => `<i class="tag br">${esc(n)}</i>`).join("")}</div><p class="hg-ds">${esc(GP.skillDesc(id, lv, br))} · 게이지 ${cur.cost}%${cur.dur ? ` · ${cur.dur}초` : ""}</p></div>
      <div class="hg-dm">${ndBox}${ndAct ? `<div class="hg-da in">${ndAct}</div>` : ""}<table class="hg-cmp"><thead><tr><th></th><th>지금</th><th>${sel ? "이 노드" : nfi >= 0 ? "다음 Lv (분기 전)" : "다음 Lv"}</th></tr></thead><tbody>${rowsT}</tbody></table></div>
      <div class="hg-da">${act}</div>`;
    return { title: "스킬 트리", sub: `SP ${sp} · 🎖${mds} · 하나만 장착`, list: `<div class="hg-skh">${tabs}${spbar}</div>${tree}`, det };
  },
  // 미리보기에 쓸 레벨·분기: 고른 노드가 있으면 그 갈래로
  _skPvLook(id) {
    const lv = GP.skillLvEff(id), br = GP.skillBr(id), n = this._skNode && this._skNode.id === id ? this._skNode : null;
    if (!n) return { lv, br };
    const i = GP.SKILL_FORK_LV.indexOf(n.lv), b = br.slice(); if (i >= 0) b[i] = n.c;
    return { lv: Math.max(lv, n.lv), br: b };
  },
  // ── 파일럿: 레벨 · 경험치 · 능력치 분배 · 스킬 해금 ──
  _hgPilot() {
    const x = GP.pilotXp(), MAX = GP.PSTAT_MAX, lv = x.lv;
    const bar = `<div class="pl-top">${hdEmblem(lv, "pl")}<b class="pl-lv">Lv.${lv}</b><div class="pl-bar"><i style="width:${Math.round(x.frac * 100)}%"></i></div><small>${x.max ? "최대 레벨" : `${Math.floor(x.cur)} / ${x.need}`}</small></div>`;
    const rows = GP.PSTAT_IDS.map((id) => { const S = GP.PSTATS[id], n = GP.pilotStat(id);
      return `<div class="pl-st"><span class="ic">${S.icon}</span><span class="tx"><b>${S.name}</b><small>${esc(S.tx)}</small></span>
        <span class="pips p20">${Array.from({ length: MAX }, (_, i) => `<i class="${i < n ? "on" : i >= lv ? "lkd" : ""}"></i>`).join("")}</span>
        <b class="pl-n">${n}</b><button class="primary small pl-up" data-a="hgpa" data-v="${id}" ${GP.pilotBuyWhy(id) ? "disabled" : ""} aria-label="${S.name} 올리기">${n >= MAX ? "최대" : n >= lv ? `Lv.${n + 1} 필요` : `${GP.pstatCost(n).toLocaleString()}P`}</button></div>`; }).join("");
    const sk = GP.PILOT_SKILLS.map((k) => { const on = lv >= k.lv, S = k.skill ? GP.SKILLS[k.skill] : null;
      return `<div class="pl-sk ${on ? "on" : "lk"}"><span class="lv">Lv.${k.lv}</span><span class="tx"><b>${esc(k.name)}</b><small>${esc(k.tx)}</small></span>${k.kind === "skill" ? (on ? `<button class="ghost small" data-a="hgcat" data-v="skill">${GP.skillEquipped() === k.skill ? "장착 중" : GP.skillOwns(k.skill) ? "장착하러" : "스킬 탭"}</button>` : `<i class="st">🔒</i>`) : `<i class="st">${on ? "✔ 적용" : "🔒"}</i>`}</div>`; }).join("");
    const cur = GP.pilotChar(), C = GP.PCHARS[cur];
    const face = (c, b) => { const f = c.who ? faceCrop(c.who, b) : null; return f ? `<i class="pf" style="width:${b}px;height:${b}px;background:#16202e url(${f.url}) ${f.pos}/${f.size} no-repeat"></i>` : `<i class="pf" style="width:${b}px;height:${b}px"><svg viewBox="0 0 48 48"><path d="M10 44c1-8 6-12 14-12s13 4 14 12z" fill="#4a5a70"/><path d="M11 23C11 12 17 6 24 6s13 6 13 17c0 7-5 12-13 12s-13-5-13-12z" fill="#8a9bb2"/><path d="M14 20c3-3 17-3 20 0 1 6-3 10-10 10s-11-4-10-10z" fill="#17263a"/><path d="M17 21c4-2 8-2 11-1" stroke="#7fc8e8" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M23 6h2v9h-2z" fill="#c9d4e2"/></svg></i>`; };
    const who = `<h5 class="hg-sh">캐릭터</h5><div class="pc-l">${Object.entries(GP.PCHARS).map(([id, c]) => `<button data-a="hgpc" data-v="${id}" class="${id === cur ? "on" : ""}" aria-pressed="${id === cur}">${face(c, 52)}<b>${esc(c.name.replace(" 파일럿", ""))}</b></button>`).join("")}</div>
      <div class="pc-c">${face(C, 72)}<div><b>${esc(C.name)}</b><small>${esc(C.role)}</small><p><em>${esc(C.tn)}</em> ${esc(C.tx)}</p><div class="pc-s">${GP.PSTAT_IDS.map((k) => { const v = C.st[k] || 0; return `<span class="${v < 0 ? "m" : v > 3 ? "p" : ""}">${GP.PSTATS[k].name} ${v > 0 ? "+" : ""}${v}</span>`; }).join("")}</div></div></div>`;
    return { title: "파일럿", sub: `모든 강화는 파일럿 레벨까지 · 지금 한계 <b>Lv.${lv}</b>`, list: `${who}${bar}<h5 class="hg-sh">능력치 <small>보유 ${P(GP.points())} · 대전에서는 꺼집니다</small></h5>${rows}
      <h5 class="hg-sh">스킬 · 패시브</h5>${sk}` };
  },
  a_hgpa(id) { if (!GP.pilotBuy(id)) this.game.sound.play("upgrade"); this.redraw(); },
  a_hgpc(v) { const l = this.root.querySelector(".pc-l"), x = l ? l.scrollLeft : 0; if (GP.pilotPick(v)) this.game.sound.play("confirm"); this.redraw(); const n = this.root.querySelector(".pc-l"); if (n) n.scrollLeft = x; },
  // ── 퀘스트 · 업적 · 최근 보상 ──
  _hgQuest() {
    const q = GP.quests(), rin = GP.resetIn(), hm = (ms) => `${Math.floor(ms / 3600000)}시간 ${Math.floor((ms % 3600000) / 60000)}분`;
    const qrow = (x) => { const cur = x.unit === "s" ? Math.floor(x.prog / 60) : x.prog, max = x.unit === "s" ? x.n / 60 : x.n; return `<div class="q ${x.done ? "done" : ""}"><div class="qt"><b>${esc(x.text)}</b><span>${x.done ? "✔ 완료" : `${cur} / ${max}`}</span></div><div class="b"><i style="width:${Math.round((x.prog / x.n) * 100)}%"></i></div><em>+${x.pts}P</em></div>`; };
    const dr = GP.drops().slice(-6).reverse();
    return `<h5 class="hg-sh">일일 퀘스트 <small>초기화까지 ${hm(rin.daily)}</small></h5>${q.daily.map(qrow).join("")}<div class="qb ${q.dailyBonus ? "done" : ""}">모두 달성 보너스 +${GP.DAILY_BONUS}P ${q.dailyBonus ? "✔" : ""}</div>
      <h5 class="hg-sh">주간 퀘스트 <small>초기화까지 ${hm(rin.weekly)}</small></h5>${q.weekly.map(qrow).join("")}<div class="qb ${q.weeklyBonus ? "done" : ""}">모두 달성 보너스 +${GP.WEEKLY_BONUS}P ${q.weeklyBonus ? "✔" : ""}</div>
      <h5 class="hg-sh">최근 임무 보상</h5>${dr.length ? `<div class="hg-drops">${dr.map(dropCard).join("")}</div>` : `<p class="hg-nt">받은 보상 없음</p>`}
      <h5 class="hg-sh">업적</h5><div class="achs">${GP.ACH.map((a) => { const st = GP.achState(a), dv = a.div || 1; return `<div class="ach ${st.max ? "done" : ""}"><b>${a.name}</b><small>${st.max ? "모든 단계 달성" : `${Math.floor(st.v / dv)} / ${a.tiers[st.got] / dv}${a.unit} · 다음 +${a.pts[st.got]}P`}</small><span class="tiers">${a.tiers.map((_, n) => `<i class="${n < st.got ? "on" : ""}"></i>`).join("")}</span></div>`; }).join("")}</div>`;
  },

  // ── 동작 ──
  a_hgcat(v) {
    this._hc = v; this._hsel = null; this._skPv = null; this._skNode = null; this._skScroll = null; this._hgHov = null;
    this._lpv = null; this._ppv = null;
    this._hgCat(); this.redraw();
    const l = this.root.querySelector(".hg-list"); if (l) l.scrollTop = 0;
  },
  a_hgsel(v, el) {
    const kind = el.dataset.k, cat = this._hc;
    this._hsel = { cat, kind, v };
    this._hgHov = null;
    this.redraw();
  },
  a_hgrevert() { this._hsel = null; this.redraw(); },
  // 상세 카드 접기/펼치기 (접으면 이름·버튼만 남아 기체가 넓게 보인다)
  a_hgdet() { this._hgDetMin = !this._hgDetMin; this.redraw(); },
  a_hgview(v) { const m = this.game.menu; if (v === "in") m.studioZoom(1 / 1.25); else if (v === "out") m.studioZoom(1.25); else { m.studioReset(); m.studioFocus((this._hc || "").startsWith("part.") ? this._hc.slice(5) : null); } },
  a_hgfx(v, el) {
    const slot = el.dataset.slot, it = GP.FX[slot] && GP.FX[slot].items[v];
    if (!it) return;
    if (!GP.fxOwns(slot, v)) {
      if (!GP.fxBuy(slot, v)) return (this._gnote(`포인트가 부족합니다 (${it.price.toLocaleString()}P 필요)`, true), this.redraw());
      this._gnote(`「${it.name}」 구매 · -${it.price.toLocaleString()}P`);
    } else this._gnote(`「${it.name}」 장착`);
    GP.fxEquip(slot, v); this.redraw();
  },
  a_gq() { this._hc = "quest"; this.show("hangar"); },
  // 스킬 트리: 노드 고르기 · 단계 사기 · 분기 바꾸기 · SP 사기
  a_gsknode(v) {
    const id = this._skPv || GP.skillEquipped(), [t, c] = String(v).split(".").map(Number);
    this._skNode = { id, lv: t, c };
    this.game.sound.play("click"); this.redraw(); this._syncStage();
  },
  a_gskup(v, el) {
    const k = GP.SKILLS[v];
    if (!k) return;
    const lv = GP.skillLv(v), nl = lv + 1, cs = GP.skillCost(nl), c = el && el.dataset.c === "1" ? 1 : 0, f = GP.skillFork(v, nl), m = GP.skillMs(v, nl);
    if (!GP.skillUp(v, c)) {
      const why = [GP.spPoints() < cs.sp ? `SP ${cs.sp} 필요 · SP 는 포인트로 삽니다` : "", GP.points() < cs.pts ? `${cs.pts.toLocaleString()}P 필요` : "", GP.medals() < cs.md ? `훈장 🎖${cs.md} 필요 · 돌파 작전 3단계 이상 승리로 획득` : ""].filter(Boolean).join(" · ");
      return (this._gnote(lv >= GP.SKILL_MAX ? "이미 최대 단계입니다" : lv >= GP.upCap() ? `파일럿 Lv.${nl} 필요` : !GP.skillOwns(v) ? "스킬을 먼저 구매하세요" : `강화 재료가 부족합니다 (${why})`, true), this.redraw());
    }
    this._gnote(`${k.name} Lv.${nl}${f ? ` · ${f[c].name}` : m ? ` · ★ ${m.name}` : " · 수치 강화"} · -${cs.sp} SP${cs.pts ? ` · -${cs.pts.toLocaleString()}P` : ""}${cs.md ? ` · -🎖${cs.md}` : ""}`);
    this._skPv = v; this._skNode = null; this._skSeen = true;   // 트리를 다시 그리면 다음 단계가 보이게 맞춘다
    this.redraw(); this._syncStage();
  },
  a_gskre(v) {
    const id = this._skPv || GP.skillEquipped(), k = GP.SKILLS[id], [t, c] = String(v).split(".").map(Number), f = GP.skillFork(id, t);
    if (!k || !f) return;
    const cost = GP.RESPEC_COST[t];
    if (!GP.skillRespec(id, t, c)) return (this._gnote(`포인트가 부족합니다 (${cost.toLocaleString()}P 필요)`, true), this.redraw());
    this._gnote(`${k.name} 분기 재설정 · ${f[c].name} · -${cost.toLocaleString()}P`);
    this._skNode = { id, lv: t, c };
    this.redraw(); this._syncStage();
  },
  a_gsp() {
    const price = GP.spPrice();
    if (!GP.spBuy()) return (this._gnote(`포인트가 부족합니다 (${price.toLocaleString()}P 필요)`, true), this.redraw());
    this._gnote(`스킬 포인트 +1 구매 · -${price.toLocaleString()}P (보유 SP ${GP.spPoints()})`);
    this.redraw();
  },
  // ★ 강화 (중복 파츠 재료)
  a_gstar(v) {
    const [slot, k] = v.split("."), V = GP.PARTS[slot] && GP.PARTS[slot].variants[k];
    if (!V) return;
    if (!GP.starUp(slot, k)) return (this._gnote(`${V.name} ★ 강화 불가`, true), this.redraw());
    this._gnote(`${V.name} 강화 ${GP.partStars(slot, k)}/${GP.STAR_MAX}`);
    this.redraw();
  },
  // 업그레이드 (등급별 비용)
  a_gup(v) {
    const [slot, k] = v.split("."), V = GP.PARTS[slot] && GP.PARTS[slot].variants[k];
    if (!V) return;
    const lv = GP.partLv(slot, k), cost = GP.upCost(slot, k, lv), md = GP.upMedals(lv);
    if (!GP.upgrade(slot, k)) {
      const why = [GP.points() < cost ? `${cost.toLocaleString()}P 필요` : "", GP.medals() < md ? `훈장 🎖${md} 필요 · 돌파 작전 3단계 이상 승리로 획득` : ""].filter(Boolean).join(" · ");
      return (this._gnote(lv >= GP.PART_MAX ? "이미 최대 단계입니다" : lv >= GP.upCap() ? `파일럿 Lv.${lv + 1} 필요` : !GP.variantOwns(slot, k) ? "부품을 먼저 구매하세요" : `강화 재료가 부족합니다 (${why})`, true), this.redraw());
    }
    const nl = lv + 1;
    this._gnote(`${V.name} Lv.${nl}${nl === 3 ? ` · 추가 효과: ${GP.effText(V.b3)}` : nl === 5 ? ` · 추가 효과: ${GP.effText(V.b5)}` : nl === GP.PART_PT_MAX ? ` · 10단계 추가 효과: ${GP.effText(V.b10)}` : nl === GP.PART_MAX ? " · 최대 단계" : ""}${md ? ` · -🎖${md}` : ""}`);
    this._ptKey = "?"; this.redraw();   // 단계가 오르면 기체 모습도 바뀐다
  },
};

export function installHangar(UI) {
  Object.assign(UI.prototype, H);
  // 화면이 바뀔 때마다: 정비소면 정비소 카메라를 켜고, 아니면 끈다
  const sync = UI.prototype._syncStage;
  UI.prototype._syncStage = function () {
    const scr = this.screen === "hangar" && this.root.querySelector(".screen.hg");
    if (scr) {
      const c = hgSize(); scr.classList.toggle("nar", c === "nar"); scr.classList.toggle("lo", c === "lo");
      // 다시 그리면 분류 탭 띠 스크롤이 처음으로 돌아가므로, 고른 탭이 가운데쯤 보이게 맞춘다
      const nav = scr.querySelector(".hg-nav"), on = nav && nav.querySelector(".hg-c.on");
      if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.clientWidth / 2 + on.offsetWidth / 2;
      // 스킬 트리 (Lv.20 까지라 길다): 스킬을 처음 열면 다음에 살 단계(다 올렸으면 맨 위 · 사지 않았으면 Lv.1)를 목록 가운데로,
      //  단계를 사고 나면 다음 단계가 화면 밖으로 나갔을 때만 보이게 살짝 옮긴다
      const tree = this._hc === "skill" && scr.querySelector(".hg-tree"), list = tree && scr.querySelector(".hg-list"), key = this._skPv || GP.skillEquipped();
      if (tree && list && (this._skScroll !== key || this._skSeen)) {
        const first = this._skScroll !== key; this._skScroll = key; this._skSeen = false;
        const tg = tree.querySelector(".hg-tr.nx") || [...tree.querySelectorAll(".hg-tr.on")].pop(), lr = gameRect(list);
        if (tg) {
          const r = gameRect(tg);
          if (first) list.scrollTop += r.top + r.height / 2 - (lr.top + lr.height / 2);
          else if (r.top < lr.top + 8) list.scrollTop -= lr.top + 8 - r.top;
          else if (r.bottom > lr.bottom - 8) list.scrollTop += r.bottom - lr.bottom + 8;
        }
      }
    }
    // 들어올 때 한 번: 패널이 펼쳐지고 기체가 스캔되며 나타난다
    if (scr && !this._hgIn) {
      this._hgIn = true; scr.classList.add("enter");
      setTimeout(() => { if (this.game.menu.studioScan) this.game.menu.studioScan(); }, 0);
      this.game.sound.play("uiopen");
    } else if (!scr) this._hgIn = false;
    if (scr) this._hgLayout(scr);
    sync.call(this);
    if (scr) this._hgWatch(scr);
    const m = this.game.menu, on = this.screen === "hangar" && this._gtab !== "skill";
    if (m.studioOn) { m.studioOn(on); if (on) m.studioFocus((this._hc || "").startsWith("part.") ? this._hc.slice(5) : null); }
  };
  // 3D 기체가 보이는 영역(.hg-view = data-stage)을 위 성능 막대 아래 ~ 상세 카드 위로 맞춘다 → 기체가 카드에 가리지 않고 그 사이 가운데에
  UI.prototype._hgLayout = function (scr) {
    const st = scr.querySelector(".hg-stage"), view = st && st.querySelector(".hg-view");
    if (!view) return;
    const H = st.clientHeight, rate = st.querySelector(".hg-rate"), card = st.querySelector(".hg-card");
    let top = rate ? rate.offsetTop + rate.offsetHeight : 0, bot = card ? H - card.offsetTop : 0;
    const MIN = Math.min(H, 120);   // 카드가 아주 커도 기체 영역은 이만큼은 남긴다 (모자라면 카드 뒤로 겹쳐 그린다)
    if (H - top - bot < MIN) { const over = MIN - (H - top - bot), cut = Math.min(bot, over); bot -= cut; top = Math.max(0, top - (over - cut)); }
    view.style.top = `${top}px`; view.style.bottom = `${bot}px`;
  };
  // 무대 크기가 바뀌면(창 크기·회전) 기체 영역과 3D 초점을 다시 맞춘다. 다시 그릴 때마다 새 요소를 지켜본다
  // (카드에 마우스만 올려 내용이 잠깐 바뀔 때는 기체가 들썩이지 않게 다시 맞추지 않는다 — 고르거나 접으면 다시 그리며 맞춘다)
  UI.prototype._hgWatch = function (scr) {
    if (typeof ResizeObserver !== "function") return;
    if (!this._hgRO) this._hgRO = new ResizeObserver(() => requestAnimationFrame(() => {
      const s = this.screen === "hangar" && this.root.querySelector(".screen.hg");
      if (!s) return;
      this._hgLayout(s);
      const st = this.root.querySelector("[data-stage]"), menu = this.game.menu;
      if (!st || !st.offsetWidth) return;
      let x = 0, y = 0, e = st;   // ui.js _syncStage 와 같은 계산 (장면·미리보기는 다시 고르지 않는다)
      while (e && e !== this.root) { x += e.offsetLeft - (e.scrollLeft || 0); y += e.offsetTop; e = e.offsetParent; }
      const w = st.offsetWidth, h = st.offsetHeight;
      menu.focus = { x: x + w / 2 - innerWidth / 2, y: y + h / 2 - innerHeight / 2, w, h };
    }));
    this._hgRO.disconnect();
    const st = scr.querySelector(".hg-stage"); if (st) this._hgRO.observe(st);
  };
  // 장착·구매·강화 알림이 뜰 때 무대에 등급 색 이펙트와 효과음 (알림 문구로 종류를 가린다)
  const note = UI.prototype._gnote;
  UI.prototype._gnote = function (t, bad = false) {
    note.call(this, t, bad);
    if (!bad && this.screen === "hangar") requestAnimationFrame(() => this._hgFx(String(t)));
  };
  UI.prototype._hgFx = function (t) {
    const scr = this.root.querySelector(".screen.hg"); if (!scr) return;
    const dh = scr.querySelector(".hg-dh"), gc = ((dh && getComputedStyle(dh).getPropertyValue("--gc")) || "#5ff0ff").trim() || "#5ff0ff";
    const buy = /구매/.test(t), lv0 = (t.match(/Lv\.(\d+)/) || [])[1], hi = /#b86bff|#ffaa2b/i.test(gc);
    const ms = /★/.test(t), lv = lv0 && (lv0 === String(this._hc === "skill" ? GP.SKILL_MAX : GP.PART_MAX) ? "5" : "1"), big = (buy && hi) || lv === "5" || ms;   // lv "5" = 최대 단계 (파츠·스킬 Lv.20) · ms = 스킬 이정표 (Lv.10·15·20)
    const snd = this.game.sound;
    if (ms && lv !== "5") { snd.play("upgrade"); setTimeout(() => snd.play("upmax"), 180); }
    else if (lv) snd.play(lv === "5" ? "upmax" : "upgrade");
    else if (buy) { snd.play("upgrade"); if (hi) setTimeout(() => snd.play("upmax"), 180); }
    else snd.play("uiopen");
    const slot = (this._hc || "").startsWith("part.") ? this._hc.slice(5) : null;
    const m = this.game.menu; if (m.studioBurst) m.studioBurst(gc, slot, big);
    const st = scr.querySelector(".hg-stage");
    if (st) { const b = document.createElement("div"); b.className = "hg-burst" + (big ? " big" : ""); b.style.setProperty("--gc", gc);
      if (buy || lv) b.innerHTML = `<b>${lv ? (lv === "5" ? "MAX" : ms ? "MILESTONE" : "UPGRADE") : "ACQUIRED"}</b>`;
      st.appendChild(b); setTimeout(() => b.remove(), 1300); }
  };
  // 부품 카드 썸네일은 data-thumb="part:슬롯.부품.단계" — ui.js 의 thumbs.onReady 가 같은 규칙으로 그림을 끼운다
}
