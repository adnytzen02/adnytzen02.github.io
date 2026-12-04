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

  const decorPanel = document.getElementById('decorPanel');
  const presetValleyBtn = document.getElementById('presetValleyBtn');
  const presetIwagumiBtn = document.getElementById('presetIwagumiBtn');
  const presetBlackrockBtn = document.getElementById('presetBlackrockBtn');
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

  function closeSubPopovers() {
    pickerOpen = false;
    viewPanelOpen = false;
    settingsOpen = false;
    shrimpPickerPanel.classList.remove('visible');
    viewPanel.classList.remove('visible');
    settingsPanel.classList.remove('visible');
    addShrimpBtn.classList.remove('active');
    settingsToggleBtn.classList.remove('active');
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
    const hasOpenPanel = state.mode === 'decor' || pickerOpen || viewPanelOpen || settingsOpen || musicOpen || resetModal.classList.contains('open');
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
  function serializeCurrentLayout() {
    const tw = Math.max(1, state.tankRight - state.tankLeft);
    const hz = Math.max(1, state.halfDepth || 220);
    return {
      trayTankRatio: (state.feedingTray.x - state.tankLeft) / tw,
      trayZRatio: Math.round(((state.feedingTray.z || Math.round(hz * 0.52)) / hz) * 1000) / 1000,
      nextDecorId: state.nextDecorId,
      decorations: state.decorations.map((d) => ({
        id: d.id,
        type: d.type,
        tankRatio: (d.x - state.tankLeft) / tw,
        zRatio: Math.round((App.getDecorZ(d) / hz) * 1000) / 1000,
        scale: Math.round(d.scale * 100) / 100,
        flip: d.flip,
        seed: d.seed
      }))
    };
  }

  function applyLayoutSnapshot(snap, style) {
    const tw = Math.max(1, state.tankRight - state.tankLeft);
    const hz = Math.max(80, state.halfDepth || 220);
    const defaultTrayZ = Math.round(hz * 0.52);
    if (snap && Array.isArray(snap.decorations)) {
      state.nextDecorId = Number(snap.nextDecorId) || (snap.decorations.length + 1);
      state.decorations = snap.decorations
        .filter((d) => DECOR_META[d.type])
        .slice(0, App.MAX_DECORATIONS)
        .map((d) => {
          const x = state.tankLeft + (d.tankRatio ?? 0.5) * tw;
          const z = typeof d.zRatio === 'number'
            ? d.zRatio * hz
            : (typeof d.z === 'number' ? d.z : Math.round((DECOR_META[d.type].defaultZRatio || 0) * hz));
          const yOff = (d.type === 'shell' || d.type === 'seiryu') ? 2 : 5;
          return App.createDecoration(d.type, {
            id: d.id,
            x,
            z,
            y: App.getSubstrateY(x, z) + yOff,
            scale: d.scale,
            flip: d.flip,
            seed: d.seed
          });
        });
      state.feedingTray.z = typeof snap.trayZRatio === 'number' ? (snap.trayZRatio * hz) : defaultTrayZ;
      state.feedingTray.x = typeof snap.trayTankRatio === 'number'
        ? (state.tankLeft + snap.trayTankRatio * tw)
        : App.getSandRiverCenter(state.feedingTray.z);
    } else {
      App.spawnDefaultDecorations(style);
      state.feedingTray.z = defaultTrayZ;
      state.feedingTray.x = App.getSandRiverCenter(defaultTrayZ);
    }
    App.syncFeedingTrayY();
  }

  function switchLayoutStyle(targetStyle) {
    if (!LAYOUT_THEMES[targetStyle] || targetStyle === state.layoutStyle) return;
    wakeUI();

    // 先保存切換前構圖的自訂造景與食盤座標
    state.savedLayouts[state.layoutStyle] = serializeCurrentLayout();
    state.selectedDecorId = null;
    state.draggingDecorId = null;
    state.pearlingQueue = [];

    // 清除暫存沉底飼料剛體，避免食盤瞬移造成碰撞彈飛
    PhysicsEngine.clearPellets();
    state.pellets = [];

    state.layoutStyle = targetStyle;
    App.buildAquascapeData();
    Ada3DEngine.rebuildEnvironment3D();

    applyLayoutSnapshot(state.savedLayouts[targetStyle], targetStyle);
    PhysicsEngine.syncStaticRocks();
    PhysicsEngine.syncTray(true);

    // 讓所有觀賞蝦優雅適應新地形與新青龍石高度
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

    syncDecorActionButtons();
    syncToggleButtons();
    saveState();

    App.pushWaterWave3D(state.width * 0.5, 0, 0.95);
    SoundEngine.playLightSwitch();
    App.showToast(LAYOUT_THEMES[targetStyle].toast, 3200);
  }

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
        // 即使無蝦啃食，浸泡極久後亦會極緩慢軟化（約 12 分鐘）
        p.massRemain -= dt * 0.0012;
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
  function setTextIfChanged(el, key, text) {
    if (!el || hudCache[key] === text) return;
    hudCache[key] = text;
    el.textContent = text;
  }

  function updateHUD() {
    setTextIfChanged(shrimpCountEl, 'shrimpCount', String(state.shrimps.length));
    setTextIfChanged(decorCountEl, 'decorCount', String(state.decorations.length));
    setTextIfChanged(shrimpMaxEl, 'shrimpMax', `/${App.MAX_SHRIMPS}`);
    setTextIfChanged(decorMaxEl, 'decorMax', `/${App.MAX_DECORATIONS}`);
    let totalHunger = 0;
    for (let i = 0; i < state.shrimps.length; i++) totalHunger += state.shrimps[i].hunger;
    const avg = state.shrimps.length > 0 ? Math.round(totalHunger / state.shrimps.length) : 0;
    setTextIfChanged(avgHungerEl, 'avgHunger', `${avg}%`);

    if (state.selectedShrimpId !== null) {
      const target = state.shrimps.find((s) => s.id === state.selectedShrimpId);
      if (!target) {
        closeShrimpCard();
      } else {
        const sp = SPECIES[target.speciesKey];
        const hVal = Math.round(target.hunger);
        const genderTag = target.gender === 'F' ? '母蝦 ♀' : '公蝦 ♂';
        const gradeTag = target.crystalGrade ? ` · ${CRYSTAL_GRADES[target.crystalGrade].label}` : '';
        const barColor = hVal < 35 ? '#f08c7d' : '#6be8b5';
        if (hudCache.cardDot !== sp.dotColor) { hudCache.cardDot = sp.dotColor; cardDot.style.background = sp.dotColor; }
        setTextIfChanged(cardTitle, 'cardTitle', target.getDisplayName());
        setTextIfChanged(cardSpeciesSub, 'cardSpeciesSub', sp.tag);
        setTextIfChanged(cardMeta, 'cardMeta', `${genderTag}${gradeTag} ｜ ${target.getGrowthStage()}（已進食 ${target.mealsEaten} 次）\n${target.getStatusLabel()}`);
        setTextIfChanged(cardHungerText, 'cardHungerText', `${hVal}%`);
        if (hudCache.cardBarW !== hVal) { hudCache.cardBarW = hVal; cardHungerBar.style.width = `${hVal}%`; }
        if (hudCache.cardBarC !== barColor) { hudCache.cardBarC = barColor; cardHungerBar.style.background = barColor; }
      }
    }
  }

  function refillFeedingTray() {
    const MAX_TRAY_PELLETS = 12;
    if (state.pellets.length >= MAX_TRAY_PELLETS) {
      App.showToast('玻璃餵食皿中的蝦糧仍十分充足，米蝦正細細享用中');
      return;
    }
    const tray = state.feedingTray;
    const addCount = Math.min(4, MAX_TRAY_PELLETS - state.pellets.length);
    const waterTopY = state.tankTop + (state.tankBottom - state.tankTop) * 0.06;

    for (let i = 0; i < addCount; i++) {
      const ang = (i / Math.max(1, addCount)) * Math.PI * 2 + Math.random() * 0.85;
      const dist = (0.22 + Math.sqrt(Math.random()) * 0.42) * tray.rx;
      const offsetX = Math.cos(ang) * dist;
      const offsetZ = Math.sin(ang) * dist;
      const offsetY = (offsetZ / Math.max(1, tray.rx)) * (tray.ry * 0.72);
      const pellet = {
        id: Math.floor(state.time * 1000) + i + Math.floor(Math.random() * 999),
        x: tray.x + offsetX * 0.48,
        y: waterTopY + 10 + i * 14,
        vy: 10 + i * 2.5,
        trayOffsetX: offsetX,
        trayOffsetY: offsetY,
        trayOffsetZ: offsetZ,
        age: 0,
        settled: false,
        soakTime: 0,
        massRemain: 1.0,
        seed: Math.random() * 10
      };
      const trayZ = tray.z || 114;
      PhysicsEngine.spawnPelletBody(pellet, trayZ + offsetZ * 0.48);
      state.pellets.push(pellet);
    }

    App.pushWaterWave3D(tray.x, tray.z || 114, 0.82);
    SoundEngine.playPlop();
    App.showToast(`已投入 ${addCount} 顆高密度沉底蝦糧，待沉入皿中軟化後米蝦將循味爬來細啃`);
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
    state.selectedShrimpId = shrimp.id;
    renameRow.classList.remove('open');
    shrimpCard.classList.add('visible');
    updateHUD();
  }

  function closeShrimpCard() {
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

  function syncDecorActionButtons() {
    const hasSelection = state.selectedDecorId !== null;
    flipDecorBtn.disabled = !hasSelection;
    deleteDecorBtn.disabled = !hasSelection;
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
        Ada3DEngine.cruiseTargetId = bestShrimp.id;
        Ada3DEngine.cruiseTimer = 8.0;
      }
      openShrimpCard(bestShrimp);
      return;
    }

    if (hitTestTrayScreen(sx, sy)) {
      refillFeedingTray();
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
    if (pickerOpen || viewPanelOpen || settingsOpen || (App.MusicPlayer && App.MusicPlayer.isOpen)) closeSubPopovers();
  }

  function handlePointerDown(evt) {
    wakeUI();
    SoundEngine.syncAmbience();
    const { sx, sy } = getScreenCoords(evt);

    if (state.mode === 'decor') {
      if (evt.button === 2) return;
      if (hitTestTrayScreen(sx, sy)) {
        const curTrayZ = state.feedingTray.z || 114;
        const wPt = Ada3DEngine.screenToWorld(sx, sy, curTrayZ);
        state.selectedDecorId = null;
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
        state.selectedDecorId = hit.id;
        state.draggingDecorId = hit.id;
        state.draggingTray = false;
        state.dragOffsetX = hit.x - wPt.x;
        state.dragStartScreenY = sy;
        state.dragStartZ = curZ;
        hudCanvas.style.cursor = 'grabbing';
        if (hudCanvas.setPointerCapture) {
          try { hudCanvas.setPointerCapture(evt.pointerId); } catch (_) {}
        }
      } else {
        state.selectedDecorId = null;
        state.draggingDecorId = null;
        state.draggingTray = false;
      }
      syncDecorActionButtons();
      return;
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
      const hover = hitTestTrayScreen(sx, sy) || hitTestDecorationScreen(sx, sy);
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
    decorPanel.classList.toggle('visible', nextMode === 'decor');

    if (nextMode === 'decor') {
      if (state.cruiseOn) {
        state.cruiseOn = false;
        syncToggleButtons();
      }
      Ada3DEngine.targetUserZoom = 1.0;
      closeShrimpCard();
      hudCanvas.style.cursor = 'default';
      syncDecorActionButtons();
    } else {
      state.selectedDecorId = null;
      state.draggingDecorId = null;
      state.draggingTray = false;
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
    state.selectedDecorId = item.id;
    syncDecorActionButtons();
    App.pushWaterWave3D(item.x, App.getDecorZ(item), 0.55);
    SoundEngine.playPlaceDecor();
    saveState();
    App.showToast(`已置入「${DECOR_META[type].name}」：上下左右拖曳可調整前後景深，滾輪可縮放尺寸`, 3200);
  }

  function addShrimpBySpecies(spKey) {
    if (state.shrimps.length >= App.MAX_SHRIMPS) {
      App.showToast(`裸缸生態已達理想密度（${App.MAX_SHRIMPS} 隻）`);
      return;
    }
    const resolvedKey = (spKey === 'random' || !SPECIES[spKey])
      ? SPECIES_KEYS[Math.floor(Math.random() * SPECIES_KEYS.length)]
      : spKey;
    const x = state.tankLeft + (state.tankRight - state.tankLeft) * (0.20 + Math.random() * 0.60);
    const startY = state.tankTop + 36;
    const newShrimp = new Shrimp({ speciesKey: resolvedKey, x, y: startY });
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
  function saveState() {
    try {
      const tw = Math.max(1, state.tankRight - state.tankLeft);
      state.savedLayouts[state.layoutStyle] = serializeCurrentLayout();
      const payload = {
        layoutStyle: state.layoutStyle,
        savedLayouts: state.savedLayouts,
        viewMode: state.viewMode,
        orbitYaw: Math.round(Ada3DEngine.orbitYaw * 1000) / 1000,
        orbitPitch: Math.round(Ada3DEngine.orbitPitch * 1000) / 1000,
        freeDist: Math.round(Ada3DEngine.freeDist),
        freeTargetRx: Math.round((Ada3DEngine.freeTargetX / Math.max(1, state.width)) * 1000) / 1000,
        freeTargetRy: Math.round((-Ada3DEngine.freeTargetY3D / Math.max(1, state.height)) * 1000) / 1000,
        freeTargetRz: Math.round((Ada3DEngine.freeTargetZ / Math.max(1, state.halfDepth || 220)) * 1000) / 1000,
        lightMode: state.lightMode,
        deskMode: state.deskMode,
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
          facing: s.facing
        }))
      };
      localStorage.setItem(App.STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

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
      state.layoutStyle = LAYOUT_THEMES[parsed.layoutStyle] ? parsed.layoutStyle : 'valley';
      if (parsed.savedLayouts && typeof parsed.savedLayouts === 'object') {
        state.savedLayouts.valley = parsed.savedLayouts.valley || null;
        state.savedLayouts.iwagumi = parsed.savedLayouts.iwagumi || null;
        state.savedLayouts.blackrock = parsed.savedLayouts.blackrock || null;
      }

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
      state.flowOn = parsed.flowOn !== false;
      state.soundOn = parsed.soundOn !== false;
      state.ambienceOn = parsed.ambienceOn !== false;
      state.dofLevel = typeof parsed.dofLevel === 'number' ? parsed.dofLevel : 2;
      state.nextShrimpId = Number(parsed.nextShrimpId) || (parsed.shrimps.length + 1);

      // 依據載入的構圖重建 3D 地形與岩石水草
      App.buildAquascapeData();
      Ada3DEngine.rebuildEnvironment3D();
      Ada3DEngine.updateDeskSurface();

      applyLayoutSnapshot(state.savedLayouts[state.layoutStyle], state.layoutStyle);
      PhysicsEngine.syncStaticRocks();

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
          facing: item.facing
        });
      });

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
    resetModalTitle.textContent = lt.resetTitle;
    resetModalDesc.textContent = lt.resetDesc;

    const curVp = VIEW_PRESETS[state.viewMode] || VIEW_PRESETS.front;
    viewBtn.classList.toggle('active', viewPanelOpen || (state.viewMode !== 'front' && !state.cruiseOn));
    viewBtn.setAttribute('data-tip', `視角：${curVp.shortLabel}`);
    resetFreeCamBtn.hidden = state.viewMode !== 'orbit' || state.cruiseOn;
    viewPickBtns.forEach((btn) => {
      btn.classList.toggle('active', !state.cruiseOn && btn.dataset.view === state.viewMode);
    });
    if (freeCamHint) {
      freeCamHint.classList.toggle('visible', state.mode !== 'decor' && !state.cruiseOn && state.viewMode === 'orbit');
    }

    cruiseBtn.classList.toggle('active', state.cruiseOn);
    setBtnLabel(cruiseBtn, state.cruiseOn ? '結束巡遊' : '微距巡遊');

    const theme = LIGHT_THEMES[state.lightMode] || LIGHT_THEMES.solar;
    lightBtn.setAttribute('data-light-icon', state.lightMode);
    setBtnLabel(lightBtn, ({ solar: '光溫：日光', golden: '光溫：斜陽', moon: '光溫：夜光' })[state.lightMode] || theme.label);

    setBtnLabel(surfaceBtn, state.deskMode === 'concrete' ? '檯面：清水模' : '檯面：胡桃木');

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

  window.addEventListener('keydown', (evt) => {
    wakeUI();
    if (document.activeElement === renameInput) {
      if (evt.key === 'Enter') saveRenameBtn.click();
      else if (evt.key === 'Escape') renameRow.classList.remove('open');
      return;
    }
    if (resetModal.classList.contains('open')) return;
    const tgt = evt.target;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable)) return;
    // 電視牆畫面沒有水族箱：飛行鍵與快捷鍵都不作用（Esc 由 music.js 處理返回）
    if (App.tvScreenOn === true) return;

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
      if (state.selectedDecorId !== null) {
        const target = state.decorations.find((d) => d.id === state.selectedDecorId);
        if (target) {
          const factor = evt.deltaY < 0 ? 1.07 : 0.935;
          target.scale = Math.max(0.68, Math.min(1.48, target.scale * factor));
          const resolved = PhysicsEngine.resolveDecorPlacement(target, target.x, App.getDecorZ(target));
          const yOff = (target.type === 'shell' || target.type === 'seiryu') ? 2 : 5;
          target.x = resolved.x;
          target.z = resolved.z;
          target.y = App.getSubstrateY(target.x, target.z) + yOff;
          saveState();
        }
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
    refillFeedingTray();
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

  modeDecorBtn.addEventListener('click', () => {
    if (state.mode === 'decor') {
      setMode('observe');
      App.showToast('已完成造景微調');
    } else {
      setMode('decor');
      App.showToast('進入 3D 造景配置：可切換「深山溪谷／青龍山岳」，上下左右拖曳調整景深、滾輪縮放尺寸', 3400);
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
    if (state.selectedDecorId === null) return;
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

  deleteDecorBtn.addEventListener('click', () => {
    if (state.selectedDecorId === null) return;
    const idx = state.decorations.findIndex((d) => d.id === state.selectedDecorId);
    if (idx !== -1) {
      const removed = state.decorations.splice(idx, 1)[0];
      PhysicsEngine.rebuildWoodCapsules();
      state.selectedDecorId = null;
      syncDecorActionButtons();
      SoundEngine.playPlaceDecor();
      saveState();
      App.showToast(`已移除「${DECOR_META[removed.type].name}」`);
    }
  });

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
  });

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
  });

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
    if (state.cruiseOn) {
      Ada3DEngine.targetUserZoom = 1.0;
      const picked = Ada3DEngine.pickNextCruiseShrimp();
      if (picked) openShrimpCard(picked);
      App.showToast('開啟「90mm f/2.8 微距單眼巡遊」：自動對焦追拍缸內觀賞蝦', 3000);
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

  flowBtn.addEventListener('click', () => {
    state.flowOn = !state.flowOn;
    SoundEngine.syncAmbience();
    syncToggleButtons();
    if (state.flowOn) {
      PhysicsEngine.applyWaterWaveImpulse(state.lilyPipe.x, state.lilyPipe.y, 0.45);
    }
    saveState();
    App.showToast(state.flowOn ? '玻璃百合管出水循環已開啟' : '已切換為靜水拍攝模式（水面如鏡）');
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
    state.savedLayouts[state.layoutStyle] = null;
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
    syncToggleButtons();
    syncDecorActionButtons();
    saveState();
    App.pushWaterWave3D(state.width * 0.5, 0, 0.85);
    App.showToast(`已完成重新翻缸：《${LAYOUT_THEMES[state.layoutStyle].shortName}》初始構圖已就緒`);
  });

  window.addEventListener('resize', resizeAll);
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
    App.syncTankMetrics();
    Ada3DEngine.init(canvas3D);
    PhysicsEngine.init();
    resizeAll();
    state.feedingTray.x = App.getSandRiverCenter(state.feedingTray.z || 114);
    App.syncFeedingTrayY();
    PhysicsEngine.syncTray(true);

    if (!loadState()) {
      App.spawnDefaultDecorations(state.layoutStyle);
      App.spawnInitialShrimps();
      saveState();
    }
    PhysicsEngine.syncTray(true);
    syncToggleButtons();
    setMode('observe');

    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.lastFrameTime = 0;
    state.rafId = requestAnimationFrame(gameLoop);

    setTimeout(() => {
      App.showToast('點「造景」可切換《深山溪谷》《青龍石山岳》《黑岩山谷》三種構圖', 4000);
    }, 500);
  });
})();
