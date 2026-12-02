// 네온 시티 · 돌파 작전 8단계 변형 (기본맵: 네온 밤의 도심). 요새는 늘 북동쪽 맵 밖(공사장·강나루 너머)
//  1 조용한 밤 남쪽 운동장 기습 → 2 흐린 새벽 상류 수문 우회 → 3 정전된 폭우 속 야시장 → 4 노을 아래 불타는 북서 단지
//  → 5 성벽으로 막힌 점령 구역 → 6 폭풍우 속 봉쇄된 강변 → 7 붉은 하늘 아래 첨탑 요새 공성 → 8 불타는 스카이라인 결전
//  구역 이름은 strikezones.js 의 city 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const NEON = { enemy: 0x5a1438, enemyGlow: 0xff2a6a, emblem: 0xff3a7a, wall: 0x353a48, wallTop: 0x22252e, metal: 0x2e323c, conc: 0x7a7c84, accent: 0xff3ad0, beam: 0xd8e4ff };

export default {
  K: NEON,
  ops: {
    1: {
      name: "조용한 밤의 기습", tod: "base", weather: null, start: "종합운동장",
      brief: "도시가 잠든 사이 남쪽 종합운동장에서 출발한다. 적은 아직 북쪽 돔 일대에 깃발만 꽂아 두었다. 조용히, 빠르게.",
      overlay: [
        { k: "banner", where: "rim", zone: ["북쪽 돔", "공사장", "하늘역"], n: 4 },
        { k: "depot", where: "rim", zone: ["공사장", "강나루 부두"], n: 2 },
        { k: "barricade", where: "rim", zone: ["북쪽 돔", "하늘탑 금융가"], n: 3 },
      ],
    },
    2: {
      name: "흐린 새벽 · 수문 우회", tod: "dawn", env: { fog: { near: 200, far: 1100 }, windowGlow: 0.4 }, weather: { kind: "mist", density: 0.6 }, start: "상류 수문",
      brief: "새벽 안개가 강을 덮었다. 서쪽 상류 수문으로 우회해 적 보급선을 끊는다. 안개가 걷히기 전에 움직여라.",
      overlay: [
        { k: "depot", where: "rim", zone: ["성문·야시장", "아파트 단지", "공사장"], n: 3 },
        { k: "barricade", where: "rim", zone: ["하늘역", "아파트 단지", "천변"], n: 4 },
        { k: "tower", where: "rim", zone: ["공사장", "북쪽 돔"], n: 2, light: false },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "정전된 폭우", tod: "storm", env: { windowGlow: 0.25, glow: 1.25, hemi: 0.95, fog: { color: 0x141826, near: 140, far: 700 } }, weather: { kind: "rain", density: 1.1, dir: 60 }, start: "성문·야시장",
      brief: "적이 변전소를 끊어 도시가 꺼졌다. 폭우 속 야시장 골목에서 출발한다. 네온이 죽었으니 적 표식을 놓치지 마라.",
      overlay: [
        { k: "wreck", where: "lane", n: 5 },
        { k: "barricade", where: "rim", zone: ["천변", "달빛 공원", "하늘탑 금융가", "하늘역"], n: 6 },
        { k: "flood", where: "scatter", n: 6, sx: 18, sz: 12, r0: 10, c: 0x1a2a3a },
        { k: "crater", where: "scatter", n: 4, r: 5 },
        { k: "smoke", where: "front", n: 3, h: 70 },
      ],
    },
    4: {
      name: "노을 아래 불타는 단지", tod: "dusk", env: { windowGlow: 0.5 }, weather: { kind: "ash", density: 0.45 }, start: "아파트 단지",
      brief: "해가 진다. 북서 아파트 단지부터 전선이 맞닿았다. 무너진 거리와 불길을 따라 금융가로 밀고 들어가라.",
      overlay: [
        { k: "rubble", where: "scatter", n: 8, r: 9 },
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "wreck", where: "lane", n: 6 },
        { k: "fire", where: "rim", zone: ["하늘탑 금융가", "하늘역", "공사장", "대관람차·공연장"], n: 5 },
        { k: "smoke", where: "front", n: 4, h: 100, r: 8 },
        { k: "barbed", where: "rim", zone: ["하늘탑 금융가", "북쪽 돔", "공사장"], n: 4 },
        { k: "flak", where: "rim", zone: ["공사장", "북쪽 돔"], n: 2 },
      ],
    },
    5: {
      name: "성벽 구역", tod: "night", env: { windowGlow: 0.7 }, weather: { kind: "rain", density: 0.7, dir: 20 }, start: "달빛 공원",
      brief: "적이 북쪽 구역들을 성벽으로 둘러쳤다. 달빛 공원에서 출발해 성벽 문으로 파고든다. 감시탑 탐조등을 피해라.",
      overlay: [
        { k: "wall", zone: ["하늘역", "북쪽 돔", "공사장"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["하늘역", "북쪽 돔", "공사장", "방송탑 광장"], n: 5 },
        { k: "flak", where: "rim", zone: ["하늘탑 금융가", "공사장", "강나루 부두"], n: 3 },
        { k: "banner", where: "rim", zone: ["하늘역", "북쪽 돔", "공사장"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["북쪽 돔", "하늘역"], n: 2, s: 10 },
      ],
    },
    6: {
      name: "폭풍우 속 봉쇄된 강변", tod: "storm", env: { windowGlow: 0.45, glow: 1.5 }, weather: { kind: "storm", density: 1.1, dir: 75, lightningK: 0.35 }, start: "하늘탑 금융가",
      brief: "폭풍우가 몰아친다. 적이 강변과 부두를 철조망과 방벽으로 봉쇄했다. 금융가에서 동쪽 강나루까지 뚫어라.",
      overlay: [
        { k: "wall", zone: ["강나루 부두", "대관람차·공연장"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["천변", "강나루 부두", "대관람차·공연장", "달빛 공원"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["강나루 부두", "공사장", "대관람차·공연장"], n: 4 },
        { k: "bunker", where: "rim", zone: ["강나루 부두", "공사장"], n: 3 },
        { k: "flood", where: "scatter", n: 8, sx: 22, sz: 14, r0: 12, c: 0x18283a },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "첨탑 요새 공성", tod: "siege", env: { windowGlow: 0.6 }, weather: { kind: "rain", density: 0.5, dir: 40 }, start: "천변",
      brief: "북동쪽 요새 첨탑이 붉게 달아올랐다. 천변에서 출발한다. 방공 진지와 탐조등이 겹겹이다. 외곽부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["공사장", "강나루 부두", "북쪽 돔"], n: 4 },
        { k: "emblem", where: "rim", zone: ["공사장", "강나루 부두"], n: 2, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.2 },
      ],
    },
    8: {
      name: "불타는 스카이라인", tod: "inferno", env: { windowGlow: 0.5, glow: 2.2 }, weather: { kind: "embers", density: 1 }, start: "하늘역",
      brief: "도시 전체가 불타고 있다. 하늘역에서 마지막 출격이다. 요새 깊숙이 깨어나는 최종 병기를 막아라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 150, r: 10 },
        { k: "fire", where: "rim", zone: ["하늘탑 금융가", "대관람차·공연장", "공사장", "방송탑 광장"], n: 5, s: 1.3 },
        { k: "slab", where: "scatter", n: 3, len: 16, wid: 8, tilt: 16, r0: 10 },
      ],
    },
  },
};
