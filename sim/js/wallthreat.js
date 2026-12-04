// 벽 뒤 위협 표시 (적 위치 표시 강화 settings.hud.enemyMark 가 켜졌을 때, 모든 전투 모드) — 사용자 피드백 "적이 잘 안보이고"
//  40m 안에서 나를 노리는(a.ai.target === 나) 적이 벽·천장에 가려 있으면(적의 사선 판정 a.ai.los 가 닫힘) 그 자리에 작은 속 빈 붉은 갈매기(∨)와 "벽 뒤"
//  모델을 비춰 보이지 않는다(투시 없음). 화면 밖이면 기존 가장자리 화살표가 맡는다
//  깜빡임 없음: 0.25초에 걸쳐 차오르고 0.8초에 걸쳐 빠진다 (사선 판정이 잠깐 바뀌어도 튀지 않게)
import { clamp } from "./config.js";

const R = 40, _s = {};
export function drawWallThreat(c, h, dt) {
  const p = c.player, cam = c.s.camera, u = h.u, g = h.g;
  if (!p || !p.alive) return;
  const up = 1 - Math.exp(-dt / 0.12), dn = 1 - Math.exp(-dt / 0.45);
  for (const a of c.actors) {
    if (!a.ai || a === p) continue;
    const d = a.alive ? a.pos.distanceTo(p.pos) : 1e9;
    const want = a.alive && !a.cloaked && a.targetable !== false && a.ai.target === p && a.ai.los === false && d < R && c.hostile(p, a) ? 1 : 0;
    const v = a._hudWall || 0;
    if (!want && v < 0.005) { if (v) a._hudWall = 0; continue; }
    a._hudWall = v + (want - v) * (want > v ? up : dn);
    if (!a.alive) continue;
    h.project(a.pos, cam, _s);
    if (!_s.on) continue;
    const k = a._hudWall * clamp((R + 5 - d) / 10, 0, 1), r = 9 * u, x = _s.x, y = _s.y;
    if (k < 0.02) continue;
    h.fade(k * 0.85);
    g.beginPath(); g.moveTo(x - r, y - r * 0.6); g.lineTo(x, y + r * 0.5); g.lineTo(x + r, y - r * 0.6);
    g.moveTo(x - r * 0.7, y - r * 1.3); g.lineTo(x, y - r * 0.4); g.lineTo(x + r * 0.7, y - r * 1.3);
    h.stroke2("#ff4a4a", 2.2 * u);
    h.text("벽 뒤", x, y + r * 1.6, { size: 10, align: "center", color: "#ff8a8a" });
  }
  h.fade(1);
}
