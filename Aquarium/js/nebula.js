// =========================================================
// 《星河花樹》造景的 3D 外觀（state.layoutStyle === 'nebula'；花樹流木在其他構圖也能使用）
//   - 花樹流木：骨架來自 config.js 的 App.getBlossomTreeSkeleton（繪製、碰撞、米蝦攀爬共用同一份）
//   - 粉色樹冠：上千片粉色羽狀葉卡片用「單一 draw call」的實例化幾何畫出（是樹葉，不是花），
//     顏色依高度與內外分層（上亮、下深、內部偏暗），並隨水流輕輕搖曳
//   - 落葉：粉色葉片從樹冠緩緩飄落、左右擺盪翻轉，落到底床前淡出；底床與矮珍珠上另有一層靜止的落葉
//   - 星空星雲：只在《星河花樹》把後景霧面換成星空星雲背景貼（canvas 產生），再疊一層閃爍星點
// 掛在 App.Ada3DEngine 上：rebuildValleyHeroWoods 呼叫 buildBlossomTree；rebuildEnvironment3D 結尾呼叫 buildNebulaSky；
// updateThemeLighting 呼叫 tintNebulaBackdrop；syncAndRender 每幀呼叫 updateNebula。
// 全部材質、貼圖都在程式裡產生（不讀本機圖片），雙擊 index.html 用 file:// 開啟也能顯示。
// 樹葉配色參考 00GameDevs「Watercolor Tree 2」（MIT 授權）的 defaultOptions 色票；程式為本專案重新撰寫。
// =========================================================
(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});
  const { state } = App;
  const E = App.Ada3DEngine;
  if (!E || typeof THREE === 'undefined') return;

  // 粉色樹葉色票：以參考作品（Watercolor Tree）的 leafLight／leafMid／leafShadow／glow 為底，受光與中段略加飽和，再加一個淡粉新芽色。
  // 所有樹冠都是粉色羽狀樹葉（不是花）：受光面淡粉、中段粉紫、背光面深洋紅
  const PAL = {
    light: [0xf4, 0xae, 0xda],
    mid: [0xe2, 0x8c, 0xc0],
    shadow: [0x90, 0x31, 0x59],
    glow: [0xfb, 0xcb, 0xf4],
    accent: [0xfa, 0xc8, 0xe6]
  };
  const PETAL_TINTS = [[0xee, 0xb7, 0xe2], [0xe1, 0xa8, 0xcc], [0xc0, 0x6a, 0x98], [0xf8, 0xd4, 0xec]];
  // 星空背景貼在三種光溫下的色調、不透明度與星點亮度
  const SKY_TINT = {
    solar: { color: 0xffffff, opacity: 0.97, stars: 0.9 },
    golden: { color: 0xffdcc4, opacity: 0.93, stars: 0.7 },
    moon: { color: 0xc4d0ff, opacity: 0.96, stars: 1.0 }
  };
  const GLOW_AMT = { solar: 0.07, golden: 0.1, moon: 0.34 };

  // ---------------- 著色器 ----------------
  // three.js 會在前面補上 modelMatrix／modelViewMatrix／projectionMatrix 與 position／uv 等宣告
  const CANOPY_VS = `
uniform float uTime;
uniform float uSway;
attribute vec3 aOffset;
attribute vec4 aQuat;
attribute float aScale;
attribute vec3 aColor;
attribute float aPhase;
varying vec2 vUv;
varying vec3 vColor;
varying vec3 vNormalW;
varying float vDepth;
varying float vFacing;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p = qrot(aQuat, position * aScale);
  vec3 nl = qrot(aQuat, vec3(0.0, 0.0, 1.0));
  // 水流讓樹冠輕輕搖曳：相鄰花片的相位接近，看起來是一整團在擺
  float ph = uTime * 0.8 + aPhase;
  vec3 sway = vec3(sin(ph), 0.35 * sin(ph * 1.31 + 1.7), 0.6 * cos(ph * 0.87)) * uSway;
  vec4 mv = modelViewMatrix * vec4(aOffset + p + sway, 1.0);
  gl_Position = projectionMatrix * mv;
  vUv = uv;
  vColor = aColor;
  vNormalW = normalize((modelMatrix * vec4(nl, 0.0)).xyz);
  // 側面朝向鏡頭的花片會被壓成細線，片元著色器裡直接捨棄（空隙由周圍的花片補滿）
  vec3 nv = normalize((modelViewMatrix * vec4(nl, 0.0)).xyz);
  vFacing = abs(dot(nv, normalize(-mv.xyz)));
  vDepth = -mv.z;
}`;

  const CANOPY_FS = `
uniform sampler2D uMap;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uFillDir;
uniform vec3 uFillColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uGlow;
uniform float uGlowAmt;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec2 vUv;
varying vec3 vColor;
varying vec3 vNormalW;
varying float vDepth;
varying float vFacing;
void main() {
  if (vFacing < 0.2) discard;
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.42) discard;
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  vec3 albedo = vColor * tex.rgb;
  // 底床反光偏青灰，乘上粉紅會發灰；樹冠下緣改用一半天光，保持粉紫色
  vec3 amb = mix(mix(uGroundColor, uSkyColor, 0.45), uSkyColor, n.y * 0.5 + 0.5);
  // 花瓣很薄，背光面也會透光：用 wrap lighting 取代一般的 N·L，再加一點固定的透光
  float sunK = max(0.0, (dot(n, uSunDir) + 0.5) / 1.5);
  float fillK = max(0.0, (dot(n, uFillDir) + 0.5) / 1.5);
  vec3 col = albedo * (amb * 0.4 + uSunColor * (sunK * 0.4 + 0.1) + uFillColor * fillK * 0.18);
  col += uGlow * uGlowAmt * tex.rgb;
  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
  gl_FragColor = vec4(mix(col, uFogColor, clamp(fogF, 0.0, 1.0)), 1.0);
}`;

  const PETAL_VS = `
uniform float uTime;
uniform vec2 uDrift;
attribute vec3 aStart;
attribute vec4 aFall;
attribute float aSize;
attribute vec3 aTint;
varying vec2 vUv;
varying vec3 vTint;
varying vec3 vNormalW;
varying float vAlpha;
varying float vDepth;
mat3 rotXYZ(vec3 a) {
  float cx = cos(a.x), sx = sin(a.x), cy = cos(a.y), sy = sin(a.y), cz = cos(a.z), sz = sin(a.z);
  return mat3(cy * cz, cy * sz, -sy,
              sx * sy * cz - cx * sz, sx * sy * sz + cx * cz, sx * cy,
              cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy);
}
void main() {
  float seed = aFall.w;
  vec3 p;
  mat3 R;
  float alpha = 1.0;
  if (aFall.y > 0.0) {
    // 飄落中的葉片：每片有自己的週期與起始相位，落到底床前淡出、再從樹冠重新出發
    float t = fract(aFall.z + uTime * aFall.y);
    float swing = sin(t * 18.85 + seed * 6.283);
    p = aStart + vec3(swing * 9.0 + uDrift.x * t,
                      -aFall.x * t,
                      cos(t * 12.57 + seed * 4.0) * 6.0 + uDrift.y * t);
    R = rotXYZ(vec3(t * 9.0 + seed * 6.0, t * 5.0 + seed * 3.0, swing * 0.9));
    alpha = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.88, 1.0, t));
  } else {
    // 已經落在底床上的葉片：平躺、方向隨機
    p = aStart;
    R = rotXYZ(vec3(1.5708 + (seed - 0.5) * 0.5, seed * 6.283, 0.0));
  }
  vec4 mv = modelViewMatrix * vec4(p + R * (position * aSize), 1.0);
  gl_Position = projectionMatrix * mv;
  vUv = uv;
  vTint = aTint;
  vNormalW = normalize((modelMatrix * vec4(R * vec3(0.0, 0.0, 1.0), 0.0)).xyz);
  vAlpha = alpha;
  vDepth = -mv.z;
}`;

  const PETAL_FS = `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uGlow;
uniform float uGlowAmt;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec2 vUv;
varying vec3 vTint;
varying vec3 vNormalW;
varying float vAlpha;
varying float vDepth;
void main() {
  // 葉片輪廓：兩端尖、中間寬的柳葉形
  vec2 q = vUv * 2.0 - 1.0;
  float yy = q.y * 0.5 + 0.5;
  float halfW = 0.62 * pow(max(0.0, sin(yy * 3.14159)), 0.8);
  if (abs(q.x) > halfW) discard;
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  vec3 amb = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
  float sunK = max(0.0, (dot(n, uSunDir) + 0.6) / 1.6);
  // 粉色葉面，中央一條略深的主脈
  vec3 albedo = vTint * (1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.07, abs(q.x))));
  vec3 col = albedo * (amb * 0.45 + uSunColor * sunK * 0.42) + uGlow * uGlowAmt * 0.8;
  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
  gl_FragColor = vec4(mix(col, uFogColor, clamp(fogF, 0.0, 1.0)), vAlpha);
}`;

  // 閃爍光點：樹冠裡的微光與後景的星點共用
  const SPARK_VS = `
uniform float uTime;
uniform float uFocal;
uniform float uLift;
attribute vec3 aColor;
attribute float aSize;
attribute float aSeed;
varying vec3 vColor;
varying float vTw;
void main() {
  vec3 p = position;
  p.y += sin(uTime * 0.4 + aSeed * 31.0) * uLift;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.5 + 0.5 * sin(uTime * (0.9 + fract(aSeed * 7.3) * 1.8) + aSeed * 43.0);
  vTw = 0.25 + 0.75 * tw * tw;
  vColor = aColor;
  gl_PointSize = max(1.0, aSize * uFocal / max(1.0, -mv.z));
}`;

  const SPARK_FS = `
uniform float uOpacity;
varying vec3 vColor;
varying float vTw;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 6.0);
  float spikes = max(0.0, 1.0 - abs(q.x) * 8.0) * max(0.0, 1.0 - abs(q.y))
               + max(0.0, 1.0 - abs(q.y) * 8.0) * max(0.0, 1.0 - abs(q.x));
  float a = (core + spikes * 0.35) * vTw * uOpacity;
  gl_FragColor = vec4(vColor, a);
}`;

  const N = (E.nebula = {
    uniforms: null,
    canopyMat: null,
    petalMat: null,
    moteMat: null,
    starMat: null,
    leafTex: null,
    leafMat: null,
    skyTex: null,
    barkMat: null,
    twigMat: null,
    treeGeos: [],
    treeMats: [],
    time: 0,
    shaders: { CANOPY_VS, CANOPY_FS, PETAL_VS, PETAL_FS, SPARK_VS, SPARK_FS }
  });

  // 固定種子的亂數（同一棵樹每次重建長得一樣）
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const mix3 = (a, b, t, out) => {
    out[0] = (a[0] + (b[0] - a[0]) * t) / 255;
    out[1] = (a[1] + (b[1] - a[1]) * t) / 255;
    out[2] = (a[2] + (b[2] - a[2]) * t) / 255;
    return out;
  };
  const hashKey = (s) => {
    let h = 7;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997;
    return h / 97;
  };

  // ---------------- 共用 uniform 與材質（第一次用到才建立） ----------------
  function ensureMaterials() {
    if (N.uniforms) return;
    N.uniforms = {
      uTime: { value: 0 },
      uSway: { value: 0.7 },
      uDrift: { value: new THREE.Vector2(5, 2) },
      uMap: { value: getLeafTexture() },
      uSunDir: { value: new THREE.Vector3(0.35, 0.8, 0.46) },
      uSunColor: { value: new THREE.Color(1.5, 1.5, 1.5) },
      uFillDir: { value: new THREE.Vector3(-0.7, 0.45, -0.58) },
      uFillColor: { value: new THREE.Color(0.4, 0.5, 0.48) },
      uSkyColor: { value: new THREE.Color(1.1, 1.1, 1.1) },
      uGroundColor: { value: new THREE.Color(0.3, 0.38, 0.35) },
      uGlow: { value: new THREE.Color(PAL.glow[0] / 255, PAL.glow[1] / 255, PAL.glow[2] / 255) },
      uGlowAmt: { value: 0.08 },
      uFogColor: { value: new THREE.Color(0x8cc9c4) },
      uFogDensity: { value: 0.0003 },
      uFocal: { value: 900 }
    };
    const U = N.uniforms;
    N.canopyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: U.uTime, uSway: U.uSway, uMap: U.uMap,
        uSunDir: U.uSunDir, uSunColor: U.uSunColor, uFillDir: U.uFillDir, uFillColor: U.uFillColor,
        uSkyColor: U.uSkyColor, uGroundColor: U.uGroundColor, uGlow: U.uGlow, uGlowAmt: U.uGlowAmt,
        uFogColor: U.uFogColor, uFogDensity: U.uFogDensity
      },
      vertexShader: CANOPY_VS,
      fragmentShader: CANOPY_FS,
      side: THREE.DoubleSide
    });
    N.leafMat = N.canopyMat; // 所有樹冠都是同一種粉色羽狀葉
    N.petalMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: U.uTime, uDrift: U.uDrift,
        uSunDir: U.uSunDir, uSunColor: U.uSunColor, uSkyColor: U.uSkyColor, uGroundColor: U.uGroundColor,
        uGlow: U.uGlow, uGlowAmt: U.uGlowAmt, uFogColor: U.uFogColor, uFogDensity: U.uFogDensity
      },
      vertexShader: PETAL_VS,
      fragmentShader: PETAL_FS,
      side: THREE.DoubleSide,
      transparent: true
    });
    const sparkMat = (opacity, lift) => new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uFocal: U.uFocal, uOpacity: { value: opacity }, uLift: { value: lift } },
      vertexShader: SPARK_VS,
      fragmentShader: SPARK_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    N.moteMat = sparkMat(0.75, 2.5);
    N.starMat = sparkMat(0.9, 0);
  }

  // 樹皮：沿用主景流木的木紋貼圖，換成偏灰紫的色調，襯托粉紅樹冠
  function getBarkMats(engine) {
    if (!N.barkMat) {
      N.barkMat = engine.getDriftwoodMaterial('main').clone();
      N.barkMat.color.setHex(0xa48c98);
      N.twigMat = engine.getDriftwoodMaterial('weathered').clone();
      N.twigMat.color.setHex(0xc2b0ba);
    }
    return N.barkMat;
  }

  // ---------------- 程序產生的貼圖 ----------------
  // 羽狀葉貼圖：一根細主脈兩側排滿細小的羽片（像羽毛莫絲），白到淺灰，實際的粉色由每片葉卡的顏色相乘
  function getLeafTexture() {
    if (N.leafTex) return N.leafTex;
    const S = 256;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d');
    const R = rng(311);
    const frond = (x, y, len, ang, w) => {
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.strokeStyle = '#f2f2f2';
      g.lineWidth = Math.max(1.2, w * 0.16);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.5, -len * 0.06, len, 0);
      g.stroke();
      // 兩側的羽片：越往尖端越短
      const n = Math.round(len / (w * 0.42));
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const px = len * t;
        const py = -len * 0.06 * Math.sin(t * Math.PI);
        const L = w * (1.05 - t * 0.75) * (0.85 + R() * 0.3);
        for (const sgn of [-1, 1]) {
          const grd = g.createLinearGradient(px, py, px + L * 0.5, py + sgn * L);
          grd.addColorStop(0, '#ffffff');
          grd.addColorStop(1, '#f4f4f4');
          g.fillStyle = grd;
          g.beginPath();
          g.ellipse(px + L * 0.28, py + sgn * L * 0.42, L * 0.2, L * 0.5, sgn * 0.55, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.restore();
    };
    // 中央一根長羽葉，左右各兩根較短的，排成扇形
    const fan = [[-0.55, 0.72, 15], [-0.25, 0.86, 17], [0, 1, 19], [0.25, 0.86, 17], [0.55, 0.72, 15]];
    for (const [a, k, w] of fan) frond(128 - Math.sin(a) * 6, 236, 218 * k, -Math.PI / 2 + a, w);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    N.leafTex = tex;
    return tex;
  }

  // 星空星雲背景貼：深藍夜空、從左下斜向右上的粉紫星雲帶、暗塵帶與星點（亮核放在右上，避開樹冠與水草）
  function getSkyTexture() {
    if (N.skyTex) return N.skyTex;
    const W = 1024;
    const Hh = 512;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = Hh;
    const g = c.getContext('2d');
    const R = rng(20261208);
    const bg = g.createLinearGradient(0, 0, 0, Hh);
    bg.addColorStop(0, '#02051a');
    bg.addColorStop(0.45, '#071237');
    bg.addColorStop(0.8, '#0d1d55');
    bg.addColorStop(1, '#152a6a');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, Hh);

    const band = (t) => ({ x: W * (-0.05 + t * 1.1), y: Hh * (0.8 - t * 0.52 + Math.sin(t * 5.2) * 0.05) });
    const blob = (x, y, rad, rgb, a) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(${rgb},${a})`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    };
    // 星雲帶：粉、紫、藍紫的柔光團層層疊加
    const NEB = ['255,111,181', '196,90,216', '150,96,240', '255,166,217', '196,90,216', '255,128,190', '110,150,255'];
    g.globalCompositeOperation = 'screen';
    for (let i = 0; i < 340; i++) {
      const t = R();
      const p = band(t);
      const off = (R() - 0.5) * Hh * 0.4 * (0.4 + R());
      blob(p.x + (R() - 0.5) * 60, p.y + off, 18 + R() * R() * 120, NEB[(R() * NEB.length) | 0], 0.025 + R() * 0.06 * (0.5 + t));
    }
    // 星雲亮核（右上）
    for (let i = 0; i < 6; i++) {
      const p = band(0.56 + R() * 0.3);
      blob(p.x + (R() - 0.5) * 80, p.y + (R() - 0.5) * 40, 70 + R() * 90, i % 2 ? '255,196,232' : '236,150,255', 0.08 + R() * 0.06);
    }
    // 暗塵帶：沿星雲帶中線偏下，切出層次
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 110; i++) {
      const t = R();
      const p = band(t);
      blob(p.x + (R() - 0.5) * 50, p.y + Hh * 0.03 + (R() - 0.5) * Hh * 0.08, 10 + R() * 36, '4,6,26', 0.12 + R() * 0.16);
    }
    // 星點：星雲帶附近較密
    for (let i = 0; i < 1900; i++) {
      const x = R() * W;
      const y = R() * Hh;
      const near = Math.abs(y - band(x / W * 0.909 + 0.045).y) < Hh * 0.2;
      if (!near && R() < 0.45) continue;
      const s = 0.35 + Math.pow(R(), 3) * 1.5;
      const tone = R();
      const rgb = tone < 0.7 ? '255,255,255' : (tone < 0.88 ? '200,220,255' : '255,214,236');
      g.fillStyle = `rgba(${rgb},${0.35 + R() * 0.65})`;
      g.beginPath();
      g.arc(x, y, s, 0, Math.PI * 2);
      g.fill();
    }
    // 亮星：柔光加十字光芒
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const x = R() * W;
      const y = R() * Hh * 0.8;
      const len = 4 + R() * 7;
      blob(x, y, len * 0.9, i % 3 ? '220,230,255' : '255,200,235', 0.3);
      g.strokeStyle = 'rgba(255,255,255,0.4)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(x - len, y);
      g.lineTo(x + len, y);
      g.moveTo(x, y - len);
      g.lineTo(x, y + len);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    N.skyTex = tex;
    return tex;
  }

  // ---------------- 實例化幾何 ----------------
  // 不用 InstancedMesh：自己宣告每片的屬性（位置、旋轉、大小、顏色），著色器完全掌握
  function instancedQuad(count, attrs) {
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setIndex(base.index);
    geo.setAttribute('position', base.attributes.position);
    geo.setAttribute('normal', base.attributes.normal);
    geo.setAttribute('uv', base.attributes.uv);
    for (const [name, arr, size] of attrs) geo.setAttribute(name, new THREE.InstancedBufferAttribute(arr, size));
    geo.instanceCount = count;
    N.treeGeos.push(geo, base);
    return geo;
  }

  // 沿著折線（骨架控制點）取 t 位置的點
  function polyPoint(pts, t, out) {
    const n = pts.length - 1;
    const f = Math.max(0, Math.min(0.9999, t)) * n;
    const i = Math.floor(f);
    const k = f - i;
    const a = pts[i];
    const b = pts[i + 1];
    out[0] = a[0] + (b[0] - a[0]) * k;
    out[1] = a[1] + (b[1] - a[1]) * k;
    out[2] = a[2] + (b[2] - a[2]) * k;
    return out;
  }

  // 樹冠：每個葉團是一個扁橢球，葉片大多分布在外殼（裡面看不到），朝外、帶一點亂數。全部是粉色羽狀葉。
  // kind = 'flower'（拱木與開展花樹的大葉團）或 'leaf'（盆景樹一層層平展的小葉團）；沒有這類葉團時回傳 null
  function buildCanopy(T, seed, kind) {
    const leaf = kind === 'leaf';
    const P = PAL;
    const R = rng((leaf ? 2027 : 1013) + seed * 97);
    const cards = [];
    const col = [0, 0, 0];
    const pushCard = (x, y, z, nx, ny, nz, size, light, phaseJit) => {
      // 從 +Z 轉到法線 n 的四元數，再繞自身 Z 軸隨機轉一個角度
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      let qx, qy, qz, qw;
      if (nz < -0.9999) { qx = 1; qy = 0; qz = 0; qw = 0; } else {
        qx = -ny; qy = nx; qz = 0; qw = 1 + nz;
        const ql = Math.hypot(qx, qy, qz, qw);
        qx /= ql; qy /= ql; qz /= ql; qw /= ql;
      }
      const tw = R() * Math.PI;
      const sz = Math.sin(tw), cz = Math.cos(tw);
      // q * (0,0,sz,cz)
      const rx = qx * cz + qy * sz;
      const ry = qy * cz - qx * sz;
      const rz = qw * sz + qz * cz;
      const rw = qw * cz - qz * sz;
      // 顏色：上亮下深；偶爾一片淡粉新芽或發光的粉白
      const L = Math.max(0, Math.min(1, light));
      if (L < 0.5) mix3(P.shadow, P.mid, L / 0.5, col);
      else mix3(P.mid, P.light, (L - 0.5) / 0.5, col);
      const roll = R();
      if (roll < 0.07) mix3(col.map((v) => v * 255), P.accent, 0.75, col);
      else if (roll < 0.12 && L > 0.6) mix3(PAL.light, PAL.glow, 0.8, col);
      cards.push(x, y, z, rx, ry, rz, rw, size, col[0], col[1], col[2], x * 0.035 + z * 0.05 + phaseJit);
    };

    for (const b of T.blooms) {
      if ((b.kind || 'flower') !== kind) continue;
      const k = b.r / T.R0;
      const n = Math.round((leaf ? 460 : 520) * k * k);
      const rx = b.r * 1.3, ry = b.r * (b.flat || 0.7), rz = b.r * 1.05;
      for (let i = 0; i < n; i++) {
        const u = R() * 2 - 1;
        const th = R() * Math.PI * 2;
        const sq = Math.sqrt(1 - u * u);
        const dx = sq * Math.cos(th), dy = u, dz = sq * Math.sin(th);
        const rr = 0.3 + 0.7 * Math.pow(R(), 0.45);
        const light = 0.46 + 0.5 * dy * rr + 0.32 * (rr - 0.65) + (R() - 0.5) * 0.22;
        pushCard(
          b.x + dx * rx * rr, b.y + dy * ry * rr, b.z + dz * rz * rr,
          // 盆景葉團一層層平展：葉卡多半朝上
          dx + (R() - 0.5) * 0.9, dy + (leaf ? 1.1 : 0.3) + (R() - 0.5) * 0.9, dz + 0.35 + (R() - 0.5) * 0.9,
          T.R0 * (leaf ? 0.26 + R() * 0.14 : 0.36 + R() * 0.2), light, R() * 0.6
        );
      }
    }
    // 沿著枝條也長一些羽葉，把枝幹和葉團連起來（拱木沿整段拱身長）
    const p = [0, 0, 0];
    for (const br of T.branches) {
      if (br.deco !== kind) continue;
      const isMain = br.key === 'main';
      const m = isMain ? (leaf ? 0 : 110) : (br.phys ? 16 : (leaf ? 12 : 10));
      const t0 = isMain ? 0.25 : 0.5;
      for (let i = 0; i < m; i++) {
        const t = t0 + R() * (1 - t0);
        polyPoint(br.pts, t, p);
        // 粗的拱身：葉片貼在樹皮上緣（往上推一個半徑），像一層粉色的莫絲
        const lift = isMain ? (br.r0 + (br.r1 - br.r0) * Math.pow(t, 0.82)) * 0.8 : 3;
        pushCard(
          p[0] + (R() - 0.5) * 12, p[1] + lift + R() * 6, p[2] + (R() - 0.5) * 12,
          R() - 0.5, 0.6 + R() * 0.4, R() - 0.5,
          T.R0 * (0.24 + R() * 0.14), 0.45 + R() * 0.4, R() * 0.6
        );
      }
    }

    const count = cards.length / 12;
    if (!count) return null;
    const aOffset = new Float32Array(count * 3);
    const aQuat = new Float32Array(count * 4);
    const aScale = new Float32Array(count);
    const aColor = new Float32Array(count * 3);
    const aPhase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const o = i * 12;
      aOffset.set([cards[o], cards[o + 1], cards[o + 2]], i * 3);
      aQuat.set([cards[o + 3], cards[o + 4], cards[o + 5], cards[o + 6]], i * 4);
      aScale[i] = cards[o + 7];
      aColor.set([cards[o + 8], cards[o + 9], cards[o + 10]], i * 3);
      aPhase[i] = cards[o + 11];
    }
    const geo = instancedQuad(count, [
      ['aOffset', aOffset, 3], ['aQuat', aQuat, 4], ['aScale', aScale, 1], ['aColor', aColor, 3], ['aPhase', aPhase, 1]
    ]);
    const mesh = new THREE.Mesh(geo, N.canopyMat);
    mesh.frustumCulled = false; // 位置都在著色器裡，幾何本身的包圍球不準
    mesh.name = leaf ? 'leafCanopy' : 'blossomCanopy';
    return mesh;
  }

  // 粉色落葉：飄落中的（會循環）＋已落在底床上的（靜止）
  function buildPetals(T, vw, seed) {
    const R = rng(4049 + seed * 131);
    const sc = vw.scale || 1;
    const c = Math.cos(vw.rot || 0), s = Math.sin(vw.rot || 0);
    const tl = state.tankLeft + 8, tr = state.tankRight - 8;
    const hz = (state.halfDepth || 220) - 8;
    // 區域座標 → 世界座標，查底床高度，再換回區域座標的 y
    const groundLocalY = (lx, lz) => {
      const wx = vw.x + (lx * c + lz * s) * sc;
      const wz = vw.z + (-lx * s + lz * c) * sc;
      if (wx < tl || wx > tr || wz < -hz || wz > hz) return null;
      const lift = App.getSandMix(wx, wz) > 0.3 ? 0.6 : 6 + R() * 3; // 矮珍珠上的落葉擱在草葉上
      return (vw.y - (App.getSubstrateY(wx, wz) - lift)) / sc;
    };
    // 粉色落葉：大葉團多的開展花樹落得多一些，拱木造型少一些
    const flowers = T.blooms.filter((b) => (b.kind || 'flower') === 'flower');
    if (!flowers.length) return null;
    const FALLING = flowers.length >= 10 ? 64 : 44;
    const RESTING = flowers.length >= 10 ? 150 : 110;
    const aStart = [];
    const aFall = [];
    const aSize = [];
    const aTint = [];
    const tint = () => {
      const t = PETAL_TINTS[(R() * PETAL_TINTS.length) | 0];
      aTint.push(t[0] / 255, t[1] / 255, t[2] / 255);
    };
    let tries = 0;
    while (aSize.length < FALLING && tries++ < FALLING * 6) {
      const b = flowers[(R() * flowers.length) | 0];
      const lx = b.x + (R() - 0.5) * b.r * 2.2;
      const lz = b.z + (R() - 0.5) * b.r * 1.8;
      const ly = b.y - b.r * 0.35 * R();
      const gy = groundLocalY(lx, lz);
      if (gy === null || ly - gy < 20) continue;
      aStart.push(lx, ly, lz);
      aFall.push(ly - gy, 1 / (16 + R() * 12), R(), R());
      aSize.push(5.5 + R() * 2.5);
      tint();
    }
    const nFalling = aSize.length;
    tries = 0;
    while (aSize.length < nFalling + RESTING && tries++ < RESTING * 6) {
      const b = flowers[(R() * flowers.length) | 0];
      const lx = b.x + (R() - 0.5) * b.r * 3.0;
      const lz = b.z + (R() - 0.5) * b.r * 3.4 + 20;
      const gy = groundLocalY(lx, lz);
      if (gy === null) continue;
      aStart.push(lx, gy, lz);
      aFall.push(0, 0, 0, R());
      aSize.push(5 + R() * 2.5);
      tint();
    }
    const count = aSize.length;
    const geo = instancedQuad(count, [
      ['aStart', new Float32Array(aStart), 3], ['aFall', new Float32Array(aFall), 4],
      ['aSize', new Float32Array(aSize), 1], ['aTint', new Float32Array(aTint), 3]
    ]);
    const mesh = new THREE.Mesh(geo, N.petalMat);
    mesh.frustumCulled = false;
    mesh.name = 'blossomPetals';
    return mesh;
  }

  // 樹冠裡的微光
  function buildMotes(T, seed) {
    const R = rng(911 + seed * 53);
    const n = 52;
    const pos = new Float32Array(n * 3);
    const colA = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const seedA = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const b = T.blooms[(R() * T.blooms.length) | 0];
      pos[i * 3] = b.x + (R() - 0.5) * b.r * 2.8;
      pos[i * 3 + 1] = b.y + (R() - 0.6) * b.r * 1.6;
      pos[i * 3 + 2] = b.z + (R() - 0.3) * b.r * 2.4;
      const g = R() < 0.7 ? PAL.glow : [255, 246, 252];
      colA[i * 3] = g[0] / 255;
      colA[i * 3 + 1] = g[1] / 255;
      colA[i * 3 + 2] = g[2] / 255;
      size[i] = 2.4 + R() * 2.8;
      seedA[i] = R();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colA, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 1));
    N.treeGeos.push(geo);
    const pts = new THREE.Points(geo, N.moteMat);
    pts.frustumCulled = false;
    pts.name = 'blossomMotes';
    return pts;
  }

  // ---------------- 對外介面 ----------------
  E.disposeBlossomTrees = function disposeBlossomTrees() {
    for (const g of N.treeGeos) g.dispose();
    for (const m of N.treeMats) m.dispose();
    N.treeGeos.length = 0;
    N.treeMats.length = 0;
  };

  // 建一棵花樹（回傳區域座標的 Group；位置、縮放、旋轉由 rebuildValleyHeroWoods 套用）
  E.buildBlossomTree = function buildBlossomTree(vw, vIdx) {
    ensureMaterials();
    const T = App.getBlossomTreeSkeleton(vw);
    const g = new THREE.Group();
    g.name = 'blossomTree';
    const bark = getBarkMats(this);
    const seedBase = vIdx * 5.1 + 2.3;
    const v = (p) => new THREE.Vector3(p[0], p[1], p[2]);
    for (const br of T.branches) {
      const thin = !br.phys;
      // 與 config.js 攀爬、碰撞相同的均勻 Catmull-Rom（three.js 預設是 centripetal，曲線會略有不同）
      const curve = new THREE.CatmullRomCurve3(br.pts.map(v), false, 'catmullrom', 0.5);
      const geo = this.createGnarledWoodGeo(
        curve,
        thin ? 10 : (br.key === 'main' ? (br.pts.length > 5 ? 56 : 30) : 22),
        br.r0, br.r1,
        thin ? 7 : (br.key === 'main' ? 15 : 12),
        seedBase + hashKey(br.key)
      );
      N.treeGeos.push(geo);
      g.add(new THREE.Mesh(geo, thin ? N.twigMat : bark));
    }
    // 樹根與枝幹上的莫絲，讓流木像在水裡長了很久
    const mainPts = T.byKey.main.pts;
    let pads;
    if (vw.shape === 'arch') {
      // 參考圖：莫絲沿著拱木背面一路附生，斜倚流木中段、根塊上也各一團
      const mp = (i, r, n) => {
        const k = Math.pow(i / (mainPts.length - 1), 0.82);
        const rb = T.byKey.main.r0 + (T.byKey.main.r1 - T.byKey.main.r0) * k;
        return [mainPts[i][0], mainPts[i][1] + rb * 0.7, mainPts[i][2] + 2, r, n];
      };
      const rp = T.byKey.reach.pts, r3 = T.byKey.root3.pts;
      pads = [
        [0, 8, 8, 15, 14], mp(1, 11, 10), mp(2, 10, 9), mp(4, 9, 9), mp(6, 8, 8),
        [rp[1][0], rp[1][1] + 9, rp[1][2] + 2, 10, 9], [r3[1][0], r3[1][1] + 6, r3[1][2], 10, 9]
      ];
    } else {
      const fork = mainPts[mainPts.length - 1];
      pads = [
        [0, 6, 6, 15, 14],
        [fork[0], fork[1] + 2, fork[2] + 2, 11, 10],
        [-20 * T.dir, 4, 18, 10, 9]
      ];
    }
    pads.forEach((pd, i) => {
      const tuft = this.createMossCushionTuft(pd[3], pd[4], seedBase + i * 3.7);
      tuft.position.set(pd[0], pd[1], pd[2]);
      tuft.traverse((o) => {
        if (o.geometry) N.treeGeos.push(o.geometry);
        if (o.material && !Array.isArray(o.material)) N.treeMats.push(o.material);
      });
      g.add(tuft);
    });
    for (const part of [buildCanopy(T, vIdx, 'flower'), buildCanopy(T, vIdx, 'leaf'), buildPetals(T, vw, vIdx)]) {
      if (part) g.add(part);
    }
    g.add(buildMotes(T, vIdx));
    return g;
  };

  // 《星河花樹》才把後景換成星空星雲；其他構圖維持原本的霧面後景
  E.buildNebulaSky = function buildNebulaSky() {
    const grp = this.rimlessTankGroup;
    const mist = grp && grp.getObjectByName('mistBackdrop');
    if (!mist) return;
    const on = state.layoutStyle === 'nebula';
    mist.userData.nebula = on;
    if (!on) return;
    ensureMaterials();
    // 背景貼等比例填滿後玻璃（直式手機只取中段偏右、星雲最亮的那一塊），星點不會被拉長
    const sky = getSkyTexture();
    const aspect = (state.tankRight - state.tankLeft) / Math.max(1, state.tankBottom - state.tankTop);
    if (aspect < 2) {
      const rx = aspect / 2;
      sky.repeat.set(rx, 1);
      sky.offset.set((1 - rx) * 0.62, 0);
    } else {
      const ry = 2 / aspect;
      sky.repeat.set(1, ry);
      sky.offset.set(0, (1 - ry) * 0.5);
    }
    mist.material.map = sky;
    mist.material.needsUpdate = true;

    // 星點：貼在後玻璃內側一點點，會被水草與樹冠擋住
    const R = rng(3301);
    const n = 180;
    const tl = state.tankLeft + 4, tw = state.tankRight - state.tankLeft - 8;
    const yTop = -state.tankTop, th = state.tankBottom - state.tankTop;
    const z = -(state.halfDepth || 220) + 1.5;
    const pos = new Float32Array(n * 3);
    const colA = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const seedA = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = tl + R() * tw;
      pos[i * 3 + 1] = yTop - R() * th * 0.86;
      pos[i * 3 + 2] = z;
      const tone = R();
      const rgb = tone < 0.65 ? [1, 1, 1] : (tone < 0.85 ? [0.8, 0.87, 1] : [1, 0.84, 0.93]);
      colA.set(rgb, i * 3);
      size[i] = R() < 0.06 ? 3.0 + R() * 1.6 : 1.0 + R() * 1.2;
      seedA[i] = R();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colA, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 1));
    const stars = new THREE.Points(geo, N.starMat);
    stars.frustumCulled = false;
    stars.name = 'nebulaStars';
    grp.add(stars); // rimlessTankGroup 每次重建都會清空並釋放幾何
  };

  // 每幀由 updateThemeLighting 呼叫：背景貼依光溫調色；繞到缸後方時跟著原本的後景一起淡出
  E.tintNebulaBackdrop = function tintNebulaBackdrop(mist, mode, frontVisibility) {
    const t = SKY_TINT[mode] || SKY_TINT.solar;
    mist.material.color.setHex(t.color);
    mist.material.opacity = t.opacity * frontVisibility;
    if (N.starMat) N.starMat.uniforms.uOpacity.value = t.stars * frontVisibility;
  };

  // 每幀更新：時間、水流、光源與霧（不配置新物件）
  E.updateNebula = function updateNebula() {
    const U = N.uniforms;
    if (!U) return;
    // 減少動態：樹冠不擺、落葉停在半空、星點不閃
    if (!App.reducedMotion) N.time = state.time;
    U.uTime.value = N.time;
    const flow = state.flowOn !== false;
    U.uSway.value = flow ? 1.5 : 0.6;
    U.uDrift.value.set(flow ? 16 : 4, flow ? 6 : 2);
    if (this.sunLight) {
      U.uSunDir.value.copy(this.sunLight.position).normalize();
      U.uSunColor.value.copy(this.sunLight.color).multiplyScalar(this.sunLight.intensity);
    }
    if (this.fillLight) {
      U.uFillDir.value.copy(this.fillLight.position).normalize();
      U.uFillColor.value.copy(this.fillLight.color).multiplyScalar(this.fillLight.intensity);
    }
    if (this.hemiLight) {
      U.uSkyColor.value.copy(this.hemiLight.color).multiplyScalar(this.hemiLight.intensity);
      U.uGroundColor.value.copy(this.hemiLight.groundColor).multiplyScalar(this.hemiLight.intensity);
    }
    if (this.scene && this.scene.fog) {
      U.uFogColor.value.copy(this.scene.fog.color);
      U.uFogDensity.value = this.scene.fog.density;
    }
    U.uGlowAmt.value = GLOW_AMT[state.lightMode] || GLOW_AMT.solar;
    if (this.renderer && this.camera) {
      U.uFocal.value = (this.renderer.domElement.height * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360);
    }
  };
})();
