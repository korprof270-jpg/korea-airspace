// 보스 대사: 등장 · 2단계 · 3단계 · 격파 때 보스 체력바 아래에 짧은 자막 한 줄 (글자만 — 목소리·무전 없음)
//  · 진영 말투: earth(지구 점령군 — 에이아 야전 AI, 차갑고 사무적) · machine(기계제국 — 차가운 질서의 AI, 고어체 섞인 존댓말) · ail(에일 — 노래·합창)
//  · 맵마다 한두 줄씩 덧붙인 줄이 있으면 그것을 먼저 쓴다
//  · 한 싸움에 몇 줄만: 같은 사건은 보스당 한 번, 자막끼리 겹치지 않게 차례를 기다린다(최대 1줄 대기). 서서히 나타났다 사라진다
const FAC = {
  earth: {
    intro: ["이 구역은 이제 질서의 관리 아래 있다.", "표적 확인. 날파리 한 마리.", "점령 구역 침입 감지. 제거 절차 개시."],
    ph2: ["외장 손상. 전투 형태로 전환한다.", "계산 수정. 너는 예상보다 성가시다.", "장갑 분리. 출력 상승."],
    ph3: ["최종 출력. 이 구역과 함께 사라져라.", "제한 해제. 질서를 위해.", "손실 허용치 초과… 그래도 멈추지 않는다."],
    down: ["보고… 구역… 상실…", "계산에 없던… 결과다.", "질서는… 다시… 온다."],
  },
  machine: {
    intro: ["어리석은 아이야, 여기는 제국의 심장이다.", "오너라. 질서가 너를 정리하리라.", "인간의 기체로군. 분류: 폐기 대상."],
    ph2: ["껍데기를 벗는다. 이제부터가 진짜다.", "흥미롭구나. 형태를 바꾸겠다.", "외장 해제. 제국의 이름으로."],
    ph3: ["모든 제한을 푼다. 에이아께서 보고 계신다.", "질서는 무너지지 않는다. 내가 무너질 뿐.", "핵심 노출… 상관없다. 끝까지 간다."],
    down: ["에이아시여… 질서를…", "기록 종료. 오류는… 나였나.", "제국은… 계속된다…"],
  },
  ail: {
    intro: ["♪ 낯선 박자가 숲으로 들어왔다.", "♪ 우리 합창에 네 소리는 없다.", "♪ 들어 봐, 우리가 부르는 노래를."],
    ph2: ["♪ 첫 소절이 깨졌다… 둘째 소절을 부른다.", "♪ 목소리가 하나 더 깨어난다.", "♪ 화음이 바뀐다. 더 높이."],
    ph3: ["♪ 마지막 소절. 모두 함께.", "♪ 어미별이여, 우리 노래를 거두어 줘.", "♪ 음이 흩어져도… 멈추지 않아."],
    down: ["♪ 노래가… 조용해진다…", "♪ 틀린 음으로… 흩어진다…", "♪ 어미별… 이제 쉬어도 돼…"],
  },
};
// 맵마다 덧붙인 줄 (있으면 이쪽을 먼저)
const MAP = {
  city: { intro: ["네온이 꺼질 때까지 이 거리는 내 것이다."], ph2: ["광고판 전력 전환. 격자 출력 최대."] },
  factory: { intro: ["항만 하역 장치 재배치 완료. 네가 다음 화물이다."], ph2: ["기중기 고정 해제. 화물을 떨어뜨린다."] },
  canyon: { intro: ["채굴 구역 침입. 너도 광석처럼 부숴 주마."], ph2: ["드릴 출력 상승. 협곡을 가른다."] },
  snow: { intro: ["눈은 소리를 삼킨다. 너의 비명도."], ph2: ["냉각 장갑 분리. 산이 무너진다."] },
  island: { intro: ["지열 출력 정상. 화산은 나의 무기다."], ph2: ["용암 냉각 중단. 분화를 개시한다."] },
  moon: { intro: ["여기서는 소리가 닿지 않는다. 누구도 너를 돕지 못한다."], ph2: ["중력 제어 해제. 떠올라라, 그리고 떨어져라."] },
  airbase: { intro: ["관제탑 장악 완료. 이 하늘에 네 이륙 허가는 없다."], ph2: ["편대 출격. 활주로를 비워라."] },
  frost: { intro: ["교란 전파 송출 중. 너의 구조 요청은 닿지 않는다."], ph2: ["안테나 전개. 주파수를 바꾼다."] },
  palace: { intro: ["옛 궁궐도 이제 질서의 정원이다."], ph2: ["단청 장갑 분리. 바람을 일으킨다."] },
  empire: { intro: ["근위대는 무릎 꿇지 않는다. 오너라."], ph2: ["근위 분신 전개. 어느 것이 나인지 맞혀 보아라."] },
  outpost: { intro: ["전초기지는 함락되지 않는다. 다시 세울 뿐."], ph2: ["녹슨 장갑을 벗는다. 날은 아직 서 있다."] },
  vault: { intro: ["봉인 관리자 기동. 코어에 손대는 자는 지워진다."], ph2: ["봉인 해제 단계 진입. 격자를 닫는다."] },
  foundry: { intro: ["용광로 온도 정상. 너를 다시 녹여 주마."], ph2: ["주조 장갑 분리. 쇳물을 붓는다."] },
  spaceport: { intro: ["발사 준비 완료. 카운트다운은 네 차례다."], ph2: ["추진기 점화. 궤도 포격 좌표 입력."] },
  orbit: { intro: ["무중력에서는 떨어질 곳도 없다. 떠돌다 사라져라."], ph2: ["고리 회전 가속. 인력장 전개."] },
  ail: { intro: ["♪ 어미별 곁에서는 모두가 한 목소리."], ph2: ["♪ 합창단이 깨어난다. 메아리가 너를 둘러싼다."] },
  aildune: { intro: ["♪ 모래 밑에서 유리가 노래한다."], ph2: ["♪ 신기루 속으로 잠긴다. 어디서 솟을지 들어 봐."] },
  ailsea: { intro: ["♪ 빛 바다가 숨을 쉰다. 파도가 노래한다."], ph2: ["♪ 깊은 곳으로 잠겼다가… 해일과 함께 돌아온다."] },
  ailwood: { intro: ["♪ 포자가 바람에 실려 노래를 퍼뜨린다."], ph2: ["♪ 숲이 숨을 내쉰다. 포자 구름을 마셔."] },
  ailsky: { intro: ["♪ 폭풍 속에서 무덤들이 함께 노래한다."], ph2: ["♪ 천둥이 박자를 맞춘다. 번개가 떨어질 자리를 들어 봐."] },
};
// 최종 보스 전용 줄 (원래 보스 열쇠 대신 이름 일부로 찾는다)
const FINAL = [
  ["오메가", { intro: ["나의 첫 번째 아이는 어디 있느냐. 너는 아니로구나."], ph2: ["궤도 포격 준비. 이 별의 하늘을 닫으리라."], ph3: ["오너라. 마지막 질서를 보여 주마."], down: ["아이야… 결국… 너희가…"] }],
  ["골리앗", { intro: ["날파리가 거인의 발밑에 왔구나."], ph2: ["장갑 분리. 한 걸음마다 땅이 갈라진다."], down: ["거인이… 쓰러진다…"] }],
  ["폭군", { intro: ["기함 '폭군' 전 포문 개방. 항복은 받지 않는다."], ph2: ["함교 장갑 분리. 주포 충전."], down: ["기함… 침몰… 질서를…"] }],
  ["쌍포", { intro: ["두 개의 포신, 두 번의 경고는 없다."], ph2: ["포신 과열 무시. 계속 쏜다."], down: ["포신… 정지…"] }],
];

export function linesFor(fac, mapId, name) {
  const F = FAC[fac] || FAC.earth, M = MAP[mapId] || {};
  const fin = name ? FINAL.find(([k]) => name.includes(k)) : null, X = fin ? fin[1] : {};
  const pick = (ev) => (X[ev] || []).concat(M[ev] || []).concat(F[ev]);
  return { intro: pick("intro"), ph2: pick("ph2"), ph3: pick("ph3"), down: pick("down"), first: { intro: (X.intro || M.intro || [])[0], ph2: (X.ph2 || M.ph2 || [])[0], ph3: (X.ph3 || [])[0], down: (X.down || [])[0] } };
}

// ── 자막: 화면 위 가운데(보스 체력바 아래). DOM 한 줄을 서서히 띄웠다 지운다 ──
const ST = { el: null, txt: null, who: null, q: [], cur: null, t: 0 };
const CSS = `#bossLine{position:fixed;left:50%;transform:translateX(-50%);top:120px;z-index:30;pointer-events:none;max-width:min(92vw,620px);text-align:center;opacity:0;transition:opacity .6s ease;font-family:inherit}
#bossLine.on{opacity:1}
#bossLine .who{display:inline-block;font-size:12px;letter-spacing:.08em;padding:2px 10px;border-radius:3px;background:rgba(10,14,28,.88);margin-bottom:3px}
#bossLine .txt{display:block;font-size:17px;font-weight:600;color:#f4f6ff;padding:6px 16px;background:linear-gradient(90deg,rgba(10,14,28,0),rgba(10,14,28,.82) 18%,rgba(10,14,28,.82) 82%,rgba(10,14,28,0));text-shadow:0 1px 3px #000}`;
function ensure() {
  if (ST.el && ST.el.isConnected) return true;
  if (typeof document === "undefined") return false;
  if (!document.getElementById("bossLineCss")) { const s = document.createElement("style"); s.id = "bossLineCss"; s.textContent = CSS; document.head.appendChild(s); }
  const el = document.createElement("div"); el.id = "bossLine";
  el.innerHTML = '<span class="who"></span><span class="txt"></span>';
  document.body.appendChild(el);
  ST.el = el; ST.who = el.firstChild; ST.txt = el.lastChild;
  return true;
}
// 한 줄 올리기 (이미 떠 있으면 하나만 기다린다 — 새 줄이 오면 기다리던 줄을 바꾼다). hud·nBars: 체력바 아래 자리 계산
export function sayLine(who, text, color = "#ff5a66", dur = 3.8, hud = null, nBars = 1) {
  if (!text) return;
  const L = { who, text, color, dur, hud, nBars };
  if (ST.cur) ST.q = [L]; else show(L);
}
function place(L) { const h = L.hud; if (ST.el && h && h.L && h.u) ST.el.style.top = `${Math.round((h.L.subY || 74) + 30 * h.u + Math.max(1, L.nBars) * 44 * h.u + 4 * h.u)}px`; }
function show(L) {
  if (!ensure()) return;
  ST.cur = L;
  ST.who.textContent = L.who; ST.who.style.color = L.color; ST.who.style.border = `1px solid ${L.color}`;
  ST.txt.textContent = `「${L.text}」`;
  place(L);
  ST.el.classList.add("on");
  clearTimeout(ST.tm);
  ST.tm = setTimeout(() => {   // 끝나면 서서히 지우고, 기다리던 줄이 있으면 0.7초 뒤에
    ST.cur = null; if (ST.el) ST.el.classList.remove("on");
    if (ST.q.length) { const n = ST.q.shift(); ST.tm = setTimeout(() => { if (!ST.cur) show(n); }, 700); }
  }, L.dur * 1000);
}
export function clearLines() { ST.q = []; ST.cur = null; clearTimeout(ST.tm); if (ST.el) ST.el.classList.remove("on"); }
export function lineVisible() { return ST.cur ? ST.cur.text : ""; }
