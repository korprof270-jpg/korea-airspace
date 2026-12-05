// 네온 시티 반실사 장식(시범 · '높음' 품질 전용, world.real 일 때만 city.js 가 부른다)
//  · 큰 세로 광고판·가로 전광판: 지어낸 브랜드만 쓴다(실제 상표 없음). 밝기는 고정 — 깜박임·숨쉬기·스크롤 없음
//  · 옥상 잡동사니: 물탱크·실외기(팬 덮개)·안테나 기둥·배관 — 지붕 안쪽에만, 비행선 근처 지붕은 건너뛴다
//  · 모두 충돌 없는 장식이고 벽면에 붙거나 지붕 위에만 놓여 비행 통로를 막지 않는다. 충돌체·배치·출발점은 그대로
//  · 맵 난수(w.rand)를 쓰지 않는다(따로 씨앗을 둔 난수) → 다른 구역의 모양이 바뀌지 않는다
//  · 그리기 호출: 광고판 메시 1개 + 기존 재질 덩어리에 합쳐지는 상자들
import * as THREE from "../../vendor/three.module.min.js";
import { rng } from "../config.js";
import { DEG, TRS, G, bar, hangulOK } from "./city-kit.js";
import { flightLines } from "./city-detail.js";

const _v = new THREE.Vector3();
const hex = (c) => "#" + c.toString(16).padStart(6, "0");

// ── 광고 도안(모두 지어낸 이름) ──
// 세로판: [이름 줄들, 부제, 문구 줄들, 바탕 위색, 바탕 아래색, 강조색, 로고]
const TALL = [
  { name: ["VANTRA"], sub: "AIR MOBILITY", lines: ["FLY", "BEYOND", "THE GRID"], c0: 0x0a2a6a, c1: 0x06122e, ac: 0x5fc8ff, logo: "chevron" },
  { name: ["SOLENYX"], sub: "ENERGY", lines: ["CLEAN", "POWER FOR", "EVERY BLOCK"], c0: 0x05403e, c1: 0x041a20, ac: 0x4dffd2, logo: "sun" },
  { name: ["KYRO", "DYNE"], sub: "DRONEWORKS", lines: ["BUILT", "FOR THE", "NIGHT SKY"], c0: 0x4a0a46, c1: 0x16061e, ac: 0xff5ad8, logo: "hex" },
  { name: ["NEVARA"], sub: "BANK", lines: ["YOUR", "CITY", "YOUR", "FUTURE"], c0: 0x2e2410, c1: 0x0e0c08, ac: 0xffd27a, logo: "diamond" },
  { name: ["미래온", "MIRAEON"], sub: "MOBILE", lines: ["연결된", "도시", "CONNECTED"], c0: 0x5a0c14, c1: 0x1a0508, ac: 0xff6a6a, logo: "ring" },
  { name: ["ZENTARO"], sub: "RAMEN HOUSE", lines: ["HOT", "BOWLS", "ALL NIGHT"], c0: 0x5a2a06, c1: 0x1c0c04, ac: 0xffa040, logo: "bowl" },
  { name: ["QUILLAVO"], sub: "STUDIOS", lines: ["STORIES", "THAT", "LIGHT UP"], c0: 0x2a1060, c1: 0x0c0620, ac: 0xb48cff, logo: "chevron" },
  { name: ["하늘빛", "통신"], sub: "HANEULBIT TEL", lines: ["빠르게", "더 멀리", "SKY NET"], c0: 0x063a5a, c1: 0x04121e, ac: 0x6ae4ff, logo: "ring" },
];
// 가로판(전광판)
const WIDE = [
  { name: "BRAVIKA AIR", lines: ["FASTER · LIGHTER · SAFER"], c0: 0x7a0a1a, c1: 0x200408, ac: 0xffd0d0, logo: "chevron", slash: true },
  { name: "ORIVENT", lines: ["A BRIGHTER", "CITY TOMORROW"], c0: 0x6a1060, c1: 0x10102e, ac: 0xffc8f4, logo: "skyline" },
  { name: "LUMORAIL", lines: ["NIGHT LINE  24H", "RIVERSIDE ↔ SKY STN"], c0: 0x08304a, c1: 0x040c18, ac: 0x8ae8ff, logo: "ring" },
  { name: "PELIXA", lines: ["ICE COLD", "CITRUS SODA"], c0: 0x0a4a20, c1: 0x04140a, ac: 0xc8ff8a, logo: "sun" },
];

function logo(g, kind, cx, cy, s, col) {
  g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = s * 0.09; g.lineJoin = "round"; g.lineCap = "round";
  g.shadowColor = col; g.shadowBlur = s * 0.25;
  if (kind === "chevron") { for (const k of [0, 0.32]) { g.beginPath(); g.moveTo(cx - s * 0.45, cy - s * 0.25 + k * s); g.lineTo(cx, cy + s * 0.12 + k * s); g.lineTo(cx + s * 0.45, cy - s * 0.25 + k * s); g.stroke(); } }
  else if (kind === "sun") { g.beginPath(); g.arc(cx, cy, s * 0.22, 0, 7); g.fill(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.beginPath(); g.moveTo(cx + Math.cos(a) * s * 0.32, cy + Math.sin(a) * s * 0.32); g.lineTo(cx + Math.cos(a) * s * 0.45, cy + Math.sin(a) * s * 0.45); g.stroke(); } }
  else if (kind === "hex") { g.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i / 6) * 6.283 + 0.52; g[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * s * 0.42, cy + Math.sin(a) * s * 0.42); } g.stroke(); g.beginPath(); g.arc(cx, cy, s * 0.13, 0, 7); g.fill(); }
  else if (kind === "diamond") { g.beginPath(); g.moveTo(cx, cy - s * 0.45); g.lineTo(cx + s * 0.32, cy); g.lineTo(cx, cy + s * 0.45); g.lineTo(cx - s * 0.32, cy); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(cx, cy - s * 0.2); g.lineTo(cx + s * 0.14, cy); g.lineTo(cx, cy + s * 0.2); g.lineTo(cx - s * 0.14, cy); g.fill(); }
  else if (kind === "ring") { g.beginPath(); g.arc(cx, cy, s * 0.38, 0, 7); g.stroke(); g.beginPath(); g.arc(cx, cy, s * 0.2, 0.6, 5.2); g.stroke(); }
  else if (kind === "bowl") { g.beginPath(); g.arc(cx, cy - s * 0.05, s * 0.4, 0.1, Math.PI - 0.1); g.closePath(); g.fill(); for (const k of [-0.15, 0, 0.15]) { g.beginPath(); g.moveTo(cx + k * s, cy - s * 0.15); g.quadraticCurveTo(cx + k * s + s * 0.08, cy - s * 0.32, cx + k * s, cy - s * 0.48); g.stroke(); } }
  else if (kind === "skyline") { g.shadowBlur = 0; for (let i = 0; i < 9; i++) { const bw = s * 0.11, bh = s * (0.25 + ((i * 37) % 7) * 0.08); g.globalAlpha = 0.85; g.fillRect(cx - s * 0.5 + i * bw * 1.05, cy + s * 0.4 - bh, bw, bh); } g.globalAlpha = 1; }
  g.restore();
}

function text(g, t, x, y, size, col, maxW, weight = "800", blur = 0.3) {
  g.save(); g.font = `${weight} ${size}px "Segoe UI", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  const m = g.measureText(t).width; if (m > maxW) { g.translate(x, y); g.scale(maxW / m, 1); g.translate(-x, -y); }
  g.shadowColor = col; g.shadowBlur = size * blur; g.fillStyle = col; g.fillText(t, x, y); g.shadowBlur = 0; g.fillText(t, x, y);
  g.restore();
}

// 아틀라스: 세로판 8칸(256×640) 한 줄 + 가로판 4칸(512×256) 한 줄
function atlas() {
  const W = 2048, H = 1024, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), ko = hangulOK(), uv = { tall: [], wide: [] };
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  TALL.forEach((d, i) => {
    const x = i * 256, cw = 256, ch = 640;
    g.save(); g.translate(x, 0); g.beginPath(); g.rect(0, 0, cw, ch); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, hex(d.c0)); gr.addColorStop(1, hex(d.c1)); g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
    // 은은한 사선 무늬(인쇄 질감)와 가장자리 테
    g.globalAlpha = 0.07; g.strokeStyle = "#ffffff"; g.lineWidth = 2; for (let k = -ch; k < cw; k += 18) { g.beginPath(); g.moveTo(k, ch); g.lineTo(k + ch, 0); g.stroke(); } g.globalAlpha = 1;
    g.strokeStyle = hex(d.ac); g.globalAlpha = 0.55; g.lineWidth = 4; g.strokeRect(8, 8, cw - 16, ch - 16); g.globalAlpha = 1;
    const ac = hex(d.ac), names = d.name.filter((n) => ko || !/[가-힣]/.test(n));
    logo(g, d.logo, cw / 2, 100, 120, ac);
    names.forEach((n, k) => text(g, n, cw / 2, 205 + k * 58, 54, "#ffffff", cw - 30));
    let y = 205 + names.length * 58 + 6;
    text(g, d.sub, cw / 2, y, 22, ac, cw - 40, "600", 0.2); y += 34;
    g.fillStyle = ac; g.globalAlpha = 0.6; g.fillRect(cw / 2 - 40, y, 80, 3); g.globalAlpha = 1; y += 48;
    d.lines.filter((n) => ko || !/[가-힣]/.test(n)).forEach((n) => { text(g, n, cw / 2, y, 34, "#e8f0ff", cw - 40, "700", 0.15); y += 46; });
    g.restore();
    uv.tall.push([x / W, 1 - ch / H, (x + cw) / W, 1]);
  });
  WIDE.forEach((d, i) => {
    const x = i * 512, y0 = 640, cw = 512, ch = 256;
    g.save(); g.translate(x, y0); g.beginPath(); g.rect(0, 0, cw, ch); g.clip();
    const gr = g.createLinearGradient(0, 0, cw, ch); gr.addColorStop(0, hex(d.c0)); gr.addColorStop(1, hex(d.c1)); g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
    if (d.slash) { g.globalAlpha = 0.25; g.fillStyle = "#ff8a8a"; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(40 + k * 60, ch); g.lineTo(140 + k * 70, 0); g.lineTo(160 + k * 70, 0); g.lineTo(60 + k * 60, ch); g.fill(); } g.globalAlpha = 1; }
    const ac = hex(d.ac);
    logo(g, d.logo, 70, 70, 90, ac);
    text(g, d.name, 300, 62, 46, "#ffffff", 360);
    d.lines.forEach((n, k) => text(g, n, cw / 2 + 20, 140 + k * 48, 36, ac, cw - 80, "700", 0.2));
    g.restore();
    uv.wide.push([x / W, 1 - (y0 + ch) / H, (x + cw) / W, 1 - y0 / H]);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return { tex: t, uv };
}

// 판 하나: 중심 (x,y,z), 바깥 방향 ry(도, 0 = +z), 폭·높이
function quad(P, U, I, x, y, z, ry, hw, hh, uv) {
  const b = P.length / 3, m = TRS(x, y, z, ry);
  for (const [lx, ly, tu, tv] of [[-hw, -hh, 0, 0], [hw, -hh, 1, 0], [hw, hh, 1, 1], [-hw, hh, 0, 1]]) {
    _v.set(lx, ly, 0).applyMatrix4(m); P.push(_v.x, _v.y, _v.z);
    U.push(uv[0] + (uv[2] - uv[0]) * tu, uv[1] + (uv[3] - uv[1]) * tv);
  }
  I.push(b, b + 1, b + 2, b, b + 2, b + 3);
}

// ── 광고판: 큰 빌딩 벽면에 붙인다 ──
function billboards(w, K, r) {
  const A = atlas(), P = [], U = [], I = [];
  let nt = 0, nw = 0;
  const _q = new THREE.Vector3();
  for (const b of K.facades || []) {
    const { x, z, sx: wd, sz: dp, y: y0, sy: h } = b;
    if (h < 22) continue;
    // 길을 보는 면만: 면 앞 4m 가 비어 있어야 한다(옆 건물에 붙은 면 제외)
    const faces = [[1, 0, dp], [-1, 0, dp], [0, 1, wd], [0, -1, wd]].filter((f) => f[2] >= 15 && !w.col.blocked(_q.set(x + f[0] * (wd / 2 + 4), y0 + Math.min(h * 0.5, 14), z + f[1] * (dp / 2 + 4)), 2));
    // 큰 빌딩은 두 면, 중간 빌딩은 절반만 한 면. 도심(원점) 쪽을 보는 면을 먼저 (중심가 도로에서 잘 보이게)
    let left = h >= 45 ? 2 : r() < 0.5 ? 1 : 0;
    faces.sort((a, c) => (a[0] * x + a[1] * z) - (c[0] * x + c[1] * z));
    while (faces.length && left-- > 0) {
      const [dx, dz, fw] = faces.splice(r() < 0.75 ? 0 : (r() * faces.length) | 0, 1)[0];
      const ry = Math.atan2(dx, dz) / DEG, off = 0.5;
      const fx = x + dx * (wd / 2 + off), fz = z + dz * (dp / 2 + off);
      const wide = h < 40 && fw >= 20 && r() < 0.5;
      let bw, bh, uv, col;
      if (wide) { bw = Math.min(14, fw - 6); bh = bw / 2; const d = WIDE[nw % WIDE.length]; uv = A.uv.wide[nw++ % WIDE.length]; col = d.c0; }
      else { bw = Math.min(8, fw - 7); bh = Math.min(bw * 2.5, h * 0.62); const d = TALL[nt % TALL.length]; uv = A.uv.tall[nt++ % TALL.length]; col = d.ac; }
      if (bw < 5) continue;
      const base = y0 + (y0 ? 1.5 : 7.5);
      const cy = Math.min(y0 + h - bh / 2 - 3, base + bh / 2 + r() * Math.max(0, h * 0.3 - bh * 0.3));
      const sk = (r() - 0.5) * Math.max(0, fw - bw - 8);     // 면 안에서 옆으로 조금 비켜
      const px = fx + dz * sk, pz = fz + dx * sk;
      quad(P, U, I, px, cy, pz, ry, bw / 2, bh / 2, uv);
      // 뒤 틀(어두운 금속 테)
      w.box(px - dx * 0.2, cy - bh / 2 - 0.35, pz - dz * 0.2, dx ? 0.3 : bw + 0.7, bh + 0.7, dx ? bw + 0.7 : 0.3, 0x15171c, { col: false, ao: false, mat: "metal" });
      // 보도에 번지는 판 색 (가산 웅덩이, 고정) — 땅에 가까운 판만
      if (!y0) w.pool(px + dx * 5, 0.2, pz + dz * 5, Math.min(9, bw), col, 0.2);
    }
  }
  if (!I.length) { A.tex.dispose(); return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  g.computeBoundingSphere();
  const mat = new THREE.MeshBasicMaterial({ map: A.tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.color.setScalar(w.night ? 1.35 : 0.95);   // 밤엔 블룸에 살짝 번질 만큼, 낮엔 햇빛 아래 화면 밝기
  const mesh = new THREE.Mesh(g, mat);
  mesh.userData.lod = false; mesh.userData.toonDone = true;
  w.scene.add(mesh);
  w.disposables.push(g, mat, A.tex);
}

// ── 옥상 잡동사니 ──
function rooftops(w, K, r, near) {
  const MET = 0x6a717c, DK = 0x2c3138;
  for (const t of K.towers || []) {
    const { x, z, wd, dp, y0, h, roof } = t, ry = y0 + h + 0.7, hx = wd / 2, hz = dp / 2;
    if (roof === "none" || roof === "heli" || wd < 12 || dp < 12) continue;
    if (near(x, z, Math.max(hx, hz) + 6, ry + 12)) continue;     // 지붕 근처로 비행선이 지나면 비워 둔다
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], k0 = (r() * 4) | 0;
    // 물탱크: 네 다리 위 원통 + 뚜껑 + 사다리
    if (roof !== "tank" && roof !== "pool" && r() < 0.6) {
      const [ax, az] = q[k0], tx = x + ax * (hx - 3.2), tz = z + az * (hz - 3.2), R = 1.2 + r() * 0.5, H = 2 + r() * 1.2;
      for (const [lx, lz] of q) bar(w, tx + lx * R * 0.7, ry, tz + lz * R * 0.7, tx + lx * R * 0.7, ry + 1.3, tz + lz * R * 0.7, 0.09, DK);
      w.box(tx, ry + 1.25, tz, R * 1.9, 0.12, R * 1.9, DK, { col: false });
      w.cyl(tx, ry + 1.37, tz, R, H, 0x8a8f96, { col: false, mat: "std:corrug", tile: 2 });
      w.mesh(G.cone(12, 0.15), TRS(tx, ry + 1.37 + H + 0.25, tz, 0, R * 1.02, 0.5, R * 1.02), 0x5a5f68, "metal");
      bar(w, tx + R + 0.15, ry, tz, tx + R + 0.15, ry + 1.37 + H, tz, 0.04, DK, "metal", 4);
    }
    // 실외기: 상자 위 팬 덮개(검은 원판 + 테)
    const n = 2 + ((r() * 3) | 0), [bx, bz] = q[(k0 + 2) % 4];
    for (let i = 0; i < n; i++) {
      const ux = x + bx * (hx - 2.6) - bx * i * 2.3 * (wd >= dp ? 1 : 0), uz = z + bz * (hz - 2.6) - bz * i * 2.3 * (wd >= dp ? 0 : 1);
      w.box(ux, ry, uz, 1.9, 1.1, 1.9, 0x8d939c, { col: false, mat: "std:panel", tile: 2 });
      w.cyl(ux, ry + 1.1, uz, 0.72, 0.06, 0x1a1c20, { col: false, mat: "metal" });
      w.cyl(ux, ry + 1.16, uz, 0.12, 0.05, 0x9aa0a8, { col: false, mat: "metal" });
    }
    // 배관: 실외기에서 계단실 쪽으로 낮게
    { const [cx, cz] = q[(k0 + 1) % 4], px = x + cx * (hx - 1.4), pz = z + cz * (hz - 1.4);
      bar(w, px, ry + 0.35, pz, x + bx * (hx - 1.4), ry + 0.35, pz, 0.12, 0x7a8088, "metal", 6);
      bar(w, x + bx * (hx - 1.4), ry + 0.35, pz, x + bx * (hx - 1.4), ry + 0.35, z + bz * (hz - 1.4), 0.12, 0x7a8088, "metal", 6); }
    // 안테나 기둥(가는 막대 + 가로대) — 키가 커서 비행선과 더 멀리 떨어진 지붕에만
    if (r() < 0.5 && !near(x, z, Math.max(hx, hz) + 12, ry + 18)) {
      const [ax, az] = q[(k0 + 3) % 4], mx = x + ax * (hx - 1.6), mz = z + az * (hz - 1.6), mh = 5 + r() * 4;
      bar(w, mx, ry, mz, mx, ry + mh, mz, 0.07, MET, "metal", 5);
      for (let k = 1; k <= 2; k++) { const y = ry + mh * (0.55 + k * 0.18), L = 0.9 - k * 0.2; bar(w, mx - L, y, mz, mx + L, y, mz, 0.03, MET, "metal", 4); bar(w, mx, y, mz - L, mx, y, mz + L, 0.03, MET, "metal", 4); }
      for (const [lx, lz] of [[1, 0], [-1, 0], [0, 1]]) bar(w, mx, ry + mh * 0.6, mz, mx + lx * 1.6, ry, mz + lz * 1.6, 0.015, 0x40454c, "metal", 3);   // 당김줄
    }
  }
}

// 빌드 중 외벽 상자 기록: w.box 를 잠깐 감싸 '불 켜진 외벽' 재질의 회전 없는 상자만 모은다(난수·배치에는 손대지 않는다)
export function recordFacades(w, K) {
  const box = w.box, list = (K.facades = []);
  w.box = function (x, y, z, sx, sy, sz, c, o = {}) {
    if (o.mat === "lit:facadelit" && !o.ry && o.col !== false) list.push({ x, y, z, sx, sy, sz });
    return box.call(this, x, y, z, sx, sy, sz, c, o);
  };
  return () => { w.box = box; };
}

export function cityReal(w, K, def) {
  const r = rng(9137), near = flightLines(def);
  rooftops(w, K, r, near);
  billboards(w, K, r);
}
