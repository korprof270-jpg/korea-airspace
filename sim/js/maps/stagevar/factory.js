// 석양의 항만 · 돌파 작전 8단계 변형 (기본맵: 석양의 부두·창고·야적장). 요새는 늘 북쪽 바다 쪽 맵 밖(해상 플랫폼 너머)
//  1 맑은 한낮 남쪽 세관 정문 침투 → 2 바다 안개 낀 새벽 건선거 우회 → 3 석양 속 조선소 교전 → 4 불타는 컨테이너 야적장의 저녁
//  → 5 밤비 속 성벽 두른 창고 지대 → 6 폭풍 해일에 잠긴 정유 단지 → 7 붉은 밤 탱크 단지 요새 공성 → 8 기름 불바다가 된 화물선 부두 결전
//  구역 이름은 strikezones.js 의 factory 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const PORT = { conc: 0x8a8a86, wall: 0x4a4e56, wallTop: 0x30343a, metal: 0x3c424a, sand: 0xa89a74, olive: 0x4e5a40, enemy: 0x8a1e22, enemyGlow: 0xff4a32, emblem: 0xff5a3a, accent: 0xe0a020, water: 0x1c4658, wood: 0x6a4e34, rubble: [0x8a8680, 0x6a6864, 0x7a5a48, 0x5a5e66] };
// 1단계: 석양이 기본인 항만을 맑은 한낮으로
const NOON = {
  sky: { top: 0x3a76cc, horizon: 0xcfe2f2, bottom: 0x9cb2c4 }, sunDir: [-0.42, 0.66, -0.62], sunColor: 0xfff2dc, sun: 3.1,
  hemiSky: 0xc4d8ff, hemiGround: 0x6e665a, cloud: 0.4, cloudLit: 0xffffff, cloudDark: 0x9aa8bc, horizonGlow: 0x000000, fog: { color: 0xc8d6e4, near: 280, far: 1700 },
};

export default {
  K: PORT,
  ops: {
    1: {
      name: "한낮의 세관 정문", tod: "base", env: NOON, weather: null, start: "세관 정문",
      brief: "맑은 한낮, 남쪽 세관 정문에서 출발한다. 적은 아직 북쪽 부두에 선발대만 내렸다. 검색대를 지나 항만 안쪽을 살펴라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["화물선 부두", "저장 탱크·파이프 랙", "해상 플랫폼"], n: 4 },
        { k: "depot", where: "rim", zone: ["화물선 부두", "대형 창고"], n: 3 },
        { k: "barricade", where: "rim", zone: ["화물선 부두", "등대 방파제"], n: 2 },
      ],
    },
    2: {
      name: "바다 안개 · 건선거 우회", tod: "dawn", env: { fog: { color: 0xd8c4c0, near: 180, far: 1000 } }, weather: { kind: "mist", density: 0.8, dir: 200 }, start: "건선거",
      brief: "새벽 바다 안개가 부두를 덮었다. 서쪽 끝 건선거에서 출발해 조선소 옆으로 돌아 들어간다. 안개가 걷히기 전에 적 보급로를 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["조선소", "대형 창고", "등대 방파제"], n: 3, light: false },
        { k: "barricade", where: "rim", zone: ["대형 창고", "컨테이너 야적장", "저장 탱크·파이프 랙"], n: 4 },
        { k: "depot", where: "rim", zone: ["조선소", "화물선 부두", "컨테이너 야적장"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "석양의 조선소 교전", tod: "base", env: { fog: { near: 220, far: 1300 } }, weather: null, start: "조선소",
      brief: "해가 바다로 진다. 짓다 만 군함 옆 조선소에서 교전이 붙었다. 골리앗 크레인 아래를 지나 창고 지대로 밀고 들어가라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["대형 창고", "조선소", "건선거"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["조선소", "대형 창고"], n: 3 },
        { k: "barricade", where: "rim", zone: ["대형 창고", "저장 탱크·파이프 랙", "화물선 부두"], n: 4 },
      ],
    },
    4: {
      name: "불타는 컨테이너 야적장", tod: "dusk", env: { sky: { horizon: 0xe8703a }, fog: { color: 0x8a5040 } }, weather: { kind: "ash", density: 0.5, dir: 300 }, start: "컨테이너 야적장",
      brief: "저녁 하늘에 검은 연기가 오른다. 컨테이너 야적장이 불탄다. 갠트리 크레인 사이에서 출발해 사장교와 탱크 단지로 밀어붙여라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["컨테이너 야적장", "수로·사장교", "저장 탱크·파이프 랙", "대형 창고"], n: 5 },
        { k: "smoke", where: "front", n: 4, h: 120, r: 9 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "front", n: 5, r: 6 },
        { k: "slab", where: "near", near: [214, 92], rad: 60, min: 30, n: 2, len: 16, wid: 7, tilt: 14, r0: 10 },
        { k: "flak", where: "rim", zone: ["저장 탱크·파이프 랙", "화물선 부두"], n: 2 },
      ],
    },
    5: {
      name: "성벽 두른 창고 지대", tod: "night", env: { lamps: true, fog: { color: 0x141a26 } }, weather: { kind: "rain", density: 0.7, dir: 210 }, start: "대형 창고",
      brief: "밤비가 내린다. 적이 부두와 탱크 단지를 성벽으로 둘러쳤다. 대형 창고에서 출발해 성문 틈으로 파고든다. 탐조등을 피해라.",
      overlay: [
        { k: "wall", zone: ["화물선 부두", "저장 탱크·파이프 랙"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["화물선 부두", "저장 탱크·파이프 랙", "등대 방파제", "정유 단지"], n: 5 },
        { k: "flak", where: "rim", zone: ["화물선 부두", "정유 단지", "등대 방파제"], n: 3 },
        { k: "banner", where: "rim", zone: ["화물선 부두", "저장 탱크·파이프 랙", "정유 단지"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "flood", where: "scatter", n: 5, sx: 18, sz: 12, r0: 10, c: 0x1a2834 },
      ],
    },
    6: {
      name: "폭풍 해일의 정유 단지", tod: "storm", env: { lamps: true }, weather: { kind: "storm", density: 1.1, dir: 20, lightningK: 0.35 }, start: "정유 단지",
      brief: "폭풍 해일이 부두를 덮친다. 물에 잠긴 정유 단지에서 출발한다. 적이 방파제와 부두를 철조망과 벙커로 봉쇄했다. 북쪽으로 뚫어라.",
      water: { dy: 0.6 },
      overlay: [
        { k: "wall", zone: ["등대 방파제"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["화물선 부두", "등대 방파제", "저장 탱크·파이프 랙", "대형 창고"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["화물선 부두", "등대 방파제", "저장 탱크·파이프 랙"], n: 4 },
        { k: "bunker", where: "rim", zone: ["화물선 부두", "등대 방파제"], n: 3 },
        { k: "flood", where: "scatter", n: 8, sx: 24, sz: 16, r0: 12, c: 0x1a3040 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "탱크 단지 요새 공성", tod: "siege", env: { lamps: true }, weather: { kind: "ash", density: 0.5, dir: 20 }, start: "저장 탱크·파이프 랙",
      brief: "북쪽 바다 요새가 붉게 달아올랐다. 저장 탱크 단지에서 출발한다. 부두와 플랫폼을 잇는 방공망을 바깥부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["화물선 부두", "등대 방파제", "해상 플랫폼"], n: 4 },
        { k: "emblem", where: "rim", zone: ["화물선 부두"], n: 1, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.2 },
        { k: "smoke", where: "rim", zone: ["정유 단지", "저장 탱크·파이프 랙"], n: 3, h: 130, r: 9, dark: true },
      ],
    },
    8: {
      name: "불바다의 화물선 부두", tod: "inferno", env: { sky: { horizon: 0xe05a20 }, fog: { color: 0x4a2010 } }, weather: { kind: "embers", density: 1, dir: 20 }, start: "화물선 부두",
      brief: "새어 나온 기름에 불이 붙어 항만이 불바다다. 화물선 부두에서 마지막 출격이다. 바다 요새의 최종 병기를 막아라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11, dark: true },
        { k: "fire", where: "rim", zone: ["정유 단지", "저장 탱크·파이프 랙", "대형 창고", "등대 방파제"], n: 6, s: 1.3 },
        { k: "slab", where: "scatter", n: 2, len: 16, wid: 8, tilt: 16, r0: 10 },
      ],
    },
  },
};
