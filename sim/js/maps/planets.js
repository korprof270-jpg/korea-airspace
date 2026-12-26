// 행성마다 하나씩: 점령전 홀로그램 지도의 땅과 지역
//  · h(X, Z) 땅 높이(m, 반너비 1600) — 전장 지도(fleetwarmap.js SiegeView)와 지역 맵이 같은 함수를 쓴다
//  · R 지역: at 자리 · need 먼저 얻어야 하는 곳(하나라도, 빈 것은 상륙 지점에서 바로) · force 지키는 부대 · map 드론으로 들어가는 맵(없으면 함대만 싸운다)
import { PLANET as MARS } from "./mars.js";
import { PLANET as VENUS } from "./venus.js";
import { MERCURY, EARTH } from "./inner.js";
import { JUPITER, SATURN, NEPTUNE } from "./outer.js";

export const PLANETS = { 0: MERCURY, 1: VENUS, 2: EARTH, 3: MARS, 4: JUPITER, 5: SATURN, 6: NEPTUNE };
