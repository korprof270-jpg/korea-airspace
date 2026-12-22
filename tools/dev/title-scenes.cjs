// 타이틀 컷 장면표 (title-shots.cjs). drone: [화면 x, y, 거리, yaw, pitch, bank] — 가운데 아래는 인물 그림이 가리므로 볼거리는 위·양옆에
const GATE = (i, up, look, side = 0) => `const G=s.world.def.tracks[0].gates,a=V(G[${i}].p),b=V(G[${look}].p),d=b.clone().sub(a).setY(0).normalize();P.copy(a).addScaledVector(d,-14).add(new THREE.Vector3(-d.z*${side},${up},d.x*${side}));L.copy(b);L.y+=3;`;
module.exports = {
  "1-race": { map: "factory", fn: GATE(1, 5, 2), drone: [-0.55, 0.2, 1.6, -2.55, -0.55, -0.25] },
  "2-combat": { map: "arena", cam: [-58, 24, 30], look: [10, 12, -10], fov: 70, drone: [0.55, 0.25, 1.6, 2.55, -0.55, 0.25] },
  "3-freestyle": { map: "canyon", drone: [0.55, 0.3, 1.6, 2.55, -0.55, 0.25] },
  "4-story": { map: "moon", drone: [-0.55, 0.3, 1.6, -2.55, -0.55, -0.25] },
  "5-tracking": { map: "island", drone: [0.58, 0.35, 1.6, 2.55, -0.55, 0.25] },
  "6-vault": { map: "vault", drone: [-0.58, 0.3, 1.6, -2.55, -0.55, -0.25] },
  "7-training": { map: "city", fn: GATE(0, 14, 2), drone: [0.55, 0.25, 1.6, 2.55, -0.55, 0.25] },
  "8-snow": { map: "snow", drone: [0.56, 0.3, 1.6, 2.55, -0.55, 0.25] },
  "9-empire": { map: "empire", drone: [0.56, 0.3, 1.6, 2.55, -0.55, 0.25] },
  "11-ail": { map: "ail", drone: [-0.56, 0.1, 1.6, -2.55, -0.55, -0.25] },
  "orbit": { map: "orbit", drone: [0.56, 0.25, 1.6, 2.55, -0.55, 0.25] },
  "fleet": { fleet: 1, warm: 30, fov: 58, drone: [0.6, 0.3, 1.6, 2.55, -0.55, 0.25], fn: `
    const sb=Object.values(s.mode).find(v=>v&&v.mats&&v.spr), B=sb.B; const S=()=>B.S.filter(q=>!q.dead);
    let best=null; for(let i=0;i<2400;i++){ s.player.body.vel.set(0,0,0); if(s.mode.me) s.mode.me.hp=s.mode.me.maxHp; s.update(1/30); if(i>300&&i%5===0){ const n=S().filter(q=>q.bT>0.5).length; if(n>=3||(n>=2&&i>1500)) {best=i;break;} } }
    const root=s.mode.root, K=root.scale.x, FW=await import("/js/fleetwarcore.js"), sz=(sb.host&&sb.host.sz)||1, len=q=>FW.CL[q.k].len*sz, v=q=>new THREE.Vector3(q.x,q.y,q.z);
    const A=S().filter(q=>q.side===0&&!q.me&&q.k!=="sta"),E=S().filter(q=>q.side===1&&q.k!=="sta"), c=new THREE.Vector3(); E.forEach(q=>c.add(v(q))); c.multiplyScalar(1/E.length);
    const f=A.slice().sort((a,b)=>len(b)-len(a))[0], U=len(f), p=v(f), d=c.clone().sub(p).setY(0).normalize(), sd=new THREE.Vector3(-d.z,0,d.x);
    // 전열 짜기: 앞에 우리 기함, 좌우로 아군, 건너편 위쪽에 적 함대
    const put=(q,x,y,z,w)=>{ const t=p.clone().addScaledVector(sd,x*U).addScaledVector(d,z*U); q.x=t.x;q.z=t.z;q.y=p.y+y*U; q.pit=0;q.rol=0;q.warp=0;q.yaw=Math.atan2(d.x*w,d.z*w)+(w<0?0.35:-0.12); };
    put(f,-0.55,0.0,0.4,1);
    A.filter(q=>q!==f).forEach((q,i)=>put(q,(i%2?1:-1)*(0.55+(i%7)*0.24),-0.25+((i*5)%4)*0.13,0.75+(i%5)*0.35,1));
    E.forEach((q,i)=>put(q,-1.7+((i*7)%E.length)/E.length*3.2,0.3+((i*3)%5)*0.27,1.7+(i%4)*0.55,-1));
    P.copy(p).addScaledVector(d,-1.15*U).addScaledVector(sd,0.15*U); P.y+=0.38*U; L.copy(p).addScaledVector(d,2.5*U); L.y+=0.3*U;
    const N=S().length; if(sb.host) sb.host.camLocal.copy(P);
    for(let k=0;k<46;k++){ E.concat(A).forEach((q,i)=>{ q.bT=0; if(q===f||(q.side===1&&(q===E[2]||q===E[5]))||q===A[1]||q===A[4]){ const T=q.side?A:E, o=q===f?E[3]:T[(i*3+1)%7], w=v(o).sub(v(q)).normalize(); q.bT=0.7; q.bdmg=1; q.bx=o.x;q.by=o.y;q.bz=o.z; q.bdx=w.x;q.bdy=w.y;q.bdz=w.z; } });
      if(k===14||k===24||k===32||k===38){ const e=[E[3],E[1],E[8],E[11]][[14,24,32,38].indexOf(k)]||E[0]; sb.boom(e.x,e.y+U*0.03,e.z,Math.max(U*0.16,len(e)*0.6)); } sb.frame(1/30,innerWidth,innerHeight); }
    P.multiplyScalar(K).add(root.position); L.multiplyScalar(K).add(root.position);
    document.title=JSON.stringify([best,U,K,sz,A.length,E.length]);` },
};
