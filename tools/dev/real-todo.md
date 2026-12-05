# 반실사 그래픽 전 맵 확대 — 맵별 남은 일 (real3 기준)

공용 층(모든 맵 · '높음' 품질 · `world.real`)이 이미 해 주는 것:

- 잉크 외곽선 끔, 툰 밴드 → 매끈한 음영(월드 덩어리 + 맵이 장면에 직접 넣은 툰 재질), 부드러운 그림자(우주만 또렷하게)
- 생물군계 프리셋(`realfx.js BIOME` — 맵 정의 `real: "<이름>"`): 해·채움광 대비, 대기 거리, 블룸, 발광체 밝기 상한, 후처리 값. 맵이 정한 하늘·안개 색은 그대로
- 반실사 하늘(`env.js REAL_SKY`: 번진 구름·작은 별·얼룩진 달) — 우주·실내 프리셋은 맵 하늘 그대로
- 지형(`env.js makeTerrainMaterial` real): 부드러운 지층·세로 물길 자국, 모래 물결(desert)·고운 눈(snow)·풀 얼룩(그 밖), 원색 빼기
- 수면(`env.js REAL_WATER`): 프레넬·하늘 반사, 만화 물결 선·반짝이 점·숨 쉬는 거품 고리 없음
- 잎 덩어리·침엽 원뿔 → 잎 카드(`maps/real-kit.js`, 수종 8칸 아틀라스), 굵은 네온 막대 → 가는 선, 가로등 교체, 빛줄기 원뿔 옅게
- 외벽 상자(`lit:facadelit`·`std:facade`) → 건축 형태(`maps/city-arch.js` 공용 기록기) + 창문 셰이더
- 날씨 입자(`maps/stagevar-kit.js WX_REAL`): 가는 빗줄기·부드러운 눈송이·작은 티끌

**모든 맵에 공통으로 남은 만화풍** (공용 층이 건드리지 않는 것):

1. 맵 전용 하늘 모듈(`*-sky.js`)의 ShaderMaterial·MeshBasic 물체 — 띠 진 포스터 하늘, 큰 행성·고리, 오로라, 떠다니는 섬 실루엣, 굵은 빛기둥
2. `textures.js` 의 손그림 텍스처(벽돌·나무·골판·패널·콘크리트 줄눈이 굵고 또렷함) — 반실사용 텍스처 세트가 따로 필요
3. 원뿔·상자로 만든 사람·동물·차량 소품(도시만 실제 비율 차량으로 바뀜)
4. 맵 키트가 직접 만든 지오메트리(야자 잎, 버섯, 산호, 수정 등)는 모양 그대로 — 음영만 매끈해짐
5. 맵 전용 발광 재질(MeshBasic 색 덩어리, 가산 혼합 빛기둥·고리)은 밝기·굵기 그대로 (공용 규칙은 `w.box`/`w.cyl` 의 "glow" 덩어리만 가늘게 함)
6. 지형 위 건물 외벽의 층 기준선이 절대 높이(y=3.6 + 3n) — 경사지에 선 건물은 창 줄이 바닥과 어긋날 수 있음(`city-arch.js` Skin/lines 에 건물 바닥 높이 보정 필요)
7. 연기·불 스프라이트의 깊이 페이드(soft particle)는 하지 않음 — 추가 패스 없이 깊이를 읽을 방법이 없어 보류

## 기본 맵

| 맵 | 프리셋 | 아직 만화풍으로 보이는 것 (후속 작업) |
|---|---|---|
| city | city | (기준 맵) — 변화 없음 |
| canyon | day | 파란 납작 지붕 정자·출발대, 돌 아치(둥근 덩어리 쌓기), 흔들다리 밧줄 그림자 격자, 강물 위 흰 거품 띠, 절벽의 덤불이 동그란 뭉치. 암벽은 텍스처 줄무늬가 아직 또렷 — 실제 사암 절리·낙석 모델 필요 |
| factory | coast | 컨테이너·크레인이 단색 상자, 해(원판 + 고리 후광)와 구름은 맵 값 그대로 큰 원판, 가로등 빛줄기 원뿔(옅게만 함), 풍력 터빈·배 실루엣 |
| arena | indoor | 전체가 네온 선 장식 — 관중석(색 점), 전광판, 형광 고리·기둥 띠. 실내 조명 기구·트러스·바닥 재질(광택 코트)로 다시 짜야 함 |
| snow | snow | 통나무집(큰 판자 텍스처·노란 창 사각형), 시계탑 문(블록 석재), 눈사람·사람 모형, 색 전구 줄, 리프트. 침엽수는 카드로 바뀌었으나 눈 얹힌 흰 원뿔 단은 색만 흰 카드 |
| island | coast | 형광에 가까운 풀색은 줄였지만 여전히 단색 언덕 — 풀·덤불 지피 필요. 야자수(맵 전용 잎 모델), 방갈로(단색 지붕), 화산 용암(MeshBasic 발광), 바위(검은 덩어리) |
| moon | space | 지구(만화 구름 무늬), 모듈 창(청록 발광 사각형), 주황 줄무늬 모듈, 우주인 모형. 표토는 고운 먼지 처리만 — 크레이터 가장자리·바퀴 자국 디테일 필요 |
| orbit | space | 고리 행성(띠 무늬), 중앙 탑의 청록 발광 고리, 큰 해 후광 원판, 갑판 타일이 단순 격자 |
| empire | volcanic | 맵 전용 하늘(붉은 포스터 구름·빛기둥), 붉은 네온 띠 건물, 바닥 붉은 빛 웅덩이가 넓고 진함, 원경 빌딩 실루엣이 평면 |
| airbase | day | 격납고(큰 글자판·줄무늬 경고 띠), 급유차·견인차가 단순 도형, 언덕 나무, 활주로 표지는 양호 |
| ail | alien | 띠 진 가스 행성·청록 하늘·떠 있는 섬(맵 하늘 모듈), 보라 단색 지면, 껍질 돔·뿔 탑(매끈한 단색), 발광 고리 바닥 무늬 |
| aildune | desert | 고리 행성·날짐승, 수정 기둥 군락(원색 발광), 지면의 청록 유리 얼룩이 흐릿한 정점 색 — 유리 사막답게 반사·굴절 재질 필요 |
| ailsea | alien | 분홍·청록 포스터 하늘과 행성, 조개문·뼈 아치(단색), 발광 타일, 산호(원색 덩어리), 수면은 맵 전용 셰이더일 수 있음(확인 필요) |
| ailwood | alien | 형광 갓 버섯(청록·분홍 발광 띠)이 화면을 지배 — 버섯 갓 재질(반투명·주름)·발광 세기 조정 필요, 지면 형광 얼룩, 삼각형 수 1.18M(변화 없음, 상한 가까움) |
| ailsky | alien | 보라 포스터 구름 하늘(맵 모듈), 뼈 다리, 고원 지면 단색, 주황 발광 고리 |
| frost | snow | 오로라·탐조등 빛기둥(맵 하늘 모듈), 활주로 옆 눈더미(둥근 흰 덩어리), 비행선·접시 안테나 모형, 건물 창 |
| outpost | desert | 기지 건물(검은 상자 + 붉은 네온 띠), 줄무늬 원통 탱크, 사암 아치, 날짐승 점. 모래 물결·대기는 양호 |
| vault | indoor | 청록 굵은 빛기둥(맵 전용 가산 혼합 — 그대로), 탑 둘레 발광 고리, 붉은 띠. 금속 판 재질·리벳·배관 디테일 필요. 별 하늘은 맵 값 |
| foundry | snow | 삼각 산(평면 폴리곤 원경), 주황·붉은 네온 띠, 원형 착륙장 표시(굵은 노란 고리), 용광로 불빛(MeshBasic) |
| spaceport | day | 발사대·관제 건물(검은 상자 + 붉은 띠), 로켓 연기 기둥 스프라이트, 뭉게구름 원경(맵 물체), 바닥 화살표 표시 |
| stadium | indoor | (숨긴 맵) 형광 초록 경기장 선·큰 전광 글자 — 손대지 않음. 경기장 조명탑·잔디 재질 필요 |

## 지역 맵 (돌파 작전)

| 맵 | 프리셋 | 아직 만화풍으로 보이는 것 |
|---|---|---|
| city_r1 | urban | 밤 교외가 매우 어둡다(원래도 어두움 — 가로등 웅덩이·요금소 조명을 더 놓아야 함), 원경 도심 실루엣이 평면, 달이 화면 가장자리에서 타원으로 늘어남(광각), 도로 유도 표시는 도시 규칙(lanes.js)대로 가늘어짐 |
| city_r2 | indoor | 지하 역사 타일 벽(단색 + 굵은 줄눈), 형광등이 흰 막대, 선로·열차 모형. 침수 구간 수면은 반사 처리됨 |
| city_r3 | urban | 비 오는 밤 — 건물 창 셰이더는 적용. 붉은 포스터 하늘색(맵 값), 탐조등 빛기둥, 운하 다리 구조가 상자 |
| canyon_r1 | desert | 메사(층층 원통형 지형), 전신주·중계탑, 천막. 모래 물결 적용 |
| canyon_r2 | indoor | 폐광 갱도가 주황 단색 판자 벽 — 암반·갱목 재질, 광차·레일, 종유석 모델 필요. 지하 호수 반사는 적용 |
| canyon_r3 | day | 댐(큰 콘크리트 판), 발전 설비 상자, 해 원판. 저수지 수면은 적용 |
| airbase_r1 | day | 전신주, 저장 탱크(흰 원통), 원경 격납고(반원통 단색), 들판은 풀 얼룩만 — 밭고랑·울타리 디테일 필요 |
| airbase_r2 | indoor | 지하 격납고 벽 타일·천장 등(흰 막대), 바닥 빛 웅덩이가 큰 원. 폭격기·차량 모형 |
| airbase_r3 | day | 폭격기 계류장·관제탑 모형, 활주로 표지 (airbase 와 같은 키트) |
| island_r1 | coast | 풀밭이 넓은 단색 — 지피 필요. 돌담·어촌 지붕, 통나무, 등대 |
| island_r2 | indoor | 해식동굴 벽이 갈색 벽돌 무늬 판 — 젖은 현무암 재질 필요, 종유석(원뿔), 잠수함 선착장 |
| island_r3 | volcanic | 화산(원뿔 지형 + 흰 꼭대기), 화산재 마을 지붕, 용암 발광(MeshBasic) |

## 단계 변형(stagevar)

- 변형 정의는 원본 맵 정의를 `Object.create` 로 잇기 때문에 `real` 이 그대로 넘어온다. 시간대(tod) 변형 env 위에 프리셋이 덧씌워진다
- 전황 구조물(overlay — 바리케이드·연기 기둥·탐조등·잔해)은 공용 규칙(네온 가늘게·가로등)만 받는다. 연기 기둥·탐조등 원뿔(`stagevar-kit.js smokeColumns·searchlights`)은 그대로 — 반실사용으로 옅게/없애는 손질 필요
- 비 오는 단계의 젖은 바닥: 모래·눈·달 표토 지형은 `dry` 로 두어 웅덩이가 생기지 않는다. 그 밖의 지형·바닥은 도시와 같은 웅덩이 규칙

## real4 (map & effect graphics pass, HIGH / world.real only)
Done:
- planet-real.js: shared soft planet shaders (gas giant, ring, moon, earth, glow shell, soft cloud/beam, round points); used by ail/aildune/ailsea/ailwood/ailsky/orbit/moon/empire/vault/foundry/frost/outpost skies and stagevar searchlights.
- Alien terrain mottling + broken veins (env.js), contact AO mesh (real-kit.js), softer lamp pools, neonMatReal (edge falloff, hot core), shaftMatReal, edgeFade on vault beams.
- textures.js realize()/hmap (grime, edge wear, normal bump) for HIGH; radialsoft pattern.
- Soft particles (camera fade + terrain-height fade), extra smoke in explosions (no flashes).
- Facade floor-line phase fix on sloped ground (city-arch FLB); urban night env lift (city_r1/r3).
Remaining:
- Hard-edged light cones in empire and city_r3 searchlights (source not identified).
- Flat props, primitive people/vehicle models, orbit sun glare ellipse.
- city_r1 night ground still dark; real depth-based soft particles not implemented.
