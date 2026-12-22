// 3차 보스 원형 16종 (돌파 작전 테마 보스): 실루엣이 서로 뚜렷이 다른 몸 — 지상·함선·비행·초대형을 섞었다
//  지상: serpent 사슬 열차 · centipede 지네 · walker 보행 요새(여섯 다리) · brawler 격투 기갑 · sniper 저격 기갑 · knight 방패 기사
//        hound 사냥개 기갑 · tripod 포격 삼각대 · scorpion 전갈 기갑
//  함선(떠 있음): gyro 자이로 링 · blimp 모함 비행선 · swarm 군체 구체
//  비행: heli 공격 헬기 · tilt 틸트로터 · wing 전익 폭격기 · morph 변신 기갑(로봇 ↔ 전투기)
//  · bossmodels.js 와 같은 재질(정점 색 외피 하나 + 발광 하나)·장갑판·약점·합치기 규칙 → 맵 테마 색(skin)으로 그대로 갈아입는다
//  · 에일(org) 테마는 각진 장갑 대신 둥근 껍질·마디로 (생체 외계 느낌), 기계 테마는 패널·리벳
//  · M.parts: 부술 수 있는 부위 { key, name, obj(떨어져 나갈 묶음), r(맞는 구 반지름), hp(보스 체력 비율), skills(부서지면 못 쓰는 패턴), off(묶음 기준 맞는 자리) }
//  · M.actWeak: 그 패턴을 쓰는 동안에만 열리는 약점 { wp, acts } · M.tick(dt, T): 원형 전용 움직임(마디 따라오기·팔·꼬리·회전익)
//  · 품질: low 는 잔세부(리벳·호스·센서)를 빼고 원 분할을 줄인다, high 는 리벳 줄·도장을 더한다
//  · 앞쪽은 -Z
import * as THREE from "../../vendor/three.module.min.js";
import { registerArch, BMK } from "./bossmodels.js";
import { buildWarlord } from "../warlord.js";
import { toonify, rustify } from "../toon.js";

const { plate, weakPt, st, put, grp, kitQ, curv, track, sphG, torG, HP } = BMK;
const V3 = THREE.Vector3, _v = new V3(), _w = new V3(), _u = new V3(), _q = new THREE.Quaternion();
const lerp = (a, b, t) => a + (b - a) * t;

// ── 공통 도구 ──
function tools(M, s) {
  const k = kitQ(M, s), m = M.m, gl = M.glowM, lo = M.q === "low", hi = M.q === "high", O = M.org;
  const seg = (n) => (lo ? Math.max(6, Math.round(n * 0.6)) : n);
  // 타원체 (크기 1 기준 숫자)
  const ell = (p, rx, ry, rz, mm, x = 0, y = 0, z = 0, rX = 0, rY = 0, rZ = 0) => { const me = put(p, sphG(1, seg(14)), mm, x * s, y * s, z * s, rX, rY, rZ); me.scale.set(rx * s, ry * s, rz * s); return me; };
  // 몸통 덩어리: 기계는 모깎은 상자, 에일은 타원체
  const hull = (p, w, h, d, mm, x = 0, y = 0, z = 0, rX = 0, rY = 0, rZ = 0) => (O ? ell(p, w * 0.56, h * 0.56, d * 0.56, mm, x, y, z, rX, rY, rZ) : k.B(p, w, h, d, mm, x, y, z, rX, rY, rZ));
  // 리벳 줄 (high 만)
  const riv = (p, a, b, n, nrm = "+y") => { if (!hi || O) return; for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; k.C(p, 0.07, 0.075, 0.06, m.steel, lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), nrm === "+z" ? HP : nrm === "-z" ? -HP : 0, 0, nrm === "+x" ? -HP : nrm === "-x" ? HP : 0, 6); } };
  const gex = (p, x, y, z, r, len, tip = gl) => k.gun(p, r, len, m.rub, x, y, z, tip);
  const lens = (p, x, y, z, r = 0.22) => { k.C(p, r * 1.4, r * 1.4, 0.2, m.steel, x, y, z, HP, 0, 0, seg(10)); k.C(p, r, r, 0.08, gl, x, y, z - 0.12, HP, 0, 0, seg(10)); };
  // 곡면 덧옷 도구 (높음 품질 전용 — bossmodels.js curv)
  const D = hi ? curv(M, s) : null;
  return { k, m, gl, lo, hi, O, D, seg, ell, hull, riv, gex, lens, ...k };
}
// 부술 수 있는 부위 등록
function part(M, key, name, obj, r, hp, skills, off = [0, 0, 0]) { M.parts.push({ key, name, obj, r, hp, skills, off: new V3(...off) }); return obj; }
// 펼침(형태 변화): 지금 값에서 to 로 (ph 단계에)
function uf(M, obj, key, axis, to, ph) {
  const from = key === "scale" ? obj.scale.x : obj[key][axis];
  M.unfold.push({ obj, key, axis, from, to, ph });
}
// 발광 판 띠
function glowStrip(t, p, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { t.B(p, w, h, d, t.gl, x, y, z, rx, ry, rz); }

// ── 마디 따라오기 (열차·지네): 머리(뿌리)가 지나간 길을 기억해 마디가 그 길을 따라온다 ──
function chain(M, list, gap, o = {}) {
  const N = 220, trail = [], step = 0.5 * gap / 5;
  M.segs = { list, gap, trail, off: new Set(), wig: o.wig || 0.35, legs: o.legs || null };
  const gp = new V3(), tq = new THREE.Quaternion(), ts = new V3(), e = new THREE.Euler();
  M.tick = chainTick;
  function chainTick(dt, T) {
    const root = M.root, seg = M.segs;
    root.parent && root.parent.updateWorldMatrix(true, false); root.updateWorldMatrix(false, false);
    root.matrixWorld.decompose(gp, tq, ts);
    e.setFromQuaternion(tq, "YXZ"); const yaw = e.y;
    if (!trail.length) for (let i = 0; i < N; i++) trail.push(new V3(gp.x + Math.sin(yaw) * i * step, gp.y, gp.z + Math.cos(yaw) * i * step));
    if (Math.hypot(gp.x - trail[0].x, gp.z - trail[0].z) > step) { const v = trail.pop(); v.copy(gp); trail.unshift(v); }
    const moving = T ? Math.min(1, (T.spd || 0) / 2) : 0, t = T ? T.t : 0;
    let acc = 0, j = 0;
    for (let i = 0; i < list.length; i++) {
      const want = (i + 1) * gap;
      while (j < trail.length - 1) { const d = Math.hypot(trail[j + 1].x - trail[j].x, trail[j + 1].z - trail[j].z); if (acc + d >= want) break; acc += d; j++; }
      const a = trail[Math.min(j, trail.length - 1)], b = trail[Math.min(j + 1, trail.length - 1)], d = Math.max(1e-4, Math.hypot(b.x - a.x, b.z - a.z)), f = Math.max(0, Math.min(1, (want - acc) / d));
      _v.set(a.x + (b.x - a.x) * f, 0, a.z + (b.z - a.z) * f);
      // 살짝 꿈틀 (서 있을 때 크게)
      const hx = -(b.z - a.z) / d, hz = (b.x - a.x) / d, wg = Math.sin(t * 1.6 - i * 0.7) * seg.wig * s0(M) * (1 - moving * 0.6);
      _v.x += hx * wg; _v.z += hz * wg;
      _v.y = T ? T.w.h(_v.x, _v.z) : gp.y;
      const g = list[i]; if (seg.off.has(i) || g.parent !== root) continue;   // 분리된 마디·떨어져 나간 마디는 건드리지 않는다
      _w.copy(_v); root.worldToLocal(_w); g.position.copy(_w);
      g.rotation.y = Math.atan2(a.x - b.x, a.z - b.z) - yaw + Math.PI;
      if (seg.legs) seg.legs(g, i, t, moving);
    }
  }
}
const s0 = (M) => M.s0 || 1;

// ════════ 지상 ════════

// 1. 사슬 열차: 쐐기 기관차 머리 + 장갑 객차 여섯 (포탑·미사일·레이더 객차). 마디가 길을 따라온다
function serpent(M, s) {
  const t = tools(M, s), { m, gl, O, ell, hull, B, C, T: Tp, P, L, R, V } = t; M.s0 = s;
  const head = (M.body = grp(M.root, 0, 0, 0));
  // 기관차: 경사 앞코 + 운전실 + 궤도 바퀴
  if (O) { ell(head, 2.6, 2.0, 4.4, m.body, 0, 2.4, 0); ell(head, 2.0, 1.4, 2.4, m.dark, 0, 3.6, 1.2); for (let i = 0; i < 5; i++) ell(head, 0.5, 0.5, 0.5, gl, (i % 2 ? 1 : -1) * 1.9, 2.6, -2.4 + i * 1.2); }
  else {
    P(head, [[-5.2, 0.9], [-4.6, 2.6], [-2.4, 4.0], [3.8, 4.0], [4.4, 3.4], [4.4, 0.9]], 4.4, m.body, 0, 0, 0, 0, 0, 0, 0.14);
    B(head, 4.6, 0.3, 0.3, m.hz, 0, 1.5, -5.0, 0.6); B(head, 3.0, 0.24, 0.12, gl, 0, 3.0, -3.7, 0.55);   // 눈 띠
    for (const x of [-1, 1]) { B(head, 0.18, 1.2, 6.8, m.dark, x * 2.25, 2.0, -0.2); t.lens(head, x * 1.4, 2.2, -4.95, 0.25); }
    V(head, 2.6, 1.0, 4, m.dark, m.steel, 0, 2.6, 4.5);
    t.riv(head, [-2.1, 4.02, -2], [-2.1, 4.02, 3.6], 9); t.riv(head, [2.1, 4.02, -2], [2.1, 4.02, 3.6], 9);
  }
  if (t.D) { if (O) t.D.crest(head, 4, 1.6, 0, 4.2, 0.6); else { t.D.guard(head, 2.45, 0.5, Math.PI - 0.5, 5.6, 0, 1.75, 1.3); t.D.crest(head, 3.0, 1.0, 0, 4.15, 2.6); } }
  for (const x of [-1, 1]) for (let i = 0; i < 3; i++) { C(head, 0.75, 0.75, 0.5, m.rub, x * 2.0, 0.75, -3 + i * 2.8, 0, 0, HP, t.seg(12)); C(head, 0.3, 0.3, 0.56, m.steel, x * 2.0, 0.75, -3 + i * 2.8, 0, 0, HP, 8); }
  const tur = (M.turret = grp(head, 0, 4.1 * s, -0.6 * s));
  Tp(tur, 2.6, 3.0, 1.8, 2.0, 1.1, m.trim, 0, 0.5, 0); t.gex(tur, 0, 0.55, -1.2, 0.28, 3.4);
  M.muzzle = grp(tur, 0, 0.55 * s, -4.6 * s);
  // 객차 여섯: 0 포차 · 1 레이더 · 2 화물(분리 공격) · 3 화물 · 4 기뢰 · 5 후미 미사일
  const cars = [];
  for (let i = 0; i < 6; i++) {
    const g = grp(M.root, 0, 0, (5 + i * 5.2) * s); cars.push(g);
    if (O) { ell(g, 2.0, 1.7, 2.4, i % 2 ? m.body : m.trim, 0, 2.2, 0); ell(g, 0.6, 0.6, 0.6, gl, 0, 3.7, 0); for (const x of [-1, 1]) ell(g, 0.5, 0.9, 1.4, m.dark, x * 1.8, 1.0, 0); }
    else {
      hull(g, 4.0, 2.4, 4.4, i % 2 ? m.body : m.trim, 0, 2.3, 0); B(g, 4.2, 0.22, 4.6, m.steel, 0, 3.55, 0); B(g, 3.2, 0.5, 0.6, m.rub, 0, 1.1, -2.5);   // 연결기
      for (const x of [-1, 1]) { B(g, 0.12, 0.16, 3.6, gl, x * 2.05, 2.7, 0); for (const z of [-1.3, 1.3]) { C(g, 0.62, 0.62, 0.44, m.rub, x * 1.8, 0.62, z, 0, 0, HP, t.seg(10)); } }
      t.riv(g, [-1.9, 3.68, -2], [-1.9, 3.68, 2], 6);
      if (t.D) t.D.guard(g, 2.3, 0.42, Math.PI - 0.42, 4.2, 0, 1.38, 0, 0, 0, 0, i % 2 ? m.body : m.trim);   // 둥근 지붕 장갑
    }
    if (i === 0) { const tt = grp(g, 0, 3.7 * s, 0); Tp(tt, 1.8, 2.0, 1.2, 1.4, 0.9, m.dark, 0, 0.4, 0); t.gex(tt, -0.4, 0.4, -0.8, 0.18, 2.2); t.gex(tt, 0.4, 0.4, -0.8, 0.18, 2.2); M.spin.push({ obj: tt, sp: 0.35 }); }
    if (i === 1 && !O) { C(g, 0.15, 0.2, 1.6, m.steel, 0, 4.4, 0); const d = grp(g, 0, 5.2 * s, 0); B(d, 2.8, 0.8, 0.2, m.dark, 0, 0, 0, 0.3); B(d, 2.0, 0.16, 0.24, gl, 0, 0.1, 0.08, 0.3); M.spin.push({ obj: d, sp: 1.1 }); }
    if (i === 4) { for (let j = 0; j < 4; j++) t.Sp(g, 0.45, gl, (j % 2 ? 0.8 : -0.8), 3.95, (j < 2 ? -0.8 : 0.8), 8); }
    if (i === 5) {
      const pod = grp(g, 0, 3.6 * s, 0.4 * s); B(pod, 3.0, 1.4, 2.6, m.dark, 0, 0.7, 0, -0.25);
      for (let j = 0; j < 6; j++) C(pod, 0.26, 0.26, 0.2, gl, -1.0 + (j % 3) * 1.0, 1.0 + Math.floor(j / 3) * 0.5, -1.3, HP - 0.25, 0, 0, 8);
      part(M, "msl", "후미 미사일 객차", pod, 2.2 * s, 0.1, ["barrage"], [0, 0.8 * s, 0]);
    }
  }
  part(M, "mine", "기뢰 객차", cars[4], 2.6 * s, 0.1, ["mines"], [0, 2.4 * s, 0]);
  chain(M, cars, 5.2 * s, { wig: 0.35 });
  M.splitSegs = [2, 3];
  plate(M, head, 4.4 * s, 0.5 * s, 3.0 * s, 0, 4.25 * s, 1.8 * s); plate(M, cars[0], 4.2 * s, 0.4 * s, 3.4 * s, 0, 3.9 * s, 0);
  weakPt(M, head, 0.9 * s, 0, 3.0 * s, 4.6 * s, 2); weakPt(M, cars[1], 0.8 * s, 0, 4.0 * s, 0, 3);
  M.top = 4.0 * s; M.decoP = cars[0]; M.R = 8 * s; M.H = 5 * s; M.cy = 2.4 * s;
  M.boxes = [[0, 2.4 * s, 0, 2.3 * s, 1.7 * s, 4.6 * s]];
  M.segBox = [0, 2.3 * s, 0, 2.0 * s, 1.4 * s, 2.3 * s];
}

// 2. 지네: 마디 아홉 + 마디마다 다리 한 쌍 (물결처럼 움직인다) · 큰턱(잡기) · 꼬리 독침(꼬리 광선)
function centipede(M, s) {
  const t = tools(M, s), { m, gl, O, ell, B, C, T: Tp } = t; M.s0 = s;
  const head = (M.body = grp(M.root, 0, 0, 0));
  if (O) { ell(head, 2.2, 1.3, 2.6, m.body, 0, 1.8, 0); ell(head, 1.6, 0.9, 1.4, m.trim, 0, 2.6, -0.6); }
  else { Tp(head, 4.0, 4.6, 3.0, 3.4, 1.8, m.body, 0, 1.8, 0, 0, 0, 0, 0.3); B(head, 3.2, 0.3, 2.0, m.trim, 0, 2.8, -0.4); t.riv(head, [-1.4, 2.95, -1.2], [1.4, 2.95, -1.2], 6, "+y"); }
  for (const x of [-1, 1]) { t.Sp(head, 0.32, gl, x * 0.9, 2.2, -2.2, 8); t.Sp(head, 0.2, gl, x * 1.4, 2.0, -1.9, 8); C(head, 0.06, 0.04, 3.2, m.steel, x * 0.7, 3.4, -2.6, -0.9, 0, x * 0.3, 5); }
  const jp = grp(head, 0, 1.4 * s, -2.6 * s); part(M, "jaw", "큰턱", jp, 1.9 * s, 0.1, ["grab"]);
  for (const x of [-1, 1]) {
    const j = grp(jp, x * 1.0 * s, 0, 0.6 * s); j.rotation.y = x * 0.2;
    Tp(j, 0.7, 0.8, 0.2, 0.3, 2.6, m.trim, x * 0.4, 0, -1.0, -HP + 0.2, 0, 0); t.Sp(j, 0.35, m.dark, 0, 0, 0, 8);
    uf(M, j, "rotation", "y", x * 0.75, 2);   // 2단계: 큰턱을 벌린다
  }
  M.turret = grp(head, 0, 2.0 * s, 0); M.muzzle = grp(M.turret, 0, 0.2 * s, -3.2 * s);
  const segs = [], legsOf = [];
  for (let i = 0; i < 9; i++) {
    const g = grp(M.root, 0, 0, (3.4 + i * 3.0) * s); segs.push(g);
    const w = 1 - i * 0.05;
    if (O) { ell(g, 1.9 * w, 1.1 * w, 1.5, i % 2 ? m.body : m.dark, 0, 1.6 * w, 0); ell(g, 1.2 * w, 0.5, 0.9, gl, 0, 2.5 * w, 0); }
    else { Tp(g, 3.8 * w, 2.6, 3.0 * w, 2.0, 1.6 * w, i % 2 ? m.body : m.dark, 0, 1.6 * w, 0); B(g, 2.6 * w, 0.14, 0.4, gl, 0, 2.45 * w, 0.8); }
    if (t.D) { if (O) t.D.crest(g, 1.5, 0.9 * w, 0, 2.5 * w, -0.5, 0, 0, 0, 0.8); else t.D.guard(g, 2.1 * w, 0.5, Math.PI - 0.5, 2.3, 0, 0.5 * w, -0.3, 0, 0, 0, i % 2 ? m.trim : m.body, 1.85 * w); }
    const L2 = [];
    for (const x of [-1, 1]) {
      const lg = grp(g, x * 1.6 * w * s, 1.4 * w * s, 0); L2.push({ g: lg, x });
      Tp(lg, 0.4, 0.4, 0.2, 0.2, 2.4, m.trim, x * 1.0, -0.4, 0, 0, 0, x * -1.1); t.Sp(lg, 0.25, m.dark, 0, 0, 0, 6);
      Tp(lg, 0.25, 0.25, 0.08, 0.08, 1.6, m.steel, x * 2.1, -1.2, 0, 0, 0, x * -0.2);
      if (t.D && O) t.D.tube(lg, [[0, 0, 0], [x * 1.0, 0.1, 0], [x * 2.0, -0.6, 0], [x * 2.3, -2.0, 0]], 0.2, 0.05, m.trim);   // 몸에서 발끝까지 이어진 다리 줄기
    }
    legsOf.push(L2);
  }
  const tail = grp(segs[8], 0, 2.0 * s, 1.2 * s); tail.rotation.x = -0.6;
  Tp(tail, 0.6, 0.6, 0.12, 0.12, 3.2, m.trim, 0, 1.4, 0); t.Sp(tail, 0.4, gl, 0, 3.0, 0, 8);
  M.tailTip = grp(tail, 0, 3.0 * s, 0);
  part(M, "sting", "꼬리 독침", tail, 1.5 * s, 0.09, ["tail"], [0, 2.2 * s, 0]);
  uf(M, tail, "rotation", "x", -1.6, 3);   // 3단계: 꼬리를 높이 세운다
  chain(M, segs, 3.0 * s, { wig: 0.55, legs: (g, i, tt, mv) => { const L2 = legsOf[i]; if (!L2) return; for (const q of L2) q.g.rotation.x = Math.sin(tt * (3 + mv * 6) - i * 0.9 + (q.x > 0 ? Math.PI : 0)) * 0.35; } });
  plate(M, head, 3.2 * s, 0.4 * s, 2.2 * s, 0, 2.9 * s, 0.2 * s); plate(M, segs[1], 3.0 * s, 0.4 * s, 2.0 * s, 0, 2.6 * s, 0);
  weakPt(M, head, 0.75 * s, 0, 2.2 * s, -2.5 * s, 2); weakPt(M, segs[4], 0.7 * s, 0, 2.6 * s, 0, 3);
  M.top = 2.8 * s; M.R = 6 * s; M.H = 3.6 * s; M.cy = 1.8 * s;
  M.boxes = [[0, 1.8 * s, 0, 2.0 * s, 1.0 * s, 2.4 * s]];
  M.segBox = [0, 1.6 * s, 0, 1.7 * s, 0.9 * s, 1.4 * s];
}

// 3. 보행 요새: 육각 성채 몸 + 여섯 개의 높은 다리 + 성루 포탑 둘 + 지휘탑. 3단계: 다리를 접고 부양 추진기로 떠서 내려앉는다
function walker(M, s) {
  const t = tools(M, s), { m, gl, O, ell, B, C, T: Tp, L, R } = t;
  const body = (M.body = grp(M.root, 0, 11 * s, 0));
  if (O) { ell(body, 6.5, 2.6, 6.5, m.body, 0, 0, 0); ell(body, 4.2, 2.4, 4.2, m.trim, 0, 2.0, 0); }
  else {
    C(body, 6.8, 7.4, 2.6, m.body, 0, 0, 0, 0, 0, 0, 6); C(body, 5.4, 6.8, 1.4, m.trim, 0, 2.0, 0, 0, 0, 0, 6); C(body, 7.6, 7.6, 0.3, m.steel, 0, -1.3, 0, 0, 0, 0, 6);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); B(body, 0.2, 0.2, 5.2, gl, c * 7.0, 0.4, sn * 7.0, 0, HP - a + Math.PI / 6, 0); B(body, 1.0, 1.2, 0.6, m.dark, c * 5.2, 3.0, sn * 5.2, 0, -a, 0); }   // 성가퀴
  }
  // 지휘탑 (가운데) + 눈
  const tower = grp(body, 0, 2.7 * s, 0);
  Tp(tower, 3.2, 3.2, 2.2, 2.2, 3.4, m.dark, 0, 1.7, 0); B(tower, 2.6, 0.4, 0.2, gl, 0, 2.6, -1.25); C(tower, 0.12, 0.12, 3.0, m.steel, 0.8, 4.8, 0.5, 0, 0, 0, 5); t.Sp(tower, 0.2, gl, 0.8, 6.3, 0.5, 6);
  if (t.D && !O) { t.D.dome(tower, 1.7, 0.7, m.trim, 0, 3.4, 0); t.D.crest(tower, 2.0, 1.2, 0, 3.9, 0.9); }
  M.turret = tower; M.muzzle = grp(tower, 0, 2.6 * s, -2.0 * s);
  // 성루 포탑 둘 (부위): 왼쪽 미사일 · 오른쪽 곡사포
  const tl = grp(body, -4.2 * s, 2.8 * s, -1.6 * s), tr = grp(body, 4.2 * s, 2.8 * s, -1.6 * s);
  for (const [g, x] of [[tl, -1], [tr, 1]]) { C(g, 1.5, 1.7, 0.8, m.steel, 0, 0, 0, 0, 0, 0, t.seg(10)); Tp(g, 2.6, 2.8, 2.0, 2.0, 1.4, m.trim, 0, 1.0, 0); }
  for (let j = 0; j < 6; j++) C(tl, 0.22, 0.22, 0.24, gl, -0.7 + (j % 3) * 0.7, 1.2 + Math.floor(j / 3) * 0.5, -1.05, HP, 0, 0, 8);
  t.gex(tr, 0, 1.1, -0.8, 0.4, 4.2);
  M.spin.push({ obj: tl, sp: 0.25 }, { obj: tr, sp: -0.25 });
  part(M, "tl", "미사일 성루", tl, 2.0 * s, 0.09, ["barrage"], [0, 1.0 * s, 0]);
  part(M, "tr", "곡사 성루", tr, 2.0 * s, 0.09, ["rain", "lob"], [0, 1.0 * s, 0]);
  // 다리 여섯: 위로 꺾인 허벅지 → 아래로 곧은 정강이
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), sn = Math.sin(a);
    const hip = grp(body, c * 6.2 * s, -0.6 * s, sn * 6.2 * s); hip.rotation.y = -a;
    const leg = grp(hip, 0, 0, 0);
    t.Sp(leg, 1.0, m.steel, 0, 0, 0, 10);
    const th = st(grp(leg, 0, 0, 0)); th.rotation.z = -0.9;
    Tp(th, 1.2, 1.4, 0.9, 1.0, 5.6, m.body, 0, 2.6, 0); B(th, 0.24, 4.0, 1.0, m.trim, 0.6, 2.4, 0);
    const kn = st(grp(th, 0, 5.4 * s, 0)); kn.rotation.z = -1.99;   // 정강이: 무릎에서 바깥 아래로 (발이 땅에 닿게)
    t.Sp(kn, 0.75, m.dark, 0, 0, 0, 8);
    Tp(kn, 0.9, 1.0, 0.5, 0.6, 14.2, m.trim, 0, 7.1, 0); C(kn, 1.3, 1.6, 0.6, m.dark, 0, 14.0, 0, 0, 0, 0, 8);
    M.legs.push({ hip: leg, ph: i % 2 ? 0 : Math.PI, x: c > 0 ? 1 : -1 });
    if (t.D) { t.D.guard(body, 7.9, a - 0.3, a + 0.3, 2.8, 0, 0.1, 0, HP, 0, 0, null, 7.2); t.D.dome(kn, 1.7, 0.5, m.dark, 0, 14.3, 0, Math.PI, 0, 0, 10); }
    uf(M, leg, "rotation", "z", 1.25, 3);   // 3단계: 다리를 몸 쪽으로 접는다
  }
  // 아래 부양 추진기 (3단계에 내려온다)
  const thr = grp(body, 0, -0.4 * s, 0);
  for (let i = 0; i < 4; i++) { const a = i * HP + 0.78; L(thr, [[0.9, 0], [1.1, 0.9], [1.3, 1.4]], m.steel, Math.cos(a) * 3.4, -0.6, Math.sin(a) * 3.4, Math.PI, 0, 0, t.seg(10), true); C(thr, 1.05, 1.05, 0.1, gl, Math.cos(a) * 3.4, -2.0, Math.sin(a) * 3.4, 0, 0, 0, t.seg(10)); }
  uf(M, thr, "position", "y", -1.6 * s, 3);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; plate(M, body, 4.0 * s, 0.6 * s, 3.0 * s, Math.cos(a) * 3.8 * s, 2.9 * s, Math.sin(a) * 3.8 * s, 0, -a, 0.25); }
  weakPt(M, body, 1.3 * s, 0, -1.9 * s, 0, 2); weakPt(M, tower, 0.9 * s, 0, 3.8 * s, 0.9 * s, 3);
  M.actWeak.push({ wp: weakPt(M, tl, 0.6 * s, 0, 1.0 * s, 1.2 * s, 99), acts: ["barrage"] });   // 미사일을 쏘는 동안 성루 뒤 탄약고가 열린다
  M.top = 3.4 * s; M.decoP = tower; M.R = 10 * s; M.H = 17 * s; M.cy = 11 * s;
  M.boxes = [[0, 11 * s, 0, 6.0 * s, 1.8 * s, 6.0 * s]];
  M.hover = 9 * s;   // 3단계 부양 높이(다리를 접은 만큼 몸이 내려앉지 않게)
}

// 인간형 기갑 공통 (격투·저격·방패·변신 로봇): 골반 = 몸(출렁) · 허리 위 상체 = 포탑(겨냥해 돈다) · 어깨·팔꿈치 마디
function biped(M, s, o) {
  const t = tools(M, s), { m, gl, O, D, ell, hull, B, C, T: Tp, R, Pi } = t;
  const W = o.w || 1, LW = o.lw || 1, HY = o.hip || 6;
  const body = (M.body = grp(M.root, 0, HY * s, 0));
  hull(body, 2.8 * W, 1.2, 2.0, m.dark, 0, 0, 0); C(body, 0.6, 0.6, 3.6 * W, m.steel, 0, -0.1, 0, 0, 0, HP, t.seg(10));
  // 다리: 엉덩 → 허벅지 → 무릎 → 정강이 → 발
  for (const x of [-1, 1]) {
    const hip = grp(body, x * 1.7 * W * s, -0.3 * s, 0);
    const th = st(grp(hip, 0, 0, 0));
    hull(th, 1.3 * LW, HY * 0.5, 1.5 * LW, m.body, 0, -HY * 0.24, 0);
    if (!O) { B(th, 0.2, HY * 0.36, 1.1 * LW, m.trim, x * 0.72 * LW, -HY * 0.24, 0); Pi(th, [x * -0.5, -0.4, 0.6], [x * -0.4, -HY * 0.42, 0.5], 0.14, m.steel, m.lite); }
    t.Sp(th, 0.62 * LW, m.steel, 0, -HY * 0.5, 0, 10);
    const sh = st(grp(th, 0, -HY * 0.5 * s, 0)); sh.rotation.x = 0.12;
    Tp(sh, 1.0 * LW, 1.2 * LW, 1.3 * LW, 1.6 * LW, HY * 0.46, m.trim, 0, -HY * 0.23, 0.1);
    B(sh, 0.9 * LW, HY * 0.3, 0.3, m.body, 0, -HY * 0.2, -0.75 * LW);   // 정강이 장갑
    const ft = st(grp(sh, 0, -HY * 0.47 * s, 0)); ft.rotation.x = -0.12;
    Tp(ft, 1.7 * LW, 2.8 * LW, 1.3 * LW, 2.0 * LW, 0.6, m.dark, 0, 0, -0.3);
    M.legs.push({ hip, ph: x > 0 ? 0 : Math.PI, x });
  }
  // 상체 (포탑)
  const tor = (M.turret = grp(body, 0, 0.7 * s, 0));
  const TH = o.torso || 4.2;
  if (O) { ell(tor, 2.0 * W, TH * 0.55, 1.5, m.body, 0, TH * 0.5, 0); ell(tor, 1.5 * W, TH * 0.3, 1.2, m.trim, 0, TH * 0.75, -0.4); }
  else {
    Tp(tor, 2.6 * W, 1.8, 4.0 * W, 2.4, TH * 0.75, m.body, 0, TH * 0.38, 0, 0, 0, 0, -0.1);
    B(tor, 3.4 * W, TH * 0.32, 2.6, m.trim, 0, TH * 0.82, 0.1); B(tor, 1.4, 0.6, 0.3, gl, 0, TH * 0.5, -1.25);   // 가슴 반응로 창
    t.riv(tor, [-1.5 * W, TH * 0.98, -1.2], [1.5 * W, TH * 0.98, -1.2], 7);
  }
  // 머리
  const hd = grp(tor, 0, TH * s, -0.2 * s);
  if (O) { ell(hd, 0.8, 0.7, 0.9, m.trim, 0, 0.6, 0); t.Sp(hd, 0.22, gl, 0, 0.6, -0.75, 8); }
  else { Tp(hd, 1.2, 1.4, 0.9, 1.1, 1.0, m.trim, 0, 0.5, 0, 0, 0, 0, 0.15); B(hd, 1.0, 0.18, 0.1, gl, 0, 0.55, -0.72); }
  // 어깨·팔: o.arm(x, sh, el, t) 가 손에 무엇을 붙일지 정한다
  const arms = [];
  for (const x of [-1, 1]) {
    const sh = grp(tor, x * (2.2 * W + 0.4) * s, TH * 0.82 * s, 0);
    t.Sp(sh, 0.8 * (o.sw || 1), m.steel, 0, 0, 0, 10);
    hull(sh, 1.6 * (o.sw || 1), 1.3 * (o.sw || 1), 2.0 * (o.sw || 1), m.trim, x * 0.4, 0.3, 0);   // 어깨 장갑
    const up = st(grp(sh, 0, 0, 0));
    hull(up, 0.9 * (o.aw || 1), 2.6, 1.0 * (o.aw || 1), m.body, x * 0.1, -1.4, 0);
    const el = grp(sh, x * 0.1 * s, -2.8 * s, 0); el.rotation.x = -0.4;
    t.Sp(el, 0.5 * (o.aw || 1), m.steel, 0, 0, 0, 8);
    const fa = st(grp(el, 0, 0, 0));
    hull(fa, 1.0 * (o.aw || 1), 2.4, 1.1 * (o.aw || 1), m.trim, 0, -1.3, 0);
    arms.push({ x, sh, el });
    if (D) {   // 어깨 옆 치마 장갑(바깥으로 벌어진 곡면) + 위팔·팔뚝 덧장갑
      const sw = o.sw || 1, aw = o.aw || 1;
      D.guard(sh, 1.18 * sw, x > 0 ? -0.95 : Math.PI - 0.6, x > 0 ? 0.6 : Math.PI + 0.95, 2.15 * sw, x * 0.2, 0.2, 0, 0, 0, 0, null, 1.24 * sw);
      if (!O) { D.shell(up, 1.15 * aw, 2.0, 1.3 * aw, m.body, x * 0.32, -1.3, 0, 0, 0, 0, 2.6); D.shell(fa, 1.25 * aw, 1.9, 1.4 * aw, m.trim, x * 0.22, -1.2, 0, 0, 0, 0, 2.6); }
    }
  }
  if (D) {
    const LWk = LW;
    // 가슴 위 둥근 흉갑 둘 + 등 동력 혹 + 목 깃 + 투구
    if (!O) {
      for (const x of [-1, 1]) D.shell(tor, 1.9 * W, TH * 0.34, 1.7, m.body, x * 0.95 * W, TH * 0.86, -0.62, 0.12, 0, 0, 2.8);
      D.shell(tor, 2.7 * W, TH * 0.62, 1.7, m.dark, 0, TH * 0.6, 0.95, 0, 0, 0, 2.6);
      D.arch(tor, 1.15, 0.2, 0.25, Math.PI - 0.25, 1.5, m.steel, 0, TH * 0.9, 0.1, 0, 0, 0, 1.15, 8);
      D.shell(hd, 1.5, 1.05, 1.5, m.trim, 0, 0.72, 0.22, 0, 0, 0, 2.3);
      if (D.fac === "machine") D.crest(hd, 1.5, 0.8, 0, 1.05, 0.25);
    } else { D.crest(tor, 2.6, 1.7, 0, TH * 0.9, 1.0, 0.5, 0, 0); for (const x of [-1, 1]) D.tube(tor, [[x * 1.2 * W, TH * 0.8, 0.8], [x * 2.0 * W, TH * 0.7, 2.2], [x * 2.2 * W, TH * 0.3, 3.6]], 0.22, 0.04, m.trim); }
    // 다리: 허벅지 앞 둥근 장갑 · 무릎 덮개 · 종아리
    for (const L of M.legs) {
      const th = L.hip.children.find((c) => c.isGroup), sh = th && th.children.find((c) => c.isGroup);
      if (!th || !sh || O) continue;
      D.shell(th, 1.55 * LWk, HY * 0.44, 1.2, m.body, L.x * 0.12, -HY * 0.24, -0.55 * LWk, 0, 0, 0, 2.7);
      D.shell(sh, 1.15 * LWk, 1.1, 0.9, m.steel, 0, 0.05, -0.78 * LWk, 0, 0, 0, 2.4);
      D.shell(sh, 1.2 * LWk, HY * 0.34, 1.1, m.dark, 0, -HY * 0.2, 0.72 * LWk, 0, 0, 0, 2.6);
    }
  }
  return { t, body, tor, hd, arms, TH };
}
// 팔·다리 생동감: 걸음에 맞춰 팔을 흔들고, 패턴마다 자세를 잡는다 (pose(arm, act) → [어깨 x 회전, 팔꿈치 x 회전] 또는 null)
function armTick(M, arms, pose) {
  const prev = M.tick;
  M.tick = (dt, T) => {
    if (prev) prev(dt, T);
    const act = T && T.b.act ? T.b.act.k : null, g = T ? T.gait : 0, k = Math.min(1, dt * 4);
    for (const A of arms) {
      const p = pose && pose(A, act, T);
      const ws = p ? p[0] : Math.sin(g + (A.x > 0 ? Math.PI : 0)) * 0.3, we = p ? p[1] : -0.4;
      A.sh.rotation.x += (ws - A.sh.rotation.x) * k; A.el.rotation.x += (we - A.el.rotation.x) * k;
    }
  };
}

// 4. 격투 기갑: 큰 어깨·주먹, 짧고 굵은 다리. 주먹(부위)이 잡기·내려찍기를 맡는다. 3단계: 어깨 장갑을 벗고 등 추진기를 편다
function brawler(M, s) {
  const B0 = biped(M, s, { w: 1.25, lw: 1.35, hip: 5.2, torso: 4.6, sw: 1.6, aw: 1.4 }), { t, tor, arms, TH } = B0, { m, gl, O, ell, B, C, L } = t;
  M.muzzle = grp(tor, 0, TH * 0.75 * s, -1.6 * s);   // 가슴 기관포
  for (const A of arms) {
    const fist = grp(A.el, 0, -2.8 * s, 0);
    if (O) ell(fist, 1.3, 1.3, 1.4, m.dark, 0, -0.5, 0); else { B(fist, 2.2, 2.0, 2.2, m.dark, 0, -0.6, 0); for (let i = 0; i < 4; i++) B(fist, 0.42, 0.5, 0.6, m.steel, -0.75 + i * 0.5, -0.4, -1.2); B(fist, 2.3, 0.2, 0.2, gl, 0, 0.3, -1.12); }
    part(M, A.x < 0 ? "fistL" : "fistR", A.x < 0 ? "왼 주먹" : "오른 주먹", fist, 1.7 * s, 0.08, A.x < 0 ? ["grab"] : ["slam"], [0, -0.6 * s, 0]);
  }
  const jets = grp(tor, 0, TH * 0.6 * s, 1.2 * s); jets.rotation.x = 0.9;
  for (const x of [-1, 1]) { L(jets, [[0.5, 0], [0.7, 1.4], [0.6, 1.8]], m.steel, x * 1.0, 0, 0, Math.PI, 0, 0, t.seg(10), true); C(jets, 0.55, 0.55, 0.1, gl, x * 1.0, -1.85, 0, 0, 0, 0, t.seg(10)); }
  uf(M, jets, "rotation", "x", 0, 3);
  plate(M, arms[0].sh, 2.0 * s, 0.5 * s, 2.4 * s, -0.4 * s, 1.1 * s, 0, 0, 0, 0.3); plate(M, arms[1].sh, 2.0 * s, 0.5 * s, 2.4 * s, 0.4 * s, 1.1 * s, 0, 0, 0, -0.3);
  plate(M, tor, 3.0 * s, 1.8 * s, 0.5 * s, 0, TH * 0.5 * s, -1.4 * s);
  weakPt(M, tor, 0.8 * s, 0, TH * 0.5 * s, -1.3 * s, 2); weakPt(M, tor, 0.7 * s, 0, TH * 0.75 * s, 1.4 * s, 3);
  armTick(M, arms, (A, act) => act === "grab" ? [-1.5, -0.1] : act === "slam" ? [-2.6, -0.3] : act === "charge" ? [-1.2, -0.9] : null);
  M.decoP = tor; M.top = TH * 1.0 * s; M.R = 6.5 * s; M.H = 11.5 * s; M.cy = 7.4 * s;
  M.boxes = [[0, 8.0 * s, 0, 3.0 * s, 2.6 * s, 1.6 * s]];
}

// 5. 저격 기갑: 가늘고 큰 키, 오른 어깨에 긴 레일포(부위), 왼 어깨 미사일 포드. 2단계: 무릎을 꿇고 받침 다리를 편다(조준 자세)
function sniper(M, s) {
  const B0 = biped(M, s, { w: 0.85, lw: 0.85, hip: 7.2, torso: 3.8, sw: 0.9, aw: 0.75 }), { t, tor, hd, arms, TH, body } = B0, { m, gl, O, B, C, L, R } = t;
  const rail = grp(tor, 2.4 * s, TH * 1.05 * s, 0.4 * s);
  B(rail, 1.2, 1.2, 3.0, m.dark, 0, 0, 0.8); B(rail, 0.6, 0.6, 12.5, m.trim, -0.32, 0, -5.2); B(rail, 0.6, 0.6, 12.5, m.trim, 0.32, 0, -5.2);   // 두 갈래 레일
  for (let i = 0; i < 6; i++) B(rail, 1.3, 0.24, 0.3, gl, 0, 0, -1.2 - i * 1.8);   // 가속 고리
  B(rail, 0.2, 0.2, 11, gl, 0, 0, -5.4);
  M.railTip = grp(rail, 0, 0, -11.6 * s);
  part(M, "rail", "레일포", rail, 1.6 * s, 0.1, ["rail"], [0, 0, -3 * s]);
  const pod = grp(tor, -2.5 * s, TH * 1.0 * s, 0.4 * s);
  B(pod, 1.6, 1.4, 2.0, m.dark, 0, 0, 0); for (let j = 0; j < 4; j++) C(pod, 0.22, 0.22, 0.2, gl, -0.35 + (j % 2) * 0.7, -0.3 + Math.floor(j / 2) * 0.6, -1.02, HP, 0, 0, 8);
  part(M, "pod", "미사일 포드", pod, 1.3 * s, 0.07, ["barrage"]);
  // 눈: 긴 조준경
  if (!O) { C(hd, 0.25, 0.25, 1.4, m.steel, 0.5, 0.6, -0.7, HP, 0, 0, 8); C(hd, 0.18, 0.18, 0.06, gl, 0.5, 0.6, -1.42, HP, 0, 0, 8); }
  M.muzzle = grp(hd, 0, 0.5 * s, -1.2 * s);
  // 받침 다리 (2단계에 뒤로 내린다) + 몸이 낮아진다(무릎 꿇기)
  const brace = grp(body, 0, 0, 1.2 * s); brace.rotation.x = -1.3;
  for (const x of [-1, 1]) { R(brace, [x * 1.2, 0, 0], [x * 1.8, -6.0, 1.0], 0.2, m.steel, 6); B(brace, 0.9, 0.3, 1.4, m.dark, x * 1.8, -6.1, 1.0); }
  uf(M, brace, "rotation", "x", -0.25, 2);
  M.actWeak.push({ wp: weakPt(M, rail, 0.7 * s, 0, 0.9 * s, 1.6 * s, 99), acts: ["rail"] });   // 레일포 충전 중: 축전기가 열린다
  plate(M, tor, 2.6 * s, 1.4 * s, 0.4 * s, 0, TH * 0.45 * s, -1.25 * s);
  weakPt(M, tor, 0.65 * s, 0, TH * 0.55 * s, 1.3 * s, 2); weakPt(M, hd, 0.45 * s, 0, 1.2 * s, 0.3 * s, 3);
  armTick(M, arms, (A, act) => act === "rail" ? (A.x > 0 ? [-1.2, -0.6] : [-0.8, -1.0]) : null);
  M.decoP = tor; M.top = TH * s; M.R = 7 * s; M.H = 13 * s; M.cy = 9 * s;
  M.boxes = [[0, 9.2 * s, 0, 2.2 * s, 2.2 * s, 1.3 * s]];
}

// 6. 방패 기사: 왼팔에 탑 방패(부위 — 방패벽), 오른팔에 긴 창(돌진). 투구 깃. 3단계: 방패를 던지고 두 손으로 창을 쥔다(빨라진다)
function knight(M, s) {
  const B0 = biped(M, s, { w: 1.05, lw: 1.1, hip: 6.4, torso: 4.4, sw: 1.2, aw: 1.0 }), { t, tor, hd, arms, TH } = B0, { m, gl, O, ell, B, C, P, L } = t;
  // 방패
  const sh = grp(arms[0].el, -0.8 * s, -1.6 * s, -1.0 * s); sh.rotation.x = 1.7;   // 기본 자세(팔꿈치를 굽힘)에서 방패면이 앞을 보게
  if (O) { ell(sh, 0.5, 4.2, 2.4, m.trim, 0, 0, 0); ell(sh, 0.3, 2.6, 1.4, gl, -0.3, 0, 0); }
  else { P(sh, [[-2.2, 4.2], [2.2, 4.2], [2.4, 0], [0, -5.0], [-2.4, 0]], 0.6, m.trim, 0, 0, 0, 0, HP, 0, 0.12); B(sh, 0.5, 6.0, 0.24, gl, -0.36, -0.2, 0); B(sh, 0.5, 0.24, 3.4, gl, -0.36, 1.6, 0); B(sh, 0.7, 1.2, 1.2, m.steel, 0.4, 0, 0); }
  part(M, "shield", "탑 방패", sh, 2.6 * s, 0.12, ["wall"], [0, 0, 0]);
  M.shieldObj = sh;
  // 창
  const ln = grp(arms[1].el, 0, -2.8 * s, 0);   // 창: 팔뚝 방향(아래)으로 — 팔을 앞으로 들면 창끝이 앞을 본다
  L(ln, [[0.3, -3.0], [0.34, 0], [0.8, 1.0], [0.9, 1.4], [0.5, 1.6], [0.25, 9.0], [0.01, 11.0]], m.steel, 0, 0, 0, -HP, 0, 0, t.seg(10)); C(ln, 0.36, 0.36, 2.6, gl, 0, -6.0, 0, 0, 0, 0, 8);
  part(M, "lance", "창", ln, 1.2 * s, 0.07, ["charge", "grab"], [0, -7 * s, 0]);
  // 투구 깃
  if (!O) { P(hd, [[0.6, 0.9], [-0.4, 0.9], [-1.6, 2.6], [1.4, 1.4]], 0.18, gl, 0, 0.3, 0, 0, 0, 0, 0.04); B(hd, 1.3, 0.1, 0.1, m.hz, 0, 0.95, -0.7); }
  else t.Sp(hd, 0.4, gl, 0, 1.4, 0.2, 8);
  M.muzzle = grp(hd, 0, 0.5 * s, -1.3 * s);
  plate(M, tor, 3.4 * s, 1.6 * s, 0.5 * s, 0, TH * 0.5 * s, -1.35 * s); plate(M, arms[1].sh, 1.8 * s, 0.5 * s, 2.2 * s, 0.4 * s, 1.0 * s, 0, 0, 0, -0.3);
  weakPt(M, tor, 0.75 * s, 0, TH * 0.6 * s, 1.35 * s, 2); weakPt(M, hd, 0.5 * s, 0, 1.3 * s, 0, 3);
  armTick(M, arms, (A, act, T) => A.x < 0 ? (act === "wall" ? [-1.4, -0.2] : T && T.ph === 3 ? [-1.0, -1.3] : [-0.5, -1.2]) : act === "charge" || act === "grab" ? [-1.6, 0] : T && T.ph === 3 ? [-1.0, -1.0] : null);
  M.decoP = tor; M.top = TH * s; M.R = 6.8 * s; M.H = 12.5 * s; M.cy = 8.6 * s;
  M.boxes = [[0, 9.0 * s, 0, 2.4 * s, 2.4 * s, 1.4 * s]];
}

// 7. 사냥개 기갑: 네 다리 · 긴 주둥이(턱 — 잡기) · 등 미사일 포드. 2단계: 턱이 벌어져 목구멍 코어가 드러난다
function hound(M, s) {
  const t = tools(M, s), { m, gl, O, ell, hull, B, C, T: Tp, Pi } = t;
  const body = (M.body = grp(M.root, 0, 4.4 * s, 0));
  if (O) { ell(body, 1.9, 1.5, 4.2, m.body, 0, 0, 0); ell(body, 1.4, 1.0, 2.2, m.trim, 0, 0.9, 1.0); }
  else { Tp(body, 3.0, 7.6, 2.4, 6.6, 2.4, m.body, 0, 0, 0, 0, 0, 0, 0.2); B(body, 2.0, 0.3, 5.6, m.trim, 0, 1.3, 0.3); for (let i = 0; i < 5; i++) B(body, 2.6, 0.12, 0.3, m.dark, 0, 1.25, -1.6 + i * 0.9); t.riv(body, [-1.1, 1.3, -2.6], [-1.1, 1.3, 3], 8); }
  // 목·머리
  const neck = (M.turret = grp(body, 0, 0.8 * s, -3.6 * s)); neck.rotation.x = -0.15;
  hull(neck, 1.6, 1.6, 2.2, m.dark, 0, 0.3, -0.6);
  const hd = grp(neck, 0, 0.8 * s, -2.0 * s);
  if (O) ell(hd, 0.9, 0.8, 1.9, m.trim, 0, 0, -1.0); else { Tp(hd, 1.8, 3.6, 1.0, 2.8, 1.2, m.trim, 0, 0.1, -1.2, 0, 0, 0, -0.3); for (const x of [-1, 1]) { B(hd, 0.36, 0.14, 0.6, gl, x * 0.56, 0.42, -1.9); B(hd, 0.3, 1.0, 0.5, m.steel, x * 0.8, 0.9, -0.2, -0.3); } }
  const jaw = grp(hd, 0, -0.5 * s, -0.4 * s);
  if (O) ell(jaw, 0.7, 0.35, 1.6, m.dark, 0, 0, -1.2); else { Tp(jaw, 1.4, 3.0, 0.9, 2.6, 0.5, m.dark, 0, 0, -1.4); for (let i = 0; i < 4; i++) for (const x of [-1, 1]) B(jaw, 0.12, 0.3, 0.12, m.lite, x * 0.5, 0.36, -0.6 - i * 0.6); }
  uf(M, jaw, "rotation", "x", 0.55, 2);
  part(M, "jaw", "강철 턱", jaw, 1.3 * s, 0.08, ["grab"], [0, 0, -1.3 * s]);
  M.muzzle = grp(hd, 0, 0.1 * s, -3.0 * s);
  const pod = grp(body, 0, 1.6 * s, 0.6 * s);
  C(pod, 1.0, 1.1, 0.5, m.steel, 0, 0, 0, 0, 0, 0, t.seg(10)); B(pod, 2.4, 1.2, 2.0, m.dark, 0, 0.8, 0, -0.2); for (let j = 0; j < 6; j++) C(pod, 0.2, 0.2, 0.2, gl, -0.7 + (j % 3) * 0.7, 0.6 + Math.floor(j / 3) * 0.5, -1.0, HP - 0.2, 0, 0, 8);
  M.spin.push({ obj: pod, sp: 0.4 });
  part(M, "pod", "등 미사일 포드", pod, 1.6 * s, 0.08, ["barrage", "mines"], [0, 0.8 * s, 0]);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const hip = grp(body, x * 1.5 * s, -0.4 * s, z * 2.6 * s);
    t.Sp(hip, 0.7, m.steel, 0, 0, 0, 8);
    const up = st(grp(hip, 0, 0, 0)); up.rotation.x = z * 0.35;
    hull(up, 0.8, 2.6, 1.1, m.body, 0, -1.2, 0);
    const lo = st(grp(up, 0, -2.4 * s, 0)); lo.rotation.x = -z * 0.75;
    t.Sp(lo, 0.45, m.dark, 0, 0, 0, 8); Tp(lo, 0.5, 0.6, 0.7, 0.9, 2.2, m.trim, 0, -1.1, 0); B(lo, 1.0, 0.35, 1.4, m.dark, 0, -2.2, -0.2);
    if (!O && !t.lo) Pi(up, [0, -0.2, -0.5 * z], [0, -2.2, -0.4 * z], 0.1, m.steel, m.lite);
    M.legs.push({ hip, ph: x * z > 0 ? 0 : Math.PI, x });
    if (t.D && !O) { t.D.shell(hip, 1.3, 2.4, 2.4, m.body, x * 0.45, -0.25, 0, 0, 0, 0, 2.5); t.D.shell(lo, 0.8, 1.5, 1.2, m.trim, 0, -0.9, z * 0.35, 0, 0, 0, 2.5); }
  }
  const tail = grp(body, 0, 0.6 * s, 3.8 * s); tail.rotation.x = 0.7; Tp(tail, 0.4, 0.4, 0.15, 0.15, 2.4, m.trim, 0, 1.2, 0);
  if (t.D) { const D = t.D; D.tube(tail, [[0, 2.2, 0], [0, 3.2, 0.5], [0, 3.6, 1.5]], 0.14, 0.03, m.trim); if (O) D.crest(body, 4.4, 1.4, 0, 1.3, 0.2); else { D.guard(neck, 1.15, 0.35, Math.PI - 0.35, 2.4, 0, 0.25, -0.5); D.crest(neck, 1.8, 0.8, 0, 1.4, -0.4); for (const x of [-1, 1]) D.blade(hd, [[-0.5, 0], [0.4, 0], [0.9, 1.1], [0.2, 0.6]], 0.14, m.trim, x * 0.75, 0.7, 0.1, 0, 0, x * -0.25); } }
  plate(M, body, 2.8 * s, 0.4 * s, 2.4 * s, 0, 1.4 * s, -1.6 * s); plate(M, body, 0.4 * s, 1.6 * s, 3.4 * s, -1.6 * s, 0, 0.6 * s); plate(M, body, 0.4 * s, 1.6 * s, 3.4 * s, 1.6 * s, 0, 0.6 * s);
  weakPt(M, hd, 0.45 * s, 0, -0.2 * s, -0.8 * s, 2); weakPt(M, body, 0.7 * s, 0, 1.3 * s, 2.6 * s, 3);
  M.decoP = body; M.top = 1.3 * s; M.R = 6 * s; M.H = 7 * s; M.cy = 4.4 * s;
  M.boxes = [[0, 4.4 * s, 0, 1.6 * s, 1.3 * s, 3.8 * s]];
}

// 8. 포격 삼각대: 높은 세 다리 위의 둥근 몸 · 아래 큰 곡사포(부위) · 앞 조준 눈(부위 — 레일 저격). 2단계: 다리를 펴 더 높이 선다
function tripod(M, s) {
  const t = tools(M, s), { m, gl, O, ell, B, C, T: Tp, L, R } = t;
  const body = (M.body = grp(M.root, 0, 14 * s, 0));
  if (O) { ell(body, 3.4, 2.2, 3.4, m.body, 0, 0, 0); ell(body, 2.2, 1.2, 2.2, m.trim, 0, 1.6, 0); }
  else { L(body, [[0.5, -2.2], [2.6, -1.6], [3.6, -0.4], [3.6, 0.6], [2.8, 1.8], [1.0, 2.4], [0.01, 2.5]], m.body, 0, 0, 0, 0, 0, 0, t.seg(14), true); C(body, 3.7, 3.7, 0.3, m.steel, 0, 0.1, 0, 0, 0, 0, t.seg(14)); for (let i = 0; i < 8; i++) { const a = i * 0.785; B(body, 0.3, 0.2, 0.6, gl, Math.cos(a) * 3.66, 0.4, Math.sin(a) * 3.66, 0, -a, 0); } }
  const eye = (M.turret = grp(body, 0, 0.4 * s, 0));
  B(eye, 2.0, 1.2, 1.6, m.dark, 0, 0, -3.2); C(eye, 0.6, 0.6, 0.5, m.steel, 0, 0, -4.1, HP, 0, 0, t.seg(12)); C(eye, 0.46, 0.46, 0.1, gl, 0, 0, -4.4, HP, 0, 0, t.seg(12));
  M.railTip = grp(eye, 0, 0, -4.6 * s); M.muzzle = M.railTip;
  part(M, "eye", "조준 눈", eye, 1.4 * s, 0.07, ["rail"], [0, 0, -3.6 * s]);
  const how = grp(body, 0, -2.0 * s, 0);
  C(how, 1.4, 1.6, 0.8, m.steel, 0, 0, 0, 0, 0, 0, t.seg(12)); B(how, 2.4, 1.8, 2.6, m.trim, 0, -1.0, 0.2);
  const brl = st(grp(how, 0, -1.2 * s, -0.6 * s)); brl.rotation.x = 0.6; t.gex(brl, 0, 0, 0, 0.55, 6.0);
  M.spin.push({ obj: how, sp: 0.3 });
  part(M, "how", "곡사포", how, 1.9 * s, 0.1, ["lob", "rain"], [0, -1.0 * s, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2, c = Math.cos(a), sn = Math.sin(a);
    const hip = grp(body, c * 3.0 * s, -0.8 * s, sn * 3.0 * s); hip.rotation.y = -a;
    const leg = grp(hip, 0, 0, 0); t.Sp(leg, 0.8, m.steel, 0, 0, 0, 8);
    const th = st(grp(leg, 0, 0, 0)); th.rotation.z = -0.7;
    Tp(th, 0.9, 1.0, 0.6, 0.7, 6.2, m.trim, 0, 3.0, 0);
    const kn = st(grp(th, 0, 6.0 * s, 0)); kn.rotation.z = -2.09;   // 정강이: 바깥 아래로 길게 (발이 땅에 닿게)
    t.Sp(kn, 0.6, m.dark, 0, 0, 0, 8); Tp(kn, 0.7, 0.8, 0.35, 0.4, 18.9, m.body, 0, 9.45, 0); C(kn, 1.0, 1.4, 0.5, m.dark, 0, 18.7, 0, 0, 0, 0, 8);
    M.legs.push({ hip: leg, ph: (i / 3) * Math.PI * 2, x: c > 0 ? 1 : -1 });
    if (t.D) { t.D.guard(body, 4.0, a - 0.42, a + 0.42, 2.2, 0, -0.5, 0, HP, 0, 0, null, 3.3); t.D.dome(kn, 1.5, 0.5, m.dark, 0, 19.0, 0, Math.PI, 0, 0, 10); }
  }
  uf(M, body, "position", "y", 18 * s, 2);   // 2단계: 더 높이 선다
  plate(M, body, 3.0 * s, 0.5 * s, 3.0 * s, 0, 2.1 * s, 0); plate(M, body, 2.6 * s, 1.2 * s, 0.4 * s, 0, 0.3 * s, 3.4 * s);
  weakPt(M, body, 1.0 * s, 0, -1.6 * s, 2.2 * s, 2); weakPt(M, body, 0.9 * s, 0, 2.4 * s, 0, 3);
  M.decoP = body; M.top = 2.4 * s; M.R = 9 * s; M.H = 17 * s; M.cy = 14 * s;
  M.boxes = [[0, 14 * s, 0, 3.4 * s, 2.2 * s, 3.4 * s]];
}

// 9. 전갈 기갑: 낮은 몸 · 여섯 다리 · 두 집게(잡기) · 몸 위로 휘어 오는 마디 꼬리 끝 포(꼬리 광선). 2단계: 꼬리를 더 높이 세운다
function scorpion(M, s) {
  const t = tools(M, s), { m, gl, O, ell, hull, B, C, T: Tp } = t;
  const body = (M.body = grp(M.root, 0, 2.6 * s, 0));
  if (O) { ell(body, 2.6, 1.2, 3.6, m.body, 0, 0, 0); for (let i = 0; i < 4; i++) ell(body, 2.2 - i * 0.2, 0.5, 0.7, m.trim, 0, 0.9, -1.8 + i * 1.2); }
  else { Tp(body, 5.0, 7.2, 4.0, 6.0, 1.8, m.body, 0, 0, 0); for (let i = 0; i < 5; i++) B(body, 4.2 - i * 0.2, 0.3, 1.0, i % 2 ? m.trim : m.dark, 0, 1.0, -2.4 + i * 1.2); t.riv(body, [-2.2, 1.0, -3], [-2.2, 1.0, 3], 8, "+x"); }
  const hd = (M.turret = grp(body, 0, 0.3 * s, -3.6 * s));
  hull(hd, 2.6, 1.2, 1.8, m.dark, 0, 0, -0.4); for (const x of [-0.5, 0.5]) t.Sp(hd, 0.22, gl, x, 0.4, -1.3, 8);
  M.muzzle = grp(hd, 0, 0.3 * s, -1.6 * s);
  if (t.D) { const D = t.D; if (O) { for (const x of [-1, 1]) D.tube(body, [[x * 1.6, 0.7, -3.0], [x * 2.75, 0.5, -0.4], [x * 1.9, 0.6, 3.0]], 0.2, 0.08, gl); D.crest(body, 3.6, 0.9, 0, 1.15, 0.3); } else for (const x of [-1, 1]) D.guard(body, 1.7, x > 0 ? -0.7 : Math.PI - 0.95, x > 0 ? 0.95 : Math.PI + 0.7, 5.4, x * 1.75, -0.2, 0.2); }
  // 집게
  const claws = [];
  for (const x of [-1, 1]) {
    const arm = grp(body, x * 2.4 * s, 0.1 * s, -3.0 * s); arm.rotation.y = x * 0.5;
    hull(arm, 0.8, 0.8, 2.8, m.trim, 0, 0, -1.4);
    const cl = grp(arm, 0, 0, -3.0 * s);
    hull(cl, 1.8, 1.2, 2.4, m.dark, 0, 0, -1.0);
    const pin = grp(cl, x * -0.6 * s, 0, -2.0 * s); Tp(pin, 0.5, 0.6, 0.15, 0.2, 2.4, m.steel, 0, 0, -1.0, -HP, 0, 0); Tp(cl, 0.5, 0.6, 0.15, 0.2, 2.4, m.steel, x * 0.5, 0, -3.0, -HP, 0, 0);
    claws.push({ arm, pin, x });
    part(M, x < 0 ? "clawL" : "clawR", x < 0 ? "왼 집게" : "오른 집게", cl, 1.6 * s, 0.07, ["grab"], [0, 0, -1.2 * s]);
  }
  // 다리 여섯
  for (let i = 0; i < 3; i++) for (const x of [-1, 1]) {
    const hip = grp(body, x * 2.4 * s, -0.2 * s, (-1.2 + i * 1.6) * s);
    const up = st(grp(hip, 0, 0, 0)); up.rotation.z = x * -1.0;
    Tp(up, 0.5, 0.5, 0.3, 0.3, 2.8, m.trim, 0, 1.3, 0);
    const lo = st(grp(up, 0, 2.7 * s, 0)); lo.rotation.z = x * -1.9;
    Tp(lo, 0.35, 0.35, 0.12, 0.12, 3.4, m.dark, 0, 1.6, 0);
    M.legs.push({ hip, ph: (i + (x > 0 ? 1 : 0)) % 2 ? 0 : Math.PI, x });
  }
  // 꼬리: 마디 다섯 (마디마다 앞으로 휜다)
  let p = grp(body, 0, 0.6 * s, 3.4 * s), first = p; p.rotation.x = -0.9;
  const tailSegs = [p];
  for (let i = 0; i < 5; i++) {
    if (O) ell(p, 0.8 - i * 0.08, 0.8 - i * 0.08, 1.0, i % 2 ? m.body : m.trim, 0, 0.9, 0); else { hull(p, 1.4 - i * 0.14, 1.8, 1.3 - i * 0.12, i % 2 ? m.body : m.trim, 0, 0.9, 0); B(p, 0.3, 0.14, 1.0, gl, 0, 0.9, 0.62 - i * 0.05); }
    if (t.D && !O) t.D.guard(p, 0.95 - i * 0.08, 0.3, Math.PI - 0.3, 1.5, 0, 0.9, 0.05, HP, Math.PI, 0);
    const q = st(grp(p, 0, 1.8 * s, 0)); q.rotation.x = -0.42; p = q; tailSegs.push(q);
  }
  const sting = grp(p, 0, 0.4 * s, 0);
  hull(sting, 1.3, 1.3, 1.6, m.dark, 0, 0.4, 0); t.gex(sting, 0, 0.4, -0.6, 0.3, 2.4);
  M.tailTip = grp(sting, 0, 0.4 * s, -3.0 * s);
  part(M, "sting", "꼬리포", sting, 1.4 * s, 0.09, ["tail", "lob"], [0, 0.4 * s, 0]);
  uf(M, first, "rotation", "x", -0.45, 2);
  const prev = M.tick;
  M.tick = (dt, T) => { if (prev) prev(dt, T); const act = T && T.b.act ? T.b.act.k : null; for (const c of claws) { const want = act === "grab" ? (T.b.act.t > 1.0 ? 0.0 : -0.5) : -0.15 + Math.sin(T.t * 1.3 + c.x) * 0.08; c.pin.rotation.y += (c.x * want - c.pin.rotation.y) * Math.min(1, dt * 6); c.arm.rotation.y += ((act === "grab" ? c.x * 0.15 : c.x * 0.5) - c.arm.rotation.y) * Math.min(1, dt * 3); } };
  plate(M, body, 4.4 * s, 0.4 * s, 2.6 * s, 0, 1.3 * s, -1.0 * s); plate(M, body, 4.0 * s, 0.4 * s, 2.0 * s, 0, 1.3 * s, 1.6 * s);
  weakPt(M, body, 0.8 * s, 0, 1.4 * s, 0.4 * s, 2); weakPt(M, hd, 0.5 * s, 0, 0.8 * s, -0.2 * s, 3);
  M.decoP = body; M.top = 1.2 * s; M.R = 7.5 * s; M.H = 9 * s; M.cy = 2.8 * s;
  M.boxes = [[0, 2.6 * s, 0, 2.5 * s, 1.0 * s, 3.6 * s]];
}

// ════════ 함선(떠 있음) ════════

// 10. 자이로 링: 가운데 핵 + 서로 다른 축으로 도는 고리 셋. 바깥 고리의 방사기 셋(부위 — 고리 칼날). 2단계: 고리가 기울어 자이로가 된다
function gyro(M, s) {
  const t = tools(M, s), { m, gl, O, ell, B, C, L } = t;
  const body = (M.body = grp(M.root, 0, 0, 0));
  if (O) { ell(body, 2.8, 2.8, 2.8, m.body, 0, 0, 0); ell(body, 1.6, 1.6, 1.6, gl, 0, 0, 0); }
  else { t.Sp(body, 2.6, m.body, 0, 0, 0, t.seg(16)); C(body, 2.75, 2.75, 0.8, m.steel, 0, 0, 0, 0, 0, 0, t.seg(16)); C(body, 2.8, 2.8, 0.2, gl, 0, 0, 0, 0, 0, 0, t.seg(16)); for (const y of [-1, 1]) L(body, [[1.2, 0], [0.9, 0.9], [0.01, 1.2]], m.trim, 0, y * 2.3, 0, y > 0 ? 0 : Math.PI, 0, 0, t.seg(12), true); }
  if (t.D && !O) for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.52; t.D.guard(body, 3.0, a - 0.55, a + 0.55, 2.8, 0, 0, 0, HP, 0, 0, null, 2.5); t.D.guard(body, 3.0, a - 0.55, a + 0.55, 2.8, 0, 0, 0, -HP, 0, 0, null, 2.5); }
  const eye = (M.turret = grp(body, 0, 0, 0)); B(eye, 1.2, 1.0, 1.0, m.dark, 0, 0, -2.6); t.Sp(eye, 0.38, gl, 0, 0, -3.1, 10); M.muzzle = grp(eye, 0, 0, -3.4 * s);
  const R1 = grp(body, 0, 0, 0), R2 = grp(body, 0, 0, 0), R3 = grp(body, 0, 0, 0);
  const tr = O ? m.trim : m.steel;
  put(R1, torG(9.0 * s, 0.45 * s), tr, 0, 0, 0, HP); put(R1, torG(9.0 * s, 0.18 * s), gl, 0, 0.5 * s, 0, HP);
  put(R2, torG(6.6 * s, 0.38 * s), m.trim, 0, 0, 0, HP); put(R3, torG(4.6 * s, 0.3 * s), m.dark, 0, 0, 0, HP);
  const em = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, g = grp(R1, Math.cos(a) * 9.0 * s, 0, Math.sin(a) * 9.0 * s); g.rotation.y = -a;
    if (O) ell(g, 1.0, 1.0, 1.0, m.dark, 0, 0, 0); else { B(g, 1.6, 1.6, 1.6, m.dark, 0, 0, 0); B(g, 1.8, 0.3, 0.3, gl, 0, 0.9, 0); }
    t.Sp(g, 0.5, gl, 0.9, 0, 0, 8); em.push(g);
    part(M, "em" + i, "고리 방사기", g, 1.4 * s, 0.06, i === 0 ? ["ringsaw"] : i === 1 ? ["fan"] : ["sweep"]);
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; B(R2, 0.8, 0.8, 0.8, m.dark, Math.cos(a) * 6.6, 0, Math.sin(a) * 6.6); }
  const prevPh = { k: 0 };
  M.tick = (dt, T) => {
    const ph = T ? T.ph : 1, k = (prevPh.k += ((ph >= 2 ? 1 : 0) - prevPh.k) * Math.min(1, dt * 0.8)), sp = ph === 3 ? 1.6 : 1;
    R1.rotation.y += dt * 0.5 * sp; R1.rotation.x = k * 0.5;
    R2.rotation.x = k * 1.1 + Math.sin((T ? T.t : 0) * 0.4) * 0.2 * k; R2.rotation.y -= dt * 0.9 * sp;
    R3.rotation.z += dt * 1.3 * sp * (0.3 + k);
  };
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; plate(M, body, 2.2 * s, 0.4 * s, 1.6 * s, Math.cos(a) * 2.2 * s, 1.4 * s, Math.sin(a) * 2.2 * s, 0, -a, 0.55); }
  weakPt(M, body, 1.0 * s, 0, 2.6 * s, 0, 2); weakPt(M, body, 1.0 * s, 0, -2.6 * s, 0, 3);
  M.top = 2.6 * s; M.R = 9.5 * s; M.H = 6 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 2.6 * s, 2.6 * s, 2.6 * s]];
}

// 11. 모함 비행선: 긴 기낭 + 아래 곤돌라(격납 문 둘 — 부위) + 꼬리 날개 + 엔진. 2단계: 기낭 장갑이 떨어져 갈비뼈가 드러나고, 3단계: 곤돌라가 내려온다
function blimp(M, s) {
  const t = tools(M, s), { m, gl, O, ell, B, C, L, P, W } = t;
  const body = (M.body = grp(M.root, 0, 0, 0));
  L(body, [[0.01, -12], [2.4, -10.6], [3.8, -7], [4.3, -2], [4.3, 3], [3.6, 7.5], [2.0, 11], [0.6, 12.6], [0.01, 13]], O ? m.body : m.lite, 0, 1.6, 0, 0, 0, 0, t.seg(18));
  for (let i = 0; i < 7; i++) C(body, 4.36 - Math.abs(i - 3) * 0.25, 4.36 - Math.abs(i - 3) * 0.25, 0.22, i === 3 ? gl : m.steel, 0, 1.6, -6 + i * 2, HP, 0, 0, t.seg(18));   // 갈비 띠
  for (const x of [-1, 1]) P(body, [[8.5, 0], [12, 0], [12.6, 4.4], [10.5, 4.4]], 0.3, m.trim, 0, 1.6, 0, 0, 0, x * HP, 0.06);   // 꼬리 날개 넷
  P(body, [[8.5, 0], [12, 0], [12.6, 4.6], [10.2, 4.6]], 0.3, m.trim, 0, 1.6, 0, 0, 0, 0, 0.06); P(body, [[8.5, 0], [12, 0], [12.6, -4.0], [10.2, -4.0]], 0.3, m.trim, 0, 1.6, 0, 0, 0, 0, 0.06);
  const gond = grp(body, 0, -2.8 * s, -1.0 * s);
  B(gond, 3.2, 1.8, 9.0, m.dark, 0, 0, 0); B(gond, 3.3, 0.3, 9.1, m.steel, 0, 0.9, 0); for (const x of [-1, 1]) B(gond, 0.1, 0.4, 6.0, gl, x * 1.62, 0.1, -0.6);
  M.turret = grp(gond, 0, -0.9 * s, -3.4 * s); t.Sp(M.turret, 0.6, m.steel, 0, 0, 0, 10); t.gex(M.turret, 0, -0.1, 0, 0.18, 2.0); M.muzzle = grp(M.turret, 0, -0.1 * s, -2.1 * s);
  uf(M, gond, "position", "y", -4.6 * s, 3);
  const bays = [];
  for (const x of [-1, 1]) {
    const bay = grp(gond, x * 1.65 * s, -0.2 * s, 1.6 * s);
    B(bay, 0.4, 1.4, 3.0, m.trim, 0, 0, 0); B(bay, 0.42, 0.9, 2.2, gl, x * 0.05, 0, 0); bays.push(bay);
    part(M, x < 0 ? "bayL" : "bayR", "격납 문", bay, 1.6 * s, 0.07, x < 0 ? ["carrier"] : ["carrier", "mines"]);
  }
  const bomb = grp(gond, 0, -1.0 * s, 0.6 * s); B(bomb, 2.2, 0.4, 3.4, m.trim, 0, 0, 0); for (let i = 0; i < 3; i++) B(bomb, 1.6, 0.1, 0.4, gl, 0, -0.22, -1 + i);
  part(M, "bomb", "폭탄창", bomb, 1.6 * s, 0.08, ["carpet"]);
  const eng = [];
  for (const x of [-1, 1]) {
    const e = grp(body, x * 4.4 * s, -0.4 * s, 4.0 * s);
    L(e, [[0.6, -1.2], [0.9, 0], [0.8, 1.6], [0.5, 2.0]], m.steel, 0, 0, 0, 0, 0, 0, t.seg(10)); B(e, 1.6, 0.25, 0.6, m.dark, -x * 0.9, 0, 0);
    const pr = grp(e, 0, 0, 2.2 * s); for (let i = 0; i < 3; i++) B(pr, 0.3, 2.6, 0.08, m.dark, 0, 0, 0, 0, 0, i * 2.094); M.spinZ.push({ obj: pr, sp: 9 });
    eng.push(e);
  }
  for (let i = 0; i < 4; i++) plate(M, body, 3.6 * s, 0.5 * s, 3.4 * s, (i % 2 ? 1 : -1) * 2.8 * s, 4.4 * s, (-4 + Math.floor(i / 2) * 6) * s, 0, 0, (i % 2 ? -1 : 1) * 0.55);
  weakPt(M, body, 1.2 * s, 0, 1.6 * s, 13.0 * s, 2); weakPt(M, gond, 0.8 * s, 0, -1.0 * s, -4.6 * s, 3);
  M.top = 5.8 * s; M.R = 12 * s; M.H = 9 * s; M.cy = 0;
  M.boxes = [[0, 1.6 * s, 0, 4.2 * s, 4.2 * s, 11 * s]];
}

// 12. 군체 구체: 육각 껍질 핵 + 둘레를 도는 꼬투리 여섯(셋은 부위 — 꼬투리 일제 사격). 2단계: 꽃잎 껍질이 벌어지고, 3단계: 궤도가 넓어진다
function swarm(M, s) {
  const t = tools(M, s), { m, gl, O, ell, B, C } = t;
  const body = (M.body = grp(M.root, 0, 0, 0));
  ell(body, 3.4, 3.4, 3.4, m.dark, 0, 0, 0); ell(body, 2.2, 2.2, 2.2, gl, 0, 0, 0);
  const petals = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, pg = grp(body, 0, 0, 0); pg.rotation.y = a;
    const pt = grp(pg, 0, 0, 0); petals.push(pt);
    if (O) ell(pt, 1.6, 3.6, 1.0, m.body, 0, 0, -3.2, 0.2, 0, 0); else if (t.D) { t.D.guard(pt, 3.75, -HP - 0.4, -HP + 0.4, 5.6, 0, 0, 0.1, HP + 0.15, 0, 0, m.body, 3.4); B(pt, 0.3, 4.6, 0.2, gl, 0, 0, -3.8, 0.15); } else { B(pt, 2.8, 5.6, 0.5, m.body, 0, 0, -3.5, 0.15); B(pt, 0.3, 4.6, 0.2, gl, 0, 0, -3.8, 0.15); }
    uf(M, pt, "rotation", "x", -0.6, 2);
  }
  const eye = (M.turret = grp(body, 0, 0, 0)); M.muzzle = grp(eye, 0, 0, -3.6 * s);
  const orb = grp(body, 0, 0, 0); M.spin.push({ obj: orb, sp: 0.6 });
  const pods = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, g = grp(orb, Math.cos(a) * 8.0 * s, Math.sin(a * 2) * 1.2 * s, Math.sin(a) * 8.0 * s);
    if (O) { ell(g, 1.0, 1.4, 1.0, m.trim, 0, 0, 0); ell(g, 0.5, 0.5, 0.5, gl, 0, 0.9, 0); } else { C(g, 0.9, 0.9, 1.8, m.trim, 0, 0, 0, 0, 0, 0, 6); C(g, 0.95, 0.95, 0.2, gl, 0, 0.5, 0, 0, 0, 0, 6); }
    pods.push(g);
    if (i % 2 === 0) part(M, "pod" + i, "꼬투리", g, 1.3 * s, 0.05, ["pods"]);
  }
  M.pods = pods;
  uf(M, orb, "scale", null, 1.3, 3);
  weakPt(M, body, 1.3 * s, 0, 0, -3.0 * s, 2); weakPt(M, body, 1.1 * s, 0, 3.0 * s, 0, 3);
  M.top = 3.4 * s; M.R = 9 * s; M.H = 7 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 3.2 * s, 3.2 * s, 3.2 * s]];
}

// ════════ 비행 ════════

// 13. 공격 헬기: 동체 · 겹 회전익(부위 — 하강풍) · 꼬리 회전익 · 짧은 날개 로켓 포드(부위) · 턱 기관포(부위). 회전익을 잃으면 비상 분사로 난다
function heli(M, s) {
  const t = tools(M, s), { m, gl, O, ell, B, C, T: Tp, L, P } = t;
  const body = (M.body = grp(M.root, 0, 0, 0));
  if (O) { ell(body, 1.6, 1.6, 4.0, m.body, 0, 0, 0); ell(body, 0.6, 0.6, 4.0, m.trim, 0, 0.6, 5.0); }
  else {
    P(body, [[-4.4, -0.6], [-4.0, 0.8], [-2.2, 1.6], [2.6, 1.4], [4.0, 0.4], [4.0, -0.8], [-3.4, -1.4]], 2.6, m.body, 0, 0, 0, 0, 0, 0, 0.2);
    Tp(body, 1.8, 2.4, 1.2, 2.0, 0.9, gl, 0, 1.4, -2.6, 0, 0, 0, 0.3);   // 조종석 유리
    L(body, [[0.7, 0], [0.5, 4.0], [0.3, 6.6]], m.body, 0, 0.4, 3.8, 0, Math.PI, 0, t.seg(10));   // 꼬리 줄기
    P(body, [[9.6, 0], [10.6, 0], [11.0, 2.6], [10.2, 2.6]], 0.2, m.trim, 0, 0.6, 0, 0, 0, 0, 0.05);
    t.riv(body, [-1.3, 1.5, -1.6], [-1.3, 1.5, 2.2], 7, "+x");
    if (t.D) for (const x of [-1, 1]) { t.D.loft(body, [[-1.6, 0.5, 0.3], [-1.0, 1.0, 0.5], [1.2, 1.0, 0.5], [2.0, 0.7, 0.35]], m.dark, x * 1.25, 1.25, 1.0, 0, 0, 0, { seg: 10, n: 2.2, flat: false }); C(body, 0.3, 0.3, 0.1, t.gl, x * 1.25, 1.25, 3.05, HP, 0, 0, 8); }
  }
  const rot = grp(body, 0, 2.2 * s, 0.2 * s);
  C(rot, 0.4, 0.5, 1.2, m.steel, 0, -0.4, 0, 0, 0, 0, 8);
  const r1 = grp(rot, 0, 0.2 * s, 0), r2 = grp(rot, 0, 0.7 * s, 0);
  for (const [r, n] of [[r1, 4], [r2, 4]]) { for (let i = 0; i < n; i++) B(r, 13.0, 0.08, 0.7, m.dark, 0, 0, 0, 0, (i / n) * Math.PI + (r === r2 ? 0.4 : 0), 0); C(r, 0.5, 0.5, 0.3, m.steel, 0, 0, 0, 0, 0, 0, 8); }
  M.spin.push({ obj: r1, sp: 14 }, { obj: r2, sp: -14 });
  part(M, "rotor", "주 회전익", rot, 2.0 * s, 0.1, ["downdraft"], [0, 0.4 * s, 0]);
  M.rotorObj = rot;
  const tr = grp(body, 0.4 * s, 1.2 * s, 10.4 * s); for (let i = 0; i < 3; i++) B(tr, 0.06, 2.6, 0.3, m.dark, 0, 0, 0, i * 1.047, 0, 0);
  M.tailRotor = tr;
  const pods = [];
  for (const x of [-1, 1]) {
    B(body, 3.0, 0.24, 1.2, m.trim, x * 2.4, -0.3, 0.4, 0, 0, x * -0.1);
    const pd = grp(body, x * 3.4 * s, -0.7 * s, 0.4 * s);
    L(pd, [[0.5, -1.4], [0.55, 0], [0.5, 1.4], [0.2, 1.8]], m.steel, 0, 0, 0, 0, 0, 0, t.seg(10)); C(pd, 0.42, 0.42, 0.1, gl, 0, 0, -1.45, HP, 0, 0, t.seg(10));
    pods.push(pd);
    part(M, x < 0 ? "podL" : "podR", "로켓 포드", pd, 1.0 * s, 0.06, ["barrage"]);
  }
  const gun = (M.turret = grp(body, 0, -1.3 * s, -3.4 * s)); t.Sp(gun, 0.5, m.steel, 0, 0, 0, 8); t.gex(gun, 0, -0.1, -0.2, 0.15, 1.8);
  M.muzzle = grp(gun, 0, -0.1 * s, -2.0 * s);
  part(M, "gun", "턱 기관포", gun, 0.9 * s, 0.05, ["sweep"]);
  // 비상 분사 (회전익을 잃으면 켜진다)
  const jets = grp(body, 0, -0.9 * s, 1.4 * s); jets.scale.setScalar(0.01);
  for (const x of [-1, 1]) { L(jets, [[0.4, 0], [0.6, 1.0]], m.steel, x * 1.0, 0, 0, Math.PI, 0, 0, 8, true); C(jets, 0.5, 0.5, 0.1, gl, x * 1.0, -1.05, 0, 0, 0, 0, 8); }
  M.jets = jets;
  M.tick = (dt) => { if (M.tailRotor.parent) M.tailRotor.rotation.x += dt * 22; };
  plate(M, body, 2.4 * s, 0.4 * s, 3.0 * s, 0, 1.6 * s, 0.6 * s); plate(M, body, 0.4 * s, 1.2 * s, 3.0 * s, -1.4 * s, 0, -0.6 * s); plate(M, body, 0.4 * s, 1.2 * s, 3.0 * s, 1.4 * s, 0, -0.6 * s);
  weakPt(M, body, 0.7 * s, 0, 1.2 * s, 2.6 * s, 2); weakPt(M, body, 0.6 * s, 0, -1.3 * s, 1.0 * s, 3);
  M.top = 1.5 * s; M.R = 7.5 * s; M.H = 4 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 1.4 * s, 1.4 * s, 4 * s]];
}

// 14. 틸트로터: 고익 동체 + 날개 끝 엔진 둘(부위 — 융단 폭격). 1단계는 회전익이 위(제자리 비행), 2단계에 앞으로 기울어 비행기처럼(빨라진다)
function tilt(M, s) {
  const t = tools(M, s), { m, gl, O, ell, B, C, T: Tp, L, P, W } = t;
  const body = (M.body = grp(M.root, 0, 0, 0));
  if (O) ell(body, 1.5, 1.5, 4.6, m.body, 0, 0, 0);
  else { P(body, [[-4.8, -0.4], [-4.2, 0.9], [-2.6, 1.5], [3.6, 1.5], [4.8, 0.8], [4.8, -0.6], [-4.0, -1.2]], 2.8, m.body, 0, 0, 0, 0, 0, 0, 0.25); Tp(body, 1.6, 2.0, 1.1, 1.6, 0.7, gl, 0, 1.6, -2.8, 0, 0, 0, 0.25); }
  W(body, [[-7.4, -0.8], [7.4, -0.8], [7.4, 1.0], [-7.4, 1.0]], 0.4, m.trim, 0, 1.7, 0.2);
  P(body, [[3.6, 1.2], [5.4, 1.2], [6.0, 3.6], [5.0, 3.6]], 0.25, m.trim, 0, 0, 0, 0, 0, 0, 0.05);
  W(body, [[-2.6, 4.6], [2.6, 4.6], [2.6, 5.6], [-2.6, 5.6]], 0.2, m.trim, 0, 3.4, 0);
  const nac = [];
  for (const x of [-1, 1]) {
    const n = grp(body, x * 7.6 * s, 1.8 * s, 0);
    L(n, [[0.8, -2.0], [1.0, -1.2], [1.0, 1.4], [0.6, 2.2]], m.steel, 0, 0, 0, -HP, 0, 0, t.seg(12));
    const pr = grp(n, 0, 2.4 * s, 0); for (let i = 0; i < 3; i++) B(pr, 0.5, 0.08, 6.2, m.dark, 0, 0, 0, 0, i * 2.094, 0); C(pr, 0.5, 0.4, 0.6, m.steel, 0, 0, 0, 0, 0, 0, 8);
    M.spin.push({ obj: pr, sp: 12 * x });
    C(n, 1.05, 1.05, 0.12, gl, 0, -2.0, 0, 0, 0, 0, t.seg(12));
    nac.push(n);
    uf(M, n, "rotation", "x", -HP, 2);   // 2단계: 엔진을 앞으로 (비행기 자세)
    part(M, x < 0 ? "nacL" : "nacR", "틸트 엔진", n, 1.6 * s, 0.07, ["carpet"]);
  }
  M.turret = grp(body, 0, -1.2 * s, -3.6 * s); t.Sp(M.turret, 0.45, m.steel, 0, 0, 0, 8); t.gex(M.turret, 0, -0.1, -0.2, 0.14, 1.6); M.muzzle = grp(M.turret, 0, -0.1 * s, -1.9 * s);
  const ramp = grp(body, 0, -0.9 * s, 4.4 * s); B(ramp, 2.2, 0.2, 2.0, m.dark, 0, 0, 0.9);
  uf(M, ramp, "rotation", "x", 0.7, 3);   // 3단계: 뒤 경사로가 열려 기뢰를 흘린다
  plate(M, body, 2.6 * s, 0.4 * s, 3.4 * s, 0, 1.6 * s, 1.4 * s); plate(M, body, 2.0 * s, 0.4 * s, 2.0 * s, 0, -1.3 * s, -1.0 * s);
  weakPt(M, body, 0.7 * s, 0, 1.0 * s, 4.6 * s, 2); weakPt(M, body, 0.6 * s, 0, 2.2 * s, 0, 3);
  M.top = 2.0 * s; M.R = 8.5 * s; M.H = 4 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 1.5 * s, 1.4 * s, 4.6 * s]];
}

// 15. 전익 폭격기: 꼬리 없는 넓은 전익 · 톱니 뒷전 · 묻힌 엔진 넷 · 폭탄창 둘(부위 — 융단 폭격) · 등 포탑(부위). 2단계: 폭탄창 문이 열린다
function wing(M, s) {
  const t = tools(M, s), { m, gl, O, ell, B, C, W, L } = t;
  const body = (M.body = grp(M.root, 0, 0, 0));
  W(body, [[0, -5.2], [3.0, -3.6], [12.8, 2.4], [12.8, 3.2], [9.6, 3.6], [7.6, 2.0], [5.0, 3.8], [2.6, 2.4], [0, 3.6], [-2.6, 2.4], [-5.0, 3.8], [-7.6, 2.0], [-9.6, 3.6], [-12.8, 3.2], [-12.8, 2.4], [-3.0, -3.6]], 0.9, m.body, 0, 0, 0, 0, 0, 0, 0.3);
  if (O) ell(body, 2.6, 1.0, 4.0, m.trim, 0, 0.4, -0.6); else { L(body, [[0.01, -5.2], [1.4, -3.4], [2.2, -0.6], [2.2, 1.6], [1.4, 2.8]], m.trim, 0, 0.4, 0, 0, 0, 0, t.seg(12)); B(body, 1.6, 0.3, 0.6, gl, 0, 1.1, -3.0, 0.35); }
  for (const x of [-1, 1]) { B(body, 9.0, 0.1, 0.24, gl, x * 6.6, 0.48, -0.9, 0, x * -0.56, 0); for (const xx of [2.6, 4.2]) { L(body, [[0.5, 0], [0.6, 1.6], [0.5, 2.0]], m.dark, x * xx, 0.5, 1.4, 0, Math.PI, 0, 8); C(body, 0.42, 0.42, 0.06, gl, x * xx, 0.5, 3.45, HP, 0, 0, 8); } }
  const doors = [];
  for (const x of [-1, 1]) {
    const bay = grp(body, x * 1.6 * s, -0.48 * s, 0.4 * s);
    B(bay, 1.4, 0.2, 3.0, m.dark, 0, 0, 0); for (let i = 0; i < 3; i++) B(bay, 1.0, 0.1, 0.3, gl, 0, -0.14, -1 + i);
    const dr = grp(bay, x * 0.7 * s, 0, 0); B(dr, 0.1, 0.9, 3.0, m.trim, 0, -0.45, 0); dr.rotation.z = x * -HP + x * 1.5; doors.push(dr);
    uf(M, dr, "rotation", "z", x * 0.1, 2);
    part(M, x < 0 ? "bayL" : "bayR", "폭탄창", bay, 1.3 * s, 0.07, ["carpet"]);
  }
  const tur = (M.turret = grp(body, 0, 0.9 * s, 1.0 * s)); t.Sp(tur, 0.6, m.steel, 0, 0, 0, 10); t.gex(tur, -0.25, 0.2, -0.2, 0.12, 1.6); t.gex(tur, 0.25, 0.2, -0.2, 0.12, 1.6);
  M.muzzle = grp(tur, 0, 0.2 * s, -1.9 * s);
  part(M, "tur", "등 포탑", tur, 0.9 * s, 0.05, ["sweep", "fan"]);
  plate(M, body, 3.4 * s, 0.4 * s, 3.0 * s, 0, 0.9 * s, -1.2 * s); plate(M, body, 3.6 * s, 0.4 * s, 2.2 * s, -6 * s, 0.6 * s, 1.2 * s, 0, -0.5, 0); plate(M, body, 3.6 * s, 0.4 * s, 2.2 * s, 6 * s, 0.6 * s, 1.2 * s, 0, 0.5, 0);
  weakPt(M, body, 0.8 * s, 0, 0.6 * s, 3.2 * s, 2); weakPt(M, body, 0.7 * s, 0, -0.6 * s, -2.2 * s, 3);
  M.top = 1.0 * s; M.R = 11 * s; M.H = 3 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 3.0 * s, 0.9 * s, 4.4 * s]];
}

// 16. 변신 기갑: 1단계 로봇(가슴·팔·다리, 등에 접힌 날개) → 2단계에 전투기로 변신 (다리가 뒤로 접혀 엔진이 되고, 팔이 붙고, 날개가 펴지고, 기수가 머리를 덮는다)
function morph(M, s) {
  const t = tools(M, s), { m, gl, O, ell, hull, B, C, T: Tp, L, W } = t;
  const body = (M.body = grp(M.root, 0, 0, 0));
  hull(body, 2.8, 3.2, 2.2, m.body, 0, 0.6, 0); B(body, 1.4, 0.5, 0.3, gl, 0, 1.2, -1.15);
  t.riv(body, [-1.2, 2.25, -0.9], [1.2, 2.25, -0.9], 6);
  if (t.D && !O) { for (const x of [-1, 1]) t.D.shell(body, 1.5, 1.2, 1.6, m.body, x * 0.75, 1.75, -0.45, 0.15, 0, 0, 2.7); t.D.shell(body, 2.4, 2.2, 1.2, m.dark, 0, 0.9, 0.85, 0, 0, 0, 2.6); }
  const hd = grp(body, 0, 2.6 * s, -0.1 * s); hull(hd, 1.0, 1.0, 1.1, m.trim, 0, 0.3, 0); B(hd, 0.8, 0.14, 0.1, gl, 0, 0.35, -0.58);
  // 기수: 1단계는 등에 세워져 있다가 2단계에 앞으로 넘어와 머리를 덮는다
  const nose = grp(body, 0, 1.8 * s, 0.6 * s); nose.rotation.x = -2.4;
  L(nose, [[1.0, 0], [0.9, 2.0], [0.5, 3.6], [0.01, 4.8]], m.trim, 0, 0, 0, 0, 0, 0, t.seg(12)); Tp(nose, 1.0, 1.4, 0.6, 0.9, 0.5, gl, 0, 0.7, -1.4, 0, 0, 0, 0.2);
  uf(M, nose, "rotation", "x", 0, 2);
  // 날개: 등에 접혀 있다가 편다
  const wings = [];
  for (const x of [-1, 1]) {
    const wg = grp(body, x * 1.0 * s, 1.2 * s, 1.0 * s); wg.rotation.z = x * 1.3;
    W(wg, [[0, -1.0], [x * 7.0, 1.6], [x * 7.0, 2.6], [0, 2.4]], 0.3, m.body, 0, 0, 0); B(wg, 0.12, 0.12, 2.8, gl, x * 5.6, 0.2, 1.6);
    const pod = grp(wg, x * 4.0 * s, -0.3 * s, 1.0 * s); L(pod, [[0.35, -1.0], [0.4, 0.8], [0.2, 1.2]], m.steel, 0, 0, 0, 0, 0, 0, 8); C(pod, 0.3, 0.3, 0.08, gl, 0, 0, -1.05, HP, 0, 0, 8);
    part(M, x < 0 ? "wpL" : "wpR", "날개 미사일", pod, 0.9 * s, 0.05, ["barrage"]);
    uf(M, wg, "rotation", "z", 0, 2); wings.push(wg);
  }
  // 팔: 2단계에 몸통 옆에 붙는다
  for (const x of [-1, 1]) {
    const ar = grp(body, x * 1.8 * s, 1.6 * s, 0);
    t.Sp(ar, 0.5, m.steel, 0, 0, 0, 8); hull(ar, 0.7, 3.0, 0.8, m.trim, x * 0.1, -1.6, 0); t.gex(ar, x * 0.1, -3.2, 0, 0.16, 1.4);
    uf(M, ar, "rotation", "x", -HP, 2); uf(M, ar, "position", "x", x * 1.2 * s, 2);
  }
  // 다리 → 엔진: 2단계에 뒤로 90도 접힌다
  for (const x of [-1, 1]) {
    const lg = grp(body, x * 0.8 * s, -1.0 * s, 0.2 * s);
    hull(lg, 0.9, 3.4, 1.0, m.body, 0, -1.7, 0); L(lg, [[0.5, 0], [0.6, 0.8], [0.45, 1.0]], m.dark, 0, -3.6, 0, Math.PI, 0, 0, 8, true); C(lg, 0.42, 0.42, 0.06, gl, 0, -4.6, 0, 0, 0, 0, 8);
    uf(M, lg, "rotation", "x", HP, 2);
  }
  M.turret = grp(body, 0, 0.8 * s, -1.2 * s); M.muzzle = grp(M.turret, 0, 0, -1.0 * s);
  plate(M, body, 2.6 * s, 1.4 * s, 0.4 * s, 0, 0.4 * s, -1.25 * s); plate(M, body, 0.4 * s, 2.0 * s, 1.6 * s, -1.5 * s, 0.6 * s, 0); plate(M, body, 0.4 * s, 2.0 * s, 1.6 * s, 1.5 * s, 0.6 * s, 0);
  weakPt(M, body, 0.6 * s, 0, 0.6 * s, 1.2 * s, 2); weakPt(M, body, 0.55 * s, 0, 2.2 * s, -0.8 * s, 3);
  M.top = 2.2 * s; M.R = 6 * s; M.H = 6 * s; M.cy = 0;
  M.boxes = [[0, 0.4 * s, 0, 1.4 * s, 2.0 * s, 1.2 * s]];
}

// 17. 군주(최종 보스): 떠다니는 중장갑 로봇 (warlord.js) — 팔 넷이 표적을 겨누고 번갈아 반동, 머리가 따라 돌고 치마 장갑이 천천히 흔들린다
//  지상형은 발밑이 원점(추진기가 땅에 닿을 듯 떠 있다), 공중형은 몸 가운데가 원점. 모델 배율 = s × 2
function lord(M, s, air) {
  const k = s * 2, W = buildWarlord({ low: !M.hi }), Y = 14.5;
  M.plain = true;
  delete W.root.userData.anim;
  const body = (M.body = grp(M.root, 0, air ? 0 : (Y + 1) * k, 0));
  W.root.scale.setScalar(k); W.root.position.y = -Y * k; body.add(W.root);
  const P = (x, y, z) => [x * k, y * k, z * k];
  M.muzzle = grp(body, ...P(0, -1.6, -9.2));
  // 추진 화염 (길이만 천천히 변한다)
  const fl = grp(W.low, 0, -9.4, 0), cone = new THREE.ConeGeometry(0.62, 4.2, 14, 1, true); cone.rotateX(Math.PI); cone.translate(0, -2.1, 0);
  const cf = new THREE.Mesh(cone, M.flameM); cf.userData.keep = true; fl.add(cf); M.flames.push({ obj: fl, axis: "y", ph: 0 }); M.fxMesh.push(cf);
  // 부위: 팔 넷 (부서지면 그 팔이 맡은 공격을 못 쓴다)
  const SK = [["barrage", "quad", "gyre"], ["sweep", "quad", "gyre"], ["rain", "quad", "gyre"], ["lob", "quad", "gyre"]], NM = ["왼쪽 앞팔", "오른쪽 앞팔", "왼쪽 뒷팔", "오른쪽 뒷팔"];
  W.arms.forEach((a, i) => { a.y0 = a.sh.rotation.y; a.x0 = a.fore.rotation.x; a.z0 = a.gun.position.z; a.rec = 0; part(M, "arm" + i, NM[i], a.sh, 2.6 * k, 0.05, SK[i], [0, -3.2, -4.2]); });
  // 떨어지는 장갑판 (2단계) + 그 아래 약점
  plate(M, body, 3.0 * k, 2.6 * k, 0.4 * k, ...P(0, -5.4, -3.0), 0.12); plate(M, body, 3.4 * k, 2.2 * k, 0.4 * k, ...P(0, 2.2, 6.6));
  weakPt(M, body, 0.95 * k, ...P(0, -5.6, -2.7), 2); weakPt(M, body, 0.95 * k, ...P(0, 2.2, 6.5), 3);
  // 동작: 팔마다 겨눌 방향(M.aim[i], 월드 방향)을 공격이 정하고, 없으면 공격 종류에 맞는 자세 → 표적 추적 순으로 움직인다
  const sk = W.skirts.map((n) => ({ n, x: n.rotation.x })), POSE = {   // [팔 올림, 팔 벌림, 치마 벌림, 몸 기울기]
    barrage: [0.75, 0.3, 0.15, -0.1], summon: [0.55, 0.6, 0.35, -0.05], rain: [1.0, 0.1, 0.1, -0.12], lob: [0.85, 0.15, 0.1, -0.1], column: [0.95, 0.5, 0.3, -0.08],
    slam: [-0.35, 0.8, 0.75, 0.06], wave: [-0.35, 0.8, 0.75, 0.06], mines: [-0.3, 0.55, 0.5, 0.04], fan: [0.1, 0.9, 0.35, 0], cross: [0.05, 0.9, 0.3, 0], bloom: [0.4, 0.8, 0.5, -0.05], spiral: [0.3, 0.9, 0.5, 0], meteor: [1.0, 0.4, 0.3, -0.12], web: [0.8, 0.5, 0.3, -0.05], morph: [0.25, 1.0, 0.9, -0.14],
  }, REST = [0, 0, 0, 0], pose = [0, 0, 0, 0], FIRE = new Set(["barrage", "rain", "lob"]);
  let open = 0, hy = 0, hp = 0, ax = 0, rt = 0, rn = 0, lean = 0;
  M.aim = [null, null, null, null]; M.spinY = 0; M.spinning = false;
  const live = (i) => !!W.arms[i].sh.parent && W.arms[i].sh.parent === W.body;
  M.armLive = live;
  M.armTip = (i, out) => { const q = W.arms[i].gun; q.updateWorldMatrix(true, false); return out.set(0, 0, -5).applyMatrix4(q.matrixWorld); };
  M.nextArm = (n) => { for (let i = 0; i < 4; i++) if (live((n + i) % 4)) return (n + i) % 4; return -1; };
  M.kick = (i) => { W.arms[i].rec = 1; };
  M.tick = (dt, T) => {
    const t = T ? T.t : 0, ph = T ? T.ph : 1, ch = (T && T.chg) || 0, tg = T && T.b ? T.b._target() : null, act = T && T.b ? T.b.act : null, ak = act ? act.k : "";
    const want = POSE[ak] || REST, pe = Math.min(1, dt * 2.6);
    for (let i = 0; i < 4; i++) pose[i] += (want[i] - pose[i]) * pe;
    open += ((ph === 3 ? 0.3 : ph === 2 ? 0.14 : 0) - open) * Math.min(1, dt * 0.9);
    sk.forEach((q, i) => { q.n.rotation.x = q.x + open + pose[2] * 0.6 + 0.05 * Math.sin(t * 0.9 + i * 0.8); });
    // 몸: 나아갈 때 앞으로, 쏠 때 뒤로 기운다. 회전 포화가 끝나면 앞을 다시 본다
    lean += (Math.min(0.12, (T && T.spd ? T.spd : 0) * 0.012) - lean) * pe;
    if (!M.spinning && M.spinY) { M.spinY = Math.atan2(Math.sin(M.spinY), Math.cos(M.spinY)); M.spinY -= Math.sign(M.spinY) * Math.min(Math.abs(M.spinY), dt * 0.9); }
    W.root.rotation.set(-lean - pose[3], M.spinY, 0.025 * Math.sin(t * 0.6));
    let wy = 0, wp = 0;
    if (tg) { W.root.updateWorldMatrix(true, false); _v.copy(tg.pos); W.root.worldToLocal(_v); _v.y -= Y; const d = Math.hypot(_v.x, _v.z); wy = Math.atan2(-_v.x, -_v.z); if (Math.abs(wy) > 2.2) wy = 0; wp = Math.atan2(_v.y + 3, Math.max(4, d)); }
    const e = Math.min(1, dt * 2.2);
    hy += (Math.max(-0.38, Math.min(0.38, wy)) - hy) * e; hp += (Math.max(-0.22, Math.min(0.16, wp)) - hp) * e; ax += (Math.max(-0.6, Math.min(0.75, wp)) - ax) * e;
    W.head.rotation.set(hp, hy, 0);
    if (FIRE.has(ak) && act.t > 0.85 && (rt -= dt) <= 0) { rt = 0.16; const k2 = M.nextArm(rn++); if (k2 >= 0) M.kick(k2); }   // 일제 사격: 팔이 차례로 반동
    W.body.getWorldQuaternion(_q).invert();
    const ae = Math.min(1, dt * 5);
    W.arms.forEach((a, i) => {
      if (!live(i)) return;
      a.rec = Math.max(0, a.rec - dt * 3);
      let yy = a.y0 * (1 - 0.3 * ch + pose[1] * 0.9) + hy * 0.8 * (1 - pose[1]) + 0.04 * Math.sin(t * 0.7 + i * 1.6), xx = a.x0 + pose[0] + ax * (1 - Math.min(1, Math.abs(pose[0]))) + 0.05 * Math.sin(t * 0.8 + i * 1.3);
      if (M.aim[i]) {
        _u.copy(M.aim[i]).applyQuaternion(_q); yy = Math.atan2(-_u.x, -_u.z); xx = Math.asin(Math.max(-1, Math.min(1, _u.y)));
        const c = a.y0 > 0 ? 1 : -1; if (yy * c < -0.75) yy = Math.abs(yy) > 2.2 ? yy + c * Math.PI * 2 : -0.75 * c;   // 몸을 뚫고 돌지 않게 바깥쪽으로만
        yy = c * Math.min(2.7, yy * c);
      }
      a.sh.rotation.y += (yy - a.sh.rotation.y) * ae;
      a.fore.rotation.x += (xx + a.rec * 0.06 - a.fore.rotation.x) * ae;
      a.gun.position.z = a.z0 + a.rec * 1.0 + 0.3 * ch;
      a.gun.rotation.z += dt * (M.aim[i] ? 7 : 0.4);   // 3연포: 겨누는 동안 돈다
    });
    for (let i = 0; i < 2; i++) { W.turrets[i].rotation.y = hy * 1.6 + 0.12 * Math.sin(t * 0.5 + i * 2); W.turrets[i].rotation.x = pose[0] * 0.25; }
  };
  // 격파: 팔이 처지고 몸이 한쪽으로 기울며 떨어져 땅에 주저앉는다 (alt: 떠 있던 높이)
  let dt0 = 0, y0 = null; M.dying = (dt, alt) => {
    dt0 += dt; if (y0 === null) y0 = body.position.y;
    const f = Math.min(1, dt0 / (air ? 2.6 : 1.8)), e = f * f;
    body.position.y = y0 - e * (air ? Math.max(0, alt - 4 * k) : 8.5 * k); body.rotation.z = 0.32 * e; body.rotation.x = -0.12 * e;
    W.arms.forEach((a) => { a.fore.rotation.x += (-0.9 - a.fore.rotation.x) * Math.min(1, dt * 1.6); });
    sk.forEach((q) => { q.n.rotation.x += (-0.05 - q.n.rotation.x) * Math.min(1, dt * 1.6); });
  };
  toonify(W.root); rustify(W.root, { size: 22, amt: 1, dark: 0.62 });
  M.top = 4.5 * k; M.R = 9 * k; M.H = 22 * k; M.cy = air ? 0 : (Y + 1) * k; M.foot = 5 * k;
  M.boxes = [[0, M.cy + 0.5 * k, 0, 7.6 * k, 3.2 * k, 5.4 * k], [0, M.cy - 6.5 * k, 0.4 * k, 4.2 * k, 3.8 * k, 4 * k]];
}
const lordG = (M, s) => lord(M, s, false), lordA = (M, s) => lord(M, s, true);
registerArch("lord", lordG); registerArch("lordA", lordA);

const BODIES = { serpent, centipede, walker, brawler, sniper, knight, hound, tripod, scorpion, gyro, blimp, swarm, heli, tilt, wing, morph };
for (const k in BODIES) registerArch(k, BODIES[k]);
export const NEW_ARCHES = Object.keys(BODIES);
