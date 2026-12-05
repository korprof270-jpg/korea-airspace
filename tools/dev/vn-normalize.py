#!/usr/bin/env python3
"""스토리 인물 그림 정규화: 투명 여백을 잘라 머리 끝·발 끝이 그림 가장자리에 닿게 하고,
몸통 무게중심(가로)을 재서 sim/img/story/chars/metrics.js 에 적는다 (무대에서 몸통이 슬롯 중심에 오도록).
사용: python3 tools/dev/vn-normalize.py   (원본은 미리 따로 백업해 둘 것 — 이미 다듬어진 그림은 건드리지 않는다)"""
import glob, os
from PIL import Image
D = os.path.join(os.path.dirname(__file__), "..", "..", "sim", "img", "story", "chars")
out = {}
for f in sorted(glob.glob(os.path.join(D, "*.webp"))):
    im = Image.open(f).convert("RGBA"); a = im.split()[3]
    bb = a.point(lambda v: 255 if v > 8 else 0).getbbox()
    if bb and bb != (0, 0, im.width, im.height):
        im = im.crop(bb); a = im.split()[3]
        im.save(f, "WEBP", quality=90, method=6); print("trim", os.path.basename(f), bb)
    w, h = im.size
    # 몸통(키의 20~55%) 알파 무게중심
    band = a.crop((0, int(h * .20), w, int(h * .55))); px = band.load()
    sx = sm = 0
    for y in range(band.height):
        for x in range(w):
            v = px[x, y]
            if v > 8: sx += x * v; sm += v
    cx = (sx / sm / w) if sm else .5
    out[os.path.basename(f)[:-5]] = (round(w / h, 3), round(cx, 3))
with open(os.path.join(D, "metrics.js"), "w") as fp:
    fp.write("// 자동 생성 (tools/dev/vn-normalize.py): 그림 이름 → [가로/세로 비율, 몸통 가로 중심(0~1)]\nexport const METRICS = {\n")
    for k, (r, c) in out.items(): fp.write(f'  {k}: [{r}, {c}],\n')
    fp.write("};\n")
print(len(out), "files")
