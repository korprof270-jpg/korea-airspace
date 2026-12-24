// 정비소 부품 사진관: 부품·기체 카드 그림을 제품 사진처럼 찍는다 (menu3d.js Thumbs 가 한 번 찍어 dataURL 로 보관 — 화면에서 다시 그리지 않는다)
//  게임 속 모양 그대로(partmodel.js · dronemodel.js)에 PBR 재질 · 스튜디오 환경맵 · 키/필/림 조명 · 바닥 접촉 그림자만 입힌다
//  높음(modelHigh): 소프트박스 환경맵 + 그림자맵 + 모서리 깎기·둥근 단면 + 카본 직조/헤어라인/잔결 텍스처 + 볼트·라벨
//  보통·낮음: 게임 형상 그대로(삼각형 수 동일), 그라디언트 환경맵 + 번짐 그림자, 텍스처 없는 재질
//  빛은 모두 꾸준히 켜진 채 한 장만 찍는다 (깜빡임·움직임 없음). 등급은 아노다이징 색조와 배경에 옅게만 비친다
import * as THREE from "../vendor/three.module.min.js";
import { addParts } from "./partmodel.js";
import { modelHigh } from "./modeltier.js";

const FAR = 100;   // 찍지 않는 슬롯은 멀리 보내 두고 걸러 낸다
const V3 = THREE.Vector3;

// ── 절차 텍스처 (캔버스) ─────────────────────────────────────
function canvas(w, h = w) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function tex(cv, srgb, rx = 1, ry = rx) {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 높이 함수 h(x,y)(0..1, 타일) → 법선맵
function normalFrom(S, hf, k) {
  const [cv, g] = canvas(S), im = g.createImageData(S, S), d = im.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (hf((x + 1) % S, y) - hf((x + S - 1) % S, y)) * k, dy = (hf(x, (y + 1) % S) - hf(x, (y + S - 1) % S)) * k;
    const l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return cv;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// 카본 2×2 능직: 색 · 법선 · 거칠기
function carbonSet() {
  const S = 64, N = 8, c = S / N;
  // 가닥 높이: 세로 가닥/가로 가닥이 두 칸씩 엇갈려 올라온다
  const hf = (x, y) => {
    const ix = Math.floor(x / c), iy = Math.floor(y / c), warp = ((ix + iy) & 3) < 2;
    const u = warp ? (x % c) / c : (y % c) / c;
    return Math.sin(u * Math.PI) * 0.8 + (warp ? 0.1 : 0);
  };
  const [cv, g] = canvas(S), [rv, rg] = canvas(S);
  const im = g.createImageData(S, S), rm = rg.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const ix = Math.floor(x / c), iy = Math.floor(y / c), warp = ((ix + iy) & 3) < 2, h = hf(x, y), i = (y * S + x) * 4;
    const v = 150 + h * 70 + (warp ? 22 : 0);
    im.data[i] = v; im.data[i + 1] = v; im.data[i + 2] = v + 4; im.data[i + 3] = 255;
    const r = 150 - h * 60;   // 가닥 등은 매끈, 골은 거칠다 (G = 거칠기)
    rm.data[i] = 255; rm.data[i + 1] = r; rm.data[i + 2] = 0; rm.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); rg.putImageData(rm, 0, 0);
  return { map: tex(cv, true), normalMap: tex(normalFrom(S, hf, 1.6), false), roughnessMap: tex(rv, false) };
}
// 헤어라인 금속: 한 방향으로 긴 잔줄 (거칠기 + 옅은 법선)
function brushedSet() {
  const S = 128, R = rng(7), line = new Float32Array(S);
  for (let x = 0; x < S; x++) line[x] = R();
  const n2 = new Float32Array(S * S); for (let i = 0; i < n2.length; i++) n2[i] = R();
  const hf = (x, y) => line[x] * 0.75 + n2[((y >> 3) % S) * S + x] * 0.25;
  const [rv, rg] = canvas(S), rm = rg.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, r = 150 + hf(x, y) * 105; rm.data[i] = 255; rm.data[i + 1] = r; rm.data[i + 2] = 255; rm.data[i + 3] = 255; }
  rg.putImageData(rm, 0, 0);
  return { roughnessMap: tex(rv, false), normalMap: tex(normalFrom(S, hf, 0.55), false) };
}
// 사출 플라스틱·고무 잔결
function grainSet() {
  const S = 64, R = rng(31), n = new Float32Array(S * S);
  for (let i = 0; i < n.length; i++) n[i] = R();
  const hf = (x, y) => (n[y * S + x] + n[y * S + ((x + 1) % S)] + n[((y + 1) % S) * S + x]) / 3;
  return { normalMap: tex(normalFrom(S, hf, 1.1), false) };
}
// 배터리 라벨: 띠 두 줄 + 정격 표기 (그림 속 인쇄)
function labelTex(tint) {
  const [cv, g] = canvas(128, 64);
  g.fillStyle = "#d9dde2"; g.fillRect(0, 0, 128, 64);
  g.fillStyle = tint; g.fillRect(0, 0, 128, 15); g.fillRect(0, 56, 128, 8);
  g.fillStyle = "#1b1e24"; g.font = "bold 21px sans-serif"; g.fillText("4S 1500", 8, 40);
  g.font = "9px sans-serif"; g.fillText("14.8V  100C  LiPo", 8, 52);
  g.fillRect(100, 22, 20, 28); g.fillStyle = "#d9dde2"; for (let i = 0; i < 5; i++) g.fillRect(102 + i * 4, 24, 2, 24);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// 가운데에서 밖으로 옅어지는 원 (바닥 빛 웅덩이 · 번짐 그림자)
function radialTex(stops) {
  const [cv, g] = canvas(128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 배경: 어두운 스튜디오 벽 — 위는 어둡고 수평선 근처가 은은히 밝다. 등급 색은 아주 옅게
function backdropTex(tint) {
  const [cv, g] = canvas(64, 128), c = new THREE.Color(tint), mix = (hex, k) => "#" + new THREE.Color(hex).lerp(c, k).getHexString();
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, mix(0x0c1018, 0.02)); gr.addColorStop(0.5, mix(0x1a212e, 0.04)); gr.addColorStop(0.68, mix(0x2a3342, 0.07)); gr.addColorStop(1, mix(0x1c232f, 0.04));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ── 형상 보강 (높음) ─────────────────────────────────────────
// 모서리를 깎은 상자: 면마다 3×3 으로 나눠 가장자리 한 칸을 둥글린다. UV 는 실제 치수 비례(결이 늘어나지 않게)
function bevelBox(w, h, d) {
  const r = Math.min(0.0011, Math.min(w, h, d) * 0.24), g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, H = [w / 2, h / 2, d / 2], v = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < P.count; i++) {
    v[0] = P.getX(i); v[1] = P.getY(i); v[2] = P.getZ(i);
    const n0 = [N.getX(i), N.getY(i), N.getZ(i)];
    for (let a = 0; a < 3; a++) {
      const t = Math.abs(v[a]) / H[a], s = Math.sign(v[a]);
      v[a] = t > 0.9 ? s * H[a] : s * (H[a] - r);                      // 안쪽 줄을 모서리에서 r 만큼 안으로
      q[a] = Math.max(-(H[a] - r), Math.min(H[a] - r, v[a]));
    }
    let nx = v[0] - q[0], ny = v[1] - q[1], nz = v[2] - q[2]; const l = Math.hypot(nx, ny, nz);
    if (l > 1e-9) { nx /= l; ny /= l; nz /= l; } else { nx = n0[0]; ny = n0[1]; nz = n0[2]; }
    P.setXYZ(i, q[0] + nx * r, q[1] + ny * r, q[2] + nz * r); N.setXYZ(i, nx, ny, nz);
    const ax = Math.abs(n0[0]) > 0.5 ? 0 : Math.abs(n0[1]) > 0.5 ? 1 : 2, a1 = ax === 0 ? 2 : 0, a2 = ax === 1 ? 2 : 1;
    U.setXY(i, v[a1] / 0.012, v[a2] / 0.012);
  }
  return g;
}
// 게임 부품의 낮은 다각형 형상을 사진용 고운 형상으로 바꾼다 (같은 치수)
function refine(geo, cache) {
  const p = geo.parameters, t = geo.type;
  if (!p) return geo;
  const key = t + JSON.stringify(p);
  let g = cache.get(key);
  if (g) return g;
  if (t === "BoxGeometry") g = bevelBox(p.width, p.height, p.depth);
  else if (t === "CylinderGeometry") {
    const hex = p.radialSegments === 6 && p.radiusTop > 0.006;   // 육각 판은 일부러 각진 모양
    g = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, hex ? 6 : p.radiusTop < 0.0012 && p.radiusBottom < 0.0012 ? 8 : 32, 1, p.openEnded);
  } else if (t === "TorusGeometry") g = new THREE.TorusGeometry(p.radius, p.tube, 10, 48);
  else if (t === "SphereGeometry") g = new THREE.SphereGeometry(p.radius, 24, 16);
  else g = geo;
  cache.set(key, g);
  return g;
}

// ── 사진관 ───────────────────────────────────────────────────
export class Studio {
  constructor(renderer) {
    this.r = renderer; this.hi = modelHigh();
    this.env = this._env();
    this.T = this.hi ? { carbon: carbonSet(), brushed: brushedSet(), grain: grainSet() } : null;
    this.pool = radialTex([[0, "rgba(255,255,255,0.13)"], [0.45, "rgba(255,255,255,0.045)"], [1, "rgba(255,255,255,0)"]]);
    this.blob = radialTex([[0, "rgba(0,0,0,0.9)"], [0.5, "rgba(0,0,0,0.5)"], [1, "rgba(0,0,0,0)"]]);
    this.back = new Map(); this.geo = new Map(); this.labels = new Map();
    this.unit = { box: new THREE.BoxGeometry(1, 1, 1), plane: new THREE.PlaneGeometry(1, 1) };
  }

  // 스튜디오 환경맵. 높음: 소프트박스(천장·키·필·림)를 둔 방을 구워 쓴다. 보통·낮음: 그라디언트 한 장
  _env() {
    const pm = new THREE.PMREMGenerator(this.r);
    let rt;
    if (this.hi) {
      const sc = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
      const wall = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0x0d1016, side: THREE.BackSide })); wall.scale.setScalar(20); sc.add(wall);
      const panel = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); m.scale.set(w, h, 0.05); m.lookAt(0, 0, 0); sc.add(m); };
      panel(0xffffff, 4.5, 0, 8, 1, 9, 6);          // 천장 소프트박스
      panel(0xfff1e0, 7, -7, 4, 5, 4, 5);        // 키 (왼쪽 앞, 조금 따뜻하게)
      panel(0xdfe9ff, 2, 8, 2, 3, 3, 6);          // 필 (오른쪽, 조금 차갑게)
      panel(0xffffff, 6, 2, 4, -8.5, 7, 1.2);    // 림 (뒤쪽 가는 띠)
      panel(0x5a6270, 1.2, 0, -8, 0, 14, 14);     // 바닥 반사
      rt = pm.fromScene(sc, 0.035);
      sc.traverse((o) => { if (o.material) o.material.dispose(); }); box.dispose();
    } else {
      const [cv, g] = canvas(64, 32), gr = g.createLinearGradient(0, 0, 0, 32);
      gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.3, "#8f97a6"); gr.addColorStop(0.5, "#2a2f3a"); gr.addColorStop(1, "#15181e");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 32);
      g.fillStyle = "#ffffff"; g.fillRect(6, 6, 12, 7); g.fillStyle = "#c9d6ee"; g.fillRect(40, 8, 8, 8);
      const t = new THREE.CanvasTexture(cv); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
      rt = pm.fromEquirectangular(t); t.dispose();
    }
    pm.dispose();
    this._rt = rt;
    return rt.texture;
  }

  // 부품 재질 묶음. 등급 색은 아노다이징 포인트색에 채도를 낮춰 입힌다 (일반 등급 = 건메탈)
  _mats(tint) {
    const T = this.T, hi = this.hi, gc = new THREE.Color(tint), hsl = gc.getHSL({});
    const accent = hsl.s < 0.2 ? new THREE.Color(0x7c8694) : new THREE.Color().setHSL(hsl.h, Math.min(0.6, hsl.s * 0.7), 0.36);
    const S = (o) => new THREE.MeshStandardMaterial(o), rep = (set, n) => { const o = {}; for (const [k, t] of Object.entries(set)) { const c = t.clone(); c.repeat.set(n, n); c.needsUpdate = true; o[k] = c; } return o; };
    const own = [];   // 이 묶음이 따로 만든 텍스처 사본
    const use = (set, n) => { const o = rep(set, n); own.push(...Object.values(o)); return o; };
    const M = {
      // 카본 복합재 외피: 반광 수지 코팅
      frame: hi ? new THREE.MeshPhysicalMaterial({ color: 0x3a3f49, metalness: 0, roughness: 0.55, clearcoat: 0.7, clearcoatRoughness: 0.22, ...use(T.carbon, 1.4), normalScale: new THREE.Vector2(0.5, 0.5) }) : S({ color: 0x2b2f37, metalness: 0, roughness: 0.5 }),
      // 무광 검정 수지·고무
      dark: S({ color: hi ? 0x1b1d22 : 0x2c3038, metalness: 0, roughness: 0.78, ...(hi ? { ...use(T.grain, 3), normalScale: new THREE.Vector2(0.35, 0.35) } : {}) }),
      // 헤어라인 스테인리스·알루미늄
      metal: S({ color: 0x8e959f, metalness: 1, roughness: hi ? 0.5 : 0.34, ...(hi ? { ...use(T.brushed, 1), normalScale: new THREE.Vector2(0.25, 0.25) } : {}) }),
      // 아노다이징 알루미늄 (등급 색조)
      accent: S({ color: accent, metalness: 0.9, roughness: hi ? 0.62 : 0.4, ...(hi ? { ...use(T.brushed, 1), normalScale: new THREE.Vector2(0.15, 0.15) } : {}) }),
      // 표시등 렌즈: 켜진 채 은은하게 (번짐·점멸 없음)
      led: S({ color: 0x5a7486, metalness: 0, roughness: 0.25, emissive: new THREE.Color(0x6fc4e8), emissiveIntensity: 0.75 }),
      // 구리 권선 · 금색 단자
      copper: S({ color: 0xb8713a, metalness: 1, roughness: 0.42 }),
    };
    M.frameIn = M.frame.clone(); M.darkIn = M.dark.clone(); M.frameIn.side = M.darkIn.side = THREE.DoubleSide;
    for (const m of Object.values(M)) m.envMapIntensity = 0.75;
    M._own = own;
    return M;
  }

  // 부품 하나만 따로 세운다: 찍을 슬롯의 부착점만 원점 둘레에 두고 나머지는 멀리 보낸 뒤 걸러 낸다
  _part(slot, v, lv, M) {
    const g = new THREE.Group(), off = [0, FAR, 0], U = this.unit;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    const A = { laser: off, pods: off, belly: off, sensor: off, shield: off, cooler: off, nose: off, fc: off, ant: off, plates: [], motors: [], mr: 0.0135, bw: 0.046 };
    const pair = slot === "missile" || slot === "shield" || slot === "cooler";
    const box = (w, h, d, mat, x, y, z) => { const m = add(U.box, mat, x, y, z); m.scale.set(w, h, d); return m; };
    const cyl = (r, h, mat, x, y, z, r2 = r, n = this.hi ? 32 : 14) => add(this._g(`c${r}|${r2}|${h}|${n}`, () => new THREE.CylinderGeometry(r, r2, h, n)), mat, x, y, z);
    if (slot === "laser") A.laser = [0, 0, 0.02];
    else if (slot === "missile") A.pods = [0.05, 0, 0];
    else if (slot === "battery") A.belly = [0, 0, 0];
    else if (slot === "sensor") A.sensor = [0, 0, 0];
    else if (slot === "shield") A.shield = [0.05, 0, 0];
    else if (slot === "cooler") A.cooler = [0.05, 0, 0];
    else if (slot === "fc") A.fc = [0, 0, 0];
    else if (slot === "ant") A.ant = [0, 0, 0];
    else if (slot === "esc") { A.plates = [[0, 0, 0, 0, 0.05]]; box(0.017, 0.004, 0.06, M.frame, 0, 0.0005, 0); }
    else if (slot === "prop") {
      const r = A.mr; A.motors = [[0, 0, 0]];
      cyl(r * 0.84, 0.0075, M.copper, 0, -0.004, 0); cyl(r * 0.8, 0.0095, M.dark, 0, 0.0035, 0, r); cyl(0.0016, 0.014, M.metal, 0, 0.014, 0);
    }
    else if (slot === "motor") {
      // 모터 본체(받침·권선·벨·축)와 팔 끝: 덧부품이 어디에 붙는지 보이게
      const r = A.mr; A.motors = [[0, 0, 0]];
      cyl(r * 0.96, 0.0035, M.metal, 0, -0.0085, 0); cyl(r * 0.84, 0.0075, M.copper, 0, -0.004, 0);
      cyl(r * 0.8, 0.0095, M.dark, 0, 0.0035, 0, r); cyl(r * 0.5, 0.0012, M.metal, 0, 0.0088, 0);
      cyl(0.0016, 0.012, M.metal, 0, 0.013, 0); cyl(0.003, 0.003, M.metal, 0, 0.0115, 0, 0.003, 6);
      box(0.02, 0.004, 0.05, M.frame, 0, -0.0122, 0.03);
      if (this.hi) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; cyl(0.0012, 0.0012, M.metal, Math.cos(a) * r * 0.5, 0.0098, Math.sin(a) * r * 0.5, 0.0012, 6); }
    } else if (slot === "armor") {
      // 맨 카본 프레임 위에 장갑 한 벌
      const mt = [[-0.058, -0.058], [0.058, -0.058], [-0.058, 0.058], [0.058, 0.058]];
      A.plates = mt.map(([mx, mz]) => [mx * 0.55, 0.0045, mz * 0.55, Math.atan2(mx, mz), Math.hypot(mx, mz) * 0.4]); A.nose = [0, 0.006, -0.047];
      box(0.034, 0.005, 0.09, M.frame, 0, 0.0005, 0); box(0.03, 0.0025, 0.07, M.dark, 0, 0.0045, 0);
      for (const [mx, mz] of mt) {
        box(0.017, 0.004, Math.hypot(mx, mz) * 0.95, M.frame, mx * 0.52, 0.0005, mz * 0.52).rotation.y = Math.atan2(mx, mz);
        cyl(0.012, 0.004, M.frame, mx, 0.0005, mz); cyl(0.0075, 0.0015, M.metal, mx, 0.0032, mz);
      }
    }
    addParts(add, M, A, { [slot]: { v, lv } });
    for (const c of [...g.children]) if (c.position.y > FAR / 2 || (pair && c.position.x < 0)) g.remove(c);
    // 높음: 마무리 (라벨 · 단자)
    if (this.hi && slot === "battery" && (v === "std" || v === "cell")) {
      const L = v === "cell" ? [[0.0058, 0, 0.028, 0.026]] : [[0.0063, -0.0145, 0.018, 0.02], [0.0063, 0.0145, 0.018, 0.02]];
      for (const [y, z, len, wid] of L) { const lab = add(U.plane, this._label(M.accent.color), 0, y, z); lab.rotation.set(-Math.PI / 2, 0, Math.PI / 2); lab.scale.set(len, wid, 1); }
      for (const s of [-1, 1]) { const w = cyl(0.0011, 0.014, s < 0 ? M.dark : M.accent, s * 0.004, 0.001, 0.031); w.rotation.x = Math.PI / 2; }
      box(0.012, 0.006, 0.007, M.copper, 0, 0.001, 0.0405);
    }
    if (this.hi) g.traverse((o) => { if (o.isMesh && o.geometry !== U.plane) { if (o.geometry === U.box) { const s = o.scale; o.geometry = this._g(`bb${s.x}|${s.y}|${s.z}`, () => bevelBox(s.x, s.y, s.z)); s.set(1, 1, 1); } else o.geometry = refine(o.geometry, this.geo); } });
    return g;
  }
  _g(key, mk) { let g = this.geo.get(key); if (!g) this.geo.set(key, (g = mk())); return g; }
  _label(c) {
    const k = c.getHexString(); let m = this.labels.get(k);
    if (!m) this.labels.set(k, (m = new THREE.MeshStandardMaterial({ map: labelTex("#" + k), roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 })));
    return m;
  }

  // 게임 기체(툰 재질)를 PBR 재질로 바꿔 입힌다. 반환: 만든 재질 목록 (찍은 뒤 정리)
  _realify(root) {
    const map = new Map(), hi = this.hi;
    const conv = (s) => {
      if (map.has(s)) return map.get(s);
      let m = s;
      if (s.isMeshToonMaterial) {
        const t = s.toon, D = s.defines || {}, shine = t ? t.spec.value.w : 48, metal = "TOON_METAL" in D, carbon = !!s.normalMap && !metal;
        const o = { color: s.color, map: s.map, normalMap: s.normalMap, vertexColors: s.vertexColors, side: s.side, transparent: s.transparent, opacity: s.opacity, depthWrite: s.depthWrite, alphaTest: s.alphaTest,
          emissive: s.emissive, emissiveMap: s.emissiveMap, emissiveIntensity: Math.min(1, s.emissiveIntensity),
          metalness: metal ? 0.92 : 0, roughness: Math.max(0.2, Math.min(0.88, 0.98 - shine / 150 + (metal ? 0.08 : 0))) };
        if (s.normalMap) o.normalScale = s.normalScale.clone().multiplyScalar(0.8);
        m = hi && carbon ? new THREE.MeshPhysicalMaterial({ ...o, roughness: 0.5, clearcoat: 0.65, clearcoatRoughness: 0.2 }) : new THREE.MeshStandardMaterial(o);
        m.envMapIntensity = 0.75;
      } else if (s.isMeshBasicMaterial && !s.map) {
        // 표시등: 지나치게 밝은 값은 눌러 은은하게
        const c = s.color.clone(), k = Math.max(c.r, c.g, c.b);
        m = new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.25 / Math.max(k, 0.25)), emissive: k > 1.15 ? c.multiplyScalar(1.15 / k) : c, emissiveIntensity: 1, roughness: 0.3, transparent: s.transparent, opacity: s.opacity, side: s.side, depthWrite: s.depthWrite });
      }
      map.set(s, m);
      return m;
    };
    root.traverse((o) => { if (o.isMesh && o.material && !Array.isArray(o.material)) o.material = conv(o.material); });
    return [...map.entries()].filter(([s, m]) => s !== m).map(([, m]) => m);
  }

  // obj 를 바닥에 세우고 제품 사진 한 장을 찍는다. o: { tint 등급 색, az 방위(0 = 정면 -Z), el 올려본 각, pad 여백 }
  _shoot(obj, W, H, o = {}) {
    const r = this.r, hi = this.hi, tint = o.tint || "#a3adbd", az = o.az ?? 0.72, el = o.el ?? 0.5;
    const sc = new THREE.Scene();
    let bg = this.back.get(tint); if (!bg) this.back.set(tint, (bg = backdropTex(tint)));
    sc.background = bg; sc.environment = this.env;
    sc.add(obj); obj.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(obj), c = bb.getCenter(new V3()), sz = bb.getSize(new V3()), rad = sz.length() / 2, y0 = bb.min.y;
    // 카메라: 상자 여덟 꼭짓점이 모두 들어오는 가장 가까운 거리
    const cam = new THREE.PerspectiveCamera(24, W / H, rad * 0.05, rad * 60);
    const dir = new V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const tgt = c.clone(); tgt.y = y0 + sz.y * 0.46;
    cam.position.copy(tgt).addScaledVector(dir, rad * 4); cam.lookAt(tgt); cam.updateMatrixWorld(true);
    const X = new V3(), Y = new V3(), Z = new V3(); cam.matrixWorld.extractBasis(X, Y, Z);
    const th = Math.tan(cam.fov * Math.PI / 360) * (o.pad ?? 0.86), tw = th * cam.aspect, p = new V3();
    let dist = 0;
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).sub(tgt);
      dist = Math.max(dist, Math.abs(p.dot(X)) / tw + p.dot(Z), Math.abs(p.dot(Y)) / th + p.dot(Z));
    }
    cam.position.copy(tgt).addScaledVector(dir, dist); cam.updateMatrixWorld(true);
    // 3점 조명: 키(왼쪽 앞 위, 따뜻) · 필(오른쪽, 차갑고 약하게) · 림(뒤 위, 등급 색이 옅게 섞인 흰빛)
    const at = (a, e, k) => new V3(Math.sin(az + a) * Math.cos(e), Math.sin(e), -Math.cos(az + a) * Math.cos(e)).multiplyScalar(rad * k).add(tgt);
    const key = new THREE.DirectionalLight(0xfff3e4, 1.9); key.position.copy(at(-0.85, 0.95, 5)); key.target.position.copy(tgt);
    const fill = new THREE.DirectionalLight(0xcfdcff, 0.55); fill.position.copy(at(1.1, 0.3, 5)); fill.target.position.copy(tgt);
    const rim = new THREE.DirectionalLight(new THREE.Color(0xffffff).lerp(new THREE.Color(tint), 0.3), 1.1); rim.position.copy(at(Math.PI - 0.5, 0.6, 5)); rim.target.position.copy(tgt);
    sc.add(key, key.target, fill, fill.target, rim, rim.target);
    // 바닥: 빛 웅덩이 + 접촉 그림자 (번짐 원판, 높음은 그림자맵도)
    const R = rad * 5, foot = Math.max(sz.x, sz.z);
    const floor = new THREE.Mesh(this.unit.plane, new THREE.MeshBasicMaterial({ map: this.pool, color: new THREE.Color(0xdfe6f2).lerp(new THREE.Color(tint), 0.12), transparent: true, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(c.x, y0 - rad * 0.004, c.z); floor.scale.set(R, R, 1); floor.renderOrder = -3; sc.add(floor);
    const blob = new THREE.Mesh(this.unit.plane, new THREE.MeshBasicMaterial({ map: this.blob, color: 0x000000, transparent: true, opacity: hi ? 0.5 : 0.72, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.set(c.x, y0 - rad * 0.003, c.z); blob.scale.set(sz.x * 1.25 + foot * 0.25, sz.z * 1.25 + foot * 0.25, 1); blob.renderOrder = -2; sc.add(blob);
    let catcher = null;
    if (hi) {
      key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.blurSamples = 12; key.shadow.bias = -0.0004; key.shadow.normalBias = rad * 0.004;
      Object.assign(key.shadow.camera, { left: -rad * 1.6, right: rad * 1.6, top: rad * 1.6, bottom: -rad * 1.6, near: rad * 0.5, far: rad * 12 }); key.shadow.camera.updateProjectionMatrix();
      obj.traverse((m) => { if (m.isMesh) { m.castShadow = !m.material.transparent; m.receiveShadow = !m.material.transparent; } });
      catcher = new THREE.Mesh(this.unit.plane, new THREE.ShadowMaterial({ opacity: 0.42, depthWrite: false }));
      catcher.rotation.x = -Math.PI / 2; catcher.position.set(c.x, y0 - rad * 0.002, c.z); catcher.scale.set(R, R, 1); catcher.receiveShadow = true; catcher.renderOrder = -1; sc.add(catcher);
    }
    const keep = { tm: r.toneMapping, ex: r.toneMappingExposure, sh: r.shadowMap.enabled, st: r.shadowMap.type };
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92; r.shadowMap.enabled = hi; r.shadowMap.type = THREE.VSMShadowMap;
    r.setSize(W, H, false);
    r.render(sc, cam);
    const url = r.domElement.toDataURL("image/jpeg", 0.9);
    r.toneMapping = keep.tm; r.toneMappingExposure = keep.ex; r.shadowMap.enabled = keep.sh; r.shadowMap.type = keep.st;
    if (key.shadow.map) key.shadow.dispose();
    floor.material.dispose(); blob.material.dispose(); if (catcher) catcher.material.dispose();
    sc.remove(obj);
    return url;
  }

  // 부품 카드 그림. tint = 등급 색
  part(slot, v, lv, tint, W = 300, H = 210) {
    const M = this._mats(tint), g = this._part(slot, v, lv, M);
    const view = { laser: [0.78, 0.42], missile: [0.8, 0.42], armor: [0.5, 0.82], motor: [0.7, 0.5], battery: [0.85, 0.52], sensor: [0.75, 0.3], shield: [0.95, 0.42], cooler: [0.85, 0.5] }[slot] || [0.72, 0.5];
    try { return this._shoot(g, W, H, { tint, az: view[0], el: view[1] }); }
    finally { for (const m of Object.values(M)) if (m.isMaterial) m.dispose(); for (const t of M._own) t.dispose(); }
  }
  // 기체 카드 그림 (프레임 · 캐노피 · 스킨 등): 게임 기체를 PBR 로 바꿔 입혀 찍는다
  drone(d, tint, W = 300, H = 192) {
    const made = this._realify(d);
    try { return this._shoot(d, W, H, { tint, az: 0.62, el: 0.62, pad: 1.12 }); }
    finally { for (const m of made) m.dispose(); }
  }

  dispose() {
    this._rt.dispose(); this.pool.dispose(); this.blob.dispose();
    for (const t of this.back.values()) t.dispose();
    for (const g of this.geo.values()) g.dispose();
    for (const m of this.labels.values()) { m.map.dispose(); m.dispose(); }
    if (this.T) for (const s of Object.values(this.T)) for (const t of Object.values(s)) t.dispose();
    this.unit.box.dispose(); this.unit.plane.dispose();
  }
}
