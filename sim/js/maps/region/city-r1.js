// 지역 맵(작성 중 임시): 네온 시티 외곽
const DEF = { id: "city_r1", name: "네온 시티 외곽", desc: "", size: 280, ceiling: 160, seed: 71, env: { night: true }, spawn: { pos: [-200, 0.4, 190], yaw: 0 }, build(w) { w.col.setTerrain(() => 0); w.ground(0x343a36, "grass", 10); }, combat: { blue: [-200, 200], red: [190, -190], depots: [] } };
export default DEF;
