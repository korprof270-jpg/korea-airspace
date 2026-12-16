// 함대전 메뉴 화면 (ui.js 의 UI 클래스에 덧붙인다 — installFleetWar). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  · 성계도(sel.mode === "fleetwar"): 태양계 홀로그램(fleetwarholo.js) + 옆의 행성 목록. 열린 행성을 누르면 시점이 그 행성으로 날아들고(접근) 전역 맵으로 넘어간다
//  · 전역 맵(fleetwarmap.js): 처음에 지휘관이 내놓은 전략 셋 가운데 하나를 고른다(달성 목표 셋도 함께 보여 준다). 고르면 전역이 흐르기 시작한다
//    전장을 누르면 옆 칸에 정보(우세도 · 양쪽 함대 · 지형 · 승리 조건 후보)가 뜨고 '지원 출격' 으로 직접 들어간다(시점이 그 전장으로 파고든 뒤 드론 전투 — modes/fleetwar.js)
//    전술 카드: 손패의 카드를 끌어 전장 위에 놓는다 — 아군에게 거는 것(버프)과 적에게 거는 것(디버프). 그 전장의 싸움에 일정 시간 얹힌다. 끄는 동안 놓을 수 있는 전장이 밝아지고, 밖에 놓으면 손패로 돌아온다
//    (전장을 고른 채 카드를 누르거나 1~4 키를 눌러도 된다). 전장 이름표 아래의 작은 둥근 표지 = 걸린 효과와 남은 시간. ⏸ = 멈춤
//    시점: 한 손가락/왼쪽 끌기 = 옮기기 · 두 손가락 = 돌리기·확대·기울이기 · 오른쪽 끌기 = 돌리기·기울이기 · 휠 = 확대 · 옆 단추 = 탑 · 사선 · 저각 · 추적 · 처음
//    키보드: 방향키/WASD 옮기기 · Q/E 돌리기 · R/V 기울이기 · +/− 확대 · 0 처음 시점 · Space 멈춤 · 1~4 카드 · Enter 출격
//  · 전역이 끝나면(시간 종료 · 본진 점령) 결과 창: 포인트(판 · 점령 · 달성 목표 · 목표 단계). 태양계를 모두 정복하면 포인트와 함께 파츠 하나를 골라 받는다(한 전쟁에 한 번)
//  · 지역 전투(RegionMap · fleetwarcore.js 의 T.rb): 영토를 눌러 진입 연출이 끝나면 FPV 대신 '지역 전투 맵'(평면 + 3D 지형)이 열린다. 실시간으로 흐르고, 18초마다 11초 동안 명령 창이 열린다
//    함대(왼쪽 칩이나 함선)를 고르고 이동(지형을 누름) · 공격(적 함대나 거점을 누름) · 방어 · 수리를 정해 '확정' (정하지 않으면 이전 명령을 잇는다). 시간은 멈추지 않는다
//    '출격' = 같은 영토의 드론 출격(FPV) → 끝나면 지역 전투로 돌아와 결과가 반영된다. 끝나면 결과 창 → 전역으로 물러나며 넓어진다 · 철수 = 앞으로 가는 단추(확인)
//  · 진행은 fleetwarcore.js 가 records 에 저장한다 (이어 하기 — 전역은 몇 초마다 통째로)
import * as FW from "./fleetwarcore.js";
import * as GP from "./garage.js";
import { Holo, HOLO_BLOOM } from "./fleetwarholo.js";
import { TheaterMap, RegionMap, mapBloom } from "./fleetwarmap.js";
import { fwMapId } from "./maps/fwzones.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const RARC = ["#9fb4cc", "#4fa8ff", "#c58cff"], OWNC = { 1: "#4fe0ff", 0: "#ffc860", [-1]: "#ff6a50" }, OWNN = { 1: "아군", 0: "교착", [-1]: "적" };
const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
const SORTIE_PTS = 30, RGN_PTS = 40;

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
.fwscr .fwme{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:2;min-width:48px;height:34px;padding:0 9px;border-radius:9px;border:1.5px solid #4fe0ff;background:rgba(6,20,40,.88);color:#9fefff;font-size:12px;font-weight:900;white-space:nowrap}
.fwscr .fwme.on{border-color:#ffe9a8;color:#fff;background:rgba(48,40,10,.92)}
.fwscr .ord{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:6px 0 2px}
.fwscr .ord button{min-height:40px;border-radius:8px;border:1px solid rgba(120,170,220,.25);background:rgba(12,24,46,.85);font-size:13px;font-weight:900;color:#cfe0f5}
.fwscr .ord button.on{border-color:#ffd25a;color:#ffe9a8;background:rgba(60,48,10,.85)}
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
.fwscr .fwatm{position:absolute;inset:0;z-index:4;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(110,170,255,0) 34%,rgba(70,120,210,.3) 72%,rgba(3,8,18,.8) 100%)}
.fwscr .fwcancel{display:none;position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:6;padding:9px 26px;border-radius:18px;background:rgba(5,12,26,.92);border:1px solid var(--ln);font-weight:900;font-size:13px}
.fwscr.ent .fwcancel{display:block}
@keyframes fwfo{from{opacity:1}to{opacity:0}}
.fwscr.appr .fwside,.fwscr.appr .fwlab,.fwscr.appr .fwvw,.fwscr.appr .fwdock{opacity:0}
.fwscr .fwvw{position:absolute;right:6px;top:6px;display:flex;flex-direction:column;gap:4px;z-index:2;transition:opacity .35s}
.fwscr .fwvw button{width:42px;height:34px;border-radius:8px;border:1px solid var(--ln);background:rgba(10,24,48,.86);font-size:11.5px;font-weight:800;color:#cfe0f5}
.fwscr .rgch{position:absolute;left:6px;top:6px;display:flex;flex-direction:column;gap:4px;z-index:2}
.fwscr .rgc{width:86px;min-height:38px;padding:3px 6px 5px;border-radius:8px;border:1.5px solid var(--ln);background:rgba(6,16,34,.88);text-align:left;font-size:11.5px;font-weight:900;line-height:1.2;position:relative;overflow:hidden}
.fwscr .rgc b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fwscr .rgc small{display:block;font-size:10px;color:#9fc0e0;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fwscr .rgc i{position:absolute;left:0;bottom:0;height:3px;width:100%;background:#4fe0ff;transition:width .4s}
.fwscr .rgc.lo i{background:#ff8a5a}
.fwscr .rgc.on{border-color:#e8f6ff;background:rgba(20,80,122,.92)}
.fwscr .rgc.pd{border-color:#ffd25a}.fwscr .rgc.pd small{color:#ffe08a}
.fwscr .rgc.dead{opacity:.4}
.fwscr .rgd{gap:5px}
.fwscr .rgt{flex:1.3 1 0;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:5px;padding:0 9px;border-radius:8px;border:1.5px solid var(--ln);background:rgba(8,18,38,.9);font-size:12px;font-weight:900;color:#cfe0f5}
.fwscr .rgt span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fwscr .rgbar{height:7px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden}
.fwscr .rgbar u{display:block;height:100%;width:0;background:#4a7fa8}
.fwscr .rgt.open .rgbar u{background:#ffd25a}
.fwscr .rgo{flex:2.4 1 0;display:flex;gap:4px;min-width:0}
.fwscr .rgo button,.fwscr .rgok,.fwscr .rgsk{min-height:44px;border-radius:9px;border:1px solid rgba(120,170,220,.3);background:rgba(14,28,54,.92);font-size:13.5px;font-weight:900;color:#dbe9fa}
.fwscr .rgo button{flex:1;min-width:0}
.fwscr .rgo button.on{border-color:#ffd25a;color:#ffe9a8;background:rgba(60,48,10,.9)}
.fwscr .rgok{flex:.8 1 0;border-color:#9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c}
.fwscr .rgsk{flex:.9 1 0}
.fwscr .rgo button:disabled,.fwscr .rgok:disabled,.fwscr .rgsk:disabled{opacity:.42}
.fwscr .rghint{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);padding:5px 12px;border-radius:8px;background:rgba(3,8,18,.9);border:1px solid #ffd25a;font-size:12.5px;font-weight:800;color:#ffe9a8;pointer-events:none;white-space:nowrap;z-index:2}
.fwscr .rghint:empty{display:none}
.fwscr .fwholo.rg .fwlog{left:100px;top:6px;width:min(230px,calc(100% - 170px))}
.fwscr .fwlab.rp b{font-size:11.5px}
.fwscr .tg.gg .gb{display:block;position:relative;width:92px;height:8px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden}
.fwscr .tg.gg .gb u{position:absolute;top:0;bottom:0;display:block;width:0;transition:width .5s}
.fwscr .tg.gg .ga{left:0;background:#4fe0ff}.fwscr .tg.gg .ge{right:0;background:#ff6a50}
.fwscr .tg.gg{padding:9px}
.fwscr .tg.rtm b{font-variant-numeric:tabular-nums}.fwscr .tg.rtm.end b{color:#ff8a7a}
@media (max-height:420px){.fwscr .rgc{min-height:34px;padding:2px 6px 5px}.fwscr .rgch{gap:3px}.fwscr .rgo button,.fwscr .rgok,.fwscr .rgsk{min-height:42px}}
@media (max-width:620px){.fwscr .fwb{flex-direction:column}.fwscr .fwside{width:auto;max-height:36%;border-left:0;border-top:1px solid var(--ln)}.fwscr .tg.opt{display:none}}
@media (max-height:420px){.fwscr .fwvw button{height:30px}.fwscr .card{height:46px}.fwscr .fwlog div{font-size:10.5px;line-height:1.25}.fwscr .fwlog{top:5px;left:6px;width:min(206px,calc(100% - 62px))}}
`;

const lives = (st) => `<span class="tg life"><b>${"♥".repeat(Math.max(0, st.lives))}</b><i>${"♥".repeat(Math.max(0, FW.maxLives(st) - st.lives))}</i></span>`;
const goalLine = (g) => `<div class="gl${g.ok ? " ok" : ""}"><i>${g.ok ? "◆" : "◇"}</i><span>${FW.GOALS[g.k].name(g.n)}</span>${g.n > 1 ? `<em>${Math.min(g.v || 0, g.n)}/${g.n}</em>` : ""}</div>`;
// 아직 없는 파츠 목록 [{ slot, v, name, tag, g }]
function partsLeft() { const out = []; for (const slot of GP.SLOTS) for (const [v, V] of Object.entries(GP.PARTS[slot].variants)) if (V.price > 0 && !GP.variantOwns(slot, v)) out.push({ slot, v, name: V.name, tag: V.tag || "", sn: GP.PARTS[slot].short }); return out; }

const T = {
  // 태양계 정복 포인트는 한 전쟁에 한 번
  _fwState() { const st = FW.load(); if (st && st.over === "win" && !st.paid) { st.paid = 1; FW.store(st); GP.addPoints(Math.round(GP.FW_WIN_PTS * (GP.FW_PTS_K[st.diff] || 1)), "태양계 정복"); } return st; },
  _fwU() { return this._fw || (this._fw = { diff: "normal", report: null, confirmNew: false, msg: "", appr: -1, fadeIn: false, acc: 0, endT: 0, keys: new Set(), hudT: 0, saveT: 0, paused: false, speed: 1, pick: null, launching: false }); },
  _fwHead(inner, back = "back") { return `<div class="fwh"><button class="bk" data-a="${back}" aria-label="뒤로">←</button>${inner}</div>`; },
  _fwMsg() { const u = this._fw; return u.msg && performance.now() - u.msgT < 2400 ? `<div class="fwmsg">${esc(u.msg)}</div>` : ""; },
  _fwSay(msg) { const u = this._fw; if (!msg) return true; u.msg = msg; u.msgT = performance.now(); const h = this.root.querySelector(".fwholo"); if (h) { let e = h.querySelector(".fwmsg"); if (!e) { e = document.createElement("div"); e.className = "fwmsg"; h.appendChild(e); } e.textContent = msg; clearTimeout(u.msgTm); u.msgTm = setTimeout(() => { const q = this.root.querySelector(".fwmsg"); if (q) q.remove(); }, 2400); } return false; },

  s_fleetwar() {
    const u = this._fwU(), st = this._fwState();
    this._fwLab = null;
    if (st && st.at >= 0 && !st.over && st.th) {
      if (u.rg && !(st.th.rb || u.rg.res)) u.rg = null;   // 낡은 지역 전투 화면
      if (st.th.rb && !u.rg) this._fwRgResume(st, u);
      if (u.rg) return this._fwRegionHtml(st, u);
      return this._fwTheaterHtml(st, u);
    }
    if (u.rg) u.rg = null;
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
  _fwReport(r) {
    const D = FW.PLANETS[r.p];
    const title = r.over === "win" ? "태양계 정복" : r.took ? `${D.name} 점령` : r.over === "lose" ? "지휘력 소진 — 패배" : `${D.name} 패배`;
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="fwov"><div class="fwbox"><h3 style="color:${r.win ? "#7fe6ff" : "#ff9a8a"}">${title}</h3>
      ${kv("전장", `<i style="color:#4fe0ff">${r.sec[0]}</i> : <i style="color:#ff6a50">${r.sec[1]}</i>${r.why === "hq" ? " · 본진 점령" : ""}`)}
      ${r.goalList.map((g) => goalLine({ ...g, v: g.ok ? g.n : 0 })).join("")}
      ${kv("포인트", `<i style="color:#ffd24a">+${r.pts}P</i>`)}${r.gpts ? kv(`달성 목표 ${r.goals}`, `+${r.gpts}P`) : ""}${r.tpts ? kv("목표 단계 보상", `+${r.tpts}P`) : ""}
      ${r.card ? kv("새 카드", FW.CARDS[r.card].name) : ""}${!r.win && !r.over ? kv("지휘력", `${"♥".repeat(Math.max(0, r.lives))}`) : ""}
      <div class="btns"><button class="pri" data-a="fwok">${r.over === "lose" ? "확인" : "성계도로"}</button></div></div></div>`;
  },
  // 정복 보상: 아직 없는 파츠 가운데 하나를 고른다
  _fwPartPick(u) {
    const L = partsLeft(), pk = u.pick;
    if (!L.length) return `<div class="fwov"><div class="fwbox"><h3>태양계 정복</h3><p>모든 파츠를 이미 갖고 있습니다.</p><div class="btns"><button class="pri" data-a="fwpartgo">+2000P 받기</button></div></div></div>`;
    return `<div class="fwov"><div class="fwbox"><h3 style="color:#7fe6ff">태양계 정복 — 파츠 선택</h3><div class="pk">${L.map((q) => `<button data-a="fwpart" data-v="${q.slot}:${q.v}" class="${pk === q.slot + ":" + q.v ? "on" : ""}"><b>${esc(q.name)}</b><span>${q.sn} · ${esc(q.tag)}</span></button>`).join("")}</div>
      <div class="btns"><button class="pri" data-a="fwpartgo" ${pk ? "" : "disabled"}>받기</button></div></div></div>`;
  },

  // ── 전역 맵 ──
  _fwMapView(st) {
    const q = this.game.q;
    if (this._map && this._map.q !== q) { this._map.dispose(); this._map = null; }
    if (!this._map) this._map = new TheaterMap(this.game.renderer, q);
    this._fwInput();
    const mp = this._map;
    if (mp.p !== st.at) mp.setPlanet(st.at);
    mp.T = st.th;
    return mp;
  },
  _fwSecInfo(Tt, s) {
    const S = Tt.S[s]; if (!S.kn) return `<div class="inf" style="--c:#7f93ad"><h4>미확인 전장</h4></div><span class="sp"></span><button class="go" data-a="fwsortie" ${FW.canSortie(Tt, s) ? "disabled" : ""}>${FW.canSortie(Tt, s) ? "깊은 전장" : "지원 출격"}</button>`;
    const vis = FW.visible(Tt, s), [a, b] = FW.forces(Tt, s), na = Tt.F.filter((f) => f.side === 0 && !f.dead && f.at === s && f.to < 0).length, nb = Tt.F.filter((f) => f.side === 1 && !f.dead && f.at === s && f.to < 0).length;
    const why = FW.canSortie(Tt, s), cd = Tt.sortieCd > Tt.t ? Math.ceil(Tt.sortieCd - Tt.t) : 0, M = FW.sectorMod(S);
    const str = (v) => (v <= 0 ? "없음" : v < 0.8 ? "약함" : v < 1.8 ? "보통" : v < 3 ? "강함" : "매우 강함");
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="inf" style="--c:${OWNC[S.own]}"><h4>${esc(S.name)}<small>${OWNN[S.own]}</small></h4>${vis ? `<span class="cb"><u style="width:${Math.round((S.c + 100) / 2)}%"></u></span>` : ""}
      ${kv("아군", na ? `${na}함대 · ${str(a)}` : "없음")}${kv("적", vis ? (nb ? `${nb}함대 · ${str(b)} ${b.toFixed(1)}` : "없음") : "알 수 없음")}${M.txt ? kv("지형", M.txt) : ""}
      ${FW.effects(Tt, s).length ? `<div class="ob">${FW.effects(Tt, s).map((e) => `<span class="${FW.CARDS[e.k].buff ? "b" : "d"}">${FW.CARDS[e.k].name} ${Math.ceil(e.left / 5) * 5}</span>`).join("")}</div>` : ""}
      <div class="kv"><span>승리 조건 후보</span><b>${S.objs.length}</b></div>${vis ? `<div class="ob">${S.objs.map((k) => `<span>${FW.OBJ[k].name}</span>`).join("")}</div>` : ""}</div>
      <span class="sp"></span><button class="sl" data-a="fwgo" style="--c:#4fd8ff"><b>내 함대 파견</b></button><button class="go" data-a="fwsortie" ${why ? "disabled" : ""}>${cd ? `재정비 ${cd}` : why && why !== "재정비 중입니다" ? esc(why.replace("입니다", "")) : "지원 출격"}</button>`;
  },
  // 내 함대(기함) 패널: 임무 넷 · 전장을 눌러 목표 지정 · 명령 해제
  _fwFleetInfo(Tt, u) {
    const f = FW.myFleet(Tt), O = Tt.ord, kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    const st = f.dead ? "격침" : f.to >= 0 ? "이동 중" : O && f.at === O.goal ? "임무 중" : "대기";
    return `<div class="inf" style="--c:#4fd8ff"><h4>내 함대<small>${st}</small></h4><span class="cb"><u style="width:${Math.round(Math.max(0, f.str) * 100)}%"></u></span>
      ${kv("위치", esc(FW.nameOf(Tt, f.to >= 0 ? f.to : f.at)))}${kv("목표", O ? esc(FW.nameOf(Tt, O.goal)) : "없음")}
      <div class="ord">${FW.ORDK.map((k) => `<button data-a="fword" data-v="${k}" class="${(O ? O.mode : u.ordMode) === k ? "on" : ""}">${FW.ORD[k].name}</button>`).join("")}</div>
      <div class="gl"><i>◇</i><span>전장을 눌러 목표 지정</span></div></div><span class="sp"></span><button class="go" data-a="fwordx" ${O ? "" : "disabled"}>명령 해제</button>`;
  },
  _fwSideHtml(st, u) {
    const Tt = st.th, mp = this._map, s = mp ? mp.sel : -1;
    if (mp && mp.selF) return this._fwFleetInfo(Tt, u);
    if (s >= 0 && Tt.S[s]) return this._fwSecInfo(Tt, s);
    const known = Tt.S.filter((S) => S.kn), nu = Tt.S.length - known.length;
    return `<div class="fwcard">${known.map((S) => `<button class="sl" style="--c:${OWNC[S.own]}" data-a="fwsec" data-v="${S.i}"><b>${esc(S.name)}</b>${FW.visible(Tt, S.i) ? `<span class="cb"><u style="width:${Math.round((S.c + 100) / 2)}%"></u></span>` : ""}</button>`).join("")}${nu ? `<div class="gl"><i>◇</i><span>미확인 ${nu}곳</span></div>` : ""}</div>
      <div>${Tt.goals.map(goalLine).join("")}${(Tt.br ? Tt.br.log.slice(-2) : []).map((l) => `<div class="gl"><i>▸</i><span>${esc(l.a)}</span></div>`).join("")}</div>`;
  },
  _fwHandHtml(Tt) {
    return Tt.hand.map((di, i) => { const k = di >= 0 ? Tt.deck[di] : null; if (!k) return `<span class="card empty"></span>`; const C = FW.CARDS[k];
      return `<button class="card" style="--tc:${RARC[C.rar]};--kc:${C.buff ? "#7fe6c8" : "#c0a0ff"}" data-a="fwcard" data-v="${i}" data-k="${k}" data-c="${C.cost}"><span><span class="ic">${C.ic}</span><span class="nm">${C.name}</span><span class="en">${C.cost}</span></span><span><span class="tt">${C.txt}</span></span></button>`; }).join("");
  },
  _fwTheaterHtml(st, u) {
    const p = st.at, D = FW.PLANETS[p], Tt = st.th; this._fwMapView(st);
    const [a, b] = FW.count(Tt), left = Tt.dur - Tt.t;
    const tags = `${lives(st)}<span class="tg sc"><b>${a}</b> : <b>${b}</b></span><span class="tg tm${left < 60 ? " end" : ""}"><b>${clock(left)}</b></span>${Tt.strat ? `<span class="tg opt">${FW.STRATS[Tt.strat].name}</span>` : ""}<span class="sp"></span><button class="gh${u.paused ? " on" : ""}" data-a="fwpause" aria-label="멈춤">${u.paused ? "▶" : "⏸"}</button>`;
    let ov = "";
    if (!Tt.strat) ov = `<div class="fwov"><div class="fwbox"><h3>${D.name} 전역 — 전략</h3><div class="brf">${FW.briefOverview(Tt).map(esc).join("<br>")}</div><div class="st3">${Tt.strats.map((k) => `<button data-a="fwstrat" data-v="${k}"><b>${FW.STRATS[k].name}</b><span>${FW.STRATS[k].txt}</span></button>`).join("")}</div>
      <div style="margin-top:8px">${Tt.goals.map(goalLine).join("")}</div><div class="kv"><span>목표 하나마다</span><b style="color:#ffd24a">+${Math.round(FW.GOAL_PTS * (GP.FW_PTS_K[st.diff] || 1))}P</b></div></div></div>`;
    const vw = [["top", "전체"], ["obl", "중간"], ["low", "근접"], ["chase", "추적"], ["home", "⌖"]].map(([k, n]) => `<button data-a="fwview" data-v="${k}"${k === "home" ? ' aria-label="처음 시점"' : ""}>${n}</button>`).join("");
    const labs = Tt.S.map((S) => `<div class="fwlab sec${S.kn ? "" : " nk"}" data-s="${S.i}" style="--c:${OWNC[S.own]}"><b>${S.kn ? esc(S.name) : "?"}</b><i class="cb"><u></u></i><small class="eg">교전</small><em class="fxs"></em></div>`).join("")
      + (Tt.BL || []).map((B) => `<div class="fwlab sec blk" data-s="${B.i}"><b>${esc(FW.BLOCKED[B.k].name)}</b><small>진입 불가</small></div>`).join("");
    const fade = u.fadeIn ? " out" : ""; u.fadeIn = false; u.sideKey = ""; u.lgKey = ""; u.handKey = Tt.hand.join();
    return `<div class="screen fwscr"><style>${CSS}</style>${this._fwHead(`<h2>${D.name}<small>위협 ${p + 1}</small></h2>${tags}`, "fwleave")}
      <div class="fwb"><div class="fwl"><div class="fwholo bd">${labs}<button class="fwme" data-a="fwme" aria-label="내 함대">내 함대</button><div class="fwvw">${vw}</div><div class="fwlog"></div><div class="fwbrief" aria-live="polite"></div>${this._fwMsg()}</div>
      <div class="fwdock"><div class="enr"><div>${Array.from({ length: FW.E_MAX }, () => "<i></i>").join("")}</div>에너지</div><div class="fwhand" style="flex:1;display:flex;gap:5px;min-width:0">${this._fwHandHtml(Tt)}</div></div></div>
      <div class="fwside">${this._fwSideHtml(st, u)}</div></div><div class="fwatm"></div><button class="fwcancel" data-a="fwcancel">취소</button><div class="fwfade${fade}"></div>${ov}</div>`;
  },
  // ── 지역 전투 (RegionMap) ──
  _fwRgResume(st, u) { const R = st.th.rb; u.rg = { s: R.s, name: R.name, obj: R.obj, cmd: "", sel: this._fwRgFlag(R), res: null, confirm: false, endT: 0, nU: -1, key: "" }; u.fadeIn = true; },
  _fwRgFlag(R) { const f = R.U.find((x) => !x.side && !x.dead && x.flag) || R.U.find((x) => !x.side && !x.dead); return f ? [f.id] : []; },
  _fwRgChips(R, g) {
    g.nU = R.U.length;
    return `<button class="rgc all" data-a="fwrgsel" data-v="all"><b>전체</b><small>모두 고르기</small></button>` + R.U.filter((x) => !x.side).map((x) => `<button class="rgc" data-a="fwrgsel" data-v="${x.id}" data-id="${x.id}"><b>${x.flag ? "★ " : ""}${esc(x.name || "함대 " + (x.id + 1))}</b><small></small><i></i></button>`).join("");
  },
  _fwRegionHtml(st, u) {
    this._fwInput();
    const Tt = st.th, R = Tt.rb, g = u.rg, fade = u.fadeIn ? " out" : ""; u.fadeIn = false; g.key = ""; u.hudT = 0;
    const P = R ? R.P : [], sz = R ? FW.rbSizes(R) : { label: "-", me: "-" };
    const tags = `<span class="tg gg" aria-label="전과"><i class="gb"><u class="ga"></u><u class="ge"></u></i></span><span class="tg rtm"><b>0:00</b></span><span class="tg sz opt">적 규모 <b>${sz.label}</b></span><span class="sp"></span><button class="gh" data-a="fwrgsortie">출격</button>`;
    const vw = [["top", "전체"], ["obl", "중간"], ["low", "근접"], ["chase", "추적"], ["home", "⌖"]].map(([k, n]) => `<button data-a="fwview" data-v="${k}"${k === "home" ? ' aria-label="처음 시점"' : ""}>${n}</button>`).join("");
    const labs = P.map((q) => `<div class="fwlab sec rp" data-q="${q.i}" style="--c:${OWNC[q.own]}"><b>${esc(q.name)}</b><i class="cb"><u></u></i></div>`).join("");
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    let ov = "";
    if (g.res) {
      const r = g.res, title = r.res === "win" ? "작전 성공" : r.res === "lose" ? "작전 실패" : "철수", col = r.res === "win" ? "#7fe6ff" : r.res === "lose" ? "#ff9a8a" : "#ffd9a0";
      ov = `<div class="fwov"><div class="fwbox"><h3 style="color:${col}">${title}</h3>${kv("목표", FW.RBOBJ[r.obj].name)}${kv("격파 · 손실", `<i style="color:#4fe0ff">${r.kills}</i> : <i style="color:#ff6a50">${r.lost}</i>`)}${kv("우세도", `${r.dc > 0 ? "+" : ""}${r.dc}${r.own1 === 1 && r.own0 !== 1 ? " · 점령" : ""}`)}${g.pts ? kv("포인트", `<i style="color:#ffd24a">+${g.pts}P</i>`) : ""}<div class="btns"><button class="pri" data-a="fwrgok">복귀</button></div></div></div>`;
    } else if (g.confirm) ov = `<div class="fwov"><div class="fwbox"><h3>철수</h3><p>전투를 중단하고 전역으로 돌아갑니다. 우세도가 조금 줄어듭니다.</p><div class="btns"><button data-a="fwrgno">계속 싸우기</button><button class="pri" data-a="fwrgyes">철수</button></div></div></div>`;
    return `<div class="screen fwscr"><style>${CSS}</style>${this._fwHead(`<h2>${esc(g.name)}<small>${FW.RBOBJ[g.obj].name}</small></h2>${tags}`, "fwrgleave")}
      <div class="fwb"><div class="fwl"><div class="fwholo bd rg">${labs}<div class="rgch">${R ? this._fwRgChips(R, g) : ""}</div><div class="fwvw">${vw}</div><div class="fwlog"></div><div class="rghint"></div>${this._fwMsg()}</div>
      <div class="fwdock rgd"><div class="rgt"><span>명령</span><div class="rgbar"><u></u></div></div><div class="rgo">${[["move", "이동"], ["atk", "공격"], ["def", "방어"], ["rep", "수리"]].map(([k, n]) => `<button data-a="fwrgo" data-v="${k}">${n}</button>`).join("")}</div><button class="rgok" data-a="fwrgcf">확정</button><button class="rgsk" data-a="fwrgsk">건너뛰기</button></div></div></div><div class="fwfade${fade}"></div>${ov}</div>`;
  },
  // 지역 전투 화면의 숫자 · 단추 · 칩을 고친다 (칩은 새로 만들지 않고 값만 바꾼다 — 누르는 도중 사라지지 않게)
  _fwRgHud(st, u) {
    const Tt = st.th, R = Tt.rb, g = u.rg, Q = (s) => this.root.querySelector(s); if (!R) return;
    const tn = FW.rbTurn(R), open = tn.open && !R.over, left = Math.max(0, R.dur - R.t);
    const tm = Q(".tg.rtm"); if (tm) { tm.firstChild.textContent = clock(left); tm.classList.toggle("end", left < 30); }
    const ga = Q(".gb .ga"), ge = Q(".gb .ge"); if (ga) { ga.style.width = Math.min(100, R.g[0]) / 2 + "%"; ge.style.width = Math.min(100, R.g[1]) / 2 + "%"; }
    const sz = Q(".tg.sz b"); if (sz) sz.textContent = FW.rbSizes(R).label;
    const bx = Q(".rgt"), tx = bx && bx.firstChild; if (bx) { bx.classList.toggle("open", open); tx.textContent = R.over ? "종료" : open ? `명령 창 ${Math.ceil(tn.left)}초` : `다음 명령 ${Math.ceil(tn.next)}초`; }
    if (!open) g.cmd = "";
    for (const b of this.root.querySelectorAll(".rgo button, .rgok, .rgsk")) { b.disabled = !open; if (b.dataset.v) b.classList.toggle("on", g.cmd === b.dataset.v); }
    const so = Q('[data-a="fwrgsortie"]'); if (so) so.disabled = !!FW.canSortie(Tt, R.s) || R.over;
    const hint = Q(".rghint"); if (hint) hint.textContent = g.cmd === "move" ? "이동할 곳을 누르세요" : g.cmd === "atk" ? "공격할 적이나 거점을 누르세요" : "";
    // 칩
    const ch = Q(".rgch"); if (ch && g.nU !== R.U.length) ch.innerHTML = this._fwRgChips(R, g);
    const alive = R.U.filter((x) => !x.side && !x.dead);
    for (const b of this.root.querySelectorAll(".rgc[data-id]")) {
      const x = R.U[+b.dataset.id]; if (!x) continue; const pd = R.pend[x.id], hp = Math.max(0, x.hp);
      b.classList.toggle("on", g.sel.includes(x.id)); b.classList.toggle("dead", !!x.dead); b.classList.toggle("pd", !!pd); b.classList.toggle("lo", hp < 0.34);
      b.querySelector("small").textContent = x.dead ? "격침" : pd ? "▸ " + FW.RBORD[pd.mode].name : FW.RBORD[x.mode].name; b.querySelector("i").style.width = Math.round(hp * 100) + "%";
    }
    const all = Q(".rgc.all"); if (all) all.classList.toggle("on", alive.length > 0 && alive.every((x) => g.sel.includes(x.id)));
    // 로그
    const lgEl = Q(".fwlog");
    if (lgEl) {
      const L = (R.lg || []).slice(-4), have = new Map([...lgEl.children].map((e) => [e.dataset.n, e])), first = !lgEl.children.length;
      for (const [n, e] of have) if (!L.some((l) => String(l.n) === n)) e.remove();
      for (const l of L) {
        let e = have.get(String(l.n));
        if (!e) { e = document.createElement("div"); e.className = l.k + (first ? " nt" : ""); e.dataset.n = l.n; e.textContent = l.a; if (!first) e.style.opacity = "0"; lgEl.appendChild(e); void e.offsetWidth; }
        e.style.opacity = Math.max(0, Math.min(1, 1 - (R.t - l.t - 8) / 14)).toFixed(2);
      }
    }
    // 거점 이름표 값
    for (const L of this.root.querySelectorAll(".fwlab.rp")) { const q = R.P[+L.dataset.q]; if (!q) continue; L.style.setProperty("--c", OWNC[q.own]); L.querySelector("u").style.width = Math.round((q.c + 100) / 2) + "%"; }
  },
  _fwRgFrame(el, r, rect, dt) {
    const u = this._fw, st = FW.load(), Tt = st && st.th, g = u.rg; if (!Tt || !g) return false;
    if (this._rmap && this._rmap.q !== this.game.q) { this._rmap.dispose(); this._rmap = null; }
    if (!this._rmap) this._rmap = new RegionMap(this.game.renderer, this.game.q);
    const mp = this._rmap, R = Tt.rb, o = {};
    if (!g.res) {
      if (!R) { u.rg = null; this.redraw(); return true; }
      // 전역도 같이 흐른다 (이 영토만 멈춰 있다)
      if (Tt.strat && !Tt.over && !u.launching) { u.acc += dt; let n = 0; while (u.acc >= 0.2 && !Tt.over && n++ < 40) { FW.step(Tt, 0.2); u.acc -= 0.2; } if ((u.saveT += dt) > 6) { u.saveT = 0; FW.store(st); } }
      Tt.ev.length = 0;
      if (Tt.over && !R.over) { this._fwRgResult("abort"); return true; }
      if (!R.over) FW.rbStep(Tt, dt);
      else if ((g.endT += dt) > 1.8) { this._fwRgResult(""); return true; }
    }
    if (g.res || !R) { mp.frameR(dt, rect, innerWidth, innerHeight, Tt); this.game.draw(mp.scene, mp.camera, u.bloom && u.bloomQ === mp.q ? u.bloom : (u.bloomQ = mp.q, u.bloom = mapBloom(mp.q)), 1); return true; }
    if ((u.hudT -= dt) <= 0) { u.hudT = 0.2; this._fwRgHud(st, u); }
    if (u.keys.size) { const k = u.keys, h = (a, b) => (k.has(a) || k.has(b) ? 1 : 0), v = dt * 0.4; mp.move((h("ArrowRight", "KeyD") - h("ArrowLeft", "KeyA")) * v, (h("ArrowDown", "KeyS") - h("ArrowUp", "KeyW")) * v); mp.rotate((h("KeyE", "KeyE") - h("KeyQ", "KeyQ")) * dt * 1.4, (h("KeyR", "KeyR") - h("KeyV", "KeyV")) * dt * 0.9); }
    mp.selIds = g.sel; mp.cmd = g.cmd;
    mp.frameR(dt, rect, innerWidth, innerHeight, Tt);
    for (const L of this.root.querySelectorAll(".fwlab.rp")) { mp.ptScreen(+L.dataset.q, o); const off = o.z > 1 || o.x < r.left - 30 || o.x > r.right + 30 || o.y < r.top + 6 || o.y > r.bottom + 20; L.style.transform = off ? "translate(-999px,0)" : `translate(${Math.round(o.x - r.left)}px,${Math.round(o.y - r.top)}px) translate(-50%,-100%)`; }
    // 명령 창 시간 막대 (매 프레임 부드럽게)
    const tn = FW.rbTurn(R), bar = this.root.querySelector(".rgbar u"); if (bar) { const w = tn.open ? tn.left / FW.RB.OPEN : Math.max(0, Math.min(1, 1 - tn.next / (FW.RB.TURN - FW.RB.OPEN))); bar.style.width = (w * 100).toFixed(1) + "%"; }
    this.game.draw(mp.scene, mp.camera, u.bloom && u.bloomQ === mp.q ? u.bloom : (u.bloomQ = mp.q, u.bloom = mapBloom(mp.q)), 1);
    return true;
  },
  // 눌러서 명령: 아군 = 고르기 · 적 = 공격 · 우리 거점 = 방어 · 다른 거점 = 점령 공격 · 지형 = 이동 (이동/공격 단추를 먼저 눌렀으면 그 명령으로)
  _fwRgTap(x, y) {
    const u = this._fw, g = u.rg, mp = this._rmap, st = FW.load(), Tt = st && st.th, R = Tt && Tt.rb; if (!mp || !R || !g || R.over || g.res || g.confirm) return;
    const a = mp.pickUnit(x, y, 0); u.hudT = 0;
    if (a >= 0) { this.game.sound.play("click"); g.cmd = ""; g.sel = [a]; return; }
    if (!g.sel.length) return void this._fwSay("함대를 먼저 고르세요");
    const tn = FW.rbTurn(R); if (!tn.open) return void this._fwSay(`다음 명령까지 ${Math.ceil(tn.next)}초`);
    let mode, o;
    const e = g.cmd === "move" ? -1 : mp.pickUnit(x, y, 1);
    if (e >= 0) { mode = "atk"; o = { tgt: e }; }
    else {
      const pi = g.cmd === "move" ? -1 : mp.pickPoint(x, y);
      if (pi >= 0) { const q = R.P[pi]; if (q.own === 1) { mode = "def"; o = { x: q.x, z: q.z }; } else { mode = "atk"; o = { tp: pi }; } }
      else { const p = mp.pickGround(x, y); if (!p) return; mode = "move"; o = p; }
    }
    if (g.cmd === "atk" && mode !== "atk") return void this._fwSay("적 함대나 거점을 누르세요");
    this._fwRgApply(mode, o);
  },
  _fwRgApply(mode, o) {
    const u = this._fw, g = u.rg, st = FW.load(), Tt = st && st.th; if (!Tt || !Tt.rb) return false; let err = "";
    g.sel.forEach((id, i) => {
      let oo = o || {}; if (oo.x !== undefined && g.sel.length > 1 && i) { const a = i * 2.4; oo = { x: oo.x + Math.cos(a) * 5, z: oo.z + Math.sin(a) * 5 }; }
      const e = FW.rbOrder(Tt, id, mode, oo); if (e && !err) err = e;
    });
    u.hudT = 0; if (err) { this._fwSay(err); return false; }
    g.cmd = ""; this.game.sound.play("confirm"); return true;
  },
  a_fwrgsel(v) {
    const u = this._fw, g = u.rg, st = FW.load(), R = st && st.th && st.th.rb; if (!g || !R) return;
    if (v === "all") { const A = R.U.filter((x) => !x.side && !x.dead).map((x) => x.id); g.sel = A.length && A.every((i) => g.sel.includes(i)) ? [] : A; }
    else { const i = +v; if (R.U[i] && !R.U[i].dead) g.sel = [i]; }
    g.cmd = ""; u.hudT = 0; this.game.sound.play("click");
  },
  a_fwrgo(v) {
    const u = this._fw, g = u.rg, st = FW.load(), R = st && st.th && st.th.rb; if (!g || !R || R.over) return;
    if (!g.sel.length) return void this._fwSay("함대를 먼저 고르세요");
    const tn = FW.rbTurn(R); if (!tn.open) return void this._fwSay(`다음 명령까지 ${Math.ceil(tn.next)}초`);
    if (v === "move" || v === "atk") { g.cmd = g.cmd === v ? "" : v; u.hudT = 0; this.game.sound.play("click"); return; }
    this._fwRgApply(v, {});
  },
  a_fwrgcf() { const u = this._fw, st = FW.load(), R = st && st.th && st.th.rb; if (!R || R.over) return; const tn = FW.rbTurn(R); if (!tn.open) return; FW.rbConfirm(R); u.rg.cmd = ""; u.hudT = 0; this.game.sound.play("confirm"); this._fwSay("명령 확정"); },
  a_fwrgsk() { const u = this._fw, st = FW.load(), R = st && st.th && st.th.rb; if (!R || R.over) return; const tn = FW.rbTurn(R); if (!tn.open) return; FW.rbSkip(R); u.rg.cmd = ""; u.hudT = 0; this.game.sound.play("click"); this._fwSay("이전 명령을 잇습니다"); },
  // 지역 전투 안에서 드론 출격(FPV)
  a_fwrgsortie() {
    const u = this._fw, st = FW.load(), Tt = st && st.th, R = Tt && Tt.rb; if (!R || R.over || u.launching || !u.rg || u.rg.res) return;
    const why = FW.canSortie(Tt, R.s); if (why) return void this._fwSay(why);
    u.launching = true; u.sortieSec = R.s; this.game.sound.play("confirm");
    if (this._rmap) { this._rmap.dispose(); this._rmap = null; }
    this._fwLaunch();
  },
  a_fwrgleave() { const u = this._fw; if (!u || !u.rg || u.launching) return; if (u.rg.res) return; u.rg.confirm = true; this.redraw(); },
  a_fwrgno() { const u = this._fw; if (u.rg) { u.rg.confirm = false; this.redraw(); } },
  a_fwrgyes() { const u = this._fw; if (!u.rg) return; u.rg.confirm = false; this._fwRgResult("abort"); this.a_fwrgok(); },
  // 지역 전투 끝: 정산 · 포인트 · 결과 창
  _fwRgResult(forced) {
    const u = this._fw, st = FW.load(), g = u.rg; if (!st || !st.th || !g) return this.redraw();
    const rep = FW.rbFinish(st, forced); if (!rep) { u.rg = null; return this.redraw(); }
    FW.store(st);
    const K = GP.FW_PTS_K[st.diff] || 1; g.pts = rep.res === "win" ? Math.round(RGN_PTS * K) : 0; if (g.pts) GP.addPoints(g.pts, "지역 전투 승리");
    g.res = rep; g.cmd = ""; g.sel = []; this.redraw();
  },
  // 결과 창을 닫는다: 전역으로 물러나며 넓어진다
  a_fwrgok() {
    const u = this._fw, g = u.rg; if (!g) return; u.rg = null;
    if (this._rmap) { this._rmap.dispose(); this._rmap = null; }
    Object.assign(u, { fadeIn: true, hudT: 0, endT: 0, acc: 0, launching: false, started: false });
    const mp = this._map; if (mp) { mp.sel = g.s; mp.selF = 0; mp.riseFrom(g.s); }
    this.redraw();
  },
  // 전역 화면의 숫자·단추·옆 칸만 고친다 (화면을 통째로 다시 그리지 않는다)
  _fwHud(st, u) {
    const Tt = st.th, R = this.root, mp = this._map, [a, b] = FW.count(Tt), left = Tt.dur - Tt.t;
    const hk = Tt.hand.join(); if (hk !== u.handKey) { u.handKey = hk; const h = R.querySelector(".fwhand"); if (h) h.innerHTML = this._fwHandHtml(Tt); }
    for (const c of R.querySelectorAll(".card[data-c]")) c.disabled = Tt.energy < +c.dataset.c || !Tt.strat || !!Tt.over;
    R.querySelectorAll(".enr i").forEach((e, i) => e.classList.toggle("on", i < Tt.energy));
    const sc = R.querySelectorAll(".tg.sc b"); if (sc.length === 2) { sc[0].textContent = a; sc[1].textContent = b; }
    const tm = R.querySelector(".tg.tm"); if (tm) { tm.firstChild.textContent = clock(left); tm.classList.toggle("end", left < 60); }
    for (const L of this._fwLab || []) { const S = Tt.S[+L.dataset.s]; if (!S) continue; L.style.setProperty("--c", S.kn ? OWNC[S.own] : "#7f93ad"); L.classList.toggle("on", S.i === mp.sel);
      const vis = !!S.kn && FW.visible(Tt, S.i), nm = S.kn ? S.name : "?"; if (L._nm !== nm) { L._nm = nm; L.querySelector("b").textContent = nm; }
      L.classList.toggle("nk", !S.kn); L.classList.toggle("fog", !!S.kn && !vis); L.classList.toggle("fight", vis && S.eg === 1);   // 우세 게이지: 보이는 전장만 · 교전 중이면 표시
      if (vis) L.querySelector("u").style.width = Math.round((S.c + 100) / 2) + "%";
      const E = FW.effects(Tt, S.i), fk = E.map((e) => e.k + Math.ceil((e.left / e.dur) * 25)).join();   // 걸린 효과 표지 + 남은 시간 고리
      if (L._fk !== fk) { L._fk = fk; L.querySelector(".fxs").innerHTML = E.map((e) => `<i style="--p:${Math.ceil((e.left / e.dur) * 25) * 4};--fc:${FW.CARDS[e.k].buff ? "#6fe6c8" : "#b08cff"}">${FW.CARDS[e.k].ic}</i>`).join(""); } }
    // 전투 로그: 최근 다섯 줄 · 오래된 줄은 서서히 옅어진다 (줄이 새로 들어올 때만 나타나고, 깜빡이지 않는다)
    const lgEl = R.querySelector(".fwlog");
    if (lgEl) {
      const L = (Tt.lg || []).slice(-5), have = new Map([...lgEl.children].map((e) => [e.dataset.n, e])), first = !lgEl.children.length;
      for (const [n, e] of have) if (!L.some((l) => String(l.n) === n)) e.remove();
      for (const l of L) {
        let e = have.get(String(l.n));
        if (!e) { e = document.createElement("div"); e.className = l.k + (first ? " nt" : ""); e.dataset.n = l.n; e.textContent = l.a; if (!first) { e.style.opacity = "0"; } lgEl.appendChild(e); void e.offsetWidth; }
        e.style.opacity = Math.max(0, Math.min(1, 1 - (Tt.t - l.t - 16) / 26)).toFixed(2);
      }
    }
    // 옆 칸: 내용이 달라졌을 때만 다시 쓴다
    const s = mp.sel, F0 = Tt.F[0], key = mp.selF ? `F|${JSON.stringify(Tt.ord)}|${F0.at}|${F0.to}|${F0.dead}|${Math.round(F0.str * 20)}|${u.ordMode}` : s >= 0 ? `${s}|${Tt.S[s].kn}|${Tt.S[s].own}|${Math.round(Tt.S[s].c / 4)}|${FW.forces(Tt, s).map((v) => Math.round(v * 4)).join()}|${FW.visible(Tt, s)}|${FW.canSortie(Tt, s)}|${Math.ceil(Math.max(0, Tt.sortieCd - Tt.t))}|${FW.effects(Tt, s).map((e) => e.k + Math.ceil(e.left / 5)).join()}` : "L" + Tt.S.map((S) => S.kn + ":" + S.own + ":" + (S.kn && FW.visible(Tt, S.i) ? Math.round(S.c / 4) : "x")).join() + Tt.goals.map((g) => g.v + "" + g.ok).join() + (Tt.br ? Tt.br.n : 0);
    if (key !== u.sideKey) { u.sideKey = key; const e = R.querySelector(".fwside"); if (e) e.innerHTML = this._fwSideHtml(st, u); }
  },

  // main.js 가 메뉴 3D 대신 부른다: 함대전 화면이면 성계도나 전역 맵을 그리고 true
  fwFrame(dt) {
    if (this.screen !== "setup" || this.sel.mode !== "fleetwar") return false;
    const el = this.root.querySelector(".fwholo"); if (!el) return false;
    const u = this._fw, r = el.getBoundingClientRect(), rect = { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, o = {};
    dt = Math.min(0.05, dt);
    if (el.classList.contains("map")) {
      const H = this._holo; if (!H) return false;
      H.frame(dt, rect, innerWidth, innerHeight);
      if (!el.isConnected) return true;   // 접근이 끝나 화면이 바뀌었다
      const labs = this._fwLab || (this._fwLab = [...el.querySelectorAll(".fwlab")]);
      for (const L of labs) { const i = +L.dataset.p; H.screen(i, o); L.style.transform = `translate(${Math.round(o.x - r.left)}px,${Math.round(o.y - r.top - o.r * (i === 5 ? 1.5 : 1.15) - 4)}px) translate(-50%,-100%)`; }
      if (u.appr >= 0) { const f = this.root.querySelector(".fwfade"); if (f) f.classList.toggle("on", H.appK > 0.84); }   // 접근 끝자락: 어둡게 잦아든 뒤 전역 맵이 밝아진다
      this.game.draw(H.scene, H.camera, HOLO_BLOOM, 1);
      return true;
    }
    if (el.classList.contains("rg")) return this._fwRgFrame(el, r, rect, dt);
    const mp = this._map, st = FW.load(), Tt = st && st.th; if (!mp || !Tt) return false;
    if (mp.q !== this.game.q) { this.redraw(); return true; }   // 품질이 바뀌었다: 맵을 다시 만든다
    // 전역 진행: 전략을 골랐고 멈추지 않았으면 흐른다
    if (Tt.strat && !Tt.over && !u.paused && !u.launching) { u.acc += dt * u.speed; let n = 0; while (u.acc >= 0.2 && !Tt.over && n++ < 40) { FW.step(Tt, 0.2); u.acc -= 0.2; } if ((u.saveT += dt) > 6) { u.saveT = 0; FW.store(st); } }
    for (const e of Tt.ev) {
      if (e.t === "tac" && e.side === 1) this._fwSay(`적 ${FW.FOE_TAC[e.k] || "전술"}${e.s >= 0 ? " · " + Tt.S[e.s].name : ""}`);
      else if (e.t === "goal") this._fwSay(`목표 달성 · ${FW.GOALS[e.k].name(Tt.goals.find((g) => g.k === e.k).n)}`);
    }
    mp.events(Tt);
    this._fwBriefCard(Tt, u, dt);
    if (Tt.over && !u.launching && (u.endT += dt) > 1.8) { this._fwFinish(); return true; }
    if ((u.hudT -= dt) <= 0) { u.hudT = 0.2; this._fwHud(st, u); }
    // 키보드로 시점 옮기기 · 돌리기 · 기울이기
    if (u.keys.size) { const k = u.keys, h = (a, b) => (k.has(a) || k.has(b) ? 1 : 0), v = dt * 0.9 * Math.max(0.15, Math.min(1.5, (mp.d - 100) / 200)); mp.move((h("ArrowRight", "KeyD") - h("ArrowLeft", "KeyA")) * v, (h("ArrowUp", "KeyW") - h("ArrowDown", "KeyS")) * v); mp.rotate((h("KeyE", "KeyE") - h("KeyQ", "KeyQ")) * dt * 1.4, (h("KeyR", "KeyR") - h("KeyV", "KeyV")) * dt * 0.9); }
    mp.frame(dt, rect, innerWidth, innerHeight, Tt);
    // 전장 이름표
    const labs = this._fwLab || (this._fwLab = [...el.querySelectorAll(".fwlab.sec")]), far = mp.diveT >= 0 || mp.d > mp._fit() * 1.1; el.classList.toggle("far", mp.d > 260);
    for (const L of labs) { mp.secScreen(+L.dataset.s, o); const off = o.z > 1 || far || o.x < r.left - 40 || o.x > r.right + 40 || o.y < r.top + 6 || o.y > r.bottom + 30; L.style.transform = off ? "translate(-999px,0)" : `translate(${Math.round(o.x - r.left)}px,${Math.round(o.y - r.top)}px) translate(-50%,-100%)`; }
    { const me = el.querySelector(".fwme"); if (me) { const q = mp.fleetScreen(o), off = !q || o.z > 1 || far || u.launching || o.x < r.left + 24 || o.x > r.right - 24 || o.y < r.top + 40 || o.y > r.bottom - 8; me.style.transform = off ? "translate(-999px,0)" : `translate(${Math.round(o.x - r.left)}px,${Math.round(o.y - r.top - 22)}px) translate(-50%,-100%)`; me.classList.toggle("on", !!mp.selF); } }
    // 출격 진입: 끝자락에 어둡게 잦아든 뒤 드론 전투로
    // 진입 연출: 선택 하이라이트로 잠깐 머문 뒤(pre) 대기권으로 하강 → 끝자락에 어둡게(0.7초 램프) 잦아든 뒤 드론 전투로. 취소 단추 · 입력 잠금
    { const scr = this.root.querySelector(".fwscr"), f = this.root.querySelector(".fwfade"), at = this.root.querySelector(".fwatm"), L = !!u.launching;
      if (L && u.pre > 0 && (u.pre -= dt) <= 0) { u.pre = 0; mp.dive(u.sortieSec, 2.6); }
      if (scr) { scr.classList.toggle("ent", L && !u.started); scr.classList.toggle("appr", L && mp.diveT >= 0); }
      if (f && L) { f.classList.add("slow"); f.classList.toggle("on", mp.diveK > 0.7); }
      if (at) { const a = L && mp.diveT >= 0 ? Math.min(1, Math.max(0, (mp.diveK - 0.1) / 0.6)) : 0; at.style.opacity = a ? (a * a * (3 - 2 * a) * 0.85).toFixed(3) : ""; }
      if (L && mp.diveT >= 0 && mp.diveK >= 1 && !u.started) { u.started = true; this._fwRgOpen(); } }
    this.game.draw(mp.scene, mp.camera, u.bloom && u.bloomQ === mp.q ? u.bloom : (u.bloomQ = mp.q, u.bloom = mapBloom(mp.q)), 1);
    return true;
  },
  // 전황 브리핑 카드: 고정 위치의 작은 카드를 7초 보였다가 천천히 걷는다 (core 가 T.br.cur 를 바꾸면 새 카드 · 멈추거나 출격 중에도 이어진다)
  _fwBriefCard(Tt, u, dt) {
    const B = Tt.br, el = this.root.querySelector(".fwbrief"); if (!B || !el) return;
    const c = B.cur;
    if (c && c.n !== u.brN && Tt.t - c.t < 25) {
      u.brN = c.n; u.brT = performance.now() + 7500;
      const col = { 경보: "#ff7a66", 상실: "#ff7a66", 경계: "#ffc860", 동향: "#ffc860", 점령: "#6fe6c8", 개전: "#6fe6c8", 시간: "#8fc8ff", 정세: "#8fc8ff" }[c.tag] || "#8fc8ff";
      el.style.setProperty("--bc", col); el.innerHTML = `<i>${esc(c.tag)}</i><b>${esc(c.a)}</b>${c.b ? `<span>${esc(c.b)}</span>` : ""}`; el.classList.add("on");
    } else if (u.brT > 0 && performance.now() > u.brT) { u.brT = 0; el.classList.remove("on"); }
  },
  // 입력: 끌기 = 옮기기(성계도는 돌리기) · 두 손가락 = 돌리기·확대·기울이기 · 오른쪽 끌기 = 돌리기 · 휠 = 확대 · 눌러서 고르기
  _fwInput() {
    if (this._fwIn) return; this._fwIn = true;
    const pts = new Map(); let moved = 0, pinch = 0, ang = 0, cy = 0, rot = false;
    const on = () => this.screen === "setup" && this.sel.mode === "fleetwar";
    const inHolo = (e) => on() && e.target.closest && e.target.closest(".fwholo") && !e.target.closest("button, .fwbox");
    const isMap = () => !this.root.querySelector(".fwholo.map");
    const reg = () => !!this.root.querySelector(".fwholo.rg");
    const view = () => (reg() ? this._rmap : isMap() ? this._map : this._holo);
    this.root.addEventListener("pointerdown", (e) => {
      if (on() && this._fw.appr >= 0) { this._holo.skipApproach(); return; }
      if (on() && this._fw.launching) { this.a_fwcancel(); return; }   // 진입 연출 중 탭하면 중단하고 지도로
      if (!inHolo(e) || e.button === 1) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) { moved = 0; rot = e.button === 2; const V = view(); if (V && isMap()) V.vy = V.vp = 0; } pinch = 0;   // 닿으면 돌던 행성이 멈춘다
    });
    addEventListener("pointermove", (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      const V = view(); if (!V) return;
      if (pts.size >= 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x), my = (a.y + b.y) / 2;
        if (pinch) { V.zoomBy(pinch / Math.max(1, d)); if (reg()) V.rotate(-Math.atan2(Math.sin(an - ang), Math.cos(an - ang)), (my - cy) * -0.004); }
        pinch = d; ang = an; cy = my; moved = 99;
      } else { moved += Math.abs(dx) + Math.abs(dy); if (moved > 10) { if (rot && reg()) V.rotate(-dx * 0.007, -dy * 0.005); else V.drag(dx, dy); } }   // 열 픽셀 안쪽은 누름 · 그 너머는 행성 돌리기
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId); pinch = 0;
      if (!pts.size && moved > 10 && e.type === "pointerup") { const V = view(); if (V && V.release) V.release(); }   // 놓으면 관성으로 부드럽게 멈춘다
      if (!pts.size && moved <= 10 && e.type === "pointerup" && on()) this._fwTap(e.clientX, e.clientY);
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    // 전술 카드 끌어다 놓기: 손패의 카드를 잡아 끌면 카드가 따라오고, 놓을 수 있는 전장이 밝아진다. 전장 위에서 놓으면 쓰고, 그 밖이면 손패로 돌아간다 (시점은 움직이지 않는다)
    let dg = null;
    const dgEnd = (drop) => {
      const d = dg, mp = this._map, u = this._fw; dg = null; if (!d) return;
      if (!d.on) return;
      u.dragT = performance.now();
      const s = drop && mp ? mp.hov : -1, st = FW.load(), Tt = st && st.th;
      if (mp) { mp.drop = null; mp.hov = -1; }
      for (const L of this.root.querySelectorAll(".fwlab.sec")) L.classList.remove("drop", "hov");
      const why = s >= 0 && Tt ? FW.playCard(Tt, d.i, s) : "x", g = d.ghost;
      if (!why) { this.game.sound.play("confirm"); u.hudT = 0; g.style.transition = "transform .25s ease-in, opacity .25s"; g.style.opacity = "0"; g.style.transform += " scale(.4)"; }   // 놓였다: 카드가 그 자리에서 잦아든다
      else { if (why !== "x") this._fwSay(why); g.style.transition = "transform .22s ease-out, opacity .22s"; g.style.transform = "translate(0px,0px)"; }   // 취소: 손패로 돌아간다
      setTimeout(() => { g.remove(); if (d.el.isConnected) d.el.style.opacity = ""; }, 260);
    };
    this.root.addEventListener("pointerdown", (e) => {
      const c = on() && e.target.closest && e.target.closest(".fwhand .card[data-c]"); if (!c || c.disabled || dg || this._fw.launching) return;
      dg = { i: +c.dataset.v, k: c.dataset.k, el: c, x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId };
    });
    addEventListener("pointermove", (e) => {
      if (!dg || e.pointerId !== dg.id) return;
      const mp = this._map, st = FW.load(), Tt = st && st.th; if (!mp || !Tt) return void (dg = null);
      if (!dg.on) {
        if (Math.hypot(e.clientX - dg.x0, e.clientY - dg.y0) < 8) return;
        const r = dg.el.getBoundingClientRect(), g = dg.el.cloneNode(true);
        g.classList.add("fwghost"); g.removeAttribute("data-a"); Object.assign(g.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
        this.root.querySelector(".fwscr").appendChild(g); dg.ghost = g; dg.on = true; dg.el.style.opacity = ".3";
        mp.drop = Tt.S.map((S) => !FW.cardOk(Tt, dg.k, S.i)); mp.hov = -1;
        for (const L of this.root.querySelectorAll(".fwlab.sec")) L.classList.toggle("drop", !!mp.drop[+L.dataset.s]);
      }
      dg.ghost.style.transform = `translate(${e.clientX - dg.x0}px,${e.clientY - dg.y0}px) scale(.9)`;
      const h = this.root.querySelector(".fwholo"), hr = h && h.getBoundingClientRect();
      let s = hr && e.clientX >= hr.left && e.clientX <= hr.right && e.clientY >= hr.top && e.clientY <= hr.bottom ? mp.pickSector(e.clientX, e.clientY) : -1;
      if (s >= 0 && !mp.drop[s]) s = -1;
      if (s !== mp.hov) { mp.hov = s; for (const L of this.root.querySelectorAll(".fwlab.sec")) L.classList.toggle("hov", +L.dataset.s === s); }
    });
    addEventListener("pointerup", (e) => { if (dg && e.pointerId === dg.id) dgEnd(true); });
    addEventListener("pointercancel", (e) => { if (dg && e.pointerId === dg.id) dgEnd(false); });
    this.root.addEventListener("wheel", (e) => { if (inHolo(e)) { e.preventDefault(); const V = view(); if (V) V.zoomBy(e.deltaY > 0 ? 1.1 : 0.91); } }, { passive: false });
    this.root.addEventListener("contextmenu", (e) => { if (inHolo(e)) e.preventDefault(); });
    const PAN = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "KeyR", "KeyV"];
    addEventListener("keydown", (e) => {
      const u = this._fw; if (!on() || !u || !this.root.querySelector(".fwholo.bd") || this.root.querySelector(".fwov") || e.target instanceof HTMLInputElement) return;
      if (PAN.includes(e.code)) { u.keys.add(e.code); e.preventDefault(); return; }
      if (e.code === "Equal" || e.code === "NumpadAdd") return void view().zoomBy(0.88);
      if (e.code === "Minus" || e.code === "NumpadSubtract") return void view().zoomBy(1.14);
      if (e.code === "Digit0" || e.code === "Home") return void this.a_fwview("home");
      if (e.repeat) return;
      if (reg()) {
        if (e.code === "Enter") this.a_fwrgcf();
        else if (/^Digit[1-6]$/.test(e.code)) { const R = (FW.load() || {}).th; const A = R && R.rb ? R.rb.U.filter((x) => !x.side) : []; const x = A[+e.code.slice(5) - 1]; if (x) this.a_fwrgsel(x.id); }
        return;
      }
      if (e.code === "Space") { e.preventDefault(); this.a_fwpause(); }
      else if (e.code === "Enter") this.a_fwsortie();
      else if (/^Digit[1-4]$/.test(e.code)) this.a_fwcard(+e.code.slice(5) - 1);
    });
    addEventListener("keyup", (e) => { if (this._fw) this._fw.keys.delete(e.code); });
    addEventListener("blur", () => { if (this._fw) this._fw.keys.clear(); });
  },
  _fwTap(x, y) {
    const u = this._fw;
    if (this.root.querySelector(".fwholo.rg")) return this._fwRgTap(x, y);
    if (this.root.querySelector(".fwholo.map")) { const i = this._holo.pick(x, y); if (i >= 0) { this.game.sound.play("click"); this.a_fwp(i); } return; }
    const mp = this._map, st = FW.load(); if (!mp || !st || !st.th || u.launching) return;
    const Tt = st.th, fid = mp.pickFleet(x, y, 0);
    if (fid === 0) { this.game.sound.play("click"); mp.selF = mp.selF ? 0 : 1; if (mp.selF) mp.sel = -1; u.hudT = 0; return; }   // 내 함대를 누르면 고르고, 다시 누르면 푼다
    const s = mp.pickSector(x, y);
    if (s >= Tt.S.length) { const B = Tt.BL[s - Tt.S.length]; mp.reject(s); this._fwSay(`${FW.BLOCKED[B.k].name} — 진입 불가`); u.hudT = 0; return; }   // 진입 불가 영토
    if (mp.selF) {   // 내 함대를 골라 둔 채로 영토를 누르면 곧바로 그곳으로 항로가 그려지고 출발 · 빈 곳을 누르면 선택을 푼다
      if (s < 0) { mp.selF = 0; u.hudT = 0; return; }
      if (this._fwSay(FW.orderFleet(Tt, s, u.ordMode))) { this.game.sound.play("confirm"); FW.store(st); }
      u.hudT = 0; return;
    }
    if (s < 0) { mp.sel = -1; u.hudT = 0; return; }   // 빈 곳: 선택을 푼다
    // 선택된 함대가 없을 때 영토를 누르면: 선택 · 간단한 정보를 잠깐 보인 뒤 곧바로 진입 연출 → 출격 맵 (불가 영토는 이유만)
    mp.sel = s; u.hudT = 0;
    const why = FW.canSortie(Tt, s);
    if (why) { this.game.sound.play("click"); this._fwSay(why); return; }
    this._fwEnter(s, 0.8);
  },
  _fwReset() { const u = this._fw; Object.assign(u, { rg: null, report: null, confirmNew: false, msg: "", appr: -1, paused: false, launching: false, pre: 0, started: false, pick: null, endT: 0, brN: 0, brT: 0 }); },

  a_fwdiff(v) { this._fw.diff = v; this.redraw(); },
  a_fwnew() { this._fw.confirmNew = true; this.redraw(); },
  a_fwnewno() { this._fw.confirmNew = false; this.redraw(); },
  a_fwnewyes() { FW.clear(); this._fwReset(); this.redraw(); },
  // 행성을 고른다: 열린 행성이면 접근 연출 → 전역 맵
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
      FW.store(s); Object.assign(u, { fadeIn: true, paused: false, endT: 0, acc: 0, launching: false, started: false, brN: 0, brT: 0 });
      if (this._map) this._map.p = -1;
      this.redraw(); this._map.startIntro();
    });
  },
  a_fwleave() { const u = this._fw, st = FW.load(); if (u.launching || !st) return; FW.leave(st); FW.store(st); this.redraw(); },
  a_fwstrat(v) { const st = FW.load(); if (!st || !st.th || !FW.choose(st, v)) return; FW.store(st); this.game.sound.play("confirm"); if (this._map) this._map.reset(); this.redraw(); },
  a_fwpause() { const u = this._fw; u.paused = !u.paused; const b = this.root.querySelector('[data-a="fwpause"]'); if (b) { b.textContent = u.paused ? "▶" : "⏸"; b.classList.toggle("on", u.paused); } },
  a_fwview(v) { const mp = this.root.querySelector(".fwholo.rg") ? this._rmap : this._map; if (!mp) return; if (v === "home") mp.resetView(); else mp.preset(v); },
  // 내 함대: 고르기 · 임무 바꾸기 · 해제 · 고른 전장으로 파견
  a_fwme() { const mp = this._map, u = this._fw; if (!mp || u.launching) return; mp.selF = mp.selF ? 0 : 1; if (mp.selF) mp.sel = -1; u.hudT = 0; this.game.sound.play("click"); },
  a_fword(v) { const u = this._fw, st = FW.load(), Tt = st && st.th; if (!Tt || !FW.ORD[v]) return; u.ordMode = v; if (Tt.ord) { this._fwSay(FW.orderFleet(Tt, Tt.ord.goal, v)); FW.store(st); } u.hudT = 0; this.game.sound.play("click"); },
  a_fwordx() { const u = this._fw, st = FW.load(), Tt = st && st.th; if (!Tt) return; FW.cancelOrder(Tt); FW.store(st); u.hudT = 0; this.game.sound.play("click"); },
  a_fwgo() { const u = this._fw, mp = this._map, st = FW.load(), Tt = st && st.th; if (!Tt || !mp || mp.sel < 0) return; if (this._fwSay(FW.orderFleet(Tt, mp.sel, u.ordMode))) { this.game.sound.play("confirm"); FW.store(st); mp.selF = 1; mp.sel = -1; } u.hudT = 0; },
  a_fwsec(v) { const mp = this._map, st = FW.load(); if (!mp || !st || !st.th) return; const S = st.th.S[v | 0]; if (!S) return; mp.selF = 0; mp.sel = S.i; mp.focusSector(S.i); this._fw.hudT = 0; },
  a_fwcard(v) {
    const u = this._fw, st = FW.load(), Tt = st && st.th, i = v | 0; if (!Tt || Tt.over || u.launching) return;
    const di = Tt.hand[i]; if (di < 0 || di === undefined || performance.now() - (u.dragT || 0) < 350) return;   // 방금 끌어다 놓았으면 누름으로 치지 않는다
    if (this._fwSay(FW.playCard(Tt, i, this._map.sel))) this.game.sound.play("click");
    u.hudT = 0;
  },
  // 지원 출격 · 영토 탭: 고른 전장으로 시점이 대기권으로 파고든 뒤 드론 전투로 넘어간다 (pre 초 동안은 선택 정보만 보인다 · 그동안 지도 입력은 잠긴다)
  a_fwsortie() { const mp = this._map; if (mp && mp.sel >= 0) this._fwEnter(mp.sel, 0); },
  _fwEnter(s, pre) {
    const u = this._fw, st = FW.load(), Tt = st && st.th, mp = this._map; if (!Tt || !mp || u.launching || s < 0 || !Tt.S[s]) return;
    const why = FW.canSortie(Tt, s); if (why) return void this._fwSay(why);
    mp.selF = 0; mp.sel = s; u.launching = true; u.started = false; u.sortieSec = s; u.pre = pre; u.hudT = 0;
    this.game.sound.play("confirm");
    this._fwSay(`${Tt.S[s].kn ? Tt.S[s].name : "미확인 전장"} 진입`);
    if (pre <= 0) mp.dive(s, 2.6);
  },
  // 진입 취소: 연출을 멈추고 지도로 (출격 전투가 시작되기 전까지만)
  a_fwcancel() {
    const u = this._fw, mp = this._map; if (!u || !u.launching || u.started) return;
    u.launching = false; u.pre = 0; if (mp) mp.cancelDive();
    const f = this.root.querySelector(".fwfade"); if (f) f.classList.remove("on");
    this._fwSay("진입 취소"); u.hudT = 0;
  },
  // 진입 연출이 끝났다: 지역 전투 맵을 연다 (안 열리면 지도로)
  _fwRgOpen() {
    const u = this._fw, st = FW.load(), R = st && FW.rbStart(st, u.sortieSec);
    if (!R) { u.launching = false; u.started = false; return this.redraw(); }
    FW.store(st);
    u.rg = { s: R.s, name: R.name, obj: R.obj, cmd: "", sel: this._fwRgFlag(R), res: null, confirm: false, endT: 0, nU: -1, key: "" };
    Object.assign(u, { launching: false, started: false, fadeIn: true, hudT: 0, acc: 0, pre: 0 });
    if (this._rmap) { this._rmap.dispose(); this._rmap = null; }
    this.redraw();
  },
  _fwLaunch() {
    const u = this._fw, st = FW.load(), q = st && FW.sortieStart(st, u.sortieSec);
    if (!q) { u.launching = false; return this.redraw(); }
    FW.store(st);
    const S = st.th.S[q.s];
    this.game.startSession({ mode: "fleetwar", map: fwMapId(st.at, S.k, S.i), difficulty: st.diff, fw: { p: st.at, s: q.s, obj: q.obj, foe: q.foe, ally: q.ally, name: S.name, k: S.k, hq: S.hq } });
  },
  // 드론 전투가 끝났다(modes/fleetwar.js 가 부른다): 전역 화면으로 돌아온다. rep = FW.sortieEnd 의 결과
  fwSortieDone(rep) {
    const u = this._fwU(), st = FW.load();
    Object.assign(u, { launching: false, started: false, pre: 0, fadeIn: true, acc: 0, endT: 0, hudT: 0 });
    this.sel.mode = "fleetwar"; this._group = "mission";
    this.game.quit(); this.show("setup");
    if (!st || !st.th || !rep) return;
    FW.store(st);
    if (st.th.rb && u.rg) {   // 지역 전투 도중의 출격: 결과를 전투에 반영하고 지역 전투로 돌아간다
      FW.rbSortieBonus(st.th, rep); FW.store(st);
      if (rep.res === "win") GP.addPoints(Math.round(SORTIE_PTS * (GP.FW_PTS_K[st.diff] || 1)), "출격 승리");
      this._fwSay(rep.res === "win" ? "드론 지원 성공 · 적 노출" : rep.res === "fail" ? "드론 지원 실패" : "출격 철수");
      return;
    }
    const mp = this._map, S = st.th.S[rep.s];
    if (mp) { mp.sel = rep.s; mp.riseFrom(rep.s); }
    if (rep.res === "win") { const pts = Math.round(SORTIE_PTS * (GP.FW_PTS_K[st.diff] || 1)); GP.addPoints(pts, "출격 승리"); this._fwSay(`${FW.OBJ[rep.obj].name} 달성 · ${S.name} 우세 +${rep.dc}${rep.own1 === 1 && rep.own0 !== 1 ? " · 점령" : ""}`); }
    else this._fwSay(rep.res === "fail" ? `격추 · ${S.name} 우세 ${rep.dc}` : "철수");
  },
  // 전역 끝: 정산 · 포인트 · 결과 창
  _fwFinish() {
    const u = this._fw, st = FW.load(); if (!st || !st.th) return this.redraw();
    const rep = FW.finishTheater(st); if (!rep) return this.redraw();
    const K = GP.FW_PTS_K[st.diff] || 1;
    rep.gpts = Math.round(rep.goals * FW.GOAL_PTS * K); rep.tpts = Math.round(rep.tiers.reduce((a, b) => a + b, 0) * K);
    rep.pts = Math.round(GP.FW_ROUND_PTS[rep.win ? 1 : 0] * K * (1 + 0.2 * rep.p)) + (rep.took ? Math.round(GP.FW_PLANET_PTS * K * (1 + 0.25 * rep.p)) : 0);
    FW.store(st);
    GP.addPoints(rep.pts + rep.gpts + rep.tpts, rep.took ? `${FW.PLANETS[rep.p].name} 점령` : "함대전 참전");
    u.report = rep; u.endT = 0; u.paused = false;
    if (this._map) this._map.reset();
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
  const P = UI.prototype, setup = P.s_setup, back = P.a_back, quit = P.a_quit, restart = P.a_restart, pause = P.s_pause;
  P.s_setup = function (...a) { return this.sel.mode === "fleetwar" ? this.s_fleetwar() : setup.apply(this, a); };
  // 뒤로: 전역 화면에서는 고른 전장을 먼저 풀고, 그다음 성계도로
  P.a_back = function (...a) {
    if (this.screen === "setup" && this.sel.mode === "fleetwar" && this.game.state !== "pause") {
      const u = this._fw, st = FW.load();
      if (u && (u.appr >= 0 || u.launching)) return;
      if (u && u.rg) return u.rg.res ? this.a_fwrgok() : this.a_fwrgleave();
      if (st && st.at >= 0 && !st.over && st.th) { if (this._map && this._map.sel >= 0) { this._map.sel = -1; u.hudT = 0; return; } return this.a_fwleave(); }
    }
    return back.apply(this, a);
  };
  // 출격 중 일시정지 화면: 나가기 = 철수(전역으로 돌아간다) · 다시 시작은 없다
  const sortie = (ui) => ui.game.session && ui.game.session.cfg.mode === "fleetwar" && ui.game.session.cfg.fw && !ui.game.session.cfg.fwTest;
  P.a_quit = function (...a) { if (sortie(this)) return this.game.session.mode.abort(); return quit.apply(this, a); };
  P.a_restart = function (...a) { if (sortie(this)) return; return restart.apply(this, a); };
  P.s_pause = function (...a) { const h = pause.apply(this, a); return sortie(this) ? h.replace(/<button data-a="restart">[^<]*<\/button>/, "").replace(/(<button data-a="quit">)[^<]*/, "$1철수") : h; };
}
