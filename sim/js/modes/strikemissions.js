// 돌파 작전 · 장치 전용 임무 (strikezones.js 의 dev 로 구역 고유 구조물에 붙는다). StrikeMode 에 메서드로 얹는다 (installMissions)
//  · 파괴 destroy: 구조물의 약점(빛나는 표적) 여러 곳을 부순다. 둘레를 포탑·적이 지키고 계속 증원이 온다
//  · 연쇄 폭파 chain: 번호가 매겨진 표적(탱크·변압기 등)을 순서대로. 지금 차례만 맞는다. 하나를 터뜨리면 다음까지 제한 시간,
//    놓치면 연쇄가 끊겨 적 증원(보너스 없음). 끊기지 않고 끝내면 보너스
//  · 장치 사수 hold: 장치가 스스로 가동되는 동안 몰려오는 적을 막는다 — 방어 임무(아래). 원 안에 머물 필요 없음
//  · 방화문 돌파 breach · 붕괴 터널 탈출 collapse · 장갑 열차 추격 train: strikeindoor.js (실내 맵 위주)
//  (옛 화물 운반 carry 는 뺐다 — 모르는 종류가 오면 약점이 있으면 파괴, 없으면 장치 사수로 대신한다)
//  실내 맵(this.tight)에서는 임무가 2~4분 가도록: 파괴·연쇄 약점마다 지키는 무리 + 보호막(무리를 다 잡거나 40초 뒤 풀림), 약점 체력 1.6배,
//    연쇄 제한 시간 1.6배(다음 표적 보호막이 있는 동안은 멈춤), 방어 임무 시간 2배 · 점수 1.8배
//  · 방어 임무 (장치 사수 hold · 거점 방어 seize, strike.js 의 seize 도 여기로): 정해진 시간을 버티거나 처치 점수가 목표에 닿으면
//    — 먼저 되는 쪽으로 — 확보. 시간 = 55 + 7×작전(62~90초, 실내 2배) · 점수 = (12 + 4×작전) × (1 + 0.5×(인원-1)) (실내 1.8배), 점수로 먼저 끝내면 +100ⓟ
//    점수: 잡몹·자폭기 1 · 에이스·전투기 2 · 전차·로봇·포탑 2 (중전차·거신·함선 3) · 강습선 3 · 중간 보스 5 · 보스 8 (자폭은 빼고, 윙맨·팀원 격추 포함)
//    너그러운 구역 규칙: 모두가 방어 구역(구역 반경 1.5배, 최소 50m) 밖에 6초 넘게 있으면 시간만 멈춘다 (격추돼 재출격 중이면 안으로 친다)
//    증원: 작전이 오를수록 자주(11-작전 초, 최소 6초)·많이(인원마다 +35%), 구역 둘레 사방에서 나와 구역으로 몰려온다. 4번째 증원은 중간 보스(거점 방어 · 작전 3+ 장치 사수)
//  방어 임무 말고는 제한 시간(tmax)이 지나면 사령부 지원(폭격·원격 가동·구조대)으로 끝난다 — 표적에 닿지 못해도 멈추지 않게 (보너스 없음)
//  협동: 표적은 this.list 에 넣어 기존 격추 동기화(kl·bd)를 그대로 쓰고, 가동 게이지·문·전선·열차는 방장이 pg.mx 로 알린다
import * as THREE from "../../vendor/three.module.min.js";
import { installIndoor, MT_X, X_KINDS } from "./strikeindoor.js";
import { cntK } from "./strikeambush.js";   // 뒤 단계 적 수

const V3 = THREE.Vector3;
export const DEV_KINDS = ["destroy", "chain", "hold", ...X_KINDS];
export const MT_DEV = {
  destroy: { name: "파괴", icon: "💥", css: "#ff5a6a", col: 0xff5a6a, desc: "구조물의 약점을 모두 부숴라" },
  chain: { name: "연쇄 폭파", icon: "⛓", css: "#ffa63a", col: 0xffa63a, desc: "표적을 번호 순서대로, 제한 시간 안에 연달아" },
  hold: { name: "장치 사수", icon: "⚙", css: "#5affc8", col: 0x5affc8, desc: "장치가 가동되는 동안 버티거나, 적을 처치해 점수를 채워라" },
  ...MT_X,
};
const TMAX = { destroy: 210, chain: 230 }, TMAX_IN = 280;   // 실내는 280초 (+ 작전 세기 × 10)
// 방어 임무: 시간(t0 + tOp×작전) · 점수(s0 + sOp×작전) · 구역을 비워도 되는 초 · 점수 조기 달성 보너스 ⓟ
const DEF = { t0: 55, tOp: 7, s0: 12, sOp: 4, away: 6, bonus: 100, score: "#ff7a5a", inT: 2, inS: 1.8 };   // inT·inS: 실내 맵 시간·점수 배율 (2~4분)
const SEIZE_COL = { css: "#ffd24a", col: 0xffd24a };

const glowMat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.8), transparent: o < 1, opacity: o, depthWrite: o >= 1, fog: false });

export function installMissions(P) {
  installIndoor(P);   // 방화문 돌파 · 붕괴 터널 탈출 · 장갑 열차 추격 (strikeindoor.js)
  Object.assign(P, {
    // 장치 점: [x,y,z] 는 절대 높이, [x,y,z,1] 은 땅에서 잰 높이
    _devP(q) { const w = this.s.world; return new V3(q[0], q[3] ? w.h(q[0], q[2]) + q[1] : q[1], q[2]); },
    _devPts() { if (this.mx && this.mx.pts) return this.mx.pts; const d = this.st.dev; return d && d.pts ? d.pts.map((q) => this._devP(q)) : []; },
    _cnt(n) { return Math.min(9, Math.max(1, Math.round(n * cntK(this)))); },

    // 연쇄 표적 위에 띄우는 순서 번호 (캔버스 글자 스프라이트, 고정 밝기)
    _numTag(n) {
      const cv = document.createElement("canvas"); cv.width = cv.height = 64;
      const x = cv.getContext("2d"); x.fillStyle = "rgba(10,12,16,0.75)"; x.beginPath(); x.arc(32, 32, 28, 0, Math.PI * 2); x.fill();
      x.lineWidth = 4; x.strokeStyle = "#ffd27a"; x.stroke(); x.fillStyle = "#fff"; x.font = "bold 38px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(n), 32, 34);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, fog: false, transparent: true }));
      sp.scale.set(2.4, 2.4, 1); sp.position.y = 4.6; sp.renderOrder = 5; return sp;
    },
    // 약점·연쇄 표적: 빛나는 결정 + 둘레 고리. 맞힐 수 있는 적(팀 1) 소품
    _wpActor(p, name, hp, col) {
      const c = this.combat, g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 0), glowMat(col)); g.add(core);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.22, 6, 28), glowMat(col, 0.8)); ring.rotation.x = Math.PI / 2; g.add(ring);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3, 0.16, 6, 28), glowMat(col, 0.6)); g.add(ring2);
      g.position.copy(p); this.s.world.scene.add(g); this.gfx.push(g);
      const a = c.addProp(g, { name, team: 1, radius: 2.7, hp, maxHp: hp });
      a.pos.copy(p); a.wp = true; a.core = core; a.ring = ring; a.ring2 = ring2; a.col = col;
      a.mats = [core.material, ring.material, ring2.material];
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
      if (X_KINDS.includes(k)) return this._setupX(k);
      if (k === "hold") return this._setupDef(k);
      if (k !== "destroy" && k !== "chain") { if (!this._devPts().length) return this._setupDef("hold"); k = "destroy"; }   // 모르는 종류(옛 운반 등): 약점이 있으면 파괴, 없으면 장치 사수
      const c = this.combat, C = this.target, lvl = this.lvl, d = this.st.dev || {}, pts = this._devPts(), M = MT_DEV[k], tight = this.tight;
      const mx = (this.mx = { k, pts, t: 0, tmax: (d.tmax || (tight ? TMAX_IN : TMAX[k])) + Math.round((this.op.k || this.op.n) * 10), fb: false, n: pts.length, i: 0, broke: 0, done: false, rfT: 9 });
      this.rfN = 0; this.cp = 0;
      {
        const hp = Math.round((k === "chain" ? 150 : 230) * lvl * (tight ? 1.6 : 1));
        mx.parts = pts.map((p, i) => { const a = this._wpActor(p, `${d.n || "약점"}${pts.length > 1 ? ` ${i + 1}` : ""}`, hp, M.col); a.wi = i; return a; });
        if (k === "chain") for (const a of mx.parts) {
          a.model.add(this._numTag(a.wi + 1));   // 연쇄 순서 번호 (고정 밝기)
          // 순서 밖 표적을 쏘면: 몇 번부터인지 알려 준다 (2.5초에 한 번)
          a.onBlocked = () => {
            const t = this.s.time; if (t < (mx.blkT || 0)) return; mx.blkT = t + 2.5;
            const cur = mx.parts.find((x) => x.alive && x.wi === mx.cur);
            if (cur && cur !== a && !cur.shielded) this.s.hud.toast(`${cur.wi + 1}번 ${d.n || "표적"}부터! 안내선을 따라가라`, MT_DEV.chain.css, 1.6, 22);
          };
        }
        this._push(mx.parts);
        // 지키는 포탑(장치 발치) + 적 무리 (실내: 약점마다 지키는 무리 + 보호막)
        const tn = k === "destroy" ? 2 : 1;
        for (let i = 0; i < tn; i++) { const p = pts[i % pts.length]; const t = c.spawnTurret(p.x + (i ? -14 : 14), p.z + (i ? 10 : -10), 1, { name: "방어 포탑", hp: Math.round(140 * lvl), range: 80 }); this._push([t]); }
        if (tight) this._xPacks(mx.parts); else this._push(this._group(["robot", 1, "drone", this._cnt(3)], C, 0, 45));
        mx.gap = Math.round((d.gap || 30) * (tight ? 1.6 : 1)); mx.left = 0; mx.cur = 0;
      }
    },

    // 매 프레임 (fight 단계)
    _devTick(dt) {
      const mx = this.mx, me = this.me, t = this.s.time;
      if (!mx || mx.done) return;
      if (mx.def) return this._defTick(dt);
      if (mx.xk) return this._xTick(dt);
      mx.t += dt;
      const late = mx.t > mx.tmax;
      if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = this.tight ? 20 : 15; this._reinforce(); }
      if (mx.k === "destroy" || mx.k === "chain") {
        for (const a of mx.parts) if (a.alive) { a.core.rotation.y += dt * 1.4; a.ring.rotation.z += dt * 0.8; a.ring2.rotation.y += dt * 0.6; }
        const alive = mx.parts.filter((a) => a.alive);
        if (this.tight) this._xPackTick(mx.parts, dt, (a) => mx.k !== "chain" || a.wi === (alive.length ? alive[0].wi : -1));
        if (mx.k === "chain") {
          const cur = alive.length ? alive[0].wi : mx.n;
          if (cur !== mx.cur) {   // 하나가 터졌다 → 다음 표적까지 제한 시간
            if (cur < mx.n) { mx.left = mx.gap; this.s.hud.toast(`연쇄 ${cur}/${mx.n} — ${mx.gap}초 안에 ${cur + 1}번!`, MT_DEV.chain.css, 1.6, 22); }
            mx.cur = cur;
          }
          for (const a of mx.parts) if (a.alive) {
            const on = a.wi === cur; a.invulnerable = !on || !!a.shielded;
            if (a.dimOn !== !on) { a.dimOn = !on; const cc = new THREE.Color(on ? a.col : 0x5a5e66).multiplyScalar(on ? 1.8 : 1); for (const mm of a.mats) mm.color.copy(cc); }   // 차례 아닌 표적은 회색으로 (한 번만 바꿈, 깜빡임 없음)
            a.ring.visible = on; a.core.scale.setScalar(on ? 1 + 0.12 * Math.sin(t * 5) : 0.7);
          }
          const curA = mx.parts.find((a) => a.alive && a.wi === cur);
          if (cur > 0 && cur < mx.n && mx.left > 0 && !(curA && curA.shielded) && (mx.left -= dt) <= 0) {
            mx.broke++; mx.left = mx.gap;
            this.s.hud.toast("연쇄가 끊겼다 — 적 증원! 계속 터뜨려라", "#ff8a3a", 1.8, 22); this.s.game.sound.play("warn");
            if (this.auth) this._reinforce();
          }
        }
        if (late && !mx.fb && this.auth && alive.length) { mx.fb = true; this._say([mx.k === "chain" ? "시간이 없다. 지원 폭격으로 남은 표적을 날린다." : "지원 폭격 투하. 남은 약점을 정리한다."]); for (const a of alive) { a.invulnerable = false; this.combat.kill(a, null); } }
        if (this.auth && !alive.length) this._devDone();
        return;
      }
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
      if (mx.xk) return this._xBonus();
      if (mx.fb) return [0, " · 사령부 지원"];
      if (mx.k === "chain" && !mx.broke) return [150, " · 연쇄 끊김 없음"];
      if (mx.t < 75) return [80, " · 신속 완료"];
      return [0, ""];
    },
    // 협동: 방장 → 팀원
    _mxNet() {
      const mx = this.mx; if (!mx) return null;
      if (mx.def) return [Math.round(mx.hold * 10) / 10, 0, mx.score, mx.paused ? 1 : 0, mx.win === "score" ? 1 : mx.win === "time" ? 2 : 0, mx.need, mx.T];   // 방어: 버틴 초 · - · 점수 · 멈춤 · 끝난 방식 · 목표 점수 · 목표 초
      if (mx.xk) return this._xNet();
      return [0, mx.fb ? 1 : 0];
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
      if (mx.xk) return this._xApply(v);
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
      if (mx.xk) return this._xHud();
      const rest = Math.max(0, Math.ceil(mx.tmax - mx.t)), tl = rest < 60 && !mx.fb ? ` · 지원까지 ${rest}초` : "";
      const shH = (a) => (a && a.shielded ? `${a.name} 보호막 — 지키는 적 ${this._xShieldLeft(a)}기를 먼저 (${Math.max(0, Math.ceil(40 - a.shT))}초 뒤 저절로)` : "");
      if (mx.k === "destroy") { const al = mx.parts.filter((a) => a.alive), n = al.length, near = al.sort((x, y) => x.pos.distanceTo(me.pos) - y.pos.distanceTo(me.pos))[0]; return { sub: `${d.n || "약점"} ${mx.n - n}/${mx.n} 파괴${tl}`, bar: (mx.n - n) / mx.n, hint: shH(near) }; }
      if (mx.k === "chain") { const c = mx.cur, ca = mx.parts.find((a) => a.alive && a.wi === c); return { sub: `연쇄 ${c}/${mx.n}${c > 0 && c < mx.n ? ` · 다음까지 ${Math.ceil(mx.left)}초${ca && ca.shielded ? "(멈춤)" : ""}` : ""}${mx.broke ? ` · 끊김 ${mx.broke}` : ""}${tl}`, bar: c / mx.n, warn: c > 0 && c < mx.n && mx.left < 8, hint: shH(ca) }; }
      return { sub: "", bar: 0 };
    },
    // 목표 표시 (화면 화살표)
    _devObjective(o) {
      const mx = this.mx, d = this.st.dev || {};
      if (mx.def) return this._defObjective(o);
      if (mx.xk) return this._xObjective(o);
      const M = MT_DEV[mx.k];
      o.color = M.css;
      const guard = (a) => { if (!a || !a.shielded) return null; let e = null, ed = 1e9; for (const x of a.pack) if (x.alive) { const q = x.pos.distanceTo(this.me.pos); if (q < ed) { ed = q; e = x; } } if (!e) return null; o.pos = e.pos; o.label = `${e.name} (보호막)`; o.color = "#ff6a5a"; return o; };
      if (mx.k === "destroy") { let b = null, bd = 1e9; for (const a of mx.parts) if (a.alive) { const q = a.pos.distanceTo(this.me.pos); if (q < bd) { bd = q; b = a; } } if (b) { if (guard(b)) return o; o.pos = b.pos; o.label = b.name; return o; } }
      if (mx.k === "chain") { const a = mx.parts.find((x) => x.alive); if (a) { if (guard(a)) return o; o.pos = a.pos; o.label = `${a.wi + 1}번 ${d.n || "표적"}`; return o; } }
      return null;
    },

    // ── 방어 임무: 거점 방어 seize · 장치 사수 hold ──
    _setupDef(k) {
      const C = this.target, d = this.st.dev || {}, w = this.s.world, K = k === "hold" ? MT_DEV.hold : SEIZE_COL;
      const z = this.zones && this.st.zi !== undefined ? this.zones[this.st.zi] : null, zr = (z && z.r) || 30;
      const np = this.co && this.co.ids ? Math.max(1, Math.min(4, this.co.ids.length)) : 1;   // 인원: 출격 명단으로 (모두 같은 수 → 증원 무리도 같게)
      const mx = (this.mx = {
        k, def: true, pts: k === "hold" ? this._devPts() : [], t: 0, tmax: 1e9, n: 1, fb: false, done: false,
        T: Math.round((DEF.t0 + DEF.tOp * (this.op.k || this.op.n)) * (this.tight ? DEF.inT : 1)), hold: 0, score: 0, need: Math.round((DEF.s0 + DEF.sOp * (this.op.k || this.op.n)) * (1 + 0.5 * (np - 1)) * (this.tight ? DEF.inS : 1)), np,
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
      const cnt = (x) => Math.min(9, Math.max(1, Math.round(x * cntK(this) * pm)));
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

