// HUD(OSD): 2D 캔버스에 게임풍 파일럿 계기·마커·메시지를 그린다
// 굵은 먹선 외곽 + 선명한 색 판으로 밤(네온)·낮(노을) 어느 배경에서도 읽히게 한다
import { gameRect } from "./rotate.js";
import { Cockpit } from "./cockpit.js";
import { hdWants } from "./gfx.js";
import * as THREE from "../vendor/three.module.min.js";
import { settings, save, FLIGHT_MODE_INFO, HUD_DENSITY, HUD_DENSITY_NAMES, clamp } from "./config.js";

const _v = new THREE.Vector3();
const _e = new THREE.Euler();
const FONT = `"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif`;
const MONO = `ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace`;
const DEG = Math.PI / 180;

export const INK = "#0a0f1c";                    // 먹선(외곽선)
const INK_A = "rgba(8,12,22,0.92)";
const PLATE = "rgba(12,18,32,0.68)";            // 계기판 바탕
const PLATE_HI = "rgba(12,18,32,0.86)";
// HUD 공통 색
export const HC = {
  white: "#ffffff", dim: "#b4c2d4", gold: "#ffd24a", ok: "#35ff7a", cyan: "#3ad8ff", warn: "#ff5a4a",
  orange: "#ff8a2a", pink: "#ff5ad6", blue: "#5aa9ff", red: "#ff5a66",
};
// 실사 톤: 채도 높은 네온 대신 계기판처럼 차분한 색, 번지는 빛은 줄인다 (설정 gfxStyle=hd 일 때만 · 켜고 끄면 바로 바뀐다)
const HC_BASE = { ...HC };
const HC_HD = { dim: "#c6cdd6", gold: "#e9d08a", ok: "#93e3b0", cyan: "#a9dcec", warn: "#f09484", orange: "#eeb070", pink: "#e2a8d2", blue: "#a0c4ec", red: "#ee9096" };
let _hdTone = false, GLOW = 1;
function hudTone(on) { if (on === _hdTone) return; _hdTone = on; Object.assign(HC, on ? HC_HD : HC_BASE); GLOW = on ? 0.3 : 1; }
const MODE_COLOR = { ACRO: "#ff5a1f", LOITER: "#2f7dff" };
const CAM_SHORT = { fpv: "FPV", chase: "3인칭" };
const COMPASS = { 0: "북", 90: "동", 180: "남", 270: "서" };
// 최소 표시 수준에서도 남기는 항목
// 간단한 화면: 싸울 때 / 싸우지 않을 때(레이싱 등) 감추는 계기
const HIDE_C = new Set(["battery", "mode", "compass", "horizon", "speed", "altitude", "throttle", "distance"]), HIDE_N = new Set(["battery", "mode", "compass", "horizon", "throttle"]);
const MINIMAL = new Set(["distance", "gateArrow", "reticle", "panels", "markers"]);
const TRAIL = 6;
const PAD_SHORT = { xbox: "Xbox", ps: "PS", switch: "Switch", generic: "패드", rc: "RC" };
const PAD_COLOR = { xbox: "#2fbf4a", ps: "#2f6bff", switch: "#e60012", generic: "#9fb3c8", rc: "#ffb02e" };

export class Hud {
  constructor(canvas) {
    this.cv = canvas;
    this.g = canvas.getContext("2d");
    if (!this.g.roundRect) this.g.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); }; // 구형 브라우저 대비
    this.toasts = [];
    this.feedLines = [];
    this.quiet = false;                          // true: 가운데 알림(toast)을 받지 않는다 (전투 모드)
    this._say = null;                            // 그때그때 길 안내 한 줄 { text, color, t, dur }
    this.W = 1; this.H = 1; this.u = 1; this.u0 = 1; this.dpr = 1;
    this.safe = { l: 0, r: 0, t: 0, b: 0 };     // 노치·둥근 모서리 여백(px)
    this.lvl = "full";                           // 표시 수준: full | minimal | off
    this.opacity = 1;
    this.t = 0;                                  // 애니메이션 시계
    this.L = { cx: 0, cy: 0, l: 0, r: 0, t: 0, b: 0, trY: 0, touch: false, combat: false };
    this.obj = null;                             // 이번 프레임의 목표 { pos, label, color, dist?, pill? }
    this.objDist = 0;
    this._spd = 0; this._alt = 0; this._vs = 0;
    this._trail = [new Float32Array(TRAIL * 2), new Float32Array(TRAIL * 2)];
    this._trailT = 0;
    this._s = {}; this._s2 = {}; this._s3 = {}; this._e = {};
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 1.5 : 2);   // 휴대폰: HUD 캔버스 픽셀 수를 줄여 2D 그리기 부담 ↓
    this.W = this.cv.clientWidth || innerWidth; this.H = this.cv.clientHeight || innerHeight;
    this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
    this.dpr = dpr;
    this.u0 = clamp(Math.min(this.H / 720, this.W / 900), 0.62, 1.7);
    this.u = this.u0 * clamp(settings.hud.scale || 1, 0.7, 1.4);
    this._safeArea();
    this._layout(null);
  }

  // CSS safe-area(노치) 여백을 px 로 읽는다
  _safeArea() {
    try {
      let el = this._probe;
      if (!el) {
        el = this._probe = document.createElement("div");
        el.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
          "padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
        document.body.appendChild(el);
      }
      const cs = getComputedStyle(el);
      this.safe.t = parseFloat(cs.paddingTop) || 0; this.safe.r = parseFloat(cs.paddingRight) || 0;
      this.safe.b = parseFloat(cs.paddingBottom) || 0; this.safe.l = parseFloat(cs.paddingLeft) || 0;
    } catch (_) { /* 측정 불가 환경 무시 */ }
  }

  clear() {
    const g = this.g, o = settings.hud;
    this.u = this.u0 * clamp(o.scale || 1, 0.7, 1.4);
    this.lvl = HUD_DENSITY.includes(o.density) ? o.density : "full";
    this.opacity = clamp(o.opacity ?? 1, 0.2, 1);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, this.W, this.H);
  }

  // 표시 여부: 표시 수준 + 개별 토글
  vis(key) {
    if (this.lvl === "off") return false;
    if (this.lvl === "minimal" && !MINIMAL.has(key)) return false;
    if (this.simple && (this._cb ? HIDE_C : HIDE_N).has(key)) return false;
    return settings.hud[key] !== false;
  }
  // 불투명도(HUD 전체 설정값이 곱해짐)
  fade(k = 1) { this.g.globalAlpha = this.opacity * clamp(k, 0, 1); }

  cycleDensity() {
    const i = HUD_DENSITY.indexOf(this.lvl);
    this.lvl = settings.hud.density = HUD_DENSITY[(i + 1) % HUD_DENSITY.length];
    save();
    this.toast(`HUD 표시: ${HUD_DENSITY_NAMES[this.lvl]}`, "#9fd8ff", 1.1, 20);
  }

  // 동작의 버튼 이름: 키보드 "R 키" · 게임패드 "B 버튼"(종류별 글자) · 터치 "리셋 버튼"
  // withRo: 뒤에 '(으)로'를 붙여 돌려준다 ("R 키로" · "B 버튼으로")
  keyName(action, touchName = "", withRo = false) {
    const inp = this.inp;
    let s = touchName;
    if (inp && inp.device !== "touch") s = inp.device === "gamepad" ? `${inp.glyph(action)} 버튼` : `${inp.glyph(action)} 키`;
    return withRo ? s + (s.endsWith("키") ? "로" : "으로") : s;
  }

  // 게임패드 연결 표시 (비행 중 왼쪽 위 계기 줄 끝)
  _padChip() {
    const inp = this.inp, info = inp && inp.padInfo;
    if (!info) return;
    const u = this.u, L = this.L, txt = `🎮 ${PAD_SHORT[info.type] || "패드"}`;
    const x = L.l + (this.vis("battery") ? 108 * u : 0) + (this.vis("mode") ? (this.lvl === "full" ? 186 : 80) * u : 0), y = L.t - L.batH, h = 16 * u;
    this.g.font = `800 ${Math.max(10 * u, 8.5)}px ${FONT}`;
    const w = this.g.measureText(txt).width + 16 * u;
    this.fade(inp.device === "gamepad" ? 0.95 : 0.55);
    this.plate(x, y, w, h, { fill: PLATE_HI, skew: 0.3, lw: 2, accent: PAD_COLOR[info.type] });
    this.text(txt, x + w / 2 + 2 * u, y + h / 2 + 0.5 * u, { size: 10, align: "center", base: "middle", shadow: false });
    this.fade(1);
  }

  // ── 그리기 도구 ──
  text(s, x, y, o = {}) {
    const g = this.g, px = Math.max((o.size || 16) * this.u, 8.5);
    g.font = `${o.bold === false ? 600 : 800} ${px}px ${o.mono ? MONO : FONT}`;
    g.textAlign = o.align || "left";
    g.textBaseline = o.base || "alphabetic";
    if (o.shadow !== false) {
      // 만화풍 먹선 외곽 (큰 글자는 아래로 살짝 두껍게)
      g.lineJoin = "round"; g.strokeStyle = INK_A;
      g.lineWidth = Math.max(2.4, px * 0.2);
      if (px >= 24) g.strokeText(s, x, y + px * 0.06);
      g.strokeText(s, x, y);
    }
    g.fillStyle = o.color || "#fff";
    g.fillText(s, x, y);
  }

  // 현재 경로를 먹선 + 색선 이중으로 그린다
  stroke2(color, lw) {
    const g = this.g;
    g.lineJoin = "round"; g.lineCap = "round";
    g.lineWidth = lw + 3 * this.u; g.strokeStyle = INK_A; g.stroke();
    g.lineWidth = lw; g.strokeStyle = color; g.stroke();
  }
  // 현재 경로를 색으로 채우고 먹선을 두른다
  fill2(color, lw = 2.5) {
    const g = this.g;
    g.fillStyle = color; g.fill();
    g.lineJoin = "round"; g.lineWidth = lw * this.u; g.strokeStyle = INK; g.stroke();
  }

  panel(x, y, w, h, color = PLATE, r = 8) {
    const g = this.g;
    g.beginPath(); g.roundRect(x, y, w, h, r * this.u);
    g.fillStyle = color; g.fill();
    g.lineJoin = "round"; g.lineWidth = 2 * this.u; g.strokeStyle = INK; g.stroke();
  }

  // 기울어진 계기판(평행사변형). o: { accent, fill, skew, r, side }
  // 홀로그램 패널: 허공에 투사된 듯한 반투명 화면 (무전·설명용)
  //  o.col 색 · o.k 0→1 열림(가운데 선에서 위아래로 펼쳐짐) · o.t 시간(주사선 흐름) · o.emit 아래 투사점 [x,y]
  holo(x, y, w, h, o = {}) {
    const g = this.g, u = this.u, col = o.col || (_hdTone ? "#b9d6e2" : "#5ff0ff"), t = o.t || 0, k = Math.max(0, Math.min(1, o.k ?? 1));
    const cy = y + h / 2, hh = Math.max(2 * u, h * k);
    const fl = 0.35 + 0.65 * k;   // 열리는 만큼 서서히 (깜빡임 없음)
    const gx = 0;
    const X = x + gx, Y = cy - hh / 2;
    g.save();
    g.globalAlpha *= fl;
    if (o.emit) {   // 투사 빔: 투사점에서 패널 아래 모서리로 퍼지는 옅은 빛
      const [ex, ey] = o.emit, gr = g.createLinearGradient(0, ey, 0, Y + hh);
      gr.addColorStop(0, col + "00"); gr.addColorStop(1, col + "22");
      g.fillStyle = gr; g.beginPath(); g.moveTo(ex - 3 * u, ey); g.lineTo(X + w * 0.12, Y + hh); g.lineTo(X + w * 0.88, Y + hh); g.lineTo(ex + 3 * u, ey); g.closePath(); g.fill();
    }
    const bg = g.createLinearGradient(0, Y, 0, Y + hh);
    bg.addColorStop(0, col + "30"); bg.addColorStop(0.5, col + "14"); bg.addColorStop(1, col + "2a");
    g.fillStyle = bg; g.fillRect(X, Y, w, hh);
    g.save(); g.beginPath(); g.rect(X, Y, w, hh); g.clip();
    g.fillStyle = col + "18";   // 주사선 (아래로 천천히 흐름)
    const sp = 3 * u, off = (t * 18 * u) % sp;
    for (let yy = Y - sp + off; yy < Y + hh; yy += sp) g.fillRect(X, yy, w, Math.max(1, u * 0.9));
    const by = Y + ((t * 0.35) % 1) * hh * 1.4 - hh * 0.2, sb = g.createLinearGradient(0, by - 14 * u, 0, by + 14 * u);   // 훑고 지나가는 밝은 띠
    sb.addColorStop(0, col + "00"); sb.addColorStop(0.5, col + "26"); sb.addColorStop(1, col + "00");
    g.fillStyle = sb; g.fillRect(X, by - 14 * u, w, 28 * u);
    g.restore();
    g.shadowColor = col; g.shadowBlur = 10 * u * GLOW;
    g.strokeStyle = col + "aa"; g.lineWidth = 1.2 * u; g.strokeRect(X + 0.5, Y + 0.5, w - 1, hh - 1);
    const c = Math.min(14 * u, hh * 0.4); g.strokeStyle = col; g.lineWidth = 2.4 * u; g.beginPath();   // 모서리 꺾쇠
    for (const [px, py, dx, dy] of [[X, Y, 1, 1], [X + w, Y, -1, 1], [X, Y + hh, 1, -1], [X + w, Y + hh, -1, -1]]) { g.moveTo(px, py + dy * c); g.lineTo(px, py); g.lineTo(px + dx * c, py); }
    g.stroke();
    g.restore();
    return { y: Y, h: hh, fl, gx };
  }
  // 홀로그램 글자 (번지는 빛)
  holoText(s, x, y, o = {}) {
    const g = this.g; g.save(); g.shadowColor = o.glow || o.color || "#5ff0ff"; g.shadowBlur = (o.blur ?? 8) * this.u * GLOW;
    this.text(s, x, y, { ...o, shadow: false }); g.restore();
  }
  plate(x, y, w, h, o = {}) {
    const g = this.g, u = this.u, k = (o.skew ?? 0.22) * h, r = (o.r ?? 6) * u;
    const path = () => {
      g.beginPath();
      g.moveTo(x + k + r, y);
      g.arcTo(x + w, y, x + w - k, y + h, r);
      g.arcTo(x + w - k, y + h, x, y + h, r);
      g.arcTo(x, y + h, x + k, y, r);
      g.arcTo(x + k, y, x + w, y, r);
      g.closePath();
    };
    path();
    g.fillStyle = o.fill || PLATE; g.fill();
    if (o.accent) {
      // 한쪽 가장자리의 색 띠
      const aw = (o.aw ?? 5) * u, right = o.side === "right";
      g.save(); g.clip();
      g.fillStyle = o.accent;
      g.beginPath();
      if (right) { g.moveTo(x + w - k - aw, y + h); g.lineTo(x + w - aw, y); g.lineTo(x + w + 2, y); g.lineTo(x + w + 2, y + h); }
      else { g.moveTo(x - 2, y + h); g.lineTo(x - 2, y); g.lineTo(x + k + aw, y); g.lineTo(x + aw, y + h); }
      g.closePath(); g.fill();
      g.restore();
      path();
    }
    g.lineJoin = "round"; g.lineWidth = (o.lw ?? 2.5) * u; g.strokeStyle = o.stroke || INK; g.stroke();
  }

  bar(x, y, w, h, frac, color, bg = "rgba(10,15,28,0.62)") {
    const g = this.g, u = this.u, f = clamp(frac || 0, 0, 1), thick = h >= 5 * u;
    if (thick) { g.fillStyle = INK; g.fillRect(x - 1.5 * u, y - 1.5 * u, w + 3 * u, h + 3 * u); }
    g.fillStyle = bg; g.fillRect(x, y, w, h);
    g.fillStyle = color; g.fillRect(x, y, w * f, h);
    if (thick) { g.fillStyle = "rgba(255,255,255,0.3)"; g.fillRect(x, y, w * f, h * 0.36); }
  }

  // 칸으로 나뉜 게이지(스로틀·체력 등)
  segbar(x, y, w, h, frac, n, color, o = {}) {
    const g = this.g, u = this.u, gap = 2 * u, sw = (w - gap * (n - 1)) / n, f = clamp(frac || 0, 0, 1) * n, sk = (o.skew ?? 0.3) * h;
    for (let i = 0; i < n; i++) {
      const x0 = x + i * (sw + gap), k = clamp(f - i, 0, 1);
      g.beginPath();
      g.moveTo(x0 + sk, y); g.lineTo(x0 + sw + sk, y); g.lineTo(x0 + sw, y + h); g.lineTo(x0, y + h); g.closePath();
      g.fillStyle = INK; g.lineWidth = 2.5 * u; g.strokeStyle = INK; g.lineJoin = "round"; g.stroke();
      g.fillStyle = "rgba(255,255,255,0.13)"; g.fill();
      if (k > 0) {
        g.save(); g.clip();
        g.fillStyle = typeof color === "function" ? color(i / n) : color;
        g.fillRect(x0, y, (sw + sk) * k, h);
        g.fillStyle = "rgba(255,255,255,0.28)"; g.fillRect(x0, y, (sw + sk) * k, h * 0.38);
        g.restore();
      }
    }
  }

  // 화면 가운데 알림 글자. 전투 모드에서는 쓰지 않는다(사용자 결정: 가운데 안내 글자 없음 — this.quiet) — 비전투(레이스·비행훈련 등)만 표시
  toast(text, color = "#fff", dur = 1.6, size = 30) { if (this.quiet) return; this.toasts.push({ text, color, t: 0, dur, size }); if (this.toasts.length > 3) this.toasts.shift(); }
  feed(text, color = "#fff") { this.feedLines.push({ text, color, t: 0 }); if (this.feedLines.length > 6) this.feedLines.shift(); }

  // 월드 좌표 → 화면 좌표. 뒤쪽이면 front=false. (vx, vy, vz: 카메라 기준 방향)
  project(p, cam, out) {
    _v.copy(p).applyMatrix4(cam.matrixWorldInverse);
    const front = _v.z < 0;
    out.vx = _v.x; out.vy = _v.y; out.vz = _v.z;
    _v.applyMatrix4(cam.projectionMatrix);
    out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.front = front;
    out.on = front && out.x > 0 && out.x < this.W && out.y > 0 && out.y < this.H;
    return out;
  }

  // 화면 밖 목표의 방향각(화면 좌표계). 뒤쪽 목표는 좌우로 돌도록 수직 성분을 줄인다
  _dirAngle(s) {
    let vx = s.vx, vy = s.vy;
    if (!s.front) { vy *= 0.35; if (Math.abs(vx) < 1e-3 && Math.abs(vy) < 1e-3) vx = 1; }
    return Math.atan2(-vy, vx);
  }

  // 굵은 갈매기 화살표(＞) 하나. (x, y) 중심, a 방향
  chevron(x, y, a, size, color, lw = 0) {
    const g = this.g, u = this.u, s = size;
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath();
    g.moveTo(-s * 0.55, -s * 0.8); g.lineTo(s * 0.1, -s * 0.8); g.lineTo(s * 0.75, 0); g.lineTo(s * 0.1, s * 0.8); g.lineTo(-s * 0.55, s * 0.8); g.lineTo(s * 0.1, 0);
    g.closePath();
    g.fillStyle = color; g.fill();
    g.lineJoin = "round"; g.lineWidth = (lw || 2.5) * u; g.strokeStyle = INK; g.stroke();
    g.restore();
  }

  // 목표 마커: 화면 안이면 마름모+거리, 밖이면 가장자리 화살표
  marker(p, cam, color, label, dist) {
    const g = this.g, u = this.u, s = this._s, L = this.L;
    this.project(p, cam, s);
    if (this.lvl === "off") return s;
    const showDist = dist !== undefined && settings.hud.distance !== false;
    if (s.on) {
      // 또렷하게: 먹선 테두리 + 굵은 색선, 거리 숫자는 크게 흰색 (고정 — 깜빡임 없음)
      const k = this.mk || 1, r = 11 * u * k;
      g.beginPath(); g.moveTo(s.x, s.y - r); g.lineTo(s.x + r, s.y); g.lineTo(s.x, s.y + r); g.lineTo(s.x - r, s.y); g.closePath();
      this.stroke2(color, 3.5 * u * Math.min(k, 1.5));
      if (label) this.text(label, s.x, s.y - r - 7 * u, { size: 14 * k, align: "center", color });
      if (showDist) this.text(`${dist.toFixed(0)}m`, s.x, s.y + r + 18 * u * k, { size: 16 * k, align: "center", color: "#fff", mono: true });
    } else {
      const a = this._dirAngle(s), e = this.edgePt(a, this._e);
      const x = e.x, y = e.y, top = e.top, bot = e.bot;
      const k = this.mk || 1;
      this.chevron(x, y, a, 16 * u * k, color, 3);
      const tx = clamp(x - Math.cos(a) * 34 * u * k, 70 * u, this.W - 70 * u), ty = clamp(y - Math.sin(a) * 28 * u * k + 4 * u, top, this.H - bot);
      const txt = label && showDist ? `${label} ${dist.toFixed(0)}m` : label || (showDist ? `${dist.toFixed(0)}m` : "");
      if (txt) this.text(txt, tx, ty, { size: 14 * k, align: "center", color });
    }
    return s;
  }

  // 화면 가장자리 표지 자리: 방향각 a 로 뻗은 선이 안쪽 사각 테두리(위 계기판·아래 조종 영역 제외)와 만나는 점
  edgePt(a, out) {
    const u = this.u, L = this.L;
    const top = L.t + 104 * u, bot = this.H - L.b + 96 * u;
    const cx = this.W / 2, cy = (top + this.H - bot) / 2;
    const hw = this.W / 2 - 54 * u - Math.max(this.safe.l, this.safe.r), hh = (this.H - bot - top) / 2;
    const k = Math.min(hw / Math.abs(Math.cos(a) || 1e-6), hh / Math.abs(Math.sin(a) || 1e-6));
    out.x = cx + Math.cos(a) * k; out.y = cy + Math.sin(a) * k; out.top = top; out.bot = bot;
    return out;
  }

  // 대상 주위 사각 브래킷
  bracket(p, cam, radius, color, label, k = 1, lw = 2) {
    const s = this._s2;
    this.project(p, cam, s);
    if (!s.on || this.lvl === "off") return null;
    const d = cam.position.distanceTo(p);
    const px = clamp((radius / Math.max(d, 0.5)) * (this.H / (2 * Math.tan((cam.fov * Math.PI) / 360))), 10 * this.u * k, this.H * 0.4);
    const g = this.g, c = px * 0.4;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const sx = i === 0 || i === 3 ? -1 : 1, sy = i < 2 ? -1 : 1;
      g.moveTo(s.x + sx * px, s.y + sy * (px - c)); g.lineTo(s.x + sx * px, s.y + sy * px); g.lineTo(s.x + sx * (px - c), s.y + sy * px);
    }
    this.stroke2(color, lw * this.u);
    if (label) this.text(label, s.x, s.y - px - 7 * this.u * k, { size: 12 * k, align: "center", color });
    s.px = px;
    return s;
  }

  // 방향 안내: 화면 중심 둘레에서 목표 쪽으로 흐르는 큰 화살표(＞＞＞) + 방향·거리.
  // o: { color, label, dist, pop(0..1 통과 직후 강조), force(화면 안이어도 표시) }  → 투영 결과 반환
  cue(p, cam, o = {}) {
    const g = this.g, u = this.u, W = this.W, H = this.H, s = this._s3, L = this.L;
    this.project(p, cam, s);
    if (this.lvl === "off") return s;
    const color = o.color || HC.ok, pop = o.pop || 0;
    const cx = L.cx, cy = L.cy;
    const R = Math.min(H * 0.27, 132 * u);
    if (s.on) {
      // 화면 안: 강조 중일 때만 중심 → 목표로 흐르는 화살표
      const dx = s.x - cx, dy = s.y - cy, d = Math.hypot(dx, dy);
      if (!o.force || d < 96 * u) return s;
      const a = Math.atan2(dy, dx), n = Math.min(4, Math.floor((d - 60 * u) / (26 * u)));
      const ph = (this.t * 2.2) % 1;
      for (let i = 0; i < n; i++) {
        const r = 44 * u + (i + ph) * (d - 74 * u) / Math.max(1, n);
        this.fade((0.35 + 0.65 * ((i + ph) / n)) * Math.min(1, pop * 3 + 0.25));
        this.chevron(cx + Math.cos(a) * r, cy + Math.sin(a) * r, a, 9 * u, color, 2);
      }
      this.fade(1);
      return s;
    }
    if (o.big) return this._bigCue(s, o, color);   // 돌파 작전 이동 단계: 크고 움직이지 않는 화살표 + 거리 + 화면 가장자리 표지
    const a = this._dirAngle(s);
    // 방향 낱말
    const len = Math.hypot(s.vx, s.vy, s.vz) || 1, fwd = -s.vz / len;
    let word;
    if (fwd < -0.15) word = s.vx < 0 ? "뒤 ↶ 왼쪽으로" : "뒤 ↷ 오른쪽으로";
    else if (Math.abs(s.vx) >= Math.abs(s.vy)) word = s.vx < 0 ? "왼쪽" : "오른쪽";
    else word = s.vy > 0 ? "위쪽" : "아래쪽";
    const ca = Math.cos(a), sa = Math.sin(a);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 9), big = 1 + pop * 0.5;
    const ph = (this.t * 2.4) % 1;
    for (let i = 0; i < 3; i++) {
      const r = R + (i - 1 + ph) * 20 * u * big;
      const k = i + ph;                                  // 0..3 바깥으로 흐름
      this.fade(clamp(k < 1 ? k : 3 - k, 0.15, 1));
      this.chevron(cx + ca * r, cy + sa * r, a, (15 + pulse * 2) * u * big, i === 1 ? "#ffffff" : color, 3);
    }
    this.fade(1);
    if (o.bare) return s;                                // 글자 표지 없이 화살표만 (돌파 작전: 길 안내는 그때그때 한 줄로)
    // 방향·거리 표지
    const showDist = o.dist !== undefined && settings.hud.distance !== false;
    const txt = `${o.label ? o.label + " · " : ""}${word}${showDist ? ` · ${o.dist.toFixed(0)}m` : ""}`;
    g.font = `800 ${Math.max(13 * u, 8.5)}px ${FONT}`;
    const tw = g.measureText(txt).width + 26 * u, th = 24 * u;
    const lr = R + 54 * u * big;
    const lx = clamp(cx + ca * lr * 0.86, L.l + tw / 2, L.r - tw / 2), ly = clamp(cy + sa * lr * 0.86 + (Math.abs(sa) < 0.5 ? 34 * u : 0), L.t + 96 * u, H - 110 * u);
    this.plate(lx - tw / 2, ly - th / 2, tw, th, { fill: PLATE_HI, accent: color, skew: 0.3 });
    this.text(txt, lx + 3 * u, ly + 1 * u, { size: 13, align: "center", base: "middle", color: "#fff", shadow: false });
    return s;
  }

  // 지금 목표 (위 가운데, 나침반 바로 위 — 예전 위 가운데 목표·작전 판 모양: 기운 판 + 색 띠 + 흰 글자). 늘 떠 있다
  //  (나침반 아래는 오른쪽 위 적 소개 줄·장치 막대·보스 체력 바가 쓰므로 그 위 빈자리에 둔다)
  //  작은 표지(임무 아이콘 · 구역 n/N) + 목표 "다음 구역 340m" · "연쇄 1/3" · "거점 사수 40%" · "보스 격파"
  //  고정 색·고정 자리, 서서히 나타나기·깜빡임 없음. 아래에 쌓이는 것(장치 막대·보스 체력 바)은 objRect / topEnd 를 보고 내려간다
  //  터치: 오른쪽 위 버튼 줄과 겹치지 않게 폭을 줄인다 (모자라면 표지를 빼고, 그래도 모자라면 글자를 줄인다)
  objLine(text, color = "#e8f4ff", tag = "") {
    if (!text || this.lvl === "off") return;
    const u = this.u, L = this.L, g = this.g;
    let half = Math.min(250 * u, L.cx - L.l);
    if (L.touch) {   // 오른쪽 위 터치 버튼 줄의 왼쪽 끝 (1초마다 다시 잰다 — 버튼을 옮길 수 있다). 판이 그 줄보다 아래면 상관없다
      if (!(this.t - (this._tbT ?? -9) < 1)) { this._tbT = this.t; const e = typeof document !== "undefined" && document.querySelector("#touch:not([hidden]) .tbtns.top"); const r = e && gameRect(e); this._tbL = r && r.width ? r.left : 0; }
      if (this._tbL > L.cx) half = Math.min(half, this._tbL - L.cx - 8);
    }
    const th = Math.max(26 * u, 18), pad = 12 * u, gap = 8 * u;
    let size = 15, tsz = 11;
    const fs = (sz, b) => `${b ? 800 : 600} ${Math.max(sz * u, 8.5)}px ${FONT}`;
    const mw = () => { g.font = fs(size, true); const a = g.measureText(text).width; g.font = fs(tsz); return [a, tag ? g.measureText(tag).width : 0]; };
    let [w1, w2] = mw();
    const total = () => w1 + (tag ? w2 + gap : 0) + pad * 2;
    if (total() > half * 2) { tag = ""; w2 = 0; }
    while (total() > half * 2 && size > 11) { size -= 0.5; [w1, w2] = mw(); }
    const w = total(), x = L.cx - w / 2, y = L.t + 3 * u;
    this.plate(x, y, w, th, { fill: PLATE_HI, accent: color, skew: 0.2, lw: 2, aw: 4 });
    let tx = x + pad + 2 * u;
    if (tag) { this.text(tag, tx, y + th / 2 + 1 * u, { size: tsz, base: "middle", bold: false, color: "#9fb4c8", shadow: false }); tx += w2 + gap; }
    this.text(text, tx, y + th / 2 + 1 * u, { size, base: "middle", color: "#fff", shadow: false });
    this.objRect = { x, y, w, h: th };
    this.topEnd = Math.max(this.topEnd || 0, y + th);
  }

  // 큰 방향 화살표 (화면 밖·뒤에 있는 목표): 조준선 둘레에 굵은 화살표 하나 + 그 옆에 거리(숫자 m)만,
  //  그리고 그 방향 화면 가장자리에 작은 삼각 표지. 흐름·맥동·깜빡임 없이 고정
  _bigCue(s, o, color) {
    const g = this.g, u = this.u, L = this.L, H = this.H, a = this._dirAngle(s), ca = Math.cos(a), sa = Math.sin(a);
    const R = Math.min(H * 0.24, 112 * u), sz = 30 * u, x = L.cx + ca * R, y = L.cy + sa * R;
    // 굵은 화살표 (꼬리 달린 화살촉)
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath();
    g.moveTo(sz * 0.75, 0); g.lineTo(-sz * 0.05, -sz * 0.62); g.lineTo(-sz * 0.05, -sz * 0.24); g.lineTo(-sz * 0.7, -sz * 0.24);
    g.lineTo(-sz * 0.7, sz * 0.24); g.lineTo(-sz * 0.05, sz * 0.24); g.lineTo(-sz * 0.05, sz * 0.62); g.closePath();
    g.fillStyle = color; g.fill();
    g.lineJoin = "round"; g.lineWidth = 3 * u; g.strokeStyle = INK; g.stroke();
    g.restore();
    // 거리: 화살표 바깥쪽 옆 (위아래를 가리킬 때는 옆으로, 좌우일 때는 아래로 비켜 화살표와 겹치지 않게)
    if (o.dist !== undefined && settings.hud.distance !== false) {
      const txt = o.dist >= 1000 ? `${(o.dist / 1000).toFixed(1)}km` : `${Math.round(o.dist)}m`;
      const side = Math.abs(ca) > 0.55, tx = side ? x - ca * 4 * u : x + 30 * u, ty = side ? y + 30 * u : y;
      g.font = `800 ${Math.max(16 * u, 9)}px ${MONO}`;
      const tw = g.measureText(txt).width + 16 * u, th = 24 * u, bx = clamp(side ? tx - tw / 2 : tx, L.l, L.r - tw), by = clamp(ty - th / 2, L.t, H - th);
      this.plate(bx, by, tw, th, { fill: PLATE_HI, accent: color, skew: 0.2, lw: 2 });
      this.text(txt, bx + tw / 2 + 2 * u, by + th / 2 + 1 * u, { size: 16, align: "center", base: "middle", mono: true, color: "#fff", shadow: false });
    }
    // 화면 가장자리 표지
    const e = this.edgePt(a, this._e || (this._e = {})), es = 13 * u;
    g.save(); g.translate(e.x, e.y); g.rotate(a);
    g.beginPath(); g.moveTo(es, 0); g.lineTo(-es * 0.7, -es * 0.85); g.lineTo(-es * 0.7, es * 0.85); g.closePath();
    g.fillStyle = color; g.fill(); g.lineJoin = "round"; g.lineWidth = 2.5 * u; g.strokeStyle = INK; g.stroke();
    g.restore();
    return s;
  }

  // 위 가운데 시계판
  timer(str, color = "#fff", accent = null) {
    const u = this.u, L = this.L, w = 172 * u, h = 40 * u;
    this.plate(L.cx - w / 2, L.t, w, h, { fill: PLATE_HI, skew: 0.16, accent });
    this.text(str, L.cx, L.t + 21 * u, { size: 28, align: "center", base: "middle", mono: true, color, shadow: false });
  }

  // ── 프레임별 배치 ──
  _layout(session) {
    const u = this.u, W = this.W, H = this.H, sf = this.safe, L = this.L;
    const game = session && session.game;
    this._cb = !!(session && session.mode.combat); this.simple = settings.hud.simple !== false && !!session && session.cfg.mode !== "training";
    const touch = !!game && (game.input.device === "touch" || !!(game.touchWanted && game.touchWanted()));
    L.touch = touch; L.combat = !!(session && session.mode.combat);
    L.cx = W / 2; L.cy = H / 2;
    L.l = sf.l + 14 * u; L.r = W - sf.r - 14 * u; L.t = sf.t + 8 * u; L.b = H - sf.b - 10 * u;
    L.batH = this.vis("battery") || this.vis("mode") ? 22 * u : 0; L.t += L.batH;   // 배터리 줄만큼 위쪽 판들을 내린다
    L.roW = 94 * u;                                              // 속도·고도 판 너비
    L.trY = touch ? Math.max(L.t, sf.t + 52) : L.t;          // 오른쪽 위: 터치 버튼 아래부터
    L.compassY = L.t + 46 * u; L.subY = L.t + 74 * u;        // 나침반 / 그 아래 모드별 표시줄
    L.tapeX = (touch ? 176 : 248) * u; L.tapeH = (touch ? 150 : 190) * u;
    // 아래 가운데 조종 콘솔: [왼 스틱][모드·스로틀][오른 스틱]
    L.conM = (L.combat ? 230 : 128) * u; L.stick = 52 * u; L.conGap = 10 * u;   // 전투 중에는 가운데에 큰 체력바
    L.sticks = this.vis("sticks") && !touch;                  // 터치 중에는 화면 스틱이 대신 보인다
    L.conHalf = L.conM / 2 + (L.sticks ? L.conGap + L.stick : 0);
    L.conTop = L.b - 52 * u;
    // 전투 상태판·레이더 자리 (터치: 엄지를 피해 가운데·오른쪽 위로)
    if (touch) {
      L.statusX = L.cx - L.conHalf - L.conGap * 1.8 - L.roW - 12 * u; L.statusRight = true; L.statusW = 168 * u;
      L.radarR = clamp(60 * u, 38, 66);
      L.radarX = W - sf.r - 108 - L.radarR; L.radarY = sf.t + 54 + L.radarR;
      L.feedX = L.radarX - L.radarR - 12; L.feedY = sf.t + 62;
    } else {
      L.statusX = L.l; L.statusRight = false; L.statusW = 196 * u;
      L.radarR = 60 * u; L.radarX = L.r - L.radarR; L.radarY = L.b - L.radarR;
      L.feedX = L.r; L.feedY = L.t + 112 * u;
    }
    return L;
  }

  // ── 공통 비행 계기 ──
  drawFlight(session, dt) {
    hudTone(hdWants());
    const pl = session.player, b = pl.body, cam = session.camera, inp = session.game.input;
    this.inp = inp;
    this.t += dt;
    this.quiet = !!session.mode.combat;
    if (this.quiet && this.toasts.length) this.toasts.length = 0;
    if (this._sayS !== session) { this._sayS = session; this._say = this._sayQ = null; }
    // HUD 표시 수준 전환 요청 (H 키·터치 버튼)
    let cyc = false;
    while (inp.take("hud")) cyc = true;
    if (cyc) this.cycleDensity();
    this._layout(session);
    this.fade(1);
    // 조종석 효과 (1인칭 시점): HUD 맨 아래층
    if (pl.camMode === "fpv") { if (this._ckS !== session) { this._ckS = session; this.cockpit = new Cockpit(); } this.cockpit.draw(this, session, dt); this.fade(1); }
    this.obj = null; this.objRect = null; this.topEndPrev = this.topEnd || 0; this.topEnd = 0;   // topEnd: 위 가운데에 쌓인 판의 아래 끝 (보스 체력 바가 그 아래로 — 다음 프레임에 읽는다)
    if (this.lvl === "off") { this._warnings(session); return; }

    const mode = session.mode;
    const ob = mode.hudObjective ? mode.hudObjective() : null;
    if (ob && ob.pos) { this.obj = ob; this.objDist = ob.dist !== undefined ? ob.dist : ob.pos.distanceTo(b.pos); }

    const k = Math.min(1, dt * 12);
    const alt = Math.max(0, b.pos.y - (session.world.fwSky ? 0 : session.world.h(b.pos.x, b.pos.z)));
    this._spd += (b.speed * 3.6 - this._spd) * k;
    this._alt += (alt - this._alt) * k;
    this._vs += (b.vel.y - this._vs) * Math.min(1, dt * 6);

    const fpv = pl.camMode === "fpv";
    if (this.vis("horizon")) { if (fpv) this._ladder(cam); else this._attitude(b); }
    if (fpv && !mode.combat && this.vis("reticle")) this._boresight();
    if (this.vis("speed")) this._tape(-1, this._spd, SPEED_TAPE);
    if (this.vis("altitude")) { ALT_TAPE.max = session.world.ceiling - (b.pos.y - alt); this._tape(1, this._alt, ALT_TAPE, this._vs); }
    if (this.vis("compass")) this._compass(b);
    if (this.vis("battery")) this._battery(pl);
    if (this.vis("mode")) this._modeBadge(pl);
    if (this.vis("battery") || this.vis("mode")) this._padChip();
    this._console(session, dt);
    if (this.obj && this.obj.pill !== false && this.vis("distance")) this._distance(this.obj, this.objDist);
    if (this._say) this._sayDraw(dt);
    if (session.world.def.hudHint) session.world.def.hudHint(this, session);   // 맵별 고정 안내 (네온 시티 지하: 가까운 지상 출구)
    this._warnings(session);
  }

  // 속도·고도 판: 화면을 가리지 않게 아래쪽 조종 콘솔 양옆에 나란히 둔다. side: -1 왼쪽 / +1 오른쪽
  _tape(side, value, o, trend) {
    const u = this.u, L = this.L, w = L.roW, h = 44 * u;
    const gap = L.conGap * 1.8, x0 = side < 0 ? L.cx - L.conHalf - gap - w : L.cx + L.conHalf + gap, y0 = L.b - h;
    this.plate(x0, y0, w, h, { fill: PLATE, accent: o.color, skew: 0.12 });
    const txt = value >= 99.5 || o.int ? value.toFixed(0) : value.toFixed(1);
    this.text(o.label, x0 + 10 * u, y0 + 11 * u, { size: 9, base: "middle", color: o.color });
    this.text(txt, x0 + w - 30 * u, y0 + 30 * u, { size: 19, align: "right", base: "middle", mono: true });
    this.text(o.unit, x0 + w - 27 * u, y0 + 32 * u, { size: 10, base: "middle", color: HC.dim });
    if (trend !== undefined && Math.abs(trend) > 0.6) {
      const up = trend > 0;
      this.text(`${up ? "▲" : "▼"}${Math.abs(trend).toFixed(1)}`, x0 + w - 8 * u, y0 + 13 * u, { size: 9, align: "right", base: "middle", color: up ? HC.ok : HC.orange, mono: true });
    }
  }

  // 배터리 잔량 (왼쪽 위)
  _battery(pl) {
    const g = this.g, u = this.u, L = this.L, k = clamp(pl.battery ?? 1, 0, 1);
    const x = L.l, y = L.t - L.batH, w = 54 * u, h = 15 * u;
    const col = k > 0.4 ? HC.ok : k > 0.18 ? HC.gold : HC.warn;
    // 부족해도 깜빡이지 않는다 (빨간색으로만 알림 — 깜빡임에 민감한 사용자)
    g.beginPath(); g.roundRect(x, y, w, h, 3 * u); g.roundRect(x + w, y + h * 0.28, 4 * u, h * 0.44, 1.5 * u);
    g.fillStyle = PLATE; g.fill(); g.lineWidth = 2.5 * u; g.strokeStyle = INK; g.stroke();
    g.fillStyle = col; g.fillRect(x + 3 * u, y + 3 * u, (w - 6 * u) * k, h - 6 * u);
    this.text(`${Math.round(k * 100)}%`, x + w + 10 * u, y + h / 2 + 0.5 * u, { size: 12, base: "middle", mono: true, color: col });
  }

  // 비행 모드 배지: 배터리 오른쪽 (배터리를 끄면 그 자리)
  _modeBadge(pl) {
    const u = this.u, L = this.L, info = FLIGHT_MODE_INFO[pl.flightMode] || FLIGHT_MODE_INFO.LOITER;
    const x = L.l + (this.vis("battery") ? 108 * u : 0), y = L.t - L.batH - (L.batH ? 0 : 0), w = 70 * u, h = 16 * u;
    this.plate(x, y, w, h, { fill: MODE_COLOR[pl.flightMode] || MODE_COLOR.LOITER, skew: 0.3, lw: 2 });
    this.text(info.label, x + w / 2, y + h / 2 + 0.5 * u, { size: 11, align: "center", base: "middle", shadow: false });
    if (this.lvl === "full" && !L.touch) this.text(`MODE ${settings.stickMode} · ${CAM_SHORT[pl.camMode] || ""}`, x + w + 8 * u, y + h / 2 + 0.5 * u, { size: 10, base: "middle", color: HC.dim });
  }

  // 나침반 띠 + 목표 방위: 바탕 판 없이 가는 눈금과 동서남북 글자만, 반투명 (밝은 하늘 위에서도 읽히게 옅은 그림자)
  _compass(b) {
    const g = this.g, u = this.u, L = this.L, w = 220 * u, h = 16 * u, x0 = L.cx - w / 2, y0 = L.compassY, ym = y0 + h / 2;
    const deg = ((-b.heading / DEG) % 360 + 360) % 360, span = 120, ppd = w / span;
    const a0g = g.globalAlpha;
    g.save();
    g.beginPath(); g.rect(x0, y0 - 8 * u, w, h + 16 * u); g.clip();
    // 양끝으로 갈수록 흐려지게: 가운데 0.45 → 끝 0
    g.beginPath();
    const a0 = Math.ceil((deg - span / 2) / 15) * 15;
    for (let a = a0; a <= deg + span / 2; a += 15) {
      const aa = ((a % 360) + 360) % 360;
      if (aa % 90 === 0) continue;
      const x = L.cx + (a - deg) * ppd, hh = aa % 45 === 0 ? 5 : 3;
      g.moveTo(x, y0 + h); g.lineTo(x, y0 + h - hh * u);
    }
    this.thin("rgba(255,255,255,0.9)", 1.1 * u, 0.42);
    for (let a = Math.ceil((deg - span / 2) / 90) * 90; a <= deg + span / 2; a += 90) {
      const aa = ((a % 360) + 360) % 360, x = L.cx + (a - deg) * ppd, c = COMPASS[aa], e = 1 - Math.min(1, Math.abs(a - deg) / (span / 2));
      g.globalAlpha = a0g * (0.25 + 0.3 * e);
      this.softText(c, x, ym + 1 * u, { size: 11, align: "center", base: "middle", color: aa === 0 ? "#ffb0a6" : "#fff" });
    }
    g.restore();
    g.globalAlpha = a0g;
    // 기수 표시: 가는 세로 눈금
    g.beginPath(); g.moveTo(L.cx, y0 - 3 * u); g.lineTo(L.cx, y0 + h + 1 * u);
    this.thin(HC.gold, 1.4 * u, 0.6);
    // 목표 방위 표시 (작은 삼각)
    const ob = this.obj;
    if (ob) {
      const brg = Math.atan2(ob.pos.x - b.pos.x, -(ob.pos.z - b.pos.z)) / DEG;
      let rel = ((brg - deg) % 360 + 540) % 360 - 180;
      const edge = Math.abs(rel) > span / 2 - 4;
      rel = clamp(rel, -span / 2 + 4, span / 2 - 4);
      const x = L.cx + rel * ppd, y = y0 + h + 3 * u, s = 4.5 * u;
      g.beginPath();
      if (edge) { const d = Math.sign(rel); g.moveTo(x + d * s, y + s * 0.2); g.lineTo(x - d * s * 0.6, y - s * 0.8); g.lineTo(x - d * s * 0.6, y + s * 1.2); }
      else { g.moveTo(x, y - s); g.lineTo(x + s * 0.85, y + s * 0.5); g.lineTo(x - s * 0.85, y + s * 0.5); }
      g.closePath();
      g.globalAlpha = a0g * 0.7; g.fillStyle = ob.color || HC.ok; g.fill();
      g.globalAlpha = a0g;
    }
  }

  // 가는 선: 옅은 어두운 테두리(밝은 하늘 대비) + 색선, 불투명도 a (HUD 전체 불투명도에 곱해짐)
  thin(color, lw, a = 0.45) {
    const g = this.g, a0 = g.globalAlpha;
    g.lineJoin = "round"; g.lineCap = "round";
    g.globalAlpha = a0 * a * 0.55; g.lineWidth = lw + 1.6 * this.u; g.strokeStyle = "rgba(0,0,0,0.6)"; g.stroke();
    g.globalAlpha = a0 * a; g.lineWidth = lw; g.strokeStyle = color; g.stroke();
    g.globalAlpha = a0;
  }
  // 가벼운 글자: 굵은 먹선 대신 옅은 그림자
  softText(s, x, y, o = {}) {
    const g = this.g, px = Math.max((o.size || 12) * this.u, 8.5);
    g.font = `${o.weight || 700} ${px}px ${o.mono ? MONO : FONT}`;
    g.textAlign = o.align || "left"; g.textBaseline = o.base || "alphabetic";
    g.shadowColor = "rgba(0,0,0,0.75)"; g.shadowBlur = 3 * this.u; g.shadowOffsetY = 0.5 * this.u;
    g.fillStyle = o.color || "#fff"; g.fillText(s, x, y);
    g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0;
  }

  // FPV: 수평선 + 피치 사다리 + 기울기 눈금 — 가는 선·반투명(~0.4), 숫자는 20° 간격만 작게
  _ladder(cam) {
    const g = this.g, u = this.u, L = this.L;
    _e.setFromQuaternion(cam.quaternion, "YXZ");
    const ppr = (this.H / 2) / Math.tan((cam.fov * Math.PI) / 360), pitch = _e.x, roll = _e.z;
    const R = Math.min(L.tapeX - 62 * u, 122 * u);
    const a0 = g.globalAlpha;
    g.save();
    g.translate(L.cx, L.cy);
    g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip();
    g.rotate(-roll);
    const yAt = (a) => Math.tan(clamp(pitch - a, -1.4, 1.4)) * ppr;
    // 사다리(10° 간격, 짧은 가로선 + 끝 눈금)
    g.beginPath();
    const kc = Math.round(pitch / DEG / 10);
    for (let k = kc - 2; k <= kc + 2; k++) {
      if (k === 0 || Math.abs(k) > 8) continue;
      const y = yAt(k * 10 * DEG);
      if (Math.abs(y) > R - 6 * u) continue;
      const tick = (k > 0 ? 4 : -4) * u;
      g.moveTo(-50 * u, y + tick); g.lineTo(-50 * u, y); g.lineTo(-30 * u, y);
      g.moveTo(50 * u, y + tick); g.lineTo(50 * u, y); g.lineTo(30 * u, y);
    }
    this.thin("#ffffff", 1.1 * u, 0.38);
    for (let k = kc - 2; k <= kc + 2; k++) {
      if (k === 0 || k % 2 || Math.abs(k) > 8) continue;
      const y = yAt(k * 10 * DEG);
      if (Math.hypot(70 * u, y) > R) continue;
      g.globalAlpha = a0 * 0.4;
      this.softText(String(Math.abs(k * 10)), 55 * u, y, { size: 9, base: "middle", mono: true, weight: 600, color: "#e8f4ff" });
    }
    g.globalAlpha = a0;
    // 수평선
    const y0 = yAt(0);
    if (Math.abs(y0) < R) {
      g.beginPath(); g.moveTo(-R, y0); g.lineTo(-30 * u, y0); g.moveTo(30 * u, y0); g.lineTo(R, y0);
      this.thin(HC.cyan, 1.4 * u, 0.5);
    }
    g.restore();
    // 기울기 눈금(고정) + 하늘 지시 삼각형
    g.save();
    g.translate(L.cx, L.cy);
    const Rb = R + 8 * u;
    g.beginPath();
    for (let i = -3; i <= 3; i++) {
      const a = -Math.PI / 2 + i * 15 * DEG, r1 = Rb, r2 = Rb + (i % 2 === 0 ? 6 : 3.5) * u;
      g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    }
    this.thin("#ffffff", 1.1 * u, 0.38);
    g.rotate(-clamp(roll, -Math.PI / 4 - 0.1, Math.PI / 4 + 0.1));
    g.beginPath(); g.moveTo(0, -Rb + 2 * u); g.lineTo(-4 * u, -Rb + 9 * u); g.lineTo(4 * u, -Rb + 9 * u); g.closePath();
    g.globalAlpha = a0 * 0.55; g.fillStyle = Math.abs(roll) > 50 * DEG ? HC.orange : HC.gold; g.fill();
    g.globalAlpha = a0;
    g.restore();
  }

  // 3인칭·지상 시점: 작은 자세계(기체의 피치·롤)
  _attitude(b) {
    const g = this.g, u = this.u, L = this.L, r = 21 * u, cx = L.cx, cy = L.conTop - r - 24 * u;
    _e.setFromQuaternion(b.quat, "YXZ");
    g.save();
    g.translate(cx, cy);
    g.beginPath(); g.arc(0, 0, r, 0, 7);
    g.save(); g.clip();
    g.rotate(-_e.z);
    const y = clamp(_e.x / (50 * DEG), -1, 1) * r;
    g.fillStyle = "rgba(58,160,255,0.85)"; g.fillRect(-r * 2, -r * 2, r * 4, r * 2 + y);
    g.fillStyle = "rgba(150,92,48,0.9)"; g.fillRect(-r * 2, y, r * 4, r * 2);
    g.fillStyle = "#fff"; g.fillRect(-r * 2, y - 1 * u, r * 4, 2 * u);
    g.restore();
    g.beginPath(); g.arc(0, 0, r, 0, 7);
    g.lineWidth = 3 * u; g.strokeStyle = INK; g.stroke();
    // 기체 기준선
    g.beginPath(); g.moveTo(-r * 0.7, 0); g.lineTo(-r * 0.25, 0); g.moveTo(r * 0.25, 0); g.lineTo(r * 0.7, 0);
    this.stroke2(HC.gold, 2.5 * u);
    g.fillStyle = HC.gold; g.beginPath(); g.arc(0, 0, 2.2 * u, 0, 7); g.fill();
    g.restore();
  }

  // FPV 중심 조준 표시(비전투)
  _boresight() {
    const g = this.g, u = this.u, L = this.L;
    g.beginPath();
    g.moveTo(L.cx - 22 * u, L.cy); g.lineTo(L.cx - 9 * u, L.cy);
    g.moveTo(L.cx + 9 * u, L.cy); g.lineTo(L.cx + 22 * u, L.cy);
    g.moveTo(L.cx, L.cy - 9 * u); g.lineTo(L.cx, L.cy - 15 * u);
    g.moveTo(L.cx + 5 * u, L.cy); g.arc(L.cx, L.cy, 5 * u, 0, Math.PI * 2);
    this.thin(HC.gold, 1.4 * u, 0.6);
  }

  // 스킬 게이지 바: 체력바 바로 아래. 채워진 양 = 게이지, 눈금 = 발동에 필요한 양, 발동 중엔 남은 시간이 흰 띠로 줄어든다
  _skillBar(sk, x, y, w, h, session) {
    const g = this.g, u = this.u, d = sk.def, col = "#" + d.color.toString(16).padStart(6, "0"), t = this.t;
    const ready = sk.ready(), A = sk.active, k = clamp(sk.gauge / 100, 0, 1);
    const shake = sk.denyT > 0 ? Math.sin(sk.denyT * 60) * 3 * u * sk.denyT * 2 : 0;
    x += shake;
    this.plate(x, y, w, h, { fill: ready ? "rgba(14,20,38,0.96)" : "rgba(10,14,28,0.92)", accent: ready || A ? col : "#5d6a85", skew: 0.18, lw: 2.5 });
    this.text(`${d.icon} ${d.name || "스킬"}`.slice(0, 7), x + 36 * u, y + h / 2 + 1 * u, { size: 13, align: "center", base: "middle", color: ready || A ? col : "#b4c0d6", shadow: false });
    const bx = x + 70 * u, bw = w - 142 * u, bh = 14 * u, by = y + (h - bh) / 2;
    g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(bx - 2 * u, by - 2 * u, bw + 4 * u, bh + 4 * u);
    g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(bx, by, bw, bh);
    // 채움: 준비되면 스킬 색으로 빛나며 물결, 아니면 회청색
    if (k > 0) {
      g.fillStyle = ready ? col : A ? "rgba(150,165,190,0.45)" : "#7f93b8"; g.fillRect(bx, by, bw * k, bh);
      if (ready) { g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(bx, by, bw * k, bh * 0.4); }   // 준비: 고정 밝은 띠 (흐르는 반짝임 없음)
    }
    if (A && A.dur) { g.fillStyle = "#ffffff"; g.fillRect(bx, by + bh * 0.25, bw * clamp(1 - A.t / A.dur, 0, 1), bh * 0.5); }
    // 필요량 눈금
    const cx = bx + bw * (d.cost / 100);
    g.fillStyle = INK; g.fillRect(cx - 2 * u, by - 5 * u, 4 * u, bh + 10 * u);
    g.fillStyle = ready ? "#fff" : col; g.fillRect(cx - 1 * u, by - 4 * u, 2 * u, bh + 8 * u);
    // 스킬 강화 레벨: 게이지 왼쪽 끝의 작은 표
    if (sk.lv) { const lw = 30 * u; g.fillStyle = INK; g.fillRect(bx, by, lw, bh); g.fillStyle = sk.lv >= 5 ? "#ffe9a0" : sk.lv >= 3 ? col : "#c9d3e2"; g.fillRect(bx, by + bh - 2 * u, lw, 2 * u); this.text(`Lv${sk.lv}`, bx + lw / 2, by + bh / 2, { size: 10.5, align: "center", base: "middle", color: sk.lv >= 5 ? "#ffe9a0" : "#fff", shadow: false }); }
    const lab = A ? "발동 중" : ready ? `${session.game.input.glyph ? session.game.input.glyph("skill") : "X"} 발동!` : "";   // % 는 체력바 위에 (_skillPct)
    this.text(lab, x + w - 14 * u, y + h / 2 + 1 * u, { size: ready ? 14 : 13, align: "right", base: "middle", color: ready ? col : A ? "#fff" : "#c9d3e2", shadow: false });
  }

  // 스킬 게이지 %: 체력바 바로 위 작은 한 줄 (아이콘 + 숫자, 발동에 필요한 양 = 100%). 준비되면 스킬 색, 발동 중엔 흰색
  _skillPct(sk, x, y) {
    const col = "#" + sk.def.color.toString(16).padStart(6, "0"), ready = sk.ready(), A = sk.active;
    const pct = Math.min(100, Math.floor((sk.gauge / Math.max(1, sk.def.cost)) * 100));
    const c = ready ? col : A ? "#ffffff" : "#c9d3e2";
    this.text(sk.def.icon, x, y, { size: 12, base: "middle", color: ready || A ? col : "#9aa8bc" });
    this.text(`${pct}%`, x + 16 * this.u, y, { size: 12, base: "middle", mono: true, color: c });
  }

  // 아래 가운데 콘솔: 스틱 모니터 + 비행 모드 배지 + 스로틀 게이지
  _console(session, dt) {
    const g = this.g, u = this.u, L = this.L, pl = session.player, b = pl.body;
    const cb = session.mode.combat, me = cb && cb.player;
    if (me) {
      // 체력바: 아래 가운데에 크게. 실드는 하늘색 띠로 겹치고, 25% 이하면 바탕이 붉어진다(깜빡임 없음)
      const k = clamp(me.hp / me.maxHp, 0, 1), low = k <= 0.25, col = k > 0.5 ? "#3dff8c" : k > 0.25 ? "#ffd24a" : "#ff4a3a";
      const sk = L.touch ? null : cb.skill, skH = sk ? 28 * u : 0;   // 터치: 스킬은 오른쪽 화면 버튼이 게이지까지 보여 준다
      const w = L.conM, h = 40 * u, x = L.cx - w / 2, y = L.b - h - (sk ? skH + 4 * u : 0);
      if (sk) this._skillBar(sk, x, L.b - skH, w, skH, session);
      this.plate(x, y, w, h, { fill: low ? "rgba(70,12,14,0.92)" : "rgba(10,14,28,0.94)", accent: col, skew: 0.18, lw: 3 });
      this.text("HP", x + 22 * u, y + h / 2 + 1 * u, { size: 14, align: "center", base: "middle", color: col, shadow: false });
      const bx = x + 40 * u, bw = w - 100 * u, bh = 18 * u, by = y + (h - bh) / 2;
      this.segbar(bx, by, bw, bh, k, cb.hpSegs || 12, col);   // hpSegs: 팀 파이트는 에너지 3칸
      if (me.shield > 0) { g.fillStyle = INK; g.fillRect(bx - 1 * u, by - 7 * u, bw + 2 * u, 6 * u); g.fillStyle = HC.cyan; g.fillRect(bx, by - 6 * u, bw * clamp(me.shield / 120, 0, 1), 4 * u); }
      this.text(`${Math.max(0, Math.ceil(me.hp))}`, x + w - 12 * u, y + h / 2 + 1 * u, { size: 22, align: "right", base: "middle", mono: true, color: low ? "#ff6b5a" : "#fff" });
      if (cb.skill && !(this.simple && L.touch)) this._skillPct(cb.skill, x + 16 * u, y - 9 * u);
    }
    if (!L.sticks) return;
    // 스틱 모니터(궤적 포함)
    const s = session.game.input.sticks, S = L.stick, y0 = L.b - S;
    this._trailT -= dt;
    const push = this._trailT <= 0;
    if (push) this._trailT = 0.03;
    for (let i = 0; i < 2; i++) {
      const sx = i ? s.rx : s.lx, sy = i ? s.ry : s.ly;
      const bx = i ? L.cx + L.conM / 2 + L.conGap : L.cx - L.conM / 2 - L.conGap - S, cx = bx + S / 2, cy = y0 + S / 2, r = S / 2 - 7 * u;
      g.beginPath(); g.roundRect(bx, y0, S, S, 9 * u);
      g.fillStyle = PLATE; g.fill();
      g.lineJoin = "round"; g.lineWidth = 2.5 * u; g.strokeStyle = INK; g.stroke();
      g.beginPath(); g.moveTo(cx, y0 + 6 * u); g.lineTo(cx, y0 + S - 6 * u); g.moveTo(bx + 6 * u, cy); g.lineTo(bx + S - 6 * u, cy);
      g.lineWidth = 1.5 * u; g.strokeStyle = "rgba(255,255,255,0.22)"; g.stroke();
      // 궤적
      const tr = this._trail[i];
      if (push) { tr.copyWithin(2, 0, TRAIL * 2 - 2); tr[0] = sx; tr[1] = sy; }
      g.beginPath(); g.moveTo(cx + sx * r, cy - sy * r);
      for (let k = 0; k < TRAIL; k++) g.lineTo(cx + tr[k * 2] * r, cy - tr[k * 2 + 1] * r);
      g.lineCap = "round"; g.lineWidth = 3 * u; g.strokeStyle = i ? "rgba(58,216,255,0.45)" : "rgba(255,210,74,0.45)"; g.stroke();
      g.beginPath(); g.arc(cx + sx * r, cy - sy * r, 5.5 * u, 0, 7);
      this.fill2(i ? HC.cyan : HC.gold, 2.5);
    }
  }

  // 조준선 아래 목표 거리: 판 없이 짧은 이름 + 거리 한 줄, 반투명 (조준선·사다리와 같은 가벼운 모양)
  _distance(ob, d) {
    const g = this.g, u = this.u, L = this.L, color = ob.color || HC.ok;
    const num = d >= 1000 ? `${(d / 1000).toFixed(1)}km` : `${d.toFixed(0)}m`;
    const label = (ob.label || "").split(" · ")[0];
    const y = this._distY();
    const a0 = g.globalAlpha;
    g.font = `800 ${Math.max(12 * u, 8.5)}px ${FONT}`;
    const lw = label ? g.measureText(label).width + 6 * u : 0;
    g.font = `800 ${Math.max(16 * u, 8.5)}px ${MONO}`;
    const nw = g.measureText(num).width, x = L.cx - (lw + nw) / 2;
    g.globalAlpha = a0 * 0.95;   // 또렷하게: 덜 투명하게, 먹선 외곽 글자, 거리 숫자는 크게
    if (label) this.text(label, x, y, { size: 12, base: "middle", color });
    this.text(num, x + lw, y, { size: 16, base: "middle", mono: true, color: "#ffffff" });
    g.globalAlpha = a0;
  }
  _distY() { return this.L.cy + (this.L.touch ? 70 : 90) * this.u; }

  // 그때그때 길 안내: 짧은 한 줄을 거리 표시 바로 아래에 ~2.6초 (부드럽게 나타났다 사라짐 — 번쩍임 없음). 같은 글이면 다시 띄우지 않는다
  //  앞 줄이 아직 떠 있으면 그 줄이 끝난 뒤에 이어서 (대기는 하나 — 가장 새 것만)
  say(text, color = "#bff8ff", dur = 2.6) {
    if (!text) return;
    if (this.simple && /^[→←↑↓↰↱].*\d+m$/.test(text)) return;   // 거리는 화살표가 알려 준다
    const o = this._say, n = { text, color, t: 0, dur };
    if (o && o.text === text) return;
    if (o && o.t < o.dur) { if (!this._sayQ || this._sayQ.text !== text) this._sayQ = n; return; }
    this._say = n;
  }
  _sayDraw(dt) {
    const o = this._say;
    o.t += dt;
    if (o.t >= o.dur) { this._say = this._sayQ || null; this._sayQ = null; return; }
    const k = Math.min(1, o.t / 0.35, (o.dur - o.t) / 0.5), g = this.g, a0 = g.globalAlpha;
    g.globalAlpha = a0 * 0.75 * k * k * (3 - 2 * k);
    this.softText(o.text, this.L.cx, this._distY() + 19 * this.u, { size: 13, align: "center", base: "middle", color: o.color });
    g.globalAlpha = a0;
  }

  // 경고 띠(추락·뒤집힘·구역 이탈)
  banner(txt, y, color = HC.warn, size = 20) {
    const g = this.g, u = this.u, L = this.L;
    g.font = `800 ${Math.max(size * u, 8.5)}px ${FONT}`;
    const w = g.measureText(txt).width + 44 * u, h = (size + 16) * u;
    this.plate(L.cx - w / 2, y - h / 2, w, h, { fill: PLATE_HI, accent: color, skew: 0.3, aw: 8 });
    this.text(txt, L.cx + 4 * u, y + 1 * u, { size, align: "center", base: "middle", color, shadow: false });
  }

  _warnings(session) {
    const pl = session.player, b = pl.body, H = this.H;
    const R = session.world.size;
    const out = Math.max(Math.abs(b.pos.x), Math.abs(b.pos.z)) - R;
    if (pl.crashed) this.banner("추락! 재배치 중…", H * 0.36, HC.warn, 24);
    else if (b.flipped && b.onGround) this.banner(`뒤집혔습니다 — ${this.keyName("reset", "리셋 버튼", true)} 다시 세우기`, H * 0.36, HC.gold, 18);
    // 간단한 화면: 리셋은 뒤집혔을 때만, 점수판은 사람끼리 겨룰 때만 (평소에는 일시정지 메뉴에 있다)
    if (this.L.touch && typeof document !== "undefined") {
      const T = this._tb || (this._tb = ["reset", "score"].map((k) => document.querySelector(`#touch [data-act="${k}"]`))), c = session.mode.combat;
      const hd = [this.simple && !(b.flipped && b.onGround), !c || this.simple && !(session.cfg.net || session.cfg.pvp || c.ffa || c.multi)];
      T.forEach((e, i) => { if (e && e.hidden !== hd[i]) e.hidden = hd[i]; });
    }
    void out;   // 구역 이탈 경고는 없앴다 (경계는 보이지 않는 벽으로 막는다)
  }

  drawToasts(dt) {
    const g = this.g, u = this.u, W = this.W, H = this.H, L = this.L;
    this.fade(1);
    let y = H * 0.24;
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i];
      t.t += dt;
      if (t.t > t.dur) { this.toasts.splice(i, 1); continue; }
    }
    for (const t of this.toasts) {
      // 튀어나오며 등장 → 서서히 사라짐
      const a = Math.min(1, t.t * 8) * Math.min(1, (t.dur - t.t) * 4), p = Math.min(1, t.t / 0.18), sc = 1 + (1 - p) * (1 - p) * 0.55;
      this.fade(a);
      g.save(); g.translate(W / 2, y); g.scale(sc, sc);
      this.text(t.text, 0, 0, { size: t.size, align: "center", color: t.color });
      g.restore();
      y += (t.size + 12) * u;
    }
    this.fade(1);
    for (let i = this.feedLines.length - 1; i >= 0; i--) {
      const f = this.feedLines[i];
      f.t += dt;
      if (f.t > 5) { this.feedLines.splice(i, 1); continue; }
    }
    if (this.lvl === "full") {
      let fy = L.feedY;
      for (const f of this.feedLines) {
        this.fade(Math.min(1, (5 - f.t) * 2) * Math.min(1, f.t * 6));
        this.text(f.text, L.feedX, fy, { size: 13, align: "right", color: f.color });
        fy += 19 * u;
      }
    }
    g.globalAlpha = 1;
  }
}

const SPEED_TAPE = { range: 70, step: 5, major: 20, min: 0, int: true, label: "속도", unit: "km/h", get color() { return HC.gold; } };
const ALT_TAPE = { range: 28, step: 2, major: 10, min: 0, max: undefined, label: "고도", unit: "m", color: "#b9cdd8" };
