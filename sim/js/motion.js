// 유닛 움직임 공용 도구: 관성 있는 회전 · 차체 출렁임(서스펜션) · 땅을 딛는 두 발 걸음
//  예전: 회전·속도가 한 프레임에 켜지고 꺼졌고, 전차는 비탈에서도 수평이었으며, 로봇 발은 땅 위로 미끄러졌다
//  모두 보이는 모양만 바꾼다 (판정 자리는 enemies.js · unittactics.js 가 정한다)
import { clamp } from "./config.js";

const PI = Math.PI;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// 관성 있는 회전: 서서히 빨라졌다가 목표 앞에서 느려진다. o[key] 에 지금 각속도를 기억한다. max rad/s · gain 클수록 바짝 따라간다
export function easeTurn(o, key, cur, want, max, dt, gain = 6) {
  const d = wrap(want - cur), r = o[key] || 0, acc = max * (gain + 2);
  const nr = r + clamp(clamp(d * gain, -max, max) - r, -acc * dt, acc * dt);
  o[key] = nr;
  const st = nr * dt;
  return cur + (Math.abs(st) > Math.abs(d) && st * d > 0 ? d : st);   // 긴 프레임에서도 목표를 지나치지 않는다
}

// 되튐: 쏘면 1 로 올리고, 매 프레임 줄여서 돌려준다
export const decay = (v, dt, k) => (v > 0.002 ? v * Math.exp(-dt * k) : 0);

const spring = (s, x, v, drive, dt, k, c) => {   // 감쇠 용수철 (긴 프레임은 나눠 푼다)
  const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
  for (let i = 0; i < n; i++) { s[v] += (drive - k * s[x] - c * s[v]) * h; s[x] += s[v] * h; }
};

// 전차 차체: 비탈을 따라 기울고, 출발·정지·선회·발사 때 출렁인다. hl·hw = 앞뒤·좌우로 땅을 재는 거리(m)
export function rockBody(u, w, dt, hl, hw) {
  const g = u.group, R = u.rock || (u.rock = { x: 0, vx: 0, z: 0, vz: 0, t: 0, px: 0, pz: 0, sx: 0, sz: 0, lv: 0, ly: u.yaw });
  if (dt <= 0) return;
  const p = g.position, fx = -Math.sin(u.yaw), fz = -Math.cos(u.yaw);
  if ((R.t -= dt) <= 0) {
    R.t = 0.12;
    const at = (a, b) => clamp(w.h(p.x + fx * a - fz * b, p.z + fz * a + fx * b) - p.y, -hl * 0.4, hl * 0.4);
    R.px = clamp(Math.atan2(at(hl, 0) - at(-hl, 0), hl * 2), -0.3, 0.3);
    R.pz = clamp(Math.atan2(at(0, hw) - at(0, -hw), hw * 2), -0.24, 0.24);
  }
  const k = Math.min(1, dt * 4); R.sx += (R.px - R.sx) * k; R.sz += (R.pz - R.sz) * k;
  const v = u.vs || 0, acc = clamp((v - R.lv) / dt, -9, 9), yr = clamp(wrap(u.yaw - R.ly) / dt, -2, 2); R.lv = v; R.ly = u.yaw;
  spring(R, "x", "vx", acc * 0.62, dt, 58, 6.5);
  spring(R, "z", "vz", -yr * v * 0.5, dt, 58, 6.5);
  g.rotation.set(clamp(R.sx + R.x, -0.4, 0.4), u.yaw, clamp(R.sz + R.z, -0.32, 0.32), "YXZ");
}
// 발사 반동: ang = 차체 기준 포가 향한 방위(왼쪽이 +)
export function kickBody(u, ang, f) { const R = u.rock; if (R) { R.vx += Math.cos(ang) * f; R.vz -= Math.sin(ang) * f; } }

// 두 발 걸음: 디딘 발은 땅에 붙어 있고(몸이 나아간 만큼 뒤로), 뜬 발만 앞으로 옮긴다. 옆걸음·뒷걸음·제자리 돌기도 같은 식
//  legs[i] = { th 허벅지, kn 무릎, ft 발목, sx 좌우 } · 길이는 모델 단위 (sc = 모델 크기)
const L1 = 2.0, L2 = 1.6, ANK = 0.33, HIP = 3.55, ST = 0.6;
export function gait(u, legs, hip, sc, dt) {
  const p = u.group.position, G = u.gt || (u.gt = { x: p.x, z: p.z, yaw: u.yaw, f: 0, r: 0, w: 0, on: 0, ph: Math.random(), t: Math.random() * 9, rx: 0, vrx: 0, rz: 0, vrz: 0, lf: 0 });
  if (dt <= 0) return;
  let dx = (p.x - G.x) / dt, dz = (p.z - G.z) / dt; if (dx * dx + dz * dz > 1600) dx = dz = 0;   // 순간 이동
  const c = Math.cos(u.yaw), s = Math.sin(u.yaw), k = Math.min(1, dt * 9);
  G.f += (-(dx * s + dz * c) / sc - G.f) * k; G.r += ((dx * c - dz * s) / sc - G.r) * k; G.w += (clamp(wrap(u.yaw - G.yaw) / dt, -3, 3) - G.w) * k;
  G.x = p.x; G.z = p.z; G.yaw = u.yaw; G.t += dt;
  const mv = Math.hypot(G.f, G.r) + Math.abs(G.w) * 0.8, want = clamp((mv - 0.04) / 0.3, 0, 1);
  G.on += (want - G.on) * Math.min(1, dt * 5);
  const hz = clamp(0.42 + mv * 0.28, 0.45, 1.15), ph = (G.ph = (G.ph + hz * dt * (want > 0 ? 1 : G.on)) % 1), on = G.on;
  // 몸: 디딘 다리 위에서 가장 높고, 그쪽으로 무게가 실린다. 출발·정지 때 숙였다 젖힌다
  const acc = clamp((G.f - G.lf) / dt, -6, 6); G.lf = G.f;
  spring(G, "rx", "vrx", -acc * 1.1 - G.f * 1.3, dt, 42, 7); spring(G, "rz", "vrz", -G.r * 1.2, dt, 42, 7);
  const m = Math.cos(2 * PI * (ph - ST / 2));
  hip.position.y = HIP - 0.1 * on + 0.1 * on * Math.cos(4 * PI * (ph - ST / 2)) + Math.sin(G.t * 1.3) * 0.03 * (1 - on);
  hip.position.x = -0.17 * on * m;
  hip.rotation.x = clamp(G.rx, -0.3, 0.3); hip.rotation.z = clamp(G.rz, -0.2, 0.2) - 0.04 * on * m;
  const half = ST / hz / 2;
  for (let i = 0; i < 2; i++) {
    const l = legs[i], q = (ph + i * 0.5) % 1;
    let a, lift = 0, toe = 0;
    if (q < ST) a = 1 - (2 * q) / ST;
    else { const t = (q - ST) / (1 - ST); a = -1 + 2 * t * t * (3 - 2 * t); lift = Math.sin(PI * t) * 0.6 * on; toe = -Math.sin(PI * t) * 0.3 * on; }
    const F = clamp((G.f + l.sx * 1.3 * G.w) * half, -1.35, 1.35) * a, S = clamp(G.r * half, -0.8, 0.8) * a - hip.position.x, dy = hip.position.y - ANK - lift;
    const vd = Math.hypot(dy, S), D = clamp(Math.hypot(vd, F), 0.8, L1 + L2 - 0.02);
    const kn = -(PI - Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1)));
    const th = Math.atan2(F, vd) + Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    l.th.rotation.x = th - hip.rotation.x; l.th.rotation.z = Math.atan2(S, dy) - hip.rotation.z; l.kn.rotation.x = kn; l.ft.rotation.x = toe - th - kn;
  }
}
export function kickWalker(u, ang, f) { const G = u.gt; if (G) { G.vrx += Math.cos(ang) * f; G.vrz -= Math.sin(ang) * f; } }
