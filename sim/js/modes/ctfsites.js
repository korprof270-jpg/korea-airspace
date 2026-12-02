// 깃발뺏기 · 깃발 장소: 맵마다 '어렵게 들어가는' 곳 2~4곳 (터널 속·다리 밑·격납고 안·좁은 첨탑 꼭대기·슬롯 협곡)
//  SITES[맵 id] = [{ n: 이름, p: [x, y, z] 깃발 자리, path: [[x, y, z], ...] 바깥 열린 하늘 → 깃발로 들어가는 길 }]
//   · tools/dev/ctf-check.cjs 의 --author 가 프리스타일 통과 지점(w.gaps)·구조물 틈을 훑어 고른 뒤 손으로 추린 표 (사람이 다시 손봐도 된다)
//   · 경기 시작 때 resolveSites 가 막힘·시야를 다시 확인하고, 깨진 곳은 빼고, 모자라면 autoSites 가 같은 기준으로 채운다
//  autoSites: 표가 없는 맵용 자동 고르기 — w.gaps(이름 있는 틈새) 중 머리 위가 덮이고 옆이 좁은 곳 + 바깥으로 이어지는 길
import * as THREE from "../../vendor/three.module.min.js";

const V = THREE.Vector3;
const UP = new V(0, 1, 0);
const _a = new V(), _b = new V(), _d = new V();

// 맵 크기에 맞춘 장소 수: 작은 맵 2 · 보통 3 · 큰 맵(반경 360 이상) 4
export const siteCount = (size) => (size < 200 ? 2 : size < 360 ? 3 : 4);

export const SITES = {
  city: [
    { n: "역사 통과", p: [0,15.7,-90], path: [[3.8,15.7,-80.8]] },
    { n: "아케이드 시장", p: [-120,5,120], path: [[-130,19,120], [-130,5,120]] },
    { n: "골조 빌딩 관통", p: [108,9.3,-120], path: [[118,9.3,-120]] },
  ],
  canyon: [
    { n: "끼인 바위 아래", p: [79.9,11.6,-218.6], path: [[86,11.6,-210.6]] },
    { n: "폭포 뒤 통로", p: [-94.5,32,15], path: [[-94.5,32,5]] },
    { n: "대성당 천연 다리", p: [135.6,26,-131.2], path: [[132.9,26,-121.5]] },
    { n: "댐 수문", p: [2.6,39,276.8], path: [[10.8,39,271.2]] },
  ],
  factory: [
    { n: "기관고 관통", p: [-160,5,226], path: [[-184,5,226]] },
    { n: "탱크 사이", p: [71,8,-70], path: [[74.8,8,-60.8]] },
    { n: "사장교 주탑 사이", p: [193,19,92], path: [[203,19,92]] },
    { n: "어시장 천막 아래", p: [-156,2.3,-118.4], path: [[-156,2.3,-128.4]] },
  ],
  arena: [
    { n: "리브 터널", p: [0,3.2,57], path: [[-9.2,3.2,53.2]] },
    { n: "후프 스택", p: [-40,16,19], path: [[-40,16,9]] },
  ],
  snow: [
    { n: "눈사태 방지 터널", p: [-70,3.3,112.8], path: [[-66.2,3.3,122.1]] },
    { n: "끼인 얼음 아래", p: [-148.2,63.7,-37], path: [[-143.2,63.7,-28.4]] },
    { n: "종탑 통과", p: [72.5,19.5,186], path: [[62.5,19.5,186]] },
    { n: "산장 식당 테라스", p: [103,61.9,-24], path: [[103,61.9,-14]] },
  ],
  island: [
    { n: "용암 동굴 입구", p: [-87.2,37.2,-136.9], path: [[-80.2,37.2,-144]] },
    { n: "격납고 관통", p: [146,5.3,-20], path: [[146,5.3,-36]] },
    { n: "거석 돌문", p: [89.6,18.2,65.6], path: [[111.8,18.2,74.8]] },
    { n: "신전의 문", p: [-120,9,115], path: [[-120,9,125]] },
  ],
  moon: [
    { n: "온실 통로 아래", p: [-105.8,3,75.7], path: [[-115.2,3,79]] },
    { n: "용암 동굴 관통", p: [257.1,-1,105.4], path: [[261.9,-1,114.2]] },
    { n: "갠트리 관통", p: [105,42.9,92], path: [[105,42.9,82]] },
    { n: "전파 접시 아래", p: [15.4,51.5,-256.2], path: [[25.4,51.5,-256.2]] },
  ],
  orbit: [
    { n: "격납고 터널", p: [-122,5.5,-195], path: [[-112,5.5,-195]] },
    { n: "고리문 통과", p: [120.3,14,61.3], path: [[115.7,14,70.2]] },
    { n: "캣워크 다리 아래", p: [-97.1,11,-45], path: [[-87.9,11,-41.2]] },
  ],
  empire: [
    { n: "에이아의 심장실 관통", p: [0,77,-62], path: [[-6.1,77,-76.8]] },
    { n: "적층 공장 터널", p: [-82,5,196], path: [[-106,5,196]] },
    { n: "용광로 구덩이 강하", p: [175,-3,72], path: [[170,-3,63.3]] },
  ],
  airbase: [
    { n: "급수탑 다리 사이", p: [45,6.5,-185], path: [[35,6.5,-185]] },
    { n: "격납고 뒷문", p: [-200,5,-112], path: [[-200,5,-122]] },
    { n: "격납고 관통", p: [-35,6.8,-62], path: [[-35,6.8,-52]] },
  ],
  ail: [
    { n: "합창당 기둥 사이", p: [0,7.3,-20], path: [[0,7.3,-10]] },
    { n: "알 둥지 아치 아래", p: [220,11.8,4], path: [[215.2,11.8,12.8]] },
    { n: "뿌리 다리 아치 아래", p: [0,3.7,114], path: [[0,3.7,124]] },
  ],
  outpost: [
    { n: "서쪽 격납고 굴 관통", p: [-38,20,-73], path: [[-38,20,-97]] },
    { n: "동쪽 봉쇄 다리 트러스 관통", p: [130,42.5,29], path: [[130,56.5,39], [130,42.5,39]] },
    { n: "곁협곡 암석 아치 밑", p: [65.7,17.7,170], path: [[65.7,17.7,160]] },
  ],
  vault: [
    { n: "모서리 탐조등 탑 관통", p: [141.4,28.7,141.4], path: [[130.1,28.7,152.7]] },
    { n: "코어 저장고 관문", p: [-38.2,10,0], path: [[-28.2,10,0]] },
    { n: "북문 통과", p: [0,6.5,-200], path: [[0,6.5,-210]] },
  ],
  foundry: [
    { n: "장갑판 천막", p: [-78,6.5,107], path: [[-94,6.5,107]] },
    { n: "고로 출선구 보 밑", p: [160,6.5,-30], path: [[150,6.5,-30]] },
    { n: "철도 터널", p: [88,5.3,-180], path: [[54,5.3,-180]] },
  ],
  spaceport: [
    { n: "엘리베이터 동문 터널", p: [48,6,-45], path: [[64,6,-45]] },
    { n: "부두 크레인 다리 사이", p: [-10,9,176], path: [[-10,9,166]] },
    { n: "2번(중앙) 발사대 받침 밑 화염 도랑", p: [-135,2.7,-150], path: [[-147.8,2.7,-140.4]] },
  ],
  aildune: [
    { n: "묻힌 함선 갈비 속 · 동쪽", p: [208,19.1,168], path: [[218,19.1,168]] },
    { n: "쓰러진 결정 밑", p: [-146,-19.5,30.7], path: [[-137,-19.5,35]] },
    { n: "묻힌 함선 갈비 속 · 북쪽", p: [83.5,17.9,-206], path: [[88.4,17.9,-190.8]] },
  ],
  ailsea: [
    { n: "둑길 뼈 아치 · 서쪽", p: [-172.1,9.4,25], path: [[-172.9,9.4,15]] },
    { n: "둑길 뼈 아치 · 동쪽", p: [74.6,9.8,-89.4], path: [[67.8,9.8,-82]] },
    { n: "등불 문 아래", p: [0,12,132.8], path: [[0,12,122.8]] },
  ],
  ailwood: [
    { n: "통나무 굴", p: [-205,9.6,62], path: [[-206.1,9.6,71.9]] },
    { n: "옹이구멍", p: [-28.5,71.1,-20.4], path: [[-37.9,71.1,-23.8]] },
    { n: "덩굴다리 밑", p: [81.2,72.8,-28], path: [[71.7,72.8,-25]] },
  ],
  ailsky: [
    { n: "척수관 입구", p: [-57.5,54.7,-59.2], path: [[-53.6,54.7,-49.9]] },
    { n: "등대 고리", p: [201,26.5,132], path: [[204.8,26.5,122.8]] },
    { n: "뼈 다리 아치 아래", p: [76,16.8,-190.4], path: [[66,16.8,-189.4]] },
  ],
  frost: [
    { n: "뚫린 건물", p: [150,5,70], path: [[150,5,60]] },
    { n: "격납고 뒷문", p: [-70,5,-58], path: [[-70,5,-68]] },
    { n: "얼음 다리 아래", p: [-127.5,10,96.1], path: [[-122.7,10,104.8]] },
  ],
};

// 깃발 장소를 고를 수 있는 맵인지 (메뉴용: 표가 있는 맵)
export const hasSites = (id) => !!(SITES[id] && SITES[id].length >= 2);

// 어려운 정도: 머리 위가 덮였는지(+3), 옆 8방향 중 12 m 안에 막힌 쪽 수(×0.5)
export function hardness(w, p) {
  const col = w.col;
  let s = 0;
  const up = col.raycast(p, UP, 36, 1, 0.3);
  if (up > 0) s += 3;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    _d.set(Math.cos(a), 0, Math.sin(a));
    const h = col.raycast(p, _d, 12, 1, 0.3);
    if (h > 0) s += 0.5;
  }
  return s;
}

// 열린 하늘인지: 위로 26 m 가 비어 있다
const openSky = (w, p) => !w.col.blocked(p, 2.2) && w.col.raycast(p, UP, 26, 1.5, 1.2) < 0;
const clear = (w, a, b) => w.col.visible(a, b, 1) && w.col.visible(_a.copy(a).add(_b.set(0, 1.2, 0)), _b.add(b), 1);

// p 에서 바깥 열린 하늘로 나가는 길 (깃발 쪽 → 바깥 순서로 찾고, 바깥 → 깃발 순서로 돌려준다). 못 찾으면 null
export function findPath(w, p, prefer = null) {
  const col = w.col, lim = w.size - 20;
  const ok = (q) => Math.abs(q.x) < lim && Math.abs(q.z) < lim && !col.blocked(q, 2.2) && q.y > w.h(q.x, q.z) + 3 && q.y < w.ceiling - 10;
  const dirs = [];
  if (prefer) { dirs.push(prefer.clone().setY(0).normalize(), prefer.clone().setY(0).normalize().negate()); }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; dirs.push(new V(Math.cos(a), 0, Math.sin(a))); }
  // 한 번 꺾기까지
  for (const D of [10, 16, 24, 34, 46]) for (const d of dirs) {
    const A = new V().copy(p).addScaledVector(d, D);
    if (!ok(A) || !clear(w, p, A)) continue;
    if (openSky(w, A)) return [A];
    const up = A.clone(); up.y += 14;
    if (ok(up) && clear(w, A, up) && openSky(w, up)) return [up, A];
  }
  for (const D of [8, 14, 20]) for (const d of dirs) {
    const B = new V().copy(p).addScaledVector(d, D);
    if (!ok(B) || !clear(w, p, B)) continue;
    for (const D2 of [12, 20, 30]) for (const d2 of dirs) {
      if (d2.dot(d) < -0.3) continue;
      const A = new V().copy(B).addScaledVector(d2, D2);
      if (ok(A) && clear(w, B, A) && openSky(w, A)) return [A, B];
    }
  }
  return null;
}

// 깃발 자리 다듬기: 막혔으면 둘레로 조금 옮기고, 지면에서 5 m 이상 띄운다(AI 드론이 지면 회피로 떠오르는 높이 안쪽)
function settle(w, p) {
  const col = w.col, q = p.clone();
  const gy = w.h(q.x, q.z);
  if (q.y < gy + 5) { const t = q.clone(); t.y = gy + 5; if (!col.blocked(t, 1.8) && col.visible(q, t, 1)) q.copy(t); }
  if (!col.blocked(q, 1.8)) return q;
  for (const r of [1.5, 3, 4.5]) for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    for (const dy of [0, 1.5, -1.5, 3]) { const t = new V(q.x + Math.cos(a) * r, q.y + dy, q.z + Math.sin(a) * r); if (!col.blocked(t, 1.8) && t.y > w.h(t.x, t.z) + 2) return t; }
  }
  return null;
}

// 표의 한 곳을 확인: 깃발 자리가 비었고, 길의 각 구간이 서로 보이며, 길 첫 점이 열린 하늘이면 장소 객체
function check(w, s) {
  const col = w.col, p = new V(...s.p), path = (s.path || []).map((q) => new V(...q));
  if (col.blocked(p, 1.5) || !path.length) return null;
  const all = [...path, p];
  for (let i = 0; i < all.length - 1; i++) if (!col.visible(all[i], all[i + 1], 1)) return null;
  if (col.blocked(path[0], 2)) return null;
  return { name: s.n, kind: kindOf(s.n), pos: p, path };
}

// 이 판의 장소 목록 (Vector3). 표 → 확인, 모자라면 자동 고르기로 채운다
// reach(q): 진입로 첫 점이 본 비행 구역(하늘길)에 이어지는지 (없으면 확인하지 않는다)
export function resolveSites(w, mapId, reach = null) {
  const want = siteCount(w.size), out = [], ok = (r) => r && (!reach || reach(r.path[0]));
  for (const s of SITES[mapId] || []) { const r = check(w, s); if (ok(r)) out.push(r); }
  // 모자라면: 틈새 자동 고르기 → 기준을 낮춰 다시 → 구조물 아래를 무작위로 훑기 → (그래도 없으면) 열린 하늘 아무 곳
  const fill = (L) => { for (const r of L) { if (out.length >= want) break; if (ok(r)) out.push(r); } };
  if (out.length < 2) fill(autoSites(w, want, out));
  if (out.length < 2) fill(autoSites(w, want, out, { min: 1.5, gap: 0.25 }));
  if (out.length < 2) fill(sampleSites(w, want, out));
  if (out.length < 2) fill(sampleSites(w, want, out, true));
  return out;
}

// 무작위로 훑어 머리 위가 덮인 곳(hard=false 면 아무 열린 곳)을 고른다. 고정 씨앗이라 같은 맵이면 같은 결과
export function sampleSites(w, n, have = [], open = false) {
  const col = w.col, lim = w.size * 0.7, out = [], p = new V();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900 && out.length < n; i++) {
    p.set((rnd() * 2 - 1) * lim, 0, (rnd() * 2 - 1) * lim);
    p.y = w.h(p.x, p.z) + 5 + rnd() * 10;
    if (p.y > w.ceiling - 12 || col.blocked(p, 2)) continue;
    if (!open && hardness(w, p) < 4) continue;
    if ([...have, ...out].some((s) => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < w.size * 0.3)) continue;
    const path = open ? [p.clone().add(new V(0, 6, 0))] : findPath(w, p, null);
    if (!path || (open && col.blocked(path[0], 2))) continue;
    out.push({ name: open ? "공터" : "구조물 아래", kind: open ? "열린 곳" : "구조물 밑", pos: p.clone(), path });
  }
  return out;
}

// 자동 고르기: 이름 있는 틈새(w.gaps) 중 어려운 곳부터, 서로 멀리, 맵 가장자리(진영 자리)는 피해서
export function autoSites(w, n, have = [], o = {}) {
  const lim = w.size * 0.74, minGap = w.size * (o.gap || 0.42), cand = [];
  for (const g of w.gaps) {
    if (Math.abs(g.pos.x) > lim || Math.abs(g.pos.z) > lim || g.pos.y > w.ceiling - 20) continue;
    const p = settle(w, g.pos);
    if (!p) continue;
    const sc = hardness(w, p) + (Math.min(g.w, g.h) < 14 ? 1 : 0);
    if (sc < (o.min ?? 3)) continue;
    cand.push({ g, p, sc });
  }
  cand.sort((a, b) => b.sc - a.sc);
  const out = [];
  for (const c of cand) {
    if (out.length >= n) break;
    if ([...have, ...out].some((s) => Math.hypot(s.pos.x - c.p.x, s.pos.z - c.p.z) < minGap)) continue;
    const fwd = new V(0, 0, -1).applyQuaternion(c.g.q);
    const path = findPath(w, c.p, fwd);
    if (!path) continue;
    out.push({ name: c.g.name, kind: kindOf(c.g.name), pos: c.p, path, score: c.sc });
  }
  return out;
}

// 이름으로 장소 종류 짐작 (HUD 표시용)
export function kindOf(name) {
  if (/터널|굴|동굴|척수관|구멍|공동/.test(name)) return "터널";
  if (/격납고|창고|심장실|합창당|조립동|기관고|시장|천막|건물|역사/.test(name)) return "건물 안";
  if (/탐조등 탑|종탑|첨탑|통신탑/.test(name)) return "첨탑";
  if (/다리|트러스|트레슬|고가/.test(name)) return "다리 밑";
  if (/협곡|틈|사이|갈비|도랑/.test(name)) return "좁은 틈";
  if (/문|아치|고리/.test(name)) return "관문";
  return "구조물 밑";
}
