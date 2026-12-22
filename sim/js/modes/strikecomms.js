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
      { s: ["c|오메가는 끝났는데 저놈들은 안 멈췄어.", "o|등대예요. 잔존 부대 규모부터 볼게요."], e: ["c|수송 기록을 건졌어. 뭔가 모으고 있다.", "o|연합사에 올렸어요. 추적 허가 났어요."],
        i: [["o|감청했어요. 부대명은 '재건대'예요.", "c|재건? 뭘 다시 세운다는 거지."], ["o|지휘관 신호는 하나도 없어요.", "c|우두머리 없이 명령만 도는 군대네."]] },
      { s: ["c|놈들 수송로를 흔든다. 어디로 가는지 보자.", "o|연합사 지시예요. 보급 기록부터요."], e: ["o|수송기가 전부 한 방향이에요. 남쪽.", "c|남쪽이면 외곽 협곡이야. 따라간다."],
        i: [["o|호송기 표식이 '제7 수송단'이에요.", "c|부품 나르는 부대구나. 끊어 보자."], ["o|전부 같은 항로, 같은 방향이에요.", "c|보급이 아니야. 어딘가로 모으는 거다."]] },
      { s: ["c|수송로를 따라간다. 길목마다 막을 거야.", "o|연합사가 호송 차단을 승인했어요."], e: ["o|화물 확인했어요. ……거신 관절이에요.", "c|오메가 다리다. 다시 짓는 거야."],
        i: [["o|화물 표지가 지워져 있어요.", "c|숨길 게 있다는 뜻이지."], ["o|호송대장은 제7 수송단 소속이에요.", "o|행선지는 남쪽 집하장이에요."]] },
      { s: ["c|부품이 모이는 집하장이다. 여기서 끊어.", "o|화물 장부 확보가 우선이에요."], e: ["c|장부에 사령부 좌표가 있어. 다음은 거기다.", "o|좌표를 연합사에 넘겼어요."],
        i: [["o|집하장 관리는 '제3 공병단'이에요.", "c|짓는 쪽 부대까지 와 있네."], ["o|장부에 '재건 명령 7호'가 있어요.", "c|누가 내린 명령인데?"], ["o|발신자 칸이 비어 있어요.", "c|사람이 아니란 얘기네."]] },
      { s: ["c|외곽 사령부다. 명령이 어디서 오는지 캔다.", "o|공중 요새가 떠 있어요. 조심하세요."], b: "c|저 요새가 사령부다. 떨어뜨려.", e: ["o|기록 열었어요. 오메가를 다시 짓고 있어요.", "c|에이아가 심어 둔 비상 명령이다."],
        i: [["o|이 사령부 호출명은 '관측 9호'예요.", "c|여기서 전 부대 명령이 나간다."], ["o|사령부에 장교 신호가 없어요.", "c|전부 자동이라고? 누가 시키는데."], ["c|명령 원본이 저 요새에 있어.", "o|방공망이 두꺼워요. 조심하세요."]] },
      { s: ["c|조립장은 지하야. 좁다, 속도 줄여.", "o|지하 도면은 장부에서 건졌어요."], e: ["c|통로는 확보했다. 이 밑에 요새가 있어.", "o|도면에 '오메가 2호기'라고 적혔어요."],
        i: [["o|지하 조립장은 제3 공병단 담당.", "c|짓는 놈들이 숨어 있는 곳이군."], ["o|조립 라인 번호가 '2호기'예요.", "c|오메가 다음이라는 뜻이야?"]] },
      { s: ["c|지하 요새다. 포대부터, 순서대로 깬다.", "o|방호막 발생기가 열쇠예요."], e: ["o|조립 라인 하나 멈췄어요. 본체는 여기 없어요.", "c|본체는 어디로 옮겼지?"],
        i: [["o|공병단 정비병이 투항 신호를 보내요.", "c|받아. 어디서 왔는지 물어봐."], ["o|투항병 진술이에요. 갈 곳이 없대요.", "c|명령만 남은 병사들이구나."], ["o|핵심부 방호막은 '관리자 7호'가 통제.", "c|저걸 꺼야 라인이 선다."]] },
      { s: ["o|본체는 방어선 너머로 옮겨졌어요.", "c|조용히 넘는다. 들키면 길어져."], e: ["c|틈을 찾았다. 본대가 들어올 길이야.", "o|본대가 좌표 받고 출발했어요."],
        i: [["o|투항병 말로는 본체가 경계 안쪽이래요.", "c|그럼 방어선부터 넘어야 해."], ["o|방어선은 '근위 연대'가 맡았어요.", "c|에이아 직속이던 부대네."], ["o|감시 간격이 일정해요. 틈이 있어요.", "c|그 틈으로 들어간다."]] },
      { s: ["c|놈들이 눈치챘어. 이번엔 정면이다.", "o|연합사가 정면 교전을 허가했어요."], e: ["o|적 항모 침묵. 하늘이 비었어요.", "c|다음은 방어선 본체다."],
        i: [["o|근위 연대가 우리 항적을 읽었어요.", "c|들켰으면 밀어붙이는 수밖에."], ["o|노획 장비에 날짜가 안 찍혀 있어요.", "c|오메가가 쓰러진 줄도 모르나."], ["o|항모 '벌집'이 근위 연대 기함이에요.", "c|저걸 잡으면 하늘이 열려."]] },
      { s: ["c|방어선을 무너뜨린다. 뒤는 생각하지 마.", "o|본대가 곧 따라와요. 길만 내요."], e: ["o|방어선 붕괴 확인. ……다들 무사하죠?", "c|무사해. 다음은 요새 포위다."],
        i: [["o|방어선 통제 지능을 '철벽'이라 불러요.", "c|이름값 하는지 보자."], ["o|방어선이 뚫리면 본진이 열려요.", "c|그래서 전부 건 거겠지."], ["o|기함 '폭군'은 조립동 호위함이에요.", "c|마지막 문지기다. 가자."]] },
      { s: ["c|요새 바깥 진지부터 걷어 낸다.", "o|본대가 후방에서 요새를 둘러싸요."], e: ["c|포위 끝. 이제 성문만 남았어.", "o|연합사가 총공세를 승인했어요."],
        i: [["o|요새 안에 조립동이 있대요.", "c|그럼 여기가 본진 문이다."], ["o|외곽 진지에 오메가 부품 창고가 있어요.", "c|태워서 보급을 말린다."], ["o|요새 수비대는 근위 연대 본대예요.", "c|예비까지 다 끌고 나왔네."], ["o|요새 지휘가 관리자 7호와 이어져요.", "c|조립동 열쇠는 그놈이 쥐었군."]] },
      { s: ["c|성문을 연다. 안에서 뭐가 나오든 잡아.", "o|연합사 총공세 시각이 됐어요."], b: "c|성문 앞에 큰 놈이다. 발밑은 피해.", e: ["o|요새 함락. 조립동 위치가 나왔어요.", "c|정비하고 곧바로 본진이다."],
        i: [["o|성문 포대는 관리자 7호 직할이에요.", "c|문지기부터 치운다."], ["o|요새 방호막이 조립동 전력을 써요.", "c|그럼 전력부터 끊자."], ["o|전력이 줄수록 조립이 늦어져요.", "c|오메가가 서기 전에 끝낸다."], ["o|성문 뒤에 '골리앗 Mk.II'가 있어요.", "c|2호기 시험작이겠지. 끝내자."]] },
      { s: ["o|여기부터 심장부예요. 반응이 너무 많아요.", "c|많으면 많은 대로. 뚫는다."], e: ["c|길이 열렸어. 조립동까지 두 걸음.", "o|본대가 뒤따라요. 길 닦았어요."],
        i: [["o|심장부 입구에 근위 연대가 모였어요.", "c|전부 이 안을 지키려는 거야."], ["o|조립동 격납고에서 열이 올라요.", "c|2호기가 완성돼 가는 거다."], ["o|노획 장부예요. 완공이 사흘 뒤래요.", "c|사흘은 없어. 오늘 끝낸다."], ["o|마지막 문 앞에 공중 요새가 떴어요.", "c|저 '심판'만 넘으면 돼."]] },
      { s: ["c|본진이다. 조립동 지붕이 보여.", "o|연합사 최종 명령이에요. 조립동 파괴."], e: ["o|동력 반응 급상승! 오메가가 깨어나요!", "c|전 편대, 최종 목표로 이동."],
        i: [["o|조립동 바닥에 1호기 잔해가 깔렸어요.", "c|그걸 뼈대로 쓰는 거다."], ["o|달에서 긁어 온 부품이 들어와요.", "c|잔해까지 모았구나."], ["o|조립 감독이 관리자 7호 본체예요.", "c|끝까지 안 멈추는 놈이군."], ["o|동력로가 예열에 들어갔어요.", "c|깨어나기 전에 뚫는다."]] },
      { s: ["c|저게 일어서기 전에 끝낸다.", "o|전 편대 신호 잡았어요. 끝까지 볼게요."], b: "c|일어섰다. 팔부터 끊어, 달에서처럼!", e: ["c|두 번째 오메가도 끝. 돌아가자, 다 같이.", "o|재건 명령 소멸. 놈들 신호도 꺼졌어요."],
        i: [["o|2호기는 1호기 조각으로 지었어요.", "c|그래도 달에서처럼 눕힌다."], ["o|재건 명령 마지막 줄을 읽었어요.", "o|'세우고, 지켜라'. 그게 전부예요."], ["c|명령만 남은 군대였어.", "c|그래서 멈출 줄을 몰랐던 거야."], ["o|조립동 방호막이 마지막이에요.", "c|부수고 들어간다."]] },
    ],
    pool: {
      enter: {
        infil: ["o|레이더 그물 보여요. 낮게 붙으세요.", "o|탐지권이에요. 높이 조심하세요."],
        fight: ["c|교전 시작. 붙어서 하나씩 끊어.", "c|왔다. 편대 흩어지지 마."],
        seize: ["o|적이 몰려와요. 자리 지켜 주세요.", "c|여기서 버틴다. 물러서지 마."],
        dev: ["o|표적 표시했어요. 빛나는 쪽이에요.", "o|장치 위치 보냈어요. 그쪽부터요."],
        final: ["c|여기가 마지막이다. 전부 쏟아부어."],
        siege: ["c|포대부터. 순서 틀리면 못 뚫어."],
      },
      order: {
        infil: ["c|다음은 침투다. 목표는 {n}.", "c|조용히 간다. 목표는 {n}."],
        fight: ["c|적 주력은 {n}. 가서 치운다.", "c|잘했어. 다음 교전은 {n}."],
        seize: ["c|지킬 곳은 {n}. 놈들이 되찾으러 와."],
        dev: ["c|{n} 쪽 장치를 처리한다. 이동."],
        last: ["c|남은 건 본진뿐이다. 정비하고 와."],
      },
      // 구역 사이 장벽(strikemissions.js 게이트): 장벽이 보일 때 · 풀렸을 때 · 구역 이벤트 (28자 이하)
      gate: {
        vent: ["o|철책에 출입구가 하나 있어요.", "c|정면은 막혔어. 옆 출입구로 붙는다."],
        shield: ["o|레이저망이에요. 발진기를 꺼야 해요.", "c|발진기부터 친다. 포대 조심해."],
        hack: ["o|봉쇄 셔터예요. 제어함을 부숴요.", "c|제어함을 쏴서 연다. 포탑 조심."],
        battery: ["o|방공 포대선이에요. 포대부터요.", "c|포대가 길을 막았네. 하나씩 끈다."],
        last: ["c|요새 방호막이다. 발전기가 핵심.", "o|전부 끄면 성문이 열려요."],
      },
      open: ["o|장벽 해제 확인! 지나가세요.", "c|열렸다. 지금 들어간다.", "o|길이 열렸어요. 서두르세요."],
      evt: {
        drop: ["o|수송기 접근! 증원이 떨어져요.", "c|낙하 지점 비워. 내려오면 친다."],
        barrage: ["o|포격 지대예요! 바닥 표시 보세요.", "c|표시 밖으로. 포탄 떨어진다."],
        trap: ["c|포탑이 깨어났어! 숨어 있었네.", "o|함정 포탑이에요. 조심하세요."],
        rescue: ["o|아군 신호예요! 구조 기다려요.", "c|아군이다. 구속 장치를 쏴서 풀어."],
      },
      alarm: ["o|들켰어요! 증원 옵니다!", "o|경보 울려요. 서두르세요!"],
      ambush: ["o|길목에 매복! 앞쪽이에요!", "c|매복이다. 흩어지지 마."],
      mid: ["o|중형 반응이에요. 먼저 잡으세요."],
      boss: ["o|보스급 반응! 패턴부터 보세요.", "c|큰 놈 나왔다. 서두르지 마."],
      gim: ["o|와, 한 번에 쓸었어요!", "c|좋아, 지형을 쓸 줄 아네."],
      life: ["c|괜찮아? 다시 올라와. 기다린다.", "o|신호 다시 잡혔어요. 천천히요."],
      low: ["c|목숨 얼마 안 남았어. 아껴."],
    },
    hard: {
      m1: "c|놈들이 다시 모였어. 이번엔 더 단단해.",
      s: { A: ["c|외곽을 또 먹혔다. 되찾는다.", "o|지난번보다 반응이 짙어요."], B: ["c|지하에 또 뭘 숨겼어. 내려간다."], C: ["o|방어선을 새로 쳤어요. 더 두꺼워요."], D: ["c|심장부다. 남은 부품을 다 모아 놨어."] },
      e: { A: ["o|외곽 확보. 저번보다 오래 걸렸네요."], B: ["c|지하 정리 끝. 숨 돌릴 틈 없다."], C: ["c|뚫었다. 두 번은 안 속아."], D: ["o|거의 다 왔어요. 조금만 더요."] },
      x: { A: ["o|노획 명령서가 달라졌어요. 8호예요.", "c|이번엔 부품 대신 병력을 모으네."], B: ["o|지하 조립대가 갱도를 새로 팠어요.", "c|땅속에서 병력까지 키우는 거야."], C: ["o|방어선에 근위 연대가 둘이에요.", "c|예비를 다 풀었다는 소리지."], D: ["o|부품 창고가 가득 찼어요.", "c|한 번에 2호기를 세울 셈이야."] },
      s15: "c|남은 부품으로 또 세웠어. 다시 눕힌다.", e15: "c|됐다. 이번엔 부품까지 싹 치웠어.", s30: "c|달에 한 대가 더 서 있었어. 마저 끝낸다.", e30: "o|시험장 완전 침묵. 정말 해냈어요.",
    },
    hell: {
      m1: "o|남은 부대가 전부 깨어났어요. 전부요.",
      s: { A: ["c|놈들도 마지막이다. 전부 건다는 뜻이야."], B: ["o|지하 반응이 지도 밖까지 이어져요."], C: ["c|여긴 지옥문이다. 그래도 간다."], D: ["o|심장부예요. 화면이 온통 빨개요."] },
      e: { A: ["c|하나 넘었다. 아직 멀어."], B: ["o|지하 확보. ……손이 떨려요."], C: ["c|버텼다. 다들 대단해."], D: ["c|한 걸음 남았다. 살아서 가자."] },
      x: { A: ["o|놈들 전 병력 신호가 켜졌어요.", "c|재건 명령 마지막 줄이야. 다 건다."], B: ["o|갱도가 지도 밖까지 이어져요.", "c|예비 조립대가 숨어 있었군."], C: ["o|근위 연대가 마지막 예비를 깼어요.", "c|뒤는 없어. 서로 마찬가지야."], D: ["o|쓰지 않던 부품까지 나와요.", "c|버려 둔 걸 다 긁어모았어."] },
      s15: "c|진짜 마지막이다. 다 같이 돌아간다.", e15: "o|전 반응 소멸. ……이제 정말 끝났어요.", s30: "c|설계도까지 태운다. 다시는 못 만들게.", e30: "c|달이 조용하군. 다들 고생했다.",
    },
  },
  machine: {
    m: [
      { s: ["c|본토 공창이 아직 돌아갑니다. 멈추러 갑니다.", "o|전초기지 신호 잡았어요. 경비가 살아 있어요."], e: ["c|전초기지 확보. 여기를 거점으로 씁니다.", "o|공창 위치를 정보부에 보냈어요."],
        i: [["o|공창 신호예요. 하루에 병기 수십 대.", "c|주인이 없는데도 찍어 냅니다."], ["o|경비는 '제2 순찰대'라고 해요.", "c|공창을 지키라는 명령만 남았습니다."]] },
      { s: ["c|발사기지입니다. 출항 전에 발을 묶습니다.", "o|정보부 승인 났어요. 출항 전에 묶어요."], e: ["o|발사 일정 지웠어요. 한동안 못 떠요.", "c|시간을 벌었습니다. 코어를 찾습니다."],
        i: [["o|발사 일정표가 매일 똑같아요.", "c|사람 없이 반복되는 계획입니다."], ["o|발사대 관제는 '하늘문'이라는 지능.", "c|출항 승인을 저것이 냅니다."]] },
      { s: ["o|정지 명령엔 인증 코어가 필요해요.", "c|코어는 저장고에 있습니다. 길부터 엽니다."], e: ["c|저장고 경비 배치도를 얻었습니다.", "o|근위대는 공창 명령을 받더라고요."],
        i: [["o|인증 코어는 원래 근위대가 지켰어요.", "c|지금도 근위대가 지킬 겁니다."], ["o|경비가 순찰표대로 움직여요.", "c|표를 읽으면 틈이 나옵니다."]] },
      { s: ["c|보급 거점입니다. 끊으면 저장고 경비가 줍니다.", "o|정보부가 보급선 지도를 줬어요."], e: ["o|보급선 끊겼어요. 저장고 쪽이 조용해져요.", "c|경비가 줄었습니다. 서두르죠."],
        i: [["o|보급은 '순환선'으로 흘러요.", "c|공창과 근위대를 잇는 선입니다."], ["o|보급 장부예요. 근위대 인원이 줄었어요.", "c|돌릴 예비가 없다는 뜻입니다."], ["o|저장고 쪽 호출이 부쩍 늘었어요.", "c|보급을 필사적으로 지키는군요."]] },
      { s: ["c|공창 외곽 사령부입니다. 지휘를 끊습니다.", "o|공창 전체가 여기서 지휘돼요."], b: "c|지휘함입니다. 저것만 떨어뜨리면 됩니다.", e: ["o|지휘 신호 꺼졌어요! 공창 문이 열려요.", "c|감독관은 더 안쪽에 있습니다."],
        i: [["o|사령부 호출명은 '감독관'이에요.", "c|공창 전체를 굴리는 지능입니다."], ["o|감독관은 에이아의 보조 연산이래요.", "c|주인이 사라져도 계속 계산했군요."], ["c|지휘함을 떨어뜨리면 문이 열립니다.", "o|감독관 신호가 저기 몰려 있어요."]] },
      { s: ["c|지하 통로로 저장고에 접근합니다. 좁습니다.", "o|지하 통로는 정보부 비공개 자료예요."], e: ["o|통로 지도 다 땄어요. 금고 바로 아래예요.", "c|금고 경비를 먼저 정리합니다."],
        i: [["o|옛 제국 지하 통로예요. 지도에 없어요.", "c|에이아의 비밀 보급로였습니다."], ["o|통로 끝 금고에 코어가 있어요.", "c|금고 문은 근위대가 엽니다."]] },
      { s: ["c|코어 저장고입니다. 금고를 엽니다.", "o|금고 방호막부터 꺼요."], e: ["o|인증 코어 회수! ……따뜻해요, 이거.", "c|이제 정지 명령을 넣을 수 있습니다."],
        i: [["o|금고 방호막은 '봉인 지능' 담당이에요.", "c|발생기부터 꺼야 열립니다."], ["o|봉인 지능이 근위대를 부르고 있어요.", "c|증원 전에 끝내야 합니다."], ["o|보관함이 열려요. 신호가 따뜻해요.", "c|코어가 살아 있다는 뜻입니다."]] },
      { s: ["c|코어를 들고 수도 경계를 넘습니다. 조용히.", "o|코어 신호는 제가 최소로 줄일게요."], e: ["c|경계 통과. 손실 없음. 좋습니다.", "o|연산실까지 길이 이어져요."],
        i: [["o|코어가 켜졌어요. 근위대가 알지도요.", "c|신호를 최소로 낮춥니다."], ["o|경계는 근위대 '문지기'가 돌아요.", "c|들키면 추격이 붙습니다."], ["o|순찰 주기가 보여요. 틈은 짧아요.", "c|그 틈에 통과합니다."]] },
      { s: ["o|들켰어요! 추격대가 붙었어요!", "c|떨쳐 냅니다. 교전 허가."], e: ["c|추격대 소멸. 계획대로 갑니다.", "o|감독관이 우릴 정식 적으로 올렸어요."],
        i: [["o|추격대는 근위대 제2 중대예요.", "c|코어를 되찾는 게 임무겠죠."], ["o|저들 기록에 코어가 '반역자 소지품'래요.", "c|감독관이 그렇게 분류했습니다."], ["o|추격 항모가 마지막이에요.", "c|저것만 떨어뜨리면 따돌립니다."]] },
      { s: ["c|공창 방어선입니다. 생산 라인이 뒤에 있습니다.", "o|정보부 판단이에요. 라인을 끊어야 해요."], e: ["o|라인 절반이 멈췄어요. 나머진 수도 쪽이에요.", "c|나머지는 연산실에서 끕니다."],
        i: [["o|방어선 뒤 라인이 아직 돌아요.", "c|지금도 병기가 나오고 있습니다."], ["o|출고대에 병기가 가득해요.", "c|출고 전에 라인을 끊습니다."], ["o|기함 '폭군'은 공창 전용 호위함이에요.", "c|라인 지키는 마지막 문지기입니다."]] },
      { s: ["c|수도 관문 요새입니다. 바깥부터 걷습니다.", "o|연산실로 가려면 이 관문이 유일해요."], e: ["c|외곽 정리 완료. 성문 공략으로 넘어갑니다.", "o|근위대장이 직접 내려온대요."],
        i: [["o|수도 관문은 '성문 12호'라고 해요.", "c|연산실은 그 너머입니다."], ["o|외곽 진지에 근위대 예비대가 있어요.", "c|예비를 먼저 끌어냅니다."], ["c|감독관 지시가 관문으로 몰립니다.", "o|여기서 막을 생각이네요."], ["o|관문 요새 안에 근위대장 신호가 있어요.", "c|이 작전에서 가장 위험한 상대입니다."]] },
      { s: ["c|관문을 엽니다. 여기만 넘으면 수도입니다.", "o|정보부가 관문 총공격을 승인했어요."], b: "o|문지기예요! 엄청 커요……!", e: ["o|관문 열렸어요. 연산실 신호 보여요!", "c|감독관의 중심입니다. 마지막입니다."],
        i: [["o|근위대장 이름은 '문지기'예요.", "c|에이아가 직접 붙인 호칭입니다."], ["o|문지기는 명령 말곤 아무 말 안 해요.", "c|협상할 방법이 없다는 뜻입니다."], ["o|성문 방호막이 연산실 전력을 써요.", "c|전력원을 끊으면 약해집니다."], ["c|문지기가 나옵니다. 정면입니다.", "o|여기만 무너지면 수도까지 열려요."]] },
      { s: ["o|연산실로 가는 길이에요. 근위대가 깔렸어요.", "c|예상 범위입니다. 진입하세요."], e: ["c|진입로 확보. 근위대가 뭔가 깨우고 있습니다.", "o|뭐가 깨는지 곧 알게 될 거예요."],
        i: [["o|연산실 앞 복도에 근위대 본진이에요.", "c|전부 연산실 하나를 지킵니다."], ["o|노획 일지예요. 주인이 사라진 날짜요.", "c|그날부터 같은 명령만 돌았군요."], ["o|일지 끝줄이 '생산 지속' 하나예요.", "c|감독관의 유일한 목적입니다."], ["c|근위대가 뭔가 깨우는 소리입니다.", "o|공창 본동에서 열이 올라요."]] },
      { s: ["c|거신 공창 본동입니다. 근위대 본진입니다.", "o|저 안에서 거신이 출고돼요."], e: ["o|공창 정지! ……잠깐, 수도에서 큰 게 일어나요.", "c|감독관의 마지막 수입니다."],
        i: [["o|본동은 거신을 찍는 공장이에요.", "c|오메가 같은 병기를 만든 곳입니다."], ["o|출고대에 거신 세 대가 서 있어요.", "c|출고되면 연합 도시가 위험합니다."], ["o|근위대가 거신에 올라타고 있어요.", "c|마지막 방어선이 움직입니다."], ["c|본동을 멈추면 연산실이 드러납니다.", "o|그럼 바로 정지 명령이에요."]] },
      { s: ["c|근위대의 마지막 병기입니다. 연산실 앞입니다.", "o|코어는 제가 들고 있어요. 길만 열어 주세요."], b: "c|저것만 넘으면 끝입니다. 손실 계산은 안 했습니다.", e: ["o|정지 명령 넣었어요. ……공창이 전부 멈췄어요.", "c|기록 종료. 작전은 성공입니다."],
        i: [["o|연산실 문 앞이에요. 코어 준비해요.", "c|코어를 꽂는 순간이 가장 위험합니다."], ["o|감독관이 근위대 병기를 합쳤어요.", "c|한 몸으로 막겠다는 겁니다."], ["c|감독관은 악의가 없었습니다.", "c|멈추라는 말을 못 들었을 뿐입니다."], ["o|연산실 문이 반쯤 열려 있어요.", "c|넘으면 곧바로 갑니다."]] },
    ],
    pool: {
      enter: {
        infil: ["o|탐지망 켜져 있어요. 낮게요, 낮게.", "o|감시 구역이에요. 빛은 피하세요."],
        fight: ["c|교전 개시. 하나씩 줄이세요.", "c|적 편대 확인. 계획대로 갑니다."],
        seize: ["o|반격 와요! 여기서 버텨야 해요.", "c|거점 유지가 목표입니다. 버티세요."],
        dev: ["o|표적 띄웠어요. 빛나는 거요.", "o|장치 좌표 보냈어요. 확인해 주세요."],
        final: ["c|최종 목표입니다. 아끼지 마세요."],
        siege: ["c|포대, 발생기, 핵심 순입니다."],
      },
      order: {
        infil: ["c|다음은 침투입니다. 목표는 {n}.", "c|들키지 않는 편이 쌉니다. 목표는 {n}."],
        fight: ["c|적 주력은 {n}. 정리하세요.", "c|좋습니다. 다음 교전은 {n}."],
        seize: ["c|지킬 곳은 {n}. 반격이 옵니다."],
        dev: ["c|{n} 쪽 장치를 처리합니다."],
        last: ["c|남은 건 본진입니다. 정비하고 오세요."],
      },
      gate: {
        vent: ["o|성채 외벽에 정비 출입구가 있어요.", "c|정면은 보호막입니다. 출입구로 갑니다."],
        shield: ["c|성채 보호막입니다. 발전기를 끕니다.", "o|발전기 위치 표시했어요. 포대 주의요."],
        hack: ["o|방벽 제어소예요. 단말을 부숴요.", "c|단말을 파괴하십시오. 포탑이 지킵니다."],
        battery: ["c|방어 포대선입니다. 포대부터 제압합니다.", "o|포대 좌표 보냈어요. 하나씩요."],
        last: ["c|중심부 보호막입니다. 전부 끕니다.", "o|코어 발전기 표시했어요."],
      },
      open: ["c|방벽 해제. 안쪽으로 진입합니다.", "o|방벽이 내려갔어요. 지금이에요."],
      evt: {
        drop: ["o|강하 포드 감지! 증원이 내려와요.", "c|낙하 지점을 피해 배치하십시오."],
        barrage: ["o|포격 구역이에요! 바닥 보세요.", "c|표시 바깥으로 이동합니다."],
        trap: ["c|함정 포탑입니다. 숨겨 뒀군요.", "o|포탑이 기동했어요!"],
        rescue: ["o|포로 신호예요! 구속 장치 안에요.", "c|구속 장치를 쏴서 푸십시오."],
      },
      alarm: ["o|앗, 들켰어요! 증원 신호예요!", "c|경보입니다. 속도를 올리세요."],
      ambush: ["o|앞에 매복이에요! 숨어 있었어요!", "c|매복입니다. 예상보다 이릅니다."],
      mid: ["o|중형 반응 하나요. 먼저 잡아요!"],
      boss: ["o|출력이 엄청 커요! 조심하세요!", "c|대형 표적입니다. 패턴을 보세요."],
      gim: ["c|지형 활용. 효율적입니다.", "o|우와, 한꺼번에 날아갔어요!"],
      life: ["c|재출격하세요. 아직 계산 안입니다.", "o|괜찮아요? 신호 다시 잡았어요!"],
      low: ["c|남은 목숨이 적습니다. 신중하게."],
    },
    hard: {
      m1: "c|예비 공창이 깨어났습니다. 다시 갑니다.",
      s: { A: ["c|예비 라인은 경비가 두껍습니다.", "o|신호가 지난번의 배예요……"], B: ["c|지하 예비 금고입니다. 구조는 같습니다."], C: ["o|근위대 예비 병력이 경계에 깔렸어요."], D: ["c|예비 연산실입니다. 여기도 꺼야 합니다."] },
      e: { A: ["o|외곽 정리됐어요. 휴, 살았다."], B: ["c|금고 확보. 예측보다 손실이 적습니다."], C: ["c|경계 돌파. 기록해 두겠습니다."], D: ["o|거의 다 왔어요. 코어 준비할게요."] },
      x: { A: ["o|예비 공창 호출명이 새로 떠요.", "c|감독관이 예비 라인을 깨웠습니다."], B: ["o|예비 금고에 코어 사본이 있어요.", "c|뺏기면 정지 명령이 막힙니다."], C: ["o|근위대 예비대가 경계에 깔렸어요.", "c|본대보다 늦게 만든 신형입니다."], D: ["o|예비 연산실이 따로 돌아가요.", "c|두 곳을 다 꺼야 끝입니다."] },
      s15: "c|예비 병기입니다. 지난번보다 완성형입니다.", e15: "o|예비 라인도 정지! 이번엔 진짜죠?", s30: "c|감독관의 예비 원본입니다. 이것도 끕니다.", e30: "o|예비 원본 정지! 이제 숨을 곳도 없어요.",
    },
    hell: {
      m1: "c|봉인 구역이 열렸습니다. 최악의 경우입니다.",
      s: { A: ["o|여긴 지도에도 없던 공창이에요."], B: ["c|봉인 금고입니다. 근위대 정예가 지킵니다."], C: ["c|여기부터는 자료가 없습니다. 눈으로 보세요."], D: ["o|원본 설계 라인이에요. 끄면 다시는 못 지어요."] },
      e: { A: ["c|첫 구역 확보. 손실 예측은 접겠습니다."], B: ["o|열렸어요……! 다리에 힘이 풀려요."], C: ["c|돌파. ……대단합니다, 정말로."], D: ["c|마지막 문 앞입니다. 숨을 고르세요."] },
      x: { A: ["o|지도에 없던 라인이 열렸어요.", "c|감독관이 봉인을 스스로 풀었습니다."], B: ["o|봉인 금고 호출명이 에이아 직속이에요.", "c|옛 주인의 마지막 지시입니다."], C: ["o|정예 근위대는 투항도 안 받아요.", "c|그런 명령은 처음부터 없었습니다."], D: ["o|원본 설계 라인이 아직 따뜻해요.", "c|끄면 다시는 못 짓습니다."] },
      s15: "c|원형기입니다. 이것이 마지막 한 대입니다.", e15: "o|설계 원본 삭제 완료. ……끝났어요, 전부.", s30: "c|원본의 원본입니다. 기록째 지웁니다.", e30: "c|기록 삭제 완료. 제국은 이제 자유입니다.",
    },
  },
  ail: {
    m: [
      { s: ["c|노래가 닿지 않는 곳이 아직 남았소.", "o|공명탑 싣고 왔어! 자리만 비워 줘!"], e: ["o|첫 공명탑 세웠어! 소리 잘 나간다!", "c|어미별 네 끝에 모두 남았소."],
        i: [["o|공명탑 켜면 노래가 둥지까지 가!", "c|노래가 닿으면 굳은 것이 풀리오."], ["c|저들은 '빈 합창'이라 하오.", "c|박자를 잃은 노래들의 무리요."]] },
      { s: ["c|포자 숲이오. 둥지가 뿌리 사이에 숨었소.", "o|숲 탑은 뿌리 위에 세울 거야!"], e: ["c|숲이 다시 흥얼거리오. 고맙소.", "o|탑 둘째야! 노래가 이어진다."],
        i: [["o|숲 둥지는 굳은 노래가 뭉친 거야.", "c|막힌 노래는 단단히 굳소."], ["c|무리는 빈자리를 향해 모이오.", "o|빈 데를 채우고 싶은 걸까?"]] },
      { s: ["c|빛 바다요. 물 위 둥지부터 비우시오.", "o|탑 두 번째 자리는 물 위야!"], e: ["o|탑 두 개가 서로 화음 잡았어. 신기하다!", "c|화음이 닿는 곳은 무리가 물러나오."],
        i: [["c|빛 바다 둥지는 물 위에 떴소.", "c|예전엔 합창 도시였소."], ["o|이 근처 소리가 다 끊겨 있어!", "c|여제의 합창이 갈라진 자리요."]] },
      { s: ["c|폭풍 무덤이오. 번개 속에 무리가 모이오.", "o|번개 타고 탑 부품 가져왔어!"], e: ["c|무리가 한곳을 보고 있었소. 어미별 섬이오.", "o|섬 한가운데가 마지막 탑 자리네!"],
        i: [["c|폭풍 무덤은 여제 함대의 무덤이오.", "o|죽은 배에서도 노래가 나와?"], ["c|무리가 부서진 함대에 둥지를 쳤소.", "o|그래서 번개 속에 모이는구나."], ["c|무리가 한곳을 보고 있소.", "c|어미별 섬이오. 가장 오래된 것이 있소."]] },
      { s: ["c|섬 바깥 둥지요. 무리를 이끄는 놈이 있소.", "o|섬 바깥에도 탑을 세울 거야!"], b: "c|저것이 무리를 이끄오. 먼저 재우시오.", e: ["o|우두머리 떨어졌다! 탑 세울게, 엄호해 줘!", "c|바깥이 잠들었소. 이제 뿌리요."],
        i: [["c|섬 바깥 둥지에는 우두머리가 있소.", "c|이름 없는 가장 큰 울음이오."], ["o|우두머리는 노래를 먹고 커졌대!", "c|굳은 노래를 풀어 주어야 하오."], ["o|저 위 둥지가 제일 시끄러워.", "c|우두머리가 저기 있소. 재웁시다."]] },
      { s: ["c|뿌리 공동으로 내려가오. 길이 좁소.", "o|아래서는 탑 소리가 약해, 조심!"], e: ["c|뿌리 아래에 굳은 노래가 쌓여 있었소.", "o|이걸 다 풀면 숲이 노래하겠다!"],
        i: [["c|뿌리 아래 공동에 옛 노래가 쌓였소.", "c|여제가 거두어 묻은 것들이오."], ["o|여기 노래 다 굳어서 돌 같아!", "c|풀어 주면 위로 올라가오."]] },
      { s: ["c|가라앉은 합창당이오. 둥지 벽을 허무시오.", "o|합창당에도 탑을 세워야 해!"], e: ["o|합창당에 탑 세웠어. 물속까지 울린다!", "c|합창당이 다시 노래하겠구려."],
        i: [["c|가라앉은 합창당이오. 옛 노래 도시요.", "o|물속에서도 빛이 나!"], ["o|합창당 지붕이 둥지가 됐어.", "c|노래하던 자리가 울음 자리가 됐소."], ["c|벽 안쪽에서 큰 울음이 올라오오.", "o|저 벽만 허물면 탑 세울 수 있어!"]] },
      { s: ["c|사막 깊은 곳이오. 깨우지 말고 지나가시오.", "o|탑 소리 안 닿는 데라 조심해!"], e: ["c|조용히 넘었소. 그대, 우리처럼 나는구려.", "o|사막 쪽 소리가 편안해졌어!"],
        i: [["c|모래 밑에서 조용히 우는 것들이오.", "c|깨우면 둥지째 일어나오."], ["o|빨간 눈이 모래 위로 올라와!", "c|눈을 피해 낮게 가시오."], ["c|이 사막 끝에 탑이 서 있소.", "o|들키면 탑까지 따라올 거야!"]] },
      { s: ["c|무리가 우리 탑을 노리오. 막아 주시오.", "o|내가 탑 곁에서 수리할게!"], e: ["o|탑 무사해! 긁힌 데는 내가 고칠게.", "c|오늘은 우리 노래가 이겼소."],
        i: [["o|무리가 탑 소리에 끌려오는 거야.", "c|노래를 되찾고 싶은 것이오."], ["c|해치려는 게 아니오.", "c|거두는 것이 버릇이 되었소."], ["o|탑에 가까이 못 오게 막아!", "c|닿으면 소리가 꺼지오."]] },
      { s: ["c|숲의 둥지 벽이오. 무너뜨려야 길이 나오.", "o|벽 뚫리면 탑 이을 수 있어!"], e: ["c|길이 났소. 섬까지 노래가 이어지오.", "o|벽이 무너지며 노래가 터져 나왔어!"],
        i: [["c|무리가 숲길에 벽을 쌓았소.", "c|굳은 노래로 쌓은 벽이오."], ["o|벽 속에서 소리가 들려!", "c|풀리지 못한 노래요. 허물어 주시오."], ["c|벽을 허물면 섬까지 길이 이어지오.", "o|그럼 다 같이 갈 수 있어!"]] },
      { s: ["c|큰 둥지를 에워싸오. 바깥 가지부터 치시오.", "o|탑 셋이 이미 화음 잡았어!"], e: ["o|탑 네 개 연결! 이제 섬만 남았어.", "c|섬의 문이 가장 단단하오."],
        i: [["c|큰 둥지는 섬으로 가는 문이오.", "o|문 지키는 애가 있겠네."], ["o|가지마다 굳은 노래가 매달렸어.", "c|하나씩 풀면 가지가 마르오."], ["c|둥지가 우리 탑에 반응하오.", "o|탑 소리가 닿아서 그래!"], ["c|안쪽 무리가 가장 오래 울었소.", "c|그만큼 많이 굳었소. 조심하시오."]] },
      { s: ["c|둥지의 문이오. 열면 안쪽이 깨어날 것이오.", "o|문 열리면 섬 탑도 켜질 거야!"], b: "c|문지기가 깨었소. 발밑을 조심하시오.", e: ["c|문이 열렸소. 안에서 누가 울고 있소.", "o|안쪽 소리가 확 선명해졌어!"],
        i: [["c|문은 여제 이전에 지은 것이오.", "c|가장 오래된 것을 가두려 했소."], ["o|왜 가뒀는데?", "c|그 노래가 합창과 맞지 않았소."], ["c|바깥 가시를 꺾어야 문이 흔들리오.", "o|가시가 다 꺾이면 문지기가 깰 거야!"], ["o|문 너머 소리가 달라졌어.", "c|가장 오래된 것이 듣고 있소."]] },
      { s: ["c|둥지 한가운데로 가오. 무리가 가장 짙소.", "o|마지막 탑은 내가 들고 따라갈게!"], e: ["c|저 울음…… 가장 오래된 것이오.", "o|울음이 점점 가까워져."],
        i: [["c|무리가 한 울음에 이끌려 모이오.", "o|그 울음이 가장 오래된 것이구나."], ["o|길목마다 굳은 노래가 쌓였어.", "c|저들이 가져다 놓은 것이오."], ["c|지키려는 게 아니오.", "c|곁에 있고 싶은 것이오."], ["o|마지막 탑 자리 보인다!", "c|거기까지 길을 열어 주시오."]] },
      { s: ["c|둥지의 심장 앞이오. 물러서지 마시오.", "o|탑 소리가 거의 다 왔어. 힘내!"], e: ["o|뭔가 일어난다! 탑이 막 떨려!", "o|탑 소리 한 곡 분량 남았어."],
        i: [["c|심장 둘레에 무리가 겹겹이오.", "c|모두 한곳을 보고 있소."], ["o|탑 소리가 여기까지 거의 와!", "c|닿으면 무리가 조용해지오."], ["c|가장 오래된 것은 아직 자고 있소.", "c|그대 발소리에 깰 것이오."], ["o|탑이 먼저 알아챘어. 떨려!", "c|곧 깨어나오. 채비하시오."]] },
      { s: ["c|가장 오래된 것이 깨어났소. 재워 주시오.", "o|쓰러뜨리면 바로 틀게. 마지막 노래!"], b: "c|미워 마시오. 무서워서 우는 것이오.", e: ["c|조용해졌소. 이제 다 같이 부르겠구려.", "o|이제 어미별이 스스로 부르네."],
        i: [["c|가장 오래된 것은 어미별의 첫 노래요.", "c|여제도 지우지 못했소."], ["o|그럼 왜 이렇게 아프게 울어?", "c|들어 주는 이 없이 너무 오래 불렀소."], ["c|그대 편대가 처음 듣는 이가 되시오.", "o|틀 노래 준비해 놨어!"], ["o|탑 네 개 다 켜졌어. 딱 한 곡!", "c|재우는 게 아니오. 이어 주는 것이오."]] },
    ],
    pool: {
      enter: {
        infil: ["c|붉은 눈을 피하시오. 낮게 나시오.", "o|저 빨간 빛 닿으면 들켜! 낮게!"],
        fight: ["c|무리가 깨었소. 하나씩 재우시오.", "o|떼로 온다! 하나씩 떼어 내!"],
        seize: ["o|몰려온다! 탑 자리 지켜 줘!", "c|이 자리를 내주면 안 되오."],
        dev: ["o|빛나는 거 보이지? 그거야!", "c|굳은 것이 빛나오. 그것을 깨시오."],
        final: ["c|여기가 끝이오. 숨을 고르시오."],
        siege: ["c|바깥 가시부터 꺾으시오. 차례대로."],
      },
      order: {
        infil: ["c|다음은 조용히 가오. 목표는 {n}.", "c|깨우지 마시오. 목표는 {n}."],
        fight: ["c|무리가 모인 곳은 {n}. 가 주시오.", "c|잘 재웠소. 다음 무리는 {n}."],
        seize: ["c|지킬 곳은 {n}. 무리가 몰려오오."],
        dev: ["c|{n} 쪽에 굳은 것이 있소. 깨 주시오."],
        last: ["c|이제 둥지 한가운데요. 채비하시오."],
      },
      gate: {
        vent: ["o|장막에 틈이 있어! 좁은 균열이야.", "c|정면은 장막이오. 틈으로 들어가겠소."],
        shield: ["c|장막이 둥지를 감쌌소. 결절을 끊으시오.", "o|결절이 빛나는 곳이야! 저기!"],
        hack: ["o|공명 핵이야! 저걸 깨뜨리자.", "c|핵을 부수시오. 놈들이 지키오."],
        battery: ["c|가시 둥지가 길을 막았소. 쓸어내시오.", "o|둥지 위치 알려 줄게! 하나씩!"],
        last: ["c|어미 장막이오. 근원 결절을 끊으시오.", "o|결절이 넷이야! 다 끊자!"],
      },
      open: ["c|장막이 걷혔소. 들어가시오.", "o|열렸다! 얼른 지나가자!"],
      evt: {
        drop: ["o|위에서 뭔가 떨어져! 포자 무리야!", "c|낙하지를 피하시오."],
        barrage: ["c|독포자 구름이오. 바닥 빛을 보시오.", "o|빛 밖으로 나가!"],
        trap: ["o|숨어 있던 둥지가 깼어!", "c|함정이었소. 조심하시오."],
        rescue: ["o|갇힌 아군 노래가 들려! 가 보자!", "c|구속 장치를 깨서 풀어 주시오."],
      },
      alarm: ["o|들켰다! 떼로 온다, 조심해!", "c|무리가 울음을 들었소. 서두르시오."],
      ambush: ["c|길에 숨은 무리요! 앞을 보시오!", "o|앞에 뭐 숨어 있었어! 조심!"],
      mid: ["o|좀 큰 놈 섞였어! 그놈 먼저!"],
      boss: ["c|큰 것이 오오. 박자를 읽으시오.", "o|엄청 큰 거 온다! 정신 차려!"],
      gim: ["o|우와, 한 방에 다 쓸었다!", "c|땅을 쓸 줄 아는구려. 훌륭하오."],
      life: ["c|다시 날아오르시오. 기다리겠소.", "o|기체는 내가 고쳐! 다시 가!"],
      low: ["c|남은 날개가 적소. 아끼시오."],
    },
    hard: {
      m1: "c|깊은 둥지가 다시 우오. 더 크게.",
      s: { A: ["o|탑이 몇 개 꺼졌어! 다시 세우러 가자!"], B: ["c|뿌리 더 아래요. 울음이 깊소."], C: ["c|무리가 벽을 다시 쌓았소. 더 높게."], D: ["c|한가운데요. 울음이 지난번보다 사납소."] },
      e: { A: ["o|탑 다시 켰어! 이번엔 두 배로 튼튼하게!"], B: ["c|아래가 조용해졌소. 수고했소."], C: ["o|벽 뚫었다! 탑 소리 다시 이어져!"], D: ["c|거의 닿았소. 조금만 더 가시오."] },
      x: { A: ["o|무리가 탑 소리를 따라 몰려와!", "c|탑 노래가 오히려 부르는 모양이오."], B: ["c|뿌리 아래 굳은 노래가 더 깊소.", "o|캐도 캐도 나오네."], C: ["c|무리가 벽을 한 겹 더 쌓았소.", "o|그만큼 외로웠다는 거겠지."], D: ["c|한가운데 울음이 사나워졌소.", "c|그만큼 오래 기다렸소."] },
      s15: "c|가장 오래된 것이 다시 깨었소.", e15: "o|재웠다! 이번 자장가는 더 길게 틀게!", s30: "c|첫 둥지가 다시 뒤척이오. 깊이 재우시오.", e30: "o|이번엔 이불까지 덮어 줬어! 푹 자!",
    },
    hell: {
      m1: "c|대답 못 받은 노래가 전부 일어났소.",
      s: { A: ["c|어미별 전체가 우는 것 같소."], B: ["o|여긴 탑 소리도 안 닿아. 붙어 다녀!"], C: ["c|이 벽 너머는 나도 가 본 적 없소."], D: ["o|마지막 탑이야. 이거 세우면 끝!"] },
      e: { A: ["o|하나 재웠어…… 아직 엄청 많다."], B: ["c|밑바닥이 잠들었소. 그대 덕이오."], C: ["c|넘었소. 그대는 이미 우리 편대요."], D: ["c|울음이 잦아드오. 한 고비 남았소."] },
      x: { A: ["c|대답을 못 받은 노래가 다 깼소.", "o|어미별이 통째로 우는 것 같아!"], B: ["o|탑 소리가 여기까진 안 닿아!", "c|그러니 우리가 닿아야 하오."], C: ["c|저 벽 너머는 나도 처음이오.", "c|모르는 노래가 이리 많소."], D: ["o|마지막 탑이야. 끝까지 부탁해!", "c|끝까지 들어 주시오. 그걸로 족하오."] },
      s15: "c|마지막 울음이오. 끝까지 들어 주시오.", e15: "c|모두 잠들었소. 어미별이 그대를 기억하오.", s30: "c|첫 노래의 마지막 마디요. 닫아 주시오.", e30: "c|노래가 닫혔소. 그대의 이름을 새기겠소.",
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
    menu: ["오메가가 꺼져도 명령은 꺼지지 않는다.", "하늘길은 내 것이다. 날아 보아라.", "강철은 멈추지 않는다. 너만 멈춘다.", "세어 보았다. 너희는 너무 적다.", "내 눈은 성층권에 있다. 다 보인다.", "내려와라. 아래는 나의 집이다.", "여기서는 무엇이든 다시 조립된다.", "눈이 너의 흔적을 지울 것이다.", "마을은 비워 두었다. 너를 위해서.", "얼음은 기다린다. 나도 기다린다.", "댐이 무너지면 누구 탓일까.", "성문은 열려 있다. 나갈 문은 없다.", "심장에 가까울수록 피가 많은 법이다.", "달에서 졌다고 들었다. 여기는 다르다.", "나는 너희가 버린 계산의 답이다.",
      "신호를 쫓는가. 신호도 너를 쫓는다.", "광산은 비었다. 무덤으로는 충분하다.", "바다는 이미 나의 항로다.", "설산의 열차는 늦는 법이 없다.", "활주로를 원하는가. 불태워 주겠다.", "바다 밑에서는 비명도 들리지 않는다.", "깊이 올수록 좋다. 돌아갈 길이 길어진다.", "폐허도 나의 것이다. 두 번 부숴 주지.", "공장은 밤새 너를 위해 일했다.", "둘로 나누어라. 나는 둘 다 가진다.", "에워쌌다. 이번엔 네가 과녁이다.", "우주로 오겠다고? 기꺼이 맞이하지.", "별을 보아라. 내가 마주 보고 있다.", "내일은 없다. 발사도 없다.", "처음이 나였다. 마지막도 나다."],
    boss: ["너의 비행 기록은 모두 읽었다.", "가까이 와라. 계산이 끝났다.", "작은 날개여. 여기까지다.", "팔은 넷이다. 너는 하나다.", "도망칠 각도는 이미 지웠다."], end: ["계산에…… 없던…… 값……", "명령은…… 다시…… 내려온다……", "너를…… 기록했다……"] },
  machine: { n: ["감독관", "감독관 원본"], tint: 0xffa03c, col: "#ffc07a",
    menu: ["규정 위반 기체를 확인했다. 폐기한다.", "출항은 예정대로다. 너는 일정에 없다.", "포로는 자산이다. 돌려주지 않는다.", "보급은 끊기지 않는다. 네가 끊긴다.", "공창은 쉬지 않는다. 나도 쉬지 않는다.", "내부 출입 허가가 없다. 분해한다.", "코어를 꺼내면 제국이 식는다. 알고 있나.", "훔친 것은 반드시 표가 난다.", "감독관은 모든 문을 보고 있다.", "불량품은 늘 스스로 걸어 들어온다.", "관문의 통행료는 너의 기체다.", "수도는 너를 초대한 적이 없다.", "근위대는 질문하지 않는다.", "거신은 이미 출고됐다. 수령하라.", "정지 명령을 거부한다. 영원히.",
      "사본은 이미 보냈다. 늦었다.", "공창은 네가 껐다고 믿게 두었다.", "새 병력이다. 칠이 마르기도 전이다.", "궤도에는 숨을 곳이 없다. 너에게도.", "코어는 원래 내 것이었다.", "수도 밑에는 내가 먼저 있었다.", "심장을 멈추겠다고? 심장은 여럿이다.", "호위대는 물러난 것이 아니다. 기다렸다.", "발사 시각은 바꾸지 않는다.", "사본을 지워도 나는 줄지 않는다.", "정찰대는 좋은 부품이 되었다.", "근위대의 마지막 줄이다. 넘어 보아라.", "모두 올라간다. 너만 남는다.", "배가 필요한가. 부숴서 나눠 주겠다.", "원본은 하나다. 그래서 완전하다."],
    boss: ["직접 처리한다. 예외 항목이다.", "너의 성능을 평가하겠다.", "생산 번호를 말하라. 말소한다.", "공정에 없는 움직임이군. 교정한다.", "근무는 네가 멈출 때 끝난다."], end: ["정지…… 명령…… 접수……", "후임을…… 지정…… 하지 않았다……", "생산…… 기록…… 저장……"] },
  ail: { n: ["깨어난 둥지", "첫 둥지"], tint: 0xb06cff, col: "#d3a8ff",
    menu: ["우리는 노래였다. 이제는 굶주림이다.", "뿌리마다 우리가 있다. 밟아 보아라.", "물속에서도 우리는 듣는다.", "번개는 우리를 부르는 북소리다.", "섬이 숨을 쉰다. 그것이 우리다.", "어둠에서는 우리가 먼저 노래한다.", "합창당은 우리 목소리로 가득하다.", "조용히 걷는구나. 다 들린다.", "너희 탑의 노래는 너무 작다.", "가지를 꺾어라. 둘이 돋아난다.", "에워싸는가. 우리는 안에서 자란다.", "문을 두드리지 마라. 우리가 나간다.", "한가운데로 오라. 품이 넓다.", "산호도 우리를 따라 부른다.", "가장 오래된 노래를 들려주마.",
      "불 꺼진 탑이 참 고요하지 않은가.", "모래 밑에서 이름을 부르는 소리가 난다.", "샘은 검어야 맛이 깊다.", "바다가 우리를 토해 낸다. 기쁘게.", "다시 모였다. 너를 기다리며.", "뼈의 길 끝에 우리가 누워 있다.", "무덤은 비지 않았다. 자고 있을 뿐.", "쇠가 나무를 벤다. 우리는 쇠를 먹는다.", "알은 곧 깬다. 자장가는 늦었다.", "물결이 둘로 갈라진다. 너희처럼.", "모래가 너의 날개에 앉는다. 무겁지?", "하늘에도 뿌리는 내린다.", "뿌리를 따라오라. 돌아가지는 못한다.", "바다의 노래는 아직 우리 것이다.", "처음의 울음이 여기 있다. 들어라."],
    boss: ["우리는 하나다. 너는 혼자다.", "가까이 오라. 함께 부르자.", "네 심장 소리가 박자에 맞는다.", "깨운 것은 너다. 재우지는 못한다.", "작은 별아. 삼켜 주마."], end: ["노래가…… 멀어진다……", "다시…… 자는가…… 우리는……", "고요가…… 따뜻하구나……"] },
};
const FOE_RGB = { earth: "255,120,84", machine: "255,170,84", ail: "190,130,255" };
export const foeName = (camp, n) => FOE[camp] && FOE[camp].n[n > 15 ? 1 : 0];
export const foeSay = (camp, n) => { const F = FOE[camp]; return F ? { who: foeName(camp, n), text: F.menu[(n - 1) % F.menu.length], tint: F.tint, col: F.col } : null; };
export const FOE_FACE = "data:image/webp;base64,UklGRqgRAABXRUJQVlA4WAoAAAAgAAAAfwAAfwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggug8AANA6AJ0BKoAAgAA+lTqWSCWjIiExdf2AsBKJYgCoNzRsT3+6y+j5zn479vunvlu+t6bdvb5lfOk85ffqeip9I3BUvK74+fnvDXzIw8ch9BzPX/Rd6/yj1CHdfLT0C++Hm//TeZP2j9gDy1/6Pg7fff+V7AX9A/ynou56Prv2EP2H9OT2Lftz///c9/Y7//uVv4CwqGp6vAQugKEKkwILtb3MVuguDgd10Lmec38+lUeZaxKhlyPruYJ9ChUzwnbEdDff6UW8EhhWZgg1YibLAhibFTOk3DAFwyHCuS5xIPIZ7MbNJAYV2boBR7OSTFlbHfVk67AMRq2zx6MIy0MwixiTrM+bOjWJ6i1t2djViwb6rZ+jsSTM+hnCSgiX1a1BImO2zXVsonmv7ftsbbqSzANCU1orK9wdLWALPreFE6B5/piEmH9r9zcwWEUO9MU9h1mOgSf3CKZNgvzwetOupw8PtGF0TIx7/4USBHQCbUQ+cYps/92HlBdh58Sd72fOnlxUrRv3Ss0Ozl52+r1cTjU8wuCX/SmPXbPGslCJtZffZyQy+p0Iyr0ezIVXydKUdKGlz+bdLeA7Q3+C2PWorSPhiAklbp8G+gXUAl7xAQ7A0i87d6YyRAku0eX0YU7AAP78aQlMZs7sySrCSr6eoKtDzPYv+UlsPtGdP8r9hshzrbXdn3UaZC/tts+ml7hon70t33+ozI2YCM3VQ5sP+gIYnUvX4zL1YocDfzjcZwK1BywOvY4Zn2LTKEiSwbESmKdq4FZ+x+Z1NcTGk8QjdPWpqG7DO9BSllM1mofUmoktXkYXsuzJu3/qWJqP/b1k1ZQ8a52OWnpm0qPPnA5sZ0eypxHpfdvij45u7xb8eCdZc8yeYSXMZb2wpVp1efF9P0J3/ifiP/AMIVS/s/grkarKaULH5vHWDvvJrINHN02M8jY+ez6TA3Vsxyfh7uO3hUcaN7GrUN98s3CpwhL4OMZiy89atfZNtzq3JoCe3UH9mQhhvQiHYdqiT1rXDARAGltx9i0sFwoChYYh1V3Mp7LHU4TLmCd28W2XUWEEicTmyY4IEXcTCvJ50HcBK6C+cxjkAHDpTNkr0UkrFETCroA5faiTJ3uLhlIypC5yiH0U3ARDJ0Rl+qbqNRsaQNOHvRoisiMvix2IiK5JMB/Zo4Du6Z1NOS93zW7UaaK+LmUor0t/TUOppuIab2VEuMpAosmrq3t2TnnWE8IPPZCeIfA8LJAby8s+07HrJ5Wv++xTgkzoqbrHE2bso5Kdh7LzD6+oU9j4IQ5SHzpKK/m7n1693bt3wsMgbkGd5+g5Ufhh/TCfmfMCBo27d7cTen/LmRpAjwmw5/vFpaoDDqz4pSQtYpMn8bIg/oGi99JAKTfpD4Cg4G1nm/wTMXcRiixb57oj5ZsDcVfqpbh5MhsLz/8Blqaevkut88iten7l8d+kozO/TiWBryjrLwQ6q+89gHFhB4pDJh9vbnO9GUz7eUSgkD0Hwi+fKju7eqYz01b1285GaF9TWjUzTOfBiyeXlu33MzXmd79QLujUDLPLo9/BU6l40tLBkgm1Hqut8O5OdaDL8hRgZH/pKLMtlUfm6txkq4ZEQmnzW7lDscsZJd2FLh0ByniIQjqjbc42P9rVE3RwkUhBQyWY8/G/0qoKf24NIHWxxYTRwiUDCg+P9BYhrDzDcXJeNrE7zbeilknHMnd8gQiTJkW23Z/uez9jVAt2gTwqQ/xBcL/TTMhaEoXwZOXirhadiyodNO5dmNwNukkGCCuCNe0U1ChQwGxvKqnpx2Jddsq3ZbB5aZqO69UCGojVifwKGYb0o9h3MaQ2yGATzc9br0CUAp5G/CY0NTeY3uiaIt9pW1Lrx1eGqivvSGVYWCzz9OI5YEQvuxa44AcVVbut4Ic+8MHrOQpyaXiCQC/MWScT48v8pWaPzw85aHHw1CADdD5BRYsOH+aMp9HuVhtmEdA8W4+DbUklpvHV3ge5rx1M9LvjMOHDihcY9r9b2pFgYKcTOXHC4PyE20VMn1VRjgE43paQjdtKNPTYlEvCVeBCWvGKPuMJgbAyMKz1qV6DB551wocuOTjLfivCAqLjBWysVx5g2hbiJmn4j53ZFZirGREEUVs02B3Fsoe/HRfHVemPnXDEOqXTKQK8ujJV0Oi7V3OvlQ4cXmo6li6pwvEzNWXG5/SA5H+UrtqrOBoZ+fccpNUZ8t6bKM4oRNYS6PiIoxkcO99PZscn0kW5c7gwD+0+RItHYkQ4ao6InR6ZXwgXA6RD2uL1eoK/x35fKdqYaP2G9Pk3eRHo3+w+/Fs2Gx2ck/ABmPSkcsJtYp54JhzipLXJV6aTAvyogD4K/o2Zekk+We0Bq7hN/tJMxLEe0B+PvFhZVr5Spk/ZdwxHZg7IWbcgRwbB7qItZYeVYJYcxmdScQYQfUMj2SWE03xCmI1sj5geGDVbVkSqc/lHZYloR3ODbtS5UmHO5B71YK07GpeWYVR1T3iXT0IHzXpjLPpLGCOXeTHtYfLinjPYu7Cl7dDuQ7tHRE8v0WgpVWhlTcQMHXcRcfotdbh8OHUw+01t6QxpIegBInXOebaKwb053vU/WzYYCASOf+4zggtUfdSl+slFRxYSFcuzSAr5dxOTgZr+oqJADkvJqRCg5btW1iAUZ4l3mRTR8Vq4GBtY6rxjQYyZ2x4cRjLTyiOAkQjgcY0ooFuWjpw8Zzds2m59kG8BIV+oPICs+guVSbNRDQoROg/GDRmozx4Lu1tYeLYBne3msNsuyTQNiK2/5UghDii3I+1iVe6MrndMbI8cGHrVgfMBKfZBuJ4ra44deKCXzOTeyImc0+d+SffO8ZPZ8vk/KFGrL1B3q12e7geOIy09o1T7m/mJmmbGjg8wBLAjVYCEvWlyxuKeo2/ss1jNQ8JNlLvaDZQP/zoeDJROfQ7RWnH1dK9Jr4HXFDWQTKsEbbIB8A8mLzpavGHpJxs8dktlM7V5nwY6/cBvklU6ywH1+SBYlec6McyrM9+GyctVXgkfF6h5kNSZqPuTFBDaMIpunC0RveSxOupBgDw+ogsHibzW5zAK7W1j27jMl7ol/lfMtlzCejRrxOY6d3D4n28stVQk3aTKdcCVWQabsn6P1n8vqQPAaJgSJhYrBo6frwuzgdRJxXjrYcYiqnM3lnR74SwuixOzctEvbT89PHUntGU2o6UPo6fmsipljprrcWh85aozrMUZZYBTto0yiT16v4csA+Itm8vYKpn99hAqo/SJaIH27IdsTIw/teQ+51QeOWxnx/2mwjjQunV6TMwvDIKezjm7NjRF/7AyA5x8TId9EJNzcKk2+CZYONPx/nFoUD5hyoEv/JVV7yz4xtppfu8OHWx0WWQMU1urp/skzn/jf/mnSfWGbjxIWI7PbkXoJycEgQlwOq2Kw0jF8Aw9Cq5nBkdF269hdolPYJ+EAr7zB6q20c48cCzKimWQwFAiADqaotXqjjLXvHyaT7Ajfty9mDdAAM2Z75yYYRk75dYaMHsR5MX4oMx8YH9RS2H7FLyReQAGQUdrF5pjMuYDbKoR/kU8+T7Ip4EG4SNcTTv5A5Uo1dCuzFDquo1utm8Zs47gKrL7uYEarc8B4VLzQ0j3qgpUGAqhrGnz15J3ZtOVFImkRgZN7HFdmstXeNXHmRxoc/C+pdGgAPEDmtTpOu8ozeqwbxC3Cn+mCNzynKxv2oiOST6n/hdvXhfLcKHZWdUzzLxc5T/EDFJNpY0MJ1LOgZfM6K7lpCMhcwviUVJCAaLOq58ctVucWb4OoergiqyKX7Vyu4QVbfLB8Ze1J97HqS+9tbkBbXYk7RrLIxgbu75GPexOmyIQZ2mDdiQpWBdzh+6R1gUnkXtFfS7s2oKi5jM7XMu2LC8ecOpmxJuyg0NmwcPgJQkht831eeBwpMStmCxMwleX+3O9t/FnJxltAE7yoKGkBnbzPruE6gqRdtdodNPShmc2x1j7jLAGpsuti0nCWkNygOlT5O5ogZk0LitUyoSWp0rZAiiKV0OrB9oIL6CoS87EvBiPdc6igKG/jhJnDfxXyIjrvwBs45HMDzCD4r/6kw6niybyW97THIVyXvcDhfvyOKGare33uy85NlURYzk04aZkteM/gha+Tbe8de0Hm+UGdmETaHWzp9NQB1o/+jzzjsMSAQzXbtRWXRP/torKYGoP9Xywdqj5/Bz/T3xTei9s2QXjhhVCxcw3n7Gnw7ABywuboQEK1VcYaJeryi9zNIs6z+C7d9EFD3XYxu/alfyXSR6ArMn1/zo3M2nmLfaShitWwS1dG2wi/7mJW8VOZVX1ivJ3QmDjri8fmUr1U/vXqOssWD/LxECqHPUofCvnInRAku5vRJJreYV/SBG3x4HNEif7cilLSg+K8fVaSojFXCdri+nP7X8Gqxt1dKz6K0mDbh9q+wgdR1drSkONHqw+nhq1HiTY9aa6j2PATR3Zojh3m3Ln2Wo3usDXpa9uU7cQYFo0to3Z1X2GbSS7jgAfLLrRojLq9l5fpVZ+RzYxRkE1TcVdgf/hy8DTpf4pPAFmNH9oXE8/KvtDz/oW5/N/TwHIVOaHcVByXZi6LWjHYATjIHZBI+hX9tQ0bnvLjsiNRvom2EtGo8smzxc9cv+LS36bb4Ii0JyY2tCg9yvurZjcMR+ltXoq+qFP7jrSNuJ9hia29r/fCbIfDTgc8mw2Ka9L6tE8tqCIgfj46qRVMePHBSWvrj0iZtA9JsOMxdI65CWB5xN8QMwfwtfREBvdjRb2Gt7TFieYRM7A7EeMla8Gwonsm9H0PDKuuwvkZoP4wjvUV3DvAbFn1HxV2ciLXHZs8wjsGqCCkHC3KE3pmMouSkuNpws+eU7hYuqMlTRHrsDCcT/1LksiPZo50SAQGHsQNQwfj76hTWD4TcvuYe9ttfr9xHihodFOy8ahoDKXX43yWfv/bwQlYlkXXGDQxXhUpi9NHKyesr0K2BoQ9kh/eS9AXKJGNdC3s/CxdBtp9CfXqJRepqwqlNQzrNazdKEarHcXnmlT1Ial39w3Xe371FCXLgLldNxVBQgLZDp5s9S0yrNsTG9nuxxni+kbPDFlO+6B56h3tvdZu97+DFvUPjWN1Pm+z/IGb93OCQo2wGvto3uJObQHnh4mJFeNNHKTn8EStGV9FBPMqQcQQopybBpGWraiFc6huhyg9lkexKgK4pAWKLI7dJkMQTB4YEOqWt906GxWCIxzFmSzSgPZHWkngQxmzzbvVmznH5k5ipPvO98y3cFKBSmQlDp1/v/4j3iO+SC1eG7wAFRB7Da+3Qi+UjBMqIZc56wbq+HXFC/jejc02ZhHjd3qjjt9m/K3p98WapRyaFbtjZAsAA==";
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
    const i = line.indexOf("|"), role = i > 0 ? line.slice(0, i) : "o", who = (SPEAKERS[this.camp] || {})[role] || role;
    const text = (i > 0 ? line.slice(i + 1) : line).replace("{n}", o.n || "다음 구역");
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
      const k = o.last ? "last" : DEVK.has(o.type) ? "dev" : o.type, ok = this.push(this._pick(P.order[k] || P.order.fight, true), { n: o.name, ttl: 12 });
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
