// 설정·기록 저장 (localStorage) 과 기체/조종 프리셋
const KEY = "haneulgil-fpv-v1";

// 게임 버전: 업데이트할 때마다 올린다 (첫 화면 왼쪽 아래에 표시)
export const VERSION = "V3.34";

export const FLIGHT_MODES = ["ACRO", "LOITER"];
export const FLIGHT_MODE_INFO = {
  ACRO: { label: "아크로", ko: "아크로 (수동)", desc: "저절로 수평이 안 돼요. 어렵지만 플립이나 롤까지 다 할 수 있어요." },
  LOITER: { label: "기본 (GPS)", ko: "기본 (GPS)", desc: "스틱을 놓으면 그 자리에 멈춰요. 처음이면 이걸로 하세요." },
};

// 스틱 모드: 왼쪽/오른쪽 스틱의 세로·가로 축이 어떤 채널인지
export const STICK_MODES = {
  1: { ly: "pitch", lx: "yaw", ry: "throttle", rx: "roll", desc: "왼쪽: 피치·요 / 오른쪽: 스로틀·롤" },
  2: { ly: "throttle", lx: "yaw", ry: "pitch", rx: "roll", desc: "왼쪽: 스로틀·요 / 오른쪽: 피치·롤" },
  3: { ly: "pitch", lx: "roll", ry: "throttle", rx: "yaw", desc: "왼쪽: 피치·롤 / 오른쪽: 스로틀·요" },
  4: { ly: "throttle", lx: "roll", ry: "pitch", rx: "yaw", desc: "왼쪽: 스로틀·롤 / 오른쪽: 피치·요" },
};

// 기체 등급 (비행 성능). 외형과는 별개로 고를 수 있다.
export const DRONE_CLASSES = {
  freestyle: {
    name: "프리스타일 5인치", desc: "무난해요. 묘기도 되고 그냥 날아도 좋아요",
    mass: 0.72, twr: 6.0, cdaF: 0.013, cdaT: 0.032, pitchSpeed: 52, rateTau: 0.035, motorTau: 0.04, radius: 0.18, scale: 1.0,
  },
  racer: {
    name: "레이서 5인치", desc: "가볍고 빨라요. 스로틀이 예민해요",
    mass: 0.56, twr: 8.0, cdaF: 0.010, cdaT: 0.028, pitchSpeed: 62, rateTau: 0.028, motorTau: 0.03, radius: 0.17, scale: 0.95,
  },
  cine: {
    name: "시네우프 3인치", desc: "느리고 부드러워요. 가까이서 찍기 좋아요",
    mass: 0.42, twr: 3.4, cdaF: 0.016, cdaT: 0.030, pitchSpeed: 30, rateTau: 0.05, motorTau: 0.05, radius: 0.15, scale: 0.8,
  },
  longrange: {
    name: "롱레인지 7인치", desc: "묵직해서 잘 안 흔들려요. 멀리 가거나 짐을 나를 때 좋아요",
    mass: 1.05, twr: 4.6, cdaF: 0.016, cdaT: 0.045, pitchSpeed: 58, rateTau: 0.05, motorTau: 0.06, radius: 0.22, scale: 1.3,
  },
  whoop: {
    name: "타이니 우프", desc: "손바닥만 해요. 좁은 틈을 지나는 연습에 좋아요",
    mass: 0.032, twr: 3.0, cdaF: 0.0022, cdaT: 0.004, pitchSpeed: 16, rateTau: 0.04, motorTau: 0.03, radius: 0.06, scale: 0.4,
  },
};

// 레이트(조종 감도) 프리셋 — 중앙 감도/최대 각속도(°/s)/엑스포
export const RATE_PRESETS = {
  soft: { name: "부드럽게", rp: { center: 90, max: 420, expo: 0.3 }, yaw: { center: 90, max: 300, expo: 0.2 } },
  standard: { name: "표준", rp: { center: 150, max: 670, expo: 0.45 }, yaw: { center: 130, max: 500, expo: 0.3 } },
  race: { name: "레이싱", rp: { center: 200, max: 720, expo: 0.5 }, yaw: { center: 160, max: 560, expo: 0.3 } },
  freestyle: { name: "프리스타일", rp: { center: 180, max: 900, expo: 0.6 }, yaw: { center: 160, max: 700, expo: 0.45 } },
};

// HUD 표시 수준과 개별 계기 목록 (설정 화면·HUD 가 함께 사용)
export const HUD_DENSITY = ["full", "minimal", "off"];
export const HUD_DENSITY_NAMES = { full: "전체", minimal: "최소", off: "끄기" };
export const HUD_ITEMS = [
  ["simple", "간단한 화면", "싸울 때 꼭 필요한 것만 보여 줘요 (끄면 아래 계기가 다 나와요)"],
  ["battery", "배터리", "왼쪽 위에 남은 배터리"],
  ["sticks", "스틱 움직임", "스틱을 어떻게 움직이는지"],
  ["speed", "속도계", "아래쪽에 지금 속도 (km/h)"],
  ["altitude", "고도계", "아래쪽에 지금 높이와 오르내리는 빠르기"],
  ["distance", "목표 거리", "다음에 갈 곳까지 얼마나 남았는지"],
  ["mode", "비행 모드", "지금 아크로인지 기본(GPS)인지"],
  ["throttle", "스로틀 게이지", "스로틀을 얼마나 줬는지"],
  ["horizon", "수평선·자세", "기체가 얼마나 기울었는지"],
  ["compass", "나침반", "지금 보는 쪽과 가야 할 쪽"],
  ["radar", "레이더", "싸울 때 주변 적과 아군, 아이템"],
  ["gateArrow", "게이트 방향 안내", "다음 게이트가 어느 쪽인지 화살표로"],
  ["guideLine", "코스 안내선", "다음 게이트까지 이어지는 화살표"],
  ["pathGuide", "길 안내선", "돌파 작전에서 갈 길을 화살표로"],
  ["enemyOutline", "적 윤곽선 빛", "적 둘레에 붉은 테두리"],
  ["enemyMark", "적 위치 표시 강화", "적 표시와 화면 밖 화살표, 공격이 오는 쪽"],
  ["comms", "작전 통신 문구", "돌파 작전 때 왼쪽 위에 뜨는 아군 말 한 줄"],
];
// 한 번에 바꾸는 HUD 프리셋
export const HUD_PRESETS = {
  all: { name: "모두 켜기", on: null },
  race: { name: "레이싱", on: ["speed", "distance", "mode", "throttle", "compass", "gateArrow", "guideLine"] },
  cine: { name: "촬영", on: ["distance", "horizon"] },
  none: { name: "모두 끄기", on: [] },
};
export function applyHudPreset(id) {
  const p = HUD_PRESETS[id];
  if (!p) return;
  for (const [k] of HUD_ITEMS) if (k === "simple") settings.hud.simple = false; else if (k !== "enemyOutline" && k !== "enemyMark" && k !== "comms") settings.hud[k] = p.on ? p.on.includes(k) : true;   // 적 윤곽선·적 위치 표시는 계기가 아니라 프리셋과 무관
  settings.hud.density = "full";
  save();
}

export const DIFFICULTY = {
  easy: { name: "쉬움", bot: 0.6, aim: 0.35, dmg: 0.6 },
  normal: { name: "보통", bot: 0.8, aim: 0.6, dmg: 1.0 },
  hard: { name: "어려움", bot: 1.0, aim: 0.85, dmg: 1.3 },
};

export const DEFAULTS = {
  stickMode: 2,
  flightMode: "LOITER",
  perfHud: false,          // 성능 표시(F3)
  gravityFeel: 0.35,       // 중력 반영 0~1: 중력 세기(최대 1.4배)와 기울일 때 고도 처짐
  hoverThrottle: true,      // 스로틀 스틱 중앙 = 호버 (스프링 복귀 스틱·키보드용)
  invertPitch: false,
  ratePreset: "standard",
  rates: structuredClone(RATE_PRESETS.standard),
  angleLimit: 50,           // 최대 기울기(°)
  loiterSpeed: 14,          // LOITER 최대 수평 속도(m/s)
  camTilt: 25,              // FPV 카메라 상향 각도(°)
  fov: 105,
  camera: "fpv",            // fpv | chase
  gamepad: {
    layout: "auto",         // auto: 연결된 패드 종류(Xbox·PS·Switch·RC)에 맞춘 축 배치 | custom: 아래 axes 를 직접 지정
    deadzone: 0.04,
    axes: { lx: { i: 0, inv: false }, ly: { i: 1, inv: true }, rx: { i: 2, inv: false }, ry: { i: 3, inv: true } },
  },
  touchSticks: "auto",      // auto | on | off
  touchPos: {},             // 옮긴 터치 버튼 자리 { skill|dodge|slot0|slot1: { x, y } } — 화면 대비 비율 (touchlayout.js)
  gfxStyle: "basic",        // basic | hd — hd(실사)는 켠 사람만 img/hd 에셋을 받는다 (gfx.js hdSet)
  quality: "auto",          // auto | low | med | high — 자동은 프레임 시간을 재며 해상도·그림자·후처리·파티클·시야 거리를 조절
  volume: 0.6,              // 효과음
  musicVolume: 0.5,         // 음악
  voiceVolume: 0.7,         // 대사(대화 넘김·화자 소리)
  mute: false,
  difficulty: "normal",
  // HUD 표시 항목 (설정에서 켜고 끔). density: full | minimal | off, opacity 0.3~1, scale 0.8~1.3
  hud: {
    sticks: true, speed: true, altitude: true, distance: true, mode: true, horizon: true, compass: true, radar: true, gateArrow: true,
    throttle: true, guideLine: true, pathGuide: true, enemyOutline: false, enemyMark: true, markSize: 1.25, comms: true, simple: true, density: "full", opacity: 1, scale: 1,
  },
  // 화면 효과: 흔들림 세기(0~1.5), 색 번쩍임 세기(0~1), 진동(게임패드·모바일)
  // reduceMotion: 슬로모션·히트스톱·보스 등장 카메라 회전을 끄고 흔들림을 크게 줄인다 (기기의 '동작 줄이기' 설정이 기본값)
  // hitShake: 피격 흔들림(맞은 반대쪽으로 밀림·휘청임·짧은 화면 떨림) 0~1 · dmgFx: 손상 표시(기체 불꽃·연기, 빈사 붉은 테두리, 조종석 불씨)
  fx: { shake: 1, flash: 1, hitShake: 0.7, dmgFx: true, rumble: true, rumbleK: 1, rumbleEngine: true, cockpit: true, fleet: true, reduceMotion: typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches },
  autoFire: "touch",        // 자동 사격: off | touch(터치·패드 조작일 때) | on
  crashAssist: true,        // 가벼운 접촉은 튕겨내고 계속 비행
  // 조준 보조 (aimassist.js): gimbal 수평 안정 조준(ACRO 제외) · gimbalPitch 카메라 기울기를 따르는 비율 · assist 보조 세기 weak|mid|strong(ACRO 는 늘 weak)
  //   lead 예상 위치 고리 · autoBtn 자동 조준 버튼(G·마우스 오른쪽·패드 십자키 위 — 누르는 동안, 피해 ×0.85)
  aim: { gimbal: true, gimbalPitch: 0.2, assist: "mid", lead: true, autoBtn: true },
  drone: {
    cls: "freestyle",
    frame: "x", canopy: "pod", props: 3, skin: "solid",
    frameColor: "#1b1f27", accentColor: "#ff5a1f", propColor: "#21d4fd", ledColor: "#3dff7c", ledMode: "solid",
    trail: "off",
  },
};

function deepMerge(base, over) {
  if (over === null || typeof over !== "object" || Array.isArray(over)) return over === undefined ? base : over;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const k of Object.keys(over)) {
    out[k] = base && typeof base[k] === "object" && base[k] !== null ? deepMerge(base[k], over[k]) : over[k];
  }
  return out;
}

function read() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (_) { return {}; }
}

const stored = read();
export const settings = deepMerge(structuredClone(DEFAULTS), stored.settings || {});
// 예전 설정 옮기기: '알아서 낮추기'(qualityAuto)가 켜져 있었거나 그 값이 없던 설정은 '자동'으로, 직접 고른 품질은 그대로
if (stored.settings && stored.settings.quality && stored.settings.quality !== "auto" && stored.settings.qualityAuto !== false) settings.quality = "auto";
delete settings.qualityAuto;
// 비행 모드는 아크로·기본(GPS)만, 시점은 1인칭·3인칭만: 없어진 값이 저장돼 있으면 기본값으로
if (!FLIGHT_MODES.includes(settings.flightMode)) settings.flightMode = DEFAULTS.flightMode;
if (settings.camera !== "fpv" && settings.camera !== "chase") settings.camera = DEFAULTS.camera;
// 시야각 기본값을 92°→105°로 넓혔다: 예전 기본값 그대로 쓰던 설정만 새 기본값으로, 직접 바꾼 값은 유지
if (stored.settings && stored.settings.fov === 92) settings.fov = DEFAULTS.fov;
export const QUALITY_NAMES = { auto: "자동", low: "낮음", med: "보통", high: "높음" };
// 예전에 축을 직접 바꿔 둔 사용자는 '직접 지정'으로 유지
if (stored.settings && stored.settings.gamepad && stored.settings.gamepad.layout === undefined && stored.settings.gamepad.axes
  && JSON.stringify(stored.settings.gamepad.axes) !== JSON.stringify(DEFAULTS.gamepad.axes)) settings.gamepad.layout = "custom";
export const records = stored.records || {}; // { "race:meadow:oval": {best: 12.3}, ... }

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ settings, records })); } catch (_) { /* 저장 불가 환경 무시 */ }
}

// 싸우는 도중의 잦은 저장은 모았다가 한 번에 (저장은 그 순간 화면을 멈춘다). 화면을 떠나면 바로 적는다
let _sv = 0;
export function saveSoon() { if (!_sv) _sv = setTimeout(() => { _sv = 0; save(); }, 4000); }
const _flush = () => { if (_sv) { clearTimeout(_sv); _sv = 0; save(); } };
if (typeof addEventListener === "function") { addEventListener("pagehide", _flush); if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.hidden) _flush(); }); }

export function resetSettings() {
  const drone = settings.drone;
  for (const k of Object.keys(settings)) delete settings[k];
  Object.assign(settings, structuredClone(DEFAULTS), { drone });
  save();
}

// 기록 갱신. lower=true 면 작은 값이 좋은 기록(시간), 아니면 큰 값(점수)
export function submitRecord(key, value, lower = false) {
  const cur = records[key];
  const better = cur === undefined || (lower ? value < cur : value > cur);
  if (better) { records[key] = value; save(); }
  return better;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

// 시드 고정 난수 (맵 생성이 매번 같도록)
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fmtTime(t) {
  if (!isFinite(t)) return "--:--.--";
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}
