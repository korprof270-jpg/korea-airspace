// 붉은 협곡 전초기지 · 돌파 작전 8단계 변형 (기본맵: 저녁 햇살의 붉은 사암 협곡). 요새는 늘 북동쪽 맵 밖(감시 뷰트·수문 댐 너머)
//  기계제국 에이아의 "봉쇄선"을 남쪽 청음 초소부터 동쪽 수문 댐까지 끊어 내는 이야기
//  1 한낮의 청음 초소 정찰 → 2 모래바람 이는 호송대 무덤 회수 → 3 노을 속 무너진 서쪽 봉쇄 다리 → 4 불타는 시추 메사
//  → 5 성벽과 탐조등이 선 봉쇄선의 밤 → 6 모래폭풍 속 동쪽 봉쇄 다리 → 7 핏빛 밤의 삭도 너머 요새 공성 → 8 협곡이 불타는 최종 결전
//  구역 이름은 strikezones.js 의 outpost 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const SANDROCK = { conc: 0xa08068, wall: 0x6a4434, wallTop: 0x4a2e24, metal: 0x3e3634, sand: 0xc49a68, olive: 0x6a6040, enemy: 0x8a1a12, enemyGlow: 0xff4020, emblem: 0xff5428, accent: 0xff8a3a, wreck: 0x3a302a, rubble: [0xa8604a, 0x8a4c3a, 0x6e4232, 0xb87a58], wood: 0x6a4628, beam: 0xffd8b0 };

export default {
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
