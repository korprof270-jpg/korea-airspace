// 유리 사막(에일 '어미별' 서쪽 끝) · 돌파 작전 8단계 변형 (기본맵: 보랏빛 노을의 유리 사막). 요새는 늘 북동쪽 맵 밖(묻힌 함선·소금 거울 너머)
//  1 맑은 노을 남쪽 고래 뼈 마당 정찰 → 2 새벽 모래바람 · 서쪽 유리 폭포 분지 우회 → 3 붉은 해거름 가오리 순례상 교전 → 4 흐린 저녁 가시 둥지 강습
//  → 5 순례길이 막힌 밤(성벽·탐조등) → 6 모래폭풍 속 프리즘 밭 → 7 공명 숲 너머 송신 요새 공성 → 8 노래가 유리로 굳는 대모래폭풍 결전
const GLASS = { conc: 0xb8a088, wall: 0x6a4a5a, wallTop: 0x4a3044, sand: 0xd8b088, olive: 0x7a6a5a, metal: 0x3e3448, enemy: 0x8a1430, enemyGlow: 0xff4a6a, emblem: 0xff5a7a, accent: 0xffb07a, rubble: [0xc8a8b8, 0xa88a9a, 0xd8c0a8, 0x8a7088], ice: 0xe8d8ff, beam: 0xffe0f0, wood: 0x7a5a4a, wreck: 0x3a2e38 };

export default {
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
