// =========================================================
// 智能缸套件（state.tankStyle === 'smart' 時顯示，無框裸缸時整組隱藏）
//   - 黑色 ABS 底座：包住玻璃下緣的霧面外框
//   - 上蓋：黑色烤漆盒。前緣面板微微外凸、中間嵌前緣螢幕；上方左右兩片蓋板，左片可往後掀開（0.6 秒）
//   - 前緣螢幕：CanvasTexture 每 1/20 秒重畫。水溫（生態系統的實際水溫）、Wi-Fi、
//     兩側隨光溫變色的流動正弦波；每 6 秒輪播狀態卡，餵食後顯示「餵食完成」
//   - 過濾器：放在缸外右後方（不佔缸內造景與蝦的空間），正面與側面有細長格柵；
//     出水口從後玻璃伸進水面下，往左前方出水並帶出氣泡；百合管換成黑色進水管
//   - 自動餵食器：上蓋內、食盤正上方的透明食倉，按「投餵」時螺旋轉 1 秒，飼料一顆顆落進水裡
//   - 從上往下看（俯瞰、鳥瞰）時上蓋淡成煙燻玻璃，水景不會被擋住
// 掛在 App.Ada3DEngine 上：rebuildEnvironment3D 結尾呼叫 buildSmartTank，syncAndRender 每幀呼叫 updateSmartTank。
// 燈光維持原本的設計，這裡不新增光源（上蓋下的燈條只是自發光的外觀）。
// =========================================================
(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});
  const { state } = App;
  const E = App.Ada3DEngine;
  if (!E) return;

  const LID_OPEN_ANGLE = 1.83; // 左蓋掀開角度（約 105°）
  const LID_ANIM_SEC = 0.6;
  const CARD_SEC = 6;
  const CARD_SWAP_SEC = 0.6;
  const SCREEN_FPS = 20;
  const MAX_DROPS = 12;
  const DROP_GRAVITY = 700; // 飼料在空氣中落下的加速度（放慢到看得見）
  const FONT = '"Inter", "Helvetica Neue", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';

  // 正弦波顏色跟著光溫：日光藍、斜陽琥珀、夜光藍紫
  const WAVE_COLORS = { solar: '#43b8ff', golden: '#ffaf55', moon: '#7d88ff' };
  const LED_COLORS = { solar: 0xf2fbff, golden: 0xffe3bd, moon: 0xa3b9ff };
  const LIGHT_CARD = { solar: '☼ 日光模式', golden: '☼ 斜陽模式', moon: '☾ 夜光模式' };
  const CARD_ORDER = ['temp', 'filter', 'light', 'water'];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const S = (E.smart = {
    group: null,
    built: false,
    mats: null,
    hit: [],
    dims: null,
    pivot: null,
    hopper: null,
    auger: null,
    granules: null,
    dropMesh: null,
    dummy: null,
    outlet: null,
    lidOpen: false,
    lidT: 0,
    lidFrom: 0,
    lidTo: 0,
    lidAnim: 1,
    fade: 1,
    ledMode: '',
    lastT: 0,
    ray: null,
    ndc: null,
    screen: null,
    feeder: { phase: 'idle', t: 0, specs: null, next: 0, released: 0, landed: 0, onLand: null, onDone: null, drops: [] }
  });

  // ---------- 材質（只建立一次，重建幾何時沿用） ----------
  function ensureMats() {
    if (S.mats) return S.mats;
    S.mats = {
      // 上蓋：黑色烤漆（亮面、帶清漆）
      paint: new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.3, metalness: 0.15, clearcoat: 1.0, clearcoatRoughness: 0.12 }),
      // 底座與過濾器：黑色 ABS 霧面
      abs: new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.6, metalness: 0.05 }),
      grille: new THREE.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.5, metalness: 0.2 }),
      // 螢幕外的黑玻璃條
      glassBlack: new THREE.MeshPhysicalMaterial({ color: 0x040506, roughness: 0.08, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.05 }),
      // 邊緣細微高光
      edge: new THREE.MeshBasicMaterial({ color: 0x8c969e, transparent: true, opacity: 0.5, toneMapped: false }),
      led: new THREE.MeshBasicMaterial({ color: LED_COLORS.solar, toneMapped: false, fog: false }),
      statusLed: new THREE.MeshBasicMaterial({ color: 0x46e39a, toneMapped: false, fog: false }),
      hopperGlass: new THREE.MeshPhysicalMaterial({
        color: 0xf4fbff, roughness: 0.05, clearcoat: 1.0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide
      }),
      auger: new THREE.MeshStandardMaterial({ color: 0xcfd6da, roughness: 0.35, metalness: 0.6 })
    };
    return S.mats;
  }

  // ---------- 前緣螢幕（畫布與貼圖只建立一次） ----------
  function ensureScreen() {
    if (S.screen) return S.screen;
    const canvas = document.createElement('canvas');
    canvas.width = 896;
    canvas.height = 124;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    S.screen = {
      canvas,
      ctx,
      tex,
      W: canvas.width,
      H: canvas.height,
      mat: new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }),
      lastDraw: -1,
      idx: 0,
      cardT: 0,
      shown: 'temp',
      prev: null,
      swapStart: -10,
      feedUntil: 0,
      gloss: null,
      waveMode: '',
      gradL: null,
      gradR: null
    };
    return S.screen;
  }

  function disposeGroup(group) {
    while (group.children.length) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((o) => {
        if (o.geometry && !(o.userData && o.userData.sharedGeo)) o.geometry.dispose();
      });
    }
  }

  function addBox(parent, w, h, d, x, y, z, mat, part) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (part) {
      m.userData.smartPart = part;
      S.hit.push(m);
    }
    parent.add(m);
    return m;
  }

  // 圓柱沿 +Z 方向（出水口、穿板接頭用）
  function addCylZ(parent, rTop, rBot, len, x, y, z, mat) {
    const geo = new THREE.CylinderGeometry(rTop, rBot, len, 20);
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  // 還在落下的飼料：切回無框裸缸或重建時直接讓它們入水，不會不見
  function flushFeeder() {
    const F = S.feeder;
    if (F.phase === 'idle' || !F.specs) return;
    for (let i = F.landed; i < F.specs.length; i++) {
      if (F.onLand) F.onLand(F.specs[i], i);
    }
    for (const d of F.drops) d.active = false;
    const done = F.onDone;
    F.phase = 'idle';
    F.specs = null;
    F.onLand = null;
    F.onDone = null;
    if (done) done();
  }

  // =========================================================
  // 建立整組（每次重建環境、改視窗大小、切換缸型時呼叫）
  // =========================================================
  E.buildSmartTank = function buildSmartTank() {
    if (!this.enabled || !this.scene) return;
    if (!S.group) {
      S.group = new THREE.Group();
      S.group.name = 'smartTank';
      this.scene.add(S.group);
    }
    flushFeeder();
    disposeGroup(S.group);
    S.hit.length = 0;
    S.pivot = null;
    S.hopper = null;
    S.dropMesh = null;
    S.outlet = null;

    const smart = state.tankStyle === 'smart';
    S.group.visible = smart;
    // 百合管：智能缸只留不鏽鋼網筒（蝦會爬上去刷食），玻璃進出水管隱藏
    if (this.lilyPipeMesh) {
      for (const c of this.lilyPipeMesh.children) {
        if (c.userData && c.userData.lilyGlass) c.visible = !smart;
      }
    }
    if (!smart) {
      S.built = false;
      return;
    }

    const M = ensureMats();
    const sc = ensureScreen();
    const G = S.group;

    const tl = state.tankLeft;
    const tr = state.tankRight;
    const tt = state.tankTop;
    const tb = state.tankBottom;
    const tw = tr - tl;
    const th = tb - tt;
    const cx = (tl + tr) * 0.5;
    const depthZ = state.tankDepth || 440;
    const halfZ = depthZ * 0.5;
    const topY = -tt;
    const botY = -tb;
    const waterY = -(tt + th * 0.058);
    const u = tw / 50.5; // 約 1 公分（規格缸寬 50.5 cm）

    // ---------- 1. 底座：黑色 ABS 霧面外框，包住玻璃下緣 ----------
    const bt = clamp(u * 0.32, 4, 8);
    const bh = clamp(u * 1.4, 16, 30);
    const baseY = botY + bh * 0.5 - 0.5;
    addBox(G, tw + bt * 2, bh, bt, cx, baseY, halfZ + bt * 0.5, M.abs);
    addBox(G, tw + bt * 2, bh, bt, cx, baseY, -halfZ - bt * 0.5, M.abs);
    addBox(G, bt, bh, depthZ, tl - bt * 0.5, baseY, 0, M.abs);
    addBox(G, bt, bh, depthZ, tr + bt * 0.5, baseY, 0, M.abs);
    // 底座上緣的細高光線
    addBox(G, tw + bt * 2, 0.8, 0.8, cx, botY + bh - 0.6, halfZ + bt + 0.1, M.edge);

    // ---------- 2. 上蓋 ----------
    const lidRoom = state.lidRoom || 48;
    const lh = lidRoom * 0.8; // 上蓋高
    const m = clamp(u * 0.35, 4, 9); // 比缸體略寬
    const LW = tw + m * 2;
    const y0 = topY + 1.6; // 坐在玻璃頂緣上
    const bd = clamp(depthZ * 0.075, 20, 36); // 前緣面板深
    const br = clamp(depthZ * 0.035, 8, 16); // 後橫條深
    const rw = m + 3; // 左右側條寬
    const ct = clamp(lh * 0.2, 4, 8); // 蓋板厚
    const frontZ = halfZ + m;
    const backZ = -halfZ - m;
    const bulge = clamp(u * 0.4, 4, 10);

    // 前緣面板：正面依左右位置微微外凸（中間凸最多）
    const bezGeo = new THREE.BoxGeometry(LW, lh, bd, 32, 1, 1);
    const bp = bezGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      if (bp.getZ(i) > bd * 0.5 - 0.01) {
        const k = bp.getX(i) / (LW * 0.5);
        bp.setZ(i, bp.getZ(i) + bulge * (1 - k * k));
      }
    }
    bezGeo.computeVertexNormals();
    const bezel = new THREE.Mesh(bezGeo, M.paint);
    bezel.position.set(cx, y0 + lh * 0.5, frontZ - bd * 0.5);
    bezel.userData.smartPart = 'bezel';
    S.hit.push(bezel);
    G.add(bezel);
    // 前緣上方的細高光
    addBox(G, LW * 0.96, 0.7, 0.7, cx, y0 + lh - 0.5, frontZ + bulge - 0.6, M.edge);

    // 後橫條、左右側條
    const sideD = (frontZ - bd) - (backZ + br);
    const sideZc = ((frontZ - bd) + (backZ + br)) * 0.5;
    addBox(G, LW, lh, br, cx, y0 + lh * 0.5, backZ + br * 0.5, M.paint, 'rail');
    addBox(G, rw, lh, sideD, tl - m + rw * 0.5, y0 + lh * 0.5, sideZc, M.paint, 'rail');
    addBox(G, rw, lh, sideD, tr + m - rw * 0.5, y0 + lh * 0.5, sideZc, M.paint, 'rail');

    // 蓋板：右片固定；左片的鉸鏈在後橫條前緣上方，往後掀
    const coverW = (LW - rw * 2) * 0.5 - 0.6;
    const pivot = new THREE.Group();
    pivot.position.set(tl - m + rw + coverW * 0.5, y0 + lh, backZ + br);
    G.add(pivot);
    S.pivot = pivot;
    addBox(pivot, coverW, ct, sideD, 0, -ct * 0.5, sideD * 0.5, M.paint, 'cover');
    addBox(pivot, coverW * 0.86, 0.6, 3.2, 0, -ct - 0.3, sideD * 0.5, M.led); // 蓋板下的燈條（外觀）
    addBox(G, coverW, ct, sideD, tr + m - rw - coverW * 0.5, y0 + lh - ct * 0.5, sideZc, M.paint, 'cover');
    addBox(G, coverW * 0.86, 0.6, 3.2, tr + m - rw - coverW * 0.5, y0 + lh - ct - 0.3, sideZc, M.led);

    // ---------- 3. 前緣螢幕（黑玻璃條＋畫布貼圖） ----------
    let sh = clamp(tw * 0.26, 150, 320) / 7.2;
    if (sh > lh * 0.66) sh = lh * 0.66;
    const sw = sh * 7.2;
    const scrY = y0 + lh * 0.5;
    addBox(G, sw + 7, sh + 7, 1.2, cx, scrY, frontZ + bulge + 0.2, M.glassBlack, 'screen');
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), sc.mat);
    screen.position.set(cx, scrY, frontZ + bulge + 1.3);
    screen.userData.smartPart = 'screen';
    S.hit.push(screen);
    G.add(screen);

    // ---------- 4. 過濾器：缸外右後方，高度到水面 ----------
    const mw = clamp(tw * 0.13, 64, 140);
    const md = clamp(depthZ * 0.2, 56, 100);
    const modX = tr - mw * 0.5 - 2;
    const modFront = -halfZ - bt - 0.4;
    const modBot = botY - 5;
    const modTop = waterY + 2;
    const mh = modTop - modBot;
    const modZc = modFront - md * 0.5;
    addBox(G, mw, mh, md, modX, modBot + mh * 0.5, modZc, M.abs);
    addBox(G, mw - 4, 1.6, md - 4, modX, modTop + 0.8, modZc, M.grille); // 頂蓋
    // 細長格柵：正面（隔著後玻璃看得到）與右側
    const slotH = mh * 0.46;
    const slotY = modBot + mh * 0.56;
    const nFront = Math.max(6, Math.round((mw - 16) / 7));
    for (let i = 0; i < nFront; i++) {
      const x = modX - (mw - 16) * 0.5 + (i / (nFront - 1)) * (mw - 16);
      addBox(G, 2.2, slotH, 1.2, x, slotY, modFront + 0.6, M.grille);
    }
    const nSide = Math.max(5, Math.round((md - 14) / 7));
    for (let i = 0; i < nSide; i++) {
      const z = modZc - (md - 14) * 0.5 + (i / (nSide - 1)) * (md - 14);
      addBox(G, 1.2, slotH, 2.2, modX + mw * 0.5 + 0.6, slotY, z, M.grille);
    }
    addBox(G, 3.2, 1.2, 3.2, modX + mw * 0.32, modTop + 2, modZc + md * 0.3, M.statusLed); // 運轉指示燈

    // 出水口：從後玻璃伸進水面下，朝左前方出水
    const outX = modX - mw * 0.12;
    const outY = waterY - clamp(th * 0.035, 10, 20);
    const outlet = new THREE.Group();
    outlet.position.set(outX, outY, -halfZ + 0.6);
    outlet.rotation.y = Math.atan2(-0.5, 0.86);
    outlet.rotation.x = 0.06;
    addCylZ(outlet, 8.5, 8.5, 2.4, 0, 0, 0.6, M.abs); // 穿板接頭
    addCylZ(outlet, 4.2, 4.6, 16, 0, 0, 9, M.abs);
    addBox(outlet, 13, 4.2, 7, 0, -0.6, 19, M.abs); // 扁平出水嘴
    G.add(outlet);
    const dirX = Math.sin(outlet.rotation.y);
    const dirZ = Math.cos(outlet.rotation.y);
    S.outlet = { x: outX + dirX * 22, y: -(outY - 1.5), z: -halfZ + 0.6 + dirZ * 22, dx: dirX, dz: dirZ };

    // 進水管：百合管的不鏽鋼網筒往上接黑管，再穿過後玻璃回到過濾器
    const lp = state.lilyPipe;
    if (lp) {
      const lx = lp.x;
      const ly = -lp.y + 41;
      const lz = lp.z || -96;
      const topRun = waterY - 28;
      const intake = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lx, ly, lz),
        new THREE.Vector3(lx, topRun - 6, lz),
        new THREE.Vector3(lx + 2, topRun, lz - 10),
        new THREE.Vector3(lx + 4, topRun + 1, (lz - halfZ) * 0.5),
        new THREE.Vector3(lx + 5, topRun + 1, -halfZ + 1)
      ]);
      G.add(new THREE.Mesh(new THREE.TubeGeometry(intake, 32, 4.6, 12, false), M.abs));
      addCylZ(G, 8, 8, 2.4, lx + 5, topRun + 1, -halfZ + 0.8, M.abs);
    }

    // ---------- 5. 自動餵食器：上蓋內、食盤正上方 ----------
    const hr = clamp(u * 0.75, 10, 18);
    const hh = lh * 0.6; // 食倉頂要低於蓋板底
    const hopper = new THREE.Group();
    const hGlass = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, hh, 28, 1, true), M.hopperGlass);
    hGlass.position.y = 4 + hh * 0.5;
    hopper.add(hGlass);
    const capGeo = new THREE.CylinderGeometry(hr + 1.4, hr + 1.4, 2.4, 28);
    const cap = new THREE.Mesh(capGeo, M.abs);
    cap.position.y = 4 + hh + 1.2;
    hopper.add(cap);
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(hr + 1.4, 4, 5, 28), M.abs);
    funnel.position.y = 2.5;
    hopper.add(funnel);
    const chute = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 6, 16, 1, true), M.abs);
    chute.position.y = -2;
    hopper.add(chute);
    // 螺旋送料桿
    const auger = new THREE.Group();
    const helixPts = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      const a = t * Math.PI * 2 * 3;
      helixPts.push(new THREE.Vector3(Math.cos(a) * hr * 0.55, 5 + t * hh * 0.82, Math.sin(a) * hr * 0.55));
    }
    auger.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 96, 0.9, 6, false), M.auger));
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, hh, 8), M.auger);
    shaft.position.y = 4 + hh * 0.5;
    auger.add(shaft);
    hopper.add(auger);
    // 食倉裡的飼料
    if (this.pelletGeo && this.pelletMat) {
      const GRAN = 40;
      const gran = new THREE.InstancedMesh(this.pelletGeo, this.pelletMat, GRAN);
      gran.userData.sharedGeo = true;
      const dm = new THREE.Object3D();
      let rs = 11;
      const rnd = () => {
        rs = (rs * 16807) % 2147483647;
        return (rs - 1) / 2147483646;
      };
      for (let i = 0; i < GRAN; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * hr * 0.82;
        dm.position.set(Math.cos(a) * r, 5 + rnd() * hh * 0.62, Math.sin(a) * r);
        dm.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        dm.scale.setScalar(0.34);
        dm.updateMatrix();
        gran.setMatrixAt(i, dm.matrix);
      }
      gran.instanceMatrix.needsUpdate = true;
      hopper.add(gran);
      S.granules = gran;
    }
    G.add(hopper);
    S.hopper = hopper;

    // 落下中的飼料（入水前）
    if (this.pelletGeo && this.pelletMat) {
      const drops = new THREE.InstancedMesh(this.pelletGeo, this.pelletMat, MAX_DROPS);
      drops.userData.sharedGeo = true;
      drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      drops.count = 0;
      drops.frustumCulled = false;
      G.add(drops);
      S.dropMesh = drops;
    }
    if (!S.dummy) S.dummy = new THREE.Object3D();
    const F = S.feeder;
    if (F.drops.length === 0) {
      for (let i = 0; i < MAX_DROPS; i++) F.drops.push({ active: false, x: 0, y: 0, z: 0, tx: 0, tz: 0, vy: 0, spin: 0, idx: 0 });
    }

    S.dims = { cx, tl, tr, halfZ, y0, lh, waterY, rw, br, bd, frontZ, backZ, hr, lidTopY: y0 + lh };
    S.built = true;
    S.ledMode = '';
    // 重建後維持上蓋原本的開合狀態
    S.pivot.rotation.x = -LID_OPEN_ANGLE * S.lidT;
    placeHopper();
    applyFade(true);
  };

  // 食倉跟著食盤（造景模式可以移動食盤）
  function placeHopper() {
    if (!S.hopper || !S.dims) return;
    const D = S.dims;
    const tray = state.feedingTray;
    const hx = clamp(tray.x, D.tl + D.rw + D.hr + 2, D.cx * 2 - D.tl - D.rw - D.hr - 2);
    const hz = clamp(typeof tray.z === 'number' ? tray.z : 114, D.backZ + D.br + D.hr + 2, D.frontZ - D.bd - D.hr - 2);
    S.hopper.position.set(hx, D.y0 + 1, hz);
  }

  // 從上往下看時上蓋淡成煙燻玻璃
  function applyFade(force) {
    const M = S.mats;
    if (!M) return;
    const transparent = S.fade < 0.995;
    if (!force && M.paint.transparent === transparent && Math.abs(M.paint.opacity - S.fade) < 0.002) return;
    for (const mat of [M.paint, M.glassBlack]) {
      if (mat.transparent !== transparent) mat.needsUpdate = true; // 只在切換不透明／半透明時
      mat.transparent = transparent;
      mat.opacity = S.fade;
      mat.depthWrite = !transparent;
    }
  }

  // ---------- 螢幕繪製 ----------
  function drawWave(c, x0, x1, y, amp, phase, stroke, lw, alpha, mirror) {
    const span = x1 - x0;
    c.beginPath();
    for (let x = 0; x <= span; x += 5) {
      const u = x / span;
      const env = Math.sin(Math.PI * u);
      const along = mirror ? (1 - u) : u;
      const yy = y + Math.sin(along * Math.PI * 3.2 - phase) * amp * env;
      if (x === 0) c.moveTo(x0 + x, yy);
      else c.lineTo(x0 + x, yy);
    }
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.globalAlpha = alpha;
    c.stroke();
  }

  function drawWifi(c, x, y, s, alpha) {
    c.globalAlpha = alpha * 0.85;
    c.strokeStyle = '#f4f8fb';
    c.lineWidth = Math.max(1.6, s * 0.12);
    c.lineCap = 'round';
    for (let i = 1; i <= 3; i++) {
      c.beginPath();
      c.arc(x, y + s * 0.62, s * 0.24 * i, -Math.PI * 0.75, -Math.PI * 0.25);
      c.stroke();
    }
    c.fillStyle = '#f4f8fb';
    c.beginPath();
    c.arc(x, y + s * 0.62, s * 0.08, 0, Math.PI * 2);
    c.fill();
  }

  function cardText(id) {
    if (id === 'filter') return state.flowOn ? '✓ 濾材正常' : '◌ 靜水模式';
    if (id === 'light') return LIGHT_CARD[state.lightMode] || LIGHT_CARD.solar;
    if (id === 'feed') return '✓ 餵食完成';
    if (id === 'water') {
      const wt = App.Eco && App.Eco.waterTier ? App.Eco.waterTier() : { level: 0 };
      if (wt.level >= 2) return `⚠ NO₃ ${Math.round(state.eco.no3)} ppm`;
      return '✓ 水質良好';
    }
    return '';
  }

  function drawCard(c, sc, id, alpha, dy) {
    if (alpha <= 0.01) return;
    const W = sc.W, H = sc.H;
    const cy = H * 0.54 + dy;
    c.globalAlpha = alpha;
    c.textBaseline = 'middle';
    c.fillStyle = '#f4f8fb';
    if (id === 'temp') {
      const t = state.eco && typeof state.eco.temp === 'number' ? state.eco.temp : 24;
      const num = t.toFixed(1);
      const numFont = `200 ${Math.round(H * 0.62)}px ${FONT}`;
      const unitFont = `300 ${Math.round(H * 0.28)}px ${FONT}`;
      c.font = numFont;
      const nw = c.measureText(num).width;
      c.font = unitFont;
      const uw = c.measureText('℃').width;
      const total = nw + 5 + uw;
      const x0 = W * 0.5 - total * 0.5;
      c.textAlign = 'left';
      c.font = numFont;
      c.fillText(num, x0, cy + H * 0.03);
      c.font = unitFont;
      c.fillText('℃', x0 + nw + 5, cy - H * 0.13);
      drawWifi(c, x0 + total + H * 0.2, cy - H * 0.36, H * 0.24, alpha);
      return;
    }
    const text = cardText(id);
    c.textAlign = 'center';
    // 字太長時縮小，不壓到兩側的波線
    let size = Math.round(H * 0.34);
    c.font = `300 ${size}px ${FONT}`;
    const maxW = W * 0.34;
    const tw = c.measureText(text).width;
    if (tw > maxW) {
      size = Math.max(12, Math.floor(size * (maxW / tw)));
      c.font = `300 ${size}px ${FONT}`;
    }
    if (text.charAt(0) === '⚠') c.fillStyle = '#ffcf7a';
    c.fillText(text, W * 0.5, cy);
  }

  function drawScreen(now) {
    const sc = S.screen;
    const c = sc.ctx;
    const W = sc.W, H = sc.H;
    c.globalAlpha = 1;
    c.fillStyle = '#030508';
    c.fillRect(0, 0, W, H);
    if (!sc.gloss) {
      sc.gloss = c.createLinearGradient(0, 0, 0, H);
      sc.gloss.addColorStop(0, 'rgba(255, 255, 255, 0.07)');
      sc.gloss.addColorStop(0.45, 'rgba(255, 255, 255, 0.0)');
    }
    c.fillStyle = sc.gloss;
    c.fillRect(0, 0, W, H);

    // 兩側的海浪線：顏色跟著光溫，兩端淡出
    const mode = state.lightMode;
    if (sc.waveMode !== mode) {
      const col = WAVE_COLORS[mode] || WAVE_COLORS.solar;
      sc.gradL = c.createLinearGradient(W * 0.03, 0, W * 0.31, 0);
      sc.gradL.addColorStop(0, 'rgba(0, 0, 0, 0)');
      sc.gradL.addColorStop(0.35, col);
      sc.gradL.addColorStop(1, col);
      sc.gradR = c.createLinearGradient(W * 0.97, 0, W * 0.69, 0);
      sc.gradR.addColorStop(0, 'rgba(0, 0, 0, 0)');
      sc.gradR.addColorStop(0.35, col);
      sc.gradR.addColorStop(1, col);
      sc.waveMode = mode;
    }
    const ph = now * 1.25;
    c.lineCap = 'round';
    drawWave(c, W * 0.03, W * 0.31, H * 0.56, H * 0.13, ph, sc.gradL, 3.2, 1, true);
    drawWave(c, W * 0.03, W * 0.31, H * 0.56, H * 0.09, ph + 1.9, sc.gradL, 2, 0.45, true);
    drawWave(c, W * 0.69, W * 0.97, H * 0.56, H * 0.13, ph, sc.gradR, 3.2, 1, false);
    drawWave(c, W * 0.69, W * 0.97, H * 0.56, H * 0.09, ph + 1.9, sc.gradR, 2, 0.45, false);

    // 狀態卡：切換時淡入淡出，帶一點上下位移（減少動態時只淡入淡出）
    const p = clamp((now - sc.swapStart) / CARD_SWAP_SEC, 0, 1);
    const shift = App.reducedMotion ? 0 : H * 0.1;
    if (p < 1 && sc.prev) {
      if (p < 0.5) drawCard(c, sc, sc.prev, 1 - p * 2, -shift * p * 2);
      else drawCard(c, sc, sc.shown, (p - 0.5) * 2, shift * (1 - (p - 0.5) * 2));
    } else {
      drawCard(c, sc, sc.shown, 1, 0);
    }
    c.globalAlpha = 1;
    sc.tex.needsUpdate = true;
  }

  function stepScreen(now, dt) {
    const sc = S.screen;
    if (!sc) return;
    sc.cardT += dt;
    if (sc.cardT >= CARD_SEC) {
      sc.cardT = 0;
      sc.idx = (sc.idx + 1) % CARD_ORDER.length;
    }
    const target = now < sc.feedUntil ? 'feed' : CARD_ORDER[sc.idx];
    if (target !== sc.shown) {
      sc.prev = sc.shown;
      sc.shown = target;
      sc.swapStart = now;
    }
    if (now - sc.lastDraw >= 1 / SCREEN_FPS) {
      sc.lastDraw = now;
      drawScreen(now);
    }
  }

  // ---------- 自動餵食器 ----------
  function stepFeeder(dt, now) {
    const F = S.feeder;
    if (S.auger) {
      // 運轉時螺旋快轉；落料時慢轉
      if (F.phase === 'spin') S.auger.rotation.y += dt * 9;
      else if (F.phase === 'drop') S.auger.rotation.y += dt * 3;
    }
    if (S.granules && F.phase !== 'idle') S.granules.rotation.y += dt * (F.phase === 'spin' ? 1.4 : 0.4);
    if (F.phase === 'idle') {
      if (S.dropMesh && S.dropMesh.count) S.dropMesh.count = 0;
      return;
    }
    F.t += dt;
    if (F.phase === 'spin' && F.t >= 1.0) {
      F.phase = 'drop';
      F.t = 0;
      F.next = 0;
    }
    const D = S.dims;
    if (F.phase === 'drop') {
      // 每 0.16 秒放一顆
      while (F.released < F.specs.length && F.t >= F.next) {
        const spec = F.specs[F.released];
        const d = F.drops.find((o) => !o.active);
        if (!d) break;
        d.active = true;
        d.idx = F.released;
        d.x = S.hopper ? S.hopper.position.x : spec.x;
        d.z = S.hopper ? S.hopper.position.z : spec.z;
        d.y = D.y0 - 3;
        d.tx = spec.x;
        d.tz = spec.z;
        d.vy = 0;
        d.spin = Math.random() * 6;
        F.released += 1;
        F.next += 0.16;
      }
      let n = 0;
      const dm = S.dummy;
      for (const d of F.drops) {
        if (!d.active) continue;
        d.vy -= DROP_GRAVITY * dt;
        d.y += d.vy * dt;
        const k = Math.min(1, dt * 9);
        d.x += (d.tx - d.x) * k;
        d.z += (d.tz - d.z) * k;
        d.spin += dt * 7;
        if (d.y <= D.waterY) {
          d.active = false;
          F.landed += 1;
          if (F.onLand) F.onLand(F.specs[d.idx], d.idx);
          continue;
        }
        if (S.dropMesh && n < MAX_DROPS) {
          dm.position.set(d.x, d.y, d.z);
          dm.rotation.set(d.spin, d.spin * 0.7, 0);
          dm.scale.setScalar(0.62);
          dm.updateMatrix();
          S.dropMesh.setMatrixAt(n, dm.matrix);
          n += 1;
        }
      }
      if (S.dropMesh) {
        S.dropMesh.count = n;
        if (n) S.dropMesh.instanceMatrix.needsUpdate = true;
      }
      if (F.landed >= F.specs.length) {
        const done = F.onDone;
        F.phase = 'idle';
        F.specs = null;
        F.onLand = null;
        F.onDone = null;
        if (S.screen) S.screen.feedUntil = now + 3.5;
        if (done) done();
      }
    }
  }

  // =========================================================
  // 每幀更新（syncAndRender 呼叫）
  // =========================================================
  E.updateSmartTank = function updateSmartTank() {
    if (!S.built || !S.group || !S.group.visible) return;
    const now = performance.now() / 1000;
    const dt = Math.min(0.1, Math.max(0, now - (S.lastT || now)));
    S.lastT = now;

    // 1. 左蓋開合（0.6 秒 easeInOut；減少動態時直接到位）
    if (S.lidAnim < 1 && S.pivot) {
      S.lidAnim = App.reducedMotion ? 1 : Math.min(1, S.lidAnim + dt / LID_ANIM_SEC);
      S.lidT = S.lidFrom + (S.lidTo - S.lidFrom) * easeInOut(S.lidAnim);
      S.pivot.rotation.x = -LID_OPEN_ANGLE * S.lidT;
    }

    // 2. 從上往下看（仰角大於約 14°～20°）：上蓋淡成煙燻玻璃，不擋水景
    if (this.camera && S.dims) {
      const cp = this.camera.position;
      const D = S.dims;
      const elev = Math.atan2(cp.y - D.lidTopY, Math.hypot(cp.x - D.cx, cp.z));
      const want = elev > 0.36 ? 0.16 : (elev < 0.24 ? 1 : 1 - ((elev - 0.24) / 0.12) * 0.84);
      S.fade += (want - S.fade) * Math.min(1, dt * 6);
      if (Math.abs(want - S.fade) < 0.003) S.fade = want;
      applyFade(false);
    }

    // 3. 蓋板下燈條的顏色跟著光溫
    if (S.ledMode !== state.lightMode && S.mats) {
      S.ledMode = state.lightMode;
      S.mats.led.color.setHex(LED_COLORS[state.lightMode] || LED_COLORS.solar);
    }

    // 4. 食倉跟著食盤、自動餵食
    placeHopper();
    stepFeeder(dt, now);

    // 5. 前緣螢幕
    stepScreen(now, dt);
  };

  // =========================================================
  // 給 main.js 用的介面
  // =========================================================
  E.smartReady = function smartReady() {
    return Boolean(this.enabled && S.built && S.group && S.group.visible);
  };

  E.isSmartLidOpen = function isSmartLidOpen() {
    return S.lidTo > 0.5;
  };

  // 掀開／闔上左蓋；open 不給時切換。回傳新的狀態（true = 掀開）
  E.toggleSmartLid = function toggleSmartLid(open) {
    const next = typeof open === 'boolean' ? open : !(S.lidTo > 0.5);
    S.lidFrom = S.lidT;
    S.lidTo = next ? 1 : 0;
    S.lidAnim = 0;
    return next;
  };

  // 螢幕：點一下換下一張狀態卡
  E.nextSmartCard = function nextSmartCard() {
    const sc = S.screen;
    if (!sc) return;
    sc.idx = (sc.idx + 1) % CARD_ORDER.length;
    sc.cardT = 0;
    sc.feedUntil = 0;
  };

  // 點擊命中上蓋：'screen'（螢幕）／'lid'（其他部分）／null
  E.hitSmartLid = function hitSmartLid(sx, sy) {
    if (!this.smartReady() || !this.camera || !S.hit.length) return null;
    try {
      if (!S.ray) {
        S.ray = new THREE.Raycaster();
        S.ndc = new THREE.Vector2();
      }
      S.ndc.set((sx / Math.max(1, state.width)) * 2 - 1, -(sy / Math.max(1, state.height)) * 2 + 1);
      S.ray.setFromCamera(S.ndc, this.camera);
      const hits = S.ray.intersectObjects(S.hit, false);
      if (!hits.length) return null;
      return hits[0].object.userData.smartPart === 'screen' ? 'screen' : 'lid';
    } catch (_) {
      return null;
    }
  };

  // 開始自動餵食：specs 是每顆飼料入水的位置（x、z），落到水面時呼叫 onLand(spec, i)，全部入水後呼叫 onDone()
  E.startAutoFeed = function startAutoFeed(specs, onLand, onDone) {
    const F = S.feeder;
    if (!this.smartReady() || F.phase !== 'idle' || !specs || !specs.length) return false;
    F.specs = specs.slice(0, MAX_DROPS);
    F.onLand = onLand;
    F.onDone = onDone;
    F.phase = 'spin';
    F.t = 0;
    F.next = 0;
    F.released = 0;
    F.landed = 0;
    return true;
  };

  E.isAutoFeeding = function isAutoFeeding() {
    return S.feeder.phase !== 'idle';
  };

  // 出水口位置（2D 邏輯座標的 y）與出水方向，給氣泡用；無框裸缸時為 null
  E.smartOutlet = function smartOutlet() {
    return this.smartReady() ? S.outlet : null;
  };
})();
