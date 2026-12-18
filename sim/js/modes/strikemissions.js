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
import { installIndoor, MT_X, X_KINDS, OPS_KINDS } from "./strikeindoor.js";
import { cntK, rolePick, tierOf } from "./strikeambush.js";   // 뒤 단계 적 수 · 적 역할
import { GATE_FAC, ZONES, zoneGoal, plotOf } from "./strikezones.js";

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
  installGates(P);    // 작전 구도: 구역 사이 장벽 · 구역 이벤트 (아래)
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



// ═══════════ 작전 구도: 구역 사이 장벽(게이트) · 구역 이벤트 ═══════════
//  작전은 외곽 → 중간 구역 → 중심부(보스) 순서다. 다음 구역은 장벽(충돌하는 벽 고리 + 빛나는 막)이 감싸고 있어서, 풀기 전에는 들어갈 수 없다 (플레이어·적·아군 모두 물리 충돌)
//   shield 보호막 발전기·발진기 N기 파괴 · hack 제어 단말 곁에서 일정 시간 해킹(머물기) · battery 방어 포대 제압 · vent 좁은 출입구로 기동 (벽은 그대로, 틈이 열려 있다 — 안으로 들어서면 벽이 사라진다)
//   (구역 확보 → 다음 구역이 정해지는 순간 장벽·목표·지키는 적이 놓이고, 풀리면 1.6초에 걸쳐 서서히 사라진다 — 깜빡임 없음)
//  안전: 장벽은 조종사에게서 24m 넘게 떨어진 자리에만 세운다(안쪽 지름이 모자라면 장벽 없음) · 목표는 열린 공중(막히지 않은 자리)에만 · 출입구는 지나갈 길(앞뒤 25m)이 열린 각도만
//        재출격 자리(sp)는 장벽 바깥 · 다음 구역으로 가는 자동 시작(발견·진입)은 장벽이 풀리기 전엔 막는다 · 장벽에 부딪혀도 충돌 피해는 없다 (strike.js onImpact)
//  구역 이벤트(evt): 구역에 들어서면(교전·임무 시작) 한 가지가 일어난다 — drop 증원 투하(기둥이 서고 8초 뒤 증원) · barrage 포격 지대(바닥 표시 2.6초 뒤 폭발, 3번) · trap 함정 포탑(숨어 있다 일어선다) · rescue 아군 구출(곁에 머물면 보상)
//  작전 구도(_planZones): 첫 구역은 출발 기지 가까이, 다음마다 비행로 이웃 가운데 본진에 더 가까운 곳 — 외곽 → 중심부
const GATE = { seg: 24, gapW: 22, hackR: 24, hackT: 11, hackTk: 2.2, fade: 1.6 };
const _gUp = new V3(0, 1, 0);

function installGates(P) {
  Object.assign(P, {
    // ── 작전 구도 ──
    _planZones() {
      const Z = this.zones, R = this.route, n = this.N - 1;
      if (!Z || !R || n < 1) return null;
      this._rngS(3900);
      const rnd = this.R, fin = this.fin, A = this.home;
      const dF = (i) => Math.hypot(Z[i].x - fin.x, Z[i].z - fin.z), dA = (i) => Math.hypot(Z[i].x - A.x, Z[i].z - A.z);
      const all = Z.map((z, i) => i), used = new Set(), out = [];
      const near = all.slice().sort((a, b) => dA(a) - dA(b)).slice(0, 2);
      let cur = near[rnd() < 0.65 ? 0 : near.length - 1]; used.add(cur); out.push(cur);
      while (out.length < n) {
        const free = [...R.links[cur]].filter((i) => !used.has(i));
        const fw = free.filter((i) => dF(i) < dF(cur) + 20).sort((a, b) => dF(a) - dF(b));
        let nx;
        if (fw.length) nx = fw[fw.length > 1 && rnd() < 0.3 ? 1 : 0];
        else if (free.length) nx = free.sort((a, b) => dF(a) - dF(b))[0];
        else { const rest = all.filter((i) => !used.has(i)).sort((a, b) => dF(a) - dF(b)); nx = rest.length ? rest[0] : cur; }
        used.add(nx); out.push(nx); cur = nx;
      }
      return out;
    },

    // ── 줄거리 단계 (strikezones.js): 구역 이름으로 고른다. 구역이 없거나 장치가 안 맞으면 null / 교전으로 물러난다 ──
    _plotStage(si) {
      const PL = plotOf(this.camp.id, this.op.n), sp = PL && PL.st[si], Z = this.zones;
      if (!sp || !Z) return null;
      const zi = Z.findIndex((z) => z.name === sp.z); if (zi < 0) return null;
      const z = Z[zi], full = ZONES[this.s.map.id] || [], at = (nm) => { const q = full.find((e) => e.name === nm); return q ? [q.x, q.z] : null; };
      let type = sp.t, dev = null;
      if (OPS_KINDS.includes(type)) {
        dev = { n: { recon: "표적", rescue: "포로", intercept: "적 수송기", escort: "수송대", chase: "도주 호송대" }[type], from: sp.from ? at(sp.from) : null, to: sp.to ? at(sp.to) : null };
        if ((sp.from && !dev.from) || (sp.to && !dev.to)) type = "fight";
        if (type === "fight") dev = null;
      } else if (DEV_KINDS.includes(type)) { if (z.dev && z.dev.k === type) dev = z.dev; else type = "fight"; }
      const via = (sp.v || []).map((n) => Z.findIndex((e) => e.name === n)).filter((i) => i >= 0 && i !== zi);
      const p = this._gs(z.x, z.z, Math.min(z.r || 25, 25), 8).clone();
      return { type, pos: p, name: z.name, zi, goal: zoneGoal(z, type), what: z.what, dev, via: via.length ? via : null, bar: sp.bar || null, evt: sp.evt || null, plot: true };
    },

    // ── 장벽 ──
    // 열린 공중 자리 (막히지 않고, 맵 안, 실내 맵은 열린 칸)
    _barOpenAt(x, z, up) {
      const w = this.s.world;
      if (Math.abs(x) > w.size - 24 || Math.abs(z) > w.size - 24 || (w.def.land && !w.def.land(x, z))) return null;
      if (this.tight) { const p = new V3(x, this._airY(x, z, 6), z); return w.col.blocked(p, 3.6) ? null : p; }
      for (const dy of [0, 9, 18, 30]) { const p = new V3(x, w.h(x, z) + up + dy, z); if (!w.col.blocked(p, 3.6)) return p; }   // 숲·탑이 빽빽한 곳은 위로
      return null;
    },
    // 장벽 둘레(바깥) 목표 자리 n 곳: 조종사 쪽(a0)을 중심으로 부채꼴로
    _barPts(n, rad0, a0, spread) {
      const C = this.bar ? this.bar.C : this.target, out = [];
      for (let i = 0; i < n; i++) {
        const base = a0 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
        let p = null;
        for (let k = 0; k < 48 && !p; k++) {
          const da = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.09, r = rad0 + Math.floor(k / 6) * 6;
          p = this._barOpenAt(C.x + Math.cos(base + da) * r, C.z + Math.sin(base + da) * r, 7);
          if (p && out.some((q) => q.distanceTo(p) < 16)) p = null;
        }
        if (!p) return null;
        out.push(p);
      }
      return out;
    },
    // 장벽 정하기 (스테이지를 정하는 순간): 종류·반지름·목표 자리. 세울 수 없으면 장벽 없음
    _gatePlan() {
      this.bar = null;
      const st = this.st, si = this.si, F = this.camp && GATE_FAC[this.camp.id];
      if (!F || si < 1 || !st || st.surf || st.surfB || !this.target || this.cfg.noBar) return;
      const C = this.target, n = this.op.n, last = si === this.N - 1, w = this.s.world;
      // 장벽은 줄거리가 요구하는 단계에만 (strikezones.js: 단계의 bar · 최종전은 fb). 줄거리가 없는 구도는 예전처럼 매 단계
      const PL = plotOf(this.camp.id, n);
      if (PL) { const want = last ? PL.fb : st.bar; if (!want) return; var forced = want; }
      const P0 = this.me && !this.out && this.me.alive ? this.me.pos : this.cur;
      let dmin = Math.min(Math.hypot(this.cur.x - C.x, this.cur.z - C.z), Math.hypot(P0.x - C.x, P0.z - C.z));
      for (const q of this._pilots()) dmin = Math.min(dmin, Math.hypot(q.x - C.x, q.z - C.z));
      const R = Math.min((this.enterR || 50) + 22, dmin - 26);
      if (R < 34) { this.barSkip = `${st.name}: 반지름 ${Math.round(R)}m`; return; }
      let kind = forced ? forced : last ? "shield" : si === 1 ? F.first[n % F.first.length] : F.mid[(si + n) % F.mid.length];
      const a0 = Math.atan2(this.cur.z - C.z, this.cur.x - C.x), k5 = this.op.k || n, rnd0 = (this._rngS(8100 + si), this.R);
      const b = { kind, last, R, C: C.clone(), a0, open: false, fade: 0, off: false, boxes: [], mats: [], objs: [], guards: [], css: F.css, col: F.col, t: 0 };
      // 변 하나 (shield·battery: 목표 수 · hack: 단말 · vent: 출입구)
      const NM = F.names[last && kind === "shield" ? "last" : kind];
      b.nm = NM[0]; b.on = NM[1];
      let ok = true;
      if (kind === "vent") {   // 출입구: 조종사 쪽에서 비껴난 각도에서, 앞뒤 25m·여러 높이가 열린 자리
        const sgn = rnd0() < 0.5 ? 1 : -1, offs = [70, 95, 50, 120, 35].map((d) => (d * Math.PI) / 180);
        ok = false;
        for (const o of offs) for (const sg of [sgn, -sgn]) {
          const ang = a0 + sg * o; let free = true;
          for (const r of [R + 26, R + 10, R, R - 10, R - 26]) for (const hh of [8, 18, 30]) {
            const q = new V3(C.x + Math.cos(ang) * r, 0, C.z + Math.sin(ang) * r);
            if (Math.abs(q.x) > w.size - 24 || Math.abs(q.z) > w.size - 24 || (w.def.land && !w.def.land(q.x, q.z))) { free = false; continue; }
            q.y = this.tight ? this._airY(q.x, q.z, 6) + (hh > 18 ? 2 : 0) : w.h(q.x, q.z) + hh;
            if (w.col.blocked(q, 3.8)) free = false;
          }
          if (free) { b.gapA = ang; b.gapHalf = GATE.gapW / 2 / R; ok = true; break; }
        }
        if (ok) { b.gp = new V3(C.x + Math.cos(b.gapA) * R, 0, C.z + Math.sin(b.gapA) * R); b.gp.y = this.tight ? this._airY(b.gp.x, b.gp.z, 6) : w.h(b.gp.x, b.gp.z) + 12; b.pts = [b.gp]; }
        else { kind = "shield"; b.kind = kind; const N2 = F.names.shield; b.nm = N2[0]; b.on = N2[1]; }
      }
      if (b.kind === "shield" || b.kind === "battery") {
        const cnt = Math.min(4, 2 + (k5 >= 2.5 ? 1 : 0) + (last ? 1 : 0) - (b.kind === "battery" && !last && k5 < 1.6 ? 0 : 0));
        b.pts = this._barPts(cnt, R + 14, a0, Math.min(2.4, 0.75 * (cnt - 1)));
        ok = !!b.pts;
      } else if (b.kind === "hack") {
        const p = this._barPts(1, R + 26, a0 + (rnd0() < 0.5 ? 0.5 : -0.5), 0);
        b.pts = p; b.tp = p && p[0]; ok = !!p; b.T = GATE.hackT + GATE.hackTk * k5; b.prog = 0;
      }
      if (!ok) { this.barSkip = `${st.name}: ${b.kind} 목표 자리 없음`; return; }
      // 벽 높이: 둘레의 가장 낮은 바닥 아래에서 천장 위까지
      let gmin = 1e9, gmax = -1e9;
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, h = w.h(C.x + Math.cos(a) * R, C.z + Math.sin(a) * R); gmin = Math.min(gmin, h); gmax = Math.max(gmax, h); }
      b.y0 = gmin - 6; b.y1 = Math.max(w.ceiling || 160, gmax + 40) + 12;
      this.bar = b;
    },
    // 장벽 짓기 (미리 배치 뒤): 벽·충돌 상자·목표·지키는 적·무전
    _barBuild() {
      const b = this.bar; if (!b) return;
      const w = this.s.world, c = this.combat, F = GATE_FAC[this.camp.id], lvl = this.lvl, C = b.C, R = b.R, k5 = this.op.k || this.op.n;
      this._rngS(8200 + this.si);
      // 충돌 상자: 고리를 조각으로 (출입구는 비운다)
      const arcs = b.kind === "vent" ? [[b.gapA + b.gapHalf, b.gapA - b.gapHalf + Math.PI * 2]] : [[0, Math.PI * 2]], hh = (b.y1 - b.y0) / 2;
      for (const [t0, t1] of arcs) {
        const k = Math.max(1, Math.ceil(((t1 - t0) * R) / GATE.seg));
        for (let i = 0; i < k; i++) {
          const a0 = t0 + ((t1 - t0) * i) / k, a1 = t0 + ((t1 - t0) * (i + 1)) / k, am = (a0 + a1) / 2, ch = 2 * R * Math.sin((a1 - a0) / 2);
          const bx = w.col.addDynamic(new V3(ch / 2 + 1.3, hh, 1.5), "barrier");
          bx.c.set(C.x + Math.cos(am) * R, b.y0 + hh, C.z + Math.sin(am) * R);
          bx.q.setFromAxisAngle(_gUp, -am - Math.PI / 2); bx.qi.copy(bx.q).invert();
          b.boxes.push(bx);
        }
      }
      // 겉모습 (더하기 혼합 · 서서히 변하는 막): 벽 + 띠(종류마다 다름) + (보호막) 돔 + 출입구 기둥
      const g = (b.g = new THREE.Group()), H = Math.min(b.y1 - b.y0, 150), cy = b.y0 + H / 2;
      const mat = (col, o) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.5), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); m.userData.o = o; b.mats.push(m); return m; };
      const cyl = (rad, h, y, m) => {
        for (const [t0, t1] of arcs) { const geo = new THREE.CylinderGeometry(rad, rad, h, 48, 1, true, Math.PI / 2 - t1, t1 - t0); const me = new THREE.Mesh(geo, m); me.position.set(C.x, y, C.z); g.add(me); }
      };
      cyl(R, H, cy, mat(b.col, b.kind === "shield" ? 0.1 : 0.07));
      const bands = b.kind === "hack" ? 7 : b.kind === "battery" ? 5 : 3;
      for (let i = 0; i < bands; i++) cyl(R + 0.2, 1.1, b.y0 + 6 + (i * (H - 12)) / Math.max(1, bands - 1), mat(b.kind === "battery" ? 0xff6a5a : b.col, 0.5));
      if (b.kind === "shield") { const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(b.col, 0.09)); dome.scale.y = Math.min(0.9, 40 / R + 0.35); dome.position.set(C.x, b.y0 + H, C.z); g.add(dome); }
      if (b.kind === "vent") for (const s of [-1, 1]) {
        const a = b.gapA + s * (b.gapHalf + 0.4 / R * 2), post = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, H, 10, 1, true), mat(0x5aff7a, 0.5));
        post.position.set(C.x + Math.cos(a) * R, cy, C.z + Math.sin(a) * R); g.add(post);
      }
      w.scene.add(g);
      // 목표
      const cnt = (n) => this._cnt(n), P = b.pts, objs = b.objs;
      const pylon = (a, p) => { const hgt = Math.max(2, p.y - w.h(p.x, p.z)), m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, hgt, 8), new THREE.MeshLambertMaterial({ color: 0x2c3440 })); m.position.y = -hgt / 2; a.model.add(m); };
      if (b.kind === "shield") P.forEach((p, i) => { const a = this._wpActor(p, `${b.on} ${i + 1}`, Math.round(150 * lvl), b.col); a.wi = i; pylon(a, p); objs.push(a); });
      else if (b.kind === "battery") P.forEach((p, i) => { const t = c.spawnTurret(p.x, p.z, 1, { name: `${b.on} ${i + 1}`, hp: Math.round(190 * lvl), range: 95 }); objs.push(t); });
      else if (b.kind === "hack") { b.orb = this._orb(b.tp, 0x5affc8, 6); const hgt = Math.max(2, b.tp.y - w.h(b.tp.x, b.tp.z)), m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1, hgt, 8), new THREE.MeshLambertMaterial({ color: 0x2c3440 })); m.position.set(b.tp.x, b.tp.y - hgt / 2, b.tp.z); w.scene.add(m); this.gfx.push(m); }
      b.total = b.kind === "hack" ? 1 : objs.length || 1;
      // 지키는 적: 목표 둘레 드론 + 포탑 (작전·단계에 따라 늘어난다)
      const G = [], at = (p, r) => this._barOpenAt(p.x + this.rr(-r, r), p.z + this.rr(-r, r), this.rr(10, 22)) || p.clone();
      const drone = (p, n) => { for (let i = 0; i < n; i++) { const q = at(p, 20), a = c.spawnBot({ kind: rolePick("drone", tierOf(this), this.R()), team: 1, pos: q, temp: true, hpScale: lvl }); if (a) { if (a.ai) a.ai.home = p.clone(); G.push(a); } } };
      const tur = (p, n, off) => { for (let i = 0; i < n; i++) { const q = this._barOpenAt(p.x + this.rr(-off, off), p.z + this.rr(-off, off), 0) || p; const t = c.spawnTurret(q.x, q.z, 1, { name: "방어 포탑", hp: Math.round(140 * lvl), range: 85 }); G.push(t); } };
      if (b.kind === "shield") { for (const p of P) drone(p, cnt(1.2)); tur(P[Math.floor(P.length / 2)], 1 + (k5 >= 3 ? 1 : 0), 16); }
      else if (b.kind === "battery") { for (const p of P) drone(p, 1); drone(P[0], cnt(1)); }
      else if (b.kind === "hack") { drone(b.tp, cnt(2)); tur(b.tp, 1, 18); }
      else { const gp = b.gp; tur(gp, 2, 22); drone(gp, cnt(1.6)); }
      b.guards = G;
      this._push(objs.concat(G));
      if (this.comms) this.comms.ev("gate", { kind: b.kind, last: b.last && b.kind === "shield" });
      else this._say([`${b.nm}가 ${this.st.name}를 감쌌다.`, b.kind === "vent" ? "벽 둘레의 출입구로 들어가라." : b.kind === "hack" ? `${b.on} 곁에서 해킹이 끝날 때까지 버텨라.` : `${b.on}을 모두 부숴라.`]);
      this.s.hud.toast(`${b.nm} — ${b.kind === "vent" ? "출입구로 기동" : b.kind === "hack" ? `${b.on} 해킹` : `${b.on} ${objs.length}기 파괴`}`, b.css, 2.6, 24);
    },
    gateBlocked() { return !!this.bar && !this.bar.open; },
    // 장벽 때문에 막힌 동안 이동 목표: { pos, label, color }
    gateGoal() {
      const b = this.bar; if (!b || b.open || this.phase !== "rest" || !this.me) return null;
      const me = this.me.pos; let best = null, bd = 1e9;
      if (b.kind === "shield" || b.kind === "battery") {
        for (const a of b.objs) if (a.alive) { const d = a.pos.distanceTo(me); if (d < bd) { bd = d; best = a.pos; } }
        const dn = b.objs.filter((a) => !a.alive).length;
        return best ? { pos: best, label: `${b.on} ${dn}/${b.objs.length}`, color: b.css } : null;
      }
      if (b.kind === "hack") return { pos: b.tp, label: `${b.on} ${Math.floor((100 * b.prog) / b.T)}%`, color: "#5affc8" };
      return { pos: b.gp, label: b.nm === "" ? "출입구" : "출입구", color: "#5aff7a" };
    },
    _barText() {
      const b = this.bar; if (!b || b.open) return "";
      if (b.kind === "hack") return `${b.on} 해킹 ${Math.floor((100 * b.prog) / b.T)}%`;
      if (b.kind === "vent") return `${b.nm} 출입구`;
      return `${b.on} ${b.objs.filter((a) => !a.alive).length}/${b.objs.length}`;
    },
    // 진행 막대 (0..1)
    _barFrac() { const b = this.bar; if (!b) return 0; return b.kind === "hack" ? b.prog / b.T : b.kind === "vent" ? 0 : b.objs.filter((a) => !a.alive).length / Math.max(1, b.objs.length); },
    // 장벽 풀기: 1.6초에 걸쳐 서서히 사라진다 (quick: 곧바로 — 교전이 먼저 시작됐을 때)
    _barOpen(quick) {
      const b = this.bar; if (!b || b.open) return;
      b.open = true; b.fade = quick ? 1 : 0;
      if (b.orb) b.orb.visible = false;
      for (const a of b.guards) if (a.alive) { a.remoteKill = true; this.combat.kill(a, null); }
      if (!quick) {
        this.s.hud.toast(`${b.nm} 해제 — 길이 열렸다`, b.css, 2, 24); this.s.game.sound.play("lap");
        this.combat.fx.ring(b.C.clone().setY(this.s.world.h(b.C.x, b.C.z) + 4), b.col, b.R * 0.8, 1.2);
        if (this.comms) this.comms.ev("open");
      }
      if (quick) this._barFree();
    },
    _barFree() {
      const b = this.bar; if (!b) return;
      const col = this.s.world.col;
      if (b.boxes.length) { const S = new Set(b.boxes); col.dyn = col.dyn.filter((c) => !S.has(c)); b.boxes.length = 0; }
      if (b.g) { this.s.world.scene.remove(b.g); b.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); for (const m of b.mats) m.dispose(); b.g = null; }
      this.bar = null;
    },
    // 장벽에 닿았나 (충돌 피해를 빼는 데): 점 p 에서 장벽 충돌 상자까지 r m 안
    _barNear(p, r) {
      const b = this.bar; if (!b || !b.boxes.length || b.off) return false;
      const col = this.s.world.col;
      for (const c of b.boxes) if (col._dist(c, p) < r) return true;
      return false;
    },
    // 매 프레임 (이동 단계): 부드러운 맥동 · 해제 조건 · 사라지는 중
    _barTick(dt) {
      const b = this.bar; if (!b) return;
      const t = this.s.time;
      if (b.open) {
        b.fade = Math.min(1, b.fade + dt / GATE.fade);
        const k = b.fade * b.fade * (3 - 2 * b.fade);
        for (const m of b.mats) m.opacity = m.userData.o * (1 - k);
        if (b.fade > 0.45 && !b.off) { b.off = true; for (const c of b.boxes) c.off = true; }   // 막이 반쯤 걷히면 벽도 비킨다
        if (b.fade >= 1) this._barFree();
        return;
      }
      b.t += dt;
      const pulse = 0.93 + 0.07 * Math.sin(t * 1.1);   // 느린 맥동 (1초에 한 번보다 느리게, 변화 7%)
      for (const m of b.mats) m.opacity = m.userData.o * pulse;
      for (const a of b.objs) if (a.alive && a.core) { a.core.rotation.y += dt * 1.4; a.ring.rotation.z += dt * 0.8; a.ring2.rotation.y += dt * 0.6; }
      const me = this.me;
      if (b.kind === "shield" || b.kind === "battery") { if (this.auth && b.objs.every((a) => !a.alive)) this._barOpen(); return; }
      if (b.kind === "hack") {
        if (b.orb) { b.orb.userData.ring.rotation.z += dt * (0.4 + 2 * b.prog / b.T); b.orb.userData.s.material.opacity = 0.06 + 0.2 * (b.prog / b.T); }
        if (!this.auth) return;
        const near = this._xAnyNear(b.tp, GATE.hackR, 24);
        b.prog = near ? Math.min(b.T, b.prog + dt) : Math.max(0, b.prog - dt * 0.4);
        if (near && !b.half && b.prog > b.T * 0.45) { b.half = true; const q = this._barOpenAt(b.tp.x + 60 * Math.cos(b.a0), b.tp.z + 60 * Math.sin(b.a0), 16) || b.tp; const G = []; for (let i = 0; i < this._cnt(2); i++) { const a = this.combat.spawnBot({ kind: "grunt", team: 1, pos: q.clone(), temp: true, hpScale: this.lvl }); if (a) { a.ai.home = b.tp.clone(); G.push(a); } } b.guards.push(...G); this._push(G); this.s.hud.toast("적 증원 접근 — 단말을 지켜라", "#ff8a3a", 1.4, 22); }
        if (b.prog >= b.T) this._barOpen();
        return;
      }
      // vent: 누구든 벽 안(출입구를 지나)에 들어서면 벽이 풀린다
      if (this.auth) for (const q of this._pilots()) if (Math.hypot(q.x - b.C.x, q.z - b.C.z) < b.R - 9) { this._barOpen(); break; }
    },

    // ── 구역 이벤트 ──
    _evtPlan() {
      this._evtOff(); this.evt = null;
      const st = this.st, F = this.camp && GATE_FAC[this.camp.id];
      if (!F || this.si < 1 || !st || st.last || st.surf || st.surfA || !["fight", "destroy", "chain", "hold", "seize"].includes(st.type)) return;
      const PL = plotOf(this.camp.id, this.op.n);
      if (PL && !st.evt) return;   // 줄거리가 사건을 정한 단계에만
      const kind = PL ? st.evt : F.evtOrder[(this.si + this.op.n) % F.evtOrder.length];
      this._rngS(8600 + this.si);
      this.evt = { kind, nm: F.evt[kind], css: F.css, t: 0, step: 0, on: false, done: false, fx: [], local: [], ang: this.rr(0, Math.PI * 2), n: 0 };
    },
    _evtStart() {
      const e = this.evt; if (!e || e.on) return;
      e.on = true; e.t = 0;
      const C = this.target, z = this.zones && this.st.zi !== undefined ? this.zones[this.st.zi] : null, zr = (z && z.r) || 30, c = this.combat;
      if (e.kind === "trap") {
        for (let i = 0; i < 3; i++) {
          const a = e.ang + (i * Math.PI * 2) / 3, q = this._barOpenAt(C.x + Math.cos(a) * zr * 1.1, C.z + Math.sin(a) * zr * 1.1, 0);
          if (!q) continue;
          const t = c.spawnTurret(q.x, q.z, 1, { name: "함정 포탑", hp: Math.round(130 * this.lvl), range: 90 });
          t.invulnerable = true; t.targetable = false; t.ai.range = 0.001; t.model.scale.setScalar(0.3); t.rise = 0;
          e.local.push(t);
        }
      } else if (e.kind === "rescue") {
        const q = this._barOpenAt(C.x + Math.cos(e.ang) * zr * 0.9, C.z + Math.sin(e.ang) * zr * 0.9, 9) || C.clone().setY(this.s.world.h(C.x, C.z) + 10);
        e.pt = q; e.orb = this._orb(q, 0x8cff4a, 7); e.prog = 0;
      }
    },
    _evtTick(dt) {
      const e = this.evt; if (!e || !e.on || e.done) return;
      e.t += dt;
      const me = this.me, w = this.s.world, c = this.combat, C = this.target, z = this.zones && this.st.zi !== undefined ? this.zones[this.st.zi] : null, zr = (z && z.r) || 30;
      const say = (t) => { this.s.hud.toast(`${e.nm}${t ? " — " + t : ""}`, e.css, 2.2, 24); if (this.comms) this.comms.ev("evt", { kind: e.kind }); };
      if (e.kind === "drop") {
        if (e.step === 0 && e.t > 14) {
          e.step = 1; const a = e.ang, p = C.clone(); p.x += Math.cos(a) * zr * 1.4; p.z += Math.sin(a) * zr * 1.4; p.y = w.h(p.x, p.z);
          const n0 = this.gfx.length; this._pillar(p, 0xffa63a, false, this.gfx); e.fx = this.gfx.slice(n0); say("낙하 지점 표시");
        } else if (e.step === 1 && e.t > 22) {
          e.step = 2; e.done = true; if (this.auth) this._reinforce();
          const S = new Set(e.fx); for (let i = this.gfx.length - 1; i >= 0; i--) if (S.has(this.gfx[i])) this.gfx.splice(i, 1);
          this._dispose(e.fx);
        }
      } else if (e.kind === "barrage") {
        const T0 = [9, 19, 29];
        if (e.n < 3 && e.t > T0[e.n] && me.alive && !this.out) {
          e.n++;
          const p = new V3(me.pos.x + this.rr(-9, 9), 0, me.pos.z + this.rr(-9, 9)); p.y = (this.tight ? this._xFloor(p.x, p.z) : w.h(p.x, p.z)) + 0.8;
          const ring = new THREE.Mesh(new THREE.RingGeometry(13.2, 14, 40), new THREE.MeshBasicMaterial({ color: 0xff7a3a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, fog: false }));
          const disc = new THREE.Mesh(new THREE.CircleGeometry(13.2, 40), new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
          for (const m of [ring, disc]) { m.rotation.x = -Math.PI / 2; m.position.copy(p); w.scene.add(m); }
          disc.scale.setScalar(0.05); e.fx.push({ ring, disc, p, t: 0 });
          if (e.n === 1) say("바닥 표시 밖으로");
        }
        for (const f of e.fx) {
          f.t += dt; const k = Math.min(1, f.t / 2.6);
          f.disc.scale.setScalar(Math.max(0.05, k)); f.disc.material.opacity = 0.28 * k;   // 천천히 차오른다 (깜빡임 없음)
          if (f.t >= 2.6 && !f.hit) {
            f.hit = true; c.fx.ring(f.p, 0xffa060, 18, 0.7);
            if (me.alive && !this.out && Math.hypot(me.pos.x - f.p.x, me.pos.z - f.p.z) < 14 && me.pos.y - f.p.y < 40) c.damage(me, Math.round(me.maxHp * 0.15), null, f.p);
          }
          if (f.t >= 3.4) { f.dead = true; for (const m of [f.ring, f.disc]) { w.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }
        }
        e.fx = e.fx.filter((f) => !f.dead);
        if (e.n >= 3 && !e.fx.length) e.done = true;
      } else if (e.kind === "trap") {
        for (const t of e.local) {
          if (!t.alive) continue;
          if (t.rise === 0 && (e.t > 11 || (me.alive && me.pos.distanceTo(t.pos) < 55))) { t.rise = 0.001; if (!e.said) { e.said = true; say("숨은 포탑 기동"); } }
          if (t.rise > 0 && t.rise < 1) { t.rise = Math.min(1, t.rise + dt / 1.4); t.model.scale.setScalar(0.3 + 0.7 * t.rise); if (t.rise >= 1) { t.invulnerable = false; t.targetable = true; t.ai.range = 90; } }
        }
        if (e.said && e.local.every((t) => !t.alive || t.rise >= 1)) e.done = true;
      } else if (e.kind === "rescue") {
        if (!e.pt) { e.done = true; return; }
        if (e.orb) { e.orb.userData.ring.rotation.z += dt * 1.2; e.orb.userData.s.material.opacity = 0.06 + 0.2 * (e.prog / 5); }
        if (e.t > 3 && !e.said) { e.said = true; say("가까이 붙어 구조"); }
        const near = me.alive && !this.out && me.pos.distanceTo(e.pt) < 20;
        e.prog = near ? Math.min(5, e.prog + dt) : Math.max(0, e.prog - dt * 0.5);
        if (e.prog >= 5) {
          e.done = true; if (e.orb) e.orb.visible = false;
          this._give(120, `${e.nm} 완료`); me.hp = Math.min(me.maxHp, me.hp + me.maxHp * 0.25); c.fx.ring(e.pt, 0x8cff4a, 14, 0.9); this.s.game.sound.play("pickup");
        }
      }
    },
    _evtOff() {
      const e = this.evt; if (!e) return;
      if (e.fx) for (const f of e.fx) { if (f && f.ring) for (const m of [f.ring, f.disc]) { this.s.world.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }
      e.fx = [];
      for (const t of e.local || []) if (t.alive) { t.remoteKill = true; this.combat.kill(t, null); }
      e.local = []; e.done = true;
    },
  });
}
