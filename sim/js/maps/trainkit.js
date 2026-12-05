// 비행훈련 전용 훈련장 공용 도구 (train_*.js)
//  · 훈련장 좌표 [오른쪽 r, 앞 f] → 월드 (x = r, z = Z0 - f). 출발 지점(과목의 원점)은 r=0, f=0, 기수는 f 가 늘어나는 쪽 (yaw 0)
//  · 과목은 원점 기준 좌우 ±30 m · 앞 0~50 m · 높이 ~45 m 를 쓴다 → 그 구역에는 충돌체를 두지 않고, 바닥 표시만 그린다
//  · 빛은 모두 멈춰 있다 (깜빡임 없음)
import { stripe, pad, glow } from "./arenakit.js";
import { beam } from "./racekit.js";
import { modelHigh } from "../modeltier.js";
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
export function hoverPad(w, r, f, R, c) {   // 납작한 원판 + 색 테 (바닥에 앉은 기체의 시야를 가리지 않게 낮게)
  w.cyl(X(r), 0.02, Z(f), R, 0.05, 0x2a3340, { mat: "std:panel", tile: 4, col: false, ao: false });
  ring(w, r, f, R - 0.4, 16, 0.3, c, 0.07);
}
// 바닥 화살표 (앞으로)
export function chevron(w, r, f, s, c) { line(w, r - s, f - s, r, f, s * 0.28, c); line(w, r + s, f - s, r, f, s * 0.28, c); }
// 낮은 표지콘 (충돌 없음)
export const cone = (w, r, f, c = 0xff7a2a, h = 0.7) => w.cyl(X(r), 0, Z(f), 0.32, h, c, { rt: 0.06, col: false, mat: "paint" });
// 높은 표지 기둥 (충돌 있음) — 훈련 구역 밖에서만
export function post(w, r, f, h, c = 0xe8e8ea, top = 0xffb02e) {
  w.cyl(X(r), 0, Z(f), 0.28, h, c, { rt: 0.2, mat: "paint" });
  glow(w, X(r), h + 0.2, Z(f), 0.7, 0.4, 0.7, top);
  if (modelHigh()) for (let y = 2; y < h - 1; y += 3) w.cyl(X(r), y, Z(f), 0.31, 0.5, top, { rt: 0.3, col: false, mat: "paint" });   // 높음에서만: 색 띠
}
// 훈련장 땅 (보통·낮음은 같은 촘촘함, 높음만 더 촘촘하게)
export const trainSeg = () => (modelHigh() ? 170 : 120);
// 세로 고리(면이 앞뒤를 향함): 중심 높이 y, 반지름 R, 받침 기둥 + 프리스타일 통과 지점
export function hoop(w, r, f, y, R, c = 0xff7a2a, name = "링", pts = 200) {
  const cx = X(r), cz = Z(f), N = 16;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    beam(w, [cx + Math.cos(a0) * R, y + Math.sin(a0) * R + 0.35, cz], [cx + Math.cos(a1) * R, y + Math.sin(a1) * R + 0.35, cz], 0.7, 0.7, c, { mat: "paint" });
  }
  if (y - R > 0.5) w.box(cx, 0, cz, 0.9, y - R + 0.3, 0.9, 0x707a8c, { mat: "std:metal" });
  if (modelHigh()) for (const s of [-1, 1]) glow(w, cx + s * (R + 0.6), y - 0.6, cz, 0.25, 1.2, 0.25, c);   // 높음에서만: 옆 표시등
  w.gap(name, cx, y, cz, 0, R * 1.5, R * 1.5, pts);
}
// 도약 램프(경사 발판): 앞으로 올라가는 경사면 (폭 wd · 길이 len · 끝 높이 top)
export function ramp(w, r, f, wd, len, top, c = 0x59606e, edge = 0xffd23a) {
  const ang = Math.atan2(top, len) / DEG, L = Math.hypot(len, top);
  w.box(X(r), top / 2 - 0.3, Z(f), wd, 0.6, L, c, { mat: "std:metal", rx: ang });
  w.box(X(r), 0, Z(f + len / 2) - 0.4, wd, top - 0.2, 0.8, c, { mat: "std:metal" });
  for (const s of [-1, 1]) glow(w, X(r + s * (wd / 2 - 0.2)), top / 2 + 0.05, Z(f), 0.25, 0.12, L, edge, { rx: ang });
}
// 출발·착륙장 (원점)
export function homePad(w, c = 0x35ff7a) {   // 납작하게: 바닥에 앉은 기체의 시야를 가리지 않는다
  w.cyl(X(0), 0.02, Z(0), 5.2, 0.05, 0x242b36, { mat: "std:panel", tile: 4, col: false, ao: false });
  ring(w, 0, 0, 4.7, 20, 0.35, c, 0.07);
}
