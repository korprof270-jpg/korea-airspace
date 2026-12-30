// 비행훈련: ACRO(수동) 모드 과정. 과목마다 수행 과제를 순서대로 해내면 다음 과목이 열린다
// 좌표는 훈련장 기준 [오른쪽, 높이, 앞] (m). 높이는 지면에서 잰다
import { records, save } from "./config.js";

const TAU = Math.PI * 2;
// 원형 링 코스: 중심 (cx, cf), 반지름 R, n 개, dir=1 왼쪽으로 도는 원 / -1 오른쪽. a0 = 시작 각(0 = 중심에서 내 쪽)
function circle(cx, cf, R, n, dir, h, a0 = 0, part = 1) {
  const out = [];
  for (let i = 1; i <= Math.round(n * part); i++) {
    const a = a0 + (i / n) * TAU * dir;
    out.push([cx - Math.sin(a) * R * dir, typeof h === "function" ? h(i / n) : h, cf - Math.cos(a) * R]);
  }
  return out;
}

export const COURSES = [
  { id: "basic", name: "기초 과정", en: "BASIC", desc: "띄우고, 멈추고, 제자리에서 돌기" },
  { id: "move", name: "기동 과정", en: "MANEUVER", desc: "가고, 서고, 돌고, 8자 그리기" },
  { id: "acro", name: "곡예 과정", en: "AEROBATICS", desc: "롤, 플립, 루프, 뒤집어 날기, 다이브" },
  { id: "trick", name: "트릭 연습", en: "TRICKS", desc: "시범을 보고 스틱을 따라 움직여 보세요", free: true },
];

// 과제 종류
//  alt   : 고도 min~max 를 hold 초 유지 (hold 0 이면 도달만)
//  hover : 지점 p 반경 r 안에서 속도 v 이하로 hold 초
//  rings : 링 pts 를 순서대로 통과 (반경 r)
//  yaw   : 떠 있는 채로 제자리 회전 turns 바퀴 (+ 왼쪽, - 오른쪽)
//  speed : 속도 kmh 이상
//  trick : rollL rollR flipB flipF loop spin 중 하나를 n 번
//  inv   : 배면 비행 hold 초
//  dive  : m 미터 이상 급강하 후 회복
//  land  : 착륙 (p·r 가 있으면 그 착륙장 안에)
const L = (id, course, name, brief, par, tasks, o = {}) => ({ id, course, name, brief, par, tasks, ...o });

export const LESSONS = [
  L("hover", "basic", "이륙과 호버링", "ACRO는 스틱을 놔도 저절로 수평이 되지 않아요. 스로틀을 조금씩 올려 띄우고, 기울면 반대로 톡 쳐서 세우세요.", 40, [
    { type: "alt", min: 1.5, text: "이륙: 고도 1.5m 이상", tip: "스로틀을 천천히 올리세요. 확 올리면 튀어 올라요." },
    { type: "alt", min: 2, max: 7, hold: 5, text: "고도 2~7m 에서 5초 버티기", tip: "스로틀은 가운데쯤에서 아주 조금씩만. 기울면 반대로 톡." },
    { type: "land", text: "부드럽게 착륙", tip: "스로틀을 조금씩 줄이며 천천히 내려오세요. 쿵 닿으면 부서져요." },
  ]),
  L("alt", "basic", "고도 조절", "스로틀만으로 높이를 맞춰 봐요. 원하는 높이에 닿기 조금 전에 미리 되돌리면 딱 멈춰요.", 60, [
    { type: "alt", min: 2, max: 5, hold: 4, text: "낮은 띠(2~5m) 4초 유지", tip: "다 오기 전에 스로틀을 미리 줄이세요." },
    { type: "alt", min: 10, max: 14, hold: 4, text: "높은 띠(10~14m) 4초 유지", tip: "빨리 올라간다 싶으면 스로틀을 미리 내리세요." },
    { type: "alt", min: 2, max: 5, hold: 4, text: "다시 낮은 띠(2~5m) 4초 유지", tip: "내려올 때 스로틀을 다 빼면 뚝 떨어져요. 조금 남겨 두세요." },
    { type: "land", text: "착륙" },
  ]),
  L("yaw", "basic", "제자리 회전", "요는 기체 앞쪽을 돌리는 스틱이에요. 높이를 지키면서 제자리에서 한 바퀴씩 돌아 보세요.", 60, [
    { type: "alt", min: 2.5, text: "이륙: 고도 2.5m 이상" },
    { type: "yaw", turns: 1, text: "왼쪽으로 한 바퀴", tip: "요 스틱을 왼쪽으로. 도는 동안 높이도 봐 주세요." },
    { type: "yaw", turns: -1, text: "오른쪽으로 한 바퀴", tip: "요 스틱을 오른쪽으로. 바닥에 닿으면 처음부터 다시 세요." },
    { type: "land", text: "착륙" },
  ]),
  L("spot", "basic", "정점 호버링", "공 안에 들어가서 가만히 있어 보세요. 밀리면 피치와 롤을 짧게 톡톡 쳐서 잡아요.", 60, [
    { type: "hover", p: [0, 3, 8], r: 3.5, v: 2.5, hold: 4, text: "앞쪽 정점에서 4초 정지", tip: "앞으로 살짝 숙였다가 바로 세우세요. 숙인 채로 두면 계속 밀려가요." },
    { type: "land", p: [0, 0, 0], r: 5, text: "출발 지점으로 돌아와 착륙", tip: "돌지 않고 피치만 뒤로 당겨서 와도 돼요." },
  ]),

  L("fwd", "move", "전진과 정지", "앞으로 숙이면 빨라지고, 수평으로 돌려놔도 한동안 미끄러져요. 멈추려면 반대로 젖히세요.", 70, [
    { type: "rings", pts: [[0, 3.5, 14], [0, 3.5, 28]], r: 3.5, text: "링 2개를 지나 전진", tip: "피치를 조금만 앞으로. 숙이면 가라앉으니까 스로틀을 더 주세요." },
    { type: "hover", p: [0, 3.5, 42], r: 4, v: 2, hold: 2, text: "끝 지점에서 2초 정지", tip: "닿기 전에 피치를 뒤로 젖히고, 멈추면 수평으로." },
    { type: "hover", p: [0, 3.5, 8], r: 4, v: 2, hold: 2, text: "돌아와서 2초 정지", tip: "요로 반 바퀴 돌아서 이쪽을 보고 돌아오세요." },
    { type: "land", text: "착륙" },
  ]),
  L("side", "move", "좌우 이동", "앞을 본 채로 롤만 써서 옆으로 미끄러져요. 촬영할 때 많이 써요.", 70, [
    { type: "hover", p: [-11, 3.5, 14], r: 3.5, v: 2, hold: 1.5, text: "왼쪽 정점에서 정지", tip: "롤을 왼쪽으로 조금. 닿기 전에 오른쪽으로 쳐서 멈추세요." },
    { type: "hover", p: [11, 3.5, 14], r: 3.5, v: 2, hold: 1.5, text: "오른쪽 정점에서 정지" },
    { type: "hover", p: [0, 3.5, 14], r: 3.5, v: 2, hold: 1.5, text: "가운데에서 정지" },
    { type: "land", text: "착륙" },
  ]),
  L("turn", "move", "협조 선회", "롤로 기울이고, 같은 쪽으로 요를 넣고, 피치를 당기면 원이 그려져요. 스틱 셋을 같이 쓰는 첫 연습이에요.", 80, [
    { type: "rings", pts: [[0, 4, 12], ...circle(0, 28, 16, 8, 1, 4)], r: 3.8, text: "왼쪽으로 원 한 바퀴", tip: "왼쪽 롤과 왼쪽 요를 같이, 피치는 살짝 당겨요. 기울면 스로틀을 더 주세요." },
    { type: "rings", pts: circle(0, 28, 16, 8, -1, 4), r: 3.8, text: "오른쪽으로 원 한 바퀴", tip: "이번엔 반대쪽이에요. 다음 링을 미리 보세요." },
    { type: "land", text: "착륙" },
  ]),
  L("eight", "move", "8자 비행", "왼쪽 원과 오른쪽 원을 이어서 8자를 그려요. 가운데에서 기울기를 넘기는 때가 제일 중요해요.", 90, [
    { type: "rings", pts: [[0, 4, 12], [0, 4, 26], ...circle(-13, 26, 13, 6, 1, 4, Math.PI / 2), ...circle(13, 26, 13, 6, -1, 4, Math.PI / 2)], r: 3.8, text: "8자 한 번", tip: "가운데를 지날 때 롤과 요를 반대로 넘기세요." },
    { type: "rings", pts: [...circle(-13, 26, 13, 6, 1, 4, Math.PI / 2), ...circle(13, 26, 13, 6, -1, 4, Math.PI / 2)], r: 3.8, text: "8자 한 번 더, 끊지 않고" },
    { type: "land", text: "착륙" },
  ]),
  L("wave", "move", "오르내리는 코스", "링마다 높이가 달라요. 스로틀과 피치를 같이 써서 오르락내리락 해 보세요.", 80, [
    { type: "rings", pts: [[0, 3, 12], [0, 9, 24], [0, 3.5, 36], [6, 9, 46], [14, 4, 38], [14, 10, 24], [8, 4, 12]], r: 3.8, text: "높낮이 링 7개 통과", tip: "올라갈 땐 스로틀 먼저. 내려갈 땐 스로틀을 줄이고 앞을 숙이세요." },
    { type: "land", text: "착륙" },
  ]),
  L("brake", "move", "가속과 급정지", "빠르게 날다가 딱 멈추는 연습이에요. 크게 젖혀야 빨리 서요.", 70, [
    { type: "alt", min: 3, text: "이륙: 고도 3m 이상" },
    { type: "speed", kmh: 55, text: "시속 55km 이상으로 가속", tip: "앞을 푹 숙이고 스로틀을 올리세요." },
    { type: "hover", p: [0, 4, 30], r: 5, v: 2, hold: 2, text: "표시 정점에서 2초 정지", tip: "뒤로 크게 젖혀 속도를 죽이고, 멈추는 순간 수평으로." },
    { type: "land", text: "착륙" },
  ]),

  L("roll", "acro", "롤", "옆으로 한 바퀴 굴러요. 넉넉히 올라가서 스틱을 끝까지 치고, 한 바퀴 돌면 바로 놓으세요.", 60, [
    { type: "alt", min: 12, text: "고도 12m 이상 확보", tip: "곡예는 늘 높은 데서 시작하세요." },
    { type: "trick", trick: "rollR", text: "오른쪽 롤 1회", tip: "롤을 오른쪽 끝까지. 뒤집혔을 때 스로틀을 살짝 줄이면 덜 떨어져요." },
    { type: "trick", trick: "rollL", text: "왼쪽 롤 1회", tip: "롤을 왼쪽 끝까지. 끝나면 스로틀로 다시 올라오세요." },
    { type: "land", text: "착륙" },
  ]),
  L("flip", "acro", "플립", "앞뒤로 한 바퀴 넘어요. 스로틀로 살짝 솟은 다음 피치를 끝까지 넣으세요.", 60, [
    { type: "alt", min: 14, text: "고도 14m 이상 확보" },
    { type: "trick", trick: "flipB", text: "백플립 1회", tip: "스로틀로 솟은 다음 피치를 끝까지 당기세요. 뒤집히면 스로틀을 줄여요." },
    { type: "trick", trick: "flipF", text: "프론트 플립 1회", tip: "피치를 끝까지 미세요. 한 바퀴 돌면 놓고, 스로틀로 받쳐요." },
    { type: "land", text: "착륙" },
  ]),
  L("spin", "acro", "요 스핀", "제자리에서 팽이처럼 빨리 돌아요. 도는 동안 높이도 봐 주세요.", 50, [
    { type: "alt", min: 8, text: "고도 8m 이상 확보" },
    { type: "trick", trick: "spin", n: 2, text: "요 스핀 2바퀴", tip: "요를 끝까지 넣고 계속 있으세요. 롤과 피치는 가운데." },
    { type: "land", text: "착륙" },
  ]),
  L("loop", "acro", "파워 루프", "달리다가 크게 솟으면서 뒤로 한 바퀴 돌아요. 플립보다 원이 커요.", 70, [
    { type: "alt", min: 6, text: "고도 6m 이상 확보" },
    { type: "speed", kmh: 35, text: "시속 35km 이상으로 전진" },
    { type: "trick", trick: "loop", text: "파워 루프 1회", tip: "스로틀을 크게 올리며 피치를 당기세요. 꼭대기에서 줄이고, 내려오면서 다시 올려요." },
    { type: "land", text: "착륙" },
  ]),
  L("inv", "acro", "배면 비행", "반 바퀴만 굴러서 뒤집힌 채로 버텨요. 뒤집히면 스로틀이 땅으로 밀어 대니까 거의 다 빼세요.", 70, [
    { type: "alt", min: 22, text: "고도 22m 이상 확보", tip: "뒤집혀 있으면 계속 떨어져요. 높이 올라가 두세요." },
    { type: "inv", hold: 1.5, text: "배면 자세 1.5초 유지", tip: "반만 굴러 뒤집고 스로틀은 거의 0. 헷갈리면 다시 반 바퀴 굴러 바로 서세요." },
    { type: "alt", min: 3, max: 30, hold: 3, upright: true, text: "바로 세워 3초 안정", tip: "반 바퀴 굴러 바로 서고, 스로틀로 떨어지는 걸 멈추세요." },
    { type: "land", text: "착륙" },
  ]),
  L("dive", "acro", "다이브와 회복", "높은 데서 앞을 떨궈 쏟아지듯 내려가다가 땅에 닿기 전에 올라와요. 생각보다 일찍 당겨야 해요.", 70, [
    { type: "alt", min: 32, text: "고도 32m 이상 확보" },
    { type: "dive", m: 12, text: "12m 이상 급강하 후 회복", tip: "스로틀을 줄이고 앞을 숙여 떨어지세요. 절반쯤에서 피치를 당기고 스로틀을 올려요." },
    { type: "land", text: "착륙" },
  ]),
  L("exam", "acro", "수료 비행", "배운 걸 한 번에 다 해 봐요. 시간 안에 끝내고 착륙장에 내리면 수료예요.", 110, [
    { type: "rings", pts: [[0, 4, 12], ...circle(0, 28, 16, 8, 1, (k) => 5.5 + Math.sin(k * TAU) * 2.5)], r: 3.8, text: "링 코스 한 바퀴" },
    { type: "alt", min: 14, text: "고도 14m 이상 확보" },
    { type: "trick", trick: "rollR", text: "롤 1회 (어느 쪽이든)", any: ["rollL", "rollR"] },
    { type: "trick", trick: "flipB", text: "플립 1회 (어느 쪽이든)", any: ["flipB", "flipF", "loop"] },
    { type: "hover", p: [0, 4, 12], r: 4, v: 2, hold: 2, text: "정점에서 2초 정지" },
    { type: "land", p: [0, 0, 0], r: 4, text: "착륙장 안에 착륙" },
  ], { limit: 150 }),
];
// ── 프리스타일 트릭: 시범(demo) → 따라 하기 ──
// 시범 구간: d 초, cap 설명, s = 스틱 [스로틀 0..1, 요, 피치, 롤] (-1..1, 피치 + = 앞으로 밀기, 롤·요 + = 오른쪽)
//   rot = [축 "x"(피치)·"y"(요)·"z"(롤), 각도°] 기체 기준 회전, mv = [앞, 위, 오른쪽] m 이동, arc = { r, deg } 세로 원(루프)
const HOV = 0.5;
const P = (d, cap, s, o = {}) => ({ d, cap, s, ...o });
const DEMO = {
  roll: [
    P(1.2, "넉넉히 올라가서 수평으로 떠 있기", [HOV, 0, 0, 0]),
    P(0.35, "스로틀을 살짝 올려 위로 띄우기", [0.85, 0, 0, 0], { mv: [0, 1.4, 0] }),
    P(0.55, "롤을 오른쪽 끝까지, 스로틀은 줄이기", [0.25, 0, 0, 1], { rot: ["z", -360], mv: [0, 0.4, 0.6] }),
    P(0.25, "한 바퀴 돌면 롤을 바로 놓기", [0.3, 0, 0, 0], { mv: [0, -0.3, 0] }),
    P(0.8, "스로틀을 올려 받쳐 주기", [0.72, 0, 0, 0], { mv: [0, -0.5, 0] }),
    P(0.8, "수평을 잡고 다시 떠 있기", [HOV, 0, 0, 0]),
  ],
  flipB: [
    P(1.2, "넉넉히 올라가서 수평으로 떠 있기", [HOV, 0, 0, 0]),
    P(0.4, "스로틀을 크게 올려 솟기", [0.92, 0, 0, 0], { mv: [0, 2, 0] }),
    P(0.6, "피치를 아래(뒤)로 끝까지 당기고 스로틀은 줄이기", [0.2, 0, -1, 0], { rot: ["x", 360], mv: [-0.6, 0.4, 0] }),
    P(0.25, "앞이 다시 보이면 피치 놓기", [0.3, 0, 0, 0], { mv: [0, -0.4, 0] }),
    P(0.8, "스로틀을 올려 떨어지는 걸 멈추기", [0.75, 0, 0, 0], { mv: [0, -0.6, 0] }),
    P(0.7, "수평을 잡고 다시 떠 있기", [HOV, 0, 0, 0]),
  ],
  flipF: [
    P(1.2, "넉넉히 올라가서 수평으로 떠 있기", [HOV, 0, 0, 0]),
    P(0.4, "스로틀을 크게 올려 솟기", [0.92, 0, 0, 0], { mv: [0, 2, 0] }),
    P(0.6, "피치를 위(앞)로 끝까지 밀고 스로틀은 줄이기", [0.2, 0, 1, 0], { rot: ["x", -360], mv: [0.6, 0.3, 0] }),
    P(0.25, "한 바퀴 돌면 피치 놓기", [0.3, 0, 0, 0], { mv: [0, -0.4, 0] }),
    P(0.8, "스로틀을 올려 떨어지는 걸 멈추기", [0.75, 0, 0, 0], { mv: [0, -0.6, 0] }),
    P(0.7, "수평을 잡고 다시 떠 있기", [HOV, 0, 0, 0]),
  ],
  spin: [
    P(1.2, "수평으로 떠 있기", [HOV, 0, 0, 0]),
    P(1.3, "요를 오른쪽 끝까지. 롤과 피치는 가운데, 높이는 스로틀로", [0.55, 1, 0, 0], { rot: ["y", -720] }),
    P(0.3, "두 바퀴 돌면 요 놓기", [HOV, 0, 0, 0], { rot: ["y", -40] }),
    P(0.8, "수평을 잡고 다시 떠 있기", [HOV, 0, 0, 0]),
  ],
  loop: [
    P(0.9, "수평으로 떠 있기", [HOV, 0, 0, 0]),
    P(1.0, "피치를 조금 밀어 앞으로 달리기", [0.65, 0, 0.35, 0], { rot: ["x", -20], mv: [9, 0, 0] }),
    P(1.7, "스로틀을 크게 올리며 피치를 당겨 큰 원 그리기", [0.95, 0, -0.55, 0], { rot: ["x", 360], arc: { r: 5, deg: 360 } }),
    P(0.4, "원을 다 그리면 피치 놓기", [0.6, 0, 0, 0], { rot: ["x", 20], mv: [3, 0, 0] }),
    P(0.9, "수평을 잡고 속도 줄이기", [HOV, 0, -0.2, 0], { mv: [2, 0, 0] }),
  ],
  inv: [
    P(1.2, "높이 올라가 수평으로 떠 있기", [HOV, 0, 0, 0]),
    P(0.35, "롤을 끝까지 쳐서 반 바퀴만 뒤집기", [0.3, 0, 0, 1], { rot: ["z", -180] }),
    P(1.6, "뒤집힌 채 스로틀은 거의 0. 계속 떨어지니까 짧게만", [0.06, 0, 0, 0], { mv: [0, -3, 0] }),
    P(0.35, "다시 롤을 쳐서 바로 서기", [0.3, 0, 0, 1], { rot: ["z", -180], mv: [0, -0.8, 0] }),
    P(0.9, "스로틀을 올려 떨어지는 걸 멈추기", [0.8, 0, 0, 0], { mv: [0, -0.6, 0] }),
  ],
  dive: [
    P(1.0, "아주 높이 올라가 수평으로 떠 있기", [HOV, 0, 0, 0]),
    P(0.45, "피치를 밀어 앞을 아래로 떨구기", [0.2, 0, 1, 0], { rot: ["x", -80], mv: [1, 0, 0] }),
    P(1.3, "스로틀을 줄인 채 쭉 내려가기", [0.1, 0, 0, 0], { mv: [1.5, -12, 0] }),
    P(0.7, "절반쯤에서 피치를 당기고 스로틀을 끝까지 올리기", [1, 0, -1, 0], { rot: ["x", 80], mv: [4, -2.5, 0] }),
    P(0.9, "수평을 잡고 다시 올라오기", [0.6, 0, 0, 0], { mv: [3, 0.5, 0] }),
  ],
};
DEMO.combo = [...DEMO.roll.slice(0, 5), ...DEMO.flipB.slice(1, 5), P(0.9, "수평을 잡고 다시 떠 있기", [HOV, 0, 0, 0])];
export const TRICK_DEMO = DEMO;
const TK = (id, name, brief, par, tasks) => L(id, "trick", name, brief, par, tasks, { demo: id.replace("t-", "") });
LESSONS.push(
  TK("t-roll", "롤", "옆으로 한 바퀴 구르는 제일 쉬운 트릭이에요. 살짝 띄우고, 끝까지 치고, 바로 놓으세요.", 45, [
    { type: "alt", min: 12, text: "고도 12m 이상 확보", tip: "트릭은 늘 높은 데서 시작하세요." },
    { type: "trick", trick: "rollR", any: ["rollL", "rollR"], n: 2, text: "롤 2번 (어느 쪽이든)", tip: "스로틀 살짝 ↑ → 롤 끝까지 → 한 바퀴에서 놓기 → 스로틀로 받치기" },
  ]),
  TK("t-flipB", "백플립", "뒤로 한 바퀴 넘어요. 먼저 솟은 다음 피치를 끝까지 당기세요.", 50, [
    { type: "alt", min: 14, text: "고도 14m 이상 확보" },
    { type: "trick", trick: "flipB", n: 2, text: "백플립 2번", tip: "스로틀 크게 ↑ → 피치 끝까지 당기기(스로틀 ↓) → 앞을 보면 놓기 → 스로틀로 받치기" },
  ]),
  TK("t-flipF", "프론트 플립", "앞으로 한 바퀴 넘어요. 백플립이랑 똑같고 피치 방향만 반대예요.", 50, [
    { type: "alt", min: 14, text: "고도 14m 이상 확보" },
    { type: "trick", trick: "flipF", n: 2, text: "프론트 플립 2번", tip: "스로틀 크게 ↑ → 피치 끝까지 밀기(스로틀 ↓) → 한 바퀴에서 놓기 → 스로틀로 받치기" },
  ]),
  TK("t-spin", "요 스핀", "제자리에서 팽이처럼 돌아요. 도는 동안 높이만 잘 지키면 돼요.", 40, [
    { type: "alt", min: 8, text: "고도 8m 이상 확보" },
    { type: "trick", trick: "spin", n: 2, text: "요 스핀 2바퀴", tip: "요 끝까지 유지, 롤·피치는 가운데, 스로틀은 호버보다 살짝 위" },
  ]),
  TK("t-loop", "파워 루프", "달리다가 크게 솟으면서 뒤로 한 바퀴. 플립보다 원이 커요.", 60, [
    { type: "alt", min: 6, text: "고도 6m 이상 확보" },
    { type: "speed", kmh: 35, text: "시속 35km 이상으로 전진" },
    { type: "trick", trick: "loop", text: "파워 루프 1번", tip: "스로틀 크게 ↑ + 피치를 천천히 당기기 → 꼭대기에서 스로틀 ↓ → 내려오며 다시 ↑" },
  ]),
  TK("t-inv", "배면 비행", "반 바퀴 굴러서 뒤집힌 채로 잠깐 버텨요. 이때 스로틀을 올리면 땅으로 더 빨리 떨어져요.", 60, [
    { type: "alt", min: 22, text: "고도 22m 이상 확보" },
    { type: "inv", hold: 1.5, text: "배면 자세 1.5초 유지", tip: "롤을 쳐서 반 바퀴 → 스로틀 거의 0 → 다시 반 롤로 바로 세우기" },
    { type: "alt", min: 3, max: 40, hold: 2, upright: true, text: "바로 세워 2초 안정" },
  ]),
  TK("t-dive", "다이브", "높은 데서 앞을 떨궈 쏟아지듯 내려가다가 다시 올라와요. 생각보다 일찍 당기세요.", 60, [
    { type: "alt", min: 32, text: "고도 32m 이상 확보" },
    { type: "dive", m: 12, text: "12m 이상 급강하 후 회복", tip: "피치 밀어 기수 ↓ → 스로틀 ↓ 낙하 → 절반에서 피치 당기며 스로틀 끝까지" },
  ]),
  TK("t-combo", "콤보: 롤 + 플립", "롤 하고 바로 백플립으로 이어 봐요. 롤 뒤에 스로틀로 받칠 때 그대로 솟으면 돼요.", 70, [
    { type: "alt", min: 16, text: "고도 16m 이상 확보" },
    { type: "trick", trick: "rollR", any: ["rollL", "rollR"], text: "롤 1번" },
    { type: "trick", trick: "flipB", any: ["flipB", "flipF"], text: "이어서 플립 1번", tip: "롤 뒤에 스로틀로 받치면서 그대로 솟아 플립으로" },
  ]),
);

LESSONS.forEach((l, i) => { l.index = i; l.no = LESSONS.filter((x, j) => j <= i && x.course === l.course).length; });

export const lessonsOf = (course) => LESSONS.filter((l) => l.course === course);
export const lessonStars = (l) => records[`training:${l.id}`] || 0;
export const cleared = (l) => lessonStars(l) > 0 || (l.course !== "trick" && l.index < (records.training || 0));   // 예전 저장(선형 진행)도 인정
export const progress = (course) => LESSONS.filter((l) => (!course || l.course === course) && cleared(l)).length;   // 마친 과목 수
export function unlocked(l) {
  const ls = lessonsOf(l.course), i = ls.indexOf(l);
  if (i > 0) return cleared(ls[i - 1]);
  const ci = COURSES.findIndex((c) => c.id === l.course);
  if (COURSES[ci].free || ci === 0) return true;
  return lessonsOf(COURSES[ci - 1].id).every(cleared);
}
// 과정마다 전용 훈련장이 정해져 있다: 기초 → 연습 들판, 기동 → 트랙 코스, 곡예·트릭 → 트릭 타워 (maps/train_*.js)
export const GROUNDS = { basic: "train_field", move: "train_track", acro: "train_tower", trick: "train_tower" };
export const groundOf = (l) => GROUNDS[l.course] || GROUNDS.basic;
export const lessonConfig = (l) => ({ mode: "training", map: groundOf(l), lesson: l.id, training: l.id });

// 결과 판정·진행도 저장
export function complete(id, result) {
  const l = LESSONS.find((x) => x.id === id);
  if (!l) return null;
  const passed = result.win === true;
  const info = { lesson: l, passed, next: null, done: false };
  if (passed) {
    if ((result.stars || 1) > lessonStars(l)) records[`training:${l.id}`] = Math.max(1, result.stars || 1);
    save();
    const ls = lessonsOf(l.course), nx = ls[ls.indexOf(l) + 1] || (l.course !== "trick" && COURSES.findIndex((c) => c.id === l.course) < 2 ? lessonsOf(COURSES[COURSES.findIndex((c) => c.id === l.course) + 1].id)[0] : null);
    info.next = nx || null;
    info.done = !info.next;
  }
  return info;
}
