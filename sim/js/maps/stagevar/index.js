// 돌파 작전 단계별 변형 · 맵별 8단계 표 목록 (작성법: docs/map-redesign.md "단계별 변형 작성법")
//  맵 하나 = 파일 하나(maps/stagevar/<맵 id>.js, export default { K, ops: { 1: {...}, ..., 8: {...} } }).
//  여기에는 import 한 줄과 TABLES 칸 하나만 더한다. 표가 없는 맵은 stagevar.js 의 autoStage() 가 자동으로 만든다
import city from "./city.js";
import canyon from "./canyon.js";
import empire from "./empire.js";

export const TABLES = {
  city,
  canyon,
  empire,
};
