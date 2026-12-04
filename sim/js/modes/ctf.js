// 깃발뺏기 (Capture the Flag): 8팀 × 2기 = 16기. 내 팀은 나 + AI 윙맨, 나머지 7팀은 AI 2인조
//  · 맵마다 어렵게 들어가는 장소 7~9곳(ctfsites.js) 중 한 곳에 깃발 1개가 무작위로 생긴다
//  · 깃발을 들고 우리 진영(맵 가장자리 8곳 중 한 곳)에 닿으면 득점. 3초 뒤 다른 장소(방금 곳은 빼고, 되도록 먼 곳)에 새 깃발
//  · 깃발 값은 갈수록 오른다: 경기 전체에서 1번째로 귀환한 깃발 1점, 2번째 2점, 3번째 3점 … (모든 팀 공통) → 뒤집기가 가능하다
//  · 시간(5분 고정)이 끝나면 점수가 가장 높은 팀이 승리. 같으면 깃발 보유 시간 → 격추 → 적게 격추당한 팀 순 (보유 시간: 깃발을 두고 더 오래 버틴 팀)
//    시간 종료 순간 깃발을 들고 있어도 점수는 없다 (연장 없음). 아무도 득점하지 못했으면 승리 팀 없이 순위만
//  · 깃발 운반 기체가 격추되면 깃발은 떨어지지 않고 무작위 장소에 다시 생긴다
//  · 운반 기체는 속도가 조금 느려지고(85%) 모두에게 위치가 드러난다. 격추되면 몇 초 뒤 자기 진영에서 재출격
//  AI: 상황마다 할 일을 고른다(효용) — 깃발 장소로 · 운반 기체 요격 · 우리 운반 기체 호위 · 진영 길목 지키기 · 가까운 적과 교전
//   깃발 값이 크거나(3점 이상) 경기 끝이 가까우면(70초): 지원 기체도 깃발로 달려가고, 그 깃발로 우리를 앞지를 수 있는 운반 기체는 거리와 상관없이 쫓는다
//   깃발이 사라진 사이(다음 깃발 대기 3초)에는 미리 알린 다음 장소 쪽으로 날아간다
//   길 찾기는 하늘길 내비(ctfnav.js) + 장소 진입로. 오래 막히면 경로 다시 찾기 → 그래도 안 되면 진영으로 순간 복귀
import * as THREE from "../../vendor/three.module.min.js";
import { CombatMode } from "./combatmode.js";
import { registerMode } from "../session.js";
import { TEAM_COLOR, TEAM_CSS } from "../combat.js";
import { submitRecord, records, save, fmtTime, clamp } from "../config.js";
import { drawCombatHud } from "../combathud.js";
import { buildFlag } from "../flagmodel.js";
import { SkyNav } from "./ctfnav.js";
import { resolveSites, pickSite } from "./ctfsites.js";
import * as GP from "../garage.js";

export const CTF_TEAMS = ["청팀", "홍팀", "자팀", "주팀", "녹팀", "황팀", "청록팀", "분홍팀"];
const SHORT = ["청", "홍", "자", "주", "녹", "황", "록", "분"];
const CALL = ["매", "독수리", "송골매", "참매", "올빼미", "까치", "제비", "두루미", "갈매기", "부엉이", "물수리", "황조롱이", "말똥가리", "직박구리", "솔개", "수리"];
export const CTF = {
  teams: 8, per: 2,
  pickR: 4.4,        // 깃발 줍는 거리(m, 기체 반경 더해서)
  baseR: 11,         // 진영 판정 반경(m)
  slow: 0.85,        // 운반 기체 속도 배율
  time: 300,        // 경기 시간(초) — 5분 고정
  respawnFlag: 2.5,  // 운반 기체 격추 뒤 깃발이 다른 장소에 다시 나타나기까지(초)
  nextFlag: 3,       // 득점 뒤 새 깃발이 나타나기까지(초) — 다음 장소는 그 전에 미리 알린다
  late: 70,          // 남은 시간이 이만큼(초) 아래면 AI 가 '막판'으로 본다
};
const NAV_N = 40;    // 경로 점 최대 수
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// 경로 점 배열 (Vector3 재사용)
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const mkPath = () => { const a = []; for (let i = 0; i < NAV_N; i++) a.push(new THREE.Vector3()); a.n = 0; return a; };

export class CtfMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg);
    this.duration = CTF.time;   // 경기 시간은 5분 고정 (사용자 결정)
    this.hard = cfg.difficulty === "hard";
    this.title = "깃발뺏기";
    this.recKey = `ctf:${session.map.id}`;
    this.teams = CTF_TEAMS.map((name, id) => ({ id, name, short: SHORT[id], css: TEAM_CSS[id], color: TEAM_COLOR[id], held: 0, grabs: 0, pts: 0, caps: 0, kills: 0, deaths: 0, base: null, home: new THREE.Vector3(), air: new THREE.Vector3(), bots: [] }));
    this.flag = null;
    this.endT = -1;
    this.capN = 0;       // 경기 전체에서 귀환한 깃발 수 (다음 깃발 값 = capN + 1)
    this._planLeft = 2;
    this.stats = { pickups: 0, drops: 0, respawns: 0, teleports: 0, replans: 0, captures: 0, events: [] };
  }

  start() {
    const s = this.s, w = s.world;
    const c = this.initCombat({
      onKill: (a, k) => this._onKill(a, k),
      spawnPoint: (a) => this._spawn(a),
      botGoal: (a) => this._botGoal(a),
    });
    c.multi = true;   // 여러 팀: 적 표시·고리를 팀 색으로
    this.nav = new SkyNav(w);
    this.sites = resolveSites(w, s.map.id, (q) => this.nav.reach(q.x, q.z));
    // 장소 진입로 맨 앞 점 위쪽: 하늘길 높이에서 수직으로 내려올 수 있는 데까지
    for (const st of this.sites) {
      const A = st.path[0], want = Math.max(0, this.nav.altAt(A.x, A.z) - A.y), up = w.col.raycast(A, UP, Math.max(2, want), 1.5, 1.2);
      st.top = A.clone(); st.top.y += up > 0 ? Math.max(0, up - 3) : want;
    }
    this._bases();
    // 내 출발: 우리 진영 가장자리, 맵 가운데를 본다
    const me0 = this.teams[0], sp = this._spawn(this.me);
    this.placePlayer(sp.pos, Math.atan2(me0.home.x, me0.home.z));
    // 팀마다 2기: 우리 팀은 윙맨 1기, 다른 7팀은 AI 2기 (0번 = 깃발 담당, 1번 = 지원)
    const T = this.teams;
    T[0].bots.push(this.me);
    let k = 0;
    for (const t of T) {
      for (let i = t.id === 0 ? 1 : 0; i < CTF.per; i++, k++) {
        const kind = t.id === 0 ? "ace" : this.hard ? (i === 0 ? "ace" : k % 3 ? "ace" : "grunt") : (k % 4 === 1 ? "ace" : "grunt");
        const b = c.spawnBot({ kind, team: t.id, respawns: true, hpScale: kind === "grunt" ? 100 / 70 : 1, name: t.id === 0 ? `윙맨 ${CALL[0]}` : `${t.short}·${CALL[(k + 1) % CALL.length]}` });
        b.ctf = { role: i === 0 ? "runner" : "support", path: mkPath(), i: 0, key: "", tgt: new THREE.Vector3(), replanT: 0, chkT: 3, chkD: 1e9, stuckN: 0, goal: new THREE.Vector3(), mode: "" };
        if (t.id === 0) { b.ctf.role = "wing"; b.ai.leader = this.me; b.ai.slot = 0; }
        if (this.hard) b.ai.skill *= 1.12;
        t.bots.push(b);
        const p = this._spawn(b).pos; b.pos.copy(p); b.model.position.copy(p);
      }
    }
    c.scatterPickups(10);
    // 깃발 모형: 장소에 꽂힌 큰 깃발(받침·빛기둥) + 운반 중 기체 위의 작은 깃발
    const F = (this.flag = { state: "site", site: null, next: null, carrier: null, pos: new THREE.Vector3(), lastTeam: -1, t: 0, hold0: 0, wait: 0, model: buildFlag({ base: true, beam: true }), mini: buildFlag({ base: false, beam: true, scale: 0.42 }) });
    w.scene.add(F.model.group); w.scene.add(F.mini.group); F.mini.group.visible = false;
    this._placeFlag(null, true);
  }

  // ── 진영 8곳: 맵 가장자리 고리. 깃발 장소와 가장 멀어지게 고리를 돌리고, 우리 팀은 원래 청팀 기지 쪽 ──
  _bases() {
    const s = this.s, w = s.world, c = this.combat, mc = s.map.combat;
    const R = Math.min(w.size * 0.8, w.size - 40), n = CTF.teams;
    let best = 0, bs = -1;
    for (let r = 0; r < 16; r++) {
      const off = (r / 16) * (Math.PI * 2 / n);
      let m = 1e9;
      for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; for (const st of this.sites) m = Math.min(m, Math.hypot(st.pos.x - x, st.pos.z - z)); }
      if (m > bs) { bs = m; best = off; }
    }
    // 우리 팀 자리: 맵의 청팀 기지에 가장 가까운 칸
    const bx = mc ? mc.blue[0] : 0, bz = mc ? mc.blue[1] : R;
    let i0 = 0, d0 = 1e9;
    for (let i = 0; i < n; i++) { const a = best + (i / n) * Math.PI * 2, d = Math.hypot(Math.cos(a) * R - bx, Math.sin(a) * R - bz); if (d < d0) { d0 = d; i0 = i; } }
    this.teams.forEach((t, k) => {
      const a = best + (((i0 + k * 3) % n) / n) * Math.PI * 2;   // 이웃 팀이 바로 옆에 붙지 않게 세 칸씩 건너 배치
      const q = this._baseSpot(a, R);
      const y = w.h(q.x, q.z);
      t.home.set(q.x, y, q.z);
      t.air.set(q.x, y + 7, q.z);
      t.base = this._buildBase(t);
    });
  }

  // 진영 자리: 각도 a 의 고리 위에서 시작해 안쪽으로 들어오며, 본 비행 구역에 이어지고 위가 트인 평평한 곳
  _baseSpot(a, R) {
    const w = this.s.world, col = w.col, nav = this.nav, p = _v, ca = Math.cos(a), sa = Math.sin(a);
    const ok = (x, z, strict) => {
      if (!nav.reach(x, z) || (w.def.land && !w.def.land(x, z))) return false;
      const g = w.h(x, z);
      for (const dy of strict ? [3, 8, 14, 22] : [3, 8]) if (col.blocked(p.set(x, g + dy, z), strict ? 4 : 3)) return false;
      if (!strict) return true;
      for (let k = 0; k < 6; k++) if (Math.abs(w.h(x + Math.cos(k * 1.047) * 9, z + Math.sin(k * 1.047) * 9) - g) > 3) return false;
      return true;
    };
    for (const strict of [true, false]) for (let r = R; r > w.size * 0.3; r -= 4) for (const da of [0, 0.05, -0.05, 0.1, -0.1]) {
      const x = Math.cos(a + da) * r, z = Math.sin(a + da) * r;
      if (ok(x, z, strict)) return { x, z };
    }
    return this.combat.openSpot(ca * R, sa * R);
  }

  // 진영 모형: 어두운 착륙판 + 팀 색 빛 테 + 네 기둥(꼭대기 팀 색) + 팀 깃발 돛대 + 옅은 빛기둥 (밝기 고정)
  _buildBase(t) {
    const w = this.s.world, g = new THREE.Group(), col = t.color, own = [];
    const k = (x) => { own.push(x); return x; };
    const dark = k(new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.7, metalness: 0.4 }));
    const glow = k(new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2) }));
    const soft = k(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    const R = CTF.baseR;
    const pad = new THREE.Mesh(k(new THREE.CylinderGeometry(R, R + 0.6, 0.5, 32)), dark); pad.position.y = 0.25; pad.receiveShadow = true; g.add(pad);
    const ring = new THREE.Mesh(k(new THREE.TorusGeometry(R - 0.5, 0.18, 6, 48)), glow); ring.rotation.x = Math.PI / 2; ring.position.y = 0.55; g.add(ring);
    const ring2 = new THREE.Mesh(k(new THREE.TorusGeometry(R * 0.45, 0.12, 6, 36)), glow); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.55; g.add(ring2);
    const pyG = k(new THREE.BoxGeometry(0.7, 3.2, 0.7)), capG = k(new THREE.BoxGeometry(0.9, 0.5, 0.9));
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * (R + 0.4), z = Math.sin(a) * (R + 0.4);
      const py = new THREE.Mesh(pyG, dark); py.position.set(x, 1.6, z); py.castShadow = true; g.add(py);
      const cp = new THREE.Mesh(capG, glow); cp.position.set(x, 3.4, z); g.add(cp);
    }
    const beam = new THREE.Mesh(k(new THREE.CylinderGeometry(R * 0.9, R * 0.9, 46, 24, 1, true)), soft); beam.position.y = 23; beam.renderOrder = 3; g.add(beam);
    const banner = buildFlag({ color: col, base: false, scale: 1.7 });
    banner.group.position.set(-R * 0.75, 0.5, 0);
    g.add(banner.group);
    g.position.copy(t.home);
    w.scene.add(g);
    return { g, banner, own, dispose: () => { w.scene.remove(g); banner.dispose(); for (const x of own) x.dispose(); } };
  }

  // 출격 자리: 자기 진영 둘레 (내 기체는 착륙판 가장자리 바로 위)
  _spawn(a) {
    const t = this.teams[a.team] || this.teams[0], w = this.s.world;
    const ang = Math.random() * Math.PI * 2, r = a.isPlayer ? CTF.baseR + 3 : 8 + Math.random() * 8;
    const p = new THREE.Vector3(t.home.x + Math.cos(ang) * r, 0, t.home.z + Math.sin(ang) * r);
    p.y = w.h(p.x, p.z) + (a.isPlayer ? 1.5 : 9 + Math.random() * 6);
    for (let i = 0; i < 14 && w.col.blocked(p, 1.8); i++) p.y += 3;
    if (a.ctf) { a.ctf.key = ""; a.ctf.stuckN = 0; a.ctf.chkD = 1e9; }
    if (a.ctfK0) { a.K = a.ctfK0; a.ctfK0 = null; }
    return { pos: p, yaw: Math.atan2(t.home.x, t.home.z) };
  }

  // ── 깃발 ──
  // 이번 깃발 값: 경기 전체에서 몇 번째로 귀환할 깃발인지 (1, 2, 3 …점)
  flagValue() { return this.capN + 1; }

  // 깃발이 사라지는 순간(득점·운반 기체 격추) 다음 장소를 미리 정해 알린다: 방금 곳은 빼고 먼 쪽에서
  _queueFlag(wait) {
    const F = this.flag;
    F.state = "wait"; F.carrier = null; F.wait = wait; F.mini.group.visible = false; F.model.group.visible = false;
    F.next = pickSite(this.sites, F.site);
    for (const t of this.teams) for (const b of t.bots) if (b.ctf) b.ctf.key = "";
  }

  // 깃발을 세운다: 미리 정한 다음 장소(없으면 방금 곳은 빼고 먼 쪽에서 고른다)
  _placeFlag(prev, first = false) {
    const F = this.flag, L = this.sites;
    let st = F.next && F.next !== prev ? F.next : pickSite(L, first ? null : prev);
    if (L.length > 1 && st === prev) st = pickSite(L, prev);
    F.next = null;
    F.state = "site"; F.site = st; F.carrier = null; F.pos.copy(st.pos); F.wait = 0;
    F.model.group.position.set(st.pos.x, st.pos.y - 2.3, st.pos.z);
    F.model.group.visible = true; F.mini.group.visible = false;
    for (const t of this.teams) for (const b of t.bots) if (b.ctf) b.ctf.key = "";
    if (!first) {
      this.stats.respawns++;
      this._ev(`respawn ${st.name}`);
      this.s.hud.toast(`${this.flagValue()}점 깃발이 「${st.name}」에 나타났습니다`, "#ffd24a", 2.2, 22);
      this.s.hud.feed(`깃발 등장 (${this.flagValue()}점) ▸ ${st.name}`, "#ffd24a");
    } else this._ev(`spawn ${st.name}`);
  }

  _take(a) {
    const F = this.flag, t = this.teams[a.team], h = this.s.hud;
    F.state = "carried"; F.carrier = a; F.lastTeam = a.team; F.hold0 = this.time;
    t.grabs++; this.stats.pickups++;
    F.model.group.visible = false;
    this._ev(`pickup ${a.name} (${t.name}) @ ${F.site.name}`);
    if (a.isPlayer) { h.toast(`깃발 확보 (${this.flagValue()}점)! 우리 진영으로 귀환하세요`, "#ffd24a", 2.4, 26); this.s.game.sound.play("pickup"); GP.ev("capture"); }
    else if (a.team === 0) { h.toast(`${a.name} 깃발 확보 — 엄호하세요`, TEAM_CSS[0], 2, 22); this.s.game.sound.play("lock"); }
    else { h.toast(`${t.name}이 깃발을 가져갔습니다`, t.css, 1.8, 22); this.s.game.sound.play("warn"); }
    h.feed(`${a.name} ▸ 깃발 확보`, t.css);
    if (a.kind === "bot") { a.ctfK0 = a.K; a.K = Object.assign({}, a.K, { speed: a.K.speed * CTF.slow, accel: a.K.accel * 0.92 }); a.ctf.key = ""; }
    for (const tt of this.teams) for (const b of tt.bots) if (b.ctf) b.ctf.key = "";
  }

  // 운반 기체가 격추되면: 깃발은 떨어지지 않고 잠시 뒤 무작위 장소에
  _drop(a, k) {
    const F = this.flag, h = this.s.hud;
    if (F.carrier !== a) return;
    this.stats.drops++;
    this._ev(`drop ${a.name}${k ? " by " + k.name : ""}`);
    if (a.ctfK0) { a.K = a.ctfK0; a.ctfK0 = null; }
    this._queueFlag(CTF.respawnFlag);
    h.toast(a.isPlayer ? "격추! 깃발을 잃었습니다" : `깃발 운반 기체 격추 — 깃발이 「${this.flag.next.name}」에 다시 나타납니다`, a.isPlayer ? "#ff6b5a" : "#ffd24a", 2, 22);
  }

  // 득점: 이번 깃발 값만큼 점수, 3초 뒤 다른 장소에 값이 1 오른 새 깃발
  _capture(a) {
    const t = this.teams[a.team], h = this.s.hud, v = this.flagValue();
    t.pts += v; t.caps++; this.capN++;
    this.stats.captures++;
    this._ev(`capture ${a.name} (${t.name}) +${v} → ${t.pts}`);
    if (a.team === 0 && t.caps === 1) submitRecord(`ctf:fast:${this.s.map.id}`, Math.round(this.time * 10) / 10, true);   // 이 판 우리 팀 첫 귀환 시간
    if (a.ctfK0) { a.K = a.ctfK0; a.ctfK0 = null; }
    this._queueFlag(CTF.nextFlag);
    h.toast(a.team === 0 ? `깃발 귀환 +${v}점!` : `${t.name} 깃발 귀환 +${v}점`, a.team === 0 ? "#35ff7a" : t.css, 2.6, 30);
    h.feed(`${a.name} ▸ 깃발 귀환 +${v} (${t.name} ${t.pts}점)`, t.css);
    this._annT = 1.4;   // 득점 알림이 먼저 보이고, 조금 뒤 다음 깃발 안내
    this._ann = true;
    this.s.game.sound.play(a.team === 0 ? "lap" : "warn");
  }

  _ev(s) { const E = this.stats.events; if (E.length < 400) E.push(`${this.time.toFixed(1)}s ${s}`); }

  _flagTick(dt) {
    const F = this.flag, c = this.combat, cam = this.s.camera;
    if (F.state === "site") {
      // 줍기: 살아 있는 아무 기체나 깃발에 닿으면
      for (const a of c.actors) {
        if (!a.alive || (a.kind !== "player" && a.kind !== "bot") || a.team === undefined || a.team >= CTF.teams) continue;
        const r = CTF.pickR + a.radius;
        if (a.pos.distanceToSquared(F.pos) < r * r) { this._take(a); break; }
      }
      if (F.state === "site" && cam.position.distanceToSquared(F.pos) < 170 * 170) F.model.tick(dt, this.time, 0);
    } else if (F.state === "carried") {
      const a = F.carrier;
      if (!a.alive) { this._drop(a, null); return; }
      this.teams[a.team].held += dt;
      F.pos.copy(a.pos);
      const m = F.mini.group;
      m.visible = !(a.isPlayer && this.s.player.camMode === "fpv");   // 1인칭에서는 시야를 가리지 않게 숨긴다 (HUD 표시가 따로 있다)
      m.position.set(a.pos.x, a.pos.y + a.radius * 0.5 + 0.2, a.pos.z);
      const vx = a.vel.x, vz = a.vel.z, sp = Math.hypot(vx, vz);
      if (sp > 1) m.rotation.y = Math.atan2(vz, -vx);
      if (m.visible) F.mini.tick(dt, this.time, clamp(sp / 25, 0, 1));
      // 우리 진영에 닿으면 승리
      const t = this.teams[a.team];
      if (Math.hypot(a.pos.x - t.home.x, a.pos.z - t.home.z) < CTF.baseR + a.radius && a.pos.y - t.home.y < 32) this._capture(a);
    } else if (F.state === "wait") {
      if (this._annT > 0 && (this._annT -= dt) <= 0 && this._ann && F.next) { this.s.hud.toast(`다음 깃발 ${this.flagValue()}점 — ${Math.max(1, Math.ceil(F.wait))}초 뒤 「${F.next.name}」`, "#ffd24a", 1.6, 22); this._ann = false; }
      if ((F.wait -= dt) <= 0) this._placeFlag(F.site);
    }
    // 진영 깃발 천 (가까운 것만)
    for (const t of this.teams) if (cam.position.distanceToSquared(t.home) < 200 * 200) t.base.banner.tick(dt, this.time, 0.2);
  }

  _onKill(a, k) {
    const h = this.s.hud, me = this.me;
    if (a.kind !== "player" && a.kind !== "bot") return;
    if (this.flag && this.flag.carrier === a) this._drop(a, k);
    if (a.team < CTF.teams) this.teams[a.team].deaths++;
    if (k && k !== a && k.team !== a.team && k.team < CTF.teams) {
      this.teams[k.team].kills++; k.score += 100;
      h.feed(`${k.name} ▸ ${a.name}`, k === me ? "#ffd24a" : a === me ? "#ff6b5a" : TEAM_CSS[k.team] || "#cfd8e3");
      if (k === me) h.toast(`${a.name} 격파`, "#ffd24a", 1.1, 20);
    } else h.feed(`${a.name} 추락`, "#9fb4c8");
  }

  // ── AI ──
  // 할 일 고르기 (combat._think 끝에서 0.2~0.4초마다): 경로 점을 돌려주면 그리로 날고(쏘지 않는다), null 이면 교전
  _botGoal(a) {
    const C = a.ctf;
    if (!C || this.state !== "run" || !this.flag) return null;
    const F = this.flag, ai = a.ai, t = this.teams[a.team], hard = this.hard;
    const tg = ai.target, td = tg ? tg.pos.distanceTo(a.pos) : 1e9;
    const engage = hard ? 55 : 38, v = this.flagValue();
    // 판돈: 깃발 값이 크거나(3점 이상) 막판이면 깃발·요격에 더 매달린다
    const hi = v >= 3 || this.duration - this.time < CTF.late;
    // ① 내가 운반 중: 무조건 우리 진영으로 (장소 안이면 들어온 길을 거꾸로)
    if (F.carrier === a) return this._go(a, "home", t.air, F.site, true);
    // 깃발이 사라진 사이(다음 깃발 대기): 가까운 적과 싸우거나, 미리 알린 다음 장소 위 하늘로
    if (F.state !== "site" && F.state !== "carried") return tg && td < (F.next ? 60 : 120) ? null : this._go(a, "next", F.next ? F.next.top : this._mid(), null);
    const car = F.carrier;
    // ② 우리 팀이 운반 중: 호위 / 진영 앞 지키기
    if (car && car.team === a.team) {
      if (tg && (tg.pos.distanceTo(car.pos) < engage + 10 || td < 22)) return null;   // 운반 기체를 노리는 적부터
      const dHome = Math.hypot(car.pos.x - t.home.x, car.pos.z - t.home.z);
      if (C.role !== "wing" && dHome < 170 && a.pos.distanceTo(t.air) > 20) return this._go(a, "guardHome", t.air, null);   // 진영 길목 먼저 비우기
      if (a.pos.distanceTo(car.pos) > 24) return this._go(a, "escort", this._behind(car, C.goal), null, false, true);
      return tg && td < engage ? null : this._behind(car, C.goal);
    }
    // ③ 적이 운반 중: 요격 · 그 팀 진영 앞에서 기다리기
    if (car) {
      const d = a.pos.distanceTo(car.pos), ct = this.teams[car.team];
      // 이 깃발이 귀환하면 그 팀이 우리와 같아지거나 앞지른다 + 판돈이 크다 → 거리와 상관없이 막는다
      const urgent = hi && ct.pts + v >= t.pts;
      const reach = urgent ? 1e9 : hard ? 230 : 150;
      if (d < (hard ? 140 : 110) && this.combat._vis(a.pos, car, 2)) { ai.target = car; ai.los = true; return null; }   // 보이면 쫓으며 쏜다
      const myHome = a.pos.distanceTo(ct.air), carHome = car.pos.distanceTo(ct.air);
      if ((C.role === "support" || hard || urgent) && myHome < carHome * 0.85) return this._go(a, "camp" + car.team, ct.air, null);   // 그 팀 진영 앞에서 막는다
      if (d < reach || C.role === "runner" || C.role === "wing") {
        // 앞질러 갈 자리: 운반 기체 위치 + 속도 × 예측 시간 (어려움은 더 멀리 내다본다)
        _v.copy(car.pos).addScaledVector(car.vel, hard ? 2.2 : 0.8);
        return this._go(a, "chase", _v, null, false, true);
      }
      return tg && td < engage * 1.5 ? null : this._go(a, "chase", car.pos, null, false, true);
    }
    // ④ 깃발이 장소에 있다: 담당은 깃발로, 지원은 담당 곁에서 엄호 (담당이 없으면 지원이 간다)
    const dFlag = a.pos.distanceTo(F.pos);
    let runner = C.role === "runner";
    if (C.role === "support") { const r = this._mate(a, t); if (!r) runner = true; else if (dFlag + 30 < r.pos.distanceTo(F.pos) || (hi && dFlag < r.pos.distanceTo(F.pos) + 120)) runner = true; }   // 판돈이 크면 둘 다 깃발로
    if (C.role === "wing") {
      // 윙맨: 내가 깃발 가까이 있으면 엄호, 멀리 있으면 직접 깃발로 (내가 격추돼 있으면 혼자서)
      const me = this.me, dMe = me.alive ? me.pos.distanceTo(F.pos) : 1e9;
      runner = !me.alive || dFlag < dMe - 40 || dMe > 260;
      if (!runner) { if (tg && td < engage) return null; return me.alive && a.pos.distanceTo(me.pos) > 30 ? this._go(a, "wing", me.pos, null, false, true) : null; }
    }
    if (runner) {
      if (tg && td < (dFlag < 70 ? 14 : engage * (hi ? 0.4 : 0.6)) && dFlag > 40) return null;   // 깃발이 멀면 바로 붙은 적만 상대 (판돈이 크면 더 무시하고 달린다)
      return this._go(a, "flag", F.pos, F.site, false);
    }
    // 지원: 담당 곁 / 깃발 근처 공중에서 엄호
    if (tg && td < engage) return null;
    const r = this._mate(a, t);
    if (r && r.ctf && a.pos.distanceTo(r.pos) > 26) return this._go(a, "cover", r.pos, null, false, true);
    return this._go(a, "flagAir", F.site ? F.site.top : F.pos, null);
  }

  _mate(a, t) { for (const b of t.bots) if (b !== a && b.alive) return b; return null; }
  _mid() { return _u.set(0, this.nav.altAt(0, 0), 0); }
  _behind(car, out) {
    _w.set(car.vel.x, 0, car.vel.z); if (_w.lengthSq() < 1) _w.set(0, 0, 1); _w.normalize();
    return out.set(car.pos.x - _w.x * 9, car.pos.y + 2, car.pos.z - _w.z * 9);
  }

  // 경로를 따라 tgt 로. site: 장소 진입로를 쓴다 (out=true: 장소 안에서 밖으로 나가는 중). moving: 움직이는 목표(가끔 다시 찾기)
  _go(a, key, tgt, site, out = false, moving = false) {
    const C = a.ctf, P = C.path, now = this.time;
    // 가까이 보이면 곧장 (장소 안팎을 오가는 중은 제외)
    if (!site && a.pos.distanceToSquared(tgt) < 70 * 70 && this.s.world.col.visible(a.pos, tgt, 2.5)) { C.key = key + ":direct"; P.n = 0; return C.goal.copy(tgt); }
    if (C.key !== key || (moving && now > C.replanT) || P.n === 0) {
      // 경로 찾기는 한 프레임에 몇 번까지만 (깃발이 새로 나타나 모두가 한꺼번에 찾을 때 프레임이 튀지 않게). 순서를 못 받으면 다음 생각 때
      if (this._planLeft <= 0) { if (C.key === key && C.i < P.n) return P[C.i]; return C.goal.copy(tgt); }
      this._planLeft--;
      this._plan(a, key, tgt, site, out);
    }
    return C.i < P.n ? P[C.i] : C.goal.copy(tgt);
  }

  _plan(a, key, tgt, site, out) {
    const C = a.ctf, P = C.path, nav = this.nav;
    C.key = key; C.replanT = this.time + 3 + Math.random(); C.i = 0; C.tgt.copy(tgt); C.chkD = 1e9; C.chkT = 3;
    this.stats.replans++;
    P.n = 0;
    // 장소 안(진입로 근처)이면: 진입로를 거꾸로 (가장 가까운 점부터 바깥쪽으로), 위로 올라가 하늘길. 이미 밖이면 하늘길만
    let near = -1, nd = site ? a.pos.distanceTo(site.pos) : 1e9;
    if (site && out) for (let i = 0; i < site.path.length; i++) { const d = a.pos.distanceTo(site.path[i]); if (d < nd) { nd = d; near = i; } }
    if (site && out && nd < 40) {
      for (let i = near < 0 ? site.path.length - 1 : near; i >= 0; i--) P[P.n++].copy(site.path[i]);
      P[P.n++].copy(site.top);
      const tmp = this._tmp || (this._tmp = mkPath());
      nav.find(site.top, tgt, tmp);
      for (let i = 0; i < tmp.n && P.n < NAV_N; i++) P[P.n++].copy(tmp[i]);
      return;
    }
    if (site) {
      // 밖 → 장소 안: 하늘길로 진입로 위까지 → 수직으로 내려가 진입로 → 깃발
      const inside = a.pos.distanceTo(site.pos) < 30 && this.s.world.col.visible(a.pos, site.pos, 1.5);
      if (inside) { P[P.n++].copy(site.pos); return; }
      const tmp = this._tmp || (this._tmp = mkPath());
      nav.find(a.pos, site.top, tmp);
      for (let i = 0; i < tmp.n && P.n < NAV_N - site.path.length - 1; i++) P[P.n++].copy(tmp[i]);
      for (const q of site.path) P[P.n++].copy(q);
      P[P.n++].copy(site.pos);
      return;
    }
    nav.find(a.pos, tgt, P);
  }

  // 매 프레임: 경로 점 도착 → 다음 점 · 막힘 감시 (오래 막히면 다시 찾기 → 진영으로 순간 복귀)
  _navTick(dt) {
    for (const t of this.teams) for (const a of t.bots) {
      const C = a.ctf;
      if (!C || !a.alive) continue;
      const P = C.path, g = a.ai.goal;
      if (P.n && C.i < P.n && g === P[C.i]) {
        const last = C.i === P.n - 1, R = last ? 2.5 : C.key === "flag" || C.key === "home" ? 4.5 : 7;
        if (a.pos.distanceToSquared(g) < R * R && !last) { C.i++; a.ai.goal = P[C.i]; C.chkD = 1e9; }
      }
      // 막힘 감시: 목표가 있는데 3초 동안 4 m 도 가까워지지 않으면
      const goal = a.ai.goal;
      if (!goal) { C.stuckN = 0; C.chkD = 1e9; continue; }
      if ((C.chkT -= dt) > 0) continue;
      C.chkT = 3;
      const d = a.pos.distanceTo(goal);
      if (d > 6 && d > C.chkD - 4) {
        C.stuckN++;
        if (C.stuckN === 2 || C.stuckN === 4) { C.key = ""; this._unstick(a); }
        else if (C.stuckN >= 6) this._teleport(a);
      } else C.stuckN = Math.max(0, C.stuckN - 1);
      C.chkD = d;
    }
  }
  // 살짝 비켜 오르기: 지금 자리 위쪽(막히지 않은 곳)을 첫 경로 점으로
  _unstick(a) {
    const C = a.ctf, w = this.s.world;
    _v.copy(a.pos); _v.y += 10;
    if (w.col.blocked(_v, 2) || !w.col.visible(a.pos, _v, 1.5)) { _v.copy(a.pos).addScaledVector(_w.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), 10); }
    a.vel.multiplyScalar(0.3);
    a.ai.orbit = -a.ai.orbit;
    C.goal.copy(_v); a.ai.goal = C.goal; C.path.n = 0;
    this.stats.replans++;
  }
  _teleport(a) {
    const C = a.ctf, F = this.flag;
    this.stats.teleports++;
    this._ev(`teleport ${a.name} (${C.key})`);
    if (F.carrier === a && F.site) a.pos.copy(F.site.top);   // 운반 중이면 진영 대신 장소 바깥 하늘로
    else a.pos.copy(this._spawn(a).pos);
    a.vel.set(0, 0, 0); a.model.position.copy(a.pos);
    C.stuckN = 0; C.key = ""; C.chkD = 1e9; a.ai.goal = null; a.ai.think = 0;
  }

  // ── 진행 ──
  update(dt) {
    super.update(dt);
    if (this.state !== "run" || this.cut || !this.flag) return;
    const F = this.flag;
    if (F.carrier === this.me && this.me.alive) this.s.player.body.boost *= CTF.slow;   // 운반 중 속도 감소 (전투 시스템이 매 프레임 정한 값 위에)
    if (F.state !== "done") this._flagTick(dt);
    this._navTick(dt);
    this._planLeft = 2;
    if (this.endT > 0 && (this.endT -= dt) <= 0) return this._end();
    if (this.endT < 0 && this.time >= this.duration) {
      // 시간 종료: 점수 1위 팀이 승리 (지금 깃발을 들고 있어도 점수는 없다). 아무도 득점 못 했으면 승리 팀 없음
      const top = this.ranking()[0];
      this.winTeam = top.pts > 0 ? top.id : -1; this.winHow = "time";
      this._ev(`timeout winner ${this.winTeam >= 0 ? top.name + " " + top.pts : "없음"}`);
      this._end();
    }
  }

  // 순위: 점수 → 깃발 보유 시간(운반한 시간 합) → 격추 → 적게 격추당한 팀
  //  같은 점수면 깃발을 더 오래 들고 버틴 팀이 앞선다 (깃발을 두고 더 많이 다툰 팀. 격추 수보다 이 모드의 목적에 가깝다)
  ranking() {
    return [...this.teams].sort((a, b) => b.pts - a.pts || b.held - a.held || b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
  }

  _end() {
    if (this.state === "done") return;
    const rk = this.ranking(), mine = rk.indexOf(this.teams[0]) + 1, me = this.me, T0 = this.teams[0];
    if (this.winTeam === undefined) this.winTeam = rk[0].pts > 0 ? rk[0].id : -1;
    const win = this.winTeam === 0, map = this.s.map.id;
    const rec = submitRecord(`ctf:rank:${map}`, mine, true);
    const recP = T0.pts > 0 && submitRecord(`ctf:pts:${map}`, T0.pts);   // 최고 점수 (우리 팀)
    if (win) { records[`ctf:wins:${map}`] = (records[`ctf:wins:${map}`] | 0) + 1; save(); }
    const W = this.teams[this.winTeam];
    const how = W ? `${W.name} ${W.pts}점 승리` : "득점 팀 없음";
    this.finish({
      title: win ? "승리!" : `${mine}위`, sub: `깃발뺏기 · ${this.s.map.name} · 시간 종료 · ${how} · 깃발 ${this.capN}개 귀환`, win, record: rec || recP, stars: win ? 3 : mine <= 3 ? 2 : mine <= 5 ? 1 : 0,
      board: { cols: ["점수", "귀환", "보유", "격추"], rows: rk.map((t) => ({ name: t.name + (t.id === 0 ? " (우리)" : ""), me: t.id === 0, vals: [`${t.pts}점`, t.caps, mmss(t.held), t.kills] })) },
      lines: [{ label: "우리 팀 순위", value: `${mine} / ${CTF.teams}` }, { label: "우리 팀 점수", value: `${T0.pts}점 (귀환 ${T0.caps})` }, { label: "깃발 보유", value: mmss(T0.held) }, { label: "내 격추", value: `${me.kills}` },
        { label: "최고 순위", value: `${records[`ctf:rank:${map}`]}위` }, ...(records[`ctf:pts:${map}`] ? [{ label: "최고 점수", value: `${records[`ctf:pts:${map}`]}점` }] : []),
        ...(records[`ctf:fast:${map}`] ? [{ label: "최단 첫 귀환", value: fmtTime(records[`ctf:fast:${map}`]) }] : [])],
    });
  }

  nearEnd() { return this.endT < 0 && this.duration - this.time < 25; }

  missionObjective(o) {
    const F = this.flag, me = this.me;
    if (!F) return null;
    if (F.carrier === me) { o.pos = this.teams[0].air; o.label = "우리 진영"; o.color = TEAM_CSS[0]; return o; }
    if (F.state === "wait") { if (!F.next) return null; o.pos = F.next.pos; o.label = `다음 깃발 · ${this.flagValue()}점`; o.color = "#ffd24a"; return o; }
    o.pos = F.pos; o.label = F.carrier ? `깃발 · ${this.teams[F.carrier.team].name}` : "깃발"; o.color = F.carrier ? TEAM_CSS[F.carrier.team] : "#ffd24a";
    return o;
  }

  hud(h) {
    const u = h.u, L = h.L, s = this.s, me = this.me, F = this.flag;
    drawCombatHud(this.combat, h);
    if (this.cut) return;
    this.hudCountdown(h);
    if (h.lvl === "off" || !F) return;
    const full = h.lvl === "full", left = Math.max(0, this.duration - this.time);
    h.timer(fmtTime(left), left < 30 ? "#ff6b5a" : "#fff", "#ffd24a");
    // 시계판 오른쪽: 이번 깃발 값 (크게, 언제나)
    // 너비: 작은 화면은 글자가 최소 크기(8.5px)에 걸려 상대적으로 커지므로 글자 폭에 맞춰 넓힌다 (한글 한 자 ≈ 1em, 숫자 ≈ 0.62em)
    const v = this.flagValue(), lab = Math.max(11 * u, 8.5), big = Math.max(24 * u, 8.5);
    const bw = Math.max(112 * u, 5 * lab + (String(v).length * 0.62 + 1) * big + 34 * u), bh = 40 * u, bx = L.cx + 92 * u, by = L.t;
    h.plate(bx, by, bw, bh, { skew: 0.16, accent: "#ffd24a" });
    h.text(F.state === "wait" ? "다음 깃발" : "이번 깃발", bx + 14 * u, by + bh / 2 + 1 * u, { size: 11, base: "middle", color: "#ffe9a8", shadow: false });
    h.text(`${v}점`, bx + bw - 12 * u, by + bh / 2 + 1 * u, { size: 24, base: "middle", align: "right", bold: true, mono: true, color: "#ffd24a", shadow: false });
    // 왼쪽 위: 8팀 현황 (점수 → 보유 시간 순. 운반 중인 팀은 ⚑)
    const rk = this._rk || (this._rk = this.teams.slice());
    rk.sort((a, b) => b.pts - a.pts || b.held - a.held || b.kills - a.kills || a.id - b.id);
    const x = L.l, y = L.t, rh = (full ? 17 : 15) * u, pw = (full ? 212 : 196) * u, ph = 26 * u + rk.length * rh;
    const cP = x + pw - 74 * u, cC = x + pw - 42 * u, cK = x + pw - 10 * u;   // 점수 · 귀환 · 격추 열 (오른쪽 끝)
    h.plate(x, y, pw, ph, { accent: "#ffd24a", skew: 0.04 });
    h.text("깃발뺏기 · 8팀", x + 12 * u, y + 12 * u, { size: 11, base: "middle", bold: true, color: "#ffd24a", shadow: false });
    h.text("점수", cP, y + 12 * u, { size: 10, base: "middle", align: "right", color: "#8fa0b8", shadow: false });
    h.text("⚑", cC, y + 12 * u, { size: 10, base: "middle", align: "right", color: "#8fa0b8", shadow: false });
    h.text("격추", cK, y + 12 * u, { size: 10, base: "middle", align: "right", color: "#8fa0b8", shadow: false });
    for (let i = 0; i < rk.length; i++) {
      const t = rk[i], yy = y + 24 * u + i * rh + rh / 2, hold = F.carrier && F.carrier.team === t.id;
      h.g.fillStyle = t.css; h.g.fillRect(x + 10 * u, yy - 5 * u, 9 * u, 10 * u);
      h.text((hold ? "⚑ " : "") + t.name + (t.id === 0 ? " (우리)" : ""), x + 25 * u, yy, { size: 12, base: "middle", color: hold ? "#ffd24a" : t.id === 0 ? "#fff" : "#d6deea", bold: hold || t.id === 0, shadow: false });
      h.text(`${t.pts}`, cP, yy, { size: 12, base: "middle", align: "right", mono: true, bold: true, color: t.pts ? "#fff" : "#7f8ea3", shadow: false });
      h.text(`${t.caps}`, cC, yy, { size: 11.5, base: "middle", align: "right", mono: true, color: "#ffe9a8", shadow: false });
      h.text(`${t.kills}`, cK, yy, { size: 11.5, base: "middle", align: "right", mono: true, color: "#b4c2d4", shadow: false });
    }
    // 가운데 위 상태 줄
    let msg = "", mc = "#ffd24a";
    if (F.state === "site") msg = `${v}점 깃발: ${F.site.name} (${F.site.kind})`;
    else if (F.state === "wait") msg = F.next ? `다음 깃발 ${Math.max(1, Math.ceil(F.wait))}초 뒤 · ${F.next.name}` : "깃발이 곧 다른 장소에 나타납니다";
    else if (F.carrier === me) { msg = `⚑ ${v}점 깃발 운반 중 — 우리 진영으로! (속도 감소 · 위치 노출)`; mc = "#ffd24a"; }
    else if (F.carrier) { const ct = this.teams[F.carrier.team]; msg = F.carrier.team === 0 ? `⚑ ${F.carrier.name} ${v}점 깃발 운반 중 — 엄호하세요` : `⚑ ${ct.name} ${v}점 깃발 운반 중 — 막으세요!`; mc = ct.css; }
    if (msg) {
      const tw = Math.min(h.W - 40 * u, (msg.length * 12.5 + 30) * u), th = 22 * u, ty = L.subY + 4 * u;
      h.plate(L.cx - tw / 2, ty, tw, th, { skew: 0.2, accent: mc });
      h.text(msg, L.cx, ty + th / 2 + 1 * u, { size: 12.5, align: "center", base: "middle", color: "#fff", shadow: false });
    }
    // 표지: 깃발(언제나, 화면 밖이면 가장자리 화살표) · 운반 중이면 우리 진영
    if (me.alive) {
      if (F.carrier === me) {
        const t = this.teams[0];
        h.marker(t.air, s.camera, TEAM_CSS[0], "우리 진영", t.air.distanceTo(me.pos));
      } else if (F.state === "wait") {
        if (F.next) h.marker(F.next.pos, s.camera, "#ffd24a", `다음 깃발 ${this.flagValue()}점`, F.next.pos.distanceTo(me.pos));
      } else {
        const col = F.carrier ? TEAM_CSS[F.carrier.team] : "#ffd24a";
        h.marker(F.pos, s.camera, col, F.carrier ? `⚑ ${this.teams[F.carrier.team].name}` : `⚑ 깃발 ${this.flagValue()}점`, F.pos.distanceTo(me.pos));
        if (F.carrier && F.carrier.team === 0) h.marker(this.teams[0].air, s.camera, TEAM_CSS[0], "우리 진영", this.teams[0].air.distanceTo(me.pos));
      }
    }
  }

  dispose() {
    if (this.flag) { this.flag.model.dispose(); this.flag.mini.dispose(); }
    for (const t of this.teams) if (t.base) t.base.dispose();
    super.dispose();
  }
}

registerMode("ctf", CtfMode);
