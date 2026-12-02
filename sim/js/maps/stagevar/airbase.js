// 비행기지 · 돌파 작전 8단계 변형 (기본맵: 늦은 오후 황금빛 공군 기지). 요새는 늘 동쪽 맵 밖(유류고·탄약고 너머)
//  적 강하 부대가 휴마 연합 비행단의 본거지를 빼앗았다 — 서쪽 비상대기 구역부터 동쪽 유류고까지 기지를 되찾는 이야기
//  1 황금빛 오후 비상대기 구역 탈환 → 2 새벽 안개 속 시운전장 잠입 → 3 노을 진 퇴역기 묘지 교전 → 4 불타는 계류장과 격납고
//  → 5 성벽으로 막힌 점령 활주로의 밤 → 6 폭풍우 속 헬기장·물에 잠긴 유도로 → 7 관제탑 요새 공성 → 8 불타는 유류고 위 최종 결전
//  구역 이름은 strikezones.js 의 airbase 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const BASE = { conc: 0x9a968c, wall: 0x585c64, wallTop: 0x3a3d44, metal: 0x444a54, sand: 0xb8a070, olive: 0x5a6440, enemy: 0x8a1a22, enemyGlow: 0xff3a30, emblem: 0xff4a36, accent: 0xe0a830, beam: 0xffe8c8, wreck: 0x3e3a36, rubble: [0x9a958c, 0x7a766e, 0x5e5a56, 0xa89a84] };

export default {
  K: BASE,
  ops: {
    1: {
      name: "황금빛 오후 · 비상대기 구역 탈환", tod: "base", weather: null, start: "비상대기 구역",
      brief: "서쪽 비상대기 구역 강화 격납고에서 출발한다. 적 강하선이 방공 언덕과 관제탑 쪽에 막 깃발을 꽂았다. 기지를 되찾는다.",
      overlay: [
        { k: "banner", where: "rim", zone: ["방공 언덕", "관제탑·작전본부", "유류고"], n: 4 },
        { k: "depot", where: "rim", zone: ["방공 언덕", "탄약고"], n: 2 },
        { k: "barricade", where: "rim", zone: ["관제탑·작전본부", "회전 감시 레이더"], n: 3 },
      ],
    },
    2: {
      name: "새벽 안개 · 시운전장 잠입", tod: "dawn", env: { fog: { near: 220, far: 1200 } }, weather: { kind: "mist", density: 0.6 }, start: "엔진 시운전장",
      brief: "논에서 피어오른 새벽 안개가 활주로를 덮었다. 엔진 시운전장 배기벽 뒤로 들어가 퇴역기 보관소 매복조를 걷어 내라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["퇴역기 보관소", "연병장", "방공 언덕"], n: 3, light: false },
        { k: "depot", where: "rim", zone: ["연병장", "헬기장·급수탑", "탄약고"], n: 3 },
        { k: "barricade", where: "rim", zone: ["계류장", "제4 격납고", "연병장"], n: 4 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 진 퇴역기 묘지", tod: "dusk", weather: null, start: "퇴역기 보관소",
      brief: "해가 서쪽 소나무 능선에 걸렸다. 퇴역기 보관소에서 출발해 활주로 쪽 교전선으로 밀고 들어간다. 부서진 기체 사이 매복을 조심하라.",
      overlay: [
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "scatter", n: 6, r: 6 },
        { k: "rubble", where: "rim", zone: ["활주로 09/27", "계류장", "담장 밖 마을"], n: 4 },
        { k: "smoke", where: "front", n: 3, h: 90 },
        { k: "barbed", where: "rim", zone: ["활주로 09/27", "제4 격납고"], n: 3 },
        { k: "flak", where: "rim", zone: ["헬기장·급수탑", "방공 언덕"], n: 2 },
      ],
    },
    4: {
      name: "불타는 계류장", tod: "dusk", env: { sky: { horizon: 0xe8703a }, fog: { color: 0x8a5a44 } }, weather: { kind: "ash", density: 0.5, dir: 100 }, start: "계류장",
      brief: "계류장의 수송기와 격납고가 불탄다. 연기를 뚫고 제4 격납고를 지켜라. 은빛 편대의 집을 적에게 넘길 수 없다.",
      overlay: [
        { k: "fire", where: "rim", zone: ["계류장", "제4 격납고", "활주로 09/27", "연병장"], n: 5 },
        { k: "smoke", where: "scatter", n: 4, h: 120, r: 9 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "hedgehogs", where: "rim", zone: ["관제탑·작전본부", "헬기장·급수탑"], n: 3 },
      ],
    },
    5: {
      name: "점령된 활주로의 밤", tod: "night", env: { fog: { color: 0x141a28 } }, weather: { kind: "rain", density: 0.6, dir: 80 }, start: "활주로 09/27",
      brief: "밤이다. 적이 관제탑과 유류고 둘레를 성벽으로 막고 활주로를 탐조등으로 훑는다. 활주로에서 출발해 성문 틈으로 파고들어라.",
      overlay: [
        { k: "wall", zone: ["관제탑·작전본부", "유류고", "회전 감시 레이더"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["관제탑·작전본부", "유류고", "헬기장·급수탑", "탄약고"], n: 5 },
        { k: "flak", where: "rim", zone: ["방공 언덕", "탄약고", "담장 밖 마을"], n: 3 },
        { k: "banner", where: "rim", zone: ["관제탑·작전본부", "유류고", "회전 감시 레이더"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["활주로 09/27"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "폭풍우 속 헬기장", tod: "storm", weather: { kind: "storm", density: 1.1, dir: 110, lightningK: 0.35 }, start: "헬기장·급수탑",
      brief: "폭풍우가 기지를 때린다. 유도로가 물에 잠겼다. 헬기장에서 출발해 철조망과 벙커로 봉쇄된 레이더와 탄약고를 뚫어라.",
      overlay: [
        { k: "flood", where: "scatter", n: 8, sx: 24, sz: 14, r0: 12, c: 0x1c2a36 },
        { k: "searchlight", where: "rim", zone: ["회전 감시 레이더", "탄약고", "유류고"], n: 4 },
        { k: "bunker", where: "rim", zone: ["회전 감시 레이더", "탄약고", "관제탑·작전본부"], n: 3 },
        { k: "barbed", where: "rim", zone: ["탄약고", "담장 밖 마을", "유류고"], n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "관제탑 요새 공성", tod: "siege", weather: { kind: "rain", density: 0.4, dir: 60 }, start: "관제탑·작전본부",
      brief: "관제탑을 되찾았다. 동쪽 너머 적 요새가 기지 하늘을 붉게 물들인다. 방공 진지와 탐조등을 외곽부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["유류고", "탄약고", "회전 감시 레이더"], n: 4 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
        { k: "fire", where: "front", n: 3, s: 1.1 },
      ],
    },
    8: {
      name: "불타는 유류고 · 최종 결전", tod: "inferno", env: { fog: { color: 0x4a2010 } }, weather: { kind: "embers", density: 1, dir: 280 }, start: "회전 감시 레이더",
      brief: "적이 유류고에 불을 질렀다. 기지 하늘이 불길로 물든다. 레이더 언덕에서 마지막 출격이다. 요새의 최종 병기를 떨어뜨려라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "near", near: [215, -5], rad: 80, min: 30, n: 3, h: 170, r: 12 },
        { k: "fire", where: "rim", zone: ["유류고", "탄약고", "담장 밖 마을", "관제탑·작전본부"], n: 5, s: 1.3 },
        { k: "slab", where: "scatter", n: 2, len: 16, wid: 8, tilt: 14, r0: 10 },
      ],
    },
  },
};
