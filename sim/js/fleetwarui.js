// 함대전 메뉴 화면 (ui.js 의 UI 클래스에 덧붙인다 — installFleetWar). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  · 성계도(sel.mode === "fleetwar"): 태양계 홀로그램(fleetwarholo.js) + 옆의 행성 목록. 열린 행성을 누르면 시점이 그 행성으로 날아들고(접근) 궤도 화면으로 넘어간다
//  · 궤도 화면(구역 선택): 행성 주위 우주 구역 4~7곳을 3D 로 보여 준다(fleetwarmap.js OrbitView). 구역마다 작은 함대전이 실제로 돌아가고, 우세 막대 · 소유 · 지형 · 목표가 붙는다.
//      전황은 시간이 가면서 저절로 이어진다(fleetwarcore.js orbitStep). 구역을 고르고 [출격] → 드론으로 그 구역의 대함대전에 참가(modes/fleetwar.js)
//      구역을 장악해 적 핵심 구역을 깨거나 모든 구역을 차지하면 행성 점령. 아군 기지가 함락되면 패배(지휘력 −1)
//  · 홀로그램 브리핑(HTML): 행성 진입 때 작전 개요 · 구역마다 한 줄 브리핑 · 점령 뒤 에필로그 한 줄. 한 번 펼쳐지고(주사선 0.6초) 가만히 있는다 (반복 애니메이션 없음)
//  · 끝나면 결과 창: 포인트. 태양계를 모두 정복하면 포인트와 함께 파츠 선택
//  · 진행은 fleetwarcore.js 가 records 에 저장한다
import { gameRect, gamePt } from "./rotate.js";
import * as FW from "./fleetwarcore.js";
import * as FH from "./fleetform.js";
import * as GP from "./garage.js";
import { hdWants } from "./gfx.js";   // 실사 그래픽
import { Holo, HOLO_BLOOM } from "./fleetwarholo.js";
import { OrbitView, BoardView, FleetView, WarView, mapBloom } from "./fleetwarmap.js";
import { fwMapId } from "./maps/fwzones.js";

const FF = FW.FF;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const OWNC = { 1: "#4fe0ff", 0: "#ffc860", [-1]: "#ff6a50" }, OWNN = { 1: "아군", 0: "교착", [-1]: "적" };
const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
const WHY = { core: "적 핵심 구역 격파", all: "전 구역 장악", home: "아군 기지 함락", retreat: "후퇴" };
const SPK = { c: "서하린", o: "윤채아" };

const CSS = `
.fwscr{container:fw/size;color:#e4f1ff;overflow:hidden!important;--cy:#4fd8ff;--ln:rgba(79,216,255,.28);--pn:rgba(5,12,26,.93);position:relative}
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
.fwscr .fwmsg{position:absolute;left:50%;top:10px;transform:translateX(-50%);padding:6px 12px;border-radius:8px;background:rgba(3,8,18,.9);border:1px solid var(--ln);font-size:12.5px;font-weight:800;color:#ffd9a0;pointer-events:none;white-space:nowrap;z-index:2}
.fwscr .fwbrief{position:absolute;left:8px;bottom:8px;max-width:min(262px,calc(100% - 66px));padding:6px 10px 6px 9px;border-radius:8px;background:rgba(3,10,22,.88);border:1px solid var(--ln);border-left:3px solid var(--bc,#8fc8ff);opacity:0;transition:opacity .7s ease;pointer-events:none;z-index:2;font-size:12px;line-height:1.4}
.fwscr .fwbrief.on{opacity:1}
.fwscr .fwbrief i{font-style:normal;font-size:10px;font-weight:900;color:var(--bc);margin-right:6px}
.fwscr .fwbrief b{font-weight:800;color:#eaf4ff}
.fwscr .fwbrief span{display:block;color:#9fc0e0;font-weight:700;font-size:11px}
.fwscr .fwov .brf{margin:0 0 8px;padding:6px 9px;border-radius:8px;background:rgba(79,216,255,.07);border:1px solid var(--ln);font-size:12px;font-weight:700;color:#b9d2ec;line-height:1.55;text-align:left}
.fwscr .fwholo.far .fxs{display:none}
.fwscr .fwhand .card{touch-action:none;transition:opacity .2s}
.fwscr .fwside{flex:none;width:214px;display:flex;flex-direction:column;gap:5px;min-height:0;padding:6px calc(env(safe-area-inset-right) + 8px) calc(env(safe-area-inset-bottom) + 6px) 8px;background:var(--pn);border-left:1px solid var(--ln);position:relative;z-index:3;transition:opacity .35s}
.fwscr .wxt b{color:#ffd9a0}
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
.fwscr .go{flex:none;min-height:44px;border-radius:10px;border:1px solid #9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c;font-size:15px;font-weight:900}
.fwscr .go:disabled{opacity:.5;background:rgba(10,24,48,.95);color:#8fb2d6;border-color:var(--ln)}
.fwscr .fwov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(2,6,14,.6);z-index:6;padding:8px}
.fwscr .fwbox{width:min(520px,100%);max-height:100%;overflow-y:auto;border:1px solid var(--cy);border-radius:12px;background:rgba(6,14,30,.96);padding:12px 14px}
.fwscr .fwbox h3{margin:0 0 8px;font-size:19px;text-align:center;text-transform:none;letter-spacing:0}
.fwscr .fwbox p{margin:0 0 8px;font-size:12.5px;color:#b9d2ec;text-align:center;line-height:1.45}
.fwscr .btns{display:flex;gap:8px;margin-top:8px}
.fwscr .btns button{flex:1;min-height:46px;border-radius:10px;border:1px solid var(--ln);font-weight:900;font-size:15px;background:rgba(18,36,66,.95)}
.fwscr .btns button.pri{border-color:#9ff0ff;background:linear-gradient(180deg,#2ab8e8,#157aa8);color:#02131c}
.fwscr .pk{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:5px}
.fwscr .pk button{min-height:44px;padding:4px 8px;border-radius:8px;border:1.5px solid var(--tc,var(--ln));background:rgba(12,24,46,.9);text-align:left}
.fwscr .pk button b{display:block;font-size:12.5px;font-weight:900}.fwscr .pk button span{font-size:10.5px;color:#9fc0e0;font-weight:700}
.fwscr .pk button.on{background:#14507a;border-color:#fff}
.fwscr .fwfade{position:absolute;inset:0;background:#02050c;opacity:0;pointer-events:none;z-index:5;transition:opacity .35s ease}
.fwscr .fwfade.on{opacity:1}
.fwscr .fwfade.slow{transition:opacity .7s ease}
.fwscr .fwfade.out{animation:fwfo 1s ease-out both}
@keyframes fwfo{from{opacity:1}to{opacity:0}}
.fwscr.appr .fwside,.fwscr.appr .fwlab,.fwscr.appr .fwvw,.fwscr.appr .fwdock{opacity:0}
.fwscr .zlab{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:1;text-align:center;white-space:nowrap;font-size:12px;font-weight:900;text-shadow:0 0 6px #020611,0 1px 2px #020611;line-height:1.25;pointer-events:none}
.fwscr .zlab b{display:block;color:var(--c)}
.fwscr .zn{display:inline-block;min-width:17px;height:17px;line-height:17px;margin-right:5px;border-radius:50%;background:#5affa0;color:#02281a;font-style:normal;font-size:11px;font-weight:900;text-align:center;text-shadow:none}
.fwscr .zlab .zt{display:block;font-style:normal;font-size:9.5px;font-weight:700;color:#8fb4c8}
.fwscr .mlab{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:1;font-size:10px;font-weight:800;color:#b9c6d2;text-shadow:0 0 5px #020611,0 1px 2px #020611;pointer-events:none;white-space:nowrap}
.fwscr .zlab .cb{display:block;width:62px;height:6px;margin:2px auto 0;border-radius:3px;background:#ff6a50;overflow:hidden;border:1px solid rgba(2,6,17,.85)}
.fwscr .zlab .cb u{display:block;height:100%;background:#4fe0ff;transition:width .6s ease}
.fwscr .zlab small{display:block;font-size:10.5px;color:#cfe0f5;font-weight:800}
.fwscr .zlab.sel b{color:#fff;text-shadow:0 0 8px #4fd8ff,0 0 3px #020611}
.fwscr .zlab.hot small{color:#ffc9a0}
.fwscr .zlab.core b::before{content:"★ ";color:#ffd24a}
.fwscr .zchips{flex:none;display:flex;gap:5px}
.fwscr .zrow{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;flex:1;min-width:0;min-height:44px;padding:0 5px;border-radius:7px;border:1px solid rgba(120,170,220,.18);background:rgba(12,24,46,.8);font-size:11.5px;font-weight:800;text-align:left}
.fwscr .zrow b{color:var(--c);font-size:15px;line-height:1;white-space:nowrap}
.fwscr .zrow .cb{flex:none;display:block;width:100%;height:4px;border-radius:3px;background:#ff6a50;overflow:hidden}
.fwscr .zrow .cb u{display:block;height:100%;background:#4fe0ff}
.fwscr .zrow.sel{border-color:#9ff0ff;background:rgba(20,80,122,.9)}
.fwscr.fwor .fwside{width:min(250px,38%);gap:7px}
.fwscr .zinf{flex:1;min-height:0;display:flex;flex-direction:column}
.fwscr .zbd{flex:1;min-height:0;overflow-y:auto}
.fwscr .zinf .st .own{color:var(--c);border-color:var(--c)}
.fwscr .zf{margin:7px 0 6px}
.fwscr .zfh{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;font-weight:900}
.fwscr .zfh em{font-style:normal;font-size:12px;font-weight:800;color:#e4f1ff}
.fwscr .zfb{display:block;height:9px;margin-top:4px;border-radius:5px;background:#d9583f;overflow:hidden}
.fwscr .zfb u{display:block;height:100%;background:#4fc4e6;transition:width .6s ease}
.fwscr .go.big{width:100%;min-height:64px;margin-top:6px;font-size:23px;letter-spacing:.12em;border:2px solid #ffe2a8;border-radius:12px;background:linear-gradient(180deg,#ffc861,#e08a1c);color:#1f1200}
.fwscr .go.big:disabled{font-size:18px;opacity:.6;background:rgba(10,24,48,.95);color:#8fb2d6;border-color:var(--ln)}
.fwscr .zinf h4{margin:2px 0 4px;font-size:17px;font-weight:900;color:#eaffff}
.fwscr .zinf p{margin:0 0 5px;font-size:11.5px;font-weight:700;color:#9fc0e0;line-height:1.45}
.fwscr .zinf .st{display:flex;flex-wrap:wrap;gap:3px;margin:3px 0 5px}
.fwscr .zinf .st span{font-size:10.5px;font-weight:800;padding:2px 6px;border-radius:5px;background:rgba(127,232,255,.1);color:#9fefff;border:1px solid rgba(127,232,255,.25)}
.fwscr .zinf .why{font-size:11px;font-weight:800;color:#ffb48a;margin-bottom:4px}
.fwscr .hp{position:absolute;left:8px;bottom:8px;max-width:min(330px,calc(100% - 16px));padding:8px 11px;border:1px solid rgba(127,232,255,.55);border-radius:4px;background:linear-gradient(180deg,rgba(10,70,98,.34),rgba(6,38,58,.34)),repeating-linear-gradient(180deg,rgba(127,232,255,.07) 0 1px,transparent 1px 4px);color:#dffaff;pointer-events:none;z-index:3;overflow:hidden;clip-path:inset(0 0 0 0);transition:opacity .6s ease,transform .6s ease}
.fwscr .hp::before{content:"";position:absolute;left:0;right:0;top:0;height:2px;background:rgba(127,232,255,.8);animation:hpscan .7s ease-out 1 both}
@keyframes hpscan{from{top:0;opacity:.9}to{top:100%;opacity:0}}
.fwscr .hp.in{animation:hpin .55s ease-out 1 both}
@keyframes hpin{from{clip-path:inset(0 0 100% 0);opacity:0}to{clip-path:inset(0 0 0 0);opacity:1}}
.fwscr .hp i{display:block;font-style:normal;font-size:10px;font-weight:900;color:#7fe8ff;letter-spacing:.06em;margin-bottom:2px}
.fwscr .hp b{display:block;font-size:13px;font-weight:900;color:#fff}
.fwscr .hp span{display:block;font-size:12px;font-weight:700;color:#bfe9f5;line-height:1.5}
.fwscr .hp.big{max-width:min(380px,calc(100% - 16px))}
.fwscr .hp.epi{left:50%;bottom:50%;transform:translate(-50%,50%);text-align:center;max-width:420px;position:relative;margin:6px auto 10px;left:auto;bottom:auto}
.fwscr .hp.epi b{font-size:15px}
.fwscr .fwor .fwholo{cursor:grab}
/* 실사 그래픽: 브리핑 패널 뒤에 홀로 작전실 그림 (어둡게 덮어 글자가 읽히게) */
.fwscr.hd .fwside{background-image:linear-gradient(rgba(4,10,20,.84),rgba(4,10,20,.84)),url(img/hd/hd-holo.jpg);background-size:cover;background-position:center}
.fwscr.hd .fwbox{background-image:linear-gradient(rgba(4,10,20,.88),rgba(4,10,20,.88)),url(img/hd/hd-holo.jpg);background-size:cover;background-position:center}
.fwscr .fms[hidden]{display:none}.fwscr .ods .fm{border-color:rgba(255,216,138,.45);min-height:44px;text-align:center}.fwscr .ods .fm.on{background:#6a4a12;border-color:#ffe2a8}.fwscr .sinf .tir{display:flex;flex-wrap:nowrap;align-items:center;gap:8px}.fwscr .tir u{flex:1;height:6px;background:rgba(255,255,255,.14);text-decoration:none}.fwscr .tir u b{display:block;height:100%;background:#ffb45a}.fwscr .sinf h5.m,.fwscr .sinf p.m{color:#ffb29e}.fwscr .psb.on{background:#14507a;border-color:#9ff0ff}.fwscr .btns.two button{padding-left:4px;padding-right:4px;white-space:nowrap}.fwscr .up u.b20{position:relative;display:flex;align-items:center;gap:6px;height:12px}.fwscr .up u.b20::before{content:"";position:absolute;left:0;right:22px;height:4px;background:rgba(255,255,255,.16)}.fwscr .up u.b20 s{flex:none;height:4px;background:#7fe8ff;position:relative}.fwscr .up u.b20 i{position:absolute;right:0;font-style:normal;font-size:11px;font-weight:900;color:#cdefff}.fwscr .wlog{position:absolute;left:8px;top:6px;z-index:2;pointer-events:none;font-size:11.5px;font-weight:800;line-height:1.45;color:#dff2ff;text-shadow:0 0 5px #020611,0 1px 2px #020611}.fwscr .wlog h6{margin:0 0 1px;font-size:11px;font-weight:900;color:#9fc8de;text-transform:none;letter-spacing:0}.fwscr .wlog p{margin:0}.fwscr .wlog p+h6{margin-top:4px}.fwscr .wlog .g b{color:#6fe0ff}.fwscr .wlog .r b{color:#ff8a70}.fwscr .fwholo .zlab small{display:block;font-size:12.5px;font-weight:900}.fwscr .zlab small i{font-style:normal;color:#7fe3ff}.fwscr .zlab small u{text-decoration:none;color:#ff9a84}.fwscr .zlab .thr{display:block;font-style:normal;font-size:11px;color:#ff9a84}.fwscr .zlab .thr.ok{color:#8fe8b4}.fwscr .zlab .thr:empty{display:none}.fwscr .wbt{display:grid;grid-template-columns:1fr 1fr;gap:5px;flex:none}.fwscr .zlab small s{text-decoration:none;color:#ffd878}.fwscr .zfb.unk{background:#3a4656}.fwscr .sup.me{border-color:#e0b050;background:rgba(84,62,16,.8)}.fwscr .shtab{display:grid;grid-template-columns:1fr 1fr;gap:4px;flex:none;margin-top:5px}.fwscr .shtab button{min-height:32px;border-radius:6px;border:1px solid rgba(127,232,255,.3);background:rgba(10,30,48,.7);color:#a8cadc;font-size:12px;font-weight:800}.fwscr .shtab button.on{background:rgba(24,92,124,.85);color:#fff;border-color:#8fe8ff}.fwscr .wbt .go.big{margin:0;min-height:50px;font-size:19px;padding:4px}.fwscr .sup{min-height:50px;border-radius:9px;border:1.5px solid #58c8f0;background:rgba(18,72,100,.8);color:#e6faff;padding:3px 5px}.fwscr .sup b{display:block;font-size:15px;font-weight:900}.fwscr .sup small{font-size:10.5px;font-weight:700;color:#a8dcee}.fwscr .sup:disabled{opacity:.5}.fwscr .skp{min-height:34px;border-radius:7px;border:1px solid rgba(140,180,210,.35);background:rgba(12,24,46,.7);color:#c6dcec;font-size:12.5px;font-weight:800}@container fw (max-height:560px){.fwscr .upg.shp{grid-template-columns:repeat(3,minmax(0,1fr))}}@container fw (max-height:420px){.fwscr .wbt{gap:3px}.fwscr .wbt .go.big,.fwscr .sup{min-height:38px}.fwscr .wbt .go.big{font-size:17px}.fwscr .sup b{font-size:13px}.fwscr .sup small{font-size:10px}.fwscr .shtab{margin-top:3px}.fwscr .shtab button{min-height:26px}.fwscr .zinf .zbd p{display:none}.fwscr .zinf .zbd{flex:none}.fwscr #hpBrief{display:none}.fwscr .wlog:has(~ #hpPro){display:none}.fwscr .fsay{text-wrap:balance;word-break:keep-all}.fwscr .wlog{top:auto;bottom:6px;font-size:10.5px;line-height:1.35}}.fwscr.fwfl .ftabs{grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.fwscr.fwfl .ftb{min-height:38px;padding:0 2px 0 5px;font-size:12.5px;border-radius:7px}.fwscr.fwfl .st4{grid-template-columns:1fr}.fwscr.fwfl .st4 .br{gap:7px}.fwscr.fwfl .st4 .br span{width:30px}.fwscr.fwfl .st4 .br b{width:26px}.fwscr.fwfl .br i{display:flex}.fwscr.fwfl .br s.ad{background:#ffe2a8;border-radius:0 3px 3px 0}.fwscr.fwfl .st4 .br button{width:58px;height:34px;font-size:14px}.fwscr.fwfl .st4 .br button small{margin-left:5px;font-size:11.5px;color:#ffe2a8}.fwscr.fwfl .st4 .br button:disabled{opacity:.45}.fwscr .shp .uph{align-items:center;gap:8px}.fwscr .shp .uph span{flex:1}.fwscr .fup{min-height:34px;padding:0 12px;border-radius:7px;border:1px solid #e0b050;background:rgba(84,62,16,.8);color:#ffe2a8;font-size:12.5px;font-weight:900}.fwscr .zinf .pln{font-size:12px}@container fw (max-height:420px){.fwscr.fwfl .ftb{min-height:32px;font-size:12px}.fwscr.fwfl .st4 .br button{height:28px}.fwscr .fup{min-height:28px}}.fwscr .cmm{position:absolute;left:8px;top:6px;z-index:2;display:flex;align-items:center;gap:8px;max-width:min(330px,56%);padding:4px 10px 4px 4px;text-align:left;border:1px solid rgba(127,200,255,.4);border-radius:3px;background:rgba(4,14,26,.82);color:#e6f6ff;font-size:12.5px;font-weight:700;line-height:1.3;transition:opacity .5s;animation:cmmin .5s}.fwscr .cmm.off{opacity:0;pointer-events:none}@keyframes cmmin{from{opacity:0}}.fwscr .cmm>i{flex:none;width:42px;height:42px}.fwscr .cmm>i.op{background:url(img/story/chars/chaea_normal.webp) 50% 8%/210% auto no-repeat}.fwscr .cmm b{display:block;font-size:12px;font-weight:900;color:#ffe2a8}.fwscr .cmm small{margin-left:6px;font-size:11px;color:#8fc4de}.fwscr.fwbd .fwmsg{left:auto;right:8px;top:8px;transform:none;max-width:42%;white-space:normal;word-break:keep-all}.fwscr .actg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;margin:5px 0}.actg .uph{grid-column:1/-1}.actg button{display:flex;align-items:center;justify-content:space-between;gap:4px;min-height:40px;padding:3px 8px;border:1px solid rgba(255,216,138,.5);border-radius:3px;background:rgba(84,60,16,.4);color:#fff2d6}.actg button b{font-size:12.5px;font-weight:900;white-space:nowrap}.actg button em{font-style:normal;font-size:13px;font-weight:900;color:#ffd88a;white-space:nowrap}.actg button:disabled{opacity:.5}.upg{display:grid;gap:5px;margin-top:7px}.fwscr .uph{display:flex;align-items:baseline;justify-content:space-between;font-size:12px;font-weight:800;color:#9fdcec}.fwscr .uph b{font-size:18px;color:#ffd88a}
.fwscr .up{display:grid;grid-template-columns:1fr auto;gap:1px 8px;align-items:center;min-height:44px;padding:6px 10px;text-align:left;border:1px solid rgba(127,232,255,.45);border-radius:3px;background:repeating-linear-gradient(180deg,rgba(127,232,255,.07) 0 1px,transparent 1px 4px),rgba(10,60,84,.42);color:#eaffff}
.fwscr .up b{font-size:13.5px;font-weight:900}.fwscr .up span{grid-column:1;font-size:11.5px;font-weight:700;color:#9fc8d8}.fwscr .up em{grid-column:2;grid-row:1/3;font-style:normal;font-size:16px;font-weight:900;color:#ffd88a}
.fwscr .up u{grid-column:1/3;display:flex;gap:3px;text-decoration:none}.fwscr .up s{flex:1;height:3px;background:rgba(255,255,255,.16)}.fwscr .up s.on{background:#7fe8ff}.fwscr .up:disabled{opacity:.55}.fwscr .up:not(:disabled):hover{border-color:#dff6ff}
.fwscr.fwbd .fwside{width:236px}.fwscr .blab{position:absolute;left:0;top:0;transform:translate(-999px,0);pointer-events:none;text-align:center;white-space:nowrap;font-size:11.5px;font-weight:900;line-height:1.15;color:#bdefff;text-shadow:0 0 5px #020611,0 1px 2px #020611}.fwscr .blab.e{color:#ffb6a6}.fwscr .blab.sel{color:#fff;font-size:13px}
.fwscr .blab .cb{display:block;width:44px;height:4px;margin:2px auto 0;border-radius:2px;background:rgba(10,16,28,.85);overflow:hidden}.fwscr .blab u{display:block;height:100%;background:#4fd8ff}.fwscr .blab.e u{background:#ff6a50}body:has(.fwmp) .tutfly{display:none}.fwscr .blab.me b{color:#ffe08a;font-size:14px}.fwscr .blab.tgt b{color:#fff}.fwscr .mpn{display:flex;justify-content:space-between;font-size:14px;margin:6px 0 10px;color:#7fe0ff}.fwscr .mpn .e{color:#ff8a70}.fwscr .mpl{display:grid;grid-template-columns:auto 1fr;gap:6px 9px;align-items:center;font-size:12.5px;color:#a9c4cf}.fwscr .mpl i{height:9px;background:rgba(214,92,66,.55);border-radius:3px;overflow:hidden}.fwscr .mpl u{display:block;height:100%;background:#5fb8d8}.fwscr .vrs{position:absolute;left:8px;bottom:8px;min-height:36px;padding:0 14px;font-size:13px;z-index:3;background:rgba(8,20,34,.82);border:1px solid #2f6f8c;border-radius:9px;color:#dff4ff;font-weight:800}.fwscr .vrs[hidden]{display:none}.fwscr .blab em{margin-left:4px;font-style:normal;font-size:10.5px;color:#c9d6e6}.fwscr .blab em.m{color:#ffd24a}.fwscr .blab em.p{color:#8df0b8}.fwscr .cnb.on{background:#a8641a;border-color:#ffe2a8}
.fwscr .foe{font-size:12.5px;font-weight:800;color:#ffcabd}.fwscr .foe i{font-style:normal;color:#ff8a70}.fwscr .foe b{color:#fff}
.fwscr .fms{display:grid;grid-template-columns:1fr 1fr;gap:5px}.fwscr .fm{min-height:46px;padding:3px 7px;border-radius:9px;border:1.5px solid rgba(120,170,220,.25);background:rgba(12,24,46,.85);text-align:left}.fwscr .fm b{display:block;font-size:13.5px;font-weight:900}.fwscr .fm small{font-size:11px;font-weight:800;color:#8fb2d6}.fwscr .fm.up small{color:#6fe6a4}.fwscr .fm.dn small{color:#ff9a86}.fwscr .fm.on{background:#14507a;border-color:#9ff0ff}.fwscr .fm:disabled{opacity:.6}
.fwscr .sinf{flex:1;min-height:0;overflow-y:auto;font-size:12.5px;font-weight:800}.fwscr .sinf .hrc{display:flex;flex-wrap:nowrap;gap:8px}.fwscr .sinf .hrc>i{flex:none;width:76px;height:76px;border:1px solid #7fc8ff}.fwscr .sinf .hrc.e>i{border-color:#ff8a78}.fwscr .sinf .hrc>div{display:block;flex:1;min-width:0}.fwscr .sinf .hs{display:flex;align-items:center;gap:6px;margin:1px 0;font-size:11.5px}.fwscr .sinf .hs u{flex:1;height:5px;background:rgba(255,255,255,.12);text-decoration:none}.fwscr .sinf .hs u b{display:block;height:100%;background:#7fc8ff}.fwscr .sinf .hs em{font-style:normal;width:14px;text-align:right}.fwscr .sinf h5{margin:2px 0 3px;font-size:14px;font-weight:900;color:#fff}.fwscr .sinf h5 small{margin-left:6px;font-size:11.5px;color:#8fb2d6}.fwscr .sinf div{display:flex;flex-wrap:wrap;gap:0 6px}.fwscr .sinf h6{margin:5px 0 1px;font-size:13px;font-weight:900;color:#ffe2a8;text-transform:none;letter-spacing:0}.fwscr .sinf em{font-style:normal;color:#6fe6a4}.fwscr .sinf em.m{color:#ff9a86}.fwscr .sinf span{color:#8fb2d6}.fwscr .sinf .p{color:#6fe6a4;margin-right:6px}.fwscr .sinf .m{color:#ff9a86;margin-right:6px}.fwscr .sinf p{margin:4px 0 0;font-size:12px;font-weight:700;color:#a9c4de;line-height:1.4;word-break:keep-all}
.fwscr.fwbd .go.big{min-height:52px;margin-top:0;font-size:19px;flex:none}.fwscr .go.cmd{width:100%;min-height:46px;font-size:16px}.fwscr .btns.two{flex:none;margin:0}.fwscr .btns button:disabled{opacity:.5}.fwscr .cnb:not(:disabled){border-color:#ffe2a8;background:#8a5a14}
.fwscr.fwfl .fwside{width:min(330px,44cqw);gap:7px;padding-top:10px;border-left:0;background:#070d1b}.fwscr.fwfl .fwl{padding:10px 6px 10px calc(env(safe-area-inset-left) + 12px);overflow:hidden}.fwscr .flv{border:1.5px solid rgba(127,216,255,.38);border-radius:12px;box-shadow:0 0 0 40px #070d1b}
.fwscr .ftabs{flex:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.fwscr .ftb{min-height:44px;padding:0 4px 0 9px;border-radius:10px;border:2px solid #02050c;border-left:5px solid var(--k);background:linear-gradient(90deg,#16233c,#0c1526);color:#c4d3e6!important;font-size:14px;font-weight:900;text-align:left;white-space:nowrap}.fwscr .ftb.on{border-color:var(--k);background:linear-gradient(90deg,color-mix(in srgb,var(--k) 42%,#0a1526),#101c33);color:#fff!important}
.fwscr .fcap{position:absolute;left:13px;top:10px;pointer-events:none;text-shadow:0 0 5px #020611,0 1px 2px #020611}.fwscr .fcap b{display:block;font-size:17px;font-weight:900;color:var(--k)}.fwscr .fcap span{font-size:12.5px;font-weight:700;color:#cfe6f4}
.fwscr .fsay{position:absolute;left:13px;bottom:12px;max-width:calc(100% - 26px);padding:7px 14px;border-left:3px solid var(--k);background:linear-gradient(90deg,rgba(20,48,66,.82),rgba(8,20,32,.55));font-size:13px;font-weight:800;line-height:1.4;color:#f2f8ff;word-break:keep-all;pointer-events:none}.fwscr .fsay i{display:block;font-style:normal;font-size:11px;color:#8fd8f4}
.fwscr .fsc{flex:1;min-height:0;overflow-y:auto}.fwscr .fsc h6{margin:5px 0 3px;font-size:11.5px;font-weight:800;color:#8fb2d6;text-transform:none;letter-spacing:0}
.fwscr .br{display:flex;align-items:center;gap:8px;min-height:23px;font-size:13px;font-weight:800}.fwscr .br span{flex:none;width:52px;color:#cfe0f5;white-space:nowrap}.fwscr .br i{flex:1;height:9px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden}.fwscr .br s{display:block;height:100%;border-radius:3px;background:var(--k)}.fwscr .br b{flex:none;width:44px;text-align:right;font-size:14px;font-weight:900;font-variant-numeric:tabular-nums}.fwscr .br.neg s{background:#d9583f}.fwscr .br.neg b{color:#ff9a86}.fwscr .br button{flex:none;width:44px;height:36px;margin:2px 0;border-radius:8px;border:1px solid #ffe2a8;background:#8a5a14;font-size:19px;font-weight:900}.fwscr .go.pick{min-height:50px;font-size:17px}
@container fw (max-height:420px){.fwscr.fwmp .sinf{display:none}.fwscr.fwmp .fwside{gap:4px}.fwscr.fwmp .go.big{min-height:36px;padding:4px}.fwscr.fwmp .go.cmd{min-height:40px;padding:5px}.fwscr .sinf{font-size:12px}.fwscr .sinf h6{margin:2px 0 0}.fwscr .sinf p{margin:2px 0 0;font-size:11.5px;line-height:1.3}.fwscr.fwbd .go.big{min-height:46px}.fwscr.fwbd .go.cmd{min-height:44px}.fwscr.fwfl .fwside{gap:4px;padding-top:7px}.fwscr .st4{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}.fwscr .st4 .br{gap:5px}.fwscr .st4 .br span{width:26px}.fwscr .st4 .br b{width:18px}.fwscr .st4 .br button{width:38px}.fwscr.fwfl .fwl{padding-top:7px;padding-bottom:7px}.fwscr .ftb{min-height:40px;font-size:13px}.fwscr .fsay{font-size:12px;padding:5px 12px}.fwscr .br{min-height:19px;font-size:12px}.fwscr .br b{font-size:13px}.fwscr .fsc h6{margin:3px 0 1px}.fwscr .br button{height:30px;margin:1px 0}.fwscr .go.pick{min-height:44px}.fwscr.fwbd .fwside{gap:4px;padding-top:4px}.fwscr .fm{min-height:42px}.fwscr.fwbd .go.big{min-height:46px}.fwscr .go.cmd{min-height:42px}}
@container fw (max-width:620px){.fwscr.fwor .fwside{width:auto;max-height:52%}.fwscr .fwb{flex-direction:column}.fwscr .fwside{width:auto;max-height:42%;border-left:0;border-top:1px solid var(--ln)}.fwscr .tg.opt{display:none}}
@container fw (max-height:560px){.fwscr .actg{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:3px;margin:3px 0}.fwscr .actg .uph{grid-row:1;grid-column:1/5}.fwscr .actg button{flex-direction:column;justify-content:center;gap:1px;padding:3px 2px;min-height:46px;text-align:center}.fwscr .actg button b{font-size:11px;white-space:normal;word-break:keep-all;line-height:1.15}.fwscr .actg button em{font-size:12px}.fwscr .actg:has(.uph) button{grid-row:2}}
@container fw (max-height:560px){.fwscr .upg{grid-template-columns:repeat(4,minmax(0,1fr));margin-top:4px;gap:3px}.fwscr .uph{grid-column:1/-1}.fwscr .uph b{font-size:15px}.fwscr .up{grid-template-columns:1fr;padding:4px 5px;text-align:center;min-height:48px;gap:2px}.fwscr .up span{display:none}.fwscr .up b{font-size:12px}.fwscr .up em{grid-column:1;grid-row:auto;font-size:14px}.fwscr .up u{grid-column:1}.fwscr .mpl{gap:3px 8px}}
@container fw (max-height:420px){.fwscr .hp{padding:5px 8px}.fwscr .hp span{font-size:11px}.fwscr .zlab{font-size:11px}.fwscr .zlab small{display:none}}
`;

const lives = (st) => `<span class="tg life"><b>${"♥".repeat(Math.max(0, st.lives))}</b><i>${"♥".repeat(Math.max(0, FW.maxLives(st) - st.lives))}</i></span>`;
function partsLeft() { const out = []; for (const slot of GP.SLOTS) for (const [v, V] of Object.entries(GP.PARTS[slot].variants)) if (V.price > 0 && !GP.variantOwns(slot, v)) out.push({ slot, v, name: V.name, tag: V.tag || "", sn: GP.PARTS[slot].short }); return out; }
const KINDN = { open: "열린 우주", lane: "항로", rock: "소행성 지대", debris: "잔해 지대", ice: "얼음 지대", shade: "그늘 지대", mine: "기뢰 지대", cloud: "구름층", dust: "먼지 폭풍", storm: "폭풍 지대", acid: "산성 구름", heat: "열기 지대", glare: "태양 빛 지대", dock: "정박지", hq: "사령부", relay: "중계소", well: "중력 우물", magnet: "자기장" };
const zstate = (z) => (z.own === 1 ? (z.e > 0.4 ? "교전" : "아군") : z.own === -1 ? (z.a > 0.4 ? "교전" : "적") : "교착");

const T = {
  _fwState() { const st = FW.load(); if (st && st.over === "win" && !st.paid) { st.paid = 1; FW.store(st); GP.addPoints(Math.round(GP.FW_WIN_PTS * (GP.FW_PTS_K[st.diff] || 1)), "태양계 정복"); } return st; },
  _fwU() { return this._fw || (this._fw = { diff: "normal", report: null, confirmNew: false, confirmLeave: false, msg: "", appr: -1, fadeIn: false, sel: -1, saveT: 0, domT: 0, pro: 0, pick: null }); },
  _fwHead(inner, back = "back") { return `<div class="fwh"><button class="bk" data-a="${back}" aria-label="뒤로">←</button>${inner}</div>`; },
  _fwMsg() { const u = this._fw; return u.msg && performance.now() - u.msgT < 2400 ? `<div class="fwmsg">${esc(u.msg)}</div>` : ""; },
  _fwSay(msg) { const u = this._fw; if (!msg) return true; u.msg = msg; u.msgT = performance.now(); const h = this.root.querySelector(".fwholo"); if (h) { let e = h.querySelector(".fwmsg"); if (!e) { e = document.createElement("div"); e.className = "fwmsg"; h.appendChild(e); } e.textContent = msg; clearTimeout(u.msgTm); u.msgTm = setTimeout(() => { if (e.isConnected) e.remove(); }, 2400); } return false; },

  s_fleetwar() {
    const u = this._fwU(), st = this._fwState();
    this._fwLab = null; this._zLab = null; this._mLab = null;
    if (st && !st.over && !u.report && !u.confirmLeave && st.at >= 0 && st.orb && (!st.orb.flt || u.fup)) return this._fwFleets(st, !!st.orb.flt);
    if (st && st.at >= 0 && !st.over && st.orb) return u.bd ? this._fwBoardHtml(st, u) : this._fwOrbitHtml(st, u);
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
    const rows = FW.PLANETS.map((D, i) => { const s = state(i); return `<button class="pl ${s}" style="--c:${col[s]}" data-a="fwp" data-v="${i}" ${s === "open" ? "" : "disabled"}><b>${D.name}</b><small>${s === "done" ? "점령" : `${FW.WX[i].n} · 위협 ${i + 1}`}</small></button>`; }).join("");
    let ov = "";
    if (u.confirmNew) ov = `<div class="fwov"><div class="fwbox"><h3>새 전쟁</h3><p>지금 진행을 지우고 처음부터 다시 시작합니다.</p><div class="btns"><button data-a="fwnewno">취소</button><button class="pri" data-a="fwnewyes">새로 시작</button></div></div></div>`;
    else if (u.report) ov = this._fwReport(u.report);
    else if (st && st.over === "win" && !st.part) ov = this._fwPartPick(u);
    else if (st && st.over) ov = `<div class="fwov"><div class="fwbox"><h3>${st.over === "win" ? "태양계 정복" : "지휘력 소진 — 패배"}</h3><p>행성 ${FW.conquered(st)}/7 · 승 ${st.stats.won} · 패 ${st.stats.lost}</p><div class="btns"><button class="pri" data-a="fwnewyes">새 전쟁</button></div></div></div>`;
    const tags = st ? `<span class="tg">정복 <b>${FW.conquered(st)}</b>/7</span>${lives(st)}<span class="sp"></span><button class="gh" data-a="fwnew">새 전쟁</button>` : `<span class="tg">행성 선택</span>`;
    const diff = st ? `<div class="kv"><span>난이도</span><b>${FW.DIFFS.find((d) => d[0] === st.diff)[1]}</b></div>` : "";
    return `<div class="screen fwscr${hdWants() ? " hd" : ""}"><style>${CSS}</style>${this._fwHead(`<h2>함대전</h2>${tags}`)}<div class="fwb"><div class="fwl"><div class="fwholo map">${labs}${this._fwMsg()}</div></div>
      <div class="fwside"><div class="fwcard">${rows}</div>${diff}</div></div><div class="fwfade"></div>${ov}</div>`;
  },

  // ── 궤도 화면: 구역 선택 ──
  _fwSelDefault(st) { const O = st.orb; let b = -1; for (let i = O.Z.length - 1; i >= 0; i--) if (!FW.zoneBlock(O, i)) { if (b < 0 || FW.zonesOf(O.p)[i].adj.some((j) => O.Z[j].own === 1)) { b = i; break; } } return b >= 0 ? b : O.Z.length - 1; },
  _fwOrbitHtml(st, u) {
    const O = st.orb, p = O.p, D = FW.PLANETS[p], Zd = FW.zonesOf(p), S = FW.STORY[p];
    this._fwOrbInput(); this._zKey = ""; u.domT = 0;
    const q = this.game.q;
    if (this._ov && this._ovq !== q) { this._ov.dispose(); this._ov = null; }
    if (!this._ov) { this._ov = new OrbitView(q); this._ovq = q; this._ovp = -1; this._ovO = null; }
    if (this._ovp !== p || this._ovO !== O) { this._ov.set(p, O); this._ovp = p; this._ovO = O; }
    if (u.sel < 0 || u.sel >= Zd.length) u.sel = this._fwSelDefault(st);
    this._ov.sel = u.sel;
    const labs = Zd.map((d, i) => `<div class="zlab${d.core ? " core" : ""}" data-z="${i}" style="--c:#fff"><b><em class="zn">${i + 1}</em>${esc(d.name)}</b><small></small><em class="thr"></em></div>`).join("");
    const rows = Zd.map((d, i) => `<button class="zrow" data-a="fwzone" data-v="${i}" aria-label="${esc(d.name)}"><b>${d.core ? "★" : ""}${i + 1}</b><span class="cb"><u style="width:50%"></u></span></button>`).join("");
    const pro = u.pro ? `<div class="hp big in" id="hpPro"><i>작전 개요 · ${D.name}</i><b>${esc(S.why)}</b>${S.pro.map((l) => { const [c, t] = l.split("|"); return `<span>${SPK[c] === GP.PCHARS[GP.pilotChar()].who ? "강 교관" : SPK[c]} · ${esc(t)}</span>`; }).join("")}</div>` : "";
    const tags = `${lives(st)}<span class="tg">정복 <b>${FW.conquered(st)}</b>/7</span><span class="tg"><b class="orbt"></b>차례</span><span class="tg">전체 함대 <b class="orba"></b></span><span class="tg gold">내 함대 <b class="orbm"></b></span><span class="sp"></span>`;
    let ov = "";
    if (u.confirmLeave) ov = `<div class="fwov"><div class="fwbox"><h3>궤도 이탈</h3><p>${O.zw + O.zl ? "싸운 뒤에 물러나면 패배로 칩니다(지휘력 −1)." : "싸우지 않았으니 벌은 없습니다."}</p><div class="btns"><button data-a="fwleaveno">계속</button><button class="pri" data-a="fwleaveyes">물러난다</button></div></div></div>`;
    else if (u.report) ov = this._fwReport(u.report);
    return `<div class="screen fwscr fwor${hdWants() ? " hd" : ""}"><style>${CSS}</style>${this._fwHead(`<h2>${D.name}<small>위협 ${p + 1}</small></h2><span class="tg wxt"><b>${FW.WX[p].n}</b> ${FW.WX[p].d}</span>${tags}`, "fwleave")}
      <div class="fwb"><div class="fwl"><div class="fwholo orb">${labs}<div class="wlog"></div>${pro}<div class="hp" id="hpBrief"></div>${this._fwMsg()}</div></div>
      <div class="fwside"><div class="zchips" id="zlist">${rows}</div><div class="zinf" id="zinf"></div></div></div><div class="fwfade${u.fadeIn ? " out" : ""}"></div>${ov}</div>`;
  },
  // 이름표 · 목록 · 상세 갱신 (0.4초마다)
  _fwOrbDom(force) {
    const st = FW.load(), O = st && st.orb, u = this._fw; if (!O) return;
    const el = this.root.querySelector(".fwor"); if (!el) return;
    const Zd = FW.zonesOf(O.p), L = this._zLab || (this._zLab = [...el.querySelectorAll(".zlab")]), R = [...el.querySelectorAll(".zrow")];
    Zd.forEach((d, i) => {
      const z = O.Z[i], c = OWNC[z.own], w = Math.round((z.c + 100) / 2), s = zstate(z);
      const lb = L[i]; if (lb) { const th = FW.threat(O, i), h = FW.holdOf(O, i); lb.style.setProperty("--c", c); const K = FW.know(O, i); lb.querySelector("small").innerHTML = `${z.own === -1 ? "" : `<i>${Math.round(z.a)}</i> : `}<u>${K ? `${K.now ? "" : "약 "}${Math.round(K.e)}` : "?"}</u>${O.me === i ? ` <s>내 함대</s>` : ""}`; const e = lb.querySelector(".thr"); e.textContent = th ? `적 ${Math.round(th)} 온다${z.own === 1 ? ` · ${h > 0 ? "막는다" : h ? "위험" : "아슬아슬"}` : ""}` : (O.spy || []).includes(i) ? "적이 보고 갔다" : ""; e.classList.toggle("ok", z.own === 1 && h > 0 && !!th); lb.classList.toggle("sel", i === u.sel); }
      const r = R[i]; if (r) { r.style.setProperty("--c", c); r.querySelector("u").style.width = `${w}%`; r.classList.toggle("sel", i === u.sel); }
    });
    const t = el.querySelector(".orbt"); if (t) { t.textContent = O.turn || 1; el.querySelector(".orba").textContent = Math.round(O.Z.reduce((a, z) => a + (z.own === -1 ? 0 : z.a), 0)); el.querySelector(".orbm").textContent = `${(O.me || 0) + 1}번`; } const wl = el.querySelector(".wlog"); if (wl) { const nm = (i) => `<b>${i + 1}</b> ${esc(Zd[i].name)}`, h = `${(O.log || []).length ? `<h6>지난 차례</h6>${O.log.map((q) => `<p class="${q.sd > 0 ? "g" : "r"}">${nm(q.i)} · ${q.t}</p>`).join("")}` : ""}${(O.fo || []).length ? `<h6>적의 다음 공격</h6>${FW.knownFo(O).map((f) => `<p class="r"><b>${f.from + 1}</b> → ${nm(f.to)} · ${Math.round(f.n)}</p>`).join("")}${FW.hiddenFo(O) ? `<p>못 본 곳에서 움직인다</p>` : ""}` : ""}`; if (wl._h !== h) wl.innerHTML = wl._h = h; }
    const key = [u.sel, O.turn, O.sup, O.scn, O.me, O.mm, Math.floor(FW.fleetOf(st).bp), O.in, ...O.Z.map((z) => `${z.own}${Math.round(z.a)}/${Math.round(z.e)}`)].join("|");
    if (force || this._zKey !== key) { this._zKey = key; this._fwZoneInfo(O, u.sel, el); }
  },
  _fwZoneInfo(O, i, el) {
    const d = FW.zonesOf(O.p)[i], z = O.Z[i], sc = FW.SCEN[d.scen], box = el.querySelector("#zinf"), hp = el.querySelector("#hpBrief"); if (!box || !d) return;
    const why = FW.zoneBlock(O, i), ph = sc.ph().map((P) => P.op || FW.PHT[P.k][0]);
    const K = FW.know(O, i), st = FW.load(), pa = K ? Math.round(z.a / Math.max(0.1, z.a + K.e) * 100) : 0, mine = z.own === 1, sn = FW.shipsAt(O, i), th = FW.threat(O, i), hd = FW.holdOf(O, i), from = FW.supFrom(O, i), Z = FW.zonesOf(O.p);
    box.innerHTML = `<div class="zbd"><h4>${esc(d.name)}</h4><div class="st"><span class="own" style="--c:${OWNC[z.own]}">${d.core ? "적 핵심" : d.home ? "아군 기지" : z.own === 1 ? "우리 땅" : z.own ? "적의 땅" : "주인 없음"}</span><span>${esc(sc.name)}</span></div>
      <div class="zf"><div class="zfh"><b style="color:#7fe3ff">아군 ${Math.round(z.a)}</b><b style="color:#ff8a70">적 ${K ? (K.now ? "" : "약 ") + Math.round(K.e) : "모름"}</b></div><span class="zfb${K ? "" : " unk"}"><u style="width:${pa}%"></u></span></div>${K && !K.now ? `<p>${O.turn - K.t}차례 전에 본 숫자</p>` : ""}${sn ? `<p>배치한 함선 ${Object.keys(FW.SHOP).filter((k) => z.sh[k]).map((k) => `${FW.SHOP[k].n} ${z.sh[k]}`).join(" · ")}</p>` : ""}
      ${th ? `<div class="pln" style="--c:${z.own === 1 && hd > 0 ? "#6fe6a4" : "#ff8a70"}"><b>다음 차례 적 ${Math.round(th)} 공격</b> ${z.own !== 1 ? "" : hd > 0 ? "버틸 수 있다" : hd ? "못 막는다. 지원하거나 직접 지휘" : "반반이다"}</div>` : ""}
      <p>${ph.map(esc).join(" → ")}</p></div>${why && !mine ? `<div class="why">${esc(why)}</div>` : ""}<div class="wbt"><button class="sup" data-a="fwsup" ${from < 0 ? "disabled" : ""}><b>지원${from >= 0 ? ` +${FW.supN(O, from)}` : ""}</b><small>${from >= 0 ? `${from + 1}번에서 · 남은 ${O.sup}` : O.sup > 0 ? "보낼 곳이 없다" : "이번 차례 끝"}</small></button>${mine ? `<button class="sup me" data-a="fwmove" ${FW.canMove(O, i) ? "" : "disabled"}><b>내 함대 이동</b><small>${O.me === i ? "여기 있다" : O.mm > 0 ? `방어 +${FW.MEP}` : "이번 차례 끝"}</small></button>` : `<button class="sup" data-a="fwscout" ${FW.canScout(O, i) ? "" : "disabled"}><b>정찰</b><small>${FW.scoutWhy(O, i)}</small></button>`}<button class="skp" data-a="fwskip">차례 넘기기</button><button class="go big" data-a="fwdep" ${why ? "disabled" : ""}>${th && mine ? "막기" : "지휘"}</button></div>${this._fwShop(st, i)}`;
    if (hp && !(this._fw.pro && this._fw.proOn)) { hp.className = "hp"; hp.innerHTML = `<i>${d.core ? "핵심 구역" : "구역 브리핑"}</i><b>${esc(d.name)}</b><span>${esc(d.brief)}</span>`; if (this._hpSel !== i) { this._hpSel = i; hp.classList.remove("in"); void hp.offsetWidth; hp.classList.add("in"); } }
  },
  // ── 다섯 나라의 함대: 행성에 들어설 때 하나를 고르고, 그 자리에서 포인트로 능력치를 하나씩 올린다. up 이면 싸우는 중인 함대만 키운다 ──
  _fwFleets(st, up) {
    const u = this._fw, f = FF.fsOf(st), id = up ? st.orb.flt : u.fsel || f.last || "pole", S = FF.statOf(st, id), F = FF.fleetById(id), W = FW.fleetOf(st, id), G = F.sig, B = FF.FORM[G.form]; this._fwBrdInput();
    if (!this._fv) this._fv = new FleetView(); this._fv.show(F, S);
    const pc = (v) => `${v < 0 ? "−" : "+"}${Math.abs(Math.round(v * 100))}%`, row = (n, w, t, neg, ex = "") => `<div class="br${neg ? " neg" : ""}"><span>${n}</span><i><s style="width:${Math.max(3, Math.min(100, w * 100))}%"></s></i><b>${t}</b>${ex}</div>`;
    const ft = [["화력", B.g + (G.g || 0)], ["방어", B.d + (G.d || 0)], ["속도", B.v + (G.v || 0)]].map(([n, v]) => row(n, Math.abs(v) / 0.45, pc(v), v < 0));
    if (F.rng) ft.push(row("사거리", (F.rng - 1) / 0.45, pc(F.rng - 1))); if (F.hang) ft.push(row("전투기", (F.hang - 1) / 0.45, pc(F.hang - 1))); if (F.dodge) ft.push(row("회피", F.dodge / 0.45, pc(F.dodge)));
    for (const [k, v] of Object.entries(G.sh || {})) ft.push(row(FW.CL[k] ? FW.CL[k].name : k === "sup" ? "지원함" : FW.ROLE[k].name, v / 2.2, `×${v}`));
    const KS = [["a", "atk"], ["d", "def"], ["s", "spd"], ["t", "trn"]].map(([k, q]) => { const why = FW.canUp(st, q, id); return `<div class="br"><span>${FW.UPG[q].n}</span><i><s style="width:${Math.min(100, F[k] / 30 * 100)}%"></s><s class="ad" style="width:${W.lv[q] / 30 * 100}%"></s></i><b>${F[k] + W.lv[q]}</b><button data-a="fwup" data-v="${q}" ${why ? "disabled" : ""} aria-label="${FW.UPG[q].n} 올리기">${why === "최대" ? "최대" : `+1<small>${FW.upCost(st, q, id)}</small>`}</button></div>`; }).join("");
    return `<div class="screen fwscr fwfl${hdWants() ? " hd" : ""}" style="--k:${F.c}"><style>${CSS}</style>${this._fwHead(`<h2>${up ? "함대 강화" : "함께 갈 함대"}</h2><span class="tg gold">전투 포인트 <b>${Math.floor(W.bp)}</b></span><span class="sp"></span>`, up ? "fwupok" : "fwleave")}
      <div class="fwb"><div class="fwl"><div class="fwholo flv"><div class="fcap"><b>${F.nat} · ${F.n}</b><span>고유 대형 ${B.ic} ${G.n} · ${B.n} 바탕</span></div><div class="fsay">${F.say}.<br>${G.tip}.</div></div></div>
      <div class="fwside">${up ? "" : `<div class="ftabs">${FF.FLEETS.map((q) => `<button class="ftb${q.id === id ? " on" : ""}" style="--k:${q.c}" data-a="fwfl" data-v="${q.id}">${q.nat}</button>`).join("")}</div>`}<div class="fsc"><h6>능력치 · 행성이 바뀌어도 그대로 쌓인다</h6><div class="st4">${KS}</div><h6>고유 대형 · 특징</h6>${ft.join("")}</div>
      <button class="go pick" data-a="${up ? "fwupok" : "fwflok"}">${up ? "완료" : "이 함대와 출발"}</button></div></div></div>`;
  },
  a_fwfl(v) { this._fw.fsel = v; this.redraw(); },
  a_fwup(k) { const st = FW.load(), u = this._fw; if (!st || !st.orb) return; if (FW.buyUp(st, k, null, st.orb.flt || u.fsel || FF.fsOf(st).last || "pole")) { FW.store(st); this.game.sound.play("upgrade"); } this.redraw(); },
  a_fwupgo() { this._fw.fup = 1; this.redraw(); },
  a_fwupok() { this._fw.fup = 0; this.redraw(); },
  a_fwflok() { const st = FW.load(), u = this._fw; if (!st || !st.orb) return; const f = FF.fsOf(st); f.last = st.orb.flt = u.fsel || f.last || "pole"; if (!st.dep) st.dep = FF.depOf({ form: "sig", cells: FF.CELLS[FF.fleetById(f.last).sig.form] }); FW.store(st); u.fadeIn = false; u.pro = 1; this.game.sound.play("confirm"); this.redraw(); this._fwPro(); },
  _fwPro() { const u = this._fw; u.proOn = 1; clearTimeout(u.proTm); u.proTm = setTimeout(() => { u.proOn = 0; u.pro = 0; const p = this.root.querySelector("#hpPro"); if (p) { p.style.opacity = "0"; p.style.transform = "translateY(8px)"; setTimeout(() => { if (p.isConnected) p.remove(); }, 650); } this._zKey = ""; this._fwOrbDom(true); }, 7500); },

  // 1배속이 전투 시간의 3배다
  // ── 배치 판 ── bd = { B 전투, zi, live 지휘 중, sel 고른 전대, sp 배속 }
  a_fwdep() {
    const st = FW.load(), u = this._fw; if (!st || !st.orb) return; const why = FW.zoneBlock(st.orb, u.sel); if (why) return this._fwSay(why);
    FW.setWho(GP.PCHARS[GP.pilotChar()].who); st.dep = FF.depOf(st.dep); u.bd = { zi: u.sel, live: 0, sel: -1, hx: -1, sp: 1, acc: 0, endT: 0 }; u.fadeIn = false; this._fwPrev(st); this.redraw();
  },
  // 통신: 얼굴 · 이름 · 한마디. 누르면 그 전대를 고른다
  _fwComm(e) {
    const box = this.root.querySelector(".fwholo.brd"), h = e.id && FH.heroById(e.id); if (!box) return; let c = box.querySelector(".cmm"); if (!c) { c = document.createElement("button"); c.className = "cmm"; box.appendChild(c); }
    c.dataset.a = "fwcomm"; c.dataset.v = e.f; c.innerHTML = `${h ? `<i style="${FH.faceCss(h)}"></i>` : `<i class="op"></i>`}<span><b>${esc(e.n)}<small>${esc(e.fl)}</small></b>${esc(e.txt)}</span>`; c.classList.remove("off"); clearTimeout(this._cmTm); this._cmTm = setTimeout(() => c.classList.add("off"), 5600);
  },
  a_fwcomm(v) { const bd = this._fw.bd, f = bd && bd.B.F[+v]; if (!f || f.side || !FW.fleetAlive(bd.B, f)) return; bd.sel = f.id; bd.hx = -1; this.game.sound.play("click"); this._fwBoardDom(); },
  _fwPrev(st) { const bd = this._fw.bd; bd.B = FW.makeBattle({ ...FW.zoneSpec(st, bd.zi), hex: 1 }); if (this._bv) this._bv.set(bd.B); },
  _fwBoardHtml(st, u) {
    const bd = u.bd, B = bd.B; this._fwBrdInput(); if (!this._bv) this._bv = new BoardView(); if (this._bv.B !== B) this._bv.set(B); this._bLab = null; bd.lk = "";
    const d = FW.zonesOf(st.orb.p)[bd.zi], F = FF.fleetById(st.orb.flt), E = B.fm[1], fn = st.orb.foeN;
    return `<div class="screen fwscr fwbd${hdWants() ? " hd" : ""}"><style>${CSS}</style>${this._fwHead(`<h2>${esc(d.name)}<small>${bd.live ? "지휘 중" : "배치"}</small></h2>${bd.live ? `<span class="tg obj"></span><span class="tg tm"><b class="bt"></b></span>` : `<span class="tg">${F ? F.n : ""}</span>`}<span class="sp"></span>`, "fwbdx")}
      <div class="fwb"><div class="fwl"><div class="fwholo brd">${B.F.map((f) => this._fwBLab(f)).join("")}${this._fwMsg()}<button class="vrs" data-a="fwvr" hidden>전체 보기</button></div></div>
      <div class="fwside"><div class="foe"></div><span class="zfb pw"><u></u></span><div class="fms">${["atk", "def", "str", "sig"].map((k) => { const s = k === "sig", b = s ? F && F.sig : FF.FORM[k]; return b ? `<button class="fm" data-a="fwform" data-v="${k}"><b>${s ? "★" : b.ic} ${b.n}</b><small></small></button>` : ""; }).join("")}</div>${bd.live ? `<div class="fms ods" hidden>${Object.entries(FW.ODR).map(([k, o]) => `<button class="fm" data-a="fwodr" data-v="${k}"><b>${o.ic} ${o.n}</b></button>`).join("")}</div>` : ""}<div class="sinf"></div>
      ${bd.live ? `${this._fwActs(st, B)}<div class="btns two"><button class="cnb" data-a="fwcn">주포</button><button data-a="fwps" class="psb">정지</button><button data-a="fwsp" class="spb">${bd.sp}배속</button></div>` : `<button class="go big" data-a="fwgo">직접 참전</button><button class="go cmd" data-a="fwcmd">지휘만</button>`}</div></div>${bd.quit ? `<div class="fwov"><div class="fwbox"><h3>철수</h3><p>지금 물러나면 이 전투는 없던 일이 됩니다.</p><div class="btns"><button data-a="fwbdno">계속</button><button class="pri" data-a="fwbdyes">철수</button></div></div></div>` : ""}</div>`;
  },
  // 영웅 소개: 얼굴 · 능력치 막대 · 지휘 효과 · 고유 기술
  _fwHero(h, sd) {
    const c = Object.entries(h.cmd).map(([k, v]) => `${{ g: "화력", d: "방어", v: "속도" }[k]} +${Math.round(v * 100)}%`).join(" · ");
    return `<div class="hrc${sd ? " e" : ""}"><i style="${FH.faceCss(h)}"></i><div><h5>${h.n}<small>${sd ? "적" : "아군"} · ${h.fl}</small></h5>${FH.HSTAT.map(([k, n]) => `<p class="hs"><span>${n}</span><u><b style="width:${h[k] * 10}%"></b></u><em>${h[k]}</em></p>`).join("")}</div></div><p><b>지휘</b> ${c}</p><p><b>${h.sk.n}</b> ${h.sk.tip}</p>`;
  },
  _fwBLab(f) { return `<div class="blab${f.side ? " e" : ""}" data-f="${f.id}"><b>${esc(f.name)}</b><em></em><span class="cb"><u></u></span></div>`; },
  // 전대의 처지 한마디: 좋은 일은 good
  _fwTac(B, f) { if (!B.cmd) return null; const P = B.fp; if (P && (P.t === f.id || P.f === f.id)) return [`${P.t === f.id ? "노려짐" : FW.PLANS[P.k].n} ${Math.max(0, Math.ceil((P.at - B.t) / SPD))}`, 0]; if (B.t < (f.brk || 0)) return ["무너짐", f.side ? 1 : 0]; if (!f.side && f.ft > 0.75 && f.od !== "rst") return ["지침", 0]; if (f.od && !f.mv && !f.exp) return [FW.ODR[f.od].n, 2]; const e = f.exp && !(B.fm[f.side].form === "str" && f.exp < 2); return B.t < (f.chg || 0) ? ["돌격", 1] : f.exp === 2 ? ["후방 노출", 0] : e ? ["측면 노출", 0] : f.iso ? ["고립", 0] : f.mv ? ["이동", 2] : f.pal > 1 ? ["협력", 1] : null; },
  // 글자 갱신 (0.25초마다)
  _fwBoardDom() {
    const u = this._fw, bd = u.bd, el = this.root.querySelector(".fwbd"); if (!bd || !el) return; const B = bd.B, me = B.fm[0], E = B.fm[1], q = (s) => el.querySelector(s), foeF = B.spec.foe || {}, mine = me.sig ? "sig" : me.form, re = B.t < me.re;
    q(".foe").innerHTML = `<i>적</i> <b>${esc(foeF.n || "주둔 함대")}</b> ${FF.FORM[E.form].ic} ${FF.FORM[E.form].n} · ${FF.drillN(E.q)}`;
    const pw = bd.live ? [FW.power(B, 0), FW.power(B, 1)] : FW.forecast(B); q(".pw u").style.width = `${Math.round(pw[0] / Math.max(1, pw[0] + pw[1]) * 100)}%`;
    el.querySelectorAll(".fms:not(.ods) .fm").forEach((b) => { const k = b.dataset.v, base = FF.BASEFORM(k, me.F), g = FF.edgeOf(base, E.form); b.classList.toggle("on", k === mine); b.classList.toggle("up", g > 0); b.classList.toggle("dn", g < 0); b.disabled = !!(bd.live && re); b.querySelector("small").textContent = k === mine && re ? "바꾸는 중" : `${k === "sig" ? "함대 고유" : FF.FORM[k].ty}${g > 0 ? " · 유리" : g < 0 ? " · 불리" : ""}`; });
    const f = B.F[bd.sel], sg = (v) => `<b class="${v >= 0 ? "p" : "m"}">${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v * 100))}%</b>`, si = q(".sinf");
    const T = (c) => { const t = c >= 0 ? FW.terrHex(B, c) : null, L = t ? [["화력", t.g], ["방어", t.d], ["속도", t.v]].filter((q) => q[1]).map(([n, v]) => `<span>${n}</span>${sg(v)}`).join("") + (t.h > 0 ? "<em>배가 고쳐진다</em>" : t.h < 0 ? "<em class=\"m\">배가 녹는다</em>" : "") : ""; return `<h6>${t ? t.n : "트인 하늘"}</h6>${L ? `<div>${L}</div>` : ""}`; };
    if (f && FW.fleetAlive(B, f)) { const x = FW.fleetFx(B, f), k = this._fwTac(B, f), fc = FF.FACE[B.fm[f.side].form], tac = k && { "돌격": "10초 동안 화력 +35%", "후방 노출": `뒤에서 맞는 피해 +${Math.round(fc[2] * 100 - 100)}%`, "측면 노출": `옆에서 맞는 피해 +${Math.round(fc[1] * 100 - 100)}%`, "고립": "가까운 아군이 없어 피해 +15%", "이동": "이동 중 화력 −15% · 피해 +10%", "협력": "곁의 아군 덕에 피해 −12%", "무너짐": "화력 −30% · 피해 +45%" }[k[0]]; si.innerHTML = `${f.hero ? this._fwHero(FH.heroById(f.hero), f.side) : `<h5>${esc(f.name)}</h5>`}<h5><small style="margin:0">${FF.ROWN[f.row || 0]}</small></h5><div><span>화력</span>${sg(x.g)}<span>방어</span>${sg(x.d)}</div>${T(f.cell)}${tac ? `<p>${tac}</p>` : f.side ? "" : `<p>옮길 구역을 누르세요. 초록이 좋은 자리입니다.</p>`}`; }
    else if (bd.hero && performance.now() < bd.heroT) si.innerHTML = this._fwHero(FH.heroById(bd.hero), bd.heroSd);
    else if (bd.hx >= 0) si.innerHTML = T(bd.hx); else si.innerHTML = bd.live ? `<p>전대는 스스로 싸웁니다. 누르고 구역을 누르면 그리로 갑니다. 적함을 누르면 포화를 모읍니다.</p><p>한 손가락으로 돌리고, 두 손가락으로 당기거나 옮깁니다.</p>` : `<p>${me.sig ? me.sig.tip : FF.FORM[me.form].tip}</p>`;
    const od = q(".ods"), cm = bd.live && f && !f.side && FW.fleetAlive(B, f) ? f : null; if (od) { od.hidden = !cm; q(".fms:not(.ods)").hidden = !!cm; if (cm) od.querySelectorAll(".fm").forEach((b) => b.classList.toggle("on", b.dataset.v === cm.od)); }
    if (cm && !cm.hero) si.innerHTML = `<h5>${esc(cm.name)}</h5><div class="tir"><span>피로</span><u><b style="width:${Math.round((cm.ft || 0) * 100)}%"></b></u></div>${B.fp && B.fp.t === cm.id ? `<p class="m">${FW.PLANS[B.fp.k].tip}</p>` : `<p>${cm.od ? FW.ODR[cm.od].tip : "명령을 고르고 갈 곳이나 적을 누르세요."}</p>`}`;
    else if (B.fp && !f && bd.live) { const P = FW.PLANS[B.fp.k]; si.innerHTML = `<h5 class="m">적 ${P.n} ${Math.max(0, Math.ceil((B.fp.at - B.t) / SPD))}</h5><p>${esc(B.F[B.fp.f].name)} → ${esc(B.F[B.fp.t].name)}</p><p>${P.tip}</p>`; }
    if (bd.live) {
      q(".psb").textContent = bd.ps ? "계속" : "정지"; q(".psb").classList.toggle("on", !!bd.ps);
      const P = B.pl && B.pl[B.ph.i], o = q(".obj"); if (P && o) { const nm = P.op || FW.PHT[P.k][0], n = P.n > 1 ? ` ${Math.floor(Math.min(P.n, P.v || 0))}/${P.n}` : ""; o.innerHTML = `<b>${esc(nm)}</b>${n}${P.tl ? ` · ${Math.max(0, Math.ceil(P.tl - (B.t - P.t0)))}초` : ""}`; }
      q(".bt").textContent = clock(B.dur - B.t); const c = B.cn, cb = q(".cnb"), ok = FW.cannonReady(B); cb.disabled = !ok; cb.classList.toggle("on", !!bd.aim && ok); cb.textContent = !c || c.st === "charge" ? "충전 중" : c.st === "fire" ? "발사" : c.lock ? "주포 막힘" : c.cd > 0 ? `주포 ${Math.ceil(c.cd)}` : `주포 ×${c.cred}`; q(".spb").textContent = `${bd.sp}배속`; this._fwActDom(FW.load(), B);
    }
    { const b = q(".vrs"); if (b) b.hidden = !this._bv.moved(); }
    const box = q(".fwholo.brd"); for (const F of B.F) { let L = box.querySelector(`.blab[data-f="${F.id}"]`); if (!L) { box.insertAdjacentHTML("beforeend", this._fwBLab(F)); L = box.lastElementChild; this._bLab = null; } L.querySelector("u").style.width = `${Math.round(FW.fleetHp(B, F) * 100)}%`; L.classList.toggle("sel", F.id === bd.sel); const k = this._fwTac(B, F), em = L.querySelector("em"), tx = k ? k[0] : ""; if (em.textContent !== tx) em.textContent = tx; em.className = k ? ["m", "p", ""][k[1]] : ""; }
  },
  _fwBoardFrame(dt, el) {
    const u = this._fw, bd = u.bd, B = bd.B, st = FW.load(), O = st && st.orb; if (!O) return false;
    if (bd.live && !bd.quit) { B.rt = bd.sp * SPD;
      if (!B.over && !bd.ps) { bd.acc += dt * bd.sp * SPD; const t0 = performance.now(); while (bd.acc >= 1 / 30 && !B.over) { FW.step(B, 1 / 30); bd.acc -= 1 / 30; if (performance.now() - t0 > 14) { bd.acc = Math.min(bd.acc, 1 / 30); break; } } this._bv.ex = Math.min(1 / 30, bd.acc); this._bv.rate = bd.sp * SPD; B.live = 1; FW.syncLive(O, bd.zi, B); FW.orbitStep(O, dt * bd.sp * SPD, bd.zi); O.ev.length = 0; }
      for (const e of B.pev) { if (e.t === "com") this._fwComm(e); else if (e.t === "hero") { bd.hero = e.id; bd.heroSd = e.sd; bd.heroT = performance.now() + 9000; this._fwSay(e.txt); } else if (e.t === "note" || e.t === "alert" || e.t === "arrive") this._fwSay(e.txt); else if (e.t === "ph") this._fwSay(e.op); else if (e.t === "cn" && e.st === "fire") this.game.sound.play("bigkill", 0.5); } B.pev.length = 0;
      if (B.over || O.over) { if (!bd.endT) { this._fwSay(B.over ? (B.over.win ? "구역 확보" : "작전 실패") : "전황이 끝났다"); this.game.sound.play(B.over && B.over.win ? "win" : "fail"); } if ((bd.endT += dt) > 3) { u.bd = null; this.fwZoneDone({ res: B.over ? (B.over.win ? "win" : "lose") : "abort", zi: bd.zi, B, deaths: 1, ratio: Math.max(0.2, Math.min(1, FW.ratio_(B, 0))) }); return true; } }
      if ((u.saveT += dt) > 20) { u.saveT = 0; FW.store(st); }
    }
    if (!el.isConnected) return true; const r = gameRect(el), P = B.pl && B.pl[B.ph.i], my = bd.sel >= 0 && B.F[bd.sel] && !B.F[bd.sel].side ? B.F[bd.sel] : null;
if (my && (bd.fitT = (bd.fitF === my.id && bd.fitB === B ? bd.fitT : 0) - dt) <= 0) { bd.fitT = 0.6; bd.fitF = my.id; bd.fitB = B; bd.fit = FF.HX.map((_, i) => FW.hexFit(B, my, i)); }
    this._bv.update(dt, { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, innerWidth, innerHeight, { sel: bd.sel, fit: my ? bd.fit : null, max: bd.live ? FF.HEXN : FF.HOMEN, hx: bd.hx, tag: P && P.ref && B.ref[P.ref] !== undefined ? B.ref[P.ref] : bd.live && P && (P.k === "gen" || P.k === "eng") && B.tg ? B.tg.id : -1 });
    if ((bd.domT = (bd.domT || 0) - dt) <= 0) { bd.domT = 0.25; this._fwBoardDom(); }
    const o = { x: 0, y: 0, on: false }, L = this._bLab || (this._bLab = [...el.querySelectorAll(".blab")]), rc = [];
    for (const e of L) { const f = B.F[+e.dataset.f]; if (!f || !FW.fleetAlive(B, f)) { e.style.transform = "translate(-999px,0)"; continue; } this._bv.at(f, o); if (o.x < r.left - 20 || o.x > r.right + 20 || o.y < r.top - 10 || o.y > r.bottom + 30) o.on = false; if (!o.on) { e.style.transform = "translate(-999px,0)"; continue; } const w = e.offsetWidth || 60, h = e.offsetHeight || 20; rc.push({ e, x: Math.max(w / 2 + 2, Math.min(r.width - w / 2 - 2, o.x - r.left)), y: Math.max(h + 2, Math.min(r.height - 2, o.y - r.top)), w, h }); }
    rc.sort((a, b) => a.y - b.y); for (let i = 1; i < rc.length; i++) for (let j = 0; j < i; j++) { const A = rc[j], C = rc[i]; if (Math.abs(A.x - C.x) < (A.w + C.w) / 2 && C.y - C.h < A.y && C.y > A.y - A.h) C.y = Math.min(r.height - 2, A.y + C.h + 1); }
    for (const q of rc) q.e.style.transform = `translate(${Math.round(q.x)}px,${Math.round(q.y)}px) translate(-50%,-100%)`;
    this.game.draw(this._bv.scene, this._bv.camera, mapBloom(this.game.q), 1); return true;
  },
  _fwBrdInput() {
    if (this._fwBIn) return; this._fwBIn = true; const pts = new Map(); let moved = 0, pinch = 0, ang = 0, cx = 0, cy = 0;
    // 당겨 볼 때 가운데로 둘 곳: 고른 전대, 없으면 맞붙은 전대들
    const at = () => { if (this.screen === "fwmap") return this._wv && this._wv.meP(); const bd = this._fw && this._fw.bd, B = bd && bd.B; if (!B) return null; const f = B.F[bd.sel]; if (f && FW.fleetAlive(B, f)) return FW.fleetLead(B, f); let x = 0, z = 0, n = 0; for (const f of B.F) { const L = FW.fleetAlive(B, f) && FW.fleetLead(B, f); if (L && (f.eng || !bd.live && !f.side)) { x += L.x; z += L.z; n++; } } if (!n) return { x: 0, z: 0 }; x /= n; z /= n; let b = { x, z }, q = 1e12; for (const f of B.F) { const L = FW.fleetAlive(B, f) && FW.fleetLead(B, f); if (!L || f.side || bd_(f)) continue; const d = (L.x - x) ** 2 + (L.z - z) ** 2; if (d < q) { q = d; b = { x: L.x, z: L.z }; } } return b; }, bd_ = (f) => this._fw.bd.live && !f.eng;
    const on = () => this.screen === "fwmap" ? this.root.querySelector(".fwholo.brd") : this.screen === "setup" && this.sel.mode === "fleetwar" && this._fw && (this._fw.bd && this.root.querySelector(".fwholo.brd") || this.root.querySelector(".fwholo.flv")), view = () => (this.root.querySelector(".fwholo.flv") ? this._fv : this.screen === "fwmap" ? this._wv : this._bv);
    this.root.addEventListener("pointerdown", (e) => { if (!on() || !e.target.closest(".fwholo.brd,.fwholo.flv") || e.target.closest("button, .fwbox, .fwov")) return; pts.set(e.pointerId, gamePt(e)); if (pts.size === 1) moved = 0; pinch = 0; });
    addEventListener("pointermove", (e) => { const p = pts.get(e.pointerId); if (!p || !view()) return; const q = gamePt(e), dx = q.x - p.x, dy = q.y - p.y; moved += Math.abs(dx) + Math.abs(dy); p.x = q.x; p.y = q.y; if (pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), A = Math.atan2(b.y - a.y, b.x - a.x), X = (a.x + b.x) / 2, Y = (a.y + b.y) / 2; if (pinch) { const V = view(); V.zoomBy(pinch / Math.max(1, d), at()); let t = A - ang; t -= Math.round(t / (2 * Math.PI)) * 2 * Math.PI; V.turn(t); V.pan(X - cx, Y - cy); } pinch = d; ang = A; cx = X; cy = Y; moved = 99; } else if (moved > 10) { if (e.buttons & 2) view().pan(dx, dy); else view().drag(dx, dy); } });
    this.root.addEventListener("contextmenu", (e) => { if (on() && e.target.closest(".fwholo")) e.preventDefault(); });
    const up = (e) => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); pinch = 0; if (!pts.size && moved <= 10 && e.type === "pointerup" && on() && this.screen !== "fwmap" && this._fw.bd) { const p = gamePt(e); this._fwTap(p.x, p.y); } };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    this.root.addEventListener("wheel", (e) => { if (on() && e.target.closest(".fwholo.brd,.fwholo.flv")) { e.preventDefault(); view().zoomBy(e.deltaY > 0 ? 1.1 : 0.9, at()); } }, { passive: false });
  },
  // 판을 눌렀다: 우리 전대 고르기 → 구역 누르면 옮기기 (우리 전대가 있던 구역이면 자리를 맞바꾼다) · 적함은 정보 / 집중 표적 · 빈 구역은 지형 정보
  _fwTap(x, y) {
    const bd = this._fw.bd, B = bd.B, h = this._bv.pick(x, y), aim = bd.aim && FW.cannonReady(B), cur = B.F[bd.sel], my = cur && !cur.side && FW.fleetAlive(B, cur) ? cur : null, S = this.game.sound; if (B.over) return;
    if (aim) { bd.aim = 0; const q = h.f && h.f.side ? h.s : h.c >= 0 ? FF.HX[h.c] : null; if (q && FW.cannonAt(B, q.x, q.z)) { S.play("confirm"); this._fwSay("주포 충전"); } this._fwBoardDom(); return; } bd.aim = 0;
    const at = h.c >= 0 ? B.F.find((q) => !q.side && q.cell === h.c && FW.fleetAlive(B, q)) : null; bd.hx = -1;
    if (h.f && h.f.side && bd.live && my) { FW.aimAt(B, my, h.f.id); this._fwSay(`${my.name} → 적 ${h.f.name} ${FW.ODR[my.od].n}`); bd.sel = -1; S.play("confirm"); }
    else if (h.f && h.f.side) { if (bd.live) { const on = FW.setFocus(B, h.s.id) >= 0; this._fwSay(on ? `${FW.CL[h.s.k].name}에 포화 집중` : "집중 해제"); bd.sel = -1; } else bd.sel = h.f.id; S.play("click"); }
    else if (h.f && h.f !== my) { bd.sel = h.f.id; S.play("click"); }
    else if (my && h.c >= 0 && h.c !== my.cell && (bd.live || h.c < FF.HOMEN)) { this._fwMove(my, h.c); S.play("confirm"); }
    else if (h.f || my && h.c === my.cell) bd.sel = -1; else if (at) { bd.sel = at.id; S.play("click"); } else { bd.sel = -1; bd.hx = h.c; }
    this._fwBoardDom();
  },
  _fwMove(f, c) {
    const bd = this._fw.bd, B = bd.B, ot = B.F.find((q) => q !== f && !q.side && q.cell === c && FW.fleetAlive(B, q));
    if (bd.live) { const c0 = f.cell; if (f.od && f.od !== "def") FW.odr(B, f, f.od); FW.setCell(B, f, c, false); f.man = B.t + FW.hexEta(B, f, c) + 40; if (ot) ot.man = f.man; if (ot && c0 !== undefined) FW.setCell(B, ot, c0, false); const T = FW.terrHex(B, c); this._fwSay(`${f.name} → ${T ? T.n : "트인 하늘"} · ${Math.max(1, Math.round(FW.hexEta(B, f, c) / (bd.sp * SPD)))}초`); bd.sel = -1; return; }
    const st = FW.load(), D = st.dep = FF.depOf(st.dep), i = f.dep ? 5 : f.id, j = D.cells.indexOf(c), c0 = D.cells[i]; D.cells[i] = c; if (j >= 0) D.cells[j] = c0; FW.store(st); this._fwPrev(st);
  },
  a_fwform(k) {
    const bd = this._fw.bd, st = FW.load(); if (!bd || !st) return; const B = bd.B; if (bd.live) { if (B.t >= B.fm[0].re) FW.reform(B, 0, k); } else { st.dep = { h: 2, form: k, cells: (FF.CELLS[k] || FF.CELLS[FF.BASEFORM(k, FF.fleetById(st.orb.flt))]).slice() }; bd.sel = -1; FW.store(st); this._fwPrev(st); }
    this.game.sound.play("click"); this._fwBoardDom();
  },
  a_fwcn() { const bd = this._fw.bd, B = bd && bd.B; if (!B || !FW.cannonReady(B)) return; bd.aim = bd.aim ? 0 : 1; bd.sel = -1; if (bd.aim) this._fwSay("주포를 떨어뜨릴 곳을 누르세요"); this.game.sound.play("click"); this._fwBoardDom(); },
  a_fwvr() { (this.screen === "fwmap" ? this._wv : this._bv).home(); this.game.sound.play("click"); },
  a_fwps() { const bd = this._fw.bd; if (!bd || !bd.live) return; bd.ps = bd.ps ? 0 : 1; this.game.sound.play("click"); this._fwBoardDom(); },
  a_fwodr(k) { const bd = this._fw.bd, B = bd && bd.B, f = B && B.F[bd.sel]; if (!f || f.side || !bd.live) return; const o = FW.odr(B, f, k); this._fwSay(o ? `${f.name} · ${FW.ODR[o].n}` : `${f.name} · 명령 거둠`); this.game.sound.play("confirm"); this._fwBoardDom(); },
  a_fwsp() { const bd = this._fw.bd; if (bd) { bd.sp = bd.sp === 1 ? 2 : bd.sp === 2 ? 3 : 1; this._fwBoardDom(); } },
  a_fwcmd() { const st = FW.load(), u = this._fw, bd = u.bd; if (!bd) return; st.orb.in = bd.zi; st.orb.last = bd.B.fm[0].form; FW.store(st); const B = (bd.B = FW.makeBattle({ ...FW.zoneSpec(st, bd.zi), foe: bd.B.spec.foe, cmd: 1 })); B.wantEv = true; B.auto = 1; bd.live = 1; bd.sel = -1; bd.hx = -1; bd.acc = 0; this._bv.set(B); this.game.sound.play("confirm"); this.redraw(); },
  a_fwbdx() { const u = this._fw, bd = u.bd; if (!bd) return; if (bd.live && !bd.B.over) bd.quit = 1; else if (!bd.live) { u.bd = null; this._zKey = ""; } this.redraw(); },
  a_fwbdno() { this._fw.bd.quit = 0; this.redraw(); },
  a_fwbdyes() { const u = this._fw, bd = u.bd; u.bd = null; this.fwZoneDone({ res: "abort", zi: bd.zi }); },

  // ── 전투 포인트: 셋 가운데 하나에 쓴다 (궤도 화면 · 전투 중 전장 지도) ──
  _fwUpg(st) {
    if (!st) return ""; const f = FW.fleetOf(st);
    return `<div class="upg"><div class="uph"><span>전투 포인트</span><b>${Math.floor(f.bp)}</b></div>${Object.entries(FW.UPG).map(([k, c]) => { const why = FW.canUp(st, k), v = f.lv[k]; return `<button class="up" data-a="fwbuy" data-v="${k}" ${why ? "disabled" : ""}><b>${c.n}</b><span>${c.d}</span><em>${why === "최대" ? "최대" : FW.upCost(st, k)}</em><u class="b20"><s style="width:calc((100% - 22px) * ${v / c.max})"></s><i>${v}</i></u></button>`; }).join("")}</div>`;
  },
  // 함선 구매: 고른 거점에 바로 배치한다
  _fwShop(st, i) { return `<div class="upg shp"><div class="uph"><span>${st.orb.Z[i].own === 1 ? `${i + 1}번에 배치 · ${FW.shipsAt(st.orb, i)}/${FW.SHMAX}` : "함선은 우리 거점에"}</span><b>${Math.floor(FW.fleetOf(st).bp)}</b><button class="fup" data-a="fwupgo">함대 강화</button></div>${Object.entries(FW.SHOP).map(([k, c]) => `<button class="up" data-a="fwship" data-v="${k}" ${FW.shopWhy(st, i, k) ? "disabled" : ""}><b>${c.n}</b><span>${c.d}</span><em>${c.c}</em></button>`).join("")}</div>`; },
  a_fwship(k) { const st = FW.load(); if (!st || !st.orb || !FW.buyShip(st, this._fw.sel, k)) return; FW.store(st); this.game.sound.play("upgrade"); this._fwOrbDom(true); },
  // 전투 중 지원 단추: 지휘 화면과 전장 지도에서 쓴다
  _fwActs(st, B, hd = true) { return `<div class="actg">${hd ? `<div class="uph"><span>전투 포인트</span><b></b></div>` : ""}${Object.entries(FW.ACT).filter(([k]) => k !== "join" || B.cmd).map(([k, c]) => `<button data-a="fwact" data-v="${k}"><b>${c.n}</b><em>${FW.canAct(st, k, B).replace("포인트 부족", "") || FW.actCost(B, k)}</em></button>`).join("")}</div>`; },
  _fwActDom(st, B) {
    const el = this.root.querySelector(".actg"); if (!el || !st) return; if (B.bp > 0) { FW.fleetOf(st).bp += B.bp; B.bp = 0; FW.store(st); }
    { const h = el.querySelector(".uph b"); if (h) h.textContent = Math.floor(FW.fleetOf(st).bp); } el.querySelectorAll("button").forEach((b) => { const k = b.dataset.v, w = FW.canAct(st, k, B); b.disabled = !!w; b.title = FW.ACT[k].d; b.querySelector("em").textContent = w && w !== "포인트 부족" ? w : FW.actCost(B, k); });
  },
  a_fwact(k) {
    const s = this.game.session, m = this.screen === "fwmap" && s && s.mode, bd = this._fw && this._fw.bd, B = m ? m.B : bd && bd.live ? bd.B : null, st = m ? m.st : FW.load(); if (!B || !st || !st.orb) return;
    this._fwActDom(st, B); if (!FW.useAct(st, k, B)) return; FW.store(st); this.game.sound.play("upgrade");
    if (k === "join") return this._fwJoin(st, bd); this._fwActDom(st, B); const c = this.root.querySelector(".upg .uph b"); if (c) c.textContent = Math.floor(FW.fleetOf(st).bp);
  },
  _fwJoin(st, bd) {
    const O = st.orb, d = FW.zonesOf(O.p)[bd.zi]; this._fw.bd = null; bd.B.pev.length = 0; bd.B.ev.length = 0;
    this.game.startSession({ mode: "fleetwar", map: fwMapId(O.p, d.k, bd.zi), difficulty: st.diff, title: d.name, fw: { p: O.p, zi: bd.zi, spec: bd.B.spec, B: bd.B } });
  },
  a_fwbuy(k) {
    const s = this.game.session, m = this.screen === "fwmap" && s && s.mode, st = m ? m.st : FW.load(); if (!st || !st.orb) return;
    if (!FW.buyUp(st, k, m ? m.B : null)) return; FW.store(st); this.game.sound.play("upgrade"); this._zKey = "";
    const el = this.root.querySelector(".upg"); if (el) el.outerHTML = this._fwUpg(st); if (m) this._fwActDom(st, m.B);
  },
  _fwReport(r) {
    const D = FW.PLANETS[r.p];
    const title = r.over === "win" ? "태양계 정복" : r.took ? `${D.name} 점령` : r.over === "lose" ? "지휘력 소진 — 패배" : `${D.name} 패배`;
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    const epi = r.took && r.epi ? `<div class="hp epi in"><i>작전 종료 · ${D.name}</i><b>${esc(r.epi)}</b></div>` : "";
    return `<div class="fwov"><div class="fwbox"><h3 style="color:${r.win ? "#7fe6ff" : "#ff9a8a"}">${title}</h3>${epi}
      ${kv("결과", WHY[r.why] || "")}${kv("경과", clock(r.t))}${kv("구역 승 · 패", `<i style="color:#4fe0ff">${r.zw}</i> · <i style="color:#ff6a50">${r.zl}</i>`)}
      ${kv("포인트", `<i style="color:#ffd24a">+${r.pts}P</i>`)}${!r.win && !r.over ? kv("지휘력", `${"♥".repeat(Math.max(0, r.lives))}`) : ""}
      <div class="btns"><button class="pri" data-a="fwok">${r.over === "lose" ? "확인" : "성계도로"}</button></div></div></div>`;
  },
  _fwPartPick(u) {
    const L = partsLeft(), pk = u.pick;
    if (!L.length) return `<div class="fwov"><div class="fwbox"><h3>태양계 정복</h3><p>모든 파츠를 이미 갖고 있습니다.</p><div class="btns"><button class="pri" data-a="fwpartgo">+2000P 받기</button></div></div></div>`;
    return `<div class="fwov"><div class="fwbox"><h3 style="color:#7fe6ff">태양계 정복 — 파츠 선택</h3><div class="pk">${L.map((q) => `<button data-a="fwpart" data-v="${q.slot}:${q.v}" class="${pk === q.slot + ":" + q.v ? "on" : ""}"><b>${esc(q.name)}</b><span>${q.sn} · ${esc(q.tag)}</span></button>`).join("")}</div>
      <div class="btns"><button class="pri" data-a="fwpartgo" ${pk ? "" : "disabled"}>받기</button></div></div></div>`;
  },

  // 프레임: 성계도 홀로그램 또는 궤도 장면을 그린다 (main.js 가 부른다)
  fwFrame(dt) {
    if (this.screen !== "setup" || this.sel.mode !== "fleetwar") return false;
    dt = Math.min(0.05, dt);
    const flv = this.root.querySelector(".fwholo.flv"); if (flv && this._fv) { const r = gameRect(flv); this._fv.update(dt, { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, innerWidth, innerHeight); this.game.draw(this._fv.scene, this._fv.camera, mapBloom(this.game.q), 1); return true; }
    const brd = this.root.querySelector(".fwholo.brd"); if (brd && this._fw.bd && this._bv) return this._fwBoardFrame(dt, brd);
    const orb = this.root.querySelector(".fwholo.orb");
    if (orb && this._ov) {
      const st = FW.load(), O = st && st.orb, u = this._fw; if (!O) return false;
      if (!u.report && !u.confirmLeave && O.flt) { FW.orbitStep(O, dt); this._fwOrbEvents(st, O, u); if ((u.saveT += dt) > 6) { u.saveT = 0; FW.store(st); } }
      if (!orb.isConnected) return true;
      const r = gameRect(orb);
      this._ov.update(dt, { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, innerWidth, innerHeight);
      const o = { x: 0, y: 0, on: false };
      const labs = this._zLab || (this._zLab = [...orb.querySelectorAll(".zlab")]), rc = [];
      labs.forEach((L, i) => {   // 표지 위에 라벨: 화면 밖으로 잘리지 않게 안쪽으로 밀고, 서로 겹치면 위아래로 벌린다
        this._ov.project(i, o); const w = L.offsetWidth || 90, h = L.offsetHeight || 40;
        let x = o.x - r.left, y = o.y - r.top;
        x = Math.max(w / 2 + 2, Math.min(r.width - w / 2 - 2, x)); y = Math.max(h + 2, Math.min(r.height - 2, y));
        rc[i] = { x, y, w, h, on: o.on };
      });
      const ord = rc.map((_, i) => i).sort((a, b) => rc[a].y - rc[b].y);
      for (let n = 1; n < ord.length; n++) { const B = rc[ord[n]]; for (let m = 0; m < n; m++) { const A = rc[ord[m]]; if (Math.abs(A.x - B.x) < (A.w + B.w) / 2 && B.y - B.h < A.y && B.y > A.y - A.h) B.y = Math.min(r.height - 2, A.y + B.h + 2); } }
      labs.forEach((L, i) => { const q = rc[i]; L.style.transform = q.on ? `translate(${Math.round(q.x)}px,${Math.round(q.y)}px) translate(-50%,-100%)` : "translate(-999px,0)"; });
      if ((u.domT -= dt) <= 0) { u.domT = 0.4; this._fwOrbDom(); }
      this.game.draw(this._ov.scene, this._ov.camera, mapBloom(this.game.q), 1);
      return true;
    }
    const el = this.root.querySelector(".fwholo.map"); if (!el) return false;
    const u = this._fw, r = gameRect(el), rect = { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, o = {};
    const H = this._holo; if (!H) return false;
    H.frame(dt, rect, innerWidth, innerHeight);
    if (!el.isConnected) return true;
    const labs = this._fwLab || (this._fwLab = [...el.querySelectorAll(".fwlab")]);
    for (const L of labs) { const i = +L.dataset.p; H.screen(i, o); L.style.transform = `translate(${Math.round(o.x - r.left)}px,${Math.round(o.y - r.top - o.r * (i === 5 ? 1.5 : 1.15) - 4)}px) translate(-50%,-100%)`; }
    if (u && u.appr >= 0) { const f = this.root.querySelector(".fwfade"); if (f) f.classList.toggle("on", H.appK > 0.84); }
    this.game.draw(H.scene, H.camera, HOLO_BLOOM, 1);
    return true;
  },
  // 전황 사건: 구역 소유가 바뀌면 한 줄. 끝났으면 정산
  _fwOrbEvents(st, O, u) {
    if (O.ev.length) {
      const Zd = FW.zonesOf(O.p);
      for (const e of O.ev) if (e.t === "own" && e.own !== 0 && e.from !== e.own) this._fwSay(`${Zd[e.i].name} — ${e.own === 1 ? "아군이 장악" : "적이 점령"}`);
      O.ev.length = 0;
    }
    if (O.over && !u.report) this._fwOrbEnd(st);
  },
  _fwOrbEnd(st, forced) {
    const u = this._fw, rep = FW.finishOrbit(st, forced); if (!rep) return;
    const K = GP.FW_PTS_K[st.diff] || 1;
    rep.pts = Math.round(GP.FW_ROUND_PTS[rep.win ? 1 : 0] * K * (1 + 0.2 * rep.p)) + (rep.took ? Math.round(GP.FW_PLANET_PTS * K * (1 + 0.25 * rep.p)) : 0) + Math.round(rep.zw * 70 * K * (1 + 0.15 * rep.p));
    FW.store(st); GP.addPoints(rep.pts, rep.took ? `${FW.PLANETS[rep.p].name} 점령` : "함대전 참전");
    u.report = rep; u.confirmLeave = false; this.redraw();
  },

  // 입력: 성계도(끌어서 돌리기 · 확대 · 행성 선택)
  _fwInput() {
    if (this._fwIn) return; this._fwIn = true;
    const pts = new Map(); let moved = 0, pinch = 0;
    const on = () => this.screen === "setup" && this.sel.mode === "fleetwar" && this.root.querySelector(".fwholo.map");
    const inHolo = (e) => on() && e.target.closest && e.target.closest(".fwholo") && !e.target.closest("button, .fwbox");
    this.root.addEventListener("pointerdown", (e) => {
      if (on() && this._fw.appr >= 0) { this._holo.skipApproach(); return; }
      if (!inHolo(e) || e.button === 1) return;
      pts.set(e.pointerId, gamePt(e)); if (pts.size === 1) { moved = 0; const V = this._holo; if (V) V.vy = V.vp = 0; } pinch = 0;
    });
    addEventListener("pointermove", (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const q = gamePt(e), dx = q.x - p.x, dy = q.y - p.y; p.x = q.x; p.y = q.y;
      const V = this._holo; if (!V) return;
      if (pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch && Math.abs(d - pinch) > 0.5) V.zoomBy(pinch / Math.max(1, d)); pinch = d; moved = 99; }
      else { moved += Math.abs(dx) + Math.abs(dy); if (moved > 10) V.drag(dx, dy); }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId); pinch = 0;
      if (!pts.size && moved > 10 && e.type === "pointerup") { const V = this._holo; if (V && V.release) V.release(); }
      if (!pts.size && moved <= 10 && e.type === "pointerup" && on()) { const i = this._holo.pick(gamePt(e).x, gamePt(e).y); if (i >= 0) { this.game.sound.play("click"); this.a_fwp(i); } }
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    this.root.addEventListener("wheel", (e) => { if (inHolo(e)) { e.preventDefault(); this._holo.zoomBy(e.deltaY > 0 ? 1.1 : 0.91); } }, { passive: false });
    this.root.addEventListener("contextmenu", (e) => { if (inHolo(e)) e.preventDefault(); });
  },
  // 입력: 궤도 화면(살짝 돌려 보기 · 구역 누르기)
  _fwOrbInput() {
    if (this._fwOIn) return; this._fwOIn = true;
    let down = null, moved = 0;
    const el = () => (this.screen === "setup" && this.sel.mode === "fleetwar" && this.root.querySelector(".fwholo.orb"));
    this.root.addEventListener("pointerdown", (e) => { const h = el(); if (!h || !e.target.closest(".fwholo") || e.target.closest("button, .fwbox")) return; down = { ...gamePt(e), id: e.pointerId }; moved = 0; });
    addEventListener("pointermove", (e) => { if (!down || e.pointerId !== down.id) return; const q = gamePt(e), dx = q.x - down.x; moved += Math.abs(dx) + Math.abs(q.y - down.y); down.x = q.x; down.y = q.y; if (moved > 8 && this._ov) this._ov.drag(-dx); });
    const up = (e) => {
      if (!down || e.pointerId !== down.id) return; const d = down; down = null;
      if (e.type === "pointerup" && moved <= 8 && el() && this._ov) { let i = (this._zLab || []).findIndex((L) => { const b = L.getBoundingClientRect(); return e.clientX >= b.left - 4 && e.clientX <= b.right + 4 && e.clientY >= b.top - 4 && e.clientY <= b.bottom + 4; }); if (i < 0) i = this._ov.pick(gamePt(e).x, gamePt(e).y); if (i >= 0) { this.game.sound.play("click"); this.a_fwzone(i); } }
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
  },
  _fwReset() { const u = this._fw; Object.assign(u, { report: null, confirmNew: false, confirmLeave: false, msg: "", appr: -1, pick: null, sel: -1, pro: 0, pay: null, fleet: 0, bd: null, fup: 0 }); },

  a_fwnew() { this._fw.confirmNew = true; this.redraw(); },
  a_fwnewno() { this._fw.confirmNew = false; this.redraw(); },
  a_fwnewyes() { FW.clear(); this._fwReset(); this.redraw(); },
  // 행성을 고른다: 열린 행성이면 접근 연출 → 궤도 화면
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
      FW.store(s); Object.assign(u, { fadeIn: true, sel: -1, pro: s.orb.flt ? 1 : 0, bd: null });
      this.redraw(); if (s.orb.flt) this._fwPro();
    });
  },
  // 지원 · 차례 넘기기
  a_fwsup() { const st = FW.load(), O = st && st.orb, i = this._fw.sel; if (!O) return; const j = FW.sendSup(O, i); if (j < 0) return; FW.store(st); this.game.sound.play("confirm"); this._fwSay(`${FW.zonesOf(O.p)[j].name} → ${FW.zonesOf(O.p)[i].name} 지원`); this._zKey = ""; this._fwOrbDom(true); },
  a_fwscout() { const st = FW.load(), O = st && st.orb, i = this._fw.sel; if (!O) return; const q = FW.scout(O, i); if (!q) return; FW.store(st); this.game.sound.play(q > 0 ? "confirm" : "fail"); this._fwSay(q > 0 ? `${i + 1}번에 적 ${Math.round(O.Z[i].e)}` : "정찰기가 들켜 돌아왔다"); this._fwOrbDom(true); },
  a_fwmove() { const st = FW.load(), O = st && st.orb, i = this._fw.sel; if (!O || !FW.moveMe(O, i)) return; FW.store(st); this.game.sound.play("confirm"); this._fwOrbDom(true); },
  a_fwskip() { const st = FW.load(), O = st && st.orb; if (!O || O.over) return; FW.endTurn(O); FW.store(st); this.game.sound.play("click"); if (O.over) return this._fwOrbEnd(st); this._zKey = ""; this._fwOrbDom(true); },
  a_fwzone(v) { const u = this._fw; u.sel = v | 0; if (this._ov) this._ov.sel = u.sel; this._zKey = ""; this._fwOrbDom(true); },
  // 궤도에서 나간다: 싸우기 전이면 벌 없음 · 싸운 뒤면 후퇴(패배)
  a_fwleave() { const u = this._fw; u.confirmLeave = true; this.redraw(); },
  a_fwleaveno() { this._fw.confirmLeave = false; this.redraw(); },
  a_fwleaveyes() {
    const st = FW.load(), u = this._fw; if (!st || !st.orb) return;
    u.confirmLeave = false;
    if (st.orb.zw + st.orb.zl === 0) { FW.leave(st); FW.store(st); u.sel = -1; return this.redraw(); }
    this._fwOrbEnd(st, "retreat");
  },
  // ── 전장 지도 (드론 참전 중 레이더를 누르면) ── 전투를 멈추고 전장 전체를 홀로그램으로 본다
  s_fwmap() {
    const s = this.game.session, m = s && s.mode, B = m && m.B; if (!B) return this.s_pause(); this._fwBrdInput(); this.game.hud.clear();
    if (!this._wv) this._wv = new WarView(); this._wv.show(m); this._wLab = null;
    const P = B.pl && B.pl[B.ph.i], pw = [FW.power(B, 0), FW.power(B, 1)], w = Math.round(pw[0] / Math.max(1, pw[0] + pw[1]) * 100), n = (sd) => B.S.filter((x) => !x.dead && !(x.warp > 0) && x.side === sd && FW.isCap(x)).length;
    return `<div class="screen fwscr fwbd fwmp${hdWants() ? " hd" : ""}"><style>${CSS}</style><div class="fwh"><h2>${esc(s.cfg.title || m.title)}<small>전장 지도</small></h2><span class="tg tm"><b>${clock(B.dur - B.t)}</b></span><span class="sp"></span></div>
      <div class="fwb"><div class="fwl"><div class="fwholo brd">${B.F.map((f) => this._fwBLab(f)).join("")}<div class="blab me"><b>나</b></div>${P ? `<div class="blab tgt"><b>${esc(P.op || FW.PHT[P.k][0])}</b></div>` : ""}<button class="vrs" data-a="fwvr" hidden>전체 보기</button></div></div>
      <div class="fwside"><div class="foe"><i>임무</i> <b>${P ? esc(P.op || FW.PHT[P.k][0]) : "적 함대 격파"}</b></div><span class="zfb pw"><u style="width:${w}%"></u></span><div class="mpn"><b>아군 ${n(0)}척</b><b class="e">적 ${n(1)}척</b></div>
      <div class="mpl">${FW.LANEN.map((t, i) => `<span>${t}${B.fr[i].me ? " · 나" : ""}</span><i><u style="width:${Math.round(50 + B.fr[i].v * 47)}%"></u></i>`).join("")}</div><div class="sinf"></div>${m.st && !m.over ? this._fwUpg(m.st) + this._fwActs(m.st, B, false) : ""}
      <button class="go big" data-a="resume">전투로</button><button class="go cmd" data-a="go" data-v="pause">일시정지 메뉴</button></div></div></div>`;
  },
  fwMapFrame(dt) {
    if (this.screen !== "fwmap" || !this._wv) return false; const el = this.root.querySelector(".fwholo.brd"); if (!el) return false; const V = this._wv, B = V.B, r = gameRect(el);
    V.update(dt, { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, innerWidth, innerHeight); const b = el.querySelector(".vrs"); b.hidden = !V.moved();
    const o = { x: 0, y: 0, on: false }, rc = [], L = this._wLab || (this._wLab = [...el.querySelectorAll(".blab")]);
    for (const e of L) {
      const me = e.classList.contains("me"), tg = e.classList.contains("tgt"), f = me || tg ? null : B.F[+e.dataset.f]; if (me) V.scrMe(o); else if (tg) V.scrTg(o); else if (f && FW.fleetAlive(B, f)) { V.at(f, o); if (!e._hp) { e._hp = 1; e.querySelector("u").style.width = `${Math.round(FW.fleetHp(B, f) * 100)}%`; } } else o.on = false;
      if (!o.on || o.x < r.left - 10 || o.x > r.right + 10 || o.y < r.top - 10 || o.y > r.bottom + 20) { e.style.transform = "translate(-999px,0)"; continue; }
      const w = e.offsetWidth || 50, h = e.offsetHeight || 20; rc.push({ e, me, x: Math.max(w / 2 + 2, Math.min(r.width - w / 2 - 2, o.x - r.left)), y: Math.max(h + 2, Math.min(r.height - 2, o.y - r.top)), w, h });
    }
    rc.sort((a, b) => b.me - a.me || a.y - b.y); for (let i = 1; i < rc.length; i++) for (let j = 0; j < i; j++) { const A = rc[j], C = rc[i]; if (Math.abs(A.x - C.x) < (A.w + C.w) / 2 && C.y - C.h < A.y && C.y > A.y - A.h) C.y = Math.min(r.height - 2, A.y + C.h + 1); }
    for (const q of rc) q.e.style.transform = `translate(${Math.round(q.x)}px,${Math.round(q.y)}px) translate(-50%,-100%)`;
    this.game.draw(V.scene, V.camera, mapBloom(this.game.q), 1); return true;
  },
  // 전장 지도 단추 (터치 · 마우스)
  _fwRadarTap() {
    addEventListener("pointerdown", (e) => {
      const g = this.game, s = g.session, h = g.hud; if (g.state !== "play" || !s || s.cfg.mode !== "fleetwar" || s.mode.state !== "run" || !h.L || !s.mode.mapRect || e.target.closest && e.target.closest("button")) return;
      const p = gamePt(e); const r = s.mode.mapRect(h); if (p.x < r.x - 8 || p.x > r.x + r.w + 8 || p.y < r.y - 6 || p.y > r.y + r.h + 6) return; e.preventDefault(); e.stopPropagation(); g.sound.play("click"); g.pause("fwmap");
    }, true);
  },
  // 출격: 고른 구역의 대함대전에 드론으로 참가
  a_fwgo() {
    const st = FW.load(), u = this._fw; if (!st || !st.orb) return;
    const O = st.orb, i = u.sel, why = FW.zoneBlock(O, i); if (why) return this._fwSay(why);
    const spec = FW.zoneSpec(st, i); if (u.bd) { spec.foe = u.bd.B.spec.foe; O.last = u.bd.B.fm[0].form; u.bd = null; }
    O.in = i; FW.store(st);
    const d = FW.zonesOf(O.p)[i];
    this.game.startSession({ mode: "fleetwar", map: fwMapId(O.p, d.k, i), difficulty: st.diff, title: d.name, fw: { p: O.p, zi: i, spec } });
  },
  // 모드가 돌려주는 결과: { res: win | lose | abort, zi, ratio }
  fwZoneDone(rep) {
    const g = this.game; this.sel.mode = "fleetwar"; this._group = null; g.quit(); this.show("setup");
    const st = FW.load(), u = this._fwU(); if (!st || !st.orb) return this.redraw();
    const O = st.orb;
    if (rep && rep.res !== "abort") { FW.zoneResult(O, rep.zi, rep.res, rep.ratio); u.sel = rep.zi; if (rep.B && rep.B.bp) { FW.fleetOf(st).bp += rep.B.bp; rep.B.bp = 0; } u.last = rep.res; } else O.in = -1;
    FW.store(st); u.fadeIn = true; u.pro = 0; this._zKey = "";
    if (O.over) this._fwOrbEnd(st); else this.redraw();
  },
  // 결과 창을 닫는다. 점령했으면 성계도에서 그 행성에 아군 색 고리가 번진다
  a_fwok() { const u = this._fw, r = u.report; u.report = null; u.sel = -1; u.fup = 0; this.redraw(); if (r && r.took && this._holo) this._holo.pulse(r.p); },
  a_fwpart(v) { this._fw.pick = v; this.redraw(); },
  a_fwpartgo() {
    const u = this._fw, st = FW.load(); if (!st || st.over !== "win" || st.part) return;
    const L = partsLeft();
    if (!L.length) GP.addPoints(2000, "태양계 정복");
    else { const q = L.find((x) => x.slot + ":" + x.v === u.pick); if (!q) return; GP.grantPart(0, Math.random, { kind: `part.${q.slot}`, v: q.v }); GP.claimParts(); this._fwSay(`${q.name} 획득`); }
    st.part = 1; FW.store(st); u.pick = null; this.game.sound.play("confirm"); this.redraw();
  },
};

const SPD = 3;   // 지휘 전장의 기본 빠르기 (1배속 = 전투 시간의 3배)
export const FW_META = { name: "함대전", en: "FLEET WAR", c: "#4aa8ff" };

export function installFleetWar(UI) {
  Object.assign(UI.prototype, T);
  const P = UI.prototype, setup = P.s_setup, back = P.a_back, quit = P.a_quit;
  const init = P.show; P.show = function (...a) { if (!this._fwRT) { this._fwRT = 1; this._fwRadarTap(); } return init.apply(this, a); };
  P.s_setup = function (...a) { return this.sel.mode === "fleetwar" ? this.s_fleetwar() : setup.apply(this, a); };
  // 뒤로: 궤도 화면에서는 이탈 확인 · 접근 중에는 무시
  P.a_back = function (...a) {
    if (this.screen === "setup" && this.sel.mode === "fleetwar" && this.game.state !== "pause") {
      const u = this._fw, st = FW.load();
      if (u && u.appr >= 0) return;
      if (u && u.bd) return this.a_fwbdx();
      if (u && u.fup) return this.a_fwupok();
      if (st && st.at >= 0 && !st.over && st.orb) return u.confirmLeave ? this.a_fwleaveno() : this.a_fwleave();
    }
    return back.apply(this, a);
  };
  // 일시정지 → 메인 메뉴로: 함대전 출격 중이면 철수(전황 화면으로)
  P.a_quit = function (...a) { const m = this.game.session && this.game.session.mode; if (m && m.abort && this.game.session.cfg.mode === "fleetwar") return m.abort(); return quit.apply(this, a); };
}
