# colfixdata.js 줄이기: collide-bake 가 만든 표(상자마다 int16 6개, 0.05 m)를 9바이트(자리 int16 3개 · 절반 크기 uint8 3개, 0.1 m)로 바꾼다
#  쓰기: python3 tools/dev/colfix-pack.py 원본 결과 [가장 얇은 두 변 가운데 큰 쪽의 최소 절반 크기 m = 0.5]
import re, base64, struct, json, sys
src, dst, TH = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 0.5
out, n0, n1 = [], 0, 0
for m in re.finditer(r'"(\w+)":\{"X":(\[.*?\]),"B":"([^"]*)"\}', open(src).read()):
    b, S = base64.b64decode(m[3]), set()
    for i in range(0, len(b) - 11, 12):
        q = struct.unpack_from('<6h', b, i); n0 += 1
        if sorted(q[3:])[1] * 0.05 < TH: continue          # 가는 막대는 뺀다
        L = [(q[0] / 2, q[1] / 2, q[2] / 2, q[3] / 2, q[4] / 2, q[5] / 2)]
        for a in range(3):                                  # 25.5 m 보다 긴 변은 나눈다
            M = []
            for c in L:
                k = -(-c[3 + a] // 255) or 1; k = int(k); h = c[3 + a] / k
                for j in range(k): d = list(c); d[a] = c[a] - c[3 + a] + h * (2 * j + 1); d[3 + a] = h; M.append(tuple(d))
            L = M
        for c in L: S.add(tuple(round(v) for v in c[:3]) + tuple(max(1, min(255, int(v + 0.01))) for v in c[3:]))
    n1 += len(S); B = b''.join(struct.pack('<3h3B', *c) for c in sorted(S))
    out.append('"%s":{"X":%s,"B":"%s"}' % (m[1], json.dumps(sorted(set(json.loads(m[2]))), separators=(',', ':')), base64.b64encode(B).decode()))
open(dst, 'w').write('// 자동 생성 (tools/dev/collide-bake → colfix-pack.py). 손대지 말 것\nexport const DATA = {\n' + ',\n'.join(out) + '\n};\n')
print(len(out), '맵', n0, '→', n1)
