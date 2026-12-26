// 맵 목록
import factory from "./factory.js";
import city from "./city.js";
import canyon from "./canyon.js";
import arena from "./arena.js";
import snow from "./snow.js";
import island from "./island.js";
import moon from "./moon.js";
import orbit from "./orbit.js";
import empire from "./empire.js";
import airbase from "./airbase.js";
import ail from "./ail.js";
import frost from "./frost.js";
import outpost from "./outpost.js";
import vault from "./vault.js";
import foundry from "./foundry.js";
import spaceport from "./spaceport.js";
import aildune from "./aildune.js";
import ailsea from "./ailsea.js";
import ailwood from "./ailwood.js";
import ailsky from "./ailsky.js";
import stadium from "./stadium.js";

export const MAP_LIST = [city, canyon, factory, arena, snow, island, moon, orbit, empire, airbase, ail, outpost, vault, foundry, spaceport, aildune, ailsea, ailwood, ailsky, frost, stadium];
import { addSubjects } from "./extra-subjects.js";
addSubjects(MAP_LIST);
import { applyRoutes } from "./tracking-routes.js";
applyRoutes(MAP_LIST);   // 비행 피사체의 경로를 구조물 사이를 꿰는 것으로 바꾼다 (목록 순서·id 는 그대로)
import { applyInfil } from "./infil-routes.js";
applyInfil(MAP_LIST);   // 구조물 틈새를 꿰는 침투·탈출 코스를 각 맵 tracks 끝에 붙인다
export const MAPS = Object.fromEntries(MAP_LIST.map((m) => [m.id, m]));
// 드론 리그 스타디움은 맵 고르기 목록에서 뺀다 (사용자 요청). 숨긴 기지전(AOS) 코드가 쓰므로 MAPS 에는 남긴다
const HIDDEN = new Set(["stadium"]);
for (let i = MAP_LIST.length - 1; i >= 0; i--) if (HIDDEN.has(MAP_LIST[i].id)) MAP_LIST.splice(i, 1);
// 돌파 작전 지역 맵(maps/region/): id 로 찾을 수 있게 MAPS 에만 더한다. MAP_LIST(메뉴 목록)에는 넣지 않는다
import { REGION_MAPS } from "./region/index.js";
for (const [id, m] of Object.entries(REGION_MAPS)) if (!MAPS[id]) MAPS[id] = m;
// 점령전 지역 맵(행성마다 한 파일)
import { MARS_MAPS } from "./mars.js";
import { VENUS_MAPS } from "./venus.js";
import { MERC_MAPS, EARTH_MAPS } from "./inner.js";
import { JUP_MAPS, SAT_MAPS, NEP_MAPS } from "./outer.js";
for (const m of [...MARS_MAPS, ...VENUS_MAPS, ...MERC_MAPS, ...EARTH_MAPS, ...JUP_MAPS, ...SAT_MAPS, ...NEP_MAPS]) MAPS[m.id] = m;

// 깃발뺏기·드론 태그 전용 경기장: 메뉴 목록(MAP_LIST)에는 넣지 않고 각 모드 설정 화면이 id 로 고른다
import { ctfRidge, ctfYard, tagNexus, tagRoofs } from "./arenas.js";
export const CTF_MAPS = [ctfRidge, ctfYard], TAG_MAPS = [tagNexus, tagRoofs];
for (const m of [...CTF_MAPS, ...TAG_MAPS]) MAPS[m.id] = m;

// 팀 파이트 전용 경기장: 메뉴 목록(MAP_LIST)에는 넣지 않고 팀 파이트 설정 화면이 이 목록만 보여 준다 (좌우 대칭 · tf 설정 포함)
import tfHall from "./tf_hall.js";
import tfPlaza from "./tf_plaza.js";
import svFrontier from "./sv_frontier.js";
// 서바이벌은 단일 맵(변경 지대 · 숨은 기지 수색, modes/svhunt.js)만 쓴다. 예전 두 경기장은 id 로만 남긴다(점검 도구)
export const TF_MAP_LIST = [svFrontier];
for (const m of [svFrontier, tfHall, tfPlaza]) MAPS[m.id] = m;

// 레이싱 전용 맵·비행훈련 전용 훈련장 (index.js): 메뉴 목록(MAP_LIST)에는 넣지 않고 레이싱·비행훈련 설정 화면이 이 목록을 쓴다
import raceCliff from "./race_cliff.js";
import raceCity, { circuit as raceCircuit } from "./race_city.js";
import raceVolcano from "./race_volcano.js";
import raceGlacier from "./race_glacier.js";
import raceAlien from "./race_alien.js";
import raceIndustrial, { warship as raceWarship } from "./race_industrial.js";
import { trainField, trainTrack, trainTower } from "./trainings.js";
const RACE_MAP_LIST = [raceCircuit, raceWarship, raceCliff, raceCity, raceVolcano, raceGlacier, raceAlien, raceIndustrial];
const TRAIN_MAP_LIST = [trainField, trainTrack, trainTower];
export { RACE_MAP_LIST, TRAIN_MAP_LIST };
for (const m of [...RACE_MAP_LIST, ...TRAIN_MAP_LIST]) MAPS[m.id] = m;
// 자유 레이싱은 맵 전체를 도는 큰 코스만 쓴다 (예전 짧은 코스 tracks 는 이야기 임무용)
import { RACE_LONG } from "./racelong.js";
for (const [id, c] of Object.entries(RACE_LONG)) if (MAPS[id]) MAPS[id].courses = c;
MAPS.race_warship.courses = MAPS.race_warship.tracks.slice().reverse();   // 적 기함은 선체를 뚫고 지나는 짜인 코스 그대로
export const RACE_MAPS = [...RACE_MAP_LIST, ...MAP_LIST].filter((m) => m.courses);
