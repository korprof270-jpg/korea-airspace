// 전투 시스템: 액터(플레이어·AI 드론·포탑·코어·호송 차량), 레이저·미사일, 아이템, 피해·격추, 전투 HUD
import { FairFire } from "./fairfire.js";
import * as THREE from "../vendor/three.module.min.js";
import { buildDrone, botLook } from "./dronemodel.js";
import { mergeStatic } from "./mergemodel.js";
import { buildTurretModel } from "./unitskin.js";
import { DIFFICULTY, settings, clamp } from "./config.js";
import { Units, buildJet } from "./enemies.js";
import { factionModel } from "./factions.js";
import { foePaint } from "./foepaint.js";
import { modelHigh } from "./modeltier.js";
import { hiKindDecor } from "./kinddetail.js";
import * as GP from "./garage.js";
import { SkillSys } from "./skills.js";
import { makeItemModel } from "./itemmodels.js";
import { rollRank, rankStats, baseLevel, clampRank } from "./ranks.js";
import { EnemyGlow, DroneTrails } from "./enemyglow.js";
import { AimAssist } from "./aimassist.js";
import { HitFeel } from "./hitfeel.js";
import { HitFx } from "./hitfx.js";
import { easeTurn, decay } from "./motion.js";
import { zoneOf, zoneMul } from "./hitzones.js";   // 부위별 피해

export const ITEMS = {
  repair: { name: "수리 키트", color: 0x35ff7a, instant: true, icon: "✚" },
  missiles: { name: "미사일 팩", color: 0xff8a1f, instant: true, icon: "▲" },
  shield: { name: "실드", color: 0x21d4fd, icon: "◈" },
  boost: { name: "부스터", color: 0xffe14a, icon: "»" },
  overcharge: { name: "과충전", color: 0xff4ad6, icon: "ϟ" },
  emp: { name: "EMP", color: 0xb8c8ff, icon: "✺" },
};
export const ITEM_SLOTS = 2;   // 보관 아이템은 두 개까지. 가득 차면 더 집을 수 없다
const ITEM_POOL = ["repair", "repair", "repair", "missiles", "missiles", "missiles", "shield", "shield", "boost", "overcharge", "emp"];
const CALLSIGNS = ["독수리", "송골매", "까치", "올빼미", "참매", "황조롱이", "두루미", "갈매기", "부엉이", "제비", "물수리", "직박구리", "말똥가리", "솔부엉이"];
// 팀 색: 0 청 · 1 홍 · 2 자 · 3 주 (기존 2·4팀 모드) + 4 녹 · 5 황 · 6 청록 · 7 분홍 (깃발뺏기 8팀). 앞 네 색은 그대로 둔다
export const TEAM_COLOR = [0x2f8cff, 0xff2d3d, 0xb44cff, 0xff8a1f, 0x3ddc5a, 0xffd21f, 0x19d6c8, 0xff5fb4];
export const TEAM_CSS = ["#5aa9ff", "#ff5a66", "#c77dff", "#ff9a3a", "#5ee87a", "#ffdc4a", "#3ee6da", "#ff86c6"];

// AI 드론 종류
export const KINDS = {
  grunt: { hp: 70, radius: 0.9, scale: 2.6, speed: 19, accel: 15, dmg: 6, rate: 4, range: 26, missiles: 1, score: 100 },
  ace: { hp: 100, radius: 0.9, scale: 2.6, speed: 25, accel: 21, dmg: 7, rate: 5, range: 30, missiles: 2, score: 150 },
  kamikaze: { hp: 34, radius: 0.8, scale: 2.2, speed: 27, accel: 24, dmg: 0, rate: 0, range: 0, missiles: 0, score: 80, boom: 38 },
  gunship: { hp: 240, radius: 1.7, scale: 5, speed: 12, accel: 8, dmg: 8, rate: 6, range: 38, missiles: 6, score: 300 },
  jet: { hp: 60, radius: 1.3, scale: 1, speed: 34, accel: 16, dmg: 5, rate: 6, range: 44, missiles: 2, score: 180, model: buildJet, name: "전투기" },   // 빠르게 스쳐 지나가며 쏜다
  boss: { hp: 1500, radius: 5.5, scale: 17, speed: 8, accel: 4, dmg: 9, rate: 7, range: 55, missiles: 99, score: 2000 },
  // 서바이벌 전선전(director.js)의 특수 기체. base: 외형을 빌려 올 기본 종류
  shield: { hp: 150, radius: 1.1, scale: 3.0, speed: 15, accel: 11, dmg: 7, rate: 4, range: 20, missiles: 0, score: 220, name: "방패기", base: "grunt", turn: 1.3, front: 0.12 },   // 정면 에너지 방패: 앞에서 맞으면 피해 12%만
  sniper: { hp: 80, radius: 1.0, scale: 2.8, speed: 16, accel: 12, dmg: 0, rate: 0, range: 130, missiles: 0, score: 250, name: "저격기", base: "ace", snipe: 34 },               // 1.2초 조준선 예고 후 강한 한 발
  carrier: { hp: 420, radius: 2.0, scale: 5.4, speed: 9, accel: 6, dmg: 6, rate: 3, range: 60, missiles: 2, score: 400, name: "모함기", base: "gunship", brood: 3 },            // 소형 자폭기를 주기적으로 풀어 놓는다
  stealth: { hp: 75, radius: 0.9, scale: 2.5, speed: 26, accel: 22, dmg: 8, rate: 5, range: 26, missiles: 1, score: 230, name: "스텔스기", base: "ace", cloak: 60 },             // 60m 밖에서는 거의 보이지 않고 레이더에도 없다
};
const SNIPE_T = 1.2, SNIPE_FREEZE = 0.9;   // 저격: 예고 시간 · 이 시각부터 조준선이 고정된다(옆으로 피하면 빗나간다)

const HIT_T = 0.32;               // 조준선 명중 표시가 남는 시간(초)
const ACRO_K = 1.1, SPEED_DMG = 0.3;   // 아크로 보정(체력·피해·연사 +10%) · 최고 속도에서 피해 +30%
const LASER_SPEED = 170;         // 플레이어 레이저 탄속(m/s). 적 탄은 더 느려 보고 피할 수 있다
export const PLAYER_HP = 150, BOT_HP = 1.5, SHIELD_HP = 120;
const RESPAWN = 5, RESPAWN_ME = 3;
const HITBOX = 1.3;       // 내가 쏜 레이저·미사일의 명중 판정 배율 (포탑·코어 등 구조물만, 적 드론은 1배)
const hb = (o) => (o.kind === "bot" || o.remote ? 1 : HITBOX);        // 격추 후 재출격까지(초)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const _pn = new THREE.Vector3();   // 보호판 면 방향
const _des = new THREE.Vector3(), _aim = new THREE.Vector3();
const _hit = { depth: 0, normal: new THREE.Vector3(), collider: null };
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _eu = new THREE.Euler();
const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const _s = {};
const pick = (L) => L[(Math.random() * L.length) | 0];
// 적 무전 (AI 상태가 바뀔 때 가끔 한 줄)
const BARK = {
  spot: ["적기 발견!", "목표 포착, 교전한다!", "적 드론 확인!", "저기 있다!"],
  bait: ["정면은 내가 맡는다!", "내가 끌어들인다, 돌아 들어가!", "시선 끈다, 엄호해!"],
  flank: ["우회한다, 엄호해!", "측면으로 돌아간다!", "뒤로 돌아 들어간다!"],
  behind: ["뒤를 잡았다!", "후방 확보, 사격 개시!", "꼬리 물었다!"],
  retreat: ["후퇴한다!", "피해가 크다, 이탈한다!", "엄호해! 빠진다!"],
  juke: ["회피 기동!", "조준당했다, 피해!", "락온 경보!"],
  down: ["당했다! 놈을 잡아!", "아군 격추!", "윙맨이 떨어졌다!"],
  back: ["복귀한다, 다시 붙는다!", "전열 복귀!"],
};

// 고속 회피: 최대 충전 · 한 칸 다시 차는 시간(초) · 무적 시간 · 밀어내는 속도(m/s)
export const DODGE = { max: 2, cool: 6, iframe: 0.45, push: 26 };

// 리스폰 직후 무적 시간(초)
export const SPAWN_GOD = 3;

// 특수 기체 외형 덧붙이기 (mergeStatic 전에): 방패기 = 앞쪽 반구 방패(따로 그림), 저격기 = 긴 포신, 모함기 = 배 아래 격납 포드
function decorKind(model, kind, K) {
  const s = K.scale / 2.6;
  if (kind === "shield") {   // 방패기: 막은 자리에만 육각 조각이 뜬다 (fx.shield). 앞쪽 방출기는 kinddetail.js
  } else if (kind === "sniper") {
    const dark = new THREE.MeshLambertMaterial({ color: 0x1a1d24 }), eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2040).multiplyScalar(2.4) });
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * s, 0.1 * s, 2.6 * s, 8), dark); br.rotation.x = Math.PI / 2; br.position.set(0, -0.12 * s, -1.6 * s);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.13 * s, 8, 6), eye); lens.position.set(0, 0.12 * s, -0.75 * s);
    model.add(br, lens);
  } else if (kind === "carrier") {
    const dark = new THREE.MeshLambertMaterial({ color: 0x2a2e36 }), amb = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb300).multiplyScalar(2) });
    for (const x of [-0.75, 0.75]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.7 * s, 0.55 * s, 1.9 * s), dark); pod.position.set(x * s, -0.55 * s, 0);
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.72 * s, 0.1 * s, 1.92 * s), amb); st.position.set(x * s, -0.4 * s, 0);
      model.add(pod, st);
    }
  }
  if (modelHigh()) hiKindDecor(model, kind, s);   // 높음: 방출기·포신 제동기·격납 해치 같은 잔 부품 (kinddetail.js)
}

export class Combat {
  // handlers: { ffa, onKill(victim, killer), onDamage(victim, amount, attacker), spawnPoint(actor), items(개수) }
  constructor(session, handlers = {}) {
    this.s = session; this.w = session.world; this.fx = session.fx; this.snd = session.game.sound;
    this.feel = session.feel;      // 화면 효과 관리자: 공격·명중·피해 사건을 알린다
    this.h = handlers;
    this.ffa = !!handlers.ffa;
    this.trails = new DroneTrails(this);   // 적 드론이 지나온 길 2.6초
    this.glow = new EnemyGlow(this);   // 적 윤곽선 빛 (붉은 테두리)
    this.pFair = GP.pilotFair(session.cfg);                  // 파일럿 능력치·패시브: 온라인·PvP 에서는 끈다
    this.pf = (id) => this.pFair && GP.pilotHas(id);
    this.pc = this.pFair ? GP.pilotChar() : "";                // 파일럿 캐릭터 특성 (대전에서는 끈다)
    this.L = handlers.baseStats ? GP.baseLoadout() : GP.loadout(null, null, { pilot: this.pFair });   // 격납고 파츠·효과 (PvP: 파츠 능력치 미적용, 외형 효과만)
    this.skillK = handlers.skillK ?? 1;         // 스킬이 주는 피해 배율 (PvP 0.6)
    this._sk = 0;                                // > 0: 지금 스킬이 피해를 주는 중 (스킬 탄·미사일은 skl 표시로 이어 받는다)
    this._net = false;                           // 네트워크로 받은 피해를 적용하는 중
    this.lockNeed = 0.7 * Math.max(0.35, 1 + this.L.lock);
    const sense = 170 * Math.max(0.5, 1 + this.L.range);   // 센서 부품: 조준 보조·락온 거리
    this.aimRange = sense * 1.1;     // 레이저 조준점(조준 보조) 범위 10% 확대
    this.lockRange = sense * 1.15;   // 미사일 락온(공격) 범위 15% 확대
    this.diff = DIFFICULTY[session.cfg.difficulty || settings.difficulty] || DIFFICULTY.normal;
    this.actors = []; this.shots = []; this.missiles = []; this.pickups = [];
    this.id = 1;
    this.hitfx = new HitFx(this);   // 내 공격의 명중 연출 (hitfx.js)
    this.hurtT = 0; this.hurtDir = new THREE.Vector3(); this.warn = 0; this.hitMark = 0;
    this.lock = null; this.lockT = 0; this.aim = null;
    this.killMark = 0;             // 내가 격파한 직후 잠깐 > 0 (HUD 격파 표시용)
    this.killName = ""; this.killBig = 1; this.killStreak = 0; this.killAt = -99;   // 격파 표시: 이름·크기·연속 격파 수
    this.hitKind = "hp"; this.hitAmt = 0;   // 마지막 명중: hp | shield, 피해량 (조준선 명중 표시)
    this.hurts = [];               // 피격 방향 표시: { pos, t, amt } (여러 방향에서 동시에 맞으면 각각)
    this.hurtAmt = 0;              // 마지막으로 받은 피해량
    this.warnDist = 999;           // 나를 쫓는 미사일까지의 최소 거리(m)
    this.missileGeo = new THREE.CylinderGeometry(0.1, 0.24, 1.9, 8);
    this.mGlowGeo = new THREE.SphereGeometry(0.75, 12, 8);
    this.missileGeo.rotateX(Math.PI / 2);
    this.missileMat = new THREE.MeshLambertMaterial({ color: 0xe9edf2, emissive: 0x552200 });
    this.pickGeo = new THREE.OctahedronGeometry(1.15, 0);
    this.ringGeo = new THREE.TorusGeometry(1.8, 0.09, 6, 32);
    this.beamGeo = new THREE.CylinderGeometry(0.32, 0.32, 44, 8, 1, true);
    this.haloGeo = new THREE.SphereGeometry(2.3, 16, 10);
    this.extra = [];
    this.level = baseLevel(session.cfg, session.cfg.difficulty || settings.difficulty);   // 이 판 적들의 기준 계급
    this.units = new Units(this);     // 전차·대공 로봇·전투함·거대로봇
    this.fair = new FairFire(this);   // 공정한 사선: 갇힌 적 옮기기 (fairfire.js)
    this.botN = 0;
    this.fx.col = this.w.col;      // 격추 잔해가 지형·건물에 튄다
    this.fx.waterY = this.w.waterY ?? null;   // 물 위에는 그을음 자국을 남기지 않는다
    this.fx.onWreckHit = (p, size) => this.snd.play("explode", this.volAt(p) * (0.35 + size * 0.1), this.panAt(p), 1.3);
    this.radio = null;             // 적 무전 한 줄 { who, text, t } — combathud 가 그린다
    this.barkNext = 4 + Math.random() * 3;   // 다음 무전이 가능한 시각(전투 시작 직후 몇 초는 조용히)
    this._coordT = 1;              // 협공 역할 다시 정하기까지(초)
    this._roleUntil = 0;
  }

  // 적 무전: 내게 적대적인 가까운 기체만, 6.5~8초에 한 번 이하
  bark(a, kind) {
    if (!this.barks) return false;   // 적 무전 패널은 쓰지 않는다 (사용자 요청). 다시 켜려면 combat.barks = true
    const p = this.player, t = this.s.time;
    if (!p || !a || !a.alive || t < this.barkNext || !this.hostile(a, p) || a.remote) return false;
    if (a.pos.distanceToSquared(p.pos) > 300 * 300) return false;
    this.barkNext = t + 6.5 + Math.random() * 1.5;
    this.radio = { who: a.name || "적기", text: pick(BARK[kind]), t: 0, kind };
    this.snd.play("radio", 0.32);
    return true;
  }

  // 개인전(ffa)에서도 같은 squad 끼리는 적이 아니다 (전선전: 나와 내 편 오브젝트 · 전선의 적 부대)
  hostile(a, b) { return a !== b && a.alive && b.alive && (this.ffa ? !(a.squad && a.squad === b.squad) : a.team !== b.team); }
  volAt(p) { return clamp(1.15 - this.s.camera.position.distanceTo(p) / 140, 0, 1); }
  // 소리의 좌우 위치(-1..1): 카메라 기준 오른쪽이 +
  panAt(p) {
    const cam = this.s.camera;
    _p1.copy(p).sub(cam.position);
    const d = _p1.length();
    if (d < 0.5) return 0;
    return clamp(_p1.dot(_p2.set(1, 0, 0).applyQuaternion(cam.quaternion)) / d, -1, 1) * 0.85;
  }
  // 폭발이 가까우면 화면을 흔든다. power: 폭발 크기(1 = 드론)
  _blast(pos, power) {
    const p = this.player;
    if (!p || !p.alive) return;
    const d = pos.distanceTo(p.pos), R = 16 + 14 * power;
    if (d < R) this.feel.emit("blast", Math.min(1, (1 - d / R) * (0.55 + 0.2 * power)), pos);
  }

  _actor(o) {
    const a = Object.assign({
      id: this.id++, name: "", kind: "bot", team: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), quat: new THREE.Quaternion(),
      radius: 0.9, hp: 100, maxHp: 100, shield: 0, shieldT: 0, alive: true, respawns: false, respawnT: 0, score: 0, kills: 0, deaths: 0,
      heat: 0, overheated: false, fireT: 0, missiles: 0, missileT: 0, items: [], sel: 0, boostT: 0, overT: 0, stunT: 0,
      model: null, ai: null, static: false, targetable: true, invulnerable: false, flash: 0,
    }, o);
    this.actors.push(a);
    return a;
  }

  // ── 액터 생성 ──
  addPlayer(team = 0, name = "나") {
    const pl = this.s.player, b = pl.body;
    this.player = this._actor({ name, kind: "player", team, pos: b.pos, vel: b.vel, quat: b.quat, radius: Math.max(0.45, b.radius * 2), hp: PLAYER_HP * (1 + this.L.hp), maxHp: PLAYER_HP * (1 + this.L.hp), missiles: 4 + this.L.mStart, respawns: true, isPlayer: true });
    this._acroHp();   // 아크로 보정은 출격 전(카운트다운)부터 적용
    return this.player;
  }

  spawnBot(o = {}) {
    const kind = o.kind || "grunt", K = KINDS[kind], team = o.team ?? 1;
    if (o.pos && this.w.offLand && this.w.offLand(o.pos.x, o.pos.z)) {   // 허공 아래쪽에 나타나지 않게: 가까운 땅 위로
      const w = this.w, q = w.nearLand(o.pos.x, o.pos.z), gy = q ? w.h(q.x, q.z) : 0;
      if (q && (o.pos.y < gy + 6 || q.d > 30)) o = Object.assign({}, o, { pos: new THREE.Vector3(q.x, Math.max(o.pos.y, gy + 14), q.z) });   // 땅에서 너무 먼 자리도 끌어온다
    }
    const col = this.ffa ? [0xff2d3d, 0xffc400, 0xb44cff, 0x35ff7a, 0xff7a1a, 0x21d4fd, 0xff5ad6, 0xffffff, 0x9be15d][this.botN % 9] : TEAM_COLOR[team];
    // 적은 계급을 갖는다: 포인트 색·불빛·고리가 계급 색, 능력치도 계급만큼 오른다 (아군은 계급 없이 흰 고리)
    const enemy = this.ffa || team !== 0, rk = enemy ? rankStats(o.rank !== undefined ? clampRank(o.rank) : rollRank(this.level, kind)) : null;
    const look = botLook(K.base || kind, this.ffa ? 1 : team);
    if (enemy && !this.ffa) look.frameColor = "#" + foePaint(this.s.cfg, { ace: "heavytank", kamikaze: "lighttank", gunship: "shieldbot" }[K.base || kind]).toString(16).padStart(6, "0");   // 적 드론 동체도 진영 색
    if (rk) { const hex = "#" + rk.color.toString(16).padStart(6, "0"); look.accentColor = hex; look.ledColor = hex; look.propColor = hex; look.tier = rk.tier; }   // 계급 단계가 높을수록 장비가 붙는다 (fighters.js)
    // 에일(외계) 진영: 짙은 보라 생체 외피, 촉수형 프레임, 보랏빛 날개 (포인트 색은 계급 색 유지)
    if (enemy && this.s.cfg.faction === "ail") Object.assign(look, { frame: kind === "gunship" || kind === "boss" ? "hexa" : "tri", canopy: "pod", skin: "solid", frameColor: "#1c0d33", propColor: "#c060ff", ledColor: "#e0b0ff", ledMode: "solid" });
    const fm = enemy && this.s.cfg.faction ? factionModel(this.s.cfg.faction, K.base || kind, rk ? rk.color : 0xff2d3d) : null;   // 진영 외형 (기계 병기 / 외계 생명체)
    const model = fm || (K.model ? K.model(rk ? rk.color : 0xe8f4ff) : buildDrone(look, K.scale, { halo: this.multi ? TEAM_COLOR[team] : rk ? rk.color : 0xe8f4ff, hd: true, hdTint: enemy && rk ? rk.color : 0 }));   // 4팀전: 고리는 팀 색, 포인트는 계급 색
    if (K.base) decorKind(model, kind, K);
    mergeStatic(model);   // 부품을 재질별로 합쳐 그리기 호출을 줄인다 (움직이는 부품은 그대로)
    this.w.scene.add(model);
    const skill = this.diff.bot * (o.skill || 1) * (rk ? rk.skill : 1), hpk = rk ? rk.hp : 1;
    const a = this._actor({
      name: (rk ? rk.name + " " : "") + (o.name || (enemy && this.s.cfg.faction === "ail" ? `에일 ${K.name || "추적체"}` : K.name || CALLSIGNS[this.botN % CALLSIGNS.length])), rk, kind: "bot", botKind: kind, team, model, color: col,
      radius: K.radius, hp: K.hp * (o.hpScale || 1) * (kind === "boss" ? 1 : BOT_HP) * hpk, maxHp: K.hp * (o.hpScale || 1) * (kind === "boss" ? 1 : BOT_HP) * hpk, missiles: K.missiles, respawns: !!o.respawns, K,
      ai: {
        think: Math.random() * 0.3, target: null, los: false, goal: null, roam: null, orbit: Math.random() < 0.5 ? 1 : -1, altOff: Math.random() * 6 - 1,
        yaw: 0, burst: 0, cool: Math.random() * 1.5, skill, focus: o.focus || null, leader: o.leader || null, slot: o.slot || 0, home: o.home || null,
        range: K.range * (0.85 + Math.random() * 0.3) * (this.wide ? this.wide.bot : 1), lastHit: null, lastHitT: 0, stuck: 0, mcool: 3 + Math.random() * 5,
      },
    });
    this.botN++;
    a.pos.copy(o.pos || this.randomPoint());
    model.position.copy(a.pos);
    if (o.squad) a.squad = o.squad;
    if (o.temp) a.temp = true;   // 죽으면 몇 초 뒤 목록에서 지운다 (재출격 없는 증원)
    if (o.scaleK) a.model.scale.multiplyScalar(o.scaleK);
    if (kind === "gunship" || kind === "boss" || kind === "carrier") this.fitBody(a);
    return a;
  }

  // 액터를 완전히 지운다 (임시 증원·끝난 목표물). 모델·재질 정리
  removeActor(a) {
    const i = this.actors.indexOf(a);
    if (i >= 0) this.actors.splice(i, 1);
    a.alive = false; a.respawns = false;
    this.glow.drop(a);
    if (a.model && a.kind !== "player") {
      this.w.scene.remove(a.model);
      if (a.model.userData.dispose) a.model.userData.dispose();
      else if (a.kind === "core" || a.kind === "turret") a.model.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    for (const k of ["collider", "collider2"]) if (a[k]) a[k].off = true;
    if (this.lock === a) { this.lock = null; this.lockT = 0; }
    if (this.aim === a) this.aim = null;
    for (const o of this.actors) if (o.ai && o.ai.target === a) o.ai.target = null;
  }

  // 덩치 큰 드론(중간 보스·보스): 이동 충돌 반경을 실제 모델 크기에 맞춘다 (명중 판정 반경 a.radius 는 그대로)
  fitBody(a) {
    if (!a.model) return;
    a.model.position.copy(a.pos); a.model.updateWorldMatrix(true, true);
    const bb = new THREE.Box3().setFromObject(a.model), sz = bb.getSize(new THREE.Vector3());
    if (!isFinite(sz.x)) return;
    a.bodyR = Math.max(a.radius, Math.max(sz.x, sz.z) * 0.5, sz.y * 0.6);
  }

  // 고정 포탑: 사거리 안의 적을 조준 사격
  // 부스터 증폭: boostAmp 가 켜진 모드(돌파 작전)에서는 부스터 아이템이 속도 대신 피해를 키운다 (boostAmp = 배율, 예 1.5)
  _amp(a) { return (this.boostAmp && a && a.boostT > 0 ? this.boostAmp : 1) * (a && a.isPlayer ? this._acro() * this._spdAmp() : 1); }
  // 아크로 보정: 조종이 어려운 만큼 기본 능력치(체력·피해·연사)를 10% 올린다
  _acro() { const pl = this.s.player; return pl && pl.flightMode === "ACRO" ? ACRO_K : 1; }
  // 속도 증폭: 빠르게 날면서 맞힐수록 피해가 커진다 (기체 최고 속도에서 +30%)
  _spdAmp() {
    const b = this.s.player && this.s.player.body;
    if (!b || !b.spec) return 1;
    const sp = b.spec, term = Math.sqrt((sp.twr * sp.mass * 9.81) / (0.6 * sp.cdaF));
    const ref = 0.9 * Math.min(term, sp.pitchSpeed * 1.2);
    return 1 + SPEED_DMG * clamp(b.vel.length() / ref, 0, 1);
  }
  // 비행 모드를 바꾸면 최대 체력도 비율대로 맞춘다
  _acroHp() {
    const p = this.player, k = this._acro();
    if (!p || p._acroK === k) return;
    const r = k / (p._acroK || 1); p._acroK = k;
    p.maxHp *= r; p.hp = Math.min(p.maxHp, p.hp * r);
  }
  // 구조물 안·지붕 밑이 아닌 가장 가까운 열린 자리 (포탑·발생기가 건물 아래 묻혀 공격할 수 없는 일을 막는다)
  openSpot(x, z) {
    const w = this.w, p = new THREE.Vector3(), lim = (w.size || 1e9) - 6, indoor = !!(w.def && w.def.indoor), DYS = indoor ? [4, 7] : [4, 8, 14, 22, 34];
    const ok = (px, pz) => {
      if (Math.abs(px) > lim || Math.abs(pz) > lim) return false;
      if (w.def && w.def.land && !w.def.land(px, pz)) return false;
      const g = w.h(px, pz);
      for (const dy of DYS) if (w.col.blocked(p.set(px, g + dy, pz), 3.2)) return false;   // 몸체와 머리 위(지붕)까지 열려 있어야 한다 (실내 맵은 천장 아래 12m 까지만)
      if (indoor && w.col.blocked(p.set(px, g + 12, pz), 1)) return false;
      return true;
    };
    if (ok(x, z)) return { x, z };
    for (let r = 5; r <= 70; r += 5) for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + r * 0.7, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (ok(px, pz)) return { x: px, z: pz };
    }
    return { x, z };
  }
  spawnTurret(x, z, team = 1, o = {}) {
    if (o.free !== false && o.y === undefined) { const q = this.openSpot(x, z); x = q.x; z = q.z; }
    const y = o.y ?? this.w.h(x, z), col = TEAM_COLOR[team];   // o.y: 지붕·판 위처럼 지형보다 높은 바닥에 세울 때 (깃발뺏기 가드 포탑)
    const { g, head } = buildTurretModel(col, mergeStatic, team === 1 ? foePaint(this.s.cfg, "turret") : undefined);   // 받침 + 도는 머리 (unitskin.js). 재질은 공유, 지오메트리는 포탑마다
    g.position.set(x, y, z); g.scale.setScalar(3);   // 눈에 잘 띄게 모양만 3배 (판정·위치는 그대로)
    this.w.scene.add(g);
    const collider = this.w.col.addCapsule(new THREE.Vector3(x, y + 1, z), new THREE.Vector3(x, y + 2.6, z), 1.3, "turret");
    const a = this._actor({
      name: o.name || "포탑", kind: "turret", team, model: g, head, static: true, radius: 1.9, hp: o.hp || 150, maxHp: o.hp || 150, collider,
      ai: { think: 0, target: null, burst: 0, cool: 1 + Math.random(), yaw: 0, pitch: 0, range: o.range || 80, skill: this.diff.bot },
    });
    a.pos.set(x, y + 2.7, z);
    collider.owner = a;   // 받침에 맞은 탄도 포탑 피해로
    return a;
  }

  // 기지 코어(목표물)
  spawnCore(x, z, team = 0, o = {}) {
    const y = this.w.h(x, z), g = new THREE.Group(), col = TEAM_COLOR[team];
    const dark = new THREE.MeshStandardMaterial({ color: 0x2f3643, roughness: 0.5, metalness: 0.6 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.4) });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5, 1.2, 12), dark); base.position.y = 0.6; base.receiveShadow = true; g.add(base);
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 4, 8), dark); pil.position.y = 3; pil.castShadow = true; g.add(pil);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 1), glow); orb.position.y = 6.6; g.add(orb);
    const rings = [];
    for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(3.3 + i * 0.5, 0.12, 6, 36), dark); r.position.y = 6.6; g.add(r); rings.push(r); }
    g.position.set(x, y, z);
    this.w.scene.add(g);
    const c1 = this.w.col.addCapsule(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + 4.5, z), 1.4, "core");
    const c2 = this.w.col.addSphere(new THREE.Vector3(x, y + 6.6, z), 2.3, "core");
    const a = this._actor({ name: o.name || "코어", kind: "core", team, model: g, static: true, radius: 3, hp: o.hp || 700, maxHp: o.hp || 700, collider: c1, collider2: c2, orb, rings });
    a.pos.set(x, y + 6.6, z);
    c1.owner = a; c2.owner = a;   // 기둥·받침에 맞은 탄도 이 코어(지휘소)의 피해로
    return a;
  }

  // 외부에서 움직이는 액터(호송 수송함 등). pos/vel 은 호출자가 갱신한다
  addProp(model, o) {
    const a = this._actor(Object.assign({ kind: "prop", model, static: true }, o));
    return a;
  }

  // 보관 아이템 두 칸: items(집은 순서)와 나란한 itemSlot(각 아이템이 놓인 칸 — 0 왼쪽 · 1 오른쪽).
  //  새 아이템은 빈 칸 중 왼쪽부터 들어가고, 하나를 써도 다른 아이템은 제자리에 남는다. 반환: [왼쪽 종류|null, 오른쪽 종류|null]
  //  (다른 모드가 items 를 직접 바꿔 길이가 어긋나면 집은 순서대로 다시 놓는다)
  slots(a) {
    let S = a.itemSlot;
    if (!S || S.length !== a.items.length || (S.length === 2 && S[0] === S[1])) S = a.itemSlot = a.items.map((_, i) => i);
    const v = [null, null];
    for (let i = 0; i < S.length; i++) if (S[i] < ITEM_SLOTS && !v[S[i]]) v[S[i]] = a.items[i];
    return v;
  }
  // 칸 k 의 아이템 번호(items 안), 없으면 -1
  _slotIdx(a, k) { this.slots(a); return a.itemSlot.indexOf(k); }
  // 키보드·패드 [아이템]: 왼쪽 칸, 비었으면 오른쪽 칸
  _firstIdx(a) { const i = this._slotIdx(a, 0); return i >= 0 ? i : this._slotIdx(a, 1); }
  // 칸 k 의 아이템을 바로 쓴다 (터치 아이템 칸). 빈 칸: 아이템이 하나도 없고 역할 특수기가 있으면 그것, 아니면 헛누름
  useSlot(a, k) {
    const i = this._slotIdx(a, k);
    if (i >= 0) { a.sel = i; this.useItem(a); return true; }
    if (!a.items.length && this.role) { this.role.use(a); return true; }
    this.feel.emit("dry");
    return false;
  }

  // 터치 아이템 칸 두 개: 아이템 아이콘·색 (빈 칸은 흐린 빈 원)
  _itemButtons(p) {
    const v = this.slots(p), key = v.join(",");
    if (key === this._btnKey) return;
    this._btnKey = key;
    const css = (it) => "#" + it.color.toString(16).padStart(6, "0");
    for (let k = 0; k < 2; k++) {
      const b = document.querySelector(`#touch .b-slot[data-act="slot${k}"]`);
      if (!b) continue;
      const it = v[k] ? ITEMS[v[k]] : null, ic = b.querySelector(".skic");
      b.classList.toggle("empty", !it); b.classList.toggle("rdy", !!it);
      b.style.color = it ? css(it) : "";
      if (ic) ic.textContent = it ? it.icon : "";
      b.setAttribute("aria-label", it ? it.name : `아이템 칸 ${k + 1}`);
    }
  }

  // ── 아이템 ──
  addPickup(pos, type) {
    type = type || ITEM_POOL[(Math.random() * ITEM_POOL.length) | 0];
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(ITEMS[type].color).multiplyScalar(2.2) });
    const gem = makeItemModel(type, ITEMS[type].color);   // 둥근 보석 대신 진짜 아이템 모양
    gem.scale.setScalar(1.84);   // 1.6배 (사용자 요청)
    const ring = new THREE.Mesh(this.ringGeo, mat); ring.rotation.x = Math.PI / 2; ring.position.y = -2.5; ring.scale.setScalar(1.44);   // 바닥에 깔린 얇은 고리 하나만 (회전하는 원 둘은 뺐다)
    const beam = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: ITEMS[type].color, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    beam.visible = false;   // 아이템 빛 기둥도 끈다 (바닥 고리와 화면 표시로 충분)
    const ring2 = ring;
    const halo = new THREE.Mesh(this.haloGeo, beam.material); halo.visible = false;   // 둥근 빛 구는 아이템 모양을 가려서 끈다
    g.add(gem, ring, halo, beam);
    g.position.copy(pos);
    this.w.scene.add(g);
    const p = { pos: pos.clone(), type, g, gem, ring, ring2, halo, mat, beamMat: beam.material, active: true, t: 0, fixed: false };
    this.pickups.push(p);
    return p;
  }

  scatterPickups(n) { for (let i = 0; i < n; i++) this.addPickup(this.randomPoint(4, 16, 0.62)); }

  _retype(p) {
    p.type = ITEM_POOL[(Math.random() * ITEM_POOL.length) | 0];
    p.mat.color.setHex(ITEMS[p.type].color).multiplyScalar(2.2); p.beamMat.color.setHex(ITEMS[p.type].color);
    // 모양도 새 종류로 바꾼다
    const nm = makeItemModel(p.type, ITEMS[p.type].color); nm.scale.copy(p.gem.scale); nm.position.copy(p.gem.position); nm.rotation.copy(p.gem.rotation);
    p.g.remove(p.gem); p.g.add(nm); p.gem = nm;
  }

  // 막히지 않은 임의 지점 (지면 위 lo~hi m)
  // 큰 적(함대·거대로봇)이 코앞에 나타나지 않게: 플레이어와 min 미터보다 가까우면 바깥으로 밀어낸다(맵 안, 높이는 지형 기준 유지)
  farFrom(p, min = 200) {
    const me = this.player; if (!p || !me) return p;
    const s = this.w.size - 30, dx0 = p.x - me.pos.x, dz0 = p.z - me.pos.z;
    if (Math.hypot(dx0, dz0) >= min) return p;
    const y0 = p.y - this.w.h(p.x, p.z);
    let best = null, bd = -1;
    const a0 = Math.hypot(dx0, dz0) > 1 ? Math.atan2(dz0, dx0) : Math.random() * Math.PI * 2;
    for (let i = 0; i < 12; i++) {   // 원래 방향부터 좌우로 돌려 가며 맵 안에서 충분히 먼 곳을 찾는다
      const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.52;
      for (const r of [min, min * 0.8, min * 0.65]) {
        const x = clamp(me.pos.x + Math.cos(a) * r, -s, s), z = clamp(me.pos.z + Math.sin(a) * r, -s, s), d = Math.hypot(x - me.pos.x, z - me.pos.z);
        if (this.w.def.land && !this.w.def.land(x, z)) continue;
        if (d > bd) { bd = d; best = [x, z]; }
        if (d >= min * 0.95) { i = 99; break; }
      }
    }
    if (best && bd > Math.hypot(dx0, dz0)) { p.x = best[0]; p.z = best[1]; p.y = this.w.h(p.x, p.z) + Math.max(0, y0); }
    return p;
  }

  randomPoint(lo = 6, hi = 28, frac = 0.7, cx = 0, cz = 0, rad = null) {
    const R = rad ?? this.w.size * frac, p = new THREE.Vector3();
    for (let i = 0; i < 40; i++) {
      p.set(cx + (Math.random() * 2 - 1) * R, 0, cz + (Math.random() * 2 - 1) * R);
      p.x = clamp(p.x, -this.w.size + 10, this.w.size - 10); p.z = clamp(p.z, -this.w.size + 10, this.w.size - 10);
      if (this.w.def.land && i < 36 && !this.w.def.land(p.x, p.z)) continue;   // 섬 맵: 틈(허공) 위는 고르지 않는다
      p.y = (this.wide ? this.player.pos.y - 40 : this.w.h(p.x, p.z)) + lo + Math.random() * (hi - lo);
      if (p.y > this.w.ceiling - 8) p.y = this.w.ceiling - 8;
      if (!this.w.col.blocked(p, 3)) return p;
    }
    return p;
  }

  give(a, type) {
    const it = ITEMS[type];
    const L = a.isPlayer ? this.L : null;
    if (type === "repair") a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.5 * (L ? 1 + L.repair : 1));
    else if (type === "missiles") a.missiles = Math.min(8 + (L ? L.mCap : 0), a.missiles + 3);
    else if (a.isPlayer) { const v = this.slots(a); a.items.push(type); a.itemSlot.push(v[0] ? 1 : 0); a.sel = this._firstIdx(a); }
    else this.useItem(a, type);
    if (a.isPlayer) { this.feel.pickColor = it.color; this.snd.play("pickup"); this.s.hud.toast(`${it.name} 획득${it.instant ? "" : this.touchUI() ? "" : a.items.length > 1 ? "  [E] 사용 · [Q] 교체" : "  [E] 사용"}`, "#" + it.color.toString(16).padStart(6, "0"), 1.3, 20); }
    if (this.h.onPickup) this.h.onPickup(a, type);
  }

  touchUI() { const g = this.s.game; return g.input.device === "touch" || !!(g.touchWanted && g.touchWanted()); }
  // 플레이어가 이 아이템을 집을 수 있는가 (보관 칸이 가득 차면 보관형은 못 집는다)
  canTake(a, type) { return !a.isPlayer || ITEMS[type].instant || a.items.length < ITEM_SLOTS; }
  // 쓸 아이템 바꾸기
  //  두 칸의 자리를 맞바꾼다 (하나뿐이면 다른 칸으로 옮긴다)
  nextItem(a) {
    if (!a.items.length) return;
    this.slots(a);
    a.itemSlot = a.itemSlot.map((k) => (k < 2 ? 1 - k : k));
    a.sel = this._firstIdx(a); a.swapT = 0.35;
    this.snd.play("click");
  }

  useItem(a, type = a.items && a.items[a.sel]) {
    if (!type) return;
    const L = a.isPlayer ? this.L : null, dk = L ? 1 + L.itemDur : 1;
    if (a.isPlayer) {
      this.slots(a); a.itemSlot.splice(a.sel, 1); a.items.splice(a.sel, 1); a.sel = Math.max(0, this._firstIdx(a)); a.swapT = 0.35; this.snd.play(type === "emp" ? "emp" : "item"); this.feel.emit("item", 1, type);
      GP.ev("item");
      const fx = L.fx.item;   // 아이템 사용 효과 (격납고)
      if (fx.color) { this.fx.ring(a.pos, fx.color, 9, 0.45); if (fx.burst) this.fx.burst(a.pos, fx.color, 24, 12, 0.6, 0.4, 0); }
    }
    if (type === "shield") { a.shield = SHIELD_HP * (L ? 1 + L.shieldK : 1); a.shieldT = 10 * dk; if (a.isPlayer) this.feel.emit("shieldUp"); }
    else if (type === "boost") { a.boostT = 6 * (L ? dk + L.boostDur : 1); if (a.isPlayer && this.boostAmp) this.s.hud.toast(`» 부스터 · 피해 ×${this.boostAmp.toFixed(2).replace(/0$/, "")} (${Math.round(a.boostT)}초)`, "#ffe14a", 1.4, 20); if (a.isPlayer && this.perk) this.perk.onBoost(a); }
    else if (type === "overcharge") a.overT = 10 * (L ? dk + L.overDur : 1);
    else if (type === "emp") {
      this.fx.flash(a.pos, 0x9fc0ff, 30, 0.5);
      this.fx.ring(a.pos, 0xb8d0ff, 45, 0.55);
      this.fx.burst(a.pos, 0xb8c8ff, 60, 40, 0.5, 0.4, 0);
      const er = 45 * (L ? 1 + L.emp : 1);
      for (const o of this.actors) if (this.hostile(a, o) && o.pos.distanceTo(a.pos) < er && o.kind !== "core" && o.kind !== "prop") {
        o.stunT = 3.5;
        if (o.isPlayer) { this.s.hud.toast("EMP 피격 — 조종 불능!", "#b8c8ff", 1.5, 24); this.feel.emit("stun"); }
        else this.fx.spark(o.pos, 0xb8c8ff, 10);
      }
      if (!a.isPlayer) this.snd.playAt("emp", a.pos, this.s.camera);
    }
  }

  // ── 무기 ──
  fireLaser(a, origin, dir, dmg, color, speed = LASER_SPEED) {
    const W = this.wide;                          // 넓은 전장(함대전): 탄이 더 빠르고 더 멀리 간다
    a.shotN = (a.shotN || 0) + 1;                // 온라인: 사격 연출을 다른 사람에게 알리는 횟수
    this.shots.push({ pos: origin.clone(), dir: dir.clone(), speed: W ? speed * W.v : speed, life: W ? 0.85 * (a.isPlayer && W.mine || W.life) : 0.85, dmg, owner: a, color, skl: this._sk > 0 });
  }

  fireMissile(a, origin, dir, target, dmg = 55, quiet = false) {
    const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
    // 불빛: 내가 쏜 것은 주황, 나를 노리는 것은 빨강
    if (a.isPlayer) dmg *= (1 + this.L.mDmg) * this._amp(a);
    const mcol = target && target.isPlayer ? 0xff2a2a : a.isPlayer ? this.L.fx.missile : this.hostile(a, this.player) ? 0xff5a3a : 0x5ab4ff;
    const glow = new THREE.Mesh(this.mGlowGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(mcol).multiplyScalar(2.4), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glow.scale.setScalar(0.6); glow.visible = false;   // 평평한 빛 공은 그리지 않는다 — 부드러운 분사 불꽃(fx.puff)이 대신 빛을 낸다
    glow.position.z = -0.9; mesh.add(glow); mesh.userData.glow = glow; mesh.userData.col = mcol;
    mesh.position.copy(origin);
    this.w.scene.add(mesh);
    // 유도하지 않는다: 쏘는 순간 표적이 갈 자리(예측 지점)를 향해 방향을 잡고, 그 궤도로 곧게 날아간다
    const fly = dir.clone().normalize();
    if (target && target.alive) { this._lead(origin, target, 62, _c).sub(origin); if (_c.lengthSq() > 1) fly.copy(_c.normalize()); }
    const v0 = 45 + Math.max(0, a.vel.dot(fly));
    this.missiles.push({ pos: origin.clone(), vel: fly.clone().multiplyScalar(v0), target, life: 5.5, owner: a, dmg, mesh, speed: v0, lost: 1, skl: this._sk > 0 });
    if (a.isPlayer && this.perk) this.perk.missile(this.missiles[this.missiles.length - 1]);   // 미사일 10: 유도 강화
    if (this.h.onMissile) this.h.onMissile(a, target);
    this.snd.play("missile", a.isPlayer ? (quiet ? 0.45 : 1) : this.volAt(origin), a.isPlayer ? 0 : this.panAt(origin), quiet ? 1.3 : 1);
    if (a.isPlayer && !quiet) this.feel.emit("missile");
    if (!a.isPlayer || this.s.player.camMode !== "fpv") this.fx.muzzle(origin, dir, 0xffb060, a.isPlayer ? 1.2 : 2);
    if (target && target.isPlayer) this.warn = 1.2;
  }

  // 사거리·각도 안에서 조준선에 가장 가까운 적
  _aimTarget(maxAng, maxDist) {
    const pl = this.s.player;
    let best = null, bestAng = maxAng;
    for (const o of this.actors) {
      if (!this.hostile(this.player, o) || !o.targetable || o.cloaked || o.noTarget) continue;   // noTarget: 보스 부위 — 조준·락온 대상은 아니지만 맞으면 피해는 들어간다
      _a.copy(o.pos).sub(pl.aimPos);
      const d = _a.length();
      if (d > maxDist || d < 1) continue;
      const ang = Math.acos(clamp(_a.dot(pl.aimDir) / d, -1, 1)) - Math.atan((o.radius * hb(o)) / d) * 0.5;
      if (ang < bestAng) { bestAng = ang; best = o; }
    }
    return best;
  }

  // 표적의 이동을 감안한 예상 위치
  _lead(from, target, speed, out) {
    const d = from.distanceTo(target.pos);
    return out.copy(target.pos).addScaledVector(target.vel, d / speed);
  }

  _playerWeapons(dt) {
    const p = this.player, pl = this.s.player, inp = this.s.game.input;
    this._dodge(dt, p, pl, inp);
    if (!p.alive || p.stunT > 0 || this.hold || this.s.mode.state !== "run" || this.s.game.state === "pause") { inp.take("slot0"); inp.take("slot1"); this.lock = null; this.lockT = 0; this.aim = null; if (this.aimA) this.aimA.reset(); return; }
    const AA = this.aimA || (this.aimA = new AimAssist(this));   // 조준 보조(수평 안정 조준·보조 세기·예상 위치·자동 조준) — aimassist.js
    AA.update(dt, inp);
    const over = p.overT > 0;
    p.fireT -= dt; p.missileT -= dt;
    // 자동 사격: 조준선에 적이 걸리면 레이저, 락온되면 미사일을 알아서 쏜다 (조종에만 집중)
    const auto = settings.autoFire === "on" || inp.device === "touch" || (settings.autoFire !== "off" && inp.device === "gamepad");   // 터치는 늘 자동, 패드·조종기는 끄지 않았으면 자동
    const hot = !!(this.perk && this.perk.hotFire);   // 돌파 작전 냉각 10: 과열 중에도 절반 속도로 사격
    const wantFire = inp.isHeld("fire") || (auto && !!this.aim && (p.heat < 0.8 || hot));
    if (wantFire && p.fireT <= 0 && (!p.overheated || hot)) {
      const hotShot = p.overheated;
      p.fireT = 0.105 / Math.max(0.4, 1 + this.L.rate + (this.s.time < (this.overUntil || 0) ? 0.35 : 0) + this._pcRate()) / this._acro() * (hotShot ? 2 : 1);   // 레이저 포 부품: 연사 속도
      _d.copy(pl.aimDir);
      // 조준 보정: 조준선 근처의 적에게는 예상 위치로 끌어당김 (세기·자동 조준은 aimassist.js, '약' = 예전 그대로)
      const aimK = AA.steer(_d, _a);
      p.side = -(p.side || 1);
      _x.set(1, 0, 0).applyQuaternion(pl.body.quat);
      _b.copy(pl.aimPos).addScaledVector(_x, p.side * 0.12).addScaledVector(_d, 0.5);
      const L = this.L, crit = L.crit && Math.random() < L.crit;
      const ldmg = (over ? 18 : 9) * Math.max(0.2, 1 + L.laserDmg) * this._amp(p) * aimK;   // 부스터 증폭(돌파 작전)
      this.fireLaser(p, _b, _d, ldmg * (crit ? 2 + L.critK : 1), over ? 0xff4ad6 : crit ? 0xffd24a : L.fx.laser);
      const sh = this.shots[this.shots.length - 1]; sh.wk = L.fx.beam.wk; sh.sk = L.fx.beam.spark * (crit ? 1.6 : 1);
      if (this.perk) this.perk.laserShot(sh, p);   // 돌파 작전 특수 효과: 관통 · 오버로드 · 열기 모드
      // 확산형 레이저: 좌우로 벌어지는 보조탄 (피해는 주탄의 일부, 열은 더 쌓이지 않는다)
      for (let i = 0; i < L.spread; i++) {
        const sd = i % 2 ? 1 : -1, ang = 0.035 * (1 + (i >> 1));
        _a.copy(_d).addScaledVector(_x, sd * ang).normalize();
        this.fireLaser(p, _c.copy(_b).addScaledVector(_x, sd * 0.14), _a, ldmg * (0.4 + L.spreadK), over ? 0xff4ad6 : L.fx.laser);
        const s2 = this.shots[this.shots.length - 1]; s2.wk = L.fx.beam.wk * 0.7; s2.sk = L.fx.beam.spark * 0.7;
      }
      this.snd.play("laser", 1, p.side * 0.3, over ? 0.8 : 1);
      this.feel.emit("fire", over ? 1.5 : 1, p.side);
      if (pl.camMode !== "fpv") this.fx.muzzle(_b, _d, over ? 0xff4ad6 : L.fx.laser, 0.9);   // FPV 에서는 화면 모서리 섬광으로 대신한다
      if (!over && !hotShot) { p.heat += 0.055 * Math.max(0.3, 1 + L.heat); if (p.heat >= 1 && !(this.perk && this.perk.onOverheat(p))) { p.overheated = true; this.s.hud.toast("과열!", "#ff6b5a", 0.8, 22); this.feel.emit("overheat"); } }   // 냉각 5: 과열 대신 자동 냉각 폭발
    } else if (p.overheated && inp.isHeld("fire") && !hot) {
      // 과열 중 방아쇠: 헛도는 소리
      if ((p.dryT = (p.dryT || 0) - dt) <= 0) { p.dryT = 0.3; this.feel.emit("dry"); }
    }
    // 조준선에 걸린 적 (HUD 색·조준 효과용)
    const on = AA.autoT || this._aimTarget(AA.P.aim, this.aimRange);   // 자동 조준 중이면 그 표적
    this.aim = on && (on === AA.autoT || this._vis(pl.aimPos, on)) ? on : this.hullA || null;   // hullA: 조준선이 닿은 적함(함대전)
    // 락온
    let cand = this._aimTarget(0.17 * 1.15, this.lockRange); if (this.hullA && (!cand || cand.fwShip || !this._vis(pl.aimPos, cand))) cand = this.hullA;
    if (cand && cand === this.lock && (cand === this.hullA || this._vis(pl.aimPos, cand))) {
      const was = this.lockT < this.lockNeed;
      this.lockT += dt; this.lockLost = 0;
      // 락온 완료음: 같은 표적을 방금(2초 안) 잡았던 거면 다시 울리지 않는다
      if (was && this.lockT >= this.lockNeed && !(this.lockSndT > this.s.time && this.lockSndA === cand)) { this.snd.play("lock"); this.lockSndT = this.s.time + 2; this.lockSndA = cand; }
    } else if (this.lock && this.lock.alive && (this.lockLost = (this.lockLost || 0) + dt) < 0.25) {
      // 조준이 잠깐(0.25초) 흔들려 빠진 것은 봐준다: 락온이 처음부터 다시 시작되며 신호음이 겹쳐 나는 것을 막는다
    } else { this.lock = cand; this.lockT = 0; this.lockLost = 0; }
    const autoMissile = auto && this.lockT >= this.lockNeed + 0.2 && p.missiles > 0 && p.missileT <= 0;
    if (inp.take("missile") || autoMissile) {
      if (p.missiles > 0 && p.missileT <= 0) {
        p.missiles--; p.missileT = autoMissile ? 2.5 : 0.7;
        _b.copy(pl.aimPos).addScaledVector(pl.aimDir, 0.6);
        const mt = this.lockT >= this.lockNeed ? this.lock : null;
        this.fireMissile(p, _b, pl.aimDir, mt);
        if (this.perk) this.perk.missileLaunched(p, mt, _b, pl.aimDir);   // 미사일 15: 집중 포화
      } else if (p.missiles <= 0) this.feel.emit("dry");
    }
    if (inp.take("itemNext")) { if (this.role && this.role.alt && p.items.length < 2) this.role.alt(p); else this.nextItem(p); }   // 역할 특수기(깃발뺏기): 보관 아이템이 없을 때 [아이템] 키 = 특수기, [교체] 키 = 보조(깃발 넘기기)
    // [아이템]: 왼쪽 칸(비었으면 오른쪽 칸). 아이템이 없고 업그레이드 창이 있는 모드면 그 창을 연다 (누를 때만 — 패드용)
    if (inp.take("item")) { if (p.items.length) { p.sel = this._firstIdx(p); this.useItem(p); } else if (this.role) this.role.use(p); else if (this.s.mode.shop && this.s.mode.shop.show) this.s.mode.shop.show(); }
    for (let k = 0; k < 2; k++) if (inp.take("slot" + k)) this.useSlot(p, k);   // 터치 아이템 칸
    if (p.swapT > 0) p.swapT -= dt;
    this._itemButtons(p);
  }

  // ── 고속 회피: 충전 2회, 하나씩 다시 찬다. 쓰는 동안 잠깐 무적 + 노리던 미사일이 표적을 놓친다 ──
  _dodge(dt, p, pl, inp) {
    if (p.dodgeN === undefined) { p.dodgeN = DODGE.max; p.dodgeC = 0; p.dodgeT = 0; }
    if (p.dodgeT > 0) p.dodgeT -= dt;
    const tb = this._dodgeBtn || (this._dodgeBtn = document.querySelector("#touch .b-dodge"));
    if (tb) {   // 터치 회피 버튼: 아래에서 차오르는 재충전 게이지 + 작은 충전 점, 한 번이라도 쓸 수 있으면 고정 테두리 (글자·깜빡임 없음)
      const fill = p.dodgeN >= DODGE.max ? 1 : p.dodgeC / DODGE.cool, key = `${p.dodgeN}|${Math.round(fill * 40)}`;
      if (key !== this._dodgeK) {
        this._dodgeK = key;
        tb.classList.toggle("rdy", p.dodgeN > 0);
        const bar = tb.querySelector("i"), pip = tb.querySelector(".sklv");
        if (bar) bar.style.height = `${Math.round(fill * 100)}%`;
        if (pip) pip.textContent = "●".repeat(p.dodgeN) + "○".repeat(Math.max(0, DODGE.max - p.dodgeN));
        tb.setAttribute("aria-label", `회피 ${p.dodgeN}/${DODGE.max}`);
      }
    }
    if (p.dodgeN < DODGE.max) { p.dodgeC += dt; if (p.dodgeC >= DODGE.cool) { p.dodgeC = 0; p.dodgeN++; this.snd.play("shieldup", 0.35); } } else p.dodgeC = 0;
    if (!inp.take("dodge")) return;
    if (!p.alive || p.stunT > 0 || this.s.mode.state !== "run") return;
    if (p.dodgeN <= 0) { this.feel.emit("dry"); return; }
    p.dodgeN--; p.dodgeT = DODGE.iframe;
    const b = pl.body, c = inp.ctl;
    // 방향: 롤(좌우) 입력 쪽으로 옆 이동, 피치를 당기면 위로, 입력이 없으면 앞으로 돌진
    _d.set(0, 0, -1).applyQuaternion(b.quat); _d.y = 0; if (_d.lengthSq() < 1e-4) _d.set(0, 0, -1); _d.normalize();
    _b.set(-_d.z, 0, _d.x);   // 오른쪽
    const sx = Math.abs(c.roll) > 0.2 ? Math.sign(c.roll) : 0, up = c.pitch < -0.5 ? 1 : 0;
    const dir = new THREE.Vector3();
    if (sx) dir.addScaledVector(_b, sx); if (up) dir.y += 1; if (!sx && !up) dir.copy(_d);
    dir.normalize();
    b.vel.addScaledVector(dir, DODGE.push); p.dodgeF = !sx && !up; p.dodgeSeq = (p.dodgeSeq || 0) + 1;
    // 나를 노리던 가까운 미사일은 표적을 잃는다
    for (const m of this.missiles) if (m.target === p) { m.target = null; m.lost = 1; m.dodged = p; }
    this.snd.play("whoosh", 1); this.snd.play("boost", 0.6);
    this.fx.ring(p.pos, 0x7fe6ff, 4, 0.35);
    this.feel.emit("item", 1, "dodge");
  }

  // 몸체 충돌 상자의 주인 → 실제로 피해를 받을 액터 (부위가 이미 부서졌으면 본체로)
  _bodyTarget(o) {
    if (o.alive && o.targetable) return o;
    const r = o.unit && o.unit.root;
    return r && r !== o && r.alive && r.targetable ? r : null;
  }
  // a 에서 대상 t 가 보이는지. 대상이 대형 유닛이면 그 유닛 자신의 몸체에는 가리지 않는다
  _vis(a, t, step = 1.2) {
    // 표적 자신의 충돌체(코어·지휘소의 구체, 포탑 몸체 등)는 시야 판정에서 뺀다 — 중심점이 자기 몸 안에 있어 '가려짐'으로 잡히던 문제
    const L = t.colliders || [t.collider, t.collider2], prev = [];
    for (const c of L) if (c) { prev.push(c.off); c.off = true; }
    try { return this.w.col.visible(a, t.pos, step, t.unit || null); } finally { let i = 0; for (const c of L) if (c) c.off = prev[i++]; }
  }

  // 명중 지점에 떠오르는 피해 숫자 (가까운 연속 명중은 한 숫자로 합쳐 커진다)
  _pop(pos, amt, kind) {
    const L = this.pops || (this.pops = []);
    for (const q of L) if (q.kind === kind && q.t < 0.35 && q.pos.distanceToSquared(pos) < 36) { q.amt += amt; q.t = Math.min(q.t, 0.08); q.pos.lerp(pos, 0.3); q.bump = 1; return; }
    if (L.length > 14) L.shift();
    L.push({ pos: pos.clone(), amt, kind, t: 0, bump: 1, dx: (Math.random() - 0.5) * 0.9 });
  }
  // 맞은 드론이 움찔: 모델이 잠깐 부풀었다 돌아온다 (모델 재질은 공유라 색 대신 크기로)
  _pulse(a) {
    if (!a.model || a.kind !== "bot") return;
    const ud = a.model.userData;
    if (ud.bs === undefined) ud.bs = a.model.scale.x;
    ud.pulse = 1;
  }

  // ── 피해 ──
  // 보호판(shieldskin.js): 탄을 비스듬히 튕겨 내고 대신 깎인다. 다 깎이면 깨져 본체가 드러난다. true = 막았다
  _plateHit(a, pl, amount, attacker, point) {
    const p = _p1.copy(point || a.pos), mine = attacker.isPlayer, fx = this.fx, t = this.s.time;
    if (!point) p.y += (a.radius || 2) * 0.5;
    if (mine && this._sk > 0) amount *= this.skillK;
    // 튕겨 나가는 방향: 들어온 방향을 판의 면(중심에서 바깥)으로 반사
    _p2.copy(p).sub(attacker.pos).normalize();
    const n = _pn.copy(p).sub(a.pos); if (n.lengthSq() < 0.01 || n.dot(_p2) > 0) n.copy(_p2).negate(); n.normalize();
    n.x += (Math.random() - 0.5) * 0.5; n.y += (Math.random() - 0.2) * 0.5; n.z += (Math.random() - 0.5) * 0.5; n.normalize();
    _p2.addScaledVector(n, -2 * _p2.dot(n)).normalize();
    if (t >= (pl.fxT || 0)) {   // 연사·확산탄이 몰려도 불꽃이 뭉쳐 눈부시지 않게
      pl.fxT = t + 0.06;
      fx.cone(p, _p2, 0x9fc4dc, 3, 40, 0.1, 0.3, 0.12, 2); fx.shield(a, point, attacker.pos, 0x46b4ff, { wear: pl.max ? pl.worn : 0 });
      if (mine) { this.hitMark = HIT_T; this.hitKind = "shield"; this.hitAmt = amount; }
    }
    if (!pl.max) return true;
    const k0 = pl.hp / pl.max; pl.hp -= amount;
    if (this._net && pl.hp < pl.max * 0.05) pl.hp = pl.max * 0.05;   // 협동: 깨지는 것은 장치가 꺼질 때 다 같이
    const k1 = Math.max(0, pl.hp / pl.max); pl.wear(1 - k1);
    const sz = clamp((a.bodyR || a.radius || 2) * 0.09, 0.22, 1.1);
    if (Math.floor(k0 * 10) !== Math.floor(k1 * 10) && fx.hex) fx.hex.shards(p, _p2, sz * 6, 0x46b4ff, 3, 0.25, 0.7);   // 깨져 나간 조각
    if (pl.hp <= 0) {
      pl.visible = false; fx.shieldBreak(a.pos, Math.max(1.5, (a.bodyR || a.radius || 3) * 1.1));
      this.snd.playAt("explode", a.pos, this.s.camera, 0.7);
      if (mine) this.s.hud.toast("실드가 깨졌다!", "#9fd8ff", 1.4, 22);
      if (pl.brk) pl.brk();
    }
    return true;
  }
  damage(a, amount, attacker, point) {
    if (attacker && attacker.isPlayer && amount > 0) { const bt = a.weakOf || a; if (bt.breakHit) bt.breakHit(amount); }   // 보스 저지 막대 (막히기 전 화력으로 센다)
    if (a.plates && a.alive && amount > 0 && !this.frozen && attacker && attacker !== a) for (const pl of a.plates) {
      if (!pl.visible || (pl.front && _p1.copy(attacker.pos).sub(a.pos).normalize().dot(pl.front) < 0.3)) continue;
      this._plateHit(a, pl, amount, attacker, point); return;
    }
    if (a.invulnerable && a.alive && a.onBlocked && attacker && attacker.isPlayer) a.onBlocked(attacker);   // 막힌 표적(연쇄 순서 밖 등): 왜 안 맞는지 알려 준다
    if (!a.alive || a.invulnerable || amount <= 0 || this.frozen) return;
    if (this._sk > 0 && attacker && attacker.isPlayer) amount *= this.skillK;   // 스킬 피해 배율 (PvP)
    const zn = zoneOf(a, attacker, point); if (zn) amount *= zoneMul(zn);   // 맞은 부위에 따라 (hitzones.js)
    if (a.remote) return this._remoteHit(a, amount, attacker, point);           // 다른 사람의 기체·호스트 소유 오브젝트: 맞은 쪽에 보고
    if (a.isPlayer && (a.dodgeT > 0 || this.s.time < (a.spawnGodT || 0))) return;   // 고속 회피 중 · 리스폰 직후 3초는 맞지 않는다
    if (a.armor) amount *= a.armor;
    if (a.guardK) amount *= a.guardK;   // 보스 장치(bossparts.js BossRig): 방어막·발전기 등이 살아 있으면 줄고, 코어가 노출되면 커진다
    if (a.K && a.K.cloak) a.revealT = 4;   // 스텔스기: 맞으면 4초 동안 드러난다
    if (a.K && a.K.front && a.model && (point || attacker)) {
      // 방패기: 기수(-Z) 쪽 ±70° 에서 온 공격은 방패가 막는다 → 옆·뒤로 돌아 들어가야 한다
      _p1.copy(attacker && attacker !== a ? attacker.pos : point).sub(a.pos); _p2.set(0, 0, -1).applyQuaternion(a.model.quaternion);
      if (_p1.lengthSq() > 1e-4 && _p1.normalize().dot(_p2) > 0.34) {
        amount *= a.K.front;
        a.shieldFx = 0.25; this.fx.shield(a, null, attacker && attacker !== a ? attacker.pos : point);
        if (attacker && attacker.isPlayer) {
          this.hitfx.hit(a, amount, point, "armor");
          this.hitMark = HIT_T; this.hitKind = "shield"; this.hitAmt = amount;
          if (!(this.frontT > this.s.time)) { this.frontT = this.s.time + 6; this.s.hud.toast("정면 방패! 옆이나 뒤를 노리세요", "#7fe6ff", 1.4, 18); }
        }
      }
    }
    if (a.isPlayer) a.hurtAt = this.s.time;
    if (attacker && attacker.isPlayer && this.missiles && amount > 0 && this._mHit) { GP.ev("missileHit"); this._mHit = false; }
    if (attacker && attacker.kind !== "player" && a.isPlayer && !this._net && !attacker.remote) amount *= this.diff.dmg;
    if (a.isPlayer && this.L.guard) amount *= Math.max(0.4, 1 + this.L.guard);     // 장갑·실드 부품: 받는 피해 감소
    if (a.isPlayer && this.pc === "bau" && a.hp < a.maxHp * 0.5) amount *= 0.8;   // 바우: 곰 가죽
    if (a.isPlayer && this.skill) amount *= this.skill.dmgMul;                    // 오버드라이브: 받는 피해 절반
    if (a.isPlayer && this.perk) amount = this.perk.dmgIn(a, amount);            // 돌파 작전: 내구도 5 · 장갑 · 부스터 증폭 5 피해 감소
    if (this.skill && attacker && attacker.isPlayer && this.skill.active && this.hostile(attacker, a)) this.skill.onHit(a, amount, point);   // 스킬 중 명중 연출
    if (this.skill && attacker && attacker.isPlayer && this.hostile(attacker, a)) this.skill.gain(Math.min(amount, a.hp + (a.shield || 0)) * (a.kind === "core" ? 0.05 : 0.14));   // 스킬 게이지: 준 피해
    const src = attacker && attacker !== a ? attacker.pos : point || null;   // 피해가 온 곳 (효과 방향용)
    if (a.shield > 0) {
      const s = Math.min(a.shield, amount); a.shield -= s; amount -= s;
      if (a.isPlayer) {
        if (this.hitfeel) { if (amount <= 0) this.hitfeel.onHit(attacker, point, s, 0); else this._hfS = s; }   // 피격 체감(밀림·소리·진동): hitfeel.js
        else src ? this.snd.playAt("shield", src, this.s.camera, clamp(s / 15, 0.4, 1), 1, 0) : this.snd.play("shield", clamp(s / 15, 0.4, 1), 0);
        this.feel.emit("shield", s, src);
        if (a.shield <= 0) { this.feel.emit("shieldBreak"); this.fx.shieldBreak(a.pos, 1.2); } else if (src) this.fx.shield(a, null, src, 0x46b4ff, { r: 0.75, a: 0.4, own: 3, quiet: 1 });
        if (this.perk) this.perk.reflect(a, attacker, s);   // 실드 5: 실드 반사
      } else if (attacker && attacker.isPlayer) { this.hitMark = HIT_T; this.hitKind = "shield"; this.hitAmt = s; this.feel.emit("hit", s, a); this.hitfx.hit(a, s, point, "shield"); this._pop(point || a.pos, s, "shield"); }
    }
    if (a.gateHp > 0) amount = Math.min(amount, a.hp - a.gateHp);   // 보스 단계 관문(bossbrain.js): 한 번에 다음 단계를 건너뛰지 못한다
    if (amount <= 0) return;
    a.hp -= amount;
    if (zn && a.hz && a.hp > 0) a.hz.hit(zn, amount, point);   // 보스: 부위에 쌓인 피해
    if (a.hp <= 0 && a.isPlayer && this.pf("grit") && this.s.time >= (this.gritAt || 0)) { this.gritAt = this.s.time + 90; a.hp = Math.max(1, a.maxHp * 0.2); amount = 0; this.s.hud.toast("불굴 — 한 번 버텼다", "#9fe8ff", 1.6, 20); }   // 파일럿 불굴: 쓰러질 피해를 한 번 막는다
    if (a.hp <= 0 && a.isPlayer && this.perk && this.perk.lastStand(a)) amount = Math.max(0, amount - 1);   // 장갑 15: 최후의 버팀 (체력 1)
    a.flash = 0.12;
    if (a.kind === "bot" && a.ai && a.model && !a.remote) this._hitReact(a, amount, attacker, point);
    if (a.ai && attacker) { a.ai.lastHit = attacker; a.ai.lastHitT = 4; }
    if (a.isPlayer) {
      this.hurtT = 0.5;
      if (attacker) this.hurtDir.copy(attacker.pos); else if (point) this.hurtDir.copy(point);
      this.hurtAmt = amount;
      if (src) this._hurtDir(src, amount, attacker && attacker !== a ? attacker : null);
      if (this.hitfeel) { this.hitfeel.onHit(attacker, point, this._hfS || 0, amount); this._hfS = 0; }   // 종류별 피격음·밀림·휘청임·진동 (hitfeel.js)
      else src ? this.snd.playAt("hurt", src, this.s.camera, clamp(amount / 20, 0.3, 1), 1, 0) : this.snd.play("hurt", clamp(amount / 20, 0.3, 1), 0);   // 맞은 방향에서 들리게
      this.feel.emit("hurt", amount, src);
    } else if (attacker && attacker.isPlayer) { this.hitMark = HIT_T; this.hitKind = "hp"; this.hitAmt = amount; this.feel.emit("hit", amount, a); this._pop(point || a.pos, amount, a.hp - amount <= 0 ? "kill" : (a.armor && a.armor < 0.9) || (a.guardK && a.guardK < 0.9) ? "armor" : zoneMul(zn) > 1.2 ? "weak" : zoneMul(zn) < 0.9 ? "armor" : "hp"); this._pulse(a); if (!(a.K && a.K.front && a.shieldFx === 0.25)) this.hitfx.hit(a, amount, point, (a.armor && a.armor < 0.9) || (a.guardK && a.guardK < 0.9) ? "armor" : "hp"); }   // 명중 확인음은 feel 이 낸다(연속 명중 시 음 상승)
    if (this.h.onDamage) this.h.onDamage(a, amount, attacker, point);
    if (a.hp <= 0) this.kill(a, attacker);
  }

  // 대리 액터(원격 플레이어·호스트 소유 오브젝트) 명중: 체력은 건드리지 않고 보고만 (맞은 쪽이 적용)
  _remoteHit(a, amount, attacker, point) {
    if (a.god || !attacker || attacker.remote || !this.h.onRemoteHit) return;
    if (!this.h.onRemoteHit(a, amount, attacker)) return;
    a.flash = 0.12;
    if (!attacker.isPlayer) return;
    if (this.skill && this.skill.active) this.skill.onHit(a, amount, point);
    if (this.skill) this.skill.gain(Math.min(amount, a.hp + (a.shield || 0)) * 0.14);
    const sh = a.shield > 0;
    this.hitMark = HIT_T; this.hitKind = sh ? "shield" : "hp"; this.hitAmt = amount;
    this.feel.emit("hit", amount, a);
    this._pop(point || a.pos, amount, sh ? "shield" : a.hp - amount <= 0 ? "kill" : "hp"); this.hitfx.hit(a, amount, point, sh ? "shield" : "hp");
  }

  // 피격 방향 표시 추가: 같은 쪽(가까운 위치)에서 연달아 맞으면 하나로 합쳐 더 진하게
  // who: 쏜 기체 — 살아 있는 동안 표시가 그 기체를 따라 돈다 (몸을 돌려도 공격자 쪽을 가리킨다)
  _hurtDir(src, amount, who = null) {
    const p = this.player;
    for (const h of this.hurts) {
      if ((who && h.who === who) || h.pos.distanceToSquared(src) < 36 || (p && _p1.copy(h.pos).sub(p.pos).normalize().dot(_p2.copy(src).sub(p.pos).normalize()) > 0.94)) {
        h.pos.copy(src); h.t = 1; h.amt = Math.min(80, h.amt * 0.5 + amount); h.age = 0; if (who) h.who = who; return;
      }
    }
    if (this.hurts.length >= 4) this.hurts.shift();
    this.hurts.push({ pos: src.clone(), t: 1, amt: amount, who, age: 0 });
  }

  // 맞은 자리에 따른 반응: 뒤(엔진 쪽) → 연기 꼬리, 옆 → 휘청(요·롤), 앞·위 → 고개가 들림, 큰 한 방 → 불꽃
  _hitReact(a, amount, attacker, point) {
    const ai = a.ai, now = this.s.time, R = a.radius || 1;
    const src = point || (attacker && attacker.pos);
    if (src) {
      _p1.copy(src).sub(a.pos);
      if (_p1.lengthSq() < 0.04 * R * R && attacker) _p1.copy(attacker.pos).sub(a.pos);   // 정중앙 폭발: 공격자 쪽으로
      _q2.copy(a.model.quaternion).invert();
      _p1.applyQuaternion(_q2);
      const l = _p1.length();
      if (l > 1e-4) {
        _p1.multiplyScalar(1 / l);
        const frac = amount / Math.max(1, a.maxHp);
        // 모델 앞쪽은 -Z: z > 0 이면 뒤(엔진)
        if (_p1.z > 0.4) a.rearDmg = Math.min(1, (a.rearDmg || 0) + 0.3 + frac * 2);
        const k = clamp(0.35 + frac * 5, 0.35, a.botKind === "gunship" || a.botKind === "boss" ? 0.6 : 1.4);
        if ((ai.wob || 0) < 0.25) ai.wobPh = Math.PI / 2;   // 첫 흔들림은 바로 크게
        ai.wob = Math.min(1.5, (ai.wob || 0) + k);
        if (Math.abs(_p1.x) > 0.45) {           // 옆구리: 맞은 반대쪽으로 휘청 + 옆으로 밀림
          ai.wobS = -Math.sign(_p1.x); ai.wobP = 0.25;
          _x.set(1, 0, 0).applyQuaternion(a.model.quaternion);
          if (!a.static) a.vel.addScaledVector(_x, -Math.sign(_p1.x) * (1.5 + frac * 30) / (a.botKind === "gunship" || a.botKind === "boss" ? 3 : 1));
        } else { ai.wobS = Math.random() < 0.5 ? 0.4 : -0.4; ai.wobP = _p1.z < -0.4 ? 1 : _p1.y > 0.4 ? -0.8 : 0.5; }
        if (amount >= 14 || frac > 0.12) {    // 큰 한 방: 불꽃·파편
          const at = point || a.pos;
          this.fx.burst(at, 0xffc060, 9, 9, 0.35, 0.2, 12);
          this.fx.flash(at, 0xffd9a0, 1.2 + R * 0.6, 0.12);
          if (frac > 0.18 || amount >= 25) this.fx.debrisBurst(at, 0x3a3f4a, 2, 7, 0.14 + R * 0.08);
        }
      }
    }
    // 맞으면 회피 기동 (조금씩, 재사용 대기)
    if (attacker && attacker !== a && !a.K.boom && a.botKind !== "boss" && now > (ai.jukeCD || 0) && Math.random() < 0.55) this._juke(a, attacker);
  }

  // 회피 기동: 공격자 시선에 수직으로 짧게 튄다
  _juke(a, from) {
    const ai = a.ai, now = this.s.time;
    ai.jukeT = 0.45 + Math.random() * 0.4; ai.jukeCD = now + 2.2 + Math.random() * 1.6;
    _p1.copy(a.pos).sub(from.pos).normalize();
    const v = ai.jukeV || (ai.jukeV = new THREE.Vector3());
    v.crossVectors(_p1, UP); if (v.lengthSq() < 1e-4) v.set(1, 0, 0);
    v.normalize().multiplyScalar(Math.random() < 0.5 ? 1 : -1);
    v.y = (Math.random() - 0.35) * 0.8;
    if (from.isPlayer && Math.random() < 0.3) this.bark(a, "juke");
  }

  // 격추된 드론: 그을린 몸통(인스턴스 한 벌, fx)이 연기를 뿜으며 회전해 떨어지고, 지형에 튀었다가 멈춰 가라앉는다
  _wreckable(a) { return a.kind === "bot" && a.model && !a.remote && !a.swarm && !a.bossBar && a.botKind !== "boss" && !a.boomed; }

  // 협공 역할 정하기: 나를 노리는 드론이 둘 이상이면 하나는 정면 미끼, 하나(둘)는 뒤로 돌아 들어간다
  _coord() {
    const p = this.player, now = this.s.time, L = this._coordL || (this._coordL = []);
    L.length = 0;
    for (const a of this.actors) {
      if (a.kind !== "bot" || !a.ai || a.remote) continue;
      const ok = !this.ffa && p && p.alive && a.alive && a.ai.target === p && !a.K.boom && a.botKind !== "boss" && !a.swarm && !(a.ai.retreatT > 0) && !a.ai.leader;
      if (ok) L.push(a); else if (a.ai.role) a.ai.role = null;
    }
    if (L.length < 2) { for (const a of L) a.ai.role = null; return; }
    if (now < this._roleUntil && L.every((a) => a.ai.role)) return;   // 몇 초는 역할을 유지한다
    _d.copy(this.s.player.aimDir); _d.y = 0; if (_d.lengthSq() < 1e-4) _d.set(0, 0, -1); _d.normalize();
    for (const a of L) { _p1.copy(a.pos).sub(p.pos); _p1.y = 0; const l = _p1.length() || 1; a.ai._fd = _p1.dot(_d) / l; a.ai._fs = Math.sign(_d.x * _p1.z - _d.z * _p1.x) || 1; }
    L.sort((x, y) => y.ai._fd - x.ai._fd);
    const nf = Math.min(2, L.length - 1);
    L.forEach((a, i) => {
      const was = a.ai.role;
      a.ai.role = i === 0 ? "bait" : i >= L.length - nf ? "flank" : null;
      if (a.ai.role === "flank" && was !== "flank") { a.ai.flankS = -a.ai._fs || 1; a.ai.flankDone = false; }
      if (a.ai.role !== was && a.ai.role && Math.random() < 0.35) this.bark(a, a.ai.role);   // 역할 무전은 가끔만 (뒤를 잡았다·후퇴 무전에 자리를 남긴다)
    });
    this._roleUntil = now + 6 + Math.random() * 2;
  }

  // 숨을 곳: 위협에서 멀어지는 쪽 후보 몇 개 중 위협의 시야에서 가려지는 곳 (구조물 뒤). 없으면 그냥 먼 쪽
  _hidePoint(a, threat) {
    const out = (a.ai.hide || (a.ai.hide = new THREE.Vector3())), w = this.w, lim = w.size - 16;
    if (!threat) return out.copy(this.randomPoint(8, 20));
    _p1.copy(a.pos).sub(threat.pos); _p1.y = 0; if (_p1.lengthSq() < 1e-3) _p1.set(1, 0, 0); _p1.normalize();
    let fall = false;
    for (let i = 0; i < 5; i++) {
      const ang = (i - 2) * 0.55 + (Math.random() - 0.5) * 0.3, c = Math.cos(ang), sn = Math.sin(ang), dist = 35 + Math.random() * 35;
      _p2.set(a.pos.x + (_p1.x * c - _p1.z * sn) * dist, 0, a.pos.z + (_p1.x * sn + _p1.z * c) * dist);
      _p2.x = clamp(_p2.x, -lim, lim); _p2.z = clamp(_p2.z, -lim, lim);
      _p2.y = Math.min(w.ceiling - 10, w.h(_p2.x, _p2.z) + 5 + Math.random() * 6);   // 낮게: 건물 뒤에 숨는다
      if (w.col.blocked(_p2, 2.5)) continue;
      if (!w.col.visible(threat.pos, _p2, 2.5)) return out.copy(_p2);
      if (!fall) { fall = true; out.copy(_p2); }
    }
    return fall ? out : out.copy(a.pos).addScaledVector(_p1, 50);
  }

  kill(a, killer) {
    if (!a.alive) return;
    a.alive = false; a.hp = 0; a.deaths++;
    if (killer && killer !== a) killer.kills++;
    if (a.bossBar) this.bossDown = (this.bossDown || 0) + 1;   // 스토리 목표: 보스·중간 보스 격파
    if (killer && killer.isPlayer && killer !== a && (this.ffa || killer.team !== a.team)) {
      if (a.kind === "bot") GP.ev("kill");
      if (a.kind === "turret" || (a.unit && a === a.unit.root)) GP.ev("turret");
      if (a.bossBar || a.botKind === "boss" || a.botKind === "gunship") GP.ev("boss");
    }
    const big = a.kind === "core" || a.botKind === "boss" ? 4 : a.kind === "turret" || a.botKind === "gunship" ? 2 : 1;
    this.fx.destroy(a.pos, a.isPlayer ? 1.4 : big);
    a.isPlayer ? this.snd.play("explode", 1, 0) : this.snd.playAt("explode", a.pos, this.s.camera, 0.6 + big * 0.2);
    if (a.isPlayer) {
      const pl = this.s.player;
      pl.crash(); pl.broken = true; pl.model.visible = false;
      pl.body.vel.multiplyScalar(0.3);
      a.respawnT = RESPAWN_ME - (this.pf("quick") ? 1 : 0);   // 내 기체는 3초 뒤 재출격 (파일럿 재출격 숙련: 2초)
      this.feel.emit("death");
      if (this.skill) this.skill.onPlayerDeath();
    } else {
      if (a.model) a.model.visible = false;
      if (this._wreckable(a) && a.pos.distanceToSquared(this.s.camera.position) < 400 * 400) this.fx.wreckHull(a.pos, a.vel, Math.max(1, (a.bodyR || a.radius) * (a.botKind === "jet" ? 1.6 : 1.3)), a.model.quaternion, a.color || (a.rk && a.rk.color) || 0x8a93a6);
      if ((a.kind === "bot" || a.kind === "turret") && a.pos.distanceToSquared(this.s.camera.position) < 400 * 400) this.fx.wreckBurst(a.pos, a.color || (a.rk && a.rk.color) || 0x8a93a6, 3 + big, 9 + big * 2, 0.3 + Math.min(1.4, (a.radius || 1) * 0.3), a.static ? null : a.vel);
      // 동료가 격추되면 남은 적이 무전
      if (killer && killer.isPlayer && a.kind === "bot" && Math.random() < 0.6) {
        for (const o of this.actors) if (o !== a && o.alive && o.kind === "bot" && !this.hostile(o, a) && o.pos.distanceToSquared(a.pos) < 150 * 150) { this.bark(o, "down"); break; }
      }
      if (a.collider) a.collider.off = true;
      if (a.collider2) a.collider2.off = true;
      if (a.respawns) a.respawnT = RESPAWN;
      this._blast(a.pos, big);
      if (killer && killer.isPlayer) { this._myKill(a, a.bossBar ? 4 : big); if (this.skill) { this.skill.onKill(a); this.skill.gain(a.bossBar ? 35 : big >= 4 ? 30 : big >= 2 ? 16 : 9); } }   // 스킬 게이지: 격추
    }
    if (this.h.onKill) this.h.onKill(a, killer);
  }

  // 내가 격파: 큰 폭발·잔해, 짧은 히트스톱(보스는 슬로모션), 조준선 격파 표시와 연속 격파
  _pcRate() { const d = this.s.time - this.killAt; return this.pc === "doyun" ? (d < 2 ? 0.15 : 0) : this.pc === "luka" ? (d < 4 ? Math.min(5, this.killStreak) * 0.06 : 0) : 0; }   // 차도윤 · 루카: 격추 뒤 연사
  _myKill(a, big) {
    const t = this.s.time; if (this.pc === "hanbyul") { const q = this.player; if (q && q.alive) q.hp = Math.min(q.maxHp, q.hp + q.maxHp * 0.04); }   // 한별: 응급 처치
    this.killStreak = t - this.killAt < 4 ? this.killStreak + 1 : 1;
    this.killAt = t;
    if (this.pf("overload") && this.killStreak >= 4 && t >= (this.overCd || 0)) { this.overUntil = t + 5; this.overCd = t + 30; this.s.hud.toast("과부하 사격", "#ffd27a", 1.4, 20); }   // 파일럿 과부하 사격: 4연속 격추 → 5초 연사 +35%
    this.killMark = big >= 4 ? 1.6 : 1.1; this.killName = a.name || "표적"; this.killBig = big;
    this.fx.explosion(a.pos, big * 0.7 + 0.95);                               // 내 격파는 한 겹 더 크게
    this.fx.debrisBurst(a.pos, a.color || (a.rk && a.rk.color) || 0x8a93a6, 10 + big * 7, 12 + big * 4, 0.3 + Math.min(1.6, (a.radius || 1) * 0.24));
    this.fx.ring(a.pos, big >= 4 ? 0xffe0a0 : 0xffd27a, (a.radius || 1) * 4 + 8 * big, 0.7);
    if (big >= 4) this.s.slowMo(1.1, 0.22, 0.4);
    else if (big >= 2) this.s.slowMo(0.16, 0.08, 0.6);
    else this.s.slowMo(0.075, 0.06, 0.7);
    this.hitfx.kill(a, big);
    this.feel.emit("kill", big, a);
  }

  _respawn(a) {
    const sp = this.h.spawnPoint ? this.h.spawnPoint(a) : null;
    const pos = sp ? sp.pos : this.randomPoint(8, 24);
    a.alive = true; a.hp = a.maxHp; a.shield = 0; a.heat = 0; a.overheated = false; a.stunT = 0; a.boostT = 0; a.overT = 0;
    if (a.isPlayer) {
      a.missiles = Math.max(a.missiles, 3 + this.L.mStart); a.shield = 40 + this.L.spawnShield; a.shieldT = 3 + (this.L.spawnShield ? 2 : 0);
      this.s.player.respawn(pos, sp ? sp.yaw || 0 : Math.atan2(pos.x, pos.z));
      a.spawnGodT = this.s.time + SPAWN_GOD; this.s.hud.toast(`리스폰 보호 ${SPAWN_GOD}초`, "#7fe6ff", 1.4, 20);
      if (this.perk) this.perk.onRespawn(a);   // 장갑 15: 출격 방호
    } else {
      a.pos.copy(pos); a.vel.set(0, 0, 0); if (sp && sp.out) a.vel.set(sp.out[0] * 22, 2, sp.out[1] * 22); a.missiles = a.K.missiles;
      if (a.model) a.model.visible = true;
      a.ai.target = null; a.ai.role = null; a.ai.retreatT = 0; a.ai.spotted = false; a.ai.mq = null; a.ai.wob = 0; a.rearDmg = 0; a.boomed = false;
    }
  }

  // 반경 피해(미사일·자폭)
  splash(pos, radius, dmg, owner, direct) {
    for (const o of this.actors) {
      if (!o.alive || o === direct) continue;
      if (owner && !this.hostile(owner, o) && o !== owner) continue;
      const d = o.pos.distanceTo(pos) - o.radius;
      if (d < radius) this.damage(o, dmg * (1 - Math.max(0, d) / radius) * (o === owner ? 0.5 : 1), owner, pos);
    }
  }

  // ── 매 프레임 ──
  update(dt) {
    this._acroHp();
    const pl = this.s.player, p = this.player;
    this._playerWeapons(dt);
    if (p) { if (!this.skill) this.skill = new SkillSys(this); this.skill.update(dt); }
    this.units.update(dt);

    // 플레이어 상태 반영
    if (p) {
      p.heat = Math.max(0, p.heat - dt * 0.42 * Math.max(0.3, 1 + this.L.cool));
      if (p.overheated && p.heat < 0.45) { p.overheated = false; this.feel.emit("cool"); }
      pl.body.agi = Math.max(0.7, Math.min(1.5, 1 + (this.L.turn || 0)));   // 선회 반응 (프로펠러 · 변속기 · 제어기)
      pl.body.boost = (p.boostT > 0 && !this.boostAmp ? 1.6 * (1 + this.L.boost) : 1) * (p.boostT > 0 && this.perk && this.perk.boostSpd ? 1.2 : 1) * (1 + this.L.thrust) * (this.skill ? this.skill.boostMul : 1);   // 부스터 증폭 5: 부스터 중 속도 +20%
      // 부스트 효과 (격납고)
      const bf = this.L.fx.boost;
      if (p.alive && p.boostT > 0 && (bf.color || bf.rainbow) && (this._bt = (this._bt || 0) - dt) <= 0) {
        this._bt = 0.035;
        const c = bf.rainbow ? new THREE.Color().setHSL((this.s.time * 0.7) % 1, 1, 0.6).getHex() : bf.color;
        this.fx.puff(pl.body.pos, c, 0.35, 0.6, 0.25);
      }
      // 저체력 심장 박동 · 전투 강도에 따라 음악 고조 (가까운 적 · 최근 피격 · 저체력 · 보스)
      const hpK = p.hp / p.maxHp;
      (this.hitfeel || (this.hitfeel = new HitFeel(this))).update(dt);   // 빈사 심장 박동(30% 아래) · 휘청임 · 손상 연기/불꽃 (hitfeel.js)
      if ((this._intT = (this._intT || 0) - dt) <= 0) {
        this._intT = 0.25;
        let near = 0, boss = false;
        for (const a of this.actors) if (a.alive && a !== p && this.hostile(p, a)) {
          if (a.kind === "bot") { if (a.pos.distanceToSquared(p.pos) < 160 * 160) near++; if (a.botKind === "boss") boss = true; }
          if ((a.bossBar && a.targetable !== false) || a.raidBoss || a.isStageBoss || a.stBoss) boss = true;   // 지상·함선·요새 보스도 보스 곡 (기체 보스만 세던 것을 넓힘)
        }
        if (boss) this._bossHold = 3; else if (this._bossHold > 0) { this._bossHold -= 0.25; boss = true; }   // 쓰러진 뒤 3초는 보스 곡을 이어 간다
        const hit = this.s.time - (p.hurtAt || -99) < 3 ? 0.25 : 0;
        const mus = this.s.game.music;
        if (mus && mus.setBoss) mus.setBoss(boss && !this.frozen);   // 보스가 살아 있으면 보스 곡
        if (mus && mus.setIntensity) mus.setIntensity(this.frozen ? 0 : clamp(Math.max(this.musicFloor || 0, Math.min(near, 5) * 0.13 + hit + (hpK < 0.35 ? 0.2 : 0) + (boss ? 0.4 : 0)), 0, 1));
      }
      // 재생 (장갑·배터리 단계 효과): 4초 동안 맞지 않으면
      if (this.L.regen && p.alive && p.hp < p.maxHp) { const since = this.s.time - (p.hurtAt || -99); if (since > 4) p.hp = Math.min(p.maxHp, p.hp + this.L.regen * dt); }   // 정비소 부품 재생: 4초 동안 안 맞았을 때만
      if (p.alive) pl.body.disabled = p.stunT > 0 || pl.crashed;
    }

    for (const a of this.actors) {
      if (a.flash > 0) a.flash -= dt;
      if (a.model && a.model.userData.pulse > 0) { const ud = a.model.userData; ud.pulse = Math.max(0, ud.pulse - dt * 9); a.model.scale.setScalar(ud.bs * (1 + 0.12 * ud.pulse * ud.pulse)); }
      if (a.stunT > 0) a.stunT -= dt;
      if (a.boostT > 0) a.boostT -= dt;
      if (a.overT > 0) a.overT -= dt;
      if (a.shieldT > 0) { a.shieldT -= dt; if (a.shieldT <= 0) { if (a.isPlayer && a.shield > 0 && a.alive) this.feel.emit("shieldDown"); a.shield = 0; } }
      if (!a.alive) {
        if (a.respawns && (a.respawnT -= dt) <= 0) this._respawn(a);
        else if (a.temp && (a.goneT = (a.goneT || 0) + dt) > 3) (this._gone || (this._gone = [])).push(a);
        continue;
      }
      // 엔진 쪽을 맞은 드론: 꼬리에서 연기가 끌리고, 체력이 떨어질수록 짙고 굵어진다 (낮으면 불꽃도)
      if (a.rearDmg > 0 && a.model && (a.trailT = (a.trailT || 0) - dt) <= 0) {
        const lost = 1 - a.hp / a.maxHp, f = clamp(Math.max(lost, a.rearDmg * 0.5), 0, 1);
        a.trailT = 0.2 - 0.15 * f;
        if (a.pos.distanceToSquared(this.s.camera.position) < 220 * 220) {
          _p1.set(0, 0, (a.radius || 1) * 0.9).applyQuaternion(a.model.quaternion).add(a.pos);
          this.fx.smoke(_p1, (0.4 + f * 1.0) * a.radius, 0.9 + f * 1.3, 0.42 - f * 0.26, 0.15);
          if (f > 0.55 && Math.random() < 0.5) this.fx.flame(_p1, 0.42 * a.radius, 0.45, 0.12 * a.radius);   // 크게 손상되면 꼬리에 불길이 붙는다
        }
      }
      // 크게 손상된 기체·포탑은 연기를 뿜는다 (내 기체의 손상 연기·불꽃은 hitfeel.js 가 추적 카메라에 맞춰 따로 낸다)
      if (a.hp < a.maxHp * 0.4 && !(a.rearDmg > 0) && (a.kind === "bot" || a.kind === "turret") && (a.smokeT = (a.smokeT || 0) - dt) <= 0) {
        const f = a.hp / (a.maxHp * 0.4);
        a.smokeT = 0.05 + f * 0.16;
        if ((!a.isPlayer || pl.camMode !== "fpv") && a.pos.distanceToSquared(this.s.camera.position) < 62500) {
          this.fx.smoke(a.pos, 0.75 * a.radius, 1.3, 0.13, a.radius * 0.5);
          if (f < 0.45 && Math.random() < 0.25) this.fx.spark(a.pos, 0xff9a3a, 2);
          if (f < 0.3 && Math.random() < 0.22) this.fx.flame(a.pos, 0.5 * a.radius, 0.5, a.radius * 0.35);   // 빈사: 불길이 샌다
        }
      }
      if (a.kind === "bot") { if (!this.hold) this._bot(a, dt); }   // hold: 라운드 사이 정지(팀 파이트)
      else if (a.kind === "turret") { if (a.targetable) this._turret(a, dt); }   // 숨겨진(미발견) 포탑은 잠들어 있다
      else if (a.kind === "core") { a.orb.rotation.y += dt * 0.8; a.rings[0].rotation.x += dt * 0.9; a.rings[1].rotation.y += dt * 0.7; a.rings[1].rotation.x = 1.2; }
    }

    if (this._gone && this._gone.length) { for (const a of this._gone) this.removeActor(a); this._gone.length = 0; }
    this.fair.update(dt);   // 벽·천장 속에 박히거나 갇힌 적을 열린 자리로 (fairfire.js)
    this.glow.update(dt); this.trails.update(dt);
    this._snipeDraw();
    if ((this._coordT -= dt) <= 0) { this._coordT = 0.7; this._coord(); }
    if (this.radio && (this.radio.t += dt) > 3.4) this.radio = null;
    for (const h of this.hurts) { h.age = (h.age || 0) + dt; if (h.who && h.who.alive) h.pos.copy(h.who.pos); }
    this._shots(dt);
    this._missiles(dt);
    this._pickups(dt);
    if (this.hurtT > 0) this.hurtT -= dt;
    for (let i = this.hurts.length - 1; i >= 0; i--) if ((this.hurts[i].t -= dt / 1.4) <= 0) this.hurts.splice(i, 1);
    if (this.hitMark > 0) this.hitMark -= dt;
    if (this.pops) for (let i = this.pops.length - 1; i >= 0; i--) { const q = this.pops[i]; q.t += dt; q.bump = Math.max(0, q.bump - dt * 7); if (q.t > 0.9) this.pops.splice(i, 1); }
    if (this.killMark > 0) this.killMark -= dt;
    if (this.warn > 0) {
      this.warn -= dt;
      // 미사일이 가까울수록 경보가 빨라진다
      if ((this._warnBeep = (this._warnBeep || 0) - dt) <= 0) { this._warnBeep = clamp(this.warnDist / 110, 0.22, 0.5); this.snd.play("warn"); }
    } else this._warnBeep = 0;
  }

  _shots(dt) {
    const fx = this.fx, col = this.w.col, me = this.player;
    fx.beginBolts();
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const len = s.speed * dt;
      // 액터 명중 검사 (선분-구)
      let bestT = len + 1, victim = null, bestK = len + 1;
      for (const o of this.actors) {
        if (!o.alive || o === s.owner || !o.targetable || !this.hostile(s.owner, o) || (s.hit && s.hit.indexOf(o) >= 0)) continue;
        _a.copy(o.pos).sub(s.pos);
        const t = _a.dot(s.dir);
        const r0 = o.hitR || o.radius, r = s.owner.isPlayer ? (r0 + 0.35) * hb(o) : r0;   // hitR: 테마 보스의 몸 구(몸통 안쪽만 — 나머지는 몸 충돌 상자·부위가 받는다)
        if (t < -r || t > len + r) continue;
        const perp2 = _a.lengthSq() - t * t;
        if (perp2 > r * r) continue;
        const th = Math.max(0, t - Math.sqrt(r * r - perp2)), kk = o.weakOf ? th - (o.weakOf.hitR || o.weakOf.radius || 0) * 2 : th;   // 보스 부위·약점은 그 보스 몸 구보다 먼저
        if (kk < bestK) { bestK = kk; bestT = th; victim = o; }
      }
      // 지형·구조물 (쏜 쪽 유닛 자신의 몸체는 통과)
      let wall = -1, body = null;
      col.skip = s.owner.unit || null;
      col.narrow(s.pos, s.dir, len, 0.03);
      for (let d = 0.7; d <= len; d += 0.7) { _b.copy(s.pos).addScaledVector(s.dir, d); const hc = col.hitBy(_b, 0.03); if (hc) { wall = d; body = hc.owner || null; break; } }
      col.skip = null; col.narrowEnd();
      // 대형 유닛의 몸체(선체·차체·몸통)에 맞음 → 그 몸체 액터가 피해를 받는다
      if (body && !(victim && bestT <= wall)) {
        const tgt = this._bodyTarget(body);
        if (tgt && this.hostile(s.owner, tgt)) {
          if (!s.skl || (s.owner.shotN & 3) === 0) fx.hitSpark(_b, s.dir, s.color, s.owner.isPlayer ? Math.round(5 * (s.sk || 1)) : 5, true, !s.owner.isPlayer);   // 내 탄의 명중 연출은 hitfx.js
          this._sk += s.skl ? 1 : 0; try { this.damage(tgt, s.dmg, s.owner, _b); } finally { this._sk -= s.skl ? 1 : 0; }
          this.shots.splice(i, 1); continue;
        }
      }
      if (victim && (wall < 0 || bestT <= wall)) {
        _b.copy(s.pos).addScaledVector(s.dir, bestT);
        if (!s.skl || (s.owner.shotN & 3) === 0) fx.hitSpark(_b, s.dir, s.color, s.owner.isPlayer ? Math.round(6 * (s.sk || 1)) : 5, victim.radius > 1.5 || s.owner.isPlayer, !s.owner.isPlayer);
        this._sk += s.skl ? 1 : 0; try { this.damage(victim, s.dmg, s.owner, _b); if (this.perk) this.perk.laserHit(s, victim, _b); } finally { this._sk -= s.skl ? 1 : 0; }
        if (!(s.pierce > 0)) { this.shots.splice(i, 1); continue; }
        s.pierce--; (s.hit || (s.hit = [])).push(victim); s.dmg *= s.pk || 1;   // 돌파 작전 레이저 5·15: 관통 — 맞힌 적을 빼고 계속 날아간다
        if (wall >= 0) _b.copy(s.pos).addScaledVector(s.dir, wall);
      }
      if (wall >= 0) { fx.impact(_b, s.dir); this.shots.splice(i, 1); continue; }   // 땅·벽: 불똥 + 먼지
      // 적탄이 나를 아슬아슬하게 스쳐 지나감
      if (!s.zip && me && me.alive && s.owner !== me && this.hostile(s.owner, me)) {
        _a.copy(me.pos).sub(s.pos);
        const t = _a.dot(s.dir);
        if (t > 0 && t <= len && _a.lengthSq() - t * t < 10) {
          s.zip = true;
          _c.copy(s.pos).addScaledVector(s.dir, t);
          this.feel.emit("zip");
        }
      }
      s.pos.addScaledVector(s.dir, len);
      s.life -= dt;
      if (s.life <= 0) { this.shots.splice(i, 1); continue; }
      // 굵은 머리 + 길게 끌리는 꼬리. 가까이서는 가늘게(화면을 덮지 않게), 멀수록 굵게(멀리서도 보이게)
      const cd = s.pos.distanceTo(this.s.camera.position), mine = s.owner.isPlayer;
      const wd = (mine ? 0.1 : 0.2) * (s.wk || 1) * clamp(cd / 12, 0.25, 1) * clamp(cd / 30, 1, 3.4);   // 가늘지만 멀어질수록 굵혀 화면에서는 늘 2~3픽셀 이상
      s.far = (s.far || 0) + len;   // 날아간 거리: 총구 근처에서는 꼬리를 그리지 않아 화면을 가리지 않는다
      if (s.far > 8) fx.bolt(_b.copy(s.pos).addScaledVector(s.dir, -3), s.dir, 6, s.color, wd);
      else fx.bolt(_b.copy(s.pos).addScaledVector(s.dir, -s.far * 0.45), s.dir, s.far * 0.9, s.color, wd);
      if (mine && s.far > 24) fx.bolt(_b.copy(s.pos).addScaledVector(s.dir, -13), s.dir, 14, s.color, wd * 0.5);   // 내 탄: 길게 끌리는 꼬리
      if (s.far > 30 && !mine) fx.bolt(_b.copy(s.pos).addScaledVector(s.dir, -14), s.dir, 12, s.color, wd * 0.45);
      if (!mine && (s.pt = (s.pt || 0) + 1) % 3 === 0) fx.puff(s.pos, s.color, 0.32 * clamp(cd / 30, 0.4, 1.6), 0.2, 0.05);   // 적 탄 머리의 빛 뭉치
    }
    this.snd.updateFlybys(this.shots, this.s.camera, "laser", (o) => o.owner === this.player);   // 스쳐 가는 레이저: 도플러 휘익
    fx.endBolts();
  }

  _missiles(dt) {
    let wd = 999;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      const atMe = m.target && m.target.isPlayer;
      m.speed = Math.min(atMe ? 58 : 80, m.speed + (atMe ? 22 : 36) * dt);
      _a.copy(m.vel).normalize();
      const t = m.target;
      if (t && t.alive && t.isPlayer && m.target) {   // 나를 향해 오는 미사일: 경고만 (유도는 없음)
        const d = m.pos.distanceTo(t.pos);
        if (_b.copy(t.pos).sub(m.pos).dot(_a) > 0) { this.warn = Math.max(this.warn, 0.3); if (d < wd) wd = d; }
      }
      if (t && t.alive && m.lost < (m.turn ? 0.6 : 0.35)) {
        this._lead(m.pos, t, m.speed, _b).sub(m.pos);
        const d = _b.length();
        _b.multiplyScalar(1 / Math.max(d, 1e-3));
        if (_a.dot(_b) < 0.15) m.lost += dt; else m.lost = 0;
        // 선회율 제한
        const ang = Math.acos(clamp(_a.dot(_b), -1, 1)), maxTurn = (atMe ? 1.5 : m.turn || 2.3) * dt;
        if (ang > 1e-4) _a.lerp(_b, Math.min(1, maxTurn / ang)).normalize();
        if (t.isPlayer) { this.warn = Math.max(this.warn, 0.3); if (d < wd) wd = d; }
      }
      m.vel.copy(_a).multiplyScalar(m.speed);
      m.pos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.pos);
      m.mesh.quaternion.setFromUnitVectors(_z.set(0, 0, 1), _a);
      m.mesh.userData.glow.scale.setScalar(0.6 + Math.sin(this.s.time * 5 + i) * 0.03);   // 분사 불빛: 거의 일정하게 (빠르게 떨리지 않는다)
      // 분사 불꽃(작고 짧게) + 부피 있는 연기 띠: 분사구에서 뜨겁게 빛나다 희뿌연 연기로 남아 바람에 흘러간다
      _b.copy(m.pos).addScaledVector(_a, -1.0);
      this.fx.puff(_b, m.mesh.userData.col, atMe ? 0.95 : 0.62, 0.16, 0.1);   // 나를 노리는 미사일은 불빛을 조금 더 크게 (알아보기 쉽게)
      this.fx.puff(_b, 0xffe8c8, 0.3, 0.09, 0.05);
      this.fx.exhaust(_b, _a.x * 3, _a.y * 3, _a.z * 3, 0.8, 2.0);
      if (this.fx.density >= 0.75) { _b.addScaledVector(m.vel, -dt * 0.5); this.fx.exhaust(_b, _a.x * 3, _a.y * 3, _a.z * 3, 0.85, 2.0); }   // 보통 이상: 사이를 메워 끊기지 않는 띠
      this.w.col.skip = (m.owner && m.owner.unit) || null;
      const hc = this.w.col.hitBy(m.pos, 0.12);
      this.w.col.skip = null;
      let boom = m.life <= 0 || !!hc, direct = null;
      for (const o of this.actors) {
        if (!o.alive || !o.targetable || !this.hostile(m.owner, o) || o === m.dodged) continue;
        if (o.pos.distanceTo(m.pos) < (m.owner.isPlayer ? o.radius * hb(o) : o.radius) + 1.6) { boom = true; direct = o; break; }
      }
      if (!direct && hc && hc.owner) { const tgt = this._bodyTarget(hc.owner); if (tgt && this.hostile(m.owner, tgt)) direct = tgt; }   // 선체·몸통에 직격
      if (boom) {
        this.fx.explosion(m.pos, 1.3);
        this.snd.playAt("explode", m.pos, this.s.camera, 0.8);
        this._blast(m.pos, 1.3);
        if (m.owner && m.owner.isPlayer) this.hitfx.missile(m.pos, _d.copy(m.vel).normalize(), direct);
        if (direct && m.owner && m.owner.isPlayer && (this.ffa || m.owner.team !== direct.team)) this._mHit = true;
        this._sk += m.skl ? 1 : 0;
        try { if (direct) this.damage(direct, m.dmg, m.owner, m.pos); this.splash(m.pos, m.owner && m.owner.isPlayer ? 8 : 7, m.dmg * 0.5, m.owner, direct); } finally { this._sk -= m.skl ? 1 : 0; }
        if (this.perk) this.perk.missileBoom(m, direct);   // 미사일 5: 분열탄 (뒤에 붙으므로 지금 칸 i 는 그대로)
        this.w.scene.remove(m.mesh); m.mesh.userData.glow.material.dispose();
        this.missiles.splice(i, 1);
      }
    }
    this.snd.updateFlybys(this.missiles, this.s.camera, "missile", (o) => o.owner === this.player);
    this.warnDist = wd;
  }

  _pickups(dt) {
    for (const p of this.pickups) {
      if (!p.active) {
        p.t -= dt;
        if (p.t <= 0) { p.active = true; p.g.visible = true; if (!p.fixed) { this._retype(p); p.pos.copy(this.randomPoint(4, 16, 0.62)); p.g.position.copy(p.pos); } }
        continue;
      }
      if (!p.fixed && (p.life = (p.life ?? 25 + Math.random() * 25) - dt) <= 0) {
        // 한동안 아무도 안 먹으면 빛 기둥과 함께 다른 곳으로 옮겨 간다
        this.fx.ring(p.pos, ITEMS[p.type].color, 3, 0.4);
        this._retype(p); p.pos.copy(this.randomPoint(4, 16, 0.62)); p.g.position.copy(p.pos); p.life = 25 + Math.random() * 25;
        this.fx.ring(p.pos, ITEMS[p.type].color, 3, 0.5);
      }
      // 천천히 돌며 둥실 떠 있다 (빠른 맥동·깜빡임 없음)
      p.gem.rotation.y += dt * 1.1; p.gem.rotation.z = Math.sin(this.s.time * 0.9 + p.pos.x) * 0.12;
      p.gem.position.y = Math.sin(this.s.time * 1.6 + p.pos.z) * 0.3;
      for (const a of this.actors) {
        if (!a.isPlayer || !a.alive) continue;   // 아이템은 조종사만 집는다 (적·윙맨·봇은 못 집음)
        if (a.pos.distanceTo(p.pos) < 4.6 + a.radius) {
          if (!this.canTake(a, p.type)) {
            if (!(this.fullT > this.s.time)) { this.fullT = this.s.time + 2.5; this.s.hud.toast("아이템 칸이 가득 찼습니다 — 먼저 사용하세요", "#ffb02e", 1.4, 18); this.feel.emit("dry"); }
            continue;
          }
          this.give(a, p.type);
          p.active = false; p.g.visible = false; p.t = 9 + Math.random() * 14;
          break;
        }
      }
    }
  }

  // ── AI 드론 ──
  _think(a) {
    const ai = a.ai;
    ai.think = 0.22 + Math.random() * 0.16;
    if (ai.lastHitT > 0) ai.lastHitT -= 0.3; else ai.lastHit = null;
    // 표적 선정: 가까운 적 우선, 목표물(focus)·방금 나를 쏜 적에 가중
    let best = null, bs = 1e9;
    for (const o of this.actors) {
      if (!this.hostile(a, o) || !o.targetable) continue;
      let d = a.pos.distanceTo(o.pos);
      if (d > (this.wide ? 460 : 260) && o.kind !== ai.focus) continue;
      if (ai.focus && (o.kind === ai.focus || o.tag === ai.focus)) d *= 0.35;
      if (o === ai.lastHit) d *= 0.5;
      if (o.flagship) d *= 4;   // 하늘 높이 뜬 기함(fleet.js)은 가까운 다른 표적이 없을 때만 노린다
      if (o.kind === "turret" && ai.focus !== "turret") d *= 1.6;
      if (d < bs) { bs = d; best = o; }
    }
    const prev = ai.target, me = this.player, now = this.s.time;
    ai.target = best;
    ai.los = best ? this._vis(a.pos, best, 1.5) : false;
    ai.goal = null;
    if (best && best === me && ai.los && prev !== me && !ai.spotted) { ai.spotted = true; this.bark(a, "spot"); }   // 처음 나를 봤다
    const brave = a.botKind === "kamikaze" || a.botKind === "boss" || a.bossBar || a.static;
    // 체력 30% 미만: 한동안 전투에서 빠져 위협의 시야를 벗어난 곳(구조물 뒤)으로 물러난다
    if (!brave && !(ai.retreatT > 0) && a.hp < a.maxHp * 0.3 && now > (ai.retreatCD || 0) && !ai.leader) {
      ai.retreatT = 4.5 + Math.random() * 3; ai.retreatCD = now + 15 + Math.random() * 6; ai.role = null;
      this._hidePoint(a, ai.lastHit && ai.lastHit.alive ? ai.lastHit : best); ai.hideT = now;
      this.bark(a, "retreat");
    }
    if (ai.retreatT > 0) {
      // 숨을 곳에 닿았는데 아직 보이면 다른 곳 (2초에 한 번만 다시 고른다)
      const th = ai.lastHit && ai.lastHit.alive ? ai.lastHit : best;
      if (th && now - ai.hideT > 2 && a.pos.distanceToSquared(ai.hide) < 100 && ai.los) { this._hidePoint(a, th); ai.hideT = now; }
      ai.goal = ai.hide;
    }
    // 조준당하는 중: 가끔 회피 기동 (락온을 깨려고)
    if (me && me.alive && (this.aim === a || (this.lock === a && this.lockT > 0.25)) && !brave && now > (ai.jukeCD || 0) && Math.random() < 0.25 + 0.25 * Math.min(1, ai.skill)) this._juke(a, me);
    if (!ai.goal && !best) {
      if (ai.leader && ai.leader.alive) ai.goal = null; // 편대 비행은 _bot 에서 처리
      else if (!ai.roam || ai.roam.distanceTo(a.pos) < 12 || Math.random() < 0.03) ai.roam = ai.home ? this.randomPoint(8, 22, 0, ai.home.x, ai.home.z, 50) : this.randomPoint(8, 26);
    }
    if (this.h.botGoal) { const g = this.h.botGoal(a); if (g) ai.goal = g; }
  }

  _bot(a, dt) {
    const ai = a.ai, K = a.K, w = this.w, col = w.col, BR = a.bodyR || a.radius;
    if (a.stunT > 0) { // EMP: 조종 불능, 서서히 떨어짐
      a.vel.y -= 5 * dt; a.vel.multiplyScalar(1 - dt * 0.8);
      a.pos.addScaledVector(a.vel, dt);
      const gy = w.h(a.pos.x, a.pos.z, a.pos.y) + BR; if (a.pos.y < gy) { a.pos.y = gy; a.vel.y = 0; }   // y: 층이 둘인 맵(city_r2 지상·지하)에서 지금 층의 바닥
      if (col.querySphere(a.pos, BR, _hit)) a.pos.addScaledVector(_hit.normal, _hit.depth);
      a.model.position.copy(a.pos); a.model.rotation.z += dt * 3; a.model.userData.tick(dt, 0, this.s.time);
      ai.mq = null;
      return;
    }
    if ((ai.think -= dt) <= 0) this._think(a);
    if (ai.retreatT > 0 && (ai.retreatT -= dt) <= 0) { ai.goal = null; ai.think = 0; this.bark(a, "back"); }
    if (K.cloak) this._cloak(a, dt);
    const nz = ai.nz ?? (ai.nz = Math.random() * 60), tm = this.s.time + nz;   // 기체마다 다른 잔 움직임
    ai.orbS = (ai.orbS ?? ai.orbit) + clamp(ai.orbit - (ai.orbS ?? ai.orbit), -1.8 * dt, 1.8 * dt);   // 도는 방향을 부드럽게 바꾼다
    if (K.brood) this._brood(a, dt);
    if (a.shieldFx > 0) a.shieldFx -= dt;
    const speed = K.speed * (0.75 + ai.skill * 0.3) * (a.boostT > 0 ? 1.35 : 1);
    const t = ai.target;
    let face = null;
    _des.set(0, 0, 0);

    if (ai.goal) {
      _des.copy(ai.goal).sub(a.pos); const d = _des.length(); _des.multiplyScalar(speed / Math.max(d, 1));
    } else if (t) {
      _a.copy(t.pos).sub(a.pos);
      const d = _a.length();
      face = t;
      if (K.snipe) this._sniperSteer(a, t, d, speed);
      else if (K.boom) { // 자폭 드론: 예상 위치로 돌진
        this._lead(a.pos, t, speed, _b).sub(a.pos).normalize();
        _des.copy(_b).multiplyScalar(speed);
        if (d < a.radius + t.radius + 1.6) { a.boomed = true; this.splash(a.pos, 7, K.boom, a, null); this.kill(a, null); return; }
      } else {
        _a.multiplyScalar(1 / Math.max(d, 1e-3));
        const R = ai.range + (t.static ? 12 : 0);
        _c.crossVectors(_a, UP).normalize().multiplyScalar(ai.orbS);
        const role = ai.role && t === this.player;
        if (role) this._roleSteer(a, t, d, R, speed);
        else if (d > R + 10 || !ai.los) _des.copy(_a).multiplyScalar(speed).addScaledVector(_c, speed * 0.25);
        else if (d < R - 8) _des.copy(_a).multiplyScalar(-speed * 0.7).addScaledVector(_c, speed * 0.6);
        else _des.copy(_c).multiplyScalar(speed * 0.65).addScaledVector(_a, (d - R) * 0.4);
        if (!role) _des.y += (t.pos.y + ai.altOff + (t.static ? 6 : 0) - a.pos.y) * 0.9;
        if (Math.random() < dt * 0.25) ai.orbit = -ai.orbit;
      }
    } else if (ai.leader && ai.leader.alive) {
      // 편대 비행: 리더 뒤 좌우에 붙는다
      const L = ai.leader;
      _z.set(0, 0, 1).applyQuaternion(L.quat); _z.y = 0; if (_z.lengthSq() < 0.01) _z.set(0, 0, 1); _z.normalize();
      _x.set(_z.z, 0, -_z.x);
      const side = ai.slot % 2 ? 1 : -1, row = 1 + Math.floor(ai.slot / 2);
      _b.copy(L.pos).addScaledVector(_z, 5 * row).addScaledVector(_x, side * 5 * row); _b.y += 1.5;
      _des.copy(_b).sub(a.pos).multiplyScalar(1.4).add(L.vel);
      if (_des.length() > speed * 1.3) _des.setLength(speed * 1.3);
    } else if (ai.roam) {
      _des.copy(ai.roam).sub(a.pos); const d = _des.length(); _des.multiplyScalar(speed * 0.7 / Math.max(d, 1));
    }

    // 매어 두기(ai.leash): 교전 중에도 이 점 둘레(ai.leashR)를 크게 벗어나지 않는다 — 링 안에서 싸우는 드론 태그용
    if (ai.leash && !ai.goal && t) { _a.copy(ai.leash).sub(a.pos); const dl = _a.length(), lr = (ai.leashR || 14) * 0.6; if (dl > lr) _des.addScaledVector(_a, speed * 1.1 * Math.min(1, (dl - lr) / (lr + 1)) / dl); }
    // 떠 있는 기체의 잔 흔들림: 완벽히 멈추거나 같은 속도로 돌지 않는다
    if (!K.boom) { _des.multiplyScalar(0.94 + 0.1 * Math.sin(tm * 0.37)); _des.x += Math.sin(tm * 0.9) * 0.9; _des.y += Math.sin(tm * 1.27) * 0.7; _des.z += Math.cos(tm * 0.71) * 0.9; }
    // 회피 기동: 짧게 옆으로 튄다
    let jk = 1;
    if (ai.jukeT > 0) { ai.jukeT -= dt; _des.addScaledVector(ai.jukeV, speed * 1.15); jk = 1.8; }
    // 회피: 지면·천장·경계·장애물
    const gy = w.h(a.pos.x, a.pos.z, a.pos.y) + 2.5 + BR;
    if (a.pos.y < gy + 3) _des.y += (gy + 3 - a.pos.y) * 2.5;
    if (a.pos.y > w.ceiling - 12) _des.y -= (a.pos.y - (w.ceiling - 12)) * 2;
    const lim = a.fwIn ? 1e5 : w.size - 12 - BR;
    if (Math.abs(a.pos.x) > lim) _des.x -= Math.sign(a.pos.x) * (Math.abs(a.pos.x) - lim) * 2;
    if (Math.abs(a.pos.z) > lim) _des.z -= Math.sign(a.pos.z) * (Math.abs(a.pos.z) - lim) * 2;
    if (w.def && w.def.land && !w.def.indoor) {   // 허공이 있는 맵(궤도·하늘섬): 건너가는 건 되지만 땅보다 아래로 내려가거나 바깥을 떠돌지 않는다
      if (w.def.land(a.pos.x, a.pos.z)) ai.void = null;
      else {
        if (!ai.void || (ai.voidT -= dt) <= 0) { ai.voidT = 0.4; ai.void = w.nearLand(a.pos.x, a.pos.z); }
        const q = ai.void;
        if (q) {
          const low = w.h(q.x, q.z) + 6 + BR - a.pos.y; if (low > 0) _des.y = Math.max(_des.y, Math.min(speed, low * 2));
          if (q.d > 14) { const dx = q.x - a.pos.x, dz = q.z - a.pos.z, L = Math.hypot(dx, dz) || 1, k = speed * Math.min(2, (q.d - 14) / 14); _des.x += (dx / L) * k; _des.z += (dz / L) * k; ai.roam = null; }
        }
      }
    }
    _b.copy(a.pos).addScaledVector(a.vel, 0.55 + (BR - a.radius) * 0.04);
    if (col.querySphere(_b, BR + 2.2, _hit) && _hit.collider) {
      _des.addScaledVector(_hit.normal, speed * 1.1); _des.y += speed * 0.45;
      ai.stuck += dt; if (ai.stuck > 1.2) { ai.orbit = -ai.orbit; ai.stuck = 0; ai.roam = null; }
    } else ai.stuck = Math.max(0, ai.stuck - dt);
    // 서로 겹치지 않게
    for (const o of this.actors) {
      if (o === a || !o.alive || o.kind !== "bot") continue;
      const d = a.pos.distanceTo(o.pos), min = BR + (o.bodyR || o.radius) + 2.5;
      if (d < min && d > 0.01) _des.addScaledVector(_a.copy(a.pos).sub(o.pos), (min - d) * 3 / d);
    }

    // 속도 적분
    _a.copy(_des).sub(a.vel);
    const am = K.accel * (0.8 + ai.skill * 0.3) * dt * jk, al = _a.length();
    if (al > am) _a.multiplyScalar(am / al);
    if (dt > 0) { const av = ai.av || (ai.av = new THREE.Vector3()); av.lerp(_a.multiplyScalar(1 / dt), 1 - Math.exp(-dt * (jk > 1 ? 20 : 9))); _a.copy(av).multiplyScalar(dt); }   // 추력도 관성이 있다: 기울고 나서 움직인다
    a.vel.add(_a);
    // 한 프레임 이동을 몸 반경보다 잘게 나눠 밀어낸다 (빠르거나 큰 기체가 벽·지형을 뚫고 지나가지 않게)
    const stepN = Math.min(6, Math.max(1, Math.ceil(a.vel.length() * dt / (BR * 0.5))));
    for (let k = 0; k < stepN; k++) {
      a.pos.addScaledVector(a.vel, dt / stepN);
      for (let it = 0; it < 3 && col.querySphere(a.pos, BR, _hit); it++) {
        a.pos.addScaledVector(_hit.normal, _hit.depth + 0.01);
        const vn = a.vel.dot(_hit.normal); if (vn < 0) a.vel.addScaledVector(_hit.normal, -1.4 * vn);
      }
    }
    const lim2 = a.fwIn ? 1e5 : w.size - 2 - BR;   // 맵 경계 밖으로는 나가지 않는다
    a.pos.x = clamp(a.pos.x, -lim2, lim2); a.pos.z = clamp(a.pos.z, -lim2, lim2);
    if (a.pos.y > w.ceiling - BR) { a.pos.y = w.ceiling - BR; if (a.vel.y > 0) a.vel.y = 0; }

    // 자세: 표적(또는 진행 방향)을 향하고 가속 방향으로 기운다
    if (face) _b.copy(face.pos).sub(a.pos); else _b.copy(a.vel);
    if (_b.x * _b.x + _b.z * _b.z > 0.5) {
      const want = Math.atan2(-_b.x, -_b.z);
      let dy = want - ai.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      ai.yaw = easeTurn(ai, "yr", ai.yaw, want, K.turn || 4, dt, 7);
      ai.yawErr = Math.abs(dy);
    }
    const bk = clamp((ai.yr || 0) * a.vel.length() * 0.007, -0.32, 0.32);   // 도는 쪽으로 기운다
    _y.copy(UP).addScaledVector(_a, 0.36 / Math.max(am / jk, 1e-3)).addScaledVector(a.vel, 0.013); _y.x -= Math.cos(ai.yaw) * bk; _y.z += Math.sin(ai.yaw) * bk; _y.normalize();
    _z.set(Math.sin(ai.yaw), 0, Math.cos(ai.yaw));
    _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y);
    _m.makeBasis(_x, _y, _z);
    a.quat.setFromRotationMatrix(_m);
    a.model.position.copy(a.pos);
    // 기본 자세는 따로 보간하고, 피격 휘청임(요·롤·피치 감쇠 진동)은 그 위에 얹는다
    const mq = ai.mq || (ai.mq = a.model.quaternion.clone());
    mq.slerp(a.quat, Math.min(1, dt * 8));
    a.model.quaternion.copy(mq);
    if (ai.wob > 0.01) {
      ai.wob = Math.max(0, ai.wob - dt * 2.4); ai.wobPh = (ai.wobPh || 0) + dt * 19;
      const w = Math.sin(ai.wobPh) * ai.wob * ai.wob;
      a.model.quaternion.multiply(_q.setFromEuler(_eu.set((ai.wobP || 0) * w * 0.3, (ai.wobS || 0) * w * 0.3, (ai.wobS || 0) * w * 0.55)));
    }
    a.model.userData.tick(dt, 0.4 + a.vel.length() / 50, this.s.time);

    // 사격
    ai.cool -= dt; ai.mcool -= dt;
    if (K.snipe) { this._snipe(a, t, dt); return; }
    if (t && !K.boom && ai.los && !ai.goal) {
      const d = a.pos.distanceTo(t.pos);
      if (d < K.range * 3.2 * (this.wide ? this.wide.bot : 1) && (ai.yawErr || 0) < 0.45) {
        if (ai.burst <= 0 && ai.cool <= 0) { ai.burst = 3 + ((Math.random() * 4) | 0); ai.cool = 0; }
        if (ai.burst > 0 && ai.cool <= 0) {
          ai.burst--; ai.cool = ai.burst > 0 ? 1 / K.rate : 0.9 + Math.random() * 1.2 - ai.skill * 0.4;
          this._lead(a.pos, t, this.wide ? 92 * this.wide.v : 150, _aim).sub(a.pos).normalize();
          const spread = (0.012 + (1 - this.diff.aim) * 0.075) * (a.rk ? a.rk.aim : 1);
          _aim.x += (Math.random() - 0.5) * spread; _aim.y += (Math.random() - 0.5) * spread; _aim.z += (Math.random() - 0.5) * spread;
          _aim.normalize();
          _b.copy(a.pos).addScaledVector(_aim, a.radius + 0.4);
          const lc = this.ffa ? 0xff6a4d : a.team === 0 ? 0x66b8ff : 0xff5040;
          this.fireLaser(a, _b, _aim, K.dmg * (a.rk ? a.rk.dmg : 1) * (a.overT > 0 ? 2 : 1), lc, 92);
          if (K.cloak) a.revealT = Math.max(a.revealT || 0, 0.7);   // 쏘는 순간은 윤곽이 드러난다
          this.fx.muzzle(_b, _aim, lc, K.scale * 0.6);
          this.snd.playAt("elaser", a.pos, this.s.camera, 0.7);
        }
        if (a.missiles > 0 && ai.mcool <= 0 && d > 28 && d < 130 && !t.static) {
          a.missiles--; ai.mcool = (a.botKind === "boss" ? 3 : 7) + Math.random() * 5;
          _aim.copy(t.pos).sub(a.pos).normalize();
          _b.copy(a.pos).addScaledVector(_aim, a.radius + 1);
          this.fireMissile(a, _b, _aim, t, 30);
        }
      }
    }
  }

  // ── 특수 기체 ──
  // 스텔스기: 내게서 60m 밖이고 최근에 맞지 않았으면 은신 (모델은 가끔 아른거리기만, 조준·락온·레이더에 안 잡힌다)
  _cloak(a, dt) {
    if (a.revealT > 0) a.revealT -= dt;
    const p = this.player, d = p && p.alive ? a.pos.distanceTo(p.pos) : 1e9;
    const cl = !(d < a.K.cloak || a.revealT > 0);
    if (cl !== !!a.cloaked) {
      a.cloaked = cl;
      if (d < 260) { this.fx.ring(a.pos, 0x9fd8ff, 3.5, 0.35); this.fx.burst(a.pos, 0x9fd8ff, 10, 5, 0.35, 0.15, 0); }
      if (!cl && p && d < a.K.cloak && !(this.decloakT > this.s.time)) { this.decloakT = this.s.time + 8; this.s.hud.toast("스텔스기 출현!", "#9fd8ff", 1.2, 20); this.snd.play("lock", 0.6); }
      if (cl && this.lock === a) { this.lock = null; this.lockT = 0; }
    }
    if (a.model) a.model.visible = !cl || ((this.s.time * 2.3 + a.id * 0.37) % 1) < 0.05;
  }

  // 모함기: 가까운 표적이 있으면 9초마다 소형 자폭기 2~3기 (살아 있는 새끼는 3기까지, 전체 상한은 모드가 정한다)
  _brood(a, dt) {
    const ai = a.ai;
    ai.broodT = (ai.broodT ?? 4 + Math.random() * 3) - dt;
    if (ai.broodT > 0) return;
    ai.broodT = 9 + Math.random() * 2;
    const t = ai.target;
    if (!t || !t.alive || t.pos.distanceToSquared(a.pos) > 230 * 230) return;
    const kids = (ai.kids || (ai.kids = [])).filter((k) => k.alive);
    ai.kids = kids;
    let n = Math.min(2 + (Math.random() < 0.5 ? 1 : 0), a.K.brood - kids.length);
    if (this.h.canSpawn) n = Math.min(n, this.h.canSpawn(n));
    for (let i = 0; i < n; i++) {
      _p1.set((Math.random() - 0.5) * 4, -(a.bodyR || a.radius) - 1.5, (Math.random() - 0.5) * 4).add(a.pos);
      const k = this.spawnBot({ kind: "kamikaze", team: a.team, pos: _p1, hpScale: 0.6, name: "소형 자폭기", temp: true, squad: a.squad, scaleK: 0.7, rank: a.rk ? Math.max(0, a.rk.rank - 2) : undefined });
      k.vel.set((Math.random() - 0.5) * 8, -4, (Math.random() - 0.5) * 8);
      k.ai.target = t; k.ai.home = ai.home;
      kids.push(k);
    }
    if (n > 0) { this.fx.ring(a.pos, 0xffb300, 6, 0.4); this.snd.playAt("missile", a.pos, this.s.camera, 0.5); }
  }

  // 저격기: 자리(perch, 높은 곳)를 지키며 표적을 바라본다. 너무 가까우면 물러난다
  _sniperSteer(a, t, d, speed) {
    const ai = a.ai, P = ai.perch;
    if (d < 45) { _des.copy(a.pos).sub(t.pos).setLength(speed); _des.y += 4; return; }
    if (P) { _des.copy(P).sub(a.pos).multiplyScalar(1.2); if (_des.length() > speed) _des.setLength(speed); return; }
    _a.copy(t.pos).sub(a.pos).normalize();
    const R = ai.range;
    if (d > R + 40) _des.copy(_a).multiplyScalar(speed * 0.8);
    else if (d < R - 30) _des.copy(_a).multiplyScalar(-speed * 0.7);
    else _des.set(0, 0, 0);
    _des.y += (t.pos.y + 12 - a.pos.y) * 0.5;
  }
  // 조준선 예고 1.2초 → 강한 한 발. 끝 0.3초는 조준선이 고정되고, 그 사이 고속 회피하거나 시야를 끊으면 조준이 풀린다
  _snipe(a, t, dt) {
    const ai = a.ai, K = a.K;
    let sn = ai.sn;
    if (!sn) {
      if (!t || !t.alive || !ai.los || ai.cool > 0 || t.static) return;
      const d = a.pos.distanceTo(t.pos);
      if (d > 250 || d < 30) return;
      sn = ai.sn = { t: 0, dir: new THREE.Vector3(), tgt: t };
      if (t.isPlayer) this.snd.play("lock", 0.5);
    }
    sn.t += dt;
    const tg = sn.tgt;
    const broke = !tg.alive || (sn.t < SNIPE_FREEZE && !ai.los) || (tg.isPlayer && tg.dodgeT > 0);
    if (broke) {
      if (tg.isPlayer && tg.alive && tg.dodgeT > 0) this.s.hud.toast("저격 조준 해제!", "#7fe6ff", 1.0, 18);
      ai.sn = null; ai.cool = 2 + Math.random(); return;
    }
    if (sn.t < SNIPE_FREEZE) this._lead(a.pos, tg, 260, sn.dir).sub(a.pos).normalize();
    if (sn.t >= SNIPE_T) {
      _b.copy(a.pos).addScaledVector(sn.dir, a.radius + 0.6);
      this.fireLaser(a, _b, sn.dir, K.snipe * (a.rk ? a.rk.dmg : 1), 0xff3a5a, 260);
      const sh = this.shots[this.shots.length - 1]; sh.life = 1.15; sh.wk = 2.6;
      this.fx.muzzle(_b, sn.dir, 0xff3a5a, 4);
      this.fx.flash(_b, 0xff6a7a, 4, 0.15);
      this.snd.playAt("laser", a.pos, this.s.camera, 1, 0.55, 260);
      ai.sn = null; ai.cool = 3.5 + Math.random() * 1.5;
    }
  }
  // 저격 조준선: 가는 빨간 막대(메시 4개 재사용). 고정되면 밝아진다. 나를 노리는 조준은 HUD 경고용으로 기록
  _snipeDraw() {
    if (!this._snipeM) {
      this._snipeGeo = new THREE.CylinderGeometry(0.16, 0.16, 1, 6, 1, true); this._snipeGeo.translate(0, 0.5, 0); this._snipeGeo.rotateX(Math.PI / 2);
      this._snipeMat = [0.35, 0.85].map((o) => new THREE.MeshBasicMaterial({ color: 0xff2040, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      this._snipeM = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(this._snipeGeo, this._snipeMat[0]); m.visible = false; m.frustumCulled = false; this.w.scene.add(m); return m; });
    }
    let n = 0;
    this.snipeOnMe = 0; this.snipeFrom = null;
    for (const a of this.actors) {
      const sn = a.alive && a.ai && a.ai.sn;
      if (!sn) continue;
      if (sn.tgt === this.player && sn.t / SNIPE_T > this.snipeOnMe) { this.snipeOnMe = sn.t / SNIPE_T; this.snipeFrom = a; }
      if ((this._snT = (this._snT || 0) + 1) % 2 === 0) this.fx.puff(a.pos, 0xff2040, 0.7 + sn.t * 0.6, 0.12, 0);   // 저격기 렌즈 섬광
      if (n >= 4) continue;
      const m = this._snipeM[n++], len = a.pos.distanceTo(sn.tgt.pos) + 40;
      m.visible = true; m.position.copy(a.pos);
      m.quaternion.setFromUnitVectors(_z.set(0, 0, 1), sn.dir);
      m.scale.set(sn.t >= SNIPE_FREEZE ? 1.6 : 1, sn.t >= SNIPE_FREEZE ? 1.6 : 1, len);
      m.material = this._snipeMat[sn.t >= SNIPE_FREEZE ? 1 : 0];
    }
    for (; n < 4; n++) this._snipeM[n].visible = false;
  }

  // 협공 조종: 미끼는 내 정면 사거리에서 좌우로 흔들며 시선을 끌고, 측면조는 크게 돌아 내 뒤로 파고든다
  _roleSteer(a, t, d, R, speed) {
    const ai = a.ai;
    _d.copy(this.s.player.aimDir); _d.y = 0; if (_d.lengthSq() < 1e-4) _d.set(0, 0, -1); _d.normalize();   // 내 기수 방향(수평)
    _e.set(-_d.z, 0, _d.x);                                                                                // 오른쪽
    _p1.copy(a.pos).sub(t.pos); _p1.y = 0; const hd = _p1.length() || 1, fd = _p1.dot(_d) / hd;             // fd: 1 = 정면, -1 = 바로 뒤
    if (ai.role === "bait") {
      const sw = Math.sin(this.s.time * 0.9 + a.id) * R * 0.45;
      _b.copy(t.pos).addScaledVector(_d, R * 0.85).addScaledVector(_e, sw);
    } else {
      // 뒤쪽 목표 지점. 아직 앞쪽이면 옆으로 크게 돌아서 간다 (내 앞을 가로지르지 않게)
      const s = ai.flankS || 1;
      if (fd > -0.2) _b.copy(t.pos).addScaledVector(_e, s * R * 1.1).addScaledVector(_d, -R * 0.2);
      else _b.copy(t.pos).addScaledVector(_d, -R * 0.65).addScaledVector(_e, s * R * 0.25);
      if (fd < -0.55 && d < R + 18 && !ai.flankDone) { ai.flankDone = true; this.bark(a, "behind"); }
      if (fd > 0.2) ai.flankDone = false;
    }
    _b.y = Math.max(t.pos.y + 2 + ai.altOff, this.w.h(_b.x, _b.z, t.pos.y) + 6);
    _des.copy(_b).sub(a.pos);
    const gd = _des.length();
    _des.multiplyScalar((speed * (ai.role === "flank" ? 1.05 : 0.85)) * Math.min(1, gd / 12) / Math.max(gd, 1e-3));
    _des.y *= 1.6;
  }

  _turret(a, dt) {
    const ai = a.ai;
    if (a.stunT > 0) return;
    if ((ai.think -= dt) <= 0) {
      ai.think = 0.3;
      let best = null, bd = ai.range;
      for (const o of this.actors) {
        if (!this.hostile(a, o) || o.static) continue;
        const d = o.pos.distanceTo(a.pos);
        if (d < bd && this._vis(a.pos, o, 1.5)) { bd = d; best = o; }
      }
      ai.target = best;
    }
    const t = ai.target;
    ai.cool -= dt;
    const rec = ai.rec = decay(ai.rec || 0, dt, 8); a.head.position.x = Math.sin(ai.yaw) * rec * 0.16; a.head.position.z = Math.cos(ai.yaw) * rec * 0.16;   // 쏘면 머리가 살짝 물러난다
    if (!t || !t.alive) {   // 순찰: 훑다가 잠깐 멈추고 반대로 (항상 같은 속도로 도는 대신)
      ai.scan = (ai.scan ?? Math.random() * 9) + dt; ai.pitch *= Math.max(0, 1 - dt * 2);
      ai.yaw += Math.sin(ai.scan * 0.6) * 0.75 * dt; ai.yr = 0; a.head.rotation.set(ai.pitch, ai.yaw, 0, "YXZ"); return;
    }
    this._lead(a.pos, t, 140, _aim).sub(a.pos);
    const want = Math.atan2(-_aim.x, -_aim.z), wp = Math.atan2(_aim.y, Math.hypot(_aim.x, _aim.z));
    let dy = want - ai.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    ai.yaw = easeTurn(ai, "yr", ai.yaw, want, 2.6, dt, 14);
    ai.pitch = easeTurn(ai, "pr", ai.pitch, wp, 2, dt, 14);
    a.head.rotation.set(ai.pitch, ai.yaw, 0, "YXZ");
    if (Math.abs(dy) < 0.12 && ai.cool <= 0) {
      if (ai.burst <= 0) ai.burst = 3;
      ai.burst--; ai.rec = 1; ai.cool = ai.burst > 0 ? 0.13 : 1.5 - ai.skill * 0.5;
      _aim.normalize();
      const spread = 0.015 + (1 - this.diff.aim) * 0.07;
      _aim.x += (Math.random() - 0.5) * spread; _aim.y += (Math.random() - 0.5) * spread; _aim.z += (Math.random() - 0.5) * spread;
      _aim.normalize();
      _b.copy(a.pos).addScaledVector(_aim, 2.6);
      this.fireLaser(a, _b, _aim, 7, a.team === 0 ? 0x66b8ff : 0xffa040, 86);
      this.fx.muzzle(_b, _aim, a.team === 0 ? 0x66b8ff : 0xffa040, 2.2);
      this.snd.playAt("elaser", a.pos, this.s.camera, 0.6);
    }
  }

  // 점수판 행: 드론(플레이어·AI)만
  board() {
    return this.actors.filter((a) => a.kind === "player" || (a.kind === "bot" && a.respawns) || (a.remote && (a.isPilot || a.isBot))).sort((a, b) => b.score - a.score);
  }

  dispose() {
    try { this.snd.lowHp(0); const mus = this.s.game.music; if (mus && mus.setIntensity) mus.setIntensity(0); if (mus && mus.setBoss) mus.setBoss(false); } catch (_) { /* 소리 끄기 실패는 무시 */ }
    const sc = this.w.scene;
    if (this.skill) this.skill.dispose();
    if (this._snipeM) { for (const m of this._snipeM) sc.remove(m); this._snipeGeo.dispose(); for (const m of this._snipeMat) m.dispose(); }
    this.glow.dispose(); this.trails.dispose();
    this.units.dispose();
    for (const a of this.actors) if (a.model && a.kind !== "player") { sc.remove(a.model); if (a.model.userData.dispose) a.model.userData.dispose(); }
    for (const m of this.missiles) { sc.remove(m.mesh); m.mesh.userData.glow.material.dispose(); }
    for (const p of this.pickups) { sc.remove(p.g); p.mat.dispose(); p.beamMat.dispose(); }
    this.missileGeo.dispose(); this.mGlowGeo.dispose(); this.missileMat.dispose(); this.pickGeo.dispose(); this.ringGeo.dispose(); this.beamGeo.dispose(); this.haloGeo.dispose();
    this.s.player.body.boost = this.s.player.body.agi = 1;
  }
}
