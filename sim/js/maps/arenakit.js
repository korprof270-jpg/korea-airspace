// 깃발뺏기·드론 태그 전용 경기장 공용 도구: 평평한 경기 구역 + 먼 둔덕 지형, 점대칭 배치, 발광 띠·받침
//  · 경기 구역(반경 S) 안은 완전히 평평하고, 바깥으로만 완만히 솟는다 → 기지·링·깃발 자리가 지형에 묻히지 않는다
//  · 모든 구조물은 w.box/cyl/pipe (충돌체 포함) — 하늘길 내비(ctfnav.js)가 지붕 높이를 그대로 읽는다
//  · 반실사(real) 모드는 맵 정의의 real 값으로 켠다 (보통·낮음은 같은 모양 그대로)
import * as THREE from "../../vendor/three.module.min.js";

export const BLUE = 0x2f8cff, RED = 0xff2d3d;
export const TEAMC = [BLUE, RED];

// 경기 구역 밖 둔덕: S 안은 0. 바깥은 가장자리 거리에 따라 솟고 멀리서 낮은 능선 하나가 더 있다
export function hillFn(S, k = 1) {
  return (x, z) => {
    const e = Math.max(Math.abs(x), Math.abs(z)) - (S + 14);
    if (e <= 0) return 0;
    const n = 0.55 + 0.45 * Math.sin(x * 0.021 + 1.3) * Math.sin(z * 0.017 + 0.4) + 0.2 * Math.sin(x * 0.047 + z * 0.039);
    return Math.min(70, Math.pow(e, 1.18) * 0.22 * n * k) + (e > 150 ? (e - 150) * 0.16 * n * k : 0);
  };
}

// 지형 깔기 (seg 는 품질에 따라)
export function arenaTerrain(w, S, o = {}) {
  const hf = hillFn(S, o.hill ?? 1), c0 = new THREE.Color(o.c0 ?? 0xcaa57c), c1 = new THREE.Color(o.c1 ?? 0x8a6a4c), c = new THREE.Color();
  const seg = o.seg ? o.seg : w.quality === "low" ? 96 : w.quality === "high" ? 170 : 130;
  w.terrain(hf, (x, y) => { c.copy(c0).lerp(c1, Math.min(1, y / 38)); return c.getHex(); }, { seg, flat: o.flat || "dirt", flatTint: o.flatTint || "1.1, 1.05, 0.95", rockTint: o.rockTint || "1.1, 0.85, 0.65", rockLo: o.rockLo ?? 0.3, rockHi: o.rockHi ?? 0.55 });
}

// 점대칭: 팀 0 은 s = -1 (북쪽 z<0), 팀 1 은 s = +1. 좌표 (x, z) → (s·x, s·z)
export const sym = (f) => { f(-1); f(1); };

export const glow = (w, x, y, z, sx, sy, sz, c, o = {}) => w.box(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ...o });

// 바닥에 깔린 색 띠·원 (충돌 없음)
export function stripe(w, x, y, z, sx, sz, c, o = {}) { return w.box(x, y, z, sx, 0.08, sz, c, { mat: "paint", col: false, ao: false, ...o }); }

// 받침 원판(착륙 패드): 어두운 원판 + 팀 색 발광 테
export function pad(w, x, y, z, r, c, o = {}) {
  w.cyl(x, y, z, r, 0.5, o.dark ?? 0x2a3040, { mat: "std:panel", tile: 4, col: o.col ?? false, ao: false });
  const g = new THREE.TorusGeometry(r - 0.4, 0.16, 5, 40); g.rotateX(Math.PI / 2);
  w.mesh(g, new THREE.Matrix4().makeTranslation(x, y + 0.5, z), c, "glow"); g.dispose();
}

// 기둥 위 발광 꼭지
export function cap(w, x, y, z, c, s = 0.8) { glow(w, x, y, z, s, s * 0.6, s, c); }

// 밝은 점광 웅덩이
export const pool = (w, x, y, z, r, c, k = 0.3) => w.pool(x, y + 0.05, z, r, c, k);

// 위치 검사용: 가운데가 막히지 않고 기체가 들어갈 만한 곳인지
export function openAt(w, p, r = 1.8) { return !w.col.blocked(p, r); }
