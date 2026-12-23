// 돌파 작전 단계별 변형 표 — 기계제국 맵 묶음 (empire · orbit · outpost · vault · foundry · spaceport)

// 기계제국 수도 · 돌파 작전 8단계 변형 (기본맵: 붉은 황혼의 기계 수도). 요새는 늘 북동쪽 맵 밖(포탑 진지 너머)
//  1 잿빛 낮 남쪽 열병 광장 잠입 → 2 스모그 낀 정오 서쪽 부화장 우회 → 3 붉은 황혼 모노리스 숲 교전 → 4 재가 내리는 불타는 공장 지대
//  → 5 근위대가 성벽을 두른 수도의 밤 → 6 냉각수 폭풍 속 봉쇄된 첨탑가 → 7 핏빛 밤의 근위 요새 공성 → 8 일식 아래 깨어나는 최종 병기
export const empire = (() => {
const IRON = { conc: 0x4a3e3e, wall: 0x2a2226, wallTop: 0x1a1416, metal: 0x2a2a30, sand: 0x5a4a40, olive: 0x3a3430, enemy: 0x7a0a10, enemyGlow: 0xff3020, emblem: 0xff5030, accent: 0xff7a2a, rubble: [0x3a3030, 0x4a3a38, 0x2a2424, 0x5a4a44], beam: 0xffc8a8, wreck: 0x2a2422 };
return {
  K: IRON,
  ops: {
    1: {
      name: "잿빛 낮 · 열병 광장 잠입", tod: "overcast", env: { sunColor: 0xffd8b8, horizonGlow: 0x2a1208, fog: { color: 0x6a5048, near: 260, far: 1300 }, cloudLit: 0xd8b8a8 }, weather: { kind: "ash", density: 0.3 },
      start: "열병 광장",
      brief: "수도 남쪽 열병 광장, 출정식이 끝난 틈을 노린다. 하늘은 잿빛이다. 근위대가 눈치채기 전에 안으로 파고들어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["첨탑 광장", "컨베이어 다리", "적층 공장"], n: 5, h: 14 },
        { k: "depot", where: "rim", zone: ["적층 공장", "조립동"], n: 2 },
        { k: "barricade", where: "rim", zone: ["컨베이어 다리"], n: 2 },
      ],
    },
    2: {
      name: "스모그 정오 · 부화장 우회", tod: "mist", env: { fog: { color: 0x5a4038 } }, weather: { kind: "ash", density: 0.5, dir: 0 }, start: "드론 부화장",
      brief: "공장 굴뚝 스모그가 수도를 덮었다. 서쪽 드론 부화장으로 우회해 감시망 밖에서 보급선을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["적층 공장", "검은 모노리스 숲", "냉각 운하"], n: 3, light: false },
        { k: "depot", where: "rim", zone: ["조차장", "적층 공장", "용광로 구덩이"], n: 3 },
        { k: "barricade", where: "rim", zone: ["적층 공장", "첨탑 광장"], n: 3 },
        { k: "smoke", where: "scatter", n: 3, h: 120, r: 9, dark: 0.7 },
      ],
    },
    3: {
      name: "붉은 황혼의 모노리스", tod: "base", weather: null, start: "검은 모노리스 숲",
      brief: "수도의 황혼이 핏빛으로 짙어진다. 검은 모노리스 숲에서 출발한다. 연산 노드를 지키는 근위대와 정면으로 붙어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["적층 공장", "첨탑 광장", "냉각 운하"], n: 4 },
        { k: "smoke", where: "front", n: 4, h: 100 },
        { k: "barbed", where: "rim", zone: ["첨탑 광장", "용광로 구덩이"], n: 3 },
        { k: "flak", where: "rim", zone: ["포탑 진지", "조립동"], n: 2 },
      ],
    },
    4: {
      name: "재가 내리는 공장 지대", tod: "dusk", env: { sky: { horizon: 0xd8602a }, fog: { color: 0x5a2a18 } }, weather: { kind: "ash", density: 0.9, dir: 240 }, start: "적층 공장",
      brief: "공장 지대가 불탄다. 하늘에서 재가 쏟아진다. 적층 공장에서 출발해 용광로와 조립동을 차례로 무너뜨려라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["용광로 구덩이", "조립동", "적층 공장", "케이블 숲"], n: 5 },
        { k: "rubble", where: "scatter", n: 7 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "smoke", where: "front", n: 4, h: 120, r: 9 },
        { k: "crater", where: "front", n: 5, r: 6 },
        { k: "hedgehogs", where: "rim", zone: ["조립동", "케이블 숲"], n: 3 },
      ],
    },
    5: {
      name: "근위대 성벽의 밤", tod: "night", env: { horizonGlow: 0x3a0a08, sky: { horizon: 0x3a1410 }, fog: { color: 0x1c0c0c } }, weather: { kind: "ash", density: 0.6, dir: 90 }, start: "컨베이어 다리",
      brief: "밤이다. 근위대가 첨탑 둘레 구역마다 성벽을 둘렀다. 컨베이어 다리에서 출발해 성문 틈으로 파고든다.",
      overlay: [
        { k: "wall", zone: ["조립동", "케이블 숲", "포탑 진지"], h: 8, gap: 14 },
        { k: "tower", where: "rim", zone: ["조립동", "포탑 진지", "케이블 숲", "냉각 운하"], n: 5 },
        { k: "banner", where: "rim", zone: ["첨탑 광장", "조립동", "포탑 진지"], n: 6, h: 16 },
        { k: "flak", where: "rim", zone: ["포탑 진지", "조차장"], n: 3 },
        { k: "emblem", where: "rim", zone: ["첨탑 광장"], n: 1, s: 14 },
      ],
    },
    6: {
      name: "냉각수 폭풍", tod: "storm", env: { horizonGlow: 0x2a0a10, fog: { color: 0x181418 } }, weather: { kind: "storm", density: 1, dir: 300, color: 0xc8b0b0, lightningK: 0.35 }, start: "첨탑 광장",
      brief: "냉각탑이 터져 뜨거운 비가 쏟아진다. 첨탑 광장에서 출발해 봉쇄된 북동 구역까지 탐조등과 철조망을 뚫어라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["조립동", "포탑 진지", "케이블 숲", "조차장"], n: 5 },
        { k: "bunker", where: "rim", zone: ["포탑 진지", "조차장", "케이블 숲"], n: 3 },
        { k: "barbed", where: "lane", n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "flood", where: "scatter", n: 6, sx: 20, sz: 14, r0: 11, c: 0x2a3036 },
      ],
    },
    7: {
      name: "핏빛 밤 · 근위 요새 공성", tod: "siege", env: { horizonGlow: 0x8a1808 }, weather: { kind: "ash", density: 0.6, dir: 45 }, start: "용광로 구덩이",
      brief: "근위 요새가 하늘을 붉게 물들인다. 용광로 구덩이에서 출발한다. 방공 포대, 실드 발생기, 요새 핵심 순으로 부숴라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["포탑 진지", "조립동", "케이블 숲"], n: 4 },
        { k: "emblem", where: "fort", n: 2, s: 16 },
        { k: "banner", where: "front", n: 4, h: 18 },
      ],
    },
    8: {
      name: "일식 아래의 최종 병기", tod: "inferno", env: { sky: { top: 0x0a0208, horizon: 0x8a1420, bottom: 0x14040a }, sunColor: 0xff5050, horizonGlow: 0x6a0a20, fog: { color: 0x2a0a10, near: 220, far: 1000 }, cloudLit: 0xff4a5a }, weather: { kind: "embers", density: 1, dir: 45 },
      start: "케이블 숲",
      brief: "해가 가려졌다. 수도의 심장이 최종 병기를 깨운다. 케이블 숲에서 마지막 출격이다. 모든 화력을 요새로.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11 },
        { k: "fire", where: "rim", zone: ["조차장", "포탑 진지", "냉각 운하", "열병 광장"], n: 5, s: 1.3 },
        { k: "emblem", where: "front", n: 2, s: 18 },
      ],
    },
  },
};
})();

// 궤도 요새 아크라이트 · 돌파 작전 8단계 변형 (기본맵: 별빛 아래 팔각 갑판). 요새는 늘 북동쪽 맵 밖(결정 광산 너머 허공)
//  우주 맵이라 하늘은 그대로 두고 빛 색·안개·파편으로 단계를 나눈다 (TOD 는 space 일 때 빛 색만 바꾼다)
//  1 햇빛 쏟아지는 태양돛 배열 침투 → 2 얼음 결정이 떠도는 화물 고리 우회 → 3 지구 그림자 경계의 주포대 교전 → 4 냉각수가 새는 방열판 숲
//  → 5 일식 속 성벽에 갇힌 격납고 → 6 파편 폭풍이 덮친 호위함 조선대 → 7 붉게 달아오른 도킹 관제탑 공성 → 8 반응로 폭주와 결정 감염 결전
//  구역 이름은 strikezones.js 의 orbit 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const orbit = (() => {
const HULL = { conc: 0x6a7282, wall: 0x2e3442, wallTop: 0x1c2029, metal: 0x384050, sand: 0x5a6274, olive: 0x3a4250, enemy: 0x6a1030, enemyGlow: 0xff3a5a, emblem: 0xff4a6a, accent: 0xa070ff, burnt: 0x1a1c22, wreck: 0x2a2e36, beam: 0xd0e0ff, rubble: [0x5a6070, 0x464c58, 0x707888, 0x3a3e48], ice: 0xc8e4ff, water: 0x3a6a8a };
return {
  K: HULL,
  ops: {
    1: {
      name: "태양돛 그늘 침투", tod: "base", weather: null, start: "태양돛 배열",
      brief: "남서 태양돛 배열 뒤에서 출발한다. 적이 아크라이트 갑판에 막 올라탔다. 돛 그늘에 숨어 요새 안쪽으로 파고들어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["격납고 세 동", "도킹 관제탑", "반응로 탑"], n: 4 },
        { k: "depot", where: "rim", zone: ["셔틀 패드", "호위함 조선대"], n: 2 },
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
        { k: "flak", where: "rim", zone: ["호위함 조선대", "도킹 관제탑", "결정 광산"], n: 3 },
        { k: "banner", where: "rim", zone: ["반응로 탑", "도킹 관제탑", "감염 구역"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["반응로 탑"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "파편 폭풍 · 호위함 조선대", tod: "storm", env: { sun: 1.6 }, weather: { kind: "debris", density: 1.4, dir: 135, wind: 3 }, start: "호위함 조선대",
      brief: "부서진 호위함 파편이 폭풍처럼 갑판을 쓸고 지나간다. 호위함 조선대에서 출발해 봉쇄된 도킹 암과 셔틀 패드를 뚫어라.",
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
})();

// 붉은 협곡 전초기지 · 돌파 작전 8단계 변형 (기본맵: 저녁 햇살의 붉은 사암 협곡). 요새는 늘 북동쪽 맵 밖(감시 뷰트·수문 댐 너머)
//  기계제국 에이아의 "봉쇄선"을 남쪽 청음 초소부터 동쪽 수문 댐까지 끊어 내는 이야기
//  1 한낮의 청음 초소 정찰 → 2 모래바람 이는 호송대 무덤 회수 → 3 노을 속 무너진 서쪽 봉쇄 다리 → 4 불타는 시추 메사
//  → 5 성벽과 탐조등이 선 봉쇄선의 밤 → 6 모래폭풍 속 동쪽 봉쇄 다리 → 7 핏빛 밤의 삭도 너머 요새 공성 → 8 협곡이 불타는 최종 결전
//  구역 이름은 strikezones.js 의 outpost 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const outpost = (() => {
const SANDROCK = { conc: 0xa08068, wall: 0x6a4434, wallTop: 0x4a2e24, metal: 0x3e3634, sand: 0xc49a68, olive: 0x6a6040, enemy: 0x8a1a12, enemyGlow: 0xff4020, emblem: 0xff5428, accent: 0xff8a3a, wreck: 0x3a302a, rubble: [0xa8604a, 0x8a4c3a, 0x6e4232, 0xb87a58], wood: 0x6a4628, beam: 0xffd8b0 };
return {
  K: SANDROCK,
  ops: {
    1: {
      name: "한낮의 청음 초소 정찰", tod: "base", env: { sunDir: [-0.5, 0.62, 0.6], sunColor: 0xffe2b8, sky: { top: 0x3a6ab8, horizon: 0xf0c8a0 }, fog: { color: 0xe8b890, far: 1800 }, horizonGlow: 0x6a3a1a },
      weather: null, start: "청음 초소",
      brief: "남쪽 곁협곡 청음 초소에서 출발한다. 봉쇄선은 아직 깃발과 검문소뿐이다. 한낮 햇볕에 숨어 협곡 안쪽을 살펴라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["시추 메사", "정문 다리", "절벽 요새"], n: 4 },
        { k: "depot", where: "rim", zone: ["연료 탱크 단지", "시추 메사"], n: 2 },
        { k: "barricade", where: "rim", zone: ["정문 다리", "동쪽 봉쇄 다리"], n: 3 },
      ],
    },
    2: {
      name: "모래바람 · 호송대 무덤", tod: "dawn", env: { fog: { near: 240, far: 1400 } }, weather: { kind: "sand", density: 0.6, dir: 80 }, start: "호송대 무덤",
      brief: "아침 모래바람이 협곡을 훑는다. 서쪽 호송대 무덤에서 출발한다. 쓰러진 동료들의 길을 따라 서쪽 봉쇄 다리까지 정찰하라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["서쪽 봉쇄 다리", "포대 메사", "절벽 요새"], n: 3, light: false },
        { k: "barbed", where: "rim", zone: ["서쪽 봉쇄 다리", "정문 다리", "포대 메사"], n: 3 },
        { k: "depot", where: "rim", zone: ["포대 메사", "채석장", "절벽 요새"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 속 무너진 서쪽 다리", tod: "dusk", weather: null, start: "서쪽 봉쇄 다리",
      brief: "해가 협곡 벽에 걸렸다. 폭격으로 서쪽 봉쇄 다리가 반쯤 무너졌다. 다리에서 출발해 정문 다리 검문소까지 밀고 들어가라.",
      overlay: [
        { k: "slab", where: "near", near: [-162, -55], rad: 70, min: 34, n: 2, len: 18, wid: 8, tilt: 18, r0: 10 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "smoke", where: "front", n: 3, h: 90 },
        { k: "rubble", where: "rim", zone: ["정문 다리", "절벽 요새"], n: 3 },
        { k: "flak", where: "rim", zone: ["포대 메사", "절벽 요새"], n: 2 },
      ],
    },
    4: {
      name: "불타는 시추 메사", tod: "dusk", env: { sky: { horizon: 0xe8602a }, fog: { color: 0x8a4a30 } }, weather: { kind: "ash", density: 0.6, dir: 250 }, start: "시추 메사",
      brief: "시추탑과 연료 탱크가 불타며 검은 연기가 하늘을 덮는다. 시추 메사에서 출발해 요새로 가는 연료선을 끊어라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["시추 메사", "연료 탱크 단지", "정문 다리", "청음 초소"], n: 5 },
        { k: "smoke", where: "near", near: [120, 130], rad: 90, min: 30, n: 4, h: 150, r: 10, dark: 0.8 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "front", n: 5, r: 6 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "hedgehogs", where: "rim", zone: ["동쪽 봉쇄 다리", "정문 다리"], n: 3 },
      ],
    },
    5: {
      name: "봉쇄선의 밤", tod: "night", env: { fog: { color: 0x1c1418 } }, weather: { kind: "dust", density: 0.6, color: 0xb08a70, dir: 60 }, start: "정문 다리",
      brief: "밤이다. 적이 절벽 요새와 지휘 첨탑 안뜰을 성벽으로 둘렀다. 정문 다리 밑에서 출발해 탐조등 사이로 성문을 노려라.",
      overlay: [
        { k: "wall", zone: ["지휘 첨탑 안뜰", "감시 뷰트", "삭도"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["지휘 첨탑 안뜰", "절벽 요새", "감시 뷰트", "동쪽 봉쇄 다리"], n: 5 },
        { k: "flak", where: "rim", zone: ["채석장", "감시 뷰트", "포대 메사"], n: 3 },
        { k: "banner", where: "rim", zone: ["지휘 첨탑 안뜰", "절벽 요새", "삭도"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["정문 다리"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "모래폭풍 속 동쪽 다리", tod: "storm", env: { fog: { color: 0x3a2418, near: 150, far: 700 }, cloudLit: 0x7a5038, cloudDark: 0x2a1810 }, weather: { kind: "sandstorm", density: 1.1, dir: 70 }, start: "동쪽 봉쇄 다리",
      brief: "모래폭풍이 협곡을 메웠다. 동쪽 봉쇄 다리에서 출발해 철조망과 벙커로 막힌 삭도와 수문 댐 길을 뚫어라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["삭도", "수문 댐", "감시 뷰트"], n: 4 },
        { k: "bunker", where: "rim", zone: ["삭도", "수문 댐", "지휘 첨탑 안뜰"], n: 3 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["수문 댐", "삭도", "연료 탱크 단지"], n: 5 },
        { k: "wreck", where: "lane", n: 3, fire: false },
        { k: "rubble", where: "scatter", n: 4, r: 7 },
      ],
    },
    7: {
      name: "핏빛 밤 · 삭도 너머 요새 공성", tod: "siege", weather: { kind: "dust", density: 0.5, color: 0xc08060, dir: 45 }, start: "삭도",
      brief: "삭도를 끊었다. 감시 뷰트 너머 적 요새가 협곡을 붉게 물들인다. 레일건과 방공 진지를 외곽부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["감시 뷰트", "수문 댐", "지휘 첨탑 안뜰"], n: 4 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
        { k: "fire", where: "front", n: 3, s: 1.1 },
      ],
    },
    8: {
      name: "협곡이 불타는 최종 결전", tod: "inferno", weather: { kind: "embers", density: 1, dir: 60 }, start: "수문 댐",
      brief: "봉쇄선 전체가 불타오른다. 수문 댐에서 마지막 출격이다. 협곡 끝 요새에서 깨어나는 최종 병기를 막아라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11 },
        { k: "fire", where: "rim", zone: ["지휘 첨탑 안뜰", "절벽 요새", "시추 메사", "감시 뷰트"], n: 5, s: 1.3 },
        { k: "slab", where: "scatter", n: 2, len: 16, wid: 8, tilt: 16, r0: 10 },
      ],
    },
  },
};
})();

// 제국 코어 저장고 · 돌파 작전 8단계 변형 (기본맵: 검은 강철과 청록 코어 빛의 밤). 요새는 늘 북동쪽 맵 밖(추락 지대 너머)
//  기계제국 에이아가 빼앗아 쌓아 둔 연합의 에너지 코어를 되찾는 이야기 — 남서 폐액 처리장에서 저장고 심장을 지나 북동으로
//  1 잿빛 낮 폐액 처리장 잠입 → 2 새벽 안개 낀 코어 적치장 → 3 노을 속 냉각탑 교전 → 4 재가 내리는 코어 수송역
//  → 5 성벽을 두른 저장고의 밤 → 6 산성 폭풍 속 사일로 고리 → 7 핏빛 밤의 포로 수용 마당과 요새 공성 → 8 코어 폭주 아래 최종 결전
//  구역 이름은 strikezones.js 의 vault 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const vault = (() => {
const STEEL = { conc: 0x4a5056, wall: 0x1e242a, wallTop: 0x12161a, metal: 0x242a30, sand: 0x5a5448, olive: 0x343a34, enemy: 0x7a0a10, enemyGlow: 0xff3020, emblem: 0xff4a2a, accent: 0x3affd8, burnt: 0x1a1a1c, wreck: 0x26282a, beam: 0xffc8b0, water: 0x2a4a3a, rubble: [0x3a3e44, 0x4a4e52, 0x2a2e32, 0x5a5650] };
return {
  K: STEEL,
  ops: {
    1: {
      name: "잿빛 낮 · 폐액 처리장 잠입", tod: "overcast", env: { windowGlow: 0.3, hemi: 1.6, hemiSky: 0xb0bcc4, hemiGround: 0x44484e }, weather: null, start: "폐액 처리장",
      brief: "드물게 해가 뜬 잿빛 낮이다. 남서 폐액 처리장 수로를 따라 들어간다. 수비대는 아직 저장고 안쪽에 깃발만 세워 두었다.",
      overlay: [
        { k: "banner", where: "rim", zone: ["코어 적치장", "냉각탑", "전력 구역"], n: 4 },
        { k: "depot", where: "rim", zone: ["코어 적치장", "냉각탑"], n: 3 },
        { k: "barricade", where: "rim", zone: ["코어 적치장", "수송정 착륙장"], n: 3 },
      ],
    },
    2: {
      name: "새벽 안개 · 코어 적치장", tod: "dawn", env: { fog: { near: 200, far: 1100 }, hemi: 1.5, hemiGround: 0x44484e }, weather: { kind: "mist", density: 0.7, color: 0xb8c8c8 }, start: "코어 적치장",
      brief: "냉각탑 증기가 새벽 안개와 섞여 성 안을 덮었다. 코어 적치장 크레인 아래서 출발해 적치된 코어 상자를 되찾아라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["냉각탑", "전력 구역", "중계 능선"], n: 3, light: false },
        { k: "depot", where: "rim", zone: ["코어 적치장", "수송정 착륙장", "코어 수송역"], n: 3 },
        { k: "barricade", where: "rim", zone: ["냉각탑", "코어 사일로 고리", "전력 구역"], n: 4 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 속 냉각탑 교전", tod: "dusk", env: { fog: { color: 0x6a4a48 } }, weather: null, start: "냉각탑",
      brief: "검은 성벽 위로 노을이 진다. 냉각탑에서 출발해 저장고 순환로의 수비대와 정면으로 붙어라. 냉각탑이 멈추면 원자로가 식는다.",
      overlay: [
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "rubble", where: "rim", zone: ["전력 구역", "코어 적치장", "냉각탑"], n: 4 },
        { k: "smoke", where: "front", n: 3, h: 100, dark: 0.7 },
        { k: "barbed", where: "rim", zone: ["코어 사일로 고리", "포로 수용 마당"], n: 3 },
        { k: "flak", where: "rim", zone: ["전력 구역", "중계 능선"], n: 2 },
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
      name: "성벽을 두른 저장고의 밤", tod: "base", env: { fog: { color: 0x0a141c } }, weather: { kind: "rain", density: 0.6, dir: 30, color: 0x9ab8c0 }, start: "전력 구역",
      brief: "밤이다. 수비대가 포로 수용 마당과 배관 미로를 성벽으로 막았다. 전력 구역에서 출발해 붉은 탐조등 사이 성문 틈을 노려라.",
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
})();

// 거신 공창 · 돌파 작전 8단계 변형 (기본맵: 눈 내리는 흐린 낮의 빙하 공창). 요새는 늘 북동쪽 맵 밖(광석 터미널 너머)
//  1 흐린 낮 남서 시험 사격장 정찰 → 2 새벽 서쪽 빙하 취수장 우회 → 3 노을 속 불타는 부품 야적장 → 4 갈라진 냉각호 공방
//  → 5 눈보라 밤 성벽 두른 주조동·고로 → 6 잿눈 폭풍 속 봉쇄된 철도 → 7 쇳물빛 공창 요새 공성 → 8 고로가 터지고 깨어나는 거신 오메가
//  구역 이름은 strikezones.js 의 foundry 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const foundry = (() => {
const STEEL = {
  conc: 0x8a8e96, wall: 0x2e3238, wallTop: 0x1e2126, metal: 0x2a2e34, sand: 0x9a9890, olive: 0x4a5048, enemy: 0x6a1410, enemyGlow: 0xff5a1a, emblem: 0xff6a2a,
  accent: 0xff8a2a, rubble: [0x5a5c62, 0x44464c, 0x6e6c6a, 0x8a8a8e], ice: 0xdcecf8, beam: 0xffe0c0, wreck: 0x2a2a2e, fire: 0xff6a1a, fire2: 0xffb03a,
};
return {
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
})();

// 제국 궤도 발사기지 · 돌파 작전 8단계 변형 (기본맵: 바다 위 금빛 늦은 오후). 요새는 늘 동쪽 맵 밖(수리 독 섬 너머 바다)
//  1 금빛 오후 남서 곶 절벽 포대 기습 → 2 새벽 해무 속 부스터 회수장 → 3 노을 해변 상륙 → 4 비 내리는 불타는 함대 항만
//  → 5 성벽 두른 밤의 발사 단지 → 6 폭풍 해일에 잠기는 부두 → 7 붉은 밤의 해상 요새 공성 → 8 불타는 하늘 · 마지막 발사
//  구역 이름은 strikezones.js 의 spaceport 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const spaceport = (() => {
const PORT = {
  conc: 0xb8b4aa, wall: 0x5a5e66, wallTop: 0x3a3e46, metal: 0x4a4e58, sand: 0xd8c8a0, olive: 0x6a6a50, enemy: 0x8a1420, enemyGlow: 0xff3a3a, emblem: 0xff4a3a,
  water: 0x2a6a80, rubble: [0xb0aaa0, 0x8a8680, 0x6a6864, 0xc8b898], beam: 0xfff0d8,
};
return {
  K: PORT,
  ops: {
    1: {
      name: "곶 절벽 포대 기습", tod: "base", weather: null, start: "해안 절벽 포대",
      brief: "남서 곶, 절벽 포대 아래에서 출발한다. 금빛 오후라 바다가 잔잔하다. 적은 아직 해변과 격납고에 깃발만 세워 두었다. 조용히 담장 안으로.",
      overlay: [
        { k: "banner", where: "rim", zone: ["모래 해변", "격납고·계류장", "발사대 3기"], n: 4 },
        { k: "depot", where: "rim", zone: ["격납고·계류장", "모래 해변"], n: 3 },
        { k: "barricade", where: "rim", zone: ["모래 해변"], n: 2 },
      ],
    },
    2: {
      name: "새벽 해무 · 부스터 회수장", tod: "dawn", env: { fog: { near: 220, far: 1100 } }, weather: { kind: "mist", density: 0.7 }, start: "부스터 회수장",
      brief: "새벽 해무가 남쪽 바다를 덮었다. 부스터 회수 바지선 옆에서 출발해 함대 항만 뒤쪽 보급선을 끊어라. 안개가 걷히기 전에.",
      overlay: [
        { k: "depot", where: "rim", zone: ["함대 항만", "모래 해변", "격납고·계류장"], n: 3 },
        { k: "tower", where: "rim", zone: ["함대 항만", "모래 해변"], n: 2, light: false },
        { k: "barricade", where: "rim", zone: ["함대 항만", "격납고·계류장"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 해변 상륙", tod: "dusk", weather: null, start: "모래 해변",
      brief: "해가 수평선에 닿았다. 연합 상륙 부대가 서쪽 해변에 내렸다. 대전차 장애물과 불탄 상륙정 사이로 격납고까지 밀고 올라가라.",
      overlay: [
        { k: "hedgehogs", where: "rim", zone: ["모래 해변"], n: 4 },
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "smoke", where: "front", n: 4, h: 100 },
        { k: "fire", where: "rim", zone: ["모래 해변", "격납고·계류장"], n: 3 },
        { k: "barricade", where: "rim", zone: ["격납고·계류장", "발사대 3기"], n: 4 },
      ],
    },
    4: {
      name: "비 내리는 불타는 항만", tod: "overcast", env: { sunColor: 0xffc8a0 }, weather: { kind: "rain", density: 0.8, dir: 200 }, start: "함대 항만",
      brief: "구름이 몰려와 비가 뿌린다. 함대 항만 부두가 불타고 있다. 정박한 전함 사이에서 출발해 엘리베이터 쪽 전선을 열어라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["함대 항만", "해안포 방파제"], n: 4 },
        { k: "smoke", where: "scatter", n: 4, h: 120, r: 9 },
        { k: "flood", where: "rim", zone: ["함대 항만", "격납고·계류장"], n: 5, sx: 18, sz: 12, r0: 10, c: 0x24485a },
        { k: "flak", where: "rim", zone: ["궤도 엘리베이터", "함대 사령부", "해안포 방파제"], n: 3 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "crater", where: "front", n: 5, r: 6 },
      ],
    },
    5: {
      name: "밤의 발사 단지", tod: "night", weather: { kind: "rain", density: 0.6, dir: 160 }, start: "격납고·계류장",
      brief: "밤이다. 적이 발사대와 엘리베이터 둘레에 성벽을 쳤다. 격납고에서 출발해 성벽 문으로 파고든다. 감시탑 탐조등을 조심해라.",
      overlay: [
        { k: "wall", zone: ["발사대 3기", "궤도 엘리베이터"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["발사대 3기", "궤도 엘리베이터", "레이더 밭", "연료 탱크 단지"], n: 5 },
        { k: "flak", where: "rim", zone: ["레이더 밭", "연료 탱크 단지", "함대 사령부"], n: 3 },
        { k: "banner", where: "rim", zone: ["발사대 3기", "궤도 엘리베이터"], n: 4 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["궤도 엘리베이터"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "폭풍 해일 · 잠기는 부두", tod: "storm", weather: { kind: "storm", density: 1.1, dir: 210, lightningK: 0.35 }, water: { dy: 1.3 }, start: "레이더 밭",
      brief: "폭풍이 바다를 밀어 올린다. 부두와 둑길이 잠기기 시작했다. 레이더 밭에서 출발해 연료 탱크 단지와 함대 사령부 방어선을 뚫어라.",
      overlay: [
        { k: "wall", zone: ["연료 탱크 단지", "함대 사령부"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "searchlight", where: "rim", zone: ["해상 플랫폼", "해안포 방파제", "함대 사령부"], n: 4 },
        { k: "bunker", where: "rim", zone: ["해상 플랫폼", "연료 탱크 단지"], n: 3 },
        { k: "flood", where: "scatter", n: 7, sx: 22, sz: 14, r0: 12, c: 0x1c3a4c },
        { k: "barbed", where: "rim", zone: ["레이더 밭", "연료 탱크 단지"], n: 4 },
      ],
    },
    7: {
      name: "해상 요새 공성", tod: "siege", weather: { kind: "rain", density: 0.5, dir: 220 }, water: { dy: 0.6 }, start: "함대 사령부",
      brief: "동쪽 수리 독 너머 해상 요새가 붉게 불을 밝혔다. 함대 사령부에서 출발한다. 방공 진지 → 실드 → 핵심 순서다.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["수리 독", "해상 플랫폼"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "불타는 하늘 · 마지막 발사", tod: "inferno", weather: { kind: "embers", density: 1, dir: 220 }, start: "해상 플랫폼",
      brief: "엘리베이터 테더가 불타고 세 발사대가 한꺼번에 불을 뿜는다. 적이 최종 병기를 궤도로 올리려 한다. 해상 플랫폼에서 마지막 출격, 요새를 부숴라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 170, r: 11 },
        { k: "fire", where: "rim", zone: ["발사대 3기", "연료 탱크 단지", "함대 항만", "해안포 방파제"], n: 5, s: 1.3 },
      ],
    },
  },
};
})();
