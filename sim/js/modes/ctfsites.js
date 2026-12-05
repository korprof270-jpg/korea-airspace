// 깃발뺏기 장소 자료: 전용 맵(maps/ctf_*.js)이 정의에 직접 담은 설계 배치(arena)를 읽는 얇은 창구
//  예전의 '맵마다 어려운 장소 7~9곳' 표는 없어졌다 — 깃발은 이제 두 진영의 받침에 늘 서 있고, 맵이 대칭으로 설계해 둔 자리가 곧 장소다
//  arena = { kind:"ctf", bases:[팀0, 팀1] 각 { flag:[x,y,z] 받침 위 바닥, r 귀환 반경, spawns:[[x,y,z]..] 출격 자리, fwd:[..] 전진 패드, nest:[..] 가드 둥지, appr:[x,y,z] 진입 길목 },
//            mid:[x,y,z] 한가운데, lane:[[x,y,z]..] 가운데·좌·우 길, pick:[[x,y,z,type]..] 대칭 아이템 }
import { MAPS, CTF_MAPS, TAG_MAPS } from "../maps/index.js";

export const ctfMapIds = () => CTF_MAPS.map((m) => m.id);
export const hasSites = (id) => !!(MAPS[id] && MAPS[id].arena && MAPS[id].arena.kind === "ctf");
export const arenaOf = (id) => (hasSites(id) ? MAPS[id].arena : null);

// 드론 태그 전용 경기장 (maps/tag_*.js 의 arena: { kind:"tag", zones:[{p:[x,y,z], alt?:[[x,y,z]..]}], spawns:[팀0 출격 자리들, 팀1 ..] })
export const tagMapIds = () => TAG_MAPS.map((m) => m.id);
export const tagArenaOf = (id) => (MAPS[id] && MAPS[id].arena && MAPS[id].arena.kind === "tag" ? MAPS[id].arena : null);
