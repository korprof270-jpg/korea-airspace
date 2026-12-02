// 붉은 협곡 · 돌파 작전 8단계 변형 (기본맵: 맑은 낮의 붉은 협곡). 요새는 늘 북동쪽 맵 밖(메사 천문대 너머)
//  1 맑은 아침 남쪽 양수 발전소 정찰 → 2 모래바람 이는 서쪽 곁협곡 우회 → 3 노을 속 강 건너 교전 → 4 흐린 저녁 댐 공방
//  → 5 점령된 고원의 밤(성벽·탐조등) → 6 폭풍우·불어난 강의 협곡 → 7 붉은 밤의 광석 요새 공성 → 8 용광로처럼 타오르는 협곡 결전
const ROCK = { conc: 0xa08a6a, wall: 0x7a5a42, wallTop: 0x5a3e2c, sand: 0xc0a070, olive: 0x6a6a3e, enemy: 0x8a2416, enemyGlow: 0xff4a2a, emblem: 0xff5a2a, metal: 0x46403a, rubble: [0xa0604a, 0x8a5040, 0x6e4a3a, 0xb07a5a], wood: 0x6a4628 };

export default {
  K: ROCK,
  ops: {
    1: {
      name: "협곡 입구 정찰", tod: "base", weather: null, start: "상류 양수 발전소",
      brief: "남쪽 저수지 기슭, 양수 발전소에서 출발한다. 적 선발대가 광산과 돌다리 쪽에 막 자리를 잡았다. 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["광산", "돌다리", "풍력 단지"], n: 4 },
        { k: "depot", where: "rim", zone: ["광산", "풍력 단지"], n: 3 },
        { k: "barricade", where: "rim", zone: ["돌다리", "흔들다리"], n: 2 },
      ],
    },
    2: {
      name: "모래바람 · 곁협곡 우회", tod: "dawn", env: { fog: { near: 240, far: 1500 } }, weather: { kind: "sand", density: 0.55, dir: 10 }, start: "절벽 마을 곁협곡",
      brief: "아침 모래바람이 협곡을 훑는다. 서쪽 곁협곡 절벽 마을로 돌아 들어가 적 보급로를 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["후두 바위 정원", "풍력 단지", "폭포 골짜기"], n: 3, light: false },
        { k: "barbed", where: "rim", zone: ["돌다리", "폭포 골짜기", "호숫가 유적"], n: 3 },
        { k: "depot", where: "rim", zone: ["광산", "하류 호수", "후두 바위 정원"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 속 도하 교전", tod: "dusk", weather: null, start: "폭포 골짜기",
      brief: "해가 협곡 벽에 걸렸다. 강 양쪽에서 교전이 시작됐다. 폭포 골짜기에서 출발해 부서진 다리들을 건너라.",
      overlay: [
        { k: "crater", where: "scatter", n: 8, r: 6 },
        { k: "wreck", where: "lane", n: 6 },
        { k: "rubble", where: "rim", zone: ["돌다리", "흔들다리", "바늘귀 협곡"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["돌다리", "후두 바위 정원"], n: 3 },
        { k: "barricade", where: "rim", zone: ["후두 바위 정원", "바늘귀 협곡"], n: 4 },
      ],
    },
    4: {
      name: "흐린 저녁 · 댐 공방", tod: "overcast", env: { sunColor: 0xffb88a, horizonGlow: 0x3a1a10 }, weather: { kind: "sand", density: 0.8, dir: 200 }, start: "호숫가 유적",
      brief: "구름이 몰려온다. 적이 댐 수문을 노린다. 호숫가 유적에서 출발해 협곡을 따라 남쪽 댐까지 밀어붙여라.",
      overlay: [
        { k: "flak", where: "rim", zone: ["후두 바위 정원", "댐·저수지", "광산"], n: 4 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "fire", where: "rim", zone: ["광산", "풍력 단지"], n: 3 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "hedgehogs", where: "rim", zone: ["댐·저수지", "돌다리"], n: 3 },
        { k: "smoke", where: "scatter", n: 3, h: 90 },
      ],
    },
    5: {
      name: "점령된 고원의 밤", tod: "night", env: { fog: { color: 0x1a1620 } }, weather: { kind: "sand", density: 0.6, dir: 120, color: 0xb08a68 }, start: "흔들다리",
      brief: "동쪽 고원이 적 손에 넘어갔다. 바위 기둥 사이에 성벽과 감시탑이 섰다. 흔들다리에서 출발해 탐조등 아래를 낮게 넘어라.",
      overlay: [
        { k: "wall", zone: ["후두 바위 정원", "풍력 단지"], h: 6, gap: 14 },
        { k: "tower", where: "rim", zone: ["후두 바위 정원", "풍력 단지", "광산", "메사 전파 천문대"], n: 5 },
        { k: "bunker", where: "rim", zone: ["바늘귀 협곡", "광산"], n: 3 },
        { k: "flak", where: "rim", zone: ["풍력 단지", "광산"], n: 3 },
        { k: "banner", where: "rim", zone: ["후두 바위 정원", "풍력 단지", "광산"], n: 5 },
        { k: "emblem", where: "rim", zone: ["풍력 단지"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "폭풍우 · 불어난 강", tod: "storm", weather: { kind: "storm", density: 1, dir: 250, lightningK: 0.4 }, water: { dy: 1.2 }, start: "돌다리",
      brief: "폭풍우에 댐이 넘친다. 강물이 불어 협곡 바닥이 잠겼다. 돌다리에서 출발해 물 위를 낮게 날지 마라. 고원 진지를 뚫어라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["후두 바위 정원", "광산", "풍력 단지", "댐·저수지"], n: 4 },
        { k: "bunker", where: "rim", zone: ["광산", "풍력 단지", "댐·저수지"], n: 3 },
        { k: "barbed", where: "rim", zone: ["광산", "후두 바위 정원", "풍력 단지"], n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "광석 요새 공성", tod: "siege", weather: { kind: "ash", density: 0.5, dir: 300 }, start: "바늘귀 협곡",
      brief: "북동쪽 메사 너머 광석 요새가 불을 밝혔다. 바늘귀 협곡에서 출발한다. 방공 진지 → 실드 → 핵심 순서다.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["메사 전파 천문대", "후두 바위 정원"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "타오르는 협곡", tod: "inferno", weather: { kind: "embers", density: 1, dir: 300 }, start: "후두 바위 정원",
      brief: "적이 조립한 최종 병기가 협곡을 불태운다. 후두 바위 정원에서 마지막 출격. 요새를 부수고 병기를 멈춰라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11 },
        { k: "fire", where: "rim", zone: ["광산", "풍력 단지", "메사 전파 천문대", "돌다리"], n: 5, s: 1.3 },
      ],
    },
  },
};
