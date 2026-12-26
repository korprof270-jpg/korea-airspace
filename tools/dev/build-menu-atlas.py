#!/usr/bin/env python3
# 메뉴 그림 타일(D안) 아틀라스 만들기: 타일 그림 여러 장 → sim/img/menu/tiles.webp 한 장 + 좌표표 sim/js/ui.js 의 <menutiles>
#  쓰기: python3 tools/dev/build-menu-atlas.py <그림 폴더(race.jpg 등)>
#  타일 하나 = 640x296 (가로 2.16:1, 가운데 맞춰 자름). 칸 둘레에 4px 가장자리 픽셀을 늘려 붙여 이웃 그림이 번지지 않게 한다
import sys, os
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else "."
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_IMG = os.path.join(ROOT, "sim", "img", "menu", "tiles.webp")
OUT_JS = os.path.join(ROOT, "sim", "js", "ui.js")   # <menutiles> … </menutiles> 사이만 바꾼다
NAMES = ["race", "teamfight", "strike", "tag", "ctf", "training", "trick", "free",
         "story-airbase", "story-factory", "story-city", "story-canyon", "story-vault", "story-frost", "story-spaceport", "story-moon",
         "strike-earth", "strike-machine", "strike-ail",
         "survival"]   # 게임 모드 카드(서바이벌). 새 그림은 끝에 붙인다 (앞 칸 좌표가 안 바뀌게)
TW, TH, PAD, COLS = 640, 296, 4, 4
CW, CH = TW + PAD * 2, TH + PAD * 2
rows = (len(NAMES) + COLS - 1) // COLS
atlas = Image.new("RGB", (CW * COLS, CH * rows), (11, 16, 32))
table = {}
for i, n in enumerate(NAMES):
    im = Image.open(os.path.join(SRC, n + ".jpg")).convert("RGB")
    w, h = im.size
    if w / h > TW / TH:
        nw = round(h * TW / TH); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = round(w * TH / TW); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im = im.resize((TW, TH), Image.LANCZOS)
    cell = im.resize((CW, CH), Image.NEAREST)   # 가장자리 채움용 바탕
    cell.paste(im.crop((0, 0, TW, 1)).resize((TW, PAD)), (PAD, 0))
    cell.paste(im.crop((0, TH - 1, TW, TH)).resize((TW, PAD)), (PAD, CH - PAD))
    cell.paste(im.crop((0, 0, 1, TH)).resize((PAD, TH)), (0, PAD))
    cell.paste(im.crop((TW - 1, 0, TW, TH)).resize((PAD, TH)), (CW - PAD, PAD))
    cell.paste(im, (PAD, PAD))
    cx, cy = (i % COLS) * CW, (i // COLS) * CH
    atlas.paste(cell, (cx, cy))
    table[n] = (cx + PAD, cy + PAD)
os.makedirs(os.path.dirname(OUT_IMG), exist_ok=True)
atlas.save(OUT_IMG, "WEBP", quality=72, method=6)
block = "// 메뉴 그림 타일 아틀라스 좌표 (tools/dev/build-menu-atlas.py 가 만든다. 손으로 고치지 말 것)\n"
block += f"const ATLAS = {{ src: \"img/menu/tiles.webp\", w: {atlas.width}, h: {atlas.height}, tw: {TW}, th: {TH} }};\n"
block += "const TILES = {\n" + "".join(f"  \"{k}\": [{x}, {y}],\n" for k, (x, y) in table.items()) + "};\n"
src = open(OUT_JS, encoding="utf-8").read()
A, B = "// <menutiles>\n", "// </menutiles>"
i, j = src.index(A) + len(A), src.index(B)
with open(OUT_JS, "w", encoding="utf-8") as f:
    f.write(src[:i] + block + src[j:])
print(OUT_IMG, atlas.size, os.path.getsize(OUT_IMG), "bytes")
