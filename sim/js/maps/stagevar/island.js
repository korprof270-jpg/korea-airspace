// 화산섬 · 돌파 작전 8단계 변형 (기본맵: 한낮의 열대 화산섬). 요새는 늘 남동쪽 바다 맵 밖(지열 곶 너머)
//  1 맑은 한낮 북서 환초 정찰 → 2 바다 안개 낀 새벽 라군 침투 → 3 노을 속 리조트 인질 구출전 → 4 화산재 날리는 저녁 정글 폭포
//  → 5 밀물 차오르는 밤의 시스택 잠수함 기지 → 6 잿비 폭풍 속 등대 바위섬 → 7 붉은 밤 활주로 요새 공성 → 8 분화하는 화산 아래 용암 강 결전
//  구역 이름은 strikezones.js 의 island 목록, 빌더는 stagevar-kit.js 의 H (작성법: docs/map-redesign.md "단계별 변형 작성법")
import { build } from "../stagevar.js";
// 밤·폭풍·용암빛 단계에서 한낮의 청록 바다가 떠 보이지 않게 수면 깊은 색을 어둡게 바꾸고 항목을 짓는다 (함수 꼴 overlay)
const sea = (hex, list) => (w, K, cx) => {
  const u = w.waterMesh && w.waterMesh.material && w.waterMesh.material.uniforms;
  if (u && u.deep) u.deep.value.setHex(hex);
  for (const e of list) { try { build(cx, e); } catch (err) { cx.skipped.push(`${e.k}: ${err.message}`); } }
};
const LAVA = { conc: 0x9a948a, wall: 0x3e3a38, wallTop: 0x2a2624, sand: 0xd8c89a, olive: 0x4e6040, metal: 0x3a3e44, enemy: 0x8a2018, enemyGlow: 0xff5a22, emblem: 0xff6a2a, burnt: 0x241e1c, water: 0x1a7a90, wood: 0x7a5434, rubble: [0x4a4440, 0x5a5048, 0x3a3634, 0x6a5a4a] };

export default {
  K: LAVA,
  ops: {
    1: {
      name: "환초 정찰", tod: "base", weather: null, start: "환초",
      brief: "눈부신 열대 한낮, 북쪽 환초에서 출발한다. 적 선발대가 라군과 리조트에 막 상륙했다. 산호 고리를 지나 섬으로 다가가라.",
      overlay: [
        { k: "banner", where: "rim", zone: ["라군·수상 방갈로", "리조트", "정글 폭포"], n: 4 },
        { k: "depot", where: "rim", zone: ["라군·수상 방갈로", "리조트"], n: 3 },
        { k: "barricade", where: "rim", zone: ["리조트", "정글 폭포"], n: 2 },
      ],
    },
    2: {
      name: "바다 안개 · 라군 침투", tod: "dawn", env: { fog: { color: 0xe0d0d0, near: 180, far: 1000 } }, weather: { kind: "mist", density: 0.8, dir: 160 }, start: "라군·수상 방갈로",
      brief: "새벽 바다 안개가 라군을 덮었다. 수상 방갈로 사이에서 출발해 적 상륙정을 피해 섬 안쪽으로 숨어든다.",
      overlay: [
        { k: "tower", where: "rim", zone: ["리조트", "정글 폭포", "등대 바위섬"], n: 3, light: false },
        { k: "barricade", where: "rim", zone: ["리조트", "정글 폭포", "섬 활주로"], n: 4 },
        { k: "depot", where: "rim", zone: ["리조트", "섬 활주로", "용암 동굴"], n: 3 },
        { k: "banner", where: "rim", n: 4 },
      ],
    },
    3: {
      name: "노을 속 리조트 구출전", tod: "dusk", weather: null, start: "리조트",
      brief: "해가 바다로 진다. 리조트 손님들이 인질로 잡혀 있다. 수영장 옆에서 출발해 교전 속 정글로 밀고 들어가라.",
      overlay: [
        { k: "crater", where: "scatter", n: 7, r: 6 },
        { k: "wreck", where: "lane", n: 5 },
        { k: "rubble", where: "rim", zone: ["리조트", "정글 폭포"], n: 3, r: 8 },
        { k: "smoke", where: "front", n: 4, h: 90 },
        { k: "fire", where: "rim", zone: ["리조트", "라군·수상 방갈로"], n: 3 },
        { k: "barricade", where: "rim", zone: ["정글 폭포", "섬 활주로", "분화구"], n: 4 },
      ],
    },
    4: {
      name: "화산재 날리는 정글", tod: "dusk", env: { sky: { horizon: 0xd8703a }, fog: { color: 0x9a6048 }, cloud: 0.7 }, weather: { kind: "ash", density: 0.6, dir: 220 }, start: "정글 폭포",
      brief: "화산이 다시 깨어나 저녁 하늘에 재가 날린다. 정글 폭포에서 출발해 흔들다리를 건너 분화구 쪽 적 중계소를 부숴라.",
      overlay: [
        { k: "fire", where: "rim", zone: ["정글 폭포", "용암 동굴", "분화구"], n: 4 },
        { k: "smoke", where: "front", n: 4, h: 110, r: 9 },
        { k: "rubble", where: "scatter", n: 6, r: 8 },
        { k: "crater", where: "front", n: 5, r: 6 },
        { k: "wreck", where: "lane", n: 4 },
        { k: "barbed", where: "rim", zone: ["분화구", "용암 동굴", "섬 활주로"], n: 4 },
        { k: "flak", where: "rim", zone: ["섬 활주로", "분화구"], n: 2 },
      ],
    },
    5: {
      name: "밀물 속 시스택 기지", tod: "night", env: { fog: { color: 0x141c2a } }, weather: { kind: "mist", density: 0.9, dir: 150 }, start: "시스택",
      brief: "밤 밀물이 차오른다. 시스택 사이 적 잠수함 기지에서 출발해 성벽 두른 용암 동굴과 분화구 진지로 파고든다. 탐조등을 피해라.",
      water: { dy: 0.8 },
      overlay: sea(0x0a3644, [
        { k: "wall", zone: ["용암 동굴", "분화구"], h: 7, gap: 14 },
        { k: "tower", where: "rim", zone: ["용암 동굴", "분화구", "초승달 섬", "용암 강"], n: 5 },
        { k: "flak", where: "rim", zone: ["분화구", "섬 활주로", "용암 강"], n: 3 },
        { k: "banner", where: "rim", zone: ["분화구", "용암 동굴", "섬 활주로"], n: 5 },
        { k: "barbed", where: "lane", n: 4 },
        { k: "emblem", where: "rim", zone: ["분화구"], n: 1, s: 11 },
      ]),
    },
    6: {
      name: "잿비 폭풍 · 등대 바위섬", tod: "storm", env: { fog: { color: 0x221c1c } }, weather: { kind: "storm", density: 1, dir: 240, color: 0xb0a8a0, lightningK: 0.3 }, start: "등대 바위섬",
      brief: "재가 섞인 비가 몰아친다. 등대 바위섬에서 출발한다. 적이 외항과 활주로를 철조망과 벙커로 봉쇄했다. 남쪽으로 뚫어라.",
      water: { dy: 1.0 },
      overlay: sea(0x0c2a32, [
        { k: "wall", zone: ["외항"], h: 6, gap: 14 },
        { k: "hedgehogs", where: "lane", n: 5 },
        { k: "barbed", where: "rim", zone: ["섬 활주로", "외항", "용암 강", "분화구"], n: 6 },
        { k: "searchlight", where: "rim", zone: ["외항", "섬 활주로", "용암 강"], n: 4 },
        { k: "bunker", where: "rim", zone: ["섬 활주로", "외항"], n: 3 },
        { k: "flood", where: "scatter", n: 6, sx: 20, sz: 14, r0: 11, c: 0x1a3a44 },
        { k: "wreck", where: "lane", n: 3, fire: false },
      ]),
    },
    7: {
      name: "활주로 요새 공성", tod: "siege", env: { horizonGlow: 0x8a2a08 }, weather: { kind: "ash", density: 0.7, dir: 210 }, start: "섬 활주로",
      brief: "남동쪽 바다 요새가 용암빛으로 달아올랐다. 섬 활주로에서 출발한다. 지열 곶과 외항을 두른 방공망을 바깥부터 무너뜨려라.",
      auto: 4,
      overlay: sea(0x1e2228, [
        { k: "tower", where: "rim", zone: ["지열 곶", "외항", "용암 강"], n: 4 },
        { k: "emblem", where: "rim", zone: ["지열 곶", "외항"], n: 2, s: 12 },
        { k: "fire", where: "front", n: 3, s: 1.2 },
      ]),
    },
    8: {
      name: "분화하는 화산 · 용암 강 결전", tod: "inferno", env: { sky: { horizon: 0xff5a1a }, horizonGlow: 0xa03008, fog: { color: 0x4a1a0c } }, weather: { kind: "ash", density: 1.2, dir: 200, color2: 0xff7a2a, mix: 0.3 }, start: "용암 강",
      brief: "화산이 터졌다. 하늘이 잿빛과 용암빛으로 갈라진다. 용암 강에서 마지막 출격이다. 바다 요새의 최종 병기를 막아라.",
      auto: 5,
      overlay: sea(0x2a1a14, [
        { k: "smoke", where: "scatter", n: 4, h: 170, r: 12, dark: true },
        { k: "fire", where: "rim", zone: ["분화구", "용암 강", "섬 활주로", "지열 곶"], n: 6, s: 1.3 },
        { k: "rubble", where: "front", n: 3, r: 9 },
      ]),
    },
  },
};
