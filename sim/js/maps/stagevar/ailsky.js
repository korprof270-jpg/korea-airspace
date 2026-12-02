// 폭풍 무덤(에일 '어미별' 북쪽) · 돌파 작전 8단계 변형 (기본맵: 먹보라 하늘에 금빛 번개가 치는 추락 함대의 땅). 요새는 늘 북쪽 맵 밖(번개 첨탑 숲 너머)
//  1 갠 하늘 남남동 인양 항구 정찰 → 2 새벽 구름 바다 · 노래 등대 → 3 붉은 해거름 가시 둥지 순양함 강습 → 4 흐린 저녁 호위함 무덤
//  → 5 별삼킴 꼬리를 두른 성벽의 밤 → 6 폭풍 속 하늘고래 무덤 → 7 머리뼈에서 올려다보는 번개 요새 공성 → 8 금빛 번개 폭풍이 휘감는 결전
const STORM = { conc: 0x7a7488, wall: 0x3a3048, wallTop: 0x261e34, sand: 0x8a7a8a, olive: 0x4a4a5a, metal: 0x2a2838, enemy: 0x8a1a2a, enemyGlow: 0xff4a4a, emblem: 0xff6a4a, accent: 0xffc860, rubble: [0x6a6478, 0x5a5468, 0x7a7488, 0x4a4458], beam: 0xffe8c0, wood: 0x5a4a4a, wreck: 0x2a2630 };

export default {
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
