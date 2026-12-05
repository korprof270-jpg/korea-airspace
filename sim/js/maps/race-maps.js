// 레이싱 전용 맵(race_*.js)과 비행훈련 전용 훈련장(train_*.js) 목록 — index.js 가 MAPS 에 더한다 (MAP_LIST 메뉴 목록에는 넣지 않는다)
import raceCliff from "./race_cliff.js";
import raceCity from "./race_city.js";
import raceVolcano from "./race_volcano.js";
import raceGlacier from "./race_glacier.js";
import raceAlien from "./race_alien.js";
import raceIndustrial from "./race_industrial.js";
import trainField from "./train_field.js";
import trainTrack from "./train_track.js";
import trainTower from "./train_tower.js";

export const RACE_MAP_LIST = [raceCliff, raceCity, raceVolcano, raceGlacier, raceAlien, raceIndustrial];
export const TRAIN_MAP_LIST = [trainField, trainTrack, trainTower];
