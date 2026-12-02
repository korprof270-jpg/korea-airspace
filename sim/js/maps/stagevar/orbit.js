// 궤도 요새 아크라이트 · 돌파 작전 8단계 변형 (기본맵: 별빛 아래 팔각 갑판). 요새는 늘 북동쪽 맵 밖(결정 광산 너머 허공)
//  우주 맵이라 하늘은 그대로 두고 빛 색·안개·파편으로 단계를 나눈다 (TOD 는 space 일 때 빛 색만 바꾼다)
//  1 햇빛 쏟아지는 태양돛 배열 침투 → 2 얼음 결정이 떠도는 화물 고리 우회 → 3 지구 그림자 경계의 주포대 교전 → 4 냉각수가 새는 방열판 숲
//  → 5 일식 속 성벽에 갇힌 격납고 → 6 파편 폭풍이 덮친 조선 갠트리 → 7 붉게 달아오른 도킹 관제탑 공성 → 8 반응로 폭주와 결정 감염 결전
//  구역 이름은 strikezones.js 의 orbit 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const HULL = { conc: 0x6a7282, wall: 0x2e3442, wallTop: 0x1c2029, metal: 0x384050, sand: 0x5a6274, olive: 0x3a4250, enemy: 0x6a1030, enemyGlow: 0xff3a5a, emblem: 0xff4a6a, accent: 0xa070ff, burnt: 0x1a1c22, wreck: 0x2a2e36, beam: 0xd0e0ff, rubble: [0x5a6070, 0x464c58, 0x707888, 0x3a3e48], ice: 0xc8e4ff, water: 0x3a6a8a };

export default {
  K: HULL,
  ops: {
    1: {
      name: "태양돛 그늘 침투", tod: "base", weather: null, start: "태양돛 배열",
      brief: "남서 태양돛 배열 뒤에서 출발한다. 적이 아크라이트 갑판에 막 올라탔다. 돛 그늘에 숨어 요새 안쪽으로 파고들어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["격납고 세 동", "도킹 관제탑", "반응로 탑"], n: 4 },
        { k: "depot", where: "rim", zone: ["셔틀 패드", "조선 갠트리"], n: 2 },
        { k: "barricade", where: "rim", zone: ["도킹 관제탑", "감염 구역"], n: 3 },
      ],
    },
    2: {
      name: "얼음 결정 · 화물 고리 우회", tod: "base", env: { sunColor: 0xe8f0ff, hemiSky: 0xb8d0ff }, weather: { kind: "dust", density: 0.6, color: 0xd8ecff, alpha: 0.5 }, start: "화물 고리",
      brief: "터진 냉각관에서 얼음 결정이 흩날린다. 북서 화물 고리로 돌아 들어가 적 탄약 캡슐 보급선을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["방열판 숲", "격납고 세 동", "주포대"], n: 3, light: false },
        { k: "depot", where: "rim", zone: ["격납고 세 동", "셔틀 패드", "순환 도로"], n: 3 },
        { k: "barricade", where: "rim", zone: ["순환 도로", "반응로 탑", "방열판 숲"], n: 4 },
        { k: "ice", where: "scatter", n: 4, r: 5 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "지구 그림자 경계의 주포대", tod: "dusk", env: { sun: 2.6 }, weather: { kind: "debris", density: 0.5 }, start: "주포대",
      brief: "요새가 지구 그림자 경계로 들어간다. 햇빛이 붉게 기운다. 남쪽 주포대에서 출발해 순환 도로의 적 기갑을 정면으로 상대하라.",
      overlay: [
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "rubble", where: "rim", zone: ["순환 도로", "방열판 숲", "반응로 탑"], n: 4 },
        { k: "smoke", where: "front", n: 3, h: 80, dark: 0.6 },
        { k: "barbed", where: "rim", zone: ["반응로 탑", "격납고 세 동"], n: 3 },
        { k: "flak", where: "rim", zone: ["도킹 관제탑", "셔틀 패드"], n: 2 },
      ],
    },
    4: {
      name: "냉각수가 새는 방열판 숲", tod: "dusk", env: { sunColor: 0xff9a60, sun: 2.4 }, weather: { kind: "dust", density: 0.8, color: 0xc0e0ff, alpha: 0.45, dir: 200 }, start: "방열판 숲",
      brief: "방열판이 뚫려 냉각수가 얼어붙으며 뿜어진다. 방열판 숲에서 출발해 불타는 격납고 앞까지 밀어붙여라. 요새가 과열되고 있다.",
      overlay: [
        { k: "fire", where: "rim", zone: ["격납고 세 동", "순환 도로", "주포대", "셔틀 패드"], n: 5 },
        { k: "smoke", where: "scatter", n: 4, h: 110, r: 8, dark: 0.5 },
        { k: "ice", where: "rim", zone: ["방열판 숲", "화물 고리"], n: 4, r: 6 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "hedgehogs", where: "rim", zone: ["반응로 탑", "격납고 세 동"], n: 3 },
      ],
    },
    5: {
      name: "일식 속 격납고 성벽", tod: "night", env: { sun: 1.4, hemi: 0.42 }, weather: { kind: "debris", density: 0.6, dir: 60 }, start: "격납고 세 동",
      brief: "요새가 지구 그림자에 완전히 들어갔다. 적이 반응로와 도킹 구역을 장갑 성벽으로 둘렀다. 격납고에서 출발해 성문 틈을 노려라.",
      overlay: [
        { k: "wall", zone: ["반응로 탑", "도킹 관제탑", "감염 구역"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["반응로 탑", "도킹 관제탑", "감염 구역", "셔틀 패드"], n: 5 },
        { k: "flak", where: "rim", zone: ["조선 갠트리", "도킹 관제탑", "결정 광산"], n: 3 },
        { k: "banner", where: "rim", zone: ["반응로 탑", "도킹 관제탑", "감염 구역"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["반응로 탑"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "파편 폭풍 · 조선 갠트리", tod: "storm", env: { sun: 1.6 }, weather: { kind: "debris", density: 1.4, dir: 135, wind: 3 }, start: "조선 갠트리",
      brief: "부서진 호위함 파편이 폭풍처럼 갑판을 쓸고 지나간다. 조선 갠트리에서 출발해 봉쇄된 도킹 암과 셔틀 패드를 뚫어라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["도킹 관제탑", "감염 구역", "셔틀 패드"], n: 4 },
        { k: "bunker", where: "rim", zone: ["도킹 관제탑", "감염 구역", "반응로 탑"], n: 3 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["셔틀 패드", "도킹 관제탑", "주포대"], n: 4 },
        { k: "wreck", where: "scatter", n: 5, fire: false },
        { k: "slab", where: "scatter", n: 3, len: 14, wid: 7, tilt: 18, r0: 9 },
      ],
    },
    7: {
      name: "도킹 관제탑 요새 공성", tod: "siege", weather: { kind: "debris", density: 0.7, dir: 45 }, start: "도킹 관제탑",
      brief: "도킹 관제탑을 빼앗았다. 북동 허공에 떠 있는 적 요새가 붉게 달아오른다. 방공 포대부터 차례로 끊어 내라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["감염 구역", "결정 광산", "반응로 탑"], n: 4 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
        { k: "banner", where: "front", n: 4, h: 16 },
      ],
    },
    8: {
      name: "반응로 폭주 · 결정 감염 결전", tod: "inferno", env: { sunColor: 0xc890ff, hemiSky: 0xb080ff, hemiGround: 0x2a1440 }, weather: { kind: "spores", density: 1, color: 0xc080ff, color2: 0xff70c0, mix: 0.4 }, start: "감염 구역",
      brief: "반응로가 폭주하고 보랏빛 결정이 갑판을 삼킨다. 감염 구역에서 마지막 출격이다. 요새 심장의 최종 병기를 멈춰라.",
      K: { fire: 0xc070ff, fire2: 0xff90e0 },
      auto: 5,
      overlay: [
        { k: "fire", where: "rim", zone: ["반응로 탑", "결정 광산", "도킹 관제탑", "격납고 세 동"], n: 5, s: 1.2 },
        { k: "smoke", where: "scatter", n: 3, h: 140, r: 10, dark: 0.6 },
        { k: "emblem", where: "front", n: 2, s: 16 },
      ],
    },
  },
};
