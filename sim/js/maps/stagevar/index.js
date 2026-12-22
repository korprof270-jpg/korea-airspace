// 돌파 작전 단계별 변형 · 맵별 8단계 표 목록 (작성법: docs/map-redesign.md "단계별 변형 작성법" · 작전 15단계와의 매핑: "15단계 매핑")
//  지역 맵 표도 여기에(키 = 지역 맵 id, 예 city_r1: ops 키는 작전 번호 또는 묶음 안 순서)
//  맵 하나 = export 하나({ K, ops: { 1: {...}, ..., 8: {...} } }), 진영마다 파일 하나(earth · machine · ail) — 파일 수 제한 때문에 묶었다.
//  여기에는 import 한 줄과 TABLES 칸 하나만 더한다. 표가 없는 맵은 stagevar.js 의 autoStage() 가 자동으로 만든다
import { city, canyon, factory, snow, island, moon, airbase, frost } from "./earth.js";
import { empire, orbit, outpost, vault, foundry, spaceport } from "./machine.js";
import { ail, aildune, ailsea, ailwood, ailsky } from "./ail.js";
import { city_r2, canyon_r2, airbase_r2, island_r2 } from "./region-r2.js";

export const TABLES = {
  city,
  canyon,
  empire,
  factory,
  snow,
  island,
  moon,
  aildune,
  ailsea,
  ailwood,
  ailsky,
  airbase,
  orbit,
  outpost,
  vault,
  foundry,
  spaceport,
  frost,
  ail,
  city_r2,
  canyon_r2,
  airbase_r2,
  island_r2,
};
