// 스킬 정의 (상점·격납고·인게임 공용). 게이지(0~100)가 cost 이상이면 쓸 수 있고, 쓰면 cost 만큼 줄어든다
// 게이지: 적에게 준 피해와 격추(점수)로 찬다 — skills.js 참고
export const SKILLS = {
  lockon: {
    name: "락온 일제사격", icon: "◎", color: 0x4dd8ff, cost: 60, dur: 4.5, price: 0,
    desc: "4.5초 동안 시야 안의 적을 모두 자동 조준해 열 없이 고속 연사합니다.",
    tag: "자동 조준",
  },
  overdrive: {
    name: "오버드라이브", icon: "»", color: 0xffc23a, cost: 50, dur: 5, price: 700,
    desc: "5초 동안 추력·최고 속도 2.5배, 받는 피해 절반. 스쳐 지나간 적에게 충돌 피해를 줍니다.",
    tag: "고속 이동",
  },
  swarm: {
    name: "스웜 미사일", icon: "✸", color: 0xff7a2a, cost: 70, price: 900,
    desc: "유도 미사일 16발을 앞쪽의 적 여럿에게 나눠 연속 발사합니다. 락온이 필요 없습니다.",
    tag: "연발 미사일",
  },
  emp: {
    name: "EMP 쇼크웨이브", icon: "ϟ", color: 0x9fc0ff, cost: 80, price: 1100,
    desc: "충전 후 반경 85m에 전자기 충격파. 적을 5초간 마비시키고 피해를 주며, 날아오는 미사일을 없앱니다.",
    tag: "광역 마비",
  },
  aegis: {
    name: "이지스 방벽", icon: "⬢", color: 0x6af0ff, cost: 60, dur: 8, price: 1000,
    desc: "8초 동안 강한 방벽을 두르고, 다가오는 적 레이저를 쏜 적에게 되돌려 보냅니다.",
    tag: "방어·반사",
  },
  orbital: {
    name: "궤도 포격", icon: "☄", color: 0xff3d6a, cost: 100, price: 1500,
    desc: "조준한 지점을 표시하고 1.4초 뒤 위성 레이저를 내리꽂아 반경 24m를 초토화합니다.",
    tag: "지점 폭격",
  },
};
export const SKILL_DEF = "lockon";
export const skillCss = (id) => "#" + (SKILLS[id] || SKILLS[SKILL_DEF]).color.toString(16).padStart(6, "0");

// ── 스킬 트리: Lv.1~20. Lv.1 = 기본 수치. Lv.2 · Lv.3 · Lv.5 는 두 갈래 중 하나를 고르는 분기, Lv.10 · Lv.15 · Lv.20 은 특수 효과가 붙는 이정표,
//  나머지 단계는 수치만 오르는 단계 (수치 강화) ──
//  단계는 스킬 포인트(SP)로 산다 (SP 는 격납고 포인트로 산다 — garage.js). Lv.11~20 은 SP 에 포인트와 훈장 🎖 도 든다 (훈장 수는 grades.js upMedalOf)
//  고른 분기는 격납고에서 포인트를 내고 바꿀 수 있다
export const SKILL_MAX = 20;
export const SKILL_FORK_LV = [2, 3, 5];                 // 분기 단계
export const SKILL_MS_LV = [10, 15, 20];                // 이정표 단계 (고르는 것 없이 특수 효과)
export const SKILL_SP_MAX = 10;                         // 여기까지는 SP 만 (그 위는 포인트·훈장도 든다)
// 단계마다 드는 SP (Lv.5 까지 10 · Lv.10 까지 28 · Lv.20 까지 58)
export const SKILL_TIER_SP = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 3, 7: 3, 8: 4, 9: 4, 10: 4, 11: 3, 12: 3, 13: 3, 14: 3, 15: 3, 16: 3, 17: 3, 18: 3, 19: 3, 20: 3 };
// Lv.11~20 에 SP 와 함께 드는 포인트 (합 20,000)
export const SKILL_TIER_PTS = { 11: 1000, 12: 1200, 13: 1400, 14: 1600, 15: 1800, 16: 2000, 17: 2300, 18: 2600, 19: 2900, 20: 3200 };
// 표: [Lv1, Lv2, Lv3, Lv4, Lv5]. rows: 격납고에 보여 줄 수치 [키, 이름, 단위]
const T = {
  lockon: { cost: [60, 60, 58, 56, 52], dur: [4.5, 5, 5.5, 6, 6.5], dmg: [10, 11, 12, 13, 15], targets: [8, 8, 10, 10, 12], range: [170, 175, 185, 190, 200], rof: [18, 18, 18, 19, 20],
    rows: [["dur", "지속", "초"], ["dmg", "한 발 피해", ""], ["rof", "연사", "발/초"], ["targets", "동시 조준", "기"], ["cost", "게이지", "%"]] },
  overdrive: { cost: [50, 50, 48, 46, 42], dur: [5, 5.5, 6, 6.5, 7], ram: [55, 65, 75, 88, 105], take: [0.5, 0.5, 0.42, 0.42, 0.33], reach: [6, 6, 7.5, 7.5, 9], boost: [1.6, 1.6, 1.65, 1.65, 1.7],
    rows: [["dur", "지속", "초"], ["boost", "추력", "×"], ["ram", "충돌 피해", ""], ["take", "받는 피해", "×"], ["cost", "게이지", "%"]] },
  swarm: { cost: [70, 70, 68, 66, 62], n: [16, 18, 20, 22, 24], dmg: [42, 45, 48, 52, 56], targets: [8, 8, 10, 10, 12],
    rows: [["n", "미사일", "발"], ["dmg", "한 발 피해", ""], ["targets", "표적 분배", "기"], ["cost", "게이지", "%"]] },
  emp: { cost: [80, 80, 77, 74, 70], radius: [85, 92, 100, 108, 120], stun: [5, 5.5, 6, 6.5, 7.5], dmg: [40, 50, 60, 72, 85],
    rows: [["radius", "반경", "m"], ["stun", "마비", "초"], ["dmg", "피해", ""], ["cost", "게이지", "%"]] },
  aegis: { cost: [60, 60, 58, 56, 52], dur: [8, 9, 10, 11, 12], shield: [260, 300, 340, 390, 450], refl: [1.6, 1.7, 1.85, 2, 2.3], reach: [5.5, 5.5, 7, 7, 8.5],
    rows: [["dur", "지속", "초"], ["shield", "방벽 내구", ""], ["refl", "반사 피해", "×"], ["reach", "반사 범위", "m"], ["cost", "게이지", "%"]] },
  orbital: { cost: [100, 100, 96, 92, 86], radius: [24, 26, 28, 30, 34], dmg: [380, 430, 480, 540, 620], burn: [0.9, 1.1, 1.4, 1.7, 2.2], delay: [1.4, 1.4, 1.4, 1.3, 1.3], tick: [30, 30, 32, 34, 36],
    rows: [["radius", "반경", "m"], ["dmg", "피해", ""], ["delay", "조준 시간", "초"], ["burn", "잔불 지속", "초"], ["cost", "게이지", "%"]] },
};
// Lv.6~20 수치: HI[스킬][키] = [Lv.10 값, Lv.20 값]. Lv.5→10, Lv.10→20 사이는 고르게 잇는다 (적지 않은 키는 Lv.5 값 그대로)
//  Lv.20 은 옛 한계 돌파 Lv.8 수치쯤 (그 위에 이정표 효과가 붙는다)
const HI = {
  lockon: { cost: [47, 40], dur: [7.4, 8.5], dmg: [17, 21], targets: [13, 16], range: [212, 235], rof: [21, 23] },
  overdrive: { cost: [38, 32], dur: [7.8, 8.8], ram: [120, 145], take: [0.3, 0.24], reach: [10, 11.5], boost: [1.76, 1.86] },
  swarm: { cost: [57, 50], n: [27, 32], dmg: [62, 72], targets: [13, 16] },
  emp: { cost: [65, 58], radius: [135, 158], stun: [8.4, 9.8], dmg: [96, 115] },
  aegis: { cost: [47, 40], dur: [13.4, 15], shield: [510, 600], refl: [2.6, 3], reach: [9.6, 11] },
  orbital: { cost: [80, 70], radius: [38, 44], dmg: [700, 820], burn: [2.5, 2.9], delay: [1.25, 1.15], tick: [39, 43] },
};
// 분기: BR[스킬][단계] = [A, B]. k = 스킬 안에서 겹치지 않는 효과 이름 (skills.js 가 op[k] 로 읽는다)
//  mul = 수치 배율, add = 수치 더하기, set = 수치 고정. tag = 노드에 쓰는 짧은 요약, desc = 설명
const BR = {
  lockon: {
    2: [{ k: "wide", name: "광역 조준", tag: "표적 +50% · 연사 +25%", desc: "조준 시야가 넓어지고 동시 조준 +50%, 사거리 +15%, 연사 +25%. 여러 적을 고르게 긁는다.", mul: { targets: 1.5, range: 1.15, rof: 1.25 } },
        { k: "focus", name: "단일 집중", tag: "한 표적 · 피해 ×1.8", desc: "조준선에 가장 가까운 적 하나만 끝까지 노린다. 한 발 피해 ×1.8, 굵고 하얀 광선.", set: { targets: 1 }, mul: { dmg: 1.8 } }],
    3: [{ k: "overclock", name: "과열 연사", tag: "연사가 점점 2배로", desc: "발동하는 동안 연사 속도가 계속 올라 끝에는 2배. 광선이 하얗게 달아오른다." },
        { k: "chain", name: "사냥 연장", tag: "격추마다 +1초", desc: "조준 사격 중 격추할 때마다 지속 +1초(최대 +4초)와 게이지 6% 환급." }],
    5: [{ k: "finisher", name: "마무리 유도탄", tag: "끝에 전 표적 유도탄", desc: "끝나는 순간 조준 중이던 적 모두에게 유도탄을 한 발씩 쏜다." },
        { k: "nova", name: "폭렬 표식", tag: "격추 시 주변 폭발", desc: "조준 사격으로 격추한 적이 폭발해 반경 14m 의 다른 적에게 피해 110." }],
  },
  overdrive: {
    2: [{ k: "ram", name: "돌격 충각", tag: "충돌 ×1.6 · 범위 +30%", desc: "충돌 피해 ×1.6, 충돌 범위 +30%, 들이받은 적을 멀리 날린다. 추력은 조금 낮다. 붉은 꼬리.", mul: { ram: 1.6, reach: 1.3, boost: 0.9 } },
        { k: "sprint", name: "초음속 질주", tag: "추력 ×1.3 · +1.5초", desc: "추력 ×1.3, 지속 +1.5초. 충돌 피해는 ×0.6. 하얀 꼬리.", mul: { boost: 1.3, ram: 0.6 }, add: { dur: 1.5 } }],
    3: [{ k: "bulwark", name: "철벽 기동", tag: "받는 피해 더 ×0.6 · 마비 무시", desc: "받는 피해가 한 번 더 ×0.6, 발동 중에는 EMP·마비에 걸리지 않는다. 금빛 막.", mul: { take: 0.6 } },
        { k: "ghost", name: "잔상 폭뢰", tag: "지나간 자리 폭발", desc: "0.3초마다 빛 잔상을 남기고, 잔상은 0.6초 뒤 반경 9m 로 터진다 (충돌 피해의 45%)." }],
    5: [{ k: "nova", name: "종료 충격파", tag: "끝날 때 큰 폭발", desc: "끝나는 순간 반경 22m 충격파 (충돌 피해 ×1.6)." },
        { k: "leech", name: "흡수 충돌", tag: "충돌마다 회복", desc: "충돌할 때마다 체력 8% 회복, 게이지 4% 환급." }],
  },
  swarm: {
    2: [{ k: "spread", name: "산개 사격", tag: "미사일 ×1.3 · 표적 ×1.5", desc: "미사일 ×1.3, 표적 분배 ×1.5, 한 발 피해 ×0.8. 넓게 퍼지는 작은 탄.", mul: { n: 1.3, targets: 1.5, dmg: 0.8 } },
        { k: "focus", name: "집중 포화", tag: "한 표적 · 피해 ×1.7", desc: "조준선에 가장 가까운 적 하나에 모두 쏟는다. 미사일 ×0.6, 한 발 피해 ×1.7, 큰 붉은 탄.", mul: { n: 0.6, dmg: 1.7 }, set: { targets: 1 } }],
    3: [{ k: "volley", name: "일제 발사", tag: "3발씩 빠르게", desc: "3발씩 동시에, 더 빠른 간격으로 쏟아 낸다 (짧고 굵은 일제 사격)." },
        { k: "cluster", name: "집속 탄두", tag: "명중 시 작은 폭발", desc: "미사일이 터지는 자리마다 반경 9m 집속 폭발 (한 발 피해의 40%)." }],
    5: [{ k: "warhead", name: "대형 탄두", tag: "마지막 대형 2발", desc: "다 쏜 뒤 한 발 피해 ×3 의 대형 탄두 2발." },
        { k: "reload", name: "재장전", tag: "1.2초 뒤 절반 더", desc: "다 쏘고 1.2초 뒤 표적을 다시 잡아 절반 수만큼 한 번 더 쏜다." }],
  },
  emp: {
    2: [{ k: "wide", name: "광역 방출", tag: "반경 ×1.35 · 마비 ×0.75", desc: "반경 ×1.35, 마비 시간 ×0.75. 넓게 퍼지는 큰 파동.", mul: { radius: 1.35, stun: 0.75 } },
        { k: "lock", name: "장기 마비", tag: "마비 ×1.5 · 반경 ×0.75", desc: "마비 시간 ×1.5, 반경 ×0.75. 마비된 적 위로 굵은 번개가 오래 튄다.", mul: { stun: 1.5, radius: 0.75 } }],
    3: [{ k: "echo", name: "2차 파동", tag: "파동 한 번 더", desc: "0.45초 뒤 2차 파동이 한 번 더 훑어 마비된 적에게 추가 피해." },
        { k: "drain", name: "에너지 흡수", tag: "맞힌 적마다 실드", desc: "충격파에 맞은 적 하나마다 실드 +45 (최대 +270)." }],
    5: [{ k: "storm", name: "연쇄 폭풍", tag: "파동 +1 · 연쇄 번개", desc: "파동이 한 번 더 늘고, 마지막 파동에 마비된 적끼리 연쇄 번개가 친다." },
        { k: "implode", name: "붕괴장", tag: "끌어당긴 뒤 폭발", desc: "충격파가 적을 가운데로 끌어당기고 0.9초 뒤 붕괴 폭발 (피해 ×1.6, 반경 40%)." }],
  },
  aegis: {
    2: [{ k: "fortress", name: "요새 방벽", tag: "내구 ×1.5 · 반사 ×0.8", desc: "방벽 내구 ×1.5, 반사 범위 ×0.85, 반사 피해 ×0.8. 두껍고 단단한 방벽.", mul: { shield: 1.5, reach: 0.85, refl: 0.8 } },
        { k: "mirror", name: "거울 방벽", tag: "반사 ×1.5 · 범위 ×1.3", desc: "반사 피해 ×1.5, 반사 범위 ×1.3, 방벽 내구 ×0.7. 크고 얇은 거울.", mul: { refl: 1.5, reach: 1.3, shield: 0.7 } }],
    3: [{ k: "intercept", name: "미사일 요격", tag: "다가오는 미사일 격추", desc: "방벽 둘레 6m 안으로 들어온 적 미사일을 레이저로 떨어뜨린다." },
        { k: "thorns", name: "가시 방벽", tag: "가까운 적 지속 피해", desc: "방벽 둘레 6m 안의 적에게 0.5초마다 번개 피해 28." }],
    5: [{ k: "burst", name: "방벽 폭발", tag: "끝날 때 폭발", desc: "끝나는 순간 방벽이 터지며 반경 20m 폭발 (남은 실드가 많을수록 세다)." },
        { k: "regen", name: "재생 방벽", tag: "실드 재생 · 지속 ×1.25", desc: "방벽이 초마다 내구의 10% 를 되찾고, 지속 ×1.25.", mul: { dur: 1.25 } }],
  },
  orbital: {
    2: [{ k: "wide", name: "광역 포격", tag: "반경 ×1.35 · 피해 ×0.8", desc: "반경 ×1.35, 피해 ×0.8. 굵은 빔이 넓게 태운다.", mul: { radius: 1.35, dmg: 0.8 } },
        { k: "pin", name: "정밀 포격", tag: "피해 ×1.7 · 빠른 조준", desc: "반경 ×0.6, 피해 ×1.7, 조준 시간 0.8초. 가늘고 하얀 빔.", mul: { radius: 0.6, dmg: 1.7 }, set: { delay: 0.8 } }],
    3: [{ k: "fire", name: "화염 지대", tag: "잔불 ×2 · 화력 ×1.5", desc: "잔불 지속 ×2, 잔불 피해 ×1.5. 바닥이 오래 탄다.", mul: { burn: 2, tick: 1.5 } },
        { k: "track", name: "추적 조준", tag: "표적을 따라간다", desc: "조준한 적을 빔이 꽂힐 때까지 따라간다 (표시가 적에게 붙는다)." }],
    5: [{ k: "sub", name: "보조 빔", tag: "둘레에 빔 3발", desc: "본 빔 뒤 둘레에 보조 빔 3발이 잇따라 꽂힌다." },
        { k: "sweep", name: "궤도 쓸기", tag: "빔이 적을 쫓는다", desc: "꽂힌 빔이 2.2초 동안 가까운 적을 쫓아 지나간 자리를 태운다." }],
  },
};
// 이정표: MS[스킬][단계] = 효과 하나 (고르지 않고 그 단계에 이르면 붙는다). k 는 분기 k 와 겹치지 않게 (skills.js 가 op[k] 로 읽는다)
const MS = {
  lockon: {
    10: { k: "crit", name: "약점 사격", tag: "25% 치명타 ×2", desc: "조준 사격이 25% 확률로 약점을 꿰뚫어 피해 ×2 (금빛 광선)." },
    15: { k: "twin", name: "쌍열 사격", tag: "한 번에 두 줄기", desc: "쏠 때마다 다음 표적에게도 한 줄기를 더 쏜다 (표적이 하나면 같은 적에게 피해 60% 한 줄기 더)." },
    20: { k: "purge", name: "섬멸 프로토콜", tag: "끝날 때 표적 폭발 · 게이지 25%", desc: "끝나는 순간 조준 중이던 적마다 반경 10m 폭발 (피해 90), 게이지 25% 환급." },
  },
  overdrive: {
    10: { k: "guard", name: "충격 흡수막", tag: "발동 시 실드 +90", desc: "발동하는 순간 실드 +90 을 두른다 (지속 동안)." },
    15: { k: "after", name: "가속 잔류", tag: "끝난 뒤 2.5초 추력 ×1.25", desc: "끝난 뒤에도 2.5초 동안 추력 ×1.25 가 남는다." },
    20: { k: "meteor", name: "유성 돌격", tag: "충돌마다 폭발", desc: "들이받을 때마다 그 자리에서 반경 8m 폭발 (충돌 피해의 50%)." },
  },
  swarm: {
    10: { k: "salvo", name: "포화 확장", tag: "미사일 +4 · 표적 +2", desc: "미사일 +4발, 표적 분배 +2기.", add: { n: 4, targets: 2 } },
    15: { k: "refund", name: "재충전 회로", tag: "다 쏘면 게이지 20%", desc: "모두 쏘고 나면 게이지 20% 를 돌려받는다." },
    20: { k: "rain", name: "종말의 비", tag: "끝에 표적마다 대형탄", desc: "다 쏜 뒤 하늘 높이 쏘아 올린 대형 미사일이 표적마다 한 발씩 내리꽂힌다 (한 발 피해 ×2.5)." },
  },
  emp: {
    10: { k: "current", name: "잔류 전류", tag: "마비된 적 초마다 피해", desc: "마비된 적에게 1초마다 전류 피해 (충격파 피해의 15%)." },
    15: { k: "barrier", name: "전자 방벽", tag: "충격파 순간 실드 +120", desc: "충격파를 터뜨리는 순간 실드 +120 (6초)." },
    20: { k: "overload", name: "과부하 폭발", tag: "반경 ×1.15 · 마비 끝에 폭발", desc: "반경 ×1.15. 마비가 끝나는 순간 마비됐던 적이 저마다 반경 8m 로 터진다 (충격파 피해의 80%).", mul: { radius: 1.15 } },
  },
  aegis: {
    10: { k: "mend", name: "응급 수리", tag: "발동 시 체력 15% · 내구 ×1.1", desc: "발동하는 순간 체력 15% 회복, 방벽 내구 ×1.1.", mul: { shield: 1.1 } },
    15: { k: "recharge", name: "반사 회로", tag: "반사마다 게이지 2%", desc: "적 레이저를 되돌릴 때마다 게이지 2% 환급 (한 번 발동에 최대 20%), 반사 범위 ×1.1.", mul: { reach: 1.1 } },
    20: { k: "revive", name: "불멸의 방벽", tag: "깨지면 한 번 되살아남", desc: "방벽이 깨져도 한 번 내구 50% 로 다시 살아난다." },
  },
  orbital: {
    10: { k: "shock", name: "열압력 탄두", tag: "피해 ×1.15 · 마비 1.5초", desc: "본 빔 피해 ×1.15, 맞은 적은 1.5초 마비.", mul: { dmg: 1.15 } },
    15: { k: "second", name: "이중 포격", tag: "1.2초 뒤 한 발 더", desc: "1.2초 뒤 같은 자리에 빔이 한 번 더 꽂힌다 (피해 50%)." },
    20: { k: "lance", name: "궤도 창", tag: "끝에 정밀 빔 3발", desc: "끝나는 순간 포격 지점 둘레의 가까운 적 3기에 정밀 빔이 하나씩 꽂힌다 (피해 40%)." },
  },
};
export const skillMs = (id, lv) => ((MS[id] || MS[SKILL_DEF])[lv] || null);   // 이정표 효과 또는 null
export const skillFork = (id, lv) => ((BR[id] || BR[SKILL_DEF])[lv] || null);   // [A, B] 또는 null (분기 단계가 아님)
// br: 분기 선택 [Lv2, Lv3, Lv5] (0 = A, 1 = B). 아직 사지 않은 단계는 무시한다
//  br[i] = -1 이면 그 분기는 빼고 계산 (격납고에서 '분기 없이 다음 단계' 수치를 보여 줄 때)
const pick = (id, lv, br) => {
  const L = Math.min(SKILL_MAX, lv), out = [];
  SKILL_FORK_LV.forEach((t, i) => { const f = skillFork(id, t); if (f && t <= L && !(br && br[i] === -1)) out.push(f[br && br[i] === 1 ? 1 : 0]); });
  for (const t of SKILL_MS_LV) { const m = skillMs(id, t); if (m && t <= L) out.push(m); }   // 이정표
  return out;
};
export const skillOpts = (id, lv = 1, br) => Object.fromEntries(pick(id, lv, br).map((o) => [o.k, true]));
// 스킬 수치 (레벨·분기·이정표 반영). lv 는 1~20
export function skillStat(id, lv = 1, br) {
  const t = T[id] || T[SKILL_DEF], hi = HI[id] || HI[SKILL_DEF], L = Math.max(1, Math.min(SKILL_MAX, Math.floor(+lv) || 1)), o = { lv: L }, isInt = {};
  for (const [k, v] of Object.entries(t)) if (Array.isArray(v) && typeof v[0] === "number") {
    isInt[k] = v.every(Number.isInteger);
    const a = v[Math.min(5, L) - 1], h = hi[k];
    o[k] = L <= 5 || !h ? a : L <= 10 ? a + (h[0] - a) * (L - 5) / 5 : h[0] + (h[1] - h[0]) * (L - 10) / 10;   // Lv.6~20: HI 를 따라 고르게
  }
  const fixed = new Set();   // 분기가 고정한 값 (예: 단일 집중 표적 1) 은 뒤의 이정표가 바꾸지 않는다
  for (const op of pick(id, L, br)) {   // 고른 분기 → 이정표 차례
    for (const [k, x] of Object.entries(op.mul || {})) if (o[k] !== undefined && !fixed.has(k)) o[k] *= x;
    for (const [k, x] of Object.entries(op.add || {})) if (!fixed.has(k)) o[k] = (o[k] || 0) + x;
    for (const [k, x] of Object.entries(op.set || {})) { o[k] = x; fixed.add(k); }
  }
  for (const k of Object.keys(o)) if (k !== "lv") o[k] = isInt[k] ? Math.max(1, Math.round(o[k])) : Math.round(o[k] * 100) / 100;
  return o;
}
export const skillRows = (id) => (T[id] || T[SKILL_DEF]).rows;
// 옛 화면용 요약: Lv.3 · Lv.5 분기 이름 · Lv.10/15/20 이정표 이름
export const skillMilestone = (id) => { const f = (lv) => skillFork(id, lv).map((o) => o.name).join(" / "); return { m3: `분기 ${f(3)}`, m5: `분기 ${f(5)}`, ms: SKILL_MS_LV.map((t) => `Lv.${t} ${skillMs(id, t).name}`).join(" · ") }; };
// 설명글 (레벨·분기 수치 반영)
export function skillDesc(id, lv = 1, br) {
  const s = skillStat(id, lv, br), op = skillOpts(id, lv, br);
  switch (id) {
    case "lockon": return op.focus ? `${s.dur}초 동안 조준선에 가장 가까운 적 하나를 끝까지 자동 조준해 굵은 광선을 연사합니다.` : `${s.dur}초 동안 시야 안의 적을 최대 ${s.targets}기까지 자동 조준해 열 없이 고속 연사합니다.`;
    case "overdrive": return `${s.dur}초 동안 추력 ×${s.boost}·최고 속도 상승, 받는 피해 ×${s.take}. 스쳐 지나간 적에게 충돌 피해 ${s.ram}.`;
    case "swarm": return op.focus ? `유도 미사일 ${s.n}발을 조준선에 가장 가까운 적 하나에 모두 쏟아붓습니다. 락온이 필요 없습니다.` : `유도 미사일 ${s.n}발을 앞쪽의 적 여럿에게 나눠 연속 발사합니다. 락온이 필요 없습니다.`;
    case "emp": return `충전 후 반경 ${s.radius}m에 전자기 충격파. 적을 ${s.stun}초간 마비시키고 피해를 주며, 날아오는 미사일을 없앱니다.`;
    case "aegis": return `${s.dur}초 동안 강한 방벽을 두르고, 다가오는 적 레이저를 쏜 적에게 되돌려 보냅니다.`;
    case "orbital": return `조준한 지점을 표시하고 ${s.delay}초 뒤 위성 레이저를 내리꽂아 반경 ${s.radius}m를 초토화합니다.`;
  }
  return (SKILLS[id] || {}).desc || "";
}
