// 포자 숲(에일 '어미별' 동쪽) · 돌파 작전 8단계 변형 (기본맵: 해 질 녘의 거대 버섯 숲). 요새는 늘 북서쪽 맵 밖(제국 채굴 진지·벌채지 너머)
//  1 맑은 노을 남동 노래 나무 마을 정찰 → 2 새벽 포자 안개 · 등불꽃 들판 → 3 붉은 해거름 어미나무 그루터기 교전 → 4 흐린 저녁 포자 폭포 독 물길
//  → 5 강하선이 내리는 솜포자 빈터의 밤 → 6 포자 폭풍 속 버섯 고리(성벽·탐조등) → 7 통나무 굴 너머 채굴 요새 공성 → 8 불타는 숲, 포자가 휘몰아치는 결전
const SPORE = { conc: 0x8a9a8a, wall: 0x3a4a3e, wallTop: 0x24302a, sand: 0x8a8a6a, olive: 0x4a5a3a, metal: 0x2e3638, enemy: 0x8a1a26, enemyGlow: 0xff4a3a, emblem: 0xff5a3a, accent: 0x8affc8, rubble: [0x6a5a4a, 0x5a4a3e, 0x7a6a58, 0x4a4a3a], beam: 0xd8ffe8, wood: 0x5a3e2a, wreck: 0x2a2a26 };

export default {
  K: SPORE,
  ops: {
    1: {
      name: "노래 나무 마을 정찰", tod: "base", env: { fog: { near: 280, far: 1300 } }, weather: { kind: "spores", density: 0.3, dir: 300 }, start: "노래 나무 마을",
      brief: "남동쪽 노래 나무 마을에서 출발한다. 제국 정찰대가 등불꽃 들판과 그루터기 둘레에 막 발을 들였다. 숲이 잠들기 전에 길을 열어라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["등불꽃 들판", "어미나무 그루터기", "포자 폭포"], n: 4 },
        { k: "depot", where: "rim", zone: ["등불꽃 들판", "어미나무 그루터기"], n: 3 },
        { k: "barricade", where: "rim", zone: ["등불꽃 들판"], n: 2 },
      ],
    },
    2: {
      name: "새벽 포자 안개 · 등불꽃 들판", tod: "dawn", env: { fog: { color: 0x7a9aa0, near: 200, far: 950 } }, weather: { kind: "spores", density: 0.7, dir: 320 }, start: "등불꽃 들판",
      brief: "새벽 포자 안개가 꽃등 들판에 낮게 깔렸다. 들판에서 출발해 안개를 타고 그루터기 쪽 적 보급선을 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["어미나무 그루터기", "거대 버섯 고리", "포자 폭포"], n: 3, light: false },
        { k: "barbed", where: "rim", zone: ["어미나무 그루터기", "빛 동굴 분지"], n: 3 },
        { k: "depot", where: "rim", zone: ["솜포자 빈터", "포자 폭포", "거대 버섯 고리"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "붉은 해거름 · 그루터기 교전", tod: "dusk", weather: { kind: "spores", density: 0.4, dir: 290 }, start: "어미나무 그루터기",
      brief: "해가 버섯 갓 너머로 진다. 어미나무 그루터기 속 포자 정제소를 두고 교전이 붙었다. 그루터기에서 출발해 버섯 고리 쪽 적 전열을 흔들어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["거대 버섯 고리", "솜포자 빈터", "포자 폭포"], n: 4, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["어미나무 그루터기", "등불꽃 들판"], n: 3 },
        { k: "barricade", where: "rim", zone: ["거대 버섯 고리", "솜포자 빈터"], n: 4 },
      ],
    },
    4: {
      name: "흐린 저녁 · 포자 폭포 독 물길", tod: "overcast", env: { sunColor: 0xffc0d0, horizonGlow: 0x2a3a3a, fog: { color: 0x4a6068 } }, weather: { kind: "rain", density: 0.6, dir: 250 }, start: "포자 폭포",
      brief: "흐린 하늘에서 가랑비가 내린다. 적이 폭포 물길로 포자 원액을 흘려보낸다. 포자 폭포에서 출발해 숲 가운데로 밀어붙여라.",
      overlay: [
        { k: "flak", where: "rim", zone: ["거대 버섯 고리", "솜포자 빈터", "통나무 굴"], n: 4 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "fire", where: "rim", zone: ["포자 폭포", "어미나무 그루터기"], n: 3 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "hedgehogs", where: "rim", zone: ["통나무 굴", "쓰러진 거대 버섯"], n: 3 },
        { k: "flood", where: "near", near: [108, -108], rad: 70, min: 34, n: 4, sx: 18, sz: 12, r0: 10, c: 0x3a8a6a },
      ],
    },
    5: {
      name: "강하선 내리는 빈터의 밤", tod: "night", env: { fog: { color: 0x0e1a22 }, sky: { horizon: 0x1a3a3a } }, weather: { kind: "spores", density: 0.8, dir: 260 }, start: "솜포자 빈터",
      brief: "밤이다. 하늘이 트인 빈터에 적 강하선이 줄지어 내린다. 솜포자 빈터에서 출발해 통나무 굴과 버섯 고리의 성벽을 탐조등 아래로 넘어라.",
      overlay: [
        { k: "wall", zone: ["통나무 굴", "쓰러진 거대 버섯"], h: 6, gap: 14 },
        { k: "tower", where: "rim", zone: ["거대 버섯 고리", "통나무 굴", "쓰러진 거대 버섯", "제국 채굴 진지"], n: 5 },
        { k: "bunker", where: "rim", zone: ["통나무 굴", "제국 채굴 진지"], n: 3 },
        { k: "flak", where: "rim", zone: ["쓰러진 거대 버섯", "제국 채굴 진지"], n: 3 },
        { k: "banner", where: "rim", zone: ["통나무 굴", "쓰러진 거대 버섯", "제국 채굴 진지"], n: 5 },
        { k: "emblem", where: "rim", zone: ["쓰러진 거대 버섯"], n: 1, s: 12 },
      ],
    },
    6: {
      name: "포자 폭풍 · 버섯 고리 봉쇄", tod: "storm", env: { fog: { color: 0x14262a, near: 150, far: 720 }, cloudLit: 0x4a7a6a }, weather: { kind: "spores", density: 1.6, dir: 230, wind: 4 }, start: "거대 버섯 고리",
      brief: "폭풍이 버섯 갓을 흔들어 포자가 눈보라처럼 휘몰아친다. 거대 버섯 고리에서 출발해 탐조등과 철조망을 뚫고 북서 채굴 지대로 들어가라.",
      overlay: [
        { k: "searchlight", where: "rim", zone: ["통나무 굴", "쓰러진 거대 버섯", "제국 채굴 진지", "솜포자 빈터"], n: 4 },
        { k: "bunker", where: "rim", zone: ["쓰러진 거대 버섯", "통나무 굴", "제국 채굴 진지"], n: 3 },
        { k: "barbed", where: "rim", zone: ["통나무 굴", "쓰러진 거대 버섯", "거대 버섯 고리"], n: 5 },
        { k: "hedgehogs", where: "lane", n: 4 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "채굴 요새 공성", tod: "siege", env: { horizonGlow: 0x5a2a1a }, weather: { kind: "ash", density: 0.5, dir: 135 }, start: "통나무 굴",
      brief: "북서쪽 벌채지 너머 제국 채굴 요새가 불을 밝혔다. 베어 낸 숲이 타는 재가 내린다. 통나무 굴에서 출발한다. 방공 진지, 실드, 핵심 순서다.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["제국 채굴 진지", "쓰러진 거대 버섯", "제국 벌채지"], n: 3 },
        { k: "fire", where: "front", n: 3 },
        { k: "emblem", where: "fort", n: 2, s: 14 },
      ],
    },
    8: {
      name: "타오르는 포자 숲", tod: "inferno", env: { sky: { top: 0x140818, horizon: 0xc0502a, bottom: 0x1a0a0a }, cloudLit: 0xff8a5a, fog: { color: 0x3a1a14, near: 210, far: 980 } },
      weather: { kind: "embers", density: 1, dir: 135 },
      start: "쓰러진 거대 버섯",
      brief: "제국의 최종 병기가 숲을 불태우며 포자를 거둬들인다. 쓰러진 거대 버섯에서 마지막 출격이다. 숲이 다 타기 전에 요새를 무너뜨려라.",
      auto: 5,
      overlay: [
        { k: "smoke", where: "scatter", n: 4, h: 160, r: 11 },
        { k: "fire", where: "rim", zone: ["제국 채굴 진지", "통나무 굴", "거대 버섯 고리", "제국 벌채지"], n: 5, s: 1.3 },
      ],
    },
  },
};
