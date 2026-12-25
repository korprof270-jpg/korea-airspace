// 함대전 메뉴 화면 (ui.js 의 UI 클래스에 덧붙인다 — installFleetWar). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  · 성계도(sel.mode === "fleetwar"): 태양계 홀로그램(fleetwarholo.js) + 옆의 행성 목록. 열린 행성을 누르면 시점이 그 행성으로 날아들고(접근) 궤도 화면으로 넘어간다
//  · 행성 지도: 지역 24~36곳을 우리 · 다섯 나라 · 기계제국이 나눠 갖는다(fleetwarmap.js OrbitView). 우리 함대에 이동 · 공격 · 돕기를 명령하고 [차례 끝내기]
//      를 누르면 모두가 함께 움직이고 부딪힌 결과가 지도에 나온다. 싸움이 붙는 곳은 [드론 참전]으로 직접 치를 수 있다(modes/fleetwar.js)
//      기계제국 본거지를 함락하면 행성 점령. 우리 기지가 함락되면 패배(지휘력 −1)
//  · 홀로그램 브리핑(HTML): 행성 진입 때 작전 개요 · 구역마다 한 줄 브리핑 · 점령 뒤 에필로그 한 줄. 한 번 펼쳐지고(주사선 0.6초) 가만히 있는다 (반복 애니메이션 없음)
//  · 끝나면 결과 창: 포인트. 태양계를 모두 정복하면 포인트와 함께 파츠 선택
//  · 진행은 fleetwarcore.js 가 records 에 저장한다
import { gameRect, gamePt } from "./rotate.js";
import * as FW from "./fleetwarcore.js";
import * as FH from "./fleetform.js";
import * as GP from "./garage.js";
import { hdWants } from "./gfx.js";   // 실사 그래픽
import { Holo, HOLO_BLOOM } from "./fleetwarholo.js";
import { OrbitView, FleetView, WarView, mapBloom } from "./fleetwarmap.js";
import { fwMapId } from "./maps/fwzones.js";

const FF = FW.FF;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const OWNC = (o) => (o === 1 ? "#5fd8ff" : o === -1 ? "#ff7a62" : o ? FW.natBy(o).c : "#b8b2a4");
const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
const WHY = { core: "기계제국 본거지 함락", home: "우리 기지 함락", retreat: "후퇴" };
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
.fwscr .nats{position:absolute;right:6px;top:6px;z-index:2;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;max-width:58%}.fwscr .nats button{display:flex;align-items:center;gap:5px;min-height:32px;padding:0 8px;border-radius:8px;border:1px solid rgba(140,180,215,.25);background:rgba(5,12,24,.78);font-size:12px;font-weight:900}.fwscr .nats i{width:9px;height:9px;border-radius:2px;background:var(--c)}.fwscr .nats b{font-size:11px;color:#9fb8cc}.fwscr .nats .al{border-color:#5fd8ff}.fwscr .nats .al b{color:#7fe3ff}.fwscr .nats .en{border-color:#ff7a62}.fwscr .nats .en b{color:#ff9a86}.fwscr .nats button:disabled{opacity:.45}
.fwscr .vrs.wd{left:auto;right:8px;top:auto;bottom:8px;z-index:3}.fwscr .fls{flex:none;display:flex;gap:4px}.fwscr .flc{flex:1;min-width:0;min-height:50px;padding:4px 3px;border-radius:8px;border:1px solid rgba(255,208,96,.3);background:rgba(20,22,30,.8);font-size:12px;font-weight:900;text-align:center;line-height:1.2}.fwscr .flc b{display:block;color:#ffd98a;white-space:nowrap}.fwscr .flc span{display:block;height:4px;margin:3px 3px 2px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden}.fwscr .flc span u{display:block;height:100%;background:#ffd060}.fwscr .flc em{font-style:normal;font-size:11px;color:#b9cbdc}.fwscr .flc.on{border-color:#ffe9b0;background:#5a4212}.fwscr .flc.add{border-style:dashed}.fwscr .flc:disabled{opacity:.5}
.fwscr .zlab.mini b{display:none}.fwscr .zlab small u{text-decoration:none;color:#eaf4ff}.fwscr .zlab.hit b,.fwscr .zlab.hit small u{color:#ffb29e}.fwscr .od{font-size:15px!important;font-weight:900!important}.fwscr .od.g{color:#7fe8a8!important}.fwscr .od.r{color:#ff9a86!important}.fwscr .fac{display:flex;flex-wrap:wrap;gap:3px 9px;font-size:12px!important}.fwscr .fac .p{color:#8fe3ff}.fwscr .fac .m{color:#ffb29e}.fwscr .rel{margin:5px 0}.fwscr .rel span{display:flex;justify-content:space-between;font-size:12.5px;font-weight:900;color:var(--c)}.fwscr .rel span b{color:#e4f1ff}.fwscr .rel i{position:relative;display:block;height:6px;margin-top:4px;border-radius:3px;background:linear-gradient(90deg,#c8503c 0 30%,#5a6470 30% 75%,#38a8d8 75%)}.fwscr .rel u{position:absolute;top:-3px;width:4px;height:12px;margin-left:-2px;border-radius:2px;background:#fff}
.fwscr .ros{margin-top:7px}.fwscr .ros h6{margin:0 0 2px;font-size:12.5px;font-weight:900;color:var(--c,#ffb29e);text-transform:none;letter-spacing:0}.fwscr .nf{display:flex;flex-wrap:wrap;align-items:baseline;gap:1px 6px;padding:5px 0 5px 8px;border-top:1px solid rgba(255,255,255,.08);border-left:2px solid transparent;font-size:12.5px}.fwscr .nf.on{border-left-color:var(--c,#ff7a62)}.fwscr .nf b{font-weight:900}.fwscr .nf i{font-style:normal;font-size:11px;font-weight:800;color:#9fefff}.fwscr .nf em{margin-left:auto;font-style:normal;font-weight:900}.fwscr .nf small{flex-basis:100%;font-size:11px;font-weight:700;color:#a9c0d4}.fwscr .nf .sy{color:#d8e4ee}
.fwscr.fwor .fms{grid-template-columns:repeat(4,minmax(0,1fr));display:grid;gap:3px}.fwscr.fwor .fm{display:block;min-height:42px;padding:3px 1px;text-align:center}.fwscr.fwor .zinf{flex:1}.fwscr.fwor .zbd{flex:1}.fwscr.fwor .fm b{font-size:11.5px;white-space:nowrap}.fwscr.fwor .fm small{font-size:10.5px}.fwscr.fwor .wbt{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;margin-top:4px}.fwscr.fwor .wbt>*{min-height:46px;margin:0}.fwscr.fwor .wbt>:only-child,.fwscr.fwor .wbt>:last-child:nth-child(odd){grid-column:1/3}.fwscr .ord.at{background:linear-gradient(180deg,#ff9a70,#c8482a);border-color:#ffd0b8;color:#210702}.fwscr .ord.off{background:rgba(18,36,66,.95);color:#e4f1ff}.fwscr .drn{background:linear-gradient(180deg,#d9e6f2,#8fa9c0);border-color:#fff}.fwscr.fwor .go.big{min-height:50px;font-size:18px;letter-spacing:.04em;margin-top:4px}.fwscr.fwor .shp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.fwscr.fwor .shp .uph{grid-column:1/4}.fwscr.fwor .shp .up{display:block;min-height:42px;padding:4px 2px;text-align:center}.fwscr.fwor .shp .up em{display:block}
@container fw (max-height:420px){.fwscr.fwor .fwside{gap:4px;width:min(262px,38%)}.fwscr.fwor .zinf h4{font-size:15px;margin:0 0 2px}.fwscr .flc{min-height:44px;padding:2px}.fwscr.fwor .go.big{min-height:42px}.fwscr.fwor .wbt>*{min-height:42px}.fwscr.fwor .wlog p:nth-of-type(n+4){display:none}.fwscr .nats button{min-height:30px;padding:0 6px}}
@container fw (max-height:420px){.fwscr.fwmp .sinf{display:none}.fwscr.fwmp .fwside{gap:4px}.fwscr.fwmp .go.big{min-height:36px;padding:4px}.fwscr.fwmp .go.cmd{min-height:40px;padding:5px}.fwscr .sinf{font-size:12px}.fwscr .sinf h6{margin:2px 0 0}.fwscr .sinf p{margin:2px 0 0;font-size:11.5px;line-height:1.3}.fwscr.fwbd .go.big{min-height:46px}.fwscr.fwbd .go.cmd{min-height:44px}.fwscr.fwfl .fwside{gap:4px;padding-top:7px}.fwscr .st4{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}.fwscr .st4 .br{gap:5px}.fwscr .st4 .br span{width:26px}.fwscr .st4 .br b{width:18px}.fwscr .st4 .br button{width:38px}.fwscr.fwfl .fwl{padding-top:7px;padding-bottom:7px}.fwscr .ftb{min-height:40px;font-size:13px}.fwscr .fsay{font-size:12px;padding:5px 12px}.fwscr .br{min-height:19px;font-size:12px}.fwscr .br b{font-size:13px}.fwscr .fsc h6{margin:3px 0 1px}.fwscr .br button{height:30px;margin:1px 0}.fwscr .go.pick{min-height:44px}.fwscr.fwbd .fwside{gap:4px;padding-top:4px}.fwscr .fm{min-height:42px}.fwscr.fwbd .go.big{min-height:46px}.fwscr .go.cmd{min-height:42px}}
@container fw (max-width:620px){.fwscr.fwor .fwside{width:auto;max-height:52%}.fwscr .fwb{flex-direction:column}.fwscr .fwside{width:auto;max-height:42%;border-left:0;border-top:1px solid var(--ln)}.fwscr .tg.opt{display:none}}
@container fw (max-height:560px){.fwscr .actg{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:3px;margin:3px 0}.fwscr .actg .uph{grid-row:1;grid-column:1/5}.fwscr .actg button{flex-direction:column;justify-content:center;gap:1px;padding:3px 2px;min-height:46px;text-align:center}.fwscr .actg button b{font-size:11px;white-space:normal;word-break:keep-all;line-height:1.15}.fwscr .actg button em{font-size:12px}.fwscr .actg:has(.uph) button{grid-row:2}}
@container fw (max-height:560px){.fwscr .upg{grid-template-columns:repeat(4,minmax(0,1fr));margin-top:4px;gap:3px}.fwscr .uph{grid-column:1/-1}.fwscr .uph b{font-size:15px}.fwscr .up{grid-template-columns:1fr;padding:4px 5px;text-align:center;min-height:48px;gap:2px}.fwscr .up span{display:none}.fwscr .up b{font-size:12px}.fwscr .up em{grid-column:1;grid-row:auto;font-size:14px}.fwscr .up u{grid-column:1}.fwscr .mpl{gap:3px 8px}}
@container fw (max-height:420px){.fwscr .hp{padding:5px 8px}.fwscr .hp span{font-size:11px}.fwscr .zlab{font-size:11px}.fwscr .zlab small{display:none}}
`;

const lives = (st) => `<span class="tg life"><b>${"♥".repeat(Math.max(0, st.lives))}</b><i>${"♥".repeat(Math.max(0, FW.maxLives(st) - st.lives))}</i></span>`;
function partsLeft() { const out = []; for (const slot of GP.SLOTS) for (const [v, V] of Object.entries(GP.PARTS[slot].variants)) if (V.price > 0 && !GP.variantOwns(slot, v)) out.push({ slot, v, name: V.name, tag: V.tag || "", sn: GP.PARTS[slot].short }); return out; }
const KINDN = { open: "열린 우주", lane: "항로", rock: "소행성 지대", debris: "잔해 지대", ice: "얼음 지대", shade: "그늘 지대", mine: "기뢰 지대", cloud: "구름층", dust: "먼지 폭풍", storm: "폭풍 지대", acid: "산성 구름", heat: "열기 지대", glare: "태양 빛 지대", dock: "정박지", hq: "사령부", relay: "중계소", well: "중력 우물", magnet: "자기장" };

const T = {
  _fwState() { const st = FW.load(); if (st && st.over === "win" && !st.paid) { st.paid = 1; FW.store(st); GP.addPoints(Math.round(GP.FW_WIN_PTS * (GP.FW_PTS_K[st.diff] || 1)), "태양계 정복"); } return st; },
  _fwU() { return this._fw || (this._fw = { diff: "normal", report: null, confirmNew: false, confirmLeave: false, msg: "", appr: -1, fadeIn: false, sel: -1, saveT: 0, domT: 0, pro: 0, pick: null }); },
  _fwHead(inner, back = "back") { return `<div class="fwh"><button class="bk" data-a="${back}" aria-label="뒤로">←</button>${inner}</div>`; },
  _fwMsg() { const u = this._fw; return u.msg && performance.now() - u.msgT < 2400 ? `<div class="fwmsg">${esc(u.msg)}</div>` : ""; },
  _fwSay(msg) { const u = this._fw; if (!msg) return true; u.msg = msg; u.msgT = performance.now(); const h = this.root.querySelector(".fwholo"); if (h) { let e = h.querySelector(".fwmsg"); if (!e) { e = document.createElement("div"); e.className = "fwmsg"; h.appendChild(e); } e.textContent = msg; clearTimeout(u.msgTm); u.msgTm = setTimeout(() => { if (e.isConnected) e.remove(); }, 2400); } return false; },

  s_fleetwar() {
    const u = this._fwU(), st = this._fwState();
    this._fwLab = null; this._zLab = null; this._mLab = null;
    if (st && !st.over && !u.report && !u.confirmLeave && st.at >= 0 && st.orb && (!st.orb.flt || u.fup)) return this._fwFleets(st);
    if (st && st.at >= 0 && !st.over && st.orb) return this._fwOrbitHtml(st, u);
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

  // ── 행성 지도: 지역 24~36곳 · 우리 함대들 · 다섯 나라와 기계제국 ──
  _fwSelDefault(st) { const f = FW.myFl(st.orb)[0]; return f ? f.at : 0; },
  _fwOrbitHtml(st, u) {
    const O = st.orb, p = O.p, D = FW.PLANETS[p], Zd = FW.zonesOf(p), S = FW.STORY[p];
    this._fwOrbInput(); this._zKey = ""; u.domT = 0;
    const q = this.game.q;
    if (this._ov && this._ovq !== q) { this._ov.dispose(); this._ov = null; }
    if (!this._ov) { this._ov = new OrbitView(q); this._ovq = q; this._ovp = -1; this._ovO = null; }
    if (this._ovp !== p || this._ovO !== O) { this._ov.set(p, O); this._ovp = p; this._ovO = O; }
    if (!FW.myFl(O).some((f) => f.id === u.fl)) u.fl = (FW.myFl(O)[0] || {}).id ?? -1;
    if (u.sel < 0 || u.sel >= Zd.length) u.sel = this._fwSelDefault(st);
    this._ov.sel = u.sel; this._ov.fsel = u.fl;
    const labs = Zd.map((d, i) => `<div class="zlab${d.core ? " core" : ""}" data-z="${i}"><b>${esc(d.name)}</b><small></small></div>`).join("");
    const pro = u.pro ? `<div class="hp big in" id="hpPro"><i>작전 개요 · ${D.name}</i><b>${esc(S.why)}</b>${S.pro.map((l) => { const [c, t] = l.split("|"); return `<span>${SPK[c] === GP.PCHARS[GP.pilotChar()].who ? "강 교관" : SPK[c]} · ${esc(t)}</span>`; }).join("")}</div>` : "";
    let ov = "";
    if (u.confirmLeave) ov = `<div class="fwov"><div class="fwbox"><h3>궤도 이탈</h3><p>${O.zw + O.zl ? "싸운 뒤에 물러나면 패배로 칩니다(지휘력 −1)." : "싸우지 않았으니 벌은 없습니다."}</p><div class="btns"><button data-a="fwleaveno">계속</button><button class="pri" data-a="fwleaveyes">물러난다</button></div></div></div>`;
    else if (u.report) ov = this._fwReport(u.report);
    return `<div class="screen fwscr fwor${hdWants() ? " hd" : ""}"><style>${CSS}</style>${this._fwHead(`<h2>${D.name}<small>위협 ${p + 1}</small></h2>${lives(st)}<span class="tg"><b class="orbt"></b>차례</span><span class="tg">우리 땅 <b class="orba"></b>/${Zd.length}</span><span class="tg gold">포인트 <b class="orbm"></b></span><span class="sp"></span>`, "fwleave")}
      <div class="fwb"><div class="fwl"><div class="fwholo orb">${labs}<div class="nats"></div><div class="wlog"></div>${pro}<button class="vrs wd" data-a="fwwide">전체 보기</button>${this._fwMsg()}</div></div>
      <div class="fwside"><div class="fls"></div><div class="zinf" id="zinf"></div></div></div><div class="fwfade${u.fadeIn ? " out" : ""}"></div>${ov}</div>`;
  },
  // 글자 갱신 (0.3초마다). 지도가 지난 차례를 보여 주는 동안에는 땅 주인도 지도가 보여 준 만큼만 바뀐다
  _fwOrbDom(force) {
    const st = FW.load(), O = st && st.orb, u = this._fw, V = this._ov; if (!O || !V) return;
    const el = this.root.querySelector(".fwor"); if (!el) return; const Zd = FW.zonesOf(O.p), L = this._zLab || (this._zLab = [...el.querySelectorAll(".zlab")]), W = V.ow || [], play = !!V.pl;
    Zd.forEach((d, i) => {
      const lb = L[i], w = W[i], K = FW.know(O, i), hit = !play && O.Z[i].own === 1 && FW.attacks(O, i).length; if (!lb) return; const t = `${w}|${K ? K.now + ":" + Math.round(K.n + K.f) : ""}|${hit}|${i === u.sel}`; if (lb._t === t) return; lb._t = t;
      lb.style.setProperty("--c", OWNC(w)); lb.querySelector("small").innerHTML = w && K ? `<u>${K.now ? "" : "약 "}${Math.round(K.n + K.f)}</u>` : ""; lb.classList.toggle("sel", i === u.sel); lb.classList.toggle("hit", !!hit); lb._k = i === u.sel ? 9 : hit ? 8 : d.core || d.home ? 7 : d.key ? 4 : w === 1 ? 3 : 1; lb._w = 0;
    });
    el.querySelector(".orbt").textContent = O.turn; el.querySelector(".orba").textContent = W.reduce((a, w) => a + (w === 1 ? 1 : 0), 0); el.querySelector(".orbm").textContent = Math.floor(FW.fleetOf(st).bp);
    const key = [u.sel, u.fl, u.form, play, O.turn, O.sup, O.scn, O.form, Math.floor(FW.fleetOf(st).bp), ...O.F.map((f) => `${f.own}${f.at}>${f.to}${f.n}`), ...O.nats.map((k) => O.rel[k]), ...O.Z.map((z) => `${z.own}${z.n}`)].join("|");
    if (!force && this._zKey === key) return; this._zKey = key;
    el.querySelector(".nats").innerHTML = O.nats.map((k) => { const N = FW.natBy(k), s = FW.relS(O, k), n = W.reduce((a, w) => a + (w === k ? 1 : 0), 0); return `<button data-a="fwnat" data-v="${k}" style="--c:${N.c}" class="${s === "동맹" ? "al" : s === "적대" ? "en" : ""}" ${n ? "" : "disabled"}><i></i>${N.s2}<b>${n ? s : "떠남"}</b></button>`; }).join("");
    const lg = (O.log || []).slice().sort((a, b) => !!b.sd - !!a.sd).slice(0, 5); el.querySelector(".wlog").innerHTML = !play && lg.length ? `<h6>지난 차례</h6>${lg.map((q) => `<p class="${q.sd > 0 ? "g" : q.sd < 0 ? "r" : ""}"><b>${esc(Zd[q.i].name)}</b> ${q.t}</p>`).join("")}` : "";
    const M = FW.myFl(O), cw = FW.callWhy(st); el.querySelector(".fls").innerHTML = M.map((f) => { const F = FF.fleetById(f.fl); return `<button class="flc${f.id === u.fl ? " on" : ""}" data-a="fwflsel" data-v="${f.id}"><b>${F.n.replace(" 함대", "")}</b><span><u style="width:${Math.round(f.n / f.m * 100)}%"></u></span><em>${f.fix ? "수리" : f.to >= 0 ? { mv: "이동", at: "공격", aid: "돕기" }[f.k] : "대기"}</em></button>`; }).join("") + (M.length < FW.FLMAX ? `<button class="flc add" data-a="fwcall" ${cw || play ? "disabled" : ""}><b>함대 추가</b><em>${FW.callCost(O)}</em></button>` : "");
    this._fwZoneInfo(st, O, u.sel, el, play);
  },
  _fwZoneInfo(st, O, i, el, play) {
    const box = el.querySelector("#zinf"), u = this._fw, d = FW.zonesOf(O.p)[i], z = O.Z[i], w = z.own; if (!box) return; if (play) { box.innerHTML = `<div class="zbd"><h4>진행 중</h4></div><button class="skp" data-a="fwfast">건너뛰기</button>`; return; }
    const K = FW.know(O, i), f = FW.myFl(O).find((q) => q.id === u.fl), R = f ? FW.reachOf(O, f) : {}, can = f && !f.fix && f.at !== i && R[i], kd = can ? FW.orderKind(O, f, i) : "", N = FW.natBy(w), mine = w === 1, In = FW.attacks(O, i), al = !mine && FW.allied(O, 1, w), go = FW.myFl(O).filter((q) => q.to === i && q.k === "at"), pc = (v) => `${v < 0 ? "−" : "+"}${Math.abs(Math.round(v * 100))}%`;
    // 승산: 가고 있는 함대 + 지금 고른 함대. 지키는 쪽이면 다가오는 적과 견준다
    let od = "", vs = null; const tg = !mine && !al && (go.length || kd === "at"), dr = (r, a, b, L) => `<div class="zf"><div class="zfh"><b style="color:#7fe3ff">${a.toFixed(0)}</b><em class="od${r >= 1.2 ? " g" : r < 0.88 ? " r" : ""}">${FW.oddsN(r)}</em><b style="color:#ff8a70">${b.toFixed(0)}</b></div><span class="zfb"><u style="width:${Math.round(100 * a / (a + b))}%"></u></span></div>${L.length ? `<p class="fac">${L.join("")}</p>` : ""}`;
    if (tg && K && K.now) { const A = go.includes(f) || kd !== "at" ? go : [...go, f], c = (vs = FW.odds(O, i, A)), L = []; if (c.enc) L.push(`<span class="p">포위 ${pc(c.enc)}</span>`); if (c.cut) L.push(`<span class="p">보급 끊김 −20%</span>`); if (c.ally.length) L.push(`<span class="p">${c.ally.map((k) => FW.natBy(k).s2).join(" · ")} 지원</span>`); if (d.def) L.push(`<span class="${d.def > 0 ? "m" : "p"}">지형 ${pc(d.def)}</span>`); od = dr(c.r, c.a, c.d, L); }
    else if (tg) od = `<p>적의 수를 모른다. 정찰하면 승산이 보인다.</p>`;
    else if (In.length) { const own = In[0].own, c = (vs = FW.clash(O, i, In.filter((q) => q.own === own), own)), L = [`<span class="m">${esc(In[0].nm + (In.length > 1 ? ` 외 ${In.length - 1}` : ""))}</span>`]; if (c.enc) L.push(`<span class="m">포위 ${pc(c.enc)}</span>`); if (c.dally.length) L.push(`<span class="p">${c.dally.map((k) => FW.natBy(k) ? FW.natBy(k).s2 : "우리").join(" · ")} 지원</span>`); od = `<p class="why">${mine ? "이번 차례에 공격이 온다" : `${N.s2} 땅이 공격받는다`}</p>${dr(c.d / c.a, c.d, c.a, L)}`; }
    const foeF = vs && (tg ? vs.df : vs.af), form = vs ? `<div class="fms">${["atk", "def", "str", "sig"].map((k) => { const F = FF.fleetById((go[0] || f || {}).fl), s = k === "sig", g = foeF ? FF.edgeOf(FF.BASEFORM(k, F), foeF) : 0; return `<button class="fm${O.form === k ? " on" : ""}${g > 0 ? " up" : g < 0 ? " dn" : ""}" data-a="fwform" data-v="${k}"><b>${s ? "★" : FF.FORM[k].ic} ${s && F ? F.sig.n : FF.FORM[k].n}</b><small>${g > 0 ? "유리" : g < 0 ? "불리" : "비김"}</small></button>`; }).join("")}</div>` : "";
    const rel = N ? `<div class="rel" style="--c:${N.c}"><span>${N.nat}<b>${FW.relS(O, w)}</b></span><i><u style="left:${(O.rel[w] + 100) / 2}%"></u></i></div>` : "";
    const sup = FW.supFrom(O, i), dw = FW.dealWhy(st, w), blk = FW.zoneBlock(O, i), sn = FW.shipsAt(O, i), B = [];
    if (f && f.to === i || f && f.at === i && f.to >= 0) B.push(`<button class="go ord off" data-a="fwoff">명령 거두기</button>`);
    else if (can) B.push(`<button class="go ord${kd === "at" ? " at" : ""}" data-a="fword">${{ mv: "이동", aid: "돕기", at: "공격" }[kd]}</button>`);
    if (kd === "aid") B.push(`<button class="sup" data-a="fword" data-v="at"><b>공격</b><small>적이 된다</small></button>`);
    if (!blk) B.push(`<button class="go drn" data-a="fwgo">드론 참전</button>`);
    if (sup >= 0) B.push(`<button class="sup" data-a="fwsup"><b>지원 +${FW.supN(O, sup)}</b><small>${N ? "사이가 좋아진다" : `남은 ${O.sup}`}</small></button>`);
    if (!FW.vis(O, i)) B.push(`<button class="sup" data-a="fwscout" ${FW.canScout(O, i) ? "" : "disabled"}><b>정찰</b><small>${FW.scoutWhy(O, i)}</small></button>`);
    if (N && dw !== "동맹") B.push(`<button class="sup" data-a="fwdeal" ${dw ? "disabled" : ""}><b>동맹 맺기</b><small>${FW.dealCost(O, w)} 포인트</small></button>`);
    const warn = kd === "at" && N && FW.relS(O, w) !== "적대" ? `<p class="why">치면 ${N.s2}과 사이가 크게 나빠진다</p>`.replace(/(한울|북설|해림)과/, "$1과").replace(/(적사|남도)과/, "$1와") : "";
    box.innerHTML = `<div class="zbd"><h4>${esc(d.name)}</h4><div class="st"><span class="own" style="--c:${OWNC(w)}">${d.home ? "우리 기지" : d.core && w === -1 ? "기계제국 본거지" : mine ? "우리 땅" : w === -1 ? "기계제국" : N ? N.nat : "빈 땅"}</span><span>${KINDN[d.k] || ""}</span>${K ? `<span>수비 ${K.now ? "" : "약 "}${Math.round(K.n)}${K.f ? ` · 함대 ${Math.round(K.f)}` : ""}</span>` : ""}</div>${rel}${od}${warn}${form}${this._fwRoster(O, i, w, N)}${sn ? `<p>둔 함선 ${Object.keys(FW.SHOP).filter((k) => z.sh[k]).map((k) => `${FW.SHOP[k].n} ${z.sh[k]}`).join(" · ")}</p>` : ""}${mine ? this._fwShop(st, i) : ""}</div><div class="wbt">${B.join("")}</div><button class="go big" data-a="fwskip">차례 끝내기</button>`;
  },
  // 이 땅에 있는 함대들, 나라 땅이면 그 나라의 함대 전부. 안 보이는 함대는 함선 수를 적지 않는다
  _fwRoster(O, i, w, N) {
    const row = (f) => { const see = FW.vis(O, f.at), T = FF.ROLES[f.r], sh = f.sh || 6, q = f.st; return `<div class="nf${f.at === i ? " on" : ""}"><b>${esc(f.nm)}</b>${T ? `<i>${T.n}</i>` : ""}<em>${f.fix ? "수리 중" : see ? `${Math.max(1, Math.round(f.n / f.m * sh))}/${sh}척` : `${sh}척`}</em><small>${["공격", "방어", "기동", "훈련"].map((n, k) => `${n} ${Math.max(1, Math.round(q["adst"[k]]))}`).join(" · ")}</small>${T ? `<small class="sy">${T.say}</small>` : ""}</div>`; };
    const all = O.F.filter((f) => f.own !== 1 && (N ? f.own === w : f.at === i && !f.fix && FW.vis(O, i))); if (!all.length) return ""; all.sort((a, b) => (b.at === i) - (a.at === i));
    return `<div class="ros"${N ? ` style="--c:${N.c}"` : ""}>${N ? `<h6>${N.s2} 함대 ${all.length} · 함선 ${all.reduce((a, f) => a + f.sh, 0)}척</h6><p>${N.say}.</p>` : ""}${all.map(row).join("")}</div>`;
  },
  // ── 우리 함대: 행성에 들어설 때 고르고(pick), 더 부르고(call), 포인트로 능력치를 하나씩 올린다(up) ──
  _fwFlId(st) { const u = this._fw, f = FF.fsOf(st), M = FW.myFl(st.orb).map((q) => q.fl); return !st.orb.flt ? u.fsel || f.last || "pole" : u.fcall ? (u.fsel && !M.includes(u.fsel) ? u.fsel : FF.FLEETS.find((q) => !M.includes(q.id)).id) : M.includes(u.fsel) ? u.fsel : st.orb.flt; },
  _fwFleets(st) {
    const u = this._fw, O = st.orb, md = !O.flt ? "pick" : u.fcall ? "call" : "up", M = FW.myFl(O).map((q) => q.fl), id = this._fwFlId(st), S = FF.statOf(st, id), F = FF.fleetById(id), W = FW.fleetOf(st, id), G = F.sig, B = FF.FORM[G.form]; this._fwBrdInput();
    if (!this._fv) this._fv = new FleetView(); this._fv.show(F, S);
    const pc = (v) => `${v < 0 ? "−" : "+"}${Math.abs(Math.round(v * 100))}%`, row = (n, w, t, neg, ex = "") => `<div class="br${neg ? " neg" : ""}"><span>${n}</span><i><s style="width:${Math.max(3, Math.min(100, w * 100))}%"></s></i><b>${t}</b>${ex}</div>`;
    const ft = [["화력", B.g + (G.g || 0)], ["방어", B.d + (G.d || 0)], ["속도", B.v + (G.v || 0)]].map(([n, v]) => row(n, Math.abs(v) / 0.45, pc(v), v < 0));
    if (F.rng) ft.push(row("사거리", (F.rng - 1) / 0.45, pc(F.rng - 1))); if (F.hang) ft.push(row("전투기", (F.hang - 1) / 0.45, pc(F.hang - 1))); if (F.dodge) ft.push(row("회피", F.dodge / 0.45, pc(F.dodge)));
    for (const [k, v] of Object.entries(G.sh || {})) ft.push(row(FW.CL[k] ? FW.CL[k].name : k === "sup" ? "지원함" : FW.ROLE[k].name, v / 2.2, `×${v}`));
    const KS = [["a", "atk"], ["d", "def"], ["s", "spd"], ["t", "trn"]].map(([k, q]) => { const why = FW.canUp(st, q, id); return `<div class="br"><span>${FW.UPG[q].n}</span><i><s style="width:${Math.min(100, F[k] / 30 * 100)}%"></s><s class="ad" style="width:${W.lv[q] / 30 * 100}%"></s></i><b>${F[k] + W.lv[q]}</b><button data-a="fwup" data-v="${q}" ${why ? "disabled" : ""} aria-label="${FW.UPG[q].n} 올리기">${why === "최대" ? "최대" : `+1<small>${FW.upCost(st, q, id)}</small>`}</button></div>`; }).join("");
    const T = FF.FLEETS.filter((q) => (md === "pick" ? true : md === "call" ? !M.includes(q.id) : M.includes(q.id)));
    return `<div class="screen fwscr fwfl${hdWants() ? " hd" : ""}" style="--k:${F.c}"><style>${CSS}</style>${this._fwHead(`<h2>${{ pick: "함께 갈 함대", call: "함대 추가", up: "함대 강화" }[md]}</h2><span class="tg gold">전투 포인트 <b>${Math.floor(W.bp)}</b></span><span class="sp"></span>`, md === "pick" ? "fwleave" : "fwupok")}
      <div class="fwb"><div class="fwl"><div class="fwholo flv"><div class="fcap"><b>${F.n}</b><span>고유 대형 ${B.ic} ${G.n} · ${B.n} 바탕</span></div><div class="fsay">${F.say}.<br>${G.tip}.</div></div></div>
      <div class="fwside">${T.length > 1 ? `<div class="ftabs">${T.map((q) => `<button class="ftb${q.id === id ? " on" : ""}" style="--k:${q.c}" data-a="fwfl" data-v="${q.id}">${q.n.replace(" 함대", "")}</button>`).join("")}</div>` : ""}<div class="fsc"><h6>능력치 · 행성이 바뀌어도 그대로 쌓인다</h6><div class="st4">${KS}</div><h6>고유 대형 · 특징</h6>${ft.join("")}</div>
      ${md === "call" ? `<button class="go pick" data-a="fwcallok" ${FW.callWhy(st) ? "disabled" : ""}>부르기 · ${FW.callCost(O)} 포인트</button>` : `<button class="go pick" data-a="${md === "up" ? "fwupok" : "fwflok"}">${md === "up" ? "완료" : "이 함대와 출발"}</button>`}</div></div></div>`;
  },
  a_fwfl(v) { this._fw.fsel = v; this.redraw(); },
  a_fwup(k) { const st = FW.load(); if (!st || !st.orb) return; if (FW.buyUp(st, k, null, this._fwFlId(st))) { FW.store(st); this.game.sound.play("upgrade"); } this.redraw(); },
  a_fwupgo() { const u = this._fw, f = FW.myFl(FW.load().orb).find((q) => q.id === u.fl); u.fup = 1; u.fcall = 0; u.fsel = f ? f.fl : ""; this.redraw(); },
  a_fwcall() { const u = this._fw; u.fup = u.fcall = 1; u.fsel = ""; this.redraw(); },
  a_fwcallok() { const st = FW.load(), u = this._fw, id = this._fwFlId(st); if (!FW.callFleet(st, id)) return; FW.store(st); u.fl = FW.myFl(st.orb).find((f) => f.fl === id).id; u.sel = 0; u.fup = u.fcall = 0; this.game.sound.play("confirm"); this.redraw(); if (this._ov) this._ov.focus(0); },
  a_fwupok() { this._fw.fup = this._fw.fcall = 0; this.redraw(); },
  a_fwflok() { const st = FW.load(), u = this._fw; if (!st || !st.orb) return; const f = FF.fsOf(st); f.last = this._fwFlId(st); FW.pickFleet(st, f.last); FW.store(st); u.fadeIn = false; u.pro = 1; u.sel = -1; this._ovO = null; this.game.sound.play("confirm"); this.redraw(); this._fwPro(); },
  _fwPro() { const u = this._fw; u.proOn = 1; clearTimeout(u.proTm); u.proTm = setTimeout(() => { u.proOn = 0; u.pro = 0; const p = this.root.querySelector("#hpPro"); if (p) { p.style.opacity = "0"; p.style.transform = "translateY(8px)"; setTimeout(() => { if (p.isConnected) p.remove(); }, 650); } this._zKey = ""; this._fwOrbDom(true); }, 7500); },

  // ── 함대 둘러보기 · 전장 지도 조작: 한 손가락으로 돌리고 두 손가락으로 당기거나 옮긴다 ──
  _fwBLab(f) { return `<div class="blab${f.side ? " e" : ""}" data-f="${f.id}"><b>${esc(f.name)}</b><em></em><span class="cb"><u></u></span></div>`; },
  _fwBrdInput() {
    if (this._fwBIn) return; this._fwBIn = true; const pts = new Map(); let moved = 0, pinch = 0, ang = 0, cx = 0, cy = 0;
    const at = () => (this.screen === "fwmap" && this._wv ? this._wv.meP() : null), on = () => (this.screen === "fwmap" ? this.root.querySelector(".fwholo.brd") : this.screen === "setup" && this.sel.mode === "fleetwar" && this.root.querySelector(".fwholo.flv")), view = () => (this.screen === "fwmap" ? this._wv : this._fv);
    this.root.addEventListener("pointerdown", (e) => { if (!on() || !e.target.closest(".fwholo.brd,.fwholo.flv") || e.target.closest("button, .fwbox, .fwov")) return; pts.set(e.pointerId, gamePt(e)); if (pts.size === 1) moved = 0; pinch = 0; });
    addEventListener("pointermove", (e) => { const p = pts.get(e.pointerId); if (!p || !view()) return; const q = gamePt(e), dx = q.x - p.x, dy = q.y - p.y; moved += Math.abs(dx) + Math.abs(dy); p.x = q.x; p.y = q.y; if (pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), A = Math.atan2(b.y - a.y, b.x - a.x), X = (a.x + b.x) / 2, Y = (a.y + b.y) / 2; if (pinch) { const V = view(); V.zoomBy(pinch / Math.max(1, d), at()); let t = A - ang; t -= Math.round(t / (2 * Math.PI)) * 2 * Math.PI; V.turn(t); V.pan(X - cx, Y - cy); } pinch = d; ang = A; cx = X; cy = Y; moved = 99; } else if (moved > 10) { if (e.buttons & 2) view().pan(dx, dy); else view().drag(dx, dy); } });
    this.root.addEventListener("contextmenu", (e) => { if (on() && e.target.closest(".fwholo")) e.preventDefault(); });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; }; addEventListener("pointerup", up); addEventListener("pointercancel", up);
    this.root.addEventListener("wheel", (e) => { if (on() && e.target.closest(".fwholo.brd,.fwholo.flv")) { e.preventDefault(); view().zoomBy(e.deltaY > 0 ? 1.1 : 0.9, at()); } }, { passive: false });
  },
  a_fwvr() { this._wv.home(); this.game.sound.play("click"); },

  // ── 전투 포인트: 셋 가운데 하나에 쓴다 (궤도 화면 · 전투 중 전장 지도) ──
  _fwUpg(st) {
    if (!st) return ""; const f = FW.fleetOf(st);
    return `<div class="upg"><div class="uph"><span>전투 포인트</span><b>${Math.floor(f.bp)}</b></div>${Object.entries(FW.UPG).map(([k, c]) => { const why = FW.canUp(st, k), v = f.lv[k]; return `<button class="up" data-a="fwbuy" data-v="${k}" ${why ? "disabled" : ""}><b>${c.n}</b><span>${c.d}</span><em>${why === "최대" ? "최대" : FW.upCost(st, k)}</em><u class="b20"><s style="width:calc((100% - 22px) * ${v / c.max})"></s><i>${v}</i></u></button>`; }).join("")}</div>`;
  },
  // 함선 구매: 고른 우리 땅에 바로 배치한다
  _fwShop(st, i) { return `<div class="upg shp"><div class="uph"><span>함선 배치 ${FW.shipsAt(st.orb, i)}/${FW.SHMAX}</span><button class="fup" data-a="fwupgo">함대 강화</button></div>${Object.entries(FW.SHOP).map(([k, c]) => `<button class="up" data-a="fwship" data-v="${k}" ${FW.shopWhy(st, i, k) ? "disabled" : ""}><b>${c.n}</b><em>${c.c}</em></button>`).join("")}</div>`; },
  a_fwship(k) { const st = FW.load(); if (!st || !st.orb || !FW.buyShip(st, this._fw.sel, k)) return; FW.store(st); this.game.sound.play("upgrade"); this._fwOrbDom(true); },
  // 전투 중 지원 단추: 지휘 화면과 전장 지도에서 쓴다
  _fwActs(st, B, hd = true) { return `<div class="actg">${hd ? `<div class="uph"><span>전투 포인트</span><b></b></div>` : ""}${Object.entries(FW.ACT).filter(([k]) => k !== "join").map(([k, c]) => `<button data-a="fwact" data-v="${k}"><b>${c.n}</b><em>${FW.canAct(st, k, B).replace("포인트 부족", "") || FW.actCost(B, k)}</em></button>`).join("")}</div>`; },
  _fwActDom(st, B) {
    const el = this.root.querySelector(".actg"); if (!el || !st) return; if (B.bp > 0) { FW.fleetOf(st).bp += B.bp; B.bp = 0; FW.store(st); }
    { const h = el.querySelector(".uph b"); if (h) h.textContent = Math.floor(FW.fleetOf(st).bp); } el.querySelectorAll("button").forEach((b) => { const k = b.dataset.v, w = FW.canAct(st, k, B); b.disabled = !!w; b.title = FW.ACT[k].d; b.querySelector("em").textContent = w && w !== "포인트 부족" ? w : FW.actCost(B, k); });
  },
  a_fwact(k) {
    const s = this.game.session, m = this.screen === "fwmap" && s && s.mode, B = m && m.B, st = m && m.st; if (!B || !st || !st.orb) return;
    this._fwActDom(st, B); if (!FW.useAct(st, k, B)) return; FW.store(st); this.game.sound.play("upgrade"); this._fwActDom(st, B); const c = this.root.querySelector(".upg .uph b"); if (c) c.textContent = Math.floor(FW.fleetOf(st).bp);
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
      ${kv("결과", WHY[r.why] || "")}${kv("경과", clock(r.t))}${kv("전투 승 · 패", `<i style="color:#4fe0ff">${r.zw}</i> · <i style="color:#ff6a50">${r.zl}</i>`)}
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
    const orb = this.root.querySelector(".fwholo.orb");
    if (orb && this._ov) {
      const st = FW.load(), O = st && st.orb, u = this._fw; if (!O) return false;
      if (!u.report && !u.confirmLeave && O.flt) { FW.orbitStep(O, dt); if ((u.saveT += dt) > 6) { u.saveT = 0; FW.store(st); } }
      if (!orb.isConnected) return true;
      const r = gameRect(orb), V = this._ov, was = !!V.pl; V.update(dt, { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, innerWidth, innerHeight);
      if (was && !V.pl) { this._zKey = ""; this._fwOrbDom(true); if (O.over && !u.report) { this._fwOrbEnd(st); return true; } }
      // 이름표: 중요한 곳부터 놓고, 겹치거나 화면 밖이면 뺀다. 당겨 볼수록 더 많은 이름이 보인다
      const o = { x: 0, y: 0, on: false }, labs = this._zLab || (this._zLab = [...orb.querySelectorAll(".zlab")]), rc = [], ord = labs.map((_, i) => i).sort((a, b) => (labs[b]._k || 0) - (labs[a]._k || 0) || a - b);
      for (const i of ord) {
        const L = labs[i]; V.project(i, o); const x = o.x - r.left, y = o.y - r.top, k = L._k || 0; let on = o.on && x > 8 && x < r.width - 8 && y > 14 && y < r.height - 4; const nm = k > 6 || V.zf < 0.34 || k > 2 && V.zf < 0.62;
        if (L._nm !== nm) { L._nm = nm; L.classList.toggle("mini", !nm); L._w = 0; } if (on) { if (!L._w) { L._w = L.offsetWidth || 30; L._h = L.offsetHeight || 16; } const w = L._w / 2, h = L._h, X = Math.max(w + 2, Math.min(r.width - w - 2, x)), Y = Math.max(h + 2, y); if (rc.some((q) => Math.abs(q.x - X) < q.w + w + 2 && Y - h < q.y && Y > q.y - q.h)) on = false; else { rc.push({ x: X, y: Y, w, h }); L.style.transform = `translate(${Math.round(X)}px,${Math.round(Y)}px) translate(-50%,-100%)`; } }
        if (!on && L._on !== false) L.style.transform = "translate(-999px,0)"; L._on = on;
      }
      if ((u.domT -= dt) <= 0) { u.domT = 0.3; this._fwOrbDom(); }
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
  // 행성이 끝났다: 정산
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
  // 입력: 행성 지도. 한 손가락으로 옮기고 두 손가락으로 당겨 본다. 우리 함대를 누르면 고르고, 갈 수 있는 땅을 두 번 누르면 바로 명령한다
  _fwOrbInput() {
    if (this._fwOIn) return; this._fwOIn = true; const pts = new Map(); let moved = 0, pinch = 0;
    const el = () => (this.screen === "setup" && this.sel.mode === "fleetwar" && this.root.querySelector(".fwholo.orb"));
    this.root.addEventListener("pointerdown", (e) => { const h = el(); if (!h || !e.target.closest(".fwholo") || e.target.closest("button, .fwbox")) return; pts.set(e.pointerId, gamePt(e)); if (pts.size === 1) moved = 0; pinch = 0; });
    addEventListener("pointermove", (e) => { const p = pts.get(e.pointerId), V = this._ov; if (!p || !V) return; const q = gamePt(e), dx = q.x - p.x, dy = q.y - p.y; p.x = q.x; p.y = q.y; moved += Math.abs(dx) + Math.abs(dy); if (pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) V.zoomBy(pinch / Math.max(1, d)); pinch = d; moved = 99; V.drag(dx / 2, dy / 2); } else if (moved > 8) V.drag(dx, dy); });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return; const d = pts.get(e.pointerId); pts.delete(e.pointerId); pinch = 0; if (pts.size || e.type !== "pointerup" || moved > 8 || !el() || !this._ov) return;
      if (this._ov.pl) return this.a_fwfast(); const f = this._ov.pickFl(d.x, d.y); if (f && f.id !== this._fw.fl) return this.a_fwflsel(f.id, 1); const i = this._ov.pick(d.x, d.y); if (i < 0) return; if (i === this._fw.sel && this.root.querySelector(".wbt .ord:not(.at):not(.off)")) return this.a_fword(); this.game.sound.play("click"); this.a_fwzone(i);
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up); this.root.addEventListener("wheel", (e) => { if (el() && this._ov && e.target.closest(".fwholo.orb")) { e.preventDefault(); this._ov.zoomBy(e.deltaY > 0 ? 1.12 : 0.89); } }, { passive: false });
  },
  _fwReset() { const u = this._fw; Object.assign(u, { report: null, confirmNew: false, confirmLeave: false, msg: "", appr: -1, pick: null, sel: -1, pro: 0, pay: null, fup: 0, fcall: 0, fsel: "", fl: -1 }); },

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
      FW.store(s); Object.assign(u, { fadeIn: true, sel: -1, pro: s.orb.flt ? 1 : 0, fup: 0, fcall: 0, fsel: "" });
      this.redraw(); if (s.orb.flt) this._fwPro();
    });
  },
  // ── 명령 ── 저장하고 글자를 다시 쓴다
  _fwDid(st, snd = "confirm") { FW.store(st); this.game.sound.play(snd); this._zKey = ""; this._fwOrbDom(true); },
  _fwOrb() { const st = FW.load(), O = st && st.orb; return O && !O.over && !(this._ov && this._ov.pl) ? [st, O, this._fw.sel] : []; },
  a_fwsup() { const [st, O, i] = this._fwOrb(); if (!O) return; const j = FW.sendSup(O, i); if (j < 0) return; this._fwSay(`${FW.zonesOf(O.p)[j].name}에서 지원을 보냈다`); this._fwDid(st); },
  a_fwscout() { const [st, O, i] = this._fwOrb(); if (!O) return; const q = FW.scout(O, i); if (!q) return; this._fwSay(q > 0 ? `${FW.zonesOf(O.p)[i].name} · 적 ${Math.round(FW.know(O, i).n + FW.know(O, i).f)}` : "정찰기가 들켜 돌아왔다"); this._fwDid(st, q > 0 ? "confirm" : "fail"); },
  a_fword(k) { const [st, O, i] = this._fwOrb(), f = O && FW.myFl(O).find((q) => q.id === this._fw.fl); if (!f || f.fix || !FW.orderTo(O, f, i, k || "")) return; const n = FW.myFl(O).find((q) => q.to < 0 && !q.fix); if (n) { this._fw.fl = n.id; this._ov.fsel = n.id; } this._fwDid(st); },
  a_fwoff() { const [st, O] = this._fwOrb(), f = O && FW.myFl(O).find((q) => q.id === this._fw.fl); if (!f) return; FW.clearTo(f); this._fwDid(st, "click"); },
  a_fwdeal() { const [st, O, i] = this._fwOrb(); if (!O) return; const w = O.Z[i].own; if (!FW.deal(st, w)) return; this._fwSay(`${FW.natBy(w).nat} · 동맹`); this._fwDid(st, "upgrade"); },
  a_fwform(k) { const [st, O] = this._fwOrb(); if (!O) return; O.form = k; this._fwDid(st, "click"); },
  a_fwflsel(v, keep) { const u = this._fw, O = FW.load().orb, f = FW.myFl(O).find((q) => q.id === +v); if (!f) return; u.fl = f.id; u.sel = f.at; this._ov.fsel = f.id; this._ov.sel = u.sel; if (!keep) this._ov.focus(f.at); this.game.sound.play("click"); this._zKey = ""; this._fwOrbDom(true); },
  a_fwnat(v) { const O = FW.load().orb, i = O.cap[+v]; if (i === undefined) return; this._ov.focus(i); this.game.sound.play("click"); this.a_fwzone(i); },
  a_fwwide() { this._ov.wide(); this.game.sound.play("click"); },
  a_fwfast() { this._ov.skip(); const st = FW.load(); this._zKey = ""; this._fwOrbDom(true); if (st.orb && st.orb.over) this._fwOrbEnd(st); },
  a_fwskip() { const [st, O] = this._fwOrb(); if (!O) return; FW.endTurn(O); this._fwTurn(st, O); },
  // 차례가 끝났다: 포인트를 넣고, 벌어진 일을 지도에서 보여 준다
  _fwTurn(st, O) { FW.fleetOf(st).bp += O.pt || 0; if (O.pt) this._fwSay(`전투 포인트 +${O.pt}`); this._ov.play(O.rep); this._fwDid(st); if (O.over && !this._ov.pl) this._fwOrbEnd(st); },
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
  // 드론 참전: 고른 땅의 싸움을 직접 치른다. 가는 함대가 없으면 가장 가까운 함대가 함께 간다
  a_fwgo() {
    const [st, O, i] = this._fwOrb(); if (!O) return; const why = FW.zoneBlock(O, i); if (why) return this._fwSay(why); FW.setWho(GP.PCHARS[GP.pilotChar()].who);
    FW.commit(O, i); const spec = FW.zoneSpec(st, i), d = FW.zonesOf(O.p)[i]; O.flt = spec.flt.id; O.last = FF.BASEFORM(O.form, FF.fleetById(O.flt)); O.in = i; FW.store(st);
    this.game.startSession({ mode: "fleetwar", map: fwMapId(O.p, d.k, i), difficulty: st.diff, title: d.name, fw: { p: O.p, zi: i, spec } });
  },
  // 모드가 돌려주는 결과: { res: win | lose | abort, zi, ratio }. 철수하면 차례는 그대로다
  fwZoneDone(rep) {
    const g = this.game; this.sel.mode = "fleetwar"; this._group = null; g.quit(); this.show("setup");
    const st = FW.load(), u = this._fwU(); if (!st || !st.orb) return this.redraw();
    const O = st.orb, end = rep && rep.res !== "abort"; u.fadeIn = true; u.pro = 0; if (rep) u.sel = rep.zi; if (rep && rep.B && rep.B.bp) { FW.fleetOf(st).bp += rep.B.bp; rep.B.bp = 0; }
    if (end) FW.zoneResult(O, rep.zi, rep.res, rep.ratio); else O.in = -1; FW.store(st); this.redraw(); if (end) this._fwTurn(st, O);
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
      if (u && u.fup) return this.a_fwupok();
      if (st && st.at >= 0 && !st.over && st.orb) return u.confirmLeave ? this.a_fwleaveno() : this.a_fwleave();
    }
    return back.apply(this, a);
  };
  // 일시정지 → 메인 메뉴로: 함대전 출격 중이면 철수(전황 화면으로)
  P.a_quit = function (...a) { const m = this.game.session && this.game.session.mode; if (m && m.abort && this.game.session.cfg.mode === "fleetwar") return m.abort(); return quit.apply(this, a); };
}
