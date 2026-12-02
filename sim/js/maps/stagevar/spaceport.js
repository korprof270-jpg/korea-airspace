// 제국 궤도 발사기지 · 돌파 작전 8단계 변형 (기본맵: 바다 위 금빛 늦은 오후). 요새는 늘 동쪽 맵 밖(수리 독 섬 너머 바다)
//  1 금빛 오후 남서 곶 절벽 포대 기습 → 2 새벽 해무 속 부스터 회수장 → 3 노을 해변 상륙 → 4 비 내리는 불타는 함대 항만
//  → 5 성벽 두른 밤의 발사 단지 → 6 폭풍 해일에 잠기는 부두 → 7 붉은 밤의 해상 요새 공성 → 8 불타는 하늘 · 마지막 발사
//  구역 이름은 strikezones.js 의 spaceport 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const PORT = {
  conc: 0xb8b4aa, wall: 0x5a5e66, wallTop: 0x3a3e46, metal: 0x4a4e58, sand: 0xd8c8a0, olive: 0x6a6a50, enemy: 0x8a1420, enemyGlow: 0xff3a3a, emblem: 0xff4a3a,
  water: 0x2a6a80, rubble: [0xb0aaa0, 0x8a8680, 0x6a6864, 0xc8b898], beam: 0xfff0d8,
};

export default {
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
