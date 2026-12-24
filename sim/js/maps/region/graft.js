// 돌파 작전 지역 맵 34개를 세우는 곳 (V2.59~) — 값은 modes/regionplan.js
//  1) 새 지형(TERR 재료를 겹친 높이)을 만들고, 옮겨 올 구역 자리에는 기본맵의 지형을 그대로 끼워 넣어 가장자리를 새 지형에 잇는다
//  2) 기본맵 build 를 가짜 월드(대역)에서 한 번 돌려, 옮겨 올 구역 안의 배치물·충돌체·물체만 돌리고 옮겨 새 월드에 놓는다
//  3) 이 맵에만 있는 새 구역(PROP)을 짓고, 남은 땅에 테마에 맞는 것을 흩어 놓는다
//  움직이는 것(차·드론·깜빡이 등)은 옮기지 않는다 — 모두 고정된 배치다
import * as THREE from "../../../vendor/three.module.min.js";
import { CollisionWorld } from "../../collide.js";
import { rng } from "../../config.js";
import { ZONES } from "../../modes/strikezones.js";
import { LANES } from "../../modes/strikelanes.js";
import { PLAN, graftOf, uv, blueOf } from "../../modes/regionplan.js";
import { fbm, sm } from "../canyon-terrain.js";
import { flora } from "../canyon-kit.js";
import { Space, scatter, outerGround, farRing, lanes, fortSpot, polyD, clamp, mix } from "./rkit.js";
import { PROP, small } from "./props.js";
import factory from "../factory.js"; import snow from "../snow.js"; import frost from "../frost.js"; import outpost from "../outpost.js";
import spaceport from "../spaceport.js"; import vault from "../vault.js"; import foundry from "../foundry.js"; import empire from "../empire.js"; import orbit from "../orbit.js";
import ail from "../ail.js"; import aildune from "../aildune.js"; import ailwood from "../ailwood.js"; import ailsea from "../ailsea.js"; import ailsky from "../ailsky.js";
const BASE = { factory, snow, frost, outpost, spaceport, vault, foundry, empire, orbit, ail, aildune, ailwood, ailsea, ailsky };
const D2 = Math.PI / 180, VOID = -14;

// ── 하늘(기본맵 env 위에 덮는다). 밝기는 모두 고정 ──
const SKY = {
  dawn: { sky: { top: 0x4a74b8, horizon: 0xffc89a, bottom: 0xb09a88 }, sunDir: [0.75, 0.24, 0.35], sunColor: 0xffd0a0, sun: 3.1, hemi: 0.6, hemiSky: 0xc4d4f4, hemiGround: 0x8a7a68, cloud: 0.45, cloudLit: 0xffe0c4, cloudDark: 0xa492a8, horizonGlow: 0x8a5030, fog: { color: 0xeecfb0, near: 280, far: 1800 }, exposure: 1.02 },
  noon: { sky: { top: 0x2f70cc, horizon: 0xe8dcc4, bottom: 0xc0a688 }, sunDir: [-0.3, 0.8, 0.4], sunColor: 0xfff2d8, sun: 3.3, hemi: 0.55, hemiSky: 0xbcd4f4, hemiGround: 0xa07a58, cloud: 0.2, cloudLit: 0xffffff, cloudDark: 0xc0b8b0, horizonGlow: 0x4a3420, fog: { color: 0xe8d4b8, near: 300, far: 1900 }, exposure: 0.95 },
  dusk: { sky: { top: 0x2c3470, horizon: 0xff9068, bottom: 0x8a5a5c }, sunDir: [-0.8, 0.2, -0.3], sunColor: 0xffa070, sun: 3.0, hemi: 0.62, hemiSky: 0xa8a0e0, hemiGround: 0x7a4c44, cloud: 0.5, cloudLit: 0xff9c78, cloudDark: 0x5a4468, horizonGlow: 0x8a3420, fog: { color: 0xc8866c, near: 270, far: 1650 }, exposure: 1.06 },
  overcast: { sky: { top: 0x6c7c90, horizon: 0xc4ccd4, bottom: 0xb0b8c0 }, sunDir: [0.4, 0.6, 0.5], sunColor: 0xe6ecf4, sun: 1.9, hemi: 0.9, hemiSky: 0xc8d4e4, hemiGround: 0x8a929c, cloud: 0.9, cloudLit: 0xdce2ea, cloudDark: 0x78828e, horizonGlow: 0x000000, fog: { color: 0xb8c2cc, near: 250, far: 1350 }, exposure: 0.95 },
  storm: { sky: { top: 0x26303e, horizon: 0x7c8a98, bottom: 0x4c5864 }, sunDir: [-0.5, 0.55, 0.4], sunColor: 0xc4d4e8, sun: 1.8, hemi: 0.95, hemiSky: 0x9cb0c8, hemiGround: 0x5a6068, cloud: 0.95, cloudLit: 0x9aa8b8, cloudDark: 0x343e4c, horizonGlow: 0x000000, fog: { color: 0x74828e, near: 230, far: 1200 }, exposure: 1.05 },
  smog: { sky: { top: 0x6a6c58, horizon: 0xd8b878, bottom: 0x8a7c5c }, sunDir: [0.6, 0.32, -0.5], sunColor: 0xffd890, sun: 2.5, hemi: 0.75, hemiSky: 0xd0c8a0, hemiGround: 0x6c6450, cloud: 0.7, cloudLit: 0xe8d0a0, cloudDark: 0x7c7058, horizonGlow: 0x6a4a18, fog: { color: 0xc4ac7c, near: 230, far: 1250 }, exposure: 1.0 },
  snowday: { sky: { top: 0x3c80d8, horizon: 0xdcecfc, bottom: 0xe4eef8 }, sunDir: [-0.6, 0.4, 0.5], sunColor: 0xfff0dc, sun: 2.8, hemi: 0.55, hemiSky: 0xa8c8ff, hemiGround: 0xc8d6ec, cloud: 0.5, cloudLit: 0xffffff, cloudDark: 0xa8bcd8, horizonGlow: 0x000000, fog: { color: 0xdae8f6, near: 260, far: 1700 }, exposure: 0.92 },
  aurora: { stars: true, sky: { top: 0x061a30, horizon: 0x3c8c8c, bottom: 0x2a5a6c }, sunDir: [0.5, 0.45, -0.6], sunColor: 0xb8f0dc, sun: 2.2, hemi: 0.85, hemiSky: 0x7ce0c4, hemiGround: 0x4a6a8c, cloud: 0.32, cloudLit: 0x6ce8b0, cloudDark: 0x1c4458, horizonGlow: 0x1c6a54, fog: { color: 0x3c7480, near: 250, far: 1450 }, exposure: 1.05 },
  snownight: { stars: true, sky: { top: 0x0a1434, horizon: 0x5068a8, bottom: 0x40507c }, sunDir: [0.4, 0.5, 0.6], sunColor: 0xc4d8ff, sun: 2.1, hemi: 0.85, hemiSky: 0x90b0f0, hemiGround: 0x5a6c94, cloud: 0.4, cloudLit: 0x90a8d8, cloudDark: 0x243058, horizonGlow: 0x203458, fog: { color: 0x5c70a4, near: 250, far: 1450 }, exposure: 1.05 },
  night: { sky: { top: 0x060a16, horizon: 0x243c54, bottom: 0x10202c }, sunDir: [-0.5, 0.6, -0.4], sunColor: 0xa8c8f0, sun: 1.8, hemi: 1.5, hemiSky: 0x7898c0, hemiGround: 0x303c4a, cloud: 0.4, cloudLit: 0x30506a, cloudDark: 0x0c141e, horizonGlow: 0x143a4c, fog: { color: 0x182c3c, near: 250, far: 1250 }, exposure: 1.12 },
  toxic: { night: false, sky: { top: 0x1c2c20, horizon: 0x7ca05c, bottom: 0x3c5434 }, sunDir: [0.5, 0.5, 0.5], sunColor: 0xd8f0b0, sun: 2.0, hemi: 1.0, hemiSky: 0xa8d090, hemiGround: 0x3c4a34, cloud: 0.8, cloudLit: 0x9cb878, cloudDark: 0x2c3c2c, horizonGlow: 0x2c4a18, fog: { color: 0x6c8c5c, near: 220, far: 1100 }, exposure: 1.05 },
  furnace: { night: false, sky: { top: 0x1c1412, horizon: 0xc86c34, bottom: 0x4a2818 }, sunDir: [-0.4, 0.55, -0.5], sunColor: 0xffb888, sun: 2.3, hemi: 0.95, hemiSky: 0xe0a07c, hemiGround: 0x4a3830, cloud: 0.8, cloudLit: 0xe08850, cloudDark: 0x382420, horizonGlow: 0x8a3c10, fog: { color: 0x8a5438, near: 230, far: 1100 }, exposure: 1.06 },
  lava: { sky: { top: 0x140a10, horizon: 0xd84c24, bottom: 0x3c1410 }, sunDir: [0.6, 0.3, 0.6], sunColor: 0xff9c6c, sun: 2.6, hemi: 0.8, hemiSky: 0xe08878, hemiGround: 0x4c241c, cloud: 0.6, cloudLit: 0xf06c3c, cloudDark: 0x301418, horizonGlow: 0x9c2c0c, fog: { color: 0x5c2418, near: 250, far: 1200 }, exposure: 1.08 },
  teal: { sky: { top: 0x102c5c, horizon: 0x58c8c0, bottom: 0x2c6a78 }, sunDir: [-0.5, 0.45, 0.5], sunColor: 0xf0fce8, sun: 2.7, hemi: 0.72, hemiSky: 0x9ce8e8, hemiGround: 0x3c5c78, cloud: 0.4, cloudLit: 0xc8fcf0, cloudDark: 0x3c6c8c, horizonGlow: 0x1c5c5c, fog: { color: 0x5ca8b0, near: 250, far: 1400 }, exposure: 1.0 },
  rose: { sky: { top: 0x3c1c5c, horizon: 0xf890a8, bottom: 0x7c3c68 }, sunDir: [0.7, 0.28, -0.4], sunColor: 0xffd0d0, sun: 2.7, hemi: 0.7, hemiSky: 0xe0a0e0, hemiGround: 0x6c3c5c, cloud: 0.45, cloudLit: 0xffb8c8, cloudDark: 0x6c3c7c, horizonGlow: 0x8c3454, fog: { color: 0xb8708c, near: 250, far: 1400 }, exposure: 1.02 },
  amber: { sky: { top: 0x443c7c, horizon: 0xffc878, bottom: 0x9c7060 }, sunDir: [-0.6, 0.4, -0.4], sunColor: 0xffe8b8, sun: 3.0, hemi: 0.62, hemiSky: 0xc8b8f0, hemiGround: 0x8c6450, cloud: 0.3, cloudLit: 0xffe0a8, cloudDark: 0x8c6484, horizonGlow: 0x7c4c18, fog: { color: 0xd8a880, near: 270, far: 1550 }, exposure: 0.98 },
  violet: { stars: true, sky: { top: 0x140c40, horizon: 0x8c5cd0, bottom: 0x3c2870 }, sunDir: [0.4, 0.55, 0.5], sunColor: 0xe8d8ff, sun: 2.4, hemi: 0.85, hemiSky: 0xb0a0ff, hemiGround: 0x4c3c74, cloud: 0.35, cloudLit: 0xc8a0f8, cloudDark: 0x342860, horizonGlow: 0x4c2478, fog: { color: 0x6c509c, near: 250, far: 1300 }, exposure: 1.05 },
  green: { sky: { top: 0x0c2c34, horizon: 0x8cc878, bottom: 0x2c5444 }, sunDir: [0.5, 0.5, -0.5], sunColor: 0xf4ffd0, sun: 2.5, hemi: 0.8, hemiSky: 0xa0e8b0, hemiGround: 0x2c5444, cloud: 0.45, cloudLit: 0xd0f0a8, cloudDark: 0x2c5048, horizonGlow: 0x3c5c18, fog: { color: 0x5c9470, near: 230, far: 1200 }, exposure: 1.0 },
  deep: { stars: true, sky: { top: 0x040c28, horizon: 0x2c64a0, bottom: 0x102448 }, sunDir: [-0.3, 0.7, 0.4], sunColor: 0xb8dcff, sun: 2.2, hemi: 1.0, hemiSky: 0x78b0f0, hemiGround: 0x2c3c68, cloud: 0.5, cloudLit: 0x5c98d8, cloudDark: 0x10204c, horizonGlow: 0x14406c, fog: { color: 0x2c5484, near: 230, far: 1150 }, exposure: 1.12 },
};
// 하늘빛이 땅 색을 덮지 않게: 반구광·해 빛의 색을 옅게 한다 (밝기는 그대로)
const soft = (c, k) => { const q = new THREE.Color(c), l = q.r * 0.3 + q.g * 0.59 + q.b * 0.11; return q.lerp(new THREE.Color(l, l, l), k).getHex(); };
for (const e of Object.values(SKY)) { e.hemiSky = soft(e.hemiSky, 0.55); e.hemiGround = soft(e.hemiGround, 0.4); e.sunColor = soft(e.sunColor, 0.4); }
Object.assign(SKY.lava, { hemi: 1.6, sun: 3.4, exposure: 1.18 });
// ── 지형 결 (테마): 텍스처·색조 ──
const GT = {
  coast: { flat: "grass", flatTint: "1.08, 1.08, 1.0", rockTint: "1.0, 0.95, 0.88" }, snow: { flat: "dirt", flatTint: "1.06, 1.11, 1.24", rockTint: "0.86, 0.92, 1.08" }, ice: { flat: "dirt", flatTint: "1.0, 1.12, 1.3", rockTint: "0.8, 0.95, 1.2" },
  desert: {}, metal: { flat: "dirt", flatTint: "0.98, 1.0, 1.06", rockTint: "0.85, 0.88, 0.95" }, snowmetal: { flat: "dirt", flatTint: "1.08, 1.12, 1.22", rockTint: "0.74, 0.8, 0.95" },
  rock: { flat: "dirt", flatTint: "1.0, 1.0, 1.05", rockTint: "0.9, 0.9, 0.96" }, rockcrystal: { flat: "dirt", flatTint: "1.02, 0.98, 1.14", rockTint: "0.9, 0.84, 1.1" },
  alien: { flat: "dirt", flatTint: "1.08, 1.0, 1.3", rockTint: "0.86, 0.8, 1.12" }, dunealien: { flat: "dirt", flatTint: "1.05, 0.98, 1.08", rockTint: "0.9, 0.86, 1.05" }, wood: { flat: "grass", flatTint: "0.95, 1.1, 1.2", rockTint: "0.8, 0.85, 1.1" },
  sea: { flat: "dirt", flatTint: "1.0, 1.05, 1.15", rockTint: "0.86, 0.82, 1.1" }, sky: { flat: "dirt", flatTint: "1.0, 0.98, 1.2", rockTint: "0.82, 0.8, 1.1" },
};

// ── 지형 재료: (h, u, v, 매개변수, 씨앗) → 새 높이. u 는 진행 방향, v 는 옆 ──
const cellR = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483629); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wob = (u, v, s, k = 0.02) => fbm(u * k + s % 97, v * k + s % 53, 2) - 0.5;
const wind = (u, amp, fr, s) => amp * Math.sin(u * fr + s % 7) + amp * 0.35 * Math.sin(u * fr * 2.3 + s % 5);
const TERR = {
  hills: (h, u, v, [amp, k, up = 4], s) => h + up + (fbm(u * k + s % 31, v * k + s % 17, 3) - 0.5) * amp * 2.4 + wob(u, v, s, 0.03) * 1.6,
  // 옆 벽: |v| 가 v0 을 넘으면 rise 만큼 솟는다
  valley: (h, u, v, [v0, rise], s) => h + rise * sm(v0, v0 + 110, Math.abs(v) + wob(u, v, s) * 60) * (0.75 + wob(u, v, s + 3, 0.012)),
  // 협곡: 굽이치는 바닥(반폭 hw), 양옆은 높이 dep 의 고원. 중간 턱 하나
  gorge: (h, u, v, [amp, fr, hw, dep], s) => { const d = Math.abs(v - wind(u, amp, fr, s)) + wob(u, v, s, 0.025) * 34; return h + dep * (0.55 * sm(hw, hw + 26, d) + 0.45 * sm(hw + 44, hw + 70, d)); },
  // 흩어진 대지(메사)
  mesa: (h, u, v, [cell, H, den], s) => { let b = 0; const i0 = Math.floor(u / cell), j0 = Math.floor(v / cell); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { if (cellR(i, j, s) > den) continue; const cx = (i + 0.2 + 0.6 * cellR(i, j, s + 1)) * cell, cy = (j + 0.2 + 0.6 * cellR(i, j, s + 2)) * cell, R = cell * (0.2 + 0.16 * cellR(i, j, s + 3)), d = Math.hypot(u - cx, (v - cy) * (0.7 + 0.6 * cellR(i, j, s + 4))) + wob(u, v, s, 0.04) * 26; b = Math.max(b, H * (0.6 + 0.6 * cellR(i, j, s + 5)) * (0.7 * sm(R, R * 0.8, d) + 0.3 * sm(R * 1.7, R * 0.9, d))); } return h + b; },
  // 사구: 한쪽이 가파른 물결
  dune: (h, u, v, [amp, len], s) => { const p = (u * 0.8 + v * 0.6 + wob(u, v, s, 0.008) * 160) / len, f = p - Math.floor(p); return h + amp * (f < 0.68 ? f / 0.68 : (1 - f) / 0.32) * (0.6 + 0.8 * fbm(u * 0.01, v * 0.01, 2)); },
  // 바다: dir 쪽으로 v0 을 넘으면 -dep 까지 잠긴다
  sea: (h, u, v, [v0, dir, dep], s) => { const t = sm(-14, 46, dir * (v - v0) + wind(u, 22, 0.02, s) + wob(u, v, s) * 30); return h + (-dep - h) * t; },
  isles: (h, u, v, [dep, cell, den], s) => { let b = 0; const i0 = Math.floor(u / cell), j0 = Math.floor(v / cell); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { if (cellR(i, j, s) > den) continue; const cx = (i + 0.2 + 0.6 * cellR(i, j, s + 1)) * cell, cy = (j + 0.2 + 0.6 * cellR(i, j, s + 2)) * cell, R = cell * (0.24 + 0.2 * cellR(i, j, s + 3)); b = Math.max(b, sm(R * 1.35, R * 0.55, Math.hypot(u - cx, v - cy) + wob(u, v, s, 0.03) * 30) * (1 + cellR(i, j, s + 5))); } return h - dep + b * (dep + 5) + wob(u, v, s, 0.04) * 3; },
  craters: (h, u, v, [cell, R0, dep], s) => { const i0 = Math.floor(u / cell), j0 = Math.floor(v / cell); let o = 0; for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { if (cellR(i, j, s + 9) > 0.6) continue; const R = R0 * (0.5 + 0.7 * cellR(i, j, s + 3)), d = Math.hypot(u - (i + 0.2 + 0.6 * cellR(i, j, s + 1)) * cell, v - (j + 0.2 + 0.6 * cellR(i, j, s + 2)) * cell) / R; if (d < 1.6) o += dep * (R / R0) * (d < 1 ? d * d * 1.3 - 1 : 0.3 * sm(1.6, 1, d)); } return h + o; },
  // 노천 갱: 가운데 바닥, 계단 n 단으로 둘레가 dep 만큼 높다 (바닥이 기준 높이)
  pit: (h, u, v, [u0, v0, R, dep, n], s) => { const d = Math.hypot(u - u0, v - v0) + wob(u, v, s, 0.018) * 40, t = clamp((d - R) / (R * 0.5), 0, 0.9999) * n, i = Math.floor(t); return h + (dep / n) * (d > R ? Math.min(n, i + sm(0, 0.35, t - i)) : 0); },
  river: (h, u, v, [v0, amp, hw, dep], s) => { const d = Math.abs(v - v0 - wind(u, amp, 0.012, s)) + wob(u, v, s, 0.03) * 10; return h - (dep + Math.max(0, h) * 0.8) * sm(hw + 20, hw, d); },
  peaks: (h, u, v, [u0, v0, R, H], s) => { const d = Math.hypot(u - u0, v - v0) / R, a = Math.atan2(v - v0, u - u0); return d > 1.3 ? h : h + H * Math.pow(Math.max(0, 1 - d * (1 + 0.16 * Math.sin(a * 5 + s) + 0.1 * Math.sin(a * 9))), 1.25) * (0.86 + wob(u, v, s, 0.03)); },
  rift: (h, u, v, [gap, w, dep], s) => { const p = v * 0.9 + u * 0.35 + wind(u, 16, 0.03, s), q = Math.abs(((p % gap) + gap) % gap - gap / 2); return h - dep * sm(w * 0.5 + 7, w * 0.5 - 2, q + wob(u, v, s, 0.05) * 8) * sm(0.36, 0.5, fbm(u * 0.008 + 5, v * 0.008 + s % 11, 2)); },
  steps: (h, u, v, [du, rise], s) => { const t = (u + 300 + wob(u, v, s) * 50) / du, i = Math.floor(clamp(t, 0, 6)); return h + rise * (i + sm(0.7, 1, clamp(t, 0, 6.999) - i)) ; },
};
const cmix = (() => { const a = new THREE.Color(), b = new THREE.Color(); return (p, q, t) => a.set(p).lerp(b.set(q), clamp(t, 0, 1)).getHex(); })();

// ── 가짜 월드: 기본맵 build 가 여기에 짓고, 창(옮겨 올 자리) 안의 것만 진짜 월드로 간다 ──
class Bag { constructor() { this.children = []; this.fog = null; this.background = null; this.userData = {}; this.isScene = true; } add(...o) { this.children.push(...o); return this; } remove(o) { this.children = this.children.filter((q) => q !== o); return this; } traverse(f) { for (const c of this.children) c.traverse ? c.traverse(f) : f(c); } }
const _bc = new THREE.Vector3(), _bs = new THREE.Vector3(), _gm = new THREE.Matrix4();
function graft(w, base, G) {
  const wins = G.map((g) => ({ g, m: new THREE.Matrix4().makeRotationY(g.a).setPosition(g.x - (g.bx * Math.cos(g.a) + g.bz * Math.sin(g.a)), 0, g.z - (-g.bx * Math.sin(g.a) + g.bz * Math.cos(g.a))), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), g.a) }));
  const win = (x, z) => { for (const W of wins) for (const c of W.g.circ) if ((x - c[0]) ** 2 + (z - c[1]) ** 2 < c[2] * c[2]) return W; return null; };
  const P = Object.create(w), up = [];
  P.def = base; P.size = base.size || 300; P.rand = rng(base.seed || 1); P.col = new CollisionWorld(); P.scene = new Bag(); P.updaters = up; P.gates = []; P.gaps = [];
  P.lamp = Object.getPrototypeOf(w).lamp; P.box = Object.getPrototypeOf(w).box; P.rider = () => ({}); P.setWet = () => {};
  P.noLanes = true;
  // 기본맵 지형: 쓰는 칸만 그때그때 계산해 두는 격자 (원래 맵과 같은 칸 크기 — 창 밖은 계산하지 않아 빠르다)
  P.terrain = function (fn, cf, o = {}) {
    const half = this.size + 260, seg = o.seg || 300, st = (half * 2) / seg, n = seg + 1, D = new Float32Array(n * n).fill(NaN);
    const at = (i, j) => { i = clamp(i, 0, seg); j = clamp(j, 0, seg); const k = j * n + i; let v = D[k]; if (v !== v) v = D[k] = fn(i * st - half, j * st - half); return v; };
    this.col.setTerrain((x, z) => { const u = (x + half) / st, v = (z + half) / st, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; });
    G.colorFn = cf;
  };
  P.ground = function (c) { if (G.floor === undefined) G.floor = c; };
  P.water = function (y) { this.waterY = y; this.waterMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); };
  P._add = function (key, geo, matrix, color, uvs, grad) {
    const bb = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox);
    const W = win(bb.getCenter(_bc).applyMatrix4(matrix).x, _bc.z); if (!W) return;
    bb.getSize(_bs); const e = matrix.elements;   // 맵 전체 바닥판 같은 큰 것은 옮기지 않는다
    const X = Math.abs(e[0]) * _bs.x + Math.abs(e[4]) * _bs.y + Math.abs(e[8]) * _bs.z, Z = Math.abs(e[2]) * _bs.x + Math.abs(e[6]) * _bs.y + Math.abs(e[10]) * _bs.z;
    if (Math.max(X, Z) > 150 || X * Z > 11000) return;
    w._add(key, geo, _gm.multiplyMatrices(W.m, matrix), color, uvs, grad);
  };
  { const n = 5; P.heightField = { seg: n - 1, half: P.size + 260, step: (P.size + 260) / 2, data: new Float32Array(n * n).fill(-20) }; }
  base.build(P);
  // 충돌체
  const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion();
  for (const c of P.col.items || []) {
    if (c.dyn || !c.type && !c.h) continue;
    const x = c.type === 2 ? c.a.x + c.ab.x / 2 : c.c.x, z = c.type === 2 ? c.a.z + c.ab.z / 2 : c.c.z, W = win(x, z); if (!W) continue;
    if (c.type === 0) { if (Math.max(c.h.x, c.h.z) > 75) continue; w.col.addBox(V.copy(c.c).applyMatrix4(W.m), c.h, Q.copy(W.q).multiply(c.q), c.tag); }
    else if (c.type === 3) w.col.addEllipsoid(V.copy(c.c).applyMatrix4(W.m), c.h, Q.copy(W.q).multiply(c.q), c.tag);
    else if (c.type === 1) w.col.addSphere(V.copy(c.c).applyMatrix4(W.m), c.r, c.tag);
    else w.col.addCapsule(V.copy(c.a).applyMatrix4(W.m).clone(), V2.copy(c.a).add(c.ab).applyMatrix4(W.m).clone(), c.r, c.tag);
  }
  // 장면에 직접 넣은 물체: 움직임이 필요 없는 것만 자리에 고정한다
  const bx = new THREE.Box3(), M = new THREE.Matrix4();
  for (const o of P.scene.children) {
    if (!o || !o.isObject3D || o.isLight || !o.visible) continue;
    o.updateMatrixWorld(true);
    if (o.isInstancedMesh) {
      const g = o.geometry; g.boundingSphere || g.computeBoundingSphere(); const r = g.boundingSphere ? g.boundingSphere.radius : 1, keep = [];
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); const e = M.elements; if (Math.hypot(e[12], e[14]) < 0.01 || Math.hypot(e[0], e[1], e[2]) * r > 60) continue; const W = win(e[12], e[14]); if (W && Math.hypot(e[0], e[1], e[2]) * r < 0.8 && !P.col.nearest(V.set(e[12], e[13], e[14]), 2.2)) continue;   // 공중에 떠다니던 빛 알갱이는 빼고 구조물에 붙은 등만
        if (W) keep.push([i, W.m.clone().multiply(M)]); }
      if (!keep.length) continue;
      const n = new THREE.InstancedMesh(o.geometry, o.material, keep.length), col = o.instanceColor && new THREE.Color();
      keep.forEach(([i, m], k) => { n.setMatrixAt(k, m); if (col) { o.getColorAt(i, col); n.setColorAt(k, col); } });
      n.castShadow = o.castShadow; n.receiveShadow = o.receiveShadow; n.renderOrder = o.renderOrder; n.frustumCulled = false; w.scene.add(n); continue;
    }
    bx.setFromObject(o); if (bx.isEmpty()) continue;
    bx.getCenter(V); bx.getSize(V2); if (Math.max(V2.x, V2.z) > 130 || V2.y > 260) continue;
    const W = win(V.x, V.z); if (!W || (W.g.circ.length && Math.hypot(V.x, V.z) < 0.5 && V2.x < 1)) continue;
    const grp = new THREE.Group(); grp.applyMatrix4(W.m); grp.add(o); w.scene.add(grp);
  }
  return P;
}

// ── 새 구역 짓기용 대역: 구역 중심을 원점으로 잡고 짓는다 ──
export function local(w, x, z, ry, y = w.h(x, z)) {
  const P = Object.create(w), c = Math.cos(ry * D2), s = Math.sin(ry * D2), m = new THREE.Matrix4().makeRotationY(ry * D2).setPosition(x, y, z), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry * D2);
  const T = (p) => p.clone().applyMatrix4(m);
  P.box = Object.getPrototypeOf(w).box; P.lamp = Object.getPrototypeOf(w).lamp; P.gaps = [];
  P.col = { addBox: (a, h, r, tag) => w.col.addBox(T(a), h, r ? q.clone().multiply(r) : q, tag), addSphere: (a, r, tag) => w.col.addSphere(T(a), r, tag), addEllipsoid: (a, r, rq, tag) => w.col.addEllipsoid(T(a), r, rq ? q.clone().multiply(rq) : q.clone(), tag), addCapsule: (a, b, r, tag) => w.col.addCapsule(T(a), T(b), r, tag), height: (px, pz) => w.h(x + px * c + pz * s, z - px * s + pz * c) - y };
  P._add = (key, geo, mm, color, uvs, grad) => w._add(key, geo, _gm.multiplyMatrices(m, mm), color, uvs, grad);
  P.L = { x, z, y, ry };
  return P;
}

// ── 맵 하나의 정의 ──
function make(id, P) {
  const base = BASE[P.b], Zs = ZONES[P.b], size = 310, blue = blueOf(P), th = P.th;
  const def = {
    id, real: base.real, name: P.name, desc: P.desc, region: { base: P.b, ops: id.endsWith("r1") ? [1, 5] : id.endsWith("r2") ? [6, 7] : [8, 12] }, size, ceiling: base.ceiling || 200, seed: P.seed, lineStart: true,
    env: { ...base.env, ...(P.sky ? { glow: base.env.glow, ...SKY[P.sky], fog: { ...base.env.fog, ...SKY[P.sky].fog } } : {}) },
    spawn: { pos: [blue[0], 4, blue[1]], yaw: Math.round(-P.A - 90) }, tracks: [], tracking: [], build: null,
    combat: { blue, red: uv(P, 250, 0), depots: P.n.slice(0, 4).map((q) => uv(P, q[1], q[2])) }, boss: { pos: [...uv(P, 230, 0).slice(0, 1), 70, uv(P, 230, 0)[1]] },
  };
  def.build = (w) => {
    const saved = w.rand; w.rand = rng(P.seed);
    try {
      const L = LANES[id], F = fortSpot(def), wy = P.wy, ca = Math.cos(P.A * D2), sa = Math.sin(P.A * D2), floor0 = wy === undefined ? 0 : wy + 2.6;
      const G = P.g.map((g) => {
        const z = Zs.find((q) => q.name === g[0]), o = graftOf(P, g, z); o.circ = [[z.x, z.z, z.r + 18]];
        if (z.dev) for (const p of z.dev.pts || []) if (Math.hypot(p[0] - z.x, p[2] - z.z) > z.r + 12) o.circ.push([p[0], p[2], 24]);
        o.nc = o.circ.map((c) => [...o.to(c[0], c[1]), c[2]]); return o;
      });
      // 대역은 지형 함수를 build 안에서 받으므로 먼저 돌린다 (배치는 진짜 월드에 쌓인다)
      const B = graft(w, base, G), bh = (x, z) => B.col.height(x, z);
      const raw = (x, z) => { const u = x * ca + z * sa, v = -x * sa + z * ca; let h = 0; P.T.forEach((t, i) => { h = TERR[t[0]](h, u, v, t.slice(1), P.seed + i * 13); }); return h; };
      const N = P.n.map(([, u, v]) => { const [x, z] = uv(P, u, v); return [x, z, Math.max(raw(x, z), floor0)]; });
      N.push([...blue, Math.max(raw(...blue), floor0)], [...F.fin, Math.max(Math.min(raw(...F.fin), 24), floor0)]);
      const R = N.map((q, i) => (i === N.length - 1 ? 105 : i === N.length - 2 ? 34 : 27));
      { const g = F.gate, q = N[N.length - 1]; N.push([g[0], g[1], Math.max(Math.min(raw(g[0], g[1]), 24), floor0)]); R.push(46); N.push([(g[0] + q[0]) / 2, (g[1] + q[1]) / 2, floor0 + 0.5 * (Math.max(raw(g[0], g[1]), floor0) - floor0)]); R.push(30); }   // 요새 성문 앞: 물에 잠기지 않는 마른 땅
      // 구역 높이: 길이 이어지도록 이웃과 너무 차이 나지 않게 낮춘다
      for (const n of N) n[2] = Math.min(n[2], 34);
      const gy = G.map((g) => { const h = bh(g.bx, g.bz); return h < VOID ? 0 : h; });
      const tops = [...N.map((n) => [n[0], n[1], n[2]]), ...G.map((g, i) => [g.x, g.z, clamp(gy[i], floor0, 30)])];
      const laneY = (x, z) => { let a = 0, b = 0; for (const t of tops) { const k = 1 / ((x - t[0]) ** 2 + (z - t[1]) ** 2 + 400); a += k * k * t[2]; b += k * k; } return a / b; };
      const H = (x, z) => {
        let h = raw(x, z);
        const ld = polyD(L, x, z); if (ld < 60) { const y = laneY(x, z) + 3; if (h > y) h += (y - h) * sm(52, 13, ld); }
        N.forEach((n, i) => { const d = Math.hypot(x - n[0], z - n[1]), e = Math.abs(h - n[2]) * 0.9 + 26; if (d < R[i] + e) h += (n[2] - h) * sm(R[i] + e, R[i], d); });
        for (const g of G) for (const c of g.nc) {
          const d = Math.hypot(x - c[0], z - c[1]); if (d > c[2] + 95) continue;
          let px = x, pz = z; const k = c[2] / Math.max(d, 1e-6); if (k < 1) { px = c[0] + (x - c[0]) * k; pz = c[1] + (z - c[1]) * k; }
          const f = g.from(px, pz); let b = bh(f[0], f[1]);
          if (b < VOID) { if (wy !== undefined && P.b.startsWith("ail") === false) continue; b = Math.min(h, -1.2); }   // 섬 밖·갑판 밖(허공): 바로 아래 땅으로 받친다
          const e = Math.min(95, 24 + Math.abs(h - b) * 0.8); if (d < c[2] + e) h += (b - h) * sm(c[2] + e, c[2], d);
        }
        return h;
      };
      const [c0, c1, c2, c3] = P.C, shore = mix(c1, 0xe8dcc0, 0.35);
      const C = (x, y, z, s) => {
        const n = fbm(x * 0.018 + 3, z * 0.018 + 5, 2), n2 = fbm(x * 0.08 + 9, z * 0.08 + 2, 2);
        let c = cmix(c0, c1, sm(0.35, 0.7, n)); c = cmix(c, c3, sm(20, 60, y) * 0.8); c = cmix(c, c2, sm(0.16, 0.42, s) * (0.8 + 0.4 * (n2 - 0.5)));
        if (wy !== undefined && y < wy + 2.5) c = cmix(c, y < wy ? c2 : shore, sm(wy + 2.5, wy + 0.6, y) * 0.7);
        let k = 0, g0 = null; for (const g of G) for (const q of g.nc) { const t = sm(q[2] + 16, q[2] - 8, Math.hypot(x - q[0], z - q[1])); if (t > k) { k = t; g0 = g; } }
        if (k > 0) { const f = g0.from(x, z), b = G.colorFn ? G.colorFn(f[0], y, f[1], s) : G.floor ?? mix(c0, 0x4a4e56, 0.5); c = cmix(c, b, k * 0.85); }
        if (road && k < 0.4) { const d = polyD(road, x, z) + (n2 - 0.5) * 3; if (d < 9) c = cmix(c, road.c, sm(8, 3.4, d) * sm(0.3, 0.12, s) * 0.7); }   // 다져진 길: 가운데 비행로를 따라
        return cmix(c, mix(c, 0x000000, 0.25), (n2 - 0.5) * 0.6);
      };
      const road = th === "sea" ? null : Object.assign([L[0], L[2] || L[0]], { c: th.startsWith("snow") || th === "ice" ? mix(c1, 0x6a7488, 0.55) : mix(c1, th === "metal" || th === "coast" ? 0x3a3c40 : 0xf0dcc0, 0.42) });
      w.terrain(H, C, { rockLo: 0.3, rockHi: 0.52, ...GT[th], seg: w.quality === "low" ? 236 : 340 });
      if (wy !== undefined) w.water(wy, P.wc);
      P.n.forEach(([, u, v, kind, , , , ry], i) => { const [x, z] = uv(P, u, v), g = local(w, x, z, (ry ?? (i * 47) % 180) - P.A); PROP[kind](g, w.rand, P.b, th); });
      const sp = new Space(L, ZONES[id], { def, laneW: 14, zr: 8 }); for (const g of G) for (const c of g.nc) sp.take(c[0], c[1], c[2] + 4);
      sp.take(blue[0], blue[1], 40);
      const Fl = flora(w), r = w.rand, step = w.quality === "low" ? 34 : 26;
      scatter(w, sp, step, 540, (x, z) => { const y = w.h(x, z); if (wy !== undefined && y < wy + 0.6) return 0; const sl = Math.abs(w.h(x + 4, z) - y) + Math.abs(w.h(x, z + 4) - y); return small(w, sp, Fl, th, P.b, x, z, r, sl); }, { ring: 545 });
      const LC = P.b in { factory: 1, snow: 1, frost: 1 } ? [0x5ff0ff, 0x7dffa0, 0xffe14a] : base.id.startsWith("ail") ? [0x7ad8ff, 0xb08aff, 0x8affc0] : [0x9fe8ff, 0xffb04a, 0xff7ad6];
      L.forEach((pts, i) => lanes(w, [{ pts, color: LC[i % 3] }], { minY: wy === undefined ? -99 : wy + 0.1 }));
      if (P.b !== "orbit") outerGround(w, wy !== undefined ? wy - 1 : 6, wy !== undefined && (th === "sea" || th === "ice") ? P.wc : c0, "dirt");
      // 먼 산: 사막은 대지, 나머지는 봉우리 둘을 겹친 산줄기
      if (P.b !== "orbit" && th !== "sea" && th !== "ice") farRing(w, 760, 1050, 26, (x, z) => { const far = P.sky ? SKY[P.sky].fog.color : 0x808080, c = mix(c2, far, 0.4 + r() * 0.2), rr = 100 + r() * 120, hh = 60 + r() * 120; if (th === "desert") { w.cyl(x, -10, z, rr, hh * 0.7, c, { col: false, rt: rr * (0.6 + r() * 0.2), mat: "std:dirt", tile: 40 }); return; } for (let k = 0; k < 3; k++) { const q = k ? 0.5 + r() * 0.3 : 1; w.cyl(x + (k ? (r() - 0.5) * rr * 1.7 : 0), -10, z + (k ? (r() - 0.5) * rr * 1.7 : 0), rr * (0.7 + q * 0.4), hh * q, c, { col: false, rt: rr * 0.06, mat: "std:dirt", tile: 40 }); } });
    } finally { w.rand = saved; }
  };
  return def;
}
export const GRAFT_MAPS = Object.fromEntries(Object.entries(PLAN).map(([id, P]) => [id, make(id, P)]));
