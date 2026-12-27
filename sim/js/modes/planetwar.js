// 점령전: 행성의 지역 하나를 드론으로 빼앗는다 (maps/mars.js · venus.js 의 지역 맵. 전장 지도에서 내 함대가 지역에 닿으면 들어온다)
//  · 진지 셋을 차례로 무너뜨린다: 진지마다 포탑 + 지휘소. 둘 다 부수면 살아남은 수비대는 다음 진지로 물러난다
//  · 하늘에는 내 함대가 떠서 진지를 두들긴다. 살아 있는 포탑·함선이 함대 병력을 계속 깎고, 바닥나면 퇴각한다. 이긴 뒤 남은 병력은 전쟁 지도로 이어진다
//  · 중간에 적 증원(근처에 적 함대가 있을 때) · 아군 증원(동맹 함대가 있고 우리가 밀릴 때)이 워프 관문으로 들어온다
//  · 적 함대가 처음부터 진지 너머 하늘에 떠 있다(_foeIn). 우리 함대와 포를 주고받으며 진지가 무너질 때마다 뒤로 물러나고, 둘째 · 셋째 진지와 보스 때 워프로 더 온다. 쏴서 떨어뜨릴 수 있다
//  · 진지를 모두 얻으면 보스. 전쟁 차수가 오르면 둘째 · 셋째 보스가 뒤따라 나온다
//  · 작전(pw.op): front 정면 돌파(위의 순서) · sup 보급 끊기 · hunt 지휘관 암살 (planetops.js Raid · Hunt). 뒤의 둘은 phase "op" 하나로 끝까지 간다
//  cfg.pw = { p, r, i, lv, nm, ra(내 함대 병력 비율), ships, nat, ally: 이름|"", foe: 적 증원 여부, got: [얻은 지역 번호], need: 지역 번호가 끝판인가 }
import * as THREE from "../../vendor/three.module.min.js";
import { CombatMode } from "./combatmode.js";
import { registerMode } from "../session.js";
import { drawCombatHud } from "../combathud.js";
import { BossBrain } from "./bossbrain.js";
import { buildSite } from "./strikesites.js";
import { tierInfo } from "./strikerun.js";
import { Ops, TANK, Raid, Hunt } from "./planetops.js";
import { hullGeo, shipHull } from "../fleetwarmap.js";

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), _a = new V3(), _b = new V3(), _q = new THREE.Quaternion(), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
const LIVES = 5, FLEE = 0.15, WARN = 0.3, SHIP = new Set(["frigate", "destroyer", "cruiser", "carrier"]), LEN = { flag: 88, bat: 70, cru: 50, des: 34, car: 66 }, BLUE = 0x7fd4ff, RED = 0xff8458;
const EN_NM = { cru: "적 순양함", des: "적 구축함", bat: "적 전함", car: "적 항공모함" }, EN_HP = { cru: 720, des: 430, bat: 1300, car: 1100 };
const WHO = { c: ["서하린", "#9fe8ff"], o: ["윤채아", "#ffd6a0"] };
// 지역마다 첫 통신 (서하린은 반말, 윤채아는 존댓말)
const HELLO = [
  ["모래 언덕 뒤에 전차가 숨어 있어. 높이 뜨면 먼저 맞으니까 능선 따라 낮게 가.", "관측소부터 치면 적이 우리 함대를 잘 못 봅니다."],
  ["절벽 턱을 봐. 포탑이 위에서 내려다보고 있어.", "저격 로봇이 바위 뒤에 있습니다. 한자리에 오래 서 있지 마세요."],
  ["여기 사람이 살던 데야. 건물 사이로 숨어들면 놈들도 못 맞혀.", "방패 든 놈은 뒤로 돌아가야 뚫립니다."],
  ["구덩이 안으로 내려가야 해. 아래쪽 포격 로봇부터 조심하고.", "중전차는 뒤쪽 장갑이 얇습니다."],
  ["조선소가 돌아가고 있어. 배가 더 나오기 전에 끊자.", "함선은 배 밑이 비어 있습니다. 아래로 붙으세요."],
  ["화구 안이 본거지야. 들어가는 틈은 여기 하나뿐이고.", "다 모여 있습니다. 진지 셋을 먼저 비우고 요새로 가죠."],
];

export class PlanetWarMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg); const w = (this.pw = cfg.pw || { p: 3, r: 0, lv: 1, nm: "내 함대", ra: 1, got: [] }); this.sg = session.map.siege; this.lv = Math.max(1, w.lv | 0); this.fr = clamp(w.ra ?? 1, 0.26, 1); this.fr0 = this.fr; this.fleeAt = Math.min(FLEE, this.fr0 * 0.5);
    // 보스 조종기(bossbrain.js)가 읽는 값
    this.tier = tierInfo(this.lv >= 9 ? "hard" : "normal"); this.op = { n: clamp(6 + this.lv * 2, 6, 24), diff: this.lv > 2 ? "hard" : "normal", hp: 1, cnt: 1 }; this.si = 2; this.seed = (w.seed | 0) || Math.floor(Math.random() * 1e9); this.wave = 1; this.gim = null; this.extras = []; this.brains = [];
    this.hpK = 0.9 + this.lv * 0.09; this.lives = LIVES; this.kills = 0; this.pi = -1; this.phase = "in"; this.gates = []; this.fleet2 = []; this.msgs = []; this.ev = {}; this.over = null; this.left = false; this.fxT = 0; this.wreck = []; this.pts = this.sg.pts.map((p) => ({ ...p, T: [], U: [], done: false }));
    this.duration = 3600; this.title = cfg.title || session.map.name;
  }
  start() {
    const s = this.s, w = s.world; s.slowMo = () => {}; const c = this.initCombat({ onKill: (a, k) => this._onKill(a, k), onDamage: (a, n, k) => this._onDmg(a, n, k), spawnPoint: (a) => this._spawn(a), botGoal: (a) => this._goal(a) });
    c.units.seen = { has: () => true, add() {} };   // 적 종류 설명 줄은 끈다
    this.dm0 = c.diff.dmg * 0.72 * (1 + Math.min(0.8, this.lv * 0.05)); c.diff = { ...c.diff, dmg: 0.82 * c.diff.dmg * 0.72 * (1 + Math.min(0.8, this.lv * 0.05)) };
    const sp = s.map.spawn; this.home = new V3(...sp.pos); this.placePlayer(this.home, sp.yaw * Math.PI / 180); this.cur = this.home.clone();
    // 진지: 시설 · 포탑 · 지휘소
    this.offs = []; const got = this.pw.got || [], fort = this.sg.boss.fort;
    this.pts.forEach((p, i) => {
      p.v = new V3(p.x, w.h(p.x, p.z), p.z); const nx = this.pts[i + 1] || this.sg.boss, ang = Math.atan2(nx.x - p.x, nx.z - p.z); p.ang = ang; this.offs.push(buildSite(w, p.v, p.site, ang, 1, null));
      let L = p.tur; if (fort && got.includes(1)) L = L.slice(0, -1); const add = Math.min(2, Math.floor((this.lv - 1) / 3)), fo = (w.forts || [])[i], tops = fo ? fo.tops.slice(0, add + 2 + (i > 0 ? 1 : 0)) : [];
      for (const t of tops) { const a = c.spawnTurret(t.x, t.z, 1, { name: t.gate ? "성문 포탑" : "성벽 포탑", hp: 150 * this.hpK, range: 100 + this.lv * 2, y: t.y }); a.pw = p; a.front = !!t.gate; p.T.push(a); }   // 성문 문루와 모서리 탑 위
      for (let k = tops.length, n = add + 2 + (i > 0 ? 1 : 0); k < n; k++) { let q = ang + 0.7 + k * 1.9, o = null; const R = fo ? Math.min(46, fo.R - 9) : 46, rd = w.forts && w.forts.rd; for (let j = 0; j < 9; j++, q += 0.7) { o = c.openSpot ? c.openSpot(p.x + Math.sin(q) * R, p.z + Math.cos(q) * R) : null; if (!rd || !o || rd(o.x, o.z) > 11) break; }   /* 길목은 비워 둔다 */
        L = L.concat([[o ? o.x - p.x : Math.sin(q) * 46, o ? o.z - p.z : Math.cos(q) * 46]]); }
      for (const [dx, dz, hi] of L) { const x = p.x + dx, z = hi ? this._line(x) + dz : p.z + dz, a = c.spawnTurret(x, z, 1, { name: "방어 포탑", hp: 165 * this.hpK, range: 105 + this.lv * 2, ...(hi ? { y: w.h(x, z) + 0.6 } : {}) }); a.pw = p; p.T.push(a); }
      const fx = p.x - Math.sin(ang) * 26, fz = p.z - Math.cos(ang) * 26, q = fo && fo.core ? { x: fo.core[0], z: fo.core[1] } : c.openSpot ? c.openSpot(fx, fz) : { x: fx, z: fz }, core = c.spawnCore(q.x, q.z, 1, { hp: 520 * this.hpK, name: `${p.nm} 지휘소` }); core.pw = p; core.model.scale.setScalar(1.7); core.pos.y += 4.6; p.core = core; core.hitR = 5; core.radius = 5;
      core.invulnerable = true; core.targetable = false;   /* 차례가 되면 열린다 (_core) */
    });
    if (fort) { const b = this.sg.boss, v = new V3(b.x, w.h(b.x, b.z), b.z); this.offs.push(buildSite(w, v, "citadel", b.rot || 0, 1.45, null)); }
    for (let i = 0; i < (this.pw.op === "hunt" ? 0 : this.pw.op === "sup" ? 3 : 5); i++) { const a = c.spawnBot({ kind: "ace", team: 0, respawns: true, name: `편대 ${i + 1}`, pos: this._spawn({ team: 0 }).pos }); a.wing = 1; }
    this.ops = new Ops(this); this.pts.forEach((p, i) => { p.gate = this.ops.gate(p, i); }); this.ops.spread(); if (this.pw.op === "sup" && this.ops.O.length > 3) this.opx = new Raid(this); else if (this.pw.op === "hunt" && !fort) this.opx = new Hunt(this); this._fleetIn(); this._foeIn();
  }
  // 진지 안의 순서: 0 성문(문루 포탑과 문짝) → 1 안쪽 포대 → 2 지휘소
  _front(P) { return [...P.T.filter((a) => a.front && a.alive), ...(P.gate && P.gate.alive ? [P.gate] : [])]; }
  _step(P) { return P.gate && P.gate.alive ? 0 : P.T.some((a) => a.alive) ? 1 : 2; }
  _aims(P) { const s = this._step(P); return s === 0 ? this._front(P) : s === 1 ? P.T.filter((a) => a.alive) : P.core.alive ? [P.core] : []; }
  _line(x) { const f = this.sg.line; return f ? f(x) : 0; }

  // ══ 하늘의 함대 ══
  _ship(k, side, nat = "") {
    const { hull, glow } = hullGeo(k, side, 1, nat), g = new THREE.Group(), gm = this.gm || (this.gm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), hm = this.hm || (this.hm = shipHull()); hm.color.setRGB(0.86, 1.05, 1.34); const a = new THREE.Mesh(hull, hm), b = new THREE.Mesh(glow, gm); g.add(a, b); this.geos = (this.geos || []).concat([hull, glow]); g.traverse((m) => { m.frustumCulled = true; m.userData.lod = false; }); this.s.world.scene.add(g);
    return { g, k, len: LEN[k] * (side ? 1.4 : 1), side, cd: rnd(0, 2), ph: rnd(0, 6), st: "in", v: 0 };
  }
  get fwd() { const p = this.pts[clamp(this.pi, 0, 2)], t = this.phase === "boss" || this.phase === "win" ? this.sg.boss : p; return _b.set(t.x - this.home.x, 0, t.z - this.home.z).normalize().clone(); }
  // 배가 떠 있을 자리: 지금 진지에서 출발지 쪽으로 물러난 하늘에 편대를 이룬다
  _slot(i, side) {
    const t = this.phase === "boss" || this.phase === "win" ? this.sg.boss : this.pts[clamp(this.pi, 0, 2)], f = this.dirF || (this.dirF = this.fwd), S = side ? [[-90, 0], [90, 20], [0, 60]] : [[0, 0], [-62, 34], [64, 30], [-30, 78], [34, 84], [-104, 66], [108, 70], [0, 122], [-70, 130]]; const [x, z] = S[i % S.length], bk = 128 + z; if (this.opx && !side) { const p = this.home, X = p.x - f.x * (40 + z) + f.z * x, Z = p.z - f.z * (40 + z) - f.x * x; return _a.set(X, Math.max(this.s.world.h(X, Z), p.y) + 100 + (i % 3) * 13, Z); } const X = t.x - f.x * bk + f.z * x, Z = t.z - f.z * bk - f.x * x;
    return _a.set(clamp(X, -430, 430), Math.max(this.s.world.h(clamp(X, -430, 430), clamp(Z, -430, 430)), this.s.world.h(t.x, t.z)) + 112 + (i % 3) * 13, clamp(Z, -430, 430));
  }
  // 적 함대의 자리: 지금 진지 너머 하늘. 우리 함대와 마주 본다
  _slotE(i) {
    const t = this.phase === "boss" || this.phase === "win" ? this.sg.boss : this.pts[clamp(this.pi, 0, 2)], f = this.dirF || (this.dirF = this.fwd), [x, z] = [[0, 34], [-84, 8], [82, 14], [-42, 84], [48, 90], [-128, 62], [126, 70]][i % 7], q = 96 + z, X = clamp(t.x + f.x * q + f.z * x, -420, 420), Z = clamp(t.z + f.z * q - f.x * x, -420, 420), w = this.s.world;
    return _a.set(X, Math.max(w.h(X, Z), w.h(t.x, t.z)) + 108 + (i % 3) * 14, Z);
  }
  get foes() { return this.fleet2.filter((s) => s.side === 1 && s.a && s.a.alive); }
  _foe(k) {
    const s = this._ship(k, 1), hp = EN_HP[k] * this.hpK; s.a = this.combat.addProp(new THREE.Object3D(), { name: EN_NM[k], team: 1, radius: s.len * 0.17, hitR: s.len * 0.21, hp, maxHp: hp }); s.a.foeShip = s; s.st = "fly"; s.v = 0; this.fleet2.push(s); return s;
  }
  _foeIn() { this.pi = 0; const L = ["bat", "cru", "des"]; if (this.lv >= 4) L.push("des"); if (this.pw.foe) L.push("des"); L.forEach((k, i) => { const s = this._foe(k); s.g.scale.setScalar(s.len); s.g.position.copy(this._slotE(i)); s.g.rotation.y = Math.atan2(-this.dirF.x, -this.dirF.z); s.a.pos.copy(s.g.position); }); }
  // 적 함대가 워프로 들어온다
  _foeWarp(L, say, toast = "적 함대 출현") {
    const n = this.foes.length; L = L.slice(0, Math.max(0, 6 - n)); if (!L.length) return; const f = this.dirF, at = this._slotE(0).clone().addScaledVector(f, 70); at.y += 16; const G = this._open(at, f.clone().negate(), 40 + L.length * 9 + (L.includes("car") ? 14 : 0), RED);
    L.forEach((k, j) => { const s = this._foe(k); s.st = "in"; s.g.rotation.y = Math.atan2(-f.x, -f.z); s.a.pos.copy(at); s.a.targetable = false; G.add({ g: s.g, s: s.len, len: s.len, off: [(j - (L.length - 1) / 2) * 46, (j % 2) * 16 - 4], wait: j * 0.5, out: 34 + j * 10, onOut: () => { s.st = "fly"; s.v = 24; s.a.targetable = true; } }); }); if (say) this._say(...say); this.s.hud.toast(toast, "#ff8a6a", 2, 28);
  }
  // 가장 많이 맞은 적함 하나가 떨어진다
  _foeDrop() { const L = this.foes.sort((a, b) => a.a.hp / a.a.maxHp - b.a.hp / b.a.maxHp); if (L.length > 1) this.combat.kill(L[0].a, null); }
  _foeTick(dt) {
    let k = 0; for (const s of this.fleet2) { if (s.side !== 1 || !s.a) continue; if (s.st === "in") continue; s.a.pos.copy(s.g.position); if (!s.a.alive && s.st === "fly") { s.st = "down"; s.roll = (k++ % 2 ? 1 : -1) * rnd(0.07, 0.13); this.s.fx.destroy(_a.copy(s.g.position), 3.4); this.combat.snd.playAt("explode", s.g.position, this.s.camera, 1, 0.7, 560); if (this.phase !== "win" && !this.ev.foe1) { this.ev.foe1 = 1; this._say("c", "적함 하나 떨어졌어. 우리 배들이 훨씬 편해질 거야."); } continue; }
      // 가까이 오면 조종사에게도 쏜다
      if (s.st === "fly" && this.state === "run" && !this.cut && !this.over && !this.quiet && (s.fc = (s.fc ?? rnd(2, 5)) - dt) < 0) { s.fc = rnd(2.6, 4.2); const m = this.me, d = m.alive ? s.g.position.distanceTo(m.pos) : 1e9; if (d < 135 && !this.s.world.col.blocked(s.g.position, 1)) { const p = s.g.position.clone(); p.y -= s.len * 0.1; for (let i = 0; i < 2; i++) { const v = m.pos.clone().add(new V3(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3))).sub(p).normalize(); this.combat.fireLaser(s.a, p.clone().addScaledVector(v, s.len * 0.24), v, 5, RED, 92); } } } }
    const P = this.phase === "fight"; if (P && this.pi > 0 && this.phT > 9 && !this.ev["fw" + this.pi]) { this.ev["fw" + this.pi] = 1; if (this.pi === 1) this._foeWarp(this.pw.foe ? ["cru", "des", "des"] : ["cru", "des"], ["o", "적 함대가 워프해 옵니다. 진지 뒤쪽 하늘이에요."]); else this._foeWarp(this.pw.foe || this.lv >= 4 ? ["car", "des", "des"] : ["car", "des"], ["c", "항공모함이 왔어. 우리 배들이 붙잡고 있을게."]); }
    if (this.phase === "boss" && this.phT > 16 && !this.ev.fwb) { this.ev.fwb = 1; this._foeWarp(this.lv >= 4 ? ["cru", "des", "des"] : ["cru", "des"], ["o", "대장을 지키러 적 함대가 더 옵니다!"]); }
  }
  // 싸움이 끝나면 남은 적함은 뱃머리를 돌려 관문으로 달아난다
  _foeOut() { const S = this.foes.filter((s) => s.st === "fly"); if (!S.length) return; const f = this.dirF, m = new V3(); for (const s of S) { m.add(s.g.position); s.a.targetable = false; s.a.alive = false; } m.divideScalar(S.length).addScaledVector(f, 80); const G = this._open(m, f, 66, RED); S.forEach((s, j) => { s.st = "leave"; s.back = 1; G.add({ g: s.g, s: s.len, len: s.len, leave: 1, off: [(j % 3 - 1) * 30, (j % 2) * 14 - 6], wait: 0.9 + j * 0.25 }); }); }
  _open(pos, dir, R, col) { const G = new WarpGate(this.s.world.scene, pos, dir, R, col); this.gates.push(G); this.s.game.sound.play("whoosh", 0.8); return G; }
  // 시작: 상륙 지점 뒤 하늘이 열리고 함대가 머리 위로 나온다
  _fleetIn() {
    const K = this.pw.op === "hunt" ? ["des", "des"] : ["flag", "cru", "cru", "des", "des", "des"], n = Math.max(2, Math.round(K.length * Math.min(1, this.fr + 0.1))); this.pi = 0; const f = (this.dirF = this.fwd), y = this.s.world.h(this.home.x, this.home.z) + 92;
    const mk = (L, off, big) => { const S = L.map((k) => this._ship(k, 0, this.pw.nat || "")), at = this.home.clone().addScaledVector(f, -135).setY(y + off[1]); at.x += f.z * off[0]; at.z -= f.x * off[0]; const G = this._open(at, f, big, BLUE); S.forEach((s, j) => { s.g.rotation.y = Math.atan2(f.x, f.z); G.add({ g: s.g, s: s.len, len: s.len, off: [(j - (S.length - 1) / 2) * 46, (j % 2) * 16 - 6], wait: j * 0.45, out: 40 + j * 12, onOut: () => { s.st = "fly"; s.v = 30; } }); this.fleet2.push(s); }); };
    mk(K.slice(0, 1), [0, 0], 62); if (n > 1) mk(K.slice(1, Math.min(3, n)), [-120, 24], 48); if (n > 3) mk(K.slice(3, n), [118, 12], 42); this.phase = "in";
    this.introT = 0; this.introD = 5.2; this.s.player.frozen = true; this.cut = { intro: 1 };   // 계기판을 가린다
  }
  onGo() { super.onGo && super.onGo(); this.s.player.frozen = false; }   // 셈이 끝날 때까지 상륙 지점 위에 떠서 기다린다
  _introStep(dt) {
    this.introT += dt; const t = this.introT, D = this.introD, skip = this.introSkip || (t > 0.4 && this.s.game.input.take("fire")); if (skip && !this.introSkip) { this.introSkip = 1; this.introD = Math.min(D, t + 0.7); }
    const f = this.dirF, p = this.home, u = clamp(t / 5.2, 0, 1), e = u * u * (3 - 2 * u), side = 74 - e * 40, ah = 96 - e * 62; const mix = Math.min(clamp(t / 0.6, 0, 1), clamp((this.introD - t) / 0.7, 0, 1)), gy = this.s.world.h(p.x + f.x * ah + f.z * side, p.z + f.z * ah - f.x * side);
    this.s.debugCam = { pos: [p.x + f.x * ah + f.z * side, Math.max(gy, p.y) + 9 + e * 12, p.z + f.z * ah - f.x * side], look: [p.x - f.x * (120 - 150 * e), p.y + 84 - e * 8, p.z - f.z * (120 - 150 * e)], fov: 64, mix: mix * mix * (3 - 2 * mix) };
    if (t >= this.introD) { this.introT = -1; this.cut = null; this.s.debugCam = null; if (this.opx) { this.opx.start(); this.opx.hello().forEach(([w, t], i) => this._say(w, t, i ? 1.4 : 1)); return; } this._go(0); const L = this.sg.say || HELLO[this.pw.r] || HELLO[0]; this._say("c", L[0], 1.2); this._say("o", L[1], 2); if (this.ops.nO > 3) this._say("o", "진지 밖에도 적 거점이 흩어져 있습니다. 지나는 길에 끄면 함대가 덜 맞아요.", 5); }
  }
  // 함대가 떠 있는 자리로 옮겨 가며 포를 쏜다. 병력 비율만큼만 남고 나머지는 연기를 뿜으며 떨어진다
  _fleetTick2(dt) {
    const c = this.combat, w = this.s.world, fx = this.s.fx, F = this.fleet2.filter((s) => s.side === 0 && s.st !== "down" && s.st !== "gone" && s.st !== "jet"), t = this.s.time; if (this.phase !== "in") this.dirF.lerp(this.fwd, Math.min(1, dt * 0.25)).normalize();
    let i = 0, ei = 0; for (const s of this.fleet2) {
      const g = s.g; if (s.st === "in" || s.st === "gone") continue;
      if (s.st === "down") { s.v2 = (s.v2 || 0) + dt * 7; g.position.y -= s.v2 * dt; g.position.addScaledVector(this.dirF, dt * 9); g.rotation.z += dt * s.roll; g.rotation.x += dt * 0.07; if ((s.sm = (s.sm || 0) - dt) < 0) { s.sm = 0.16; fx.smoke(_a.copy(g.position).add(_b.set(rnd(-8, 8), 4, rnd(-8, 8))), 7, 2.6, 0.1, 3); } if (g.position.y < w.h(g.position.x, g.position.z) + 4) { fx.destroy(g.position, 4); fx.dust && fx.dust(g.position, 3); s.st = "gone"; g.visible = false; } continue; }
      if (s.st === "leave" || s.st === "jet") { if (s.back) { let d = Math.atan2(this.dirF.x, this.dirF.z) - g.rotation.y; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; g.rotation.y += clamp(d, -2.2 * dt, 2.2 * dt); } continue; }
      const q = s.side ? this._slotE(ei++) : this._slot(i++, 0), hd = s.side ? -1 : 1, d = _b.copy(q).sub(g.position), D = d.length(); s.v += (Math.min(26, D * 0.35) - s.v) * Math.min(1, dt * 0.9); if (D > 0.5) g.position.addScaledVector(d.divideScalar(D), Math.min(D, s.v * dt)); g.position.y += Math.sin(t * 0.7 + s.ph) * dt * 0.5;
      const want = D > 45 ? Math.atan2(d.x, d.z) : Math.atan2(this.dirF.x * hd, this.dirF.z * hd); let da = want - g.rotation.y; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283; g.rotation.y += clamp(da, -0.35 * dt, 0.35 * dt); g.rotation.z += (clamp(-da, -0.2, 0.2) - g.rotation.z) * dt;
      if (this.state === "run" && !this.cut && this.phase !== "in" && this.pw.op !== "hunt" && (s.cd -= dt) < 0) { s.cd = rnd(1.1, 2.3) * (s.k === "flag" ? 0.8 : 1); const T = s.side ? this._ours() : this._tgt(g.position); if (T) this._fire(g.position, T, s); }
    }
    // 병력만큼 남기기
    if (this.phase !== "in" && this.phase !== "flee" && F.length > 1) { const need = Math.max(1, Math.ceil(this.nShip() * this.fr / this.fr0)); if (F.length > need && F.every((s) => s.st === "fly")) { const s = F[F.length - 1]; s.st = "down"; s.roll = rnd(-0.12, 0.12) || 0.08; fx.destroy(_a.copy(s.g.position), 3); this.combat.snd.playAt("explode", s.g.position, this.s.camera, 0.9, 0.8, 500); if (!this.ev.ship1) { this.ev.ship1 = 1; this._say("o", "한 척 떨어졌습니다. 포탑이 남아 있으면 계속 맞습니다."); } } }
  }
  nShip() { return this.shN || (this.shN = this.fleet2.filter((s) => s.side === 0).length); }
  _ours() { const L = this.fleet2.filter((s) => s.side === 0 && s.st === "fly"); return L.length ? { pos: L[(Math.random() * L.length) | 0].g.position } : null; }
  _tgt(p) { const E = this.foes; if (E.length && Math.random() < 0.5) return E[(Math.random() * E.length) | 0].a; const L = [], P = this.pts[this.pi]; if (this.phase === "boss") for (const b of this.boss || []) if (b.alive) L.push(b); if (P && this.phase === "fight") for (const a of [...this._aims(P), ...P.U]) if (a.alive) L.push(a); return L.length ? L[(Math.random() * L.length) | 0] : null; }
  _fire(from, a, s) {
    const n = s.k === "flag" ? 3 : 2, col = s.side ? RED : BLUE; for (let i = 0; i < n; i++) this._shot(_a.copy(from).add(_b.set(rnd(-1, 1) * s.len * 0.12, -s.len * 0.06, rnd(-1, 1) * s.len * 0.2)), a, col, i * 0.13, s.side ? 0 : (a.isStageBoss ? 9 : 6) * (s.k === "flag" ? 1.5 : 1));
  }
  // 함포탄: 가는 빛줄기가 날아가 꽂힌다 (한 덩어리로 그린다)
  _shot(p, a, col, wait, dmg) {
    if (!this.sh) { const g = new THREE.BoxGeometry(0.42, 0.42, 1); g.translate(0, 0, 0.5); this.sh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), 64); this.sh.frustumCulled = false; this.sh.userData.lod = false; this.sh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 64; i++) this.sh.setColorAt(i, new THREE.Color(1, 1, 1)); this.shL = []; this.s.world.scene.add(this.sh); }
    if (this.shL.length >= 60) return; const to = a.pos.clone().add(_b.set(rnd(-1, 1), rnd(-0.5, 0.5), rnd(-1, 1)).multiplyScalar(dmg ? 5 : 16)); this.shL.push({ p: p.clone(), d: to.sub(p), t: -wait, T: 0, a, col: new THREE.Color(col), dmg });
  }
  _shots(dt) {
    if (!this.shL) return; const M = this._m || (this._m = new THREE.Matrix4()), L = this.shL; let n = 0;
    for (let i = L.length - 1; i >= 0; i--) { const s = L[i]; s.t += dt; if (!s.T) { s.T = s.d.length() / 260; s.u = s.d.clone().normalize(); } if (s.t >= s.T) { const e = _a.copy(s.p).add(s.d); if (s.dmg) { this.s.fx.explosion(e, 0.4); if (s.a.alive) this.combat.damage(s.a, s.dmg * (this._hold(s.a) ? 0 : 1), this.gun(), e); } else this.s.fx.smoke(e, 3, 1.6, 0.1, 2); L.splice(i, 1); continue; } if (s.t < 0) continue; _a.copy(s.p).addScaledVector(s.u, s.t * 260); M.compose(_a, _q.setFromUnitVectors(_b.set(0, 0, 1), s.u), new V3(1, 1, Math.min(13, s.t * 260))); this.sh.setMatrixAt(n, M); this.sh.setColorAt(n++, s.col); }
    this.sh.count = n; this.sh.instanceMatrix.needsUpdate = true; this.sh.instanceColor.needsUpdate = true;
  }
  // 함대 포격은 도울 뿐이다: 지휘소와 보스를 바닥까지 깎지는 않는다
  _hold(a) { return (a === (this.pts[this.pi] || {}).core || a.pwGate || a.isStageBoss || a.foeShip) && a.hp < a.maxHp * 0.25; }
  gun() { return this.gunA || (this.gunA = this.combat.addProp(new THREE.Object3D(), { name: "아군 함대", team: 0, radius: 1, hp: 1e6, maxHp: 1e6, targetable: false, noTarget: true, invulnerable: true })); }
  // 살아 있는 대공 전력이 함대를 깎는다
  _drain(dt) {
    let W = 0; if (this.phase === "fight") { const P = this.pts[this.pi]; W = P.T.filter((a) => a.alive).length * 0.5 + (P.core.alive ? 0.6 : 0); for (const a of P.U) if (a.alive) W += SHIP.has(a.utype) ? 1.5 : a.utype === "aa" || a.utype === "missiletank" ? 0.45 : 0.08; }
    else if (this.phase === "boss") W = (this.boss || []).filter((b) => b.alive).length * 4.5; else if (this.opx) W = this.opx.drain() * this.fr0; if (this.pw.op !== "hunt") W += this.foes.length * 0.5; this.fr = Math.max(0, this.fr - W * 0.000165 * (1 + this.lv * 0.05) * dt);
    if (W && (this.aaT = (this.aaT || 0) - dt) < 0) { this.aaT = rnd(0.5, 1.2) * (W > 5 ? 0.7 : 1); const S = this.fleet2.filter((s) => s.st === "fly" && s.side === 0), A = this.phase === "op" ? this.foes.map((s) => s.a) : this.phase === "boss" ? this.boss.filter((b) => b.alive) : [...this.pts[this.pi].T, ...this.pts[this.pi].U].filter((a) => a.alive); if (S.length && A.length) { const a = A[(Math.random() * A.length) | 0], s = S[(Math.random() * S.length) | 0]; this._shot(a.pos.clone().add(new V3(0, 2, 0)), { pos: s.g.position }, RED, 0, 0); } }
    if (!this.ev.warn && this.fr < WARN) { this.ev.warn = 1; this._say("c", "함대가 버티기 힘들어. 빨리 끝내지 못하면 물러나야 해."); this.s.hud.toast("함대 병력이 얼마 남지 않았다", "#ff8a6a", 2.4, 24); }
    if (this.fr <= this.fleeAt) this._flee();
  }

  // ══ 진지 ══
  _go(i) {
    const c = this.combat, P = this.pts[i], w = this.s.world, got = this.pw.got || []; this.pi = i; this.phase = "fight"; this.phT = 0; this.wave = i + 1; const prev = i ? this.pts[i - 1] : null; this.cur = prev ? prev.v.clone() : this.home.clone();
    P.gap = Math.max(110, Math.hypot(P.x - this.cur.x, P.z - this.cur.z)); let L = this.ops.garrison(P); if (this.sg.boss.fort && got.includes(3)) { const k = L.findIndex((u) => /tank/.test(u)); if (k >= 0) L.splice(k, 1); }
    let hi = 0, sh = 0; const TR = this.ops.terrain(P, L, i), FM = this.ops.form(P, L); this.ops.post(P, L, FM, TR); L.forEach((u, k) => { const h = P.hi && u === "sniperbot" && P.hi[hi] ? P.hi[hi++] : null, o = h ? null : FM[k]; let at = o ? o.p : null; if (SHIP.has(u)) { const f = this.dirF, j = sh++, s = j % 2 ? 1 : -1, r = (j >> 1) * 46 + 24, y = Math.max(w.h(P.x, P.z), P.v.y) + 50; at = new V3(P.x - f.z * s * r + f.x * 14, 0, P.z + f.x * s * r + f.z * 14); at.y = Math.max(y, w.h(at.x, at.z) + 40); } const a = this._unit(u, P, k, h, at); if (a) { if (o) (o.keep ? this.ops.perch(a, o) : this.ops.hold(a, o)); P.U.push(a); } });
    this.ops.patrol(P, TR);
    if (prev) { const S = prev.U.filter((a) => a.alive); prev.U = []; const M = S.slice(0, 7), O = this.ops.form(P, M.map((a) => a.utype), P.gate ? 1 : 0); S.forEach((a, k) => { if (k < 7) { P.U.push(a); const o = O[k], u = a.unit; if (u) u.hold = undefined; if (o && u && u.home && !SHIP.has(a.utype)) { u.home.copy(o.p); if (u.nav) u.march = { x: o.p.x, z: o.p.z }; u.slot = u.march || null; } else this._move(a, P); } else this._rout(a); }); }   // 살아남은 수비대는 넷까지 이 진지로 물러나고 나머지는 흩어진다
    this.nD = 7 + Math.min(5, i + Math.floor(this.lv / 2)); this.dT = 1; if (i) this._foeDrop(); this.dLeft = this.nD * 2 + 3 + i * 3; this.D = this.D || [];
    this.goalTxt = P.nm; if (i) { this._say(i === 1 ? "o" : "c", i === 1 ? `다음은 ${P.nm}입니다. 함대도 앞으로 나갑니다.` : `${P.nm}만 넘기면 대장이 나올 거야.`); }
  }
  _unit(u, P, k, hi, at) {
    const c = this.combat, w = this.s.world, a0 = P.ang + 1 + k * 1.35, R = 30 + (k % 4) * 11; let p = new V3(P.x + Math.cos(a0) * R, 0, P.z + Math.sin(a0) * R); if (hi) p.set(P.x + hi[0], 0, this._line(P.x + hi[0]) + hi[1]);
    if (at) p = at.clone(); else if (TANK.has(u) && this.ops) p = this.ops.spot(p.x, p.z) || c.units.groundSpot(p.x, p.z, 26, 6).clone(); else if (SHIP.has(u)) p.y = Math.max(w.h(p.x, p.z), P.v.y) + 48 + k * 5; else if (!hi) { p = c.units.groundSpot(p.x, p.z, 26, 6).clone(); } else p.y = w.h(p.x, p.z);
    const a = c.units.spawn(u, { pos: p, near: true, home: p.clone(), hp: this.hpK * (SHIP.has(u) ? 0.7 : 0.62), rank: clamp(3 + this.lv + this.pi * 2, 1, 16) }); if (a) { a.utype = u; a.pwU = 1; if (this.ops) this.ops.hook(a); } return a;
  }
  // 흩어지는 적: 조용히 터뜨려 치운다 (점수 없음)
  _rout(a) { this.s.fx.smoke(a.pos, 4, 2, 0.1, 2); this.combat.kill(a, null); }
  _move(a, P) { const u = a.unit; if (!u || !u.home) return; const q = SHIP.has(a.utype) ? new V3(P.x, P.v.y + 52, P.z) : this.combat.units.groundSpot(P.x, P.z, 40, 6).clone(); u.home.copy(q); }
  // 적 드론 편대: 진지마다 정해진 수만큼 이어서 뜬다
  _drones(dt) {
    this.D = this.D.filter((a) => a.alive); if (this.dLeft <= 0 || this.D.length >= this.nD || (this.dT -= dt) > 0) return; this.dT = 1.1; this.dLeft--; const t = this.phase === "boss" ? this.sg.boss : this.pts[this.pi], y = this.s.world.h(t.x, t.z), n = this.dLeft, air = this.phase === "fight" && this.ops.airAt(); const a = this.combat.spawnBot({ kind: n % 4 === 3 ? "ace" : n % 3 === 2 ? "jet" : "grunt", team: 1, temp: true, hpScale: 0.65 + this.lv * 0.05, pos: new V3(t.x + rnd(-50, 50), y + 34 + rnd(0, 24), t.z + rnd(-50, 50)) }); if (a) { a.ai.home = air ? air.clone() : new V3(t.x, y, t.z); this.D.push(a); }
  }
  // 지휘소는 언제 쏴도 부서진다. 성문이나 포대가 남아 있으면 단단하고(0.4배), 먼저 무너지면 남은 포대도 멈춘다
  _core(P) {
    const a = P.core; if (!a.alive) return this._clear(P); if (a.invulnerable) { a.invulnerable = false; a.targetable = true; a.guardK = 0.4; }
    if (a.guardK < 1) { if (this._step(P) === 2) { a.guardK = 1; this.s.hud.toast("지휘소 방어가 풀렸다", "#ffe2a0", 1.8, 24); } else if (!P.tip && a.hp < a.maxHp) { P.tip = 1; this.s.hud.toast("포탑을 끄면 지휘소가 더 빨리 무너진다", "#ffd0a0", 2, 20); } }
  }
  _clear(P) {
    for (const a of P.T) if (a.alive) this._rout(a); if (P.gate && P.gate.alive) { this.combat.kill(P.gate, null); P.op = 1; this.ops.falls.push({ a: P.gate, t: 0 }); }
    P.done = true; for (const a of P.X || []) if (a.alive) this._rout(a); const fx = this.s.fx; fx.destroy(P.core.pos, 4); this.s.game.sound.play("bigkill"); this.s.hud.toast(`${P.nm} 점령`, "#7fffb0", 2.2, 30); (this.burn = this.burn || []).push({ p: P.v.clone(), t: 0 }); this.me.hp = Math.min(this.me.maxHp, this.me.hp + this.me.maxHp * 0.4);
    if (this.pi < 2) { this.phase = "move"; this.moveT = 2.4; } else { this.phase = "move"; this.moveT = 3.2; this._say("c", this.sg.boss.fort ? "진지는 다 비었어. 이제 요새야." : "이 근처 대장이 오고 있어. 준비해."); }
  }
  // 증원: 지도에서 근처에 있던 함대가 실제로 들어온다
  _reinf(dt) {
    const P = this.pts[this.pi], w = this.s.world, c = this.combat; if (this.pw.foe && !this.ev.foe && this.phase === "fight" && this.pi === 1 && this.phT > 14) {
      this.ev.foe = 1; const f = this.dirF, at = new V3(P.x + f.x * 95, Math.max(P.v.y, w.h(P.x + f.x * 95, P.z + f.z * 95)) + 74, P.z + f.z * 95), G = this._open(at, f.clone().negate(), 44, RED); const L = ["frigate", this.lv > 3 ? "destroyer" : "frigate"].slice(0, this.lv > 1 ? 2 : 1); this._say("o", "적 함대가 워프해 옵니다. 앞쪽 하늘입니다."); this.s.hud.toast("적 증원", "#ff8a6a", 2, 28);
      L.forEach((u, k) => { const a = this._unit(u, { ...P, ang: 0 }, k, null); if (!a) return; P.U.push(a); const g = a.unit.group, s0 = g.scale.x, home = a.unit.home.clone(), to = at.clone().addScaledVector(f, -34 - k * 14); to.x += f.z * (k ? 24 : -24); to.z -= f.x * (k ? 24 : -24); a.unit.home.set(to.x, home.y + 8, to.z); a.invulnerable = true; g.visible = false; (this.ins = this.ins || []).push({ a, g, s0, t: -0.75 - k * 0.5, from: at.clone(), to, G }); });
    }
    if (this.pw.ally && !this.ev.ally && this.phase !== "in" && (this.fr < this.fr0 * 0.62 && this.pi > 0 || this.phase === "boss" && this.fr < 0.85)) {
      this.ev.ally = 1; const f = this.dirF, at = this._slot(3, 0).clone().addScaledVector(f, -40); at.y += 30; const G = this._open(at, f, 56, 0x8fffc8); const K = ["bat", "des", "des"]; this.fr = Math.min(1, this.fr + 0.16); this.fr0 = Math.max(this.fr0, this.fr); K.forEach((k, j) => { const s = this._ship(k, 0); s.g.rotation.y = Math.atan2(f.x, f.z); G.add({ g: s.g, s: s.len, len: s.len, off: [(j - 1) * 44, (j % 2) * 14], wait: j * 0.5, out: 30, onOut: () => { s.st = "fly"; s.v = 26; } }); this.fleet2.push(s); }); this.shN = 0; this.shN = this.fleet2.filter((s) => s.side === 0 && s.st !== "down" && s.st !== "gone").length;
      this._say("c", `${this.pw.ally}가 왔어. 이제 한숨 돌리겠다.`); this.s.hud.toast("아군 증원", "#8fffc8", 2, 28);
    }
  }
  _insTick(dt) { if (!this.ins) return; for (const o of this.ins) { o.t += dt; if (o.t < 0) { o.g.visible = false; continue; } o.g.visible = true; const u = Math.min(1, o.t / 1.5), e = 1 - Math.pow(1 - u, 3); o.g.scale.setScalar(o.s0 * (0.1 + 0.9 * e)); if (u >= 1) { o.a.invulnerable = false; o.done = 1; } } this.ins = this.ins.filter((o) => !o.done && o.a.alive); }

  // ══ 보스 ══
  _bossGo() {
    const B = this.sg.boss, N = Math.min(B.L.length, B.fort ? (this.lv >= 8 ? 3 : this.lv >= 3 ? 2 : 1) : this.lv >= 5 ? 2 : 1); this.phase = "boss"; this.combat.diff.dmg = this.dm0; /* 진지에서는 쏘는 적이 많아 한 발을 조금 약하게, 보스는 그대로 */ this.phT = 0; this.bossQ = B.L.slice(0, N); this.bossN = N; this.boss = []; this.cur = this.pts[2].v.clone(); this.C = new V3(B.x, this.s.world.h(B.x, B.z), B.z); this._foeDrop(); this.dLeft = 12 + this.lv; this.nD = 6; this.pts[2].U.filter((a) => a.alive).forEach((a, k) => (k < 6 ? this._move(a, { x: B.x, z: B.z, v: this.C }) : this._rout(a))); this._boss();
  }
  _boss(still) {
    const o = this.bossQ.shift(); if (!o) return; const c = this.combat, w = this.s.world, C = this.C, f = this.dirF, sec = this.boss.length > 0, B = this.sg.boss; let a, k = this.hpK * (B.fort ? 1.15 : 0.85) * (sec ? 0.75 : 1);
    if (o.unit) { const ship = SHIP.has(o.unit), p = ship ? C.clone().addScaledVector(f, 20).setY(C.y + 62) : c.units.groundSpot(C.x + f.x * (sec ? 40 : 14), C.z + f.z * (sec ? 40 : 14), 24, 10).clone(); a = c.units.spawn(o.unit, { pos: p, near: true, home: p.clone(), hp: o.hp * k, scale: o.scale, rank: clamp(12 + this.lv, 12, 20), name: o.nm }); if (a) for (const q of a.unit.parts) { q.noTarget = true; q.bossPart = a; } }
    else { const p = C.clone().addScaledVector(f, 20).setY(C.y + 46); a = c.spawnBot({ kind: o.bot, team: 1, pos: p, temp: true, hpScale: o.hp * k, name: o.nm, rank: clamp(12 + this.lv, 12, 18) }); if (a) { a.ai.home = C; a.model.scale.multiplyScalar(1.35); c.fitBody(a); } } if (!a) return this._boss();
    a.name = o.nm; a.isStageBoss = true; a.stBoss = true; a.finDef = o.def; a.maxHp = a.hp = Math.round((this.sg.boss.hp || 8000) * (0.9 + this.lv * 0.1) * (sec ? 0.65 : 1) * (a.armor || 1) / 0.75); (a.unit ? a.unit.group : a.model).userData.rust = true; this.boss.push(a);
    this.bw = [a, o, sec]; if (still) return; if (o.type !== "ground" || sec) this._open(a.pos.clone().addScaledVector(f, 30).setY(Math.max(a.pos.y, C.y + 26)), f.clone().negate(), 48, RED);
    this._bossWake();
  }
  // 대장이 싸우기 시작한다
  _bossWake() {
    const [a, o, sec] = this.bw, C = this.C, B = this.sg.boss; try { this.brains.push(new BossBrain(this, a, o.type, { center: C, stage: true, extras: this.extras, R: B.fort ? 34 : undefined })); } catch (e) { console.warn("보스 조종기", e); }
    a.name = o.nm; this.bossIntro(a, o.nm, sec ? "뒤따라온 적" : "이 지역의 대장", false); this.bT = 0;
  }
  _bossTick(dt) {
    for (const b of this.brains) b.update(dt); this.brains = this.brains.filter((b) => b.alive); if (this.cut) return; this.bT += dt; const L = this.boss.filter((a) => a.alive);
    if (this.bossQ.length && (!L.length || this.bT > 75 || L[0].hp < L[0].maxHp * 0.45)) { this._say("o", "하나 더 옵니다!"); this._boss(); } else if (!L.length && !this.bossQ.length) this._win();
  }

  // ══ 끝 ══
  _win(txt) {
    if (this.over) return; this.phase = "win"; this.over = { res: "win", t: 0 }; for (const a of this.combat.actors.slice()) if (a.alive && a.team === 1 && (a.kind === "bot" || a.unit && a === a.unit.root)) this.combat.kill(a, null); this._foeOut(); this.me.invulnerable = true; this.s.game.sound.play("win"); this.s.hud.toast(this.pw.last ? `${this.pw.pn || "행성"} 함락` : `${this.s.map.name} 점령`, "#7fffb0", 3.6, 38); this._say("c", this.pw.last ? "끝났어. 이 별은 이제 우리 거야." : txt || "여긴 됐어. 다음 자리로 가자."); }
  // 함대가 뱃머리를 돌려 관문으로 빠져나간다
  _flee(why) {
    if (this.over) return; this.phase = "flee"; this.over = { res: "retreat", t: 0 }; this.combat.frozen = true; this.msgs.length = 0; this.s.player.frozen = true; this.s.hud._say = this.s.hud._sayQ = null; this.cut = { intro: 1 }; this._say("c", why || "더는 안 되겠어. 다들 물러나자. 다음에 다시 오면 돼."); this.s.game.sound.play("fail"); this.s.hud.toast("퇴각", "#ffb08a", 3.4, 40); const f = this.dirF.clone().negate(), S = this.fleet2.filter((s) => s.side === 0 && (s.st === "fly" || s.st === "in")); if (!S.length) return; const m = new V3(); for (const s of S) m.add(s.g.position); m.divideScalar(S.length).addScaledVector(f, 70); m.y += 16;
    const G = this._open(m, f, 78, BLUE); S.forEach((s, j) => { s.st = "leave"; G.add({ g: s.g, s: s.len, len: s.len, leave: 1, off: [(j % 3 - 1) * 26, (j % 2) * 14 - 6], wait: 0.7 + j * 0.22 }); }); this.turnY = Math.atan2(f.x, f.z); this.fcam = { p: this.s.camera.position.clone(), m: m.clone(), f, t: 0 };
  }
  // 물러나는 함대를 옆에서 비춘다
  _fleeCam(dt) {
    const C = this.fcam; if (!C) return; C.t += dt; const e = Math.min(1, C.t / 0.8), k = C.t * 5; this.s.debugCam = { pos: [C.m.x - C.f.x * (150 - k) + C.f.z * 105, C.m.y - 26 + k * 0.6, C.m.z - C.f.z * (150 - k) - C.f.x * 105], look: [C.m.x - C.f.x * 34, C.m.y - 6, C.m.z - C.f.z * 34], fov: 62, mix: e * e * (3 - 2 * e) };
    for (const s of this.fleet2) if (s.st === "leave") { let d = this.turnY - s.g.rotation.y; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; s.g.rotation.y += clamp(d, -2.4 * dt, 2.4 * dt); }
  }
  _leave() { if (this.left) return; this.left = true; const g = this.s.game; if (g.session !== this.s) return; g.ui.fwRegionDone({ res: this.over ? this.over.res : "retreat", pw: this.pw, ra: clamp(this.fr, 0.05, 1), kills: this.kills }); }
  abort() { if (this.left) return; if (!this.over) this.over = { res: "retreat", t: 9 }; this._leave(); }
  forceEnd(res = "win") { if (res === "win") this._win(); else this._flee(); this.over.t = 9; }

  // ══ 되돌이 ══
  update(dt) {
    if (this.introT >= 0) { this._introStep(dt); this.combat.units.update(dt); this._gateTick(dt); this._fleetTick2(dt); return; }
    if (this.phase === "flee") { this._gateTick(dt); this._fleetTick2(dt); this._shots(dt); this._msgTick(dt); this._fleeCam(dt); if ((this.over.t += dt) > 4.8 && !this.left) setTimeout(() => this._leave(), 0); return; }
    super.update(dt); this._gateTick(dt); this._insTick(dt); this._fleetTick2(dt); this._foeTick(dt); this._shots(dt); this._burn(dt); this._msgTick(dt);
    if (this.over) { if ((this.over.t += dt) > 4.6 && !this.left) setTimeout(() => this._leave(), 0); return; }
    if (this.state !== "run") return; this.phT += dt; if (this.cut) return; this._drain(dt); if (this.over) return; if (this.phase === "op") { this.ops.tick(dt); this.opx.tick(dt); return; } this._reinf(dt); this._drones(dt); this.ops.tick(dt);
    if (this.phase === "fight") { const P = this.pts[this.pi]; if (P.gate && !P.gate.alive && !P.op) { P.op = 1; this.ops.opened(P.gate); } this._core(P); }
    else if (this.phase === "move") { if ((this.moveT -= dt) < 0) { if (this.pi < 2) this._go(this.pi + 1); else this._bossGo(); } }
    else if (this.phase === "boss") this._bossTick(dt);
  }
  _gateTick(dt) { for (const G of this.gates) G.update(dt); this.gates = this.gates.filter((G) => !G.done); }
  _burn(dt) { if (!this.burn) return; for (const b of this.burn) { if ((b.t -= dt) < 0) { b.t = 0.35; this.s.fx.smoke(_a.copy(b.p).add(_b.set(rnd(-9, 9), 5, rnd(-9, 9))), 6, 3, 0.1, 2); } } }
  _spawn(a) {
    const w = this.s.world, b = (this.cur || this.home).clone(); if (a !== this.me && this.me && this.me.alive && this.s.player && this.phase !== "in") { const m = this.s.player.body.pos; b.set(m.x + rnd(-24, 24), 0, m.z + rnd(-24, 24)); } else if (a !== this.me) { b.x += rnd(-14, 14); b.z += rnd(-14, 14); }
    const p = new V3(b.x, w.h(b.x, b.z) + (a === this.me ? 14 : 18), b.z); for (let r = 0; r < 60 && w.col.blocked(p, 2.4); r += 5) { p.x = b.x + Math.cos(r * 1.7) * r; p.z = b.z + Math.sin(r * 1.7) * r; p.y = w.h(p.x, p.z) + 14 + r * 0.3; } const t = this.phase === "boss" ? this.sg.boss : this.pts[clamp(this.pi, 0, 2)]; return { pos: p, yaw: Math.atan2(-(t.x - p.x), -(t.z - p.z)) };
  }
  _goal(a) { if (this.phase === "op") { const m = this.me.pos; return _a.set(m.x + Math.sin(a.ai ? a.ai.altOff * 3 : 0) * 26, m.y + 8, m.z + Math.cos(a.ai ? a.ai.altOff * 5 : 0) * 26).clone(); } const A = this.phase === "fight" && this.ops && this.ops.airAt(); if (A) return _a.set(A.x + Math.sin(a.ai ? a.ai.altOff * 3 : 0) * 34, A.y + Math.sin(a.ai ? a.ai.altOff * 7 : 0) * 10, A.z + Math.cos(a.ai ? a.ai.altOff * 5 : 0) * 34).clone(); /* 진지 앞 하늘에서 우리 편대와 맞붙는다 */ const t = this.phase === "boss" ? this.C : (this.pts[clamp(this.pi, 0, 2)] || {}).v; if (!t) return null; return _a.set(t.x + Math.sin(a.ai ? a.ai.altOff * 3 : 0) * 30, t.y + 24, t.z + Math.cos(a.ai ? a.ai.altOff * 5 : 0) * 30).clone(); }
  _onDmg(a, n, k) { if (this.opx && this.opx.hit) this.opx.hit(a, n, k); if (a.bossPart && a.bossPart.alive && n > 0 && !this._fwd) { this._fwd = true; this.combat.damage(a.bossPart, (n * 0.6) / (a.bossPart.armor || 1), k, a.pos); this._fwd = false; } }
  _onKill(a, k) {
    if (a === this.me) { if (this.over) return; if (--this.lives < 0) { this.lives = 0; a.respawns = false; this._flee("드론이 다 떨어졌어. 여기까지야. 물러나자."); } else this.s.hud.toast(`재출격 — 남은 ${this.lives}회`, "#7fe6ff", 1.6, 20); return; }
    if (a.team === 1) { if (this.opx) this.opx.killed(a); if (k === this.me) this.kills++; if (a.kind === "turret" || a.kind === "core") { this.s.fx.destroy(a.pos, a.kind === "core" ? 3 : 1.8); } if (a.isStageBoss && !this.over) { this.s.game.sound.play("bigkill"); this.s.hud.toast(`${a.name} 격파`, "#ffe2a0", 2.6, 32); } }
  }

  // ══ 화면 ══
  _say(w, t, wait = 0) { this.msgs.push({ w, t, wait, a: 0 }); }
  _msgTick(dt) { const m = this.msgs[0]; if (!m) return; if (m.wait > 0) { m.wait -= dt; return; } m.a += dt; if (m.a > 2.6 + m.t.length * 0.07) this.msgs.shift(); }
  missionObjective(o) {
    if (this.phase === "op") return this.opx.objective(o);
    if (this.phase === "fight") { const P = this.pts[this.pi], m = this.me.pos; let b = null, bd = 1e9; for (const a of this._aims(P)) { const d = a.pos.distanceTo(m) + (a === P.gate ? 25 : 0); if (d < bd) { bd = d; b = a; } } if (!b) return null; o.pos = b.pos; o.label = b === P.core ? "지휘소" : b === P.gate ? "성문" : b.front ? "성문 포탑" : "방어 포탑"; o.color = "#ffb070"; return o; }
    if (this.phase === "boss") { const a = this.boss.find((x) => x.alive); if (!a) return null; o.pos = a.pos; o.label = a.name; o.color = "#ff7a62"; return o; }
    if (this.phase === "move") { const t = this.pi < 2 ? this.pts[this.pi + 1].v : this.sg.boss, y = this.s.world.h(t.x, t.z); o.pos = (this._mv || (this._mv = new V3())).set(t.x, y + 20, t.z); o.label = this.pi < 2 ? this.pts[this.pi + 1].nm : "대장"; o.color = "#7fe6ff"; return o; } return null;
  }
  hud(h) {
    const u = h.u, L = h.L, g = h.g; if (this.introT >= 0) return; if (this.phase === "flee") { h.text("퇴각", h.W / 2, h.H * 0.2, { size: 40, color: "#ffb08a", align: "center", base: "middle" }); return this._comms(h, L.l + 2 * u, this._fy(h), 240 * u); } drawCombatHud(this.combat, h); if (this.cut) return; this.hudCountdown(h); if (h.lvl === "off") return;
    // 임무 줄
    if (this.phase === "op") this.opx.hud(h); else if (this.phase === "fight") { const P = this.pts[this.pi], A = this._aims(P), st = this._step(P); h.objLine(`${P.nm} — ${st === 0 ? "성문을 뚫어라" : st === 1 ? `안쪽 포대 ${A.length}` : "지휘소를 부숴라"}`, "#ffe2b8", `${this.pi + 1}/3`); for (const a of A) if (a.pos.distanceTo(this.me.pos) < 420) h.bracket(a.pos, this.s.camera, a === P.core || a === P.gate ? 7 : 4.5, a === P.core || a === P.gate ? "#ffb070" : "rgba(255,170,130,0.8)", "", 0.7, 1.5); }
    else if (this.phase === "move") h.objLine(this.pi < 2 ? `${this.pts[this.pi + 1].nm}로 이동` : "대장이 있는 곳으로", "#bfeaff"); else if (this.phase === "boss") h.objLine(this.bossN > 1 ? `대장 격파 ${this.boss.filter((a) => !a.alive).length}/${this.bossN}` : "대장을 쓰러뜨려라", "#ffc0a8");
    // 함대 병력 · 재출격
    const w = Math.min(190 * u, W2(h) * 0.24), x = L.l + 2 * u, y = this._fy(h), X = this.opx, hu = X && X.see !== undefined, k = hu ? X.see : this.fr, col = hu ? (this.quiet && k < 0.5 ? "#8fffc8" : k < 1 && this.quiet ? "#ffd27a" : "#ff8a6a") : k < WARN ? "#ff8a6a" : "#7fd4ff"; if (X && X.line) h.text(X.line[0], x, y + 42 * u, { size: 13, color: X.line[1], base: "top" }); h.text(hu ? (this.quiet ? "적의 경계" : "발각") : this.pw.nm || "내 함대", x, y, { size: 12, color: "#d6ecfa", base: "top" }); h.text(`${Math.round(k * 100)}%`, x + w, y, { size: 12, align: "right", color: col, base: "top" }); h.bar(x, y + 17 * u, w, 6 * u, k, col); if (!hu) { const q = x + w * this.fleeAt; g.fillStyle = "rgba(255,150,110,0.9)"; g.fillRect(q, y + 15 * u, 1.5 * u, 10 * u); } h.text(`재출격 ${this.lives}`, x, y + 28 * u, { size: 11, color: this.lives ? "#b8d4e6" : "#ff8a6a", base: "top", bold: false });
    this._comms(h, x, y + (X && X.line ? 64 : 48) * u, w);
  }
  _fy(h) { return h.L.t + (h.L.touch ? 46 : 8) * h.u; }
  _comms(h, x, y, w) {
    const m = this.msgs[0]; if (!m || m.wait > 0) return; const u = h.u, g = h.g, [nm, col] = WHO[m.w], W = Math.max(w, 210 * u), fs = 12.5, al = clamp(Math.min(m.a / 0.35, (2.6 + m.t.length * 0.07 - m.a) / 0.35), 0, 1), px = fs * u; g.save(); g.globalAlpha = al; g.font = `600 ${px}px sans-serif`; const full = m.t.split(" "), wrap = (A) => { const R = [""]; for (const t of A) { const q = R[R.length - 1], n = q ? q + " " + t : t; if (g.measureText(n).width > W - 40 * u && q) R.push(t); else R[R.length - 1] = n; } return R; }, LN = wrap(full), F = LN.length, H = (24 + F * 17) * u;
    g.fillStyle = "rgba(6,16,30,0.62)"; g.fillRect(x, y, W, H); g.fillStyle = col; g.fillRect(x, y, 2.5 * u, H); h.text(nm, x + 10 * u, y + 6 * u, { size: 11, color: col, base: "top", shadow: false }); let left = Math.floor(m.a * 26) + 1; LN.forEach((t, i) => { const c = t.slice(0, Math.max(0, left)); left -= t.length + 1; if (c) h.text(c, x + 10 * u, y + (21 + i * 17) * u, { size: fs, color: "#eaf6ff", base: "top", bold: false, shadow: false }); }); g.restore();
  }
  dispose() {
    if (this.opx) this.opx.dispose(); if (this.ops) this.ops.dispose(); for (const G of this.gates) G.dispose(); for (const b of this.brains) try { b._cleanup(); } catch (_) { /* 정리 실패는 무시 */ } for (const f of this.offs || []) if (typeof f === "function") try { f(); } catch (_) { /* 정리 실패는 무시 */ }
    const sc = this.s.world.scene; for (const s of this.fleet2) sc.remove(s.g); for (const g of this.geos || []) g.dispose(); if (this.gm) this.gm.dispose(); if (this.hm) this.hm.dispose(); if (this.sh) { sc.remove(this.sh); this.sh.geometry.dispose(); this.sh.material.dispose(); } this.s.debugCam = null; super.dispose();
  }
}
const W2 = (h) => h.W;
registerMode("siege", PlanetWarMode);

// ══ 워프 관문: 하늘이 소용돌이로 갈라지며 열리고, 그 안에서 함선이 길게 늘어진 채 미끄러져 나와 제 모습을 찾는다. 닫힐 때는 안으로 말려 든다
//  · 번쩍임 없음: 여닫는 데 0.7초 이상, 밝기는 천천히 오르내린다
const ss = (x) => (x = Math.max(0, Math.min(1, x))) * x * (3 - 2 * x);
let GEO = null;
const FS = `varying vec2 vU; uniform float k, t, sc; uniform vec3 c;
  float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main(){
    vec2 p = vU * 2.0 - 1.0; p.x /= max(k, 0.02) * 0.9 + 0.1; p.y /= mix(0.12, 1.0, smoothstep(0.15, 1.0, k));   // 가로로 먼저 찢어지고 위아래로 벌어진다
    float r = length(p), a = atan(p.y, p.x), sw = a * 3.0 + 5.5 / (r + 0.25) - t * 1.3;
    float w = n(vec2(sw * 0.6 + 20.0, r * 7.0 - t * 0.7)) * 0.65 + n(vec2(sw * 1.4 + 9.0, r * 17.0 - t)) * 0.35;
    float edge = 0.86 + (w - 0.5) * 0.16; if (r > 1.0) discard;
    float in_ = 1.0 - smoothstep(edge - 0.05, edge, r), rim = exp(-pow((r - edge) * 13.0, 2.0)), arm = smoothstep(0.48, 0.8, w) * smoothstep(0.05, 0.6, r);
    vec3 deep = c * 0.035 + vec3(0.006, 0.008, 0.02); float st = step(0.985, h(floor((p + vec2(a * 0.02)) * sc))) * 0.5;
    vec3 col = deep + c * arm * 0.42 + st * vec3(0.6, 0.7, 0.8) * (1.0 - r); col = col * in_ + (c * 0.85 + vec3(0.08)) * rim;
    gl_FragColor = vec4(col, max(in_ * 0.96, rim * 0.9) * smoothstep(0.0, 0.2, k)); #include <colorspace_fragment>
  }`.replace("; #include", ";\n#include");
export class WarpGate {
  // pos: 관문 가운데 · dir: 나오는 방향(수평) · R: 반지름 · color
  constructor(scene, pos, dir, R, color = 0x6fd0ff) {
    GEO = GEO || new THREE.PlaneGeometry(2, 2); this.scene = scene; this.pos = pos.clone(); this.dir = dir.clone().setY(0).normalize(); this.R = R; this.t = 0; this.k = 0; this.L = []; this.hold = 0; this.done = false; this.life = 0;
    this.m = new THREE.Mesh(GEO, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { sc: { value: 46 * Math.max(1, R / 40) }, k: { value: 0 }, t: { value: Math.random() * 20 }, c: { value: new THREE.Color(color) } }, vertexShader: "varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: FS }));
    this.m.scale.setScalar(R); this.m.position.copy(this.pos); this.m.quaternion.setFromUnitVectors(new V3(0, 0, 1), this.dir); this.m.renderOrder = 3; this.m.userData.lod = false; scene.add(this.m);
  }
  // o: { g 물체(+z 가 앞), s 원래 크기, len 길이, off 관문에서 옆·위로 비킨 자리 [x,y], wait 뒤늦게 나오기, out 나와서 설 거리, onOut }  · leave: 거꾸로 관문 속으로
  add(o) { o.t = -(o.wait || 0); o.g.visible = !!o.leave; if (o.leave) o.p0 = o.g.position.clone(); this.L.push(o); return this; }
  update(dt) {
    if (this.done) return; this.t += dt; const U = this.m.material.uniforms; U.t.value += dt;
    const busy = this.L.length > 0; if (busy || this.t < 1) this.k = Math.min(1, this.k + dt / 0.95); else if ((this.hold += dt) > 0.5) this.k = Math.max(0, this.k - dt / 0.8); U.k.value = ss(this.k);
    if (this.k >= 0.72) for (let i = this.L.length - 1; i >= 0; i--) {
      const o = this.L[i], T = o.leave ? 1.5 : 1.7; o.t += dt; if (o.t < 0) continue; const u = Math.min(1, o.t / T), e = o.leave ? 1 - u * u * u : 1 - Math.pow(1 - u, 3), side = _s.crossVectors(UP, this.dir), of = o.off || [0, 0];
      const st = 1 - e, g = o.g; g.visible = true; g.scale.set(o.s * (0.12 + 0.88 * Math.min(1, e * 1.6)), o.s * (0.12 + 0.88 * Math.min(1, e * 1.6)), o.s * (1 + st * 2.6));
      if (o.leave) { g.position.lerpVectors(_p.copy(this.pos).addScaledVector(side, of[0]).addScaledVector(UP, of[1]), o.p0, e); if (u >= 1) g.visible = false; }
      else g.position.copy(this.pos).addScaledVector(this.dir, o.len * 0.55 * e + (o.out || o.len * 0.6) * e).addScaledVector(side, of[0]).addScaledVector(UP, of[1]);
      if (u >= 1) { if (!o.leave) g.scale.setScalar(o.s); this.L.splice(i, 1); if (o.onOut) o.onOut(o); }
    }
    if (!busy && this.t > 1 && this.k <= 0) this.dispose();
  }
  dispose() { if (this.done) return; this.done = true; this.scene.remove(this.m); this.m.material.dispose(); }
}
const _s = new V3(), _p = new V3();
