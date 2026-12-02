// 거신 공창 · 돌파 작전 8단계 변형 (기본맵: 눈 내리는 흐린 낮의 빙하 공창). 요새는 늘 북동쪽 맵 밖(광석 터미널 너머)
//  1 흐린 낮 남서 시험 사격장 정찰 → 2 새벽 서쪽 빙하 취수장 우회 → 3 노을 속 불타는 부품 야적장 → 4 갈라진 냉각호 공방
//  → 5 눈보라 밤 성벽 두른 주조동·고로 → 6 잿눈 폭풍 속 봉쇄된 철도 → 7 쇳물빛 공창 요새 공성 → 8 고로가 터지고 깨어나는 거신 오메가
//  구역 이름은 strikezones.js 의 foundry 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const STEEL = {
  conc: 0x8a8e96, wall: 0x2e3238, wallTop: 0x1e2126, metal: 0x2a2e34, sand: 0x9a9890, olive: 0x4a5048, enemy: 0x6a1410, enemyGlow: 0xff5a1a, emblem: 0xff6a2a,
  accent: 0xff8a2a, rubble: [0x5a5c62, 0x44464c, 0x6e6c6a, 0x8a8a8e], ice: 0xdcecf8, beam: 0xffe0c0, wreck: 0x2a2a2e, fire: 0xff6a1a, fire2: 0xffb03a,
};

export default {
  K: STEEL,
  ops: {
    1: {
      name: "사격장 능선 정찰", tod: "base", weather: { kind: "snow", density: 0.4, dir: 300 }, start: "시험 사격장",
      brief: "남서 시험 사격장 능선에서 출발한다. 적은 거신의 팔 포 시험에 정신이 팔려 있다. 눈발이 약할 때 고갯길 관문까지 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["고갯길 관문", "주둔지", "부품 야적장"], n: 4 },
        { k: "depot", where: "rim", zone: ["부품 야적장", "고갯길 관문"], n: 3 },
        { k: "barricade", where: "rim", zone: ["고갯길 관문", "주둔지"], n: 3 },
        { k: "tower", where: "rim", zone: ["고갯길 관문"], n: 1, light: false },
      ],
    },
    2: {
      name: "새벽 · 빙하 취수장 우회", tod: "dawn", weather: { kind: "snow", density: 0.6, dir: 300 }, start: "빙하 취수장",
      brief: "새벽빛이 빙하를 물들인다. 서쪽 빙하 취수장으로 돌아 들어가 공창 냉각수 길을 노린다. 발전소 감시탑은 아직 졸고 있다.",
      overlay: [
        { k: "ice", where: "rim", zone: ["냉각호", "빙하 취수장"], n: 4, r: 6 },
        { k: "tower", where: "rim", zone: ["발전소", "냉각호", "화물 철도"], n: 3, light: false },
        { k: "barbed", where: "rim", zone: ["발전소", "냉각호"], n: 3 },
        { k: "depot", where: "rim", zone: ["화물 철도", "발전소"], n: 2 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 속 불타는 야적장", tod: "dusk", weather: { kind: "ash", density: 0.5, dir: 230 }, start: "부품 야적장",
      brief: "해가 산 능선에 걸렸다. 야적장 크레인 밑에서 교전이 붙었다. 쓰러진 거신 부품 사이로 조립 구덩이 쪽 전선을 밀어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["부품 야적장", "고갯길 관문", "주둔지"], n: 4, r: 8 },
        { k: "fire", where: "rim", zone: ["부품 야적장", "주둔지"], n: 3 },
        { k: "smoke", where: "front", n: 4, h: 100 },
        { k: "barricade", where: "rim", zone: ["조립 구덩이", "주둔지"], n: 4 },
      ],
    },
    4: {
      name: "갈라진 냉각호 공방", tod: "overcast", env: { sunColor: 0xffc49a, horizonGlow: 0x3a2010 }, weather: { kind: "snow", density: 0.9, dir: 240 }, start: "냉각호",
      brief: "구름이 내려앉았다. 포격에 냉각호 얼음이 갈라졌다. 냉각호에서 출발해 발전소와 화물 철도 사이 적 진지를 부숴라.",
      overlay: [
        { k: "ice", where: "rim", zone: ["냉각호", "빙하 취수장"], n: 6, r: 7 },
        { k: "crater", where: "scatter", n: 5, r: 6 },
        { k: "flak", where: "rim", zone: ["발전소", "화물 철도"], n: 3 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "fire", where: "rim", zone: ["발전소"], n: 2 },
        { k: "smoke", where: "front", n: 3, h: 120 },
        { k: "hedgehogs", where: "rim", zone: ["화물 철도", "냉각호"], n: 3 },
      ],
    },
    5: {
      name: "눈보라 밤 · 성벽 공창", tod: "night", weather: { kind: "blizzard", density: 0.9, dir: 250 }, start: "주둔지",
      brief: "밤이 오고 눈보라가 몰아친다. 적이 주조동과 고로 둘레에 성벽을 쳤다. 빼앗은 주둔지에서 출발한다. 탐조등 아래로 낮게 넘어라.",
      overlay: [
        { k: "wall", zone: ["주조동", "고로 셋"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["주조동", "고로 셋", "슬래그 처리장", "조립 구덩이"], n: 5 },
        { k: "flak", where: "rim", zone: ["고로 셋", "슬래그 처리장"], n: 3 },
        { k: "banner", where: "rim", zone: ["주조동", "고로 셋"], n: 4 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["고로 셋"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "잿눈 폭풍 · 봉쇄된 철도", tod: "storm", env: { fog: { color: 0x2a2428 } }, weather: { kind: "blizzard", density: 1.1, dir: 200, color: 0xd8ccc4 }, start: "화물 철도",
      brief: "고로 재와 눈이 뒤섞인 폭풍이다. 적이 철도 터널과 슬래그 처리장을 봉쇄했다. 화물 철도에서 출발해 공창 보급선을 마저 끊어라.",
      overlay: [
        { k: "wall", zone: ["철도 터널", "슬래그 처리장"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "searchlight", where: "rim", zone: ["철도 터널", "고로 셋", "슬래그 처리장"], n: 4 },
        { k: "bunker", where: "rim", zone: ["철도 터널", "광석 터미널"], n: 3 },
        { k: "barbed", where: "rim", zone: ["화물 철도", "철도 터널", "고로 셋"], n: 5 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "쇳물빛 공창 요새 공성", tod: "siege", env: { hemi: 0.72, fog: { color: 0x2a1418 } }, weather: { kind: "ash", density: 0.6, dir: 230 }, start: "주조동",
      brief: "북동 광석 터미널 너머 공창 요새가 쇳물빛으로 달아올랐다. 주조동에서 출발한다. 방공 진지 → 실드 → 핵심 순서다.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["광석 터미널", "슬래그 처리장"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "깨어나는 거신 오메가", tod: "inferno", env: { fog: { color: 0x3a1a12 } }, weather: { kind: "embers", density: 1, dir: 230 }, start: "고로 셋",
      brief: "고로가 터져 쇳물이 골짜기로 넘친다. 거신 오메가에 마지막 동력이 들어간다. 고로 셋에서 마지막 출격, 요새를 부숴 거신을 멈춰라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11 },
        { k: "fire", where: "rim", zone: ["고로 셋", "주조동", "슬래그 처리장", "조립 구덩이"], n: 5, s: 1.3 },
      ],
    },
  },
};
