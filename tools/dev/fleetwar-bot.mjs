// 함대전 균형 점검: 규칙 봇(드론)이 직접 참전하는 전투를 끝까지 돌린다 (화면 없이 fleetwarcore.js 만).
//  node tools/dev/fleetwar-bot.mjs [판 수] [난이도 mid] [passive: 1 이면 드론이 아무것도 안 함]
//  환경값: CMD=1 지휘만(손 놓기) · CMD=2 지휘만(표적 · 주포 · 대형 바꾸기) · SMART=1 유리한 대형 · BAD=1 불리한 대형 · FLT 함대 · FORM 대형
//  다섯째 인자: 돌릴 행성 번호 묶음 (예: 06). 나눠서 함께 돌리면 빠르다
//  행성 0~6 에서 첫 차례에 칠 수 있는 땅과 적 본거지를 시나리오별로 돌려 승률·시간·가지(성공/실패)·주포 사용을 센다.
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const FW = await import("../../sim/js/fleetwarcore.js");
const N = +process.argv[2] || 3, DIFF = process.argv[3] || "mid", PASSIVE = process.argv[4] === "1";
let seed = 12345; const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
let tot = 0, wins = 0, bpS = 0; const left = [0, 0]; const by = {};
const PL = process.argv[5] ? process.argv[5].split("").map(Number) : [0, 1, 2, 3, 4, 5, 6];   // 행성 번호만 골라 나눠 돌리기 (예: 03)
for (const p of PL) {
  const row = [];
  for (let n = 0; n < N; n++) {
    const st = FW.newState(DIFF, (R() * 2 ** 31) | 0); for (let j = 0; j < p; j++) st.done[j] = 1;
    FW.enter(st, p); FW.pickFleet(st, process.env.FLT || FW.FF.FLEETS[(R() * FW.FF.FLEETS.length) | 0].id); { const f = FW.fleetOf(st), v = Math.min(20, Math.round((process.env.LV !== undefined ? +process.env.LV : 1) * [0, 6.5, 10.3, 13.3, 15.8, 18, 20][p])); for (const k in f.lv) f.lv[k] = v; }   // 앞 행성에서 쌓은 강화 (LV=0 이면 하나도 안 키운 함대)
    const FM = ["atk", "def", "str", "sig"];
    const zs = FW.zonesOf(p);
    for (let i = 1; i < zs.length; i++) {
      if (zs[i].core ? n : FW.zoneBlock(st.orb, i)) continue;   // 첫 차례에 갈 수 있는 땅 + (한 번은) 적 본거지
      { const spec0 = FW.zoneSpec(st, i), f = process.env.FORM || (process.env.BAD ? FW.FF.BEATS[spec0.foe.form] : process.env.SMART ? FM.find((k) => FW.FF.BEATS[k] === spec0.foe.form) : FM[(R() * 4) | 0]); st.dep = { h: 2, form: f, cells: (FW.FF.CELLS[FW.FF.BASEFORM(f, FW.FF.fleetById(st.orb.flt))]).slice() }; }   // 대형: FORM=atk 고정 · SMART=1 상성을 맞춘다 · BAD=1 불리한 상성만 · 없으면 아무거나
      const B = FW.runZone({ ...FW.zoneSpec(st, i), cmd: process.env.CMD ? 1 : 0 }, { passive: PASSIVE || !!process.env.CMD, cmd: process.env.CMD | 0 });
      globalThis.PK = (globalThis.PK || 0) + (B.plk || 0); globalThis.PM = (globalThis.PM || 0) + (B.plm || 0);
      const o = FW.zoneOutcome(B), k = zs[i].scen || "-";
      by[k] = by[k] || { n: 0, w: 0, t: 0, cn: 0 }; by[k].n++; by[k].t += o.t; if (o.win) by[k].w++; by[k].cn += (B.cn && B.cn.used) || 0;
      if (!process.env.NOCARD) { const fl = FW.fleetOf(st); fl.bp += B.bp || 0; bpS += B.bp || 0; const ks = Object.keys(FW.UPG); while (ks.length) { const k = ks[(R() * ks.length) | 0]; if (!FW.buyUp(st, k)) ks.splice(ks.indexOf(k), 1); } }   // 모은 전투 포인트를 아무 데나 쓴다
      tot++; left[0] += Math.min(1.2, FW.power(B, 0) / B.pw0[0]); left[1] += Math.min(1.2, FW.power(B, 1) / B.pw0[1]); if (o.win) wins++; row.push(o.win ? "W" : "L" + o.why[0]);
    }
  }
  console.log(`행성 ${p}`, row.join(" "));
}
console.log(`작전 받아침 ${globalThis.PK||0} · 놓침 ${globalThis.PM||0}`); console.log(`판당 전투 포인트 ${(bpS / tot).toFixed(1)}`); console.log(`\n${DIFF}${PASSIVE ? " · 드론 없음" : ""}: ${wins}/${tot} 승 · 남은 전력 아군 ${(left[0] / tot).toFixed(2)} 적 ${(left[1] / tot).toFixed(2)}`);
for (const [k, v] of Object.entries(by)) console.log(k.padEnd(9), `${v.w}/${v.n}`, `평균 ${Math.round(v.t / v.n)}s`, `주포 ${v.cn}`);
