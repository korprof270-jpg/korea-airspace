// 맵 충돌 보정: tools/dev/collide-bake.cjs 가 "보이는데 뚫리는 곳"과 "비었는데 막히는 곳"을 재어 만든 표를 맵을 지은 뒤 얹는다
//  · X 끌 충돌체의 자리 열쇠  · B 더할 상자(중심 x,y,z · int16 셋 · 절반 크기 uint8 셋 — 0.1 m 단위, base64)
import * as THREE from "../vendor/three.module.min.js";
import { DATA } from "./colfixdata.js";
const p = new THREE.Vector3(), h = new THREE.Vector3();
export const colKey = (c) => { const q = c.type === 2 ? c.a : c.c, r = Math.round; return c.type + ":" + r(q.x * 2) + "," + r(q.y * 2) + "," + r(q.z * 2) + ":" + r((c.type === 0 || c.type === 3 ? c.h.x + c.h.y * 3 + c.h.z * 7 : c.r) * 4); };
export function colFix(w) {
  const D = DATA[w.def.id]; if (!D || w.def.rawCol) return;
  if (D.X.length) { const X = new Set(D.X); for (const c of w.col.items) if (X.has(colKey(c))) c.off = true; }
  const s = atob(D.B), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const a = new DataView(u.buffer);
  for (let i = 0; i + 8 < u.length; i += 9) w.col.addBox(p.set(a.getInt16(i, true), a.getInt16(i + 2, true), a.getInt16(i + 4, true)).multiplyScalar(0.1), h.set(u[i + 6], u[i + 7], u[i + 8]).multiplyScalar(0.1), null, "fix");
}
