// 메뉴 UI: 메인 · 모드 설정 · 정비소(외형) · 설정 · 조작법 · 일시정지 · 결과
import { gamePt } from "./rotate.js";
import {
  settings, save, records, resetSettings, fmtTime, DRONE_CLASSES, RATE_PRESETS, FLIGHT_MODES, FLIGHT_MODE_INFO, STICK_MODES, DIFFICULTY,
  HUD_DENSITY, HUD_DENSITY_NAMES, HUD_ITEMS, HUD_PRESETS, applyHudPreset, QUALITY_NAMES, VERSION,
} from "./config.js";
import { MAPS, MAP_LIST, TF_MAP_LIST, RACE_MAP_LIST, RACE_MAPS, TRAIN_MAP_LIST } from "./maps/index.js";
import { opGroup, groupRegion, strikeMapId } from "./maps/stagevar.js";   // 돌파 작전 미션 묶음 → 지역 맵
import { foeSay, SPEAKERS } from "./modes/strikecomms.js";
import { BRIEF } from "./modes/strikezones.js";
import { loadRun, wipeRun, RUN_DIFF, CAMPS, campOf, campOpen, campMap, campDone, OPEN_N, TIERS, tierInfo, tierOpen } from "./modes/strikerun.js";   // 돌파 작전: 캠페인(지구 → 기계제국 → 에일)마다 미션 1→15 진행 저장
import { FRAMES, CANOPIES, SKINS, LED_MODES, COLOR_PRESETS, skinSwatch } from "./dronemodel.js";
import { HD, hdSet, hdEmblem } from "./gfx.js";   // 실사 그래픽 (설정 gfxStyle)
import { VARIANTS } from "./modes/survival.js";
import { TF_ROLES } from "./modes/teamfight.js";
// 서바이벌 미션 종류: 맵 크기(반경 m)로 어울리는 맵을 고른다
// 팀 파이트 맵: 맵 재디자인으로 넓어져도 원래 팀 파이트에 쓰던 맵은 그대로 고를 수 있게 한다 (전장은 맵 가운데 진영 좌표를 쓴다)
const TF_MAPS = new Set(["city", "orbit", "empire", "outpost", "foundry", "spaceport", "ailsea", "ailwood", "ailsky"]);
const SV_TYPES = {
  tf: { name: "팀 파이트", icon: "⚔️", variant: "tf", size: "전용 맵", pool: TF_MAP_LIST, fit: () => true, desc: "넓은 단일 맵의 팀전. 숨은 적 기지 3곳을 찾아 부수거나 제한 시간 점수로 겨룹니다" },
  strike: { name: "돌파 작전", icon: "✈️", variant: "strike", size: "보통 크기 이상 맵", fit: (mp) => mp.size >= 230 && mp.size < 460, desc: "캠페인마다 미션 1→30. 목숨 5개" },
  // 공방전은 메뉴에서 뺐다 (사용자 요청)
  // 기지전(AOS)은 메뉴에서 뺐다 (사용자 요청). 업그레이드 창 등 코드는 레이드가 함께 쓴다
};
import { MISSIONS } from "./modes/challenge.js";
import * as TR from "./training.js";
import { story, progress, unlocked, stageStars, goalText, stageConfig, usesTeam, KIND } from "./story.js";
import * as SY from "./story.js";
import { VN, BONDS, rel } from "./vn.js";
import * as GP from "./garage.js";
import * as BD from "./bonds.js";
import { Tutorial } from "./tutorial.js";
import { SCENES } from "./scenes.js";
import { portrait, hasArt } from "./portraits.js";
import { CAMERA_NAMES } from "./player.js";
import { glyphsFor } from "./gamepad.js";
import { PvpUI } from "./pvpui.js";
import { connect, getNick } from "./net.js";
import { isFighter } from "./fighters.js";
import { installHangar } from "./hangarui.js";   // 정비소 화면 (s_hangar 를 덮어쓴다)
import { rewardCards } from "./rewardui.js";   // 결과 화면 보상 카드
import { installFleetWar, FW_META } from "./fleetwarui.js";   // 함대전 성계도 · 행성 맵 (미션)
import { installCtf, CTF_META } from "./ctfui.js";   // 깃발뺏기 설정 화면 (깃발뺏기일 때만 s_setup·a_start 를 가로챈다)

// <menutiles>
// 메뉴 그림 타일 아틀라스 좌표 (tools/dev/build-menu-atlas.py 가 만든다. 손으로 고치지 말 것)
const ATLAS = { src: "img/menu/tiles.webp", w: 2592, h: 1520, tw: 640, th: 296 };
const TILES = {
  "race": [4, 4],
  "teamfight": [652, 4],
  "strike": [1300, 4],
  "tag": [1948, 4],
  "ctf": [4, 308],
  "training": [652, 308],
  "trick": [1300, 308],
  "free": [1948, 308],
  "story-airbase": [4, 612],
  "story-factory": [652, 612],
  "story-city": [1300, 612],
  "story-canyon": [1948, 612],
  "story-vault": [4, 916],
  "story-frost": [652, 916],
  "story-spaceport": [1300, 916],
  "story-moon": [1948, 916],
  "strike-earth": [4, 1220],
  "strike-machine": [652, 1220],
  "strike-ail": [1300, 1220],
  "survival": [1948, 1220],
};
// </menutiles>
// ── 메뉴 그림 (아틀라스 타일) · 잠금 표시 ──
const D_LOCK = `<svg class="dlock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" role="img" aria-label="잠김"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
// 아틀라스에서 타일 한 칸을 잘라 보이는 배경 (칸 크기 = 타일 크기, 바깥 칸은 CSS 가 덮어 맞춤)
function dImg(key) {
  const [x, y] = TILES[key] || TILES.race, { w, h, tw, th } = ATLAS;
  return `<span class="dimg" aria-hidden="true" style="background-size:${(w / tw * 100).toFixed(3)}% ${(h / th * 100).toFixed(3)}%;background-position:${(x / (w - tw) * 100).toFixed(3)}% ${(y / (h - th) * 100).toFixed(3)}%"></span>`;
}
// 스토리 장 그림: 맵으로 고른다 (그림이 없는 맵은 비슷한 것으로)
const CH_IMG = { airbase: "story-airbase", factory: "story-factory", city: "story-city", canyon: "story-canyon", vault: "story-vault", frost: "story-frost", spaceport: "story-spaceport", moon: "story-moon",
  arena: "teamfight", empire: "strike-machine", orbit: "strike-machine", outpost: "strike-machine", foundry: "strike-machine" };
const chImg = (map) => CH_IMG[map] || (/^ail/.test(map) ? "strike-ail" : "story-airbase");
// 돌파 작전 1~15: [이름, 난이도, 스테이지, 훈장, 설명] (modes/strike.js 의 OPS 와 같게). 묶음(1~5 / 6~7 / 8~12 / 13~15)마다 그 테마의 지역 맵 또는 기본맵 + 단계별 변형(maps/stagevar.js OP_GROUPS)
//  ★ 표시 = 묶음 최종전(5·7·12·15)
const STRIKE_OPS = [
  ["선발 정찰", "쉬움", 3, 0, "외곽 · 낮. 적 경계선을 뚫고 본진 성문 앞에서 '쌍포 거인'과 결전."],
  ["외곽 교란", "쉬움", 3, 0, "외곽 · 저녁. 보급선을 흔들고 초거대 로봇 '골리앗'을 쓰러뜨린다."],
  ["고속도로 돌파", "쉬움+", 3, 1, "외곽 · 밤. 적 진격로가 된 간선도로를 따라 돌파하고 부유 병기 '벌집'을 격파."],
  ["물류단지 강습", "보통", 4, 1, "외곽 · 폭풍. 적 보급이 모이는 물류단지를 강습해 부유 병기 '폭군'을 격파."],
  ["외곽 사령부 결전", "★ 묶음 결전", 4, 2, "외곽 최종전 · 붉은 밤. 외곽 사령부를 지키는 공중 요새 '심판'과 호위 순양함을 떨어뜨린다."],
  ["지하 침투", "보통+", 3, 1, "지하·내부 · 좁은 통로. 지하철·하수도로 숨어든 적을 낮게 파고들어 '쌍포 거인'을 쓰러뜨린다."],
  ["지하 요새 공성", "★ 묶음 결전", 4, 2, "지하·내부 최종전. 지하 깊은 곳의 적 요새 공성전: 방공 포대 → 실드 발생기 → 요새 핵심."],
  ["경계 잠입", "어려움", 4, 1, "경계 · 저녁. 도심 경계의 폐허 사이로 잠입해 '골리앗'을 쓰러뜨린다."],
  ["폐허 교전", "어려움", 4, 1, "경계 · 밤. 격전지가 된 폐허를 뚫고 부유 병기 '벌집'과 호위 순양함을 격파."],
  ["방어선 붕괴", "어려움+", 4, 2, "경계 · 폭풍. 경계 방어선을 무너뜨리고 부유 병기 '폭군'과 호위 순양함을 격파."],
  ["경계 요새 포위", "매우 어려움", 5, 2, "경계 · 공성 전야. 요새 외곽 진지를 걷어 내고 공중 요새 '심판'을 떨어뜨린다."],
  ["경계 요새 공성", "★ 묶음 결전", 5, 3, "경계 최종전 · 불타는 하늘. 요새를 함락하면 '골리앗 Mk.II'가 성문 앞을 막아선다."],
  ["심장부 진입", "매우 어려움+", 5, 2, "심장부 · 폭풍. 도심 한복판으로 진입해 공중 요새 '심판'과 호위 순양함을 떨어뜨린다."],
  ["적 본진 강습", "지옥", 5, 2, "심장부 · 요새 앞. 적 본진 방어를 강습하고 '골리앗 Mk.II'와 호위 순양함을 쓰러뜨린다."],
  ["최종 병기 저지", "★ 1막 결전", 5, 4, "심장부 최종전. 요새를 함락한 뒤 깨어나는 최종 병기 '오메가'를 저지한다."],
  // 2막 16~30
  ["달아난 신호", "2막 시작", 4, 2, "외곽. 끝난 줄 알았던 명령이 다시 내려온다. 신호를 쫓는다."],
  ["새 집결지 소각", "어려움", 4, 2, "외곽. 새로 모인 적의 집결지를 태운다."],
  ["해안 봉쇄", "어려움", 4, 2, "외곽. 적의 길목을 하나씩 막는다."],
  ["보급 차단", "어려움+", 4, 2, "외곽. 적 보급선을 끊고 부유 병기 '폭군'을 격파."],
  ["전진 기지 결전", "★ 묶음 결전", 4, 4, "외곽 최종전. 전진 기지의 '골리앗 Mk.II'를 쓰러뜨린다."],
  ["깊은 통로", "어려움+", 4, 3, "지하·내부. 더 깊은 통로로 내려간다."],
  ["지하 핵심 공성", "★ 묶음 결전", 4, 4, "지하·내부 최종전. 지하 핵심을 함락한다."],
  ["폐허 탈환", "매우 어려움", 4, 3, "경계. 되돌아온 적을 몰아낸다."],
  ["공장 지대 강습", "매우 어려움", 4, 3, "경계. 다시 켜진 공장을 멈춘다."],
  ["협공", "매우 어려움", 4, 3, "경계. 양쪽에서 적을 둘로 나눈다."],
  ["포위망 돌파", "매우 어려움+", 5, 3, "경계. 둘러싼 적을 안에서 뚫는다."],
  ["제2 요새 공성", "★ 묶음 결전", 5, 5, "경계 최종전. 두 번째 요새를 무너뜨린다."],
  ["마지막 단서", "지옥", 5, 4, "심장부. 모든 일의 시작점을 찾는다."],
  ["최후 방어선", "지옥", 5, 4, "심장부. 결전 전날의 총공격을 막는다."],
  ["시원 병기", "★ 최종 결전", 5, 8, "심장부 최종전. 시원 병기 '오메가 제로'를 끝낸다."],
];
const STRIKE_DIFF = RUN_DIFF;
const STRIKE_N = STRIKE_OPS.length;

const MODE_META = {
  training: { name: "비행훈련", en: "TRAINING", icon: "🎓", c: "#ffd24a", desc: "ACRO 비행을 단계별로 배웁니다.",
    long: "스틱을 놓아도 수평으로 돌아오지 않는 ACRO(수동) 모드를 처음부터 배웁니다. 과목마다 주어진 과제를 순서대로 해내면 다음 과목이 열립니다.", tags: ["3개 과정 · 17개 과목", "과제별 요령 안내", "ACRO 전용"] },
  race: { name: "레이싱", en: "RACE", icon: "🏁", c: "#ff5a1f", desc: "게이트를 통과하며 기록을 다툽니다.",
    long: "맵 전체를 도는 코스를 라이벌 7기와 겨룹니다. 화살표가 기체 아래에서 코스를 따라 이어집니다.", tags: [`코스 ${RACE_MAPS.reduce((a, m) => a + m.courses.length, 0)}개`, "라이벌 7기", "랩 기록"] },
  tracking: { name: "트래킹", en: "TRACK", icon: "🎥", c: "#21d4fd", desc: "움직이는 피사체를 따라가며 촬영합니다.",
    long: "달리는 차, 강을 내려가는 보트, 곡예 드론을 화면 가운데에 담아 끝까지 따라가면 추적 점수가 오릅니다.", tags: ["피사체 17종", "프레이밍 점수", "시네 비행 연습"] },
  freestyle: { name: "프리스타일", en: "FREESTYLE", icon: "🌀", c: "#b44cff", desc: "묘기를 이어 콤보 점수를 쌓습니다.",
    long: "파워 루프, 배럴 롤, 다이브, 다리 밑과 건물 틈 통과를 끊기지 않게 이어 콤보 배율을 올리세요.", tags: ["통과 지점 190곳+", "콤보 최대 ×5", "자유 비행"] },
  survival: { name: "서바이벌", en: "SURVIVAL", icon: "⚔️", c: "#ff3d5a", desc: "AI 드론과 싸우는 점수제 전투",
    long: "레이저와 유도 미사일, 실드·부스터·EMP 아이템으로 AI 드론과 점수를 겨룹니다. 격추되면 5초 뒤 다시 출격합니다.", tags: ["데스매치·팀전·4팀 점령전", "아이템 6종", "5초 재출격"] },
  challenge: { name: "스토리", en: "STORY", icon: "📖", c: "#3dd68c", desc: "이야기를 따라 임무를 깹니다.",
    long: "입단 시험부터 마지막 결전까지. 맵마다 이어지는 이야기를 따라 레이싱·추적·호위·방어·보스전을 한 단계씩 깨 나가세요.", tags: ["단계별 잠금 해제", "윙맨 편대", "별 3개 평가"] },
  ctf: CTF_META,   // 깃발뺏기 (ctfui.js)
};
// 타이틀 배경 장면 (sim/img/title): 파일 이름, 아래 작은 표시
const TITLE_SLIDES = [["fleet", "함대전 · 전열 교전"], ["orbit", "돌파 작전 · 궤도 요새"], ["7-training", "도심 · 노을 진 밤거리"], ["4-story", "스토리 · 달 기지"],
  ["11-ail", "레이싱 · 에일 행성"], ["6-vault", "스토리 · 제국 코어 저장고"], ["1-race", "레이싱 · 석양의 항만"], ["9-empire", "레이싱 · 기계제국 수도"],
  ["5-tracking", "트래킹 · 화산섬"], ["3-freestyle", "프리스타일 · 붉은 협곡"], ["8-snow", "프리스타일 · 설국 산장"]];   // 실사 설정으로 찍은 컷 (tools/dev/title-shots.cjs)
// 메인 메뉴의 세 갈래와 하위 메뉴 카드 (이미지 = sim/img/title)
const HUB = {
  practice: { name: "연습 모드", en: "PRACTICE", c: "#ffd24a", img: "7-training", desc: "조작을 익히는 곳", items: ["training", "trick", "free"] },
  story: { name: "스토리 모드", en: "STORY", c: "#3dd68c", img: "4-story", desc: "노을의 날개 · 갈림길마다 작전 선택" },
  // 첫 페이지: 연습 · 스토리 · 레이싱 · 돌파 작전 · 함대전 (서바이벌과 미션 묶음은 메뉴에서 뺐다. 서바이벌 코드는 스토리 임무가 함께 쓴다)
  race: { name: "레이싱", en: "RACING", c: "#ff5a1f", img: "1-race", desc: "게이트를 지나 결승선까지" },
  strike: { name: "돌파 작전", en: "STRIKE", c: "#35ff7a", img: "orbit", desc: "진영 셋의 미션 30개를 차례로 돌파" },
  fleetwar: { name: FW_META.name, en: FW_META.en, c: FW_META.c, img: "fleet", desc: "드론으로 뛰어드는 대규모 우주 함대전" },
  game: { name: "게임 모드", en: "GAME", c: "#ff5a1f", img: "9-empire", desc: "레이싱·공중전으로 겨루기", items: ["race", "strike", "fleetwar"], hidden: true },   // 드론 태그·깃발뺏기는 메뉴에서 뺐다 (코드는 남겨 둠)   // 트래킹·프리스타일은 메뉴에서 숨김 (코드는 남겨 둠) //   // 레이드는 메뉴에서 뺐다 (사용자 요청)
};
const SUB = {
  training: { img: "7-training" },
  trick: { name: "트릭 연습", en: "TRICKS", c: "#ff5ad6", img: "3-freestyle", desc: "시범을 보고 묘기를 따라 합니다." },
  free: { name: "자유 비행", en: "FREE FLIGHT", c: "#21d4fd", img: "8-snow", desc: "시간 제한 없는 자유 비행" },
  raid: { name: "레이드", en: "RAID · 우주 전쟁", c: "#b44cff", img: "4-story", desc: "매시 정각부터 1시간 열리는 공동 보스전" },
  race: { img: "1-race" }, tracking: { img: "5-tracking" }, freestyle: { img: "3-freestyle" }, survival: { img: "9-empire" },
  pve: { name: "PVE", en: "PVE · AI 대전", c: "#ff3d5a", img: "9-empire", desc: "AI 드론과 싸우는 서바이벌" },
  fleetwar: FW_META,   // 함대전 (fleetwarui.js)
  ctf: CTF_META,
  mission: { name: "미션", en: "MISSION", c: "#35ff7a" },
  strike: { name: "돌파 작전", en: "STRIKE", c: "#35ff7a" },
  pvp: { name: "PVP", en: "PVP · 대인전", c: "#21d4fd", img: "9-empire", desc: "실시간 대인전 (파츠 능력치 미적용)" },
};
const TRAILS = [["off", "끄기"], ["#ffffff", "흰색"], ["#ff5a1f", "주황"], ["#21d4fd", "하늘"], ["#ff2bd6", "분홍"], ["#3dff7c", "초록"], ["#ffc46a", "귀환 금빛"], ["#ff4a4a", "용광로 불씨"], ["#b98cff", "어미별 보라"]];   // 뒤 셋: 돌파 작전 하드 완주 전용 (garage.js STRIKE_GIFTS)
// 격납고 외형: 카테고리 · LED 모드 설명 · 미리보기용 설정 조각
const LOOK_CATS = [["frame", "프레임"], ["canopy", "캐노피"], ["skin", "스킨"], ["preset", "색 조합"], ["paint", "페인트"], ["led", "LED"], ["trail", "연기"], ["cls", "등급"]];
const LED_DESC = { solid: "늘 같은 밝기로 켜 둔다", off: "LED 를 끈 은밀 비행", blink: "또렷하게 깜빡이는 점멸", rainbow: "무지개색이 천천히 흐른다", breathe: "숨 쉬듯 천천히 밝아졌다 어두워진다", strobe: "짧고 강하게 번쩍이는 스트로브", police: "빨강·파랑이 번갈아 도는 경광등" };
const COLOR_KEYS = ["frameColor", "accentColor", "propColor", "ledColor"];
function lookPatch(kind, v) {
  if (kind === "frame") return { frame: v };
  if (kind === "canopy") return { canopy: v };
  if (kind === "skin") return { skin: v };
  if (kind === "led") return { ledMode: v };
  if (kind === "trail") return { trail: v };
  if (kind === "cls") return { cls: v };
  if (kind === "preset") { const { name, desc, ...c } = COLOR_PRESETS[+v] || COLOR_PRESETS[0]; void name; void desc; return c; }
  if (kind === "theme") return { ...(GP.THEMES[v] ? GP.THEMES[v].look : {}) };
  return {};
}

const kb = (g) => `<kbd class="pad">${String(g).replace(/[&<>"]/g, "")}</kbd>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const starStr = (n, max = 3) => "★".repeat(n) + `<i>${"★".repeat(max - n)}</i>`;
const getPath = (o, p) => p.split(".").reduce((a, k) => a[k], o);
function setPath(o, p, v) { const ks = p.split("."); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; }

// 메뉴 버튼 소리: 뒤로 가기·닫기 / 출격·확정 / 그 밖은 딸깍
const UI_SND = { back: "back", ovclose: "back", quit: "back", start: "confirm", enter: "confirm", diffpick: "confirm", resume: "confirm", restart: "confirm",
  replay: "confirm", nextstage: "confirm", nextlesson: "confirm", storypost: "confirm", scene: "confirm", tostory: "confirm", totraining: "confirm" };

// 게임패드에서 바꿀 수 있는 동작
const PAD_ACTS = [["fire", "레이저"], ["missile", "미사일"], ["skill", "스킬 발동"], ["dodge", "고속 회피"], ["item", "아이템 사용"], ["itemNext", "아이템 교체"],
  ["camera", "시점 전환"], ["modeNext", "비행 모드"], ["reset", "리셋"], ["pause", "일시정지"], ["hud", "HUD 표시 전환"]];

// 패드가 안 잡힐 때 원인 구분용: 브라우저가 실제로 보고하는 내용
function padDiag() {
  const out = [];
  if (!window.isSecureContext) out.push("보안 연결(https)이 아님 → 패드 사용 불가");
  let inFrame = false; try { inFrame = window.top !== window; } catch (_) { inFrame = true; }
  if (inFrame) out.push("다른 페이지 안에 끼워진 화면");
  try { const pp = document.permissionsPolicy || document.featurePolicy; if (pp && pp.allowsFeature && !pp.allowsFeature("gamepad")) out.push("이 페이지에서 패드 기능이 막혀 있음(권한 정책)"); } catch (_) { /* 미지원 */ }
  if (!navigator.getGamepads) out.push("이 브라우저는 게임패드 기능을 지원하지 않음");
  else {
    try {
      const list = Array.from(navigator.getGamepads() || []).filter(Boolean);
      out.push(list.length ? `브라우저가 본 장치 ${list.length}개: ${list.map((p) => `${p.id} (축 ${p.axes.length}·버튼 ${p.buttons.length}${p.connected ? "" : "·끊김"})`).join(", ")}` : "브라우저가 본 패드 0개 — 패드 버튼을 눌러도 계속 0개면 기기·브라우저가 패드를 넘겨주지 않는 것");
    } catch (e) { out.push("패드 목록 읽기 실패: " + (e && e.name || "오류")); }
  }
  return out.join(" · ");
}

export class UI {
  constructor(game) {
    this.game = game;
    this.vn = new VN(game);
    this.tut = new Tutorial(this);   // 처음 하는 사람용 안내
    this.root = document.getElementById("ui");
    this.screen = null;
    this.tab = "control";
    const d = { mode: "race", map: MAP_LIST[0].id, track: null, laps: 2, rivals: 3, subject: null, fs: "timed", variant: "dm", bots: 5, time: 180, mission: MISSIONS[0].id, team: 0 };
    this.sel = Object.assign(d, settings.last || {});
    if (this.sel.mode === "tag" || this.sel.mode === "maze") this.sel.mode = "race";   // 메뉴에서 뺀 드론 태그·미로찾기가 저장돼 있으면 기본 모드로
    if (this.sel.mode === "tracking" || (this.sel.mode === "freestyle" && this.sel.fs !== "free")) this.sel.mode = "race";   // 숨긴 모드가 저장돼 있으면 레이싱으로
    if (!MAPS[this.sel.map] || !(MAP_LIST.includes(MAPS[this.sel.map]) || (this.sel.mode === "race" && RACE_MAP_LIST.includes(MAPS[this.sel.map])) || (this.sel.mode === "freestyle" && TRAIN_MAP_LIST.includes(MAPS[this.sel.map])))) this.sel.map = MAP_LIST[0].id;   // 숨긴 맵이 저장돼 있으면 첫 맵으로

    this.root.addEventListener("click", (e) => {
      const el = e.target.closest("[data-a]");
      if (!el || !this.root.contains(el)) return;
      const fn = this[`a_${el.dataset.a}`];
      if (fn) { this.game.sound.play(UI_SND[el.dataset.a] || "click"); fn.call(this, el.dataset.v, el); }
    });
    // 격납고 파츠: 카드에 올리거나 초점을 주면 기체·성능 막대로 미리 본다
    const pvOf = (e) => { const el = e.target.closest && e.target.closest("[data-pv]"); return el ? el.dataset.pv : null; };
    this.root.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") { const id = pvOf(e); if (id && id !== this._hov) this._ptHover((this._hov = id)); } });
    this.root.addEventListener("pointerout", (e) => { if (this._hov && pvOf(e) === this._hov && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(`[data-pv="${this._hov}"]`))) { this._hov = null; this._ptHover(null); } });
    this.root.addEventListener("focusin", (e) => { if (this.screen === "hangar" && this._gtab === "parts") this._ptHover(pvOf(e)); });
    this.root.addEventListener("input", (e) => this._input(e.target));
    this.root.addEventListener("change", (e) => this._input(e.target, true));
    addEventListener("keydown", (e) => {
      // 비행 중 H: HUD 표시 수준 전환(전체 → 최소 → 끄기). 실제 전환은 HUD 가 입력 큐에서 꺼내 처리
      if (e.code === "KeyH" && !e.repeat && this.game.state === "play" && !(e.target instanceof HTMLInputElement)) { this.game.input.queue.push("hud"); return; }
      // 타이틀: 아무 키나 누르면 메뉴로
      if ((this.screen === "title" || this.screen === "intro") && !["ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight"].includes(e.code)) { e.preventDefault(); this.a_enter(); return; }
      if (e.code === "Escape" && this._rebind) { this._rebind = null; this.game.input.suppressNavUntil = 0; this.redraw(); return; }
      if (e.code === "Escape" && this.root.querySelector("[data-ovl]")) { this.a_ovclose(); return; }
      // 하위 메뉴(.lm): 방향키는 패드처럼 가까운 칸·단추로 (Enter 는 고른 단추를 누른다)
      if (this.root.querySelector(".lm") && !this.root.querySelector("[data-ovl]") && !(e.target instanceof HTMLInputElement)) {
        const d = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[e.code];
        if (d) { e.preventDefault(); this.game.padui._nav(d); return; }
      }
      if ((this.screen === "main" || this.screen === "group") && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        const cards = [...this.root.querySelectorAll(".hcard")], i = cards.indexOf(document.activeElement), d = e.code === "ArrowUp" || e.code === "ArrowLeft" ? -1 : 1;
        if (cards.length) cards[i < 0 ? 0 : (i + d + cards.length) % cards.length].focus();
        e.preventDefault(); return;
      }
      // PVP 메뉴: 방향키·Enter 로 패드처럼 이동 (입력 칸에서는 그대로)
      if (this.screen === "pvp" && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLSelectElement)) {
        const d = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[e.code];
        if (d) { e.preventDefault(); this.game.padui._nav(d); return; }
        if ((e.code === "Enter" || e.code === "NumpadEnter") && this.game.padui.cur) { e.preventDefault(); this.game.padui._nav("ok"); return; }
      }
      if (e.code !== "Escape" || !this.screen) return;
      if (this.screen === "pvp" && !(e.target instanceof HTMLInputElement)) { this.a_back(); return; }
      if (["setup", "hangar", "settings", "help", "group"].includes(this.screen)) this.a_back();
    });
    // 정비소: 드래그로 회전
    let dragging = false, lx = 0;
    this.root.addEventListener("pointerdown", (e) => { if (e.target.closest(".view, [data-stage]") && !e.target.closest("button")) { dragging = true; lx = gamePt(e).x; } });
    addEventListener("pointermove", (e) => { if (dragging) { const x = gamePt(e).x; this.game.menu.angle -= (x - lx) * 0.008; this.game.menu.drag = 0; lx = x; } });
    addEventListener("pointerup", () => (dragging = false));
    // 썸네일이 준비되면 화면의 자리표시를 그림으로 바꾼다
    game.thumbs.onReady((kind, id, url) => this.root.querySelectorAll(`[data-thumb="${kind}:${id}"]`).forEach((el) => { el.innerHTML = `<img src="${url}" alt="">`; }));
    addEventListener("resize", () => requestAnimationFrame(() => { if (this.screen) this._syncStage(); }));
  }

  show(name, data) {
    if (name !== "result") GP.claimParts();   // 결과 화면을 떠나면 대기 중이던 보상 파츠를 인벤토리에 반영
    if (name !== "intro" && this._introV) { this._introOut = false; this.screen = name; this._introEnd(true); }   // 다른 화면이 바로 뜨면 영상을 치운다
    this.screen = name;
    this.data = data;
    this.game.menu.close = name === "hangar";
    this.root.innerHTML = this[`s_${name}`](data);
    const sc = this.root.querySelector("[data-scroll]") || this.root.querySelector(".screen");
    if (sc && this._scroll && this._scroll.name === name) sc.scrollTop = this._scroll.y;
    this._scroll = null;
    this._syncStage();
    if (name === "title") this._titleShow(); else clearInterval(this._slideT);
    // 시작 영상 동안은 조용히 있다가 타이틀이 뜰 때부터 메뉴 음악을 튼다
    const mu = this.game.music;
    if (name === "intro") { if (mu) mu.setMood("-"); this._hush = true; } else if (this._hush) { this._hush = false; if (mu) mu.setMood(null); }
    if (name === "intro") this._introPlay();
    if (name === "setup") this.game.thumbs.want("map", [...(this.sel.mode === "race" ? RACE_MAP_LIST : this.sel.mode === "freestyle" ? TRAIN_MAP_LIST : []), ...MAP_LIST, ...TF_MAP_LIST, ...RACE_MAP_LIST, ...TRAIN_MAP_LIST].map((mp) => mp.id));
    if (name === "setup") { try { RGN.mountAll(this.root); } catch (e) { for (const b of this.root.querySelectorAll(".rgnbox")) b.style.display = "none"; } }   // 돌파 작전: 작전 지역 지형 홀로그램
    if (name === "hangar") this._wantThumbs();
    if (this.tut) this.tut.onShow(name);
  }

  // 3D 무대: 화면별 장면을 고르고, [data-stage] 영역 가운데에 오도록 맞춘다
  _syncStage() {
    const menu = this.game.menu;
    menu.setMode(this.screen === "main" || this.screen === "setup" ? this.sel.mode : null);
    if (this._ptKey && this.screen !== "hangar") this._ptClear();   // 격납고를 나가면 미리보기를 버리고 장착한 모습으로
    menu.low = this.screen === "hangar" && this._gtab === "parts";
    if (menu.previewSkill) { const sk = this.screen === "hangar" && this._gtab === "skill" ? this._skPv || GP.skillEquipped() : null; menu.previewSkill(sk, sk && this._skPvLook ? this._skPvLook(sk) : null); }   // 스킬 트리: 고른 노드(분기)를 미리보기에 반영
    const st = this.root.querySelector("[data-stage]");
    if (!st || !st.offsetWidth) { menu.focus = null; return; }
    let x = 0, y = 0, e = st;
    while (e && e !== this.root) { x += e.offsetLeft - (e.scrollLeft || 0); y += e.offsetTop; e = e.offsetParent; }
    const w = st.offsetWidth, h = st.offsetHeight;
    menu.focus = { x: x + w / 2 - innerWidth / 2, y: y + h / 2 - innerHeight / 2, w, h };
  }
  // 같은 화면을 스크롤 위치를 유지하며 다시 그림
  redraw() {
    const sc = this.root.querySelector("[data-scroll]") || this.root.querySelector(".screen");
    this._scroll = { name: this.screen, y: sc ? sc.scrollTop : 0 };
    const side = this.root.querySelector(".side");
    const sy = side ? side.scrollTop : 0;
    this.show(this.screen, this.data);
    const side2 = this.root.querySelector(".side");
    if (side2) side2.scrollTop = sy;
  }
  hide() { GP.claimParts(); this.screen = null; this.root.innerHTML = ""; }

  update() {
    // 설정 > 입력장치: 게임패드 축 실시간 표시
    if (this.screen !== "settings" || this.tab !== "input") return;
    if (this._rebind) this._rebindTick();
    if (this._cal) { const now = performance.now(); this._calibTick(Math.min(1, (now - (this._calT || now)) / 1000)); this._calT = now; }
    const inp = this.game.input, box = this.root.querySelector("#padlive");
    if (!box) return;
    const name = inp.padName || "";
    const diag = name ? "" : padDiag();
    if (box.dataset.name !== name || box.dataset.n !== String(inp.padAxes.length) || box.dataset.diag !== diag) {
      box.dataset.name = name; box.dataset.n = String(inp.padAxes.length); box.dataset.diag = diag;
      box.innerHTML = name
        ? `<div style="font-size:13px;font-weight:700">🎮 ${esc(inp.padInfo ? inp.padInfo.name : "게임패드")} 연결됨</div><div class="muted" style="font-size:12px">${esc(name)}</div><div class="axes">${inp.padAxes.map((_, i) => `<div class="axis">축 ${i}<div class="b"><i data-ax="${i}"></i></div></div>`).join("")}</div>`
        : `<div class="muted">연결된 게임패드/조종기가 없습니다. USB·블루투스로 연결한 뒤 아무 버튼이나 눌러 보세요.</div><div class="muted" style="font-size:11.5px;margin-top:6px">진단: ${esc(diag)}</div>`;
    }
    box.querySelectorAll("[data-ax]").forEach((el) => { el.style.left = `${(inp.padAxes[+el.dataset.ax] * 0.5 + 0.5) * 100}%`; });
  }

  // ── 공통 조각 ──
  seg(key, opts, cur, act = "sel") {
    return `<div class="seg">${opts.map(([v, l]) => `<button data-a="${act}" data-k="${key}" data-v="${esc(v)}" class="${String(cur) === String(v) ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
  }
  range(path, label, min, max, step, unit = "", hint = "") {
    const v = getPath(settings, path);
    return `<div class="opt"><label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-set="${path}" data-unit="${unit}"><output>${v}${unit}</output>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;
  }
  toggle(path, label, hint = "") {
    return `<div class="opt"><label>${label}</label>${this.seg(path, [[true, "켜기"], [false, "끄기"]], getPath(settings, path), "set")}${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;
  }
  // 0~1 값을 % 로 보여 주는 슬라이더
  pct(path, label, min, max, step, hint = "") {
    const v = getPath(settings, path);
    return `<div class="opt"><label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-set="${path}" data-pct="1"><output>${Math.round(v * 100)}%</output>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;
  }
  // 켜고 끄는 스위치 카드 (누르면 반전)
  sw(path, label, hint = "") {
    const on = !!getPath(settings, path);
    return `<button class="sw ${on ? "on" : ""}" data-a="flip" data-k="${path}" aria-pressed="${on}"><span class="knob"></span><span class="tx"><b>${label}</b>${hint ? `<i>${hint}</i>` : ""}</span></button>`;
  }

  // ── 메인 ──
  // 카드·목록에 쓰는 3D 썸네일 (준비 전에는 자리표시)
  _thumb(kind, id) {
    const url = this.game.thumbs[kind][id];
    return `<span class="thumb" data-thumb="${kind}:${id}">${url ? `<img src="${url}" alt="">` : `<i class="ph"></i>`}</span>`;
  }

  _cap(id) {
    const m = MODE_META[id];
    return `<h1>${m.name}</h1><p>${m.desc}</p>
      <button class="primary go" data-a="mode" data-v="${id}"${id === "training" ? ' style="color:var(--ink);text-shadow:none"' : ""}>모드 설정 <span aria-hidden="true">→</span></button>`;
  }

  // ── 타이틀 화면: 3D 장면을 배경으로 로고만. 누르면 메뉴로 ──
  s_title() {
    // 첫 장면만 바로 받고, 나머지는 차례가 오기 직전에 받는다 (겹쳐 놓은 그림은 loading="lazy" 로는 미뤄지지 않는다)
    const slides = TITLE_SLIDES.map(([f], i) => `<figure class="slide ${i ? "" : "on"}"><img ${i ? `data-src="img/title/${f}.jpg"` : `src="img/title/${f}.jpg" fetchpriority="high"`} alt="" decoding="async"></figure>`).join("");
    return `<div class="screen titlescreen" data-a="enter">
      <div class="slides">${slides}</div>
      <div class="tcast" aria-hidden="true"><img src="img/title/keyart.webp" srcset="img/title/keyart-1280.webp 1280w, img/title/keyart.webp 2400w" sizes="(max-aspect-ratio: 1/1) 114vh, 137vh" alt="" decoding="async" fetchpriority="high"></div>
      <div class="tbox"><div class="tlogo"><b>FPV</b> PROJECT</div></div>
      <div class="press">START</div>
      <div class="tver">${VERSION}</div>
    </div>`;
  }
  // 타이틀 슬라이드: 장면마다 천천히 밀고 당기며(켄 번스) 겹쳐 바뀐다
  _titleShow() {
    clearInterval(this._slideT);
    let i = 0;
    const load = (k) => { const img = this.root.querySelectorAll(".titlescreen .slide img")[k]; if (img && img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; } };
    setTimeout(() => load(1), 2500);                       // 다음 장면은 첫 장면이 뜬 뒤 미리
    this._slideT = setInterval(() => {
      const els = this.root.querySelectorAll(".titlescreen .slide");
      if (!els.length) { clearInterval(this._slideT); return; }
      const n = (i + 1) % els.length, img = els[n].querySelector("img");
      load(n);
      if (!img.complete) return;                           // 아직 못 받았으면 다음 차례에 (빈 장면으로 넘어가지 않게)
      els[i].classList.remove("on"); i = n;
      els[i].classList.add("on");
      load((i + 1) % els.length);
    }, 4800);
  }
  // 앱을 열면 시작 영상(실행마다 한 번) → 타이틀(START) → 메인 메뉴. 메뉴 음악은 타이틀부터.
  // 브라우저가 소리를 막으면(누르기 전) 첫 장면에서 재생 단추를 띄우고, 누르면 처음부터 소리와 함께 튼다. 그 뒤에 누르면 건너뛰기
  a_enter() {
    if (this.screen === "intro") return this.a_introskip();
    if (this.screen === "title") this.show("main");
  }
  _introLoad() {
    for (const f of ["keyart-1280.webp", TITLE_SLIDES[0][0] + ".jpg"]) new Image().src = "img/title/" + f;   // 영상이 도는 동안 타이틀 그림을 받아 둔다
    const v = (this._introV = document.createElement("video"));
    v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", ""); v.preload = "auto"; v.disablePictureInPicture = true; v.src = "img/title/intro.mp4";
  }
  s_intro() { return `<div class="screen intro" data-a="introskip" aria-label="시작 영상 — 누르면 건너뛰기"><span class="iplay" hidden aria-hidden="true"></span></div>`; }
  _introPlay() {
    this._introLoad();
    const v = this._introV, box = this.root.querySelector(".intro");
    box.prepend(v); this._introT0 = performance.now(); this._introOut = false;
    v.muted = !!settings.mute; try { v.volume = clamp(settings.volume ?? 1, 0, 1); } catch (_) { /* iOS 는 기기 음량만 */ }
    v.onended = () => this._introEnd(); v.onerror = () => this._introEnd(true);
    const go = () => { const p = v.play(); return p && p.catch ? p : Promise.resolve(); };
    this._introGo = go; this._introWait = false;
    go().catch(() => { if (this._introOut) return; this._introWait = true; const b = this.root.querySelector(".iplay"); if (b) b.hidden = false; try { v.currentTime = 0.05; } catch (_) { /* 첫 장면을 보여 준다 */ } });
    // 한동안 한 장면도 나아가지 않으면(느린 연결) 기다리지 않고 타이틀로
    let last = -1, at = performance.now(); clearInterval(this._introW);
    this._introW = setInterval(() => { const n = performance.now(); if (this._introWait) { at = n; return; } if (document.hidden) { v.pause(); at = n; return; } if (v.paused && !v.ended && !this._introOut && last >= 0) go().catch(() => {}); if (v.currentTime !== last) { last = v.currentTime; at = n; } else if (n - at > (last > 0 ? 5000 : 8000)) this._introEnd(true); }, 250);
  }
  a_introskip() {
    if (this._introWait) {   // 첫 누름: 소리와 함께 처음부터
      this._introWait = false; this._introT0 = performance.now(); const b = this.root.querySelector(".iplay"), v = this._introV; if (b) b.hidden = true;
      try { v.currentTime = 0; } catch (_) { /* 무시 */ }
      this._introGo().catch(() => { if (this._introOut) return; v.muted = true; return this._introGo().catch(() => this._introEnd(true)); }); return;
    }
    if (performance.now() - (this._introT0 || 0) > 350) this._introEnd();
  }
  _introEnd(now) {
    if (this._introOut) return; this._introOut = true;
    clearInterval(this._introW);
    const v = this._introV, box = this.root.querySelector(".intro"); this._introV = null;
    const fin = () => { if (v && !v.muted && v.currentTime > 0) try { this.game.sound._init(); } catch (_) { /* 첫 터치 때 다시 */ } if (v) { v.onended = v.onerror = null; v.pause(); v.removeAttribute("src"); v.load(); v.remove(); } if (this.screen === "intro") this.show("title"); };
    if (now || !box) return fin();
    box.classList.add("out"); const v0 = v ? v.volume : 0; let i = 0;   // 0.35초에 걸쳐 어두워지며 소리도 함께 줄인다
    const t = setInterval(() => { i++; try { v.volume = Math.max(0, v0 * (1 - i / 7)); } catch (_) { /* 무시 */ } if (i >= 7) { clearInterval(t); fin(); } }, 50);
  }

  // ── 난이도 선택 오버레이 (설정 화면 위에 겹쳐 뜬다) ──
  _openDiff(andStart) {
    this._ovStart = !!andStart;
    const cur = settings.difficulty, info = {
      easy: { icon: "🟢", lines: ["적 계급: 병 위주 (이병~병장)", "느리고 조준이 서툽니다", "받는 피해 60%"] },
      normal: { icon: "🟡", lines: ["적 계급: 부사관 위주 (하사~원사)", "균형 잡힌 기본 난이도", "받는 피해 100%"] },
      hard: { icon: "🔴", lines: ["적 계급: 장교 위주 (소위~대위 이상)", "빠르고 정확합니다", "받는 피해 130%"] },
    };
    const cards = Object.entries(DIFFICULTY).map(([k, v]) => `<button class="dcard ${k === cur ? "sel" : ""} d-${k}" data-a="diffpick" data-v="${k}">
        <span class="di">${info[k].icon}</span><b>${v.name}</b><ul>${info[k].lines.map((l) => `<li>${l}</li>`).join("")}</ul>
        <span class="dgo">${this._ovStart ? "이 난이도로 출격 →" : k === cur ? "선택됨" : "선택"}</span></button>`).join("");
    this.root.querySelector("[data-ovl]")?.remove();
    this.root.insertAdjacentHTML("beforeend", `<div class="ovl" data-ovl><div class="ovbox">
      <div class="ovh"><span class="en">DIFFICULTY</span><h2>난이도 선택</h2></div>
      <div class="dgrid">${cards}</div>
      <p class="ranklegend">적은 계급이 높을수록 강하고, 기체의 포인트 색으로 구분됩니다 — <i style="--k:#ffd21f">병</i><i style="--k:#35d06a">부사관</i><i style="--k:#5aa9ff">장교</i><i style="--k:#ff4a5a">영관·장성</i> 큰 적(전차·전투함·거대로봇)일수록 높은 계급이 탑니다.</p>
      <div class="ovact"><button class="ghost" data-a="ovclose">${this._ovStart ? "취소" : "닫기"}</button></div></div></div>`);
    requestAnimationFrame(() => this.root.querySelector("[data-ovl]")?.classList.add("in"));
  }
  a_diffopen() { this._openDiff(false); }
  a_ovclose() { this.root.querySelector("[data-ovl]")?.remove(); this._ovStart = false; }
  a_diffpick(v) {
    if (!DIFFICULTY[v]) return;
    settings.difficulty = v; save();
    const go = this._ovStart;
    this.a_ovclose();
    if (go) { this._diffOk = true; this.a_start(); } else this.redraw();
  }

  // ── 메인: 연습 · 스토리 · 게임 세 갈래 ──
  // 카드 한 줄 — 첫 페이지와 모든 하위 메뉴가 같이 쓴다: 색 띠 · 영문 라벨 · 이름 · 설명 · 배경 · 번호 · 오른쪽 원형 단추
  //  o: { c 색, en, name, desc, badge, list, img(타이틀 그림) | pic(메뉴 아틀라스 키) | thumb(맵 id), no(false 면 번호 없음), k, cur(고른 칸 ✓), locked(잠김) }
  _hcard(act, id, o, i) {
    const lk = !!(o.locked || o.soft);   // locked = 누를 수 없음 · soft = 흐리게 + 자물쇠지만 눌러서 내용은 볼 수 있음
    const bg = o.route ? `<span class="hbg hroute" aria-hidden="true">${o.route}</span>` : o.pic ? `<span class="hbg hpic" aria-hidden="true">${dImg(o.pic)}</span>` : o.thumb ? `<span class="hbg hthumb" aria-hidden="true">${this._thumb("map", o.thumb)}</span>` : `<span class="hbg" aria-hidden="true"></span>`;
    const no = o.no === false ? "" : `<span class="hno" aria-hidden="true">${o.no != null ? esc(o.no) : String(i + 1).padStart(2, "0")}</span>`;
    return `<button class="hcard${o.no === false ? "" : " hasno"}${o.cur ? " cur" : ""}${lk ? " lk" : ""}" style="--c:${o.c};${o.img ? `--img:url(img/title/${o.img}.jpg);` : ""}--d:${Math.min(i, 8) * 70}ms"${o.locked ? " disabled" : ` data-a="${act}" data-v="${esc(id)}"${o.k ? ` data-k="${o.k}"` : ""}`}${o.cur ? ' aria-pressed="true"' : ""}>
      ${bg}<span class="hshade" aria-hidden="true"></span>${no}
      ${o.badge ? `<span class="hbadge">${esc(o.badge)}</span>` : ""}
      <span class="htx"><small>${esc(o.en || "")}</small><b>${esc(o.name)}</b><em>${esc(o.desc || "")}</em>${o.list ? `<span class="hlist">${o.list.map((x) => `<i>${esc(x)}</i>`).join("")}</span>` : ""}</span>
      <span class="hgo" aria-hidden="true">${lk ? D_LOCK : o.cur ? "✓" : "→"}</span>
    </button>`;
  }
  s_main() {
    const sp = progress(), tp = TR.progress();
    const hubs = Object.entries(HUB).filter(([, h]) => !h.hidden).map(([id, h], i) => this._hcard("hub", id, Object.assign({}, h,
      id === "story" ? { badge: `${sp} / ${story().flat.length} 단계` } : id === "practice" ? { badge: `훈련 ${tp} / ${TR.LESSONS.length}`, list: h.items.map((k) => SUB[k].name || MODE_META[k].name) } : h.items ? { list: h.items.map((k) => (MODE_META[k] || SUB[k] || {}).name) } : {}), i)).join("");
    return `<div class="screen hub">
      <header class="hhead"><div class="logo"><b>FPV</b> PROJECT</div>
        <span class="hicons"><button class="hpts" data-a="gq" title="포인트 · 퀘스트">◆ ${GP.points().toLocaleString()}P${(() => { const q = GP.quests(); const n = [...q.daily, ...q.weekly].filter((x) => !x.done).length; return n ? `<i>${n}</i>` : ""; })()}</button><button class="hic" data-a="go" data-v="hangar" title="격납고 (커스텀·업그레이드)" aria-label="격납고">🛠</button><button class="hic" data-a="go" data-v="settings" title="설정" aria-label="설정">⚙</button><button class="hic" data-a="go" data-v="help" title="조작법" aria-label="조작법">🎮</button></span></header>
      <nav class="hcards wide n5" aria-label="메뉴">${hubs}</nav>
    </div>`;
  }
  a_hub(v) {
    if (v === "story") { this._group = null; this._stDetail = false; this.sel.mode = "challenge"; this.sel.stab = "main"; this._persist(); return this.show("setup"); }
    if (v === "race" || v === "strike" || v === "fleetwar") { this._group = null; return this.a_sub(v); }   // 첫 페이지 카드에서 바로 설정으로 (뒤로 = 첫 페이지)
    if (HUB[v]) { this._group = v; this.show("group"); }
  }
  // ── 하위 메뉴: 연습(비행훈련·자유 비행) / 게임(레이싱·트래킹·프리스타일·서바이벌) ──
  // ── 돌파 작전 협동 대기실: 같은 맵 방에 모여 방장이 시작 (최대 4인) ──
  s_coop() {
    const camp = campOf(this.sel.camp);
    setTimeout(() => this._coopJoin(), 0);
    return this._lscreen("lm-coop", "#35ff7a", "CO-OP · 돌파 작전", "협동 대기실", `<div class="lscroll" data-scroll>
        <p class="hint2"><b>${esc(camp.name)}</b> · ${esc(this._msLabel(this.sel.op || 1))} · 최대 4인</p>
        <div data-coopst class="hint2">연결 중…</div>
        <ol data-cooplist style="font:600 15px 'Noto Sans KR',sans-serif;line-height:1.9;margin:10px 0 14px 18px"></ol>
      </div>`, { back: ["coopleave", "← 나가기"], foot: `<div class="startbar"><span class="sum"></span><button class="primary" data-a="coopgo" data-coopgo disabled>출격 시작 →</button></div>` });
  }
  async _coopJoin() {
    const tier = this._stier();   // 난이도(일반·하드·헬)도 방 이름에: 같은 난이도끼리 모인다
    this.sel.op = (loadRun(campOf(this.sel.camp).id, tier) || { m: 1 }).m;   // 방은 캠페인 + 미션마다: 같은 미션을 할 사람끼리 모인다 (저마다 자기 진행으로)
    const room = `fpv-strike-${campOf(this.sel.camp).id}${tier === "normal" ? "" : "-" + tier}-m${this.sel.op}`.toLowerCase().replace(/[^a-z0-9_.-]/g, "");
    this._coopName = (getNick && getNick()) || "파일럿";
    let t = null; try { t = await connect(); } catch (_) { t = null; }
    const st = () => this.root.querySelector("[data-coopst]");
    if (!t || typeof t.join !== "function") { if (st()) st().textContent = "온라인 방을 쓸 수 없습니다 — 혼자(AI 윙맨)로 출격합니다"; this._coop = { offline: true }; this._coopDraw(); return; }
    let r = null; try { r = await Promise.race([t.join(room), new Promise((res) => setTimeout(() => res(null), 8000))]); } catch (_) { r = null; }
    if (!r) { if (st()) st().textContent = "방에 들어가지 못했습니다 — 혼자(AI 윙맨)로 출격합니다"; this._coop = { offline: true }; this._coopDraw(); return; }
    const me = t.me();
    this._coop = { t, r, me, j: Date.now() };
    r.presence({ n: this._coopName, j: this._coop.j, cs: 1 });
    clearInterval(this._coopIv);
    this._coopIv = setInterval(() => { if (this.screen !== "coop") { clearInterval(this._coopIv); return; } this._coopDraw(); }, 400);
    this._coopDraw();
  }
  _coopPeers() {
    const C = this._coop; if (!C || !C.r) return [];
    return C.r.peers().filter((p) => p.presence && p.presence.cs).map((p) => ({ id: p.peer, n: String(p.presence.n || "파일럿").slice(0, 16), j: +p.presence.j || 0, go: p.presence.go, me: p.sameTab || p.peer === C.me })).sort((a, b) => a.j - b.j || (a.id < b.id ? -1 : 1));
  }
  _coopDraw() {
    const C = this._coop, list = this.root.querySelector("[data-cooplist]"), btn = this.root.querySelector("[data-coopgo]"), st = this.root.querySelector("[data-coopst]");
    if (!list || !btn) return;
    if (C && C.offline) { list.innerHTML = `<li>${esc(this._coopName || "나")} (나) + AI 윙맨 3기</li>`; btn.disabled = false; btn.textContent = "혼자 출격 →"; return; }
    const ps = this._coopPeers(), four = ps.slice(0, 4), host = four[0], meIn = four.some((p) => p.me);
    list.innerHTML = four.map((p, i) => `<li>${esc(p.n)}${p.me ? " (나)" : ""}${i === 0 ? " · 방장" : ""}</li>`).join("") + (ps.length > 4 ? `<li style="opacity:.6">대기 ${ps.length - 4}명 (가득 참)</li>` : "");
    const amHost = host && host.me;
    if (st) st.textContent = !meIn ? "방이 가득 찼습니다 (4인). 자리가 나면 들어갑니다" : amHost ? `참가자 ${four.length}명 — 준비되면 출격을 누르세요${four.length === 1 ? " (혼자면 AI 윙맨 3기)" : ""}` : "방장이 출격을 누르면 시작합니다";
    btn.disabled = !amHost; btn.textContent = amHost ? `출격 시작 (${four.length}명) →` : "방장 대기 중…";
    // 방장이 출격을 누르면: go = { t, sd, ids } → 모두 같은 설정으로 시작
    const g = host && host.go;
    if (g && meIn && g.ids && g.ids.includes(C.me) && g.t !== this._coopStarted && Date.now() - g.t < 15000) this._coopStart(g, host.id);
  }
  a_coopgo() {
    const C = this._coop;
    if (C && C.offline) { this.sel.party = "solo"; return this.a_start(); }
    const four = this._coopPeers().slice(0, 4);
    if (!C || !four.length || !four[0].me) return;
    const g = { t: Date.now(), sd: Math.floor(Math.random() * 1e9), ids: four.map((p) => p.id), op: this.sel.op || 1 };
    C.r.presence({ n: this._coopName, j: C.j, cs: 1, go: g });
    this._coopStart(g, C.me);
  }
  _coopStart(g, hostId) {
    const C = this._coop;
    this._coopStarted = g.t; clearInterval(this._coopIv);
    const s = this.sel;
    // 모두 같은 캠페인·미션(방 이름) — 저마다 자기 진행(ⓟ·업그레이드·목숨)으로 출격하고 자기 진행을 저장한다
    const op = Math.max(1, Math.min(STRIKE_N, g.op | 0 || s.op || 1)), camp = campOf(s.camp).id;
    this.game.startSession({ mode: "strike", variant: "strike", camp, tier: this._stier(camp), run: true, map: campMap(camp, op), difficulty: STRIKE_DIFF[op - 1], op, dda: false,
      coop: { ids: g.ids.slice(0, 4), host: hostId, seed: g.sd, name: this._coopName },
      net: { room: C.r, me: C.me, mid: `strike-${g.t}`, host: hostId === C.me, client: null, elapsed: 0 } });
  }
  a_coopleave() { const C = this._coop; clearInterval(this._coopIv); if (C && C.r) { try { C.r.presence({ cs: 0, go: null }); C.r.leave(); } catch (_) { /* 이미 나감 */ } } this._coop = null; this.show("setup"); }

  // ── 레이드: 참가 / 관전 ──
  s_raid() {
    const now = Date.now(), left = 3600 - Math.floor((now % 3600000) / 1000), wv = Math.floor(((now % 3600000) / 1000) / 600) + 1;
    const cards = [
      ["join", { name: "참가", en: "JOIN RAID", c: "#ff3d4d", img: "9-empire", desc: "지금 진행 중인 레이드에 바로 합류. 맞히고 격추해 모은 ⓟ로 화력·장갑·기동·스킬을 강화합니다.", list: ["언제든 참가·이탈", "ⓟ 업그레이드", "연속 격추 궤도 폭격"] }],
      ["spec", { name: "관전", en: "SPECTATE", c: "#21d4fd", img: "4-story", desc: "싸우지 않고 보스와 참가자들을 따라다니며 지켜봅니다. [발사] 버튼으로 대상을 바꿉니다.", list: ["보스·참가자 시점 전환", "피해 순위판"] }],
    ].map(([k, o], i) => this._hcard("raidgo", k, o, i)).join("");
    setTimeout(() => this._raidStatus(), 0);
    return this._lscreen("lm-raid", "#b44cff", "RAID · 우주 전쟁", "레이드", `<p class="hint2">이번 레이드: 웨이브 ${wv}/6 · 정각까지 ${Math.floor(left / 60)}분 ${left % 60}초<br><span data-raidst>온라인 방 확인 중…</span></p>${this._list(cards, "레이드")}`);
  }
  async _raidStatus() {
    const el = this.root.querySelector("[data-raidst]"); if (!el) return;
    let t = null; try { t = await connect(); } catch (_) { t = null; }
    const el2 = this.root.querySelector("[data-raidst]"); if (!el2) return;
    el2.textContent = t && t.kind === "room" ? `온라인 방 연결 가능 · 지금 접속 ${t.lobby.peers().length}명 — 같은 링크로 들어온 사람과 함께 싸웁니다` : t ? "같은 브라우저의 다른 탭끼리만 연결됩니다 (온라인 방은 claude.ai 링크에서)" : "온라인 방을 쓸 수 없어 AI 윙맨과 혼자 진행합니다 (온라인은 claude.ai 링크에서)";
  }
  async a_raidgo(v) {
    if (this._raidBusy) return; this._raidBusy = true;
    const st = this.root.querySelector("[data-raidst]"); if (st) st.textContent = "레이드 방에 들어가는 중…";
    let net = null;
    try {
      const t = await connect();
      if (t && typeof t.join === "function") {
        const room = await Promise.race([t.join("fpv-raid"), new Promise((r) => setTimeout(() => r(null), 8000))]);
        const me = t.me ? t.me() : null;
        if (room && me) net = { room, me, mid: "raid-" + Math.floor(Date.now() / 3600000), host: true, client: null, elapsed: 0 };
      }
    } catch (_) { net = null; }
    this._raidBusy = false;
    this.game.startSession({ mode: "raid", map: "orbit", difficulty: "normal", raid: { spectate: v === "spec", name: (getNick && getNick()) || "파일럿" }, net });
  }

  // ── 하위 메뉴 공통 틀: 머리줄(← 뒤로 + 영문 라벨·제목 [+ 오른쪽 탭]) · 본문 · 아래 단추줄 (첫 페이지와 같은 .hub 양식) ──
  _lscreen(cls, c, en, title, body, o = {}) {
    return `<div class="screen hub lm ${cls}" style="--c:${c}">
      <header class="hhead"><button class="back" data-a="${o.back ? o.back[0] : "back"}">${o.back ? o.back[1] : "← 뒤로"}</button><h2><span class="en">${esc(en)}</span>${title}</h2>${o.head || ""}</header>
      ${body}${o.foot || ""}
    </div>`;
  }
  // 한 줄씩 쌓는 목록 (길면 스크롤)
  _list(rows, label) { return `<nav class="hcards wide lst" data-scroll aria-label="${esc(label)}">${rows}</nav>`; }
  // 설정 화면의 단계 한 묶음: STEP · 제목 · 지금 고른 것 + 고르는 줄들
  _lsec(n, title, pick, html) {
    return `<section class="lsec" data-step="${n}"><div class="lsh"><small>STEP ${n}</small><h3>${title}</h3>${pick ? `<span class="pick">${esc(pick)}</span>` : ""}</div>${html}</section>`;
  }
  // 설정 화면의 고르는 줄 (맵 · 코스 · 과목 …): 첫 페이지 칸과 같은 모양, 고르면 ✓
  _prow(k, v, on, o, i = 0) { return this._hcard("sel", v, Object.assign({ k, cur: on, no: false }, o), i); }
  _picks(rows) { return `<div class="hcards wide pick">${rows}</div>`; }
  _foot(sum, btns) { return `<div class="startbar"><span class="sum">${esc(sum)}</span>${btns}</div>`; }
  // 머리줄 오른쪽 탭 (단추 묶음): items = [[값, 글자, {on, lock, act, k, title}]]
  _hseg(label, items, act, k) {
    return `<div class="hseg" role="group" aria-label="${esc(label)}">${items.map(([v, l, o = {}]) => `<button class="${o.on ? "on" : ""}${o.lock ? " lk" : ""}" aria-pressed="${!!o.on}" ${o.lock ? `disabled title="${esc(o.title || "")}"` : `data-a="${act}" ${k ? `data-k="${k}" ` : ""}data-v="${esc(v)}"`}>${o.lock ? D_LOCK : ""}${l}</button>`).join("")}</div>`;
  }
  // 하위 메뉴: 연습(비행훈련·트릭 연습·자유 비행) / 미션(돌파 작전·함대전) — 첫 페이지와 같은 카드 한 줄씩
  s_group() {
    const s = this.sel;
    if (this._group === "practice") {
      const tl = TR.LESSONS.filter((l) => l.course !== "trick"), td = tl.filter(TR.cleared).length;
      const cur = s.mode === "freestyle" && s.fs === "free" ? "free" : s.mode === "training" ? (s.course === "trick" ? "trick" : "training") : null;
      const rows = [["training", MODE_META.training, `훈련 ${td} / ${tl.length}`], ["trick", SUB.trick, ""], ["free", SUB.free, ""]]
        .map(([k, m, badge], i) => this._hcard("sub", k, { c: m.c, en: m.en, name: m.name, desc: m.desc, pic: k, badge, cur: cur === k }, i)).join("");
      return this._lscreen("lm-practice", HUB.practice.c, HUB.practice.en, HUB.practice.name, this._list(rows, HUB.practice.name));
    }
    const G = HUB[this._group] && HUB[this._group].items ? HUB[this._group] : HUB.game;
    const pic = { strike: "strike", fleetwar: "story-moon", race: "race", survival: "teamfight", mission: "strike" };
    const dsc = { strike: "진영 셋의 미션 30개를 차례로 돌파", fleetwar: "행성 궤도의 우주 함대전 — 구역을 골라 드론으로 대함대전에 참가" };
    const rows = G.items.map((k, i) => { const m = Object.assign({}, MODE_META[k], SUB[k]);
      return this._hcard("sub", k, { c: m.c, en: m.en, name: m.name, desc: m.desc || dsc[k], pic: pic[k] || k }, i); }).join("");
    return this._lscreen("lm-" + (this._group || "game"), G.c, G.en, G.name, this._list(rows, G.name));
  }
  a_sub(v) {
    if (v === "raid") return this.show("raid");
    if (v === "survival") v = "pve";   // PVP 는 당분간 뺐다: 서바이벌은 바로 AI 대전 설정으로
    if (v === "pvp") return;   // PVP 는 당분간 막아 둠
    if (v === "pve") v = "survival";
    if (v === "tf" || v === "strike") { this.sel.mode = "survival"; this.sel.svType = v; this._persist(); return this.show("setup"); }   // 서바이벌의 두 갈래를 바로 (메뉴에는 없다. 시험·바로가기용)
    if (v === "survival") this.sel.svType = "tf";   // 서바이벌 카드 = 팀 파이트 (돌파 작전은 미션 카드로 옮겼다)
    if (v === "free") { this.sel.mode = "freestyle"; this.sel.fs = "free"; }
    else if (v === "trick" || v === "training") { this.sel.mode = "training"; this.sel.course = v === "trick" ? "trick" : null; this.sel.lesson = null; }
    else { this.sel.mode = v; if (v === "freestyle" && this._group === "game") this.sel.fs = "timed"; }
    this._persist(); this.show("setup");
  }

  // 목록에서 모드 고르기: 처음 누르면 미리보기, 같은 모드를 다시 누르면 설정으로
  a_pick(v) {
    if (!MODE_META[v]) return;
    if (this.sel.mode === v && this._picked) return this.a_mode(v);
    this._picked = true;
    this.sel.mode = v; this._persist();
    const scr = this.root.querySelector(".screen.home");
    if (!scr) return this.show("main");
    scr.style.setProperty("--c", MODE_META[v].c);
    scr.querySelectorAll(".mitem").forEach((el) => { const on = el.dataset.v === v; el.classList.toggle("on", on); el.setAttribute("aria-pressed", on); });
    const cap = scr.querySelector(".cap"); cap.innerHTML = this._cap(v); cap.classList.remove("in"); void cap.offsetWidth; cap.classList.add("in");
    this.game.menu.setMode(v);
  }
  a_mode(v) { this.sel.mode = v; this._picked = false; this._persist(); this.show("setup"); }
  a_go(v) { this.show(v); }
  a_back() {
    if (this.game.state === "pause") return this.show("pause");
    // 스토리: 인연·엔딩 / 장 안쪽(단계·브리핑) → 장 고르기 타일
    if (this.screen === "setup" && this.sel.mode === "challenge" && ((this.sel.stab || "main") !== "main" || this._stDetail)) { this.sel.stab = "main"; this._stDetail = false; this._persist(); return this.show("setup"); }
    if (this.screen === "setup" && this._group) return this.show("group");   // 하위 메뉴에서 들어왔으면 그리로
    if (this.screen === "pvp") return this._pvBack();
    if (this.screen === "raid") return this.show("group");
    if (this.screen === "group" && HUB[this._group] && HUB[this._group].back) { this._group = HUB[this._group].back; return this.show("group"); }
    this._group = this.screen === "group" ? null : this._group;
    this.show("main");
  }

  _persist() { settings.last = this.sel; save(); }

  // ── 모드 설정 ──
  // 코스·이동 경로 미니맵 (위에서 본 모습)
  _route(pts, loop) {
    if (!pts || pts.length < 2) return "";
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const k = Math.min(84 / Math.max(x1 - x0, 1), 34 / Math.max(z1 - z0, 1)), ox = 50 - ((x0 + x1) / 2) * k, oz = 23 - ((z0 + z1) / 2) * k;
    const P = pts.map(([x, z]) => [(x * k + ox).toFixed(1), (z * k + oz).toFixed(1)]);
    const d = "M" + P.map((q) => q.join(" ")).join(" L") + (loop ? " Z" : "");
    return `<svg class="route" viewBox="0 0 100 46" aria-hidden="true"><path d="${d}"/>${P.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="${i ? 2.1 : 3.2}" class="${i ? "" : "st"}"/>`).join("")}</svg>`;
  }

  // 단계 묶음: 번호 · 제목 · 현재 선택
  _step(n, title, pick, html) {
    return `<section class="step" data-step="${n}"><div class="sh"><span class="no">${n}</span><h3>${title}</h3>${pick ? `<span class="pick">${esc(pick)}</span>` : ""}</div>${html}</section>`;
  }

  // 스토리: ① 장 ② (작전 선택) 단계 ③ 브리핑(대사)·편대
  s_story() {
    if (this.sel.stab === "bond") return this.s_storyBond();
    if (this.sel.stab === "end") return this.s_storyEnd();
    if (!this._stDetail) return this.s_storyGrid();
    const s = this.sel, m = MODE_META.challenge, { chapters, flat } = story(), prog = progress(), cur = SY.current();
    let ch = chapters.find((c) => c.id === s.chapter);
    if (!ch) ch = cur ? cur.chapter : chapters[chapters.length - 1];
    s.chapter = ch.id;
    let rt = ch.routes ? ch.routes.find((r) => r.id === s.route) || ch.routes.find((r) => r.id === SY.routeOf(ch)) || (cur && cur.chapter === ch && cur.route) || ch.routes[0] : null;
    s.route = rt ? rt.id : null;
    const list = rt ? rt.stages : ch.stages;
    let st = list.find((x) => x.id === s.stage);
    if (!st) st = list.find((x) => unlocked(x) && !SY.cleared(x)) || [...list].reverse().find((x) => unlocked(x)) || list[0];
    s.stage = st.id;
    const rtCards = ch.routes ? this._picks(ch.routes.map((r, i) => {
      const done = r.stages.filter(SY.cleared).length, chosen = SY.routeOf(ch) === r.id;
      return this._prow("route", r.id, r === rt, { c: m.c, en: `작전안 ${r.id.toUpperCase()}${chosen ? " · 처음 고른 길" : ""}`, name: r.name, desc: `동행 · ${r.who}`, badge: `${done} / ${r.stages.length}`, soft: !SY.chapterOpen(ch) }, i);
    }).join("")) : "";
    const stCards = this._picks(list.map((x, i) => {
      const open = unlocked(x), cl = SY.cleared(x), n = cl ? stageStars(x) : 0;
      return this._prow("stage", x.id, x.id === st.id, { c: m.c, en: `${x.no}단계 · ${KIND[x.kind]}${x.boss ? (SY.isBoss(x) ? " · BOSS" : " · 중간 보스") : ""}`, name: x.title, desc: SY.missionMod(x) ? "⚑ 작전 변경" : "",
        no: String(x.no).padStart(2, "0"), badge: cl ? "★".repeat(n) + "☆".repeat(3 - n) : open ? "도전" : "", soft: !open }, i);
    }).join(""));
    const open = unlocked(st);
    if (!usesTeam(st)) s.team = s.team || 0;
    const talk = st.talk.map((l) => { const [who, line] = l.includes("|") ? l.split("|") : ["", l]; return `<div class="ln"><b style="color:${SY.CAST[who] || "#dfe7f1"}">${esc(who)}</b><span>${esc(line)}</span></div>`; }).join("");
    let brief = `<div class="brief"><div class="bk">${KIND[st.kind]} · CHAPTER ${ch.no}${rt ? rt.id.toUpperCase() : ""}-${st.no} · ${esc(SY.stageMap(st).name)}</div><div class="talk">${talk}</div>${(() => { const md = SY.missionMod(st), OB = SY.objectivesOf(st);
      return `${md && md.note ? `<div class="mnote">⚑ 작전 변경 · ${esc(md.note)}</div>` : ""}<div class="objs"><b>목표 — ${OB.list.length}개 중 ${OB.need}개 이상 달성</b><ul>${OB.list.map((o) => `<li class="${o.req ? "req" : ""}">${o.req ? "★ " : ""}${esc(o.text)}${o.req ? " <i>핵심</i>" : ""}</li>`).join("")}</ul></div>`; })()}${SY.preScene(st) && open ? `<button class="ghost scenebtn" data-a="scene">▶ ${SY.sceneSeen(st) ? "장면 다시 보기" : "출격 전 장면 미리 보기"}</button>` : ""}</div>`;
    if (!open) brief += `<p class="hint2">${SY.chapterOpen(ch) ? "앞 단계를 먼저 깨야 열립니다." : "앞 장을 먼저 끝내야 열립니다."}</p>`;
    if (usesTeam(st)) brief += `<div class="opt"><label>편대</label>${this.seg("team", [[0, "혼자"], [1, "2기 편대"], [3, "4기 편대"]], s.team ?? st.o.team ?? 0)}<div class="hint">윙맨이 늘면 적도 늘어납니다. 권장: ${[0, 1, 3].includes(st.o.team) ? ["혼자", "2기 편대", "", "4기 편대"][st.o.team] : "혼자"}</div></div>`;
    brief += `<div class="opt"><label>비행 모드</label>${this.seg("flightMode", FLIGHT_MODES.map((k) => [k, FLIGHT_MODE_INFO[k].label]), settings.flightMode, "set")}</div>`;
    brief += `<div class="opt"><label>시점</label>${this.seg("camera", Object.entries(CAMERA_NAMES), settings.camera, "set")}</div>`;
    const body = `<p class="hint2 intro">${esc(SY.chapterIntro(ch))}</p>`
      + this._lsec(1, ch.routes ? "작전 선택 · 단계" : "단계 선택", `${ch.no}. ${ch.title} · ${rt ? rt.name + " · " : ""}${st.no}. ${st.title}`, rtCards + stCards)
      + this._lsec(2, "브리핑", "", brief)
      + this._lsec(3, "동료와의 관계", "", this._bonds() + `<button class="ghost scenebtn" data-a="stab" data-v="bond">♥ 인연 이야기 보러 가기 →</button>`);
    return this._lscreen("lm-story lm-detail", ch.hidden === 2 ? "#c060ff" : ch.hidden ? "#ff4a5a" : m.c, ch.hidden ? "HIDDEN" : m.en, ch.hidden === 2 ? "별의 저편" : ch.hidden ? "에이아 연대기" : "노을의 날개",
      `<div class="lscroll" data-scroll>${body}</div>`,
      { head: `<span class="hprog">${prog}/${flat.length} 단계</span>${this._stabs()}`,
        foot: this._foot(`${SY.stageMap(st).name} · ${ch.no}${rt ? rt.id.toUpperCase() : ""}-${st.no} ${st.title}`, `<button class="primary" data-a="start" ${open ? "" : "disabled"}>${open ? "출격" : "잠김"} <span aria-hidden="true">→</span></button>`) });
  }

  // 스토리 첫 화면: 장 목록 (본편 8장 + 열린 히든 스토리) · 머리줄 오른쪽에 본편/인연/엔딩 탭
  s_storyGrid() {
    const { chapters } = story(), cur = SY.current(), m = MODE_META.challenge;
    const pick = chapters.find((c) => c.id === this.sel.chapter && SY.chapterOpen(c)) || (cur ? cur.chapter : null);
    let n = 0;
    const row = (c) => {
      const all = c.routes ? c.routes.flatMap((r) => r.stages) : c.stages, done = all.filter(SY.cleared).length, open = SY.chapterOpen(c);
      return this._hcard("stch", c.id, { c: c.hidden === 2 ? "#c060ff" : c.hidden ? "#ff4a5a" : m.c, en: `${c.hidden ? "HIDDEN" : "CHAPTER"} ${c.no} · ${c.en}`, name: c.title, desc: MAPS[c.map].name,
        pic: chImg(c.map), no: String(c.no).padStart(2, "0"), badge: open ? (SY.chapterDone(c) ? "완료" : `${done} / ${all.length}`) : "", cur: c === pick, locked: !open }, n++);
    };
    let rows = chapters.filter((c) => !c.hidden).map(row).join("");
    for (const [h, name] of [[1, "에이아 연대기"], [2, "별의 저편"]]) {
      const cs = chapters.filter((c) => c.hidden === h);
      if (cs.some((c) => SY.chapterOpen(c))) rows += `<div class="lsh"><small>HIDDEN STORY${h > 1 ? " " + h : ""}</small><h3>${name}</h3></div>` + cs.map(row).join("");
    }
    const tabs = this._hseg("스토리", [["main", "본편", { on: true }], ["bond", "인연"], ["end", "엔딩"]], "stab");
    return this._lscreen("lm-story", m.c, m.en, "스토리 모드", this._list(rows, "장 목록"), { head: tabs });
  }
  a_stch(v) {
    const ch = story().chapters.find((c) => c.id === v);
    if (!ch || !SY.chapterOpen(ch)) return;
    if (this.sel.chapter !== v) { this.sel.chapter = v; this.sel.stage = null; this.sel.route = null; }
    this._stDetail = true; this._persist(); this.show("setup");
  }

  _met(n) {
    const met = { 서하린: SY.cleared({ id: "c2-4" }) || progress() >= 7, 바우: progress() >= 8, 유리: progress() >= 8, 차도윤: true, 모아: progress() >= 4, 노을: progress() >= 7, 윤채아: progress() >= 7, 진세라: progress() >= 9, 한별: progress() >= 9, 루카: progress() >= 12 };
    return met[n] || rel(n) > 0;
  }
  _face(n, known, v) {
    return portrait(n) ? `<i class="face${hasArt(n) ? " art" : ""}" style="background-image:url('${portrait(n, v >= 4 ? "smile" : "normal")}')"></i>` : `<i class="face ini">${known ? n.replace(/^강 /, "").slice(0, 1) : "?"}</i>`;
  }
  _bonds() {
    return `<div class="bonds">${BONDS.map((n) => {
      const v = Math.max(0, rel(n)), lv = Math.min(5, Math.floor(v / 2)), known = this._met(n);
      return `<div class="bond ${known ? "" : "unk"}" style="--nc:${SY.CAST[n]}">${portrait(n) ? `<i class="face${hasArt(n) ? " art" : ""}" style="background-image:url('${portrait(n, v >= 4 ? "smile" : "normal")}')"></i>` : `<i class="face ini">${known ? n.replace(/^강 /, "").slice(0, 1) : "?"}</i>`}<div><b>${known ? n : "???"}</b><small>${known ? esc(SY.CAST_ROLE[n] || "") : "아직 만나지 않았다"}</small><span class="hearts">${"♥".repeat(lv)}${"♡".repeat(5 - lv)}</span></div></div>`;
    }).join("")}</div><p class="hint2">장면 속 선택으로 관계가 깊어집니다.</p>`;
  }

  // 스토리 화면 위쪽 탭: 본편 · 인연 · 엔딩
  _stabs() {
    const t = this.sel.stab || "main", n = BD.newCount();
    return this._hseg("스토리", [["main", "본편", { on: t === "main" }], ["bond", `♥ 인연${n ? ` <i class="nb">${n}</i>` : ""}`, { on: t === "bond" }], ["end", `엔딩 ${BD.endingsGot().length}/${BD.ENDINGS.length}`, { on: t === "end" }]], "stab");
  }
  a_stab(v) { this.sel.stab = v; if (v === "main") this._stDetail = false; this._persist(); this._scroll = null; this.show("setup"); }
  _storyShell(en, title, body, bar) {
    return this._lscreen("lm-story", MODE_META.challenge.c, en, title, `<div class="lscroll" data-scroll>${body}</div>`, { head: `<span class="hprog">${progress()}/${story().flat.length} 단계</span>${this._stabs()}`, foot: bar });
  }

  // ── 인연: 인물 목록 → 편 목록 → 편 정보 ──
  s_storyBond() {
    const s = this.sel, eps = BD.episodes();
    let who = BONDS.includes(s.bwho) ? s.bwho : null;
    if (!who) { const e = eps.find((x) => BD.epOpen(x) && !BD.epDone(x)); who = e ? e.who : "노을"; }
    s.bwho = who;
    const list = BD.epsOf(who);
    let ep = list.find((x) => x.id === s.bep);
    if (!ep) ep = list.find((x) => BD.epOpen(x) && !BD.epDone(x)) || [...list].reverse().find((x) => BD.epDone(x)) || list[0];
    s.bep = ep.id;
    const cards = BONDS.map((n) => {
      const v = rel(n), known = this._met(n), l = BD.epsOf(n), done = l.filter(BD.epDone).length, nw = l.some((x) => BD.epOpen(x) && !BD.epDone(x)), lv = Math.min(5, Math.floor(Math.max(0, v) / 2));
      return `<button class="bond bcard ${n === who ? "sel" : ""} ${known ? "" : "unk"}" style="--nc:${SY.CAST[n]}" data-a="sel" data-k="bwho" data-v="${n}">
        ${this._face(n, known, v)}<div><b>${known ? n : "???"}${nw ? ` <i class="new">NEW</i>` : ""}</b><small>관계 ${v} · 이야기 ${done}/${l.length}</small><span class="hearts">${"♥".repeat(lv)}${"♡".repeat(5 - lv)}</span></div></button>`;
    }).join("");
    const known = this._met(who);
    const rows = this._picks(list.map((x, i) => {
      const open = BD.epOpen(x), done = BD.epDone(x), n = done && x.stage ? BD.epStars(x) : 0;
      return this._prow("bep", x.id, x.id === ep.id, { c: MODE_META.challenge.c, en: x.mission ? "임무" : "이야기", name: open || done ? x.title : "잠긴 이야기",
        desc: open || done ? x.desc : BD.hintOf(x).filter((h) => !h[0]).map((h) => h[1]).join(" · "), no: String(x.no).padStart(2, "0"),
        badge: done ? (x.stage ? "★".repeat(n) + "☆".repeat(3 - n) : "✔") : open ? "새 이야기" : "", soft: !(open || done) }, i);
    }).join(""));
    const open = BD.epOpen(ep), done = BD.epDone(ep), seen = BD.epSeen(ep), avail = open || done;
    let info = `<div class="brief"><div class="bk">인연 · ${esc(known ? who : "???")} ${ep.no}편${ep.stage ? ` · ${KIND[ep.stage.kind]} · ${esc(MAPS[ep.stage.chapter.map].name)}` : " · 이야기"}</div>`;
    info += `<p>${avail ? esc(ep.desc) : "아직 열리지 않은 이야기입니다. 아래 조건을 채우면 열립니다."}</p>`;
    info += `<ul class="bhint">${BD.hintOf(ep).map(([ok, t]) => `<li class="${ok ? "ok" : ""}">${ok ? "✔" : "✖"} ${esc(t)}</li>`).join("")}</ul>`;
    if (ep.stage && avail) {
      const OB = BD.objectivesOf(ep.stage), md = SY.missionMod(ep.stage);
      info += `${md && md.note ? `<div class="mnote">⚑ 작전 변경 · ${esc(md.note)}</div>` : ""}<div class="objs"><b>임무 목표 — ${OB.list.length}개 중 ${OB.need}개 이상 달성 · 윙맨 ${esc(who)}</b><ul>${OB.list.map((o) => `<li class="${o.req ? "req" : ""}">${o.req ? "★ " : ""}${esc(o.text)}${o.req ? " <i>핵심</i>" : ""}</li>`).join("")}</ul></div>`;
    }
    if (avail && seen && ep.stage) info += `<button class="ghost scenebtn" data-a="bondplay" data-v="${ep.id}">▶ 출격 전 이야기 다시 보기</button>`;
    if (done && BD.bondScene(ep, "post")) info += `<button class="ghost scenebtn" data-a="bondpostplay" data-v="${ep.id}">▶ 임무 뒤 이야기 다시 보기</button>`;
    info += `</div>`;
    const body = `<p class="hint2 intro">동료별 이야기. 장면 속 선택으로 관계가 깊어집니다.</p>`
      + this._lsec(1, "동료", `${known ? who : "???"} · 관계 ${rel(who)}`, `<div class="bonds bpick">${cards}</div>`)
      + this._lsec(2, "이야기", `${ep.no}편 ${avail ? ep.title : "🔒"}`, rows)
      + this._lsec(3, "정보", "", info);
    const act = !avail ? "잠김" : ep.stage ? (seen ? "출격" : "이야기 보고 출격") : seen ? "다시 보기" : "이야기 보기";
    const bar = `<div class="startbar"><span class="sum">인연 · ${esc(known ? who : "???")} ${ep.no}편 ${avail ? esc(ep.title) : ""}</span>
      <button class="primary" data-a="bondgo" data-v="${ep.id}" ${avail ? "" : "disabled"}>${act} <span aria-hidden="true">→</span></button></div>`;
    return this._storyShell("BONDS", "인연 이야기", body, bar);
  }
  _epMeta(ep, part) { return { key: `${ep.id}:${part}`, title: ep.title, sub: `인연 · ${ep.who} ${ep.no}편${part === "post" ? " · 임무 이후" : ""}` }; }
  // 이야기만 보기 (출격하지 않음). 이야기 편은 끝까지 보면 완료
  a_bondplay(v) {
    const ep = BD.epById(v), pre = ep && BD.bondScene(ep);
    if (!pre || !(BD.epOpen(ep) || BD.epDone(ep))) return;
    this.vn.play(pre, Object.assign(this._epMeta(ep, "pre"), { onDone: () => { BD.markEpisode(ep); if (this.screen === "setup") this.redraw(); } }));
  }
  a_bondpostplay(v) {
    const ep = BD.epById(v), post = ep && BD.bondScene(ep, "post");
    if (post && BD.epDone(ep)) this.vn.play(post, Object.assign(this._epMeta(ep, "post"), { onDone: () => this.redraw() }));
  }
  // 편 시작: 이야기 편은 장면, 임무 편은 (처음이면 장면 →) 출격
  a_bondgo(v) {
    const ep = BD.epById(v);
    if (!ep || !(BD.epOpen(ep) || BD.epDone(ep))) return;
    if (!ep.stage) return this.a_bondplay(v);
    const go = () => this.game.startSession(BD.bondConfig(ep));
    if (BD.epSeen(ep)) return go();
    this.hide();
    this.vn.play(BD.bondScene(ep), Object.assign(this._epMeta(ep, "pre"), { onDone: () => { BD.markEpisode(ep); go(); } }));
  }
  // ── 엔딩 목록 ──
  s_storyEnd() {
    const got = BD.endingsGot().length, st = BD.endingStatus(), c8 = story().chapters.find((c) => c.id === "c8"), fin = !!c8 && SY.chapterDone(c8);
    const cards = BD.ENDINGS.map((e) => {
      const has = BD.endingGot(e.id);
      return `<div class="ecard ${has ? "got" : ""} e-${e.id}"><div class="ek">ENDING ${e.no} · ${e.kind}${records.hsendlast === e.id ? ` <i>최근</i>` : ""}</div>
        <div class="et">${has ? esc(e.title) : "？？？"}</div><p>${esc(has ? e.desc : e.hint)}</p>
        ${has ? `<button class="ghost small" data-a="endplay" data-v="${e.id}">▶ 엔딩 다시 보기</button>` : ""}</div>`;
    }).join("");
    const ck = (ok, t) => `<li class="${ok ? "ok" : ""}">${ok ? "✔" : "✖"} ${t}</li>`;
    const now = BD.ENDINGS.find((e) => e.id === BD.endingOf());
    const status = `<div class="brief"><div class="bk">지금의 하늘</div><ul class="bhint">
      ${ck(st.noeul >= 10, `노을과의 관계 ${st.noeul} <small>(10 이상)</small>`)}
      ${ck(st.keys >= 2, `노을과 나눈 결정적인 순간 ${st.keys}/3 <small>(2개 이상)</small>`)}
      ${ck(st.fin >= 3, `인연 이야기를 끝까지 함께한 동료 ${st.fin}명 <small>(3명 이상)</small>`)}
      ${ck(st.team >= 15, `노을 밖의 편대 동료들과의 관계 합 ${st.team} <small>(15 이상)</small>`)}</ul>
      <p class="hint2">${fin ? `지금 관계로 마지막 장면을 보면 <b>「${esc(now.title)}」</b>에 닿습니다.` : "본편 8장을 끝내면 관계와 선택에 따라 엔딩이 정해집니다."}</p></div>`;
    const body = `<p class="hint2 intro">결말은 선택과 인연에 따라 달라집니다.</p>`
      + this._lsec(1, "엔딩 목록", `${got}/${BD.ENDINGS.length} 수집`, `<div class="ecards">${cards}</div>`)
      + this._lsec(2, "엔딩 조건", "", status);
    return this._storyShell("ENDINGS", "엔딩 목록", body, `<div class="startbar"><span class="sum">엔딩 ${got}/${BD.ENDINGS.length} 수집</span><button class="primary" data-a="stab" data-v="main">본편으로 <span aria-hidden="true">→</span></button></div>`);
  }
  a_endplay(v) {
    const sc = SCENES[`end:${v}`], e = BD.ENDINGS.find((x) => x.id === v);
    if (!sc || !e || !BD.endingGot(v)) return;
    records.hsendnow = v;
    this.vn.play(sc.post, { key: `end:${v}`, title: e.title, sub: `ENDING ${e.no} · ${e.kind} · 다시 보기`, onDone: () => this.redraw() });
  }
  // 엔딩 도달 카드: 이번에 닿은 엔딩과 수집 수
  _endCard(id, then) {
    const e = BD.ENDINGS.find((x) => x.id === id), first = BD.recordEnding(id);
    if (!e) return then();
    this.vn.play(["@bg black", "@flash", `|ENDING ${e.no} · ${e.kind}`, `|「${e.title}」`, `|엔딩 ${BD.endingsGot().length}/${BD.ENDINGS.length} 수집${first ? " — 새로운 엔딩!" : ""}`, "|스토리 화면의 ‘엔딩’ 탭에서 다시 볼 수 있습니다."],
      { title: e.title, sub: `ENDING ${e.no} · ${e.kind}`, onDone: then });
  }
  _bondPost(v) {
    const ep = BD.epById(v), post = ep && BD.bondScene(ep, "post");
    if (!post) return;
    this.game.quit(); this.hide();
    this.vn.play(post, Object.assign(this._epMeta(ep, "post"), { onDone: () => { this.sel.mode = "challenge"; this.sel.stab = "bond"; this.sel.bwho = ep.who; this.sel.bep = ep.id; this._persist(); this.show("setup"); } }));
  }


  // 비행훈련: ① 과정 ② 과목 ③ 브리핑·과제
  s_training() {
    const s = this.sel, m = MODE_META.training, prog = TR.progress(), all = TR.LESSONS;
    let cur = all.find((l) => l.id === s.lesson);
    if (cur && s.course && cur.course !== s.course) cur = null;
    const next = all.find((l) => l.course !== "trick" && TR.unlocked(l) && !TR.cleared(l)) || all[0];
    const co = TR.COURSES.find((c) => c.id === (cur ? cur.course : s.course)) || TR.COURSES.find((c) => c.id === next.course);
    const list = TR.lessonsOf(co.id);
    if (!cur) cur = list.find((l) => TR.unlocked(l) && !TR.cleared(l)) || [...list].reverse().find((l) => TR.unlocked(l)) || list[0];
    s.course = co.id; s.lesson = cur.id;
    const PIC = ["training", "free", "trick", "trick"];
    const coCards = this._picks(TR.COURSES.map((c, i) => {
      const ls = TR.lessonsOf(c.id), done = ls.filter(TR.cleared).length, open = TR.unlocked(ls[0]);
      return this._prow("course", c.id, c.id === co.id, { c: m.c, en: c.en, name: c.name, desc: c.desc, pic: PIC[i] || "training", badge: open ? `${done} / ${ls.length}` : "", soft: !open }, i);
    }).join(""));
    const lCards = this._picks(list.map((l, i) => {
      const open = TR.unlocked(l), cleared = TR.cleared(l), n = cleared ? TR.lessonStars(l) : 0;
      return this._prow("lesson", l.id, l.id === cur.id, { c: m.c, en: `과제 ${l.tasks.length}개 · 기준 ${l.par}초${l.limit ? ` · 제한 ${l.limit}초` : ""}`, name: l.name, no: String(l.no).padStart(2, "0"),
        badge: cleared ? "★".repeat(n) + "☆".repeat(3 - n) : open ? "도전" : "", soft: !open }, i);
    }).join(""));
    const open = TR.unlocked(cur);
    let brief = `<div class="brief"><div class="bk">${co.en} · ${co.name} ${cur.no}</div><p>${esc(cur.brief)}</p>
      <ol class="tasks">${cur.tasks.map((t) => `<li>${esc(t.text)}</li>`).join("")}</ol>
      <div class="goal">평가 <b>★★★ 추락 없이 ${cur.par}초 안에</b></div></div>`;
    if (!open) brief += `<p class="hint2">앞 과목을 먼저 통과해야 열립니다.</p>`;
    brief += `<div class="opt"><label>훈련장</label><b>${esc(MAPS[TR.groundOf(cur)].name)}</b></div>`;
    brief += `<div class="opt"><label>시점</label>${this.seg("camera", Object.entries(CAMERA_NAMES), settings.camera, "set")}</div>`;
    if (cur.demo) brief += `<p class="hint2">🎬 시범 비행 후 따라 합니다. 훈련 중 E 키로 다시 봅니다.</p>`;
    brief += `<p class="hint2">ACRO 전용 · 추락하면 출발 지점부터 다시</p>`;
    const body = this._lsec(1, "과정 선택", co.name, coCards)
      + this._lsec(2, "과목 선택", `${cur.no}. ${cur.name}`, lCards)
      + this._lsec(3, "브리핑", "", brief);
    return this._lscreen("lm-train", m.c, co.id === "trick" ? "TRICKS" : m.en, co.id === "trick" ? "트릭 연습" : m.name, `<div class="lscroll" data-scroll>${body}</div>`,
      { head: `<span class="hprog">${prog}/${all.length} 과목</span>`,
        foot: this._foot(`${co.name} · ${cur.no}. ${cur.name} · ACRO`, `<button class="primary" data-a="start" ${open ? "" : "disabled"}>${open ? "훈련 시작" : "잠김"} <span aria-hidden="true">→</span></button>`) });
  }

  s_setup() {
    if (this.sel.mode === "challenge") return this.s_story();
    if (this.sel.mode === "training") return this.s_training();
    const s = this.sel, m = MODE_META[s.mode];
    const cmMissions = (id) => MISSIONS.filter((x) => x.map === id);
    if (s.mode === "challenge" && !cmMissions(s.map).length) s.map = (MISSIONS.find((x) => x.id === s.mission) || MISSIONS[0]).map;
    // 서바이벌: ① 미션 종류 → ② 그 종류에 맞는 크기의 맵만
    const svT = s.mode === "survival" ? SV_TYPES[s.svType] || SV_TYPES[(s.svType = "strike")] : null;
    if (svT) {
      s.variant = svT.variant;
      const ok = (svT.pool || MAP_LIST).filter((mp) => mp.combat && svT.fit(mp));
      if (!ok.find((mp) => mp.id === s.map)) s.map = (ok.find((mp) => mp.id === s["svMap_" + s.svType]) || ok[0]).id;
      s["svMap_" + s.svType] = s.map;
      // 돌파 작전: 맵은 고르지 않는다 — 캠페인의 다음 미션이 맵을 정한다
      if (s.variant === "strike") { if (!campOpen(s.camp)) s.camp = CAMPS[0].id; s.camp = campOf(s.camp).id; s.tier = this._stier(); s.op = (loadRun(s.camp, s.tier) || { m: 1 }).m; s.map = campMap(s.camp, s.op); return this.s_strikeMenu(); }
    }
    if (!svT && TF_MAP_LIST.includes(MAPS[s.map])) s.map = MAP_LIST[0].id;   // 팀 파이트 전용 맵은 팀 파이트에서만 (서바이벌을 보고 레이싱으로 오면 코스가 없는 맵이라 화면이 깨졌다)
    if (s.mode === "race" && !RACE_MAPS.includes(MAPS[s.map])) s.map = RACE_MAPS[0].id;
    if (s.mode !== "race" && RACE_MAP_LIST.includes(MAPS[s.map])) s.map = MAP_LIST[0].id;   // 레이싱 전용 맵은 레이싱에서만
    if (s.mode !== "freestyle" && TRAIN_MAP_LIST.includes(MAPS[s.map])) s.map = MAP_LIST[0].id;   // 훈련장은 프리스타일(자유 비행)에서만
    const map = MAPS[s.map];
    // ① 맵 (모든 모드 공통)
    const maps = (svT && svT.pool || (s.mode === "race" ? RACE_MAPS : s.mode === "freestyle" ? [...TRAIN_MAP_LIST, ...MAP_LIST] : MAP_LIST)).filter((mp) => !svT || (mp.combat && svT.fit(mp)))
      .map((mp, i) => this._prow("map", mp.id, s.map === mp.id, { c: m.c, en: "MAP", name: mp.name, desc: mp.nameOnly ? "" : mp.desc, thumb: mp.id }, i)).join("");
    let step2 = "", t2 = "", p2 = "", opts = "";
    if (s.mode === "race") {
      const crs = map.courses || map.tracks; if (!crs.find((t) => t.id === s.track)) s.track = crs[0].id; if (s.laps > 3) s.laps = 3;
      const tr = crs.find((t) => t.id === s.track), loop = tr.loop !== false;
      t2 = "코스 선택"; p2 = tr.name;
      step2 = crs.map((t, i) => {
        const best = records[`race:${map.id}:${t.id}:${t.loop === false ? 1 : s.laps}`];
        return this._prow("track", t.id, s.track === t.id, { c: m.c, en: `${"★".repeat(t.level)} · ${t.len ? `한 바퀴 ${(t.len / 1000).toFixed(1)}km` : t.loop === false ? "구간 주행" : `게이트 ${t.gates.length}개`}`, name: t.name, desc: t.race ? "" : t.desc || "", badge: best ? "최고 " + fmtTime(best) : "",
          route: this._route((t.path || t.gates.map((g) => g.p)).map((q) => [q[0], q[2]]), t.loop !== false) }, i);
      }).join("");
      if (loop) opts += `<div class="opt"><label>랩 수</label>${this.seg("laps", [[1, "1"], [2, "2"], [3, "3"]], s.laps)}</div>`;
    } else if (s.mode === "tracking") {
      if (!map.tracking.find((t) => t.id === s.subject)) s.subject = map.tracking[0].id;
      t2 = "피사체 선택"; p2 = map.tracking.find((t) => t.id === s.subject).name;
      step2 = map.tracking.map((t, i) => {
        const best = records[`tracking:${map.id}:${t.id}`];
        return this._prow("subject", t.id, s.subject === t.id, { c: m.c, en: "★".repeat(t.level), name: t.name, desc: t.desc, badge: best ? "최고 " + best + "점" : "",
          route: this._route(t.path.map((q) => [q[0], q[2]]), t.closed !== false) }, i);
      }).join("");
      opts += `<p class="hint2">피사체를 화면 가운데, 3~14m 거리에 두세요.</p>`;
    } else if (s.mode === "freestyle") {
      const best = records[`freestyle:${map.id}`];
      t2 = "진행 방식"; p2 = s.fs === "timed" ? "2분 점수 도전" : "자유 비행";
      step2 = this._prow("fs", "timed", s.fs === "timed", { c: m.c, en: "SCORE ATTACK", name: "2분 점수 도전", desc: "제한 시간 안에 묘기와 통과 지점으로 최고 점수에 도전합니다.", badge: best ? "최고 " + best + "점" : "" }, 0)
        + this._prow("fs", "free", s.fs === "free", { c: m.c, en: "FREE FLIGHT", name: "자유 비행", desc: "시간 제한 없이 맵을 돌아다니며 연습합니다. Esc 로 끝냅니다." }, 1);
      opts += `<p class="hint2">묘기를 끊기지 않게 이어 콤보 배율을 올리세요.</p>`;
    } else if (s.mode === "survival") {
      t2 = "미션 종류"; p2 = svT.name;
      step2 = Object.entries(SV_TYPES).map(([id, v], i) => this._prow("svType", id, s.svType === id, { c: m.c, en: id.toUpperCase(), name: v.name, pic: id === "tf" ? "teamfight" : "strike" }, i)).join("");
      if (s.variant === "aos") {
        opts += `<div class="opt"><label>팀 인원</label>${this.seg("teamSize", [[1, "1:1"], [3, "3:3"], [5, "5:5"]], s.teamSize || 5)}<div class="hint">내 팀은 나 + AI, 상대는 AI</div></div>`;
        opts += `<div class="opt"><label>목표 점수</label>${this.seg("aosGoal", [[40, "40"], [60, "60"], [80, "80"]], s.aosGoal || 60)}<div class="hint">본진 파괴 · 목표 점수 선취 · 시간 종료 시 점수 우세</div></div>`;
        opts += `<div class="opt"><label>제한 시간</label>${this.seg("aosTime", [[480, "8분"], [720, "12분"], [900, "15분"]], s.aosTime || 720)}</div>` + this._diff();
      } else if (s.variant === "fleet") {
        opts += `<div class="opt"><label>함대 규모</label>${this.seg("fleetSize", [[0.7, "소규모"], [1, "보통"], [1.3, "대규모"]], s.fleetSize || 1)}<div class="hint">양쪽 함대의 크기</div></div>`;
        opts += `<div class="opt"><label>제한 시간</label>${this.seg("fleetTime", [[180, "3분"], [300, "5분"], [420, "7분"]], s.fleetTime || 300)}<div class="hint">적 함대 전력을 0으로 만들면 승리</div></div>` + this._diff();
      } else if (s.variant === "strike") {
        opts += `<div class="opt"><label>인원</label>${this.seg("party", [["solo", "혼자 (AI 윙맨 3기)"], ["coop", "협동 (최대 4인)"]], s.party || "solo")}<div class="hint">협동: 같은 방 사람과 함께 출격</div></div>`;
        const run = loadRun(s.camp, this._stier()), op = s.op;   // 미션은 고르지 않는다: 저장된 진행을 잇거나 미션 1부터
        const oR = groupRegion(s.map, opGroup(op)), oMap = MAPS[strikeMapId(s.map, op)];
        opts += `<div class="opt"><label>미션</label><b>${this._msLabel(op)}</b><div class="hint">${esc(oR ? oR.name : oMap ? oMap.name : map.name)}${run ? ` · ❤ ${run.lives} · ⓟ ${run.pts}` : ""}</div></div>`;
      } else if (s.variant === "tf") {
        if (!TF_ROLES[s.tfRole]) s.tfRole = "gunner";
        opts += `<div class="opt"><label>목표</label>${this.seg("svGoal", [["bases", "기지 파괴"], ["score", "점수전"]], s.svGoal === "score" ? "score" : "bases")}</div>`;
        opts += `<div class="opt"><label>역할</label>${this.seg("tfRole", Object.values(TF_ROLES).map((r) => [r.id, `${r.icon} ${r.name}`]), s.tfRole)}<div class="hint">${TF_ROLES[s.tfRole].desc}</div></div>`;
        opts += `<div class="opt"><label>인원</label>${this.seg("tfSize", [[3, "3:3"], [4, "4:4"], [5, "5:5"]], s.tfSize || 4)}<div class="hint">나 + AI 윙맨 대 AI 팀</div></div>` + this._diff();
        opts += `<p class="hint2">${s.svGoal === "score" ? "6분 뒤 팀 점수가 높은 쪽이 이깁니다. 숨은 기지를 찾고 부수면 가산점." : "6분 안에 숨은 적 기지 3곳을 모두 부수면 이깁니다. 4m 안으로 다가가면 드러납니다."}</p>`;
      } else if (s.variant === "tdm") {
        opts += `<p class="hint2">5분 팀전. 팀 점수가 높은 쪽이 승리합니다.</p>`;
      } else {
        opts += `<p class="hint2">공격 성공 시 전선 전진, 수비 실패 시 후퇴. 끝까지 밀면 승리.</p>`;
      }
    }
    // ③ 옵션: 모드별 옵션 + 공통 비행 설정
    opts += `<div class="opt"><label>비행 모드</label>${this.seg("flightMode", FLIGHT_MODES.map((k) => [k, FLIGHT_MODE_INFO[k].label]), settings.flightMode, "set")}</div>`;
    opts += `<div class="opt"><label>시점</label>${this.seg("camera", Object.entries(CAMERA_NAMES), settings.camera, "set")}</div>`;
    opts += `<div class="opt"><label>기체</label><button class="ghost" data-a="go" data-v="hangar">🛠 ${esc(DRONE_CLASSES[settings.drone.cls].name)} — 정비소에서 바꾸기</button></div>`;
    const summary = [map.name, p2].filter(Boolean).join(" · ");
    // 서바이벌(팀 파이트): 옵션 한 단계 / 그 밖: 맵 → 코스·방식 → 옵션
    const body = svT && s.variant === "tf"
      ? this._lsec(1, "옵션", map.name, opts)
      : svT
      ? this._lsec(1, t2, p2, this._picks(step2)) + this._lsec(2, `맵 선택 · ${svT.size}`, map.name, this._picks(maps)) + this._lsec(3, "옵션", "", opts)
      : this._lsec(1, "맵 선택", map.name, this._picks(maps))
      + this._lsec(2, t2, p2, this._picks(step2))
      + this._lsec(3, "옵션", "", opts);
    return this._lscreen("lm-setup", m.c, m.en, m.name, `<div class="lscroll" data-scroll>${body}</div>`,
      { foot: this._foot(`${summary} · ${DRONE_CLASSES[settings.drone.cls].name} · ${FLIGHT_MODE_INFO[settings.flightMode].label}`, this._startBtns()) });
  }
  // 돌파 작전: 진영(지구 → 기계제국 → 에일) 그림 타일 + 처음부터 / 이어하기. 인원(혼자·협동)은 위쪽
  //  난이도(일반 · 하드 · 헬): 머리줄 오른쪽 탭. 고른 진영에서 아직 안 열린 난이도는 자물쇠 (일반 15 → 하드, 하드 15 → 헬 · 진영마다 따로)
  //  타일의 진행 숫자는 고른 난이도 기준 — 그 진영에서 그 난이도가 아직 안 열렸으면 일반 진행을 보여 준다 (고르면 일반으로 돌아간다)
  _stier(camp = this.sel.camp) { const t = tierInfo(this.sel.tier).id; return tierOpen(campOf(camp).id, t) ? t : "normal"; }
  s_strikeMenu() {
    const s = this.sel, party = s.party === "coop" ? "coop" : "solo", tier = this._stier(), m = SUB.strike;
    const EN = { earth: "EARTH", machine: "MACHINE EMPIRE", ail: "AIL" };
    const rows = CAMPS.map((c, i) => {
      const ct = this._stier(c.id), open = campOpen(c.id), r = open && loadRun(c.id, ct), dn = Math.min(STRIKE_N, campDone(c.id, ct));
      return this._hcard("sel", c.id, { k: "camp", c: m.c, en: EN[c.id] || c.id.toUpperCase(), name: c.name, pic: "strike-" + c.id, cur: s.camp === c.id, locked: !open,
        desc: open ? `미션 ${STRIKE_N}개를 차례로 돌파` : `${campOf(c.need).name} 미션 ${OPEN_N} 완료 시 열립니다`,
        badge: !open ? "" : r ? `${r.m - 1} / ${STRIKE_N} · 목숨 ${r.lives}` : dn >= STRIKE_N ? "완료" : `${dn} / ${STRIKE_N}` }, i);
    }).join("");
    const head = this._hseg("난이도", TIERS.map((T) => [T.id, T.name, { on: T.id === tier, lock: !tierOpen(s.camp, T.id), title: `${campOf(s.camp).name} ${tierInfo(T.need).name} 미션 ${OPEN_N} 완료 시` }]), "sel", "tier")
      + this._hseg("인원", [["solo", "혼자", { on: party === "solo" }], ["coop", "협동", { on: party === "coop" }]], "sel", "party");
    const run = loadRun(s.camp, tier);
    if (!run) this._newArm = null;
    // 다음 작전 지역 홀로그램: 지형을 천천히 돌려 보여 주고, 점으로 구역을 표시한다 (아래 RGN · data/strike-terrain.json)
    const op = s.op || 1, rid = strikeMapId(s.map, op), oR = groupRegion(s.map, opGroup(op)), oMap = MAPS[rid], rname = oR ? oR.name : oMap ? oMap.name : "", stg = (STRIKE_OPS[op - 1] || [])[2];
    const cid = campOf(s.camp).id, foe = foeSay(cid, op), brief = (BRIEF[cid] || [])[op - 1], w0 = SPEAKERS[cid].c, who = w0 === GP.PCHARS[GP.pilotChar()].who ? "강 교관" : w0;
    const holo = `<div class="rgnbox"><canvas class="rgn" data-rgn="${esc(rid)}" data-op="${esc(campOf(s.camp).id + ":" + op)}" data-tint="${foe ? foe.tint : ""}"></canvas><div class="rgntags" aria-hidden="true"></div><div class="rgncap"><b>${esc(this._msLabel(op))}</b><span>${esc(rname)}${stg ? ` · 스테이지 ${stg}개` : ""}</span></div>${brief ? `<div class="rgnsay" style="--f:#8fd8f0"><b>브리핑 · ${esc(who)}</b><p>${esc(brief)}</p></div>` : ""}</div>`;
    return this._lscreen("lm-strike", m.c, m.en, m.name, `<div class="stk">${holo}${this._list(rows, "진영")}</div>`, { head, foot: this._foot(`${campOf(s.camp).name} · ${tierInfo(tier).name} · ${party === "coop" ? "협동" : "혼자"}`, this._startBtns()) });
  }
  // 돌파 작전 미션 이름표 · 출격 단추 (저장된 진행이 있으면 이어하기 / 처음부터, 없으면 시작 하나)
  _msLabel(n) { return `미션 ${n} · ${STRIKE_OPS[n - 1][0]}`; }
  _startBtns() {
    const s = this.sel, run = s.mode === "survival" && s.variant === "strike" ? loadRun(s.camp, this._stier()) : null;
    if (!run) { this._newArm = null; return `<button class="primary" data-a="start">${s.mode === "survival" && s.variant === "strike" ? "미션 1 시작" : "비행 시작"} <span aria-hidden="true">→</span></button>`; }
    return `<button class="ghost" data-a="strikenew">${this._newArm === `${s.camp}:${this._stier()}` ? "지우고 처음부터?" : "처음부터"}</button><button class="primary" data-a="start">이어하기 (미션 ${run.m}) <span aria-hidden="true">→</span></button>`;
  }
  // 처음부터: 한 번 더 누르면 그 캠페인의 진행을 지우고 미션 1로
  a_strikenew() {
    const last = this.game.lastCfg || {}, inMenu = this.screen === "setup", camp = campOf(inMenu ? this.sel.camp : last.camp || this.sel.camp).id;
    const tier = inMenu ? this._stier(camp) : tierInfo(last.tier || this.sel.tier).id, armK = `${camp}:${tier}`;   // 난이도마다 진행이 따로다
    if (inMenu && loadRun(camp, tier) && this._newArm !== armK) { this._newArm = armK; return this.redraw(); }
    this._newArm = null; wipeRun(camp, tier); this._strikeGo(camp, inMenu ? this.sel.party === "coop" : last.coop, tier);
  }
  a_strikecont() { const last = this.game.lastCfg || {}; this._strikeGo(last.camp || this.sel.camp, last.coop, last.tier); }
  // 저장된 진행(없으면 미션 1)으로 출격 — 미션 번호·맵·난이도는 session 이 진행에서 읽는다 (strikerun.js runCfg). 협동은 대기실로
  _strikeGo(camp, coop, tier) {
    camp = campOf(camp).id; if (tier) this.sel.tier = tierInfo(tier).id; tier = this._stier(camp);
    const op = (loadRun(camp, tier) || { m: 1 }).m;
    Object.assign(this.sel, { mode: "survival", svType: "strike", variant: "strike", camp, tier, op, map: campMap(camp, op) }); this.sel.party = coop ? "coop" : "solo"; this._persist();
    if (coop) { if (this.game.session) this.game.quit(); return this.show("coop"); }
    this.game.startSession({ mode: "strike", variant: "strike", camp, tier, run: true, map: this.sel.map, op, difficulty: STRIKE_DIFF[op - 1], dda: false });
  }
  _diff() { return `<div class="opt"><label>난이도</label><button class="ghost diffbtn" data-a="diffopen">${DIFFICULTY[settings.difficulty].name} <span aria-hidden="true">▸</span></button></div>`; }

  a_sel(v, el) {
    const k = el.dataset.k;
    // 기지전에서 다른 방식으로 바꾸면, 기지전 때문에 바뀌었던 경기장 맵을 원래 맵으로 되돌린다
    if (k === "variant" && this.sel.variant === "aos" && v !== "aos" && this.sel.map === "stadium") this.sel.map = MAPS[this.sel.mapPrev] && this.sel.mapPrev !== "stadium" ? this.sel.mapPrev : MAP_LIST[0].id;
    this.sel[k] = k === "party" ? v : ["laps", "rivals", "bots", "time", "team", "teamSize", "aosTime", "aosGoal", "fleetSize", "fleetTime", "op", "tfSize"].includes(k) ? +v : v;
    if (k === "chapter") { this.sel.stage = null; this.sel.route = null; }
    if (k === "route") this.sel.stage = null;
    if (k === "bwho") this.sel.bep = null;
    if (k === "course") this.sel.lesson = null;
    this._persist();
    this.redraw();
    // 고른 다음 단계가 보이게 내린다 (맵 → 2단계, 2단계 → 옵션)
    let next = k === "svType" ? 2 : (k === "map" && this.sel.mode === "survival") ? (this.sel.variant === "tf" ? 2 : 3) : k === "camp" ? 3 : k === "map" || k === "chapter" || k === "course" ? 2 : ["track", "subject", "fs", "variant", "mission", "stage", "lesson"].includes(k) ? 3 : 0;
    if (this.sel.mode === "challenge" && (this.sel.stab || "main") === "main") next = k === "stage" ? 2 : 0;   // 스토리 장 안쪽: 단계 → 브리핑
    const stepEl = next && this.root.querySelector(`[data-step="${next}"]`);
    if (stepEl) stepEl.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  a_start() {
    const s = this.sel;
    // AI 와 겨루는 모드는 출격 전에 난이도 화면을 겹쳐 띄운다
    const cfg = { mode: s.mode, map: s.map, difficulty: settings.difficulty };
    if (s.mode === "survival" && s.variant === "strike") { this._newArm = null; return this._strikeGo(s.camp, s.party === "coop"); }   // 돌파 작전: 저장된 진행을 잇는다 (없으면 미션 1)
    if (s.mode === "race") Object.assign(cfg, { track: s.track, laps: s.laps });
    else if (s.mode === "tracking") cfg.subject = s.subject;
    else if (s.mode === "freestyle") cfg.session = s.fs;
    // 서바이벌: 공방전(전·후반 각 5분) · 적 수 고정 · 실력에 따라 자동 난이도
    else if (s.mode === "survival" && s.variant === "strike" && s.party === "coop") return this.show("coop");
    else if (s.mode === "survival") Object.assign(cfg, { variant: s.variant, bots: s.variant === "assault" ? 8 : s.variant === "tdm" ? 7 : 6, time: s.variant === "assault" ? 360 : 300, noDirector: s.variant === "tdm", difficulty: "normal", dda: true }, s.variant === "strike" ? { mode: "strike", op: s.op || 1, difficulty: STRIKE_DIFF[(s.op || 1) - 1], dda: false } : s.variant === "tf" ? { bots: 0, time: 0, noDirector: true, dda: false, difficulty: settings.difficulty, role: s.tfRole || "gunner", size: s.tfSize || 4, goal: s.svGoal === "score" ? "score" : "bases" } : s.variant === "conq" ? { mode: "conquest" } : s.variant === "fleet" ? { time: s.fleetTime || 300, fleetSize: s.fleetSize || 1 } : s.variant === "aos" ? { mode: "aos", map: "stadium", teamSize: s.teamSize || 5, time: s.aosTime || 720, goal: s.aosGoal || 60 } : {});
    else if (s.mode === "training") {
      const l = TR.LESSONS.find((x) => x.id === s.lesson);
      if (!l || !TR.unlocked(l)) return;
      return this.game.startSession(TR.lessonConfig(l));
    }
    else if (s.mode === "challenge") {
      const st = story().flat.find((x) => x.id === s.stage);
      if (!st || !unlocked(st)) return;
      return this._storyGo(st);
    }
    else { const ms = MISSIONS.find((x) => x.id === s.mission) || MISSIONS[0]; Object.assign(cfg, { mission: ms.id, map: ms.map, team: s.team }); }
    this.game.startSession(cfg);
  }

  // ── 설정값 변경 공통 ──
  // ── 조종기 캘리브레이션: 중앙 → 끝 범위 → 축 지정(4방향) ──
  a_calib() {
    const inp = this.game.input;
    if (!inp.padInfo) return;
    this._calT = 0; this._cal = { step: 0, t: 0, id: inp.padInfo.id, n: inp.padAxes.length, c: [], lo: [], hi: [], axes: {} };
    this.game.sound.play("confirm");
  }
  a_calibnext() { const c = this._cal; if (!c) return; if (c.step === 1) { c.step = 2; c.t = 0; } this.game.sound.play("click"); }
  a_calibcancel() { this._cal = null; const w = this.root.querySelector("#calibwiz"); if (w) { w.innerHTML = ""; delete w.dataset.step; } }
  a_calibreset() { delete settings.gamepad.calib; save(); this.redraw(); }
  _calibTick(dt) {
    const c = this._cal, inp = this.game.input, w = this.root.querySelector("#calibwiz");
    if (!c || !w) return;
    const ax = inp.padAxes, n = Math.min(c.n, ax.length);
    if (!inp.padInfo || inp.padInfo.id !== c.id) { w.innerHTML = `<div class="panel calib"><b>조종기 연결이 끊겼습니다.</b> <button data-a="calibcancel">닫기</button></div>`; return; }
    const DIRS = [["ly", 1, "왼쪽 스틱을 <b>위로</b> 끝까지"], ["lx", 1, "왼쪽 스틱을 <b>오른쪽으로</b> 끝까지"], ["ry", 1, "오른쪽 스틱을 <b>위로</b> 끝까지"], ["rx", 1, "오른쪽 스틱을 <b>오른쪽으로</b> 끝까지"]];
    let msg = "", prog = 0;
    if (c.step === 0) {                       // 중앙: 손을 떼고 2초
      c.t += dt; prog = c.t / 2;
      for (let i = 0; i < n; i++) { c.c[i] = c.c[i] === undefined ? ax[i] : c.c[i] * 0.8 + ax[i] * 0.2; c.lo[i] = Math.min(c.lo[i] ?? ax[i], ax[i]); c.hi[i] = Math.max(c.hi[i] ?? ax[i], ax[i]); }
      msg = "1/3 · 스틱에서 손을 떼고 그대로 두세요 (스프링 없는 스로틀은 <b>맨 아래</b>로)";
      if (c.t >= 2) { c.step = 1; c.t = 0; }
    } else if (c.step === 1) {                // 범위: 크게 돌리기
      c.t += dt;
      for (let i = 0; i < n; i++) { c.lo[i] = Math.min(c.lo[i], ax[i]); c.hi[i] = Math.max(c.hi[i], ax[i]); }
      const moved = Array.from({ length: n }, (_, i) => c.hi[i] - c.lo[i] > 1.2).filter(Boolean).length;
      prog = Math.min(1, moved / 4);
      msg = `2/3 · 두 스틱을 <b>끝까지</b> 크게 여러 바퀴 돌리세요 (${moved}개 축 감지). 다 됐으면 ‘다음’`;
    } else {                                  // 축 지정: 방향마다 가장 크게 움직인 축
      const k = c.step - 2, d = DIRS[k];
      if (!d) {
        const calib = { id: c.id, c: c.c.slice(0, n), lo: c.lo.slice(0, n), hi: c.hi.slice(0, n) };
        settings.gamepad.calib = calib;
        if (Object.keys(c.axes).length === 4) { settings.gamepad.layout = "custom"; settings.gamepad.axes = c.axes; }
        save(); this._cal = null; this.game.sound.play("lap");
        this.redraw(); return;
      }
      let best = -1, bv = 0;
      for (let i = 0; i < n; i++) { if (Object.values(c.axes).some((m) => m.i === i)) continue; const v = ax[i] - c.c[i]; if (Math.abs(v) > Math.abs(bv)) { bv = v; best = i; } }
      const span = best >= 0 ? Math.max(0.2, Math.max(c.hi[best] - c.c[best], c.c[best] - c.lo[best])) : 1;
      const frac = best >= 0 ? Math.abs(bv) / span : 0;
      prog = frac;
      if (frac > 0.75) { c.t += dt; if (c.t > 0.5) { c.axes[d[0]] = { i: best, inv: bv < 0 }; c.step++; c.t = 0; this.game.sound.play("beep"); } } else c.t = 0;
      msg = `3/3 · ${d[2]} 밀고 잠시 유지하세요` + (best >= 0 && frac > 0.3 ? ` (축 ${best})` : "");
    }
    if (w.dataset.step !== String(c.step)) {
      w.dataset.step = String(c.step);
      w.innerHTML = `<div class="panel calib"><div class="ct">🎯 조종기 캘리브레이션</div><div class="cm"></div><div class="cbar"><i></i></div>
        <div class="ca">${c.step === 1 ? `<button class="primary" data-a="calibnext">다음</button>` : ""}<button data-a="calibcancel">취소</button></div></div>`;
    }
    const cm = w.querySelector(".cm"), bar = w.querySelector(".cbar i");
    if (cm && cm.dataset.m !== msg) { cm.dataset.m = msg; cm.innerHTML = msg; }
    if (bar) bar.style.width = `${Math.round(Math.min(1, prog) * 100)}%`;
  }

  // ── 게임패드 버튼 재배치 ──
  a_rebind(v) {
    const inp = this.game.input; if (!inp.padInfo) return;
    let pad = null; try { pad = navigator.getGamepads()[inp.padIndex]; } catch (_) { /* 무시 */ }
    inp.suppressNavUntil = Infinity;
    this._rebind = v; this._rbHeld = pad ? pad.buttons.map((b) => b.pressed || b.value > 0.5) : []; this._rbT = performance.now();
    this.redraw();
  }
  a_rebindreset() { const inp = this.game.input; if (settings.gamepad.btn && inp.padInfo) delete settings.gamepad.btn[inp.padInfo.id]; save(); inp.applyButtonMap(); this.redraw(); }
  _rebindTick() {
    const inp = this.game.input, act = this._rebind;
    if (!act || !inp.padInfo) return;
    if (performance.now() - this._rbT > 8000) { this._rebind = null; inp.suppressNavUntil = 0; this.redraw(); return; }
    let pad = null; try { pad = navigator.getGamepads()[inp.padIndex]; } catch (_) { return; }
    if (!pad) return;
    pad.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.5;
      if (on && !this._rbHeld[i] && this._rebind) {
        const info = inp.padInfo, all = settings.gamepad.btn || (settings.gamepad.btn = {}), map = all[info.id] || (all[info.id] = {});
        const prevIdx = Object.keys(info.actions).find((k) => info.actions[k] === act);   // 이 동작이 쓰던 버튼
        const other = info.actions[i];                                                   // 누른 버튼에 있던 동작
        map[act] = i;
        if (other && other !== act && PAD_ACTS.some(([k]) => k === other)) { if (prevIdx !== undefined) map[other] = +prevIdx; else delete map[other]; }
        save(); inp.applyButtonMap(); this._rebind = null; this.game.sound.play("confirm"); inp.suppressNavUntil = performance.now() + 400; inp.nav.length = 0;
        this.redraw();
      }
      this._rbHeld[i] = on;
    });
  }

  a_rumbletest() { const inp = this.game.input, ok = inp.rumble(1, 0.6, 350); setTimeout(() => inp.rumble(0.3, 1, 250), 450); this.game.sound.play(ok ? "confirm" : "back"); }

  a_set(v, el) {
    const path = el.dataset.k;
    const cur = getPath(settings, path);
    const val = typeof cur === "boolean" ? v === "true" : typeof cur === "number" ? +v : v;
    setPath(settings, path, val);
    this._applied(path);
    if (path.startsWith("drone.") && this.screen === "hangar") { this._ptKey = "?"; this._pvApply(); }
    save();
    this.redraw();
  }
  _input(el, commit = false) {
    const path = el.dataset && el.dataset.set;
    if (!path) return;
    const cur = getPath(settings, path);
    const val = el.type === "checkbox" ? el.checked : typeof cur === "number" ? +el.value : el.value;
    setPath(settings, path, val);
    const out = el.parentElement.querySelector("output");
    if (out) out.textContent = el.dataset.pct ? `${Math.round(el.value * 100)}%` : `${el.value}${el.dataset.unit || ""}`;
    if (path.startsWith("rates.")) settings.ratePreset = "custom";
    this._applied(path);
    if (commit || el.type !== "range") save();
    if (commit && (el.tagName === "SELECT" || el.type === "checkbox")) this.redraw();
  }
  _applied(path) {
    const g = this.game;
    if (path.startsWith("drone.")) g.menu.setLook(settings.drone);
    if (path === "volume" || path === "voiceVolume" || path === "mute") g.sound.applyVolumes();
    if (path === "musicVolume" || path === "mute") g.music.setVolume();
    // 슬라이더를 움직이면 그 음량으로 짧게 들려준다
    if (path === "volume") g.sound.cue("click", 1);
    if (path === "voiceVolume") g.sound.cue("vblip", 1, 0, 0.9 + Math.random() * 0.3);
    if (path === "gfxStyle") {   // 실사: 켠 뒤에야 에셋을 받는다 (기본은 받지 않음). 받는 대로 메뉴 드론도 바꾼다
      hdSet(settings.gfxStyle === "hd", () => { g.menu.setLook(settings.drone); if (this.screen === "settings") this.redraw(); });
      g._pixelRatio();
    }
    if (path === "quality") { g._autoTier = null; g.dprScale = 1; g.applyQuality(); }
    if (path === "gamepad.layout" && settings.gamepad.layout === "custom" && g.input.padInfo) settings.gamepad.axes = structuredClone(g.input.padInfo.axes);   // 자동 배치에서 출발
  }

  // ── 격납고: 외형 · 테마 · 효과 · 파츠 · 퀘스트 (포인트로 구매·업그레이드) ──
  s_hangar() {
    const d = settings.drone, cls = DRONE_CLASSES[d.cls], tab = this._gtab || "look";
    const P = (n) => `${n.toLocaleString()}P`;
    const bar = (v) => `<div class="b"><i style="width:${Math.round(Math.min(1, v) * 100)}%"></i></div>`;
    // 잠금 칩: 가진 것은 바로 적용, 아니면 가격 표시 → 누르면 구매 후 적용
    const chips = (kind, key, obj, cur, label = (v) => (typeof v === "string" ? v : v.name)) => `<div class="chips">${Object.entries(obj).map(([k, v]) => {
      const own = GP.owns(kind, k), on = String(cur) === k;
      return `<button class="chip ${on ? "on" : ""} ${own ? "" : "lock"}" data-a="gbuy" data-kind="${kind}" data-key="${key}" data-v="${k}">${own ? "" : "🔒 "}${label(v)}${own ? "" : ` <em>${P(GP.priceOf(kind, k))}</em>`}</button>`;
    }).join("")}</div>`;
    const tabs = [["look", "외형"], ["theme", "테마"], ["fx", "효과"], ["parts", "파츠"], ["skill", "스킬"], ["quest", "퀘스트"]];
    let body = "";
    if (tab === "look") {
      const cat = LOOK_CATS.some((c) => c[0] === this._lcat) ? this._lcat : (this._lcat = "frame");
      const paint = GP.owns("paint", "on");
      const color = (key, label) => `<div class="opt"><label>${label}</label>${paint ? `<input type="color" value="${d[key]}" data-set="drone.${key}">` : `<span class="hint">커스텀 페인트 필요</span>`}</div>`;
      const ids = this._lids(cat);
      body = `<div class="lcats" role="tablist">${LOOK_CATS.map(([k, l]) => `<button class="${cat === k ? "on" : ""}" data-a="glcat" data-v="${k}">${l}${k === "paint" || k === "cls" ? "" : `<small>${this._lids(k).filter((v) => this._lown(k, v)).length}/${this._lids(k).length}</small>`}</button>`).join("")}</div>
        <p class="hint2">카드를 누르면 왼쪽 기체에 입혀 봅니다.</p>`;
      if (cat === "paint") {
        body += `<div class="icards">${this._icard("paint", "on")}</div>
          <h3>커스텀 색</h3>${color("frameColor", "프레임")}${color("accentColor", "포인트")}${color("propColor", "프로펠러")}${color("ledColor", "LED")}`;
      } else {
        body += `<div class="icards ${cat === "cls" ? "wide" : ""}">${ids.map((v) => this._icard(cat, v)).join("")}</div>`;
        if (cat === "canopy") body += `<h3>프로펠러</h3><div class="chips">${[["2", "2엽"], ["3", "3엽"]].map(([k, l]) => `<button class="chip ${String(d.props) === k ? "on" : ""}" data-a="set" data-k="drone.props" data-v="${k}">${l}</button>`).join("")}</div>`;
        if (cat === "cls") body += `<div class="spec"><span>추력</span>${bar(cls.twr / 8)}<span>최고 속도</span>${bar(cls.pitchSpeed / 62)}<span>민첩성</span>${bar(0.028 / cls.rateTau)}<span>안정감</span>${bar(cls.cdaT / 0.045 * 0.6 + cls.rateTau / 0.05 * 0.4)}</div>`;
      }
      body += this._gdetLook(cat);
    } else if (tab === "theme") {
      body = `<p class="hint2">외형과 효과를 한 번에 바꾸는 세트. 카드를 누르면 미리 입혀 봅니다.</p><div class="themes">${Object.entries(GP.THEMES).map(([id, t]) => {
        const own = GP.themeOwns(id), lockStory = t.need && !SY.chapterDone(story().chapters.find((c) => c.id === t.need) || { stages: [] }), pv = this._lpv && this._lpv.kind === "theme" && this._lpv.v === id;
        return `<button class="card theme ${own ? "" : "locked"} ${pv ? "pv" : ""}" data-a="glpv" data-kind="theme" data-v="${id}" ${lockStory && !own ? "disabled" : ""}>
          <span class="sw"><i style="background:${t.look.frameColor}"></i><i style="background:${t.look.accentColor}"></i><i style="background:${t.look.propColor}"></i></span>
          <div class="nm">${t.name}</div><div class="ds">${esc(t.desc)}</div>
          <div class="pr">${pv ? "▶ 미리보기 중 · " : ""}${own ? "보유" : lockStory ? `🔒 ${t.need.startsWith("e") ? "에이아 연대기" : "별의 저편"} 클리어 필요` : `🔒 ${P(t.price)}`}</div></button>`;
      }).join("")}</div>${this._lpv && this._lpv.kind === "theme" ? this._gdetLook("theme") : ""}`;
    } else if (tab === "fx") {
      body = Object.entries(GP.FX).map(([slot, F]) => `<h3>${F.name}</h3><div class="chips">${Object.entries(F.items).map(([k, it]) => {
        const own = GP.fxOwns(slot, k), on = GP.fxEquipped(slot) === k, c = it.color ? "#" + it.color.toString(16).padStart(6, "0") : it.rainbow ? "conic-gradient(#f55,#fd5,#5f8,#5df,#a5f,#f55)" : "";
        return `<button class="chip fxc ${on ? "on" : ""} ${own ? "" : "lock"}" data-a="gfx" data-slot="${slot}" data-v="${k}">${c ? `<b class="dot" style="background:${c}"></b>` : ""}${own ? "" : "🔒 "}${it.name}${own ? "" : ` <em>${P(it.price)}</em>`}</button>`;
      }).join("")}</div>`).join("") + `<p class="hint2">레이저 형태와 부스트 꼬리 효과를 고릅니다.</p>`;
    } else if (tab === "parts") {
      const slot = GP.PARTS[this._pslot] ? this._pslot : (this._pslot = GP.SLOTS[0]), Pt = GP.PARTS[slot], cur = GP.partOf(slot), pv = this._ppv && this._ppv.slot === slot ? this._ppv.v : null;
      const chipsOf = (e) => Object.entries(e || {}).map(([k, v]) => `<i class="${GP.statGood(k, v) ? "up" : "dn"}">${esc(GP.statText(k, v))}</i>`).join("");
      body = `<p class="hint2">슬롯마다 부품 하나를 <b>장착</b>합니다. 부품별 0~20단계 업그레이드 · 11단계부터 훈장 🎖 필요 · 보유 🎖${GP.medals()}</p>
        <div class="pslots">${GP.SLOTS.map((k) => { const c = GP.partOf(k); return `<button class="${k === slot ? "on" : ""}" data-a="gslot" data-v="${k}"><span class="ic">${GP.PARTS[k].icon}</span><b>${GP.PARTS[k].short}</b><small>Lv.${c.lv}</small></button>`; }).join("")}</div>
        <h3 class="psh">${Pt.icon} ${Pt.name} <small>${Object.keys(Pt.variants).length}종 · 하나 장착</small></h3>`
        + Object.entries(Pt.variants).map(([k, V]) => {
          const own = GP.variantOwns(slot, k), on = cur.v === k, lv = GP.partLv(slot, k), cost = GP.UP_COST[lv], id = `${slot}.${k}`;
          const next = lv < 5 ? { ...V.per } : null;
          if (next && lv + 1 === 3) for (const [a, b] of Object.entries(V.b3)) next[a] = (next[a] || 0) + b;
          if (next && lv + 1 === 5) for (const [a, b] of Object.entries(V.b5)) next[a] = (next[a] || 0) + b;
          return `<div class="pcard ${on ? "eq" : ""} ${(pv ? pv === k : on) ? "pv" : ""} ${own ? "" : "lock"}" data-pv="${id}">
            <button class="pch" data-a="gpsel" data-v="${id}">
              <span class="pn"><b>${V.name}</b><i class="tag">${V.tag}</i><span class="st ${on ? "eq" : own ? "own" : "buy"}">${on ? "✔ 장착 중" : own ? "보유" : `🔒 ${P(V.price)}`}</span></span>
              <em class="ds">${esc(V.desc)}</em>
              <span class="fxc">${V.base ? chipsOf(V.base) : `<i class="nt">기본형 · 장단점 없음</i>`}</span>
              <span class="plv"><span class="pips">${"◆".repeat(lv)}${"◇".repeat(5 - lv)}</span> <small>Lv.${lv}</small> <span class="per">단계마다 ${esc(GP.effText(V.per))}</span></span>
              <span class="bon"><i class="${lv >= 3 ? "on" : ""}">${lv >= 3 ? "✔" : "🔒"} 3단계 · ${esc(GP.effText(V.b3))}</i><i class="${lv >= 5 ? "on" : ""}">${lv >= 5 ? "✔" : "🔒"} 5단계 · ${esc(GP.effText(V.b5))}</i></span>
            </button>
            <div class="pact">
              ${on ? "" : `<button class="primary small" data-a="gpart" data-v="${id}" ${own || GP.points() >= V.price ? "" : "disabled"}>${own ? "장착" : `구매 · ${P(V.price)}`}</button>`}
              ${!own ? `<span class="nx">구매하면 업그레이드할 수 있습니다</span>` : lv < 5 ? `<button class="primary small up" data-a="gup" data-v="${id}" ${GP.points() < cost ? "disabled" : ""}>업그레이드 Lv.${lv + 1} · ${P(cost)}</button><span class="nx">다음 단계: ${esc(GP.effText(next))}</span>` : `<span class="maxed">★ 최대 단계</span>`}
            </div></div>`;
        }).join("") + this._gdetPart(slot);
    } else if (tab === "skill") {
      const eq = GP.skillEquipped(), pv = this._skPv || eq, ck = (c) => "#" + c.toString(16).padStart(6, "0");
      body = `<p class="hint2">적을 맞히면 스킬 게이지가 차고, 스킬 키(X · 패드 스틱 누름)로 발동합니다. 스킬 하나 장착 · Lv.11부터 훈장 🎖 필요 · 보유 🎖${GP.medals()}</p>
        <div class="skills">${Object.entries(GP.SKILLS).map(([id, k]) => {
          const own = GP.skillOwns(id), on = eq === id, c = ck(k.color), lv = GP.skillLv(id), st = GP.skillStat(id, GP.skillLvEff(id)), nx = lv < GP.SKILL_MAX ? GP.skillStat(id, lv + 1) : null, ms = GP.skillMilestone(id), cost = (GP.SKILL_TIER_SP || {})[lv + 1] || 0;
          const rows = GP.skillRows(id).map(([key, nm, un]) => `<span class="${nx && nx[key] !== st[key] ? "ch" : ""}"><small>${nm}</small><b>${st[key]}${un}</b>${nx && nx[key] !== st[key] ? `<em>→ ${nx[key]}${un}</em>` : ""}</span>`).join("");
          return `<div class="skc ${on ? "on" : ""} ${pv === id ? "pv" : ""}" style="--k:${c}">
            <div class="skr">
            <button class="skp" data-a="gskpv" data-v="${id}"><span class="ic">${k.icon}</span><span class="tx"><b>${k.name} <i class="slv ${lv >= 5 ? "mx" : ""}">Lv.${GP.skillLvEff(id)}</i></b><small>${k.tag} · 게이지 ${st.cost}%${st.dur ? ` · ${st.dur}초` : ""}</small><em>${esc(GP.skillDesc(id, lv))}</em></span><span class="eye">${pv === id ? "▶ 미리보기 중" : "▷ 미리보기"}</span></button>
            ${on ? `<span class="skst">✔ 장착 중</span>` : own ? `<button class="primary small" data-a="gskill" data-v="${id}">장착</button>` : `<button class="primary small" data-a="gskill" data-v="${id}" ${GP.points() < k.price ? "disabled" : ""}>구매 · ${P(k.price)}</button>`}
            </div>
            <div class="skl">
              <span class="pips">${"●".repeat(lv)}${"○".repeat(GP.SKILL_MAX - lv)}</span>
              <div class="skv">${rows}</div>
              <div class="bon"><i class="${lv >= 3 ? "on" : ""}">${lv >= 3 ? "✔" : "🔒"} Lv.3 · ${esc(ms.m3)}</i><i class="${lv >= 5 ? "on" : ""}">${lv >= 5 ? "✔" : "🔒"} Lv.5 · ${esc(ms.m5)}</i></div>
              ${!own ? "" : nx ? `<button class="primary small up" data-a="gskup" data-v="${id}" ${GP.points() < cost ? "disabled" : ""}>강화 Lv.${lv + 1} · ${P(cost)}</button>` : `<span class="maxed">★ 최대 레벨</span>`}
            </div>
          </div>`;
        }).join("")}</div>`;
    } else {
      const q = GP.quests(), rin = GP.resetIn(), hm = (ms) => `${Math.floor(ms / 3600000)}시간 ${Math.floor((ms % 3600000) / 60000)}분`;
      const qrow = (x) => { const cur = x.unit === "s" ? Math.floor(x.prog / 60) : x.prog, max = x.unit === "s" ? x.n / 60 : x.n; return `<div class="q ${x.done ? "done" : ""}"><div class="qt"><b>${esc(x.text)}</b><span>${x.done ? "✔ 완료" : `${cur} / ${max}`}</span></div><div class="b"><i style="width:${Math.round((x.prog / x.n) * 100)}%"></i></div><em>+${x.pts}P</em></div>`; };
      body = `<h3 style="margin-top:0">일일 퀘스트 <small>초기화까지 ${hm(rin.daily)}</small></h3>${q.daily.map(qrow).join("")}<div class="qb ${q.dailyBonus ? "done" : ""}">모두 달성 보너스 +${GP.DAILY_BONUS}P ${q.dailyBonus ? "✔" : ""}</div>
        <h3>주간 퀘스트 <small>초기화까지 ${hm(rin.weekly)}</small></h3>${q.weekly.map(qrow).join("")}<div class="qb ${q.weeklyBonus ? "done" : ""}">모두 달성 보너스 +${GP.WEEKLY_BONUS}P ${q.weeklyBonus ? "✔" : ""}</div>
        <h3>업적 (인게임 과제)</h3><div class="achs">${GP.ACH.map((a) => { const st = GP.achState(a), dv = a.div || 1; return `<div class="ach ${st.max ? "done" : ""}"><b>${a.name}</b><small>${st.max ? "모든 단계 달성" : `${Math.floor(st.v / dv)} / ${a.tiers[st.got] / dv}${a.unit} · 다음 +${a.pts[st.got]}P`}</small><span class="tiers">${a.tiers.map((_, n) => `<i class="${n < st.got ? "on" : ""}"></i>`).join("")}</span></div>`; }).join("")}</div>
        <p class="hint2">퀘스트·업적은 달성 즉시 포인트가 지급됩니다.</p>`;
    }
    return `<div class="screen hangar">
      <div class="view"><button class="back" data-a="back">← 뒤로</button><div class="stg" data-stage><div class="tip">드래그해서 돌려 보기</div></div>${this._gsum()}</div>
      <div class="side">
        <div class="head"><h2>🛠 격납고</h2><span class="pts">◆ ${P(GP.points())}</span></div>
        ${this._gmsg ? `<div class="gmsg ${this._gmsg.bad ? "bad" : ""}">${esc(this._gmsg.t)}</div>` : ""}
        <div class="seg gtabs">${tabs.map(([k, l]) => `<button class="${tab === k ? "on" : ""}" data-a="gtab" data-v="${k}">${l}</button>`).join("")}</div>
        ${body}
      </div></div>`;
  }
  _gnote(t, bad = false) { this._gmsg = { t, bad }; clearTimeout(this._gmt); this._gmt = setTimeout(() => { this._gmsg = null; if (this.screen === "hangar") this.redraw(); }, 2200); }
  _look() { save(); this.game.menu.setLook(settings.drone); this.redraw(); }
  // ── 격납고 외형: 항목 목록 · 정보 · 카드 · 미리보기 패널 (고르면 기체에 입혀 보고, 구매/적용은 패널에서) ──
  _lids(cat) {
    if (cat === "frame") return Object.keys(FRAMES);
    if (cat === "canopy") return Object.keys(CANOPIES);
    if (cat === "skin") return Object.keys(SKINS);
    if (cat === "preset") return COLOR_PRESETS.map((_, n) => String(n));
    if (cat === "led") return Object.keys(LED_MODES);
    if (cat === "trail") return TRAILS.map((t) => t[0]);
    if (cat === "cls") return Object.keys(DRONE_CLASSES);
    if (cat === "paint") return ["on"];
    return [];
  }
  _lprice(kind, v) { if (kind === "cls") return 0; if (kind === "theme") return GP.THEMES[v].price; return (GP.SHOP[kind] && GP.SHOP[kind].items[v]) || 0; }
  _lown(kind, v) { if (kind === "cls") return true; if (kind === "theme") return GP.themeOwns(v); return GP.owns(kind, v); }
  _lon(kind, v) {
    if (kind === "paint") return GP.owns("paint", "on");
    const d = settings.drone, pt = lookPatch(kind, v);
    return Object.entries(pt).every(([k, x]) => String(d[k]).toLowerCase() === String(x).toLowerCase());
  }
  _litem(kind, v) {
    const price = this._lprice(kind, v);
    let name = String(v), desc = "", tag = "";
    if (kind === "frame") { name = FRAMES[v].name; desc = FRAMES[v].desc; tag = (GP.LOOK_FX.frame[v] && GP.LOOK_FX.frame[v].tag) || (isFighter(v) ? "전투기형" : "균형형"); }
    else if (kind === "canopy") { name = CANOPIES[v].name; desc = CANOPIES[v].desc || ""; }
    else if (kind === "skin") { name = SKINS[v].name; desc = SKINS[v].desc || ""; }
    else if (kind === "preset") { const c = COLOR_PRESETS[+v]; name = c.name; desc = c.desc || "프레임·포인트·프로펠러·LED 색을 한 번에 바꾼다"; }
    else if (kind === "led") { name = LED_MODES[v]; desc = LED_DESC[v] || ""; }
    else if (kind === "trail") { name = (TRAILS.find((t) => t[0] === v) || [v, v])[1]; desc = v === "off" ? "연기 꼬리를 남기지 않는다" : "비행하는 동안 기체 뒤에 이 색의 연기를 남긴다"; }
    else if (kind === "cls") { const c = DRONE_CLASSES[v]; name = c.name; desc = c.desc; tag = "비행 성능"; }
    else if (kind === "paint") { name = "커스텀 페인트"; desc = "프레임·포인트·프로펠러·LED 색을 직접 고를 수 있게 된다 (한 번 사면 계속)"; }
    else if (kind === "theme") { const t = GP.THEMES[v]; name = t.name; desc = `${t.desc} · 레이저·미사일·부스트 효과까지 한 세트`; tag = "세트"; }
    return { kind, v, name, desc, tag, price, own: this._lown(kind, v), on: this._lon(kind, v), rar: GP.rarity(price) };
  }
  _ithumb(kind, v) {
    const d = settings.drone;
    if (kind === "frame" || kind === "canopy") { const url = this.game.thumbs[kind] && this.game.thumbs[kind][v]; return `<span class="ith shot" data-thumb="${kind}:${v}">${url ? `<img src="${url}" alt="">` : `<i class="ph"></i>`}</span>`; }
    if (kind === "skin") {
      const key = `${v}|${d.frameColor}|${d.accentColor}`, c = (this._swc = this._swc || {});
      if (!(key in c)) c[key] = skinSwatch(v, d.frameColor, d.accentColor);
      return `<span class="ith sk" style="background:${d.frameColor}${c[key] ? ` url(${c[key]}) center/cover` : ""}"></span>`;
    }
    if (kind === "preset") { const c = COLOR_PRESETS[+v]; return `<span class="ith pal"><i style="background:${c.frameColor}"></i><i style="background:${c.accentColor}"></i><i style="background:${c.propColor}"></i><i style="background:${c.ledColor}"></i></span>`; }
    if (kind === "theme") { const t = GP.THEMES[v].look; return `<span class="ith pal"><i style="background:${t.frameColor}"></i><i style="background:${t.accentColor}"></i><i style="background:${t.propColor}"></i><i style="background:${t.ledColor}"></i></span>`; }
    if (kind === "led") return `<span class="ith led m-${v}" style="--c:${d.ledColor}"><i></i><i></i><i></i></span>`;
    if (kind === "trail") return `<span class="ith trl" style="--c:${v === "off" ? "rgba(255,255,255,0.12)" : v}"><i></i></span>`;
    if (kind === "cls") { const c = DRONE_CLASSES[v]; return `<span class="ith cls"><b>${c.name.match(/\d+인치/) ? c.name.match(/\d+인치/)[0] : "✈"}</b></span>`; }
    if (kind === "paint") return `<span class="ith pnt"></span>`;
    return `<span class="ith"></span>`;
  }
  _icard(kind, v) {
    const it = this._litem(kind, v), pv = this._lpv && this._lpv.kind === kind && this._lpv.v === v;
    const badge = it.on ? `<i class="bd eq">✔ 장착</i>` : it.own ? `<i class="bd own">보유</i>` : `<i class="bd buy">◆ ${it.price.toLocaleString()}</i>`;
    const fx = kind === "frame" ? GP.lookFx("frame", v) : null;
    return `<button class="icard r-${it.rar.id} ${it.on ? "on" : ""} ${pv ? "pv" : ""} ${it.own ? "" : "lock"}" data-a="glpv" data-kind="${kind}" data-v="${v}" title="${esc(it.desc)}">
      ${this._ithumb(kind, v)}<i class="rt">${it.rar.name}</i>${badge}${pv ? `<i class="pvt">미리보기</i>` : ""}
      <b class="inm">${esc(it.name)}</b>${kind === "frame" ? `<small class="itg ${fx ? "fx" : ""}">${it.tag}</small>` : kind === "cls" ? `<small class="itg">${esc(it.desc)}</small>` : ""}</button>`;
  }
  // 바꾸기 전후 능력치 차이 칩
  _dchips(a, b, keys) {
    return keys.map((k) => [k, (b[k] || 0) - (a[k] || 0)]).filter((e) => Math.abs(e[1]) > 1e-9)
      .map(([k, n]) => `<i class="${GP.statGood(k, n) ? "up" : "dn"}">${esc(GP.statText(k, n))}</i>`).join("");
  }
  _gdetLook(cat) {
    const pv = this._lpv && (this._lpv.kind === cat || cat === "theme") ? this._lpv : null;
    let it;
    if (pv) it = this._litem(pv.kind, pv.v);
    else { const v = this._lids(cat).find((x) => this._lon(cat, x)); if (!v) return `<div class="gdet empty"><span>카드를 눌러 기체에 입혀 보세요</span></div>`; it = this._litem(cat, v); }
    const chg = pv && !it.on;
    let chips = "";
    if (it.kind === "frame" || it.kind === "theme") {
      const nf = it.kind === "frame" ? it.v : GP.THEMES[it.v].look.frame, a = GP.lookFx("frame", settings.drone.frame) || {}, b = GP.lookFx("frame", nf) || {};
      const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
      chips = chg ? this._dchips(a, b, keys) || `<i class="nt">능력치 변화 없음</i>` : this._dchips({}, b, Object.keys(b)) || `<i class="nt">균형형 · 능력치 보정 없음</i>`;
    } else if (it.kind === "cls") {
      const A = DRONE_CLASSES[settings.drone.cls] || DRONE_CLASSES.freestyle, B = DRONE_CLASSES[it.v];
      const row = (nm, a, b, f, good = 1) => (Math.abs(b - a) < 1e-9 ? `<i class="nt">${nm} ${f(b)}</i>` : `<i class="${(b - a) * good > 0 ? "up" : "dn"}">${nm} ${f(a)} → ${f(b)}</i>`);
      chips = row("추력비", A.twr, B.twr, (x) => x.toFixed(1)) + row("최고 속도", A.pitchSpeed, B.pitchSpeed, (x) => `${x}m/s`) + row("반응", A.rateTau, B.rateTau, (x) => `${Math.round(x * 1000)}ms`, -1) + row("무게", A.mass, B.mass, (x) => `${Math.round(x * 1000)}g`, -1);
    } else chips = `<i class="nt">외형 전용 · 성능 변화 없음</i>`;
    const pts = GP.points(), can = pts >= it.price, buyLabel = it.kind === "frame" ? "장착" : "적용";
    let st, btns = "";
    if (it.on && it.kind !== "paint") st = `<span class="gst eq">✔ 장착 중</span>`;
    else if (it.own) st = `<span class="gst own">보유</span>`;
    else st = `<span class="gst buy">◆ ${it.price.toLocaleString()}P</span>`;
    if (it.kind === "paint") btns = it.own ? `<span class="gnote">아래 색 고르기로 바로 칠할 수 있습니다</span>` : `<button class="primary small buy" data-a="glbuy" ${can ? "" : "disabled"}>구매 · ${it.price.toLocaleString()}P</button>${can ? "" : `<span class="why">${(it.price - pts).toLocaleString()}P 부족</span>`}`;
    else if (!chg) btns = pv ? "" : `<span class="gnote">다른 카드를 눌러 비교해 보세요</span>`;
    else if (it.own) btns = `<button class="primary small" data-a="glapply">${buyLabel}</button>`;
    else btns = `<button class="primary small buy" data-a="glbuy" ${can ? "" : "disabled"}>구매 · ${it.price.toLocaleString()}P</button>${can ? `<span class="gnote">구매하면 바로 ${buyLabel}됩니다</span>` : `<span class="why">${(it.price - pts).toLocaleString()}P 부족</span>`}`;
    if (pv && it.kind !== "paint") btns += `<button class="ghost small rv" data-a="glrevert">↺ 되돌리기</button>`;
    return `<div class="gdet r-${it.rar.id} ${chg ? "pv" : ""}">
      ${this._ithumb(it.kind, it.v)}
      <div class="gdi"><div class="gdn"><small class="gk">${chg ? "미리보기" : "현재"}</small><b>${esc(it.name)}</b><i class="rt">${it.rar.name}</i>${it.tag ? `<i class="tag">${it.tag}</i>` : ""}${st}</div>
        <p>${esc(it.desc)}</p><div class="fxc">${chips}</div></div>
      <div class="gda">${btns}</div></div>`;
  }
  _gdetPart(slot) {
    const Pt = GP.PARTS[slot], cur = GP.partOf(slot), pv = this._ppv && this._ppv.slot === slot && this._ppv.v !== cur.v ? this._ppv : null, v = pv ? pv.v : cur.v, V = Pt.variants[v];
    const own = GP.variantOwns(slot, v), lv = GP.partLv(slot, v), id = `${slot}.${v}`, rar = GP.rarity(V.price), pts = GP.points(), cost = GP.UP_COST[lv];
    const chips = pv ? this._dchips(GP.loadout(), GP.loadout(pv), Object.keys(GP.STATS)) || `<i class="nt">능력치 변화 없음</i>`
      : this._dchips({}, GP.partEffect(slot, v, lv), Object.keys(GP.STATS)) || `<i class="nt">기본 성능</i>`;
    let btns;
    if (!pv) btns = `<span class="gst eq">✔ 장착 중 · Lv.${lv}</span>` + (lv < 5 ? `<button class="primary small up" data-a="gup" data-v="${id}" ${pts < cost ? "disabled" : ""}>업그레이드 · ${cost.toLocaleString()}P</button>` : `<span class="maxed">★ 최대 단계</span>`);
    else if (own) btns = `<button class="primary small" data-a="gpart" data-v="${id}">장착</button>`;
    else btns = `<button class="primary small buy" data-a="gpart" data-v="${id}" ${pts >= V.price ? "" : "disabled"}>구매 · ${V.price.toLocaleString()}P</button>${pts >= V.price ? `<span class="gnote">구매하면 바로 장착됩니다</span>` : `<span class="why">${(V.price - pts).toLocaleString()}P 부족</span>`}`;
    if (pv) btns += `<button class="ghost small rv" data-a="gprevert">↺ 되돌리기</button>`;
    return `<div class="gdet r-${rar.id} ${pv ? "pv" : ""}">
      <span class="ith pic">${Pt.icon}</span>
      <div class="gdi"><div class="gdn"><small class="gk">${pv ? "미리보기" : "현재"}</small><b>${esc(V.name)}</b><i class="rt">${rar.name}</i><i class="tag">${V.tag}</i>${pv ? own ? `<span class="gst own">보유</span>` : `<span class="gst buy">◆ ${V.price.toLocaleString()}P</span>` : ""}</div>
        <p>${esc(V.desc)}</p><div class="fxc">${chips}</div></div>
      <div class="gda">${btns}</div></div>`;
  }
  _wantThumbs() {
    if (this.screen !== "hangar" || (this._gtab || "look") !== "look") return;
    const cat = this._lcat || "frame";
    if (cat === "frame" || cat === "canopy") this.game.thumbs.want(cat, this._lids(cat));
  }
  a_glcat(v) { if (!LOOK_CATS.some((c) => c[0] === v)) return; this._lcat = v; this._lpv = null; this._pvApply(); this.redraw(); }
  a_glpv(v, el) {
    const kind = el.dataset.kind;
    this._lpv = this._lon(kind, v) && kind !== "paint" ? null : { kind, v };
    this._pvApply(); this.redraw();
  }
  a_glrevert() { this._lpv = null; this._pvApply(); this.redraw(); }
  a_gprevert() { this._ppv = null; this._pvApply(); this.redraw(); }
  a_glbuy() {
    const pv = this._lpv;
    if (!pv) return;
    const it = this._litem(pv.kind, pv.v);
    if (!it.own) {
      const ok = pv.kind === "theme" ? GP.themeBuy(pv.v) : GP.buy(pv.kind, pv.v);
      if (!ok) return (this._gnote(`포인트가 부족합니다 (${it.price.toLocaleString()}P 필요)`, true), this.redraw());
    }
    this._lapply(pv, it, it.own ? null : `「${it.name}」 구매 · -${it.price.toLocaleString()}P${pv.kind === "paint" ? "" : " · 적용 완료"}`);
  }
  a_glapply() {
    const pv = this._lpv;
    if (!pv) return;
    const it = this._litem(pv.kind, pv.v);
    if (!it.own) return;
    this._lapply(pv, it);
  }
  _lapply(pv, it, msg) {
    if (pv.kind === "theme") GP.themeEquip(pv.v);
    else if (pv.kind !== "paint") Object.assign(settings.drone, lookPatch(pv.kind, pv.v));
    this._lpv = null;
    this._gnote(msg || `「${it.name}」 적용`);
    save(); this._ptKey = "?"; this._pvApply(); this.redraw();
  }
  // 미리보기(외형 + 파츠)를 3D 기체에 반영 (같은 구성이면 다시 만들지 않는다). hover: 잠깐 올려 본 부품
  _pvApply(hover) {
    const lp = this._lpv, pp = hover || this._ppv;
    const key = lp || pp ? `${lp ? `${lp.kind}:${lp.v}` : ""}|${pp ? `${pp.slot}.${pp.v}` : ""}` : "";
    if (key === (this._ptKey || "")) return;
    this._ptKey = key;
    this.game.menu.setLook(lp ? { ...settings.drone, ...lookPatch(lp.kind, lp.v) } : settings.drone, GP.partLook(pp));
  }
  a_gq() { this._gtab = "quest"; this.show("hangar"); }
  a_gtab(v) { this._gtab = v; this._ptClear(); this.redraw(); this._syncStage(); }
  a_gskpv(v) { this._skPv = v; this.game.sound.play("click"); this.redraw(); this._syncStage(); }
  a_gskill(v) {
    const k = GP.SKILLS[v];
    if (!GP.skillOwns(v)) {
      if (!GP.skillOpen(v)) return (this._gnote(`파일럿 Lv.${GP.skillReq(v)} 에 열립니다`, true), this.redraw());
      if (!GP.skillBuy(v)) return (this._gnote(`포인트가 부족합니다 (${k.price.toLocaleString()}P 필요)`, true), this.redraw());
      this._gnote(`${k.name} 구매 · -${k.price.toLocaleString()}P`);
    }
    GP.skillEquip(v); this._skPv = v;
    if (!this._gmsg) this._gnote(`스킬 「${k.name}」 장착`);
    this.redraw(); this._syncStage();
  }
  a_gbuy(v, el) {
    const kind = el.dataset.kind, key = el.dataset.key;
    if (!GP.owns(kind, v)) {
      const pr = GP.priceOf(kind, v);
      if (!GP.buy(kind, v)) return (this._gnote(`포인트가 부족합니다 (${pr.toLocaleString()}P 필요)`, true), this.redraw());
      this._gnote(`구매 완료 · -${pr.toLocaleString()}P`);
    }
    if (kind === "preset") { const { name, ...colors } = COLOR_PRESETS[+v]; Object.assign(settings.drone, colors); }
    else if (kind === "paint") { /* 색 고르기 열림 */ }
    else settings.drone[key] = key === "props" ? +v : v;
    this._look();
  }
  a_gfx(v, el) {
    const slot = el.dataset.slot, it = GP.FX[slot].items[v];
    if (!GP.fxOwns(slot, v)) {
      if (!GP.fxBuy(slot, v)) return (this._gnote(`포인트가 부족합니다 (${it.price.toLocaleString()}P 필요)`, true), this.redraw());
      this._gnote(`구매 완료 · -${it.price.toLocaleString()}P`);
    }
    GP.fxEquip(slot, v); this.redraw();
  }
  a_gtheme(v) {
    const t = GP.THEMES[v];
    if (!GP.themeOwns(v)) {
      if (!GP.themeBuy(v)) return (this._gnote(`포인트가 부족합니다 (${t.price.toLocaleString()}P 필요)`, true), this.redraw());
    }
    GP.themeEquip(v); this._gnote(`테마 「${t.name}」 장착`); this._look();
  }
  // ── 격납고: 장착 요약(왼쪽 기체 아래) · 파츠 미리보기 ──
  // 요약: 종합 성능 막대(현재 → 미리보기) + 슬롯별 장착 부품·단계·주요 효과
  _gsum() {
    const pv = this._gtab === "parts" ? this._ppv : null, prev = this._barPrev || {};
    const bars = GP.RATINGS.map(([k, nm]) => { const o = prev[k] || { a: 33, b: 33 }; return `<div class="lb" data-r="${k}"><span>${nm}</span><div class="b2"><i class="cur" style="width:${Math.min(o.a, o.b)}%"></i><i class="dl" style="left:${Math.min(o.a, o.b)}%;width:${Math.abs(o.b - o.a)}%"></i><u></u></div><em></em></div>`; }).join("");
    const slots = GP.SLOTS.map((slot) => {
      const Pt = GP.PARTS[slot], c = GP.partOf(slot), isPv = pv && pv.slot === slot && pv.v !== c.v, v = isPv ? pv.v : c.v, lv = isPv ? GP.partLv(slot, v) : c.lv;
      const eff = Object.entries(GP.partEffect(slot, v, lv)).filter((e) => Math.abs(e[1]) > 1e-9).sort((a, b) => Math.abs(b[1] / (GP.STATS[b[0]].pct ? 1 : 20)) - Math.abs(a[1] / (GP.STATS[a[0]].pct ? 1 : 20))).slice(0, 2);
      return `<button class="ls ${this._gtab === "parts" && this._pslot === slot ? "on" : ""} ${isPv ? "pvw" : ""}" data-a="gslot" data-v="${slot}" title="${Pt.name}">
        <span class="ic">${Pt.icon}</span><span class="tx"><b>${isPv ? "미리보기 · " : ""}${Pt.variants[v].name}</b><small class="pips">${"●".repeat(lv)}${"○".repeat(5 - lv)}</small></span>
        <span class="fxc">${eff.map(([k, n]) => `<i class="${GP.statGood(k, n) ? "up" : "dn"}">${esc(GP.statText(k, n))}</i>`).join("") || `<i class="nt">기본 성능</i>`}</span></button>`;
    }).join("");
    requestAnimationFrame(() => this._gsumUpd());
    return `<div class="lsum"><div class="lbars">${bars}</div><div class="lslots">${slots}</div></div>`;
  }
  // 막대만 제자리에서 갱신 (너비가 바뀌며 움직인다). hover: 잠깐 올려 본 부품
  _gsumUpd(hover) {
    const box = this.root.querySelector(".lsum");
    if (!box) return;
    const pv = hover || (this._gtab === "parts" ? this._ppv : null), lp = this._lpv;
    const lo = lp && (lp.kind === "frame" ? { frame: lp.v } : lp.kind === "theme" && GP.THEMES[lp.v] ? { frame: GP.THEMES[lp.v].look.frame } : null);
    const R0 = GP.ratings(GP.loadout()), R1 = pv || lo ? GP.ratings(GP.loadout(pv, lo)) : R0, w = (x) => Math.round(Math.max(0, Math.min(1, (x - 0.5) / 1.3)) * 1000) / 10, pc = (x) => `${x >= 1 ? "+" : ""}${Math.round((x - 1) * 100)}%`;
    this._barPrev = {};
    for (const [k] of GP.RATINGS) {
      const el = box.querySelector(`[data-r="${k}"]`), a = w(R0[k]), b = w(R1[k]), d = Math.round((R1[k] - R0[k]) * 100);
      this._barPrev[k] = { a, b };
      if (!el) continue;
      el.querySelector(".cur").style.width = `${Math.min(a, b)}%`;
      const dl = el.querySelector(".dl"); dl.style.left = `${Math.min(a, b)}%`; dl.style.width = `${Math.abs(b - a)}%`;
      dl.className = `dl ${b >= a ? "up" : "dn"}`;
      el.querySelector("em").innerHTML = d ? `${pc(R0[k])} <b class="${d > 0 ? "up" : "dn"}">→ ${pc(R1[k])}</b>` : pc(R0[k]);
    }
  }
  // 미리보기 부품을 3D 기체에 반영 (같은 구성이면 다시 만들지 않는다)
  _ptModel(pv) { this._pvApply(pv); }
  _ptClear() { this._ppv = null; this._lpv = null; if (this._ptKey) { this._ptKey = ""; this.game.menu.setLook(settings.drone); } }
  _ptHover(id) {
    if (this.screen !== "hangar" || this._gtab !== "parts") return;
    const [slot, v] = id ? id.split(".") : [];
    const pv = slot && GP.PARTS[slot] && GP.PARTS[slot].variants[v] ? { slot, v } : this._ppv;
    this._ptModel(pv); this._gsumUpd(pv);
  }
  a_gslot(v) { if (!GP.PARTS[v]) return; this._gtab = "parts"; this._pslot = v; this._ppv = null; this._ptModel(null); this.redraw(); this._syncStage(); }
  a_gpsel(v) {
    const [slot, k] = v.split(".");
    if (!GP.PARTS[slot] || !GP.PARTS[slot].variants[k]) return;
    this._ppv = GP.partOf(slot).v === k ? null : { slot, v: k };
    this._ptModel(this._ppv); this.redraw();
  }
  a_gpart(v) {
    const [slot, k] = v.split("."), V = GP.PARTS[slot] && GP.PARTS[slot].variants[k];
    if (!V) return;
    if (!GP.variantOwns(slot, k)) {
      if (!GP.variantBuy(slot, k)) return (this._gnote(`포인트가 부족합니다 (${V.price.toLocaleString()}P 필요)`, true), this.redraw());
      this._gnote(`${V.name} 구매 · -${V.price.toLocaleString()}P`);
    } else this._gnote(`${GP.PARTS[slot].name}: 「${V.name}」 장착`);
    GP.variantEquip(slot, k); this._ppv = null; this._ptKey = "?"; this._ptModel(null); this.redraw();
  }
  a_gup(v) {
    const [slot, k] = v.split("."), V = GP.PARTS[slot] && GP.PARTS[slot].variants[k];
    if (!V) return;
    const lv = GP.partLv(slot, k), cost = GP.UP_COST[lv];
    if (!GP.upgrade(slot, k)) return (this._gnote(lv >= 5 ? "이미 최대 단계입니다" : `포인트가 부족합니다 (${cost.toLocaleString()}P 필요)`, true), this.redraw());
    const nl = lv + 1;
    this._gnote(`${V.name} Lv.${nl}${nl === 3 ? ` · 추가 효과: ${GP.effText(V.b3)}` : nl === 5 ? ` · 추가 효과: ${GP.effText(V.b5)}` : ""}`);
    const keep = this._ppv; this._ptKey = "?"; this._ptModel(keep); this.redraw();   // 단계가 오르면 기체 모습도 바뀐다
  }
  // ── 설정 ──
  s_settings() {
    const t = this.tab;
    const tabs = [["control", "조종"], ["camera", "시점"], ["hud", "HUD·효과"], ["input", "입력장치"], ["etc", "그래픽·사운드"], ["pilot", "파일럿"]];
    let body = "";
    if (t === "control") {
      const sm = STICK_MODES[settings.stickMode];
      body = `
        <div class="opt"><label>처음 안내</label><button class="ghost" data-a="tutreplay">📘 안내 다시 보기</button>
          <div class="hint">안내와 첫 비행 코치를 다시 봅니다.</div></div>
        <div class="opt"><label>스틱 모드</label>${this.seg("stickMode", [[1, "MODE 1"], [2, "MODE 2"], [3, "MODE 3"], [4, "MODE 4"]], settings.stickMode, "set")}
          <div class="hint">${sm.desc}. 키보드: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 왼쪽 · 방향키 오른쪽 스틱</div></div>
        <div class="opt"><label>비행 모드</label>${this.seg("flightMode", FLIGHT_MODES.map((m) => [m, FLIGHT_MODE_INFO[m].label]), settings.flightMode, "set")}
          <div class="hint"><b>${FLIGHT_MODE_INFO[settings.flightMode].ko}</b> — ${FLIGHT_MODE_INFO[settings.flightMode].desc}. 비행 중 <kbd>1</kbd> <kbd>2</kbd> · <kbd>M</kbd></div></div>
        ${this.pct("gravityFeel", "중력 반영", 0, 1, 0.05, "높일수록 중력이 세져 스로틀이 더 필요합니다")}
        ${this.toggle("hoverThrottle", "스로틀 중앙 = 호버", "스틱 중앙에서 제자리 비행 (RC 조종기는 끄기)")}
        ${this.toggle("invertPitch", "피치 반전")}
        <div class="opt"><label>자동 사격</label>${this.seg("autoFire", [["off", "끄기"], ["touch", "터치·패드일 때"], ["on", "항상"]], settings.autoFire, "set")}
          <div class="hint">조준선에 적이 걸리면 자동 발사</div></div>
        ${this.toggle("crashAssist", "충돌 보정", "가벼운 접촉은 튕겨내고 계속 비행")}
        <h3>조준</h3>
        ${this.toggle("aim.gimbal", "수평 안정 조준", "ACRO 외 모드에서 총구가 기울기를 무시하고 수평을 따름")}
        ${this.pct("aim.gimbalPitch", "기울기 따라가기", 0, 0.6, 0.05, "카메라 위아래 기울기를 따르는 비율")}
        <div class="opt"><label>조준 보조</label>${this.seg("aim.assist", [["weak", "약"], ["mid", "중"], ["strong", "강"]], settings.aim.assist, "set")}
          <div class="hint">조준선 근처 적에게 탄을 모아 주는 세기 (약 5° · 중 10° · 강 15°)</div></div>
        ${this.toggle("aim.lead", "예상 위치 표시", "쏴야 할 곳에 작은 고리 표시")}
        ${this.toggle("aim.autoBtn", "자동 조준 버튼", "누르는 동안 가까운 적 추적, 레이저 피해 ×0.85 · <kbd>G</kbd> · 마우스 오른쪽 · 패드 ▲")}
        <h3>레이트 (ACRO 감도)</h3>
        <div class="opt"><label>프리셋</label>${this.seg("ratePreset", Object.entries(RATE_PRESETS).map(([k, v]) => [k, v.name]), settings.ratePreset, "rate")}</div>
        ${this.range("rates.rp.center", "롤·피치 중앙 감도", 30, 400, 10, "°/s")}
        ${this.range("rates.rp.max", "롤·피치 최대 각속도", 200, 1200, 10, "°/s")}
        ${this.range("rates.rp.expo", "롤·피치 엑스포", 0, 1, 0.05)}
        ${this.range("rates.yaw.center", "요 중앙 감도", 30, 400, 10, "°/s")}
        ${this.range("rates.yaw.max", "요 최대 각속도", 100, 1000, 10, "°/s")}
        ${this.range("rates.yaw.expo", "요 엑스포", 0, 1, 0.05)}
        <h3>기본 (GPS) 모드</h3>
        ${this.range("loiterSpeed", "최대 이동 속도", 4, 25, 1, "m/s")}`;
    } else if (t === "camera") {
      body = `
        <div class="opt"><label>기본 시점</label>${this.seg("camera", Object.entries(CAMERA_NAMES), settings.camera, "set")}
          <div class="hint">설정 화면에서 바꿉니다 (키보드: <kbd>C</kbd>)</div></div>
        ${this.range("camTilt", "FPV 카메라 각도", 0, 60, 1, "°", "레이싱 30~45°, 촬영 10~20° 추천")}
        ${this.range("fov", "시야각 (FOV)", 60, 130, 1, "°")}
        <div class="opt"><label>계기 표시</label><button class="ghost" data-a="tab" data-v="hud">HUD 설정 열기 →</button></div>`;
    } else if (t === "hud") {
      const h = settings.hud;
      body = `
        <div class="opt"><label>표시 수준</label>${this.seg("hud.density", HUD_DENSITY.map((k) => [k, HUD_DENSITY_NAMES[k]]), h.density, "set")}
          <div class="hint">전체 · 최소(핵심만) · 끄기. 비행 중 <kbd>H</kbd> 키</div></div>
        <div class="opt"><label>한 번에 설정</label><div class="chips">${Object.entries(HUD_PRESETS).map(([k, v]) => `<button class="chip" data-a="hudpreset" data-v="${k}">${v.name}</button>`).join("")}</div></div>
        <h3>계기별 표시</h3>
        <div class="switches">${HUD_ITEMS.map(([k, label, hint]) => this.sw(`hud.${k}`, label, hint)).join("")}</div>
        <h3>모양</h3>
        ${this.pct("hud.scale", "HUD 크기", 0.8, 1.3, 0.05)}
        <div class="opt"><label>표적 표시 크기</label>${this.seg("hud.markSize", [[1, "보통"], [1.25, "크게"], [1.5, "아주 크게"]], h.markSize || 1.25, "set")}
          <div class="hint">적 표식·꺾쇠·화면 밖 화살표·거리 숫자의 크기 (적 위치 표시 강화가 켜져 있을 때)</div></div>
        ${this.pct("hud.opacity", "HUD 불투명도", 0.3, 1, 0.05)}
        <h3>화면 효과</h3>
        ${this.pct("fx.shake", "화면 흔들림", 0, 1.5, 0.05, "충돌·피격·발사 때 흔들림 세기")}
        ${this.pct("fx.hitShake", "피격 흔들림", 0, 1, 0.05, "맞았을 때 휘청이는 세기")}
        ${this.toggle("fx.dmgFx", "손상 표시", "체력이 줄면 불꽃·연기, 화면 가장자리가 붉어짐")}
        ${this.pct("fx.flash", "색 번쩍임", 0, 1, 0.05, "피격·명중·부스트 때 색 효과 세기")}
        ${this.toggle("fx.rumble", "진동", "게임패드·휴대폰 진동")}
        ${this.toggle("fx.cockpit", "조종석 효과", "1인칭 캐노피 틀·반사·속도선 등")}
        ${this.toggle("perfHud", "성능 표시", "FPS·프레임 시간 표시 (F3)")}
        ${this.toggle("fx.fleet", "대규모 전투 함대", "대규모 전투의 하늘 함대 (느리면 끄기)")}
        ${this.toggle("fx.reduceMotion", "움직임 줄이기", "슬로모션·카메라 회전·흔들림 줄임 (멀미 시)")}`;
    } else if (t === "pilot") {
      body = this._plBody();
    } else if (t === "input") {
      const inp = this.game.input, info = inp.padInfo, custom = settings.gamepad.layout === "custom";
      const ax = custom || !info ? settings.gamepad.axes : info.axes;
      const n = Math.max(4, inp.padAxes.length);
      const row = (k, label) => `<div class="opt"><label>${label}</label>
        <select data-set="gamepad.axes.${k}.i" ${custom ? "" : "disabled"}>${Array.from({ length: n }, (_, i) => `<option value="${i}" ${ax[k].i === i ? "selected" : ""}>축 ${i}</option>`).join("")}</select>
        <label style="min-width:0;font-weight:500"><input type="checkbox" data-set="gamepad.axes.${k}.inv" ${ax[k].inv ? "checked" : ""} ${custom ? "" : "disabled"}> 반전</label></div>`;
      const G = info ? info.glyphs : null;
      body = `
        <h3 style="margin-top:0">게임패드 / RC 조종기 (USB·블루투스)</h3>
        <div id="padlive" class="panel" style="padding:12px 14px"></div>
        <div class="opt"><label>캘리브레이션</label><button class="primary" data-a="calib" ${info ? "" : "disabled"}>🎯 조종기 캘리브레이션</button>${settings.gamepad.calib && info && settings.gamepad.calib.id === info.id ? ` <button data-a="calibreset">초기화</button>` : ""}
          <div class="hint">스틱 중앙·끝 값을 직접 맞춥니다.${settings.gamepad.calib && info && settings.gamepad.calib.id === info.id ? " <b>지금 이 조종기의 캘리브레이션이 적용되어 있습니다.</b>" : ""}</div></div>
        <div id="calibwiz"></div>
        <div class="opt"><label>축 배치</label>${this.seg("gamepad.layout", [["auto", "자동 (종류별)"], ["custom", "직접 지정"]], settings.gamepad.layout, "set")}
          <div class="hint">축이 엉뚱하면 ‘직접 지정’으로 바꾸세요.</div></div>
        <p class="muted" style="font-size:13px">${custom ? "반응하는 축 번호와 반전을 지정하세요." : "자동 배치 사용 중"}</p>
        ${row("lx", "왼쪽 스틱 가로")}${row("ly", "왼쪽 스틱 세로")}${row("rx", "오른쪽 스틱 가로")}${row("ry", "오른쪽 스틱 세로")}
        ${this.range("gamepad.deadzone", "데드존", 0, 0.3, 0.01)}
        <h3>진동</h3>
        ${this.toggle("fx.rumble", "진동", "명중·피격·폭발 등에서 진동")}
        ${this.range("fx.rumbleK", "진동 세기", 0, 1.5, 0.05)}
        ${this.toggle("fx.rumbleEngine", "엔진 진동", "비행 중 엔진 떨림 (게임패드)")}
        <div class="opt"><label>진동 테스트</label><button data-a="rumbletest" ${info ? "" : "disabled"}>📳 진동 시험</button>
          <div class="hint">${info ? (inp.canRumble() ? "진동을 지원합니다." : "이 조종기는 진동을 지원하지 않습니다.") : "연결된 게임패드가 없습니다."}</div></div>
        ${G ? `<h3>버튼 (${esc(info.name)})</h3>
          <div class="hint" style="margin:-4px 0 8px">‘변경’ 후 버튼을 누르세요 (Esc 취소)</div>
          <table class="keys btnmap">${PAD_ACTS.map(([k, label]) => `<tr><td>${kb(G[k] || "—")}</td><td>${label}</td><td><button data-a="rebind" data-v="${k}" class="${this._rebind === k ? "on" : ""}">${this._rebind === k ? "버튼을 누르세요…" : "변경"}</button></td></tr>`).join("")}
          <tr><td>${info.type === "rc" ? "오른쪽 스틱" : "십자키 / 왼쪽 스틱"} · ${kb(G.ok)} ${kb(G.back)}</td><td>메뉴 이동 · 확인 · 뒤로</td><td></td></tr></table>
          ${(settings.gamepad.btn || {})[info.id] ? `<button data-a="rebindreset">버튼 기본값으로</button>` : ""}` : ""}
        <h3>터치</h3>
        <div class="opt"><label>화면 가상 스틱</label>${this.seg("touchSticks", [["auto", "자동"], ["on", "항상"], ["off", "끄기"]], settings.touchSticks, "set")}<div class="hint">자동: 패드 연결 시 숨김</div></div>
        <div class="opt"><label>버튼 위치</label><button data-a="touchposreset" ${Object.keys(settings.touchPos || {}).length ? "" : "disabled"}>버튼 위치 초기화</button><div class="hint">길게 눌러 옮기기</div></div>`;
    } else {
      body = `
        <div class="opt"><label>그래픽</label>${this.seg("quality", ["auto", "low", "med", "high"].map((k) => [k, QUALITY_NAMES[k]]), settings.quality, "set")}
          <div class="hint">자동은 프레임에 맞춰 조절합니다. 다음 비행부터 적용.${this._qnow()}</div></div>
        <div class="opt"><label>그래픽 스타일</label>${this.seg("gfxStyle", [["basic", "기본"], ["hd", "실사"]], settings.gfxStyle, "set")}
          <div class="hint">${this._hdHint()}</div></div>
        <h3>소리</h3>
        ${this.toggle("mute", "음소거", "모든 소리 끄기")}
        ${this.pct("musicVolume", "음악", 0, 1, 0.05, "메뉴·비행·장면 곡")}
        ${this.pct("volume", "효과음", 0, 1, 0.05, "비행·전투·메뉴 효과음")}
        ${this.pct("voiceVolume", "대사", 0, 1, 0.05, "대화 넘김 소리")}
        ${this._diff()}
        <div class="opt"><label>초기화</label><button class="ghost" data-a="reset">설정을 기본값으로</button></div>`;
    }
    return `<div class="screen dim"><div class="wrap">
      <div class="head"><button class="back" data-a="back">← 뒤로</button><h2>⚙ 설정</h2></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="${t === k ? "on" : ""}" data-a="tab" data-v="${k}">${l}</button>`).join("")}</div>
      <div class="panel">${body}</div>
    </div></div>`;
  }
  _hdHint() {
    if (settings.gfxStyle !== "hd") return "실사: 내 드론·함대전 우주·도시 하늘이 사진 같은 그림으로 바뀝니다. 다음 비행부터 적용.";
    const s = HD.state, note = s === "loading" ? " 에셋을 받는 중이에요." : s === "fail" ? " 에셋을 받지 못해 기본으로 보여요." : "";
    return `기기에 따라 느려질 수 있어요. 버벅이면 기본으로 돌아오세요.${note}`;
  }
  _qnow() {
    const q = this.game.qinfo ? this.game.qinfo() : null;
    if (!q || settings.quality !== "auto") return "";
    return ` <span class="qnow">지금: ${QUALITY_NAMES[q.tier]} · 해상도 ${q.scale}%</span>`;
  }
  a_tab(v) { this.tab = v; this.show("settings"); }
  // ── 설정 > 파일럿 > 등록/변경: 이름·코드로 다른 기기에서도 이어 하기 (공유 DB 가 있을 때만, garage.js 파일럿 이름·코드) ──
  _plBody() {
    const st = this._pl || (this._pl = { name: "", code: "", nc: "", msg: "", bad: false, busy: false }), a = GP.pilotAcct(), x = GP.pilotXp();
    if (this._plDb === undefined) { this._plDb = null; GP.pilotDb().then((db) => { this._plDb = !!db; if (this.screen === "settings" && this.tab === "pilot") { this._plRead(); this.redraw(); } }); }
    const off = this._plDb !== true || st.busy ? "disabled" : "";
    const line = a ? `연결됨 · ${esc(a.name)}` : this._plDb === true ? "이 기기에만 저장 중" : this._plDb === false ? "이 기기에만 저장됩니다 (온라인 저장소 없음)" : "확인하는 중";
    const fld = (id, label, val, ph, type = "text") => `<div class="opt"><label>${label}</label><input id="${id}" type="${type}" value="${esc(val)}" placeholder="${ph}" maxlength="12" autocomplete="off" autocapitalize="off" spellcheck="false" style="flex:1;min-width:140px;max-width:260px"></div>`;
    return `<div class="opt"><label>파일럿</label><b>Lv.${x.lv}</b><span class="muted">${line}</span></div>
      ${fld("pl-name", a ? "이름" : "이름", a && !st.name ? a.name : st.name, "2~12자")}
      ${fld("pl-code", a ? "현재 코드" : "코드", st.code, "영문·숫자 4~12자", "password")}
      ${a ? fld("pl-nc", "새 코드", st.nc, "바꿀 때만", "password") : ""}
      <div class="opt"><label></label>${a ? `<button class="primary" style="min-height:44px;min-width:64px" data-a="plchange" ${off}>변경 저장</button><button class="ghost" style="min-height:44px;min-width:64px" data-a="pllogout">로그아웃</button>` : `<button class="primary" style="min-height:44px;min-width:64px" data-a="plreg" ${off}>등록</button><button class="ghost" style="min-height:44px;min-width:64px" data-a="pllogin" ${off}>로그인</button>`}
        <div class="hint" role="status" style="${st.bad ? "color:#ff9a8a" : ""}">${esc(st.msg || (a ? "다른 기기에서는 같은 이름과 코드로 로그인하세요." : "이름은 한 사람만 쓸 수 있습니다. 코드는 서버에 암호화해 올립니다."))}</div></div>`;
  }
  _plRead() { const g = (id) => { const e = this.root.querySelector("#" + id); return e ? e.value : null; }, st = this._pl || (this._pl = {}); for (const [k, id] of [["name", "pl-name"], ["code", "pl-code"], ["nc", "pl-nc"]]) { const v = g(id); if (v !== null) st[k] = v; } return st; }
  async _plRun(fn) {
    const st = this._plRead(); st.busy = true; st.msg = "처리 중"; st.bad = false; this.redraw();
    let r; try { r = await fn(st); } catch (_) { r = { ok: false, msg: "연결하지 못했습니다" }; }
    st.busy = false; st.msg = r.msg; st.bad = !r.ok; if (r.ok) { st.code = ""; st.nc = ""; st.name = ""; }
    if (this.screen === "settings" && this.tab === "pilot") this.redraw();
  }
  a_plreg() { return this._plRun((st) => GP.pilotRegister(st.name, st.code)); }
  a_pllogin() { return this._plRun((st) => GP.pilotLogin(st.name, st.code)); }
  a_plchange() { return this._plRun((st) => GP.pilotChange(st.name, st.code, st.nc)); }
  a_pllogout() { return this._plRun(async () => GP.pilotLogout()); }
  a_tutreplay() { this.tut.replay(); }
  a_flip(v, el) {
    const path = el.dataset.k;
    setPath(settings, path, !getPath(settings, path));
    save();
    this.redraw();
  }
  a_hudpreset(v) { applyHudPreset(v); this.redraw(); }
  a_hud() { this.tab = "hud"; this.show("settings"); }
  a_rate(v) {
    settings.ratePreset = v;
    settings.rates = structuredClone(RATE_PRESETS[v]);
    save(); this.redraw();
  }
  a_touchposreset() { import("./touchlayout.js").then((T) => { T.resetTouchPos(); this.redraw(); }); }
  a_reset() { resetSettings(); import("./touchlayout.js").then((T) => T.applyTouchPos()); this.game.sound.applyVolumes(); this.game.music.setVolume(); this.game.applyQuality(); this.redraw(); }

  // ── 조작법 ──
  s_help() {
    const m = STICK_MODES[settings.stickMode];
    const ch = { throttle: "스로틀(상승/하강)", yaw: "요(좌우 회전)", pitch: "피치(전진/후진)", roll: "롤(좌우 이동)" };
    return `<div class="screen dim"><div class="wrap">
      <div class="head"><button class="back" data-a="back">← 뒤로</button><h2>🎮 조작법</h2><button class="ghost" data-a="tutreplay" style="margin-left:auto">📘 안내 다시 보기</button></div>
      <div class="panel">${this.game.touchWanted() ? `<table class="keys">${[["왼쪽 스틱", `위아래 <b>${ch[m.ly]}</b> · 좌우 <b>${ch[m.lx]}</b>`], ["오른쪽 스틱", `위아래 <b>${ch[m.ry]}</b> · 좌우 <b>${ch[m.rx]}</b>`], ["레이저 · 미사일", "적을 조준점에 두면 저절로 나간다"], ["◎ 스킬", "테두리가 켜지면 쓸 수 있다"], ["≫ 회피", "두 번까지 이어서 쓴다. 잠깐 무적"], ["아래 양쪽 둥근 칸", "주운 아이템. 누르면 쓴다"], ["버튼 옮기기", "버튼을 길게 누른 채 끌어다 놓는다"], ["리셋", "마지막 지점에서 다시"]].map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join("")}</table><p class="muted">키보드를 연결했다면</p>` : ""}<table class="keys">
        <tr><td><kbd>W</kbd> <kbd>S</kbd></td><td>왼쪽 스틱 세로 — <b>${ch[m.ly]}</b> <span class="muted">(MODE ${settings.stickMode})</span></td></tr>
        <tr><td><kbd>A</kbd> <kbd>D</kbd></td><td>왼쪽 스틱 가로 — <b>${ch[m.lx]}</b></td></tr>
        <tr><td><kbd>↑</kbd> <kbd>↓</kbd></td><td>오른쪽 스틱 세로 — <b>${ch[m.ry]}</b></td></tr>
        <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>오른쪽 스틱 가로 — <b>${ch[m.rx]}</b></td></tr>
        <tr><td><kbd>Shift</kbd></td><td>누르는 동안 스틱을 절반만 (정밀 조종)</td></tr>
        <tr><td><kbd>1</kbd> <kbd>2</kbd> / <kbd>M</kbd></td><td>비행 모드: 아크로 · 기본(GPS) (<kbd>M</kbd> 은 번갈아 전환)</td></tr>
        <tr><td><kbd>C</kbd></td><td>시점 전환: 1인칭(FPV) ↔ 3인칭(추적)</td></tr>
        <tr><td><kbd>X</kbd></td><td>스킬 발동 (전투 · 게이지가 차면)</td></tr>
        <tr><td><kbd>V</kbd></td><td>고속 회피 (전투 · 2회 충전, 6초마다 1회 회복 · 잠깐 무적, 노리던 미사일 유도 끊기)</td></tr>
        <tr><td><kbd>R</kbd></td><td>마지막 체크포인트에서 다시 시작 / 뒤집힌 기체 세우기</td></tr>
        <tr><td><kbd>Space</kbd></td><td>레이저 발사 (전투 모드)</td></tr>
        <tr><td><kbd>G</kbd> · 마우스 오른쪽</td><td>자동 조준 (누르는 동안 조준선 근처 적 추적 · 피해 ×0.85)</td></tr>
        <tr><td><kbd>F</kbd></td><td>미사일 발사 — 적을 조준선 근처에 두면 자동 락온</td></tr>
        <tr><td><kbd>E</kbd></td><td>보관 중인 아이템 사용 (실드·부스트·과충전·EMP)</td></tr>
        <tr><td><kbd>Q</kbd></td><td>쓸 아이템 바꾸기 (최대 2개 보관, 가득 차면 더 집을 수 없음)</td></tr>
        <tr><td><kbd>Tab</kbd></td><td>점수판 보기 (전투 모드)</td></tr>
        <tr><td><kbd>H</kbd></td><td>HUD 표시 수준 전환: 전체 → 최소 → 끄기 <span class="muted">(계기별 표시는 설정 &gt; HUD·효과)</span></td></tr>
        <tr><td><kbd>Esc</kbd> / <kbd>P</kbd></td><td>일시정지</td></tr>
      </table>
      <p class="muted" style="font-size:13px;line-height:1.6">
        ${this._padHelp()}<br>
        <b>RC 조종기</b>: USB 조이스틱 모드로 연결 → 설정 &gt; 입력장치에서 축을 지정하고, 스로틀이 고정식이면 “스로틀 중앙 = 호버”를 끄세요.<br>
        <b>모바일</b>: 화면 왼쪽/오른쪽을 누르면 가상 스틱이 나타납니다. 계기 표시·시점·비행 모드는 설정에서 바꿉니다.<br>
        <b>게이트 안내</b>: 레이싱에서는 내 기체 아래에서 다음 지점까지 화살표가 이어집니다. 게이트가 화면 밖이면 중앙의 큰 화살표가 방향과 거리를 알려 줍니다.<br>
        <b>처음이라면</b>: 기본(GPS) 모드 + 3인칭 시점으로 시작해 보세요. 익숙해지면 ACRO + 1인칭이 가장 자유롭습니다.</p></div>
    </div></div>`;
  }

  // 조작법의 게임패드 줄: 연결된 패드 종류의 버튼 글자로 (없으면 Xbox 기준 + 다른 패드 안내)
  _padHelp() {
    const info = this.game.input.padInfo;
    const G = info ? info.glyphs : glyphsFor("xbox");
    const name = info ? info.name : "게임패드";
    if (info && info.type === "rc") return `<b>${name}</b>: 스틱은 실제 조종처럼 쓰고, 스위치 ${kb(G.fire)} 레이저 · ${kb(G.missile)} 미사일 · ${kb(G.skill)} 스킬 · ${kb(G.dodge)} 회피 · ${kb(G.reset)} 리셋 · ${kb(G.camera)} 시점. 메뉴는 오른쪽 스틱으로 이동, ${kb(G.ok)} 확인 · ${kb(G.back)} 뒤로.`;
    return `<b>${name}</b>: 스틱 2개 = 좌/우 스틱, ${kb(G.fire)} 레이저, ${kb(G.missile)} 미사일, ${kb(G.skill)} 스킬, ${kb(G.dodge)} 고속 회피, ${kb(G.item)} 아이템 사용, 십자키 좌·우 아이템 교체, ${kb(G.reset)} 리셋, ${kb(G.camera)} 시점, ${kb(G.modeNext)} 비행 모드, ${kb(G.pause)} 일시정지. 메뉴는 십자키·스틱으로 이동하고 ${kb(G.ok)} 확인 · ${kb(G.back)} 뒤로.${info ? "" : " PlayStation·Switch Pro 컨트롤러를 연결하면 그 버튼 글자로 바뀝니다."}`;
  }

  // ── 일시정지 ──
  s_pause() {
    const s = this.game.session;
    return `<div class="screen center"><div class="box">
      <h2>일시정지</h2><div class="sub">${esc(s ? s.mode.title : "")}</div>
      <div class="opt" style="justify-content:center">${this.seg("flightMode", FLIGHT_MODES.map((m) => [m, FLIGHT_MODE_INFO[m].label]), s ? s.player.flightMode : settings.flightMode, "pfm")}</div>
      <div class="opt" style="justify-content:center">${this.seg("camera", Object.entries(CAMERA_NAMES), s ? s.player.camMode : settings.camera, "pcam")}</div>
      <div class="opt" style="justify-content:center">${this.seg("stickMode", [[1, "MODE 1"], [2, "MODE 2"], [3, "MODE 3"], [4, "MODE 4"]], settings.stickMode, "set")}</div>
      <div class="opt" style="justify-content:center"><span class="lbl">HUD</span>${this.seg("hud.density", HUD_DENSITY.map((k) => [k, HUD_DENSITY_NAMES[k]]), settings.hud.density, "set")}</div>
      <div class="list">
        <button class="primary" data-a="resume">계속하기</button>
        ${s && s.cfg.mode === "fleetwar" ? `<button data-a="go" data-v="fwmap">전장 지도</button>` : ""}
        ${s && s.mode.demoKey ? `<button data-a="replay">🎬 시범 다시 보기</button>` : ""}
        ${s && s.cfg.pvp ? "" : `<button data-a="restart">다시 시작</button>`}
        <button data-a="hud">HUD·효과 설정</button>
        <button data-a="go" data-v="settings">설정</button>
        <button data-a="go" data-v="help">조작법</button>
        <button data-a="quit">${s && s.cfg.pvp ? "경기 나가기" : "메인 메뉴로"}</button>
      </div>${s && s.cfg.net ? `<p class="muted" style="font-size:12px">온라인 경기는 멈추지 않습니다 — 기체는 제자리 비행 중</p>` : ""}</div></div>`;
  }
  a_pfm(v) { const s = this.game.session; if (s) s.player.setFlightMode(v); this.redraw(); }
  a_pcam(v) { const s = this.game.session; if (s) { s.player.camMode = v; s.player.camInit = false; } settings.camera = v; save(); this.redraw(); }
  a_resume() { this.game.resume(); }
  a_replay() { const m = this.game.session && this.game.session.mode; this.game.resume(); if (m && m.startDemo) m.startDemo(); }
  a_restart() { this.game.restart(); }
  a_quit() { this.game.quit(); }

  // ── 결과 ──
  s_result(r) {
    const stats = (r.lines || []).map((l) => `<div class="stat"><span>${esc(l.label)}</span><b>${esc(l.value)}</b></div>`).join("");
    const board = r.board ? `<table class="score"><tr><th>이름</th>${r.board.cols.map((c) => `<th>${c}</th>`).join("")}</tr>${r.board.rows.map((row) =>
      `<tr class="${row.me ? "me" : ""}"><td>${esc(row.name)}</td>${row.vals.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</table>` : "";
    return `<div class="screen center"><div class="box">
      ${r.record ? `<div class="rec">★ 최고 기록 갱신</div>` : ""}
      <h2>${esc(r.title)}</h2>
      ${r.sub ? `<div class="sub">${esc(r.sub)}</div>` : ""}
      ${r.stars !== undefined ? `<div class="bigstars">${starStr(r.stars)}</div>` : ""}
      ${stats}${board}
      ${r.story ? `<div class="sres ${r.story.passed ? "ok" : "no"}"><b>${r.story.passed ? (r.story.done ? "스토리 완결!" : r.story.bond ? `인연 · ${esc(r.story.bond.who)} 임무 성공` : "단계 통과") : "단계 실패"}</b><span>${r.story.obj ? `목표 ${r.story.obj.got}/${r.story.obj.res.length} 달성 (필요 ${r.story.obj.need})` : ""}</span></div>${r.story.obj ? `<ul class="objr">${r.story.obj.res.map((x) => `<li class="${x.ok ? "ok" : "no"}">${x.ok ? "✔" : "✖"} ${x.o.req ? "★ " : ""}${esc(x.o.text)}</li>`).join("")}</ul>` : ""}${r.story.after && !r.story.post ? `<p class="safter">${esc(r.story.after)}</p>` : ""}` : ""}
      ${r.reward ? rewardCards(r.reward, this.game.thumbs, !!(settings.fx && settings.fx.reduceMotion)) : ""}
      ${r.training ? `<div class="sres ${r.training.passed ? "ok" : "no"}"><b>${r.training.passed ? (r.training.done ? "전 과정 수료!" : "과목 통과") : "과목 실패"}</b><span>${esc(r.training.lesson.name)}</span></div>` : ""}
      ${r.pvp ? `<div class="list">${r.pvp.auto ? `<button class="primary" data-a="pvrequeue">다시 매칭</button>` : `<button class="primary" data-a="pvlobby">대기실로</button>`}<button data-a="pvexit">PVP 메뉴로</button></div>` : `<div class="list">
        ${r.training && r.training.next ? `<button class="primary" data-a="nextlesson" data-v="${r.training.next.id}">다음 과목: ${esc(r.training.next.name)} →</button>` : ""}
        ${(this._lastStrike = r.strike || null, "")}${r.strike && r.strike.next ? `<button class="primary" data-a="nextop" data-v="${r.strike.next}">다음: ${this._msLabel(r.strike.next)} →</button>` : ""}${r.strike && r.strike.cont ? `<button class="primary" data-a="${r.strike.cont === "over" ? "strikenew" : "strikecont"}">${r.strike.cont === "cont" ? "이어하기 (1회)" : r.strike.cont === "over" ? "미션 1부터" : "다시 하기"}</button>` : ""}
        ${r.story && r.story.post ? `<button class="primary" data-a="storypost" data-v="${r.story.stage.id}">이야기 계속 →</button>` : ""}
        ${r.story && r.story.next && !r.story.post ? `<button class="primary" data-a="nextstage" data-v="${r.story.next.id}">다음 단계: ${esc(r.story.next.title)} →</button>` : ""}
        ${r.strike && r.strike.run ? "" : `<button class="${(r.story && (r.story.next || r.story.post)) || (r.training && r.training.next) || (r.strike && r.strike.next) ? "" : "primary"}" data-a="restart">${(r.story && !r.story.passed) || (r.training && !r.training.passed) ? "다시 도전" : "다시 하기"}</button>`}
        ${r.story ? `<button class="${r.story.choose && !r.story.post ? "primary" : ""}" data-a="tostory">${r.story.choose && !r.story.post ? "다음 장: 작전 선택 →" : r.story.bond ? "인연 목록으로" : "단계 목록으로"}</button>` : ""}
        ${r.training ? `<button data-a="totraining">과목 목록으로</button>` : ""}
        <button data-a="quit">메인 메뉴로</button>
      </div>`}</div></div>`;
  }
  // 보상 파츠 다시뽑기: 그 카드만 부드럽게 바뀐다 (페이드, 번쩍임 없음)
  a_rrpart(v) {
    const r = GP.rerollPart(v | 0);
    const box = this.root.querySelector(".rwbox"), rw = this.data && this.data.reward;
    if (!r || !box || !rw) return;
    const row = box.querySelector(".rwrow"), x = row ? row.scrollLeft : 0;
    box.outerHTML = rewardCards(rw, this.game.thumbs, true, settings.fx && settings.fx.reduceMotion ? -1 : r.i);
    const nr = this.root.querySelector(".rwrow"); if (nr) nr.scrollLeft = x;
  }
  // 돌파 작전 승리 → 같은 맵의 다음 작전으로 바로 (협동은 협동 방으로)
  a_nextop(v) {
    const n = Math.max(1, Math.min(STRIKE_N, v | 0)), last = this.game.lastCfg || {};
    if (last.run && last.camp) return this._strikeGo(last.camp, last.coop, last.tier);   // 캠페인 진행: 저장된 다음 미션으로 (같은 난이도)
    const carry = this._lastStrike && this._lastStrike.carry && this._lastStrike.carry.op === n ? this._lastStrike.carry : null;   // 시험·개발용 (op 지정 출격)
    this.game.startSession({ ...last, op: n, difficulty: STRIKE_DIFF[n - 1], dda: false, carry });
  }
  a_nextlesson(v) {
    const l = TR.LESSONS.find((x) => x.id === v);
    if (!l) return;
    this.sel.course = l.course; this.sel.lesson = l.id; this._persist();
    this.game.startSession(TR.lessonConfig(l));
  }
  a_totraining() {
    const cur = TR.LESSONS.find((x) => x.id === (this.game.lastCfg || {}).training), nx = cur && TR.LESSONS[cur.index + 1];
    const to = nx && TR.unlocked(nx) ? nx : cur;
    if (to) { this.sel.course = to.course; this.sel.lesson = to.id; }
    this.sel.mode = "training"; this._persist();
    this.game.quit(); this.show("setup");
  }
  a_nextstage(v) {
    const st = story().flat.find((x) => x.id === v);
    if (!st) return;
    this._storyGo(st);
  }
  // 스토리 단계 출격: 처음이면 출격 전 장면부터
  _storyGo(st, force = false) {
    this._stDetail = true;   // 돌아오면 그 장 안쪽(단계·브리핑)으로
    this.sel.mode = "challenge"; this.sel.chapter = st.chapter.id; this.sel.route = st.route ? st.route.id : null; this.sel.stage = st.id; this._persist();
    const go = () => this.game.startSession(stageConfig(st, usesTeam(st) ? this.sel.team ?? st.o.team ?? 0 : 0));
    const pre = SY.preScene(st);
    if (pre && (force || !SY.sceneSeen(st))) {
      if (this.game.session) { this.game.session.dispose(); this.game.session = null; this.game.state = "menu"; }
      this.hide();
      this.vn.play(pre, { key: `${st.id}:pre`, title: st.title, sub: `CHAPTER ${st.chapter.no}${st.route ? st.route.id.toUpperCase() : ""}-${st.no} · ${st.chapter.title}`, me: st.chapter.hidden === 1 ? "EIA" : "나", onDone: () => { SY.markSeen(st); go(); } });
    } else go();
  }
  // 출격 전 장면 다시 보기 (출격하지 않음)
  a_scene() {
    const st = story().flat.find((x) => x.id === this.sel.stage), pre = st && SY.preScene(st);
    if (!pre) return;
    this.vn.play(pre, { key: `${st.id}:pre`, title: st.title, sub: `CHAPTER ${st.chapter.no} · 다시 보기`, me: st.chapter.hidden === 1 ? "EIA" : "나", onDone: () => { SY.markSeen(st); this.redraw(); } });
  }
  // 통과 후 장면 → (다음 단계가 이어지면) 그 단계의 출격 전 장면 → 출격
  a_storypost(v) {
    if (String(v).startsWith("b-")) return this._bondPost(v);   // 인연 임무
    const st = story().flat.find((x) => x.id === v), post = st && SY.postScene(st);
    if (!post) return;
    this.game.quit();
    this.hide();
    const finale = st.id === BD.FINALE;
    if (finale) { records.hsendnow = BD.endingOf(); save(); }   // 결말은 마지막 장면을 틀기 직전의 관계·선택으로 정한다
    this.vn.play(post, { key: `${st.id}:post`, title: st.title, sub: `CHAPTER ${st.chapter.no} · 임무 이후`, me: st.chapter.hidden === 1 ? "EIA" : "나", onDone: () => finale ? this._endCard(records.hsendnow, after) : after() });
    const after = () => {
      const nx = SY.nextOf(st) || SY.current();
      if (nx && nx.chapter.hidden && nx.chapter.hidden !== st.chapter.hidden) {   // 이야기 완결 → 다음 히든 스토리 해금 안내
        this.sel.mode = "challenge"; this.sel.chapter = nx.chapter.id; this.sel.route = null; this.sel.stage = nx.id; this._persist();
        const msg = nx.chapter.hidden === 2
          ? ["@bg black", "@sfx warn", "|에이아는 끝까지 혼자 알고 있었다.", "|별의 저편에서, 무엇이 오고 있는지.", "@shake", "@flash", "|— 히든 스토리 2 「별의 저편」이 열렸습니다 —"]
          : ["@bg black", "@sfx bigkill", "|휴마 연합의 이야기는 여기서 끝났다.", "|그러나 모든 것이 시작된 이야기는, 아직 아무도 모른다.", "@flash", "|— 히든 스토리 「에이아 연대기」가 열렸습니다 —"];
        return this.vn.play(msg, { title: nx.chapter.hidden === 2 ? "HIDDEN STORY 2" : "HIDDEN STORY", sub: "UNLOCKED", onDone: () => this.show("setup") });
      }
      if (nx && unlocked(nx) && !SY.cleared(nx)) return this._storyGo(nx);
      if (nx) { this.sel.chapter = nx.chapter.id; this.sel.route = nx.route ? nx.route.id : null; this.sel.stage = nx.id; }
      this.sel.mode = "challenge"; this._persist(); this.show("setup");
    };
  }
  a_tostory() {
    const bep = BD.epById((this.game.lastCfg || {}).bond || "");
    if (bep) { Object.assign(this.sel, { mode: "challenge", stab: "bond", bwho: bep.who, bep: bep.id }); this._persist(); this.game.quit(); return this.show("setup"); }
    this.sel.stab = "main"; this._stDetail = true;
    const cur = story().flat.find((x) => x.id === (this.game.lastCfg || {}).story), nx = (cur && SY.cleared(cur) && SY.current()) || cur;
    if (nx) { this.sel.chapter = nx.chapter.id; this.sel.route = nx.route ? nx.route.id : null; this.sel.stage = nx.id; }
    this.sel.mode = "challenge"; this._persist();
    this.game.quit(); this.show("setup");
  }
}

Object.assign(UI.prototype, PvpUI);   // PVP 메뉴 화면 (pvpui.js)
installHangar(UI);
installFleetWar(UI);
installCtf(UI);

// ── 돌파 작전 작전 지역 지형 홀로그램 (data/strike-terrain.json 은 tools/dev/gen-terrain.cjs 로 만든다) ──
const RGN = (() => {
// 돌파 작전 · 함대전 메뉴: 작전 지역 지형 홀로그램 — 미리 뽑아 둔 높이 격자(data/strike-terrain.json, tools/dev/gen-terrain.cjs)를 면으로 칠해 지도처럼 보여 준다
//  깜빡임·번쩍임 없음 (천천히 좌우로 흔들릴 뿐). 번호 = 스테이지 진행 순서 (진영 작전은 순서가 고정), ★ = 최종전 (적 본진 성문)
let _data = null, _p = null;
function loadTerrain() {
  if (_data) return Promise.resolve(_data);
  return _p || (_p = fetch("data/strike-terrain.json").then((r) => r.json()).then((d) => (_data = d)).catch(() => (_data = {})));
}
function grid(r) {
  if (r._q) return r._q;
  const b = atob(r.h), q = new Float32Array(b.length);
  for (let i = 0; i < q.length; i++) q[i] = b.charCodeAt(i) / 255;
  r._n = Math.round(Math.sqrt(q.length));
  return (r._q = q);
}

// 캔버스 하나에 그린다. 캔버스가 화면에서 사라지면 스스로 멈춘다
function mountRegionHolo(canvas, id, opKey = "") {
  loadTerrain().then((d) => {
    const r = d[id];
    const hide = () => { const o = canvas.closest(".rgnbox") || canvas.closest(".opt"); if (o) o.style.display = "none"; };
    if (!r) { hide(); return; }
    // 입체 지형 (menu3d.js mountTerra). WebGL 을 못 쓰면 아래 평면 그림으로
    if (canvas.dataset.tint) {
      const box = canvas.closest(".rgnbox"), op = d._ops && d._ops[opKey], pins = op && op.m === id ? op.o.map((nm, i) => { const z = r.z.find((e) => e[0] === nm); return z && { n: i + 1, nm, x: z[1], z: z[2] }; }).filter(Boolean) : [], q0 = grid(r);
      import("./menu3d.js").then((M) => M.mountTerra(canvas, { q: q0, N: r._n, S: r.s, pins, fin: op && op.m === id ? op.g : null, tint: +canvas.dataset.tint, boss: opKey.split(":"), map: id, labels: box && box.querySelector(".rgntags") })).then((ok) => { if (!ok) flat(d, r, hide); }).catch((e) => { console.warn("입체 지형", e); });
      return;
    }
    flat(d, r, hide);
  });
  const flat = (d, r, hide) => {
    { const bw = canvas.clientWidth || 800, bh = canvas.clientHeight || 190, k = Math.min(1.5, 1100 / bw); canvas.width = Math.round(bw * k); canvas.height = Math.round(bh * k); }
    const q = grid(r), N = r._n, S = r.s, g = canvas.getContext("2d"), t0 = performance.now();
    if (!g) { hide(); return; }
    // 진행 순서: 구역 이름 → 번호
    const op = opKey && d._ops ? d._ops[opKey] : null, order = op && op.m === id ? op.o : [];
    const num = new Map(order.map((n, i) => [n, i + 1]));
    const hAt = (x, z) => { const gi = Math.max(0, Math.min(N - 1, Math.round((x / S + 1) / 2 * (N - 1)))), gj = Math.max(0, Math.min(N - 1, Math.round((z / S + 1) / 2 * (N - 1)))); return q[gj * N + gi]; };
    const px = new Float32Array(N * N), py = new Float32Array(N * N), tmp = [0, 0];
    let last = 0;
    const frame = (now) => {
      if (!canvas.isConnected) return;
      requestAnimationFrame(frame);
      if (now - last < 50) return;
      last = now;
      const dpr = canvas.width / (canvas.clientWidth || canvas.width), W = canvas.width, H = canvas.height;
      g.clearRect(0, 0, W, H);
      const yaw = 0.62 + 0.3 * Math.sin((now - t0) / 1000 * 0.35), cy = Math.cos(yaw), sy = Math.sin(yaw), pit = 0.86, cp = Math.cos(pit), sp = Math.sin(pit);
      const sc = Math.min(W / (S * 2.8), H / (S * 2.3)), vex = S * 0.24, cx = W * 0.66, cyy = H * 0.5;
      const proj = (x, y, z, o) => { const xr = x * cy - z * sy, zr = x * sy + z * cy; o[0] = cx + xr * sc; o[1] = cyy + (zr * sp - y * cp) * sc; };
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        proj((i / (N - 1) * 2 - 1) * S, q[j * N + i] * vex, (j / (N - 1) * 2 - 1) * S, tmp); px[j * N + i] = tmp[0]; py[j * N + i] = tmp[1];
      }
      // 지형 면: 먼 곳부터 칠한다. 높이로 색을, 경사로 음영을, 먼 곳은 안개처럼 어둡게
      g.lineWidth = 0.6; g.lineJoin = "round";
      for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
        const a = j * N + i, b = a + 1, c = a + N + 1, e = a + N, h = (q[a] + q[b] + q[c] + q[e]) / 4;
        const dx = (q[b] + q[c] - q[a] - q[e]) * 0.5, dz = (q[e] + q[c] - q[a] - q[b]) * 0.5;
        const lt = Math.max(0.5, Math.min(1.55, 0.92 - dx * 6 - dz * 4.2)), fog = 0.62 + 0.38 * (j + i) / (2 * N);
        const hh = Math.sqrt(h), R = (30 + hh * 120) * lt * fog, G = (92 + hh * 135) * lt * fog, B = (122 + hh * 100) * lt * (0.8 + 0.2 * fog);
        g.fillStyle = g.strokeStyle = `rgb(${Math.min(255, R) | 0},${Math.min(255, G) | 0},${Math.min(255, B) | 0})`;
        g.beginPath(); g.moveTo(px[a], py[a]); g.lineTo(px[b], py[b]); g.lineTo(px[c], py[c]); g.lineTo(px[e], py[e]); g.closePath(); g.fill(); g.stroke();
      }
      // 앞쪽 두 옆면 (지형 단면 — 입체 덩어리처럼)
      const base = -S * 0.12;
      for (let side = 0; side < 2; side++) for (let t = 0; t < N - 1; t++) {
        const k0 = side ? (N - 1) * N + t : t * N + (N - 1), k1 = side ? k0 + 1 : k0 + N;
        const xz = (k) => [((k % N) / (N - 1) * 2 - 1) * S, (Math.floor(k / N) / (N - 1) * 2 - 1) * S];
        const [x0, z0] = xz(k0), [x1, z1] = xz(k1), bt0 = [0, 0], bt1 = [0, 0];
        proj(x0, base, z0, bt0); proj(x1, base, z1, bt1);
        const gr = g.createLinearGradient(0, Math.min(py[k0], py[k1]), 0, Math.max(bt0[1], bt1[1]));
        gr.addColorStop(0, side ? "rgb(32,96,126)" : "rgb(22,70,98)"); gr.addColorStop(1, "rgb(6,22,40)");
        g.fillStyle = g.strokeStyle = gr;
        g.beginPath(); g.moveTo(px[k0], py[k0]); g.lineTo(px[k1], py[k1]); g.lineTo(bt1[0], bt1[1]); g.lineTo(bt0[0], bt0[1]); g.closePath(); g.fill(); g.stroke();
      }
      // 테두리 (바닥 사각형)
      g.lineWidth = Math.max(1, dpr); g.strokeStyle = "rgba(120,220,255,0.7)"; g.beginPath();
      [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].forEach(([a, b], n) => { proj(a * S, 0, b * S, tmp); n ? g.lineTo(tmp[0], tmp[1]) : g.moveTo(tmp[0], tmp[1]); });
      g.stroke();
      const at = (x, z, up) => { proj(x, hAt(x, z) * vex + up, z, tmp); return [tmp[0], tmp[1]]; };
      const pin = S * 0.1;
      // 번호 없는 구역은 작은 점
      for (const z of r.z) {
        if (num.has(z[0]) && order.length) continue;
        const p = at(z[1], z[2], 2);
        g.fillStyle = "rgba(220,245,255,.75)"; g.beginPath(); g.arc(p[0], p[1], 2.2 * dpr, 0, 7); g.fill();
        if (!order.length) { g.font = `${10 * dpr}px sans-serif`; g.textBaseline = "middle"; g.lineWidth = 3 * dpr; g.strokeStyle = "rgba(0,8,16,.85)"; g.strokeText(z[0], p[0] + 6 * dpr, p[1]); g.fillStyle = "#e8fbff"; g.fillText(z[0], p[0] + 6 * dpr, p[1]); }
      }
      // 진행 경로: 1 → 2 → … → 최종전
      const pts = [];
      for (let n = 0; n < order.length; n++) { const z = r.z.find((e) => e[0] === order[n]); if (z) pts.push({ n: n + 1, nm: order[n], p: at(z[1], z[2], pin), g0: at(z[1], z[2], 0) }); }
      const fin = op && op.g ? { p: at(op.g[0], op.g[1], pin), g0: at(op.g[0], op.g[1], 0) } : null;
      if (pts.length) {
        g.lineWidth = 1.6 * dpr; g.strokeStyle = "rgba(90,255,160,.75)"; g.setLineDash([6 * dpr, 5 * dpr]); g.beginPath();
        pts.forEach((o, i) => (i ? g.lineTo(o.p[0], o.p[1]) : g.moveTo(o.p[0], o.p[1]))); if (fin) g.lineTo(fin.p[0], fin.p[1]); g.stroke(); g.setLineDash([]);
      }
      g.lineWidth = 1.5 * dpr; g.strokeStyle = "rgba(235,255,255,.85)";
      for (const o of pts.concat(fin ? [fin] : [])) { g.beginPath(); g.moveTo(o.g0[0], o.g0[1]); g.lineTo(o.p[0], o.p[1]); g.stroke(); g.fillStyle = "rgba(0,10,20,.55)"; g.beginPath(); g.ellipse(o.g0[0], o.g0[1], 5 * dpr, 2.2 * dpr, 0, 0, 7); g.fill(); }
      const lab = [];
      const badge = (p, txt, col, tc) => { g.fillStyle = col; g.strokeStyle = "rgba(0,12,20,.9)"; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(p[0], p[1], 7.5 * dpr, 0, 7); g.stroke(); g.fill(); g.fillStyle = tc; g.font = `bold ${11 * dpr}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, p[0], p[1] + 0.5 * dpr); g.textAlign = "left"; };
      for (const o of pts) {
        badge(o.p, String(o.n), "#5affa0", "#02281a");
        const fs = 11 * dpr, lw = o.nm.length * fs * 0.95, lx = o.p[0] + 12 * dpr, ly = o.p[1] - fs * 0.5;
        if (!lab.some((e) => lx < e[0] + e[2] && lx + lw > e[0] && ly < e[1] + fs && ly + fs > e[1])) {
          lab.push([lx, ly, lw]); g.font = `${fs}px sans-serif`; g.textBaseline = "top"; g.lineWidth = 3 * dpr; g.strokeStyle = "rgba(0,8,16,.9)"; g.strokeText(o.nm, lx, ly); g.fillStyle = "#e8fbff"; g.fillText(o.nm, lx, ly);
        }
      }
      if (fin) badge(fin.p, "★", "#ff6a50", "#2a0600");
    };
    requestAnimationFrame(frame);
  };
}

// 메뉴 화면 안의 [data-rgn] 캔버스를 모두 켠다
function mountRegionHolos(root) {
  for (const c of root.querySelectorAll("canvas[data-rgn]")) mountRegionHolo(c, c.dataset.rgn, c.dataset.op || "");
}

  return { mountAll: mountRegionHolos };
})();
