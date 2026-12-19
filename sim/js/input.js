// 입력: 키보드 · 게임패드(RC 조종기 포함) · 터치 가상 스틱 → 좌/우 스틱 → 스틱 모드(1~4)별 채널
// 게임패드는 종류(Xbox·PS·Switch·일반·RC)를 판별해 종류별 배치를 쓴다 (gamepad.js). 메뉴용 방향·확인·뒤로 입력도 여기서 만든다
import { toGame } from "./rotate.js";
import { settings, STICK_MODES, clamp } from "./config.js";
import { detectPad, glyphsFor, readHat, findHat } from "./gamepad.js";
import { bindMovable, applyTouchPos } from "./touchlayout.js";

const KEY_ACTIONS = {
  Space: "fire", KeyF: "missile", ControlLeft: "missile", KeyE: "item", KeyQ: "itemNext", KeyB: "shop",
  KeyX: "skill", KeyV: "dodge", KeyG: "autoAim", KeyC: "camera", KeyR: "reset", KeyM: "modeNext", Escape: "pause", KeyP: "pause", Tab: "score", KeyH: "cannon",
  Digit1: "mode1", Digit2: "mode2", Digit3: "mode3", Digit4: "mode4", Digit5: "mode5",
};
const HOLD = new Set(["fire", "score", "autoAim"]);

const _tp = { x: 0, y: 0 };

export class Input {
  constructor() {
    this.keys = new Set();
    this.sticks = { lx: 0, ly: 0, rx: 0, ry: 0 };       // 최종 스틱 값 (-1..1, 위/오른쪽이 +)
    this.kb = { lx: 0, ly: 0, rx: 0, ry: 0 };           // 키보드 스틱(부드럽게 보간)
    this.touch = { lx: 0, ly: 0, rx: 0, ry: 0, active: false };
    this.ctl = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
    this.held = new Set();
    this.queue = [];
    this.padHeld = new Set();
    this.padName = "";
    this.padAxes = [];
    this.device = "keyboard";
    this.enabled = true;
    // 게임패드 상태: padInfo = detectPad() 결과(종류·배치·글리프), onPad(kind, info) = 연결/해제 알림
    this.padIndex = -1;
    this.padInfo = null;
    this.onPad = null;
    this.nav = [];                                      // 메뉴 입력: up | down | left | right | ok | back | any (매 프레임 새로 채움)
    this._navHeld = {}; this._navT = {};
    addEventListener("gamepadconnected", (e) => this._padSeen(e.gamepad));
    addEventListener("gamepaddisconnected", (e) => { if (e.gamepad.index === this.padIndex) this._padGone(); });

    addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (!this.keys.has(e.code)) {
        const a = KEY_ACTIONS[e.code];
        if (a) { this.queue.push(a); this.held.add(a); }
      }
      this.keys.add(e.code);
      if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault();
    });
    addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      const a = KEY_ACTIONS[e.code];
      if (a) this.held.delete(a);
    });
    addEventListener("blur", () => { this.keys.clear(); this.held.clear(); });
    // 자동 조준: 마우스 오른쪽 버튼을 누르고 있는 동안 (게임 화면 위에서는 우클릭 메뉴를 막는다)
    const onGame = (e) => e.target && (e.target.id === "gl" || e.target.id === "hud");
    addEventListener("mousedown", (e) => { if (e.button === 2 && onGame(e)) this.held.add("autoAim"); });
    addEventListener("mouseup", (e) => { if (e.button === 2) this.held.delete("autoAim"); });
    addEventListener("contextmenu", (e) => { if (onGame(e)) e.preventDefault(); });
    this._initTouch();
  }

  // 한 번 눌림(엣지) 소비
  take(action) {
    const i = this.queue.indexOf(action);
    if (i < 0) return false;
    this.queue.splice(i, 1);
    return true;
  }
  isHeld(action) { return this.held.has(action) || this.padHeld.has(action); }
  flush() { this.queue.length = 0; }

  _initTouch() {
    const layer = document.getElementById("touch");
    if (!layer) return;
    const zones = { L: layer.querySelector(".tz-left"), R: layer.querySelector(".tz-right") };
    const make = (zone, kx, ky) => {
      const knob = zone.querySelector(".knob"), base = zone.querySelector(".base");
      let id = null, ox = 0, oy = 0;
      const R = 64;
      const set = (x, y) => { this.touch[kx] = x; this.touch[ky] = y; knob.style.transform = `translate(${x * R}px, ${-y * R}px)`; };
      zone.addEventListener("pointerdown", (e) => {
        if (id !== null) return;
        id = e.pointerId; zone.setPointerCapture(id);
        toGame(e.clientX, e.clientY, _tp); ox = _tp.x; oy = _tp.y;
        // 구역의 게임 좌표 원점(돌린 화면에서도 맞도록 offset 기준)
        base.style.left = `${ox - zone.offsetLeft}px`; base.style.top = `${oy - zone.offsetTop}px`;
        base.classList.add("on");
        this.touch.active = true;
        e.preventDefault();
      });
      zone.addEventListener("pointermove", (e) => {
        if (e.pointerId !== id) return;
        toGame(e.clientX, e.clientY, _tp);
        set(clamp((_tp.x - ox) / R, -1, 1), clamp(-(_tp.y - oy) / R, -1, 1));
      });
      const end = (e) => { if (e.pointerId !== id) return; id = null; set(0, 0); base.classList.remove("on"); };
      zone.addEventListener("pointerup", end);
      zone.addEventListener("pointercancel", end);
    };
    make(zones.L, "lx", "ly");
    make(zones.R, "rx", "ry");
    applyTouchPos(layer);
    layer.querySelectorAll("[data-act]").forEach((b) => {
      const a = b.dataset.act, box = b.closest("[data-move]");
      // 옮길 수 있는 버튼(스킬·회피·아이템 칸): 짧게 누르면 놓을 때 동작, 길게 누르면 옮기기 (touchlayout.js)
      if (box) { bindMovable(b, box, () => this.queue.push(a)); return; }
      b.addEventListener("pointerdown", (e) => { this.queue.push(a); if (HOLD.has(a)) this.held.add(a); e.preventDefault(); e.stopPropagation(); });
      const up = () => this.held.delete(a);
      b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("pointerleave", up);
    });
  }

  _pad() {
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (_) { /* 권한 정책으로 막힌 환경 */ }
    const cur = this.padIndex >= 0 ? pads[this.padIndex] : null;
    if (cur && cur.connected) return cur;
    for (const p of pads) if (p && p.connected && (p.axes.length >= 2 || p.buttons.length >= 4)) { this._padSeen(p); return p; }
    if (this.padIndex >= 0) this._padGone();
    return null;
  }
  // 새 패드 발견(연결 이벤트 또는 폴링)
  _padSeen(gp) {
    if (!gp || (this.padIndex === gp.index && this.padInfo && this.padInfo.id === gp.id)) return;
    if (this.padIndex >= 0 && this.padIndex !== gp.index) {      // 이미 쓰는 패드가 살아 있으면 그대로
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      if (pads[this.padIndex] && pads[this.padIndex].connected) return;
    }
    this.padIndex = gp.index;
    this.padInfo = Object.assign(detectPad(gp), { id: gp.id, hat: -2 });
    this.applyButtonMap();
    this._padRef = null;
    this.padHeld = new Set();
    this._navHeld = {};
    if (this.onPad) this.onPad("connect", this.padInfo);
  }
  _padGone() {
    const info = this.padInfo;
    this.padIndex = -1; this.padInfo = null; this.padHeld = new Set(); this.padName = ""; this.padAxes = [];
    const was = this.device === "gamepad";
    if (was) this.device = "keyboard";
    if (info && this.onPad) this.onPad("disconnect", info, was);
  }
  // 지금 입력 장치 기준 버튼 글자 (게임패드면 종류에 맞게, 아니면 키보드)
  glyph(action) {
    const G = this.device === "gamepad" && this.padInfo ? this.padInfo.glyphs : glyphsFor("keyboard");
    return G[action] || "";
  }
  // 버튼 재배치: settings.gamepad.btn[패드 id] = { 동작: 버튼 번호 } 를 기본 배치 위에 덮어쓴다
  applyButtonMap() {
    const info = this.padInfo;
    if (!info) return;
    if (!info.defActions) { info.defActions = info.actions; info.defGlyphs = info.glyphs; }
    const map = (settings.gamepad.btn || {})[info.id] || {};
    const acts = Object.assign({}, info.defActions), gl = Object.assign({}, info.defGlyphs);
    const nameOf = (i) => { const a = info.defActions[i]; return a && info.defGlyphs[a] ? info.defGlyphs[a] : `B${i}`; };
    for (const [act, idx] of Object.entries(map)) {
      for (const k of Object.keys(acts)) if (acts[k] === act) delete acts[k];   // 이 동작의 원래 버튼은 풀린다
      acts[idx] = act; gl[act] = nameOf(idx);
    }
    for (const a of Object.keys(gl)) if (!["ok", "back"].includes(a) && !Object.values(acts).includes(a)) gl[a] = "—";
    info.actions = acts; info.glyphs = gl;
  }
  // 지금 패드가 진동을 지원하는가
  canRumble() { try { const p = this._pad(); return !!(p && (p.vibrationActuator || (p.hapticActuators && p.hapticActuators[0]))); } catch (_) { return false; } }
  // 이번 프레임의 메뉴 입력 하나 꺼내기
  takeNav() { return this.nav.shift() || null; }

  // 메뉴 입력: 십자키·스틱(방향, 누르고 있으면 반복) + 확인·뒤로
  _menuNav(pad, dt) {
    if (this.suppressNavUntil && performance.now() < this.suppressNavUntil) { this._navHeld = { ok: true, back: true, any: true }; return; }   // 버튼 재배치 중에는 메뉴 입력을 막는다
    const info = this.padInfo, b = pad.buttons, pr = (i) => !!(b[i] && (b[i].pressed || b[i].value > 0.5));
    const dir = { up: false, down: false, left: false, right: false };
    if (info.std) { dir.up = pr(12); dir.down = pr(13); dir.left = pr(14); dir.right = pr(15); }
    else {
      if (info.hat < 0) info.hat = findHat(pad);
      if (info.hat >= 0) Object.assign(dir, readHat(pad.axes[info.hat]));
    }
    // 스틱: 표준 패드는 왼쪽 스틱, RC 는 오른쪽 스틱(스로틀이 고정식이라)
    const ax = info.type === "rc" ? info.axes : { lx: { i: 0 }, ly: { i: 1, inv: true } };
    const sx = info.type === "rc" ? (pad.axes[ax.rx.i] || 0) * (ax.rx.inv ? -1 : 1) : pad.axes[0] || 0;
    const sy = info.type === "rc" ? (pad.axes[ax.ry.i] || 0) * (ax.ry.inv ? -1 : 1) : -(pad.axes[1] || 0);
    if (sx < -0.6) dir.left = true; if (sx > 0.6) dir.right = true;
    if (sy > 0.6) dir.up = true; if (sy < -0.6) dir.down = true;
    const H = this._navHeld, T = this._navT;
    for (const k of ["up", "down", "left", "right"]) {
      if (dir[k]) {
        if (!H[k]) { this.nav.push(k); T[k] = 0.38; }
        else if ((T[k] -= dt) <= 0) { this.nav.push(k); T[k] = 0.11; }
      }
      H[k] = dir[k];
    }
    const ok = pr(info.menu.ok), back = pr(info.menu.back);
    if (ok && !H.ok) this.nav.push("ok");
    if (back && !H.back) this.nav.push("back");
    H.ok = ok; H.back = back;
    let anyB = false;
    for (let i = 0; i < b.length; i++) if (pr(i)) { anyB = true; break; }
    if (anyB && !H.any) this.nav.push("any");
    H.any = anyB;
  }

  // 진동: 게임패드(듀얼 럼블) 또는 터치 기기(짧은 진동). strong/weak 0..1, ms 지속 시간. ms<=0 이면 정지
  // 지금 쓰는 입력 장치에만 보낸다. 보냈으면 true
  rumble(strong, weak, ms) {
    if (!settings.fx || !settings.fx.rumble) return false;
    const K = settings.fx.rumbleK ?? 1; strong = Math.min(1, strong * K); weak = Math.min(1, weak * K);   // 진동 세기 설정
    if (K <= 0 && ms > 0) return false;
    try {
      if (this.device === "gamepad") {
        const pad = this._pad(), act = pad && (pad.vibrationActuator || (pad.hapticActuators && pad.hapticActuators[0]));
        if (!act) return false;
        if (ms <= 0) { if (act.reset) { const r = act.reset(); if (r && r.catch) r.catch(() => {}); } return true; }
        if (act.playEffect) {
          const r = act.playEffect("dual-rumble", { startDelay: 0, duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) });
          if (r && r.catch) r.catch(() => {});
        } else if (act.pulse) {
          const r = act.pulse(clamp(Math.max(strong, weak), 0, 1), ms);
          if (r && r.catch) r.catch(() => {});
        } else return false;
        return true;
      }
      if (this.device === "touch" && navigator.vibrate) {
        if (ms <= 0) { navigator.vibrate(0); return true; }
        const k = clamp(Math.max(strong, weak), 0, 1);
        if (k < 0.12) return false;                    // 아주 약한 진동은 휴대폰에서 생략
        navigator.vibrate(Math.round(clamp(ms * (0.35 + 0.65 * k), 8, 400)));
        return true;
      }
    } catch (_) { /* 진동 미지원 환경 무시 */ }
    return false;
  }

  // 진동 패턴 (피격 등): pat = [[강, 약, ms, 다음까지 쉼 ms], …], k = 세기 배율
  // 게임패드는 단계마다 이어서 울리고, 휴대폰은 navigator.vibrate([울림, 쉼, …]) 한 번으로 보낸다. 반환: 패턴 전체 길이(ms), 보내지 않았으면 0
  rumblePattern(pat, k = 1) {
    if (!pat || !settings.fx || !settings.fx.rumble) return 0;
    const K = (settings.fx.rumbleK ?? 1) * k;
    if (K <= 0) return 0;
    let total = 0;
    for (const st of pat) total += st[2] + st[3];
    try {
      if (this.device === "gamepad") {
        if (!this.canRumble()) return 0;
        let t = 0;
        for (const st of pat) {
          const s = st[0] * k, w = st[1] * k, ms = st[2];   // rumble() 이 진동 세기 설정을 곱한다
          if (t <= 0) this.rumble(s, w, ms); else setTimeout(() => this.rumble(s, w, ms), t);
          t += ms + st[3];
        }
        this.patN = (this.patN || 0) + 1;
        return total;
      }
      if (this.device === "touch" && navigator.vibrate) {
        const seq = [];
        let any = false;
        for (const st of pat) {
          const m = clamp(Math.max(st[0], st[1]) * K, 0, 1);
          seq.push(m < 0.12 ? 0 : Math.round(clamp(st[2] * (0.35 + 0.65 * m), 8, 400)), st[3]);
          if (m >= 0.12) any = true;
        }
        if (!any) return 0;
        while (seq.length && !seq[seq.length - 1]) seq.pop();
        navigator.vibrate(seq);
        this.patN = (this.patN || 0) + 1;
        return total;
      }
    } catch (_) { /* 진동 미지원 환경 무시 */ }
    return 0;
  }

  update(dt) {
    const k = this.keys, kb = this.kb;
    const scale = k.has("ShiftLeft") || k.has("ShiftRight") ? 0.5 : 1;
    const tgt = {
      lx: ((k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0)) * scale,
      ly: ((k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0)) * scale,
      rx: ((k.has("ArrowRight") || k.has("KeyL") ? 1 : 0) - (k.has("ArrowLeft") || k.has("KeyJ") ? 1 : 0)) * scale,
      ry: ((k.has("ArrowUp") || k.has("KeyI") ? 1 : 0) - (k.has("ArrowDown") || k.has("KeyK") ? 1 : 0)) * scale,
    };
    let kbActive = false;
    for (const a of ["lx", "ly", "rx", "ry"]) {
      // 키보드 스틱 가속 곡선: 처음엔 살짝 느리게(톡 건드리면 미세 조정), 갈수록 빠르게 — 끝까지 가는 시간은 거의 같다(0.18초 → 0.17초). 놓을 때는 중앙 근처에서 부드럽게 멎는다
      const ak = Math.abs(kb[a]), rate = (Math.abs(tgt[a]) > ak ? 3.6 + 5.2 * ak : 5.5 + 6 * ak) * dt;
      kb[a] += clamp(tgt[a] - kb[a], -rate, rate);
      if (tgt[a] !== 0) kbActive = true;
    }

    const s = this.sticks;
    s.lx = kb.lx; s.ly = kb.ly; s.rx = kb.rx; s.ry = kb.ry;
    if (kbActive) this.device = "keyboard";

    // 게임패드 / RC 조종기
    this.nav.length = 0;
    const pad = this._pad();
    this.padName = pad ? pad.id : "";
    this.padAxes = pad ? Array.from(pad.axes) : [];
    if (pad && this.padInfo) {
      const g = settings.gamepad, dz = g.deadzone, info = this.padInfo;
      const axes = g.layout === "custom" ? g.axes : info.axes;
      this._menuNav(pad, dt);
      let moved = false;
      const prev = this.padHeld;
      const now = new Set();
      pad.buttons.forEach((b, i) => {
        const a = info.actions[i];
        if (a && (b.pressed || b.value > 0.5)) { now.add(a); if (!prev.has(a)) this.queue.push(a); }
      });
      this.padHeld = now;
      const pv = {};
      for (const a of ["lx", "ly", "rx", "ry"]) {
        const m = axes[a] || g.axes[a];
        let v = pad.axes[m.i] || 0;
        // 캘리브레이션: 중앙·끝 값으로 -1..1 로 다시 맞춘다. 중앙이 한쪽 끝에 붙은 축(스프링 없는 스로틀)은 끝에서 끝으로 선형
        const cl = g.calib;
        if (cl && cl.id === info.id && cl.c[m.i] !== undefined) {
          const c0 = cl.c[m.i], lo = cl.lo[m.i], hi = cl.hi[m.i], span = hi - lo;
          if (span > 0.2) {
            if (c0 - lo < span * 0.15 || hi - c0 < span * 0.15) v = clamp(((v - lo) / span) * 2 - 1, -1, 1);
            else v = clamp(v >= c0 ? (v - c0) / Math.max(0.05, hi - c0) : (v - c0) / Math.max(0.05, c0 - lo), -1, 1);
          }
        }
        if (m.inv) v = -v;
        v = Math.abs(v) < dz ? 0 : (v - Math.sign(v) * dz) / (1 - dz);
        pv[a] = v;
      }
      // 스로틀이 내려가 있는(-1) RC 조종기도 있으므로, 다른 장치 사용 중에는 기준값 대비 변화로 전환 판단
      if (this.device !== "gamepad") {
        if (!this._padRef || kbActive) this._padRef = pv;
        else for (const a in pv) if (Math.abs(pv[a] - this._padRef[a]) > 0.2) moved = true;
      }
      if (now.size) moved = true;
      if (moved) { this.device = "gamepad"; this._padRef = null; }
      if (this.device === "gamepad") for (const a of ["lx", "ly", "rx", "ry"]) s[a] = clamp(pv[a] + kb[a], -1, 1);
    } else {
      this.padHeld = new Set();
      if (this.device === "gamepad") this.device = "keyboard";
    }
    // 일반 패드의 십자키(햇 스위치)로 아이템 교체
    if (pad && this.padInfo && !this.padInfo.std && this.padInfo.hat >= 0) {
      const h = readHat(pad.axes[this.padInfo.hat]), lr = h.left || h.right;
      if (lr && !this._hatLR) this.queue.push("itemNext");
      this._hatLR = lr;
    }

    if (this.touch.active) {
      const t = this.touch;
      if (t.lx || t.ly || t.rx || t.ry) this.device = "touch";
      if (this.device === "touch") { s.lx = t.lx; s.ly = t.ly; s.rx = t.rx; s.ry = t.ry; }
    }

    // 스틱 모드 → 채널
    const map = STICK_MODES[settings.stickMode] || STICK_MODES[2];
    const c = this.ctl;
    c[map.lx] = s.lx; c[map.ly] = s.ly; c[map.rx] = s.rx; c[map.ry] = s.ry;
    if (settings.invertPitch) c.pitch = -c.pitch;
    if (!this.enabled) { c.throttle = -1; c.yaw = 0; c.pitch = 0; c.roll = 0; }
    return c;
  }
}
