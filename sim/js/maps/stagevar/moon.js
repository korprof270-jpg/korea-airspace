// 달 기지 · 돌파 작전 8단계 변형 (기본맵: 별 가득한 검은 하늘 아래 잿빛 기지). 요새는 늘 동쪽 맵 밖(릴 협곡·얼음 채굴 분지 너머)
//  우주 맵이라 시간대는 하늘을 건드리지 않고 햇빛·반구광 색만 바꾼다. 날씨는 낮은 중력에 느리게 뜨는 먼지와 잔해
//  1 한낮 서쪽 제2 착륙장 정찰 → 2 매스 드라이버 산마루 우회 → 3 낮은 해 아래 채굴 크레이터 교전 → 4 지구빛 저녁 온실 돔 공방
//  → 5 달 밤의 거주 구역(성벽·탐조등) → 6 먼지 폭풍 속 전파 관측 고원 → 7 붉게 물든 태양광 단지 요새 공성 → 8 잔해 비 내리는 로켓 발사대 결전
//  구역 이름은 strikezones.js 의 moon 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
const LUNA = { conc: 0x9a9a9e, wall: 0x50545c, wallTop: 0x34373e, metal: 0x3a3e46, sand: 0x8a8880, olive: 0x5a5e58, enemy: 0x7a1a2a, enemyGlow: 0xff3a4a, emblem: 0xff4a5a, accent: 0xe0b020, burnt: 0x2a2a2c, wreck: 0x3a3a3e, beam: 0xd8e4ff, rubble: [0x8a8a8e, 0x6e6e72, 0x5a5a5e, 0x9a9690] };

export default {
  K: LUNA,
  ops: {
    1: {
      name: "제2 착륙장 정찰", tod: "base", weather: null, start: "제2 착륙장",
      brief: "해가 높이 뜬 달의 한낮, 서쪽 외딴 제2 착륙장에서 출발한다. 적 강하선이 중앙 착륙장과 온실에 막 내렸다. 조용히 다가가라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["착륙장", "온실 돔", "거주 구역"], n: 4 },
        { k: "depot", where: "rim", zone: ["착륙장", "채굴 크레이터"], n: 3 },
        { k: "barricade", where: "rim", zone: ["온실 돔", "거주 구역"], n: 2 },
      ],
    },
    2: {
      name: "매스 드라이버 산마루 우회", tod: "base", env: { sunColor: 0xfff0e0, hemi: 0.46 }, weather: { kind: "dust", density: 0.5, dir: 60 }, start: "매스 드라이버",
      brief: "북서쪽 가속 레일 산마루로 돌아 들어간다. 레일이 쏘아 올리는 광석 먼지가 낮게 떠다닌다. 적 보급로를 끊어라.",
      overlay: [
        { k: "tower", where: "rim", zone: ["전파 관측 고원", "태양광 단지", "채굴 크레이터"], n: 3, light: false },
        { k: "barricade", where: "rim", zone: ["거주 구역", "태양광 단지", "착륙장"], n: 4 },
        { k: "depot", where: "rim", zone: ["매스 드라이버", "전파 관측 고원", "온실 돔"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "낮은 해 · 채굴 크레이터 교전", tod: "dusk", env: { sunDir: [0.86, 0.14, 0.48], sun: 3.0, sunColor: 0xfff0dc, hemiSky: 0xa8b4d8 }, weather: null, start: "채굴 크레이터",
      brief: "해가 지평선에 걸려 그림자가 길게 늘어진다. 채굴 크레이터에서 교전이 붙었다. 제련소를 지나 온실 쪽으로 밀어라.",
      overlay: [
        { k: "crater", where: "scatter", n: 8, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["채굴 크레이터", "온실 돔", "제2 착륙장"], n: 4, r: 8 },
        { k: "fire", where: "rim", zone: ["채굴 크레이터", "온실 돔"], n: 2 },
        { k: "barricade", where: "rim", zone: ["온실 돔", "거주 구역", "착륙장"], n: 4 },
      ],
    },
    4: {
      name: "지구빛 저녁 · 온실 돔 공방", tod: "dusk", env: { sunDir: [0.9, 0.08, 0.42], sun: 2.2, sunColor: 0xe8d8c8, hemiSky: 0x7a9ae8, hemiGround: 0x3a4458 }, weather: { kind: "dust", density: 0.6, dir: 90 }, start: "온실 돔",
      brief: "해가 지고 푸른 지구빛이 기지를 비춘다. 적이 온실을 탄약 창고로 바꿨다. 온실 돔에서 출발해 거주 구역과 1세대 폐기지로 밀어붙여라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["온실 돔", "착륙장", "1세대 폐기지"], n: 4 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "crater", where: "front", n: 6, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["거주 구역", "착륙장", "로켓 발사대"], n: 4 },
        { k: "flak", where: "rim", zone: ["로켓 발사대", "착륙장"], n: 2 },
      ],
    },
    5: {
      name: "달 밤의 거주 구역", tod: "night", env: { lamps: true }, weather: { kind: "dust", density: 0.5, dir: 30 }, start: "거주 구역",
      brief: "긴 달 밤이 시작됐다. 적이 발사대와 태양광 단지를 성벽으로 둘러쳤다. 거주 돔에서 출발해 성문 틈으로 파고든다. 탐조등을 피해라.",
      overlay: [
        { k: "wall", zone: ["로켓 발사대", "태양광 단지"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["로켓 발사대", "태양광 단지", "릴 협곡·용암 동굴", "착륙장"], n: 5 },
        { k: "flak", where: "rim", zone: ["로켓 발사대", "태양광 단지", "전파 관측 고원"], n: 3 },
        { k: "banner", where: "rim", zone: ["로켓 발사대", "태양광 단지", "릴 협곡·용암 동굴"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["태양광 단지"], n: 1, s: 11 },
      ],
    },
    6: {
      name: "먼지 폭풍 속 관측 고원", tod: "night", env: { lamps: true, hemi: 0.42 }, weather: { kind: "dust", density: 1.6, dir: 70, wind: 2.2, alpha: 0.6 }, start: "전파 관측 고원",
      brief: "태양 폭풍에 대전된 먼지가 떠올라 시야를 가린다. 전파 관측 고원에서 출발해 철조망과 벙커로 막힌 동쪽 릴 협곡을 뚫어라.",
      overlay: [
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["태양광 단지", "릴 협곡·용암 동굴", "로켓 발사대", "얼음 채굴 분지"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["태양광 단지", "릴 협곡·용암 동굴", "로켓 발사대"], n: 4 },
        { k: "bunker", where: "rim", zone: ["릴 협곡·용암 동굴", "태양광 단지", "얼음 채굴 분지"], n: 3 },
        { k: "crater", where: "scatter", n: 5, r: 6 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ],
    },
    7: {
      name: "태양광 단지 요새 공성", tod: "siege", env: { sunColor: 0xe8b8b0, hemiSky: 0x6a5a7a }, weather: { kind: "dust", density: 0.7, dir: 90 }, start: "태양광 단지",
      brief: "동쪽 지평선 너머 요새가 붉게 달아올랐다. 태양광 단지에서 출발한다. 릴 협곡과 얼음 채굴 분지를 두른 방공망을 바깥부터 무너뜨려라.",
      auto: 4,
      overlay: [
        { k: "tower", where: "rim", zone: ["릴 협곡·용암 동굴", "얼음 채굴 분지", "추진제 저장소"], n: 4 },
        { k: "emblem", where: "rim", zone: ["릴 협곡·용암 동굴", "얼음 채굴 분지"], n: 2, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.1 },
      ],
    },
    8: {
      name: "잔해 비 내리는 발사대 결전", tod: "inferno", env: { lamps: true, sunColor: 0xffc8a0, hemiSky: 0x9a7a8a, hemiGround: 0x3a2a2a }, weather: { kind: "debris", density: 1.1, dir: 90 }, start: "로켓 발사대",
      brief: "궤도에서 부서진 함선 잔해가 느리게 쏟아진다. 로켓 발사대에서 마지막 출격이다. 거신 부품이 궤도로 오르기 전에 요새의 최종 병기를 막아라.",
      auto: 5,
      overlay: [
        { k: "fire", where: "rim", zone: ["로켓 발사대", "착륙장", "추진제 저장소", "얼음 채굴 분지"], n: 5, s: 1.2 },
        { k: "slab", where: "scatter", n: 3, len: 14, wid: 7, tilt: 20, r0: 10 },
        { k: "crater", where: "front", n: 4, r: 7 },
      ],
    },
  },
};
