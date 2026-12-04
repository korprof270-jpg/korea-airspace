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
