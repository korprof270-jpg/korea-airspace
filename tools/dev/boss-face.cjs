// 적 우두머리 홀로그램 얼굴 사진 → strikecomms.js FOE_FACE (data URI). 사용: node tools/dev/boss-face.cjs   (dev 서버 8765)
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage();
  await p.goto("http://localhost:8765/index.html"); await p.waitForFunction(() => window.__game);
  const u = await p.evaluate(async () => {
    const T = await import("/vendor/three.module.min.js"), { buildWarlord } = await import("/js/warlord.js"), W = buildWarlord({}), cv = document.createElement("canvas"), r = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(384, 384, false);
    const s = new T.Scene(), m = new T.ShaderMaterial({ vertexShader: "varying vec3 n,e;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-p.xyz;gl_Position=projectionMatrix*p;}", fragmentShader: "varying vec3 n,e;void main(){vec3 N=normalize(n);float f=pow(1.-abs(dot(N,normalize(e))),1.6),l=.03+.62*max(0.,dot(N,normalize(vec3(-.5,.8,.6))));gl_FragColor=vec4(vec3(1.,.27,.12)*l*l*1.5+vec3(1.,.5,.3)*f*.5,1.);\n#include <colorspace_fragment>\n}" });
    const eye = new T.MeshBasicMaterial({ color: 0xfff0c8 }); W.root.traverse((o) => { if (o.isMesh) { const c = o.material.color, em = o.material.toneMapped === false || (c && Math.max(c.r, c.g, c.b) > 1.2); o.material = em ? eye : m; } });
    s.add(W.root); W.root.updateMatrixWorld(true); const bx = new T.Box3().setFromObject(W.head), c = bx.getCenter(new T.Vector3()), z = bx.getSize(new T.Vector3()).length(), cam = new T.PerspectiveCamera(30, 1, 0.1, 200); cam.position.set(c.x - z * 0.6, c.y + z * 0.12, c.z - z * 1.75); cam.lookAt(c.x, c.y, c.z); r.render(s, cam);
    const o = document.createElement("canvas"); o.width = o.height = 128; const g = o.getContext("2d"); g.fillStyle = "#1c0c0a"; g.fillRect(0, 0, 128, 128); g.drawImage(cv, 0, 0, 128, 128); return o.toDataURL("image/webp", 0.72);
  });
  const f = path.join(__dirname, "../../sim/js/modes/strikecomms.js"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/export const FOE_FACE = "[^"]*"/, `export const FOE_FACE = "${u}"`)); fs.writeFileSync(process.argv[2] || "/tmp/face.webp", Buffer.from(u.split(",")[1], "base64")); console.log("얼굴", u.length, "자"); await b.close();
})();
