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
export const COMMS = {
  earth: {
    m: [
      { s: ["c|오메가는 끝났는데 저놈들은 안 멈췄어.", "o|등대예요. 잔존 부대 규모부터 볼게요."], e: "c|수송 기록을 건졌어. 뭔가 모으고 있다." },
      { s: ["c|놈들 수송로를 흔든다. 어디로 가는지 보자."], e: "o|수송기가 전부 한 방향이에요. 남쪽." },
      { s: ["c|수송로를 따라간다. 길목마다 막을 거야."], e: "o|화물 확인했어요. ……거신 관절이에요." },
      { s: ["c|부품이 모이는 집하장이다. 여기서 끊어."], e: "c|장부에 사령부 좌표가 있어. 다음은 거기다." },
      { s: ["c|외곽 사령부다. 명령이 어디서 오는지 캔다.", "o|공중 요새가 떠 있어요. 조심하세요."], b: "c|저 요새가 사령부다. 떨어뜨려.", e: "o|기록 열었어요. 오메가를 다시 짓고 있어요." },
      { s: ["c|조립장은 지하야. 좁다, 속도 줄여."], e: "c|통로는 확보했다. 이 밑에 요새가 있어." },
      { s: ["c|지하 요새다. 포대부터, 순서대로 깬다."], e: "o|조립 라인 하나 멈췄어요. 본체는 여기 없어요." },
      { s: ["o|본체는 방어선 너머로 옮겨졌어요.", "c|조용히 넘는다. 들키면 길어져."], e: "c|틈을 찾았다. 본대가 들어올 길이야." },
      { s: ["c|놈들이 눈치챘어. 이번엔 정면이다."], e: "o|적 항모 침묵. 하늘이 비었어요." },
      { s: ["c|방어선을 무너뜨린다. 뒤는 생각하지 마."], e: "o|방어선 붕괴 확인. ……다들 무사하죠?" },
      { s: ["c|요새 바깥 진지부터 걷어 낸다."], e: "c|포위 끝. 이제 성문만 남았어." },
      { s: ["c|성문을 연다. 안에서 뭐가 나오든 잡아."], b: "c|성문 앞에 큰 놈이다. 발밑은 피해.", e: "o|요새 함락. 조립동 위치가 나왔어요." },
      { s: ["o|여기부터 심장부예요. 반응이 너무 많아요.", "c|많으면 많은 대로. 뚫는다."], e: "c|길이 열렸어. 조립동까지 두 걸음." },
      { s: ["c|본진이다. 조립동 지붕이 보여."], e: "o|동력 반응 급상승! 오메가가 깨어나요!" },
      { s: ["c|저게 일어서기 전에 끝낸다.", "o|전 편대 신호 잡았어요. 끝까지 볼게요."], b: "c|일어섰다. 팔부터 끊어, 달에서처럼!", e: "c|두 번째 오메가도 끝. 돌아가자, 다 같이." },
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
      s15: "c|남은 부품으로 또 세웠어. 다시 눕힌다.", e15: "c|됐다. 이번엔 부품까지 싹 치웠어.",
    },
    hell: {
      m1: "o|남은 부대가 전부 깨어났어요. 전부요.",
      s: { A: ["c|놈들도 마지막이다. 전부 건다는 뜻이야."], B: ["o|지하 반응이 지도 밖까지 이어져요."], C: ["c|여긴 지옥문이다. 그래도 간다."], D: ["o|심장부예요. 화면이 온통 빨개요."] },
      e: { A: ["c|하나 넘었다. 아직 멀어."], B: ["o|지하 확보. ……손이 떨려요."], C: ["c|버텼다. 다들 대단해."], D: ["c|한 걸음 남았다. 살아서 가자."] },
      s15: "c|진짜 마지막이다. 다 같이 돌아간다.", e15: "o|전 반응 소멸. ……이제 정말 끝났어요.",
    },
  },
  machine: {
    m: [
      { s: ["c|본토 공창이 아직 돌아갑니다. 멈추러 갑니다.", "o|전초기지 신호 잡았어요. 경비가 살아 있어요."], e: "c|전초기지 확보. 여기를 거점으로 씁니다." },
      { s: ["c|발사기지입니다. 출항 전에 발을 묶습니다."], e: "o|발사 일정 지웠어요. 한동안 못 떠요." },
      { s: ["o|정지 명령엔 인증 코어가 필요해요.", "c|코어는 저장고에 있습니다. 길부터 엽니다."], e: "c|저장고 경비 배치도를 얻었습니다." },
      { s: ["c|보급 거점입니다. 끊으면 저장고 경비가 줍니다."], e: "o|보급선 끊겼어요. 저장고 쪽이 조용해져요." },
      { s: ["c|공창 외곽 사령부입니다. 지휘를 끊습니다."], b: "c|지휘함입니다. 저것만 떨어뜨리면 됩니다.", e: "o|지휘 신호 꺼졌어요! 공창 문이 열려요." },
      { s: ["c|지하 통로로 저장고에 접근합니다. 좁습니다."], e: "o|통로 지도 다 땄어요. 금고 바로 아래예요." },
      { s: ["c|코어 저장고입니다. 금고를 엽니다."], e: "o|인증 코어 회수! ……따뜻해요, 이거." },
      { s: ["c|코어를 들고 수도 경계를 넘습니다. 조용히."], e: "c|경계 통과. 손실 없음. 좋습니다." },
      { s: ["o|들켰어요! 추격대가 붙었어요!", "c|떨쳐 냅니다. 교전 허가."], e: "c|추격대 소멸. 계획대로 갑니다." },
      { s: ["c|공창 방어선입니다. 생산 라인이 뒤에 있습니다."], e: "o|라인 절반이 멈췄어요. 나머진 수도 쪽이에요." },
      { s: ["c|수도 관문 요새입니다. 바깥부터 걷습니다."], e: "c|외곽 정리 완료. 성문 공략으로 넘어갑니다." },
      { s: ["c|관문을 엽니다. 여기만 넘으면 수도입니다."], b: "o|문지기예요! 엄청 커요……!", e: "o|관문 열렸어요. 연산실 신호 보여요!" },
      { s: ["o|연산실로 가는 길이에요. 근위대가 깔렸어요.", "c|예상 범위입니다. 진입하세요."], e: "c|진입로 확보. 근위대가 뭔가 깨우고 있습니다." },
      { s: ["c|거신 공창 본동입니다. 근위대 본진입니다."], e: "o|공창 정지! ……잠깐, 수도에서 큰 게 일어나요." },
      { s: ["c|근위대의 마지막 병기입니다. 연산실 앞입니다.", "o|코어는 제가 들고 있어요. 길만 열어 주세요."], b: "c|저것만 넘으면 끝입니다. 손실 계산은 안 했습니다.", e: "o|정지 명령 넣었어요. ……공창이 전부 멈췄어요." },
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
      s15: "c|예비 병기입니다. 지난번보다 완성형입니다.", e15: "o|예비 라인도 정지! 이번엔 진짜죠?",
    },
    hell: {
      m1: "c|봉인 구역이 열렸습니다. 최악의 경우입니다.",
      s: { A: ["o|여긴 지도에도 없던 공창이에요."], B: ["c|봉인 금고입니다. 근위대 정예가 지킵니다."], C: ["c|여기부터는 자료가 없습니다. 눈으로 보세요."], D: ["o|원본 설계 라인이에요. 끄면 다시는 못 지어요."] },
      e: { A: ["c|첫 구역 확보. 손실 예측은 접겠습니다."], B: ["o|열렸어요……! 다리에 힘이 풀려요."], C: ["c|돌파. ……대단합니다, 정말로."], D: ["c|마지막 문 앞입니다. 숨을 고르세요."] },
      s15: "c|원형기입니다. 이것이 마지막 한 대입니다.", e15: "o|설계 원본 삭제 완료. ……끝났어요, 전부.",
    },
  },
  ail: {
    m: [
      { s: ["c|노래가 닿지 않는 곳이 아직 남았소.", "o|공명탑 싣고 왔어! 자리만 비워 줘!"], e: "o|첫 공명탑 세웠어! 소리 잘 나간다!" },
      { s: ["c|포자 숲이오. 둥지가 뿌리 사이에 숨었소."], e: "c|숲이 다시 흥얼거리오. 고맙소." },
      { s: ["c|빛 바다요. 물 위 둥지부터 비우시오."], e: "o|탑 두 개가 서로 화음 잡았어. 신기하다!" },
      { s: ["c|폭풍 무덤이오. 번개 속에 무리가 모이오."], e: "c|무리가 한곳을 보고 있었소. 어미별 섬이오." },
      { s: ["c|섬 바깥 둥지요. 무리를 이끄는 놈이 있소."], b: "c|저것이 무리를 이끄오. 먼저 재우시오.", e: "o|우두머리 떨어졌다! 탑 세울게, 엄호해 줘!" },
      { s: ["c|뿌리 공동으로 내려가오. 길이 좁소."], e: "c|뿌리 아래에 굳은 노래가 쌓여 있었소." },
      { s: ["c|가라앉은 합창당이오. 둥지 벽을 허무시오."], e: "o|합창당에 탑 세웠어. 물속까지 울린다!" },
      { s: ["c|사막 깊은 곳이오. 깨우지 말고 지나가시오."], e: "c|조용히 넘었소. 그대, 우리처럼 나는구려." },
      { s: ["c|무리가 우리 탑을 노리오. 막아 주시오."], e: "o|탑 무사해! 긁힌 데는 내가 고칠게." },
      { s: ["c|숲의 둥지 벽이오. 무너뜨려야 길이 나오."], e: "c|길이 났소. 섬까지 노래가 이어지오." },
      { s: ["c|큰 둥지를 에워싸오. 바깥 가지부터 치시오."], e: "o|탑 네 개 연결! 이제 섬만 남았어." },
      { s: ["c|둥지의 문이오. 열면 안쪽이 깨어날 것이오."], b: "c|문지기가 깨었소. 발밑을 조심하시오.", e: "c|문이 열렸소. 안에서 누가 울고 있소." },
      { s: ["c|둥지 한가운데로 가오. 무리가 가장 짙소.", "o|마지막 탑은 내가 들고 따라갈게!"], e: "c|저 울음…… 가장 오래된 것이오." },
      { s: ["c|둥지의 심장 앞이오. 물러서지 마시오."], e: "o|뭔가 일어난다! 탑이 막 떨려!" },
      { s: ["c|가장 오래된 것이 깨어났소. 재워 주시오.", "o|쓰러뜨리면 바로 틀게. 마지막 노래!"], b: "c|미워 마시오. 무서워서 우는 것이오.", e: "c|조용해졌소. 이제 다 같이 부르겠구려." },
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
      s15: "c|가장 오래된 것이 다시 깨었소.", e15: "o|재웠다! 이번 자장가는 더 길게 틀게!",
    },
    hell: {
      m1: "c|대답 못 받은 노래가 전부 일어났소.",
      s: { A: ["c|어미별 전체가 우는 것 같소."], B: ["o|여긴 탑 소리도 안 닿아. 붙어 다녀!"], C: ["c|이 벽 너머는 나도 가 본 적 없소."], D: ["o|마지막 탑이야. 이거 세우면 끝!"] },
      e: { A: ["o|하나 재웠어…… 아직 엄청 많다."], B: ["c|밑바닥이 잠들었소. 그대 덕이오."], C: ["c|넘었소. 그대는 이미 우리 편대요."], D: ["c|울음이 잦아드오. 한 고비 남았소."] },
      s15: "c|마지막 울음이오. 끝까지 들어 주시오.", e15: "c|모두 잠들었소. 어미별이 그대를 기억하오.",
    },
  },
};

const DEVK = new Set(["destroy", "chain", "hold", "breach", "collapse", "train"]);
const asList = (x) => (Array.isArray(x) ? x : x ? [x] : []);

// 미션 시작·끝 줄 (난이도 반영). 일반: 미션 줄 · 하드/헬: 변주 줄(미션 1·15는 전용, 그 밖은 묶음마다)
export function storyLines(camp, tier, n, ev) {
  const C = COMMS[camp]; if (!C) return [];
  const M = C.m[Math.max(1, Math.min(C.m.length, n | 0)) - 1], T = tier && tier !== "normal" ? C[tier] : null;
  if (ev === "start") {
    if (!T) return M.s;
    if (n === 1) return [T.m1];
    if (n === 15) return [T.s15];
    return [T.s[bundle(n)][(n - 1) % T.s[bundle(n)].length]];   // 묶음 줄을 돌려 쓴다 (묶음 첫 미션이 첫 줄)
  }
  if (ev === "clear") {
    if (!T) return [M.e];
    if (n === 15) return [T.e15];
    return [T.e[bundle(n)][(n - 1) % T.e[bundle(n)].length]];
  }
  if (ev === "final") return asList(M.b);
  return [];
}

export class StrikeComms {
  // m: StrikeMode (m.camp 진영 · m.tier 난이도 · m.op.n 미션)
  constructor(m) {
    this.m = m; this.camp = m.camp ? m.camp.id : null; this.C = this.camp ? COMMS[this.camp] : null;
    this.q = []; this.cur = null; this.gap = 1.2; this.clock = 0; this.last = {}; this.log = []; this.rn = 0;
  }
  get on() { return !!this.C && !(settings.hud && settings.hud.comms === false); }
  _pick(L) { L = asList(L); return L.length ? L[this.rn++ % L.length] : null; }   // 차례로 돌려 쓴다 (같은 줄이 잇달아 나오지 않게 · 난수 없음 — 협동 씨앗을 건드리지 않는다)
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
  // 사건 → 줄. ev: start · order · enter · alarm · ambush · mid · boss · final · gim · life · low · clear
  ev(ev, o = {}) {
    if (!this.on) return false;
    const P = this.C.pool, m = this.m, n = m.op.n, tier = m.tier ? m.tier.id : "normal";
    const cool = (k, sec) => { if (this.clock - (this.last[k] ?? -99) < sec) return true; this.last[k] = this.clock; return false; };
    if (ev === "start") { let ok = false; for (const L of storyLines(this.camp, tier, n, "start")) ok = this.push(L, { ttl: 30, keep: true }) || ok; return ok; }
    if (ev === "clear") { this.q.length = 0; if (this.cur && this.cur.t < SHOW - FADE_OUT) this.cur.t = SHOW - FADE_OUT; return this.push(storyLines(this.camp, tier, n, "clear")[0], { ttl: 30, keep: true }); }
    if (ev === "final") { const L = storyLines(this.camp, tier, n, "final"); return this.push(L.length ? L[0] : this._pick(P.boss), { ttl: 12, keep: true }); }
    if (ev === "order") { const k = o.last ? "last" : DEVK.has(o.type) ? "dev" : o.type; return this.push(this._pick(P.order[k] || P.order.fight), { n: o.name, ttl: 12 }); }
    if (ev === "enter") { const k = DEVK.has(o.type) ? "dev" : o.type; return this.push(this._pick(P.enter[k] || P.enter.fight), { ttl: 10 }); }
    if (ev === "alarm") return cool("alarm", 20) ? false : this.push(this._pick(P.alarm), { ttl: 5, front: true });
    if (ev === "ambush") return cool("ambush", 25) ? false : this.push(this._pick(P.ambush), { ttl: 5, front: true });
    if (ev === "gim") return cool("gim", 45) ? false : this.push(this._pick(P.gim), { ttl: 4 });
    if (ev === "life") return cool("life", 20) ? false : this.push(this._pick(o.low ? P.low : P.life), { ttl: 8 });
    if (ev === "mid" || ev === "boss") return cool("boss", 8) ? false : this.push(this._pick(P[ev]), { ttl: 8 });
    return false;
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
      const f = faceCrop(c.who, box);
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
