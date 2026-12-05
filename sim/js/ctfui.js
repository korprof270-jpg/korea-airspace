// 깃발뺏기 메뉴: 모드 카드 정보(CTF_META) + 설정 화면(맵 · 역할 · 난이도)과 출격. ui.js 의 s_setup·a_start 를 깃발뺏기일 때만 가로챈다
import { MAPS } from "./maps/index.js";
import { settings, records, fmtTime, FLIGHT_MODES, FLIGHT_MODE_INFO, DRONE_CLASSES } from "./config.js";
import { CAMERA_NAMES } from "./player.js";
import { ctfMapIds, hasSites } from "./modes/ctfsites.js";
import { ROLES, ROLE_IDS, DIFFS } from "./modes/ctf.js";   // registerMode("ctf")

export const CTF_META = {
  name: "깃발뺏기", en: "CAPTURE THE FLAG", icon: "⚑", c: "#ffc928", img: "2-combat",
  desc: "3대3 깃발전. 적 깃발을 가져와 우리 기지에 닿으면 1점",
  long: "나 + AI 아군 둘 대 AI 셋. 역할(스카우트·건십·가드)을 고르고 적 깃발을 훔쳐 오세요. 먼저 3번 귀환하거나 4분 뒤 더 많은 팀이 승리.",
  tags: ["3 대 3", "역할 3종", "전용 맵", "4분"],
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const ctfMaps = () => ctfMapIds().map((id) => MAPS[id]);
const ROLE_LINE = { scout: "빠름 · 대시 · 깃발 운반", gunner: "화력 +30% · EMP 기절", guard: "튼튼 · 방어 포탑 설치" };

const H = {
  s_ctf() {
    const s = this.sel, m = CTF_META, list = ctfMaps();
    if (!list.find((mp) => mp.id === s.map)) s.map = (list.find((mp) => mp.id === s.ctfMap) || list[0]).id;
    s.ctfMap = s.map;
    if (!DIFFS[s.ctfDiff]) s.ctfDiff = "normal";
    if (!ROLES[s.ctfRole]) s.ctfRole = "scout";
    this.game.thumbs.want("map", list.map((mp) => mp.id));
    const map = MAPS[s.map], R = ROLES[s.ctfRole];
    const card = (k, v, on, inner, cls = "") => `<button class="card ${cls} ${on ? "sel" : ""}" data-a="sel" data-k="${k}" data-v="${v}">${inner}</button>`;
    const maps = list.map((mp) => {
      const rk = records[`ctf:rank:${mp.id}`], wins = records[`ctf:wins:${mp.id}`] | 0;
      const tag = `<div class="tag">${rk ? (rk === 1 ? "승리 " + wins : "도전 중") : "새 맵"}</div>`;
      return card("map", mp.id, s.map === mp.id, `${this._thumb("map", mp.id)}${tag}<div class="nm">${esc(mp.name)}</div><div class="ds">${esc(mp.desc)}</div>`, "mapcard");
    }).join("");
    const roles = ROLE_IDS.map((id) => card("ctfRole", id, s.ctfRole === id, `<div class="ic" style="color:${ROLES[id].css}">${ROLES[id].icon}</div><div class="nm">${ROLES[id].name}</div><div class="ds">${ROLE_LINE[id]}</div>`)).join("");
    let opts = `<div class="grid wide">${roles}</div>`;
    opts += `<div class="opt"><label>난이도</label>${this.seg("ctfDiff", Object.entries(DIFFS).map(([k, v]) => [k, v.name]), s.ctfDiff)}</div>`;
    opts += `<div class="opt"><label>비행 모드</label>${this.seg("flightMode", FLIGHT_MODES.map((k) => [k, FLIGHT_MODE_INFO[k].label]), settings.flightMode, "set")}</div>`;
    opts += `<div class="opt"><label>시점</label>${this.seg("camera", Object.entries(CAMERA_NAMES), settings.camera, "set")}</div>`;
    opts += `<div class="opt"><label>기체</label><button class="ghost" data-a="go" data-v="hangar">🛠 ${esc(DRONE_CLASSES[settings.drone.cls].name)} — 정비소에서 바꾸기</button></div>`;
    const sum = `${map.name} · ${R.name} · ${DIFFS[s.ctfDiff].name}`;
    return `<div class="screen split" style="--c:${m.c}">
      <div class="pane" data-scroll>
        <div class="head"><button class="back" data-a="back">← 뒤로</button><h2><span class="en">${m.en}</span>${m.name}</h2></div>
        ${this._step(1, "맵", map.name, `<div class="grid maps">${maps}</div>`)}
        ${this._step(2, "역할 · 옵션", R.name, opts)}
        <div class="startbar"><span class="sum">${esc(sum)}</span>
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
    this.game.startSession({ mode: "ctf", map: s.map, difficulty: DIFFS[s.ctfDiff] ? s.ctfDiff : "normal", role: ROLES[s.ctfRole] ? s.ctfRole : "scout", time: 240 });
  };
}
