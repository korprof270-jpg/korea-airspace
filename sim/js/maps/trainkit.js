// 비행훈련 전용 훈련장 공용 도구 (train_*.js)
//  · 훈련장 좌표 [오른쪽 r, 앞 f] → 월드 (x = r, z = Z0 - f). 출발 지점(과목의 원점)은 r=0, f=0, 기수는 f 가 늘어나는 쪽 (yaw 0)
//  · 과목은 원점 기준 좌우 ±30 m · 앞 0~50 m · 높이 ~45 m 를 쓴다 → 그 구역에는 충돌체를 두지 않고, 바닥 표시만 그린다
//  · 빛은 모두 멈춰 있다 (깜빡임 없음)
import { stripe, pad, glow } from "./arenakit.js";
export { arenaTerrain, glow, stripe, pad, pool, cap } from "./arenakit.js";

export const DEG = Math.PI / 180;
export const Z0 = 55;
export const SITE = { pos: [0, 0.3, Z0], yaw: 0 };
export const X = (r) => r;
export const Z = (f) => Z0 - f;
export const Y0 = 0.06;

// 바닥 선 (r0,f0) → (r1,f1)
export function line(w, r0, f0, r1, f1, width, c, y = Y0) {
  const x0 = X(r0), z0 = Z(f0), x1 = X(r1), z1 = Z(f1), len = Math.hypot(x1 - x0, z1 - z0);
  stripe(w, (x0 + x1) / 2, y, (z0 + z1) / 2, len, width, c, { ry: Math.atan2(-(z1 - z0), x1 - x0) / DEG });
}
// 점선 원 (중심 r,f · 반지름 R · n 조각)
export function ring(w, cr, cf, R, n, width, c, y = Y0) {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 0.55) / n) * Math.PI * 2;
    line(w, cr + R * Math.cos(a0), cf + R * Math.sin(a0), cr + R * Math.cos(a1), cf + R * Math.sin(a1), width, c, y);
  }
}
// 호버링 패드: 어두운 원판 + 발광 테
export const hoverPad = (w, r, f, R, c) => pad(w, X(r), 0.05, Z(f), R, c, { dark: 0x2a3340 });
// 바닥 화살표 (앞으로)
export function chevron(w, r, f, s, c) { line(w, r - s, f - s, r, f, s * 0.28, c); line(w, r + s, f - s, r, f, s * 0.28, c); }
// 낮은 표지콘 (충돌 없음)
export const cone = (w, r, f, c = 0xff7a2a, h = 0.7) => w.cyl(X(r), 0, Z(f), 0.32, h, c, { rt: 0.06, col: false, mat: "paint" });
// 높은 표지 기둥 (충돌 있음) — 훈련 구역 밖에서만
export function post(w, r, f, h, c = 0xe8e8ea, top = 0xffb02e) {
  w.cyl(X(r), 0, Z(f), 0.28, h, c, { rt: 0.2, mat: "paint" });
  glow(w, X(r), h + 0.2, Z(f), 0.7, 0.4, 0.7, top);
}
// 출발·착륙장 (원점)
export function homePad(w, c = 0x35ff7a) {
  pad(w, X(0), 0.05, Z(0), 5.2, c, { dark: 0x242b36 });
  line(w, -2.4, 0, 2.4, 0, 0.5, 0xe8e8ea, 0.62); line(w, 0, -2.4, 0, 2.4, 0.5, 0xe8e8ea, 0.62);
}
