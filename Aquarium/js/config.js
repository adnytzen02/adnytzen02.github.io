(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});

  App.STORAGE_KEY = 'ada_lush_aquascape_v3_0';

  // 系統設定「減少動態」：ada3d.js 依此關掉滑鼠視差與巡遊搖擺、切換視角改成直接切過去
  // （改系統設定時即時生效；Node 測試環境沒有 matchMedia，視為未開啟）
  App.reducedMotion = false;
  if (typeof window.matchMedia === 'function') {
    const rmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    App.reducedMotion = rmQuery.matches;
    const onRmChange = () => { App.reducedMotion = rmQuery.matches; };
    if (rmQuery.addEventListener) rmQuery.addEventListener('change', onRmChange);
    else if (rmQuery.addListener) rmQuery.addListener(onRmChange);
  }
  // 舊版存檔鍵：讀檔時若新鍵無資料，會自動沿用並搬移到新鍵
  App.LEGACY_STORAGE_KEYS = ['ada_lush_aquascape_v3_4_0'];
  App.MAX_SHRIMPS = 32;
  App.MAX_PELLETS = 28;
  App.MAX_DECORATIONS = 22;

  App.LAYOUT_STYLES = ['valley', 'iwagumi', 'blackrock', 'nebula'];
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
      nextTip: '切換構圖：④ 星河花樹',
      toast: '已切換為《黑岩山谷》：左右兩座層理黑岩山夾出中央草谷，後景紅橙有莖草、前景碎石灘',
      resetTitle: '重新翻缸為《黑岩山谷》初始構圖？',
      resetDesc: '將恢復「左右層理黑岩山 + 中央綠草山谷 + 後景紅橙有莖草 + 前景碎石灘」初始構圖與初始觀賞蝦。'
    },
    nebula: {
      id: 'nebula',
      en: 'NATURE AQUARIUM · NEBULA BLOSSOM TREE',
      zh: '星河花樹 · 夜櫻流木缸',
      shortName: '星河花樹',
      nextTip: '切換構圖：① 深山溪谷',
      toast: '已切換為《星河花樹》：C 形拱木與流木小樹長滿粉色樹葉，粉色落葉在水中緩緩飄落，後景換成星空星雲',
      resetTitle: '重新翻缸為《星河花樹》初始構圖？',
      resetDesc: '將恢復「C 形拱木與粉葉小盆景樹 + 三株粉葉小樹 + 飄落的粉色落葉 + 苔石與卵石點綴 + 白砂小徑 + 矮珍珠草坡 + 星空星雲背景」初始構圖與初始觀賞蝦。'
    },
    blank: {
      id: 'blank',
      en: 'NATURE AQUARIUM · BLANK CANVAS',
      zh: '空白缸 · 自由造景',
      shortName: '空白缸',
      nextTip: '切換構圖：① 深山溪谷',
      toast: '已切換為《空白缸》：只有平整的底床，石頭、流木、水草都由你決定',
      resetTitle: '重新翻缸為《空白缸》？',
      resetDesc: '將清空所有石頭、流木與水草，只留下平整的底床與初始觀賞蝦。'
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
      tag: 'Atyopsis moluccensis · 木紋／金背網球蝦 · 傘狀濾食扇',
      dotColor: '#8a4a2e',
      speed: 28,
      // 成體約 6–10cm（臺灣原生附刺約 8cm、摩鹿加木紋可達 10cm），顯著大於一般米蝦
      sizeRange: [1.90, 2.28]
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
      blackrock: null,
      nebula: null
    },
    mode: 'observe',
    viewMode: 'front',
    cruiseOn: false,
    lightMode: 'solar',
    deskMode: 'walnut',
    // 缸型：'smart' 智能缸（ABS 底座、上蓋與前緣螢幕、缸外過濾器、自動餵食器）| 'rimless' 無框裸缸
    tankStyle: 'smart',
    lidRoom: 0, // 智能缸上蓋在缸頂上方預留的高度（syncTankMetrics 計算）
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
    // 智能缸：缸頂往下讓出上蓋的高度（畫面取景不變，上蓋才不會被頂部資訊列蓋住）
    state.lidRoom = state.tankStyle === 'smart' ? Math.round(Math.max(40, Math.min(68, h * 0.072))) : 0;
    state.tankTop = Math.max(46, h * 0.105) + state.lidRoom;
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
    if (state.layoutStyle === 'blank') {
      return tl + tw * 0.5;
    }
    if (state.layoutStyle === 'nebula') {
      // 《星河花樹》：白砂小徑從右前方彎向花樹後方
      const hzN = Math.max(80, state.halfDepth || 220);
      const zN = Math.max(-1, Math.min(1, z / hzN));
      return tl + tw * (0.625 + zN * 0.075 + Math.sin(zN * 2.3 + 0.4) * 0.028);
    }
    const hz = Math.max(80, state.halfDepth || 220);
    const zNorm = Math.max(-1, Math.min(1, z / hz));
    const curve = 0.512 - zNorm * 0.062 + Math.sin(zNorm * 2.65 + 0.3) * 0.042;
    return tl + tw * curve;
  };

  App.getSandMix = function getSandMix(x, z = 0) {
    // 《青龍石山岳（Iwagumi）》全缸為連綿不絕的黑土綠地毯草原，不鋪設白砂河道
    if (state.layoutStyle === 'iwagumi' || state.layoutStyle === 'blank') {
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
    // 《星河花樹》的小徑比溪谷窄，往後收成一條細線，看起來更深遠
    const halfWidth = state.layoutStyle === 'nebula'
      ? tw * (0.012 + Math.pow(depth01, 1.35) * 0.072)
      : tw * (0.024 + Math.pow(depth01, 1.22) * 0.102);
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

    if (state.layoutStyle === 'blank') {
      // 《空白缸》：平整底床，往後微微升高（前低後高的基本鋪法），加一點自然起伏
      const rearRiseB = Math.pow(rearFactor, 1.2) * (th * 0.09);
      const rollB = Math.sin(nx * Math.PI * 2.6 + zNorm * 1.9) * (th * 0.006);
      return tb - th * 0.05 - rearRiseB - rollB;
    }

    if (state.layoutStyle === 'nebula') {
      // 《星河花樹》：花樹站在中央偏左的小丘上，後景緩升；右後方一道矮坡，白砂小徑略低於草坡
      const g2n = (cx, cz, sx, sz) => {
        const dx = (nx - cx) / sx, dz = (zNorm - cz) / sz;
        return Math.exp(-(dx * dx + dz * dz));
      };
      const treeKnoll = g2n(0.36, -0.12, 0.22, 0.62) * (th * 0.085);
      const rightBank = g2n(0.88, -0.34, 0.16, 0.58) * (th * 0.055);
      const leftBank = g2n(0.06, -0.40, 0.12, 0.60) * (th * 0.04);
      const rearRiseN = Math.pow(rearFactor, 1.4) * (th * 0.082);
      const pathDip = App.getSandMix(x, z) * (th * 0.012);
      const rollN = Math.sin(nx * Math.PI * 4.2 + zNorm * 2.2) * (th * 0.006);
      return tb - th * 0.05 - treeKnoll - rightBank - leftBank - rearRiseN - rollN + pathDip;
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
      // 換到石頭的局部座標（石頭可水平旋轉）
      const cR = rock.cosR ?? 1, sR = rock.sinR ?? 0;
      const wdx = x - rock.x, wdz = z - rkz;
      const lx = wdx * cR - wdz * sR;
      const lz = wdx * sR + wdz * cR;
      const reach = Math.max(rx, rz) + rock.rx * 0.6 + 8;
      if (wdx * wdx + wdz * wdz > reach * reach) continue;

      const dz = -lz;
      if (Math.abs(dz) < rz) {
        const dx = lx - tiltShiftX;
        if (Math.abs(dx) < rx) {
          const radial2 = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
          if (radial2 < 1.0) {
            const rockTop = rock.y - Math.sqrt(Math.max(0, 1 - radial2)) * peakH;
            if (rockTop - 3.5 < bestY) bestY = rockTop - 3.5;
          }
        }
      }

      // 主副三尊石的側翼岩脊副峰棲高（以 flank 屬性判斷，刪掉其他石頭也不會移位）
      if (rock.flank) {
        const sideSign = (rock.tilt || 0) >= 0 ? -1 : 1;
        const frx = rock.rx * 0.62;
        const frz = Math.min(rock.rx, rock.ry) * 0.60;
        const fPeak = rock.ry * 0.52;
        const fdx = lx - sideSign * rock.rx * 0.38, fdz = 6 - lz;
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
        const sc = d.scale || 1.0;
        const rx = (d.type === 'seiryu' ? 35 : 27) * sc;
        const rz = (d.type === 'seiryu' ? 26 : 19) * sc;
        // 造景石可水平旋轉：換到石頭的局部座標
        const wdx = x - d.x, wdz = z - App.getDecorZ(d);
        const cD = Math.cos(d.rot || 0), sD = Math.sin(d.rot || 0);
        const dx = wdx * cD - wdz * sD;
        const dz = -(wdx * sD + wdz * cD);
        if (Math.abs(dz) > rz) continue;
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

  // ---------- 《星河花樹》花樹流木骨架 ----------
  // 區域座標：原點在樹根、y 往上、x 已乘上方向（side 'left' → 樹冠往右延伸）；單位同主景流木，最後乘上 vw.scale。
  // 繪製（nebula.js）、碰撞膠囊（physics.js）、米蝦攀爬（下方 getValleyWoodBranchPoint）共用這一份，三者永遠對得上。
  //   branches：{ key, pts, r0, r1, maxU, phys }，phys = false 的細枝只畫、不碰撞
  //   blooms：花團橢球 { x, y, z, r }（花團不碰撞，米蝦可以穿過花叢）
  // 高度 H 是樹根到水面的距離：s ≥ 1 時樹冠貼齊水面下方；s < 1 時整棵等比例縮小
  const _treeCache = new Map();
  App.getBlossomTreeSkeleton = function getBlossomTreeSkeleton(vw) {
    const sc = vw.scale || 1;
    const waterTop2D = state.tankTop + (state.tankBottom - state.tankTop) * 0.058;
    const fit = Math.min(1, vw.s || 1);
    // 直立的高缸（手機直式）不讓樹長成細長的棒棒糖：區域高度最多 600，樹冠停在水中段
    const H = Math.round(Math.max(150, Math.min(600, ((vw.y - waterTop2D) * fit) / sc)));
    const d = vw.side === 'right' ? -1 : 1;
    const arch = vw.shape === 'arch';
    const key = H * 4 + (d > 0 ? 1 : 0) + (arch ? 2 : 0);
    const hit = _treeCache.get(vw.id);
    if (hit && hit.key === key) return hit.data;

    const P = (x, y, z) => [x * d, y, z];
    const data = arch ? archTreeSkeleton(H, d, P) : blossomTreeSkeleton(H, d, P);
    if (_treeCache.size > 32) _treeCache.clear();
    _treeCache.set(vw.id, { key, data });
    return data;
  };

  // 碰撞用的取樣點：沿著和攀爬相同的 Catmull-Rom 曲線，每段控制點之間取 2 段，膠囊才貼得住彎曲的枝幹
  function finishSkeleton(H, R0, d, branches, blooms) {
    for (const b of branches) {
      if (!b.phys) continue;
      const m = (b.pts.length - 1) * 2;
      b.samples = [];
      for (let k = 0; k <= m; k++) {
        const u = k / m;
        const e = evalCatmullRom3D(b.pts, u);
        b.samples.push([e.x, e.y, e.z, b.r0 + (b.r1 - b.r0) * Math.pow(u, 0.82)]);
      }
    }
    const byKey = {};
    for (const b of branches) byKey[b.key] = b;
    return { H, R0, dir: d, branches, byKey, blooms };
  }
  // minU：攀爬的起點（盤根從樹幹中心長出，前段埋在樹幹裡）；deco：沿枝條另外長粉色羽葉（'flower' 大葉團、'leaf' 盆景小葉團，名稱沿用舊版）
  const treeBranch = (k, pts, r0, r1, maxU, phys = true, minU = 0.1, deco = null) => ({ key: k, pts, r0, r1, maxU, minU, phys, deco });

  // 參考圖造型（shape: 'arch'）：C 形拱木＋拱下斜倚的流木與一株粉葉小盆景樹
  function archTreeSkeleton(H, d, P) {
    const br = treeBranch;
    const branches = [
      // C 形拱木：粗壯樹頭往左後仰，往上拱成弧頂，再往右彎下、末端朝下（蝦可一路爬上拱頂，或倒掛在拱下）
      br('main', [P(0, -6, 0), P(-22, H * 0.16, 4), P(-30, H * 0.36, 2), P(-14, H * 0.56, -2),
        P(30, H * 0.70, -6), P(96, H * 0.75, -8), P(160, H * 0.68, -6), P(196, H * 0.54, -2)], 30, 7, 0.95, true, 0.1, 'flower'),
      // 斜倚流木：從拱木右下方的底床往左上斜靠，頂端停在 C 形開口裡
      br('reach', [P(168, -8, 24), P(140, H * 0.12, 20), P(106, H * 0.25, 16), P(74, H * 0.36, 12)], 16, 6, 0.9),
      // 小盆景樹的細幹：從斜倚流木上段長出，S 形往上
      br('sky', [P(92, H * 0.30, 15), P(100, H * 0.38, 17), P(90, H * 0.45, 18), P(102, H * 0.52, 17)], 3.8, 1.4, 0.9, true, 0.2),
      // 盤根與底床上橫躺的根塊
      br('root', [P(2, 9, 2), P(20, -2, 32), P(38, -12, 52)], 10, 2.4, 0.86, true, 0.35),
      br('root2', [P(-2, 9, -2), P(-40, -3, 12), P(-68, -12, 22)], 9.5, 2.4, 0.86, true, 0.35),
      br('root3', [P(34, -4, 40), P(66, 4, 46), P(100, -2, 42), P(126, -8, 36)], 8, 4, 0.9),
      br('root4', [P(166, 0, 24), P(184, -6, 38), P(198, -12, 48)], 11, 3, 0.86, true, 0.45),
      // 拱身左上的斷枝殘樁、盆景樹的細枝（只畫不碰撞）
      br('spur', [P(-14, H * 0.56, -2), P(-34, H * 0.64, -2), P(-42, H * 0.68, -4)], 5, 1.6, 0.9, false),
      br('b1', [P(90, H * 0.45, 18), P(72, H * 0.49, 20), P(58, H * 0.50, 22)], 1.6, 0.5, 0.9, false, 0.1, 'leaf'),
      br('b2', [P(98, H * 0.48, 17), P(118, H * 0.51, 18), P(134, H * 0.52, 20)], 1.5, 0.5, 0.9, false, 0.1, 'leaf'),
      br('b3', [P(102, H * 0.52, 17), P(96, H * 0.57, 17), P(100, H * 0.60, 17)], 1.4, 0.5, 0.9, false, 0.1, 'leaf')
    ];
    const R0 = Math.max(18, Math.min(60, H * 0.12));
    // kind：'flower' 大葉團、'leaf' 盆景平展小葉團（全部是粉色羽狀樹葉）；flat：橢球的高度比例
    const bl = (x, y, z, k, kind, flat) => ({ x: x * d, y, z, r: R0 * k, kind, flat });
    const blooms = [
      // 粉色葉團貼著拱身一路長（參考圖裡莫絲的位置），扁平、不遮住拱形
      bl(-32, H * 0.44, 4, 0.45, 'flower', 0.5), bl(-18, H * 0.60, 0, 0.55, 'flower', 0.45),
      bl(24, H * 0.74, -4, 0.6, 'flower', 0.42), bl(70, H * 0.79, -6, 0.62, 'flower', 0.4),
      bl(124, H * 0.78, -6, 0.6, 'flower', 0.4), bl(170, H * 0.70, -4, 0.55, 'flower', 0.45),
      bl(198, H * 0.55, 0, 0.5, 'flower', 0.55), bl(-40, H * 0.69, -2, 0.35, 'flower', 0.5),
      // 小盆景樹的粉色羽狀葉團：一層層往兩側平展
      bl(60, H * 0.52, 22, 0.5, 'leaf', 0.4), bl(84, H * 0.55, 20, 0.6, 'leaf', 0.4),
      bl(110, H * 0.55, 19, 0.58, 'leaf', 0.4), bl(134, H * 0.55, 21, 0.5, 'leaf', 0.4),
      bl(98, H * 0.61, 18, 0.55, 'leaf', 0.42), bl(76, H * 0.60, 19, 0.38, 'leaf', 0.4),
      bl(120, H * 0.62, 18, 0.4, 'leaf', 0.4)
    ];
    return finishSkeleton(H, R0, d, branches, blooms);
  }

  // 原本的開展花樹（shape 未設定；後景與前景的小花樹、「花樹流木」按鈕放的樹）
  function blossomTreeSkeleton(H, d, P) {
    const fork = P(5, H * 0.47, -4);
    // minU：攀爬的起點；盤根從樹幹中心長出，前三成埋在樹幹裡，蝦要從露出來的地方開始爬
    const br = (k, pts, r0, r1, maxU, phys = true, minU = 0.1) =>
      treeBranch(k, pts, r0, r1, maxU, phys, minU, phys && !k.startsWith('root') && k !== 'main' && k !== 'front' ? 'flower' : (phys ? null : 'flower'));
    const branches = [
      // 主幹：微 S 形往上，在 0.47H 處分岔
      br('main', [P(0, -6, 0), P(9, H * 0.17, 5), P(-5, H * 0.33, 2), fork], 18, 10, 0.94),
      // 低垂長橫枝：伸向白砂小徑上方，米蝦最常在這裡倒掛刷藻
      br('reach', [P(-3, H * 0.34, 2), P(54, H * 0.42, 20), P(118, H * 0.49, 30), P(184, H * 0.48, 16)], 8.2, 1.8, 0.9),
      br('sky', [fork, P(16, H * 0.61, -14), P(2, H * 0.74, -28), P(20, H * 0.83, -36)], 7.6, 1.7, 0.86),
      br('left', [fork, P(-48, H * 0.57, 8), P(-110, H * 0.65, 16), P(-162, H * 0.63, 4)], 8.4, 1.8, 0.9),
      br('back', [fork, P(46, H * 0.59, -24), P(94, H * 0.69, -46), P(136, H * 0.71, -58)], 6.6, 1.5, 0.88),
      br('front', [P(-2, H * 0.39, 2), P(-28, H * 0.46, 28), P(-56, H * 0.51, 44)], 5.2, 1.4, 0.88),
      // 三條抓地盤根
      br('root', [P(2, 10, 2), P(12, -2, 32), P(20, -12, 58)], 7.4, 1.8, 0.86, true, 0.3),
      br('root2', [P(-2, 9, -1), P(-36, -3, 14), P(-64, -12, 24)], 7.0, 1.8, 0.86, true, 0.3),
      br('root3', [P(2, 8, -3), P(32, -3, -22), P(58, -12, -34)], 6.6, 1.6, 0.86, true, 0.3),
      // 撐住花團的細枝（只畫不碰撞）
      br('t1', [P(-110, H * 0.65, 16), P(-136, H * 0.72, 30), P(-148, H * 0.76, 36)], 2.8, 0.6, 0.9, false),
      br('t2', [P(-78, H * 0.61, 12), P(-94, H * 0.69, -8), P(-102, H * 0.74, -16)], 2.6, 0.6, 0.9, false),
      br('t3', [P(118, H * 0.49, 30), P(138, H * 0.56, 44), P(150, H * 0.60, 50)], 2.6, 0.6, 0.9, false),
      br('t4', [P(80, H * 0.45, 24), P(94, H * 0.54, 8), P(102, H * 0.59, 0)], 2.4, 0.6, 0.9, false),
      br('t5', [P(2, H * 0.74, -28), P(-26, H * 0.80, -22), P(-38, H * 0.83, -18)], 2.4, 0.6, 0.9, false),
      br('t6', [P(94, H * 0.69, -46), P(110, H * 0.77, -30), P(118, H * 0.81, -24)], 2.4, 0.6, 0.9, false),
      br('t7', [fork, P(30, H * 0.59, 18), P(44, H * 0.67, 26)], 3.0, 0.7, 0.9, false),
      br('t8', [P(-48, H * 0.57, 8), P(-60, H * 0.66, 30), P(-66, H * 0.70, 40)], 2.4, 0.6, 0.9, false)
    ];
    const R0 = Math.max(26, Math.min(60, H * 0.12));
    const bl = (x, y, z, k) => ({ x: x * d, y, z, r: R0 * k, kind: 'flower', flat: 0.7 });
    const blooms = [
      bl(-156, H * 0.69, 12, 1.0), bl(-100, H * 0.74, -6, 1.1), bl(-46, H * 0.77, 16, 1.0),
      bl(4, H * 0.82, -24, 1.25), bl(60, H * 0.79, -14, 1.15), bl(116, H * 0.78, -34, 1.05),
      bl(148, H * 0.61, 42, 0.95), bl(182, H * 0.53, 18, 0.72), bl(94, H * 0.59, 6, 0.82),
      bl(-62, H * 0.55, 42, 0.72), bl(40, H * 0.69, 26, 0.88), bl(-20, H * 0.68, -30, 0.9)
    ];
    return finishSkeleton(H, R0, d, branches, blooms);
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

    let pts, r0, r1, maxU = 0.88, minU = 0.10;
    if (vw.form === 'tree') {
      // 花樹：同一組枝幹名稱（main／reach／sky／root）對應到花樹的主幹、低垂橫枝、上揚枝與前盤根
      const tb = App.getBlossomTreeSkeleton(vw).byKey;
      const b = tb[branchKey] || tb.main;
      pts = b.pts; r0 = b.r0; r1 = b.r1; maxU = b.maxU; minU = b.minU;
    } else if (branchKey === 'reach') {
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

    const u = Math.max(minU, Math.min(maxU, t));
    const res = evalCatmullRom3D(pts, u);
    const rBranch = (r0 + (r1 - r0) * Math.pow(u, 0.82)) * sc;

    let wx = vw.x + res.x * sc;
    const centerY2D = vw.y - res.y * sc;
    let wz = vw.z + res.z * sc;
    // 正爬時步足爪尖踩在樹皮上表面；倒掛時身體翻轉 180° 爪尖精準扣住樹枝下緣！
    let wy = underSide ? (centerY2D + rBranch + 4.8) : (centerY2D - rBranch - 1.8);
    if (vw.form === 'tree') {
      // 花樹的主幹幾乎直立，只往上偏移會埋進樹幹裡：改沿「垂直於枝幹」的方向，
      // 正爬往上前方、倒掛往下前方偏移，蝦貼在樹皮表面，從正面也看得到
      const tl = Math.hypot(res.tx, res.ty, res.tz) || 1;
      const tx = res.tx / tl, ty = res.ty / tl, tz = res.tz / tl;
      const uy = underSide ? -1 : 1, uz = underSide ? 0.3 : 0.55;
      const dp = uy * ty + uz * tz;
      let nx = -dp * tx, ny = uy - dp * ty, nz = uz - dp * tz;
      const nl = Math.hypot(nx, ny, nz);
      if (nl < 0.15) { nx = 0; ny = 0; nz = 1; } else { nx /= nl; ny /= nl; nz /= nl; }
      const off = rBranch + (underSide ? 4.8 : 1.8);
      wx += nx * off;
      wz += nz * off;
      wy = centerY2D - ny * off;
    }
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
      scale: Math.max(0.68, Math.min(1.48, (typeof opts.scale === 'number' && isFinite(opts.scale)) ? opts.scale : (0.94 + Math.random() * 0.18))),
      flip: opts.flip === -1 ? -1 : 1,
      // 水平旋轉（弧度）與高度倍率（只有水草叢會用到；1 = 原始高度）
      rot: typeof opts.rot === 'number' && isFinite(opts.rot) ? opts.rot : 0,
      h: typeof opts.h === 'number' && isFinite(opts.h) ? Math.max(0.5, Math.min(1.8, opts.h)) : 1,
      seed: typeof opts.seed === 'number' && isFinite(opts.seed) ? opts.seed : (Math.random() * 100),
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

    // 空白缸：沒有預設造景，全部由使用者自己放
    if (style === 'blank') return;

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

    if (style === 'nebula') {
      // ④《星河花樹》：樹根前一團莫絲、小徑右側鹿角苔球、左前景一團莫絲
      state.decorations.push(
        App.createDecoration('moss',   { x: tl + tw * 0.33, z:  hz * 0.22, scale: 0.88, flip: 1,  seed: 93 }),
        App.createDecoration('riccia', { x: tl + tw * 0.80, z:  hz * 0.06, scale: 0.92, flip: -1, seed: 97 }),
        App.createDecoration('moss',   { x: tl + tw * 0.12, z:  hz * 0.30, scale: 0.80, flip: 1,  seed: 101 })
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

  // =========================================================
  // 自由造景：造景資料（state.scape）是主景的唯一資料來源
  //   - 位置、尺寸都存成「缸寬／缸高／半缸深」的比例，視窗縮放後重新產生也不會遺失編輯
  //   - 每件主景（石頭、黑岩、大流木、有莖草叢、細葉草叢）都有 id、rot（水平旋轉）、s（縮放）
  //   - buildAquascapeData()：造景資料 → 實際物件（state.rocks 等）→ 重新產生碎石、草毯、附生草
  // 旋轉方向與 three.js 的 rotation.y 相同：
  //   世界 = 中心 + (lx·cos + lz·sin, −lx·sin + lz·cos)；局部 = (dx·cos − dz·sin, dx·sin + dz·cos)
  // =========================================================
  App.SCAPE_BASES = ['valley', 'iwagumi', 'blackrock', 'nebula', 'blank'];

  // 局部座標（相對物件中心、未旋轉）轉成世界座標；out 重複使用，避免熱路徑配置
  App.rotateOffset = function rotateOffset(lx, lz, cosR, sinR, out) {
    out.x = lx * cosR + lz * sinR;
    out.z = -lx * sinR + lz * cosR;
    return out;
  };
  const _rotTmp = { x: 0, z: 0 };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round3 = (v) => Math.round(v * 1000) / 1000;

  // ---------- 範本：四種地基的初始主景（全部用比例表示） ----------
  function templateScape(base) {
    const sc = { v: 2, base, nextId: 1, rocks: [], woods: [], stems: [], grass: [] };
    const nid = (p) => `${p}${sc.nextId++}`;
    const stone = (x, z, rx, ry, tilt, moss, extra = {}) => sc.rocks.push({
      id: nid('r'), k: 'stone', x, z, rx, ry, tilt, moss, rot: 0, s: 1, seed: sc.rocks.length, ...extra
    });
    const stem = (x, z, n, h, pal) => sc.stems.push({ id: nid('p'), x, z, n, h, pal, s: 1 });
    const grass = (kind, x, z, n, h) => sc.grass.push({ id: nid('g'), kind, x, z, n, h, s: 1 });

    if (base === 'iwagumi') {
      stone(0.39, -0.18, 0.118, 0.258,  0.38, true, { flank: true });
      stone(0.64, -0.26, 0.095, 0.192, -0.32, true, { flank: true });
      stone(0.23, -0.32, 0.078, 0.146,  0.28, true, { flank: true });
      stone(0.49, -0.52, 0.068, 0.118,  0.22, true);
      stone(0.31,  0.14, 0.064, 0.098,  0.24, true);
      stone(0.47,  0.10, 0.056, 0.088,  0.18, false);
      stone(0.58,  0.20, 0.054, 0.080, -0.20, false);
      stone(0.75, -0.04, 0.062, 0.094, -0.24, true);
      stone(0.16,  0.46, 0.045, 0.060,  0.16, true);
      stone(0.68,  0.52, 0.040, 0.052, -0.18, true);
      stone(0.84,  0.40, 0.042, 0.054, -0.15, true);
      grass('hair', 0.10, -0.80, 8, 0.28);
      grass('hair', 0.28, -0.84, 7, 0.24);
      grass('hair', 0.52, -0.86, 8, 0.25);
      grass('hair', 0.74, -0.84, 7, 0.24);
      grass('hair', 0.90, -0.80, 8, 0.28);
      return sc;
    }

    if (base === 'blackrock') {
      let ri = 0;
      const bRock = (x, z, w, h, d, opt = {}) => {
        const idx = ri++;
        sc.rocks.push({
          id: nid('r'), k: 'black', x, z, w, h, d,
          rot: opt.rot ?? ((idx * 1.37) % 1 - 0.5) * 0.9,
          s: 1,
          taper: opt.taper ?? 0.7,
          peakX: opt.peakX ?? 0,
          dip: opt.dip ?? 0.08,
          layers: opt.layers ?? Math.max(4, Math.round(h * 22)),
          jag: opt.jag ?? 0.8,
          moss: Boolean(opt.moss),
          seed: 1000 + idx * 37
        });
      };
      // 左岩山（主山，峰頂偏左後方）
      bRock(0.20, -0.22, 0.17, 0.50, 0.30, { taper: 0.82, peakX: 0.12, dip: 0.10, moss: true });
      bRock(0.09, -0.34, 0.12, 0.40, 0.26, { taper: 0.75, peakX: 0.18, dip: 0.12 });
      bRock(0.31, -0.08, 0.13, 0.34, 0.26, { taper: 0.72, peakX: -0.20, dip: -0.08, moss: true });
      bRock(0.07, -0.62, 0.10, 0.36, 0.22, { taper: 0.7, peakX: 0.15 });
      bRock(0.08, 0.04, 0.12, 0.28, 0.24, { taper: 0.6, peakX: 0.10, moss: true });
      bRock(0.25, 0.16, 0.15, 0.24, 0.26, { taper: 0.5, peakX: -0.05, dip: 0.05 });
      bRock(0.40, 0.06, 0.10, 0.20, 0.20, { taper: 0.62, peakX: -0.22, dip: -0.10, moss: true });
      bRock(0.15, 0.34, 0.12, 0.15, 0.22, { taper: 0.45, peakX: 0.05 });
      bRock(0.34, 0.30, 0.09, 0.11, 0.18, { taper: 0.5, peakX: -0.1 });
      bRock(0.45, 0.24, 0.055, 0.07, 0.12, { taper: 0.5 });
      // 右岩山（副山，較矮、峰頂偏右）
      bRock(0.77, -0.28, 0.14, 0.40, 0.28, { taper: 0.82, peakX: -0.14, dip: -0.10, moss: true });
      bRock(0.66, -0.10, 0.12, 0.29, 0.24, { taper: 0.7, peakX: 0.18, dip: 0.08 });
      bRock(0.89, -0.12, 0.12, 0.33, 0.24, { taper: 0.75, peakX: -0.12, moss: true });
      bRock(0.96, -0.55, 0.08, 0.30, 0.20, { taper: 0.7, peakX: -0.1 });
      bRock(0.74, 0.14, 0.14, 0.22, 0.26, { taper: 0.5, peakX: 0.05, moss: true });
      bRock(0.60, 0.20, 0.09, 0.14, 0.18, { taper: 0.6, peakX: 0.2, dip: 0.1 });
      bRock(0.91, 0.24, 0.11, 0.19, 0.22, { taper: 0.55, peakX: -0.1 });
      bRock(0.82, 0.40, 0.09, 0.11, 0.18, { taper: 0.45 });
      bRock(0.56, 0.36, 0.05, 0.06, 0.10, { taper: 0.5 });
      // 前景碎石灘上的小岩塊
      bRock(0.06, 0.58, 0.05, 0.06, 0.11, { taper: 0.55 });
      bRock(0.27, 0.62, 0.035, 0.04, 0.08, { taper: 0.5 });
      bRock(0.69, 0.60, 0.04, 0.045, 0.09, { taper: 0.5 });
      bRock(0.95, 0.60, 0.045, 0.05, 0.10, { taper: 0.55 });
      // 後景：左側紅橙、右側紅橙＋黃綠有莖草（被岩山遮住下半，只露出上段）
      stem(0.06, -0.86, 12, 0.58, 'green');
      stem(0.14, -0.80, 13, 0.62, 'orange');
      stem(0.23, -0.84, 14, 0.66, 'red');
      stem(0.32, -0.78, 12, 0.56, 'orange');
      stem(0.40, -0.86, 9, 0.34, 'green');
      stem(0.62, -0.84, 10, 0.38, 'green');
      stem(0.70, -0.80, 13, 0.56, 'red');
      stem(0.78, -0.86, 13, 0.60, 'orange');
      stem(0.87, -0.80, 12, 0.54, 'green');
      stem(0.94, -0.88, 11, 0.52, 'red');
      // 左岩山與草谷交界、右岩山後側的細長黃綠草帶
      grass('band', 0.36, -0.40, 9, 0.22);
      grass('band', 0.44, -0.60, 8, 0.20);
      grass('band', 0.86, -0.42, 9, 0.24);
      return sc;
    }

    if (base === 'nebula') {
      // ④《星河花樹》：中央偏左小丘上一株主花樹，後景左右各一株小花樹拉出遠近，右前方一株迷你花樹；
      // 後景刻意留空，讓星空星雲透出來
      sc.woods.push({ id: nid('w'), form: 'tree', shape: 'arch', side: 'left', x: 0.34, z: -0.12, rot: 0, s: 1 });
      sc.woods.push({ id: nid('w'), form: 'tree', side: 'right', x: 0.81, z: -0.56, rot: 0.32, s: 0.62 });
      sc.woods.push({ id: nid('w'), form: 'tree', side: 'left', x: 0.15, z: -0.64, rot: -0.35, s: 0.5 });
      sc.woods.push({ id: nid('w'), form: 'tree', side: 'right', x: 0.86, z: 0.32, rot: 0.5, s: 0.4 });
      // 主花樹樹根旁的苔石，讓樹看起來「站」在丘上
      stone(0.27, 0.10, 0.046, 0.058, 0.24, true);
      stone(0.45, 0.14, 0.036, 0.044, -0.20, true);
      stone(0.21, -0.30, 0.042, 0.060, 0.30, true);
      stone(0.31, -0.01, 0.028, 0.034, 0.20, true);
      stone(0.42, -0.05, 0.026, 0.030, -0.30, false, { lava: true });
      // 後景小花樹腳下的石頭
      stone(0.77, -0.46, 0.040, 0.052, -0.22, true);
      stone(0.90, -0.62, 0.032, 0.044, 0.26, true);
      stone(0.21, -0.56, 0.030, 0.040, 0.20, true);
      stone(0.08, -0.50, 0.026, 0.034, -0.15, false);
      // 小徑兩側的矮石與迷你花樹的底石
      stone(0.78, 0.38, 0.044, 0.052, -0.18, true);
      stone(0.94, 0.20, 0.034, 0.040, 0.22, true);
      stone(0.90, -0.22, 0.058, 0.084, -0.26, true);
      stone(0.55, 0.52, 0.030, 0.034, 0.12, false);
      stone(0.70, 0.08, 0.026, 0.030, -0.10, false);
      // 前景靠玻璃的小卵石點綴（夾一兩顆火山石增加色彩）
      stone(0.07, 0.74, 0.022, 0.022, 0.05, false);
      stone(0.17, 0.82, 0.018, 0.020, -0.10, false, { lava: true });
      stone(0.39, 0.78, 0.022, 0.022, 0.08, false);
      stone(0.47, 0.86, 0.016, 0.020, -0.06, false);
      stone(0.64, 0.80, 0.024, 0.024, 0.10, false);
      stone(0.73, 0.88, 0.016, 0.020, 0.00, false, { lava: true });
      stone(0.95, 0.76, 0.020, 0.022, -0.08, false);
      // 只有低矮的細葉草，高度不超過缸高兩成，不擋住星空
      grass('hair', 0.07, -0.78, 8, 0.16);
      grass('hair', 0.27, -0.86, 7, 0.14);
      grass('band', 0.62, -0.74, 8, 0.18);
      grass('hair', 0.97, -0.44, 6, 0.14);
      grass('hair', 0.71, -0.88, 6, 0.12);
      // 右後角一叢矮紅草，呼應樹冠的粉色
      stem(0.95, -0.86, 8, 0.24, 'red');
      return sc;
    }

    if (base === 'blank') {
      // 空白缸：只有底床，從零開始造景
      return sc;
    }

    // ①《深山溪谷》
    stone(0.33, -0.18, 0.084, 0.128,  0.34, true);
    stone(0.22,  0.18, 0.060, 0.086,  0.22, true);
    stone(0.39,  0.34, 0.044, 0.058,  0.16, false);
    stone(0.16,  0.52, 0.042, 0.052,  0.18, true);
    stone(0.65, -0.22, 0.076, 0.112, -0.32, true);
    stone(0.79,  0.14, 0.058, 0.080, -0.20, true);
    stone(0.59,  0.28, 0.040, 0.052, -0.15, false);
    stone(0.83,  0.48, 0.042, 0.054, -0.18, true);
    // 後景兩顆石頭上附生小榕（附生草跟著石頭移動）
    stone(0.49, -0.74, 0.046, 0.070,  0.26, true, { epi: [{ dx: -0.01, dz: 0.04, kind: 'buce', scale: 0.85 }] });
    stone(0.62, -0.78, 0.042, 0.064, -0.24, true, { epi: [{ dx: 0.01, dz: 0.06, kind: 'buce', scale: 0.84 }] });
    // 兩側高聳破水流木；附生的榕與水榕以相對位置記錄，流木移動、旋轉時一起跟著走
    sc.woods.push({
      id: nid('w'), side: 'left', x: 0.24, z: -0.16, rot: 0, s: 1,
      epi: [
        { dx: 0.06, dz: 0.08, kind: 'anubias', scale: 1.08 },
        { dx: 0.12, dz: 0.26, kind: 'buce', scale: 0.95 },
        { dx: -0.04, dz: 0.02, kind: 'anubias', scale: 1.12 },
        { dx: 0.02, dz: 0.42, kind: 'buce', scale: 0.92 }
      ]
    });
    sc.woods.push({
      id: nid('w'), side: 'right', x: 0.76, z: -0.22, rot: 0, s: 1,
      epi: [
        { dx: -0.14, dz: 0.10, kind: 'anubias', scale: 1.05 },
        { dx: -0.08, dz: 0.30, kind: 'buce', scale: 0.98 },
        { dx: 0.01, dz: 0.12, kind: 'anubias', scale: 1.08 },
        { dx: -0.04, dz: 0.46, kind: 'buce', scale: 0.90 }
      ]
    });
    stem(0.08, -0.82, 13, 0.56, 'green');
    stem(0.14, -0.62, 12, 0.48, 'green');
    stem(0.19, -0.80, 13, 0.52, 'green');
    stem(0.25, -0.68, 14, 0.47, 'red');
    stem(0.31, -0.52, 11, 0.39, 'orange');
    stem(0.35, -0.76, 12, 0.42, 'red');
    stem(0.41, -0.82, 9, 0.26, 'green');
    stem(0.65, -0.80, 10, 0.28, 'orange');
    stem(0.69, -0.54, 11, 0.37, 'orange');
    stem(0.74, -0.70, 14, 0.42, 'red');
    stem(0.80, -0.82, 13, 0.48, 'red');
    stem(0.85, -0.62, 12, 0.45, 'green');
    stem(0.91, -0.82, 13, 0.53, 'green');
    grass('ribbon', 0.06, -0.74, 8, 0.52);
    grass('ribbon', 0.14, -0.48, 7, 0.42);
    grass('ribbon', 0.86, -0.48, 7, 0.42);
    grass('ribbon', 0.94, -0.74, 8, 0.50);
    return sc;
  }
  App.templateScape = templateScape;

  // 三種細葉草叢的排列參數（間距、前後錯落、葉寬、離地高度）
  const GRASS_KIND = {
    hair:   { gap: 7.5, zJit: 10, w0: 3.8, wStep: 1.1, lift: 4, phaseK: 1.1, phaseI: 0.62 },
    band:   { gap: 6.5, zJit: 9,  w0: 3.6, wStep: 1.0, lift: 4, phaseK: 1.3, phaseI: 0.58 },
    ribbon: { gap: 8.0, zJit: 12, w0: 5.2, wStep: 1.6, lift: 5, phaseK: 1.1, phaseI: 0.62 }
  };
  App.GRASS_KIND = GRASS_KIND;
  App.STEM_PALETTES = ['green', 'red', 'orange'];

  // ---------- 造景資料 → 實際物件 ----------
  // 每個函式回傳一個新的物件（像素單位）；拖曳時用 Object.assign 更新既有物件即可
  App.materializeRock = function materializeRock(sp) {
    const tl = state.tankLeft;
    const tw = state.tankRight - state.tankLeft;
    const th = state.tankBottom - state.tankTop;
    const hz = state.halfDepth || 220;
    const hzLim = hz - 6;
    const x = tl + tw * sp.x;
    const z = clamp(sp.z * hz, -hzLim, hzLim);
    const s = sp.s || 1;
    const rot = sp.rot || 0;
    if (sp.k === 'black') {
      const W = tw * sp.w * s;
      const H = th * sp.h * s;
      const D = hz * 2 * sp.d * s;
      // 底座埋到足跡內最低的地面以下，避免任何一角浮空
      let lowest = -Infinity;
      for (let k = 0; k < 9; k++) {
        const sx = k === 0 ? 0 : Math.cos(k * 0.785) * W * 0.42;
        const sz = k === 0 ? 0 : Math.sin(k * 0.785) * D * 0.42;
        App.rotateOffset(sx, sz, Math.cos(rot), Math.sin(rot), _rotTmp);
        lowest = Math.max(lowest, App.getSubstrateY(x + _rotTmp.x, clamp(z + _rotTmp.z, -hz, hz)));
      }
      const baseY = lowest + 2.5 + H * 0.02;
      const rk = {
        id: sp.id,
        kind: 'black',
        idx: sp.seed,
        seed: sp.seed,
        x, z, W, H, D,
        baseY,
        rot,
        cosR: Math.cos(rot),
        sinR: Math.sin(rot),
        taper: sp.taper,
        peakX: sp.peakX,
        dip: sp.dip,
        layers: sp.layers,
        jag: sp.jag,
        moss: Boolean(sp.moss),
        // 既有程式（落腳、碰撞、擺放避讓）使用的橢球近似
        y: baseY - H * 0.45,
        rx: W * 0.42,
        ry: H * 0.5,
        rz: D * 0.42,
        tilt: 0,
        s
      };
      // 實際形狀的高度場（落腳高度、碰撞、擺放避讓都以它為準；依形狀參數快取）
      if (App.BlackRock) {
        const data = App.BlackRock.getRockData(rk);
        rk.field = data.field;
        rk.boundR = data.field.maxRim;
      }
      return rk;
    }
    const rx = Math.min(135, tw * sp.rx) * s;
    const ry = Math.min(148, th * sp.ry) * s;
    return {
      id: sp.id,
      kind: 'stone',
      x,
      z,
      y: App.getSubstrateY(x, z) + 8,
      rx,
      ry,
      rz: Math.min(rx * 0.92, hz * 0.48 * s),
      tilt: sp.tilt || 0,
      moss: Boolean(sp.moss),
      flank: Boolean(sp.flank),
      lava: Boolean(sp.lava), // 火山石（只換外觀，碰撞與青龍石相同）
      seed: sp.seed || 0,
      rot,
      cosR: Math.cos(rot),
      sinR: Math.sin(rot),
      s
    };
  };

  App.materializeWood = function materializeWood(sp) {
    const tl = state.tankLeft;
    const tw = state.tankRight - state.tankLeft;
    const hz = state.halfDepth || 220;
    const x = tl + tw * sp.x;
    const z = clamp(sp.z * hz, -(hz - 20), hz - 20);
    const isTree = sp.form === 'tree';
    // 花樹的樹冠很寬：窄螢幕時允許縮得更小，樹冠才不會穿出側玻璃
    const baseScale = isTree
      ? Math.min(1.2, Math.max(0.36, tw / 1000))
      : (sp.side === 'left'
        ? Math.min(1.22, Math.max(0.82, tw / 920))
        : Math.min(1.16, Math.max(0.78, tw / 940)));
    const rot = sp.rot || 0;
    return {
      id: sp.id,
      ...(isTree ? { form: 'tree' } : {}),
      ...(isTree && sp.shape === 'arch' ? { shape: 'arch' } : {}),
      side: sp.side === 'right' ? 'right' : 'left',
      x,
      z,
      y: App.getSubstrateY(x, z) + 6,
      scale: baseScale * (sp.s || 1),
      rot,
      cosR: Math.cos(rot),
      sinR: Math.sin(rot),
      s: sp.s || 1
    };
  };

  App.materializeStem = function materializeStem(sp) {
    const tl = state.tankLeft;
    const tw = state.tankRight - state.tankLeft;
    const th = state.tankBottom - state.tankTop;
    const hz = state.halfDepth || 220;
    return {
      id: sp.id,
      x: tl + tw * sp.x,
      z: clamp(sp.z * hz, -(hz - 12), hz - 12),
      count: Math.max(3, Math.min(24, Math.round(sp.n))),
      maxH: th * sp.h,
      palette: App.STEM_PALETTES.includes(sp.pal) ? sp.pal : 'green'
    };
  };

  App.materializeGrass = function materializeGrass(sp) {
    const tl = state.tankLeft;
    const tw = state.tankRight - state.tankLeft;
    const th = state.tankBottom - state.tankTop;
    const hz = state.halfDepth || 220;
    return {
      id: sp.id,
      kind: GRASS_KIND[sp.kind] ? sp.kind : 'hair',
      x: tl + tw * sp.x,
      z: clamp(sp.z * hz, -(hz - 12), hz - 12),
      count: Math.max(3, Math.min(20, Math.round(sp.n))),
      maxH: th * sp.h
    };
  };

  // 確認造景資料格式正確；不正確的項目直接略過（分享連結、舊存檔都會經過這裡）
  App.sanitizeScape = function sanitizeScape(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const base = App.SCAPE_BASES.includes(raw.base) ? raw.base : null;
    if (!base) return null;
    const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d);
    const id = (v, p, i) => (typeof v === 'string' && /^[a-z]\d{1,6}$/.test(v) ? v : `${p}${900 + i}`);
    const out = { v: 2, base, nextId: 1, rocks: [], woods: [], stems: [], grass: [] };
    const seen = new Set();
    const uniq = (v, p, i) => { let k = id(v, p, i); while (seen.has(k)) k = `${p}${900 + (++i)}`; seen.add(k); return k; };
    const epiList = (arr) => (Array.isArray(arr) ? arr.slice(0, 6).map((e) => ({
      dx: num(e && e.dx, -0.5, 0.5, 0), dz: num(e && e.dz, -1, 1, 0),
      kind: e && e.kind === 'anubias' ? 'anubias' : 'buce', scale: num(e && e.scale, 0.5, 1.6, 1)
    })) : undefined);
    (Array.isArray(raw.rocks) ? raw.rocks : []).slice(0, App.MAX_HARDSCAPE_ROCKS).forEach((r, i) => {
      if (!r || (r.k !== 'stone' && r.k !== 'black')) return;
      const common = {
        id: uniq(r.id, 'r', i), k: r.k,
        x: num(r.x, 0.02, 0.98, 0.5), z: num(r.z, -0.98, 0.98, 0),
        rot: num(r.rot, -Math.PI * 4, Math.PI * 4, 0), s: num(r.s, 0.5, 1.8, 1),
        moss: Boolean(r.moss), seed: num(r.seed, 0, 99999, i)
      };
      if (r.k === 'black') {
        out.rocks.push({
          ...common,
          w: num(r.w, 0.02, 0.3, 0.1), h: num(r.h, 0.02, 0.7, 0.2), d: num(r.d, 0.04, 0.4, 0.2),
          taper: num(r.taper, 0.2, 1, 0.7), peakX: num(r.peakX, -0.4, 0.4, 0), dip: num(r.dip, -0.3, 0.3, 0.08),
          layers: Math.round(num(r.layers, 3, 20, 6)), jag: num(r.jag, 0, 1.5, 0.8)
        });
      } else {
        const e = epiList(r.epi);
        out.rocks.push({
          ...common,
          rx: num(r.rx, 0.02, 0.2, 0.06), ry: num(r.ry, 0.02, 0.35, 0.1), tilt: num(r.tilt, -0.8, 0.8, 0),
          flank: Boolean(r.flank), ...(r.lava === true ? { lava: true } : {}), ...(e ? { epi: e } : {})
        });
      }
    });
    (Array.isArray(raw.woods) ? raw.woods : []).slice(0, App.MAX_HERO_WOODS).forEach((w, i) => {
      if (!w) return;
      const e = epiList(w.epi);
      out.woods.push({
        id: uniq(w.id, 'w', i), side: w.side === 'right' ? 'right' : 'left',
        ...(w.form === 'tree' ? { form: 'tree' } : {}),
        ...(w.form === 'tree' && w.shape === 'arch' ? { shape: 'arch' } : {}),
        x: num(w.x, 0.05, 0.95, 0.5), z: num(w.z, -0.9, 0.9, 0),
        rot: num(w.rot, -Math.PI * 4, Math.PI * 4, 0), s: num(w.s, 0.6, 1.4, 1), ...(e ? { epi: e } : {})
      });
    });
    (Array.isArray(raw.stems) ? raw.stems : []).slice(0, App.MAX_PLANT_CLUSTERS).forEach((p, i) => {
      if (!p) return;
      out.stems.push({
        id: uniq(p.id, 'p', i), x: num(p.x, 0.03, 0.97, 0.5), z: num(p.z, -0.95, 0.95, -0.7),
        n: Math.round(num(p.n, 3, 24, 12)), h: num(p.h, 0.08, 0.85, 0.45),
        pal: App.STEM_PALETTES.includes(p.pal) ? p.pal : 'green', s: 1
      });
    });
    (Array.isArray(raw.grass) ? raw.grass : []).slice(0, App.MAX_PLANT_CLUSTERS).forEach((g, i) => {
      if (!g) return;
      out.grass.push({
        id: uniq(g.id, 'g', i), kind: GRASS_KIND[g.kind] ? g.kind : 'hair',
        x: num(g.x, 0.03, 0.97, 0.5), z: num(g.z, -0.95, 0.95, -0.7),
        n: Math.round(num(g.n, 3, 20, 8)), h: num(g.h, 0.06, 0.8, 0.3), s: 1
      });
    });
    // 新增物件的 id 從現有最大號碼往後編
    let maxN = 0;
    seen.forEach((k) => { maxN = Math.max(maxN, Number(k.slice(1)) || 0); });
    out.nextId = Math.min(999999, Math.max(Number(raw.nextId) || 1, maxN + 1));
    return out;
  };

  App.MAX_HARDSCAPE_ROCKS = 40;
  App.MAX_HERO_WOODS = 6;
  App.MAX_PLANT_CLUSTERS = 24;

  // 依目前的造景資料，重新產生所有主景物件
  App.materializeScape = function materializeScape(sc) {
    state.rocks = sc.rocks.map(App.materializeRock);
    state.valleyWoods = sc.woods.map(App.materializeWood);
    state.stemClusters = sc.stems.map(App.materializeStem);
    state.grassClusters = sc.grass.map(App.materializeGrass);
  };

  // 物件的近似足跡半徑（擺放避讓、碎石與草毯排除範圍用）
  App.getHardscapeRadius = function getHardscapeRadius(obj, kind) {
    if (kind === 'rock') {
      if (obj.field) return obj.field.maxRim;
      return Math.max(obj.rx, obj.rz || obj.rx) * (obj.flank ? 1.2 : 1.05);
    }
    if (kind === 'wood') return 62 * (obj.scale || 1);
    return 0;
  };

  // 點是否在石頭底下（已考慮旋轉）；pad < 1 會讓範圍略小
  function insideAnyRock(px, pz, pad) {
    for (const r of state.rocks) {
      const dx = px - r.x, dz = pz - r.z;
      const c = r.cosR ?? 1, s = r.sinR ?? 0;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const ax = (r.W ? r.W * 0.5 : r.rx * 1.05) * pad;
      const az = (r.D ? r.D * 0.5 : (r.rz || r.rx) * 1.05) * pad;
      if ((lx * lx) / (ax * ax) + (lz * lz) / (az * az) < 1) return true;
    }
    return false;
  }

  // ---------- 由主景衍生的細節：碎石、前景草毯、附生草、細葉草葉片 ----------
  App.rebuildDerivedScape = function rebuildDerivedScape() {
    const tl = state.tankLeft;
    const tw = state.tankRight - state.tankLeft;
    const th = state.tankBottom - state.tankTop;
    const hz = state.halfDepth || 220;
    const style = state.layoutStyle;

    // 1. 碎石
    state.pebbles = [];
    if (style === 'valley' || style === 'nebula') {
      for (let i = 0; i < 115; i++) {
        const z = (-hz + 20) + ((i * 53) % Math.max(40, state.tankDepth - 40));
        const riverC = App.getSandRiverCenter(z);
        const bankSide = i % 2 === 0 ? -1 : 1;
        const spread = (i % 10 < 7)
          ? bankSide * (tw * (0.034 + ((i * 17) % 58) / 1000))
          : ((i / 115) - 0.5) * (tw * 0.84);
        const px = Math.max(tl + 22, Math.min(state.tankRight - 22, riverC + spread));
        const sandMix = App.getSandMix(px, z);
        state.pebbles.push({
          x: px,
          y: App.getSubstrateY(px, z) + 1.0,
          z,
          rx: sandMix > 0.2 ? 2.4 + (i % 4) * 1.5 : 3.0 + (i % 4) * 1.6,
          ry: 1.4 + (i % 3) * 0.9,
          rot: Math.sin(i * 3.7) * 0.9,
          color: sandMix > 0.2 ? (i % 2 === 0 ? 0x6b7578 : 0x869092) : (i % 2 === 0 ? 0x302d2a : 0x45413d)
        });
      }
    } else if (style === 'blackrock') {
      for (let i = 0; i < 120; i++) {
        const p1 = (Math.abs(Math.sin(i * 41.37 + 2.3)) * 1000) % 1;
        const p2 = (Math.abs(Math.sin(i * 17.91 + 7.1)) * 1000) % 1;
        const px = tl + 16 + p1 * (tw - 32);
        const pz = -hz * 0.2 + p2 * (hz * 1.12);
        if (insideAnyRock(px, pz, 0.9)) continue;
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
    } else if (state.rocks.length) {
      // 青龍石山岳、空白缸：石頭山腳散落的風化碎石（跟著石頭走）
      for (let i = 0; i < 110; i++) {
        const anchorRock = state.rocks[i % state.rocks.length];
        const ang = i * 2.39996;
        const ar = anchorRock.W ? anchorRock.W * 0.5 : anchorRock.rx;
        const az = anchorRock.D ? anchorRock.D * 0.5 : (anchorRock.rz || 55);
        const dist = ar * (0.65 + ((i * 19) % 60) / 100);
        const distZ = az * (0.65 + ((i * 23) % 65) / 100);
        const px = Math.max(tl + 18, Math.min(state.tankRight - 18, anchorRock.x + Math.cos(ang) * dist));
        const pz = Math.max(-hz + 18, Math.min(hz - 18, anchorRock.z + Math.sin(ang) * distZ));
        state.pebbles.push({
          x: px,
          y: App.getSubstrateY(px, pz) + 0.8,
          z: pz,
          rx: 2.6 + (i % 4) * 1.7,
          ry: 1.5 + (i % 3) * 0.95,
          rot: Math.sin(i * 3.7) * 0.9,
          color: i % 2 === 0 ? 0x677275 : 0x828d90
        });
      }
    }

    // 2. 前景草毯
    state.carpetTufts = [];
    if (style === 'iwagumi') {
      // 全缸深邃草原滿鋪迷你矮珍珠綠地毯
      const cols = 44;
      const rows = 30;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const jx = Math.sin(idx * 12.9898) * 0.42;
          const jz = Math.cos(idx * 78.233) * 0.42;
          const px = tl + 14 + ((c + 0.5 + jx) / cols) * (tw - 28);
          const pz = (-hz + 14) + ((r + 0.5 + jz) / rows) * (state.tankDepth - 28);
          state.carpetTufts.push({
            x: px,
            y: App.getSubstrateY(px, pz),
            z: pz,
            scale: 1.05 + (idx % 5) * 0.15,
            rot: (idx * 1.7) % (Math.PI * 2),
            shade: idx % 4
          });
        }
      }
    } else if (style === 'blackrock') {
      for (let i = 0; i < 1500; i++) {
        const p1 = (Math.abs(Math.sin(i * 12.9898 + 4.1)) * 1000) % 1;
        const p2 = (Math.abs(Math.sin(i * 78.233 + 9.7)) * 1000) % 1;
        const px = tl + 16 + p1 * (tw - 32);
        const pz = -hz * 0.92 + p2 * (hz * 1.82);
        if (insideAnyRock(px, pz, 0.92)) continue;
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
    } else if (style === 'nebula') {
      // 《星河花樹》：前中景鋪滿矮珍珠，避開白砂小徑、石頭與樹根
      const trees = (state.valleyWoods || []).filter((w) => w.form === 'tree');
      for (let i = 0; i < 1100; i++) {
        const p1 = (Math.abs(Math.sin(i * 12.9898 + 2.7)) * 1000) % 1;
        const p2 = (Math.abs(Math.sin(i * 78.233 + 5.3)) * 1000) % 1;
        const px = tl + 16 + p1 * (tw - 32);
        const pz = -hz * 0.62 + p2 * (hz * 1.55);
        const sandMix = App.getSandMix(px, pz);
        if (sandMix > 0.22) continue;
        if (insideAnyRock(px, pz, 0.95)) continue;
        let nearRoot = false;
        for (const t of trees) {
          if (Math.hypot(px - t.x, pz - t.z) < 26 * t.scale) { nearRoot = true; break; }
        }
        if (nearRoot) continue;
        state.carpetTufts.push({
          x: px,
          y: App.getSubstrateY(px, pz),
          z: pz,
          scale: (0.9 + (i % 5) * 0.15) * (1 - sandMix * 0.45),
          rot: p1 * Math.PI * 2,
          shade: i % 4
        });
      }
    } else if (style === 'valley') {
      for (let i = 0; i < 820; i++) {
        const p1 = (Math.abs(Math.sin(i * 12.9898 + 4.1)) * 1000) % 1;
        const p2 = (Math.abs(Math.sin(i * 78.233 + 9.7)) * 1000) % 1;
        const px = tl + 18 + p1 * (tw - 36);
        const pz = -hz * 0.42 + p2 * (hz * 1.35);
        const sandMix = App.getSandMix(px, pz);
        if (sandMix > 0.20) continue;
        state.carpetTufts.push({
          x: px,
          y: App.getSubstrateY(px, pz),
          z: pz,
          scale: (0.92 + (i % 5) * 0.16) * (1 - sandMix * 0.45),
          rot: p1 * Math.PI * 2,
          shade: i % 4
        });
      }
    }

    // 3. 附生草（榕、水榕）：跟著所屬的流木或石頭一起移動、旋轉
    state.epiphytes = [];
    const pushEpi = (host, list) => {
      if (!list) return;
      const c = host.cosR ?? 1, s = host.sinR ?? 0;
      for (const e of list) {
        App.rotateOffset(e.dx * tw, e.dz * hz, c, s, _rotTmp);
        const ex = clamp(host.x + _rotTmp.x, tl + 12, state.tankRight - 12);
        const ez = clamp(host.z + _rotTmp.z, -hz + 12, hz - 12);
        state.epiphytes.push({ x: ex, z: ez, y: App.getSubstrateY(ex, ez) + 1, kind: e.kind, scale: e.scale });
      }
    };
    const sc = state.scape;
    if (sc) {
      sc.woods.forEach((sp, i) => { if (state.valleyWoods[i]) pushEpi(state.valleyWoods[i], sp.epi); });
      sc.rocks.forEach((sp, i) => { if (state.rocks[i]) pushEpi(state.rocks[i], sp.epi); });
    }

    // 4. 細葉草叢（牛毛氈、草帶、帶狀草）展開成一片片葉子
    state.plants = [];
    (state.grassClusters || []).forEach((cluster, ci) => {
      const K = GRASS_KIND[cluster.kind] || GRASS_KIND.hair;
      for (let i = 0; i < cluster.count; i++) {
        const bx = cluster.x + (i - cluster.count / 2) * K.gap;
        const bz = cluster.z + ((i % 3) - 1) * K.zJit;
        state.plants.push({
          x: bx,
          y: App.getSubstrateY(bx, bz) + K.lift,
          z: bz,
          height: cluster.maxH * (0.68 + ((i * 37 + ci * 13) % 32) / 100),
          width: K.w0 + (i % 3) * K.wStep,
          phase: ci * K.phaseK + i * K.phaseI,
          clusterId: cluster.id
        });
      }
    });
    void th;
  };

  // ---------- 旋轉與高度：套用到既有的停棲點函式 ----------
  // 原本的函式算出「未旋轉」的點，這裡再繞物件中心旋轉位置與切線方向（就地修改回傳物件，不另外配置）
  function rotateResult(r, cx, cz, rot) {
    if (!r || !rot) return r;
    const c = Math.cos(rot), s = Math.sin(rot);
    const ox = r.x - cx, oz = r.z - cz;
    r.x = cx + ox * c + oz * s;
    r.z = cz - ox * s + oz * c;
    if (typeof r.tx === 'number') {
      const tx = r.tx, tz = r.tz || 0;
      r.tx = tx * c + tz * s;
      r.tz = -tx * s + tz * c;
    }
    if (typeof r.dx === 'number' && typeof r.dz === 'number') {
      const dx = r.dx, dz = r.dz;
      r.dx = dx * c + dz * s;
      r.dz = -dx * s + dz * c;
    }
    return r;
  }
  App.rotateResult = rotateResult;

  const _origValleyWoodPoint = App.getValleyWoodBranchPoint;
  App.getValleyWoodBranchPoint = function getValleyWoodBranchPointRot(woodIdx, branchKey, t, underSide) {
    const r = _origValleyWoodPoint(woodIdx, branchKey, t, underSide);
    const vw = state.valleyWoods && state.valleyWoods[woodIdx];
    return vw ? rotateResult(r, vw.x, vw.z, vw.rot) : r;
  };
  const _origWoodSurface = App.getWoodSurfacePoint;
  App.getWoodSurfacePoint = function getWoodSurfacePointRot(d, t, part, mossIdx, underSide) {
    return rotateResult(_origWoodSurface(d, t, part, mossIdx, underSide), d.x, App.getDecorZ(d), d.rot);
  };
  const _origMossMound = App.getMossMoundPoint;
  App.getMossMoundPoint = function getMossMoundPointRot(d, uAngle, vElev, zLayer, underHang) {
    return rotateResult(_origMossMound(d, uAngle, vElev, zLayer, underHang), d.x, App.getDecorZ(d), d.rot);
  };
  const _origMossCave = App.getMossCavePoint;
  App.getMossCavePoint = function getMossCavePointRot(d, part, t) {
    return rotateResult(_origMossCave(d, part, t), d.x, App.getDecorZ(d), d.rot);
  };
  const _origPlantLeaf = App.getPlantLeafPoint;
  App.getPlantLeafPoint = function getPlantLeafPointRot(target, t, isInverted) {
    const r = _origPlantLeaf(target, t, isInverted);
    if (!r || !target || target.kind === 'epiphyte' || typeof target.decorId === 'undefined') return r;
    let d = null;
    for (let i = 0; i < state.decorations.length; i++) {
      if (state.decorations[i].id === target.decorId) { d = state.decorations[i]; break; }
    }
    if (!d) return r;
    // 水草叢可拉高、剪短：葉面高度跟著等比例變化
    const h = d.h || 1;
    if (h !== 1) {
      const baseY = d.y - (d.settleY || 0);
      r.y = baseY - (baseY - r.y) * h;
      if (typeof r.dy === 'number') r.dy *= h;
    }
    return rotateResult(r, d.x, App.getDecorZ(d), d.rot);
  };

  // 依據造景資料建構主景；沒有造景資料或地基不同時，改用範本
  App.buildAquascapeData = function buildAquascapeData() {
    App.syncTankMetrics();
    if (!state.scape || state.scape.base !== state.layoutStyle) {
      state.scape = templateScape(state.layoutStyle);
    }
    App.materializeScape(state.scape);
    App.rebuildDerivedScape();
  };
})();
