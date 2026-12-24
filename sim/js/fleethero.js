// 함대전 영웅: 휴마 연합 · 기계제국 · 에일의 이름난 지휘관이 자기 함대를 이끌고 전투 중에 워프해 온다 (적으로도 아군으로도)
//  a 공격 · d 방어 · s 기동 · t 훈련: 누구나 합이 24. cmd 는 살아 있는 동안 같은 편 모두가 받는 지휘 효과, sk 는 되풀이해 쓰는 고유 기술
//  al: 아군으로 올 확률. 그림은 img/heroes.webp 의 칸 번호(가로 4)
export const FAC = { hu: { n: "휴마 연합", c: "#7fc8ff" }, em: { n: "기계제국", c: "#ff9a6a" }, ail: { n: "에일", c: "#c79cff" } };
export const HEROES = [
  { id: "baek", im: 0, n: "백강", fac: "hu", fl: "등대 함대", al: 0.85, a: 4, d: 8, s: 4, t: 8, tpl: ["bat", "cru:shd", "cru:shd", "cru", "des"], cmd: { d: 0.08 }, sk: { k: "hold", n: "전열 사수", cd: 42, tip: "10초 동안 같은 편이 받는 피해 −25%" } },
  { id: "harin", im: 1, n: "서하린", fac: "hu", fl: "은빛 편대", al: 1, a: 6, d: 4, s: 8, t: 6, tpl: ["car", "car", "des:aa", "cru"], cmd: { v: 0.1, g: 0.03 }, sk: { k: "wing", n: "일제 출격", cd: 36, tip: "전투기를 한꺼번에 띄운다" } },
  { id: "doyun", im: 2, n: "차도윤", fac: "hu", fl: "백야 함대", al: 0.75, a: 9, d: 3, s: 7, t: 5, hp: 1.2, tpl: ["bat", "cru", "cru", "des", "des"], cmd: { g: 0.07 }, sk: { k: "mark", n: "약점 포착", cd: 34, tip: "적함 한 척이 9초 동안 피해를 60% 더 받는다" } },
  { id: "bau", im: 3, n: "바우", fac: "hu", fl: "큰곰 함대", al: 1, a: 6, d: 8, s: 4, t: 6, tpl: ["bat", "cru:rep", "cru", "des", "des"], cmd: { d: 0.06 }, sk: { k: "fix", n: "긴급 수리", cd: 40, tip: "같은 편 배를 모두 조금씩 고친다" } },
  { id: "gradon", im: 4, n: "그라돈", fac: "em", fl: "강철 요새단", al: 0.3, a: 5, d: 10, s: 2, t: 7, tpl: ["bat", "bat", "cru:shd", "cru:shd"], cmd: { d: 0.09 }, sk: { k: "wall", n: "성채 전개", cd: 44, tip: "같은 편 보호막을 다시 채운다" } },
  { id: "bella", im: 5, n: "벨라", fac: "em", fl: "붉은눈 저격대", al: 0.3, a: 9, d: 3, s: 4, t: 8, hp: 1.2, tpl: ["bat:snp", "bat:snp", "cru:ew", "des"], cmd: { g: 0.06 }, sk: { k: "snipe", n: "장거리 저격", cd: 32, tip: "가장 큰 배 한 척을 멀리서 크게 때린다" } },
  { id: "varga", im: 6, n: "바르가", fac: "em", fl: "강습 군단", al: 0.2, a: 8, d: 6, s: 6, t: 4, tpl: ["bat", "des:ram", "des:ram", "cru", "des"], cmd: { g: 0.05, v: 0.05 }, sk: { k: "rush", n: "돌격 명령", cd: 40, tip: "10초 동안 같은 편 화력 +20%, 속도 +35%" } },
  { id: "eunha", im: 7, n: "은하", fac: "em", fl: "유성 전대", al: 0.5, a: 6, d: 5, s: 8, t: 5, hp: 1.3, tpl: ["cru", "cru:ew", "cru", "des", "des"], cmd: { v: 0.08, d: 0.03 }, sk: { k: "jam", n: "전파 교란", cd: 40, tip: "9초 동안 상대편 화력 −25%" } },
  { id: "karta", im: 8, n: "카르타", fac: "ail", fl: "보랏빛 창", al: 0.2, a: 8, d: 6, s: 5, t: 5, tpl: ["bat", "cru:mis", "cru:mis", "des"], cmd: { g: 0.06 }, sk: { k: "rain", n: "미사일 폭우", cd: 42, tip: "함대가 미사일을 한꺼번에 쏟아붓는다" } },
  { id: "asha", im: 9, n: "아샤", fac: "ail", fl: "그믐달 전대", al: 0.7, a: 7, d: 3, s: 9, t: 5, hp: 1.7, tpl: ["cru", "cru", "des", "des", "des:aa"], cmd: { v: 0.08, g: 0.03 }, sk: { k: "blink", n: "그림자 도약", cd: 38, tip: "적 뒤로 짧게 워프해 화력 +30%로 기습한다" } },
  { id: "nirva", im: 10, n: "니르바", fac: "ail", fl: "여제 근위대", al: 0.15, a: 5, d: 6, s: 4, t: 9, tpl: ["bat", "cru:rep", "cru:shd", "cru"], cmd: { d: 0.05, g: 0.04 }, sk: { k: "gate", n: "성문 개방", cd: 48, tip: "워프 문을 열어 호위함을 부른다" } },
];
export const heroById = (id) => HEROES.find((h) => h.id === id) || null;
export const HSTAT = [["a", "공격"], ["d", "방어"], ["s", "기동"], ["t", "훈련"]];
export const SHEET = { url: "img/heroes.webp", z: 256, c: 4, r: 3 };
export const cellOf = (h) => [h.im % SHEET.c, (h.im / SHEET.c) | 0];
// 이 전투에 누가 언제 오는가. r: 난수 함수. 절반 남짓한 전투에 한 명, 그 가운데 일부는 맞수가 뒤따라온다
export function planHeroes(r) {
  if (r() >= 0.62) return [];
  const pick = (sd, no) => { const L = HEROES.filter((h) => h.id !== no), w = L.map((h) => (sd ? 1 - h.al : h.al)), W = w.reduce((a, b) => a + b, 0); let x = r() * W; for (let i = 0; i < L.length; i++) if ((x -= w[i]) <= 0 && w[i] > 0) return L[i].id; return L[L.length - 1].id; };
  const sd = r() < 0.55 ? 0 : 1, id = pick(sd, ""), t = 55 + r() * 80, o = [{ t, sd, id }];
  if (r() < 0.45) o.push({ t: t + 35 + r() * 50, sd: 1 - sd, id: pick(1 - sd, id) });
  return o;
}
let _im = null;
// 캔버스에 얼굴을 그린다. 그림이 아직 안 왔으면 false
export function drawFace(g, h, x, y, s) {
  if (!_im) { _im = new Image(); _im.src = SHEET.url; }
  if (!_im.complete || !_im.naturalWidth) return false; const [c, r] = cellOf(h); g.drawImage(_im, c * SHEET.z, r * SHEET.z, SHEET.z, SHEET.z, x, y, s, s); return true;
}
export const faceCss = (h) => { const [c, r] = cellOf(h); return `background:url(${SHEET.url}) ${c / (SHEET.c - 1) * 100}% ${r / (SHEET.r - 1) * 100}%/${SHEET.c * 100}% ${SHEET.r * 100}%`; };
