// 기계제국 수도 · 돌파 작전 8단계 변형 (기본맵: 붉은 황혼의 기계 수도). 요새는 늘 북동쪽 맵 밖(포탑 진지 너머)
//  1 잿빛 낮 남쪽 열병 광장 잠입 → 2 스모그 낀 정오 서쪽 부화장 우회 → 3 붉은 황혼 모노리스 숲 교전 → 4 재가 내리는 불타는 공장 지대
//  → 5 근위대가 성벽을 두른 수도의 밤 → 6 냉각수 폭풍 속 봉쇄된 첨탑가 → 7 핏빛 밤의 근위 요새 공성 → 8 일식 아래 깨어나는 최종 병기
const IRON = { conc: 0x4a3e3e, wall: 0x2a2226, wallTop: 0x1a1416, metal: 0x2a2a30, sand: 0x5a4a40, olive: 0x3a3430, enemy: 0x7a0a10, enemyGlow: 0xff3020, emblem: 0xff5030, accent: 0xff7a2a, rubble: [0x3a3030, 0x4a3a38, 0x2a2424, 0x5a4a44], beam: 0xffc8a8, wreck: 0x2a2422 };

export default {
  K: IRON,
  ops: {
    1: {
      name: "잿빛 낮 · 열병 광장 잠입", tod: "overcast", env: { sunColor: 0xffd8b8, horizonGlow: 0x2a1208, fog: { color: 0x6a5048, near: 260, far: 1300 }, cloudLit: 0xd8b8a8 }, weather: { kind: "ash", density: 0.3 },
      start: "열병 광장",
      brief: "수도 남쪽 열병 광장, 출정식이 끝난 틈을 노린다. 하늘은 잿빛이다. 근위대가 눈치채기 전에 안으로 파고들어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["첨탑 광장", "컨베이어 다리", "적층 공장"], n: 5, h: 14 },
        { k: "depot", where: "rim", zone: ["적층 공장", "조립동"], n: 2 },
        { k: "barricade", where: "rim", zone: ["컨베이어 다리"], n: 2 },
      ],
    },
    2: {
      name: "스모그 정오 · 부화장 우회", tod: "mist", env: { fog: { color: 0x5a4038 } }, weather: { kind: "ash", density: 0.5, dir: 0 }, start: "드론 부화장",
      brief: "공장 굴뚝 스모그가 수도를 덮었다. 서쪽 드론 부화장으로 우회해 감시망 밖에서 보급선을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["적층 공장", "검은 모노리스 숲", "냉각 운하"], n: 3, light: false },
        { k: "depot", where: "rim", zone: ["조차장", "적층 공장", "용광로 구덩이"], n: 3 },
        { k: "barricade", where: "rim", zone: ["적층 공장", "첨탑 광장"], n: 3 },
        { k: "smoke", where: "scatter", n: 3, h: 120, r: 9, dark: 0.7 },
      ],
    },
    3: {
      name: "붉은 황혼의 모노리스", tod: "base", weather: null, start: "검은 모노리스 숲",
      brief: "수도의 황혼이 핏빛으로 짙어진다. 검은 모노리스 숲에서 출발한다. 연산 노드를 지키는 근위대와 정면으로 붙어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["적층 공장", "첨탑 광장", "냉각 운하"], n: 4 },
        { k: "smoke", where: "front", n: 4, h: 100 },
        { k: "barbed", where: "rim", zone: ["첨탑 광장", "용광로 구덩이"], n: 3 },
        { k: "flak", where: "rim", zone: ["포탑 진지", "조립동"], n: 2 },
      ],
    },
    4: {
      name: "재가 내리는 공장 지대", tod: "dusk", env: { sky: { horizon: 0xd8602a }, fog: { color: 0x5a2a18 } }, weather: { kind: "ash", density: 0.9, dir: 240 }, start: "적층 공장",
      brief: "공장 지대가 불탄다. 하늘에서 재가 쏟아진다. 적층 공장에서 출발해 용광로와 조립동을 차례로 무너뜨려라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["용광로 구덩이", "조립동", "적층 공장", "케이블 숲"], n: 5 },
        { k: "rubble", where: "scatter", n: 7 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "smoke", where: "front", n: 4, h: 120, r: 9 },
        { k: "crater", where: "front", n: 5, r: 6 },
        { k: "hedgehogs", where: "rim", zone: ["조립동", "케이블 숲"], n: 3 },
      ],
    },
    5: {
      name: "근위대 성벽의 밤", tod: "night", env: { horizonGlow: 0x3a0a08, sky: { horizon: 0x3a1410 }, fog: { color: 0x1c0c0c } }, weather: { kind: "ash", density: 0.6, dir: 90 }, start: "컨베이어 다리",
      brief: "밤이다. 근위대가 첨탑 둘레 구역마다 성벽을 둘렀다. 컨베이어 다리에서 출발해 성문 틈으로 파고든다.",
      overlay: [
        { k: "wall", zone: ["조립동", "케이블 숲", "포탑 진지"], h: 8, gap: 14 },
        { k: "tower", where: "rim", zone: ["조립동", "포탑 진지", "케이블 숲", "냉각 운하"], n: 5 },
        { k: "banner", where: "rim", zone: ["첨탑 광장", "조립동", "포탑 진지"], n: 6, h: 16 },
        { k: "flak", where: "rim", zone: ["포탑 진지", "조차장"], n: 3 },
        { k: "emblem", where: "rim", zone: ["첨탑 광장"], n: 1, s: 14 },
      ],
    },
    6: {
      name: "냉각수 폭풍", tod: "storm", env: { horizonGlow: 0x2a0a10, fog: { color: 0x181418 } }, weather: { kind: "storm", density: 1, dir: 300, color: 0xc8b0b0, lightningK: 0.35 }, start: "첨탑 광장",
      brief: "냉각탑이 터져 뜨거운 비가 쏟아진다. 첨탑 광장에서 출발해 봉쇄된 북동 구역까지 탐조등과 철조망을 뚫어라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["조립동", "포탑 진지", "케이블 숲", "조차장"], n: 5 },
        { k: "bunker", where: "rim", zone: ["포탑 진지", "조차장", "케이블 숲"], n: 3 },
        { k: "barbed", where: "lane", n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "flood", where: "scatter", n: 6, sx: 20, sz: 14, r0: 11, c: 0x2a3036 },
      ],
    },
    7: {
      name: "핏빛 밤 · 근위 요새 공성", tod: "siege", env: { horizonGlow: 0x8a1808 }, weather: { kind: "ash", density: 0.6, dir: 45 }, start: "용광로 구덩이",
      brief: "근위 요새가 하늘을 붉게 물들인다. 용광로 구덩이에서 출발한다. 방공 포대, 실드 발생기, 요새 핵심 순으로 부숴라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["포탑 진지", "조립동", "케이블 숲"], n: 4 },
        { k: "emblem", where: "fort", n: 2, s: 16 },
        { k: "banner", where: "front", n: 4, h: 18 },
      ],
    },
    8: {
      name: "일식 아래의 최종 병기", tod: "inferno", env: { sky: { top: 0x0a0208, horizon: 0x8a1420, bottom: 0x14040a }, sunColor: 0xff5050, horizonGlow: 0x6a0a20, fog: { color: 0x2a0a10, near: 220, far: 1000 }, cloudLit: 0xff4a5a }, weather: { kind: "embers", density: 1, dir: 45 },
      start: "케이블 숲",
      brief: "해가 가려졌다. 수도의 심장이 최종 병기를 깨운다. 케이블 숲에서 마지막 출격이다. 모든 화력을 요새로.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11 },
        { k: "fire", where: "rim", zone: ["조차장", "포탑 진지", "냉각 운하", "열병 광장"], n: 5, s: 1.3 },
        { k: "emblem", where: "front", n: 2, s: 18 },
      ],
    },
  },
};
