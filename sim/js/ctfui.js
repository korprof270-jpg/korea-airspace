// 깃발뺏기 메뉴: 게임 모드 카드 정보(CTF_META) + 설정 화면(맵·난이도. 경기 시간은 5분 고정)과 출격. ui.js 의 s_setup·a_start 를 깃발뺏기일 때만 가로챈다
import { MAPS, MAP_LIST } from "./maps/index.js";
import { settings, records, fmtTime, FLIGHT_MODES, FLIGHT_MODE_INFO, DRONE_CLASSES } from "./config.js";
import { CAMERA_NAMES } from "./player.js";
import { hasSites, SITES } from "./modes/ctfsites.js";
import "./modes/ctf.js";   // registerMode("ctf")

export const CTF_META = {
  name: "깃발뺏기", en: "CAPTURE THE FLAG", icon: "⚑", c: "#ffc928", img: "2-combat",
  desc: "8팀 16기가 깃발 하나를 두고 다툽니다. 숨은 깃발을 우리 진영으로 가져갈 때마다 점수 — 깃발 값은 갈수록 오릅니다!",
  long: "나와 AI 윙맨이 한 팀, 나머지 7팀은 AI 2인조. 터널 속·다리 밑·격납고 안 같은 어려운 장소 중 한 곳에 깃발이 생깁니다. 깃발을 우리 진영으로 가져가면 득점하고, 곧 다른 장소에 새 깃발이 생깁니다. 첫 깃발 1점, 둘째 2점, 셋째 3점… 값이 계속 올라 뒤집기가 가능합니다. 5분이 끝났을 때 점수가 가장 높은 팀이 승리.",
  tags: ["8팀 × 2기", "깃발 장소 7~9곳", "점수 1·2·3…", "5분"],
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const ctfMaps = () => MAP_LIST.filter((mp) => hasSites(mp.id));

const H = {
  s_ctf() {
    const s = this.sel, m = CTF_META, list = ctfMaps();
    if (!list.find((mp) => mp.id === s.map)) s.map = (list.find((mp) => mp.id === s.ctfMap) || list[0]).id;
    s.ctfMap = s.map;
    if (s.ctfDiff !== "hard") s.ctfDiff = "normal";
    const map = MAPS[s.map];
    const card = (k, v, on, inner, cls = "") => `<button class="card ${cls} ${on ? "sel" : ""}" data-a="sel" data-k="${k}" data-v="${v}">${inner}</button>`;
    const maps = list.map((mp) => {
      const rk = records[`ctf:rank:${mp.id}`], wins = records[`ctf:wins:${mp.id}`] | 0, pts = records[`ctf:pts:${mp.id}`] | 0, n = SITES[mp.id].length;
      const tag = `<div class="tag">깃발 장소 ${n}${rk ? ` · 최고 ${rk}위` : ""}${pts ? ` · 최고 ${pts}점` : ""}${wins ? ` · 승리 ${wins}` : ""}</div>`;
      return card("map", mp.id, s.map === mp.id, `${this._thumb("map", mp.id)}${tag}<div class="nm">${esc(mp.name)}</div><div class="ds">${esc(mp.desc)}</div>`, "mapcard");
    }).join("");
    const fast = records[`ctf:fast:${s.map}`], best = records[`ctf:pts:${s.map}`];
    let opts = `<div class="opt"><label>인원</label><div class="seg"><button class="on" disabled>혼자 · AI 윙맨 1기</button></div><div class="hint">협동(친구와 한 팀)은 아직 지원하지 않습니다. 내 팀은 나 + AI 윙맨, 나머지 7팀은 모두 AI 2인조입니다.</div></div>`;
    opts += `<div class="opt"><label>난이도</label>${this.seg("ctfDiff", [["normal", "보통"], ["hard", "어려움"]], s.ctfDiff)}<div class="hint">어려움: AI 가 더 정확히 쏘고, 깃발 운반 기체의 갈 길을 앞질러 막으며, 운반 팀 진영 앞에서 매복합니다.</div></div>`;
    opts += `<p class="hint2">⚑ 규칙 (경기 시간 5분 고정) — 깃발은 맵의 어려운 장소(터널 속·다리 밑·격납고 안·좁은 첨탑·협곡 틈) 중 한 곳에 생깁니다. 깃발에 닿으면 집어 들고, 우리 진영(파란 빛기둥)에 닿으면 득점. 3초 뒤 다른 장소에 새 깃발이 생깁니다(어디인지 미리 알려 줍니다). 깃발 값은 경기 전체에서 귀환한 순서대로 1점·2점·3점…으로 오르니, 늦게 가져온 깃발 하나로 뒤집을 수 있습니다. 5분이 끝나면 점수가 가장 높은 팀이 승리(같으면 깃발을 더 오래 든 팀 → 격추가 많은 팀). 끝나는 순간 들고 있는 깃발은 점수가 없습니다. 깃발 운반 기체는 속도가 조금 느려지고 모두에게 위치가 보이며, 격추되면 깃발은 다른 장소에 다시 나타납니다. 격추된 기체는 몇 초 뒤 자기 진영에서 다시 출격합니다.${best || fast ? `<br>${[best ? `이 맵 최고 점수 ${best}점` : "", fast ? `최단 첫 귀환 ${fmtTime(fast)}` : ""].filter(Boolean).join(" · ")}` : ""}</p>`;
    opts += `<div class="opt"><label>비행 모드</label>${this.seg("flightMode", FLIGHT_MODES.map((k) => [k, FLIGHT_MODE_INFO[k].label]), settings.flightMode, "set")}</div>`;
    opts += `<div class="opt"><label>시점</label>${this.seg("camera", Object.entries(CAMERA_NAMES), settings.camera, "set")}</div>`;
    opts += `<div class="opt"><label>기체</label><button class="ghost" data-a="go" data-v="hangar">🛠 ${esc(DRONE_CLASSES[settings.drone.cls].name)} — 정비소에서 바꾸기</button></div>`;
    const sum = `${map.name} · ${s.ctfDiff === "hard" ? "어려움" : "보통"} · 5분`;
    return `<div class="screen split" style="--c:${m.c}">
      <div class="pane" data-scroll>
        <div class="head"><button class="back" data-a="back">← 뒤로</button><h2><span class="en">${m.en}</span>${m.name}</h2></div>
        ${this._step(1, "맵 선택", map.name, `<div class="grid maps">${maps}</div>`)}
        ${this._step(2, "옵션", "", opts)}
        <div class="startbar"><span class="sum">${esc(sum)} · ${esc(DRONE_CLASSES[settings.drone.cls].name)} · ${FLIGHT_MODE_INFO[settings.flightMode].label}</span>
          <button class="primary" data-a="start">비행 시작 <span aria-hidden="true">→</span></button></div>
      </div>
      <div class="rcol"><div class="stage" data-stage></div></div>
    </div>`;
  },
};

export function installCtf(UI) {
  Object.assign(UI.prototype, H);
  const setup = UI.prototype.s_setup, start = UI.prototype.a_start;
  UI.prototype.s_setup = function () { return this.sel.mode === "ctf" ? this.s_ctf() : setup.call(this); };
  UI.prototype.a_start = function () {
    const s = this.sel;
    if (s.mode !== "ctf") return start.call(this);
    if (!hasSites(s.map)) s.map = ctfMaps()[0].id;
    this.game.startSession({ mode: "ctf", map: s.map, difficulty: s.ctfDiff === "hard" ? "hard" : "normal", time: 300 });
  };
}
