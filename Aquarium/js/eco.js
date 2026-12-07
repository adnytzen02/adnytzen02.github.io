/* =========================================================
 * 生態與生命週期：水質（水溫、硝酸鹽）、健康、營養、成長、脫殼、交配、抱卵、孵化、死亡、送養
 * - 只在看著水族箱時計時：切到電視牆、分頁在背景或關掉網頁都會暫停
 * - 每 1 秒（遊戲時間）推進一次，不在物理熱路徑裡
 * - 邏輯部分不碰 DOM（可在 Node 測試）；下半部的缸況面板在找不到 #ecoPanel 時自動略過
 * 載入順序：shrimp.js 之後、main.js 之前（需要 App.Shrimp）
 * ========================================================= */
(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});
  const { state, SPECIES } = App;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  // =========================================================
  // 品種的生態需求
  //   no3：硝酸鹽耐受上限（ppm），超過開始傷害健康；達到 85% 就不抱卵
  //   larvae：'direct' 直接孵出小蝦；'brackish' 幼體需要半鹹水，淡水缸留不下來
  // =========================================================
  const PROFILES = {
    neo: { label: '米蝦', tempLo: 18, tempHi: 28, no3: 40, clutch: [5, 10], larvae: 'direct' },
    crystal: { label: '水晶蝦', tempLo: 18, tempHi: 25.5, no3: 30, clutch: [3, 8], larvae: 'direct' },
    amano: { label: '大和藻蝦', tempLo: 18, tempHi: 28, no3: 40, clutch: [10, 18], larvae: 'brackish' },
    tennis: { label: '網球蝦', tempLo: 21, tempHi: 28, no3: 40, clutch: [10, 18], larvae: 'brackish' }
  };
  const SPECIES_PROFILE = {
    crystal: 'crystal', greenJade: 'neo', cherry: 'neo', blueVelvet: 'neo', golden: 'neo', wild: 'neo',
    amano: 'amano', tennis: 'tennis'
  };
  const profileOf = (s) => PROFILES[SPECIES_PROFILE[s.speciesKey]] || PROFILES.neo;

  // 時間常數（秒，開著水族箱的時間）
  const T = {
    GROW_TO_ADULT: 3 * 3600,     // 幼蝦長成成蝦約 3 小時
    EGG_MIN: 2700,                // 抱卵 45～60 分鐘孵化（24 °C 時）
    EGG_MAX: 3600,
    ADULT_MOLT_MIN: 1500,         // 成蝦約 25～43 分鐘脫殼一次
    ADULT_MOLT_MAX: 2600,
    MATING: 16,                   // 母蝦脫殼後，公蝦游來找她的時間
    BREED_COOLDOWN: 600,
    NUTRITION_TAU: 5400,          // 營養儲備往「刷藻可維持的水準」靠近的時間常數
    AUTOSAVE: 30
  };

  const LIGHT_TEMP = { solar: 24.2, golden: 24.8, moon: 22.6 };
  const TAP_NO3 = 2;

  function defaultEco() {
    return {
      v: 1,
      t: 0,              // 累積的生態時間（秒）
      temp: 24.0,
      no3: 6,
      lastChangeT: null, // 上次換水的生態時間；null = 開缸後還沒換過
      log: []            // [{ t, text, kind }]
    };
  }
  state.eco = defaultEco();

  let acc = 0;
  const grewUp = { n: 0, last: 0 }; // 沒有名字的蝦長成成蝦：合併成一筆紀錄
  let warnedTier = 0;
  let lowSince = null;
  let saveAcc = 0;
  let lastToastAt = -1e9;
  let lastWarnToastAt = -1e9;
  let lastTier = 0;
  let lastWeakCount = 0;
  const tickStats = { prod: 0, uptake: 0, decay: 0, richness: 0, baseline: 0, plantCap: 0 };

  // ---- 記錄與提示
  function log(text, kind = 'info') {
    state.eco.log.unshift({ t: Math.round(state.eco.t), text, kind });
    if (state.eco.log.length > 14) state.eco.log.length = 14;
    if (App.EcoUI) App.EcoUI.dirty = true;
  }
  // 重要事件（孵化、死亡）一定顯示；次要事件 20 秒內有其他提示就不打擾
  function toast(text, important, ms = 3600) {
    if (typeof App.showToast !== 'function') return;
    const now = state.eco.t;
    if (!important && now - lastToastAt < 20) return;
    lastToastAt = now;
    App.showToast(text, ms);
  }
  const nameOf = (s) => (typeof s.getDisplayName === 'function' ? s.getDisplayName() : `#${s.id}`);

  // =========================================================
  // 水草：吸收硝酸鹽的能力、是否長過頭
  // =========================================================
  const STEM_OVERGROWN = 0.74; // 有莖草長到接近水面
  const GRASS_OVERGROWN = 0.66;
  const DECOR_UPTAKE = { moss: 0.3, riccia: 0.25, javaFern: 0.2, plant: 0.2, redPlant: 0.25 };

  function plantInfo() {
    const sc = state.scape;
    let cap = 0;
    let decay = 0;
    let overgrown = 0;
    let clusters = 0;
    if (sc) {
      for (const p of sc.stems) {
        clusters++;
        const over = p.h >= STEM_OVERGROWN;
        if (over) { overgrown++; decay += 0.15; }
        cap += p.n * p.h * 0.06 * (over ? 0.4 : 1);
      }
      for (const g of sc.grass) {
        clusters++;
        const over = g.h >= GRASS_OVERGROWN;
        if (over) { overgrown++; decay += 0.1; }
        cap += g.n * g.h * 0.05 * (over ? 0.4 : 1);
      }
    }
    for (const d of state.decorations) {
      const u = DECOR_UPTAKE[d.type];
      if (u) cap += u * (d.scale || 1) * (d.h || 1);
    }
    cap += (state.carpetTufts ? state.carpetTufts.length : 0) * 0.0025;
    return { cap, decay, overgrown, clusters };
  }

  // 水草生長（造景模式中暫停，避免和手動修剪互相干擾）
  let plantAcc = 0;
  function growPlants(dt) {
    plantAcc += dt;
    if (plantAcc < 20) return;
    const step = plantAcc;
    plantAcc = 0;
    const sc = state.scape;
    if (!sc || state.mode === 'decor') return;
    const light = state.lightMode === 'moon' ? 0.55 : (state.lightMode === 'golden' ? 0.85 : 1);
    const food = clamp(state.eco.no3 / 10, 0.3, 1);
    const k = light * food * (step / 3600);
    const E = App.Ada3DEngine;
    const grow = (list, kind, rate, max, make) => {
      for (const sp of list) {
        const nh = Math.min(max, sp.h + rate * k);
        if (nh - sp.h < 1e-4) continue;
        sp.h = Math.round(nh * 10000) / 10000;
        const obj = (kind === 'stem' ? state.stemClusters : state.grassClusters || []).find((c) => c.id === sp.id);
        if (obj) {
          Object.assign(obj, make(sp));
          if (E && typeof E.previewHardscape === 'function') E.previewHardscape('plant', obj);
        }
      }
    };
    if (App.materializeStem) grow(sc.stems, 'stem', 0.06, 0.85, App.materializeStem);
    if (App.materializeGrass) grow(sc.grass, 'grass', 0.03, 0.8, App.materializeGrass);
  }

  // 修剪所有長過頭的水草（剪到目前高度的 65%）
  function trimOvergrown() {
    const sc = state.scape;
    if (!sc) return 0;
    let n = 0;
    const E = App.Ada3DEngine;
    const cut = (list, kind, limit, make) => {
      for (const sp of list) {
        if (sp.h < limit) continue;
        sp.h = Math.round(sp.h * 0.65 * 1000) / 1000;
        n++;
        const obj = (kind === 'stem' ? state.stemClusters : state.grassClusters || []).find((c) => c.id === sp.id);
        if (obj) {
          Object.assign(obj, make(sp));
          if (E && typeof E.previewHardscape === 'function') E.previewHardscape('plant', obj);
        }
      }
    };
    if (App.materializeStem) cut(sc.stems, 'stem', STEM_OVERGROWN, App.materializeStem);
    if (App.materializeGrass) cut(sc.grass, 'grass', GRASS_OVERGROWN, App.materializeGrass);
    if (n) {
      log(`修剪了 ${n} 叢長過頭的水草`, 'plant');
      if (App.requestSave) App.requestSave();
    }
    return n;
  }

  // =========================================================
  // 族群
  // =========================================================
  function strictestNo3() {
    let L = Infinity;
    for (const s of state.shrimps) L = Math.min(L, profileOf(s).no3);
    return isFinite(L) ? L : 40;
  }
  function pendingBabies() {
    let n = 0;
    for (const s of state.shrimps) {
      if (s.eggs > 0 && profileOf(s).larvae === 'direct') n += s.eggs * 0.8;
    }
    return n;
  }
  // 接近上限時抱卵機率下降；剩 2 隻空位以內就不再抱卵
  function densityFactor() {
    return clamp((App.MAX_SHRIMPS - state.shrimps.length - pendingBabies() - 2) / 10, 0, 1);
  }
  const tempFactor = () => clamp(0.55 + (state.eco.temp - 18) * 0.075, 0.5, 1.15);
  const tempStress = (prof) => Math.max(0, prof.tempLo - state.eco.temp) + Math.max(0, state.eco.temp - prof.tempHi);

  function isReadyFemale(s) {
    const prof = profileOf(s);
    return s.gender === 'F' && s.growth >= 1 && s.health >= 70 && s.nutrition >= 55 && s.eggs === 0
      && s.breedCooldown <= 0 && state.eco.no3 < prof.no3 * 0.85 && tempStress(prof) <= 0;
  }
  function hasPartner(f) {
    return state.shrimps.some((m) => m !== f && m.gender === 'M' && m.speciesKey === f.speciesKey && m.growth >= 1 && m.health >= 60);
  }

  // 脫殼（由 shrimp.js 的 triggerMolt 呼叫）
  function onMolt(s) {
    if (s.growth >= 1) s.moltTimer = rand(T.ADULT_MOLT_MIN, T.ADULT_MOLT_MAX);
    if (s.justGrewUp) {
      s.justGrewUp = false;
      if (s.nickname || state.selectedShrimpId === s.id) {
        toast(`${nameOf(s)} 脫殼長成成蝦了`, false);
        log(`${nameOf(s)} 脫殼長成成蝦`, 'grow');
      } else {
        grewUp.n++;
        grewUp.last = state.eco.t;
      }
    }
    // 母蝦脫殼後釋放費洛蒙：同品種的成年公蝦會四處游動找她
    if (isReadyFemale(s) && hasPartner(s) && densityFactor() > 0) {
      s.matingTimer = T.MATING;
      const males = state.shrimps
        .filter((m) => m.gender === 'M' && m.speciesKey === s.speciesKey && m.growth >= 1 && m.health >= 60 && m.behavior !== 'dash')
        .sort((a, b) => Math.hypot(a.x - s.x, a.zDepth - s.zDepth) - Math.hypot(b.x - s.x, b.zDepth - s.zDepth))
        .slice(0, 3);
      for (const m of males) {
        m.targetPellet = null;
        m.woodDecorId = null;
        m.woodTarget = null;
        m.woodUnder = false;
        m.plantTarget = null;
        m.mossDecorId = null;
        m.caveDecorId = null;
        m.isInverted = false;
        m.customYaw = null;
        if (typeof m.startSwimTo === 'function') {
          m.startSwimTo(s.x + rand(-22, 22), s.y - 6, clamp(s.zDepth + rand(-14, 14), -(state.halfDepth || 220) + 20, (state.halfDepth || 220) - 20), true);
        }
      }
      toast(`${nameOf(s)} 脫殼了，${SPECIES[s.speciesKey].name}公蝦們開始四處游動找她`, false);
    }
  }

  function resolveMating(s) {
    if (!isReadyFemale(s) || !hasPartner(s)) return;
    if (Math.random() > 0.6 * densityFactor()) return;
    const prof = profileOf(s);
    s.eggs = Math.round(rand(prof.clutch[0], prof.clutch[1]));
    s.eggAge = 0;
    s.eggDuration = rand(T.EGG_MIN, T.EGG_MAX);
    log(`${nameOf(s)} 抱卵了（約 ${s.eggs} 顆）`, 'egg');
    toast(`${nameOf(s)} 抱卵了！約 ${Math.round(s.eggDuration / 60)} 分鐘後孵化`, false);
  }

  function spawnBaby(mom) {
    const sp = SPECIES[mom.speciesKey];
    const hz = state.halfDepth || 220;
    const x = clamp(mom.x + rand(-18, 18), state.tankLeft + 30, state.tankRight - 30);
    const z = clamp(mom.zDepth + rand(-14, 14), -hz + 24, hz - 24);
    const perch = App.getPerchY(x, z);
    const adult = clamp((mom.adultScale + rand(sp.sizeRange[0], sp.sizeRange[1])) / 2 + rand(-0.03, 0.03), sp.sizeRange[0], sp.sizeRange[1] * 1.1);
    let grade;
    if (mom.speciesKey === 'crystal') {
      grade = Math.random() < 0.65 && mom.crystalGrade ? mom.crystalGrade : undefined;
    }
    const nearGround = Math.abs(mom.y - App.getPerchY(mom.x, mom.zDepth)) < 30;
    const baby = new App.Shrimp({
      speciesKey: mom.speciesKey,
      crystalGrade: grade,
      x,
      zDepth: z,
      y: nearGround ? perch : mom.y,
      growth: 0,
      health: 100,
      nutrition: 62,
      hunger: 70,
      adultScale: adult,
      facing: Math.random() < 0.5 ? -1 : 1
    });
    if (!nearGround && typeof baby.startSwimTo === 'function') baby.startSwimTo(x, perch, z, true);
    state.shrimps.push(baby);
    return baby;
  }

  function hatch(s) {
    const prof = profileOf(s);
    const eggs = s.eggs;
    s.eggs = 0;
    s.eggAge = 0;
    s.breedCooldown = T.BREED_COOLDOWN;
    s.moltTimer = rand(120, 360); // 孵化後不久再次脫殼，又可以交配
    if (prof.larvae === 'brackish') {
      log(`${nameOf(s)} 釋放了幼體，但${prof.label}的幼體要在半鹹水裡才能長大，淡水缸留不下來`, 'egg');
      toast(`${nameOf(s)} 釋放了幼體：${prof.label}的幼體需要半鹹水，淡水缸裡無法長大`, true, 4600);
      return;
    }
    const L = prof.no3;
    const surv = clamp(0.85 - Math.max(0, state.eco.no3 / L - 0.5) * 0.6 - (s.health < 70 ? 0.2 : 0), 0.3, 0.85);
    const room = Math.max(0, App.MAX_SHRIMPS - state.shrimps.length);
    const n = Math.min(room, Math.round(eggs * surv));
    if (n <= 0) {
      log(`缸內太擁擠，${nameOf(s)} 的卵沒有孵出小蝦`, 'warn');
      toast(`缸內已滿 ${App.MAX_SHRIMPS} 隻，${nameOf(s)} 的卵沒有孵出小蝦。可以在觀察卡把蝦送養`, true, 4600);
      return;
    }
    for (let i = 0; i < n; i++) spawnBaby(s);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      state.particles.push({
        x: s.x, y: s.y - 2, z: s.zDepth,
        vx: Math.cos(ang) * 22, vy: Math.sin(ang) * 14 - 12,
        r: 1.2, life: 0.9, maxLife: 0.9, color: 'rgba(250, 244, 214, 0.85)'
      });
    }
    if (App.SoundEngine && typeof App.SoundEngine.playAddShrimp === 'function') App.SoundEngine.playAddShrimp();
    log(`${nameOf(s)} 孵出了 ${n} 隻小蝦`, 'hatch');
    toast(`${nameOf(s)} 孵出了 ${n} 隻小蝦！`, true, 4200);
    if (App.requestSave) App.requestSave();
  }

  function dropEggs(s, why) {
    s.eggs = 0;
    s.eggAge = 0;
    s.breedCooldown = T.BREED_COOLDOWN;
    log(`${nameOf(s)} ${why}，把卵丟掉了`, 'warn');
  }

  function removeShrimp(s) {
    const i = state.shrimps.indexOf(s);
    if (i >= 0) state.shrimps.splice(i, 1);
    if (state.selectedShrimpId === s.id) state.selectedShrimpId = null;
  }

  // 送養：把蝦移出缸外
  function rehome(id) {
    const s = state.shrimps.find((x) => x.id === id);
    if (!s) return false;
    removeShrimp(s);
    log(`把 ${nameOf(s)} 送養了`, 'rehome');
    if (App.requestSave) App.requestSave();
    return nameOf(s);
  }

  // 換水：換掉 fraction 比例的水；新水略涼，會促使部分成蝦脫殼（脫殼後母蝦可以交配）
  function waterChange(fraction) {
    const eco = state.eco;
    if (eco.lastChangeT !== null && eco.t - eco.lastChangeT < 120) return { ok: false, reason: 'cooldown' };
    const before = eco.no3;
    eco.no3 = eco.no3 * (1 - fraction) + TAP_NO3 * fraction;
    eco.temp -= fraction >= 0.5 ? 1.3 : 0.8;
    eco.lastChangeT = eco.t;
    for (const s of state.shrimps) {
      if (s.growth >= 1 && s.eggs === 0 && Math.random() < (fraction >= 0.5 ? 0.6 : 0.35)) {
        s.moltTimer = Math.min(s.moltTimer, rand(30, 300));
      }
    }
    log(`換水 ${Math.round(fraction * 100)}%：硝酸鹽 ${before.toFixed(0)} → ${eco.no3.toFixed(0)} ppm`, 'water');
    if (App.requestSave) App.requestSave();
    return { ok: true, before, after: eco.no3 };
  }

  // 沒被吃掉、在水裡腐爛的蝦糧（main.js 每步回報溶掉的量，1 = 一整顆）
  function onFoodDecay(mass) {
    state.eco.no3 += mass * 1.2;
  }

  // =========================================================
  // 每秒推進一次
  // =========================================================
  const CALM_GROUND = new Set(['graze', 'walk']);

  function stepOnce(dt) {
    const eco = state.eco;
    eco.t += dt;

    // 1. 水溫：往燈光決定的溫度慢慢靠近，加上緩慢起伏
    const target = (LIGHT_TEMP[state.lightMode] || 24.2) + Math.sin(eco.t * (Math.PI * 2 / 5400)) * 0.35;
    eco.temp += (target - eco.temp) * (dt / 1200);

    // 2. 硝酸鹽：蝦的排泄 → 水草吸收（最多吸掉 75%）→ 過長水草腐爛
    const pi = plantInfo();
    let prod = 0;
    let load = 0;
    for (const s of state.shrimps) {
      const big = (s.speciesKey === 'amano' || s.speciesKey === 'tennis') ? 1.6 : 1;
      const w = s.growth >= 1 ? 1 : (s.growth >= 0.35 ? 0.55 : 0.2);
      prod += 0.6 * big * w;
      load += w;
    }
    const uptake = Math.min(pi.cap, prod * 0.75);
    eco.no3 = clamp(eco.no3 + ((prod - uptake + pi.decay) / 3600) * dt, 0, 300);
    tickStats.prod = prod;
    tickStats.uptake = uptake;
    tickStats.decay = pi.decay;
    tickStats.plantCap = pi.cap;

    growPlants(dt);

    // 3. 刷藻可維持的營養水準：水草越多、石木越多，藻類與菌膜越多；蝦越多分到越少
    const hard = (state.rocks ? state.rocks.length : 0) + (state.valleyWoods ? state.valleyWoods.length * 2 : 0) + state.decorations.length * 0.5;
    const richness = clamp(pi.cap / 6, 0, 1) * 0.75 + clamp(hard / 10, 0, 1) * 0.25;
    const richEff = richness * Math.min(1, 14 / Math.max(1, load));
    const baseline = 8 + 47 * richEff;
    tickStats.richness = richness;
    tickStats.baseline = baseline;

    const tf = tempFactor();
    const dead = [];
    for (const s of state.shrimps) {
      const prof = profileOf(s);
      s.age += dt;

      // 營養儲備
      s.nutrition = clamp(s.nutrition + (baseline - s.nutrition) * (dt / T.NUTRITION_TAU), 0, 100);

      // 健康：水質、水溫、營養不良都會傷害健康；條件良好時慢慢恢復
      const r = eco.no3 / prof.no3;
      let stress = r > 1 ? Math.min(0.03, (r - 1) * 0.02) : 0;
      stress += tempStress(prof) * 0.006;
      if (s.nutrition < 15) stress += ((15 - s.nutrition) / 15) * 0.02;
      // 每隻蝦的耐受度略有不同（0.85～1.15，依 id 固定），不會同一時間一起倒下
      const resilience = 0.85 + ((s.id * 53) % 31) / 100;
      if (stress > 0) s.health -= (stress * dt * (s.growth < 0.35 ? 1.2 : 1)) / resilience;
      else if (s.nutrition >= 25) s.health += 0.03 * dt;
      s.health = clamp(s.health, 0, 100);
      if (s.health <= 0) {
        dead.push(s);
        continue;
      }

      // 成長：營養、水溫、健康越好長得越快；跨過亞成蝦與成蝦時脫殼
      if (s.growth < 1) {
        const nutF = clamp((s.nutrition - 15) / 45, 0.1, 1);
        const hpF = s.health >= 60 ? 1 : 0.4;
        const before = s.growth;
        const indiv = 1 + (((s.id * 37) % 31) - 15) / 100; // 每隻蝦長的速度略有不同
        s.growth = Math.min(1, s.growth + (dt / T.GROW_TO_ADULT) * nutF * tf * hpF * indiv);
        if ((before < 0.35 && s.growth >= 0.35) || (before < 1 && s.growth >= 1)) {
          s.pendingMolt = true;
          s.pendingSince = eco.t;
          if (s.growth >= 1) s.justGrewUp = true;
        }
        s.syncScaleFromGrowth();
      } else if (s.eggs === 0 && s.health >= 45) {
        s.moltTimer -= dt * tf;
        if (s.moltTimer <= 0 && !s.pendingMolt) {
          s.pendingMolt = true;
          s.pendingSince = eco.t;
          s.moltTimer = rand(T.ADULT_MOLT_MIN, T.ADULT_MOLT_MAX);
        }
      }

      // 等待脫殼：在地面上安靜覓食時才脫殼，殼才會落在底床或石面上
      if (s.pendingMolt && CALM_GROUND.has(s.behavior)) {
        const perch = App.getPerchY(s.x, s.zDepth);
        if (Math.abs(s.y - perch) < 10) {
          s.pendingMolt = false;
          s.triggerMolt();
        }
      }

      if (s.breedCooldown > 0) s.breedCooldown = Math.max(0, s.breedCooldown - dt);

      // 交配
      if (s.matingTimer > 0) {
        s.matingTimer -= dt;
        if (s.matingTimer <= 0) resolveMating(s);
      }

      // 抱卵
      if (s.eggs > 0) {
        if (s.health < 40) dropEggs(s, '身體太虛弱');
        else {
          s.eggAge += dt * tf;
          if (s.eggAge >= s.eggDuration) hatch(s);
        }
      }
    }

    for (const s of dead) {
      removeShrimp(s);
      eco.no3 += 1; // 遺體分解
      const why = s.nutrition < 15 ? '營養不良' : (tempStress(profileOf(s)) > 0 ? '水溫不適' : '水質惡化');
      log(`${nameOf(s)} 因${why}離世了`, 'death');
      toast(`${nameOf(s)} 因${why}離世了。${why === '營養不良' ? '記得投餵' : '建議盡快換水'}`, true, 5200);
      if (App.requestSave) App.requestSave();
    }

    // 4. 缸況警示（等級升高或虛弱的蝦變多時提醒一次）
    const tier = waterTier().level;
    const weak = state.shrimps.filter((s) => s.health < 50).length;
    if (tier < warnedTier) {
      if (lowSince === null) lowSince = eco.t;
      if (eco.t - lowSince > 600) { warnedTier = tier; lowSince = null; }
    } else {
      lowSince = null;
    }
    if (tier > warnedTier && tier >= 2) {
      warnedTier = tier;
      lastWarnToastAt = eco.t;
      const wt = waterTier();
      // 這一秒有蝦離世時，先讓離世的提示留在畫面上
      if (!dead.length) toast(`水質${wt.label}：硝酸鹽 ${eco.no3.toFixed(0)} ppm。按下方的「換水」可以換水`, true, 5200);
    } else if (weak > lastWeakCount && weak > 0 && eco.t - lastWarnToastAt > 180) {
      lastWarnToastAt = eco.t;
      toast(`有 ${weak} 隻蝦變虛弱了，點右上角的 VITALITY 查看原因`, true, 5200);
    }
    lastTier = tier;
    lastWeakCount = weak;
    if (grewUp.n > 0 && eco.t - grewUp.last > 120) {
      log(`${grewUp.n} 隻蝦脫殼長成成蝦`, 'grow');
      grewUp.n = 0;
    }

    // 5. 水色：硝酸鹽高時水會微微泛黃綠
    const E = App.Ada3DEngine;
    if (E && typeof E.setWaterMurk === 'function') E.setWaterMurk(clamp((eco.no3 - 25) / 45, 0, 1));

    saveAcc += dt;
    if (saveAcc >= T.AUTOSAVE) {
      saveAcc = 0;
      if (App.requestSave) App.requestSave();
    }
    if (App.EcoUI) App.EcoUI.dirty = true;
  }

  function isPaused() {
    if (App.tvScreenOn === true) return true;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return true;
    return false;
  }

  // =========================================================
  // 缸況摘要（頂部數據、缸況面板、觀察卡共用）
  // =========================================================
  const TIER_LABEL = ['優良', '良好', '偏高', '不佳', '危險'];
  function waterTier() {
    const r = state.eco.no3 / strictestNo3();
    const level = r < 0.4 ? 0 : (r < 0.75 ? 1 : (r < 1 ? 2 : (r < 1.6 ? 3 : 4)));
    return { level, label: TIER_LABEL[level], ratio: r };
  }

  function summary() {
    const n = state.shrimps.length;
    let hp = 0;
    let nut = 0;
    let adults = 0;
    let subs = 0;
    let babies = 0;
    let berried = 0;
    let weak = 0;
    let starving = 0;
    let nextHatch = Infinity;
    for (const s of state.shrimps) {
      hp += s.health;
      nut += s.nutrition;
      if (s.growth >= 1) adults++;
      else if (s.growth >= 0.35) subs++;
      else babies++;
      if (s.eggs > 0) {
        berried++;
        nextHatch = Math.min(nextHatch, (s.eggDuration - s.eggAge) / tempFactor());
      }
      if (s.health < 50) weak++;
      if (s.nutrition < 20) starving++;
    }
    const wt = waterTier();
    const waterScore = clamp(100 - Math.max(0, wt.ratio - 0.3) * 70, 0, 100);
    const avgHp = n ? hp / n : 100;
    const avgNut = n ? nut / n : 70;
    // 缸裡沒有蝦時只看水質
    const vitality = Math.round(n
      ? clamp(avgHp * 0.55 + waterScore * 0.3 + Math.min(100, avgNut * 1.25) * 0.15, 0, 100)
      : waterScore);
    const vLevel = vitality >= 75 ? 0 : (vitality >= 55 ? 1 : (vitality >= 35 ? 2 : 3));
    return {
      n, adults, subs, babies, berried, weak, starving,
      nextHatch: isFinite(nextHatch) ? Math.max(0, nextHatch) : null,
      vitality, vLevel, vLabel: ['良好', '普通', '注意', '危險'][vLevel],
      no3: state.eco.no3, temp: state.eco.temp, water: wt,
      plants: plantInfo(),
      lastChangeAgo: state.eco.lastChangeT === null ? null : state.eco.t - state.eco.lastChangeT
    };
  }

  // 觀察卡的生命狀態說明
  function describeShrimp(s) {
    const prof = profileOf(s);
    const lines = [];
    let warn = false;
    if (s.eggs > 0) {
      const left = Math.max(0, (s.eggDuration - s.eggAge) / tempFactor());
      lines.push(`抱卵中（約 ${s.eggs} 顆，${fmtDur(left)}後孵化）`);
    } else if (s.matingTimer > 0) {
      lines.push('剛脫殼，公蝦正在找她');
    } else if (s.gender === 'F' && s.growth >= 1) {
      if (prof.larvae === 'brackish') lines.push(`${prof.label}的幼體需要半鹹水，淡水缸無法繁殖`);
      else if (isReadyFemale(s)) lines.push(hasPartner(s) ? '背鞍飽滿，下次脫殼後可以交配' : '背鞍飽滿，但缸內沒有同品種的成年公蝦');
    }
    if (s.health < 60) {
      warn = true;
      const r = state.eco.no3 / prof.no3;
      const why = s.nutrition < 15 ? '營養不良' : (tempStress(prof) > 0 ? '水溫不適' : (r > 1 ? '硝酸鹽太高' : '正在恢復'));
      lines.push(`虛弱：${why}`);
    }
    return { text: lines.join('\n'), warn };
  }

  function fmtDur(sec) {
    const m = Math.round(sec / 60);
    if (m < 1) return '不到 1 分鐘';
    if (m < 60) return `${m} 分鐘`;
    const h = Math.floor(m / 60);
    const mm = m % 60;
    return mm ? `${h} 小時 ${mm} 分` : `${h} 小時`;
  }

  // =========================================================
  // 存檔
  // =========================================================
  function serialize() {
    const e = state.eco;
    return {
      v: 1,
      t: Math.round(e.t),
      temp: Math.round(e.temp * 100) / 100,
      no3: Math.round(e.no3 * 100) / 100,
      lastChangeT: e.lastChangeT === null ? null : Math.round(e.lastChangeT),
      log: e.log.slice(0, 14).map((x) => ({ t: x.t, text: String(x.text).slice(0, 120), kind: x.kind }))
    };
  }
  function load(raw) {
    const e = defaultEco();
    if (raw && typeof raw === 'object') {
      const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d);
      e.t = num(raw.t, 0, 1e10, 0);
      e.temp = num(raw.temp, 15, 32, 24);
      e.no3 = num(raw.no3, 0, 300, 6);
      e.lastChangeT = typeof raw.lastChangeT === 'number' && isFinite(raw.lastChangeT) ? clamp(raw.lastChangeT, 0, e.t) : null;
      if (Array.isArray(raw.log)) {
        e.log = raw.log.slice(0, 14)
          .filter((x) => x && typeof x.text === 'string')
          .map((x) => ({ t: num(x.t, 0, 1e10, 0), text: x.text.slice(0, 120), kind: typeof x.kind === 'string' ? x.kind.slice(0, 12) : 'info' }));
      }
    }
    state.eco = e;
    lastTier = waterTier().level;
    warnedTier = lastTier;
    lowSince = null;
    lastWeakCount = state.shrimps.filter((s) => s.health < 50).length;
    if (App.EcoUI) App.EcoUI.dirty = true;
  }
  function reset() {
    state.eco = defaultEco();
    acc = 0;
    lastTier = 0;
    warnedTier = 0;
    lowSince = null;
    grewUp.n = 0;
    lastWeakCount = 0;
    if (App.EcoUI) App.EcoUI.dirty = true;
  }
  // 存檔用的蝦欄位
  function shrimpFields(s) {
    const r2 = (v) => Math.round(v * 100) / 100;
    return {
      adultScale: r2(s.adultScale),
      growth: Math.round(s.growth * 10000) / 10000,
      health: Math.round(s.health * 10) / 10,
      nutrition: Math.round(s.nutrition * 10) / 10,
      age: Math.round(s.age),
      eggs: s.eggs,
      eggAge: Math.round(s.eggAge),
      eggDuration: Math.round(s.eggDuration),
      moltTimer: Math.round(s.moltTimer),
      breedCooldown: Math.round(s.breedCooldown)
    };
  }

  App.Eco = {
    PROFILES,
    profileOf,
    tick(frameDt) {
      if (isPaused()) return;
      acc += Math.min(0.25, Math.max(0, frameDt || 0));
      while (acc >= 1) {
        acc -= 1;
        stepOnce(1);
      }
    },
    stepOnce,
    onMolt,
    onFoodDecay,
    waterChange,
    trimOvergrown,
    rehome,
    summary,
    describeShrimp,
    waterTier,
    fmtDur,
    serialize,
    load,
    reset,
    shrimpFields,
    isPaused,
    stats: tickStats
  };

  // =========================================================
  // 缸況面板（右上角 VITALITY 打開）
  // =========================================================
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const $ = (id) => document.getElementById(id);
  const panel = $('ecoPanel');
  const openBtn = $('ecoOpenBtn');
  if (!panel || !openBtn) return;

  const el = {
    vital: $('ecoVital'),
    temp: $('ecoTemp'),
    tempNote: $('ecoTempNote'),
    no3: $('ecoNo3'),
    no3Note: $('ecoNo3Note'),
    no3Bar: $('ecoNo3Bar'),
    lastChange: $('ecoLastChange'),
    plants: $('ecoPlants'),
    pop: $('ecoPop'),
    breed: $('ecoBreed'),
    advice: $('ecoAdvice'),
    logList: $('ecoLog'),
    w30: $('ecoWater30Btn'),
    w50: $('ecoWater50Btn'),
    trim: $('ecoTrimBtn'),
    close: $('ecoCloseBtn')
  };
  const setText = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };

  function tempNote() {
    const present = new Set(state.shrimps.map((s) => SPECIES_PROFILE[s.speciesKey] || 'neo'));
    const bad = [];
    for (const key of present) {
      const p = PROFILES[key];
      if (state.eco.temp > p.tempHi) bad.push(`${p.label}覺得太熱（適溫 ${p.tempLo}–${p.tempHi} °C）`);
      else if (state.eco.temp < p.tempLo) bad.push(`${p.label}覺得太冷（適溫 ${p.tempLo}–${p.tempHi} °C）`);
    }
    return bad.length ? bad.join('；') : '舒適';
  }

  function advice(sm) {
    if (sm.water.level >= 3) return '硝酸鹽太高，蝦開始虛弱：建議大換水 50%，並減少投餵。';
    if (sm.water.level === 2) return '硝酸鹽偏高，敏感的蝦已經停止抱卵：建議換水 30%。';
    if (sm.starving > 0) return `有 ${sm.starving} 隻蝦營養不足：記得投餵。水草和石木多的缸，蝦也能刷到比較多藻類。`;
    if (sm.plants.overgrown > 0) return `${sm.plants.overgrown} 叢水草長過頭，吸收養分的能力下降：建議修剪。`;
    if (sm.n >= App.MAX_SHRIMPS - 2) return `缸內已接近上限 ${App.MAX_SHRIMPS} 隻，母蝦會暫停抱卵：可以在蝦的觀察卡「送養」。`;
    const lonely = new Set();
    for (const s of state.shrimps) {
      if (s.gender === 'F' && s.growth >= 1 && profileOf(s).larvae === 'direct' && !hasPartner(s)) lonely.add(SPECIES[s.speciesKey].name);
    }
    if (lonely.size) return `${[...lonely].join('、')}只有母蝦，放入同品種的公蝦才能繁殖。`;
    return '一切良好。投餵、換水、修剪水草，蝦群就會慢慢繁衍。';
  }

  function render() {
    const sm = summary();
    setText(el.vital, `VITALITY ${sm.vitality}・${sm.vLabel}`);
    el.vital.dataset.level = String(sm.vLevel);
    setText(el.temp, `${sm.temp.toFixed(1)} °C`);
    setText(el.tempNote, tempNote());
    setText(el.no3, `${sm.no3.toFixed(0)} ppm`);
    setText(el.no3Note, sm.water.label);
    el.no3Note.dataset.level = String(sm.water.level);
    if (el.no3Bar) {
      const w = `${Math.round(clamp(sm.water.ratio / 1.6, 0, 1) * 100)}%`;
      if (el.no3Bar.style.width !== w) el.no3Bar.style.width = w;
      el.no3Bar.dataset.level = String(sm.water.level);
    }
    setText(el.lastChange, sm.lastChangeAgo === null ? '開缸後還沒換過水' : `${fmtDur(sm.lastChangeAgo)}前`);
    const pi = sm.plants;
    setText(el.plants, pi.clusters
      ? `${pi.clusters} 叢・${pi.overgrown ? `${pi.overgrown} 叢長過頭` : '長勢良好'}・每小時可吸收約 ${pi.cap.toFixed(1)} ppm`
      : (pi.cap > 0.05 ? `草毯與小型水草・每小時可吸收約 ${pi.cap.toFixed(1)} ppm` : '沒有水草，硝酸鹽只能靠換水排出'));
    setText(el.pop, `${sm.n}/${App.MAX_SHRIMPS} 隻：成蝦 ${sm.adults}・亞成 ${sm.subs}・幼蝦 ${sm.babies}`);
    setText(el.breed, sm.berried
      ? `${sm.berried} 隻抱卵，最快約 ${fmtDur(sm.nextHatch || 0)}後孵化`
      : (densityFactor() <= 0 ? '缸內太擁擠，暫停抱卵' : '目前沒有抱卵的母蝦'));
    setText(el.advice, advice(sm));
    el.trim.disabled = pi.overgrown === 0;

    // 最近發生
    const now = state.eco.t;
    const items = state.eco.log.slice(0, 8);
    const sig = items.map((x) => `${x.t}|${x.text}`).join('\n') + `|${Math.floor(now / 30)}`;
    if (el.logList.dataset.sig !== sig) {
      el.logList.dataset.sig = sig;
      el.logList.textContent = '';
      if (!items.length) {
        const li = document.createElement('li');
        li.className = 'eco-log-empty';
        li.textContent = '還沒有發生什麼事。';
        el.logList.appendChild(li);
      }
      for (const x of items) {
        const li = document.createElement('li');
        li.dataset.kind = x.kind;
        const when = document.createElement('span');
        when.className = 'eco-log-when';
        const ago = now - x.t;
        when.textContent = ago < 60 ? '剛剛' : `${fmtDur(ago)}前`;
        const what = document.createElement('span');
        what.textContent = x.text;
        li.append(when, what);
        el.logList.appendChild(li);
      }
    }
  }

  let open = false;
  function setOpen(v, focusBack) {
    open = v;
    panel.hidden = !v;
    openBtn.setAttribute('aria-expanded', v ? 'true' : 'false');
    document.body.classList.toggle('eco-open', v);
    if (v) {
      render();
      el.close.focus();
    } else if (focusBack) {
      openBtn.focus();
    }
  }
  openBtn.addEventListener('click', () => setOpen(!open, false));
  el.close.addEventListener('click', () => setOpen(false, true));
  panel.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape') {
      evt.preventDefault();
      evt.stopPropagation();
      setOpen(false, true);
    }
  });

  // 缸況面板與底部「換水」面板共用（回傳是否真的換了水）
  const doChange = (fraction) => {
    const res = waterChange(fraction);
    if (!res.ok) {
      App.showToast('剛換過水，等水穩定 2 分鐘後再換', 2600);
      return false;
    }
    if (typeof App.pushWaterWave3D === 'function') App.pushWaterWave3D(state.width * 0.5, 0, fraction >= 0.5 ? 1.2 : 0.9);
    if (App.SoundEngine && typeof App.SoundEngine.playPlop === 'function') App.SoundEngine.playPlop();
    App.showToast(`換水 ${Math.round(fraction * 100)}%：硝酸鹽 ${res.before.toFixed(0)} → ${res.after.toFixed(0)} ppm。新水會促使部分成蝦脫殼`, 3800);
    render();
    return true;
  };
  el.w30.addEventListener('click', () => doChange(0.3));
  el.w50.addEventListener('click', () => doChange(0.5));
  el.trim.addEventListener('click', () => {
    const n = trimOvergrown();
    App.showToast(n ? `修剪了 ${n} 叢長過頭的水草` : '目前沒有長過頭的水草', 2600);
    render();
  });

  App.EcoUI = {
    dirty: true,
    isOpen: () => open,
    open: () => setOpen(true, false),
    close: () => setOpen(false, false),
    changeWater: doChange,
    // main.js 每幀呼叫；有變化且面板開著時才重畫
    update() {
      if (!open || !this.dirty) return;
      this.dirty = false;
      render();
    }
  };
})();
