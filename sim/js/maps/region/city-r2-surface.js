// 네온 시티 지하(city_r2) · 지상 출구 광장: 저류조 동쪽 끝의 비상 수직구(수직 88m)를 타고 오르면 나오는 밤의 도심
//  돌파 작전 7단계(묶음 최종전) 2단계 — 요새 공성·최종 보스는 좁은 지하가 아니라 이 지상에서 벌어진다 (큰 보스가 움직일 수 있게)
//  사용자 피드백 "지상 광장이 감옥 같다": 지붕·하늘 뚜껑·광장을 두른 90m 빌딩 벽을 없애고, 넓이를 약 3배로 — 하늘이 트인 도심 거리
//  · 지상 바닥 = 암반 윗면(TOP 86m). SURF 사각형 안의 암반·천장 판 충돌체는 윗면이 TOP (city-r2-cave.js), 밑에 지하 방이 있는 칸도 바닥판이 받친다
//  · 지상 결전 동안(def._surf) 게임 쪽 지면 높이(w.h)는 사각형 안을 모두 TOP 로 본다 (city-r2.js) — 물리 충돌 지형은 그대로 지하 바닥
//  · 가장자리: 보이지 않는 벽(하늘 천장 + 40m 보다 높게)만. 둘레는 중층 건물(26~56m)과 그 사이 거리, 바깥에는 충돌 없는 먼 스카이라인
//  좌표: 수직구 x 26..44, z 76..94 · 요새 자리(fin) (122, 44) · 다시 나오는 자리 (54, 98)
import * as THREE from "../../../vendor/three.module.min.js";
import { MAG, CYA, YEL, GRN, ORG, VIO, WARM, neonText, hangulOK } from "../city-kit.js";
import { lane } from "../lanes.js";
import { solid, TOP } from "./city-r2-cave.js";

export const SURF = [-4, 220, -40, 220];           // 지상 사각형 (이 안은 바닥 = TOP, 가장자리에 보이지 않는 벽)
export const INNER = [-2, 218, -38, 218];          // 지상 유닛·자리 고르기가 쓰는 바닥 (건물 자리는 BLOCKS 로 뺀다)
export const SHAFT = [26, 44, 76, 94];             // 비상 수직구 (저류조 동쪽 끝과 이어짐)
export const SURF_FIN = [122, 44], SURF_GATE = [112, 54], SURF_SP = [54, 98];   // 요새 · 결전(요새 안뜰) · 다시 나오는 자리
export const SURF_K = 0.8;                         // 요새 크기 배율 (반지름 46m — 수직구·거리와 겹치지 않게)
// 도심 블록 [x0, x1, z0, z1, 높이]: 둘레는 중층, 안쪽은 낮게. 블록 사이 16~18m 가 거리. 요새(반지름 약 68m)·수직구·다시 나오는 자리는 비운다
export const BLOCKS = [
  // 남쪽 두 줄 (앞줄은 낮게, 뒷줄은 둘레)
  [0, 28, 130, 156, 22], [46, 78, 130, 156, 30], [96, 126, 130, 156, 18], [144, 172, 130, 156, 26], [190, 216, 130, 156, 34],
  [0, 28, 174, 216, 44], [46, 78, 174, 216, 36], [96, 126, 174, 216, 52], [144, 172, 174, 216, 40], [190, 216, 174, 216, 56],
  // 동쪽 둘레
  [196, 216, -36, -8, 48], [196, 216, 10, 36, 38], [196, 216, 54, 84, 46], [196, 216, 100, 114, 30],
  // 북쪽 둘레 (요새 바깥 건물 자리는 비운다)
  [-2, 24, -38, -24, 40], [42, 70, -38, -24, 32], [88, 108, -38, -28, 28], [136, 150, -38, -28, 36], [158, 184, -38, -24, 44],
  // 서쪽 둘레 (수직구 옆 건물에 출구 간판)
  [-2, 16, -6, 22, 34], [-2, 16, 40, 64, 28], [-2, 16, 76, 94, 24], [-2, 16, 104, 116, 20],
  // 안쪽 낮은 상가 (엄폐물)
  [66, 84, 112, 122, 10], [20, 34, 24, 40, 12],
];
export const inShaft = (x, z, m = 0) => x >= SHAFT[0] - m && x < SHAFT[1] + m && z >= SHAFT[2] - m && z < SHAFT[3] + m;
export function onBlock(x, z, m = 0) { for (const b of BLOCKS) if (x >= b[0] - m && x <= b[1] + m && z >= b[2] - m && z <= b[3] + m) return true; return false; }
const glow = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ...o });
const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const Y = TOP;

// 빌딩 한 동: 몸체(충돌은 정확한 상자) + 네 면에 층마다 창(켜진 창은 절반 아래, 밝기 고정) + 옥상 테두리 빛
function tower(w, x0, x1, z0, z1, h, body, win, col = true) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0;
  w.box(cx, Y, cz, sx, h, sz, body, { mat: "std:panel", tile: 4, col: false, ao: false });
  if (col) solid(w, x0, x1, Y - 2, Y + h, z0, z1);
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const along = nz !== 0, L = (along ? sx : sz) - 3, n = Math.max(1, Math.floor(L / 4.8));
    for (let y = Y + 6, f = 0; y < Y + h - 5; y += 6, f++) for (let i = 0; i < n; i++) {
      const hsh = (Math.floor(cx * 3 + cz * 7) + f * 13 + i * 29 + nx * 5 + nz * 11 + 70) % 7; if (hsh > 2) continue;
      const o = -L / 2 + (i + 0.5) * (L / n);
      glow(w, cx + (along ? o : nx * (sx / 2 + 0.06)), y, cz + (along ? nz * (sz / 2 + 0.06) : o), along ? 2.4 : 0.1, 1.6, along ? 0.1 : 2.4, dim(win, 0.24 + hsh * 0.08));
    }
  }
  rim(w, cx, Y + h - 0.4, cz, sx + 0.3, sz + 0.3, 0.4, dim(win, 0.5));
}
// 옥상 테두리 빛: 네 변만 가는 띠로 (지붕 전체를 덮는 빛 판은 위에서 보면 색 판처럼 보인다)
function rim(w, cx, y, cz, sx, sz, t, c) {
  glow(w, cx, y, cz - sz / 2, sx, t, t, c); glow(w, cx, y, cz + sz / 2, sx, t, t, c);
  glow(w, cx - sx / 2, y, cz, t, t, sz, c); glow(w, cx + sx / 2, y, cz, t, t, sz, c);
}

export function surface(w, K) {
  const [hx0, hx1, hz0, hz1] = SHAFT, [S0, S1, S2, S3] = SURF;
  // ── 바닥: 젖은 아스팔트 (수직구 구멍만 빼고). 윗면을 암반·천장 판 윗면(TOP)보다 6cm 높여 겹쳐 깜빡이지 않게 ──
  for (const [x0, x1, z0, z1] of [[S0, S1, S2, hz0], [S0, S1, hz1, S3], [S0, hx0, hz0, hz1], [hx1, S1, hz0, hz1]]) w.box((x0 + x1) / 2, Y - 0.24, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0, 0x34363c, { mat: "std:wetasphalt", tile: 8, col: false, ao: false });
  // ── 도심 블록: 보도 판 + 빌딩 ──
  const BODY = [0x2a2e3a, 0x343848, 0x262a34, 0x30343e], WIN = [WARM, CYA, MAG, 0xd6e8ff, YEL];
  BLOCKS.forEach(([x0, x1, z0, z1, h], n) => {
    w.box((x0 + x1) / 2, Y, (z0 + z1) / 2, x1 - x0 + 6, 0.22, z1 - z0 + 6, 0x6a6c72, { mat: "std:panel", tile: 3, col: false, ao: false });
    tower(w, x0, x1, z0, z1, h, BODY[n % 4], WIN[n % 5]);
  });
  // 차선(바닥 빛, 고정): 남쪽 동서 거리 · 남북 거리들 · 횡단보도
  for (let x = 4; x < 214; x += 12) glow(w, x, Y + 0.08, 165, 6, 0.04, 0.4, dim(YEL, 0.5));
  for (const x of [37, 87, 135, 181]) for (let z = 118; z < 214; z += 12) if (z < 158 || z > 172) glow(w, x, Y + 0.08, z, 0.4, 0.04, 6, dim(YEL, 0.45));
  for (let z = -30; z < 126; z += 12) glow(w, 189, Y + 0.08, z, 0.4, 0.04, 6, dim(YEL, 0.4));
  for (let k = 0; k < 7; k++) { w.box(30 + k * 2.4, Y + 0.08, 165, 1.3, 0.04, 8, 0xd8d8d8, { col: false, ao: false }); w.box(128 + k * 2.4, Y + 0.08, 165, 1.3, 0.04, 8, 0xd8d8d8, { col: false, ao: false }); }
  // ── 가장자리: 보이지 않는 벽 (하늘 천장 170m + 40m 위까지) — 지붕·하늘 뚜껑은 없다 ──
  const WT = Y + 150;
  solid(w, S0 - 2, S0, Y - 1, WT, S2 - 2, S3 + 2); solid(w, S1, S1 + 2, Y - 1, WT, S2 - 2, S3 + 2);
  solid(w, S0, S1, Y - 1, WT, S2 - 2, S2); solid(w, S0, S1, Y - 1, WT, S3, S3 + 2);
  skyline(w, BODY, WIN);
  // ── 비상 수직구 꼭대기: 낮은 난간 + 노란 테두리 빛 + 출구 간판 ──
  const cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2;
  for (const [x, z, sx, sz] of [[cx, hz0 - 0.4, hx1 - hx0 + 0.8, 0.8], [cx, hz1 + 0.4, hx1 - hx0 + 0.8, 0.8]]) { w.box(x, Y, z, sx, 1.2, sz, 0x5a5e66, { mat: "metal", col: false }); glow(w, x, Y + 1.2, z, sx, 0.12, sz + 0.05, dim(YEL, 0.8)); }
  glow(w, hx1 + 0.4, Y + 0.08, cz, 0.6, 0.06, hz1 - hz0, dim(YEL, 0.8));
  K.add("exit", 16.4, Y + 12, cz, 9, { ry: 90 });
  K.add("plaza", 111, Y + 11, 129.6, 24, { ry: 180 });
  K.add("t1", 195.6, Y + 22, 23, 6, { ry: -90 }); K.add("t2", 195.6, Y + 22, 69, 6, { ry: -90 }); K.add("t5", 16.4, Y + 16, 52, 6, { ry: 90 });
  K.add("mart", 56, Y + 18, -23.6, 12, {}); K.add("cafe", 171, Y + 18, -23.6, 10, {});
  // ── 가로등 (고정 빛, 바닥 빛 웅덩이) ──
  for (const [x, z] of [[37, 120], [87, 165], [135, 165], [181, 165], [37, 165], [189, 120], [189, 0], [189, 92], [34, -16], [80, -16], [152, -16], [22, 30], [22, 110], [60, 64]]) {
    w.cyl(x, Y, z, 0.25, 9, 0x2a2e34, { mat: "metal" });
    glow(w, x, Y + 9, z, 1.6, 0.35, 0.6, WARM);
    w.pool(x, Y + 0.12, z, 8, WARM, 0.35);
  }
  // 수직구 아래로 떨어지는 밤빛 (저류조에서 올려다보면 출구가 보인다)
  w.shaft(cx, Y - 1, cz, 1, 8, Y + 2, 0xbfd8ff, 0.06);
  w.pool(cx, -2.55, cz, 10, 0xbfd8ff, 0.5);
  glow(w, cx, -2.58, cz, hx1 - hx0 - 1, 0.03, hz1 - hz0 - 1, dim(GRN, 0.35));
  exitWay(w);
  void ORG; void VIO;
}

// 먼 스카이라인: 지상 사각형 바깥(보이지 않는 벽 너머) 사방의 높은 빌딩 — 충돌 없음, 창 띠 몇 줄만 (도심 한가운데 같은 느낌)
//  지하 격자(±220m) 바깥은 허공이라 어두운 바닥판을 깐다
function skyline(w, BODY, WIN) {
  for (const [x, z, sx, sz] of [[0, -330, 900, 220], [0, 330, 900, 220], [-330, 0, 220, 440], [330, 0, 220, 440]]) w.box(x, Y - 0.6, z, sx, 0.4, sz, 0x1c1e24, { col: false, ao: false });
  let n = 0;
  const bld = (x, z, sx, sz, h) => {
    const c = BODY[n % 4], wc = WIN[(n * 3) % 5];
    w.box(x, Y - 4, z, sx, h + 4, sz, c, { mat: "std:panel", tile: 6, col: false, ao: false });
    for (let y = Y + 10 + (n % 3) * 4, f = 0; y < Y + h - 6; y += 13, f++) if ((n + f) % 3 !== 1) glow(w, x, y, z, sx + 0.2, 1.4, sz + 0.2, dim(wc, 0.22 + ((n + f) % 4) * 0.05));
    rim(w, x, Y + h - 0.5, z, sx + 0.4, sz + 0.4, 0.5, dim(wc, 0.5));
    n++;
  };
  const H = (i) => 50 + ((i * 37) % 9) * 11;
  for (let i = 0, z = -70; z < 260; z += 30, i++) { bld(-34 - (i % 2) * 22, z, 22, 20, H(i)); bld(250 + (i % 2) * 24, z, 22, 22, H(i + 4)); }
  for (let i = 0, x = -50; x < 270; x += 32, i++) { bld(x, -72 - (i % 2) * 24, 24, 22, H(i + 2)); bld(x + 12, 252 + (i % 2) * 22, 22, 24, H(i + 6)); }
}

// ── 지상 출구 안내 (사용자 피드백 "실내맵 지상가는길이 없는데?") — 모두 고정 빛(깜빡임 없음) ──
//  · 수직구 밑(저류조 동쪽 끝): 큰 "지상 출구 ▲" 간판 둘 · 수직구 벽을 타고 오르는 초록 띠와 ▲ 표지 · 위에서 떨어지는 부드러운 낮빛 기둥
//  · 저류조로 들어오는 터널 입구마다 "지상 출구" 방향 간판 · 저류조 바닥에 수직구로 가는 초록 유도등
//  간판 아틀라스(city-kit Signs)는 칸이 다 차서 따로 작은 캔버스 셋(▲·▶·◀)을 쓴다
const EXIT_COL = 0x5dff8a;
function exitTex(w, arrow) {
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 192;
  const g = cv.getContext("2d"), ko = hangulOK();
  g.fillStyle = "#06140c"; g.fillRect(0, 0, 512, 192);
  g.strokeStyle = "#5dff8a"; g.lineWidth = 10; g.strokeRect(8, 8, 496, 176);
  const ax = arrow === "◀" ? 86 : 426, tx = arrow === "◀" ? 300 : 212;
  neonText(g, arrow, ax, 98, 120, "#ffffff", 150);
  neonText(g, ko ? "지상 출구" : "EXIT UP", tx, 82, ko ? 64 : 58, "#5dff8a", 300);
  neonText(g, "SURFACE EXIT", tx, 146, 30, "#c8ffd8", 300);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  w.disposables.push(t);
  const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, fog: false });
  m.color.setScalar(1.25);
  return m;
}
function exitWay(w) {
  const [hx0, hx1, hz0, hz1] = SHAFT, cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2, F = -2.6;
  const M = { "▲": exitTex(w, "▲"), "▶": exitTex(w, "▶"), "◀": exitTex(w, "◀") }, G = new THREE.PlaneGeometry(1, 0.375);
  w.disposables.push(G);
  // ry: 간판 면이 향하는 쪽(0 = +z, 90 = +x)
  const sign = (a, x, y, z, wd, ry) => { const s = new THREE.Mesh(G, M[a]); s.position.set(x, y, z); s.scale.setScalar(wd); s.rotation.y = (ry * Math.PI) / 180; s.userData.keep = true; w.scene.add(s); };
  sign("▲", cx - 2, 16, hz0 - 0.2, 16, 180);       // 수직구 밑: 저류조(북쪽)에서 보이게
  sign("▲", hx0 - 0.2, 16, 80, 12, -90);           // 수직구 밑: 저류조 서쪽에서 보이게
  // 저류조 터널 입구마다 (터널 안쪽을 보며, 들어오는 쪽에서 본 방향 화살표)
  sign("▶", 3, 12, 85.5, 10, 0);                   // 차량기지 터널(남쪽)에서 → 동쪽
  sign("◀", 41.5, 12, 14, 10, 90);                 // 공동구(동쪽)에서 → 남쪽
  sign("▶", -81.5, 11, -21, 9, -90);               // 펌프 터널(서쪽)에서 → 남동쪽
  sign("◀", -23, 12, -73.5, 10, 180);              // 수직구 터널(북쪽)에서 → 동쪽
  sign("▲", -81.5, 10, 70, 8, -90);                // 유령역 터널(서쪽)에서 → 앞으로
  sign("◀", 41.5, 18, -42, 12, 90);                // 굴착 돌파구(북동쪽)에서 → 남쪽
  // 저류조 바닥 유도등 → 수직구 입구
  for (const pts of [[[3, 76], [18, 80], [30, 80]], [[36, 20], [32, 50], [32, 74]], [[-40, -6], [0, 40], [20, 72]]]) lane(w, pts, { color: EXIT_COL, width: 8, step: 10, minY: -1.25, up: 0.12 });
  // 수직구 벽을 타고 오르는 초록 띠(동·남 벽, 네 모서리) + 10m 마다 ▲ 표지
  const gl = (x, y, z, sx, sy, sz, k = 0.75, o) => glow(w, x, y, z, sx, sy, sz, dim(EXIT_COL, k), o);   // y = 밑면
  const H = Y - F;
  for (const [x, z] of [[hx1 - 0.15, hz0 + 1], [hx1 - 0.15, hz1 - 1], [hx0 + 0.15, hz1 - 1]]) gl(x, F, z, 0.3, H, 0.3, 0.6);
  gl(hx1 - 0.1, F, cz, 0.12, H, 0.6, 0.85);
  gl(cx, F, hz1 - 0.1, 0.6, H, 0.12, 0.85);
  for (let y = F + 6; y < Y - 2; y += 10) {
    for (const s of [-1, 1]) {
      gl(hx1 - 0.15, y, cz + s * 1.1, 0.12, 0.35, 2.8, 0.95, { rx: s * 32 });    // 동쪽 벽 ▲ (기울인 두 획)
      gl(cx + s * 1.1, y, hz1 - 0.15, 2.8, 0.35, 0.12, 0.95, { rz: -s * 32 });   // 남쪽 벽 ▲
    }
  }
  // 부드러운 낮빛 기둥 (위에서 떨어지는 빛, 고정) + 바닥 빛 웅덩이
  w.shaft(cx, Y + 2, cz, 1, 7.5, Y - F + 2, 0xd8ecff, 0.16);
  w.pool(cx, F + 0.03, cz, 9, 0xd8ecff, 0.45);
}
