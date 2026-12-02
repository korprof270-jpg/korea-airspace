// 돌파 작전 · 장치 전용 임무 (strikezones.js 의 dev 로 구역 고유 구조물에 붙는다). StrikeMode 에 메서드로 얹는다 (installMissions)
//  · 파괴 destroy: 구조물의 약점(빛나는 표적) 여러 곳을 부순다. 둘레를 포탑·적이 지키고 계속 증원이 온다
//  · 연쇄 폭파 chain: 번호가 매겨진 표적(탱크·변압기 등)을 순서대로. 지금 차례만 맞는다. 하나를 터뜨리면 다음까지 제한 시간,
//    놓치면 연쇄가 끊겨 적 증원(보너스 없음). 끊기지 않고 끝내면 보너스
//  · 장치 가동 hold: 장치 위 제어점(빛 구슬) 안에 머물러 가동 게이지를 채운다. 제어점이 둘이면 차례로. 적이 파도처럼 온다
//  · 화물 운반 carry: 크레인 갈고리 등에 걸린 화물에 닿으면 매달고 날아 초록 원(내려놓을 곳)까지. 크게 맞으면 떨어뜨린다
//  모두 제한 시간(tmax)이 지나면 사령부 지원(폭격·원격 가동·수송 헬기)으로 끝난다 — 표적에 닿지 못해도 멈추지 않게 (보너스 없음)
//  협동: 표적은 this.list 에 넣어 기존 격추 동기화(kl·bd)를 그대로 쓰고, 가동 게이지·운반 수는 방장이 pg.mx 로 알린다
import * as THREE from "../../vendor/three.module.min.js";

const V3 = THREE.Vector3;
export const DEV_KINDS = ["destroy", "chain", "hold", "carry"];
export const MT_DEV = {
  destroy: { name: "파괴", icon: "💥", css: "#ff5a6a", col: 0xff5a6a, desc: "구조물의 약점을 모두 부숴라" },
  chain: { name: "연쇄 폭파", icon: "⛓", css: "#ffa63a", col: 0xffa63a, desc: "표적을 번호 순서대로, 제한 시간 안에 연달아" },
  hold: { name: "장치 가동", icon: "⚙", css: "#5affc8", col: 0x5affc8, desc: "제어점 안에 머물러 장치를 가동하라" },
  carry: { name: "화물 운반", icon: "📦", css: "#5ac8ff", col: 0x5ac8ff, desc: "화물을 매달고 초록 원까지 날라라" },
};
const HR = 10, HY = 9;                    // 제어점: 수평 반경 · 위아래 허용
const PICK_R = 7, DROP_R = 12;            // 화물 집기 · 내려놓기 반경
const TMAX = { destroy: 210, chain: 230, hold: 200, carry: 260 };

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
    _orb(p, col, r = HR) {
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
      const c = this.combat, C = this.target, lvl = this.lvl, d = this.st.dev || {}, pts = this._devPts(), M = MT_DEV[k];
      const mx = (this.mx = { k, pts, t: 0, tmax: (d.tmax || TMAX[k]) + this.op.n * 10, fb: false, n: pts.length, i: 0, broke: 0, drops: 0, dl: 0, dlMine: 0, done: false, rfT: 9 });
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
      } else if (k === "hold") {
        mx.orbs = pts.map((p) => this._orb(p, M.col));
        this._push(this._group(["tank", 1, "drone", this._cnt(3)], C, 10, 50));
        mx.rfT = 6;
      } else if (k === "carry") {
        const pick = d.pick ? this._devP(d.pick) : pts[0] || C.clone().setY(C.y + 10);
        let drop = d.drop ? this._devP(d.drop) : pts[1];
        if (!drop) { const v = this.home.clone().sub(C).setY(0).normalize(); drop = this._gs(C.x + v.x * 90, C.z + v.z * 90, 20, 8).clone(); drop.y += 3; }
        mx.pick = pick; mx.drop = drop; mx.n = this.op.n >= 3 ? 2 : 1;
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
      mx.t += dt;
      const late = mx.t > mx.tmax;
      if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = mx.k === "hold" ? Math.max(7, 12 - this.op.n) : mx.k === "carry" ? 13 : 15; this._reinforce(); }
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
      if (mx.k === "hold") {
        const pts = this._devPts(), i = Math.min(mx.n - 1, Math.floor(this.cp / 100)), p = pts[i];
        const inP = (q) => Math.hypot(q.x - p.x, q.z - p.z) < HR && Math.abs(q.y - p.y) < HY;
        const mine = me.alive && inP(me.pos);
        if (this.co && this.ng.online) this.ng.setField("in", mine ? this.si : -1);
        mx.orbs.forEach((g, j) => {
          const on = j === i, done = j < i;
          g.userData.ring.rotation.z += dt * (on ? 1.2 : 0.2);
          g.userData.s.material.opacity = done ? 0.06 : on ? (mine ? 0.2 + 0.04 * Math.sin(t * 6) : 0.12) : 0.04;
          if (done && !g.userData.green) { g.userData.green = true; this._setCol(g, 0x5aff7a); }
        });
        mx.in = mine;
        if (!this.auth) return;
        let n = mine ? 1 : 0;
        if (this.co && this.ng.online) for (const q of this.ng.players()) if (!q.me && this.ng.field(q.id, "in") === this.si) n++;
        const foes = this.list.some((a) => a.alive && !a.wp && a.pos.distanceTo(p) < 28);
        const rate = (n ? (100 / (16 + this.op.n * 2)) * (1 + 0.35 * (n - 1)) * (foes ? 0.5 : 1) : 0) + (late ? 100 / 12 : 0);
        const before = Math.floor(this.cp / 100);
        this.cp = Math.min(100 * mx.n, this.cp + rate * dt);
        if (late && !mx.fb) { mx.fb = true; this._say(["원격 가동을 지원한다. 제어점을 계속 지켜라."]); }
        if (Math.floor(this.cp / 100) > before && this.cp < 100 * mx.n) this._holdStep(before);
        if (this.cp >= 100 * mx.n) this._devDone();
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
    _holdStep(i) {
      const d = this.st.dev || {}, p = this._devPts()[i];
      this.s.hud.toast(`${d.n || "제어점"} ${i + 1}/${this.mx.n} 가동 — 다음 제어점으로!`, MT_DEV.hold.css, 2, 24); this.s.game.sound.play("lap");
      if (p) this.combat.fx.ring(p, 0x5aff7a, 14, 0.7);
    },
    _devDone() {
      const mx = this.mx; if (!mx || mx.done) return;
      mx.done = true;
      const d = this.st.dev || {};
      for (const p of this._devPts()) this.combat.fx.ring(p, 0x5aff7a, 20, 0.9);
      if (d.fx) this._say([d.fx], 0.2);
      this._cleared();
    },
    // 확보 보너스 (_cleared 가 부른다)
    _devBonus() {
      const mx = this.mx; if (!mx) return [0, ""];
      if (mx.fb) return [0, " · 사령부 지원"];
      if (mx.k === "chain" && !mx.broke) return [150, " · 연쇄 끊김 없음"];
      if (mx.k === "carry" && !mx.drops) return [100, " · 화물 무사"];
      if (mx.t < 75) return [80, " · 신속 완료"];
      return [0, ""];
    },
    // 협동: 방장 → 팀원
    _mxNet() { const mx = this.mx; return mx ? [mx.k === "hold" ? Math.round(this.cp) : mx.dl, mx.fb ? 1 : 0] : null; },
    _mxApply(v) {
      const mx = this.mx; if (!mx || !Array.isArray(v)) return;
      if (mx.k === "hold") { const prev = Math.floor(this.cp / 100); this.cp = Math.max(0, Math.min(100 * mx.n, +v[0] || 0)); const now = Math.floor(this.cp / 100); if (now > prev && now < mx.n) this._holdStep(prev); }
      else if (mx.k === "carry") { const dl = Math.max(0, Math.min(mx.n, v[0] | 0)); if (dl > mx.dl) { mx.dl = dl; if (mx.cargo.st !== "held") this._carryReset(); } }
      if (v[1]) mx.fb = true;
    },
    // HUD 한 줄 + 진행 막대 (0..1)
    _devHud() {
      const mx = this.mx, d = this.st.dev || {}, me = this.me;
      if (!mx) return { sub: "", bar: 0 };
      const rest = Math.max(0, Math.ceil(mx.tmax - mx.t)), tl = rest < 60 && !mx.fb ? ` · 지원까지 ${rest}초` : "";
      if (mx.k === "destroy") { const n = mx.parts.filter((a) => a.alive).length; return { sub: `${d.n || "약점"} ${mx.n - n}/${mx.n} 파괴${tl}`, bar: (mx.n - n) / mx.n }; }
      if (mx.k === "chain") { const c = mx.cur; return { sub: `연쇄 ${c}/${mx.n}${c > 0 && c < mx.n ? ` · 다음까지 ${Math.ceil(mx.left)}초` : ""}${mx.broke ? ` · 끊김 ${mx.broke}` : ""}${tl}`, bar: c / mx.n, warn: c > 0 && c < mx.n && mx.left < 8 }; }
      if (mx.k === "hold") { const i = Math.min(mx.n, Math.floor(this.cp / 100) + 1); return { sub: `${d.n || "제어점"} ${i}/${mx.n} 가동 ${Math.floor(this.cp % 100 || (this.cp >= 100 * mx.n ? 100 : 0))}%${tl}`, bar: this.cp / (100 * mx.n), hint: me.alive && !mx.in ? "제어점(빛 구슬) 안으로 — 머물러 가동" : "" }; }
      if (mx.k === "carry") { const cg = mx.cargo; return { sub: `화물 ${mx.dl}/${mx.n} 전달 · ${cg.st === "held" ? "운반 중" : cg.st === "ground" ? "떨어진 화물" : "갈고리의 화물"}${tl}`, bar: (mx.dl + (cg.st === "held" ? 0.5 : 0)) / mx.n, hint: cg.st === "held" ? `초록 원까지 ${Math.round(Math.hypot(me.pos.x - mx.drop.x, me.pos.z - mx.drop.z))}m` : "화물에 닿으면 매단다" }; }
      return { sub: "", bar: 0 };
    },
    // 목표 표시 (화면 화살표)
    _devObjective(o) {
      const mx = this.mx, d = this.st.dev || {}, M = MT_DEV[mx.k];
      o.color = M.css;
      if (mx.k === "destroy") { let b = null, bd = 1e9; for (const a of mx.parts) if (a.alive) { const q = a.pos.distanceTo(this.me.pos); if (q < bd) { bd = q; b = a; } } if (b) { o.pos = b.pos; o.label = b.name; return o; } }
      if (mx.k === "chain") { const a = mx.parts.find((x) => x.alive); if (a) { o.pos = a.pos; o.label = `${a.wi + 1}번 ${d.n || "표적"}`; return o; } }
      if (mx.k === "hold") { const p = this._devPts()[Math.min(mx.n - 1, Math.floor(this.cp / 100))]; if (p) { o.pos = p; o.label = `${d.n || "제어점"} ${Math.floor(this.cp % 100)}%`; return o; } }
      if (mx.k === "carry") { const cg = mx.cargo; o.pos = cg.st === "held" ? mx.drop : cg.pos; o.label = cg.st === "held" ? "내려놓을 곳" : "화물"; o.color = cg.st === "held" ? "#5aff7a" : M.css; return o; }
      return null;
    },
  });
}
const _tmp = new V3(), _down = new V3(0, -4.5, 0);
