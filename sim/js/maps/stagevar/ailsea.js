// 빛 바다(에일 '어미별' 남쪽) · 돌파 작전 8단계 변형 (기본맵: 해 질 녘에서 밤으로 넘어가는 빛나는 얕은 바다). 요새는 늘 북동쪽 맵 밖(물기둥 여울·파도문 너머)
//  1 맑은 노을 남서 연잎 마을 정찰 → 2 새벽 바다 안개 · 켈프 탑 숲 우회 → 3 붉은 해거름 등불 나루 상륙전 → 4 흐린 저녁 산호 탑 숲 잠수정 기지 공방
//  → 5 첨탑마다 포대가 선 환초의 밤 → 6 밀물 폭풍 · 잠기는 돔 시가 → 7 가시 둥지 해상 요새 공성 → 8 목구멍이 울부짖는 대해일 결전
const PEARL = { conc: 0x9aa8b8, wall: 0x3a4a6a, wallTop: 0x2a3450, sand: 0xc8c0d8, olive: 0x4a5a6a, metal: 0x2e3448, enemy: 0x8a1830, enemyGlow: 0xff4a6a, emblem: 0xff5a7a, accent: 0x7affe0, rubble: [0xb8b0d0, 0x9a92b8, 0xd0c8e0, 0x7a7498], water: 0x1a4a7a, beam: 0xd0e0ff, wood: 0x5a4a5a, wreck: 0x2a2a3a };

export default {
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
