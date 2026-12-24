// 모델 상세도 단계: 높음(high)에서만 잔 부품(볼트·배선·패널 선·유리 등)을 더한다. 보통·낮음은 예전 모양 그대로(그리기 호출·삼각형 수 동일)
// main.js applyQuality 가 단계를 알려 주고, 각 모델 만드는 함수가 만들 때 modelHigh() 를 본다 (이미 만든 모델은 바뀌지 않는다)
export const MT = { tier: "med" };
export const setModelTier = (q) => { MT.tier = q; };
export const modelHigh = () => MT.tier === "high";
// 휴대폰·태블릿인가: 함대전은 그릴 것이 많아 '보통'에서도 바위 표면 계산 · 구름 장수 · 잔 파편을 줄인다 (fwzones.js · fleetwarmap.js · modes/fleetwar.js)
export const PHONE = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
export const phoneLite = () => PHONE && MT.tier !== "high";
