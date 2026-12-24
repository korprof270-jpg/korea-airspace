// 폰을 세로로 들고 있어도 게임 화면은 가로로: 터치 기기에서 세로 화면이면 페이지 전체를 90° 돌려 그린다
// (브라우저·앱이 화면 회전을 막아 둔 경우에도 가로로 조종할 수 있다)
const de = document.documentElement;
const realW = () => de.clientWidth, realH = () => de.clientHeight;
let rotated = false;

export const isRotated = () => rotated;

// 화면(터치) 좌표 → 게임(돌린 뒤) 좌표
export function toGame(x, y, out) {
  if (rotated) { out.x = y; out.y = realW() - x; } else { out.x = x; out.y = y; }
  return out;
}

// 요소의 자리를 게임(돌린 뒤) 좌표로 (getBoundingClientRect 는 돌리기 전 화면 좌표를 준다)
export function gameRect(el) {
  const r = el.getBoundingClientRect(); if (!rotated) return r; const W = realW();
  return { left: r.top, right: r.bottom, top: W - r.right, bottom: W - r.left, width: r.height, height: r.width };
}
// 손가락 자리를 게임 좌표로 { x, y }
export const gamePt = (e) => toGame(e.clientX, e.clientY, {});

// 스타일도 돌린 뒤의 크기로: 화면 크기 조건(max-width·max-height 등)과 vw·vh 는 브라우저가 돌리기 전 크기로 재므로 가로세로를 맞바꿔 준다
// (안 그러면 세로로 든 폰에서 폰용 작은 배치 대신 큰 화면용 배치가 나온다)
let css = null;
const flip = (t) => t.replace(/(min|max)-aspect-ratio:\s*(\d+)\s*\/\s*(\d+)/g, (_, a, x, y) => `${a === "min" ? "max" : "min"}-aspect-ratio: ${y}/${x}`).replace(/(min|max)-(width|height)/g, (_, a, b) => `${a}-${b === "width" ? "height" : "width"}`).replace(/orientation:\s*(portrait|landscape)/g, (_, o) => `orientation: ${o === "portrait" ? "landscape" : "portrait"}`);
const units = (t) => t.replace(/(\d)v([wh])\b/g, (_, d, u) => `${d}v${u === "w" ? "h" : "w"}`);
function scan(rules) {
  for (const r of rules) {
    if (r.media && /width|height|orientation|aspect/.test(r.media.mediaText)) css.push({ m: r.media, a: r.media.mediaText, b: flip(r.media.mediaText) });
    if (r.style) for (let i = 0; i < r.style.length; i++) { const k = r.style[i], v = r.style.getPropertyValue(k); if (/\dv[wh]\b/.test(v)) css.push({ s: r.style, k, a: v, b: units(v), p: r.style.getPropertyPriority(k) }); }
    if (r.cssRules && r.cssRules.length) scan(r.cssRules);
  }
}
function styles(on) {
  if (!css) { if (!on) return; css = []; for (const sh of document.styleSheets) { try { scan(sh.cssRules); } catch (_) { /* 읽을 수 없는 시트는 그대로 */ } } }
  for (const c of css) { const v = on ? c.b : c.a; if (c.m) c.m.mediaText = v; else c.s.setProperty(c.k, v, c.p); }
}

function apply() {
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const want = coarse && realH() > realW() * 1.05;
  const b = document.body;
  if (want) {
    Object.assign(b.style, { position: "fixed", top: "0", left: `${realW()}px`, width: `${realH()}px`, height: `${realW()}px`, transformOrigin: "0 0", transform: "rotate(90deg)" });
  } else if (rotated) {
    for (const k of ["position", "top", "left", "width", "height", "transformOrigin", "transform"]) b.style[k] = "";
  }
  if (want !== rotated) { rotated = want; b.classList.toggle("rot", want); styles(want); }
}

// 게임 코드가 쓰는 innerWidth/innerHeight 를 돌린 뒤의 크기로 보이게 한다
try {
  Object.defineProperty(window, "innerWidth", { configurable: true, get: () => (rotated ? realH() : realW()) });
  Object.defineProperty(window, "innerHeight", { configurable: true, get: () => (rotated ? realW() : realH()) });
} catch (_) { /* 재정의 불가 환경에서는 회전 없이 동작 */ }

apply();
// 캡처 단계에서 먼저 처리해 다른 resize 처리기가 새 크기를 보게 한다
addEventListener("resize", apply, true);
