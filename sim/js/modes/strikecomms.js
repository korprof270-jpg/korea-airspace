// 돌파 작전 · 작전 중 통신: 비행하는 동안 아군 통신 한 줄(화자 이름 + 짧은 말)로 이야기를 잇는다 — 글자만, 음성 없음
//  · 메뉴 브리핑·대화 장면 없음. 진영마다 지휘(c)와 관제·지원(o)을 맡는 사람이 다르다 (스토리 모드 인물 · 말투는 scenes*.js 그대로)
//      지구: 서하린(편대장, 짧은 반말) · 윤채아(관제 '등대', 존댓말)
//      기계제국: 진세라(정보부 작전 참모, 건조한 존댓말) · 유리(전자전 막내, 존댓말)
//      에일: 아샤(에일 정찰대장, 하오체) · 모아(정비반장, 발랄한 반말)
//    적 진영 인물의 무전·도발은 넣지 않는다 (사용자 금지)
//  · 줄거리 (스토리 모드 뒤의 일 — 오메가가 무너진 뒤에도 옛 명령으로 움직이는 잔존 병력 / 노래를 잃은 '빈 합창' 무리)
//      지구: 남은 점령군이 부품을 한곳으로 모은다 → 수송로를 쫓아 외곽 사령부에서 '오메가를 다시 짓는다'는 기록을 얻고 → 지하 조립장 → 방어선 → 심장부 조립동에서 두 번째 오메가를 눕힌다
//      기계제국: 본토 공창이 아직 병기를 찍어 낸다 → 전초·발사기지를 묶고 저장고에서 인증 코어를 꺼내 → 수도 관문을 넘어 연산실에 정지 명령을 넣는다
//      에일: 어미별 네 끝에 노래가 닿지 않는 둥지가 남았다 → 둥지를 비울 때마다 모아가 공명탑을 세우고 → 섬 한가운데 가장 오래된 것을 재운다
//    하드·헬은 같은 이야기의 뒤(다시 모인 잔존 병력 · 마지막 예비 병력): 시작·끝 줄만 바뀐다
//  · 이야기 구조: 전체 줄기(위) + 미션마다 소줄기. 미션 한 칸 = s 시작(목적·누가 시키는가, 1~2줄) · i 구역 사이 이야기(구역 길마다 1~2줄 — 왜 이 작전인가, 적 부대의 이름·사정을
//    아군이 노획 장부·감청·투항 진술로 전한다. 적이 직접 말하는 줄은 없다) · b 최종 보스 · e 끝(1~2줄). 하드·헬은 x(묶음마다 2줄: 적이 다시 모인 사정)가 첫 구역 길에 나온다
//    적 설정: 지구 = 오메가를 다시 세우려는 '재건대'(제7 수송단·제3 공병단·근위 연대, 명령 '재건 명령'은 에이아가 심어 둔 것, 지휘관 없음 · 조립 총감 '관리자 7호')
//      기계제국 = 주인 없이 '생산 지속'만 도는 본토 공창('감독관' 지능, 근위대 · 대장 '문지기') · 에일 = 갈 곳 잃은 노래 무리 '빈 합창'(굳은 노래, 가장 오래된 것 = 어미별의 첫 노래)
//    줄은 모두 28자 이하, 같은 줄이 두 번 나오지 않는다 (tools/dev/strike-tier-check.cjs 가 검사)
//  · 표시: 한 번에 한 줄, SHOW 초(서서히 나타났다 사라진다 — 깜빡임 없음), 겹치면 대기열(최대 QMAX, 오래 기다린 줄은 버린다)
//    모양: 왼쪽 작은 홀로그램 패널 (DOM #holo, sim.css) — 화자 얼굴(전신 그림을 CSS 배경으로 잘라 씀 · portraits.faceCrop) + 이름 + 말
//      진영색 반투명 · 얇은 테두리 · 움직이지 않는 스캔라인. 등장·퇴장은 투명도와 작은 옆 이동만 (점멸·지지직 없음)
//    자리: 왼쪽 위 ⓟ 판 아래. 터치는 회피 버튼 기본 자리(위쪽 168~222px · 30~84px) 아래로 내린다. 보스 컷신 동안은 멈추고 숨는다
//  · 설정: settings.hud.comms (HUD 항목 "작전 통신 문구") — 끄면 아무 줄도 뜨지 않는다
import { settings } from "../config.js";
import { CAST } from "../story.js";
import { faceCrop } from "../portraits.js";
import { PCHARS, pilotChar } from "../garage.js";

const FONT = `"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif`;   // hud.js 와 같은 글꼴 (폭 재기용)
export const SHOW = 2.8, FADE_IN = 0.3, FADE_OUT = 0.45, GAP = 0.25, QMAX = 4;
const HOLO = { earth: "95,232,255", machine: "130,200,255", ail: "190,150,255" };   // 홀로그램 바탕색 (진영색, r,g,b)
export const SPEAKERS = {
  earth: { c: "서하린", o: "윤채아" },
  machine: { c: "진세라", o: "유리" },
  ail: { c: "아샤", o: "모아" },
};
// 묶음: 미션 1~5 외곽(A) · 6~7 지하(B) · 8~12 경계(C) · 13~15 심장부(D)
const bundle = (n) => (n <= 5 ? "A" : n <= 7 ? "B" : n <= 12 ? "C" : "D");

// 줄: "c|말" = 지휘, "o|말" = 관제·지원. {n} = 구역 이름
// m[미션-1] = { s: 시작 1~2줄, b: 최종 보스 등장(없으면 pool.boss), e: 미션 성공 }
import { LINES, ACT2 } from "./strikezones.js";
export const COMMS = {
  earth: {
    m: [
      { s: ["c|오메가도 잡았는데 왜 아직 시끄러워?", "o|잔당이에요. 몇이나 되나 볼게요."], e: ["c|수송 기록이 나왔어. 뭘 모으나 본데?", "o|연합사가 쫓아가도 된대요."],
        i: [["o|자기들끼리 '재건대'라고 불러요."], ["o|대장도 없이 움직이는 것 같아요."]] },
      { s: ["c|놈들 짐차부터 따라가 보자.", "o|어디로 나르는지만 알면 돼요."], e: ["o|비행기가 죄다 남쪽으로 가요.", "c|남쪽이면 협곡인데. 따라가자."],
        i: [["o|수송기에 '제7 수송단'이라고 써 있어요."], ["o|다들 약속한 듯이 한쪽으로 가네요."]] },
      { s: ["c|길목마다 지키고 있다가 막자.", "o|호송대 막아도 된다고 허가 났어요."], e: ["o|짐칸 열어 봤는데, 로봇 관절이에요.", "c|이거 오메가 다리잖아. 또 만들어?"],
        i: [["o|상자에 이름표를 다 떼어 놨어요."], ["o|짐은 전부 남쪽 집하장으로 간대요."]] },
      { s: ["c|부품이 여기로 다 모인대. 털러 가자.", "o|장부부터 챙겨 주세요. 꼭요!"], e: ["c|장부에 사령부 주소까지 적혀 있네.", "o|바로 연합사에 보냈어요."],
        i: [["o|여기 관리는 공병단이 한대요."], ["o|장부에 '재건 명령 7호'가 있어요."], ["o|보낸 사람 칸이 텅 비었어요."]] },
      { s: ["c|누가 시키는 건지 가서 보자.", "o|위에 요새가 떠 있어요. 진짜 커요."], b: "c|저게 사령부야. 끌어내리자.", e: ["o|오메가를 하나 더 만들고 있대요.", "c|에이아 짓이네. 죽어서도 귀찮게 해."],
        i: [["o|여기 호출명이 '관측 9호'래요."], ["o|사령부인데 사람이 한 명도 없어요."], ["c|명령서 원본은 저 요새 안에 있어."]] },
      { s: ["c|지하야. 좁으니까 천천히 가.", "o|장부에 지하 지도가 끼어 있었어요."], e: ["c|길은 텄어. 이 밑에 요새가 또 있네.", "o|도면에 '오메가 2호기'래요. 어떡해요."],
        i: [["o|땅 밑에서 몰래 만들고 있었어요."], ["o|기계마다 '2호기'라고 찍혀 있어요."]] },
      { s: ["c|지하 요새다. 포대부터 하나씩 까자.", "o|방호막 만드는 기계부터 꺼야 돼요."], e: ["o|기계는 세웠는데 2호기가 없어요.", "c|벌써 옮겼네. 어디로 간 거야?"],
        i: [["o|정비병이 항복하겠다고 손을 들어요."], ["o|갈 데가 없어서 남아 있었대요."], ["o|방호막은 '관리자 7호'가 잡고 있어요."]] },
      { s: ["o|2호기는 방어선 안쪽으로 갔대요.", "c|몰래 넘자. 걸리면 떼로 몰려온다."], e: ["c|구멍 하나 찾았어. 여기로 들어오면 돼.", "o|본대도 이쪽으로 오고 있어요."],
        i: [["o|항복한 정비병이 길을 알려 줬어요."], ["o|방어선은 '근위 연대'가 지킨대요."], ["o|순찰이 시계처럼 돌아요. 틈이 있어요."]] },
      { s: ["c|에이, 들켰네. 그냥 정면으로 가자.", "o|연합사도 붙어도 된대요."], e: ["o|항모 떨어졌어요! 하늘이 텅 비었어요.", "c|좋아. 이제 방어선만 남았어."],
        i: [["o|우리 지나간 길을 다 봤나 봐요."], ["o|오메가가 진 걸 아직 모르나 봐요."], ["o|저 항모 이름이 '벌집'이래요."]] },
      { s: ["c|방어선 뚫는다. 뒤는 신경 쓰지 마.", "o|본대가 바로 뒤에서 따라가요."], e: ["o|뚫렸어요! 다들 괜찮죠?", "c|괜찮아. 다음은 요새야."],
        i: [["o|방어선 지키는 놈이 '철벽'이래요."], ["o|여기만 넘으면 본진이 보여요."], ["o|기함 '폭군'이 문 앞을 막고 있어요."]] },
      { s: ["c|요새 둘레부터 치우자.", "o|본대는 뒤로 돌아가고 있어요."], e: ["c|다 둘러쌌어. 문만 열면 돼.", "o|이제 다 같이 들어가도 된대요."],
        i: [["o|요새 안에서 2호기를 만든대요."], ["o|바깥 창고에 오메가 부품이 가득해요."], ["o|근위 연대가 전부 나와 있어요."], ["o|여기 문도 관리자 7호가 잠갔어요."]] },
      { s: ["c|문 따러 가자. 나오면 다 잡아.", "o|총공격 시간이에요! 가요!"], b: "c|덩치 큰 놈 나왔다. 밟히지 마!", e: ["o|요새 무너졌어요! 2호기도 찾았어요.", "c|숨 좀 돌리고 바로 가자."],
        i: [["o|성문 포대는 관리자 7호가 쏘는 거예요."], ["o|방호막이 전기를 엄청 잡아먹어요."], ["o|전기가 끊기니까 조립도 느려져요."], ["o|문 뒤에 '골리앗'이 서 있어요."]] },
      { s: ["o|화면이 온통 빨간 점이에요. 어떡해요.", "c|그럴 줄 알았어. 그냥 가자."], e: ["c|됐어. 이제 코앞이야.", "o|본대도 바로 뒤에 왔어요."],
        i: [["o|입구에 근위 연대가 바글바글해요."], ["o|저 안쪽이 난로처럼 뜨거워요."], ["o|장부 보니까 사흘 뒤면 완성이래요."], ["o|마지막 문 앞에 요새가 또 떴어요."]] },
      { s: ["c|다 왔다. 저기 지붕 보이지?", "o|연합사가 저 건물만은 꼭 부수래요."], e: ["o|어어, 오메가가 움직여요!", "c|다들 저쪽으로! 빨리!"],
        i: [["o|바닥에 1호기 조각이 널려 있어요."], ["o|달에서 주워 온 부품도 있어요."], ["o|관리자 7호가 직접 나와 있어요."], ["o|시동 거는 소리가 나요."]] },
      { s: ["c|다 만들기 전에 때려 부수자.", "o|다들 신호 좋아요. 끝까지 볼게요."], b: "c|일어났다! 저번처럼 팔부터 떼어 내!", e: ["c|오메가 2호기 끝! 자, 집에 가자.", "o|이제 조용해요. 다들 고생했어요."],
        i: [["o|2호기는 1호기 조각을 기운 거예요."], ["o|마지막 명령도 '완성해라' 하나예요."], ["c|시킨 놈은 없는데 계속 싸운 거야."], ["o|저 방호막만 깨면 끝이에요."]] },
    ],
    pool: {
      enter: {
        infil: ["o|레이더가 눈 뜨고 있어요. 바닥에 붙어요.", "o|머리 들면 들켜요. 낮게, 낮게."],
        fight: ["c|시작하자. 한 놈씩 떼어 놓고 잡아.", "c|왔다. 서로 등 봐 줘."],
        seize: ["o|벌떼처럼 와요. 자리 지켜 줘요.", "c|여기 내주면 갈 데 없어. 버텨."],
        dev: ["o|빛나는 거 보이죠? 그거예요.", "o|전원부터 끊으면 쉬워요."],
        final: ["c|아껴 봤자 소용없어. 다 쏟아부어."],
        siege: ["c|양파 까듯이 겉에서부터. 포대 먼저."],
      },
      order: {
        infil: ["c|다음은 {n}. 도둑고양이처럼 가.", "c|{n}까지 발소리도 내지 마."],
        fight: ["c|{n}에 놈들이 잔뜩이야. 치우자.", "c|잘했어. 이제 {n}."],
        seize: ["c|{n}, 놈들보다 먼저 가서 앉자."],
        dev: ["c|다음은 {n}. 가자."],
        last: ["c|이제 본진만 남았어. 숨 한번 쉬고 와."],
      },
      // 구역 사이 장벽(strikemissions.js 게이트): 장벽이 보일 때 · 풀렸을 때 · 구역 이벤트 (28자 이하)
      gate: {
        vent: ["o|담벼락에 개구멍이 하나 있어요.", "c|앞문은 잠겼어. 옆문으로 가."],
        shield: ["o|레이저 그물이에요. 뿌리를 끊어요.", "c|레이저 포탑부터. 포대가 노리고 있어."],
        hack: ["o|셔터 내려갔어요. 제어함을 쏴요.", "c|열쇠 없으면 부수면 돼. 제어함."],
        battery: ["o|포대가 줄줄이 서 있어요.", "c|이 빠지듯 하나씩 뽑아 버려."],
        last: ["c|발전기만 끄면 저 막도 비눗방울이야.", "o|다 끄면 성문이 열려요."],
      },
      open: ["o|열렸어요! 얼른 지나가요.", "c|열렸다. 지금 들어간다.", "o|길 났어요. 닫히기 전에요!"],
      evt: {
        drop: ["o|수송기예요! 뭘 잔뜩 떨궈요.", "c|내려오는 놈부터 받아쳐."],
        barrage: ["o|포탄 떨어져요! 바닥 봐요.", "c|밟지 마. 거기 떨어진다."],
        trap: ["c|자는 척하고 있었네, 저 포탑.", "o|함정이에요! 뒤에도 있어요."],
        rescue: ["o|우리 편이에요! 구해 달래요.", "c|우리 애다. 족쇄를 쏴서 풀어 줘."],
      },
      alarm: ["o|들켰어요! 친구들 불러요!", "o|동네방네 다 깨웠어요. 빨리요!"],
      ambush: ["o|앞에 숨어 있어요!", "c|기다리고 있었네. 붙어 다녀."],
      mid: ["o|덩치 하나 있어요. 걔부터요."],
      boss: ["o|엄청 커요! 일단 피하면서 봐요.", "c|큰 놈 나왔다. 급할 거 없어."],
      gim: ["o|와, 한 번에 쓸었어요!", "c|머리 좀 쓰는데?"],
      life: ["c|괜찮아? 다시 올라와.", "o|휴, 심장 떨어질 뻔했어요."],
      low: ["c|이제 진짜 얼마 안 남았어. 조심해."],
    },
    hard: {
      m1: "c|잡초 같은 놈들. 또 모였어.",
      s: { A: ["c|외곽을 또 뺏겼어. 찾으러 가자.", "o|지난번보다 훨씬 바글바글해요."], B: ["c|땅속에 또 뭘 숨겼대. 내려가 보자."], C: ["o|담을 새로 쌓았어요. 더 두껍게요."], D: ["c|놈들 안방이야. 부품이 다 여기 있어."] },
      e: { A: ["o|휴, 저번보다 오래 걸렸네요."], B: ["c|지하는 끝. 물 한 모금 마시고 가자."], C: ["c|뚫었다. 이번엔 빨랐어."], D: ["o|거의 다 왔어요. 조금만 더요."] },
      x: { A: ["o|명령서 번호가 바뀌었어요. 8호래요.", "c|이번엔 부품 말고 사람을 모으네."], B: ["o|두더지처럼 굴을 또 팠어요.", "c|땅속에서 부대를 키우고 있었네."], C: ["o|근위 연대가 둘이나 나왔어요.", "c|아껴 둔 패까지 다 깐 거지."], D: ["o|창고가 터질 만큼 찼어요.", "c|한 방에 2호기를 세울 셈이야."] },
      s15: "c|남은 부품으로 또 세웠어. 다시 눕힌다.", e15: "c|됐다. 이번엔 부품까지 다 부쉈어.", s30: "c|달에 한 대가 더 서 있었어. 마저 끝낸다.", e30: "o|조용해요. 진짜 끝났어요.",
    },
    hell: {
      m1: "o|남은 부대가 전부 깨어났어요. 전부요.",
      s: { A: ["c|놈들도 바닥까지 긁어 나왔어."], B: ["o|굴이 지도 밖까지 뻗어 있어요."], C: ["c|제일 빡센 데야. 붙어 다녀."], D: ["o|레이더가 온통 빨간색이에요."] },
      e: { A: ["c|하나 넘었다. 아직 멀어."], B: ["o|와, 지하 진짜 힘들었어요."], C: ["c|버텼다. 다들 대단해."], D: ["c|하나 남았다. 조심해서 가자."] },
      x: { A: ["o|놈들 불이 한꺼번에 켜졌어요.", "c|집까지 비우고 다 나온 거야."], B: ["o|이 굴, 끝이 안 보여요.", "c|공장이 하나 더 있었네."], C: ["o|근위 연대가 막내까지 내보냈어요.", "c|저게 진짜 마지막이야."], D: ["o|쓰지 않던 부품까지 나와요.", "c|고철까지 다 갖다 썼네."] },
      s15: "c|이번이 마지막이다. 다 같이 돌아가자.", e15: "o|이제 아무도 없어요. 끝났어요.", s30: "c|설계도까지 태운다. 다시는 못 만들게.", e30: "c|끝났다. 다들 고생했어.",
    },
  },
  machine: {
    m: [
      { s: ["c|공장이 아직도 돌아간대요. 끄러 가죠.", "o|전초기지에 경비가 남아 있어요."], e: ["c|여기서 좀 쉬었다 갈 수 있겠네요.", "o|공장 위치도 찾았어요!"],
        i: [["o|하루에 병기를 수십 대씩 찍어 내요."], ["o|경비 이름이 '제2 순찰대'래요."]] },
      { s: ["c|배 뜨기 전에 붙잡아 놓죠.", "o|오늘 못 막으면 놓쳐요!"], e: ["o|발사 일정 싹 지웠어요. 히히.", "c|잘했어요. 이제 코어를 찾으러 가요."],
        i: [["o|매일 똑같은 시간에 배가 떠요."], ["o|발사대는 '하늘문'이 돌린대요."]] },
      { s: ["o|공장을 끄려면 코어가 있어야 돼요.", "c|저장고에 있대요. 길부터 뚫죠."], e: ["c|저장고 경비가 어디 서는지 알았어요.", "o|근위대도 공장 말만 듣더라고요."],
        i: [["o|코어는 원래 근위대가 지켰대요."], ["o|경비들이 맨날 같은 길로만 돌아요."]] },
      { s: ["c|보급을 끊으면 경비도 배가 고프겠죠.", "o|보급로 지도 받아 왔어요."], e: ["o|보급 끊겼어요! 벌써 조용해졌어요.", "c|지금 가야 돼요. 서두르죠."],
        i: [["o|보급차가 하루 종일 뱅뱅 돌아요."], ["o|근위대 식구가 많이 줄었어요."], ["o|저장고에서 계속 전화가 와요."]] },
      { s: ["c|윗선부터 잡죠. 저기가 사령부예요.", "o|공장 전체를 여기서 돌린대요."], b: "c|저 배가 사령부예요. 떨어뜨려요!", e: ["o|명령이 끊겼어요! 공장 문이 열려요.", "c|감독관은 더 안에 숨어 있네요."],
        i: [["o|여기 대장 이름이 '감독관'이래요."], ["o|원래는 에이아 심부름꾼이었대요."], ["c|저 배만 떨어지면 문이 열려요."]] },
      { s: ["c|지하로 몰래 들어가죠. 좁아요.", "o|이 길은 아무도 모를걸요?"], e: ["o|길 다 외웠어요. 금고 바로 밑이에요.", "c|금고 앞 경비부터 치우고 가요."],
        i: [["o|옛날 통로라 지도에도 없어요."], ["o|이 길 끝에 코어 금고가 있어요."]] },
      { s: ["c|금고 앞이에요. 문 따죠.", "o|방호막부터 꺼야 열려요."], e: ["o|코어 챙겼어요! 생각보다 무거워요.", "c|이제 공장을 끌 수 있어요."],
        i: [["o|금고에도 문지기가 따로 있어요."], ["o|금고가 근위대를 막 불러요!"], ["o|보관함 열렸어요. 코어 멀쩡해요."]] },
      { s: ["c|코어 들고 넘어갑니다. 쉿.", "o|코어 소리는 제가 줄여 놨어요."], e: ["c|무사히 넘었네요. 십년감수했어요.", "o|이 길로 쭉 가면 연산실이에요."],
        i: [["o|코어가 켜졌어요. 들켰을지도 몰라요."], ["o|여긴 '문지기'가 돌아다녀요."], ["o|순찰 틈이 짧아요. 후딱 지나가요."]] },
      { s: ["o|으악, 들켰어요! 쫓아와요!", "c|어쩔 수 없죠. 떨쳐 내요."], e: ["c|이제 안 따라와요. 계속 가죠.", "o|우리 얼굴 다 팔렸어요. 어떡해요."],
        i: [["o|코어 내놓으라고 쫓아오는 거예요."], ["o|우리가 코어 도둑이래요. 억울해요."], ["o|저 항모만 떨어뜨리면 돼요."]] },
      { s: ["c|이 뒤에서 병기를 계속 찍어 내요.", "o|기계를 세워야 끝나요."], e: ["o|반은 멈췄어요. 반은 수도에 있대요.", "c|나머지는 연산실에서 끄면 돼요."],
        i: [["o|기계 돌아가는 소리가 들려요."], ["o|완성된 병기가 줄을 서 있어요."], ["o|'폭군'이 공장 문 앞을 지켜요."]] },
      { s: ["c|수도 문 앞이에요. 둘레부터 치우죠.", "o|연산실 가는 길은 여기뿐이에요."], e: ["c|다 치웠어요. 이제 문만 열면 돼요.", "o|근위대 대장이 직접 온대요. 헉."],
        i: [["o|이 문만 넘으면 연산실이에요."], ["o|근위대가 뒤에 더 숨어 있었어요."], ["c|병력이 전부 이 문으로 몰려요."], ["o|안에 근위대장이 있는 것 같아요."]] },
      { s: ["c|문 엽니다. 넘으면 수도예요.", "o|다들 같이 들어가재요!"], b: "o|문지기예요! 산만 해요……!", e: ["o|열렸어요! 연산실이 보여요!", "c|거의 다 왔어요. 하나 남았어요."],
        i: [["o|근위대장 이름도 '문지기'예요."], ["o|말을 걸어도 대꾸를 안 해요."], ["o|방호막이 연산실 전기를 끌어다 써요."], ["c|문지기 나와요. 바로 앞이에요."]] },
      { s: ["o|가는 길에 근위대가 쫙 깔렸어요.", "c|그럴 줄 알았어요. 들어가죠."], e: ["c|길은 뚫었는데 안쪽이 수상해요.", "o|엄청 큰 게 일어나려나 봐요."],
        i: [["o|복도가 근위대로 꽉 찼어요."], ["o|일기장을 주웠어요. 좀 짠하네요."], ["o|마지막 장까지 '계속 만들어라'예요."], ["c|저 소리 들려요? 뭘 깨우나 봐요."]] },
      { s: ["c|여기가 공장 한복판이에요.", "o|저기서 거신이 나온대요."], e: ["o|껐어요! 어, 수도에 뭐가 떴어요!", "c|감독관이 하나 숨겨 놨네요."],
        i: [["o|붕어빵처럼 거신을 찍어 내요."], ["o|다 만든 거신이 세 대나 있어요."], ["o|근위대가 거신에 올라타요!"], ["c|여기만 세우면 연산실이 보여요."]] },
      { s: ["c|마지막이에요. 저놈만 치우면 돼요.", "o|코어는 저한테 있어요. 길만 터 줘요!"], b: "c|저것만 잡고 퇴근합시다. 집중해요.", e: ["o|꺼졌어요! 공장이 전부 멈췄어요!", "c|끝났네요. 정말 고생 많았어요."],
        i: [["o|연산실 문 앞이에요. 떨려요."], ["o|남은 병기를 죄다 합쳐 놨어요."], ["c|멈추라는 말을 아무도 안 해 준 거죠."], ["o|문이 반쯤 열렸어요! 조금만 더요!"]] },
    ],
    pool: {
      enter: {
        infil: ["o|눈이 백 개는 돼요. 낮게요, 낮게.", "o|저 불빛, 닿으면 끝이에요!"],
        fight: ["c|욕심내지 말고 한 대씩 잡으세요.", "c|마중 나왔네요. 인사해 주세요."],
        seize: ["o|우르르 와요! 여기 못 내줘요!", "c|문지기 노릇 좀 해 주세요."],
        dev: ["o|반짝이는 거 보이죠? 그거요!", "o|콘센트부터 뽑는 거예요!"],
        final: ["c|남겨 가면 짐입니다. 다 쓰세요."],
        siege: ["c|이빨부터 뽑죠. 포대 먼저요."],
      },
      order: {
        infil: ["c|{n}, 손님인 척 말고 몰래요.", "c|{n}까지 조용히 가죠. 그게 싸요."],
        fight: ["c|{n}에 몰려 있네요. 청소합시다.", "c|깔끔했어요. 다음은 {n}."],
        seize: ["c|{n}에 먼저 가서 자리 잡죠."],
        dev: ["c|다음은 {n}입니다. 가시죠."],
        last: ["c|이제 안방만 남았어요. 정비하고요."],
      },
      gate: {
        vent: ["o|벽에 정비공 쪽문이 있어요!", "c|정문은 잠갔네요. 쪽문으로 가죠."],
        shield: ["c|발전기가 밥줄이에요. 그걸 끊죠.", "o|발전기 옆에 포대 있어요. 조심!"],
        hack: ["o|비밀번호 모르니까 그냥 부숴요!", "c|단말을 쏘세요. 포탑이 째려봅니다."],
        battery: ["c|포대가 줄을 섰네요. 하나씩요.", "o|하나, 둘… 세면서 부숴요!"],
        last: ["c|마지막 막이에요. 싹 다 끕시다.", "o|저 발전기들이 마지막이에요!"],
      },
      open: ["c|문 열렸네요. 실례하겠습니다.", "o|내려갔어요! 지금, 지금!"],
      evt: {
        drop: ["o|하늘에서 뭐가 떨어져요!", "c|머리 위 조심하세요."],
        barrage: ["o|바닥! 바닥 봐요!", "c|거기 서 있으면 납작해집니다."],
        trap: ["c|깜짝 상자네요. 유치하게.", "o|포탑이 기동했어요!"],
        rescue: ["o|갇혀 있어요! 꺼내 줘요!", "c|족쇄를 쏘세요. 살살요."],
      },
      alarm: ["o|앗, 들켰다! 다 불렀어요!", "c|조용히 가긴 글렀네요. 뛰세요."],
      ambush: ["o|앞에 매복이에요! 숨어 있었어요!", "c|기다리고 있었네요. 성실하게도."],
      mid: ["o|덩치 하나요! 걔부터 잡아요!"],
      boss: ["o|으악, 뭐가 저렇게 커요?", "c|큰 만큼 느려요. 지켜보고 치세요."],
      gim: ["c|탄값 아꼈네요. 훌륭해요.", "o|우와, 한꺼번에 날아갔어요!"],
      life: ["c|기체는 또 있어요. 다시 가죠.", "o|괜찮아요? 신호 다시 잡았어요!"],
      low: ["c|이제 여분이 없어요. 살살 가요."],
    },
    hard: {
      m1: "c|하나 끄니 옆집이 켜졌네요. 가죠.",
      s: { A: ["c|이번엔 경비를 배로 세웠네요.", "o|신호가 지난번의 두 배예요."], B: ["c|저번 금고랑 쌍둥이예요. 길 알죠?"], C: ["o|근위대가 문 앞에 쫙 깔렸어요."], D: ["c|머리가 두 개였네요. 이것도 끄죠."] },
      e: { A: ["o|외곽 정리됐어요. 휴, 살았다."], B: ["c|금고 땄습니다. 생각보다 싸게요."], C: ["c|넘었네요. 솜씨 좋은데요."], D: ["o|거의 다 왔어요. 코어 준비할게요."] },
      x: { A: ["o|꺼진 줄 알았던 공장이 켜졌어요.", "c|감독관이 자는 애를 깨웠군요."], B: ["o|여기 코어 복사본이 있대요!", "c|그걸 뺏기면 끌 방법이 없어요."], C: ["o|처음 보는 근위대가 와 있어요.", "c|갓 뽑은 새 차네요. 긁어 주죠."], D: ["o|머리 하나가 따로 돌고 있어요.", "c|둘 다 꺼야 잠잠해질 거예요."] },
      s15: "c|이번 건 나사까지 다 조였네요.", e15: "o|껐다! 이번엔 진짜 끝이죠?", s30: "c|감독관이 숨겨 둔 마지막 하나예요.", e30: "o|찾았다, 끝! 이제 숨을 데도 없죠?",
    },
    hell: {
      m1: "c|열면 안 될 문이 열렸네요.",
      s: { A: ["o|여긴 지도에도 없던 공창이에요."], B: ["c|제일 센 애들이 금고 앞에 있어요."], C: ["c|여긴 저도 처음입니다. 눈을 믿으세요."], D: ["o|이것만 끄면 다시는 못 만들어요!"] },
      e: { A: ["c|몸풀기는 끝났네요. 계속 가죠."], B: ["o|열렸어요! 휴, 힘들었다."], C: ["c|이걸 뚫네요. 놀랐습니다."], D: ["c|마지막 문입니다. 손 좀 풀고 가죠."] },
      x: { A: ["o|지도에 없던 라인이 열렸어요.", "c|감독관이 제 손으로 연 거예요."], B: ["o|이 자물쇠, 에이아가 채운 거래요.", "c|그만큼 열기 싫었단 얘기죠."], C: ["o|쟤들은 항복도 안 받아 준대요.", "c|그럼 싸워야죠, 뭐."], D: ["o|첫 공장이 아직도 돌고 있어요.", "c|저걸 끄면 정말 끝입니다."] },
      s15: "c|맨 처음 만든 놈이에요. 마지막이고요.", e15: "o|설계도 지웠어요! 다 끝났어요!", s30: "c|종이 한 장 안 남기고 지웁시다.", e30: "c|다 지웠어요. 이제 집에 가죠.",
    },
  },
  ail: {
    m: [
      { s: ["c|순례상 쪽에 벌레들이 또 꼬였어요.", "o|공명탑 싣고 왔어. 세울 자리 좀 치워 줘."], e: ["o|첫 탑 섰다! 신호 빵빵하네.", "c|섬마다 둥지가 하나씩 더 있대요."],
        i: [["o|탑만 켜면 쟤네가 비실비실해져."], ["c|분지 바닥에도 둥지가 있어요."]] },
      { s: ["c|버섯 숲이에요. 뿌리 쪽을 보세요.", "o|이번 탑은 뿌리 위에 세울 거야."], e: ["c|숲이 조용해졌네요. 고생했어요.", "o|두 번째 탑도 켰어. 척척이네."],
        i: [["o|그루터기 속이 벌레 소굴이야."], ["c|버섯 쪽으로 우르르 몰려와요."]] },
      { s: ["c|이번엔 바다예요. 물 위부터 치워요.", "o|세 번째 탑은 물에 띄울 거야."], e: ["o|탑끼리 이어지니까 훨씬 세졌어.", "c|해안에서 슬금슬금 물러나네요."],
        i: [["c|마을 지붕에 둥지가 들러붙었어요."], ["o|여울 쪽이 전화를 안 받아."]] },
      { s: ["c|번개가 많이 쳐요. 맞지 마세요.", "o|탑 부품 다 챙겼어. 길만 터 줘."], e: ["c|벌레들이 전부 섬으로 가고 있어요.", "o|그럼 마지막 탑은 섬이네."],
        i: [["c|추락한 배 안이 둥지가 됐어요."], ["c|저 탑들이 켜져 있으면 못 다가가요."], ["c|머리뼈에 올라가면 섬까지 보여요."]] },
      { s: ["c|섬 바깥이에요. 큰 놈이 하나 있대요.", "o|치워 주면 바로 탑 세울게."], b: "c|저게 우두머리예요. 저놈부터요!", e: ["o|대장 잡았다! 탑 세우게 좀 봐줘.", "c|바깥은 끝났어요. 이제 땅 밑이에요."],
        i: [["c|늪을 못 건너면 섬에도 못 가요."], ["o|무덤섬 둥지가 제일 뚱뚱해."], ["o|광장에 우두머리가 앉아 있어."]] },
      { s: ["c|뿌리 밑 굴이에요. 좁아서 답답해요.", "o|밑에선 신호가 약해. 붙어 다녀."], e: ["c|굴 끝까지 봤는데 이제 없어요.", "o|잡혀 있던 사람들도 다 올라왔어."],
        i: [["c|앞이 잘 안 보여요. 천천히 가요."], ["o|갇힌 사람들은 제일 안쪽에 있어."]] },
      { s: ["c|합창당이 물에 잠겼어요. 벽부터 깨요.", "o|여기도 탑 하나 꽂아야겠다."], e: ["o|합창당 탑도 섰어. 잘 터지네.", "c|바다 쪽은 거의 다 치웠어요."],
        i: [["c|암초 뒤에 숨어서 지켜보고 있어요."], ["o|진주 고리를 잡아야 벽에 붙을 수 있어."], ["c|소라탑 속에 큰 둥지가 들었어요."]] },
      { s: ["c|사막 안쪽이에요. 발소리 죽이고 가요.", "o|여긴 탑 신호가 안 닿아. 조심해."], e: ["c|잘 넘었어요. 아무도 안 쫓아와요.", "o|오, 사막에서도 신호가 잡힌다."],
        i: [["c|모래 속에 숨어 있어요. 밑을 보세요."], ["o|숲에서 누가 자꾸 쳐다보는 것 같아."], ["c|고원 결정이 포대에 전기를 줘요."]] },
      { s: ["c|우리 탑을 부수러 와요. 막아 주세요!", "o|고치는 건 내가 할게. 시간만 벌어 줘."], e: ["o|탑 멀쩡해. 긁힌 데만 칠하면 돼.", "c|다 도망갔어요. 잘 막았어요."],
        i: [["o|탑으로 곧장 날아온다!"], ["c|고래 뼈 뒤로 돌아올지도 몰라요."], ["o|전초까지만 지키면 끝이야."]] },
      { s: ["c|벽을 뚫어야 섬으로 갈 수 있어요.", "o|벽만 뚫어 주면 탑은 내가 이을게."], e: ["c|뚫렸어요! 섬이 보여요.", "o|탑도 이었어. 다음 가자, 다음."],
        i: [["c|고리 안쪽에 바글바글해요."], ["o|호송대가 거북이야. 옆에 있어 줘."], ["c|벽이 두꺼워요. 발생기를 쏘세요."]] },
      { s: ["c|큰 둥지를 빙 둘러싸요. 바깥부터요.", "o|탑 세 개는 벌써 이어 놨어."], e: ["o|탑 네 개 다 켰다! 섬만 남았어.", "c|섬 입구가 제일 단단하대요."],
        i: [["c|암초 초소는 조용히 지나가요."], ["o|진주 고리 뺏기면 다 놓친다."], ["c|저 둥지는 고슴도치처럼 쏴 대요."], ["c|여기만 막으면 못 빠져나가요."]] },
      { s: ["c|벌집 건드리는 거예요. 각오하세요.", "o|입구만 열면 섬 탑도 켤 수 있어."], b: "c|입구 지키던 놈이에요. 밟히지 마세요!", e: ["c|입구 열렸어요. 바로 들어가요.", "o|안에 진짜 많다. 침 꼴깍 넘어가네."],
        i: [["c|등대 불빛에 안 걸리게 가요."], ["o|무덤 쪽으로 한 무리 온다."], ["c|탑열만 꺼지면 가까이 갈 수 있어요."], ["o|앞에 가시만 꺾으면 돼."]] },
      { s: ["c|둥지 한복판이에요. 벌집 속 같아요.", "o|마지막 탑은 내가 메고 따라갈게."], e: ["c|큰 놈이 바로 앞에 있나 봐요.", "o|탑 자리 봐 뒀어. 거의 다 왔어."],
        i: [["c|둥지 입구부터 치우고 들어가요."], ["o|숲이 너무 조용한데? 낮게 가자."], ["c|순례상 호송대를 지켜 주세요."], ["o|호수 가운데 결정부터 깨."]] },
      { s: ["c|전부 나와서 막고 있어요.", "o|탑 신호 거의 닿는다. 조금만 더!"], e: ["o|어? 땅이 흔들리는데?", "c|깨어났어요. 이제 진짜 마지막이에요."],
        i: [["c|산호 사이가 좁아요. 긁히지 마세요."], ["o|암초벽 탑 켜는 중이야. 막아 줘."], ["c|진주 고리에 아직 남아 있어요."], ["o|여울에서 큰 둥지가 보여."]] },
      { s: ["c|제일 큰 놈이 일어났어요. 끝내요.", "o|눕혀만 줘. 탑은 바로 켤게."], b: "c|움직여요! 멀찍이서 쏘세요.", e: ["c|안 움직여요. 진짜 끝났어요.", "o|탑 다 켰어. 배고프다, 집에 가자."],
        i: [["c|광장을 잡아야 우리 편이 내려요."], ["o|어미나무를 둥지가 칭칭 감았어."], ["c|잡힌 사람들부터 꺼내 줘요."], ["o|탑 네 개 다 켰어. 조금만 버텨."]] },
    ],
    pool: {
      enter: {
        infil: ["c|누가 보고 있어요. 풀숲처럼 낮게요.", "o|빨간 빛에 닿으면 들켜. 낮게."],
        fight: ["c|서두르지 말고 하나씩요.", "o|떼로 온다. 붙은 놈부터 떼어 내."],
        seize: ["o|몰려온다. 탑 자리 지켜 줘.", "c|여기는 내주면 안 돼요."],
        dev: ["o|빛나는 거 보이지? 그거 쏴.", "c|빛나는 결정, 그걸 깨 주세요."],
        final: ["c|여기가 마지막이에요. 끝까지 가요."],
        siege: ["c|바깥 가시부터 차례대로 부숴요."],
      },
      order: {
        infil: ["c|{n}까지 바람처럼 가요.", "c|{n}, 숨소리도 낮춰 주세요."],
        fight: ["c|{n}에 다 모여 있어요. 가요.", "c|잘했어요. 다음은 {n}."],
        seize: ["c|{n}을 지켜 주세요. 먼저 가요."],
        dev: ["c|이제 {n}으로 가요."],
        last: ["c|둥지만 남았어요. 숨 고르고 가요."],
      },
      gate: {
        vent: ["o|장막에 틈이 하나 있어. 좁아.", "c|앞은 막혔어요. 물처럼 틈으로 가요."],
        shield: ["c|거미줄 같아요. 매듭을 끊으면 돼요.", "o|빛나는 데가 매듭이야. 저기."],
        hack: ["o|저 핵을 부수면 열려.", "c|핵을 부숴요. 지키는 애들 조심하고요."],
        battery: ["c|가시 둥지가 길을 막았어요.", "o|가시 뽑듯이 하나씩 뽑아."],
        last: ["c|마지막 거미줄이에요. 매듭을 끊어요.", "o|매듭 네 개. 하나도 남기지 마."],
      },
      open: ["c|안개 걷히듯 사라졌어요. 가요.", "o|열렸다. 지금 지나가."],
      evt: {
        drop: ["o|위에서 떨어진다. 포자 떼야.", "c|떨어지는 자리를 피하세요."],
        barrage: ["c|독포자예요. 바닥 표시를 보세요.", "o|표시 밖으로 나가."],
        trap: ["o|숨은 둥지가 깨어났어.", "c|함정이에요. 뒤로 물러나요."],
        rescue: ["o|근처에 아군이 갇혀 있어. 가 보자.", "c|묶인 걸 쏴서 풀어 주세요."],
      },
      alarm: ["o|들켰다. 떼로 온다.", "c|들켰어요. 이제 뛰어요."],
      ambush: ["c|길에 누가 숨어 있어요. 앞이요.", "o|앞에 숨어 있었어. 조심해."],
      mid: ["o|큰 놈이 섞였어. 그놈 먼저."],
      boss: ["c|큰 게 와요. 움직임부터 보세요.", "o|엄청 큰 거 온다. 정신 차려."],
      gim: ["o|와, 한 번에 다 쓸었다.", "c|지형을 잘 쓰네요. 좋아요."],
      life: ["c|다시 출격하세요. 기다릴게요.", "o|기체는 내가 고칠게. 다시 가."],
      low: ["c|얼마 안 남았어요. 무리하지 마요."],
    },
    hard: {
      m1: "c|정리한 둥지가 다시 살아났어요.",
      s: { A: ["o|탑이 몇 개 꺼졌어. 다시 세우러 가자."], B: ["c|저번보다 더 깊은 굴이에요."], C: ["c|방벽을 다시 쌓았어요. 더 높아요."], D: ["c|중심 둥지예요. 저번보다 적이 많아요."] },
      e: { A: ["o|탑 다시 켰어. 이번엔 더 튼튼해."], B: ["c|지하는 정리됐어요. 수고했어요."], C: ["o|벽 뚫었다. 탑 다시 연결했어."], D: ["c|거의 다 왔어요. 조금만 더 가요."] },
      x: { A: ["o|적이 탑 신호를 따라 몰려와."], B: ["c|굴 안쪽에 결정이 더 있어요."], C: ["c|벽을 한 겹 더 쌓았어요."], D: ["c|안쪽 적이 더 빨라졌어요."] },
      s15: "c|제일 큰 놈이 다시 일어났어요.", e15: "o|잡았다. 이번엔 탑도 두 배로 세워 놨어.", s30: "c|첫 둥지가 다시 움직여요. 확실히 끝내요.", e30: "o|반응 없어. 이제 진짜 끝이야.",
    },
    hell: {
      m1: "c|섬 전체 둥지가 한꺼번에 깨어났어요.",
      s: { A: ["c|사방에서 울음소리가 나요."], B: ["o|여긴 탑 신호가 안 닿아. 붙어 다녀."], C: ["c|이 벽 너머는 지도가 없어요."], D: ["o|마지막 탑이야. 이거 세우면 끝."] },
      e: { A: ["o|하나 끝냈다. 아직 많이 남았어."], B: ["c|지하 정리했어요. 대단하네요."], C: ["c|넘었어요. 다음 구역으로 가요."], D: ["c|적이 줄고 있어요. 한 곳 남았어요."] },
      x: { A: ["c|숨어 있던 둥지까지 다 나왔어요."], B: ["o|신호가 끊겨. 멀리 가지 마."], C: ["c|저도 처음 와 보는 곳이에요."], D: ["o|마지막 탑이야. 끝까지 부탁해."] },
      s15: "c|이번이 마지막이에요. 끝까지 가요.", e15: "c|전부 끝났어요. 정말 고생했어요.", s30: "c|첫 둥지예요. 뿌리까지 없애요.", e30: "c|숲이 조용해졌어요. 돌아가요.",
    },
  },
};

// 줄거리(strikezones.js)에 맞춘 단계별 통신: 첫 줄 = 그 장소에서 왜 그걸 하나 · 둘째 줄 = 옛 줄거리 한 줄
for (const camp of Object.keys(LINES)) COMMS[camp].m.forEach((M, k) => { const L = LINES[camp][k + 1]; if (L && L.length === M.i.length) M.i = M.i.map((old, j) => [L[j], old[0]]); });
// 2막(미션 16~30): 시작 · 구역 길마다 한 줄 · 끝. 하드·헬도 같은 줄
for (const c of Object.keys(ACT2)) for (const [, , s, e, , Z] of ACT2[c]) COMMS[c].m.push({ s: [s], e: [e], i: Z.map((z) => [z[2]]) });
const DEVK = new Set(["destroy", "chain", "hold", "breach", "collapse", "train", "recon", "rescue", "intercept", "escort", "chase"]);
const asList = (x) => (Array.isArray(x) ? x : x ? [x] : []);

// 미션 시작·끝 줄 (난이도 반영). 일반: 미션 줄 · 하드/헬: 변주 줄(미션 1·15는 전용, 그 밖은 묶음마다)
// ── 적 우두머리의 말 (글자만 · 음성 없음). menu: 작전 화면 홀로그램에서 미션마다 한 줄 · boss: 최종 보스가 나온 뒤 한 줄 · end: 쓰러질 때 한 줄 ──
//  2막(16~)은 이름이 바뀐다. face: 우두머리 홀로그램 얼굴 (tools/dev/boss-face.cjs 로 찍음)
export const FOE = {
  earth: { n: ["적 지휘체", "오메가 제로"], tint: 0xff6a45, col: "#ff9a78",
    menu: ["관제탑? 문 앞에도 못 와 보고 떨어질걸.", "내 트럭 건드리면 가만 안 둔다.", "기차 벌써 떠났는데. 좀 일찍 오지 그랬어.", "항구에 애들 두 배로 풀어 놨다. 와 봐.", "방공망 켜 놨다. 모기 한 마리도 못 지나가.", "땅속까지 기어들어 오게? 문 닫아 버린다.", "지하엔 네가 센 것보다 훨씬 많아.", "연구 기지 근처에 얼씬도 하지 마.", "칼데라 포대가 너만 보고 있다. 손 흔들어 봐.", "숨바꼭질하냐? 위에서 다 보인다.", "댐 건드리지 마라. 두 번 말 안 한다.", "관제탑은 안 돼. 거긴 진짜 안 돼.", "부두 막아! 한 대라도 새면 너희가 책임져.", "달 부품 다 도착했다. 이제 조립만 하면 돼.", "여기까지 올 줄은 몰랐네. 근데 여기까지다.",
      "중계소 근처에 쥐새끼 하나 들어왔다. 잡아.", "광산촌은 내가 쓰고 있다. 딴 데 가서 놀아.", "거기 해안포 바로 앞인데. 괜찮겠어?", "철도에 손대면 눈밭에 묻어 버린다.", "로켓 뜨기 전까진 아무도 못 들어와.", "잠수함 기지는 어떻게 찾았냐. 나갈 땐 못 나가.", "로켓? 지하에 있지. 가져갈 수 있으면 가져가.", "도심은 다시 내가 접수했다. 방 빼.", "공장 다시 돌렸다. 헛수고했네.", "다리 양쪽 다 막았다. 헤엄쳐서 오든가.", "완전히 포위됐어. 지금 손들면 봐준다.", "활주로를 달라고? 차라리 다 엎어 버리지.", "천문대 자료? 지금 지우고 있는데.", "내일 못 떠나. 셔틀부터 박살 낼 거니까.", "달까지 쫓아왔냐. 너도 참 징하다."],
    boss: ["너 어떻게 나는지 다 봐 놨다.", "도망만 다니지 말고 붙어 보자.", "오늘 임자 만났다.", "달랑 한 대 보냈어? 섭섭하네.", "어딜 봐. 여기다."], end: ["어…… 힘이 안 들어가……", "야, 누구 없어……? 대답 좀 해……", "다 튀어…… 오늘은 글렀다……"] },
  machine: { n: ["감독관", "감독관 원본"], tint: 0xffa03c, col: "#ffc07a",
    menu: ["넌 뭐야. 출입증 없으면 나가.", "배는 제시간에 띄운다. 비켜.", "포로? 걔들 아직 일할 게 남았어.", "남의 밥줄 끊으러 왔냐? 어림없다.", "고로 근처는 뜨겁다. 데기 싫으면 돌아가.", "조립동은 직원만 들어온다. 넌 직원 아니잖아.", "코어는 내 거다. 침 바르지 마.", "항만에서 너 찍혔다. 사진 잘 나왔더라.", "다리 다 막아 놨다. 돌아가도 소용없어.", "주조동에 숨은 거 안다. 땀 좀 날걸.", "관문 포대 싹 다 켜 놨다. 구경만 하고 가.", "전기 끊는다고 내가 설 것 같냐? 발전기 또 있어.", "근위대 보냈다. 거기 딱 기다려.", "새로 뽑은 거신이다. 네가 첫 손님이야.", "멈추라고? 이 나이에 그만두면 뭐 하라고.",
      "복사본 하나 보내 놨지. 헛걸음했네.", "공장 또 돌아간다. 쉬는 꼴을 못 보지?", "따끈따끈한 신입들이다. 살살 다뤄라.", "여기까지 올라왔어? 내려가는 배는 없는데.", "코어 찾으러 왔다. 좋게 말할 때 비켜.", "수도 밑은 내 창고다. 함부로 뒤지지 마.", "구덩이엔 내려오지 마라. 못 올라간다.", "다리에 우리 애들 세워 놨다. 인사나 해.", "배 시간은 못 바꿔. 너 하나 때문에?", "복사본이 몇 갠지 나도 까먹었다. 잘 찾아봐.", "네 친구들 여기 있다. 데려갈 수 있겠어?", "근위대 전부 내보냈다. 아주 끝장을 보자.", "남은 애들 다 태워서 올린다. 배웅 나왔냐?", "내 배를 달라고? 그 전에 부숴 버린다.", "그래, 진짜는 여기 있다. 어쩔 건데."],
    boss: ["안 되겠다. 내가 직접 하지.", "어디, 얼마나 하나 보자.", "내 공장에서 당장 나가.", "너 때문에 납품이 며칠 밀린 줄 알아?", "일 좀 하자, 일 좀."], end: ["잠깐…… 아직 퇴근 전인데……", "복사본이…… 하나도 없네……", "불…… 끄지 마……"] },
  ail: { n: ["깨어난 둥지", "첫 둥지"], tint: 0xb06cff, col: "#d3a8ff",
    menu: ["남의 집에 신발 신고 들어오네. 나가.", "뿌리 밑에 우리 식구 몇인지 알면 놀랄걸.", "물속이라 못 들을 줄 알았어?", "번개 맞아 봤어? 꽤 따끔할 텐데.", "섬에 발 들이기만 해 봐.", "굴속은 우리 안방이야. 넌 길도 모르잖아.", "합창당은 못 줘. 이사할 생각 없어.", "사막 건너는 거 다 보여. 덥지?", "저 탑 시끄러워서 못 살겠다. 부숴야지.", "벽 뚫어 봐. 내일이면 또 쌓여 있어.", "둘러싸면 뭐 해. 안에 더 많은데.", "문 열지 마. 쏟아져 나와도 난 몰라.", "제 발로 한가운데까지 왔네. 고맙게.", "산호 밑은 들춰 보지 않는 게 좋을걸.", "잘 자는데 깨운 건 너희야.",
      "탑? 우리가 껐어. 이제야 좀 조용하네.", "모래 밑엔 뭐가 있게? 밟아 봐.", "샘은 우리가 맡았어. 딴 데 가서 마셔.", "지금 바다에서 올라간다. 기다려.", "또 왔냐고? 여긴 원래 우리 집이야.", "뼈 길 따라오면 너도 뼈 된다.", "이 배들도 처음엔 너처럼 까불었어.", "너도 기계도 다 시끄러워. 나가!", "알 건드리면 진짜 가만 안 둬.", "양쪽에서 간다. 손이 두 개뿐이지?", "사막에서 길 잃었지? 거기 있어, 곧 간다.", "하늘 위까지 올라오게? 떨어지면 아플 텐데.", "뿌리는 왜 파고 그래. 하지 마.", "바다는 우리가 쓴다. 줄 생각 없어.", "여기가 첫 집이야. 여기선 안 물러나."],
    boss: ["겁도 없이 혼자 왔네.", "우리 집에서 나가!", "깨웠으면 책임져야지.", "한입거리도 안 되겠는데.", "이제 못 나가."], end: ["집이…… 무너진다……", "얘들아…… 도망가……", "졸려…… 다시 잘래……"] },
};
const FOE_RGB = { earth: "255,120,84", machine: "255,170,84", ail: "190,130,255" };
export const foeName = (camp, n) => FOE[camp] && FOE[camp].n[n > 15 ? 1 : 0];
export const foeSay = (camp, n) => { const F = FOE[camp]; return F ? { who: foeName(camp, n), text: F.menu[(n - 1) % F.menu.length], tint: F.tint, col: F.col } : null; };
export const FOE_FACE = "data:image/webp;base64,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";
export function storyLines(camp, tier, n, ev, si = 0) {
  const C = COMMS[camp]; if (!C) return [];
  const RUN_N = C.m.length, M = C.m[Math.max(1, Math.min(C.m.length, n | 0)) - 1], T = tier && tier !== "normal" && (n <= 15 || n === RUN_N) ? C[tier] : null;   // 하드·헬: 1막은 변주 줄, 2막은 같은 이야기 · 마지막 미션만 따로
  if (ev === "start") {
    if (!T) return M.s;
    if (n === 1) return [T.m1];
    if (n === 15) return [T.s15]; if (n === RUN_N) return [T.s30];
    return [T.s[bundle(n)][(n - 1) % T.s[bundle(n)].length]];   // 묶음 줄을 돌려 쓴다 (묶음 첫 미션이 첫 줄)
  }
  if (ev === "clear") {
    if (!T) return asList(M.e);
    if (n === 15) return [T.e15]; if (n === RUN_N) return [T.e30];
    return [T.e[bundle(n)][(n - 1) % T.e[bundle(n)].length]];
  }
  if (ev === "final") return asList(M.b);
  // 구역 사이 이야기 줄 (si 번째 구역으로 가는 길): 일반 = 미션마다 단계별 1~2줄(왜 이 작전인가 · 적의 정체), 하드·헬 = 첫 구역 길에 묶음마다 2줄(적이 다시 모인 사정)
  if (ev === "beat") { if (!T || n > 15) return M.i[si - 1] || []; return si === 1 ? T.x[bundle(n)] : []; }
  return [];
}

export class StrikeComms {
  // m: StrikeMode (m.camp 진영 · m.tier 난이도 · m.op.n 미션)
  constructor(m) {
    this.m = m; this.camp = m.camp ? m.camp.id : null; this.C = this.camp ? COMMS[this.camp] : null;
    this.q = []; this.cur = null; this.gap = 1.2; this.clock = 0; this.last = {}; this.log = []; this.rn = 0; this.beat = {}; this.said = new Set();
  }
  get on() { return !!this.C && !(settings.hud && settings.hud.comms === false); }
  _pick(L, again) {   // 이번 판에서 아직 안 나온 줄만 — 다 나왔으면 줄이 없다(null). again: 구역 이름·재출격처럼 꼭 말해야 하는 줄은 처음부터 다시
    L = asList(L); if (!L.length) return null;
    let R = L.filter((x) => !this.said.has(x)); if (!R.length) { if (!again) return null; for (const x of L) this.said.delete(x); R = L; }
    const x = R[this.rn++ % R.length]; this.said.add(x); return x;
  }   // 차례로 돌려 쓴다 (같은 줄이 잇달아 나오지 않게 · 난수 없음 — 협동 씨앗을 건드리지 않는다)
  // 한 줄 넣기. o: { ttl 기다릴 수 있는 시간(초, 넘으면 버린다), front 맨 앞에, n 구역 이름 }
  push(line, o = {}) {
    if (!this.on || !line) return false;
    const i = line.indexOf("|"), role = i > 0 ? line.slice(0, i) : "o", who0 = (SPEAKERS[this.camp] || {})[role] || role, who = who0 === PCHARS[pilotChar()].who ? "강 교관" : who0;   // 내가 고른 인물이면 교관이 대신 말한다
    const nm = o.n || "다음 구역", cc = nm.charCodeAt(nm.length - 1) - 0xac00, bt = cc >= 0 && cc < 11172 ? cc % 28 : 1, J = { 으로: bt && bt !== 8 ? "으로" : "로", 을: bt ? "을" : "를", 이에요: bt ? "이에요" : "예요", 이래요: bt ? "이래요" : "래요", 이라는데: bt ? "이라는데" : "라는데" };
    const text = (i > 0 ? line.slice(i + 1) : line).replace(/\{n\}(으로|을|이에요|이래요|이라는데)?/, (_, j) => nm + (j ? J[j] : ""));   // 이름 끝소리에 맞는 조사
    if ((this.cur && this.cur.text === text) || this.q.some((x) => x.text === text)) return false;
    const it = { who, text, col: CAST[who] || "#9fe8ff", until: this.clock + (o.ttl ?? 9) };
    if (this.q.length >= QMAX) { const k = this.q.findIndex((x) => !x.keep); if (k < 0) return false; this.q.splice(k, 1); }   // 가득 찼으면 가장 오래된 일반 줄을 버린다 (이야기 줄은 남긴다)
    if (o.keep) it.keep = true;
    if (o.front) this.q.unshift(it); else this.q.push(it);
    return true;
  }
  // 사건 → 줄. ev: start · order · enter · gate · open · evt · alarm · ambush · mid · boss · final · gim · life · low · clear
  ev(ev, o = {}) {
    if (!this.on) return false;
    const P = this.C.pool, m = this.m, n = m.op.n, tier = m.tier ? m.tier.id : "normal";
    const cool = (k, sec) => { if (this.clock - (this.last[k] ?? -99) < sec) return true; this.last[k] = this.clock; return false; };
    if (ev === "start") { let ok = false; for (const L of storyLines(this.camp, tier, n, "start")) ok = this.push(L, { ttl: 30, keep: true }) || ok; return ok; }
    if (ev === "foe") return this.foe(this.camp && FOE[this.camp].boss[n % FOE[this.camp].boss.length], 7);   // 적 우두머리 (최종 보스 등장 뒤)
    if (ev === "clear") { this.q.length = 0; if (this.cur && this.cur.t < SHOW - FADE_OUT) this.cur.t = SHOW - FADE_OUT; let ok = m.bossDead ? this.foe(FOE[this.camp].end[n % FOE[this.camp].end.length], 5) : false; for (const L of storyLines(this.camp, tier, n, "clear")) ok = this.push(L, { ttl: 30, keep: true }) || ok; return ok; }
    if (ev === "final") { const L = storyLines(this.camp, tier, n, "final"); return this.push(L.length ? L[0] : this._pick(P.boss, true), { ttl: 12, keep: true }); }
    if (ev === "order") {
      const k = o.last ? "last" : DEVK.has(o.type) ? "dev" : o.type, ok = !this.skipOrder && this.push(this._pick(P.order[k] || P.order.fight, true), { n: o.name, ttl: 12 });   // skipOrder: 마무리 줄이 이미 다음 장소를 말한다
      if (o.si > 0 && !this.beat[o.si]) { this.beat[o.si] = 1; for (const L of storyLines(this.camp, tier, n, "beat", o.si)) this.push(L, { ttl: 25, keep: true }); }   // 이야기 줄 (같은 구역 길에서 한 번만 — 지하→지상 같은 단계 되풀이에도 다시 나오지 않는다)
      return ok;
    }
    if (ev === "enter") { const k = DEVK.has(o.type) ? "dev" : o.type; return this.push(this._pick(P.enter[k] || P.enter.fight), { ttl: 10 }); }
    // 구역 사이 장벽: 장벽이 보일 때(gate: kind · last) · 풀렸을 때(open) · 구역 이벤트(evt: kind) — 같은 줄은 한 번씩만 돌려 쓴다
    if (ev === "gate") return this.push(this._pick(o.last && P.gate.last ? P.gate.last : P.gate[o.kind], true), { ttl: 16 });
    if (ev === "open") return this.push(this._pick(P.open, true), { ttl: 8 });
    if (ev === "evt") return this.push(this._pick(P.evt[o.kind], true), { ttl: 8, front: true });
    if (ev === "alarm") return cool("alarm", 20) ? false : this.push(this._pick(P.alarm), { ttl: 5, front: true });
    if (ev === "ambush") return cool("ambush", 25) ? false : this.push(this._pick(P.ambush), { ttl: 5, front: true });
    if (ev === "gim") return cool("gim", 45) ? false : this.push(this._pick(P.gim), { ttl: 4 });
    if (ev === "life") return cool("life", 20) ? false : this.push(this._pick(o.low ? P.low : P.life, true), { ttl: 8 });
    if (ev === "mid" || ev === "boss") return cool("boss", 8) ? false : this.push(this._pick(P[ev]), { ttl: 8 });
    return false;
  }
  // 적 우두머리의 한 줄 (이름·색·얼굴이 다르다)
  foe(text, ttl) {
    if (!this.on || !text || this.q.some((x) => x.text === text)) return false;
    this.q.push({ who: foeName(this.camp, this.m.op.n), text, col: FOE[this.camp].col, foe: true, keep: true, until: this.clock + ttl + 20 }); return true;
  }
  update(dt) {
    const m = this.m;
    if (m.cut || (m.state !== "run" && m.state !== "done")) return;   // 보스 컷신·카운트다운 동안은 멈춘다
    this.clock += dt;
    if (this.cur && (this.cur.t += dt) >= SHOW) { this.cur = null; this.gap = GAP; }
    if (this.cur) return;
    if ((this.gap -= dt) > 0) return;
    while (this.q.length && this.q[0].until < this.clock) this.q.shift();   // 너무 오래 기다린 줄은 버린다 (지난 상황의 말은 하지 않는다)
    if (!this.q.length) return;
    if (!this.on) { this.q.length = 0; return; }
    this.cur = Object.assign(this.q.shift(), { t: 0 });
    this.log.push({ who: this.cur.who, text: this.cur.text, at: +this.clock.toFixed(2) }); if (this.log.length > 80) this.log.shift();
  }
  // 그리기: 왼쪽 홀로그램 패널. show = 지금 보여도 되는가 (컷신·관전·업그레이드 창·HUD 끔이면 거짓 → 숨긴다)
  draw(h, show = true) {
    const c = this.cur, m = this.m;
    if (!c || !show || !this.on || m.cut || h.lvl === "off" || (m.s.game && m.s.game.state !== "play")) return this.hide();
    const u = h.u, L = h.L;
    let k = Math.min(1, c.t / FADE_IN, (SHOW - c.t) / FADE_OUT); k = Math.max(0, k); k = k * k * (3 - 2 * k);
    const el = this._el(); if (!el) return;
    const fs = Math.max(10.5, Math.min(15, 18 * u)), w = Math.max(200, Math.min(380, 384 * u)), box = Math.round(fs * 3.9);
    let y = L.t + 52 * u;
    if (L.touch) y = Math.max(y, (h.safe ? h.safe.t : 0) + 92);   // 회피 버튼 기본 자리 아래
    const key = `${c.who}|${c.text}|${box}`;
    if (this._key !== key) {
      this._key = key;
      const f = c.foe ? (FOE_FACE ? { url: FOE_FACE, size: "cover", pos: "center" } : null) : faceCrop(c.who, box);
      el.classList.toggle("foe", !!c.foe); el.style.setProperty("--hc", c.foe ? FOE_RGB[this.camp] : HOLO[this.camp] || HOLO.earth);
      el.querySelector(".hf").style.cssText = f ? `width:${box}px;height:${box}px;background-image:url("${f.url}");background-size:${f.size};background-position:${f.pos}` : `width:${box}px;height:${box}px`;
      el.querySelector(".hn").textContent = c.who; el.querySelector(".hn").style.color = c.col;
      el.querySelector(".ht").textContent = c.text;
    }
    const st = el.style, ky = `${Math.round(L.l)}|${Math.round(y)}|${w}|${fs}`;
    if (this._lay !== ky) { this._lay = ky; st.left = `${Math.round(L.l)}px`; st.top = `${Math.round(y)}px`; st.width = `${Math.round(w)}px`; st.fontSize = `${fs.toFixed(1)}px`; }
    const kk = Math.round(k * 50) / 50;
    if (this._k !== kk) { this._k = kk; st.opacity = String(kk); st.transform = `translateX(${((kk - 1) * 10).toFixed(1)}px)`; }
    if (st.display === "none") st.display = "";
    this.rect = { x: L.l, y, w, h: el.offsetHeight || box + 10 };
  }
  _el() {
    if (this.el) return this.el;
    if (typeof document === "undefined") return null;
    const el = (this.el = document.createElement("div"));
    el.id = "holo"; el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<div class="hf"></div><div class="hb"><div class="hn"></div><div class="ht"></div></div>`;
    el.style.setProperty("--hc", HOLO[this.camp] || HOLO.earth);
    el.style.opacity = "0";
    const hud = document.getElementById("hud");
    if (hud && hud.parentNode) hud.parentNode.insertBefore(el, hud.nextSibling); else document.body.appendChild(el);   // HUD 캔버스 바로 위, 터치 버튼·메뉴 아래
    return el;
  }
  hide() { if (this.el && this.el.style.display !== "none") { this.el.style.display = "none"; this.el.style.opacity = "0"; this._k = 0; } this.rect = null; }
  dispose() { if (this.el) { this.el.remove(); this.el = null; } }
}
