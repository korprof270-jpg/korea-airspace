// 테마 보스 정의: 맵 테마 표 + 보스 정의 10종 + 차체 갈아입히기(reskin) + 형태 변화·약점·움직임 (돌파 작전)
//  · 돌파 작전(strike.js)은 원래 BOSS 표의 유닛·드론을 "차체"로 소환한다. 보스 두뇌가 그 차체를 받아
//    맵 테마에 맞는 보스로 갈아입힌다 — 같은 액터를 그대로 쓰므로 체력바·점수·격파 처리는 그대로
//  · 진영: earth(지구 맵 — 점령한 에이아 기계) · machine(기계제국 맵) · ail(에일 행성 맵)
//  · 체력 66% → 2단계(장갑판이 떨어지고 부품이 펼쳐지며 약점이 열린다) · 33% → 3단계(더 펼쳐지고 빛이 세진다)
//  · 약점: 빛나는 구. 맞히면 보스에게 2.2배 피해 (조준·락온 가능)
//  · 실내 보스(indoor: 지하·내부 같은 좁은 실내 맵): 천장 거미 · 굴착 드릴 · 드론 모함 · 방어망 코어. 방(바닥·천장·폭)에 맞춰 크기를 줄이고
//    테마 표의 indoor(없으면 테마 색으로 만든 기본 실내 테마)로 갈아입는다 — 다른 테마의 실내 맵에도 그대로 쓸 수 있다
import * as THREE from "../../vendor/three.module.min.js";
import { buildBossModel, glowTick, lifeTick, dressKit } from "./bossmodels.js";
import "./bossbodies.js";   // 3차 보스 원형 16종 등록
import { BossParts } from "./bossparts.js";
import { PAT_COMPAT } from "./bosspatterns.js";
import { seen } from "../fairfire.js";

const V3 = THREE.Vector3, _v = new V3(), _w = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const WEAK_K = 2.2, WEAK_HP = 1e6;

// ── 맵 테마 표 ──
// fac 진영 · adj 이름 앞말 · calls 스테이지 보스 호출명 · skin 색 · deco 장식 · motion { float 저중력(느리고 크게 떠다님), sea 떠오름·잠김 }
// sig 테마 대표 패턴(2·3단계에 더해진다) · fl 패턴 맛(이름·색·투사체 모양·먼지 색·잔류) · pref 잘 어울리는 보스
export const THEMES = {
  city: { fac: "earth", adj: "네온", calls: ["형광", "야경"], skin: { body: 0x2a2f45, dark: 0x14161f, trim: 0x3a4260, glow: 0xff3ad0 }, deco: "neon", sig: ["cage", "column"], pref: ["b_halo", "m_wisp"],
    // 실내(지하철·하수도): 공사장 노랑 띠 + 지하철 형광 시안
    indoor: { adj: "지하", calls: ["막차", "환승", "배수구"], skin: { body: 0x3a3c44, dark: 0x16171c, trim: 0xc8a02a, glow: 0x3af0ff }, deco: "metro", pref: ["i_borer", "i_spider"],
      fl: { web: { name: "고압선 그물 — 틈으로 빠져나가라!", col: 0x3af0ff }, drop: { name: "천장 낙하 — 빛 원 밖으로!", col: 0xffb030 }, bore: { name: "굴착 돌진 — 터널 옆으로 비켜라!", col: 0xffb030, puff: 0x8a7a68 }, carrier: { name: "정비 드론 떼 발진" }, sweep: { col: 0x3af0ff }, fan: { col: 0x3af0ff }, column: { name: "천장 방전 — 빛 원 밖으로!", col: 0x3af0ff } } },
    fl: { cage: { name: "네온 격자 — 틈으로 빠져나가라!", col: 0xff3ad0 }, column: { name: "광고탑 낙뢰 — 빛 원 밖으로!", col: 0x3af0ff }, fan: { col: 0xff3ad0 }, sweep: { col: 0x3af0ff } } },
  factory: { fac: "earth", adj: "항만", calls: ["기중기", "부두"], skin: { body: 0xd0782a, dark: 0x2e2a28, trim: 0x8a8f96, glow: 0xffb040 }, deco: "crane", sig: ["lob", "wave"], pref: ["b_forge", "m_hound"],
    fl: { lob: { name: "컨테이너 투하 — 경고 원 밖으로!", proj: "box", col: 0xff8a3a, size: 1.7 }, wave: { name: "해일 충격파 — 높이 떠라!", col: 0x6ad0ff, puff: 0xcfefff }, rain: { name: "함포 사격 — 경고 원 밖으로!" } } },
  canyon: { fac: "earth", adj: "협곡", calls: ["채굴기", "붉은 송곳"], skin: { body: 0xa0522d, dark: 0x3a2418, trim: 0xc8a070, glow: 0xff7030 }, deco: "drill", sig: ["fissure", "lob"], pref: ["m_hound", "b_forge"],
    // 실내(폐광 갱도·동굴): 녹슨 광산 철 + 광맥 주황
    indoor: { adj: "폐광", calls: ["막장", "광맥", "갱목"], skin: { body: 0x5a4234, dark: 0x22180f, trim: 0xc8a050, glow: 0xff8a2a }, deco: "drill", pref: ["i_borer", "i_digger"],
      fl: { bore: { name: "굴착 돌진 — 갱도 옆으로 비켜라!", col: 0xff8a2a, puff: 0x8a6a4a }, drop: { name: "낙반 — 빛 원 밖으로!", col: 0xffa040 }, web: { name: "갱목 철망 — 틈으로 빠져나가라!", col: 0xff8a2a }, column: { name: "광맥 폭발 — 빛 원 밖으로!", col: 0xff8a2a } } },
    fl: { fissure: { name: "암반 균열 — 선 밖으로!", puff: 0xb06040, col: 0xff7a3a }, lob: { name: "낙석 투척 — 경고 원 밖으로!", proj: "shard", col: 0xc06a3a, size: 1.5 }, charge: { name: "드릴 돌진!" } } },
  snow: { fac: "earth", adj: "빙결", calls: ["눈사태", "백야"], skin: { body: 0xe6eef6, dark: 0x4a5a72, trim: 0xa8d8f0, glow: 0x7fe0ff }, deco: "ice", sig: ["fissure", "lob"], pref: ["b_colossus", "m_stalker"],
    fl: { fissure: { name: "눈사태 — 균열 선 밖으로!", col: 0x3a9cff, puff: 0xffffff, big: true }, lob: { name: "고드름 투하 — 경고 원 밖으로!", proj: "shard", col: 0xaef0ff, size: 1.4 }, rain: { name: "우박 포격 — 경고 원 밖으로!", col: 0x3a9cff }, wave: { name: "냉기 파동 — 높이 떠라!", col: 0x3a9cff, puff: 0xffffff } } },
  island: { fac: "earth", adj: "용암", calls: ["분화", "흑요석"], skin: { body: 0x3a302c, dark: 0x1a1412, trim: 0x5a4a40, glow: 0xff5a1a }, deco: "lava", sig: ["lob", "fissure", "cloud"], pref: ["b_forge", "m_stalker"],
    indoor: { adj: "해식동굴", calls: ["밀물", "분기공", "주상절리"], skin: { body: 0x3a3c40, dark: 0x16181a, trim: 0x4af0d0, glow: 0x3af0ff }, deco: "lava", pref: ["i_spider", "i_hive"],
      fl: { drop: { name: "종유석 낙하 — 빛 원 밖으로!", col: 0x4af0d0 }, web: { name: "어망 그물 — 틈으로 빠져나가라!", col: 0x4af0d0 }, column: { name: "분기공 물기둥 — 빛 원 밖으로!", col: 0x9af0ff }, carrier: { name: "수중 드론 떼 발진" }, sweep: { col: 0x4af0d0 }, fan: { col: 0x4af0d0 } } },
    fl: { lob: { name: "화산탄 — 경고 원 밖으로!", proj: "spore", col: 0xff5a1a, size: 1.5 }, fissure: { name: "용암 균열 — 선 밖으로!", col: 0xff4a10, puff: 0xff8a3a, linger: 2.5 }, cloud: { name: "화산재 구름 — 구름 밖으로!", col: 0x8a6a5a, puff: 0x5a4a40 }, rain: { name: "분화 포격 — 경고 원 밖으로!", col: 0xff5a1a } } },
  moon: { fac: "earth", adj: "월면", calls: ["고요", "정적"], skin: { body: 0xc8ccd4, dark: 0x3a3e48, trim: 0x8a92a0, glow: 0x9ad0ff }, deco: "moon", motion: { float: true }, sig: ["gravity", "wave"], pref: ["b_halo", "m_bastion"],
    fl: { gravity: { name: "저중력장 — 바깥으로 밀어 나가라!", col: 0x9ad0ff }, wave: { name: "월진 충격파 — 높이 떠라!", col: 0xd0e0ff, puff: 0xc8ccd4 }, slam: { name: "저중력 착지 — 높이 떠라!" } } },
  airbase: { fac: "earth", adj: "활주로", calls: ["관제", "폭격"], skin: { body: 0x6a7a6a, dark: 0x2a302a, trim: 0x9aa49a, glow: 0xffc040 }, deco: "military", sig: ["dive", "carrier"], pref: ["b_manta", "m_skiff"],
    indoor: { adj: "지하 격납고", calls: ["승강판", "방폭문", "격납"], skin: { body: 0x5a6468, dark: 0x1c2024, trim: 0xc8a02a, glow: 0xffb040 }, deco: "military", pref: ["i_hive", "i_grid"],
      fl: { carrier: { name: "요격 드론 편대 발진" }, drop: { name: "천장 크레인 낙하 — 빛 원 밖으로!", col: 0xffb040 }, web: { name: "방폭 격자 — 틈으로 빠져나가라!", col: 0xffb040 }, column: { name: "연료 배관 폭발 — 빛 원 밖으로!", col: 0xff7a2a }, sweep: { col: 0xffb040 }, fan: { col: 0xffb040 } } },
    fl: { dive: { name: "폭격 비행 — 경고 선 밖으로!", col: 0xffb040 }, carrier: { name: "출격 편대 발진" }, barrage: { name: "대지 미사일 일제 사격" } } },
  frost: { fac: "earth", adj: "교란", calls: ["백색소음", "북극성"], skin: { body: 0xdfe8ee, dark: 0x3a4a58, trim: 0x60c0c8, glow: 0x5af0e0 }, deco: "antenna", sig: ["fan", "cage"], pref: ["b_halo", "m_bastion"],
    fl: { fan: { name: "교란 전파 — 광선 사이로!", col: 0x5af0e0 }, cage: { name: "전파 격자 — 틈으로!", col: 0x5af0e0 }, lob: { name: "얼음 포탄 — 경고 원 밖으로!", proj: "shard", col: 0xaef0ff } } },
  palace: { fac: "earth", adj: "단풍", calls: ["홍예", "단청"], skin: { body: 0x8a2a20, dark: 0x2a1410, trim: 0xd8a040, glow: 0xffa040 }, deco: "gold", sig: ["cloud", "fan"], pref: ["b_colossus", "m_wisp"],
    fl: { cloud: { name: "단풍 회오리 — 회오리 밖으로!", col: 0xff7a30, puff: 0xff9a40 }, fan: { name: "부채 광선 — 광선 사이로!", col: 0xffa040 } } },
  empire: { fac: "machine", adj: "근위", calls: ["왕관", "집정관"], skin: { body: 0x2a2a34, dark: 0x121218, trim: 0xc8a040, glow: 0xff3040 }, deco: "gold", sig: ["clones", "cage"], pref: ["b_halo", "m_wisp"],
    fl: { clones: { name: "근위 분신 — 진짜를 찾아라!", col: 0xffd060 }, cage: { name: "질서의 격자 — 틈으로!", col: 0xff3040 } } },
  outpost: { fac: "machine", adj: "전초", calls: ["녹슨 창", "모래폭풍"], skin: { body: 0x7a4a32, dark: 0x2a1a14, trim: 0xa06a40, glow: 0xff6030 }, deco: "rust", sig: ["lob", "fissure", "charge"], pref: ["m_hound", "b_colossus"],
    fl: { lob: { name: "낙석 포격 — 경고 원 밖으로!", proj: "shard", col: 0xc06a3a, size: 1.5 }, fissure: { name: "협곡 균열 — 선 밖으로!", puff: 0xa05a30 } } },
  vault: { fac: "machine", adj: "봉인", calls: ["금고지기", "코어"], skin: { body: 0x1e2a3a, dark: 0x0e141c, trim: 0x4a6a8a, glow: 0x3ad0ff }, deco: "data", sig: ["cage", "blink", "mines"], pref: ["b_halo", "m_wisp"],
    fl: { cage: { name: "봉인 격자 — 틈으로!", col: 0x3ad0ff }, mines: { name: "데이터 기뢰 살포", col: 0x3ad0ff, kind: "box" }, blink: { name: "위상 도약 — 나타날 자리를 피하라!", col: 0x3ad0ff } } },
  foundry: { fac: "machine", adj: "용광로", calls: ["주조", "쇳물"], skin: { body: 0x4a4440, dark: 0x1e1a18, trim: 0x8a7a6a, glow: 0xff7a20 }, deco: "furnace", sig: ["fissure", "lob", "cloud"], pref: ["b_forge", "m_hound"],
    fl: { fissure: { name: "쇳물 붓기 — 선 밖으로!", col: 0xff7a20, puff: 0xffa040, linger: 2.5 }, lob: { name: "쇳물 덩어리 투척 — 경고 원 밖으로!", proj: "orb", col: 0xff8a30, size: 1.4 }, cloud: { name: "증기 분출 — 구름 밖으로!", col: 0xd0d0d0, puff: 0xe0e0e0 } } },
  spaceport: { fac: "machine", adj: "발사대", calls: ["카운트다운", "궤도"], skin: { body: 0xd0d4da, dark: 0x2a2e36, trim: 0xe05a30, glow: 0xffa040 }, deco: "rocket", sig: ["column", "dive"], pref: ["b_manta", "m_skiff"],
    fl: { column: { name: "궤도 포격 — 빛 원 밖으로!", col: 0xffa040 }, dive: { name: "추진 돌입 — 경고 선 밖으로!" }, barrage: { name: "소형 로켓 일제 발사" } } },
  mars: { fac: "machine", adj: "화성", calls: ["붉은 먼지", "녹슨 왕"], skin: { body: 0x6a3a28, dark: 0x241610, trim: 0x9a6a48, glow: 0xff6a30 }, deco: "rust", sig: ["fissure", "lob", "charge"], pref: ["b_forge", "b_colossus"],
    fl: { fissure: { name: "땅이 갈라진다 — 선 밖으로!", puff: 0xa05a30, col: 0xff7a3a }, lob: { name: "바위 포격 — 경고 원 밖으로!", proj: "shard", col: 0xc06a3a, size: 1.5 } } },
  orbit: { fac: "machine", adj: "궤도", calls: ["아크라이트", "무중력"], skin: { body: 0xb8c0cc, dark: 0x262c36, trim: 0x6a7a90, glow: 0x7ab0ff }, deco: "ring", motion: { float: true }, sig: ["blink", "gravity", "column"], pref: ["b_halo", "m_bastion"],
    fl: { gravity: { name: "인력 고리 — 바깥으로!", col: 0x7ab0ff }, column: { name: "궤도 광선 — 빛 원 밖으로!", col: 0x9ad0ff }, blink: { name: "무중력 도약 — 나타날 자리를 피하라!", col: 0x7ab0ff } } },
  ail: { fac: "ail", adj: "합창", calls: ["첫 소절", "어미별"], skin: { body: 0x3a1e5a, dark: 0x1a0d2e, trim: 0x7a4ab0, glow: 0xd080ff, rim: 0xe0b0ff, org: true }, deco: "choir", sig: ["wave", "clones"], pref: ["b_hive", "m_wisp"],
    fl: { wave: { name: "공명파 — 높이 떠라!", col: 0xd080ff, puff: 0xe0b0ff }, clones: { name: "메아리 분신 — 진짜를 찾아라!", col: 0xe0b0ff }, mines: { name: "음표 기뢰", col: 0xd080ff, kind: "spore" } } },
  aildune: { fac: "ail", adj: "유리", calls: ["모래가오리", "신기루"], skin: { body: 0xc89a5a, dark: 0x4a3018, trim: 0xffd890, glow: 0xffb040, rim: 0xffe0a0, org: true }, deco: "glass", sig: ["blink", "lob", "dive"], pref: ["b_manta", "m_stalker"],
    fl: { lob: { name: "유리 파편 투척 — 경고 원 밖으로!", proj: "shard", col: 0xffd890 }, blink: { name: "모래 잠행 — 솟아오를 자리를 피하라!", col: 0xffb040, puff: 0xd8b070 }, dive: { name: "모래 돌입 — 경고 선 밖으로!", puff: 0xd8b070 }, fissure: { name: "유리 균열 — 선 밖으로!", puff: 0xffe0a0 } } },
  ailsea: { fac: "ail", adj: "심해", calls: ["해일", "물빛"], skin: { body: 0x1e5a6a, dark: 0x0d2a34, trim: 0x3ab0b0, glow: 0x5affe0, rim: 0xa0fff0, org: true }, deco: "sea", motion: { sea: true }, sig: ["wave", "dive"], pref: ["b_hive", "m_bastion"],
    fl: { wave: { name: "해일 — 높이 떠라!", col: 0x5affe0, puff: 0xd0ffff }, dive: { name: "물보라 돌입 — 경고 선 밖으로!", puff: 0xd0ffff }, mines: { name: "빛 해파리 기뢰", col: 0x5affe0, kind: "spore" } } },
  ailwood: { fac: "ail", adj: "포자", calls: ["균사", "이끼 노래"], skin: { body: 0x2e4a26, dark: 0x142010, trim: 0x6a8a3a, glow: 0x9aff5a, rim: 0xc0ff90, org: true }, deco: "spore", sig: ["cloud", "mines"], pref: ["b_colossus", "m_stalker"],
    fl: { cloud: { name: "포자 구름 — 구름 밖으로!", col: 0x9aff5a, puff: 0xb0e070 }, mines: { name: "포자 주머니", col: 0x9aff5a, kind: "spore" }, fissure: { name: "뿌리 솟음 — 선 밖으로!", puff: 0x6a8a3a, col: 0x9aff5a } } },
  ailsky: { fac: "ail", adj: "폭풍", calls: ["천둥 노래", "무덤지기"], skin: { body: 0x2a3050, dark: 0x12162a, trim: 0x5a6aa0, glow: 0x8ab8ff, rim: 0xb0d0ff, org: true }, deco: "storm", sig: ["column", "fan"], pref: ["b_manta", "m_skiff"],
    fl: { column: { name: "번개 기둥 — 빛 원 밖으로!", col: 0xa8c8ff }, fan: { name: "전격 날개 — 광선 사이로!", col: 0x8ab8ff }, wave: { name: "천둥 공명 — 높이 떠라!", col: 0x8ab8ff } } },
};
const DEFAULT_THEME = { fac: "machine", adj: "강철", calls: ["강철", "망치"], skin: { body: 0x5a606a, dark: 0x1e2228, trim: 0x8a929e, glow: 0xff4a3a }, deco: "military", sig: ["mines"], fl: {} };
// 외피에 진영 표시: 모델(bossmodels.js)이 진영별 꼴·결을 고른다 (earth 둥근 도장 철판 · machine 각진 흑철 · ail 유선형 생체)
for (const th of [...Object.values(THEMES), DEFAULT_THEME]) { th.skin.fac = th.fac; if (th.indoor && th.indoor.skin) th.indoor.skin.fac = th.fac; }
// 실내 테마: 테마 표의 indoor 가 있으면 그것, 없으면 그 테마의 색·장식으로 만든 기본 실내 테마 (다른 테마의 실내 맵용)
export function indoorTheme(th) {
  const I = th.indoor || {};
  return { adj: I.adj || `${th.adj} 지하`, calls: I.calls || th.calls, skin: I.skin || th.skin, deco: I.deco || th.deco, pref: I.pref || [], fl: Object.assign({}, th.fl || {}, I.fl || {}) };
}
export function themeFor(mapId) { return THEMES[mapId] || THEMES[String(mapId).replace(/_r\d+$/, "")] || DEFAULT_THEME; }   // 돌파 작전 지역 맵(city_r1 등)은 기본맵 테마
export function factionOf(mapId) { return themeFor(mapId).fac; }

// ── 보스 정의: arch 모델 원형 · type 차체 이동(ground 지상 · ship 떠 있는 함선 · air 비행) · s 크기 · noun 이름 · p1~p3 단계별 패턴 ──
export const DEFS = {
  m_stalker: { arch: "strider", type: "ground", mid: true, s: 0.72, noun: "보행 포대", p1: ["fissure", "barrage"], p2: ["fissure", "mines", "slam"], p3: ["fissure", "mines", "slam", "cage"] },
  m_hound: { arch: "crawler", type: "ground", mid: true, s: 0.68, noun: "돌격 궤도차", p1: ["charge", "lob"], p2: ["charge", "lob", "wave"], p3: ["charge", "cage", "lob", "wave"] },
  m_bastion: { arch: "warden", type: "ship", mid: true, s: 0.7, noun: "부유 포대", p1: ["fan", "rain"], p2: ["fan", "gravity", "rain"], p3: ["fan", "gravity", "column"] },
  m_skiff: { arch: "raptor", type: "air", mid: true, s: 0.72, noun: "강습익", p1: ["dive", "barrage"], p2: ["dive", "carrier", "fan"], p3: ["dive", "fan", "mines"] },
  m_wisp: { arch: "raptor", type: "air", mid: true, s: 0.6, noun: "환영익", p1: ["blink", "mines"], p2: ["clones", "mines", "dive"], p3: ["clones", "blink", "cloud", "dive"] },
  b_colossus: { arch: "strider", type: "ground", s: 1.3, noun: "거신 보행기", p1: ["slam", "fissure", "barrage"], p2: ["fissure", "cage", "mines", "slam"], p3: ["fissure", "cage", "wave", "mines", "blink"] },
  b_forge: { arch: "crawler", type: "ground", s: 1.25, noun: "공성 기지", p1: ["lob", "sweep", "rain"], p2: ["fan", "lob", "fissure", "carrier"], p3: ["fan", "fissure", "column", "cloud", "lob"] },
  b_halo: { arch: "warden", type: "ship", s: 1.2, noun: "요새 원반", p1: ["fan", "barrage", "rain"], p2: ["fan", "gravity", "cage", "carrier"], p3: ["fan", "gravity", "cage", "blink", "column"] },
  b_manta: { arch: "raptor", type: "air", s: 1.3, noun: "폭격 거익", p1: ["dive", "barrage", "fan"], p2: ["dive", "clones", "mines", "fan"], p3: ["dive", "clones", "cloud", "column", "fan"] },
  b_hive: { arch: "warden", type: "ship", s: 1.05, noun: "모함 둥지", p1: ["carrier", "mines", "rain"], p2: ["carrier", "gravity", "mines", "lob"], p3: ["carrier", "gravity", "cloud", "fan", "column"] },
  // ── 실내 보스 (indoor): 방에 맞춰 크기를 줄인다. hp 는 차체(지상 = 중전차 1배, 비행 = 강습선) 체력 배율 ──
  //  drop 천장 낙하 · web 고압선 그물(격자를 천장 아래로) · bore 굴착 돌진(벽까지 곧게) — bossbrain.js
  i_crawler: { arch: "spider", type: "ground", indoor: true, mid: true, climb: true, s: 0.62, hp: 3.5, noun: "배관 거미", p1: ["mines", "sweep"], p2: ["drop", "mines", "sweep"], p3: ["drop", "web", "mines"] },
  i_digger: { arch: "borer", type: "ground", indoor: true, mid: true, s: 0.6, hp: 3.5, noun: "소형 굴착기", p1: ["bore", "lob"], p2: ["bore", "lob", "fissure"], p3: ["bore", "fissure", "wave"] },
  i_swarm: { arch: "hive", type: "air", indoor: true, mid: true, s: 0.62, hp: 2.4, noun: "정비 드론 모선", p1: ["carrier", "sweep"], p2: ["carrier", "mines"], p3: ["carrier", "mines", "fan"] },
  i_spider: { arch: "spider", type: "ground", indoor: true, climb: true, s: 1.4, hp: 6, noun: "천장 거미", p1: ["drop", "mines", "sweep"], p2: ["drop", "web", "mines", "sweep"], p3: ["drop", "web", "mines", "fan"] },
  i_borer: { arch: "borer", type: "ground", indoor: true, s: 1.3, hp: 6, noun: "굴착 드릴", p1: ["bore", "lob", "fissure"], p2: ["bore", "fissure", "lob", "wave"], p3: ["bore", "wave", "fissure", "mines", "lob"] },
  i_hive: { arch: "hive", type: "air", indoor: true, s: 1.3, hp: 4.6, noun: "드론 모함", p1: ["carrier", "mines", "sweep"], p2: ["carrier", "fan", "mines", "barrage"], p3: ["carrier", "fan", "mines", "cloud"] },
  // 방어망 코어: 벽면 포탑 여럿 + 가운데 코어 (포탑이 살아 있는 동안 코어 무적, 연결선으로 보인다). 모델 없이 strike.js 가 짓는다
  i_grid: { grid: true, type: "grid", indoor: true, noun: "방어망 코어", p1: ["sweep", "mines"], p2: ["fan", "web", "mines", "summon"], p3: ["fan", "web", "column", "mines", "summon"] },
};
// ── 최종 보스 (strike.js stBoss): 네 팔 중장갑 로봇 하나로 — 차체 종류별로 떠 있는 방식만 다르다. 크기는 lordSize ──
{
  const p = { p1: ["quad", "barrage", "sweep", "rain"], p2: ["gyre", "quad", "barrage", "lob", "sweep", "summon", "wave"], p3: ["gyre", "quad", "rain", "column", "sweep", "barrage", "mines", "summon"], lord: true, noun: "군주" };
  DEFS.lord_g = { arch: "lord", type: "ground", s: 2.4, ...p, p1: ["quad", "slam", "barrage", "sweep", "rain"] };
  DEFS.lord_s = { arch: "lordA", type: "ship", s: 1.5, ...p };
  DEFS.lord_a = { arch: "lordA", type: "air", s: 0.8, ...p };
  DEFS.lord_i = { arch: "lord", type: "ground", s: 0.6, indoor: true, hp: 6, ...p, p1: ["quad", "sweep", "mines"], p2: ["quad", "gyre", "mines", "lob"], p3: ["gyre", "quad", "web", "column", "mines"] };
}
// 원래 차체 크기에 맞춘 배율 (초거대 로봇 배율 6.5 → 키 약 105m, 지상 광장 2.6 → 48m, 쌍포 거인 2.85 → 40m)
function lordSize(a, s) { const u = a.unit; if (!u) return s; const x = u.group.scale.x; return u.type === "titan" ? Math.min(2.7, 0.35 + x * 0.32) : u.type === "mech" ? 0.32 * x : s; }
// ── 3차 보스 16종 (bossbodies.js 원형): 실루엣·움직임·부위·패턴이 모두 다르다 ──
//  tier 복잡도 1~3 (뒤 작전일수록 높은 쪽을 고른다) · fac 진영별 어울림 가중치 · roles mid(중간 보스로도: ms 크기) / stage
//  form: 형태 변화 단계 → 움직임 (bossparts.js) · 부위·약점은 원형이 정한다
const T3 = {
  n_serpent: { arch: "serpent", type: "ground", noun: "사슬 열차", tier: 3, fac: { earth: 1, machine: 1.2, ail: 0.6 }, roles: ["stage"], s: 1.25, p1: ["charge", "barrage", "mines"], p2: ["split", "barrage", "mines", "rain"], p3: ["split", "charge", "barrage", "mines", "sweep"], form: { 3: { spd: 1.4 } } },
  n_centipede: { arch: "centipede", type: "ground", noun: "강철 지네", tier: 2, fac: { earth: 0.5, machine: 0.7, ail: 1.7 }, roles: ["mid", "stage"], s: 1.25, ms: 0.85, p1: ["grab", "cloud"], p2: ["grab", "split", "tail", "cloud"], p3: ["grab", "split", "tail", "fissure", "mines"], form: { 2: { spd: 1.25 } } },
  n_walker: { arch: "walker", type: "ground", noun: "보행 요새", tier: 3, fac: { earth: 1, machine: 1.3, ail: 0.3 }, roles: ["stage"], s: 1.1, p1: ["barrage", "rain", "slam"], p2: ["barrage", "rain", "wave", "lob"], p3: ["slam", "wave", "rain", "barrage", "column"], form: { 3: { float: true, spd: 0.8 } } },
  n_brawler: { arch: "brawler", type: "ground", noun: "격투 기갑", tier: 1, fac: { earth: 1.2, machine: 1, ail: 0.5 }, roles: ["mid", "stage"], s: 1.15, ms: 0.82, p1: ["grab", "slam"], p2: ["grab", "slam", "charge", "wave"], p3: ["grab", "charge", "wave", "slam", "fissure"], form: { 3: { spd: 1.5 } } },
  n_sniper: { arch: "sniper", type: "ground", noun: "저격 기갑", tier: 2, fac: { earth: 1.2, machine: 1.1, ail: 0.4 }, roles: ["mid", "stage"], s: 1.1, ms: 0.8, p1: ["rail", "barrage"], p2: ["rail", "mines", "barrage", "blink"], p3: ["rail", "blink", "mines", "cage"], form: { 2: { spd: 0.55 } } },
  n_knight: { arch: "knight", type: "ground", noun: "방패 기사", tier: 2, fac: { earth: 0.9, machine: 1.4, ail: 0.4 }, roles: ["mid", "stage"], s: 1.1, ms: 0.8, p1: ["wall", "charge"], p2: ["wall", "charge", "grab", "sweep"], p3: ["charge", "grab", "sweep", "fan", "cage"], form: { 3: { spd: 1.35, drop: "shield" } } },
  n_hound: { arch: "hound", type: "ground", noun: "사냥개 기갑", tier: 1, fac: { earth: 1, machine: 1, ail: 0.8 }, roles: ["mid", "stage"], s: 1.15, ms: 0.85, p1: ["grab", "barrage"], p2: ["grab", "charge", "mines", "barrage"], p3: ["grab", "charge", "mines", "wave"], form: { 2: { spd: 1.3 } } },
  n_tripod: { arch: "tripod", type: "ground", noun: "포격 삼각대", tier: 2, fac: { earth: 1, machine: 1.1, ail: 0.5 }, roles: ["mid", "stage"], s: 1.0, ms: 0.75, p1: ["lob", "rail"], p2: ["lob", "rail", "rain", "column"], p3: ["rail", "rain", "column", "lob", "fan"], form: { 2: { spd: 0.7 } } },
  n_scorpion: { arch: "scorpion", type: "ground", noun: "전갈 기갑", tier: 2, fac: { earth: 0.8, machine: 0.9, ail: 1.5 }, roles: ["mid", "stage"], s: 1.15, ms: 0.8, p1: ["tail", "grab"], p2: ["tail", "grab", "lob", "fissure"], p3: ["tail", "grab", "fissure", "cloud", "lob"] },
  n_gyro: { arch: "gyro", type: "ship", noun: "자이로 링", tier: 2, fac: { earth: 0.8, machine: 1.4, ail: 0.7 }, roles: ["mid", "stage"], s: 1.1, ms: 0.75, p1: ["ringsaw", "fan"], p2: ["ringsaw", "fan", "sweep", "gravity"], p3: ["ringsaw", "fan", "gravity", "column", "sweep"] },
  n_blimp: { arch: "blimp", type: "ship", noun: "모함 비행선", tier: 3, fac: { earth: 1.2, machine: 1, ail: 0.5 }, roles: ["stage"], s: 1.1, p1: ["carrier", "carpet"], p2: ["carrier", "carpet", "mines", "rain"], p3: ["carpet", "carrier", "mines", "barrage", "column"] },
  n_swarm: { arch: "swarm", type: "ship", noun: "군체 구체", tier: 3, fac: { earth: 0.4, machine: 0.7, ail: 1.8 }, roles: ["mid", "stage"], s: 1.1, ms: 0.75, p1: ["pods", "mines"], p2: ["pods", "cloud", "mines", "fan"], p3: ["pods", "cloud", "fan", "gravity", "ringsaw"] },
  n_heli: { arch: "heli", type: "air", noun: "공격 헬기", tier: 1, fac: { earth: 1.4, machine: 0.9, ail: 0.3 }, roles: ["mid", "stage"], s: 1.15, ms: 0.8, p1: ["downdraft", "barrage"], p2: ["downdraft", "barrage", "sweep", "rain"], p3: ["downdraft", "barrage", "sweep", "mines", "dive"] },
  n_tilt: { arch: "tilt", type: "air", noun: "틸트로터", tier: 2, fac: { earth: 1.2, machine: 1, ail: 0.4 }, roles: ["mid", "stage"], s: 1.1, ms: 0.8, p1: ["carpet", "mines"], p2: ["carpet", "tdash", "mines", "dive"], p3: ["tdash", "carpet", "dive", "mines", "fan"], form: { 2: { orbit: 1.6 } } },
  n_wing: { arch: "wing", type: "air", noun: "전익 폭격기", tier: 3, fac: { earth: 1, machine: 1.2, ail: 0.6 }, roles: ["stage"], s: 1.1, p1: ["carpet", "dive"], p2: ["carpet", "dive", "barrage", "sweep"], p3: ["carpet", "dive", "barrage", "column", "fan"] },
  n_morph: { arch: "morph", type: "air", noun: "변신 기갑", tier: 3, fac: { earth: 0.9, machine: 1.4, ail: 0.4 }, roles: ["mid", "stage"], s: 1.25, ms: 0.9, p1: ["blink", "barrage", "fan"], p2: ["tdash", "barrage", "fan", "dive"], p3: ["tdash", "dive", "clones", "fan", "barrage"], form: { 2: { orbit: 1.8 } } },
};
// 기존 정의의 복잡도 (고르기용)
for (const k of ["m_stalker", "m_hound", "m_bastion", "m_skiff", "m_wisp"]) DEFS[k].tier = 1;
for (const k of ["b_colossus", "b_forge", "b_halo", "b_manta", "b_hive"]) DEFS[k].tier = 2;
// 3차 정의 등록: 스테이지용(key) + 중간 보스용(key_m: 작게, 패턴 하나씩 덜)
for (const k in T3) {
  const d = T3[k];
  if (d.roles.includes("stage")) DEFS[k] = Object.assign({}, d, { base: k });
  if (d.roles.includes("mid")) DEFS[k + "_m"] = Object.assign({}, d, { base: k, mid: true, s: d.s * (d.ms || 0.8), p2: d.p2.slice(0, 3), p3: d.p3.slice(0, 4) });
}
export const NEW_DEFS = Object.keys(T3);
// 실내 보스 목록 (중간 보스 · 스테이지/최종 보스)
export const INDOOR = { mid: ["i_crawler", "i_digger", "i_swarm"], stage: ["i_spider", "i_borer", "i_hive", "i_grid"] };
// 실내 보스 고르기: 씨앗 난수 R (협동에서 모두 같게). 테마 실내 표의 pref 는 세 배로 자주. 개발 검사용 mode._bossForce 가 실내 보스면 그것
export function indoorPick(mode, stage, R = Math.random) {
  const L = INDOOR[stage ? "stage" : "mid"];
  if (mode._bossForce && DEFS[mode._bossForce] && DEFS[mode._bossForce].indoor) return mode._bossForce;
  const it = indoorTheme(themeFor(mode.s.map.id)), w = L.map((k) => (it.pref.includes(k) ? 3 : 1)), tot = w.reduce((x, y) => x + y, 0);
  let x = R() * tot;
  for (let i = 0; i < L.length; i++) { if ((x -= w[i]) < 0) return L[i]; }
  return L[0];
}
// 그 자리의 실내 공간 { floor, ceil, w(좁은 쪽 폭) }: 맵이 def.space 를 주면 그것, 아니면 광선으로 잰다 (위로 천장, 네 방향으로 벽)
const _sp = new V3(), _sd = new V3();
export function indoorSpace(w, x, z) {
  if (w.def && w.def.space) { const r = w.def.space(x, z); if (r) return r; }
  const col = w.col, f = w.h(x, z);
  _sp.set(x, f + 2, z);
  const up = col.raycast(_sp, _sd.set(0, 1, 0), 140, 1.5, 0.3), ceil = up < 0 ? w.ceiling || f + 140 : f + 2 + up;
  _sp.y = f + Math.min(6, (ceil - f) * 0.5);
  const run = (dx, dz) => { const d = col.raycast(_sp, _sd.set(dx, 0, dz), 160, 2, 0.3); return d < 0 ? 160 : d; };
  return { floor: f, ceil, w: Math.min(run(1, 0) + run(-1, 0), run(0, 1) + run(0, -1)) };
}
// 차체 종류 → 고를 수 있는 정의
const POOL = { "mid:ground": ["m_stalker", "m_hound"], "mid:air": ["m_skiff", "m_wisp"], "mid:ship": ["m_bastion"], "stage:ground": ["b_colossus", "b_forge"], "stage:air": ["b_manta"], "stage:ship": ["b_halo", "b_hive"] };
// 패턴마다 쓸 수 있는 차체 (테마 보스 전용 표시 T: 갈아입힌 보스만)
export const COMPAT = { charge: ["ground"], dive: ["airT", "shipT"], blink: ["groundT", "airT", "shipT"], clones: ["groundT", "airT", "shipT"], ...PAT_COMPAT };
export function compatible(k, type, themed) { const L = COMPAT[k]; return !L || L.includes(type) || (themed && L.includes(type + "T")); }

const hash = (...xs) => { let h = 2166136261; for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } } return ((h >>> 0) % 100000) / 100000; };

// ── 보스 고르기 (돌파 작전): 같은 보스가 잘 겹치지 않게 ──
//  흐름(stream) = 맵 · 차체 종류(ground·ship·air) · 역할(mid·stage·escort). 칸(slot) = (작전-1)×6 + 스테이지
//  칸마다 정해진 씨앗으로 고르되, 같은 흐름의 앞 3칸과 같은 원형(arch)은 거의 고르지 않고, 스테이지 보스는 같은 칸·앞 칸의 중간 보스와도 다르게
//  뒤 작전일수록 복잡한 몸(tier 3)을, 진영(earth·machine·ail)에 어울리는 몸을, 테마 pref 를 자주 — 결과는 협동에서도 모두 같다(순수 함수)
const _pick = new Map();
const tierWant = (op) => (op <= 2 ? 1 : op <= 5 ? 1.7 : op <= 9 ? 2.3 : 2.9);
function candidates(type, role) {
  const out = [];
  for (const k in DEFS) { const d = DEFS[k]; if (d.indoor || d.grid || d.lord || d.fin || d.type !== type) continue; if (role === "stage" ? d.mid : !d.mid) continue; out.push(k); }
  return out;
}
export function pickSlot(map, type, role, slot) {
  const key = `${map}|${type}|${role}|${slot}`;
  if (_pick.has(key)) return _pick.get(key);
  const L = candidates(type, role === "escort" ? "mid" : role);
  if (!L.length) { _pick.set(key, null); return null; }
  const op = Math.floor(slot / 6) + 1, th = themeFor(map), fac = th.fac || "machine", want = tierWant(op);
  const avoid = new Set();
  for (let d = 1; d <= 3; d++) if (slot - d >= 0) { const q = pickSlot(map, type, role, slot - d); if (q) avoid.add(DEFS[q].arch); }
  if (role === "stage") for (const sl of [slot, slot - 1]) if (sl >= 0) { const q = pickSlot(map, type, "mid", sl); if (q) avoid.add(DEFS[q].arch); }
  if (role === "escort") { const q = pickSlot(map, type, "mid", slot); if (q) avoid.add(DEFS[q].arch); }
  const W = L.map((k) => {
    const d = DEFS[k], t = d.tier || 1, f = (d.fac && d.fac[fac]) || 1;
    const pref = (th.pref || []).includes(k) || (th.pref || []).includes(d.base) ? 1.5 : 1;
    const tw = 0.12 + Math.exp(-((t - want) * (t - want)) / 0.8);   // 복잡도: 맞는 쪽을 자주, 그래도 겹침 피하기보다 세지 않게
    return f * f * pref * tw * (avoid.has(d.arch) ? 0.004 : 1) * (0.55 + 0.9 * hash(map, type, role, slot, k));
  });
  const tot = W.reduce((x, y) => x + y, 0);
  let x = hash(map, type, role, slot, "x") * tot, r = L[L.length - 1];
  for (let i = 0; i < L.length; i++) { if ((x -= W[i]) < 0) { r = L[i]; break; } }
  _pick.set(key, r);
  return r;
}
// ── 진영 미션의 최종 보스: 미션마다 다른 몸 (묶음 결전은 네 팔 로봇 그대로) ──
//  FBOX: 크기 1일 때 가장 긴 변(m) — 큰 차체는 78m · 쌍포 거인 자리는 44m 가 되게 배율을 맞춘다. 함선 차체에는 비행 원형도 떠 있는 보스로 쓴다(f_*)
const FBOX = { n_hound: 15, n_scorpion: 14, b_forge: 15, n_brawler: 12, n_sniper: 19, n_centipede: 33, n_tripod: 27, n_knight: 20, b_colossus: 15, n_walker: 31, n_serpent: 39, n_gyro: 20, b_hive: 18, n_blimp: 28, n_swarm: 18, b_halo: 18, f_manta: 19, f_heli: 18, f_tilt: 21, f_wing: 26, f_morph: 14, b_manta: 19, n_heli: 18, n_tilt: 21, n_wing: 26, n_morph: 14 };
for (const [k, b] of [["f_manta", "b_manta"], ["f_heli", "n_heli"], ["f_tilt", "n_tilt"], ["f_wing", "n_wing"], ["f_morph", "n_morph"]]) { const d = DEFS[b], q = (L) => { const r = L.filter((p) => compatible(p, "ship", true)); return r.length > 1 ? r : [...r, "barrage", "fan"]; }; DEFS[k] = { ...d, type: "ship", fin: true, roles: [], p1: q(d.p1), p2: q(d.p2), p3: q(d.p3) }; }
const FGND = ["n_brawler", "n_hound", "n_scorpion", "b_forge", "n_tripod", "n_sniper", "n_centipede", "n_knight", "b_colossus", "n_walker", "n_serpent"], FSHP = ["f_heli", "b_halo", "f_tilt", "n_gyro", "f_manta", "b_hive", "f_morph", "n_swarm", "f_wing", "n_blimp"];
const FBIG = new Set([5, 7, 12, 15, 20, 22, 27, 30]), FOFF = { earth: 0, machine: 4, ail: 7 };
const F_GN = [1, 2, 6, 8, 14, 17, 18, 21, 24, 26, 29], F_SN = [3, 4, 9, 10, 11, 13, 16, 19, 23, 25, 28];   // strike.js OPS 의 차체(지상 · 함선)와 같게
export function finalPick(camp, n, map) {
  if (FBIG.has(n)) return { key: F_BIGSHIP.has(n) ? "lord_s" : "lord_g", name: "" };
  const g = F_GN.indexOf(n), L = g >= 0 ? FGND : FSHP, i = g >= 0 ? g : F_SN.indexOf(n); if (i < 0) return null;
  const key = L[(i + (FOFF[camp] || 0)) % L.length], th = themeFor(map);
  return { key, name: `${th.adj} ${DEFS[key].noun} '${th.calls[n % th.calls.length]}'` };
}
const F_BIGSHIP = new Set([5]);
// 이 차체를 테마 보스로 바꿀지 · 무엇으로 바꿀지
export function chooseDef(mode, a, type) {
  if (a.indoorDef) return a.indoorDef;                               // 실내 맵: strike.js 가 고른 실내 보스 (최종 보스도)
  if (a.stBoss && a.finDef && DEFS[a.finDef].type === type) return a.finDef;
  if (a.stBoss) return type === "ground" ? "lord_g" : type === "ship" ? "lord_s" : type === "air" ? "lord_a" : null;   // 최종 보스: 네 팔 중장갑 로봇
  const u = a.unit, big = u ? u.group.scale.x : 1;
  if (a.multi || / \d+$/.test(a.name)) return null;                              // 여러 마리 나오는 보스(방패·포격 대장, 붉은 에이스)는 그대로
  if (a.botKind && a.botKind !== "gunship") return null;
  if (u && u.type === "mech" && a.isMidBoss && big > 2) return null; // 쌍포 거인(결전의 중간 보스)은 그대로
  if (type !== "ground" && type !== "ship" && type !== "air") return null;
  if (mode._bossForce !== undefined) { const d = DEFS[mode._bossForce]; return d && !d.indoor && d.type === type ? mode._bossForce : null; }   // 개발 검사용: 정의 고정
  const op = (mode.op && mode.op.n) || 1, si = Math.max(0, mode.si | 0), sd = mode.seed || 0;
  if (op <= 4 && hash(sd, si, mode.wave, a.name) > 0.9) return null;  // 앞 작전에서는 가끔 원래 보스도 나온다
  const role = a.isStageBoss ? "stage" : /호위/.test(a.name) ? "escort" : "mid";
  return pickSlot(String(mode.s.map.id).replace(/_r\d+$/, ""), type, role, (op - 1) * 6 + si);
}

// ── 테마 보스 조종기: 모델·움직임·형태 변화·약점·기본 사격 ──
export class ThemedBoss {
  constructor(brain, defKey) {
    const m = brain.m, c = brain.c, a = brain.a;
    this.b = brain; this.m = m; this.c = c; this.w = brain.w; this.a = a;
    this.key = defKey; this.def = DEFS[defKey]; this.th = themeFor(m.s.map.id);
    this.indoor = !!this.def.indoor;
    if (this.indoor) { const it = indoorTheme(this.th); this.th = Object.assign({}, this.th, { adj: it.adj, calls: it.calls, skin: it.skin, deco: it.deco, fl: it.fl, sig: [], motion: null }); }
    this.type = this.def.type; this.t = Math.random() * 10; this.ph = 1;
    const mo = this.th.motion || {};
    this.float = !!mo.float; this.sea = !!mo.sea;
    const lord = !!this.def.lord;
    let S = lord && !this.indoor ? lordSize(a, this.def.s) : a.stBoss && a.finDef === defKey ? (a.unit && a.unit.type === "mech" ? 44 : a.unit ? 78 : 58) / (FBOX[defKey] || 20) : this.def.s;
    const Q = this.w.quality || "med";
    this.M = buildBossModel(this.def.arch, this.th.skin, this.th.deco, S, Q);
    // 실내: 그 방의 천장 높이 40% · 좁은 쪽 폭 30% 안에 들게 줄인다 (작아지면 한 번 더 짓는다)
    if (this.indoor) {
      const p0 = this._gpos(), sp = (this.sp = indoorSpace(this.w, p0.x, p0.z));
      if (sp) {
        const k = Math.min(1, (0.4 * (sp.ceil - sp.floor)) / this.M.H, (0.3 * sp.w) / (2 * this.M.R));
        if (k < 0.98) { S *= Math.max(0.3, k); this.M = buildBossModel(this.def.arch, this.th.skin, this.th.deco, S, Q); }
      }
    }
    this.S = S;
    // 이름: "빙결 거신 보행기 '눈사태'" (스테이지 보스는 호출명)
    const call = this.th.calls[Math.floor(hash(m.seed || 0, m.si, defKey) * this.th.calls.length)];
    this.name = lord || a.finDef === defKey ? a.name : `${this.th.adj} ${this.def.noun}${a.isStageBoss ? ` '${call}'` : ""}`;
    a.name = this.name;
    this._strip();
    this.unf = this.M.unfold.map((f) => ({ f, k: 0, on: false }));
    this.weak = []; this.lift = 0; this.liftT = 0; this.sink = 0; this.sinkT = 0; this.goto = null; this.gotoSp = 30; this.gait = 0;
    this.fireT = 2.5; this.burst = 0; this.armor0 = a.armor = 0.75;   // 1단계: 장갑판이 피해를 줄인다
    this.climb = 0; this.climbT = 0; this.cH = this.sp ? this.sp.ceil - this.sp.floor : 30; this.spT = 0;   // 천장 거미: 0 바닥 · 1 천장에 거꾸로
    this.orR = 30; this.orHome = null; this.drillSp = 1;
    this.last = this._gpos().clone(); this.yaw = 0; this.bank = 0; this.orbitA = Math.random() * 6.28;
    this.spdK = 1; this.orbK = 1; this.spd = 0;   // 형태 변화 움직임 (bossparts.js def.form)
    this.P = new BossParts(this);                 // 부술 수 있는 부위 · 공격 중 약점 · 마디 충돌
  }
  _gpos() { return this.a.unit ? this.a.unit.group.position : this.a.pos; }

  // 차체 숨기기 + 차체 충돌 상자 끄기 + 부위 지우기 → 새 모델을 얹는다
  _strip() {
    const a = this.a, c = this.c, w = this.w, M = this.M;
    const dummy = new THREE.Object3D(); dummy.visible = false;
    if (a.unit) {
      const u = a.unit, g = u.group, parts = new Set(u.parts);
      for (const r of w.riders || []) {
        let o = Array.isArray(r.src) ? null : r.src, inside = false;
        while (o) { if (o === g) { inside = true; break; } o = o.parent; }
        if (inside || (r.c.owner && (r.c.owner === a || parts.has(r.c.owner)))) { r.src = dummy; r.c.off = true; }
      }
      for (const p of u.parts) c.removeActor(p);
      u.parts = [];
      for (const ch of g.children) ch.visible = false;
      g.scale.setScalar(1);
      g.add(M.root);
      this.home = g.position.clone();
      this.alt = this.type === "ship" ? Math.max(22, g.position.y - this.w.h(g.position.x, g.position.z)) : 0;
      u.update = (dt) => this.update(dt);
      u.onDeath = () => this._death();
      u.dying = (dt) => { if (M.dying) M.dying(dt, g.position.y - this.w.h(g.position.x, g.position.z)); if (u.deadT < 12 && Math.random() < dt * 4) c.fx.smoke(_v.copy(g.position).setY(g.position.y + M.H * 0.5), 1.4 * this.S, 2.2, 0.1, 1.2 * this.S); };
      // 충돌 상자: 새 몸체에 (탄이 맞으면 보스 피해)
      const hit = new THREE.Group(); M.body.add(hit);
      const cols = w.rider(hit, M.boxes.map((b) => [b[0], b[1] - (M.body.position.y || 0), b[2], b[3], b[4], b[5]]), "enemy");
      for (const col of cols) col.owner = a;
    } else {
      // 비행 차체(드론): AI 를 끄고 두뇌가 직접 날린다
      a.kind = "bossfly"; a.static = false;
      for (const ch of a.model.children) ch.visible = false;
      M.root.scale.setScalar(1 / (a.model.scale.x || 1));
      a.model.add(M.root);
      this.home = a.pos.clone();
      this.alt = this.indoor && this.sp ? Math.max(6, Math.min(26, (this.sp.ceil - this.sp.floor) * 0.5)) : 26;   // 실내: 방 높이의 절반
    }
    a.radius = M.R * 0.9; a.cutR = M.R * 2.6; a.bodyR = M.R;
  }

  update(dt) {
    const a = this.a, M = this.M, m = this.m;
    if (!a.alive) return;
    this.t += dt;
    const tgt = this.b._target();
    // 큰 공격 예고: 패턴이 진행 중이면 빛이 서서히 차오르고(약 1.2초), 끝나면 천천히 가라앉는다 (깜박임 없음)
    const act = this.b.act, on = act && act.k !== "morph" ? 1 : 0;
    this.chg = (this.chg || 0) + (on - (this.chg || 0)) * Math.min(1, dt * (on ? 1.4 : 2.5));
    const hpF = a.hp / a.maxHp;
    glowTick(M, this.ph, this.t, hpF, this.chg);
    lifeTick(M, dt, { t: this.t, ph: this.ph, hp: hpF, gait: this.gait, charge: this.chg, fx: this.c.fx, drill: this.drillSp });
    for (const s of M.spin) s.obj.rotation.y += s.sp * (this.ph === 3 ? 1.8 : this.ph === 2 ? 1.35 : 1) * dt;
    if (M.tick) M.tick(dt, this);   // 원형 전용 움직임 (마디·팔·꼬리·고리)
    // 형태 변화: 펼쳐질 부품을 부드럽게 (1.6초, 부드러운 가감속)
    for (const x of this.unf) if (x.on && x.k < 1) {
      x.k = Math.min(1, x.k + dt / 1.6); const e = x.k * x.k * (3 - 2 * x.k), f = x.f;
      if (f.key === "scale") f.obj.scale.setScalar(f.from + (f.to - f.from) * e);
      else f.obj[f.key][f.axis] = f.from + (f.to - f.from) * e;
    }
    this.lift += (this.liftT - this.lift) * Math.min(1, dt * 4);
    this.sink += (this.sinkT - this.sink) * Math.min(1, dt * 3);
    if (this.type === "ground") this._ground(dt, tgt);
    else if (this.type === "ship") this._ship(dt, tgt);
    else this._air(dt, tgt);
    this._weakTick(dt);
    this.P.tick(dt);
    if (!m.cut && !this.b.act && tgt) this._gun(dt, tgt);
  }

  // 지상: 두뇌가 위치를 옮긴다. 여기서는 다리·몸통·포탑만 (저중력 맵은 느리고 크게 출렁인다)
  _ground(dt, tgt) {
    const a = this.a, u = a.unit, g = u.group, M = this.M, S = this.S;
    const d = Math.hypot(g.position.x - this.last.x, g.position.z - this.last.z);
    this.last.copy(g.position); this.spd += (d / Math.max(1e-3, dt) - this.spd) * Math.min(1, dt * 4);
    this.gait += d * (this.float ? 0.22 : 0.45) / S;
    const fl = this.float ? 2.2 : 1;
    for (const L of M.legs) { const s = Math.sin(this.gait + L.ph); L.hip.rotation.x = s * 0.32; L.hip.rotation.z = Math.max(0, -s) * 0.05; }
    const by = (M.body.userData.y0 ??= M.body.position.y);
    M.body.position.y = by + Math.abs(Math.sin(this.gait)) * 0.25 * S + Math.sin(this.t * (this.float ? 0.9 : 1.6)) * 0.18 * S * fl + this.lift * 2.2 * S;
    // 다리를 잃으면 한쪽으로 기울어 절룩인다 · 팔이나 포를 잃으면 남은 쪽으로 쏠린다
    this.lean = (this.lean || 0) + (((this.limp ? 0.13 * (this.limpS || 1) + Math.sin(this.gait) * 0.05 : 0) + (this.tilt || 0)) - (this.lean || 0)) * Math.min(1, dt * 2);
    if (this.lean) { M.body.rotation.z = this.lean; if (this.limp) M.body.position.y -= M.H * 0.06; }
    M.root.position.y = -this.sink * M.H * 1.1;
    if (this.float) M.root.position.y += Math.max(0, Math.sin(this.t * 0.7)) * 1.2 * S;   // 저중력: 가끔 둥실 떠올랐다 내려앉는다
    if (M.turret && tgt) this._aimTurret(M.turret, tgt, dt, 1.6);
    for (const d of M.drill || []) d.rotation.z += dt * 2.4 * this.drillSp;   // 굴착 드릴 머리 (돌진 중 빨라진다)
    // 천장 거미: 천장 높이를 0.4초마다 재고, 뒤집혀 천장에 붙는다 (climb 0 → 1, 부드럽게)
    if (this.def.climb) {
      if ((this.spT -= dt) <= 0) { this.spT = 0.4; const sp = indoorSpace(this.w, g.position.x, g.position.z); if (sp) this.cH = Math.min(60, sp.ceil - sp.floor); }
      this.climb += (this.climbT - this.climb) * Math.min(1, dt * (this.climbT > this.climb ? 2.2 : 5));
      const e = this.climb * this.climb * (3 - 2 * this.climb);
      M.root.rotation.z = Math.PI * e; M.root.position.y += e * this.cH;
      a.pos.copy(g.position); a.pos.y += (1 - e) * (M.cy + this.lift * 2.2 * S) + e * (this.cH - M.cy);
      return;
    }
    a.pos.copy(g.position); a.pos.y += M.cy + this.lift * 2.2 * S - this.sink * M.H;
  }
  // 함선형: 두뇌가 옮기는 u.home 을 따라 떠 있다. 빛 바다는 천천히 잠겼다 떠오른다
  _ship(dt, tgt) {
    const a = this.a, u = a.unit, g = u.group, M = this.M;
    const H = u.home || this.home;
    let gx = H.x, gz = H.z, gy;
    if (this.goto) { gx = this.goto.x; gz = this.goto.z; }
    const k = this.goto && this.snap ? 1 : Math.min(1, dt * (this.goto ? 2.2 : 0.6));   // snap: 급강하 중에는 패턴이 정한 자리 그대로
    g.position.x += (gx - g.position.x) * k; g.position.z += (gz - g.position.z) * k;
    const ground = this.w.h(g.position.x, g.position.z);
    let alt = this.alt;
    if (this.sea) alt = 8 + (this.alt - 8) * (0.5 + 0.5 * Math.sin(this.t * 0.42));     // 떠오름·잠김 (주기 15초)
    if (this.goto) alt = this.goto.y - ground;
    gy = ground + alt + Math.sin(this.t * (this.float ? 0.6 : 1.1)) * (this.float ? 2.6 : 0.9);
    g.position.y += (gy - g.position.y) * (this.goto && this.snap ? 1 : Math.min(1, dt * 2));
    if (tgt) { const want = Math.atan2(-(tgt.pos.x - g.position.x), -(tgt.pos.z - g.position.z)); this.yaw = turn(this.yaw, want, dt * 0.6 * (this.turnK || 1)); }
    g.rotation.set(Math.sin(this.t * 0.5) * 0.04, this.yaw, Math.sin(this.t * 0.37) * 0.05 + (this.tilt || 0));
    if (this.sea && Math.random() < dt * 2 && alt < 12) this.c.fx.puff(_v.set(g.position.x, ground + 0.5, g.position.z), 0xd0ffff, 2.2 * this.S, 1.2, 4);   // 물보라
    M.root.scale.setScalar(Math.max(0.02, 1 - this.sink));
    a.pos.copy(g.position);
  }
  // 비행형: 집 둘레를 활처럼 휘어 돌며(기총 사격 궤도) 날개를 천천히 젓는다
  _air(dt, tgt) {
    const a = this.a, M = this.M, H = (a.ai && a.ai.home) || this.home;
    this.orbitA += dt * (this.ph === 3 ? 0.42 : 0.3) * (this.orDir || 1) * this.orbK;
    if (this.indoor && this.orHome !== H) { this.orHome = H; this.orR = this._clearR(H); }   // 실내: 둘레 벽까지 남는 거리 안에서만 돈다
    const R = this.indoor ? this.orR * (0.75 + 0.25 * Math.sin(this.t * 0.31)) : 30 + Math.sin(this.t * 0.31) * 12;
    let gx = H.x + Math.cos(this.orbitA) * R, gz = H.z + Math.sin(this.orbitA) * R;
    let gy = this.w.h(gx, gz) + this.alt + Math.sin(this.t * (this.float ? 0.6 : 1.0)) * (this.float ? 4 : 2);
    if (this.indoor && this.sp) gy = Math.min(gy, this.w.h(gx, gz) + (this.sp.ceil - this.sp.floor) - this.M.H * 0.6 - 1.5);
    let sp = (this.dash ? 30 : 14) * this.orbK;
    if (this.goto) { gx = this.goto.x; gy = this.goto.y; gz = this.goto.z; sp = this.gotoSp; }
    _v.set(gx - a.pos.x, gy - a.pos.y, gz - a.pos.z);
    const L = _v.length(), step = Math.min(L, sp * dt);
    _w.copy(a.pos);
    if (L > 0.01) {
      a.pos.addScaledVector(_v, step / L);
      // 벽·구조물을 뚫고 날지 않는다: 막히면 그 자리에 서고 도는 방향을 바꾼다 (실내 기둥·승강장 지붕 등)
      if (!this.snap && this.w.col.blocked(a.pos, Math.min(3, this.M.R * 0.4))) { a.pos.copy(_w); if ((this.flipT = (this.flipT || 0) - dt) <= 0) { this.flipT = 1.5; this.orDir = -(this.orDir || 1); } }
    }
    const floor = this.w.h(a.pos.x, a.pos.z) + 5; if (a.pos.y < floor) a.pos.y = floor;
    a.vel.copy(a.pos).sub(_w).multiplyScalar(1 / Math.max(1e-3, dt));
    const face = this.goto || !tgt ? Math.atan2(-a.vel.x, -a.vel.z) : Math.atan2(-(tgt.pos.x - a.pos.x), -(tgt.pos.z - a.pos.z));
    const dy = wrap(face - this.yaw); this.yaw += dy * Math.min(1, dt * 2 * (this.turnK || 1)); this.bank += (clampN(-dy * 1.4, -0.6, 0.6) - this.bank) * Math.min(1, dt * 2);
    _e.set(clampN(a.vel.y * -0.02, -0.4, 0.4), this.yaw, this.bank + (this.tilt || 0), "YXZ"); a.model.quaternion.setFromEuler(_e);
    a.model.position.copy(a.pos);
    const fl = Math.sin(this.t * 2.2) * 0.16;   // 날갯짓 (느리게)
    for (const w of M.wings) w.obj.rotation.z = w.x * fl;
    M.root.scale.setScalar(Math.max(0.02, (1 - this.sink)) / (a.model.scale.x || 1));
  }
  // 실내 비행: h 둘레 8 방향으로 벽까지 거리 → 돌 수 있는 반지름 (0~30)
  _clearR(h) {
    const col = this.w.col; let m = 30;
    _v.set(h.x, this.w.h(h.x, h.z) + this.alt, h.z);
    for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2, d = col.raycast(_v, _w.set(Math.cos(an), 0, Math.sin(an)), 40, 1.5, 0.3); if (d >= 0) m = Math.min(m, d - this.M.R - 2); }
    return Math.max(0, m);
  }
  _aimTurret(tur, tgt, dt, rate) {
    if (!tur.parent) return;   // 포탑 부위가 부서져 떨어져 나간 뒤
    tur.parent.updateWorldMatrix(true, false);
    _v.copy(tgt.pos); tur.parent.worldToLocal(_v);
    const want = Math.atan2(-(_v.x - tur.position.x), -(_v.z - tur.position.z));
    tur.rotation.y = turn(tur.rotation.y, clampN(want, -1.2, 1.2), dt * rate);
  }
  // 기본 사격: 패턴 사이사이 3연사 (총구가 잠깐 밝아진 뒤)
  _gun(dt, tgt) {
    if ((this.fireT -= dt) > 0) return;
    const c = this.c, a = this.a, d = tgt.pos.distanceTo(a.pos);
    if (d > 170) { this.fireT = 0.6; return; }
    const arm = this.M.armTip ? this.M.nextArm(this.burst) : -1;   // 팔 달린 최종 보스: 팔마다 번갈아 쏜다
    if (arm >= 0) this.M.armTip(arm, _v); else { this.M.muzzle.updateWorldMatrix(true, false); _v.setFromMatrixPosition(this.M.muzzle.matrixWorld); }
    if (!this.w.col.visible(_v, tgt.pos, 2, a.unit || null) || !seen(c, a, tgt, a.pos, a.unit || null)) { this.fireT = 0.5; return; }   // 공정한 사선: 총구와 몸 가운데(맞는 곳) 모두에서 보여야
    c._lead(_v, tgt, 80, _w).sub(_v).normalize();
    { const q = 0.04 + (this.blur || 0); _w.x += (Math.random() - 0.5) * q; _w.y += (Math.random() - 0.5) * q; _w.z += (Math.random() - 0.5) * q; }   // 조준 장치가 부서지면 흩어진다
    const col = (this.th.fl.sweep && this.th.fl.sweep.col) || this.th.skin.glow;
    c.fireLaser(a, _v, _w.normalize(), this.def.mid ? 9 : 12, col, 80);
    c.fx.muzzle(_v, _w, col, 2.4 * this.S);
    c.snd.play("elaser", c.volAt(_v) * 0.8, c.panAt(_v), 0.7);
    if (arm >= 0) this.M.kick(arm);
    this.burst++;
    this.fireT = this.burst % 3 ? 0.2 : (this.ph === 3 ? 1.6 : 2.4);
  }

  // 형태 변화 (두뇌가 단계가 바뀔 때 부른다)
  phase(ph) {
    if (ph <= this.ph) return;
    const a = this.a, c = this.c;
    this.ph = ph;
    if (ph >= 2 && this.M.plates.length) {   // 장갑판이 떨어져 나간다 (밖으로 튕겨)
      for (const p of this.M.plates) { p.getWorldPosition(_v); _w.copy(_v).sub(a.pos).setY(0).normalize().multiplyScalar(7).setY(9); c.units.chunk(p, _w, 2.5); c.fx.smoke(_v, 1.2 * this.S, 1.8, 0.14, 1); }
      this.M.plates.length = 0;
      a.armor = 1;
    }
    for (const x of this.unf) if (x.f.ph <= ph) x.on = true;
    for (const wp of this.M.weak) if (wp.ph <= ph && !wp.open) this._openWeak(wp);
    this.P.phase(ph);
  }
  _openWeak(wp) {
    const c = this.c, a = this.a;
    wp.open = true; wp.obj.visible = true; wp.obj.scale.setScalar(0.05); wp.grow = 0;
    const act = c.addProp(new THREE.Object3D(), { name: a.name, team: 1, radius: wp.r * this.S * 1.6 + 0.6, hp: WEAK_HP, maxHp: WEAK_HP, static: true, weakOf: a });
    wp.act = act; this.weak.push(wp);
    if (!this.toldWeak) { this.toldWeak = true; this.m.s.hud.toast("약점 노출 — 빛나는 코어를 노려라 (피해 2배 이상)", "#ffe066", 2.4, 22); }
  }
  _weakTick(dt) {
    const c = this.c, a = this.a;
    for (const wp of this.weak) {
      const act = wp.act; if (!act.alive) continue;
      if (wp.grow < 1) { wp.grow = Math.min(1, wp.grow + dt * 1.25); wp.obj.scale.setScalar(0.05 + 0.95 * wp.grow); }
      wp.obj.getWorldPosition(act.pos);
      const lost = WEAK_HP - act.hp;
      if (lost > 0) {
        act.hp = WEAK_HP;
        const amt = lost * WEAK_K, me = this.m.me;
        weakHit(c, a, amt, me, act.pos);
        c.fx.spark(act.pos, 0xffe066, 8);
      }
    }
  }
  _death() {
    const c = this.c, M = this.M;
    for (const wp of this.weak) if (wp.act.alive) c.removeActor(wp.act);
    this.P.cleanup();
    if (M.turret) { M.turret.getWorldPosition(_v); c.units.chunk(M.turret, _w.set((Math.random() - 0.5) * 8, 14, (Math.random() - 0.5) * 8), 2.6); }
    for (const o of M.fxMesh || []) o.visible = false;   // 화염·빛무리·충전 구는 꺼진다
    const burnt = DARK || (DARK = new THREE.MeshLambertMaterial({ color: 0x1c1c1c }));
    M.root.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material !== burnt) o.material = burnt; });
  }
  cleanup() {
    for (const wp of this.weak) if (wp.act && wp.act.alive) this.c.removeActor(wp.act);
    this.weak = []; this.P.cleanup();
  }
  // 분신: 모델 복제 (지오메트리·재질 공유)
  cloneModel() { const r = this.M.root.clone(); r.scale.setScalar(1); return r; }
}
let DARK = null;
// 약점 피해: 보스 장갑(정면 장갑·초거대 로봇 장갑)을 무시하고 들어간다. 마지막 한 방만 내 격파로 (점수 처리)
function weakHit(c, a, amt, me, p) {
  const ar = a.armor; a.armor = 1;
  c.damage(a, amt, a.hp <= amt && me && me.alive ? me : null, p);
  a.armor = ar;
}
const wrap = (x) => { while (x > Math.PI) x -= Math.PI * 2; while (x < -Math.PI) x += Math.PI * 2; return x; };
const turn = (cur, want, max) => { const d = wrap(want - cur); return cur + Math.max(-max, Math.min(max, d)); };
const clampN = (x, a, b) => (x < a ? a : x > b ? b : x);

// ── 최종 보스(원래 모습 유지): 테마 장갑판을 붙여 두고 2단계에 떨군다 + 핵심 약점 ──
export class FinalDress {
  constructor(brain) {
    const a = brain.a, u = a.unit; this.b = brain; this.c = brain.c; this.a = a; this.weak = null; this.ph = 1;
    if (!u) return;
    const th = themeFor(brain.m.s.map.id), g = u.group;
    g.updateWorldMatrix(true, true);
    const bb = new THREE.Box3().setFromObject(g), sz = bb.getSize(new V3()), ctr = bb.getCenter(new V3());
    if (!isFinite(sz.x) || sz.x <= 0) return;
    // 테마 장갑판: 테두리·리벳·경고 띠를 구운 덩어리(보스 모델과 같은 재질) + 위 테두리 발광선
    const K = (this.kit = dressKit(th.skin));
    const gl = new THREE.MeshBasicMaterial({ color: new THREE.Color(th.skin.glow).multiplyScalar(1.5) });
    this.mats = [gl]; this.plates = []; this.geos = [];
    const pg = new THREE.BoxGeometry(1, 1, 1); this.geo = pg;
    const inv = 1 / (g.scale.x || 1);
    const add = (x, y, z, w, h, d) => { _v.set(x, y, z); g.worldToLocal(_v); const me = K.plate(w * inv, h * inv, d * inv, _v.x, _v.y, _v.z); this.geos.push(me.geometry); const t = new THREE.Mesh(pg, gl); t.scale.set(w * inv * 1.02, h * inv * 0.08, d * inv * 1.02); t.position.y = 0.45 * h * inv; me.add(t); g.add(me); this.plates.push(me); };
    const R = Math.max(sz.x, sz.z) * 0.5;
    for (let i = 0; i < 4; i++) { const ang = (i / 4) * Math.PI * 2 + 0.78; add(ctr.x + Math.cos(ang) * R * 0.55, ctr.y + sz.y * 0.12, ctr.z + Math.sin(ang) * R * 0.55, R * 0.5, sz.y * 0.12, R * 0.35); }
    this.core = { x: ctr.x, y: bb.max.y - sz.y * 0.08, z: ctr.z, r: Math.max(1.5, R * 0.16) };
    a.armor = 0.8;
  }
  phase(ph) {
    if (ph <= this.ph || !this.plates) return;
    this.ph = ph;
    const c = this.c, a = this.a;
    if (ph >= 2 && this.plates.length) { for (const p of this.plates) { _w.set((Math.random() - 0.5) * 10, 12, (Math.random() - 0.5) * 10); c.units.chunk(p, _w, 2); } this.plates = []; a.armor = 1; }
    if (ph >= 2 && !this.weak && this.core) {
      const g = a.unit.group, me = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
      _v.set(this.core.x, this.core.y, this.core.z); g.worldToLocal(_v); me.position.copy(_v); me.scale.setScalar(this.core.r / (g.scale.x || 1)); g.add(me);
      if (this.kit) { const cr = this.kit.cradle(1), ha = this.kit.halo(1); me.add(cr, ha); this.mats.push(ha.material); }   // 받침 고리 + 은은한 빛무리
      this.mesh = me; this.mats.push(me.material); this.geo2 = me.geometry;
      this.weak = c.addProp(new THREE.Object3D(), { name: a.name, team: 1, radius: this.core.r * 1.4, hp: WEAK_HP, maxHp: WEAK_HP, static: true, weakOf: a });
      this.m = this.b.m; this.m.s.hud.toast("핵심 노출 — 빛나는 코어를 노려라 (피해 2배 이상)", "#ffe066", 2.4, 22);
    }
  }
  update(t) {
    const w = this.weak; if (!w || !w.alive) return;
    const a = this.a, c = this.c;
    this.mesh.material.color.setRGB(1, 0.87, 0.35).multiplyScalar(1.5 + 0.35 * Math.sin(t * 2.4));
    this.mesh.getWorldPosition(w.pos);
    const lost = WEAK_HP - w.hp;
    if (lost > 0) { w.hp = WEAK_HP; weakHit(c, a, lost * WEAK_K, this.b.m.me, w.pos); c.fx.spark(w.pos, 0xffe066, 8); }
  }
  cleanup() { if (this.weak && this.weak.alive) this.c.removeActor(this.weak); this.weak = null; }
}
