// 함대전 메뉴 화면 (ui.js 의 UI 클래스에 덧붙인다 — installFleetWar). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  · 성계도(sel.mode === "fleetwar"): 태양계 홀로그램(fleetwarholo.js) + 옆의 행성 목록. 열린 행성을 누르면 시점이 그 행성으로 날아들고(접근) 작전 브리핑으로 넘어간다
//  · 브리핑: 승리 조건(적 기함 격침 · 요새 파괴 · 주력 섬멸) · 지휘 전략 셋 중 하나 · 달성 목표 셋 → 출격
//  · 전투(fleetwarcore.js 의 실시간 우주전 · 행성마다 하나): 기본 화면은 우리 기함 함교의 1인칭(fleetwarmap.js SpaceBattle)
//      조종: 속도 레버(W/S) · 끌기(터치) 또는 A/D·방향키·왼/오른 스틱으로 방향 · 주포(Space · 누르고 있으면 충전이 찼을 때 발사) · 미사일(F) · 표적(탭 · T)
//      레이더(가운데 아래)나 [전황]/H 키: 작전지역 전체의 3D 홀로그램(fleetwarholo.js BattleHolo). 전투는 멈추지 않는다
//      홀로그램: 끌어서 함대 선택(상자) · 함대를 누르면 고르기/풀기 · 빈 곳(이동) · 적 함대/정거장(공격) 누르면 명령 · 두 손가락으로 돌리기/확대 · [회전] 으로 한 손가락 돌리기
//      고르지 않은 함대는 아군 지휘관(고른 전략)이 자동으로 움직인다. 명령은 도착 뒤 얼마 지나면 자율로 돌아간다
//  · 끝나면(적 기함/요새/주력 · 아군 기함 격침 · 전력 붕괴 · 시간 종료 때 전력 비교 · 후퇴) 결과 창: 포인트 · 달성 목표. 태양계를 모두 정복하면 포인트와 함께 파츠 하나를 고른다
//  · 진행은 fleetwarcore.js 가 records 에 저장한다 (전투 도중은 저장하지 않는다 — 나가면 그 판은 후퇴(패배))
import * as FW from "./fleetwarcore.js";
import * as GP from "./garage.js";
import { Holo, BattleHolo, HOLO_BLOOM } from "./fleetwarholo.js";
import { SpaceBattle, mapBloom } from "./fleetwarmap.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const RARC = ["#9fb4cc", "#4fa8ff", "#c58cff"], OWNC = { 1: "#4fe0ff", 0: "#ffc860", [-1]: "#ff6a50" }, OWNN = { 1: "아군", 0: "교착", [-1]: "적" };
const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;

const CSS = `
.fwscr{color:#e4f1ff;overflow:hidden!important;--cy:#4fd8ff;--ln:rgba(79,216,255,.28);--pn:rgba(5,12,26,.93);position:relative}
.fwscr button{font:inherit;cursor:pointer;color:inherit}
.fwscr .fwh{display:flex;align-items:center;gap:7px;padding:calc(env(safe-area-inset-top) + 4px) calc(env(safe-area-inset-right) + 10px) 4px calc(env(safe-area-inset-left) + 10px);flex:none;background:linear-gradient(180deg,rgba(3,8,18,.95),rgba(3,8,18,.6));border-bottom:1px solid var(--ln);position:relative;z-index:3}
.fwscr .fwh h2{margin:0 2px 0 0;font-size:17px;font-weight:900;letter-spacing:.02em;white-space:nowrap}
.fwscr .fwh h2 small{font-size:11.5px;color:#ffb48a;margin-left:5px;font-weight:800}
.fwscr .tg{font-size:12.5px;font-weight:800;color:#8fb2d6;padding:4px 9px;border-radius:7px;background:rgba(79,216,255,.08);border:1px solid var(--ln);white-space:nowrap}
.fwscr .tg b{color:#fff}.fwscr .tg.gold b{color:#ffd24a}.fwscr .tg.life b{color:#ff8a7a;letter-spacing:1px}.fwscr .tg.life i{font-style:normal;color:#3d5068;letter-spacing:1px}
.fwscr .tg.sc b:first-child{color:#4fe0ff}.fwscr .tg.sc b:last-child{color:#ff6a50}.fwscr .tg.tm b{font-variant-numeric:tabular-nums}.fwscr .tg.tm.end b{color:#ff8a7a}
.fwscr .sp{flex:1}
.fwscr .bk,.fwscr .gh{min-height:40px;min-width:44px;padding:0 12px;border-radius:9px;border:1px solid var(--ln);background:rgba(10,24,48,.9);font-weight:800;font-size:13px;white-space:nowrap}
.fwscr .gh.on{background:#14507a;border-color:#9ff0ff}
.fwscr .fwb{flex:1;min-height:0;display:flex}
.fwscr .fwl{flex:1;min-width:0;display:flex;flex-direction:column;position:relative}
.fwscr .fwholo{flex:1;min-height:0;position:relative;touch-action:none;overflow:hidden}
.fwscr .fwholo.map{background:repeating-linear-gradient(180deg,rgba(120,200,255,.035) 0 1px,transparent 1px 3px)}
.fwscr .fwlab{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:1;pointer-events:none;text-align:center;white-space:nowrap;font-size:12px;font-weight:900;text-shadow:0 0 6px #020611,0 1px 2px #020611;line-height:1.15;transition:opacity .35s}
.fwscr .fwlab b{display:block;color:var(--c)}
.fwscr .fwlab span{display:inline-block;font-size:10.5px;padding:0 5px;border-radius:5px;background:rgba(3,8,18,.7);margin-top:1px;color:#cfe0f5}
.fwscr .fwlab.sec b{font-size:11.5px}.fwscr .fwlab.sec.on b{color:#fff}
.fwscr .fwlab .cb{display:block;position:relative;width:58px;height:6px;margin:2px auto 0;border-radius:3px;background:#ff6a50;overflow:hidden;border:1px solid rgba(2,6,17,.85);transition:box-shadow .4s}
.fwscr .fwlab .cb u{display:block;height:100%;background:#4fe0ff;width:50%;transition:width .6s ease}
.fwscr .fwlab .cb::after{content:"";position:absolute;left:50%;top:0;bottom:0;width:1px;background:rgba(2,6,17,.75)}
.fwscr .fwlab .eg{display:none;font-style:normal;font-size:10px;font-weight:900;color:#ffc9a0;line-height:1.1;margin-top:1px}
.fwscr .fwlab.fight .eg{display:block}.fwscr .fwlab.fight .cb{box-shadow:0 0 0 1px #ffb48a}
.fwscr .fwlab.nk b{color:#7f93ad;font-weight:800}.fwscr .fwlab.nk .cb,.fwscr .fwlab.nk .eg,.fwscr .fwlab.fog .cb,.fwscr .fwlab.fog .eg{display:none}.fwscr .fwlab.fog b{opacity:.7}.fwscr .fwlab.nk .fxs{display:none}
.fwscr .fwlog{position:absolute;left:8px;top:8px;width:min(232px,calc(100% - 70px));display:flex;flex-direction:column;gap:2px;pointer-events:none;z-index:2}
.fwscr .fwlog div{font-size:11.5px;font-weight:800;line-height:1.3;color:#cfe0f5;padding:1px 7px 1px 6px;border-left:2px solid rgba(143,200,255,.5);background:linear-gradient(90deg,rgba(3,10,22,.72),rgba(3,10,22,0));text-shadow:0 1px 2px #020611;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity 1.2s linear}
.fwscr .fwlog div.nt{transition:none}.fwscr .fwlog div.g{color:#9ff0ff;border-left-color:#4fd8ff}.fwscr .fwlog div.b{color:#ffb4a4;border-left-color:#ff6a50}
.fwscr .fwmsg{position:absolute;left:50%;top:10px;transform:translateX(-50%);padding:6px 12px;border-radius:8px;background:rgba(3,8,18,.9);border:1px solid var(--ln);font-size:12.5px;font-weight:800;color:#ffd9a0;pointer-events:none;white-space:nowrap;z-index:2}
.fwscr .fwbrief{position:absolute;left:8px;bottom:8px;max-width:min(262px,calc(100% - 66px));padding:6px 10px 6px 9px;border-radius:8px;background:rgba(3,10,22,.88);border:1px solid var(--ln);border-left:3px solid var(--bc,#8fc8ff);opacity:0;transition:opacity .7s ease;pointer-events:none;z-index:2;font-size:12px;line-height:1.4}
.fwscr .fwbrief.on{opacity:1}
.fwscr .fwbrief i{font-style:normal;font-size:10px;font-weight:900;color:var(--bc);margin-right:6px}
.fwscr .fwbrief b{font-weight:800;color:#eaf4ff}
.fwscr .fwbrief span{display:block;color:#9fc0e0;font-weight:700;font-size:11px}
.fwscr .fwov .brf{margin:0 0 8px;padding:6px 9px;border-radius:8px;background:rgba(79,216,255,.07);border:1px solid var(--ln);font-size:12px;font-weight:700;color:#b9d2ec;line-height:1.55;text-align:left}
.fwscr .fwholo.far .fxs{display:none}
.fwscr .fwdock{flex:none;display:flex;gap:5px;align-items:stretch;padding:5px 8px calc(env(safe-area-inset-bottom) + 5px) calc(env(safe-area-inset-left) + 8px);background:var(--pn);border-top:1px solid var(--ln);position:relative;z-index:3}
.fwscr .card{flex:1 1 0;min-width:0;height:52px;display:flex;flex-direction:column;justify-content:center;gap:3px;padding:0 7px;border-radius:8px;border:1.5px solid var(--tc,var(--ln));background:linear-gradient(180deg,rgba(18,34,62,.95),rgba(8,16,32,.95));text-align:left;overflow:hidden;position:relative}
.fwscr .card>span{display:flex;align-items:center;gap:5px;justify-content:space-between;width:100%}
.fwscr .card:disabled{opacity:.42}
.fwscr .fwhand .card{touch-action:none;transition:opacity .2s}
.fwscr .card .ic{flex:none;font-size:12px;color:var(--kc)}
.fwscr .fwghost{position:fixed;z-index:8;pointer-events:none;margin:0;box-shadow:0 6px 18px rgba(0,0,0,.5);opacity:.94}
.fwscr .fwlab .fxs{display:flex;gap:2px;justify-content:center;margin-top:2px;font-style:normal}
.fwscr .fwlab .fxs i{width:17px;height:17px;border-radius:50%;font-style:normal;font-size:10px;line-height:17px;color:#fff;text-shadow:none;background:radial-gradient(#0a1424 56%,transparent 60%),conic-gradient(var(--fc) calc(var(--p) * 1%),rgba(255,255,255,.16) 0)}
.fwscr .fwlab.sec b{transition:color .25s,text-shadow .25s}
.fwscr .fwlab.blk b{color:#8f9aae;font-size:10.5px;font-weight:700}.fwscr .fwlab.blk small{display:block;font-size:9.5px;color:#717c90;line-height:1.1}
.fwscr .fwme{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:2;min-width:44px;height:32px;padding:0 6px;border-radius:8px;border:1.5px solid #4fe0ff;background:rgba(6,20,40,.88);color:#9fefff;font-size:12px;font-weight:900;white-space:nowrap}
.fwscr .fwfls{flex:none}.fwscr .sl.fl small{flex:none;font-size:10.5px;color:#9fc0e0;font-weight:800}.fwscr .sl.fl.on{border-color:#e8f6ff;background:rgba(20,80,122,.92)}
.fwscr .fwme.on{border-color:#ffe9a8;color:#fff;background:rgba(48,40,10,.92)}
.fwscr .fwlab.drop b{color:#ffe9a8}.fwscr .fwlab.hov b{color:#fff;text-shadow:0 0 8px #ffd24a,0 0 3px #020611}
.fwscr .inf .ob span.b{background:rgba(111,230,200,.12);color:#9ff0d8;border-color:rgba(111,230,200,.3)}.fwscr .inf .ob span.d{background:rgba(176,140,255,.12);color:#d0bcff;border-color:rgba(176,140,255,.3)}
.fwscr .card .nm{flex:1;font-size:12.5px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fwscr .card .tt{overflow:hidden;min-width:0;font-size:10px;font-weight:700;white-space:nowrap;letter-spacing:-.03em;color:#9fc0e0;text-overflow:ellipsis}
.fwscr .card .en{flex:none;min-width:18px;height:18px;border-radius:9px;background:#1b6fa0;color:#fff;font-size:11.5px;font-weight:900;text-align:center;line-height:18px}
.fwscr .card.empty{border-style:dashed;border-color:rgba(255,255,255,.12);background:none}
.fwscr .fwside{flex:none;width:214px;display:flex;flex-direction:column;gap:5px;min-height:0;padding:6px calc(env(safe-area-inset-right) + 8px) calc(env(safe-area-inset-bottom) + 6px) 8px;background:var(--pn);border-left:1px solid var(--ln);position:relative;z-index:3;transition:opacity .35s}
.fwscr .fwcard{flex:1;min-height:0;overflow-y:auto}
.fwscr .kv{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;color:#8fb2d6;padding:4px 0;border-top:1px solid rgba(255,255,255,.07)}
.fwscr .kv b{color:#e4f1ff;text-align:right}.fwscr .kv i{font-style:normal}
.fwscr .pl{display:flex;align-items:center;gap:6px;width:100%;min-height:40px;padding:0 8px;margin-bottom:3px;border-radius:8px;border:1px solid rgba(120,170,220,.2);background:rgba(12,24,46,.8);font-size:13px;font-weight:900;text-align:left}
.fwscr .pl b{flex:1;color:var(--c)}.fwscr .pl small{font-size:11px;color:#8fb2d6;font-weight:800}
.fwscr .pl.open{border-color:#ffd24a}.fwscr .pl:disabled{opacity:.55}
.fwscr .sl{display:flex;align-items:center;gap:6px;width:100%;min-height:30px;padding:0 7px;margin-bottom:3px;border-radius:7px;border:1px solid rgba(120,170,220,.16);background:rgba(12,24,46,.8);font-size:11.5px;font-weight:800;text-align:left}
.fwscr .sl b{flex:1;color:var(--c);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fwscr .sl .cb,.fwscr .inf .cb{flex:none;display:block;width:46px;height:6px;border-radius:3px;background:#ff6a50;overflow:hidden}
.fwscr .sl .cb u,.fwscr .inf .cb u{display:block;height:100%;background:#4fe0ff}
.fwscr .inf h4{margin:0 0 4px;font-size:15px;font-weight:900;color:var(--c);display:flex;align-items:center;gap:6px}
.fwscr .inf h4 small{font-size:11px;color:#cfe0f5;font-weight:800;padding:1px 6px;border-radius:5px;background:rgba(255,255,255,.08)}
.fwscr .inf .cb{width:100%;height:8px;margin:2px 0 5px}
.fwscr .inf .ob{display:flex;flex-wrap:wrap;gap:3px;padding:3px 0 2px}
.fwscr .inf .ob span{font-size:10.5px;font-weight:800;padding:2px 6px;border-radius:5px;background:rgba(255,210,74,.12);color:#ffe08a;border:1px solid rgba(255,210,74,.25)}
.fwscr .go{flex:none;min-height:44px;border-radius:10px;border:1px solid #9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c;font-size:15px;font-weight:900}
.fwscr .go:disabled{opacity:.5;background:rgba(10,24,48,.95);color:#8fb2d6;border-color:var(--ln)}
.fwscr .gl{font-size:11px;font-weight:800;color:#8fb2d6;display:flex;gap:5px;padding:2px 0;align-items:center}
.fwscr .gl i{font-style:normal;color:#3d5068}.fwscr .gl.ok{color:#bff5c8}.fwscr .gl.ok i{color:#6fe08a}.fwscr .gl span{flex:1}.fwscr .gl em{font-style:normal;color:#e4f1ff}
.fwscr .fwov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(2,6,14,.6);z-index:6;padding:8px}
.fwscr .fwbox{width:min(520px,100%);max-height:100%;overflow-y:auto;border:1px solid var(--cy);border-radius:12px;background:rgba(6,14,30,.96);padding:12px 14px}
.fwscr .fwbox h3{margin:0 0 8px;font-size:19px;text-align:center;text-transform:none;letter-spacing:0}
.fwscr .fwbox p{margin:0 0 8px;font-size:12.5px;color:#b9d2ec;text-align:center;line-height:1.45}
.fwscr .btns{display:flex;gap:8px;margin-top:8px}
.fwscr .btns button{flex:1;min-height:46px;border-radius:10px;border:1px solid var(--ln);font-weight:900;font-size:15px;background:rgba(18,36,66,.95)}
.fwscr .btns button.pri{border-color:#9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c}
.fwscr .seg2{display:flex;gap:5px;flex:none}
.fwscr .seg2 button{flex:1;min-height:42px;border-radius:9px;border:1px solid var(--ln);background:rgba(18,36,66,.95);color:#b9d2ec;font-weight:800;font-size:13px}
.fwscr .seg2 button.on{background:#14507a;color:#fff;border-color:#9ff0ff}
.fwscr .st3{display:flex;gap:6px}
.fwscr .st3 button{flex:1;min-width:0;min-height:74px;padding:6px 8px;border-radius:10px;border:1.5px solid var(--ln);background:linear-gradient(180deg,rgba(18,40,72,.95),rgba(8,16,32,.95));text-align:left}
.fwscr .st3 button b{display:block;font-size:15px;font-weight:900;color:#7fe6ff;margin-bottom:3px}
.fwscr .st3 button span{display:block;font-size:11px;font-weight:700;color:#b9d2ec;line-height:1.35}
.fwscr .pk{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:5px}
.fwscr .pk button{min-height:44px;padding:4px 8px;border-radius:8px;border:1.5px solid var(--tc,var(--ln));background:rgba(12,24,46,.9);text-align:left}
.fwscr .pk button b{display:block;font-size:12.5px;font-weight:900}.fwscr .pk button span{font-size:10.5px;color:#9fc0e0;font-weight:700}
.fwscr .pk button.on{background:#14507a;border-color:#fff}
.fwscr .enr{flex:none;width:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:11px;font-weight:900;color:#8fd8ff}
.fwscr .enr div{display:flex;gap:2px}.fwscr .enr i{display:block;width:7px;height:16px;border-radius:2px;background:rgba(255,255,255,.12)}.fwscr .enr i.on{background:#4fd8ff}
.fwscr .fwfade{position:absolute;inset:0;background:#02050c;opacity:0;pointer-events:none;z-index:5;transition:opacity .35s ease}
.fwscr .fwfade.on{opacity:1}
.fwscr .fwfade.slow{transition:opacity .7s ease}
.fwscr .fwfade.out{animation:fwfo 1s ease-out both}
@keyframes fwfo{from{opacity:1}to{opacity:0}}
.fwscr.appr .fwside,.fwscr.appr .fwlab,.fwscr.appr .fwvw,.fwscr.appr .fwdock{opacity:0}
.fwscr .fwvw{position:absolute;right:6px;top:6px;display:flex;flex-direction:column;gap:4px;z-index:2;transition:opacity .35s}
.fwscr .fwvw button{width:42px;height:34px;border-radius:8px;border:1px solid var(--ln);background:rgba(10,24,48,.86);font-size:11.5px;font-weight:800;color:#cfe0f5}
@media (max-width:620px){.fwscr .fwb{flex-direction:column}.fwscr .fwside{width:auto;max-height:36%;border-left:0;border-top:1px solid var(--ln)}.fwscr .tg.opt{display:none}}
@media (max-height:420px){.fwscr .fwvw button{height:30px}.fwscr .card{height:46px}.fwscr .fwlog div{font-size:10.5px;line-height:1.25}.fwscr .fwlog{top:5px;left:6px;width:min(206px,calc(100% - 62px))}}
`;

const WHY = { flag: "기함 격침", fort: "요새 파괴", fleet: "주력 섬멸", time: "시간 종료 · 전력 비교", collapse: "아군 전력 붕괴", retreat: "후퇴" };
// 함대 이름(짧게): "전함 전대" → "전함" · 증원은 번호를 붙인다
const fnm = (f, B) => { const n = f.name.split(" ")[0]; return f.rein ? `증원${B.F.filter((q) => q.side === f.side && q.rein && q.id <= f.id).length}` : n; };
const BCSS = `
.fwbr{background:linear-gradient(180deg,#050d1c,#02050c)}
.fwbr .brl{padding:8px 10px;overflow-y:auto}
.fwbr .brh{font-size:12px;font-weight:900;color:#8fb2d6;margin:9px 0 4px}.fwbr .brh small{color:#ffd24a;margin-left:6px}
.fwbr .st3 button.on{border-color:#9ff0ff;background:#14507a}.fwbr .st3 button:disabled{opacity:.4}
.fwbr .fwb{min-height:0}
.fwbt .btv{position:absolute;inset:0;touch-action:none;z-index:0}
.fwbt .fwhud{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}
.fwbt .bth{position:absolute;left:0;right:0;top:0;z-index:3;display:flex;align-items:center;gap:7px;height:38px;padding:env(safe-area-inset-top) calc(env(safe-area-inset-right) + 8px) 0 calc(env(safe-area-inset-left) + 6px);background:linear-gradient(180deg,rgba(3,8,18,.78),rgba(3,8,18,0));pointer-events:none;box-sizing:content-box}
.fwbt .bth>*{pointer-events:auto}
.fwbt .bth .bk{min-height:34px;min-width:40px;padding:0 8px}.fwbt .bth .gh{min-height:34px;padding:0 12px}
.fwbt .bth .bn{font-size:15px;font-weight:900;white-space:nowrap;text-shadow:0 1px 3px #000}.fwbt .bth .bo{font-size:12px;font-weight:800;color:#ffd9a0;white-space:nowrap;text-shadow:0 1px 3px #000}
.fwbt .tg.tm.end b{color:#ff8a7a}
.fwbt .pwb{display:flex;flex-direction:column;gap:3px;width:70px}.fwbt .pwb i{display:block;height:5px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden}.fwbt .pwb u{display:block;height:100%;width:100%;transition:width .5s ease}
.fwbt .pwb .a u{background:#4fd8ff}.fwbt .pwb .e u{background:#ff5a40}
.fwbt .btthr{position:absolute;left:calc(env(safe-area-inset-left) + 8px);top:54px;bottom:66px;width:46px;z-index:3;touch-action:none}
.fwbt .btthr .trk{position:absolute;left:19px;top:6px;bottom:6px;width:8px;border-radius:4px;background:rgba(79,216,255,.18);border:1px solid var(--ln)}
.fwbt .btthr .thb{position:absolute;left:-13px;width:32px;height:16px;margin-bottom:-8px;border-radius:5px;background:#4fd8ff;box-shadow:0 0 8px rgba(79,216,255,.6);bottom:70%}
.fwbt .btbtn{position:absolute;right:calc(env(safe-area-inset-right) + 10px);bottom:10px;width:190px;height:150px;z-index:3;pointer-events:none}
.fwbt .btbtn button{position:absolute;border-radius:50%;border:2px solid var(--cy);background:rgba(6,22,42,.72);font-weight:900;font-size:13px;pointer-events:auto;touch-action:none;-webkit-user-select:none;user-select:none}
.fwbt .bfire{right:0;bottom:0;width:88px;height:88px;font-size:16px!important}.fwbt .bfire.rdy{border-color:#ffd24a;background:rgba(60,44,6,.78);color:#ffe9a8}
.fwbt .bfire:active{background:rgba(79,216,255,.3)}
.fwbt .bmsl{right:98px;bottom:0;width:60px;height:60px;font-size:11.5px!important;padding:0;white-space:nowrap}.fwbt .bmsl.cd{opacity:.45}
.fwbt .blk{right:14px;bottom:98px;width:54px;height:54px}
.fwbt .brad{position:absolute;left:50%;bottom:2px;width:128px;height:66px;margin-left:-64px;z-index:3;background:none;border:0;padding:0}
.fwbt .btmsg{position:absolute;left:50%;top:44px;transform:translateX(-50%);z-index:4;padding:5px 12px;border-radius:8px;background:rgba(3,8,18,.82);border:1px solid var(--ln);font-size:12.5px;font-weight:800;color:#ffd9a0;pointer-events:none;white-space:nowrap;opacity:0;transition:opacity .35s}
.fwbt .btmsg.on{opacity:1}
.fwbt .bthol{position:absolute;inset:0;z-index:2;display:none}
.fwbt.hol .bthol{display:block}.fwbt.hol .btthr,.fwbt.hol .btbtn,.fwbt.hol .brad,.fwbt.hol .btv{display:none}
.fwbt .holv{position:absolute;inset:0;touch-action:none}
.fwbt .hhint{position:absolute;left:calc(env(safe-area-inset-left) + 12px);top:48px;font-size:11.5px;font-weight:800;color:#8fd8f0;text-shadow:0 1px 3px #000;pointer-events:none}
.fwbt .hch{position:absolute;right:calc(env(safe-area-inset-right) + 8px);top:46px;bottom:58px;width:128px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;z-index:3}
.fwbt .hc{flex:none;display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;align-items:center;column-gap:6px;row-gap:3px;min-height:38px;padding:3px 8px;border-radius:8px;border:1.5px solid var(--ln);background:rgba(6,18,36,.82);text-align:left}
.fwbt .hc b{font-size:12.5px;font-weight:900;color:#dff1ff}.fwbt .hc em{font-style:normal;font-size:10.5px;font-weight:800;color:#8fb2d6}
.fwbt .hc i{grid-column:1/3;display:block;height:4px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden}.fwbt .hc u{display:block;height:100%;background:#4fd8ff}
.fwbt .hc.sel{border-color:#ffd24a;background:rgba(60,48,8,.86)}.fwbt .hc.sel b{color:#ffe9a8}
.fwbt .hc.dead{opacity:.35}.fwbt .hc.me{border-style:dashed}
.fwbt .hbar{position:absolute;left:calc(env(safe-area-inset-left) + 8px);bottom:calc(env(safe-area-inset-bottom) + 8px);display:flex;gap:6px;z-index:3}
.fwbt .hbar button{min-height:42px;min-width:56px;padding:0 12px;border-radius:9px;border:1px solid var(--ln);background:rgba(8,22,44,.88);font-weight:800;font-size:13px}
.fwbt .hbar .rot.on{background:#14507a;border-color:#9ff0ff}
.fwbt .btend{position:absolute;inset:0;z-index:4;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0;transition:opacity .9s ease;background:rgba(2,6,14,.3)}
.fwbt .btend.on{opacity:1}.fwbt .btend>div{text-align:center}.fwbt .btend h2{margin:0;font-size:34px;font-weight:900;text-shadow:0 2px 8px #000}.fwbt .btend p{margin:4px 0 0;font-size:14px;font-weight:800;color:#cfe0f5}
.fwbt .fwov.qt{display:none}.fwbt .fwov.qt.on{display:flex}
@media (max-height:420px){.fwbt .btbtn{width:170px;height:128px}.fwbt .bfire{width:76px;height:76px}.fwbt .bmsl{right:86px;width:52px;height:52px}.fwbt .blk{right:12px;bottom:84px;width:48px;height:48px}.fwbt .brad{width:112px;height:56px;margin-left:-56px}.fwbt .btthr{top:46px;bottom:58px}}
@media (max-width:620px){.fwbr .fwb{flex-direction:column}.fwbr .fwside{width:auto;max-height:none;border-left:0;border-top:1px solid var(--ln)}.fwbt .pwb{display:none}.fwbt .bth .bo{display:none}}
`;

const lives = (st) => `<span class="tg life"><b>${"♥".repeat(Math.max(0, st.lives))}</b><i>${"♥".repeat(Math.max(0, FW.maxLives(st) - st.lives))}</i></span>`;
const goalLine = (g) => `<div class="gl${g.ok ? " ok" : ""}"><i>${g.ok ? "◆" : "◇"}</i><span>${FW.GOALS[g.k].name(g.n)}</span>${g.n > 1 ? `<em>${Math.min(g.v || 0, g.n)}/${g.n}</em>` : ""}</div>`;
// 아직 없는 파츠 목록 [{ slot, v, name, tag, g }]
function partsLeft() { const out = []; for (const slot of GP.SLOTS) for (const [v, V] of Object.entries(GP.PARTS[slot].variants)) if (V.price > 0 && !GP.variantOwns(slot, v)) out.push({ slot, v, name: V.name, tag: V.tag || "", sn: GP.PARTS[slot].short }); return out; }

const T = {
  // 태양계 정복 포인트는 한 전쟁에 한 번
  _fwState() { const st = FW.load(); if (st && st.over === "win" && !st.paid) { st.paid = 1; FW.store(st); GP.addPoints(Math.round(GP.FW_WIN_PTS * (GP.FW_PTS_K[st.diff] || 1)), "태양계 정복"); } return st; },
  _fwU() { return this._fw || (this._fw = { diff: "normal", report: null, confirmNew: false, msg: "", appr: -1, fadeIn: false, acc: 0, endT: 0, keys: new Set(), hudT: 0, saveT: 0, paused: false, speed: 1, pick: null }); },
  _fwHead(inner, back = "back") { return `<div class="fwh"><button class="bk" data-a="${back}" aria-label="뒤로">←</button>${inner}</div>`; },
  _fwMsg() { const u = this._fw; return u.msg && performance.now() - u.msgT < 2400 ? `<div class="fwmsg">${esc(u.msg)}</div>` : ""; },
  _fwSay(msg) { const u = this._fw; if (!msg) return true; u.msg = msg; u.msgT = performance.now(); const h = this.root.querySelector(".fwholo"); if (h) { let e = h.querySelector(".fwmsg"); if (!e) { e = document.createElement("div"); e.className = "fwmsg"; h.appendChild(e); } e.textContent = msg; clearTimeout(u.msgTm); u.msgTm = setTimeout(() => { const q = this.root.querySelector(".fwmsg"); if (q) q.remove(); }, 2400); } return false; },

  s_fleetwar() {
    const u = this._fwU(), st = this._fwState();
    this._fwLab = null;
    if (st && st.at >= 0 && !st.over && st.th) {
      if (this._bat && !this._bat.done) return this._fwBattleHtml(st, u);
      this._bat = null; return this._fwBriefHtml(st, u);
    }
    this._bat = null;
    return this._fwMapHtml(st, u);
  },

  // ── 성계도 ──
  _fwMapHtml(st, u) {
    if (!this._holo) this._holo = new Holo();
    this._fwInput();
    const state = (i) => (st ? (st.done[i] ? "done" : FW.isOpen(st, i) ? "open" : "lock") : i < 2 ? "open" : "lock");
    this._holo.sync({ planets: FW.PLANETS.map((_, i) => ({ st: state(i) })) });
    const col = { done: "#4fe0ff", open: "#ffd24a", lock: "#8a6a78" };
    const labs = FW.PLANETS.map((D, i) => { const s = state(i); return `<div class="fwlab" data-p="${i}" style="--c:${col[s]}"><b>${D.name}</b><span>${s === "done" ? "점령" : s === "open" ? `위협 ${i + 1}` : "잠김"}</span></div>`; }).join("");
    const rows = FW.PLANETS.map((D, i) => { const s = state(i); return `<button class="pl ${s}" style="--c:${col[s]}" data-a="fwp" data-v="${i}" ${s === "open" ? "" : "disabled"}><b>${D.name}</b><small>${s === "done" ? "점령" : `위협 ${i + 1}`}</small></button>`; }).join("");
    let ov = "";
    if (u.confirmNew) ov = `<div class="fwov"><div class="fwbox"><h3>새 전쟁</h3><p>지금 진행을 지우고 처음부터 다시 시작합니다.</p><div class="btns"><button data-a="fwnewno">취소</button><button class="pri" data-a="fwnewyes">새로 시작</button></div></div></div>`;
    else if (u.report) ov = this._fwReport(u.report);
    else if (st && st.over === "win" && !st.part) ov = this._fwPartPick(u);
    else if (st && st.over) ov = `<div class="fwov"><div class="fwbox"><h3>${st.over === "win" ? "태양계 정복" : "지휘력 소진 — 패배"}</h3><p>행성 ${FW.conquered(st)}/7 · 승 ${st.stats.won} · 패 ${st.stats.lost} · 달성 목표 ${st.goals}</p><div class="btns"><button class="pri" data-a="fwnewyes">새 전쟁</button></div></div></div>`;
    const nt = st && FW.GOAL_TIERS[st.tier];
    const tags = st ? `<span class="tg">정복 <b>${FW.conquered(st)}</b>/7</span>${lives(st)}<span class="tg gold opt">목표 <b>${st.goals}</b>${nt ? `/${nt[0]}` : ""}</span><span class="sp"></span><button class="gh" data-a="fwnew">새 전쟁</button>` : `<span class="tg">행성 선택</span>`;
    const diff = st ? `<div class="kv"><span>난이도</span><b>${FW.DIFFS.find((d) => d[0] === st.diff)[1]}</b></div>${nt ? `<div class="kv"><span>목표 ${nt[0]}개</span><b style="color:#ffd24a">+${Math.round(nt[1] * (GP.FW_PTS_K[st.diff] || 1))}P</b></div>` : ""}` : "";
    return `<div class="screen fwscr"><style>${CSS}</style>${this._fwHead(`<h2>함대전</h2>${tags}`)}<div class="fwb"><div class="fwl"><div class="fwholo map">${labs}${this._fwMsg()}</div></div>
      <div class="fwside"><div class="fwcard">${rows}</div>${diff}</div></div><div class="fwfade"></div>${ov}</div>`;
  },
  // ── 작전 브리핑: 목표 · 지휘 전략 · 달성 목표 → 출격 ──
  _fwBriefHtml(st, u) {
    const p = st.at, D = FW.PLANETS[p], Tt = st.th, O = FW.OBJ[Tt.obj], K = GP.FW_PTS_K[st.diff] || 1;
    const tags = `${lives(st)}<span class="tg">정복 <b>${FW.conquered(st)}</b>/7</span><span class="sp"></span>`;
    const strat = Tt.strats.map((k) => `<button data-a="fwstrat" data-v="${k}" class="${Tt.strat === k ? "on" : ""}" ${Tt.strat && Tt.strat !== k ? "disabled" : ""}><b>${FW.STRATS[k].name}</b><span>${FW.STRATS[k].txt}</span></button>`).join("");
    return `<div class="screen fwscr fwbr"><style>${CSS}${BCSS}</style>${this._fwHead(`<h2>${D.name}<small>위협 ${p + 1}</small></h2>${tags}`, "fwleave")}
      <div class="fwb"><div class="fwl brl"><div class="brf"><b style="color:#ffd24a">승리 조건</b> · ${O.name}<br>${O.txt}<br>제한 ${clock(FW.durOf(p))} · 시간이 끝나면 남은 전력을 견줍니다</div>
        <div class="brh">지휘 전략</div><div class="st3">${strat}</div>
        <div class="brh">달성 목표 <small>하나마다 +${Math.round(FW.GOAL_PTS * K)}P</small></div>${Tt.goals.map(goalLine).join("")}</div>
      <div class="fwside"><div class="fwcard"><div class="kv"><span>난이도</span><b>${FW.DIFFS.find((d) => d[0] === st.diff)[1]}</b></div><div class="kv"><span>아군</span><b>기함 + 함대 4</b></div><div class="kv"><span>조종</span><b>기함 1인칭</b></div><div class="kv"><span>지휘</span><b>전황 홀로그램</b></div></div>
        <button class="go" data-a="fwgo" ${Tt.strat ? "" : "disabled"}>${Tt.strat ? "출격" : "전략을 고르세요"}</button></div></div></div>`;
  },
  _fwReport(r) {
    const D = FW.PLANETS[r.p];
    const title = r.over === "win" ? "태양계 정복" : r.took ? `${D.name} 점령` : r.over === "lose" ? "지휘력 소진 — 패배" : `${D.name} 패배`;
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="fwov"><div class="fwbox"><h3 style="color:${r.win ? "#7fe6ff" : "#ff9a8a"}">${title}</h3>
      ${kv("결과", WHY[r.why] || "")}${kv("전투 시간", clock(r.t))}${kv("격침 · 손실", `<i style="color:#4fe0ff">${r.kills}</i> · <i style="color:#ff6a50">${r.lost}</i>`)}${kv("남은 전력", `<i style="color:#4fe0ff">${r.ratio[0]}%</i> : <i style="color:#ff6a50">${r.ratio[1]}%</i>`)}
      ${r.goalList.map((g) => goalLine({ ...g, v: g.ok ? g.n : 0 })).join("")}
      ${kv("포인트", `<i style="color:#ffd24a">+${r.pts}P</i>`)}${r.cpts ? kv(`기함 활약 · 격침 ${r.con.kill}`, `+${r.cpts}P`) : ""}${r.gpts ? kv(`달성 목표 ${r.goals}`, `+${r.gpts}P`) : ""}${r.tpts ? kv("목표 단계 보상", `+${r.tpts}P`) : ""}
      ${!r.win && !r.over ? kv("지휘력", `${"♥".repeat(Math.max(0, r.lives))}`) : ""}
      <div class="btns"><button class="pri" data-a="fwok">${r.over === "lose" ? "확인" : "성계도로"}</button></div></div></div>`;
  },

  _fwPartPick(u) {
    const L = partsLeft(), pk = u.pick;
    if (!L.length) return `<div class="fwov"><div class="fwbox"><h3>태양계 정복</h3><p>모든 파츠를 이미 갖고 있습니다.</p><div class="btns"><button class="pri" data-a="fwpartgo">+2000P 받기</button></div></div></div>`;
    return `<div class="fwov"><div class="fwbox"><h3 style="color:#7fe6ff">태양계 정복 — 파츠 선택</h3><div class="pk">${L.map((q) => `<button data-a="fwpart" data-v="${q.slot}:${q.v}" class="${pk === q.slot + ":" + q.v ? "on" : ""}"><b>${esc(q.name)}</b><span>${q.sn} · ${esc(q.tag)}</span></button>`).join("")}</div>
      <div class="btns"><button class="pri" data-a="fwpartgo" ${pk ? "" : "disabled"}>받기</button></div></div></div>`;
  },

  // ── 전투 화면: 기함 함교 1인칭 + 전황 홀로그램 ──
  _fwBattleHtml(st, u) {
    const bt = this._bat, B = bt.B, D = FW.PLANETS[B.p], O = FW.OBJ[B.obj];
    this._fwBatInput(); this._hudCv = null; bt.chips = new Map();
    return `<div class="screen fwscr fwbt"><style>${CSS}${BCSS}</style><div class="btv"></div><canvas class="fwhud"></canvas>
      <div class="bth"><button class="bk" data-a="back" aria-label="뒤로">←</button><b class="bn">${D.name}</b><span class="bo">${O.name}</span><span class="sp"></span><span class="tg tm"><b class="btt">0:00</b></span><div class="pwb" aria-label="전력"><i class="a"><u></u></i><i class="e"><u></u></i></div><button class="gh bhb" data-a="fwholo">전황</button></div>
      <div class="btthr"><div class="trk"><i class="thb"></i></div></div>
      <div class="btbtn"><button class="bmsl" data-a="fwmsl">미사일</button><button class="blk" data-a="fwlock">표적</button><button class="bfire" data-hold="fire">주포</button></div>
      <button class="brad" data-a="fwholo" aria-label="전황 홀로그램"></button><div class="btmsg"></div>
      <div class="bthol"><div class="holv"></div><div class="hhint">끌어서 함대 선택 · 눌러서 명령</div><div class="hch"></div>
        <div class="hbar"><button data-a="fwhall">전체</button><button data-a="fwhauto">자율</button><button data-a="fwhescort">호위</button><button data-a="fwhrot" class="rot">회전</button><button data-a="fwholo" class="cl">닫기</button></div></div>
      <div class="btend"><div></div></div>
      <div class="fwov qt"><div class="fwbox"><h3>후퇴</h3><p>지금 물러나면 패배로 칩니다.</p><div class="btns"><button data-a="fwqno">계속 싸운다</button><button class="pri" data-a="fwretreat">후퇴</button></div></div></div></div>`;
  },
  _fwBatInput() {
    if (this._fwBI) return; this._fwBI = true;
    const ps = new Map(), clampv = (v, a, b) => (v < a ? a : v > b ? b : v);
    const act = () => (this.screen === "setup" && this.sel.mode === "fleetwar" && this._bat && !this._bat.done && !this._bat.end ? this._bat : null);
    const AIM_R = 66;
    this.root.addEventListener("pointerdown", (e) => {
      const b = act(); if (!b || b.pause || e.button === 1 || !e.target.closest) return; const t = e.target;
      if (t.closest(".fwov")) return;
      if (t.closest(".bfire")) { ps.set(e.pointerId, { r: "fire" }); b.fireBtn++; return; }
      if (t.closest(".btthr")) { ps.set(e.pointerId, { r: "thr" }); this._fwThr(e.clientY); return; }
      if (t.closest("button")) return;
      if (b.holo) {
        if (!t.closest(".holv")) return;
        const other = [...ps.values()].filter((q) => q.r === "holo"); other.forEach((q) => (q.two = true));
        ps.set(e.pointerId, { r: "holo", x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: 0, two: other.length > 0, rot: e.button === 2 || b.rotMode || (e.pointerType === "mouse" && e.shiftKey) });
        b.hd = 0; b.hc = null; e.preventDefault(); return;
      }
      if (t.closest(".btv")) ps.set(e.pointerId, { r: "aim", x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: 0 });
    });
    addEventListener("pointermove", (e) => {
      const p = ps.get(e.pointerId), b = act(); if (!p) return; if (!b) return void ps.delete(e.pointerId);
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (p.r === "aim") {
        const ax = e.clientX - p.x0, ay = e.clientY - p.y0; p.moved = Math.max(p.moved, Math.hypot(ax, ay));
        const f = (v) => { const k = clampv(v / AIM_R, -1, 1); return Math.sign(k) * Math.pow(Math.abs(k), 1.3); };
        b.aim.x = Math.abs(ax) < 6 ? 0 : f(ax); b.aim.y = Math.abs(ay) < 6 ? 0 : f(ay); b.stick = { x0: p.x0, y0: p.y0, x: e.clientX, y: e.clientY };
      } else if (p.r === "thr") this._fwThr(e.clientY);
      else if (p.r === "holo") {
        const H = this._bh, hp = [...ps.values()].filter((q) => q.r === "holo");
        if (hp.length >= 2) {
          const [a, c] = hp, d = Math.hypot(a.x - c.x, a.y - c.y), cx = (a.x + c.x) / 2, cy = (a.y + c.y) / 2;
          if (b.hd) H.zoom(b.hd / Math.max(1, d)); if (b.hc) H.rotate(cx - b.hc.x, cy - b.hc.y); b.hd = d; b.hc = { x: cx, y: cy }; p.moved = 99; b.box = null;
        } else if (p.rot) { H.rotate(dx, dy); p.moved += Math.abs(dx) + Math.abs(dy); }
        else { p.moved = Math.hypot(e.clientX - p.x0, e.clientY - p.y0); if (p.moved > 10) b.box = { x0: p.x0, y0: p.y0, x1: e.clientX, y1: e.clientY, add: e.shiftKey }; }
      }
    });
    const up = (e) => {
      const p = ps.get(e.pointerId); if (!p) return; ps.delete(e.pointerId); const b = this._bat; if (!b) return;
      if (p.r === "fire") b.fireBtn = Math.max(0, b.fireBtn - 1);
      else if (p.r === "aim") { b.aim.x = b.aim.y = 0; b.stick = null; if (p.moved < 8 && performance.now() - p.t0 < 380 && e.type === "pointerup") this._fwTapLock(p.x0, p.y0); }
      else if (p.r === "holo") {
        if (![...ps.values()].some((q) => q.r === "holo")) { b.hd = 0; b.hc = null; }
        if (!p.two && e.type === "pointerup") {
          if (p.moved <= 10) this._fwHoloTap(e.clientX, e.clientY);
          else if (b.box && !p.rot) { const bx = b.box, ids = this._bh.boxSelect(bx.x0, bx.y0, bx.x1, bx.y1); if (!bx.add) this._bh.sel.clear(); ids.forEach((i) => this._bh.sel.add(i)); this._fwSelMsg(); }
        }
        if (!ps.size || p.r === "holo") b.box = null;
      }
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    this.root.addEventListener("wheel", (e) => { const b = act(); if (b && b.holo && e.target.closest && e.target.closest(".holv")) { e.preventDefault(); this._bh.zoom(e.deltaY > 0 ? 1.1 : 0.91); } }, { passive: false });
    this.root.addEventListener("contextmenu", (e) => { if (act() && e.target.closest && e.target.closest(".holv, .btv")) e.preventDefault(); });
    addEventListener("blur", () => { const b = this._bat; if (b) { b.fireBtn = 0; b.aim.x = b.aim.y = 0; b.stick = null; } ps.clear(); });
  },
  _fwThr(y) {
    const b = this._bat, trk = this.root.querySelector(".btthr .trk"); if (!b || !trk) return; const r = trk.getBoundingClientRect(), f = Math.max(0, Math.min(1, 1 - (y - r.top) / Math.max(1, r.height)));
    b.B.me.thr = -0.3 + 1.3 * f;
  },
  _fwBMsg(t) { const b = this._bat; if (!b) return; b.msg = t; b.msgT = 2.6; const e = this.root.querySelector(".btmsg"); if (e) { e.textContent = t; e.classList.add("on"); } },
  _fwSelMsg() { const n = this._bh.sel.size; this._fwBMsg(n ? `함대 ${n}개 선택 · 눌러서 명령` : "선택 없음"); },
  // 가까운 적 대형함 하나를 잠근다 (누른 자리 가까이, 또는 정면에 가장 가까운)
  _fwTapLock(x, y) {
    const b = this._bat, B = b.B, sb = this._sb, o = {}; let best = -1, bd = 58;
    for (const s of B.S) { if (s.side !== 1 || s.dead || s.warp > 0) continue; sb.project(s.x, s.y, s.z, o); if (!o.on || o.z > 1) continue; const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = s.id; } }
    B.lock = best >= 0 && B.lock !== best ? best : -1;
  },
  _fwLockNear() {
    const B = this._bat.B, me = B.me, cp = Math.cos(me.pit), fx = Math.sin(me.yaw) * cp, fy = Math.sin(me.pit), fz = Math.cos(me.yaw) * cp; let best = -1, bs = 0.55;
    for (const s of B.S) { if (s.side !== 1 || s.dead || s.warp > 0 || s.id === B.lock) continue; const dx = s.x - me.x, dy = s.y - me.y, dz = s.z - me.z, d = Math.hypot(dx, dy, dz) || 1, k = (dx * fx + dy * fy + dz * fz) / d - d * 0.00002 + (s.k === "des" ? -0.05 : 0); if (k > bs) { bs = k; best = s.id; } }
    B.lock = best;
  },
  // 홀로그램에서 눌렀다: 우리 함대면 고르기/풀기 · 고른 함대가 있으면 그곳으로 명령
  _fwHoloTap(x, y) {
    const b = this._bat, B = b.B, H = this._bh, pk = H.pick(x, y);
    if (pk && pk.k === "fleet" && pk.side === 0) {
      if (pk.id === 0) return void this._fwBMsg("기함 함대는 직접 조종합니다");
      if (H.sel.has(pk.id)) H.sel.delete(pk.id); else H.sel.add(pk.id); this.game.sound.play("click"); return void this._fwSelMsg();
    }
    if (!H.sel.size) return void this._fwBMsg("먼저 함대를 고르세요");
    const ids = [...H.sel].filter((i) => FW.orderOk(B, i)); if (!ids.length) return;
    let o, m;
    if (pk && pk.side === 1 && pk.k === "fleet") { o = { k: "atk", tf: pk.id, tgt: -1 }; m = `공격 · 함대 ${ids.length}개`; }
    else if (pk && pk.side === 1 && pk.k === "sta") { o = { k: "atk", tf: -1, tgt: pk.id }; m = `정거장 공격 · 함대 ${ids.length}개`; }
    else { const g = H.ground(x, y, H.selY()); if (!g) return; o = { k: "move", x: g.x, y: g.y, z: g.z, r0: 0 }; m = `이동 · 함대 ${ids.length}개`; }
    FW.order(B, ids, o); this.game.sound.play("confirm"); this._fwBMsg(m);
  },
  a_fwholo() {
    const b = this._bat; if (!b || b.end || b.pause) return; b.holo = !b.holo; b.aim.x = b.aim.y = 0; b.stick = null; b.box = null;
    const s = this.root.querySelector(".fwbt"); if (s) s.classList.toggle("hol", b.holo);
    if (b.holo) { this._bh.d = Math.max(this._bh.d, 7); this._fwChipSync(b, true); this._fwBMsg("끌어서 선택 · 눌러서 명령"); }
  },
  a_fwmsl() { const b = this._bat; if (b && !b.end && !b.pause) b.mslReq = 1; },
  a_fwlock() { if (this._bat && !this._bat.end) this._fwLockNear(); },
  a_fwhall() { const b = this._bat, H = this._bh; if (!b) return; H.sel.clear(); for (const f of b.B.F) if (FW.orderOk(b.B, f.id)) H.sel.add(f.id); this._fwSelMsg(); },
  a_fwhauto() { const b = this._bat, H = this._bh; if (!b || !H.sel.size) return void this._fwBMsg("함대를 고르세요"); FW.order(b.B, [...H.sel], null); this._fwBMsg("자율 행동으로 돌립니다"); },
  a_fwhescort() { const b = this._bat, H = this._bh; if (!b || !H.sel.size) return void this._fwBMsg("함대를 고르세요"); FW.order(b.B, [...H.sel].filter((i) => FW.orderOk(b.B, i)), { k: "follow", tgt: b.B.me.id }); this._fwBMsg("기함을 호위합니다"); },
  a_fwhrot(v, el) { const b = this._bat; if (!b) return; b.rotMode = !b.rotMode; if (el) el.classList.toggle("on", b.rotMode); this._fwBMsg(b.rotMode ? "한 손가락으로 시점 돌리기" : "한 손가락으로 선택"); },
  a_fwhsel(v) { const b = this._bat, H = this._bh, id = v | 0; if (!b || !FW.orderOk(b.B, id)) return; if (H.sel.has(id)) H.sel.delete(id); else H.sel.add(id); this._fwSelMsg(); },
  a_fwqno() { const b = this._bat; if (!b) return; b.pause = false; const q = this.root.querySelector(".fwov.qt"); if (q) q.classList.remove("on"); },
  a_fwretreat() { const b = this._bat; if (!b || b.end) return; if (!b.B.over) b.B.over = { win: false, why: "retreat" }; b.pause = false; this._fwFinish(); },
  _fwChipSync(b, force) {
    const el = this.root.querySelector(".hch"); if (!el) return; const B = b.B, H = this._bh;
    for (const f of B.F) {
      if (f.side !== 0) continue; let c = b.chips.get(f.id);
      if (!c) { c = document.createElement("button"); c.className = "hc"; c.dataset.a = f.id === 0 ? "" : "fwhsel"; c.dataset.v = f.id; c.innerHTML = `<b></b><i><u></u></i><em></em>`; c.querySelector("b").textContent = f.id === 0 ? "기함" : fnm(f, B); el.appendChild(c); b.chips.set(f.id, c); }
      const alive = FW.fleetAlive(B, f) > 0, hp = FW.fleetHp(B, f);
      c.classList.toggle("sel", H.sel.has(f.id)); c.classList.toggle("dead", !alive); c.classList.toggle("me", f.id === 0);
      c.querySelector("u").style.width = Math.round(Math.max(0, Math.min(1, hp)) * 100) + "%";
      c.querySelector("em").textContent = !alive ? "" : f.id === 0 ? "직접" : f.ord && f.ord.src === "me" ? (f.ord.k === "atk" ? "공격" : f.ord.k === "follow" ? "호위" : f.ord.k === "hold" ? "대기" : "이동") : "자율";
    }
  },

  // 한 프레임: 입력 → 시뮬 → 그림 → HUD
  _fwBattleFrame(dt) {
    const bt = this._bat, B = bt.B, sb = this._sb, H = this._bh, W = innerWidth, Ht = innerHeight; dt = Math.min(0.05, dt);
    const inp = this.game.input, k = inp.keys, sk = inp.sticks, I = B.in, edge = (code) => { const was = bt.kp[code]; bt.kp[code] = k.has(code); return bt.kp[code] && !was; };
    const ae = document.activeElement; if (ae && ae.tagName === "BUTTON" && ae.closest && ae.closest(".fwbt")) ae.blur();
    const ed = { h: edge("KeyH") | edge("KeyC") | edge("Tab"), f: edge("KeyF") | edge("ControlLeft"), t: edge("KeyT") };
    const pm = inp.isHeld("missile") && !bt.pm; bt.pm = inp.isHeld("missile"); const pc = inp.isHeld("camera") && !bt.pc; bt.pc = inp.isHeld("camera");
    if (!bt.end && !bt.pause) {
      if (ed.h || pc) this.a_fwholo();
      if (ed.t) this._fwLockNear();
      const me = B.me;
      I.dthr = Math.max(-1, Math.min(1, sk.ly)); I.yaw = Math.max(-1, Math.min(1, -(sk.lx + sk.rx) - bt.aim.x)); I.pit = Math.max(-1, Math.min(1, sk.ry - bt.aim.y));
      I.fire = k.has("Space") || inp.isHeld("fire") || bt.fireBtn > 0 ? 1 : 0;
      if (ed.f || pm || bt.mslReq) { I.msl = 1; bt.mslReq = 0; }
      bt.acc += dt; let n = 0; while (bt.acc >= 1 / 30 && n++ < 3) { FW.step(B, 1 / 30); bt.acc -= 1 / 30; if (B.over) break; } if (bt.acc > 0.2) bt.acc = 0;
      if (B.lock >= 0 && B.S[B.lock].dead) B.lock = -1;
      if (B.F.length > bt.nf) { for (let i = bt.nf; i < B.F.length; i++) if (B.F[i].rein) this._fwBMsg(B.F[i].side ? "적 증원이 도착했습니다" : "아군 증원이 도착했습니다"); bt.nf = B.F.length; }
      if (me.dead && !B.over) B.over = { win: false, why: "flag" };
    }
    if (B.over && !bt.end) { bt.end = 0.01; bt.holo = false; const s = this.root.querySelector(".fwbt"); if (s) s.classList.remove("hol"); const e = this.root.querySelector(".btend"); if (e) { e.firstChild.innerHTML = `<h2 style="color:${B.over.win ? "#7fe6ff" : "#ff9a8a"}">${B.over.win ? "승리" : "패배"}</h2><p>${WHY[B.over.why] || ""}</p>`; e.classList.add("on"); } }
    if (bt.end) { bt.end += dt; if (bt.end > 3.4) { this._fwFinish(); return true; } }
    sb.frame(dt, W, Ht);
    if (bt.holo) { H.frame(dt, W, Ht); this.game.draw(H.scene, H.camera, HOLO_BLOOM, 1); }
    else this.game.draw(sb.scene, sb.camera, bt.bloom || (bt.bloom = mapBloom(this.game.q)), 1);
    this._fwHud(bt, B, sb, H, W, Ht, dt);
    if ((bt.hudT -= dt) <= 0) { bt.hudT = 0.25; this._fwBatDom(bt, B); }
    if (bt.msgT > 0 && (bt.msgT -= dt) <= 0) { const e = this.root.querySelector(".btmsg"); if (e) e.classList.remove("on"); }
    return true;
  },
  _fwBatDom(bt, B) {
    const r = this.root, q = (s) => r.querySelector(s), me = B.me, left = Math.max(0, B.dur - B.t);
    const t = q(".btt"); if (t) { t.textContent = clock(left); t.parentNode.classList.toggle("end", left < 60); }
    const a = q(".pwb .a u"), e = q(".pwb .e u"); if (a) a.style.width = Math.round(Math.min(1, B.pwA) * 100) + "%"; if (e) e.style.width = Math.round(Math.min(1, B.pwE) * 100) + "%";
    const th = q(".thb"); if (th) th.style.bottom = Math.round(((me.thr + 0.3) / 1.3) * 100) + "%";
    const f = q(".bfire"); if (f) f.classList.toggle("rdy", me.bc >= 0.5);
    const m = q(".bmsl"); if (m) m.classList.toggle("cd", !FW.mslReady(B));
    if (bt.holo) this._fwChipSync(bt);
  },
  // HUD 캔버스: 조준 · 표적 괄호 · 계기 · 레이더 (1인칭) / 함대 이름표 · 선택 상자 (홀로그램)
  _fwHud(bt, B, sb, H, W, Ht, dt) {
    let cv = this._hudCv; if (!cv || !cv.isConnected) cv = this._hudCv = this.root.querySelector(".fwhud"); if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), pw = Math.round(W * dpr), ph = Math.round(Ht * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const g = (this._hudCtx && this._hudCtx.canvas === cv) ? this._hudCtx : (this._hudCtx = cv.getContext("2d")); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Ht);
    g.lineCap = "round"; g.lineJoin = "round";
    const CY = "#4fd8ff", RD = "#ff5a40", GD = "#ffd24a", o = {};
    if (bt.holo) {
      g.font = "800 11px system-ui,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      for (const f of B.F) {
        if (f.side !== 0) continue; const p = FW.fleetPos(B, f); if (!p.n) continue; H.project(p.x, p.y, p.z, o); if (!o.on) continue; const sel = H.sel.has(f.id), hp = FW.fleetHp(B, f), nm = f.id === 0 ? "기함" : fnm(f, B);
        g.fillStyle = "rgba(2,8,18,.7)"; g.fillRect(o.x - 18, o.y - 30, 36, 14); g.fillStyle = sel ? GD : f.id === 0 ? "#b8ffd0" : CY; g.fillText(nm, o.x, o.y - 23);
        g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(o.x - 15, o.y - 14, 30, 3); g.fillStyle = hp > 0.5 ? CY : hp > 0.25 ? GD : RD; g.fillRect(o.x - 15, o.y - 14, 30 * hp, 3);
        if (sel) { g.strokeStyle = GD; g.lineWidth = 1.5; g.beginPath(); g.arc(o.x, o.y, 15, 0, 7); g.stroke(); }
      }
      for (const f of B.F) {
        if (f.side !== 1) continue; const p = FW.fleetPos(B, f); if (!p.n) continue; H.project(p.x, p.y, p.z, o); if (!o.on) continue;
        g.strokeStyle = "rgba(255,90,64,.8)"; g.lineWidth = 1.2; g.strokeRect(o.x - 6, o.y - 6, 12, 12);
      }
      if (bt.box) { const x = Math.min(bt.box.x0, bt.box.x1), y = Math.min(bt.box.y0, bt.box.y1), w = Math.abs(bt.box.x1 - bt.box.x0), h = Math.abs(bt.box.y1 - bt.box.y0); g.fillStyle = "rgba(79,216,255,.12)"; g.fillRect(x, y, w, h); g.strokeStyle = "rgba(159,240,255,.9)"; g.lineWidth = 1.2; g.strokeRect(x, y, w, h); }
      return;
    }
    const S = Math.max(0.8, Math.min(1.25, Ht / 390)), cx = W / 2, cy = Ht / 2, me = B.me, foc = Ht / 2 / Math.tan((sb.camera.fov * Math.PI) / 360), cp = sb.cam.v, CL = FW.CL;
    // 피격: 가장자리가 붉게 천천히 물든다 (0.5초에 걸쳐 오르내림 · 옅게)
    bt.dmg += ((sb.shakeT > 0 ? 1 : 0) - bt.dmg) * Math.min(1, dt / 0.5);
    if (bt.dmg > 0.01) { const gr = g.createRadialGradient(cx, cy, Ht * 0.35, cx, cy, Math.hypot(cx, cy)); gr.addColorStop(0, "rgba(255,50,30,0)"); gr.addColorStop(1, `rgba(255,50,30,${(0.22 * bt.dmg).toFixed(3)})`); g.fillStyle = gr; g.fillRect(0, 0, W, Ht); }
    const brk = (x, y, h, c, lw) => { const l = Math.max(4, h * 0.38); g.strokeStyle = c; g.lineWidth = lw; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.moveTo(x + a * h, y + b * (h - l)); g.lineTo(x + a * h, y + b * h); g.lineTo(x + a * (h - l), y + b * h); g.stroke(); } };
    const arrow = (x, y, z, c) => { const d = sb.dirOf(x, y, z), a = Math.atan2(-d.y, d.x), X = Math.max(26, Math.min(W - 26, cx + Math.cos(a) * (cx - 30))), Y = Math.max(46, Math.min(Ht - 70, cy + Math.sin(a) * (cy - 60))); g.save(); g.translate(X, Y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(11, 0); g.lineTo(-7, -7); g.lineTo(-3, 0); g.lineTo(-7, 7); g.closePath(); g.fill(); g.restore(); };
    const objId = B.obj === "flag" ? B.foeFlag : B.obj === "fort" ? B.foeSta : -1;
    g.font = `800 ${Math.round(10 * S)}px system-ui,sans-serif`; g.textAlign = "left"; g.textBaseline = "alphabetic";
    let nl = 0;
    for (const s of B.S) {
      if (s.dead || s.warp > 0) continue; const d = Math.hypot(s.x - cp.x, s.y - cp.y, s.z - cp.z), locked = s.id === B.lock, isObj = s.id === objId;
      sb.project(s.x, s.y, s.z, o); const vis = o.on && o.z < 1;
      if (s.side === 0) { if (vis && d > 700 && s.k !== "des" && !s.me) { g.fillStyle = "rgba(79,216,255,.75)"; g.fillRect(o.x - 2, o.y - 2, 4, 4); } continue; }
      if (!vis) { if (locked) arrow(s.x, s.y, s.z, "#fff"); else if (isObj) arrow(s.x, s.y, s.z, GD); continue; }
      const h = Math.max(8, Math.min(150, (s.r * foc) / d)), c = isObj ? GD : RD;
      brk(o.x, o.y, locked ? h + 3 : h, locked ? "#fff" : c, locked ? 2 : isObj ? 1.8 : 1.2);
      if ((locked || (isObj && h > 16)) && nl++ < 3) {
        const hp = (s.hp + s.sh) / (s.hpM + s.shM); g.fillStyle = locked ? "#fff" : GD; g.fillText(`${CL[s.k].name}${isObj ? " ★" : ""}  ${(d / 1000).toFixed(1)}km`, o.x + h + 5, o.y - h + 10 * S);
        g.fillStyle = "rgba(255,255,255,.2)"; g.fillRect(o.x - h, o.y + h + 4, h * 2, 3); g.fillStyle = hp > 0.5 ? CY : hp > 0.25 ? GD : RD; g.fillRect(o.x - h, o.y + h + 4, h * 2 * Math.max(0, Math.min(1, hp)), 3);
      }
    }
    // 조준: 가운데 십자 + 주포 충전 호
    const bc = Math.max(0, Math.min(1, me.bc)), rdy = bc >= 0.5, firing = me.bT > 0, r1 = 15 * S;
    g.strokeStyle = firing ? "#fff" : rdy ? GD : CY; g.lineWidth = 1.6; g.globalAlpha = 0.9;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.beginPath(); g.moveTo(cx + a * r1 * 0.45, cy + b * r1 * 0.45); g.lineTo(cx + a * r1, cy + b * r1); g.stroke(); }
    g.beginPath(); g.arc(cx, cy, 1.6, 0, 7); g.fillStyle = g.strokeStyle; g.fill();
    g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,.14)"; g.beginPath(); g.arc(cx, cy, r1 + 8 * S, 0, 7); g.stroke();
    g.strokeStyle = rdy ? GD : CY; g.beginPath(); g.arc(cx, cy, r1 + 8 * S, -Math.PI / 2, -Math.PI / 2 + bc * Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    // 터치 조준 스틱
    if (bt.stick) { const s = bt.stick; g.strokeStyle = "rgba(159,240,255,.35)"; g.lineWidth = 1.5; g.beginPath(); g.arc(s.x0, s.y0, 66, 0, 7); g.stroke(); g.fillStyle = "rgba(159,240,255,.35)"; g.beginPath(); g.arc(Math.max(s.x0 - 66, Math.min(s.x0 + 66, s.x)), Math.max(s.y0 - 66, Math.min(s.y0 + 66, s.y)), 12, 0, 7); g.fill(); }
    // 계기: 선체 · 보호막 · 주포 충전 (함교 콘솔 위)
    const bw = 104 * S, by = Ht - 30 * S, gx = cx - 62 * S - bw - 18 * S, gx2 = cx + 62 * S + 18 * S;
    const bar = (x, y, v, c, nm) => { g.fillStyle = "rgba(2,8,18,.65)"; g.fillRect(x - 1, y - 1, bw + 2, 8 * S + 2); g.fillStyle = "rgba(255,255,255,.15)"; g.fillRect(x, y, bw, 8 * S); g.fillStyle = c; g.fillRect(x, y, bw * Math.max(0, Math.min(1, v)), 8 * S); g.fillStyle = "#cfe0f5"; g.fillText(nm, x, y - 3); };
    const hu = me.hp / me.hpM, sh = me.sh / Math.max(1, me.shM);
    bar(gx, by - 18 * S, hu, hu > 0.5 ? "#6fe08a" : hu > 0.25 ? GD : RD, "선체"); bar(gx, by + 2, sh, CY, "보호막"); bar(gx2, by - 18 * S, bc, rdy ? GD : "#7fa8c8", "주포"); bar(gx2, by + 2, Math.max(0, Math.min(1, (me.thr + 0.3) / 1.3)), "#9fc0e0", "속도");
    // 미니 레이더(작은 3D 홀로그램): 기함이 가운데 · 정면이 위. 누르면 전황 홀로그램
    const R = 54 * S, rx = cx, ry = Ht - 34 * S, RG = 4600, ryk = 0.42, sn = Math.sin(me.yaw), cs = Math.cos(me.yaw);
    g.save(); g.beginPath(); g.ellipse(rx, ry, R, R * ryk + 2, 0, 0, 7); g.fillStyle = "rgba(6,28,44,.55)"; g.fill(); g.strokeStyle = "rgba(79,216,255,.6)"; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.ellipse(rx, ry, R * 0.5, R * 0.5 * ryk, 0, 0, 7); g.strokeStyle = "rgba(79,216,255,.25)"; g.stroke(); g.restore();
    for (const s of B.S) {
      if (s.dead || s === me || s.warp > 0) continue; const dx = s.x - me.x, dz = s.z - me.z, f = dx * sn + dz * cs, rt = -dx * cs + dz * sn, dy = s.y - me.y; let px = rt / RG, pz = f / RG; const l = Math.hypot(px, pz); if (l > 1) { px /= l; pz /= l; }
      const X = rx + px * R, Y = ry - pz * R * ryk - (dy / RG) * R * 0.5, c = s.side ? RD : CY, z = s.k === "sta" || s.k === "flag" ? 3.2 : s.k === "des" ? 1.6 : 2.4;
      g.fillStyle = c; g.fillRect(X - z / 2, Y - z / 2, z, z); if (s.id === B.lock) { g.strokeStyle = "#fff"; g.strokeRect(X - 4, Y - 4, 8, 8); }
    }
    g.fillStyle = "#b8ffd0"; g.beginPath(); g.moveTo(rx, ry - 5); g.lineTo(rx - 3.5, ry + 3); g.lineTo(rx + 3.5, ry + 3); g.closePath(); g.fill();
  },

  // 매 프레임: 전투 중이면 함교 1인칭(또는 전황 홀로그램), 성계도면 태양계 홀로그램을 그린다
  fwFrame(dt) {
    if (this.screen !== "setup" || this.sel.mode !== "fleetwar") return false;
    if (this._bat && !this._bat.done && this.root.querySelector(".fwbt")) return this._fwBattleFrame(dt);
    const el = this.root.querySelector(".fwholo.map"); if (!el) return false;
    const u = this._fw, r = el.getBoundingClientRect(), rect = { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, o = {};
    dt = Math.min(0.05, dt);
    const H = this._holo; if (!H) return false;
    H.frame(dt, rect, innerWidth, innerHeight);
    if (!el.isConnected) return true;   // 접근이 끝나 화면이 바뀌었다
    const labs = this._fwLab || (this._fwLab = [...el.querySelectorAll(".fwlab")]);
    for (const L of labs) { const i = +L.dataset.p; H.screen(i, o); L.style.transform = `translate(${Math.round(o.x - r.left)}px,${Math.round(o.y - r.top - o.r * (i === 5 ? 1.5 : 1.15) - 4)}px) translate(-50%,-100%)`; }
    if (u.appr >= 0) { const f = this.root.querySelector(".fwfade"); if (f) f.classList.toggle("on", H.appK > 0.84); }
    this.game.draw(H.scene, H.camera, HOLO_BLOOM, 1);
    return true;
  },

  // 성계도 입력: 끌어서 돌리기 · 두 손가락/휠로 확대 · 눌러서 행성 고르기
  _fwInput() {
    if (this._fwIn) return; this._fwIn = true;
    const pts = new Map(); let moved = 0, pinch = 0;
    const on = () => this.screen === "setup" && this.sel.mode === "fleetwar" && this.root.querySelector(".fwholo.map");
    const inHolo = (e) => on() && e.target.closest && e.target.closest(".fwholo") && !e.target.closest("button, .fwbox");
    this.root.addEventListener("pointerdown", (e) => {
      if (on() && this._fw.appr >= 0) { this._holo.skipApproach(); return; }
      if (!inHolo(e) || e.button === 1) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) { moved = 0; const V = this._holo; if (V) V.vy = V.vp = 0; } pinch = 0;
    });
    addEventListener("pointermove", (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      const V = this._holo; if (!V) return;
      if (pts.size >= 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch && Math.abs(d - pinch) > 0.5) V.zoomBy(pinch / Math.max(1, d));
        pinch = d; moved = 99;
      } else { moved += Math.abs(dx) + Math.abs(dy); if (moved > 10) V.drag(dx, dy); }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId); pinch = 0;
      if (!pts.size && moved > 10 && e.type === "pointerup") { const V = this._holo; if (V && V.release) V.release(); }
      if (!pts.size && moved <= 10 && e.type === "pointerup" && on()) this._fwTap(e.clientX, e.clientY);
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    this.root.addEventListener("wheel", (e) => { if (inHolo(e)) { e.preventDefault(); this._holo.zoomBy(e.deltaY > 0 ? 1.1 : 0.91); } }, { passive: false });
    this.root.addEventListener("contextmenu", (e) => { if (inHolo(e)) e.preventDefault(); });
  },
  _fwTap(x, y) {
    if (this.root.querySelector(".fwholo.map")) { const i = this._holo.pick(x, y); if (i >= 0) { this.game.sound.play("click"); this.a_fwp(i); } }
  },
  _fwReset() { const u = this._fw; Object.assign(u, { report: null, confirmNew: false, msg: "", appr: -1, paused: false, pick: null, endT: 0 }); },

  a_fwdiff(v) { this._fw.diff = v; this.redraw(); },
  a_fwnew() { this._fw.confirmNew = true; this.redraw(); },
  a_fwnewno() { this._fw.confirmNew = false; this.redraw(); },
  a_fwnewyes() { FW.clear(); this._fwReset(); this._bat = null; this.redraw(); },
  // 행성을 고른다: 열린 행성이면 접근 연출 → 작전 브리핑
  a_fwp(v) {
    const u = this._fwU(), i = v | 0; if (u.appr >= 0 || u.report || u.confirmNew) return;
    let st = this._fwState();
    if (st && st.over) return;
    if (st ? !FW.isOpen(st, i) : i > 1) { this._fwSay(st && st.done[i] ? "점령한 행성입니다" : "아직 갈 수 없습니다"); return; }
    if (!st) { st = FW.newState(FW.DEFAULT_DIFF); FW.store(st); }
    u.appr = i;
    const scr = this.root.querySelector(".fwscr"); if (scr) scr.classList.add("appr");
    this._holo.approach(i, () => {
      u.appr = -1;
      const s = FW.load(); if (!s || FW.enter(s, i)) return this.redraw();
      FW.store(s); Object.assign(u, { fadeIn: true, endT: 0 });
      this.redraw();
    });
  },
  // 브리핑에서 나간다 (아직 싸우지 않았으니 벌이 없다)
  a_fwleave() { const st = FW.load(); if (!st) return; FW.leave(st); FW.store(st); this._bat = null; this.redraw(); },
  a_fwstrat(v) { const st = FW.load(); if (!st || !st.th || !FW.choose(st, v)) return; FW.store(st); this.game.sound.play("confirm"); this.redraw(); },
  // 출격: 전투를 만들고 함교 1인칭 화면으로
  a_fwgo() {
    const st = FW.load(); if (!st || !st.th || !st.th.strat) return;
    const q = this.game.q;
    if (this._sb && this._sb.q !== q) { this._sb.dispose(); this._sb = null; }
    if (!this._sb) this._sb = new SpaceBattle(this.game.renderer, q);
    if (!this._bh) this._bh = new BattleHolo();
    const B = FW.makeBattle(st); this._sb.bind(B); this._bh.bind(B);
    this._bat = { B, acc: 0, holo: false, pause: false, end: 0, done: false, dmg: 0, aim: { x: 0, y: 0 }, fireBtn: 0, mslReq: 0, kp: {}, hudT: 0, msgT: 0, nf: B.F.length, chips: new Map(), rotMode: false, stick: null, box: null };
    this.redraw();
  },
  // 판 끝: 정산 · 포인트 · 결과 창
  _fwFinish() {
    const u = this._fw, bt = this._bat, st = FW.load(); if (!st || !st.th || !bt) { this._bat = null; return this.redraw(); }
    bt.done = true;
    const rep = FW.finishBattle(st, bt.B); this._bat = null; if (!rep) return this.redraw();
    const K = GP.FW_PTS_K[st.diff] || 1;
    rep.cpts = Math.round(rep.con.units * FW.CON_PTS * K); rep.gpts = Math.round(rep.goals * FW.GOAL_PTS * K); rep.tpts = Math.round(rep.tiers.reduce((a, b) => a + b, 0) * K);
    rep.pts = Math.round(GP.FW_ROUND_PTS[rep.win ? 1 : 0] * K * (1 + 0.2 * rep.p)) + (rep.took ? Math.round(GP.FW_PLANET_PTS * K * (1 + 0.25 * rep.p)) : 0);
    FW.store(st);
    GP.addPoints(rep.pts + rep.cpts + rep.gpts + rep.tpts, rep.took ? `${FW.PLANETS[rep.p].name} 점령` : "함대전 참전");
    u.report = rep; u.endT = 0;
    this.redraw();
  },
  // 결과 창을 닫는다. 점령했으면 성계도에서 그 행성에 아군 색 고리가 번진다
  a_fwok() { const u = this._fw, r = u.report; u.report = null; this.redraw(); if (r && r.took && this._holo) this._holo.pulse(r.p); },
  a_fwpart(v) { this._fw.pick = v; this.redraw(); },
  // 정복 보상 파츠를 받는다 (한 전쟁에 한 번)
  a_fwpartgo() {
    const u = this._fw, st = FW.load(); if (!st || st.over !== "win" || st.part) return;
    const L = partsLeft();
    if (!L.length) GP.addPoints(2000, "태양계 정복");
    else { const q = L.find((x) => x.slot + ":" + x.v === u.pick); if (!q) return; GP.grantPart(0, Math.random, { kind: `part.${q.slot}`, v: q.v }); GP.claimParts(); this._fwSay(`${q.name} 획득`); }
    st.part = 1; FW.store(st); u.pick = null; this.game.sound.play("confirm"); this.redraw();
  },
};

export const FW_META = { name: "함대전", en: "FLEET WAR", c: "#4aa8ff" };

export function installFleetWar(UI) {
  Object.assign(UI.prototype, T);
  const P = UI.prototype, setup = P.s_setup, back = P.a_back;
  P.s_setup = function (...a) { return this.sel.mode === "fleetwar" ? this.s_fleetwar() : setup.apply(this, a); };
  // 뒤로: 전투 중에는 홀로그램을 먼저 닫고, 그다음 후퇴 확인 · 브리핑에서는 성계도로
  P.a_back = function (...a) {
    if (this.screen === "setup" && this.sel.mode === "fleetwar" && this.game.state !== "pause") {
      const u = this._fw, st = FW.load(), bt = this._bat;
      if (u && u.appr >= 0) return;
      if (bt && !bt.done) {
        if (bt.end) return;
        if (bt.holo) return this.a_fwholo();
        bt.pause = !bt.pause; const q = this.root.querySelector(".fwov.qt"); if (q) q.classList.toggle("on", bt.pause); return;
      }
      if (st && st.at >= 0 && !st.over && st.th) return this.a_fwleave();
    }
    return back.apply(this, a);
  };
}
