// 깃발뺏기 깃발 모형: 육각 받침(빛나는 테) + 금속 깃대 + 펄럭이는 천(네 날 로터 문장) + 멀리서도 보이는 옅은 빛기둥
//  buildFlag({ color, base, beam, scale }) → { group, cloth, tick(dt, t, wind), setColor(hex), dispose() }
//   base: 받침·빛 테를 붙일지 (들고 다니는 작은 깃발은 false) · beam: 빛기둥 (장소에 꽂힌 깃발만)
//   천은 느린 물결로만 흔들린다(한 번 출렁이는 데 2.6초). 밝기는 늘 같다 — 깜빡임 없음
import * as THREE from "../vendor/three.module.min.js";

const CW = 2.3, CH = 1.45, SX = 12, SY = 6;   // 천 크기(m)·나눔

let EMBLEM = null;
// 문장: 둥근 테 안의 네 날 로터와 가운데 별 (캔버스에 한 번만 그린다)
function emblem() {
  if (EMBLEM) return EMBLEM;
  const c = document.createElement("canvas"); c.width = 256; c.height = 160;
  const g = c.getContext("2d");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 160);
  // 깃대 쪽 띠
  g.fillStyle = "#1a2030"; g.fillRect(0, 0, 18, 160);
  // 아래·위 가는 줄
  g.fillRect(18, 10, 238, 6); g.fillRect(18, 144, 238, 6);
  const cx = 138, cy = 80;
  g.strokeStyle = "#1a2030"; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, 52, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#1a2030";
  for (let i = 0; i < 4; i++) {
    g.save(); g.translate(cx, cy); g.rotate(i * Math.PI / 2 + Math.PI / 4);
    g.beginPath(); g.moveTo(0, -6); g.quadraticCurveTo(26, -16, 44, -4); g.quadraticCurveTo(26, 6, 0, 6); g.closePath(); g.fill();
    g.restore();
  }
  g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 7 : 16, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath(); g.fillStyle = "#ffffff"; g.fill(); g.strokeStyle = "#1a2030"; g.lineWidth = 3; g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (EMBLEM = t);
}

export function buildFlag(o = {}) {
  const color = o.color ?? 0xffc928, sc = o.scale || 1, group = new THREE.Group();
  const own = [];   // 이 깃발이 만든 기하·재질 (dispose)
  const keep = (x) => { own.push(x); return x; };
  const metal = keep(new THREE.MeshStandardMaterial({ color: 0xb9c2cf, roughness: 0.35, metalness: 0.85 }));
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x232a36, roughness: 0.6, metalness: 0.5 }));
  const glowC = new THREE.Color(color).multiplyScalar(2.2);
  const glow = keep(new THREE.MeshBasicMaterial({ color: glowC }));
  const poleH = 4.4;
  // 깃대 + 꼭지(팔면체)
  const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.07, 0.09, poleH, 10)), metal);
  pole.position.y = poleH / 2; pole.castShadow = true; group.add(pole);
  const fin = new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.22, 0)), glow);
  fin.position.y = poleH + 0.2; group.add(fin);
  // 천: 깃대 쪽 가장자리가 x=0
  const geo = keep(new THREE.PlaneGeometry(CW, CH, SX, SY));
  geo.translate(CW / 2 + 0.08, 0, 0);
  const base0 = Float32Array.from(geo.attributes.position.array);
  const clothMat = keep(new THREE.MeshLambertMaterial({ color, map: emblem(), side: THREE.DoubleSide, emissive: new THREE.Color(color).multiplyScalar(0.28) }));
  const cloth = new THREE.Mesh(geo, clothMat);
  cloth.position.y = poleH - CH / 2 - 0.12; cloth.castShadow = true; group.add(cloth);
  let ring = null, disc = null, beam = null;
  if (o.base !== false) {
    // 육각 받침 + 빛 테 + 바닥에 깔린 옅은 빛 원판
    const plinth = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.25, 1.55, 0.55, 6)), dark);
    plinth.position.y = 0.27; plinth.castShadow = true; plinth.receiveShadow = true; group.add(plinth);
    const cap = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.42, 0.55, 0.35, 6)), metal);
    cap.position.y = 0.72; group.add(cap);
    ring = new THREE.Mesh(keep(new THREE.TorusGeometry(1.42, 0.07, 6, 36)), glow);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.56; group.add(ring);
    disc = new THREE.Mesh(keep(new THREE.CircleGeometry(3.2, 36)), keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04; disc.renderOrder = 2; group.add(disc);
  }
  if (o.beam) {
    // 위로 뻗는 옅은 빛기둥 (밝기 고정)
    const bg = keep(new THREE.CylinderGeometry(0.55, 0.9, 70, 12, 1, true));
    bg.translate(0, 35, 0);
    beam = new THREE.Mesh(bg, keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })));
    beam.renderOrder = 3; group.add(beam);
  }
  group.scale.setScalar(sc);
  const pos = geo.attributes.position;
  let ph = Math.random() * 6;
  return {
    group, cloth, pole,
    // 천 물결: 깃대에서 멀수록 크게. wind(0..1): 빨리 날면 천이 더 펴진다
    tick(dt, t, wind = 0) {
      ph += dt * (2.4 + wind * 1.2);
      const a = pos.array, amp = 0.16 - wind * 0.06;
      for (let i = 0; i < a.length; i += 3) {
        const x = base0[i], y = base0[i + 1], k = x / CW;
        a[i + 2] = Math.sin(x * 2.6 - ph) * amp * k + Math.sin(y * 3.1 + x * 1.3 - ph * 0.7) * 0.04 * k;
        a[i + 1] = y - k * k * (0.12 - wind * 0.1);
      }
      pos.needsUpdate = true;
    },
    setColor(hex) {
      clothMat.color.setHex(hex); clothMat.emissive.setHex(hex).multiplyScalar(0.28);
      glow.color.setHex(hex).multiplyScalar(2.2);
      if (disc) disc.material.color.setHex(hex);
      if (beam) beam.material.color.setHex(hex);
    },
    dispose() { if (group.parent) group.parent.remove(group); for (const x of own) x.dispose(); },
  };
}
