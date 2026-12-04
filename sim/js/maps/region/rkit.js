// 지역 맵 묶음 1(협곡·공군기지·화산섬 r1~r3) 공용 도구 — V1.9x~
//  · 바깥 맵(r1·r3): 비워 둘 곳(비행로 띠·작전 구역·돌파 작전 요새/결전장 자리) 검사 Space, 흩어 놓기, 맵 밖 바닥판, 요새 자리 계산
//  · 실내 맵(r2): city-r2-cave.js 의 Cave(2m 격자 방·터널) 위에 — 벽 조명, 터널 갈비뼈, 지상 출구(수직구) 안내 간판·띠, 지상 사각형 바닥·가장자리,
//    def.land / def.space / def.hudHint / 지면 높이(w.h) 를 city_r2 와 같은 규칙으로 만드는 indoorApi
//  색·재질은 각 기본맵 키트를 그대로 쓴다(같은 세계처럼 보이게). 빛은 모두 고정(깜빡임·번쩍임 없음)
import * as THREE from "../../../vendor/three.module.min.js";
import { solid, TOP } from "./city-r2-cave.js";
import { lane } from "../lanes.js";
import { neonText, hangulOK } from "../city-kit.js";
import { beam } from "../canyon-kit.js";

export const DEG = Math.PI / 180;
export const glow = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ...o });
export const P = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { col: false, ...o });
export const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
export const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t))).getHex();
export const pick = (w, a) => a[(w.rand() * a.length) | 0];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// 선분까지 거리
export function segD(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1);
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
// 꺾은선 목록까지 거리
export function polyD(lines, x, z) {
  let d = 1e9;
  for (const L of lines) for (let i = 1; i < L.length; i++) d = Math.min(d, segD(x, z, L[i - 1][0], L[i - 1][1], L[i][0], L[i][1]));
  return d;
}

// ── 돌파 작전 요새·결전장 자리(maps/stagevar.js strikeFrame 과 같은 식) — 바깥 맵은 이 둘레를 비워 둔다 ──
//  요새: 기본 출발(combat.blue) 반대편, 반경 RE = 돌파 반경 - 70. 자동 변형은 ±7° 정도 흔들리고(fortJ), 자리 고르기가 30m 안에서 옮긴다
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export function fortSpot(def) {
  const size = def.land ? def.size : def.size + Math.min(240, Math.max(150, def.size * 0.9)), RE = size - 70, lim = size - 75, b = def.combat.blue;
  const H0 = (hashStr(def.id) % 1000) / 1000, fa = Math.atan2(b[1], b[0]) + Math.PI + (H0 - 0.5) * 0.5;
  const fin = [clamp(Math.cos(fa) * RE, -lim, lim), clamp(Math.sin(fa) * RE, -lim, lim)];
  const ax = fin[0] - b[0], az = fin[1] - b[1], al = Math.hypot(ax, az) || 1;
  return { fin, gate: [fin[0] - (ax / al) * 125, fin[1] - (az / al) * 125], size };
}

// ── 비워 둘 곳 + 차지한 자리 ──
//  lanes: [[x,z]...] 목록(양옆 laneW) · zones: ZONES 목록(반경 + zr) · keep: [[x,z,r]...] · def 를 주면 요새(150)·결전장(70) 자리도
export class Space {
  constructor(lanes, zones, o = {}) {
    this.lanes = lanes || []; this.zones = zones || []; this.occ = (o.keep || []).slice(); this.laneW = o.laneW ?? 12; this.zr = o.zr ?? 4;
    if (o.def) { const F = fortSpot(o.def); this.fort = F; this.occ.push([F.fin[0], F.fin[1], 150], [F.gate[0], F.gate[1], 70]); }
  }
  lane(x, z, r = 0) { return polyD(this.lanes, x, z) < this.laneW + r; }
  zone(x, z, r = 0) { return this.zones.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + this.zr + r); }
  used(x, z, r = 0) { return this.occ.some(([ox, oz, or]) => Math.hypot(x - ox, z - oz) < or + r); }
  free(x, z, r = 0, o = {}) { return !(o.lane !== false && this.lane(x, z, r)) && !(o.zone !== false && this.zone(x, z, r)) && !this.used(x, z, r + (o.gap || 0)); }
  take(x, z, r) { this.occ.push([x, z, r]); }
}

// 격자 흩어 놓기: step 간격 격자점마다 흔들어 fn(x, z, r) — fn 이 반경을 돌려주면 차지. lim: 사각 범위(최대 |x|,|z|), inner: 이 안은 건너뜀
export function scatter(w, sp, step, lim, fn, o = {}) {
  const r = w.rand;
  for (let gx = -lim; gx <= lim; gx += step) for (let gz = -lim; gz <= lim; gz += step) {
    const x = gx + (r() - 0.5) * step * 0.8, z = gz + (r() - 0.5) * step * 0.8;
    if (o.inner && Math.max(Math.abs(x), Math.abs(z)) < o.inner) continue;
    if (o.ring && Math.hypot(x, z) > o.ring) continue;
    const rr = fn(x, z, r);
    if (rr) sp.take(x, z, rr);
  }
}

// 맵 밖 바닥판(지형 격자 바깥): 지평선까지 이어지게 (충돌 없음 — 비행 한계 밖)
export function outerGround(w, y, color, tex = "dirt", tile = 9, E = null) {
  const e = E ?? w.size + 250, F = 2400;
  for (const b of [[-F, F, -F, -e], [-F, F, e, F], [-F, -e, -e, e], [e, F, -e, e]]) {
    w.box((b[0] + b[1]) / 2, y - 0.4, (b[2] + b[3]) / 2, b[1] - b[0], 0.4, b[3] - b[2], color, { col: false, ao: false, mat: "std:" + tex, tile: tile * 4 });
  }
}

// 비행로 유도등(맵 공통 lane) 묶음
export function lanes(w, L, o = {}) { for (const l of L) lane(w, l.pts, { color: l.color, width: l.width || 22, minY: o.minY ?? 0, up: o.up ?? 0.12 }); }

// ════════════════════════════════════════════════════════════════════
// 실내 맵(r2) 공용
// ════════════════════════════════════════════════════════════════════

// 벽 조명: 벽 마감판(cv.runs)을 따라 일정 간격 고정 등 + 바닥 빛 웅덩이. COL[테마번호] = [색...], hy(테마) = 등 높이 상한
export function wallLights(w, cv, COL, WY, o = {}) {
  for (const r of cv.runs) {
    const cols = COL[r.th]; if (!cols || r.len < 6) continue;
    const n = Math.max(1, Math.floor(r.len / (o.step || 14))), H = r.c - r.f, y = r.f + Math.min(Math.max(H - 3.2, 2.4), (o.hy && o.hy[r.th]) || 5.2);
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * r.len, c = cols[k % cols.length], along = r.z0 === r.z1;
      const x = along ? r.x0 + t : r.x0 + r.nx * 0.45, z = along ? r.z0 + r.nz * 0.45 : r.z0 + t;
      w.box(x, y - 0.12, z, along ? 1.7 : 0.35, 0.55, along ? 0.35 : 1.7, o.housing ?? 0x22252c, { col: false });
      glow(w, x + r.nx * 0.1, y - 0.02, z + r.nz * 0.1, along ? 1.4 : 0.3, 0.32, along ? 0.3 : 1.4, c);
      const px = x + r.nx * 3, pz = z + r.nz * 3, fy = Math.max(cv.floorAt(px, pz), WY);
      w.pool(px, fy + 0.04, pz, 5.5, c, 0.3);
    }
  }
}

// 터널 갈비뼈(room.axis 가 있는 방): 12m 마다 양옆 기둥 + 천장 보, 사이 천장 등. style(r) → { col, mat, light, lightCol } | null
export function ribs(w, cv, style) {
  for (const r of cv.rooms) {
    if (!r.axis) continue;
    const S = style(r); if (!S) continue;
    const AX = r.axis === "x", a0 = AX ? r.x0 : r.z0, a1 = AX ? r.x1 : r.z1, b0 = AX ? r.z0 : r.x0, b1 = AX ? r.z1 : r.x1, W = b1 - b0, bc = (b0 + b1) / 2, f = r.floor, c = r.ceil;
    const at = (a, b) => (AX ? [a, b] : [b, a]);
    for (let a = a0 + 6; a <= a1 - 5; a += S.step || 12) {
      for (const s of [-1, 1]) {
        const [x, z] = at(a, bc + s * (W / 2 - 0.7)), [ox, oz] = at(a, bc + s * (W / 2 + 1));
        if (cv.open(ox, oz)) continue;
        w.box(x, f, z, AX ? S.t || 1.2 : 1.4, c - f, AX ? 1.4 : S.t || 1.2, S.col, { mat: S.mat, tile: 3, ao: false });
      }
      const [x, z] = at(a, bc);
      w.box(x, c - (S.beam || 1.1), z, AX ? S.t || 1.2 : W, S.beam || 1.1, AX ? W : S.t || 1.2, S.col, { mat: S.mat, tile: 3, col: false, ao: false });
      if (S.light !== false) { const [lx, lz] = at(a + 6, bc); glow(w, lx, c - 0.25, lz, AX ? 3.2 : 0.35, 0.14, AX ? 0.35 : 3.2, S.lightCol ?? 0xd8e4f0); }
    }
  }
}

// 지상 출구 간판(▲·▶·◀) 재질 — 간판 아틀라스와 따로 작은 캔버스
const EXIT_COL = 0x5dff8a;
function exitTex(w, arrow, word) {
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 192;
  const g = cv.getContext("2d"), ko = hangulOK();
  g.fillStyle = "#06140c"; g.fillRect(0, 0, 512, 192);
  g.strokeStyle = "#5dff8a"; g.lineWidth = 10; g.strokeRect(8, 8, 496, 176);
  const ax = arrow === "◀" ? 86 : 426, tx = arrow === "◀" ? 300 : 212;
  neonText(g, arrow, ax, 98, 120, "#ffffff", 150);
  neonText(g, ko ? word || "지상 출구" : "EXIT UP", tx, 82, ko ? 64 : 58, "#5dff8a", 300);
  neonText(g, "SURFACE EXIT", tx, 146, 30, "#c8ffd8", 300);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  w.disposables.push(t);
  const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, fog: false });
  m.color.setScalar(1.25);
  return m;
}
// 지상 출구 안내: 수직구(SHAFT [x0,x1,z0,z1], 바닥 F) 벽을 타고 오르는 초록 띠·▲ 표지, 위에서 떨어지는 빛 기둥,
//  signs: [[화살표, x, y, z, 폭, ry], ...] (ry: 간판 면이 향하는 쪽, 0 = +z) · floor: 바닥 유도등 꺾은선 목록 (minY 바닥)
export function exitWay(w, SHAFT, F, signs, floor, o = {}) {
  const [hx0, hx1, hz0, hz1] = SHAFT, cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2;
  const M = { "▲": exitTex(w, "▲", o.word), "▶": exitTex(w, "▶", o.word), "◀": exitTex(w, "◀", o.word) }, G = new THREE.PlaneGeometry(1, 0.375);
  w.disposables.push(G);
  for (const [a, x, y, z, wd, ry] of signs) { const s = new THREE.Mesh(G, M[a]); s.position.set(x, y, z); s.scale.setScalar(wd); s.rotation.y = ry * DEG; s.userData.keep = true; w.scene.add(s); }
  for (const pts of floor || []) lane(w, pts, { color: EXIT_COL, width: 8, step: 10, minY: o.minY ?? F + 0.1, up: 0.12 });
  const gl = (x, y, z, sx, sy, sz, k = 0.75, oo) => glow(w, x, y, z, sx, sy, sz, dim(EXIT_COL, k), oo);
  const H = TOP - F;
  for (const [x, z] of [[hx1 - 0.15, hz0 + 1], [hx1 - 0.15, hz1 - 1], [hx0 + 0.15, hz1 - 1], [hx0 + 0.15, hz0 + 1]]) gl(x, F, z, 0.3, H, 0.3, 0.6);
  gl(hx1 - 0.1, F, cz, 0.12, H, 0.6, 0.85);
  gl(cx, F, hz1 - 0.1, 0.6, H, 0.12, 0.85);
  for (let y = F + 6; y < TOP - 2; y += 10) for (const s of [-1, 1]) {
    gl(hx1 - 0.15, y, cz + s * 1.1, 0.12, 0.35, 2.8, 0.95, { rx: s * 32 });
    gl(cx + s * 1.1, y, hz1 - 0.15, 2.8, 0.35, 0.12, 0.95, { rz: -s * 32 });
  }
  w.shaft(cx, TOP + 2, cz, 1, Math.min(hx1 - hx0, hz1 - hz0) * 0.42, TOP - F + 2, o.sky ?? 0xd8ecff, 0.16);
  w.pool(cx, F + 0.03, cz, 9, o.sky ?? 0xd8ecff, 0.45);
  glow(w, cx, F + 0.02, cz, hx1 - hx0 - 1, 0.03, hz1 - hz0 - 1, dim(EXIT_COL, 0.35));
}

// 지상 사각형 바닥판(수직구 구멍만 빼고) — 윗면을 TOP 보다 6cm 높여 암반 윗면과 겹쳐 깜빡이지 않게
export function surfFloor(w, SURF, SHAFT, color, mat = "std:dirt", tile = 8) {
  const [S0, S1, S2, S3] = SURF, [hx0, hx1, hz0, hz1] = SHAFT;
  for (const [x0, x1, z0, z1] of [[S0, S1, S2, hz0], [S0, S1, hz1, S3], [S0, hx0, hz0, hz1], [hx1, S1, hz0, hz1]]) if (x1 > x0 && z1 > z0) w.box((x0 + x1) / 2, TOP - 0.24, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0, color, { mat, tile, col: false, ao: false });
}
// 지상 사각형 가장자리: 보이지 않는 벽(하늘 천장 + 40m 위까지) — 둘레는 보이는 절벽·구조물이 감싸 열린 하늘에 벽이 드러나지 않게 맵이 꾸민다
export function surfEdge(w, SURF) {
  const [S0, S1, S2, S3] = SURF, Y = TOP, WT = Y + 150;
  solid(w, S0 - 2, S0, Y - 1, WT, S2 - 2, S3 + 2); solid(w, S1, S1 + 2, Y - 1, WT, S2 - 2, S3 + 2);
  solid(w, S0, S1, Y - 1, WT, S2 - 2, S2); solid(w, S0, S1, Y - 1, WT, S3, S3 + 2);
}
// 지상의 충돌 상자(정확한 칸만): 바닥 TOP 기준 높이 y0..y1
export const surfSolid = (w, x0, x1, z0, z1, y0, y1) => solid(w, x0, x1, TOP + y0, TOP + y1, z0, z1);

// 수직구 꼭대기 난간 + 노란 테두리 빛
export function shaftRim(w, SHAFT, c = 0x5a5e66, y = TOP) {
  const [hx0, hx1, hz0, hz1] = SHAFT, cx = (hx0 + hx1) / 2;
  for (const z of [hz0 - 0.4, hz1 + 0.4]) { w.box(cx, y, z, hx1 - hx0 + 0.8, 1.2, 0.8, c, { mat: "metal", col: false }); glow(w, cx, y + 1.2, z, hx1 - hx0 + 0.8, 0.12, 0.85, dim(0xffe14a, 0.8)); }
  for (const x of [hx0 - 0.4, hx1 + 0.4]) glow(w, x, y + 0.08, (hz0 + hz1) / 2, 0.6, 0.06, hz1 - hz0, dim(0xffe14a, 0.8));
}

// ── 실내 맵 def 공용 함수 (city_r2 와 같은 규칙) ──
//  S = { SURF, INNER, SHAFT, onBlock(x, z, m) } — 지상 결전(def._surf) 동안 지상 바닥·자리 고르기
export function indoorApi(DEF, S) {
  const inShaft = (x, z, m = 0) => x >= S.SHAFT[0] - m && x < S.SHAFT[1] + m && z >= S.SHAFT[2] - m && z < S.SHAFT[3] + m;
  const I = S.INNER;
  return {
    inShaft,
    // 지형 높이: 열린 칸은 지하 바닥, 지상 사각형 안 암반 칸은 TOP, 그 밖 암반 0. 게임 쪽 w.h 는 지상 결전 동안 사각형 안을 TOP 으로
    heights(w, cv) {
      w.col.setTerrain((x, z) => { const k = cv.idx(x, z); if (k < 0) return 0; if (cv.ceil[k] > 0) return cv.floor[k]; return cv.inSurf(x, z) ? TOP : 0; });
      w.def._surf = false;
      w.h = (x, z, y) => { const f = w.col.height(x, z); return w.def._surf && f < TOP - 1 && !(y < TOP - 6) && cv.inSurf(x, z) && !inShaft(x, z) ? TOP : f; };
    },
    land(x, z) {
      const cv = DEF._cave; if (!cv) return false;
      if (this && this._surf) return x >= I[0] + 2 && x <= I[1] - 2 && z >= I[2] + 2 && z <= I[3] - 2 && !inShaft(x, z, 3) && !S.onBlock(x, z, 3);
      return cv.open(x, z);
    },
    space(x, z) {
      const cv = DEF._cave; if (!cv) return null;
      if (!cv.open(x, z) || (this && this._surf && cv.inSurf(x, z) && !inShaft(x, z))) return cv.inSurf(x, z) ? { floor: TOP, ceil: DEF.ceiling, w: 120, sky: true } : null;
      const f = cv.floorAt(x, z), c = cv.ceilAt(x, z) >= TOP ? DEF.ceiling : cv.ceilAt(x, z);
      const run = (dx, dz) => { let d = 0; while (d < 160 && cv.open(x + dx * (d + 2), z + dz * (d + 2))) d += 2; return d; };
      return { floor: f, ceil: c, w: Math.min(run(1, 0) + run(-1, 0), run(0, 1) + run(0, -1)) + 2 };
    },
    hudHint(h, s) {
      const SF = DEF.surface, sh = SF.shaft, p = s.player.body.pos, m = s.mode;
      if (p.y > SF.y - 4 || (m.guide && m.guide.viaShaft && m.guide.P && m.guide.on)) return;
      const d = Math.hypot(p.x - sh.x, p.z - sh.z);
      if (d > 120) return;
      const q = DEF._hintP || (DEF._hintP = p.clone());
      q.set(sh.x, sh.y0 + 10, sh.z);
      h.fade(clamp((120 - d) / 20, 0, 1));
      h.marker(q, s.camera, "#5dff8a", "지상 출구 ▲", d);
      h.fade(1);
    },
  };
}

// ════════════════════════════════════════════════════════════════════
// 바깥 맵 공용 소품 (모두 지형 높이 w.h 위에)
// ════════════════════════════════════════════════════════════════════

// 길·띠: 꺾은선 pts 를 seg m 조각으로 나눠 지형 기울기를 따라 눕힌 얇은 판 (충돌 없음). o.y 가 있으면 그 높이로 평평하게
export function ribbon(w, pts, wd, color, o = {}) {
  const seg = o.seg || 8, th = o.th ?? 0.25, lift = o.lift ?? 0.06;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / seg)), ry = Math.atan2(bx - ax, bz - az) / DEG;
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
      if (o.skip && o.skip((x0 + x1) / 2, (z0 + z1) / 2)) continue;
      const y0 = o.y ?? w.h(x0, z0), y1 = o.y ?? w.h(x1, z1), l = L / n, rx = Math.atan2(-(y1 - y0), l) / DEG;
      w.box((x0 + x1) / 2, (y0 + y1) / 2 + lift - th / 2, (z0 + z1) / 2, wd, th, l + 0.6, color, { ry, rx, col: false, ao: false, mat: o.mat || "std:asphalt", tile: o.tile || 6 });
      if (o.line && k % 2 === 0) w.box((x0 + x1) / 2, (y0 + y1) / 2 + lift + 0.01, (z0 + z1) / 2, 0.3, 0.04, l * 0.5, o.line, { ry, rx, col: false, ao: false });
    }
  }
}
// 전신주 줄 + 늘어진 전선: 꺾은선 pts 옆 off m 에 every m 마다 (skip(x, z) 가 참이면 건너뜀)
export function poles(w, pts, off, every, o = {}) {
  const tops = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let d = i === 1 ? 0 : every / 2; d < L; d += every) {
      const x = ax + ux * d + uz * off, z = az + uz * d - ux * off;
      if (o.skip && o.skip(x, z)) { tops.push(null); continue; }
      const y = w.h(x, z), h = o.h || 9;
      w.cyl(x, y - 0.5, z, 0.18, h + 0.5, o.color ?? 0x6a4a2c, { mat: "std:wood", tile: 2, rt: 0.14 });
      w.box(x, y + h - 0.9, z, 2.6, 0.18, 0.18, o.color ?? 0x6a4a2c, { ry: Math.atan2(ux, uz) / DEG + 90, col: false, mat: "std:wood", tile: 2 });
      tops.push([x, y + h - 0.6, z]);
    }
  }
  for (let i = 1; i < tops.length; i++) if (tops[i - 1] && tops[i] && Math.hypot(tops[i][0] - tops[i - 1][0], tops[i][2] - tops[i - 1][2]) < every * 1.6) wire(w, tops[i - 1], tops[i], 1.2);
}
export function wire(w, a, b, sag, color = 0x1a1d24, n = 6) {
  let px = a[0], py = a[1], pz = a[2];
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag;
    w.pipe(px, py, pz, x, y, z, 0.04, color, { col: false });
    px = x; py = y; pz = z;
  }
}
// 군용 천막(박공): 중심 (x, z), 길이 L(ry 방향), 폭 D, 높이 h
export function tent(w, x, z, L, D, h, ry, color, o = {}) {
  const y = o.y ?? w.h(x, z), s = Math.sin(ry * DEG), c = Math.cos(ry * DEG);
  for (const e of [-1, 1]) w.box(x + c * e * D * 0.25, y + h * 0.18, z - s * e * D * 0.25, D * 0.62, 0.22, L, color, { ry, rz: e * -Math.atan2(h, D / 2) / DEG, col: false, mat: "std:panel", tile: 3 });
  w.box(x, y, z, D * 0.8, h * 0.62, L * 0.98, color, { ry, mat: "std:panel", tile: 3, ao: false });
  w.box(x + s * (L / 2 + 0.02), y, z + c * (L / 2 + 0.02), D * 0.36, h * 0.5, 0.06, dim(color, 0.45), { ry, col: false });
}
// 모래주머니 벽 a → b (높이 1.2)
export function sandbags(w, ax, az, bx, bz, color = 0xbca57a) {
  const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az) / DEG, y = Math.min(w.h(ax, az), w.h(bx, bz));
  w.box((ax + bx) / 2, y - 0.1, (az + bz) / 2, 1.3, 1.3, L, color, { ry, mat: "std:dirt", tile: 1.5 });
  w.box((ax + bx) / 2, y + 1.2, (az + bz) / 2, 1.0, 0.3, L - 0.6, dim(color, 0.9), { ry, col: false, mat: "std:dirt", tile: 1.5 });
}
// 낡은 차(버려진 승용차·픽업): 바닥 가운데 (x, z), ry
export function wreck(w, x, z, ry, color, o = {}) {
  const y = o.y ?? w.h(x, z), s = Math.sin(ry * DEG), c = Math.cos(ry * DEG);
  w.box(x, y + 0.35, z, 1.9, 0.85, 4.4, color, { ry, mat: "paint" });
  w.box(x - s * 0.3, y + 1.2, z - c * 0.3, 1.7, 0.7, o.pickup ? 1.8 : 2.4, o.pickup ? color : dim(color, 0.9), { ry, mat: "paint", col: false });
  w.box(x - s * 0.3, y + 1.25, z - c * 0.3, 1.74, 0.5, o.pickup ? 1.4 : 2.0, 0x22303a, { ry, col: false });
  for (const [u, v] of [[-0.95, 1.4], [0.95, 1.4], [-0.95, -1.4], [0.95, -1.4]]) w.box(x + c * u + s * v, y, z - s * u + c * v, 0.3, 0.7, 0.7, 0x1c1e22, { ry, col: false });
}
// 철길(침목 + 레일 둘): pts 꺾은선, 높이 y(없으면 지형)
export function rails(w, pts, o = {}) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, ry = Math.atan2(ux, uz) / DEG;
    for (let d = 0; d < L; d += 2.4) { const x = ax + ux * d, z = az + uz * d; if (o.skip && o.skip(x, z)) continue; w.box(x, (o.y ?? w.h(x, z)) + 0.02, z, 2.6, 0.18, 0.5, o.tie ?? 0x4a3828, { ry, col: false, ao: false, mat: "std:wood", tile: 2 }); }
    const cx = (ax + bx) / 2, cz = (az + bz) / 2;
    if (o.y !== undefined) for (const g of [-0.75, 0.75]) w.box(cx + uz * g, o.y + 0.2, cz - ux * g, 0.14, 0.16, L, 0x8a8e96, { ry, col: false, mat: "metal" });
    if (o.y !== undefined) w.box(cx, o.y - 0.3, cz, 3.6, 0.36, L, o.bed ?? 0x6e6458, { ry, col: false, ao: false, mat: "std:dirt", tile: 3 });
  }
}
// 먼 원경 덩어리(충돌 없음): 둘레 R0~R1 에 n 개 — fn(x, z, i) 가 모양을 짓는다
export function farRing(w, R0, R1, n, fn) {
  const r = w.rand;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.25, d = R0 + r() * (R1 - R0); fn(Math.cos(a) * d, Math.sin(a) * d, i, a); }
}
// 격자 철탑(네 다리가 위로 좁아짐): 바닥 (x, y, z), 높이 h, 밑 반폭 a — 충돌은 가운데 캡슐 하나
export function lattice(w, x, y, z, h, a, c = 0x8a9098) {
  for (const [y0, y1, a0, a1] of [[0, 0.5, 1, 0.6], [0.5, 1, 0.6, 0.25]]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    beam(w, [x + sx * a * a0, y + h * y0, z + sz * a * a0], [x + sx * a * a1, y + h * y1, z + sz * a * a1], 0.3, c, { mat: "paint", col: false });
    beam(w, [x + sx * a * a0, y + h * y0, z + sz * a * a0], [x - sz * a * a1, y + h * y1, z + sx * a * a1], 0.1, c, { mat: "paint", col: false });
  }
  w.col.addCapsule(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + h, z), a * 0.6);
}
export { TOP, solid };

