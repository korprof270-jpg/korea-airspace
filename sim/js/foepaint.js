// 적 도장색: 진영마다 큰 색을 정하고 종류마다 조금씩 다르게. 회색 철판이던 몸통·포탑·적 드론에 입힌다
//  지구 재건대 = 붉은 계열, 기계 제국 = 노란 중장비 계열(붉은 행성에서도 떠 보인다), 에일 = 보라·자홍 계열
const C = {
  earth: { main: 0xc23a2c, tank: 0xb8382a, lighttank: 0xd4702a, heavytank: 0x9a2434, missiletank: 0xc89a2c, aa: 0xc23a2c, sniperbot: 0xd08428, shieldbot: 0xa82c50, mortarbot: 0xb85424, frigate: 0xb03a30, destroyer: 0xc06a30, cruiser: 0x9c2e36, carrier: 0xb08a30, flagship: 0x8e1e30, turret: 0xd05038 },
  machine: { main: 0xe2a81e, tank: 0xdca41e, lighttank: 0xb8c03a, heavytank: 0xe08420, missiletank: 0xe6c234, aa: 0xe2a81e, sniperbot: 0xa8bc3c, shieldbot: 0xe8c43c, mortarbot: 0xe08a24, frigate: 0xd8a024, destroyer: 0xb4b83a, cruiser: 0xd88424, carrier: 0xe0b840, flagship: 0xd06a20, turret: 0xe8b434 },
  ail: { main: 0x8a3ce0, tank: 0x8a3ce0, lighttank: 0xc83cb4, heavytank: 0x5a3cd8, missiletank: 0xd84890, aa: 0x9a44e8, sniperbot: 0x38a890, shieldbot: 0x6a50e8, mortarbot: 0xc83cb4, frigate: 0x8a3ce0, destroyer: 0xb83cc8, cruiser: 0x5a3cd8, carrier: 0x9a44e8, flagship: 0xc03090, turret: 0xa858f0 },
};
export const campKey = (cfg) => (cfg.camp && C[cfg.camp.id || cfg.camp] ? cfg.camp.id || cfg.camp : cfg.faction === "ail" ? "ail" : cfg.faction === "eia" ? "machine" : "earth");
export const foePaint = (cfg, type = "main") => { const P = C[campKey(cfg)]; return P[type] || P.main; };
