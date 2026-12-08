(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});
  const { state, SPECIES, CRYSTAL_GRADES, CRYSTAL_GRADE_KEYS } = App;

  class Shrimp {
    constructor(data = {}) {
      this.id = data.id || state.nextShrimpId++;
      this.speciesKey = SPECIES[data.speciesKey] ? data.speciesKey : 'crystal';
      const sp = SPECIES[this.speciesKey];
      this.nickname = typeof data.nickname === 'string' ? data.nickname.trim().slice(0, 12) : '';
      const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : d);

      // ---- 生命週期（eco.js 負責推進；舊存檔沒有這些欄位時視為健康的成蝦）
      // adultScale：長成成蝦時的體型；scale 依成長進度從幼蝦體型漸漸長到 adultScale
      const sizeMax = sp.sizeRange[1] * 1.3;
      this.adultScale = num(data.adultScale, sp.sizeRange[0] * 0.9, sizeMax, 0)
        || num(data.scale, sp.sizeRange[0] * 0.9, sizeMax, 0)
        || (sp.sizeRange[0] + Math.random() * (sp.sizeRange[1] - sp.sizeRange[0]));
      this.growth = num(data.growth, 0, 1, 1);       // 0 = 剛孵化，1 = 成蝦
      this.health = num(data.health, 0, 100, 100);   // 0 會死亡
      this.nutrition = num(data.nutrition, 0, 100, 72); // 營養儲備（慢慢變化；hunger 是短時間的食慾）
      this.age = num(data.age, 0, 1e9, 0);            // 開著網頁時累積的秒數
      this.eggs = Math.round(num(data.eggs, 0, 40, 0)); // 抱卵數
      this.eggAge = num(data.eggAge, 0, 1e6, 0);
      this.eggDuration = num(data.eggDuration, 600, 20000, 3000);
      this.moltTimer = num(data.moltTimer, 0, 20000, 600 + Math.random() * 1800);
      this.breedCooldown = num(data.breedCooldown, 0, 20000, 0);
      this.matingTimer = 0;
      this.scale = this.adultScale * (0.36 + 0.64 * this.growth);

      const minX = state.tankLeft + 28;
      const maxX = state.tankRight - 28;
      this.x = typeof data.x === 'number'
        ? Math.max(minX, Math.min(maxX, data.x))
        : (minX + Math.random() * Math.max(80, maxX - minX));
      const spanZ = Math.max(120, (state.tankDepth || 440) * 0.72);
      this.zDepth = typeof data.zDepth === 'number' ? data.zDepth : ((Math.random() - 0.5) * spanZ);
      this.homeZ = this.zDepth;
      this.y = typeof data.y === 'number' ? data.y : App.getPerchY(this.x, this.zDepth);
      this.facing = data.facing === -1 ? -1 : 1;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      this.hunger = typeof data.hunger === 'number' ? data.hunger : (58 + Math.random() * 28);
      this.mealsEaten = Number(data.mealsEaten) || 0;
      this.gender = (data.gender === 'F' || data.gender === 'M') ? data.gender : (Math.random() < 0.52 ? 'F' : 'M');
      if (this.speciesKey === 'crystal') {
        this.crystalGrade = CRYSTAL_GRADES[data.crystalGrade]
          ? data.crystalGrade
          : CRYSTAL_GRADE_KEYS[Math.floor(Math.random() * CRYSTAL_GRADE_KEYS.length)];
      } else {
        this.crystalGrade = null;
      }

      this.behavior = 'graze';
      this.stateTimer = 1.5 + Math.random() * 3;
      this.targetX = this.x;
      this.targetY = this.y;
      this.targetPellet = null;
      this.legPhase = Math.random() * Math.PI * 2;
      this.antennaPhase = Math.random() * Math.PI * 2;
      this.dashTimer = 0;
      this.bodyAngle = 0;
      this.yaw = this.facing === 1 ? 0 : Math.PI;

      this.woodDecorId = null;
      this.woodTarget = null;
      this.woodPart = 'main';
      this.woodUnder = false;
      this.mossIdx = 0;
      this.woodT = 0.3;
      this.woodTargetT = 0.6;
      this.plantTarget = null;
      this.plantT = 0.5;
      this.plantTargetT = 0.65;
      this.mossDecorId = null;
      this.mossU = 1.2;
      this.mossV = 0.55;
      this.mossTargetU = 1.6;
      this.mossTargetV = 0.72;
      this.mossPose = 'climbUp';
      this.caveDecorId = null;
      this.cavePart = 'roof';
      this.caveT = 0.5;
      this.caveTargetT = 0.65;
      this.spongeAngle = Math.PI * 0.92;
      this.spongeT = 0.45;
      this.spongeTargetT = 0.65;
      this.customYaw = null;
      this.isInverted = false;
      this.rollAngle = 0;
      this.scentCheckTimer = 1.0 + Math.random() * 2.6;
      this.postMealCooldown = 0;
      this.feedSlotAngle = Math.random() * Math.PI * 2;
      this.nibbleTimer = 0;
      this.nibbleAccum = 0;
      this.nibbleCrumbTimer = 2.0 + Math.random() * 2.5;
      this.mealCreditedThisVisit = false;
      this.pendingMolt = false;
      this.swimLanding = false;
      this.approachTimer = 18;
      this.syncPrevPose();
    }

    // 紀錄固定物理步長前一瞬狀態（供渲染幀 alpha 線性／角度插值，消除高更新率螢幕微抖動！）
    capturePrevPose() {
      this.prevX = this.x;
      this.prevY = this.y;
      this.prevZ = this.zDepth;
      this.prevYaw = this.yaw;
      this.prevBodyAngle = this.bodyAngle;
      this.prevRollAngle = this.rollAngle;
    }

    syncPrevPose() {
      this.capturePrevPose();
    }

    // 啟動平順 3D 巡游／滑翔降落（依實際三維距離自動配置充裕游動時間，絕不半空斷電暴跌！）
    startSwimTo(tx, ty, tz = this.homeZ, isLanding = false) {
      const sp = SPECIES[this.speciesKey] || { speed: 35 };
      const minX = state.tankLeft + 26;
      const maxX = state.tankRight - 26;
      const waterTop = state.tankTop + (state.tankBottom - state.tankTop) * 0.085;
      const clampedX = Math.max(minX, Math.min(maxX, tx));
      const maxBottom = App.getSubstrateY(clampedX, tz) - 2;
      const clampedY = Math.max(waterTop + 14, Math.min(maxBottom, ty));

      this.behavior = 'swim';
      this.swimLanding = isLanding;
      this.isInverted = false;
      this.customYaw = null;
      this.targetX = clampedX;
      this.targetY = clampedY;
      this.homeZ = tz;

      const dist3D = Math.hypot(clampedX - this.x, clampedY - this.y, (tz - this.zDepth) * 0.75);
      const estTime = dist3D / Math.max(22, sp.speed * 1.05);
      this.stateTimer = Math.max(3.6, estTime + 3.0);
    }

    getDisplayName() {
      if (this.nickname) return this.nickname;
      return `${SPECIES[this.speciesKey].name} #${this.id}`;
    }

    getGrowthStage() {
      if (this.growth >= 1) return '成蝦';
      if (this.growth >= 0.35) return '亞成蝦';
      return '幼蝦';
    }

    // 依成長進度更新體型（幼蝦約成蝦的 36%）
    syncScaleFromGrowth() {
      this.scale = this.adultScale * (0.36 + 0.64 * this.growth);
    }

    triggerMolt() {
      state.molts.push({
        x: this.x,
        y: Math.min(App.getSubstrateY(this.x, this.zDepth) - 2, this.y + 2),
        z: this.zDepth,
        scale: this.scale * 0.95,
        facing: this.facing,
        // 蛻下的殼留在底床約 8 分鐘（真實的蝦會慢慢把殼吃掉補鈣）
        life: 480,
        maxLife: 480
      });
      if (state.molts.length > 10) state.molts.shift();

      // 成蝦每次脫殼再長大一點點（上限為品種體型的 1.3 倍）；幼蝦與亞成蝦的體型由成長進度決定
      if (this.growth >= 1) {
        const spMax = (SPECIES[this.speciesKey] || SPECIES.crystal).sizeRange[1] * 1.3;
        this.adultScale = Math.min(spMax, this.adultScale + 0.012);
      }
      this.syncScaleFromGrowth();
      const minX = state.tankLeft + 28, maxX = state.tankRight - 28;
      const landX = Math.max(minX, Math.min(maxX, this.x + this.facing * 52));
      this.y = Math.max(state.tankTop + 36, this.y - 14);
      this.startSwimTo(landX, App.getPerchY(landX, this.zDepth), this.zDepth, true);
      App.SoundEngine.playMolt();

      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        state.particles.push({
          x: this.x,
          y: this.y - 2,
          z: this.zDepth,
          vx: Math.cos(ang) * 30,
          vy: Math.sin(ang) * 20 - 10,
          r: 1.6,
          life: 0.75,
          maxLife: 0.75,
          color: 'rgba(240, 252, 248, 0.85)'
        });
      }
      // 交配、成長提示等由生態系統處理
      if (App.Eco && typeof App.Eco.onMolt === 'function') App.Eco.onMolt(this);
    }

    getStatusLabel() {
      if (this.behavior === 'dash') return '受水波驚擾，向後彈射迴避中';
      if (this.behavior === 'seek') return '循水底氣味沿底床緩步爬向玻璃餵食皿';
      if (this.speciesKey === 'tennis') {
        if (this.behavior === 'dash') return '受驚瞬間屈腹捲尾向後彈射倒游，展扇滑行著陸';
        if (this.behavior === 'swim' || this.isMidWaterApproach) return '收攏濾食扇、展開五葉尾扇於水流中滑行著陸';
        if (this.behavior === 'walk' || this.behavior === 'seek') return '濾食扇半收於胸前，後三對步足抓附岩木緩步爬行';
        if (this.behavior === 'caveHangout' && this.cavePart === 'inside') return '壓低重心、收攏觸鬚與濾食扇隱蔽於岩石樹洞縫隙';
        if (this.behavior === 'pelletGraze' || state.flowOn === false) return '低頭以半收合濾食扇輕掃底床有機碎屑與蝦糧';
        if (this.behavior === 'woodClimb') {
          const movingOnWood = Math.abs((this.woodTargetT ?? 0.5) - (this.woodT ?? 0.5)) > 0.04;
          return movingOnWood
            ? '濾食扇半收於胸前，沿沉木枝幹緩步爬向急流處'
            : '緊抓沉木迎著水流，張開傘狀濾食扇交替收合送入口器';
        }
        if (this.tennisAnimClip === 'Idle_Cling') return '後三對步足緊抓岩木原地待機，隨水流微微起伏';
        if (this.tennisAnimClip === 'Hide_Tuck') return '壓低重心、收攏觸鬚與濾食扇躲藏於岩石陰影處';
        return '面向水流張開傘狀濾食扇，左右交替收攏送入口中濾食';
      }
      if (this.behavior === 'pelletGraze') return '圍聚於玻璃餵食皿旁，以雙螯細細抱食軟化蝦糧';
      if (this.behavior === 'woodClimb') {
        // 爬的是花樹流木時，改用花樹的描述
        const onTree = this.woodTarget && this.woodTarget.kind === 'valley' && state.valleyWoods &&
          state.valleyWoods[this.woodTarget.woodIdx] && state.valleyWoods[this.woodTarget.woodIdx].form === 'tree';
        if (onTree && state.valleyWoods[this.woodTarget.woodIdx].shape === 'arch') {
          if (this.woodUnder) return this.woodPart === 'main' ? '倒掛在 C 形拱木下緣刷藻' : '倒掛在斜倚流木下緣刷藻';
          if (this.woodPart === 'reach') return '沿著斜倚的流木散步刷藻';
          if (this.woodPart === 'sky') return '攀上小盆景樹的細幹，鑽進粉色羽葉';
          if (this.woodPart === 'root') return '在盤根與落葉間撿拾微藻';
          return '沿 C 形拱木一路往拱頂爬';
        }
        if (onTree) {
          if (this.woodUnder) return '倒掛在花樹橫枝下緣，頭頂是粉色樹冠';
          if (this.woodPart === 'reach') return '沿著低垂的花樹橫枝漫步刷藻';
          if (this.woodPart === 'sky') return '攀上花樹高枝，鑽進粉色葉叢';
          if (this.woodPart === 'root') return '在花樹盤根間撿拾落葉旁的微藻';
          return '沿花樹主幹一步步往上爬';
        }
        if (this.woodPart === 'mossHang' || this.woodUnder) return '倒掛於 3D 沉木橫枝下緣，前螯快速捏食刷藻';
        if (this.woodPart === 'reach') return '沿溪谷懸空沉木橫枝漫步刷食微藻';
        if (this.woodPart === 'fork' || this.woodPart === 'sky') return '順著蒼勁沉木分枝往上攀爬覓食';
        return '沿 3D 杜鵑沉木主幹穩步往上攀爬刷藻';
      }
      if (this.behavior === 'spongeGraze') return '攀附於不鏽鋼防吸蝦網套刷食菌膜';
      if (this.behavior === 'caveHangout') {
        return this.cavePart === 'inside' ? '隱身於天然盤根莫絲樹洞內休息' : '漫步於盤根樹洞莫絲頂端刷藻';
      }
      if (this.behavior === 'mossSwarm') {
        const isRiccia = state.decorations.some((d) => d.id === this.mossDecorId && d.type === 'riccia');
        const mName = isRiccia ? '鹿角苔草球' : '聖誕莫絲叢';
        if (this.mossPose === 'underHang') return `倒掛於${mName}懸垂下緣，雙螯捏食微藻`;
        if (this.mossPose === 'headDown') return `低頭鑽入${mName}與氧氣泡間細刷菌膜`;
        if (this.mossPose === 'peekFront') return `自翠綠${mName}葉縫間探頭張望`;
        if (this.mossPose === 'crownRest') return `靜棲於冒泡${mName}頂端捏食微藻`;
        return `順著${mName}羽枝坡面緩步上爬`;
      }
      if (this.behavior === 'plantClimb') {
        if (this.plantTarget && this.plantTarget.kind === 'epiphyte') {
          return this.isInverted ? '倒掛在小榕／辣椒榕闊葉葉背刷食微藻' : '停棲於小榕闊葉葉面捏食菌膜';
        }
        const isFern = this.plantTarget && this.plantTarget.kind === 'decor' &&
          state.decorations.some((d) => d.id === this.plantTarget.decorId && d.type === 'javaFern');
        if (isFern) {
          return this.isInverted ? '倒掛於鹿角鐵皇冠葉背隨波刷藻' : '攀爬於鹿角鐵皇冠三叉葉片間刷藻';
        }
        const isRed = (this.plantTarget && this.plantTarget.kind === 'stem') ||
          (this.plantTarget && this.plantTarget.kind === 'decor' &&
          state.decorations.some((d) => d.id === this.plantTarget.decorId && d.type === 'redPlant'));
        if (isRed) return this.isInverted ? '倒掛於紅宮廷有莖草嫩葉下緣刷藻' : '攀爬於紅綠宮廷草莖葉間捏食微藻';
        return this.isInverted ? '倒掛在水草葉背隨流刷藻' : '輕抓水草葉片隨溪谷水流擺盪';
      }
      const isIwagumi = state.layoutStyle === 'iwagumi';
      const isBlackrock = state.layoutStyle === 'blackrock';
      const isNebula = state.layoutStyle === 'nebula';
      if (this.behavior === 'swim') {
        if (isBlackrock) return '巡游於黑岩山谷的峽谷水域';
        if (isNebula) return '穿過飄落的粉色落葉，游向星空下的樹冠';
        return isIwagumi ? '巡游於青龍山岳開闊天際水域' : '巡游於深山溪谷開闊天光水域';
      }
      if (this.hunger < 35) return '食慾旺盛，沿底床搜尋餌料中';
      if (isBlackrock) {
        const onRock = this.y < App.getSubstrateY(this.x, this.zDepth) - 10;
        if (onRock) return this.behavior === 'walk' ? '沿層理黑岩台階攀爬前進' : '停棲於黑岩岩簷刷食微藻';
        const onGravel = App.getSandMix(this.x, this.zDepth) > 0.45;
        if (this.behavior === 'walk') return onGravel ? '橫越前景灰色碎石灘' : '漫步穿過山谷草地';
        return onGravel ? '在碎石縫間翻找細碎藻屑' : '在山谷草地與岩腳間專心刷藻';
      }
      if (isIwagumi) {
        const onRockPeak = this.y < App.getSubstrateY(this.x, this.zDepth) - 14;
        if (onRockPeak) return '攀登於青龍石山岳岩稜刷食微藻';
        return this.behavior === 'walk'
          ? '漫步於一望無際的迷你矮珍珠綠地毯'
          : '在翠綠矮珍珠草甸間專心享用微藻';
      }
      const onWhiteSand = App.getSandMix(this.x, this.zDepth) > 0.45;
      if (isNebula) {
        if (this.behavior === 'walk') return onWhiteSand ? '沿著鋪滿落葉的白砂小徑散步' : '穿過花樹下的矮珍珠草坡';
        return onWhiteSand ? '在白砂小徑的落葉間挑撿藻屑' : '在花樹下的草坡專心刷藻';
      }
      if (this.behavior === 'walk') {
        return onWhiteSand ? '悠遊橫越蜿蜒化妝白砂溪道' : '沿迷你矮珍珠翠綠草坡散步';
      }
      return onWhiteSand ? '於化妝白砂溪床挑撿細微藻屑' : '在矮珍珠草皮與黑土間專心刷藻';
    }

    startleFrom(tapX, tapY, tapZ = this.zDepth) {
      const dx = this.x - tapX;
      const dy = this.y - tapY;
      const dz = this.zDepth - tapZ;
      const dist = Math.hypot(dx, dy, dz * 0.85);
      if (dist > 255) return;

      // 受驚彈射：一律頭朝前、背朝上，沿 3D 遠離震源的方向快速游開（不再倒退游）
      const hDist = Math.max(1e-3, Math.hypot(dx, dz));
      const escX = Math.abs(dx) < 1 && Math.abs(dz) < 1 ? -this.facing : (dx / hDist);
      const escZ = Math.abs(dx) < 1 && Math.abs(dz) < 1 ? 0 : (dz / hDist);
      this.facing = escX >= 0 ? 1 : -1;
      this.customYaw = -Math.atan2(escZ, escX);

      const power = (1 - dist / 265) * 185 + 145;
      this.vx = escX * power;
      this.vz = escZ * power * 0.92;
      this.vy = -60 - Math.random() * 70;
      this.behavior = 'dash';
      this.dashTimer = 0.45 + Math.random() * 0.25;
      this.targetPellet = null;
      this.woodDecorId = null;
      this.woodTarget = null;
      this.woodUnder = false;
      this.plantTarget = null;
      this.mossDecorId = null;
      this.caveDecorId = null;
      this.isInverted = false;

      const onSand = App.getSandMix(this.x, this.zDepth) > 0.45;
      for (let i = 0; i < 5; i++) {
        state.particles.push({
          x: this.x,
          y: this.y + 4,
          z: this.zDepth,
          vx: (Math.random() - 0.5) * 40,
          vy: -14 - Math.random() * 26,
          r: 1.4 + Math.random() * 1.4,
          life: 0.6,
          maxLife: 0.6,
          color: onSand ? 'rgba(235, 228, 212, 0.78)' : 'rgba(92, 82, 70, 0.72)'
        });
      }
    }

    update(dt) {
      // 虛弱（健康低於 60）時動作變慢，最慢約平常的 62%
      if (this.health < 60) dt *= 0.62 + 0.38 * (this.health / 60);
      const sp = SPECIES[this.speciesKey];
      const minX = state.tankLeft + 26;
      const maxX = state.tankRight - 26;
      const waterTop = state.tankTop + (state.tankBottom - state.tankTop) * 0.085;

      this.hunger = Math.max(8, this.hunger - dt * 0.46);
      this.isMidWaterApproach = false;
      if (this.postMealCooldown > 0) this.postMealCooldown = Math.max(0, this.postMealCooldown - dt);
      this.antennaPhase += dt * (this.behavior === 'dash' ? 14 : (this.behavior === 'pelletGraze' || this.behavior === 'seek' ? 5.2 : 3.4));

      const targetYaw = (this.customYaw !== null) ? this.customYaw : (this.facing === 1 ? 0 : Math.PI);
      let diffYaw = targetYaw - this.yaw;
      while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
      while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
      this.yaw += diffYaw * Math.min(1, dt * 10);

      // 游泳一律正著游：離開葉背、流木下緣等倒掛位置一起游，就立刻翻回背朝上（快速翻正，不會側著或倒著游）
      // isMidWaterApproach 在每步開頭會清掉，用上一步結束時記下的 swamLastStep 判斷是否正在游向目標
      const freeSwim = this.behavior === 'swim' || this.behavior === 'dash' || this.swamLastStep === true;
      if (freeSwim) this.isInverted = false;
      const targetRoll = this.isInverted ? Math.PI : 0;
      this.rollAngle += (targetRoll - this.rollAngle) * Math.min(1, dt * (freeSwim ? 18 : 7));
      if (freeSwim && Math.abs(this.rollAngle) < 0.02) this.rollAngle = 0;

      if (this.behavior === 'dash') {
        this.dashTimer -= dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.zDepth += (this.vz || 0) * dt;
        this.vx *= Math.pow(0.08, dt);
        this.vz = (this.vz || 0) * Math.pow(0.08, dt);
        this.vy += 120 * dt;
        this.legPhase += dt * 24;
        this.bodyAngle = this.facing * 0.22;

        if (this.dashTimer <= 0) {
          this.customYaw = null;
          this.homeZ = this.zDepth;
          const caves = state.decorations.filter((d) => d.type === 'cave');
          if (caves.length > 0 && Math.random() < 0.65) {
            const nearestCave = caves.reduce((a, b) => Math.abs(a.x - this.x) < Math.abs(b.x - this.x) ? a : b);
            this.behavior = 'caveHangout';
            this.caveDecorId = nearestCave.id;
            this.cavePart = 'inside';
            this.caveT = 0.35 + Math.random() * 0.3;
            this.caveTargetT = this.caveT;
            this.stateTimer = 7 + Math.random() * 4;
            this.approachTimer = 18;
          } else {
            const glideX = Math.max(minX, Math.min(maxX, this.x + (Math.random() - 0.5) * 130));
            this.startSwimTo(glideX, App.getPerchY(glideX, this.zDepth), this.zDepth, true);
          }
        }
      } else {
        // 計算底棲爬行高度（含自然翻越超白玻璃餵食皿圓弧皿緣並踏入凹底）
        // getPerchY 已內建餵食皿表面（含傾斜、皿緣與內底），翻越皿緣與踏入皿內都以它為準
        const getFeedingWalkY = (wx, wz) => App.getPerchY(wx, wz);

        // 真實米蝦底棲嗅覺機制：絕不追逐下沉中的飼料，亦不在半空巡游（swim）時突然中斷下墜！
        if (this.behavior !== 'seek' && this.behavior !== 'pelletGraze' && this.behavior !== 'swim') {
          this.scentCheckTimer -= dt;
          const hungerLimit = this.speciesKey === 'amano' ? 93 : 90;
          if (this.scentCheckTimer <= 0) {
            this.scentCheckTimer = 1.5 + Math.random() * 2.4;
            const groundY = App.getPerchY(this.x, this.zDepth);
            const heightAboveBottom = groundY - this.y;
            const onHighPerch =
              this.behavior === 'spongeGraze' ||
              (this.behavior === 'caveHangout' && this.cavePart === 'inside') ||
              heightAboveBottom > 44;

            if (this.postMealCooldown <= 0 && this.hunger < hungerLimit && !onHighPerch && state.pellets.length > 0) {
              const trayZ = state.feedingTray.z || 114;
              let chosenPellet = null;
              let bestScore = Infinity;

              for (const p of state.pellets) {
                // 尚未落底穩定或剛入水未滿 1.8 秒的飼料，氣味尚未擴散，米蝦不會察覺
                if (!p.settled || (p.soakTime || 0) < 1.8 || (p.massRemain ?? 1) <= 0.04) continue;

                const feeders = state.shrimps.filter((s) => s !== this && s.targetPellet === p);
                if (feeders.length >= 4) continue;

                const pz = typeof p.z3d === 'number' ? p.z3d : trayZ;
                const flowShiftX = state.flowOn ? -Math.min(38, (p.soakTime || 0) * 1.5) : 0;
                const distXZ = Math.hypot(this.x - (p.x + flowShiftX), (this.zDepth - pz) * 0.85);

                // 氣味隨浸泡時間（1.8s -> 26s）由近而遠緩慢擴散
                const maxScentR = this.hunger < 55 ? 295 : 225;
                const soakProg = Math.min(1, ((p.soakTime || 0) - 1.8) / 24);
                const scentRadius = 42 + (maxScentR - 42) * Math.pow(soakProg, 0.72);
                if (distXZ > scentRadius) continue;

                const noticeProb = (0.34 + (1 - distXZ / scentRadius) * 0.48) * (this.speciesKey === 'amano' ? 1.25 : 1.0);
                if (Math.random() > noticeProb) continue;

                const score = distXZ + feeders.length * 32;
                if (score < bestScore) {
                  bestScore = score;
                  chosenPellet = p;
                }
              }

              if (chosenPellet) {
                const existingAngles = state.shrimps
                  .filter((s) => s !== this && s.targetPellet === chosenPellet)
                  .map((s) => s.feedSlotAngle);
                // 自動挑選圍繞蝦糧最空曠的方位角，形成自然圍食圈
                let bestAngle = Math.random() * Math.PI * 2;
                let maxMinDiff = -1;
                for (let k = 0; k < 8; k++) {
                  const cand = (k / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.32;
                  let minDiff = Math.PI * 2;
                  for (const ea of existingAngles) {
                    const dAng = Math.abs(Math.atan2(Math.sin(cand - ea), Math.cos(cand - ea)));
                    if (dAng < minDiff) minDiff = dAng;
                  }
                  if (minDiff > maxMinDiff) {
                    maxMinDiff = minDiff;
                    bestAngle = cand;
                  }
                }

                this.behavior = 'seek';
                this.targetPellet = chosenPellet;
                this.feedSlotAngle = bestAngle;
                this.mealCreditedThisVisit = false;
                this.nibbleAccum = 0;
                this.woodDecorId = null;
                this.woodTarget = null;
                this.woodUnder = false;
                this.plantTarget = null;
                this.mossDecorId = null;
                this.caveDecorId = null;
                this.isInverted = false;
              }
            }
          }
        }

        if (this.behavior === 'seek') {
          const p = this.targetPellet;
          if (!p || !state.pellets.includes(p) || !p.settled || (p.massRemain ?? 1) <= 0.03) {
            this.targetPellet = null;
            this.customYaw = null;
            this.homeZ = this.zDepth;
            this.behavior = 'graze';
            this.stateTimer = 2.0 + Math.random() * 2.5;
          } else {
            const trayZ = state.feedingTray.z || 114;
            const pz = typeof p.z3d === 'number' ? p.z3d : trayZ;
            const slotR = 5.6 + this.scale * 2.4;
            const goalX = p.x + Math.cos(this.feedSlotAngle) * slotR;
            const goalZ = pz + Math.sin(this.feedSlotAngle) * slotR;

            const curWalkY = getFeedingWalkY(this.x, this.zDepth);
            const heightGap = curWalkY - this.y;

            // 若原先停在低矮莫絲或石稜上，先順勢輕巧落回底床，絕不向上游起追逐！
            if (heightGap > 10) {
              this.y += Math.min(heightGap, sp.speed * 0.85 * dt);
              const dx = goalX - this.x;
              if (Math.abs(dx) > 2) this.facing = dx >= 0 ? 1 : -1;
              this.x += Math.sign(dx) * sp.speed * 0.24 * dt;
              this.bodyAngle = 0.18 * this.facing;
              this.legPhase += dt * 11;
            } else {
              const dx = goalX - this.x;
              const dz = goalZ - this.zDepth;
              const distXZ = Math.hypot(dx, dz);

              if (distXZ < 4.2) {
                this.behavior = 'pelletGraze';
                this.nibbleTimer = 15 + Math.random() * 13;
                this.nibbleCrumbTimer = 1.6 + Math.random() * 2.2;
              } else {
                // 沿底床與白砂河道緩步爬行（間歇微頓嗅探，步態自然從容）
                const paceMod = 0.80 + 0.20 * Math.sin(state.time * 2.4 + this.id * 1.9);
                const crawlSpeed = sp.speed * (this.speciesKey === 'amano' ? 0.80 : 0.62) * paceMod;
                const step = Math.min(distXZ, crawlSpeed * dt);
                const prevY = this.y;

                this.x += (dx / distXZ) * step;
                this.zDepth += (dz / distXZ) * step;
                const nextWalkY = getFeedingWalkY(this.x, this.zDepth);
                this.y += (nextWalkY - this.y) * Math.min(1, dt * 11);

                if (Math.abs(dx) > 1.5) this.facing = dx >= 0 ? 1 : -1;
                this.customYaw = -Math.atan2(dz, dx);
                const slopeY = (this.y - prevY) / Math.max(0.001, step);
                this.bodyAngle = Math.max(-0.38, Math.min(0.38, slopeY * 0.55 * this.facing));
                this.legPhase += dt * 12.5 * paceMod;
              }
            }
          }
        } else if (this.behavior === 'pelletGraze') {
          const p = this.targetPellet;
          const finishSession = !p || !state.pellets.includes(p) || !p.settled || (p.massRemain ?? 1) <= 0.02 || this.nibbleTimer <= 0 || this.hunger >= 98.5;

          if (finishSession) {
            if (!this.mealCreditedThisVisit && this.nibbleAccum >= 4.0) {
              this.mealCreditedThisVisit = true;
              this.mealsEaten += 1;
            }
            this.targetPellet = null;
            this.customYaw = null;
            this.postMealCooldown = 28 + Math.random() * 18;
            this.homeZ = Math.max(
              -(state.halfDepth || 220) * 0.68,
              Math.min((state.halfDepth || 220) * 0.68, this.zDepth + (Math.random() - 0.5) * 90)
            );
            if (this.pendingMolt) {
              this.pendingMolt = false;
              this.triggerMolt();
            } else {
              // 吃飽後沿底床悠哉漫步散開，將剩餘蝦糧留給其他同伴接力享用
              this.behavior = 'walk';
              const leaveDir = Math.random() < 0.5 ? -1 : 1;
              this.targetX = Math.max(minX, Math.min(maxX, this.x + leaveDir * (48 + Math.random() * 95)));
              this.stateTimer = 3.5 + Math.random() * 3.0;
            }
          } else {
            const trayZ = state.feedingTray.z || 114;
            const pz = typeof p.z3d === 'number' ? p.z3d : trayZ;
            const curMassR = Math.max(0.38, Math.pow(Math.max(0, p.massRemain ?? 1), 0.48));
            const slotR = (3.6 * curMassR) + 2.4 + this.scale * 2.1;
            const sway = Math.sin(state.time * 1.3 + this.id * 2.1) * 0.55;
            const goalX = p.x + Math.cos(this.feedSlotAngle) * slotR + sway;
            const goalZ = pz + Math.sin(this.feedSlotAngle) * slotR;
            const walkY = getFeedingWalkY(goalX, goalZ);

            this.x += (goalX - this.x) * Math.min(1, dt * 8);
            this.zDepth += (goalZ - this.zDepth) * Math.min(1, dt * 8);
            this.y += (walkY - this.y) * Math.min(1, dt * 9);

            const toPelletX = p.x - this.x;
            const toPelletZ = pz - this.zDepth;
            if (Math.abs(toPelletX) > 0.4) this.facing = toPelletX >= 0 ? 1 : -1;
            this.customYaw = -Math.atan2(toPelletZ, toPelletX);
            this.bodyAngle = 0.14 * this.facing;
            this.legPhase += dt * 5.2;

            // 真實緩慢啃食速率：單隻米蝦獨享約需近 2 分鐘，3~4 隻圍食亦需細啃 40~50 秒才會吃完一顆！
            const biteRate = this.speciesKey === 'amano' ? 0.0102 : 0.0076;
            const bite = Math.min(p.massRemain ?? 1, biteRate * dt);
            p.massRemain = Math.max(0, (p.massRemain ?? 1) - bite);
            this.hunger = Math.min(100, this.hunger + dt * 2.25);
            // 一整顆蝦糧約讓一隻蝦的營養儲備增加 90（幼蝦吃得少、補得也多）
            this.nutrition = Math.min(100, this.nutrition + bite * (this.growth < 1 ? 120 : 90));
            this.nibbleAccum += dt;
            this.nibbleTimer -= dt;

            if (!this.mealCreditedThisVisit && this.nibbleAccum >= 9.5) {
              this.mealCreditedThisVisit = true;
              this.mealsEaten += 1;
            }

            // 雙螯夾食時偶爾飄起極細微飼料碎屑（溫和克制不刷屏）
            this.nibbleCrumbTimer -= dt;
            if (this.nibbleCrumbTimer <= 0) {
              this.nibbleCrumbTimer = 3.4 + Math.random() * 2.8;
              if (Math.random() < 0.36) App.SoundEngine.playNibble();
              const crumbCount = 1 + (Math.random() < 0.4 ? 1 : 0);
              for (let i = 0; i < crumbCount; i++) {
                state.particles.push({
                  x: (this.x + p.x) * 0.5 + (Math.random() - 0.5) * 3,
                  y: this.y - 1,
                  z: (this.zDepth + pz) * 0.5,
                  vx: (Math.random() - 0.5) * 10,
                  vy: -6 - Math.random() * 9,
                  r: 0.85 + Math.random() * 0.65,
                  life: 0.50,
                  maxLife: 0.50,
                  color: 'rgba(222, 182, 112, 0.72)'
                });
              }
            }
          }
        } else if (this.behavior === 'graze') {
          const perch = App.getPerchY(this.x, this.zDepth);
          const dropGap = perch - this.y;
          if (dropGap > 20) {
            // 若造景搬移或處於懸空位置，自動轉為柔順向前滑翔降落，絕不原地直線下墜！
            const glideX = Math.max(minX, Math.min(maxX, this.x + this.facing * Math.min(95, dropGap * 0.75)));
            this.startSwimTo(glideX, App.getPerchY(glideX, this.zDepth), this.zDepth, true);
          } else {
            const maxStepY = sp.speed * 0.95 * dt;
            this.y += Math.max(-maxStepY, Math.min(maxStepY, dropGap * Math.min(1, dt * 6)));
            this.bodyAngle *= Math.pow(0.05, dt);
            // 網球蝦迎流濾食習性：百合管水流開啟時，停棲原地會逐漸轉向迎著右方來流（+X 方向）張扇濾食
            if (this.speciesKey === 'tennis' && state.flowOn !== false) {
              this.facing = 1;
              if (typeof this.customYaw !== 'number') {
                this.customYaw = ((this.id % 5) - 2) * 0.11;
              }
            }
            this.legPhase += dt * 9;
            this.stateTimer -= dt;
          }
          if (this.behavior === 'graze' && this.stateTimer <= 0) {
            this.approachTimer = 20;
            const caves = state.decorations.filter((d) => d.type === 'cave');
            const mosses = state.decorations.filter((d) => d.type === 'moss' || d.type === 'riccia');
            const decorWoods = state.decorations.filter((d) => d.type === 'wood');
            const hasValleyWoods = Array.isArray(state.valleyWoods) && state.valleyWoods.length > 0;
            const customPlants = state.decorations.filter((d) => d.type === 'plant' || d.type === 'redPlant' || d.type === 'javaFern');
            const hasEpiphytes = Array.isArray(state.epiphytes) && state.epiphytes.length > 0;
            const hasStems = Array.isArray(state.stemClusters) && state.stemClusters.length > 0;
            let roll = Math.random();
            let tennisStay = false;
            if (this.speciesKey === 'tennis') {
              // 網球蝦棲息於急流岩石與流木區：偏好攀上沉木迎流濾食、原地抓附岩塊濾食，偶爾躲入樹洞石縫隱蔽，不鑽細軟莫絲或細葉草
              const tr = Math.random();
              if ((hasValleyWoods || decorWoods.length > 0) && tr < 0.44) roll = 0.20;
              else if (caves.length > 0 && tr < 0.54) {
                const chosenCave = caves[Math.floor(Math.random() * caves.length)];
                this.behavior = 'caveHangout';
                this.caveDecorId = chosenCave.id;
                this.cavePart = 'inside';
                this.isInverted = false;
                this.stateTimer = 7.5 + Math.random() * 6.0;
                return;
              } else if (tr < 0.82) tennisStay = true;
              else if (tr < 0.94) roll = 0.93;
              else roll = 0.97;
            }

            if (tennisStay) {
              this.stateTimer = 6.5 + Math.random() * 7.5;
              // 水流開啟時，網球蝦會自動轉身面向水流來向（百合管由右向左出水，迎流即朝向 +X 右上方）
              if (state.flowOn !== false) {
                this.facing = 1;
                this.customYaw = (Math.random() - 0.5) * 0.36;
              }
            } else if (roll < 0.09) {
              this.behavior = 'spongeGraze';
              const angles = [Math.PI * 0.95, Math.PI * 0.72, Math.PI * 0.5, Math.PI * 0.25, 0.08];
              this.spongeAngle = angles[Math.floor(Math.random() * angles.length)];
              this.spongeT = 0.22 + Math.random() * 0.56;
              this.spongeTargetT = 0.20 + Math.random() * 0.60;
              this.isInverted = false;
              this.stateTimer = 8.5 + Math.random() * 5.0;
            } else if ((hasValleyWoods || decorWoods.length > 0) && roll < 0.36) {
              // 真正爬上 3D 主景杜鵑沉木枝幹往上爬，或倒掛在懸空橫枝下緣刷藻！
              this.behavior = 'woodClimb';
              if (hasValleyWoods && (decorWoods.length === 0 || Math.random() < 0.78)) {
                const wIdx = Math.floor(Math.random() * state.valleyWoods.length);
                const bRoll = Math.random();
                const branchKey = bRoll < 0.44 ? 'main' : (bRoll < 0.80 ? 'reach' : (bRoll < 0.92 ? 'root' : 'sky'));
                this.woodTarget = { kind: 'valley', woodIdx: wIdx, branchKey };
                this.woodDecorId = null;
                this.woodPart = branchKey;
                // 懸空橫枝 reach 與斜主幹支援「倒掛在沉木枝幹下緣刷藻」
                this.woodUnder = (branchKey === 'reach') ? (Math.random() < 0.52) : (branchKey === 'main' && Math.random() < 0.28);
                this.woodT = 0.14 + Math.random() * 0.26;
                this.woodTargetT = 0.54 + Math.random() * 0.26;
              } else {
                const chosen = decorWoods[Math.floor(Math.random() * decorWoods.length)];
                this.woodTarget = { kind: 'decor', decorId: chosen.id };
                this.woodDecorId = chosen.id;
                const partRoll = Math.random();
                if (partRoll < 0.44) {
                  this.woodPart = 'main';
                  this.woodUnder = Math.random() < 0.30;
                  this.woodT = 0.14 + Math.random() * 0.22;
                  this.woodTargetT = 0.52 + Math.random() * 0.36;
                } else if (partRoll < 0.74) {
                  this.woodPart = 'fork';
                  this.woodUnder = false;
                  this.woodT = 0.15;
                  this.woodTargetT = 0.84;
                } else {
                  this.woodPart = 'mossHang';
                  this.woodUnder = true;
                  this.mossIdx = Math.floor(Math.random() * 3);
                  this.woodT = 0.5;
                  this.woodTargetT = 0.5;
                }
              }
              this.isInverted = false;
              this.stateTimer = 9.5 + Math.random() * 6.5;
            } else if (mosses.length > 0 && roll < 0.58) {
              // 聖誕莫絲叢與鹿角苔草球：支援爬坡、探頭與「倒掛在莫絲球下緣刷藻 (underHang)」！
              const chosen = mosses[Math.floor(Math.random() * mosses.length)];
              this.behavior = 'mossSwarm';
              this.mossDecorId = chosen.id;
              const poses = ['climbUp', 'underHang', 'headDown', 'peekFront', 'crownRest'];
              this.mossPose = poses[Math.floor(Math.random() * poses.length)];
              this.mossU = 0.22 + Math.random() * (Math.PI - 0.44);
              this.mossV = this.mossPose === 'underHang' ? (0.08 + Math.random() * 0.28) : (0.18 + Math.random() * 0.72);
              this.mossTargetU = 0.22 + Math.random() * (Math.PI - 0.44);
              this.mossTargetV = this.mossPose === 'underHang' ? (0.08 + Math.random() * 0.28) : (0.22 + Math.random() * 0.72);
              this.isInverted = false;
              this.stateTimer = 9.0 + Math.random() * 6.5;
            } else if ((customPlants.length > 0 || hasEpiphytes || hasStems || state.plants.length > 0) && roll < 0.82) {
              // 水草葉片與小榕／鐵皇冠／紅宮廷：支援正爬與「倒掛在水草葉背刷藻」！
              this.behavior = 'plantClimb';
              const pRoll = Math.random();
              if (hasEpiphytes && pRoll < 0.28) {
                const eIdx = Math.floor(Math.random() * state.epiphytes.length);
                this.plantTarget = { kind: 'epiphyte', idx: eIdx, leafIdx: Math.floor(Math.random() * 7) };
              } else if (customPlants.length > 0 && pRoll < 0.72) {
                const cp = customPlants[Math.floor(Math.random() * customPlants.length)];
                const maxB = cp.type === 'javaFern' ? 18 : 9;
                this.plantTarget = { kind: 'decor', decorId: cp.id, bladeIdx: Math.floor(Math.random() * maxB) };
              } else if (hasStems && pRoll < 0.90) {
                const ci = Math.floor(Math.random() * state.stemClusters.length);
                const si = Math.floor(Math.random() * Math.max(1, state.stemClusters[ci].count));
                this.plantTarget = { kind: 'stem', ci, si };
              } else {
                this.plantTarget = { kind: 'bg', idx: Math.floor(Math.random() * Math.max(1, state.plants.length)) };
              }
              this.plantT = 0.30 + Math.random() * 0.32;
              this.plantTargetT = 0.52 + Math.random() * 0.32;
              this.isInverted = Math.random() < 0.46;
              this.stateTimer = 8.0 + Math.random() * 5.5;
            } else if (caves.length > 0 && roll < 0.90) {
              const chosen = caves[Math.floor(Math.random() * caves.length)];
              this.behavior = 'caveHangout';
              this.caveDecorId = chosen.id;
              this.cavePart = Math.random() < 0.45 ? 'inside' : 'roof';
              this.caveT = 0.28 + Math.random() * 0.44;
              this.caveTargetT = 0.24 + Math.random() * 0.52;
              this.isInverted = false;
              this.stateTimer = 8.0 + Math.random() * 5.0;
            } else if (roll < 0.96) {
              this.behavior = 'walk';
              this.isInverted = false;
              this.homeZ = (Math.random() - 0.5) * Math.max(120, (state.tankDepth || 440) * 0.74);
              this.targetX = Math.max(minX, Math.min(maxX, this.x + (Math.random() - 0.5) * 240));
              this.stateTimer = 3 + Math.random() * 3;
            } else {
              const nextZ = (Math.random() - 0.5) * Math.max(120, (state.tankDepth || 440) * 0.68);
              const nextX = minX + Math.random() * Math.max(80, maxX - minX);
              const nextY = Math.max(
                waterTop + 30,
                Math.min(
                  App.getPerchY(nextX, nextZ) - 22,
                  state.tankTop + (state.tankBottom - state.tankTop) * (0.34 + Math.random() * 0.40)
                )
              );
              this.startSwimTo(nextX, nextY, nextZ, false);
            }
          }
        } else if (this.behavior === 'spongeGraze') {
          if (this.stateTimer <= 0 || this.approachTimer <= 0) {
            const tx = Math.max(minX, Math.min(maxX, this.x - 55 - Math.random() * 145));
            this.startSwimTo(tx, App.getPerchY(tx, this.homeZ), this.homeZ, true);
          } else {
            const pt = App.getLilyGuardPoint(this.spongeAngle, this.spongeT);
            const dist = Math.hypot(pt.x - this.x, pt.y - this.y, (pt.z - this.zDepth) * 0.65);
            if (dist > 18) {
              this.isMidWaterApproach = true;
              this.customYaw = -Math.atan2(pt.z - this.zDepth, pt.x - this.x);
              const dx = pt.x - this.x, dy = pt.y - this.y, dz = pt.z - this.zDepth;
              if (Math.abs(dx) > 3) this.facing = dx > 0 ? 1 : -1;
              this.x += (dx / dist) * sp.speed * 1.15 * dt;
              this.y += (dy / dist) * sp.speed * 1.15 * dt;
              this.zDepth += (dz / dist) * sp.speed * 1.15 * dt;
              this.bodyAngle = Math.atan2(dy, Math.abs(dx) + 20) * 0.45 * this.facing;
              this.legPhase += dt * 16;
              this.approachTimer -= dt;
            } else {
              const diffT = this.spongeTargetT - this.spongeT;
              if (Math.abs(diffT) < 0.025) {
                this.legPhase += dt * 12;
                this.hunger = Math.min(100, this.hunger + dt * 1.6);
                if (Math.random() < dt * 0.48) this.spongeTargetT = 0.18 + Math.random() * 0.64;
              } else {
                this.spongeT += Math.sign(diffT) * 0.14 * dt;
                this.legPhase += dt * 15;
              }
              const cur = App.getLilyGuardPoint(this.spongeAngle, this.spongeT);
              this.x += (cur.x - this.x) * Math.min(1, dt * 10);
              this.y += (cur.y - this.y) * Math.min(1, dt * 10);
              this.zDepth += (cur.z - this.zDepth) * Math.min(1, dt * 6);
              this.facing = Math.cos(this.spongeAngle) <= 0 ? 1 : -1;
              this.customYaw = this.facing === 1 ? 0.35 : (Math.PI - 0.35);
              this.bodyAngle = diffT < 0 ? -1.12 : 1.05;
              this.stateTimer -= dt;
            }
          }
        } else if (this.behavior === 'caveHangout') {
          const cave = state.decorations.find((d) => d.id === this.caveDecorId && d.type === 'cave');
          if (!cave || state.draggingDecorId === cave.id || this.stateTimer <= 0 || this.approachTimer <= 0) {
            this.caveDecorId = null;
            const tx = Math.max(minX, Math.min(maxX, this.x + (Math.random() - 0.5) * 110));
            this.startSwimTo(tx, App.getPerchY(tx, this.homeZ), this.homeZ, true);
          } else {
            const pt = App.getMossCavePoint(cave, this.cavePart, this.caveT);
            const dist = Math.hypot(pt.x - this.x, pt.y - this.y, (pt.z - this.zDepth) * 0.65);
            if (dist > 18) {
              this.isMidWaterApproach = true;
              this.customYaw = -Math.atan2(pt.z - this.zDepth, pt.x - this.x);
              const dx = pt.x - this.x, dy = pt.y - this.y, dz = pt.z - this.zDepth;
              if (Math.abs(dx) > 3) this.facing = dx > 0 ? 1 : -1;
              this.x += (dx / dist) * sp.speed * 1.12 * dt;
              this.y += (dy / dist) * sp.speed * 1.12 * dt;
              this.zDepth += (dz / dist) * sp.speed * 1.12 * dt;
              this.bodyAngle = Math.atan2(dy, Math.abs(dx) + 20) * 0.45 * this.facing;
              this.legPhase += dt * 15;
              this.approachTimer -= dt;
            } else if (this.cavePart === 'inside') {
              this.x += (pt.x - this.x) * Math.min(1, dt * 8);
              this.y += (pt.y - this.y) * Math.min(1, dt * 8);
              this.zDepth += (pt.z - this.zDepth) * Math.min(1, dt * 6);
              this.customYaw = this.facing === 1 ? 0.72 : (Math.PI - 0.72);
              this.bodyAngle *= Math.pow(0.05, dt);
              this.legPhase += dt * 7;
              this.stateTimer -= dt;
            } else {
              const diffT = this.caveTargetT - this.caveT;
              if (Math.abs(diffT) < 0.025) {
                this.legPhase += dt * 10;
                if (Math.random() < dt * 0.48) this.caveTargetT = 0.22 + Math.random() * 0.56;
              } else {
                const dirT = Math.sign(diffT);
                this.caveT += dirT * 0.14 * dt;
                this.facing = dirT > 0 ? 1 : -1;
                this.legPhase += dt * 13;
              }
              const cur = App.getMossCavePoint(cave, 'roof', this.caveT);
              this.x += (cur.x - this.x) * Math.min(1, dt * 10);
              this.y += (cur.y - this.y) * Math.min(1, dt * 10);
              this.zDepth += (cur.z - this.zDepth) * Math.min(1, dt * 6);
              this.customYaw = null;
              this.bodyAngle = cur.slope * (this.facing === 1 ? -1 : 1);
              this.stateTimer -= dt;
            }
          }
        } else if (this.behavior === 'mossSwarm') {
          const moss = state.decorations.find((d) => d.id === this.mossDecorId && (d.type === 'moss' || d.type === 'riccia'));
          if (!moss || state.draggingDecorId === moss.id || this.stateTimer <= 0 || this.approachTimer <= 0) {
            this.mossDecorId = null;
            const tx = Math.max(minX, Math.min(maxX, this.x + (Math.random() - 0.5) * 120));
            this.startSwimTo(tx, App.getPerchY(tx, this.zDepth), this.zDepth, true);
          } else {
            const isUnder = this.mossPose === 'underHang';
            const zBias = this.mossPose === 'peekFront' ? 20 : (this.mossPose === 'crownRest' ? 14 : 17);
            const pt = App.getMossMoundPoint(moss, this.mossU, this.mossV, zBias, isUnder);
            const dist3D = Math.hypot(pt.x - this.x, pt.y - this.y, (pt.z - this.zDepth) * 0.65);
            if (dist3D > 20) {
              this.isMidWaterApproach = true;
              this.isInverted = false;
              const dx = pt.x - this.x, dy = pt.y - this.y, dz = pt.z - this.zDepth;
              if (Math.abs(dx) > 3) this.facing = dx > 0 ? 1 : -1;
              this.customYaw = -Math.atan2(dz, dx);
              this.x += (dx / dist3D) * sp.speed * 1.12 * dt;
              this.y += (dy / dist3D) * sp.speed * 1.12 * dt;
              this.zDepth += (dz / dist3D) * sp.speed * 1.12 * dt;
              this.bodyAngle = Math.atan2(dy, Math.abs(dx) + 20) * 0.45 * this.facing;
              this.legPhase += dt * 16;
              this.approachTimer -= dt;
            } else {
              this.isInverted = isUnder;
              const du = this.mossTargetU - this.mossU, dv = this.mossTargetV - this.mossV;
              if (Math.hypot(du, dv) < 0.08) {
                this.legPhase += dt * 10;
                this.hunger = Math.min(100, this.hunger + dt * 0.9);
                if (Math.random() < dt * 0.42) {
                  const poses = ['climbUp', 'underHang', 'headDown', 'peekFront', 'crownRest'];
                  this.mossPose = poses[Math.floor(Math.random() * poses.length)];
                  this.mossTargetU = 0.22 + Math.random() * (Math.PI - 0.44);
                  this.mossTargetV = this.mossPose === 'underHang' ? (0.08 + Math.random() * 0.28) : (0.18 + Math.random() * 0.74);
                }
              } else {
                const step = 0.24 * dt, len = Math.hypot(du, dv);
                this.mossU += (du / len) * step;
                this.mossV += (dv / len) * step;
                this.facing = du < 0 ? 1 : -1;
                this.legPhase += dt * 13.5;
              }
              const cur = App.getMossMoundPoint(moss, this.mossU, this.mossV, zBias, this.mossPose === 'underHang');
              this.x += (cur.x - this.x) * Math.min(1, dt * 10);
              this.y += (cur.y - this.y) * Math.min(1, dt * 10);
              this.zDepth += (cur.z - this.zDepth) * Math.min(1, dt * 7);

              if (this.mossPose === 'underHang') {
                // 倒掛於莫絲球／鹿角苔球下緣，沿球面切線方向以雙螯快速刷食微藻
                const tangX = -Math.sin(this.mossU) * (this.facing === 1 ? -1 : 1);
                const tangZ = Math.cos(this.mossU) * 0.65 * (this.facing === 1 ? -1 : 1);
                this.customYaw = -Math.atan2(tangZ, tangX);
                this.bodyAngle = Math.sin(state.time * 2.0 + this.id) * 0.14 * this.facing;
              } else if (this.mossPose === 'climbUp') {
                this.customYaw = this.facing === 1 ? -0.35 : (Math.PI + 0.35);
                this.bodyAngle = -0.68;
              } else if (this.mossPose === 'headDown') {
                this.customYaw = this.facing === 1 ? 0.42 : (Math.PI - 0.42);
                this.bodyAngle = 0.64;
              } else if (this.mossPose === 'peekFront') {
                this.customYaw = this.facing === 1 ? 0.85 : (Math.PI - 0.85);
                this.bodyAngle = 0.18;
              } else {
                this.customYaw = this.facing === 1 ? 0.25 : (Math.PI - 0.25);
                this.bodyAngle = Math.sin(state.time * 2 + this.id) * 0.12;
              }
              this.stateTimer -= dt;
            }
          }
        } else if (this.behavior === 'woodClimb') {
          let pt = null;
          let invalidWood = false;
          if (this.woodTarget && this.woodTarget.kind === 'valley') {
            pt = App.getValleyWoodBranchPoint(this.woodTarget.woodIdx, this.woodTarget.branchKey, this.woodT, this.woodUnder);
            if (!pt) invalidWood = true;
          } else {
            const wood = state.decorations.find((d) => d.id === this.woodDecorId && d.type === 'wood');
            if (!wood || state.draggingDecorId === wood.id) invalidWood = true;
            else pt = App.getWoodSurfacePoint(wood, this.woodT, this.woodPart, this.mossIdx, this.woodUnder);
          }

          if (invalidWood || !pt || this.stateTimer <= 0 || this.approachTimer <= 0) {
            this.woodDecorId = null;
            this.woodTarget = null;
            this.woodUnder = false;
            const tx = Math.max(minX, Math.min(maxX, this.x + (Math.random() - 0.5) * 125));
            this.startSwimTo(tx, App.getPerchY(tx, this.zDepth), this.zDepth, true);
          } else {
            const distToBranch = Math.hypot(pt.x - this.x, pt.y - this.y, (pt.z - this.zDepth) * 0.72);
            if (distToBranch > 19) {
              this.isMidWaterApproach = true;
              this.isInverted = false;
              this.customYaw = -Math.atan2(pt.z - this.zDepth, pt.x - this.x);
              const dx = pt.x - this.x, dy = pt.y - this.y, dz = pt.z - this.zDepth;
              if (Math.abs(dx) > 2) this.facing = dx > 0 ? 1 : -1;
              this.x += (dx / distToBranch) * sp.speed * 1.12 * dt;
              this.y += (dy / distToBranch) * sp.speed * 1.12 * dt;
              this.zDepth += (dz / distToBranch) * sp.speed * 1.12 * dt;
              this.bodyAngle = Math.atan2(dy, Math.abs(dx) + 20) * 0.45 * this.facing;
              this.legPhase += dt * 16;
              this.approachTimer -= dt;
            } else if (this.woodPart === 'mossHang') {
              this.isInverted = true;
              this.customYaw = null;
              this.x += (pt.x - this.x) * Math.min(1, dt * 10);
              this.y += (pt.y - this.y) * Math.min(1, dt * 10);
              this.zDepth += (pt.z - this.zDepth) * Math.min(1, dt * 7);
              this.bodyAngle = Math.sin(state.time * 2.2 + this.id) * 0.10;
              this.legPhase += dt * 10;
              this.hunger = Math.min(100, this.hunger + dt * 0.9);
              this.stateTimer -= dt;
            } else {
              // 真正沿 3D 沉木枝幹切線方向往上攀爬（或倒掛在枝幹下緣漫步刷藻）！
              this.isInverted = Boolean(pt.underSide);
              const diffT = this.woodTargetT - this.woodT;
              let moveSign = 1;
              if (Math.abs(diffT) < 0.022) {
                this.legPhase += dt * 9;
                this.hunger = Math.min(100, this.hunger + dt * 0.95);
                if (Math.random() < dt * 0.48) {
                  this.woodTargetT = 0.14 + Math.random() * 0.68;
                }
              } else {
                moveSign = Math.sign(diffT);
                this.woodT += moveSign * 0.105 * dt;
                this.legPhase += dt * 13.5;
              }
              const curPt = (this.woodTarget && this.woodTarget.kind === 'valley')
                ? App.getValleyWoodBranchPoint(this.woodTarget.woodIdx, this.woodTarget.branchKey, this.woodT, this.woodUnder)
                : App.getWoodSurfacePoint(state.decorations.find((d) => d.id === this.woodDecorId), this.woodT, this.woodPart, this.mossIdx, this.woodUnder);

              if (curPt) {
                this.x += (curPt.x - this.x) * Math.min(1, dt * 12);
                this.y += (curPt.y - this.y) * Math.min(1, dt * 12);
                this.zDepth += (curPt.z - this.zDepth) * Math.min(1, dt * 8);

                const dirSign = Math.abs(diffT) < 0.022 ? (this.woodTargetT >= 0.45 ? 1 : -1) : moveSign;
                const vx3 = curPt.tx * dirSign;
                const vy2 = curPt.ty * dirSign;
                const vz3 = curPt.tz * dirSign;
                if (Math.abs(vx3) > 0.2) this.facing = vx3 >= 0 ? 1 : -1;
                this.customYaw = -Math.atan2(vz3, vx3);
                const hLen = Math.max(1, Math.hypot(vx3, vz3));
                const pitchAngle = Math.atan2(vy2, hLen);
                this.bodyAngle = Math.max(-0.92, Math.min(0.92, pitchAngle * 0.88 * this.facing));
              }
              this.stateTimer -= dt;
            }
          }
        } else if (this.behavior === 'plantClimb') {
          const leafPt = this.plantTarget ? App.getPlantLeafPoint(this.plantTarget, this.plantT, this.isInverted) : null;
          const isDraggedDecor = this.plantTarget && this.plantTarget.kind === 'decor' && state.draggingDecorId === this.plantTarget.decorId;
          if (!leafPt || isDraggedDecor || this.stateTimer <= 0 || this.approachTimer <= 0) {
            this.plantTarget = null;
            const tx = Math.max(minX, Math.min(maxX, this.x + (Math.random() - 0.5) * 115));
            this.startSwimTo(tx, App.getPerchY(tx, this.zDepth), this.zDepth, true);
          } else {
            const distToLeaf = Math.hypot(leafPt.x - this.x, leafPt.y - this.y, (leafPt.z - this.zDepth) * 0.72);
            if (distToLeaf > 19) {
              this.isMidWaterApproach = true;
              const dx = leafPt.x - this.x, dy = leafPt.y - this.y, dz = leafPt.z - this.zDepth;
              if (Math.abs(dx) > 2) this.facing = dx > 0 ? 1 : -1;
              this.customYaw = -Math.atan2(dz, dx);
              this.x += (dx / distToLeaf) * sp.speed * 1.12 * dt;
              this.y += (dy / distToLeaf) * sp.speed * 1.12 * dt;
              this.zDepth += (dz / distToLeaf) * sp.speed * 1.12 * dt;
              this.bodyAngle = Math.atan2(dy, Math.abs(dx) + 20) * 0.45 * this.facing;
              this.legPhase += dt * 16;
              this.approachTimer -= dt;
            } else {
              const diffT = this.plantTargetT - this.plantT;
              let dirSign = 1;
              if (Math.abs(diffT) < 0.025) {
                this.legPhase += dt * 9.5;
                this.hunger = Math.min(100, this.hunger + dt * 0.9);
                if (Math.random() < dt * 0.42) {
                  this.isInverted = Math.random() < 0.48;
                  this.plantTargetT = 0.26 + Math.random() * 0.56;
                }
              } else {
                dirSign = Math.sign(diffT);
                this.plantT += dirSign * 0.11 * dt;
                this.legPhase += dt * 13;
              }
              const curLeaf = App.getPlantLeafPoint(this.plantTarget, this.plantT, this.isInverted);
              if (curLeaf) {
                this.x += (curLeaf.x - this.x) * Math.min(1, dt * 13);
                this.y += (curLeaf.y - this.y) * Math.min(1, dt * 13);
                this.zDepth += (curLeaf.z - this.zDepth) * Math.min(1, dt * 8);

                const orientSign = Math.abs(diffT) < 0.025 ? 1 : dirSign;
                const ldx = (curLeaf.dx || 1) * orientSign;
                const ldy = (curLeaf.dy || 0) * orientSign;
                const ldz = (curLeaf.dz || 0) * orientSign;
                if (Math.abs(ldx) > 0.5) this.facing = ldx >= 0 ? 1 : -1;
                if (Math.hypot(ldx, ldz) > 1.5) {
                  this.customYaw = -Math.atan2(ldz, ldx);
                } else {
                  this.customYaw = null;
                }
                const leafTilt = Math.atan2(ldy, Math.max(14, Math.hypot(ldx, ldz)));
                this.bodyAngle = Math.max(-0.95, Math.min(0.95, leafTilt * 0.82 * this.facing));
              }
              this.stateTimer -= dt;
            }
          }
        } else if (this.behavior === 'walk') {
          const dx = this.targetX - this.x;
          if (Math.abs(dx) < 8 || this.stateTimer <= 0) {
            this.behavior = 'graze';
            this.stateTimer = 2.2 + Math.random() * 3.5;
          } else {
            this.facing = dx > 0 ? 1 : -1;
            const dir = Math.sign(dx);
            this.x += dir * sp.speed * 0.72 * dt;
            const targetPerch = App.getPerchY(this.x, this.zDepth);
            const dy = targetPerch - this.y;
            if (dy > 20) {
              // 走出高聳青龍石斷崖邊緣時，展開羽毛泳足優雅向前滑翔降落，絕不瞬間急墜！
              const glideX = Math.max(minX, Math.min(maxX, this.x + dir * Math.min(90, dy * 0.80)));
              this.startSwimTo(glideX, App.getPerchY(glideX, this.zDepth), this.zDepth, true);
            } else {
              const maxStepY = sp.speed * 0.95 * dt;
              this.y += Math.max(-maxStepY, Math.min(maxStepY, dy * Math.min(1, dt * 7)));
              this.bodyAngle = Math.max(-0.35, Math.min(0.35, dy * 0.03 * this.facing));
              this.legPhase += dt * 13;
              this.stateTimer -= dt;
            }
          }
        } else if (this.behavior === 'swim') {
          const dx = this.targetX - this.x;
          const dy = this.targetY - this.y;
          const dz = this.homeZ - this.zDepth;
          const dist3D = Math.hypot(dx, dy, dz * 0.75);
          const curPerchY = App.getPerchY(this.x, this.zDepth);
          const altitude = curPerchY - this.y;

          this.stateTimer -= dt;

          if (dist3D < 13 || this.stateTimer <= 0) {
            if (altitude > 9) {
              // 仍在水中上層時絕不強制切換為 graze 暴跌！改為向前方自然斜向滑翔降落至底床／石面
              const spanX = Math.max(24, Math.min(125, altitude * 0.78));
              let landX = this.x + this.facing * spanX;
              if (landX < minX + 12 || landX > maxX - 12) {
                this.facing = -this.facing;
                landX = Math.max(minX, Math.min(maxX, this.x + this.facing * spanX));
              }
              this.swimLanding = true;
              this.targetX = landX;
              this.targetY = App.getPerchY(landX, this.zDepth);
              this.homeZ = this.zDepth;
              const glideDist = Math.hypot(this.targetX - this.x, this.targetY - this.y);
              this.stateTimer = Math.max(3.5, glideDist / Math.max(20, sp.speed * 0.95) + 2.5);
            } else {
              this.swimLanding = false;
              this.customYaw = null;
              this.behavior = 'graze';
              this.stateTimer = 2.2 + Math.random() * 3.5;
            }
          } else if (dist3D >= 1.5) {
            if (Math.abs(dx) > 3) this.facing = dx > 0 ? 1 : -1;
            const horizDist = Math.hypot(dx, dz);
            if (horizDist > 6) {
              this.customYaw = -Math.atan2(dz, dx);
            } else {
              this.customYaw = null;
            }
            const swimSpeed = sp.speed * (this.swimLanding ? 1.02 : 1.14);
            const flowPush = state.flowOn ? -6.5 : 0;
            const bobY = this.swimLanding ? 0 : Math.sin(state.time * 3.8 + this.id) * 4.5;

            this.x += ((dx / dist3D) * swimSpeed + flowPush * 0.22) * dt;
            this.y += ((dy / dist3D) * swimSpeed + bobY) * dt;
            this.zDepth += (dz / dist3D) * swimSpeed * dt;
            this.legPhase += dt * 17;
            this.bodyAngle = Math.atan2(dy, Math.max(18, horizDist)) * 0.46 * this.facing;
          }
        }
      }

      if (
        this.behavior !== 'dash' &&
        this.behavior !== 'swim' &&
        this.behavior !== 'seek' &&
        this.behavior !== 'pelletGraze' &&
        this.behavior !== 'woodClimb' &&
        this.behavior !== 'plantClimb' &&
        this.behavior !== 'mossSwarm' &&
        this.behavior !== 'caveHangout' &&
        this.behavior !== 'spongeGraze'
      ) {
        this.zDepth += (this.homeZ - this.zDepth) * Math.min(1, dt * 2.5);
      }

      if (this.x < minX) {
        this.x = minX;
        this.facing = 1;
        this.vx = Math.abs(this.vx) * 0.4;
      } else if (this.x > maxX) {
        this.x = maxX;
        this.facing = -1;
        this.vx = -Math.abs(this.vx) * 0.4;
      }

      const maxBottom = App.getSubstrateY(this.x, this.zDepth) - 2;
      if (this.y < waterTop) {
        this.y = waterTop;
        this.vy = Math.abs(this.vy) * 0.3;
      } else if (this.y > maxBottom) {
        this.y = maxBottom;
        this.vy = 0;
      }

      // 游向流木、莫絲、水草、網筒途中也算游泳：維持背朝上，抵達後才依位置倒掛
      if (this.isMidWaterApproach) this.isInverted = false;
      this.swamLastStep = this.isMidWaterApproach || this.behavior === 'swim' || this.behavior === 'dash';
    }
  }

  App.Shrimp = Shrimp;

  App.spawnInitialShrimps = function spawnInitialShrimps() {
    state.shrimps = [];
    state.nextShrimpId = 1;
    const starterDefs = [
      { speciesKey: 'cherry',     gender: 'F' },
      { speciesKey: 'greenJade',  gender: 'F' },
      { speciesKey: 'crystal',    gender: 'F', crystalGrade: 'hinomaru' },
      { speciesKey: 'cherry',     gender: 'M' },
      { speciesKey: 'greenJade',  gender: 'M' },
      { speciesKey: 'crystal',    gender: 'M', crystalGrade: 'mosura' },
      { speciesKey: 'blueVelvet', gender: 'F' },
      { speciesKey: 'blueVelvet', gender: 'M' },
      { speciesKey: 'crystal',    gender: 'F', crystalGrade: 'tiger' },
      { speciesKey: 'golden',     gender: 'F' },
      { speciesKey: 'amano',      gender: 'F' },
      { speciesKey: 'wild',       gender: 'F' }
    ];

    const tl = state.tankLeft;
    const tw = state.tankRight - state.tankLeft;
    const firstCave = state.decorations.find((d) => d.type === 'cave');
    const mossDecors = state.decorations.filter((d) => d.type === 'moss');
    const firstMoss = mossDecors[0];
    const secondMoss = mossDecors[1] || firstMoss;
    const firstRiccia = state.decorations.find((d) => d.type === 'riccia');
    const firstFern = state.decorations.find((d) => d.type === 'javaFern');
    const firstRed = state.decorations.find((d) => d.type === 'redPlant');
    const frontRock = state.rocks.find((r) => r.z > 0) || state.rocks[0];
    const hasValleyWoods = Array.isArray(state.valleyWoods) && state.valleyWoods.length > 0;

    const hz = state.halfDepth || 220;
    const trayZ = state.feedingTray.z || Math.round(hz * 0.52);
    starterDefs.forEach((def, idx) => {
      let zInit = idx === 2 ? trayZ : (idx === 4 ? Math.round(hz * 0.26) : Math.round(((idx % 5) - 2) * (hz * 0.28)));
      let x = idx === 2 ? App.getSandRiverCenter(trayZ) - 12
        : (idx === 4 ? App.getSandRiverCenter(zInit) + 10
        : (tl + tw * (0.14 + (idx / starterDefs.length) * 0.72)));
      // 綠翡翠母蝦停棲於前景岩石上
      if (idx === 1 && frontRock) {
        x = frontRock.x;
        zInit = frontRock.z;
      }
      const sh = new Shrimp({
        speciesKey: def.speciesKey,
        gender: def.gender,
        crystalGrade: def.crystalGrade,
        x,
        zDepth: zInit,
        y: App.getPerchY(x, zInit)
      });

      if (firstMoss && (idx === 0 || idx === 3)) {
        // 抱卵極火玫瑰母蝦與公蝦停棲於橫展聖誕莫絲羽枝上
        sh.behavior = 'mossSwarm';
        sh.mossDecorId = firstMoss.id;
        sh.mossU = idx === 0 ? 1.48 : 2.15;
        sh.mossV = idx === 0 ? 0.62 : 0.22;
        sh.mossTargetU = sh.mossU + 0.28;
        sh.mossTargetV = idx === 3 ? 0.35 : 0.72;
        sh.mossPose = idx === 0 ? 'headDown' : 'peekFront';
        sh.facing = idx === 0 ? 1 : -1;
        const pt = App.getMossMoundPoint(firstMoss, sh.mossU, sh.mossV, 18, false);
        sh.x = pt.x; sh.y = pt.y; sh.zDepth = pt.z;
        sh.stateTimer = 14;
      } else if (idx === 6 && (firstRiccia || secondMoss)) {
        // 藍絲絨米蝦倒掛於鹿角苔草球／莫絲球懸垂下緣刷食微藻！
        const hangTarget = firstRiccia || secondMoss;
        sh.behavior = 'mossSwarm';
        sh.mossDecorId = hangTarget.id;
        sh.mossU = 1.42;
        sh.mossV = 0.16;
        sh.mossTargetU = 1.85;
        sh.mossTargetV = 0.24;
        sh.mossPose = 'underHang';
        sh.isInverted = true;
        sh.rollAngle = Math.PI;
        const pt = App.getMossMoundPoint(hangTarget, sh.mossU, sh.mossV, 16, true);
        sh.x = pt.x; sh.y = pt.y; sh.zDepth = pt.z;
        sh.stateTimer = 15;
      } else if (hasValleyWoods && (idx === 10 || idx === 11)) {
        // 大和藻蝦沿左側 3D 杜鵑沉木主幹往上攀爬，原生黑殼蝦倒掛於右側沉木懸空橫枝下緣刷藻！
        const wIdx = idx === 10 ? 0 : Math.min(1, state.valleyWoods.length - 1);
        const bKey = idx === 10 ? 'main' : 'reach';
        const isUnder = idx === 11;
        sh.behavior = 'woodClimb';
        sh.woodTarget = { kind: 'valley', woodIdx: wIdx, branchKey: bKey };
        sh.woodPart = bKey;
        sh.woodUnder = isUnder;
        sh.isInverted = isUnder;
        sh.rollAngle = isUnder ? Math.PI : 0;
        sh.woodT = idx === 10 ? 0.30 : 0.44;
        sh.woodTargetT = idx === 10 ? 0.68 : 0.78;
        const pt = App.getValleyWoodBranchPoint(wIdx, bKey, sh.woodT, isUnder);
        if (pt) {
          sh.x = pt.x; sh.y = pt.y; sh.zDepth = pt.z;
          sh.facing = pt.tx >= 0 ? 1 : -1;
          sh.yaw = -Math.atan2(pt.tz, pt.tx);
          sh.customYaw = sh.yaw;
        }
        sh.stateTimer = 16;
      } else if (idx === 5 && (firstFern || firstRed)) {
        // 純白皇冠水晶蝦倒掛於鹿角鐵皇冠／紅宮廷葉背刷藻！
        const targetPlant = firstFern || firstRed;
        sh.behavior = 'plantClimb';
        sh.plantTarget = { kind: 'decor', decorId: targetPlant.id, bladeIdx: firstFern ? 8 : 4 };
        sh.plantT = 0.56;
        sh.plantTargetT = 0.76;
        sh.isInverted = true;
        sh.rollAngle = Math.PI;
        const pt = App.getPlantLeafPoint(sh.plantTarget, sh.plantT, true);
        if (pt) { sh.x = pt.x; sh.y = pt.y; sh.zDepth = pt.z; }
        sh.stateTimer = 13;
      } else if (idx === 7 && firstCave) {
        sh.behavior = 'caveHangout';
        sh.caveDecorId = firstCave.id;
        sh.cavePart = 'roof';
        sh.caveT = 0.48;
        sh.caveTargetT = 0.74;
        const pt = App.getMossCavePoint(firstCave, 'roof', 0.48);
        sh.x = pt.x; sh.y = pt.y; sh.zDepth = pt.z;
        sh.stateTimer = 10;
      } else if (idx === 9 && Array.isArray(state.epiphytes) && state.epiphytes.length > 0) {
        // 黃金米蝦攀附於沉木石縫間的小榕闊葉上刷藻
        sh.behavior = 'plantClimb';
        sh.plantTarget = { kind: 'epiphyte', idx: 1, leafIdx: 2 };
        sh.plantT = 0.52;
        sh.plantTargetT = 0.78;
        sh.isInverted = false;
        const pt = App.getPlantLeafPoint(sh.plantTarget, sh.plantT, false);
        if (pt) { sh.x = pt.x; sh.y = pt.y; sh.zDepth = pt.z; }
        sh.stateTimer = 12;
      }
      sh.syncPrevPose();
      state.shrimps.push(sh);
    });
  };

  // 載入既有存檔時，讓部分觀賞蝦自然分佈於 3D 沉木枝幹、莫絲球下緣與水草葉背，開缸即呈現豐富立體生態！
  App.seedLoadedShrimpPoses = function seedLoadedShrimpPoses() {
    const list = state.shrimps;
    if (!Array.isArray(list) || list.length === 0) return;
    const hasValleyWoods = Array.isArray(state.valleyWoods) && state.valleyWoods.length > 0;
    const mosses = state.decorations.filter((d) => d.type === 'moss' || d.type === 'riccia');
    const plants = state.decorations.filter((d) => d.type === 'javaFern' || d.type === 'redPlant' || d.type === 'plant');

    // 優先挑選大和藻蝦或黑殼蝦爬上 3D 主景沉木枝幹與懸空橫枝
    if (hasValleyWoods) {
      const climber1 = list.find((s) => s.speciesKey === 'amano') || list[0];
      if (climber1) {
        climber1.behavior = 'woodClimb';
        climber1.woodTarget = { kind: 'valley', woodIdx: 0, branchKey: 'main' };
        climber1.woodPart = 'main';
        climber1.woodUnder = false;
        climber1.isInverted = false;
        climber1.woodT = 0.34;
        climber1.woodTargetT = 0.68;
        const pt = App.getValleyWoodBranchPoint(0, 'main', climber1.woodT, false);
        if (pt) {
          climber1.x = pt.x; climber1.y = pt.y; climber1.zDepth = pt.z;
          climber1.facing = pt.tx >= 0 ? 1 : -1;
          climber1.yaw = -Math.atan2(pt.tz, pt.tx);
          climber1.customYaw = climber1.yaw;
        }
        climber1.stateTimer = 15;
      }

      const climber2 = list.find((s) => s !== climber1 && (s.speciesKey === 'wild' || s.speciesKey === 'cherry'));
      if (climber2) {
        const wIdx = Math.min(1, state.valleyWoods.length - 1);
        climber2.behavior = 'woodClimb';
        climber2.woodTarget = { kind: 'valley', woodIdx: wIdx, branchKey: 'reach' };
        climber2.woodPart = 'reach';
        climber2.woodUnder = true;
        climber2.isInverted = true;
        climber2.rollAngle = Math.PI;
        climber2.woodT = 0.42;
        climber2.woodTargetT = 0.76;
        const pt = App.getValleyWoodBranchPoint(wIdx, 'reach', climber2.woodT, true);
        if (pt) {
          climber2.x = pt.x; climber2.y = pt.y; climber2.zDepth = pt.z;
          climber2.facing = pt.tx >= 0 ? 1 : -1;
          climber2.yaw = -Math.atan2(pt.tz, pt.tx);
          climber2.customYaw = climber2.yaw;
        }
        climber2.stateTimer = 16;
      }
    }

    if (mosses.length > 0 && list.length >= 4) {
      const mShrimp = list[3];
      const mDecor = mosses.find((d) => d.type === 'riccia') || mosses[0];
      mShrimp.behavior = 'mossSwarm';
      mShrimp.mossDecorId = mDecor.id;
      mShrimp.mossPose = 'underHang';
      mShrimp.mossU = 1.45;
      mShrimp.mossV = 0.16;
      mShrimp.mossTargetU = 1.92;
      mShrimp.mossTargetV = 0.24;
      mShrimp.isInverted = true;
      mShrimp.rollAngle = Math.PI;
      const pt = App.getMossMoundPoint(mDecor, mShrimp.mossU, mShrimp.mossV, 16, true);
      mShrimp.x = pt.x; mShrimp.y = pt.y; mShrimp.zDepth = pt.z;
      mShrimp.stateTimer = 14;
    }

    if (plants.length > 0 && list.length >= 6) {
      const pShrimp = list[5];
      const pDecor = plants[0];
      pShrimp.behavior = 'plantClimb';
      pShrimp.plantTarget = { kind: 'decor', decorId: pDecor.id, bladeIdx: pDecor.type === 'javaFern' ? 7 : 4 };
      pShrimp.plantT = 0.54;
      pShrimp.plantTargetT = 0.76;
      pShrimp.isInverted = true;
      pShrimp.rollAngle = Math.PI;
      const pt = App.getPlantLeafPoint(pShrimp.plantTarget, pShrimp.plantT, true);
      if (pt) { pShrimp.x = pt.x; pShrimp.y = pt.y; pShrimp.zDepth = pt.z; }
      pShrimp.stateTimer = 13;
    }

    for (const s of list) {
      if (typeof s.syncPrevPose === 'function') s.syncPrevPose();
    }
  };
})();
