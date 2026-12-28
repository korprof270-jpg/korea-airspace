// 드론 외형: 프레임·캐노피·프로펠러·LED·스킨을 조합해 절차적으로 만든다 (전방 = -Z)
import * as THREE from "../vendor/three.module.min.js";
import { toonMat } from "./toon.js";
import { FIGHTER_FRAMES, isFighter, buildFighter } from "./fighters.js";
import { addParts } from "./partmodel.js";
import { mergeStatic } from "./mergemodel.js";
import { hdDroneFor } from "./gfx.js";   // 실사 그래픽: 내 드론 외형을 GLB 로
import { modelHigh } from "./modeltier.js";   // 높음 품질에서만 잔 부품(볼트·배선·유리·날개꼴 프로펠러)을 더한다

export const FRAMES = {
  x: { name: "트루 X", desc: "대칭형 레이싱 프레임" },
  stretch: { name: "스트레치 X", desc: "앞뒤로 긴 고속형" },
  deadcat: { name: "데드캣", desc: "앞 암이 벌어진 촬영형" },
  whoop: { name: "덕트 우프", desc: "프로펠러 가드 일체형" },
  hexa: { name: "헥사콥터", desc: "모터 6개 대형 기체" },
  tri: { name: "트라이콥터", desc: "모터 3개 Y자 기체" },
  ...FIGHTER_FRAMES,
  // ── 추가 프레임 (성능 특성은 garage.js LOOK_FX.frame) ──
  hrace: { name: "H 레이서", desc: "평행한 두 레일에 모터를 단 H자 레이싱 프레임. 공기 저항이 적다" },
  squash: { name: "스쿼시드 X", desc: "옆으로 넓고 앞뒤가 짧은 프레임. 순간 가속이 날카롭다" },
  cinewhoop: { name: "시네우프 덕트", desc: "통 덕트가 프로펠러를 감싼 보호형 촬영 기체" },
  octo: { name: "옥토 X8", desc: "팔마다 위아래로 모터를 겹친 8모터 중량 기체" },
  wedge: { name: "스텔스 웨지", desc: "납작한 쐐기꼴 동체에 모터를 숨긴 저피탐 기체" },
  plus: { name: "플러스 콥터", desc: "앞·뒤·좌·우에 모터를 둔 + 자 정밀 기체" },
  y6: { name: "Y6 코액셜", desc: "Y자 세 팔에 모터 두 개씩, 고장에도 버티는 6모터" },
  lr7: { name: "롱레인지 7인치", desc: "긴 팔과 큰 프로펠러의 장거리 순항형" },
  micro: { name: "마이크로 2.5인치", desc: "작고 가벼운 손바닥 크기. 날래지만 약하다" },
  lowrider: { name: "로우라이더", desc: "모터를 팔 아래에 거꾸로 단 프레임. 프로펠러가 덜 부딪힌다" },
  vtail: { name: "V-테일", desc: "뒤쪽 팔을 V자로 세운 곡예형 프레임" },
};
export const CANOPIES = {
  pod: { name: "유선형 포드", desc: "둥글게 감싼 기본 덮개" },
  racer: { name: "레이싱 캐노피", desc: "뾰족한 오각 쐐기 모양의 레이싱 덮개" },
  battery: { name: "탑 배터리", desc: "배터리를 등에 얹은 실전형 구성" },
  cine: { name: "액션캠 마운트", desc: "앞쪽에 촬영용 액션캠을 단 구성" },
};
export const SKINS = {
  solid: { name: "단색", desc: "프레임색 한 가지로 깔끔하게" }, stripe: { name: "레이싱 스트라이프", desc: "가운데를 가르는 두 줄 레이싱 띠" }, camo: { name: "카모", desc: "얼룩덜룩한 숲 위장 무늬" },
  carbon: { name: "카본", desc: "카본 섬유 직조 무늬, 은은한 광택" }, hazard: { name: "경고 무늬", desc: "공사장 경고 테이프 같은 사선" }, flame: { name: "불꽃", desc: "아래에서 타오르는 핫로드 불꽃" },
  // ── 추가 스킨 ──
  matte: { name: "무광 코팅", desc: "빛 반사를 죽인 무광 도장. 윤곽이 차분하다" },
  chrome: { name: "크롬 미러", desc: "거울처럼 번쩍이는 금속 광택 도금" },
  gradient: { name: "그라데이션", desc: "프레임색에서 포인트색으로 번지는 페이드" },
  neon: { name: "네온 라인", desc: "어두운 차체 위에 스스로 빛나는 네온 줄" },
  digital: { name: "디지털 카모", desc: "픽셀 조각으로 윤곽을 흐리는 군용 위장" },
  checker: { name: "체커 플래그", desc: "결승선 깃발의 흑백 바둑판" },
  tiger: { name: "타이거", desc: "날카롭게 휘는 호랑이 줄무늬" },
  hex: { name: "허니콤", desc: "육각 벌집 구조가 비치는 복합재 무늬" },
  splatter: { name: "페인트 스플래터", desc: "물감을 흩뿌린 스트리트 아트" },
  circuit: { name: "서킷", desc: "기판 회로가 흐르는 사이버 무늬 (회로가 은은히 빛난다)" },
  dazzle: { name: "대즐 위장", desc: "옛 군함의 착시 위장. 방향을 읽기 어렵다" },
  // ── 돌파 작전 헬 완주 전용 (garage.js STRIKE_GIFTS · 살 수 없다) ──
  homeline: { name: "귀환선", desc: "두 번째 오메가를 눕히고 돌아온 편대의 사선 띠" },
  forge: { name: "용광로", desc: "식은 철판 틈으로 쇳물빛이 비친다 (틈이 은은히 빛난다)" },
  chorus: { name: "합창", desc: "어미별의 노래가 번지는 물결 무늬 (물결이 은은히 빛난다)" },
};
// 스킨마다 재질 느낌 (광택·림·발광)
const SKIN_MAT = {
  matte: { spec: 0.04, shine: 8, rim: 0.25 },
  chrome: { spec: 1, shine: 150, rim: 0.95, metal: true },
  neon: { glow: 1.6 },
  circuit: { glow: 0.9 },
  homeline: { spec: 0.75, shine: 80, rim: 0.7 },
  forge: { glow: 1.1, spec: 0.5, shine: 50 },
  chorus: { glow: 1.0 },
  carbon: { spec: 0.6, shine: 70, rim: 0.6 },
};
export const LED_MODES = { solid: "항상 켜짐", blink: "점멸", rainbow: "무지개", off: "끄기", breathe: "숨쉬기", police: "경광등", strobe: "스트로브" };
export const COLOR_PRESETS = [
  { name: "오렌지 블레이즈", frameColor: "#1b1f27", accentColor: "#ff5a1f", propColor: "#21d4fd", ledColor: "#3dff7c" },
  { name: "네온 사이버", frameColor: "#14121f", accentColor: "#ff2bd6", propColor: "#00f0ff", ledColor: "#ff2bd6" },
  { name: "스텔스", frameColor: "#101114", accentColor: "#3a3f47", propColor: "#2b2e33", ledColor: "#ff3030" },
  { name: "태극", frameColor: "#f2f2f2", accentColor: "#cd2e3a", propColor: "#0047a0", ledColor: "#ffffff" },
  { name: "포레스트", frameColor: "#263322", accentColor: "#8bc34a", propColor: "#d4e157", ledColor: "#ffeb3b" },
  { name: "골드 러시", frameColor: "#1a1a1a", accentColor: "#ffc400", propColor: "#fff3c4", ledColor: "#ffc400" },
  // ── 추가 색 조합 (garage.js SHOP.preset 6~15) ──
  { name: "아이스 블루", desc: "서리 낀 흰 차체에 얼음빛 파랑", frameColor: "#e6f2ff", accentColor: "#2fa8ff", propColor: "#bfe6ff", ledColor: "#7fd6ff" },
  { name: "블러드 문", desc: "검붉은 차체와 핏빛 포인트", frameColor: "#1a0608", accentColor: "#d1121f", propColor: "#ff6b6b", ledColor: "#ff2020" },
  { name: "사막 폭풍", desc: "모래색 위장에 짙은 갈색 포인트", frameColor: "#c8a46a", accentColor: "#6b4a22", propColor: "#f1d9a6", ledColor: "#ffb347" },
  { name: "민트 초코", desc: "초콜릿 차체에 상큼한 민트", frameColor: "#3b2a20", accentColor: "#6fffd2", propColor: "#b9fff0", ledColor: "#6fffd2" },
  { name: "로열 퍼플", desc: "깊은 보라에 황금 장식", frameColor: "#1d0f33", accentColor: "#ffcc33", propColor: "#a77bff", ledColor: "#c08cff" },
  { name: "해군 회색", desc: "함정 도색의 차분한 회색", frameColor: "#4d5866", accentColor: "#c9d2dc", propColor: "#8a96a3", ledColor: "#ffffff" },
  { name: "선셋", desc: "보랏빛 저녁 하늘과 노을 주황", frameColor: "#2b1a3d", accentColor: "#ff7a59", propColor: "#ffc36b", ledColor: "#ff4fa0" },
  { name: "독성 라임", desc: "어둠 속에서 튀는 형광 라임", frameColor: "#111a0a", accentColor: "#b6ff00", propColor: "#e4ff7a", ledColor: "#b6ff00" },
  { name: "벚꽃", desc: "연분홍 차체에 진달래색 포인트", frameColor: "#fff0f5", accentColor: "#ff8fb8", propColor: "#ffd1e2", ledColor: "#ff6fa5" },
  { name: "구리 스팀펑크", desc: "그을린 가죽색과 구리 광택", frameColor: "#3a2416", accentColor: "#d98b4a", propColor: "#f2c09a", ledColor: "#ffb070" },
];

// 네온·서킷: 빛나는 줄 (발광 맵에도 같은 그림을 쓴다)
function lines(g, skin, col) {
  g.strokeStyle = col; g.fillStyle = col; g.globalAlpha = 1;
  if (skin === "forge") {
    // 쇳물 틈: 꺾이며 갈라지는 굵고 가는 금 (늘 같은 밝기)
    let s = 41;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.lineJoin = "round";
    for (let i = 0; i < 7; i++) {
      let x = r() * 128, y = -6;
      g.lineWidth = i % 3 ? 1.6 : 3.2; g.beginPath(); g.moveTo(x, y);
      while (y < 134) { x += (r() - 0.5) * 30; y += 10 + r() * 16; g.lineTo(x, y); }
      g.stroke();
    }
  } else if (skin === "chorus") {
    // 노래 물결: 두 곳에서 번지는 동심 호
    for (const [cx, cy] of [[26, 100], [104, 30]]) for (let k = 1; k <= 6; k++) { g.lineWidth = k % 2 ? 2.2 : 1.1; g.globalAlpha = 1 - k * 0.1; g.beginPath(); g.arc(cx, cy, k * 13, 0, Math.PI * 2); g.stroke(); }
    g.globalAlpha = 1; for (const [cx, cy] of [[26, 100], [104, 30]]) { g.beginPath(); g.arc(cx, cy, 3.5, 0, 7); g.fill(); }
  } else if (skin === "neon") {
    g.lineWidth = 3; for (const x of [22, 64, 106]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
    g.lineWidth = 1.5; for (const x of [30, 98]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
  } else {
    let s = 3;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.lineWidth = 1.6;
    for (let i = 0; i < 14; i++) {
      let x = Math.floor(r() * 16) * 8, y = Math.floor(r() * 16) * 8;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { if (k % 2) y += (r() < 0.5 ? -1 : 1) * 16; else x += (r() < 0.5 ? -1 : 1) * 24; g.lineTo(x, y); }
      g.stroke(); g.fillRect(x - 2.5, y - 2.5, 5, 5);
    }
  }
}
function glowTexture(skin, accent) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, 128, 128);
  lines(g, skin, accent);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 격납고 카드용 스킨 견본 (data URL)
export function skinSwatch(skin, base, accent) {
  const t = skinTexture(skin, base, accent);
  if (!t) return null;
  const url = t.image.toDataURL("image/png");
  t.dispose();
  return url;
}

function skinTexture(skin, base, accent) {
  if (skin === "solid") return null;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d");
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  g.fillStyle = accent;
  if (skin === "stripe") { g.fillRect(48, 0, 12, 128); g.fillRect(68, 0, 12, 128); }
  else if (skin === "camo") {
    let s = 5;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      g.globalAlpha = 0.35 + r() * 0.5;
      g.beginPath(); g.ellipse(r() * 128, r() * 128, 8 + r() * 18, 5 + r() * 12, r() * 3, 0, 7); g.fill();
    }
  } else if (skin === "carbon") {
    g.globalAlpha = 0.35;
    for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 8) if (((x + y) / 8) % 2 === 0) g.fillRect(x, y, 8, 8);
  } else if (skin === "hazard") {
    for (let i = -128; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i - 112, 128); g.lineTo(i - 128, 128); g.fill(); }
  } else if (skin === "flame") {
    for (let i = 0; i < 7; i++) {
      const x = i * 20 + 4;
      g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + 2, 70, x + 10, 34 + (i % 3) * 16); g.quadraticCurveTo(x + 16, 80, x + 20, 128); g.fill();
    }
  } else if (skin === "matte") {
    // 무광: 아주 옅은 결만
    g.globalAlpha = 0.06; for (let y = 0; y < 128; y += 4) g.fillRect(0, y, 128, 1);
  } else if (skin === "chrome") {
    // 거울 반사: 밝은 띠가 비스듬히 흐르는 금속 그라데이션
    const gr = g.createLinearGradient(0, 0, 128, 128);
    gr.addColorStop(0, "#f4f8ff"); gr.addColorStop(0.28, base); gr.addColorStop(0.45, "#ffffff"); gr.addColorStop(0.6, base); gr.addColorStop(0.82, "#d6dde8"); gr.addColorStop(1, base);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.globalAlpha = 0.35; g.fillStyle = accent; g.fillRect(0, 60, 128, 4);
  } else if (skin === "gradient") {
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, base); gr.addColorStop(1, accent);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  } else if (skin === "neon" || skin === "circuit") {
    g.fillStyle = "#0b0d14"; g.globalAlpha = 0.55; g.fillRect(0, 0, 128, 128); g.globalAlpha = 1;
    lines(g, skin, accent);
  } else if (skin === "homeline") {
    // 귀환선: 포인트색 굵은 사선 띠 + 흰 가는 줄 둘 + 작은 갈매기 표식
    const band = (x0, w, col, al) => { g.fillStyle = col; g.globalAlpha = al; g.beginPath(); g.moveTo(x0, 128); g.lineTo(x0 + w, 128); g.lineTo(x0 + w + 64, 0); g.lineTo(x0 + 64, 0); g.fill(); };
    for (const o of [-128, 0, 128]) { band(o + 6, 30, accent, 1); band(o + 42, 5, "#f4f6fa", 0.95); band(o + 52, 5, "#f4f6fa", 0.6); }
    g.globalAlpha = 0.9; g.strokeStyle = "#f4f6fa"; g.lineWidth = 2.5; g.lineJoin = "miter";
    for (let k = 0; k < 3; k++) { const y = 96 - k * 12; g.beginPath(); g.moveTo(92, y); g.lineTo(102, y - 8); g.lineTo(112, y); g.stroke(); }
  } else if (skin === "forge" || skin === "chorus") {
    g.fillStyle = skin === "forge" ? "#140c0a" : "#0c0a18"; g.globalAlpha = skin === "forge" ? 0.62 : 0.45; g.fillRect(0, 0, 128, 128); g.globalAlpha = 1;
    if (skin === "forge") { g.strokeStyle = "#000"; g.globalAlpha = 0.5; g.lineWidth = 1; for (let y = 16; y < 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } for (let x = 20; x < 128; x += 44) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); } g.globalAlpha = 1; }   // 철판 이음
    lines(g, skin, accent);
  } else if (skin === "digital") {
    let s = 11;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 8) { const v = r(); if (v < 0.3) { g.globalAlpha = 0.85; g.fillRect(x, y, 8, 8); } else if (v < 0.45) { g.globalAlpha = 0.4; g.fillRect(x, y, 8, 8); } }
  } else if (skin === "checker") {
    for (let y = 0; y < 128; y += 16) for (let x = 0; x < 128; x += 16) if (((x + y) / 16) % 2 === 0) g.fillRect(x, y, 16, 16);
  } else if (skin === "tiger") {
    for (let i = 0; i < 9; i++) {
      const y = i * 15 + 2, w = 6 + (i % 3) * 3;
      g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(40, y + w * 1.6, 72, y + 2); g.quadraticCurveTo(96, y - 4, 128, y + w); g.lineTo(128, y + w + 3); g.quadraticCurveTo(90, y + 4, 70, y + w + 2); g.quadraticCurveTo(36, y + w * 2.4, 0, y + w); g.fill();
    }
  } else if (skin === "hex") {
    g.strokeStyle = accent; g.lineWidth = 2; g.globalAlpha = 0.7;
    const R = 9, H = R * Math.sqrt(3);
    for (let row = -1; row < 10; row++) for (let col = -1; col < 10; col++) {
      const cx = col * R * 1.5, cy = row * H + (col % 2 ? H / 2 : 0);
      g.beginPath(); for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI * 2; g[k ? "lineTo" : "moveTo"](cx + Math.cos(a) * R, cy + Math.sin(a) * R); } g.stroke();
    }
  } else if (skin === "splatter") {
    let s = 23;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const cols = [accent, "#ffffff", accent];
    for (let i = 0; i < 40; i++) { g.fillStyle = cols[i % 3]; g.globalAlpha = 0.6 + r() * 0.4; g.beginPath(); g.arc(r() * 128, r() * 128, 1 + r() * (i % 5 ? 4 : 11), 0, 7); g.fill(); }
  } else if (skin === "dazzle") {
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "#f2f2f2"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 === 2 ? accent : i % 2 ? "#111318" : base; g.beginPath(); g.moveTo(r() * 128, -10); g.lineTo(r() * 128, 140); g.lineTo(r() * 128 + 30, 140); g.lineTo(r() * 128 - 10, -10); g.fill(); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 모터 위치(단위: m, 5인치 기준). [x, z]
function motorLayout(frame) {
  switch (frame) {
    case "stretch": return [[-0.075, -0.1], [0.075, -0.1], [-0.075, 0.1], [0.075, 0.1]];
    case "deadcat": return [[-0.115, -0.06], [0.115, -0.06], [-0.07, 0.1], [0.07, 0.1]];
    case "whoop": return [[-0.075, -0.075], [0.075, -0.075], [-0.075, 0.075], [0.075, 0.075]];
    case "hexa": return [0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; return [Math.cos(a) * 0.14, Math.sin(a) * 0.14]; });
    case "tri": return [[-0.1, -0.07], [0.1, -0.07], [0, 0.12]];
    // 추가 프레임: 세 번째 값 = { y: 모터 높이, inv: 팔 아래 거꾸로, coax: 위아래 겹침, tilt: 옆 기울기 }
    case "hrace": return [[-0.095, -0.09], [0.095, -0.09], [-0.095, 0.09], [0.095, 0.09]];
    case "squash": return [[-0.108, -0.066], [0.108, -0.066], [-0.108, 0.066], [0.108, 0.066]];
    case "cinewhoop": return [[-0.07, -0.07], [0.07, -0.07], [-0.07, 0.07], [0.07, 0.07]];
    case "octo": return [[-0.1, -0.1, { coax: 1 }], [0.1, -0.1, { coax: 1 }], [-0.1, 0.1, { coax: 1 }], [0.1, 0.1, { coax: 1 }]];
    case "wedge": return [[-0.078, -0.07], [0.078, -0.07], [-0.105, 0.085], [0.105, 0.085]];
    case "plus": return [[0, -0.13], [0.12, 0], [0, 0.13], [-0.12, 0]];
    case "y6": return [[-0.11, -0.065, { coax: 1 }], [0.11, -0.065, { coax: 1 }], [0, 0.13, { coax: 1 }]];
    case "lr7": return [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]];
    case "micro": return [[-0.062, -0.062], [0.062, -0.062], [-0.062, 0.062], [0.062, 0.062]];
    case "lowrider": return [[-0.09, -0.085, { inv: 1 }], [0.09, -0.085, { inv: 1 }], [-0.09, 0.085, { inv: 1 }], [0.09, 0.085, { inv: 1 }]];
    case "vtail": return [[-0.1, -0.08], [0.1, -0.08], [-0.07, 0.1, { y: 0.03, tilt: 0.45 }], [0.07, 0.1, { y: 0.03, tilt: -0.45 }]];
    default: return [[-0.085, -0.085], [0.085, -0.085], [-0.085, 0.085], [0.085, 0.085]];
  }
}

// 프레임별 프로펠러 반지름 · 중앙 동체 길이/폭
const PROP_R = { whoop: 0.05, hexa: 0.058, cinewhoop: 0.05, octo: 0.06, plus: 0.055, y6: 0.062, lr7: 0.085, micro: 0.038, squash: 0.06 };
const BODY = { stretch: [0.17, 0.045], hexa: [0.12, 0.1], hrace: [0.2, 0.05], squash: [0.12, 0.06], cinewhoop: [0.11, 0.05], octo: [0.14, 0.07], wedge: [0.16, 0.05], plus: [0.12, 0.05], y6: [0.13, 0.06], lr7: [0.17, 0.05], micro: [0.1, 0.034], vtail: [0.16, 0.045] };

// 전투기형 프레임의 파츠 부착점 (partmodel.js 참고). plates 는 [x, y, z, ry, len]
const FIGHTER_ANCHORS = {
  raptor: { laser: [0, -0.007, -0.1], pods: [0.06, -0.011, 0.03], belly: [0, -0.012, 0.05], sensor: [0, 0.029, 0], shield: [0.148, 0.009, 0.085], cooler: [0.016, 0.025, 0.09], plates: [[0.045, 0.0105, 0.085, 0, 0.05], [-0.045, 0.0105, 0.085, 0, 0.05]], nose: [0, 0.024, -0.13] },
  viper: { laser: [0, -0.006, -0.13], pods: [0.07, 0, 0.07], belly: [0, -0.011, 0.04], sensor: [0, 0.031, -0.035], shield: [0.076, 0.016, -0.078], cooler: [0.02, 0.014, 0.125], plates: [[0.05, 0.0135, 0.075, 0, 0.045], [-0.05, 0.0135, 0.075, 0, 0.045]], nose: [0, 0.026, -0.15] },
  phantom: { laser: [0, -0.004, -0.1], pods: [0.05, -0.005, 0.03], belly: [0, -0.005, 0], sensor: [0, 0.023, 0.03], shield: [0.176, 0.012, 0.055], cooler: [0.022, 0.013, 0.058], plates: [[0.04, 0.0145, -0.06, 0.76, 0.05], [-0.04, 0.0145, -0.06, -0.76, 0.05]], nose: [0, 0.016, -0.12] },
  cross: { laser: [0, -0.012, -0.1], pods: [0.032, 0.004, -0.03], belly: [0, -0.018, 0.03], sensor: [0, 0.033, -0.02], shield: [0.125, 0.012, 0.05], cooler: [0.02, 0.022, 0.06], plates: [[0.014, 0.03, -0.04, 0, 0.05], [-0.014, 0.03, -0.04, 0, 0.05]], nose: [0, 0.03, -0.12] },
};

// ── 공용 자원 (모든 기체가 함께 쓴다: 지오메트리 원형 · 절차 텍스처) ─────────────
// 원형 지오메트리는 mergeStatic 이 기체마다 합친 사본을 만들 때 재료로만 쓰이고, 합쳐지지 않은 것도 공유라 정리하지 않는다 (userData.shared)
const UVU = 0.12;                 // 월드 UV 단위(m): 동체 판 하나가 텍스처 한 장쯤 되게 → 스킨 무늬 크기가 예전과 비슷하다
const GEO = new Map();
function geo(key, mk) { let g = GEO.get(key); if (!g) { g = mk(); g.userData.shared = true; GEO.set(key, g); } return g; }
const f4 = (v) => (+v).toFixed(4);
// 월드 단위 UV 상자 (면마다 실제 크기로 UV → 카본 결·스킨 무늬가 부품 크기와 상관없이 같은 밀도)
function wbox(w, h, d) {
  return geo(`wb${f4(w)}|${f4(h)}|${f4(d)}`, () => {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (ax > 0.5) uv.setXY(i, z / UVU, y / UVU); else if (ay > 0.5) uv.setXY(i, x / UVU, z / UVU); else uv.setXY(i, x / UVU, y / UVU);
    }
    return g;
  });
}
const cylG = (r1, r2, h, n = 12, open = false) => geo(`cy${f4(r1)}|${f4(r2)}|${f4(h)}|${n}|${open}`, () => new THREE.CylinderGeometry(r1, r2, h, n, 1, open));
const sphG = (r, w = 10, h = 7, t0 = 0, t1 = Math.PI) => geo(`sp${f4(r)}|${w}|${h}|${f4(t0)}|${f4(t1)}`, () => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, t0, t1));
const torG = (r, t, a = 6, b = 20) => geo(`to${f4(r)}|${f4(t)}|${a}|${b}`, () => new THREE.TorusGeometry(r, t, a, b));
const latheG = (key, pts, n = 20) => geo(`la${key}`, () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n));
// 판(위에서 본 외곽선 Shape)을 두께 t 로 눕힌다: 모양의 y → -z, 두께는 y 가운데 정렬. UV 는 월드 단위
function slab(key, mkShape, t, bevel = 0.0005, segs = 8) {
  return geo(`sl${key}|${f4(t)}`, () => {
    const b = Math.min(bevel, t * 0.3);
    const g = new THREE.ExtrudeGeometry(mkShape(), { depth: Math.max(0.0002, t - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: segs });
    g.rotateX(-Math.PI / 2); g.translate(0, -(t - 2 * b) / 2, 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / UVU, uv.getY(i) / UVU);
    return g;
  });
}
function roundRect(s, w, l, r, x0 = 0, y0 = 0, hole = false) {
  const p = hole ? new THREE.Path() : s, hw = w / 2, hl = l / 2;
  p.moveTo(x0 - hw + r, y0 - hl); p.lineTo(x0 + hw - r, y0 - hl); p.quadraticCurveTo(x0 + hw, y0 - hl, x0 + hw, y0 - hl + r);
  p.lineTo(x0 + hw, y0 + hl - r); p.quadraticCurveTo(x0 + hw, y0 + hl, x0 + hw - r, y0 + hl);
  p.lineTo(x0 - hw + r, y0 + hl); p.quadraticCurveTo(x0 - hw, y0 + hl, x0 - hw, y0 + hl - r);
  p.lineTo(x0 - hw, y0 - hl + r); p.quadraticCurveTo(x0 - hw, y0 - hl, x0 - hw + r, y0 - hl);
  if (hole) s.holes.push(p);
  return s;
}
// 카본 암: 뿌리 폭 wr → 끝 폭 wt 로 가늘어지고 끝에 둥근 모터 패드(반지름 rp). 넓은 암에는 경량화 구멍
function armShape(L, wr, wt, rp, slot) {
  const s = new THREE.Shape(), x0 = -0.004, h = Math.min(wt / 2, rp * 0.95), xa = L - Math.sqrt(rp * rp - h * h);
  s.moveTo(x0, -wr / 2); s.lineTo(xa, -h);
  s.absarc(L, 0, rp, Math.atan2(-h, xa - L), Math.atan2(h, xa - L), false);
  s.lineTo(x0, wr / 2); s.closePath();
  if (slot) {   // 길쭉한 경량화 구멍 (끝이 둥근 슬롯)
    const a = L * 0.3, b = L - rp - 0.01, hw = Math.min(wr, wt) * 0.2;
    if (b - a > hw * 4) { const p = new THREE.Path(); p.moveTo(a, -hw); p.lineTo(b, -hw); p.absarc(b, 0, hw, -Math.PI / 2, Math.PI / 2, false); p.lineTo(a, hw); p.absarc(a, 0, hw, Math.PI / 2, Math.PI * 1.5, false); s.holes.push(p); }
  }
  // 모터 축 구멍 + 볼트 구멍 넷 (모터를 떼면 보이고, 패드 가장자리에서 빛을 받는다)
  return s;
}
// 배터리 몸통: 글씨가 옆면·윗면에서 길이 방향으로 읽히게 UV 를 다시 잡는다 (앞뒤 끝면은 무늬 없는 포장 부분)
function battGeo(w, h, l) {
  return geo(`batt${f4(w)}|${f4(h)}|${f4(l)}`, () => {
    const g = new THREE.BoxGeometry(w, h, l), uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), u = 0.5 - z / l;
      if (Math.abs(N.getZ(i)) > 0.5) uv.setXY(i, 0.02 + (x / w + 0.5) * 0.04, 0.05 + (y / h + 0.5) * 0.2);
      else if (Math.abs(N.getX(i)) > 0.5) uv.setXY(i, N.getX(i) > 0 ? u : 1 - u, y / h + 0.5);
      else uv.setXY(i, u, N.getY(i) > 0 ? 0.5 - x / w : 0.5 + x / w);
    }
    return g;
  });
}
// 프로펠러 날개: 앞전이 휘어진 날개꼴 외곽 + 뿌리에서 끝으로 줄어드는 비틀림(피치). dir = 회전 방향(±1)
function bladeGeo(R, c, dir) {
  return geo(`bl${f4(R)}|${f4(c)}|${dir}`, () => {
    const r0 = 0.004, s = new THREE.Shape();
    // 꺾은선 외곽 (곡선 분할 없이 11 점 → 날개 하나 40 삼각형 남짓)
    const O = [[r0, -0.3], [0.18, -0.46], [0.45, -0.42], [0.75, -0.3], [0.93, -0.16], [1.0, -0.03], [0.985, 0.12], [0.86, 0.36], [0.55, 0.52], [0.24, 0.54], [r0, 0.3]];
    O.forEach(([x, y], i) => { const X = i === 0 || i === O.length - 1 ? r0 : x * R; i ? s.lineTo(X, y * c) : s.moveTo(X, y * c); });
    s.closePath();
    const t = 0.0011, g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 3 });
    g.translate(0, 0, -t / 2); g.rotateX(-Math.PI / 2);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = Math.min(1, Math.max(0, x / R)), a = dir * (0.5 - 0.32 * k);
      P.setXYZ(i, x, y * Math.cos(a) - z * Math.sin(a) + x * 0.025, y * Math.sin(a) + z * Math.cos(a));
    }
    g.computeVertexNormals();
    return g;
  });
}
// 높음: 진짜 날개꼴 프로펠러 날개 — 앞전이 두껍고 뒤끝이 얇은 단면 + 캠버(휜 윗면) + 끝으로 갈수록 얇아지는 두께 + 뿌리→끝 비틀림.
// 외곽(평면형)은 bladeGeo 와 같고, 길이 6칸 × 폭 5칸으로 면을 나눠 부드럽게 휜다 (날개 하나 약 120 삼각형, 한 번만 만들어 공유)
function bladeGeoHi(R, c, dir) {
  return geo(`blh${f4(R)}|${f4(c)}|${dir}`, () => {
    const r0 = 0.004;
    const EA = [[0, -0.3], [0.18, -0.46], [0.45, -0.42], [0.75, -0.3], [0.93, -0.16], [1.0, -0.03]];
    const EB = [[0, 0.3], [0.24, 0.54], [0.55, 0.52], [0.86, 0.36], [0.985, 0.12], [1.0, -0.03]];
    const at = (E, x) => { for (let i = 1; i < E.length; i++) if (x <= E[i][0] || i === E.length - 1) { const [x0, y0] = E[i - 1], [x1, y1] = E[i], k = Math.min(1, Math.max(0, (x - x0) / (x1 - x0 || 1))); return y0 + (y1 - y0) * k; } return 0; };
    const NS = 6, U = [0, 0.1, 0.28, 0.52, 0.76, 1], M = U.length, pos = [], idx = [];
    for (let i = 0; i <= NS; i++) {
      const t = r0 / R + (1 - r0 / R) * Math.pow(i / NS, 0.85), x = t * R, yA = at(EA, t) * c, yB = at(EB, t) * c;
      const hm = 0.0011 * (1 - 0.55 * t), cam = 0.0013 * (1 - 0.4 * t), a = dir * (0.5 - 0.32 * Math.min(1, t));
      const ca = Math.cos(a), sa = Math.sin(a);
      for (const side of [1, -1]) for (let j = 0; j < M; j++) {
        const u = U[j], zc = cam * 4 * u * (1 - u), th = hm * 2.6 * Math.sqrt(u) * (1 - u);
        const y = zc + side * th * 0.5, z = -(yA + u * (yB - yA));   // 두께 y(위), 현 방향 z (모양의 y → -z)
        pos.push(x, y * ca - z * sa + x * 0.025, y * sa + z * ca);
      }
    }
    const row = M * 2;
    for (let i = 0; i < NS; i++) for (let j = 0; j < M - 1; j++) {
      const a0 = i * row + j, a1 = a0 + 1, b0 = a0 + row, b1 = b0 + 1;   // 윗면
      idx.push(a0, b0, a1, a1, b0, b1);
      const c0 = a0 + M, c1 = a1 + M, d0 = b0 + M, d1 = b1 + M;           // 아랫면 (반대 방향)
      idx.push(c0, c1, d0, c1, d1, d0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();   // uv 는 비워 두되 있어야 허브와 한 덩어리로 합쳐진다
    return g;
  });
}
// 절차 텍스처 (작게, 한 번만)
const TEX = {};
function canvasTex(key, w, h, draw, srgb = true, rep = 1) {
  if (TEX[key]) return TEX[key];
  try {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    draw(cv.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(cv);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4;
    t.dispose = () => {};   // 공유 텍스처: 기체 하나를 정리해도 버리지 않는다
    return (TEX[key] = t);
  } catch (e) { return (TEX[key] = null); }
}
// 2×2 능직 카본: 섬유 다발이 엇갈리며 빛을 받는 결. 색은 곱해지므로 프레임색이 그대로 살아난다
function weaveCell(x, y) { const u = Math.floor(x / 8), v = Math.floor(y / 8); return ((u + v) >> 1) % 2 === 0; }   // 8px 다발, 2칸씩 어긋남
const carbonTex = () => canvasTex("carbon", 64, 64, (g) => {
  const img = g.createImageData(64, 64), d = img.data;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const hor = weaveCell(x, y), f = hor ? (y % 8) / 7 : (x % 8) / 7, along = hor ? (x % 16) / 15 : (y % 16) / 15;
    const v = 150 + 70 * Math.sin(f * Math.PI) + 25 * Math.sin(along * Math.PI * 2) * (hor ? 1 : -1);
    const o = (y * 64 + x) * 4; d[o] = d[o + 1] = d[o + 2] = Math.max(0, Math.min(255, v)); d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, true, 9);
const carbonNorm = () => canvasTex("carbonN", 64, 64, (g) => {
  const img = g.createImageData(64, 64), d = img.data;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const hor = weaveCell(x, y), f = hor ? (y % 8) / 7 - 0.5 : (x % 8) / 7 - 0.5;   // 다발 단면이 둥글게 솟은 법선
    const nx = hor ? 0 : f * 1.3, ny = hor ? -f * 1.3 : 0, l = Math.hypot(nx, ny, 1), o = (y * 64 + x) * 4;
    d[o] = (nx / l * 0.5 + 0.5) * 255; d[o + 1] = (ny / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, false, 9);
// 높음: 카본 결 위에 잔 긁힘·먼지 (색 곱셈 텍스처라 프레임색은 그대로, 법선에도 가는 긁힘)
const carbonTexHi = () => canvasTex("carbonH", 64, 64, (g) => {
  carbonTex(); g.drawImage(TEX.carbon.image, 0, 0);
  let sd = 71; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  g.lineCap = "round";
  for (let i = 0; i < 16; i++) { const x = R() * 64, y = R() * 64, a = R() * 6.28, l = 5 + R() * 15; g.strokeStyle = `rgba(255,255,255,${0.05 + R() * 0.09})`; g.lineWidth = 0.5 + R() * 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(20,16,10,${0.1 + R() * 0.2})`; g.fillRect((R() * 64) | 0, (R() * 64) | 0, 1, 1); }
  const gr = g.createRadialGradient(32, 32, 10, 32, 32, 46); gr.addColorStop(0, "rgba(40,30,20,0)"); gr.addColorStop(1, "rgba(40,30,20,0.16)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);   // 가장자리 손때
}, true, 9);
const carbonNormHi = () => canvasTex("carbonNH", 64, 64, (g) => {
  carbonNorm(); g.drawImage(TEX.carbonN.image, 0, 0);
  let sd = 71; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  g.lineCap = "round";
  for (let i = 0; i < 16; i++) { const x = R() * 64, y = R() * 64, a = R() * 6.28, l = 5 + R() * 15; g.strokeStyle = `rgba(${R() < 0.5 ? "150,128,235" : "108,128,235"},0.55)`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
}, false, 9);
// 전투기형 외피 패널: 이음선·리벳·점검 해치 (높이 → 법선도 같이 만든다). 색은 곱해지므로 프레임색이 그대로
function panelHeight() {
  if (TEX._ph) return TEX._ph;
  const N = 128, h = new Float32Array(N * N).fill(1), col = new Uint8ClampedArray(N * N);
  let sd = 9; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const rects = [[0, 0, 128, 40], [0, 40, 70, 48], [70, 40, 58, 48], [0, 88, 46, 40], [46, 88, 82, 40]];
  for (const [x0, y0, w, hh] of rects) {
    const tone = 222 + Math.floor(R() * 32);
    for (let y = y0; y < y0 + hh; y++) for (let x = x0; x < x0 + w; x++) {
      const e = Math.min(x - x0, y - y0, x0 + w - 1 - x, y0 + hh - 1 - y), i = y * N + x;
      h[i] = e < 1 ? 0.2 : e < 2 ? 0.75 : 1; col[i] = e < 1 ? 120 : e < 2 ? 196 : tone;
      if (e === 4 && (x + y) % 9 === 0) { h[i] = 0.6; col[i] = 150; }   // 리벳 줄
    }
  }
  // 점검 해치 하나
  for (let y = 54; y < 74; y++) for (let x = 14; x < 44; x++) { const e = Math.min(x - 14, y - 54, 43 - x, 73 - y); if (e === 0) { h[y * N + x] = 0.4; col[y * N + x] = 120; } }
  return (TEX._ph = { h, col, N });
}
const panelTex = () => canvasTex("panel", 128, 128, (g) => {
  const { col, N } = panelHeight(), img = g.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = col[i]; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
}, true, 1.6);
const panelNorm = () => canvasTex("panelN", 128, 128, (g) => {
  const { h, N } = panelHeight(), img = g.createImageData(N, N), d = img.data, H = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 1.6, dy = (H(x, y + 1) - H(x, y - 1)) * 1.6, l = Math.hypot(dx, dy, 1), o = (y * N + x) * 4;
    d[o] = (-dx / l * 0.5 + 0.5) * 255; d[o + 1] = (dy / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, false, 1.6);
// 높음: 외피 패널에 배기 그을음 줄무늬 · 도장 벗겨짐 · 점검 문구 (색 곱셈 → 어두운 쪽만, 칩은 밝은 쪽)
const panelTexHi = () => canvasTex("panelH", 128, 128, (g) => {
  panelTex(); g.drawImage(TEX.panel.image, 0, 0);
  let sd = 33; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) { const x = R() * 128, w = 2 + R() * 5; const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "rgba(30,24,16,0)"); gr.addColorStop(0.35 + R() * 0.3, `rgba(30,24,16,${0.1 + R() * 0.14})`); gr.addColorStop(1, "rgba(30,24,16,0)"); g.fillStyle = gr; g.fillRect(x, 0, w, 128); }
  for (let i = 0; i < 46; i++) { const e = R() < 0.5; g.fillStyle = e ? "rgba(255,255,255,0.34)" : "rgba(20,18,16,0.3)"; g.fillRect((R() * 128) | 0, (R() * 128) | 0, 1 + ((R() * 2) | 0), 1); }
  g.fillStyle = "rgba(20,22,26,0.5)"; g.font = "bold 7px sans-serif"; g.fillText("NO STEP", 74, 66); g.font = "5px sans-serif"; g.fillText("ACCESS 4B", 16, 82);
}, true, 1.6);
// 모터 코일: 구리선 감김 줄
const coilTex = () => canvasTex("coil", 64, 8, (g) => {
  for (let x = 0; x < 64; x++) { const k = x % 8; g.fillStyle = k < 1 ? "#3a1c08" : k < 2 ? "#8a4a1c" : `rgb(${200 + (k % 3) * 18},${120 + (k % 3) * 14},${60 + (k % 3) * 8})`; g.fillRect(x, 0, 1, 8); }
  g.fillStyle = "rgba(255,240,220,0.35)"; g.fillRect(0, 3, 64, 1);
});
// 리포 배터리 수축 포장: 어두운 바탕 + 밝은 띠 + 용량 글씨
const battTex = () => canvasTex("batt", 128, 64, (g) => {
  g.fillStyle = "#23262c"; g.fillRect(0, 0, 128, 64);
  const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, "rgba(255,255,255,0.08)"); gr.addColorStop(0.5, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(0,0,0,0.25)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 64);
  g.fillStyle = "#d9dde3"; g.fillRect(0, 22, 128, 18);
  g.fillStyle = "#e8b520"; g.fillRect(0, 40, 128, 3);
  g.fillStyle = "#16181c"; g.font = "bold 13px sans-serif"; g.textBaseline = "middle"; g.fillText("6S 1300", 8, 31.5);
  g.font = "bold 9px sans-serif"; g.fillText("120C", 86, 31.5);
  g.fillStyle = "rgba(255,255,255,0.55)"; g.font = "7px sans-serif"; g.fillText("22.2V LiPo", 8, 12); g.fillText("FPV RACING", 74, 52);
}, true, 1);
// 프로펠러 잔상 원판: 허브 쪽은 비고, 날개 끝 쪽 띠가 진하다 (돌아가지 않는 정적인 그림 → 깜빡임 없음)
const blurTex = () => canvasTex("pblur", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.14, "rgba(255,255,255,0)"); gr.addColorStop(0.2, "rgba(255,255,255,0.55)");
  gr.addColorStop(0.45, "rgba(255,255,255,0.32)"); gr.addColorStop(0.8, "rgba(255,255,255,0.42)"); gr.addColorStop(0.93, "rgba(255,255,255,0.75)"); gr.addColorStop(0.985, "rgba(255,255,255,0.2)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1; for (const r of [24, 34, 44]) { g.beginPath(); g.arc(64, 64, r, 0, 7); g.stroke(); }
});
// 높음: 프로펠러 잔상 두 번째 원판 — 돌아간 호 모양 결 (돌지 않는 정적인 그림이라 깜빡임 없음)
const blurTex2 = () => canvasTex("pblur2", 128, 128, (g) => {
  let sd = 5; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  g.lineCap = "round";
  for (let i = 0; i < 90; i++) { const r = 22 + R() * 40, a0 = R() * 6.28, sw = 0.2 + R() * 0.7; g.strokeStyle = `rgba(255,255,255,${0.06 + R() * 0.2})`; g.lineWidth = 0.6 + R() * 1.2; g.beginPath(); g.arc(64, 64, r, a0, a0 + sw); g.stroke(); }
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.16, "rgba(0,0,0,1)"); gr.addColorStop(0.2, "rgba(0,0,0,0)"); gr.addColorStop(0.97, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,1)");
  g.globalCompositeOperation = "destination-out"; g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
// 작은 색 부품(전선·기판·커넥터 등)은 정점 색 재질 하나로 모아 그린다 (mergeStatic 이 userData.vc 를 정점에 굽는다)
const VC = {
  pcb: new THREE.Color(0x15281e), chip: new THREE.Color(0x0e0f12), gold: new THREE.Color(0xc9a24a), red: new THREE.Color(0xc4202c), black: new THREE.Color(0x141518),
  xt60: new THREE.Color(0xe6b21c), cap: new THREE.Color(0x1c2026), capTop: new THREE.Color(0x9aa2ac), white: new THREE.Color(0xe4e6ea), rubber: new THREE.Color(0x26282c),
  strap: new THREE.Color(0x15171b), steel: new THREE.Color(0xb9c0ca), blue: new THREE.Color(0x2b6fd6),
};
const _q = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);

// look: settings.drone 형태. 반환 Group 의 userData.tick(dt, thrust, time) 로 프로펠러·LED 를 움직인다
// opts.parts: 장착 파츠 { slot: { v, lv } } (garage.partLook) 를 주면 부품 형상을 붙인다 (플레이어 기체)
// 모든 기체는 만든 뒤 같은 재질끼리 합친다(mergeStatic) → 기체 한 대 그리기 호출 15회 안팎
const DRONE_VIS = 1.5;
export function buildDrone(look, scale = 1, opts = {}) {
  const root = new THREE.Group();
  const g = new THREE.Group();
  g.scale.setScalar(scale * DRONE_VIS);   // 겉모습 1.5배 (판정·카메라 거리는 그대로)
  root.add(g);

  const frame = look.frame || "x";
  const fighter = isFighter(frame);
  const HI = modelHigh(), BG = HI ? bladeGeoHi : bladeGeo;   // 높음: 잔 부품 + 날개꼴 프로펠러
  const tex = skinTexture(look.skin, look.frameColor, look.accentColor);
  // 툰 재질: 또렷한 하이라이트와 림 라이트로 작은 기체도 윤곽이 읽히게 한다. 단색 스킨 = 프레임색 카본 직조(결 + 법선)
  const SM = SKIN_MAT[look.skin] || {}, glowTex = SM.glow ? glowTexture(look.skin, look.accentColor) : null;
  const weave = !tex && !fighter ? (HI ? carbonTexHi() : carbonTex()) : null, panel = !tex && fighter ? (HI ? panelTexHi() : panelTex()) : null;
  const frameMat = toonMat({ color: tex ? 0xffffff : look.frameColor, map: tex || weave || panel, spec: SM.spec ?? (weave ? 0.7 : panel ? 0.75 : 0.45), shine: SM.shine ?? (weave ? 70 : panel ? 60 : 40), rim: SM.rim ?? 0.55, metal: !!SM.metal || !!panel,
    ...(weave && carbonNorm() ? { normalMap: HI ? carbonNormHi() : carbonNorm(), normalScale: new THREE.Vector2(0.7, 0.7), env: 0.55, sheen: 0.28, envEdge: 0.14 } : {}),
    ...(panel && panelNorm() ? { normalMap: panelNorm(), normalScale: new THREE.Vector2(0.6, 0.6), env: 0.8, soft: 0.45, sheen: 0.3, envEdge: 0.11 } : {}),
    ...(SM.metal ? { env: 1.1, soft: 0.4, sheen: 0.3 } : {}),
    ...(glowTex ? { emissive: new THREE.Color(1, 1, 1).multiplyScalar(SM.glow), emissiveMap: glowTex } : {}) });
  const accentMat = toonMat({ color: look.accentColor, spec: 0.5, shine: 46, rim: 0.55,
    ...(HI && fighter && panelNorm() ? { map: panelTexHi(), normalMap: panelNorm(), normalScale: new THREE.Vector2(0.5, 0.5), spec: 0.6, shine: 58 } : {}) });   // 높음: 전투기 도색 면(꼬리날개·띠)에도 패널 이음·그을음                               // TPU·캐노피 (반무광 플라스틱)
  const bellMat = toonMat({ color: look.accentColor, spec: 0.95, shine: 90, rim: 0.5, metal: true, env: 0.9, soft: 0.45, sheen: 0.35 });   // 아노다이징 알루미늄 (모터 벨)
  const darkMat = toonMat({ color: 0x23272e, spec: 0.45, shine: 34, rim: 0.42, env: 0.3, envEdge: 0.12 });
  const metalMat = toonMat({ color: 0xc2c9d3, spec: 1, shine: 110, rim: 0.4, metal: true, env: 1.25, soft: 0.5, sheen: 0.35 });
  const detailMat = toonMat({ color: 0xffffff, vertexColors: true, spec: 0.55, shine: 50, rim: 0.3, metal: true, env: 0.45 });
  const propMat = toonMat({ color: look.propColor, transparent: true, opacity: 0.92, spec: 0.7, shine: 70, rim: 0.4 });
  const discMat = new THREE.MeshBasicMaterial({ color: look.propColor, map: blurTex(), transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
  const ledMat = new THREE.MeshBasicMaterial({ color: look.ledColor });
  // 높음 전용: 기판 상태등(꾸준히 켜짐 — 깜빡이지 않는다) · 렌즈 코팅 · 프로펠러 잔상 둘째 원판
  const ledG = HI ? new THREE.MeshBasicMaterial({ color: new THREE.Color(0x40ff80).multiplyScalar(1.5) }) : null;
  const lensCoat = HI ? toonMat({ color: 0x2a1048, spec: 1, shine: 170, rim: 0.5, rimColor: 0xb890ff, env: 1.8, envEdge: 0.06, emissive: new THREE.Color(0x14082a) }) : null;
  const discMat2 = HI ? new THREE.MeshBasicMaterial({ color: look.propColor, map: blurTex2(), transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }) : null;
  const lensMat = toonMat({ color: 0x0a0c16, spec: 1, shine: 130, rim: 0.7, rimColor: 0x9fc8ff, env: 1.5, envEdge: 0.08 });
  const coilMat = toonMat({ color: 0xffffff, map: coilTex(), spec: 0.9, shine: 70, metal: true, rim: 0.3, env: 0.6 });         // 구리 코일
  const battMat = toonMat({ color: 0xffffff, map: battTex(), spec: 0.35, shine: 30, rim: 0.35 });                               // 리포 수축 포장
  const ductMat = accentMat.clone(); ductMat.side = THREE.DoubleSide;                                                            // 얇은 덕트 벽 (안쪽도 보인다)
  const extraMats = [];
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  // put: 부모 p 에 붙인다. mat 자리에 VC 색을 주면 정점 색 재질
  const put = (p, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = mat && mat.isColor ? new THREE.Mesh(geo, detailMat) : new THREE.Mesh(geo, mat);
    if (mat && mat.isColor) m.userData.vc = mat;
    m.position.set(x, y, z); if (rx || ry || rz) m.rotation.set(rx, ry, rz); m.castShadow = true; p.add(m); return m;
  };
  // 두 점 사이 원통 (전선·안테나 동축선)
  const tube = (p, a, b, r, mat, n = 6) => {
    _v1.fromArray(a); _v2.fromArray(b); const L = _v1.distanceTo(_v2);
    const m = put(p, cylG(r, r, L, n), mat); m.position.copy(_v1).add(_v2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(_Y, _v2.sub(_v1).normalize()); return m;
  };

  let motors = motorLayout(frame), propR = PROP_R[frame] || 0.0635;
  const props = [], hubs = [];
  let F = null;
  if (fighter) {
    // 전투기형: 동체·날개·꼬리날개 + 덕트 팬 (fighters.js). 외피는 패널 결이 있는 금속 도장
    const glassMat = toonMat({ color: new THREE.Color(0x5fb8ff).lerp(new THREE.Color(look.ledColor), 0.2).multiplyScalar(0.75), spec: 1, shine: 150, rim: 1, rimColor: 0xd0ecff, env: 1.6, envEdge: 0.07, emissive: new THREE.Color(0x0a2440) });
    const frameIn = frameMat.clone(); frameIn.side = THREE.DoubleSide;
    const darkIn = darkMat.clone(); darkIn.side = THREE.DoubleSide;
    extraMats.push(glassMat, frameIn, darkIn);
    F = buildFighter(frame, add, { frame: frameMat, frameIn, accent: accentMat, dark: darkMat, darkIn, metal: metalMat, led: ledMat, glass: glassMat, detail: put, vc: VC, g }, { kit: look.kit, tier: look.tier | 0, hi: HI });
    motors = F.motors; propR = F.propR;
    motors.forEach((m, i) => {
      const [mx, mz] = m, my = m[2] ?? F.motorY;
      // 덕트 + 모터 + 팬 (팬 날개는 진짜 날개꼴, 허브 앞에 은색 스피너)
      const r = propR;
      add(cylG(r + 0.004, r + 0.004, 0.016, 20, true), frameIn, mx, my, mz);
      add(torG(r + 0.004, 0.0035, 5, 22), accentMat, mx, my + 0.008, mz).rotation.x = Math.PI / 2;
      add(torG(r + 0.004, 0.0025, 4, 22), darkMat, mx, my - 0.008, mz).rotation.x = Math.PI / 2;
      for (let k = 0; k < 3; k++) { const st = add(wbox(r * 1.02, 0.0022, 0.003), darkMat, mx, my - 0.005, mz); st.rotation.y = k * Math.PI * 2 / 3 + 0.3; st.translateX(r * 0.5); }
      add(latheG(`fm${f4(r)}`, [[0.0, -0.006], [0.0095, -0.006], [0.01, -0.001], [0.0088, 0.003], [0, 0.0034]], 14), bellMat, mx, my - 0.001, mz);
      add(sphG(0.0042, 10, 5, 0, Math.PI / 2), metalMat, mx, my + 0.0075, mz);
      const hub = new THREE.Group(); hub.position.set(mx, my + 0.005, mz);
      const n = look.props === 2 ? 3 : 4, dir = i % 2 ? 1 : -1;      // 덕트 팬은 날개를 더 촘촘히
      for (let b = 0; b < n; b++) { const bl = new THREE.Mesh(BG(r * 0.97, r * 0.42, dir), propMat); bl.rotation.y = (b / n) * Math.PI * 2; hub.add(bl); }
      hub.add(new THREE.Mesh(cylG(0.0058, 0.0058, 0.004, 12), propMat));
      const disc = new THREE.Mesh(geo(`ring${f4(r)}`, () => new THREE.RingGeometry(0.006, r, 24, 1)), discMat); disc.rotation.x = -Math.PI / 2; disc.position.set(mx, my + 0.0055, mz);
      g.add(hub, disc);
      if (HI) { const d2 = new THREE.Mesh(geo(`ring${f4(r)}`, () => new THREE.RingGeometry(0.006, r, 24, 1)), discMat2); d2.rotation.x = -Math.PI / 2; d2.position.set(mx, my + 0.0048, mz); g.add(d2); }
      props.push({ hub, dir }); hubs.push(hub);
    });
  }

  // 중앙 동체 크기
  const [bodyLen, bodyW] = BODY[frame] || [0.15, 0.045];
  if (!fighter) {
    // ── 프레임: 카본 아래판(암 위에 겹친 중간판) + 위판 + 알루미늄 스탠드오프 ──
    const cr = Math.min(bodyW, bodyLen) * 0.22;
    if (frame === "wedge") {
      // 쐐기꼴 동체: 앞이 뾰족한 납작 삼각판 두 겹 + 등줄
      const tri = (k) => () => { const s = new THREE.Shape(); s.moveTo(0, 0.12 * k); s.lineTo(0.1 * k, -0.1 * k); s.lineTo(-0.1 * k, -0.1 * k); s.closePath(); return s; };
      add(slab("wedge1", tri(1), 0.005), frameMat, 0, 0.001, 0);
      add(slab("wedge2", tri(0.62), 0.003), frameMat, 0, 0.024, 0.01);
      add(wbox(0.006, 0.006, 0.17), accentMat, 0, 0.028, 0.0);
    } else {
      add(slab(`bp${f4(bodyW)}|${f4(bodyLen)}`, () => roundRect(new THREE.Shape(), bodyW, bodyLen, cr), 0.0042), frameMat, 0, 0.001, 0);
      // 위판: 무게를 줄이는 구멍 둘
      add(slab(`tp${f4(bodyW)}|${f4(bodyLen)}`, () => { const s = roundRect(new THREE.Shape(), bodyW * 0.92, bodyLen * 0.9, cr * 0.9); roundRect(s, bodyW * 0.36, bodyLen * 0.16, 0.003, 0, bodyLen * 0.2, true); roundRect(s, bodyW * 0.36, bodyLen * 0.16, 0.003, 0, -bodyLen * 0.2, true); return s; }, 0.0022), frameMat, 0, 0.026, 0);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (bodyW * 0.5 - 0.0055), z = sz * (bodyLen * 0.5 - 0.009);
      add(cylG(0.0026, 0.0026, 0.022, 8), bellMat, x, 0.0145, z);
      add(cylG(0.0021, 0.0021, 0.0012, 6), metalMat, x, 0.0278, z);   // 위판 볼트 머리
    }
    if (frame === "hrace") for (const sx of [-1, 1]) add(wbox(0.012, 0.008, 0.2), frameMat, sx * 0.042, 0, 0);   // H 레일
    // ── 비행 제어 스택: ESC 판 · FC 판 · 칩 · 콘덴서 ──
    {
      const bw = Math.min(0.03, bodyW * 0.78);
      for (const [y, chips] of [[0.0085, 4], [0.0165, 3]]) {
        put(g, wbox(bw, 0.0016, bw), VC.pcb, 0, y, 0.004);
        for (let k = 0; k < chips; k++) put(g, wbox(bw * 0.2, 0.0014, bw * 0.2), VC.chip, (k % 2 ? 1 : -1) * bw * 0.22, y + 0.0014, 0.004 + (k < 2 ? -1 : 1) * bw * 0.22);
        for (const sx of [-1, 1]) put(g, wbox(0.003, 0.0006, 0.006), VC.gold, sx * bw * 0.42, y + 0.001, 0.004 - bw * 0.3);
      }
      put(g, cylG(0.0042, 0.0042, 0.013, 10), VC.cap, bodyW * 0.18, 0.006, bodyLen / 2 + 0.002, Math.PI / 2);
      put(g, cylG(0.0043, 0.0043, 0.0012, 10), VC.capTop, bodyW * 0.18, 0.006, bodyLen / 2 + 0.0088, Math.PI / 2);
      if (HI) {
        // 기판 위 USB-C 포트 · 상태등 둘(꾸준히 켜짐) · 위판 가운데 볼트 · 모터선 납땜 점
        put(g, wbox(0.0085, 0.0032, 0.0075), VC.steel, -bw * 0.18, 0.0166, 0.004 + bw / 2 + 0.0018);
        put(g, wbox(0.0062, 0.0014, 0.0016), VC.black, -bw * 0.18, 0.0166, 0.004 + bw / 2 + 0.0058);
        for (const sx of [-1, 1]) put(g, wbox(0.0019, 0.0012, 0.0019), ledG, sx * bw * 0.36, 0.0182, 0.004 + bw * 0.38);
        for (const sx of [-1, 1]) put(g, cylG(0.0017, 0.0017, 0.0012, 6), metalMat, sx * (bodyW * 0.46 - 0.004), 0.0275, 0);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, sphG(0.0016, 5, 3, 0, Math.PI / 2), VC.gold, sx * bw * 0.48, 0.0094, 0.004 + sz * bw * 0.46);
      }
    }
    const ductIn = frame === "cinewhoop" ? frameMat.clone() : null;
    if (ductIn) { ductIn.side = THREE.DoubleSide; extraMats.push(ductIn); }

    // ── 암 + 모터 + 프로펠러 (모터마다 작은 그룹: 높이·기울기·겹침을 그 안에서 처리) ──
    const mr = frame === "micro" ? 0.0092 : frame === "lr7" ? 0.0145 : 0.013;
    const aw = frame === "lr7" ? 0.017 : frame === "micro" ? 0.009 : frame === "octo" ? 0.019 : frame === "squash" ? 0.016 : 0.0145;
    const nBlade = (look.props === 2 ? 2 : 3) + (frame === "whoop" ? 1 : frame === "cinewhoop" ? 2 : 0);
    const chord = propR * (frame === "lr7" ? 0.2 : frame === "whoop" || frame === "cinewhoop" ? 0.34 : 0.27);
    const rearLed = [];
    motors.forEach(([mx, mz, o = {}], i) => {
      const my = o.y || 0;
      // 팔: H 레일은 레일 끝에서, 나머지는 중심에서 모터까지. 뿌리가 넓고 끝이 가는 카본판 + 둥근 모터 패드
      const fx = frame === "hrace" ? Math.sign(mx) * 0.042 : 0, fz = frame === "hrace" ? mz : 0;
      const dx = mx - fx, dz = mz - fz, len = Math.hypot(dx, dz), L = Math.hypot(len, my);
      const wr = frame === "hrace" ? aw * 0.9 : aw * 1.25, rp = mr * 1.08, slot = aw >= 0.014 && frame !== "whoop" && frame !== "cinewhoop";
      const ag = new THREE.Group(); ag.position.set(fx, 0, fz); ag.rotation.order = "YZX"; ag.rotation.y = Math.atan2(-dz, dx); ag.rotation.z = Math.atan2(my, len); g.add(ag);
      put(ag, slab(`arm${f4(L)}|${f4(wr)}|${f4(aw)}|${f4(rp)}|${slot}`, () => armShape(L, wr, aw, rp, slot), 0.005, 0.0006, 6), frameMat);
      // 모터 선: 팔 윗면을 따라 동체로 (검은 수축 튜브)
      put(ag, wbox(L * 0.62, 0.0022, 0.0042), darkMat, L * 0.42, 0.0036, 0);
      if (HI) {
        // 모터선 세 가닥(수축 튜브 양끝으로 나와 팔 끝 모터와 동체로) · 흰 케이블타이 셋 · 팔 볼트 둘
        for (const [c, z] of [[VC.red, -0.0017], [VC.black, 0], [VC.white, 0.0017]]) {
          tube(ag, [L * 0.7, 0.0049, z], [L - rp * 1.05, 0.0034, z * 2.2], 0.0006, c, 5);
          tube(ag, [L * 0.12, 0.0049, z], [-0.003, 0.0049, z * 1.6], 0.0006, c, 5);
        }
        for (const k of [0.2, 0.4, 0.6]) put(ag, wbox(0.0011, 0.0036, 0.0058), VC.white, L * k, 0.0036, 0);
        for (const z of [-1, 1]) put(ag, cylG(0.0017, 0.0017, 0.0012, 6), metalMat, L * 0.78, 0.0031, z * wr * 0.2);
      }
      // 뒤쪽 팔 아래 LED 띠 (항상 같은 밝기 — 모드는 사용자가 고른 것만)
      if (mz > 0.01) { put(ag, wbox(L * 0.42, 0.0016, Math.max(0.004, aw * 0.42)), ledMat, L * 0.52, -0.0034, 0); rearLed.push(i); }
      const mg = new THREE.Group(); mg.position.set(mx, my, mz); mg.rotation.z = o.tilt || 0; g.add(mg);
      // up = 1: 팔 위 정방향, -1: 팔 아래 거꾸로 (π 회전 — 거울 배율은 합칠 때 면이 뒤집혀 쓰지 않는다)
      const unit = (up, k) => {
        const u = new THREE.Group(); if (up < 0) u.rotation.z = Math.PI; mg.add(u);
        const dir = (i + k) % 2 ? 1 : -1;
        // 모터: 받침(검정) · 구리 코일이 보이는 틈 · 아노다이징 벨 · 은색 윗면과 볼트 넷 · 축과 프롭 너트
        put(u, latheG(`mb${f4(mr)}`, [[0, 0.0026], [mr * 1.04, 0.0026], [mr * 1.04, 0.0052], [mr * 0.94, 0.0068], [0, 0.0068]], 14), darkMat);
        put(u, cylG(mr * 0.9, mr * 0.9, 0.0042, 16, true), coilMat, 0, 0.0086, 0);
        put(u, latheG(`mbell${f4(mr)}`, [[mr * 0.93, 0.0104], [mr, 0.0112], [mr, 0.0196], [mr * 0.9, 0.0216], [mr * 0.5, 0.0222], [0, 0.0222]], 18), bellMat);
        put(u, cylG(mr * 1.006, mr * 1.006, 0.0009, 18, true), darkMat, 0, 0.0128, 0);
        put(u, cylG(mr * 0.52, mr * 0.52, 0.0012, 12), metalMat, 0, 0.0226, 0);
        for (let b = 0; b < 4; b++) { const a = b * Math.PI / 2 + Math.PI / 4; put(u, cylG(0.0011, 0.0011, 0.0009, 6), darkMat, Math.cos(a) * mr * 0.66, 0.0227, Math.sin(a) * mr * 0.66); }
        put(u, cylG(0.0016, 0.0016, 0.01, 8), metalMat, 0, 0.027, 0);
        put(u, cylG(0.0041, 0.0041, 0.0034, 6), metalMat, 0, 0.0318, 0);
        put(u, sphG(0.0036, 8, 3, 0, Math.PI / 2), metalMat, 0, 0.0334, 0);
        // 프로펠러: 날개꼴 블레이드 + 허브 (허브 그룹 안의 것끼리 한 덩어리로 합쳐진다)
        const hub = new THREE.Group(); hub.position.set(0, 0.0278, 0);
        for (let b = 0; b < nBlade; b++) { const bl = new THREE.Mesh(BG(propR, chord, dir), propMat); bl.rotation.y = (b / nBlade) * Math.PI * 2; hub.add(bl); }
        hub.add(new THREE.Mesh(cylG(0.0064, 0.0064, 0.0046, 10), propMat));
        const disc = new THREE.Mesh(geo(`ring${f4(propR)}`, () => new THREE.RingGeometry(0.0066, propR, 28, 1)), discMat);
        disc.rotation.x = -Math.PI / 2; disc.position.set(0, 0.0279, 0);
        u.add(hub, disc);
        if (HI) {
          const d2 = new THREE.Mesh(geo(`ring${f4(propR)}`, () => new THREE.RingGeometry(0.0066, propR, 28, 1)), discMat2); d2.rotation.x = -Math.PI / 2; d2.position.set(0, 0.0275, 0); u.add(d2);
          // 모터 벨 옆면 냉각 슬롯 여덟 + 프롭 너트 아래 와셔
          for (let b = 0; b < 8; b++) { const a = b * Math.PI / 4; put(u, wbox(0.0016, 0.0052, 0.0011), darkMat, Math.cos(a) * mr * 0.99, 0.0153, Math.sin(a) * mr * 0.99, 0, -a, 0); }
          put(u, cylG(0.0048, 0.0048, 0.0006, 12), metalMat, 0, 0.0292, 0);
        }
        props.push({ hub, dir }); hubs.push(hub);
      };
      if (!o.inv || o.coax) unit(1, 0);
      if (o.inv || o.coax) unit(-1, 1);
      if (frame === "whoop") {
        // 일체형 덕트: 둥근 테 + 얇은 벽
        put(mg, torG(propR + 0.006, 0.0055, 8, 28), accentMat, 0, 0.03, 0, Math.PI / 2);
        put(mg, cylG(propR + 0.006, propR + 0.007, 0.022, 28, true), ductMat, 0, 0.02, 0);
        put(mg, torG(propR + 0.007, 0.0035, 6, 28), frameMat, 0, 0.009, 0, Math.PI / 2);
      } else if (ductIn) {
        // 시네우프: 높은 통 덕트 + 위아래 테 + 십자 가드
        put(mg, cylG(propR + 0.006, propR + 0.008, 0.03, 26, true), ductIn, 0, 0.02, 0);
        for (const [y, t] of [[0.035, 0.004], [0.005, 0.005]]) put(mg, torG(propR + 0.007, t, 6, 26), accentMat, 0, y, 0, Math.PI / 2);
        for (let k = 0; k < 2; k++) { const st = put(mg, wbox((propR + 0.006) * 2, 0.002, 0.003), darkMat, 0, 0.038, 0); st.rotation.y = k * Math.PI / 2 + Math.PI / 4; }
      } else if (frame === "lowrider") {
        // 거꾸로 단 프로펠러 아래 보호 고리
        put(mg, torG(propR + 0.004, 0.0025, 5, 24), accentMat, 0, -0.036, 0, Math.PI / 2);
      }
    });
    if (frame === "tri") { add(wbox(0.01, 0.03, 0.04), accentMat, 0, 0.02, 0.15); add(wbox(0.012, 0.012, 0.016), darkMat, 0, 0.008, 0.13); }   // 꼬리 서보 핀
    if (frame === "squash") for (const sx of [-1, 1]) { const w = add(wbox(0.05, 0.003, 0.02), accentMat, sx * 0.05, 0.004, -0.07); w.rotation.y = sx * 0.4; }   // 앞 스포일러
    if (frame === "octo") { add(wbox(0.05, 0.01, 0.05), darkMat, 0, -0.012, 0.0); for (const sx of [-1, 1]) add(wbox(0.004, 0.03, 0.004), darkMat, sx * 0.03, -0.026, 0); for (const sx of [-1, 1]) add(wbox(0.004, 0.004, 0.12), accentMat, sx * 0.03, -0.041, 0); }   // 착륙 다리
    if (frame === "vtail") { const fin = add(slab("vfin", () => { const s = new THREE.Shape(); s.moveTo(0, 0.0175); s.lineTo(0, -0.0175); s.lineTo(0.03, -0.013); s.lineTo(0.03, 0.002); s.closePath(); return s; }, 0.003), accentMat, 0, 0.028, 0.065); fin.rotation.z = Math.PI / 2; }   // 등 지느러미
    if (frame === "lr7") { put(g, cylG(0.011, 0.011, 0.005, 16), VC.rubber, 0, 0.068, 0.045); put(g, cylG(0.0085, 0.0085, 0.0012, 16), VC.white, 0, 0.0712, 0.045); tube(g, [0, 0.03, 0.045], [0, 0.066, 0.045], 0.0018, darkMat); }   // GPS 퍽 (돛대 위)
    if (frame === "micro") for (const [mx, mz] of motors) add(torG(propR + 0.004, 0.0025, 5, 22), frameMat, mx, 0.026, mz).rotation.x = Math.PI / 2;

    // ── 배터리 + 스트랩 + XT60 리드 (모든 캐노피 공통, 크기·자리만 다르다) ──
    const can = look.canopy || "pod", ls = Math.min(1.25, Math.max(0.7, bodyLen / 0.15));
    const B = { battery: [0.085, 0.027, 0.012], pod: [0.066, 0.023, 0.024], racer: [0.072, 0.018, 0.02], cine: [0.066, 0.023, 0.03] }[can] || [0.075, 0.024, 0.012];
    const bl = B[0] * ls, bh = B[1], bwid = Math.min(0.036, Math.max(0.026, bodyW * 0.8)), bz = B[2] * ls, by = 0.0272 + 0.0012 + bh / 2 + 0.0015;
    put(g, wbox(bwid * 0.9, 0.0016, bl * 0.8), VC.rubber, 0, 0.0285, bz);                                  // 미끄럼 방지 패드
    put(g, battGeo(bwid, bh, bl), battMat, 0, by, bz);
    for (const s of [-1, 1]) put(g, wbox(bwid + 0.001, bh + 0.001, 0.0035), VC.rubber, 0, by, bz + s * (bl / 2 - 0.0012));   // 끝 보호캡
    for (const s of [-0.22, 0.22]) {   // 스트랩 둘: 윗면 · 옆면 · 버클
      const z = bz + s * bl;
      put(g, wbox(bwid + 0.0024, 0.0012, 0.011), VC.strap, 0, by + bh / 2 + 0.0006, z);
      for (const sx of [-1, 1]) put(g, wbox(0.0012, bh + 0.004, 0.011), VC.strap, sx * (bwid / 2 + 0.0006), by - 0.0015, z);
      put(g, wbox(0.009, 0.0016, 0.012), VC.steel, bwid * 0.18, by + bh / 2 + 0.0014, z);
    }
    // 배터리 리드(빨강·검정) → XT60 커넥터(노랑) → 동체 쪽 리드
    const xz = bz + bl / 2 + 0.008, xy = by + bh * 0.1;
    for (const [sx, c] of [[-0.0024, VC.red], [0.0024, VC.black]]) {
      tube(g, [sx, by + bh * 0.25, bz + bl / 2 - 0.002], [sx, xy, xz - 0.006], 0.0014, c);
      tube(g, [sx, xy - 0.002, xz + 0.006], [sx * 1.5, 0.014, bodyLen / 2 - 0.006], 0.0014, c);
    }
    put(g, wbox(0.0105, 0.0065, 0.0125), VC.xt60, 0, xy, xz, -0.4);
    if (HI) {
      // 밸런스 리드: 흰 커넥터 + 가는 선 넷 → 비행 제어 기판, 배터리 모서리 이음 띠, 스트랩 끝 벨크로 꼬리
      put(g, wbox(0.011, 0.0042, 0.0055), VC.white, -bwid * 0.26, xy - 0.001, bz + bl / 2 + 0.0058);
      [VC.red, VC.black, VC.white, VC.xt60].forEach((c, k) => tube(g, [-bwid * 0.26 + (k - 1.5) * 0.0018, xy - 0.001, bz + bl / 2 + 0.0092], [-0.006 + k * 0.004, 0.0167, bodyLen / 2 - 0.012], 0.0005, c, 4));
      for (const sx of [-1, 1]) put(g, wbox(0.0006, 0.0008, bl * 0.94), VC.black, sx * (bwid / 2 + 0.0002), by + bh / 2 - 0.0004, bz);
      for (const s of [-0.22, 0.22]) put(g, wbox(0.0075, 0.0007, 0.009), VC.strap, -bwid * 0.3, by + bh / 2 + 0.0017, bz + s * bl + 0.002);
    }

    // ── FPV 카메라: TPU 옆판 사이에 위로 기운 카메라 + 렌즈 통 + 유리 ──
    const camZ = -bodyLen / 2 + 0.006, camY = 0.0145, tilt = 0.45;
    for (const sx of [-1, 1]) {
      const sp = put(g, slab("tpucam", () => { const s = new THREE.Shape(); s.moveTo(-0.011, -0.012); s.lineTo(-0.011, 0.011); s.lineTo(0.006, 0.012); s.lineTo(0.014, -0.002); s.lineTo(0.009, -0.012); s.closePath(); return s; }, 0.0028, 0.0006, 4), accentMat, sx * (0.0115 + 0.0014), camY, camZ);
      sp.rotation.z = Math.PI / 2;
      put(g, cylG(0.0018, 0.0018, 0.004, 6), metalMat, sx * 0.0145, camY, camZ, 0, 0, Math.PI / 2);   // 카메라 고정 볼트
    }
    const cam = new THREE.Group(); cam.position.set(0, camY, camZ); cam.rotation.x = tilt; g.add(cam);
    put(cam, wbox(0.019, 0.019, 0.017), darkMat);
    put(cam, cylG(0.0075, 0.0078, 0.0085, 16), darkMat, 0, 0, -0.0125, Math.PI / 2);
    put(cam, torG(0.0071, 0.0011, 6, 18), bellMat, 0, 0, -0.0168);
    put(cam, sphG(0.0062, 16, 6, 0, Math.PI / 2.6), lensMat, 0, 0, -0.0158, -Math.PI / 2);
    if (HI) {
      // 렌즈: 초점링 홈 셋 · 보라빛 반사방지 코팅 유리 · 카메라 위 작은 상태등 · 카메라와 스택을 잇는 세 가닥 배선
      for (let k = 0; k < 3; k++) put(cam, torG(0.0077, 0.0004, 4, 16), darkMat, 0, 0, -0.0102 - k * 0.0026);
      put(cam, cylG(0.0033, 0.0033, 0.0005, 16), lensCoat, 0, 0, -0.0221, Math.PI / 2);
      put(cam, torG(0.0034, 0.0005, 4, 14), metalMat, 0, 0, -0.0222);
      put(cam, wbox(0.0017, 0.0011, 0.0017), ledG, 0.0062, 0.0098, 0.003);
      for (const [c, x] of [[VC.red, -0.003], [VC.black, 0], [VC.white, 0.003]]) tube(g, [x, camY - 0.004, camZ + 0.006], [x * 1.4, 0.0172, camZ + 0.034], 0.0007, c, 5);
    }

    // ── 캐노피별 앞쪽 부품 ──
    switch (can) {
      case "racer": {   // 낮은 오각 쐐기 덮개가 카메라 뒤를 감싼다
        const c = add(new THREE.ConeGeometry(0.026, 0.07, 5), accentMat, 0, 0.034, -bodyLen * 0.2);
        c.rotation.x = -Math.PI / 2; c.scale.set(1, 1, 0.42); c.rotation.z = Math.PI / 5;
        break;
      }
      case "battery": {   // 열린 스택: 카메라 위 작은 TPU 차양만
        put(g, wbox(0.026, 0.0025, 0.016), accentMat, 0, 0.0305, camZ + 0.004, 0.25);
        break;
      }
      case "cine": {   // 액션캠: 위판 앞에 TPU 받침 + 카메라 몸통 + 큰 렌즈
        put(g, wbox(0.03, 0.006, 0.024), accentMat, 0, 0.031, -bodyLen * 0.26);
        const gp = new THREE.Group(); gp.position.set(0, 0.048, -bodyLen * 0.27); gp.rotation.x = 0.18; g.add(gp);
        put(gp, wbox(0.042, 0.03, 0.022), darkMat);
        put(gp, wbox(0.0425, 0.004, 0.0222), accentMat, 0, 0.012, 0);
        put(gp, cylG(0.0085, 0.0095, 0.008, 18), darkMat, -0.008, -0.002, -0.014, Math.PI / 2);
        put(gp, sphG(0.0075, 16, 6, 0, Math.PI / 2.8), lensMat, -0.008, -0.002, -0.0175, -Math.PI / 2);
        put(gp, wbox(0.012, 0.008, 0.001), VC.chip, 0.011, 0.004, -0.0112);
        put(gp, cylG(0.0018, 0.0018, 0.0012, 8), ledMat, 0.015, 0.009, -0.0112, Math.PI / 2);
        break;
      }
      default: {   // 유선형 포드: 카메라와 스택 앞쪽을 감싼 둥근 TPU 덮개
        const c = add(sphG(1, 20, 10, 0, Math.PI / 2), accentMat, 0, 0.026, -bodyLen * 0.2);
        c.scale.set(bodyW * 0.42 + 0.004, 0.017, bodyLen * 0.27);
      }
    }
  }
  // ── 영상 송신(VTX) 안테나 + 수신기 안테나 ──
  let tail;
  if (fighter) {
    // 기수 아래 FPV 카메라 렌즈, 등 안테나 둘
    const [nx, ny, nz] = F.nose;
    const lens = add(cylG(0.006, 0.006, 0.01, 12), darkMat, nx, ny - 0.006, nz + 0.03); lens.rotation.x = Math.PI / 2 - 0.3;
    add(sphG(0.0052, 12, 5, 0, Math.PI / 2.6), lensMat, nx, ny - 0.0075, nz + 0.0245).rotation.x = -Math.PI / 2 - 0.3;
    for (const s of [-1, 1]) { const a = add(cylG(0.001, 0.001, 0.035, 4), darkMat, s * 0.01, 0.04, F.bodyLen * 0.2); a.rotation.x = -0.6; a.rotation.z = s * 0.3; }
    tail = F.tail;
  } else {
    const az = bodyLen / 2 - 0.004, pag = { lr7: 1, hexa: 1, octo: 1, y6: 1, tri: 1, plus: 1 }[frame], micro = frame === "micro";
    add(wbox(0.012, 0.008, 0.01), accentMat, 0, 0.031, az - 0.002).rotation.x = -0.5;                    // TPU 안테나 받침
    const top = micro ? [0, 0.05, az + 0.016] : [0, 0.066, az + 0.022];
    tube(g, [0, 0.032, az], top, 0.0014, darkMat);
    if (HI) {
      // SMA 커넥터(육각 너트 + 금 핀) · 안테나 수축 튜브 띠 · 수신 안테나 끝 구슬
      put(g, cylG(0.0030, 0.0030, 0.0026, 6), metalMat, 0, 0.0332, az);
      put(g, cylG(0.0010, 0.0010, 0.0034, 6), VC.gold, 0, 0.0344, az);
      tube(g, [top[0], 0.032 + (top[1] - 0.032) * 0.3, az + (top[2] - az) * 0.3], [top[0], 0.032 + (top[1] - 0.032) * 0.37, az + (top[2] - az) * 0.37], 0.0021, VC.red, 6);
      for (const s of [-1, 1]) put(g, sphG(0.0016, 6, 4), VC.white, s * 0.022, 0.034, az + 0.018);
    }
    if (micro) put(g, cylG(0.0018, 0.0018, 0.008, 6), VC.white, top[0], top[1] + 0.004, top[2]);
    else if (pag) {   // 파고다: 겹친 원판
      const pg = new THREE.Group(); pg.position.fromArray(top); pg.rotation.x = -0.5; g.add(pg);
      for (let k = 0; k < 3; k++) put(pg, cylG(0.0068 - k * 0.0011, 0.0068 - k * 0.0011, 0.0022, 12), k % 2 ? accentMat : darkMat, 0, 0.002 + k * 0.0034, 0);
      put(pg, sphG(0.003, 8, 4, 0, Math.PI / 2), accentMat, 0, 0.0095, 0);
    } else {          // 롤리팝: 납작한 구 + 밑동
      const lp = new THREE.Group(); lp.position.fromArray(top); lp.rotation.x = -0.5; g.add(lp);
      put(lp, cylG(0.0024, 0.0019, 0.005, 8), darkMat, 0, 0.002, 0);
      put(lp, sphG(0.0072, 14, 9), accentMat, 0, 0.009, 0).scale.set(1, 0.62, 1);
    }
    // 수신기 안테나: 흰 튜브 두 가닥이 V 자로
    for (const s of [-1, 1]) tube(g, [s * 0.004, 0.026, az - 0.004], [s * 0.022, 0.034, az + 0.018], 0.0011, VC.white, 5);
    // 후방 LED 바
    tail = add(wbox(bodyW * 0.7, 0.005, 0.0035), ledMat, 0, 0.0155, bodyLen / 2 + 0.0015);
  }

  // 장착 파츠 형상 (플레이어 기체): 프레임마다 정해 둔 부착점에 붙인다
  let partTicks = [];
  if (opts.parts) {
    const frameIn = frameMat.clone(), darkIn = darkMat.clone();
    frameIn.side = darkIn.side = THREE.DoubleSide;
    extraMats.push(frameIn, darkIn);
    const A = fighter
      ? { ...(FIGHTER_ANCHORS[frame] || FIGHTER_ANCHORS.raptor), motors: motors.map((m) => [m[0], (m[2] ?? F.motorY) - 0.002, m[1]]), mr: 0.0095, bw: 0.04 }
      : { laser: [0, -0.011, -bodyLen / 2 + 0.012], pods: [bodyW / 2 + 0.014, -0.012, 0.012], belly: [0, -0.012, 0.035], sensor: [-(bodyW / 2 + 0.005), 0.0235, -bodyLen * 0.2],
        shield: [bodyW / 2 + 0.005, 0.013, 0], cooler: [bodyW / 2 + 0.005, 0.012, bodyLen / 2 - 0.014],
        plates: motors.map(([mx, mz]) => [mx * 0.55, 0.0045, mz * 0.55, Math.atan2(mx, mz), Math.hypot(mx, mz) * 0.4]), nose: [0, 0.006, -bodyLen / 2 - 0.002],
        motors: motors.map(([mx, mz, o = {}]) => [mx, (o.y || 0) + (o.inv ? -0.008 : 0.012), mz]), mr: frame === "micro" ? 0.0095 : 0.0135, bw: bodyW + 0.012 };
    if (!A.fc) A.fc = fighter ? [A.sensor[0], A.sensor[1] + 0.001, A.sensor[2] + 0.045] : [bodyW / 2 + 0.009, 0.0215, -bodyLen * 0.2];
    if (!A.ant) A.ant = fighter ? [0, A.cooler[1], A.cooler[2] + 0.004] : [0, 0.0175, bodyLen / 2 - 0.006];
    partTicks = addParts(add, { frame: frameMat, accent: accentMat, dark: darkMat, led: ledMat, metal: metalMat, frameIn, darkIn }, A, opts.parts);
    root.userData.anchors = A; root.userData.inner = g;   // 정비소: 부품 자리로 카메라를 맞출 때 쓴다 (g 기준 좌표)
  }

  // 적/아군 식별용 발광 고리(전투 모드)
  let halo = null;
  if (opts.halo) {
    halo = new THREE.Mesh(torG(0.2, 0.0085, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(opts.halo).multiplyScalar(2.2) }));
    halo.rotation.x = Math.PI / 2;
    g.add(halo);
  }

  let spin = 0;
  const ledBase = new THREE.Color(look.ledColor).multiplyScalar(2.6);
  root.userData.tick = (dt, thrust = 0.3, time = 0) => {
    // 프로펠러: 화면에서는 천천히(프레임당 15° 이하) 돌려 바퀴살 착시·깜빡임이 없게 하고, 추력이 클수록 날개는 옅어지고 잔상 원판이 짙어진다
    const blur = Math.min(1, Math.max(0, (thrust - 0.15) / 0.45)), sb = blur * blur * (3 - 2 * blur);
    spin += (4 + 9 * Math.min(1, thrust)) * Math.min(dt, 0.05);
    for (const p of props) p.hub.rotation.y = spin * p.dir;
    propMat.opacity = 0.92 - sb * 0.62;
    propMat.depthWrite = sb < 0.5;   // 흐려진 블레이드에는 외곽선이 생기지 않게 깊이를 쓰지 않는다
    discMat.opacity = sb * 0.5;
    if (discMat2) discMat2.opacity = sb * 0.34;
    const mode = look.ledMode || "solid";
    if (mode === "off") ledMat.color.setRGB(0.03, 0.03, 0.03);
    else if (mode === "blink") ledMat.color.copy(ledBase).multiplyScalar(0.54 + 0.46 * Math.sin(time * 4));
    else if (mode === "rainbow") ledMat.color.setHSL((time * 0.4) % 1, 1, 0.55).multiplyScalar(2.6);
    else if (mode === "breathe") ledMat.color.copy(ledBase).multiplyScalar(0.12 + 0.88 * (0.5 + 0.5 * Math.sin(time * 2.6)) ** 2);
    else if (mode === "police") { const k = 0.5 + 0.5 * Math.sin(time * 3.4); ledMat.color.setRGB(0.05 + 2.55 * k, 0.05, 2.6 - 2.55 * k); }
    else if (mode === "strobe") ledMat.color.copy(ledBase).multiplyScalar(0.15 + 1.35 * (0.5 + 0.5 * Math.sin(time * 5)) ** 3);
    else ledMat.color.copy(ledBase);
    for (const f of partTicks) f(dt, time);
  };
  root.userData.tail = tail;
  for (const p of props) p.hub.userData.noGlow = true;   // 도는 프로펠러에는 적 윤곽선을 두르지 않는다 (enemyglow.js)
  // 따로 움직이는 노드: 프로펠러 허브 + 파츠의 도는 부품. g 도 넣어 둬 합친 덩어리가 g(정비소 부착점 기준) 아래에 남게 한다
  root.userData.anim = [g, ...hubs, ...(partTicks.anim || [])];
  mergeStatic(root);
  // 실사 그래픽: 내 기체(파츠·hd 옵션을 준 호출)는 모양만 GLB 로 바꾼다 — 크기·가운데·앞쪽은 원래 외형에 맞추고, 충돌·물리·tick 은 그대로
  const hdm = opts.parts || opts.hd ? hdDroneFor(g, opts.hdTint) : null;   // hdTint: 적 계급 색을 입힌다
  if (hdm) { for (const c of g.children) if (c !== halo) c.visible = false; g.add(hdm); root.userData.hdModel = hdm; }
  root.userData.dispose = () => {
    root.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    for (const m of [frameMat, accentMat, bellMat, darkMat, metalMat, detailMat, coilMat, battMat, ductMat, propMat, discMat, ledMat, lensMat, ...(HI ? [ledG, lensCoat, discMat2] : []), ...extraMats]) m.dispose();
    if (tex) tex.dispose();
    if (glowTex) glowTex.dispose();
    if (halo) halo.material.dispose();
  };
  return root;
}

// AI 드론용 외형(팀 색상별). 종류마다 실루엣이 다른 프레임 + 장비(kit): 일반=랩터, 에이스=바이퍼(미사일·띠), 자폭=크로스윙(경고색 탄두),
//  건쉽=팬텀(기관포 포드·포탑), 보스=팬텀(등 지느러미·발광 띠), 레이서=바이퍼(장비 없음). 불빛은 모두 꾸준히 켜짐 (깜빡이지 않는다)
export function botLook(kind, team) {
  const red = team !== 0;
  const base = {
    frame: "x", canopy: "racer", props: 3, skin: "solid", ledMode: "solid",
    frameColor: red ? "#3b3640" : "#1e2b40", accentColor: red ? "#ff2d3d" : "#2f8cff",
    propColor: red ? "#ff7a7a" : "#8ec5ff", ledColor: red ? "#ff2020" : "#40a0ff",
  };
  if (kind === "kamikaze") return { ...base, frame: "cross", canopy: "pod", kit: "kamikaze", accentColor: "#ffb300", ledColor: "#ffb300" };
  if (kind === "gunship") return { ...base, frame: "phantom", canopy: "battery", skin: "hazard", kit: "gunship" };
  if (kind === "boss") return { ...base, frame: "phantom", canopy: "cine", skin: "carbon", kit: "boss", accentColor: "#b000ff", ledColor: "#ff00d0" };
  if (kind === "racer") return { ...base, frame: "viper", canopy: "racer" };
  if (kind === "ace") return { ...base, frame: "viper", kit: "ace" };
  if (kind === "grunt") return { ...base, frame: "raptor" };
  return base;
}
