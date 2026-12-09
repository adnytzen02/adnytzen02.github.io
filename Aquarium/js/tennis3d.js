/* =========================================================================
 * 網球蝦（Atyopsis moluccensis 摩鹿加木紋網球蝦 ／ Atyopsis spinipes 金背附刺網球蝦）
 * 網頁端 WebGL 2 / Three.js 完整規格實作：
 *  1. GLB 載入與壓縮解碼（App.TennisAssetLoader）：
 *     - 標準整合 GLTFLoader + DRACOLoader（WASM 幾何解壓）+ KTX2Loader（BasisU / UASTC GPU 紋理轉碼）
 *     - 本機雙擊 file:// 開啟或未放置外部 .glb 時，零報錯自動退回內建程序化同構骨架模型
 *  2. 濾食扇防穿幫材質與水下甲殼分級質感：
 *     - alphaTest (0.42) + WebGL 2 alphaToCoverage (硬體 MSAA 覆蓋遮罩) + RGB 邊緣擴色（Color Bleed），
 *       徹底消除多層放射羽狀 Alpha Cards 半透明排序閃爍與亮／暗背景黑邊
 *     - 桌面端：1024px PBR Atlas + MeshPhysicalMaterial（輕量 clearcoat 0.40 + OpenGL +Y Normal + ORM + 水下暖色 Fresnel 次表面提亮）
 *     - 行動端自動降級：512px 省顯存貼圖（節省 75% VRAM）+ MeshStandardMaterial（免除雙高光清漆層開銷）+ PixelRatio <= 1.5 上限
 *  3. 動畫狀態機與水流強度即時連動：
 *     - 真實 THREE.AnimationMixer + Quaternion/VectorKeyframeTrack 六大核心動畫片段 + action.crossFadeTo() 無縫切換
 *     - 原生 Three.js MorphTarget（morphAttributes.position：基底「收合如刷」-> Morph0「張開成傘」+ Morph1「迎流微顫」），
 *       依百合管即時水流強度（flowStrength）動態調變 morphTargetInfluences 張開幅度
 *  4. THREE.InstancedMesh 單一 Draw Call 群聚濾食與記憶體釋放檢核：
 *     - 合併單一緩衝幾何 + instanceMatrix（個體位置／迎流朝向／體型縮放）+ instanceColor（4 色擬態色盤）+ GPU 異步濾食脈動
 *     - 完整色彩空間（sRGB BaseColor vs Linear Normal/ORM/Mask）、PixelRatio 上限與 dispose() 零洩漏釋放清單
 * ========================================================================= */
(() => {
  const App = window.AdaAquascapeApp;
  if (!App || !App.Ada3DEngine) return;
  const E = App.Ada3DEngine;
  const { state } = App;

  const IS_FILE_PROTOCOL = typeof location !== 'undefined' && location.protocol === 'file:';
  const THREE_CDN_EXAMPLES = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js';
  const DRACO_DECODER_URL = 'https://www.gstatic.com/draco/versioned/decoders/1.4.3/';
  const KTX2_TRANSCODER_URL = `${THREE_CDN_EXAMPLES}/libs/basis/`;

  // =========================================================================
  // 第一部分：GLB 載入與壓縮解碼標準管線（GLTFLoader + DRACOLoader + KTX2Loader）
  // =========================================================================
  const TennisAssetLoader = {
    renderer: null,
    gltfLoader: null,
    dracoLoader: null,
    ktx2Loader: null,
    initialized: false,
    scriptsLoading: null,
    glbCache: new Map(),

    initLoaders(renderer, options = {}) {
      this.renderer = renderer || E.renderer || null;
      this.dracoPath = options.dracoPath || DRACO_DECODER_URL;
      this.ktx2Path = options.ktx2Path || KTX2_TRANSCODER_URL;
      this.initialized = true;

      // 若頁面已預先引入 THREE.GLTFLoader / DRACOLoader / KTX2Loader，立即完成實例綁定
      if (typeof THREE !== 'undefined' && THREE.GLTFLoader) {
        this._instantiateThreeLoaders();
      }
      return this;
    },

    _loadScriptOnce(src) {
      return new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[data-tennis-loader="${src}"]`);
        if (existing) {
          if (existing.dataset.loaded === '1') resolve();
          else existing.addEventListener('load', () => resolve(), { once: true });
          return;
        }
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.dataset.tennisLoader = src;
        s.onload = () => { s.dataset.loaded = '1'; resolve(); };
        s.onerror = () => reject(new Error(`無法載入 Three.js Loader 腳本: ${src}`));
        document.head.appendChild(s);
      });
    },

    ensureLoaderScripts() {
      if (typeof THREE !== 'undefined' && THREE.GLTFLoader && THREE.DRACOLoader && THREE.KTX2Loader) {
        this._instantiateThreeLoaders();
        return Promise.resolve(this.gltfLoader);
      }
      if (this.scriptsLoading) return this.scriptsLoading;

      this.scriptsLoading = Promise.all([
        this._loadScriptOnce(`${THREE_CDN_EXAMPLES}/loaders/DRACOLoader.js`),
        this._loadScriptOnce(`${THREE_CDN_EXAMPLES}/loaders/KTX2Loader.js`),
        this._loadScriptOnce(`${THREE_CDN_EXAMPLES}/loaders/GLTFLoader.js`)
      ]).then(() => {
        this._instantiateThreeLoaders();
        return this.gltfLoader;
      });
      return this.scriptsLoading;
    },

    _instantiateThreeLoaders() {
      if (this.gltfLoader) return this.gltfLoader;
      const renderer = this.renderer || E.renderer;

      // 1. DRACOLoader：設定 WASM 解碼器路徑並預熱 Worker，大幅縮減 .glb 網格下載體積
      if (THREE.DRACOLoader && !this.dracoLoader) {
        this.dracoLoader = new THREE.DRACOLoader();
        this.dracoLoader.setDecoderPath(this.dracoPath || DRACO_DECODER_URL);
        this.dracoLoader.setDecoderConfig({ type: 'wasm' });
        if (typeof this.dracoLoader.preload === 'function') this.dracoLoader.preload();
      }

      // 2. KTX2Loader：設定 Basis Universal / UASTC 轉碼器並偵測當前 GPU 壓縮紋理格式（ASTC / BC7 / ETC2）
      if (THREE.KTX2Loader && !this.ktx2Loader) {
        this.ktx2Loader = new THREE.KTX2Loader();
        this.ktx2Loader.setTranscoderPath(this.ktx2Path || KTX2_TRANSCODER_URL);
        if (renderer && typeof this.ktx2Loader.detectSupport === 'function') {
          this.ktx2Loader.detectSupport(renderer);
        }
      }

      // 3. GLTFLoader：掛載 Draco 與 KTX2 解碼器
      if (THREE.GLTFLoader) {
        this.gltfLoader = new THREE.GLTFLoader();
        if (this.dracoLoader) this.gltfLoader.setDRACOLoader(this.dracoLoader);
        if (this.ktx2Loader) this.gltfLoader.setKTX2Loader(this.ktx2Loader);
      }
      return this.gltfLoader;
    },

    // 正規化外部載入之 GLB 資產：色彩空間檢核 + 濾食扇 alphaToCoverage + 桌面／行動端材質分級
    normalizeLoadedGlb(gltf) {
      const renderer = this.renderer || E.renderer;
      const isWebGL2 = Boolean(renderer && renderer.capabilities && renderer.capabilities.isWebGL2);
      const isMobile = Boolean(App.isMobileDevice && App.isMobileDevice());
      const outEncoding = renderer ? renderer.outputEncoding : THREE.LinearEncoding;

      gltf.scene.traverse((node) => {
        if (!node.isMesh || !node.material) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        const upgraded = mats.map((m) => {
          // (a) 色彩空間嚴格區分：BaseColor/Emissive 對齊渲染器輸出空間，法線與 ORM 強制 LinearEncoding
          if (m.map) m.map.encoding = outEncoding === THREE.sRGBEncoding ? THREE.sRGBEncoding : THREE.LinearEncoding;
          if (m.emissiveMap) m.emissiveMap.encoding = outEncoding === THREE.sRGBEncoding ? THREE.sRGBEncoding : THREE.LinearEncoding;
          ['normalMap', 'aoMap', 'roughnessMap', 'metalnessMap'].forEach((slot) => {
            if (m[slot]) m[slot].encoding = THREE.LinearEncoding;
          });

          const isFanOrAlpha = /fan|filter|pleopod|uropod|alpha|feather/i.test(`${node.name}_${m.name}`);
          if (isFanOrAlpha) {
            // (b) 濾食扇與羽片防穿幫：alphaTest + WebGL 2 alphaToCoverage 關閉排序依賴
            m.alphaTest = isWebGL2 ? 0.42 : 0.45;
            m.alphaToCoverage = isWebGL2;
            m.transparent = false;
            m.depthWrite = true;
            m.side = THREE.DoubleSide;
            if (node.morphTargetInfluences) m.morphTargets = true;
            m.needsUpdate = true;
            return m;
          }

          // (c) 水下甲殼質感：行動端降級為輕量 MeshStandardMaterial，桌面端啟用輕量 Clearcoat (0.40)
          if (isMobile && m.isMeshPhysicalMaterial) {
            const mobileMat = new THREE.MeshStandardMaterial({
              name: m.name,
              color: m.color,
              map: m.map,
              aoMap: m.aoMap,
              aoMapIntensity: m.aoMapIntensity,
              roughnessMap: m.roughnessMap,
              roughness: Math.min(0.45, m.roughness ?? 0.36),
              metalnessMap: m.metalnessMap,
              metalness: 0.02,
              morphTargets: Boolean(node.morphTargetInfluences),
              skinning: Boolean(node.isSkinnedMesh)
            });
            m.dispose();
            return mobileMat;
          }
          if (!isMobile && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial) {
            const deskMat = new THREE.MeshPhysicalMaterial({
              name: m.name,
              color: m.color,
              map: m.map,
              normalMap: m.normalMap,
              normalScale: m.normalScale,
              aoMap: m.aoMap,
              aoMapIntensity: m.aoMapIntensity,
              roughnessMap: m.roughnessMap,
              roughness: m.roughness ?? 0.35,
              metalnessMap: m.metalnessMap,
              metalness: m.metalness ?? 0.015,
              clearcoat: 0.40,
              clearcoatRoughness: 0.22,
              morphTargets: Boolean(node.morphTargetInfluences),
              skinning: Boolean(node.isSkinnedMesh)
            });
            m.dispose();
            return deskMat;
          }
          return m;
        });
        node.material = Array.isArray(node.material) ? upgraded : upgraded[0];
      });
      return gltf;
    },

    // 非同步載入外部壓縮 .glb；若處於本機 file:// 模式或檔案不存在，平滑退回內建程序化骨架模型
    async loadGlb(url) {
      if (!url || IS_FILE_PROTOCOL) {
        return { fallbackProcedural: true, reason: IS_FILE_PROTOCOL ? 'file_protocol_cors_safe' : 'no_url' };
      }
      if (this.glbCache.has(url)) return this.glbCache.get(url);

      const loader = await this.ensureLoaderScripts();
      const promise = new Promise((resolve, reject) => {
        loader.load(
          url,
          (gltf) => resolve(this.normalizeLoadedGlb(gltf)),
          undefined,
          (err) => reject(err)
        );
      });
      this.glbCache.set(url, promise);
      return promise;
    },

    dispose() {
      for (const [, p] of this.glbCache.entries()) {
        Promise.resolve(p).then((gltf) => {
          if (!gltf || !gltf.scene) return;
          gltf.scene.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material) {
              (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
                if (!m) return;
                ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach((k) => {
                  if (m[k] && m[k].isTexture) m[k].dispose();
                });
                m.dispose();
              });
            }
          });
        }).catch(() => {});
      }
      this.glbCache.clear();
      if (this.dracoLoader && typeof this.dracoLoader.dispose === 'function') this.dracoLoader.dispose();
      if (this.ktx2Loader && typeof this.ktx2Loader.dispose === 'function') this.ktx2Loader.dispose();
      this.dracoLoader = null;
      this.ktx2Loader = null;
      this.gltfLoader = null;
    }
  };
  App.TennisAssetLoader = TennisAssetLoader;

  // =========================================================================
  // 第二部分：純陣列幾何建模核心與 MorphTarget 放射微弧濾食扇卡片
  // =========================================================================
  function buildLoft(sections, N, v0, v1, p = 0.82, u0 = 0.0, u1 = 1.0) {
    const K = sections.length;
    const W = N + 1;
    const vCount = K * W + 2;
    const pos = new Float32Array(vCount * 3);
    const uv = new Float32Array(vCount * 2);
    const triCount = (K - 1) * N * 2 + N * 2;
    const idx = new Uint16Array(triCount * 3);

    for (let k = 0; k < K; k++) {
      const s = sections[k];
      const vk = v0 + (v1 - v0) * (k / Math.max(1, K - 1));
      for (let j = 0; j <= N; j++) {
        const th = ((j % N) / N) * Math.PI * 2;
        const c = Math.cos(th);
        const sn = Math.sin(th);
        const o = (k * W + j) * 3;
        pos[o] = s[0];
        pos[o + 1] = s[1] + (sn >= 0 ? s[3] : s[4]) * Math.sign(sn) * Math.pow(Math.abs(sn), p);
        pos[o + 2] = s[2] * Math.sign(c) * Math.pow(Math.abs(c), p);
        uv[(k * W + j) * 2] = u0 + (u1 - u0) * (j / N);
        uv[(k * W + j) * 2 + 1] = vk;
      }
    }

    let t = 0;
    for (let k = 0; k < K - 1; k++) {
      for (let j = 0; j < N; j++) {
        const a = k * W + j, b = (k + 1) * W + j, c = (k + 1) * W + j + 1, d = k * W + j + 1;
        idx[t++] = a; idx[t++] = b; idx[t++] = c;
        idx[t++] = a; idx[t++] = c; idx[t++] = d;
      }
    }

    for (const [k, ci] of [[0, K * W], [K - 1, K * W + 1]]) {
      let cx = 0, cy = 0, cz = 0;
      for (let j = 0; j < N; j++) {
        const o = (k * W + j) * 3;
        cx += pos[o]; cy += pos[o + 1]; cz += pos[o + 2];
      }
      pos[ci * 3] = cx / N;
      pos[ci * 3 + 1] = cy / N;
      pos[ci * 3 + 2] = cz / N;
      uv[ci * 2] = (u0 + u1) * 0.5;
      uv[ci * 2 + 1] = k === 0 ? v0 : v1;
      for (let j = 0; j < N; j++) {
        const a = k * W + j, b = k * W + j + 1;
        if (k === 0) { idx[t++] = ci; idx[t++] = a; idx[t++] = b; }
        else { idx[t++] = ci; idx[t++] = b; idx[t++] = a; }
      }
    }

    if (signedVolume(pos, idx) < 0) {
      for (let i = 0; i < idx.length; i += 3) {
        const tmp = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp;
      }
    }
    const nrm = seamNormals(pos, idx, K, W);
    return { pos, uv, idx, nrm };
  }

  function signedVolume(pos, idx) {
    let v = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1])
        - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c])
        + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
    }
    return v / 6;
  }

  function seamNormals(pos, idx, K, W) {
    const n = new Float32Array(pos.length);
    const weld = (i) => (i < K * W && i % W === W - 1 ? i - (W - 1) : i);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
      const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      for (const q of [a, b, c]) {
        const w = weld(q) * 3;
        n[w] += fx; n[w + 1] += fy; n[w + 2] += fz;
      }
    }
    for (let k = 0; k < K; k++) {
      const s = k * W, e = s + W - 1;
      n[e * 3] = n[s * 3]; n[e * 3 + 1] = n[s * 3 + 1]; n[e * 3 + 2] = n[s * 3 + 2];
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
    return n;
  }

  function resample(keys, xs) {
    const out = [];
    for (const x of xs) {
      let i = 0;
      while (i < keys.length - 2 && !(x <= keys[i][0] && x >= keys[i + 1][0])) i++;
      const p1 = keys[i], p2 = keys[i + 1];
      const p0 = keys[Math.max(0, i - 1)], p3 = keys[Math.min(keys.length - 1, i + 2)];
      const t = (p1[0] - x) / (p1[0] - p2[0] || 1);
      const row = [x];
      for (let c = 1; c < 5; c++) {
        const a = p0[c], b = p1[c], d = p2[c], e = p3[c];
        const v = 0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (-a + 3 * b - 3 * d + e) * t * t * t);
        row.push(v);
      }
      out.push(row);
    }
    return out;
  }

  const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * (i / Math.max(1, n - 1)));

  // -------------------------------------------------------------------------
  // 原生 MorphTarget 放射微弧濾食扇卡片組（4–6 片 Alpha Cards）
  //  - Base position (influence=0)：「收合如刷（Closed Brush）」
  //  - morphOpen     (influence[0]=1)：「張開成傘（Open Umbrella）」— 隨水流強度即時調變幅度！
  //  - morphFlutter  (influence[1])：「迎流微顫（Stream Flutter）」— 傘面剛毛末梢水波微顫
  // -------------------------------------------------------------------------
  function evalFanVertex(rayVal, rr, wu, openAmt, fanLen, flutterAmt = 0) {
    const op = Math.max(0, Math.min(1.15, openAmt));
    const cone = 0.07 + (0.98 - 0.07) * op + (1.0 - wu * wu) * 0.09 * op + flutterAmt;
    const around = (rayVal - 0.5) * (0.26 + (3.65 - 0.26) * op);
    let dx = Math.sin(cone) * Math.sin(around);
    let dy = -Math.cos(cone) - rr * rr * 0.16 * op;
    let dz = Math.sin(cone) * Math.cos(around);
    const inv = 1 / (Math.hypot(dx, dy, dz) || 1);
    const L = rr * fanLen * (0.88 + 0.12 * Math.min(1, op));
    return [dx * inv * L, dy * inv * L, dz * inv * L];
  }

  function buildFanCards(cardCount = 5, lenSegs = 4, widthSegs = 2, fanLen = 4.35) {
    const cols = widthSegs + 1;
    const rows = lenSegs + 1;
    const vPerCard = cols * rows;
    const tPerCard = widthSegs * lenSegs * 2;
    const nVerts = cardCount * vPerCard;

    const posClosed = new Float32Array(nVerts * 3);   // Base: 收合如刷
    const posOpen = new Float32Array(nVerts * 3);     // Morph 0: 張開成傘
    const posFlutter = new Float32Array(nVerts * 3);  // Morph 1: 迎流微顫（相對 closed 疊加位移）
    const nrm = new Float32Array(nVerts * 3);
    const uv = new Float32Array(nVerts * 2);
    const aRay = new Float32Array(nVerts);
    const aR = new Float32Array(nVerts);
    const aCardU = new Float32Array(nVerts);
    const idx = new Uint16Array(cardCount * tPerCard * 3);

    const U0 = 0.03, U1 = 0.59, V0 = 0.745, V1 = 0.985;
    let ti = 0;

    for (let c = 0; c < cardCount; c++) {
      const cardNorm = cardCount > 1 ? c / (cardCount - 1) : 0.5;
      const subSpan = 0.42;
      const subStart = U0 + (U1 - U0 - subSpan * (U1 - U0)) * cardNorm;
      const subEnd = subStart + subSpan * (U1 - U0);

      for (let r = 0; r < rows; r++) {
        const rr = r / lenSegs;
        for (let w = 0; w < cols; w++) {
          const wu = (w / widthSegs) * 2 - 1;
          const v = c * vPerCard + r * cols + w;
          const rayVal = Math.max(0, Math.min(1, cardNorm + wu * (0.58 / cardCount)));

          aRay[v] = rayVal;
          aR[v] = rr;
          aCardU[v] = wu;

          uv[v * 2] = subStart + (subEnd - subStart) * (w / widthSegs);
          uv[v * 2 + 1] = (1.0 - V0) + ((1.0 - V1) - (1.0 - V0)) * rr;

          const p0 = evalFanVertex(rayVal, rr, wu, 0.0, fanLen, 0.0);
          const p1 = evalFanVertex(rayVal, rr, wu, 1.0, fanLen, 0.0);
          const pFOpen = evalFanVertex(rayVal, rr, wu, 1.0, fanLen, Math.sin(rayVal * 9.0) * 0.11 * rr);

          posClosed[v * 3] = p0[0];
          posClosed[v * 3 + 1] = p0[1];
          posClosed[v * 3 + 2] = p0[2];

          posOpen[v * 3] = p1[0];
          posOpen[v * 3 + 1] = p1[1];
          posOpen[v * 3 + 2] = p1[2];

          // Three.js r128 morphTarget 公式：transformed += (morphTarget - position) * influence
          // 故設 morphFlutter = posClosed + (pFOpen - p1)，則 (morphFlutter - posClosed) 恰為純粹微顫增量！
          posFlutter[v * 3] = p0[0] + (pFOpen[0] - p1[0]);
          posFlutter[v * 3 + 1] = p0[1] + (pFOpen[1] - p1[1]);
          posFlutter[v * 3 + 2] = p0[2] + (pFOpen[2] - p1[2]);

          nrm[v * 3] = 0;
          nrm[v * 3 + 1] = 1;
          nrm[v * 3 + 2] = 0.15;
        }
      }

      const base = c * vPerCard;
      for (let r = 0; r < lenSegs; r++) {
        for (let w = 0; w < widthSegs; w++) {
          const a = base + r * cols + w;
          const b = a + cols;
          const d = a + 1;
          const e = b + 1;
          idx[ti++] = a; idx[ti++] = b; idx[ti++] = e;
          idx[ti++] = a; idx[ti++] = e; idx[ti++] = d;
        }
      }
    }
    return { pos: posClosed, posOpen, posFlutter, nrm, uv, aRay, aR, aCardU, idx };
  }

  function buildFanArrays(M, K) {
    return buildFanCards(Math.max(3, Math.min(6, Math.round(M / 5))), Math.max(3, K - 1), 2);
  }

  function buildCrossedRibbonGeo(pts, segs, halfWStart, halfWEnd, seed, singleRibbon = false) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const planes = singleRibbon ? 1 : 2;
    const rows = segs + 1;
    const vPerPlane = rows * 2;
    const pos = new Float32Array(planes * vPerPlane * 3);
    const nrm = new Float32Array(planes * vPerPlane * 3);
    const uv = new Float32Array(planes * vPerPlane * 2);
    const aSeed = new Float32Array(planes * vPerPlane);
    const idx = new Uint16Array(planes * segs * 6);

    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const upA = new THREE.Vector3(0, 1, 0);
    const sideA = new THREE.Vector3();
    const sideB = new THREE.Vector3();
    let ti = 0;

    for (let p = 0; p < planes; p++) {
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        curve.getPointAt(t, pt);
        curve.getTangentAt(t, tan);
        sideA.crossVectors(tan, upA);
        if (sideA.lengthSq() < 1e-4) sideA.set(0, 0, 1);
        sideA.normalize();
        sideB.crossVectors(tan, sideA).normalize();

        const axis = p === 0 ? sideA : sideB;
        const hw = halfWStart + (halfWEnd - halfWStart) * Math.pow(t, 0.75);

        for (let s = 0; s < 2; s++) {
          const sign = s === 0 ? -1 : 1;
          const vi = p * vPerPlane + i * 2 + s;
          pos[vi * 3] = pt.x + axis.x * hw * sign;
          pos[vi * 3 + 1] = pt.y + axis.y * hw * sign;
          pos[vi * 3 + 2] = pt.z + axis.z * hw * sign;
          const nn = p === 0 ? sideB : sideA;
          nrm[vi * 3] = nn.x; nrm[vi * 3 + 1] = nn.y; nrm[vi * 3 + 2] = nn.z;
          uv[vi * 2] = t;
          uv[vi * 2 + 1] = s;
          aSeed[vi] = seed;
        }
      }
      const base = p * vPerPlane;
      for (let i = 0; i < segs; i++) {
        const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx[ti++] = a; idx[ti++] = c; idx[ti++] = d;
        idx[ti++] = a; idx[ti++] = d; idx[ti++] = b;
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }

  // =========================================================================
  // 第三部分：解剖曲線、個體擬態色盤、LOD 預算與 PBR 四通道貼圖（桌面／行動自動分級）
  // =========================================================================
  const CARAPACE = [
    [16.4, 1.82, 0.52, 0.48, 0.46],
    [15.4, 1.64, 1.14, 1.06, 1.10],
    [14.0, 1.44, 1.68, 1.60, 1.70],
    [11.6, 1.26, 2.00, 2.08, 2.18],
    [ 8.4, 1.20, 2.16, 2.36, 2.42],
    [ 5.0, 1.20, 2.14, 2.40, 2.38],
    [ 2.4, 1.16, 2.02, 2.30, 2.24],
    [ 1.1, 1.14, 1.94, 2.22, 2.14]
  ];
  const ABDOMEN = [
    [  2.0,  1.14, 1.86, 2.16, 2.12],
    [ -1.4,  1.16, 1.82, 2.24, 2.46],
    [ -4.5,  0.98, 1.68, 2.10, 2.26],
    [ -7.6,  0.66, 1.46, 1.82, 1.84],
    [-10.4,  0.34, 1.22, 1.48, 1.42],
    [-13.0,  0.06, 0.98, 1.18, 1.10],
    [-16.4, -0.20, 0.74, 0.92, 0.84]
  ];
  const SOMITES = [[1.8, -1.2], [-0.8, -4.1], [-3.7, -6.8], [-6.4, -9.4], [-9.0, -11.9], [-11.5, -16.2]];

  const LOD_BUDGETS = {
    LOD0: { minTris: 3500, maxTris: 5500, maxDist: 340 },
    LOD1: { minTris: 1500, maxTris: 2500, maxDist: 680 },
    LOD2: { minTris: 500,  maxTris: 900,  maxDist: Infinity }
  };

  // 個體擬態變色色盤（同時供單體 ColorMask Shader 與群聚 InstancedMesh.setColorAt 使用）
  // 首選色號 mahogany 採用 1:1 原色倍率，100% 忠實呈現寫實背殼木紋與乳黃金背原圖質感
  const COLOR_VARIANTS = [
    { id: 'mahogany',   label: '摩鹿加紅褐木紋', hex: 0xffffff, base: [1.00, 1.00, 1.00], stripe: [1.00, 1.00, 1.00], grain: [1.00, 1.00, 1.00] },
    { id: 'chestnut',   label: '原生金背深棕',   hex: 0xdcc6b2, base: [0.82, 0.74, 0.66], stripe: [1.03, 0.99, 0.86], grain: [0.76, 0.66, 0.58] },
    { id: 'ochre',      label: '溪流米黃黃褐',   hex: 0xfff4d8, base: [1.12, 1.05, 0.90], stripe: [1.04, 1.03, 0.96], grain: [1.02, 0.94, 0.80] },
    { id: 'terracotta', label: '暖橘紅焦糖',     hex: 0xffd7c4, base: [1.10, 0.88, 0.78], stripe: [1.02, 0.98, 0.90], grain: [1.04, 0.80, 0.70] }
  ];

  const ANIM_CLIPS = {
    Idle_Cling:         { loop: true,  duration: 2.50, fade: 0.36 },
    Filter_Feed_Loop:   { loop: true,  duration: 3.60, fade: 0.34 },
    Walk_Crawl:         { loop: true,  duration: 1.35, fade: 0.26 },
    Scavenge_Substrate: { loop: true,  duration: 2.25, fade: 0.30 },
    Swim_TailFlip:      { loop: false, duration: 0.68, fade: 0.10 },
    Hide_Tuck:          { loop: true,  duration: 2.00, fade: 0.35 }
  };

  const shared = (o) => { if (o) { o.userData = o.userData || {}; o.userData.shared = true; } return o; };
  const res = {};

  function isMobileTier() {
    return Boolean(App.isMobileDevice && App.isMobileDevice());
  }

  function isWebGL2Available() {
    return Boolean(E.renderer && E.renderer.capabilities && E.renderer.capabilities.isWebGL2);
  }

  function geoFromLoft(L) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(L.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(L.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(L.uv, 2));
    g.setAttribute('uv2', new THREE.BufferAttribute(L.uv, 2));
    g.setIndex(new THREE.BufferAttribute(L.idx, 1));
    return shared(g);
  }

  // 桌面端 1024x1024 / 行動端自動降級 512x512（節省 75% 顯存）
  function buildPbrAtlasSet() {
    if (res.atlasSet) return res.atlasSet;

    const mobile = isMobileTier();
    const W = mobile ? 512 : 1024;
    const H = mobile ? 512 : 1024;
    const scale = W / 1024;

    const baseC = document.createElement('canvas');
    baseC.width = W; baseC.height = H;
    const bg = baseC.getContext('2d');

    const NW = mobile ? 256 : 512, NH = mobile ? 256 : 512;
    const normC = document.createElement('canvas');
    normC.width = NW; normC.height = NH;
    const ng = normC.getContext('2d');

    const ormC = document.createElement('canvas');
    ormC.width = NW; ormC.height = NH;
    const og = ormC.getContext('2d');

    const MW = 256, MH = 256;
    const maskC = document.createElement('canvas');
    maskC.width = MW; maskC.height = MH;
    const mg = maskC.getContext('2d');

    let seed = 173;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

    bg.clearRect(0, 0, W, H);
    const shellH = Math.round(H * 0.56);
    const limbY0 = shellH;
    const limbH = Math.round(H * 0.16);
    const alphaY0 = Math.round(H * 0.73);
    const alphaH = H - alphaY0;

    // 1. 軀幹甲殼基底（行動端於腹側預烘焙更明顯的微暖通透邊緣色以取代高耗能 Fresnel/SSS）
    const bodyGrad = bg.createLinearGradient(0, 0, W, 0);
    bodyGrad.addColorStop(0.00, '#8b4929');
    bodyGrad.addColorStop(0.14, '#70341b');
    bodyGrad.addColorStop(0.25, '#864223');
    bodyGrad.addColorStop(0.36, '#70341b');
    bodyGrad.addColorStop(0.55, '#985534');
    bodyGrad.addColorStop(0.75, mobile ? '#d8ad80' : '#caa074');
    bodyGrad.addColorStop(0.90, '#9a5735');
    bodyGrad.addColorStop(1.00, '#8b4929');
    bg.fillStyle = bodyGrad;
    bg.fillRect(0, 0, W, shellH);

    for (let i = 0; i < 64; i++) {
      const x = rnd() * W, y = rnd() * shellH, r = (22 + rnd() * 68) * scale;
      const rg = bg.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, rnd() < 0.52 ? 'rgba(218, 146, 80, 0.18)' : 'rgba(78, 28, 14, 0.22)');
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bg.fillStyle = rg;
      bg.fillRect(x - r, y - r, r * 2, r * 2);
    }

    mg.fillStyle = 'rgb(235, 0, 0)';
    mg.fillRect(0, 0, MW, MH);

    // 2. 平行深淺不規則「木紋」細縱帶
    for (let i = 0; i < 240; i++) {
      const uNorm = rnd();
      if ((uNorm > 0.22 && uNorm < 0.28) || (uNorm > 0.72 && uNorm < 0.78)) continue;
      const x0 = uNorm * W;
      const amp = (2.2 + rnd() * 5.5) * scale;
      const freq = (0.012 + rnd() * 0.026) / scale;
      const ph = rnd() * Math.PI * 2;
      const isDark = rnd() < 0.68;
      bg.strokeStyle = isDark
        ? `rgba(52, 19, 9, ${0.18 + rnd() * 0.24})`
        : `rgba(238, 192, 138, ${0.12 + rnd() * 0.16})`;
      bg.lineWidth = Math.max(0.8, (1.2 + rnd() * 2.6) * scale);
      bg.beginPath();
      for (let y = 0; y <= shellH; y += Math.max(6, Math.round(10 * scale))) {
        const x = x0 + Math.sin(y * freq + ph) * amp + Math.cos(y * freq * 0.45 + i) * (amp * 0.4);
        if (y === 0) bg.moveTo(x, y); else bg.lineTo(x, y);
      }
      bg.stroke();

      if (isDark) {
        mg.strokeStyle = 'rgba(40, 0, 220, 0.55)';
        mg.lineWidth = 0.9;
        mg.beginPath();
        for (let my = 0; my <= MH * 0.56; my += 6) {
          const mx = uNorm * MW + Math.sin((my / (MH * 0.56)) * shellH * freq + ph) * (amp * MW / W);
          if (my === 0) mg.moveTo(mx, my); else mg.lineTo(mx, my);
        }
        mg.stroke();
      }
    }

    for (let i = 0; i < 820; i++) {
      bg.fillStyle = `rgba(44, 17, 8, ${0.22 + rnd() * 0.36})`;
      bg.beginPath();
      bg.arc(rnd() * W, rnd() * shellH, Math.max(0.6, (0.8 + rnd() * 1.8) * scale), 0, Math.PI * 2);
      bg.fill();
    }

    for (let s = 0; s < 6; s++) {
      const sy = Math.round((0.44 + s * 0.075) * shellH / 0.96);
      if (sy >= shellH - 4) continue;
      bg.fillStyle = 'rgba(36, 14, 6, 0.24)';
      bg.fillRect(0, sy, W, Math.max(1, Math.round(3 * scale)));
      bg.fillStyle = 'rgba(246, 214, 172, 0.18)';
      bg.fillRect(0, sy + Math.max(1, Math.round(3 * scale)), W, Math.max(1, Math.round(2 * scale)));
    }

    // 3. 「金背」乳黃金白寬縱帶（u = 0.25）
    const dorsalX = W * 0.25;
    const bw = 34 * scale, sw = 24 * scale;
    const borderGrad = bg.createLinearGradient(dorsalX - bw, 0, dorsalX + bw, 0);
    borderGrad.addColorStop(0.00, 'rgba(46, 16, 7, 0)');
    borderGrad.addColorStop(0.18, 'rgba(46, 16, 7, 0.52)');
    borderGrad.addColorStop(0.50, 'rgba(46, 16, 7, 0)');
    borderGrad.addColorStop(0.82, 'rgba(46, 16, 7, 0.52)');
    borderGrad.addColorStop(1.00, 'rgba(46, 16, 7, 0)');
    bg.fillStyle = borderGrad;
    bg.fillRect(dorsalX - bw, 0, bw * 2, shellH);

    const stripeGrad = bg.createLinearGradient(dorsalX - sw, 0, dorsalX + sw, 0);
    stripeGrad.addColorStop(0.00, 'rgba(245, 226, 178, 0)');
    stripeGrad.addColorStop(0.24, 'rgba(242, 216, 156, 0.86)');
    stripeGrad.addColorStop(0.50, 'rgba(253, 244, 212, 0.97)');
    stripeGrad.addColorStop(0.76, 'rgba(242, 216, 156, 0.86)');
    stripeGrad.addColorStop(1.00, 'rgba(245, 226, 178, 0)');
    bg.fillStyle = stripeGrad;
    bg.fillRect(dorsalX - sw, 0, sw * 2, shellH);

    const mStripeX = MW * 0.25;
    const msg = mg.createLinearGradient(mStripeX - 7, 0, mStripeX + 7, 0);
    msg.addColorStop(0.0, 'rgba(0, 255, 0, 0)');
    msg.addColorStop(0.3, 'rgba(0, 255, 0, 0.95)');
    msg.addColorStop(0.7, 'rgba(0, 255, 0, 0.95)');
    msg.addColorStop(1.0, 'rgba(0, 255, 0, 0)');
    mg.fillStyle = msg;
    mg.fillRect(mStripeX - 7, 0, 14, MH * 0.56);

    // 4. 對稱重疊步足與附刺區
    const legGrad = bg.createLinearGradient(0, limbY0, 0, limbY0 + limbH);
    legGrad.addColorStop(0.00, '#dfba8c');
    legGrad.addColorStop(0.16, '#9c5633');
    legGrad.addColorStop(0.54, '#844223');
    legGrad.addColorStop(0.84, '#d8ae7e');
    legGrad.addColorStop(1.00, '#3a1a0d');
    bg.fillStyle = legGrad;
    bg.fillRect(0, limbY0, W, limbH);

    // 5. 高解析濾食扇流蘇剛毛區（提高羽軸不透明度配合 alphaTest=0.42 + WebGL2 alphaToCoverage）
    const fanW = Math.round(W * 0.62);
    const bristleCount = mobile ? 56 : 84;
    bg.lineCap = 'round';
    const fanBaseGrad = bg.createLinearGradient(0, alphaY0, 0, H);
    fanBaseGrad.addColorStop(0.00, 'rgba(182, 122, 76, 0.96)');
    fanBaseGrad.addColorStop(0.14, 'rgba(226, 196, 154, 0.48)');
    fanBaseGrad.addColorStop(0.75, 'rgba(246, 236, 218, 0.14)');
    fanBaseGrad.addColorStop(1.00, 'rgba(252, 246, 236, 0.0)');
    bg.fillStyle = fanBaseGrad;
    bg.fillRect(Math.round(8 * scale), alphaY0 + 3, fanW - Math.round(16 * scale), alphaH - 6);

    for (let i = 0; i < bristleCount; i++) {
      const padX = 14 * scale;
      const bx = padX + ((i + 0.5) / bristleCount) * (fanW - padX * 2) + (rnd() - 0.5) * 1.2 * scale;
      const bLen = (alphaH - 10 * scale) * (0.86 + rnd() * 0.13);
      const lg = bg.createLinearGradient(0, alphaY0 + 3, 0, alphaY0 + 3 + bLen);
      lg.addColorStop(0.00, 'rgba(196, 146, 98, 1.0)');
      lg.addColorStop(0.45, 'rgba(240, 222, 192, 0.97)');
      lg.addColorStop(0.82, 'rgba(252, 244, 230, 0.88)');
      lg.addColorStop(1.00, 'rgba(255, 252, 245, 0.12)');
      bg.strokeStyle = lg;
      bg.lineWidth = Math.max(1.4, 2.7 * scale);
      bg.beginPath();
      bg.moveTo(bx, alphaY0 + 3);
      bg.lineTo(bx + (rnd() - 0.5) * 2.0 * scale, alphaY0 + 3 + bLen);
      bg.stroke();

      bg.lineWidth = Math.max(0.8, 1.2 * scale);
      const stepY = Math.max(4, Math.round(6 * scale));
      for (let sy = Math.round(12 * scale); sy < bLen - 4; sy += stepY) {
        const side = ((sy / stepY) | 0) % 2 === 0 ? 1 : -1;
        const sl = (3.2 + 4.4 * Math.sin((Math.PI * sy) / bLen)) * scale;
        bg.strokeStyle = `rgba(248, 238, 220, ${0.58 + 0.26 * (1 - sy / bLen)})`;
        bg.beginPath();
        bg.moveTo(bx, alphaY0 + 3 + sy);
        bg.lineTo(bx + side * sl, alphaY0 + 3 + sy + sl * 1.15);
        bg.stroke();
      }
    }

    // 6. 尾肢羽片與極簡游泳足透明區
    const finX0 = Math.round(W * 0.63);
    const finW = W - finX0;
    const finCx = finX0 + finW * 0.5;
    const finCy = alphaY0 + alphaH * 0.48;
    const finGrad = bg.createRadialGradient(finCx, alphaY0 + 16 * scale, 6 * scale, finCx, finCy, alphaH * 0.52);
    finGrad.addColorStop(0.00, 'rgba(176, 108, 68, 0.98)');
    finGrad.addColorStop(0.58, 'rgba(204, 146, 102, 0.88)');
    finGrad.addColorStop(0.88, 'rgba(236, 208, 174, 0.62)');
    finGrad.addColorStop(1.00, 'rgba(244, 226, 200, 0.0)');
    bg.fillStyle = finGrad;
    bg.beginPath();
    bg.ellipse(finCx, finCy, finW * 0.42, alphaH * 0.45, 0, 0, Math.PI * 2);
    bg.fill();

    // RGB 邊緣擴色（Color Bleed）：消除雙線性過濾黑邊
    const imgData = bg.getImageData(0, alphaY0, W, alphaH);
    const d = imgData.data;
    for (let p = 0; p < d.length; p += 4) {
      const a = d[p + 3];
      if (a === 0) {
        d[p] = 234; d[p + 1] = 212; d[p + 2] = 180;
      } else if (a < 104) {
        d[p] = Math.max(d[p], 222);
        d[p + 1] = Math.max(d[p + 1], 196);
        d[p + 2] = Math.max(d[p + 2], 162);
      }
    }
    bg.putImageData(imgData, 0, alphaY0);

    // OpenGL (+Y) 法線貼圖（LinearEncoding）
    ng.fillStyle = 'rgb(128, 128, 255)';
    ng.fillRect(0, 0, NW, NH);
    const nShellH = Math.round(NH * 0.56);
    const nLimbY0 = nShellH;
    const nLimbH = Math.round(NH * 0.16);
    for (let s = 0; s < 6; s++) {
      const ny = Math.round((0.44 + s * 0.075) * nShellH / 0.96);
      if (ny >= nShellH - 4) continue;
      ng.fillStyle = 'rgb(128, 86, 242)';
      ng.fillRect(0, ny, NW, 2);
      ng.fillStyle = 'rgb(128, 174, 242)';
      ng.fillRect(0, ny + 2, NW, 2);
    }
    for (let i = 0; i < 200; i++) {
      const nx = rnd() * NW;
      ng.strokeStyle = i % 2 === 0 ? 'rgba(146, 128, 250, 0.35)' : 'rgba(110, 128, 250, 0.35)';
      ng.lineWidth = 1.0;
      ng.beginPath();
      ng.moveTo(nx, 0);
      ng.lineTo(nx + (rnd() - 0.5) * 5, nShellH);
      ng.stroke();
    }
    ng.fillStyle = 'rgb(128, 178, 240)';
    ng.fillRect(0, nLimbY0 + 2, NW, 2);
    ng.fillRect(0, nLimbY0 + nLimbH - 8, NW, 2);

    // ORM 打包貼圖（R: AO / G: Roughness / B: Metallic，LinearEncoding）
    og.fillStyle = 'rgb(242, 86, 4)';
    og.fillRect(0, 0, NW, nShellH);
    const bellyAo = og.createLinearGradient(NW * 0.55, 0, NW * 0.95, 0);
    bellyAo.addColorStop(0.0, 'rgba(242, 86, 4, 0)');
    bellyAo.addColorStop(0.5, 'rgba(156, 112, 4, 0.85)');
    bellyAo.addColorStop(1.0, 'rgba(242, 86, 4, 0)');
    og.fillStyle = bellyAo;
    og.fillRect(NW * 0.55, 0, NW * 0.40, nShellH);
    for (let s = 0; s < 6; s++) {
      const oy = Math.round((0.44 + s * 0.075) * nShellH / 0.96);
      og.fillStyle = 'rgb(148, 108, 4)';
      og.fillRect(0, oy, NW, 3);
    }
    og.fillStyle = 'rgb(225, 96, 4)';
    og.fillRect(0, nLimbY0, NW, nLimbH);
    og.fillStyle = 'rgb(245, 184, 0)';
    og.fillRect(0, Math.round(NH * 0.73), NW, NH - Math.round(NH * 0.73));

    // 將寫實網球蝦背殼木紋貼圖（assets/tennis_shell.webp）無縫對齊至 3D Loft 甲殼／腹節／步足 UV，
    // 並由真實紋理像素同步推導波浪金背 ColorMask 與微凹凸甲殼法線（Normal Map）
    const bakeUploadedShellTexture = (shellImg) => {
      const SW = shellImg.naturalWidth || shellImg.width;
      const SH = shellImg.naturalHeight || shellImg.height;
      if (!SW || !SH) return false;

      // 1. 360° 無縫環繞映射至軀幹甲殼區 [0..W] × [0..shellH]：
      //    - 原圖水平軸 (ix: 0..SW) 為頭尾縱向木紋與背脊金帶 -> 對應 Atlas 縱軸 cy (0..shellH)
      //    - 原圖垂直中線 (iy = 0.50*SH) 為乳黃背脊金帶 -> 精準對齊 3D 背脊頂線 u = 0.25 (cx = 0.25*W)
      //    - 原圖上下無縫邊界 (iy = 0 / SH) 交會於腹側底線 u = 0.75 (cx = 0.75*W)，全周零接縫！
      bg.save();
      bg.beginPath();
      bg.rect(0, 0, W, shellH);
      bg.clip();
      bg.imageSmoothingEnabled = true;
      bg.setTransform(0, shellH / SW, W / SH, 0, -0.25 * W, 0);
      bg.drawImage(shellImg, 0, 0, SW, SH);
      bg.setTransform(0, shellH / SW, W / SH, 0, 0.75 * W, 0);
      bg.drawImage(shellImg, 0, 0, SW, SH);
      bg.restore();

      // 腹側（u = 0.75）微暖半透明甲殼柔光過渡與腹節關節折線
      const bellyGlow = bg.createLinearGradient(W * 0.56, 0, W * 0.94, 0);
      bellyGlow.addColorStop(0.00, 'rgba(228, 192, 152, 0.0)');
      bellyGlow.addColorStop(0.50, mobile ? 'rgba(232, 196, 156, 0.26)' : 'rgba(226, 188, 148, 0.18)');
      bellyGlow.addColorStop(1.00, 'rgba(228, 192, 152, 0.0)');
      bg.fillStyle = bellyGlow;
      bg.fillRect(W * 0.56, 0, W * 0.38, shellH);

      for (let s = 0; s < 6; s++) {
        const sy = Math.round((0.44 + s * 0.075) * shellH / 0.96);
        if (sy >= shellH - 4) continue;
        bg.fillStyle = 'rgba(32, 12, 5, 0.22)';
        bg.fillRect(0, sy, W, Math.max(1, Math.round(3 * scale)));
        bg.fillStyle = 'rgba(248, 220, 180, 0.16)';
        bg.fillRect(0, sy + Math.max(1, Math.round(3 * scale)), W, Math.max(1, Math.round(2 * scale)));
      }

      // 2. 步足、雄蝦粗壯第 3 步足與濾食臂區 [0..W] × [limbY0..limbY0+limbH]：
      //    擷取背殼原圖側腹木紋區（避開中央金帶）並疊加關節亮邊與指尖深色角質漸層
      bg.save();
      bg.beginPath();
      bg.rect(0, limbY0, W, limbH);
      bg.clip();
      bg.drawImage(shellImg, 0, Math.round(SH * 0.04), SW, Math.round(SH * 0.34), 0, limbY0, W, limbH);
      const limbShade = bg.createLinearGradient(0, limbY0, 0, limbY0 + limbH);
      limbShade.addColorStop(0.00, 'rgba(238, 204, 162, 0.30)');
      limbShade.addColorStop(0.20, 'rgba(156, 86, 50, 0.06)');
      limbShade.addColorStop(0.76, 'rgba(216, 174, 126, 0.18)');
      limbShade.addColorStop(1.00, 'rgba(38, 16, 8, 0.52)');
      bg.fillStyle = limbShade;
      bg.fillRect(0, limbY0, W, limbH);
      bg.restore();

      // 3. 依實際貼圖像素自動提取波浪金背遮罩（G）、深色木紋脈絡（B）與甲殼底色遮罩（R）
      const mShellH = Math.round(MH * 0.56);
      const mLimbH = Math.round(MH * 0.16);
      const scMask = document.createElement('canvas');
      scMask.width = MW;
      scMask.height = mShellH;
      const scMaskCtx = scMask.getContext('2d');
      scMaskCtx.drawImage(baseC, 0, 0, W, shellH, 0, 0, MW, mShellH);
      const srcMaskPx = scMaskCtx.getImageData(0, 0, MW, mShellH).data;
      const dstMaskImg = mg.createImageData(MW, mShellH);
      const dstMaskPx = dstMaskImg.data;

      for (let py = 0; py < mShellH; py++) {
        for (let px = 0; px < MW; px++) {
          const idx = (py * MW + px) * 4;
          const r = srcMaskPx[idx];
          const g = srcMaskPx[idx + 1];
          const b = srcMaskPx[idx + 2];
          const lum = r * 0.34 + g * 0.46 + b * 0.20;
          const du = Math.abs(px / MW - 0.25);

          let gStripe = 0;
          if (du < 0.115 && lum > 146) {
            const spatial = Math.max(0, 1 - du / 0.115);
            gStripe = Math.min(255, Math.round(((lum - 146) / 64) * 255 * Math.pow(spatial, 0.55)));
          }
          let bGrain = 0;
          if (lum < 118 && gStripe < 72) {
            bGrain = Math.min(235, Math.round(((118 - lum) / 68) * 235));
          }
          const rBase = Math.max(0, Math.round(235 * (1 - gStripe / 255)));

          dstMaskPx[idx] = rBase;
          dstMaskPx[idx + 1] = gStripe;
          dstMaskPx[idx + 2] = bGrain;
          dstMaskPx[idx + 3] = 255;
        }
      }
      mg.fillStyle = 'rgb(0, 0, 0)';
      mg.fillRect(0, 0, MW, MH);
      mg.putImageData(dstMaskImg, 0, 0);
      mg.fillStyle = 'rgb(215, 0, 36)';
      mg.fillRect(0, mShellH, MW, mLimbH);

      // 4. 依真實木紋明暗梯度計算 OpenGL (+Y) 微凹凸甲殼法線（疊加腹節關節溝槽）
      const scNorm = document.createElement('canvas');
      scNorm.width = NW;
      scNorm.height = nShellH;
      const scNormCtx = scNorm.getContext('2d');
      scNormCtx.drawImage(baseC, 0, 0, W, shellH, 0, 0, NW, nShellH);
      const npSrc = scNormCtx.getImageData(0, 0, NW, nShellH).data;
      const nImg = ng.getImageData(0, 0, NW, nShellH);
      const npDst = nImg.data;
      const lumAt = (x, y) => {
        const wx = (x + NW) % NW;
        const cy = Math.max(0, Math.min(nShellH - 1, y));
        const o = (cy * NW + wx) * 4;
        return (npSrc[o] * 0.34 + npSrc[o + 1] * 0.46 + npSrc[o + 2] * 0.20);
      };

      for (let y = 0; y < nShellH; y++) {
        for (let x = 0; x < NW; x++) {
          const dX = (lumAt(x - 1, y) - lumAt(x + 1, y)) * 0.52;
          const dY = (lumAt(x, y + 1) - lumAt(x, y - 1)) * 0.52;
          const o = (y * NW + x) * 4;
          npDst[o] = Math.max(72, Math.min(184, Math.round(128 + dX)));
          npDst[o + 1] = Math.max(72, Math.min(184, Math.round(128 + dY)));
          npDst[o + 2] = 246;
          npDst[o + 3] = 255;
        }
      }
      ng.putImageData(nImg, 0, 0);
      for (let s = 0; s < 6; s++) {
        const ny = Math.round((0.44 + s * 0.075) * nShellH / 0.96);
        if (ny >= nShellH - 4) continue;
        ng.fillStyle = 'rgba(128, 84, 242, 0.85)';
        ng.fillRect(0, ny, NW, 2);
        ng.fillStyle = 'rgba(128, 176, 242, 0.85)';
        ng.fillRect(0, ny + 2, NW, 2);
      }

      return true;
    };

    // 色彩空間規範：法線、ORM 與遮罩強制 LinearEncoding；BaseColor 對齊渲染器輸出編碼
    const outEnc = E.renderer ? E.renderer.outputEncoding : THREE.LinearEncoding;
    const makeTex = (canvas, repeatX, encoding) => {
      const t = new THREE.CanvasTexture(canvas);
      t.wrapS = repeatX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.encoding = encoding;
      t.anisotropy = mobile ? 2 : 4;
      return shared(t);
    };

    res.atlasSet = {
      tier: mobile ? 'mobile_512' : 'desktop_1024',
      resolution: W,
      hasPhotoShell: false,
      baseTex: makeTex(baseC, true, outEnc === THREE.sRGBEncoding ? THREE.sRGBEncoding : THREE.LinearEncoding),
      normalTex: makeTex(normC, true, THREE.LinearEncoding),
      ormTex: makeTex(ormC, true, THREE.LinearEncoding),
      maskTex: makeTex(maskC, true, THREE.LinearEncoding)
    };

    // 若寫實背殼貼圖已預解碼完成則立即套用；否則於解碼完成瞬間熱更新 CanvasTexture 緩衝
    if (typeof App.onTennisShellImageReady === 'function') {
      App.onTennisShellImageReady((shellImg) => {
        if (bakeUploadedShellTexture(shellImg) && res.atlasSet) {
          res.atlasSet.hasPhotoShell = true;
          res.atlasSet.baseTex.needsUpdate = true;
          res.atlasSet.normalTex.needsUpdate = true;
          res.atlasSet.maskTex.needsUpdate = true;
        }
      });
    }

    return res.atlasSet;
  }

  // =========================================================================
  // 第四部分：防穿幫 alphaToCoverage 濾食扇材質 ＋ 桌面端／行動端甲殼材質分級
  // =========================================================================
  const ANT_VS = `#include <begin_vertex>
  {
    float tA = clamp(uv.x, 0.0, 1.0);
    float wA = tA * tA;
    float ph = uTime * 1.7 + uPhase + aSeed;
    vec3 sway = vec3(0.0, sin(ph - tA * 4.5), cos(ph * 0.83 - tA * 3.6 + aSeed)) * (uSway * wA);
    vec3 flowD = uFlow * (wA * (0.85 + 0.15 * sin(ph * 1.3 - tA * 7.0)));
    transformed += sway + flowD;
  }`;

  const FAN_VS = `#include <begin_vertex>`;
  App.TennisShaders = { ANT_VS, FAN_VS };

  function getSharedMaterials() {
    if (res.mats) return res.mats;
    const A = buildPbrAtlasSet();
    const mobile = isMobileTier();
    const webgl2 = isWebGL2Available();

    const shellUniforms = {
      uColorMask: { value: A.maskTex },
      uTintBase: { value: new THREE.Vector3(1, 1, 1) },
      uTintStripe: { value: new THREE.Vector3(1, 1, 1) },
      uTintGrain: { value: new THREE.Vector3(1, 1, 1) }
    };

    // 桌面端：MeshPhysicalMaterial（輕量 Clearcoat 0.40 + OpenGL 法線 + ORM + Fresnel 水下次表面暖光）
    // 行動端降級：MeshStandardMaterial（省去雙高光清漆層與法線切線空間開銷，搭配預烘焙暖色邊緣與半球環境光）
    const shell = mobile
      ? new THREE.MeshStandardMaterial({
          map: A.baseTex,
          aoMap: A.ormTex,
          aoMapIntensity: 0.55,
          roughnessMap: A.ormTex,
          roughness: 0.95,
          metalness: 0.02
        })
      : new THREE.MeshPhysicalMaterial({
          map: A.baseTex,
          normalMap: A.normalTex,
          normalScale: new THREE.Vector2(0.55, 0.55),
          aoMap: A.ormTex,
          aoMapIntensity: 0.65,
          roughnessMap: A.ormTex,
          roughness: 1.0,
          metalnessMap: A.ormTex,
          metalness: 1.0,
          clearcoat: 0.40,
          clearcoatRoughness: 0.22
        });

    shell.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shellUniforms);
      let frag =
        'uniform sampler2D uColorMask;\nuniform vec3 uTintBase;\nuniform vec3 uTintStripe;\nuniform vec3 uTintGrain;\n' +
        sh.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            vec3 cm = texture2D(uColorMask, vUv).rgb;
            vec3 tint = mix(vec3(1.0), uTintBase, cm.r);
            tint = mix(tint, uTintGrain, cm.b * 0.75);
            tint = mix(tint, uTintStripe, cm.g * 0.88);
            diffuseColor.rgb *= tint;
          }`
        );
      if (!mobile) {
        frag = frag.replace(
          '#include <dithering_fragment>',
          `{
            float fres = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.6);
            gl_FragColor.rgb += vec3(0.18, 0.11, 0.06) * uTintBase * fres * 0.55;
          }
          #include <dithering_fragment>`
        );
      }
      sh.fragmentShader = frag;
    };
    shell.customProgramCacheKey = () => (mobile ? 'tennisShellMobile_v3' : 'tennisShellDesktop_v3');
    shell.userData.u = shellUniforms;

    // 濾食扇與透明羽片共用防穿幫材質：
    // WebGL 2 啟用 alphaTest (0.42) + alphaToCoverage (true) + transparent: false + depthWrite: true，
    // 利用硬體 MSAA 子像素覆蓋率繪製柔順流蘇邊緣，100% 根除多層透明卡片旋轉時的排序閃爍！
    const fanMorphMat = new THREE.MeshStandardMaterial({
      map: A.baseTex,
      roughness: 0.72,
      metalness: 0.0,
      alphaTest: webgl2 ? 0.42 : 0.45,
      alphaToCoverage: webgl2,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide,
      morphTargets: true
    });

    const alphaAppendage = new THREE.MeshStandardMaterial({
      map: A.baseTex,
      roughnessMap: A.ormTex,
      roughness: 1.0,
      metalness: 0.0,
      alphaTest: webgl2 ? 0.38 : 0.42,
      alphaToCoverage: webgl2,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide
    });

    const eyeCore = new THREE.MeshBasicMaterial({ color: 0x090706 });
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });

    res.mats = { shell, fanMorphMat, alphaAppendage, eyeCore, glint, atlas: A, isMobile: mobile, isWebGL2: webgl2 };
    Object.values(res.mats).forEach((m) => { if (m && m.isMaterial) shared(m); });
    return res.mats;
  }

  function createAntennaMaterial() {
    const base = E.getWhiskerMaterial();
    if (base.map) shared(base.map);
    const u = {
      uTime: { value: 0 },
      uPhase: { value: 0 },
      uSway: { value: 1.5 },
      uFlow: { value: new THREE.Vector3() }
    };
    const m = new THREE.MeshBasicMaterial({
      map: base.map,
      color: 0xc89268,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader =
        'attribute float aSeed;\nuniform float uTime;\nuniform float uPhase;\nuniform float uSway;\nuniform vec3 uFlow;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', ANT_VS);
    };
    m.customProgramCacheKey = () => 'tennisAntenna_v3';
    m.userData.u = u;
    return m;
  }

  // =========================================================================
  // 第五部分：三級視距 LOD 幾何快取（含原生 MorphTarget 濾食扇幾何）
  // =========================================================================
  function mapGeoToLimbAtlas(geo, isSpine = false) {
    const uv = geo.attributes.uv;
    if (uv) {
      const vy0 = isSpine ? 0.285 : 0.305;
      const vy1 = isSpine ? 0.315 : 0.435;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i), vy0 + uv.getY(i) * (vy1 - vy0));
      }
      uv.needsUpdate = true;
      geo.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(uv.array), 2));
    }
    return shared(geo);
  }

  function buildAtlasFeatherCard(len, halfW, tipLift, segL = 5, segW = 2) {
    const geo = new THREE.PlaneGeometry(1, 1, segL, segW);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const s = 0.5 - pos.getX(i);
      const wNorm = pos.getY(i) * 2;
      const widthCurve = Math.pow(Math.sin(Math.min(1, s * 0.90 + 0.10) * Math.PI * 0.93), 0.58);
      pos.setXYZ(i, -s * len, Math.pow(s, 1.45) * tipLift - (wNorm * wNorm) * 0.14, wNorm * halfW * widthCurve);
      uv.setXY(i, 0.65 + ((wNorm + 1) * 0.5) * 0.33, 0.255 - s * 0.235);
    }
    geo.computeVertexNormals();
    geo.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(uv.array), 2));
    return shared(geo);
  }

  function getPleopodCardGeo() {
    if (res.pleoCardGeo) return res.pleoCardGeo;
    const g = new THREE.PlaneGeometry(1.05, 2.85, 1, 2);
    g.translate(0, -1.42, 0);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const s = Math.max(0, Math.min(1, -pos.getY(i) / 2.85));
      pos.setX(i, pos.getX(i) - s * s * 0.42);
      pos.setZ(i, Math.sin(s * Math.PI) * 0.14);
      uv.setXY(i, 0.66 + uv.getX(i) * 0.31, 0.255 - s * 0.235);
    }
    g.computeVertexNormals();
    res.pleoCardGeo = shared(g);
    return res.pleoCardGeo;
  }

  const LOD_BODY_CFG = [
    { caraK: 18, caraN: 20, somK: 6, somN: 16, rostK: 6, rostN: 4, telK: 7, telN: 8 }, // LOD0 (~4,750 Tris)
    { caraK: 11, caraN: 12, somK: 4, somN: 10, rostK: 4, rostN: 4, telK: 4, telN: 6 }, // LOD1 (~2,050 Tris)
    { caraK:  6, caraN:  7, somK: 2, somN:  6, rostK: 3, rostN: 3, telK: 3, telN: 4 }  // LOD2 (~730 Tris)
  ];

  function getBodyGeos(isFemale, lod) {
    const key = `${isFemale ? 'F' : 'M'}_${lod}`;
    res.body = res.body || {};
    if (res.body[key]) return res.body[key];

    const cfg = LOD_BODY_CFG[lod];
    const femW = isFemale ? 1.09 : 1.0;
    const femSkirt = isFemale ? 1.12 : 1.0;
    const tweakCara = CARAPACE.map((r) => [r[0], r[1], r[2] * (isFemale ? 1.04 : 1.0), r[3], r[4]]);
    const tweakAbd = ABDOMEN.map((r) => [r[0], r[1], r[2] * femW, r[3], r[4] * femSkirt]);
    const uvY = (t01) => 0.985 - t01 * 0.53;

    const cara = geoFromLoft(buildLoft(resample(tweakCara, lin(16.4, 1.1, cfg.caraK)), cfg.caraN, uvY(0.02), uvY(0.42)));
    const somites = SOMITES.map(([xa, xb], i) => {
      const rows = resample(tweakAbd, lin(xa, xb, cfg.somK));
      const scaled = rows.map((r, k) => {
        const t = k / Math.max(1, rows.length - 1);
        const flare = t < 0.16 ? 0.94 : (t > 0.84 ? 1.035 : 1.0);
        return [r[0], r[1], r[2] * flare, r[3] * flare, r[4] * flare];
      });
      return geoFromLoft(buildLoft(scaled, cfg.somN, uvY(0.44 + i * 0.075), uvY(0.50 + i * 0.075)));
    });
    const rostrum = geoFromLoft(
      buildLoft(
        lin(15.4, 20.1, cfg.rostK).map((x) => {
          const t = (x - 15.4) / 4.7;
          return [x, 2.20 - 0.42 * t * t, 0.34 * (1 - t) + 0.025, 0.54 * (1 - t) + 0.04, 0.32 * (1 - t) + 0.03];
        }),
        cfg.rostN, uvY(0.0), uvY(0.04), 0.92
      )
    );
    const telson = geoFromLoft(
      buildLoft(
        lin(-15.8, -21.8, cfg.telK).map((x) => {
          const t = (x + 15.8) / -6.0;
          return [x, -0.20 - 0.38 * t, 0.90 - 0.66 * t, 0.36 - 0.20 * t, 0.30 - 0.15 * t];
        }),
        cfg.telN, uvY(0.91), uvY(0.99), 0.90
      )
    );

    res.body[key] = { cara, somites, rostrum, telson };
    return res.body[key];
  }

  function getAntennaGeos(lod) {
    res.antByLod = res.antByLod || {};
    if (res.antByLod[lod]) return res.antByLod[lod];

    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const list = [];
    [-1, 1].forEach((s, si) => {
      const longPts = [
        V(15.6, 0.95, s * 0.72), V(17.8, 1.15, s * 1.35), V(19.6, 2.6, s * 2.3),
        V(19.0, 6.2, s * 3.5), V(15.0, 9.2, s * 4.7), V(8.0, 10.8, s * 5.8),
        V(-2.0, 11.4, s * 6.8), V(-12.0, 10.8, s * 7.6), V(-22.0, 9.4, s * 8.2), V(-30.0, 8.0, s * 8.6)
      ];
      const upPts = [V(15.8, 1.48, s * 0.42), V(18.6, 1.82, s * 0.76), V(21.0, 2.9, s * 1.1), V(23.2, 4.5, s * 1.65)];
      const fwdPts = [V(15.8, 1.36, s * 0.44), V(18.6, 1.56, s * 0.86), V(21.2, 1.45, s * 1.62), V(23.6, 1.6, s * 2.4)];

      if (lod === 0) {
        const addTube3 = (pts, segs, r0, r1, seed) => {
          const geo = E.createTaperedFilamentGeo(new THREE.CatmullRomCurve3(pts), segs, r0, r1, 3);
          const n = geo.attributes.position.count;
          geo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n).fill(seed), 1));
          list.push(shared(geo));
        };
        addTube3(longPts, 26, 0.14, 0.028, 0.3 + si * 2.1);
        addTube3(upPts,   10, 0.10, 0.024, 1.1 + si * 1.3);
        addTube3(fwdPts,  10, 0.095, 0.024, 2.4 + si * 0.9);
      } else {
        const single = lod >= 2;
        list.push(shared(buildCrossedRibbonGeo(longPts, lod === 1 ? 10 : 5, 0.18, 0.04, 0.3 + si * 2.1, single)));
        list.push(shared(buildCrossedRibbonGeo(upPts,   lod === 1 ? 4  : 2, 0.13, 0.03, 1.1 + si * 1.3, single)));
        list.push(shared(buildCrossedRibbonGeo(fwdPts,  lod === 1 ? 4  : 2, 0.12, 0.03, 2.4 + si * 0.9, single)));
      }
    });

    res.antByLod[lod] = list;
    return list;
  }

  // 單片放射微弧濾食扇卡片幾何（供 fa.fanCards 每片獨立控制 scale 與 rotation.y 傘狀收放，同時保留 MorphTarget 支援）
  // 局部座標：寬度沿 X [-halfW..+halfW]，剛毛由腕根 (0,0,0) 向上前方 (+Y, +Z) 微弧伸展，繞 +Y 旋轉即呈 3D 傘碗展開！
  function getSingleFanPetalGeo(lod, cardIdx, cardCount = 5, pair = 0) {
    const key = `petal_${lod}_${cardIdx}_${cardCount}_${pair}`;
    res.fanByLod = res.fanByLod || {};
    if (res.fanByLod[key]) return res.fanByLod[key];

    const lSeg = lod === 0 ? 4 : 2;
    const wSeg = lod === 0 ? 2 : 1;
    const fanLen = pair === 0 ? 3.85 : 4.20;
    const halfW = (pair === 0 ? 0.96 : 1.06) * (cardCount <= 3 ? 1.25 : 1.0);

    const cols = wSeg + 1;
    const rows = lSeg + 1;
    const nVerts = cols * rows;
    const pos = new Float32Array(nVerts * 3);
    const posOpen = new Float32Array(nVerts * 3);
    const posFlutter = new Float32Array(nVerts * 3);
    const nrm = new Float32Array(nVerts * 3);
    const uv = new Float32Array(nVerts * 2);
    const idx = new Uint16Array(wSeg * lSeg * 6);

    const U0 = 0.03, U1 = 0.59, V0 = 0.745, V1 = 0.985;
    const cardNorm = cardCount > 1 ? cardIdx / (cardCount - 1) : 0.5;
    const subSpan = 0.42;
    const subStart = U0 + (U1 - U0 - subSpan * (U1 - U0)) * cardNorm;
    const subEnd = subStart + subSpan * (U1 - U0);

    for (let r = 0; r < rows; r++) {
      const rr = r / lSeg;
      // 根部收窄匯聚於腕關節，中後段呈羽扇開展並向前微凹成碗狀（Umbrella Cup）
      const widthEnv = 0.22 + 0.88 * Math.pow(rr, 0.65);
      const reachY = rr * fanLen * 0.64;
      const reachZ = (rr * 0.82 - rr * rr * 0.14) * fanLen * 0.76;

      for (let w = 0; w < cols; w++) {
        const wu = (w / wSeg) * 2 - 1;
        const v = r * cols + w;
        const cupZ = (1 - wu * wu) * 0.22 * rr;
        const px = wu * halfW * widthEnv;
        const py = reachY;
        const pz = reachZ + cupZ;

        pos[v * 3] = px;
        pos[v * 3 + 1] = py;
        pos[v * 3 + 2] = pz;

        // Morph 0：強流飽滿微張弧度；Morph 1：剛毛末梢高頻迎流微顫
        posOpen[v * 3] = px * 1.06;
        posOpen[v * 3 + 1] = py * 1.04;
        posOpen[v * 3 + 2] = pz + 0.14 * rr;

        const fl = Math.sin((cardNorm + wu * 0.2) * 9.0) * 0.14 * rr * rr;
        posFlutter[v * 3] = px;
        posFlutter[v * 3 + 1] = py + fl * 0.5;
        posFlutter[v * 3 + 2] = pz + fl;

        nrm[v * 3] = wu * 0.25;
        nrm[v * 3 + 1] = 0.62;
        nrm[v * 3 + 2] = -0.74;

        uv[v * 2] = subStart + (subEnd - subStart) * (w / wSeg);
        uv[v * 2 + 1] = (1.0 - V0) + ((1.0 - V1) - (1.0 - V0)) * rr;
      }
    }

    let ti = 0;
    for (let r = 0; r < lSeg; r++) {
      for (let w = 0; w < wSeg; w++) {
        const a = r * cols + w, b = a + cols, d = a + 1, e = b + 1;
        idx[ti++] = a; idx[ti++] = b; idx[ti++] = e;
        idx[ti++] = a; idx[ti++] = e; idx[ti++] = d;
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));

    const openAttr = new THREE.BufferAttribute(posOpen, 3);
    openAttr.name = 'Fan_OpenUmbrella';
    const flutterAttr = new THREE.BufferAttribute(posFlutter, 3);
    flutterAttr.name = 'Fan_StreamFlutter';
    g.morphAttributes.position = [openAttr, flutterAttr];

    res.fanByLod[key] = shared(g);
    return g;
  }

  function getWalkingLegGeos(isFemale, lod) {
    const key = `${isFemale ? 'F' : 'M'}_${lod}`;
    res.legsByKey = res.legsByKey || {};
    if (res.legsByKey[key]) return res.legsByKey[key];

    const sides = lod === 0 ? 7 : (lod === 1 ? 5 : 3);
    const leg3Scale = isFemale ? 0.86 : 1.38;
    const specs = [
      [0.36 * leg3Scale, 0.28 * leg3Scale, 4.25, 0.28 * leg3Scale, 0.18 * leg3Scale, 5.45],
      [0.31,             0.24,             4.40, 0.24,             0.15,             5.65],
      [0.28,             0.22,             4.35, 0.21,             0.13,             5.55]
    ];

    const out = specs.map(([r0, r1, lt, s0, s1, ls]) => {
      const thigh = new THREE.CylinderGeometry(r1, r0, lt, sides);
      thigh.translate(0, -lt / 2, 0);
      const shin = new THREE.CylinderGeometry(s1, s0, ls, sides);
      shin.translate(0, -ls / 2, 0);
      const claw = new THREE.ConeGeometry(s1 * 1.08, 1.45, Math.max(3, sides - 1));
      claw.rotateX(Math.PI);
      claw.translate(0, -0.68, 0);
      return {
        thigh: mapGeoToLimbAtlas(thigh, false),
        shin: mapGeoToLimbAtlas(shin, false),
        claw: mapGeoToLimbAtlas(claw, true),
        lt, ls, r0
      };
    });

    if (!res.jointBead) {
      res.jointBead = [
        mapGeoToLimbAtlas(new THREE.SphereGeometry(1, 6, 4), false),
        mapGeoToLimbAtlas(new THREE.SphereGeometry(1, 4, 3), false),
        mapGeoToLimbAtlas(new THREE.SphereGeometry(1, 3, 2), false)
      ];
      const sp = new THREE.ConeGeometry(0.10, 0.62, 4);
      sp.translate(0, 0.30, 0);
      res.spineGeo = mapGeoToLimbAtlas(sp, true);
    }

    res.legsByKey[key] = out;
    return out;
  }

  function getUropodGeos(lod) {
    res.uroByLod = res.uroByLod || {};
    if (res.uroByLod[lod]) return res.uroByLod[lod];
    const sL = lod === 0 ? 5 : (lod === 1 ? 3 : 2);
    const sW = lod === 0 ? 2 : 1;
    res.uroByLod[lod] = [
      buildAtlasFeatherCard(6.0, 1.22, 0.48, sL, sW),
      buildAtlasFeatherCard(6.5, 1.38, 0.54, sL, sW)
    ];
    return res.uroByLod[lod];
  }

  function getEyeGeos(lod) {
    res.eyeByLod = res.eyeByLod || {};
    if (res.eyeByLod[lod]) return res.eyeByLod[lod];
    const segW = lod === 0 ? 10 : (lod === 1 ? 7 : 5);
    const segH = lod === 0 ? 8  : (lod === 1 ? 5 : 4);
    const stalk = new THREE.CylinderGeometry(0.27, 0.37, 1.12, Math.max(3, segW - 3));
    stalk.rotateX(Math.PI / 2);
    const eyeSphere = new THREE.SphereGeometry(0.68, segW, segH);
    eyeSphere.scale(1.06, 0.96, 0.94);
    res.eyeByLod[lod] = {
      stalk: mapGeoToLimbAtlas(stalk, false),
      eye: shared(eyeSphere),
      core: shared(new THREE.SphereGeometry(0.41, Math.max(5, segW - 2), Math.max(3, segH - 2))),
      glint: shared(new THREE.SphereGeometry(0.125, 4, 3))
    };
    return res.eyeByLod[lod];
  }

  function getFilterArmGeos(lod) {
    res.armByLod = res.armByLod || {};
    if (res.armByLod[lod]) return res.armByLod[lod];
    const sides = lod === 0 ? 6 : (lod === 1 ? 5 : 3);
    // 臂段沿局部 +X 軸向前延伸 (0 -> +len)，使 shoulder/elbow 的 rotation.y（水平外展／朝口器中線內折）與 rotation.z（俯仰抬舉）直覺對應！
    const mk = (r0, r1, len) => {
      const g = new THREE.CylinderGeometry(r1, r0, len, sides);
      g.rotateZ(-Math.PI / 2);
      g.translate(len / 2, 0, 0);
      return mapGeoToLimbAtlas(g, false);
    };
    res.armByLod[lod] = [
      { up: mk(0.24, 0.19, 2.15), lo: mk(0.19, 0.14, 1.65), ul: 2.15, ll: 1.65, fan: 3.85 },
      { up: mk(0.27, 0.21, 2.35), lo: mk(0.21, 0.15, 1.82), ul: 2.35, ll: 1.82, fan: 4.20 }
    ];
    return res.armByLod[lod];
  }

  // =========================================================================
  // 第六部分：THREE.AnimationClip 骨骼動畫庫（供 THREE.AnimationMixer + crossFadeTo 共用）
  // =========================================================================
  const _tmpEuler = new THREE.Euler();
  const _tmpQuat = new THREE.Quaternion();

  function qFromEuler(rx, ry, rz, outArr, offset) {
    _tmpEuler.set(rx, ry, rz, 'XYZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    outArr[offset] = _tmpQuat.x;
    outArr[offset + 1] = _tmpQuat.y;
    outArr[offset + 2] = _tmpQuat.z;
    outArr[offset + 3] = _tmpQuat.w;
  }

  function makeQuatTrack(nodeName, times, eulerFrames) {
    const vals = new Float32Array(times.length * 4);
    for (let i = 0; i < times.length; i++) {
      const e = eulerFrames[i];
      qFromEuler(e[0], e[1], e[2], vals, i * 4);
    }
    return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, vals);
  }

  function makeVecTrack(nodeName, prop, times, vecFrames) {
    const vals = new Float32Array(times.length * 3);
    for (let i = 0; i < times.length; i++) {
      vals[i * 3] = vecFrames[i][0];
      vals[i * 3 + 1] = vecFrames[i][1];
      vals[i * 3 + 2] = vecFrames[i][2];
    }
    return new THREE.VectorKeyframeTrack(`${nodeName}.${prop}`, times, vals);
  }

  const LEG_SPECS = [
    { num: 3, hipZ:  0.34, kneeZ: -0.24 },
    { num: 4, hipZ:  0.05, kneeZ:  0.00 },
    { num: 5, hipZ: -0.28, kneeZ:  0.20 }
  ];
  const ARM_SPECS = [
    { pair: 1, splay: 0.22 },
    { pair: 2, splay: 0.36 }
  ];

  function getSharedAnimationClips() {
    if (res.animClips) return res.animClips;
    const clips = {};

    // ---------- 1. Idle_Cling（原地抓附待機，2.5s 循環） ----------
    {
      const T = [0, 0.625, 1.25, 1.875, 2.5];
      const tracks = [
        makeVecTrack('Body_Carapace', 'position', T, [[0, 0, 0], [0, 0.18, 0], [0, 0, 0], [0, -0.16, 0], [0, 0, 0]]),
        makeQuatTrack('Body_Carapace', T, [[0, 0, 0], [0, 0, 0.02], [0, 0, 0], [0, 0, -0.018], [0, 0, 0]]),
        makeQuatTrack('Antenna_Root', T, [[0, 0, 0], [0, 0, 0.04], [0, 0, 0], [0, 0, -0.04], [0, 0, 0]]),
        makeQuatTrack('TailFan_Center', T, [[0, 0, 0], [0, 0, 0.04], [0, 0, 0], [0, 0, -0.03], [0, 0, 0]])
      ];
      for (let s = 2; s <= 6; s++) {
        tracks.push(makeQuatTrack(`Abdomen_${s}`, T, [[0, 0, 0.008], [0, 0, 0.018], [0, 0, 0.008], [0, 0, -0.006], [0, 0, 0.008]]));
      }
      LEG_SPECS.forEach(({ num, hipZ, kneeZ }) => {
        [-1, 1].forEach((side) => {
          const tag = side < 0 ? 'L' : 'R';
          tracks.push(
            makeQuatTrack(`WalkLeg_${num}_${tag}`, T, [[0, 0, 0], [0, 0, 0.015], [0, 0, 0], [0, 0, -0.015], [0, 0, 0]]),
            makeQuatTrack(`WalkHip_${num}_${tag}`, T, [[-side * 1.0, 0, hipZ], [-side * 1.0, 0, hipZ], [-side * 1.0, 0, hipZ], [-side * 1.0, 0, hipZ], [-side * 1.0, 0, hipZ]]),
            makeQuatTrack(`WalkKnee_${num}_${tag}`, T, [[side * 0.85, 0, kneeZ], [side * 0.85, 0, kneeZ], [side * 0.85, 0, kneeZ], [side * 0.85, 0, kneeZ], [side * 0.85, 0, kneeZ]]),
            makeQuatTrack(`WalkDactyl_${num}_${tag}`, T, [[0, 0, 0.88], [0, 0, 0.88], [0, 0, 0.88], [0, 0, 0.88], [0, 0, 0.88]])
          );
        });
      });
      clips.Idle_Cling = new THREE.AnimationClip('Idle_Cling', 2.5, tracks);
    }

    // ---------- 2. Filter_Feed_Loop（迎流張傘濾食＋左右四扇輪流收合送口，3.6s 循環） ----------
    {
      const D = 3.6;
      const N = 13;
      const T = Array.from({ length: N }, (_, k) => (k / (N - 1)) * D);
      const tracks = [
        makeVecTrack('Body_Carapace', 'position', T, T.map((t) => [0, 0.14 + Math.sin((t / D) * Math.PI * 2) * 0.11, 0])),
        makeQuatTrack('Body_Carapace', T, T.map((t) => [0, 0, 0.045 + Math.sin((t / D) * Math.PI * 2) * 0.015])),
        makeQuatTrack('Antenna_Root', T, T.map((t) => [0, 0, Math.sin((t / D) * Math.PI * 2) * 0.04])),
        makeQuatTrack('TailFan_Center', T, T.map((t) => [0, 0, Math.sin((t / D) * Math.PI * 2) * 0.03]))
      ];
      for (let s = 2; s <= 6; s++) {
        tracks.push(makeQuatTrack(`Abdomen_${s}`, T, T.map((t) => [0, 0, 0.01 + Math.sin((t / D) * Math.PI * 2) * 0.01])));
      }
      // 四支濾食臂與放射扇片由 updateFilterFeedingFans() 獨立精準驅動單支輪流收扇刮食，不在此處覆寫四元數
      LEG_SPECS.forEach(({ num, hipZ, kneeZ }) => {
        [-1, 1].forEach((side) => {
          const tag = side < 0 ? 'L' : 'R';
          tracks.push(
            makeQuatTrack(`WalkLeg_${num}_${tag}`, [0, D], [[0, 0, 0], [0, 0, 0]]),
            makeQuatTrack(`WalkHip_${num}_${tag}`, [0, D], [[-side * 1.0, 0, hipZ], [-side * 1.0, 0, hipZ]]),
            makeQuatTrack(`WalkKnee_${num}_${tag}`, [0, D], [[side * 0.85, 0, kneeZ], [side * 0.85, 0, kneeZ]]),
            makeQuatTrack(`WalkDactyl_${num}_${tag}`, [0, D], [[0, 0, 0.88], [0, 0, 0.88]])
          );
        });
      });
      clips.Filter_Feed_Loop = new THREE.AnimationClip('Filter_Feed_Loop', D, tracks);
    }

    // ---------- 3. Walk_Crawl（濾食扇半收胸前、後三對步足三足交替爬行，1.35s 循環） ----------
    {
      const D = 1.35;
      const N = 9;
      const T = Array.from({ length: N }, (_, k) => (k / (N - 1)) * D);
      const tracks = [
        makeVecTrack('Body_Carapace', 'position', T, T.map((t) => [0, Math.abs(Math.sin((t / D) * Math.PI * 2)) * 0.14, 0])),
        makeQuatTrack('Body_Carapace', T, T.map(() => [0, 0, -0.02])),
        makeQuatTrack('Antenna_Root', T, T.map((t) => [0, 0, Math.sin((t / D) * Math.PI * 2) * 0.05])),
        makeQuatTrack('TailFan_Center', T, T.map((t) => [0, 0, Math.sin((t / D) * Math.PI * 2) * 0.04]))
      ];
      LEG_SPECS.forEach(({ num, hipZ, kneeZ }, idx) => {
        [-1, 1].forEach((side) => {
          const tag = side < 0 ? 'L' : 'R';
          const ph0 = idx * 2.09 + (side > 0 ? 0 : Math.PI);
          tracks.push(
            makeQuatTrack(`WalkLeg_${num}_${tag}`, T, T.map((t) => [0, 0, Math.sin((t / D) * Math.PI * 2 + ph0) * 0.30])),
            makeQuatTrack(`WalkHip_${num}_${tag}`, [0, D], [[-side * 1.0, 0, hipZ], [-side * 1.0, 0, hipZ]]),
            makeQuatTrack(`WalkKnee_${num}_${tag}`, T, T.map((t) => [side * 0.85, 0, kneeZ + Math.cos((t / D) * Math.PI * 2 + ph0) * 0.18])),
            makeQuatTrack(`WalkDactyl_${num}_${tag}`, T, T.map((t) => [0, 0, 0.36 + Math.max(0, Math.sin((t / D) * Math.PI * 2 + ph0)) * 0.34]))
          );
        });
      });
      clips.Walk_Crawl = new THREE.AnimationClip('Walk_Crawl', D, tracks);
    }

    // ---------- 4. Scavenge_Substrate（低頭以半收合濾食扇輕掃底床碎屑送口，2.25s 循環） ----------
    {
      const D = 2.25;
      const N = 11;
      const T = Array.from({ length: N }, (_, k) => (k / (N - 1)) * D);
      const tracks = [
        makeVecTrack('Body_Carapace', 'position', T, T.map((t) => [0, -0.32 + Math.sin((t / D) * Math.PI * 2) * 0.08, 0])),
        makeQuatTrack('Body_Carapace', T, T.map((t) => [0, 0, -0.14 + Math.sin((t / D) * Math.PI * 2) * 0.03])),
        makeQuatTrack('Antenna_Root', T, T.map((t) => [0, 0, -0.08 + Math.sin((t / D) * Math.PI * 2) * 0.05]))
      ];
      LEG_SPECS.forEach(({ num, hipZ, kneeZ }, idx) => {
        [-1, 1].forEach((side) => {
          const tag = side < 0 ? 'L' : 'R';
          tracks.push(
            makeQuatTrack(`WalkLeg_${num}_${tag}`, T, T.map((t) => [0, 0, Math.sin((t / D) * Math.PI * 2 + idx) * 0.07])),
            makeQuatTrack(`WalkHip_${num}_${tag}`, [0, D], [[-side * 1.0, 0, hipZ], [-side * 1.0, 0, hipZ]]),
            makeQuatTrack(`WalkKnee_${num}_${tag}`, [0, D], [[side * 0.85, 0, kneeZ], [side * 0.85, 0, kneeZ]]),
            makeQuatTrack(`WalkDactyl_${num}_${tag}`, [0, D], [[0, 0, 0.62], [0, 0, 0.62]])
          );
        });
      });
      clips.Scavenge_Substrate = new THREE.AnimationClip('Scavenge_Substrate', D, tracks);
    }

    // ---------- 5. Swim_TailFlip（受驚強力捲腹收尾向後彈射 -> 展扇滑行，0.68s 單次） ----------
    {
      const T = [0, 0.16, 0.36, 0.54, 0.68];
      const curlProfile = [0.02, 0.23, 0.19, 0.06, 0.02];
      const tracks = [
        makeVecTrack('Body_Carapace', 'position', T, [[0, 0.05, 0], [0, 0.30, 0], [0, 0.22, 0], [0, 0.10, 0], [0, 0.04, 0]]),
        makeQuatTrack('Body_Carapace', T, [[0, 0, 0], [0, 0, 0.18], [0, 0, 0.12], [0, 0, 0.02], [0, 0, -0.03]]),
        makeQuatTrack('Antenna_Root', T, [[0, 0, 0.10], [0, 0, 0.38], [0, 0, 0.34], [0, 0, 0.22], [0, 0, 0.16]]),
        makeQuatTrack('TailFan_Center', T, [[0, 0, 0.05], [0, 0, 0.72], [0, 0, 0.56], [0, 0, 0.12], [0, 0, -0.05]]),
        makeQuatTrack('TailFan_L', T, [[0, 0, 0], [0, -0.14, 0], [0, -0.12, 0], [0, -0.08, 0], [0, -0.06, 0]]),
        makeQuatTrack('TailFan_R', T, [[0, 0, 0], [0,  0.14, 0], [0,  0.12, 0], [0,  0.08, 0], [0,  0.06, 0]])
      ];
      for (let s = 2; s <= 6; s++) {
        const mult = 0.58 + (s - 1) * 0.16;
        tracks.push(makeQuatTrack(`Abdomen_${s}`, T, curlProfile.map((c) => [0, 0, c * mult])));
      }
      LEG_SPECS.forEach(({ num, hipZ, kneeZ }) => {
        [-1, 1].forEach((side) => {
          const tag = side < 0 ? 'L' : 'R';
          tracks.push(
            makeQuatTrack(`WalkLeg_${num}_${tag}`, [0, 0.68], [[0, 0, -0.18], [0, 0, -0.12]]),
            makeQuatTrack(`WalkHip_${num}_${tag}`, [0, 0.68], [[-side * 0.72, 0, hipZ], [-side * 0.78, 0, hipZ]]),
            makeQuatTrack(`WalkKnee_${num}_${tag}`, [0, 0.68], [[side * 0.65, 0, kneeZ - 0.32], [side * 0.70, 0, kneeZ - 0.26]]),
            makeQuatTrack(`WalkDactyl_${num}_${tag}`, [0, 0.68], [[0, 0, 0.15], [0, 0, 0.15]])
          );
        });
      });
      clips.Swim_TailFlip = new THREE.AnimationClip('Swim_TailFlip', 0.68, tracks);
    }

    // ---------- 6. Hide_Tuck（石縫／樹洞隱蔽：壓低重心、收攏觸鬚與濾食扇，2.0s 循環） ----------
    {
      const T = [0, 1.0, 2.0];
      const tracks = [
        makeVecTrack('Body_Carapace', 'position', T, [[0, -0.78, 0], [0, -0.72, 0], [0, -0.78, 0]]),
        makeQuatTrack('Body_Carapace', T, [[0, 0, -0.08], [0, 0, -0.07], [0, 0, -0.08]]),
        makeQuatTrack('Antenna_Root', T, [[0, 0, 0.35], [0, 0, 0.33], [0, 0, 0.35]]),
        makeQuatTrack('Antenna_L', T, [[0, 0.22, 0], [0, 0.22, 0], [0, 0.22, 0]]),
        makeQuatTrack('Antenna_R', T, [[0, -0.22, 0], [0, -0.22, 0], [0, -0.22, 0]]),
        makeQuatTrack('TailFan_Center', T, [[0, 0, 0.12], [0, 0, 0.12], [0, 0, 0.12]]),
        makeQuatTrack('TailFan_L', T, [[0, 0.08, 0], [0, 0.08, 0], [0, 0.08, 0]]),
        makeQuatTrack('TailFan_R', T, [[0, -0.08, 0], [0, -0.08, 0], [0, -0.08, 0]])
      ];
      for (let s = 2; s <= 6; s++) {
        tracks.push(makeQuatTrack(`Abdomen_${s}`, T, [[0, 0, 0.04], [0, 0, 0.045], [0, 0, 0.04]]));
      }
      LEG_SPECS.forEach(({ num, hipZ, kneeZ }) => {
        [-1, 1].forEach((side) => {
          const tag = side < 0 ? 'L' : 'R';
          tracks.push(
            makeQuatTrack(`WalkLeg_${num}_${tag}`, T, [[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
            makeQuatTrack(`WalkHip_${num}_${tag}`, T, [[-side * 1.24, 0, hipZ], [-side * 1.24, 0, hipZ], [-side * 1.24, 0, hipZ]]),
            makeQuatTrack(`WalkKnee_${num}_${tag}`, T, [[side * 0.85, 0, kneeZ + 0.14], [side * 0.85, 0, kneeZ + 0.14], [side * 0.85, 0, kneeZ + 0.14]]),
            makeQuatTrack(`WalkDactyl_${num}_${tag}`, T, [[0, 0, 0.88], [0, 0, 0.88], [0, 0, 0.88]])
          );
        });
      });
      clips.Hide_Tuck = new THREE.AnimationClip('Hide_Tuck', 2.0, tracks);
    }

    res.animClips = clips;
    return clips;
  }

  // =========================================================================
  // 第七部分：建立網球蝦骨架實體（綁定 THREE.AnimationMixer 與 MorphTarget 濾食扇）
  // =========================================================================
  function bindIndivColorHook(mesh, variant) {
    mesh.onBeforeRender = (_renderer, _scene, _camera, _geo, mat) => {
      const u = mat && mat.userData && mat.userData.u;
      if (!u) return;
      u.uTintBase.value.set(variant.base[0], variant.base[1], variant.base[2]);
      u.uTintStripe.value.set(variant.stripe[0], variant.stripe[1], variant.stripe[2]);
      u.uTintGrain.value.set(variant.grain[0], variant.grain[1], variant.grain[2]);
    };
  }

  E.createTennisShrimpMesh = function createTennisShrimpMesh(shrimp) {
    const isFemale = shrimp.gender === 'F';
    const M = getSharedMaterials();
    const B = getBodyGeos(isFemale, 0);
    const variant = COLOR_VARIANTS[(Math.abs(shrimp.id | 0)) % COLOR_VARIANTS.length];

    const root = new THREE.Group();
    root.name = 'TennisShrimp_Entity';

    const bodyGroup = new THREE.Group();
    bodyGroup.name = 'Root';
    root.add(bodyGroup);

    const contactShadow = new THREE.Mesh(this.shadowDiscGeo, this.shadowDiscMat);
    contactShadow.name = 'ContactShadow';
    root.add(contactShadow);

    const carapaceBone = new THREE.Group();
    carapaceBone.name = 'Body_Carapace';
    bodyGroup.add(carapaceBone);

    const lodSwaps = [];

    const caraMesh = new THREE.Mesh(B.cara, M.shell);
    bindIndivColorHook(caraMesh, variant);
    carapaceBone.add(caraMesh);
    lodSwaps.push({ mesh: caraMesh, kind: 'cara' });

    const rostrumMesh = new THREE.Mesh(B.rostrum, M.shell);
    bindIndivColorHook(rostrumMesh, variant);
    carapaceBone.add(rostrumMesh);
    lodSwaps.push({ mesh: rostrumMesh, kind: 'rostrum' });

    let saddleMesh = null;
    if (isFemale) {
      if (!res.saddleGeo) res.saddleGeo = shared(new THREE.SphereGeometry(1, 14, 9));
      saddleMesh = new THREE.Mesh(res.saddleGeo, this.getOvarianSaddleMaterial('tennis', 0.28));
      saddleMesh.position.set(4.2, 2.72, 0);
      saddleMesh.scale.set(2.8, 0.56, 1.46);
      saddleMesh.visible = false;
      carapaceBone.add(saddleMesh);
    }

    const segPivots = [];
    let parentBone = carapaceBone;
    let prevX = 0;
    SOMITES.forEach(([xa], i) => {
      const jx = i === 0 ? 1.6 : xa + 0.2;
      const pv = new THREE.Group();
      pv.name = `Abdomen_${i + 1}`;
      pv.position.set(jx - prevX, i === 0 ? 0.1 : 0, 0);
      parentBone.add(pv);

      const m = new THREE.Mesh(B.somites[i], M.shell);
      m.position.set(-jx, -0.1, 0);
      bindIndivColorHook(m, variant);
      pv.add(m);
      lodSwaps.push({ mesh: m, kind: 'somite', index: i });

      pv.userData.jx = jx;
      segPivots.push(pv);
      parentBone = pv;
      prevX = jx;
    });
    const abdomenPivot = segPivots[0];
    const toSeg = (i, x, y, z) => new THREE.Vector3(x - segPivots[i].userData.jx, y - 0.1, z);

    const tailPivot = new THREE.Group();
    tailPivot.name = 'TailFan_Center';
    tailPivot.position.copy(toSeg(5, -15.8, -0.20, 0));
    segPivots[5].add(tailPivot);

    const telsonMesh = new THREE.Mesh(B.telson, M.shell);
    telsonMesh.position.set(15.8, 0.20, 0);
    bindIndivColorHook(telsonMesh, variant);
    tailPivot.add(telsonMesh);
    lodSwaps.push({ mesh: telsonMesh, kind: 'telson' });

    const tailLeftBone = new THREE.Group();
    tailLeftBone.name = 'TailFan_L';
    const tailRightBone = new THREE.Group();
    tailRightBone.name = 'TailFan_R';
    tailPivot.add(tailLeftBone, tailRightBone);

    const uroGeos0 = getUropodGeos(0);
    const uropods = [];
    [[-1, -0.26, 0], [1, 0.26, 0], [-1, -0.50, 1], [1, 0.50, 1]].forEach(([side, yaw, gIdx]) => {
      const blade = new THREE.Mesh(uroGeos0[gIdx], M.alphaAppendage);
      blade.position.set(0.12, gIdx ? -0.06 : 0.04, side * 0.34);
      blade.rotation.y = yaw;
      blade.rotation.z = -0.06;
      (side < 0 ? tailLeftBone : tailRightBone).add(blade);
      uropods.push({ mesh: blade, baseYaw: yaw, gIdx });
      lodSwaps.push({ mesh: blade, kind: 'uropod', index: gIdx });
    });

    const eyeG0 = getEyeGeos(0);
    const eyeMat = this.getCompoundEyeMaterial();
    [-1, 1].forEach((side) => {
      const stalk = new THREE.Mesh(eyeG0.stalk, M.shell);
      stalk.position.set(14.95, 2.00, side * 0.82);
      stalk.rotation.y = -side * 0.42;
      bindIndivColorHook(stalk, variant);
      carapaceBone.add(stalk);

      const eye = new THREE.Mesh(eyeG0.eye, eyeMat);
      eye.position.set(15.46, 2.12, side * 1.34);
      carapaceBone.add(eye);

      const core = new THREE.Mesh(eyeG0.core, M.eyeCore);
      core.position.set(15.52, 2.12, side * 1.44);
      carapaceBone.add(core);

      const gl = new THREE.Mesh(eyeG0.glint, M.glint);
      gl.position.set(15.74, 2.36, side * 1.60);
      carapaceBone.add(gl);

      lodSwaps.push(
        { mesh: stalk, kind: 'eyeStalk' },
        { mesh: eye,   kind: 'eyeBall' },
        { mesh: core,  kind: 'eyeCore' },
        { mesh: gl,    kind: 'eyeGlint' }
      );
    });

    const antPivot = new THREE.Group();
    antPivot.name = 'Antenna_Root';
    const antBoneL = new THREE.Group(); antBoneL.name = 'Antenna_L';
    const antBoneR = new THREE.Group(); antBoneR.name = 'Antenna_R';
    antPivot.add(antBoneL, antBoneR);
    carapaceBone.add(antPivot);

    const antMat = createAntennaMaterial();
    antMat.userData.u.uPhase.value = shrimp.id * 1.37;
    const antGeos0 = getAntennaGeos(0);
    antGeos0.forEach((g, idx) => {
      const m = new THREE.Mesh(g, antMat);
      m.frustumCulled = false;
      (idx < 3 ? antBoneL : antBoneR).add(m);
      lodSwaps.push({ mesh: m, kind: 'antenna', index: idx });
    });

    const legGeos0 = getWalkingLegGeos(isFemale, 0);
    const legs = [];
    const LEG_DEF = [
      [7.4,  0.34, -0.24, 3],
      [5.2,  0.05,  0.00, 4],
      [3.0, -0.28,  0.20, 5]
    ];
    const maleSpines = [];
    LEG_DEF.forEach(([lx, hipZ, kneeZ, legNum], i) => {
      const G = legGeos0[i];
      [-1, 1].forEach((side) => {
        const sideTag = side < 0 ? 'L' : 'R';
        const pivot = new THREE.Group();
        pivot.name = `WalkLeg_${legNum}_${sideTag}`;
        pivot.position.set(lx, -1.05, side * 1.46);

        const coxa = new THREE.Mesh(res.jointBead[0], M.shell);
        coxa.scale.setScalar(G.r0 * 1.18);
        bindIndivColorHook(coxa, variant);
        pivot.add(coxa);

        const hip = new THREE.Group();
        hip.name = `WalkHip_${legNum}_${sideTag}`;
        hip.rotation.set(-side * 1.0, 0, hipZ);
        const thighMesh = new THREE.Mesh(G.thigh, M.shell);
        bindIndivColorHook(thighMesh, variant);
        hip.add(thighMesh);

        if (i === 0 && !isFemale) {
          for (let k = 1; k <= 4; k++) {
            const sp = new THREE.Mesh(res.spineGeo, M.shell);
            sp.position.set(-0.22, (-G.lt * k) / 4.6, 0);
            sp.rotation.z = 2.18;
            bindIndivColorHook(sp, variant);
            hip.add(sp);
            maleSpines.push(sp);
          }
        }

        const kb = new THREE.Mesh(res.jointBead[0], M.shell);
        kb.scale.setScalar(G.r0 * 0.92);
        kb.position.y = -G.lt;
        bindIndivColorHook(kb, variant);
        hip.add(kb);

        const knee = new THREE.Group();
        knee.name = `WalkKnee_${legNum}_${sideTag}`;
        knee.position.y = -G.lt;
        knee.rotation.set(side * 0.85, 0, kneeZ);
        const shinMesh = new THREE.Mesh(G.shin, M.shell);
        bindIndivColorHook(shinMesh, variant);
        knee.add(shinMesh);

        const dactyl = new THREE.Group();
        dactyl.name = `WalkDactyl_${legNum}_${sideTag}`;
        dactyl.position.y = -G.ls;
        dactyl.rotation.z = 0.35;
        const clawMesh = new THREE.Mesh(G.claw, M.shell);
        bindIndivColorHook(clawMesh, variant);
        dactyl.add(clawMesh);

        knee.add(dactyl);
        hip.add(knee);
        pivot.add(hip);
        carapaceBone.add(pivot);

        legs.push({ pivot, hip, knee, dactyl, idx: i, side });
        lodSwaps.push(
          { mesh: thighMesh, kind: 'legThigh', index: i },
          { mesh: shinMesh,  kind: 'legShin',  index: i },
          { mesh: clawMesh,  kind: 'legClaw',  index: i },
          { mesh: coxa,      kind: 'bead' },
          { mesh: kb,        kind: 'bead' }
        );
      });
    });

    // 第 1、2 對特化傘狀濾食肢（4 支獨立濾食臂 × 5 片微弧放射羽扇卡片 + MorphTarget + alphaToCoverage）
    const armG0 = getFilterArmGeos(0);
    const filterArms = [];
    const FAN_CARD_COUNT = 5;
    [[11.8, -0.88, 1.08], [10.3, -1.06, 1.42]].forEach(([ax, ay, az], pair) => {
      const A = armG0[pair];
      [-1, 1].forEach((side) => {
        const sideTag = side < 0 ? 'L' : 'R';
        const shoulder = new THREE.Group();
        shoulder.name = `FilterArm_${pair + 1}_${sideTag}`;
        shoulder.rotation.order = 'YZX';
        shoulder.position.set(ax, ay, side * az);

        const upMesh = new THREE.Mesh(A.up, M.shell);
        bindIndivColorHook(upMesh, variant);
        shoulder.add(upMesh);

        const eb = new THREE.Mesh(res.jointBead[0], M.shell);
        eb.scale.setScalar(0.21);
        eb.position.set(A.ul, 0, 0);
        bindIndivColorHook(eb, variant);
        shoulder.add(eb);

        const elbow = new THREE.Group();
        elbow.name = `FilterForearm_${pair + 1}_${sideTag}`;
        elbow.rotation.order = 'YZX';
        elbow.position.set(A.ul, 0, 0);
        const loMesh = new THREE.Mesh(A.lo, M.shell);
        bindIndivColorHook(loMesh, variant);
        elbow.add(loMesh);

        const wrist = new THREE.Group();
        wrist.name = `FilterFanBone_${pair + 1}_${sideTag}`;
        wrist.position.set(A.ll, 0, 0);
        // 將羽扇局部 +Z 凹杯朝向轉至前臂 +X 迎流方向，局部 X 橫跨左右張開成 3D 小傘
        wrist.rotation.y = Math.PI / 2;

        const fanCards = [];
        for (let cIdx = 0; cIdx < FAN_CARD_COUNT; cIdx++) {
          const petalGeo = getSingleFanPetalGeo(0, cIdx, FAN_CARD_COUNT, pair);
          const fcMesh = new THREE.Mesh(petalGeo, M.fanMorphMat);
          fcMesh.updateMorphTargets();
          fcMesh.morphTargetInfluences[0] = 0.85;
          fcMesh.morphTargetInfluences[1] = 0.0;
          fcMesh.frustumCulled = false;
          const baseRotY = (cIdx - (FAN_CARD_COUNT - 1) * 0.5) * 0.52;
          fcMesh.rotation.y = baseRotY;
          wrist.add(fcMesh);
          fanCards.push({ mesh: fcMesh, baseRotY });
          lodSwaps.push({ mesh: fcMesh, kind: 'fanPetal', index: pair, cardIdx: cIdx });
        }

        elbow.add(wrist);
        shoulder.add(elbow);
        carapaceBone.add(shoulder);

        // 對角交錯輪流槽位（L1 -> R2 -> R1 -> L2），呈現真實網球蝦單支交替收扇入口節奏
        const slot = (pair === 0 && side < 0) ? 0
          : ((pair === 1 && side > 0) ? 1
          : ((pair === 0 && side > 0) ? 2 : 3));

        filterArms.push({
          shoulder,
          elbow,
          wrist,
          fanCards,
          pair,
          side,
          slot,
          openYaw: -side * (pair === 0 ? 0.44 : 0.62),
          openPitch: pair === 0 ? -0.20 : -0.34,
          elbowOpen: pair === 0 ? 0.28 : 0.38
        });

        lodSwaps.push(
          { mesh: upMesh, kind: 'armUp', index: pair },
          { mesh: loMesh, kind: 'armLo', index: pair },
          { mesh: eb,     kind: 'bead' }
        );
      });
    });
    // 初始化為 4 支濾食扇穩定迎流張開姿態（t = 0.90 避開單支收扇視窗）
    updateFilterFeedingFans(filterArms, 0.90, 0.85, 1.0);

    const pleoCardG = getPleopodCardGeo();
    const pleopods = [];
    const pleopodGroupMeshes = [];
    for (let i = 0; i < 3; i++) {
      const somIdx = i + 1;
      const [xa, xb] = SOMITES[somIdx];
      const xm = (xa + xb) * 0.5;
      const row = resample(ABDOMEN, [xm])[0];
      [-1, 1].forEach((side) => {
        const pv = new THREE.Group();
        pv.name = `Pleopod_${i + 1}_${side < 0 ? 'L' : 'R'}`;
        pv.position.copy(toSeg(somIdx, xm, row[1] - row[4] + 0.75, side * 0.72));
        pv.scale.setScalar(0.96 - i * 0.08);
        const card = new THREE.Mesh(pleoCardG, M.alphaAppendage);
        card.rotation.y = side * 0.28;
        card.rotation.x = side * 0.16;
        pv.add(card);
        segPivots[somIdx].add(pv);
        pleopods.push({ pivot: pv, idx: i, side });
        pleopodGroupMeshes.push(pv);
      });
    }

    let eggMesh = null;
    if (isFemale) {
      eggMesh = new THREE.Mesh(this.getEggClutchGeometry(), this.getEggMaterial('tennis'));
      eggMesh.position.copy(toSeg(1, -4.2, -1.55, 0));
      eggMesh.scale.set(1.02, 0.88, 0.86);
      eggMesh.visible = false;
      segPivots[1].add(eggMesh);
    }

    // -----------------------------------------------------------------------
    // 初始化真實 THREE.AnimationMixer 與 6 大核心動畫 Action（支援 crossFadeTo 平滑過渡！）
    // -----------------------------------------------------------------------
    const mixer = new THREE.AnimationMixer(root);
    const sharedClips = getSharedAnimationClips();
    const actions = {};
    Object.keys(sharedClips).forEach((clipName) => {
      const act = mixer.clipAction(sharedClips[clipName]);
      if (clipName === 'Swim_TailFlip') {
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = true;
      } else {
        act.setLoop(THREE.LoopRepeat, Infinity);
      }
      actions[clipName] = act;
    });

    const initialClip = 'Filter_Feed_Loop';
    actions[initialClip].play();
    // 錯開每隻網球蝦的起始動畫時間相位，使群聚濾食呈現自然異步收放節奏
    mixer.setTime(((Math.abs(shrimp.id | 0) * 0.83) % 3.6));

    root.userData = {
      saddleMesh,
      eggMesh,
      bodyGroup,
      carapaceBone,
      contactShadow,
      abdomenPivot,
      tailPivot,
      uropods,
      antPivot,
      chelipeds: [],
      legs,
      pleopods,
      isTennis: true,
      tennisRig: {
        isFemale,
        variant,
        mixer,
        actions,
        activeClip: initialClip,
        antMat,
        filterArms,
        fans: filterArms,
        fanPhaseOffset: (Math.abs(shrimp.id | 0) * 1.17) % 5.2,
        segPivots,
        lodSwaps,
        pleopodGroupMeshes,
        maleSpines,
        currentLod: 0,
        flowStrength: 1.0,
        instancedHidden: false
      }
    };
    return root;
  };

  // =========================================================================
  // 第八部分：視距 LOD 切換、THREE.AnimationMixer.crossFadeTo 與水流連動 MorphTarget
  // =========================================================================
  function applyTennisLod(rig, nextLod) {
    if (rig.currentLod === nextLod) return;
    rig.currentLod = nextLod;

    const B = getBodyGeos(rig.isFemale, nextLod);
    const antG = getAntennaGeos(nextLod);
    const legG = getWalkingLegGeos(rig.isFemale, nextLod);
    const armG = getFilterArmGeos(nextLod);
    const uroG = getUropodGeos(nextLod);
    const eyeG = getEyeGeos(nextLod);
    const beadG = res.jointBead[nextLod];

    for (let i = 0; i < rig.lodSwaps.length; i++) {
      const it = rig.lodSwaps[i];
      switch (it.kind) {
        case 'cara':     it.mesh.geometry = B.cara; break;
        case 'rostrum':  it.mesh.geometry = B.rostrum; break;
        case 'telson':   it.mesh.geometry = B.telson; break;
        case 'somite':   it.mesh.geometry = B.somites[it.index]; break;
        case 'antenna':  it.mesh.geometry = antG[it.index]; break;
        case 'legThigh': it.mesh.geometry = legG[it.index].thigh; break;
        case 'legShin':  it.mesh.geometry = legG[it.index].shin; break;
        case 'legClaw':  it.mesh.geometry = legG[it.index].claw; break;
        case 'armUp':    it.mesh.geometry = armG[it.index].up; break;
        case 'armLo':    it.mesh.geometry = armG[it.index].lo; break;
        case 'fanPetal': {
          const keepCard = nextLod < 2 || (it.cardIdx % 2 === 0);
          it.mesh.visible = keepCard;
          if (keepCard) {
            const prev0 = it.mesh.morphTargetInfluences ? it.mesh.morphTargetInfluences[0] : 0.85;
            const prev1 = it.mesh.morphTargetInfluences ? it.mesh.morphTargetInfluences[1] : 0;
            const countForLod = nextLod === 2 ? 3 : 5;
            const idxForLod = nextLod === 2 ? (it.cardIdx >> 1) : it.cardIdx;
            it.mesh.geometry = getSingleFanPetalGeo(nextLod, idxForLod, countForLod, it.index);
            it.mesh.updateMorphTargets();
            it.mesh.morphTargetInfluences[0] = prev0;
            it.mesh.morphTargetInfluences[1] = prev1;
          }
          break;
        }
        case 'uropod':   it.mesh.geometry = uroG[it.index]; break;
        case 'eyeStalk': it.mesh.geometry = eyeG.stalk; break;
        case 'eyeBall':  it.mesh.geometry = eyeG.eye; break;
        case 'eyeCore':  it.mesh.geometry = eyeG.core; it.mesh.visible = nextLod < 2; break;
        case 'eyeGlint': it.mesh.visible = nextLod < 2; break;
        case 'bead':     it.mesh.geometry = beadG; it.mesh.visible = nextLod < 2; break;
        default: break;
      }
    }

    const showDetail = nextLod < 2;
    for (let i = 0; i < rig.pleopodGroupMeshes.length; i++) rig.pleopodGroupMeshes[i].visible = showDetail;
    for (let i = 0; i < rig.maleSpines.length; i++) rig.maleSpines[i].visible = showDetail;
  }

  // 計算蝦隻所在 3D 位置之百合管局部水流強度（0.0 靜水 .. 1.15 強流核心）
  function computeLocalFlowStrength(s) {
    if (state.flowOn === false) return 0.0;
    const lp = state.lilyPipe || { x: (state.tankRight || 900) * 0.9, y: 120, z: -90 };
    const tw = Math.max(200, (state.tankRight || 900) - (state.tankLeft || 100));
    const dxNorm = Math.max(0, (lp.x - s.x) / tw); // 百合管向 -X 出水，中上游水流最強
    const dyJet = Math.abs((s.y || 240) - (lp.y + 95));
    const dzJet = Math.abs((s.zDepth || 0) - (lp.z || -90));
    const streamCore = Math.exp(-(dyJet * dyJet) / 52000 - (dzJet * dzJet) / 46000);
    const pulse = 0.92 + 0.08 * Math.sin(state.time * 1.35 + s.id * 0.7);
    return Math.max(0.35, Math.min(1.15, (0.52 + 0.48 * streamCore * (1.05 - dxNorm * 0.35)) * pulse));
  }

  function selectTennisAnimClip(s, flowStrength) {
    if (s.behavior === 'dash') return 'Swim_TailFlip';
    if (s.behavior === 'swim' || Boolean(s.isMidWaterApproach)) return 'Swim_TailFlip';
    if (s.behavior === 'caveHangout' && s.cavePart === 'inside') return 'Hide_Tuck';
    const movingOnWood = s.behavior === 'woodClimb' && Math.abs((s.woodTargetT ?? 0.5) - (s.woodT ?? 0.5)) > 0.035;
    if (s.behavior === 'walk' || s.behavior === 'seek' || movingOnWood) return 'Walk_Crawl';
    if (s.behavior === 'pelletGraze') return 'Scavenge_Substrate';
    if (flowStrength <= 0.05) {
      return (s.hunger ?? 80) < 76 ? 'Scavenge_Substrate' : 'Idle_Cling';
    }
    const restWindow = Math.sin(state.time * 0.22 + s.id * 2.1) > 0.88;
    return restWindow ? 'Idle_Cling' : 'Filter_Feed_Loop';
  }

  // 透過 THREE.AnimationAction.crossFadeTo 平滑切換骨架動作（零跳幀！）
  function crossFadeTennisClip(rig, nextClip, timeScale = 1.0) {
    const nextAction = rig.actions[nextClip];
    if (!nextAction) return;

    if (rig.activeClip === nextClip) {
      nextAction.setEffectiveTimeScale(timeScale);
      return;
    }

    const prevAction = rig.actions[rig.activeClip];
    const fadeSec = (ANIM_CLIPS[nextClip] && ANIM_CLIPS[nextClip].fade) || 0.30;
    rig.activeClip = nextClip;

    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveTimeScale(timeScale);
    nextAction.setEffectiveWeight(1.0);
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSec, false);
    }
    nextAction.play();
  }

  // Three.js 網球蝦（Atyopsis moluccensis）程式化身型＋多圖層調色與交替濾食動畫模組
  function updateFilterFeedingFans(filterArms, time, flowStrength, fanSpread) {
    // 4 支濾食扇平時穩定迎流張開，每隔數秒「單支輪流」收合→內折送入口器刮食→迅速展開
    const slotPeriod = 1.65 - flowStrength * 0.55; // 水流越強交替越快
    const totalCycle = slotPeriod * 4;
    filterArms.forEach((fa) => {
      const localT = ((time + fa.slot * slotPeriod) % totalCycle);
      const activeDur = 0.68; // 單支收扇入口動作時長（秒）
      let tuck = 0, closeAmt = 0;
      if (localT < activeDur) {
        const p = localT / activeDur;
        // 0..0.28 收扇、0.28..0.68 送入口器刮食、0.68..1.0 展開回位
        closeAmt = p < 0.25 ? p / 0.25 : (p < 0.72 ? 1.0 : (1.0 - p) / 0.28);
        tuck = Math.sin(p * Math.PI);
      }
      const vibe = Math.sin(time * (9 + flowStrength * 12) + fa.slot) * 0.018 * flowStrength;
      fa.shoulder.rotation.y = fa.openYaw * (1 - tuck * 0.85) + vibe;
      fa.shoulder.rotation.z = fa.openPitch - tuck * 0.22;
      fa.elbow.rotation.y = fa.side * (0.34 * (1 - tuck) + tuck * 1.15); // 外展弧線並朝口器中線內折
      fa.elbow.rotation.z = fa.elbowOpen + tuck * 0.42;
      const spread = Math.max(0.14, fanSpread * (1 - closeAmt * 0.82));
      fa.fanCards.forEach((fc) => {
        fc.mesh.scale.set(0.24 + spread * 0.76, 0.82 + spread * 0.18, 1.0);
        fc.mesh.rotation.y = fc.baseRotY * (0.18 + spread * 0.82);
      });
    });
  }

  App.updateFilterFeedingFans = updateFilterFeedingFans;
  E.updateFilterFeedingFans = updateFilterFeedingFans;

  const _q = { inv: null, v: null };
  const easeK = (dt, k) => 1 - Math.exp(-dt * k);

  E.animateTennisRig = function animateTennisRig(mesh, s, dt) {
    const ud = mesh.userData;
    const rig = ud.tennisRig;
    if (rig.instancedHidden) return; // 由 InstancedMesh 群聚批次接手渲染時跳過單體骨骼計算

    const t = state.time;
    const flowStrength = computeLocalFlowStrength(s);
    rig.flowStrength = flowStrength;

    // 1. 視距動態 LOD 切換（含 ±28 遲滯）
    if (this.camera) {
      const dist = this.camera.position.distanceTo(mesh.position);
      const hyst = 28;
      let targetLod = rig.currentLod;
      if (rig.currentLod === 0) {
        if (dist > 680 + hyst) targetLod = 2;
        else if (dist > 340 + hyst) targetLod = 1;
      } else if (rig.currentLod === 1) {
        if (dist < 340 - hyst) targetLod = 0;
        else if (dist > 680 + hyst) targetLod = 2;
      } else {
        if (dist < 340 - hyst) targetLod = 0;
        else if (dist < 680 - hyst) targetLod = 1;
      }
      if (targetLod !== rig.currentLod) applyTennisLod(rig, targetLod);
    }

    // 2. AnimationMixer 狀態切換與時間步進（軀幹、步足、腹節與尾扇）
    const targetClip = selectTennisAnimClip(s, flowStrength);
    s.tennisAnimClip = targetClip;
    const clipRate = targetClip === 'Filter_Feed_Loop'
      ? (0.88 + Math.min(1.0, flowStrength) * 0.24)
      : (targetClip === 'Walk_Crawl' ? 1.05 : 1.0);
    crossFadeTennisClip(rig, targetClip, clipRate);
    rig.mixer.update(dt);

    // 3. 4 支濾食扇交替濾食運動學與水流展開幅度連動（updateFilterFeedingFans）
    //    - Filter_Feed_Loop：4 支濾食扇平時迎流張開，每隔數秒單支輪流收合→朝口器中線內折刮食→迅速展開
    //    - Scavenge_Substrate：弱流底床掃食時收斂張幅並下傾刷掃底砂有機碎屑送入口器
    //    - 爬行／警戒／彈射倒游：平滑過渡至半收或緊貼胸腹流線姿態
    const flowNorm = Math.max(0.0, Math.min(1.0, flowStrength));
    const fanSpread = Math.max(0.36, Math.min(1.0, 0.38 + flowNorm * 0.62));
    const fanTime = Math.max(0, t + rig.fanPhaseOffset);

    if (targetClip === 'Filter_Feed_Loop') {
      updateFilterFeedingFans(rig.filterArms, fanTime, flowNorm, fanSpread);
    } else if (targetClip === 'Scavenge_Substrate') {
      updateFilterFeedingFans(rig.filterArms, fanTime, 0.42, 0.46);
      for (let i = 0; i < rig.filterArms.length; i++) {
        const fa = rig.filterArms[i];
        fa.shoulder.rotation.z -= 0.24 + Math.sin(fanTime * 3.4 + fa.slot) * 0.08;
      }
    } else {
      const kPose = easeK(dt, 9.5);
      const isTucked = targetClip === 'Swim_TailFlip' || targetClip === 'Hide_Tuck';
      const targetSpread = isTucked ? 0.14 : (targetClip === 'Walk_Crawl' ? 0.34 : (0.48 + flowNorm * 0.22));
      const tuckPose = isTucked ? 0.92 : (targetClip === 'Walk_Crawl' ? 0.38 : 0.12);

      for (let i = 0; i < rig.filterArms.length; i++) {
        const fa = rig.filterArms[i];
        const ty = fa.openYaw * (1 - tuckPose * 0.85);
        const tz = fa.openPitch - tuckPose * (isTucked ? 0.32 : 0.14);
        const ey = fa.side * (0.34 * (1 - tuckPose) + tuckPose * 0.96);
        const ez = fa.elbowOpen + tuckPose * (isTucked ? -0.18 : 0.16);

        fa.shoulder.rotation.y += (ty - fa.shoulder.rotation.y) * kPose;
        fa.shoulder.rotation.z += (tz - fa.shoulder.rotation.z) * kPose;
        fa.elbow.rotation.y += (ey - fa.elbow.rotation.y) * kPose;
        fa.elbow.rotation.z += (ez - fa.elbow.rotation.z) * kPose;

        const sx = 0.24 + targetSpread * 0.76;
        const sy = 0.82 + targetSpread * 0.18;
        for (let c = 0; c < fa.fanCards.length; c++) {
          const fc = fa.fanCards[c];
          fc.mesh.scale.x += (sx - fc.mesh.scale.x) * kPose;
          fc.mesh.scale.y += (sy - fc.mesh.scale.y) * kPose;
          fc.mesh.scale.z = 1.0;
          const ry = fc.baseRotY * (0.18 + targetSpread * 0.82);
          fc.mesh.rotation.y += (ry - fc.mesh.rotation.y) * kPose;
        }
      }
    }

    // 同步驅動可見羽扇卡片之細微水流 MorphTarget 弧度與剛毛末梢微顫
    for (let i = 0; i < rig.filterArms.length; i++) {
      const fa = rig.filterArms[i];
      const flutter = flowNorm * Math.sin(t * 7.2 + fa.slot * 1.7) * 0.45;
      for (let c = 0; c < fa.fanCards.length; c++) {
        const fcMesh = fa.fanCards[c].mesh;
        if (!fcMesh.visible || !fcMesh.morphTargetInfluences) continue;
        const openRatio = Math.max(0, Math.min(1, (fcMesh.scale.x - 0.24) / 0.76));
        fcMesh.morphTargetInfluences[0] = openRatio * (0.55 + flowNorm * 0.45);
        fcMesh.morphTargetInfluences[1] = openRatio * flutter;
      }
    }

    // 4. 觸鬚 GPU 水流向量同步與游泳足推進波浪
    const isSwimming = s.behavior === 'swim' || s.behavior === 'dash' || Boolean(s.isMidWaterApproach);
    if (!_q.inv) { _q.inv = new THREE.Quaternion(); _q.v = new THREE.Vector3(); }
    _q.inv.copy(mesh.quaternion).invert();
    _q.v.set(-1, 0, 0).applyQuaternion(_q.inv).multiplyScalar(0.65 + flowStrength * 2.85);
    _q.v.x -= s.behavior === 'dash' ? 9.2 : (isSwimming ? 4.5 : 0);

    const au = rig.antMat.userData.u;
    au.uTime.value = t;
    au.uFlow.value.lerp(_q.v, easeK(dt, 4.2));
    const targetSway = targetClip === 'Hide_Tuck' ? 0.35 : (0.85 + flowStrength * 1.35);
    au.uSway.value += (targetSway - au.uSway.value) * easeK(dt, 3.5);

    if (rig.currentLod < 2) {
      const fanning = s.eggs > 0 && !isSwimming;
      const pf = s.behavior === 'dash' ? 30 : (isSwimming ? 20 : (fanning ? 9.6 : 5.4));
      const pa = s.behavior === 'dash' ? 0.74 : (isSwimming ? 0.62 : (fanning ? 0.42 : 0.15));
      for (let i = 0; i < ud.pleopods.length; i++) {
        const pl = ud.pleopods[i];
        pl.pivot.rotation.z = (isSwimming ? -0.26 : -0.10) + Math.sin(t * pf + pl.idx * 1.05 + s.id * 1.3) * pa;
      }
    }
  };

  // =========================================================================
  // 第九部分：THREE.InstancedMesh 單一 Draw Call 群聚濾食批次渲染器
  //  - 將整隻網球蝦（軀幹＋步足＋傘狀濾食扇）烘焙為單一合併幾何（aPart 頂點標籤：0=軀幹 / 1=濾食扇）
  //  - 搭配 instanceMatrix（位置＋迎流朝向＋個體體型縮放）與 instanceColor（4 色擬態色盤）
  //  - 支援「全群聚單一 Draw Call 模式」或「5 隻以上遠景自動 Instanced 接手模式」
  // =========================================================================
  const MAX_TENNIS_INSTANCES = 32;
  const _instMat4 = new THREE.Matrix4();
  const _instPos = new THREE.Vector3();
  const _instQuat = new THREE.Quaternion();
  const _instScale = new THREE.Vector3();
  const _instEuler = new THREE.Euler();
  const _instColor = new THREE.Color();

  function buildMergedClusterShrimpGeo() {
    if (res.clusterMergedGeo) return res.clusterMergedGeo;

    // 擷取一隻標準迎流張傘姿態的 LOD2 網球蝦並合併其所有可見網格至單一 BufferGeometry
    const tempShrimp = E.createTennisShrimpMesh({ id: 0, gender: 'M', speciesKey: 'tennis' });
    applyTennisLod(tempShrimp.userData.tennisRig, 2);
    updateFilterFeedingFans(tempShrimp.userData.tennisRig.filterArms, 0.90, 0.85, 1.0);
    tempShrimp.updateMatrixWorld(true);

    const chunks = [];
    let totalV = 0;
    let totalI = 0;

    tempShrimp.traverse((o) => {
      if (!o.visible || !o.isMesh || !o.geometry || o.name === 'ContactShadow') return;
      // 跳過眼球高光微粒，保持單一共用 Atlas 材質
      if (o.material === res.mats.eyeCore || o.material === res.mats.glint) return;

      const g = o.geometry;
      const pos = g.attributes.position;
      const nrm = g.attributes.normal;
      const uv = g.attributes.uv;
      if (!pos || !uv) return;

      const isFan = Boolean(g.morphAttributes && g.morphAttributes.position);
      const openAttr = isFan ? g.morphAttributes.position[0] : null;
      const idxArr = g.index ? g.index.array : null;
      const iCount = idxArr ? idxArr.length : pos.count;

      chunks.push({ mesh: o, pos, openAttr, nrm, uv, idxArr, vCount: pos.count, iCount, partId: isFan ? 1.0 : 0.0 });
      totalV += pos.count;
      totalI += iCount;
    });

    const mPos = new Float32Array(totalV * 3);
    const mNrm = new Float32Array(totalV * 3);
    const mUv = new Float32Array(totalV * 2);
    const mPart = new Float32Array(totalV);
    const mIdx = new Uint16Array(totalI);

    const v3 = new THREE.Vector3();
    const n3 = new THREE.Vector3();
    const normalMat = new THREE.Matrix3();
    let vOff = 0;
    let iOff = 0;

    for (let c = 0; c < chunks.length; c++) {
      const ch = chunks[c];
      const matWorld = ch.mesh.matrixWorld;
      normalMat.getNormalMatrix(matWorld);

      for (let i = 0; i < ch.vCount; i++) {
        // 濾食扇直接取 MorphTarget0（張開成傘）頂點座標烘焙至群聚基礎姿態
        if (ch.openAttr) v3.set(ch.openAttr.getX(i), ch.openAttr.getY(i), ch.openAttr.getZ(i));
        else v3.set(ch.pos.getX(i), ch.pos.getY(i), ch.pos.getZ(i));
        v3.applyMatrix4(matWorld);

        if (ch.nrm) n3.set(ch.nrm.getX(i), ch.nrm.getY(i), ch.nrm.getZ(i)).applyMatrix3(normalMat).normalize();
        else n3.set(0, 1, 0);

        const vo = vOff + i;
        mPos[vo * 3] = v3.x; mPos[vo * 3 + 1] = v3.y; mPos[vo * 3 + 2] = v3.z;
        mNrm[vo * 3] = n3.x; mNrm[vo * 3 + 1] = n3.y; mNrm[vo * 3 + 2] = n3.z;
        mUv[vo * 2] = ch.uv.getX(i); mUv[vo * 2 + 1] = ch.uv.getY(i);
        mPart[vo] = ch.partId;
      }

      if (ch.idxArr) {
        for (let k = 0; k < ch.iCount; k++) mIdx[iOff + k] = vOff + ch.idxArr[k];
      } else {
        for (let k = 0; k < ch.iCount; k++) mIdx[iOff + k] = vOff + k;
      }
      vOff += ch.vCount;
      iOff += ch.iCount;
    }

    // 清理暫存樣板之 AnimationMixer
    E.disposeShrimpMesh(tempShrimp);

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(mNrm, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(mUv, 2));
    merged.setAttribute('aPart', new THREE.BufferAttribute(mPart, 1));
    merged.setIndex(new THREE.BufferAttribute(mIdx, 1));
    res.clusterMergedGeo = shared(merged);
    return merged;
  }

  function ensureClusterInstancedMesh() {
    if (res.clusterInstMesh) return res.clusterInstMesh;
    const M = getSharedMaterials();
    const geo = buildMergedClusterShrimpGeo();
    const webgl2 = isWebGL2Available();

    const u = {
      uTime: { value: 0 },
      uFlowAmp: { value: 1.0 }
    };
    const mat = new THREE.MeshStandardMaterial({
      map: M.atlas.baseTex,
      roughness: 0.42,
      metalness: 0.01,
      alphaTest: webgl2 ? 0.38 : 0.42,
      alphaToCoverage: webgl2,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide
    });
    // GPU 頂點波浪：利用 instanceMatrix[3].x 位置相位，讓群聚中每隻網球蝦的濾食扇呈現錯落的迎流呼吸脈動！
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader =
        'attribute float aPart;\nuniform float uTime;\nuniform float uFlowAmp;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
          if (aPart > 0.5) {
            float instPhase = instanceMatrix[3][0] * 0.045 + instanceMatrix[3][2] * 0.06;
            float pulse = 0.88 + 0.12 * sin(uTime * 2.2 + instPhase) * uFlowAmp;
            transformed.yz *= pulse;
            transformed.x += sin(uTime * 3.4 + instPhase) * 0.16 * uFlowAmp;
          }
          #endif`
        );
    };
    mat.customProgramCacheKey = () => 'tennisClusterInstanced_v1';
    mat.userData.u = u;
    shared(mat);

    const inst = new THREE.InstancedMesh(geo, mat, MAX_TENNIS_INSTANCES);
    inst.name = 'TennisShrimp_InstancedCluster';
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled = false;
    inst.count = 0;
    // 預先初始化 instanceColor 緩衝，支援每實例擬態色盤染色
    for (let i = 0; i < MAX_TENNIS_INSTANCES; i++) {
      inst.setColorAt(i, _instColor.setHex(0xffffff));
    }
    if (inst.instanceColor) inst.instanceColor.setUsage(THREE.DynamicDrawUsage);

    if (E.scene) E.scene.add(inst);
    res.clusterInstMesh = inst;
    return inst;
  }

  // 可手動開關「強制全群聚單一 Draw Call 渲染模式」，或預設在 >=5 隻網球蝦且處於遠景濾食時自動啟用
  E.tennisClusterForceOn = false;
  E.setTennisInstancedClusterMode = function setTennisInstancedClusterMode(forceOn) {
    this.tennisClusterForceOn = Boolean(forceOn);
  };

  E.syncTennisInstancedCluster = function syncTennisInstancedCluster(_dt, alpha = 1) {
    if (!this.scene) return;
    let tennisTotal = 0;
    for (let i = 0; i < state.shrimps.length; i++) {
      if (state.shrimps[i].speciesKey === 'tennis') tennisTotal++;
    }
    if (tennisTotal === 0) {
      if (res.clusterInstMesh && res.clusterInstMesh.count > 0) {
        res.clusterInstMesh.count = 0;
        res.clusterInstMesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }

    const autoClusterEligible = this.tennisClusterForceOn || tennisTotal >= 5;
    if (!autoClusterEligible && (!res.clusterInstMesh || res.clusterInstMesh.count === 0)) return;

    const inst = ensureClusterInstancedMesh();
    const maxShrimpZ = Math.max(70, (state.halfDepth || 220) - 14);
    let idx = 0;

    for (let i = 0; i < state.shrimps.length && idx < MAX_TENNIS_INSTANCES; i++) {
      const s = state.shrimps[i];
      if (s.speciesKey !== 'tennis') continue;
      const mesh = this.meshes.get(s.id);
      if (!mesh || !mesh.userData || !mesh.userData.tennisRig) continue;

      const rig = mesh.userData.tennisRig;
      const dist = this.camera ? this.camera.position.distanceTo(mesh.position) : 0;
      const isCalmFilter = s.behavior === 'graze' || s.behavior === 'woodClimb';
      const useInstanced = this.tennisClusterForceOn || (tennisTotal >= 5 && isCalmFilter && dist > 620);

      if (!useInstanced) {
        if (rig.instancedHidden) {
          rig.instancedHidden = false;
          mesh.visible = true;
        }
        continue;
      }

      // 切換為單一 Draw Call InstancedMesh 接手渲染：隱藏獨立多骨節點並寫入矩陣＋個體擬態色盤
      rig.instancedHidden = true;
      mesh.visible = false;

      const ix = typeof s.prevX === 'number' ? (s.prevX + (s.x - s.prevX) * alpha) : s.x;
      const iy = typeof s.prevY === 'number' ? (s.prevY + (s.y - s.prevY) * alpha) : s.y;
      const iz = typeof s.prevZ === 'number' ? (s.prevZ + (s.zDepth - s.prevZ) * alpha) : s.zDepth;
      const zSpread = Math.max(-maxShrimpZ, Math.min(maxShrimpZ, iz));
      const sc = s.scale * 0.66;

      _instPos.set(ix, -iy + 1.4, zSpread);
      const bodyPitch = (mesh.userData.bodyGroup && mesh.userData.bodyGroup.rotation.x) || 0;
      _instEuler.set(bodyPitch, mesh.rotation.y, mesh.rotation.z, 'XYZ');
      _instQuat.setFromEuler(_instEuler);
      _instScale.set(sc, sc, sc);
      _instMat4.compose(_instPos, _instQuat, _instScale);
      inst.setMatrixAt(idx, _instMat4);

      const pal = COLOR_VARIANTS[(Math.abs(s.id | 0)) % COLOR_VARIANTS.length];
      inst.setColorAt(idx, _instColor.setHex(pal.hex));
      idx++;
    }

    inst.material.userData.u.uTime.value = state.time;
    inst.material.userData.u.uFlowAmp.value = state.flowOn === false ? 0.2 : 1.0;
    const prevCount = inst.count;
    inst.count = idx;
    if (idx > 0 || prevCount > 0) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }
  };

  // =========================================================================
  // 第十部分：完整 dispose() 記憶體釋放清單與效能／規格檢核工具
  // =========================================================================
  E.disposeTennisResources = function disposeTennisResources() {
    // 1. 釋放群聚 InstancedMesh 與合併幾何
    if (res.clusterInstMesh) {
      if (this.scene) this.scene.remove(res.clusterInstMesh);
      if (typeof res.clusterInstMesh.dispose === 'function') res.clusterInstMesh.dispose();
      if (res.clusterInstMesh.material) res.clusterInstMesh.material.dispose();
      res.clusterInstMesh = null;
    }
    if (res.clusterMergedGeo) {
      res.clusterMergedGeo.dispose();
      res.clusterMergedGeo = null;
    }

    // 2. 釋放所有快取之 LOD0–LOD2 幾何體（軀幹、步足、觸鬚、MorphTarget 濾食扇、泳足、眼柄）
    const disposeGeoObj = (obj) => {
      if (!obj) return;
      if (obj.isBufferGeometry) { obj.dispose(); return; }
      if (Array.isArray(obj)) { obj.forEach(disposeGeoObj); return; }
      if (typeof obj === 'object') Object.values(obj).forEach(disposeGeoObj);
    };
    disposeGeoObj(res.body);
    disposeGeoObj(res.antByLod);
    disposeGeoObj(res.fanByLod);
    disposeGeoObj(res.legsByKey);
    disposeGeoObj(res.uroByLod);
    disposeGeoObj(res.eyeByLod);
    disposeGeoObj(res.armByLod);
    disposeGeoObj(res.jointBead);
    disposeGeoObj(res.spineGeo);
    disposeGeoObj(res.pleoCardGeo);
    disposeGeoObj(res.saddleGeo);

    // 3. 釋放共用 PBR 材質與 4 張整合貼圖（BaseColor+A / Normal / ORM / ColorMask）
    if (res.mats) {
      ['shell', 'fanMorphMat', 'alphaAppendage', 'eyeCore', 'glint'].forEach((k) => {
        if (res.mats[k] && res.mats[k].dispose) res.mats[k].dispose();
      });
      res.mats = null;
    }
    if (res.atlasSet) {
      ['baseTex', 'normalTex', 'ormTex', 'maskTex'].forEach((k) => {
        if (res.atlasSet[k] && res.atlasSet[k].dispose) res.atlasSet[k].dispose();
      });
      res.atlasSet = null;
    }

    // 4. 清空快取索引與外部 GLB / Draco / KTX2 解碼器 Worker
    res.body = null;
    res.antByLod = null;
    res.fanByLod = null;
    res.legsByKey = null;
    res.uroByLod = null;
    res.eyeByLod = null;
    res.armByLod = null;
    res.jointBead = null;
    res.spineGeo = null;
    res.pleoCardGeo = null;
    res.saddleGeo = null;
    res.animClips = null;
    TennisAssetLoader.dispose();
  };

  function getPerformanceChecklist() {
    const M = getSharedMaterials();
    const pr = E.renderer ? E.renderer.getPixelRatio() : App.getOptimalPixelRatio();
    const maxPr = isMobileTier() ? 1.5 : 2.0;
    return {
      glbPipeline: {
        initialized: TennisAssetLoader.initialized,
        dracoDecoderUrl: DRACO_DECODER_URL,
        ktx2TranscoderUrl: KTX2_TRANSCODER_URL,
        fileProtocolSafeFallback: IS_FILE_PROTOCOL
      },
      filterFanAndCarapaceTier: {
        deviceTier: M.isMobile ? 'mobile' : 'desktop',
        atlasResolution: `${M.atlas.resolution}x${M.atlas.resolution}`,
        carapaceMaterial: M.shell.type,
        clearcoat: M.shell.clearcoat || 0,
        fanAlphaTest: M.fanMorphMat.alphaTest,
        fanAlphaToCoverage: Boolean(M.fanMorphMat.alphaToCoverage),
        fanDepthWrite: M.fanMorphMat.depthWrite
      },
      animationAndFlowMorph: {
        mixerEnabled: true,
        crossFadeSupported: true,
        morphTargetsOnFan: ['Fan_OpenUmbrella', 'Fan_StreamFlutter'],
        clips: Object.keys(ANIM_CLIPS)
      },
      clusterAndMemoryHygiene: {
        instancedClusterMaxCount: MAX_TENNIS_INSTANCES,
        colorSpaces: {
          baseColor: M.atlas.baseTex.encoding === THREE.sRGBEncoding ? 'sRGB' : 'LinearDisplayAligned',
          normalMap: M.atlas.normalTex.encoding === THREE.LinearEncoding ? 'Linear' : 'Invalid',
          ormMap: M.atlas.ormTex.encoding === THREE.LinearEncoding ? 'Linear' : 'Invalid',
          colorMask: M.atlas.maskTex.encoding === THREE.LinearEncoding ? 'Linear' : 'Invalid'
        },
        pixelRatio: { current: pr, cap: maxPr, withinCap: pr <= maxPr + 1e-4 },
        disposeChecklist: [
          'AnimationMixer.stopAllAction() + uncacheRoot()',
          'BufferGeometry.dispose() (LOD0–LOD2 + MorphTargets + MergedClusterGeo)',
          'Material.dispose() (MeshPhysicalMaterial / MeshStandardMaterial / Shader Hooks)',
          'Texture.dispose() (BaseColor+A / Normal / ORM / ColorMask / Uniform Textures)',
          'InstancedMesh.dispose() + WebGLRenderLists.dispose()',
          'DRACOLoader.dispose() + KTX2Loader.dispose() + PostProcessor RenderTargets'
        ]
      }
    };
  }

  function countObjectTriangles(rootObj, lodLevel) {
    const ud = rootObj.userData;
    if (ud && ud.tennisRig) applyTennisLod(ud.tennisRig, lodLevel);
    let tris = 0;
    rootObj.traverse((o) => {
      if (!o.visible || !o.isMesh || !o.geometry || o.name === 'ContactShadow') return;
      const g = o.geometry;
      if (g.index) tris += g.index.count / 3;
      else if (g.attributes.position) tris += g.attributes.position.count / 3;
    });
    return Math.round(tris);
  }

  function runSpecDiagnostics() {
    const dummyMale = E.createTennisShrimpMesh({ id: 1, gender: 'M', speciesKey: 'tennis' });
    const dummyFem = E.createTennisShrimpMesh({ id: 2, gender: 'F', speciesKey: 'tennis' });

    const trisLOD0 = countObjectTriangles(dummyMale, 0);
    const trisLOD1 = countObjectTriangles(dummyMale, 1);
    const trisLOD2 = countObjectTriangles(dummyMale, 2);

    let geometryValid = true;
    let orphanVertices = 0;
    let morphTargetsValid = false;
    dummyMale.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (o.morphTargetInfluences && o.morphTargetInfluences.length >= 2) morphTargetsValid = true;
      const pos = o.geometry.attributes.position;
      const idx = o.geometry.index;
      if (!pos) return;
      for (let i = 0; i < pos.array.length; i++) {
        if (!Number.isFinite(pos.array[i])) geometryValid = false;
      }
      if (idx) {
        const used = new Uint8Array(pos.count);
        for (let i = 0; i < idx.count; i++) used[idx.array[i]] = 1;
        for (let i = 0; i < pos.count; i++) { if (!used[i]) orphanVertices++; }
      }
    });

    const atlas = buildPbrAtlasSet();
    const ctx = atlas.baseTex.image.getContext('2d');
    const sample = ctx.getImageData(4, Math.round(atlas.resolution * 0.74), 1, 1).data;
    const edgeBleedOk = sample[0] > 180 && sample[1] > 150 && sample[2] > 120;

    // 測試 AnimationMixer crossFadeTo、交替濾食扇更新函式與清理
    const rig = dummyMale.userData.tennisRig;
    updateFilterFeedingFans(rig.filterArms, 0.34, 0.8, 0.95);
    const fanUpdateOk = rig.filterArms.length === 4 &&
      rig.filterArms.every((fa) => Number.isFinite(fa.shoulder.rotation.y) && Number.isFinite(fa.elbow.rotation.y) && fa.fanCards.length === 5);
    crossFadeTennisClip(rig, 'Walk_Crawl', 1.0);
    rig.mixer.update(0.16);
    const mixerOk = rig.activeClip === 'Walk_Crawl' && fanUpdateOk;

    E.disposeShrimpMesh(dummyMale);
    E.disposeShrimpMesh(dummyFem);

    return {
      allPassed:
        geometryValid &&
        orphanVertices === 0 &&
        edgeBleedOk &&
        morphTargetsValid &&
        mixerOk &&
        trisLOD0 >= 3500 && trisLOD0 <= 5500 &&
        trisLOD1 >= 1500 && trisLOD1 <= 2500 &&
        trisLOD2 >= 500  && trisLOD2 <= 900,
      tris: { LOD0: trisLOD0, LOD1: trisLOD1, LOD2: trisLOD2 },
      geometryValid,
      orphanVertices,
      edgeBleedOk,
      morphTargetsValid,
      mixerOk,
      checklist: getPerformanceChecklist()
    };
  }

  App.TennisGeo = {
    buildLoft,
    buildFanCards,
    buildFanArrays,
    buildCrossedRibbonGeo,
    buildMergedClusterShrimpGeo,
    updateFilterFeedingFans,
    resample,
    lin,
    signedVolume,
    CARAPACE,
    ABDOMEN,
    SOMITES,
    LOD_BUDGETS,
    COLOR_VARIANTS,
    ANIM_CLIPS,
    getPerformanceChecklist,
    runSpecDiagnostics
  };
})();
