// 함대전 전선 균형: 가만히 있으면 밀리고, 활약하면 세 전선을 돌파하는지.  node tools/dev/fleet-front-check.mjs <0~3> <판 수>
globalThis.localStorage={getItem:()=>null,setItem(){}};globalThis.matchMedia=()=>({matches:false});globalThis.window=globalThis;
const F=await import("../../sim/js/fleetwarcore.js");
const [part,n]=[+process.argv[2],+process.argv[3]];const R={};
const cases={passive:{passive:true},weak:{every:9,cannon:false},norm:{every:5}};
for(const c in cases){const o=R[c]={w:0,n:0,why:{},t:0,av:0};for(let p=part;p<7;p+=4)for(let i=0;i<n;i++){const d=F.mapOf(9+p).C[(i*7+p*9)%60],zi=(i*7+p*9)%60;const a=4+p*.35,e=4.4+p*.45;const B=F.runZone({p,zi,seed:part*991+i*77+p,diff:"mid",scen:d.scen,a,e},{...cases[c],dt:.2});o.n++;o.w+=B.over.win;const k=(B.over.win?"W:":"L:")+B.over.why;o.why[k]=(o.why[k]||0)+1;o.t+=B.t;o.av+=F.frontAvg(B)}
o.t=Math.round(o.t/o.n);o.av=+(o.av/o.n).toFixed(2)}
console.log(JSON.stringify(R));
