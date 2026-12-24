// 함대전 균형 점검: 규칙 봇(드론)이 구역 전투를 끝까지 돌린다 (화면 없이 fleetwarcore.js 만).
//  node tools/dev/fleetwar-bot.mjs [판 수] [난이도 mid] [passive: 1 이면 드론이 아무것도 안 함]
//  다섯째 인자: 돌릴 행성 번호 묶음 (예: 06). 나눠서 함께 돌리면 빠르다
//  행성 0~6 의 모든 구역을 시나리오별로 돌려 승률·시간·가지(성공/실패)·주포 사용을 센다.
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const FW = await import("../../sim/js/fleetwarcore.js");
const N = +process.argv[2] || 3, DIFF = process.argv[3] || "mid", PASSIVE = process.argv[4] === "1";
let seed = 12345; const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
let tot = 0, wins = 0; const by = {};
const PL = process.argv[5] ? process.argv[5].split("").map(Number) : [0, 1, 2, 3, 4, 5, 6];   // 행성 번호만 골라 나눠 돌리기 (예: 03)
for (const p of PL) {
  const row = [];
  for (let n = 0; n < N; n++) {
    const st = FW.newState(DIFF, (R() * 2 ** 31) | 0); for (let j = 0; j < p; j++) st.done[j] = 1;
    FW.enter(st, p);
    const zs = FW.zonesOf(p);
    for (let i = 0; i < zs.length; i++) {
      const B = FW.runZone(FW.zoneSpec(st, i), { passive: PASSIVE });
      const o = FW.zoneOutcome(B), k = zs[i].scen || "-";
      by[k] = by[k] || { n: 0, w: 0, t: 0, cn: 0 }; by[k].n++; by[k].t += o.t; if (o.win) by[k].w++; by[k].cn += (B.cn && B.cn.used) || 0;
      if (!process.env.NOCARD) { const q = FW.drawCards(st, 1); if (q) FW.takeCard(st, (R() * q.length) | 0); }   // 한 판마다 보강 카드 한 장 (그 행성에서만 쌓인다)
      tot++; if (o.win) wins++; row.push(o.win ? "W" : "L" + o.why[0]);
    }
  }
  console.log(`행성 ${p}`, row.join(" "));
}
console.log(`\n${DIFF}${PASSIVE ? " · 드론 없음" : ""}: ${wins}/${tot} 승`);
for (const [k, v] of Object.entries(by)) console.log(k.padEnd(9), `${v.w}/${v.n}`, `평균 ${Math.round(v.t / v.n)}s`, `주포 ${v.cn}`);
