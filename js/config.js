(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});

  App.STORAGE_KEY = 'ada_lush_aquascape_v3_0';
  // 舊版存檔鍵：讀檔時若新鍵無資料，會自動沿用並搬移到新鍵
  App.LEGACY_STORAGE_KEYS = ['ada_lush_aquascape_v3_4_0'];
  App.MAX_SHRIMPS = 32;
  App.MAX_PELLETS = 28;
  App.MAX_DECORATIONS = 22;

  App.LAYOUT_STYLES = ['valley', 'iwagumi', 'blackrock'];
  App.LAYOUT_THEMES = {
    valley: {
      id: 'valley',
      en: 'NATURE AQUARIUM · VALLEY FOREST',
      zh: '深山溪谷 · 侘寂水草裸缸',
      shortName: '深山溪谷',
      nextTip: '切換構圖：② 青龍石山岳',
      toast: '已切換為凹型構圖《深山溪谷》：兩側高聳破水流木、紅綠宮廷林與蜿蜒白砂溪澗',
      resetTitle: '重新翻缸為《深山溪谷》初始構圖？',
      resetDesc: '將恢復「兩側高聳破水流木 + 紅綠宮廷後景林 + 矮珍珠草坡 + 中央蜿蜒白砂溪谷」凹型造景與初始觀賞蝦。'
    },
    iwagumi: {
      id: 'iwagumi',
      en: 'NATURE AQUARIUM · SANZON IWAGUMI',
      zh: '青龍石山岳 · 綠毯草原裸缸',
      shortName: '青龍石山岳',
      nextTip: '切換構圖：③ 黑岩山谷',
      toast: '已切換為凸型／草原構圖《青龍石山岳》：壯闊青龍石群配滿地迷你矮珍珠綠地毯！',
      resetTitle: '重新翻缸為《青龍石山岳》初始構圖？',
      resetDesc: '將移除沉木，恢復「壯闊三尊青龍石山岳 + 全缸迷你矮珍珠綠地毯」草原造景與初始觀賞蝦。'
    },
    blackrock: {
      id: 'blackrock',
      en: 'NATURE AQUARIUM · BLACK ROCK VALLEY',
      zh: '黑岩山谷 · 層岩峽谷水草缸',
      shortName: '黑岩山谷',
      nextTip: '切換構圖：① 深山溪谷',
      toast: '已切換為《黑岩山谷》：左右兩座層理黑岩山夾出中央草谷，後景紅橙有莖草、前景碎石灘',
      resetTitle: '重新翻缸為《黑岩山谷》初始構圖？',
      resetDesc: '將恢復「左右層理黑岩山 + 中央綠草山谷 + 後景紅橙有莖草 + 前景碎石灘」初始構圖與初始觀賞蝦。'
    }
  };

  App.SPECIES = {
    crystal: {
      id: 'crystal',
      name: '紅白水晶蝦',
      tag: 'Caridina · 濃白厚殼表現',
      dotColor: '#d92b2b',
      speed: 33,
      sizeRange: [0.94, 1.08]
    },
    greenJade: {
      id: 'greenJade',
      name: '綠翡翠米蝦',
      tag: 'Neocaridina · 濃翠玉質金背斑',
      dotColor: '#1f8f34',
      speed: 35,
      sizeRange: [0.96, 1.12]
    },
    cherry: {
      id: 'cherry',
      name: '極火玫瑰蝦',
      tag: 'Neocaridina · 濃豔緋紅',
      dotColor: '#e5382e',
      speed: 36,
      sizeRange: [0.94, 1.10]
    },
    blueVelvet: {
      id: 'blueVelvet',
      name: '藍絲絨米蝦',
      tag: 'Neocaridina · 澄澈寶藍',
      dotColor: '#268ce8',
      speed: 36,
      sizeRange: [0.94, 1.10]
    },
    golden: {
      id: 'golden',
      name: '黃金米蝦',
      tag: 'Neocaridina · 金背亮彩',
      dotColor: '#f2be30',
      speed: 35,
      sizeRange: [0.94, 1.10]
    },
    amano: {
      id: 'amano',
      name: '大和藻蝦',
      tag: 'Caridina · 水草缸除藻職人',
      dotColor: '#7ebdb4',
      speed: 44,
      sizeRange: [1.18, 1.36]
    },
    wild: {
      id: 'wild',
      name: '原生黑殼蝦',
      tag: 'Neocaridina · 自然溪流保護色',
      dotColor: '#7d8c68',
      speed: 38,
      sizeRange: [0.90, 1.06]
    },
    tennis: {
      id: 'tennis',
      name: '網球蝦',
      tag: 'Atyopsis spinipes · 附刺擬匙指蝦 · 扇狀濾食螯',
      dotColor: '#8a4a2e',
      speed: 30,
      // 成體約 5–6cm，約為米蝦的 2 倍以上
      sizeRange: [1.85, 2.20]
    }
  };

  App.SPECIES_KEYS = ['crystal', 'greenJade', 'cherry', 'blueVelvet', 'golden', 'amano', 'wild', 'tennis'];

  App.CRYSTAL_GRADES = {
    tiger:    { id: 'tiger',    label: '經典四段紅白' },
    hinomaru: { id: 'hinomaru', label: '日之丸辨天' },
    mosura:   { id: 'mosura',   label: '純白皇冠禁斷' }
  };
  App.CRYSTAL_GRADE_KEYS = ['tiger', 'hinomaru', 'mosura'];

  // 九大精品攝影機視角（支援一鍵選取、V 鍵循環切換與 360° 滑鼠拖曳自由環繞）
  App.VIEW_MODES = [
    'front',
    'overhead',
    'topdown',
    'cornerLeft',
    'cornerRight',
    'lowUp',
    'sideProfile',
    'dishMacro',
    'orbit'
  ];

  App.VIEW_PRESETS = {
    front: {
      id: 'front',
      shortLabel: '正面標準',
      lensSpec: '50mm',
      yaw: 0.0,
      pitch: 0.052,
      distMul: 1.18,
      fov: 30,
      focusRx: 0.50,
      focusRy: 0.495,
      focusZ: -12,
      presetZoom: 1.0,
      toast: '切換為「① 正面標準視角」：IAPLC 競賽級水平構圖，完整呈現深缸立體透視與超白玻璃切邊'
    },
    overhead: {
      id: 'overhead',
      shortLabel: '40° 俯瞰',
      lensSpec: '35mm OVERHEAD',
      yaw: 0.0,
      pitch: 0.56,
      distMul: 1.16,
      fov: 32,
      focusRx: 0.50,
      focusRy: 0.53,
      focusZ: -10,
      presetZoom: 1.0,
      toast: '切換為「② 40° 斜俯瞰視角」：由無邊框水面斜向下望，飽覽動態水波與前後景深邃層次'
    },
    topdown: {
      id: 'topdown',
      shortLabel: '水鏡鳥瞰',
      lensSpec: '28mm TOP-DOWN',
      yaw: 0.0,
      pitch: 1.16,
      distMul: 1.04,
      fov: 33,
      focusRx: 0.50,
      focusRy: 0.62,
      focusZ: 0,
      presetZoom: 1.0,
      toast: '切換為「③ 水鏡鳥瞰視角」：高角穿透清澈水波紋，俯瞰寬闊綠毯草原與蜿蜒白砂溪谷'
    },
    cornerLeft: {
      id: 'cornerLeft',
      shortLabel: '左斜立體',
      lensSpec: '35mm LEFT 3/4',
      yaw: -0.62,
      pitch: 0.25,
      distMul: 1.16,
      fov: 31,
      focusRx: 0.49,
      focusRy: 0.515,
      focusZ: -6,
      presetZoom: 1.0,
      toast: '切換為「④ 左斜立體視角」：35° 藝廊轉角透視，欣賞厚實立體方長缸與翡翠綠光切邊'
    },
    cornerRight: {
      id: 'cornerRight',
      shortLabel: '右斜光影',
      lensSpec: '35mm RIGHT 3/4',
      yaw: 0.62,
      pitch: 0.25,
      distMul: 1.16,
      fov: 31,
      focusRx: 0.51,
      focusRy: 0.515,
      focusZ: -6,
      presetZoom: 1.0,
      toast: '切換為「⑤ 右斜光影視角」：近賞右側玻璃百合出水口、CO₂ 細化氣泡雨與迎光岩面'
    },
    lowUp: {
      id: 'lowUp',
      shortLabel: '水底仰望',
      lensSpec: '24mm LOW-ANGLE',
      yaw: -0.14,
      pitch: -0.165,
      distMul: 1.05,
      fov: 34,
      focusRx: 0.50,
      focusRy: 0.44,
      focusZ: -18,
      presetZoom: 1.10,
      toast: '切換為「⑥ 水底仰望視角」：貼近前景草毯向上仰望巍峨山岳、破水流木與波光水鏡倒影'
    },
    sideProfile: {
      id: 'sideProfile',
      shortLabel: '側面縱深',
      lensSpec: '50mm SIDE',
      yaw: 1.08,
      pitch: 0.16,
      distMul: 1.06,
      fov: 30,
      focusRx: 0.51,
      focusRy: 0.52,
      focusZ: 0,
      presetZoom: 1.0,
      toast: '切換為「⑦ 側面縱深視角」：透過寬厚側面超白玻璃，縱覽前低後高黑土坡度與三景縱深'
    },
    dishMacro: {
      id: 'dishMacro',
      shortLabel: '食盤微距',
      lensSpec: '105mm DISH MACRO',
      yaw: -0.16,
      pitch: 0.24,
      distMul: 1.02,
      fov: 28,
      focusTarget: 'tray',
      focusRx: 0.50,
      focusRy: 0.74,
      focusZ: 110,
      presetZoom: 2.65,
      toast: '切換為「⑧ 食盤微距特寫」：105mm 微距鏡鎖定水晶餵食皿，近距離觀察群蝦抱餌細嚼'
    },
    orbit: {
      id: 'orbit',
      shortLabel: '自由視角',
      lensSpec: 'FREE 6-DOF',
      yaw: -0.46,
      pitch: 0.30,
      distMul: 1.15,
      fov: 32,
      focusRx: 0.50,
      focusRy: 0.515,
      focusZ: -6,
      presetZoom: 1.0,
      toast: '開啟「⑨ 真・自由視角」：左鍵 360° 無限環繞、右鍵平移、滾輪潛入水底、WASD+QE 自由漫遊（R 重置）！'
    }
  };

  App.LIGHT_MODES = ['solar', 'golden', 'moon'];
  App.LIGHT_THEMES = {
    solar: {
      id: 'solar',
      label: '光溫：Solar RGB 日光',
      toast: '已切換為「ADA Solar RGB 自然強光」：深翠青水景襯托鮮綠莫絲與紅白水晶蝦極致顯色',
      wallTop: '#e6ecea',
      wallBot: '#c6d1cf',
      windowBeam: 'rgba(255, 253, 246, 0.42)',
      waterTint: 0xbdebe6,
      backPanel: 0x135860,
      backOpacity: 0.74,
      fogColor: 0x8cc9c4,
      fogDensity: 0.00028,
      hemiSky: 0xffffff,
      hemiGround: 0x3f5952,
      hemiInt: 1.18,
      sunColor: 0xfffdf6,
      sunInt: 1.54,
      fillColor: 0xbff5e8,
      fillInt: 0.58,
      causticColor: [0.96, 1.0, 0.94],
      causticStrength: 0.38,
      pearlingRate: 1.0
    },
    golden: {
      id: 'golden',
      label: '光溫：午後窗邊斜陽',
      toast: '已切換為「午後窗邊斜陽」：溫暖金陽斜灑山岳與綠毯',
      wallTop: '#e8dfd4',
      wallBot: '#c7bbb0',
      windowBeam: 'rgba(255, 224, 176, 0.48)',
      waterTint: 0xeddcc8,
      backPanel: 0xdcc8b2,
      backOpacity: 0.32,
      fogColor: 0xcab8a2,
      fogDensity: 0.00034,
      hemiSky: 0xffe8c8,
      hemiGround: 0x4f3e32,
      hemiInt: 1.06,
      sunColor: 0xffd094,
      sunInt: 1.58,
      fillColor: 0xffb878,
      fillInt: 0.48,
      causticColor: [1.0, 0.86, 0.62],
      causticStrength: 0.42,
      pearlingRate: 0.72
    },
    moon: {
      id: 'moon',
      label: '光溫：侘寂靜夜微光',
      toast: '已切換為「侘寂靜夜展覽光」：美術館級暗房聚光賞蝦氛圍',
      wallTop: '#141b1e',
      wallBot: '#0b1012',
      windowBeam: 'rgba(138, 196, 228, 0.12)',
      waterTint: 0x163442,
      backPanel: 0x0d2029,
      backOpacity: 0.54,
      fogColor: 0x0d2029,
      fogDensity: 0.00048,
      hemiSky: 0x9ad4f5,
      hemiGround: 0x101c24,
      hemiInt: 0.86,
      sunColor: 0xcce8ff,
      sunInt: 1.24,
      fillColor: 0x58b8d8,
      fillInt: 0.55,
      causticColor: [0.58, 0.86, 1.0],
      causticStrength: 0.30,
      pearlingRate: 0.22
    }
  };

  App.DECOR_META = {
    seiryu:   { name: '青龍添石',     hitW: 68,  hitH: 52,  offsetY: -20, defaultZRatio:  0.22 },
    cave:     { name: '盤根莫絲樹洞', hitW: 122, hitH: 68,  offsetY: -28, defaultZRatio:  0.12 },
    redPlant: { name: '紅宮廷草叢',   hitW: 68,  hitH: 126, offsetY: -58, defaultZRatio: -0.45 },
    moss:     { name: '聖誕莫絲雲叢', hitW: 178, hitH: 96,  offsetY: -40, defaultZRatio:  0.08 },
    riccia:   { name: '鹿角苔嫩綠球', hitW: 136, hitH: 78,  offsetY: -34, defaultZRatio: -0.08 },
    javaFern: { name: '鹿角鐵皇冠叢', hitW: 104, hitH: 122, offsetY: -54, defaultZRatio: -0.34 },
    plant:    { name: '針葉草叢',     hitW: 58,  hitH: 114, offsetY: -50, defaultZRatio: -0.36 },
    wood:     { name: '枝狀流木',     hitW: 118, hitH: 80,  offsetY: -36, defaultZRatio: -0.22 },
    shell:    { name: '小榕附生石',   hitW: 54,  hitH: 40,  offsetY: -15, defaultZRatio:  0.34 }
  };

  const state = (App.state = {
    width: 1100,
    height: 680,
    tankLeft: 90,
    tankRight: 1010,
    tankTop: 68,
    tankBottom: 590,
    tankDepth: 440,
    halfDepth: 220,
    layoutStyle: 'valley',  // 'valley' (凹型深山溪谷) | 'iwagumi' (凸型青龍石山岳草原)
    savedLayouts: {
      valley: null,
      iwagumi: null,
      blackrock: null
    },
    mode: 'observe',
    viewMode: 'front',
    cruiseOn: false,
    lightMode: 'solar',
    deskMode: 'walnut',
    flowOn: true,
    soundOn: true,
    ambienceOn: true,
    dofLevel: 2,
    uiIdle: false,
    idleSeconds: 0,
    selectedShrimpId: null,
    selectedDecorId: null,
    draggingDecorId: null,
    draggingTray: false,
    feedingTray: { x: 460, y: 520, z: 114, rx: 35, ry: 10 },
    lilyPipe: { x: 880, y: 215, z: -96, radius: 16, height: 72 },
    dragOffsetX: 0,
    dragStartScreenY: 0,
    dragStartZ: 0,
    nextShrimpId: 1,
    nextDecorId: 1,
    shrimps: [],
    decorations: [],
    pellets: [],
    bubbles: [],
    pearlingQueue: [],
    ripples: [],
    waterWaveImpulses: [],
    particles: [],
    molts: [],
    plants: [],
    stemClusters: [],
    carpetTufts: [],
    epiphytes: [],
    valleyWoods: [],
    rocks: [],
    pebbles: [],
    time: 0,
    lastFrameTime: 0,
    lastSaveTime: 0,
    rafId: null
  });

  // 同步真實 ADA 90P 無邊框超白玻璃裸缸立體比例（寬 : 高 : 前後進深 ≈ 2 : 1.05 : 0.96，告別扁平薄缸！）
  App.syncTankMetrics = function syncTankMetrics() {
    const w = state.width;
    const h = state.height;
    const padX = Math.max(44, Math.min(135, w * 0.088));
    state.tankLeft = padX;
    state.tankRight = w - padX;
    state.tankTop = Math.max(46, h * 0.105);
    state.tankBottom = Math.min(h - 52, h * 0.855);

    const tw = Math.max(240, state.tankRight - state.tankLeft);
    const th = Math.max(180, state.tankBottom - state.tankTop);
    state.tankDepth = Math.round(Math.max(360, Math.min(540, Math.min(tw * 0.48, th * 0.92))));
    state.halfDepth = state.tankDepth * 0.5;
    state.feedingTray.z = Math.round(state.halfDepth * 0.52);
    state.lilyPipe.z = Math.round(-state.halfDepth * 0.44);
  };

  App.getSandRiverCenter = function getSandRiverCenter(z = 0) {
    const tl = state.tankLeft;
    const tw = Math.max(200, state.tankRight - state.tankLeft);
    if (state.layoutStyle === 'iwagumi') {
      return tl + tw * 0.62;
    }
    if (state.layoutStyle === 'blackrock') {
      return tl + tw * 0.505;
    }
    const hz = Math.max(80, state.halfDepth || 220);
    const zNorm = Math.max(-1, Math.min(1, z / hz));
    const curve = 0.512 - zNorm * 0.062 + Math.sin(zNorm * 2.65 + 0.3) * 0.042;
    return tl + tw * curve;
  };

  App.getSandMix = function getSandMix(x, z = 0) {
    // 《青龍石山岳（Iwagumi）》全缸為連綿不絕的黑土綠地毯草原，不鋪設白砂河道
    if (state.layoutStyle === 'iwagumi') {
      return 0.0;
    }
    if (state.layoutStyle === 'blackrock') {
      // 《黑岩山谷》：前景一條灰色碎石灘（邊緣不規則），其餘為黑土草地
      const twB = Math.max(200, state.tankRight - state.tankLeft);
      const hzB = Math.max(80, state.halfDepth || 220);
      const nxB = (x - state.tankLeft) / twB;
      const zN = Math.max(-1, Math.min(1, z / hzB));
      const edge = 0.56 + Math.sin(nxB * 9.3 + 1.2) * 0.05 + Math.sin(nxB * 23.1) * 0.025;
      const t = Math.max(0, Math.min(1, (zN - edge) / 0.12));
      return t * t * (3 - 2 * t);
    }
    const tw = Math.max(200, state.tankRight - state.tankLeft);
    const hz = Math.max(80, state.halfDepth || 220);
    const center = App.getSandRiverCenter(z);
    const zNorm = Math.max(-1, Math.min(1, z / hz));
    const depth01 = (zNorm + 1) * 0.5;
    const halfWidth = tw * (0.024 + Math.pow(depth01, 1.22) * 0.102);
    const dist = Math.abs(x - center);
    const raw = 1 - (dist - halfWidth * 0.55) / Math.max(6, halfWidth * 0.62);
    const clamped = Math.max(0, Math.min(1, raw));
    return clamped * clamped * (3 - 2 * clamped);
  };

  // 支援雙構圖立體深缸地形：
  // 1) 'valley': 凹型《深山溪谷》（左右高聳山坡包夾中央蜿蜒白砂溪谷，前後進深達 440+ 單位）
  // 2) 'iwagumi': 凸型／草原《青龍石山岳》（黃金分割中央偏左隆起山岳高原，向前後景與兩翼舒展壯闊綠毯草甸）
  App.getSubstrateY = function getSubstrateY(x, z = 0) {
    const tl = state.tankLeft;
    const tr = state.tankRight;
    const tw = Math.max(200, tr - tl);
    const tb = state.tankBottom;
    const th = Math.max(180, tb - state.tankTop);
    const hz = Math.max(80, state.halfDepth || 220);

    const nx = Math.max(0, Math.min(1, (x - tl) / tw));
    const zNorm = Math.max(-1, Math.min(1, z / hz)); // -1 = 後景玻璃, +1 = 前景玻璃
    const rearFactor = (1 - zNorm) * 0.5;            // 0 = 前景, 1 = 後景

    if (state.layoutStyle === 'iwagumi') {
      const dMainX = (nx - 0.39) / 0.28;
      const dMainZ = (zNorm - (-0.18)) / 0.58;
      const mainHill = Math.exp(-(dMainX * dMainX + dMainZ * dMainZ)) * (th * 0.195);

      const dSubX = (nx - 0.66) / 0.24;
      const dSubZ = (zNorm - (-0.26)) / 0.56;
      const subHill = Math.exp(-(dSubX * dSubX + dSubZ * dSubZ)) * (th * 0.145);

      const gentleRearSlope = Math.pow(rearFactor, 1.15) * (th * 0.105);
      const meadowRoll = Math.sin(nx * Math.PI * 3.4 + zNorm * 2.4) * (th * 0.011);

      const baseFloor = tb - th * 0.046;
      return baseFloor - mainHill - subHill - gentleRearSlope - meadowRoll;
    }

    if (state.layoutStyle === 'blackrock') {
      // 《黑岩山谷》：左右兩座岩山基座隆起、後景緩升，中央留出往後延伸的草谷
      const g2 = (cx, cz, sx, sz) => {
        const dx = (nx - cx) / sx, dz = (zNorm - cz) / sz;
        return Math.exp(-(dx * dx + dz * dz));
      };
      const leftMound = g2(0.20, -0.12, 0.20, 0.75) * (th * 0.10);
      const rightMound = g2(0.80, -0.16, 0.17, 0.70) * (th * 0.075);
      const rearRise = Math.pow(rearFactor, 1.4) * (th * 0.085);
      const valleyFloor = g2(0.51, -0.2, 0.08, 0.9) * (th * 0.012); // 谷底微凹
      const micro = Math.sin(nx * Math.PI * 4.6 + zNorm * 2.8) * (th * 0.006);
      const baseFloorB = tb - th * 0.05;
      return baseFloorB - leftMound - rightMound - rearRise - micro + valleyFloor;
    }

    // 凹型《深山溪谷》地形
    const sandMix = App.getSandMix(x, z);
    const leftDist = Math.max(0, 0.44 - nx) / 0.44;
    const leftCanyonWall = Math.pow(leftDist, 1.28) * th * (0.102 + rearFactor * 0.165);

    const rightDist = Math.max(0, nx - 0.56) / 0.44;
    const rightCanyonWall = Math.pow(rightDist, 1.32) * th * (0.086 + rearFactor * 0.145);

    const microUndulation = Math.sin(nx * Math.PI * 5.2 + zNorm * 3.2) * (th * 0.009) * (1 - sandMix);
    const vanishingHorizonLift = Math.pow(rearFactor, 1.48) * (th * 0.098);
    const riverChannelCarve = sandMix * (th * 0.028) * (0.45 + 0.55 * (1 - rearFactor));

    const baseFloor = tb - th * 0.048;
    return (
      baseFloor
      - (leftCanyonWall + rightCanyonWall) * (1 - sandMix * 0.85)
      - vanishingHorizonLift
      - microUndulation
      + riverChannelCarve
    );
  };

  // 餵食皿「可踩踏表面」的 3D 高度（含傾斜）：皿內底 -> 內壁斜坡 -> 皿緣 -> 外側緩坡回到地面
  // 讓所有底棲米蝦都會爬上皿緣翻越，而不是穿過皿壁
  App.TRAY_PERCH_OFFSET = 4.0;
  function trayWalkProfile(r) {
    if (r <= 27) return 1.8;                                   // 皿內底
    if (r <= 33) return 1.8 + ((r - 27) / 6) * 2.4;            // 內底圓角
    if (r <= 35.2) return 4.2 + ((r - 33) / 2.2) * 6.45;       // 內壁
    if (r <= 37.2) return 10.65;                               // 皿緣頂
    return Math.max(0, 10.65 * (1 - (r - 37.2) / 6.8));        // 外壁（以緩坡讓蝦身順勢攀上）
  }
  App.getTrayWalkSurface3D = function getTrayWalkSurface3D(x, z = 0) {
    const tray = state.feedingTray;
    if (!tray || typeof tray.y !== 'number') return -Infinity;
    const tz = typeof tray.z === 'number' ? tray.z : 114;
    const dx = x - tray.x;
    const dz = z - tz;
    if (dx * dx + dz * dz > 52 * 52) return -Infinity;
    const cX = Math.cos(tray.tiltX || 0), sX = Math.sin(tray.tiltX || 0);
    const cZ = Math.cos(tray.tiltZ || 0), sZ = Math.sin(tray.tiltZ || 0);
    // 皿身傾斜時皿壁也跟著傾斜：在「皿局部座標」找出正好落在 (x, z) 正上方的表面點
    let lx = dx, lz = dz, wy = 0, r = 0;
    for (let it = 0; it < 5; it++) {
      r = Math.hypot(lx, lz);
      const h = trayWalkProfile(r);
      const x1 = lx * cZ - h * sZ;          // Rz
      const y1 = lx * sZ + h * cZ;
      wy = y1 * cX - lz * sX;               // Rx
      const wz = y1 * sX + lz * cX;
      lx += dx - x1;
      lz += dz - wz;
    }
    if (r >= 44) return -Infinity;
    const base3D = -(tray.y - (tray.settleY || 0)) - 2;
    return base3D + wy;
  };

  const _brLocal = { x: 0, z: 0 };
  App.getPerchY = function getPerchY(x, z = 0) {
    const isIwagumi = state.layoutStyle === 'iwagumi';
    let bestY = App.getSubstrateY(x, z) - 4;

    // 精確對齊 3D 青龍石山脊隆起（ridge * peak）與側傾後的真實岩頂表面高度，避免停棲時陷入石內！
    for (let i = 0; i < state.rocks.length; i++) {
      const rock = state.rocks[i];
      if (rock.field) {
        // 《黑岩山谷》層理黑岩：依實際網格高度場取岩頂（含台階、岩簷）
        const dxr = x - rock.x, dzr = z - rock.z;
        if (dxr * dxr + dzr * dzr > rock.boundR * rock.boundR) continue;
        App.BlackRock.toLocal(rock, x, z, _brLocal);
        const h = App.BlackRock.sampleHeight(rock.field, _brLocal.x, _brLocal.z);
        if (h > 0.5) {
          const top = rock.baseY - h;
          if (top - 3.5 < bestY) bestY = top - 3.5;
        }
        continue;
      }
      const rkz = typeof rock.z === 'number' ? rock.z : -20;
      const baseRz = rock.rz || Math.min(rock.rx, rock.ry) * (isIwagumi ? 0.86 : 0.90);
      const rx = rock.rx * (isIwagumi ? 1.16 : 1.14);
      const rz = baseRz * 1.14;
      const peakH = rock.ry * (isIwagumi ? 1.50 : 1.38);
      const tiltShiftX = -Math.sin(rock.tilt || 0) * rock.ry * 0.26;

      const dz = rkz - z;
      if (Math.abs(dz) < rz) {
        const dx = x - (rock.x + tiltShiftX);
        if (Math.abs(dx) < rx) {
          const radial2 = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
          if (radial2 < 1.0) {
            const rockTop = rock.y - Math.sqrt(Math.max(0, 1 - radial2)) * peakH;
            if (rockTop - 3.5 < bestY) bestY = rockTop - 3.5;
          }
        }
      }

      // Iwagumi 主副三尊石的側翼岩脊副峰棲高
      if (isIwagumi && i < 3) {
        const sideSign = (rock.tilt || 0) >= 0 ? -1 : 1;
        const fx = rock.x + sideSign * rock.rx * 0.38;
        const fz = rkz + 6;
        const frx = rock.rx * 0.62;
        const frz = Math.min(rock.rx, rock.ry) * 0.60;
        const fPeak = rock.ry * 0.52;
        const fdx = x - fx, fdz = fz - z;
        const fr2 = (fdx * fdx) / (frx * frx) + (fdz * fdz) / (frz * frz);
        if (fr2 < 1.0) {
          const flankTop = (rock.y + rock.ry * 0.14) - Math.sqrt(Math.max(0, 1 - fr2)) * fPeak;
          if (flankTop - 3.5 < bestY) bestY = flankTop - 3.5;
        }
      }
    }

    const decs = state.decorations;
    for (let di = 0; di < decs.length; di++) {
      const d = decs[di];
      if (d.type === 'shell' || d.type === 'seiryu') {
        const dz = App.getDecorZ(d) - z;
        const sc = d.scale || 1.0;
        const rx = (d.type === 'seiryu' ? 35 : 27) * sc;
        const rz = (d.type === 'seiryu' ? 26 : 19) * sc;
        if (Math.abs(dz) > rz) continue;
        const dx = x - d.x;
        if (Math.abs(dx) < rx) {
          const r2 = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
          if (r2 < 1.0) {
            const hPeak = (d.type === 'seiryu' ? 50 : 21) * sc;
            const stoneTop = (d.y - (d.settleY || 0)) - Math.sqrt(Math.max(0, 1 - r2)) * hPeak;
            if (stoneTop - 3.0 < bestY) bestY = stoneTop - 3.0;
          }
        }
      }
    }

    const dishTop3D = App.getTrayWalkSurface3D(x, z);
    if (dishTop3D > -Infinity) {
      const dishPerch = -dishTop3D - App.TRAY_PERCH_OFFSET;
      if (dishPerch < bestY) bestY = dishPerch;
    }
    return bestY;
  };

  App.getDecorZ = function getDecorZ(d) {
    if (typeof d.z === 'number') return d.z;
    const meta = App.DECOR_META[d.type];
    const hz = state.halfDepth || 220;
    return meta ? Math.round((meta.defaultZRatio || 0) * hz) : 0;
  };

  // 精準計算 Three.js CatmullRomCurve3 同款 3D 樣條座標與切線向量（供米蝦真實沿 3D 沉木枝幹攀爬與倒掛！）
  function evalCatmullRom3D(pts, uRaw) {
    const n = pts.length;
    const u = Math.max(0.001, Math.min(0.999, uRaw));
    const scaled = u * (n - 1);
    const seg = Math.min(n - 2, Math.floor(scaled));
    const t = scaled - seg;
    const p0 = pts[Math.max(0, seg - 1)];
    const p1 = pts[seg];
    const p2 = pts[seg + 1];
    const p3 = pts[Math.min(n - 1, seg + 2)];

    const t2 = t * t;
    const t3 = t2 * t;
    const interp = (a, b, c, d) => 0.5 * (
      (2 * b) +
      (-a + c) * t +
      (2 * a - 5 * b + 4 * c - d) * t2 +
      (-a + 3 * b - 3 * c + d) * t3
    );
    const deriv = (a, b, c, d) => 0.5 * (
      (-a + c) +
      2 * (2 * a - 5 * b + 4 * c - d) * t +
      3 * (-a + 3 * b - 3 * c + d) * t2
    );

    return {
      x: interp(p0[0], p1[0], p2[0], p3[0]),
      y: interp(p0[1], p1[1], p2[1], p3[1]),
      z: interp(p0[2], p1[2], p2[2], p3[2]),
      tx: deriv(p0[0], p1[0], p2[0], p3[0]),
      ty: deriv(p0[1], p1[1], p2[1], p3[1]),
      tz: deriv(p0[2], p1[2], p2[2], p3[2])
    };
  }

  // 取得《深山溪谷》兩側高聳 3D 主景杜鵑根流木（state.valleyWoods）任意枝幹表面攀爬／倒掛點
  App.getValleyWoodBranchPoint = function getValleyWoodBranchPoint(woodIdx, branchKey = 'main', t = 0.45, underSide = false) {
    const vw = state.valleyWoods && state.valleyWoods[woodIdx];
    if (!vw) return null;

    const dir = vw.side === 'left' ? 1 : -1;
    const sc = vw.scale || 1.0;
    const waterTop2D = state.tankTop + (state.tankBottom - state.tankTop) * 0.058;
    const toSurfaceH = Math.max(120, (vw.y - waterTop2D) / sc);
    const mainTopH = vw.side === 'left' ? toSurfaceH + 24 : toSurfaceH * 0.88;

    let pts, r0, r1, maxU = 0.88;
    if (branchKey === 'reach') {
      // 探向中央白砂溪谷上方的懸空橫枝（極適合正面觀賞米蝦沿枝散步或倒掛刷藻！）
      pts = [
        [16 * dir, mainTopH * 0.44, 14],
        [68 * dir, mainTopH * 0.48, 42],
        [118 * dir, mainTopH * 0.56, 28]
      ];
      r0 = 7.2; r1 = 1.4; maxU = 0.90;
    } else if (branchKey === 'sky') {
      pts = [
        [-12 * dir, mainTopH * 0.32, 6],
        [-28 * dir, mainTopH * 0.68, -32],
        [-6 * dir, mainTopH * 0.98, -54]
      ];
      r0 = 8.6; r1 = 1.6; maxU = 0.80;
    } else if (branchKey === 'root') {
      pts = [
        [-18 * dir, 18, 10],
        [24 * dir, 2, 46],
        [52 * dir, -14, 68]
      ];
      r0 = 7.8; r1 = 1.8; maxU = 0.86;
    } else {
      // 主蒼勁溝壑斜幹（限制於水面下，避免爬出水面懸空）
      pts = [
        [-42 * dir, -10, -24],
        [-8 * dir, mainTopH * 0.36, 12],
        [46 * dir, mainTopH * 0.72, 2],
        [96 * dir, mainTopH, -22]
      ];
      r0 = 14.2; r1 = 2.4;
      maxU = vw.side === 'left' ? 0.74 : 0.86;
    }

    const u = Math.max(0.10, Math.min(maxU, t));
    const res = evalCatmullRom3D(pts, u);
    const rBranch = (r0 + (r1 - r0) * Math.pow(u, 0.82)) * sc;

    const wx = vw.x + res.x * sc;
    const centerY2D = vw.y - res.y * sc;
    const wz = vw.z + res.z * sc;
    // 正爬時步足爪尖踩在樹皮上表面；倒掛時身體翻轉 180° 爪尖精準扣住樹枝下緣！
    const wy = underSide ? (centerY2D + rBranch + 4.8) : (centerY2D - rBranch - 1.8);
    const horizLen = Math.max(0.001, Math.hypot(res.tx, res.tz));
    const slope = Math.atan2(res.ty, horizLen);

    return {
      x: wx,
      y: Math.max(waterTop2D + 14, wy),
      z: wz,
      tx: res.tx * sc,
      ty: -res.ty * sc,
      tz: res.tz * sc,
      slope,
      underSide
    };
  };

  App.getWoodSurfacePoint = function getWoodSurfacePoint(d, t, part = 'main', mossIdx = 0, underSide = false) {
    const clamped = Math.max(0.08, Math.min(0.92, t));
    const dz = App.getDecorZ(d);
    if (part === 'mossHang') {
      const mossSpots = [
        { x: -16, y: 25, z: 6,  r: 11 },
        { x: 24,  y: 45, z: 4,  r: 10 },
        { x: 5,   y: 79, z: 11, r: 9 }
      ];
      const m = mossSpots[mossIdx % mossSpots.length];
      return {
        x: d.x + m.x * d.flip * d.scale,
        y: d.y - (m.y - m.r) * d.scale + 4.4,
        z: dz + m.z * d.scale,
        tx: d.flip,
        ty: 0,
        tz: 0,
        slope: 0.12,
        underSide: true
      };
    }

    const pts = part === 'fork'
      ? [[-14, 22, -1], [-6, 52, 6], [6, 84, 10]]
      : [[-64, -6, 4], [-24, 16, -2], [24, 42, -5], [68, 68, 2]];
    const r0 = part === 'fork' ? 6.0 : 11.2;
    const r1 = part === 'fork' ? 1.8 : 3.4;
    const res = evalCatmullRom3D(pts, clamped);
    const rBranch = (r0 + (r1 - r0) * Math.pow(clamped, 0.82)) * d.scale;
    const centerY2D = d.y - res.y * d.scale;
    const wy = underSide ? (centerY2D + rBranch + 4.6) : (centerY2D - rBranch - 1.8);
    const slope = Math.atan2(res.ty, Math.max(0.001, Math.hypot(res.tx, res.tz)));

    return {
      x: d.x + res.x * d.flip * d.scale,
      y: wy,
      z: dz + res.z * d.scale,
      tx: res.tx * d.flip * d.scale,
      ty: -res.ty * d.scale,
      tz: res.tz * d.scale,
      slope,
      underSide
    };
  };

  App.getPlantLeafPoint = function getPlantLeafPoint(target, t, isInverted = false) {
    const u = Math.max(0.20, Math.min(0.86, t));
    const invertYOff = isInverted ? 5.4 : -1.2;

    if (target.kind === 'epiphyte') {
      // 小榕／辣椒榕闊葉蓮座：支援米蝦站在寬闊葉面或倒掛於葉背刷藻！
      const ep = state.epiphytes && state.epiphytes[target.idx];
      if (!ep) return null;
      const leafAng = ((target.leafIdx || 0) / 7) * Math.PI * 2 + 0.35;
      const sc = ep.scale || 1.0;
      const reach = (5 + u * 21) * sc;
      const archLift = (4 + Math.sin(u * Math.PI * 0.82) * 14) * sc;
      const sway = Math.sin(state.time * (state.flowOn ? 1.5 : 0.6) + (target.idx || 0)) * (state.flowOn ? 2.2 : 0.6);
      const dx = Math.cos(leafAng) * 21 * sc;
      const dz = Math.sin(leafAng) * 21 * sc;
      const dy = -Math.cos(u * Math.PI * 0.82) * 10 * sc;
      return {
        x: ep.x + Math.cos(leafAng) * reach + sway * u,
        y: ep.y - archLift + invertYOff,
        z: ep.z + Math.sin(leafAng) * reach,
        dx,
        dy,
        dz
      };
    }

    if (target.kind === 'stem') {
      // 後景紅綠宮廷有莖水草森林：隨水流同步搖曳攀附
      const cl = state.stemClusters && state.stemClusters[target.ci];
      if (!cl) return null;
      const i = (target.si || 0) % Math.max(1, cl.count);
      const ci = target.ci || 0;
      const sx = cl.x + (i - cl.count * 0.5) * 7.6 + Math.sin(i * 3.7 + ci) * 4.2;
      const sz = cl.z + ((i % 5) - 2.0) * 12.5;
      const sy = App.getSubstrateY(sx, sz) + 4;
      const archCurve = 1 - Math.pow((i / Math.max(1, cl.count - 1) - 0.5) * 1.4, 2) * 0.22;
      const sh = cl.maxH * archCurve * (0.76 + ((i * 23 + ci * 17) % 26) / 100);
      const sway = Math.sin(state.time * (state.flowOn ? 1.65 : 0.65) + (ci * 0.9 + i * 0.45)) * (state.flowOn ? 8.5 : 2.2) + (state.flowOn ? -4.5 : 0);
      const x = sx + sway * u * u;
      const y = sy - sh * u + invertYOff;
      return { x, y, z: sz, dx: 2 * sway * u, dy: -sh, dz: 0 };
    }

    if (target.kind === 'bg') {
      const p = state.plants[target.idx];
      if (!p) return null;
      const flowStrength = state.flowOn ? 12 : 3.0;
      const sway = Math.sin(state.time * (state.flowOn ? 1.75 : 0.7) + p.phase) * flowStrength + (state.flowOn ? -6 : 0);
      const x0 = p.x, y0 = p.y;
      const x1 = p.x + sway * 0.45, y1 = p.y - p.height * 0.52;
      const x2 = p.x + sway, y2 = p.y - p.height;
      const x = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * x1 + u * u * x2;
      const y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * y1 + u * u * y2 + invertYOff;
      const dx = 2 * (1 - u) * (x1 - x0) + 2 * u * (x2 - x1);
      const dy = 2 * (1 - u) * (y1 - y0) + 2 * u * (y2 - y1);
      return { x, y, z: p.z || -52, dx, dy, dz: 0 };
    }

    const d = state.decorations.find((item) => item.id === target.decorId && (item.type === 'plant' || item.type === 'redPlant' || item.type === 'javaFern'));
    if (!d) return null;
    const dz = App.getDecorZ(d);

    if (d.type === 'javaFern') {
      // 鹿角鐵皇冠寬葉與三叉葉尖：支援正爬與倒掛於拱起葉背刷藻！
      const i = (target.bladeIdx || 0) % 18;
      const spreadT = (i / 17) * 2 - 1;
      const bladeH = 66 + ((i * 23 + Math.round(d.seed * 7)) % 36);
      const pFlow = 6.5 * (state.flowOn ? 1.0 : 0.26);
      const sway = Math.sin(state.time * (state.flowOn ? 1.85 : 0.72) + d.seed + i * 0.52) * pFlow + (state.flowOn ? -4.5 * d.flip : 0);
      const baseX = spreadT * 28 + Math.sin(i * 2.7) * 5;
      const baseZ = ((i % 4) - 1.5) * 8;
      const tiltX = spreadT * 0.35 * bladeH * u + sway * u;
      const liftY = Math.cos(spreadT * 0.35) * bladeH * u;
      const archZ = Math.sin(u * Math.PI * 0.9) * 5.5;
      return {
        x: d.x + (baseX + tiltX) * d.flip * d.scale,
        y: d.y - (2 + liftY) * d.scale + invertYOff,
        z: dz + (baseZ + archZ) * d.scale,
        dx: (spreadT * 0.35 * bladeH + sway) * d.flip * d.scale,
        dy: -bladeH * d.scale,
        dz: Math.cos(u * Math.PI * 0.9) * 5.0 * d.scale
      };
    }

    const i = (target.bladeIdx || 0) % 9;
    const flowStrength = state.flowOn ? 11 : 2.8;
    const bx = (i - 4) * 5.8;
    const bladeH = (d.type === 'redPlant' ? 84 : 74) + ((i * 29 + Math.round(d.seed)) % 44);
    const sway = Math.sin(state.time * (state.flowOn ? 1.85 : 0.72) + d.seed + i * 0.52) * flowStrength + (state.flowOn ? -4.5 * d.flip : 0);
    const lx0 = bx, ly0 = 4;
    const lx1 = bx + sway * 0.48, ly1 = -bladeH * 0.52;
    const lx2 = bx + sway, ly2 = -bladeH;
    const lx = (1 - u) * (1 - u) * lx0 + 2 * (1 - u) * u * lx1 + u * u * lx2;
    const ly = (1 - u) * (1 - u) * ly0 + 2 * (1 - u) * u * ly1 + u * u * ly2;
    const dlx = 2 * (1 - u) * (lx1 - lx0) + 2 * u * (lx2 - lx1);
    const dly = 2 * (1 - u) * (ly1 - ly0) + 2 * u * (ly2 - ly1);
    return {
      x: d.x + lx * d.flip * d.scale,
      y: d.y + ly * d.scale + invertYOff,
      z: dz + ((i % 3) - 1) * 5,
      dx: dlx * d.flip * d.scale,
      dy: dly * d.scale,
      dz: 0
    };
  };

  App.getMossMoundPoint = function getMossMoundPoint(d, uAngle, vElev, zLayer = 0, underHang = false) {
    const dz = App.getDecorZ(d);
    const isRiccia = d.type === 'riccia';
    const rx = (isRiccia ? 55 : 84) * d.scale;
    const ry = (isRiccia ? 39 : 48) * d.scale;
    const rz = (isRiccia ? 39 : 40) * d.scale;
    if (underHang) {
      // 倒掛於莫絲雲羽枝外緣／鹿角苔草球下拱邊緣刷食微藻！
      const edgeR = 0.88 + Math.sin(vElev) * 0.14;
      const x = d.x + Math.cos(uAngle) * rx * edgeR;
      const y = d.y - (5 + Math.sin(vElev) * 18) * d.scale + 4.4;
      const z = dz + Math.sin(uAngle) * rz * 0.82 + zLayer * 0.5;
      return { x, y, z };
    }
    const x = d.x + Math.cos(uAngle) * Math.cos(vElev) * rx;
    const y = d.y - 8 * d.scale - Math.sin(vElev) * ry;
    const z = dz + Math.sin(uAngle) * Math.cos(vElev) * rz * 0.65 + zLayer;
    return { x, y, z };
  };

  App.getMossCavePoint = function getMossCavePoint(d, part = 'roof', t = 0.5) {
    const clamped = Math.max(0.18, Math.min(0.82, t));
    const dz = App.getDecorZ(d);
    if (part === 'inside') {
      const offsetX = (clamped - 0.5) * 44 * d.scale;
      return { x: d.x + offsetX, y: d.y - 4 * d.scale, z: dz + 4, slope: 0 };
    }
    const ang = Math.PI * (1 - clamped);
    const rx = 44 * d.scale;
    const ry = 38 * d.scale;
    const x = d.x + Math.cos(ang) * rx;
    const y = d.y - 5 * d.scale - Math.sin(ang) * ry;
    return { x, y, z: dz + 2, slope: Math.cos(ang) * 0.68 };
  };

  App.getLilyGuardPoint = function getLilyGuardPoint(angle, heightT) {
    const lp = state.lilyPipe;
    const t = Math.max(0.14, Math.min(0.86, heightT));
    const r = lp.radius + 3.2;
    const x = lp.x + Math.cos(angle) * r;
    const y = lp.y - lp.height / 2 + t * lp.height;
    const z = (lp.z || -96) + Math.sin(angle) * r;
    return { x, y, z };
  };

  App.syncLilyPipePos = function syncLilyPipePos() {
    const tw = state.tankRight - state.tankLeft;
    const th = state.tankBottom - state.tankTop;
    state.lilyPipe.x = state.tankLeft + tw * 0.90;
    state.lilyPipe.y = state.tankTop + th * 0.33;
    state.lilyPipe.z = Math.round(-(state.halfDepth || 220) * 0.44);
  };

  App.syncFeedingTrayY = function syncFeedingTrayY() {
    const hz = state.halfDepth || 220;
    if (typeof state.feedingTray.z !== 'number') {
      state.feedingTray.z = Math.round(hz * 0.52);
    }
    if (App.PhysicsEngine && typeof App.PhysicsEngine.resolveTrayPlacement === 'function') {
      const resolved = App.PhysicsEngine.resolveTrayPlacement(state.feedingTray.x, state.feedingTray.z);
      state.feedingTray.x = resolved.x;
      state.feedingTray.z = resolved.z;
    } else {
      const minX = state.tankLeft + 62;
      const maxX = state.tankRight - 62;
      const maxZ = Math.max(60, hz - 48);
      state.feedingTray.x = Math.max(minX, Math.min(maxX, state.feedingTray.x));
      state.feedingTray.z = Math.max(-maxZ, Math.min(maxZ, state.feedingTray.z));
    }
    if (App.PhysicsEngine && typeof App.PhysicsEngine.fitTrayPose === 'function') {
      App.PhysicsEngine.fitTrayPose(state.feedingTray);
    } else {
      state.feedingTray.y = App.getSubstrateY(state.feedingTray.x, state.feedingTray.z) + 1;
    }
  };

  App.pushWaterWave3D = function pushWaterWave3D(worldX, worldZ = 0, amp = 1.0) {
    state.waterWaveImpulses.unshift({
      x: worldX,
      z: worldZ,
      startTime: state.time,
      amp
    });
    if (state.waterWaveImpulses.length > 6) {
      state.waterWaveImpulses.length = 6;
    }
  };

  App.createDecoration = function createDecoration(type, opts = {}) {
    const id = opts.id || state.nextDecorId++;
    const meta = App.DECOR_META[type] || App.DECOR_META.moss;
    const hz = state.halfDepth || 220;
    const zLimit = hz - 32;
    const minX = state.tankLeft + 52;
    const maxX = state.tankRight - 52;
    const x = typeof opts.x === 'number'
      ? Math.max(minX, Math.min(maxX, opts.x))
      : (state.tankLeft + (state.tankRight - state.tankLeft) * (0.20 + Math.random() * 0.60));
    const z = typeof opts.z === 'number'
      ? Math.max(-zLimit, Math.min(zLimit, opts.z))
      : Math.round((meta.defaultZRatio || 0) * hz);
    const yOff = (type === 'shell' || type === 'seiryu') ? 2 : 5;
    const y = typeof opts.y === 'number' ? opts.y : App.getSubstrateY(x, z) + yOff;
    return {
      id,
      type,
      x,
      y,
      z,
      scale: Math.max(0.68, Math.min(1.48, opts.scale || (0.94 + Math.random() * 0.18))),
      flip: opts.flip === -1 ? -1 : 1,
      seed: typeof opts.seed === 'number' ? opts.seed : (Math.random() * 100),
      settleY: 0,
      settleVy: 0,
      tiltX: 0,
      tiltZ: 0
    };
  };

  // 依據目前選定的構圖（《深山溪谷》或《青龍石山岳》）在深邃三景空間生成專屬初始互動造景
  App.spawnDefaultDecorations = function spawnDefaultDecorations(style = state.layoutStyle) {
    state.decorations = [];
    state.nextDecorId = 1;
    const tl = state.tankLeft;
    const tw = state.tankRight - state.tankLeft;
    const hz = state.halfDepth || 220;

    if (style === 'iwagumi') {
      // ②《青龍石山岳（Iwagumi）》：徹底零沉木！以青龍添石、聖誕莫絲雲、鮮亮鹿角苔草球與纖細牛毛氈襯托微縮寶石米蝦
      state.decorations.push(
        App.createDecoration('seiryu', { x: tl + tw * 0.28, z:  hz * 0.26, scale: 1.08, flip: 1,  seed: 19 }),
        App.createDecoration('seiryu', { x: tl + tw * 0.54, z:  hz * 0.34, scale: 0.94, flip: -1, seed: 33 }),
        App.createDecoration('seiryu', { x: tl + tw * 0.74, z:  hz * 0.22, scale: 1.02, flip: -1, seed: 47 }),
        App.createDecoration('moss',   { x: tl + tw * 0.45, z:  hz * 0.08, scale: 1.04, flip: 1,  seed: 22 }),
        App.createDecoration('riccia', { x: tl + tw * 0.69, z: -hz * 0.06, scale: 0.98, flip: -1, seed: 37 }),
        App.createDecoration('plant',  { x: tl + tw * 0.18, z: -hz * 0.56, scale: 0.96, flip: 1,  seed: 28 }),
        App.createDecoration('plant',  { x: tl + tw * 0.82, z: -hz * 0.58, scale: 0.94, flip: -1, seed: 44 })
      );
      return;
    }

    if (style === 'blackrock') {
      // ③《黑岩山谷》：右側岩間萊姆綠鹿角苔球、谷口兩團莫絲、後景針葉草與紅宮廷
      state.decorations.push(
        App.createDecoration('riccia',   { x: tl + tw * 0.555, z: -hz * 0.05, scale: 1.0, flip: -1, seed: 63 }),
        App.createDecoration('moss',     { x: tl + tw * 0.47, z:  hz * 0.14, scale: 0.86, flip: 1,  seed: 71 }),
        App.createDecoration('moss',     { x: tl + tw * 0.58, z: -hz * 0.30, scale: 0.80, flip: -1, seed: 77 }),
        App.createDecoration('plant',    { x: tl + tw * 0.48, z: -hz * 0.70, scale: 0.92, flip: 1,  seed: 82 }),
        App.createDecoration('redPlant', { x: tl + tw * 0.57, z: -hz * 0.74, scale: 0.96, flip: -1, seed: 88 })
      );
      return;
    }

    // ①《深山溪谷（Valley Forest）》：層層橫展聖誕莫絲羽枝雲、鮮亮萊姆鹿角苔草球、鹿角鐵皇冠與紅宮廷多層次豐茂水草景！
    state.decorations.push(
      App.createDecoration('moss',     { x: tl + tw * 0.28, z:  hz * 0.18, scale: 1.12, flip: 1,  seed: 18 }),
      App.createDecoration('moss',     { x: tl + tw * 0.63, z:  hz * 0.22, scale: 1.06, flip: -1, seed: 31 }),
      App.createDecoration('riccia',   { x: tl + tw * 0.77, z: -hz * 0.06, scale: 1.12, flip: 1,  seed: 45 }),
      App.createDecoration('javaFern', { x: tl + tw * 0.31, z: -hz * 0.26, scale: 1.10, flip: 1,  seed: 12 }),
      App.createDecoration('javaFern', { x: tl + tw * 0.69, z: -hz * 0.30, scale: 1.02, flip: -1, seed: 54 }),
      App.createDecoration('redPlant', { x: tl + tw * 0.22, z: -hz * 0.48, scale: 1.12, flip: 1,  seed: 14 }),
      App.createDecoration('redPlant', { x: tl + tw * 0.74, z: -hz * 0.52, scale: 1.02, flip: -1, seed: 41 }),
      App.createDecoration('cave',     { x: tl + tw * 0.72, z:  hz * 0.08, scale: 0.98, flip: -1, seed: 29 }),
      App.createDecoration('shell',    { x: tl + tw * 0.39, z:  hz * 0.42, scale: 1.02, flip: 1,  seed: 51 })
    );
  };

  // 依據 state.layoutStyle 建構對應的大師級深缸前中後三景硬景觀與水草群落
  App.buildAquascapeData = function buildAquascapeData() {
    App.syncTankMetrics();
    const tl = state.tankLeft;
    const tw = state.tankRight - state.tankLeft;
    const th = state.tankBottom - state.tankTop;
    const hz = state.halfDepth || 220;

    const rPos = (nx, zNorm, rxRatio, ryRatio, tilt, moss) => {
      const x = tl + tw * nx;
      const z = zNorm * hz;
      const rx = Math.min(135, tw * rxRatio);
      const ry = Math.min(148, th * ryRatio);
      return {
        x,
        z,
        y: App.getSubstrateY(x, z) + 8,
        rx,
        ry,
        rz: Math.min(rx * 0.92, hz * 0.48),
        tilt,
        moss
      };
    };

    // =========================================================
    // 分支 A：② 凸型／草原構圖《青龍石山岳（Iwagumi）》
    // =========================================================
    if (state.layoutStyle === 'iwagumi') {
      // 1. 壯闊十一石三尊青龍石山岳群峰（在厚實深缸中拉開前、中、後三層立體山脈稜線！）
      state.rocks = [
        // 親石 Oyaishi（主峰：坐鎮中景黃金分割點，向右上方 22° 氣勢磅礴斜指天際）
        rPos(0.39, -0.18, 0.118, 0.258,  0.38, true),
        // 副石 Fukuishi（右翼次高峰：前後錯落呼應主峰）
        rPos(0.64, -0.26, 0.095, 0.192, -0.32, true),
        // 左嶺肩峰与遠景後嶺（撐起山脈前後厚度）
        rPos(0.23, -0.32, 0.078, 0.146,  0.28, true),
        rPos(0.49, -0.52, 0.068, 0.118,  0.22, true),
        // 中前景添石群 Soeishi（穩固主副峰根部的不等邊三角形護石）
        rPos(0.31,  0.14, 0.064, 0.098,  0.24, true),
        rPos(0.47,  0.10, 0.056, 0.088,  0.18, false),
        rPos(0.58,  0.20, 0.054, 0.080, -0.20, false),
        rPos(0.75, -0.04, 0.062, 0.094, -0.24, true),
        // 前景草原捨石 Suteishi（半隱沒於寬闊前景迷你矮珍珠綠地毯中的點綴山石）
        rPos(0.16,  0.46, 0.045, 0.060,  0.16, true),
        rPos(0.68,  0.52, 0.040, 0.052, -0.18, true),
        rPos(0.84,  0.40, 0.042, 0.054, -0.15, true)
      ];

      // 2. 徹底移除沉木與大型闊葉附生草、移除後景雜色紅草，展現純粹青龍石與綠地毯！
      state.valleyWoods = [];
      state.stemClusters = [];
      state.epiphytes = [];

      // 3. 青龍石山腳散落的自然風化碎青龍石礫
      state.pebbles = [];
      for (let i = 0; i < 110; i++) {
        const anchorRock = state.rocks[i % state.rocks.length];
        const ang = i * 2.39996;
        const dist = anchorRock.rx * (0.65 + ((i * 19) % 60) / 100);
        const distZ = (anchorRock.rz || 55) * (0.65 + ((i * 23) % 65) / 100);
        const px = Math.max(tl + 18, Math.min(state.tankRight - 18, anchorRock.x + Math.cos(ang) * dist));
        const pz = Math.max(-hz + 18, Math.min(hz - 18, anchorRock.z + Math.sin(ang) * distZ));
        const py = App.getSubstrateY(px, pz) + 0.8;
        state.pebbles.push({
          x: px,
          y: py,
          z: pz,
          rx: 2.6 + (i % 4) * 1.7,
          ry: 1.5 + (i % 3) * 0.95,
          rot: Math.sin(i * 3.7) * 0.9,
          color: i % 2 === 0 ? 0x677275 : 0x828d90
        });
      }

      // 4. 全缸深邃草原滿鋪 1,320 簇一望無際的「迷你矮珍珠綠地毯 (Full Meadow Monte Carlo Carpet)」！
      state.carpetTufts = [];
      const cols = 44;
      const rows = 30;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const jx = Math.sin(idx * 12.9898) * 0.42;
          const jz = Math.cos(idx * 78.233) * 0.42;
          const nx = (c + 0.5 + jx) / cols;
          const nz = (r + 0.5 + jz) / rows;
          const px = tl + 14 + nx * (tw - 28);
          const pz = (-hz + 14) + nz * (state.tankDepth - 28);
          const py = App.getSubstrateY(px, pz);
          state.carpetTufts.push({
            x: px,
            y: py,
            z: pz,
            scale: 1.05 + (idx % 5) * 0.15,
            rot: (idx * 1.7) % (Math.PI * 2),
            shade: idx % 4
          });
        }
      }

      // 5. 山脊遠景輕柔搖曳的矮牛毛氈草帶（貼近深缸後景玻璃，不遮擋青龍主峰天際線）
      state.plants = [];
      const hairgrassClusters = [
        { x: tl + tw * 0.10, z: -hz * 0.80, count: 8, maxH: th * 0.28 },
        { x: tl + tw * 0.28, z: -hz * 0.84, count: 7, maxH: th * 0.24 },
        { x: tl + tw * 0.52, z: -hz * 0.86, count: 8, maxH: th * 0.25 },
        { x: tl + tw * 0.74, z: -hz * 0.84, count: 7, maxH: th * 0.24 },
        { x: tl + tw * 0.90, z: -hz * 0.80, count: 8, maxH: th * 0.28 }
      ];
      hairgrassClusters.forEach((cluster, ci) => {
        for (let i = 0; i < cluster.count; i++) {
          const bx = cluster.x + (i - cluster.count / 2) * 7.5;
          const bz = cluster.z + ((i % 3) - 1) * 10;
          state.plants.push({
            x: bx,
            y: App.getSubstrateY(bx, bz) + 4,
            z: bz,
            height: cluster.maxH * (0.68 + ((i * 37 + ci * 13) % 32) / 100),
            width: 3.8 + (i % 3) * 1.1,
            phase: ci * 1.1 + i * 0.62
          });
        }
      });
      return;
    }

    // =========================================================
    // 分支 C：③《黑岩山谷（Black Rock Valley）》
    //   左右兩座層理黑岩山（App.BlackRock 程序生成），中央綠草山谷往後延伸露出淺色背景，
    //   後景紅橙有莖草、岩縫莫絲、前景灰色碎石灘
    // =========================================================
    if (state.layoutStyle === 'blackrock') {
      // nx/zN：位置；wR/hR：寬高佔缸寬／缸高比例；dR：深度佔半缸深比例
      const bRock = (idx, nx, zN, wR, hR, dR, opt = {}) => {
        const x = tl + tw * nx;
        const z = zN * hz;
        const W = tw * wR;
        const H = th * hR;
        const D = hz * 2 * dR;
        // 底座埋到足跡內最低的地面以下，避免任何一角浮空
        let lowest = -Infinity;
        for (let k = 0; k < 9; k++) {
          const sx = k === 0 ? 0 : Math.cos(k * 0.785) * W * 0.42;
          const sz = k === 0 ? 0 : Math.sin(k * 0.785) * D * 0.42;
          lowest = Math.max(lowest, App.getSubstrateY(x + sx, Math.max(-hz, Math.min(hz, z + sz))));
        }
        const baseY = lowest + 2.5 + H * 0.02;
        const rot = opt.rot ?? ((idx * 1.37) % 1 - 0.5) * 0.9;
        const rk = {
          kind: 'black',
          idx,
          seed: 1000 + idx * 37,
          x, z, W, H, D,
          baseY,
          rot,
          cosR: Math.cos(rot),
          sinR: Math.sin(rot),
          taper: opt.taper ?? 0.7,
          peakX: opt.peakX ?? 0,
          dip: opt.dip ?? 0.08,
          layers: opt.layers ?? Math.max(4, Math.round(hR * 22)),
          jag: opt.jag ?? 0.8,
          moss: Boolean(opt.moss),
          // 以下為既有程式（落腳、碰撞、擺放避讓）使用的橢球近似，第 3 步會以實際網格取代
          y: baseY - H * 0.45,
          rx: W * 0.42,
          ry: H * 0.5,
          rz: D * 0.42,
          tilt: 0
        };
        // 實際形狀的高度場（落腳高度、碰撞、擺放避讓都以它為準）
        if (App.BlackRock) {
          const data = App.BlackRock.getRockData(rk);
          rk.field = data.field;
          rk.boundR = data.field.maxRim;
        }
        return rk;
      };

      let ri = 0;
      state.rocks = [
        // 左岩山（主山，峰頂偏左後方）
        bRock(ri++, 0.20, -0.22, 0.17, 0.50, 0.30, { taper: 0.82, peakX: 0.12, dip: 0.10, moss: true }),
        bRock(ri++, 0.09, -0.34, 0.12, 0.40, 0.26, { taper: 0.75, peakX: 0.18, dip: 0.12 }),
        bRock(ri++, 0.31, -0.08, 0.13, 0.34, 0.26, { taper: 0.72, peakX: -0.20, dip: -0.08, moss: true }),
        bRock(ri++, 0.07, -0.62, 0.10, 0.36, 0.22, { taper: 0.7, peakX: 0.15 }),
        bRock(ri++, 0.08, 0.04, 0.12, 0.28, 0.24, { taper: 0.6, peakX: 0.10, moss: true }),
        bRock(ri++, 0.25, 0.16, 0.15, 0.24, 0.26, { taper: 0.5, peakX: -0.05, dip: 0.05 }),
        bRock(ri++, 0.40, 0.06, 0.10, 0.20, 0.20, { taper: 0.62, peakX: -0.22, dip: -0.10, moss: true }),
        bRock(ri++, 0.15, 0.34, 0.12, 0.15, 0.22, { taper: 0.45, peakX: 0.05 }),
        bRock(ri++, 0.34, 0.30, 0.09, 0.11, 0.18, { taper: 0.5, peakX: -0.1 }),
        bRock(ri++, 0.45, 0.24, 0.055, 0.07, 0.12, { taper: 0.5 }),
        // 右岩山（副山，較矮、峰頂偏右）
        bRock(ri++, 0.77, -0.28, 0.14, 0.40, 0.28, { taper: 0.82, peakX: -0.14, dip: -0.10, moss: true }),
        bRock(ri++, 0.66, -0.10, 0.12, 0.29, 0.24, { taper: 0.7, peakX: 0.18, dip: 0.08 }),
        bRock(ri++, 0.89, -0.12, 0.12, 0.33, 0.24, { taper: 0.75, peakX: -0.12, moss: true }),
        bRock(ri++, 0.96, -0.55, 0.08, 0.30, 0.20, { taper: 0.7, peakX: -0.1 }),
        bRock(ri++, 0.74, 0.14, 0.14, 0.22, 0.26, { taper: 0.5, peakX: 0.05, moss: true }),
        bRock(ri++, 0.60, 0.20, 0.09, 0.14, 0.18, { taper: 0.6, peakX: 0.2, dip: 0.1 }),
        bRock(ri++, 0.91, 0.24, 0.11, 0.19, 0.22, { taper: 0.55, peakX: -0.1 }),
        bRock(ri++, 0.82, 0.40, 0.09, 0.11, 0.18, { taper: 0.45 }),
        bRock(ri++, 0.56, 0.36, 0.05, 0.06, 0.10, { taper: 0.5 }),
        // 前景碎石灘上的小岩塊
        bRock(ri++, 0.06, 0.58, 0.05, 0.06, 0.11, { taper: 0.55 }),
        bRock(ri++, 0.27, 0.62, 0.035, 0.04, 0.08, { taper: 0.5 }),
        bRock(ri++, 0.69, 0.60, 0.04, 0.045, 0.09, { taper: 0.5 }),
        bRock(ri++, 0.95, 0.60, 0.045, 0.05, 0.10, { taper: 0.55 })
      ];

      const insideRock = (px, pz, pad = 1) => state.rocks.some((r) => {
        const dx = (px - r.x) / (r.W * 0.5 * pad), dz = (pz - r.z) / (r.D * 0.5 * pad);
        return dx * dx + dz * dz < 1;
      });

      state.valleyWoods = [];
      state.epiphytes = [];

      // 碎石灘與岩腳的深灰碎石片
      state.pebbles = [];
      for (let i = 0; i < 120; i++) {
        const p1 = (Math.abs(Math.sin(i * 41.37 + 2.3)) * 1000) % 1;
        const p2 = (Math.abs(Math.sin(i * 17.91 + 7.1)) * 1000) % 1;
        const px = tl + 16 + p1 * (tw - 32);
        const pz = -hz * 0.2 + p2 * (hz * 1.12);
        if (insideRock(px, pz, 0.9)) continue;
        state.pebbles.push({
          x: px,
          y: App.getSubstrateY(px, pz) + 0.8,
          z: pz,
          rx: 1.8 + (i % 4) * 1.2,
          ry: 1.0 + (i % 3) * 0.7,
          rot: Math.sin(i * 3.7) * 0.9,
          color: i % 3 === 0 ? 0x3a3d40 : (i % 3 === 1 ? 0x2b2d2f : 0x55595c)
        });
      }

      // 中央草谷與岩縫間的矮草地毯；碎石灘上只零星點綴小草團
      state.carpetTufts = [];
      for (let i = 0; i < 1500; i++) {
        const p1 = (Math.abs(Math.sin(i * 12.9898 + 4.1)) * 1000) % 1;
        const p2 = (Math.abs(Math.sin(i * 78.233 + 9.7)) * 1000) % 1;
        const px = tl + 16 + p1 * (tw - 32);
        const pz = -hz * 0.92 + p2 * (hz * 1.82);
        if (insideRock(px, pz, 0.92)) continue;
        const sm = App.getSandMix(px, pz);
        if (sm > 0.3 && (i % 17) !== 0) continue;
        state.carpetTufts.push({
          x: px,
          y: App.getSubstrateY(px, pz),
          z: pz,
          scale: (0.85 + (i % 5) * 0.15) * (sm > 0.3 ? 0.8 : 1),
          rot: p1 * Math.PI * 2,
          shade: i % 4
        });
      }

      // 後景：左側紅橙、右側紅橙＋黃綠有莖草（被岩山遮住下半，只露出上段）
      state.stemClusters = [
        { x: tl + tw * 0.06, z: -hz * 0.86, count: 12, maxH: th * 0.58, palette: 'green'  },
        { x: tl + tw * 0.14, z: -hz * 0.80, count: 13, maxH: th * 0.62, palette: 'orange' },
        { x: tl + tw * 0.23, z: -hz * 0.84, count: 14, maxH: th * 0.66, palette: 'red'    },
        { x: tl + tw * 0.32, z: -hz * 0.78, count: 12, maxH: th * 0.56, palette: 'orange' },
        { x: tl + tw * 0.40, z: -hz * 0.86, count: 9,  maxH: th * 0.34, palette: 'green'  },
        { x: tl + tw * 0.62, z: -hz * 0.84, count: 10, maxH: th * 0.38, palette: 'green'  },
        { x: tl + tw * 0.70, z: -hz * 0.80, count: 13, maxH: th * 0.56, palette: 'red'    },
        { x: tl + tw * 0.78, z: -hz * 0.86, count: 13, maxH: th * 0.60, palette: 'orange' },
        { x: tl + tw * 0.87, z: -hz * 0.80, count: 12, maxH: th * 0.54, palette: 'green'  },
        { x: tl + tw * 0.94, z: -hz * 0.88, count: 11, maxH: th * 0.52, palette: 'red'    }
      ];

      // 左岩山與草谷交界、右岩山後側的細長黃綠草帶
      state.plants = [];
      const grassBands = [
        { x: tl + tw * 0.36, z: -hz * 0.40, count: 9, maxH: th * 0.22 },
        { x: tl + tw * 0.44, z: -hz * 0.60, count: 8, maxH: th * 0.20 },
        { x: tl + tw * 0.86, z: -hz * 0.42, count: 9, maxH: th * 0.24 }
      ];
      grassBands.forEach((cluster, ci) => {
        for (let i = 0; i < cluster.count; i++) {
          const bx = cluster.x + (i - cluster.count / 2) * 6.5;
          const bz = cluster.z + ((i % 3) - 1) * 9;
          state.plants.push({
            x: bx,
            y: App.getSubstrateY(bx, bz) + 4,
            z: bz,
            height: cluster.maxH * (0.68 + ((i * 37 + ci * 13) % 32) / 100),
            width: 3.6 + (i % 3) * 1.0,
            phase: ci * 1.3 + i * 0.58
          });
        }
      });
      return;
    }

    // =========================================================
    // 分支 B：① 凹型構圖《深山溪谷（Valley Forest）》
    // =========================================================
    state.rocks = [
      rPos(0.33, -0.18, 0.084, 0.128,  0.34, true),
      rPos(0.22,  0.18, 0.060, 0.086,  0.22, true),
      rPos(0.39,  0.34, 0.044, 0.058,  0.16, false),
      rPos(0.16,  0.52, 0.042, 0.052,  0.18, true),
      rPos(0.65, -0.22, 0.076, 0.112, -0.32, true),
      rPos(0.79,  0.14, 0.058, 0.080, -0.20, true),
      rPos(0.59,  0.28, 0.040, 0.052, -0.15, false),
      rPos(0.83,  0.48, 0.042, 0.054, -0.18, true),
      rPos(0.49, -0.74, 0.046, 0.070,  0.26, true),
      rPos(0.62, -0.78, 0.042, 0.064, -0.24, true)
    ];

    state.valleyWoods = [
      {
        side: 'left',
        x: tl + tw * 0.24,
        z: -hz * 0.16,
        y: App.getSubstrateY(tl + tw * 0.24, -hz * 0.16) + 6,
        scale: Math.min(1.22, Math.max(0.82, tw / 920))
      },
      {
        side: 'right',
        x: tl + tw * 0.76,
        z: -hz * 0.22,
        y: App.getSubstrateY(tl + tw * 0.76, -hz * 0.22) + 6,
        scale: Math.min(1.16, Math.max(0.78, tw / 940))
      }
    ];

    state.pebbles = [];
    for (let i = 0; i < 115; i++) {
      const z = (-hz + 20) + ((i * 53) % Math.max(40, state.tankDepth - 40));
      const riverC = App.getSandRiverCenter(z);
      const bankSide = i % 2 === 0 ? -1 : 1;
      const spread = (i % 10 < 7)
        ? bankSide * (tw * (0.034 + ((i * 17) % 58) / 1000))
        : ((i / 115) - 0.5) * (tw * 0.84);
      const px = Math.max(tl + 22, Math.min(state.tankRight - 22, riverC + spread));
      const py = App.getSubstrateY(px, z) + 1.0;
      const sandMix = App.getSandMix(px, z);
      state.pebbles.push({
        x: px,
        y: py,
        z,
        rx: sandMix > 0.2 ? 2.4 + (i % 4) * 1.5 : 3.0 + (i % 4) * 1.6,
        ry: 1.4 + (i % 3) * 0.9,
        rot: Math.sin(i * 3.7) * 0.9,
        color: sandMix > 0.2 ? (i % 2 === 0 ? 0x6b7578 : 0x869092) : (i % 2 === 0 ? 0x302d2a : 0x45413d)
      });
    }

    state.carpetTufts = [];
    for (let i = 0; i < 820; i++) {
      const p1 = (Math.abs(Math.sin(i * 12.9898 + 4.1)) * 1000) % 1;
      const p2 = (Math.abs(Math.sin(i * 78.233 + 9.7)) * 1000) % 1;
      const px = tl + 18 + p1 * (tw - 36);
      const pz = -hz * 0.42 + p2 * (hz * 1.35);
      const sandMix = App.getSandMix(px, pz);
      if (sandMix > 0.20) continue;
      const py = App.getSubstrateY(px, pz);
      state.carpetTufts.push({
        x: px,
        y: py,
        z: pz,
        scale: (0.92 + (i % 5) * 0.16) * (1 - sandMix * 0.45),
        rot: p1 * Math.PI * 2,
        shade: i % 4
      });
    }

    state.epiphytes = [
      { x: tl + tw * 0.30, z: -hz * 0.08, kind: 'anubias', scale: 1.08 },
      { x: tl + tw * 0.36, z:  hz * 0.10, kind: 'buce',    scale: 0.95 },
      { x: tl + tw * 0.20, z: -hz * 0.14, kind: 'anubias', scale: 1.12 },
      { x: tl + tw * 0.26, z:  hz * 0.26, kind: 'buce',    scale: 0.92 },
      { x: tl + tw * 0.62, z: -hz * 0.12, kind: 'anubias', scale: 1.05 },
      { x: tl + tw * 0.68, z:  hz * 0.08, kind: 'buce',    scale: 0.98 },
      { x: tl + tw * 0.77, z: -hz * 0.10, kind: 'anubias', scale: 1.08 },
      { x: tl + tw * 0.72, z:  hz * 0.24, kind: 'buce',    scale: 0.90 },
      { x: tl + tw * 0.48, z: -hz * 0.70, kind: 'buce',    scale: 0.85 },
      { x: tl + tw * 0.63, z: -hz * 0.72, kind: 'buce',    scale: 0.84 }
    ].map((e) => ({
      ...e,
      y: App.getSubstrateY(e.x, e.z) + 1
    }));

    // 前中後多層次厚實紅綠宮廷有莖水草森林（側面與鳥瞰視角亦呈現飽滿景深森林感！）
    state.stemClusters = [
      { x: tl + tw * 0.08, z: -hz * 0.82, count: 13, maxH: th * 0.56, palette: 'green' },
      { x: tl + tw * 0.14, z: -hz * 0.62, count: 12, maxH: th * 0.48, palette: 'green' },
      { x: tl + tw * 0.19, z: -hz * 0.80, count: 13, maxH: th * 0.52, palette: 'green' },
      { x: tl + tw * 0.25, z: -hz * 0.68, count: 14, maxH: th * 0.47, palette: 'red'   },
      { x: tl + tw * 0.31, z: -hz * 0.52, count: 11, maxH: th * 0.39, palette: 'orange'},
      { x: tl + tw * 0.35, z: -hz * 0.76, count: 12, maxH: th * 0.42, palette: 'red'   },
      { x: tl + tw * 0.41, z: -hz * 0.82, count: 9,  maxH: th * 0.26, palette: 'green' },
      { x: tl + tw * 0.65, z: -hz * 0.80, count: 10, maxH: th * 0.28, palette: 'orange'},
      { x: tl + tw * 0.69, z: -hz * 0.54, count: 11, maxH: th * 0.37, palette: 'orange'},
      { x: tl + tw * 0.74, z: -hz * 0.70, count: 14, maxH: th * 0.42, palette: 'red'   },
      { x: tl + tw * 0.80, z: -hz * 0.82, count: 13, maxH: th * 0.48, palette: 'red'   },
      { x: tl + tw * 0.85, z: -hz * 0.62, count: 12, maxH: th * 0.45, palette: 'green' },
      { x: tl + tw * 0.91, z: -hz * 0.82, count: 13, maxH: th * 0.53, palette: 'green' }
    ];

    state.plants = [];
    const ribbonClusters = [
      { x: tl + tw * 0.06, z: -hz * 0.74, count: 8, maxH: th * 0.52 },
      { x: tl + tw * 0.14, z: -hz * 0.48, count: 7, maxH: th * 0.42 },
      { x: tl + tw * 0.86, z: -hz * 0.48, count: 7, maxH: th * 0.42 },
      { x: tl + tw * 0.94, z: -hz * 0.74, count: 8, maxH: th * 0.50 }
    ];
    ribbonClusters.forEach((cluster, ci) => {
      for (let i = 0; i < cluster.count; i++) {
        const bx = cluster.x + (i - cluster.count / 2) * 8.0;
        const bz = cluster.z + ((i % 3) - 1) * 12;
        state.plants.push({
          x: bx,
          y: App.getSubstrateY(bx, bz) + 5,
          z: bz,
          height: cluster.maxH * (0.68 + ((i * 37 + ci * 13) % 32) / 100),
          width: 5.2 + (i % 3) * 1.6,
          phase: ci * 1.1 + i * 0.62
        });
      }
    });
  };
})();
