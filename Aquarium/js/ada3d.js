(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});
  const { state, LIGHT_THEMES } = App;

  // 裝置效能分級與 PixelRatio 上限保護（桌面端上限 2.0，行動端上限 1.5，降低高解析度螢幕 GPU 頻寬與顯存壓力）
  App.isMobileDevice = function isMobileDevice() {
    const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const ua = (navigator && navigator.userAgent) || '';
    const lowMem = typeof navigator !== 'undefined' && typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4;
    return coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || lowMem;
  };
  App.getOptimalPixelRatio = function getOptimalPixelRatio() {
    const cap = App.isMobileDevice() ? 1.5 : 2.0;
    return Math.min(window.devicePixelRatio || 1, cap);
  };

  App.Ada3DEngine = {
    enabled: false,
    scene: null,
    camera: null,
    renderer: null,
    hemiLight: null,
    sunLight: null,
    fillLight: null,

    deskGroup: null,
    deskMesh: null,
    walnutTex: null,
    concreteTex: null,

    rimlessTankGroup: null,
    terrainMesh: null,
    terrainMat: null,
    soilTex: null,
    sandTex: null,
    seiryuTex: null,
    woodAlbedoTex: null,
    woodBumpTex: null,
    woodMatCache: new Map(),
    rotalaStemTex: null,
    mossFrondTex: null,
    ricciaTipTex: null,
    broadleafTexCache: new Map(),
    monocotBladeTex: null,
    vineLeafGeo: null,
    vineLeafMat: null,

    waterSurfaceMesh: null,
    waterSurfaceMat: null,
    sunShaftGroup: null,
    rockGroup: null,
    valleyWoodGroup: null,
    carpetGroup: null,
    epiphyteGroup: null,
    pebbleGroup: null,
    bgPlantGroup: null,
    bgPlantBlades: [],
    stemSwayList: [],

    trayMesh: null,
    lilyPipeMesh: null,
    meshGuardTex: null,
    diffuserMesh: null,

    meshes: new Map(),
    decorMeshes: new Map(),
    pelletMeshes: [],
    bubbleMeshes: [],
    moltMeshes: [],
    pelletInstancedMesh: null,
    bubbleInstancedMesh: null,
    _activeDecorIds: new Set(),
    _activeShrimpIds: new Set(),
    _projVec: null,
    _rayVec: null,
    _rayDir: null,

    pelletGeo: null,
    pelletMat: null,
    bubbleGeo: null,
    bubbleMat: null,
    moltGeo: null,
    moltMat: null,
    shadowDiscGeo: null,
    shadowDiscMat: null,

    carapaceMatCache: new Map(),
    tailMatCache: new Map(),
    pleopodMatCache: new Map(),
    saddleMatCache: new Map(),
    pleoExopodGeo: null,
    pleoEndopodGeo: null,
    cuticleBumpTex: null,
    compoundEyeMat: null,
    whiskerMat: null,
    scaleMat: null,

    baseCamZ: 920,
    targetParallaxX: 0,
    targetParallaxY: 0,
    parallaxX: 0,
    parallaxY: 0,
    viewBlend: 0,
    activeYaw: 0.0,
    activePitch: 0.052,
    activeDistMul: 1.04,
    activeDist: 1100,
    activeFov: 30,
    orbitYaw: -0.46,
    orbitPitch: 0.30,
    freeDist: 1150,
    freeTargetX: 550,
    freeTargetY3D: -340,
    freeTargetZ: -6,
    freeInitialized: false,
    isSubmerged: false,
    cruiseBlend: 0,
    cruiseTargetId: null,
    cruiseTimer: 0,
    cruiseLockId: null, // 指定跟拍的蝦（null＝輪流巡遊）
    userZoom: 1.0,
    targetUserZoom: 1.0,
    zoomAnchorX: 550,
    zoomAnchorY: 340,
    activeFocusX: 550,
    activeFocusY: 340,
    activeFocusZ: -6,
    activeScale: 1.0,

    init(canvas3D) {
      if (typeof THREE === 'undefined' || !canvas3D) return;
      try {
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0xc2e4df, 0.00034);

        this.camera = new THREE.PerspectiveCamera(30, state.width / Math.max(1, state.height), 3.5, 5200);
        this.renderer = new THREE.WebGLRenderer({
          canvas: canvas3D,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance'
        });
        this.renderer.setPixelRatio(App.getOptimalPixelRatio());
        this.renderer.setClearColor(0x000000, 0);

        // WebGL 畫面遺失（手機切到背景太久、顯示卡重置）：先暫停繪製並允許瀏覽器恢復；
        // 恢復後 three.js 會自動重新上傳貼圖與幾何，這裡再整個重建一次場景，避免殘缺
        this.contextLost = false;
        canvas3D.addEventListener('webglcontextlost', (evt) => {
          evt.preventDefault();
          this.contextLost = true;
          if (typeof App.onGLContextLost === 'function') App.onGLContextLost();
        }, false);
        canvas3D.addEventListener('webglcontextrestored', () => {
          this.contextLost = false;
          let ok = true;
          try {
            this.rebuildEnvironment3D();
          } catch (err) {
            ok = false;
            console.error('WebGL 恢復後重建場景失敗', err);
          }
          if (typeof App.onGLContextRestored === 'function') App.onGLContextRestored(ok);
        }, false);

        // 初始化網球蝦 GLB / Draco / KTX2 非同步載入管線（本機 file:// 自動靜默使用內建程序化模型，絕不報錯）
        if (App.TennisAssetLoader && typeof App.TennisAssetLoader.initLoaders === 'function') {
          App.TennisAssetLoader.initLoaders(this.renderer);
        }

        // ADA Solar RGB 高演色自然三點光（強化紅色宮廷草與翠綠莫絲飽滿顯色）
        this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x485c54, 1.14);
        this.scene.add(this.hemiLight);

        this.sunLight = new THREE.DirectionalLight(0xfffcf5, 1.50);
        this.sunLight.position.set(240, 540, 310);
        this.scene.add(this.sunLight);

        this.fillLight = new THREE.DirectionalLight(0xbff5e8, 0.56);
        this.fillLight.position.set(-240, 160, -200);
        this.scene.add(this.fillLight);

        this.shadowDiscGeo = new THREE.PlaneGeometry(36, 16);
        this.shadowDiscGeo.rotateX(-Math.PI / 2);
        this.shadowDiscMat = this.createSoftShadowMaterial();

        this.deskGroup = new THREE.Group();
        this.scene.add(this.deskGroup);

        this.rimlessTankGroup = new THREE.Group();
        this.scene.add(this.rimlessTankGroup);

        this.sunShaftGroup = new THREE.Group();
        this.scene.add(this.sunShaftGroup);

        this.bgPlantGroup = new THREE.Group();
        this.scene.add(this.bgPlantGroup);

        this.valleyWoodGroup = new THREE.Group();
        this.scene.add(this.valleyWoodGroup);

        this.rockGroup = new THREE.Group();
        this.scene.add(this.rockGroup);

        this.carpetGroup = new THREE.Group();
        this.scene.add(this.carpetGroup);

        this.epiphyteGroup = new THREE.Group();
        this.scene.add(this.epiphyteGroup);

        this.pebbleGroup = new THREE.Group();
        this.scene.add(this.pebbleGroup);

        this.trayMesh = this.createFeedingTrayMesh();
        this.scene.add(this.trayMesh);

        this.lilyPipeMesh = this.createLilyPipeSetMesh();
        this.scene.add(this.lilyPipeMesh);

        this.diffuserMesh = this.createPollenGlassDiffuserMesh();
        this.scene.add(this.diffuserMesh);

        this._projVec = new THREE.Vector3();
        this._rayVec = new THREE.Vector3();
        this._rayDir = new THREE.Vector3();

        this.pelletGeo = new THREE.SphereGeometry(3.4, 12, 10);
        this.pelletGeo.scale(1.15, 0.86, 1.0);
        this.pelletMat = new THREE.MeshStandardMaterial({
          color: 0xc98c46,
          roughness: 0.42,
          metalness: 0.05
        });
        // THREE.InstancedMesh（WebGL 1／2 皆可；單一 Draw Call 批次渲染全部沉底蝦糧）
        this.pelletInstancedMesh = new THREE.InstancedMesh(this.pelletGeo, this.pelletMat, 32);
        this.pelletInstancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.pelletInstancedMesh.count = 0;
        this.pelletInstancedMesh.frustumCulled = false;
        this.scene.add(this.pelletInstancedMesh);

        this.bubbleGeo = new THREE.SphereGeometry(1, 10, 8);
        this.bubbleMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          emissive: 0xdffcf6,
          emissiveIntensity: 0.38,
          roughness: 0.02,
          metalness: 0.0,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.64,
          depthWrite: false
        });
        // THREE.InstancedMesh（WebGL 1／2 皆可；每幀批次更新 instanceMatrix，最多 160 顆光合氧氣泡與細化泡！）
        this.bubbleInstancedMesh = new THREE.InstancedMesh(this.bubbleGeo, this.bubbleMat, 160);
        this.bubbleInstancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.bubbleInstancedMesh.count = 0;
        this.bubbleInstancedMesh.frustumCulled = false;
        this.bubbleInstancedMesh.renderOrder = 4;
        this.scene.add(this.bubbleInstancedMesh);

        this.moltGeo = new THREE.SphereGeometry(1, 18, 12);
        this.moltGeo.scale(15.2, 2.35, 1.65);
        this.moltMat = new THREE.MeshPhysicalMaterial({
          color: 0xf4fafa,
          roughness: 0.2,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.34,
          depthWrite: false
        });

        App.PostProcessor.init(this.renderer, state.width, state.height);
        this.enabled = true;
        this.resize(state.width, state.height);
      } catch (err) {
        console.error('Ada3DEngine init error:', err);
        this.enabled = false;
      }
    },

    createSoftShadowMaterial() {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(12, 18, 16, 0.46)');
      grad.addColorStop(0.55, 'rgba(12, 18, 16, 0.18)');
      grad.addColorStop(1, 'rgba(12, 18, 16, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      return new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        depthWrite: false
      });
    },

    getWalnutTexture() {
      if (this.walnutTex) return this.walnutTex;
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#4e3626';
      g.fillRect(0, 0, 512, 256);
      for (let y = 0; y < 256; y++) {
        const wave = Math.sin(y * 0.08) * 14 + Math.cos(y * 0.03) * 8;
        const shade = 54 + Math.sin(y * 0.17 + wave * 0.1) * 16;
        g.fillStyle = `rgba(${shade + 26}, ${shade + 4}, ${Math.max(12, shade - 14)}, 0.38)`;
        g.fillRect(0, y, 512, 1.5);
      }
      for (let i = 0; i < 160; i++) {
        const x = (i * 73) % 512;
        const y = (i * 41) % 256;
        g.fillStyle = i % 2 === 0 ? 'rgba(32, 19, 12, 0.18)' : 'rgba(116, 82, 56, 0.14)';
        g.fillRect(x, y, 68, 1.5);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2.5, 1.5);
      this.walnutTex = tex;
      return tex;
    },

    getConcreteTexture() {
      if (this.concreteTex) return this.concreteTex;
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#8e9390';
      g.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 1800; i++) {
        const x = (Math.abs(Math.sin(i * 19.7)) * 512) % 512;
        const y = (Math.abs(Math.cos(i * 43.3)) * 256) % 256;
        const v = 122 + (i % 34);
        g.fillStyle = `rgba(${v},${v + 2},${v},0.35)`;
        g.fillRect(x, y, 3, 2);
      }
      for (let i = 0; i < 90; i++) {
        const x = (Math.abs(Math.sin(i * 91.1)) * 512) % 512;
        const y = (Math.abs(Math.sin(i * 31.7)) * 256) % 256;
        g.fillStyle = 'rgba(65, 68, 66, 0.38)';
        g.beginPath();
        g.arc(x, y, 1.1 + (i % 2) * 0.7, 0, Math.PI * 2);
        g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 1.5);
      this.concreteTex = tex;
      return tex;
    },

    getSoilTexture() {
      if (this.soilTex) return this.soilTex;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#24211e';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1100; i++) {
        const px = (Math.abs(Math.sin(i * 12.9898)) * 256) % 256;
        const py = (Math.abs(Math.sin(i * 78.233)) * 256) % 256;
        const r = 1.6 + (i % 4) * 0.9;
        const v = 26 + (i % 6) * 8;
        g.fillStyle = `rgb(${v + 6}, ${v + 3}, ${v})`;
        g.beginPath();
        g.arc(px, py, r, 0, Math.PI * 2);
        g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      this.soilTex = tex;
      return tex;
    },

    getWhiteSandTexture() {
      if (this.sandTex) return this.sandTex;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#e7e0d2';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1400; i++) {
        const px = (Math.abs(Math.sin(i * 23.17)) * 256) % 256;
        const py = (Math.abs(Math.cos(i * 61.83)) * 256) % 256;
        const r = 0.9 + (i % 3) * 0.65;
        g.fillStyle = i % 7 === 0 ? 'rgba(182, 170, 150, 0.55)' : (i % 3 === 0 ? 'rgba(253, 250, 244, 0.78)' : 'rgba(220, 210, 194, 0.52)');
        g.beginPath();
        g.arc(px, py, r, 0, Math.PI * 2);
        g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      this.sandTex = tex;
      return tex;
    },

    // 火山石：深灰黑、霧面、布滿小凹洞（貼圖同時當凹凸貼圖用）
    getLavaStoneMaterial() {
      if (this._lavaMat) return this._lavaMat;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#4a4442';
      g.fillRect(0, 0, 256, 256);
      // 斑駁底色：偏紅褐與偏灰的雲斑
      let seed = 7;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 70; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 10 + rnd() * 34;
        g.fillStyle = rnd() < 0.5 ? 'rgba(92, 70, 62, 0.22)' : 'rgba(40, 38, 38, 0.28)';
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      // 多孔：大小不一的黑色小孔，孔緣略亮
      for (let i = 0; i < 520; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 0.8 + Math.pow(rnd(), 2.2) * 5.2;
        g.fillStyle = 'rgba(120, 108, 102, 0.35)';
        g.beginPath();
        g.arc(x + 0.6, y + 0.6, r + 0.8, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(14, 12, 12, 0.92)';
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      this._lavaMat = new THREE.MeshStandardMaterial({
        map: tex,
        bumpMap: tex,
        bumpScale: 1.8,
        color: 0x6a625e,
        roughness: 1.0,
        metalness: 0.0,
        flatShading: true
      });
      return this._lavaMat;
    },

    // 火山石幾何：Icosahedron（detail 4）＋3D 雜訊位移；高頻雜訊的低點往內凹，做出多孔感
    createLavaStoneGeometry(seed = 1) {
      const geo = new THREE.IcosahedronGeometry(1, 4);
      const pos = geo.attributes.position;
      const s0 = seed * 1.37 + 0.5;
      // 便宜的 3D 平滑雜訊（幾個不同方向的正弦疊加，值域約 -1..1）
      const n3 = (x, y, z, f) => (
        Math.sin(x * f * 1.7 + s0) * Math.cos(y * f * 1.3 - s0 * 0.7)
        + Math.sin(y * f * 2.1 + z * f * 0.9 + s0 * 1.9) * 0.6
        + Math.cos(z * f * 1.9 - x * f * 0.8 + s0 * 2.3) * 0.5
      ) / 2.1;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        let r = 1 + n3(vx, vy, vz, 1.6) * 0.22 + n3(vx, vy, vz, 4.2) * 0.07;
        const pore = n3(vz, vx, vy, 9.5);
        if (pore > 0.42) r -= (pore - 0.42) * 0.22; // 小凹洞
        const flat = vy < -0.35 ? 0.78 : 1; // 底部較平，放得穩
        pos.setXYZ(i, vx * r, vy * r * flat * (vy > 0 ? 0.92 : 1), vz * r);
      }
      geo.computeVertexNormals();
      return geo;
    },

    getSeiryuStoneTexture() {
      if (this.seiryuTex) return this.seiryuTex;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#475154';
      g.fillRect(0, 0, 256, 256);

      for (let i = 0; i < 220; i++) {
        const x = (i * 37) % 256;
        const y = (i * 53) % 256;
        g.fillStyle = i % 2 === 0 ? 'rgba(42, 50, 54, 0.38)' : 'rgba(104, 116, 120, 0.28)';
        g.beginPath();
        g.ellipse(x, y, 24, 6, 0.45, 0, Math.PI * 2);
        g.fill();
      }

      g.strokeStyle = 'rgba(242, 247, 248, 0.82)';
      for (let v = 0; v < 8; v++) {
        g.lineWidth = v % 2 === 0 ? 2.2 : 1.1;
        g.beginPath();
        let vx = (v * 38) % 256;
        g.moveTo(vx, 0);
        for (let s = 1; s <= 6; s++) {
          vx += Math.sin(v * 3.1 + s * 1.9) * 22 + 8;
          g.lineTo(vx, (s / 6) * 256);
        }
        g.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      this.seiryuTex = tex;
      return tex;
    },

    // =========================================================
    // 512x512 真實浸水老沉木／流木縱向溝壑樹皮貼圖 + 深浮雕 BumpMap（還原微距照片滄桑木紋與綠藻微苔！）
    // =========================================================
    ensureDriftwoodTextures() {
      if (this.woodAlbedoTex && this.woodBumpTex) return;
      const W = 512, H = 512;
      const ac = document.createElement('canvas');
      ac.width = W; ac.height = H;
      const ag = ac.getContext('2d');

      const bc = document.createElement('canvas');
      bc.width = W; bc.height = H;
      const bg = bc.getContext('2d');

      // 基底浸水深胡桃褐木色与中灰高度圖
      ag.fillStyle = '#3d2817';
      ag.fillRect(0, 0, W, H);
      bg.fillStyle = '#787878';
      bg.fillRect(0, 0, W, H);

      const prng = (n) => {
        const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return s - Math.floor(s);
      };

      // 1. 縱向扭曲木質纖維束（沿 U=X 軸無縫循環延伸，對應樹枝長度方向）
      for (let i = 0; i < 240; i++) {
        const baseY = (i / 240) * H;
        const amp1 = 5 + prng(i * 3.1) * 14;
        const amp2 = 2 + prng(i * 7.3) * 6;
        const phase1 = prng(i * 5.7) * Math.PI * 2;
        const phase2 = prng(i * 11.9) * Math.PI * 2;
        const isRidge = i % 3 !== 0;
        const lw = isRidge ? (1.8 + prng(i * 2.3) * 3.8) : (1.4 + prng(i * 4.1) * 3.2);

        let strokeCol;
        let bumpCol;
        const tone = prng(i * 9.7);
        if (!isRidge) {
          // 深邃樹皮裂隙溝槽
          strokeCol = tone > 0.35 ? 'rgba(20, 12, 6, 0.78)' : 'rgba(34, 21, 11, 0.70)';
          bumpCol = 'rgba(24, 24, 24, 0.75)';
        } else if (tone > 0.76) {
          // 照片經典特徵：水流沖刷露出的淺金褐／灰褐風化邊材亮稜！
          strokeCol = 'rgba(164, 130, 88, 0.56)';
          bumpCol = 'rgba(232, 232, 232, 0.72)';
        } else if (tone > 0.42) {
          strokeCol = 'rgba(108, 76, 46, 0.54)';
          bumpCol = 'rgba(186, 186, 186, 0.62)';
        } else {
          strokeCol = 'rgba(68, 45, 26, 0.58)';
          bumpCol = 'rgba(142, 142, 142, 0.55)';
        }

        [ag, bg].forEach((ctx, idx) => {
          ctx.strokeStyle = idx === 0 ? strokeCol : bumpCol;
          ctx.lineWidth = lw;
          ctx.beginPath();
          for (let s = 0; s <= 32; s++) {
            const t = s / 32;
            const x = t * W;
            // 使用整數倍頻率 2*PI 與 4*PI 確保左右 0 與 W 完全無縫銜接！
            const y = baseY + Math.sin(t * Math.PI * 2 + phase1) * amp1 + Math.cos(t * Math.PI * 4 + phase2) * amp2;
            if (s === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        });
      }

      // 2. 天然樹節漩渦紋 (Wood Knots) 與橫向細裂痕
      for (let k = 0; k < 14; k++) {
        const kx = 40 + prng(k * 13.7) * (W - 80);
        const ky = 30 + prng(k * 19.3) * (H - 60);
        const rx = 14 + prng(k * 5.1) * 20;
        const ry = 5 + prng(k * 8.9) * 8;

        const kg = ag.createRadialGradient(kx, ky, 1, kx, ky, rx);
        kg.addColorStop(0.0, 'rgba(18, 10, 5, 0.85)');
        kg.addColorStop(0.5, 'rgba(84, 56, 32, 0.48)');
        kg.addColorStop(0.8, 'rgba(148, 114, 74, 0.32)');
        kg.addColorStop(1.0, 'rgba(68, 45, 26, 0)');
        ag.save();
        ag.translate(kx, ky);
        ag.scale(1, ry / rx);
        ag.fillStyle = kg;
        ag.beginPath();
        ag.arc(0, 0, rx, 0, Math.PI * 2);
        ag.fill();
        ag.restore();

        bg.save();
        bg.translate(kx, ky);
        bg.scale(1, ry / rx);
        bg.strokeStyle = 'rgba(215, 215, 215, 0.55)';
        bg.lineWidth = 2.2;
        bg.beginPath();
        bg.arc(0, 0, rx * 0.72, 0, Math.PI * 2);
        bg.stroke();
        bg.fillStyle = 'rgba(28, 28, 28, 0.75)';
        bg.beginPath();
        bg.arc(0, 0, rx * 0.35, 0, Math.PI * 2);
        bg.fill();
        bg.restore();
      }

      // 3. 浸水老木溝縫間自然附著的微距綠藻菌膜斑駁 (Submerged Biofilm & Micro-Moss Patina)
      for (let m = 0; m < 85; m++) {
        const mx = prng(m * 17.1 + 3) * W;
        const my = prng(m * 29.7 + 9) * H;
        const mr = 8 + prng(m * 6.3) * 24;
        const mg = ag.createRadialGradient(mx, my, 1, mx, my, mr);
        mg.addColorStop(0.0, m % 3 === 0 ? 'rgba(68, 106, 30, 0.42)' : 'rgba(44, 76, 22, 0.36)');
        mg.addColorStop(1.0, 'rgba(44, 76, 22, 0)');
        ag.save();
        ag.translate(mx, my);
        ag.scale(1.8, 0.55);
        ag.fillStyle = mg;
        ag.beginPath();
        ag.arc(0, 0, mr, 0, Math.PI * 2);
        ag.fill();
        ag.restore();
      }

      const albedo = new THREE.CanvasTexture(ac);
      albedo.wrapS = THREE.RepeatWrapping;
      albedo.wrapT = THREE.RepeatWrapping;
      const bump = new THREE.CanvasTexture(bc);
      bump.wrapS = THREE.RepeatWrapping;
      bump.wrapT = THREE.RepeatWrapping;

      this.woodAlbedoTex = albedo;
      this.woodBumpTex = bump;
    },

    getDriftwoodMaterial(variant = 'main') {
      if (this.woodMatCache.has(variant)) return this.woodMatCache.get(variant);
      this.ensureDriftwoodTextures();
      const tintMap = {
        main:      0xd8c8b8,
        weathered: 0xeadbc8,
        darkRoot:  0xa8927e
      };
      const mat = new THREE.MeshPhysicalMaterial({
        map: this.woodAlbedoTex,
        bumpMap: this.woodBumpTex,
        bumpScale: variant === 'weathered' ? 1.55 : 1.38,
        color: tintMap[variant] || tintMap.main,
        roughness: variant === 'weathered' ? 0.68 : 0.60,
        metalness: 0.02,
        clearcoat: 0.26,
        clearcoatRoughness: 0.42
      });
      this.woodMatCache.set(variant, mat);
      return mat;
    },

    // 建立具真實扭曲木稜、縱向溝槽與風化樹節起伏的 3D 流木幾何（徹底告別光滑塑膠圓管！）
    createGnarledWoodGeo(curve, tubularSegs, rStart, rEnd, radialSegs = 14, seed = 1.0) {
      const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      const curveLen = Math.max(20, curve.getLength());
      const uRepeat = Math.max(1.0, curveLen / 92);
      const expected = (tubularSegs + 1) * (radialSegs + 1);

      if (pos && pos.count === expected) {
        const pt = new THREE.Vector3();
        for (let i = 0; i <= tubularSegs; i++) {
          const t = i / tubularSegs;
          curve.getPointAt(t, pt);
          const baseR = rStart + (rEnd - rStart) * Math.pow(t, 0.74);
          // 模擬天然老木節瘤膨大與收腰
          const burl = 1.0 + 0.11 * Math.sin(t * Math.PI * 5.0 + seed * 1.7);

          for (let j = 0; j <= radialSegs; j++) {
            const idx = i * (radialSegs + 1) + j;
            // 首尾縫合頂點 (j === radialSegs) 使用與 j === 0 完全相同的角度確保無裂縫！
            const wrappedJ = j === radialSegs ? 0 : j;
            const theta = (wrappedJ / radialSegs) * Math.PI * 2;
            const twistTheta = theta + t * 2.4 + Math.sin(t * 4.2 + seed) * 0.35;
            // 縱向深溝木稜截面變形
            const flute = 1.0
              + 0.16 * Math.sin(twistTheta * 3.0 + seed * 1.3)
              + 0.10 * Math.cos(twistTheta * 5.0 - t * 5.5 + seed)
              + 0.05 * Math.sin(twistTheta * 8.0 + seed * 2.9);

            const finalR = Math.max(0.35, baseR * burl * flute);
            pos.setXYZ(
              idx,
              pt.x + (pos.getX(idx) - pt.x) * finalR,
              pt.y + (pos.getY(idx) - pt.y) * finalR,
              pt.z + (pos.getZ(idx) - pt.z) * finalR
            );
            if (uv) {
              uv.setXY(idx, t * uRepeat, (j / radialSegs) * 1.6);
            }
          }
        }
        if (uv) uv.needsUpdate = true;
        geo.computeVertexNormals();
      }
      return geo;
    },

    // 256x512 高精細「有莖水草（宮廷／珍珠草／虎耳）」透光葉脈貼圖（還原照片中鮮嫩透光的中肋葉脈與輪生冠芽！）
    getRotalaStemTexture() {
      if (this.rotalaStemTex) return this.rotalaStemTex;
      const W = 256, H = 512;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      g.clearRect(0, 0, W, H);

      // 1. 鮮嫩半透明水草中心莖 + 節環細節
      const stemGrad = g.createLinearGradient(122, 0, 134, 0);
      stemGrad.addColorStop(0.0, 'rgba(175, 208, 152, 0.90)');
      stemGrad.addColorStop(0.5, 'rgba(236, 248, 218, 0.96)');
      stemGrad.addColorStop(1.0, 'rgba(168, 202, 145, 0.90)');
      g.strokeStyle = stemGrad;
      g.lineWidth = 5.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(128, 508);
      g.bezierCurveTo(123, 360, 133, 180, 128, 18);
      g.stroke();

      // 2. 18 節飽滿透光對生葉片（含葉柄、明亮中肋主葉脈與羽狀側脈！）
      const whorls = 18;
      for (let i = 0; i < whorls; i++) {
        const t = i / (whorls - 1);
        const stemX = 128 + Math.sin(t * Math.PI * 2) * 2.2;
        const y = 490 - t * 456;
        const leafLen = (42 + Math.sin(t * Math.PI * 0.86) * 28) * (1 - t * 0.16);
        const leafWid = 10.5 + (1 - Math.abs(t - 0.48)) * 5.2;

        // 節環微凸
        g.fillStyle = 'rgba(232, 245, 210, 0.85)';
        g.beginPath();
        g.ellipse(stemX, y, 4.2, 2.2, 0, 0, Math.PI * 2);
        g.fill();

        [-1, 1].forEach((side) => {
          const tilt = -side * (0.42 - t * 0.16);
          g.save();
          g.translate(stemX + side * 2.5, y);
          g.rotate(tilt);

          // 葉身次表面透光漸層（基部濃郁 -> 葉肉溫潤透光 -> 葉緣鮮亮受光邊）
          const lGrad = g.createLinearGradient(0, 0, side * leafLen, 0);
          lGrad.addColorStop(0.0, 'rgba(182, 204, 168, 0.94)');
          lGrad.addColorStop(0.45, 'rgba(234, 246, 222, 0.97)');
          lGrad.addColorStop(0.85, 'rgba(250, 254, 242, 0.96)');
          lGrad.addColorStop(1.0, 'rgba(255, 255, 250, 0.88)');
          g.fillStyle = lGrad;

          g.beginPath();
          g.moveTo(0, 0);
          g.bezierCurveTo(side * leafLen * 0.28, -leafWid, side * leafLen * 0.78, -leafWid * 0.82, side * leafLen, 0);
          g.bezierCurveTo(side * leafLen * 0.78, leafWid * 0.82, side * leafLen * 0.28, leafWid, 0, 0);
          g.fill();

          // 葉緣高光細邊
          g.strokeStyle = 'rgba(255, 255, 248, 0.42)';
          g.lineWidth = 1.0;
          g.stroke();

          // 清晰中肋主脈 (Central Midrib Vein)
          g.strokeStyle = 'rgba(255, 255, 245, 0.78)';
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(side * leafLen * 0.5, -0.8, side * leafLen * 0.92, 0);
          g.stroke();

          // 3 對纖細側葉脈
          g.strokeStyle = 'rgba(210, 228, 196, 0.52)';
          g.lineWidth = 0.85;
          [0.28, 0.52, 0.72].forEach((vt) => {
            const vx = side * leafLen * vt;
            const vw = leafWid * Math.sin(vt * Math.PI) * 0.65;
            g.beginPath();
            g.moveTo(vx, 0);
            g.quadraticCurveTo(vx + side * 5, -vw * 0.5, vx + side * 9, -vw * 0.82);
            g.moveTo(vx, 0);
            g.quadraticCurveTo(vx + side * 5, vw * 0.5, vx + side * 9, vw * 0.82);
            g.stroke();
          });

          g.restore();
        });
      }

      // 3. 頂端盛開蓮座狀嫩芽頂冠
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI - Math.PI * 0.5;
        g.save();
        g.translate(128 + Math.sin(a) * 14, 24 - Math.cos(a) * 9);
        g.rotate(a * 0.65);
        g.fillStyle = 'rgba(252, 255, 246, 0.97)';
        g.beginPath();
        g.ellipse(0, 0, 17, 6.8, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }

      this.rotalaStemTex = new THREE.CanvasTexture(c);
      return this.rotalaStemTex;
    },

    // 256x256 闊葉附生水草（小榕 Anubias / 辣椒榕 Bucephalandra）立體葉脈與銀白表現點貼圖
    getBroadleafTexture(kind = 'anubias') {
      if (this.broadleafTexCache.has(kind)) return this.broadleafTexCache.get(kind);
      const S = 256;
      const c = document.createElement('canvas');
      c.width = S; c.height = S;
      const g = c.getContext('2d');

      const bg = g.createLinearGradient(0, S, 0, 0);
      if (kind === 'buce') {
        bg.addColorStop(0.0, '#14382e');
        bg.addColorStop(0.45, '#1d5244');
        bg.addColorStop(0.85, '#2b6b56');
        bg.addColorStop(1.0, '#3e8462');
      } else {
        bg.addColorStop(0.0, '#184a1e');
        bg.addColorStop(0.50, '#256e2c');
        bg.addColorStop(0.88, '#388e3c');
        bg.addColorStop(1.0, '#4ea848');
      }
      g.fillStyle = bg;
      g.fillRect(0, 0, S, S);

      // 明顯隆起的中央主葉脈 (Midrib)
      const midGrad = g.createLinearGradient(0, S, 0, 16);
      midGrad.addColorStop(0.0, kind === 'buce' ? 'rgba(112, 188, 152, 0.88)' : 'rgba(138, 214, 112, 0.90)');
      midGrad.addColorStop(1.0, 'rgba(186, 238, 156, 0.45)');
      g.strokeStyle = midGrad;
      g.lineWidth = 5.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(128, S - 4);
      g.lineTo(128, 14);
      g.stroke();

      // 7 對優美弧形側葉脈 (Arcuate Lateral Veins)
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const y0 = S - t * (S - 28);
        const span = Math.sin(t * Math.PI * 0.92) * 106;
        [-1, 1].forEach((side) => {
          g.strokeStyle = kind === 'buce' ? 'rgba(92, 166, 136, 0.55)' : 'rgba(118, 198, 98, 0.58)';
          g.lineWidth = 2.1 * (1 - t * 0.35);
          g.beginPath();
          g.moveTo(128, y0);
          g.quadraticCurveTo(128 + side * span * 0.58, y0 - 12, 128 + side * span, y0 - 38);
          g.stroke();

          // 葉脈暗側微立體陰影
          g.strokeStyle = 'rgba(8, 26, 14, 0.32)';
          g.lineWidth = 1.4;
          g.beginPath();
          g.moveTo(128, y0 + 2.2);
          g.quadraticCurveTo(128 + side * span * 0.58, y0 - 9.8, 128 + side * span, y0 - 35.8);
          g.stroke();
        });
      }

      // 辣椒榕經典微距「星空銀白表現點 (Iridescent Stomata Pearls)」與小榕細緻葉肉細胞質感
      const dotCount = kind === 'buce' ? 420 : 180;
      for (let d = 0; d < dotCount; d++) {
        const dx = (Math.abs(Math.sin(d * 17.3 + 5)) * S) % S;
        const dy = (Math.abs(Math.cos(d * 43.9 + 11)) * S) % S;
        g.fillStyle = kind === 'buce'
          ? (d % 3 === 0 ? 'rgba(188, 248, 236, 0.65)' : 'rgba(132, 218, 204, 0.42)')
          : 'rgba(166, 232, 138, 0.24)';
        g.beginPath();
        g.arc(dx, dy, kind === 'buce' ? 1.15 : 1.5, 0, Math.PI * 2);
        g.fill();
      }

      const tex = new THREE.CanvasTexture(c);
      this.broadleafTexCache.set(kind, tex);
      return tex;
    },

    // 單子葉長帶水草（簀藻／牛毛氈／針葉皇冠）平行葉脈與半透明氣室紋理
    getMonocotBladeTexture() {
      if (this.monocotBladeTex) return this.monocotBladeTex;
      const c = document.createElement('canvas');
      c.width = 64; c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#d8ebd0';
      g.fillRect(0, 0, 64, 256);

      // 中央主脈與兩側平行縱脈
      [10, 20, 32, 44, 54].forEach((vx, idx) => {
        g.strokeStyle = idx === 2 ? 'rgba(255, 255, 246, 0.92)' : 'rgba(165, 198, 152, 0.72)';
        g.lineWidth = idx === 2 ? 2.6 : 1.3;
        g.beginPath();
        g.moveTo(vx, 0);
        g.lineTo(vx, 256);
        g.stroke();
      });

      // 水生葉片內部橫向氣室格紋 (Aerenchyma cells)
      g.strokeStyle = 'rgba(142, 178, 128, 0.34)';
      g.lineWidth = 0.9;
      for (let y = 8; y < 256; y += 10) {
        g.beginPath();
        g.moveTo(4, y);
        g.lineTo(60, y);
        g.stroke();
      }

      this.monocotBladeTex = new THREE.CanvasTexture(c);
      return this.monocotBladeTex;
    },

    clearGroupChildren(group) {
      if (!group) return;
      while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
        if (child.geometry) child.geometry.dispose();
      }
    },

    // =========================================================
    // 建構《深山溪谷》無邊框超白玻璃裸缸與前中後三景完整生態
    // =========================================================
    rebuildEnvironment3D() {
      if (!this.enabled) return;
      App.syncTankMetrics();
      const w = state.width;
      const tl = state.tankLeft;
      const tr = state.tankRight;
      const tt = state.tankTop;
      const tb = state.tankBottom;
      const tw = tr - tl;
      const th = tb - tt;
      const cx = (tl + tr) * 0.5;
      const waterTopY = -(tt + th * 0.058);
      const tankTopY = -tt;
      const tankBotY = -tb;
      const depthZ = state.tankDepth || 440;
      const halfZ = depthZ * 0.5;

      // 1. 胡桃木桌／清水模檯面 + ADA 減震黑墊（配合厚實深缸同步拓寬檯面進深）
      this.clearGroupChildren(this.deskGroup);
      const deskMat = new THREE.MeshStandardMaterial({
        map: state.deskMode === 'concrete' ? this.getConcreteTexture() : this.getWalnutTexture(),
        roughness: state.deskMode === 'concrete' ? 0.82 : 0.46,
        metalness: 0.05
      });
      const deskSlab = new THREE.Mesh(new THREE.BoxGeometry(w * 2.1, 56, Math.max(880, depthZ + 460)), deskMat);
      deskSlab.position.set(cx, tankBotY - 33, 0);
      this.deskMesh = deskSlab;
      this.deskGroup.add(deskSlab);

      const matPad = new THREE.Mesh(
        new THREE.BoxGeometry(tw + 4, 5, depthZ + 4),
        new THREE.MeshLambertMaterial({ color: 0x151716 })
      );
      matPad.position.set(cx, tankBotY - 2.5, 0);
      this.deskGroup.add(matPad);

      const deskShadow = new THREE.Mesh(new THREE.PlaneGeometry(tw + 120, depthZ + 120), this.shadowDiscMat);
      deskShadow.rotation.x = -Math.PI / 2;
      deskShadow.position.set(cx, tankBotY - 4.8, 10);
      this.deskGroup.add(deskShadow);

      // 2. 無邊框超白玻璃裸缸切邊
      this.clearGroupChildren(this.rimlessTankGroup);
      // 智能缸用接近純白的超白玻璃（不泛綠）；無框裸缸維持原本帶一點青綠的切邊
      const smartGlass = state.tankStyle === 'smart';
      const glassSeamMat = new THREE.MeshPhysicalMaterial({
        color: smartGlass ? 0xe2edf2 : 0xaaf2e2,
        emissive: smartGlass ? 0x5c707a : 0x3b8f7e,
        emissiveIntensity: smartGlass ? 0.16 : 0.24,
        roughness: 0.06,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.72
      });
      const glassPaneMat = new THREE.MeshPhysicalMaterial({
        color: smartGlass ? 0xf4fbff : 0xeafffc,
        roughness: 0.03,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.065,
        depthWrite: false,
        side: THREE.DoubleSide
      });

      const edgeT = 3.2;
      const topFrontEdge = new THREE.Mesh(new THREE.BoxGeometry(tw + edgeT * 2, edgeT, edgeT), glassSeamMat);
      topFrontEdge.position.set(cx, tankTopY, halfZ);
      this.rimlessTankGroup.add(topFrontEdge);

      const topBackEdge = new THREE.Mesh(new THREE.BoxGeometry(tw + edgeT * 2, edgeT, edgeT), glassSeamMat);
      topBackEdge.position.set(cx, tankTopY, -halfZ);
      this.rimlessTankGroup.add(topBackEdge);

      const topLeftEdge = new THREE.Mesh(new THREE.BoxGeometry(edgeT, edgeT, depthZ), glassSeamMat);
      topLeftEdge.position.set(tl, tankTopY, 0);
      this.rimlessTankGroup.add(topLeftEdge);

      const topRightEdge = new THREE.Mesh(new THREE.BoxGeometry(edgeT, edgeT, depthZ), glassSeamMat);
      topRightEdge.position.set(tr, tankTopY, 0);
      this.rimlessTankGroup.add(topRightEdge);

      const midY = (tankTopY + tankBotY) * 0.5;
      [[tl, halfZ], [tr, halfZ], [tl, -halfZ], [tr, -halfZ]].forEach(([gx, gz]) => {
        const vertSeam = new THREE.Mesh(new THREE.BoxGeometry(edgeT, th, edgeT), glassSeamMat);
        vertSeam.position.set(gx, midY, gz);
        this.rimlessTankGroup.add(vertSeam);
      });

      [-1, 1].forEach((side) => {
        const sidePane = new THREE.Mesh(new THREE.PlaneGeometry(depthZ, th), glassPaneMat);
        sidePane.rotation.y = Math.PI / 2;
        sidePane.position.set(side < 0 ? tl : tr, midY, 0);
        this.rimlessTankGroup.add(sidePane);
      });

      const frontPaneMat = glassPaneMat.clone();
      frontPaneMat.opacity = 0.026;
      const frontPane = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), frontPaneMat);
      frontPane.position.set(cx, midY, halfZ);
      this.rimlessTankGroup.add(frontPane);

      const mistBackMat = new THREE.MeshBasicMaterial({
        color: 0xd4ece8,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mistBack = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), mistBackMat);
      mistBack.position.set(cx, midY, -halfZ + 0.5);
      mistBack.name = 'mistBackdrop';
      this.rimlessTankGroup.add(mistBack);

      // 3. 動態 3D 水面彎月面與震盪水波網格
      if (this.waterSurfaceMesh) {
        this.scene.remove(this.waterSurfaceMesh);
        this.waterSurfaceMesh.geometry.dispose();
      }
      if (!this.waterSurfaceMat) {
        this.waterSurfaceMat = App.createInteractiveWaterMaterial();
      }
      const waterGeo = new THREE.PlaneGeometry(tw - 2, depthZ - 2, 96, 56);
      waterGeo.rotateX(-Math.PI / 2);
      this.waterSurfaceMesh = new THREE.Mesh(waterGeo, this.waterSurfaceMat);
      this.waterSurfaceMesh.position.set(cx, waterTopY, 0);
      this.waterSurfaceMesh.renderOrder = 5;
      this.scene.add(this.waterSurfaceMesh);

      // 4. 《深山溪谷／青龍石山岳》深缸高起伏底床網格
      if (this.terrainMesh) {
        this.scene.remove(this.terrainMesh);
        this.terrainMesh.geometry.dispose();
      }
      if (!this.terrainMat) {
        this.terrainMat = App.createDualSubstrateMaterial(this.getSoilTexture(), this.getWhiteSandTexture());
      }
      // 《黑岩山谷》前景為灰色碎石，其他構圖為白砂
      if (this.terrainMat.uniforms && this.terrainMat.uniforms.uSandMap) {
        this.terrainMat.uniforms.uSandMap.value = state.layoutStyle === 'blackrock'
          ? this.getGravelTexture()
          : this.getWhiteSandTexture();
      }
      const segX = 88;
      const segZ = 52;
      const terrGeo = new THREE.PlaneGeometry(tw - 2, depthZ - 2, segX, segZ);
      terrGeo.rotateX(-Math.PI / 2);
      const tPos = terrGeo.attributes.position;
      const sandMixAttr = new Float32Array(tPos.count);

      for (let i = 0; i < tPos.count; i++) {
        const worldX = cx + tPos.getX(i);
        const worldZ = tPos.getZ(i);
        tPos.setY(i, -App.getSubstrateY(worldX, worldZ));
        sandMixAttr[i] = App.getSandMix(worldX, worldZ);
      }
      terrGeo.setAttribute('aSandMix', new THREE.BufferAttribute(sandMixAttr, 1));
      terrGeo.computeVertexNormals();
      this.terrainMesh = new THREE.Mesh(terrGeo, this.terrainMat);
      this.terrainMesh.position.set(cx, 0, 0);
      this.scene.add(this.terrainMesh);

      // 前緣與左右兩側玻璃「黑土高坡 ↔ 白砂河道」立體斷面
      const frontSkirtGeo = new THREE.PlaneGeometry(tw - 2, 48, segX, 1);
      const fsPos = frontSkirtGeo.attributes.position;
      const fsColors = [];
      for (let i = 0; i < fsPos.count; i++) {
        const worldX = cx + fsPos.getX(i);
        const topY = -App.getSubstrateY(worldX, halfZ - 2);
        fsPos.setY(i, fsPos.getY(i) > 0 ? topY : tankBotY + 1);
        const sm = App.getSandMix(worldX, halfZ - 2);
        fsColors.push(0.14 + sm * 0.72, 0.12 + sm * 0.70, 0.11 + sm * 0.64);
      }
      frontSkirtGeo.setAttribute('color', new THREE.Float32BufferAttribute(fsColors, 3));
      frontSkirtGeo.computeVertexNormals();
      const frontSkirt = new THREE.Mesh(frontSkirtGeo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      frontSkirt.position.set(cx, 0, halfZ - 1.2);
      this.rimlessTankGroup.add(frontSkirt);

      // 後緣玻璃黑土立體斷面（供鳥瞰、斜角與自由環繞視角完整包覆底床）
      const backSkirtGeo = new THREE.PlaneGeometry(tw - 2, 60, segX, 1);
      const bsPos = backSkirtGeo.attributes.position;
      for (let i = 0; i < bsPos.count; i++) {
        const worldX = cx + bsPos.getX(i);
        const topY = -App.getSubstrateY(worldX, -halfZ + 2);
        bsPos.setY(i, bsPos.getY(i) > 0 ? topY : tankBotY + 1);
      }
      backSkirtGeo.computeVertexNormals();
      const backSkirt = new THREE.Mesh(backSkirtGeo, new THREE.MeshLambertMaterial({ color: 0x1e1b18, side: THREE.DoubleSide }));
      backSkirt.position.set(cx, 0, -halfZ + 1.2);
      this.rimlessTankGroup.add(backSkirt);

      [-1, 1].forEach((side) => {
        const sx = side < 0 ? tl + 1.2 : tr - 1.2;
        const sideGeo = new THREE.PlaneGeometry(depthZ - 2, 60, segZ, 1);
        const sp = sideGeo.attributes.position;
        for (let i = 0; i < sp.count; i++) {
          const wz = sp.getX(i) * (side < 0 ? 1 : -1);
          const topY = -App.getSubstrateY(sx, wz);
          sp.setY(i, sp.getY(i) > 0 ? topY : tankBotY + 1);
        }
        sideGeo.computeVertexNormals();
        const sideMesh = new THREE.Mesh(sideGeo, new THREE.MeshLambertMaterial({ color: 0x201d1a, side: THREE.DoubleSide }));
        sideMesh.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
        sideMesh.position.set(sx, 0, 0);
        this.rimlessTankGroup.add(sideMesh);
      });

      // 5. 窗外斜射自然陽光束（雙平面立體交錯，正面、斜角與側面視角皆豐滿通透）
      this.clearGroupChildren(this.sunShaftGroup);
      const shaftTex = this.createSunShaftTexture();
      [0.32, 0.50, 0.68].forEach((rx, idx) => {
        const sw = tw * (0.14 + (idx === 1 ? 0.05 : 0));
        const sh = th * 0.90;
        const sMat = new THREE.MeshBasicMaterial({
          map: shaftTex,
          color: 0xfffef8,
          transparent: true,
          opacity: idx === 1 ? 0.072 : 0.056,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        [0, 1.18].forEach((rotY, pIdx) => {
          const shaft = new THREE.Mesh(new THREE.PlaneGeometry(pIdx === 0 ? sw : sw * 0.65, sh), sMat);
          shaft.position.set(tl + tw * rx, midY + 18, -halfZ * 0.32 + idx * (halfZ * 0.28));
          shaft.rotation.order = 'ZYX';
          shaft.rotation.z = -0.24;
          shaft.rotation.y = rotY;
          shaft.userData = { baseX: tl + tw * rx, phase: idx * 1.4 };
          this.sunShaftGroup.add(shaft);
        });
      });

      // 6. 建構五大核心自然造景層！
      this.rebuildSeiryuRocksAndPebbles();
      this.rebuildValleyHeroWoods(waterTopY);
      this.rebuildForegroundCarpet3D();
      this.rebuildMidgroundEpiphytes3D();
      this.rebuildBackgroundPlants3D();

      if (this.diffuserMesh) {
        const diffX = tl + tw * 0.93;
        const diffZ = -halfZ * 0.36;
        const diffY = App.getSubstrateY(diffX, diffZ) - 18;
        this.diffuserMesh.position.set(diffX, -diffY, diffZ);
      }

      // 7. 智能缸套件（smarttank.js；無框裸缸時會整組隱藏）
      if (typeof this.buildSmartTank === 'function') this.buildSmartTank();
      // 《星河花樹》：後景貼上星空星雲、加上閃爍星點（其他構圖維持原本的霧面後景）
      if (typeof this.buildNebulaSky === 'function') this.buildNebulaSky();
    },

    createSunShaftTexture() {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 128;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, 'rgba(255,255,255,0.85)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.26)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 128);
      g.globalCompositeOperation = 'destination-in';
      const hGrad = g.createLinearGradient(0, 0, 64, 0);
      hGrad.addColorStop(0, 'rgba(255,255,255,0)');
      hGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
      hGrad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hGrad;
      g.fillRect(0, 0, 64, 128);
      return new THREE.CanvasTexture(c);
    },

    // 建立「絲絨剛毛莫絲團 (Feathery Bryophyte Moss Tuft)」（徹底淘汰生硬幾何圓球，還原照片中流木上蓬鬆放射狀細絲莫絲！）
    createMossCushionTuft(radius = 12, frondCount = 14, seed = 1) {
      const tuftGroup = new THREE.Group();
      const frondTex = this.getMossFrondTexture();

      // 貼附木石縫隙的深森綠莫絲底基（低扁有機貼合，絕不外露圓球輪廓）
      const baseCore = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 0.48, 8, 6),
        new THREE.MeshLambertMaterial({ color: 0x1a4714 })
      );
      baseCore.scale.set(1.25, 0.42, 0.95);
      baseCore.position.y = 1.0;
      tuftGroup.add(baseCore);

      const palette = [0x2d781e, 0x459e28, 0x64bf32, 0x84dc3c];
      const mats = palette.map((hex) => new THREE.MeshStandardMaterial({
        map: frondTex,
        color: hex,
        emissive: 0x16380a,
        emissiveIntensity: 0.16,
        roughness: 0.62,
        transparent: true,
        alphaTest: 0.18,
        side: THREE.DoubleSide
      }));

      const cardSize = radius * 1.95;
      const cardGeo = new THREE.PlaneGeometry(cardSize, cardSize);
      cardGeo.translate(0, cardSize * 0.36, 0);

      for (let i = 0; i < frondCount; i++) {
        const ang = (i / frondCount) * Math.PI * 2 + (seed * 1.7);
        const ring = (i % 3) / 3;
        const spreadR = radius * (0.15 + ring * 0.52);
        const fm = new THREE.Mesh(cardGeo, mats[i % mats.length]);
        fm.position.set(
          Math.cos(ang) * spreadR,
          ring * 1.5,
          Math.sin(ang) * spreadR * 0.82
        );
        const tiltOut = 0.22 + ring * 0.58;
        fm.rotation.order = 'YXZ';
        fm.rotation.y = -ang + Math.PI * 0.5;
        fm.rotation.x = tiltOut;
        fm.rotation.z = Math.sin(i * 2.3 + seed) * 0.25;
        const sc = 0.68 + ((i + Math.round(seed)) % 3) * 0.16;
        fm.scale.setScalar(sc);
        tuftGroup.add(fm);
      }
      return tuftGroup;
    },

    // 建立「攀木嫩綠匍匐走莖水草 (Creeping Aquatic Stem & Opposite Leaves)」（重現參考照片左下角纏繞深褐沉木的鮮嫩透光對生葉走莖！）
    createCreepingVineMesh(curve, leafPairs = 8) {
      const group = new THREE.Group();
      const stemMat = new THREE.MeshStandardMaterial({
        color: 0x6ec932,
        emissive: 0x1d420a,
        emissiveIntensity: 0.18,
        roughness: 0.45
      });
      group.add(new THREE.Mesh(this.createTaperedFilamentGeo(curve, Math.max(12, leafPairs * 2), 0.62, 0.28, 6), stemMat));

      if (!this.vineLeafGeo) {
        const lg = new THREE.PlaneGeometry(5.6, 8.2, 4, 6);
        lg.translate(0, 4.1, 0);
        const lp = lg.attributes.position;
        for (let i = 0; i < lp.count; i++) {
          const yn = Math.max(0, Math.min(1, lp.getY(i) / 8.2));
          const outline = Math.sin(Math.pow(yn, 0.62) * Math.PI);
          const xVal = lp.getX(i) * outline;
          // 微凹湯匙葉面與自然葉尖垂弧
          const cupZ = (xVal * xVal) * 0.06 - Math.sin(yn * Math.PI) * 1.1;
          lp.setXYZ(i, xVal, lp.getY(i), cupZ);
        }
        lg.computeVertexNormals();
        this.vineLeafGeo = lg;
      }
      if (!this.vineLeafMat) {
        this.vineLeafMat = new THREE.MeshPhysicalMaterial({
          map: this.getBroadleafTexture('anubias'),
          color: 0xa8f558,
          emissive: 0x2a5e0e,
          emissiveIntensity: 0.24,
          roughness: 0.32,
          clearcoat: 0.45,
          side: THREE.DoubleSide
        });
      }

      const pt = new THREE.Vector3();
      const tan = new THREE.Vector3();
      for (let i = 1; i <= leafPairs; i++) {
        const t = i / (leafPairs + 0.6);
        curve.getPointAt(t, pt);
        curve.getTangentAt(t, tan);
        const baseYaw = Math.atan2(tan.x, tan.z);
        const leafScale = (0.72 + Math.sin(t * Math.PI) * 0.34) * (1 - t * 0.18);

        [-1, 1].forEach((side) => {
          const leaf = new THREE.Mesh(this.vineLeafGeo, this.vineLeafMat);
          leaf.position.set(pt.x, pt.y + 0.6, pt.z);
          leaf.rotation.order = 'YXZ';
          leaf.rotation.y = baseYaw + side * 1.15 + i * 0.35;
          leaf.rotation.x = 0.62 + (i % 2) * 0.18;
          leaf.scale.setScalar(leafScale);
          group.add(leaf);
        });
      }
      return group;
    },

    // 1. 兩側高聳破水「深山溪谷主景杜鵑根流木群 (Towering Emergent Spiderwood)」
    rebuildValleyHeroWoods(waterTopY) {
      this.clearGroupChildren(this.valleyWoodGroup);
      const barkMat = this.getDriftwoodMaterial('main');
      const weatheredTipMat = this.getDriftwoodMaterial('weathered');
      const darkRootMat = this.getDriftwoodMaterial('darkRoot');

      this.woodMeshes = new Map();
      // 花樹的幾何、花冠與花瓣由 nebula.js 建立；先釋放上一次建的，避免拖曳編輯時累積
      if (typeof this.disposeBlossomTrees === 'function') this.disposeBlossomTrees();
      state.valleyWoods.forEach((vw, vIdx) => {
        if (vw.form === 'tree' && typeof this.buildBlossomTree === 'function') {
          const tg = this.buildBlossomTree(vw, vIdx, waterTopY);
          tg.position.set(vw.x, -vw.y, vw.z);
          tg.scale.set(vw.scale, vw.scale, vw.scale);
          tg.rotation.y = vw.rot || 0;
          this.valleyWoodGroup.add(tg);
          this.woodMeshes.set(vw.id, { g: tg });
          return;
        }
        const g = new THREE.Group();
        const dir = vw.side === 'left' ? 1 : -1;
        const sc = vw.scale;
        const baseY3D = -vw.y;
        const seedBase = vIdx * 7.3 + 1.5;
        // 計算距離水面的垂直距離，讓左側主枝精準衝破無邊框裸缸水面 22px！
        const toSurfaceH = Math.max(120, (waterTopY - baseY3D) / sc);
        const mainTopH = vw.side === 'left' ? toSurfaceH + 24 : toSurfaceH * 0.88;

        // 主蒼勁溝壑枝幹（斜向溪谷中央上方與前景立體伸展）
        const cMain = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-42 * dir, -10, -24),
          new THREE.Vector3(-8 * dir, mainTopH * 0.36, 12),
          new THREE.Vector3(46 * dir, mainTopH * 0.72, 2),
          new THREE.Vector3(96 * dir, mainTopH, -22)
        ]);
        g.add(new THREE.Mesh(this.createGnarledWoodGeo(cMain, 30, 14.2, 2.4, 15, seedBase), barkMat));

        // 衝向後上天際的風化分枝
        const cSky = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-12 * dir, mainTopH * 0.32, 6),
          new THREE.Vector3(-28 * dir, mainTopH * 0.68, -32),
          new THREE.Vector3(-6 * dir, mainTopH * 0.98, -54)
        ]);
        g.add(new THREE.Mesh(this.createGnarledWoodGeo(cSky, 22, 8.6, 1.6, 13, seedBase + 2.1), weatheredTipMat));

        // 探向中央前景白砂溪谷上方的低垂橫枝
        const cReach = new THREE.CatmullRomCurve3([
          new THREE.Vector3(16 * dir, mainTopH * 0.44, 14),
          new THREE.Vector3(68 * dir, mainTopH * 0.48, 42),
          new THREE.Vector3(118 * dir, mainTopH * 0.56, 28)
        ]);
        g.add(new THREE.Mesh(this.createGnarledWoodGeo(cReach, 22, 7.2, 1.4, 13, seedBase + 4.4), barkMat));

        // 緊抓黑土與青龍石的前後盤根爪根 + 細鬚根分岔
        const cRoot1 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-18 * dir, 18, 10),
          new THREE.Vector3(24 * dir, 2, 46),
          new THREE.Vector3(52 * dir, -14, 68)
        ]);
        g.add(new THREE.Mesh(this.createGnarledWoodGeo(cRoot1, 16, 7.8, 1.8, 12, seedBase + 6.2), darkRootMat));

        const cRoot2 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-28 * dir, 14, -8),
          new THREE.Vector3(-64 * dir, -8, 38)
        ]);
        g.add(new THREE.Mesh(this.createGnarledWoodGeo(cRoot2, 14, 7.0, 2.0, 12, seedBase + 8.5), darkRootMat));

        // 天然破口細枯枝刺 (Fine Splinter Twigs)
        const cTwig = new THREE.CatmullRomCurve3([
          new THREE.Vector3(44 * dir, mainTopH * 0.47, 30),
          new THREE.Vector3(62 * dir, mainTopH * 0.36, 52),
          new THREE.Vector3(82 * dir, mainTopH * 0.31, 58)
        ]);
        g.add(new THREE.Mesh(this.createGnarledWoodGeo(cTwig, 12, 2.8, 0.65, 9, seedBase + 9.9), weatheredTipMat));

        // 沿深褐樹皮蜿蜒攀爬的鮮嫩對生葉水草走莖（完美致敬參考圖！）
        const vineCurve1 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-34 * dir, -2, -14),
          new THREE.Vector3(-10 * dir, mainTopH * 0.24, 15),
          new THREE.Vector3(22 * dir, mainTopH * 0.48, 14),
          new THREE.Vector3(58 * dir, mainTopH * 0.50, 38)
        ]);
        g.add(this.createCreepingVineMesh(vineCurve1, 11));

        // 枝幹轉折處附生蓬鬆絲絨剛毛莫絲團（取代舊版幾何圓球！）
        const mossPads = [
          { x: -4 * dir,  y: mainTopH * 0.36, z: 12,  r: 17, count: 16 },
          { x: 42 * dir,  y: mainTopH * 0.66, z: 4,   r: 15, count: 14 },
          { x: 64 * dir,  y: mainTopH * 0.48, z: 38,  r: 14, count: 14 },
          { x: -18 * dir, y: mainTopH * 0.62, z: -26, r: 13, count: 12 }
        ];
        mossPads.forEach((mp, mi) => {
          const tuft = this.createMossCushionTuft(mp.r, mp.count, seedBase + mi * 3.1);
          tuft.position.set(mp.x, mp.y + 1.5, mp.z);
          g.add(tuft);
        });

        g.position.set(vw.x, baseY3D, vw.z);
        g.scale.set(sc, sc, sc);
        g.rotation.y = vw.rot || 0;
        this.valleyWoodGroup.add(g);
        this.woodMeshes.set(vw.id, { g });
      });
    },

    // 2. 前景「立體四葉簇生矮珍珠綠地毯 (Lush Upright-Clustered Monte Carlo Meadow)」(還原參考照片底部層次分明、四葉對生簇立的鮮綠圓葉海！)
    rebuildForegroundCarpet3D() {
      this.clearGroupChildren(this.carpetGroup);
      const count = state.carpetTufts.length;
      if (count === 0) return;

      const baseLeaf = new THREE.PlaneGeometry(1, 1, 3, 4);
      baseLeaf.rotateX(-Math.PI / 2);
      const blPos = baseLeaf.attributes.position;
      const blIdx = baseLeaf.index;

      // 雕塑飽滿圓潤微凹矮珍珠葉片（葉基濃翠深綠 -> 葉面鮮嫩透亮萊姆綠）
      const leafColors = [];
      for (let i = 0; i < blPos.count; i++) {
        const lx = blPos.getX(i) * 2;
        const lz = blPos.getZ(i) + 0.5;
        const roundW = Math.sin(Math.pow(Math.max(0.04, lz), 0.52) * Math.PI * 0.96);
        const fx = lx * roundW * 0.66;
        const fz = lz;
        const fy = Math.sin(lz * Math.PI) * 0.22 - (fx * fx) * 0.26;
        blPos.setXYZ(i, fx, fy, fz);

        const tipGlow = Math.pow(lz, 0.80);
        leafColors.push(
          0.46 + tipGlow * 0.54,
          0.70 + tipGlow * 0.30,
          0.38 + tipGlow * 0.38
        );
      }
      baseLeaf.computeVertexNormals();
      const blNorm = baseLeaf.attributes.normal;

      // 3 株高低錯落的直立嫩莖四葉草冠（高 5.5~11.5 單位，徹底擺脫貼地扁平感！）
      const rosetteStems = [
        { sx: 0.0,  sz: 0.0,  topY: 9.2,  yawOff: 0.2,  leafScale: 5.4 },
        { sx: -3.6, sz: 2.2,  topY: 6.8,  yawOff: 0.95, leafScale: 4.8 },
        { sx: 3.4,  sz: -2.0, topY: 7.6,  yawOff: 2.1,  leafScale: 5.0 }
      ];

      const positions = [];
      const normals = [];
      const colors = [];
      const vVec = new THREE.Vector3();
      const nVec = new THREE.Vector3();
      const euler = new THREE.Euler(0, 0, 0, 'YXZ');

      rosetteStems.forEach((st) => {
        // 上層明亮四葉十字頂芽 + 中下層濃翠托葉（營造照片底部豐富的葉下深邃暗影層次！）
        for (let tier = 0; tier < 2; tier++) {
          const yLevel = tier === 0 ? st.topY : st.topY * 0.52;
          const tierBrightness = tier === 0 ? 1.04 : 0.68;
          const sc = st.leafScale * (tier === 0 ? 1.0 : 1.12);
          const countInTier = 4;
          for (let k = 0; k < countInTier; k++) {
            const yaw = st.yawOff + tier * 0.78 + (k / countInTier) * Math.PI * 2;
            const pitch = tier === 0 ? 0.22 : 0.42;
            euler.set(pitch, yaw, 0);
            for (let i = 0; i < blIdx.count; i++) {
              const vi = blIdx.getX(i);
              vVec.set(blPos.getX(vi) * sc, blPos.getY(vi) * sc, blPos.getZ(vi) * sc).applyEuler(euler);
              nVec.set(blNorm.getX(vi), blNorm.getY(vi), blNorm.getZ(vi)).applyEuler(euler).normalize();
              positions.push(vVec.x + st.sx, vVec.y + yLevel, vVec.z + st.sz);
              normals.push(nVec.x, nVec.y, nVec.z);
              colors.push(
                leafColors[vi * 3] * tierBrightness,
                leafColors[vi * 3 + 1] * tierBrightness,
                leafColors[vi * 3 + 2] * tierBrightness
              );
            }
          }
        }
      });
      baseLeaf.dispose();

      const clumpGeo = new THREE.BufferGeometry();
      clumpGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      clumpGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      clumpGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

      const carpetMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        emissive: 0x153808,
        emissiveIntensity: 0.16,
        roughness: 0.44,
        metalness: 0.01,
        side: THREE.DoubleSide
      });

      const instMesh = new THREE.InstancedMesh(clumpGeo, carpetMat, count);
      this.carpetInstMesh = instMesh;
      this._carpetTrayKey = '';
      const dummy = new THREE.Object3D();
      const shades = [
        new THREE.Color(0x46b82e),
        new THREE.Color(0x5ed038),
        new THREE.Color(0x76e242),
        new THREE.Color(0x389e26)
      ];

      state.carpetTufts.forEach((tuft, idx) => {
        dummy.position.set(tuft.x, -tuft.y - 0.5, tuft.z);
        dummy.rotation.set(0, tuft.rot, 0);
        dummy.scale.set(tuft.scale * 1.16, tuft.scale * 1.15, tuft.scale * 1.16);
        dummy.updateMatrix();
        instMesh.setMatrixAt(idx, dummy.matrix);
        instMesh.setColorAt(idx, shades[tuft.shade % shades.length]);
      });
      instMesh.instanceMatrix.needsUpdate = true;
      if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
      this.carpetGroup.add(instMesh);
    },

    // 餵食皿底下的矮珍珠草叢會從透明皿底穿出：皿移動時把足跡內的草叢縮為 0
    syncCarpetUnderTray() {
      const inst = this.carpetInstMesh;
      if (!inst || !state.carpetTufts.length) return;
      const tray = state.feedingTray;
      const tz = typeof tray.z === 'number' ? tray.z : 114;
      const key = `${Math.round(tray.x * 2)}|${Math.round(tz * 2)}|${state.carpetTufts.length}`;
      if (key === this._carpetTrayKey) return;
      this._carpetTrayKey = key;

      const dummy = this._carpetDummy || (this._carpetDummy = new THREE.Object3D());
      const clearR = 38.5;
      state.carpetTufts.forEach((tuft, idx) => {
        const reach = clearR + 3.2 * (tuft.scale || 1);
        const dist = Math.hypot(tuft.x - tray.x, tuft.z - tz);
        const hidden = dist < reach;
        tuft.hiddenByTray = hidden;
        dummy.position.set(tuft.x, -tuft.y - 0.5, tuft.z);
        dummy.rotation.set(0, tuft.rot, 0);
        const s = hidden ? 0 : 1;
        dummy.scale.set(tuft.scale * 1.16 * s, tuft.scale * 1.15 * s, tuft.scale * 1.16 * s);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
    },

    // 建立一叢「迷你小榕 (Anubias Nana Petite)」或「辣椒榕 (Bucephalandra)」高精細葉脈與葉柄蓮座叢
    createEpiphyteRosette(kind = 'anubias', scale = 1.0) {
      const g = new THREE.Group();
      const leafCount = kind === 'buce' ? 10 : 8;
      const leafTex = this.getBroadleafTexture(kind);
      const leafMat = new THREE.MeshPhysicalMaterial({
        map: leafTex,
        bumpMap: leafTex,
        bumpScale: 0.22,
        color: kind === 'buce' ? 0xb8e6dc : 0xcaf2b8,
        emissive: kind === 'buce' ? 0x0c2420 : 0x14330e,
        emissiveIntensity: 0.20,
        roughness: kind === 'buce' ? 0.26 : 0.30,
        clearcoat: 0.68,
        clearcoatRoughness: 0.18,
        side: THREE.DoubleSide
      });
      const petioleMat = new THREE.MeshStandardMaterial({
        color: kind === 'buce' ? 0x3b5c4e : 0x457a34,
        roughness: 0.55
      });

      // 雕塑帶葉柄、中肋摺角與波浪葉緣（辣椒榕經典微浪邊）的真實 3D 葉片幾何
      const bladeW = kind === 'buce' ? 5.0 : 8.2;
      const bladeL = kind === 'buce' ? 12.2 : 10.6;
      const leafGeo = new THREE.PlaneGeometry(bladeW, bladeL, 8, 12);
      leafGeo.rotateX(-Math.PI / 2);
      leafGeo.translate(0, 0, bladeL * 0.5 + 3.2);
      const lp = leafGeo.attributes.position;
      for (let i = 0; i < lp.count; i++) {
        const zLocal = lp.getZ(i) - 3.2;
        const zn = Math.max(0, Math.min(1, zLocal / bladeL));
        const shapeProfile = kind === 'buce'
          ? Math.sin(Math.pow(zn, 0.68) * Math.PI * 0.97)
          : Math.sin(Math.pow(zn, 0.52) * Math.PI * 0.96);
        const xShaped = lp.getX(i) * shapeProfile;
        const edgeRatio = Math.min(1, Math.abs(lp.getX(i)) / (bladeW * 0.5));
        // 辣椒榕葉緣細波浪起伏 + 自然葉片弓形弧度 + V 型中肋微摺
        const wave = kind === 'buce' ? Math.sin(zn * Math.PI * 5.5) * 0.55 * edgeRatio : 0;
        const archY = Math.sin(zn * Math.PI * 0.88) * 1.85 + Math.abs(xShaped) * 0.14 + wave;
        lp.setXYZ(i, xShaped, archY, lp.getZ(i));
      }
      leafGeo.computeVertexNormals();

      const petioleGeo = new THREE.CylinderGeometry(0.24, 0.36, 4.2, 6);
      petioleGeo.rotateX(Math.PI * 0.42);
      petioleGeo.translate(0, 0.5, 1.8);

      // 匍匐根莖基座 (Rhizome)
      const rhizome = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 6.5, 7), petioleMat);
      rhizome.rotation.z = Math.PI * 0.46;
      rhizome.position.y = 1.6;
      g.add(rhizome);

      for (let i = 0; i < leafCount; i++) {
        const ang = (i / leafCount) * Math.PI * 2 + (i % 2) * 0.22;
        const tilt = 0.20 + (i % 3) * 0.20;
        const unit = new THREE.Group();
        unit.position.y = 2.2 + (i % 2) * 1.8;
        unit.rotation.order = 'YXZ';
        unit.rotation.y = ang;
        unit.rotation.x = -tilt;
        unit.add(new THREE.Mesh(petioleGeo, petioleMat));
        unit.add(new THREE.Mesh(leafGeo, leafMat));
        const ls = (0.78 + (i % 3) * 0.14) * scale;
        unit.scale.setScalar(ls);
        g.add(unit);
      }
      return g;
    },

    // 3. 中景石木縫附生小榕與辣椒榕收邊群落
    rebuildMidgroundEpiphytes3D() {
      this.clearGroupChildren(this.epiphyteGroup);
      state.epiphytes.forEach((ep) => {
        const rosette = this.createEpiphyteRosette(ep.kind, ep.scale);
        rosette.position.set(ep.x, -ep.y, ep.z);
        this.epiphyteGroup.add(rosette);
      });
    },

    // 4. 夾岸不等邊三尊青龍石組 / 《青龍石山岳（Iwagumi）》九石群峰
    // 《黑岩山谷》層理黑岩：以 App.BlackRock 程序生成，幾何依參數快取（切換構圖、縮放視窗時重用）
    // ---------- 自由造景：拖曳、旋轉、縮放時即時預覽（只改 3D 物件的位置，不重建） ----------
    previewHardscape(kind, obj) {
      if (!this.enabled || !obj) return;
      if (kind === 'rock') {
        const e = this.rockMeshes && this.rockMeshes.get(obj.id);
        if (!e) return;
        e.g.position.set(obj.x, obj.field ? -obj.baseY : -obj.y, obj.z);
        e.g.rotation.y = obj.rot || 0;
        e.g.scale.setScalar((obj.s || 1) / (e.s || 1));
      } else if (kind === 'wood') {
        const e = this.woodMeshes && this.woodMeshes.get(obj.id);
        if (!e) return;
        e.g.position.set(obj.x, -obj.y, obj.z);
        e.g.rotation.y = obj.rot || 0;
        e.g.scale.setScalar(obj.scale || 1);
      } else if (kind === 'plant') {
        const e = this.plantClusterMeshes && this.plantClusterMeshes.get(obj.id);
        if (!e) return;
        const dx = obj.x - e.cx, dz = obj.z - e.cz;
        const hs = e.h > 0 ? obj.maxH / e.h : 1;
        for (const p of e.parts) {
          p.mesh.position.x = p.x + dx;
          p.mesh.position.z = p.z + dz;
          p.mesh.scale.y = hs;
          p.mesh.visible = true;
        }
      }
    },

    // 被刪除的主景：在重建前先隱藏
    hideHardscape(kind, id) {
      const map = kind === 'rock' ? this.rockMeshes : (kind === 'wood' ? this.woodMeshes : this.plantClusterMeshes);
      const e = map && map.get(id);
      if (!e) return;
      if (e.g) e.g.visible = false;
      if (e.parts) e.parts.forEach((p) => { p.mesh.visible = false; });
    },

    // 編輯完成後只重建主景相關的 3D（石頭、碎石、流木、草毯、附生草、背景水草），不動桌面、玻璃與底床
    rebuildHardscape3D() {
      if (!this.enabled) return;
      const tt = state.tankTop;
      const th = state.tankBottom - tt;
      const waterTopY = -(tt + th * 0.058);
      this.rebuildSeiryuRocksAndPebbles();
      this.rebuildValleyHeroWoods(waterTopY);
      this.rebuildForegroundCarpet3D();
      this.rebuildMidgroundEpiphytes3D();
      this.rebuildBackgroundPlants3D();
    },

    createBlackRockGroup(rock, idx) {
      const g = new THREE.Group();
      if (!App.BlackRock) return g;
      const built = App.BlackRock.getRockData(rock);
      rock.meshInfo = built; // 第 3 步碰撞／落腳會用到實際網格
      const mesh = new THREE.Mesh(built.geometry, App.BlackRock.getMaterial());
      mesh.userData.keepGeometry = true;
      g.add(mesh);

      if (rock.moss) {
        // 岩腳前緣與岩縫的細絲莫絲團
        const n = rock.H > 120 ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n - 0.5;
          const turf = this.createMossCushionTuft(Math.min(15, rock.W * 0.16), 10, idx * 4.3 + k * 1.7 + 3);
          turf.position.set(t * rock.W * 0.7, 1.5, rock.D * 0.36 - Math.abs(t) * rock.D * 0.2);
          g.add(turf);
        }
      }

      g.rotation.y = rock.rot || 0;
      g.position.set(rock.x, -rock.baseY, rock.z);
      return g;
    },

    getGravelTexture() {
      if (this.gravelTex) return this.gravelTex;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#9b958a';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2200; i++) {
        const px = (Math.abs(Math.sin(i * 23.17 + 1.3)) * 256) % 256;
        const py = (Math.abs(Math.cos(i * 61.83 + 0.7)) * 256) % 256;
        const r = 0.9 + (i % 5) * 0.55;
        const tone = i % 6;
        g.fillStyle = tone === 0 ? 'rgba(62, 60, 58, 0.75)'
          : tone === 1 ? 'rgba(206, 199, 186, 0.8)'
          : tone === 2 ? 'rgba(122, 116, 106, 0.7)'
          : tone === 3 ? 'rgba(170, 160, 142, 0.7)'
          : 'rgba(92, 90, 86, 0.6)';
        g.beginPath();
        g.ellipse(px, py, r * 1.2, r, (i % 7) * 0.4, 0, Math.PI * 2);
        g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      this.gravelTex = tex;
      return tex;
    },

    rebuildSeiryuRocksAndPebbles() {
      this.clearGroupChildren(this.rockGroup);
      const stoneTex = this.getSeiryuStoneTexture();
      const isIwagumi = state.layoutStyle === 'iwagumi';

      // 自由造景：記住每件主景對應的 3D 物件，拖曳時直接更新位置，不必整個重建
      this.rockMeshes = new Map();
      state.rocks.forEach((rock, idx) => {
        if (rock.kind === 'black') {
          const bg = this.createBlackRockGroup(rock, idx);
          this.rockGroup.add(bg);
          this.rockMeshes.set(rock.id, { g: bg, s: rock.s || 1 });
          return;
        }
        const noiseSeed = typeof rock.seed === 'number' ? rock.seed : idx;
        const g = new THREE.Group();
        let geo;
        if (rock.lava) {
          // 火山石：圓鈍不規則、表面布滿小孔（碰撞與青龍石相同，只換外觀）
          geo = this.createLavaStoneGeometry(noiseSeed);
        } else {
          geo = new THREE.DodecahedronGeometry(1, 2);
          const pos = geo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
            const ridge = 1 + (isIwagumi ? 0.24 : 0.20) * Math.sin(vx * 4.6 + noiseSeed * 1.7) * Math.cos(vy * 3.8 - vz * 2.8);
            const taperX = isIwagumi && vy > 0 ? (1 - vy * 0.28) : 1.0;
            const peak = vy > 0 ? (1 + Math.pow(vy, 1.25) * (isIwagumi ? 0.38 : 0.28)) : 0.82;
            pos.setXYZ(i, vx * ridge * taperX, vy * ridge * peak, vz * ridge * taperX);
          }
          geo.computeVertexNormals();
        }
        const rz = rock.rz || Math.min(rock.rx, rock.ry) * (isIwagumi ? 0.86 : 0.90);
        geo.scale(rock.rx, rock.ry, rz);

        const mat = rock.lava ? this.getLavaStoneMaterial() : new THREE.MeshStandardMaterial({
          map: stoneTex,
          color: isIwagumi ? 0x849196 : 0x7e8a8d,
          roughness: 0.68,
          metalness: 0.09,
          flatShading: true
        });
        const stone = new THREE.Mesh(geo, mat);
        stone.rotation.z = rock.tilt || 0;
        g.add(stone);

        // 主峰與副峰增加側翼層理岩脊，展現磅礴山岳劈裂感（flank 屬性：刪掉其他石頭也不會移位）
        if (rock.flank) {
          const flankGeo = new THREE.DodecahedronGeometry(1, 1);
          flankGeo.scale(rock.rx * 0.56, rock.ry * 0.58, Math.min(rock.rx, rock.ry) * 0.54);
          const flank = new THREE.Mesh(flankGeo, mat);
          const sideSign = (rock.tilt || 0) >= 0 ? -1 : 1;
          flank.position.set(sideSign * rock.rx * 0.38, -rock.ry * 0.14, 6);
          flank.rotation.z = (rock.tilt || 0) * 0.85;
          g.add(flank);
        }

        if (rock.moss) {
          if (isIwagumi) {
            // Iwagumi 構圖保留蒼勁裸露的青龍石尖峰，山腳岩縫自然簇擁細緻絲狀莫絲草叢！
            for (let k = -1; k <= 1; k++) {
              const turf = this.createMossCushionTuft(Math.min(16, rock.rx * 0.26), 10, idx * 3.7 + k + 2);
              turf.position.set(k * rock.rx * 0.34, -rock.ry * 0.42, 10 + (k % 2) * 4);
              g.add(turf);
            }
          } else {
            // 溪谷岩石肩部披覆真實蓬鬆細絲莫絲叢（取代生硬半球體！）
            [-0.18, 0.16].forEach((ox, mIdx) => {
              const mossPatch = this.createMossCushionTuft(Math.min(20, rock.rx * 0.34), 12, idx * 5.1 + mIdx);
              mossPatch.position.set(ox * rock.rx, rock.ry * (0.34 - mIdx * 0.12), 4 + mIdx * 5);
              g.add(mossPatch);
            });
          }
        }

        g.position.set(rock.x, -rock.y, typeof rock.z === 'number' ? rock.z : -20);
        g.rotation.y = rock.rot || 0;
        this.rockGroup.add(g);
        this.rockMeshes.set(rock.id, { g, s: rock.s || 1 });
      });

      this.clearGroupChildren(this.pebbleGroup);
      const pebGeo = new THREE.DodecahedronGeometry(1, 0);
      state.pebbles.forEach((p) => {
        const m = new THREE.Mesh(pebGeo, new THREE.MeshStandardMaterial({
          color: p.color,
          roughness: 0.78,
          flatShading: true
        }));
        m.scale.set(p.rx, p.ry, p.rx * 0.85);
        m.rotation.set(0.2, p.rot, 0.1);
        m.position.set(p.x, -p.y, p.z);
        this.pebbleGroup.add(m);
      });
    },

    // 建立單株三星 60° 立體弧曲羽葉「有莖水草」幾何（支援紅宮廷 red / 橘血心蘭 orange / 鮮嫩綠宮廷 green 透光漸層）
    createRotalaStemGeometry(width, height, palette = 'red') {
      const makeCard = (rotY, bendSign) => {
        const g = new THREE.PlaneGeometry(width, height, 2, 10);
        g.translate(0, height * 0.5, 0);
        const pos = g.attributes.position;
        const colors = [];
        for (let i = 0; i < pos.count; i++) {
          const yNorm = Math.max(0, Math.min(1, pos.getY(i) / Math.max(1, height)));
          // 賦予水草自然優雅微弧與立體杯狀葉片曲度（微距觀看不再扁平僵直！）
          const cupZ = Math.sin(yNorm * Math.PI * 1.15) * 3.2 * bendSign + Math.abs(pos.getX(i)) * 0.12;
          pos.setZ(i, pos.getZ(i) + cupZ);

          if (palette === 'red') {
            const r = 0.44 + Math.pow(yNorm, 0.72) * 0.55;
            const gr = 0.46 * (1 - yNorm * 0.74) + 0.08;
            const b = 0.14 + Math.pow(yNorm, 1.6) * 0.16;
            colors.push(r, gr, b);
          } else if (palette === 'orange') {
            const r = 0.38 + Math.pow(yNorm, 0.78) * 0.60;
            const gr = 0.56 * (1 - yNorm * 0.38) + 0.14;
            const b = 0.14 + yNorm * 0.10;
            colors.push(r, gr, b);
          } else {
            // 參考照片同款：鮮嫩半透明翠綠 -> 陽光穿透的金萊姆嫩頂芽！
            colors.push(
              0.18 + Math.pow(yNorm, 0.9) * 0.44,
              0.50 + Math.pow(yNorm, 0.75) * 0.46,
              0.12 + yNorm * 0.16
            );
          }
        }
        if (rotY !== 0) g.rotateY(rotY);
        g.computeVertexNormals();
        g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        return g;
      };

      // 三平面 60° 星芒交錯讓俯視、側視與水下微距皆飽滿自然
      const cards = [
        makeCard(0, 1),
        makeCard(Math.PI / 3, -0.8),
        makeCard((Math.PI * 2) / 3, 0.8)
      ];
      let totalVerts = 0;
      let totalIdx = 0;
      cards.forEach((c) => {
        totalVerts += c.attributes.position.count;
        totalIdx += c.index.count;
      });

      const posArr = new Float32Array(totalVerts * 3);
      const normArr = new Float32Array(totalVerts * 3);
      const uvArr = new Float32Array(totalVerts * 2);
      const colArr = new Float32Array(totalVerts * 3);
      const mergedIdx = new Uint16Array(totalIdx);

      let vOffset = 0;
      let iOffset = 0;
      cards.forEach((c) => {
        posArr.set(c.attributes.position.array, vOffset * 3);
        normArr.set(c.attributes.normal.array, vOffset * 3);
        uvArr.set(c.attributes.uv.array, vOffset * 2);
        colArr.set(c.attributes.color.array, vOffset * 3);
        const idx = c.index.array;
        for (let k = 0; k < idx.length; k++) {
          mergedIdx[iOffset + k] = idx[k] + vOffset;
        }
        vOffset += c.attributes.position.count;
        iOffset += idx.length;
        c.dispose();
      });

      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      merged.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      merged.setIndex(new THREE.BufferAttribute(mergedIdx, 1));
      return merged;
    },

    createBladeGeometry(width, height, isRed = false) {
      const geo = new THREE.PlaneGeometry(width, height, 3, 12);
      geo.translate(0, height * 0.5, 0);
      const pos = geo.attributes.position;
      const colors = [];
      for (let i = 0; i < pos.count; i++) {
        const yNorm = Math.max(0, Math.min(1, pos.getY(i) / Math.max(1, height)));
        const taper = Math.sin(Math.pow(yNorm, 0.62) * Math.PI * 0.97);
        const xVal = pos.getX(i) * taper;
        // 單子葉水草自然 V 字摺痕與飄逸 S 弧線
        const vFold = Math.abs(xVal) * 0.18;
        const archZ = Math.sin(yNorm * Math.PI * 1.1) * 4.2 + vFold;
        pos.setX(i, xVal);
        pos.setZ(i, archZ);
        if (isRed) {
          colors.push(0.48 + yNorm * 0.50, 0.24 * (1 - yNorm * 0.5) + 0.08, 0.14 + yNorm * 0.14);
        } else {
          colors.push(0.18 + yNorm * 0.42, 0.48 + yNorm * 0.46, 0.14 + yNorm * 0.18);
        }
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      return geo;
    },

    // 5. 後景「紅綠宮廷有莖水草森林」+ 遠景飄逸葉脈簀藻
    rebuildBackgroundPlants3D() {
      this.clearGroupChildren(this.bgPlantGroup);
      this.bgPlantBlades = [];
      this.stemSwayList = [];
      // 草叢 id → 這叢所有網格與建立時的位置、高度（拖曳、調高度時即時預覽用）
      this.plantClusterMeshes = new Map();
      const regPlant = (id, mesh, cx, cz, h) => {
        if (id === undefined || id === null) return;
        let e = this.plantClusterMeshes.get(id);
        if (!e) { e = { cx, cz, h, parts: [] }; this.plantClusterMeshes.set(id, e); }
        e.parts.push({ mesh, x: mesh.position.x, z: mesh.position.z });
      };

      const bladeMat = new THREE.MeshStandardMaterial({
        map: this.getMonocotBladeTexture(),
        vertexColors: true,
        emissive: 0x14300a,
        emissiveIntensity: 0.16,
        roughness: 0.40,
        side: THREE.DoubleSide
      });

      state.plants.forEach((p, idx) => {
        const geo = this.createBladeGeometry(p.width * 1.25, p.height, false);
        const mesh = new THREE.Mesh(geo, bladeMat);
        mesh.position.set(p.x, -p.y, p.z);
        mesh.rotation.y = ((idx % 5) - 2) * 0.18;
        this.bgPlantGroup.add(mesh);
        this.bgPlantBlades.push({ mesh, data: p });
        const gc = p.clusterId !== undefined ? (state.grassClusters || []).find((c) => c.id === p.clusterId) : null;
        if (gc) regPlant(gc.id, mesh, gc.x, gc.z, gc.maxH);
      });

      const stemMat = new THREE.MeshStandardMaterial({
        map: this.getRotalaStemTexture(),
        vertexColors: true,
        emissive: 0x1a330c,
        emissiveIntensity: 0.20,
        roughness: 0.42,
        transparent: true,
        alphaTest: 0.22,
        side: THREE.DoubleSide
      });

      state.stemClusters.forEach((cl, ci) => {
        for (let i = 0; i < cl.count; i++) {
          const sx = cl.x + (i - cl.count * 0.5) * 7.6 + Math.sin(i * 3.7 + ci) * 4.2;
          const sz = cl.z + ((i % 5) - 2.0) * 12.5;
          const sy = App.getSubstrateY(sx, sz) + 4;
          const archCurve = 1 - Math.pow((i / Math.max(1, cl.count - 1) - 0.5) * 1.4, 2) * 0.22;
          const sh = cl.maxH * archCurve * (0.76 + ((i * 23 + ci * 17) % 26) / 100);
          const geo = this.createRotalaStemGeometry(19.5, sh, cl.palette);
          const stemMesh = new THREE.Mesh(geo, stemMat);
          stemMesh.position.set(sx, -sy, sz);
          stemMesh.rotation.y = (i * 0.65 + ci) % Math.PI;
          this.bgPlantGroup.add(stemMesh);
          this.stemSwayList.push({ mesh: stemMesh, height: sh, phase: ci * 0.9 + i * 0.45 });
          regPlant(cl.id, stemMesh, cl.x, cl.z, cl.maxH);
        }
      });
    },

    // 512x512 真實「聖誕莫絲／三角莫絲 (Vesicularia montagnei Pinnate Plume)」對稱魚骨羽狀長枝貼圖（100% 還原參考照片中央極火蝦停棲的修長三角羽枝！）
    getMossFrondTexture() {
      if (this.mossFrondTex) return this.mossFrondTex;
      const S = 512;
      const c = document.createElement('canvas');
      c.width = S;
      c.height = S;
      const g = c.getContext('2d');
      g.clearRect(0, 0, S, S);

      const drawMicroPhyllids = (x0, y0, x1, y1, count, isBrightTip) => {
        const ang = Math.atan2(y1 - y0, x1 - x0);
        const segLen = Math.hypot(x1 - x0, y1 - y0);
        for (let k = 1; k <= count; k++) {
          const u = k / count;
          const px = x0 + (x1 - x0) * u;
          const py = y0 + (y1 - y0) * u;
          const tipGlow = isBrightTip && u > 0.70;
          [-1, 1].forEach((side) => {
            const la = ang + side * 0.68;
            const ll = (4.6 - u * 1.6) * (segLen > 45 ? 1.15 : 0.88);
            g.fillStyle = tipGlow
              ? 'rgba(218, 255, 168, 0.96)'
              : `hsla(${92 - u * 8}, 74%, ${38 + u * 20}%, 0.93)`;
            g.beginPath();
            g.ellipse(px + Math.cos(la) * ll * 0.5, py + Math.sin(la) * ll * 0.5, ll * 0.58, 1.35, la, 0, Math.PI * 2);
            g.fill();
          });
        }
      };

      const drawPinnatePlume = (bx, by, totalLen, mainAngle, pairs, scaleW) => {
        const tx = bx + Math.cos(mainAngle) * totalLen;
        const ty = by + Math.sin(mainAngle) * totalLen;
        const cx = bx + Math.cos(mainAngle - 0.08) * totalLen * 0.52;
        const cy = by + Math.sin(mainAngle - 0.08) * totalLen * 0.52;

        // 纖細強韌的三角莫絲主莖軸
        const axisGrad = g.createLinearGradient(bx, by, tx, ty);
        axisGrad.addColorStop(0.0, 'rgba(46, 98, 28, 0.95)');
        axisGrad.addColorStop(0.65, 'rgba(98, 178, 46, 0.96)');
        axisGrad.addColorStop(1.0, 'rgba(210, 252, 152, 0.98)');
        g.strokeStyle = axisGrad;
        g.lineWidth = 2.8 * scaleW;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(bx, by);
        g.quadraticCurveTo(cx, cy, tx, ty);
        g.stroke();

        drawMicroPhyllids(bx, by, tx, ty, pairs * 2, true);

        // 魚骨狀對稱三角羽枝（基部寬闊、往頂芽漸縮呈經典聖誕樹三角形！）
        for (let p = 1; p <= pairs; p++) {
          const t = p / (pairs + 1);
          const uInv = 1 - t;
          const ax = uInv * uInv * bx + 2 * uInv * t * cx + t * t * tx;
          const ay = uInv * uInv * by + 2 * uInv * t * cy + t * t * ty;
          const triProfile = Math.sin(Math.pow(t, 0.58) * Math.PI * 0.94) * (1.12 - t * 0.55);
          const pinnaLen = totalLen * 0.36 * triProfile * scaleW;
          if (pinnaLen < 10) continue;

          [-1, 1].forEach((side) => {
            const pAng = mainAngle + side * (1.02 - t * 0.24);
            const pxEnd = ax + Math.cos(pAng) * pinnaLen;
            const pyEnd = ay + Math.sin(pAng) * pinnaLen;

            g.strokeStyle = t > 0.72 ? 'rgba(156, 228, 86, 0.92)' : 'rgba(78, 158, 38, 0.90)';
            g.lineWidth = Math.max(1.0, 1.9 * (1 - t * 0.45) * scaleW);
            g.beginPath();
            g.moveTo(ax, ay);
            g.lineTo(pxEnd, pyEnd);
            g.stroke();

            drawMicroPhyllids(ax, ay, pxEnd, pyEnd, Math.max(5, Math.round(pinnaLen / 6.5)), true);

            // 二級細小羽裂側芽（營造微距毛絨空氣感）
            if (pinnaLen > 38) {
              [0.38, 0.68].forEach((st) => {
                const sx0 = ax + (pxEnd - ax) * st;
                const sy0 = ay + (pyEnd - ay) * st;
                const subLen = pinnaLen * 0.32 * (1 - st * 0.4);
                [-1, 1].forEach((sSide) => {
                  const sAng = pAng + sSide * 0.78;
                  const sx1 = sx0 + Math.cos(sAng) * subLen;
                  const sy1 = sy0 + Math.sin(sAng) * subLen;
                  g.strokeStyle = 'rgba(116, 198, 56, 0.85)';
                  g.lineWidth = 0.95;
                  g.beginPath();
                  g.moveTo(sx0, sy0);
                  g.lineTo(sx1, sy1);
                  g.stroke();
                  drawMicroPhyllids(sx0, sy0, sx1, sy1, 4, st > 0.5);
                });
              });
            }
          });
        }
      };

      // 中央修長主三角羽枝 + 左右兩側副羽枝，構成豐盈層疊的聖誕莫絲雲片！
      drawPinnatePlume(256, 502, 468, -Math.PI / 2, 16, 1.0);
      drawPinnatePlume(212, 496, 330, -Math.PI / 2 - 0.36, 12, 0.78);
      drawPinnatePlume(300, 496, 330, -Math.PI / 2 + 0.36, 12, 0.78);

      this.mossFrondTex = new THREE.CanvasTexture(c);
      return this.mossFrondTex;
    },

    // 256x256 鮮亮萊姆綠「鹿角苔 (Riccia fluitans)」Y 字二叉分枝嫩芽貼圖（對應參考照片右上方耀眼嫩黃綠密植草球！）
    getRicciaTipTexture() {
      if (this.ricciaTipTex) return this.ricciaTipTex;
      const S = 256;
      const c = document.createElement('canvas');
      c.width = S; c.height = S;
      const g = c.getContext('2d');
      g.clearRect(0, 0, S, S);

      const drawYFork = (x, y, len, ang, depth) => {
        if (depth <= 0 || len < 8) return;
        const ex = x + Math.cos(ang) * len;
        const ey = y + Math.sin(ang) * len;
        const lgt = 44 + (4 - depth) * 11;
        g.strokeStyle = `hsla(${78 + depth * 4}, 88%, ${lgt}%, 0.95)`;
        g.lineWidth = 2.6 + depth * 1.1;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(ex, ey);
        g.stroke();

        if (depth === 1) {
          g.fillStyle = 'rgba(216, 255, 118, 0.96)';
          g.beginPath();
          g.arc(ex, ey, 2.2, 0, Math.PI * 2);
          g.fill();
        }
        drawYFork(ex, ey, len * 0.74, ang - 0.42, depth - 1);
        drawYFork(ex, ey, len * 0.74, ang + 0.42, depth - 1);
      };

      for (let b = -2; b <= 2; b++) {
        drawYFork(128 + b * 22, 246, 56 - Math.abs(b) * 5, -Math.PI / 2 + b * 0.18, 4);
      }

      this.ricciaTipTex = new THREE.CanvasTexture(c);
      return this.ricciaTipTex;
    },

    // 全新改造：「天然盤根莫絲樹洞 (Natural Spiderwood Root Cave)」（搭配 512px 溝壑老沉木樹皮、爬藤走莖與絲狀莫絲！）
    createMossCaveMesh(seed = 1) {
      const group = new THREE.Group();
      const frondTex = this.getMossFrondTexture();
      const rootMat = this.getDriftwoodMaterial('main');
      const darkRootMat = this.getDriftwoodMaterial('darkRoot');

      const shadowHollow = new THREE.Mesh(
        new THREE.SphereGeometry(28, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        new THREE.MeshBasicMaterial({ color: 0x101812, transparent: true, opacity: 0.72, side: THREE.BackSide })
      );
      shadowHollow.scale.set(1.35, 0.95, 0.85);
      shadowHollow.position.set(0, 1, -2);
      group.add(shadowHollow);

      const rootSpecs = [
        { pts: [[-54, -4, 14], [-32, 28, 10], [4, 41, 6], [36, 26, 12], [56, -4, 16]], r0: 6.6, r1: 4.9, mat: rootMat },
        { pts: [[-48, -4, -4], [-22, 34, -2], [12, 43, -4], [46, 18, -6], [54, -5, -10]], r0: 7.4, r1: 5.4, mat: darkRootMat },
        { pts: [[-42, -3, -18], [-10, 36, -16], [26, 32, -14], [48, -4, -18]], r0: 6.0, r1: 4.5, mat: rootMat },
        { pts: [[-26, 28, 10], [-46, 14, 24], [-60, -3, 28]], r0: 4.2, r1: 1.4, mat: darkRootMat },
        { pts: [[18, 38, 4], [44, 34, 20], [64, 16, 24]], r0: 4.0, r1: 1.3, mat: rootMat }
      ];
      rootSpecs.forEach((rs, rIdx) => {
        const curve = new THREE.CatmullRomCurve3(rs.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
        group.add(new THREE.Mesh(this.createGnarledWoodGeo(curve, 24, rs.r0, rs.r1, 13, seed + rIdx * 2.3), rs.mat));
      });

      // 盤根拱門上自然攀附鮮嫩水草走莖
      const caveVine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-48, 4, 16),
        new THREE.Vector3(-24, 30, 13),
        new THREE.Vector3(8, 42, 9),
        new THREE.Vector3(38, 25, 14)
      ]);
      group.add(this.createCreepingVineMesh(caveVine, 8));

      const stoneMat = new THREE.MeshStandardMaterial({ map: this.getSeiryuStoneTexture(), color: 0x768285, roughness: 0.74, flatShading: true });
      const leftFootStone = new THREE.Mesh(new THREE.DodecahedronGeometry(11, 1), stoneMat);
      leftFootStone.scale.set(1.2, 0.7, 1.0);
      leftFootStone.position.set(-44, 5, 16);
      group.add(leftFootStone);

      const anubias = this.createEpiphyteRosette('anubias', 0.88);
      anubias.position.set(-34, 10, 16);
      group.add(anubias);

      const fronds = [];
      const colors = [0x2c7520, 0x42982a, 0x5eba36, 0x80dc44];
      const sharedMats = colors.map((col) => new THREE.MeshStandardMaterial({
        map: frondTex,
        color: col,
        emissive: 0x143308,
        emissiveIntensity: 0.16,
        roughness: 0.60,
        transparent: true,
        alphaTest: 0.18,
        side: THREE.DoubleSide
      }));
      const planeGeo = new THREE.PlaneGeometry(32, 32);
      planeGeo.translate(0, 11, 0);

      for (let i = 0; i < 38; i++) {
        const p1 = Math.abs(Math.sin((i + 1) * 19.13 + seed * 5.3));
        const p2 = Math.abs(Math.sin((i + 1) * 63.71 + seed * 2.9));
        const ang = 0.20 + (i / 38) * (Math.PI - 0.40);
        const fx = Math.cos(ang) * 42;
        const fy = 4 + Math.sin(ang) * 37;
        const fz = (p1 - 0.5) * 34;
        const frond = new THREE.Mesh(planeGeo, sharedMats[i % colors.length]);
        frond.position.set(fx, fy, fz);
        const sc = 0.66 + (i % 3) * 0.16;
        frond.scale.set(sc, sc, sc);
        const baseRotZ = ang - Math.PI / 2 + (p2 - 0.5) * 0.42;
        frond.rotation.z = baseRotZ;
        frond.rotation.y = (p1 - 0.5) * 1.2;
        group.add(frond);
        fronds.push({ mesh: frond, baseRotZ, phase: i * 0.5 + seed });
      }
      group.userData = { fronds };
      return group;
    },

    // 層層橫展「聖誕莫絲羽枝雲叢 (Sprawling Christmas Moss Plume Canopy)」（含左下方半露紅褐老沉木頭，100% 致敬參考圖！）
    createMossMoundMesh(seed = 1) {
      const group = new THREE.Group();
      const frondTex = this.getMossFrondTexture();

      const coreGeo = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
      coreGeo.scale(56, 26, 26);
      const core = new THREE.Mesh(coreGeo, new THREE.MeshLambertMaterial({ color: 0x153b10 }));
      core.position.set(0, -1, 0);
      group.add(core);

      // 參考照片左下角經典細節：從翠綠莫絲與矮珍珠葉叢間自然探出一截紅褐色溝壑老沉木！
      const peekWoodCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-64, 1, 20),
        new THREE.Vector3(-42, 11, 16),
        new THREE.Vector3(-14, 16, 6)
      ]);
      group.add(new THREE.Mesh(this.createGnarledWoodGeo(peekWoodCurve, 16, 8.8, 4.2, 13, seed + 2.4), this.getDriftwoodMaterial('weathered')));

      const fronds = [];
      const colors = [0x2a751e, 0x3f9628, 0x5cbe34, 0x7cde40, 0x9ef04c];
      const sharedMats = colors.map((col) => new THREE.MeshStandardMaterial({
        map: frondTex,
        color: col,
        emissive: 0x183c0a,
        emissiveIntensity: 0.18,
        roughness: 0.54,
        transparent: true,
        alphaTest: 0.16,
        side: THREE.DoubleSide
      }));

      // 修長微弧羽狀長枝幾何（單片長達 58 單位，遠大於 2cm 米蝦體長，完美重現照片比例！）
      const plumeGeo = new THREE.PlaneGeometry(54, 58, 2, 6);
      plumeGeo.translate(0, 26, 0);
      const pp = plumeGeo.attributes.position;
      for (let k = 0; k < pp.count; k++) {
        const yn = Math.max(0, Math.min(1, pp.getY(k) / 56));
        // 讓三角莫絲羽枝如真實水生蕨羽般自然向外微垂弓起
        pp.setZ(k, Math.sin(yn * Math.PI * 0.85) * 7.5);
      }
      plumeGeo.computeVertexNormals();

      for (let i = 0; i < 112; i++) {
        const p1 = Math.abs(Math.sin((i + 1) * 12.9898 + seed * 7.1));
        const p2 = Math.abs(Math.sin((i + 1) * 78.233 + seed * 3.7));
        const p3 = Math.abs(Math.sin((i + 1) * 43.17 + seed * 11.3));
        const layer = i % 5;
        const u = 0.04 + (i / 112) * (Math.PI - 0.08) + (p1 - 0.5) * 0.20;
        const v = Math.pow(p2, 0.82) * 0.94;
        const spread = 0.76 + (layer / 5) * 0.34;

        const fx = Math.cos(u) * Math.cos(v) * 76 * spread;
        const fy = Math.sin(v) * 42 * spread - 4;
        const fz = Math.sin(u) * Math.cos(v) * 34 * spread + (layer - 2) * 4.5 + (p3 - 0.5) * 8;

        const frond = new THREE.Mesh(plumeGeo, sharedMats[layer]);
        frond.position.set(fx, fy, fz);
        const sVal = 0.78 + (i % 4) * 0.18;
        frond.scale.set(sVal, sVal, sVal);
        // 橫向與斜向層層舒展的三角羽片角度
        const baseRotZ = -Math.cos(u) * (1.08 - v * 0.48) + (p3 - 0.5) * 0.42;
        frond.rotation.order = 'YXZ';
        frond.rotation.y = (p2 - 0.5) * 1.35;
        frond.rotation.x = 0.24 + (1 - v) * 0.38;
        frond.rotation.z = baseRotZ;
        group.add(frond);
        fronds.push({ mesh: frond, baseRotZ, phase: i * 0.38 + seed });
      }
      group.userData = { fronds };
      return group;
    },

    // 新增：參考照片右上方「鮮亮萊姆綠鹿角苔／密植珍珠草球 (Luminous Chartreuse Riccia Cushion)」
    createRicciaMoundMesh(seed = 1) {
      const group = new THREE.Group();
      const tipTex = this.getRicciaTipTexture();

      const coreGeo = new THREE.SphereGeometry(1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
      coreGeo.scale(54, 38, 38);
      const core = new THREE.Mesh(coreGeo, new THREE.MeshLambertMaterial({ color: 0x4ea818 }));
      core.position.set(0, -2, 0);
      group.add(core);

      const fronds = [];
      const colors = [0x6fd41e, 0x8be628, 0xa4f532, 0xbaff45];
      const mats = colors.map((col) => new THREE.MeshStandardMaterial({
        map: tipTex,
        color: col,
        emissive: 0x356b08,
        emissiveIntensity: 0.26,
        roughness: 0.44,
        transparent: true,
        alphaTest: 0.18,
        side: THREE.DoubleSide
      }));

      const cardGeo = new THREE.PlaneGeometry(34, 34);
      cardGeo.translate(0, 13, 0);

      for (let i = 0; i < 96; i++) {
        const ga = i * 2.39996 + seed;
        const t = (i + 0.5) / 96;
        const elev = Math.acos(1 - t * 0.92); // 0 = 球頂 -> ~1.49 = 球底緣
        const sinE = Math.sin(elev);
        const cosE = Math.cos(elev);

        const rx = 54, ry = 38, rz = 38;
        const fx = Math.cos(ga) * sinE * rx;
        const fy = cosE * ry - 3;
        const fz = Math.sin(ga) * sinE * rz;

        const m = new THREE.Mesh(cardGeo, mats[i % mats.length]);
        m.position.set(fx, fy, fz);
        m.rotation.order = 'YXZ';
        m.rotation.y = -ga + Math.PI * 0.5;
        m.rotation.x = elev * 0.72;
        const baseRotZ = Math.sin(i * 1.9 + seed) * 0.22;
        m.rotation.z = baseRotZ;
        const sc = 0.76 + (i % 3) * 0.14;
        m.scale.setScalar(sc);
        group.add(m);
        fronds.push({ mesh: m, baseRotZ, phase: i * 0.35 + seed });
      }
      group.userData = { fronds };
      return group;
    },

    // 新增：參考照片左上方「鹿角鐵皇冠羽裂叢 (Windeløv / Trident Java Fern Bush + 紅褐對生葉點綴)」
    createJavaFernBushMesh(seed = 1) {
      const group = new THREE.Group();
      const blades = [];
      const fernTex = this.getBroadleafTexture('anubias');
      const fernMat = new THREE.MeshPhysicalMaterial({
        map: fernTex,
        color: 0x8be050,
        emissive: 0x16380a,
        emissiveIntensity: 0.18,
        roughness: 0.34,
        clearcoat: 0.42,
        side: THREE.DoubleSide
      });

      // 匍匐黑褐色鐵皇冠根狀莖基座
      const rhizomeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-24, 2, 4),
        new THREE.Vector3(0, 4, -2),
        new THREE.Vector3(24, 2, 3)
      ]);
      group.add(new THREE.Mesh(this.createGnarledWoodGeo(rhizomeCurve, 10, 3.2, 2.6, 9, seed), this.getDriftwoodMaterial('darkRoot')));

      // 18 片波浪窄長葉 + 葉尖經典三叉鹿角分枝 (Windeløv Antler Tips)
      for (let i = 0; i < 18; i++) {
        const holder = new THREE.Group();
        const spreadT = (i / 17) * 2 - 1;
        const bladeH = 66 + ((i * 23 + Math.round(seed * 7)) % 36);
        const bladeW = 9.5 + (i % 3) * 2.2;

        const fg = new THREE.PlaneGeometry(bladeW, bladeH, 4, 12);
        fg.translate(0, bladeH * 0.5, 0);
        const fp = fg.attributes.position;
        for (let v = 0; v < fp.count; v++) {
          const yn = Math.max(0, Math.min(1, fp.getY(v) / bladeH));
          const profile = Math.sin(Math.pow(yn, 0.55) * Math.PI * 0.94);
          const xShaped = fp.getX(v) * profile;
          const waveZ = Math.sin(yn * Math.PI * 5.0 + i) * 1.4 * (Math.abs(fp.getX(v)) / (bladeW * 0.5));
          const archZ = Math.sin(yn * Math.PI * 0.9) * 5.5 + waveZ;
          fp.setXYZ(v, xShaped, fp.getY(v), archZ);
        }
        fg.computeVertexNormals();
        holder.add(new THREE.Mesh(fg, fernMat));

        // 葉尖三叉鹿角嫩綠裂片
        [-0.36, 0, 0.36].forEach((fAng, fIdx) => {
          const tipLen = bladeH * (fIdx === 1 ? 0.24 : 0.20);
          const tg = new THREE.PlaneGeometry(bladeW * 0.34, tipLen, 2, 4);
          tg.translate(0, tipLen * 0.45, 0);
          const tm = new THREE.Mesh(tg, fernMat);
          tm.position.set(fAng * 4.5, bladeH * 0.88, 3.2);
          tm.rotation.z = -fAng * 0.85;
          holder.add(tm);
        });

        holder.position.set(spreadT * 28 + Math.sin(i * 2.7) * 5, 2, ((i % 4) - 1.5) * 8);
        holder.rotation.y = spreadT * 0.55 + ((i % 3) - 1) * 0.25;
        holder.rotation.x = ((i % 3) - 1) * 0.16;
        holder.rotation.z = -spreadT * 0.36;
        group.add(holder);
        blades.push({ mesh: holder, idx: i, bladeH });
      }

      // 左後側襯托 3 株古銅紅褐葉底紅／紅宮廷細莖（完全重現參考照片左上角配色層次！）
      const bronzeMat = new THREE.MeshStandardMaterial({
        map: this.getRotalaStemTexture(),
        vertexColors: true,
        emissive: 0x261008,
        emissiveIntensity: 0.16,
        roughness: 0.44,
        transparent: true,
        alphaTest: 0.22,
        side: THREE.DoubleSide
      });
      for (let r = 0; r < 3; r++) {
        const sh = 86 + r * 14;
        const sMesh = new THREE.Mesh(this.createRotalaStemGeometry(17, sh, r === 1 ? 'orange' : 'red'), bronzeMat);
        sMesh.position.set(-28 - r * 7, 0, -10 - r * 4);
        sMesh.rotation.z = 0.12 + r * 0.05;
        group.add(sMesh);
        blades.push({ mesh: sMesh, idx: 18 + r, bladeH: sh });
      }

      group.userData = { plantBlades: blades, seed };
      return group;
    },

    // 玩家可自由擺放的「紅宮廷草叢 (Rotala H'ra Bush)」
    createRedPlantDecorMesh(seed = 1) {
      const group = new THREE.Group();
      const blades = [];
      const stemMat = new THREE.MeshStandardMaterial({
        map: this.getRotalaStemTexture(),
        vertexColors: true,
        emissive: 0x28120a,
        emissiveIntensity: 0.18,
        roughness: 0.42,
        transparent: true,
        alphaTest: 0.22,
        side: THREE.DoubleSide
      });

      for (let i = 0; i < 9; i++) {
        const bx = (i - 4) * 6.2;
        const bladeH = 84 + ((i * 29 + Math.round(seed)) % 44);
        const pal = i % 4 === 0 ? 'orange' : 'red';
        const geo = this.createRotalaStemGeometry(19.0, bladeH, pal);
        const m = new THREE.Mesh(geo, stemMat);
        m.position.set(bx, -4, ((i % 3) - 1) * 6.5);
        m.rotation.y = ((i * 0.7) % Math.PI);
        group.add(m);
        blades.push({ mesh: m, idx: i, bladeH });
      }
      group.userData = { plantBlades: blades, seed };
      return group;
    },

    createPlantDecorMesh(seed = 1) {
      const group = new THREE.Group();
      const blades = [];
      const bladeMat = new THREE.MeshStandardMaterial({
        map: this.getMonocotBladeTexture(),
        vertexColors: true,
        emissive: 0x16340a,
        emissiveIntensity: 0.18,
        roughness: 0.38,
        side: THREE.DoubleSide
      });

      for (let i = 0; i < 9; i++) {
        const bx = (i - 4) * 5.8;
        const bladeH = 74 + ((i * 29 + Math.round(seed)) % 46);
        const bladeW = 8.2 + (i % 3) * 1.9;
        const geo = this.createBladeGeometry(bladeW, bladeH, false);
        const m = new THREE.Mesh(geo, bladeMat);
        m.position.set(bx, -4, ((i % 3) - 1) * 5.5);
        m.rotation.y = ((i % 3) - 1) * 0.22;
        group.add(m);
        blades.push({ mesh: m, idx: i, bladeH });
      }
      group.userData = { plantBlades: blades, seed };
      return group;
    },

    // 全面升級「枝狀老流木 (Gnarled Bogwood with Moss & Creeping Vine)」（100% 還原參考微距照片中深溝老樹皮、絲狀莫絲與對生嫩葉爬藤！）
    createWoodMesh() {
      const group = new THREE.Group();
      const barkMat = this.getDriftwoodMaterial('main');
      const weatheredMat = this.getDriftwoodMaterial('weathered');
      const darkBarkMat = this.getDriftwoodMaterial('darkRoot');

      const mainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-64, -6, 4),
        new THREE.Vector3(-24, 16, -2),
        new THREE.Vector3(24, 42, -5),
        new THREE.Vector3(68, 68, 2)
      ]);
      group.add(new THREE.Mesh(this.createGnarledWoodGeo(mainCurve, 26, 11.2, 3.4, 15, 3.2), barkMat));

      const branchCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-14, 22, -1),
        new THREE.Vector3(-6, 52, 6),
        new THREE.Vector3(6, 84, 10)
      ]);
      group.add(new THREE.Mesh(this.createGnarledWoodGeo(branchCurve, 18, 6.0, 1.8, 13, 6.8), weatheredMat));

      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-42, 6, 2),
        new THREE.Vector3(-58, -4, 16)
      ]);
      group.add(new THREE.Mesh(this.createGnarledWoodGeo(rootCurve, 10, 5.8, 2.0, 11, 9.1), darkBarkMat));

      // 沿沉木斜幹自然爬升的鮮嫩對生葉走莖（如照片左下角）
      const woodVine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-54, 1, 9),
        new THREE.Vector3(-22, 22, 5),
        new THREE.Vector3(16, 44, 2),
        new THREE.Vector3(48, 60, 6)
      ]);
      group.add(this.createCreepingVineMesh(woodVine, 9));

      // 樹皮分岔凹槽處的絲絨細莫絲團（正好對應蝦隻攀木停棲刷藻座標！）
      [
        { x: -16, y: 25, z: 6,  r: 12, count: 14 },
        { x: 24,  y: 45, z: 4,  r: 11, count: 13 },
        { x: 5,   y: 79, z: 11, r: 10, count: 11 }
      ].forEach((mc, idx) => {
        const tuft = this.createMossCushionTuft(mc.r, mc.count, 11.4 + idx * 4.7);
        tuft.position.set(mc.x, mc.y, mc.z);
        group.add(tuft);
      });
      return group;
    },

    // 全新可拖曳石組道具：「青龍添石 (Seiryu Sanzon Accent Stone)」
    createSeiryuDecorMesh(seed = 1) {
      const group = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        map: this.getSeiryuStoneTexture(),
        color: 0x869398,
        roughness: 0.68,
        metalness: 0.08,
        flatShading: true
      });

      const spireGeo = new THREE.DodecahedronGeometry(1, 2);
      const pos = spireGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const crag = 1 + 0.22 * Math.sin(vx * 4.5 + seed) * Math.cos(vy * 3.6);
        const taper = vy > 0 ? (1 - vy * 0.32) : 1.05;
        pos.setXYZ(i, vx * crag * taper * 28, (vy * crag * 26) + 18, vz * crag * taper * 20);
      }
      spireGeo.computeVertexNormals();
      const mainSpire = new THREE.Mesh(spireGeo, mat);
      mainSpire.rotation.z = 0.26;
      group.add(mainSpire);

      const footGeo = new THREE.DodecahedronGeometry(11, 1);
      footGeo.scale(1.25, 0.72, 0.95);
      const footStone = new THREE.Mesh(footGeo, mat);
      footStone.position.set(-16, 6, 6);
      group.add(footStone);

      // 石根點綴細緻絲狀莫絲草叢
      [-9, 10].forEach((tx, idx) => {
        const tuft = this.createMossCushionTuft(8.5, 9, seed + idx * 3.3);
        tuft.position.set(tx, 1.5, 8 - idx * 4);
        group.add(tuft);
      });

      return group;
    },

    // 全新改造：「小榕附生青龍石 (Anubias-Clad Seiryu Stone)」
    createRiverStoneDecorMesh() {
      const group = new THREE.Group();
      const geo = new THREE.DodecahedronGeometry(16, 1);
      geo.scale(1.38, 0.72, 0.98);
      const mat = new THREE.MeshStandardMaterial({
        map: this.getSeiryuStoneTexture(),
        color: 0x859094,
        roughness: 0.72,
        flatShading: true
      });
      const mainStone = new THREE.Mesh(geo, mat);
      mainStone.position.set(-3, 8, 0);
      mainStone.rotation.z = 0.18;
      group.add(mainStone);

      const subStone = new THREE.Mesh(new THREE.DodecahedronGeometry(9.5, 1), mat);
      subStone.scale.set(1.2, 0.65, 0.9);
      subStone.position.set(13, 5, 5);
      group.add(subStone);

      // 石縫間自然長出一叢深翠油亮迷你小榕！
      const rosette = this.createEpiphyteRosette('anubias', 0.92);
      rosette.position.set(5, 10, 3);
      group.add(rosette);
      return group;
    },

    createLilyPipeSetMesh() {
      const group = new THREE.Group();
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#aeb8bc';
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#5c666a';
      g.lineWidth = 1.2;
      for (let i = 0; i <= 128; i += 8) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
      }
      const meshTex = new THREE.CanvasTexture(c);
      meshTex.wrapS = THREE.RepeatWrapping;
      meshTex.wrapT = THREE.RepeatWrapping;
      meshTex.repeat.set(3, 3);
      this.meshGuardTex = meshTex;

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xeafffc,
        roughness: 0.04,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide
      });
      const steelMat = new THREE.MeshStandardMaterial({
        map: meshTex,
        color: 0xd0dadc,
        metalness: 0.75,
        roughness: 0.28
      });

      const guard = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 72, 24), steelMat);
      group.add(guard);

      const capMat = new THREE.MeshStandardMaterial({ color: 0xc8d2d4, metalness: 0.85, roughness: 0.2 });
      const botCap = new THREE.Mesh(new THREE.CylinderGeometry(16.6, 15.6, 4.5, 22), capMat);
      botCap.position.y = -36;
      group.add(botCap);

      const topRing = new THREE.Mesh(new THREE.CylinderGeometry(9, 16.4, 7, 22), capMat);
      topRing.position.y = 37;
      group.add(topRing);

      const intakeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 38, 0),
        new THREE.Vector3(0, 145, 0),
        new THREE.Vector3(10, 162, -12),
        new THREE.Vector3(22, 145, -24)
      ]);
      const intakeTube = new THREE.Mesh(new THREE.TubeGeometry(intakeCurve, 24, 5.5, 14, false), glassMat);
      intakeTube.userData.lilyGlass = true; // 智能缸時隱藏
      group.add(intakeTube);

      const lilyCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(28, 156, 8),
        new THREE.Vector3(28, 108, 8),
        new THREE.Vector3(12, 94, 8)
      ]);
      const lilyTube = new THREE.Mesh(new THREE.TubeGeometry(lilyCurve, 18, 5.2, 14, false), glassMat);
      lilyTube.userData.lilyGlass = true;
      group.add(lilyTube);

      const bellPts = [
        new THREE.Vector2(5.2, 0),
        new THREE.Vector2(8.5, 8),
        new THREE.Vector2(17.5, 20),
        new THREE.Vector2(19.5, 26),
        new THREE.Vector2(18.2, 26.5)
      ];
      const bellGeo = new THREE.LatheGeometry(bellPts, 28);
      bellGeo.rotateZ(Math.PI * 0.48);
      const bell = new THREE.Mesh(bellGeo, glassMat);
      bell.position.set(12, 94, 8);
      bell.userData.lilyGlass = true;
      group.add(bell);

      return group;
    },

    createPollenGlassDiffuserMesh() {
      const group = new THREE.Group();
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xeafffc,
        roughness: 0.04,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide
      });
      group.add(new THREE.Mesh(new THREE.CylinderGeometry(11, 6, 16, 20), glassMat));
      const ceramic = new THREE.Mesh(
        new THREE.CylinderGeometry(10.2, 10.2, 2.5, 20),
        new THREE.MeshLambertMaterial({ color: 0xfafcfc })
      );
      ceramic.position.y = 7.5;
      group.add(ceramic);
      return group;
    },

    createFeedingTrayMesh() {
      const group = new THREE.Group();
      // 不再額外傾斜：皿身姿態完全由 tiltX／tiltZ 決定，與物理碰撞體一致
      const tilted = new THREE.Group();
      group.add(tilted);

      const pts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(30, 0.5),
        new THREE.Vector2(35, 3.2),
        new THREE.Vector2(37, 9.5),
        new THREE.Vector2(35.2, 9.8),
        new THREE.Vector2(33, 4.0),
        new THREE.Vector2(28, 1.8),
        new THREE.Vector2(0, 1.6)
      ];
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xeefdfc,
        roughness: 0.03,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide
      });
      tilted.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 36), glassMat));

      const rimMat = new THREE.MeshPhysicalMaterial({
        color: 0xcff7ee,
        roughness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.78
      });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(36.1, 0.95, 10, 42), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 9.7;
      tilted.add(rim);

      return group;
    },

    // =========================================================
    // 觀賞蝦物理材質與微距解剖幾何（依真實微距攝影精修：512px 玉質甲殼、綠翡翠金橄欖斑、雙層複眼、覆瓦腹節與剛毛螯足）
    // =========================================================
    getPalette(speciesKey) {
      const map = {
        greenJade:  { main: 0x167828, alt: 0x7c9620, leg: 0x74c25e, inner: 0x5c7c18, pleopod: 0xbfe6b0, sheen: 0x1d5e22, banded: false },
        cherry:     { main: 0xe63026, alt: 0xb81812, leg: 0xf2584d, inner: 0x7d1610, pleopod: 0xffb3ac, sheen: 0x6e120d, banded: false },
        wild:       { main: 0x7e8f66, alt: 0x566442, leg: 0x9eb084, inner: 0x454f30, pleopod: 0xd0dec0, sheen: 0x3b472b, banded: false },
        blueVelvet: { main: 0x1c82e8, alt: 0x0e4da4, leg: 0x58b0ff, inner: 0x0b2a5e, pleopod: 0xa8d8ff, sheen: 0x0b3978, banded: false },
        golden:     { main: 0xf5be2c, alt: 0xd69210, leg: 0xf7cf56, inner: 0xad6b08, pleopod: 0xffecaa, sheen: 0x7a5206, banded: false },
        amano:      { main: 0xbaded8, alt: 0x749e96, leg: 0xd2eeea, inner: 0x526b5f, pleopod: 0xe4faf8, sheen: 0x3e5954, banded: false },
        tennis:     { main: 0x8a4a2e, alt: 0x5a2e1c, leg: 0xb8805c, inner: 0x4a2616, pleopod: 0xe6ccb0, sheen: 0x3a1e12, banded: false },
        crystal:    { main: 0xf8fafc, alt: 0xd41e22, leg: 0xe84c44, inner: 0xd8a8a8, pleopod: 0xffe8e6, sheen: 0x4a4242, banded: true  }
      };
      return map[speciesKey] || map.cherry;
    },

    getCuticleBumpTexture() {
      if (this.cuticleBumpTex) return this.cuticleBumpTex;
      const bc = document.createElement('canvas');
      bc.width = 256;
      bc.height = 128;
      const bctx = bc.getContext('2d');
      bctx.fillStyle = '#808080';
      bctx.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 1100; i++) {
        const x = (Math.abs(Math.sin(i * 19.37)) * 256) % 256;
        const y = (Math.abs(Math.cos(i * 47.83)) * 128) % 128;
        const v = 116 + (i % 24);
        bctx.fillStyle = `rgb(${v},${v},${v})`;
        bctx.beginPath();
        bctx.ellipse(x, y, 1.8 + (i % 3) * 0.6, 1.1, (i % 5) * 0.3, 0, Math.PI * 2);
        bctx.fill();
      }
      const tex = new THREE.CanvasTexture(bc);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      this.cuticleBumpTex = tex;
      return tex;
    },

    getCompoundEyeMaterial() {
      if (this.compoundEyeMat) return this.compoundEyeMat;
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');

      // 還原微距照片真實米蝦／大和藻蝦複眼：深邃烏亮黑曜色核心 + 邊緣極細暗琥珀銅色六角小眼折射
      const rad = g.createRadialGradient(64, 64, 8, 64, 64, 63);
      rad.addColorStop(0.0, '#050404');
      rad.addColorStop(0.46, '#0d0a08');
      rad.addColorStop(0.76, '#231b14');
      rad.addColorStop(0.92, '#3a2d21');
      rad.addColorStop(1.0, '#1c1510');
      g.fillStyle = rad;
      g.fillRect(0, 0, 128, 128);

      // 微距暗金褐六角小眼網格質感 (Ommatidia facets)
      g.strokeStyle = 'rgba(132, 106, 78, 0.16)';
      g.lineWidth = 0.75;
      for (let y = 4; y < 124; y += 6) {
        for (let x = 4; x < 124; x += 6) {
          const ox = x + ((y / 6) % 2) * 3;
          g.beginPath();
          g.arc(ox, y, 2.3, 0, Math.PI * 2);
          g.stroke();
        }
      }

      const tex = new THREE.CanvasTexture(c);
      this.compoundEyeMat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.06,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03
      });
      return this.compoundEyeMat;
    },

    getWhiskerMaterial() {
      if (this.whiskerMat) return this.whiskerMat;
      const wc = document.createElement('canvas');
      wc.width = 64;
      wc.height = 8;
      const wg = wc.getContext('2d');
      for (let x = 0; x < 64; x += 4) {
        wg.fillStyle = 'rgba(248, 255, 252, 0.92)';
        wg.fillRect(x, 0, 2.5, 8);
        wg.fillStyle = 'rgba(182, 212, 198, 0.48)';
        wg.fillRect(x + 2.5, 0, 1.5, 8);
      }
      const wTex = new THREE.CanvasTexture(wc);
      wTex.wrapS = THREE.RepeatWrapping;
      wTex.wrapT = THREE.ClampToEdgeWrapping;
      wTex.repeat.set(26, 1);
      this.whiskerMat = new THREE.MeshBasicMaterial({
        map: wTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
      return this.whiskerMat;
    },

    getCarapaceMaterial(speciesKey, grade = 'tiger') {
      const cacheKey = speciesKey === 'crystal' ? `${speciesKey}_${grade}` : speciesKey;
      if (this.carapaceMatCache.has(cacheKey)) return this.carapaceMatCache.get(cacheKey);

      const W = 512, H = 256;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      const pal = this.getPalette(speciesKey);

      const prng = (n) => {
        const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return s - Math.floor(s);
      };

      const drawChromatophore = (cx, cy, r, col, seed) => {
        g.fillStyle = col;
        g.beginPath();
        g.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
        g.fill();
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2 + prng(seed + k) * 1.2;
          const dist = r * (0.55 + prng(seed + k * 7) * 0.65);
          g.beginPath();
          g.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.7, r * 0.36, 0, Math.PI * 2);
          g.fill();
        }
      };

      if (speciesKey === 'greenJade') {
        // 1. 綠翡翠米蝦（Green Jade）：完美還原參考照片「深濃帝王翠玉頭胸甲 + 金橄欖斑駁拱背 + 冰青玉腹緣」
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0.0, 'rgba(62, 134, 28, 0.96)');
        bg.addColorStop(0.28, 'rgba(22, 114, 34, 0.95)');
        bg.addColorStop(0.66, 'rgba(8, 94, 28, 0.92)');
        bg.addColorStop(0.88, 'rgba(46, 138, 62, 0.68)');
        bg.addColorStop(1.0, 'rgba(150, 216, 162, 0.36)');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);

        // 頭胸甲鰓蓋區（U: 0.58~0.90）深濃翡翠綠厚殼團塊
        const gillGrad = g.createRadialGradient(W * 0.73, H * 0.58, 12, W * 0.73, H * 0.56, W * 0.20);
        gillGrad.addColorStop(0.0, 'rgba(4, 78, 22, 0.85)');
        gillGrad.addColorStop(0.65, 'rgba(10, 96, 28, 0.45)');
        gillGrad.addColorStop(1.0, 'rgba(10, 96, 28, 0)');
        g.fillStyle = gillGrad;
        g.fillRect(W * 0.50, 0, W * 0.46, H);

        // 參考照片經典特徵：背部與腹節交界處的暖金橄欖／琥珀苔綠斑駁玉紋
        const mottleSpots = [
          [0.14, 0.18, 28, 18], [0.23, 0.22, 32, 22], [0.33, 0.20, 36, 24],
          [0.43, 0.24, 38, 26], [0.52, 0.22, 34, 22], [0.68, 0.24, 42, 24],
          [0.78, 0.20, 34, 18], [0.28, 0.42, 24, 15], [0.39, 0.44, 26, 16]
        ];
        mottleSpots.forEach(([rx, ry, rw, rh], idx) => {
          const mg = g.createRadialGradient(W * rx, H * ry, 2, W * rx, H * ry, rw);
          mg.addColorStop(0.0, idx % 2 === 0 ? 'rgba(176, 142, 26, 0.56)' : 'rgba(142, 168, 32, 0.54)');
          mg.addColorStop(0.6, 'rgba(128, 148, 28, 0.24)');
          mg.addColorStop(1.0, 'rgba(92, 132, 28, 0)');
          g.save();
          g.translate(W * rx, H * ry);
          g.scale(1.0, rh / rw);
          g.fillStyle = mg;
          g.beginPath();
          g.arc(0, 0, rw, 0, Math.PI * 2);
          g.fill();
          g.restore();
        });

        for (let i = 0; i < 720; i++) {
          const cx = prng(i * 3.7 + 13) * W;
          const cy = Math.pow(prng(i * 6.1 + 7), 0.88) * (H * 0.93);
          const col = i % 5 === 0
            ? 'rgba(178, 138, 24, 0.46)'
            : (i % 2 === 0 ? 'rgba(6, 58, 18, 0.56)' : 'rgba(72, 164, 44, 0.46)');
          drawChromatophore(cx, cy, 1.4 + prng(i * 8.3) * 3.0, col, i + 310);
        }
      } else if (speciesKey === 'cherry') {
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0.0, 'rgba(204, 20, 16, 0.92)');
        bg.addColorStop(0.45, 'rgba(236, 46, 36, 0.84)');
        bg.addColorStop(0.80, 'rgba(246, 78, 66, 0.66)');
        bg.addColorStop(1.0, 'rgba(252, 134, 120, 0.34)');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 640; i++) {
          drawChromatophore(prng(i * 3.1) * W, Math.pow(prng(i * 5.7), 0.86) * (H * 0.92), 1.5 + prng(i * 9.3) * 3.2, i % 3 === 0 ? 'rgba(150, 10, 8, 0.56)' : 'rgba(255, 88, 72, 0.48)', i);
        }
      } else if (speciesKey === 'wild') {
        // 原生黑殼蝦：高透光琥珀青灰溪流玻璃甲殼（逆光與夜燈下清晰透出內臟與母蝦背鞍剪影！）
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0.0, 'rgba(112, 128, 88, 0.50)');
        bg.addColorStop(0.48, 'rgba(138, 152, 112, 0.36)');
        bg.addColorStop(0.82, 'rgba(168, 182, 146, 0.24)');
        bg.addColorStop(1.0, 'rgba(202, 214, 186, 0.14)');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        const dLine = g.createLinearGradient(0, 0, 0, 28);
        dLine.addColorStop(0, 'rgba(222, 212, 174, 0.52)');
        dLine.addColorStop(1, 'rgba(222, 212, 174, 0)');
        g.fillStyle = dLine;
        g.fillRect(0, 0, W, 28);
        for (let i = 0; i < 560; i++) {
          drawChromatophore(prng(i * 2.7 + 11) * W, prng(i * 6.3 + 5) * (H * 0.90), 1.4 + prng(i * 8.1) * 3.0, i % 2 === 0 ? 'rgba(46, 56, 34, 0.48)' : 'rgba(84, 98, 60, 0.38)', i + 50);
        }
      } else if (speciesKey === 'blueVelvet') {
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0.0, 'rgba(12, 82, 196, 0.88)');
        bg.addColorStop(0.48, 'rgba(30, 136, 242, 0.78)');
        bg.addColorStop(1.0, 'rgba(138, 210, 255, 0.32)');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 600; i++) {
          drawChromatophore(prng(i * 4.3 + 19) * W, Math.pow(prng(i * 7.1 + 3), 0.88) * (H * 0.92), 1.4 + prng(i * 5.9) * 3.1, i % 2 === 0 ? 'rgba(8, 42, 118, 0.56)' : 'rgba(128, 208, 255, 0.44)', i + 120);
        }
      } else if (speciesKey === 'golden') {
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0.0, 'rgba(238, 178, 22, 0.86)');
        bg.addColorStop(0.50, 'rgba(248, 202, 48, 0.74)');
        bg.addColorStop(1.0, 'rgba(255, 238, 148, 0.30)');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        const goldBack = g.createLinearGradient(0, 0, 0, 50);
        goldBack.addColorStop(0.0, 'rgba(255, 250, 205, 0.95)');
        goldBack.addColorStop(0.55, 'rgba(255, 238, 138, 0.78)');
        goldBack.addColorStop(1.0, 'rgba(255, 224, 92, 0)');
        g.fillStyle = goldBack;
        g.fillRect(0, 0, W, 50);
        for (let i = 0; i < 520; i++) {
          drawChromatophore(prng(i * 3.9 + 27) * W, 18 + prng(i * 6.7 + 9) * (H * 0.82), 1.4 + prng(i * 4.7) * 2.9, i % 2 === 0 ? 'rgba(212, 132, 8, 0.44)' : 'rgba(255, 244, 176, 0.44)', i + 210);
        }
      } else if (speciesKey === 'tennis') {
        // 網球蝦（附刺擬匙指蝦）：紅褐至可可色厚殼 + 背中線米白縱紋 + 側腹細碎暗斑與淡色橫環
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0.0, 'rgba(110, 56, 32, 0.94)');
        bg.addColorStop(0.45, 'rgba(142, 76, 44, 0.86)');
        bg.addColorStop(0.82, 'rgba(176, 112, 74, 0.66)');
        bg.addColorStop(1.0, 'rgba(214, 170, 132, 0.40)');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        const stripe = g.createLinearGradient(0, 0, 0, 22);
        stripe.addColorStop(0.0, 'rgba(246, 228, 196, 0.92)');
        stripe.addColorStop(0.6, 'rgba(236, 210, 170, 0.62)');
        stripe.addColorStop(1.0, 'rgba(236, 210, 170, 0)');
        g.fillStyle = stripe;
        g.fillRect(0, 0, W, 22);
        for (let k = 1; k < 7; k++) {
          const bx = W * 0.30 + k * (W * 0.62 / 7);
          g.fillStyle = 'rgba(226, 190, 150, 0.22)';
          g.fillRect(bx, 18, 5, H * 0.70);
        }
        for (let i = 0; i < 620; i++) {
          drawChromatophore(prng(i * 3.3 + 41) * W, 16 + prng(i * 5.9 + 13) * (H * 0.84), 1.3 + prng(i * 7.7) * 2.8, i % 3 === 0 ? 'rgba(52, 22, 10, 0.58)' : 'rgba(196, 116, 72, 0.40)', i + 330);
        }
      } else if (speciesKey === 'amano') {
        // 大和藻蝦：冰清剔透水青玻璃薄殼 + 經典側腹虛線紅褐斑點，逆光與月光下晶瑩透亮！
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0.0, 'rgba(176, 218, 210, 0.42)');
        bg.addColorStop(0.48, 'rgba(198, 232, 226, 0.30)');
        bg.addColorStop(0.82, 'rgba(222, 244, 240, 0.18)');
        bg.addColorStop(1.0, 'rgba(238, 252, 250, 0.10)');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(248, 255, 252, 0.56)';
        g.fillRect(28, 0, W - 72, 10);
        [66, 110, 154].forEach((ry, rIdx) => {
          const count = rIdx === 1 ? 11 : 14;
          for (let j = 0; j < count; j++) {
            const ux = 44 + (j / count) * (W - 116) + (prng(j * 11 + rIdx) - 0.5) * 10;
            const uy = ry + (prng(j * 7 + rIdx * 3) - 0.5) * 8;
            g.fillStyle = rIdx === 1 ? 'rgba(118, 52, 36, 0.76)' : 'rgba(94, 64, 50, 0.60)';
            g.beginPath();
            g.ellipse(ux, uy, rIdx === 1 ? 9.4 : 4.4, rIdx === 1 ? 3.5 : 3.1, 0.06, 0, Math.PI * 2);
            g.fill();
          }
        });
      } else {
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0.0, 'rgba(250, 252, 254, 0.99)');
        bg.addColorStop(0.68, 'rgba(245, 249, 252, 0.96)');
        bg.addColorStop(1.0, 'rgba(232, 240, 246, 0.64)');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 480; i++) {
          drawChromatophore(prng(i * 3.3 + 71) * W, prng(i * 6.1 + 17) * (H * 0.94), 2.4, 'rgba(255,255,255,0.72)', i + 400);
        }
        const drawRedBand = (x0, x1) => {
          const rg = g.createLinearGradient(0, 0, 0, H);
          rg.addColorStop(0.0, 'rgba(202, 20, 24, 0.99)');
          rg.addColorStop(0.68, 'rgba(220, 32, 34, 0.96)');
          rg.addColorStop(1.0, 'rgba(234, 58, 56, 0.68)');
          g.fillStyle = rg;
          g.fillRect(x0, 0, x1 - x0, H);
          for (let s = 0; s < 56; s++) {
            const sy = (s / 56) * H;
            drawChromatophore(x0 + (prng(s * 7.3 + x0) - 0.5) * 8, sy, 3.4, 'rgba(208, 24, 28, 0.92)', s + x0);
            drawChromatophore(x1 + (prng(s * 9.1 + x1) - 0.5) * 8, sy, 3.4, 'rgba(208, 24, 28, 0.92)', s + x1);
          }
        };
        if (grade === 'mosura') {
          drawRedBand(W * 0.79, W);
          drawRedBand(0, W * 0.08);
        } else if (grade === 'hinomaru') {
          drawRedBand(W * 0.66, W);
          drawRedBand(0, W * 0.11);
          g.fillStyle = 'rgba(208, 22, 26, 0.98)';
          g.beginPath();
          g.ellipse(W * 0.41, 56, 46, 54, 0, 0, Math.PI * 2);
          g.fill();
        } else {
          drawRedBand(W * 0.65, W);
          drawRedBand(W * 0.39, W * 0.52);
          drawRedBand(W * 0.17, W * 0.28);
          drawRedBand(0, W * 0.08);
        }
      }

      // 真實覆瓦狀甲片節間摺線高光與暗影（讓微距觀察下每一腹節與頭胸甲後緣呈現立體玉質收邊！）
      [0.14, 0.23, 0.33, 0.43, 0.54, 0.61].forEach((su) => {
        const sx = W * su;
        g.strokeStyle = 'rgba(0, 12, 8, 0.22)';
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(sx, 4);
        g.quadraticCurveTo(sx - 6, H * 0.52, sx + 4, H * 0.92);
        g.stroke();

        g.strokeStyle = 'rgba(255, 255, 245, 0.20)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(sx + 2.5, 4);
        g.quadraticCurveTo(sx - 3.5, H * 0.52, sx + 6.5, H * 0.92);
        g.stroke();
      });

      const waxGlow = g.createLinearGradient(0, 6, 0, 68);
      waxGlow.addColorStop(0.0, 'rgba(255, 255, 250, 0.24)');
      waxGlow.addColorStop(1.0, 'rgba(255, 255, 250, 0)');
      g.fillStyle = waxGlow;
      g.fillRect(0, 6, W, 62);

      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        bumpMap: this.getCuticleBumpTexture(),
        bumpScale: 0.11,
        emissive: pal.sheen || 0x112211,
        emissiveIntensity: speciesKey === 'crystal' ? 0.04 : 0.10,
        roughness: speciesKey === 'crystal' ? 0.13 : 0.17,
        metalness: 0.01,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        depthWrite: true
      });
      this.carapaceMatCache.set(cacheKey, mat);
      return mat;
    },

    getTailFanMaterial(speciesKey, colorHex) {
      const cacheKey = `${speciesKey}_${colorHex}`;
      if (this.tailMatCache.has(cacheKey)) return this.tailMatCache.get(cacheKey);
      const tc = document.createElement('canvas');
      tc.width = 128;
      tc.height = 128;
      const tctx = tc.getContext('2d');
      const c = new THREE.Color(colorHex);
      const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255);

      const grad = tctx.createLinearGradient(0, 128, 0, 0);
      grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.92)`);
      grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.62)`);
      grad.addColorStop(0.84, `rgba(245, 253, 255, 0.28)`);
      grad.addColorStop(1.0, `rgba(240, 252, 255, 0.04)`);
      tctx.fillStyle = grad;
      tctx.fillRect(0, 0, 128, 128);

      tctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      tctx.lineWidth = 0.9;
      for (let i = 1; i < 14; i++) {
        const x = (i / 14) * 128;
        tctx.beginPath();
        tctx.moveTo(64 + (x - 64) * 0.35, 128);
        tctx.lineTo(x, 4);
        tctx.stroke();
      }

      const tex = new THREE.CanvasTexture(tc);
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.16,
        clearcoat: 1.0,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      this.tailMatCache.set(cacheKey, mat);
      return mat;
    },

    applyAnatomicalUVs(geo, offsetX, offsetY, bodyLenX) {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      if (!pos || !uv) return;
      for (let i = 0; i < pos.count; i++) {
        const wx = (pos.getX(i) + offsetX) / Math.max(0.8, bodyLenX);
        const wy = pos.getY(i) + offsetY;
        // X 範圍 [-20.2 .. +17.2] -> U [0.02 .. 0.98]；Y 範圍 [+3.55 背脊 .. -2.15 腹裙] -> V [0.98 .. 0.04]（Three.js CanvasTexture flipY=true，V=1 對應畫布頂端背線！）
        uv.setXY(
          i,
          Math.max(0.02, Math.min(0.98, (wx + 20.4) / 35.2)),
          Math.max(0.03, Math.min(0.98, (wy + 2.25) / 5.95))
        );
      }
      uv.needsUpdate = true;
    },

    // 流線覆瓦甲殼橫截面放樣建模器：消除傳統球體極點縮腰（串珠感），塑造真實米蝦修長圓筒側扁身形！
    // sections 每列為 [x, yTop, yBot, halfW, skirtDrop]，x 由前(+X)往後(-X)排列
    buildShrimpShellGeo(sections, radialSegs, bodyLenX, superPow = 0.86) {
      const K = sections.length;
      const W = radialSegs + 1;
      const vCount = K * W + 2;
      const pos = new Float32Array(vCount * 3);
      const uv = new Float32Array(vCount * 2);
      const idx = new Uint16Array(((K - 1) * radialSegs * 2 + radialSegs * 2) * 3);

      for (let k = 0; k < K; k++) {
        const [sx, yTop, yBot, halfW, skirtDrop = 0] = sections[k];
        const xScaled = sx * bodyLenX;
        const yMid = (yTop + yBot) * 0.5;
        const hUp = Math.max(0.05, (yTop - yBot) * 0.5);
        const hDn = hUp;

        for (let j = 0; j <= radialSegs; j++) {
          const th = ((j % radialSegs) / radialSegs) * Math.PI * 2;
          const c = Math.cos(th);
          const sn = Math.sin(th);
          const absC = Math.abs(c);
          const absSn = Math.abs(sn);

          let py = yMid + (sn >= 0 ? hUp : hDn) * Math.sign(sn) * Math.pow(absSn, superPow);
          let pz = halfW * Math.sign(c) * Math.pow(absC, superPow);

          // 兩側腹甲／鰓蓋下緣自然垂覆成拱形護裙（腹底中央微凹容納步足與泳足）
          if (skirtDrop > 0 && sn < 0.15) {
            const downT = Math.min(1, (0.15 - sn) / 1.15);
            const sideArch = Math.pow(absC, 0.58);
            py -= skirtDrop * downT * sideArch;
            py += skirtDrop * 0.24 * downT * (1 - sideArch);
          }

          const o = (k * W + j) * 3;
          pos[o] = xScaled;
          pos[o + 1] = py;
          pos[o + 2] = pz;
        }
      }

      let t = 0;
      for (let k = 0; k < K - 1; k++) {
        for (let j = 0; j < radialSegs; j++) {
          const a = k * W + j, b = (k + 1) * W + j, c = (k + 1) * W + j + 1, d = k * W + j + 1;
          idx[t++] = a; idx[t++] = c; idx[t++] = b;
          idx[t++] = a; idx[t++] = d; idx[t++] = c;
        }
      }

      // 前後端平滑微縮封口
      for (const [k, ci, isFront] of [[0, K * W, true], [K - 1, K * W + 1, false]]) {
        let cx = 0, cy = 0, cz = 0;
        for (let j = 0; j < radialSegs; j++) {
          const o = (k * W + j) * 3;
          cx += pos[o]; cy += pos[o + 1]; cz += pos[o + 2];
        }
        pos[ci * 3] = cx / radialSegs + (isFront ? 0.06 : -0.06) * bodyLenX;
        pos[ci * 3 + 1] = cy / radialSegs;
        pos[ci * 3 + 2] = cz / radialSegs;
        for (let j = 0; j < radialSegs; j++) {
          const a = k * W + j, b = k * W + j + 1;
          if (isFront) { idx[t++] = ci; idx[t++] = b; idx[t++] = a; }
          else { idx[t++] = ci; idx[t++] = a; idx[t++] = b; }
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeVertexNormals();

      // 焊接圓周接縫 (j=0 與 j=radialSegs) 法線，確保背腹甲面完全光滑無摺痕
      const nrm = geo.attributes.normal.array;
      for (let k = 0; k < K; k++) {
        const s = (k * W) * 3, e = (k * W + radialSegs) * 3;
        const nx = nrm[s] + nrm[e], ny = nrm[s + 1] + nrm[e + 1], nz = nrm[s + 2] + nrm[e + 2];
        const len = Math.hypot(nx, ny, nz) || 1;
        nrm[s] = nrm[e] = nx / len;
        nrm[s + 1] = nrm[e + 1] = ny / len;
        nrm[s + 2] = nrm[e + 2] = nz / len;
      }
      geo.attributes.normal.needsUpdate = true;
      this.applyAnatomicalUVs(geo, 0, 0, bodyLenX);
      return geo;
    },

    createTaperedFilamentGeo(curve, tubularSegs, rStart, rEnd, radialSegs = 5) {
      const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
      const pos = geo.attributes.position;
      const expected = (tubularSegs + 1) * (radialSegs + 1);
      if (pos && pos.count === expected) {
        const pt = new THREE.Vector3();
        for (let i = 0; i <= tubularSegs; i++) {
          const t = i / tubularSegs;
          curve.getPointAt(t, pt);
          const r = rStart + (rEnd - rStart) * Math.pow(t, 0.78);
          for (let j = 0; j <= radialSegs; j++) {
            const idx = i * (radialSegs + 1) + j;
            pos.setXYZ(idx, pt.x + (pos.getX(idx) - pt.x) * r, pt.y + (pos.getY(idx) - pt.y) * r, pt.z + (pos.getZ(idx) - pt.z) * r);
          }
        }
        geo.computeVertexNormals();
      }
      return geo;
    },

    createTailBladeGeo(len, halfW, tipLift, isTelson = false) {
      const geo = new THREE.PlaneGeometry(1, 1, 10, 6);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const s = 0.5 - pos.getX(i);
        const wNorm = pos.getY(i) * 2;
        const widthCurve = isTelson
          ? (Math.sin(Math.pow(s, 0.55) * Math.PI) * (1 - 0.52 * s) + 0.24 * (1 - s))
          : Math.pow(Math.sin(Math.min(1, s * 0.90 + 0.10) * Math.PI * 0.93), 0.58);
        pos.setXYZ(i, -s * len, Math.pow(s, 1.45) * tipLift - (wNorm * wNorm) * 0.16, wNorm * halfW * widthCurve);
        uv.setXY(i, (wNorm + 1) * 0.5, s);
      }
      geo.computeVertexNormals();
      return geo;
    },

    // 128x256 半透明羽毛狀泳足貼圖（中軸羽幹 + 雙側密集纖細羽狀纖毛 Plumose Setae）
    getFeatheryPleopodMaterial(speciesKey, pleoHex) {
      const key = `${speciesKey}_${pleoHex}`;
      if (this.pleopodMatCache.has(key)) return this.pleopodMatCache.get(key);

      const W = 128, H = 256;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.clearRect(0, 0, W, H);

      const col = new THREE.Color(pleoHex);
      const r = Math.round(col.r * 255), gr = Math.round(col.g * 255), b = Math.round(col.b * 255);

      // 半透明柔光羽葉膜底
      const bladeGrad = g.createRadialGradient(64, 96, 4, 64, 128, 76);
      bladeGrad.addColorStop(0.0, `rgba(${r}, ${gr}, ${b}, 0.54)`);
      bladeGrad.addColorStop(0.55, `rgba(${r}, ${gr}, ${b}, 0.24)`);
      bladeGrad.addColorStop(1.0, `rgba(255, 255, 255, 0)`);
      g.fillStyle = bladeGrad;
      g.beginPath();
      g.ellipse(64, 118, 42, 108, 0, 0, Math.PI * 2);
      g.fill();

      // 中央半透明節環羽軸 (Rachis)
      const shaftGrad = g.createLinearGradient(64, 0, 64, 236);
      shaftGrad.addColorStop(0.0, `rgba(252, 255, 252, 0.88)`);
      shaftGrad.addColorStop(0.65, `rgba(${r}, ${gr}, ${b}, 0.68)`);
      shaftGrad.addColorStop(1.0, `rgba(255, 255, 255, 0.12)`);
      g.strokeStyle = shaftGrad;
      g.lineWidth = 4.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(64, 4);
      g.quadraticCurveTo(66, 120, 62, 224);
      g.stroke();

      // 雙側 26 對放射狀纖細透明羽毛纖毛 (Marginal Plumose Setae)
      g.lineCap = 'round';
      for (let i = 1; i <= 26; i++) {
        const t = i / 27;
        const sy = 14 + t * 204;
        const env = Math.sin(Math.pow(t, 0.68) * Math.PI * 0.96);
        const barbLen = 14 + env * 44;
        [-1, 1].forEach((side) => {
          const sx = 64 + side * 1.5;
          const ex = sx + side * barbLen;
          const ey = sy + 18 + t * 14;
          const bGrad = g.createLinearGradient(sx, sy, ex, ey);
          bGrad.addColorStop(0.0, `rgba(250, 255, 252, 0.72)`);
          bGrad.addColorStop(0.60, `rgba(${r}, ${gr}, ${b}, 0.42)`);
          bGrad.addColorStop(1.0, `rgba(255, 255, 255, 0.02)`);
          g.strokeStyle = bGrad;
          g.lineWidth = 1.35 * (1 - t * 0.35);
          g.beginPath();
          g.moveTo(sx, sy);
          g.quadraticCurveTo(sx + side * barbLen * 0.55, sy + 6, ex, ey);
          g.stroke();
        });
      }

      // 頂端流蘇長羽毛
      for (let k = -3; k <= 3; k++) {
        g.strokeStyle = 'rgba(248, 255, 252, 0.48)';
        g.lineWidth = 1.05;
        g.beginPath();
        g.moveTo(62 + k * 3.5, 214);
        g.lineTo(60 + k * 7.5, 252);
        g.stroke();
      }

      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.16,
        clearcoat: 0.9,
        transparent: true,
        opacity: (speciesKey === 'amano' || speciesKey === 'wild') ? 0.88 : 0.78,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      this.pleopodMatCache.set(key, mat);
      return mat;
    },

    // 母蝦頭胸甲後背「彎月形卵巢背鞍 (Ovarian Saddle)」微細卵粒質感材質
    getOvarianSaddleMaterial(speciesKey, translucency) {
      const key = `${speciesKey}_saddle`;
      if (this.saddleMatCache.has(key)) return this.saddleMatCache.get(key);

      const c = document.createElement('canvas');
      c.width = 128; c.height = 64;
      const g = c.getContext('2d');
      const isGlassShrimp = speciesKey === 'amano' || speciesKey === 'wild';
      const baseCol = isGlassShrimp
        ? 'rgba(198, 184, 96, 0.86)'
        : (speciesKey === 'greenJade' || speciesKey === 'blueVelvet'
          ? 'rgba(216, 198, 86, 0.78)'
          : 'rgba(238, 194, 62, 0.86)');

      const grad = g.createRadialGradient(64, 28, 6, 64, 32, 58);
      grad.addColorStop(0.0, baseCol);
      grad.addColorStop(0.72, isGlassShrimp ? 'rgba(176, 162, 78, 0.65)' : 'rgba(222, 172, 48, 0.62)');
      grad.addColorStop(1.0, 'rgba(160, 145, 68, 0.08)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 64);

      // 微距隱約可見的細小未受精卵粒微影
      for (let i = 0; i < 68; i++) {
        const ox = 14 + ((i * 37) % 100);
        const oy = 8 + ((i * 23) % 46);
        g.fillStyle = i % 2 === 0 ? 'rgba(255, 246, 186, 0.36)' : 'rgba(138, 116, 42, 0.28)';
        g.beginPath();
        g.arc(ox, oy, 2.4 + (i % 2) * 0.7, 0, Math.PI * 2);
        g.fill();
      }

      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshLambertMaterial({
        map: tex,
        emissive: isGlassShrimp ? 0x5c5220 : 0x6b4e14,
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: Math.min(0.86, 0.22 + translucency * 0.64),
        depthWrite: false
      });
      this.saddleMatCache.set(key, mat);
      return mat;
    },

    // 逆光與月光夜燈專屬「半透明幾丁質甲殼次表面散射／邊緣晶透光暈 Shader」
    createSubsurfaceCoreMaterial(speciesKey, translucency) {
      const tintHex = speciesKey === 'amano'
        ? 0xd6fff8
        : (speciesKey === 'wild'
          ? 0xdcebd0
          : (speciesKey === 'golden' ? 0xfff0b0 : (speciesKey === 'cherry' ? 0xffaca2 : (speciesKey === 'tennis' ? 0xf0c8a0 : 0xbcf5cc))));
      return new THREE.ShaderMaterial({
        uniforms: {
          uTint: { value: new THREE.Color(tintHex) },
          uMoonTint: { value: new THREE.Color(0x9ce6ff) },
          uLightDir: { value: new THREE.Vector3(0.32, 0.80, 0.50).normalize() },
          uTranslucency: { value: translucency },
          uMoonMix: { value: 0.0 }
        },
        vertexShader: `
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uTint;
          uniform vec3 uMoonTint;
          uniform vec3 uLightDir;
          uniform float uTranslucency;
          uniform float uMoonMix;
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          void main() {
            vec3 N = normalize(vWorldNormal);
            vec3 V = normalize(vViewDir);
            // Fresnel 玻璃甲殼邊緣晶透折射
            float fresnel = pow(1.0 - abs(dot(N, V)), 2.1);
            // 逆光透射（當鏡頭迎著上方／後方主光源觀察時，蝦身內部透出溫潤晶光，襯托深色內臟與背鞍剪影！）
            float backScatter = pow(max(0.0, dot(-V, uLightDir) * 0.65 + 0.35), 1.8);
            float nightGlow = uMoonMix * 0.48;
            vec3 col = mix(uTint, uMoonTint, uMoonMix * 0.68);
            float alpha = uTranslucency * clamp(fresnel * 0.52 + backScatter * 0.34 + nightGlow * (0.25 + fresnel * 0.45), 0.0, 0.72);
            gl_FragColor = vec4(col * (1.05 + backScatter * 0.35 + nightGlow * 0.4), alpha);
          }
        `,
        transparent: true,
        depthWrite: false
      });
    },

    // 卵團幾何：約 22 顆小球合併成一個幾何（所有母蝦共用）
    getEggClutchGeometry() {
      if (this.eggClutchGeo) return this.eggClutchGeo;
      const ball = new THREE.SphereGeometry(0.46, 7, 5);
      const bp = ball.attributes.position.array;
      const bn = ball.attributes.normal.array;
      const bi = ball.index.array;
      const N = 22;
      const vc = bp.length / 3;
      const pos = new Float32Array(bp.length * N);
      const nor = new Float32Array(bn.length * N);
      const idx = new Uint16Array(bi.length * N);
      let seed = 7;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let k = 0; k < N; k++) {
        // 沿腹部前後分布，左右兩串、略往下垂
        const t = k / (N - 1);
        const ox = (t - 0.5) * 7.2 + (rnd() - 0.5) * 0.6;
        const side = k % 2 === 0 ? 1 : -1;
        const oz = side * (0.42 + rnd() * 0.38);
        const oy = -Math.sin(t * Math.PI) * 0.55 - rnd() * 0.3;
        const sc = 0.85 + rnd() * 0.3;
        for (let v = 0; v < vc; v++) {
          const o = (k * vc + v) * 3;
          pos[o] = bp[v * 3] * sc + ox;
          pos[o + 1] = bp[v * 3 + 1] * sc + oy;
          pos[o + 2] = bp[v * 3 + 2] * sc + oz;
          nor[o] = bn[v * 3];
          nor[o + 1] = bn[v * 3 + 1];
          nor[o + 2] = bn[v * 3 + 2];
        }
        for (let i = 0; i < bi.length; i++) idx[k * bi.length + i] = bi[i] + k * vc;
      }
      ball.dispose();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      this.eggClutchGeo = g;
      return g;
    },

    // 卵的顏色依品種（米蝦偏黃綠、水晶蝦偏深褐）
    getEggMaterial(speciesKey) {
      if (!this.eggMatCache) this.eggMatCache = new Map();
      if (this.eggMatCache.has(speciesKey)) return this.eggMatCache.get(speciesKey);
      const colors = {
        cherry: 0xd9b23c, greenJade: 0x9fbe3c, blueVelvet: 0xa6b44a, golden: 0xe3c35c,
        wild: 0x707a3c, crystal: 0x47402c, amano: 0x7c6c3c, tennis: 0x8c6e3c
      };
      const mat = new THREE.MeshPhysicalMaterial({
        color: colors[speciesKey] || 0xb9a046,
        roughness: 0.3,
        clearcoat: 0.6,
        transparent: true,
        opacity: 0.9
      });
      this.eggMatCache.set(speciesKey, mat);
      return mat;
    },

    // 移除一隻蝦的模型：先停止並解除 AnimationMixer 快取，再完整釋放只有牠在用的幾何、材質與所有 PBR 貼圖通道
    disposeShrimpMesh(mesh) {
      if (!mesh) return;
      if (mesh.userData && mesh.userData.tennisRig && mesh.userData.tennisRig.mixer) {
        const mx = mesh.userData.tennisRig.mixer;
        mx.stopAllAction();
        mx.uncacheRoot(mesh);
      }
      const TEX_SLOTS = [
        'map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap',
        'bumpMap', 'emissiveMap', 'alphaMap', 'clearcoatNormalMap', 'envMap'
      ];
      const inUse = new Set();
      for (const [, other] of this.meshes) {
        if (other === mesh) continue;
        other.traverse((o) => {
          if (o.geometry) inUse.add(o.geometry);
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => inUse.add(m));
        });
      }
      const keep = new Set([this.shadowDiscGeo, this.shadowDiscMat, this.scaleMat, this.pleoExopodGeo, this.pleoEndopodGeo, this.eggClutchGeo]);
      if (this.eggMatCache) this.eggMatCache.forEach((m) => keep.add(m));
      const isShared = (x) => Boolean(x && x.userData && x.userData.shared);
      mesh.traverse((o) => {
        if (o.geometry && !inUse.has(o.geometry) && !keep.has(o.geometry) && !isShared(o.geometry)) {
          o.geometry.dispose();
        }
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            if (!m || inUse.has(m) || keep.has(m) || isShared(m)) return;
            for (let i = 0; i < TEX_SLOTS.length; i++) {
              const tex = m[TEX_SLOTS[i]];
              if (tex && tex.isTexture && !isShared(tex)) tex.dispose();
            }
            if (m.uniforms) {
              Object.values(m.uniforms).forEach((u) => {
                const val = u && u.value;
                if (val && val.isTexture && !isShared(val)) val.dispose();
              });
            }
            m.dispose();
          });
        }
      });
    },

    // 泳足羽毛葉幾何（所有蝦共用）
    ensurePleopodGeos() {
      if (this.pleoExopodGeo) return;
      const makeFeatherGeo = (w, h, curveBack) => {
        const fg = new THREE.PlaneGeometry(w, h, 3, 7);
        fg.translate(0, -h * 0.5, 0);
        const fp = fg.attributes.position;
        for (let k = 0; k < fp.count; k++) {
          const yn = Math.max(0, Math.min(1, -fp.getY(k) / h));
          fp.setX(k, fp.getX(k) + Math.pow(yn, 1.45) * -curveBack);
          fp.setZ(k, Math.sin(yn * Math.PI) * 0.18);
        }
        fg.computeVertexNormals();
        return fg;
      };
      this.pleoExopodGeo = makeFeatherGeo(0.98, 3.15, 0.56);
      this.pleoEndopodGeo = makeFeatherGeo(0.74, 2.38, 0.36);
    },

    createShrimpMesh(shrimp) {
      // 網球蝦：專用的程序化模型與動畫（js/tennis3d.js）；沒載入時沿用通用模型
      if (shrimp.speciesKey === 'tennis' && typeof this.createTennisShrimpMesh === 'function') {
        return this.createTennisShrimpMesh(shrimp);
      }
      const speciesKey = shrimp.speciesKey;
      const isFemale = shrimp.gender === 'F';
      const grade = shrimp.crystalGrade || 'tiger';
      const pal = this.getPalette(speciesKey);
      const root = new THREE.Group();
      const bodyGroup = new THREE.Group();
      root.add(bodyGroup);

      const contactShadow = new THREE.Mesh(this.shadowDiscGeo, this.shadowDiscMat);
      root.add(contactShadow);

      const shellMat = this.getCarapaceMaterial(speciesKey, grade);
      const matLeg = new THREE.MeshPhysicalMaterial({
        color: pal.leg,
        roughness: 0.22,
        clearcoat: 0.88,
        transparent: true,
        opacity: 0.78
      });
      const matWhiteTip = new THREE.MeshPhysicalMaterial({
        color: 0xf4fff9,
        roughness: 0.18,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.86
      });
      const matBristle = new THREE.MeshBasicMaterial({
        color: 0xf5fff8,
        transparent: true,
        opacity: 0.56,
        depthWrite: false
      });
      const eyeCorneaMat = this.getCompoundEyeMaterial();
      const eyeCoreMat = new THREE.MeshBasicMaterial({ color: 0x110d0a });
      const whiskerMat = this.getWhiskerMaterial();

      if (!this.scaleMat) {
        this.scaleMat = new THREE.MeshPhysicalMaterial({
          color: 0xe4f7f0,
          roughness: 0.14,
          transparent: true,
          opacity: 0.38,
          depthWrite: false,
          side: THREE.DoubleSide
        });
      }

      // 依真實微距實拍照片（大和藻蝦／極火玫瑰蝦）校正修長流線身形比例：
      // 長高比約 6.0:1（抱卵母蝦）至 6.7:1（修長公蝦），徹底消除臃腫球感與頭腹串珠縮腰！
      const bodyLenX = isFemale ? 0.97 : 1.03;
      const latSlim = isFemale ? 1.04 : 0.88;

      // 1. 一體放樣流線側扁頭胸甲（後緣呈圓筒套筒狀自然覆蓋第一腹節，背線平順前傾、帶有真實微頸溝）
      const carapaceSections = [
        // [x, yTop, yBot, halfW, skirtDrop]
        [13.15, 2.18,  0.42, 0.56 * latSlim, 0.00],
        [12.25, 2.48, -0.26, 1.02 * latSlim, 0.08],
        [10.45, 2.86, -0.84, 1.46 * latSlim, isFemale ? 0.24 : 0.14],
        [ 8.15, 3.10, -1.08, 1.70 * latSlim, isFemale ? 0.40 : 0.22],
        [ 5.45, 3.32, -1.16, 1.82 * latSlim, isFemale ? 0.50 : 0.28],
        [ 2.45, 3.36, -1.12, 1.78 * latSlim, isFemale ? 0.44 : 0.24],
        [ 0.35, 3.28, -0.98, 1.72 * latSlim, isFemale ? 0.32 : 0.18]
      ];
      const headGeo = this.buildShrimpShellGeo(carapaceSections, 26, bodyLenX, 0.86);
      const headMesh = new THREE.Mesh(headGeo, shellMat);
      headMesh.renderOrder = 2.15;
      bodyGroup.add(headMesh);

      // =========================================================
      // 1B. 半透明頭胸甲內部剪影層（逆光晶透次表面核 + 胃囊肝胰腺 + 母蝦彎月背鞍卵巢 + 腹背細腸線）
      // 渲染順序：1.0 次表面透光核 -> 1.2 內部器官與背鞍剪影 -> 2.0/2.15 外層半透明甲殼
      // =========================================================
      const translucencyMap = {
        amano: 1.0,
        wild: 0.96,
        golden: 0.66,
        tennis: 0.28,
        cherry: 0.46,
        greenJade: 0.42,
        blueVelvet: 0.38,
        crystal: 0.10
      };
      const translucency = translucencyMap[speciesKey] ?? 0.45;
      const subsurfaceMat = this.createSubsurfaceCoreMaterial(speciesKey, translucency);

      // 頭胸甲內部透光玉肉核心（向頭胸甲幾何中心微縮包裹，絕不穿出外殼）
      const headSubMesh = new THREE.Mesh(headGeo, subsurfaceMat);
      headSubMesh.position.set(6.75 * bodyLenX * 0.06, 1.10 * 0.08, 0);
      headSubMesh.scale.set(0.94, 0.90, 0.88);
      headSubMesh.renderOrder = 1.0;
      bodyGroup.add(headSubMesh);

      const organOpacity = Math.min(0.84, 0.14 + translucency * 0.68);
      // (a) 前中段胃囊（Gastric Mill）與肝胰腺（Hepatopancreas）雙葉微影
      const gastricGeo = new THREE.SphereGeometry(1, 12, 10);
      gastricGeo.scale(1.16 * bodyLenX, 0.72, 0.62);
      const gastricMesh = new THREE.Mesh(gastricGeo, new THREE.MeshLambertMaterial({
        color: (speciesKey === 'amano' || speciesKey === 'wild') ? 0x382c1e : pal.inner,
        transparent: true,
        opacity: organOpacity * 0.88,
        depthWrite: false
      }));
      gastricMesh.position.set(9.25 * bodyLenX, 1.54, 0);
      gastricMesh.rotation.z = -0.16;
      gastricMesh.renderOrder = 1.2;
      bodyGroup.add(gastricMesh);

      const hepatoGeo = new THREE.SphereGeometry(1, 14, 10);
      hepatoGeo.scale((isFemale ? 2.12 : 2.34) * bodyLenX, isFemale ? 1.00 : 0.90, isFemale ? 0.86 : 0.76);
      const hepatoColor = (speciesKey === 'amano' || speciesKey === 'wild') ? 0x6e4f26 : pal.inner;
      const hepatoMesh = new THREE.Mesh(hepatoGeo, new THREE.MeshLambertMaterial({
        color: hepatoColor,
        emissive: 0x241808,
        emissiveIntensity: 0.15,
        transparent: true,
        opacity: organOpacity * 0.82,
        depthWrite: false
      }));
      hepatoMesh.position.set(6.45 * bodyLenX, 1.38, 0);
      hepatoMesh.rotation.z = -0.06;
      hepatoMesh.renderOrder = 1.2;
      bodyGroup.add(hepatoMesh);

      // (b) 母蝦專屬：彎月馬鞍形卵巢「背鞍（Ovarian Saddle）」微影（緊貼流線頭胸甲後背內壁）
      let saddleMesh = null;
      if (isFemale) {
        const saddleGeo = new THREE.SphereGeometry(1, 18, 12);
        const sPos = saddleGeo.attributes.position;
        for (let i = 0; i < sPos.count; i++) {
          const ux = sPos.getX(i), uy = sPos.getY(i), uz = sPos.getZ(i);
          const saddleWrapY = -Math.pow(Math.abs(uz), 1.35) * 0.86;
          const taperX = 1 - Math.abs(ux) * 0.18;
          sPos.setXYZ(
            i,
            ux * 2.85 * bodyLenX,
            uy * 0.68 * taperX + saddleWrapY + Math.cos(ux * 1.2) * 0.20,
            uz * 1.24 * taperX
          );
        }
        saddleGeo.computeVertexNormals();
        saddleMesh = new THREE.Mesh(saddleGeo, this.getOvarianSaddleMaterial(speciesKey, translucency));
        saddleMesh.position.set(3.40 * bodyLenX, 2.34, 0);
        saddleMesh.rotation.z = 0.06;
        saddleMesh.renderOrder = 1.22;
        bodyGroup.add(saddleMesh);
      }

      // 2. 秀氣柳葉短劍額角（自頭胸甲前背脊平順前伸、微帶上揚鋸齒，與眼窩構成真實米蝦清秀吻部）
      const rostrumLen = 5.65 * bodyLenX;
      const rostrumGeo = new THREE.SphereGeometry(1, 20, 12);
      const rPos = rostrumGeo.attributes.position;
      for (let i = 0; i < rPos.count; i++) {
        const nx = (rPos.getX(i) + 1) * 0.5;
        const uy = rPos.getY(i), uz = rPos.getZ(i);
        const taper = Math.pow(1 - nx, 0.84);
        const dorsalTeeth = (uy > 0.18 && nx > 0.10 && nx < 0.88)
          ? Math.max(0, Math.sin(nx * Math.PI * 10)) * 0.13 * (1 - nx * 0.35)
          : 0;
        const archLine = -nx * 0.34 + Math.pow(nx, 2.15) * 0.24;
        rPos.setXYZ(
          i,
          nx * rostrumLen,
          uy * (0.54 * taper + 0.03) + archLine + dorsalTeeth,
          uz * (0.20 * taper + 0.018)
        );
      }
      rostrumGeo.computeVertexNormals();
      this.applyAnatomicalUVs(rostrumGeo, 11.95 * bodyLenX, 2.26, bodyLenX);
      const rostrumMesh = new THREE.Mesh(rostrumGeo, shellMat);
      rostrumMesh.position.set(11.95 * bodyLenX, 2.26, 0);
      rostrumMesh.renderOrder = 2;
      bodyGroup.add(rostrumMesh);

      const pedSegGeo = new THREE.CylinderGeometry(0.12, 0.18, 2.85 * bodyLenX, 7);
      pedSegGeo.rotateZ(-Math.PI / 2);
      const maxillipedGeo = new THREE.CylinderGeometry(0.045, 0.10, 3.1 * bodyLenX, 6);
      maxillipedGeo.rotateZ(-Math.PI / 2 + 0.30);
      [-1, 1].forEach((side) => {
        const ped = new THREE.Mesh(pedSegGeo, matLeg);
        ped.position.set(13.05 * bodyLenX, 1.42, side * 0.38);
        ped.rotation.y = -side * 0.08;
        ped.rotation.z = -0.08;
        bodyGroup.add(ped);

        const pedRing = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), matWhiteTip);
        pedRing.position.set(14.35 * bodyLenX, 1.30, side * 0.48);
        bodyGroup.add(pedRing);

        const mxp = new THREE.Mesh(maxillipedGeo, matLeg);
        mxp.position.set(11.85 * bodyLenX, 0.36, side * 0.44);
        mxp.rotation.y = -side * 0.10;
        bodyGroup.add(mxp);
      });

      // 3. 覆瓦狀連續漸收六節流線腹甲（第 2~3 節自然微拱背弧 + 母蝦溫潤第 2 腹節圓裙 + 修長圓筒第 6 腹節尾柄！）
      const s2Skirt = isFemale ? 1.12 : 0.40;
      const somiteSectionList = [
        // 第 1 腹節：前端收納於頭胸甲後套筒內，後緣覆疊第 2 腹節
        {
          order: 2.0,
          sections: [
            [ 0.85, 3.22, -0.88, 1.62 * latSlim, isFemale ? 0.26 : 0.14],
            [-0.75, 3.34, -0.94, 1.68 * latSlim, isFemale ? 0.54 : 0.24],
            [-2.35, 3.42, -0.96, 1.71 * latSlim, isFemale ? 0.58 : 0.26]
          ]
        },
        // 第 2 腹節：經典米蝦馬鞍型圓潤側甲（前後覆蓋第 1、3 腹節，母蝦護卵腹裙飽滿優雅而不臃腫）
        {
          order: 2.12,
          sections: [
            [-1.75, 3.39, -0.94, 1.68 * latSlim, s2Skirt * 0.58],
            [-3.75, 3.48, -1.00, 1.76 * latSlim, s2Skirt],
            [-5.75, 3.44, -0.95, 1.66 * latSlim, s2Skirt * 0.64]
          ]
        },
        // 第 3 腹節：Caridina / Neocaridina 自然微拱背脊最高轉折處
        {
          order: 2.02,
          sections: [
            [-5.25, 3.43, -0.92, 1.61 * latSlim, isFemale ? 0.66 : 0.26],
            [-7.15, 3.34, -0.84, 1.54 * latSlim, isFemale ? 0.74 : 0.28],
            [-9.05, 3.12, -0.72, 1.45 * latSlim, isFemale ? 0.52 : 0.20]
          ]
        },
        // 第 4 腹節：向尾端平滑斜收
        {
          order: 2.0,
          sections: [
            [ -8.60, 3.10, -0.68, 1.41 * latSlim, isFemale ? 0.34 : 0.14],
            [-10.35, 2.88, -0.54, 1.31 * latSlim, isFemale ? 0.28 : 0.12],
            [-12.10, 2.64, -0.40, 1.20 * latSlim, isFemale ? 0.18 : 0.08]
          ]
        },
        // 第 5 腹節：緊緻圓潤過渡至尾柄
        {
          order: 2.0,
          sections: [
            [-11.70, 2.62, -0.38, 1.16 * latSlim, 0.08],
            [-13.35, 2.38, -0.24, 1.05 * latSlim, 0.06],
            [-14.95, 2.14, -0.10, 0.94 * latSlim, 0.02]
          ]
        },
        // 第 6 腹節：真實米蝦標誌性的修長纖細圓筒狀尾柄（Peduncle）
        {
          order: 2.0,
          sections: [
            [-14.60, 2.11, -0.08, 0.91 * latSlim, 0.0],
            [-17.10, 1.88,  0.05, 0.77 * latSlim, 0.0],
            [-19.55, 1.66,  0.16, 0.64 * latSlim, 0.0]
          ]
        }
      ];

      const abdomenPivot = new THREE.Group();
      bodyGroup.add(abdomenPivot);

      // 腹部半透明肌理透光核 + 貫穿背側的細長腸線剪影（精準收束於修長新腹甲內）
      if (translucency > 0.22) {
        const abdCoreCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.35 * bodyLenX, 1.24, 0),
          new THREE.Vector3(-5.6 * bodyLenX, 1.34, 0),
          new THREE.Vector3(-11.8 * bodyLenX, 1.14, 0),
          new THREE.Vector3(-18.4 * bodyLenX, 0.92, 0)
        ]);
        const abdSubMesh = new THREE.Mesh(
          this.createTaperedFilamentGeo(abdCoreCurve, 14, isFemale ? 1.30 : 1.14, 0.46, 8),
          subsurfaceMat
        );
        abdSubMesh.scale.set(1, 1.05, 0.78);
        abdSubMesh.renderOrder = 1.0;
        abdomenPivot.add(abdSubMesh);

        const gutCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.6 * bodyLenX, 2.54, 0),
          new THREE.Vector3(-4.5 * bodyLenX, 2.86, 0),
          new THREE.Vector3(-11.2 * bodyLenX, 2.18, 0),
          new THREE.Vector3(-18.8 * bodyLenX, 1.24, 0)
        ]);
        const gutMesh = new THREE.Mesh(
          this.createTaperedFilamentGeo(gutCurve, 16, 0.18, 0.075, 5),
          new THREE.MeshBasicMaterial({
            color: 0x38321e,
            transparent: true,
            opacity: Math.min(0.62, translucency * 0.56),
            depthWrite: false
          })
        );
        gutMesh.renderOrder = 1.24;
        abdomenPivot.add(gutMesh);
      }

      somiteSectionList.forEach((scfg) => {
        const g = this.buildShrimpShellGeo(scfg.sections, 22, bodyLenX, 0.87);
        const m = new THREE.Mesh(g, shellMat);
        m.renderOrder = scfg.order;
        abdomenPivot.add(m);
      });

      // 4. 修長精緻半透明五葉扇形尾扇（無縫銜接第 6 腹節纖細尾柄末端）
      const tailPivot = new THREE.Group();
      tailPivot.position.set(-19.35 * bodyLenX, 0.96, 0);
      abdomenPivot.add(tailPivot);
      const tailColorHex = speciesKey === 'greenJade'
        ? 0x6f9420
        : ((pal.banded && grade !== 'mosura') ? pal.alt : pal.main);
      const tailGradMat = this.getTailFanMaterial(speciesKey, tailColorHex);

      const uropods = [];
      const telsonMesh = new THREE.Mesh(this.createTailBladeGeo(5.4, 0.84, 0.56, true), tailGradMat);
      telsonMesh.position.set(0, 0.16, 0);
      telsonMesh.rotation.z = -0.07;
      telsonMesh.renderOrder = 3;
      tailPivot.add(telsonMesh);

      [
        { side: -1, baseYaw: -0.22, len: 5.9, halfW: 1.22, lift: 0.66, yOff: 0.06 },
        { side:  1, baseYaw:  0.22, len: 5.9, halfW: 1.22, lift: 0.66, yOff: 0.06 },
        { side: -1, baseYaw: -0.44, len: 6.4, halfW: 1.34, lift: 0.74, yOff: -0.04 },
        { side:  1, baseYaw:  0.44, len: 6.4, halfW: 1.34, lift: 0.74, yOff: -0.04 }
      ].forEach((uDef) => {
        const blade = new THREE.Mesh(this.createTailBladeGeo(uDef.len, uDef.halfW, uDef.lift, false), tailGradMat);
        blade.position.set(0.18, uDef.yOff, uDef.side * 0.26);
        blade.rotation.y = uDef.baseYaw;
        blade.rotation.z = -0.07;
        blade.renderOrder = 3;
        tailPivot.add(blade);
        uropods.push({ mesh: blade, baseYaw: uDef.baseYaw });
      });

      // 5. 精準比例烏亮黑曜複眼與眼窩短眼柄（直徑縮小約 36% 並收攏於額角基部眼窩，告別外凸青蛙大眼！）
      const stalkGeo = new THREE.CylinderGeometry(0.27, 0.38, 1.15, 10);
      stalkGeo.rotateX(Math.PI / 2);
      const eyeGeo = new THREE.SphereGeometry(0.68, 16, 14);
      eyeGeo.scale(1.08, 0.96, 0.94);
      const pupilCoreGeo = new THREE.SphereGeometry(0.42, 10, 10);
      const glintGeo = new THREE.SphereGeometry(0.125, 6, 6);
      const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const scaphGeo = this.createTailBladeGeo(3.9, 0.72, 0.06, false);
      scaphGeo.rotateY(Math.PI);

      [-1, 1].forEach((side) => {
        const stalk = new THREE.Mesh(stalkGeo, shellMat);
        stalk.position.set(12.06 * bodyLenX, 2.02, side * 0.72);
        stalk.rotation.y = -side * 0.40;
        bodyGroup.add(stalk);

        const eye = new THREE.Mesh(eyeGeo, eyeCorneaMat);
        eye.position.set(12.56 * bodyLenX, 2.14, side * 1.22);
        eye.rotation.y = side > 0 ? 0 : Math.PI;
        bodyGroup.add(eye);

        const pupilCore = new THREE.Mesh(pupilCoreGeo, eyeCoreMat);
        pupilCore.position.set(12.60 * bodyLenX, 2.14, side * 1.32);
        bodyGroup.add(pupilCore);

        const glint = new THREE.Mesh(glintGeo, glintMat);
        glint.position.set(12.82 * bodyLenX, 2.38, side * 1.48);
        bodyGroup.add(glint);

        const scaph = new THREE.Mesh(scaphGeo, this.scaleMat);
        scaph.position.set(12.4 * bodyLenX, 1.22, side * 0.88);
        scaph.rotation.y = side * 0.14;
        bodyGroup.add(scaph);
      });

      // 6. 髮絲級極細觸角群（無縫銜接前端觸角柄）
      const antLen = isFemale ? 0.98 : 1.14;
      const antPivot = new THREE.Group();
      antPivot.position.set(14.35 * bodyLenX, 1.30, 0);
      bodyGroup.add(antPivot);
      [-1, 1].forEach((side) => {
        const cDown = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.0, side * 0.50),
          new THREE.Vector3(3.4 * antLen, -1.5, side * 1.9),
          new THREE.Vector3(5.4 * antLen, -5.2, side * 3.1),
          new THREE.Vector3(4.2 * antLen, -8.8, side * 3.5)
        ]);
        antPivot.add(new THREE.Mesh(this.createTaperedFilamentGeo(cDown, 14, 0.068, 0.016, 5), whiskerMat));

        const cFwd = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.08, side * 0.56),
          new THREE.Vector3(7.0 * antLen, 0.32, side * 2.6),
          new THREE.Vector3(15.2 * antLen, -0.7, side * 5.0)
        ]);
        antPivot.add(new THREE.Mesh(this.createTaperedFilamentGeo(cFwd, 14, 0.062, 0.015, 5), whiskerMat));

        const cUp = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.14, side * 0.54),
          new THREE.Vector3(5.2 * antLen, 3.1, side * 2.4),
          new THREE.Vector3(12.4 * antLen, 4.8, side * 4.4)
        ]);
        antPivot.add(new THREE.Mesh(this.createTaperedFilamentGeo(cUp, 12, 0.058, 0.015, 5), whiskerMat));

        const cBack = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-1.8 * bodyLenX, -0.15, side * 1.05),
          new THREE.Vector3(1.4, -0.45, side * 3.8),
          new THREE.Vector3(-6.0 * antLen, 0.7, side * 5.8),
          new THREE.Vector3(-18.5 * antLen, 2.2, side * 4.8),
          new THREE.Vector3(-32.0 * antLen, 3.4, side * 3.2)
        ]);
        antPivot.add(new THREE.Mesh(this.createTaperedFilamentGeo(cBack, 22, 0.075, 0.016, 5), whiskerMat));
      });

      // 7. 最前兩對細短靈巧、會快速一開一合「捏食刷藻」的前小鉗腳（Articulated Pinching Chelipeds）
      const chelipeds = [];
      const palmGeo = new THREE.SphereGeometry(1, 8, 7);
      palmGeo.scale(0.165, 0.34, 0.135);
      palmGeo.translate(0, -0.22, 0);
      const jawFingerGeo = new THREE.ConeGeometry(0.068, 0.86, 6);
      jawFingerGeo.rotateX(Math.PI);
      jawFingerGeo.translate(0, -0.42, 0);
      const setaGeo = new THREE.CylinderGeometry(0.013, 0.004, 0.62, 4);
      setaGeo.translate(0, -0.30, 0);
      const isTennis = speciesKey === 'tennis';
      const fanSetaGeo = new THREE.CylinderGeometry(0.030, 0.006, 1.0, 4);
      fanSetaGeo.translate(0, -0.5, 0);
      const fanSetaMat = new THREE.MeshBasicMaterial({
        color: 0xf3e2c8,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });

      for (let i = 0; i < 2; i++) {
        // 第一對最短巧緊貼口器下方、第二對次之，與後方三對修長步足形成鮮明解剖分層！
        const upperLen = i === 0 ? 1.85 : 2.30;
        const lowerLen = i === 0 ? 1.95 : 2.40;
        const upperChelaGeo = new THREE.CylinderGeometry(0.135, 0.105, upperLen, 7);
        upperChelaGeo.translate(0, -upperLen * 0.5, 0);
        const lowerChelaGeo = new THREE.CylinderGeometry(0.108, 0.082, lowerLen, 7);
        lowerChelaGeo.translate(0, -lowerLen * 0.5, 0);

        [-1, 1].forEach((side) => {
          const chelaPivot = new THREE.Group();
          chelaPivot.position.set((10.55 - i * 1.48) * bodyLenX, -0.46 - i * 0.12, side * (0.72 + i * 0.12));

          const upper = new THREE.Mesh(upperChelaGeo, matLeg);
          upper.rotation.z = -0.22 - i * 0.08;
          upper.rotation.x = side * 0.16;
          chelaPivot.add(upper);

          const ex = -Math.sin(0.22 + i * 0.08) * upperLen;
          const ey = -Math.cos(0.22 + i * 0.08) * upperLen;
          const ez = side * 0.28;

          const elbowBead = new THREE.Mesh(new THREE.SphereGeometry(0.125, 6, 6), matWhiteTip);
          elbowBead.position.set(ex, ey, ez);
          chelaPivot.add(elbowBead);

          const elbowPivot = new THREE.Group();
          elbowPivot.position.set(ex, ey, ez);
          elbowPivot.rotation.z = 1.24;
          elbowPivot.add(new THREE.Mesh(lowerChelaGeo, matLeg));

          if (isTennis) {
            // 網球蝦：螯指特化為一束長剛毛，張開時呈「網球拍／扇子」狀濾食懸浮微粒
            const fanPivot = new THREE.Group();
            fanPivot.position.set(0, -lowerLen - 0.05, 0);
            const setae = [];
            const SETA_N = 16;
            for (let k = 0; k < SETA_N; k++) {
              const t = k / (SETA_N - 1) - 0.5;
              const sp = new THREE.Group();
              const len = 1.95 - Math.abs(t) * 0.55;
              const mesh = new THREE.Mesh(fanSetaGeo, fanSetaMat);
              mesh.scale.y = len;
              sp.add(mesh);
              sp.userData.spread = t;
              sp.userData.tilt = (k % 2 === 0 ? 1 : -1) * 0.10;
              fanPivot.add(sp);
              setae.push(sp);
            }
            elbowPivot.add(fanPivot);
            chelaPivot.add(elbowPivot);
            bodyGroup.add(chelaPivot);
            chelipeds.push({ pivot: chelaPivot, elbow: elbowPivot, upperFinger: null, lowerFinger: null, fan: fanPivot, setae, idx: i, side });
            return;
          }

          // 微膨掌節 (Chela Palm / Manus)
          const palm = new THREE.Mesh(palmGeo, matWhiteTip);
          palm.position.set(0, -lowerLen + 0.06, 0);
          elbowPivot.add(palm);

          // 可動上指節 (Dactylus) 與對合下指節 (Pollex)：支援即時快速一開一合捏食動畫！
          const makePincerJaw = (dirSign) => {
            const jawPivot = new THREE.Group();
            jawPivot.position.set(dirSign * 0.045, -lowerLen - 0.18, 0);
            const fMesh = new THREE.Mesh(jawFingerGeo, matWhiteTip);
            fMesh.rotation.z = -dirSign * 0.06;
            jawPivot.add(fMesh);
            [-0.24, 0, 0.24].forEach((sAng) => {
              const seta = new THREE.Mesh(setaGeo, matBristle);
              seta.position.set(0, -0.78, 0);
              seta.rotation.z = sAng + dirSign * 0.10;
              jawPivot.add(seta);
            });
            return jawPivot;
          };

          const upperFinger = makePincerJaw(1);
          const lowerFinger = makePincerJaw(-1);
          upperFinger.rotation.z = 0.22;
          lowerFinger.rotation.z = -0.22;
          elbowPivot.add(upperFinger);
          elbowPivot.add(lowerFinger);

          chelaPivot.add(elbowPivot);
          bodyGroup.add(chelaPivot);
          chelipeds.push({ pivot: chelaPivot, elbow: elbowPivot, upperFinger, lowerFinger, idx: i, side });
        });
      }

      // 8. 多節半透明節環步足與尖爪指節（Pereiopods with Banded Joints & Dactylus Claws — 纖細修長匹配新流線身形）
      const legs = [];
      const thighLen = 3.45, shinLen = 5.15;
      const coxaGeo = new THREE.SphereGeometry(0.18, 6, 6);
      const thighGeo = new THREE.CylinderGeometry(0.145, 0.108, thighLen, 7);
      thighGeo.translate(0, -thighLen * 0.5, 0);
      const kneeBeadGeo = new THREE.SphereGeometry(0.135, 6, 6);
      const shinGeo = new THREE.CylinderGeometry(0.105, 0.046, shinLen, 7);
      shinGeo.translate(0, -shinLen * 0.5, 0);
      const clawGeo = new THREE.ConeGeometry(0.048, 1.05, 5);
      clawGeo.rotateX(Math.PI);
      clawGeo.translate(0, -0.50, 0);

      for (let i = 0; i < 3; i++) {
        [-1, 1].forEach((side) => {
          const legPivot = new THREE.Group();
          legPivot.position.set((6.55 - i * 2.45) * bodyLenX, -0.86, side * (1.06 * latSlim));
          const baseHipZ = 0.64 - i * 0.28, baseKneeZ = -0.94 + i * 0.22;

          const coxa = new THREE.Mesh(coxaGeo, matWhiteTip);
          legPivot.add(coxa);

          const thighHolder = new THREE.Group();
          thighHolder.rotation.x = side * 0.26;
          thighHolder.rotation.z = baseHipZ;
          thighHolder.add(new THREE.Mesh(thighGeo, matLeg));

          const midBand = new THREE.Mesh(kneeBeadGeo, matWhiteTip);
          midBand.scale.set(0.88, 0.65, 0.88);
          midBand.position.set(0, -thighLen * 0.52, 0);
          thighHolder.add(midBand);

          const kneeRing = new THREE.Mesh(kneeBeadGeo, matWhiteTip);
          kneeRing.position.set(0, -thighLen, 0);
          thighHolder.add(kneeRing);

          const kneePivot = new THREE.Group();
          kneePivot.position.set(0, -thighLen, 0);
          kneePivot.rotation.z = baseKneeZ;
          kneePivot.rotation.x = -side * 0.12;
          kneePivot.add(new THREE.Mesh(shinGeo, matLeg));

          const ankleRing = new THREE.Mesh(kneeBeadGeo, matWhiteTip);
          ankleRing.scale.set(0.55, 0.55, 0.55);
          ankleRing.position.set(0, -shinLen * 0.62, 0);
          kneePivot.add(ankleRing);

          const dactylClaw = new THREE.Mesh(clawGeo, matWhiteTip);
          dactylClaw.position.set(0, -shinLen + 0.08, 0);
          dactylClaw.rotation.z = 0.16;
          kneePivot.add(dactylClaw);

          thighHolder.add(kneePivot);
          legPivot.add(thighHolder);
          bodyGroup.add(legPivot);
          legs.push({ pivot: legPivot, knee: kneePivot, baseKneeZ, idx: i, side });
        });
      }

      // 9. 腹下五對「透明分層雙葉羽毛狀泳足（Biramous Plumose Pleopods）」
      const pleopods = [];
      this.ensurePleopodGeos();
      const pleoFeatherMat = this.getFeatheryPleopodMaterial(speciesKey, pal.pleopod);
      const protopodGeo = new THREE.CylinderGeometry(0.11, 0.08, 0.72, 5);
      protopodGeo.translate(0, -0.34, 0);
      const pleoSizeProfile = [0.94, 1.08, 1.04, 0.88, 0.72];

      for (let i = 0; i < 5; i++) {
        const pScale = pleoSizeProfile[i] * (isFemale ? 1.04 : 0.92);
        [-1, 1].forEach((side) => {
          const pleoPivot = new THREE.Group();
          pleoPivot.position.set(
            (-1.10 - i * 2.92) * bodyLenX,
            -0.36 + (i > 2 ? (i - 2) * 0.14 : 0),
            side * (0.78 - i * 0.08) * latSlim
          );
          pleoPivot.scale.setScalar(pScale);

          const baseStem = new THREE.Mesh(protopodGeo, matWhiteTip);
          baseStem.rotation.x = side * 0.12;
          pleoPivot.add(baseStem);

          // 外肢羽毛葉 (Exopodite) — 側向微張，形成外層羽翼
          const exopod = new THREE.Mesh(this.pleoExopodGeo, pleoFeatherMat);
          exopod.position.set(0, -0.62, side * 0.10);
          exopod.rotation.order = 'YXZ';
          exopod.rotation.y = side * 0.34;
          exopod.rotation.x = side * 0.22;
          exopod.renderOrder = 2.6;
          pleoPivot.add(exopod);

          // 內肢羽毛葉 (Endopodite) — 內層交錯分層，游動拍打時呈現豐富雙層羽狀波浪！
          const endopod = new THREE.Mesh(this.pleoEndopodGeo, pleoFeatherMat);
          endopod.position.set(-0.10, -0.66, -side * 0.06);
          endopod.rotation.order = 'YXZ';
          endopod.rotation.y = -side * 0.18;
          endopod.rotation.x = side * 0.06;
          endopod.rotation.z = -0.18;
          endopod.renderOrder = 2.55;
          pleoPivot.add(endopod);

          abdomenPivot.add(pleoPivot);
          pleopods.push({ pivot: pleoPivot, exopod, endopod, idx: i, side });
        });
      }

      // 10. 母蝦抱卵：腹下泳足間的一團卵（精準收攏於第 2~3 腹節圓弧護卵裙內）
      let eggMesh = null;
      if (isFemale) {
        eggMesh = new THREE.Mesh(this.getEggClutchGeometry(), this.getEggMaterial(speciesKey));
        eggMesh.position.set(-5.1 * bodyLenX, -1.08, 0);
        eggMesh.scale.set(bodyLenX * 0.92, 0.86, 0.82);
        eggMesh.visible = false;
        eggMesh.renderOrder = 2.5;
        abdomenPivot.add(eggMesh);
      }

      root.userData = {
        saddleMesh,
        eggMesh,
        bodyGroup,
        contactShadow,
        abdomenPivot,
        tailPivot,
        uropods,
        antPivot,
        chelipeds,
        legs,
        pleopods,
        subsurfaceMat,
        isTennis
      };
      return root;
    },

    updateDeskSurface() {
      if (!this.deskMesh) return;
      this.deskMesh.material.map = state.deskMode === 'concrete' ? this.getConcreteTexture() : this.getWalnutTexture();
      this.deskMesh.material.roughness = state.deskMode === 'concrete' ? 0.82 : 0.46;
      this.deskMesh.material.needsUpdate = true;
    },

    resize(w, h) {
      if (!this.enabled || !this.renderer || !this.camera) return;
      this.renderer.setPixelRatio(App.getOptimalPixelRatio());
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      const fovRad = (this.camera.fov * Math.PI) / 180;
      this.baseCamZ = (h / 2) / Math.tan(fovRad / 2);
      this.camera.updateProjectionMatrix();
      App.PostProcessor.resize(this.renderer, w, h);
      this.rebuildEnvironment3D();
    },

    // 生態系統：硝酸鹽高時水微微泛黃綠、變混濁（0 = 清澈，1 = 最混濁）
    waterMurk: 0,
    setWaterMurk(k) {
      const v = Math.max(0, Math.min(1, k || 0));
      if (Math.abs(v - this.waterMurk) < 0.04 && !(v === 0 && this.waterMurk > 0)) return;
      this.waterMurk = v;
      if (this.enabled && this.scene && this.scene.fog) this.updateThemeLighting(state.lightMode);
    },

    updateThemeLighting(mode) {
      const theme = LIGHT_THEMES[mode] || LIGHT_THEMES.solar;
      const submergedBoost = this.isSubmerged ? 1.55 : 1.0;
      // 混濁度：霧色往黃綠靠、霧變濃
      const murk = this.waterMurk || 0;
      if (!this._murkFog) {
        this._murkFog = new THREE.Color();
        this._murkTint = new THREE.Color(0xb8c27e);
      }
      this._murkFog.setHex(theme.fogColor).lerp(this._murkTint, murk * 0.42);
      const fogDensity = theme.fogDensity * submergedBoost * (1 + murk * 0.9);
      this.scene.fog.color.copy(this._murkFog);
      this.scene.fog.density = fogDensity;

      this.hemiLight.color.setHex(theme.hemiSky);
      this.hemiLight.groundColor.setHex(theme.hemiGround);
      this.hemiLight.intensity = theme.hemiInt;

      this.sunLight.color.setHex(theme.sunColor);
      this.sunLight.intensity = theme.sunInt;

      this.fillLight.color.setHex(theme.fillColor);
      this.fillLight.intensity = theme.fillInt;

      if (this.terrainMat) {
        this.terrainMat.uniforms.uCausticColor.value.set(theme.causticColor[0], theme.causticColor[1], theme.causticColor[2]);
        this.terrainMat.uniforms.uCausticStrength.value = theme.causticStrength;
        this.terrainMat.uniforms.uFogColor.value.copy(this._murkFog);
        this.terrainMat.uniforms.uFogDensity.value = fogDensity;
        this.terrainMat.uniforms.uLightTint.value.setHex(mode === 'golden' ? 0xffe6c4 : (mode === 'moon' ? 0x8fb8d8 : 0xffffff));
      }

      if (this.waterSurfaceMat) {
        this.waterSurfaceMat.uniforms.uSkyColor.value.setHex(mode === 'golden' ? 0xfff0d6 : (mode === 'moon' ? 0x8cc8ed : 0xf6fffd));
        this.waterSurfaceMat.uniforms.uTintColor.value.setHex(theme.waterTint);
        this.waterSurfaceMat.uniforms.uFlowStrength.value = state.flowOn ? 1.0 : 0.25;
      }

      const mistBack = this.rimlessTankGroup && this.rimlessTankGroup.getObjectByName('mistBackdrop');
      if (mistBack) {
        // 當 360° 自由視角繞到魚缸側面與背面時，自動淡化後景霧貼，讓玩家能從背面超白玻璃清澈透視全缸！
        const camZ = this.camera ? this.camera.position.z : 500;
        const frontVisibility = Math.max(0.05, Math.min(1.0, (camZ + 60) / 200));
        if (mistBack.userData.nebula && typeof this.tintNebulaBackdrop === 'function') {
          this.tintNebulaBackdrop(mistBack, mode, frontVisibility);
        } else {
          mistBack.material.color.setHex(theme.backPanel);
          mistBack.material.opacity = theme.backOpacity * frontVisibility;
        }
      }

      for (const shaft of this.sunShaftGroup.children) {
        shaft.material.color.setHex(mode === 'golden' ? 0xffd596 : (mode === 'moon' ? 0x8ec8f0 : 0xfffef8));
      }
    },

    worldToScreen(wx, wy2d, wz = 0) {
      if (!this.enabled || !this.camera) return { x: wx, y: wy2d, visible: true };
      const v = this._projVec.set(wx, -wy2d, wz);
      v.project(this.camera);
      return {
        x: (v.x * 0.5 + 0.5) * state.width,
        y: (-v.y * 0.5 + 0.5) * state.height,
        visible: v.z >= -1.0 && v.z <= 1.0
      };
    },

    screenToWorld(sx, sy, targetZ = 0) {
      if (!this.enabled || !this.camera) return { x: sx, y: sy, z: targetZ };
      const ndcX = (sx / Math.max(1, state.width)) * 2 - 1;
      const ndcY = -(sy / Math.max(1, state.height)) * 2 + 1;
      const vec = this._rayVec.set(ndcX, ndcY, 0.5).unproject(this.camera);
      const dir = this._rayDir.copy(vec).sub(this.camera.position).normalize();

      // 高角度俯視時（如水鏡鳥瞰），優先與缸體中段水平面求交再反推座標，避免近乎平行的 Z 平面射線發散
      const hzLimit = Math.max(80, (state.halfDepth || 220) - 10);
      if (Math.abs(dir.y) > Math.abs(dir.z) * 1.65 && state.mode !== 'decor') {
        const midY3D = -((state.tankTop + state.tankBottom) * 0.55);
        const ty = (midY3D - this.camera.position.y) / (Math.abs(dir.y) < 0.0001 ? -0.0001 : dir.y);
        if (ty > 0) {
          const wx = this.camera.position.x + dir.x * ty;
          const wz = Math.max(-hzLimit, Math.min(hzLimit, this.camera.position.z + dir.z * ty));
          return { x: wx, y: -midY3D, z: wz };
        }
      }

      if (Math.abs(dir.z) < 0.0001) return { x: sx, y: sy, z: targetZ };
      const t = (targetZ - this.camera.position.z) / dir.z;
      return {
        x: this.camera.position.x + dir.x * t,
        y: -(this.camera.position.y + dir.y * t),
        z: targetZ
      };
    },

    // 精準投射螢幕座標至 3D 動態水波表面（讓水鏡鳥瞰、斜角與平視點擊水面都能在準確 3D 位置激起漣漪！）
    screenToWaterSurface(sx, sy) {
      if (!this.enabled || !this.camera) return null;
      const halfZ = state.halfDepth || 220;
      const waterY2D = state.tankTop + (state.tankBottom - state.tankTop) * 0.058;
      const waterY3D = -waterY2D;
      const ndcX = (sx / Math.max(1, state.width)) * 2 - 1;
      const ndcY = -(sy / Math.max(1, state.height)) * 2 + 1;
      const vec = this._rayVec.set(ndcX, ndcY, 0.5).unproject(this.camera);
      const dir = this._rayDir.copy(vec).sub(this.camera.position).normalize();
      if (Math.abs(dir.y) < 0.004) return null;
      const t = (waterY3D - this.camera.position.y) / dir.y;
      if (t <= 0) return null;
      const wx = this.camera.position.x + dir.x * t;
      const wz = this.camera.position.z + dir.z * t;
      if (wx >= state.tankLeft && wx <= state.tankRight && wz >= -halfZ && wz <= halfZ) {
        return { x: wx, y: waterY2D, z: wz, face: 'top' };
      }
      return null;
    },

    // 精準投射螢幕座標至六面無邊框超白玻璃裸缸（正面、背面、左側、右側或頂部水面），點擊玻璃缸外桌面則回傳 null！
    screenToTankGlass(sx, sy) {
      if (!this.enabled || !this.camera || !App.PhysicsEngine || !App.PhysicsEngine.intersectRayTankGlassBox) return null;
      const ndcX = (sx / Math.max(1, state.width)) * 2 - 1;
      const ndcY = -(sy / Math.max(1, state.height)) * 2 + 1;
      const vec = this._rayVec.set(ndcX, ndcY, 0.5).unproject(this.camera);
      const dir = this._rayDir.copy(vec).sub(this.camera.position).normalize();
      const cam = this.camera.position;
      const hit = App.PhysicsEngine.intersectRayTankGlassBox(cam.x, cam.y, cam.z, dir.x, dir.y, dir.z);
      if (!hit || !hit.hit) return null;
      return {
        x: hit.x,
        y: hit.y2d,
        z: hit.z,
        face: hit.face
      };
    },

    clampFreeTarget() {
      const hz = state.halfDepth || 220;
      const minX = state.tankLeft - 360;
      const maxX = state.tankRight + 360;
      const minY3D = -state.tankBottom + 4;
      const maxY3D = -state.tankTop + 240;
      const maxZ = hz + 360;
      this.freeTargetX = Math.max(minX, Math.min(maxX, this.freeTargetX));
      this.freeTargetY3D = Math.max(minY3D, Math.min(maxY3D, this.freeTargetY3D));
      this.freeTargetZ = Math.max(-maxZ, Math.min(maxZ, this.freeTargetZ));
    },

    // 從當前鏡頭姿態無縫接管為真 6-DOF 自由視角（零跳動、零角度牆！）
    syncOrbitFromActive() {
      const wrappedYaw = Math.atan2(Math.sin(this.activeYaw), Math.cos(this.activeYaw));
      this.activeYaw = wrappedYaw;
      this.orbitYaw = wrappedYaw;
      this.orbitPitch = Math.max(-1.32, Math.min(1.52, this.activePitch));
      this.freeDist = Math.max(38, Math.min(2600, this.activeDist || (this.baseCamZ * this.activeDistMul)));
      this.freeTargetX = this.activeFocusX;
      this.freeTargetY3D = -this.activeFocusY;
      this.freeTargetZ = this.activeFocusZ;
      this.clampFreeTarget();
      this.freeInitialized = true;
    },

    resetFreeCamera() {
      const vp = (App.VIEW_PRESETS && App.VIEW_PRESETS.orbit) || { yaw: -0.46, pitch: 0.30, distMul: 1.15 };
      this.activeYaw = Math.atan2(Math.sin(this.activeYaw), Math.cos(this.activeYaw));
      this.orbitYaw = vp.yaw;
      this.orbitPitch = vp.pitch;
      this.freeDist = Math.max(320, this.baseCamZ * (vp.distMul || 1.15));
      this.freeTargetX = state.width * 0.50;
      this.freeTargetY3D = -(state.height * 0.515);
      this.freeTargetZ = -6;
      this.freeInitialized = true;
    },

    // 無上限 360° 水平旋轉 + -75°～+87° 廣域俯仰旋轉
    adjustOrbit(dYaw, dPitch) {
      if (!this.freeInitialized) this.syncOrbitFromActive();
      this.orbitYaw += dYaw;
      this.orbitPitch = Math.max(-1.32, Math.min(1.52, this.orbitPitch + dPitch));
    },

    // 螢幕空間 1:1 3D 自由平移（右鍵／中鍵／Shift+左鍵拖曳移動鏡頭中心點！）
    panFreeCamera(dxPx, dyPx) {
      if (!this.freeInitialized) this.syncOrbitFromActive();
      const fovRad = (this.activeFov * Math.PI) / 180;
      const worldPerPx = (2 * Math.max(70, this.freeDist) * Math.tan(fovRad * 0.5)) / Math.max(1, state.height);

      const cosY = Math.cos(this.orbitYaw);
      const sinY = Math.sin(this.orbitYaw);
      const cosP = Math.cos(this.orbitPitch);
      const sinP = Math.sin(this.orbitPitch);

      // 攝影機區域右向量 R 與上向量 U
      const rx = cosY, ry = 0, rz = -sinY;
      const ux = -sinP * sinY, uy = cosP, uz = -sinP * cosY;

      this.freeTargetX += (-dxPx * rx + dyPx * ux) * worldPerPx;
      this.freeTargetY3D += (-dxPx * ry + dyPx * uy) * worldPerPx;
      this.freeTargetZ += (-dxPx * rz + dyPx * uz) * worldPerPx;
      this.clampFreeTarget();
    },

    // 鍵盤 WASD / 方向鍵 / QE 真第一人稱水下空拍機漫遊
    stepFreeFlyKeys(dt, moveInput) {
      if (!moveInput) return false;
      const { fwd = 0, right = 0, up = 0, fast = false } = moveInput;
      if (fwd === 0 && right === 0 && up === 0) return false;
      if (!this.freeInitialized) this.syncOrbitFromActive();

      const distFactor = Math.max(0.38, Math.min(1.8, this.freeDist / 680));
      const speed = 340 * distFactor * (fast ? 2.25 : 1.0) * dt;

      const cosY = Math.cos(this.orbitYaw);
      const sinY = Math.sin(this.orbitYaw);
      const cosP = Math.cos(this.orbitPitch);
      const sinP = Math.sin(this.orbitPitch);

      // 視線前進向量 F = -offsetDir
      const fx = -cosP * sinY;
      const fy = -sinP;
      const fz = -cosP * cosY;
      // 水平右移向量 R
      const rx = cosY;
      const rz = -sinY;

      this.freeTargetX += (fx * fwd + rx * right) * speed;
      this.freeTargetY3D += (fy * fwd + up) * speed;
      this.freeTargetZ += (fz * fwd + rz * right) * speed;
      this.clampFreeTarget();
      return true;
    },

    focusFreeCameraOn(wx, wy2d, wz, targetDist = 210) {
      if (!this.freeInitialized) this.syncOrbitFromActive();
      this.freeTargetX = wx;
      this.freeTargetY3D = -wy2d;
      this.freeTargetZ = wz;
      this.freeDist = Math.max(55, Math.min(this.freeDist, targetDist));
      this.clampFreeTarget();
    },

    setPointerParallax(nx, ny) {
      this.targetParallaxX = Math.max(-1, Math.min(1, nx));
      this.targetParallaxY = Math.max(-1, Math.min(1, ny));
    },

    handleWheelZoom(deltaY, sx, sy) {
      if (state.mode === 'decor') return;
      const zoomIn = deltaY < 0;

      // 「⑨ 自由視角」專屬真 3D 推進（可一路穿過超白玻璃潛入水底微距賞蝦，或拉遠俯瞰全桌！）
      if (state.viewMode === 'orbit' && !state.cruiseOn) {
        if (!this.freeInitialized) this.syncOrbitFromActive();
        const ndcX = (sx / Math.max(1, state.width)) * 2 - 1;
        const ndcY = -(sy / Math.max(1, state.height)) * 2 + 1;
        const rayVec = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(this.camera);
        const rayDir = rayVec.sub(this.camera.position).normalize();

        if (zoomIn) {
          if (this.freeDist > 58) {
            const prevDist = this.freeDist;
            this.freeDist = Math.max(40, this.freeDist * 0.86);
            const stepForward = (prevDist - this.freeDist) * 0.28;
            this.freeTargetX += rayDir.x * stepForward;
            this.freeTargetY3D += rayDir.y * stepForward;
            this.freeTargetZ += rayDir.z * stepForward;
          } else {
            // 已貼近微距時繼續前滾：沿滑鼠視線直接往前潛行穿梭水草叢！
            this.freeTargetX += rayDir.x * 34;
            this.freeTargetY3D += rayDir.y * 34;
            this.freeTargetZ += rayDir.z * 34;
          }
          this.clampFreeTarget();
        } else {
          this.freeDist = Math.min(2600, Math.max(46, this.freeDist * 1.16));
        }
        return;
      }

      const worldPt = this.screenToWorld(sx, sy, 0);
      if (state.cruiseOn || state.viewMode === 'dishMacro') {
        this.targetUserZoom = Math.max(0.65, Math.min(1.65, this.targetUserZoom * (zoomIn ? 1.10 : 0.91)));
        return;
      }
      if (zoomIn && state.selectedShrimpId === null) {
        this.zoomAnchorX += (worldPt.x - this.zoomAnchorX) * 0.36;
        this.zoomAnchorY += (worldPt.y - this.zoomAnchorY) * 0.36;
      }
      this.targetUserZoom = Math.max(1.0, Math.min(3.3, this.targetUserZoom * (zoomIn ? 1.14 : 0.88)));
      if (this.targetUserZoom <= 1.02) this.targetUserZoom = 1.0;
    },

    pickNextCruiseShrimp() {
      if (state.shrimps.length === 0) return null;
      const currentIdx = state.shrimps.findIndex((s) => s.id === this.cruiseTargetId);
      const nextIdx = (currentIdx + 1) % state.shrimps.length;
      const chosen = state.shrimps[nextIdx];
      this.cruiseTargetId = chosen.id;
      this.cruiseTimer = 6.5;
      return chosen;
    },

    updateCamera(dt = 0.016) {
      if (!this.enabled || !this.camera) return;
      const w = state.width;
      const h = state.height;
      const isDecor = state.mode === 'decor';

      const presets = App.VIEW_PRESETS || {};
      const activeKey = isDecor ? 'front' : (presets[state.viewMode] ? state.viewMode : 'front');
      const isFreeMode = activeKey === 'orbit';
      const vp = presets[activeKey] || {
        yaw: 0, pitch: 0.052, distMul: 1.18, fov: 30, focusRx: 0.5, focusRy: 0.495, focusZ: -12, presetZoom: 1.0
      };

      if (isFreeMode && !this.freeInitialized) {
        this.resetFreeCamera();
      }

      const targetCruise = (state.cruiseOn && !isDecor && state.shrimps.length > 0) ? 1 : 0;
      this.cruiseBlend += (targetCruise - this.cruiseBlend) * Math.min(1, dt * 3.2);
      const cb = this.cruiseBlend;

      // 動態插值視角 FOV 與基準焦距
      const targetFov = cb > 0.01 ? (vp.fov * (1 - cb) + 28 * cb) : vp.fov;
      if (Math.abs(this.activeFov - targetFov) > 0.01) {
        this.activeFov += (targetFov - this.activeFov) * Math.min(1, dt * 5.2);
        this.camera.fov = this.activeFov;
        const fovRad = (this.camera.fov * Math.PI) / 180;
        this.baseCamZ = (h / 2) / Math.tan(fovRad / 2);
        this.camera.updateProjectionMatrix();
      }

      const zoomGoal = isDecor ? 1.0 : this.targetUserZoom;
      this.userZoom += (zoomGoal - this.userZoom) * Math.min(1, dt * 7.5);

      let goalFocusX, goalFocusY, goalFocusZ, manualZoom;

      if (isFreeMode) {
        goalFocusX = this.freeTargetX;
        goalFocusY = -this.freeTargetY3D;
        goalFocusZ = this.freeTargetZ;
        manualZoom = Math.max(0.45, Math.min(4.2, (this.baseCamZ * 1.15) / Math.max(40, this.freeDist)));
      } else {
        let baseFocusX = w * (vp.focusRx ?? 0.50);
        let baseFocusY = h * (vp.focusRy ?? 0.495);
        let baseFocusZ = vp.focusZ ?? -12;
        if (!isDecor && vp.focusTarget === 'tray') {
          baseFocusX = state.feedingTray.x;
          baseFocusY = state.feedingTray.y - 12;
          baseFocusZ = state.feedingTray.z || 114;
        }

        goalFocusX = baseFocusX;
        goalFocusY = baseFocusY;
        goalFocusZ = baseFocusZ;
        const presetZoom = isDecor ? 1.0 : (vp.presetZoom || 1.0);
        manualZoom = presetZoom * (isDecor ? 1.0 : this.userZoom);

        if (!isDecor && !state.cruiseOn && this.userZoom > 1.01 && vp.focusTarget !== 'tray') {
          const sel = state.selectedShrimpId !== null
            ? state.shrimps.find((s) => s.id === state.selectedShrimpId)
            : null;
          if (sel) {
            goalFocusX = sel.x;
            goalFocusY = sel.y - 3;
            goalFocusZ = sel.zDepth;
          } else {
            const t = Math.min(1, (this.userZoom - 1) / 1.15);
            goalFocusX = baseFocusX + (this.zoomAnchorX - baseFocusX) * t;
            goalFocusY = baseFocusY + (this.zoomAnchorY - baseFocusY) * t;
          }
          const halfVisW = (w * 0.5) / manualZoom;
          const halfVisH = (h * 0.5) / manualZoom;
          goalFocusX = Math.max(halfVisW * 0.75, Math.min(w - halfVisW * 0.75, goalFocusX));
          goalFocusY = Math.max(halfVisH * 0.75, Math.min(h - halfVisH * 0.75, goalFocusY));
        } else if (!state.cruiseOn && this.userZoom <= 1.01) {
          this.zoomAnchorX += (baseFocusX - this.zoomAnchorX) * Math.min(1, dt * 5);
          this.zoomAnchorY += (baseFocusY - this.zoomAnchorY) * Math.min(1, dt * 5);
        }
      }

      let cruiseFocusX = goalFocusX, cruiseFocusY = goalFocusY, cruiseFocusZ = goalFocusZ;
      const cruiseZoom = Math.max(2.15, Math.min(4.2, 3.05 * (isDecor ? 1.0 : this.userZoom)));

      if (state.cruiseOn && !isDecor && state.shrimps.length > 0) {
        this.cruiseTimer -= dt;
        // 指定跟拍：一直鎖定同一隻；那隻送養或死亡時改回輪流巡遊
        if (this.cruiseLockId !== null) {
          const locked = state.shrimps.find((s) => s.id === this.cruiseLockId);
          if (locked) {
            this.cruiseTargetId = locked.id;
            this.cruiseTimer = 6.5;
          } else {
            this.cruiseLockId = null;
          }
        }
        let targetShrimp = state.shrimps.find((s) => s.id === this.cruiseTargetId);
        if (!targetShrimp || this.cruiseTimer <= 0) {
          targetShrimp = this.pickNextCruiseShrimp();
          if (targetShrimp && state.selectedShrimpId !== null) {
            state.selectedShrimpId = targetShrimp.id;
          }
        }
        if (targetShrimp) {
          const halfCW = (w * 0.5) / cruiseZoom;
          const halfCH = (h * 0.5) / cruiseZoom;
          cruiseFocusX = Math.max(halfCW * 0.82, Math.min(w - halfCW * 0.82, targetShrimp.x));
          cruiseFocusY = Math.max(halfCH * 0.82, Math.min(h - halfCH * 0.82, targetShrimp.y - 4));
          cruiseFocusZ = targetShrimp.zDepth;
        }
      }

      const finalGoalX = goalFocusX * (1 - cb) + cruiseFocusX * cb;
      const finalGoalY = goalFocusY * (1 - cb) + cruiseFocusY * cb;
      const finalGoalZ = goalFocusZ * (1 - cb) + cruiseFocusZ * cb;
      const finalScale = manualZoom * (1 - cb) + cruiseZoom * cb;

      // 減少動態：固定機位之間直接切過去，不飛行（自由視角是使用者自己拖曳，維持原本的跟手平滑）
      const snapCam = App.reducedMotion && !isFreeMode;
      const trackSpeed = snapCam ? 1000 : (isFreeMode ? 14.0 : (state.cruiseOn ? 3.2 : 5.6));
      this.activeFocusX += (finalGoalX - this.activeFocusX) * Math.min(1, dt * trackSpeed);
      this.activeFocusY += (finalGoalY - this.activeFocusY) * Math.min(1, dt * trackSpeed);
      this.activeFocusZ += (finalGoalZ - this.activeFocusZ) * Math.min(1, dt * trackSpeed);
      this.activeScale += (finalScale - this.activeScale) * Math.min(1, dt * (isFreeMode ? 12.0 : 5.8));

      const rawYaw = isFreeMode ? this.orbitYaw : vp.yaw;
      const rawPitch = isFreeMode ? this.orbitPitch : vp.pitch;
      const swayAmt = App.reducedMotion ? 0 : 1; // 減少動態：巡遊時鏡頭不左右搖擺
      const cruiseYaw = Math.sin(state.time * 0.40) * 0.22 * swayAmt;
      const cruisePitch = 0.14 + Math.sin(state.time * 0.31) * 0.04 * swayAmt;

      const goalYaw = rawYaw * (1 - cb) + cruiseYaw * cb;
      const goalPitch = rawPitch * (1 - cb) + cruisePitch * cb;
      const presetDist = (this.baseCamZ * (vp.distMul || 1.15)) / Math.max(0.75, finalScale);
      const goalDist = isFreeMode && cb < 0.01
        ? this.freeDist
        : ((isFreeMode ? this.freeDist : presetDist) * (1 - cb) + ((this.baseCamZ * 1.0) / Math.max(1.0, cruiseZoom)) * cb);

      const camSmooth = snapCam ? 1 : Math.min(1, dt * (isFreeMode ? 14.0 : 4.8));
      if (isFreeMode && cb < 0.01) {
        // 自由視角下支援無限多圈連續 360° 旋轉
        this.activeYaw += (goalYaw - this.activeYaw) * camSmooth;
      } else {
        // 切回預設機位時自動走最短角度弧線，絕不發生多圈倒轉
        const diffYaw = Math.atan2(Math.sin(goalYaw - this.activeYaw), Math.cos(goalYaw - this.activeYaw));
        this.activeYaw += diffYaw * camSmooth;
      }
      this.activePitch += (goalPitch - this.activePitch) * camSmooth;
      this.activeDistMul += ((vp.distMul || 1.15) - this.activeDistMul) * camSmooth;
      this.activeDist += (goalDist - this.activeDist) * camSmooth;
      this.viewBlend = Math.max(0, Math.min(1, this.activePitch / 0.65));

      const parallaxScale = (isDecor || isFreeMode || App.reducedMotion) ? 0 : (1 - cb * 0.65);
      const goalPX = this.targetParallaxX * parallaxScale;
      const goalPY = this.targetParallaxY * parallaxScale;
      const ease = Math.min(1, dt * 4.6);
      this.parallaxX += (goalPX - this.parallaxX) * ease;
      this.parallaxY += (goalPY - this.parallaxY) * ease;

      const finalYaw = this.activeYaw + this.parallaxX * 0.055;
      const finalPitch = Math.max(-1.35, Math.min(1.53, this.activePitch - this.parallaxY * 0.032));
      const dist = Math.max(36, this.activeDist);

      const lookX = this.activeFocusX;
      const lookY = -this.activeFocusY;
      const lookZ = this.activeFocusZ;

      const cosP = Math.cos(finalPitch);
      const sinP = Math.sin(finalPitch);
      let camX = lookX + dist * cosP * Math.sin(finalYaw);
      let camY = lookY + dist * sinP;
      let camZ = lookZ + dist * cosP * Math.cos(finalYaw);

      // 智慧碰撞保護：缸內允許潛入至底床草毯上方 6 單位，缸外避免穿入桌面木板下方
      const halfZ = state.halfDepth || 220;
      const inTankXZ = camX > state.tankLeft + 6 && camX < state.tankRight - 6 && Math.abs(camZ) < halfZ - 6;
      if (inTankXZ) {
        const floorY3D = -App.getSubstrateY(camX, camZ) + 6;
        if (camY < floorY3D) camY = floorY3D;
      } else {
        const minDeskY = -state.tankBottom + 6;
        if (camY < minDeskY) camY = minDeskY;
      }

      const waterTopY3D = -(state.tankTop + (state.tankBottom - state.tankTop) * 0.058);
      this.isSubmerged = inTankXZ && camY < waterTopY3D && camY >= -state.tankBottom;

      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(lookX, lookY, lookZ);
      this.camera.updateMatrixWorld();
    },

    syncAndRender(renderAlpha = 1.0) {
      if (!this.enabled || !this.renderer || !this.scene || this.contextLost) return;
      const alpha = typeof renderAlpha === 'number' ? renderAlpha : (state.renderAlpha ?? 1.0);
      this.updateThemeLighting(state.lightMode);

      if (this.terrainMat) this.terrainMat.uniforms.uTime.value = state.time;

      if (this.waterSurfaceMat) {
        this.waterSurfaceMat.uniforms.uTime.value = state.time;
        const arr = this.waterSurfaceMat.uniforms.uRipples.value;
        for (let i = 0; i < 6; i++) {
          const imp = state.waterWaveImpulses[i];
          if (imp) arr[i].set(imp.x, imp.z, imp.startTime, imp.amp);
          else arr[i].set(0, 0, -99, 0);
        }
      }

      for (const shaft of this.sunShaftGroup.children) {
        shaft.position.x = shaft.userData.baseX + Math.sin(state.time * 0.55 + shaft.userData.phase) * 20;
      }

      // 後景簀藻與紅綠宮廷森林隨百合管左側推流自然搖曳
      const bgFlow = state.flowOn ? 12 : 3.0;
      const bgFreq = state.flowOn ? 1.75 : 0.7;
      for (const item of this.bgPlantBlades) {
        const sway = Math.sin(state.time * bgFreq + item.data.phase) * bgFlow + (state.flowOn ? -6 : 0);
        item.mesh.rotation.z = -Math.atan2(sway, Math.max(20, item.data.height));
      }
      for (const st of this.stemSwayList) {
        const sway = Math.sin(state.time * (state.flowOn ? 1.65 : 0.65) + st.phase) * (state.flowOn ? 8.5 : 2.2) + (state.flowOn ? -4.5 : 0);
        st.mesh.rotation.z = -Math.atan2(sway, Math.max(30, st.height));
      }

      // 同步玩家可自由 3D 擺設的造景（零 Set 配置複用！）
      const activeDecorIds = this._activeDecorIds;
      activeDecorIds.clear();
      for (const d of state.decorations) {
        activeDecorIds.add(d.id);
        let dm = this.decorMeshes.get(d.id);
        if (!dm) {
          if (d.type === 'seiryu') dm = this.createSeiryuDecorMesh(d.seed);
          else if (d.type === 'cave') dm = this.createMossCaveMesh(d.seed);
          else if (d.type === 'redPlant') dm = this.createRedPlantDecorMesh(d.seed);
          else if (d.type === 'moss') dm = this.createMossMoundMesh(d.seed);
          else if (d.type === 'riccia') dm = this.createRicciaMoundMesh(d.seed);
          else if (d.type === 'javaFern') dm = this.createJavaFernBushMesh(d.seed);
          else if (d.type === 'plant') dm = this.createPlantDecorMesh(d.seed);
          else if (d.type === 'wood') dm = this.createWoodMesh();
          else dm = this.createRiverStoneDecorMesh();
          this.scene.add(dm);
          this.decorMeshes.set(d.id, dm);
        }
        const zPos = App.getDecorZ(d);
        const dy2D = d.y - (d.settleY || 0);
        dm.position.set(d.x, -dy2D, zPos);
        // 水草叢可拉高、剪短（h），其他造景維持等比例
        const isClump = d.type === 'plant' || d.type === 'redPlant' || d.type === 'javaFern';
        dm.scale.set(d.flip * d.scale, d.scale * (isClump ? (d.h || 1) : 1), d.scale);
        if (d.type === 'seiryu' || d.type === 'shell' || d.type === 'cave') {
          dm.rotation.set((d.tiltX || 0) * 0.65, d.rot || 0, (d.tiltZ || 0) * 0.65);
        } else {
          dm.rotation.y = d.rot || 0;
        }

        if ((d.type === 'moss' || d.type === 'riccia' || d.type === 'cave') && dm.userData && dm.userData.fronds) {
          const swayAmp = (d.type === 'riccia' ? 0.045 : 0.072) * (state.flowOn ? 1.0 : 0.3);
          const swayFreq = state.flowOn ? 2.0 : 0.8;
          for (const f of dm.userData.fronds) {
            f.mesh.rotation.z = f.baseRotZ + Math.sin(state.time * swayFreq + f.phase) * swayAmp;
          }
        }
        if ((d.type === 'plant' || d.type === 'redPlant' || d.type === 'javaFern') && dm.userData && dm.userData.plantBlades) {
          const pFlow = (d.type === 'javaFern' ? 6.5 : 11) * (state.flowOn ? 1.0 : 0.26);
          const pFreq = state.flowOn ? 1.85 : 0.72;
          for (const b of dm.userData.plantBlades) {
            const sway = Math.sin(state.time * pFreq + d.seed + b.idx * 0.52) * pFlow + (state.flowOn ? -4.5 * d.flip : 0);
            b.mesh.rotation.z = -Math.atan2(sway, Math.max(20, b.bladeH));
          }
        }
      }
      for (const [id, dm] of this.decorMeshes.entries()) {
        if (!activeDecorIds.has(id)) {
          this.scene.remove(dm);
          this.decorMeshes.delete(id);
        }
      }

      const trayZ = state.feedingTray.z || 114;
      if (this.trayMesh) {
        const trayY2D = state.feedingTray.y - (state.feedingTray.settleY || 0);
        this.trayMesh.position.set(state.feedingTray.x, -trayY2D - 2, trayZ);
        this.trayMesh.rotation.set(state.feedingTray.tiltX || 0, 0, state.feedingTray.tiltZ || 0);
      }
      this.syncCarpetUnderTray();
      if (this.lilyPipeMesh) {
        this.lilyPipeMesh.position.set(state.lilyPipe.x, -state.lilyPipe.y, state.lilyPipe.z || -96);
      }

      // ======================================================================
      // 渲染同步：將插值後的物理狀態直接寫入連續 Column-Major Float32Array(16)
      // 單次 gl.bufferSubData (instanceMatrix.needsUpdate) 批次渲染全部蝦糧與氧氣泡！
      // ======================================================================
      const writeTRS = App.PhysicsEngine.writeTRSMat4;
      if (this.pelletInstancedMesh && writeTRS) {
        const pCount = Math.min(32, state.pellets.length);
        const pArr = this.pelletInstancedMesh.instanceMatrix.array;
        for (let i = 0; i < pCount; i++) {
          const p = state.pellets[i];
          const curY3d = typeof p.y3d === 'number' ? p.y3d : (-p.y + 1);
          const curZ3d = typeof p.z3d === 'number' ? p.z3d : trayZ;
          const px = typeof p.prevX === 'number' ? (p.prevX + (p.x - p.prevX) * alpha) : p.x;
          const py = typeof p.prevY3d === 'number' ? (p.prevY3d + (curY3d - p.prevY3d) * alpha) : curY3d;
          const pz = typeof p.prevZ3d === 'number' ? (p.prevZ3d + (curZ3d - p.prevZ3d) * alpha) : curZ3d;

          const qx = p.quat ? p.quat.x : 0;
          const qy = p.quat ? p.quat.y : 0;
          const qz = p.quat ? p.quat.z : 0;
          const qw = p.quat ? p.quat.w : 1;

          // 蝦糧入水後微幅吸水膨潤，並隨米蝦長時間雙螯細啃而緩慢縮小變扁
          const soakSwell = 1 + Math.min(1, (p.soakTime || 0) / 8.0) * 0.07;
          const massNorm = Math.max(0.02, Math.min(1, p.massRemain ?? 1));
          const rScale = soakSwell * (0.36 + 0.64 * Math.pow(massNorm, 0.48));
          const yScale = rScale * (0.72 + 0.28 * massNorm);

          writeTRS(pArr, i * 16, px, py, pz, qx, qy, qz, qw, rScale, yScale, rScale);
        }
        this.pelletInstancedMesh.count = pCount;
        if (pCount > 0 || this._lastPelletCount > 0) {
          this.pelletInstancedMesh.instanceMatrix.needsUpdate = true;
        }
        this._lastPelletCount = pCount;
      }

      if (this.bubbleInstancedMesh && writeTRS) {
        const bArr = this.bubbleInstancedMesh.instanceMatrix.array;
        const maxBubbles = 160;
        let bIdx = 0;
        for (let i = 0; i < state.bubbles.length && bIdx < maxBubbles; i++, bIdx++) {
          const b = state.bubbles[i];
          const bx = typeof b.prevX === 'number' ? (b.prevX + (b.x - b.prevX) * alpha) : b.x;
          const by = typeof b.prevY === 'number' ? (b.prevY + (b.y - b.prevY) * alpha) : b.y;
          const bz = typeof b.prevZ === 'number' ? (b.prevZ + ((b.z || -16) - b.prevZ) * alpha) : (b.z || -16);
          writeTRS(bArr, bIdx * 16, bx, -by, bz, 0, 0, 0, 1, b.r, b.r, b.r);
        }
        for (let i = 0; i < state.pearlingQueue.length && bIdx < maxBubbles; i++, bIdx++) {
          const pq = state.pearlingQueue[i];
          writeTRS(bArr, bIdx * 16, pq.x, -pq.y, pq.z, 0, 0, 0, 1, pq.currentR, pq.currentR, pq.currentR);
        }
        this.bubbleInstancedMesh.count = bIdx;
        if (bIdx > 0 || this._lastBubbleCount > 0) {
          this.bubbleInstancedMesh.instanceMatrix.needsUpdate = true;
        }
        this._lastBubbleCount = bIdx;
      }

      while (this.moltMeshes.length < state.molts.length) {
        const mm = new THREE.Mesh(this.moltGeo, this.moltMat);
        this.scene.add(mm);
        this.moltMeshes.push(mm);
      }
      while (this.moltMeshes.length > state.molts.length) {
        this.scene.remove(this.moltMeshes.pop());
      }
      for (let i = 0; i < state.molts.length; i++) {
        const m = state.molts[i];
        const mm = this.moltMeshes[i];
        mm.position.set(m.x, -m.y + 1.2, m.z || 4);
        // 最後 30 秒慢慢變小（被蝦吃掉、分解）
        const left = Math.max(0.05, Math.min(1, (m.life || 0) / 30));
        const ms = m.scale * 0.60 * left;
        mm.scale.set(m.facing * ms, ms, ms);
      }

      const maxShrimpZ = Math.max(70, (state.halfDepth || 220) - 14);
      // 專用動畫用的時間差（依模擬時間，暫停時不動）
      const simDt = Math.min(0.1, Math.max(0, state.time - (this._lastAnimTime ?? state.time)));
      this._lastAnimTime = state.time;
      const activeIds = this._activeShrimpIds;
      activeIds.clear();
      for (const s of state.shrimps) {
        activeIds.add(s.id);
        let mesh = this.meshes.get(s.id);
        if (!mesh) {
          mesh = this.createShrimpMesh(s);
          this.scene.add(mesh);
          this.meshes.set(s.id, mesh);
        }

        // 固定步長幀間線性與最短弧角插值（120Hz/144Hz/240Hz 絲滑零殘影！）
        const ix = typeof s.prevX === 'number' ? (s.prevX + (s.x - s.prevX) * alpha) : s.x;
        const iy = typeof s.prevY === 'number' ? (s.prevY + (s.y - s.prevY) * alpha) : s.y;
        const iz = typeof s.prevZ === 'number' ? (s.prevZ + (s.zDepth - s.prevZ) * alpha) : s.zDepth;
        const zSpread = Math.max(-maxShrimpZ, Math.min(maxShrimpZ, iz));
        mesh.position.set(ix, -iy + 1.4, zSpread);

        // 真實 1.8~2.2cm 微縮米蝦／水晶蝦空間比例（單片聖誕莫絲羽枝即可承托整隻觀賞蝦！）
        const sc = s.scale * 0.66;
        mesh.scale.set(sc, sc, sc);

        let iYaw = s.yaw;
        if (typeof s.prevYaw === 'number') {
          let dYaw = s.yaw - s.prevYaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          iYaw = s.prevYaw + dYaw * alpha;
        }
        const iBodyAng = typeof s.prevBodyAngle === 'number'
          ? (s.prevBodyAngle + (s.bodyAngle - s.prevBodyAngle) * alpha)
          : s.bodyAngle;
        const iRoll = typeof s.prevRollAngle === 'number'
          ? (s.prevRollAngle + (s.rollAngle - s.prevRollAngle) * alpha)
          : s.rollAngle;

        mesh.rotation.y = iYaw;
        mesh.rotation.z = -iBodyAng * (s.facing === 1 ? 1 : -1);
        mesh.rotation.x = Math.sin(state.time * 2.6 + s.id) * 0.05;

        const ud = mesh.userData;
        ud.bodyGroup.rotation.x = iRoll;

        // 生命週期：成熟又吃得好的母蝦才看得到背鞍；抱卵時腹下出現卵團
        if (ud.saddleMesh) ud.saddleMesh.visible = s.growth >= 1 && s.nutrition >= 50 && !(s.eggs > 0);
        if (ud.eggMesh) {
          const berried = s.eggs > 0;
          ud.eggMesh.visible = berried;
          if (berried) {
            const fill = 0.72 + Math.min(1, s.eggs / 16) * 0.32;
            ud.eggMesh.scale.y = fill;
            ud.eggMesh.scale.z = fill;
          }
        }

        // 同步半透明甲殼內部次表面透光核之「月光夜燈模式」與即時主光源方向
        if (ud.subsurfaceMat && ud.subsurfaceMat.uniforms) {
          const targetMoon = state.lightMode === 'moon' ? 1.0 : (state.lightMode === 'golden' ? 0.18 : 0.0);
          ud.subsurfaceMat.uniforms.uMoonMix.value += (targetMoon - ud.subsurfaceMat.uniforms.uMoonMix.value) * 0.15;
          if (this.sunLight) {
            ud.subsurfaceMat.uniforms.uLightDir.value.copy(this.sunLight.position).normalize();
          }
        }

        if (ud.contactShadow) {
          const groundY = App.getSubstrateY(ix, zSpread);
          const heightAboveGround = Math.max(0, groundY - iy);
          const shadowFade = Math.max(0, 1 - heightAboveGround / 85);
          ud.contactShadow.visible = shadowFade > 0.04;
          ud.contactShadow.position.set(0, -heightAboveGround / sc - 1.8, 0);
          ud.contactShadow.rotation.set(0, -iYaw, 0);
          const sScale = 0.75 + (1 - shadowFade) * 0.45;
          ud.contactShadow.scale.set(sScale, 1, sScale);
        }

        if (ud.tennisRig) {
          this.animateTennisRig(mesh, s, simDt);
          continue;
        }

        const isSwimming = s.behavior === 'swim' || s.behavior === 'dash' || Boolean(s.isMidWaterApproach);
        const isPelletNibbling = s.behavior === 'pelletGraze';
        const isCrawlingSeek = s.behavior === 'seek';
        const isGrazing = !isSwimming;

        const antSweep = s.behavior === 'dash' ? 0.38 : (isSwimming ? 0.18 : (isCrawlingSeek ? -0.10 : (isPelletNibbling ? -0.14 : 0)));
        ud.antPivot.rotation.z = antSweep + Math.sin(s.antennaPhase) * (isPelletNibbling || isCrawlingSeek ? 0.14 : 0.10);
        ud.antPivot.rotation.y = Math.cos(s.antennaPhase * 0.7 + s.id) * (isCrawlingSeek ? 0.13 : 0.08);
        ud.tailPivot.rotation.z = s.behavior === 'dash' ? 0.62 : Math.sin(s.legPhase * 0.5) * 0.10;
        ud.abdomenPivot.rotation.z = s.behavior === 'dash' ? 0.22 : Math.sin(state.time * 2.2 + s.id) * 0.025;

        if (ud.uropods) {
          const fanFlare = s.behavior === 'dash' ? 1.28 : (isSwimming ? 1.12 + Math.sin(s.legPhase * 0.5) * 0.08 : 0.96);
          for (const up of ud.uropods) up.mesh.rotation.y = up.baseYaw * fanFlare;
        }

        if (ud.isTennis) {
          // 網球蝦：張扇迎流 -> 收扇送入口器，左右兩對交替；游動時扇收攏貼身
          const filterFreq = isPelletNibbling ? 3.6 : 2.4;
          for (const ch of ud.chelipeds) {
            const ph = state.time * filterFreq + s.id * 1.7 + ch.idx * Math.PI * 0.5 + (ch.side > 0 ? 0 : Math.PI);
            const cyc = 0.5 + 0.5 * Math.sin(ph);
            let open;
            if (isSwimming) {
              open = 0.10;
              ch.pivot.rotation.z = -0.22 + Math.sin(s.legPhase * 0.6 + ch.idx) * 0.06;
              ch.elbow.rotation.z = 1.46;
            } else if (isPelletNibbling) {
              // 低頭以扇掃撿底床蝦糧碎屑
              open = 0.35 + cyc * 0.55;
              ch.pivot.rotation.z = 0.30 + cyc * 0.30;
              ch.elbow.rotation.z = 1.05 + (1 - cyc) * 0.30;
            } else {
              // 舉高張扇迎著水流濾食
              open = 0.20 + cyc * 0.80;
              ch.pivot.rotation.z = -0.55 + cyc * 0.42;
              ch.elbow.rotation.z = 0.55 + (1 - cyc) * 0.75;
            }
            for (const st of ch.setae) {
              st.rotation.z = st.userData.spread * 2.1 * open;
              st.rotation.x = ch.side * (0.25 + st.userData.tilt) * open;
            }
          }
        } else
        for (const ch of ud.chelipeds) {
          const pickFreq = isPelletNibbling ? 24 : (isCrawlingSeek ? 13 : 19.5);
          const pickPhase = state.time * pickFreq + s.id * 2.3 + ch.idx * 2.15 + (ch.side > 0 ? 0 : Math.PI);
          if (isPelletNibbling) {
            ch.pivot.rotation.z = 0.22 + Math.sin(pickPhase) * 0.36;
            if (ch.elbow) ch.elbow.rotation.z = 1.18 + Math.cos(pickPhase) * 0.32;
            const pinch = 0.04 + (0.5 + 0.5 * Math.sin(pickPhase * 1.7 + 0.6)) * 0.36;
            if (ch.upperFinger) ch.upperFinger.rotation.z = pinch;
            if (ch.lowerFinger) ch.lowerFinger.rotation.z = -pinch;
          } else if (isGrazing) {
            // 前兩對短小鉗腳快速交替觸地並一開一合「捏食刷藻」！
            ch.pivot.rotation.z = 0.14 + Math.sin(pickPhase) * (isCrawlingSeek ? 0.16 : 0.32);
            if (ch.elbow) ch.elbow.rotation.z = 1.22 + Math.cos(pickPhase) * (isCrawlingSeek ? 0.14 : 0.26);
            const pinchAmp = isCrawlingSeek ? 0.16 : 0.34;
            const pinch = 0.04 + (0.5 + 0.5 * Math.sin(pickPhase * 1.6 + 0.5)) * pinchAmp;
            if (ch.upperFinger) ch.upperFinger.rotation.z = pinch;
            if (ch.lowerFinger) ch.lowerFinger.rotation.z = -pinch;
          } else {
            // 游動時前螯合攏收於口器下方減阻
            ch.pivot.rotation.z = -0.18 + Math.sin(s.legPhase * 0.6 + ch.idx) * 0.08;
            if (ch.elbow) ch.elbow.rotation.z = 1.42;
            if (ch.upperFinger) ch.upperFinger.rotation.z = 0.05;
            if (ch.lowerFinger) ch.lowerFinger.rotation.z = -0.05;
          }
        }

        for (const l of ud.legs) {
          const walkAmp = isPelletNibbling ? 0.07 : (s.behavior === 'graze' ? 0.10 : (isSwimming ? 0.22 : (isCrawlingSeek ? 0.30 : 0.34)));
          const cyc = s.legPhase + l.idx * 1.25 + (l.side > 0 ? 0 : Math.PI);
          l.pivot.rotation.z = Math.sin(cyc) * walkAmp;
          if (l.knee) l.knee.rotation.z = l.baseKneeZ + Math.cos(cyc) * walkAmp * 0.72 - (isSwimming ? 0.26 : 0);
        }

        // 腹下五對分層羽毛狀泳足：由後往前（idx 4 -> 0）真實異時波浪狀（Metachronal Wave）拍打與扇張收合！
        // 抱卵的母蝦會持續扇動泳足替卵送氧
        const fanning = s.eggs > 0 && !isSwimming && s.behavior !== 'dash';
        const pleoFreq = s.behavior === 'dash' ? 30 : (isSwimming ? 21 : (fanning ? 9.6 : (s.gender === 'F' ? 7.2 : 5.4)));
        const pleoAmp = s.behavior === 'dash' ? 0.76 : (isSwimming ? 0.64 : (fanning ? 0.44 : (s.gender === 'F' ? 0.25 : 0.16)));
        const baseTilt = isSwimming ? -0.26 : -0.10;
        for (const pl of ud.pleopods) {
          // +pl.idx 相位差產生由第 5 對往前傳遞至第 1 對的優雅推進波浪
          const wave = state.time * pleoFreq + pl.idx * 0.92 + s.id * 1.3 + (pl.side > 0 ? 0 : 0.14);
          const stroke = Math.sin(wave);
          const featherTurn = Math.cos(wave);
          pl.pivot.rotation.z = baseTilt + stroke * pleoAmp;
          pl.pivot.rotation.y = pl.side * featherTurn * (isSwimming ? 0.26 : 0.08);
          // 向後划水動力行程（power stroke）雙層羽葉展開推水，回程收攏減阻
          if (pl.exopod && pl.endopod) {
            const splay = isSwimming ? Math.max(0, -featherTurn) * 0.28 : 0.06;
            pl.exopod.rotation.x = pl.side * (0.18 + splay);
            pl.endopod.rotation.z = -0.16 - splay * 0.55;
          }
        }
      }

      for (const [id, mesh] of this.meshes.entries()) {
        if (!activeIds.has(id)) {
          this.scene.remove(mesh);
          this.meshes.delete(id);
          this.disposeShrimpMesh(mesh);
        }
      }

      // 網球蝦 THREE.InstancedMesh 單一 Draw Call 群聚濾食批次同步（當開啟群聚模式或遠景多隻群聚時自動接手）
      if (typeof this.syncTennisInstancedCluster === 'function') {
        this.syncTennisInstancedCluster(simDt, alpha);
      }

      if (typeof this.updateSmartTank === 'function') this.updateSmartTank();
      if (typeof this.updateNebula === 'function') this.updateNebula();

      const macroZoomAmount = Math.max(0, Math.min(1, (this.activeScale - 1.08) / 1.35));
      App.PostProcessor.render(this.renderer, this.scene, this.camera, state.dofLevel, macroZoomAmount);
    },

    disposeAll() {
      if (!this.enabled) return;
      // 1. 逐一停止 AnimationMixer 並釋放所有觀賞蝦個體模型
      for (const [, mesh] of this.meshes.entries()) {
        if (this.scene) this.scene.remove(mesh);
        this.disposeShrimpMesh(mesh);
      }
      this.meshes.clear();

      // 2. 釋放網球蝦共用 PBR Atlas、InstancedMesh 群聚緩衝與 GLB/Draco/KTX2 解碼 Worker
      if (typeof this.disposeTennisResources === 'function') {
        this.disposeTennisResources();
      }
      if (App.TennisAssetLoader && typeof App.TennisAssetLoader.dispose === 'function') {
        App.TennisAssetLoader.dispose();
      }

      // 3. 釋放場景內所有靜態／動態網格、InstancedMesh 與快取貼圖材質
      const TEX_SLOTS = ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'emissiveMap', 'alphaMap'];
      if (this.scene) {
        this.scene.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.isInstancedMesh && typeof obj.dispose === 'function') obj.dispose();
          if (obj.material) {
            (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => {
              if (!m) return;
              for (let i = 0; i < TEX_SLOTS.length; i++) {
                if (m[TEX_SLOTS[i]] && m[TEX_SLOTS[i]].isTexture) m[TEX_SLOTS[i]].dispose();
              }
              m.dispose();
            });
          }
        });
      }

      this.carapaceMatCache.clear();
      this.tailMatCache.clear();
      this.pleopodMatCache.clear();
      this.saddleMatCache.clear();
      if (this.eggMatCache) this.eggMatCache.clear();

      // 4. 釋放後處理 RenderTargets、渲染列表與 WebGL 上下文
      App.PostProcessor.dispose();
      if (this.renderer) {
        if (this.renderer.renderLists) this.renderer.renderLists.dispose();
        this.renderer.dispose();
      }
      this.enabled = false;
    }
  };
})();
