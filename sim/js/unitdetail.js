// 높음 품질 전용 지상·함선 유닛 잔 부품 (enemies.js 의 makeTank · makeAA · shipHull 이 만들기 끝에 부른다)
//  본체 모양은 그대로 두고, 가까이서 보일 만한 것만 더한다: 볼트 줄 · 견인 케이블 · 예비 궤도 · 연료통 · 해치 시야창 · 방열 띠 · 폭발 반응 장갑 ·
//  종류별 실루엣 구분(중전차 장갑 타일 · 경전차 적재함 · 미사일 전차 레이더 · 저격 로봇 조준경 · 방패 로봇 투사기 날개 · 포격 로봇 탄 드럼)
//  모두 모델 안에 같은 칠/재질로 붙어서 mergeStatic 에 합쳐진다 → 그리기 호출은 그대로, 삼각형만 늘어난다. 발광은 꾸준히 켜짐(깜박임 없음)
import { paint, glowMat } from "./unitskin.js";

const HP = Math.PI / 2;
// 작은 볼트 머리 (육각 기둥). axis: y(위) z(앞뒤 면) x(옆 면)
const bolt = (K, p, m, x, y, z, ax = "y", r = 0.045) => K.B(p, r * 1.7, ax === "y" ? 0.05 : r * 1.7, ax === "y" ? r * 1.7 : 0.05, m, x, y, z);   // 상자 머리 (삼각형 12개)

// ── 전차 ──
export function hiTank(K, g, tur, gun, o, vk) {
  const { B, C, R } = K;
  const steel = paint(0x8a93a3), dark = paint(0x1c2028), rub = paint(0x15181e), hz = paint(0xd9a21c), rust = paint(0x6a4a30), olive = paint(0x4a5238), eye = glowMat(o.tc, 2.2);
  // 흙받이 리벳 줄 + 치마 장갑 볼트
  for (const sx of [-1, 1]) {
    for (let z = -2.6; z <= 2.61; z += 1.3) bolt(K, g, steel, sx * 2.04, 1.27, z);
    for (let z = -1.9; z <= 1.91; z += 1.32) for (const y of [0.86, 1.08]) bolt(K, g, steel, sx * 2.27, y, z, "x", 0.04);
    // 견인 케이블: 앞 고리에서 뒤 고리까지 늘어진 굵은 줄 (치마 장갑 바깥쪽)
    let prev = [sx * 2.3, 1.22, -2.3];
    for (let i = 1; i <= 4; i++) { const t = i / 4, z = -2.3 + t * 4.6, y = 1.22 - Math.sin(t * Math.PI) * 0.16, cur = [sx * 2.3, y, z]; R(g, prev, cur, 0.045, rub, 4); prev = cur; }
    for (const z of [-2.3, 2.3]) B(g, 0.14, 0.14, 0.14, steel, sx * 2.3, 1.22, z);
    // 연료 드럼 (뒤 흙받이 위, 홈 띠 둘) + 고정 끈
    K.C(g, 0.27, 0.27, 0.86, olive, sx * 1.88, 1.56, 2.05, HP, 0, 0, 8);
    for (const dz of [-0.24, 0.24]) K.C(g, 0.285, 0.285, 0.06, dark, sx * 1.88, 1.56, 2.05 + dz, HP, 0, 0, 8);
    B(g, 0.06, 0.06, 0.4, steel, sx * 1.88, 1.86, 2.05);
  }
  // 뒷판: 예비 궤도 링크 더미 · 견인 고리 · 후미등 (꾸준히 켜짐)
  for (let k = 0; k < 3; k++) B(g, 0.46, 0.14, 0.2, k % 2 ? dark : rust, 0.7, 1.97 + k * 0.14, 2.96);
  B(g, 0.22, 0.22, 0.12, steel, -0.9, 0.78, 3.0);
  for (const sx of [-1, 1]) B(g, 0.16, 0.12, 0.06, eye, sx * 1.1, 1.5, 3.0);
  // 엔진 덮개 볼트 · 배기 가림판
  for (const sx of [-1, 1]) for (const z of [1.4, 2.5]) bolt(K, g, steel, sx * 1.22, 2.05, z);
  // 포탑: 해치 시야창 고리 · 기관총 · 탐조등 · 윗판 볼트 · 포 방열 띠
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; B(tur, 0.16, 0.1, 0.08, dark, -0.5 + Math.cos(a) * 0.43, 1.31, 0.45 + Math.sin(a) * 0.43, 0, -a, 0); }
  K.gun(tur, 0.028, 0.95, rub, -0.28, 1.5, 0.28);
  B(tur, 0.3, 0.24, 0.3, dark, 1.0, 0.95, -0.15); B(tur, 0.2, 0.17, 0.05, glowMat(0xfff0c0, 1.6), 1.0, 0.95, -0.32);
  for (const x of [-0.78, 0.78]) for (const z of [-0.45, 0.6]) bolt(K, tur, steel, x, 1.0, z);
  for (const z of [-0.9, -1.8, -2.7]) C(gun, 0.235, 0.235, 0.08, steel, 0, 0, z, HP, 0, 0, 10);
  // 종류별 구분
  if (vk === "heavytank") {
    // 폭발 반응 장갑 타일: 포탑 앞·옆 + 치마 장갑 위
    for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) B(tur, 0.3, 0.26, 0.1, i % 2 ? hz : dark, sx * (0.25 + i * 0.22), 0.7, -1.08, 0.3);
    for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) B(g, 0.1, 0.4, 0.36, k % 2 ? dark : steel, sx * 2.34, 1.0, -1.9 + k * 0.95);
  } else if (vk === "lighttank") {
    B(tur, 0.7, 0.4, 0.5, olive, -0.9, 0.7, 1.9);       // 뒤 적재함
    for (let k = 0; k < 3; k++) B(tur, 0.72, 0.04, 0.52, dark, -0.9, 0.55 + k * 0.15, 1.9);
  } else if (vk === "missiletank") {
    // 레이더 접시가 달린 마스트 (미사일 유도)
    R(tur, [-0.9, 1.0, 1.3], [-0.9, 2.2, 1.3], 0.05, steel, 5);
    C(tur, 0.5, 0.12, 0.1, steel, -0.9, 2.28, 1.3, -0.5, 0, 0, 14); B(tur, 0.06, 0.06, 0.4, eye, -0.9, 2.3, 1.1);
  }
}

// ── 두 발 로봇 (대공 · 저격 · 방패 · 포격) ──
export function hiWalker(K, top, hip, o, V) {
  const { B, C, R, Sp } = K;
  const steel = paint(0x8a93a3), dark = paint(0x1c2028), rub = paint(0x15181e), hz = paint(0xd9a21c), eye = glowMat(o.tc, 2.0);
  // 허리 관절 볼트 고리 · 이마 덧장갑 리벳 · 어깨 케이블 다발
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; bolt(K, top, steel, Math.cos(a) * 0.97, 0.19, Math.sin(a) * 0.97); }
  for (const x of [-0.7, 0, 0.7]) B(top, 0.07, 0.07, 0.05, steel, x, 1.33 + 0.36 * 0.77, -1.26 - 0.36 * 0.63 + 0.04, 0.63);
  for (const sx of [-1, 1]) { R(top, [sx * 0.5, 0.35, 0.9], [sx * 1.15, 0.85, 1.35], 0.06, rub, 5); R(top, [sx * 0.6, 0.3, 0.9], [sx * 1.25, 0.8, 1.35], 0.05, hz, 5); }
  // 등 방열판 (세로 핀) + 안테나 둘째 가닥
  for (let k = 0; k < 7; k++) B(top, 0.05, 0.9, 0.5, k % 2 ? dark : steel, -0.9 + k * 0.3, 1.2, 1.65, 0.08);
  R(top, [-0.9, 1.75, 0.7], [-1.05, 3.1, 0.9], 0.03, rub, 4); B(top, 0.08, 0.08, 0.08, eye, -1.05, 3.12, 0.9);
  for (const sx of [-1, 1]) bolt(K, top, steel, sx * 1.37, 0.4, 0.8, "x", 0.05);
  // 허리 아래 골반 장갑 볼트
  for (const sx of [-1, 1]) { C(hip, 0.1, 0.1, 0.06, steel, sx * 0.45, -0.1, -0.9, HP, 0, 0, 6); C(hip, 0.1, 0.1, 0.06, steel, sx * 0.9, -0.1, -0.9, HP, 0, 0, 6); }
  if (V.snipe) {
    // 저격 로봇: 레일 위 긴 조준경(렌즈는 꾸준히 켜짐) + 총열 덮개 띠
    B(top, 0.34, 0.3, 1.6, dark, 0.5, 1.55, -1.1); C(top, 0.15, 0.15, 0.3, steel, 0.5, 1.55, -2.0, HP, 0, 0, 10); C(top, 0.1, 0.1, 0.05, eye, 0.5, 1.55, -2.17, HP, 0, 0, 8);
    for (const z of [-2.2, -3.4, -4.4]) B(top, 0.46, 0.5, 0.1, hz, 0, 1.0, z);
  } else if (V.shield) {
    // 방패 로봇: 어깨 투사기 날개 + 방패 테두리 홈
    for (const sx of [-1, 1]) { B(top, 0.1, 1.1, 0.8, dark, sx * 1.1, 1.2, -1.5, 0, 0, sx * 0.3); B(top, 0.12, 0.9, 0.12, eye, sx * 1.14, 1.2, -1.85, 0, 0, sx * 0.3); }
  } else if (V.mortar) {
    // 포격 로봇: 등 위 탄 드럼
    C(top, 0.45, 0.45, 0.9, dark, 0.9, 1.45, 1.2, HP, 0, 0, 12); for (const z of [0.9, 1.5]) C(top, 0.48, 0.48, 0.07, steel, 0.9, 1.45, z, HP, 0, 0, 12);
  } else {
    // 대공 로봇: 레이더 접시
    R(top, [-0.65, 2.0, -0.2], [-0.65, 2.6, -0.2], 0.05, steel, 5); C(top, 0.45, 0.1, 0.1, steel, -0.65, 2.68, -0.2, -0.4, 0, 0, 12);
  }
}

// ── 함선 ── (선체 위 난간 · 갑판 해치 · 선측 사다리 · 함교 창틀)
export function hiShip(K, g, Lh, Wd, Ht, big, o) {
  const { B, C, R } = K;
  const steel = paint(0x8a93a3), dark = paint(0x1c2028), hz = paint(0xd9a21c), win = glowMat(0xffe0a0, 1.5);
  const W2 = Wd / 2;
  for (const sx of [-1, 1]) {
    // 갑판 난간: 기둥 + 가로대 (이물~고물)
    const x = sx * W2 * 0.84, y = Ht * 0.66, n = big ? 16 : 11;
    for (let k = 0; k < n; k++) { const z = -Lh * 0.3 + (k / (n - 1)) * Lh * 0.7; R(g, [x, y, z], [x, y + 0.55, z], 0.035, steel, 4); }
    R(g, [x, y + 0.55, -Lh * 0.3], [x, y + 0.55, Lh * 0.4], 0.03, steel, 4); R(g, [x, y + 0.3, -Lh * 0.3], [x, y + 0.3, Lh * 0.4], 0.025, steel, 4);
    // 선측 사다리 · 구명 고리
    for (let k = 0; k < 6; k++) B(g, 0.05, 0.05, 0.7, steel, sx * (W2 + 0.45), Ht * (0.55 - k * 0.1), -Lh * 0.02, 0, 0, 0);
    for (let k = 0; k < 3; k++) C(g, 0.22, 0.22, 0.08, hz, sx * (W2 * 0.9), Ht * 0.7, Lh * 0.1 + k * 1.2, 0, 0, HP, 10);
  }
  // 갑판 점검 해치 · 환기 버섯
  for (let k = 0; k < (big ? 6 : 4); k++) { const z = Lh * (0.12 + k * 0.05); B(g, 0.9, 0.1, 0.9, dark, (k % 2 ? -1 : 1) * Wd * 0.18, Ht * 0.68, z); C(g, 0.18, 0.28, 0.2, steel, (k % 2 ? -1 : 1) * Wd * 0.18, Ht * 0.76, z + 1.2, 0, 0, 0, 8); }
  // 함교 창틀: 이물 쪽 앞면 창 위로 작은 창 여러 개(꾸준히 켜짐)
  const sz = Lh * 0.12;
  for (let k = -3; k <= 3; k++) B(g, Wd * 0.045, 0.2, 0.06, win, k * Wd * 0.052, Ht * 1.57, sz - Lh * 0.062);
}
