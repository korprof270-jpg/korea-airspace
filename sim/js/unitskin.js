// 대형 지상·공중 유닛(전차·대공 로봇·거대로봇·전투함)의 외피: 패널 이음선·리벳·때 묻은 결을 그린 공용 텍스처,
// 모서리를 깎은 상자, 금속 재질. 툰 셰이딩으로 바뀐 뒤에도 map·normalMap 과 금속 광택이 살아 있어 "장난감" 느낌을 줄인다
import * as THREE from "../vendor/three.module.min.js";

const N = 512;
let _tex = null;

// 결정적 난수 (매번 같은 무늬)
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function build() {
  const R = rng(7);
  // 높이 맵: 1 = 판 표면, 0 = 이음 홈
  const hc = document.createElement("canvas"); hc.width = hc.height = N;
  const h = hc.getContext("2d");
  h.fillStyle = "#fff"; h.fillRect(0, 0, N, N);
  const col = document.createElement("canvas"); col.width = col.height = N;
  const g = col.getContext("2d");
  g.fillStyle = "#e9ebee"; g.fillRect(0, 0, N, N);

  // 판 나누기: 큰 판을 재귀로 쪼갠다 (타일이 이어지도록 가장자리에도 이음선)
  const panels = [];
  const split = (x, y, w, hh, d) => {
    if (d > 2 || (d > 0 && R() < 0.45) || w < 150 || hh < 150) { panels.push([x, y, w, hh]); return; }
    if (w > hh ? R() < 0.8 : R() < 0.2) { const k = Math.round(w * (0.3 + R() * 0.4)); split(x, y, k, hh, d + 1); split(x + k, y, w - k, hh, d + 1); }
    else { const k = Math.round(hh * (0.3 + R() * 0.4)); split(x, y, w, k, d + 1); split(x, y + k, w, hh - k, d + 1); }
  };
  split(0, 0, N, N, 0);
  for (const [x, y, w, hh] of panels) {
    // 판마다 도장 톤이 조금씩 다르다
    const v = 222 + Math.round((R() - 0.5) * 22);
    g.fillStyle = `rgb(${v},${v + 1},${v + 3})`; g.fillRect(x + 2, y + 2, w - 4, hh - 4);
    // 이음 홈
    g.strokeStyle = "rgba(40,44,52,0.42)"; g.lineWidth = 2; g.strokeRect(x + 1.5, y + 1.5, w - 3, hh - 3);
    h.strokeStyle = "#000"; h.lineWidth = 4; h.strokeRect(x + 1.5, y + 1.5, w - 3, hh - 3);
    // 홈 옆 밝은 모서리 (빛 받는 쪽)
    g.strokeStyle = "rgba(255,255,255,0.3)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 4, y + hh - 4); g.lineTo(x + 4, y + 4); g.lineTo(x + w - 4, y + 4); g.stroke();
    // 리벳 줄
    if (R() < 0.45) {
      const n = Math.max(2, Math.floor(w / 44));
      for (let i = 0; i < n; i++) for (const yy of [y + 9, y + hh - 9]) {
        const xx = x + 10 + (i * (w - 20)) / Math.max(1, n - 1);
        g.fillStyle = "rgba(60,64,72,0.7)"; g.beginPath(); g.arc(xx, yy, 2.4, 0, 7); g.fill();
        g.fillStyle = "rgba(255,255,255,0.6)"; g.beginPath(); g.arc(xx - 0.7, yy - 0.7, 1.1, 0, 7); g.fill();
        h.fillStyle = "#ccc"; h.beginPath(); h.arc(xx, yy, 2.6, 0, 7); h.fill();
      }
    }
    // 점검 해치·환기구
    if (w > 110 && hh > 90 && R() < 0.45) {
      const hw = w * (0.3 + R() * 0.2), hh2 = hh * (0.25 + R() * 0.2), hx = x + (w - hw) * R(), hy = y + (hh - hh2) * R();
      if (R() < 0.5) {   // 환기 슬랫
        for (let k = 0; k < 6; k++) {
          const yy = hy + (k + 0.5) * (hh2 / 6);
          g.fillStyle = "rgba(30,34,40,0.8)"; g.fillRect(hx + 4, yy - 2, hw - 8, 3.5);
          h.fillStyle = "#222"; h.fillRect(hx + 4, yy - 2, hw - 8, 3.5);
        }
      } else {           // 해치 테두리
        g.strokeStyle = "rgba(40,44,52,0.7)"; g.lineWidth = 2; g.strokeRect(hx, hy, hw, hh2);
        h.strokeStyle = "#333"; h.lineWidth = 2.5; h.strokeRect(hx, hy, hw, hh2);
      }
    }
  }
  // 때·긁힘: 홈 아래로 흘러내린 얼룩과 모서리 마모
  for (let i = 0; i < 260; i++) {
    const x = R() * N, y = R() * N, l = 6 + R() * 26;
    g.strokeStyle = `rgba(70,62,50,${0.04 + R() * 0.08})`; g.lineWidth = 1 + R() * 2.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3, y + l); g.stroke();
  }
  for (let i = 0; i < 140; i++) {
    const x = R() * N, y = R() * N;
    g.strokeStyle = `rgba(255,255,255,${0.12 + R() * 0.2})`; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 14, y + (R() - 0.5) * 5); g.stroke();
  }
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);

  // 높이 → 법선
  const hd = h.getImageData(0, 0, N, N).data, nc = document.createElement("canvas"); nc.width = nc.height = N;
  const nx = nc.getContext("2d"), ni = nx.createImageData(N, N), nd = ni.data;
  const H = (x, y) => hd[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 2.2, dy = (H(x, y + 1) - H(x, y - 1)) * 2.2;
    const l = Math.hypot(dx, dy, 1), o = (y * N + x) * 4;
    nd[o] = (-dx / l * 0.5 + 0.5) * 255; nd[o + 1] = (dy / l * 0.5 + 0.5) * 255; nd[o + 2] = (1 / l * 0.5 + 0.5) * 255; nd[o + 3] = 255;
  }
  nx.putImageData(ni, 0, 0);

  const mk = (cv, srgb) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.repeat.set(0.3, 0.3);   // 기하의 월드 UV(단위 m) 기준: 약 3.3m 마다 무늬가 반복
    return t;
  };
  return { map: mk(col, true), normal: mk(nc, false) };
}

// 실사 장갑판(img/hd/skin.jpg — 왼쪽 위: 명암, 오른쪽 위: 법선, 아래: 콘크리트·철판은 textures.js): 받는 대로 같은 캔버스에 덮어 그린다
//  명암은 평균 회색이라 부품 색(정점 색)은 그대로 살고 판금·긁힘·녹 자국만 얹힌다. 못 받으면 예전 무늬 그대로
export const PHOTO = { img: null, wait: [] };
{
  const im = new Image(); im.onload = () => { PHOTO.img = im; for (const f of PHOTO.wait.splice(0)) f(im); };
  im.src = new URL("../img/hd/skin.jpg", import.meta.url).href;
}
export const onPhoto = (f) => { if (PHOTO.img) f(PHOTO.img); else PHOTO.wait.push(f); };
function skinPhoto() {
  onPhoto((im) => {
    const g = _tex.map.image.getContext("2d"), n = _tex.normal.image.getContext("2d");
    g.globalCompositeOperation = "source-over"; g.fillStyle = "#e8ebee"; g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = "hard-light"; g.drawImage(im, 0, 0, 512, 512, 0, 0, N, N); g.globalCompositeOperation = "source-over";
    n.drawImage(im, 512, 0, 512, 512, 0, 0, N, N);
    for (const t of [_tex.map, _tex.normal, ..._rep.values()]) t.needsUpdate = true;
  });
}

export function unitTex() {
  if (_tex) return _tex;
  try { _tex = build(); skinPhoto(); } catch (e) { console.warn("유닛 외피 텍스처 실패", e); _tex = { map: null, normal: null }; }
  return _tex;
}

// 도장 철판(밝은 색) · 기계부(어두운 색) 재질. 툰 변환 때 금속 광택·림 라이트로 바뀐다
// rep: 무늬 반복 밀도(1m 당). 거대로봇처럼 큰 기체는 작게 줘서 판이 커 보이게 한다
const _rep = new Map();
function repTex(t, rep) {
  const k = t.uuid + rep;
  let r = _rep.get(k);
  if (!r) { r = t.clone(); r.repeat.set(rep, rep); r.needsUpdate = true; _rep.set(k, r); }
  return r;
}
// 금속 외피 음영(toon.js 의 env·soft·sheen): 가짜 하늘 반사 + 매끈한 음영 + 넓은 광택 → 툰 밴드만 쓸 때보다 "쇳덩이" 같다
//  어두운 기계부는 반사가 세고, 밝은 도장 철판은 은은하다. 깜박임 없음(보는 각도에 따라서만 변한다)
// fresh: 기체마다 따로 고치는 재질(거대로봇 외피의 피해 발광 등)은 공유하지 않는다. 나머지는 색·밀도별로 공유 → 그리기 호출이 준다
const _amat = new Map();
export function armorMat(c, rep = 0.3, fresh = false) {
  const key = `${new THREE.Color(c).getHex()}|${rep}`;
  if (!fresh) { const hit = _amat.get(key); if (hit) return hit; }
  const col = new THREE.Color(c), T0 = unitTex(), L = col.getHSL({}).l, dark = L < 0.2;
  const T = T0.map ? { map: repTex(T0.map, rep), normal: repTex(T0.normal, rep) } : T0;
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: dark ? 0.5 : 0.38, metalness: dark ? 0.75 : 0.45 });
  if (T.map) { m.map = T.map; m.normalMap = T.normal; m.normalScale = new THREE.Vector2(dark ? 0.5 : 0.9, dark ? 0.5 : 0.9); }
  m.userData.toon = dark
    ? { spec: 0.7, shine: 46, metal: true, rim: 0.35, rimColor: 0xb8c8e0, env: 1.25, soft: 0.6, sheen: 0.3, envEdge: 0.12 }
    : { spec: 0.6, shine: 64, metal: true, rim: 0.3, rimColor: 0xe8f0ff, env: L > 0.55 ? 0.5 : 0.75, soft: 0.6, sheen: 0.22, envEdge: 0.1 };
  if (!fresh) { m.dispose = () => {}; m.userData.shared = true; _amat.set(key, m); }   // 공유 재질: 유닛 하나가 정리될 때 셰이더까지 버리지 않게
  return m;
}
// 정점 색 외피: 흰 바탕 재질 하나를 모든 색 부품이 함께 쓴다 (색은 부품의 userData.vc → mergeStatic 이 정점에 굽는다)
//  → 유닛 한 대의 움직이는 마디마다 "외피 한 덩어리 + 발광 한 덩어리"만 그린다
//  lift: 늘 켜진 아주 약한 자체 밝기(emissive, 0~1 은 아니고 색 값). 해 질 녘·밤에 그림자 쪽이 새까맣게 묻히지 않게 (포탑). 깜박임 없음
const _pm = new Map();
//  self: 칠 색 그대로 조금 스스로 밝다(0~1). 붉은 별빛·밤에도 도장색이 회색·검정으로 죽지 않게 (적 유닛·포탑). 깜박임 없음
export function paintMat(rep = 0.3, lift = 0, self = 0) {
  const key = rep + "|" + lift + "|" + self;
  let m = _pm.get(key);
  if (m) return m;
  const T0 = unitTex();
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.6, vertexColors: true, emissive: lift || 0x000000 });
  if (T0.map) { m.map = repTex(T0.map, rep); m.normalMap = repTex(T0.normal, rep); m.normalScale = new THREE.Vector2(0.8, 0.8); }
  m.userData.toon = { spec: 0.65, shine: 56, metal: true, rim: 0.32, rimColor: 0xd0dcf0, env: 1.0, soft: 0.6, sheen: 0.26, envEdge: 0.11 };
  if (self) Object.assign(m.userData.toon, { env: 0.45, sheen: 0.12, spec: 0.45, rim: 0.2, key: "self" + self, extend: (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${self.toFixed(3)};`); } });
  m.dispose = () => {}; m.userData.shared = true; _pm.set(key, m);
  return m;
}
// 칠: { mat, vc } — 모델 도구(box·cyl 등)가 재질 대신 받아 mesh.userData.vc 에 색을 적는다. 색별로 공유
const _paint = new Map();
export function paint(c, rep = 0.3, lift = 0, self = 0) {
  const col = new THREE.Color(c), key = col.getHex() + "|" + rep + "|" + lift + "|" + self;
  let p = _paint.get(key);
  if (!p) _paint.set(key, (p = { mat: paintMat(rep, lift, self), vc: col }));
  return p;
}
// 도구용: 재질 또는 칠을 받아 메시를 만든다
export function skinMesh(geo, m) {
  if (m.isMaterial) return new THREE.Mesh(geo, m);
  const me = new THREE.Mesh(geo, m.mat); me.userData.vc = m.vc; return me;
}
export function skinTex(rep = 0.3) { const T0 = unitTex(); return T0.map ? { map: repTex(T0.map, rep), normalMap: repTex(T0.normal, rep) } : {}; }
// 예전 외피(금속 음영 없이 툰 밴드만): 이번 개선 범위 밖인 전투기 모델이 쓴다
const _plain = new Map();
export function plainArmorMat(c) {
  const col = new THREE.Color(c), key = col.getHex();
  let m = _plain.get(key);
  if (m) return m;
  const T = unitTex(), dark = col.getHSL({}).l < 0.2;
  m = new THREE.MeshStandardMaterial({ color: col, roughness: dark ? 0.5 : 0.38, metalness: dark ? 0.75 : 0.45 });
  if (T.map) { m.map = T.map; m.normalMap = T.normal; m.normalScale = new THREE.Vector2(dark ? 0.4 : 0.8, dark ? 0.4 : 0.8); }
  m.dispose = () => {}; m.userData.shared = true; _plain.set(key, m);
  return m;
}
// 발광 재질(색 > 1 → 블룸)도 색·세기별로 공유
const _glow = new Map();
export function glowMat(c, k = 2.2) {
  const key = `${new THREE.Color(c).getHex()}|${k}`;
  let m = _glow.get(key);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }); m.dispose = () => {}; _glow.set(key, m); }
  return m;
}

// 모서리를 깎은 상자 (크기별로 공유). UV 는 월드 단위라 패널 무늬 크기가 상자마다 같다
const _geo = new Map();
export function chamferBox(w, h, d) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  let geo = _geo.get(key);
  if (geo) return geo;
  const b = Math.min(0.16, Math.min(w, h, d) * 0.14);
  if (b < 0.02) {
    geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv, pos = geo.attributes.position, nor = geo.attributes.normal;
    for (let i = 0; i < uv.count; i++) {   // 면마다 월드 크기로 UV 를 다시 잡는다
      const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i));
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (ax > 0.5) uv.setXY(i, z, y); else if (ay > 0.5) uv.setXY(i, x, z); else uv.setXY(i, x, y);
    }
  } else {
    const s = new THREE.Shape(), hw = w / 2 - b, hh = h / 2 - b;
    s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh); s.lineTo(-hw, -hh);
    const depth = Math.max(0.001, d - 2 * b);
    geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: 0, bevelSegments: 1, curveSegments: 1 });
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();
  }
  _geo.set(key, geo);
  return geo;
}

// ── 모양 도구 (보스·전차·포탑 모델 공용): 모두 UV 가 월드 단위(m)라 패널 무늬 크기가 고르다. 크기별로 공유 ──
const cache = (key, make) => { let g = _geo.get(key); if (!g) _geo.set(key, (g = make())); return g; };
const fx = (v) => v.toFixed(3);
// 원기둥 (UV: 둘레 × 높이)
export function cylGeo(r1, r2, h, seg = 12) {
  return cache(`cy${fx(r1)}|${fx(r2)}|${fx(h)}|${seg}`, () => {
    const g = new THREE.CylinderGeometry(r1, r2, h, seg), uv = g.attributes.uv, k = Math.PI * 2 * Math.max(r1, r2), n = (seg + 1) * 2;
    for (let i = 0; i < uv.count; i++) { if (i < n) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * h); else uv.setXY(i, uv.getX(i) * r2 * 2, uv.getY(i) * r2 * 2); }
    return g;
  });
}
// 구 (UV: 둘레 기준)
export function sphGeo(r, ws = 14, hs = 10) {
  return cache(`sp${fx(r)}|${ws}|${hs}`, () => {
    const g = new THREE.SphereGeometry(r, ws, hs), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.283 * r, uv.getY(i) * 3.14 * r);
    return g;
  });
}
// 사다리꼴 덩어리: 아래 w0×d0, 위 w1×d1, 높이 h. 위판을 앞뒤(zo)·좌우(xo)로 밀 수 있다 (경사 장갑·쐐기 포탑). 중심은 높이 가운데
export function taperGeo(w0, d0, w1, d1, h, zo = 0, xo = 0) {
  return cache(`tp${fx(w0)}|${fx(d0)}|${fx(w1)}|${fx(d1)}|${fx(h)}|${fx(zo)}|${fx(xo)}`, () => {
    const y0 = -h / 2, y1 = h / 2;
    const P = [[-w0 / 2, y0, -d0 / 2], [w0 / 2, y0, -d0 / 2], [w0 / 2, y0, d0 / 2], [-w0 / 2, y0, d0 / 2],
      [-w1 / 2 + xo, y1, -d1 / 2 + zo], [w1 / 2 + xo, y1, -d1 / 2 + zo], [w1 / 2 + xo, y1, d1 / 2 + zo], [-w1 / 2 + xo, y1, d1 / 2 + zo]];
    return quads(P, [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [6, 7, 3, 2], [5, 6, 2, 1], [7, 4, 0, 3]]);
  });
}
// 꼭짓점 목록 + 네모 면 목록 → 면마다 평평한 법선·월드 UV 를 가진 지오메트리 (면 꼭짓점은 밖에서 볼 때 반시계)
const _qa = new THREE.Vector3(), _qb = new THREE.Vector3(), _qn = new THREE.Vector3(), _qu = new THREE.Vector3(), _qv = new THREE.Vector3();
function quads(P, F) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const f of F) {
    const a = P[f[0]], b = P[f[1]], d = P[f[f.length - 1]];
    _qa.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _qb.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    _qn.crossVectors(_qa, _qb).normalize(); _qu.copy(_qa).normalize(); _qv.crossVectors(_qn, _qu);
    const base = pos.length / 3;
    for (const i of f) { const p = P[i]; pos.push(p[0], p[1], p[2]); nor.push(_qn.x, _qn.y, _qn.z); uv.push((p[0] - a[0]) * _qu.x + (p[1] - a[1]) * _qu.y + (p[2] - a[2]) * _qu.z, (p[0] - a[0]) * _qv.x + (p[1] - a[1]) * _qv.y + (p[2] - a[2]) * _qv.z); }
    for (let k = 1; k < f.length - 1; k++) idx.push(base, base + k, base + k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}
// 옆모습 다각형 pts [[z, y], ...] 을 폭 w 로 밀어낸 덩어리 (경사진 차체·궤도 띠·날개 단면). 가운데가 x=0, 모서리는 bevel 만큼 깎는다
export function profileGeo(pts, w, bevel = 0.06) {
  return cache(`pf${pts.map((p) => fx(p[0]) + "," + fx(p[1])).join(";")}|${fx(w)}|${fx(bevel)}`, () => {
    const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(-z, y) : s.moveTo(-z, y))); s.closePath();
    const b = Math.min(bevel, w * 0.3), depth = Math.max(0.001, w - 2 * b);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0.005, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 1 });
    g.translate(0, 0, -depth / 2); g.rotateY(Math.PI / 2);
    return g;
  });
}
// 위에서 본 다각형 pts [[x, z], ...] 을 두께 h 로 밀어낸 판 (날개·갑판·방패). 가운데가 y=0
export function planGeo(pts, h, bevel = 0.05) {
  return cache(`pl${pts.map((p) => fx(p[0]) + "," + fx(p[1])).join(";")}|${fx(h)}|${fx(bevel)}`, () => {
    const s = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); s.closePath();
    const b = Math.min(bevel, h * 0.3), depth = Math.max(0.001, h - 2 * b);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0.005, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 1 });
    g.translate(0, 0, -depth / 2); g.rotateX(-Math.PI / 2);
    return g;
  });
}
// 회전체: 단면 pts [[반지름, 앞으로 나간 거리], ...] 을 -Z 축(앞)으로 돌린 것 (포신·제퇴기·노즐·원반 선체). up=true 면 +Y 축
export function latheGeo(pts, seg = 12, up = false, flat = false) {
  return cache(`lt${pts.map((p) => fx(p[0]) + "," + fx(p[1])).join(";")}|${seg}|${up ? 1 : 0}|${flat ? 1 : 0}`, () => {
    let g = new THREE.LatheGeometry(pts.map(([r, l]) => new THREE.Vector2(Math.max(r, 0.0001), l)), seg);
    const uv = g.attributes.uv; let rm = 0, L = 0; for (let i = 0; i < pts.length; i++) { rm = Math.max(rm, pts[i][0]); if (i) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); }
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.283 * rm, uv.getY(i) * L);
    if (!up) g.rotateX(-Math.PI / 2);
    if (flat) { const n = g.toNonIndexed(); g.dispose(); g = n; g.computeVertexNormals(); }   // 면마다 각진 음영 (큰 원반 선체·드릴)
    return g;
  });
}

// ── 조립 도구 ──
// m: 재질 또는 칠({ mat, vc } — 정점 색 외피). rz 자리에 회전 순서 문자열("YXZ")을 줄 수도 있다
export function putMesh(p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, ord) { const me = skinMesh(g, m); me.position.set(x, y, z); if (typeof rz === "string") { ord = rz; rz = 0; } me.rotation.set(rx, ry, rz, ord || "XYZ"); me.castShadow = true; p.add(me); return me; }
export function grpAt(p, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }
const HP = Math.PI / 2, UPV = new THREE.Vector3(0, 1, 0), _ra = new THREE.Vector3(), _rb = new THREE.Vector3();
// 크기 s 를 곱해 주는 조립 도구 (숫자는 크기 1 기준으로 쓴다)
export function modelKit(s = 1) {
  const S = (pts) => pts.map(([a, b]) => [a * s, b * s]);
  const K = {
    B: (p, w, h, d, m, x = 0, y = 0, z = 0, rx, ry, rz, ord) => putMesh(p, chamferBox(w * s, h * s, d * s), m, x * s, y * s, z * s, rx, ry, rz, ord),
    C: (p, a, b, h, m, x = 0, y = 0, z = 0, rx, ry, rz, seg = 12) => putMesh(p, cylGeo(a * s, b * s, h * s, seg), m, x * s, y * s, z * s, rx, ry, rz),
    // 사다리꼴: 아래 w0×d0 → 위 w1×d1 (zo: 위판을 뒤로 민 거리)
    T: (p, w0, d0, w1, d1, h, m, x = 0, y = 0, z = 0, rx, ry, rz, zo = 0) => putMesh(p, taperGeo(w0 * s, d0 * s, w1 * s, d1 * s, h * s, zo * s), m, x * s, y * s, z * s, rx, ry, rz),
    // 옆모습 [[z, y]...] 을 폭 w 로
    P: (p, pts, w, m, x = 0, y = 0, z = 0, rx, ry, rz, bev = 0.1) => putMesh(p, profileGeo(S(pts), w * s, bev * s), m, x * s, y * s, z * s, rx, ry, rz),
    // 위에서 본 모양 [[x, z]...] 을 두께 h 로
    W: (p, pts, h, m, x = 0, y = 0, z = 0, rx, ry, rz, bev = 0.06) => putMesh(p, planGeo(S(pts), h * s, bev * s), m, x * s, y * s, z * s, rx, ry, rz),
    // 회전체 [[반지름, 길이]...]: 앞(-Z)으로. up 이면 위(+Y)로
    L: (p, pts, m, x = 0, y = 0, z = 0, rx, ry, rz, seg = 12, up = false, flat = false) => putMesh(p, latheGeo(S(pts), seg, up, flat), m, x * s, y * s, z * s, rx, ry, rz),
    Sp: (p, r, m, x = 0, y = 0, z = 0, seg = 12) => putMesh(p, sphGeo(r * s, seg, Math.max(6, (seg * 3) >> 2)), m, x * s, y * s, z * s),
    G: (p, x = 0, y = 0, z = 0) => grpAt(p, x * s, y * s, z * s),
    // 두 점을 잇는 막대
    R: (p, a, b, r, m, seg = 6) => { _ra.set(a[0], a[1], a[2]); _rb.set(b[0], b[1], b[2]); const len = _ra.distanceTo(_rb), me = putMesh(p, cylGeo(r * s, r * s, len * s, seg), m, (a[0] + b[0]) / 2 * s, (a[1] + b[1]) / 2 * s, (a[2] + b[2]) / 2 * s); me.quaternion.setFromUnitVectors(UPV, _rb.sub(_ra).normalize()); return me; },
    // 유압 실린더: 굵은 통(a 쪽) + 가는 막대(b 쪽)
    Pi: (p, a, b, r, m1, m2) => { const mid = [a[0] + (b[0] - a[0]) * 0.55, a[1] + (b[1] - a[1]) * 0.55, a[2] + (b[2] - a[2]) * 0.55]; K.R(p, a, mid, r, m1, 8); K.R(p, mid, b, r * 0.5, m2, 6); },
    // 포신: (x,y,z) 에서 앞(-Z)으로 길이 len. 포미 보강 → 방열 덮개 → 포신 → 제퇴기(구멍 띠) → 포구
    gun: (p, r, len, m, x = 0, y = 0, z = 0, mTip = null) => {
      K.L(p, [[r * 1.55, 0], [r * 1.55, len * 0.14], [r * 1.2, len * 0.16], [r * 1.2, len * 0.46], [r, len * 0.48], [r, len * 0.8], [r * 1.5, len * 0.81], [r * 1.5, len * 0.9], [r * 1.15, len * 0.91], [r * 1.15, len * 0.94], [r * 1.5, len * 0.95], [r * 1.5, len], [r * 0.7, len], [r * 0.7, len * 0.9]], m, x, y, z, 0, 0, 0, 10);
      if (mTip) K.C(p, r * 0.68, r * 0.68, r * 0.3, mTip, x, y, z - len * 0.9, HP, 0, 0, 8);
    },
    // 환기 슬랫: 어두운 바탕 + 가로살 n 개 (z 면에 붙는다. ry 로 돌린다)
    V: (p, w, h, n, mBase, mSlat, x, y, z, ry = 0, d = 0.14) => { K.B(p, w, h, d * 0.5, mBase, x, y, z, 0, ry, 0); for (let i = 0; i < n; i++) K.B(p, w * 0.92, (h / n) * 0.42, d, mSlat, x, y - h / 2 + (i + 0.5) * (h / n), z, 0.35, ry, 0); },
  };
  return K;
}

// 궤도 한 줄 (옆모습이 알약 꼴인 띠 + 바퀴 n 개 + 윗면 링크 + 겹친 치마 장갑). 중심 x, 길이 len, 높이 h, 폭 w, 가운데 z = cz
export function trackRun(k, m, p, x, w, len, h, cz, n, sx) {
  const { B, C, P } = k, hl = len / 2, e = h * 0.42;
  P(p, [[-hl, h * 0.4], [-hl + e * 0.5, h * 0.08], [-hl + e, 0], [hl - e, 0], [hl - e * 0.5, h * 0.08], [hl, h * 0.4], [hl, h * 0.62], [hl - e * 0.5, h * 0.93], [hl - e, h], [-hl + e, h], [-hl + e * 0.5, h * 0.93], [-hl, h * 0.62]], w, m.rub, x, 0, cz, 0, 0, 0, 0.06);
  const ox = x + sx * (w / 2 + 0.02), wr = h * 0.33, step = (len - e * 2) / (n - 1);
  for (let i = 0; i < n; i++) { const z = cz - hl + e + i * step; C(p, wr, wr, 0.22, m.steel, ox, wr + 0.06, z, 0, 0, HP, 12); C(p, wr * 0.42, wr * 0.42, 0.3, m.dark, ox, wr + 0.06, z, 0, 0, HP, 8); }
  for (const zz of [-1, 1]) { C(p, h * 0.3, h * 0.3, 0.26, m.trim, ox, h * 0.58, cz + zz * (hl - e * 0.75), 0, 0, HP, 10); C(p, h * 0.12, h * 0.12, 0.34, m.rub, ox, h * 0.58, cz + zz * (hl - e * 0.75), 0, 0, HP, 6); }   // 기동륜·유동륜
  const nl = Math.round(len / 0.72);
  for (let i = 0; i < nl; i++) B(p, w + 0.1, 0.12, 0.3, m.dark, x, h + 0.02, cz - hl + e * 0.8 + i * ((len - e * 1.6) / (nl - 1)));
}


// ── 고정 포탑 모델 (combat.js spawnTurret): 받침(여덟 모 기단·기둥·버팀 장갑·발광 고리) + 도는 머리(쐐기 포탑·쌍포·센서) ──
//  머리 중심은 y=2.7, 포구는 머리에서 앞(-Z)으로 2.5m. 팀 색 발광선은 켜진 채 그대로(깜박임 없음). 그리기 4회(받침·머리 × 외피·발광)
//  해 질 녘·밤에도 읽히게(사용자 피드백 "포탑이 너무 어둡다"): 칠을 한 톤 밝게 + 외피에 아주 약한 자체 밝기(LIFT) +
//  팀 색 고리를 굵게 · 기단 띠 · 포신 뿌리 띠 · 조준 센서 렌즈를 키운 발광 포인트 몇 개 (모두 늘 켜짐, 등불처럼 번지지 않게 작게)
const TURRET_LIFT = 0x222a38;
export const FOE_SELF = 0.9;
export function buildTurretModel(color, mergeStatic, tint) {   // tint: 적 포탑 몸통색 (없으면 회색)
  const g = new THREE.Group(), K = modelKit(1), { B, C, T, L, R } = K;
  const P = (c) => (tint === undefined ? paint(c, 0.3, TURRET_LIFT) : paint(c, 0.3, 0, FOE_SELF));
  const TC = (c, k) => P(tint === undefined ? c : new THREE.Color(c).lerp(new THREE.Color(tint), k));
  const body = TC(0xa6b0c2, 0.92), dark = TC(0x6a7488, 0.4), steel = TC(0xa2abbb, 0.25), rub = P(0x2a2e36), hz = P(0xe3ad2a), gl = glowMat(color, 2.2);
  L(g, [[1.95, 0], [1.95, 0.28], [1.6, 0.5], [1.3, 0.55]], dark, 0, 0, 0, 0, 0, 0, 8, true, true);
  L(g, [[1.3, 0.5], [1.02, 1.5], [1.2, 1.76], [1.36, 1.86], [1.36, 2.08], [1.0, 2.2], [0.01, 2.2]], body, 0, 0, 0, 0, 0, 0, 8, true, true);
  for (let i = 0; i < 4; i++) {
    const a = i * HP + 0.785, c = Math.cos(a), s = Math.sin(a);
    T(g, 0.42, 1.0, 0.26, 0.36, 1.3, steel, c * 1.22, 1.15, s * 1.22, 0, HP - a, 0, -0.3);    // 버팀 장갑
    B(g, 0.5, 0.2, 0.5, steel, c * 1.72, 0.36, s * 1.72, 0, -a, 0); C(g, 0.1, 0.1, 0.12, rub, c * 1.72, 0.5, s * 1.72, 0, 0, 0, 6);   // 고정 볼트
  }
  C(g, 1.39, 1.39, 0.14, gl, 0, 1.97, 0, 0, 0, 0, 8);                                           // 팀 색 고리
  C(g, 1.31, 1.31, 0.06, gl, 0, 0.58, 0, 0, 0, 0, 8);                                           // 기단 위 가는 띠 (밤에 받침 윤곽이 묻히지 않게)
  B(g, 0.8, 0.6, 0.5, dark, 0, 0.85, 1.32); B(g, 0.84, 0.1, 0.54, hz, 0, 1.0, 1.32); R(g, [0.2, 1.1, 1.3], [0.3, 2.0, 0.95], 0.06, rub, 5);   // 탄약함 · 전선
  C(g, 0.86, 0.9, 0.36, steel, 0, 2.3, 0, 0, 0, 0, 12);
  const head = grpAt(g, 0, 2.7, 0);
  T(head, 1.5, 1.95, 1.1, 1.25, 0.95, body, 0, 0.02, 0, 0, 0, 0, 0.14);
  B(head, 1.56, 0.2, 2.0, dark, 0, -0.42, 0.02);
  B(head, 1.0, 0.15, 0.08, gl, 0, 0.0, -0.98); for (const x of [-1, 1]) B(head, 0.07, 0.14, 1.3, gl, x * 0.74, 0.12, 0.05, 0, 0, x * 0.2);
  C(head, 0.28, 0.28, 2.3, steel, 0, -0.05, -0.2, 0, 0, HP, 10);
  for (const x of [-1, 1]) {
    B(head, 0.36, 0.62, 1.5, dark, x * 0.98, -0.02, -0.25); K.gun(head, 0.11, 2.0, rub, x * 0.4, -0.02, -0.52); B(head, 0.3, 0.3, 0.7, steel, x * 0.4, -0.02, -0.75);
    C(head, 0.2, 0.2, 0.07, gl, x * 0.4, -0.02, -1.14, HP, 0, 0, 8);                              // 포신 뿌리 띠 (포미 덮개 바로 앞)
  }
  C(head, 0.4, 0.4, 1.3, dark, 0, -0.02, 0.98, 0, 0, HP, 10); for (let i = 0; i < 3; i++) B(head, 0.9, 0.06, 0.1, steel, 0, 0.2 + i * 0.13, 0.86 + i * 0.07);
  B(head, 0.5, 0.2, 0.5, dark, 0.25, 0.58, 0.25); C(head, 0.17, 0.17, 0.1, gl, 0.25, 0.6, -0.02, HP, 0, 0, 8);   // 조준 센서
  R(head, [-0.4, 0.5, 0.5], [-0.5, 1.5, 0.75], 0.03, rub, 4); B(head, 0.1, 0.1, 0.1, gl, -0.5, 1.53, 0.75);
  g.userData.anim = [head];
  if (mergeStatic) mergeStatic(g);
  delete g.userData.anim;
  return { g, head };
}
