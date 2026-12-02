// 에일 행성 '어미별' · 돌파 작전 8단계 변형 (기본맵: 보랏빛·청록 하늘의 섬 행성). 요새는 늘 북동쪽 맵 밖(갈비뼈 요람 너머)
//  1 서쪽 다리나무 항구 정찰 → 2 새벽 안개 속 어미나무 뿌리 → 3 노을 속 결정 첨탑 숲 교전 → 4 흐린 빛 늪 공방
//  → 5 포자 빛나는 밤, 성벽 두른 하이브 → 6 보랏빛 폭풍 속 노래 바위 → 7 모함 요람 너머 요새 공성 → 8 진홍 하늘 아래 어미별의 노래
//  침략자(제국) 구조물은 검은 쇠·붉은 빛, 부서진 것은 껍질·결정 빛깔. 구역 이름은 strikezones.js 의 ail 목록 (작성법: docs/map-redesign.md "단계별 변형 작성법")
const HIVE = {
  conc: 0x6a6478, wall: 0x2e2a36, wallTop: 0x1e1a26, metal: 0x34303c, sand: 0x7a6a8a, olive: 0x3a4a4a, enemy: 0x7a1020, enemyGlow: 0xff3a4a, emblem: 0xff5a3a,
  rubble: [0x8a7aa8, 0x5a8a90, 0x6a5a88, 0xb8a8d0], water: 0x2a8a9a, beam: 0xf0d8ff, wreck: 0x2a2630,
};

export default {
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
