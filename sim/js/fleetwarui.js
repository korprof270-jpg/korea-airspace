// 함대전 메뉴 화면 (ui.js 의 UI 클래스에 덧붙인다 — installFleetWar). ui.js 쪽은 카드 하나와 이 설치 호출만 둔다
//  · 태양계 전쟁(sel.mode === "fleetwar"): 태양계 전체가 3D 지도 하나다(fleetwarmap.js SolarView). 시간은 계속 흐르고, 멈춤 단추나 내 함대를 누르면 멈춘다
//      내 함대 옆 홀로그램 창에서 이동 · 공격 · 방어 · 매복 · 폭격을 고르면 갈 수 있는 칸이 밝아지고, 그 칸을 누르면 움직인다. 나머지 함대는 모두 스스로 움직인다
//      우리 편이 싸우는 곳은 [참전]으로 직접 치를 수 있다(modes/fleetwar.js). 기계제국 본거지를 무너뜨리면 승리하고 다음 전쟁은 더 어렵다
//  · 진행은 fleetwarcore.js 가 records 에 저장한다
import { gameRect, gamePt } from "./rotate.js";
import * as FW from "./fleetwarcore.js";
import * as FH from "./fleetform.js";
import * as GP from "./garage.js";
import { hdWants } from "./gfx.js";   // 실사 그래픽
import { Vector3 } from "../vendor/three.module.min.js";
import { SolarView, FleetView, WarView, mapBloom } from "./fleetwarmap.js";
import { fwMapId } from "./maps/fwzones.js";

const FF = FW.FF;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const OWNC = (o) => (o === 1 ? "#5fd8ff" : o === -1 ? "#ff7a62" : o ? FW.natBy(o).c : "#b8b2a4");
const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
const WHY = { core: "기계제국 본거지 함락", home: "우리 기지 함락", retreat: "포기", time: "시간 안에 본거지를 못 무너뜨렸다" };
const CMDT = { mv: "갈 곳을 누른다", at: "칠 곳을 누른다", def: "지킬 곳을 누른다", amb: "숨을 곳을 누른다", bom: "폭격할 곳을 누른다", go: "참전할 싸움을 누른다" }, MCOL = { mv: 0x7fe8ff, at: 0xff8a4a, def: 0x6fa8ff, amb: 0xc79cff, bom: 0xffc04a, go: 0xffe08a }, _pv = new Vector3();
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
.fwscr .zn{display:inline-block;min-width:17px;height:17px;line-height:17px;margin-right:5px;border-radius:50%;background:#5affa0;color:#02281a;font-style:normal;font-size:11px;font-weight:900;text-align:center;text-shadow:none}
.fwscr .mlab{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:1;font-size:10px;font-weight:800;color:#b9c6d2;text-shadow:0 0 5px #020611,0 1px 2px #020611;pointer-events:none;white-space:nowrap}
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
.fwscr .vrs.wd{left:8px;right:auto;top:auto;bottom:calc(env(safe-area-inset-bottom) + 8px);z-index:3}.fwscr.fwor .go.big.et{position:absolute;right:calc(env(safe-area-inset-right) + 10px);bottom:calc(env(safe-area-inset-bottom) + 10px);width:auto;min-height:52px;margin:0;padding:0 24px;font-size:18px;letter-spacing:.04em;z-index:4}.fwscr.fwor .et.sk{background:rgba(12,26,44,.92);color:#dff4ff;border-color:rgba(140,190,220,.5);font-size:15px}
.fwscr .hm{position:absolute;left:0;top:0;z-index:4;display:flex;gap:6px;align-items:flex-start}.fwscr .hm[hidden],.fwscr .rd[hidden]{display:none}.fwscr .hm::before{content:"";position:absolute;left:-34px;top:45%;width:32px;height:1.5px;background:linear-gradient(90deg,rgba(127,232,255,0),rgba(127,232,255,.8))}.fwscr .hm.lf{flex-direction:row-reverse}.fwscr .hm.lf::before{left:auto;right:-34px;background:linear-gradient(270deg,rgba(127,232,255,0),rgba(127,232,255,.8))}
.fwscr .hm>div,.fwscr .rd{border:1px solid rgba(127,232,255,.5);border-radius:6px;background:linear-gradient(180deg,rgba(10,62,88,.8),rgba(5,28,46,.84)),repeating-linear-gradient(180deg,rgba(127,232,255,.08) 0 1px,transparent 1px 4px)}.fwscr .hm>div{padding:6px;animation:hmin .3s ease-out both}@keyframes hmin{from{opacity:0}to{opacity:1}}.fwscr .hm h5{margin:0 2px 5px;font-size:13px;font-weight:900;color:#ffe2a0;white-space:nowrap;text-transform:none;letter-spacing:0}.fwscr .hm h5 u{display:block;height:4px;margin-top:4px;border-radius:2px;background:rgba(255,255,255,.16);text-decoration:none}.fwscr .hm h5 s{display:block;height:100%;border-radius:2px;background:#ffd060}.fwscr .hm p{margin:0 2px 5px;font-size:12px;font-weight:700;color:#cfeefa;line-height:1.35}
.fwscr .hm .c1{width:112px}.fwscr .hm .c2{width:206px;max-height:290px;overflow-y:auto}.fwscr .hm button{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;min-height:42px;margin-top:4px;padding:0 11px;border-radius:5px;border:1px solid rgba(127,232,255,.28);background:rgba(6,26,42,.72);color:#eafaff;font-size:15px;font-weight:900;text-align:left}.fwscr .hm .c2 button{font-size:13.5px}.fwscr .hm button b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fwscr .hm button em{flex:none;font-style:normal;font-size:12.5px;color:#cfe4f0}.fwscr .hm em.g{color:#8ff0b4}.fwscr .hm em.r{color:#ffab96}.fwscr .hm button.on{background:rgba(38,128,166,.85);border-color:#c9f6ff}.fwscr .hm button:disabled{opacity:.38}.fwscr .hm .dr{border-color:rgba(255,216,138,.6);color:#ffe6b0}.fwscr .hm .x{color:#b9cfdc}
.fwscr .rd{position:absolute;left:0;top:0;z-index:3;display:flex;gap:8px;align-items:center;max-width:min(270px,46%);padding:7px 10px;border-color:var(--c);pointer-events:none;opacity:0;transition:opacity .5s ease}.fwscr .rd.on{opacity:1}.fwscr .rd>i{flex:none;width:42px;height:42px;border-radius:5px}.fwscr .rd b{display:block;font-size:12px;font-weight:900;color:var(--c)}.fwscr .rd span{display:block;font-size:13px;font-weight:700;line-height:1.4;color:#f0fbff;word-break:keep-all}
.fwscr .nf{display:flex;flex-wrap:wrap;align-items:baseline;gap:1px 7px;padding:7px 0;border-top:1px solid rgba(255,255,255,.1);font-size:13.5px}.fwscr .nf b{font-weight:900}.fwscr .nf i{font-style:normal;font-size:12px;font-weight:800;color:var(--c)}.fwscr .nf em{margin-left:auto;font-style:normal;font-weight:900}.fwscr .nf small{flex-basis:100%;font-size:12px;font-weight:700;color:#a9c0d4}.fwscr .nf .sy{color:#d8e4ee}.fwscr .gh .orbm{color:#ffd24a;margin-left:3px}
.fwscr .plab,.fwscr .clab,.fwscr .ctag{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:1;pointer-events:none;text-align:center;white-space:nowrap;text-shadow:0 0 6px #020611,0 1px 2px #020611;line-height:1.2}
.fwscr .plab b{display:block;font-size:15px;font-weight:900;color:#fff}.fwscr .plab small{display:block;font-size:12px;font-weight:900}.fwscr .plab em{font-style:normal;display:inline-block;padding:1px 7px;border-radius:5px;background:rgba(4,12,22,.86);border:1.5px solid var(--c);color:#fff}.fwscr .plab.me em{background:#0f5f86}.fwscr .plab s{text-decoration:none;margin-left:4px;padding:1px 6px;border-radius:5px;background:#a8421c;color:#fff}.fwscr .plab i{display:flex;gap:1px;height:5px;margin:3px auto 1px;min-width:74px;border-radius:3px;overflow:hidden;background:#0a1420}.fwscr .plab i u{display:block}.fwscr .plab q{quotes:none;font-size:11.5px}.fwscr .cpl{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:2;pointer-events:none;white-space:nowrap;padding:3px 9px;border-radius:6px;background:rgba(4,12,22,.88);border:1.5px solid var(--c);color:#fff;font-size:13px;font-weight:900;animation:cpl 3.2s both}@keyframes cpl{0%,100%{opacity:0}16%,78%{opacity:1}}
.fwscr .bal{display:flex;align-items:center;gap:7px;flex:0 1 460px;min-width:0;font-size:12px;font-weight:900;white-space:nowrap}.fwscr .bal b.a{color:#8fe6ff}.fwscr .bal b.e{color:#ff9a86}.fwscr .bal i{flex:1;min-width:60px;display:flex;height:12px;border-radius:4px;overflow:hidden;background:#0a1420;border:1px solid rgba(160,200,230,.35)}.fwscr .bal u{display:block;height:100%;transition:width .8s}.fwscr .bal u.a{background:#35b8f0}.fwscr .bal u.n{background:#77808c}.fwscr .bal u.e{background:#e0523c}.fwscr .bal em{font-style:normal;font-size:13px;color:#ffe2a0}.fwscr .bal em.g{color:#8dffb0}.fwscr .bal em.r{color:#ff9a86}@media(max-width:760px){.fwscr .bal b{display:none}}.fwscr .clab{z-index:2;padding:3px 8px;border-radius:6px;background:rgba(4,14,26,.82);border:1px solid rgba(255,160,90,.5);font-size:13px}.fwscr .clab b{font-weight:900;color:#ffe2a0}.fwscr .clab b.g{color:#8dffb0}.fwscr .clab b.r{color:#ff9a86}.fwscr .clab i{font-style:normal;font-weight:900;color:#8dffb0;margin-left:5px}.fwscr .clab small{font-size:12px;font-weight:800;color:#cfe4f4;margin-left:5px}
.fwscr .ctag{z-index:2;padding:6px 11px;border-radius:7px;background:rgba(4,16,30,.86);border:1px solid rgba(127,232,255,.5)}.fwscr .ctag b{display:block;font-size:14px;font-weight:900;color:#fff}.fwscr .ctag span{display:block;font-size:12px;font-weight:800;color:#bfd8ea}
.fwscr .bmk{position:absolute;left:0;top:0;transform:translate(-999px,0);z-index:2;min-height:32px;padding:0 11px;border-radius:7px;border:1px solid rgba(255,150,110,.6);background:rgba(50,16,10,.82);color:#ffc9b4!important;font-size:12.5px;font-weight:900}.fwscr .bmk.me{min-height:40px;padding:0 15px;font-size:15px;border:1.5px solid #ffe2a8;background:rgba(120,74,12,.92);color:#fff2d4!important}.fwscr .bmk[hidden],.fwscr .wct[hidden],.fwscr .ctag[hidden],.fwscr .pkb[hidden]{display:none}
.fwscr .wct{position:absolute;left:calc(env(safe-area-inset-left) + 8px);bottom:calc(env(safe-area-inset-bottom) + 8px);z-index:3;display:flex;gap:6px}.fwscr .wct.r{left:auto;right:calc(env(safe-area-inset-right) + 8px)}.fwscr .wct button{min-height:46px;min-width:52px;padding:0 14px;border-radius:10px;border:1px solid rgba(140,190,220,.45);background:rgba(8,22,40,.86);font-size:15px;font-weight:900}.fwscr .wct .pz{min-width:96px}.fwscr .wct .pz.on{border-color:#ffe2a8;background:linear-gradient(180deg,#ffc861,#e08a1c);color:#1f1200}
.fwscr .pkb{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 8px);transform:translateX(-50%);z-index:4;display:flex;align-items:center;gap:12px;padding:5px 6px 5px 15px;border-radius:11px;border:1px solid rgba(127,232,255,.55);background:rgba(6,30,48,.92);white-space:nowrap}.fwscr .pkb b{font-size:15px;font-weight:900}.fwscr .pkb button{min-height:42px;padding:0 16px;border-radius:8px;border:1px solid rgba(140,190,220,.45);background:rgba(10,24,48,.9);font-weight:900;font-size:14px}
.fwscr .wnt{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:3;padding:7px 16px;border-radius:9px;background:rgba(4,14,26,.88);border:1px solid rgba(140,190,220,.4);font-size:14px;font-weight:900;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .4s}.fwscr .wnt.on{opacity:1}.fwscr .wnt.g{color:#9df0ff}.fwscr .wnt.r{color:#ffab98;border-color:rgba(255,120,90,.55)}
.fwscr .tg.land{display:flex;align-items:center;gap:5px}.fwscr .tg.land i{width:9px;height:9px;border-radius:2px;background:#5fd8ff}.fwscr .tg.land i.e{background:#ff7a62;margin-left:5px}.fwscr .hm.ot::before,.fwscr .hm.ot::after{display:none}.fwscr .hm .op{display:block!important;min-height:44px;padding:6px 10px!important;margin:0!important;border:0!important;background:none!important}
@container fw (max-height:420px){.fwscr .hm button{min-height:36px;margin-top:3px}.fwscr .hm h5{margin-bottom:2px}.fwscr .hm .c2{max-height:286px}.fwscr .nats button{min-height:30px;padding:0 6px}.fwscr.fwor .go.big.et{min-height:46px}}
@container fw (max-height:420px){.fwscr.fwmp .sinf{display:none}.fwscr.fwmp .fwside{gap:4px}.fwscr.fwmp .go.big{min-height:36px;padding:4px}.fwscr.fwmp .go.cmd{min-height:40px;padding:5px}.fwscr .sinf{font-size:12px}.fwscr .sinf h6{margin:2px 0 0}.fwscr .sinf p{margin:2px 0 0;font-size:11.5px;line-height:1.3}.fwscr.fwbd .go.big{min-height:46px}.fwscr.fwbd .go.cmd{min-height:44px}.fwscr.fwfl .fwside{gap:4px;padding-top:7px}.fwscr .st4{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}.fwscr .st4 .br{gap:5px}.fwscr .st4 .br span{width:26px}.fwscr .st4 .br b{width:18px}.fwscr .st4 .br button{width:38px}.fwscr.fwfl .fwl{padding-top:7px;padding-bottom:7px}.fwscr .ftb{min-height:40px;font-size:13px}.fwscr .fsay{font-size:12px;padding:5px 12px}.fwscr .br{min-height:19px;font-size:12px}.fwscr .br b{font-size:13px}.fwscr .fsc h6{margin:3px 0 1px}.fwscr .br button{height:30px;margin:1px 0}.fwscr .go.pick{min-height:44px}.fwscr.fwbd .fwside{gap:4px;padding-top:4px}.fwscr .fm{min-height:42px}.fwscr.fwbd .go.big{min-height:46px}.fwscr .go.cmd{min-height:42px}}
@container fw (max-width:620px){.fwscr.fwor .fwside{width:auto;max-height:52%}.fwscr .fwb{flex-direction:column}.fwscr .fwside{width:auto;max-height:42%;border-left:0;border-top:1px solid var(--ln)}.fwscr .tg.opt{display:none}}
@container fw (max-height:560px){.fwscr .actg{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:3px;margin:3px 0}.fwscr .actg .uph{grid-row:1;grid-column:1/5}.fwscr .actg button{flex-direction:column;justify-content:center;gap:1px;padding:3px 2px;min-height:46px;text-align:center}.fwscr .actg button b{font-size:11px;white-space:normal;word-break:keep-all;line-height:1.15}.fwscr .actg button em{font-size:12px}.fwscr .actg:has(.uph) button{grid-row:2}}
@container fw (max-height:560px){.fwscr .upg{grid-template-columns:repeat(4,minmax(0,1fr));margin-top:4px;gap:3px}.fwscr .uph{grid-column:1/-1}.fwscr .uph b{font-size:15px}.fwscr .up{grid-template-columns:1fr;padding:4px 5px;text-align:center;min-height:48px;gap:2px}.fwscr .up span{display:none}.fwscr .up b{font-size:12px}.fwscr .up em{grid-column:1;grid-row:auto;font-size:14px}.fwscr .up u{grid-column:1}.fwscr .mpl{gap:3px 8px}}
@container fw (max-height:420px){.fwscr .hp{padding:5px 8px}.fwscr .hp span{font-size:11px}.fwscr .zlab{font-size:11px}.fwscr .zlab small{display:none}}
`;

function partsLeft() { const out = []; for (const slot of GP.SLOTS) for (const [v, V] of Object.entries(GP.PARTS[slot].variants)) if (V.price > 0 && !GP.variantOwns(slot, v)) out.push({ slot, v, name: V.name, tag: V.tag || "", sn: GP.PARTS[slot].short }); return out; }

const T = {
  _fwState() { return FW.load(); },
  _fwU() { return this._fw || (this._fw = { report: null, confirmLeave: false, msg: "", sel: -1, saveT: 0, domT: 0, pick: null, mn: 0, mo: 0, sub: "", sp: 1, pz: 0, rn: [null, null], rt: [1, 2] }); },
  _fwHead(inner, back = "back") { return `<div class="fwh"><button class="bk" data-a="${back}" aria-label="뒤로">←</button>${inner}</div>`; },
  _fwMsg() { const u = this._fw; return u.msg && performance.now() - u.msgT < 2400 ? `<div class="fwmsg">${esc(u.msg)}</div>` : ""; },
  _fwSay(msg) { const u = this._fw; if (!msg) return true; u.msg = msg; u.msgT = performance.now(); const h = this.root.querySelector(".fwholo"); if (h) { let e = h.querySelector(".fwmsg"); if (!e) { e = document.createElement("div"); e.className = "fwmsg"; h.appendChild(e); } e.textContent = msg; clearTimeout(u.msgTm); u.msgTm = setTimeout(() => { if (e.isConnected) e.remove(); }, 2400); } return false; },

  // ── 태양계 전쟁 ── 저장된 전쟁이 있으면 이어서, 없으면 새로 연다. 함대를 고르면 지도로 들어간다
  s_fleetwar() {
    const u = this._fwU(); let st = this._fwState(); if (!st) st = FW.newState(FW.DEFAULT_DIFF); if (!st.orb && !u.report && !st.part) { FW.enter(st); FW.store(st); }
    this._pLab = null; if (st.orb && !st.orb.flt || u.fup) return this._fwFleets(st); return this._fwWarHtml(st, u);
  },
  _fwWarHtml(st, u) {
    const O = st.orb || (this._ov && this._ov.O), q = this.game.q; this._fwOrbInput(); this._zKey = ""; this._hm = this._rd = this._bx = this._cl = this._cpl = this._bm = this._tg = null; u.domT = 0; u.rn = [null, null]; u.rt = [0.6, 1.8];
    if (O) { if (!this._ov) this._ov = new SolarView(); if (this._ov.O !== O) { this._ov.set(O); u.mn = 0; u.sub = ""; u.sel = -1; } this._ov.sel = u.sel; }
    const N = (n, h) => Array.from({ length: n }, () => h).join(""), labs = FW.PNAME.map((n, i) => `<div class="plab" data-p="${i}"><b>${n}</b><small></small></div>`).join("");
    const ov = u.report ? this._fwReport(u.report) : st.part ? this._fwPartPick(u) : u.confirmLeave ? `<div class="fwov"><div class="fwbox"><h3>나가기</h3><p>전쟁은 지금 이대로 멈춰 있다. 나중에 이어서 할 수 있다.</p><div class="btns"><button data-a="fwleaveno">계속</button><button data-a="fwgive">포기</button><button class="pri" data-a="fwout">나간다</button></div></div></div>` : u.ros && O ? this._fwRoster(O, u.ros) : "";
    return `<div class="screen fwscr fwor${hdWants() ? " hd" : ""}"><style>${CSS}</style>${this._fwHead(`<h2>태양계 전쟁<small>${O ? O.lv : st.wl}차</small></h2>${st.orb ? `<span class="tg tm">남은 <b class="orbt"></b></span><div class="bal"><b class="a"></b><i><u class="a"></u><u class="n"></u><u class="e"></u></i><b class="e"></b><em></em></div>` : ""}<span class="sp"></span>${st.orb ? `<button class="gh" data-a="fwupgo">함대 강화 <b class="orbm"></b></button>` : ""}`, "fwleave")}
      <div class="fwb"><div class="fwl"><div class="fwholo orb">${labs}${N(9, `<div class="clab"></div>`)}${N(4, `<div class="cpl"></div>`)}${N(6, `<button class="bmk" data-a="fwgo" hidden></button>`)}<div class="ctag" hidden></div><div class="nats"></div><div class="rd" hidden></div><div class="rd" hidden></div><div class="hm" hidden></div><div class="pkb" hidden></div><div class="wnt"></div>
      <div class="wct" ${st.orb ? "" : "hidden"}><button data-a="fwwide" class="vw">전체 보기</button></div><div class="wct r" ${st.orb ? "" : "hidden"}><button data-a="fwspd" class="spd"></button><button data-a="fwpz" class="pz"></button></div>${this._fwMsg()}</div></div></div>${ov}</div>`;
  },
  // 지금 시간이 흐르는가
  _fwRun() { const u = this._fw; return !(u.pz || u.mn >= 0 && !u.sub && u.mo || u.sub || u.report || u.confirmLeave || u.ros); },
  // 글자 갱신 (0.3초마다)
  _fwOrbDom(force) {
    const st = FW.load(), O = st && st.orb, u = this._fw, V = this._ov, el = this.root.querySelector(".fwor"); if (!O || !V || !el) return; const C = V.C, T = (s, t) => { const e = el.querySelector(s); if (e && e._t !== t) { e._t = t; e.textContent = t; } };
    T(".orbt", clock(FW.WAR_T - O.t)); { const s = FW.sway(O), b = el.querySelector(".bal"), W = Math.max(1, s.a + s.n + s.e); T(".bal b.a", `우리 ${s.me.l}곳 · ${s.me.f}함대`); T(".bal b.e", `기계제국 ${s.en.l}곳 · ${s.en.f}함대`); T(".bal em", `${s.w}${s.tr > 0 ? " ▲" : s.tr < 0 ? " ▼" : ""}`); b.querySelector("em").className = s.w === "우세" ? "g" : s.w === "열세" ? "r" : ""; for (const k of ["a", "n", "e"]) b.querySelector("u." + k).style.width = `${(s[k] / W * 100).toFixed(1)}%`; } T(".orbm", Math.floor(FW.fleetOf(st).bp)); T(".vw", V.dT > 76 ? "내 함대" : "전체 보기"); T(".spd", `×${u.sp || 1}`); T(".pz", u.pz ? "▶ 계속" : "❚❚ 멈춤"); el.querySelector(".pz").classList.toggle("on", !!u.pz);
    const L = this._pLab || (this._pLab = [...el.querySelectorAll(".plab")]); V.M.P.forEach((P, i) => {   // 행성 이름표: 주인의 깃발 색 · 지역을 누가 몇 칸 쥐었는지 · 싸우는 중인지
      const q = FW.planetOwn(O, i), w = q.top, hq = Object.keys(O.cap).find((k) => C[O.cap[k]].p === i), bt = O.bt.some((b) => b.cs.some((c) => C[c].p === i)), t = q.A.map((a) => a.o + ":" + a.n).join() + "|" + hq + "|" + bt; if (L[i]._t === t) return; L[i]._t = t; L[i]._w = 0; L[i].style.setProperty("--c", OWNC(w)); L[i].classList.toggle("me", w === 1); const wn = hq === "1" ? "우리 기지" : hq === "-1" ? "기계제국 본거지" : w === 1 ? "우리 땅" : w ? FW.ownN(w) + " 땅" : q.A[0].o || q.A[1] ? "쟁탈 중" : "빈 땅";
      L[i].querySelector("small").innerHTML = `<em>${wn}</em>${bt ? `<s>교전</s>` : ""}<i>${q.A.map((a) => `<u style="flex:${a.n};background:${OWNC(a.o)}"></u>`).join("")}</i>${q.A.length > 1 ? `<q>${q.A.filter((a) => a.o).slice(0, 3).map((a) => `<b style="color:${OWNC(a.o)}">${FW.ownN(a.o)} ${a.n}</b>`).join(" · ")}</q>` : ""}`; });
    // 누른 칸
    const tg = this._tg || (this._tg = el.querySelector(".ctag")), i = u.sel; if (i >= 0 && !u.sub) { const z = O.Z[i], c = C[i], F = O.F.filter((f) => !f.fix && f.c === i && FW.seeF(O, f)), N = FW.natBy(z.own), t = `<b>${esc(c.name)}</b><span>${O.cap[z.own] === i ? (z.own === 1 ? "우리 기지" : z.own === -1 ? "기계제국 본거지" : `${N.s2} 수도`) : z.own === 1 ? "우리 땅" : z.own === -1 ? "기계제국" : N ? `${N.s2} · ${FW.relS(O, z.own)}` : "빈 공간"}${c.p >= 0 && z.own ? O.vs[i] ? ` · 수비 ${Math.max(1, Math.round(z.n))}` : " · 안 보인다" : ""}</span>${F.map((f) => `<span style="color:${OWNC(f.own)}">${esc(f.nm)} ${Math.round(f.n / f.m * 100)}%</span>`).join("")}`; if (tg._t !== t) { tg._t = t; tg.innerHTML = t; tg._w = 0; } tg.hidden = false; } else tg.hidden = true;
    const f = FW.myF(O), od = FW.orderOf(O), key = [u.mn, u.mo, u.sub, f && Math.ceil(f.fix), f && Math.round(f.n / f.m * 20), od && od.k + od.i + Math.ceil(od.t), O.bt.filter((b) => b.me).length, ...O.nats.map((k) => k + FW.relS(O, k))].join("|"); if (!force && this._zKey === key) return; this._zKey = key;
    el.querySelector(".nats").innerHTML = O.nats.map((k) => { const N = FW.natBy(k), s = FW.relS(O, k); return `<button data-a="fwnat" data-v="${k}" style="--c:${N.c}" class="${s === "동맹" ? "al" : s === "적대" ? "en" : ""}"><i></i>${N.s2}<b>${s}</b></button>`; }).join(""); this._bx = null; this._fwMenu(O, f, od, el);
  },
  // ── 함대 옆 홀로그램 명령창 ── 명령을 누르면 갈 수 있는 칸이 밝아진다. 그 칸을 누르면 끝
  _fwMenu(O, f, od, el) {
    const u = this._fw, h = el.querySelector(".hm"), pb = el.querySelector(".pkb"), V = this._ov, on = f && u.mn >= 0 && !u.sub && !O.over; h.hidden = !on; h._w = 0; pb.hidden = !u.sub; V.arc = u.sub === "at"; if (!u.sub) V.mark = null;
    if (u.sub) { pb.innerHTML = `<b>${CMDT[u.sub]}</b><button data-a="fwcmd" data-v="${u.sub}">취소</button>`; return; } if (!on) return;
    if (f.fix) { h.innerHTML = `<div class="c1"><h5>${esc(f.nm)}</h5><p>다시 꾸리는 중 · ${Math.ceil(f.fix)}초</p></div>`; return; } const bar = `<h5>${esc(f.nm)}<u><s style="width:${Math.round(f.n / f.m * 100)}%"></s></u></h5>`, now = od ? `<p>${FW.CMD[od.k]}${od.t > 0.5 ? ` · ${Math.ceil(od.t)}초` : ""}</p>` : f.tg >= 0 ? `<p>교전 중</p>` : "";
    if (!u.mo) { h.innerHTML = `<div class="c1"><button data-a="fwopen" class="op">${bar}${now || "<p>명령</p>"}</button></div>`; return; }
    h.innerHTML = `<div class="c1">${bar}${now}${Object.entries(FW.CMD).map(([k, n]) => `<button data-a="fwcmd" data-v="${k}" ${FW.targets(O, k).length ? "" : "disabled"}>${n}</button>`).join("")}<button data-a="fwcmd" data-v="go" class="dr" ${O.bt.some((b) => b.me) ? "" : "disabled"}>참전</button>${od ? `<button data-a="fwoff" class="x">멈추기</button>` : ""}</div>`;
  },
  a_fwopen() { const u = this._fw; u.mo = 1; u.mn = 0; u.sel = this._ov.sel = -1; this.game.sound.play("click"); this._zKey = ""; this._fwOrbDom(true); },
  a_fwcmd(k) {
    const u = this._fw, V = this._ov, [, O] = this._fwOrb(); if (!O) return; this.game.sound.play("click"); if (u.sub === k) { u.sub = ""; u.mo = 0; u.tl = null; this._zKey = ""; return this._fwOrbDom(true); }
    const T = FW.targets(O, k); if (!T.length) return; if (k === "go" && T.length === 1) return this.a_fwgo(T[0].i); u.sub = k; u.tl = T; V.mark = new Map(T.map((q) => [q.i, q.t === undefined ? 1 : 1 - 0.7 * q.t / 48])); V.mc.set(MCOL[k]); if (k !== "go") V.follow(Math.max(V.dT, k === "bom" ? 24 : 32)); else V.wide(); V.elT = Math.max(V.elT, 0.8); this._zKey = ""; this._fwOrbDom(true);
  },
  _fwPick(i) { const [st, O] = this._fwOrb(), u = this._fw, V = this._ov; if (!O) return; if (u.sub === "go") { u.sub = ""; return this.a_fwgo(i); } if (!FW.command(O, u.sub, i)) return; u.sub = ""; u.mo = 0; u.tl = null; u.sel = V.sel = -1; V.follow(Math.min(V.dT, 30)); FW.store(st); this.game.sound.play("confirm"); this._zKey = ""; this._fwOrbDom(true); },
  a_fwoff() { const [st, O] = this._fwOrb(); if (!O) return; FW.undo(O); this._fw.mo = 0; FW.store(st); this.game.sound.play("click"); this._zKey = ""; this._fwOrbDom(true); },
  a_fwpz() { const u = this._fw; u.pz = u.pz ? 0 : 1; if (!u.pz) { u.mo = 0; u.sub = ""; } this.game.sound.play("click"); this._zKey = ""; this._fwOrbDom(true); },
  a_fwspd() { const u = this._fw; u.sp = (u.sp || 1) % 3 + 1; this.game.sound.play("click"); this._fwOrbDom(); },
  // ── 지도 위 통신 ── 말하는 함대 옆에 홀로그램으로 뜬다. 지휘관 한마디는 내 함대 옆에, 주변 함대는 하나씩 이어서
  _fwRadioFrame(dt, orb, r) {
    const u = this._fw, V = this._ov, O = V.O, R = this._rd || (this._rd = [...orb.querySelectorAll(".rd")]), o = {}, box = (this._pn = []); if (R.length < 2) return; if (this._hm && !this._hm.hidden && this._hm._b) box.push(this._hm._b);
    if (!this._bx) this._bx = [".wct", ".wct.r", ".nats"].map((s) => { const q = gameRect(orb.querySelector(s)); return { x: q.left - r.left, y: q.top - r.top, w: q.width, h: q.height }; }); box.push(...this._bx); const f0 = FW.myF(O); if (f0) { V.flScr(f0, o); if (o.on) { const g = V.gap() * 0.8; box.push({ x: o.x - r.left - g, y: o.y - r.top - g * 0.7, w: g * 2, h: g * 1.3 }); } }
    R.forEach((e, k) => {
      if (u.report || u.confirmLeave || u.sub) { e.hidden = true; if (u.rn[k]) u.rt[k] = 0; return; } if (u.rn[k]) e.hidden = false; u.rt[k] -= dt;
      if (u.rt[k] <= 0) { if (u.rn[k]) { u.rn[k] = null; u.rt[k] = 0.8; e.classList.remove("on"); } else { const j = O.msg.findIndex((q) => !!q.me === !k), q = j >= 0 ? O.msg.splice(j, 1)[0] : null, g = q && O.F.find((f) => f.id === q.f); if (q && g && O.t - q.at < 40) { u.rn[k] = q; u.rt[k] = 3.2 + q.t.length * 0.1; const c = g.own > 1 ? FW.natBy(g.own).c : g.auto ? "#5fd8ff" : "#ffd98a"; e.hidden = false; e.style.setProperty("--c", c); e.innerHTML = q.me ? `<i style="${FH.faceCss(FH.heroById("harin"))}"></i><div><b>${SPK.c}</b><span>${esc(q.t)}</span></div>` : `<div><b>${esc(q.who)}</b><span>${esc(q.t)}</span></div>`; e._c = undefined; e._w = e.offsetWidth; e._h = e.offsetHeight; e.classList.add("on"); } else u.rt[k] = 0.4; } }
      const q = u.rn[k], g = q && O.F.find((f) => f.id === q.f); if (!g) return; V.flScr(g, o); const x = o.x - r.left, y = o.y - r.top, off = !o.on || x < -30 || x > r.width + 30 || y < -20 || y > r.height + 20;
      // 자리: 함대 위가 먼저고, 명령창이나 단추와 겹치면 그 둘레의 빈자리로 간다. 한번 고른 자리는 막히지 않는 한 지킨다
      const w = e._w, h = e._h, m = this._hm && !this._hm.hidden && this._hm._b, gp = V.gap(), D = [[8, 8], [r.width / 2 - w / 2, 8], [8, r.height - h - 60], [r.width - w - 8, 46]], C = off ? D : [[x - w / 2, y - h - gp], [x - w / 2, y + gp]]; if (!off && m) C.push([m.x + m.w + 8, m.y], [m.x - w - 8, m.y], [m.x + m.w + 8, m.y + m.h - h], [m.x - w - 8, m.y + m.h - h]); if (!off) C.push(...D);
      const fit = (c) => ({ x: Math.max(6, Math.min(r.width - w - 6, c[0])), y: Math.max(6, Math.min(r.height - h - 6, c[1])), w, h }), free = (q) => !box.some((b) => q.x < b.x + b.w + 4 && b.x < q.x + w + 4 && q.y < b.y + b.h + 4 && b.y < q.y + h + 4); if (e._o !== off) { e._o = off; e._c = undefined; } let n = e._c; if (n === undefined || !C[n] || !free(fit(C[n]))) n = C.findIndex((c) => free(fit(c))); e._c = n < 0 ? undefined : n; const B = fit(C[Math.max(0, n)]); box.push(B); e.style.transform = `translate(${Math.round(B.x)}px,${Math.round(B.y)}px)`;
    });
  },
  _fwMenuFrame(orb, r) {
    const h = this._hm || (this._hm = orb.querySelector(".hm")); if (!h || h.hidden) return; const f = FW.myF(this._ov.O), o = {}; if (!f) return; this._ov.flScr(f, o); if (!h._w) { h._w = h.offsetWidth; h._h = h.offsetHeight; } const out = f.fix || !o.on || f.tg >= 0 && !this._fw.mo; if (out) { o.x = r.left + r.width / 2 - h._w / 2; o.y = r.bottom - h._h * 0.55 - 8; }   // 싸우는 동안에는 전장을 가리지 않게 아래로 비켜 있는다
    const x = o.x - r.left, y = o.y - r.top, G = out ? 0 : this._ov.gap(), L = x + G + h._w > r.width - 6, X = Math.max(6, Math.min(r.width - h._w - 6, L ? x - G - h._w : x + G)), Y = Math.max(6, Math.min(r.height - h._h - 6, y - h._h * 0.45)); if (h._l !== L) { h._l = L; h.classList.toggle("lf", L); } if (h._u !== out) { h._u = out; h.classList.toggle("ot", out); } h._b = { x: X, y: Y, w: h._w, h: h._h }; h.style.transform = `translate(${Math.round(X)}px,${Math.round(Y)}px)`;
  },
  // 지도 위 이름표: 행성 이름 · 싸움 표시 · 고를 수 있는 적의 승산 · 누른 칸
  _fwLabels(orb, r) {
    const V = this._ov, O = V.O, u = this._fw, o = {}, rc = (this._pn || []).slice(), put = (e, w, h, x, y, must) => { const X = Math.max(w / 2 + 3, Math.min(r.width - w / 2 - 3, x)), Y = Math.max(h + 3, Math.min(r.height - 3, y)); const hit = !must && rc.some((b) => X + w / 2 > b.x && X - w / 2 < b.x + b.w && Y > b.y && Y - h < b.y + b.h); if (hit) return false; rc.push({ x: X - w / 2, y: Y - h, w, h }); e.style.transform = `translate(${Math.round(X)}px,${Math.round(Y)}px) translate(-50%,-100%)`; return true; }, off = (e) => { if (e._f !== 1) { e.style.transform = "translate(-999px,0)"; e._f = 1; } }, size = (e) => { if (!e._w) { e._w = e.offsetWidth || 40; e._h = e.offsetHeight || 18; } }, seen = () => o.on && o.x > r.left && o.x < r.right && o.y > r.top && o.y < r.bottom;
    const tg = this._tg; if (tg && !tg.hidden && u.sel >= 0) { V.project(u.sel, o, 1.1); size(tg); if (seen()) { put(tg, tg._w, tg._h, o.x - r.left, o.y - r.top, true); tg._f = 0; } else off(tg); }
    const B = this._bm || (this._bm = [...orb.querySelectorAll(".bmk")]), L = u.sub && u.sub !== "go" ? [] : O.bt.filter((b) => b.see || b.me).sort((a, b) => b.me - a.me || a.t0 - b.t0); B.forEach((e, k) => { const b = L[k]; if (!b) { e.hidden = true; return; } e.hidden = false; const t = b.me ? "참전" : "교전"; if (e._t !== t) { e._t = t; e.textContent = t; e.className = "bmk" + (b.me ? " me" : ""); e._w = 0; } e.dataset.v = b.i; size(e); V.project(b.i, o, 1.5); const m = this._hm && !this._hm.hidden && this._hm._b, f = m && FW.myF(O); if (m && !u.mo && f.tg >= 0 && b.f.includes(f.id)) { o.on = true; o.x = r.left + m.x + m.w + e._w / 2 + 8; o.y = r.top + m.y + (m.h + e._h) / 2; } if (seen() && put(e, e._w, e._h, o.x - r.left, o.y - r.top, b.me)) e._f = 0; else off(e); });
    const C = this._cl || (this._cl = [...orb.querySelectorAll(".clab")]), T = u.sub === "at" || u.sub === "bom" ? (u.tl || []).slice().sort((a, b) => !!a.war - !!b.war || a.t - b.t).slice(0, 9) : []; C.forEach((e, k) => { const q = T[k]; if (!q) return off(e); const s = u.sub === "at" ? `<b class="${q.war ? "r" : q.r >= 1.25 ? "g" : q.r < 0.85 ? "r" : ""}">${q.war ? `${FW.natBy(q.war).s2} 땅` : FW.oddsN(q.r)}</b>${q.sd ? `<i>${FW.FLN[q.sd]}</i>` : ""}<small>${Math.ceil(q.t)}초</small>` : `<small>${Math.ceil(q.t)}초</small>`; if (e._t !== s) { e._t = s; e.innerHTML = s; e._w = 0; } size(e); V.project(q.i, o, 0.9); if (seen() && put(e, e._w, e._h, o.x - r.left, o.y - r.top)) e._f = 0; else off(e); });
    // 방금 점령한 곳: 누가 차지했는지 그 자리에 잠깐 뜬다
    { const Q = V.capq || [], K = this._cpl || (this._cpl = [...orb.querySelectorAll(".cpl")]), now = performance.now(); if (Q.length > 8) Q.splice(0, Q.length - 8); K.forEach((e) => { if (!orb.contains(e)) return; if (e._e && now > e._e) { e._e = 0; off(e); } if (!e._e && Q.length) { const q = Q.shift(); e._e = now + 3200; e._c = q.c; e.style.setProperty("--c", OWNC(q.own)); e.textContent = `${FW.ownN(q.own)} 점령`; e._w = 0; e.style.animation = "none"; void e.offsetWidth; e.style.animation = ""; } if (!e._e) return; size(e); V.project(e._c, o, 0.8); if (seen() && put(e, e._w, e._h, o.x - r.left, o.y - r.top)) e._f = 0; else off(e); }); }
    const P = this._pLab || []; for (const e of P) { const p = V.M.P[+e.dataset.p]; _pv.set(p.pos[0], p.r + 0.5, p.pos[2]); if (V.el < -0.1) _pv.y = -p.r - 0.5; V.scr(_pv, o, 0.9); size(e); if (V.d > 15 && seen() && put(e, e._w, e._h, o.x - r.left, o.y - r.top)) e._f = 0; else off(e); }
  },
  // 나라 이름표를 누르면: 그 나라가 거느린 함대들
  _fwRoster(O, k) {
    const N = FW.natBy(k), all = O.F.filter((f) => f.own === k), row = (f) => { const T = FF.ROLES[f.r], see = FW.seeF(O, f); return `<div class="nf"><b>${esc(f.nm)}</b><i>${T.n}</i><em>${f.fix ? "수리 중" : see ? `${Math.max(1, Math.round(f.n / f.m * f.sh))}/${f.sh}척` : `${f.sh}척`}</em><small>${["공격", "방어", "기동", "훈련"].map((n, j) => `${n} ${Math.max(1, Math.round(f.st["adst"[j]]))}`).join(" · ")}</small><small class="sy">${T.say}</small></div>`; };
    return `<div class="fwov"><div class="fwbox ros" style="--c:${N.c}"><h3 style="color:${N.c}">${N.nat}</h3><p>${FW.relS(O, k)} · 함대 ${all.length}개 · 함선 ${all.reduce((a, f) => a + f.sh, 0)}척<br>${N.say}.</p>${all.map(row).join("")}<div class="btns"><button class="pri" data-a="fwrosx">닫기</button></div></div></div>`;
  },
  a_fwrosx() { this._fw.ros = 0; this.redraw(); },
  a_fwnat(v) { const O = FW.load().orb, i = O.cap[+v]; if (i === undefined) return; this._ov.focus(i, 24); this._fw.ros = +v; this.game.sound.play("click"); this.redraw(); },
  // ── 우리 함대: 행성에 들어설 때 고르고(pick), 포인트로 능력치를 하나씩 올린다(up) ──
  _fwFlId(st) { const f = FF.fsOf(st), m = st.orb && FW.myF(st.orb); return m ? m.fl : this._fw.fsel || f.last || "pole"; },
  _fwFleets(st) {
    const u = this._fw, O = st.orb, md = O && O.flt ? "up" : "pick", id = this._fwFlId(st), S = FF.statOf(st, id), F = FF.fleetById(id), W = FW.fleetOf(st, id), G = F.sig, B = FF.FORM[G.form]; this._fwBrdInput();
    if (!this._fv) this._fv = new FleetView(); this._fv.show(F, S);
    const pc = (v) => `${v < 0 ? "−" : "+"}${Math.abs(Math.round(v * 100))}%`, row = (n, w, t, neg, ex = "") => `<div class="br${neg ? " neg" : ""}"><span>${n}</span><i><s style="width:${Math.max(3, Math.min(100, w * 100))}%"></s></i><b>${t}</b>${ex}</div>`;
    const ft = [["화력", B.g + (G.g || 0)], ["방어", B.d + (G.d || 0)], ["속도", B.v + (G.v || 0)]].map(([n, v]) => row(n, Math.abs(v) / 0.45, pc(v), v < 0));
    if (F.rng) ft.push(row("사거리", (F.rng - 1) / 0.45, pc(F.rng - 1))); if (F.hang) ft.push(row("전투기", (F.hang - 1) / 0.45, pc(F.hang - 1))); if (F.dodge) ft.push(row("회피", F.dodge / 0.45, pc(F.dodge)));
    for (const [k, v] of Object.entries(G.sh || {})) ft.push(row(FW.CL[k] ? FW.CL[k].name : k === "sup" ? "지원함" : FW.ROLE[k].name, v / 2.2, `×${v}`));
    const KS = [["a", "atk"], ["d", "def"], ["s", "spd"], ["t", "trn"]].map(([k, q]) => { const why = FW.canUp(st, q, id); return `<div class="br"><span>${FW.UPG[q].n}</span><i><s style="width:${Math.min(100, F[k] / 30 * 100)}%"></s><s class="ad" style="width:${W.lv[q] / 30 * 100}%"></s></i><b>${F[k] + W.lv[q]}</b><button data-a="fwup" data-v="${q}" ${why ? "disabled" : ""} aria-label="${FW.UPG[q].n} 올리기">${why === "최대" ? "최대" : `+1<small>${FW.upCost(st, q, id)}</small>`}</button></div>`; }).join("");
    const T = md === "pick" ? FF.FLEETS : [];
    return `<div class="screen fwscr fwfl${hdWants() ? " hd" : ""}" style="--k:${F.c}"><style>${CSS}</style>${this._fwHead(`<h2>${{ pick: "내 함대", up: "함대 강화" }[md]}</h2><span class="tg gold">전투 포인트 <b>${Math.floor(W.bp)}</b></span><span class="sp"></span>`, md === "pick" ? "fwout" : "fwupok")}
      <div class="fwb"><div class="fwl"><div class="fwholo flv"><div class="fcap"><b>${F.n}</b><span>고유 대형 ${B.ic} ${G.n} · ${B.n} 바탕</span></div><div class="fsay">${F.say}.<br>${G.tip}.</div></div></div>
      <div class="fwside">${T.length > 1 ? `<div class="ftabs">${T.map((q) => `<button class="ftb${q.id === id ? " on" : ""}" style="--k:${q.c}" data-a="fwfl" data-v="${q.id}">${q.n.replace(" 함대", "")}</button>`).join("")}</div>` : ""}<div class="fsc"><h6>능력치 · 전쟁이 끝나도 그대로 남는다</h6><div class="st4">${KS}</div><h6>고유 대형 · 특징</h6>${ft.join("")}</div>
      <button class="go pick" data-a="${md === "up" ? "fwupok" : "fwflok"}">${md === "up" ? "완료" : "이 함대와 출발"}</button></div></div></div>`;
  },
  a_fwfl(v) { this._fw.fsel = v; this.redraw(); },
  a_fwup(k) { const st = FW.load(); if (!st || !st.orb) return; if (FW.buyUp(st, k, null, this._fwFlId(st))) { FW.store(st); this.game.sound.play("upgrade"); } this.redraw(); },
  a_fwupgo() { this._fw.fup = 1; this.redraw(); },
  a_fwupok() { this._fw.fup = 0; this.redraw(); },
  a_fwflok() { const st = FW.load(), u = this._fw; if (!st || !st.orb) return; const f = FF.fsOf(st); f.last = this._fwFlId(st); FW.pickFleet(st, f.last); FW.store(st); Object.assign(u, { sel: -1, mo: 0, sub: "", pz: 0, cine: 0 }); this.game.sound.play("confirm"); this.redraw(); },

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
    const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="fwov"><div class="fwbox"><h3 style="color:${r.win ? "#7fe6ff" : "#ff9a8a"}">${r.lv}차 전쟁 ${r.win ? "승리" : "패배"}</h3>${r.epi ? `<p>${esc(r.epi)}</p>` : ""}
      ${kv("결과", WHY[r.why] || "")}${kv("걸린 시간", clock(r.t))}${kv("이긴 싸움 · 진 싸움", `<i style="color:#4fe0ff">${r.zw}</i> · <i style="color:#ff6a50">${r.zl}</i>`)}${kv("포인트", `<i style="color:#ffd24a">+${r.pts}P</i>`)}${kv("전투 포인트", `<i style="color:#ffd24a">+${r.bp}</i>`)}
      ${r.win ? `<p>다음 전쟁은 적이 더 많고 판이 새로 짜인다.</p>` : ""}<div class="btns"><button class="pri" data-a="fwok">${r.win ? "다음 전쟁" : "다시 싸운다"}</button></div></div></div>`;
  },
  _fwPartPick(u) {
    const L = partsLeft(), pk = u.pick;
    if (!L.length) return `<div class="fwov"><div class="fwbox"><h3>전쟁 승리 보상</h3><p>모든 파츠를 이미 갖고 있습니다.</p><div class="btns"><button class="pri" data-a="fwpartgo">+2000P 받기</button></div></div></div>`;
    return `<div class="fwov"><div class="fwbox"><h3 style="color:#7fe6ff">전쟁 승리 보상 — 파츠 선택</h3><div class="pk">${L.map((q) => `<button data-a="fwpart" data-v="${q.slot}:${q.v}" class="${pk === q.slot + ":" + q.v ? "on" : ""}"><b>${esc(q.name)}</b><span>${q.sn} · ${esc(q.tag)}</span></button>`).join("")}</div>
      <div class="btns"><button class="pri" data-a="fwpartgo" ${pk ? "" : "disabled"}>받기</button></div></div></div>`;
  },

  // 프레임: 전쟁의 시간을 흘리고 지도를 그린다 (main.js 가 부른다)
  fwFrame(dt) {
    if (this.screen !== "setup" || this.sel.mode !== "fleetwar") return false; dt = Math.min(0.05, dt);
    const flv = this.root.querySelector(".fwholo.flv"); if (flv && this._fv) { const r = gameRect(flv); this._fv.update(dt, { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, innerWidth, innerHeight); this.game.draw(this._fv.scene, this._fv.camera, mapBloom(this.game.q), 1); return true; }
    const orb = this.root.querySelector(".fwholo.orb"), V = this._ov; if (!orb || !V || !V.O) return false; const st = FW.load(), O = st && st.orb, u = this._fw, run = O && O.flt && this._fwRun() && !O.over;
    if (run) { let t = dt * (u.sp || 1); while (t > 1e-6) { const k = Math.min(0.05, t); FW.warStep(O, k); t -= k; } if (O.pt) { FW.fleetOf(st).bp += O.pt; O.pt = 0; } if ((u.saveT += dt) > 6) { u.saveT = 0; FW.store(st); } this._fwCam(O, dt); }
    const r = gameRect(orb); V.update(dt * (run ? Math.sqrt(u.sp || 1) : 1), { x: r.left, y: r.top, w: Math.max(50, r.width), h: Math.max(50, r.height) }, innerWidth, innerHeight, run ? 1 : 0);
    if (O && O.over && !u.report) { if ((u.endT = (u.endT || 0) + dt) > 2.2) { u.endT = 0; this._fwOrbEnd(st); return true; } }
    this._fwMenuFrame(orb, r); this._fwRadioFrame(dt, orb, r); this._fwLabels(orb, r); if (O) this._fwNote(O, dt, orb); if ((u.domT -= dt) <= 0) { u.domT = 0.3; this._fwOrbDom(); }
    this.game.draw(V.scene, V.camera, mapBloom(this.game.q), 1); return true;
  },
  // 내 함대가 싸우기 시작하면 가까이에서 옆모습을 보여 주고, 끝나면 돌아온다. 손으로 시점을 바꾸면 그대로 둔다
  _fwCam(O, dt) {
    const u = this._fw, V = this._ov, f = FW.myF(O); if (!f) return; const b = !f.fix && f.tg >= 0 && O.bt.find((q) => q.f.includes(f.id)); V.mid = b && b.f; if (b && !u.cine && V.fol) { u.cine = 1; u.cd = V.dT; V.cine(b); V.fol = 1; V.hand = u.ca = 0; } else if (b && u.cine && V.fol && !V.hand && (u.ca += dt) > 1) { u.ca = 0; V.cine(b); V.fol = 1; } if (!b && u.cine) { if ((u.ct = (u.ct || 0) + dt) > 2.5) { u.ct = u.cine = 0; if (!V.hand && V.fol) V.follow(Math.max(22, u.cd || 26)); } } else u.ct = 0;
  },
  // 한 줄 알림
  _fwNote(O, dt, orb) { const u = this._fw, e = orb.querySelector(".wnt"); if ((u.ntT = (u.ntT || 0) - dt) > 0) return; const q = O.nt.shift(); if (!q) { e.classList.remove("on"); return; } u.ntT = O.nt.length > 2 ? 1.6 : 2.8; e.textContent = q.t; e.className = "wnt on" + (q.sd > 0 ? " g" : q.sd < 0 ? " r" : ""); },
  // 전쟁이 끝났다: 정산
  _fwOrbEnd(st, forced) {
    const u = this._fw, rep = FW.finishWar(st, forced); if (!rep) return; const K = (GP.FW_PTS_K[st.diff] || 1) * (1 + 0.15 * Math.min(10, rep.lv - 1)); rep.pts = Math.round((rep.win ? 1200 : 80) * K + Math.min(30, rep.zw) * 45 * K); rep.bp = rep.win ? 40 + 10 * rep.lv : 10; FW.fleetOf(st).bp += rep.bp; FW.store(st); GP.addPoints(rep.pts, rep.win ? `태양계 전쟁 ${rep.lv}차 승리` : "함대전 참전"); Object.assign(u, { report: rep, confirmLeave: false, sub: "", mo: 0, cine: 0, pz: 0 }); this.redraw();
  },
  // 입력: 한 손가락으로 돌리고, 두 손가락으로 당기거나 옮긴다. 내 함대를 누르면 시간이 멈추고 명령창이 열린다
  _fwOrbInput() {
    if (this._fwOIn) return; this._fwOIn = true; const pts = new Map(); let moved = 0, pinch = 0, ang = 0, cx = 0, cy = 0; const el = () => this.screen === "setup" && this.sel.mode === "fleetwar" && this.root.querySelector(".fwholo.orb");
    this.root.addEventListener("pointerdown", (e) => { const h = el(); if (!h || !e.target.closest(".fwholo.orb") || e.target.closest("button, .fwbox")) return; pts.set(e.pointerId, gamePt(e)); if (pts.size === 1) moved = 0; pinch = 0; });
    addEventListener("pointermove", (e) => { const p = pts.get(e.pointerId), V = this._ov; if (!p || !V || !V.O) return; const q = gamePt(e), dx = q.x - p.x, dy = q.y - p.y; p.x = q.x; p.y = q.y; moved += Math.abs(dx) + Math.abs(dy); if (pts.size >= 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), A = Math.atan2(b.y - a.y, b.x - a.x), X = (a.x + b.x) / 2, Y = (a.y + b.y) / 2; if (pinch) { V.zoomBy(pinch / Math.max(1, d)); let t = A - ang; t -= Math.round(t / (2 * Math.PI)) * 2 * Math.PI; V.turn(t); V.pan(X - cx, Y - cy); } pinch = d; ang = A; cx = X; cy = Y; moved = 99; V.hand = 1; } else if (moved > 8) { V.hand = 1; if (e.buttons & 2) V.pan(dx, dy); else V.drag(dx, dy); } });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return; const d = pts.get(e.pointerId); pts.delete(e.pointerId); pinch = 0; if (pts.size || e.type !== "pointerup" || moved > 8 || !el()) return; const u = this._fw, V = this._ov, [, O] = this._fwOrb(); if (!O) return; const i = V.pick(d.x, d.y); if (u.sub) { if (V.mark && V.mark.has(i)) this._fwPick(i); return; }
      this.game.sound.play("click"); if (V.pickFl(d.x, d.y)) { u.mo = u.mo ? 0 : 1; u.mn = 0; u.sel = -1; } else { u.mo = 0; u.sel = i === u.sel ? -1 : i; } V.sel = u.sel; this._zKey = ""; this._fwOrbDom(true);
    };
    addEventListener("pointerup", up); addEventListener("pointercancel", up); this.root.addEventListener("contextmenu", (e) => { if (el() && e.target.closest(".fwholo.orb")) e.preventDefault(); }); this.root.addEventListener("wheel", (e) => { if (el() && this._ov && e.target.closest(".fwholo.orb")) { e.preventDefault(); this._ov.hand = 1; this._ov.zoomBy(e.deltaY > 0 ? 1.12 : 0.89); } }, { passive: false });
  },
  _fwOrb() { const st = FW.load(), O = st && st.orb; return O && !O.over ? [st, O] : []; },
  a_fwwide() { this._ov.wide(); this._ov.hand = 0; this.game.sound.play("click"); this._fwOrbDom(); },
  a_fwleave() { const u = this._fw; if (u.sub) return this.a_fwcmd(u.sub); if (u.report) return this.a_fwok(); u.confirmLeave = true; this.redraw(); },
  a_fwleaveno() { this._fw.confirmLeave = false; this.redraw(); },
  a_fwout() { const st = FW.load(); if (st) FW.store(st); this._fw.confirmLeave = false; this._fwBack(); },
  a_fwgive() { this._fw.confirmLeave = false; this._fwOrbEnd(FW.load(), "retreat"); },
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
  // 드론 참전: 그 싸움을 직접 치른다. 그동안 전쟁의 시간은 멈춘다
  a_fwgo(v) {
    const [st, O] = this._fwOrb(), i = +v; if (!O) return; const u = this._fw, b = FW.btAt(O, i); if (b && !b.me) { this._ov.cine(b); this._ov.hand = 1; return; } const why = FW.zoneBlock(O, i); if (why) return this._fwSay(why); FW.setWho(GP.PCHARS[GP.pilotChar()].who);
    const spec = FW.zoneSpec(st, i); O.flt = O.flt || spec.flt.id; O.last = FF.BASEFORM(O.form, FF.fleetById(O.flt)); O.in = b.i; Object.assign(u, { mo: 0, sub: "", sel: -1 }); FW.store(st); this.game.startSession({ mode: "fleetwar", map: fwMapId(spec.p, spec.k, b.i), difficulty: st.diff, title: FW.cellsOf(O)[b.i].name, fw: { p: spec.p, zi: b.i, spec } });
  },
  // 모드가 돌려주는 결과: { res: win | lose | abort, zi, ratio }. 철수하면 그 싸움은 하던 대로 이어진다
  fwZoneDone(rep) {
    const g = this.game; this.sel.mode = "fleetwar"; this._group = null; g.quit(); this.show("setup"); const st = FW.load(), u = this._fwU(); if (!st || !st.orb) return this.redraw(); const O = st.orb;
    if (rep && rep.B && rep.B.bp) { FW.fleetOf(st).bp += rep.B.bp; rep.B.bp = 0; } if (rep && rep.res !== "abort") FW.zoneResult(O, rep.zi, rep.res, rep.ratio); else O.in = -1; u.cine = 0; FW.store(st); this.redraw(); if (this._ov) this._ov.focus(rep ? rep.zi : O.cap[1], 13);
  },
  // 결과 창을 닫으면 다음 전쟁이 열린다
  a_fwok() { const u = this._fw; u.report = null; u.sel = -1; u.fup = 0; this.redraw(); },
  a_fwpart(v) { this._fw.pick = v; this.redraw(); },
  a_fwpartgo() {
    const u = this._fw, st = FW.load(); if (!st || !st.part) return;
    const L = partsLeft();
    if (!L.length) GP.addPoints(2000, "태양계 전쟁");
    else { const q = L.find((x) => x.slot + ":" + x.v === u.pick); if (!q) return; GP.grantPart(0, Math.random, { kind: `part.${q.slot}`, v: q.v }); GP.claimParts(); this._fwSay(`${q.name} 획득`); }
    st.part = 0; FW.store(st); u.pick = null; this.game.sound.play("confirm"); this.redraw();
  },
};

export const FW_META = { name: "함대전", en: "FLEET WAR", c: "#4aa8ff" };

export function installFleetWar(UI) {
  Object.assign(UI.prototype, T);
  const P = UI.prototype, setup = P.s_setup, back = P.a_back, quit = P.a_quit;
  const init = P.show; P.show = function (...a) { if (!this._fwRT) { this._fwRT = 1; this._fwRadarTap(); } return init.apply(this, a); };
  P.s_setup = function (...a) { return this.sel.mode === "fleetwar" ? this.s_fleetwar() : setup.apply(this, a); };
  // 뒤로: 전쟁 화면에서는 나갈지 묻는다
  T._fwBack = UI.prototype._fwBack = function () { return back.call(this); };
  P.a_back = function (...a) {
    if (this.screen === "setup" && this.sel.mode === "fleetwar" && this.game.state !== "pause") { const u = this._fw, st = FW.load(); if (u && u.ros) return this.a_fwrosx(); if (u && u.fup) return this.a_fwupok(); if (u && st && st.orb && st.orb.flt) return u.confirmLeave ? this.a_fwleaveno() : this.a_fwleave(); }
    return back.apply(this, a);
  };
  // 일시정지 → 메인 메뉴로: 함대전 출격 중이면 철수(전황 화면으로)
  P.a_quit = function (...a) { const m = this.game.session && this.game.session.mode; if (m && m.abort && this.game.session.cfg.mode === "fleetwar") return m.abort(); return quit.apply(this, a); };
}
