// 제국 코어 저장고 · 돌파 작전 8단계 변형 (기본맵: 검은 강철과 청록 코어 빛의 밤). 요새는 늘 북동쪽 맵 밖(추락 지대 너머)
//  기계제국 에이아가 빼앗아 쌓아 둔 연합의 에너지 코어를 되찾는 이야기 — 남서 폐액 처리장에서 저장고 심장을 지나 북동으로
//  1 잿빛 낮 폐액 처리장 잠입 → 2 새벽 안개 낀 코어 적치장 → 3 노을 속 냉각탑 교전 → 4 재가 내리는 코어 수송역
//  → 5 성벽을 두른 저장고의 밤 → 6 산성 폭풍 속 사일로 고리 → 7 핏빛 밤의 포로 수용 마당과 요새 공성 → 8 코어 폭주 아래 최종 결전
//  구역 이름은 strikezones.js 의 vault 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const STEEL = { conc: 0x4a5056, wall: 0x1e242a, wallTop: 0x12161a, metal: 0x242a30, sand: 0x5a5448, olive: 0x343a34, enemy: 0x7a0a10, enemyGlow: 0xff3020, emblem: 0xff4a2a, accent: 0x3affd8, burnt: 0x1a1a1c, wreck: 0x26282a, beam: 0xffc8b0, water: 0x2a4a3a, rubble: [0x3a3e44, 0x4a4e52, 0x2a2e32, 0x5a5650] };

export default {
  K: STEEL,
  ops: {
    1: {
      name: "잿빛 낮 · 폐액 처리장 잠입", tod: "overcast", env: { windowGlow: 0.3, hemi: 1.6, hemiSky: 0xb0bcc4, hemiGround: 0x44484e }, weather: null, start: "폐액 처리장",
      brief: "드물게 해가 뜬 잿빛 낮이다. 남서 폐액 처리장 수로를 따라 들어간다. 수비대는 아직 저장고 안쪽에 깃발만 세워 두었다.",
      overlay: [
        { k: "banner", where: "rim", zone: ["코어 적치장", "냉각탑", "배전 구역"], n: 4 },
        { k: "depot", where: "rim", zone: ["코어 적치장", "냉각탑"], n: 3 },
        { k: "barricade", where: "rim", zone: ["코어 적치장", "수송정 착륙장"], n: 3 },
      ],
    },
    2: {
      name: "새벽 안개 · 코어 적치장", tod: "dawn", env: { fog: { near: 200, far: 1100 }, hemi: 1.5, hemiGround: 0x44484e }, weather: { kind: "mist", density: 0.7, color: 0xb8c8c8 }, start: "코어 적치장",
      brief: "냉각탑 증기가 새벽 안개와 섞여 성 안을 덮었다. 코어 적치장 크레인 아래서 출발해 적치된 코어 상자를 되찾아라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["냉각탑", "배전 구역", "중계 능선"], n: 3, light: false },
        { k: "depot", where: "rim", zone: ["코어 적치장", "수송정 착륙장", "코어 수송역"], n: 3 },
        { k: "barricade", where: "rim", zone: ["냉각탑", "코어 사일로 고리", "배전 구역"], n: 4 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 속 냉각탑 교전", tod: "dusk", env: { fog: { color: 0x6a4a48 } }, weather: null, start: "냉각탑",
      brief: "검은 성벽 위로 노을이 진다. 냉각탑에서 출발해 저장고 순환로의 수비대와 정면으로 붙어라. 냉각탑이 멈추면 원자로가 식는다.",
      overlay: [
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "rubble", where: "rim", zone: ["배전 구역", "코어 적치장", "냉각탑"], n: 4 },
        { k: "smoke", where: "front", n: 3, h: 100, dark: 0.7 },
        { k: "barbed", where: "rim", zone: ["코어 사일로 고리", "포로 수용 마당"], n: 3 },
        { k: "flak", where: "rim", zone: ["배전 구역", "중계 능선"], n: 2 },
      ],
    },
    4: {
      name: "재가 내리는 코어 수송역", tod: "dusk", env: { sky: { horizon: 0xc8582a }, fog: { color: 0x5a2c1c } }, weather: { kind: "ash", density: 0.7, dir: 220 }, start: "코어 수송역",
      brief: "코어 열차가 불탄다. 재가 쏟아진다. 남동 코어 수송역에서 출발해 착륙장의 수송정이 코어를 싣고 뜨기 전에 막아라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["코어 수송역", "수송정 착륙장", "배관 미로", "코어 사일로 고리"], n: 5 },
        { k: "smoke", where: "scatter", n: 4, h: 130, r: 9, dark: 0.8 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "front", n: 5, r: 6 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "hedgehogs", where: "rim", zone: ["배관 미로", "북동 연병장"], n: 3 },
      ],
    },
    5: {
      name: "성벽을 두른 저장고의 밤", tod: "base", env: { fog: { color: 0x0a141c } }, weather: { kind: "rain", density: 0.6, dir: 30, color: 0x9ab8c0 }, start: "배전 구역",
      brief: "밤이다. 수비대가 포로 수용 마당과 배관 미로를 성벽으로 막았다. 배전 구역에서 출발해 붉은 탐조등 사이 성문 틈을 노려라.",
      overlay: [
        { k: "wall", zone: ["포로 수용 마당", "배관 미로", "북동 연병장"], h: 8, gap: 14 },
        { k: "tower", where: "rim", zone: ["포로 수용 마당", "배관 미로", "북동 연병장", "코어 사일로 고리"], n: 5 },
        { k: "flak", where: "rim", zone: ["북동 연병장", "추락 지대", "중계 능선"], n: 3 },
        { k: "banner", where: "rim", zone: ["포로 수용 마당", "배관 미로", "코어 저장고"], n: 5, h: 16 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["코어 저장고"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "산성 폭풍 · 사일로 고리", tod: "storm", env: { fog: { color: 0x10181a } }, weather: { kind: "storm", density: 1.1, dir: 300, color: 0xb0c8b8, lightningK: 0.35 }, start: "코어 사일로 고리",
      brief: "폐액이 섞인 산성비가 쏟아진다. 저장고 둘레 사일로 고리에서 출발해 철조망과 벙커로 봉쇄된 동쪽 배관 미로를 뚫어라.",
      overlay: [
        { k: "flood", where: "scatter", n: 7, sx: 20, sz: 14, r0: 11, c: 0x1e3a30 },
        { k: "searchlight", where: "rim", zone: ["배관 미로", "북동 연병장", "포로 수용 마당"], n: 4 },
        { k: "bunker", where: "rim", zone: ["배관 미로", "북동 연병장", "추락 지대"], n: 3 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["포로 수용 마당", "배관 미로", "수송정 착륙장"], n: 5 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "핏빛 밤 · 포로 수용 마당", tod: "siege", weather: { kind: "ash", density: 0.5, dir: 45 }, start: "포로 수용 마당",
      brief: "감시탑 아래 포로들을 풀어 냈다. 이제 북동 너머 근위 요새다. 하늘이 붉게 탄다. 방공 포대와 탐조등을 차례로 부숴라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["북동 연병장", "추락 지대", "배관 미로"], n: 4 },
        { k: "emblem", where: "fort", n: 2, s: 16 },
        { k: "banner", where: "front", n: 4, h: 18 },
      ],
    },
    8: {
      name: "코어 폭주 · 최종 결전", tod: "inferno", env: { sky: { top: 0x020a0e, horizon: 0x1a8a7a, bottom: 0x04100e }, sunColor: 0x8affe8, hemiSky: 0x6adcc8, hemiGround: 0x0a2420, horizonGlow: 0x0a5a50, fog: { color: 0x08241f, near: 220, far: 1000 }, cloudLit: 0x4affd8, cloudDark: 0x062018 },
      weather: { kind: "embers", density: 1, dir: 45, color: 0x4affd8, color2: 0xb8fff0 }, start: "배관 미로",
      brief: "빼앗긴 코어들이 한꺼번에 폭주한다. 저장고 하늘이 청록 불길로 물든다. 배관 미로에서 마지막 출격이다. 요새의 최종 병기를 멈춰라.",
      K: { fire: 0x3affd0, fire2: 0xb0fff0 },
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11, dark: 0.8 },
        { k: "fire", where: "rim", zone: ["코어 저장고", "코어 사일로 고리", "북동 연병장", "수송정 착륙장"], n: 5, s: 1.3 },
        { k: "emblem", where: "front", n: 2, s: 18 },
      ],
    },
  },
};
