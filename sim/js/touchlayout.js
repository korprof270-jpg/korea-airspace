// 터치 버튼 옮기기: 스킬·회피·아이템 두 칸은 길게 누르면(0.5초) 옮기기 상태(점선 테두리 — 깜빡임 없음)가 되고,
// 끌어서 놓으면 그 자리에 저장된다. 위치는 화면 크기 대비 비율(settings.touchPos)이라 회전·크기 변경에도 맞는다.
// 짧게 누르면 원래 동작, 길게 누르면 동작하지 않는다.
import { settings, save, clamp } from "./config.js";
import { toGame } from "./rotate.js";

export const LONG_MS = 500;
const EDGE = 36;   // 화면 가장자리에서 버튼 중심까지 최소 거리(px, 안전 영역 안쪽)
const _p = { x: 0, y: 0 };

// 저장된 위치를 화면에 반영 (안전 영역 안으로 CSS clamp)
function place(box, pos) {
  if (!pos) { box.classList.remove("custom"); box.style.left = box.style.top = ""; return; }
  box.classList.add("custom");
  box.style.left = `clamp(calc(env(safe-area-inset-left) + ${EDGE}px), ${(pos.x * 100).toFixed(2)}%, calc(100% - env(safe-area-inset-right) - ${EDGE}px))`;
  box.style.top = `clamp(calc(env(safe-area-inset-top) + ${EDGE}px), ${(pos.y * 100).toFixed(2)}%, calc(100% - env(safe-area-inset-bottom) - ${EDGE}px))`;
}

export function applyTouchPos(layer = document.getElementById("touch")) {
  if (!layer) return;
  const P = settings.touchPos || {};
  layer.querySelectorAll("[data-move]").forEach((box) => place(box, P[box.dataset.move]));
}

export function resetTouchPos() {
  settings.touchPos = {};
  save();
  applyTouchPos();
}

// 버튼 하나에 짧게 누름(fire) / 길게 눌러 옮기기를 붙인다
export function bindMovable(btn, box, fire) {
  const key = box.dataset.move;
  let id = null, timer = 0, moving = false, last = null;
  const W = () => innerWidth || 1, H = () => innerHeight || 1;
  const stop = () => { clearTimeout(timer); timer = 0; };
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault(); e.stopPropagation();
    if (id !== null) return;
    id = e.pointerId; moving = false; last = null;
    try { btn.setPointerCapture(id); } catch (_) { /* 이미 놓은 손가락 */ }
    stop();
    timer = setTimeout(() => {
      timer = 0; moving = true; box.classList.add("moving");
      try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) { /* 진동 미지원 */ }
    }, LONG_MS);
  });
  btn.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id || !moving) return;
    e.preventDefault();
    toGame(e.clientX, e.clientY, _p);
    last = { x: +clamp(_p.x / W(), 0, 1).toFixed(4), y: +clamp(_p.y / H(), 0, 1).toFixed(4) };
    place(box, last);
  });
  const end = (e, cancel) => {
    if (e.pointerId !== id) return;
    id = null;
    const wasTimer = !!timer;
    stop();
    if (moving) {
      moving = false; box.classList.remove("moving");
      if (!cancel && last) { toGame(e.clientX, e.clientY, _p); last = { x: +clamp(_p.x / W(), 0, 1).toFixed(4), y: +clamp(_p.y / H(), 0, 1).toFixed(4) }; }
      const pos = last;
      if (!pos) return;   // 옮기기 상태가 됐지만 움직이지 않았다 → 그대로
      settings.touchPos = Object.assign({}, settings.touchPos, { [key]: pos });
      save();
      place(box, pos);
    } else if (wasTimer && !cancel) fire();
  };
  btn.addEventListener("pointerup", (e) => end(e, false));
  btn.addEventListener("pointercancel", (e) => end(e, true));
}
