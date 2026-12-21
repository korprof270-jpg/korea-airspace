// 결과 화면 보상 카드: 얻은 것마다 카드 한 장 (포인트 · 훈장 · 장비 · 강화 재료)
//  장비·파츠 그림은 격납고 썸네일(menu3d.js Thumbs: 오프스크린 렌더러 하나로 찍어 dataURL 로 보관)을 그대로 쓴다
//  data-thumb="종류:id" 자리표시는 ui.js 의 thumbs.onReady 가 그림으로 바꾼다
//  등장: 차례로 아래에서 살짝 올라오며 나타난다 (깜빡임·번쩍임·반복 없음). 움직임 줄이기면 바로 보인다
import * as GP from "./garage.js";
import { itemName } from "./hangarui.js";
import { hdEmblem } from "./gfx.js";   // 실사: 파일럿 등급 휘장

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (n) => Math.round(n).toLocaleString();

// 포인트 · 훈장 그림 (인라인 SVG)
const coinSvg = () => `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="rwcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1a8"/><stop offset=".55" stop-color="#ffc93a"/><stop offset="1" stop-color="#d98a12"/></linearGradient></defs>
  <ellipse cx="32" cy="36" rx="22" ry="21" fill="#8a5408"/><circle cx="32" cy="32" r="22" fill="url(#rwcg)" stroke="#7a4a06" stroke-width="2"/>
  <circle cx="32" cy="32" r="16" fill="none" stroke="#b9740e" stroke-width="2" opacity=".7"/>
  <path d="M26 22h8.5a6.5 6.5 0 0 1 0 13H30v8h-4z M30 26v5h4.3a2.5 2.5 0 0 0 0-5z" fill="#7a4a06" fill-rule="evenodd"/>
  <path d="M17 24a17 17 0 0 1 10-9" stroke="#fffbe0" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/></svg>`;
const medalSvg = () => `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="rwmg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe7a0"/><stop offset=".6" stop-color="#f0a92a"/><stop offset="1" stop-color="#b8670c"/></linearGradient></defs>
  <path d="M20 4h10l6 18h-10z" fill="#2f6fe0"/><path d="M44 4H34l-6 18h10z" fill="#e0453a"/><path d="M30 4h4l-2 10z" fill="#f3f6fb"/>
  <circle cx="32" cy="40" r="17" fill="url(#rwmg)" stroke="#7a4a06" stroke-width="2"/>
  <path d="M32 29l3.3 6.8 7.4 1-5.4 5.2 1.3 7.4L32 45.9l-6.6 3.5 1.3-7.4-5.4-5.2 7.4-1z" fill="#fff6d2" stroke="#9a5e0a" stroke-width="1.2" stroke-linejoin="round"/></svg>`;

// 장비 그림 자리 (썸네일이 없으면 만들기를 부탁하고 자리표시)
function shot(thumbs, kind, v) {
  let tk, id;
  if (kind.startsWith("part.")) { const slot = kind.slice(5); tk = "part"; id = `${slot}.${v}.${GP.partLv(slot, v)}`; }
  else if (kind === "frame" || kind === "canopy") { tk = kind; id = v; }
  else { tk = "look"; id = `${kind}:${v}`; }
  const url = thumbs && thumbs[tk] && thumbs[tk][id];
  if (!url && thumbs && thumbs.want) thumbs.want(tk, [id]);
  return `<span class="rwc-im shot" data-thumb="${tk}:${esc(id)}">${url ? `<img src="${url}" alt="">` : `<i class="ph"></i>`}</span>`;
}

// 보상 객체 (garage.onResult 의 반환 · 장비는 drop 하나 또는 drops 배열) → 카드 목록 [{ cls, gc, im, nm, v, g }]
export function rewardItems(rw, thumbs) {
  const out = [];
  const got = rw.got || { pts: rw.pts || 0, md: 0 };
  if (got.pts > 0) out.push({ cls: "pt", im: `<span class="rwc-im ic">${coinSvg()}</span>`, nm: "포인트", v: `ⓟ +${num(got.pts)}` });
  if (got.md > 0) out.push({ cls: "md", im: `<span class="rwc-im ic">${medalSvg()}</span>`, nm: "훈장", v: `🎖 ×${got.md}` });
  if (got.xp > 0) {   // 파일럿 경험치: 고리는 다음 레벨까지 얼마나 찼는지 (움직임 없이 그대로)
    const x = GP.pilotXp(), up = got.lv0 && got.lv1 > got.lv0, C = 2 * Math.PI * 20;
    const em = hdEmblem(x.lv, "rw");   // 실사 그래픽이면 경험치 고리 자리에 등급 휘장
    out.push({ cls: "pl", im: em ? `<span class="rwc-im ic">${em}</span>` : `<span class="rwc-im ic"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="20" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="6"/><circle cx="32" cy="32" r="20" fill="none" stroke="#6fe0ff" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(C * x.frac).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 32 32)"/><text x="32" y="38" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">${x.lv}</text></svg></span>`,
      nm: up ? `파일럿 Lv.${got.lv0} → ${got.lv1}` : `파일럿 Lv.${got.lv1}`, v: up ? `EXP +${num(got.xp)} · 포인트 +${(got.lv1 - got.lv0) * GP.PILOT_PT_LV}` : `EXP +${num(got.xp)}` });
  }
  for (const d of [...(rw.drops || (rw.drop ? [rw.drop] : [])), ...(rw.parts ? GP.pendingParts() : [])]) {
    const G = GP.GRADES[d.g] || GP.GRADES[0];
    if (d.kind === "pts") out.push({ cls: "pt", gc: G.c, g: G.name, im: `<span class="rwc-im ic">${coinSvg()}</span>`, nm: "포인트", v: `ⓟ +${num(d.pts)}` });
    else {
      const c = d.dup && d.max ? { cls: "dup", g: G.name, v: `ⓟ +${num(d.pts)}` } : d.dup ? { cls: "dup", g: "강화 재료", v: "×1" } : { cls: "new", g: G.name, v: "" };
      out.push({ ...c, gc: G.c, im: shot(thumbs, d.kind, d.v), nm: itemName(d.kind, d.v), part: d.i === undefined ? null : d });
    }
  }
  return out;
}

// 파츠 카드 아래: 다시뽑기 버튼 (한 장에 한 번 · 포인트가 모자라면 꺼짐) · 바꾼 뒤에는 짧은 표시만
function rerollBtn(p) {
  if (p.rr) return `<span class="rwc-x">${p.up ? "승급" : "교환"}</span>`;
  return `<button class="rwc-rr" data-a="rrpart" data-v="${p.i}" ${GP.points() >= p.cost ? "" : "disabled"}>다시뽑기<small>ⓟ${num(p.cost)}</small></button>`;
}
export function rewardCards(rw, thumbs, still = false, swap = -1) {
  const it = rewardItems(rw, thumbs);
  if (!it.length) return "";
  return `<div class="rwbox"><div class="rwrow ${still ? "still" : ""}" data-scroll-x>${it.map((c, i) => `<div class="rwc ${c.cls}${c.part && c.part.i === swap ? " swap" : ""}" style="--i:${i};${c.gc ? `--gc:${c.gc}` : ""}">
    ${c.im}${c.g ? `<i class="rwc-g">${esc(c.g)}</i>` : ""}<b class="rwc-n">${esc(c.nm)}</b>${c.v ? `<span class="rwc-v">${esc(c.v)}</span>` : ""}${c.part ? rerollBtn(c.part) : ""}</div>`).join("")}</div>
    <div class="rwsum">ⓟ ${num(GP.points())} · 🎖 ${GP.medals()}</div></div>`;
}
