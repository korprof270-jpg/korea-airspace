// 돌파 작전 · 장치 전용 임무 (strikezones.js 의 dev 로 구역 고유 구조물에 붙는다). StrikeMode 에 메서드로 얹는다 (installMissions)
//  · 파괴 destroy: 구조물의 약점(빛나는 표적) 여러 곳을 부순다. 둘레를 포탑·적이 지키고 계속 증원이 온다
//  · 연쇄 폭파 chain: 번호가 매겨진 표적(탱크·변압기 등)을 순서대로. 지금 차례만 맞는다. 하나를 터뜨리면 다음까지 제한 시간,
//    놓치면 연쇄가 끊겨 적 증원(보너스 없음). 끊기지 않고 끝내면 보너스
//  · 장치 사수 hold: 장치가 스스로 가동되는 동안 몰려오는 적을 막는다 — 방어 임무(아래). 원 안에 머물 필요 없음
//  · 화물 운반 carry: 크레인 갈고리 등에 걸린 화물에 닿으면 매달고 날아 초록 원(내려놓을 곳)까지. 크게 맞으면 떨어뜨린다
//  · 방어 임무 (장치 사수 hold · 거점 방어 seize, strike.js 의 seize 도 여기로): 정해진 시간을 버티거나 처치 점수가 목표에 닿으면
//    — 먼저 되는 쪽으로 — 확보. 시간 = 55 + 7×작전(62~90초) · 점수 = (12 + 4×작전) × (1 + 0.5×(인원-1)), 점수로 먼저 끝내면 +100ⓟ
//    점수: 잡몹·자폭기 1 · 에이스·전투기 2 · 전차·로봇·포탑 2 (중전차·거신·함선 3) · 강습선 3 · 중간 보스 5 · 보스 8 (자폭은 빼고, 윙맨·팀원 격추 포함)
//    너그러운 구역 규칙: 모두가 방어 구역(구역 반경 1.5배, 최소 50m) 밖에 6초 넘게 있으면 시간만 멈춘다 (격추돼 재출격 중이면 안으로 친다)
//    증원: 작전이 오를수록 자주(11-작전 초, 최소 6초)·많이(인원마다 +35%), 구역 둘레 사방에서 나와 구역으로 몰려온다. 4번째 증원은 중간 보스(거점 방어 · 작전 3+ 장치 사수)
//  방어 임무 말고는 제한 시간(tmax)이 지나면 사령부 지원(폭격·원격 가동·수송 헬기)으로 끝난다 — 표적에 닿지 못해도 멈추지 않게 (보너스 없음)
//  협동: 표적은 this.list 에 넣어 기존 격추 동기화(kl·bd)를 그대로 쓰고, 가동 게이지·운반 수는 방장이 pg.mx 로 알린다
import * as THREE from "../../vendor/three.module.min.js";

const V3 = THREE.Vector3;
export const DEV_KINDS = ["destroy", "chain", "hold", "carry"];
export const MT_DEV = {
  destroy: { name: "파괴", icon: "💥", css: "#ff5a6a", col: 0xff5a6a, desc: "구조물의 약점을 모두 부숴라" },
  chain: { name: "연쇄 폭파", icon: "⛓", css: "#ffa63a", col: 0xffa63a, desc: "표적을 번호 순서대로, 제한 시간 안에 연달아" },
  hold: { name: "장치 사수", icon: "⚙", css: "#5affc8", col: 0x5affc8, desc: "장치가 가동되는 동안 버티거나, 적을 처치해 점수를 채워라" },
  carry: { name: "화물 운반", icon: "📦", css: "#5ac8ff", col: 0x5ac8ff, desc: "화물을 매달고 초록 원까지 날라라" },
};
const PICK_R = 7, DROP_R = 12;            // 화물 집기 · 내려놓기 반경
const TMAX = { destroy: 210, chain: 230, carry: 260 };
// 방어 임무: 시간(t0 + tOp×작전) · 점수(s0 + sOp×작전) · 구역을 비워도 되는 초 · 점수 조기 달성 보너스 ⓟ
const DEF = { t0: 55, tOp: 7, s0: 12, sOp: 4, away: 6, bonus: 100, score: "#ff7a5a" };
const SEIZE_COL = { css: "#ffd24a", col: 0xffd24a };

const glowMat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.8), transparent: o < 1, opacity: o, depthWrite: o >= 1, fog: false });

export function installMissions(P) {
  Object.assign(P, {
    // 장치 점: [x,y,z] 는 절대 높이, [x,y,z,1] 은 땅에서 잰 높이
    _devP(q) { const w = this.s.world; return new V3(q[0], q[3] ? w.h(q[0], q[2]) + q[1] : q[1], q[2]); },
    _devPts() { if (this.mx && this.mx.pts) return this.mx.pts; const d = this.st.dev; return d && d.pts ? d.pts.map((q) => this._devP(q)) : []; },
    _cnt(n) { return Math.max(1, Math.round(n * this.op.cnt)); },

    // 약점·연쇄 표적: 빛나는 결정 + 둘레 고리. 맞힐 수 있는 적(팀 1) 소품
    _wpActor(p, name, hp, col) {
      const c = this.combat, g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 0), glowMat(col)); g.add(core);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.22, 6, 28), glowMat(col, 0.8)); ring.rotation.x = Math.PI / 2; g.add(ring);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3, 0.16, 6, 28), glowMat(col, 0.6)); g.add(ring2);
      g.position.copy(p); this.s.world.scene.add(g); this.gfx.push(g);
      const a = c.addProp(g, { name, team: 1, radius: 2.7, hp, maxHp: hp });
      a.pos.copy(p); a.wp = true; a.core = core; a.ring = ring; a.ring2 = ring2; a.col = col;
      return a;
    },
    // 제어점·내려놓을 곳: 반투명 공(또는 원통) + 고리
    _orb(p, col, r = 10) {
      const w = this.s.world, g = new THREE.Group();
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 14), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.3, 6, 40), glowMat(col, 0.85)); ring.rotation.x = Math.PI / 2;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.4), glowMat(col));
      g.add(s, ring, core); g.position.copy(p); w.scene.add(g); this.gfx.push(g);
      g.userData.s = s; g.userData.ring = ring;
      return g;
    },
    _setCol(g, col) { g.traverse((o) => { if (o.material && o.material.color) o.material.color.set(new THREE.Color(col).multiplyScalar(o.material.transparent && o.material.opacity < 0.3 ? 1 : 1.8)); }); },

    _setupDev(k) {
      if (k === "hold") return this._setupDef(k);
      const c = this.combat, C = this.target, lvl = this.lvl, d = this.st.dev || {}, pts = this._devPts(), M = MT_DEV[k];
      const mx = (this.mx = { k, pts, t: 0, tmax: (d.tmax || TMAX[k]) + Math.round((this.op.k || this.op.n) * 10), fb: false, n: pts.length, i: 0, broke: 0, drops: 0, dl: 0, dlMine: 0, done: false, rfT: 9 });
      this.rfN = 0; this.cp = 0;
      if (k === "destroy" || k === "chain") {
        const hp = Math.round((k === "chain" ? 150 : 230) * lvl);
        mx.parts = pts.map((p, i) => { const a = this._wpActor(p, `${d.n || "약점"}${pts.length > 1 ? ` ${i + 1}` : ""}`, hp, M.col); a.wi = i; return a; });
        this._push(mx.parts);
        // 지키는 포탑(장치 발치) + 적 무리
        const tn = k === "destroy" ? 2 : 1;
        for (let i = 0; i < tn; i++) { const p = pts[i % pts.length]; const t = c.spawnTurret(p.x + (i ? -14 : 14), p.z + (i ? 10 : -10), 1, { name: "방어 포탑", hp: Math.round(140 * lvl), range: 80 }); this._push([t]); }
        this._push(this._group(["robot", 1, "drone", this._cnt(3)], C, 0, 45));
        mx.gap = d.gap || 30; mx.left = 0; mx.cur = 0;
      } else if (k === "carry") {
        const pick = d.pick ? this._devP(d.pick) : pts[0] || C.clone().setY(C.y + 10);
        let drop = d.drop ? this._devP(d.drop) : pts[1];
        if (!drop) { const v = this.home.clone().sub(C).setY(0).normalize(); drop = this._gs(C.x + v.x * 90, C.z + v.z * 90, 20, 8).clone(); drop.y += 3; }
        mx.pick = pick; mx.drop = drop; mx.n = (this.op.t || this.op.n) >= 3 ? 2 : 1;
        const w = this.s.world, g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.8), new THREE.MeshLambertMaterial({ color: 0xe0782a, emissive: 0x3a1a04 })); g.add(box);
        const band = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.35, 3.9), glowMat(M.col)); g.add(band);
        g.position.copy(pick); w.scene.add(g); this.gfx.push(g);
        const lg = new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xcfe8ff }));
        line.frustumCulled = false; line.visible = false; w.scene.add(line); this.gfx.push(line);
        mx.cargo = { g, line, st: "hook", pos: pick.clone(), hp0: 0, dmg: 0, cd: 0 };
        mx.hookM = this._orb(pick, M.col, PICK_R);
        mx.dropM = this._orb(drop, 0x5aff7a, DROP_R);
        this._pillar(drop, 0x5aff7a, false);
        this._push(this._group(["drone", this._cnt(2)], C, 0, 40));
        mx.rfT = 10;
      }
    },

    // 매 프레임 (fight 단계)
    _devTick(dt) {
      const mx = this.mx, me = this.me, t = this.s.time;
      if (!mx || mx.done) return;
      if (mx.def) return this._defTick(dt);
      mx.t += dt;
      const late = mx.t > mx.tmax;
      if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = mx.k === "carry" ? 13 : 15; this._reinforce(); }
      if (mx.k === "destroy" || mx.k === "chain") {
        for (const a of mx.parts) if (a.alive) { a.core.rotation.y += dt * 1.4; a.ring.rotation.z += dt * 0.8; a.ring2.rotation.y += dt * 0.6; }
        const alive = mx.parts.filter((a) => a.alive);
        if (mx.k === "chain") {
          const cur = alive.length ? alive[0].wi : mx.n;
          if (cur !== mx.cur) {   // 하나가 터졌다 → 다음 표적까지 제한 시간
            if (cur < mx.n) { mx.left = mx.gap; this.s.hud.toast(`연쇄 ${cur}/${mx.n} — ${mx.gap}초 안에 ${cur + 1}번!`, MT_DEV.chain.css, 1.6, 22); }
            mx.cur = cur;
          }
          for (const a of mx.parts) if (a.alive) {
            const on = a.wi === cur; a.invulnerable = !on;
            a.ring.visible = on; a.core.scale.setScalar(on ? 1 + 0.12 * Math.sin(t * 5) : 0.7);
          }
          if (cur > 0 && cur < mx.n && mx.left > 0 && (mx.left -= dt) <= 0) {
            mx.broke++; mx.left = mx.gap;
            this.s.hud.toast("연쇄가 끊겼다 — 적 증원! 계속 터뜨려라", "#ff8a3a", 1.8, 22); this.s.game.sound.play("warn");
            if (this.auth) this._reinforce();
          }
        }
        if (late && !mx.fb && this.auth && alive.length) { mx.fb = true; this._say([mx.k === "chain" ? "시간이 없다. 지원 폭격으로 남은 표적을 날린다." : "지원 폭격 투하. 남은 약점을 정리한다."]); for (const a of alive) { a.invulnerable = false; this.combat.kill(a, null); } }
        if (this.auth && !alive.length) this._devDone();
        return;
      }
      if (mx.k === "carry") {
        const cg = mx.cargo, w = this.s.world;
        mx.hookM.visible = cg.st === "hook"; mx.hookM.userData.ring.rotation.z += dt;
        mx.dropM.userData.ring.rotation.z -= dt * 0.8;
        if (cg.st !== "held") {
          cg.g.rotation.y += dt * 0.5;
          if (cg.cd > 0) cg.cd -= dt;
          else if (me.alive && !this.out && me.pos.distanceTo(cg.pos) < PICK_R && mx.dl < mx.n) {
            cg.st = "held"; cg.dmg = 0; cg.hp0 = me.hp; cg.line.visible = true;
            this.s.hud.toast("화물 연결 — 초록 원으로 날라라 (크게 맞으면 떨어뜨린다)", MT_DEV.carry.css, 2, 22); this.s.game.sound.play("pickup");
          }
        } else {
          if (me.hp < cg.hp0) cg.dmg += cg.hp0 - me.hp;
          cg.hp0 = me.hp;
          if (!me.alive || this.out || cg.dmg > me.maxHp * 0.4) {
            cg.st = "ground"; mx.drops++; cg.line.visible = false;
            // 조금 아래로 떨어져 그 자리에 뜬다(구조물 속이면 매달려 있던 자리 그대로). 바로 다시 매달리지 않게 잠깐 쉰다
            const fall = cg.pos.clone(); fall.y = Math.max(w.h(fall.x, fall.z) + 1.4, fall.y - 6);
            if (!w.col.blocked(fall, 1.5)) cg.pos.copy(fall);
            cg.g.position.copy(cg.pos); cg.cd = 1.2;
            this.s.hud.toast("화물을 떨어뜨렸다! 다시 집어라", "#ff8a3a", 1.8, 22); this.s.game.sound.play("warn");
          } else {
            cg.pos.lerp(_tmp.copy(me.pos).add(_down), Math.min(1, dt * 8));
            cg.g.position.copy(cg.pos); cg.g.rotation.y = Math.atan2(me.vel.x, me.vel.z);
            const a = cg.line.geometry.attributes.position; a.setXYZ(0, me.pos.x, me.pos.y - 0.5, me.pos.z); a.setXYZ(1, cg.pos.x, cg.pos.y + 1.1, cg.pos.z); a.needsUpdate = true;
            const D = mx.drop;
            if (Math.hypot(cg.pos.x - D.x, cg.pos.z - D.z) < DROP_R && cg.pos.y - D.y < 30) {
              this.s.game.sound.play("lap"); this.combat.fx.ring(D, 0x5aff7a, 16, 0.7);
              mx.dlMine++;
              if (this.auth) mx.dl++; else this.ng.setField("dl", [this.si, mx.dlMine]);
              this._give(60, "화물 전달");
              cg.line.visible = false;
              this._carryReset();
            }
          }
        }
        if (this.auth && this.co && this.ng.online) {   // 방장: 팀원이 전달한 수를 더한다
          let s = mx.dlMine;
          for (const q of this.ng.players()) { if (q.me) continue; const f = this.ng.field(q.id, "dl"); if (Array.isArray(f) && f[0] === this.si) s += Math.max(0, Math.min(4, f[1] | 0)); }
          mx.dl = Math.max(mx.dl, s);
        }
        if (late && !mx.fb && this.auth && mx.dl < mx.n) { mx.fb = true; mx.dl = mx.n; this._say(["수송 헬기가 남은 화물을 회수한다. 구역을 비워라."]); }
        if (this.auth && mx.dl >= mx.n) this._devDone();
      }
    },
    _carryReset() {
      const mx = this.mx, cg = mx.cargo;
      cg.st = "hook"; cg.pos.copy(mx.pick); cg.g.position.copy(mx.pick); cg.g.visible = mx.dl < mx.n; cg.line.visible = false;
      if (mx.dl < mx.n) this.s.hud.toast(`화물 ${mx.dl}/${mx.n} 전달 — 다음 화물이 갈고리에 걸렸다`, MT_DEV.carry.css, 1.8, 22);
    },
    _devDone() {
      const mx = this.mx; if (!mx || mx.done) return;
      mx.done = true;
      const d = this.st.dev || {};
      for (const p of this._devPts()) this.combat.fx.ring(p, 0x5aff7a, 20, 0.9);
      if (mx.def) {
        this.combat.fx.ring(this.target, 0x5aff7a, 26, 1);
        this._say([mx.win === "score" ? "적 공세를 꺾었다. 남은 놈들은 물러난다." : mx.k === "hold" ? "가동 완료. 끝까지 버텨 냈다." : "버텨 냈다. 반격이 끊겼다.", d.fx || "거점 확보. 이곳은 이제 우리 것이다."], 0.2);
      } else if (d.fx) this._say([d.fx], 0.2);
      this._cleared();
    },
    // 확보 보너스 (_cleared 가 부른다)
    _devBonus() {
      const mx = this.mx; if (!mx) return [0, ""];
      if (mx.def) return mx.win === "score" ? [DEF.bonus, " · 점수 조기 달성"] : [0, " · 끝까지 버팀"];
      if (mx.fb) return [0, " · 사령부 지원"];
      if (mx.k === "chain" && !mx.broke) return [150, " · 연쇄 끊김 없음"];
      if (mx.k === "carry" && !mx.drops) return [100, " · 화물 무사"];
      if (mx.t < 75) return [80, " · 신속 완료"];
      return [0, ""];
    },
    // 협동: 방장 → 팀원
    _mxNet() {
      const mx = this.mx; if (!mx) return null;
      if (mx.def) return [Math.round(mx.hold * 10) / 10, 0, mx.score, mx.paused ? 1 : 0, mx.win === "score" ? 1 : mx.win === "time" ? 2 : 0, mx.need, mx.T];   // 방어: 버틴 초 · - · 점수 · 멈춤 · 끝난 방식 · 목표 점수 · 목표 초
      return [mx.dl, mx.fb ? 1 : 0];
    },
    _mxApply(v) {
      const mx = this.mx; if (!mx || !Array.isArray(v)) return;
      if (mx.def) {
        if (+v[5] > 0) mx.need = Math.min(999, v[5] | 0);
        if (+v[6] > 0) mx.T = Math.min(600, +v[6]);
        mx.hold = Math.max(0, Math.min(mx.T, +v[0] || 0)); mx.score = Math.max(0, Math.min(9999, v[2] | 0)); mx.paused = !!v[3];
        mx.win = v[4] === 1 ? "score" : v[4] === 2 ? "time" : "";
        this.cp = (100 * mx.hold) / mx.T; this._defMarks();
        return;
      }
      if (mx.k === "carry") { const dl = Math.max(0, Math.min(mx.n, v[0] | 0)); if (dl > mx.dl) { mx.dl = dl; if (mx.cargo.st !== "held") this._carryReset(); } }
      if (v[1]) mx.fb = true;
    },
    // HUD 한 줄 + 진행 막대 (0..1)
    _devHud() {
      const mx = this.mx, d = this.st.dev || {}, me = this.me;
      if (!mx) return { sub: "", bar: 0 };
      if (mx.def) {
        const left = Math.max(0, Math.ceil(mx.T - mx.hold)), lab = mx.k === "hold" ? `${d.n || "장치"} 가동` : "거점 사수", far = me.alive && !this.out && !mx.near;
        return {
          sub: `${lab} ${Math.floor(this.cp)}% · 남은 ${left}초 · 점수 ${mx.score}/${mx.need}`, bar: mx.hold / mx.T, bar2: Math.min(1, mx.score / mx.need), col2: DEF.score,
          t2: `⏱ ${left}초 버티기${mx.paused ? "(멈춤)" : ""}   또는   ★ 점수 ${mx.score} / ${mx.need}`,
          hint: mx.paused ? "⏸ 방어 구역이 비어 진행이 멈췄다 — 구역으로 돌아와라" : far ? "방어 구역 밖 — 오래 비우면 진행이 멈춘다" : "", warn: mx.paused,
        };
      }
      const rest = Math.max(0, Math.ceil(mx.tmax - mx.t)), tl = rest < 60 && !mx.fb ? ` · 지원까지 ${rest}초` : "";
      if (mx.k === "destroy") { const n = mx.parts.filter((a) => a.alive).length; return { sub: `${d.n || "약점"} ${mx.n - n}/${mx.n} 파괴${tl}`, bar: (mx.n - n) / mx.n }; }
      if (mx.k === "chain") { const c = mx.cur; return { sub: `연쇄 ${c}/${mx.n}${c > 0 && c < mx.n ? ` · 다음까지 ${Math.ceil(mx.left)}초` : ""}${mx.broke ? ` · 끊김 ${mx.broke}` : ""}${tl}`, bar: c / mx.n, warn: c > 0 && c < mx.n && mx.left < 8 }; }
      if (mx.k === "carry") { const cg = mx.cargo; return { sub: `화물 ${mx.dl}/${mx.n} 전달 · ${cg.st === "held" ? "운반 중" : cg.st === "ground" ? "떨어진 화물" : "갈고리의 화물"}${tl}`, bar: (mx.dl + (cg.st === "held" ? 0.5 : 0)) / mx.n, hint: cg.st === "held" ? `초록 원까지 ${Math.round(Math.hypot(me.pos.x - mx.drop.x, me.pos.z - mx.drop.z))}m` : "화물에 닿으면 매단다" }; }
      return { sub: "", bar: 0 };
    },
    // 목표 표시 (화면 화살표)
    _devObjective(o) {
      const mx = this.mx, d = this.st.dev || {};
      if (mx.def) return this._defObjective(o);
      const M = MT_DEV[mx.k];
      o.color = M.css;
      if (mx.k === "destroy") { let b = null, bd = 1e9; for (const a of mx.parts) if (a.alive) { const q = a.pos.distanceTo(this.me.pos); if (q < bd) { bd = q; b = a; } } if (b) { o.pos = b.pos; o.label = b.name; return o; } }
      if (mx.k === "chain") { const a = mx.parts.find((x) => x.alive); if (a) { o.pos = a.pos; o.label = `${a.wi + 1}번 ${d.n || "표적"}`; return o; } }
      if (mx.k === "carry") { const cg = mx.cargo; o.pos = cg.st === "held" ? mx.drop : cg.pos; o.label = cg.st === "held" ? "내려놓을 곳" : "화물"; o.color = cg.st === "held" ? "#5aff7a" : M.css; return o; }
      return null;
    },

    // ── 방어 임무: 거점 방어 seize · 장치 사수 hold ──
    _setupDef(k) {
      const C = this.target, d = this.st.dev || {}, w = this.s.world, K = k === "hold" ? MT_DEV.hold : SEIZE_COL;
      const z = this.zones && this.st.zi !== undefined ? this.zones[this.st.zi] : null, zr = (z && z.r) || 30;
      const np = this.co && this.co.ids ? Math.max(1, Math.min(4, this.co.ids.length)) : 1;   // 인원: 출격 명단으로 (모두 같은 수 → 증원 무리도 같게)
      const mx = (this.mx = {
        k, def: true, pts: k === "hold" ? this._devPts() : [], t: 0, tmax: 1e9, n: 1, fb: false, done: false,
        T: Math.round(DEF.t0 + DEF.tOp * (this.op.k || this.op.n)), hold: 0, score: 0, need: Math.round((DEF.s0 + DEF.sOp * (this.op.k || this.op.n)) * (1 + 0.5 * (np - 1))), np,
        SL: Math.max(50, zr * 1.5), awayT: 0, paused: false, near: true, win: "", half: false, last: false, rfT: 4,
      });
      this.rfN = 0; this.cp = 0;
      // 방어 구역 경계: 땅 위 고리 (머물 원이 아니라 '너무 멀리 가지 마라' 표시)
      const ring = new THREE.Mesh(new THREE.RingGeometry(mx.SL - 1.4, mx.SL, 72), new THREE.MeshBasicMaterial({ color: K.col, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(C.x, C.y + 1, C.z); w.scene.add(ring); this.gfx.push(ring); mx.ring = ring;
      if (k === "hold") mx.orbs = mx.pts.map((p) => this._orb(p, K.col, 5));   // 가동 중인 장치: 빛이 차오른다
      else {   // 거점: 가운데 신호 기둥이 진행만큼 솟는다
        const col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1, 16, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(K.col).multiplyScalar(1.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        col.position.set(C.x, C.y, C.z); w.scene.add(col); this.gfx.push(col); mx.col = col;
      }
      this._defPush(this._group(k === "hold" ? ["tank", 1, "drone", this._cnt(3)] : ["tank", 1, "robot", 1, "drone", this._cnt(3)], C, 10, 50));
      this._say([k === "hold" ? `${d.n || "장치"} 가동 시작. ${mx.T}초 동안 적을 막아라.` : `거점에 들어섰다. 적 반격이 온다. ${mx.T}초를 버텨라.`, `적을 처치해 점수 ${mx.need}점을 채우면 더 빨리 끝난다.`], 0.3);
    },
    // 이번 임무 적: 구역(target)을 home 으로 삼아 몰려오게
    _defPush(L) {
      const C = this.target;
      for (const a of L) {
        if (a.ai) a.ai.home = C;
        else if (a.unit && a.unit.home && !a.unit.R) a.unit.home.set(C.x, a.unit.home.y, C.z);   // 지상 유닛만 (함선은 궤도 중심이 home)
      }
      this._push(L);
    },
    // 증원 한 무리 (strike.js _reinforce 가 같은 씨앗으로 부른다): 구역 둘레 아무 방향에서
    _defWave() {
      const mx = this.mx, C = this.target, w = this.s.world, n = this.op.t || this.op.n, pm = 1 + 0.35 * (mx.np - 1);
      const cnt = (x) => Math.max(1, Math.round(x * this.op.cnt * pm));
      const pool = [["drone", cnt(3)], ["tank", cnt(1), "drone", cnt(2)], ["robot", cnt(1), "drone", cnt(2)]];
      if (n >= 2) pool.push(["ace", 1, "drone", cnt(2)]);
      if (n >= 4) pool.push(["tank", cnt(1), "robot", 1, "drone", cnt(2)]);
      const spec = this.rp(pool), a0 = this.rr(0, Math.PI * 2), r = mx.SL + this.rr(35, 60), lim = w.size - 40;
      const ctr = new V3(Math.max(-lim, Math.min(lim, C.x + Math.cos(a0) * r)), C.y, Math.max(-lim, Math.min(lim, C.z + Math.sin(a0) * r)));
      this._defPush(this._group(spec, ctr, -8, 8));
      this.s.hud.toast("적 증원 접근 — 구역을 지켜라", "#ff8a3a", 1.4, 22);
    },
    // 처치 점수 (적 종류별)
    _defW(a) {
      if (a.isStageBoss) return 8;
      if (a.isMidBoss) return 5;
      if (a.unit) return /heavy|mech|titan|destroyer|cruiser|frigate|carrier|flagship/.test(a.unit.type || "") ? 3 : 2;
      if (a.static) return 2;
      return a.botKind === "gunship" ? 3 : a.botKind === "ace" || a.botKind === "jet" ? 2 : 1;
    },
    // 진행 무전 (방장·팀원 모두 제 화면에서)
    _defMarks() {
      const mx = this.mx;
      if (!mx.half && mx.hold >= mx.T / 2) { mx.half = true; this._say([mx.k === "hold" ? "가동 절반. 조금만 더 버텨라." : "절반 버텼다. 조금만 더."], 0.2); }
      if (!mx.last && mx.T - mx.hold <= 15 && mx.score < mx.need) { mx.last = true; this.s.hud.toast("15초만 더 버텨라!", MT_DEV.hold.css, 1.6, 24); }
    },
    _defTick(dt) {
      const mx = this.mx, me = this.me, C = this.target, t = this.s.time;
      mx.t += dt;
      // 방어 구역 안? (격추돼 재출격 중이면 안으로 친다, 관전 중이면 빼고)
      const near = !this.out && (!me.alive || Math.hypot(me.pos.x - C.x, me.pos.z - C.z) < mx.SL);
      mx.near = near;
      if (this.co && this.ng.online) this.ng.setField("in", near ? this.si : -1);
      const p = mx.hold / mx.T;
      mx.ring.material.opacity = mx.paused ? 0.3 + 0.25 * Math.sin(t * 8) : 0.4;
      if (mx.col) { const h = 4 + 46 * p; mx.col.scale.y = h; mx.col.position.y = C.y + h / 2; }
      if (mx.orbs) for (const g of mx.orbs) { g.userData.ring.rotation.z += dt * (0.4 + 2.4 * p); g.userData.s.material.opacity = 0.06 + 0.16 * p + 0.03 * Math.sin(t * 5); g.children[2].rotation.y += dt * (1 + 3 * p); }
      if (!this.auth) return;
      let any = near;
      if (!any && this.co && this.ng.online) for (const q of this.ng.players()) if (!q.me && !this.ng.field(q.id, "out") && this.ng.field(q.id, "in") === this.si) { any = true; break; }
      mx.awayT = any ? 0 : mx.awayT + dt;
      mx.paused = mx.awayT > DEF.away;
      if (!mx.paused) mx.hold = Math.min(mx.T, mx.hold + dt);
      // 처치 점수: 이번 임무 적(list) 중 쓰러진 것 — 누가 잡았든 (자폭한 것은 빼고)
      for (const a of this.list) if (!a.alive && !a.dsc) { a.dsc = true; if (!a.boomed) mx.score += this._defW(a); }
      this.cp = 100 * mx.hold / mx.T;
      this._defMarks();
      if ((mx.rfT -= dt) <= 0) { mx.rfT = Math.max(6, 11 - (this.op.k || this.op.n)); this._reinforce(); }
      if (mx.score >= mx.need) { mx.win = "score"; this._devDone(); }
      else if (mx.hold >= mx.T) { mx.win = "time"; this._devDone(); }
    },
    _defObjective(o) {
      const mx = this.mx, me = this.me, C = this.target, d = this.st.dev || {};
      o.color = mx.k === "hold" ? MT_DEV.hold.css : SEIZE_COL.css;
      if (me.alive && !mx.near) { o.pos = C; o.label = "방어 구역으로"; return o; }
      let b = null, bd = 1e9;
      for (const a of this.list) if (a.alive && Math.hypot(a.pos.x - C.x, a.pos.z - C.z) < mx.SL + 130) { const q = a.pos.distanceTo(me.pos); if (q < bd) { bd = q; b = a; } }
      if (b) { o.pos = b.pos; o.label = `${b.name} +${this._defW(b)}점`; o.color = "#ff6a5a"; return o; }
      o.pos = mx.k === "hold" && mx.pts[0] ? mx.pts[0] : C; o.label = mx.k === "hold" ? `${d.n || "장치"} 가동 ${Math.floor(this.cp)}%` : `거점 ${Math.floor(this.cp)}%`;
      return o;
    },
  });
}
const _tmp = new V3(), _down = new V3(0, -4.5, 0);
