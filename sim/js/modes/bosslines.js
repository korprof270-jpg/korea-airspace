// 보스 대사: 등장 · 2단계 · 3단계 · 격파 때 보스 체력바 아래에 짧은 자막 한 줄 (글자만 — 목소리·무전 없음)
//  · 말투: 짧고 평범한 말. 비유 · 격언 · 노래 표현은 쓰지 않는다
//  · 맵마다 한두 줄씩 덧붙인 줄이 있으면 그것을 먼저 쓴다
//  · 한 싸움에 몇 줄만: 같은 사건은 보스당 한 번, 자막끼리 겹치지 않게 차례를 기다린다(최대 1줄 대기). 서서히 나타났다 사라진다
const FAC = {
  earth: {
    intro: ["침입 기체 확인. 격추한다.", "여기까지 혼자 왔나.", "이 구역은 통제 중이다. 나가라."],
    ph2: ["장갑이 뜯겼군. 이제 봐주지 않는다.", "제법이군. 출력을 올린다.", "외장 분리. 전투 형태로 바꾼다."],
    ph3: ["최대 출력이다. 피해 봐라.", "제한 해제. 전부 쏟아부어라.", "아직 안 끝났다."],
    down: ["구역…… 상실……", "지원…… 요청……", "엔진…… 정지……"],
  },
  machine: {
    intro: ["미등록 기체다. 격추한다.", "출입 권한이 없다. 나가라.", "침입자 확인. 교전 개시."],
    ph2: ["외장 분리. 다음 단계로 간다.", "손상 확인. 형태를 바꾼다.", "출력을 올린다."],
    ph3: ["제한 해제. 최대 출력.", "코어가 노출됐다. 상관없다.", "마지막까지 막는다."],
    down: ["코어…… 정지……", "전원…… 차단……", "정비…… 불가……"],
  },
  ail: {
    intro: ["둥지에서 나가라.", "또 왔구나. 이번엔 안 보낸다.", "여기는 우리 땅이다."],
    ph2: ["껍질이 깨졌다. 이제 진짜다.", "화나게 했구나.", "새끼들아, 나와라."],
    ph3: ["다 같이 덤벼라.", "끝까지 싸운다.", "물러설 데가 없다."],
    down: ["둥지가…… 무너진다……", "도망쳐라…… 어서……", "아프다……"],
  },
};
// 맵마다 덧붙인 줄 (있으면 이쪽을 먼저)
const MAP = {
  city: { intro: ["이 거리는 내가 맡았다. 나가라."], ph2: ["도심 전력을 끌어 쓴다."] },
  factory: { intro: ["부두에는 못 들어온다."], ph2: ["기중기를 푼다. 머리 위를 봐라."] },
  canyon: { intro: ["채굴장에 들어왔군. 묻어 주마."], ph2: ["드릴 돌려라. 바닥이 갈라진다."] },
  snow: { intro: ["산을 내려가라. 경고했다."], ph2: ["눈사태를 일으킨다."] },
  island: { intro: ["화산 근처까지 왔나."], ph2: ["용암을 끌어올린다."] },
  moon: { intro: ["여기까지 따라왔군."], ph2: ["중력 제어를 끈다. 버텨 봐라."] },
  airbase: { intro: ["활주로는 내줄 수 없다."], ph2: ["편대 출격. 활주로를 비워라."] },
  frost: { intro: ["통신은 다 막아 놨다. 지원은 없다."], ph2: ["안테나를 편다. 교란을 올려라."] },
  palace: { intro: ["궁궐 안쪽은 출입 금지다."], ph2: ["장갑을 버린다. 바람을 조심해라."] },
  empire: { intro: ["근위대장이다. 상대해 주마."], ph2: ["분신을 띄운다. 찾아봐라."] },
  outpost: { intro: ["전초기지는 못 넘긴다."], ph2: ["칼날을 꺼낸다. 가까이 와라."] },
  vault: { intro: ["코어에는 손대지 마라."], ph2: ["방벽을 닫는다. 못 나간다."] },
  foundry: { intro: ["고로 구역까지 왔군."], ph2: ["쇳물을 붓는다. 바닥을 봐라."] },
  spaceport: { intro: ["발사 전이다. 방해하지 마라."], ph2: ["추진기 점화. 궤도 포격을 부른다."] },
  orbit: { intro: ["궤도까지 올라왔나."], ph2: ["고리 회전을 올린다."] },
  ail: { intro: ["섬에서 나가라."], ph2: ["분신들을 깨운다."] },
  aildune: { intro: ["모래 밑에서 기다리고 있었다."], ph2: ["모래로 들어간다. 어디서 나올까."] },
  ailsea: { intro: ["바다까지 왔구나."], ph2: ["물속으로 들어간다. 해일을 조심해라."] },
  ailwood: { intro: ["숲에 들어온 걸 후회할 거다."], ph2: ["포자를 뿌린다. 숨 쉬지 마라."] },
  ailsky: { intro: ["폭풍 속까지 왔구나."], ph2: ["번개를 부른다. 바닥을 봐라."] },
};
// 최종 보스 전용 줄 (원래 보스 열쇠 대신 이름 일부로 찾는다)
const FINAL = [
  ["오메가", { intro: ["달에서 본 놈이군. 이번엔 다르다."], ph2: ["궤도 포격을 준비한다."], ph3: ["팔이 없어도 쏠 수 있다."], down: ["전 부대…… 후퇴……"] }],
  ["골리앗", { intro: ["밟히기 싫으면 비켜라."], ph2: ["장갑을 버린다. 땅이 흔들릴 거다."], down: ["다리가…… 안 움직인다……"] }],
  ["폭군", { intro: ["기함 '폭군'이다. 전 포문 개방."], ph2: ["함교 장갑 분리. 주포 충전."], down: ["기함…… 침몰한다……"] }],
  ["쌍포", { intro: ["포신 두 개다. 둘 다 조심해라."], ph2: ["과열은 무시한다. 계속 쏴라."], down: ["포신…… 정지……"] }],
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
