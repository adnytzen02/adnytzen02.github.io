(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});

  // =========================================================
  // 1. 「亞馬遜黑土山丘 + 蜿蜒化妝白砂河道」雙材質日光焦散 Shader
  // =========================================================
  App.createDualSubstrateMaterial = function createDualSubstrateMaterial(soilTex, sandTex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uSoilMap: { value: soilTex },
        uSandMap: { value: sandTex },
        uTime: { value: 0 },
        uCausticColor: { value: new THREE.Vector3(0.96, 1.0, 0.94) },
        uCausticStrength: { value: 0.36 },
        uLightTint: { value: new THREE.Color(0xffffff) },
        uFogColor: { value: new THREE.Color(0xb8ded9) },
        uFogDensity: { value: 0.00030 },
        uLightDir: { value: new THREE.Vector3(0.42, 0.86, 0.32).normalize() }
      },
      vertexShader: `
        attribute float aSandMix;
        varying vec2 vUv;
        varying float vSandMix;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vFogDepth;
        void main() {
          vUv = uv;
          vSandMix = aSandMix;
          vNormal = normalize(mat3(modelMatrix) * normal);
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vec4 mvPosition = viewMatrix * worldPos;
          vFogDepth = -mvPosition.z;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uSoilMap;
        uniform sampler2D uSandMap;
        uniform float uTime;
        uniform vec3 uCausticColor;
        uniform float uCausticStrength;
        uniform vec3 uLightTint;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uLightDir;

        varying vec2 vUv;
        varying float vSandMix;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vFogDepth;

        vec2 hash2(vec2 p) {
          return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
        }

        float voronoiCaustic(vec2 uv, float t) {
          vec2 n = floor(uv);
          vec2 f = fract(uv);
          float md = 8.0;
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j));
              vec2 o = hash2(n + g);
              o = 0.5 + 0.45 * sin(t + 6.2831 * o);
              vec2 r = g + o - f;
              float d = dot(r, r);
              if (d < md) md = d;
            }
          }
          return pow(clamp(md, 0.0, 1.0), 1.75);
        }

        void main() {
          vec3 soilCol = texture2D(uSoilMap, vUv * vec2(7.5, 5.8)).rgb;
          vec3 sandCol = texture2D(uSandMap, vUv * vec2(9.0, 6.8)).rgb;

          // 黑土與化妝白砂交界處加入細微顆粒雜訊，避免生硬漸層線
          float grain = fract(sin(dot(floor(vWorldPos.xz * 1.4), vec2(12.9898, 78.233))) * 43758.5453);
          float organicMix = smoothstep(0.18, 0.82, vSandMix + (grain - 0.5) * 0.22);

          vec3 baseAlbedo = mix(soilCol, sandCol, organicMix);
          vec3 N = normalize(vNormal);
          float ndl = max(0.36, dot(N, uLightDir));

          // 清透自然光水波折射網狀焦散（在化妝白砂河道上格外晶亮通透）
          vec2 cUv1 = vWorldPos.xz * 0.014 + vec2(uTime * 0.09, uTime * 0.04);
          vec2 cUv2 = vWorldPos.xz * 0.019 - vec2(uTime * 0.07, -uTime * 0.06);
          float c = (voronoiCaustic(cUv1, uTime * 1.25) + voronoiCaustic(cUv2, uTime * 1.0 + 1.9)) * 0.62;
          float caustic = smoothstep(0.22, 0.88, c);

          float sandCausticBoost = mix(0.65, 1.25, organicMix);
          vec3 col = baseAlbedo * uLightTint * ndl;
          col += uCausticColor * caustic * uCausticStrength * sandCausticBoost;

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor * 0.48, 0.0, 0.55));

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
  };

  // =========================================================
  // 2. 動態 3D 真實震盪水波紋 + 四周毛細彎月面折射 Shader (Meniscus & Ripples)
  // =========================================================
  App.createInteractiveWaterMaterial = function createInteractiveWaterMaterial() {
    const ripples = [];
    for (let i = 0; i < 6; i++) {
      ripples.push(new THREE.Vector4(0, 0, -99, 0));
    }

    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFlowStrength: { value: 1.0 },
        uSkyColor: { value: new THREE.Color(0xf6fffd) },
        uTintColor: { value: new THREE.Color(0x9be2da) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
        uRipples: { value: ripples }
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        uniform float uTime;
        uniform float uFlowStrength;
        uniform vec4 uRipples[6];

        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vMeniscus;

        float calcHeight(vec3 wp, vec2 uvCoord) {
          // 百合出水口帶動的自然表面細微橫波
          float h = (sin(wp.x * 0.032 - uTime * 2.8) * 1.55 + cos(wp.z * 0.065 + uTime * 2.1) * 1.05) * uFlowStrength;

          // 最多 6 組互動同心圓真實阻尼水波震盪（投餵飼料／輕敲玻璃觸發）
          for (int i = 0; i < 6; i++) {
            vec4 rp = uRipples[i];
            float age = uTime - rp.z;
            if (age > 0.0 && age < 4.5 && rp.w > 0.001) {
              float dist = length(wp.xz - rp.xy);
              float waveFront = age * 145.0;
              float band = exp(-abs(dist - waveFront) * 0.035);
              float damp = exp(-age * 1.45) * exp(-dist * 0.004);
              h += sin(dist * 0.16 - age * 16.0) * rp.w * 7.5 * band * damp;
            }
          }
          return h;
        }

        void main() {
          vUv = uv;
          vec4 wp4 = modelMatrix * vec4(position, 1.0);

          // 四周緊貼超白玻璃壁的毛細彎月面上揚曲線 (Meniscus)
          float dxEdge = min(uv.x, 1.0 - uv.x);
          float dzEdge = min(uv.y, 1.0 - uv.y);
          float minEdge = min(dxEdge * 2.05, dzEdge);
          float meniscus = pow(1.0 - smoothstep(0.0, 0.065, minEdge), 2.2);
          vMeniscus = meniscus;

          float hCenter = calcHeight(wp4.xyz, uv);
          float eps = 2.5;
          float hRight = calcHeight(wp4.xyz + vec3(eps, 0.0, 0.0), uv);
          float hFront = calcHeight(wp4.xyz + vec3(0.0, 0.0, eps), uv);

          vec3 displaced = position;
          displaced.y += hCenter + meniscus * 4.2;

          vec3 n = normalize(vec3(hCenter - hRight, eps * 1.4, hCenter - hFront));
          vNormal = normalize(mat3(modelMatrix) * n);
          vec4 finalWorld = modelMatrix * vec4(displaced, 1.0);
          vWorldPos = finalWorld.xyz;

          gl_Position = projectionMatrix * viewMatrix * finalWorld;
        }
      `,
      fragmentShader: `
        uniform vec3 uSkyColor;
        uniform vec3 uTintColor;
        uniform vec3 uSunDir;

        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vMeniscus;

        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - abs(dot(N, V)), 2.5);

          // 支援俯瞰水面高光反射與「水底仰望 (Low-Angle)」全反射波光水鏡效果
          vec3 faceN = V.y < 0.0 ? -N : N;
          vec3 H = normalize(uSunDir + V);
          float specTop = pow(max(0.0, dot(faceN, H)), 92.0);
          float underSun = V.y < 0.0 ? pow(max(0.0, dot(-V, normalize(uSunDir * vec3(0.5, -1.0, 0.5) + N * 0.65))), 18.0) * 0.55 : 0.0;
          float spec = specTop + underSun;

          float mirrorBoost = V.y < 0.0 ? 0.16 : 0.0;
          vec3 col = mix(uTintColor, uSkyColor, clamp(fresnel * 0.86 + vMeniscus * 0.7 + mirrorBoost, 0.0, 1.0));
          col += vec3(1.0, 0.99, 0.96) * spec * 0.95;

          // 四周玻璃水線呈現晶亮超白玻璃彎月面折射亮邊
          float alpha = clamp(0.14 + mirrorBoost * 0.5 + fresnel * 0.36 + spec * 0.65 + vMeniscus * 0.58, 0.0, 0.93);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
  };

  // =========================================================
  // 3. 單眼微距攝影後處理管線 (f/2.8 奶油散景 + 自然日光高光柔化)
  // =========================================================
  App.PostProcessor = {
    enabled: false,
    sceneRT: null,
    blurRT1: null,
    blurRT2: null,
    orthoScene: null,
    orthoCam: null,
    quad: null,
    blurHMat: null,
    blurVMat: null,
    compositeMat: null,

    init(renderer, w, h) {
      try {
        const pr = renderer.getPixelRatio();
        const rtW = Math.max(2, Math.floor(w * pr));
        const rtH = Math.max(2, Math.floor(h * pr));
        const halfW = Math.max(2, Math.floor(rtW * 0.5));
        const halfH = Math.max(2, Math.floor(rtH * 0.5));

        const rtOpts = {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat
        };
        // WebGL 2 環境下啟用 WebGLMultisampleRenderTarget，確保開啟 f/2.8 散景後處理時，
        // 網球蝦濾食扇的 alphaToCoverage 與細緻水草邊緣依然享有硬體 MSAA 多重取樣抗鋸齒！
        const isWebGL2 = Boolean(renderer && renderer.capabilities && renderer.capabilities.isWebGL2);
        const isMobile = Boolean(App.isMobileDevice && App.isMobileDevice());
        if (isWebGL2 && typeof THREE.WebGLMultisampleRenderTarget === 'function') {
          this.sceneRT = new THREE.WebGLMultisampleRenderTarget(rtW, rtH, rtOpts);
          this.sceneRT.samples = isMobile ? 2 : 4;
        } else {
          this.sceneRT = new THREE.WebGLRenderTarget(rtW, rtH, rtOpts);
        }
        this.blurRT1 = new THREE.WebGLRenderTarget(halfW, halfH, rtOpts);
        this.blurRT2 = new THREE.WebGLRenderTarget(halfW, halfH, rtOpts);

        this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.orthoScene = new THREE.Scene();

        this.blurHMat = new THREE.ShaderMaterial({
          uniforms: {
            tDiffuse: { value: null },
            uTexelSize: { value: new THREE.Vector2(1 / halfW, 1 / halfH) }
          },
          vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
          fragmentShader: `
            uniform sampler2D tDiffuse;
            uniform vec2 uTexelSize;
            varying vec2 vUv;
            void main() {
              vec2 dx = vec2(uTexelSize.x * 2.2, 0.0);
              vec4 sum = texture2D(tDiffuse, vUv) * 0.227027;
              sum += (texture2D(tDiffuse, vUv + dx) + texture2D(tDiffuse, vUv - dx)) * 0.316216;
              sum += (texture2D(tDiffuse, vUv + dx * 2.8) + texture2D(tDiffuse, vUv - dx * 2.8)) * 0.070270;
              gl_FragColor = sum;
            }
          `,
          depthTest: false,
          depthWrite: false
        });

        this.blurVMat = new THREE.ShaderMaterial({
          uniforms: {
            tDiffuse: { value: null },
            uTexelSize: { value: new THREE.Vector2(1 / halfW, 1 / halfH) }
          },
          vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
          fragmentShader: `
            uniform sampler2D tDiffuse;
            uniform vec2 uTexelSize;
            varying vec2 vUv;
            void main() {
              vec2 dy = vec2(0.0, uTexelSize.y * 2.2);
              vec4 sum = texture2D(tDiffuse, vUv) * 0.227027;
              sum += (texture2D(tDiffuse, vUv + dy) + texture2D(tDiffuse, vUv - dy)) * 0.316216;
              sum += (texture2D(tDiffuse, vUv + dy * 2.8) + texture2D(tDiffuse, vUv - dy * 2.8)) * 0.070270;
              gl_FragColor = sum;
            }
          `,
          depthTest: false,
          depthWrite: false
        });

        this.compositeMat = new THREE.ShaderMaterial({
          uniforms: {
            tSharp: { value: null },
            tBlurred: { value: null },
            uDofStrength: { value: 0.0 },
            uBloomStrength: { value: 0.22 }
          },
          blending: THREE.NoBlending,
          vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
          fragmentShader: `
            uniform sampler2D tSharp;
            uniform sampler2D tBlurred;
            uniform float uDofStrength;
            uniform float uBloomStrength;
            varying vec2 vUv;
            void main() {
              vec4 sharp = texture2D(tSharp, vUv);
              vec4 soft = texture2D(tBlurred, vUv);

              // f/2.8 單眼微距鏡光圈散景遮罩：中心焦平面銳利清晰，外圍平滑化開為奶油散景
              float dist = length((vUv - vec2(0.5)) * vec2(1.12, 1.0));
              float coc = smoothstep(0.22, 0.68, dist) * uDofStrength;
              vec4 mixed = mix(sharp, soft, clamp(coc, 0.0, 0.88));

              // 擷取水面陽光波光與氧氣珠高光做極細膩的自然柔光
              float lum = dot(soft.rgb, vec3(0.2126, 0.7152, 0.0722));
              vec3 highlight = soft.rgb * smoothstep(0.72, 1.05, lum) * uBloomStrength;

              vec3 col = mixed.rgb + highlight;
              gl_FragColor = vec4(col, clamp(mixed.a + dot(highlight, vec3(0.25)), 0.0, 1.0));
            }
          `,
          depthTest: false,
          depthWrite: false
        });

        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMat);
        this.orthoScene.add(this.quad);
        this.enabled = true;
      } catch (_) {
        this.enabled = false;
      }
    },

    resize(renderer, w, h) {
      if (!this.enabled) return;
      const pr = renderer.getPixelRatio();
      const rtW = Math.max(2, Math.floor(w * pr));
      const rtH = Math.max(2, Math.floor(h * pr));
      const halfW = Math.max(2, Math.floor(rtW * 0.5));
      const halfH = Math.max(2, Math.floor(rtH * 0.5));
      this.sceneRT.setSize(rtW, rtH);
      this.blurRT1.setSize(halfW, halfH);
      this.blurRT2.setSize(halfW, halfH);
      this.blurHMat.uniforms.uTexelSize.value.set(1 / halfW, 1 / halfH);
      this.blurVMat.uniforms.uTexelSize.value.set(1 / halfW, 1 / halfH);
    },

    render(renderer, scene, camera, dofLevel, macroZoomAmount) {
      if (!this.enabled || dofLevel <= 0) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return;
      }

      renderer.setRenderTarget(this.sceneRT);
      renderer.clear();
      renderer.render(scene, camera);

      this.blurHMat.uniforms.tDiffuse.value = this.sceneRT.texture;
      this.quad.material = this.blurHMat;
      renderer.setRenderTarget(this.blurRT1);
      renderer.clear();
      renderer.render(this.orthoScene, this.orthoCam);

      this.blurVMat.uniforms.tDiffuse.value = this.blurRT1.texture;
      this.quad.material = this.blurVMat;
      renderer.setRenderTarget(this.blurRT2);
      renderer.clear();
      renderer.render(this.orthoScene, this.orthoCam);

      const baseTiltShift = dofLevel === 2 ? 0.16 : 0.06;
      const macroBoost = (dofLevel === 2 ? 0.78 : 0.42) * macroZoomAmount;
      this.compositeMat.uniforms.tSharp.value = this.sceneRT.texture;
      this.compositeMat.uniforms.tBlurred.value = this.blurRT2.texture;
      this.compositeMat.uniforms.uDofStrength.value = Math.min(0.92, baseTiltShift + macroBoost);
      this.quad.material = this.compositeMat;

      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(this.orthoScene, this.orthoCam);
    },

    dispose() {
      if (!this.enabled) return;
      if (this.sceneRT) this.sceneRT.dispose();
      if (this.blurRT1) this.blurRT1.dispose();
      if (this.blurRT2) this.blurRT2.dispose();
      if (this.quad && this.quad.geometry) this.quad.geometry.dispose();
      if (this.blurHMat) this.blurHMat.dispose();
      if (this.blurVMat) this.blurVMat.dispose();
      if (this.compositeMat) this.compositeMat.dispose();
      this.enabled = false;
    }
  };
})();
