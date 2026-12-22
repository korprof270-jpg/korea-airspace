// 돌파 작전 단계별 변형 표 — 지구 맵 묶음 (city · canyon · factory · snow · island · moon · airbase · frost)
import { build } from "../stagevar.js";

// 네온 시티 · 돌파 작전 8단계 변형 (기본맵: 네온 밤의 도심). 요새는 늘 북동쪽 맵 밖(공사장·강나루 너머)
//  1 조용한 밤 남쪽 운동장 기습 → 2 흐린 새벽 상류 수문 우회 → 3 정전된 폭우 속 야시장 → 4 노을 아래 불타는 북서 단지
//  → 5 성벽으로 막힌 점령 구역 → 6 폭풍우 속 봉쇄된 강변 → 7 붉은 하늘 아래 첨탑 요새 공성 → 8 불타는 스카이라인 결전
//  구역 이름은 strikezones.js 의 city 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const city = (() => {
const NEON = { enemy: 0x5a1438, enemyGlow: 0xff2a6a, emblem: 0xff3a7a, wall: 0x353a48, wallTop: 0x22252e, metal: 0x2e323c, conc: 0x7a7c84, accent: 0xff3ad0, beam: 0xd8e4ff };
return {
  K: NEON,
  ops: {
    1: {
      name: "조용한 밤의 기습", tod: "base", weather: null, start: "종합운동장",
      brief: "도시가 잠든 사이 남쪽 종합운동장에서 출발한다. 적은 아직 북쪽 돔 일대에 깃발만 꽂아 두었다. 조용히, 빠르게.",
      overlay: [
        { k: "banner", where: "rim", zone: ["북쪽 돔", "공사장", "하늘역"], n: 4 },
        { k: "depot", where: "rim", zone: ["공사장", "강나루 부두"], n: 2 },
        { k: "barricade", where: "rim", zone: ["북쪽 돔", "하늘탑 금융가"], n: 3 },
      ],
    },
    2: {
      name: "흐린 새벽 · 수문 우회", tod: "dawn", env: { fog: { near: 200, far: 1100 }, windowGlow: 0.4 }, weather: { kind: "mist", density: 0.6 }, start: "상류 수문",
      brief: "새벽 안개가 강을 덮었다. 서쪽 상류 수문으로 우회해 적 보급선을 끊는다. 안개가 걷히기 전에 움직여라.",
      overlay: [
        { k: "depot", where: "rim", zone: ["성문·야시장", "아파트 단지", "공사장"], n: 3 },
        { k: "barricade", where: "rim", zone: ["하늘역", "아파트 단지", "천변"], n: 4 },
        { k: "tower", where: "rim", zone: ["공사장", "북쪽 돔"], n: 2, light: false },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "정전된 폭우", tod: "storm", env: { windowGlow: 0.25, glow: 1.25, hemi: 0.95, fog: { color: 0x141826, near: 140, far: 700 } }, weather: { kind: "rain", density: 1.1, dir: 60 }, start: "성문·야시장",
      brief: "적이 변전소를 끊어 도시가 꺼졌다. 폭우 속 야시장 골목에서 출발한다. 네온이 죽었으니 적 표식을 놓치지 마라.",
      overlay: [
        { k: "wreck", where: "lane", n: 5 },
        { k: "barricade", where: "rim", zone: ["천변", "달빛 공원", "하늘탑 금융가", "하늘역"], n: 6 },
        { k: "flood", where: "scatter", n: 6, sx: 18, sz: 12, r0: 10, c: 0x1a2a3a },
        { k: "crater", where: "scatter", n: 4, r: 5 },
        { k: "smoke", where: "front", n: 3, h: 70 },
      ],
    },
    4: {
      name: "노을 아래 불타는 단지", tod: "dusk", env: { windowGlow: 0.5 }, weather: { kind: "ash", density: 0.45 }, start: "아파트 단지",
      brief: "해가 진다. 북서 아파트 단지부터 전선이 맞닿았다. 무너진 거리와 불길을 따라 금융가로 밀고 들어가라.",
      overlay: [
        { k: "rubble", where: "scatter", n: 8, r: 9 },
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "wreck", where: "lane", n: 6 },
        { k: "fire", where: "rim", zone: ["하늘탑 금융가", "하늘역", "공사장", "대관람차·공연장"], n: 5 },
        { k: "smoke", where: "front", n: 4, h: 100, r: 8 },
        { k: "barbed", where: "rim", zone: ["하늘탑 금융가", "북쪽 돔", "공사장"], n: 4 },
        { k: "flak", where: "rim", zone: ["공사장", "북쪽 돔"], n: 2 },
      ],
    },
    5: {
      name: "성벽 구역", tod: "night", env: { windowGlow: 0.7 }, weather: { kind: "rain", density: 0.7, dir: 20 }, start: "달빛 공원",
      brief: "적이 북쪽 구역들을 성벽으로 둘러쳤다. 달빛 공원에서 출발해 성벽 문으로 파고든다. 감시탑 탐조등을 피해라.",
      overlay: [
        { k: "wall", zone: ["하늘역", "북쪽 돔", "공사장"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["하늘역", "북쪽 돔", "공사장", "방송탑 광장"], n: 5 },
        { k: "flak", where: "rim", zone: ["하늘탑 금융가", "공사장", "강나루 부두"], n: 3 },
        { k: "banner", where: "rim", zone: ["하늘역", "북쪽 돔", "공사장"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["북쪽 돔", "하늘역"], n: 2, s: 10 },
      ],
    },
    6: {
      name: "폭풍우 속 봉쇄된 강변", tod: "storm", env: { windowGlow: 0.45, glow: 1.5 }, weather: { kind: "storm", density: 1.1, dir: 75, lightningK: 0.35 }, start: "하늘탑 금융가",
      brief: "폭풍우가 몰아친다. 적이 강변과 부두를 철조망과 방벽으로 봉쇄했다. 금융가에서 동쪽 강나루까지 뚫어라.",
      overlay: [
        { k: "wall", zone: ["강나루 부두", "대관람차·공연장"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["천변", "강나루 부두", "대관람차·공연장", "달빛 공원"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["강나루 부두", "공사장", "대관람차·공연장"], n: 4 },
        { k: "bunker", where: "rim", zone: ["강나루 부두", "공사장"], n: 3 },
        { k: "flood", where: "scatter", n: 8, sx: 22, sz: 14, r0: 12, c: 0x18283a },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "첨탑 요새 공성", tod: "siege", env: { windowGlow: 0.6 }, weather: { kind: "rain", density: 0.5, dir: 40 }, start: "천변",
      brief: "북동쪽 요새 첨탑이 붉게 달아올랐다. 천변에서 출발한다. 방공 진지와 탐조등이 겹겹이다. 외곽부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["공사장", "강나루 부두", "북쪽 돔"], n: 4 },
        { k: "emblem", where: "rim", zone: ["공사장", "강나루 부두"], n: 2, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.2 },
      ],
    },
    8: {
      name: "불타는 스카이라인", tod: "inferno", env: { windowGlow: 0.5, glow: 2.2 }, weather: { kind: "embers", density: 1 }, start: "하늘역",
      brief: "도시 전체가 불타고 있다. 하늘역에서 마지막 출격이다. 요새 깊숙이 깨어나는 최종 병기를 막아라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 150, r: 10 },
        { k: "fire", where: "rim", zone: ["하늘탑 금융가", "대관람차·공연장", "공사장", "방송탑 광장"], n: 5, s: 1.3 },
        { k: "slab", where: "scatter", n: 3, len: 16, wid: 8, tilt: 16, r0: 10 },
      ],
    },
  },
};
})();

// 붉은 협곡 · 돌파 작전 8단계 변형 (기본맵: 맑은 낮의 붉은 협곡). 요새는 늘 북동쪽 맵 밖(메사 천문대 너머)
//  1 맑은 아침 남쪽 양수 발전소 정찰 → 2 모래바람 이는 서쪽 곁협곡 우회 → 3 노을 속 강 건너 교전 → 4 흐린 저녁 댐 공방
//  → 5 점령된 고원의 밤(성벽·탐조등) → 6 폭풍우·불어난 강의 협곡 → 7 붉은 밤의 광석 요새 공성 → 8 용광로처럼 타오르는 협곡 결전
export const canyon = (() => {
const ROCK = { conc: 0xa08a6a, wall: 0x7a5a42, wallTop: 0x5a3e2c, sand: 0xc0a070, olive: 0x6a6a3e, enemy: 0x8a2416, enemyGlow: 0xff4a2a, emblem: 0xff5a2a, metal: 0x46403a, rubble: [0xa0604a, 0x8a5040, 0x6e4a3a, 0xb07a5a], wood: 0x6a4628 };
return {
  K: ROCK,
  ops: {
    1: {
      name: "협곡 입구 정찰", tod: "base", weather: null, start: "상류 양수 발전소",
      brief: "남쪽 저수지 기슭, 양수 발전소에서 출발한다. 적 선발대가 광산과 돌다리 쪽에 막 자리를 잡았다. 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["광산", "돌다리", "풍력 단지"], n: 4 },
        { k: "depot", where: "rim", zone: ["광산", "풍력 단지"], n: 3 },
        { k: "barricade", where: "rim", zone: ["돌다리", "흔들다리"], n: 2 },
      ],
    },
    2: {
      name: "모래바람 · 곁협곡 우회", tod: "dawn", env: { fog: { near: 240, far: 1500 } }, weather: { kind: "sand", density: 0.55, dir: 10 }, start: "절벽 마을 곁협곡",
      brief: "아침 모래바람이 협곡을 훑는다. 서쪽 곁협곡 절벽 마을로 돌아 들어가 적 보급로를 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["후두 바위 정원", "풍력 단지", "폭포 골짜기"], n: 3, light: false },
        { k: "barbed", where: "rim", zone: ["돌다리", "폭포 골짜기", "호숫가 유적"], n: 3 },
        { k: "depot", where: "rim", zone: ["광산", "하류 호수", "후두 바위 정원"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 속 도하 교전", tod: "dusk", weather: null, start: "폭포 골짜기",
      brief: "해가 협곡 벽에 걸렸다. 강 양쪽에서 교전이 시작됐다. 폭포 골짜기에서 출발해 부서진 다리들을 건너라.",
      overlay: [
        { k: "crater", where: "scatter", n: 8, r: 6 },
        { k: "wreck", where: "lane", n: 6 },
        { k: "rubble", where: "rim", zone: ["돌다리", "흔들다리", "바늘귀 협곡"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["돌다리", "후두 바위 정원"], n: 3 },
        { k: "barricade", where: "rim", zone: ["후두 바위 정원", "바늘귀 협곡"], n: 4 },
      ],
    },
    4: {
      name: "흐린 저녁 · 댐 공방", tod: "overcast", env: { sunColor: 0xffb88a, horizonGlow: 0x3a1a10 }, weather: { kind: "sand", density: 0.8, dir: 200 }, start: "호숫가 유적",
      brief: "구름이 몰려온다. 적이 댐 수문을 노린다. 호숫가 유적에서 출발해 협곡을 따라 남쪽 댐까지 밀어붙여라.",
      overlay: [
        { k: "flak", where: "rim", zone: ["후두 바위 정원", "댐·저수지", "광산"], n: 4 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "fire", where: "rim", zone: ["광산", "풍력 단지"], n: 3 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "hedgehogs", where: "rim", zone: ["댐·저수지", "돌다리"], n: 3 },
        { k: "smoke", where: "scatter", n: 3, h: 90 },
      ],
    },
    5: {
      name: "점령된 고원의 밤", tod: "night", env: { fog: { color: 0x1a1620 } }, weather: { kind: "sand", density: 0.6, dir: 120, color: 0xb08a68 }, start: "흔들다리",
      brief: "동쪽 고원이 적 손에 넘어갔다. 바위 기둥 사이에 성벽과 감시탑이 섰다. 흔들다리에서 출발해 탐조등 아래를 낮게 넘어라.",
      overlay: [
        { k: "wall", zone: ["후두 바위 정원", "풍력 단지"], h: 6, gap: 14 },
        { k: "tower", where: "rim", zone: ["후두 바위 정원", "풍력 단지", "광산", "메사 전파 천문대"], n: 5 },
        { k: "bunker", where: "rim", zone: ["바늘귀 협곡", "광산"], n: 3 },
        { k: "flak", where: "rim", zone: ["풍력 단지", "광산"], n: 3 },
        { k: "banner", where: "rim", zone: ["후두 바위 정원", "풍력 단지", "광산"], n: 5 },
        { k: "emblem", where: "rim", zone: ["풍력 단지"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "폭풍우 · 불어난 강", tod: "storm", weather: { kind: "storm", density: 1, dir: 250, lightningK: 0.4 }, water: { dy: 1.2 }, start: "돌다리",
      brief: "폭풍우에 댐이 넘친다. 강물이 불어 협곡 바닥이 잠겼다. 돌다리에서 출발해 물 위를 낮게 날지 마라. 고원 진지를 뚫어라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["후두 바위 정원", "광산", "풍력 단지", "댐·저수지"], n: 4 },
        { k: "bunker", where: "rim", zone: ["광산", "풍력 단지", "댐·저수지"], n: 3 },
        { k: "barbed", where: "rim", zone: ["광산", "후두 바위 정원", "풍력 단지"], n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "광석 요새 공성", tod: "siege", weather: { kind: "ash", density: 0.5, dir: 300 }, start: "바늘귀 협곡",
      brief: "북동쪽 메사 너머 광석 요새가 불을 밝혔다. 바늘귀 협곡에서 출발한다. 방공 진지 → 실드 → 핵심 순서다.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["메사 전파 천문대", "후두 바위 정원"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "타오르는 협곡", tod: "inferno", weather: { kind: "embers", density: 1, dir: 300 }, start: "후두 바위 정원",
      brief: "적이 조립한 최종 병기가 협곡을 불태운다. 후두 바위 정원에서 마지막 출격. 요새를 부수고 병기를 멈춰라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11 },
        { k: "fire", where: "rim", zone: ["광산", "풍력 단지", "메사 전파 천문대", "돌다리"], n: 5, s: 1.3 },
      ],
    },
  },
};
})();

// 석양의 항만 · 돌파 작전 8단계 변형 (기본맵: 석양의 부두·창고·야적장). 요새는 늘 북쪽 바다 쪽 맵 밖(해상 플랫폼 너머)
//  1 맑은 한낮 남쪽 세관 정문 침투 → 2 바다 안개 낀 새벽 건선거 우회 → 3 석양 속 조선소 교전 → 4 불타는 컨테이너 야적장의 저녁
//  → 5 밤비 속 성벽 두른 창고 지대 → 6 폭풍 해일에 잠긴 정유 단지 → 7 붉은 밤 탱크 단지 요새 공성 → 8 기름 불바다가 된 화물선 부두 결전
//  구역 이름은 strikezones.js 의 factory 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const factory = (() => {
const PORT = { conc: 0x8a8a86, wall: 0x4a4e56, wallTop: 0x30343a, metal: 0x3c424a, sand: 0xa89a74, olive: 0x4e5a40, enemy: 0x8a1e22, enemyGlow: 0xff4a32, emblem: 0xff5a3a, accent: 0xe0a020, water: 0x1c4658, wood: 0x6a4e34, rubble: [0x8a8680, 0x6a6864, 0x7a5a48, 0x5a5e66] };
// 1단계: 석양이 기본인 항만을 맑은 한낮으로
const NOON = {
  sky: { top: 0x3a76cc, horizon: 0xcfe2f2, bottom: 0x9cb2c4 }, sunDir: [-0.42, 0.66, -0.62], sunColor: 0xfff2dc, sun: 3.1,
  hemiSky: 0xc4d8ff, hemiGround: 0x6e665a, cloud: 0.4, cloudLit: 0xffffff, cloudDark: 0x9aa8bc, horizonGlow: 0x000000, fog: { color: 0xc8d6e4, near: 280, far: 1700 },
};
return {
  K: PORT,
  ops: {
    1: {
      name: "한낮의 세관 정문", tod: "base", env: NOON, weather: null, start: "세관 정문",
      brief: "맑은 한낮, 남쪽 세관 정문에서 출발한다. 적은 아직 북쪽 부두에 선발대만 내렸다. 검색대를 지나 항만 안쪽을 살펴라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["화물선 부두", "저장 탱크·파이프 랙", "해상 플랫폼"], n: 4 },
        { k: "depot", where: "rim", zone: ["화물선 부두", "대형 창고"], n: 3 },
        { k: "barricade", where: "rim", zone: ["화물선 부두", "등대 방파제"], n: 2 },
      ],
    },
    2: {
      name: "바다 안개 · 건선거 우회", tod: "dawn", env: { fog: { color: 0xd8c4c0, near: 180, far: 1000 } }, weather: { kind: "mist", density: 0.8, dir: 200 }, start: "건선거",
      brief: "새벽 바다 안개가 부두를 덮었다. 서쪽 끝 건선거에서 출발해 조선소 옆으로 돌아 들어간다. 안개가 걷히기 전에 적 보급로를 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["조선소", "대형 창고", "등대 방파제"], n: 3, light: false },
        { k: "barricade", where: "rim", zone: ["대형 창고", "컨테이너 야적장", "저장 탱크·파이프 랙"], n: 4 },
        { k: "depot", where: "rim", zone: ["조선소", "화물선 부두", "컨테이너 야적장"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "석양의 조선소 교전", tod: "base", env: { fog: { near: 220, far: 1300 } }, weather: null, start: "조선소",
      brief: "해가 바다로 진다. 짓다 만 군함 옆 조선소에서 교전이 붙었다. 골리앗 크레인 아래를 지나 창고 지대로 밀고 들어가라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["대형 창고", "조선소", "건선거"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["조선소", "대형 창고"], n: 3 },
        { k: "barricade", where: "rim", zone: ["대형 창고", "저장 탱크·파이프 랙", "화물선 부두"], n: 4 },
      ],
    },
    4: {
      name: "불타는 컨테이너 야적장", tod: "dusk", env: { sky: { horizon: 0xe8703a }, fog: { color: 0x8a5040 } }, weather: { kind: "ash", density: 0.5, dir: 300 }, start: "컨테이너 야적장",
      brief: "저녁 하늘에 검은 연기가 오른다. 컨테이너 야적장이 불탄다. 갠트리 크레인 사이에서 출발해 사장교와 탱크 단지로 밀어붙여라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["컨테이너 야적장", "수로·사장교", "저장 탱크·파이프 랙", "대형 창고"], n: 5 },
        { k: "smoke", where: "front", n: 4, h: 120, r: 9 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "front", n: 5, r: 6 },
        { k: "slab", where: "near", near: [214, 92], rad: 60, min: 30, n: 2, len: 16, wid: 7, tilt: 14, r0: 10 },
        { k: "flak", where: "rim", zone: ["저장 탱크·파이프 랙", "화물선 부두"], n: 2 },
      ],
    },
    5: {
      name: "성벽 두른 창고 지대", tod: "night", env: { lamps: true, fog: { color: 0x141a26 } }, weather: { kind: "rain", density: 0.7, dir: 210 }, start: "대형 창고",
      brief: "밤비가 내린다. 적이 부두와 탱크 단지를 성벽으로 둘러쳤다. 대형 창고에서 출발해 성문 틈으로 파고든다. 탐조등을 피해라.",
      overlay: [
        { k: "wall", zone: ["화물선 부두", "저장 탱크·파이프 랙"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["화물선 부두", "저장 탱크·파이프 랙", "등대 방파제", "정유 단지"], n: 5 },
        { k: "flak", where: "rim", zone: ["화물선 부두", "정유 단지", "등대 방파제"], n: 3 },
        { k: "banner", where: "rim", zone: ["화물선 부두", "저장 탱크·파이프 랙", "정유 단지"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "flood", where: "scatter", n: 5, sx: 18, sz: 12, r0: 10, c: 0x1a2834 },
      ],
    },
    6: {
      name: "폭풍 해일의 정유 단지", tod: "storm", env: { lamps: true }, weather: { kind: "storm", density: 1.1, dir: 20, lightningK: 0.35 }, start: "정유 단지",
      brief: "폭풍 해일이 부두를 덮친다. 물에 잠긴 정유 단지에서 출발한다. 적이 방파제와 부두를 철조망과 벙커로 봉쇄했다. 북쪽으로 뚫어라.",
      water: { dy: 0.6 },
      overlay: [
        { k: "wall", zone: ["등대 방파제"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["화물선 부두", "등대 방파제", "저장 탱크·파이프 랙", "대형 창고"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["화물선 부두", "등대 방파제", "저장 탱크·파이프 랙"], n: 4 },
        { k: "bunker", where: "rim", zone: ["화물선 부두", "등대 방파제"], n: 3 },
        { k: "flood", where: "scatter", n: 8, sx: 24, sz: 16, r0: 12, c: 0x1a3040 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "탱크 단지 요새 공성", tod: "siege", env: { lamps: true }, weather: { kind: "ash", density: 0.5, dir: 20 }, start: "저장 탱크·파이프 랙",
      brief: "북쪽 바다 요새가 붉게 달아올랐다. 저장 탱크 단지에서 출발한다. 부두와 플랫폼을 잇는 방공망을 바깥부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["화물선 부두", "등대 방파제", "해상 플랫폼"], n: 4 },
        { k: "emblem", where: "rim", zone: ["화물선 부두"], n: 1, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.2 },
        { k: "smoke", where: "rim", zone: ["정유 단지", "저장 탱크·파이프 랙"], n: 3, h: 130, r: 9, dark: true },
      ],
    },
    8: {
      name: "불바다의 화물선 부두", tod: "inferno", env: { sky: { horizon: 0xe05a20 }, fog: { color: 0x4a2010 } }, weather: { kind: "embers", density: 1, dir: 20 }, start: "화물선 부두",
      brief: "새어 나온 기름에 불이 붙어 항만이 불바다다. 화물선 부두에서 마지막 출격이다. 바다 요새의 최종 병기를 막아라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11, dark: true },
        { k: "fire", where: "rim", zone: ["정유 단지", "저장 탱크·파이프 랙", "대형 창고", "등대 방파제"], n: 6, s: 1.3 },
        { k: "slab", where: "scatter", n: 2, len: 16, wid: 8, tilt: 16, r0: 10 },
      ],
    },
  },
};
})();

// 설국 산장 · 돌파 작전 8단계 변형 (기본맵: 맑게 갠 겨울 낮의 알프스 마을). 요새는 늘 북서쪽 빙원 맵 밖(빙하 크레바스·연구 기지 너머)
//  1 맑은 낮 동쪽 바이애슬론 경기장 정찰 → 2 흐린 아침 눈발 속 산악 철도역 → 3 노을 진 알프스 마을 탈환전 → 4 눈 내리는 저녁 곤돌라 하부역
//  → 5 밤의 얼어붙은 호수 비행장(성벽·탐조등) → 6 눈보라 속 트레슬 다리·슬로프 → 7 붉은 밤 빙원 요새 공성 → 8 오로라 아래 눈보라 결전
//  구역 이름은 strikezones.js 의 snow 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const snow = (() => {
const FROST = { conc: 0xb8c0c8, wall: 0x5a626e, wallTop: 0xe8eef4, metal: 0x3e4650, sand: 0xc8c4b4, olive: 0x5a6450, enemy: 0x7a1a26, enemyGlow: 0xff4a4a, emblem: 0xff5a4a, ice: 0xd8f0fc, wood: 0x6a4630, rubble: [0xc8d0d8, 0x8a929c, 0x6e7680, 0xa8b0b8] };
return {
  K: FROST,
  ops: {
    1: {
      name: "설원 경기장 정찰", tod: "base", weather: null, start: "바이애슬론 경기장",
      brief: "눈부신 겨울 한낮, 동쪽 바이애슬론 경기장에서 출발한다. 적 선발대가 마을과 곤돌라에 막 깃발을 꽂았다. 조용히 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["알프스 마을", "곤돌라 하부역", "얼어붙은 호수"], n: 4 },
        { k: "depot", where: "rim", zone: ["곤돌라 하부역", "산악 철도역"], n: 2 },
        { k: "barricade", where: "rim", zone: ["알프스 마을", "트레슬 다리"], n: 3 },
      ],
    },
    2: {
      name: "눈발 속 산악 철도역", tod: "overcast", weather: { kind: "snow", density: 0.6, dir: 230 }, start: "산악 철도역",
      brief: "하늘이 낮게 내려앉고 눈발이 날린다. 남쪽 산악 철도역에서 출발한다. 제설 열차로 들어오는 적 증원을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["알프스 마을", "얼어붙은 호수", "곤돌라 하부역"], n: 3, light: false },
        { k: "barricade", where: "rim", zone: ["알프스 마을", "곤돌라 하부역", "얼어붙은 호수"], n: 4 },
        { k: "depot", where: "rim", zone: ["얼어붙은 호수", "알프스 마을", "스키 슬로프"], n: 3 },
        { k: "barbed", where: "rim", zone: ["알프스 마을"], n: 2 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 진 마을 탈환전", tod: "dusk", env: { fog: { color: 0xd8a8a0 } }, weather: null, start: "알프스 마을",
      brief: "해가 산마루에 걸렸다. 알프스 마을 교회에 주민이 갇혀 있다. 마을에서 출발해 무너진 거리를 지나 곤돌라 쪽으로 밀어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["알프스 마을", "곤돌라 하부역", "산악 철도역"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["알프스 마을", "곤돌라 하부역"], n: 3 },
        { k: "barricade", where: "rim", zone: ["스키 슬로프", "얼어붙은 호수", "트레슬 다리"], n: 4 },
      ],
    },
    4: {
      name: "눈 내리는 저녁 · 곤돌라 공방", tod: "dusk", env: { sky: { horizon: 0xe0907a }, cloud: 0.8 }, weather: { kind: "snow", density: 0.9, dir: 250 }, start: "곤돌라 하부역",
      brief: "저녁 눈이 굵어진다. 적이 곤돌라로 산 위에 병력을 올린다. 곤돌라 하부역에서 출발해 슬로프와 점프대 진지를 부숴라.",
      overlay: [
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "fire", where: "rim", zone: ["스키 슬로프", "곤돌라 하부역", "트레슬 다리"], n: 4 },
        { k: "smoke", where: "front", n: 4, h: 100, r: 8 },
        { k: "barbed", where: "rim", zone: ["스키 슬로프", "스키 점프대", "얼어붙은 호수"], n: 4 },
        { k: "flak", where: "rim", zone: ["스키 점프대", "스키 슬로프"], n: 2 },
      ],
    },
    5: {
      name: "얼어붙은 호수 비행장의 밤", tod: "night", env: { fog: { color: 0x182034 } }, weather: { kind: "snow", density: 0.8, dir: 200 }, start: "얼어붙은 호수",
      brief: "밤이다. 적이 얼어붙은 호수에 수송기 착륙장을 닦고 둘레 구역에 성벽을 쳤다. 호숫가에서 출발해 탐조등을 피해 파고든다.",
      overlay: [
        { k: "wall", zone: ["스키 점프대", "통나무 캠프"], h: 7, gap: 14 },
        { k: "ice", where: "near", near: [-105, 172], rad: 95, min: 40, n: 4 },
        { k: "tower", where: "rim", zone: ["얼어붙은 호수", "스키 점프대", "통나무 캠프", "스키 슬로프"], n: 5 },
        { k: "flak", where: "rim", zone: ["얼어붙은 호수", "통나무 캠프", "스키 슬로프"], n: 3 },
        { k: "banner", where: "rim", zone: ["스키 점프대", "통나무 캠프", "얼어붙은 호수"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["얼어붙은 호수"], n: 1, s: 11 },
      ],
    },
    6: {
      name: "눈보라 속 트레슬 다리", tod: "storm", env: { fog: { color: 0x3a4250, near: 140, far: 680 }, cloudLit: 0x8a94a8 }, weather: { kind: "blizzard", density: 1, dir: 300, wind: 12 }, start: "스키 슬로프",
      brief: "눈보라가 골짜기를 삼켰다. 적 보급 열차가 트레슬 다리를 건넌다. 슬로프 산장에서 출발해 무너진 다리와 벙커를 뚫고 산마루로 올라라.",
      overlay: [
        { k: "slab", where: "near", near: [151, -82], rad: 70, min: 32, n: 2, len: 18, wid: 7, tilt: 16, r0: 10 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["트레슬 다리", "정상 천문대", "스키 점프대", "상류 댐"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["정상 천문대", "스키 점프대", "빙하 크레바스"], n: 4 },
        { k: "bunker", where: "rim", zone: ["정상 천문대", "빙하 크레바스", "트레슬 다리"], n: 3 },
        { k: "ice", where: "scatter", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "빙원 요새 공성", tod: "siege", env: { fog: { color: 0x2a1a22 } }, weather: { kind: "snow", density: 0.8, dir: 320 }, start: "통나무 캠프",
      brief: "북서쪽 빙원 요새가 붉게 달아올랐다. 통나무 캠프에서 출발한다. 크레바스와 연구 기지를 두른 방공 진지를 바깥부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["빙하 크레바스", "빙하 연구 기지", "정상 천문대"], n: 4 },
        { k: "emblem", where: "rim", zone: ["빙하 크레바스", "빙하 연구 기지"], n: 2, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.1 },
        { k: "ice", where: "near", near: [-145, -80], rad: 90, min: 40, n: 3 },
      ],
    },
    8: {
      name: "오로라 아래 눈보라 결전", tod: "storm",
      env: { sky: { top: 0x04101a, horizon: 0x1a5a4a, bottom: 0x060a12 }, horizonGlow: 0x1a6a4a, cloudLit: 0x4aa880, cloudDark: 0x0a1a20, fog: { color: 0x1a2a32, near: 150, far: 720 }, hemiSky: 0x5a8aa0 },
      weather: { kind: "blizzard", density: 1.2, dir: 320, wind: 13 }, start: "빙하 크레바스",
      brief: "초록 오로라가 눈보라 위로 너울진다. 빙하 크레바스에서 마지막 출격이다. 얼음 요새 깊은 곳의 최종 병기를 막아라.",
      auto: 5,
      overlay: [
        { k: "fire", where: "rim", zone: ["정상 천문대", "빙하 연구 기지", "스키 점프대", "통나무 캠프"], n: 5, s: 1.2 },
        { k: "smoke", where: "scatter", n: 3, h: 140, r: 10 },
        { k: "ice", where: "scatter", n: 4 },
        { k: "slab", where: "scatter", n: 2, len: 16, wid: 8, tilt: 16, r0: 10 },
      ],
    },
  },
};
})();

// 화산섬 · 돌파 작전 8단계 변형 (기본맵: 한낮의 열대 화산섬). 요새는 늘 남동쪽 바다 맵 밖(지열 곶 너머)
//  1 맑은 한낮 북서 환초 정찰 → 2 바다 안개 낀 새벽 라군 침투 → 3 노을 속 리조트 인질 구출전 → 4 화산재 날리는 저녁 정글 폭포
//  → 5 밀물 차오르는 밤의 시스택 잠수함 기지 → 6 잿비 폭풍 속 등대 바위섬 → 7 붉은 밤 활주로 요새 공성 → 8 분화하는 화산 아래 용암 강 결전
//  구역 이름은 strikezones.js 의 island 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
// 밤·폭풍·용암빛 단계에서 한낮의 청록 바다가 떠 보이지 않게 수면 깊은 색을 어둡게 바꾸고 항목을 짓는다 (함수 꼴 overlay)
export const island = (() => {
const sea = (hex, list) => (w, K, cx) => {
  const u = w.waterMesh && w.waterMesh.material && w.waterMesh.material.uniforms;
  if (u && u.deep) u.deep.value.setHex(hex);
  for (const e of list) { try { build(cx, e); } catch (err) { cx.skipped.push(`${e.k}: ${err.message}`); } }
};
const LAVA = { conc: 0x9a948a, wall: 0x3e3a38, wallTop: 0x2a2624, sand: 0xd8c89a, olive: 0x4e6040, metal: 0x3a3e44, enemy: 0x8a2018, enemyGlow: 0xff5a22, emblem: 0xff6a2a, burnt: 0x241e1c, water: 0x1a7a90, wood: 0x7a5434, rubble: [0x4a4440, 0x5a5048, 0x3a3634, 0x6a5a4a] };
return {
  K: LAVA,
  ops: {
    1: {
      name: "환초 정찰", tod: "base", weather: null, start: "환초",
      brief: "눈부신 열대 한낮, 북쪽 환초에서 출발한다. 적 선발대가 라군과 리조트에 막 상륙했다. 산호 고리를 지나 섬으로 다가가라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["라군·수상 방갈로", "리조트", "정글 폭포"], n: 4 },
        { k: "depot", where: "rim", zone: ["라군·수상 방갈로", "리조트"], n: 3 },
        { k: "barricade", where: "rim", zone: ["리조트", "정글 폭포"], n: 2 },
      ],
    },
    2: {
      name: "바다 안개 · 라군 침투", tod: "dawn", env: { fog: { color: 0xe0d0d0, near: 180, far: 1000 } }, weather: { kind: "mist", density: 0.8, dir: 160 }, start: "라군·수상 방갈로",
      brief: "새벽 바다 안개가 라군을 덮었다. 수상 방갈로 사이에서 출발해 적 상륙정을 피해 섬 안쪽으로 숨어든다.",
      overlay: [
        { k: "tower", where: "rim", zone: ["리조트", "정글 폭포", "등대 바위섬"], n: 3, light: false },
        { k: "barricade", where: "rim", zone: ["리조트", "정글 폭포", "섬 활주로"], n: 4 },
        { k: "depot", where: "rim", zone: ["리조트", "섬 활주로", "용암 동굴"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 속 리조트 구출전", tod: "dusk", weather: null, start: "리조트",
      brief: "해가 바다로 진다. 리조트 손님들이 인질로 잡혀 있다. 수영장 옆에서 출발해 교전 속 정글로 밀고 들어가라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["리조트", "정글 폭포"], n: 3, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["리조트", "라군·수상 방갈로"], n: 3 },
        { k: "barricade", where: "rim", zone: ["정글 폭포", "섬 활주로", "분화구"], n: 4 },
      ],
    },
    4: {
      name: "화산재 날리는 정글", tod: "dusk", env: { sky: { horizon: 0xd8703a }, fog: { color: 0x9a6048 }, cloud: 0.7 }, weather: { kind: "ash", density: 0.6, dir: 220 }, start: "정글 폭포",
      brief: "화산이 다시 깨어나 저녁 하늘에 재가 날린다. 정글 폭포에서 출발해 흔들다리를 건너 분화구 쪽 적 중계소를 부숴라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["정글 폭포", "용암 동굴", "분화구"], n: 4 },
        { k: "smoke", where: "front", n: 4, h: 110, r: 9 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "crater", where: "front", n: 5, r: 6 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "barbed", where: "rim", zone: ["분화구", "용암 동굴", "섬 활주로"], n: 4 },
        { k: "flak", where: "rim", zone: ["섬 활주로", "분화구"], n: 2 },
      ],
    },
    5: {
      name: "밀물 속 시스택 기지", tod: "night", env: { fog: { color: 0x141c2a } }, weather: { kind: "mist", density: 0.9, dir: 150 }, start: "시스택",
      brief: "밤 밀물이 차오른다. 시스택 사이 적 잠수함 기지에서 출발해 성벽 두른 용암 동굴과 분화구 진지로 파고든다. 탐조등을 피해라.",
      water: { dy: 0.8 },
      overlay: sea(0x0a3644, [
        { k: "wall", zone: ["용암 동굴", "분화구"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["용암 동굴", "분화구", "초승달 섬", "용암 강"], n: 5 },
        { k: "flak", where: "rim", zone: ["분화구", "섬 활주로", "용암 강"], n: 3 },
        { k: "banner", where: "rim", zone: ["분화구", "용암 동굴", "섬 활주로"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["분화구"], n: 1, s: 11 },
      ]),
    },
    6: {
      name: "잿비 폭풍 · 등대 바위섬", tod: "storm", env: { fog: { color: 0x221c1c } }, weather: { kind: "storm", density: 1, dir: 240, color: 0xb0a8a0, lightningK: 0.3 }, start: "등대 바위섬",
      brief: "재가 섞인 비가 몰아친다. 등대 바위섬에서 출발한다. 적이 외항과 활주로를 철조망과 벙커로 봉쇄했다. 남쪽으로 뚫어라.",
      water: { dy: 1.0 },
      overlay: sea(0x0c2a32, [
        { k: "wall", zone: ["외항"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["섬 활주로", "외항", "용암 강", "분화구"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["외항", "섬 활주로", "용암 강"], n: 4 },
        { k: "bunker", where: "rim", zone: ["섬 활주로", "외항"], n: 3 },
        { k: "flood", where: "scatter", n: 6, sx: 20, sz: 14, r0: 11, c: 0x1a3a44 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ]),
    },
    7: {
      name: "활주로 요새 공성", tod: "siege", env: { horizonGlow: 0x8a2a08 }, weather: { kind: "ash", density: 0.7, dir: 210 }, start: "섬 활주로",
      brief: "남동쪽 바다 요새가 용암빛으로 달아올랐다. 섬 활주로에서 출발한다. 지열 곶과 외항을 두른 방공망을 바깥부터 무너뜨려라.",
      auto: 4,
      overlay: sea(0x1e2228, [
        { k: "tower", where: "rim", zone: ["지열 곶", "외항", "용암 강"], n: 4 },
        { k: "emblem", where: "rim", zone: ["지열 곶", "외항"], n: 2, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.2 },
      ]),
    },
    8: {
      name: "분화하는 화산 · 용암 강 결전", tod: "inferno", env: { sky: { horizon: 0xff5a1a }, horizonGlow: 0xa03008, fog: { color: 0x4a1a0c } }, weather: { kind: "ash", density: 1.2, dir: 200, color2: 0xff7a2a, mix: 0.3 }, start: "용암 강",
      brief: "화산이 터졌다. 하늘이 잿빛과 용암빛으로 갈라진다. 용암 강에서 마지막 출격이다. 바다 요새의 최종 병기를 막아라.",
      auto: 5,
      overlay: sea(0x2a1a14, [
        { k: "smoke", where: "scatter", n: 4, h: 170, r: 12, dark: true },
        { k: "fire", where: "rim", zone: ["분화구", "용암 강", "섬 활주로", "지열 곶"], n: 6, s: 1.3 },
        { k: "rubble", where: "front", n: 3, r: 9 },
      ]),
    },
  },
};
})();

// 달 기지 · 돌파 작전 8단계 변형 (기본맵: 별 가득한 검은 하늘 아래 잿빛 기지). 요새는 늘 동쪽 맵 밖(릴 협곡·얼음 채굴 분지 너머)
//  우주 맵이라 시간대는 하늘을 건드리지 않고 햇빛·반구광 색만 바꾼다. 날씨는 낮은 중력에 느리게 뜨는 먼지와 잔해
//  1 한낮 서쪽 제2 착륙장 정찰 → 2 매스 드라이버 산마루 우회 → 3 낮은 해 아래 채굴 크레이터 교전 → 4 지구빛 저녁 온실 돔 공방
//  → 5 달 밤의 거주 구역(성벽·탐조등) → 6 먼지 폭풍 속 전파 관측 고원 → 7 붉게 물든 태양광 단지 요새 공성 → 8 잔해 비 내리는 로켓 발사대 결전
//  구역 이름은 strikezones.js 의 moon 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const moon = (() => {
const LUNA = { conc: 0x9a9a9e, wall: 0x50545c, wallTop: 0x34373e, metal: 0x3a3e46, sand: 0x8a8880, olive: 0x5a5e58, enemy: 0x7a1a2a, enemyGlow: 0xff3a4a, emblem: 0xff4a5a, accent: 0xe0b020, burnt: 0x2a2a2c, wreck: 0x3a3a3e, beam: 0xd8e4ff, rubble: [0x8a8a8e, 0x6e6e72, 0x5a5a5e, 0x9a9690] };
return {
  K: LUNA,
  ops: {
    1: {
      name: "제2 착륙장 정찰", tod: "base", weather: null, start: "제2 착륙장",
      brief: "해가 높이 뜬 달의 한낮, 서쪽 외딴 제2 착륙장에서 출발한다. 적 강하선이 중앙 착륙장과 온실에 막 내렸다. 조용히 다가가라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["착륙장", "온실 돔", "거주 구역"], n: 4 },
        { k: "depot", where: "rim", zone: ["착륙장", "채굴 크레이터"], n: 3 },
        { k: "barricade", where: "rim", zone: ["온실 돔", "거주 구역"], n: 2 },
      ],
    },
    2: {
      name: "매스 드라이버 산마루 우회", tod: "base", env: { sunColor: 0xfff0e0, hemi: 0.46 }, weather: { kind: "dust", density: 0.5, dir: 60 }, start: "매스 드라이버",
      brief: "북서쪽 가속 레일 산마루로 돌아 들어간다. 레일이 쏘아 올리는 광석 먼지가 낮게 떠다닌다. 적 보급로를 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["전파 관측 고원", "태양광 단지", "채굴 크레이터"], n: 3, light: false },
        { k: "barricade", where: "rim", zone: ["거주 구역", "태양광 단지", "착륙장"], n: 4 },
        { k: "depot", where: "rim", zone: ["매스 드라이버", "전파 관측 고원", "온실 돔"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "낮은 해 · 채굴 크레이터 교전", tod: "dusk", env: { sunDir: [0.86, 0.14, 0.48], sun: 3.0, sunColor: 0xfff0dc, hemiSky: 0xa8b4d8 }, weather: null, start: "채굴 크레이터",
      brief: "해가 지평선에 걸려 그림자가 길게 늘어진다. 채굴 크레이터에서 교전이 붙었다. 제련소를 지나 온실 쪽으로 밀어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 8, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["채굴 크레이터", "온실 돔", "제2 착륙장"], n: 4, r: 8 },
        { k: "fire", where: "rim", zone: ["채굴 크레이터", "온실 돔"], n: 2 },
        { k: "barricade", where: "rim", zone: ["온실 돔", "거주 구역", "착륙장"], n: 4 },
      ],
    },
    4: {
      name: "지구빛 저녁 · 온실 돔 공방", tod: "dusk", env: { sunDir: [0.9, 0.08, 0.42], sun: 2.2, sunColor: 0xe8d8c8, hemiSky: 0x7a9ae8, hemiGround: 0x3a4458 }, weather: { kind: "dust", density: 0.6, dir: 90 }, start: "온실 돔",
      brief: "해가 지고 푸른 지구빛이 기지를 비춘다. 적이 온실을 탄약 창고로 바꿨다. 온실 돔에서 출발해 거주 구역과 1세대 폐기지로 밀어붙여라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["온실 돔", "착륙장", "1세대 폐기지"], n: 4 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["거주 구역", "착륙장", "로켓 발사대"], n: 4 },
        { k: "flak", where: "rim", zone: ["로켓 발사대", "착륙장"], n: 2 },
      ],
    },
    5: {
      name: "달 밤의 거주 구역", tod: "night", env: { lamps: true }, weather: { kind: "dust", density: 0.5, dir: 30 }, start: "거주 구역",
      brief: "긴 달 밤이 시작됐다. 적이 발사대와 태양광 단지를 성벽으로 둘러쳤다. 거주 돔에서 출발해 성문 틈으로 파고든다. 탐조등을 피해라.",
      overlay: [
        { k: "wall", zone: ["로켓 발사대", "태양광 단지"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["로켓 발사대", "태양광 단지", "릴 협곡·용암 동굴", "착륙장"], n: 5 },
        { k: "flak", where: "rim", zone: ["로켓 발사대", "태양광 단지", "전파 관측 고원"], n: 3 },
        { k: "banner", where: "rim", zone: ["로켓 발사대", "태양광 단지", "릴 협곡·용암 동굴"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["태양광 단지"], n: 1, s: 11 },
      ],
    },
    6: {
      name: "먼지 폭풍 속 관측 고원", tod: "night", env: { lamps: true, hemi: 0.42 }, weather: { kind: "dust", density: 1.6, dir: 70, wind: 2.2, alpha: 0.6 }, start: "전파 관측 고원",
      brief: "태양 폭풍에 대전된 먼지가 떠올라 시야를 가린다. 전파 관측 고원에서 출발해 철조망과 벙커로 막힌 동쪽 릴 협곡을 뚫어라.",
      overlay: [
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["태양광 단지", "릴 협곡·용암 동굴", "로켓 발사대", "얼음 채굴 분지"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["태양광 단지", "릴 협곡·용암 동굴", "로켓 발사대"], n: 4 },
        { k: "bunker", where: "rim", zone: ["릴 협곡·용암 동굴", "태양광 단지", "얼음 채굴 분지"], n: 3 },
        { k: "crater", where: "scatter", n: 5, r: 6 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "태양광 단지 요새 공성", tod: "siege", env: { sunColor: 0xe8b8b0, hemiSky: 0x6a5a7a }, weather: { kind: "dust", density: 0.7, dir: 90 }, start: "태양광 단지",
      brief: "동쪽 지평선 너머 요새가 붉게 달아올랐다. 태양광 단지에서 출발한다. 릴 협곡과 얼음 채굴 분지를 두른 방공망을 바깥부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["릴 협곡·용암 동굴", "얼음 채굴 분지", "추진제 저장소"], n: 4 },
        { k: "emblem", where: "rim", zone: ["릴 협곡·용암 동굴", "얼음 채굴 분지"], n: 2, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.1 },
      ],
    },
    8: {
      name: "잔해 비 내리는 발사대 결전", tod: "inferno", env: { lamps: true, sunColor: 0xffc8a0, hemiSky: 0x9a7a8a, hemiGround: 0x3a2a2a }, weather: { kind: "debris", density: 1.1, dir: 90 }, start: "로켓 발사대",
      brief: "궤도에서 부서진 함선 잔해가 느리게 쏟아진다. 로켓 발사대에서 마지막 출격이다. 거신 부품이 궤도로 오르기 전에 요새의 최종 병기를 막아라.",
      auto: 5,
      overlay: [
        { k: "fire", where: "rim", zone: ["로켓 발사대", "착륙장", "추진제 저장소", "얼음 채굴 분지"], n: 5, s: 1.2 },
        { k: "slab", where: "scatter", n: 3, len: 14, wid: 7, tilt: 20, r0: 10 },
        { k: "crater", where: "front", n: 4, r: 7 },
      ],
    },
  },
};
})();

// 비행기지 · 돌파 작전 8단계 변형 (기본맵: 늦은 오후 황금빛 공군 기지). 요새는 늘 동쪽 맵 밖(유류고·탄약고 너머)
//  적 강하 부대가 휴마 연합 비행단의 본거지를 빼앗았다 — 서쪽 비상대기 구역부터 동쪽 유류고까지 기지를 되찾는 이야기
//  1 황금빛 오후 비상대기 구역 탈환 → 2 새벽 안개 속 시운전장 잠입 → 3 노을 진 퇴역기 묘지 교전 → 4 불타는 계류장과 격납고
//  → 5 성벽으로 막힌 점령 활주로의 밤 → 6 폭풍우 속 헬기장·물에 잠긴 유도로 → 7 관제탑 요새 공성 → 8 불타는 유류고 위 최종 결전
//  구역 이름은 strikezones.js 의 airbase 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const airbase = (() => {
const BASE = { conc: 0x9a968c, wall: 0x585c64, wallTop: 0x3a3d44, metal: 0x444a54, sand: 0xb8a070, olive: 0x5a6440, enemy: 0x8a1a22, enemyGlow: 0xff3a30, emblem: 0xff4a36, accent: 0xe0a830, beam: 0xffe8c8, wreck: 0x3e3a36, rubble: [0x9a958c, 0x7a766e, 0x5e5a56, 0xa89a84] };
return {
  K: BASE,
  ops: {
    1: {
      name: "황금빛 오후 · 비상대기 구역 탈환", tod: "base", weather: null, start: "비상대기 구역",
      brief: "서쪽 비상대기 구역 강화 격납고에서 출발한다. 적 강하선이 방공 언덕과 관제탑 쪽에 막 깃발을 꽂았다. 기지를 되찾는다.",
      overlay: [
        { k: "banner", where: "rim", zone: ["방공 언덕", "관제탑·작전본부", "유류고"], n: 4 },
        { k: "depot", where: "rim", zone: ["방공 언덕", "탄약고"], n: 2 },
        { k: "barricade", where: "rim", zone: ["관제탑·작전본부", "회전 감시 레이더"], n: 3 },
      ],
    },
    2: {
      name: "새벽 안개 · 시운전장 잠입", tod: "dawn", env: { fog: { near: 220, far: 1200 } }, weather: { kind: "mist", density: 0.6 }, start: "엔진 시운전장",
      brief: "논에서 피어오른 새벽 안개가 활주로를 덮었다. 엔진 시운전장 배기벽 뒤로 들어가 퇴역기 보관소 매복조를 걷어 내라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["퇴역기 보관소", "연병장", "방공 언덕"], n: 3, light: false },
        { k: "depot", where: "rim", zone: ["연병장", "헬기장·급수탑", "탄약고"], n: 3 },
        { k: "barricade", where: "rim", zone: ["계류장", "제4 격납고", "연병장"], n: 4 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 진 퇴역기 묘지", tod: "dusk", weather: null, start: "퇴역기 보관소",
      brief: "해가 서쪽 소나무 능선에 걸렸다. 퇴역기 보관소에서 출발해 활주로 쪽 교전선으로 밀고 들어간다. 부서진 기체 사이 매복을 조심하라.",
      overlay: [
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "rubble", where: "rim", zone: ["활주로 09/27", "계류장", "담장 밖 마을"], n: 4 },
        { k: "smoke", where: "front", n: 3, h: 90 },
        { k: "barbed", where: "rim", zone: ["활주로 09/27", "제4 격납고"], n: 3 },
        { k: "flak", where: "rim", zone: ["헬기장·급수탑", "방공 언덕"], n: 2 },
      ],
    },
    4: {
      name: "불타는 계류장", tod: "dusk", env: { sky: { horizon: 0xe8703a }, fog: { color: 0x8a5a44 } }, weather: { kind: "ash", density: 0.5, dir: 100 }, start: "계류장",
      brief: "계류장의 수송기와 격납고가 불탄다. 연기를 뚫고 제4 격납고를 지켜라. 은빛 편대의 집을 적에게 넘길 수 없다.",
      overlay: [
        { k: "fire", where: "rim", zone: ["계류장", "제4 격납고", "활주로 09/27", "연병장"], n: 5 },
        { k: "smoke", where: "scatter", n: 4, h: 120, r: 9 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "hedgehogs", where: "rim", zone: ["관제탑·작전본부", "헬기장·급수탑"], n: 3 },
      ],
    },
    5: {
      name: "점령된 활주로의 밤", tod: "night", env: { fog: { color: 0x141a28 } }, weather: { kind: "rain", density: 0.6, dir: 80 }, start: "활주로 09/27",
      brief: "밤이다. 적이 관제탑과 유류고 둘레를 성벽으로 막고 활주로를 탐조등으로 훑는다. 활주로에서 출발해 성문 틈으로 파고들어라.",
      overlay: [
        { k: "wall", zone: ["관제탑·작전본부", "유류고", "회전 감시 레이더"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["관제탑·작전본부", "유류고", "헬기장·급수탑", "탄약고"], n: 5 },
        { k: "flak", where: "rim", zone: ["방공 언덕", "탄약고", "담장 밖 마을"], n: 3 },
        { k: "banner", where: "rim", zone: ["관제탑·작전본부", "유류고", "회전 감시 레이더"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["활주로 09/27"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "폭풍우 속 헬기장", tod: "storm", weather: { kind: "storm", density: 1.1, dir: 110, lightningK: 0.35 }, start: "헬기장·급수탑",
      brief: "폭풍우가 기지를 때린다. 유도로가 물에 잠겼다. 헬기장에서 출발해 철조망과 벙커로 봉쇄된 레이더와 탄약고를 뚫어라.",
      overlay: [
        { k: "flood", where: "scatter", n: 8, sx: 24, sz: 14, r0: 12, c: 0x1c2a36 },
        { k: "searchlight", where: "rim", zone: ["회전 감시 레이더", "탄약고", "유류고"], n: 4 },
        { k: "bunker", where: "rim", zone: ["회전 감시 레이더", "탄약고", "관제탑·작전본부"], n: 3 },
        { k: "barbed", where: "rim", zone: ["탄약고", "담장 밖 마을", "유류고"], n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "관제탑 요새 공성", tod: "siege", weather: { kind: "rain", density: 0.4, dir: 60 }, start: "관제탑·작전본부",
      brief: "관제탑을 되찾았다. 동쪽 너머 적 요새가 기지 하늘을 붉게 물들인다. 방공 진지와 탐조등을 외곽부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["유류고", "탄약고", "회전 감시 레이더"], n: 4 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
        { k: "fire", where: "front", n: 3, s: 1.1 },
      ],
    },
    8: {
      name: "불타는 유류고 · 최종 결전", tod: "inferno", env: { fog: { color: 0x4a2010 } }, weather: { kind: "embers", density: 1, dir: 280 }, start: "회전 감시 레이더",
      brief: "적이 유류고에 불을 질렀다. 기지 하늘이 불길로 물든다. 레이더 언덕에서 마지막 출격이다. 요새의 최종 병기를 떨어뜨려라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "near", near: [215, -5], rad: 80, min: 30, n: 3, h: 170, r: 12 },
        { k: "fire", where: "rim", zone: ["유류고", "탄약고", "담장 밖 마을", "관제탑·작전본부"], n: 5, s: 1.3 },
        { k: "slab", where: "scatter", n: 2, len: 16, wid: 8, tilt: 14, r0: 10 },
      ],
    },
  },
};
})();

// 설원 통신기지 · 돌파 작전 8단계 변형 (기본맵: 해 진 뒤 오로라 아래의 푸른 설원). 요새는 늘 북쪽 맵 밖(신호탑 언덕 너머)
//  1 새벽 남서 피오르 쇄빙선 → 2 흐린 낮 디젤 발전소 탈환 → 3 노을 속 얼음 호수 교전 → 4 오로라 아래 불타는 백설 시
//  → 5 눈보라 밤 점령된 빙붕·격납고 → 6 백색 폭풍 속 봉쇄된 레이더 회랑 → 7 포대 고지 너머 신호 요새 공성 → 8 오로라 폭풍 속 신호탑 결전
//  적(에이아)의 빛은 신호탑과 같은 청록. 구역 이름은 strikezones.js 의 frost 목록 (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const frost = (() => {
const ICE = {
  conc: 0x9aa4b4, wall: 0x4a5464, wallTop: 0x34404e, metal: 0x3a4250, sand: 0xb8bec8, olive: 0x5a6058, enemy: 0x1a4a5a, enemyGlow: 0x3affe0, emblem: 0x4affe8,
  accent: 0x8ad8ff, rubble: [0x8a929e, 0x6e7682, 0xb8c2d0, 0x5a606a], ice: 0xd8ecfa, beam: 0xd8f4ff, wreck: 0x30343c,
};
return {
  K: ICE,
  ops: {
    1: {
      name: "새벽 · 피오르 쇄빙선", tod: "dawn", env: { stars: false, sunColor: 0xffe2cc, hemiSky: 0xc8d4f0, hemiGround: 0x8a94b0, horizonGlow: 0x6a3a40, fog: { color: 0xc8c4d8 } }, weather: { kind: "snow", density: 0.3, dir: 80 }, start: "피오르 쇄빙선",
      brief: "남서 피오르 만, 갇힌 쇄빙선 옆에서 출발한다. 적 정찰대가 얼음 호수 쪽에 막 들어왔다. 해가 낮게 떠 있을 때 조용히 움직여라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["얼음 호수·수송함 잔해", "얼음 협곡·철교", "활주로"], n: 4 },
        { k: "depot", where: "rim", zone: ["얼음 호수·수송함 잔해", "피오르 쇄빙선"], n: 3 },
        { k: "barricade", where: "rim", zone: ["얼음 협곡·철교"], n: 2 },
      ],
    },
    2: {
      name: "흐린 낮 · 디젤 발전소 탈환", tod: "overcast", env: { stars: false, sunColor: 0xe8eef8, sunDir: [-0.5, 0.55, 0.5], sun: 1.8, sunDisc: null, hemiSky: 0xc8d4e8, hemiGround: 0x8a96aa, horizonGlow: 0x2a2a34, cloudLit: 0xe0e4ec, cloudDark: 0x7a8494, fog: { color: 0xaab4c4 } }, weather: { kind: "snow", density: 0.6, dir: 80 }, start: "디젤 발전소",
      brief: "구름 낀 낮이다. 남동 디젤 발전소를 되찾아 백설 시에 난방을 돌린다. 시내 외곽의 적 초소를 걷어 내라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["백설 시", "대피소 돔"], n: 2, light: false },
        { k: "barricade", where: "rim", zone: ["백설 시", "대피소 돔"], n: 4 },
        { k: "barbed", where: "rim", zone: ["대피소 돔", "디젤 발전소"], n: 3 },
        { k: "depot", where: "rim", zone: ["백설 시"], n: 2 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 · 얼음 호수 교전", tod: "dusk", weather: { kind: "snow", density: 0.4, dir: 60 }, start: "얼음 호수·수송함 잔해",
      brief: "해가 빙붕 너머로 진다. 수송함 잔해 둘레에서 교전이 시작됐다. 갈라진 호수 얼음을 건너 활주로까지 밀어붙여라.",
      overlay: [
        { k: "ice", where: "rim", zone: ["얼음 호수·수송함 잔해"], n: 6, r: 7 },
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["활주로", "얼음 호수·수송함 잔해"], n: 3 },
        { k: "barricade", where: "rim", zone: ["활주로", "격납고·지휘 벙커"], n: 4 },
      ],
    },
    4: {
      name: "오로라 아래 불타는 백설 시", tod: "base", weather: { kind: "snow", density: 0.7, dir: 60 }, start: "백설 시",
      brief: "푸른 황혼에 오로라가 떴다. 포격 맞은 백설 시가 불타고 있다. 시민 대피로를 지키며 포대 고지 쪽으로 전선을 밀어라.",
      overlay: [
        { k: "rubble", where: "rim", zone: ["백설 시", "대피소 돔"], n: 5, r: 8 },
        { k: "fire", where: "rim", zone: ["백설 시"], n: 4 },
        { k: "smoke", where: "front", n: 4, h: 110, r: 8 },
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "flak", where: "rim", zone: ["포대 고지", "레이더 회랑"], n: 3 },
        { k: "barbed", where: "rim", zone: ["포대 고지", "백설 시"], n: 4 },
        { k: "wreck", where: "lane", n: 3 },
      ],
    },
    5: {
      name: "눈보라 밤 · 점령된 빙붕", tod: "night", weather: { kind: "blizzard", density: 0.9, dir: 270 }, start: "얼음 협곡·철교",
      brief: "밤이다. 눈보라 속에 적이 빙붕과 격납고를 성벽으로 둘렀다. 얼음 협곡 철교 밑에서 출발해 탐조등을 피해 넘어라.",
      overlay: [
        { k: "wall", zone: ["빙붕", "격납고·지휘 벙커"], h: 6, gap: 14 },
        { k: "tower", where: "rim", zone: ["빙붕", "격납고·지휘 벙커", "레이더 회랑", "오로라 관측소"], n: 5 },
        { k: "bunker", where: "rim", zone: ["빙붕", "얼음 협곡·철교"], n: 3 },
        { k: "banner", where: "rim", zone: ["빙붕", "격납고·지휘 벙커"], n: 4 },
        { k: "ice", where: "scatter", n: 4, r: 6 },
        { k: "emblem", where: "rim", zone: ["빙붕"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "백색 폭풍 · 봉쇄된 회랑", tod: "storm", env: { fog: { color: 0x2a3242 } }, weather: { kind: "blizzard", density: 1.3, dir: 300 }, start: "활주로",
      brief: "앞이 안 보이는 백색 폭풍이다. 적이 레이더 회랑과 포대 고지를 철조망과 방벽으로 봉쇄했다. 활주로에서 출발해 북쪽으로 뚫어라.",
      overlay: [
        { k: "wall", zone: ["레이더 회랑", "포대 고지"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "searchlight", where: "rim", zone: ["포대 고지", "레이더 회랑", "신호탑"], n: 4 },
        { k: "barbed", where: "rim", zone: ["활주로", "레이더 회랑", "포대 고지"], n: 5 },
        { k: "bunker", where: "rim", zone: ["포대 고지", "신호탑"], n: 3 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "신호 요새 공성", tod: "siege", env: { horizonGlow: 0x5a1a28, hemi: 0.8 }, weather: { kind: "snow", density: 0.8, dir: 300 }, start: "포대 고지",
      brief: "신호탑 북쪽 너머 적 요새가 붉게 달아올랐다. 포대 고지에서 출발한다. 방공 진지와 탐조등이 빙원을 덮었다. 외곽부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["신호탑", "오로라 관측소"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "오로라 폭풍 · 신호탑 결전", tod: "night",
      env: { sky: { top: 0x040a1c, horizon: 0x1e7a78, bottom: 0x0a1a2a }, horizonGlow: 0x1a8a6a, cloud: 0.6, cloudLit: 0x7affd0, cloudDark: 0x18284a, hemiSky: 0x7aa8d8, fog: { color: 0x1a3048, near: 160, far: 820 } },
      weather: { kind: "blizzard", density: 1.1, dir: 300, color: 0xe4fff8 }, start: "레이더 회랑",
      brief: "하늘 전체가 오로라로 일렁인다. 신호탑이 에이아의 마지막 명령을 쏘아 올린다. 레이더 회랑에서 마지막 출격이다. 요새를 부숴 신호를 끊어라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 3, h: 150, r: 10 },
        { k: "fire", where: "rim", zone: ["레이더 회랑", "격납고·지휘 벙커", "포대 고지"], n: 4, s: 1.2 },
        { k: "ice", where: "scatter", n: 4, r: 7 },
      ],
    },
  },
};
})();
