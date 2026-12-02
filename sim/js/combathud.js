// 전투 HUD: 조준선·락온·명중 표시·피격 방향·적/아군 표시·체력/무장·레이더·점수판 (전투 상태는 combat.js 가 관리)
// 화면 전체 색 효과(피격 번쩍임 등)는 feel.js 담당 — 여기서는 계기 요소만 그린다
import * as THREE from "../vendor/three.module.min.js";
import { ITEMS, ITEM_SLOTS, TEAM_CSS, DODGE } from "./combat.js";
import { clamp } from "./config.js";
import { HC, INK } from "./hud.js";

const _a = new THREE.Vector3();
const _s = {};
const LOCK_T = 0.7;
const PLATE = "rgba(12,18,32,0.7)";

// 보스 등장 컷신: 위아래 검은 띠, 경고 문구, 비스듬한 이름 카드(옆에서 미끄러져 들어옴), 차오르는 체력바
// 기체·구조물 표시 거리(m, 보스 제외): 이보다 멀면 화면에 꺾쇠·이름·거리를 그리지 않는다 (레이더·미니맵에는 그대로)
export const MARK_R = 200;
// 거리별 적 표식(사용자 결정): 가까운 적은 실루엣만, 80m 밖은 머리 위 작은 빨간 마름모, 화면 밖은 가장자리 작은 화살표
// 깜빡임 금지 — 경계 거리에서는 부드럽게 나타나고 사라진다
const FAR_IN0 = 70, FAR_IN1 = 90;          // 마름모가 서서히 나타나는 구간(m)
const FAR_OUT0 = 380, FAR_OUT1 = 420;      // 너무 먼 적은 서서히 사라진다 (레이더에는 그대로)
const EDGE_N = 6;                          // 화면 밖 화살표 최대 수(가까운 순)
const FAR_COL = "#ff4d4d";
const _m = {}, _ep = {};
const _edge = Array.from({ length: EDGE_N }, () => ({ d: 0, ang: 0 }));
let _edgeN = 0;

export function drawBossCut(h, k) {
  const g = h.g, u = h.u, W = h.W, H = h.H, e = Math.min(1, k.t / 0.35), bar = H * 0.13 * e, a = k.a;
  g.fillStyle = "#000"; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar);
  const col = k.mid ? "#ffb02e" : "#ff3d4d";
  if (Math.floor(k.t * 4) % 2 === 0) h.text("⚠ WARNING ⚠", W / 2, bar + 34 * u, { size: 22, align: "center", color: col });
  // 이름 카드: 0.4초부터 왼쪽에서 들어와 멈추고, 끝나기 직전 오른쪽으로 빠진다
  const inK = clamp((k.t - 0.4) / 0.35, 0, 1), outK = clamp((k.t - (k.dur - 0.35)) / 0.35, 0, 1);
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const off = (1 - ease(inK)) * -W * 0.7 + ease(outK) * W * 0.7;
  if (inK > 0) {
    const cy = H * 0.64, bh = 92 * u, skew = 26 * u;
    g.save(); g.translate(off, 0);
    h.fade(0.9);
    g.beginPath(); g.moveTo(-20, cy - bh / 2); g.lineTo(W + 20, cy - bh / 2 - skew); g.lineTo(W + 20, cy + bh / 2 - skew); g.lineTo(-20, cy + bh / 2); g.closePath();
    g.fillStyle = "rgba(8,10,20,0.86)"; g.fill();
    g.fillStyle = col; g.fillRect(-20, cy + bh / 2 - 5 * u, W + 40, 5 * u);   // 아래 색 띠
    h.fade(1);
    const spread = (1 - ease(inK)) * 18;                                   // 자간이 좁혀지며 자리 잡는 이름
    h.text(`${k.mid ? "MID BOSS" : "BOSS"}${k.sub && k.sub !== "보스" && k.sub !== "중간 보스" ? " · " + k.sub : ""}`, W / 2, cy - 22 * u - skew / 2, { size: 14, align: "center", color: col });
    g.save(); if (g.letterSpacing !== undefined) g.letterSpacing = `${spread * u}px`;
    h.text(k.name, W / 2, cy + 18 * u - skew / 2, { size: 40, align: "center", color: "#fff" });
    g.restore();
    const bw = Math.min(520 * u, W * 0.6), fill = clamp((k.t - 0.9) / 1.2, 0, 1);
    h.bar(W / 2 - bw / 2, cy + 32 * u - skew / 2, bw, 10 * u, (a.hp / a.maxHp) * fill, col);
    g.restore();
  }
  h.fade(1);
  if (k.t > 0.6) h.text(`${h.keyName("fire", "레이저 버튼", true)} 건너뛰기`, W - 18 * u, H - bar + 22 * u > H - 8 ? H - 12 * u : H - bar - 10 * u, { size: 12, align: "right", color: "#9aa8bc" });
}

// 보스 체력바: 위 가운데 넓게 (살아 있는 보스 모두, 위에서 아래로 쌓는다)
function bossBars(c, h) {
  const u = h.u, L = h.L, W = h.W;
  let y = L.subY + 30 * u;
  for (const a of c.actors) {
    if (!a.alive || !a.bossBar || !a.targetable) continue;
    const bw = Math.min(460 * u, W * 0.5), x = W / 2 - bw / 2, col = a.bossBar.mid ? "#ffb02e" : "#ff3d4d", k = a.hp / a.maxHp;
    h.text(`${a.bossBar.mid ? "중간 보스" : "BOSS"} · ${a.name}`, W / 2, y, { size: 14, align: "center", color: col });
    h.plate(x - 6 * u, y + 6 * u, bw + 12 * u, 20 * u, { fill: "rgba(10,14,28,0.92)", accent: col, skew: 0.12 });
    h.segbar(x + 8 * u, y + 10 * u, bw - 14 * u, 12 * u, k, 20, col);
    h.text(`${Math.ceil(k * 100)}%`, x + bw + 14 * u, y + 17 * u, { size: 12, base: "middle", mono: true, color: "#fff" });
    y += 44 * u;
  }
}

export function drawCombatHud(c, h, o = {}) {
  if (c.s.mode.cut) return drawBossCut(h, c.s.mode.cut);
  if (h.lvl === "off") return;
  const g = h.g, u = h.u, H = h.H, s = c.s, cam = s.camera, p = c.player;
  const full = h.lvl === "full";
  h.fade(1);

  if (c.hurts.length) hurtArcs(c, h);
  if (c.radio && !(s.cfg.radio && s.mode.state === "run" && s.cfg.radio.some(([at]) => s.mode.time >= at && s.mode.time < at + 4.5))) enemyRadio(c, h);   // 스토리 무전과 겹치면 미룬다
  if (p.stunT > 0) h.banner("EMP — 조종 불능", H * 0.45, "#b8c8ff", 22);

  // 적·아군 표시
  const locked = c.lockT >= LOCK_T;
  const focal = H / (2 * Math.tan((cam.fov * Math.PI) / 360));
  _edgeN = 0;
  for (const a of c.actors) { if (a.noTarget) continue;   // 보스 부위: 사각 표시·이름표 없음
    if (!a.alive || a === p || !a.targetable || a.cloaked) continue;   // 은신한 스텔스기는 표시하지 않는다
    const d = a.pos.distanceTo(cam.position);
    const enemy = c.hostile(p, a) || !p.alive && (c.ffa ? !(a.squad && a.squad === p.squad) : a.team !== p.team);
    const isLock = a === c.lock, isAim = a === c.aim;
    if (enemy && !isLock && !isAim) { farMark(c, h, a, d, focal); continue; }   // 조준·락온 중이 아닌 적: 거리별 표식
    if (d > MARK_R && !isLock && !isAim && !a.bossBar && a.botKind !== "boss") continue;   // 화면 표시는 200m 이내만 (조준·락온 중인 표적과 보스는 예외 — 보스는 늘 위치 표시)
    if (!enemy && !full) continue;
    const big = a.kind === "core" || a.kind === "turret" || a.botKind === "boss" || a.botKind === "gunship" || a.kind === "prop";
    const col = enemy ? (isLock && locked ? "#ff3030" : isAim ? "#ffd24a" : c.multi ? TEAM_CSS[a.team] : "rgba(255,96,96,0.95)") : "rgba(96,174,255,0.9)";
    const isBoss = enemy && (a.bossBar || a.botKind === "boss");
    const b = h.bracket(a.pos, cam, a.radius * 1.15, col, d < 90 || big || isAim || isLock || a.isPilot ? a.name : null);
    if (!b) { if (isBoss) h.marker(a.pos, cam, a.bossBar && a.bossBar.mid ? "#ffb02e" : "#ff3d4d", a.name || "보스", d); continue; }   // 화면 밖 보스: 가장자리에 방향·거리
    if (isBoss && d > 90) h.text(`${Math.round(d)}m`, b.x, b.y + b.px + 20 * u, { size: 12, align: "center", color: "#ff8a8a" });
    if (enemy && a.rk && (d < 140 || isAim || isLock)) {   // 계급 색 마름모: 병 노랑 · 부사관 초록 · 장교 파랑 · 고위 장교 빨강
      const r = 7 * u, x = b.x - b.px - 3 * u, y = b.y - b.px - 3 * u;
      g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); h.fill2(a.rk.css, 2);
    }
    if (enemy || big) h.bar(b.x - b.px, b.y + b.px + 5 * u, b.px * 2, 4 * u, a.hp / a.maxHp, enemy ? "#ff5a5a" : "#5aa9ff");
    if (isLock && enemy) lockRing(h, b, clamp(c.lockT / LOCK_T, 0, 1), s.time);
  }

  if (_edgeN) edgeArrows(h);

  // 아이템 표지: 가까운 아이템에 아이콘·이름·거리 (칸이 가득 차 못 집는 것은 흐리게)
  if (p.alive) for (const pk of c.pickups) {
    if (!pk.active) continue;
    const d = pk.pos.distanceTo(cam.position);
    if (d > 110 || d < 4) continue;
    const sp = h.project(pk.pos, cam, h._s);
    if (!sp.on) continue;
    const it = ITEMS[pk.type], col = "#" + it.color.toString(16).padStart(6, "0"), can = c.canTake(p, pk.type);
    const r = clamp(520 / d, 9, 20) * u, x = sp.x, y = sp.y - clamp(900 / d, 14, 46) * u;
    h.fade(can ? (d > 80 ? (110 - d) / 30 : 1) : 0.35);
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = "rgba(10,16,30,0.82)"; g.fill();
    g.lineWidth = 2.5 * u; g.strokeStyle = col; g.stroke();
    h.text(it.icon, x, y + 1 * u, { size: r / u * 1.05, align: "center", base: "middle", color: col, shadow: false });
    if (d < 60 && full) h.text(can ? `${it.name} ${d.toFixed(0)}m` : "칸 가득", x, y - r - 5 * u, { size: 11, align: "center", color: col });
    h.fade(1);
  }

  // 미사일 표지: 나를 노리는 것은 빨간 경고, 내가 쏜 것은 작은 주황 표시
  for (const m of c.missiles) {
    const mine = m.owner === p, atMe = m.target === p;
    if (!mine && !atMe) continue;
    const d = m.pos.distanceTo(cam.position);
    if (atMe) { if (Math.floor(s.time * 10) % 2 || d > 60) h.marker(m.pos, cam, "#ff3030", "미사일", d); }
    else {
      const sp = h.project(m.pos, cam, h._s);
      if (!sp.on || d < 6) continue;
      const r = clamp(260 / d, 4, 10) * u;
      g.beginPath(); g.moveTo(sp.x, sp.y - r); g.lineTo(sp.x + r, sp.y); g.lineTo(sp.x, sp.y + r); g.lineTo(sp.x - r, sp.y); g.closePath();
      h.stroke2("#ffa030", 2 * u);
    }
  }

  if (c.skill && c.skill.marks.length) lockMarks(c, h);
  if (p.alive) reticle(c, h);
  status(c, h);

  bossBars(c, h);

  if (c.warn > 0 && Math.floor(s.time * 8) % 2) h.banner("⚠ 미사일 접근", H * 0.72, HC.warn, 20);
  // 저격 조준 경고: 조준선이 고정되기 전에 옆으로 피하거나 고속 회피
  if (c.snipeOnMe > 0 && p.alive) {
    const k = c.snipeOnMe, fr = c.snipeFrom;
    if (k > 0.75 || Math.floor(s.time * 10) % 2) h.banner(k > 0.75 ? "⚠ 저격 — 지금 회피!" : "⚠ 저격 조준", H * 0.66, k > 0.75 ? "#ff3050" : "#ff8a8a", k > 0.75 ? 20 : 17);
    if (fr && fr.alive) h.marker(fr.pos, cam, "#ff3050", fr.name || "저격기", fr.pos.distanceTo(p.pos));
  }
  if (!p.alive) h.banner(`격추됨 — ${Math.max(0, p.respawnT || 0).toFixed(1)}초 후 재출격`, H * 0.4, HC.warn, 24);

  if (h.vis("radar") && o.radar !== false) drawRadar(c, h, o.radarRange || 160);   // 기지전은 자체 전장 지도를 그린다
  if (s.game.input.isHeld("score")) drawBoard(c, h);
  if (c.skill && (c.skill.active || c.skill.flashT > 0 || c.skill.glitchT > 0)) skillScreen(c, h);
  if (c.skill && c.skill.banner) skillBanner(c, h);
  g.globalAlpha = h.opacity;
}

// 거리별 적 표식 (조준·락온 중이 아닌 적)
// 가까우면 실루엣만(큰 구조물은 체력바만), 80m 밖은 머리 위 작은 빨간 마름모(멀수록 조금 작게, 보스는 조금 크게),
// 화면 밖이면 가장자리 화살표 후보로 모은다(가까운 순 EDGE_N 개). 보스는 화면 밖에서 이름·거리 표지를 따로 쓴다
function farMark(c, h, a, d, focal) {
  const g = h.g, u = h.u, cam = c.s.camera;
  const boss = !!(a.bossBar || a.botKind === "boss");
  if (a.radarHide && !boss) return;                                   // 숨은 발견물은 위치를 알려 주지 않는다
  h.project(a.pos, cam, _m);
  if (!_m.on) {
    if (boss) { h.marker(a.pos, cam, a.bossBar && a.bossBar.mid ? "#ffb02e" : "#ff3d4d", a.name || "보스", d); return; }   // 화면 밖 보스: 가장자리에 방향·거리
    if (d > FAR_OUT1) return;
    // 가까운 순으로 EDGE_N 개만 남긴다 (고정 칸에 삽입 — 프레임마다 할당 없음)
    let i = _edgeN < EDGE_N ? _edgeN++ : EDGE_N;
    if (i === EDGE_N) { if (d >= _edge[EDGE_N - 1].d) return; i = EDGE_N - 1; }
    while (i > 0 && _edge[i - 1].d > d) { _edge[i].d = _edge[i - 1].d; _edge[i].ang = _edge[i - 1].ang; i--; }
    _edge[i].d = d; _edge[i].ang = h._dirAngle(_m);
    return;
  }
  const big = a.kind === "core" || a.kind === "turret" || a.botKind === "gunship" || a.kind === "prop";
  const rpx = clamp((a.radius * 1.15 / Math.max(d, 0.5)) * focal, 2 * u, h.H * 0.4);   // 화면상 반지름
  const kIn = clamp((d - FAR_IN0) / (FAR_IN1 - FAR_IN0), 0, 1);
  // 가까운 큰 구조물(포탑·코어 등): 꺾쇠 없이 얇은 체력바만 — 마름모로 넘어가며 같이 흐려진다
  if (big && kIn < 1 && a.hp < a.maxHp) {
    h.fade(1 - kIn);
    h.bar(_m.x - rpx, _m.y + rpx + 5 * u, rpx * 2, 3 * u, a.hp / a.maxHp, "#ff5a5a");
  }
  if (kIn <= 0) return;
  const kOut = boss ? 1 : clamp((FAR_OUT1 - d) / (FAR_OUT1 - FAR_OUT0), 0, 1);
  if (kOut <= 0) return;
  const far = clamp((d - FAR_IN1) / 220, 0, 1);
  const r = Math.max(3.5, (5.5 - 1.5 * far) * u * (boss ? 1.45 : big ? 1.15 : 1));   // 반폭: 대략 7~11px
  const x = _m.x, y = _m.y - Math.min(rpx, 40 * u) - r - 5 * u;
  h.fade(kIn * kOut);
  g.beginPath(); g.moveTo(x, y - r * 1.15); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.15); g.lineTo(x - r, y); g.closePath();
  h.fill2(boss && a.bossBar && a.bossBar.mid ? "#ffb02e" : FAR_COL, 1.6);
  if (boss) h.text(`${Math.round(d)}m`, x, y - r - 6 * u, { size: 11, align: "center", color: "#ff8a8a" });
  h.fade(1);
}

// 화면 밖 적: 가장자리에 작은 붉은 화살표 (가까울수록 진하고 조금 크게, 글자 없음)
function edgeArrows(h) {
  const u = h.u;
  for (let i = 0; i < _edgeN; i++) {
    const o = _edge[i], k = clamp((o.d - 60) / 260, 0, 1), e = h.edgePt(o.ang, _ep);
    h.fade(0.95 - 0.45 * k);
    h.chevron(e.x, e.y, o.ang, (11 - 3 * k) * u, FAR_COL, 2);
  }
  h.fade(1);
}

// 피격 방향: 화면 중심 둘레의 붉은 호. 방향마다 하나씩, 피해가 클수록 넓고 굵게
// 쏜 기체가 살아 있으면 호가 그 기체를 따라 돌고(combat.js), 화면 밖이면 가장자리에 공격자 화살표·거리, 뒤쪽이면 "후방" 표시
function hurtArcs(c, h) {
  const g = h.g, u = h.u, L = h.L, cam = c.s.camera, p = c.player;
  for (const hu of c.hurts) {
    const k = clamp(hu.t, 0, 1), big = clamp(hu.amt / 40, 0, 1);
    h.project(hu.pos, cam, _s);
    // 뒤에서 온 공격은 화면 아래쪽(바로 뒤 = 6시)으로, 옆-뒤는 아래 좌우로 — 앞쪽은 화면상 방향 그대로
    const ang = _s.front ? h._dirAngle(_s) : Math.atan2(_s.vz * 0.8 - _s.vy * 0.3, _s.vx), R = Math.min(h.H * 0.3, 128 * u) + (1 - k) * 12 * u, half = 0.22 + big * 0.3, lw = (6 + big * 6) * u;
    const behind = !_s.front && _s.vz > 0 && Math.abs(_s.vx) < _s.vz * 1.2;   // 대략 뒤쪽 ±50°
    const hit = Math.max(0, 1 - (hu.age || 0) / 0.18);                          // 맞은 순간 바깥으로 튀었다 돌아온다
    const R2 = R + hit * 10 * u;
    h.fade(Math.min(1, k * 1.8));
    g.beginPath(); g.arc(L.cx, L.cy, R2, ang - half, ang + half);
    g.lineCap = "round"; g.lineWidth = lw + 5 * u; g.strokeStyle = INK; g.stroke();
    g.lineWidth = lw; g.strokeStyle = big > 0.6 ? "#ff2a2a" : "#ff4646"; g.stroke();
    // 안쪽을 향한 쐐기
    const ca = Math.cos(ang), sa = Math.sin(ang), r2 = R2 - lw * 0.5 - 7 * u, w = (7 + big * 5) * u;
    g.beginPath();
    g.moveTo(L.cx + ca * (r2 - (8 + big * 6) * u), L.cy + sa * (r2 - (8 + big * 6) * u));
    g.lineTo(L.cx + ca * r2 - sa * w, L.cy + sa * r2 + ca * w);
    g.lineTo(L.cx + ca * r2 + sa * w, L.cy + sa * r2 - ca * w);
    g.closePath();
    h.fill2("#ff4646", 2.5);
    // 바깥쪽 화살표: 공격자 쪽으로 (호 바로 바깥)
    const ro = R2 + lw * 0.5 + 12 * u;
    h.chevron(L.cx + ca * ro, L.cy + sa * ro, ang, (8 + big * 4) * u, big > 0.6 ? "#ff2a2a" : "#ff5a5a");
    if (behind && k > 0.3) h.text("후방!", L.cx + ca * (ro + 22 * u), L.cy + sa * (ro + 22 * u) + 4 * u, { size: 13, align: "center", color: "#ff6a5a" });
    // 공격자가 화면 밖이면 가장자리 표지 (이름·거리) — 맞고 1.5초 동안만
    if (hu.who && hu.who.alive && (hu.age || 0) < 1.5 && !_s.on && p) h.marker(hu.who.pos, cam, "#ff5a5a", hu.who.name || "공격", hu.who.pos.distanceTo(p.pos));
  }
  h.fade(1);
}

// 적 무전: 왼쪽에 짧은 한 줄 (적 AI 의 상태가 바뀔 때 — combat.js bark)
function enemyRadio(c, h) {
  const r = c.radio, g = h.g, u = h.u, L = h.L;
  const k = Math.min(1, r.t * 6, (3.4 - r.t) * 2.5);
  if (k <= 0) return;
  const w = Math.min(300 * u, h.W * 0.42), ph = 40 * u, x = L.l + (1 - Math.min(1, r.t * 5)) * -20 * u, y = h.H * 0.3;
  g.save(); g.globalAlpha = k * h.opacity;
  h.plate(x, y, w, ph, { accent: "#ff5a5a", fill: "rgba(28,8,12,0.78)", skew: 0.06 });
  // 지직거리는 무전 막대
  for (let i = 0; i < 4; i++) { const bh = (4 + Math.abs(Math.sin(r.t * 23 + i * 1.7)) * 9) * u; g.fillStyle = "#ff7a6a"; g.fillRect(x + 12 * u + i * 4 * u, y + ph / 2 - bh / 2, 2.5 * u, bh); }
  h.text(`적 무전 · ${r.who}`, x + 34 * u, y + 13 * u, { size: 10.5, base: "middle", bold: true, color: "#ff8a7a", shadow: false });
  h.text(`“${r.text}”`, x + 34 * u, y + 28 * u, { size: 13.5, base: "middle", color: "#fff", shadow: false });
  g.restore();
}

// 락온 진행: 네 쐐기가 표적으로 조여 들고, 완료되면 붉게 고정
function lockRing(h, b, k, time) {
  const g = h.g, u = h.u, done = k >= 1;
  const r = b.px * (2.3 - 1.1 * k) + 6 * u, rot = (1 - k) * 1.4 + Math.PI / 4, col = done ? "#ff3030" : HC.gold, w = 7 * u;
  if (done && Math.floor(time * 10) % 2) h.fade(0.55);
  for (let i = 0; i < 4; i++) {
    const a = rot + i * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    g.beginPath();
    g.moveTo(b.x + ca * r, b.y + sa * r);
    g.lineTo(b.x + ca * (r + 11 * u) - sa * w, b.y + sa * (r + 11 * u) + ca * w);
    g.lineTo(b.x + ca * (r + 11 * u) + sa * w, b.y + sa * (r + 11 * u) - ca * w);
    g.closePath();
    h.fill2(col, 2);
  }
  h.fade(1);
  g.beginPath(); g.arc(b.x, b.y, r - 3 * u, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
  h.stroke2(col, 2 * u);
  if (done) h.text("LOCK", b.x, b.y + r + 26 * u, { size: 13, align: "center", color: "#ff5050" });
}

// 조준선: 조준(적이 걸림)·락온·명중·과열 상태에 반응
function reticle(c, h) {
  const g = h.g, u = h.u, s = c.s, pl = s.player, p = c.player;
  _a.copy(pl.aimPos).addScaledVector(pl.aimDir, 80);
  h.project(_a, s.camera, _s);
  if (!_s.front) return;
  const x = _s.x, y = _s.y, t = s.time;
  const aim = !!c.aim, hot = !!p.overheated, lockK = c.lock ? clamp(c.lockT / LOCK_T, 0, 1) : 0, hit = clamp((c.hitMark || 0) / 0.32, 0, 1);
  const col = hot ? (Math.floor(t * 8) % 2 ? "#ff5a3a" : "#ffb347") : c.killMark > 0.8 ? "#ff3b3b" : hit > 0.5 ? (c.hitKind === "shield" ? "#bff4ff" : "#fff6c8") : aim ? "#ff6a3a" : "#ffffff";
  const gap = (aim ? 4.5 : 8) * u + hit * 3 * u, len = (aim ? 11 : 9) * u;

  g.save(); g.translate(x, y);
  if (hot) g.rotate(Math.PI / 4);
  g.beginPath();
  g.moveTo(gap, 0); g.lineTo(gap + len, 0); g.moveTo(-gap, 0); g.lineTo(-gap - len, 0);
  g.moveTo(0, gap); g.lineTo(0, gap + len); g.moveTo(0, -gap); g.lineTo(0, -gap - len);
  h.stroke2(col, 2.6 * u);
  g.restore();
  g.beginPath(); g.arc(x, y, 2.2 * u, 0, 7);
  h.fill2(col, 2);

  // 조준 중: 표적을 감싸는 회전 꺾쇠
  if (aim && !hot) {
    const r = 21 * u, rot = t * 2.4;
    g.beginPath();
    for (let i = 0; i < 4; i++) { const a = rot + i * Math.PI / 2; g.moveTo(x + Math.cos(a - 0.3) * r, y + Math.sin(a - 0.3) * r); g.arc(x, y, r, a - 0.3, a + 0.3); }
    h.stroke2("#ff6a3a", 2.4 * u);
  }
  // 락온 진행 호
  if (lockK > 0 && p.missiles > 0) {
    const done = lockK >= 1;
    g.beginPath(); g.arc(x, y, 29 * u, -Math.PI / 2, -Math.PI / 2 + lockK * Math.PI * 2);
    h.stroke2(done ? "#ff3030" : HC.gold, 2.4 * u);
    if (done && Math.floor(t * 6) % 2) h.text("미사일 준비", x, y - 38 * u, { size: 11, align: "center", color: "#ff5050" });
  }
  // 명중 표시(×): 맞는 순간 크게 튀었다가 조여든다. 피해가 클수록 크고, 연속 명중일수록 흰색→노랑→주황, 실드는 하늘색
  if (hit > 0 && !(c.killMark > 0.75)) {
    const big = clamp((c.hitAmt || 0) / 30, 0, 1), combo = (s.feel && s.feel.hitCombo) || 0;
    const pop = Math.pow(Math.max(0, hit - 0.7) / 0.3, 2);          // 처음 0.1초 동안 바깥으로 튐
    const r0 = (9 + pop * 7 + big * 3) * u, r1 = r0 + (12 + big * 7 + pop * 4) * u;
    const mc = c.hitKind === "shield" ? "#7fe6ff" : combo >= 8 ? "#ff9a3a" : combo >= 4 ? "#ffe14a" : "#ffffff";
    g.beginPath();
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a); g.moveTo(x + ca * r0, y + sa * r0); g.lineTo(x + ca * r1, y + sa * r1); }
    h.fade(Math.min(1, hit * 2.2));
    h.stroke2(mc, (3.6 + big * 1.8) * u);
    // HIT 글자 + 연속 명중 수
    h.text(combo >= 2 ? `HIT ×${combo + 1}` : "HIT", x + r1 + 6 * u, y - r1 * 0.55, { size: 13 + Math.min(5, combo * 0.5) + pop * 4, color: mc });
    h.fade(1);
  }
  damagePops(c, h);
  // 격파 표시: 붉은 큰 × 가 조여들고, 고리가 퍼지며, 아래에 이름과 연속 격파
  if (c.killMark > 0) killMarker(c, h, x, y);
  // 발열 게이지(조준선 아래 호)
  const heat = clamp(p.heat || 0, 0, 1), over = p.overT > 0;
  if (heat > 0.02 || hot || over) {
    const r = 36 * u, a0 = Math.PI * 0.78, a1 = Math.PI * 0.22;      // 왼아래 → 오른아래
    g.lineCap = "round";
    g.beginPath(); g.arc(x, y, r, a0, a1, true);
    g.lineWidth = 8 * u; g.strokeStyle = INK; g.stroke();
    g.lineWidth = 4.5 * u; g.strokeStyle = "rgba(255,255,255,0.2)"; g.stroke();
    const f = over ? 1 : heat;
    g.beginPath(); g.arc(x, y, r, a0, a0 - (a0 - a1) * f, true);
    g.lineWidth = 4.5 * u; g.strokeStyle = hot ? "#ff4a3a" : over ? HC.pink : heat > 0.7 ? HC.orange : HC.gold; g.stroke();
    if (hot) h.text("과열", x, y + r + 16 * u, { size: 12, align: "center", color: "#ff6b5a" });
    else if (over) h.text("과충전", x, y + r + 16 * u, { size: 11, align: "center", color: HC.pink });
  }
}

// 명중 지점에서 떠오르는 피해 숫자: 장갑에 막히면 회색, 실드는 하늘색, 마지막 한 방은 붉게
function damagePops(c, h) {
  if (!c.pops || !c.pops.length) return;
  const u = h.u, cam = c.s.camera;
  for (const q of c.pops) {
    h.project(q.pos, cam, _s);
    if (!_s.front) continue;
    const e = q.t / 0.9, rise = (20 + 34 * e) * u, out = clamp((1 - e) / 0.35, 0, 1);
    const size = (14 + clamp(q.amt / 4, 0, 12)) * (1 + q.bump * 0.45 + (q.t < 0.08 ? (0.08 - q.t) * 6 : 0));
    const col = q.kind === "shield" ? "#9fefff" : q.kind === "kill" ? "#ff5a4a" : q.kind === "armor" ? "#c9d3e2" : q.amt >= 20 ? "#ffd24a" : "#ffffff";
    h.fade(out);
    h.text(String(Math.max(1, Math.round(q.amt))), _s.x + q.dx * 26 * u * e, _s.y - rise, { size, align: "center", color: col });
  }
  h.fade(1);
}

const STREAK = ["", "", "더블 킬", "트리플 킬", "쿼드라 킬", "펜타 킬"];
function killMarker(c, h, x, y) {
  const g = h.g, u = h.u, dur = c.killBig >= 4 ? 1.6 : 1.1, e = clamp((dur - c.killMark) / dur, 0, 1);   // 0 → 1 진행
  const pop = clamp(e / 0.12, 0, 1), out = clamp((1 - e) / 0.3, 0, 1), sc = (c.killBig >= 4 ? 1.5 : c.killBig >= 2 ? 1.25 : 1);
  // 고리
  if (e < 0.5) {
    g.beginPath(); g.arc(x, y, (16 + e * 90) * u * sc, 0, Math.PI * 2);
    h.fade((1 - e / 0.5) * 0.8); h.stroke2("#ffcf4a", 2.5 * u);
  }
  // 굵은 붉은 × (안쪽에서 바깥으로 튀었다가 자리 잡는다)
  const r0 = (6 + (1 - pop) * 10) * u * sc, r1 = r0 + 15 * u * sc, rot = (1 - pop) * 0.6;
  g.beginPath();
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + rot + i * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a); g.moveTo(x + ca * r0, y + sa * r0); g.lineTo(x + ca * r1, y + sa * r1); }
  h.fade(out); h.stroke2("#ff3030", 4.4 * u);
  // 이름 + 연속 격파
  const ty = y + 52 * u;
  h.fade(out * pop);
  h.text(c.killBig >= 4 ? "보스 격파!" : "격추", x, ty, { size: c.killBig >= 4 ? 22 : 17, align: "center", color: "#ff5a4a" });
  h.text(c.killName, x, ty + 19 * u, { size: 12, align: "center", color: "#ffe0d6" });
  const st = c.killStreak >= 2 ? (STREAK[c.killStreak] || `${c.killStreak}연속 격추`) : "";
  if (st) h.text(st, x, ty + 40 * u, { size: 15 + Math.min(4, c.killStreak), align: "center", color: "#ffd24a" });
  h.fade(1);
}

// 체력·실드·미사일·아이템 상태판
function status(c, h) {
  const g = h.g, u = h.u, L = h.L, p = c.player, t = c.s.time;
  const w = L.statusW, x = L.statusRight ? L.statusX - w : L.statusX, yb = L.b, hh = 30 * u, y = yb - hh;
  h.plate(x, y, w, hh, { skew: 0.08, accent: "#ff9a3a", fill: PLATE });
  // 미사일 (체력은 아래 가운데 체력바로 옮겼다)
  const my = y + 8 * u, n = Math.max(4, p.missiles || 0);
  h.text("미사일", x + 11 * u, my + 7 * u, { size: 10, base: "middle", color: HC.dim, shadow: false });
  for (let i = 0; i < n; i++) {
    const mx = x + 48 * u + i * 13 * u, on = i < p.missiles;
    g.beginPath();
    g.moveTo(mx + 3 * u, my); g.lineTo(mx + 10 * u, my); g.lineTo(mx + 7 * u, my + 13 * u); g.lineTo(mx, my + 13 * u); g.closePath();
    g.fillStyle = on ? "#ff9a3a" : "rgba(255,255,255,0.14)"; g.fill();
    g.lineJoin = "round"; g.lineWidth = 2 * u; g.strokeStyle = INK; g.stroke();
  }
  // 지속 효과
  // 아이템 칸 2개: 지금 쓸 것은 크게·밝게, 다른 하나는 흐리게
  const sh = 40 * u, sy = y - sh - 7 * u, gap = 6 * u, sw = (w - gap) / 2, pop = Math.max(0, p.swapT || 0) / 0.35;
  for (let i = 0; i < ITEM_SLOTS; i++) {
    const type = p.items[i], it = type && ITEMS[type], on = !!it && i === p.sel, sx = x + i * (sw + gap), lift = on ? (3 + pop * 5) * u : 0;
    const col = it ? "#" + it.color.toString(16).padStart(6, "0") : "#5b6880";
    if (it && !on) h.fade(0.6);
    h.plate(sx, sy - lift, sw, sh, { skew: 0.1, fill: on ? "rgba(12,18,34,0.94)" : PLATE, accent: it ? col : null, stroke: on ? col : INK, lw: on ? 3 : 2.5 });
    if (it) {
      h.text(it.icon, sx + 20 * u, sy - lift + sh / 2 + 1 * u, { size: on ? 21 : 17, align: "center", base: "middle", color: col, shadow: false });
      h.text(it.name, sx + 36 * u, sy - lift + (L.touch ? sh / 2 + 1 * u : 14 * u), { size: on ? 14 : 12, base: "middle", color: on ? "#fff" : col, shadow: false });
      if (!L.touch) h.text(on ? `${h.inp.glyph("item")} 사용` : `${h.inp.glyph("itemNext")} 교체`, sx + 36 * u, sy - lift + 29 * u, { size: 10, base: "middle", color: on ? HC.gold : HC.dim, shadow: false });
    } else h.text("빈 칸", sx + sw / 2, sy + sh / 2 + 1 * u, { size: 11, align: "center", base: "middle", color: "#5b6880", shadow: false });
    h.fade(1);
  }
  let bxp = x + 8 * u;
  const buff = (txt, col) => { h.text(txt, bxp, sy - 10 * u, { size: 12, color: col }); bxp += (txt.length * 11 + 10) * u; };
  if (p.shield > 0 && p.shieldT > 0) buff(`실드 ${p.shieldT.toFixed(0)}s`, HC.cyan);
  if (p.boostT > 0) buff(`부스터 ${p.boostT.toFixed(0)}s`, "#ffe14a");
  { const gl = (p.spawnGodT || 0) - c.s.time; if (gl > 0) buff(`리스폰 보호 ${gl.toFixed(1)}s`, "#7fe6ff"); }
  if (p.overT > 0) buff(`과충전 ${p.overT.toFixed(0)}s`, HC.pink);
  // 고속 회피 충전: 찬 칸 ◆, 차오르는 칸은 % 로
  if (p.dodgeN !== undefined) {
    const full = p.dodgeN, max = DODGE.max, pct = full < max ? Math.floor((p.dodgeC / DODGE.cool) * 100) : 0;
    const pips = "◆".repeat(full) + "◇".repeat(max - full);
    buff(`${L.touch ? "" : h.inp.glyph("dodge") + " "}회피 ${pips}${full < max ? " " + pct + "%" : ""}`, p.dodgeT > 0 ? "#ffffff" : full ? HC.cyan : HC.dim);
  }
}

// ── 스킬 ──
const skCss = (n) => "#" + n.toString(16).padStart(6, "0");
// 스킬 게이지: 상태판 옆 원형 게이지. 바깥 호 = 게이지, 눈금 = 발동에 필요한 양, 안쪽 흰 호 = 남은 발동 시간
function skillGauge(c, h) {
  const g = h.g, u = h.u, L = h.L, k = c.skill, d = k.def, col = skCss(d.color), t = c.s.time;
  const R = 27 * u, w = L.statusW, sx = L.statusRight ? L.statusX - w : L.statusX;
  let x = L.statusRight ? sx - R - 14 * u : sx + w + R + 14 * u, y = L.b - R - 6 * u;
  if (k.denyT > 0) x += Math.sin(k.denyT * 60) * 4 * u * k.denyT * 2;
  const ready = k.ready(), f = k.gauge / 100, a0 = -Math.PI / 2;
  // 준비되면 맥박처럼 번지는 빛
  if (ready) { const pz = (t * 1.4) % 1; g.beginPath(); g.arc(x, y, R + (4 + pz * 14) * u, 0, 7); h.fade(0.6 * (1 - pz)); h.stroke2(col, 3 * u); h.fade(1); }
  g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = ready ? "rgba(12,18,34,0.95)" : "rgba(10,16,30,0.82)"; g.fill();
  g.lineWidth = 3 * u; g.strokeStyle = INK; g.stroke();
  g.beginPath(); g.arc(x, y, R - 5 * u, 0, 7); g.lineWidth = 6 * u; g.strokeStyle = "rgba(255,255,255,0.12)"; g.stroke();
  if (f > 0.005) { g.beginPath(); g.arc(x, y, R - 5 * u, a0, a0 + f * Math.PI * 2); g.lineWidth = 6 * u; g.strokeStyle = ready ? col : "rgba(200,215,235,0.75)"; g.lineCap = "butt"; g.stroke(); }
  // 필요량 눈금
  const ca = a0 + (d.cost / 100) * Math.PI * 2;
  g.beginPath(); g.moveTo(x + Math.cos(ca) * (R - 11 * u), y + Math.sin(ca) * (R - 11 * u)); g.lineTo(x + Math.cos(ca) * (R + 2 * u), y + Math.sin(ca) * (R + 2 * u));
  h.stroke2(col, 2.4 * u);
  // 발동 중 남은 시간
  const A = k.active;
  if (A && A.dur) { g.beginPath(); g.arc(x, y, R - 12 * u, a0, a0 + (1 - A.t / A.dur) * Math.PI * 2); g.lineWidth = 3 * u; g.strokeStyle = "#ffffff"; g.stroke(); }
  h.text(d.icon, x, y + 1 * u, { size: 22 + (ready ? Math.sin(t * 6) * 2 : 0), align: "center", base: "middle", color: ready || A ? col : "#7d8aa3" });
  if (k.lv) h.text(`Lv${k.lv}`, x, y + R - 9 * u, { size: 9.5, align: "center", base: "middle", color: k.lv >= 5 ? "#ffe9a0" : "#dfe7f5" });   // 스킬 강화 레벨
  const lab = A ? "발동 중" : ready ? (L.touch ? "준비" : `${h.inp.glyph("skill")} 발동`) : `${Math.floor(k.gauge)}%`;
  h.text(lab, x, y - R - 9 * u, { size: ready ? 13 : 11, align: "center", color: ready ? col : A ? "#ffffff" : HC.dim });
}
// 락온 일제사격: 조준 중인 적마다 회전하는 꺾쇠
function lockMarks(c, h) {
  const g = h.g, u = h.u, cam = c.s.camera, t = c.s.time, col = skCss(c.skill.def.color);
  for (const o of c.skill.marks) {
    const sp = h.project(o.pos, cam, h._s);
    if (!sp.on) continue;
    const d = o.pos.distanceTo(cam.position), r = clamp(900 * (o.radius || 1) / Math.max(5, d), 12, 60) * u, rot = t * 2.2;
    g.save(); g.translate(sp.x, sp.y); g.rotate(rot);
    g.beginPath();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.moveTo(Math.cos(a - 0.35) * r, Math.sin(a - 0.35) * r); g.arc(0, 0, r, a - 0.35, a + 0.35); }
    h.stroke2(col, 2.6 * u);
    g.restore();
    g.beginPath(); g.arc(sp.x, sp.y, 2.5 * u, 0, 7); h.fill2(col, 1.5);
  }
}
// 스킬 화면 효과: 스킬 색 테두리 빛(맥박), 발동 순간 집중선, 오버드라이브 속도선, EMP 화면 잡음, 락온 표적 수
function skillScreen(c, h) {
  const g = h.g, u = h.u, W = h.W, H = h.H, k = c.skill, A = k.active, t = c.s.time, col = skCss(k.def.color);
  const rgbs = `${(k.def.color >> 16) & 255},${(k.def.color >> 8) & 255},${k.def.color & 255}`;
  // 테두리 빛
  const a = (A ? 0.22 + 0.08 * Math.sin(t * 6) : 0) + k.flashT * 0.45 + (k.hitPulse || 0) * 0.15;
  if (a > 0.01) {
    const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.75);
    gr.addColorStop(0, `rgba(${rgbs},0)`); gr.addColorStop(1, `rgba(${rgbs},${Math.min(0.85, a)})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  // 발동 순간 집중선 (화면 가장자리에서 가운데로)
  if (k.flashT > 0.3) {
    const n = 56, f = (k.flashT - 0.3) / 0.7;
    g.save(); g.translate(W / 2, H / 2);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.sin(i * 12.9) * 0.05, r1 = Math.hypot(W, H) * 0.6, r0 = r1 * (0.35 + 0.35 * Math.abs(Math.sin(i * 7.7 + t * 30)));
      g.beginPath(); g.moveTo(Math.cos(ang - 0.006) * r1, Math.sin(ang - 0.006) * r1); g.lineTo(Math.cos(ang) * r0, Math.sin(ang) * r0); g.lineTo(Math.cos(ang + 0.006) * r1, Math.sin(ang + 0.006) * r1);
      g.fillStyle = i % 3 ? `rgba(255,255,255,${0.55 * f})` : `rgba(${rgbs},${0.7 * f})`; g.fill();
    }
    g.restore();
  }
  // 오버드라이브: 흐르는 속도선
  if (A && A.id === "overdrive") {
    g.save(); g.translate(W / 2, H / 2);
    for (let i = 0; i < 40; i++) {
      const ang = i * 2.399, ph = ((t * 2.6 + i * 0.137) % 1), r0 = Math.hypot(W, H) * (0.18 + ph * 0.5), len = (40 + ph * 160) * u;
      g.strokeStyle = i % 4 ? `rgba(255,240,200,${0.45 * ph})` : `rgba(${rgbs},${0.7 * ph})`; g.lineWidth = (1 + ph * 2.5) * u;
      g.beginPath(); g.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0); g.lineTo(Math.cos(ang) * (r0 + len), Math.sin(ang) * (r0 + len)); g.stroke();
    }
    g.restore();
  }
  // EMP: 화면 잡음 (가로 띠가 밀리고 청록·자홍으로 갈라짐)
  if (k.glitchT > 0) {
    const e = k.glitchT / 0.7;
    for (let i = 0; i < 9; i++) {
      const y = ((Math.sin(i * 91.7 + t * 40) * 0.5 + 0.5) * H) | 0, hh = (4 + (i % 3) * 8) * u, dx = Math.sin(t * 70 + i) * 30 * u * e;
      g.fillStyle = `rgba(80,240,255,${0.25 * e})`; g.fillRect(dx, y, W, hh);
      g.fillStyle = `rgba(255,60,200,${0.18 * e})`; g.fillRect(-dx * 0.7, y + hh * 0.5, W, hh * 0.5);
    }
    g.fillStyle = `rgba(255,255,255,${0.05 * e})`;
    for (let y = 0; y < H; y += 4 * u) g.fillRect(0, y, W, 1);
  }
  // 락온: 위쪽에 표적 수
  if (A && A.id === "lockon" && k.marks.length) {
    h.text(`◎ LOCK-ON ×${k.marks.length}`, W / 2, H * 0.2, { size: 18 + Math.sin(t * 12) * 1.5, align: "center", color: col });
  }
  if (A && A.dur) {
    // 남은 시간 원호 (조준선 둘레)
    const cx = W / 2, cy = h.L.cy || H / 2, r = 46 * u;
    g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (1 - A.t / A.dur) * Math.PI * 2);
    h.fade(0.75); h.stroke2(col, 3 * u); h.fade(1);
  }
}
// 발동 배너: 화면 위아래 검은 띠가 들어오고, 색 띠가 가로로 스치며 스킬 이름이 박힌다
function skillBanner(c, h) {
  const g = h.g, u = h.u, W = h.W, H = h.H, b = c.skill.banner, e = b.t / b.dur;
  const inK = clamp(e / 0.12, 0, 1), outK = clamp((1 - e) / 0.25, 0, 1), k = Math.min(inK, outK), ease = 1 - Math.pow(1 - k, 3);
  // 레터박스
  const bh = H * 0.075 * ease;
  g.fillStyle = "rgba(0,0,0,0.85)"; g.fillRect(0, 0, W, bh); g.fillRect(0, H - bh, W, bh);
  g.fillStyle = b.color; g.fillRect(0, bh - 2 * u, W * ease, 2 * u); g.fillRect(W * (1 - ease), H - bh, W * ease, 2 * u);
  // 가로 색 띠 (평행사변형)
  const cy = H * 0.38, bandH = 54 * u, sweep = clamp(e / 0.2, 0, 1), skew = 30 * u;
  const bx0 = -W * 0.2 + sweep * W * 0.2, bx1 = W * (0.25 + 0.75 * sweep);
  h.fade(0.82 * outK);
  g.beginPath(); g.moveTo(bx0 + skew, cy - bandH / 2); g.lineTo(bx1 + skew, cy - bandH / 2); g.lineTo(bx1 - skew, cy + bandH / 2); g.lineTo(bx0 - skew, cy + bandH / 2); g.closePath();
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.35, b.color); gr.addColorStop(0.65, b.color); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fill();
  // 속도선
  for (let i = 0; i < 9; i++) {
    const yy = cy + (i - 4) * 9 * u + Math.sin(i * 7.3) * 4 * u, len = (80 + (i * 37) % 120) * u, xx = ((i * 211 + e * 2600) % (W + 400)) - 200;
    g.fillStyle = "rgba(255,255,255,0.55)"; g.fillRect(xx, yy, len, 1.6 * u);
  }
  h.fade(outK);
  // 글자: 위로 작은 태그, 가운데 큰 이름 (살짝 커졌다가 자리 잡음)
  const pop = 1 + (1 - clamp(e / 0.14, 0, 1)) * 0.5;
  h.text(`SKILL ▸ ${b.tag}`, W / 2, cy - bandH / 2 - 8 * u, { size: 13, align: "center", color: "#ffffff" });
  h.text(`${b.icon}  ${b.name}`, W / 2, cy + 2 * u, { size: 34 * pop, align: "center", base: "middle", color: "#ffffff" });
  h.fade(1);
}

function drawRadar(c, h, range) {
  const g = h.g, u = h.u, L = h.L, R = L.radarR, cx = L.radarX, cy = L.radarY, p = c.player, yaw = c.s.player.body.heading;
  g.beginPath(); g.arc(cx, cy, R, 0, 7);
  g.fillStyle = "rgba(10,16,30,0.62)"; g.fill();
  g.lineWidth = 3 * u; g.strokeStyle = INK; g.stroke();
  g.lineWidth = 1.5 * u; g.strokeStyle = "rgba(120,220,255,0.28)";
  g.beginPath(); g.arc(cx, cy, R * 0.5, 0, 7); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
  // 전방 시야 부채꼴 + 회전 스윕
  g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); g.closePath();
  g.fillStyle = "rgba(120,220,255,0.1)"; g.fill();
  const sw = (h.t * 1.8) % (Math.PI * 2);
  g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R - 1.5 * u, sw - 0.5, sw); g.closePath();
  g.fillStyle = "rgba(120,255,190,0.12)"; g.fill();
  g.beginPath(); g.arc(cx, cy, R - 1.5 * u, 0, 7); g.lineWidth = 1.5 * u; g.strokeStyle = "rgba(120,220,255,0.55)"; g.stroke();

  const cs = Math.cos(yaw), sn = Math.sin(yaw), lim = R - 5 * u;
  const dot = (pos, col, size, shape) => {
    const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z;
    let rx = dx * cs - dz * sn, ry = dx * sn + dz * cs;
    const d = Math.hypot(rx, ry), far = d > range, k = far ? range / d : 1;
    rx = rx * k / range * lim; ry = ry * k / range * lim;
    if (far) size *= 0.7;
    g.beginPath();
    if (shape === 1) g.rect(cx + rx - size, cy + ry - size, size * 2, size * 2);
    else if (shape === 2) { g.moveTo(cx + rx, cy + ry - size * 1.3); g.lineTo(cx + rx + size * 1.2, cy + ry); g.lineTo(cx + rx, cy + ry + size * 1.3); g.lineTo(cx + rx - size * 1.2, cy + ry); g.closePath(); }
    else g.arc(cx + rx, cy + ry, size, 0, 7);
    g.fillStyle = col; g.fill();
    g.lineWidth = 1.5 * u; g.strokeStyle = INK; g.stroke();
  };
  for (const pk of c.pickups) if (pk.active) dot(pk.pos, "rgba(255,225,74,0.9)", 2 * u, 1);
  if (c.swarm) c.swarm.radar(dot, u, range);   // 드론 함대전: 모의 함대 드론은 흐린 점
  for (const a of c.actors) {
    if (!a.alive || a === p || !a.targetable || a.cloaked || a.radarHide) continue;   // 은신 스텔스기 · 숨은 발견물은 레이더에 없다
    const enemy = c.ffa ? !(a.squad && a.squad === p.squad) : a.team !== p.team;
    dot(a.pos, enemy ? (a === c.lock && c.lockT >= LOCK_T ? "#ffffff" : "#ff5a5a") : "#5aa9ff", (a.static ? 3.8 : 3) * u, a.static ? 1 : 0);
  }
  if (h.obj && h.obj.pos) dot(h.obj.pos, h.obj.color || HC.ok, 3.2 * u, 2);
  // 북쪽 표시 + 내 기체
  h.text("북", cx + sn * (R + 1 * u), cy - cs * (R + 1 * u), { size: 10, align: "center", base: "middle", color: "#ff8a7a" });
  g.beginPath(); g.moveTo(cx, cy - 7 * u); g.lineTo(cx + 5 * u, cy + 5 * u); g.lineTo(cx, cy + 2 * u); g.lineTo(cx - 5 * u, cy + 5 * u); g.closePath();
  h.fill2("#ffffff", 2);
  if (h.lvl === "full") h.text(`${range}m`, cx + R * 0.72, cy + R * 0.98, { size: 9, align: "center", color: HC.dim });
}

function drawBoard(c, h) {
  const rows = c.board(), u = h.u, w = 400 * u, x = h.W / 2 - w / 2, rh = 24 * u;
  let y = h.H * 0.2;
  h.panel(x, y, w, (rows.length + 1.7) * rh, "rgba(10,15,28,0.88)", 12);
  y += 27 * u;
  h.text("이름", x + 18 * u, y, { size: 13, color: HC.dim, shadow: false });
  h.text("점수", x + w - 152 * u, y, { size: 13, align: "right", color: HC.dim, shadow: false });
  h.text("격추", x + w - 86 * u, y, { size: 13, align: "right", color: HC.dim, shadow: false });
  h.text("피격추", x + w - 18 * u, y, { size: 13, align: "right", color: HC.dim, shadow: false });
  for (const a of rows) {
    y += rh;
    const col = a.isPlayer ? HC.gold : c.ffa ? "#fff" : TEAM_CSS[a.team];
    if (a.isPlayer) { h.g.fillStyle = "rgba(255,210,74,0.14)"; h.g.fillRect(x + 6 * u, y - 17 * u, w - 12 * u, rh - 2 * u); }
    h.text(a.name, x + 18 * u, y, { size: 14, color: col, shadow: false });
    h.text(`${Math.round(a.score)}`, x + w - 152 * u, y, { size: 14, align: "right", mono: true, color: col, shadow: false });
    h.text(`${a.kills}`, x + w - 86 * u, y, { size: 14, align: "right", mono: true, color: col, shadow: false });
    h.text(`${a.deaths}`, x + w - 18 * u, y, { size: 14, align: "right", mono: true, color: col, shadow: false });
  }
}
