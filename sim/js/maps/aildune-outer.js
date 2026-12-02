// 유리 사막 — 확장 구역 (맵 반경 240 → 320)
//  사막의 바깥 고리 넷. 노래가 굳어 유리가 되는 땅에서 에일 순례자들이 그곳을 찾는 까닭이 있다
//  서   유리 폭포 분지  — 유리 협곡이 서쪽 끝에서 둥글게 패인 그릇(바닥 -22 m). 벽의 세 단 턱을 따라 흘러내리다 굳은 노래 폭포. 서쪽 출구에 '노래 거두는 하프'
//  북   벼락 유리 고원  — 사구 위로 26 m 솟은 탁자 바위. 폭풍 노래가 벼락으로 떨어져 모래가 굳은 번개 유리(풀구라이트) 나무 숲. 북서 가장자리에 '벼락 받이 첨탑'
//  동   소금 거울 호수  — 마른 소금 판, 가운데 유리 거울 판에 하늘이 비친다. 깎인 소금 기둥과 선 거울 판 줄. 동쪽에 '신기루 거울탑'
//  남   고래 뼈 마당    — 사구에 묻힌 옛 에일 고래(리바이어던) 뼈대: 서쪽을 보는 두개골, 등뼈, 갈비 아치 여섯(밑으로 날아 지난다). 갈비 속에 매달린 '고래 심장 결정'
//  주 비행로(유도등 폭 22 m): 가시 둥지·파란 본부 → 폭포 분지, 프리즘 밭·공명 숲 → 고원, 협곡 동쪽 끝·붉은 본부 → 소금 호수, 출발 판·파란 본부 → 고래 뼈 마당
//  각 마당 가운데 지름 60 m(지상 ~ 40 m)는 비운다. 비행 한계는 반경 - 2(= 318). 빛은 모두 일정한 밝기(깜빡이·맥동 없음). 임무 장치는 모양만
import { THREE, M, V3, DEG, ring, shard, hexG, hexTaperG, hexBeam, column, lump, bead, tube, ribArch, plateG, octG, icoG, lumpG,
  CT, CA, CP, CV, AMBER, ROSE, ICE, DEEP, TEAL, TEAL2, VIO2, PINK, BONE, BONE2, PEARL, STONE2, STONE3 } from "./aildune-kit.js";
import { height, FALLS, MESA, SALT, LEVI, RIM } from "./aildune-terrain.js";
import { lane as guideLane } from "./lanes.js";

const gy = (x, z) => height(x, z);

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데 지름 60 m 는 열린 마당
export const ZONE = { falls: [FALLS.x, FALLS.z], mesa: [MESA.x, MESA.z], salt: [SALT.x, SALT.z], levi: [LEVI.x, LEVI.z] };

// 주 비행로 중심선 [x, z]
export const LANES = {
  west: [[-176, -15], [-204, -13], [-240, -4], [-262, 34]],         // 가시 둥지 → 협곡 북쪽 턱 너머 → 폭포 분지
  west2: [[-176, 150], [-224, 126], [-258, 94], [-266, 66]],        // 파란 본부 → 협곡 남쪽 턱 → 폭포 분지
  north: [[-90, -198], [-80, -234], [-60, -266], [-46, -278]],     // 프리즘 밭 동쪽 → 고원
  north2: [[56, -234], [20, -258], [-12, -272]],                    // 묻힌 함선 → 고원
  east: [[180, 30], [216, 20], [250, 2], [276, -12]],               // 협곡 동쪽 끝 → 소금 호수
  east2: [[176, -146], [226, -104], [260, -50], [278, -22]],        // 붉은 본부 → 소금 호수
  south: [[0, 210], [-22, 238], [-48, 264], [-60, 274]],            // 출발 판 → 고래 뼈 마당
  south2: [[-150, 196], [-104, 242], [-68, 272]],                   // 파란 본부 → 고래 뼈 마당
};
const LANE_COL = 0x9ff0e4;
// 비행로 위인가(가운데 선에서 m 안쪽) — 엄폐물·소품을 비울 때 쓴다
export function onLane(x, z, m = 14) {
  for (const k in LANES) { const pts = LANES[k]; for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m) return true;
  } }
  return false;
}
// 마당(반경 31 m) 밖인가
const offYard = (x, z, m = 0) => { for (const k in ZONE) if (Math.hypot(x - ZONE[k][0], z - ZONE[k][1]) < 31 + m) return false; return true; };
const okCover = (x, z) => !onLane(x, z, 15) && offYard(x, z);

// 바닥의 빛 무늬: 마당을 알리는 동심원 고리(충돌 없음, 일정한 밝기)
function yard(w, k, c1, c2, y) {
  const [x, z] = ZONE[k]; y = y ?? gy(x, z);
  ring(w, x, y + 0.25, z, 29, 0.2, c1, { pitch: 90, col: false, mat: "glow", seg: 56 });
  ring(w, x, y + 0.25, z, 9, 0.16, c2, { pitch: 90, col: false, mat: "glow", seg: 32 });
  w.pool(x, y + 0.1, z, 10, c2, 0.22);
}

// ── 서 유리 폭포 분지 ──
// 굳은 폭포 한 줄기: 각도 a(도)의 벽을 따라 턱마다 유리 판이 겹겹이 흘러내리고, 턱 끝에 고드름 결정이 매달린다
function cascade(w, a, cols, glow) {
  const ca = Math.cos(a * DEG), sa = Math.sin(a * DEG), tx = -sa, tz = ca, ry = -a + 90;
  const P = (d) => [FALLS.x + ca * d, FALLS.z + sa * d];
  const line = [];
  for (let k = 2; k >= 0; k--) {
    const d0 = FALLS.R + k * 8, [lx, lz] = P(d0 + 4.6), top = gy(lx, lz), [bx, bz] = P(d0 - 0.4), bot = gy(bx, bz), hh = Math.max(4, top - bot);
    // 흘러내린 판: 벽에 붙은 세로 판 셋(가운데가 길다)
    for (const [off, kk] of [[-2.6, 0.75], [0, 1], [2.6, 0.8]]) {
      const [px, pz] = P(d0 + 2.2);
      w.mesh(plateG(), M(px + tx * off, bot + hh * 0.5 * kk + 0.6, pz + tz * off, 2.6, hh * 0.55 * kk, 2.6, 0, ry + 90, 0), cols[(k + (off > 0 ? 1 : 0)) % 3], "paint");
    }
    // 턱 끝의 고드름 결정(아래로)
    for (let q = -2; q <= 2; q++) { const [px, pz] = P(d0 + 4.2); shard(w, px + tx * q * 1.6, top + 0.4, pz + tz * q * 1.6, 0.45, 2.4 + ((q + 2 + k) % 3) * 1.4, 180, ry, ICE, { col: false }); }
    // 턱 위에 고인 유리 웅덩이
    const [qx, qz] = P(d0 - 2.2); w.pool(qx, bot + 0.1, qz, 5, glow, 0.28);
    line.push([P(d0 + 4.8)[0], top + 0.3, P(d0 + 4.8)[1]], [P(d0 + 1)[0], bot + 0.4, P(d0 + 1)[1]]);
  }
  // 폭포 가운데를 따라 내려오는 노래 줄(일정한 빛)
  for (let i = 0; i < line.length - 1; i++) tube(w, ...line[i], ...line[i + 1], 0.22, glow, { mat: "glow" });
  // 턱 꼭대기의 입술 결정(분지 둘레에서 보이는 표지)
  const [ex, ez] = P(FALLS.R + 25);
  if (!onLane(ex, ez, 13)) shard(w, ex, gy(ex, ez) - 0.5, ez, 1.6, 9, 18, ry + 180, cols[2], { col: true });
}
function falls(w, K) {
  const r = w.rand;
  yard(w, "falls", TEAL, ICE);
  // 굳은 폭포: 협곡이 드나드는 동·서 입구(각도 ~0°·~180°)는 비운다
  const PAL = [[CT, TEAL], [CV, VIO2], [CT, TEAL2], [CP, PINK]];
  [-150, -122, -94, -66, -38, 38, 66, 94, 122, 150].forEach((a, i) => cascade(w, a, PAL[i % 4][0], PAL[i % 4][1]));
  // 북쪽 턱 위의 기대 선 유리 첨탑 한 쌍(멀리서 보이는 표지, 높이 ~58 m)
  for (const [a, H, lean, c] of [[-104, 58, 10, CT], [-80, 44, -12, CV]]) {
    const x = FALLS.x + Math.cos(a * DEG) * 62, z = FALLS.z + Math.sin(a * DEG) * 62, y = gy(x, z);
    column(w, x, y - 2, z, 3.4, H, c, { tip: "point", ry: a });
    hexBeam(w, [x, y + H * 0.15, z], [x, y + H * 0.8, z], 1.1, c === CT ? TEAL : VIO2, { mat: "glow" });
    for (let q = 0; q < 4; q++) { const b = q * 90 + 30; shard(w, x + Math.cos(b * DEG) * 5, y - 0.6, z + Math.sin(b * DEG) * 5, 1.2, 8 + q * 2, 24, -b + 90, c[q % 3], { col: false }); }
    w.pool(x, y + 0.1, z, 10, c === CT ? TEAL : VIO2, 0.25);
    void lean;
  }
  // 바닥 가장자리 엄폐물: 굴러떨어진 유리 덩이(마당 반경 밖, 협곡 물길 밖)
  for (const a of [-130, -50, 50, 130, -160, 160]) {
    const x = FALLS.x + Math.cos(a * DEG) * 27, z = FALLS.z + Math.sin(a * DEG) * 27, y = gy(x, z);
    w.mesh(icoG(), M(x, y + 1.2, z, 2.6, 2.2, 2.6, r() * 30, r() * 360, 0), [CT[1], CV[1], CP[1]][(a + 180) % 3 | 0], "paint");
    w.col.addSphere(V3(x, y + 1.2, z), 2.2);
    shard(w, x + 2, y, z + 1, 0.8, 4 + r() * 3, 20, r() * 360, ICE, { col: false });
  }
  // 임무 장치 — 노래 거두는 하프: 서쪽 출구를 가로지르는 뼈 틀(폭 46 m)과 세로로 걸린 빛 줄. 폭포의 노래를 거둬 순례자에게 돌려준다
  {
    const hx = FALLS.x - 34, z0 = FALLS.z - 23, z1 = FALLS.z + 23, yb = FALLS.y, top = 32;
    for (const z of [z0, z1]) {
      tube(w, hx, gy(hx, z) - 1, z, hx, top - 2, z, 2.2, BONE2, { col: true, seg: 10 });
      lump(w, hx, gy(hx, z) + 0.6, z, 4.2, 2, 4.2, BONE, { mat: "paint" });
      for (const hh of [0.3, 0.6]) ring(w, hx, yb + (top - yb) * hh, z, 2.8, 0.35, BONE, { pitch: 90, col: false, seg: 12 });
      bead(w, hx, top + 1.6, z, 1.6, AMBER);
    }
    // 굽은 머리 들보(가운데가 처진 활)와 아래 받침 들보
    const N = 10, arc = [];
    for (let i = 0; i <= N; i++) { const u = i / N; arc.push([hx, top - 2 + Math.sin(u * Math.PI) * 6, z0 + (z1 - z0) * u]); }
    for (let i = 0; i < N; i++) tube(w, ...arc[i], ...arc[i + 1], 1.6, i % 2 ? BONE : BONE2, { col: true });
    tube(w, hx, yb + 3, z0, hx, yb + 3, z1, 1.0, BONE2, { col: true });
    // 빛 줄 아홉(충돌 없음, 일정한 빛) — 가운데가 가장 길다
    for (let i = 1; i < N; i++) {
      const p = arc[i], c = i % 3 === 0 ? AMBER : i % 2 ? TEAL : ROSE;
      tube(w, p[0], p[1] - 1.4, p[2], p[0], yb + 3.8, p[2], 0.16, c, { mat: "glow" });
      bead(w, p[0], yb + 4.4 + (i % 4) * 6, p[2], 0.55, c);
    }
    w.pool(hx, yb + 0.15, FALLS.z, 18, AMBER, 0.2);
    w.shaft(hx, top + 34, FALLS.z, 0.4, 3, 34, AMBER, 0.06);
  }
}

// ── 북 벼락 유리 고원 ──
// 번개 유리 나무: 벼락이 모래를 녹여 굳힌 가지 친 유리 관. 갈지자로 꺾이며 오르고 몇 군데서 갈라진다
function fulgurite(w, x, z, y0, H, r0, r, glow) {
  const C = [0xd9b48a, 0xb08a6a, 0x8a6a7a];
  const grow = (p, dir, L, rad, depth) => {
    let cur = p;
    const n = 4;
    for (let i = 0; i < n; i++) {
      const j = [(r() - 0.5) * 0.9, 0, (r() - 0.5) * 0.9], nx = dir[0] + j[0], ny = dir[1], nz = dir[2] + j[2], l = Math.hypot(nx, ny, nz), s = L / n;
      const nxt = [cur[0] + (nx / l) * s, cur[1] + (ny / l) * s, cur[2] + (nz / l) * s], rr = rad * (1 - (i / n) * 0.55);
      tube(w, ...cur, ...nxt, rr, C[(i + depth) % 3], { col: depth === 0 && rr > 0.5 });
      if (i % 2 === 0) lump(w, ...nxt, rr * 1.5, rr * 1.2, rr * 1.5, C[(i + 1) % 3], { mat: "paint" });
      if (depth < 2 && i >= 1 && r() < 0.6) { const b = r() * 6.28, sp = 0.9; grow(nxt, [Math.cos(b) * sp, 0.8, Math.sin(b) * sp], L * 0.5, rr * 0.7, depth + 1); }
      cur = nxt;
    }
    bead(w, ...cur, Math.max(0.35, rad * 0.5), glow);
  };
  lump(w, x, y0 + 0.3, z, r0 * 2.6, r0 * 1.0, r0 * 2.6, C[1], { mat: "paint" });
  grow([x, y0 - 0.5, z], [0, 1, 0], H, r0, 0);
  // 속에서 은은히 빛나는 심(줄기 아래쪽)
  tube(w, x + r0 * 0.7, y0 + 1, z, x + r0 * 0.4, y0 + H * 0.35, z, 0.18, glow, { mat: "glow" });
  w.pool(x, y0 + 0.1, z, r0 * 4, glow, 0.24);
}
function mesa(w, K) {
  const r = w.rand, top = MESA.y;
  yard(w, "mesa", AMBER, TEAL2, top);
  // 번개 유리 나무 숲: 윗면 가장자리 둘레(마당 밖)와 비탈 아래
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 360 + 8, R = 36 + (i % 3) * 3.5, x = MESA.x + Math.cos(a * DEG) * R, z = MESA.z + Math.sin(a * DEG) * R;
    if (!okCover(x, z) || Math.hypot(x + 66, z + 304) < 14) continue;
    fulgurite(w, x, z, gy(x, z), 14 + (i % 4) * 4 + r() * 4, 0.9 + (i % 3) * 0.2, r, i % 2 ? TEAL : AMBER);
  }
  for (const [x, z] of [[-110, -268], [20, -300], [30, -250], [-100, -300], [16, -224], [-88, -232]]) {
    if (!okCover(x, z)) continue;
    fulgurite(w, x, z, gy(x, z), 12 + r() * 8, 0.8, r, TEAL2);
  }
  // 벼락 자국: 윗면에 갈지자로 퍼진 빛 유리 줄(바닥에 붙은, 충돌 없음)
  for (let k = 0; k < 6; k++) {
    let a = (k / 6) * Math.PI * 2 + 0.3, x = MESA.x - 26 * 0.5, z = MESA.z - 24 * 0.5, prev = [x, top + 0.2, z];
    for (let i = 0; i < 6; i++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 6; z += Math.sin(a) * 6; if (Math.hypot(x - MESA.x, z - MESA.z) > MESA.R - 2) break; const p = [x, gy(x, z) + 0.2, z]; tube(w, ...prev, ...p, 0.22, k % 2 ? TEAL : AMBER, { mat: "glow" }); prev = p; }
  }
  // 가장자리 엄폐물: 굳은 유리 덩이와 낮은 유리 갓 바위
  for (const a of [20, 70, 160, 200, 250, 330]) {
    const x = MESA.x + Math.cos(a * DEG) * 33, z = MESA.z + Math.sin(a * DEG) * 33;
    if (!okCover(x, z)) continue;
    const y = gy(x, z);
    w.mesh(hexTaperG(0.7), M(x, y - 1, z, 3.2, 4.5, 2.8, 0, a, 0), [0xb07a5a, 0x9a6458][a % 2], "paint");
    w.mesh(hexTaperG(0.5), M(x, y + 3.4, z, 3, 1.4, 2.6, 0, a + 20, 0), [0x7fd8c8, 0x9a8af0][a % 2], "paint");
    w.col.addSphere(V3(x, y + 1.6, z), 2.8);
  }
  // 임무 장치 — 벼락 받이 첨탑: 북서 가장자리의 뼈 기둥(높이 64 m). 세 겹 감은 고리, 꼭대기의 갈래 결정 왕관과 빛 구슬. 폭풍 노래를 불러 벼락을 받는다
  {
    const x = -66, z = -304, y = gy(x, z), H = 64;
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5, ex = x + Math.cos(a) * 9, ez = z + Math.sin(a) * 9; tube(w, x, y + 14, z, ex, gy(ex, ez) - 0.5, ez, 1.1, BONE2, { col: true }); lump(w, ex, gy(ex, ez) + 0.3, ez, 2.2, 1, 2.2, BONE, { mat: "paint" }); }
    let prev = [x, y - 1, z];
    for (let k = 1; k <= 5; k++) { const t = k / 5, p = [x + Math.sin(t * 2.4) * 1.2, y + t * H, z + Math.cos(t * 2.1) * 1.0]; tube(w, ...prev, ...p, 2.4 - t * 1.3, k % 2 ? BONE : BONE2, { col: true }); prev = p; }
    for (const [hh, R, c] of [[22, 4.6, TEAL], [36, 3.8, AMBER], [50, 3.0, TEAL]]) { ring(w, x, y + hh, z, R, 0.5, BONE2, { pitch: 90, col: false, seg: 20 }); ring(w, x, y + hh - 0.9, z, R - 0.3, 0.18, c, { pitch: 90, col: false, mat: "glow", seg: 20 }); }
    const ty = y + H;
    for (let k = 0; k < 5; k++) { const a = (k / 5) * 360; shard(w, x, ty - 1, z, 0.9, 9 + (k % 2) * 3, 26, a, k % 2 ? CA[2] : CT[2], { col: false }); }
    shard(w, x, ty - 1, z, 1.2, 14, 0, 0, ICE, { col: false });
    bead(w, x, ty + 6, z, 2.4, TEAL);
    w.col.addSphere(V3(x, ty + 4, z), 4);
    tube(w, x + 1.2, y + 2, z, x + 0.8, ty - 2, z, 0.25, TEAL, { mat: "glow" });
    w.pool(x, y + 0.1, z, 14, TEAL, 0.3);
    w.shaft(x, ty + 40, z, 0.4, 2.6, 40, TEAL, 0.07);
  }
}

// ── 동 소금 거울 호수 ──
function salt(w, K) {
  const r = w.rand, y0 = SALT.y;
  yard(w, "salt", 0xffffff, AMBER);
  // 거울 판: 가운데의 얇은 유리 판(하늘빛)과 테
  { const g = new THREE.CircleGeometry(18, 40); g.rotateX(-Math.PI / 2); w.mesh(g, M(SALT.x, y0 + 0.12, SALT.z), 0xbfe6f6, "paint"); }
  ring(w, SALT.x, y0 + 0.2, SALT.z, 18.4, 0.3, ICE, { pitch: 90, col: false, mat: "glow", seg: 48 });
  // 깎인 소금 기둥: 가장자리 둘레(엄폐물), 흰 육각 기둥과 소금 갓
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 360 + 15, R = 38 + (i % 3) * 5, x = SALT.x + Math.cos(a * DEG) * R, z = SALT.z + Math.sin(a * DEG) * R;
    if (!okCover(x, z) || x > 316) continue;
    const y = gy(x, z), H = 6 + (i % 4) * 3 + r() * 3, rr = 2 + r() * 1.2;
    column(w, x, y - 1, z, rr, H, [0xe8e0e4, 0xf6f0f2, 0xd8d0e0], { tip: "flat", ry: r() * 60 });
    w.mesh(hexTaperG(0.6), M(x, y + H - 1.2, z, rr * 1.5, 1.6, rr * 1.4, 0, r() * 60, 0), 0xfaf6f8, "paint");
  }
  // 선 거울 판 줄: 북쪽 가장자리에 순례자가 세운 키 큰 거울 판(하늘을 비춘다)
  for (let k = 0; k < 7; k++) {
    const x = SALT.x - 30 + k * 10, z = SALT.z - 40 + Math.abs(k - 3) * 2, y = gy(x, z), H = 8 + (3 - Math.abs(k - 3)) * 2.4;
    if (!okCover(x, z)) continue;
    w.mesh(plateG(), M(x, y + H * 0.5, z, 6, H * 0.55, 6, 0, 8 + k * 4, 0), k % 2 ? 0xcdeaf6 : 0xe6dcf6, "paint");
    hexBeam(w, [x, y - 0.5, z], [x, y + 1.6, z], 1.2, STONE2);
    w.col.addCapsule(V3(x, y + 1.5, z), V3(x, y + H - 1.5, z), 1.6);
  }
  // 임무 장치 — 신기루 거울탑: 동쪽, 뼈 줄기 위에 비스듬히 기운 거울 꽃잎 여덟(높이 46 m). 거울 판의 빛을 사막 건너편으로 되쏜다
  {
    const x = SALT.x + 30, z = SALT.z - 22, y = gy(x, z), H = 40;
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4, ex = x + Math.cos(a) * 8, ez = z + Math.sin(a) * 8; tube(w, x, y + 10, z, ex, gy(ex, ez) - 0.5, ez, 1, BONE2, { col: true }); }
    tube(w, x, y - 1, z, x, y + H, z, 1.8, BONE, { col: true, seg: 10 });
    tube(w, x + 1.4, y + 2, z, x + 1.4, y + H - 2, z, 0.2, AMBER, { mat: "glow" });
    lump(w, x, y + H + 1, z, 3, 2.2, 3, BONE2, { mat: "paint", col: true });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 360, ca = Math.cos(a * DEG), sa = Math.sin(a * DEG), px = x + ca * 6.5, pz = z + sa * 6.5;
      tube(w, x, y + H + 1, z, px, y + H + 3, pz, 0.5, BONE2);
      w.mesh(plateG(), M(px, y + H + 4, pz, 6.5, 6, 6.5, 55, -a + 90, 0), k % 2 ? 0xcdeaf6 : 0xf0e6fa, "paint");
    }
    w.col.addSphere(V3(x, y + H + 4, z), 9);
    bead(w, x, y + H + 4.5, z, 1.8, AMBER);
    w.pool(x, y + 0.1, z, 12, AMBER, 0.28);
    w.shaft(x, y + H + 40, z, 0.4, 2.4, 40, ICE, 0.06);
  }
}

// ── 남 고래 뼈 마당: 묻힌 에일 고래의 두개골·등뼈·갈비 아치, 갈비 속의 심장 결정 ──
function levi(w, K) {
  const r = w.rand;
  yard(w, "levi", BONE2, AMBER);
  // 등뼈: 서(두개골) → 동(꼬리)으로 사구에 반쯤 묻힌 마디
  const sp = [];
  for (let x = 4; x <= 176; x += 8) { const z = 312 - Math.max(0, x - 110) * 0.55 + Math.sin(x * 0.04) * 2, s = x < 110 ? 3.4 : 3.4 - (x - 110) * 0.03; sp.push([x, gy(x, z) + s * 0.4, z, s]); }
  for (let i = 0; i < sp.length; i++) {
    const [x, y, z, s] = sp[i];
    w.mesh(lumpG(), M(x, y, z, s, s * 0.85, s * 1.1, 0, i * 37, 0), i % 2 ? BONE : BONE2, "flat");
    w.col.addSphere(V3(x, y, z), s * 0.8);
    if (i) tube(w, sp[i - 1][0], sp[i - 1][1], sp[i - 1][2], x, y, z, s * 0.4, BONE2);
    shard(w, x, y + s * 0.5, z, s * 0.3, s * 1.6, 0, 0, BONE);
  }
  // 갈비 아치 여섯: 등뼈(남)에서 솟아 북쪽 모래로 내려앉는다. 밑으로 동서로 날아 지나는 '뼈 굴'
  const ribs = [14, 32, 50, 68, 86, 104];
  ribs.forEach((x, i) => {
    const za = 311, zb = 272 + Math.abs(i - 2.5) * 1.6, H = 30 - Math.abs(i - 2.5) * 2.2;
    ribArch(w, null, x, gy(x, za) - 0.5, za, x - 3, gy(x - 3, zb) - 0.5, zb, H, { t: 1.6, n: 14, color: BONE, color2: BONE2, light: AMBER, name: "고래 갈비 아치 아래", pts: 260 });
  });
  // 두개골: 등뼈 서쪽 끝, 마당을 바라본다. 눈구멍 안에 일정한 빛
  {
    const x = -12, z = 304, y = gy(x, z), fx = -1, fz = -0.2, l = Math.hypot(fx, fz), dx = fx / l, dz = fz / l, sx = -dz, sz = dx, yaw = Math.atan2(dx, dz) / DEG;
    w.mesh(lumpG(), M(x, y + 7, z, 12, 8, 10, 0, yaw, 0), BONE, "flat");
    w.mesh(lumpG(), M(x + dx * 12, y + 5, z + dz * 12, 8, 5, 7, 0, yaw + 20, 0), BONE2, "flat");
    w.col.addSphere(V3(x, y + 7, z), 8); w.col.addSphere(V3(x + dx * 12, y + 5, z + dz * 12), 5);
    // 아래턱과 이빨(마당 쪽으로 벌어진 입)
    lump(w, x + dx * 14, y + 1.4, z + dz * 14, 7, 1.8, 5, BONE2, { mat: "paint", col: true });
    for (let k = -2; k <= 2; k++) shard(w, x + dx * 18 + sx * k * 2, y + 2.2, z + dz * 18 + sz * k * 2, 0.6, 3.2, 10, 0, BONE);
    for (const s of [-1, 1]) {
      const ex = x + dx * 6 + sx * s * 6.5, ez = z + dz * 6 + sz * s * 6.5;
      w.mesh(lumpG(), M(ex, y + 9.5, ez, 2.6, 2.2, 2.2), 0x1a0e2e, "flat");
      bead(w, ex + dx * 0.8, y + 9.5, ez + dz * 0.8, 1.1, AMBER);
    }
    // 노래 볏: 정수리에서 뒤로 뻗은 뼈 지느러미 셋
    for (let k = 0; k < 3; k++) tube(w, x - dx * 2 + sx * (k - 1) * 3, y + 13, z - dz * 2 + sz * (k - 1) * 3, x - dx * 10 + sx * (k - 1) * 5, y + 22 - Math.abs(k - 1) * 4, z - dz * 10 + sz * (k - 1) * 5, 0.9, BONE2, { col: true });
    w.pool(x + dx * 14, y + 0.1, z + dz * 14, 12, AMBER, 0.24);
  }
  // 임무 장치 — 고래 심장 결정: 갈비 속 가운데 매달린 호박빛 결정(높이 ~20 m)과 갈비로 이어진 노래 줄
  {
    const x = 58, z = 293, y = gy(x, z) + 19;
    w.mesh(octG(), M(x, y, z, 3.4, 5.2, 3.4, 0, 20, 0), AMBER, "glow");
    w.mesh(octG(), M(x, y, z, 4.4, 6.6, 4.4, 0, 45, 0), CA[0], "paint");
    for (const hh of [-3, 0, 3]) ring(w, x, y + hh, z, 5.4 - Math.abs(hh) * 0.4, 0.2, ROSE, { pitch: 90, col: false, mat: "glow", seg: 24 });
    w.col.addSphere(V3(x, y, z), 5.5);
    // 매단 줄: 이웃 갈비 두 개의 꼭대기 쪽으로
    for (const rx of [50, 68]) for (const s of [-1, 1]) tube(w, x, y + 4, z, rx - 1.5, gy(rx, 291) + 26, 291 + s * 6, 0.18, ROSE, { mat: "glow" });
    w.pool(x, gy(x, z) + 0.1, z, 14, AMBER, 0.3);
  }
  // 가장자리 엄폐물: 흩어진 뼈 조각과 순례 돌무지
  for (const [x, z] of [[-96, 258], [-90, 296], [-34, 248], [-30, 300], [-100, 280], [-60, 312]]) {
    if (!okCover(x, z)) continue;
    const y = gy(x, z), H = 5 + r() * 4;
    shard(w, x, y - 0.4, z, 1.3, H, 8 + r() * 10, r() * 360, r() < 0.5 ? BONE : BONE2);
    lump(w, x + 2, y + 0.6, z + 1, 2.2, 1.4, 2, STONE3, { mat: "paint", col: true });
    bead(w, x, y + H * 0.6, z, 0.4, AMBER);
  }
}

// ── 바깥 고리 사구의 흩어진 결정(비행로·마당·임무 장치는 비운다) ──
function scatter(w, ctx) {
  const r = w.rand, PAL = [CT, CA, CP, CV];
  let n = 0;
  for (let i = 0; i < 160 && n < 46; i++) {
    const a = r() * Math.PI * 2, R = 250 + r() * 66, x = Math.cos(a) * R, z = Math.sin(a) * R;
    if (Math.abs(x) > 314 || Math.abs(z) > 314 || !okCover(x, z) || !offYard(x, z, 22) || !ctx.free(x, z, 4, true)) continue;
    if (Math.hypot(x - FALLS.x, z - FALLS.z) < 62 || Math.hypot(x - SALT.x, z - SALT.z) < 56 || (z > 255 && x > -30 && x < 190) || Math.hypot(x - MESA.x, z - MESA.z) < 66) continue;
    const y = gy(x, z), cols = PAL[n % 4], H = 4 + r() * 10;
    shard(w, x, y - 0.6, z, 0.9 + H * 0.08, H, r() * 20, r() * 360, cols[1], { col: H > 6 });
    for (let q = 0; q < 3; q++) { const b = r() * 6.28; shard(w, x + Math.cos(b) * 2.6, y - 0.4, z + Math.sin(b) * 2.6, 0.5, 1.5 + r() * 3, 20 + r() * 25, r() * 360, cols[q % 3], { col: false }); }
    n++;
  }
}

export function outer(w, K, ctx) {
  falls(w, K); mesa(w, K); salt(w, K); levi(w, K);
  scatter(w, ctx);
  for (const k in LANES) guideLane(w, LANES[k], { color: LANE_COL });
  void DEEP; void PEARL; void hexG; void RIM; void PINK;
}
