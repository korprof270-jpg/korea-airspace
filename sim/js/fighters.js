// 전투기형 드론 프레임: 동체(회전체)·날개(얇은 판 압출)·꼬리날개·공기흡입구·조종석 유리·엔진 노즐에
// 덕트 팬(날개 속 프로펠러)을 품은 형태. 기존 X 프레임과 크기가 비슷하도록 5인치 기준(m)으로 짠다. 전방 = -Z
import * as THREE from "../vendor/three.module.min.js";

export const FIGHTER_FRAMES = {
  raptor: { name: "랩터", desc: "삼각 날개에 덕트 팬 넷, 쌍 수직 꼬리날개의 제공 전투기형" },
  viper: { name: "바이퍼", desc: "가늘고 긴 동체, 앞날개(카나드)와 날개 끝 엔진 포드의 고속 요격기형" },
  phantom: { name: "팬텀", desc: "톱니 꼬리선의 전익(全翼) 스텔스 기체, 팬이 날개 속에 숨어 있다" },
  cross: { name: "크로스윙", desc: "X자로 벌어지는 네 날개 끝에 엔진, 원통 동체의 돌격기형" },
};
export const isFighter = (f) => !!FIGHTER_FRAMES[f];

// UV 를 월드 단위(UVU m 당 1)로: 패널 결 텍스처가 부품 크기와 상관없이 같은 밀도로 깔린다 (dronemodel.js 의 UVU 와 같은 값)
const UVU = 0.12;
// 같은 모양은 한 번만 만든다 (적 여러 대가 같은 원형을 쓰고, 기체마다 mergeStatic 이 합친 사본을 만든다)
const CACHE = new Map();
const NG = (T, ...a) => cached(T + a.join("|"), () => new THREE[T](...a));
const cached = (key, mk) => { let g = CACHE.get(key); if (!g) { g = mk(); g.userData.shared = true; CACHE.set(key, g); } return g; };
// 동체: 반지름 프로필 [[r, z], ...] 을 Z 축으로 돌린 회전체. sy 로 위아래를 눌러 납작하게
function fuselage(prof, seg = 18) {
  return cached("fu" + JSON.stringify(prof) + seg, () => {
    const pts = prof.map(([r, z]) => new THREE.Vector2(Math.max(0.0005, r), z));
    const geo = new THREE.LatheGeometry(pts, seg);
    // 둘레·길이를 실제 크기로
    const rmax = Math.max(...prof.map((p) => p[0])), len = Math.abs(prof[prof.length - 1][1] - prof[0][1]), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * rmax / UVU, uv.getY(i) * len / UVU);
    geo.rotateX(Math.PI / 2);          // 회전축 Y → Z
    return geo;
  });
}
// 날개 판: 위에서 본 외곽선 [[x, z], ...] 을 두께 t 로 (가운데 정렬). 모서리를 살짝 깎는다
function plate(outline, t) { return cached("pl" + JSON.stringify(outline) + t, () => plate0(outline, t)); }
function plate0(outline, t) {
  const s = new THREE.Shape();
  outline.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  const b = Math.min(t * 0.35, 0.0012);
  const geo = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0002, t - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 4 });
  geo.translate(0, 0, -(t - 2 * b) / 2);
  geo.rotateX(-Math.PI / 2);         // 외곽선 평면(XY) → 수평(XZ), 두께는 Y
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / UVU, uv.getY(i) / UVU);
  return geo;
}
const mirror = (o) => o.map(([x, z]) => [-x, z]);

// 덕트(팬 둘레 통): 위·아래 테 + 짧은 원통 벽
function duct(add, M, x, y, z, r, h = 0.016) {
  const wall = add(NG("CylinderGeometry", r + 0.004, r + 0.004, h, 22, 1, true), M.frame, x, y, z);
  wall.material = M.frameIn;
  const lip = add(NG("TorusGeometry", r + 0.004, 0.0035, 6, 26), M.accent, x, y + h / 2, z); lip.rotation.x = Math.PI / 2;
  const lo = add(NG("TorusGeometry", r + 0.004, 0.0025, 6, 26), M.dark, x, y - h / 2, z); lo.rotation.x = Math.PI / 2;
  // 팬 고정 살 (십자)
  for (let i = 0; i < 2; i++) { const st = add(NG("BoxGeometry", r * 2, 0.002, 0.003), M.dark, x, y - h * 0.3, z); st.rotation.y = i * Math.PI / 2 + Math.PI / 4; }
}
// 엔진 노즐: 어두운 통 + 안쪽 빛
function nozzle(add, M, x, y, z, r, len = 0.02) {
  const n = add(NG("CylinderGeometry", r, r * 1.15, len, 14, 1, true), M.dark, x, y, z); n.rotation.x = Math.PI / 2;
  n.material = M.darkIn;
  const ring = add(NG("TorusGeometry", r * 1.12, r * 0.18, 6, 16), M.metal, x, y, z + len / 2); ring.rotation.x = 0;
  const glow = add(NG("CircleGeometry", r * 0.92, 16), M.led, x, y, z + len * 0.35); glow.rotation.y = Math.PI;
  return glow;
}
// 조종석 유리 (반구를 길게 늘인 것)
function canopy(add, M, z, len, w, y) {
  const c = add(NG("SphereGeometry", 1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.glass, 0, y, z);
  c.scale.set(w, w * 0.85, len);
  const frame = add(NG("TorusGeometry", 1, 0.06, 4, 20, Math.PI), M.dark, 0, y, z + len * 0.2); frame.scale.set(w, w * 0.85, 1);
  return c;
}
// 날개 끝·꼬리 항법등 (좌 빨강, 우 초록 대신 기체 LED 색 + 흰색)
function navLight(add, M, x, y, z) { add(NG("SphereGeometry", 0.0035, 6, 5), M.led, x, y, z); }

// 반환: { motors: [[x,z],...], propR, motorY, bodyLen, nose: [x,y,z], tail: Mesh }
// o.kit: 적 종류별 장비(ace·kamikaze·gunship·boss) · o.tier: 계급 단계 0..3 (높을수록 장비가 붙는다). 덧붙이는 부품은 기존 외곽(날개폭·길이) 안에 둔다 → 판정 크기 그대로
export function buildFighter(frame, add, M, o = {}) {
  const F = buildBase(frame, add, M);
  decorate(F, frame, add, M, o.kit, o.tier | 0);
  if (o.hi) hiDetail(F, frame, add, M, o.tier | 0);
  return F;
}

// 높음 전용 잔 부품: 피토관 · 흡입구 격자 · 조종면 이음선 · 노즐 꽃잎 · 동체 점검 해치 손잡이 · 안테나 날. 판정 크기(날개폭·길이) 안에 둔다
function hiDetail(F, frame, add, M, tier) {
  const [nx, ny, nz] = F.nose, tl = F.tail.position, steel = M.metal, dk = M.dark;
  // 피토관: 기수 위쪽에서 앞으로 (계급 1 이상은 기수 탐침이 이미 있어 살짝 위로 비킨다)
  add(NG("CylinderGeometry", 0.0006, 0.0009, 0.026, 6), steel, nx + (tier >= 1 ? 0.0045 : 0), ny + 0.0035, nz + 0.002).rotation.x = Math.PI / 2;
  add(NG("SphereGeometry", 0.0009, 6, 4), steel, nx + (tier >= 1 ? 0.0045 : 0), ny + 0.0035, nz - 0.011);
  // 노즐 꽃잎: 배기 끝을 둘러싼 열 차폐 날개 (납작한 전익은 건너뜀)
  if (frame !== "phantom") {
    const r = frame === "raptor" ? 0.0155 : 0.0135;
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; add(NG("BoxGeometry", 0.0017, 0.0008, 0.011), k % 2 ? steel : dk, tl.x + Math.cos(a) * r, tl.y + Math.sin(a) * r, tl.z + 0.0085).rotation.z = a + Math.PI / 2; }
  }
  if (frame === "raptor") {
    for (const s of [-1, 1]) {
      for (let k = -1; k <= 1; k++) add(NG("BoxGeometry", 0.0011, 0.0125, 0.0035), steel, s * 0.03 + k * 0.0042, 0.006, -0.0835);   // 흡입구 격자
      add(NG("BoxGeometry", 0.055, 0.0006, 0.0018), dk, s * 0.108, 0.0095, 0.088).rotation.y = -s * 0.12;   // 보조익 이음선
      add(NG("BoxGeometry", 0.045, 0.0006, 0.0018), dk, s * 0.072, 0.0095, 0.121).rotation.y = -s * 0.06;   // 승강타 이음선
      add(NG("BoxGeometry", 0.0018, 0.0006, 0.026), dk, s * 0.042, 0.0245, 0.11);                           // 방향타 이음선 (꼬리날개 안쪽)
    }
    for (let k = 0; k < 4; k++) add(NG("BoxGeometry", 0.011, 0.0007, 0.0013), dk, 0, 0.0305, -0.055 + k * 0.025);   // 등 해치 줄
  } else if (frame === "viper") {
    for (const s of [-1, 1]) {
      add(NG("BoxGeometry", 0.046, 0.0006, 0.0018), dk, s * 0.085, 0.0103, 0.09).rotation.y = -s * 0.5;
      add(NG("TorusGeometry", 0.0132, 0.0005, 4, 14), steel, s * 0.135, 0.008, 0.052);                       // 나셀 앞 흡입 테
    }
    add(NG("BoxGeometry", 0.0012, 0.0006, 0.03), dk, 0, 0.0325, 0.11);
  } else if (frame === "phantom") {
    for (let k = 0; k < 5; k++) add(NG("BoxGeometry", 0.012, 0.0007, 0.0013), dk, 0, 0.0229, -0.045 + k * 0.012);   // 등 흡입구 격자살
    for (const s of [-1, 1]) add(NG("BoxGeometry", 0.07, 0.0006, 0.0016), dk, s * 0.12, 0.0142, 0.04).rotation.y = -s * 0.25;
  } else {
    for (const s of [-1, 1]) add(NG("BoxGeometry", 0.0013, 0.0006, 0.03), dk, s * 0.026, 0.0232, 0.06);
    for (let k = 0; k < 3; k++) add(NG("BoxGeometry", 0.012, 0.0007, 0.0013), dk, 0, 0.0245, 0.045 + k * 0.012);
  }
}

// 프레임별 장착 자리: 날개 끝 [x,y,z] · 등줄기 높이와 앞뒤 범위 · 동체 반지름(띠 두르기)
const SPOT = {
  raptor: { tip: [0.142, 0.004, 0.09], spineY: 0.03, z0: -0.06, z1: 0.1, sy: 0.62, band: [[-0.12, 0.0205], [-0.1, 0.0235]] },
  viper: { tip: [0.135, -0.004, 0.06], spineY: 0.032, z0: -0.05, z1: 0.1, sy: 0.75, band: [[-0.15, 0.0136], [-0.13, 0.0165]] },
  phantom: { tip: [0.165, 0.002, 0.045], spineY: 0.031, z0: -0.09, z1: 0.03, sy: 1, band: [] },
  cross: { tip: [0.1, -0.03, 0.07], spineY: 0.035, z0: -0.07, z1: 0.06, sy: 1, band: [[-0.13, 0.0152], [-0.115, 0.0168]] },
};
// 작은 미사일 (몸통 금속 + 포인트색 탄두 + 꼬리 날개)
function missile(add, M, x, y, z, k = 1) {
  add(NG("CylinderGeometry", 0.0032 * k, 0.0032 * k, 0.04 * k, 8), M.metal, x, y, z).rotation.x = Math.PI / 2;
  add(NG("ConeGeometry", 0.0032 * k, 0.011 * k, 8), M.accent, x, y, z - 0.0255 * k).rotation.x = -Math.PI / 2;
  for (let i = 0; i < 2; i++) add(NG("BoxGeometry", 0.011 * k, 0.0008, 0.007 * k), M.dark, x, y, z + 0.016 * k).rotation.z = i * Math.PI / 2;
  add(NG("BoxGeometry", 0.0022, 0.004, 0.022 * k), M.dark, x, y + 0.004 * k, z);   // 받침대(파일런)
}
function decorate(F, frame, add, M, kit, tier) {
  const S = SPOT[frame] || SPOT.raptor, [nx, ny, nz] = F.nose;
  // ── 종류별 장비 ──
  if (kit === "kamikaze") {
    // 자폭기: 경고색 띠를 두른 탄두 기수 + 앞으로 튀어나온 신관 탐침
    for (const [z, r] of S.band) add(NG("TorusGeometry", r, 0.0026, 6, 18), M.accent, 0, ny, z).scale.y = S.sy;
    add(NG("ConeGeometry", 0.0108, 0.028, 12), M.accent, nx, ny, nz + 0.012).rotation.x = -Math.PI / 2;
    add(NG("CylinderGeometry", 0.0011, 0.0011, 0.02, 6), M.metal, nx, ny, nz - 0.008).rotation.x = Math.PI / 2;
    add(NG("SphereGeometry", 0.0022, 8, 6), M.led, nx, ny, nz - 0.018);
  } else if (kit === "gunship") {
    // 건쉽: 턱 아래 쌍열 기관포 포드 + 등 위 센서 포탑 + 날개 장갑판
    for (const s of [-1, 1]) {
      add(NG("CylinderGeometry", 0.0068, 0.0068, 0.052, 10), M.dark, s * 0.032, -0.002, -0.05).rotation.x = Math.PI / 2;
      for (const k of [-1, 1]) add(NG("CylinderGeometry", 0.0016, 0.0016, 0.034, 6), M.metal, s * 0.032 + k * 0.0026, -0.002, -0.093).rotation.x = Math.PI / 2;
      add(NG("BoxGeometry", 0.05, 0.003, 0.03), M.accent, s * 0.1, 0.0155, 0.03).rotation.y = s * 0.5;
    }
    add(NG("SphereGeometry", 0.013, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.metal, 0, 0.026, 0.005);
    add(NG("CylinderGeometry", 0.0022, 0.0022, 0.03, 6), M.dark, 0, 0.033, -0.015).rotation.x = Math.PI / 2;
    add(NG("SphereGeometry", 0.0035, 8, 6), M.led, 0, 0.034, -0.004);
  } else if (kit === "boss") {
    // 지휘기: 등줄기 지느러미 셋 + 날개 앞전 발광 띠 + 큰 센서 눈 + 날개 아래 미사일
    for (let i = 0; i < 3; i++) { const fin = add(plate([[0, 0], [0.026 - i * 0.005, 0.004], [0.022 - i * 0.005, 0.03], [0, 0.026]], 0.003), M.accent, 0, 0.027, -0.05 + i * 0.035); fin.rotation.z = Math.PI / 2; }
    for (const s of [-1, 1]) { const e = add(NG("BoxGeometry", 0.0026, 0.004, 0.2), M.led, s * 0.088, 0.0155, -0.052); e.rotation.y = s * 0.76; }
    add(NG("SphereGeometry", 0.0085, 14, 8), M.led, 0, 0.022, -0.105).scale.set(1.4, 0.6, 1);
    for (const s of [-1, 1]) missile(add, M, s * 0.115, -0.006, 0.02, 1.2);
  } else if (kit === "ace") {
    // 에이스: 기수 포인트색 띠 + 날개 아래 미사일 + 배 아래 쌍 꼬리날개
    for (const [z, r] of S.band) add(NG("TorusGeometry", r, 0.0022, 6, 18), M.accent, 0, ny, z).scale.y = S.sy;
    for (const s of [-1, 1]) missile(add, M, s * 0.085, 0.0, 0.06);
    for (const s of [-1, 1]) { const f = add(plate([[0, 0.09], [0, 0.14], [0.022, 0.15], [0.024, 0.12]], 0.003), M.frame, s * 0.012, 0.006, 0); f.rotation.z = s > 0 ? -Math.PI / 2 - 0.4 : -Math.PI / 2 + 0.4; }
  }
  // ── 계급 단계: 1 = 기수 탐침 · 2 = 날개 끝 미사일 · 3 = 지휘 안테나 + 등줄기 띠 ──
  if (tier >= 1 && kit !== "kamikaze") add(NG("CylinderGeometry", 0.0008, 0.0012, 0.022, 5), M.metal, nx, ny, nz - 0.009).rotation.x = Math.PI / 2;
  if (tier >= 2 && kit !== "boss") for (const s of [-1, 1]) missile(add, M, s * S.tip[0], S.tip[1], S.tip[2], 0.85);
  if (tier >= 3) {
    add(NG("BoxGeometry", 0.005, 0.0016, S.z1 - S.z0), M.accent, 0, S.spineY + 0.0008, (S.z0 + S.z1) / 2);
    add(NG("CylinderGeometry", 0.0009, 0.0014, 0.028, 5), M.dark, 0, S.spineY + 0.014, S.z1 - 0.02).rotation.x = -0.25;
    add(NG("SphereGeometry", 0.0024, 8, 6), M.led, 0, S.spineY + 0.027, S.z1 - 0.0165);
  }
}

function buildBase(frame, add, M) {
  switch (frame) {
    // ── 랩터: 삼각 날개 + 덕트 팬 넷 + 쌍 꼬리날개 ──
    case "raptor": {
      add(fuselage([[0, -0.17], [0.012, -0.15], [0.022, -0.11], [0.028, -0.05], [0.03, 0.04], [0.027, 0.11], [0.022, 0.14], [0, 0.145]]), M.frame, 0, 0.012, 0).scale.y = 0.62;
      // 날개(덕트 자리에 구멍 대신 덕트가 위에 얹힌 구조)
      const wing = [[0.022, -0.09], [0.07, -0.05], [0.148, 0.06], [0.15, 0.105], [0.11, 0.11], [0.06, 0.13], [0.022, 0.13]];
      add(plate(wing, 0.006), M.frame, 0, 0.006, 0); add(plate(mirror(wing), 0.006), M.frame, 0, 0.006, 0);
      // 날개 앞전 색 띠
      for (const s of [-1, 1]) { const e = add(NG("BoxGeometry", 0.004, 0.007, 0.15), M.accent, s * 0.087, 0.007, 0.006); e.rotation.y = s * 0.7; }
      // 공기흡입구
      for (const s of [-1, 1]) { add(NG("BoxGeometry", 0.016, 0.016, 0.06), M.dark, s * 0.03, 0.006, -0.05); add(NG("BoxGeometry", 0.017, 0.017, 0.004), M.accent, s * 0.03, 0.006, -0.081); }
      // 쌍 수직 꼬리날개 (바깥으로 기울어짐)
      for (const s of [-1, 1]) {
        const fin = add(plate([[0, 0.07], [0, 0.135], [0.045, 0.15], [0.05, 0.12]], 0.004), M.accent, s * 0.035, 0.02, 0);
        fin.rotation.z = s > 0 ? Math.PI / 2 - 0.35 : Math.PI / 2 + 0.35; fin.position.y = 0.022;
      }
      // 수평 꼬리날개
      for (const s of [-1, 1]) add(plate([[0.02, 0.12], [0.075, 0.15], [0.075, 0.17], [0.02, 0.16]].map(([x, z]) => [s * x, z]), 0.004), M.frame, 0, 0.008, 0);
      canopy(add, M, -0.075, 0.05, 0.017, 0.022);
      const tail = nozzle(add, M, 0, 0.012, 0.15, 0.014);
      for (const s of [-1, 1]) navLight(add, M, s * 0.15, 0.008, 0.1);
      return { motors: [[-0.085, -0.025], [0.085, -0.025], [-0.105, 0.075], [0.105, 0.075]], propR: 0.036, motorY: 0.007, bodyLen: 0.32, nose: [0, 0.012, -0.17], tail, ducted: true };
    }
    // ── 바이퍼: 긴 동체 + 카나드 + 후퇴익 끝 엔진 포드 ──
    case "viper": {
      add(fuselage([[0, -0.2], [0.008, -0.18], [0.016, -0.13], [0.022, -0.06], [0.024, 0.06], [0.021, 0.13], [0.016, 0.16], [0, 0.165]]), M.frame, 0, 0.014, 0).scale.y = 0.75;
      const wing = [[0.02, 0.0], [0.13, 0.08], [0.135, 0.11], [0.02, 0.11]];
      add(plate(wing, 0.005), M.frame, 0, 0.01, 0); add(plate(mirror(wing), 0.005), M.frame, 0, 0.01, 0);
      const can = [[0.018, -0.115], [0.075, -0.085], [0.075, -0.07], [0.018, -0.075]];
      add(plate(can, 0.004), M.accent, 0, 0.014, 0); add(plate(mirror(can), 0.004), M.accent, 0, 0.014, 0);
      // 등 줄기 + 꼬리날개 하나
      add(NG("BoxGeometry", 0.012, 0.012, 0.16), M.frame, 0, 0.026, 0.03);
      add(plate([[0, 0.07], [0, 0.155], [0.055, 0.17], [0.05, 0.13]], 0.004), M.accent, 0, 0.03, 0).rotation.z = Math.PI / 2;
      // 엔진 포드 (팬 덕트를 감싼 나셀)
      for (const s of [-1, 1]) {
        add(fuselage([[0, -0.05], [0.012, -0.035], [0.013, 0.03], [0.008, 0.05], [0, 0.052]], 10), M.dark, s * 0.135, 0.008, 0.095);
        add(NG("BoxGeometry", 0.004, 0.005, 0.07), M.accent, s * 0.135, 0.02, 0.095);
      }
      canopy(add, M, -0.1, 0.045, 0.015, 0.024);
      const tail = nozzle(add, M, 0, 0.014, 0.165, 0.012);
      for (const s of [-1, 1]) navLight(add, M, s * 0.075, 0.016, -0.078);
      return { motors: [[-0.075, -0.09], [0.075, -0.09], [-0.135, 0.095], [0.135, 0.095]], propR: 0.033, motorY: 0.012, bodyLen: 0.36, nose: [0, 0.014, -0.2], tail, ducted: true, podY: 0.008 };
    }
    // ── 팬텀: 톱니 꼬리선 전익 스텔스 ──
    case "phantom": {
      const half = [[0, -0.15], [0.18, 0.04], [0.18, 0.07], [0.135, 0.09], [0.09, 0.06], [0.045, 0.09], [0, 0.065]];
      add(plate(half, 0.012), M.frame, 0, 0.008, 0); add(plate(mirror(half), 0.012), M.frame, 0, 0.008, 0);
      // 가운데 볼록한 등 (각진 덮개)
      const hump = add(NG("OctahedronGeometry", 1, 0), M.frame, 0, 0.016, -0.02); hump.scale.set(0.04, 0.016, 0.11);
      add(NG("BoxGeometry", 0.05, 0.008, 0.012), M.dark, 0, 0.022, -0.06);           // 등 흡입구
      for (const s of [-1, 1]) { const e = add(NG("BoxGeometry", 0.003, 0.013, 0.23), M.accent, s * 0.09, 0.009, -0.055); e.rotation.y = s * 0.76; }
      canopy(add, M, -0.085, 0.035, 0.016, 0.018);
      // 납작한 배기구 두 개
      const tail = add(NG("BoxGeometry", 0.05, 0.006, 0.004), M.led, 0, 0.012, 0.072);
      for (const s of [-1, 1]) navLight(add, M, s * 0.18, 0.009, 0.055);
      return { motors: [[-0.065, 0.0], [0.065, 0.0], [-0.12, 0.045], [0.12, 0.045]], propR: 0.03, motorY: 0.02, bodyLen: 0.26, nose: [0, 0.012, -0.15], tail, ducted: true, flat: true };
    }
    // ── 크로스윙: X 자 날개 넷 + 날개 끝 엔진 ──
    default: {
      add(fuselage([[0, -0.19], [0.01, -0.17], [0.018, -0.1], [0.022, 0.0], [0.024, 0.08], [0.022, 0.12], [0, 0.125]]), M.frame, 0, 0.012, 0);
      add(NG("BoxGeometry", 0.03, 0.02, 0.05), M.dark, 0, 0.02, 0.06);               // 등 뒤 기관부
      const wing = [[0.015, 0.03], [0.12, 0.07], [0.12, 0.1], [0.015, 0.11]];
      for (const s of [-1, 1]) for (const v of [-1, 1]) {
        const p = add(plate(s > 0 ? wing : mirror(wing), 0.004), M.frame, 0, 0.012, 0);
        p.rotation.z = s * v * 0.32;
        const st = add(NG("BoxGeometry", 0.1, 0.003, 0.006), M.accent, s * 0.068, 0.012 + v * 0.02, 0.05); st.rotation.z = s * v * 0.32;
      }
      for (const s of [-1, 1]) for (const v of [-1, 1]) add(fuselage([[0, -0.04], [0.009, -0.03], [0.01, 0.03], [0, 0.04]], 8), M.dark, s * 0.118, 0.012 + v * 0.04, 0.05);
      canopy(add, M, -0.075, 0.04, 0.015, 0.02);
      const tail = nozzle(add, M, 0, 0.012, 0.125, 0.012);
      return { motors: [[-0.118, 0.05, 0.052], [0.118, 0.05, 0.052], [-0.118, 0.05, -0.028], [0.118, 0.05, -0.028]], propR: 0.03, motorY: 0.012, bodyLen: 0.31, nose: [0, 0.012, -0.19], tail, ducted: true };
    }
  }
}
