// 지역 맵 묶음 1 실내 맵(canyon_r2 · airbase_r2 · island_r2, 돌파 작전 6~7단계) · 단계별 변형 표 — 세 맵을 한 파일에 (공개 파일 수 줄이기)
//  실내·지하라 비·탐조등·연기 기둥·감시탑은 쓰지 않는다 (자동 변형 autoStage 는 그런 것을 깔기 때문에 손으로 쓴 표, auto 는 늘 0)
//  작전 6 지하 돌입(남서 출발) → 작전 7 지상 출구 공성(묶음 최종전: 1단계 지하 결전장 → 비상 수직갱으로 올라 2단계 지상 요새·최종 보스, def.surface)
//  뼈대(출발·요새·결전장·수직갱 자리)는 city_r2 와 같다 — 작전 6 요새는 북동 굴착 공동(반경 150), 작전 7 은 결전장 남동 끝 수직갱 위 지상
//  구역 이름은 strikezones.js 의 각 맵 목록, 빌더는 stagevar-kit.js 의 H (city_r2.js 표와 같은 작성법)
const mk = (K, red, z6, z7) => {
  const OPS = {
    6: {
      name: z6.name, tod: "base", weather: null, brief: z6.brief,
      overlay: [
        { k: "barricade", where: "rim", n: 7 },
        { k: "barbed", where: "rim", zone: z6.wire, n: 4 },
        { k: "flak", where: "rim", zone: z6.wire, n: 3 },
        { k: "depot", where: "rim", zone: z6.depot, n: 3 },
        { k: "banner", where: "rim", n: 5 },
        { k: "emblem", where: "rim", zone: [z6.emblem], n: 1, s: 10 },
      ],
    },
    7: {
      name: z7.name, tod: "base", env: red, weather: null, start: z7.start, surface: true, brief: z7.brief,
      overlay: [
        { k: "barricade", where: "rim", n: 8 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "bunker", where: "rim", n: 3 },
        { k: "flak", where: "rim", n: 4 },
        { k: "fire", where: "rim", zone: z7.fire, n: 3, s: 0.8, smoke: false },
        { k: "banner", where: "rim", n: 5 },
        { k: "wall", where: "rim", zone: "fortside", n: 2, h: 6 },
      ],
    },
  };
  OPS[1] = OPS[6]; OPS[2] = OPS[7];
  return { K, ops: OPS };
};

// 붉은 협곡 폐광: 녹슨 갱도 철·흙빛
export const canyon_r2 = mk(
  { enemy: 0x6a2a1e, enemyGlow: 0xff6a2a, emblem: 0xff7a3a, wall: 0x4a3a30, wallTop: 0x2a221c, metal: 0x3a3430, conc: 0x7a6a58, accent: 0xff8a3a, water: 0x1e3a3a },
  { hemiSky: 0xe0b098, fog: { color: 0x2a1a14, near: 120, far: 500 } },
  { name: "폐광 돌입", wire: ["수직갱 권양장", "화약고", "선광장"], depot: ["광석 적재장", "수정 동굴"], emblem: "선광장",
    brief: "협곡 메사 밑 옛 광산으로 내려간다. 광부 대피소에서 출발해 갱도와 동굴을 따라 적이 판 굴착 공동까지 뚫고 들어가라. 갱도 유도등이 길이다." },
  { name: "협곡 분지 공성", start: [-150, -4], fire: ["광석 적재장", "화약고", "옛 광부 숙소"],
    brief: "적이 폐광 수직갱 위 협곡 분지에 요새를 세웠다. 종유 동굴에서 출발해 갱도를 돌파하고, 선광장 끝 비상 수직갱으로 올라가 지상 요새를 깨뜨려라." },
);

// 비행기지 지하: 회색 콘크리트·노란 경고색
export const airbase_r2 = mk(
  { enemy: 0x5a3a30, enemyGlow: 0xff5a2a, emblem: 0xffb040, wall: 0x4e545c, wallTop: 0x2a2e34, metal: 0x3a3e44, conc: 0x7a7c80, accent: 0xffc040, water: 0x1a2e36 },
  { hemiSky: 0xd8b8a8, fog: { color: 0x1a1418, near: 120, far: 500 } },
  { name: "지하 격납고 돌입", wire: ["승강 수직구", "지하 탄약고", "중앙 격납고"], depot: ["지하 정비창", "통신 지휘실"], emblem: "중앙 격납고",
    brief: "활주로 밑 산을 판 적 지하 격납고로 들어간다. 침투 지휘소에서 출발해 격납고와 갱도를 따라 적 드론 조립 공동까지 뚫고 들어가라. 바닥 유도선이 길이다." },
  { name: "계류장 공성", start: [-150, -4], fire: ["지하 정비창", "지하 탄약고", "조종사 숙소"],
    brief: "적이 지하 격납고 위 밤의 계류장에 요새를 세웠다. 지하 격납고 A 에서 출발해 갱도를 돌파하고, 중앙 격납고 끝 비상 수직구로 올라가 지상 요새를 깨뜨려라." },
);

// 화산섬 해식동굴: 검은 현무암·청록 바닷빛
export const island_r2 = mk(
  { enemy: 0x5a2a24, enemyGlow: 0xff5a2a, emblem: 0x4af0d0, wall: 0x3e3c3c, wallTop: 0x22201e, metal: 0x3a3e44, conc: 0x6a6a64, accent: 0x4af0d0, water: 0x0e5a6a },
  { hemiSky: 0xd0a898, fog: { color: 0x1a1414, near: 120, far: 500 } },
  { name: "해식동굴 돌입", wire: ["분기공 수직동", "어뢰 저장고", "해식 대동굴"], depot: ["부두 궤도 갱도", "발광 산호 동굴"], emblem: "해식 대동굴",
    brief: "화산섬 절벽 밑 해식동굴로 들어간다. 해안 동굴 은신처에서 출발해 잠수함 기지와 동굴을 따라 적 드론 조립 공동까지 뚫고 들어가라. 동굴 유도등이 길이다." },
  { name: "숨은 만 공성", start: [-150, -4], fire: ["부두 궤도 갱도", "어뢰 저장고", "어부 피난굴"],
    brief: "적이 해식동굴 분기공 위 숨은 만에 요새를 세웠다. 음파 탐지 동굴에서 출발해 동굴을 돌파하고, 해식 대동굴 끝 분기공으로 올라가 지상 요새를 깨뜨려라." },
);

// 네온 시티 지하(city_r2, 지역 맵 · 돌파 작전 6~7단계) · 단계별 변형 표. 실내·지하라 비·탐조등·연기 기둥·감시탑은 쓰지 않는다
//  (자동 변형 autoStage 는 비·감시탑·연기 기둥을 깔기 때문에 이 맵은 손으로 쓴 표를 쓴다. auto 는 늘 0)
//  작전 6 지하 돌입(대피 기지 출발) → 작전 7 지상 출구 공성(환승역 출발, 묶음 최종전)
//  작전 6 요새는 북동 굴착 공동(반경 150), 결전장은 빗물 저류조 북쪽~북동쪽 · 작전 7 은 surface: 요새·최종 보스가 저류조 동쪽 비상 수직구 위 지상 광장 (city-r2-surface.js)
//  구역 이름은 strikezones.js 의 city_r2 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
export const city_r2 = (() => {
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
    name: "지상 출구 공성", tod: "base", env: RED_ENV, weather: null, start: [-150, -4], surface: true,   // 환승역 대합실 출발 · 최종전은 지상 출구 광장 (def.surface)
    brief: "적이 지하에서 뚫고 올라간 출구 광장에 요새를 세웠다. 환승역에서 출발해 지하를 돌파하고, 저류조 동쪽 비상 수직구로 올라가 지상 요새를 깨뜨려라.",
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

return { K, ops: OPS };
})();
