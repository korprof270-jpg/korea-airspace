// 돌파 작전: 맵마다 작전 1~15 (차례로 열림). 묶음 1~5 외곽 · 6~7 지하·내부 · 8~12 경계는 그 테마의 지역 맵(maps/region/), 13~15 심장부는 기본맵 — 지역 맵이 아직 없으면 기본맵 (maps/stagevar.js strikeMapId)
//  · 작전마다 그 맵의 단계별 변형(시간대·날씨·전황 구조물·출발 구역, maps/stagevar.js). 한 작전은 한 맵 안에서 스테이지 3~5개를 이어 가며 적 본진 요새까지 간다 (서바이벌)
//  · 묶음 최종전: 작전 5·7·12·15 (큰 보스·요새 공성, 15는 최종 병기). 기록·이어 가기는 고른 기본맵(session.campaign) 기준
//  · 스토리: 맵마다 작전 브리핑 + 스테이지 이야기. 스테이지가 끝나면 사령부가 무전으로 다음 임무를 무작위로 내린다 — 침투 · 교전 · 거점 방어
//    내려진 임무는 지형에 맞는 다른 구역에서 (침투: 건물·지형이 빽빽한 곳 / 교전: 트인 곳 / 거점 방어: 적 시설). 같은 곳을 다시 쓰지 않는다
//  · 침투: 레이더 탐지권(붉은 기둥)을 낮게 피해 데이터 노드 파괴. 들키면 증원 · 교전: 적 2파 + 중간 보스 + 스테이지 보스
//    거점 방어: 몰려오는 적을 막으며 정해진 시간 버티기, 또는 처치 점수 달성 (strikemissions.js 방어 임무) · 마지막: 본진 앞 결전(최종 보스), 작전 7·12·15 는 요새 공성전(포대 → 실드 발생기 → 핵심, 12·15는 그 뒤 최종 보스)
//  · 스테이지 시작: 순간 이동 없음. 확보(정비·업그레이드) 뒤 사령부 무전 + 빛 기둥 + 화면 화살표(비행로 따라)로 다음 구역을 알리고,
//    그 순간 구역에 첫 파(적·포탑·임무 장치)를 미리 놓는다 — 멀리서부터 보이고, 교전 전에는 잠잠하다(쏘지 않고 제자리 둘레만 돈다 · _prePlace).
//    직접 날아가 미리 놓인 적을 교전 거리(놓일 때 거리의 75% — 바깥 90~230m · 실내 45~110m, 보여야 한다) 안에서 발견하거나, 맞히거나, 구역 반경(장소 반경 ×1.2) 안에 들어서는 순간 시작 ("들켰다!").
//    첫 스테이지도 출발 기지(w.stage.home)에서 날아가서. 협동은 아무나 먼저 발견하면 모두 시작 (방장이 판정)
//  · 다음 파·증원·보스는 바깥에서 들어온다: 조종사에게서 바깥 150m(실내 80m, 또는 안 보이는 곳) 안에는 나타나지 않고, 구역 건너편·비행로 어귀에서 날아오거나 걸어 들어온다 (_okSpot · _inbound)
//  · 작전 3 이상 승리 → 훈장(🎖, OPS.medal — 묶음 최종전 5·7·12·15 는 더 많이, 첫 승리 +1): 격납고에서 파츠·스킬 Lv.11~20 강화 (포인트와 함께)
//  · ⓟ로 8가지 업그레이드(레이저·미사일·내구도·실드 발생기·장갑·부스터 증폭·스킬·냉각) 최대 15단계, 5·10·15단계 특수 효과(strikeperks.js), 다음 작전으로 이어 가면 ⓟ·업그레이드 유지 · 목숨 7개(작전 7부터 6개, 500ⓟ로 하나 더) · 1~4인 협동(방장 기준 진행) · 혼자면 AI 윙맨 3기
import * as THREE from "../../vendor/three.module.min.js";
import { CombatMode } from "./combatmode.js";
import { drawCombatHud } from "../combathud.js";
import { clamp, fmtTime, submitRecord, records, save } from "../config.js";
import { PLAYER_HP } from "../combat.js";
import { registerMode } from "../session.js";
import { NetGame } from "../netgame.js";
import { AosShop } from "./aos-hud.js";
import { BossBrain } from "./bossbrain.js";
import { shieldSkin } from "../shieldskin.js";   // 장갑에 붙는 보호판
import { installSteps } from "./strikesteps.js";   // 구역 임무 순서: 전원 끊기 → 본 임무 → 마무리
import { buildSite, SITE_NAMES } from "./strikesites.js";
import { citadelPlan, CITADEL_R } from "./citadel.js";
import { ZONES, zoneGoal } from "./strikezones.js";
import { LANES } from "./strikelanes.js";
import { StrikeRoute } from "./strikeroute.js";
import { installMissions, MT_DEV, DEV_KINDS } from "./strikemissions.js";
import { installGuide } from "./strikeguide.js";
import { installGimmicks } from "./strikegimmick.js";   // 맵 기믹 (무너뜨리는 구조물·가동 장치·위험 지대·생존 보조)
import { InfilWatch, INFIL } from "./strikeinfil.js";     // 침투 규칙 (레이더 천장·탐조 원뿔·레이저 선 → 경보 단계)
import { StrikeAmbush, rolePick, tierOf, cntK } from "./strikeambush.js";   // 이동 길 매복 · 적 역할 섞기 · 뒤 단계 적 수   // 길 안내선·실내 목표 표시 (update·hud·_pillar 를 감싼다)
import * as GP from "../garage.js";
import { SUP, S_KEYS, S_MAX, S_COST, S_MS, SV, StrikePerks } from "./strikeperks.js";
import { baseOf } from "../maps/stagevar.js";
import { finalPick, indoorPick, indoorSpace, indoorTheme, themeFor, DEFS as BDEFS } from "./bossdefs.js";
import { lineOpen } from "../fairfire.js";
import { loadRun, markLives, markWallet, wipeCount, clearRun, failRun, campOf, tierInfo, RUN_LIVES, M1_PTS } from "./strikerun.js";   // 캠페인(진영)마다 미션 1→15 진행 저장 · 난이도 단계(일반·하드·헬)
import { StrikeComms } from "./strikecomms.js";   // 작전 중 통신 한 줄 (진영마다 지휘·관제 인물이 이야기를 잇는다)

const mul32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const KINDS = { tank: ["tank", "tank", "lighttank", "heavytank", "missiletank"], robot: ["aa", "sniperbot", "shieldbot", "mortarbot"], ship: ["frigate", "destroyer", "destroyer"] };
const V3 = THREE.Vector3, _v = new V3();
const LIVES = RUN_LIVES, LIFE_COST = 1000, LIFE_MAX = RUN_LIVES, REVIVE_COST = 1000;   // 목숨: 캠페인 진행(미션 1~30) 전체에 5개 · 목숨 하나 값은 어디서나(구입·부활·구조) 1000ⓟ — 미션 사이에 채우지 않는다 (strikerun.js)
const PTS = { drone: 15, unit: 40, mid: 180, boss: 380, final: 900, clear: 180 };
// 출발 ⓟ는 미션 1에만 (M1_PTS). 미션 2~15는 앞 미션의 ⓟ·업그레이드·목숨을 그대로 이어받는다 (strikerun.js)
// 돌파 작전 전용 업그레이드: 8종 × 최대 15단계, 5·10·15단계 특수 효과 (strikeperks.js — 단계표·비용·능력치·효과)
const UP = SUP, UP_KEYS = S_KEYS, UP_COST = S_COST;
// 작전 1~15: hp 적 체력 배율 · cnt 적 수 배율 · stages 스테이지 수 · medal 승리 훈장 · diff 적 조준·피해(ui.js STRIKE_DIFF 와 같게)
//  k: 옛 5단계 기준 세기(1~5) — 임무 시간·방어 목표·중간 보스 고르기처럼 단계에 비례해 커지는 값은 k 로 잰다 (15단계로 늘어도 곡선이 지나치게 가파르지 않게)
//  t: 옛 8단계 기준 단계(1~8) — "작전 3부터 에이스 2기"처럼 문턱으로 갈리는 값은 t 로 잰다
//  escort: 최종 보스 곁에 호위 순양함 · last: final 본진 앞 결전 / siege 요새 공성전 · fin: 묶음 최종전(5·7·12·15 — 수치가 한 번 솟고 다음 작전은 살짝 내려간다)
//  1~5 외곽(지역 맵 r1) → 6~7 지하·내부(r2, 좁은 실내라 초거대 보스 대신 거인·공성) → 8~12 경계(r3) → 13~15 심장부(기본맵) · 묶음 안에서는 낮 → 밤 → 공성처럼 (단계별 변형 맵과 같은 흐름)
export const OPS = [
  { n: 1, name: "선발 정찰", diff: "easy", hp: 0.72, cnt: 0.72, stages: 3, medal: 0, k: 1, t: 1, last: "final", boss: "twin", tag: "쉬움" },
  { n: 2, name: "외곽 교란", diff: "easy", hp: 0.8, cnt: 0.78, stages: 3, medal: 0, k: 1.25, t: 1, last: "final", boss: "titan", tag: "쉬움" },
  { n: 3, name: "고속도로 돌파", diff: "easy", hp: 0.88, cnt: 0.84, stages: 3, medal: 1, k: 1.5, t: 2, last: "final", boss: "carrier", tag: "쉬움+" },
  { n: 4, name: "물류단지 강습", diff: "normal", hp: 0.96, cnt: 0.9, stages: 4, medal: 1, k: 1.8, t: 3, last: "final", boss: "flag", tag: "보통" },
  { n: 5, name: "외곽 사령부 결전", diff: "normal", hp: 1.08, cnt: 0.98, stages: 4, medal: 2, k: 2.2, t: 3, last: "final", boss: "fortress", escort: true, fin: true, tag: "묶음 결전" },
  { n: 6, name: "지하 침투", diff: "normal", hp: 1.06, cnt: 0.98, stages: 3, medal: 1, k: 2.3, t: 3, last: "final", boss: "twin", tag: "보통+" },
  { n: 7, name: "지하 요새 공성", diff: "normal", hp: 1.18, cnt: 1.06, stages: 4, medal: 2, k: 2.7, t: 4, last: "siege", fin: true, tag: "묶음 결전" },
  { n: 8, name: "경계 잠입", diff: "normal", hp: 1.16, cnt: 1.05, stages: 4, medal: 1, k: 2.8, t: 4, last: "final", boss: "titan", tag: "어려움" },
  { n: 9, name: "폐허 교전", diff: "normal", hp: 1.24, cnt: 1.1, stages: 4, medal: 1, k: 3.1, t: 5, last: "final", boss: "carrier", escort: true, tag: "어려움" },
  { n: 10, name: "방어선 붕괴", diff: "hard", hp: 1.32, cnt: 1.16, stages: 4, medal: 2, k: 3.4, t: 5, last: "final", boss: "flag", escort: true, tag: "어려움+" },
  { n: 11, name: "경계 요새 포위", diff: "hard", hp: 1.4, cnt: 1.22, stages: 5, medal: 2, k: 3.7, t: 6, last: "final", boss: "fortress", escort: true, tag: "매우 어려움" },
  { n: 12, name: "경계 요새 공성", diff: "hard", hp: 1.52, cnt: 1.3, stages: 5, medal: 3, k: 4.1, t: 7, last: "siege", boss: "colossus", fin: true, tag: "묶음 결전" },
  { n: 13, name: "심장부 진입", diff: "hard", hp: 1.5, cnt: 1.3, stages: 5, medal: 2, k: 4.2, t: 7, last: "final", boss: "fortress", escort: true, tag: "매우 어려움+" },
  { n: 14, name: "적 본진 강습", diff: "hard", hp: 1.6, cnt: 1.38, stages: 5, medal: 2, k: 4.6, t: 8, last: "final", boss: "colossus", escort: true, tag: "지옥" },
  { n: 15, name: "최종 병기 저지", diff: "hard", hp: 1.78, cnt: 1.48, stages: 5, medal: 4, k: 5, t: 8, last: "siege", boss: "omega", fin: true, tag: "1막 결전" },
  // 2막 (V2.49~): 16 에서 살짝 풀렸다가 30 까지 다시 오른다. 업그레이드가 쌓인 뒤라 체력 배율이 1막보다 높다
  { n: 16, name: "달아난 신호", diff: "hard", hp: 1.5, cnt: 1.24, stages: 4, medal: 2, k: 4.0, t: 7, last: "final", boss: "carrier", escort: true, tag: "2막 시작" },
  { n: 17, name: "새 집결지 소각", diff: "hard", hp: 1.56, cnt: 1.27, stages: 4, medal: 2, k: 4.1, t: 7, last: "final", boss: "twin", tag: "어려움" },
  { n: 18, name: "해안 봉쇄", diff: "hard", hp: 1.62, cnt: 1.3, stages: 4, medal: 2, k: 4.2, t: 7, last: "final", boss: "titan", tag: "어려움" },
  { n: 19, name: "보급 차단", diff: "hard", hp: 1.68, cnt: 1.33, stages: 4, medal: 2, k: 4.3, t: 7, last: "final", boss: "flag", escort: true, tag: "어려움+" },
  { n: 20, name: "전진 기지 결전", diff: "hard", hp: 1.82, cnt: 1.4, stages: 4, medal: 4, k: 4.5, t: 8, last: "final", boss: "colossus", escort: true, fin: true, tag: "묶음 결전" },
  { n: 21, name: "깊은 통로", diff: "hard", hp: 1.76, cnt: 1.36, stages: 4, medal: 3, k: 4.4, t: 8, last: "final", boss: "twin", tag: "어려움+" },
  { n: 22, name: "지하 핵심 공성", diff: "hard", hp: 1.9, cnt: 1.43, stages: 4, medal: 4, k: 4.6, t: 8, last: "siege", fin: true, tag: "묶음 결전" },
  { n: 23, name: "폐허 탈환", diff: "hard", hp: 1.86, cnt: 1.4, stages: 4, medal: 3, k: 4.6, t: 8, last: "final", boss: "flag", escort: true, tag: "매우 어려움" },
  { n: 24, name: "공장 지대 강습", diff: "hard", hp: 1.93, cnt: 1.43, stages: 4, medal: 3, k: 4.7, t: 8, last: "final", boss: "titan", escort: true, tag: "매우 어려움" },
  { n: 25, name: "협공", diff: "hard", hp: 2.0, cnt: 1.46, stages: 4, medal: 3, k: 4.8, t: 8, last: "final", boss: "fortress", escort: true, tag: "매우 어려움" },
  { n: 26, name: "포위망 돌파", diff: "hard", hp: 2.08, cnt: 1.49, stages: 5, medal: 3, k: 4.8, t: 8, last: "final", boss: "colossus", escort: true, tag: "매우 어려움+" },
  { n: 27, name: "제2 요새 공성", diff: "hard", hp: 2.22, cnt: 1.55, stages: 5, medal: 5, k: 5, t: 8, last: "siege", boss: "colossus", fin: true, tag: "묶음 결전" },
  { n: 28, name: "마지막 단서", diff: "hard", hp: 2.18, cnt: 1.52, stages: 5, medal: 4, k: 5, t: 8, last: "final", boss: "fortress", escort: true, tag: "지옥" },
  { n: 29, name: "최후 방어선", diff: "hard", hp: 2.3, cnt: 1.56, stages: 5, medal: 4, k: 5, t: 8, last: "final", boss: "colossus", escort: true, tag: "지옥" },
  { n: 30, name: "시원 병기", diff: "hard", hp: 2.5, cnt: 1.62, stages: 5, medal: 8, k: 5, t: 8, last: "siege", boss: "omega0", fin: true, tag: "최종 결전" },
];
export const opCleared = (mapId) => Math.max(0, Math.min(OPS.length, records[`strikeOp:${mapId}`] | 0));   // 옛 기록(작전 5·8까지)도 그대로: 8을 깼으면 9가 열린다
const MT = {
  infil: { name: "침투", icon: "🥷", css: "#b48cff", col: 0xb48cff, desc: "레이더 탐지권을 낮게 피해 데이터 노드 파괴", sites: ["radar", "relay", "bunker"] },
  fight: { name: "교전", icon: "⚔", css: "#ff7a3a", col: 0xff7a3a, desc: "적 주력 2파 · 중간 보스 · 스테이지 보스", sites: ["flak", "armory", "power", "fuel"] },
  seize: { name: "거점 방어", icon: "🛡", css: "#ffd24a", col: 0xffd24a, desc: "몰려오는 적 반격을 막아라 · 버티거나 처치 점수 달성", sites: ["fuel", "mine", "dock", "power", "armory"] },
  final: { name: "결전", icon: "☠", css: "#ff3d4d", col: 0xff3d4d },
  siege: { name: "공성", icon: "🏰", css: "#ff3d4d", col: 0xff3d4d },
  ...MT_DEV,   // 장치 전용 임무: 파괴 · 연쇄 폭파 · 장치 사수 (strikemissions.js) · 방화문 돌파 · 붕괴 터널 탈출 · 장갑 열차 추격 (strikeindoor.js)
};
const DEV = new Set(DEV_KINDS);
const CHOICES = ["infil", "fight", "seize"], RADIO_WHO = "작전 사령부";
// 맵마다 이야기 (적이 무엇을 하고 있는지). 없으면 기본 문장
const STORY = {
  city: "네온 시티의 전력망을 장악한 적이 도시 지하에 무기 공장을 숨겼다.",
  canyon: "붉은 협곡 깊은 곳, 적이 채굴한 광석으로 거대 병기를 조립하고 있다.",
  factory: "석양의 항만이 적 함대의 보급항으로 바뀌었다. 바다 쪽 출구를 막아야 한다.",
  snow: "눈보라에 숨은 설국 산장 일대에 적 전진 기지가 들어섰다.",
  island: "화산섬의 지열로 적이 동력로를 돌리고 있다. 분화구 너머가 본진이다.",
  moon: "달 기지의 통신이 끊겼다. 적이 기지를 점령하고 궤도 포를 세우는 중이다.",
  orbit: "궤도 요새 아크라이트 안쪽 고리를 적이 차지했다. 바깥 고리부터 되찾는다.",
  empire: "기계제국 수도 한복판, 제국 근위대가 최종 병기를 깨우려 한다.",
  airbase: "비행기지 활주로가 적 손에 넘어갔다. 격납고와 관제탑을 되찾아라.",
  ail: "에일 행성 어미별 주변에 적 탐사선이 내려앉았다.",
  outpost: "붉은 협곡 전초기지가 함락됐다. 적은 이곳을 발판 삼아 진격할 생각이다.",
  vault: "제국 코어 저장고의 봉인이 풀리고 있다. 코어가 적 손에 넘어가기 전에 막아라.",
  foundry: "거신 공창에서 적 거신이 하나둘 깨어난다. 생산 라인을 멈춰야 한다.",
  spaceport: "제국 궤도 발사기지에서 적 함대가 출항 준비 중이다.",
  aildune: "유리 사막 모래 밑에서 적 기지 신호가 잡혔다.",
  ailsea: "빛 바다 위로 적 함대가 몰려든다. 해안 거점부터 차례로 무너뜨려라.",
  ailwood: "포자 숲 깊숙이 적이 둥지를 틀었다. 숲길이 좁고 시야가 짧다.",
  ailsky: "폭풍 무덤의 번개 속에 적 요새가 떠 있다.",
  frost: "설원 통신기지가 적 교란 전파를 내보내고 있다. 중계소를 하나씩 꺼라.",
};
// 작전 이야기 (단계별 변형 brief·맵 STORY 가 없을 때의 첫 무전). 외곽 → 지하·내부 → 경계 → 심장부
const OP_TEXT = [
  "적 선발대가 들어왔다. 외곽 경계선을 뚫고 적 본진 앞까지 정찰하라.",
  "적이 외곽에 보급 시설을 세웠다. 보급선을 흔들고 본진을 지키는 거대 병기를 쓰러뜨려라.",
  "외곽 간선도로가 적 진격로다. 도로를 따라 돌파하고 부유 병기 '벌집'을 격파하라.",
  "적 보급이 모이는 물류단지다. 지휘 체계를 끊고 부유 병기 '폭군'을 격파하라.",
  "외곽 사령부가 드러났다. 외곽의 마지막 거점, 공중 요새 '심판'과 호위 순양함을 떨어뜨려라.",
  "적은 지하로 숨어들었다. 좁은 통로를 낮게 파고들어 '쌍포 거인'을 쓰러뜨려라.",
  "지하 깊은 곳에 적 요새가 있다. 방공 포대 → 실드 발생기 → 요새 핵심 순으로 함락하라.",
  "지하를 빠져나와 도심 경계에 닿았다. 폐허 사이로 잠입해 '골리앗'을 쓰러뜨려라.",
  "경계의 폐허가 격전지가 됐다. 교전을 뚫고 부유 병기 '벌집'과 호위함을 격파하라.",
  "경계 방어선이 버틴다. 방어선을 무너뜨리고 부유 병기 '폭군'을 격파하라.",
  "경계 요새를 포위한다. 외곽 진지를 걷어 내고 공중 요새 '심판'을 떨어뜨려라.",
  "경계 요새 공성전. 요새를 함락하면 '골리앗 Mk.II'가 성문 앞을 막아선다.",
  "드디어 심장부다. 도심 한복판으로 진입해 공중 요새 '심판'을 떨어뜨려라.",
  "적 본진이 눈앞이다. 본진 방어를 강습하고 '골리앗 Mk.II'와 호위함을 쓰러뜨려라.",
  "요새 안에서 최종 병기 '오메가'가 깨어난다. 요새를 무너뜨리고 오메가를 저지하라.",
];
// 보스 목록: unit = 지상·함선 유닛, bot = 드론형. hp 는 배율, n 은 마릿수
const BOSS = {
  gunMid: { bot: "gunship", hp: 6, name: "강습선" },
  turtle: { unit: "heavytank", scale: 1.7, hp: 3.5, name: "철갑 거북" },
  sniperK: { unit: "sniperbot", scale: 1.5, hp: 3, name: "저격 대장" },
  giant: { unit: "mech", scale: 1.5, hp: 0.9, name: "강철 거인" },
  msltank: { unit: "missiletank", scale: 1.5, hp: 3, name: "미사일 포대장" },
  twin: { unit: "mech", scale: 2.85, hp: 1.2, name: "쌍포 거인" },
  aceK: { bot: "ace", hp: 6.5, n: 2, name: "붉은 에이스" },
  gunK: { bot: "gunship", hp: 8, name: "강습선 편대장" },
  destK: { unit: "destroyer", hp: 4.4, name: "구축함 '송곳'" },
  carrier: { unit: "carrier", hp: 3.2, name: "항모 '벌집'", fname: "부유 병기 '벌집'" },
  shieldK: { unit: "shieldbot", scale: 1.5, hp: 2.5, n: 2, name: "방패 대장" },
  cruiser: { unit: "cruiser", hp: 3, name: "순양함 '철벽'" },
  mortarK: { unit: "mortarbot", scale: 1.5, hp: 2.5, n: 2, name: "포격 대장" },
  titan: { unit: "titan", scale: 6.5, hp: 1.1, name: "초거대 로봇 '골리앗'" },
  fortress: { unit: "flagship", hp: 1.4, name: "공중 요새 '심판'" },
  flag: { unit: "flagship", hp: 1.6, name: "기함 '폭군'", fname: "부유 병기 '폭군'" },
  colossus: { unit: "titan", scale: 6.9, hp: 1.3, name: "초거대 로봇 '골리앗 Mk.II'" },
  omega: { unit: "titan", scale: 7.3, hp: 1.5, name: "최종 병기 '오메가'" },
  omega0: { unit: "titan", scale: 7.6, hp: 1.75, name: "시원 병기 '오메가 제로'" },
  surfTitan: { unit: "titan", scale: 2.6, hp: 2.6, name: "지상 출구 수문장 '골리앗'" },   // 높이 약 64m: 광장 하늘 천장(170m) 아래에 다 들어간다   // 실내 맵 묶음 최종전(지상 출구 광장)의 최종 보스
};
// 실내 맵 규칙 (def.indoor, 지상 광장 최종전은 빼고): 함선·거대로봇은 나오지 않는다 — 무리의 함선은 드론으로, 항모·거대로봇은 로봇으로
const INDOOR_SWAP = { ship: "drone", carrier: "robot", mech: "robot", tank: "drone" };   // 실내(좁은 방)에는 전차를 놓지 않는다
// 유닛 기본 크기(배율 1, m): 높이 · 너비 — 실내에서 방 천장 높이 40% · 좁은 쪽 폭 30% 안에 들게 배율을 줄인다
const UNIT_DIM = { tank: [4.7, 8.5], lighttank: [3.8, 6.8], heavytank: [6.1, 11.1], missiletank: [4.7, 8.5], aa: [7.7, 4.7], sniperbot: [7.7, 7.8], shieldbot: [7.7, 5.2], mortarbot: [7.7, 4.7] };   // 실측 (배율 1)
const MIDS = ["gunMid", "sniperK", "msltank", "shieldK", "mortarK", "aceK", "destK"];
const BOSSES = ["turtle", "giant", "gunK", "cruiser", "carrier", "twin", "fortress"];
const MIXES = [["drone", 4], ["drone", 3, "tank", 1, "robot", 1], ["drone", 3, "ace", 1], ["tank", 2, "drone", 2], ["robot", 2, "drone", 2], ["ship", 1, "drone", 3], ["ace", 2, "jet", 1], ["jet", 2, "drone", 3]];
const SHIPS = new Set(["flagship", "carrier", "cruiser", "destroyer", "frigate"]);
const COMPASS = ["동", "북동", "북", "북서", "서", "남서", "남", "남동"];
const INFIL_FLOOR = INFIL.CEIL;   // 레이더는 이 높이 아래를 못 본다 (strikeinfil.js)

export class StrikeMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg);
    this.op = OPS[clamp((cfg.op | 0 || 1) - 1, 0, OPS.length - 1)]; this.N = this.op.stages;
    // 캠페인(cfg.camp: 지구 → 기계제국 → 에일): 뒤 캠페인일수록 적 체력·수가 조금 더 (strikerun.js CAMPS). 협동도 모두 같은 값
    this.camp = cfg.camp ? campOf(cfg.camp) : null;
    if (this.camp && (this.camp.hp !== 1 || this.camp.cnt !== 1)) this.op = { ...this.op, hp: this.op.hp * this.camp.hp, cnt: this.op.cnt * this.camp.cnt };
    // 난이도(cfg.tier: 일반·하드·헬 — strikerun.js TIERS): 적 체력·수(여기) · 적 피해(start) · 적 구성(tierUp → strikeambush tierOf) · 보스 패턴(bossbrain 이 m.tier 를 읽는다). 목숨·회복은 같다
    this.tier = tierInfo(cfg.tier); this.tierUp = this.tier.elite;
    this.op = { ...this.op, cnt: this.op.cnt * 1.2 };   // V2.35: 전 난이도 적 수 +20% (더 거센 교전)
    if (this.tier.id !== "normal") this.op = { ...this.op, hp: this.op.hp * this.tier.hp, cnt: Math.min(2.8, this.op.cnt * this.tier.cnt) };   // 적 수 배율은 2.1 까지 (보통·낮음 그래픽 성능)
    this.duration = 3600; this.title = `${this.tier.id === "normal" ? "" : this.tier.name + " · "}미션 ${this.op.n} · ${this.op.name}`;
    this.cmap = baseOf(session.campaign || session.map.id);   // 작전을 고른 기본맵 (지역 맵에서 날아도 기록·이어 가기는 이 맵 기준)
    this.recKey = (this.camp ? `strike:${this.camp.id}:m${this.op.n}` : `strike:${this.cmap}:op${this.op.n}`) + (this.tier.id === "normal" ? "" : `:${this.tier.id}`);
    this.si = -1; this.picks = ["fight"]; this.pickIdx = [0]; this.usedZ = new Set(); this.lives = LIVES; this.cleared = 0; this.kills = 0;
    this.phase = "rest"; this.list = []; this.wave = 0; this.brains = []; this.extras = [];
    this.co = cfg.coop || null;
    this.ng = new NetGame(this, cfg.net || null);
    this.auth = !this.co || !this.ng.online || this.co.host === this.ng.myId;
    this.seed = this.co ? this.co.seed : Math.floor(Math.random() * 1e9);
    this.km = new Set(); this.myBossDmg = {}; this.out = false; this.wk = -1; this.syncT = 0; this.hudN = 0;
    this.gfx = []; this.endT = -1; this.bossDead = false; this.restAge = 0;
    this.alN = 0; this.alMine = 0; this.rfN = 0; this.cp = 0; this.stealth = 0; this.shT = 0;
    // 진행(cfg.run + cfg.camp — 협동도 저마다 자기 진행): 저장된 ⓟ·업그레이드·목숨으로 시작하고, 미션 성공·실패 때 저장한다. cfg.carry: 시험용
    this.runOn = !!(cfg.run && this.camp); this.cont = 0;
    const rs = this.runOn ? loadRun(this.camp.id, this.tier.id) : null;
    this._wipe0 = wipeCount();
    if (rs && rs.m === this.op.n) { this.carry = rs; this.cont = rs.cont; }
    else this.carry = cfg.carry && cfg.carry.op === this.op.n && cfg.carry.map === this.cmap ? cfg.carry : null;
    if (this.carry) this.lives = clamp(this.carry.lives | 0 || LIVES, 1, LIVES);
  }

  start() {
    const s = this.s, w = s.world, mc = s.map.combat;
    const c = this.initCombat({ baseStats: true, onKill: (a, k) => this._onKill(a, k), onDamage: (a, amt, k) => this._onDmg(a, amt, k), spawnPoint: (a) => this._spawn(a), botGoal: (a) => this._botGoal(a) });
    this.ng.attach(c);
    { const dk = this.tier.dmg * 1.15; c.diff = { ...c.diff, dmg: c.diff.dmg * dk }; }   // 적이 주는 피해: 난이도 배율 × 1.15 (V2.35)   // 난이도: 적이 주는 피해
    this.comms = this.camp ? new StrikeComms(this) : null;   // 작전 중 통신 (진영 진행일 때만 — 진영 없이 맵만 고른 시험 판은 옛 사령부 무전)
    // 미리 놓인 적(a.calm — 교전 전): 스스로 표적을 잡지 않고 제자리 둘레만 돈다. 윙맨도 먼저 건드리지 않는다. 내 조준·사격은 그대로 (맞히면 교전 시작)
    { const h0 = c.hostile.bind(c); c.hostile = (a, b) => (this.calmOn && (a.calm || (b.calm && a !== c.player)) ? false : h0(a, b)); }
    const me = this.me;
    if (this.co) me.name = this.co.name || "파일럿";
    this.upMax = this.tier.upMax || S_MAX;   // 업그레이드 상한: 일반 15 · 하드 20 · 헬 25
    me.aos = { pts: M1_PTS, up: Object.fromEntries(UP_KEYS.map((k) => [k, 0])) };
    if (this.carry) { me.aos.pts = Math.max(0, +this.carry.pts || 0); for (const k of UP_KEYS) me.aos.up[k] = clamp(+(this.carry.up || {})[k] | 0, 0, this.upMax); }   // 옛 기록(최대 5)도 그대로
    this.snap = { pts: me.aos.pts, up: { ...me.aos.up }, lives: this.lives, cont: this.cont };   // 미션 시작 때의 상태 (이어하기는 여기로 돌아온다)
    this.upTable = { UP, KEYS: UP_KEYS, MAX: this.upMax, MS: S_MS.filter((x) => x <= this.upMax) };   // MS: 특수 효과가 붙는 단계 (업그레이드 창이 표시)
    this.L0 = Object.assign({}, c.L); this.lockNeed0 = c.lockNeed;
    this.perks = new StrikePerks(this);
    this._applyStats(true);
    this._liftAll = this.cmap === "orbit" || this.cmap === "moon";
    // 작전 구역 확장: 원래 반경 + 150~240m (지형이 있는 범위 안). 섬·우주처럼 바깥이 허공인 맵은 그대로
    if (!w.def.land && s.map.id !== "orbit") w.size = w.size + Math.min(240, Math.max(150, w.size * 0.9));   // 궤도 요새: 갑판 밖은 허공
    // 단계별 변형(w.stage)이 있으면 출발 기지·요새 방향을 그대로 쓴다 — 변형 구조물이 그 자리를 비워 두었다 (maps/stagevar.js strikeFrame)
    const SV = w.stage, A = SV ? new V3(SV.home[0], 0, SV.home[1]) : new V3(mc.blue[0], 0, mc.blue[1]);
    this.RE = w.size - 70;
    const aS = Math.atan2(A.z, A.x);
    this._rngS(7);
    // 적 본진: 출발 기지 반대편 맵 끝
    const fa = SV ? SV.fortAng : aS + Math.PI + (this.R() - 0.5) * 0.5, lim = w.size - 75;
    const fin = SV ? new V3(SV.fin[0], w.h(SV.fin[0], SV.fin[1]), SV.fin[1]) : this._gs(clamp(Math.cos(fa) * this.RE, -lim, lim), clamp(Math.sin(fa) * this.RE, -lim, lim), 30, 14).clone();   // 변형: 미리 정한 자리
    this.fin = fin; this.home = A.clone(); this.home.y = w.h(A.x, A.z);
    this.axis = fin.clone().sub(A).setY(0).normalize();
    this.D0 = Math.hypot(fin.x - A.x, fin.z - A.z);
    // 본진 앞 결전장 (요새 성문 앞 트인 곳)
    this.gate = SV ? new V3(SV.gate[0], w.h(SV.gate[0], SV.gate[1]), SV.gate[1]) : this._gs(fin.x - this.axis.x * 125, fin.z - this.axis.z * 125, 30, 10).clone();
    // 실내 맵(def.indoor): 함선·초거대 유닛 없이 방에 맞는 실내 보스. 묶음 최종전(변형 surface)은 지상 출구 광장에서 — 거기서는 큰 보스도 된다
    this.indoor = !!w.def.indoor; this.surfDef = SV && SV.surface && w.def.surface ? w.def.surface : null;
    // 요새 크기: 공성전은 반지름 2배(면적 4배), 본진 앞 결전만 하는 작전은 1배(결전장이 성벽 밖 바로 앞이라). 지상 광장은 폭에 맞춰, 출발 자리가 가까운 맵은 그만큼 작게
    const siege = this.op.last === "siege";
    this.sgK = this.surfDef ? (siege ? 1.1 : this.surfDef.siegeK || 0.6) : siege ? clamp((this.D0 - 95) / CITADEL_R, 1, 2) : 1;
    this.sgR = CITADEL_R * this.sgK; this.sgRot = Math.atan2(-this.axis.z, -this.axis.x); this.sgP = citadelPlan(this.sgK, this.sgRot);
    this.bossAt = siege && !this.surfDef && this.sgR > 80 ? this._gs(fin.x - this.axis.x * (this.sgR + 72), fin.z - this.axis.z * (this.sgR + 72), 30, 10).clone() : this.gate;   // 공성전 뒤 튀어나오는 대장: 성벽 밖
    this.siteGone = [buildSite(w, fin, "citadel", this.sgRot, this.sgK, this.s.cfg)];
    this.used = [this.home.clone(), fin.clone(), this.gate.clone()];
    { const Z = ZONES[s.map.id]; this.zones = Z && Z.length >= 4 ? Z.filter((z) => Math.hypot(z.x - fin.x, z.z - fin.z) > Math.max(110, this.sgR + 32) && Math.hypot(z.x - this.gate.x, z.z - this.gate.z) > 60 && Math.hypot(z.x - A.x, z.z - A.z) > 50) : null; if (this.zones && this.zones.length < 4) this.zones = null; }
    // 비행로 그래프: 구역 이웃(비행로로 이어진 곳) + 구역 사이 길 (strikeroute.js)
    if (this.zones) this.route = new StrikeRoute(LANES[s.map.id] || [], this.zones);
    this._cands();
    this.cur = this.home.clone();
    const sp = this._spawn(me); this.placePlayer(sp.pos, sp.yaw);
    if (!this.co || this.co.ids.length <= 1) for (let i = 0; i < 3; i++) {
      const b = c.spawnBot({ kind: "ace", team: 0, respawns: true, hpScale: 1.4, leader: me, slot: i, name: ["윙맨 매", "윙맨 송골", "윙맨 참매"][i] });
      b.pos.copy(this._spawn(b).pos); b.model.position.copy(b.pos);
    }
    c.scatterPickups(4);
    this.shop = new AosShop(this);
    { const t = this.shop.el.querySelector("b"); if (t) t.textContent = "돌파 작전 · 업그레이드"; }
    {
      const btn = (this.lifeBtn = document.createElement("button"));
      btn.style.cssText = "display:flex;width:100%;align-items:center;gap:8px;margin:6px 0 4px;padding:8px;border-radius:8px;border:1px solid #5a2a3a;background:#2a1220;color:#fff;font:inherit;cursor:pointer;text-align:left";
      btn.innerHTML = `<span style="color:#ff6b8a;width:62px">❤ 목숨</span><span data-lv style="flex:1;color:#cfd8e6;font-size:11.5px"></span><b data-cost style="color:#ffd24a;min-width:64px;text-align:right">${LIFE_COST}ⓟ</b>`;
      btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); this.buyLife(); });
      const slot = this.shop.extra || this.shop.el;
      slot.appendChild(btn);
      const rb = (this.reviveBtn = document.createElement("button"));
      rb.style.cssText = btn.style.cssText.replace("#5a2a3a", "#2a5a3a").replace("#2a1220", "#12261a") + ";display:none";
      rb.innerHTML = `<span style="color:#8cff4a;width:62px">🤝 구조</span><span data-lv style="flex:1;color:#cfd8e6;font-size:11.5px"></span><b style="color:#ffd24a;min-width:64px;text-align:right">${REVIVE_COST}ⓟ</b>`;
      rb.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); this.reviveMate(); });
      slot.appendChild(rb);
    }
    this.amb = new StrikeAmbush(this);   // 이동 길 매복 (strikeambush.js)
    this._go(0);
    if (w.stage && w.stage.name) setTimeout(() => { if (this.state !== "done" && this.s.game.session === this.s) this.s.hud.toast(`미션 ${this.op.n} · ${w.stage.region ? `${s.map.name} · ` : ""}${w.stage.name}`, "#9fd8ff", 3.2, 26); }, 700);   // 단계별 변형 이름 (지역 맵이면 맵 이름도)
  }

  // 작전 브리핑 (7초 또는 누르면 닫힘)


  // 장벽(에너지 벽)에 부딪혀도 충돌 피해는 없다 (튕겨 나올 뿐)
  onImpact(impact, hard) { if (this.bar && this._barNear(this.s.player.body.pos, 9)) return; super.onImpact(impact, hard); }

  // 후보 지점: 맵 전체를 60m 격자로 훑어 지형 성격(건물 밀도 · 높낮이)을 매긴다. 같은 맵이면 모두 같은 결과
  _cands() {
    const w = this.s.world, RE = this.RE, out = [];
    for (let x = -RE; x <= RE; x += 60) for (let z = -RE; z <= RE; z += 60) {
      if (Math.hypot(x, z) > RE) continue;
      if (this.used.some((q) => Math.hypot(q.x - x, q.z - z) < 150)) continue;
      let blk = 0, hmin = 1e9, hmax = -1e9;
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = 10 + (i % 3) * 12, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, h = w.h(px, pz); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); if (w.col.blocked(_v.set(px, h + 6, pz), 2)) blk++; }
      out.push({ p: new V3(x, w.h(x, z), z), blk, rel: hmax - hmin });
    }
    this.cands = out;
  }
  // 다음 스테이지 후보 셋 (침투·교전·거점 방어). 지나온 곳과 130m 넘게 떨어지고, 진행할수록 본진 쪽으로
  _options(si) {
    if (this.zones) return this._zoneOptions(si);
    const from = this.cur, want = this.D0 * (1 - (si + 0.6) / this.N) + 60, taken = [], out = [];
    const fit = { infil: (c) => c.blk * 1.6 + c.rel * 0.12, fight: (c) => 6 - c.blk * 1.5 - c.rel * 0.08, seize: (c) => 3 - Math.abs(c.blk - 2) * 0.6 };
    this._rngS(4000 + si);
    const types = si === 0 ? ["fight"] : CHOICES;
    for (const type of types) {
      let best = null, bs = -1e9;
      for (let pass = 0; pass < 2 && !best; pass++) for (const c of this.cands) {
        const d = Math.hypot(c.p.x - from.x, c.p.z - from.z);
        const near = Math.min(...this.used.concat(taken).map((q) => Math.hypot(q.x - c.p.x, q.z - c.p.z)));
        if (pass === 0 && (d < 120 || d > 520 || near < 130)) continue;
        if (pass === 1 && near < 70) continue;
        const df = Math.hypot(c.p.x - this.fin.x, c.p.z - this.fin.z), sc = fit[type](c) - Math.abs(df - want) / 35 - d / 400 + this.R() * 0.6;
        if (sc > bs) { bs = sc; best = c; }
      }
      const p = best ? this._gs(best.p.x, best.p.z, 20, 8).clone() : from.clone().addScaledVector(this.axis, 150);
      const L = MT[type].sites, site = L[Math.floor(this.R() * L.length)];
      taken.push(p);
      out.push({ type, pos: p, site, name: this._name(p, site) });
    }
    return out;
  }
  // 맵의 실제 장소(strikezones.js)에서 고른다: 아직 안 간 곳 중 무작위 셋, 임무 종류도 그 장소에 맞는 것 중 무작위 (씨앗으로 협동도 같게)
  //  다음 구역은 지금 구역과 비행로로 이어진 이웃 중에서만 (적 본진 쪽으로 가는 이웃을 먼저). 첫 구역은 출발 기지에서 가까운 셋 중에서
  //  구역에 고유 장치(dev)가 있으면 그 장치 전용 임무가 자주 나온다
  _zoneOptions(si) {
    this._rngS(4000 + si);
    const R = this.R, Z = this.zones, fin = this.fin, from = this.cur;
    const dF = (p) => Math.hypot(p.x - fin.x, p.z - fin.z), dC = (i) => Math.hypot(Z[i].x - from.x, Z[i].z - from.z);
    const ps = this.camp ? this._plotStage(si) : null;   // 줄거리(strikezones.js)가 정한 구역 · 임무 · 기동 경로 — 없으면 아래 예전 구도
    if (ps) return [ps];
    const unused = Z.map((z, i) => i).filter((i) => !this.usedZ.has(i));
    const curZi = this.st && this.st.zi !== undefined && si > 0 ? this.st.zi : -1;
    let pool = curZi >= 0 && this.route ? [...this.route.links[curZi]].filter((i) => !this.usedZ.has(i)) : unused.slice().sort((a, b) => dC(a) - dC(b)).slice(0, 3);
    if (pool.length > 1) { const lim = dF(from) + 60, fw = pool.filter((i) => dF(Z[i]) < lim); if (fw.length) pool = fw; }
    if (!pool.length) pool = unused.slice().sort((a, b) => dC(a) - dC(b)).slice(0, 3);   // 이웃을 다 썼으면 가까운 곳
    if (!pool.length) pool = Z.map((z, i) => i).filter((i) => i !== curZi).sort((a, b) => dC(a) - dC(b)).slice(0, 3);   // 모든 구역을 다 썼으면(검사 도구처럼 단계를 계속 넘길 때) 이미 간 곳이라도 가까운 곳
    pool.sort((a, b) => a - b);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    if (this.camp && this.planSeed !== this.seed) { this.plan = this._planZones(); this.planSeed = this.seed; this._rngS(4000 + si); }   // 작전 구도(strikemissions.js): 진영 작전은 외곽 → 중심부 한 길 (씨앗으로 모두 같게)
    const planned = this.camp && this.plan && this.plan[si] !== undefined ? [this.plan[si]] : null;
    const pick = planned || pool.slice(0, si === 0 ? 1 : 3), seen = new Set();
    return pick.map((i) => {
      const z = Z[i], dk = z.dev && DEV.has(z.dev.k) ? z.dev.k : null;
      let type;
      if (dk && !seen.has(dk) && R() < 0.65) type = dk;
      else { let ts = z.t.filter((t) => !seen.has(t)); if (!ts.length) ts = z.t; type = ts[Math.floor(R() * ts.length)]; }
      seen.add(type);
      const p = this._gs(z.x, z.z, Math.min(z.r || 25, 25), 8).clone();
      return { type, pos: p, name: z.name, zi: i, goal: zoneGoal(z, type), what: z.what, dev: dk === type ? z.dev : null };
    });
  }
  _name(p, site) {
    const ang = Math.atan2(-p.z, p.x), dir = COMPASS[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
    return `${dir}쪽 ${SITE_NAMES[site] || "거점"}`;
  }
  _stageOf(si) {
    const o = this.op;
    if (si === this.N - 1) {
      const sf = !!this.surfDef, fb = o.boss || (sf ? "surfTitan" : null);   // 지상 출구 광장: 요새를 깨면 큰 보스가 안뜰에 내려선다
      if (sf) return this._surfA(o, fb);   // 실내 맵 묶음 최종전: 1단계 지하(저류조) → 2단계 지상 (_goSurf)
      if (o.last === "siege") return { type: "siege", pos: this.fin.clone(), name: sf ? "지상 출구 광장 · 요새 공성전" : "적 본진 요새 · 공성전", waves: [{ siege: true }].concat(fb ? [{ boss: fb, final: true, at: this.bossAt }] : []), final: !fb, last: true, surf: sf };
      return { type: "final", pos: this.gate.clone(), name: sf ? "지상 출구 광장 · 최종 결전" : "적 본진 성문 앞 · 최종 결전", waves: this._fightWaves(si, o.boss), final: true, last: true, surf: sf };
    }
    const opts = this.optsFor === si && this.opts ? this.opts : this._options(si);
    const opt = opts[this.pickIdx[si]] || opts.find((x) => x.type === this.picks[si]) || opts[0];
    const st = { type: opt.type, pos: opt.pos, site: opt.site, name: opt.name, zi: opt.zi, goal: opt.goal, dev: opt.dev || null, via: opt.via || null, bar: opt.bar || null, evt: opt.evt || null, plot: !!opt.plot };
    if (opt.zi !== undefined) this.usedZ.add(opt.zi);
    if (opt.type === "fight") st.waves = this._fightWaves(si);
    else if (DEV.has(opt.type)) st.waves = [{ dev: opt.type }];
    else st.waves = [{ [opt.type]: true }];
    return st;
  }
  // ── 실내 맵 묶음 최종전(def.surface): 한 단계에 한 층 ──
  //  1단계(지하): 수직구와 이어진 구역(shaft.via, 빗물 저류조)에서 이번 최종전의 졸개·중간 보스 파를 모두 실내 규칙으로 치른다
  //  2단계(지상): 저류조를 비우면 "지상으로 — 비상 수직구" → 지상 사각형 위(광장 높이)에 오르면 공성·최종 보스. 2단계의 모든 적·아이템은 지상 높이에서만
  _surfA(o, fb) {
    const S = this.surfDef, sh = S.shaft, Z = this.zones || [], si = this.N - 1;
    const zi = Z.findIndex((z) => z.name === sh.via);
    const z = zi >= 0 ? Z[zi] : (ZONES[this.s.map.id] || []).find((q) => q.name === sh.via) || { x: sh.door ? sh.door[0] : sh.x, z: sh.door ? sh.door[1] : sh.z, r: 25, name: sh.via };
    const W = o.last === "siege" ? this._fightWaves(si).slice(0, -1) : this._fightWaves(si, fb).slice(0, -1);   // 끝의 보스 파는 지상으로
    const pos = this._gs(z.x, z.z, Math.min(z.r || 25, 25), 8).clone();
    return { type: "fight", pos, name: `${z.name} · 최종전 1단계`, zi: zi >= 0 ? zi : undefined, waves: W, surfA: true, fb, kind: o.last };
  }
  _surfB(a) {
    const fb = a.fb;
    if (a.kind === "siege") return { type: "siege", pos: this.fin.clone(), name: "지상 출구 광장 · 요새 공성전", waves: [{ siege: true }].concat(fb ? [{ boss: fb, final: true, at: this.bossAt }] : []), final: !fb, last: true, surf: true, surfB: true };
    return { type: "final", pos: this.gate.clone(), name: "지상 출구 광장 · 최종 결전", waves: [{ boss: fb, final: true }], final: true, last: true, surf: true, surfB: true };
  }
  // 1단계 확보 → 지하에 남은 적을 치우고 2단계(지상) 준비: 짧은 정비, 수직구로 오르는 길 안내
  _goSurf() {
    if (!this.st || !this.st.surfA) return;
    this.cur = this.target.clone();
    this.s.world.def._surf = true;   // 먼저 켠다: 지상 자리·높이(def.land · w.h)가 지상 바닥을 고르게
    this._surfPurge();
    this._go(this.si, this._surfB(this.st));
    this.s.hud.toast("지상으로 — 비상 수직구", "#5dff8a", 3.4, 28);
  }
  // 지상 결전: 지하(지상 높이 아래)에 남은 적은 모두 치운다 — 지금 층이 아닌 곳의 적이 남지 않게
  _surfPurge(keep) {
    const S = this.surfDef, c = this.combat;
    if (!S) return;
    for (const a of c.actors.slice()) if (a.team === 1 && a.alive && a.pos && a.pos.y < S.y - 4 && !(keep && (keep.has(a) || (a.bossPart && keep.has(a.bossPart))))) { a.remoteKill = true; c.kill(a, null); }
    this.extras = this.extras.filter((b) => b.alive);
  }
  _fightWaves(si, finalBoss) {
    this._rngS(6000 + si);
    const o = this.op.t || this.op.n, R = this.R, ck = cntK(this, si), k = (n) => Math.min(9, Math.max(1, Math.round(n * ck)));   // 뒤 단계일수록 적이 늘어난다 (strikeambush.js cntK)
    const mix = () => { const m = MIXES[Math.floor(R() * MIXES.length)]; return m.map((v, i) => (i % 2 ? k(v) : v)); };
    const ok = this.op.k || o, mid = MIDS[clamp(Math.floor((ok - 1) * 1.2 + si * 0.8 + R() * 2), 0, MIDS.length - 1)];
    if (finalBoss) return [{ mid: o >= 3 ? "twin" : mid }, mix(), { boss: finalBoss, final: true }];
    const boss = BOSSES[clamp(Math.floor((ok - 1) * 1.3 + si * 0.7 + R() * 1.5), 0, BOSSES.length - 1)];
    return [mix(), { mid }, mix(), { boss }];
  }
  _spawn(a) {
    const w = this.s.world, inZone = (this.phase === "fight" || this.phase === "rest") && this.target;
    const xs = !a.isPlayer || !this.mx || !this.mx.xk || this.phase !== "fight" ? null : this._xSpawn();   // 붕괴 탈출 중: 전선 앞 중간 지점에서
    if (xs) return xs;
    const base = inZone && this.sp ? this.sp.pos.clone() : inZone ? this.target.clone().addScaledVector(this.axis, this.st && this.st.type === "siege" ? -(this.sgR + 52) : -45) : this.cur || this.home;   // sp: 이번 스테이지 출발점
    const p = base.clone(); p.y = w.h(p.x, p.z) + (a.isPlayer ? 4 : 12);
    if (!a.isPlayer) { p.x += (Math.random() - 0.5) * 20; p.z += (Math.random() - 0.5) * 20; }
    if (this.st && this.st.surf && inZone) p.y = Math.max(p.y, this.surfDef.y + (a.isPlayer ? 4 : 12));   // 지상 결전: 재출격도 지상에서만
    if (w.col.blocked(p, 1.8)) {   // 막힌 자리(건물·벽 속): 먼저 같은 높이에서 둘레로 빈 곳을 찾고, 없을 때만 위로
      const q = p.clone(); let ok = false;
      for (let r = 4; r <= 60 && !ok; r += 4) for (let k = 0; k < 12 && !ok; k++) {
        const t = (k / 12) * Math.PI * 2; q.set(p.x + Math.cos(t) * r, p.y, p.z + Math.sin(t) * r);
        if (!w.col.blocked(q, 2.2) && !w.col.blocked(_v.copy(q).setY(q.y + 6), 2.2)) ok = true;
      }
      if (ok) p.copy(q); else for (let i = 0; i < 24 && w.col.blocked(p, 1.8); i++) p.y += 3;
    }
    const d = this.target ? _v.copy(this.target).sub(p).setY(0) : this.axis;
    return { pos: p, yaw: Math.atan2(-d.x, -d.z) };
  }

  // ── ⓟ 업그레이드 (AosShop 이 부른다) ──
  inBase() { return true; }
  cost(a, key) { const lv = a.aos.up[key]; return lv >= this.upMax ? Infinity : UP_COST[lv]; }
  wantBuy(key) {
    const me = this.me, D = me.aos, c = this.cost(me, key);
    if (!(D.pts >= c)) return false;
    D.pts -= c; D.up[key]++; this._applyStats(); this._saveRun();
    const lv = D.up[key], mi = S_MS.indexOf(lv);
    if (mi >= 0) { const [n, d] = UP[key].ms[mi]; this.s.hud.toast(`★ ${UP[key].name} Lv${lv} · ${n} 해금 — ${d}`, UP[key].color, 3, 22); }   // 특수 효과 해금
    else this.s.hud.toast(`${UP[key].name} Lv${lv}`, UP[key].color, 1, 20);   // 효과음은 업그레이드 창이 낸다
    return true;
  }
  _applyStats(init) {
    const me = this.me, u = me.aos.up, L = this.combat.L, L0 = this.L0;
    L.laserDmg = L0.laserDmg + SV.fire(u.fire); L.mDmg = L0.mDmg + SV.mDmg(u.missile); L.mCap = (L0.mCap || 0) + SV.mCap(u.missile); L.mStart = (L0.mStart || 0) + SV.mStart(u.missile);
    L.thrust = L0.thrust || 0; this.combat.boostAmp = SV.amp(u.move); L.boostDur = (L0.boostDur || 0) + SV.bDur(u.move) / 6;   // 부스터: 속도 대신 피해 증폭 (6초 기준)
    L.gauge = (L0.gauge || 0) + SV.gauge(u.skill);   // (예전에는 주석 안에 묻혀 스킬 업그레이드가 듣지 않았다)
    L.regen = (L0.regen || 0); L.spawnShield = (L0.spawnShield || 0) + (u.shield ? SV.shAmt(u.shield) : 0);
    L.heat = (L0.heat || 0) - SV.heat(u.cool); L.cool = (L0.cool || 0) + SV.cool(u.cool);
    L.crash = (L0.crash || 0) - (u.armor >= 10 ? 0.5 : 0);   // 내구도 10: 충돌 내성 — 충돌 피해 절반 (combatmode.onImpact 가 L.crash 를 곱한다: 강한 충돌 40% → 20%)
    this.combat.lockNeed = (this.lockNeed0 || this.combat.lockNeed) * (u.missile >= 10 ? 0.75 : 1);   // 미사일 10: 락온 빨리
    const ak = this.combat._acro(), mh = PLAYER_HP * (1 + (L0.hp || 0)) * (1 + SV.armor(u.armor)) * ak, d = mh - me.maxHp; me._acroK = ak;   // 아크로 보정 포함
    me.maxHp = mh; me.hp = init ? mh : clamp(me.hp + Math.max(0, d), 0, mh);
  }
  // 1000ⓟ → 목숨 +1
  buyLife() {
    const D = this.me.aos;
    if (this.lives >= LIFE_MAX) { this.s.hud.toast(`목숨은 최대 ${LIFE_MAX}개까지`, "#ffb02e", 1.2, 18); return false; }
    if (!(D.pts >= LIFE_COST)) { this.s.hud.toast(`ⓟ가 부족합니다 (${LIFE_COST}ⓟ 필요)`, "#ffb02e", 1.2, 18); this.s.game.sound.play("click"); return false; }
    D.pts -= LIFE_COST; this.lives++; this._saveRun();   // 산 목숨도 ⓟ와 함께 바로 저장
    this.s.hud.toast(`목숨 +1 (남은 목숨 ${this.lives})`, "#ff6b8a", 1.4, 22); this.s.game.sound.play("pickup");
    return true;
  }
  // 협동: 관전 중인 팀원 하나를 살린다 (그 팀원 화면에서 목숨 1개로 다시 출격)
  _downMates() { return this.co && this.ng.online ? this.ng.players().filter((p) => !p.me && this.ng.field(p.id, "out") && !(this.rvPend && this.rvPend[p.id] > this.s.time)) : []; }
  reviveMate() {
    const D = this.me.aos, list = this._downMates();
    if (!list.length) { this.s.hud.toast("관전 중인 팀원이 없습니다", "#9fb4c8", 1.2, 18); return false; }
    if (!(D.pts >= REVIVE_COST)) { this.s.hud.toast(`ⓟ가 부족합니다 (${REVIVE_COST}ⓟ 필요)`, "#ffb02e", 1.2, 18); this.s.game.sound.play("click"); return false; }
    const t = list[0];
    D.pts -= REVIVE_COST; this.rvN = (this.rvN || 0) + 1; this._saveRun();
    (this.rvPend || (this.rvPend = {}))[t.id] = this.s.time + 4;   // 응답이 오기 전 같은 팀원을 두 번 사지 않게
    this.ng.setField("rv", [t.id, this.rvN]);
    this.s.hud.toast(`${t.name} 구조 요청 — 곧 다시 출격합니다`, "#8cff4a", 1.6, 22); this.s.game.sound.play("pickup");
    return true;
  }
  // 목숨이 다했을 때: 내 ⓟ 1000으로 스스로 부활 (협동은 관전 중 언제든, 혼자는 10초 안에)
  get canSelfRevive() { return (this.out || this.reviveWait > 0) && this.me.aos.pts >= REVIVE_COST && this.state === "run" && this.endT < 0; }
  selfRevive() {
    if (!this.canSelfRevive) return false;
    this.me.aos.pts -= REVIVE_COST;
    this.reviveWait = 0;
    if (this.out) this._revived(null);
    else { const me = this.me; this.lives = 1; this._runLives(); me.respawns = true; me.respawnT = 0.6; this.s.hud.toast("부활! 목숨 1개로 다시 출격", "#8cff4a", 2.2, 26); this.s.game.sound.play("lap"); }
    return true;
  }
  _selfReviveTick(dt) {
    if (this.reviveWait > 0 && (this.reviveWait -= dt) <= 0 && !this.out && this.lives <= 0 && this.endT < 0) this.endT = 1.5;   // 혼자: 시간 안에 부활하지 않음 → 실패
    const can = this.canSelfRevive;
    if (can && (this.s.game.input.take("item") || this.s.game.input.take("shop"))) { this.selfRevive(); return; }
    // 터치·마우스용 부활 버튼
    let b = this.revBtn;
    if (can && !b) {
      b = this.revBtn = document.createElement("button");
      b.style.cssText = "position:fixed;left:50%;bottom:22%;transform:translateX(-50%);z-index:32;padding:12px 22px;border-radius:12px;border:2px solid #8cff4a;background:rgba(10,30,16,0.92);color:#fff;font:700 16px 'Noto Sans KR',sans-serif;cursor:pointer;pointer-events:auto;touch-action:manipulation";
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); this.selfRevive(); });
      document.body.appendChild(b);
    }
    if (b) { b.style.display = can ? "block" : "none"; if (can) b.textContent = `💚 ${REVIVE_COST}ⓟ로 부활${this.reviveWait > 0 ? ` (${Math.ceil(this.reviveWait)}초)` : ""} · [E]`; }
  }
  _revived(by) {
    if (!this.out) return;
    const me = this.me, pl = this.s.player;
    this.out = false; this.lives = 1; this._runLives(); this.ng.setField("out", 0);
    me.respawns = true; me.targetable = true; me.respawnT = 0.6; pl.frozen = false;
    this.s.hud.toast(by ? `${by}님이 살려 줬습니다! 목숨 1개로 다시 출격` : "부활! 목숨 1개로 다시 출격", "#8cff4a", 2.4, 26); this.s.game.sound.play("lap");
  }
  // 진행 저장: 미션 도중 줄어든 목숨을 바로 적는다 (0이면 '격추된 채' 표시 — 그대로 나가면 실패로 처리)
  _runLives() { if (this.comms && this.lives > 0) this.comms.ev("life", { low: this.lives <= 2 }); if (this.runOn && this.state !== "done" && this.snap) { markLives(this.camp.id, this.op.n, this.snap, this.lives, this.tier.id); this._saveRun(); } }
  // 진행 저장(미션 도중): 지금의 ⓟ·업그레이드·목숨 → 이어하기·다음 미션·앱 재시작 뒤에도 그대로. snap 도 맞춰 실패 뒤 이어하기(failRun)가 같은 상태로
  _saveRun(quit) {
    if (!this.runOn || this.state === "done" || !this.snap || !this.me || !this.me.aos || this.lives <= 0) return;
    const w = { pts: Math.floor(this.me.aos.pts), up: { ...this.me.aos.up }, lives: this.lives };
    if (quit) {   // 나갈 때: 바뀐 것이 있고, 그 사이 진행이 지워지거나(처음부터) 다른 미션으로 바뀌지 않았을 때만
      const S = this.snap, same = w.pts === S.pts && w.lives === S.lives && Object.keys(w.up).every((k) => w.up[k] === (S.up[k] | 0));
      const cur = loadRun(this.camp.id, this.tier.id);
      if (same || wipeCount() !== this._wipe0 || (cur ? cur.m !== this.op.n : this.op.n !== 1)) return;   // 판 도중 '처음부터'로 지웠으면 되살리지 않는다
    }
    Object.assign(this.snap, w); markWallet(this.camp.id, this.op.n, this.snap, w, this.tier.id);
  }
  _lifeDraw() {
    const rb = this.reviveBtn;
    if (rb) { const L = this._downMates(); rb.style.display = L.length ? "flex" : "none"; if (L.length) { rb.querySelector("[data-lv]").textContent = `${L[0].name} 살리기${L.length > 1 ? ` (관전 ${L.length}명)` : ""}`; rb.style.opacity = this.me.aos.pts >= REVIVE_COST ? "1" : "0.55"; } }
    const b = this.lifeBtn; if (!b) return;
    const can = this.me.aos.pts >= LIFE_COST && this.lives < LIFE_MAX;
    b.querySelector("[data-lv]").textContent = `지금 ${this.lives}개 · 하나 더 사기${this.lives >= LIFE_MAX ? " (최대)" : ""}`;
    b.style.opacity = can ? "1" : "0.55";
  }
  _give(n, why) { if (this.out) return; this.me.aos.pts += n; if (why) this.s.hud.toast(`${why}  +${n}ⓟ`, "#ffd24a", 1.1, 18); }

  // ── 다음 스테이지 준비: 구역을 정하고 빛 기둥으로 보여 준 뒤 5초 카운트다운(phase "rest") → _launch 로 출발점에 나와 시작 ──
  _go(si, stOver) {   // stOver: 같은 스테이지 안의 다음 단계 (묶음 최종전 2단계 — _goSurf)
    const prevZi = this.st && this.st.zi !== undefined ? this.st.zi : -1;
    this._preDrop();   // 교전 없이 건너뛴 구역에 미리 놓였던 적은 거둔다 (협동 손님이 뒤따라올 때 등)
    if (si > 0 && !stOver) this._saveRun();   // 스테이지 통과: 번 ⓟ·산 업그레이드를 저장 (앱을 꺼도 이어하기에 남는다)
    this.si = si; this.st = stOver || this._stageOf(si); this.picks[si] = this.st.type; this.mx = null;
    this.s.world.def._surf = !!this.st.surf;   // 지상 광장 최종전: 지상 자리 고르기(def.land)가 광장 바닥만 고른다
    this._clearGfx(); this._mxFree();
    this.alertTier = 0; this.alertCnt = 1; this.alFullAt = -1;   // 침투 전면 경보는 그 스테이지에서만
    this.target = this.st.pos.clone();
    this.used.push(this.target.clone());
    if (this.st.site && !this.zones) this.siteGone.push(buildSite(this.s.world, this.target.clone().addScaledVector(_v.set(this.target.x, 0, this.target.z).normalize(), 18), this.st.site, Math.atan2(this.target.x, this.target.z)));
    this.phase = "rest"; this.restAge = 0;   // 이동 단계: 순간 이동 없이 날아가 구역(빛 기둥 둘레)에 들어서면 시작 (혼자: 업그레이드 창이 열려 있으면 시간이 멈춘다)
    const from = this.cur.clone(), to = this.target.clone(), M = MT[this.st.type];
    this._pillar(to, M.col, true);
    for (const m of this.gfx) m.userData.pil = true;   // 빛 기둥: 교전이 시작되면 이것만 거둔다 (미리 놓인 임무 표시는 남긴다)
    if (this.st.type === "final") this._arena();
    this._routeTo(from, to, prevZi);   // 비행로: 출발점을 구역으로 들어가는 길 위에 잡는다
    this.enterR = this._enterR();
    this._gatePlan(); this._evtPlan();   // 구역 사이 장벽 · 구역 이벤트 (strikemissions.js) — 다시 출격할 자리(sp)가 장벽 바깥이도록 먼저 정한다
    this.sp = this._startPos();   // 이동 중 격추되면 다시 나오는 자리 (구역 앞)
    if (this.amb) this.amb.plan(si);   // 이번 이동 길의 매복 (남은 매복은 거둔다)
    this.sub = null;   // 옛 이동 중 서브미션(보급 캡슐·정찰기)은 이동 구간이 없어져 뺐다
    this._rngS(4700 + si); this._orders(si);
    if (si > 0) this.s.game.sound.play("lap");
    this._prePlace();   // 첫 파·임무 장치는 지금 구역에 놓아 둔다 — 멀리서부터 보이고, 다가가 들키면 교전 시작
    this._barBuild();   // 장벽·목표·지키는 적 (미리 배치 뒤 — 목록 번호가 이어진다)
  }
  // ── 미리 배치: 스테이지를 정하는 순간 첫 파(적·포탑·임무 장치)를 구역에 놓는다. 교전 전(phase "rest")에는 잠잠하다(a.calm) ──
  //  교전 시작(_launch): 조종사 누구든 미리 놓인 적에게 agR m 안으로 다가가 보이거나(바깥 90~230m · 실내 45~110m, 놓일 때 거리의 75% · 적어도 15m 다가가야),
  //  미리 놓인 적을 맞히거나, 옛 진입 반경(enterR) 안에 들어서면. 무전·보스 등장 연출은 그때 낸다
  _prePlace() {
    if (this.pre || !this.st || !this.st.waves || !this.st.waves.length) return;
    this.pre = true; this.calmOn = true; this.agHit = false; this.agT = 0; this.wave = 0; this.list = [];
    const hud = this.s.hud, snd = this.s.game.sound, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), ht = own(hud, "toast") ? hud.toast : null, sp = own(snd, "play") ? snd.play : null;
    hud.toast = () => {}; snd.play = () => {}; this._sayQ = [];   // 놓는 동안의 알림·효과음은 내지 않고, 무전은 교전 시작 때로 미룬다
    try { this._spawnWave(this.st.waves[0]); }
    finally { if (ht) hud.toast = ht; else delete hud.toast; if (sp) snd.play = sp; else delete snd.play; this.preSay = this._sayQ; this._sayQ = null; }
    for (const a of this.list) {
      { const u = a.unit; if (u && u.R && u.ang !== undefined && u.home && u.root === a) { u.group.position.x = u.home.x + Math.cos(u.ang) * u.R; u.group.position.z = u.home.z + Math.sin(u.ang) * u.R; } }   // 함선: 첫 갱신 전에도 궤도 자리에
      a.calm = true; a.calmAt = this._apos(a).clone();   // calmAt: 놓인 자리 — 발견 거리는 이 자리로 잰다 (순찰하다 다가와도 가만히 있는 조종사에게 저절로 시작되지 않게)
      // 조종사 눈을 피해 구역 바깥(80m 넘게)에 놓인 적은 교전 전까지 그 자리 둘레에 머문다 (스스로 구역으로 들어와 교전이 저절로 시작되지 않게) → 교전이 시작되면 구역으로
      const q = this._apos(a), u = a.unit;
      if (a.ai && a.ai.home && !a.static && Math.hypot(q.x - a.ai.home.x, q.z - a.ai.home.z) > 80) { a.calmHome = a.ai.home; a.ai.home = q.clone(); a.ai.roam = null; }
      else if (u && u.home && !u.R && !u.march && Math.hypot(q.x - u.home.x, q.z - u.home.z) > 80) { a.calmHome = u.home.clone(); u.home.set(q.x, u.home.y, q.z); u.goal = null; }
    }
    // 교전 거리: 놓일 때 가장 가까운 조종사까지 거리의 75% (다음 구역이 가까워도 정비할 틈이 있게), 바깥 90~230m · 실내 45~110m
    const P = this._pilots(), tight = this.tight; let d0 = 1e9;
    for (const a of this.list) if (a.alive) d0 = Math.min(d0, this._nearP(P, a.calmAt));
    this.agR = Math.max(30, Math.min(tight ? clamp(d0 * 0.75, 45, 110) : clamp(d0 * 0.75, 90, 230), d0 - 15));   // 가만히 있는데 시작하지는 않게: 적어도 15m 는 다가가야
  }
  _preDrop() {
    if (!this.pre) return;
    if (this.phase === "rest") {
      for (const a of this.list) if (a.alive) { a.remoteKill = true; this.combat.kill(a, null); }
      for (const b of this.extras) if (b.alive) this.combat.kill(b, null);
      this.extras.length = 0; for (const b of this.brains) b._cleanup(); this.brains = []; this.list = [];
    }
    this.pre = false; this.calmOn = false; this.preSay = null; this.preBoss = null; this.inb = null; this.inG = null;
  }
  _apos(a) { return a.unit && a.unit.group ? a.unit.group.position : a.pos; }
  // 살아 있는 조종사 자리 (나 + 협동 팀원, 관전 빼고)
  _pilots() {
    const L = [];
    if (!this.out) L.push(this.me.pos);
    if (this.co && this.ng.online) for (const p of this.ng.players()) if (!p.me && p.actor && p.actor.alive !== false && !this.ng.field(p.id, "out")) L.push(p.actor.pos);
    return L;
  }
  _nearP(P, q) { let d = 1e9; for (const p of P) d = Math.min(d, p.distanceTo(q)); return d; }
  _seenBy(P, q) { const col = this.s.world.col; for (const p of P) if (p.distanceToSquared(q) < 420 * 420 && col.visible(p, q, 2.5)) return true; return false; }
  // 미리 놓인 적을 발견했나 (0.2초마다): 조종사가 교전 거리 안에서 적을 본다. 바깥은 120m 안이면 가려 있어도, 지상 결전은 광장 높이에 올라와야
  _spotted(dt) {
    if ((this.agT -= dt) > 0) return false;
    this.agT = 0.2;
    const P = this._pilots(), R = this.agR || 230, tight = this.tight, S = this.st.surf ? this.surfDef : null;
    for (const p of P) {
      if (S && p.y < S.y - 4) continue;
      for (const a of this.list) {
        if (!a.alive) continue;
        const d = p.distanceTo(a.calmAt || this._apos(a));
        if (d > R) continue;
        if (!tight && d < Math.min(R, 120)) return true;
        if (lineOpen(this.combat, p, a)) return true;   // 표적 자신의 몸체·충돌체에는 가리지 않는다 (fairfire.js)
      }
    }
    return false;
  }
  // 협동 손님: 미리 놓인 적을 맞혔다고 방장에게 알리는 표시 (스테이지·지상 단계마다 다른 값)
  _agKey() { return this.si * 2 + (this.st && this.st.surfB ? 1 : 0) + 1; }
  // ── 증원·다음 파는 바깥에서 들어온다: 조종사 코앞·눈앞에는 나타나지 않는다 ──
  //  바깥: 모든 조종사에게서 150m 넘게 (미리 배치는 안 보이면 80m 부터) · 실내: 80m 넘게, 또는 안 보이는 곳(20m 넘게). 어기는 자리면 _inbound 가 고른 자리로 옮긴다
  _okSpot(q, P) {
    if (!P.length) return true;
    const d = this._nearP(P, q);
    if (this.tight) return d >= 80 || (d >= 20 && !this._seenBy(P, q));
    return d >= 150 || (!!this._sayQ && d >= 80 && !this._seenBy(P, q));   // 미리 배치(다음 구역이 가까울 때): 안 보이는 자리면 80m 부터
  }
  // C(구역·방)로 들어올 자리: 조종사에게서 MIN(바깥 150 · 실내 60)m 넘게, 되도록 안 보이는 곳, 그중 C 에 가깝고 조종사 반대편
  //  실내: 비행로 마디(터널 어귀·옆 방)만 고르고, 거기서 구역까지 비행로를 따라 들어오는 길(path)을 같이 준다. 바깥: 구역 둘레 고리(30~390m) + 비행로 마디. 좁은 지상 광장처럼 그만한 자리가 없으면 조종사에게서 가장 먼 자리
  _inbound(C, P, ground) {
    const w = this.s.world, tight = this.tight, MIN = tight ? 68 : 172, lim = w.size - 25, land = w.def.land ? (x, z) => w.def.land(x, z) : null, R = this.route, zi = this.st ? this.st.zi : undefined;
    const cand = []; let prev = null;
    if (R && zi !== undefined && R.zn[zi] !== undefined) {
      const dist = new Map([[R.zn[zi], 0]]), q = [[0, R.zn[zi]]]; prev = new Map();
      while (q.length) {
        q.sort((a, b) => b[0] - a[0]);
        const [d, i] = q.pop();
        if (d > dist.get(i) || d > 420) continue;
        if (d > 30) cand.push({ x: R.N[i].x, z: R.N[i].z, i });
        for (const [j, e] of R.E[i]) { const nd = d + e; if (nd < (dist.get(j) ?? 1e9)) { dist.set(j, nd); prev.set(j, i); q.push([nd, j]); } }
      }
    }
    const ring = (r0, r1, dr) => { for (let r = r0; r <= r1; r += dr) for (let k = 0; k < 16; k++) { const an = (k / 16) * Math.PI * 2 + r * 0.13; cand.push({ x: C.x + Math.cos(an) * r, z: C.z + Math.sin(an) * r, i: -1 }); } };
    const roads = !tight && ground && cand.length >= 4;   // 지상 유닛은 되도록 비행로(길) 마디에서 — 길을 따라 걸어 들어온다
    if (!tight && !roads) ring(30, 390, 30);
    const pick = () => {
      let best = null, bk = 1e9, alt = null, ak = 1e9, far = null, fd = -1, n = 0;
      for (const c of cand) c.g = Math.hypot(c.x - C.x, c.z - C.z);
      cand.sort((a, b) => a.g - b.g);
      for (const c of cand) {
        if (Math.abs(c.x) > lim || Math.abs(c.z) > lim || (land && !land(c.x, c.z))) continue;
        const p = new V3(c.x, ground ? w.h(c.x, c.z) + 4 : this._airY(c.x, c.z, tight ? 6 : 18), c.z);
        if (w.col.blocked(p, 2.5)) continue;
        const d = this._nearP(P, p); c.d = d;
        if (d > fd) { fd = d; far = c; }
        if (d < MIN) continue;
        const key = c.g - 0.25 * d;
        if (key < ak) { ak = key; alt = c; }
        if (key < bk && (tight || c.g <= 270) && n < 40) { n++; if (!this._seenBy(P, p)) { bk = key; best = c; } }
      }
      return best || alt || far;
    };
    let c = pick();
    if (roads && (!c || c.d < MIN)) { ring(30, 390, 30); c = pick(); }   // 길 마디에 마땅한 자리가 없으면 둘레에서
    if (!c && tight) { cand.length = 0; ring(30, 150, 20); c = pick(); }   // 비행로가 없는 실내 맵: 둘레에서
    if (!c) return null;
    const out = { x: c.x, z: c.z, path: null };
    if ((tight || ground) && c.i >= 0 && prev) {   // 마디 → 구역 쪽으로 비행로를 따라, C 에 가장 가까운 마디까지 → C
      const ch = []; for (let i = prev.get(c.i); i !== undefined; i = prev.get(i)) ch.push(R.N[i]);
      let cut = ch.length - 1, bd = 1e9; ch.forEach((n, k) => { const d = Math.hypot(n.x - C.x, n.z - C.z); if (d < bd) { bd = d; cut = k; } });
      out.path = ch.slice(0, cut + 1).map((n) => new V3(n.x, this._airY(n.x, n.z, 6), n.z));
      out.path.push(new V3(C.x, this._airY(C.x, C.z, 6), C.z));
    }
    return out;
  }
  // 함선은 궤도 중심 둘레(65~85m)를 돈다 → 궤도 중심을 가장 가까운 조종사 반대쪽으로 R m 더 민다 (맵 안)
  _shipOut(p, P, R = 90) {
    let n = null, nd = 1e9; for (const q of P) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < nd) { nd = d; n = q; } }
    if (!n || nd < 1) return p;
    const lim = this.s.world.size - 25;
    p.x = clamp(p.x + ((p.x - n.x) / nd) * R, -lim, lim); p.z = clamp(p.z + ((p.z - n.z) / nd) * R, -lim, lim);
    return p;
  }
  // 함선이 궤도에서 조종사 반대편에 나타나게 (궤도 각을 돌려 놓는다)
  _shipFar(a, P) {
    const u = a && a.unit; if (!u || !u.R || u.ang === undefined || !u.home) return;
    let n = null, nd = 1e9; for (const q of P) { const d = Math.hypot(q.x - u.home.x, q.z - u.home.z); if (d < nd) { nd = d; n = q; } }
    if (!n) return;
    u.ang = Math.atan2(u.home.z - n.z, u.home.x - n.x);
    u.group.position.x = u.home.x + Math.cos(u.ang) * u.R; u.group.position.z = u.home.z + Math.sin(u.ang) * u.R;
  }
  _inState(C) { return { C, P: this._pilots(), far: undefined, farG: undefined, gp: null }; }
  _inFar(S) { if (S.far === undefined) S.far = this._inbound(S.C, S.P) || null; return S.far; }
  // 공중 자리 p 가 코앞·눈앞이면 들어올 자리로 옮긴다 (p 를 고친다). 돌려주는 값: 실내에서 따라 들어올 길 (없으면 null)
  _inAir(p, S) {
    if (this._okSpot(p, S.P)) return null;
    const f = this._inFar(S); if (!f) return null;
    const w = this.s.world, y0 = p.y - w.flyH(p.x, p.z), k = this.tight ? 4 : 14;
    for (let i = 0; i < 6; i++) {   // 둘레에 조금씩 흩어 놓는다 (마지막은 그 자리 그대로)
      const x = f.x + (i < 5 ? (Math.random() - 0.5) * k : 0), z = f.z + (i < 5 ? (Math.random() - 0.5) * k : 0);
      if (w.def.land && !w.def.land(x, z)) continue;
      _v.set(x, this._airY(x, z, this.tight ? 6 : Math.max(12, y0)), z);
      if (w.col.blocked(_v, 2)) continue;
      p.copy(_v); break;
    }
    return this.tight ? (f.path ? f.path.slice() : null) : { over: S.C };   // 바깥: 스스로 날아오다 막히면 넘어온다 (_botGoal)
  }
  // 드론에게 들어올 길을 붙인다 (_inAir 가 돌려준 값): 실내 = 비행로 점들 · 바깥 = 구역 자리 (8초마다 살펴 막혀 있으면 _overPath)
  _inFly(a, path) {
    if (!a || !path) return;
    if (Array.isArray(path)) a.inPath = path; else a.inOver = { C: path.over, t: 0, d: Math.hypot(a.pos.x - path.over.x, a.pos.z - path.over.z) };
  }
  // 바깥: 건물·능선 뒤에서 나온 드론이 구역으로 넘어오는 길 — 구역까지 곧게 트인 가장 낮은 높이로 올라가 넘어온다
  _overPath(p, C) {
    const w = this.s.world, col = w.col, y0 = Math.max(p.y, w.h(C.x, C.z) + 20), top = (w.ceiling || 400) - 16;
    let a = null, b = null;
    for (const H of [0, 25, 55, 90, 130]) {
      const y = Math.min(y0 + H, top); a = new V3(p.x, y, p.z); b = new V3(C.x, y, C.z);
      if (col.visible(a, b, 3)) return H ? [a, b] : [b];
      if (y >= top) break;
    }
    return [a, b];
  }
  // 지상 자리 g 가 코앞·눈앞이면 들어올 자리 둘레의 평평한 곳으로 (새 V3)
  //  S.gp: 그 자리에서 구역까지 걸어 들어올 길 (유닛을 만든 뒤 _inWalk 로 붙인다)
  _inGround(g, S, need = 6) {
    S.gp = null;
    _v.copy(g); _v.y += 3;
    if (this._okSpot(_v, S.P)) return g;
    if (S.farG === undefined) S.farG = this._inbound(S.C, S.P, true) || null;
    const f = S.farG; if (!f) return g;
    const q = this.combat.units.groundSpot(f.x, f.z, this.tight ? 6 : 12, need, Math.random).clone();
    _v.copy(q); _v.y += 3;
    if (this._nearP(S.P, _v) <= this._nearP(S.P, g)) return g;
    S.gp = f.path ? f.path.slice() : [new V3(S.C.x, 0, S.C.z)];
    return q;
  }
  _inWalk(a, path) { if (a && a.unit && path && path.length) (this.inG || (this.inG = [])).push({ u: a.unit, P: path, t: 0, ref: a.unit.group.position.clone() }); }
  // 멀리 놓인 지상 유닛: 표적이 없을 동안 길(비행로 마디)을 따라 구역으로 걸어 들어온다. 6초 동안 3m 도 못 가면 그 점은 건너뛴다
  _inGTick(dt) {
    for (const o of this.inG) {
      const u = o.u, g = u.group.position;
      if (u.dead || !u.root.alive || !o.P.length) { o.done = true; continue; }
      if (u.root.calm || u.target) continue;
      const p = o.P[0];
      if (Math.hypot(p.x - g.x, p.z - g.z) < 12) { o.P.shift(); o.t = 0; o.ref.copy(g); continue; }
      if ((o.t += dt) > 6) { if (g.distanceTo(o.ref) < 3) o.P.shift(); o.t = 0; o.ref.copy(g); continue; }
      if (!u.goal) u.goal = new V3();
      u.goal.set(p.x, 0, p.z); u.goalT = 14; u.stuck = Math.min(u.stuck || 0, 1.2);
    }
    this.inG = this.inG.filter((o) => !o.done);
  }
  // 바깥에서 나온 드론이 구역으로 들어오는 길: 실내는 비행로(터널)를 따라, 바깥은 건물·능선을 넘어 (표적이 110m 안에서 보이면 그때부터 싸운다 · 45초가 지나면 그만)
  _botGoal(a) {
    if (a.calm) return null;
    const ai = a.ai, t = ai && ai.target, O = a.inOver;
    if (O && !a.inPath) {   // 바깥: 8초 동안 구역 쪽으로 25m 도 못 왔고 표적도 안 보이면 넘어오는 길을 준다
      if (t && ai.los) { a.inOver = null; return null; }
      if ((O.t += 0.3) < 8) return null;
      const d = Math.hypot(a.pos.x - O.C.x, a.pos.z - O.C.z);
      if (d < 60) { a.inOver = null; return null; }
      if (d > O.d - 25) { a.inPath = this._overPath(a.pos, O.C); a.inOver = null; } else { O.t = 0; O.d = d; return null; }
    }
    const P = a.inPath; if (!P) return null;
    if ((a.inT = (a.inT || 0) + 0.3) > 45 || (t && ai.los && t.pos.distanceTo(a.pos) < 110)) { a.inPath = null; return null; }
    while (P.length && Math.hypot(P[0].x - a.pos.x, P[0].z - a.pos.z) < 10 && Math.abs(P[0].y - a.pos.y) < 14) P.shift();
    if (!P.length) { a.inPath = null; return null; }
    return P[0];
  }
  // 스테이지 출발점: 구역 중심에서 비행로를 거슬러 60m(공성 140m) 떨어진 곳, 구역을 바라본다. 막혀 있으면 위로
  _startPos() {
    const w = this.s.world, to = this.target, st = this.st, W = this.wps || [], D = Math.max(st.type === "siege" ? this.sgR + 82 : 60, this.bar ? this.bar.R + 26 : 0);   // 장벽이 있으면 그 바깥
    if (st.surf) { const S = this.surfDef, p = new V3(S.sp[0], S.y + 12, S.sp[1]); return { pos: p, yaw: Math.atan2(-(to.x - p.x), -(to.z - p.z)) }; }   // 지상 출구 광장: 수직구 꼭대기 옆
    const pts = [this.wpFrom || this.cur].concat(W.slice(0, -1)).concat([to]);   // 출발 → 꺾은 점들 → 구역
    let p = null, need = D;
    for (let i = pts.length - 1; i > 0 && !p; i--) {
      const a = pts[i], b = pts[i - 1], L = Math.hypot(a.x - b.x, a.z - b.z);
      if (L >= need) { const k = need / Math.max(L, 1e-3); p = new V3(a.x + (b.x - a.x) * k, 0, a.z + (b.z - a.z) * k); } else need -= L;
    }
    if (!p) {   // 길이 짧으면 출발 쪽(없으면 기지 쪽 축) 방향으로
      const d = new V3(this.cur.x - to.x, 0, this.cur.z - to.z); if (d.lengthSq() < 1) d.copy(this.axis).negate(); d.setY(0).normalize();
      p = new V3(to.x + d.x * D, 0, to.z + d.z * D);
    }
    if (this.bar) {   // 비행로가 휘어 장벽 안쪽으로 들어오면, 구역 중심에서 바깥으로 밀어낸다
      const C = this.bar.C, need = this.bar.R + 24, dx = p.x - C.x, dz = p.z - C.z, d = Math.hypot(dx, dz);
      if (d < need) { const k = d > 1 ? 1 / d : 0, ux = k ? dx * k : Math.cos(this.bar.a0), uz = k ? dz * k : Math.sin(this.bar.a0); p.x = C.x + ux * need; p.z = C.z + uz * need; }
    }
    const lim = w.size - 20; p.x = clamp(p.x, -lim, lim); p.z = clamp(p.z, -lim, lim);
    p.y = w.h(p.x, p.z) + (st.type === "infil" ? 8 : 14);   // 침투: 레이더 아래로 낮게
    for (let i = 0; i < 16 && w.col.blocked(p, 2.5); i++) p.y += 3;
    return { pos: p, yaw: Math.atan2(-(to.x - p.x), -(to.z - p.z)) };
  }
  // 구역 진입 반경 (수평 거리, 높이는 상관없음): 장소 반경의 1.2배(최소 45m) · 결전장 80m · 공성 130m
  _enterR() {
    const st = this.st;
    if (st.type === "siege") return this.sgR + 72;
    if (st.type === "final") return 80;
    const z = this.zones && st.zi !== undefined ? this.zones[st.zi] : null;
    return Math.max(45, ((z && z.r) || 30) * 1.2);
  }
  // 이동 안내판의 남은 거리: 지상 결전에 지하에 있으면 수직구를 거치는 길 거리(수직구까지 + 오르는 높이 + 지상에서 구역까지)
  _left(p) {
    const st = this.st, S = this.surfDef, R = this.enterR || 50;
    if (st && st.surf && S && p.y < S.y - 4) { const sh = S.shaft; return Math.max(0, Math.round(Math.hypot(p.x - sh.x, p.z - sh.z) + (S.y - p.y) + Math.hypot(this.target.x - sh.x, this.target.z - sh.z) - R)); }
    return Math.max(0, Math.round(this._dz(p) - R));
  }
  _dz(p) { return this.st && this.st.surf && p.y < this.surfDef.y - 4 ? 1e4 : Math.hypot(p.x - this.target.x, p.z - this.target.z); }   // 지상 최종전: 광장 높이까지 올라와야 구역 안
  // 누군가 구역에 들어섰나 (협동: 방장이 모든 팀원의 위치로 판정 — 아무나 먼저 들어가면 모두 시작)
  _anyIn() {
    const me = this.me, R = this.enterR || 50;
    if (me.alive && !this.out && this._dz(me.pos) < R) return true;
    if (this.co && this.ng.online) for (const p of this.ng.players()) if (!p.me && p.actor && p.actor.alive !== false && !this.ng.field(p.id, "out") && this._dz(p.actor.pos) < R) return true;
    return false;
  }
  // 경유 구역 안내: 아직 안 들른 경유지가 있으면 그곳이 지금 목표 (가까워지면 다음)
  viaGoal() {
    const st = this.st, me = this.me;
    if (!st || !st.via || !st.via.length || !this.zones || this.phase !== "rest") return null;
    while ((this.viaI || 0) < st.via.length) {
      const zi = st.via[this.viaI], z = this.zones[zi];
      if (Math.hypot(z.x - me.pos.x, z.z - me.pos.z) < 60) { this.viaI++; continue; }
      if (!this._viaP || this._viaP.zi !== zi) this._viaP = { zi, p: new V3(z.x, this.s.world.h(z.x, z.z) + 8, z.z), nm: z.name };
      return this._viaP;
    }
    return null;
  }
  // 이동 안내: 비행로 꺾은 점을 차례로 (가까워지면 다음 점), 마지막은 구역
  _guide() {
    const W = this.wps, me = this.me;
    if (!W || !W.length) return this.target;
    while (this.wpi < W.length - 1 && Math.hypot(me.pos.x - W[this.wpi].x, me.pos.z - W[this.wpi].z) < 45 && (!W[this.wpi].up || Math.abs(me.pos.y - W[this.wpi].y) < 14)) this.wpi++;   // up: 수직구 점은 높이까지 맞아야 다음
    return W[this.wpi];
  }
  // 구역 진입 → 시작. 순간 이동은 없다. 윙맨이 화면 밖으로 멀리(220m+) 처져 있으면 내 뒤로 불러온다 (협동: 각자 자기 윙맨만)
  _launch() {
    if (this.phase !== "rest") return;
    if (this.shop) this.shop.close();
    const me = this.me, w = this.s.world, cam = this.s.camera;
    const yaw = Math.atan2(-(this.target.x - me.pos.x), -(this.target.z - me.pos.z));
    const rt = new V3(Math.cos(yaw), 0, -Math.sin(yaw)), bk = new V3(Math.sin(yaw), 0, Math.cos(yaw));   // 오른쪽 · 뒤쪽
    let i = 0;
    for (const b of this.combat.actors) {
      if (b.kind !== "bot" || b.team !== me.team || b.remote || !b.ai || b.ai.leader !== me) continue;
      const k = i++;
      if (!b.alive || this.out || !me.alive || (b.pos.distanceTo(me.pos) < 220 && !(this.st.surfB && b.pos.y < this.surfDef.y - 4))) continue;   // 지상 결전: 지하에 처진 윙맨도 불러온다
      const p = me.pos.clone().addScaledVector(rt, (k % 2 ? 1 : -1) * (6 + 3 * (k >> 1))).addScaledVector(bk, 30 + 3 * (k >> 1));
      if (cam && _v.copy(p).sub(cam.position).dot(new V3(0, 0, -1).applyQuaternion(cam.quaternion)) > 0) p.addScaledVector(bk, 30);   // 되도록 화면 뒤쪽에서
      p.y = Math.max(p.y, w.h(p.x, p.z) + 8);
      for (let j = 0; j < 8 && w.col.blocked(p, 1.8); j++) p.y += 3;
      b.pos.copy(p); b.vel.set(0, 0, 0); if (b.model) b.model.position.copy(p);
      b.ai.goal = null; b.ai.roam = null;
    }
    this._enter();
  }
  // 이동 경로: 비행로를 따르는 꺾은 점(this.wps). 화면 화살표·서브미션이 이 길을 따른다
  _routeTo(from, to, prevZi) {
    const w = this.s.world, st = this.st;
    let path = this.route && st.zi !== undefined ? this.route.path(from.x, from.z, st.zi, prevZi) : [[to.x, to.z]];
    const vias = [];   // 경유 구역(줄거리 기동 경로): 경유지를 차례로 거쳐 목표로
    this.viaI = 0;
    if (this.route && st.zi !== undefined && st.via && st.via.length && !st.surf) {
      path = []; let x = from.x, z = from.z, pz = prevZi;
      for (const vi of [...st.via, st.zi]) {
        const seg = this.route.path(x, z, vi, pz);
        for (const q of seg) path.push(q);
        if (vi !== st.zi) vias.push([path.length - 1, this.zones[vi].name]);
        const l = seg[seg.length - 1]; x = l[0]; z = l[1]; pz = vi;
      }
    }
    this.wps = path.map(([x, z]) => new V3(x, w.h(x, z), z));
    for (const [i, nm] of vias) this.wps[i].nm = nm;
    this.wps[this.wps.length - 1] = to.clone();
    if (st.surf) {   // 지상 출구 광장: 저류조(수직구와 가장 가까운 구역)까지 비행로 → 수직구 밑 → 꼭대기 → 요새
      const S = this.surfDef, sh = S.shaft, Z = this.zones || [];
      let zi = Z.findIndex((z) => z.name === sh.via), bd = 1e9;   // 수직구로 이어진 구역 (없으면 가장 가까운 곳)
      if (zi < 0) Z.forEach((z, i) => { const d = Math.hypot(z.x - sh.x, z.z - sh.z); if (d < bd) { bd = d; zi = i; } });
      const pre = zi >= 0 && this.route ? this.route.path(from.x, from.z, zi, prevZi) : [];
      this.wps = pre.map(([x, z]) => new V3(x, w.h(x, z, sh.y0), z));   // y: 지하 층의 바닥 (지상 결전 동안 w.h 는 지상 바닥을 준다)
      if (sh.door) this.wps.push(new V3(sh.door[0], w.h(sh.door[0], sh.door[1], sh.y0) + 6, sh.door[1]));   // 수직구 입구 (저류조 쪽)
      const b = new V3(sh.x, sh.y0 + 9, sh.z), t = new V3(sh.x, S.y + 10, sh.z); b.up = true; t.up = true;
      this.wps.push(b, t, to.clone());
    }
    this.wpi = 0;
    let L = 0, q = from; this.wpL = this.wps.map((p) => { L += Math.hypot(p.x - q.x, p.z - q.z); q = p; return L; });
    this.wpFrom = from.clone();
    this.wpM = null;   // 이동 구간이 없어져 꺾은 점 고리는 띄우지 않는다
  }
  // 목표 위치 표시: 구역 둘레 땅에 세운 낮은 표시등 (빛 기둥 없음 — 적을 가리지 않는다). 방향·거리는 화면 표시와 바닥 안내선이 맡는다
  _pillar(to, col, main, list = this.gfx) {
    const w = this.s.world, sp = w.def.space ? w.def.space(to.x, to.z) : null, R = Math.min(main ? 30 : 9, sp ? sp.w * 0.32 : 99), n = main ? 20 : 8, P = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, x = to.x + Math.cos(a) * R, z = to.z + Math.sin(a) * R, y = w.h(x, z); if ((w.waterY !== undefined && y <= w.waterY) || (w.def.land && !w.def.land(x, z)) || w.col.solidAt(new V3(x, y + 1.2, z), 0.4)) continue; P.push([x, y, z]); }
    const m4 = new THREE.Matrix4(), k = main ? 1.5 : 1, add = (geo, mat, dy) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, P.length)); m.count = P.length; P.forEach(([x, y, z], i) => m.setMatrixAt(i, m4.makeTranslation(x, y + dy * k, z))); m.frustumCulled = false; w.scene.add(m); list.push(m); return m; };
    add(new THREE.CylinderGeometry(0.14 * k, 0.3 * k, 1.5 * k, 6), new THREE.MeshLambertMaterial({ color: 0x2c3138 }), 0.75);
    return add(new THREE.CylinderGeometry(0.34 * k, 0.34 * k, 0.4 * k, 8), new THREE.MeshBasicMaterial({ color: col, fog: false }), 1.7);
  }
  // 본진 앞 결전장: 붉은 고리·신호탑·붉은 안개
  _arena() {
    if (this.arena) return;
    const w = this.s.world, C = this.target;
    const ring = new THREE.Mesh(new THREE.RingGeometry(68, 72, 64), new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(C.x, C.y + 0.8, C.z); w.scene.add(ring); this.arena = [ring];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, x = C.x + Math.cos(a) * 70, z = C.z + Math.sin(a) * 70, y = w.h(x, z);
      const py = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.2, 26, 8), new THREE.MeshLambertMaterial({ color: 0x2a2f3a, emissive: 0x220406 })); py.position.set(x, y + 13, z); w.scene.add(py);
      const lt = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a2a).multiplyScalar(2) })); lt.position.set(x, y + 27, z); w.scene.add(lt);
      this.arena.push(py, lt);
    }
    this._redFog();
  }
  _redFog() { const sc = this.s.world.scene; if (!this.fog0 && sc.fog && sc.fog.color) { this.fog0 = sc.fog.color.clone(); sc.fog.color.lerp(new THREE.Color(0x3a0a10), 0.45); } }
  _dispose(list) { for (const m of list) { this.s.world.scene.remove(m); m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } list.length = 0; }
  _clearGfx() { this._barFree(); this._evtOff(); this._dispose(this.gfx); this.zoneM = null; this.sent = null; this.bubble = null; if (this.inf) { this.inf.dispose(); this.inf = null; } }

  // ── 무전: 사령부가 다음 임무를 내린다 (화면 카드 없이, 스토리 무전 패널에 한 줄씩) ──
  // 새 명령이 오면 아직 안 나온 앞 무전은 버린다 (밀려서 늦게 나오지 않게)
  _say(lines, delay = 0.6) {
    if (this._sayQ) { this._sayQ.push([lines, delay]); return; }   // 미리 배치 중: 교전 시작 때 낸다
    const cfg = this.s.cfg, now = this.time;
    const R = (cfg.radio = (cfg.radio || []).filter(([at]) => at <= now && at + 4.6 > now));
    const out = [];
    for (const L of lines) {
      if (!L) continue;
      const part = []; let cur = "";
      for (const w of String(L).split(" ")) { if (cur && (cur + " " + w).length > 27) { part.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }
      if (cur) { if (part.length && cur.length < 8) part[part.length - 1] += " " + cur; else part.push(cur); }
      out.push(...part);
    }
    let t = Math.max(now + delay, R.length ? R[R.length - 1][0] + 4.6 : 0);
    for (const line of out) { R.push([t, RADIO_WHO, line]); t += 4.6; }
    this.s.game.sound.play("radio", 0.5);
  }
  _orders(si) {
    if (this.comms && this.comms.on) return;   // 진영 작전은 두 대원이 이미 말해 준다 (같은 말을 두 번 하지 않는다)
    const st = this.st, M = MT[st.type];
    // 진영 진행: 사령부 무전 패널(아래 가운데) 대신 통신 한 줄 — 첫 스테이지는 작전 목적(이야기), 그 뒤는 지휘관이 다음 구역을 한 줄로 (strikecomms.js)
    if (this.comms) { if (si === 0 && !st.surfB) this.comms.ev("start"); else this.comms.ev("order", { type: st.type, name: st.name, last: !!(st.last || st.surfA || st.surfB), si }); return; }
    if (st.surfA) return this._say(["구역 확보. 마지막 관문, 빗물 저류조로 이동하라. 지하에 남은 적 병력을 모두 쓸어내라.", "저류조를 비우면 비상 수직구로 지상에 오른다. 적 본진은 지상이다."]);
    if (st.surfB) return this._say(["저류조 확보. 지상으로, 저류조 동쪽 비상 수직구. 잠시 정비하고 올라가라.", st.type === "siege" ? "지상에 오르는 즉시 공성 개시. 외곽 방공 포대부터." : "지상에 오르는 즉시 최종 결전. 전 화력 집중."]);
    if (st.last) return this._say([st.type === "siege" ? "구역 확보. 적 본진 요새로 이동하라. 들어서는 즉시 공성 개시, 외곽 방공 포대부터." : "구역 확보. 적 본진 성문 앞으로 이동하라. 마지막 결전, 전 화력 집중."]);
    const open = si === 0 ? "작전 개시." : this.rp(["구역 확보 확인.", "잘했다. 쉴 틈 없다.", "정찰 보고 들어왔다.", "확보 확인. 곧바로 이동."]);
    const goal = String(st.goal || M.desc).split(/\.\s*/).filter(Boolean).map((x) => x + ".");
    const SV = this.s.world.stage;   // 단계별 변형: 단계 이름 + 단계 브리핑 (없으면 맵 이야기)
    const intro = si === 0 ? [`미션 ${this.op.n}, ${this.op.name}${SV && SV.name ? ` — ${SV.name}` : ""}.`, (SV && SV.brief) || STORY[this.cmap] || OP_TEXT[this.op.n - 1] || ""] : [];   // 첫 브리핑도 따로 띄우지 않고 무전으로
    this._say([...intro, `${open} ${M.name} 임무, 목표 ${st.name}. 놈들이 먼저 자리를 잡았다. 조심해서 붙어.`, ...goal], si === 0 ? 1.5 : 0.4);
  }

  // ── 교전 ──
  _enter() {
    if (this.phase !== "rest") return;
    if (this.bar) { if (!this.bar.open) this._barOpen(true); else this._barFree(); }   // 장벽이 안 풀렸는데 교전이 시작되면(시험·협동) 곧바로 거둔다
    if (!this.pre) this._prePlace();   // (미리 놓지 못했으면 지금)
    { const pil = [], keep = []; for (const m of this.gfx) (m.userData.pil ? pil : keep).push(m); this._dispose(pil); this.gfx.length = 0; this.gfx.push(...keep); }   // 빛 기둥만 거둔다
   
    this.phase = "fight"; this.pre = false; this.calmOn = false; this.agHit = false;
    for (const a of this.list) {
      a.calm = false; if (a.ai) a.ai.think = 0;
      if (a.calmHome) { if (a.ai && !a.unit) { a.ai.home = a.calmHome; a.ai.roam = null; } else if (a.unit && a.unit.home) a.unit.home.copy(a.calmHome); a.calmHome = null; }
    }
    this._evtStart();   // 구역 이벤트 (strikemissions.js)
    if (this.perks) this.perks.newStage();   // 내구도 15: 최후의 버팀은 스테이지마다 1번
    if (this.sub && !this.sub.done) { for (const it of this.sub.items) if (it.a && it.a.alive) this.combat.removeActor(it.a); this.sub.done = true; }
    const T = this.st.type;
    if (this.st.surfB) { this.s.world.def._surf = true; this._surfPurge(new Set(this.list)); }   // 지상 결전: 지하 잔당 정리 (협동 손님도) — 지상에 미리 놓인 적은 빼고
    const line = this.st.surfB ? (T === "siege" ? "⚠ 지상 공성전 개시 — 외곽 방공 포대부터 부숴라" : "⚠ 지상 출구 광장 — 최종 결전") : { destroy: `파괴 개시 — ${(this.st.dev && this.st.dev.n) || "약점"}(빛나는 표적)을 모두 부숴라`, chain: `연쇄 폭파 — ${(this.st.dev && this.st.dev.n) || "표적"}을 1번부터 차례로! 다음 표적까지 시간 제한`, hold: `장치 사수 — ${(this.st.dev && this.st.dev.n) || "장치"}을 노리는 적을 막아라. 버티거나 처치 점수를 채워라`, breach: `방화문 돌파 — ${(this.st.dev && this.st.dev.n) || "방화문"}을 차례로 열고 안쪽 목표를 부숴라`, collapse: `붕괴 터널 탈출 — ${(this.st.dev && this.st.dev.n) || "표적"}을 부수고 무너지는 터널을 빠져나와라`, train: `장갑 열차 추격 — ${(this.st.dev && this.st.dev.n) || "장갑 열차"}를 맨 뒤 차량부터 부숴라`, infil: "침투 개시 — 붉은 기둥(레이더 탐지권) 안에서는 낮게! 데이터 노드를 모두 파괴", seize: "거점 방어 — 몰려오는 적을 막아라! 버티거나, 처치 점수를 채워라", fight: `들켰다! · ${this.st.name}`, final: "⚠ 적 본진 성문 앞 — 최종 결전", siege: "⚠ 공성전 개시 — 외곽 방공 포대부터 부숴라" }[T];
    if (T === "fight" && this.st.surfA) this.s.hud.toast("지하부터 싹 비우자", MT[T].css, 3, 24);
    if (T !== "fight") this.s.hud.toast("들켰다!", "#ff8a3a", 2.2, 24);
    this.s.hud.toast(line || `${MT[T].name} 개시`, MT[T].css, 3, 26);
    this.s.game.sound.play("warn");
    if (this.comms && !this.st.surfB) this.comms.ev("enter", { type: T });
    // 미리 놓을 때 미뤄 둔 무전·보스 등장 연출
    { const Q = this.preSay; this.preSay = null; if (Q) for (const [L, d] of Q) this._say(L, d); }
    { const B = this.preBoss; this.preBoss = null; if (B && B[0][0] && B[0][0].alive) { B[0][0].introWake = true; this._bossAnnounce(B[0], B[1], B[2]); } }   // introWake: 이미 서 있던 보스는 제자리에서 깨어나는 등장 동작 (bossintro.js)
  }
  _rng(extra = 0) { const r = (this.R = mul32((this.seed ^ (this.si * 7919 + this.wave * 104729 + extra * 31337)) >>> 0)); this.rr = (a, b) => a + r() * (b - a); this.rp = (L) => L[Math.floor(r() * L.length)]; }
  _rngS(x) { const r = (this.R = mul32((this.seed ^ Math.imul(x, 2654435761)) >>> 0)); this.rr = (a, b) => a + r() * (b - a); this.rp = (L) => L[Math.floor(r() * L.length)]; }
  // 전차가 들어서기엔 좁은가: 둘레 10m 고리 여덟 곳 가운데 셋 넘게 막혔거나, 땅이 물이거나 가파르면
  _narrowAt(p) {
    const w = this.s.world, g = this._gs(p.x, p.z, 30, 9);
    if (w.waterY !== undefined && g.y <= w.waterY + 0.6) return true;
    let b = 0, y = g.y + 4;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (w.col.blocked(new V3(g.x + Math.cos(a) * 10, y, g.z + Math.sin(a) * 10), 3)) b++; }
    return b >= 3;
  }
  _gs(x, z, rad, need) { return this.combat.units.groundSpot(x, z, rad, need, this.R || Math.random); }
  // 실내 규칙이 걸리는가: 실내 맵이고 지상 광장 최종전이 아닐 때
  get tight() { return !!this.indoor && !(this.st && this.st.surf); }
  _space(x, z) { return indoorSpace(this.s.world, x, z); }
  // 실내: 공중 자리 높이를 천장 아래로 (want = 바닥 위 원하는 높이)
  _airY(x, z, want) {
    const gy = this.tight ? this.s.world.h(x, z) : this.s.world.flyH(x, z);   // 허공 위에서는 가까운 땅 높이
    if (!this.tight) { const wy = this.s.world.waterY; return (wy !== undefined && gy < wy ? wy : gy) + want; }   // 물 위로만 (물속에 나타나지 않게)
    const sp = this._space(x, z);
    return sp ? sp.floor + Math.max(3, Math.min(want, (sp.ceil - sp.floor) * 0.55)) : gy + want;
  }
  // 실내: 유닛 배율을 그 자리 방 크기에 맞춘다 (천장 높이 40% · 좁은 쪽 폭 30%)
  _fit(type, scale, p) {
    if (!this.tight) return scale;
    const D = UNIT_DIM[type], sp = this._space(p.x, p.z);
    if (!D || !sp) return scale;
    return Math.max(0.45, Math.min(scale, (0.4 * (sp.ceil - sp.floor)) / D[0], (0.3 * sp.w) / D[1]));
  }
  get lvl() { return this.op.hp * (1 + Math.max(0, this.si) * 0.06); }
  _lift(g) {
    if (!this._liftAll || !g) return;
    g.traverse((o) => { if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.emissive || o.material.vertexColors || o.material.blending === THREE.AdditiveBlending) return; const m = o.material.clone(); m.emissive = o.material.color.clone().multiplyScalar(0.42).add(new THREE.Color(0x1a2030)); o.material = m; });
  }

  _spawnBoss(key, isBoss, final, at) {
    if (this.tight) return this._spawnIndoor(isBoss, final, at);   // 실내: 방에 맞는 실내 보스 (함선·거대로봇 대신)
    this._rng(); const rnd = this.rr;
    const c = this.combat, C = at || this.target, B = BOSS[key], lvl = this.lvl * (key === "twin" && isBoss && this.op.n > 15 ? 1.7 : 1);
    const n = B.n || 1, out = [], S = this._inState(C);
    // 코앞·눈앞(150m 안)이면 구역 바깥쪽에서 등장: 지상 보스는 걸어 들어오고(_bossIn), 함선은 궤도 중심이 구역으로 옮겨 오고, 비행 보스는 날아온다
    let ox = 0, oz = 0, moved = false;
    { const q = new V3(C.x + this.axis.x * 30, 0, C.z + this.axis.z * 30); q.y = this.s.world.h(q.x, q.z) + 12; const f = this._okSpot(q, S.P) ? null : this._inFar(S); if (f) { ox = f.x - q.x; oz = f.z - q.z; moved = true; } }
    for (let i = 0; i < n; i++) {
      let a;
      const px0 = C.x + this.axis.x * 30 + (i - (n - 1) / 2) * 26, pz0 = C.z + this.axis.z * 30 + rnd(-6, 6), px = px0 + ox, pz = pz0 + oz;
      if (B.unit) {
        const ship = SHIPS.has(B.unit), need = Math.min(6 + (B.scale || 1) * 6, this.st && this.st.surf ? 12 : 99);
        let g = ship ? new V3(px, this.s.world.flyH(px, pz), pz) : this._gs(px0, pz0, 50, need).clone();   // 지상 광장은 좁다
        if (!ship && moved) g = this.combat.units.groundSpot(px, pz, 24, need, Math.random).clone();
        if (ship && moved) { this._shipOut(g, S.P); g.y = this.s.world.flyH(g.x, g.z); }
        if (ship) g.y += 38;
        a = c.units.spawn(B.unit, { pos: g, near: true, home: g.clone(), hp: B.hp * lvl * (this.tier.bossK || 1), scale: B.scale, rank: isBoss ? 14 + this.si : 8 + this.si, name: B.name });
        if (a) this._lift(a.unit.group);
        if (a && ship && moved) this._shipFar(a, S.P);
      } else { const p = new V3(px, this.s.world.flyH(px, pz) + 24, pz); a = c.spawnBot({ kind: B.bot, team: 1, pos: p, temp: true, hpScale: B.hp * lvl * (this.tier.bossK || 1), name: B.name, rank: isBoss ? 14 : 9 }); if (a) { a.ai.home = C; if (B.bot === "gunship") { a.model.scale.multiplyScalar(1.35); c.fitBody(a); } } }
      if (!a) continue;
      a.name = (final && B.fname) || B.name; a.multi = n > 1;   // 여러 마리여도 이름에 숫자를 붙이지 않는다
      if (isBoss) a.isStageBoss = true; else a.isMidBoss = true;
      if (a.unit) for (const q of a.unit.parts) { q.noTarget = true; q.bossPart = a; }
      if (final) { a.stBoss = true; const F = this.camp && finalPick(this.camp.id, this.op.n, this.s.map.id); if (F && F.name) { a.finDef = F.key; a.name = F.name; } }   // 미션마다 다른 최종 보스 (작전 화면 홀로그램과 같다)
      (a.unit ? a.unit.group : a.model).userData.rust = true;   // 모든 보스·중간 보스: 어둡고 녹슨 외피
      const type = B.unit ? (SHIPS.has(B.unit) ? "ship" : "ground") : "air";
      const br = new BossBrain(this, a, type, { center: C, stage: isBoss, extras: this.extras, R: this.st && this.st.surf ? 30 : undefined });   // 지상: 요새 안뜰 둘레에서
      if (moved && type === "ground") { br.farT = 0; br.farD = Math.hypot(ox, oz) + 30; }
      this.brains.push(br);
      out.push(a);
    }
    if (final && this.op.escort && !this.indoor) { const p = C.clone().addScaledVector(this.axis, 70); p.y = this.s.world.flyH(p.x, p.z) + 42; this._inAir(p, S); const a = c.units.spawn("cruiser", { pos: p, near: true, hp: 1.2 * lvl, rank: 16, name: "호위 순양함" }); if (a) { a.name = "호위 순양함"; a.isMidBoss = true; this.brains.push(new BossBrain(this, a, "ship", { center: C, extras: this.extras })); out.push(a); } }
    out.push(...this._escorts(C, isBoss, rnd, lvl));
    this._bossAnnounce(out, isBoss, final);
    return out;
  }
  _escorts(C, isBoss, rnd, lvl) {
    const c = this.combat, out = [], S = this._inState(C);
    for (let i = 0; i < 2; i++) { const q = C.clone().add(new V3(rnd(-40, 40), 0, rnd(-40, 40))); if (this.indoor && this.s.world.def.land && !this.s.world.def.land(q.x, q.z)) { q.x = C.x + rnd(-6, 6); q.z = C.z + rnd(-6, 6); } q.y = this._airY(q.x, q.z, rnd(18, 28)); const path = this._inAir(q, S), e = c.spawnBot({ kind: isBoss ? "ace" : "grunt", team: 1, pos: q, temp: true, hpScale: lvl }); if (e) { e.ai.home = C; this._inFly(e, path); out.push(e); } }
    return out;
  }
  // 실내 보스 (bossdefs.js INDOOR): 천장 거미·굴착 드릴은 중전차 차체, 드론 모함은 강습선 차체를 갈아입힌다. 방어망 코어는 따로 짓는다
  _spawnIndoor(isBoss, final, at) {
    this._rng(); const rnd = this.rr;
    const c = this.combat, w = this.s.world, C = at || this.target, lvl = this.lvl;
    const dk = final ? "lord_i" : indoorPick(this, isBoss || final, this.R), D = BDEFS[dk];
    if (D.grid) return this._spawnGrid(dk, isBoss, final, C);
    const hpK = (D.hp || 1) * (final ? 1.35 : 1) * lvl * (this.tier.bossK || 1), px = C.x + this.axis.x * 16, pz = C.z + this.axis.z * 16, P = this._pilots();
    let a = null;
    if (D.type === "air") {
      const g = this._roomFar(this._gs(px, pz, 40, 6).clone(), C, P, 6);
      a = c.spawnBot({ kind: "gunship", team: 1, pos: new V3(g.x, this._airY(g.x, g.z, 22), g.z), temp: true, hpScale: hpK, name: D.noun, rank: isBoss ? 14 : 9 });
      if (a) a.ai.home = C;
    } else {
      const g = this._roomFar(this._gs(px, pz, 50, 9).clone(), C, P, 9);
      a = c.units.spawn("heavytank", { pos: g, near: true, home: g.clone(), hp: hpK, rank: isBoss ? 14 + this.si : 8 + this.si, name: D.noun });
    }
    const out = [];
    if (a) {
      a.indoorDef = dk; a.name = D.noun;
      if (isBoss) a.isStageBoss = true; else a.isMidBoss = true;
      if (a.unit) for (const q of a.unit.parts) { q.noTarget = true; q.bossPart = a; }
      if (final) a.stBoss = true;
      this.brains.push(new BossBrain(this, a, D.type === "air" ? "air" : "ground", { center: C, stage: isBoss || final, extras: this.extras }));
      out.push(a);
    }
    out.push(...this._escorts(C, isBoss, rnd, lvl));
    this._bossAnnounce(out, isBoss, final);
    return out;
  }
  // 실내 보스 자리 g 가 조종사 코앞·눈앞이면: 구역 방 안(가운데에서 보이는 곳)에서 조종사에게 가장 먼 평평한 자리로
  _roomFar(g, C, P, need) {
    _v.copy(g); _v.y += 4;
    if (this._okSpot(_v, P)) return g;
    const w = this.s.world, sp = this._space(C.x, C.z), R = Math.min(45, Math.max(12, sp ? sp.w * 0.4 : 24)), c0 = new V3(C.x, w.h(C.x, C.z) + 4, C.z);
    let best = g, bd = this._nearP(P, _v);
    for (const r of [R, R * 0.6]) for (let k = 0; k < 8; k++) {
      const an = (k / 8) * Math.PI * 2, x = C.x + Math.cos(an) * r, z = C.z + Math.sin(an) * r;
      if (w.def.land && !w.def.land(x, z)) continue;
      const q = this.combat.units.groundSpot(x, z, 5, Math.min(need, 5), Math.random).clone(); _v.copy(q); _v.y += 4;
      if (Math.abs(q.y - w.h(C.x, C.z)) > 4 || w.col.blocked(_v, 2) || !w.col.visible(c0, _v, 1.5)) continue;
      const d = this._nearP(P, _v);
      if (d > bd + 4) { bd = d; best = q; }
    }
    return best;
  }
  // 방어망 코어: 가운데 코어 + 벽 가까이 붙은 벽면 포탑(스테이지 5 · 중간 3). 포탑이 살아 있는 동안 코어는 무적 (연결선)
  _spawnGrid(dk, isBoss, final, C) {
    const c = this.combat, w = this.s.world, lvl = this.lvl, D = BDEFS[dk], col = w.col;
    let q = c.openSpot(C.x + this.axis.x * 10, C.z + this.axis.z * 10);
    { const g = new V3(q.x, w.h(q.x, q.z), q.z), f = this._roomFar(g, C, this._pilots(), 5); if (f !== g) q = c.openSpot(f.x, f.z); }   // 조종사 코앞이면 방 안 먼 쪽에
    const core = c.spawnCore(q.x, q.z, 1, { name: `${indoorTheme(themeFor(this.s.map.id)).adj} ${D.noun}`, hp: Math.round((final ? 2200 : isBoss ? 1600 : 900) * lvl) });
    core.name = `${indoorTheme(themeFor(this.s.map.id)).adj} ${D.noun}`; core.indoorDef = dk;
    if (isBoss || final) core.isStageBoss = true; else core.isMidBoss = true;
    if (final) core.stBoss = true;
    const n = isBoss || final ? 5 : 3, turrets = [], R0 = this.R ? this.R() * 6.28 : 0;
    for (let i = 0; i < n; i++) {
      const an = R0 + (i / n) * Math.PI * 2;
      let best = null;
      for (const r of [26, 20, 32, 15, 38]) {   // 벽(6m 안에 막힘)에 가까운 열린 자리를 먼저
        const s = c.openSpot(q.x + Math.cos(an) * r, q.z + Math.sin(an) * r);
        if (Math.hypot(s.x - q.x, s.z - q.z) < 9 || turrets.some((t) => Math.hypot(t.pos.x - s.x, t.pos.z - s.z) < 8)) continue;
        const gy = w.h(s.x, s.z) + 3, dx = s.x - q.x, dz = s.z - q.z, L = Math.hypot(dx, dz) || 1;
        const wall = col.raycast(_v.set(s.x, gy, s.z), new V3(dx / L, 0, dz / L), 8, 1.5, 0.2) >= 0;
        if (!best || wall) best = s;
        if (wall) break;
      }
      if (!best) continue;
      const t = c.spawnTurret(best.x, best.z, 1, { name: "벽면 포탑", hp: Math.round(170 * lvl), range: 95, free: false });
      turrets.push(t);
    }
    this.brains.push(new BossBrain(this, core, "grid", { center: new V3(q.x, w.h(q.x, q.z), q.z), stage: isBoss || final, extras: this.extras, def: dk, links: turrets }));
    const out = [core, ...turrets, ...this._escorts(C, isBoss, this.rr, lvl)];
    this._bossAnnounce(out, isBoss || final, final);
    return out;
  }
  _bossAnnounce(out, isBoss, final) {
    if (this._sayQ) { this.preBoss = [out, isBoss, final]; return out; }   // 미리 배치 중: 등장 연출(컷신·체력바)은 교전 시작 때
    if (out[0]) {
      if (this.comms) { this.comms.ev(final ? "final" : isBoss ? "boss" : "mid"); if (final) this.comms.ev("foe"); }
      if (isBoss) this.bossIntro(out[0], out[0].name, final ? `미션 ${this.op.n} · 최종 보스` : `${this.st.name} · 스테이지 보스`, false);
      else if (!this.ng.online) { const k0 = this.cut; this.bossIntro(out[0], out[0].name, "중간 보스", true); if (this.cut && this.cut !== k0) this.cut.msg = `⚠ 중간 보스 · ${out[0].name}`; }   // 중간 보스: 짧은 등장 컷(약 1초). 온라인 협동은 이름만
      else { out[0].bossBar = { name: out[0].name, mid: true }; this.s.hud.toast(`⚠ 중간 보스 · ${out[0].name}`, "#ff8a3a", 2, 26); this.s.game.sound.play("warn"); }
    }
    return out;
  }
  // 적 무리 (spec: [종류, 수, ...]). C 둘레 r1~r2 m, 본진 쪽에서
  _group(spec, C, r1 = 25, r2 = 70) {
    const c = this.combat, rnd = this.rr, pick = this.rp, lvl = this.lvl, out = [], S = this._inState(C);   // S: 코앞·눈앞에 나타나지 않게 (_okSpot · _inbound)
    for (let i = 0; i < spec.length; i += 2) {
      let kind0 = this.tight && INDOOR_SWAP[spec[i]] ? INDOOR_SWAP[spec[i]] : spec[i], n = spec[i + 1];
      for (let j = 0; j < n; j++) {
        const p = C.clone().addScaledVector(this.axis, rnd(r1, r2)).add(new V3(rnd(-45, 45), 0, rnd(-45, 45)));
        if (this.indoor && this.s.world.def.land && !this.s.world.def.land(p.x, p.z)) { p.x = C.x + rnd(-8, 8); p.z = C.z + rnd(-8, 8); }   // 실내 맵: 암반 속·광장 밖은 고르지 않는다
        let kind = kind0;
        if (kind === "tank" && this._narrowAt(p)) kind = "drone";   // 좁은 자리(건물·절벽 사이)에는 전차 대신 드론
        let a = null;
        if (KINDS[kind] || kind === "carrier" || kind === "mech") {
          const type = KINDS[kind] ? (kind === "ship" ? pick(KINDS[kind]) : rolePick(kind, tierOf(this), this.R())) : kind, ship = kind === "ship" || kind === "carrier";
          let g = ship ? new V3(p.x, this.s.world.flyH(p.x, p.z) + 36, p.z) : this._gs(p.x, p.z, 30, 6).clone(), sh = null;
          if (ship) { sh = new V3(C.x, g.y, C.z); this._inAir(sh, S); if (sh.x === C.x && sh.z === C.z) sh = null; else { this._shipOut(sh, S.P); g.set(sh.x, this.s.world.flyH(sh.x, sh.z) + 36, sh.z); } }   // 함선: 궤도 중심째 바깥에서 (구역으로 천천히 들어온다 — _inbTick)
          else g = this._inGround(g, S);
          const gp = S.gp; S.gp = null;
          a = c.units.spawn(type, { pos: g, near: true, home: sh ? sh.clone() : C.clone(), hp: lvl, scale: this._fit(type, 1, g) });
          if (a) this._lift(a.unit.group);
          if (gp) this._inWalk(a, gp);
          if (a && sh && a.unit.home) { this._shipFar(a, S.P); (this.inb || (this.inb = [])).push({ u: a.unit, to: C.clone() }); }
        } else {
          p.y = this._airY(p.x, p.z, rnd(16, 30));
          const bk = kind === "drone" ? rolePick("drone", tierOf(this), this.R()) : kind, path = this._inAir(p, S);
          a = c.spawnBot({ kind: bk, team: 1, pos: p, temp: true, hpScale: lvl });
          if (a && a.ai) a.ai.home = C;
          this._inFly(a, path);
        }
        if (a) out.push(a);
      }
    }
    return out;
  }
  _push(L) { for (const a of L) { a.sx = this.list.length; a.wk = this.wk; this.list.push(a); } }
  _spawnWave(spec) {
    this.wk = this.si * 100 + this.wave; this.km.clear(); this.myBossDmg = {};
    this._rng();
    this.list = [];
    if (spec.infil) this._setupInfil();
    else if (spec.seize) this._setupSeize();
    else if (spec.siege) this._setupSiege();
    else if (spec.dev) this._setupDev(spec.dev);
    else if (!Array.isArray(spec)) this._push(this._spawnBoss(spec.boss || spec.mid, !!spec.boss, !!spec.final, spec.at));
    else this._push(this._group(spec, this.target));
    this.wave++;
    if (this.wave > 1 && Array.isArray(spec)) this.s.hud.toast(`적 ${this.wave}파`, "#ff8a3a", 1.2, 22);
  }
  // 증원 (방어 임무·침투 경보·공성 단계): 방장이 순번을 올리면 모두 같은 순번의 무리를 붙인다
  _reinforce() {
    const k = this.rfN++, T = this.st.type, ck = cntK(this), cnt = (n) => Math.min(9, Math.max(1, Math.round(n * ck)));
    this._rng(500 + k);
    const far = this.target.clone().addScaledVector(this.axis, 60);
    if (this.mx && this.mx.def && k === 3 && (T === "seize" || this.op.t >= 3)) { this._push(this._spawnBoss(MIDS[clamp(Math.round(this.op.k) - 1 + this.si, 0, MIDS.length - 1)], false, false)); return; }
    if (this.mx && this.mx.def) return this._defWave();   // 방어 임무: 구역 둘레 사방에서 (strikemissions.js)
    if (this.mx && this.mx.xk) return this._xWave(k);     // 방화문·붕괴·열차: 순번마다 정해진 무리 (strikeindoor.js)
    const full = T === "infil" && this.alFullAt >= 0 && k >= this.alFullAt;   // 침투: 작은 증원(드론 조금) · 전면 경보(에이스 + 드론 + 지상 로봇, 수·구성은 alertCnt·alertTier 로 더 세게)
    const spec = T === "infil" ? (full ? ["ace", this.op.t >= 3 ? 2 : 1, "drone", cnt(3)].concat(this.tight ? [] : ["robot", 1]) : ["drone", cnt(2)]) : T === "siege" ? (k % 2 ? ["ace", cnt(2), "drone", cnt(2)] : ["robot", cnt(1), "tank", cnt(1), "drone", cnt(3)]) : this.rp([["drone", cnt(3)], ["tank", cnt(1), "drone", cnt(2)], ["robot", cnt(1), "drone", cnt(2)], ["jet", 1, "drone", cnt(2)]]);
    this._push(this._group(spec, far, 40, 90));
    this.s.hud.toast(T === "infil" ? "경보! 적이 더 온다" : "적이 더 온다", "#ff8a3a", 1.4, 22);
  }

  // ── 침투: 레이더 탐지권 + 데이터 노드 ──
  _setupInfil() {
    const c = this.combat, w = this.s.world, C = this.target, lvl = this.lvl, n = 3 + (this.op.t >= 3 ? 1 : 0) + (this.tight ? 2 : 0);   // 실내: 노드 둘 더 (2~4분)
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + this.R(), r = 16 + this.R() * 22, g = this._gs(C.x + Math.cos(a0) * r, C.z + Math.sin(a0) * r, 18, 3);
      const t = c.spawnTurret(g.x, g.z, 1, { name: "데이터 노드", hp: Math.round(110 * lvl), range: 55 });
      t.node = true; this._push([t]);
    }
    // 감시 기둥 자리 (난수 순서는 예전 그대로) → 레이더 천장·탐조 원뿔·레이저 선은 strikeinfil.js
    const m = 3 + (this.op.t >= 5 ? 1 : 0), RR = 24 + Math.round(this.op.k * 2);
    this.sent = [];
    for (let i = 0; i < m; i++) {
      const a0 = (i / m) * Math.PI * 2 + 0.6 + this.R() * 0.5, r = 30 + this.R() * 26, x = C.x + Math.cos(a0) * r, z = C.z + Math.sin(a0) * r, y = w.h(x, z);
      this.sent.push({ x, z, y, R: RR });
    }
    if (this.inf) this.inf.dispose();
    this.inf = new InfilWatch(this, this.sent, RR);
    this.det = 0; this.alCD = 0; this.alN = 0; this.rfN = 0; this.stealth = 1; this.alFullAt = -1; this.alertTier = 0; this.alertCnt = 1;
    this._push(this._group(["drone", Math.max(1, Math.round(2 * this.op.cnt))], C, 0, 30));
  }
  _infilTick(dt) {
    const I = this.inf;
    if (I) {
      const ev = I.tick(dt); this.det = I.det;
      if (!this._infSaid && this.me.alive) { this._infSaid = 1; this.s.hud.say(this.tight ? "붉은 빛을 피해라" : "붉은 그물 아래로 낮게", "#ff8a7a"); }
      if (ev === "small" || ev === "full") { if (this.auth) this._alarm(ev === "full"); else this.ng.setField("al", (this.alMine += ev === "full" ? 100 : 1)); }
      else if (ev === "wave" && this.auth) this._reinforce();
      if (ev === "full") { this.s.hud.say("⚠ 경보", "#ff5a5a"); if (this.comms) this.comms.ev("alarm"); }
    }
    if (this.auth && !this.list.some((a) => a.node && a.alive)) this._cleared();
  }
  // 경보: 작은 증원 한 무리 · full = 전면 경보(그 스테이지 끝까지 적 수·구성이 세진다 — tierOf·cntK 가 alertTier·alertCnt 를 읽는다)
  _alarm(full) {
    this.alN++; this.stealth = 0; this.s.game.sound.play("warn");
    if (full) this._alertFull(this.rfN);
    this._reinforce();
  }
  _alertFull(at) { if (this.alFullAt >= 0) return; this.alFullAt = at; this.alertTier = INFIL.tier; this.alertCnt = INFIL.cnt; if (this.inf) this.inf.latch(); }

  // ── 거점 방어: 방어 임무 (strikemissions.js _setupDef — 장치 사수와 같은 규칙) ──
  _setupSeize() { this._setupDef("seize"); }

  // ── 공성전: 방공 포대 → 실드 발생기 → 요새 핵심 ──
  _setupSiege() {
    const c = this.combat, w = this.s.world, C = this.fin, lvl = this.lvl;
    const bat = [];
    for (const [px, pz] of this.sgP.bats) {
      const [x, z] = this._dryNear(C.x + px, C.z + pz);
      const t = c.spawnTurret(x, z, 1, { name: "방공 포대", hp: Math.round(200 * lvl), range: 120 }); t.bat = true; bat.push(t);
    }
    this._push(bat);
    const gens = [];
    for (const [px, pz] of this.sgP.gens) { const [x, z] = this._dryNear(C.x + px, C.z + pz); const g = c.spawnTurret(x, z, 1, { name: "실드 발생기", hp: Math.round(320 * lvl), range: 70 }); g.shieldGen = true; g.gen = true; g.invulnerable = true; gens.push(g); }
    this._push(gens);
    const core = c.spawnCore(C.x, C.z, 1, { name: "요새 핵심", hp: Math.round(2400 * lvl) });
    core.invulnerable = true; core.core = true; core.isStageBoss = true; if (this.st && this.st.final) core.stBoss = true;   // 뒤에 최종 보스가 없을 때만 핵심이 마지막 (지상 광장은 보스가 이어진다)
    this._push([core]); this.coreA = core;
    this._push(this._group(["robot", Math.round(2 * this.op.cnt), "tank", 1, "drone", Math.round(3 * this.op.cnt)], C, -0.55 * this.sgR, 0.5 * this.sgR));
    this.genB = gens.map((g) => shieldSkin(g, { hp: g.maxHp * 0.6, brk: () => { g.invulnerable = false; } }));
    this.bubble = shieldSkin(core, { hp: core.maxHp * 0.5, brk: () => { for (const g of gens) if (g.alive) c.kill(g, null); if (this.sgPh === 1) this.sgPh = 2; } });   // 실드: 핵심·발전기 장갑에 붙은 보호판
    this.sgPh = 1; this.barT = 5; this.rfN = 0;
    this._redFog();
  }
  _siegeTick(dt) {
    const L = this.list, me = this.me, c = this.combat, w = this.s.world;
    if (this.sgPh === 1 && !L.some((a) => a.bat && a.alive)) {
      this.sgPh = 2; for (const a of L) if (a.gen) a.invulnerable = false;
      if (this.genB) { for (const b of this.genB) b.dispose(); this.genB = null; }
      this.s.hud.toast("포대 끝 — 이제 실드 발전기 3대", "#ffb02e", 2.6, 26); this.s.game.sound.play("lap");
      if (this.auth) this._reinforce();
    }
    if (this.sgPh === 2 && !L.some((a) => a.gen && a.alive)) {
      this.sgPh = 3; if (this.coreA) { this.coreA.invulnerable = false; this.coreA.bossBar = { name: "요새 핵심" }; }
      if (this.bubble) { this.bubble.visible = false; this.bubble = null; }
      this.s.hud.toast("실드가 꺼졌다 — 핵심을 쏴!", "#35ff7a", 2.6, 28); this.s.game.sound.play("bigkill");
      if (this.auth) this._reinforce();
    }
    // 요새 포격: 탑에서 내 기체 쪽으로 일제 사격 (곧게 날아오는 미사일)
    if (this.coreA && this.coreA.alive && me.alive && (this.barT -= dt) <= 0) {
      this.barT = Math.max(2.2, 5 - this.op.k * 0.5) * (this.sgPh === 3 ? 0.7 : 1);
      const C = this.fin, n = 2 + (this.sgPh === 3 ? 2 : 0);
      for (let i = 0; i < n; i++) {
        const [t0, s0] = this.sgP.towers[Math.floor(Math.random() * this.sgP.towers.length)], tx = t0, tz = s0, o = new V3(C.x + tx, w.h(C.x + tx, C.z + tz) + 33, C.z + tz);
        if (o.distanceTo(me.pos) > 260 || !this.combat.w.col.visible(o, me.pos, 1.5)) continue;   // 공정한 사선: 탑에서 보이지 않으면 쏘지 않는다
        c.fireMissile(this.coreA, o, _v.copy(me.pos).sub(o).normalize(), me, Math.round(18 * this.lvl));
      }
    }
  }

  // 스테이지 확보 → 5초 정비 → 사령부 무전으로 다음 임무(무작위)
  _cleared() {
    if (this.phase !== "fight") return;
    const me = this.me, T = this.st.type;
    this.cleared++; me.score += 500;
    const [db, dtag] = this.mx ? this._devBonus() : [0, ""];
    const bonus = (T === "infil" && this.stealth ? 120 : 0) + db;
    this._give(PTS.clear + (T === "fight" ? 0 : 30) + bonus, `${this.st.name} 확보${T === "infil" && this.stealth ? " · 들키지 않음 보너스" : ""}${dtag}`);
    if (this.mx) this.mx.done = true;
    if (me.alive) me.hp = Math.min(me.maxHp, me.hp + me.maxHp * 0.3);
    for (const b of this.extras) if (b.alive) this.combat.kill(b, null);
    for (const a of this.list) if (a.alive) { a.remoteKill = true; this.combat.kill(a, null); }
    this.extras.length = 0; for (const b of this.brains) b._cleanup(); this.brains = [];
    this._evtOff(); this._dispose(this.gfx); this._mxFree(); this.sent = null; this.zoneM = null; if (this.inf) { this.inf.dispose(); this.inf = null; }
    this.phase = "rest"; this.restAge = 0; this.cur = this.target.clone();
    // 업그레이드 창은 저절로 열지 않는다 — 왼쪽 위 ⓟ 판을 누르거나 [B]·(아이템이 없을 때) [아이템] 키로만 (사용자 결정)
    this.s.game.sound.play("lap");
    if (this.st.surfA) this._goSurf();   // 묶음 최종전 1단계 확보 → 2단계(지상) 준비 (정해진 순서라 협동 손님도 같이)
    else if (this.auth) this._next();   // 방장이 다음 임무를 곧바로 정한다 (손님은 동기화로 따라온다) → 정비 뒤 다음 구역으로 날아가 들어서면 시작
  }
  _next() {
    if (this.si + 1 >= this.N - 1) { this.cur = this.target.clone(); return this._go(this.N - 1); }
    // 다음 임무는 사령부가 무작위로 정한다 (씨앗으로 모두 같게, 방장이 정해 동기화)
    const si = this.si + 1;
    this.optsFor = si; this.opts = this._options(si);
    this._rngS(4500 + si);
    const i = Math.floor(this.R() * this.opts.length);
    this.picks[si] = this.opts[i].type; this.pickIdx[si] = i;
    this.cur = this.target.clone();
    this._go(si);
  }

  _agMate() { if (!this.co || !this.ng.online) return false; const key = this._agKey(); for (const p of this.ng.players()) if (!p.me && +this.ng.field(p.id, "ag") === key) return true; return false; }
  // 멀리 놓인 지상 보스가 구역으로 걸어 들어오다 14초 동안 다가오지 못하면(지형·건물에 막힘) 그 자리를 거점으로 삼는다
  _bossIn(b, dt) {
    const p = b._pos(), d = Math.hypot(p.x - b.center.x, p.z - b.center.z);
    if (d < b.R0 + 25) { b.farT = undefined; return; }
    if ((b.farT += dt) < 14) return;
    if (d > b.farD - 8 && b.a.onRelocate) { b.a.onRelocate(p); b.farT = undefined; return; }
    b.farT = 0; b.farD = d;
  }
  // 멀리서 나타난 함선: 궤도 중심을 구역으로 천천히 옮긴다 (14 m/s)
  _inbTick(dt) {
    for (const o of this.inb) {
      const h = o.u.home, dx = o.to.x - h.x, dz = o.to.z - h.z, L = Math.hypot(dx, dz), s = Math.min(L, 14 * dt);
      if (L < 1 || o.u.dead) { o.done = true; continue; }
      h.x += (dx / L) * s; h.z += (dz / L) * s;
    }
    this.inb = this.inb.filter((o) => !o.done);
  }
  _onDmg(a, amt, k) {
    if (this.calmOn && a.calm && amt > 0 && k && k.team === 0) this.agHit = true;   // 미리 놓인 적을 맞혔다 → 교전 시작
    if (a.bossPart && a.bossPart.alive && amt > 0 && !this._fwd) { this._fwd = true; this.combat.damage(a.bossPart, (amt * 0.6) / (a.bossPart.armor || 1), k, a.pos); this._fwd = false; }
    if (k !== this.me || !(amt > 0)) return;
    if (a.wk === this.wk && (a.isStageBoss || a.isMidBoss || a.unit || a.static)) this.myBossDmg[a.sx] = (this.myBossDmg[a.sx] || 0) + amt;
  }
  _onKill(a, k) {
    const h = this.s.hud, me = this.me;
    if (a.wk === this.wk && a.sx !== undefined) this.km.add(a.sx);
    if (a.remoteKill) { if (a.stBoss && !this.bossDead) this._won(); return; }
    if (a === me) {
      this.lives--; this._runLives();
      h.toast(this.lives > 0 ? `격추! 남은 목숨 ${this.lives}` : "목숨을 모두 잃었습니다", "#ff6b5a", 2, 26);
      if (this.lives <= 0) {
        me.respawns = false;
        if (this.co && this.ng.online) { this.out = true; this.ng.setField("out", 1); }
        else if (me.aos.pts >= REVIVE_COST) { this.reviveWait = 10; h.toast(`${REVIVE_COST}ⓟ로 부활할 수 있습니다 — 10초 안에`, "#8cff4a", 2.4, 24); }
        else this.endT = 2.2;
      }
      return;
    }
    if (k === me && a.team !== 0) {
      const sc = a.stBoss ? 5000 : a.isStageBoss ? 2000 : a.isMidBoss ? 800 : a.static ? 300 : a.unit ? 300 : 100;
      const pt = a.stBoss ? PTS.final : a.isStageBoss ? PTS.boss : a.isMidBoss ? PTS.mid : a.unit || a.static ? PTS.unit : PTS.drone;
      me.score += sc; this.kills++; this.perks.onKill(a);
      this._give(pt); h.toast(`${a.name} 격추  +${sc} · +${pt}ⓟ`, "#ffd24a", 1, 18);
      if (a.isStageBoss || a.isMidBoss) for (let i = 0; i < (a.isStageBoss ? 3 : 1); i++) this.combat.addPickup(a.pos.clone().add(new V3((Math.random() - 0.5) * 12, 2, (Math.random() - 0.5) * 12)).setY(Math.max(a.pos.y, this.s.world.h(a.pos.x, a.pos.z) + 3))).life = 1e9;   // 집을 때까지 그 자리에 남는다
      else if (Math.random() < (a.unit || a.static ? 0.5 : 0.18)) this.combat.addPickup(a.pos.clone().setY(Math.max(a.pos.y, this.s.world.h(a.pos.x, a.pos.z) + 3)));
    }
    if (a.stBoss && !this.bossDead) this._won();
  }
  _won() { this.bossDead = true; this.endT = this.comms && this.comms.on ? 9.6 : 3.5; if (this.comms) this.comms.ev("clear");   // 통신이 켜져 있으면 끝 줄 둘이 다 나올 만큼 (결과 창 전에)
    this.s.hud.toast(this.st && this.st.type === "siege" && this.st.final ? "요새가 무너졌다!" : "대장을 잡았다!", "#35ff7a", 3, 32); this.s.game.sound.play("bigkill"); }

  update(dt) {
    super.update(dt);
    this.hudN++;
    if (this.shop) { this.shop.update(dt); if (this.shop.open) this._lifeDraw(); }
    this.ng.update(dt);
    if (this.co && this.ng.online && (this.syncT -= dt) <= 0) { this.syncT = 0.25; this._coop(); }
    if (this.out) this._spectate(dt);
    this._selfReviveTick(dt);
    if (this.state !== "run") return;
    { const lv = this.me.aos.up.shield, me = this.me;   // 실드 발생기: 주기적으로 실드
      if (lv > 0 && me.alive && (this.shT -= dt) <= 0) { this.shT = SV.shInt(lv); me.shield = Math.max(me.shield || 0, SV.shAmt(lv) * (1 + (this.combat.L.shieldK || 0))); me.shieldT = Math.max(me.shieldT || 0, 8); this.perks.onShieldCharge(me); } }
    this.perks.update(dt);
    if (this.comms) this.comms.update(dt);
    if (this.amb) this.amb.update(dt);
    if (!this.calmOn) for (const b of this.brains) { b.update(dt); if (b.farT !== undefined) this._bossIn(b, dt); }   // 미리 놓인 보스는 교전 전까지 가만히
    this.brains = this.brains.filter((b) => b.alive);
    if (this.inb && this.inb.length && !this.calmOn) this._inbTick(dt);
    if (this.inG && this.inG.length) this._inGTick(dt);
    const st = this.st;
    if (this.endT > 0 && (this.endT -= dt) <= 0) return this._end();
    if (this.endT > 0 || !st) return;
    const t = this.s.time;
    if (this.phase === "fight") {
      const left = this.list.filter((a) => a.alive).length;
      this.left = left;
      this._evtTick(dt);
      if (this.task) this._taskTick(dt);
      else if (this.mx) this._devTick(dt);
      else if (st.type === "infil") this._infilTick(dt);
      else {
        if (st.type === "siege" && this.wave === 1) this._siegeTick(dt);
        if (!left && !this.cut && this.auth) {
          if (this.wave < st.waves.length) this._spawnWave(st.waves[this.wave]);
          else if (!st.last) this._cleared();
        }
      }
    } else if (this.phase === "rest") {
      this.restAge += dt;
      this._barTick(dt);   // 장벽 맥동 · 해제 조건 · 사라지는 중
      if (this.inf) this.inf._pose(t);   // 침투 구역: 다가가는 동안에도 탐조 원뿔이 돈다 (멀리서 보고 틈을 잰다)
      // 미리 놓인 적을 발견하거나(_spotted) 맞히거나(agHit · 손님은 ag 표시), 구역에 들어서면 시작 · 손님은 방장의 시작 신호(pg.ph)를 따른다
      const lock = this.gateBlocked() || !!(this.bar && this.bar.open);   // 장벽이 안 풀렸거나 아직 사라지는 중이면(1.6초) 발견·진입으로 시작하지 않는다 — 벽이 다 걷힌 뒤에 교전
      if (lock) this.agHit = false;   // (장벽 바깥에서 목표를 푸는 중)
      else if (this.auth && this.st.pos && this.restAge > 1 && (this.agHit || this._anyIn() || (this.pre && this._spotted(dt)) || this._agMate())) this._launch();
      else if (!this.auth && this.agHit && this.co && this.ng.online) this.ng.setField("ag", this._agKey());
    }
  }

  // ── 협동 동기화 (0.25초마다) ──
  _coop() {
    const ng = this.ng, me = this.me, c = this.combat, others = ng.players().filter((p) => !p.me);
    if (!this.auth) { if (!others.some((p) => p.id === this.co.host)) { this.hostGone = (this.hostGone || 0) + 0.25; if (this.hostGone > 6) { this.auth = true; this.s.hud.toast("방장이 나가 이어서 진행합니다", "#ffb02e", 2.2, 20); } } else this.hostGone = 0; }
    ng.setField("kl", [this.wk, [...this.km]]);
    ng.setField("bd", [this.wk, this.myBossDmg]);
    ng.setField("sc", Math.round(me.score));
    ng.setField("rp", me.aos.pts >= REVIVE_COST ? 1 : 0);
    for (const p of others) {
      const rv = ng.field(p.id, "rv");
      if (Array.isArray(rv) && rv[0] === ng.myId && +rv[1] > ((this.rvSeen || (this.rvSeen = {}))[p.id] || 0)) { this.rvSeen[p.id] = +rv[1]; this._revived(p.name); }
    }
    const tot = Object.assign({}, this.myBossDmg);
    for (const p of others) {
      const kl = ng.field(p.id, "kl");
      if (Array.isArray(kl) && kl[0] === this.wk && Array.isArray(kl[1])) for (const i of kl[1]) { const a = this.list[i | 0]; if (a && a.alive) { a.remoteKill = true; c.kill(a, null); } }
      const bd = ng.field(p.id, "bd");
      if (Array.isArray(bd) && bd[0] === this.wk && bd[1] && typeof bd[1] === "object") for (const [k, v] of Object.entries(bd[1])) tot[k] = (tot[k] || 0) + Math.max(0, Math.min(1e6, +v || 0));
    }
    for (const [k, d] of Object.entries(tot)) { const a = this.list[k | 0]; if (a && a.alive && !a.invulnerable) { const want = Math.max(a.gateHp || 0, a.maxHp - d); if (want < a.hp) a.hp = Math.max(0, want); if (a.hp <= 0.5) c.kill(a, null); } }
    if (this.auth) {
      if (this.phase === "fight" && this.st.type === "infil") for (const p of others) { const al = +ng.field(p.id, "al") || 0, seen = (this.alSeen || (this.alSeen = {})); if (al > (seen[p.id] || 0)) { const d = al - (seen[p.id] || 0); seen[p.id] = al; this._alarm(d >= 100); } }
      const live = (this.out ? 0 : 1) + others.filter((p) => !ng.field(p.id, "out")).length;
      const canRp = (this.out && me.aos.pts >= REVIVE_COST) || others.some((p) => ng.field(p.id, "out") && ng.field(p.id, "rp"));
      if (live) this.allOutT = 0; else this.allOutT = (this.allOutT || 0) + 0.25;
      if (!live && this.endT < 0 && (!canRp || this.allOutT > 10)) this.endT = 2.5;
      ng.setField("pg", { gt: this.bar && this.bar.open ? 1 : 0, si: this.si, w: this.wave, ph: this.phase, ch: this.picks.slice(), pi: this.pickIdx.slice(), rf: this.rfN, cp: Math.round(this.cp), al: this.alN, af: this.alFullAt, mx: this._mxNet(), sb: this.st && this.st.surfB ? 1 : 0, fin: this.bossDead ? 1 : 0, fail: !live && this.endT > 0 ? 1 : 0 });
      return;
    }
    const pg = ng.field(this.co.host, "pg");
    if (!pg || typeof pg !== "object") return;
    if (Array.isArray(pg.ch)) this.picks = pg.ch.map((x) => (MT[x] ? x : "fight")).slice(0, 6);
    if (Array.isArray(pg.pi)) this.pickIdx = pg.pi.map((x) => clamp(x | 0, 0, 2)).slice(0, 6);
    let guard = 0;
    while (pg.si > this.si && guard++ < 8) { if (this.phase === "fight") this._cleared(); this.cur = this.target ? this.target.clone() : this.cur; this._go(this.si + 1); }   // 업그레이드 창은 시작(_launch) 때 닫는다
    if (pg.si !== this.si) return;
    if (pg.gt && this.bar && !this.bar.open) this._barOpen();   // 방장이 장벽을 풀었다
    if (pg.sb && this.st && this.st.surfA) { if (this.phase === "fight") this._cleared(); else this._goSurf(); }   // 방장이 이미 지상 단계
    if (pg.ph === "fight" && this.phase === "rest") this._launch();
    if (this.phase === "fight") {
      while (pg.w > this.wave && this.wave < this.st.waves.length && guard++ < 10) this._spawnWave(this.st.waves[this.wave]);
      if (this.mx && pg.mx) this._mxApply(pg.mx);   // 증원보다 먼저: 순번마다 낼 무리(rk)를 받아 둔다
      if (this.st.type === "infil" && +pg.af >= 0) this._alertFull(+pg.af);   // 전면 경보: 방장이 정한 순번부터 큰 무리
      while ((+pg.rf || 0) > this.rfN && guard++ < 20) this._reinforce();
      if (this.st.type === "infil" && (+pg.al || 0) > this.alN) { this.alN = +pg.al; this.stealth = 0; }
    }
    if (pg.ph === "rest" && this.phase === "fight") this._cleared();
    if (pg.fin && !this.bossDead) this._won();
    if (pg.fail && this.endT < 0) this.endT = 2.5;
  }
  _spectate(dt) {
    const s = this.s, pl = s.player, b = pl.body, me = this.me;
    pl.frozen = true; if (pl.model) pl.model.visible = false; me.targetable = false;
    const mates = this.ng.players().filter((p) => !p.me && p.actor && !this.ng.field(p.id, "out")).map((p) => p.actor);
    if (s.game.input.take("fire")) this.specI = (this.specI || 0) + 1;
    const t = mates.length ? mates[(this.specI || 0) % mates.length] : null;
    this.specT = t;
    if (!t) return;
    _v.set(0, 0, 1).applyQuaternion(t.quat || b.quat); _v.y = 0; if (_v.lengthSq() < 0.01) _v.set(0, 0, 1); _v.normalize();
    const want = t.pos.clone().addScaledVector(_v, 10).add(new V3(0, 4, 0));
    b.pos.lerp(want, Math.min(1, dt * 3)); b.vel.set(0, 0, 0);
    b.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(b.pos, t.pos, new V3(0, 1, 0)));
  }

  missionObjective(o) {
    const me = this.me, st = this.st;
    if (!st || !this.target) return null;
    if (this.phase === "rest" && st.surf && me.pos.y < this.surfDef.y - 4) { o.pos = this._guide(); o.label = "↑ 수직구"; o.color = MT[st.type].css; return o; }
    if (this.phase === "rest") { const gg = this.gateGoal(); if (gg) { o.pos = gg.pos; o.label = gg.label; o.dist = Math.round(gg.pos.distanceTo(me.pos)); o.color = gg.color; return o; } }   // 장벽이 막고 있으면 그 목표 (strikemissions.js)
    if (this.phase === "rest") { o.pos = this._guide(); o.label = o.pos && o.pos.nm ? `경유 ${o.pos.nm}` : st.name; o.dist = this._left(me.pos); o.color = MT[st.type].css; return o; }
    if (this.phase === "fight") {
      for (const b of this.brains) { const g = b.objective(); if (g) { o.pos = g.pos; o.label = g.label || "실드 발생기"; o.color = g.col || "#5ab4ff"; return o; } }   // 실드 발생기(옛) · 보스 장치(bossparts.js) · 코어 노출
      const near = (f) => { let best = null, bd = 1e9; for (const a of this.list) if (a.alive && f(a)) { const d = a.pos.distanceTo(me.pos); if (d < bd) { bd = d; best = a; } } return best; };
      if (this.mx && !this.mx.done) { const r = this._devObjective(o); if (r) return r; }
      let best = null;
      if (st.type === "infil") best = near((a) => a.node);
      else if (st.type === "siege" && this.wave === 1) best = near((a) => (this.sgPh === 1 ? a.bat : this.sgPh === 2 ? a.gen : a.core));
      best = best || near(() => true);
      if (best) { o.pos = best.pos; o.label = best.name; o.color = "#ff6a5a"; return o; }
    }
    return null;
  }

  hud(h) {
    const u = h.u, L = h.L, me = this.me, s = this.s, st = this.st;
    drawCombatHud(this.combat, h);
    if (this.comms) this.comms.draw(h, !this.cut && !!st && !this.out && !(this.shop && this.shop.open));   // 작전 통신: 왼쪽 홀로그램 패널 (DOM — 숨길 때도 여기서)
    if (this.cut || !st) return;
    this.hudCountdown(h);
    if (h.lvl === "off") return;
    const cx = L.cx, M = MT[st.type];
    // 위 가운데 작전 판(작전·STAGE·목숨·구역 설명·점수)·지나온 임무·혼자/윙맨 구성 줄은 없앴다 (사용자 결정: 화면 글자 줄이기)
    if (!this.out) {
      // ⓟ 판: 포인트와 짧은 여는 방법만 (업그레이드 현황 글자는 없앴다 — 창 안에서 본다). 누르면 업그레이드 창
      const x = L.l, y = L.t + 6 * u, w = 132 * u, hh = (h.simple ? 30 : 40) * u, D = me.aos;
      h.plate(x, y, w, hh, { skew: 0.08, fill: "rgba(8,12,26,0.86)", accent: "#ffd24a" });
      h.text(`ⓟ ${Math.floor(D.pts)}`, x + 14 * u, y + (h.simple ? 16 : 14) * u, { size: 15, base: "middle", bold: true, color: "#ffd24a", shadow: false });
      if (h.simple) h.text("강화", x + w - 12 * u, y + 16 * u, { size: 12, align: "right", base: "middle", color: "#e8f0fa", shadow: false }); else h.text(this.combat.touchUI() ? "눌러서 업그레이드" : "[B] 업그레이드", x + 14 * u, y + 30 * u, { size: 10, base: "middle", color: "#9aa8bc", shadow: false });
      this.panelRect = { x, y, w, h: hh, f: this.hudN };
    }
    // 이동 단계: 안내판 글자 없이 다음 구역 쪽 화살표만. 새 목적지가 정해지면 그때 한 줄로 알려 준다 (예 "→ 천변 67m")
    if (this.phase === "rest" && this.state === "run") {
      const left = this._left(me.pos), under = st.surfB && me.pos.y < this.surfDef.y - 4, gg = this.gateGoal();
      const key = `${this.si}|${under ? 1 : 0}|${gg ? 1 : 0}`;
      if (this._sayK !== key && me.alive) { this._sayK = key; h.say(gg ? `→ ${this.bar.kind === "vent" ? this.bar.nm + " 출입구" : this.bar.on} ${Math.round(gg.pos.distanceTo(me.pos))}m` : under ? `↑ 지상으로 · 수직구 ${left}m` : `→ ${st.name} ${left}m`, gg ? gg.color : M.css); }
      if (me.alive && this.target) h.cue(gg ? gg.pos : this.target, s.camera, { color: gg ? gg.color : M.css, dist: gg ? Math.round(gg.pos.distanceTo(me.pos)) : left, bare: true, big: true });
      if (gg && this.bar.kind !== "vent") {   // 장벽 해제 진행 막대 (나침반 아래, 장치 임무 막대와 같은 자리)
        const bw = 260 * u, bx = cx - bw / 2, by = L.t + 70 * u;
        h.g.fillStyle = "rgba(0,0,0,0.5)"; h.g.fillRect(bx, by, bw, 9 * u); h.g.fillStyle = this.bar.css; h.g.fillRect(bx, by, bw * clamp(this._barFrac(), 0, 1), 9 * u);
        h.topEnd = Math.max(h.topEnd || 0, by + 14 * u);
      }   // 크고 고정된 화살표 + 거리 + 가장자리 표지 (hud._bigCue)
    }
    if (this.state === "run" && !this.out && !s.cfg.objectives) h.objLine(this._objText(), M.css, `${M.icon || ""} ${Math.min(this.N, this.si + 1)}/${this.N}`);   // 위 가운데 지금 목표 (스토리 목표 체크리스트가 있으면 그쪽이 대신)
    if (this.phase === "fight" && st.type === "infil" && this.inf) this.inf.hud(h, cx, u);   // 탐지 막대 (글자 없음 — strikeinfil.js)
    if (this.phase === "fight" && this.mx && !this.mx.done) {   // 장치 임무 진행 막대
      const D = this._devHud(), bw = 260 * u, bx = cx - bw / 2, by = L.t + 70 * u;   // 나침반 바로 아래 (목표 판은 나침반 위)
      h.g.fillStyle = "rgba(0,0,0,0.5)"; h.g.fillRect(bx, by, bw, 9 * u); h.g.fillStyle = D.warn ? "#ff5a3a" : M.css; h.g.fillRect(bx, by, bw * clamp(D.bar, 0, 1), 9 * u);
      let hy = by + 24 * u;
      if (D.bar2 !== undefined) {   // 방어 임무: 시간 막대 + 처치 점수 막대 (먼저 차는 쪽으로 확보)
        h.text(D.t2, cx, by + 20 * u, { size: 11.5, align: "center", base: "middle", bold: true, color: "#e8f4ff" });
        h.g.fillStyle = "rgba(0,0,0,0.5)"; h.g.fillRect(bx, by + 29 * u, bw, 7 * u); h.g.fillStyle = D.col2; h.g.fillRect(bx, by + 29 * u, bw * clamp(D.bar2, 0, 1), 7 * u);
        hy = by + 52 * u;
      }
      if (D.hint) h.text(D.hint, cx, hy, { size: 12, align: "center", bold: true, color: D.warn ? "#ff8a5a" : M.css });
      h.topEnd = Math.max(h.topEnd || 0, D.hint ? hy + 6 * u : hy - 14 * u);   // 보스 체력 바는 이 아래로
    }
    // 보스 공격 예고 글자 띠는 없앴다 (가운데 글자 없음 — 보스 예고 연출·위협 호가 대신)
    if (this.out) { h.text(`관전 중${this.specT ? ` · ${this.specT.name}` : ""} · [발사] 다른 팀원`, cx, h.H * 0.8, { size: 15, align: "center", bold: true, color: "#9fd8ff" }); h.text(me.aos.pts >= REVIVE_COST ? `내 ${REVIVE_COST}ⓟ로 부활하거나, 팀원이 살려 주면 다시 출격합니다` : `팀원이 ${REVIVE_COST}ⓟ로 살려 주면 다시 출격합니다 (내 ⓟ ${Math.floor(me.aos.pts)}/${REVIVE_COST})`, cx, h.H * 0.8 + 20 * u, { size: 12, align: "center", color: "#8cff4a" }); }
    else if (this.co && this.ng.online && (this.hudN % 2 === 0 ? (this._dmC = this._downMates().length) : this._dmC)) h.text(`🤝 관전 중인 팀원 ${this._dmC}명 — 업그레이드 창에서 ${REVIVE_COST}ⓟ로 살리기`, cx, h.H * 0.7, { size: 13, align: "center", bold: true, color: "#8cff4a" });
  }

  // 지금 목표 한 줄: 목표 이름 + 진행 (문장 없이)
  _objText() {
    const st = this.st, M = MT[st.type] || {};
    if (this.phase === "rest" && this.gateGoal()) return this._barText();   // 장벽이 막고 있다: 이름 + 진행 (예 "보호막 발전기 1/3")
    if (this.phase === "rest") {
      const G = this.guide, left = G && G.indoor && G.P && G.goal && G.goal.zone ? G.left : this._left(this.me.pos), d = left >= 1000 ? `${(left / 1000).toFixed(1)}km` : `${Math.round(left)}m`;
      const vg = this.viaGoal();
      if (vg) { const vl = Math.hypot(vg.p.x - this.me.pos.x, vg.p.z - this.me.pos.z); return `경유 ${vg.nm} ${vl >= 1000 ? (vl / 1000).toFixed(1) + "km" : Math.round(vl) + "m"}`; }
      return st.surfB && this.me.pos.y < this.surfDef.y - 4 ? `수직구 ${d}` : `다음 구역 ${d}`;
    }
    if (this.phase !== "fight") return "";
    if (this.list.some((a) => a.alive && (a.isStageBoss || a.stBoss) && !a.core)) return "보스 격파";
    if (this.mx && !this.mx.done) { const D = this._devHud(); return (D.sub || M.name || "").split(" · ")[0]; }
    if (st.type === "infil") {
      const n = this.list.filter((a) => a.node).length, dn = this.list.filter((a) => a.node && !a.alive).length;
      return `데이터 노드 ${dn}/${n}`;
    }
    if (st.type === "siege" && this.wave === 1) return ["", "포대 파괴", "발전기 파괴", "요새 핵심 파괴"][this.sgPh] || "공성";
    if (this.list.some((a) => a.alive && a.isMidBoss)) return "중간 보스 격파";
    const W = (st.waves && st.waves.length) || 1, left = this.left ?? this.list.filter((a) => a.alive).length;
    return `${M.name || "교전"} ${Math.min(this.wave, W)}/${W}파 · 적 ${left}`;
  }

  _end() {
    if (this.state === "done") return;
    const me = this.me, win = this.bossDead, sc = Math.round(me.score + (win ? this.lives * 1000 : 0)), mid = this.cmap;
    const rec = submitRecord(this.recKey, sc);
    let medal = 0, first = false, cont = null, gift = null;
    const TI = this.tier;
    const n = this.op.n, nx = win && n < OPS.length ? n + 1 : 0;
    if (win) {
      if (this.runOn) first = clearRun(this.camp.id, n, Math.floor(me.aos.pts), me.aos.up, this.lives, this.cont, TI.id);   // 다음 미션으로 (ⓟ·업그레이드·목숨 그대로) · 15를 깨면 다음 캠페인이 열린다
      medal = this.op.medal ? Math.ceil(this.op.medal * TI.medal) + (first ? 1 : 0) : 0;   // 난이도 훈장 배율 (올림)
      if (medal) GP.addMedals(medal, `돌파 작전 ${TI.id === "normal" ? "" : TI.name + " "}미션 ${n} 승리`);
      if (this.runOn && n >= OPS.length && TI.id !== "normal") gift = GP.grantStrikeGift(this.camp.id, TI.id);   // 하드·헬 진영 완주: 전용 외형 (처음 한 번)
    } else if (this.runOn) cont = this.lives > 0 ? "retry" : failRun(this.camp.id, n, this.snap, TI.id);   // 목숨 0 → "cont": 이어하기(1회) · "over": 미션 1부터. 목숨이 남은 실패는 그 미션 다시("retry")
    this.finish({
      // 결과 화면 버튼: next 다음 미션 · cont 이어하기/미션 1부터 · done 캠페인 끝 · carry 시험용(다음 미션으로 가져갈 것)
      strike: { op: n, win, map: mid, camp: this.camp ? this.camp.id : null, tier: TI.id, run: this.runOn, coop: !!(this.co && this.ng.online), next: nx, name: nx ? OPS[nx - 1].name : "", cont, done: win && !nx,
        carry: nx ? { op: nx, map: mid, pts: Math.floor(me.aos.pts), up: { ...me.aos.up }, lives: clamp(this.lives, 1, LIVES) } : null },
      strikeOp: n, strikeWin: win, strikeFirst: first, strikeTier: TI.id, strikeGift: gift,   // 난이도 배율 · 완주 전용 외형 (garage.onResult · 보상 카드)
        // 정비소 포인트 보상(garage.onResult)이 미션 단계로 올린다
      title: win ? "작전 성공!" : "작전 실패", sub: `${TI.id === "normal" ? "" : TI.name + " · "}미션 ${n} · ${this.op.name} · 스테이지 ${Math.min(this.N, this.si + 1)}/${this.N}`, win, record: win && rec,
      stars: win ? (this.lives >= 3 || (this.lives >= 2 && this.finalStyle === "정면 돌파") ? 3 : this.lives >= 2 ? 2 : 1) : 0,   // 최종 보스를 장치 없이 정면으로 깨면 목숨 하나 덜 남아도 별 3개
      lines: [{ label: "점수", value: `${sc}` }, { label: "격추", value: `${this.kills}` }, { label: "남은 목숨", value: `${this.lives}` },
        ...(this.finalStyle ? [{ label: "보스 격파", value: this.finalStyle }] : []),
        ...(medal ? [{ label: "훈장", value: `🎖 +${medal}` }] : []),
        ...(gift ? [{ label: `${this.camp.name} ${TI.name} 완주`, value: `전용 외형 「${gift.name}」` }] : []),
        { label: "걸린 시간", value: fmtTime(this.time) }, { label: "최고 기록", value: `${records[this.recKey] || sc}` }],
    });
  }

  dispose() {
    this._saveRun(true);   // 미션 도중 나가기: 지금의 ⓟ·업그레이드·목숨을 진행에 남긴다 (끝난 판은 _end 가 이미 적었다)
    if (this.s.world && this.s.world.def) this.s.world.def._surf = false;   // 지상 결전 표시를 다음 판에 남기지 않는다
    if (this.siteGone) for (const f of this.siteGone) f();
    if (this.revBtn) { this.revBtn.remove(); this.revBtn = null; }
    this._clearGfx(); this._mxFree();
    if (this.arena) for (const m of this.arena) this.s.world.scene.remove(m);
    if (this.fog0 && this.s.world.scene.fog) this.s.world.scene.fog.color.copy(this.fog0);
    for (const b of this.brains) b._cleanup();
    if (this.shop) this.shop.dispose();
    if (this.perks) this.perks.dispose();
    if (this.comms) this.comms.dispose();
    if (this.amb) this.amb.dispose();
    if (this.ng) this.ng.dispose();
    super.dispose();
  }
}

installMissions(StrikeMode.prototype);
installGuide(StrikeMode.prototype);
installGimmicks(StrikeMode.prototype);
registerMode("strike", StrikeMode);
installSteps(StrikeMode.prototype);   // 마지막에: 위 기능들을 감싼다
