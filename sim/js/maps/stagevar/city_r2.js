// 네온 시티 지하(city_r2, 지역 맵 · 돌파 작전 6~7단계) · 단계별 변형 표. 실내·지하라 비·탐조등·연기 기둥·감시탑은 쓰지 않는다
//  (자동 변형 autoStage 는 비·감시탑·연기 기둥을 깔기 때문에 이 맵은 손으로 쓴 표를 쓴다. auto 는 늘 0)
//  작전 6 지하 돌입(대피 기지 출발) → 작전 7 굴착 공동 공성(환승역 출발, 묶음 최종전)
//  요새는 늘 북동 굴착 공동(반경 150), 결전장은 출발 쪽에 따라 빗물 저류조 북쪽~북동쪽에 선다
//  구역 이름은 strikezones.js 의 city_r2 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const K = { enemy: 0x5a1438, enemyGlow: 0xff2a6a, emblem: 0xff3a7a, wall: 0x353a48, wallTop: 0x22252e, metal: 0x2e323c, conc: 0x6a6c74, accent: 0xff3ad0, water: 0x1a3a44 };
const RED_ENV = { hemiSky: 0xd8b8b0, fog: { color: 0x1c1418, near: 120, far: 500 } };

const OPS = {
  6: {
    name: "지하 돌입", tod: "base", weather: null,
    brief: "도심 아래로 내려간다. 대피 기지에서 출발해 지하철·하수도를 따라 적 굴착 공동까지 뚫고 들어가라. 터널 유도등이 길이다.",
    overlay: [
      { k: "barricade", where: "rim", n: 7 },
      { k: "barbed", where: "rim", zone: ["환기 수직구", "지하 변전소", "빗물 저류조"], n: 4 },
      { k: "flak", where: "rim", zone: ["빗물 저류조", "지하 변전소", "환기 수직구"], n: 3 },
      { k: "depot", where: "rim", zone: ["남부 차량기지", "지하상가"], n: 3 },
      { k: "banner", where: "rim", n: 5 },
      { k: "emblem", where: "rim", zone: ["빗물 저류조"], n: 1, s: 10 },
    ],
  },
  7: {
    name: "굴착 공동 공성", tod: "base", env: RED_ENV, weather: null, start: [-150, -4],   // 환승역 대합실 (결전장이 저류조 북쪽 트인 곳에 서게)
    brief: "적이 도심 지하에 판 굴착 공동이 요새다. 환승역에서 출발해 저류조를 건너 공동을 깨뜨려라. 결전장은 저류조 북쪽이다.",
    overlay: [
      { k: "barricade", where: "rim", n: 8 },
      { k: "hedgehogs", where: "lane", n: 4 },
      { k: "bunker", where: "rim", n: 3 },
      { k: "flak", where: "rim", n: 4 },
      { k: "fire", where: "rim", zone: ["남부 차량기지", "지하 변전소", "유령역"], n: 3, s: 0.8, smoke: false },
      { k: "banner", where: "rim", n: 5 },
      { k: "wall", where: "rim", zone: "fortside", n: 2, h: 6 },
    ],
  },
};
// 지역 표는 작전 번호(6·7)로 찾고, 없으면 묶음 안 순서(1·2)로 찾는다 (maps/stagevar.js stageSpec)
OPS[1] = OPS[6]; OPS[2] = OPS[7];

export default { K, ops: OPS };
