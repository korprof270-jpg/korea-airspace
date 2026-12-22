// 돌파 작전 단계별 변형 표 — 에일 맵 묶음 (ail · aildune · ailsea · ailwood · ailsky)

// 에일 행성 '어미별' · 돌파 작전 8단계 변형 (기본맵: 보랏빛·청록 하늘의 섬 행성). 요새는 늘 북동쪽 맵 밖(갈비뼈 요람 너머)
//  1 서쪽 다리나무 항구 정찰 → 2 새벽 안개 속 어미나무 뿌리 → 3 노을 속 결정 첨탑 숲 교전 → 4 흐린 빛 늪 공방
//  → 5 포자 빛나는 밤, 성벽 두른 하이브 → 6 보랏빛 폭풍 속 노래 바위 → 7 모함 요람 너머 요새 공성 → 8 진홍 하늘 아래 어미별의 노래
//  침략자(제국) 구조물은 검은 쇠·붉은 빛, 부서진 것은 껍질·결정 빛깔. 구역 이름은 strikezones.js 의 ail 목록 (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const ail = (() => {
const HIVE = {
  conc: 0x6a6478, wall: 0x2e2a36, wallTop: 0x1e1a26, metal: 0x34303c, sand: 0x7a6a8a, olive: 0x3a4a4a, enemy: 0x7a1020, enemyGlow: 0xff3a4a, emblem: 0xff5a3a,
  rubble: [0x8a7aa8, 0x5a8a90, 0x6a5a88, 0xb8a8d0], water: 0x2a8a9a, beam: 0xf0d8ff, wreck: 0x2a2630,
};
return {
  K: HIVE,
  ops: {
    1: {
      name: "다리나무 항구 정찰", tod: "base", weather: { kind: "spores", density: 0.3, dir: 40 }, start: "다리나무 항구",
      brief: "서쪽 다리나무 항구, 에일 배가 매인 가지 끝에서 출발한다. 제국 선발대가 하이브 쪽에 막 깃발을 꽂았다. 조용히 섬을 건너라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["하이브 광장", "어미나무", "결정 첨탑 숲"], n: 4 },
        { k: "depot", where: "rim", zone: ["어미나무", "하이브 광장"], n: 2 },
        { k: "barricade", where: "rim", zone: ["하이브 광장"], n: 2 },
      ],
    },
    2: {
      name: "새벽 안개 · 어미나무 뿌리", tod: "dawn", weather: { kind: "mist", density: 0.8 }, start: "어미나무",
      brief: "새벽 안개가 섬 사이 틈에서 피어오른다. 남쪽 어미나무 뿌리에 적이 채굴 드릴을 꽂았다. 안개를 틈타 드릴 진지를 걷어 내라.",
      overlay: [
        { k: "depot", where: "rim", zone: ["어미나무", "조상 뼈 무덤섬", "빛 늪"], n: 3 },
        { k: "tower", where: "rim", zone: ["어미나무", "빛 늪"], n: 2, light: false },
        { k: "barbed", where: "rim", zone: ["어미나무", "하이브 광장"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 · 결정 첨탑 숲 교전", tod: "dusk", weather: { kind: "spores", density: 0.5, dir: 60 }, start: "결정 첨탑 숲",
      brief: "두 위성이 지평선에 걸렸다. 북서 결정 첨탑 숲에서 교전이 붙었다. 부서진 첨탑 사이로 합창당 쪽 전선을 밀어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "rubble", where: "rim", zone: ["결정 첨탑 숲", "합창당", "하이브 광장"], n: 4, r: 8 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["결정 첨탑 숲", "하이브 광장"], n: 3 },
        { k: "barricade", where: "rim", zone: ["합창당", "노래 바위"], n: 4 },
      ],
    },
    4: {
      name: "흐린 빛 늪 공방", tod: "overcast", env: { horizonGlow: 0x3a2060 }, weather: { kind: "mist", density: 0.9 }, start: "빛 늪",
      brief: "구름이 낮게 깔렸다. 적이 빛 늪의 에너지를 빨아들이는 펌프를 세웠다. 빛 늪에서 출발해 알 둥지로 이어지는 전선을 뚫어라.",
      overlay: [
        { k: "flak", where: "rim", zone: ["알 둥지", "하이브 광장", "빛 늪"], n: 3 },
        { k: "flood", where: "rim", zone: ["빛 늪"], n: 5, sx: 16, sz: 12, r0: 10, c: 0x2a9aa0 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "fire", where: "rim", zone: ["알 둥지"], n: 2 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "smoke", where: "scatter", n: 3, h: 100 },
        { k: "hedgehogs", where: "rim", zone: ["알 둥지"], n: 2 },
      ],
    },
    5: {
      name: "포자 밤 · 성벽 두른 하이브", tod: "night", weather: { kind: "spores", density: 1, dir: 40 }, start: "하이브 광장",
      brief: "밤이 오고 포자가 빛을 낸다. 적이 합창당과 알 둥지를 성벽으로 둘렀다. 하이브 광장에서 출발해 성벽 문으로 파고든다. 탐조등을 피해라.",
      overlay: [
        { k: "wall", zone: ["합창당", "알 둥지"], h: 6, gap: 14 },
        { k: "tower", where: "rim", zone: ["합창당", "알 둥지", "노래 바위", "갈비뼈 요람"], n: 5 },
        { k: "flak", where: "rim", zone: ["노래 바위", "알 산호초"], n: 2 },
        { k: "banner", where: "rim", zone: ["합창당", "알 둥지"], n: 4 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["알 둥지"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "보랏빛 폭풍 · 노래 바위", tod: "storm", env: { fog: { color: 0x22183a }, hemiSky: 0x7a68c8 }, weather: { kind: "storm", density: 1, dir: 60, lightningK: 0.35 }, start: "노래 바위",
      brief: "보랏빛 폭풍이 섬들을 때린다. 적이 갈비뼈 요람과 알 산호초 길목을 봉쇄했다. 노래 바위에서 출발해 북동쪽으로 뚫어라.",
      overlay: [
        { k: "wall", zone: ["갈비뼈 요람", "알 산호초"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "searchlight", where: "rim", zone: ["갈비뼈 요람", "노래 바위", "알 산호초"], n: 4 },
        { k: "bunker", where: "rim", zone: ["갈비뼈 요람", "듣는 벼랑"], n: 3 },
        { k: "barbed", where: "rim", zone: ["노래 바위", "갈비뼈 요람"], n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "모함 요람 너머 요새 공성", tod: "siege", env: { sky: { horizon: 0x5a1440 }, horizonGlow: 0x7a1a50 }, weather: { kind: "mist", density: 0.6 }, start: "알 둥지",
      brief: "갈비뼈 요람 너머 제국 요새가 붉게 불을 밝혔다. 알 둥지에서 출발한다. 방공 진지 → 실드 → 핵심 순서다. 모함을 되찾아라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["갈비뼈 요람", "알 산호초"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "어미별의 노래", tod: "inferno",
      env: { sky: { top: 0x1a0630, horizon: 0xc04a9a, bottom: 0x2a0a3a }, sunColor: 0xff9ad0, hemiSky: 0xd08aff, horizonGlow: 0x8a2a8a, cloudLit: 0xff8ad8, cloudDark: 0x3a1450, fog: { color: 0x3a1a4a } },
      weather: { kind: "spores", density: 1.4, dir: 40 }, start: "합창당",
      brief: "어미별 하늘이 진홍빛으로 타오르고 모든 섬이 한꺼번에 노래한다. 적 최종 병기가 모함을 끌어내린다. 합창당에서 마지막 출격, 요새를 부숴라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 3, h: 150, r: 10 },
        { k: "fire", where: "rim", zone: ["하이브 광장", "갈비뼈 요람", "결정 첨탑 숲"], n: 4, s: 1.2 },
      ],
    },
  },
};
})();

// 유리 사막(에일 '어미별' 서쪽 끝) · 돌파 작전 8단계 변형 (기본맵: 보랏빛 노을의 유리 사막). 요새는 늘 북동쪽 맵 밖(묻힌 함선·소금 거울 너머)
//  1 맑은 노을 남쪽 고래 뼈 마당 정찰 → 2 새벽 모래바람 · 서쪽 유리 폭포 분지 우회 → 3 붉은 해거름 가오리 순례상 교전 → 4 흐린 저녁 가시 둥지 강습
//  → 5 순례길이 막힌 밤(성벽·탐조등) → 6 모래폭풍 속 프리즘 밭 → 7 공명 숲 너머 송신 요새 공성 → 8 노래가 유리로 굳는 대모래폭풍 결전
export const aildune = (() => {
const GLASS = { conc: 0xb8a088, wall: 0x6a4a5a, wallTop: 0x4a3044, sand: 0xd8b088, olive: 0x7a6a5a, metal: 0x3e3448, enemy: 0x8a1430, enemyGlow: 0xff4a6a, emblem: 0xff5a7a, accent: 0xffb07a, rubble: [0xc8a8b8, 0xa88a9a, 0xd8c0a8, 0x8a7088], ice: 0xe8d8ff, beam: 0xffe0f0, wood: 0x7a5a4a, wreck: 0x3a2e38 };
return {
  K: GLASS,
  ops: {
    1: {
      name: "고래 뼈 마당 정찰", tod: "base", env: { fog: { near: 300, far: 1600 } }, weather: null, start: "고래 뼈 마당",
      brief: "남쪽 고래 뼈 마당에서 출발한다. 적 선발대가 순례길과 오아시스에 막 천막을 쳤다. 노래가 굳기 전에 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["노래꾼 순례상", "오아시스 야영지", "가오리 순례상"], n: 4 },
        { k: "depot", where: "rim", zone: ["오아시스 야영지", "가오리 순례상"], n: 3 },
        { k: "barricade", where: "rim", zone: ["노래꾼 순례상"], n: 2 },
      ],
    },
    2: {
      name: "새벽 모래바람 · 유리 폭포 우회", tod: "dawn", env: { fog: { near: 240, far: 1400 } }, weather: { kind: "sand", density: 0.6, dir: 80 }, start: "유리 폭포 분지",
      brief: "새벽 모래바람이 유리 협곡을 훑는다. 서쪽 유리 폭포 분지로 돌아 들어가 협곡을 따라 오는 적 보급선을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["가시 둥지", "가오리 순례상", "프리즘 밭"], n: 3, light: false },
        { k: "barbed", where: "rim", zone: ["가오리 순례상", "가시 둥지"], n: 3 },
        { k: "depot", where: "rim", zone: ["가시 둥지", "노래꾼 순례상", "오아시스 야영지"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "붉은 해거름 · 가오리 순례상 교전", tod: "dusk", weather: { kind: "sand", density: 0.4, dir: 100 }, start: "가오리 순례상",
      brief: "해가 사구 너머로 기운다. 묻힌 가오리상 날개 밑에서 교전이 붙었다. 순례상에서 출발해 유리 협곡 건너 적 전열을 흔들어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 8, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["노래꾼 순례상", "가시 둥지", "공명 숲"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["노래꾼 순례상", "오아시스 야영지"], n: 3 },
        { k: "barricade", where: "rim", zone: ["가시 둥지", "공명 숲"], n: 4 },
      ],
    },
    4: {
      name: "흐린 저녁 · 가시 둥지 강습", tod: "overcast", env: { sunColor: 0xffb0a0, horizonGlow: 0x4a1a3a, fog: { color: 0x8a6a7a } }, weather: { kind: "sand", density: 0.8, dir: 230 }, start: "가시 둥지",
      brief: "구름이 고리 행성을 가렸다. 가시 탑이 둘러선 적 진지가 사막 부대를 지휘한다. 가시 둥지에서 출발해 공명 숲까지 밀어붙여라.",
      overlay: [
        { k: "flak", where: "rim", zone: ["공명 숲", "프리즘 밭", "오아시스 야영지"], n: 4 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "fire", where: "rim", zone: ["가시 둥지", "노래꾼 순례상"], n: 3 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "hedgehogs", where: "rim", zone: ["공명 숲", "묻힌 함선"], n: 3 },
        { k: "smoke", where: "scatter", n: 3, h: 90 },
      ],
    },
    5: {
      name: "막힌 순례길의 밤", tod: "night", env: { fog: { color: 0x1c1428 }, sky: { horizon: 0x3a1a4a } }, weather: { kind: "sand", density: 0.5, dir: 150, color: 0xb090a0 }, start: "노래꾼 순례상",
      brief: "밤이다. 적이 순례길을 끊고 오아시스와 공명 숲 둘레에 성벽을 둘렀다. 노래꾼 순례상에서 출발해 탐조등 아래를 낮게 넘어라.",
      overlay: [
        { k: "wall", zone: ["오아시스 야영지", "공명 숲"], h: 6, gap: 14 },
        { k: "tower", where: "rim", zone: ["공명 숲", "오아시스 야영지", "묻힌 함선", "프리즘 밭"], n: 5 },
        { k: "bunker", where: "rim", zone: ["가시 둥지", "묻힌 함선"], n: 3 },
        { k: "flak", where: "rim", zone: ["공명 숲", "소금 거울 호수"], n: 3 },
        { k: "banner", where: "rim", zone: ["오아시스 야영지", "공명 숲", "묻힌 함선"], n: 5 },
        { k: "emblem", where: "rim", zone: ["오아시스 야영지"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "모래폭풍 속 프리즘 밭", tod: "storm", env: { fog: { color: 0x3a2a30, near: 150, far: 700 }, cloudLit: 0x8a6a6a }, weather: { kind: "sandstorm", density: 1, dir: 200, color: 0xc89a78 }, start: "프리즘 밭",
      brief: "모래폭풍이 사막을 삼켰다. 깨진 프리즘이 모은 빛을 적이 무기 연료로 퍼 담는다. 프리즘 밭에서 출발해 폭풍을 방패 삼아 북쪽 진지를 뚫어라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["공명 숲", "묻힌 함선", "벼락 유리 고원", "가시 둥지"], n: 4 },
        { k: "bunker", where: "rim", zone: ["공명 숲", "묻힌 함선", "벼락 유리 고원"], n: 3 },
        { k: "barbed", where: "rim", zone: ["공명 숲", "프리즘 밭", "묻힌 함선"], n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "공명 송신 요새 공성", tod: "siege", env: { horizonGlow: 0x6a1a3a, sky: { horizon: 0x4a1430 } }, weather: { kind: "sand", density: 0.6, dir: 220, color: 0xa07888 }, start: "공명 숲",
      brief: "공명 기둥을 송신기로 쓰던 적이 북동쪽 함선 무덤 너머 요새에 불을 밝혔다. 공명 숲에서 출발한다. 방공 진지, 실드, 핵심 순서다.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["묻힌 함선", "벼락 유리 고원", "소금 거울 호수"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "노래가 굳는 대모래폭풍", tod: "inferno", env: { sky: { top: 0x1a0624, horizon: 0xc85a5a, bottom: 0x2a0a20 }, sunColor: 0xff8a7a, horizonGlow: 0x8a2a4a, fog: { color: 0x5a2a34, near: 200, far: 950 }, cloudLit: 0xff8a9a },
      weather: { kind: "sandstorm", density: 1.2, dir: 225, color: 0xe0a07a },
      start: "벼락 유리 고원",
      brief: "적의 최종 병기가 사막의 노래를 빨아들인다. 붉은 모래폭풍 속에서 노래가 유리로 굳어 간다. 벼락 유리 고원에서 마지막 출격이다. 요새를 무너뜨려라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 150, r: 11 },
        { k: "fire", where: "rim", zone: ["묻힌 함선", "공명 숲", "소금 거울 호수", "프리즘 밭"], n: 5, s: 1.3 },
      ],
    },
  },
};
})();

// 빛 바다(에일 '어미별' 남쪽) · 돌파 작전 8단계 변형 (기본맵: 해 질 녘에서 밤으로 넘어가는 빛나는 얕은 바다). 요새는 늘 북동쪽 맵 밖(물기둥 여울·파도문 너머)
//  1 맑은 노을 남서 연잎 마을 정찰 → 2 새벽 바다 안개 · 켈프 탑 숲 우회 → 3 붉은 해거름 등불 나루 상륙전 → 4 흐린 저녁 산호 탑 숲 잠수정 기지 공방
//  → 5 첨탑마다 포대가 선 환초의 밤 → 6 밀물 폭풍 · 잠기는 돔 시가 → 7 가시 둥지 해상 요새 공성 → 8 목구멍이 울부짖는 대해일 결전
export const ailsea = (() => {
const PEARL = { conc: 0x9aa8b8, wall: 0x3a4a6a, wallTop: 0x2a3450, sand: 0xc8c0d8, olive: 0x4a5a6a, metal: 0x2e3448, enemy: 0x8a1830, enemyGlow: 0xff4a6a, emblem: 0xff5a7a, accent: 0x7affe0, rubble: [0xb8b0d0, 0x9a92b8, 0xd0c8e0, 0x7a7498], water: 0x1a4a7a, beam: 0xd0e0ff, wood: 0x5a4a5a, wreck: 0x2a2a3a };
return {
  K: PEARL,
  ops: {
    1: {
      name: "연잎 마을 정찰", tod: "base", env: { fog: { near: 280, far: 1500 } }, weather: null, start: "연잎 마을",
      brief: "남서쪽 연잎 마을에서 출발한다. 적 정찰선이 등불 나루와 진주 여울 둘레에 막 닻을 내렸다. 바다가 빛나는 동안 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["등불 나루", "산호 탑 숲", "켈프 탑 숲"], n: 4 },
        { k: "depot", where: "rim", zone: ["등불 나루", "켈프 탑 숲"], n: 3 },
        { k: "barricade", where: "rim", zone: ["등불 나루"], n: 2 },
      ],
    },
    2: {
      name: "새벽 바다 안개 · 켈프 숲 우회", tod: "dawn", env: { fog: { color: 0x9a8ab8, near: 200, far: 1000 } }, weather: { kind: "mist", density: 1, dir: 60 }, start: "켈프 탑 숲",
      brief: "새벽 바다 안개가 켈프 탑을 감쌌다. 서쪽 켈프 탑 숲으로 돌아 들어가 잠수정 정비소로 가는 보급선을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["산호 탑 숲", "가시 둥지", "진주 고리"], n: 3, light: false },
        { k: "barbed", where: "rim", zone: ["산호 탑 숲", "등불 나루"], n: 3 },
        { k: "depot", where: "rim", zone: ["산호 탑 숲", "가시 둥지", "등대 암초"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "붉은 해거름 · 등불 나루 상륙전", tod: "dusk", weather: null, start: "등불 나루",
      brief: "해가 수평선에 걸렸다. 등불 나루에 적 상륙정이 밀려든다. 나루에서 출발해 참배 둑길을 따라 환초 쪽 적 전열을 흔들어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["등대 암초", "진주 고리", "산호 탑 숲"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["등불 나루", "등대 암초"], n: 3 },
        { k: "barricade", where: "rim", zone: ["진주 고리", "등대 암초"], n: 4 },
      ],
    },
    4: {
      name: "흐린 저녁 · 산호 탑 잠수정 기지", tod: "overcast", env: { sunColor: 0xffb0c8, horizonGlow: 0x3a1a4a, fog: { color: 0x5a5a7a } }, weather: { kind: "rain", density: 0.6, dir: 200 }, start: "산호 탑 숲",
      brief: "구름이 가스 행성을 가리고 가랑비가 내린다. 산호 탑 사이 적 잠수정 기지를 부수고 북쪽 가시 둥지까지 밀어붙여라.",
      overlay: [
        { k: "flak", where: "rim", zone: ["가시 둥지", "진주 고리", "어미 소라탑"], n: 4 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "fire", where: "rim", zone: ["산호 탑 숲", "등대 암초"], n: 3 },
        { k: "crater", where: "front", n: 5, r: 6 },
        { k: "hedgehogs", where: "rim", zone: ["진주 고리", "뼈 여울"], n: 3 },
        { k: "smoke", where: "scatter", n: 3, h: 90 },
      ],
    },
    5: {
      name: "포대가 선 환초의 밤", tod: "night", env: { fog: { color: 0x10142e }, sky: { horizon: 0x2a2060 }, horizonGlow: 0x3a1a4a }, weather: { kind: "mist", density: 0.8, dir: 120, color: 0x8a90c0 }, start: "진주 고리",
      brief: "밤이다. 적이 환초 첨탑마다 포대를 앉히고 소라탑과 뼈 여울에 성벽을 둘렀다. 진주 고리에서 출발해 탐조등 아래를 낮게 넘어라.",
      overlay: [
        { k: "wall", zone: ["뼈 여울", "물기둥 여울"], h: 6, gap: 14 },
        { k: "tower", where: "rim", zone: ["어미 소라탑", "뼈 여울", "가시 둥지", "물기둥 여울"], n: 5 },
        { k: "bunker", where: "rim", zone: ["가시 둥지", "뼈 여울"], n: 3 },
        { k: "flak", where: "rim", zone: ["진주 고리", "물기둥 여울"], n: 3 },
        { k: "banner", where: "rim", zone: ["어미 소라탑", "뼈 여울", "가시 둥지"], n: 5 },
        { k: "emblem", where: "rim", zone: ["물기둥 여울"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "밀물 폭풍 · 잠기는 돔 시가", tod: "storm", env: { fog: { color: 0x141a34 } }, weather: { kind: "storm", density: 1, dir: 240, color: 0xa8b8e0, lightningK: 0.35 }, water: { dy: 0.8 },
      start: "가라앉은 돔 시가",
      brief: "폭풍에 밀물이 차올라 둑길과 물가가 잠긴다. 가라앉은 돔 시가에서 출발한다. 수면을 낮게 스치지 말고 북쪽 진지를 뚫어라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["뼈 여울", "물기둥 여울", "어미 소라탑", "가시 둥지"], n: 4 },
        { k: "bunker", where: "rim", zone: ["물기둥 여울", "뼈 여울", "가시 둥지"], n: 3 },
        { k: "barbed", where: "rim", zone: ["뼈 여울", "가시 둥지", "물기둥 여울"], n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "가시 둥지 해상 요새 공성", tod: "siege", env: { horizonGlow: 0x5a1440, sky: { horizon: 0x3a1040 } }, weather: { kind: "mist", density: 0.7, dir: 30, color: 0x9a7090 }, start: "가시 둥지",
      brief: "물기둥 여울 너머 해상 요새가 불을 밝혔다. 간헐천 열로 실드가 돈다. 가시 둥지에서 출발한다. 방공 진지, 실드, 핵심 순서다.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["물기둥 여울", "파도문 암초벽", "어미 소라탑"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "목구멍이 울부짖는 대해일", tod: "storm", env: { sky: { top: 0x080420, horizon: 0x6a2a8a, bottom: 0x0a1030 }, horizonGlow: 0xa03a8a, cloudLit: 0xb06ad0, cloudDark: 0x1a0a3a, fog: { color: 0x241a48, near: 170, far: 820 } },
      weather: { kind: "storm", density: 1.2, dir: 45, color: 0xc0b0ff, lightningK: 0.4 }, water: { dy: 1.2 },
      start: "뼈 여울",
      brief: "적의 최종 병기가 석호의 목구멍을 억지로 열었다. 바다 전체가 부풀어 오른다. 뼈 여울에서 마지막 출격이다. 요새를 부수고 해일을 멈춰라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 150, r: 11 },
        { k: "fire", where: "rim", zone: ["물기둥 여울", "어미 소라탑", "가시 둥지", "파도문 암초벽"], n: 5, s: 1.3 },
      ],
    },
  },
};
})();

// 포자 숲(에일 '어미별' 동쪽) · 돌파 작전 8단계 변형 (기본맵: 해 질 녘의 거대 버섯 숲). 요새는 늘 북서쪽 맵 밖(제국 채굴 진지·벌채지 너머)
//  1 맑은 노을 남동 노래 나무 마을 정찰 → 2 새벽 포자 안개 · 등불꽃 들판 → 3 붉은 해거름 어미나무 그루터기 교전 → 4 흐린 저녁 포자 폭포 독 물길
//  → 5 강하선이 내리는 솜포자 빈터의 밤 → 6 포자 폭풍 속 버섯 고리(성벽·탐조등) → 7 통나무 굴 너머 채굴 요새 공성 → 8 불타는 숲, 포자가 휘몰아치는 결전
export const ailwood = (() => {
const SPORE = { conc: 0x8a9a8a, wall: 0x3a4a3e, wallTop: 0x24302a, sand: 0x8a8a6a, olive: 0x4a5a3a, metal: 0x2e3638, enemy: 0x8a1a26, enemyGlow: 0xff4a3a, emblem: 0xff5a3a, accent: 0x8affc8, rubble: [0x6a5a4a, 0x5a4a3e, 0x7a6a58, 0x4a4a3a], beam: 0xd8ffe8, wood: 0x5a3e2a, wreck: 0x2a2a26 };
return {
  K: SPORE,
  ops: {
    1: {
      name: "노래 나무 마을 정찰", tod: "base", env: { fog: { near: 280, far: 1300 } }, weather: { kind: "spores", density: 0.3, dir: 300 }, start: "노래 나무 마을",
      brief: "남동쪽 노래 나무 마을에서 출발한다. 제국 정찰대가 등불꽃 들판과 그루터기 둘레에 막 발을 들였다. 숲이 잠들기 전에 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["등불꽃 들판", "어미나무 그루터기", "포자 폭포"], n: 4 },
        { k: "depot", where: "rim", zone: ["등불꽃 들판", "어미나무 그루터기"], n: 3 },
        { k: "barricade", where: "rim", zone: ["등불꽃 들판"], n: 2 },
      ],
    },
    2: {
      name: "새벽 포자 안개 · 등불꽃 들판", tod: "dawn", env: { fog: { color: 0x7a9aa0, near: 200, far: 950 } }, weather: { kind: "spores", density: 0.7, dir: 320 }, start: "등불꽃 들판",
      brief: "새벽 포자 안개가 꽃등 들판에 낮게 깔렸다. 들판에서 출발해 안개를 타고 그루터기 쪽 적 보급선을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["어미나무 그루터기", "거대 버섯 고리", "포자 폭포"], n: 3, light: false },
        { k: "barbed", where: "rim", zone: ["어미나무 그루터기", "빛 동굴 분지"], n: 3 },
        { k: "depot", where: "rim", zone: ["솜포자 빈터", "포자 폭포", "거대 버섯 고리"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "붉은 해거름 · 그루터기 교전", tod: "dusk", weather: { kind: "spores", density: 0.4, dir: 290 }, start: "어미나무 그루터기",
      brief: "해가 버섯 갓 너머로 진다. 어미나무 그루터기 속 포자 정제소를 두고 교전이 붙었다. 그루터기에서 출발해 버섯 고리 쪽 적 전열을 흔들어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["거대 버섯 고리", "솜포자 빈터", "포자 폭포"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["어미나무 그루터기", "등불꽃 들판"], n: 3 },
        { k: "barricade", where: "rim", zone: ["거대 버섯 고리", "솜포자 빈터"], n: 4 },
      ],
    },
    4: {
      name: "흐린 저녁 · 포자 폭포 독 물길", tod: "overcast", env: { sunColor: 0xffc0d0, horizonGlow: 0x2a3a3a, fog: { color: 0x4a6068 } }, weather: { kind: "rain", density: 0.6, dir: 250 }, start: "포자 폭포",
      brief: "흐린 하늘에서 가랑비가 내린다. 적이 폭포 물길로 포자 원액을 흘려보낸다. 포자 폭포에서 출발해 숲 가운데로 밀어붙여라.",
      overlay: [
        { k: "flak", where: "rim", zone: ["거대 버섯 고리", "솜포자 빈터", "통나무 굴"], n: 4 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "fire", where: "rim", zone: ["포자 폭포", "어미나무 그루터기"], n: 3 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "hedgehogs", where: "rim", zone: ["통나무 굴", "쓰러진 거대 버섯"], n: 3 },
        { k: "flood", where: "near", near: [108, -108], rad: 70, min: 34, n: 4, sx: 18, sz: 12, r0: 10, c: 0x3a8a6a },
      ],
    },
    5: {
      name: "강하선 내리는 빈터의 밤", tod: "night", env: { fog: { color: 0x0e1a22 }, sky: { horizon: 0x1a3a3a } }, weather: { kind: "spores", density: 0.8, dir: 260 }, start: "솜포자 빈터",
      brief: "밤이다. 하늘이 트인 빈터에 적 강하선이 줄지어 내린다. 솜포자 빈터에서 출발해 통나무 굴과 버섯 고리의 성벽을 탐조등 아래로 넘어라.",
      overlay: [
        { k: "wall", zone: ["통나무 굴", "쓰러진 거대 버섯"], h: 6, gap: 14 },
        { k: "tower", where: "rim", zone: ["거대 버섯 고리", "통나무 굴", "쓰러진 거대 버섯", "제국 채굴 진지"], n: 5 },
        { k: "bunker", where: "rim", zone: ["통나무 굴", "제국 채굴 진지"], n: 3 },
        { k: "flak", where: "rim", zone: ["쓰러진 거대 버섯", "제국 채굴 진지"], n: 3 },
        { k: "banner", where: "rim", zone: ["통나무 굴", "쓰러진 거대 버섯", "제국 채굴 진지"], n: 5 },
        { k: "emblem", where: "rim", zone: ["쓰러진 거대 버섯"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "포자 폭풍 · 버섯 고리 봉쇄", tod: "storm", env: { fog: { color: 0x14262a, near: 150, far: 720 }, cloudLit: 0x4a7a6a }, weather: { kind: "spores", density: 1.6, dir: 230, wind: 4 }, start: "거대 버섯 고리",
      brief: "폭풍이 버섯 갓을 흔들어 포자가 눈보라처럼 휘몰아친다. 거대 버섯 고리에서 출발해 탐조등과 철조망을 뚫고 북서 채굴 지대로 들어가라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["통나무 굴", "쓰러진 거대 버섯", "제국 채굴 진지", "솜포자 빈터"], n: 4 },
        { k: "bunker", where: "rim", zone: ["쓰러진 거대 버섯", "통나무 굴", "제국 채굴 진지"], n: 3 },
        { k: "barbed", where: "rim", zone: ["통나무 굴", "쓰러진 거대 버섯", "거대 버섯 고리"], n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "채굴 요새 공성", tod: "siege", env: { horizonGlow: 0x5a2a1a }, weather: { kind: "ash", density: 0.5, dir: 135 }, start: "통나무 굴",
      brief: "북서쪽 벌채지 너머 제국 채굴 요새가 불을 밝혔다. 베어 낸 숲이 타는 재가 내린다. 통나무 굴에서 출발한다. 방공 진지, 실드, 핵심 순서다.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["제국 채굴 진지", "쓰러진 거대 버섯", "제국 벌채지"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "타오르는 포자 숲", tod: "inferno", env: { sky: { top: 0x140818, horizon: 0xc0502a, bottom: 0x1a0a0a }, cloudLit: 0xff8a5a, fog: { color: 0x3a1a14, near: 210, far: 980 } },
      weather: { kind: "embers", density: 1, dir: 135 },
      start: "쓰러진 거대 버섯",
      brief: "제국의 최종 병기가 숲을 불태우며 포자를 거둬들인다. 쓰러진 거대 버섯에서 마지막 출격이다. 숲이 다 타기 전에 요새를 무너뜨려라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11 },
        { k: "fire", where: "rim", zone: ["제국 채굴 진지", "통나무 굴", "거대 버섯 고리", "제국 벌채지"], n: 5, s: 1.3 },
      ],
    },
  },
};
})();

// 폭풍 무덤(에일 '어미별' 북쪽) · 돌파 작전 8단계 변형 (기본맵: 먹보라 하늘에 금빛 번개가 치는 추락 함대의 땅). 요새는 늘 북쪽 맵 밖(번개 첨탑 숲 너머)
//  1 갠 하늘 남남동 인양 항구 정찰 → 2 새벽 구름 바다 · 노래 등대 → 3 붉은 해거름 가시 둥지 순양함 강습 → 4 흐린 저녁 호위함 무덤
//  → 5 별삼킴 꼬리를 두른 성벽의 밤 → 6 폭풍 속 하늘고래 무덤 → 7 머리뼈에서 올려다보는 번개 요새 공성 → 8 금빛 번개 폭풍이 휘감는 결전
export const ailsky = (() => {
const STORM = { conc: 0x7a7488, wall: 0x3a3048, wallTop: 0x261e34, sand: 0x8a7a8a, olive: 0x4a4a5a, metal: 0x2a2838, enemy: 0x8a1a2a, enemyGlow: 0xff4a4a, emblem: 0xff6a4a, accent: 0xffc860, rubble: [0x6a6478, 0x5a5468, 0x7a7488, 0x4a4458], beam: 0xffe8c0, wood: 0x5a4a4a, wreck: 0x2a2630 };
return {
  K: STORM,
  ops: {
    1: {
      name: "인양 항구 정찰", tod: "base", env: { cloud: 0.3, fog: { near: 280, far: 1450 } }, weather: null, start: "인양 항구",
      brief: "폭풍이 잠시 갰다. 남쪽 구름 바다 인양 항구에서 출발한다. 적이 노래 등대와 둥지 쪽에 막 발판을 놓았다. 폭풍이 돌아오기 전에 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["노래 등대", "가시 둥지", "인양 항구"], n: 4 },
        { k: "depot", where: "rim", zone: ["노래 등대", "인양 항구"], n: 3 },
        { k: "barricade", where: "rim", zone: ["노래 등대"], n: 2 },
      ],
    },
    2: {
      name: "새벽 구름 바다 · 노래 등대", tod: "dawn", env: { fog: { color: 0xa88ab0, near: 220, far: 1100 } }, weather: { kind: "mist", density: 0.9, dir: 20 }, start: "노래 등대",
      brief: "새벽 구름 바다가 고원 틈으로 차오른다. 노래 등대에서 출발해 구름을 타고 동쪽 고원의 적 보급선을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["기함 머리뼈", "가시 둥지", "기함 꼬리"], n: 3, light: false },
        { k: "barbed", where: "rim", zone: ["가시 둥지", "기함 꼬리"], n: 3 },
        { k: "depot", where: "rim", zone: ["기함 머리뼈", "하늘고래 무덤", "가시 둥지"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "붉은 해거름 · 순양함 둥지 강습", tod: "dusk", weather: null, start: "가시 둥지",
      brief: "해가 구름 바다에 걸렸다. 추락한 순양함 위 가시 둥지에서 교전이 붙었다. 둥지에서 출발해 뼈 다리를 건너 기함 쪽 적 전열을 흔들어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["기함 꼬리", "호위함 무덤", "노래 등대"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["가시 둥지", "기함 꼬리"], n: 3 },
        { k: "barricade", where: "rim", zone: ["기함 꼬리", "기함 머리뼈"], n: 4 },
      ],
    },
    4: {
      name: "흐린 저녁 · 호위함 무덤", tod: "overcast", env: { sunColor: 0xffc0a0, horizonGlow: 0x3a2a3a, fog: { color: 0x5a5070 } }, weather: { kind: "rain", density: 0.6, dir: 70 }, start: "호위함 무덤",
      brief: "구름이 내려앉고 가랑비가 뿌린다. 바위 기둥에 꿰인 호위함 사이에서 적이 노래 핵을 뜯는다. 호위함 무덤에서 출발해 기함까지 밀어붙여라.",
      overlay: [
        { k: "flak", where: "rim", zone: ["기함 꼬리", "기함 머리뼈", "번개 첨탑 숲"], n: 4 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "fire", where: "rim", zone: ["호위함 무덤", "가시 둥지"], n: 3 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "hedgehogs", where: "rim", zone: ["기함 꼬리", "기함 머리뼈"], n: 3 },
        { k: "smoke", where: "scatter", n: 3, h: 90 },
      ],
    },
    5: {
      name: "별삼킴을 두른 성벽의 밤", tod: "night", env: { fog: { color: 0x120c26 }, sky: { horizon: 0x2a1a4a } }, weather: { kind: "rain", density: 0.5, dir: 90 }, start: "기함 꼬리",
      brief: "밤이다. 적이 추락한 기함 별삼킴 둘레와 북쪽 고원에 성벽과 감시탑을 세웠다. 기함 꼬리에서 출발해 탐조등 아래를 낮게 넘어라.",
      overlay: [
        { k: "wall", zone: ["기함 머리뼈", "번개 첨탑 숲"], h: 6, gap: 14 },
        { k: "tower", where: "rim", zone: ["기함 머리뼈", "번개 첨탑 숲", "무너진 에일 전초", "하늘고래 무덤"], n: 5 },
        { k: "bunker", where: "rim", zone: ["기함 머리뼈", "무너진 에일 전초"], n: 3 },
        { k: "flak", where: "rim", zone: ["번개 첨탑 숲", "무너진 에일 전초"], n: 3 },
        { k: "banner", where: "rim", zone: ["기함 머리뼈", "번개 첨탑 숲", "무너진 에일 전초"], n: 5 },
        { k: "emblem", where: "rim", zone: ["무너진 에일 전초"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "폭풍 속 하늘고래 무덤", tod: "storm", env: { fog: { color: 0x1a1430 }, cloudLit: 0x7a5a8a }, weather: { kind: "storm", density: 1, dir: 250, color: 0xc0b0e0, lightningK: 0.35 }, start: "하늘고래 무덤",
      brief: "폭풍이 돌아왔다. 고원 사이 틈마다 비구름이 쏟아진다. 하늘고래 무덤에서 출발해 탐조등과 철조망을 뚫고 북쪽 진지로 들어가라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["무너진 에일 전초", "번개 첨탑 숲", "기함 머리뼈", "번개 수확 탑열"], n: 4 },
        { k: "bunker", where: "rim", zone: ["무너진 에일 전초", "번개 첨탑 숲", "기함 머리뼈"], n: 3 },
        { k: "barbed", where: "rim", zone: ["무너진 에일 전초", "번개 첨탑 숲", "기함 꼬리"], n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "번개 요새 공성", tod: "siege", env: { horizonGlow: 0x6a3a1a, cloudLit: 0xffa04a }, weather: { kind: "rain", density: 0.5, dir: 0 }, start: "기함 머리뼈",
      brief: "번개 첨탑 숲 너머 적 요새가 피뢰침으로 모은 번개로 실드를 돌린다. 기함 머리뼈에서 출발한다. 방공 진지, 실드, 핵심 순서다.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["번개 첨탑 숲", "번개 수확 탑열", "무너진 에일 전초"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "금빛 번개 폭풍의 결전", tod: "storm", env: { sky: { top: 0x0a0418, horizon: 0x8a5a2a, bottom: 0x140a24 }, horizonGlow: 0xa0602a, cloudLit: 0xffb850, cloudDark: 0x1a1030, fog: { color: 0x2a1c30, near: 170, far: 800 } },
      weather: { kind: "storm", density: 1.2, dir: 0, color: 0xe0c8a0, lightningK: 0.45 },
      start: "무너진 에일 전초",
      brief: "적의 최종 병기가 폭풍의 번개를 한데 모은다. 하늘이 금빛으로 끓는다. 무너진 에일 전초에서 마지막 출격이다. 요새를 부수고 폭풍을 풀어라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 150, r: 11 },
        { k: "fire", where: "rim", zone: ["번개 첨탑 숲", "기함 머리뼈", "번개 수확 탑열", "하늘고래 무덤"], n: 5, s: 1.3 },
      ],
    },
  },
};
})();
