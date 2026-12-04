// 네온 시티 지하(city_r2) · 지상 출구 광장: 저류조 동쪽 끝의 비상 수직구(수직 88m)를 타고 오르면 나오는 밤의 도심 광장
//  돌파 작전 7단계(묶음 최종전)의 요새 공성·최종 보스는 좁은 지하가 아니라 이 광장에서 벌어진다 (큰 보스가 들어갈 수 있게)
//  · 광장 바닥 = 암반 윗면(TOP 86m). 둘레는 하늘 천장(def.ceiling)보다 높은 빌딩 벽으로 막아 지하 지붕 위 다른 곳으로 나가지 못한다
//  · 광장 사각형(SURF) 안의 암반 칸은 지형 높이가 TOP (city-r2.js 지형 함수), 밑에 지하 방이 있는 칸은 바닥 높이가 지하 그대로라
//    지상 유닛은 그 칸을 피해 선다(def.land 의 지상 모드). 덮개 바닥판은 모양만 같게 이어 깐다
//  좌표: 수직구 x 26..44, z 76..94 · 요새 자리(fin) (92, 50) · 둘레 빌딩 띠 14m
import * as THREE from "../../../vendor/three.module.min.js";
import { MAG, CYA, YEL, GRN, ORG, VIO, WARM, neonText, hangulOK } from "../city-kit.js";
import { lane } from "../lanes.js";
import { solid, TOP } from "./city-r2-cave.js";

export const SURF = [12, 168, -4, 148];            // 지상 광장 사각형 (둘레 빌딩 포함)
export const INNER = [26, 154, 10, 134];           // 빌딩 띠 안쪽 (지상 유닛이 설 수 있는 곳)
export const SHAFT = [26, 44, 76, 94];             // 비상 수직구 (저류조 동쪽 끝과 이어짐)
export const SURF_FIN = [92, 50], SURF_GATE = [84, 58], SURF_SP = [54, 98];   // 요새 · 결전 · 다시 나오는 자리
const glow = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ...o });
const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const Y = TOP;

// 빌딩 한 동: 몸체(충돌은 정확한 상자) + 층마다 창 띠 + 옥상 테두리 빛
function tower(w, x0, x1, z0, z1, h, body, win, face) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0;
  w.box(cx, Y, cz, sx, h, sz, body, { mat: "std:panel", tile: 4, col: false, ao: false });
  solid(w, x0, x1, Y - 2, Y + h, z0, z1);
  // 창: 광장 쪽 면(face: [nx, nz])에만, 6m 층마다 2.4m 창을 띄엄띄엄 (켜진 창은 절반쯤, 밝기 고정)
  const [nx, nz] = face, along = nz !== 0, L = (along ? sx : sz) - 3, n = Math.max(1, Math.floor(L / 4.8));
  for (let y = Y + 6, f = 0; y < Y + h - 6; y += 6, f++) for (let i = 0; i < n; i++) {
    const hsh = (Math.floor(cx * 3 + cz * 7) + f * 13 + i * 29) % 7; if (hsh > 3) continue;
    const o = -L / 2 + (i + 0.5) * (L / n);
    glow(w, cx + (along ? o : nx * (sx / 2 + 0.06)), y, cz + (along ? nz * (sz / 2 + 0.06) : o), along ? 2.4 : 0.1, 1.6, along ? 0.1 : 2.4, dim(win, 0.22 + hsh * 0.07));
  }
  glow(w, cx, Y + h - 0.4, cz, sx + 0.3, 0.4, sz + 0.3, dim(win, 0.5));
}

export function surface(w, K) {
  const [ix0, ix1, iz0, iz1] = INNER, [hx0, hx1, hz0, hz1] = SHAFT;
  // ── 바닥: 젖은 아스팔트 (수직구 구멍만 빼고) + 보도 띠 ──
  for (const [x0, x1, z0, z1] of [[ix0, ix1, iz0, hz0], [ix0, ix1, hz1, iz1], [hx1, ix1, hz0, hz1]]) w.box((x0 + x1) / 2, Y - 0.3, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0, 0x34363c, { mat: "std:wetasphalt", tile: 8, col: false, ao: false });
  for (const [x0, x1, z0, z1] of [[ix0, ix1, iz0, iz0 + 5], [ix0, ix1, iz1 - 5, iz1], [ix1 - 5, ix1, iz0, iz1]]) w.box((x0 + x1) / 2, Y, (z0 + z1) / 2, x1 - x0, 0.22, z1 - z0, 0x6a6c72, { mat: "std:panel", tile: 3, col: false, ao: false });
  // 차선·횡단보도 (바닥 빛, 고정)
  for (let x = ix0 + 24; x < ix1 - 10; x += 12) glow(w, x, Y + 0.02, 116, 6, 0.04, 0.4, dim(YEL, 0.5));
  for (let k = 0; k < 7; k++) w.box(60 + k * 2.4, Y + 0.02, 106, 1.3, 0.04, 8, 0xd8d8d8, { col: false, ao: false });
  // ── 둘레 빌딩 띠 (하늘 천장보다 높게: 광장 밖 지붕 위로 나가지 못한다) ──
  const BODY = [0x2a2e3a, 0x343848, 0x262a34, 0x30343e], WIN = [WARM, CYA, MAG, 0xd6e8ff, YEL];
  let n = 0;
  const row = (along, fixed0, fixed1, from, to, face) => {
    for (let a = from; a < to;) {
      const wd = Math.min(to - a, 20 + ((n * 7) % 3) * 6), h = 90 + ((n * 5) % 4) * 5;   // 하늘 천장(170m = 광장 위 84m)보다 높게
      if (along) tower(w, a, a + wd, fixed0, fixed1, h, BODY[n % 4], WIN[n % 5], face);
      else tower(w, fixed0, fixed1, a, a + wd, h, BODY[n % 4], WIN[n % 5], face);
      a += wd; n++;
    }
  };
  row(true, SURF[2], iz0, SURF[0], SURF[1], [0, 1]);       // 북
  row(true, iz1, SURF[3], SURF[0], SURF[1], [0, -1]);      // 남
  row(false, SURF[0], ix0, iz0, iz1, [1, 0]);              // 서
  row(false, ix1, SURF[1], iz0, iz1, [-1, 0]);             // 동
  solid(w, SURF[0], SURF[1], Y + 90, Y + 104, SURF[2], SURF[3]);   // 보이지 않는 하늘 뚜껑: 빌딩 꼭대기를 넘어 지하 지붕 위로 나가지 못하게 (구역 경계는 하늘 천장 + 40m 까지 허용하므로)
  // ── 광장 안 엄폐 건물 셋 (낮은 상가 건물, 간판) ──
  for (const [x, z, sx, sz, h, c] of [[140, 120, 14, 14, 20, MAG], [40, 24, 14, 12, 16, CYA], [144, 28, 12, 16, 24, YEL]]) {
    w.box(x, Y, z, sx, h, sz, 0x3a3e4a, { mat: "std:panel", tile: 3, col: false, ao: false });
    solid(w, x - sx / 2, x + sx / 2, Y - 1, Y + h, z - sz / 2, z + sz / 2);
    glow(w, x, Y + h - 0.3, z, sx + 0.2, 0.3, sz + 0.2, dim(c, 0.7));
    glow(w, x, Y + 3.2, z, sx + 0.12, 0.5, sz + 0.12, dim(c, 0.45));
  }
  // ── 비상 수직구 꼭대기: 낮은 난간 + 노란 테두리 빛 + 출구 간판 ──
  const cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2;
  for (const [x, z, sx, sz] of [[cx, hz0 - 0.4, hx1 - hx0 + 0.8, 0.8], [cx, hz1 + 0.4, hx1 - hx0 + 0.8, 0.8]]) { w.box(x, Y, z, sx, 1.2, sz, 0x5a5e66, { mat: "metal", col: false }); glow(w, x, Y + 1.2, z, sx, 0.12, sz + 0.05, dim(YEL, 0.8)); }
  glow(w, hx1 + 0.4, Y + 0.02, cz, 0.6, 0.06, hz1 - hz0, dim(YEL, 0.8));
  K.add("exit", ix0 + 0.4, Y + 12, cz, 9, { ry: 90 });
  K.add("plaza", 92, Y + 46, iz1 + 0.3, 30, { ry: 180 });
  K.add("t1", ix1 - 0.3, Y + 22, 60, 6, { ry: -90 }); K.add("t2", ix1 - 0.3, Y + 22, 92, 6, { ry: -90 }); K.add("t5", ix0 + 0.3, Y + 26, 40, 6, { ry: 90 });
  K.add("mart", 70, Y + 18, iz0 + 0.3, 12, {}); K.add("cafe", 128, Y + 18, iz0 + 0.3, 10, {});
  // ── 가로등 (고정 빛, 바닥 빛 웅덩이) ──
  for (const [x, z] of [[34, 40], [34, 124], [70, 124], [112, 124], [148, 96], [148, 60], [70, 16], [112, 16]]) {
    w.cyl(x, Y, z, 0.25, 9, 0x2a2e34, { mat: "metal" });
    glow(w, x, Y + 9, z, 1.6, 0.35, 0.6, WARM);
    w.pool(x, Y + 0.05, z, 8, WARM, 0.35);
  }
  // 수직구 아래로 떨어지는 밤빛 (저류조에서 올려다보면 출구가 보인다)
  w.shaft(cx, Y - 1, cz, 1, 8, Y + 2, 0xbfd8ff, 0.06);
  w.pool(cx, -2.55, cz, 10, 0xbfd8ff, 0.5);
  glow(w, cx, -2.58, cz, hx1 - hx0 - 1, 0.03, hz1 - hz0 - 1, dim(GRN, 0.35));
  exitWay(w);
  void ORG; void VIO;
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
