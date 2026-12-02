// 설원 통신기지 · 돌파 작전 8단계 변형 (기본맵: 해 진 뒤 오로라 아래의 푸른 설원). 요새는 늘 북쪽 맵 밖(신호탑 언덕 너머)
//  1 새벽 남서 피오르 쇄빙선 → 2 흐린 낮 디젤 발전소 탈환 → 3 노을 속 얼음 호수 교전 → 4 오로라 아래 불타는 백설 시
//  → 5 눈보라 밤 점령된 빙붕·격납고 → 6 백색 폭풍 속 봉쇄된 레이더 회랑 → 7 포대 고지 너머 신호 요새 공성 → 8 오로라 폭풍 속 신호탑 결전
//  적(에이아)의 빛은 신호탑과 같은 청록. 구역 이름은 strikezones.js 의 frost 목록 (작성법: docs/map-redesign.md "단계별 변형 작성법")
const ICE = {
  conc: 0x9aa4b4, wall: 0x4a5464, wallTop: 0x34404e, metal: 0x3a4250, sand: 0xb8bec8, olive: 0x5a6058, enemy: 0x1a4a5a, enemyGlow: 0x3affe0, emblem: 0x4affe8,
  accent: 0x8ad8ff, rubble: [0x8a929e, 0x6e7682, 0xb8c2d0, 0x5a606a], ice: 0xd8ecfa, beam: 0xd8f4ff, wreck: 0x30343c,
};

export default {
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
