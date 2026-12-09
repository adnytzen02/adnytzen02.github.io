(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});
  const {
    state,
    SPECIES,
    SPECIES_KEYS,
    CRYSTAL_GRADES,
    LAYOUT_STYLES,
    LAYOUT_THEMES,
    VIEW_MODES,
    VIEW_PRESETS,
    LIGHT_MODES,
    LIGHT_THEMES,
    DECOR_META,
    SoundEngine,
    PhysicsEngine,
    Ada3DEngine,
    Shrimp
  } = App;

  const backdropCanvas = document.getElementById('studioBackdropCanvas');
  const backdropCtx = backdropCanvas.getContext('2d');
  const canvas3D = document.getElementById('ada3DCanvas');
  const hudCanvas = document.getElementById('hudOverlayCanvas');
  const hudCtx = hudCanvas.getContext('2d');
  const tankFrame = document.getElementById('tankFrame');

  const brandEnText = document.getElementById('brandEnText');
  const brandZhText = document.getElementById('brandZhText');
  const shrimpCountEl = document.getElementById('shrimpCount');
  const decorCountEl = document.getElementById('decorCount');
  const shrimpMaxEl = document.getElementById('shrimpMax');
  const decorMaxEl = document.getElementById('decorMax');
  const avgHungerEl = document.getElementById('avgHunger');
  const lensSpecText = document.getElementById('lensSpecText');
  const macroViewfinder = document.getElementById('macroViewfinder');
  const vfReadout = document.getElementById('vfReadout');

  const modeFeedBtn = document.getElementById('modeFeedBtn');
  const modeTapBtn = document.getElementById('modeTapBtn');
  const modeDecorBtn = document.getElementById('modeDecorBtn');
  const addShrimpBtn = document.getElementById('addShrimpBtn');
  const viewBtn = document.getElementById('viewBtn');
  const cruiseBtn = document.getElementById('cruiseBtn');
  const lightBtn = document.getElementById('lightBtn');
  const settingsToggleBtn = document.getElementById('settingsToggleBtn');
  // 底部操作列：換水（打開換水面板）、手機的「更多」（打開觀看小面板）
  const orbDock = document.getElementById('orbDock');
  const waterBtn = document.getElementById('waterBtn');
  const waterBadge = document.getElementById('waterBadge');
  const waterPanel = document.getElementById('waterPanel');
  const waterPanelNo3 = document.getElementById('waterPanelNo3');
  const waterPanelTier = document.getElementById('waterPanelTier');
  const waterPanelLast = document.getElementById('waterPanelLast');
  const dockMoreBtn = document.getElementById('dockMoreBtn');

  const decorPanel = document.getElementById('decorPanel');
  const presetValleyBtn = document.getElementById('presetValleyBtn');
  const presetIwagumiBtn = document.getElementById('presetIwagumiBtn');
  const presetBlackrockBtn = document.getElementById('presetBlackrockBtn');
  const presetNebulaBtn = document.getElementById('presetNebulaBtn');
  const addSeiryuDecorBtn = document.getElementById('addSeiryuDecorBtn');
  const addCaveDecorBtn = document.getElementById('addCaveDecorBtn');
  const addRedPlantDecorBtn = document.getElementById('addRedPlantDecorBtn');
  const addMossDecorBtn = document.getElementById('addMossDecorBtn');
  const addRicciaDecorBtn = document.getElementById('addRicciaDecorBtn');
  const addJavaFernDecorBtn = document.getElementById('addJavaFernDecorBtn');
  const addPlantDecorBtn = document.getElementById('addPlantDecorBtn');
  const addWoodDecorBtn = document.getElementById('addWoodDecorBtn');
  const addShellDecorBtn = document.getElementById('addShellDecorBtn');
  const flipDecorBtn = document.getElementById('flipDecorBtn');
  const deleteDecorBtn = document.getElementById('deleteDecorBtn');
  // 自由造景編輯器的工具按鈕（舊版 HTML 沒有時為 null，程式會略過）
  const rotLeftBtn = document.getElementById('rotLeftBtn');
  const rotRightBtn = document.getElementById('rotRightBtn');
  const scaleDownBtn = document.getElementById('scaleDownBtn');
  const scaleUpBtn = document.getElementById('scaleUpBtn');
  const heightDownBtn = document.getElementById('heightDownBtn');
  const heightUpBtn = document.getElementById('heightUpBtn');
  const dupDecorBtn = document.getElementById('dupDecorBtn');
  const decorSelName = document.getElementById('decorSelName');
  const presetBlankBtn = document.getElementById('presetBlankBtn');
  const TOUCH_UI = Boolean(window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches);
  const varietyBtn = document.getElementById('varietyBtn');
  const selPrevBtn = document.getElementById('selPrevBtn');
  const selNextBtn = document.getElementById('selNextBtn');
  const addStoneBtn = document.getElementById('addStoneBtn');
  const addBlackRockBtn = document.getElementById('addBlackRockBtn');
  const addHeroWoodBtn = document.getElementById('addHeroWoodBtn');
  const addBlossomTreeBtn = document.getElementById('addBlossomTreeBtn');
  const addStemBtn = document.getElementById('addStemBtn');
  const addGrassBtn = document.getElementById('addGrassBtn');
  const doneDecorBtn = document.getElementById('doneDecorBtn');

  const shrimpPickerPanel = document.getElementById('shrimpPickerPanel');
  const speciesPickBtns = Array.from(document.querySelectorAll('.species-pick-btn'));

  const viewPanel = document.getElementById('viewPanel');
  const freeCamHint = document.getElementById('freeCamHint');
  const viewPickBtns = Array.from(document.querySelectorAll('.view-pick-btn'));
  const resetFreeCamBtn = document.getElementById('resetFreeCamBtn');

  const settingsPanel = document.getElementById('settingsPanel');
  const surfaceBtn = document.getElementById('surfaceBtn');
  const flowBtn = document.getElementById('flowBtn');
  const ambienceBtn = document.getElementById('ambienceBtn');
  const soundBtn = document.getElementById('soundBtn');
  const dofBtn = document.getElementById('dofBtn');
  const resetBtn = document.getElementById('resetBtn');

  const shrimpCard = document.getElementById('shrimpCard');
  const cardDot = document.getElementById('cardDot');
  const cardTitle = document.getElementById('cardTitle');
  const cardSpeciesSub = document.getElementById('cardSpeciesSub');
  const cardMeta = document.getElementById('cardMeta');
  const cardHungerText = document.getElementById('cardHungerText');
  const cardHungerBar = document.getElementById('cardHungerBar');
  // 生態：健康條、生命狀態、送養、頂部水質數據
  const cardHealthText = document.getElementById('cardHealthText');
  const cardHealthBar = document.getElementById('cardHealthBar');
  const cardLife = document.getElementById('cardLife');
  const rehomeBtn = document.getElementById('rehomeBtn');
  const followBtn = document.getElementById('followBtn');
  const waterNo3El = document.getElementById('waterNo3');
  const vitalTagEl = document.getElementById('vitalTag');
  const vitalUnitEl = document.getElementById('vitalUnit');
  const waterUnitEl = document.getElementById('waterUnit');
  const ecoOpenBtn = document.getElementById('ecoOpenBtn');
  const cardCloseBtn = document.getElementById('cardCloseBtn');
  const renameShrimpBtn = document.getElementById('renameShrimpBtn');
  const renameRow = document.getElementById('renameRow');
  const renameInput = document.getElementById('renameInput');
  const saveRenameBtn = document.getElementById('saveRenameBtn');

  const toastEl = document.getElementById('toast');
  const resetModal = document.getElementById('resetModal');
  const resetModalTitle = document.getElementById('resetModalTitle');
  const resetModalDesc = document.getElementById('resetModalDesc');
  const cancelResetBtn = document.getElementById('cancelResetBtn');
  const confirmResetBtn = document.getElementById('confirmResetBtn');

  let toastTimer = null;
  App.showToast = function showToast(msg, duration = 2600) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, duration);
  };

  let pickerOpen = false;
  let viewPanelOpen = false;
  let settingsOpen = false;
  let shrimpListOpen = false; // 設定 → 蝦子清單
  let waterPanelOpen = false;
  let dockMoreOpen = false;

  function setDockMoreOpen(open) {
    dockMoreOpen = open;
    if (!orbDock || !dockMoreBtn) return;
    const group = document.getElementById('dockViewGroup');
    const focusInside = Boolean(group && group.contains(document.activeElement));
    orbDock.classList.toggle('more-open', open);
    dockMoreBtn.classList.toggle('active', open);
    dockMoreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    // 小面板在 DOM 裡排在「更多」前面：打開時把焦點移進去，關閉時（例如按 Esc）還給「更多」，鍵盤才找得到
    if (open) viewBtn.focus({ preventScroll: true });
    else if (focusInside && dockMoreBtn.offsetParent !== null && !viewPanelOpen && !settingsOpen) dockMoreBtn.focus({ preventScroll: true });
  }

  function setWaterPanelOpen(open) {
    waterPanelOpen = open;
    if (!waterPanel || !waterBtn) return;
    waterPanel.classList.toggle('visible', open);
    waterBtn.classList.toggle('active', open);
    waterBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) renderWaterPanel();
  }

  // 換水面板的數字（打開時、以及 HUD 每 20 幀更新一次）
  function renderWaterPanel() {
    if (!waterPanel || !App.Eco) return;
    const sm = App.Eco.summary();
    setTextIfChanged(waterPanelNo3, 'wpNo3', sm.no3.toFixed(0));
    setTextIfChanged(waterPanelTier, 'wpTier', sm.water.label);
    const lv = String(sm.water.level);
    if (waterPanelTier.dataset.level !== lv) waterPanelTier.dataset.level = lv;
    setTextIfChanged(waterPanelLast, 'wpLast', sm.lastChangeAgo === null ? '開缸後還沒換過水' : `上次換水：${App.Eco.fmtDur(sm.lastChangeAgo)}前`);
  }

  function closeSubPopovers() {
    pickerOpen = false;
    viewPanelOpen = false;
    settingsOpen = false;
    shrimpPickerPanel.classList.remove('visible');
    viewPanel.classList.remove('visible');
    settingsPanel.classList.remove('visible');
    addShrimpBtn.classList.remove('active');
    addShrimpBtn.setAttribute('aria-expanded', 'false');
    settingsToggleBtn.classList.remove('active');
    settingsToggleBtn.setAttribute('aria-expanded', 'false');
    if (waterPanelOpen) setWaterPanelOpen(false);
    if (dockMoreOpen) setDockMoreOpen(false);
    if (shrimpListOpen) setShrimpListOpen(false, false);
    if (App.MusicPlayer) App.MusicPlayer.close();
    syncToggleButtons();
  }

  function wakeUI() {
    state.idleSeconds = 0;
    if (state.uiIdle) {
      state.uiIdle = false;
      document.body.classList.remove('ui-idle');
    }
  }

  function stepAutoFadeUI(dt) {
    const musicOpen = Boolean(App.MusicPlayer && App.MusicPlayer.isOpen);
    // 缸況面板也算：開著時頂部數據（打開它的按鈕）與底部操作列不淡出
    const ecoOpen = Boolean(App.EcoUI && App.EcoUI.isOpen());
    const hasOpenPanel = state.mode === 'decor' || pickerOpen || viewPanelOpen || settingsOpen || waterPanelOpen || dockMoreOpen || musicOpen || ecoOpen || resetModal.classList.contains('open');
    if (hasOpenPanel) {
      wakeUI();
      return;
    }
    state.idleSeconds += dt;
    if (state.idleSeconds > 3.2 && !state.uiIdle) {
      state.uiIdle = true;
      document.body.classList.add('ui-idle');
    }
  }

  // =========================================================
  // 雙構圖快照與一鍵無縫切換（獨立記憶《深山溪谷》與《青龍石山岳》造景配置！）
  // =========================================================
  const round3 = (v) => Math.round(v * 1000) / 1000;
  // 地基只接受這四種（不能用 LAYOUT_THEMES[x] 判斷：'constructor' 之類的字串也會成立）
  const isBase = (b) => typeof b === 'string' && App.SCAPE_BASES.includes(b);

  // 一份造景存檔：地基、主景（state.scape）、造景物件、餵食皿位置
  function serializeCurrentLayout() {
    const tw = Math.max(1, state.tankRight - state.tankLeft);
    const hz = Math.max(1, state.halfDepth || 220);
    return {
      v: 2,
      scape: App.sanitizeScape(state.scape),
      trayTankRatio: (state.feedingTray.x - state.tankLeft) / tw,
      trayZRatio: Math.round(((state.feedingTray.z || Math.round(hz * 0.52)) / hz) * 1000) / 1000,
      nextDecorId: state.nextDecorId,
      decorations: state.decorations.map((d) => ({
        id: d.id,
        type: d.type,
        tankRatio: round3((d.x - state.tankLeft) / tw),
        zRatio: round3(App.getDecorZ(d) / hz),
        scale: Math.round(d.scale * 100) / 100,
        flip: d.flip,
        seed: Math.round((d.seed || 0) * 100) / 100,
        rot: round3(d.rot || 0),
        h: Math.round((d.h || 1) * 100) / 100
      }))
    };
  }

  function applyLayoutSnapshot(snap, style) {
    const tw = Math.max(1, state.tankRight - state.tankLeft);
    const hz = Math.max(80, state.halfDepth || 220);
    const defaultTrayZ = Math.round(hz * 0.52);
    if (snap && Array.isArray(snap.decorations)) {
      state.nextDecorId = Math.min(999999, Math.max(1, Math.floor(Number(snap.nextDecorId) || (snap.decorations.length + 1))));
      state.decorations = snap.decorations
        .filter((d) => d && typeof d.type === 'string' && Object.prototype.hasOwnProperty.call(DECOR_META, d.type))
        .slice(0, App.MAX_DECORATIONS)
        .map((d) => {
          const ratio = typeof d.tankRatio === 'number' && isFinite(d.tankRatio) ? Math.max(0, Math.min(1, d.tankRatio)) : 0.5;
          const x = state.tankLeft + ratio * tw;
          const z = typeof d.zRatio === 'number' && isFinite(d.zRatio)
            ? Math.max(-1, Math.min(1, d.zRatio)) * hz
            : (typeof d.z === 'number' ? d.z : Math.round((DECOR_META[d.type].defaultZRatio || 0) * hz));
          const yOff = (d.type === 'shell' || d.type === 'seiryu') ? 2 : 5;
          return App.createDecoration(d.type, {
            id: Number.isInteger(d.id) && d.id > 0 && d.id < 999999 ? d.id : undefined,
            x,
            z,
            y: App.getSubstrateY(x, z) + yOff,
            scale: d.scale,
            flip: d.flip,
            seed: d.seed,
            rot: typeof d.rot === 'number' && isFinite(d.rot) ? Math.max(-Math.PI * 4, Math.min(Math.PI * 4, d.rot)) : 0,
            h: d.h
          });
        });
      // id 不可重複（分享連結等外部資料）
      const used = new Set();
      for (const d of state.decorations) {
        if (used.has(d.id)) d.id = state.nextDecorId++;
        used.add(d.id);
        if (d.id >= state.nextDecorId) state.nextDecorId = d.id + 1;
      }
      state.feedingTray.z = typeof snap.trayZRatio === 'number' ? (Math.max(-1, Math.min(1, snap.trayZRatio)) * hz) : defaultTrayZ;
      state.feedingTray.x = typeof snap.trayTankRatio === 'number'
        ? (state.tankLeft + Math.max(0, Math.min(1, snap.trayTankRatio)) * tw)
        : App.getSandRiverCenter(state.feedingTray.z);
    } else {
      App.spawnDefaultDecorations(style);
      state.feedingTray.z = defaultTrayZ;
      state.feedingTray.x = App.getSandRiverCenter(defaultTrayZ);
    }
    // 餵食皿不可壓在（可能已被移動的）石頭上
    const tp = PhysicsEngine.resolveTrayPlacement(state.feedingTray.x, state.feedingTray.z);
    state.feedingTray.x = tp.x;
    state.feedingTray.z = tp.z;
    App.syncFeedingTrayY();
  }

  // 停在被移動、刪除的主景上的蝦：放開停棲目標，重新找落腳處
  function releaseShrimpAnchors() {
    for (const s of state.shrimps) {
      s.woodDecorId = null;
      s.woodTarget = null;
      s.woodUnder = false;
      s.caveDecorId = null;
      s.mossDecorId = null;
      s.plantTarget = null;
      s.targetPellet = null;
      s.customYaw = null;
      s.isInverted = false;
      const perch = App.getPerchY(s.x, s.zDepth);
      if (s.y > perch) {
        s.y = perch;
      } else {
        s.behavior = 'swim';
        s.targetX = s.x;
        s.targetY = perch;
        s.stateTimer = 2.0;
      }
    }
  }

  // 載入一份造景（地基、主景、造景物件、餵食皿），重建 3D 與物理
  function activateSnapshot(snap, base) {
    state.selectedDecorId = null;
    state.draggingDecorId = null;
    state.sel = null;
    state.dragHard = null;
    state.pearlingQueue = [];
    PhysicsEngine.clearPellets();
    state.pellets = [];

    state.layoutStyle = isBase(base) ? base : 'valley';
    const sc = snap && snap.scape ? App.sanitizeScape({ ...snap.scape, base: state.layoutStyle }) : null;
    state.scape = sc || App.templateScape(state.layoutStyle);
    App.buildAquascapeData();
    Ada3DEngine.rebuildEnvironment3D();
    applyLayoutSnapshot(snap, state.layoutStyle);
    PhysicsEngine.syncStaticRocks();
    PhysicsEngine.syncTray(true);
    releaseShrimpAnchors();
    syncDecorActionButtons();
  }

  // =========================================================
  // 造景槽：多份造景存檔（名稱、地基、內容）
  // =========================================================
  state.scapeSlots = [];
  state.activeSlotId = null;
  state.scapePreview = null; // 預覽別人分享的造景時：{ name, returnSlotId }
  const MAX_SCAPE_SLOTS = 12;

  function makeSlotId() {
    return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function activeSlot() {
    return state.scapeSlots.find((sl) => sl.id === state.activeSlotId) || null;
  }
  function defaultSlots() {
    return ['valley', 'iwagumi', 'blackrock', 'nebula'].map((b) => ({
      id: makeSlotId(), name: LAYOUT_THEMES[b].shortName, base: b, snap: null
    }));
  }
  // 把目前缸內的造景寫回使用中的造景槽（預覽分享時不寫，避免覆蓋）
  function storeActiveSlot() {
    if (state.scapePreview) return;
    const sl = activeSlot();
    if (!sl) return;
    sl.snap = serializeCurrentLayout();
    sl.base = state.layoutStyle;
  }
  function emitSlotsChanged() {
    if (App.ScapeUI && typeof App.ScapeUI.render === 'function') App.ScapeUI.render();
  }

  function activateSlot(id, opts = {}) {
    const slot = state.scapeSlots.find((sl) => sl.id === id);
    if (!slot) return false;
    if (!opts.skipStore) storeActiveSlot();
    state.scapePreview = null;
    state.activeSlotId = id;
    activateSnapshot(slot.snap, slot.base);
    syncToggleButtons();
    saveState();
    emitSlotsChanged();
    if (!opts.silent) {
      App.pushWaterWave3D(state.width * 0.5, 0, 0.95);
      SoundEngine.playLightSwitch();
      App.showToast(`已切換到造景「${slot.name}」`, 2600);
    }
    return true;
  }

  function createSlot(base, name, snap) {
    if (state.scapeSlots.length >= MAX_SCAPE_SLOTS) {
      App.showToast(`造景槽已達上限（${MAX_SCAPE_SLOTS} 個），請先刪除不需要的造景`);
      return null;
    }
    const b = isBase(base) ? base : 'blank';
    const slot = { id: makeSlotId(), name: String(name || LAYOUT_THEMES[b].shortName).slice(0, 24), base: b, snap: snap || null };
    state.scapeSlots.push(slot);
    return slot;
  }

  // 範本按鈕（深山溪谷、青龍山岳、黑岩山谷、空白缸）：切到第一個這種地基的造景槽；沒有就新建
  function switchLayoutStyle(targetStyle) {
    if (!isBase(targetStyle)) return;
    wakeUI();
    const cur = activeSlot();
    if (cur && cur.base === targetStyle && !state.scapePreview) return;
    let slot = state.scapeSlots.find((sl) => sl.base === targetStyle);
    if (!slot) slot = createSlot(targetStyle, LAYOUT_THEMES[targetStyle].shortName, null);
    if (!slot) return;
    activateSlot(slot.id, { silent: true });
    App.pushWaterWave3D(state.width * 0.5, 0, 0.95);
    SoundEngine.playLightSwitch();
    App.showToast(LAYOUT_THEMES[targetStyle].toast, 3200);
  }

  // 給造景槽介面（scape.js）使用的操作
  App.Editor = {
    getSlots: () => state.scapeSlots,
    getActiveId: () => state.activeSlotId,
    isPreview: () => Boolean(state.scapePreview),
    getPreviewName: () => (state.scapePreview ? state.scapePreview.name : ''),
    activateSlot,
    newSlot(base) {
      if (!isBase(base)) base = 'blank';
      storeActiveSlot();
      const n = state.scapeSlots.filter((sl) => sl.base === base).length;
      const name = LAYOUT_THEMES[base].shortName + (n ? ` ${n + 1}` : '');
      const slot = createSlot(base, name, null);
      if (slot) activateSlot(slot.id, { skipStore: true });
      return slot;
    },
    renameSlot(id, name) {
      const sl = state.scapeSlots.find((x) => x.id === id);
      const nm = String(name || '').trim().slice(0, 24);
      if (!sl || !nm) return false;
      sl.name = nm;
      saveState();
      emitSlotsChanged();
      return true;
    },
    duplicateSlot(id) {
      storeActiveSlot();
      const sl = state.scapeSlots.find((x) => x.id === id);
      if (!sl) return null;
      const copy = createSlot(sl.base, `${sl.name} 副本`.slice(0, 24), sl.snap ? JSON.parse(JSON.stringify(sl.snap)) : null);
      if (copy) activateSlot(copy.id, { skipStore: true });
      return copy;
    },
    deleteSlot(id) {
      if (state.scapeSlots.length <= 1) {
        App.showToast('至少要保留一個造景');
        return false;
      }
      const idx = state.scapeSlots.findIndex((x) => x.id === id);
      if (idx < 0) return false;
      const wasActive = id === state.activeSlotId;
      state.scapeSlots.splice(idx, 1);
      if (wasActive) {
        const next = state.scapeSlots[Math.max(0, idx - 1)];
        state.activeSlotId = null;
        activateSlot(next.id, { skipStore: true, silent: true });
      } else {
        saveState();
        emitSlotsChanged();
      }
      return true;
    },
    // 還原成範本：清掉這個造景槽的所有編輯
    resetSlot(id) {
      const sl = state.scapeSlots.find((x) => x.id === id);
      if (!sl) return false;
      sl.snap = null;
      if (id === state.activeSlotId) {
        activateSnapshot(null, sl.base);
        saveState();
        emitSlotsChanged();
      }
      return true;
    },
    // 分享用：目前缸內造景的資料（含名稱）
    exportCurrent() {
      const sl = activeSlot();
      return { name: state.scapePreview ? state.scapePreview.name : (sl ? sl.name : '我的造景'), base: state.layoutStyle, snap: serializeCurrentLayout() };
    },
    // 預覽別人分享的造景：暫時載入，不寫進任何造景槽
    previewSnapshot(name, base, snap) {
      if (!isBase(base)) return false;
      storeActiveSlot();
      if (!state.scapePreview) state.scapePreview = { name, returnSlotId: state.activeSlotId };
      else state.scapePreview.name = name;
      try {
        activateSnapshot(snap, base);
      } catch (err) {
        // 資料有問題：放棄預覽，回到原本的造景
        console.warn('分享的造景無法載入', err);
        const back = state.scapePreview.returnSlotId;
        state.scapePreview = null;
        activateSlot(back, { skipStore: true, silent: true });
        return false;
      }
      syncToggleButtons();
      emitSlotsChanged();
      return true;
    },
    // 結束預覽：keep = true 存成新的造景槽；false 回到原本的造景
    endPreview(keep) {
      const pv = state.scapePreview;
      if (!pv) return null;
      if (keep) {
        const snap = serializeCurrentLayout();
        state.scapePreview = null;
        // 和自己的造景同名時加上「（分享）」，選單裡才分得出來
        let nm = pv.name || '分享的造景';
        if (state.scapeSlots.some((sl) => sl.name === nm)) nm = `${nm}（分享）`.slice(0, 24);
        const slot = createSlot(state.layoutStyle, nm, snap);
        if (!slot) {
          state.scapePreview = pv;
          return null;
        }
        state.activeSlotId = slot.id;
        saveState();
        syncToggleButtons();
        emitSlotsChanged();
        return slot;
      }
      state.scapePreview = null;
      const back = state.scapeSlots.find((x) => x.id === pv.returnSlotId) || state.scapeSlots[0];
      if (back) activateSlot(back.id, { skipStore: true, silent: true });
      return null;
    }
  };

  // =========================================================
  // 1. 日式極簡建築白牆與窗外斜射自然光背景 (#studioBackdropCanvas)
  // =========================================================
  function renderStudioBackdrop() {
    const bw = backdropCanvas.width;
    const bh = backdropCanvas.height;
    if (bw <= 0 || bh <= 0) return;

    const theme = LIGHT_THEMES[state.lightMode] || LIGHT_THEMES.solar;
    const g = backdropCtx.createLinearGradient(0, 0, bw * 0.25, bh);
    g.addColorStop(0, theme.wallTop);
    g.addColorStop(1, theme.wallBot);
    backdropCtx.fillStyle = g;
    backdropCtx.fillRect(0, 0, bw, bh);

    backdropCtx.save();
    backdropCtx.translate(bw * 0.52 + Math.sin(state.time * 0.12) * 14, 0);
    backdropCtx.rotate(0.42);
    for (let i = -2; i <= 2; i++) {
      const x = i * (bw * 0.11);
      const w = bw * 0.055;
      const beamGrad = backdropCtx.createLinearGradient(x, -bh * 0.4, x, bh * 1.1);
      beamGrad.addColorStop(0, theme.windowBeam);
      beamGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.04)');
      beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      backdropCtx.fillStyle = beamGrad;
      backdropCtx.fillRect(x, -bh * 0.4, w, bh * 1.5);
    }
    backdropCtx.restore();
  }

  // =========================================================
  // 2. 全缸矮珍珠綠地毯、莫絲與水草「成串極細光合作用氧氣泡 (Pearling)」
  // =========================================================
  function updatePearlingAndBubbles(dt) {
    const theme = LIGHT_THEMES[state.lightMode] || LIGHT_THEMES.solar;
    const waterSurfaceY = state.tankTop + (state.tankBottom - state.tankTop) * 0.058;

    const maxPearls = state.layoutStyle === 'iwagumi' ? 28 : 22;
    if (state.pearlingQueue.length < maxPearls && Math.random() < 0.20 * theme.pearlingRate) {
      // 只需要「綠色造景的數量」與「隨機挑一個」：計數後再挑，不必每次建立過濾後的新陣列
      let greenCount = 0;
      for (let gi = 0; gi < state.decorations.length; gi++) {
        const t = state.decorations[gi].type;
        if (t !== 'shell' && t !== 'seiryu') greenCount++;
      }
      const carpetChance = state.layoutStyle === 'iwagumi' ? 0.72 : 0.42;
      const useCarpet = state.carpetTufts.length > 0 && (greenCount === 0 || Math.random() < carpetChance);

      if (useCarpet) {
        let tuft = state.carpetTufts[Math.floor(Math.random() * state.carpetTufts.length)];
        if (tuft.hiddenByTray) tuft = state.carpetTufts.find((t) => !t.hiddenByTray) || tuft;
        state.pearlingQueue.push({
          x: tuft.x + (Math.random() - 0.5) * 4,
          y: tuft.y - 3,
          z: tuft.z,
          currentR: 0.35,
          targetR: 0.95 + Math.random() * 0.45,
          growSpeed: 0.60 + Math.random() * 0.35,
          burstLeft: 2 + Math.floor(Math.random() * 3),
          burstCooldown: 0
        });
      } else if (greenCount > 0) {
        // 第 pick 個綠色造景
        let pick = Math.floor(Math.random() * greenCount);
        let src = null;
        for (let gi = 0; gi < state.decorations.length && !src; gi++) {
          const t = state.decorations[gi].type;
          if (t !== 'shell' && t !== 'seiryu') {
            if (pick === 0) src = state.decorations[gi];
            else pick--;
          }
        }
        const dz = App.getDecorZ(src);
        let px = src.x + (Math.random() - 0.5) * 78 * src.scale;
        let py = src.y - (18 + Math.random() * 34) * src.scale;
        if (src.type === 'plant' || src.type === 'redPlant') {
          px = src.x + (Math.random() - 0.5) * 34 * src.scale;
          py = src.y - (52 + Math.random() * 48) * src.scale;
        }
        state.pearlingQueue.push({
          x: px,
          y: py,
          z: dz + (Math.random() - 0.5) * 10,
          currentR: 0.35,
          targetR: 1.05 + Math.random() * 0.5,
          growSpeed: 0.65 + Math.random() * 0.4,
          burstLeft: 2 + Math.floor(Math.random() * 3),
          burstCooldown: 0
        });
      }
    }

    for (let i = state.pearlingQueue.length - 1; i >= 0; i--) {
      const pq = state.pearlingQueue[i];
      if (pq.currentR < pq.targetR) {
        pq.currentR = Math.min(pq.targetR, pq.currentR + pq.growSpeed * dt);
      } else {
        pq.burstCooldown -= dt;
        if (pq.burstCooldown <= 0) {
          if (state.bubbles.length < 100) {
            const bx = pq.x + (Math.random() - 0.5) * 1.1;
            const by = pq.y;
            const bz = pq.z;
            state.bubbles.push({
              x: bx,
              y: by,
              z: bz,
              prevX: bx,
              prevY: by,
              prevZ: bz,
              r: 0.82 + Math.random() * 0.52,
              vy: 28 + Math.random() * 10,
              wobble: Math.random() * Math.PI * 2,
              wobbleAmp: 3.0
            });
          }
          pq.burstLeft -= 1;
          pq.burstCooldown = 0.22;
          if (pq.burstLeft <= 0) {
            state.pearlingQueue.splice(i, 1);
          }
        }
      }
    }

    // 智能缸過濾器出水口：氣泡隨水流往左前方噴出，減速後浮上水面
    const outlet = state.flowOn && Ada3DEngine.smartOutlet ? Ada3DEngine.smartOutlet() : null;
    if (outlet && Math.random() < 0.5 && state.bubbles.length < 100) {
      const sp = 70 + Math.random() * 50;
      const ox = outlet.x + (Math.random() - 0.5) * 6;
      const oy = outlet.y + (Math.random() - 0.5) * 3;
      const oz = outlet.z + (Math.random() - 0.5) * 4;
      state.bubbles.push({
        x: ox, y: oy, z: oz,
        prevX: ox, prevY: oy, prevZ: oz,
        r: 0.6 + Math.random() * 0.9,
        vy: -16 - Math.random() * 12,
        acc: 72,
        vx: outlet.dx * sp,
        vz: outlet.dz * sp,
        wobble: Math.random() * Math.PI * 2,
        wobbleAmp: 2.4
      });
    }

    const diffChance = state.flowOn ? 0.42 : 0.08;
    if (Math.random() < diffChance && state.bubbles.length < 100) {
      const diffX = state.tankLeft + (state.tankRight - state.tankLeft) * 0.93;
      const diffZ = -(state.halfDepth || 220) * 0.36;
      const diffY = App.getSubstrateY(diffX, diffZ) - 26;
      const bx0 = diffX + (Math.random() - 0.5) * 12;
      const bz0 = diffZ + (Math.random() - 0.5) * 8;
      state.bubbles.push({
        x: bx0,
        y: diffY,
        z: bz0,
        prevX: bx0,
        prevY: diffY,
        prevZ: bz0,
        r: 0.88 + Math.random() * 1.25,
        vy: 34 + Math.random() * 24,
        wobble: Math.random() * Math.PI * 2,
        wobbleAmp: 8.2
      });
    }

    for (let i = state.bubbles.length - 1; i >= 0; i--) {
      const b = state.bubbles[i];
      // 出水口的氣泡：先被水流帶著走（慢慢減速），浮力讓它轉為上浮
      if (b.acc) b.vy = Math.min(46, b.vy + b.acc * dt);
      if (b.vz) {
        const k = Math.exp(-dt * 2.4);
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.vx *= k;
        b.vz *= k;
        if (Math.abs(b.vz) < 1) { b.vx = 0; b.vz = 0; }
      }
      b.y -= b.vy * dt;
      b.wobble += dt * 4.2;
      const flowDrift = state.flowOn ? -5.2 * dt : 0;
      b.x += Math.sin(b.wobble) * (b.wobbleAmp || 6) * dt + flowDrift;

      if (b.y <= waterSurfaceY + 2) {
        if (b.r > 1.35 && Math.random() < 0.08) {
          App.pushWaterWave3D(b.x, b.z || 0, 0.12);
        }
        state.bubbles.splice(i, 1);
      }
    }

    for (let i = state.molts.length - 1; i >= 0; i--) {
      state.molts[i].life -= dt;
      if (state.molts[i].life <= 0) state.molts.splice(i, 1);
    }
  }

  function stepPellets(dt) {
    const stepped = PhysicsEngine.step(dt);
    const tray = state.feedingTray;
    const trayZ = tray.z || 114;

    if (!stepped) {
      for (const p of state.pellets) {
        const targetX = tray.x + (p.trayOffsetX || 0);
        const targetY = tray.y - 3 + (p.trayOffsetY || 0);
        p.z3d = trayZ + (p.trayOffsetZ || 0);
        if (p.y < targetY) {
          p.vy = Math.min(48, (p.vy || 10) + 38 * dt);
          p.y = Math.min(targetY, p.y + p.vy * dt);
          p.x += (targetX - p.x) * Math.min(1, dt * 4.5);
        } else {
          p.x = targetX;
          p.y = targetY;
          p.vy = 0;
        }
      }
    }

    // 更新每顆沉底蝦糧的沉降落地狀態、吸水軟化時間與微幅自然崩解
    for (let i = state.pellets.length - 1; i >= 0; i--) {
      const p = state.pellets[i];
      p.age = (p.age || 0) + dt;
      if (typeof p.massRemain !== 'number') p.massRemain = 1.0;

      const pz = typeof p.z3d === 'number' ? p.z3d : trayZ;
      const floorRefY = Math.min(tray.y + 4, App.getSubstrateY(p.x, pz) + 4);
      const nearBottom = p.y >= floorRefY - 22;
      const lowVertSpeed = p.body ? Math.abs(p.body.velocity.y) < 15 : (p.vy || 0) < 6;

      if (nearBottom && (lowVertSpeed || p.age > 4.2)) {
        p.settled = true;
      } else if (p.y < floorRefY - 32) {
        // 尚在中上水層緩緩下沉（或受大力水波彈起）時不觸發底棲覓食
        p.settled = false;
      }

      if (p.settled) {
        p.soakTime = (p.soakTime || 0) + dt;
        // 即使無蝦啃食，浸泡極久後亦會極緩慢軟化（約 12 分鐘）；沒被吃掉而溶掉的部分會變成硝酸鹽
        const rot = Math.min(p.massRemain, dt * 0.0012);
        p.massRemain -= rot;
        if (App.Eco && rot > 0 && App.tvScreenOn !== true) App.Eco.onFoodDecay(rot);
      }

      if (p.massRemain <= 0.02) {
        PhysicsEngine.removePelletBody(p);
        state.pellets.splice(i, 1);
      }
    }
  }

  // =========================================================
  // 3. 極簡攝影取景對焦線與 3D 景深佈置輔助層 (#hudOverlayCanvas)
  // =========================================================
  function renderHudOverlay(dt) {
    hudCtx.clearRect(0, 0, state.width, state.height);

    const vp = VIEW_PRESETS[state.viewMode] || VIEW_PRESETS.front;
    const aperture = state.dofLevel === 2 ? 'f/2.8' : (state.dofLevel === 1 ? 'f/5.6' : 'f/11');
    const isMacroActive = state.mode !== 'decor' && (state.cruiseOn || state.viewMode === 'dishMacro' || Ada3DEngine.activeScale > 1.32);
    macroViewfinder.classList.toggle('active', isMacroActive && !state.uiIdle);
    if (isMacroActive) {
      const mag = Ada3DEngine.activeScale.toFixed(1);
      const specLabel = state.cruiseOn ? '90mm AF-C' : vp.lensSpec;
      vfReadout.textContent = `${specLabel} · ${mag}x · ${aperture}`;
      lensSpecText.textContent = `${specLabel} ${aperture} · ${mag}x`;
    } else {
      lensSpecText.textContent = `${vp.lensSpec} ${aperture} · 60P`;
    }

    if (state.mode === 'decor') {
      drawHardscapeHud();
      for (const d of state.decorations) {
        const meta = DECOR_META[d.type];
        if (!meta) continue;
        const zPos = App.getDecorZ(d);
        const scr = Ada3DEngine.worldToScreen(d.x, d.y + meta.offsetY * d.scale, zPos);
        if (!scr.visible) continue;
        const isSelected = state.selectedDecorId === d.id;
        const bw = meta.hitW * d.scale;
        const bh = meta.hitH * d.scale;

        hudCtx.save();
        hudCtx.translate(scr.x, scr.y);
        hudCtx.strokeStyle = isSelected ? 'rgba(255, 255, 255, 0.94)' : 'rgba(255, 255, 255, 0.34)';
        hudCtx.lineWidth = isSelected ? 1.5 : 1.0;
        hudCtx.setLineDash([4, 4]);
        hudCtx.strokeRect(-bw / 2, -bh / 2, bw, bh);
        hudCtx.setLineDash([]);

        if (isSelected) {
          const hz = state.halfDepth || 220;
          const depthTag = zPos < -hz * 0.24 ? '後景' : (zPos > hz * 0.18 ? '前景' : '中景');
          const label = `${meta.name} · ${depthTag} ${d.scale.toFixed(2)}x`;
          const pillW = Math.max(118, label.length * 10 + 18);
          hudCtx.fillStyle = 'rgba(18, 26, 26, 0.84)';
          hudCtx.beginPath();
          hudCtx.roundRect(-pillW / 2, -bh / 2 - 24, pillW, 19, 9);
          hudCtx.fill();
          hudCtx.fillStyle = '#ffffff';
          hudCtx.font = '400 10.5px "Inter", "Noto Sans TC", sans-serif';
          hudCtx.textAlign = 'center';
          hudCtx.textBaseline = 'middle';
          hudCtx.fillText(label, 0, -bh / 2 - 14.5);
        }
        hudCtx.restore();
      }

      const t = state.feedingTray;
      const tScr = Ada3DEngine.worldToScreen(t.x, t.y - 4, t.z || 114);
      if (tScr.visible) {
        hudCtx.save();
        hudCtx.translate(tScr.x, tScr.y);
        hudCtx.strokeStyle = state.draggingTray ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.45)';
        hudCtx.lineWidth = 1.3;
        hudCtx.setLineDash([4, 4]);
        hudCtx.strokeRect(-t.rx - 8, -16, (t.rx + 8) * 2, 28);
        hudCtx.setLineDash([]);
        hudCtx.fillStyle = 'rgba(18, 26, 26, 0.80)';
        hudCtx.beginPath();
        hudCtx.roundRect(-38, -37, 76, 18, 9);
        hudCtx.fill();
        hudCtx.fillStyle = '#ffffff';
        hudCtx.font = '400 10.5px "Inter", "Noto Sans TC", sans-serif';
        hudCtx.textAlign = 'center';
        hudCtx.textBaseline = 'middle';
        hudCtx.fillText('玻璃餵食皿', 0, -28);
        hudCtx.restore();
      }
    }

    const maxShrimpZ = Math.max(70, (state.halfDepth || 220) - 14);
    for (const s of state.shrimps) {
      if (state.selectedShrimpId !== s.id) continue;
      const scr = Ada3DEngine.worldToScreen(s.x, s.y - 2, Math.max(-maxShrimpZ, Math.min(maxShrimpZ, s.zDepth)));
      if (!scr.visible) continue;
      const zoomF = Math.max(0.95, Math.min(2.4, Ada3DEngine.activeScale * 0.88));
      const hw = 18 * s.scale * zoomF;
      const hh = 12 * s.scale * zoomF;
      const len = 6;

      hudCtx.save();
      hudCtx.translate(scr.x, scr.y);
      hudCtx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      hudCtx.lineWidth = 1.3;
      hudCtx.beginPath();
      hudCtx.moveTo(-hw, -hh + len); hudCtx.lineTo(-hw, -hh); hudCtx.lineTo(-hw + len, -hh);
      hudCtx.moveTo(hw - len, -hh);  hudCtx.lineTo(hw, -hh);  hudCtx.lineTo(hw, -hh + len);
      hudCtx.moveTo(-hw, hh - len);  hudCtx.lineTo(-hw, hh);  hudCtx.lineTo(-hw + len, hh);
      hudCtx.moveTo(hw - len, hh);   hudCtx.lineTo(hw, hh);   hudCtx.lineTo(hw, hh - len);
      hudCtx.stroke();
      hudCtx.restore();
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 20 * dt;
      const scr = Ada3DEngine.worldToScreen(pt.x, pt.y, pt.z || 0);
      if (!scr.visible) continue;
      hudCtx.save();
      hudCtx.globalAlpha = pt.life / pt.maxLife;
      hudCtx.fillStyle = pt.color;
      hudCtx.beginPath();
      hudCtx.arc(scr.x, scr.y, pt.r * Math.max(1, Ada3DEngine.activeScale * 0.75), 0, Math.PI * 2);
      hudCtx.fill();
      hudCtx.restore();
    }

    for (let i = state.ripples.length - 1; i >= 0; i--) {
      const r = state.ripples[i];
      r.radius += r.speed * dt;
      r.alpha -= dt * r.fade;
      if (r.alpha <= 0) {
        state.ripples.splice(i, 1);
        continue;
      }
      const scr = Ada3DEngine.worldToScreen(r.x, r.y, r.z || 36);
      if (!scr.visible) continue;
      hudCtx.save();
      hudCtx.beginPath();
      hudCtx.arc(scr.x, scr.y, r.radius, 0, Math.PI * 2);
      hudCtx.strokeStyle = r.color.replace('ALPHA', r.alpha.toFixed(3));
      hudCtx.lineWidth = r.lineWidth;
      hudCtx.stroke();
      hudCtx.restore();
    }
  }

  // =========================================================
  // 4. 介面資料與 3D 景深拖曳／縮放互動控制
  // =========================================================
  // 只在數值改變時才寫入 DOM，避免每幀重複觸發樣式計算
  const hudCache = Object.create(null);
  const musicBtnEl = document.getElementById('musicBtn');
  function setTextIfChanged(el, key, text) {
    if (!el || hudCache[key] === text) return;
    hudCache[key] = text;
    el.textContent = text;
  }

  let hudEcoTimer = 0;
  function updateHUD() {
    setTextIfChanged(shrimpCountEl, 'shrimpCount', String(state.shrimps.length));
    setTextIfChanged(decorCountEl, 'decorCount', String(state.decorations.length));
    setTextIfChanged(shrimpMaxEl, 'shrimpMax', `/${App.MAX_SHRIMPS}`);
    setTextIfChanged(decorMaxEl, 'decorMax', `/${App.MAX_DECORATIONS}`);
    // VITALITY：缸的健康指標（蝦的平均健康、水質、營養綜合，見 eco.js 的 summary）
    hudEcoTimer -= 1;
    if (hudEcoTimer <= 0 && App.Eco) {
      hudEcoTimer = 20;
      const sm = App.Eco.summary();
      setTextIfChanged(avgHungerEl, 'avgHunger', `${sm.vitality}%`);
      setTextIfChanged(vitalTagEl, 'vitalTag', sm.vLevel >= 2 ? sm.vLabel : '');
      setTextIfChanged(waterNo3El, 'waterNo3', sm.no3.toFixed(0));
      const vLv = String(sm.vLevel);
      const wLv = String(sm.water.level);
      if (vitalUnitEl && hudCache.vLv !== vLv) { hudCache.vLv = vLv; vitalUnitEl.dataset.level = vLv; }
      if (waterUnitEl && hudCache.wLv !== wLv) { hudCache.wLv = wLv; waterUnitEl.dataset.level = wLv; }
      // 有警示時頂部數據不自動淡出
      const alert = sm.vLevel >= 2 || sm.water.level >= 2;
      if (hudCache.ecoAlert !== alert) { hudCache.ecoAlert = alert; document.body.classList.toggle('eco-alert', alert); }
      if (ecoOpenBtn) {
        const label = `缸況：蝦 ${state.shrimps.length}/${App.MAX_SHRIMPS} 隻，硝酸鹽 ${sm.no3.toFixed(0)} ppm（${sm.water.label}），VITALITY ${sm.vitality}（${sm.vLabel}）。打開缸況面板`;
        if (hudCache.ecoLabel !== label) { hudCache.ecoLabel = label; ecoOpenBtn.setAttribute('aria-label', label); }
      }
      // 換水按鈕：硝酸鹽偏高以上才掛提醒標籤，讀屏也一併念出數值
      if (waterBtn && waterBadge) {
        const warn = sm.water.level >= 2;
        const badgeText = warn ? `NO₃ ${sm.no3.toFixed(0)}` : '';
        if (hudCache.wBadge !== badgeText) {
          hudCache.wBadge = badgeText;
          waterBadge.textContent = badgeText;
          waterBadge.hidden = !warn;
          waterBadge.dataset.level = wLv;
          waterBtn.setAttribute('aria-label', warn ? `換水（硝酸鹽 ${sm.no3.toFixed(0)} ppm，${sm.water.label}）` : '換水');
        }
      }
      if (waterPanelOpen) renderWaterPanel();
      if (dockMoreBtn) {
        const on = state.mode === 'tap' || Boolean(musicBtnEl && musicBtnEl.classList.contains('playing'));
        if (hudCache.moreOn !== on) { hudCache.moreOn = on; dockMoreBtn.classList.toggle('has-on', on); }
      }
    }
    if (App.EcoUI) App.EcoUI.update();

    if (state.selectedShrimpId !== null) {
      const target = state.shrimps.find((s) => s.id === state.selectedShrimpId);
      if (!target) {
        closeShrimpCard();
      } else {
        const sp = SPECIES[target.speciesKey];
        // 營養（慢慢變化的儲備）與健康
        const hVal = Math.round(target.nutrition);
        const hpVal = Math.round(target.health);
        const genderTag = target.gender === 'F' ? '母蝦 ♀' : '公蝦 ♂';
        const gradeTag = target.crystalGrade ? ` · ${CRYSTAL_GRADES[target.crystalGrade].label}` : '';
        const barColor = hVal < 25 ? '#f08c7d' : '#6be8b5';
        const hpColor = hpVal < 35 ? '#f08c7d' : (hpVal < 60 ? '#f2c46b' : '#6be8b5');
        setTextIfChanged(cardHealthText, 'cardHealthText', `${hpVal}%`);
        if (cardHealthBar && hudCache.cardHpW !== hpVal) { hudCache.cardHpW = hpVal; cardHealthBar.style.width = `${hpVal}%`; }
        if (cardHealthBar && hudCache.cardHpC !== hpColor) { hudCache.cardHpC = hpColor; cardHealthBar.style.background = hpColor; }
        if (cardLife && App.Eco) {
          const d = App.Eco.describeShrimp(target);
          setTextIfChanged(cardLife, 'cardLife', d.text);
          const w = d.warn ? '1' : '';
          if (hudCache.cardLifeWarn !== w) { hudCache.cardLifeWarn = w; cardLife.dataset.warn = w; }
        }
        if (hudCache.cardDot !== sp.dotColor) { hudCache.cardDot = sp.dotColor; cardDot.style.background = sp.dotColor; }
        setTextIfChanged(cardTitle, 'cardTitle', target.getDisplayName());
        syncFollowBtn(); // 跟拍狀態可能因結束巡遊、蝦送養而改變
        setTextIfChanged(cardSpeciesSub, 'cardSpeciesSub', sp.tag);
        const growTag = target.growth < 1 ? `（成長 ${Math.floor(target.growth * 100)}%）` : '';
        setTextIfChanged(cardMeta, 'cardMeta', `${genderTag}${gradeTag} ｜ ${target.getGrowthStage()}${growTag}\n${target.getStatusLabel()}`);
        setTextIfChanged(cardHungerText, 'cardHungerText', `${hVal}%`);
        if (hudCache.cardBarW !== hVal) { hudCache.cardBarW = hVal; cardHungerBar.style.width = `${hVal}%`; }
        if (hudCache.cardBarC !== barColor) { hudCache.cardBarC = barColor; cardHungerBar.style.background = barColor; }
      }
    }
  }

  const MAX_TRAY_PELLETS = 12;

  // 這次要投入的蝦糧：每顆在食盤裡的落點（x、z）與相對食盤的位置
  function makePelletSpecs(addCount) {
    const tray = state.feedingTray;
    const trayZ = tray.z || 114;
    const specs = [];
    for (let i = 0; i < addCount; i++) {
      const ang = (i / Math.max(1, addCount)) * Math.PI * 2 + Math.random() * 0.85;
      const dist = (0.22 + Math.sqrt(Math.random()) * 0.42) * tray.rx;
      const offsetX = Math.cos(ang) * dist;
      const offsetZ = Math.sin(ang) * dist;
      specs.push({
        offsetX,
        offsetZ,
        offsetY: (offsetZ / Math.max(1, tray.rx)) * (tray.ry * 0.72),
        x: tray.x + offsetX * 0.48,
        z: trayZ + offsetZ * 0.48
      });
    }
    return specs;
  }

  // 一顆蝦糧在水面下 y 處開始下沉（之後由物理沉進食盤）
  function spawnPellet(spec, i, y, vy) {
    const pellet = {
      id: Math.floor(state.time * 1000) + i + Math.floor(Math.random() * 999),
      x: spec.x,
      y,
      vy,
      trayOffsetX: spec.offsetX,
      trayOffsetY: spec.offsetY,
      trayOffsetZ: spec.offsetZ,
      age: 0,
      settled: false,
      soakTime: 0,
      massRemain: 1.0,
      seed: Math.random() * 10
    };
    PhysicsEngine.spawnPelletBody(pellet, spec.z);
    state.pellets.push(pellet);
  }

  function pelletRoom() {
    if (state.pellets.length >= MAX_TRAY_PELLETS) {
      App.showToast('玻璃餵食皿中的蝦糧仍十分充足，米蝦正細細享用中');
      return 0;
    }
    return Math.min(4, MAX_TRAY_PELLETS - state.pellets.length);
  }

  // 無框裸缸：直接把蝦糧投進食盤上方的水裡
  function refillFeedingTray() {
    const addCount = pelletRoom();
    if (!addCount) return;
    const tray = state.feedingTray;
    const waterTopY = state.tankTop + (state.tankBottom - state.tankTop) * 0.06;
    makePelletSpecs(addCount).forEach((spec, i) => spawnPellet(spec, i, waterTopY + 10 + i * 14, 10 + i * 2.5));

    App.pushWaterWave3D(tray.x, tray.z || 114, 0.82);
    SoundEngine.playPlop();
    App.showToast(`已投入 ${addCount} 顆高密度沉底蝦糧，待沉入皿中軟化後米蝦將循味爬來細啃`);
  }

  // 投餵：智能缸走上蓋內的自動餵食器（螺旋轉 1 秒，飼料一顆顆落進水裡）；無框裸缸直接投
  function feedShrimp() {
    if (!(state.tankStyle === 'smart' && Ada3DEngine.smartReady && Ada3DEngine.smartReady())) {
      refillFeedingTray();
      return;
    }
    if (Ada3DEngine.isAutoFeeding()) {
      App.showToast('自動餵食器運轉中…', 1600);
      return;
    }
    const addCount = pelletRoom();
    if (!addCount) return;
    const waterTopY = state.tankTop + (state.tankBottom - state.tankTop) * 0.058;
    const started = Ada3DEngine.startAutoFeed(
      makePelletSpecs(addCount),
      (spec, i) => {
        // 落到水面：減速後慢慢沉進食盤
        spawnPellet(spec, i, waterTopY + 3, 14);
        App.pushWaterWave3D(spec.x, spec.z, 0.32);
        if (i === 0) SoundEngine.playPlop();
      },
      () => App.showToast(`自動餵食完成：${addCount} 顆沉底蝦糧正慢慢沉進食盤，軟化後米蝦會循味爬來細啃`, 3200)
    );
    if (!started) {
      refillFeedingTray();
      return;
    }
    SoundEngine.playLightSwitch();
    App.showToast('自動餵食器啟動', 1400);
  }

  function tapGlass(worldX, worldY, worldZ = 18, glassFace = 'front') {
    const hz = state.halfDepth || 220;
    const clampedZ = Math.max(-hz, Math.min(hz, worldZ));
    // 點擊頂部水面激起強漣漪；輕敲前／後／左／右四面超白玻璃壁則傳導細緻共振水紋！
    const waveAmp = glassFace === 'top' ? 1.18 : 0.72;
    App.pushWaterWave3D(worldX, clampedZ, waveAmp);

    state.ripples.push({
      x: worldX,
      y: worldY,
      z: clampedZ,
      radius: 5,
      speed: 135,
      alpha: 0.68,
      fade: 1.8,
      lineWidth: 1.4,
      color: 'rgba(255, 255, 255, ALPHA)'
    });
    SoundEngine.playGlassTap();
    PhysicsEngine.applyWaterWaveImpulse(worldX, worldY, clampedZ, 1.0);
    for (const shrimp of state.shrimps) {
      shrimp.startleFrom(worldX, worldY, clampedZ);
    }
  }

  function openShrimpCard(shrimp) {
    if (state.selectedShrimpId !== shrimp.id) disarmRehome();
    state.selectedShrimpId = shrimp.id;
    renameRow.classList.remove('open');
    shrimpCard.classList.add('visible');
    syncFollowBtn();
    updateHUD();
  }

  // ---------- 微距跟拍：指定一隻蝦，巡遊鏡頭一直跟著牠 ----------
  function isFollowing(shrimpId) {
    return state.cruiseOn && Ada3DEngine.cruiseLockId !== null && Ada3DEngine.cruiseLockId === shrimpId;
  }
  function syncFollowBtn() {
    if (!followBtn) return;
    const on = state.selectedShrimpId !== null && isFollowing(state.selectedShrimpId);
    const label = on ? '停止跟拍' : '微距跟拍';
    if (followBtn.textContent !== label) followBtn.textContent = label;
    followBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function lockCruiseOn(shrimp, announce = true) {
    const wasOn = state.cruiseOn;
    if (state.mode === 'decor') setMode('observe');
    state.cruiseOn = true;
    if (!wasOn) Ada3DEngine.targetUserZoom = 1.0;
    Ada3DEngine.cruiseLockId = shrimp.id;
    Ada3DEngine.cruiseTargetId = shrimp.id;
    Ada3DEngine.cruiseTimer = 6.5;
    syncToggleButtons();
    syncFollowBtn();
    if (announce) App.showToast(`微距跟拍「${shrimp.getDisplayName()}」：鏡頭會一直跟著牠`, 2600);
    else App.showToast(`改為跟拍「${shrimp.getDisplayName()}」`, 1800);
  }

  // 送養：按第一次變成「確定送養？」，4 秒內再按一次才移出缸外
  let rehomeArmTimer = 0;
  function disarmRehome() {
    clearTimeout(rehomeArmTimer);
    rehomeArmTimer = 0;
    if (rehomeBtn && rehomeBtn.dataset.armed) {
      delete rehomeBtn.dataset.armed;
      rehomeBtn.textContent = '送養';
    }
  }

  function closeShrimpCard() {
    disarmRehome();
    state.selectedShrimpId = null;
    renameRow.classList.remove('open');
    shrimpCard.classList.remove('visible');
  }

  function hitTestTrayScreen(sx, sy) {
    const t = state.feedingTray;
    const scr = Ada3DEngine.worldToScreen(t.x, t.y - 4, t.z || 114);
    const scale = Math.max(0.85, Ada3DEngine.activeScale);
    return scr.visible && Math.abs(sx - scr.x) <= (t.rx + 12) * scale && Math.abs(sy - scr.y) <= 22 * scale;
  }

  function hitTestDecorationScreen(sx, sy) {
    const ordered = [...state.decorations].sort((a, b) => App.getDecorZ(b) - App.getDecorZ(a));
    for (const d of ordered) {
      const meta = DECOR_META[d.type];
      if (!meta) continue;
      const zPos = App.getDecorZ(d);
      const scr = Ada3DEngine.worldToScreen(d.x, d.y + meta.offsetY * d.scale, zPos);
      if (!scr.visible) continue;
      const hw = (meta.hitW * d.scale) / 2 + 8;
      const hh = (meta.hitH * d.scale) / 2 + 8;
      if (Math.abs(sx - scr.x) <= hw && Math.abs(sy - scr.y) <= hh) {
        return d;
      }
    }
    return null;
  }

  // =========================================================
  // 自由造景編輯器：選取、拖曳、旋轉、縮放、高度、複製、刪除、新增（主景與造景共用）
  //   state.sel = { kind: 'decor' | 'rock' | 'wood' | 'stem' | 'grass', id }
  //   主景（rock／wood／stem／grass）改的是 state.scape 的比例資料，再重新產生實際物件
  // =========================================================
  const HARD_SPEC_KEY = { rock: 'rocks', wood: 'woods', stem: 'stems', grass: 'grass' };
  const HARD_LIST = {
    rock: () => state.rocks || [],
    wood: () => state.valleyWoods || [],
    stem: () => state.stemClusters || [],
    grass: () => state.grassClusters || []
  };
  const HARD_MAKE = {
    rock: (sp) => App.materializeRock(sp),
    wood: (sp) => App.materializeWood(sp),
    stem: (sp) => App.materializeStem(sp),
    grass: (sp) => App.materializeGrass(sp)
  };
  const HARD_NAME = { stone: '主景石', lava: '火山石', black: '層理黑岩', wood: '主景流木', tree: '花樹流木', stem: '有莖草叢', grass: '細葉草叢' };
  const rockName = (sp) => (sp.k === 'black' ? HARD_NAME.black : (sp.lava ? HARD_NAME.lava : HARD_NAME.stone));
  const isPlantKind = (k) => k === 'stem' || k === 'grass';
  const physKind = (k) => (isPlantKind(k) ? 'plant' : k);
  const isClumpDecor = (d) => d && (d.type === 'plant' || d.type === 'redPlant' || d.type === 'javaFern');
  state.sel = null;
  state.dragHard = null;
  let hardCommitTimer = 0;

  function findHard(kind, id) {
    const list = HARD_LIST[kind] ? HARD_LIST[kind]() : [];
    for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function findSpec(kind, id) {
    const arr = state.scape && state.scape[HARD_SPEC_KEY[kind]];
    if (!arr) return null;
    for (let i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  function selectedDecor() {
    if (!state.sel || state.sel.kind !== 'decor') return null;
    return state.decorations.find((d) => d.id === state.sel.id) || null;
  }
  function selectObject(kind, id) {
    state.sel = kind ? { kind, id } : null;
    state.selectedDecorId = kind === 'decor' ? id : null;
    syncDecorActionButtons();
  }

  // 選取物件的名稱（顯示在面板與 HUD 標籤）
  function selectionLabel() {
    if (!state.sel) return '';
    if (state.sel.kind === 'decor') {
      const d = selectedDecor();
      return d ? DECOR_META[d.type].name : '';
    }
    const sp = findSpec(state.sel.kind, state.sel.id);
    if (!sp) return '';
    if (state.sel.kind === 'rock') return rockName(sp);
    if (state.sel.kind === 'wood' && sp.form === 'tree') return HARD_NAME.tree;
    return HARD_NAME[state.sel.kind];
  }

  // 依選取的物件種類，啟用或停用面板上的工具按鈕
  function syncDecorActionButtons() {
    const k = state.sel ? state.sel.kind : null;
    const d = selectedDecor();
    const has = Boolean(k) && (k !== 'decor' || Boolean(d));
    const canRotate = has && !isPlantKind(k);
    const canScale = has && !isPlantKind(k);
    const canHeight = has && (isPlantKind(k) || isClumpDecor(d));
    flipDecorBtn.disabled = !(k === 'decor' && d);
    deleteDecorBtn.disabled = !has;
    const setDis = (el, v) => { if (el) el.disabled = !v; };
    setDis(rotLeftBtn, canRotate);
    setDis(rotRightBtn, canRotate);
    setDis(scaleDownBtn, canScale);
    setDis(scaleUpBtn, canScale);
    setDis(heightDownBtn, canHeight);
    setDis(heightUpBtn, canHeight);
    setDis(dupDecorBtn, has);
    // 換品種：水草換顏色／種類；主景石在青龍石與火山石之間切換（層理黑岩不適用）
    const selSpec = k === 'rock' ? findSpec('rock', state.sel.id) : null;
    setDis(varietyBtn, has && (isPlantKind(k) || Boolean(selSpec && selSpec.k === 'stone')));
    if (decorSelName) {
      decorSelName.textContent = has
        ? `已選取：${selectionLabel()}`
        : '點選缸內的石頭、流木或水草來編輯';
    }
  }

  // 世界座標的半徑換算成螢幕上的像素（視角縮放、透視都考慮）
  function projRadius(x, y2D, z, r) {
    const a = Ada3DEngine.worldToScreen(x, y2D, z);
    const b = Ada3DEngine.worldToScreen(x + r, y2D, z);
    const c = Ada3DEngine.worldToScreen(x, y2D, z + r);
    if (!a.visible) return 0;
    return Math.max(8, Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - a.x, c.y - a.y) * 0.6);
  }

  // 每件主景的「把手」：中心點（2D y）與點選範圍的半寬、半高
  function forEachHardHandle(cb) {
    for (const r of state.rocks || []) {
      if (r.field) cb('rock', r.id, r.x, r.baseY - r.H * 0.45, r.z, r.W * 0.5 + 6, r.H * 0.5 + 6);
      else cb('rock', r.id, r.x, r.y - r.ry * 0.55, r.z, r.rx + 6, r.ry * 0.95 + 6);
    }
    for (const w of state.valleyWoods || []) {
      // 花樹的點選範圍放在樹幹到樹冠下緣（樹冠本身很寬，不整片當把手，免得蓋住後面的東西）
      if (w.form === 'tree') cb('wood', w.id, w.x, w.y - 110 * w.scale, w.z, 60 * w.scale, 115 * w.scale);
      else cb('wood', w.id, w.x, w.y - 70 * w.scale, w.z, 70 * w.scale, 80 * w.scale);
    }
    for (const c of state.stemClusters || []) {
      cb('stem', c.id, c.x, App.getSubstrateY(c.x, c.z) - c.maxH * 0.5, c.z, Math.max(26, c.count * 4.2), c.maxH * 0.5);
    }
    for (const c of state.grassClusters || []) {
      const K = App.GRASS_KIND[c.kind] || App.GRASS_KIND.hair;
      cb('grass', c.id, c.x, App.getSubstrateY(c.x, c.z) - c.maxH * 0.45, c.z, Math.max(22, c.count * K.gap * 0.55), c.maxH * 0.5);
    }
  }

  // 主景的點選範圍：取中心點投影到螢幕，用橢圓判斷
  function hitTestHardscapeScreen(sx, sy) {
    let best = null;
    let bestD = 1.0;
    forEachHardHandle((kind, id, x, y2D, z, rw, rh) => {
      const scr = Ada3DEngine.worldToScreen(x, y2D, z);
      if (!scr.visible) return;
      const pw = projRadius(x, y2D, z, rw);
      const ph = Math.max(10, pw * (rh / Math.max(1, rw)));
      const dx = (sx - scr.x) / pw, dy = (sy - scr.y) / ph;
      const dn = dx * dx + dy * dy;
      // 同樣命中時，選比較前面（z 大）的
      const score = dn - z * 0.0004;
      if (dn < 1 && score < bestD) { bestD = score; best = { kind, id }; }
    });
    return best;
  }

  // 造景模式的主景標記：未選取畫小圓點（表示可以拖），選取的畫虛線橢圓與名稱
  function drawHardscapeHud() {
    const sel = state.sel;
    const hz = state.halfDepth || 220;
    forEachHardHandle((kind, id, x, y2D, z, rw, rh) => {
      const scr = Ada3DEngine.worldToScreen(x, y2D, z);
      if (!scr.visible) return;
      const isSel = Boolean(sel && sel.kind === kind && sel.id === id);
      if (!isSel) {
        hudCtx.beginPath();
        hudCtx.arc(scr.x, scr.y, 3.4, 0, Math.PI * 2);
        hudCtx.fillStyle = 'rgba(255, 255, 255, 0.62)';
        hudCtx.fill();
        hudCtx.lineWidth = 1;
        hudCtx.strokeStyle = 'rgba(18, 26, 26, 0.55)';
        hudCtx.stroke();
        return;
      }
      const pw = projRadius(x, y2D, z, rw);
      const ph = Math.max(10, pw * (rh / Math.max(1, rw)));
      hudCtx.save();
      hudCtx.strokeStyle = 'rgba(242, 213, 152, 0.95)';
      hudCtx.lineWidth = 1.6;
      hudCtx.setLineDash([5, 4]);
      hudCtx.beginPath();
      hudCtx.ellipse(scr.x, scr.y, pw, ph, 0, 0, Math.PI * 2);
      hudCtx.stroke();
      hudCtx.setLineDash([]);
      const sp = findSpec(kind, id);
      const depthTag = z < -hz * 0.24 ? '後景' : (z > hz * 0.18 ? '前景' : '中景');
      let detail = '';
      if (sp) {
        if (isPlantKind(kind)) detail = `高度 ${Math.round(sp.h * 100)}%`;
        else detail = `${(sp.s || 1).toFixed(2)}x · ${Math.round(((sp.rot || 0) * 180) / Math.PI)}°`;
      }
      const label = `${selectionLabel()} · ${depthTag}${detail ? ' · ' + detail : ''}`;
      hudCtx.font = '400 10.5px "Inter", "Noto Sans TC", sans-serif';
      const pillW = Math.max(110, hudCtx.measureText(label).width + 22);
      const ly = Math.max(14, scr.y - ph - 16);
      hudCtx.fillStyle = 'rgba(18, 26, 26, 0.86)';
      hudCtx.beginPath();
      hudCtx.roundRect(scr.x - pillW / 2, ly - 10, pillW, 19, 9);
      hudCtx.fill();
      hudCtx.fillStyle = '#ffffff';
      hudCtx.textAlign = 'center';
      hudCtx.textBaseline = 'middle';
      hudCtx.fillText(label, scr.x, ly - 0.5);
      hudCtx.restore();
    });
  }

  // 依造景資料更新一件主景的實際物件；locate = true 時順便做擺放避讓（不穿出玻璃、不壓食盤）
  function refreshHardItem(kind, spec, locate) {
    const obj = findHard(kind, spec.id);
    if (!obj) return null;
    Object.assign(obj, HARD_MAKE[kind](spec));
    if (locate) {
      const tw = Math.max(1, state.tankRight - state.tankLeft);
      const hz = Math.max(1, state.halfDepth || 220);
      const p = PhysicsEngine.resolveHardscapePlacement(physKind(kind), obj, obj.x, obj.z);
      spec.x = round3((p.x - state.tankLeft) / tw);
      spec.z = round3(p.z / hz);
      Object.assign(obj, HARD_MAKE[kind](spec));
    }
    Ada3DEngine.previewHardscape(physKind(kind), obj);
    if (kind === 'rock') PhysicsEngine.liftShrimpsOntoRock(obj);
    return obj;
  }

  // 主景編輯完成：重新產生碎石、草毯、附生草，重建主景 3D 與碰撞，蝦重新找落腳處
  function commitHardscapeEdit() {
    clearTimeout(hardCommitTimer);
    hardCommitTimer = 0;
    App.rebuildDerivedScape();
    Ada3DEngine.rebuildHardscape3D();
    PhysicsEngine.syncStaticRocks();
    // 造景小物不可被移動過來的主景壓住：重新做一次擺放避讓
    for (const d of state.decorations) resettleDecor(d);
    const tp = PhysicsEngine.resolveTrayPlacement(state.feedingTray.x, state.feedingTray.z || 114);
    if (Math.abs(tp.x - state.feedingTray.x) > 0.5 || Math.abs(tp.z - (state.feedingTray.z || 114)) > 0.5) {
      state.feedingTray.x = tp.x;
      state.feedingTray.z = tp.z;
      App.syncFeedingTrayY();
      PhysicsEngine.syncTray(true);
    }
    releaseShrimpAnchors();
    saveState();
  }
  // 連續操作（滾輪、按住按鈕、雙指）時延後重建，避免每一格都重建
  function scheduleHardCommit() {
    clearTimeout(hardCommitTimer);
    hardCommitTimer = setTimeout(commitHardscapeEdit, 320);
  }

  function resettleDecor(d) {
    const resolved = PhysicsEngine.resolveDecorPlacement(d, d.x, App.getDecorZ(d));
    const yOff = (d.type === 'shell' || d.type === 'seiryu') ? 2 : 5;
    d.x = resolved.x;
    d.z = resolved.z;
    d.y = App.getSubstrateY(d.x, d.z) + yOff;
    PhysicsEngine.rebuildWoodCapsules();
  }

  const wrapAngle = (a) => {
    let v = a % (Math.PI * 2);
    if (v > Math.PI) v -= Math.PI * 2;
    if (v < -Math.PI) v += Math.PI * 2;
    return round3(v);
  };

  // 對選取的物件做一個編輯動作
  //   op: 'rotate'（amount = 弧度）、'scale'（倍率）、'height'（倍率）、'setRotate'／'setScale'／'setHeight'（絕對值，雙指手勢用）
  function editSelected(op, amount, opts = {}) {
    if (!state.sel) return;
    const k = state.sel.kind;
    if (k === 'decor') {
      const d = selectedDecor();
      if (!d) return;
      if (op === 'rotate') d.rot = wrapAngle((d.rot || 0) + amount);
      else if (op === 'setRotate') d.rot = wrapAngle(amount);
      else if (op === 'scale') d.scale = Math.max(0.68, Math.min(1.48, d.scale * amount));
      else if (op === 'setScale') d.scale = Math.max(0.68, Math.min(1.48, amount));
      else if (op === 'height' && isClumpDecor(d)) d.h = Math.max(0.5, Math.min(1.8, (d.h || 1) * amount));
      else if (op === 'setHeight' && isClumpDecor(d)) d.h = Math.max(0.5, Math.min(1.8, amount));
      else return;
      resettleDecor(d);
      if (!opts.quiet) saveState();
      return;
    }
    const sp = findSpec(k, state.sel.id);
    if (!sp) return;
    if (op === 'rotate' || op === 'setRotate') {
      if (isPlantKind(k)) return;
      sp.rot = wrapAngle(op === 'rotate' ? (sp.rot || 0) + amount : amount);
    } else if (op === 'scale' || op === 'setScale') {
      if (isPlantKind(k)) return;
      const lo = k === 'wood' ? 0.6 : 0.5, hi = k === 'wood' ? 1.4 : 1.8;
      const prev = sp.s || 1;
      let ns = Math.max(lo, Math.min(hi, op === 'scale' ? prev * amount : amount));
      if (sp.k === 'black') {
        // 黑岩的網格依尺寸快取：以 0.05 為一格，避免連續縮放時每一格都重新產生網格
        ns = Math.round(ns / 0.05) * 0.05;
        if (op === 'scale' && Math.abs(ns - prev) < 0.001) ns = prev + (amount > 1 ? 0.05 : -0.05);
        ns = Math.max(lo, Math.min(hi, ns));
      }
      sp.s = Math.round(ns * 100) / 100;
    } else if (op === 'height' || op === 'setHeight') {
      if (!isPlantKind(k)) return;
      const hi = k === 'stem' ? 0.85 : 0.8;
      sp.h = round3(Math.max(0.06, Math.min(hi, op === 'height' ? sp.h * amount : amount)));
    } else {
      return;
    }
    refreshHardItem(k, sp, true);
    if (!opts.noCommit) scheduleHardCommit();
  }

  // 刪除選取的物件
  function deleteSelected() {
    if (!state.sel) return;
    const k = state.sel.kind;
    if (k === 'decor') {
      const idx = state.decorations.findIndex((d) => d.id === state.sel.id);
      if (idx === -1) return;
      const removed = state.decorations.splice(idx, 1)[0];
      PhysicsEngine.rebuildWoodCapsules();
      selectObject(null);
      SoundEngine.playPlaceDecor();
      saveState();
      App.showToast(`已移除「${DECOR_META[removed.type].name}」`);
      return;
    }
    const arr = state.scape && state.scape[HARD_SPEC_KEY[k]];
    if (!arr) return;
    const idx = arr.findIndex((sp) => sp.id === state.sel.id);
    if (idx === -1) return;
    const name = selectionLabel();
    Ada3DEngine.hideHardscape(physKind(k), state.sel.id);
    arr.splice(idx, 1);
    App.materializeScape(state.scape);
    selectObject(null);
    commitHardscapeEdit();
    SoundEngine.playPlaceDecor();
    App.showToast(`已移除「${name}」`);
  }

  // 複製選取的物件（放在旁邊）
  function duplicateSelected() {
    if (!state.sel) return;
    const k = state.sel.kind;
    if (k === 'decor') {
      const d = selectedDecor();
      if (!d) return;
      if (state.decorations.length >= App.MAX_DECORATIONS) {
        App.showToast(`造景已達上限（${App.MAX_DECORATIONS} 件）`);
        return;
      }
      const copy = App.createDecoration(d.type, {
        x: d.x + 46 * d.scale, z: App.getDecorZ(d) + 18, scale: d.scale, flip: d.flip, rot: d.rot, h: d.h, seed: d.seed + 3.7
      });
      resettleDecor(copy);
      state.decorations.push(copy);
      PhysicsEngine.triggerHardscapeDrop(copy, PhysicsEngine.getDecorFootprintRadius(copy));
      PhysicsEngine.rebuildWoodCapsules();
      selectObject('decor', copy.id);
      SoundEngine.playPlaceDecor();
      saveState();
      return;
    }
    addHardscape(k, findSpec(k, state.sel.id));
  }

  // 新增主景：kind = 'stone' | 'black' | 'wood' | 'tree' | 'stem' | 'grass'；template 給定時複製它
  function addHardscape(kind, template) {
    if (!state.scape) return;
    const sc = state.scape;
    const specKind = kind === 'stone' || kind === 'black' ? 'rock' : (kind === 'tree' ? 'wood' : kind);
    const key = HARD_SPEC_KEY[specKind];
    const limit = specKind === 'rock' ? App.MAX_HARDSCAPE_ROCKS : (specKind === 'wood' ? App.MAX_HERO_WOODS : App.MAX_PLANT_CLUSTERS);
    if (sc[key].length >= limit) {
      App.showToast(`這類物件已達上限（${limit} 件）`);
      return;
    }
    const pre = specKind === 'rock' ? 'r' : (specKind === 'wood' ? 'w' : (specKind === 'stem' ? 'p' : 'g'));
    const id = `${pre}${sc.nextId++}`;
    let sp;
    if (template) {
      sp = JSON.parse(JSON.stringify(template));
      sp.id = id;
      sp.x = Math.min(0.95, sp.x + 0.06);
      sp.z = Math.max(-0.95, Math.min(0.95, sp.z + 0.06));
      delete sp.epi;
    } else {
      const x = 0.3 + Math.random() * 0.4;
      if (kind === 'black') {
        sp = { id, k: 'black', x, z: -0.1, w: 0.11, h: 0.26, d: 0.22, rot: (Math.random() - 0.5) * 0.8, s: 1,
          taper: 0.72, peakX: (Math.random() - 0.5) * 0.3, dip: 0.08, layers: 6, jag: 0.8, moss: true, seed: 2000 + Math.floor(Math.random() * 5000) };
      } else if (kind === 'stone') {
        sp = { id, k: 'stone', x, z: -0.05, rx: 0.07, ry: 0.12, tilt: (Math.random() - 0.5) * 0.5, moss: true,
          rot: 0, s: 1, seed: 20 + Math.floor(Math.random() * 200) };
      } else if (kind === 'wood') {
        sp = { id, side: Math.random() < 0.5 ? 'left' : 'right', x, z: -0.2, rot: 0, s: 0.9 };
      } else if (kind === 'tree') {
        sp = { id, form: 'tree', side: x < 0.5 ? 'left' : 'right', x, z: -0.15, rot: 0, s: 0.85 };
      } else if (kind === 'stem') {
        const pal = App.STEM_PALETTES[Math.floor(Math.random() * App.STEM_PALETTES.length)];
        sp = { id, x, z: -0.62, n: 11, h: 0.42, pal, s: 1 };
      } else {
        sp = { id, kind: 'hair', x, z: -0.5, n: 8, h: 0.26, s: 1 };
      }
    }
    sc[key].push(sp);
    App.materializeScape(sc);
    refreshHardItem(specKind, sp, true);
    App.rebuildDerivedScape();
    Ada3DEngine.rebuildHardscape3D();
    selectObject(specKind, id);
    commitHardscapeEdit();
    SoundEngine.playPlaceDecor();
    const nm = specKind === 'rock' ? rockName(sp) : HARD_NAME[sp.form === 'tree' ? 'tree' : specKind];
    App.showToast(`已放入「${nm}」：拖曳移動，旋轉、縮放、高度在下方面板調整`, 3000);
  }

  // 換品種：有莖草叢換顏色；細葉草叢換種類（細毛、帶狀、緞帶）
  const GRASS_KIND_ORDER = ['hair', 'band', 'ribbon'];
  const GRASS_KIND_NAME = { hair: '細毛草', band: '帶狀草', ribbon: '緞帶草' };
  function cycleVariety() {
    if (!state.sel) return false;
    const k = state.sel.kind;
    if (k === 'rock') {
      // 主景石：青龍石 ↔ 火山石（只換外觀，位置與碰撞不變）
      const rs = findSpec('rock', state.sel.id);
      if (!rs || rs.k !== 'stone') return false;
      if (rs.lava) delete rs.lava;
      else rs.lava = true;
      refreshHardItem('rock', rs, false);
      commitHardscapeEdit();
      syncDecorActionButtons();
      App.showToast(`換成「${rockName(rs)}」`, 1600);
      return true;
    }
    if (!isPlantKind(k)) return false;
    const sp = findSpec(k, state.sel.id);
    if (!sp) return false;
    if (k === 'stem') {
      const pals = App.STEM_PALETTES;
      sp.pal = pals[(pals.indexOf(sp.pal) + 1) % pals.length];
    } else {
      sp.kind = GRASS_KIND_ORDER[(GRASS_KIND_ORDER.indexOf(sp.kind) + 1) % GRASS_KIND_ORDER.length];
      App.showToast(`換成「${GRASS_KIND_NAME[sp.kind]}」`, 1600);
    }
    refreshHardItem(k, sp, true);
    commitHardscapeEdit();
    return true;
  }

  // 依序選取缸內所有物件（鍵盤與螢幕閱讀器使用者也能選到每一件）
  function cycleSelection(dir) {
    const list = [];
    for (const r of state.rocks || []) list.push(['rock', r.id]);
    for (const w of state.valleyWoods || []) list.push(['wood', w.id]);
    for (const c of state.stemClusters || []) list.push(['stem', c.id]);
    for (const c of state.grassClusters || []) list.push(['grass', c.id]);
    for (const d of state.decorations) list.push(['decor', d.id]);
    if (!list.length) {
      App.showToast('缸內還沒有物件，可以從上方分頁放入石頭、流木或水草');
      return;
    }
    let idx = -1;
    if (state.sel) idx = list.findIndex((e) => e[0] === state.sel.kind && e[1] === state.sel.id);
    const next = idx < 0 ? (dir > 0 ? 0 : list.length - 1) : (idx + dir + list.length) % list.length;
    selectObject(list[next][0], list[next][1]);
  }

  // 方向鍵微調位置：dxr 是缸寬比例，dzr 是半深比例
  function nudgeSelected(dxr, dzr) {
    if (!state.sel) return;
    const tw = Math.max(1, state.tankRight - state.tankLeft);
    const hz = Math.max(1, state.halfDepth || 220);
    if (state.sel.kind === 'decor') {
      const d = selectedDecor();
      if (!d) return;
      const zLim = Math.max(60, hz - 32);
      const r = PhysicsEngine.resolveDecorPlacement(d, d.x + dxr * tw, Math.max(-zLim, Math.min(zLim, App.getDecorZ(d) + dzr * hz)));
      d.x = r.x;
      d.z = r.z;
      d.y = App.getSubstrateY(d.x, d.z) + ((d.type === 'shell' || d.type === 'seiryu') ? 2 : 5);
      PhysicsEngine.rebuildWoodCapsules();
      saveState();
      return;
    }
    const k = state.sel.kind;
    const sp = findSpec(k, state.sel.id);
    const obj = findHard(k, state.sel.id);
    if (!sp || !obj) return;
    const p = PhysicsEngine.resolveHardscapePlacement(physKind(k), obj, obj.x + dxr * tw, Math.max(-(hz - 14), Math.min(hz - 14, obj.z + dzr * hz)));
    sp.x = round3((p.x - state.tankLeft) / tw);
    sp.z = round3(p.z / hz);
    Object.assign(obj, HARD_MAKE[k](sp));
    Ada3DEngine.previewHardscape(physKind(k), obj);
    if (k === 'wood') PhysicsEngine.rebuildWoodCapsules();
    if (k === 'rock') PhysicsEngine.liftShrimpsOntoRock(obj);
    scheduleHardCommit();
  }

  // 拖曳主景：左右跟著游標，上下拖曳改變前後位置；每一格都做擺放避讓
  function dragHardTo(sx, sy) {
    const dh = state.dragHard;
    const obj = findHard(dh.kind, dh.id);
    const sp = findSpec(dh.kind, dh.id);
    if (!obj || !sp) return;
    if (!dh.moved && Math.hypot(sx - dh.startX, sy - dh.startY) < 4) return;
    dh.moved = true;
    const tw = Math.max(1, state.tankRight - state.tankLeft);
    const hz = Math.max(1, state.halfDepth || 220);
    const zLim = hz - 14;
    const candZ = Math.max(-zLim, Math.min(zLim, dh.startZ + (sy - dh.startY) * 1.45));
    const wPt = Ada3DEngine.screenToWorld(sx, sy, candZ);
    const p = PhysicsEngine.resolveHardscapePlacement(physKind(dh.kind), obj, wPt.x + dh.offX, candZ);
    sp.x = round3((p.x - state.tankLeft) / tw);
    sp.z = round3(p.z / hz);
    Object.assign(obj, HARD_MAKE[dh.kind](sp));
    Ada3DEngine.previewHardscape(physKind(dh.kind), obj);
    if (dh.kind === 'wood') PhysicsEngine.rebuildWoodCapsules();
    if (dh.kind === 'rock') PhysicsEngine.liftShrimpsOntoRock(obj);
  }

  // ---- 雙指手勢（手機）：兩指距離 = 縮放（水草為高度），兩指轉動 = 旋轉
  const touchPts = new Map();
  const pinch = { active: false, d0: 1, a0: 0, s0: 1, r0: 0, h0: 1, changed: false, pendingCommit: false, prevSel: null, downAt: 0, downX: 0, downY: 0 };
  function pinchGeom() {
    const it = touchPts.values();
    const a = it.next().value;
    const b = it.next().value;
    return { d: Math.max(12, Math.hypot(b.x - a.x, b.y - a.y)), a: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  function selValues() {
    if (!state.sel) return null;
    if (state.sel.kind === 'decor') {
      const d = selectedDecor();
      return d ? { s: d.scale, r: d.rot || 0, h: d.h || 1 } : null;
    }
    const sp = findSpec(state.sel.kind, state.sel.id);
    return sp ? { s: sp.s || 1, r: sp.rot || 0, h: sp.h || 1 } : null;
  }
  function beginPinch() {
    const v = selValues();
    if (!v) return;
    if (state.dragHard && state.dragHard.moved) pinch.pendingCommit = true;
    state.dragHard = null;
    state.draggingDecorId = null;
    state.draggingTray = false;
    const g = pinchGeom();
    pinch.active = true;
    pinch.d0 = g.d;
    pinch.a0 = g.a;
    pinch.s0 = v.s;
    pinch.r0 = v.r;
    pinch.h0 = v.h;
    pinch.changed = false;
  }
  function updatePinch() {
    if (touchPts.size < 2 || !state.sel) return;
    const g = pinchGeom();
    const ratio = g.d / pinch.d0;
    let dA = g.a - pinch.a0;
    if (dA > Math.PI) dA -= Math.PI * 2;
    if (dA < -Math.PI) dA += Math.PI * 2;
    const opts = { noCommit: true, quiet: true };
    if (isPlantKind(state.sel.kind)) {
      editSelected('setHeight', pinch.h0 * ratio, opts);
    } else {
      editSelected('setScale', pinch.s0 * ratio, opts);
      editSelected('setRotate', pinch.r0 - dA, opts);
    }
    pinch.changed = true;
  }
  function endPinch() {
    pinch.active = false;
    const changed = pinch.changed || pinch.pendingCommit;
    pinch.changed = false;
    pinch.pendingCommit = false;
    if (!state.sel || !changed) return;
    if (state.sel.kind === 'decor') {
      const d = selectedDecor();
      if (d) resettleDecor(d);
      saveState();
    } else {
      commitHardscapeEdit();
    }
  }

  // 按住按鈕可連續調整（旋轉、縮放、高度）；鍵盤 Enter／空白鍵仍是單次
  function bindRepeat(btn, fn) {
    if (!btn) return;
    let timer = 0;
    let fromPointer = false;
    const stop = () => {
      clearTimeout(timer);
      clearInterval(timer);
      timer = 0;
    };
    btn.addEventListener('pointerdown', (evt) => {
      if (btn.disabled || evt.button !== 0) return;
      fromPointer = true;
      fn();
      stop();
      timer = setTimeout(() => {
        timer = setInterval(() => {
          if (btn.disabled) { stop(); return; }
          fn();
        }, 90);
      }, 380);
    });
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((t) => btn.addEventListener(t, stop));
    btn.addEventListener('click', () => {
      if (fromPointer) { fromPointer = false; return; }
      fn();
    });
  }

  function getScreenCoords(evt) {
    const rect = hudCanvas.getBoundingClientRect();
    return { sx: evt.clientX - rect.left, sy: evt.clientY - rect.top };
  }

  // 真 6-DOF 自由視角滑鼠與鍵盤狀態（左鍵 360° 無限旋轉、右鍵／中鍵／Shift+左鍵 3D 平移、WASD+QE 自由飛行）
  const orbitDrag = {
    active: false,
    action: 'rotate', // 'rotate' | 'pan'
    button: -1,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    totalMove: 0,
    suppressContextTap: false
  };

  const heldKeys = new Set();

  function performObserveClick(sx, sy) {
    const hitRadiusScale = Math.max(1.0, Ada3DEngine.activeScale * 0.9);
    const maxShrimpZ = Math.max(70, (state.halfDepth || 220) - 14);
    let bestShrimp = null;
    let bestDist = Infinity;
    for (const s of state.shrimps) {
      const scr = Ada3DEngine.worldToScreen(s.x, s.y - 2, Math.max(-maxShrimpZ, Math.min(maxShrimpZ, s.zDepth)));
      if (!scr.visible) continue;
      const d = Math.hypot(scr.x - sx, scr.y - sy);
      const limit = 21 * s.scale * hitRadiusScale;
      if (d < limit && d < bestDist) {
        bestDist = d;
        bestShrimp = s;
      }
    }

    if (bestShrimp) {
      if (state.cruiseOn) {
        // 巡遊中點蝦＝指定跟拍這隻（不再自動換下一隻）
        lockCruiseOn(bestShrimp, false);
      }
      openShrimpCard(bestShrimp);
      return;
    }

    // 智能缸：點上蓋掀開／闔上左蓋，點前緣螢幕換下一張狀態卡
    const lidHit = state.tankStyle === 'smart' && Ada3DEngine.hitSmartLid ? Ada3DEngine.hitSmartLid(sx, sy) : null;
    if (lidHit === 'screen') {
      Ada3DEngine.nextSmartCard();
      SoundEngine.playGlassTap();
      return;
    }
    if (lidHit === 'lid') {
      toggleLid();
      return;
    }

    if (hitTestTrayScreen(sx, sy)) {
      feedShrimp();
      return;
    }

    const waterHit = Ada3DEngine.screenToWaterSurface(sx, sy);
    if (waterHit) {
      App.pushWaterWave3D(waterHit.x, waterHit.z, 0.85);
      SoundEngine.playPlop();
      return;
    }

    const wPt = Ada3DEngine.screenToWorld(sx, sy, 0);
    if (wPt.x > state.tankLeft && wPt.x < state.tankRight && Math.abs(wPt.y - state.tankTop) < 42) {
      App.pushWaterWave3D(wPt.x, wPt.z || 0, 0.85);
      SoundEngine.playPlop();
      return;
    }

    if (state.selectedShrimpId !== null) closeShrimpCard();
    if (pickerOpen || viewPanelOpen || settingsOpen || waterPanelOpen || dockMoreOpen || (App.MusicPlayer && App.MusicPlayer.isOpen)) closeSubPopovers();
  }

  // ---------- 觀察模式的雙指捏合縮放（手機） ----------
  const camTouches = new Map();
  const camPinch = { active: false, dRef: 1 };
  function camPinchGeom() {
    const it = camTouches.values();
    const a = it.next().value;
    const b = it.next().value;
    return { d: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), mx: (a.x + b.x) * 0.5, my: (a.y + b.y) * 0.5 };
  }
  function beginCamPinch() {
    // 第一指可能已經開始旋轉鏡頭：取消，不當成點擊
    if (orbitDrag.active) {
      if (hudCanvas.releasePointerCapture && orbitDrag.pointerId !== null) {
        try { hudCanvas.releasePointerCapture(orbitDrag.pointerId); } catch (_) {}
      }
      orbitDrag.active = false;
      orbitDrag.button = -1;
      orbitDrag.pointerId = null;
    }
    camPinch.active = true;
    camPinch.dRef = camPinchGeom().d;
  }
  function updateCamPinch() {
    if (camTouches.size < 2) return;
    const g = camPinchGeom();
    const ratio = g.d / camPinch.dRef;
    // 手指距離每變化約 8% 推近或拉遠一格（一格＝滾輪一格）
    if (ratio > 1.08 || ratio < 1 / 1.08) {
      Ada3DEngine.handleWheelZoom(ratio > 1 ? -1 : 1, g.mx, g.my);
      camPinch.dRef = g.d;
    }
  }

  function handlePointerDown(evt) {
    wakeUI();
    SoundEngine.syncAmbience();
    const { sx, sy } = getScreenCoords(evt);

    if (state.mode === 'decor') {
      if (evt.button === 2) return;
      // 雙指：縮放／旋轉／調高度（手機）
      touchPts.set(evt.pointerId, { x: sx, y: sy });
      if (hudCanvas.setPointerCapture) {
        try { hudCanvas.setPointerCapture(evt.pointerId); } catch (_) {}
      }
      if (touchPts.size === 1) {
        // 記下第一指按下前的選取：雙指手勢通常是「先選好物件，再兩指一起放上去」，
        // 第一指剛好落在空白處（取消了選取）時，要還原成原本選取的物件
        pinch.prevSel = state.sel ? { kind: state.sel.kind, id: state.sel.id } : null;
        pinch.downAt = performance.now();
        pinch.downX = sx;
        pinch.downY = sy;
      }
      if (touchPts.size === 2) {
        const first = touchPts.values().next().value;
        const quick = performance.now() - pinch.downAt < 450 && Math.hypot(first.x - pinch.downX, first.y - pinch.downY) < 12;
        if (quick && pinch.prevSel && !state.sel) {
          state.dragHard = null;
          state.draggingDecorId = null;
          state.draggingTray = false;
          selectObject(pinch.prevSel.kind, pinch.prevSel.id);
        }
        if (state.sel) {
          beginPinch();
          return;
        }
      }
      if (touchPts.size > 2 || pinch.active) return;
      if (hitTestTrayScreen(sx, sy)) {
        const curTrayZ = state.feedingTray.z || 114;
        const wPt = Ada3DEngine.screenToWorld(sx, sy, curTrayZ);
        selectObject(null);
        state.draggingDecorId = null;
        state.draggingTray = true;
        state.dragOffsetX = state.feedingTray.x - wPt.x;
        state.dragStartScreenY = sy;
        state.dragStartZ = curTrayZ;
        state.feedingTray.settleY = 5;
        state.feedingTray.settleVy = 0;
        hudCanvas.style.cursor = 'grabbing';
        syncDecorActionButtons();
        if (hudCanvas.setPointerCapture) {
          try { hudCanvas.setPointerCapture(evt.pointerId); } catch (_) {}
        }
        return;
      }

      const hit = hitTestDecorationScreen(sx, sy);
      if (hit) {
        const curZ = App.getDecorZ(hit);
        const wPt = Ada3DEngine.screenToWorld(sx, sy, curZ);
        selectObject('decor', hit.id);
        state.draggingDecorId = hit.id;
        state.draggingTray = false;
        state.dragOffsetX = hit.x - wPt.x;
        state.dragStartScreenY = sy;
        state.dragStartZ = curZ;
        hudCanvas.style.cursor = 'grabbing';
        return;
      }
      // 主景：石頭、黑岩、流木、水草叢
      const hard = hitTestHardscapeScreen(sx, sy);
      if (hard) {
        const obj = findHard(hard.kind, hard.id);
        selectObject(hard.kind, hard.id);
        state.draggingDecorId = null;
        state.draggingTray = false;
        if (obj) {
          const wPt = Ada3DEngine.screenToWorld(sx, sy, obj.z);
          state.dragHard = { kind: hard.kind, id: hard.id, offX: obj.x - wPt.x, startX: sx, startY: sy, startZ: obj.z, moved: false };
          hudCanvas.style.cursor = 'grabbing';
        }
        return;
      }
      selectObject(null);
      state.draggingDecorId = null;
      state.draggingTray = false;
      state.dragHard = null;
      return;
    }

    // 觀察／輕觸模式下：手機雙指捏合＝鏡頭推近拉遠（和滑鼠滾輪相同）
    if (evt.pointerType === 'touch') {
      camTouches.set(evt.pointerId, { x: sx, y: sy });
      if (camTouches.size === 2) {
        beginCamPinch();
        return;
      }
      if (camPinch.active || camTouches.size > 2) return;
    }

    // 觀察／輕觸模式下：支援右鍵與中鍵拖曳（自由視角下右鍵／中鍵為 3D 平移；預設視角下右鍵拖曳旋轉、中鍵拖曳平移）
    if (evt.button === 2 || evt.button === 1) {
      if (evt.button === 1) evt.preventDefault();
      orbitDrag.active = true;
      orbitDrag.button = evt.button;
      orbitDrag.action = (evt.button === 1 || state.viewMode === 'orbit') ? 'pan' : 'rotate';
      orbitDrag.pointerId = evt.pointerId;
      orbitDrag.lastX = sx;
      orbitDrag.lastY = sy;
      orbitDrag.totalMove = 0;
      if (hudCanvas.setPointerCapture) {
        try { hudCanvas.setPointerCapture(evt.pointerId); } catch (_) {}
      }
      return;
    }

    if (state.mode === 'tap') {
      const glassHit = Ada3DEngine.screenToTankGlass(sx, sy) || Ada3DEngine.screenToWaterSurface(sx, sy);
      if (glassHit) {
        tapGlass(glassHit.x, glassHit.y, glassHit.z ?? 18, glassHit.face || 'front');
      }
      return;
    }

    // 「⑨ 自由視角」模式下：左鍵拖曳 360° 無限旋轉，Shift+左鍵拖曳 3D 平移，原地輕點仍可選取觀賞蝦或點餵食皿！
    if ((state.viewMode === 'orbit' || evt.shiftKey) && !state.cruiseOn && evt.button === 0) {
      orbitDrag.active = true;
      orbitDrag.button = 0;
      orbitDrag.action = evt.shiftKey ? 'pan' : 'rotate';
      orbitDrag.pointerId = evt.pointerId;
      orbitDrag.lastX = sx;
      orbitDrag.lastY = sy;
      orbitDrag.totalMove = 0;
      if (hudCanvas.setPointerCapture) {
        try { hudCanvas.setPointerCapture(evt.pointerId); } catch (_) {}
      }
      return;
    }

    performObserveClick(sx, sy);
  }

  function handlePointerMove(evt) {
    wakeUI();
    const { sx, sy } = getScreenCoords(evt);

    if (camTouches.has(evt.pointerId)) {
      camTouches.set(evt.pointerId, { x: sx, y: sy });
      if (camPinch.active) {
        updateCamPinch();
        return;
      }
    }

    if (orbitDrag.active) {
      const dx = sx - orbitDrag.lastX;
      const dy = sy - orbitDrag.lastY;
      orbitDrag.lastX = sx;
      orbitDrag.lastY = sy;
      orbitDrag.totalMove += Math.hypot(dx, dy);

      if (orbitDrag.totalMove > 4.0) {
        if (state.viewMode !== 'orbit' || state.cruiseOn) {
          Ada3DEngine.syncOrbitFromActive();
          state.cruiseOn = false;
          state.viewMode = 'orbit';
          syncToggleButtons();
        }
        if (orbitDrag.button === 2) {
          orbitDrag.suppressContextTap = true;
        }
        if (orbitDrag.action === 'pan' || evt.shiftKey) {
          Ada3DEngine.panFreeCamera(dx, dy);
          hudCanvas.style.cursor = 'move';
        } else {
          Ada3DEngine.adjustOrbit(-dx * 0.0048, dy * 0.0042);
          hudCanvas.style.cursor = 'grabbing';
        }
      }
      return;
    }

    if (state.mode === 'decor') {
      if (touchPts.has(evt.pointerId)) touchPts.set(evt.pointerId, { x: sx, y: sy });
      if (pinch.active) {
        updatePinch();
        return;
      }
      if (state.dragHard) {
        dragHardTo(sx, sy);
        return;
      }
      if (state.draggingTray) {
        const zLim = Math.max(60, (state.halfDepth || 220) - 48);
        const candZ = Math.max(-zLim, Math.min(zLim, state.dragStartZ + (sy - state.dragStartScreenY) * 1.45));
        const wPt = Ada3DEngine.screenToWorld(sx, sy, candZ);
        const candX = wPt.x + state.dragOffsetX;
        const resolved = PhysicsEngine.resolveTrayPlacement(candX, candZ);
        state.feedingTray.x = resolved.x;
        state.feedingTray.z = resolved.z;
        state.feedingTray.settleY = 5;
        state.feedingTray.settleVy = 0;
        App.syncFeedingTrayY();
        return;
      }
      if (state.draggingDecorId !== null) {
        const target = state.decorations.find((d) => d.id === state.draggingDecorId);
        if (!target) return;
        const zLim = Math.max(60, (state.halfDepth || 220) - 32);
        const candZ = Math.max(-zLim, Math.min(zLim, state.dragStartZ + (sy - state.dragStartScreenY) * 1.45));
        const wPt = Ada3DEngine.screenToWorld(sx, sy, candZ);
        const candX = wPt.x + state.dragOffsetX;
        const resolved = PhysicsEngine.resolveDecorPlacement(target, candX, candZ);
        const yOff = (target.type === 'shell' || target.type === 'seiryu') ? 2 : 5;
        target.x = resolved.x;
        target.z = resolved.z;
        target.y = App.getSubstrateY(resolved.x, resolved.z) + yOff;
        target.settleY = 6;
        target.settleVy = 0;
        return;
      }
      const hover = hitTestTrayScreen(sx, sy) || hitTestDecorationScreen(sx, sy) || hitTestHardscapeScreen(sx, sy);
      hudCanvas.style.cursor = hover ? 'grab' : 'default';
      return;
    }

    if (state.mode === 'observe') {
      if (hitTestTrayScreen(sx, sy)) {
        hudCanvas.style.cursor = 'pointer';
      } else if (state.viewMode === 'orbit' && !state.cruiseOn) {
        hudCanvas.style.cursor = 'grab';
      } else {
        hudCanvas.style.cursor = 'default';
      }
    }
  }

  function handlePointerUp(evt) {
    if (evt && camTouches.has(evt.pointerId)) {
      camTouches.delete(evt.pointerId);
      if (camPinch.active) {
        if (camTouches.size < 2) camPinch.active = false;
        if (camTouches.size === 0) saveState();
        return;
      }
    }
    if (orbitDrag.active) {
      const wasLeftClick = orbitDrag.button === 0 && orbitDrag.totalMove <= 4.5;
      const movedOrbit = orbitDrag.totalMove > 4.5;
      const pid = orbitDrag.pointerId;
      orbitDrag.active = false;
      orbitDrag.button = -1;
      orbitDrag.pointerId = null;
      if (hudCanvas.releasePointerCapture && pid !== null) {
        try { hudCanvas.releasePointerCapture(pid); } catch (_) {}
      }
      if (wasLeftClick && evt) {
        const { sx, sy } = getScreenCoords(evt);
        performObserveClick(sx, sy);
      } else if (movedOrbit) {
        saveState();
      }
      hudCanvas.style.cursor = (state.mode === 'observe' && state.viewMode === 'orbit' && !state.cruiseOn) ? 'grab' : 'default';
      return;
    }

    if (evt && touchPts.has(evt.pointerId)) touchPts.delete(evt.pointerId);
    if (pinch.active) {
      if (touchPts.size < 2) endPinch();
      if (evt && hudCanvas.releasePointerCapture) {
        try { hudCanvas.releasePointerCapture(evt.pointerId); } catch (_) {}
      }
      return;
    }
    if (state.dragHard) {
      const dh = state.dragHard;
      state.dragHard = null;
      if (dh.moved) {
        commitHardscapeEdit();
        const obj = findHard(dh.kind, dh.id);
        if (obj) App.pushWaterWave3D(obj.x, obj.z, isPlantKind(dh.kind) ? 0.3 : 0.55);
        SoundEngine.playPlaceDecor();
      }
      hudCanvas.style.cursor = 'grab';
      if (evt && hudCanvas.releasePointerCapture) {
        try { hudCanvas.releasePointerCapture(evt.pointerId); } catch (_) {}
      }
      return;
    }
    if (state.draggingTray) {
      App.syncFeedingTrayY();
      PhysicsEngine.triggerHardscapeDrop(state.feedingTray, 37.5);
      App.pushWaterWave3D(state.feedingTray.x, state.feedingTray.z || 114, 0.45);
      SoundEngine.playPlaceDecor();
      saveState();
      state.draggingTray = false;
      hudCanvas.style.cursor = 'grab';
      if (evt && hudCanvas.releasePointerCapture) {
        try { hudCanvas.releasePointerCapture(evt.pointerId); } catch (_) {}
      }
      return;
    }
    if (state.draggingDecorId === null) return;
    const target = state.decorations.find((d) => d.id === state.draggingDecorId);
    if (target) {
      const dz = App.getDecorZ(target);
      const resolved = PhysicsEngine.resolveDecorPlacement(target, target.x, dz);
      const yOff = (target.type === 'shell' || target.type === 'seiryu') ? 2 : 5;
      target.x = resolved.x;
      target.z = resolved.z;
      target.y = App.getSubstrateY(target.x, target.z) + yOff;
      PhysicsEngine.triggerHardscapeDrop(target, PhysicsEngine.getDecorFootprintRadius(target));
      App.pushWaterWave3D(target.x, target.z, 0.42);
      SoundEngine.playPlaceDecor();
      saveState();
    }
    state.draggingDecorId = null;
    hudCanvas.style.cursor = 'grab';
    if (evt && hudCanvas.releasePointerCapture) {
      try { hudCanvas.releasePointerCapture(evt.pointerId); } catch (_) {}
    }
  }

  function setMode(nextMode) {
    wakeUI();
    closeSubPopovers();
    state.mode = nextMode;
    modeTapBtn.classList.toggle('active', nextMode === 'tap');
    modeDecorBtn.classList.toggle('active', nextMode === 'decor');
    // 讀屏軟體：模式切換鈕念出目前是否開著
    modeTapBtn.setAttribute('aria-pressed', nextMode === 'tap' ? 'true' : 'false');
    modeDecorBtn.setAttribute('aria-pressed', nextMode === 'decor' ? 'true' : 'false');
    decorPanel.classList.toggle('visible', nextMode === 'decor');
    document.body.classList.toggle('decor-editing', nextMode === 'decor');

    if (nextMode === 'decor') {
      if (App.EcoUI && App.EcoUI.isOpen()) App.EcoUI.close();
      if (state.cruiseOn) {
        state.cruiseOn = false;
        syncToggleButtons();
      }
      Ada3DEngine.targetUserZoom = 1.0;
      closeShrimpCard();
      hudCanvas.style.cursor = 'default';
      syncDecorActionButtons();
    } else {
      // 離開造景模式：還在等待的主景重建馬上完成，並取消選取
      if (hardCommitTimer) commitHardscapeEdit();
      selectObject(null);
      state.draggingDecorId = null;
      state.draggingTray = false;
      state.dragHard = null;
      pinch.active = false;
      touchPts.clear();
      camTouches.clear();
      camPinch.active = false;
      hudCanvas.style.cursor = nextMode === 'tap' ? 'pointer' : 'default';
    }
  }

  function addNewDecoration(type) {
    if (state.decorations.length >= App.MAX_DECORATIONS) {
      App.showToast(`造景已達上限（${App.MAX_DECORATIONS} 件）`);
      return;
    }
    const item = App.createDecoration(type, {
      x: state.tankLeft + (state.tankRight - state.tankLeft) * (0.22 + Math.random() * 0.56)
    });
    const resolved = PhysicsEngine.resolveDecorPlacement(item, item.x, App.getDecorZ(item));
    const yOff = (type === 'shell' || type === 'seiryu') ? 2 : 5;
    item.x = resolved.x;
    item.z = resolved.z;
    item.y = App.getSubstrateY(item.x, item.z) + yOff;
    state.decorations.push(item);
    PhysicsEngine.triggerHardscapeDrop(item, PhysicsEngine.getDecorFootprintRadius(item));
    selectObject('decor', item.id);
    App.pushWaterWave3D(item.x, App.getDecorZ(item), 0.55);
    SoundEngine.playPlaceDecor();
    saveState();
    App.showToast(`已放入「${DECOR_META[type].name}」：拖曳移動，旋轉、縮放在下方工具列調整`, 3000);
  }

  function addShrimpBySpecies(spKey) {
    if (state.shrimps.length >= App.MAX_SHRIMPS) {
      App.showToast(`缸內已達上限 ${App.MAX_SHRIMPS} 隻：可以在蝦的觀察卡「送養」騰出空間`, 3200);
      return;
    }
    const resolvedKey = (spKey === 'random' || !SPECIES[spKey])
      ? SPECIES_KEYS[Math.floor(Math.random() * SPECIES_KEYS.length)]
      : spKey;
    const x = state.tankLeft + (state.tankRight - state.tankLeft) * (0.20 + Math.random() * 0.60);
    const startY = state.tankTop + 36;
    // 店裡買來的通常是亞成蝦到成蝦
    const newShrimp = new Shrimp({ speciesKey: resolvedKey, x, y: startY, growth: Math.min(1, 0.78 + Math.random() * 0.3) });
    const landX = Math.max(state.tankLeft + 34, Math.min(state.tankRight - 34, x + (Math.random() - 0.5) * 110));
    newShrimp.startSwimTo(landX, App.getPerchY(landX, newShrimp.zDepth), newShrimp.zDepth, true);
    state.shrimps.push(newShrimp);

    App.pushWaterWave3D(x, 0, 0.72);
    SoundEngine.playAddShrimp();
    saveState();
    const gLabel = newShrimp.gender === 'F' ? '母蝦' : '公蝦';
    const cLabel = newShrimp.crystalGrade ? ` · ${CRYSTAL_GRADES[newShrimp.crystalGrade].label}` : '';
    App.showToast(`新入缸個體：${SPECIES[resolvedKey].name}（${gLabel}${cLabel}）`);
  }

  // =========================================================
  // 5. 存檔與狀態同步（支援雙構圖獨立造景存檔）
  // =========================================================
  // 啟動時先讀出缸型（缸的尺寸要在第一次建立 3D 前決定）；沒有存檔時預設智能缸
  function readSavedTankStyle() {
    try {
      const keys = [App.STORAGE_KEY, ...(App.LEGACY_STORAGE_KEYS || [])];
      for (const k of keys) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        return parsed && parsed.tankStyle === 'rimless' ? 'rimless' : 'smart';
      }
    } catch (_) {}
    return 'smart';
  }

  // 智能缸：掀開／闔上上蓋左半邊（點上蓋或設定裡的按鈕）
  function toggleLid(force) {
    if (!(Ada3DEngine.smartReady && Ada3DEngine.smartReady())) return;
    const open = Ada3DEngine.toggleSmartLid(force);
    SoundEngine.playLightSwitch();
    syncToggleButtons();
    App.showToast(open ? '已掀開上蓋左半邊' : '已闔上上蓋', 1400);
  }

  function showSmartIntro() {
    if (state.tankStyle !== 'smart' || state.smartIntroShown) return;
    state.smartIntroShown = true;
    App.showToast('智能缸：點上蓋可以掀開左半邊，前緣螢幕顯示水溫與狀態；「設定」裡可以切回無框裸缸', 5200);
    saveState();
  }

  // 切換缸型：智能缸要在缸頂上方留出上蓋的高度，缸的尺寸會變，走和改視窗大小相同的流程
  function setTankStyle(next) {
    if (state.tankStyle === next) return;
    state.tankStyle = next;
    resizeAll();
    PhysicsEngine.syncTray(true);
    syncToggleButtons();
    SoundEngine.playLightSwitch();
    saveState();
    if (next === 'smart' && !state.smartIntroShown) showSmartIntro();
    else App.showToast(next === 'smart' ? '已切換為智能缸：ABS 底座、上蓋與前緣螢幕、自動餵食器' : '已切換為無框超白玻璃裸缸', 2600);
  }

  function saveState() {
    try {
      const tw = Math.max(1, state.tankRight - state.tankLeft);
      storeActiveSlot();
      const payload = {
        layoutStyle: state.scapePreview ? ((activeSlot() || {}).base || state.layoutStyle) : state.layoutStyle,
        scapeSlots: state.scapeSlots,
        activeSlotId: state.scapePreview ? state.scapePreview.returnSlotId : state.activeSlotId,
        viewMode: state.viewMode,
        orbitYaw: Math.round(Ada3DEngine.orbitYaw * 1000) / 1000,
        orbitPitch: Math.round(Ada3DEngine.orbitPitch * 1000) / 1000,
        freeDist: Math.round(Ada3DEngine.freeDist),
        freeTargetRx: Math.round((Ada3DEngine.freeTargetX / Math.max(1, state.width)) * 1000) / 1000,
        freeTargetRy: Math.round((-Ada3DEngine.freeTargetY3D / Math.max(1, state.height)) * 1000) / 1000,
        freeTargetRz: Math.round((Ada3DEngine.freeTargetZ / Math.max(1, state.halfDepth || 220)) * 1000) / 1000,
        lightMode: state.lightMode,
        deskMode: state.deskMode,
        tankStyle: state.tankStyle,
        smartIntroShown: Boolean(state.smartIntroShown),
        flowOn: state.flowOn,
        soundOn: state.soundOn,
        ambienceOn: state.ambienceOn,
        dofLevel: state.dofLevel,
        greenJadeSeeded: true,
        nextShrimpId: state.nextShrimpId,
        shrimps: state.shrimps.map((s) => ({
          id: s.id,
          speciesKey: s.speciesKey,
          nickname: s.nickname || '',
          tankRatio: (s.x - state.tankLeft) / tw,
          zDepth: Math.round(s.zDepth * 10) / 10,
          hunger: Math.round(s.hunger * 10) / 10,
          mealsEaten: s.mealsEaten,
          gender: s.gender,
          crystalGrade: s.crystalGrade,
          scale: s.scale,
          facing: s.facing,
          ...(App.Eco ? App.Eco.shrimpFields(s) : {})
        })),
        eco: App.Eco ? App.Eco.serialize() : undefined,
        ecoIntroShown: Boolean(state.ecoIntroShown)
      };
      localStorage.setItem(App.STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  App.requestSave = () => saveState();

  function loadState() {
    try {
      let raw = localStorage.getItem(App.STORAGE_KEY);
      if (!raw) {
        for (const legacyKey of (App.LEGACY_STORAGE_KEYS || [])) {
          const legacyRaw = localStorage.getItem(legacyKey);
          if (legacyRaw) {
            raw = legacyRaw;
            try {
              localStorage.setItem(App.STORAGE_KEY, legacyRaw);
              localStorage.removeItem(legacyKey);
            } catch (_) {}
            break;
          }
        }
      }
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.shrimps) || parsed.shrimps.length === 0) return false;

      const tw = state.tankRight - state.tankLeft;
      state.layoutStyle = isBase(parsed.layoutStyle) ? parsed.layoutStyle : 'valley';
      // 造景槽：新版直接讀取；舊版（每種構圖一份存檔）自動轉成三個造景槽
      if (Array.isArray(parsed.scapeSlots) && parsed.scapeSlots.length) {
        state.scapeSlots = parsed.scapeSlots
          .filter((sl) => sl && typeof sl.id === 'string' && isBase(sl.base))
          .slice(0, MAX_SCAPE_SLOTS)
          .map((sl) => ({ id: sl.id, name: String(sl.name || LAYOUT_THEMES[sl.base].shortName).slice(0, 24), base: sl.base, snap: sl.snap || null }));
      }
      if (!state.scapeSlots.length) {
        state.scapeSlots = defaultSlots();
        if (parsed.savedLayouts && typeof parsed.savedLayouts === 'object') {
          for (const sl of state.scapeSlots) sl.snap = parsed.savedLayouts[sl.base] || null;
        }
      }
      const wanted = state.scapeSlots.find((sl) => sl.id === parsed.activeSlotId)
        || state.scapeSlots.find((sl) => sl.base === state.layoutStyle)
        || state.scapeSlots[0];
      state.activeSlotId = wanted.id;

      state.viewMode = VIEW_PRESETS[parsed.viewMode] ? parsed.viewMode : 'front';
      if (typeof parsed.orbitYaw === 'number') Ada3DEngine.orbitYaw = parsed.orbitYaw;
      if (typeof parsed.orbitPitch === 'number') Ada3DEngine.orbitPitch = Math.max(-1.32, Math.min(1.52, parsed.orbitPitch));
      if (typeof parsed.freeDist === 'number') {
        Ada3DEngine.freeDist = Math.max(38, Math.min(2600, parsed.freeDist));
        Ada3DEngine.freeTargetX = typeof parsed.freeTargetRx === 'number' ? parsed.freeTargetRx * state.width : state.width * 0.5;
        Ada3DEngine.freeTargetY3D = typeof parsed.freeTargetRy === 'number' ? -(parsed.freeTargetRy * state.height) : -(state.height * 0.515);
        Ada3DEngine.freeTargetZ = typeof parsed.freeTargetRz === 'number' ? parsed.freeTargetRz * (state.halfDepth || 220) : -6;
        Ada3DEngine.clampFreeTarget();
        Ada3DEngine.freeInitialized = true;
      }
      state.lightMode = LIGHT_THEMES[parsed.lightMode] ? parsed.lightMode : 'solar';
      state.deskMode = parsed.deskMode === 'concrete' ? 'concrete' : 'walnut';
      // 缸型在啟動時已先讀過（決定缸的尺寸），這裡只讀提示是否顯示過
      state.smartIntroShown = Boolean(parsed.smartIntroShown);
      state.flowOn = parsed.flowOn !== false;
      state.soundOn = parsed.soundOn !== false;
      state.ambienceOn = parsed.ambienceOn !== false;
      state.dofLevel = typeof parsed.dofLevel === 'number' ? parsed.dofLevel : 2;
      state.nextShrimpId = Number(parsed.nextShrimpId) || (parsed.shrimps.length + 1);

      // 依據使用中的造景槽重建 3D 地形、主景與造景
      activateSnapshot(wanted.snap, wanted.base);
      Ada3DEngine.updateDeskSurface();

      state.shrimps = parsed.shrimps.slice(0, App.MAX_SHRIMPS).map((item) => {
        const x = state.tankLeft + (item.tankRatio ?? 0.5) * tw;
        const z = typeof item.zDepth === 'number' ? item.zDepth : 0;
        return new Shrimp({
          id: item.id,
          speciesKey: item.speciesKey,
          nickname: item.nickname,
          x,
          zDepth: z,
          y: App.getPerchY(x, z),
          hunger: item.hunger,
          mealsEaten: item.mealsEaten,
          gender: item.gender,
          crystalGrade: item.crystalGrade,
          scale: item.scale,
          facing: item.facing,
          // 生命週期欄位（舊存檔沒有時，Shrimp 會視為健康的成蝦）
          adultScale: item.adultScale,
          growth: item.growth,
          health: item.health,
          nutrition: item.nutrition,
          age: item.age,
          eggs: item.eggs,
          eggAge: item.eggAge,
          eggDuration: item.eggDuration,
          moltTimer: item.moltTimer,
          breedCooldown: item.breedCooldown
        });
      });
      if (App.Eco) App.Eco.load(parsed.eco);
      state.ecoIntroShown = parsed.ecoIntroShown === true;

      // 若舊存檔尚未加入新登場的「綠翡翠米蝦」，自動溫柔補入 2 隻停棲於青龍石上，不影響玩家既有造景與命名蝦！
      if (!parsed.greenJadeSeeded && state.shrimps.length <= App.MAX_SHRIMPS - 2 && !state.shrimps.some((s) => s.speciesKey === 'greenJade')) {
        const perchRock = state.rocks.find((r) => r.z > 0) || state.rocks[0];
        const gx1 = perchRock ? perchRock.x : (state.tankLeft + tw * 0.36);
        const gz1 = perchRock ? perchRock.z : 42;
        const gx2 = state.tankLeft + tw * 0.62;
        const gz2 = 24;
        state.shrimps.push(
          new Shrimp({ speciesKey: 'greenJade', gender: 'F', x: gx1, zDepth: gz1, y: App.getPerchY(gx1, gz1), facing: -1 }),
          new Shrimp({ speciesKey: 'greenJade', gender: 'M', x: gx2, zDepth: gz2, y: App.getPerchY(gx2, gz2), facing: 1 })
        );
      }

      if (typeof App.seedLoadedShrimpPoses === 'function') {
        App.seedLoadedShrimpPoses();
      }

      return true;
    } catch (_) {
      return false;
    }
  }

  function setBtnLabel(btn, text) {
    if (!btn) return;
    const lbl = btn.querySelector('.btn-label');
    if (lbl) lbl.textContent = text;
    else btn.textContent = text;
  }

  function syncToggleButtons() {
    document.body.setAttribute('data-light', state.lightMode);

    const lt = LAYOUT_THEMES[state.layoutStyle] || LAYOUT_THEMES.valley;
    brandEnText.textContent = lt.en;
    brandZhText.textContent = lt.zh;
    presetValleyBtn.classList.toggle('active', state.layoutStyle === 'valley');
    presetIwagumiBtn.classList.toggle('active', state.layoutStyle === 'iwagumi');
    if (presetBlackrockBtn) presetBlackrockBtn.classList.toggle('active', state.layoutStyle === 'blackrock');
    if (presetNebulaBtn) presetNebulaBtn.classList.toggle('active', state.layoutStyle === 'nebula');
    if (presetBlankBtn) presetBlankBtn.classList.toggle('active', state.layoutStyle === 'blank');
    resetModalTitle.textContent = lt.resetTitle;
    resetModalDesc.textContent = lt.resetDesc;

    const curVp = VIEW_PRESETS[state.viewMode] || VIEW_PRESETS.front;
    viewBtn.classList.toggle('active', viewPanelOpen || (state.viewMode !== 'front' && !state.cruiseOn));
    viewBtn.setAttribute('data-tip', `視角：${curVp.shortLabel}`);
    viewBtn.setAttribute('aria-expanded', viewPanelOpen ? 'true' : 'false');
    resetFreeCamBtn.hidden = state.viewMode !== 'orbit' || state.cruiseOn;
    viewPickBtns.forEach((btn) => {
      const on = !state.cruiseOn && btn.dataset.view === state.viewMode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (freeCamHint) {
      freeCamHint.classList.toggle('visible', state.mode !== 'decor' && !state.cruiseOn && state.viewMode === 'orbit');
    }

    cruiseBtn.classList.toggle('active', state.cruiseOn);
    setBtnLabel(cruiseBtn, state.cruiseOn ? '結束巡遊' : '微距巡遊');
    if (!state.cruiseOn) Ada3DEngine.cruiseLockId = null;
    syncFollowBtn();

    const theme = LIGHT_THEMES[state.lightMode] || LIGHT_THEMES.solar;
    lightBtn.setAttribute('data-light-icon', state.lightMode);
    setBtnLabel(lightBtn, ({ solar: '光溫：日光', golden: '光溫：斜陽', moon: '光溫：夜光' })[state.lightMode] || theme.label);

    setBtnLabel(surfaceBtn, state.deskMode === 'concrete' ? '檯面：清水模' : '檯面：胡桃木');

    const tsBtn = document.getElementById('tankStyleBtn');
    if (tsBtn) setBtnLabel(tsBtn, state.tankStyle === 'smart' ? '缸型：智能缸' : '缸型：無框裸缸');
    const lBtn = document.getElementById('lidBtn');
    if (lBtn) {
      const lidOpen = Boolean(Ada3DEngine.isSmartLidOpen && Ada3DEngine.isSmartLidOpen());
      lBtn.hidden = state.tankStyle !== 'smart';
      setBtnLabel(lBtn, lidOpen ? '上蓋：掀開' : '上蓋：闔上');
      lBtn.classList.toggle('active', lidOpen);
      lBtn.setAttribute('aria-pressed', lidOpen ? 'true' : 'false');
    }
    setBtnLabel(flowBtn, state.flowOn ? '水流：開' : '水流：關');
    flowBtn.classList.toggle('active', state.flowOn);
    flowBtn.classList.toggle('muted-off', !state.flowOn);

    setBtnLabel(ambienceBtn, state.ambienceOn ? '水聲：開' : '水聲：關');
    ambienceBtn.classList.toggle('active', state.ambienceOn);
    ambienceBtn.classList.toggle('muted-off', !state.ambienceOn);

    setBtnLabel(soundBtn, state.soundOn ? '音效：開' : '音效：關');
    soundBtn.classList.toggle('active', state.soundOn);
    soundBtn.classList.toggle('muted-off', !state.soundOn);

    const dofLabels = ['散景：關', '散景：f/5.6', '散景：f/2.8'];
    setBtnLabel(dofBtn, dofLabels[state.dofLevel] || dofLabels[2]);
    dofBtn.classList.toggle('active', state.dofLevel > 0);
    dofBtn.classList.toggle('muted-off', state.dofLevel === 0);
  }

  function resizeAll() {
    backdropCanvas.width = Math.max(1, window.innerWidth);
    backdropCanvas.height = Math.max(1, window.innerHeight);

    const prevLeft = state.tankLeft;
    const prevTw = Math.max(1, state.tankRight - state.tankLeft);
    const prevHeight = Math.max(1, state.height);
    const prevHz = Math.max(1, state.halfDepth || 220);

    // 3D 畫面區；舊版 HTML 沒有這層時退回整個框
    const viewportEl = document.getElementById('tankViewport') || tankFrame;
    const rect = viewportEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(320, rect.width);
    state.height = Math.max(260, rect.height);
    hudCanvas.width = Math.round(state.width * dpr);
    hudCanvas.height = Math.round(state.height * dpr);
    hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    App.syncTankMetrics();
    App.syncLilyPipePos();
    App.buildAquascapeData();
    Ada3DEngine.resize(state.width, state.height);

    const newTw = Math.max(1, state.tankRight - state.tankLeft);
    const newHz = Math.max(1, state.halfDepth || 220);
    if (Ada3DEngine.freeInitialized) {
      const ftRatioX = (Ada3DEngine.freeTargetX - prevLeft) / prevTw;
      Ada3DEngine.freeTargetX = state.tankLeft + ftRatioX * newTw;
      Ada3DEngine.freeTargetY3D = (Ada3DEngine.freeTargetY3D / prevHeight) * state.height;
      Ada3DEngine.freeTargetZ = (Ada3DEngine.freeTargetZ / prevHz) * newHz;
      Ada3DEngine.clampFreeTarget();
    }
    for (const s of state.shrimps) {
      const ratio = (s.x - prevLeft) / prevTw;
      s.x = Math.max(state.tankLeft + 26, Math.min(state.tankRight - 26, state.tankLeft + ratio * newTw));
      s.zDepth = (s.zDepth / prevHz) * newHz;
      s.homeZ = (s.homeZ / prevHz) * newHz;
      s.y = Math.min(App.getPerchY(s.x, s.zDepth), Math.max(state.tankTop + 34, s.y));
      if (typeof s.syncPrevPose === 'function') s.syncPrevPose();
    }
    for (const d of state.decorations) {
      const ratio = (d.x - prevLeft) / prevTw;
      const dz = (App.getDecorZ(d) / prevHz) * newHz;
      const yOff = (d.type === 'shell' || d.type === 'seiryu') ? 2 : 5;
      d.x = Math.max(state.tankLeft + 50, Math.min(state.tankRight - 50, state.tankLeft + ratio * newTw));
      d.z = dz;
      d.y = App.getSubstrateY(d.x, dz) + yOff;
    }
    const trayRatio = (state.feedingTray.x - prevLeft) / prevTw;
    state.feedingTray.x = state.tankLeft + trayRatio * newTw;
    state.feedingTray.z = ((state.feedingTray.z || Math.round(prevHz * 0.52)) / prevHz) * newHz;
    App.syncFeedingTrayY();
    PhysicsEngine.syncBounds();
    PhysicsEngine.syncTray(false);
  }

  function processFreeFlyKeyboard(dt) {
    if (heldKeys.size === 0 || state.mode === 'decor' || resetModal.classList.contains('open')) return;
    if (document.activeElement === renameInput) return;

    const fwd = (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0)
              - (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0);
    const right = (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0)
                - (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0);
    const up = (heldKeys.has('KeyE') || heldKeys.has('Space') ? 1 : 0)
             - (heldKeys.has('KeyQ') || heldKeys.has('KeyC') ? 1 : 0);
    if (fwd === 0 && right === 0 && up === 0) return;

    if (state.viewMode !== 'orbit' || state.cruiseOn) {
      Ada3DEngine.syncOrbitFromActive();
      state.cruiseOn = false;
      state.viewMode = 'orbit';
      syncToggleButtons();
    }
    const fast = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight');
    Ada3DEngine.stepFreeFlyKeys(dt, { fwd, right, up, fast });
  }

  // ==========================================================================
  // 固定時間步長物理累加器（Decoupled Fixed-Timestep Accumulator + Render Alpha）
  // 確保 60Hz / 120Hz / 144Hz / 240Hz 螢幕物理行為完全一致，並以 renderAlpha 進行平滑矩陣插值
  // ==========================================================================
  let physicsAccumulator = 0;

  function captureInterpolationSnapshots() {
    for (let i = 0; i < state.shrimps.length; i++) {
      state.shrimps[i].capturePrevPose();
    }
    for (let i = 0; i < state.pellets.length; i++) {
      const p = state.pellets[i];
      p.prevX = p.x;
      p.prevY3d = typeof p.y3d === 'number' ? p.y3d : (-p.y + 1);
      p.prevZ3d = typeof p.z3d === 'number' ? p.z3d : (state.feedingTray.z || 114);
    }
    for (let i = 0; i < state.bubbles.length; i++) {
      const b = state.bubbles[i];
      b.prevX = b.x;
      b.prevY = b.y;
      b.prevZ = b.z;
    }
  }

  function gameLoop(timestamp) {
    if (!state.lastFrameTime) state.lastFrameTime = timestamp;
    // Spiral-of-Death 防護上限：單幀最大累積不超過 MAX_FRAME_DT (0.1s)
    const rawFrameDt = Math.max(0, Math.min(PhysicsEngine.MAX_FRAME_DT || 0.1, (timestamp - state.lastFrameTime) / 1000));
    state.lastFrameTime = timestamp;

    const fixedDt = PhysicsEngine.FIXED_DT || (1 / 60);
    const maxSubSteps = PhysicsEngine.MAX_SUBSTEPS || 6;
    physicsAccumulator += rawFrameDt;

    let subSteps = 0;
    while (physicsAccumulator >= fixedDt && subSteps < maxSubSteps) {
      captureInterpolationSnapshots();
      state.time += fixedDt;

      stepPellets(fixedDt);
      for (let i = 0; i < state.shrimps.length; i++) {
        state.shrimps[i].update(fixedDt);
      }
      PhysicsEngine.stepShrimpCollisions();
      updatePearlingAndBubbles(fixedDt);

      physicsAccumulator -= fixedDt;
      subSteps++;
    }
    if (subSteps >= maxSubSteps) {
      physicsAccumulator = 0;
    }

    const renderAlpha = Math.max(0, Math.min(1, physicsAccumulator / fixedDt));
    state.renderAlpha = renderAlpha;

    // 生態與生命週期（只在看著水族箱時計時，電視牆畫面會暫停）
    if (App.Eco) App.Eco.tick(rawFrameDt);

    // 視覺介面與攝影機平滑追焦使用顯示器原生幀率區間，提供絲滑 6-DOF 手感
    const visualDt = Math.min(0.05, rawFrameDt);
    stepAutoFadeUI(visualDt);
    // 電視牆是獨立畫面：水族箱看不到時跳過 3D 繪製（蝦子的模擬照常進行）
    const tvScreen = App.tvScreenOn === true;
    if (!tvScreen) {
      processFreeFlyKeyboard(visualDt);
      Ada3DEngine.updateCamera(visualDt);
    }

    renderStudioBackdrop();
    if (!tvScreen) {
      Ada3DEngine.syncAndRender(renderAlpha);
      renderHudOverlay(visualDt);
      updateHUD();
    }

    if (state.time - state.lastSaveTime > 5) {
      saveState();
      state.lastSaveTime = state.time;
    }

    state.rafId = requestAnimationFrame(gameLoop);
  }

  function switchViewMode(nextView) {
    if (!VIEW_PRESETS[nextView]) return;
    if (state.mode === 'decor') setMode('observe');
    state.cruiseOn = false;
    if (nextView === 'orbit') {
      if (state.viewMode !== 'orbit') {
        Ada3DEngine.syncOrbitFromActive();
        // 若從正前方標準視角首次點選自由視角，微幅轉向斜上立體機位讓玩家立即感受 6-DOF 空間感
        if (Math.abs(Ada3DEngine.orbitYaw) < 0.04 && Math.abs(Ada3DEngine.orbitPitch - 0.052) < 0.04) {
          Ada3DEngine.resetFreeCamera();
        }
      }
    }
    state.viewMode = nextView;
    Ada3DEngine.targetUserZoom = 1.0;
    hudCanvas.style.cursor = nextView === 'orbit' ? 'grab' : 'default';
    syncToggleButtons();
    SoundEngine.playLightSwitch();
    saveState();
    App.showToast(VIEW_PRESETS[nextView].toast, 3200);
  }

  function cycleNextViewMode() {
    const curIdx = VIEW_MODES.indexOf(state.viewMode);
    const nextIdx = (curIdx + 1) % VIEW_MODES.length;
    switchViewMode(VIEW_MODES[nextIdx]);
  }

  function resetFreeCamAction() {
    if (state.mode === 'decor') setMode('observe');
    state.cruiseOn = false;
    state.viewMode = 'orbit';
    Ada3DEngine.resetFreeCamera();
    hudCanvas.style.cursor = 'grab';
    syncToggleButtons();
    SoundEngine.playLightSwitch();
    saveState();
    App.showToast('已重置自由視角鏡頭至全景立體機位', 2400);
  }

  // 事件綁定
  const FLY_KEY_CODES = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyC', 'Space',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'
  ]);

  window.addEventListener('pointermove', wakeUI, { passive: true });
  // 觸控裝置點一下不會觸發 pointermove：按下時也喚醒介面（頂部資訊列等會重新浮現）
  window.addEventListener('pointerdown', wakeUI, { passive: true });
  window.addEventListener('blur', () => heldKeys.clear());
  window.addEventListener('keyup', (evt) => {
    heldKeys.delete(evt.code);
  });

  function handleDecorKey(evt) {
    const k = evt.key;
    if (k === '[' || k === ']') {
      cycleSelection(k === ']' ? 1 : -1);
      return true;
    }
    if (!state.sel) return false;
    const fine = evt.shiftKey ? 0.04 : 0.012;
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
      evt.preventDefault();
      if (k === 'ArrowLeft') nudgeSelected(-fine, 0);
      else if (k === 'ArrowRight') nudgeSelected(fine, 0);
      else if (k === 'ArrowUp') nudgeSelected(0, -fine * 3);
      else nudgeSelected(0, fine * 3);
      return true;
    }
    if ((k === 'r' || k === 'R') && !evt.ctrlKey && !evt.metaKey) {
      editSelected('rotate', (evt.shiftKey ? -1 : 1) * (Math.PI / 12));
      return true;
    }
    if (k === '+' || k === '=' || k === '-' || k === '_') {
      const up = k === '+' || k === '=';
      if (isPlantKind(state.sel.kind)) editSelected('height', up ? 1.11 : 0.9);
      else editSelected('scale', up ? 1.075 : 0.93);
      return true;
    }
    if (k === 'Delete' || k === 'Backspace') {
      evt.preventDefault();
      deleteSelected();
      return true;
    }
    if ((k === 'd' || k === 'D') && (evt.ctrlKey || evt.metaKey)) {
      evt.preventDefault();
      duplicateSelected();
      return true;
    }
    if (k === 'Escape') {
      selectObject(null);
      return true;
    }
    return false;
  }

  window.addEventListener('keydown', (evt) => {
    wakeUI();
    if (document.activeElement === renameInput) {
      if (evt.key === 'Enter') saveRenameBtn.click();
      else if (evt.key === 'Escape') renameRow.classList.remove('open');
      return;
    }
    if (resetModal.classList.contains('open')) return;
    const tgt = evt.target;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT' || tgt.isContentEditable)) return;
    // 電視牆畫面沒有水族箱：飛行鍵與快捷鍵都不作用（Esc 由 music.js 處理返回）
    if (App.tvScreenOn === true) return;

    // 造景模式：編輯快捷鍵（方向鍵移動、R 旋轉、＋－縮放、[ ] 切換選取、Delete 移除、Ctrl＋D 複製、Esc 取消選取）
    const inTabs = Boolean(tgt && tgt.closest && tgt.closest('[role="tablist"]'));
    if (state.mode === 'decor' && !inTabs && handleDecorKey(evt)) return;
    if (inTabs && evt.key.startsWith('Arrow')) return;

    if (FLY_KEY_CODES.has(evt.code) && !evt.ctrlKey && !evt.altKey && !evt.metaKey) {
      if (evt.code === 'Space' || evt.code.startsWith('Arrow')) evt.preventDefault();
      heldKeys.add(evt.code);
      return;
    }

    if (evt.key === 'r' || evt.key === 'R') {
      resetFreeCamAction();
    } else if (evt.key === 'v' || evt.key === 'V') {
      cycleNextViewMode();
    } else if (evt.key >= '1' && evt.key <= '9' && !evt.ctrlKey && !evt.altKey && !evt.metaKey) {
      const idx = Number(evt.key) - 1;
      if (VIEW_MODES[idx]) switchViewMode(VIEW_MODES[idx]);
    } else if (evt.key === 'Escape') {
      if (App.EcoUI && App.EcoUI.isOpen()) App.EcoUI.close();
      closeSubPopovers();
      if (state.mode === 'decor') setMode('observe');
    }
  });

  tankFrame.addEventListener('pointermove', (evt) => {
    const rect = (document.getElementById('tankViewport') || tankFrame).getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((evt.clientY - rect.top) / rect.height) * 2 - 1;
    Ada3DEngine.setPointerParallax(nx, ny);
  });

  tankFrame.addEventListener('pointerleave', () => {
    Ada3DEngine.setPointerParallax(0, 0);
  });

  tankFrame.addEventListener('wheel', (evt) => {
    wakeUI();
    if (resetModal.classList.contains('open')) return;
    evt.preventDefault();
    if (state.mode === 'decor') {
      // 滾輪：縮放（水草為高度）；Shift＋滾輪：旋轉；Alt＋滾輪：高度
      if (state.sel) {
        const delta = evt.deltaY || evt.deltaX;
        if (!delta) return;
        const up = delta < 0;
        if (evt.shiftKey) editSelected('rotate', (up ? 1 : -1) * (Math.PI / 24));
        else if (evt.altKey || isPlantKind(state.sel.kind)) editSelected('height', up ? 1.06 : 1 / 1.06);
        else editSelected('scale', up ? 1.07 : 0.935);
      }
      return;
    }
    const { sx, sy } = getScreenCoords(evt);
    Ada3DEngine.handleWheelZoom(evt.deltaY, sx, sy);
  }, { passive: false });

  hudCanvas.addEventListener('pointerdown', handlePointerDown);
  hudCanvas.addEventListener('pointermove', handlePointerMove);
  hudCanvas.addEventListener('pointerup', handlePointerUp);
  hudCanvas.addEventListener('pointercancel', handlePointerUp);

  hudCanvas.addEventListener('contextmenu', (evt) => {
    evt.preventDefault();
    if (orbitDrag.suppressContextTap) {
      orbitDrag.suppressContextTap = false;
      return;
    }
    if (state.mode === 'decor') return;
    const { sx, sy } = getScreenCoords(evt);
    const glassHit = Ada3DEngine.screenToTankGlass(sx, sy) || Ada3DEngine.screenToWaterSurface(sx, sy);
    if (glassHit) {
      tapGlass(glassHit.x, glassHit.y, glassHit.z ?? 18, glassHit.face || 'front');
    }
  });

  hudCanvas.addEventListener('dblclick', (evt) => {
    if (state.mode === 'decor') return;
    const { sx, sy } = getScreenCoords(evt);

    // 自由視角下雙擊觀賞蝦：鏡頭自動推進對焦至該隻蝦身旁，方便 360° 微距環繞觀察！
    if (state.viewMode === 'orbit' && !state.cruiseOn) {
      const maxShrimpZ = Math.max(70, (state.halfDepth || 220) - 14);
      for (const s of state.shrimps) {
        const scr = Ada3DEngine.worldToScreen(s.x, s.y - 2, Math.max(-maxShrimpZ, Math.min(maxShrimpZ, s.zDepth)));
        if (scr.visible && Math.hypot(scr.x - sx, scr.y - sy) < 30) {
          Ada3DEngine.focusFreeCameraOn(s.x, s.y - 2, s.zDepth, 108);
          openShrimpCard(s);
          App.showToast(`已將自由鏡頭推進對焦至「${s.getDisplayName()}」，可 360° 環繞微距觀察！`, 2600);
          return;
        }
      }
    }

    const glassHit = Ada3DEngine.screenToTankGlass(sx, sy) || Ada3DEngine.screenToWaterSurface(sx, sy);
    if (glassHit) {
      tapGlass(glassHit.x, glassHit.y, glassHit.z ?? 18, glassHit.face || 'front');
    }
  });

  modeFeedBtn.addEventListener('click', () => {
    if (state.mode === 'decor') setMode('observe');
    closeSubPopovers();
    feedShrimp();
  });

  modeTapBtn.addEventListener('click', () => {
    if (state.mode === 'tap') {
      setMode('observe');
      App.showToast('回到微距觀察模式');
    } else {
      setMode('tap');
      App.showToast('點擊水面或超白玻璃，觀察真實 3D 水波震盪與蝦隻彈射');
    }
  });

  presetValleyBtn.addEventListener('click', () => switchLayoutStyle('valley'));
  presetIwagumiBtn.addEventListener('click', () => switchLayoutStyle('iwagumi'));
  if (presetBlackrockBtn) presetBlackrockBtn.addEventListener('click', () => switchLayoutStyle('blackrock'));
  if (presetNebulaBtn) presetNebulaBtn.addEventListener('click', () => switchLayoutStyle('nebula'));

  modeDecorBtn.addEventListener('click', () => {
    if (state.mode === 'decor') {
      setMode('observe');
      App.showToast('已完成造景微調');
    } else {
      setMode('decor');
      App.showToast(TOUCH_UI
        ? '自由造景：點選石頭、流木或水草，拖曳移動（上下拖曳改前後），雙指縮放與旋轉'
        : '自由造景：點選石頭、流木或水草，拖曳移動（上下拖曳改前後），滾輪縮放、Shift＋滾輪旋轉', 4200);
    }
  });

  addSeiryuDecorBtn.addEventListener('click', () => addNewDecoration('seiryu'));
  addCaveDecorBtn.addEventListener('click', () => addNewDecoration('cave'));
  addRedPlantDecorBtn.addEventListener('click', () => addNewDecoration('redPlant'));
  addMossDecorBtn.addEventListener('click', () => addNewDecoration('moss'));
  addRicciaDecorBtn.addEventListener('click', () => addNewDecoration('riccia'));
  addJavaFernDecorBtn.addEventListener('click', () => addNewDecoration('javaFern'));
  addPlantDecorBtn.addEventListener('click', () => addNewDecoration('plant'));
  addWoodDecorBtn.addEventListener('click', () => addNewDecoration('wood'));
  addShellDecorBtn.addEventListener('click', () => addNewDecoration('shell'));

  flipDecorBtn.addEventListener('click', () => {
    if (!selectedDecor()) return;
    const target = state.decorations.find((d) => d.id === state.selectedDecorId);
    if (!target) return;
    target.flip *= -1;
    const resolved = PhysicsEngine.resolveDecorPlacement(target, target.x, App.getDecorZ(target));
    const yOff = (target.type === 'shell' || target.type === 'seiryu') ? 2 : 5;
    target.x = resolved.x;
    target.z = resolved.z;
    target.y = App.getSubstrateY(target.x, target.z) + yOff;
    PhysicsEngine.rebuildWoodCapsules();
    SoundEngine.playPlaceDecor();
    saveState();
  });

  deleteDecorBtn.addEventListener('click', deleteSelected);
  dupDecorBtn.addEventListener('click', duplicateSelected);
  if (varietyBtn) varietyBtn.addEventListener('click', cycleVariety);
  if (selPrevBtn) selPrevBtn.addEventListener('click', () => cycleSelection(-1));
  if (selNextBtn) selNextBtn.addEventListener('click', () => cycleSelection(1));
  bindRepeat(rotLeftBtn, () => editSelected('rotate', Math.PI / 12));
  bindRepeat(rotRightBtn, () => editSelected('rotate', -Math.PI / 12));
  bindRepeat(scaleDownBtn, () => editSelected('scale', 0.93));
  bindRepeat(scaleUpBtn, () => editSelected('scale', 1.075));
  bindRepeat(heightDownBtn, () => editSelected('height', 0.9));
  bindRepeat(heightUpBtn, () => editSelected('height', 1.11));
  if (addStoneBtn) addStoneBtn.addEventListener('click', () => addHardscape('stone'));
  if (addBlackRockBtn) addBlackRockBtn.addEventListener('click', () => addHardscape('black'));
  if (addHeroWoodBtn) addHeroWoodBtn.addEventListener('click', () => addHardscape('wood'));
  if (addBlossomTreeBtn) addBlossomTreeBtn.addEventListener('click', () => addHardscape('tree'));
  if (addStemBtn) addStemBtn.addEventListener('click', () => addHardscape('stem'));
  if (addGrassBtn) addGrassBtn.addEventListener('click', () => addHardscape('grass'));
  if (presetBlankBtn) presetBlankBtn.addEventListener('click', () => switchLayoutStyle('blank'));

  doneDecorBtn.addEventListener('click', () => {
    setMode('observe');
    saveState();
    App.showToast('造景配置已儲存');
  });

  addShrimpBtn.addEventListener('click', () => {
    if (state.mode === 'decor') setMode('observe');
    const next = !pickerOpen;
    closeSubPopovers();
    pickerOpen = next;
    shrimpPickerPanel.classList.toggle('visible', pickerOpen);
    addShrimpBtn.classList.toggle('active', pickerOpen);
    addShrimpBtn.setAttribute('aria-expanded', pickerOpen ? 'true' : 'false');
  });

  if (waterBtn && waterPanel) {
    waterBtn.addEventListener('click', () => {
      if (state.mode === 'decor') setMode('observe');
      const next = !waterPanelOpen;
      closeSubPopovers();
      setWaterPanelOpen(next);
    });
    const doWater = (fraction) => {
      if (App.EcoUI && App.EcoUI.changeWater) App.EcoUI.changeWater(fraction);
      hudEcoTimer = 0; // 立刻更新標籤與面板
      renderWaterPanel();
    };
    document.getElementById('waterPanel30Btn').addEventListener('click', () => doWater(0.3));
    document.getElementById('waterPanel50Btn').addEventListener('click', () => doWater(0.5));
    document.getElementById('waterPanelEcoBtn').addEventListener('click', () => {
      closeSubPopovers();
      if (App.EcoUI && App.EcoUI.open) App.EcoUI.open();
    });
  }

  if (dockMoreBtn) {
    dockMoreBtn.addEventListener('click', () => {
      if (state.mode === 'decor') setMode('observe');
      const next = !dockMoreOpen;
      closeSubPopovers();
      setDockMoreOpen(next);
    });
  }

  speciesPickBtns.forEach((btn) => {
    btn.addEventListener('click', () => addShrimpBySpecies(btn.dataset.species));
  });


  const musicBtn = document.getElementById('musicBtn');
  if (musicBtn) {
    musicBtn.addEventListener('click', () => {
      if (!App.MusicPlayer) return;
      if (state.mode === 'decor') setMode('observe');
      const next = !App.MusicPlayer.isOpen;
      closeSubPopovers();
      if (next) {
        App.MusicPlayer.open();
        const inp = document.getElementById('musicUrlInput');
        if (inp) setTimeout(() => inp.focus(), 60);
      }
    });
  }

  settingsToggleBtn.addEventListener('click', () => {
    if (state.mode === 'decor') setMode('observe');
    const next = !settingsOpen;
    closeSubPopovers();
    settingsOpen = next;
    settingsPanel.classList.toggle('visible', settingsOpen);
    settingsToggleBtn.classList.toggle('active', settingsOpen);
    settingsToggleBtn.setAttribute('aria-expanded', settingsOpen ? 'true' : 'false');
  });

  // ---------- 蝦子清單（設定 → 蝦子清單） ----------
  // 列出缸裡每一隻蝦：品種色點、名稱、性別、成長、狀態、健康與營養；點一列打開微距資訊卡，「跟拍」直接鎖定鏡頭。
  // 清單開著時每 0.6 秒更新一次數值（不是每幀），蝦的數量或篩選、排序改變時才重建列表。
  const shrimpListBtn = document.getElementById('shrimpListBtn');
  const shrimpListPanel = document.getElementById('shrimpListPanel');
  const shrimpListUl = document.getElementById('shrimpListUl');
  const shrimpListCount = document.getElementById('shrimpListCount');
  const shrimpListEmpty = document.getElementById('shrimpListEmpty');
  const shrimpListFilters = document.getElementById('shrimpListFilters');
  const shrimpListSort = document.getElementById('shrimpListSort');
  const shrimpListCloseBtn = document.getElementById('shrimpListCloseBtn');
  let shrimpListTimer = 0;
  let shrimpListFilter = 'all';
  let shrimpListSig = '';
  const slRows = new Map(); // 蝦 id → 這一列的元素

  function shrimpListSorted() {
    const list = state.shrimps.filter((s) => shrimpListFilter === 'all' || s.speciesKey === shrimpListFilter);
    const key = shrimpListSort ? shrimpListSort.value : 'id';
    const spOrder = Object.keys(SPECIES);
    const byName = (a, b) => a.getDisplayName().localeCompare(b.getDisplayName(), 'zh-Hant');
    if (key === 'name') list.sort(byName);
    else if (key === 'species') list.sort((a, b) => (spOrder.indexOf(a.speciesKey) - spOrder.indexOf(b.speciesKey)) || (a.id - b.id));
    else if (key === 'health') list.sort((a, b) => (a.health - b.health) || (a.id - b.id));
    else if (key === 'nutrition') list.sort((a, b) => (a.nutrition - b.nutrition) || (a.id - b.id));
    else list.sort((a, b) => a.id - b.id);
    return list;
  }

  // 品種篩選鈕：只列出缸裡現有的品種，附上數量
  function renderShrimpListFilters() {
    const counts = new Map();
    for (const s of state.shrimps) counts.set(s.speciesKey, (counts.get(s.speciesKey) || 0) + 1);
    if (shrimpListFilter !== 'all' && !counts.has(shrimpListFilter)) shrimpListFilter = 'all';
    const sig = [...counts.entries()].map(([k, n]) => `${k}:${n}`).join('|') + '#' + shrimpListFilter;
    if (shrimpListFilters.dataset.sig === sig) return;
    shrimpListFilters.dataset.sig = sig;
    shrimpListFilters.textContent = '';
    const mk = (key, label, dot, n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sl-chip';
      b.dataset.species = key;
      b.setAttribute('aria-pressed', shrimpListFilter === key ? 'true' : 'false');
      if (dot) {
        const d = document.createElement('span');
        d.className = 'sl-dot';
        d.style.background = dot;
        d.setAttribute('aria-hidden', 'true');
        b.appendChild(d);
      }
      b.appendChild(document.createTextNode(`${label} ${n}`));
      shrimpListFilters.appendChild(b);
    };
    mk('all', '全部', null, state.shrimps.length);
    for (const key of Object.keys(SPECIES)) {
      if (counts.has(key)) mk(key, SPECIES[key].name, SPECIES[key].dotColor, counts.get(key));
    }
  }

  function buildShrimpRow(s) {
    const li = document.createElement('li');
    li.className = 'sl-item';
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'sl-row';
    row.dataset.id = String(s.id);
    row.innerHTML = '<span class="sl-dot" aria-hidden="true"></span><span class="sl-name"></span><span class="sl-warn" hidden></span>' +
      '<span class="sl-sub"></span>' +
      '<span class="sl-bars"><span class="sl-bar">健康<span class="sl-track"><span class="sl-fill sl-hp"></span></span><span class="sl-hp-t"></span></span>' +
      '<span class="sl-bar">營養<span class="sl-track"><span class="sl-fill sl-nu"></span></span><span class="sl-nu-t"></span></span></span>';
    // 右側動作：上「跟拍」、下「送養」（送養要按兩次確認，和資訊卡上的送養一樣）
    const actions = document.createElement('div');
    actions.className = 'sl-actions';
    const follow = document.createElement('button');
    follow.type = 'button';
    follow.className = 'sl-follow';
    follow.dataset.id = String(s.id);
    const rehome = document.createElement('button');
    rehome.type = 'button';
    rehome.className = 'sl-rehome';
    rehome.dataset.id = String(s.id);
    rehome.textContent = '送養';
    rehome.addEventListener('blur', () => disarmListRehome(rehome));
    actions.append(follow, rehome);
    li.append(row, actions);
    const r = {
      li, row, follow, rehome,
      dot: row.querySelector('.sl-dot'), name: row.querySelector('.sl-name'), warn: row.querySelector('.sl-warn'),
      sub: row.querySelector('.sl-sub'), hp: row.querySelector('.sl-hp'), hpT: row.querySelector('.sl-hp-t'),
      nu: row.querySelector('.sl-nu'), nuT: row.querySelector('.sl-nu-t'), cache: {}
    };
    slRows.set(s.id, r);
    return r;
  }

  const slSet = (r, key, val, fn) => { if (r.cache[key] !== val) { r.cache[key] = val; fn(val); } };
  function updateShrimpRow(r, s) {
    const sp = SPECIES[s.speciesKey];
    const name = s.getDisplayName();
    slSet(r, 'dot', sp.dotColor, (v) => { r.dot.style.background = v; });
    slSet(r, 'name', name, (v) => { r.name.textContent = v; });
    const gender = s.gender === 'F' ? '母 ♀' : '公 ♂';
    const grade = s.crystalGrade && CRYSTAL_GRADES[s.crystalGrade] ? ` · ${CRYSTAL_GRADES[s.crystalGrade].label}` : '';
    const growth = s.growth < 1 ? `（${Math.floor(s.growth * 100)}%）` : '';
    const sub = `${sp.name} · ${gender}${grade} · ${s.getGrowthStage()}${growth} · ${s.getStatusLabel()}`;
    slSet(r, 'sub', sub, (v) => { r.sub.textContent = v; });
    const hp = Math.round(s.health);
    const nu = Math.round(s.nutrition);
    slSet(r, 'hp', hp, (v) => {
      r.hp.style.width = `${v}%`;
      r.hp.style.background = v < 35 ? '#f08c7d' : (v < 60 ? '#f2c46b' : '#6be8b5');
      r.hpT.textContent = `${v}%`;
    });
    slSet(r, 'nu', nu, (v) => {
      r.nu.style.width = `${v}%`;
      r.nu.style.background = v < 25 ? '#f08c7d' : '#6be8b5';
      r.nuT.textContent = `${v}%`;
    });
    // 需要注意的狀態：虛弱、抱卵
    let warn = '';
    if (s.health < 60) warn = '虛弱';
    else if (s.eggs > 0) warn = '抱卵';
    slSet(r, 'warn', warn, (v) => { r.warn.hidden = !v; r.warn.textContent = v; });
    const cur = state.selectedShrimpId === s.id ? 'true' : 'false';
    slSet(r, 'cur', cur, (v) => { r.row.setAttribute('aria-current', v); });
    const fol = isFollowing(s.id);
    slSet(r, 'fol', fol, (v) => {
      r.follow.setAttribute('aria-pressed', v ? 'true' : 'false');
      r.follow.textContent = v ? '停止跟拍' : '跟拍';
      r.follow.setAttribute('aria-label', `${v ? '停止跟拍' : '微距跟拍'}${name}`);
    });
    if (!r.rehome.dataset.armed) slSet(r, 'rh', name, (v) => { r.rehome.setAttribute('aria-label', `送養${v}`); });
    // 報讀名稱不放即時動作（每幾秒就變），避免螢幕報讀器停在這列時一直重念；動作文字仍顯示在畫面上
    const stable = `${name}，${sp.name}，${gender}${grade}，${s.getGrowthStage()}，健康 ${hp}%，營養 ${nu}%${warn ? `，${warn}` : ''}`;
    slSet(r, 'label', stable, (v) => { r.row.setAttribute('aria-label', v); });
  }

  function disarmListRehome(btn) {
    if (!btn || !btn.dataset.armed) return;
    clearTimeout(Number(btn.dataset.armed));
    delete btn.dataset.armed;
    btn.textContent = '送養';
    btn.classList.remove('armed');
  }

  // 清單上的送養：第一次按變成「確定？」（4 秒內再按一次才送養）
  function listRehome(btn, shrimp) {
    if (!App.Eco) return;
    if (!btn.dataset.armed) {
      btn.dataset.armed = String(setTimeout(() => disarmListRehome(btn), 4000));
      btn.textContent = '確定？';
      btn.classList.add('armed');
      btn.setAttribute('aria-label', `確定送養${shrimp.getDisplayName()}？再按一次`);
      App.showToast(`再按一次「確定？」：${shrimp.getDisplayName()} 會離開這個缸`, 3200);
      return;
    }
    disarmListRehome(btn);
    // 焦點移到下一列（沒有下一列就移到上一列或關閉鈕），鍵盤使用者不會掉到頁面最上面
    const li = btn.closest('.sl-item');
    const nextLi = li && (li.nextElementSibling || li.previousElementSibling);
    const wasSelected = state.selectedShrimpId === shrimp.id;
    const name = App.Eco.rehome(shrimp.id);
    if (wasSelected) closeShrimpCard();
    if (name) App.showToast(`已把 ${name} 送養給喜歡蝦的朋友，缸裡多了一點空間`, 3200);
    refreshShrimpList(true);
    const nextBtn = nextLi && nextLi.isConnected ? nextLi.querySelector('.sl-rehome') : null;
    (nextBtn || shrimpListCloseBtn).focus();
  }

  function refreshShrimpList(force = false) {
    if (!shrimpListOpen) return;
    renderShrimpListFilters();
    const list = shrimpListSorted();
    const total = state.shrimps.length;
    const countText = shrimpListFilter === 'all'
      ? `${total} 隻 / 上限 ${App.MAX_SHRIMPS} 隻`
      : `${list.length} 隻 ${SPECIES[shrimpListFilter].name}（全缸 ${total} 隻）`;
    if (shrimpListCount.textContent !== countText) shrimpListCount.textContent = countText;
    shrimpListEmpty.hidden = total > 0;
    // 排序依據的數值會變，所以順序也一起比對；順序或成員改變才重排列表
    const sig = list.map((s) => s.id).join(',');
    if (force || sig !== shrimpListSig) {
      shrimpListSig = sig;
      const alive = new Set(list.map((s) => s.id));
      for (const [id, r] of slRows) if (!alive.has(id)) { r.li.remove(); slRows.delete(id); }
      for (const s of list) {
        const r = slRows.get(s.id) || buildShrimpRow(s);
        shrimpListUl.appendChild(r.li); // appendChild 會把已存在的列移到正確位置
      }
    }
    for (const s of list) updateShrimpRow(slRows.get(s.id), s);
  }

  function setShrimpListOpen(open, focusBack = true) {
    if (open === shrimpListOpen) return;
    shrimpListOpen = open;
    shrimpListPanel.hidden = !open;
    if (shrimpListBtn) {
      shrimpListBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      shrimpListBtn.classList.toggle('active', open);
    }
    clearInterval(shrimpListTimer);
    shrimpListTimer = 0;
    if (open) {
      shrimpListSig = '';
      refreshShrimpList(true);
      shrimpListTimer = setInterval(() => refreshShrimpList(), 600);
      setTimeout(() => shrimpListCloseBtn.focus(), 30);
    } else if (focusBack) {
      // 手機上「設定」收在「更多」裡，看不到時把焦點還給「更多」
      const compact = dockMoreBtn && getComputedStyle(dockMoreBtn).display !== 'none';
      const back = compact ? dockMoreBtn : settingsToggleBtn;
      if (back) back.focus();
    }
  }

  if (shrimpListBtn && shrimpListPanel) {
    shrimpListBtn.addEventListener('click', () => {
      const next = !shrimpListOpen;
      closeSubPopovers(); // 設定面板收起，只留清單
      setShrimpListOpen(next);
    });
    shrimpListCloseBtn.addEventListener('click', () => setShrimpListOpen(false));
    shrimpListPanel.addEventListener('keydown', (evt) => {
      if (evt.key === 'Escape') {
        evt.stopPropagation();
        setShrimpListOpen(false);
      }
    });
    shrimpListFilters.addEventListener('click', (evt) => {
      const b = evt.target.closest('.sl-chip');
      if (!b) return;
      shrimpListFilter = b.dataset.species;
      refreshShrimpList(true);
    });
    shrimpListSort.addEventListener('change', () => refreshShrimpList(true));
    shrimpListUl.addEventListener('click', (evt) => {
      const btn = evt.target.closest('button[data-id]');
      if (!btn) return;
      const shrimp = state.shrimps.find((s) => s.id === Number(btn.dataset.id));
      if (!shrimp) { refreshShrimpList(true); return; }
      if (btn.classList.contains('sl-rehome')) {
        listRehome(btn, shrimp);
        return;
      }
      if (btn.classList.contains('sl-follow')) {
        // 與資訊卡上的「微距跟拍」同一套行為
        if (isFollowing(shrimp.id)) {
          state.cruiseOn = false;
          Ada3DEngine.cruiseLockId = null;
          Ada3DEngine.targetUserZoom = 1.0;
          syncToggleButtons();
          syncFollowBtn();
          App.showToast('停止跟拍，回到全景視角', 1800);
        } else {
          openShrimpCard(shrimp);
          lockCruiseOn(shrimp, true);
        }
        SoundEngine.playLightSwitch();
      } else {
        openShrimpCard(shrimp);
      }
      refreshShrimpList();
    });
  }

  viewBtn.addEventListener('click', () => {
    if (state.mode === 'decor') setMode('observe');
    const next = !viewPanelOpen;
    closeSubPopovers();
    viewPanelOpen = next;
    viewPanel.classList.toggle('visible', viewPanelOpen);
    syncToggleButtons();
    if (viewPanelOpen) {
      App.showToast('數字鍵 1–9 直接切換視角，V 依序循環', 2600);
    }
  });

  viewPickBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchViewMode(btn.dataset.view);
    });
  });

  resetFreeCamBtn.addEventListener('click', resetFreeCamAction);


  cruiseBtn.addEventListener('click', () => {
    if (state.mode === 'decor') setMode('observe');
    closeSubPopovers();
    state.cruiseOn = !state.cruiseOn;
    Ada3DEngine.cruiseLockId = null; // 從這裡開的是輪流巡遊
    if (state.cruiseOn) {
      Ada3DEngine.targetUserZoom = 1.0;
      const picked = Ada3DEngine.pickNextCruiseShrimp();
      if (picked) openShrimpCard(picked);
      App.showToast('開啟「90mm f/2.8 微距單眼巡遊」：自動輪流追拍；點任一隻蝦或觀察卡的「微距跟拍」可指定跟拍', 3600);
    } else {
      Ada3DEngine.targetUserZoom = 1.0;
      App.showToast('結束微距巡遊，回到全景視角');
    }
    syncToggleButtons();
    SoundEngine.playLightSwitch();
  });

  lightBtn.addEventListener('click', () => {
    const idx = LIGHT_MODES.indexOf(state.lightMode);
    state.lightMode = LIGHT_MODES[(idx + 1) % LIGHT_MODES.length];
    syncToggleButtons();
    SoundEngine.playLightSwitch();
    saveState();
    App.showToast(LIGHT_THEMES[state.lightMode].toast);
  });

  surfaceBtn.addEventListener('click', () => {
    state.deskMode = state.deskMode === 'walnut' ? 'concrete' : 'walnut';
    Ada3DEngine.updateDeskSurface();
    syncToggleButtons();
    SoundEngine.playLightSwitch();
    saveState();
    App.showToast(state.deskMode === 'concrete' ? '已切換檯面為「安藤風建築清水模」' : '已切換檯面為「溫潤北美胡桃木實木桌」');
  });

  const tankStyleBtn = document.getElementById('tankStyleBtn');
  const lidBtn = document.getElementById('lidBtn');
  if (tankStyleBtn) tankStyleBtn.addEventListener('click', () => setTankStyle(state.tankStyle === 'smart' ? 'rimless' : 'smart'));
  if (lidBtn) lidBtn.addEventListener('click', () => toggleLid());

  flowBtn.addEventListener('click', () => {
    state.flowOn = !state.flowOn;
    SoundEngine.syncAmbience();
    syncToggleButtons();
    if (state.flowOn) {
      PhysicsEngine.applyWaterWaveImpulse(state.lilyPipe.x, state.lilyPipe.y, 0.45);
    }
    saveState();
    const outName = state.tankStyle === 'smart' ? '過濾器出水' : '玻璃百合管出水循環';
    App.showToast(state.flowOn ? `${outName}已開啟` : '已切換為靜水拍攝模式（水面如鏡）');
  });

  ambienceBtn.addEventListener('click', () => {
    state.ambienceOn = !state.ambienceOn;
    SoundEngine.syncAmbience();
    syncToggleButtons();
    saveState();
  });

  soundBtn.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    syncToggleButtons();
    saveState();
    if (state.soundOn) SoundEngine.playPlop();
  });

  dofBtn.addEventListener('click', () => {
    state.dofLevel = (state.dofLevel + 2) % 3;
    syncToggleButtons();
    SoundEngine.playLightSwitch();
    saveState();
  });

  if (followBtn) {
    followBtn.addEventListener('click', () => {
      const s = state.shrimps.find((o) => o.id === state.selectedShrimpId);
      if (!s) return;
      if (isFollowing(s.id)) {
        // 停止跟拍：結束巡遊、回到原本視角
        state.cruiseOn = false;
        Ada3DEngine.cruiseLockId = null;
        Ada3DEngine.targetUserZoom = 1.0;
        syncToggleButtons();
        App.showToast('停止跟拍，回到全景視角', 1800);
      } else {
        lockCruiseOn(s, true);
      }
      SoundEngine.playLightSwitch();
    });
  }

  if (rehomeBtn) {
    rehomeBtn.addEventListener('click', () => {
      const target = state.shrimps.find((s) => s.id === state.selectedShrimpId);
      if (!target || !App.Eco) return;
      if (!rehomeBtn.dataset.armed) {
        rehomeBtn.dataset.armed = '1';
        rehomeBtn.textContent = '確定送養？';
        rehomeArmTimer = setTimeout(disarmRehome, 4000);
        App.showToast(`再按一次「確定送養？」：${target.getDisplayName()} 會離開這個缸`, 3200);
        return;
      }
      disarmRehome();
      const name = App.Eco.rehome(target.id);
      closeShrimpCard();
      if (name) App.showToast(`已把 ${name} 送養給喜歡蝦的朋友，缸裡多了一點空間`, 3200);
    });
    rehomeBtn.addEventListener('blur', disarmRehome);
  }

  renameShrimpBtn.addEventListener('click', () => {
    const target = state.shrimps.find((s) => s.id === state.selectedShrimpId);
    if (!target) return;
    renameRow.classList.toggle('open');
    if (renameRow.classList.contains('open')) {
      renameInput.value = target.nickname || '';
      renameInput.focus();
    }
  });

  saveRenameBtn.addEventListener('click', () => {
    const target = state.shrimps.find((s) => s.id === state.selectedShrimpId);
    if (!target) return;
    target.nickname = renameInput.value.trim().slice(0, 12);
    renameRow.classList.remove('open');
    updateHUD();
    saveState();
    App.showToast(target.nickname ? `已將個體命名為「${target.nickname}」` : '已恢復預設品系編號');
  });

  cardCloseBtn.addEventListener('click', closeShrimpCard);

  resetBtn.addEventListener('click', () => {
    closeSubPopovers();
    resetModal.classList.add('open');
  });

  cancelResetBtn.addEventListener('click', () => {
    resetModal.classList.remove('open');
  });

  confirmResetBtn.addEventListener('click', () => {
    resetModal.classList.remove('open');
    closeShrimpCard();
    state.selectedDecorId = null;
    state.draggingDecorId = null;
    PhysicsEngine.clearPellets();
    state.pellets = [];
    state.molts = [];
    state.pearlingQueue = [];
    // 重新翻缸：使用中的造景槽清掉所有編輯，回到範本（預覽分享的造景時只重設預覽畫面，不動自己的造景槽）
    state.scape = null;
    if (activeSlot() && !state.scapePreview) activeSlot().snap = null;
    state.sel = null;
    state.dragHard = null;
    state.viewMode = 'front';
    state.cruiseOn = false;
    Ada3DEngine.targetUserZoom = 1.0;
    state.lightMode = 'solar';

    App.buildAquascapeData();
    Ada3DEngine.rebuildEnvironment3D();
    App.spawnDefaultDecorations(state.layoutStyle);
    PhysicsEngine.syncStaticRocks();
    state.feedingTray.z = Math.round((state.halfDepth || 220) * 0.52);
    state.feedingTray.x = App.getSandRiverCenter(state.feedingTray.z);
    App.syncFeedingTrayY();
    PhysicsEngine.syncTray(true);
    App.spawnInitialShrimps();
    if (App.Eco) App.Eco.reset(); // 重新翻缸：新水、清空紀錄
    syncToggleButtons();
    syncDecorActionButtons();
    saveState();
    App.pushWaterWave3D(state.width * 0.5, 0, 0.85);
    App.showToast(`已完成重新翻缸：《${LAYOUT_THEMES[state.layoutStyle].shortName}》初始構圖已就緒`);
  });

  window.addEventListener('resize', resizeAll);

  // 3D 畫面遺失／恢復的提示：5 秒內沒恢復就請使用者重新整理（模擬與存檔照常進行）
  let glLostTimer = 0;
  App.onGLContextLost = () => {
    clearTimeout(toastTimer);
    toastEl.textContent = '3D 畫面暫時中斷，正在恢復…';
    toastEl.classList.add('show');
    clearTimeout(glLostTimer);
    glLostTimer = setTimeout(() => {
      if (!Ada3DEngine.contextLost) return;
      toastEl.textContent = '3D 畫面無法自動恢復，請重新整理頁面（缸裡的蝦和造景都已自動存檔）。';
      saveState();
    }, 5000);
  };
  App.onGLContextRestored = (ok) => {
    clearTimeout(glLostTimer);
    if (!ok) {
      clearTimeout(toastTimer);
      toastEl.textContent = '3D 畫面恢復時發生問題，請重新整理頁面（缸裡的蝦和造景都已自動存檔）。';
      toastEl.classList.add('show');
      saveState();
      return;
    }
    resizeAll();
    App.showToast('3D 畫面已恢復', 1800);
  };

  window.addEventListener('pagehide', () => {
    PhysicsEngine.clearPellets();
    Ada3DEngine.disposeAll();
  });

  window.addEventListener('load', () => {
    if (typeof THREE === 'undefined') {
      console.error('Three.js 未載入：無法連線至 CDN（cdnjs.cloudflare.com）');
      toastEl.textContent = '無法載入 3D 引擎 Three.js，請確認網路連線後重新整理頁面。';
      toastEl.classList.add('show');
      return;
    }
    if (typeof CANNON === 'undefined') {
      console.warn('Cannon.js 未載入：飼料將改用內建簡易物理');
    }
    state.tankStyle = readSavedTankStyle();
    App.syncTankMetrics();
    Ada3DEngine.init(canvas3D);
    PhysicsEngine.init();
    resizeAll();
    state.feedingTray.x = App.getSandRiverCenter(state.feedingTray.z || 114);
    App.syncFeedingTrayY();
    PhysicsEngine.syncTray(true);

    if (!loadState()) {
      if (App.Eco) App.Eco.reset();
      state.scapeSlots = defaultSlots();
      state.activeSlotId = (state.scapeSlots.find((sl) => sl.base === state.layoutStyle) || state.scapeSlots[0]).id;
      App.spawnDefaultDecorations(state.layoutStyle);
      App.spawnInitialShrimps();
      saveState();
    }
    // 網址帶有分享的造景（#scape=…）：先預覽，再讓使用者決定要不要存
    if (App.ScapeUI && typeof App.ScapeUI.boot === 'function') App.ScapeUI.boot();
    PhysicsEngine.syncTray(true);
    syncToggleButtons();
    setMode('observe');

    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.lastFrameTime = 0;
    state.rafId = requestAnimationFrame(gameLoop);

    setTimeout(() => {
      if (!state.scapePreview) App.showToast('點「造景」可以自由擺放石頭、流木與水草，存成多個造景', 4000);
    }, 500);
    // 第一次看到智能缸：介紹上蓋與螢幕（只提示一次；和生態提示錯開）
    if (state.tankStyle === 'smart' && !state.smartIntroShown) setTimeout(showSmartIntro, state.ecoIntroShown ? 5200 : 11000);
    // 第一次看到生態系統：介紹右上角的缸況（只提示一次）
    if (!state.ecoIntroShown) {
      setTimeout(() => {
        state.ecoIntroShown = true;
        App.showToast('蝦會成長、抱卵、孵出小蝦。點右上角的數據可以看水質；水質變差時，按下方的「換水」', 5200);
        saveState();
      }, 5200);
    }
  });
})();
