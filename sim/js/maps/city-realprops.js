// 네온 시티 반실사 거리 소품·나무('높음' 품질 · world.real 일 때만 city.js 가 켠다)
//  · 빌드 시작에 realProps(w) 로 월드 배치 함수를 잠깐 감싸고, 끝에 realPropsFinish(w) 로 되돌린다
//    - 나뭇잎(foliage 덩어리) → 알파 테스트 잎 카드 묶음(종류별 잎 아틀라스, 둥근 법선으로 입체 음영). 바람 흔들림 없음(정지)
//    - 굵은 네온 막대(발광 상자·막대) → 가늘고 조금 어두운 선. 고리 네온은 city-kit.js ring 이 가늘게 그린다
//    - 가로등 → 가는 금속 기둥·굽은 팔·납작한 등기구 + 바닥의 따뜻한/차가운 빛 웅덩이 (빛줄기 원뿔 없음)
//  · 충돌체는 하나도 바꾸지 않는다: 원래 함수를 그대로 부르되 화면용 배치만 막는 mute() 를 쓴다
//  · 맵 난수(w.rand)는 건드리지 않는다: 이 모듈의 모양 난수는 따로 씨앗을 둔 rng / 위치 해시
//  · 깜박임 없음: 시간에 따라 변하는 값이 없다
import * as THREE from "../../vendor/three.module.min.js";
import { rng } from "../config.js";
import { TRS, G } from "./city-kit.js";
import { toonMat } from "../toon.js";

const DEG = Math.PI / 180;
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _v = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
const hsh = (x, z, k = 0) => { let h = (Math.imul(Math.round(x * 7) | 0, 73856093) ^ Math.imul(Math.round(z * 7) | 0, 19349663) ^ Math.imul(k, 83492791)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ── 화면용 배치를 막고 fn 실행(충돌체·난수 소비·간판 추가는 그대로) ──
export function mute(w, fn) {
  const rp = w._rp; if (!rp) return fn();
  rp.mute++;
  try { return fn(); } finally { rp.mute--; }
}

// ── 잎 아틀라스: 2×2 칸(종류 넷). 회색조 잎 + 알파, 색은 정점 색이 입힌다 ──
//  0 느티나무(잔잎 빽빽) · 1 플라타너스(넓은 잎) · 2 은행나무(부채꼴 잎) · 3 벚나무(긴 타원 잎)
function leafAtlas() {
  const S = 1024, H = S / 2, cv = document.createElement("canvas"); cv.width = cv.height = S;
  const g = cv.getContext("2d"), r = rng(4417);
  const SP = [{ n: 520, L: 15, W: 7 }, { n: 170, L: 34, W: 26 }, { n: 300, L: 18, W: 16, fan: true }, { n: 380, L: 22, W: 8 }];
  SP.forEach((sp, k) => {
    const ox = (k % 2) * H, oy = ((k / 2) | 0) * H;
    g.save(); g.beginPath(); g.rect(ox, oy, H, H); g.clip();
    // 잔가지(어두운 선): 칸 가운데서 바깥으로
    g.strokeStyle = "rgba(40,34,28,1)"; g.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.283, l = H * (0.25 + r() * 0.18); g.lineWidth = 3 + r() * 2;
      g.beginPath(); g.moveTo(ox + H / 2, oy + H / 2); g.quadraticCurveTo(ox + H / 2 + Math.cos(a + 0.4) * l * 0.5, oy + H / 2 + Math.sin(a + 0.4) * l * 0.5, ox + H / 2 + Math.cos(a) * l, oy + H / 2 + Math.sin(a) * l); g.stroke();
    }
    // 잎: 가운데가 빽빽하고 가장자리로 성기게. 밝기는 제각각(정점 색이 곱해진다)
    for (let i = 0; i < sp.n; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * H * 0.43, x = ox + H / 2 + Math.cos(a) * d, y = oy + H / 2 + Math.sin(a) * d * 0.92;
      const L = sp.L * (0.75 + r() * 0.5), W = sp.W * (0.75 + r() * 0.5), lum = 120 + r() * 120 - (d / (H * 0.43)) * 20, rot = r() * 6.283;
      const gg = Math.min(255, lum * (1.02 + r() * 0.06)), rr = lum * (0.9 + r() * 0.12), bb = lum * (0.82 + r() * 0.1);
      g.fillStyle = `rgb(${rr | 0},${gg | 0},${bb | 0})`;
      g.save(); g.translate(x, y); g.rotate(rot);
      g.beginPath();
      if (sp.fan) { g.moveTo(0, 0); g.arc(0, 0, L, -0.7, 0.7); g.closePath(); }
      else if (k === 1) { for (let j = 0; j <= 10; j++) { const t = (j / 10) * 6.283, rr2 = L * 0.5 * (0.75 + 0.25 * Math.cos(t * 5)); g.lineTo(Math.cos(t) * rr2, Math.sin(t) * rr2 * (W / L)); } g.closePath(); }
      else g.ellipse(0, 0, L / 2, W / 2, 0, 0, 6.283);
      g.fill();
      // 잎맥 한 줄(조금 어둡게)
      g.strokeStyle = "rgba(0,0,0,0.18)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-L * 0.4, 0); g.lineTo(L * 0.4, 0); g.stroke();
      g.restore();
    }
    g.restore();
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

// 잎 카드 재질: 툰(매끈한 음영) + 알파 테스트. 양면이지만 뒷면 법선을 뒤집지 않는다(둥근 수관 법선을 그대로)
function leafMat(tex) {
  const NB = THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", "");
  return {
    map: tex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true,
    extend(sh) {
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <normal_fragment_begin>", NB)
        // 먼 곳(작은 밉맵)에서 잎이 녹아 사라지거나 반짝이지 않게: 밉 단계만큼 알파를 올린다
        .replace("#include <alphatest_fragment>", `{
          vec2 rq = vMapUv * 1024.0; float rl = max( dot( dFdx( rq ), dFdx( rq ) ), dot( dFdy( rq ), dFdy( rq ) ) );
          diffuseColor.a *= 1.0 + max( 0.0, 0.5 * log2( max( rl, 1.0 ) ) ) * 0.28;
        }
        #include <alphatest_fragment>`)
        // 잎은 젖은 바닥 반사(장면 알파)를 쓰지 않는다
        .replace("#include <fog_fragment>", "#include <fog_fragment>\n gl_FragColor.a = 1.0;");
    },
  };
}

// foliage 덩어리 하나(행렬 m, 색) → 잎 카드 여러 장
function foliage(rp, m, color) {
  m.decompose(_p, _q, _s);
  const cx = _p.x, cy = _p.y, cz = _p.z, rx = Math.abs(_s.x) * 1.08, ry = Math.abs(_s.y) * 1.05, rz = Math.abs(_s.z) * 1.08;
  const R = Math.cbrt(rx * ry * rz), sp = (hsh(cx / 6, cz / 6, 3) * 4) | 0, r = rp.r;
  const n = Math.max(3, Math.min(14, Math.round(R * 5.5)));
  _c.set(color); const hsl = {}; _c.getHSL(hsl);
  // 만화풍 진초록을 조금 빼고 종류마다 색을 달리한다 (은행: 노란 기, 벚: 붉은 기)
  const hue = hsl.h + (sp === 2 ? -0.04 : sp === 3 ? 0.03 : 0) + (r() - 0.5) * 0.02;
  const base = new THREE.Color().setHSL(hue, Math.max(0.18, hsl.s - 0.14), Math.min(0.42, hsl.l + 0.06));
  for (let i = 0; i < n; i++) {
    // 타원체 안쪽 껍질에 고르게: 위쪽에 조금 더
    _n.set(r() * 2 - 1, r() * 1.6 - 0.6, r() * 2 - 1); if (_n.lengthSq() < 1e-4) _n.set(0, 1, 0); _n.normalize();
    const d = 0.35 + r() * 0.45;
    const px = cx + _n.x * rx * d, py = cy + _n.y * ry * d, pz = cz + _n.z * rz * d;
    const hs = R * (0.62 + r() * 0.32);
    // 카드 방향: 무작위(위를 향한 면이 약간 많게)
    _a.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); _b.set(r() * 2 - 1, r() * 0.6 + 0.4, r() * 2 - 1).normalize();
    const fn = _v.crossVectors(_a, _b); if (fn.lengthSq() < 1e-4) fn.set(0, 1, 0); fn.normalize();
    const t1 = _a.crossVectors(fn, Math.abs(fn.y) > 0.9 ? _b.set(1, 0, 0) : _b.set(0, 1, 0)).normalize(), t2 = _b.crossVectors(fn, t1).normalize();
    const rot = r() * 6.283, cr = Math.cos(rot), sr = Math.sin(rot);
    const ux = t1.x * cr + t2.x * sr, uy = t1.y * cr + t2.y * sr, uz = t1.z * cr + t2.z * sr, vx = t2.x * cr - t1.x * sr, vy = t2.y * cr - t1.y * sr, vz = t2.z * cr - t1.z * sr;
    const u0 = (sp % 2) * 0.5, v0 = 0.5 - ((sp / 2) | 0) * 0.5;   // 캔버스 위쪽 = uv 위쪽
    // 아래·안쪽 카드는 어둡게(자기 그림자), 위·바깥은 밝게
    const up = Math.max(0, Math.min(1, 0.5 + (py - cy) / (ry * 1.6))), k = (0.5 + up * 0.5) * (0.62 + d * 0.5) * (0.88 + r() * 0.2);
    const base4 = rp.P.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const vx_ = px + (ux * a + vx * b) * hs, vy_ = py + (uy * a + vy * b) * hs, vz_ = pz + (uz * a + vz * b) * hs;
      rp.P.push(vx_, vy_, vz_);
      // 둥근 수관 법선: 덩어리 중심 → 정점 (조금 위로)
      _v.set((vx_ - cx) / rx, (vy_ - cy) / ry + 0.25, (vz_ - cz) / rz).normalize();
      rp.N.push(_v.x, _v.y, _v.z);
      rp.C.push(base.r * k, base.g * k, base.b * k);
      rp.U.push(u0 + (a + 1) * 0.25, v0 + (b + 1) * 0.25);
    }
    rp.I.push(base4, base4 + 1, base4 + 2, base4, base4 + 2, base4 + 3);
  }
}

// 굵은 네온(채도 높은 발광 상자·막대, 두 변이 짧고 한 변이 긴 것) → 가는 선
function slim(m, geo, color) {
  _c.set(color);
  const mx = Math.max(_c.r, _c.g, _c.b), mn = Math.min(_c.r, _c.g, _c.b);
  if (mx < 0.15 || mx - mn < 0.2 * mx) return null;                 // 회색(차선 등)·아주 어두운 것은 그대로
  m.decompose(_p, _q, _s);
  const d = [Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z)];
  const cyl = geo.type === "CylinderGeometry";
  const lim = cyl ? 0.05 : 0.09, small = cyl ? 0.2 : 0.35;   // 너무 가늘면 먼 곳에서 픽셀보다 얇아져 자글거린다 → 이 정도에서 멈춘다
  const ns = cyl ? [d[0] < small ? Math.min(d[0], lim) : d[0], d[1], d[2] < small ? Math.min(d[2], lim) : d[2]] : d.map((v) => (v < small ? Math.min(v, lim) : v));
  const nSmall = d.filter((v, i) => (cyl ? i !== 1 : true) && v < small).length;
  let ok = cyl ? nSmall >= 2 && d[1] >= 0.8 : nSmall >= 2 && Math.max(...d) >= 1.2;
  if (!ok && !cyl && mx > 0.6) {
    // 납작하고 긴 밝은 네온 판(외벽 세로 네온·고가 밑 띠): 가장 얇은 변과 중간 변을 함께 줄여 선으로
    const o = [0, 1, 2].sort((a, b) => d[a] - d[b]);
    if (d[o[0]] < 0.45 && d[o[2]] > 3 * d[o[1]] && d[o[1]] < 3) { ns[o[0]] = Math.min(d[o[0]], lim); ns[o[1]] = Math.min(d[o[1]], 0.16); ok = true; }
    // 넓은 밝은 네온 판(스카이브리지 밑면 등): 모양은 그대로, 은은한 간접 조명 밝기로
    else if (d[o[0]] < 0.45 && d[o[1]] >= 3) return { m, color: new THREE.Color(color).multiplyScalar(0.22) };
  }
  if (!ok) return null;
  // 상자는 바닥(y) 기준으로 놓였으므로 높이를 줄일 때 위치를 반으로 내려 바닥 높이를 지킨다 → 중심 그대로(면에서 뜨지 않게)
  _s.set(ns[0] * Math.sign(_s.x || 1), ns[1] * Math.sign(_s.y || 1), ns[2] * Math.sign(_s.z || 1));
  const out = new THREE.Matrix4().compose(_p, _q, _s);
  return { m: out, color: new THREE.Color(color).multiplyScalar(0.7) };
}

// 채도 높은 작은 발광 상자(모든 변 < 0.3m, 땅 가까이): 만화풍 반짝 장식
function tiny(m, color) {
  _c.set(color); const mx = Math.max(_c.r, _c.g, _c.b), mn = Math.min(_c.r, _c.g, _c.b);
  if (mx < 0.15 || mx - mn < 0.35 * mx) return false;
  m.decompose(_p, _q, _s);
  return Math.max(Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z)) < 0.3 && _p.y < 3;
}

// ── 설치 / 마무리 ──
export function realProps(w) {
  const rp = (w._rp = { mute: 0, P: [], N: [], C: [], U: [], I: [], r: rng(5521) });
  const add0 = w._add, lamp0 = w.lamp;
  rp.restore = () => { w._add = add0; w.lamp = lamp0; };
  w._add = function (key, geo, m, color, uvs, grad) {
    if (rp.mute) return;
    if (key === "foliage" && geo.type === "IcosahedronGeometry") { foliage(rp, m, color); return; }
    if (key === "pool" && !this.night) return add0.call(this, key, geo, m, new THREE.Color(color).multiplyScalar(0.3), uvs, grad);   // 낮: 바닥 빛 웅덩이는 햇빛에 묻힌다
    if (key === "glow" && (geo.type === "BoxGeometry" || geo.type === "CylinderGeometry")) {
      const s = slim(m, geo, color); if (s) return add0.call(this, key, geo, s.m, s.color, uvs, grad);
      if (geo.type === "BoxGeometry" && tiny(m, color)) return add0.call(this, "paint", geo, m, new THREE.Color(color).multiplyScalar(0.7), uvs, grad);   // 작은 색 발광 조각(꽃·장식) → 칠한 색
    }
    return add0.call(this, key, geo, m, color, uvs, grad);
  };
  w.lamp = function (x, z, h = 7, color = 0xffe2a8, ry = 0, arm = 1.6) { realLamp(this, x, z, h, color, ry, arm); };
}

export function realPropsFinish(w) {
  const rp = w._rp; if (!rp) return;
  rp.restore();
  gutters(w);
  if (rp.I.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(rp.P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(rp.N, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(rp.C, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(rp.U, 2));
    g.setIndex(rp.I); g.computeBoundingSphere();
    const tex = leafAtlas(), o = leafMat(tex);
    const mat = toonMat(Object.assign({ soft: 1, key: "rpleaf" }, o));
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.lod = false; mesh.userData.toonDone = true;
    w.scene.add(mesh);
    w.disposables.push(g, mat, tex);
  }
  w._rp = null;
}

// ── 연석 옆 배수로: 블록 둘레 차도 가장자리의 더 어둡고 젖은 띠 + 일정 간격 빗물받이 (충돌 없음) ──
function gutters(w) {
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    if (j === 1) continue;
    const cx = i * 60, cz = j * 60;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const gx = cx + dx * 23.3, gz = cz + dz * 23.3;
      w.box(gx, 0.004, gz, dx ? 0.6 : 45, 0.012, dx ? 45 : 0.6, 0x24262c, { col: false, ao: false, mat: "std:wetasphalt", tile: 9 });
      for (let t = -18; t <= 18; t += 12) w.box(gx + (dx ? 0 : t), 0.006, gz + (dz ? 0 : t), dx ? 0.45 : 0.9, 0.014, dx ? 0.9 : 0.45, 0x15171a, { col: false, ao: false, mat: "metal" });
    }
  }
}

// ── 가로등: 원래와 같은 기둥 충돌체(반경 0.1 캡슐) ──
function realLamp(w, x, z, h, color, ry, arm) {
  const y = w.h(x, z), cool = hsh(x, z, 11) < 0.32, lc = cool ? 0xe6eeff : color;
  w.cyl(x, y, z, 0.1, h, 0x30343a, { mat: "metal", rt: 0.06 });                       // 충돌체: 예전과 같은 반경·높이
  w.cyl(x, y, z, 0.17, 0.55, 0x2a2d32, { mat: "metal", col: false, rt: 0.13 });        // 받침
  const dx = Math.sin(ry * DEG), dz = Math.cos(ry * DEG), L = arm * 1.05;
  // 굽은 팔: 기둥 끝에서 살짝 올라갔다가 수평으로
  w.pipe(x, y + h - 0.25, z, x + dx * L * 0.35, y + h + 0.12, z + dz * L * 0.35, 0.035, 0x30343a, { col: false, mat: "metal" });
  w.pipe(x + dx * L * 0.35, y + h + 0.12, z + dz * L * 0.35, x + dx * L, y + h + 0.16, z + dz * L, 0.032, 0x30343a, { col: false, mat: "metal" });
  // 납작한 등기구 + 아래의 얇은 발광 렌즈 (낮에는 꺼진 듯 어둡게)
  const hx = x + dx * L, hz = z + dz * L;
  w.box(hx, y + h + 0.06, hz, 0.34, 0.12, 0.78, 0x2a2e34, { mat: "metal", col: false, ry });
  w.box(hx, y + h + 0.035, hz, 0.24, 0.025, 0.6, new THREE.Color(lc).multiplyScalar(w.night ? 1.0 : 0.22).getHex(), { mat: "glow", col: false, ry });
  if (w.night || w.env.lamps) w.pool(hx, y, hz, h * 1.25, lc, cool ? 0.42 : 0.55);
}

// ── 신호등(가는 기둥·팔·작은 신호 상자·둥근 렌즈). 충돌체는 예전과 같다 ──
export function realSignal(w, px, pz, s, on, RED, YEL, GRN) {
  const D = 0x24282e, hx = px - s * 5.2;
  w.cyl(px, 0, pz, 0.14, 7.6, D, { mat: "metal", rt: 0.1 });                            // 충돌체 그대로(캡슐 0.14)
  mute(w, () => w.box(hx, 6.0, pz, 0.5, 1.5, 0.5, D));                                   // 신호 상자 충돌체만 (화면에는 아래의 가는 상자)
  w.pipe(px, 7.25, pz, hx - s * 0.2, 7.25, pz, 0.055, D, { col: false, mat: "metal" });
  w.pipe(px, 6.4, pz, px - s * 1.4, 7.25, pz, 0.03, D, { col: false, mat: "metal" });    // 팔 버팀대
  // 신호 상자 두 개(양쪽 진행 방향)를 등지게
  for (const fz of [-1, 1]) {
    const bz = pz + fz * 0.17;
    w.box(hx, 6.05, bz, 0.34, 1.08, 0.2, 0x1a1d22, { mat: "metal", col: false });
    [RED, YEL, GRN].forEach((c, i) => {
      const lit = on ? i === 2 : i === 0, ly = 6.95 - i * 0.34;
      w.mesh(G.cyl(14), TRS(hx, ly, bz + fz * 0.105, 0, 0.11, 0.02, 0.11, 90), new THREE.Color(c).multiplyScalar(lit ? 1 : 0.07).getHex(), lit ? "glow" : "paint");
      w.mesh(G.box(), TRS(hx, ly + 0.12, bz + fz * 0.16, 0, 0.28, 0.02, 0.12, fz * 20), 0x15171b, "metal");   // 차양
    });
  }
  w.box(hx, 7.13, pz, 0.12, 0.12, 0.12, D, { mat: "metal", col: false });
  // 기둥의 보행 신호(작은 상자 + 사람 모양 대신 점등 칸)
  w.box(px + s * 0.18, 2.6, pz, 0.26, 0.5, 0.22, 0x1a1d22, { mat: "metal", col: false });
  w.box(px + s * 0.32, 2.62, pz, 0.02, 0.32, 0.16, new THREE.Color(on ? GRN : RED).multiplyScalar(0.55).getHex(), { mat: "glow", col: false });
  w.box(px - s * 0.14, 1.0, pz, 0.12, 0.22, 0.1, 0x8a8f96, { mat: "metal", col: false });    // 보행 버튼
}

// ── 차량 모양(옆모습을 밀어낸 몸통 + 유리 띠 + 바퀴). front = +1 이면 +z 가 앞 ──
let CAR = null;
function profile(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; }
function carGeos() {
  if (CAR) return CAR;
  const arch = (c) => { const o = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; o.push([c + Math.cos(a) * 0.4, 0.3 + Math.sin(a) * 0.4]); } return o; };
  const body = profile([[-2.2, 0.3], ...arch(-1.35).reverse(), ...arch(1.35).reverse(), [2.18, 0.3], [2.24, 0.6], [2.1, 0.82], [1.05, 0.98], [0.35, 1.43], [-1.0, 1.38], [-1.55, 0.93], [-2.14, 0.86], [-2.25, 0.6]]);
  const glass = profile([[-1.56, 0.945], [-1.03, 1.38], [0.42, 1.405], [1.06, 0.997], [1.0, 0.95]]);   // 몸통 경사면보다 2cm 바깥, 지붕선 아래
  const ex = (shape, wd) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: wd, bevelEnabled: false, curveSegments: 4 });
    g.translate(0, 0, -wd / 2); g.rotateY(-Math.PI / 2);   // 모양 x(길이) → z, 밀어낸 방향 → x
    // 위로 갈수록 좁아지는 지붕(텀블홈)
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = y > 0.9 ? 1 - Math.min(1, (y - 0.9) / 0.53) * 0.16 : 1; P.setX(i, P.getX(i) * k); }
    g.computeVertexNormals(); g.computeBoundingBox();
    return g;
  };
  const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16); wheel.rotateZ(Math.PI / 2); wheel.computeBoundingBox();
  const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.235, 10); hub.rotateZ(Math.PI / 2); hub.computeBoundingBox();
  return (CAR = { body: ex(body, 1.78), glass: ex(glass, 1.8), wheel, hub });
}
// 차 한 대의 부품 목록: [지오메트리, 행렬, 색, 재질 이름]
export function carParts(x, y, z, ry, color, lightsOn = false) {
  const C = carGeos(), out = [];
  const put = (g, lx, ly, lz, col, mat, sx = 1, sy = 1, sz = 1) => { const c = Math.cos(ry * DEG), s = Math.sin(ry * DEG); out.push([g, TRS(x + lx * c + lz * s, y + ly, z - lx * s + lz * c, ry, sx, sy, sz).clone(), col, mat]); };
  put(C.body, 0, 0, 0, color, "paint");
  put(C.glass, 0, 0, 0, 0x0c1016, "paint");
  for (const sx of [-1, 1]) for (const sz of [-1.35, 1.35]) { put(C.wheel, sx * 0.79, 0.34, sz, 0x141518, "std"); put(C.hub, sx * 0.79, 0.34, sz, 0x6a7078, "metal"); }
  for (const sx of [-1, 1]) {
    put(G.box(), sx * 0.62, 0.7, 2.19, lightsOn ? 0xfff0d0 : 0xb8bec6, lightsOn ? "glow" : "metal", 0.36, 0.09, 0.05);
    put(G.box(), sx * 0.64, 0.78, -2.2, lightsOn ? 0xff2020 : 0x5a0e10, lightsOn ? "glow" : "paint", 0.34, 0.08, 0.05);
  }
  put(G.box(), 0, 0.42, 2.23, 0x16181c, "std", 1.5, 0.14, 0.04);    // 앞 그릴
  return out;
}
// 주차 차량: 충돌 상자는 예전 그대로, 화면에는 실제 비율의 차
export function realParkedCar(w, x, z, color, flip) {
  mute(w, () => w.box(x, 0.25, z, 1.8, 0.8, 4.3, color, { mat: "paint" }));
  _c.set(color); const hsl = {}; _c.getHSL(hsl);
  const col = new THREE.Color().setHSL(hsl.h, hsl.s * 0.7, Math.min(0.62, hsl.l * 0.85)).getHex();
  for (const [g, m, c, mat] of carParts(x, 0.02, z, flip ? 180 : 0, col)) w.mesh(g, m, c, mat);
}
// 움직이는 차량 인스턴스용 병합 지오메트리(앞 = -z). 몸통은 흰색(인스턴스 색이 곱해진다)
export function carFleetGeo(Geo) {
  const body = new Geo(), lite = new Geo();
  for (const [g, m, c, mat] of carParts(0, 0, 0, 180, 0xffffff)) if (mat !== "glow") body.add(g, m, c);
  for (const sx of [-1, 1]) { lite.box(sx * 0.62, 0.66, -2.22, 0.36, 0.09, 0.05, 0xfff0d0); lite.box(sx * 0.64, 0.74, 2.22, 0.34, 0.08, 0.05, 0xff2020); }
  return { body, lite };
}

// ── 거리 소품(반실사판). f = ob(...) 배치 함수, GY = 보도 높이. 모두 충돌 없음 ──
const MET = 0x3a3f46, WOOD = 0x6e5236;
export const REAL_ITEM = {
  bench(w, f, GY) {
    for (let k = 0; k < 4; k++) f(0, GY + 0.43, -0.2 + k * 0.12, 1.8, 0.035, 0.09, WOOD, { mat: "std:wood", tile: 2 });
    for (let k = 0; k < 3; k++) f(0, GY + 0.56 + k * 0.13, -0.3 - k * 0.02, 1.8, 0.08, 0.03, WOOD, { mat: "std:wood", tile: 2, rx: -12 });
    for (const k of [-0.72, 0.72]) { f(k, GY, -0.02, 0.05, 0.43, 0.06, MET, { mat: "metal" }); f(k, GY, 0.2, 0.05, 0.43, 0.06, MET, { mat: "metal" }); f(k, GY + 0.4, 0, 0.05, 0.05, 0.5, MET, { mat: "metal" }); f(k, GY + 0.43, -0.3, 0.05, 0.45, 0.05, MET, { mat: "metal", rx: -12 }); }
  },
  bin(w, f, GY) {
    const [x, z] = f.pos(0, 0);
    w.cyl(x, GY, z, 0.26, 0.86, 0x4a5058, { mat: "metal", col: false, rt: 0.28 });
    w.cyl(x, GY + 0.86, z, 0.3, 0.06, 0x2c3036, { mat: "metal", col: false });
    w.cyl(x, GY + 0.92, z, 0.22, 0.05, 0x22262b, { mat: "metal", col: false, rt: 0.12 });
  },
  bollards(w, f, GY) {
    for (const k of [-1.4, 0, 1.4]) {
      const [x, z] = f.pos(k, 0);
      w.cyl(x, GY, z, 0.09, 0.86, 0x2e3238, { mat: "metal", col: false, rt: 0.08 });
      w.cyl(x, GY + 0.68, z, 0.092, 0.05, 0xc8ccd2, { mat: "metal", col: false });          // 반사 띠
      w.sph(x, GY + 0.86, z, 0.08, 0x2e3238, { mat: "metal", col: false, sy: 0.5 });
    }
  },
  hydrant(w, f, GY) {
    const [x, z] = f.pos(0, 0);
    w.cyl(x, GY, z, 0.17, 0.08, 0x8a1e18, { mat: "paint", col: false });
    w.cyl(x, GY + 0.08, z, 0.12, 0.5, 0xb0281f, { mat: "paint", col: false });
    w.sph(x, GY + 0.58, z, 0.13, 0xb0281f, { mat: "paint", col: false, sy: 0.7 });
    w.cyl(x, GY + 0.66, z, 0.035, 0.08, 0x8a8f96, { mat: "metal", col: false });
    f(0, GY + 0.32, 0, 0.42, 0.09, 0.09, 0x9a2219, { mat: "paint" });
  },
  signpost(w, f, GY) {
    const [x, z] = f.pos(0, 0), c = [0x2a5fb8, 0xb8322a, 0xf0f0f0][(hsh(x, z, 5) * 3) | 0];
    w.cyl(x, GY, z, 0.035, 2.9, 0x9aa0a8, { mat: "metal", col: false });
    const [sx, sz] = f.pos(0, 0.05);
    w.mesh(G.cyl(20), TRS(sx, GY + 2.45, sz, f.ry, 0.32, 0.02, 0.32, 90), c, "paint");
    w.mesh(G.cyl(20), TRS(sx, GY + 2.45, sz, f.ry, 0.34, 0.015, 0.34, 90), 0xe8e8e8, "paint");
  },
  planter(w, f, GY) {
    f(0, GY, 0, 2.4, 0.5, 0.9, 0x7a7c80, { mat: "std:concrete", tile: 3 });
    f(0, GY + 0.5, 0, 2.2, 0.04, 0.7, 0x2a2420);
    for (const k of [-0.75, -0.25, 0.25, 0.75]) { const [x, z] = f.pos(k, (hsh(k, f.ry, 3) - 0.5) * 0.2); w.mesh(G.leaf(0), TRS(x, GY + 0.82, z, 0, 0.42, 0.38, 0.4), 0x3c6a34, "foliage"); }
  },
  vending(w, f, GY) {
    f(0, GY, -0.2, 0.95, 1.88, 0.72, 0x2c3440, { mat: "paint" });
    f(0, GY + 0.95, 0.165, 0.78, 0.82, 0.03, 0x9fb4c8, { mat: "glow" });                // 진열창(은은한 백색)
    f(0, GY + 0.92, 0.18, 0.8, 0.86, 0.02, 0x1a1e24, { mat: "metal" });
    f(0.28, GY + 0.45, 0.17, 0.16, 0.36, 0.03, 0x15181d, { mat: "metal" });
    f(-0.12, GY + 0.12, 0.17, 0.5, 0.18, 0.04, 0x0e1014, { mat: "metal" });
    const [x, z] = f.pos(0, 1.2); w.pool(x, 0.2, z, 2.2, 0xdfe8ff, 0.18);
  },
  aframe(w, f, GY) {
    f(0, GY, 0.1, 0.62, 1.0, 0.04, 0x22262c, { mat: "metal", rx: -12 });
    f(0, GY, -0.1, 0.62, 1.0, 0.04, 0x22262c, { mat: "metal", rx: 12 });
    f(0, GY + 0.2, 0.15, 0.5, 0.62, 0.012, 0xe8dcc8, { mat: "paint", rx: -12 });
  },
  shelter(w, f, GY) {
    for (const k of [-1.95, 1.95]) for (const d of [-0.7, 0.55]) f(k, GY, d, 0.07, 2.55, 0.07, MET, { mat: "metal" });
    f(0, GY + 2.55, -0.05, 4.4, 0.08, 1.75, 0x2a2e34, { mat: "metal", rx: 3 });
    f(0, GY + 2.5, -0.05, 4.2, 0.02, 1.5, 0xfff0d8, { mat: "glow" });                    // 지붕 밑 조명(얇게)
    f(0, GY + 0.15, -0.7, 3.8, 2.3, 0.03, 0x9cc4dc, { mat: "glass" });
    f(1.95, GY + 0.35, 0, 0.05, 1.8, 1.15, 0xd8e2ec, { mat: "glow" });                   // 광고 조명 상자
    f(1.95, GY + 0.3, 0, 0.09, 1.9, 1.25, 0x1e2228, { mat: "metal" });
    for (let k = 0; k < 3; k++) f(0, GY + 0.45, -0.5 + k * 0.1, 2.4, 0.03, 0.08, WOOD, { mat: "std:wood", tile: 2 });
    for (const k of [-1, 1]) f(k, GY, -0.4, 0.05, 0.45, 0.05, MET, { mat: "metal" });
    const [x, z] = f.pos(0, 0.6); w.pool(x, 0.2, z, 3.8, 0xffe6c0, 0.3);
    f(-2.5, GY, 0.5, 0.06, 2.9, 0.06, 0x8a909c, { mat: "metal" });   // 정류장 표지 기둥 (표지판은 원본 함수가 간판으로 붙인다)
  },
};
