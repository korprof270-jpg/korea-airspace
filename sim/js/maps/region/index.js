// 돌파 작전 지역 맵 목록 (V1.85~): 작전 묶음(1~5 / 6~7 / 8~12)마다 기본맵과 같은 테마의 새 지역 맵
//  · 일반 맵 목록(MAP_LIST · 메뉴)에는 넣지 않는다. maps/index.js 가 MAPS 에만 더해 id 로 찾을 수 있게 한다
//  · 맵을 더할 때는 import 한 줄 + REGION_MAPS 칸 하나만 (여러 작업자가 동시에 고치는 곳)
import cityR1 from "./city-r1.js";
import cityR2 from "./city-r2.js";
import cityR3 from "./city-r3.js";
import canyonR1 from "./canyon-r1.js";
import canyonR2 from "./canyon-r2.js";
import canyonR3 from "./canyon-r3.js";
import airbaseR1 from "./airbase-r1.js";
import airbaseR2 from "./airbase-r2.js";
import airbaseR3 from "./airbase-r3.js";
import islandR1 from "./island-r1.js";
import islandR2 from "./island-r2.js";
import islandR3 from "./island-r3.js";
import { GRAFT_MAPS } from "./graft.js";

export const REGION_MAPS = {
  [cityR1.id]: cityR1,
  [cityR2.id]: cityR2,
  [cityR3.id]: cityR3,
  [canyonR1.id]: canyonR1,
  [canyonR2.id]: canyonR2,
  [canyonR3.id]: canyonR3,
  [airbaseR1.id]: airbaseR1,
  [airbaseR2.id]: airbaseR2,
  [airbaseR3.id]: airbaseR3,
  [islandR1.id]: islandR1,
  [islandR2.id]: islandR2,
  [islandR3.id]: islandR3,
  ...GRAFT_MAPS,   // V2.59: 나머지 14개 기본맵의 지역 맵 34개 (값: modes/regionplan.js)
};
// id 로 지역 맵 찾기 (없으면 null)
export const regionMap = (id) => REGION_MAPS[id] || null;
