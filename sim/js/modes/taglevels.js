// 드론 태그: 두 가지 방식(팀 코인 쟁탈 · 팩맨식 코인 수집)의 15단계 난이도 표 + 기록·잠금 해제
//  기록(records): tagA:<n> / tagB:<n> = 그 단계에서 받은 최고 별(0~3, 1 이상이면 통과 → 다음 단계 열림)
//                 tagAs:<n> / tagBs:<n> = 최고 점수
//  A = 팀 코인 쟁탈(team), B = 팩맨식 코인 수집(pac)
import { records, save } from "../config.js";

// 코인 배치 방식 (tagcoins.js 의 layoutCoins 가중치). open 빈 하늘 · lane 비행로 위 · gap 틈새·다리 밑 통과 지점 · roof 지붕 위
//  low 구조물 밑 낮은 곳(머리 위가 막힌 곳) · tight 벽에 바짝 붙은 좁은 통로 · high 높은 하늘
export const STYLES = {
  open: { open: 6, lane: 3, roof: 1 },
  lanes: { lane: 5, open: 3, gap: 2, roof: 1 },
  city: { roof: 4, lane: 3, gap: 2, low: 1, open: 2 },
  gaps: { gap: 4, low: 3, tight: 2, lane: 2, roof: 1, open: 1 },
  hard: { gap: 4, low: 4, tight: 3, roof: 2, high: 2, lane: 1 },
  expert: { gap: 5, low: 5, tight: 4, roof: 2, high: 2 },
};
export const STYLE_NAME = { open: "탁 트인 하늘", lanes: "비행로", city: "지붕·골목", gaps: "틈새·다리 밑", hard: "틈새·저공·좁은 통로", expert: "구조물 속 깊숙이" };

// 추격 드론 성격 (팩맨식): 이름은 이 게임 고유의 것
export const CHASER = {
  hound: { name: "사냥개", color: 0xff7a1a, css: "#ff8a2a", desc: "곧장 나를 쫓는다" },
  hawk: { name: "매복꾼", color: 0xff3fa6, css: "#ff5ab4", desc: "내가 향하는 앞쪽을 막는다" },
  sentry: { name: "순찰기", color: 0x2fe0c4, css: "#3fe8cc", desc: "제 구역을 돌다 가까이 오면 덮친다" },
  drifter: { name: "떠돌이", color: 0xb8e03a, css: "#c4ec4a", desc: "제멋대로 떠돌다 문득 달려든다" },
};

// ── 팩맨식 코인 수집 (B) ──
//  map 맵 · R 코인을 뿌릴 구역 반경(m) · coins 코인 수 · style 배치 · chasers 추격 드론 · speed 추격 속도(m/s) · cores 역습 코어 수 · coreT 역습 시간(초)
//  lives 목숨 · par 3별 기준 시간(초) · limit 제한 시간(초, 넘기면 실패) · rage 남은 코인이 20% 아래면 추격 드론 +15% · sight 순찰기·떠돌이가 알아채는 거리(m)
const P = (name, map, R, coins, style, chasers, speed, cores, coreT, lives, par, o = {}) => ({ name, map, R, coins, style, chasers, speed, cores, coreT, lives, par, limit: Math.round(par * 1.8), rage: false, sight: 40, ...o });
export const PAC = [
  P("첫 수집 비행", "arena", 80, 40, "open", ["hound"], 8, 4, 10, 3, 150, { sight: 30 }),
  P("경기장의 두 그림자", "arena", 86, 50, "open", ["hound", "drifter"], 9, 4, 9.5, 3, 170, { sight: 32 }),
  P("도심 골목길", "city", 90, 55, "city", ["hound", "hawk"], 10, 4, 9, 3, 190),
  P("공장 지붕 위", "factory", 100, 60, "city", ["hound", "hawk"], 11, 4, 9, 3, 200),
  P("궤도 갑판", "orbit", 105, 70, "lanes", ["hound", "hawk", "sentry"], 11.5, 4, 8.5, 3, 215),
  P("제국 대로의 틈", "empire", 110, 75, "gaps", ["hound", "hawk", "sentry"], 12.5, 4, 8, 3, 225),
  P("전초기지 협곡", "outpost", 110, 80, "gaps", ["hound", "hawk", "sentry", "drifter"], 13, 4, 8, 3, 240, { sight: 44 }),
  P("금고 회랑", "vault", 115, 85, "gaps", ["hound", "hawk", "sentry", "drifter"], 13.5, 4, 7.5, 3, 250, { sight: 46 }),
  P("주조장 열기", "foundry", 115, 90, "hard", ["hound", "hawk", "sentry", "drifter"], 14.5, 3, 7, 3, 260, { rage: true, sight: 48 }),
  P("우주항 화물칸", "spaceport", 120, 100, "hard", ["hound", "hawk", "sentry", "drifter", "hound"], 15, 3, 6.5, 3, 275, { rage: true, sight: 50 }),
  P("격납고 미로", "airbase", 125, 105, "hard", ["hound", "hawk", "sentry", "drifter", "hawk"], 16, 3, 6, 3, 285, { rage: true, sight: 52 }),
  P("설원 통신기지", "frost", 125, 110, "hard", ["hound", "hawk", "sentry", "drifter", "hound"], 17, 3, 5.5, 3, 295, { rage: true, sight: 55 }),
  P("하이브 둥지", "ail", 130, 120, "expert", ["hound", "hawk", "sentry", "drifter", "hound", "hawk"], 18, 3, 5, 2, 310, { rage: true, sight: 58 }),
  P("가라앉은 돔 시가", "ailsea", 130, 130, "expert", ["hound", "hawk", "sentry", "drifter", "hound", "hawk"], 19, 2, 4.5, 2, 320, { rage: true, sight: 60 }),
  P("도시 대미로", "city", 140, 150, "expert", ["hound", "hawk", "sentry", "drifter", "hound", "hawk", "sentry"], 20.5, 2, 4, 1, 340, { rage: true, sight: 64 }),
];

// ── 팀 코인 쟁탈 (A) ──
//  map 맵 · D 기지에서 전장 가운데까지 거리(m) · time 제한 시간(초) · coins 맵에 깔린 코인 수(먹으면 다른 곳에 다시 생김) · style 배치
//  aces 적 에이스 수(5기 중) · jets 적 전투기 수 · rank 적 기준 계급(0 이병 ~ 17 대장) · skill 적 실력 배율 · bankAt 적이 이만큼 들면 기지로 · hunt 적 중 코인 운반자를 사냥하는 비율
//  margin 이기려면 필요한 점수 차(초과) · hot 다툼 지점(코인 무더기) 수 · items 아이템 수
const T = (name, map, D, time, coins, style, aces, jets, rank, skill, bankAt, hunt, margin, hot, o = {}) => ({ name, map, D, time, coins, style, aces, jets, rank, skill, bankAt, hunt, margin, hot, items: 8, ...o });
export const TEAM = [
  T("첫 쟁탈전", "arena", 70, 240, 36, "open", 0, 0, 1, 0.7, 7, 0.2, 0, 1),
  T("도심 동전 소동", "city", 95, 240, 42, "city", 0, 0, 2, 0.75, 6, 0.2, 0, 1),
  T("공장 옥상 쟁탈", "factory", 100, 240, 44, "city", 1, 0, 2, 0.8, 6, 0.25, 0, 2),
  T("궤도 갑판 혼전", "orbit", 105, 240, 46, "lanes", 1, 0, 3, 0.85, 5, 0.3, 0, 2),
  T("제국 대로 결투", "empire", 110, 240, 48, "gaps", 1, 1, 3, 0.9, 5, 0.3, 2, 2),
  T("전초기지 약탈", "outpost", 110, 210, 50, "gaps", 2, 0, 4, 0.95, 5, 0.35, 2, 2),
  T("주조장 코인 전쟁", "foundry", 115, 210, 52, "gaps", 2, 1, 4, 1, 4, 0.4, 3, 3),
  T("우주항 강탈", "spaceport", 115, 210, 54, "hard", 2, 1, 5, 1, 4, 0.4, 4, 3),
  T("금고 털이 경쟁", "vault", 115, 210, 56, "hard", 3, 0, 5, 1.05, 4, 0.45, 5, 3),
  T("비행기지 습격", "airbase", 120, 210, 58, "hard", 3, 1, 6, 1.1, 3, 0.5, 6, 3),
  T("설원 보급 쟁탈", "frost", 120, 180, 60, "hard", 3, 1, 7, 1.12, 3, 0.5, 7, 4),
  T("심해 돔 혼전", "ailsea", 120, 180, 60, "expert", 4, 0, 7, 1.15, 3, 0.55, 8, 4),
  T("숲의 코인 사냥", "ailwood", 125, 180, 62, "expert", 4, 1, 8, 1.2, 3, 0.6, 9, 4),
  T("폭풍 하늘 결전", "ailsky", 125, 180, 62, "expert", 5, 0, 9, 1.25, 2, 0.6, 10, 4),
  T("최강 편대와의 쟁탈", "empire", 125, 180, 64, "expert", 5, 0, 10, 1.3, 2, 0.65, 12, 4),
];

export const TAG_N = 15;
export const VAR = { team: { key: "tagA", list: TEAM, name: "팀 코인 쟁탈", short: "팀 쟁탈", icon: "🪙" }, pac: { key: "tagB", list: PAC, name: "팩맨식 코인 수집", short: "코인 수집", icon: "👾" } };

export const tagStars = (v, n) => records[`${VAR[v].key}:${n}`] | 0;
export const tagBest = (v, n) => records[`${VAR[v].key}s:${n}`] | 0;
export const tagUnlocked = (v, n) => n <= 1 || tagStars(v, n - 1) >= 1;
// 이번 판 기록: 별과 점수 중 더 좋은 것만 남긴다. 처음 통과했으면 true
export function tagSubmit(v, n, stars, score) {
  const k = `${VAR[v].key}:${n}`, ks = `${VAR[v].key}s:${n}`, first = stars >= 1 && !(records[k] >= 1);
  let ch = false;
  if (stars > (records[k] | 0)) { records[k] = stars; ch = true; }
  if (score > (records[ks] | 0)) { records[ks] = Math.round(score); ch = true; }
  if (ch) save();
  return { first, best: records[ks] | 0, newBest: ch };
}
