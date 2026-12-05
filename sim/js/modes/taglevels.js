// 드론 태그 = 거점 점령전 (링 3개). 15단계 난이도 표 + 기록·잠금 해제
//  기록(records): tagA:<n> = 그 단계에서 받은 최고 별(0~3, 1 이상이면 통과 → 다음 단계 열림), tagAs:<n> = 최고 점수(우리 팀 점수)
//  (예전 '팀 코인 쟁탈' 기록 키를 그대로 쓴다: 저장된 진행은 유지, 의미만 '링 점령전'으로 바뀜. 팩맨식 tagB 기록은 더 읽지 않는다)
import { records, save } from "../config.js";

// 전술: cap 점령 · hold 지키기(항상 켜짐) · hunt 사냥 · flank 옆길 우회 · ambush 매복 · bait 미끼 · (focus 집중 사격은 L.focus)
//  단계 값: map 맵 · target 이기는 점수 · time 제한(초) · R 링 반지름(m) · cap 한 기가 점령(0→1)하는 데 걸리는 초 · mv 가운데 링이 자리를 옮기는 주기(0 = 고정)
//  foes 적 수(우리 편은 나 + AI 3) · aces/jets 적 중 에이스·전투기 수 · rank 적 기준 계급 · skill 적 실력 배율 · tac 쓰는 전술 · focus 집중 사격 · swap 역할 바꾸는 주기(초)
const NAMES = ["첫 점령", "두 번째 링", "높은 곳의 링", "옥상 쟁탈", "움직이는 가운데", "옆구리를 노려라", "매복 경보", "빈틈 없는 수비", "미끼와 덫", "숨 막히는 맞불", "세 링 독점", "정예 편대", "빠른 이동 링", "그림자 사냥", "최강 점령군"];
const MAPS_BY_N = (n) => (n % 2 ? "tag_nexus" : "tag_roofs");
const L = (n) => {
  const k = n - 1;
  return {
    name: NAMES[k], map: MAPS_BY_N(n),
    target: 100 + 9 * n, time: n < 6 ? 210 : 200,
    R: Math.round(18 - k * 0.32), cap: +(5.2 - k * 0.14).toFixed(1),
    mv: n < 5 ? 0 : n < 9 ? 45 : n < 13 ? 35 : 28,
    foes: n <= 2 ? 3 : n <= 11 ? 4 : 5,
    aces: Math.max(0, Math.min(4, Math.floor((n - 2) / 3))), jets: n >= 10 ? 1 : 0,
    rank: Math.min(10, Math.round(0.5 + n * 0.62)), skill: +(0.62 + n * 0.045).toFixed(2),
    tac: n < 3 ? ["cap"] : n < 5 ? ["cap", "hunt"] : n < 8 ? ["cap", "hunt", "flank"] : n < 11 ? ["cap", "hunt", "flank", "ambush"] : ["cap", "hunt", "flank", "ambush", "bait"],
    focus: n >= 6, swap: n < 4 ? 0 : Math.round(40 - n * 1.6),
  };
};
export const TEAM = Array.from({ length: 15 }, (_, i) => L(i + 1));
export const TAG_N = 15;
export const TAC_NAME = { cap: "점령", hunt: "사냥", flank: "우회", ambush: "매복", bait: "미끼" };
export const VAR = { team: { key: "tagA", list: TEAM, name: "거점 점령전", short: "링 점령", icon: "◎" } };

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
