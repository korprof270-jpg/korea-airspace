// 반실사 공용 소품 층 (모든 맵 · '높음' 품질 · world.real 일 때만 World 가 켠다 — world.js)
//  · World 가 맵 빌드 직전에 kitBegin(w) 로 배치 함수(w._add · w.lamp)를 감싸고, 빌드가 끝나면 kitFinish(w) 로 되돌린다
//    - 나뭇잎(foliage 덩어리) → 알파 테스트 잎 카드 묶음(생물군계별 수종: 활엽·침엽·열대·마른 덤불·외계). 바람 흔들림 없음(정지)
//    - 침엽수(foliage 원뿔 단) → 처진 가지 카드
//    - 굵은 네온 막대(발광 상자·막대) → 가늘고 조금 어두운 선, 작은 색 발광 조각 → 칠한 색
//    - 가로등 → 가는 금속 기둥·굽은 팔·납작한 등기구 + 바닥 빛 웅덩이 (빛줄기 원뿔 없음)
//  · 충돌체는 하나도 바꾸지 않는다: 원래 함수를 그대로 부르되 화면용 배치만 막는 mute() 를 쓴다
//  · 맵 난수(w.rand)는 건드리지 않는다: 이 모듈의 모양 난수는 따로 씨앗을 둔 rng / 위치 해시
//  · 깜박임 없음: 시간에 따라 변하는 값이 없다
import * as THREE from "../../vendor/three.module.min.js";
import { rng } from "../config.js";
import { toonMat } from "../toon.js";

const DEG = Math.PI / 180;
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _v = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
export const hsh = (x, z, k = 0) => { let h = (Math.imul(Math.round(x * 7) | 0, 73856093) ^ Math.imul(Math.round(z * 7) | 0, 19349663) ^ Math.imul(k, 83492791)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ── 화면용 배치를 막고 fn 실행(충돌체·난수 소비·간판 추가는 그대로) ──
export function mute(w, fn) {
  const rp = w._rp; if (!rp) return fn();
  rp.mute++;
  try { return fn(); } finally { rp.mute--; }
}

// ── 잎 아틀라스: 4×2 칸(종류 여덟, 칸 512px). 회색조 잎 + 알파, 색은 정점 색이 입힌다 ──
//  윗줄(활엽): 0 느티나무(잔잎 빽빽) · 1 플라타너스(넓은 잎) · 2 은행나무(부채꼴 잎) · 3 벚나무(긴 타원 잎)
//  아랫줄: 4 침엽(솔잎 가지) · 5 열대(길고 큰 잎) · 6 마른 덤불(잔가지 + 성긴 잎) · 7 외계(둥근 주머니잎)
const COLS = 4, ROWS = 2;
function leafAtlas() {
  const H = 512, cv = document.createElement("canvas"); cv.width = H * COLS; cv.height = H * ROWS;
  const g = cv.getContext("2d"), r = rng(4417);
  const SP = [{ n: 520, L: 15, W: 7 }, { n: 170, L: 34, W: 26 }, { n: 300, L: 18, W: 16, fan: true }, { n: 380, L: 22, W: 8 }];
  SP.forEach((sp, k) => {
    const ox = (k % COLS) * H, oy = ((k / COLS) | 0) * H;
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
  extraCells(g, H);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

// 아랫줄 네 칸 (따로 씨앗 둔 난수 — 윗줄 그림은 예전 그대로)
function extraCells(g, H) {
  const r = rng(9173), TAU = 6.283;
  const cell = (k, fn) => { const ox = (k % COLS) * H, oy = ((k / COLS) | 0) * H; g.save(); g.beginPath(); g.rect(ox, oy, H, H); g.clip(); g.translate(ox + H / 2, oy + H / 2); fn(); g.restore(); };
  const gray = (l, a = 1) => `rgba(${(l * 0.9) | 0},${Math.min(255, l * 1.03) | 0},${(l * 0.84) | 0},${a})`;
  // 4 침엽: 가운데에서 뻗은 가지마다 양쪽으로 솔잎 다발(굵게 그려 먼 곳에서도 덩어리로 읽힌다)
  cell(4, () => {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + r() * 0.4, L = H * (0.3 + r() * 0.15);
      g.save(); g.rotate(a);
      g.strokeStyle = "rgba(46,38,30,1)"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke();
      for (let t = 0.08; t < 1; t += 0.035) {
        const x = L * t, nl = (26 - t * 12) * (0.8 + r() * 0.4), lum = 105 + r() * 110;
        g.strokeStyle = gray(lum); g.lineWidth = 3.4;
        for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + nl * 0.55, sd * nl); g.stroke(); }
      }
      g.restore();
    }
    for (let i = 0; i < 90; i++) { const a = r() * TAU, d = Math.sqrt(r()) * H * 0.24; g.fillStyle = gray(90 + r() * 90); g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, 13, 6, r() * TAU, 0, TAU); g.fill(); }
  });
  // 5 열대: 가운데에서 뻗는 길고 뾰족한 큰 잎
  cell(5, () => {
    for (let i = 0; i < 46; i++) {
      const a = r() * TAU, d = r() * H * 0.16, L = H * (0.2 + r() * 0.14), W = L * (0.2 + r() * 0.1), lum = 110 + r() * 125;
      g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(a + (r() - 0.5) * 0.7);
      g.fillStyle = gray(lum); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.45, -W, L, 0); g.quadraticCurveTo(L * 0.45, W, 0, 0); g.fill();
      g.strokeStyle = "rgba(0,0,0,0.2)"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.95, 0); g.stroke();
      g.restore();
    }
  });
  // 6 마른 덤불: 갈라지는 잔가지 + 성긴 작은 잎
  cell(6, () => {
    const twig = (x, y, a, L, wd, dep) => {
      const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L;
      g.strokeStyle = gray(120 + r() * 60); g.lineWidth = wd; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
      if (dep > 0) for (let k = 0; k < 2 + ((r() * 2) | 0); k++) twig(x + (ex - x) * (0.4 + r() * 0.6), y + (ey - y) * (0.4 + r() * 0.6), a + (r() - 0.5) * 1.5, L * (0.55 + r() * 0.2), Math.max(2.6, wd * 0.7), dep - 1);
      else for (let k = 0; k < 3; k++) { g.fillStyle = gray(130 + r() * 110); g.beginPath(); g.ellipse(ex + (r() - 0.5) * 22, ey + (r() - 0.5) * 22, 10, 5.5, r() * TAU, 0, TAU); g.fill(); }
    };
    for (let i = 0; i < 9; i++) twig(0, 0, (i / 9) * TAU + r() * 0.5, H * (0.14 + r() * 0.06), 6, 3);
  });
  // 7 외계: 둥근 주머니잎(가운데가 밝다)이 겹겹이
  cell(7, () => {
    for (let i = 0; i < 150; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * H * 0.42, x = Math.cos(a) * d, y = Math.sin(a) * d, R = 13 + r() * 16, lum = 105 + r() * 120 - (d / (H * 0.42)) * 25;
      g.fillStyle = gray(lum * 0.72); g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
      g.fillStyle = gray(Math.min(255, lum * 1.12)); g.beginPath(); g.arc(x - R * 0.2, y - R * 0.2, R * 0.6, 0, TAU); g.fill();
    }
  });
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
          vec2 rq = vMapUv * vec2( 2048.0, 1024.0 ); float rl = max( dot( dFdx( rq ), dFdx( rq ) ), dot( dFdy( rq ), dFdy( rq ) ) );
          diffuseColor.a *= 1.0 + max( 0.0, 0.5 * log2( max( rl, 1.0 ) ) ) * 0.28;
        }
        #include <alphatest_fragment>`)
        // 잎은 젖은 바닥 반사(장면 알파)를 쓰지 않는다
        .replace("#include <fog_fragment>", "#include <fog_fragment>\n gl_FragColor.a = 1.0;");
    },
  };
}

// foliage 덩어리 하나(행렬 m, 색) → 잎 카드 여러 장
//  수종(생물군계): 활엽(0~3)은 위치 해시로, 그 밖은 생물군계가 정한다
function species(rp, cx, cz, hsl) {
  const b = rp.biome, k = hsh(cx / 6, cz / 6, 3);
  if (b === "alien") return 7;
  if (hsl.l > 0.62 && hsl.s < 0.35) return 0;                        // 눈 덮인 덤불·흰 수관: 빽빽한 잔잎 덩어리
  if (b === "snow") return 4;
  if (b === "desert" || b === "volcanic") return k < 0.7 ? 6 : 3;
  if (b === "coast") return k < 0.55 ? 5 : k < 0.8 ? 1 : 0;
  if (b === "forest") return k < 0.3 ? 4 : (k * 13.7 % 1 * 4) | 0;
  return (k * 4) | 0;
}
// 그림자 대역(공용 층): 잎 카드 전체를 매 프레임 그림자 패스에 넣지 않게, 덩어리마다 수관 아래쪽에 누운 마름모 판 하나를 칸별 그림자 전용 덩어리에 넣는다
//  (판이 수관 아랫부분에 있어 바닥에는 수관 크기의 그림자가 지고, 잎 카드는 판 아래 것만 그늘진다 → 속·아래가 어두운 자연스러운 음영)
const DIA_I = { count: 12, a: [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2], getX(i) { return this.a[i]; } };   // 양면
const _wp = new Float32Array(12), _bx = new THREE.Box3();
function proxyShadow(rp, m, ly, k) {
  const w = rp.w; if (!w.shadowR || !rp.proxy) return;
  _bx.makeEmpty();
  for (let i = 0; i < 4; i++) { _v.set(i === 0 ? k : i === 2 ? -k : 0, ly, i === 1 ? k : i === 3 ? -k : 0).applyMatrix4(m); _wp[i * 3] = _v.x; _wp[i * 3 + 1] = _v.y; _wp[i * 3 + 2] = _v.z; _bx.expandByPoint(_v); }
  w._addShadow(_wp, 4, DIA_I, _bx);
}
function foliage(rp, m, color) {
  proxyShadow(rp, m, -0.3, 1.05);
  m.decompose(_p, _q, _s);
  const cx = _p.x, cy = _p.y, cz = _p.z, rx = Math.abs(_s.x) * 1.08, ry = Math.abs(_s.y) * 1.05, rz = Math.abs(_s.z) * 1.08;
  const R = Math.cbrt(rx * ry * rz), r = rp.r;
  const n = Math.max(3, Math.min(14, Math.round(R * 5.5)));
  _c.set(color); const hsl = {}; _c.getHSL(hsl);
  const sp = species(rp, cx, cz, hsl);
  // 만화풍 진초록을 조금 빼고 종류마다 색을 달리한다 (은행: 노란 기, 벚: 붉은 기)
  const hue = hsl.h + (sp === 2 ? -0.04 : sp === 3 ? 0.03 : 0) + (r() - 0.5) * 0.02;
  const base = sp === 7 || hsl.l > 0.5 ? new THREE.Color(color) : new THREE.Color().setHSL(hue, Math.max(0.18, hsl.s - 0.14), rp.proxy ? Math.max(Math.min(0.42, hsl.l + 0.06), hsl.l) : Math.min(0.42, hsl.l + 0.06));   // 외계 식생·눈 덩어리는 맵이 정한 색 그대로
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
    const u0 = (sp % COLS) / COLS, v0 = 1 - 1 / ROWS - ((sp / COLS) | 0) / ROWS;   // 캔버스 위쪽 = uv 위쪽
    // 아래·안쪽 카드는 어둡게(자기 그림자), 위·바깥은 밝게
    const up = Math.max(0, Math.min(1, 0.5 + (py - cy) / (ry * 1.6))), k = (0.5 + up * 0.5) * (0.62 + d * 0.5) * (0.88 + r() * 0.2) * (rp.proxy ? 1.3 : 1);
    const base4 = rp.P.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const vx_ = px + (ux * a + vx * b) * hs, vy_ = py + (uy * a + vy * b) * hs, vz_ = pz + (uz * a + vz * b) * hs;
      rp.P.push(vx_, vy_, vz_);
      // 둥근 수관 법선: 덩어리 중심 → 정점 (조금 위로)
      _v.set((vx_ - cx) / rx, (vy_ - cy) / ry + 0.25, (vz_ - cz) / rz).normalize();
      rp.N.push(_v.x, _v.y, _v.z);
      rp.C.push(base.r * k, base.g * k, base.b * k);
      rp.U.push(u0 + (a + 1) * 0.5 / COLS, v0 + (b + 1) * 0.5 / ROWS);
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

// 침엽수 한 단(foliage 원뿔: 밑면 반경 r, 높이 h) → 처진 가지 카드 두 겹
function conifer(rp, m, color) {
  proxyShadow(rp, m, -0.45, 1.0);
  m.decompose(_p, _q, _s);
  const cx = _p.x, cz = _p.z, rr = Math.abs(_s.x), h = Math.abs(_s.y), y0 = _p.y - h / 2, r = rp.r;
  _c.set(color); const hsl = {}; _c.getHSL(hsl);
  const base = hsl.l > 0.5 ? new THREE.Color(color) : new THREE.Color().setHSL(hsl.h + (r() - 0.5) * 0.02, Math.max(0.16, hsl.s - 0.16), Math.min(0.4, hsl.l * 1.25 + 0.04));
  const u0 = 0, v0 = 0, du = 1 / COLS, dv = 1 / ROWS;   // 칸 4 (아랫줄 첫 칸)
  const a0 = r() * 6.283;
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 4 : 6, R1 = rr * (ring ? 0.72 : 1.18), yIn = y0 + h * (ring ? 1.0 : 0.72), yOut = y0 + h * (ring ? 0.42 : 0.02), hw = R1 * (ring ? 0.62 : 0.56);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + ring * 0.5 + (r() - 0.5) * 0.3, ca = Math.cos(a), sa = Math.sin(a), k = (ring ? 1.02 : 0.86) * (0.9 + r() * 0.2), dr = (r() - 0.5) * h * 0.1;
      const i0 = rp.P.length / 3;
      // 안쪽(줄기 쪽) 두 점 → 바깥(가지 끝) 두 점
      for (const [rad, yy, sd, lum] of [[0.02, yIn, -1, 0.55], [0.02, yIn, 1, 0.55], [1, yOut + dr, 1, 1.0], [1, yOut + dr, -1, 1.0]]) {
        const px = cx + ca * R1 * rad - sa * hw * sd * (0.35 + rad * 0.65), pz = cz + sa * R1 * rad + ca * hw * sd * (0.35 + rad * 0.65);
        rp.P.push(px, yy, pz);
        _v.set(ca * (0.3 + rad * 0.6) - sa * sd * 0.25, 0.75, sa * (0.3 + rad * 0.6) + ca * sd * 0.25).normalize();
        rp.N.push(_v.x, _v.y, _v.z);
        rp.C.push(base.r * k * lum, base.g * k * lum, base.b * k * lum);
      }
      rp.U.push(u0 + du * 0.5, v0 + dv * 0.5, u0 + du * 0.5, v0 + dv * 0.5 + 0.001, u0 + du, v0 + dv, u0 + du, v0);
      // (안쪽 두 점은 칸 가운데 — 가지가 가운데에서 바깥으로 뻗는 그림의 반쪽을 부채꼴로 쓴다)
      rp.I.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
  }
}

// 채도 높은 초록 덩어리인가 (재질 이름 없이 놓인 덤불·수관 — 바위·눈더미·천막과 구분)
function greenish(color) { _c.set(color); return _c.g > _c.r * 1.12 && _c.g > _c.b * 1.2 && _c.g > 0.05; }

// ── 설치 / 마무리 (World 가 부른다) ──
export function kitBegin(w) {
  if (w._rp) return;
  const rp = (w._rp = { mute: 0, P: [], N: [], C: [], U: [], I: [], r: rng(5521), biome: w.realBiome || "city", w, proxy: w.def.id !== "city", ao: [], aoSeen: new Set() });
  const add0 = w._add, lamp0 = w.lamp;
  rp.restore = () => { w._add = add0; w.lamp = lamp0; };
  const city = w.def.id === "city";   // 네온 시티는 예전 규칙 그대로 (모습이 달라지지 않게)
  w._add = function (key, geo, m, color, uvs, grad) {
    if (rp.mute) return;
    if (!rp.mute) contactAO(rp, key, geo, m);   // 건물·구조물 발치의 접지 음영(한 장의 부드러운 어두운 판 묶음)
    if (key === "foliage" && geo.type === "IcosahedronGeometry") { foliage(rp, m, color); return; }
    if (!city) {
      if (key === "foliage" && geo.type === "ConeGeometry") { conifer(rp, m, color); return; }
      // 재질 이름 없이 놓인 초록 덤불(작은 덩어리)·초록 원뿔 나무
      if (key === "leaf" && (geo.type === "IcosahedronGeometry" || geo.type === "ConeGeometry") && greenish(color)) {
        m.decompose(_p, _q, _s);
        if (Math.max(Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z)) < 7) { if (geo.type === "ConeGeometry") conifer(rp, m, color); else foliage(rp, m, color); return; }
      }
    }
    if (key === "pool" && !this.night) return add0.call(this, key, geo, m, new THREE.Color(color).multiplyScalar(0.3), uvs, grad);   // 낮: 바닥 빛 웅덩이는 햇빛에 묻힌다
    if (key === "shaft" && !city) return add0.call(this, key, geo, m, new THREE.Color(color).multiplyScalar(0.45), uvs, grad);        // 빛줄기 원뿔은 옅은 공기 산란 정도로
    if (key === "glow" && !city) {
      // 공용 규칙: 바닥·천장에 누운 얇은 발광 띠(출발 원·비행로 표시·유도등)는 놀이에 쓰이는 표시라 모양을 그대로 둔다.
      // 서 있는 굵은 네온 막대만 가는 선으로. 작은 발광 조각은 발광 그대로 둔다(칠한 색으로 바꾸지 않는다)
      if (geo.type === "BoxGeometry" || geo.type === "CylinderGeometry") {
        m.decompose(_p, _q, _s);
        const dy = Math.abs(_s.y), flatLying = geo.type === "BoxGeometry" && dy < 0.2 && dy <= Math.abs(_s.x) && dy <= Math.abs(_s.z) && Math.abs(_q.x) < 0.2 && Math.abs(_q.z) < 0.2;
        if (!flatLying) { const s = slim(m, geo, color); if (s) return add0.call(this, key, geo, s.m, s.color, uvs, grad); }
      }
      return add0.call(this, key, geo, m, color, uvs, grad);
    }
    if (key === "glow" && (geo.type === "BoxGeometry" || geo.type === "CylinderGeometry")) {
      const s = slim(m, geo, color); if (s) return add0.call(this, key, geo, s.m, s.color, uvs, grad);
      if (geo.type === "BoxGeometry" && tiny(m, color)) return add0.call(this, "paint", geo, m, new THREE.Color(color).multiplyScalar(0.7), uvs, grad);   // 작은 색 발광 조각(꽃·장식) → 칠한 색
    }
    return add0.call(this, key, geo, m, color, uvs, grad);
  };
  w.lamp = function (x, z, h = 7, color = 0xffe2a8, ry = 0, arm = 1.6) { realLamp(this, x, z, h, color, ry, arm); };
}

// ── 접지 음영(콘택트 AO) ──
// 지면에 서 있는 구조물(높이 1.2m 이상, 바닥이 지면에서 0.45m 안, 한 변 1~70m)마다 발치에 사각에 가까운 부드러운 어두운 판을 깐다. 전부 한 메시 한 드로우 콜(삼각형 2개씩).
// 맵 난수·충돌체는 건드리지 않는다. 경사가 센 곳(판이 땅에 파묻힘)·물 위는 건너뛴다. 정적이라 깜박임 없음
const _aoB = new THREE.Box3();
const AO_MAX = 2200;
function contactAO(rp, key, geo, m) {
  const k = key.split(":")[0];
  if (k === "glow" || k === "pool" || k === "shaft" || k === "glass" || k === "foliage" || k === "leaf" || k === "lit" || k === "shell" || rp.ao.length >= AO_MAX * 6) return;
  const w = rp.w;
  if (!geo.boundingBox) geo.computeBoundingBox();
  _aoB.copy(geo.boundingBox).applyMatrix4(m);
  const ex = _aoB.max.x - _aoB.min.x, ez = _aoB.max.z - _aoB.min.z, eh = _aoB.max.y - _aoB.min.y;
  if (eh < 1.2 || ex < 1 || ez < 1 || ex > 70 || ez > 70 || !isFinite(eh)) return;
  const cx = (_aoB.max.x + _aoB.min.x) / 2, cz = (_aoB.max.z + _aoB.min.z) / 2;
  let gy;
  try { gy = w.h(cx, cz); } catch (_) { return; }
  const dy = _aoB.min.y - gy;
  if (!(dy < 0.45 && dy > -3)) return;
  const hx = ex / 2, hz = ez / 2;
  if (Math.abs(w.h(cx + hx, cz) - w.h(cx - hx, cz)) > 0.5 || Math.abs(w.h(cx, cz + hz) - w.h(cx, cz - hz)) > 0.5) return;
  const id = Math.round(cx * 2) + "," + Math.round(cz * 2) + "," + Math.round(ex) + "," + Math.round(ez);
  if (rp.aoSeen.has(id)) return;
  rp.aoSeen.add(id);
  const pad = Math.min(2.4, 0.5 + Math.min(ex, ez) * 0.1 + Math.min(eh, 12) * 0.05);
  rp.ao.push(cx, gy, cz, hx + pad, hz + pad, Math.min(1, 0.55 + eh * 0.04));
}
let _aoTex = null;
function aoTexture() {
  if (_aoTex) return _aoTex;
  const S = 64, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, r = Math.pow(Math.pow(Math.abs(u), 4) + Math.pow(Math.abs(v), 4), 0.25);   // 모서리가 둥근 사각 거리
    const t = Math.max(0, Math.min(1, (1 - r) / 0.7)), a = t * t * (3 - 2 * t);
    const i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = a * 255;
  }
  _aoTex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  _aoTex.magFilter = THREE.LinearFilter; _aoTex.minFilter = THREE.LinearMipmapLinearFilter; _aoTex.generateMipmaps = true; _aoTex.needsUpdate = true;
  return _aoTex;
}
function buildAO(w, list) {
  const n = list.length / 6;
  if (!n) return;
  const P = new Float32Array(n * 12), U = new Float32Array(n * 8), N = new Float32Array(n * 12), I = new Uint32Array(n * 6);
  for (let q = 0; q < n; q++) {
    const [cx, gy, cz, hx, hz] = [list[q * 6], list[q * 6 + 1], list[q * 6 + 2], list[q * 6 + 3], list[q * 6 + 4]], y = gy + 0.06, o = q * 12, u = q * 8, v = q * 4;
    P.set([cx - hx, y, cz - hz, cx + hx, y, cz - hz, cx + hx, y, cz + hz, cx - hx, y, cz + hz], o);
    U.set([0, 0, 1, 0, 1, 1, 0, 1], u);
    for (let k = 0; k < 4; k++) N[o + k * 3 + 1] = 1;
    I.set([v, v + 2, v + 1, v, v + 3, v + 2], q * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.BufferAttribute(U, 2));
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
  const mat = new THREE.MeshBasicMaterial({ map: aoTexture(), color: w.night ? 0x000000 : 0x0a0c14, transparent: true, opacity: w.night ? 0.3 : 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: true });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.userData.lod = false; mesh.userData.toonDone = true;
  w.scene.add(mesh);
  w.disposables.push(g, mat);
}

export function kitFinish(w) {
  const rp = w._rp; if (!rp) return;
  rp.restore();
  if (rp.ao.length) buildAO(w, rp.ao);
  if (rp.I.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(rp.P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(rp.N, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(rp.C, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(rp.U, 2));
    g.setIndex(rp.I); g.computeBoundingSphere();
    const tex = leafAtlas(), o = leafMat(tex);
    const mat = toonMat(Object.assign({ soft: 1, key: "rpleaf" }, o));
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = !rp.proxy; mesh.receiveShadow = true;
    mesh.userData.lod = false; mesh.userData.toonDone = true;
    w.scene.add(mesh);
    w.disposables.push(g, mat, tex);
  }
  w._rp = null;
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
  if (w.night || w.env.lamps) w.pool(hx, y, hz, h * (w.night ? 1.7 : 1.25), lc, w.night ? (cool ? 0.5 : 0.65) : (cool ? 0.42 : 0.55));   // 밤: 가로등 아래 부드러운 빛 웅덩이를 넓게(방향 가로등 길이 읽히게)
}
