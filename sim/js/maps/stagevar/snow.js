// 설국 산장 · 돌파 작전 8단계 변형 (기본맵: 맑게 갠 겨울 낮의 알프스 마을). 요새는 늘 북서쪽 빙원 맵 밖(빙하 크레바스·연구 기지 너머)
//  1 맑은 낮 동쪽 바이애슬론 경기장 정찰 → 2 흐린 아침 눈발 속 산악 철도역 → 3 노을 진 알프스 마을 탈환전 → 4 눈 내리는 저녁 곤돌라 하부역
//  → 5 밤의 얼어붙은 호수 비행장(성벽·탐조등) → 6 눈보라 속 트레슬 다리·슬로프 → 7 붉은 밤 빙원 요새 공성 → 8 오로라 아래 눈보라 결전
//  구역 이름은 strikezones.js 의 snow 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const FROST = { conc: 0xb8c0c8, wall: 0x5a626e, wallTop: 0xe8eef4, metal: 0x3e4650, sand: 0xc8c4b4, olive: 0x5a6450, enemy: 0x7a1a26, enemyGlow: 0xff4a4a, emblem: 0xff5a4a, ice: 0xd8f0fc, wood: 0x6a4630, rubble: [0xc8d0d8, 0x8a929c, 0x6e7680, 0xa8b0b8] };

export default {
  K: FROST,
  ops: {
    1: {
      name: "설원 경기장 정찰", tod: "base", weather: null, start: "바이애슬론 경기장",
      brief: "눈부신 겨울 한낮, 동쪽 바이애슬론 경기장에서 출발한다. 적 선발대가 마을과 곤돌라에 막 깃발을 꽂았다. 조용히 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["알프스 마을", "곤돌라 하부역", "얼어붙은 호수"], n: 4 },
        { k: "depot", where: "rim", zone: ["곤돌라 하부역", "산악 철도역"], n: 2 },
        { k: "barricade", where: "rim", zone: ["알프스 마을", "트레슬 다리"], n: 3 },
      ],
    },
    2: {
      name: "눈발 속 산악 철도역", tod: "overcast", weather: { kind: "snow", density: 0.6, dir: 230 }, start: "산악 철도역",
      brief: "하늘이 낮게 내려앉고 눈발이 날린다. 남쪽 산악 철도역에서 출발한다. 제설 열차로 들어오는 적 증원을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["알프스 마을", "얼어붙은 호수", "곤돌라 하부역"], n: 3, light: false },
        { k: "barricade", where: "rim", zone: ["알프스 마을", "곤돌라 하부역", "얼어붙은 호수"], n: 4 },
        { k: "depot", where: "rim", zone: ["얼어붙은 호수", "알프스 마을", "스키 슬로프"], n: 3 },
        { k: "barbed", where: "rim", zone: ["알프스 마을"], n: 2 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 진 마을 탈환전", tod: "dusk", env: { fog: { color: 0xd8a8a0 } }, weather: null, start: "알프스 마을",
      brief: "해가 산마루에 걸렸다. 알프스 마을 교회에 주민이 갇혀 있다. 마을에서 출발해 무너진 거리를 지나 곤돌라 쪽으로 밀어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["알프스 마을", "곤돌라 하부역", "산악 철도역"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["알프스 마을", "곤돌라 하부역"], n: 3 },
        { k: "barricade", where: "rim", zone: ["스키 슬로프", "얼어붙은 호수", "트레슬 다리"], n: 4 },
      ],
    },
    4: {
      name: "눈 내리는 저녁 · 곤돌라 공방", tod: "dusk", env: { sky: { horizon: 0xe0907a }, cloud: 0.8 }, weather: { kind: "snow", density: 0.9, dir: 250 }, start: "곤돌라 하부역",
      brief: "저녁 눈이 굵어진다. 적이 곤돌라로 산 위에 병력을 올린다. 곤돌라 하부역에서 출발해 슬로프와 점프대 진지를 부숴라.",
      overlay: [
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "fire", where: "rim", zone: ["스키 슬로프", "곤돌라 하부역", "트레슬 다리"], n: 4 },
        { k: "smoke", where: "front", n: 4, h: 100, r: 8 },
        { k: "barbed", where: "rim", zone: ["스키 슬로프", "스키 점프대", "얼어붙은 호수"], n: 4 },
        { k: "flak", where: "rim", zone: ["스키 점프대", "스키 슬로프"], n: 2 },
      ],
    },
    5: {
      name: "얼어붙은 호수 비행장의 밤", tod: "night", env: { fog: { color: 0x182034 } }, weather: { kind: "snow", density: 0.8, dir: 200 }, start: "얼어붙은 호수",
      brief: "밤이다. 적이 얼어붙은 호수에 수송기 착륙장을 닦고 둘레 구역에 성벽을 쳤다. 호숫가에서 출발해 탐조등을 피해 파고든다.",
      overlay: [
        { k: "wall", zone: ["스키 점프대", "통나무 캠프"], h: 7, gap: 14 },
        { k: "ice", where: "near", near: [-105, 172], rad: 95, min: 40, n: 4 },
        { k: "tower", where: "rim", zone: ["얼어붙은 호수", "스키 점프대", "통나무 캠프", "스키 슬로프"], n: 5 },
        { k: "flak", where: "rim", zone: ["얼어붙은 호수", "통나무 캠프", "스키 슬로프"], n: 3 },
        { k: "banner", where: "rim", zone: ["스키 점프대", "통나무 캠프", "얼어붙은 호수"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["얼어붙은 호수"], n: 1, s: 11 },
      ],
    },
    6: {
      name: "눈보라 속 트레슬 다리", tod: "storm", env: { fog: { color: 0x3a4250, near: 140, far: 680 }, cloudLit: 0x8a94a8 }, weather: { kind: "blizzard", density: 1, dir: 300, wind: 12 }, start: "스키 슬로프",
      brief: "눈보라가 골짜기를 삼켰다. 적 보급 열차가 트레슬 다리를 건넌다. 슬로프 산장에서 출발해 무너진 다리와 벙커를 뚫고 산마루로 올라라.",
      overlay: [
        { k: "slab", where: "near", near: [151, -82], rad: 70, min: 32, n: 2, len: 18, wid: 7, tilt: 16, r0: 10 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["트레슬 다리", "정상 천문대", "스키 점프대", "상류 댐"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["정상 천문대", "스키 점프대", "빙하 크레바스"], n: 4 },
        { k: "bunker", where: "rim", zone: ["정상 천문대", "빙하 크레바스", "트레슬 다리"], n: 3 },
        { k: "ice", where: "scatter", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "빙원 요새 공성", tod: "siege", env: { fog: { color: 0x2a1a22 } }, weather: { kind: "snow", density: 0.8, dir: 320 }, start: "통나무 캠프",
      brief: "북서쪽 빙원 요새가 붉게 달아올랐다. 통나무 캠프에서 출발한다. 크레바스와 연구 기지를 두른 방공 진지를 바깥부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["빙하 크레바스", "빙하 연구 기지", "정상 천문대"], n: 4 },
        { k: "emblem", where: "rim", zone: ["빙하 크레바스", "빙하 연구 기지"], n: 2, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.1 },
        { k: "ice", where: "near", near: [-145, -80], rad: 90, min: 40, n: 3 },
      ],
    },
    8: {
      name: "오로라 아래 눈보라 결전", tod: "storm",
      env: { sky: { top: 0x04101a, horizon: 0x1a5a4a, bottom: 0x060a12 }, horizonGlow: 0x1a6a4a, cloudLit: 0x4aa880, cloudDark: 0x0a1a20, fog: { color: 0x1a2a32, near: 150, far: 720 }, hemiSky: 0x5a8aa0 },
      weather: { kind: "blizzard", density: 1.2, dir: 320, wind: 13 }, start: "빙하 크레바스",
      brief: "초록 오로라가 눈보라 위로 너울진다. 빙하 크레바스에서 마지막 출격이다. 얼음 요새 깊은 곳의 최종 병기를 막아라.",
      auto: 5,
      overlay: [
        { k: "fire", where: "rim", zone: ["정상 천문대", "빙하 연구 기지", "스키 점프대", "통나무 캠프"], n: 5, s: 1.2 },
        { k: "smoke", where: "scatter", n: 3, h: 140, r: 10 },
        { k: "ice", where: "scatter", n: 4 },
        { k: "slab", where: "scatter", n: 2, len: 16, wid: 8, tilt: 16, r0: 10 },
      ],
    },
  },
};
