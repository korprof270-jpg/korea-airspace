// 구역 임무의 순서: (길목 열기) → 전원 끊기 → 본 임무 → 마무리. 마무리에서 얻은 것이 다음 장소로 가는 이유가 된다
//  마무리 세 가지: pick 물건 챙기기(곁을 지나가면 집는다 — 머물 필요 없음) · pass 신호기 켜기·사진 찍기(차례로 지나간다) · jam 무전기 부수기(늦으면 증원)
//  진영 작전(캠페인)에서만. 여럿이 함께하는 판은 마무리 없이 바로 다음으로 (방장·손님 진행이 어긋나지 않게)
import * as THREE from "../../vendor/three.module.min.js";
import { shieldSkin } from "../shieldskin.js";   // 장갑에 붙는 보호판
import { glowMat, modelKit, paint } from "../unitskin.js";

const V3 = THREE.Vector3, HP = Math.PI / 2, GRAB = 17, LIMIT = 80, JAM = 40;
// [종류, 화면 글자, 물건 이름, 개수, 시작할 때 한 말, 끝났을 때 한 말({n} = 다음 구역)] — 말은 [존댓말, 반말]
const T = {
  destroy: ["pick", "작전 지도 챙기기", "작전 지도", 1, ["저기 떨어진 거, 놈들 지도 아니에요?", "저거 놈들 지도 아냐? 주워 와!"], ["지도에 동그라미가 있어요. {n}!", "지도에 동그라미 쳐 놨네. {n}!"]],
  chain: ["jam", "비상 무전기 끊기", "비상 무전기", 2, ["무전기 켰어요! 친구들 부르기 전에요!", "무전 치기 시작했어! 빨리 부숴!"], ["조용해졌어요. {n}, 아직 몰라요.", "이제 조용하네. {n} 쪽은 아직 몰라."]],
  infil: ["pick", "통신 기록 챙기기", "통신 기록", 1, ["기록 상자가 남았어요. 스치듯 집어요.", "기록 상자 남았다. 슥 집어 와!"], ["기록에 {n} 얘기뿐이에요.", "기록이 온통 {n} 얘기네."]],
  fight: ["pick", "출입 카드 챙기기", "출입 카드", 1, ["대장이 카드를 흘렸어요. 주워요!", "대장이 카드 흘렸다. 주워!"], ["이 카드, {n} 문 여는 거예요!", "이거 {n} 문 여는 카드야!"]],
  seize: ["pass", "아군 신호기 켜기", "신호기", 2, ["신호기만 켜면 우리 편이 와요.", "신호기 켜 줘. 그래야 우리 편이 와."], ["여긴 우리 편이 맡는대요. {n} 가요!", "여긴 맡기고 {n} 가자!"]],
  hold: ["pass", "아군 신호기 켜기", "신호기", 2, ["신호기 켜고 여긴 넘겨주면 돼요.", "신호기 켜. 여긴 넘겨주고 가자."], ["교대했어요! 다음은 {n}이에요.", "교대 끝! 다음은 {n}."]],
  train: ["pick", "화물 목록 챙기기", "화물 목록", 1, ["화물칸에서 종이가 날려요. 잡아요!", "화물칸에서 종이 날린다. 잡아!"], ["받는 곳이 {n}이래요.", "받는 데가 {n}이라는데?"]],
  recon: ["pass", "현장 사진 찍기", "촬영 지점", 3, ["증거 사진 찍고 가요. 지나가면서요!", "사진 몇 장만 찍고 가자."], ["사진 잘 나왔어요. {n}도 찍혔네요.", "사진 구석에 {n}도 찍혔어."]],
  rescue: ["pass", "구조선 부르기", "구조 신호기", 2, ["구조선 불러요. 신호기만 켜 주세요.", "구조선 부르게 신호기 켜 줘."], ["풀려난 분이 {n}에 더 있대요.", "풀려난 애가 {n}에 더 있대."]],
  escort: ["pass", "하차장 불 켜기", "하차장 불", 2, ["어두워서 못 내린대요. 불 좀 켜 줘요.", "어두워서 못 내린대. 불 켜 줘."], ["다 내렸어요. 이제 {n}으로 가요.", "다 내렸다. {n}으로 가자."]],
  intercept: ["pick", "비행 기록 챙기기", "비행 기록", 1, ["떨어진 수송기에 기록이 있을 거예요.", "떨어진 데 가 봐. 기록 있을걸."], ["전부 {n}에서 떴어요!", "죄다 {n}에서 떴네!"]],
  chase: ["pick", "두목 단말 챙기기", "두목 단말", 1, ["단말을 떨어뜨렸어요! 켜져 있어요!", "단말 떨궜다! 아직 켜져 있어!"], ["마지막 통화가 {n}이에요.", "마지막으로 {n}에 전화했네."]],
  breach: ["jam", "경보기 끄기", "경보기", 2, ["경보기 울려요! 다 몰려오겠어요!", "경보 울린다! 저것부터 꺼!"], ["껐어요! 안 들켰을 때 {n} 가요.", "껐다! 안 들켰을 때 {n} 가자."]],
};
const MAIN = { infil: "데이터 노드 부수기", fight: "지키는 부대 잡기", seize: "몰려오는 적 막기", chain: "번호대로 터뜨리기", train: "열차 세우기", recon: "표적 찍기", rescue: "잡힌 사람 풀어 주기", escort: "수송대 지키기", intercept: "수송기 떨어뜨리기", chase: "두목 쫓기", breach: "방화문 뚫기", collapse: "무너지기 전에 나가기" };
export const taskOf = (type) => T[type] || null;

function propModel(kind, name) {
  const g = new THREE.Group(), K = modelKit(1), body = paint(0x4a5a4c), dark = paint(0x23282e), steel = paint(0x8a929c), lit = glowMat(kind === "jam" ? 0xff5a3a : 0x7dffb0, 1.5);
  if (kind === "pick") {   // 손잡이 달린 단단한 가방 + 세워 둔 안테나
    K.B(g, 4.4, 2.6, 1.7, body, 0, 1.5, 0); for (const x of [-1.6, 1.6]) K.B(g, 0.5, 2.8, 1.9, dark, x, 1.5, 0); K.B(g, 1.6, 0.35, 0.4, steel, 0, 3.1, 0); K.B(g, 2.2, 0.3, 1.8, lit, 0, 1.9, 0); K.R(g, [1.6, 2.6, 0], [2.3, 6.4, 0], 0.08, steel);
  } else if (kind === "pass") {   // 세 발 받침 + 등
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; K.R(g, [Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9], [0, 4.4, 0], 0.16, steel); } K.C(g, 0.8, 0.9, 1.4, dark, 0, 4.8, 0); const L = K.C(g, 0.7, 0.7, 1, lit, 0, 6, 0); L.userData.keep = true; g.userData.lamp = L; K.C(g, 1, 0.8, 0.35, dark, 0, 6.7, 0);
  } else {   // 무전 상자 + 접시 안테나
    K.B(g, 3, 3.4, 2.4, body, 0, 1.7, 0); K.B(g, 2.2, 1, 0.2, lit, 0, 2.2, -1.25); K.R(g, [0, 3.4, 0], [0, 9, 0], 0.18, steel); const d = K.C(g, 1.9, 0.5, 0.8, steel, 0, 7.4, -0.7, -HP, 0, 0, 14); d.userData.keep = true; for (const y of [5, 6.2]) K.B(g, 2.4, 0.12, 0.12, dark, 0, y, 0);
  }
  g.name = name; return g;
}

export function installSteps(P) {
  const clear0 = P._cleared, go0 = P._go, obj0 = P.missionObjective, txt0 = P._objText, setup0 = P._setupDev, tick0 = P._devTick, dobj0 = P._devObjective, dhud0 = P._devHud, disp0 = P.dispose, hud0 = P.hud;
  Object.assign(P, {
    get_solo() { return !(this.co && this.ng && this.ng.online); },
    _go(...a) { this._taskOff(); this.stepI = -1; this.taskFin = false; return go0.apply(this, a); },
    dispose() { this._taskOff(); return disp0.call(this); },

    // ── 전원 끊기: 파괴·연쇄 임무의 표적은 전원 장치 두 개가 보호막으로 덮고 있다 (실내는 지키는 무리가 그 몫을 한다) ──
    _setupDev(k) {
      setup0.call(this, k);
      const mx = this.mx; if (!mx || !this.camp || this.tight || (mx.k !== "destroy" && mx.k !== "chain") || !mx.parts) return;
      const w = this.s.world, C = this.target, hp = Math.round(110 * this.lvl);
      mx.pw = [-1, 1].map((s, i) => {
        const [x, z] = this._dryNear(C.x + this.axis.z * 30 * s - this.axis.x * 12, C.z - this.axis.x * 30 * s - this.axis.z * 12), y = w.h(x, z), g = new THREE.Group(), K = modelKit(1.5), body = paint(0x3f5a86), dark = paint(0x23282e), steel = paint(0x8a929c);
        K.B(g, 5, 0.6, 3.6, dark, 0, 0.3, 0); K.B(g, 4.2, 2.4, 2.6, body, 0, 1.8, 0); for (const u of [-1.3, 0, 1.3]) { K.C(g, 0.42, 0.42, 1.8, steel, u, 3.8, 0); K.C(g, 0.56, 0.56, 0.3, glowMat(0x6ac0ff, 1.5), u, 4.8, 0); } K.V(g, 2.6, 1.4, 5, dark, steel, 0, 1.8, -1.34);
        g.position.set(x, y, z); g.rotation.y = i * 1.3; w.scene.add(g); this.gfx.push(g);
        const a = this.combat.addProp(g, { name: "전원 장치", team: 1, radius: 4.4, hp, maxHp: hp }); a.pos.set(x, y + 3, z); a.power = true; return a;
      });
      this._push(mx.pw); mx.tmax += 45;
      for (const a of mx.parts) {
        a.shM = shieldSkin(a, { hp: a.maxHp * 0.8, brk: () => { a.shielded = a.invulnerable = false; } }); a.shielded = a.invulnerable = true; a.pack = mx.pw; a.shT = 0;
        const b0 = a.onBlocked; a.onBlocked = (...q) => { if (!a.shielded) return b0 && b0(...q); const t = this.s.time; if (t < (mx.blkT || 0)) return; mx.blkT = t + 2.5; this.s.hud.toast("전원 장치를 부수면 실드가 한 번에 꺼진다", "#9fd8ff", 1.4, 22); };
      }
    },
    _pwLeft() { const L = this.mx && this.mx.pw; return L ? L.filter((a) => a.alive).length : 0; },
    _devTick(dt) {
      const mx = this.mx;
      if (mx && mx.pw && !mx.done && !mx.pwOff && (!this._pwLeft() || mx.fb || mx.t > mx.tmax)) {
        mx.pwOff = true; for (const a of mx.parts) { a.shielded = a.invulnerable = false; if (a.shM) a.shM.visible = false; }
        this.combat.fx.ring(this.target, 0x5ab4ff, 24, 0.8); this.s.game.sound.play("lap");
      }
      return tick0.call(this, dt);
    },
    _devObjective(o) {
      const mx = this.mx;
      if (mx.pw && !mx.pwOff) { let b = null, bd = 1e9; for (const a of mx.pw) if (a.alive) { const d = a.pos.distanceTo(this.me.pos); if (d < bd) { bd = d; b = a; } } if (b) { o.pos = b.pos; o.label = b.name; o.color = "#7ac0ff"; return o; } }
      return dobj0.call(this, o);
    },
    _devHud() { const mx = this.mx; if (mx && mx.pw && !mx.pwOff && !mx.done) { const n = mx.pw.length, l = this._pwLeft(); return { sub: `전원 장치 ${n - l}/${n}`, bar: (n - l) / n, hint: "" }; } return dhud0.call(this); },

    // ── 마무리 ──
    _wantTask() { return !!(this.auth && this.camp && this.st && this.phase === "fight" && !this.taskFin && !this.st.last && !this.st.surfA && this.get_solo() && T[this.st.type]); },
    _cleared() {
      if (this.phase !== "fight") return;
      if (this.task) return;
      if (this._wantTask() && this._taskBegin()) return;
      return clear0.call(this);
    },
    _taskBegin() {
      const D = T[this.st.type], [kind, label, name, n, say] = D, w = this.s.world, C = this.target, items = [], used = [];
      for (let i = 0; i < n; i++) {
        let p = null;
        for (let q = 0; q < 40 && !p; q++) {   // 구역 가운데 둘레의 열린 자리 (물 위·지붕 밑은 피한다)
          const a = Math.atan2(this.axis.z, this.axis.x) + (i - (n - 1) / 2) * 1.5 + (n > 1 ? 0 : 0.6) + ((q % 8) * Math.PI) / 4, r = (n > 1 ? 30 : 36) + (q >> 3) * 7, x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r, y = w.h(x, z);
          if (Math.abs(x) > w.size - 30 || Math.abs(z) > w.size - 30 || (w.waterY !== undefined && y <= w.waterY + 0.6) || (w.def.land && !w.def.land(x, z)) || used.some((u) => Math.hypot(u.x - x, u.z - z) < 14)) continue;
          if (w.col.blocked(new V3(x, y + 5, z), 3.4) || w.col.blocked(new V3(x, y + 11, z), this.tight ? 1 : 3)) continue;
          p = new V3(x, y, z);
        }
        if (!p) continue;
        used.push(p); const g = propModel(kind, name); g.position.copy(p); g.scale.setScalar(this.tight ? 0.8 : 1.35); g.rotation.y = i * 2.1; w.scene.add(g);
        const it = { p: p.clone().setY(p.y + 4), g, on: true };
        if (kind === "jam") { const hp = Math.round(120 * this.lvl), a = this.combat.addProp(g, { name, team: 1, radius: 4.5, hp, maxHp: hp }); a.pos.copy(it.p); it.a = a; }
        items.push(it);
      }
      if (!items.length) return false;
      this.task = { D, kind, label, name, items, n: items.length, t: 0 };
      this._line(say, 0.1); this.s.game.sound.play("radio", 0.5); return true;
    },
    _line(pair, _d, name) { if (this.comms) this.comms.push("o|" + pair[this.camp.id === "ail" ? 1 : 0], { front: true, ttl: 12, n: name }); },
    _taskTick(dt) {
      const K = this.task, me = this.me; K.t += dt;
      const next = K.items.find((x) => x.on);
      for (const it of K.items) {
        if (!it.on) continue;
        if (it.a) { if (!it.a.alive) this._taskHit(it); continue; }
        if (K.kind === "pick") it.g.rotation.y += dt * 0.6;
        if (me.alive && Math.hypot(me.pos.x - it.p.x, me.pos.z - it.p.z) < GRAB * (this.tight ? 0.55 : 1) && Math.abs(me.pos.y - it.p.y) < 24) this._taskHit(it);
      }
      if (K.kind === "jam" && next && !K.late && K.t > JAM) { K.late = true; this.s.hud.toast("적이 지원을 불렀다", "#ff8a3a", 1.8, 22); this._reinforce(); }
      if (!K.items.some((x) => x.on) || K.t > LIMIT) this._taskDone();
    },
    _taskHit(it) {
      const K = this.task, k = K.n - K.items.filter((x) => x.on).length + 1; it.on = false;
      this.combat.fx.ring(it.p, K.kind === "jam" ? 0xff8a4a : 0x7dffb0, 14, 0.7); this.s.game.sound.play("lap"); if (K.kind !== "jam") { it.g.visible = K.kind === "pass"; this._give(40, K.name); }
      if (k < K.n) this.s.hud.toast(`${K.name} ${k}/${K.n}`, "#7dffb0", 1.2, 20);
    },
    _taskDone() {
      const K = this.task, D = K.D; this._taskOff(); this.taskFin = true;
      if (this.comms) this.comms.skipOrder = true;
      clear0.call(this);
      if (this.comms) this.comms.skipOrder = false;
      if (this.phase === "rest" && this.st) this._line(D[5], 0.2, this.st.last ? "적 본진" : this.st.name);
    },
    _taskOff() {
      const K = this.task; if (!K) return; this.task = null;
      for (const it of K.items) { if (it.a && it.a.alive) this.combat.removeActor(it.a); if (it.g.parent) it.g.parent.remove(it.g); }
    },
    missionObjective(o) {
      const K = this.task;
      if (K && this.phase === "fight") { let b = null, bd = 1e9; for (const it of K.items) if (it.on) { const d = it.p.distanceTo(this.me.pos); if (d < bd) { bd = d; b = it; } } if (b) { o.pos = b.p; o.label = K.name; o.dist = Math.round(bd); o.color = "#7dffb0"; return o; } }
      return obj0.call(this, o);
    },
    _objText() { const K = this.task; if (K && this.phase === "fight") return `${K.label}${K.n > 1 ? ` ${K.items.filter((x) => !x.on).length}/${K.n}` : ""}`; return txt0.call(this); },

    // 사각 표적으로 늘 보여 줄 것 (combathud.js): A 에는 액터, P 에는 액터가 아닌 자리(신호기·챙길 물건·지킬 장치)
    keyTargets(A, P) {
      if (this.state !== "run" || this.cut || this.out) return;
      const K = this.task, mx = this.mx, B = this.bar, G = "#7dffb0";
      for (const a of this.list) if (a.alive && (a.isStageBoss || a.isMidBoss || a.stBoss) && !(a.core && this.sgPh < 3)) A.push(a);
      for (const b of this.brains) for (const g of b.gens) if (g.alive) A.push(g);
      if (B && !B.open) for (const a of B.objs) if (a.alive) A.push(a);
      if (this.phase !== "fight") return;
      if (K) { for (const it of K.items) if (it.on) { if (it.a) A.push(it.a); else P.push(it.kp || (it.kp = { pos: it.p, r: 5, name: K.name, col: G })); } return; }
      if (this.st.type === "infil") for (const a of this.list) if (a.alive && a.node) A.push(a);
      if (this.st.type === "siege" && this.wave === 1) for (const a of this.list) if (a.alive && (this.sgPh === 1 ? a.bat : this.sgPh === 2 && a.gen)) A.push(a);
      if (!mx || mx.done) return;
      if (mx.def) { if (mx.k === "hold") for (const q of mx.pts) P.push(q.kp || (q.kp = { pos: q, r: 4, name: (this.st.dev || {}).n || "지킬 장치", col: "#7fd4ff" })); return; }
      const L = mx.pw && !mx.pwOff ? mx.pw : mx.k === "chain" ? [mx.parts.find((x) => x.alive)] : (mx.parts || []);
      for (const a of L) if (a && a.alive) A.push(a);
      if (mx.xk) {   // 실내 임무(문·코어·열차 등): 지금 목표 자리
        if (mx.core && mx.core.alive && !mx.core.invulnerable) A.push(mx.core);
        const o = this._koO || (this._koO = {}); o.pos = null; o.label = ""; const r = this._devObjective(o);
        if (r && r.pos && !A.some((a) => a.pos.distanceToSquared(r.pos) < 9) && !this.list.some((a) => a.alive && a.pos === r.pos)) { const q = this._koP || (this._koP = { r: 4 }); q.pos = r.pos; q.name = r.label; q.col = r.color || G; P.push(q); }
      }
    },

    // ── 이번 구역에서 할 일 목록 (왼쪽, 짧은 줄 두세 개) ──
    _stepList() {
      const st = this.st, mx = this.mx, L = [], d = st.dev || {}, rest = this.phase === "rest";
      if (st.type === "siege") { const p = rest ? 0 : this.wave === 1 ? this.sgPh : 4; ["방공 포대 부수기", "실드 발전기 부수기", "요새 핵심 부수기"].forEach((t, i) => L.push([t, p > i + 1])); if (st.waves.length > 1) L.push(["튀어나온 대장 잡기", false]); return L; }
      if (st.type === "final") { L.push(["성문 앞 부대 잡기", !rest && this.wave >= st.waves.length]); L.push(["대장 잡기", !!this.bossDead]); return L; }
      if (this.bar) this.barSeen = this.si;
      if (this.barSeen === this.si) L.push(["길목 열기", !(rest && this.gateGoal())]);
      if (mx && mx.pw) L.push(["전원 끊기", !!mx.pwOff]);
      L.push([st.type === "destroy" ? `${d.n || "약점"} 부수기` : st.type === "hold" ? `${d.n || "장치"} 지키기` : MAIN[st.type] || "교전", !!this.task]);
      if (T[st.type] && this.camp && !st.surfA && this.get_solo()) L.push([T[st.type][1], false]);
      return L;
    },
    hud(h) {
      hud0.call(this, h);
      if (!this.camp || this.cut || !this.st || this.out || this.state !== "run" || h.lvl === "off") return;
      const L = this._stepList(), u = h.u, x = h.L.l + 6 * u, i = L.findIndex((q) => !q[1]); if (!L.length) return;
      let y = h.L.t + 52 * u; if (h.L.touch) y = Math.max(y, (h.safe ? h.safe.t : 0) + 92); y += Math.max(10.5, Math.min(15, 18 * u)) * 3.9 + 30;   // 통신 칸 바로 아래
      if (this.stepI !== i && i >= 0) { if (this.stepI >= 0 && i > this.stepI) this.s.hud.toast(`${L[i][0]}`, "#9fe8c8", 1.8, 24); this.stepI = i; }
      L.forEach(([t, ok], k) => h.text(`${ok ? "✓" : k + 1}  ${t}`, x, y + k * 19 * u, { size: k === i ? 13.5 : 12, base: "middle", bold: k === i, color: ok ? "#6fae92" : k === i ? "#ffffff" : "#93a0b2" }));
    },
  });
}
