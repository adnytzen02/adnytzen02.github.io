(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});
  const { state } = App;

  // ============================================================================
  // Physics & Collision Pipeline (Right-Handed Y-Up: +X Right, +Y Up, -Z Forward)
  // 完整涵蓋：
  //   - 六面無邊框超白玻璃裸缸（四面玻璃內壁 + 缸底玻璃 + 水面彎月面，支援具向蝦身防穿出與 3D 射線求交）
  //   - 3D 沉木枝幹錐形膠囊碰撞群（主景破水流木 valleyWoods + 枝狀老流木 wood + 盤根樹洞拱根 cave）
  //   - 全缸石頭橢球碰撞群（主景青龍石峰 + 青龍添石 seiryu + 小榕石 shell）
  //   - 中空環形超白玻璃餵食皿（環壁 + 皿底 + 斜坡法線貼合）
  //   - 觀賞蝦、沉底蝦糧、光合作用氧氣泡之固定步長（FIXED_DT = 1/60）與零 GC 碰撞解算
  // ============================================================================

  const FIXED_DT = 1 / 60;
  const MAX_FRAME_DT = 0.1;
  const MAX_SUBSTEPS = 6;
  const GLASS_INNER_MARGIN = 2.4; // 超白玻璃板厚度內緣安全邊界

  // 零 GC 熱路徑複用暫存緩衝
  const _scratchNormal = new Float32Array(3);
  const _hitOut = { hit: false, normal: _scratchNormal, depth: 0 };
  const _slopeOut = { tiltX: 0, tiltZ: 0 };
  const _placeOut = { x: 0, z: 0 };
  const _extOut = { leftR: 26, rightR: 26, backR: 24, frontR: 24 };
  const _rayHitOut = { hit: false, x: 0, y2d: 0, z: 0, nx: 0, ny: 0, nz: 0, face: 'front' };

  // 廣域空間雜湊網格（Flat Int32Array Linked-List，每幀零物件配置）
  const HASH_BUCKETS = 256;
  const MAX_BODIES = 64;
  const SpatialGrid = {
    cellSize: 34,
    invCellSize: 1 / 34,
    heads: new Int32Array(HASH_BUCKETS),
    next: new Int32Array(MAX_BODIES),
    cellX: new Int32Array(MAX_BODIES),
    cellY: new Int32Array(MAX_BODIES),
    cellZ: new Int32Array(MAX_BODIES),

    clear() {
      this.heads.fill(-1);
    },

    hashCoords(ix, iy, iz) {
      const h = (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791));
      return h & (HASH_BUCKETS - 1);
    },

    insert(idx, x, y, z) {
      if (idx < 0 || idx >= MAX_BODIES) return;
      const inv = this.invCellSize;
      const ix = Math.floor(x * inv);
      const iy = Math.floor(y * inv);
      const iz = Math.floor(z * inv);
      this.cellX[idx] = ix;
      this.cellY[idx] = iy;
      this.cellZ[idx] = iz;
      const b = this.hashCoords(ix, iy, iz);
      this.next[idx] = this.heads[b];
      this.heads[b] = idx;
    }
  };

  // ============================================================================
  // 預先配置之 3D 沉木錐形膠囊碰撞表（Flat Float32Array，Stride = 8: ax, ay, az, bx, by, bz, rA, rB）
  // metaKind: 1 = valleyWood (id = woodIdx), 2 = decor wood (id = decor.id), 3 = decor cave (id = decor.id)
  // ============================================================================
  const MAX_WOOD_CAPSULES = 420; // 6 棵花樹（每棵 46 段）＋造景全換成流木／樹洞時約 390 段
  const _woodCaps = new Float32Array(MAX_WOOD_CAPSULES * 8);
  const _woodMetaKind = new Int8Array(MAX_WOOD_CAPSULES);
  const _woodMetaId = new Int32Array(MAX_WOOD_CAPSULES);
  let _woodCapCount = 0;

  // 預先配置之全缸 3D 石頭精準包絡橢球表（Flat Float32Array，Stride = 6: ex, ey, ez, rx, ry, rz）
  // 100% 涵蓋主景青龍石山脊隆起（ridge * peak）、側傾偏移、Iwagumi 側翼副峰、青龍添石（seiryu）與小榕青龍石（shell）！
  // 每個石頭橢球 8 個數：中心 xyz、半軸 xyz、水平旋轉的 cos／sin（自由造景可旋轉石頭）
  const MAX_STONE_ELLIPSOIDS = 128;
  const ELLIP_STRIDE = 8;
  const _stoneEllips = new Float32Array(MAX_STONE_ELLIPSOIDS * ELLIP_STRIDE);
  let _stoneEllipCount = 0;

  function pushStoneEllipsoid(ex, ey, ez, rx, ry, rz, cosR = 1, sinR = 0) {
    if (_stoneEllipCount >= MAX_STONE_ELLIPSOIDS) return;
    const b = _stoneEllipCount * ELLIP_STRIDE;
    _stoneEllips[b + 0] = ex;
    _stoneEllips[b + 1] = ey;
    _stoneEllips[b + 2] = ez;
    _stoneEllips[b + 3] = rx;
    _stoneEllips[b + 4] = ry;
    _stoneEllips[b + 5] = rz;
    _stoneEllips[b + 6] = cosR;
    _stoneEllips[b + 7] = sinR;
    _stoneEllipCount++;
  }

  // 局部偏移（相對物件中心、未旋轉）旋轉成世界偏移；分開回傳 x、z，避免配置物件
  function rotOffX(lx, lz, c, s) { return lx * c + lz * s; }
  function rotOffZ(lx, lz, c, s) { return -lx * s + lz * c; }

  // 《黑岩山谷》層理黑岩：以實際網格的頂面高度場當碰撞體（實心柱），不再用單一橢球近似
  const MAX_BLACK_ROCKS = 48;
  const _blackRocks = new Array(MAX_BLACK_ROCKS).fill(null);
  let _blackRockCount = 0;

  // 球 vs 黑岩高度場：回傳最短推出方向（向上爬到岩頂，或水平推到最近的空格）
  function intersectSphereBlackRock(px, py, pz, r, rock, out = _hitOut) {
    out.hit = false;
    out.depth = 0;
    const f = rock.field;
    if (!f) return out;
    const ly = py + rock.baseY;            // 岩石局部高度（底座 = 0）
    if (ly - r > f.maxY || ly + r < 0) return out;
    const dx = px - rock.x, dz = pz - rock.z;
    const reach = f.maxRim + r;
    if (dx * dx + dz * dz > reach * reach) return out;
    const c = rock.cosR, s = rock.sinR;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const n = f.n, cell = f.cell, H = f.heights;
    const thr = ly - r * 0.5;              // 柱頂高於球的下半部 -> 視為擋住
    const ci = Math.round((lx - f.ox) / cell);
    const cj = Math.round((lz - f.oz) / cell);
    const hC = App.BlackRock.sampleHeight(f, lx, lz);
    let nlx = 0, nly = 0, nlz = 0, depth = 0;

    if (hC > 0.5 && hC > thr) {
      // 球心在岩柱內：比較「往上爬到頂」與「水平退到最近空格」哪個較短
      const up = hC - (ly - r);
      const R = Math.min(14, Math.ceil(Math.min(up, f.maxRim * 2) / cell) + 2);
      let best = Infinity, bx = 0, bz = 0;
      for (let j = cj - R; j <= cj + R; j++) {
        for (let i = ci - R; i <= ci + R; i++) {
          const h = (i < 0 || j < 0 || i >= n || j >= n) ? 0 : H[j * n + i];
          if (h > thr) continue;
          const ex = f.ox + i * cell - lx, ez = f.oz + j * cell - lz;
          const d2 = ex * ex + ez * ez;
          if (d2 < best) { best = d2; bx = ex; bz = ez; }
        }
      }
      const dFree = Math.sqrt(best);
      const horiz = best < Infinity ? dFree + r * 0.5 : Infinity;
      if (up <= horiz) {
        nly = 1;
        depth = up;
      } else {
        const inv = dFree > 1e-6 ? 1 / dFree : 0;
        nlx = bx * inv;
        nlz = bz * inv;
        if (inv === 0) nlx = 1;
        depth = horiz;
      }
    } else {
      // 球心不在岩柱內：檢查側面最近的擋住格子
      const R = Math.ceil((r + cell) / cell);
      let best = Infinity, bx = 0, bz = 0;
      for (let j = cj - R; j <= cj + R; j++) {
        if (j < 0 || j >= n) continue;
        for (let i = ci - R; i <= ci + R; i++) {
          if (i < 0 || i >= n) continue;
          const h = H[j * n + i];
          if (h <= 0.5 || h <= thr) continue;
          const ex = lx - (f.ox + i * cell), ez = lz - (f.oz + j * cell);
          const d2 = ex * ex + ez * ez;
          if (d2 < best) { best = d2; bx = ex; bz = ez; }
        }
      }
      if (best < Infinity) {
        const dc = Math.sqrt(best);
        const d = dc - cell * 0.5;
        if (d < r) {
          depth = r - d;
          const inv = dc > 1e-6 ? 1 / dc : 0;
          nlx = bx * inv;
          nlz = bz * inv;
          if (inv === 0) nlx = 1;
        }
      }
      // 球底略低於腳下岩頂（站在岩面上）：往上推
      if (hC > 0.5 && hC > ly - r) {
        const up = hC - (ly - r);
        if (depth === 0 || up < depth) {
          nlx = 0; nly = 1; nlz = 0;
          depth = up;
        }
      }
    }

    if (depth <= 0) return out;
    // 局部 -> 世界（繞 Y 軸旋轉 rot）
    out.normal[0] = nlx * c + nlz * s;
    out.normal[1] = nly;
    out.normal[2] = -nlx * s + nlz * c;
    out.depth = depth;
    out.hit = true;
    return out;
  }

  // 卡在窄岩縫時嘗試的轉向角度（模組層級常數，避免熱路徑配置）
  const WEDGE_TURNS = [Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75];

  // 蝦身三球對所有黑岩的最大穿入深度（零配置；供最終保險檢查）
  function blackRockBodyDepth(sx, sy, sz, cosY, sinY, span, r) {
    let worst = 0;
    for (let b = 0; b < _blackRockCount; b++) {
      const rock = _blackRocks[b];
      const reach = rock.field.maxRim + span + r;
      const dx = sx - rock.x, dz = sz - rock.z;
      if (dx * dx + dz * dz > reach * reach) continue;
      for (let k = -1; k <= 1; k++) {
        const hit = intersectSphereBlackRock(sx + cosY * (k * span), sy, sz + sinY * (k * span), r, rock, _hitOut);
        if (hit.hit && hit.depth > worst) worst = hit.depth;
      }
    }
    return worst;
  }

  function rebuildStoneEllipsoids() {
    _stoneEllipCount = 0;
    _blackRockCount = 0;
    const isIwagumi = state.layoutStyle === 'iwagumi';
    const rocks = state.rocks || [];

    for (let i = 0; i < rocks.length; i++) {
      const rk = rocks[i];
      if (rk.field) {
        if (_blackRockCount < MAX_BLACK_ROCKS) _blackRocks[_blackRockCount++] = rk;
        continue;
      }
      const rkz = typeof rk.z === 'number' ? rk.z : -20;
      const baseRz = rk.rz || Math.min(rk.rx, rk.ry) * (isIwagumi ? 0.86 : 0.90);
      const tilt = rk.tilt || 0;
      // 對齊 ada3d.js Dodecahedron 山脊隆起 (ridge ~1.22, peak ~1.35, 底部 -0.82) 的真實外包絡橢球
      const tiltShiftX = -Math.sin(tilt) * rk.ry * 0.24;
      const centerY3D = -rk.y + rk.ry * (isIwagumi ? 0.24 : 0.18);
      const halfY = rk.ry * (isIwagumi ? 1.24 : 1.16);
      const halfX = rk.rx * (isIwagumi ? 1.15 : 1.13) + Math.abs(Math.sin(tilt)) * rk.ry * 0.18;
      const halfZ = baseRz * 1.14;
      const cR = rk.cosR ?? 1, sR = rk.sinR ?? 0;
      pushStoneEllipsoid(
        rk.x + rotOffX(tiltShiftX, 0, cR, sR), centerY3D, rkz + rotOffZ(tiltShiftX, 0, cR, sR),
        halfX, halfY, halfZ, cR, sR
      );

      // 主副三峰的側翼劈裂副石包絡（以 flank 屬性判斷，刪掉其他石頭也不會移位）
      if (rk.flank) {
        const sideSign = tilt >= 0 ? -1 : 1;
        const fox = sideSign * rk.rx * 0.38;
        pushStoneEllipsoid(
          rk.x + rotOffX(fox, 6, cR, sR),
          -rk.y - rk.ry * 0.14,
          rkz + rotOffZ(fox, 6, cR, sR),
          rk.rx * 0.62,
          rk.ry * 0.62,
          Math.min(rk.rx, rk.ry) * 0.58,
          cR, sR
        );
      }
    }

    const decors = state.decorations || [];
    for (let i = 0; i < decors.length; i++) {
      const d = decors[i];
      if (d.type !== 'seiryu' && d.type !== 'shell') continue;
      const dz = App.getDecorZ(d);
      const sc = d.scale || 1.0;
      const flip = d.flip || 1;
      const base3DY = -(d.y - (d.settleY || 0));

      const cD = Math.cos(d.rot || 0), sD = Math.sin(d.rot || 0);
      if (d.type === 'seiryu') {
        // createSeiryuDecorMesh: 主尖石高 +49*sc、寬 ±33*sc + 側腳石 (-16*flip*sc)
        pushStoneEllipsoid(d.x + rotOffX(-2 * flip * sc, 0, cD, sD), base3DY + 19 * sc, dz + rotOffZ(-2 * flip * sc, 0, cD, sD),
          33 * sc, 30 * sc, 24 * sc, cD, sD);
        pushStoneEllipsoid(d.x + rotOffX(-16 * flip * sc, 6 * sc, cD, sD), base3DY + 6 * sc, dz + rotOffZ(-16 * flip * sc, 6 * sc, cD, sD),
          15 * sc, 10 * sc, 12 * sc, cD, sD);
      } else {
        // createRiverStoneDecorMesh: 主石 (-3, 8, 0) + 副石 (13, 5, 5) 完整包絡
        pushStoneEllipsoid(d.x + rotOffX(1.5 * flip * sc, 1.5 * sc, cD, sD), base3DY + 8.5 * sc, dz + rotOffZ(1.5 * flip * sc, 1.5 * sc, cD, sD),
          26 * sc, 13.5 * sc, 18 * sc, cD, sD);
      }
    }
  }

  function pushWoodCapsule(ax, ay, az, bx, by, bz, rA, rB, kind, ownerId) {
    if (_woodCapCount >= MAX_WOOD_CAPSULES) return;
    const base = _woodCapCount * 8;
    _woodCaps[base + 0] = ax;
    _woodCaps[base + 1] = ay;
    _woodCaps[base + 2] = az;
    _woodCaps[base + 3] = bx;
    _woodCaps[base + 4] = by;
    _woodCaps[base + 5] = bz;
    _woodCaps[base + 6] = rA;
    _woodCaps[base + 7] = rB;
    _woodMetaKind[_woodCapCount] = kind;
    _woodMetaId[_woodCapCount] = ownerId;
    _woodCapCount++;
  }

  function rebuildWoodCapsules() {
    rebuildStoneEllipsoids();
    _woodCapCount = 0;
    const waterTop2D = state.tankTop + (state.tankBottom - state.tankTop) * 0.058;

    // 1. 《深山溪谷》左右兩座巨型 3D 破水杜鵑沉木群（state.valleyWoods）
    const vWoods = state.valleyWoods || [];
    for (let vIdx = 0; vIdx < vWoods.length; vIdx++) {
      const vw = vWoods[vIdx];
      const dir = vw.side === 'left' ? 1 : -1;
      const sc = vw.scale || 1.0;
      const ox = vw.x;
      const oy = -vw.y;
      const oz = vw.z || 0;
      const toSurfaceH = Math.max(120, (vw.y - waterTop2D) / sc);
      const mainTopH = vw.side === 'left' ? toSurfaceH + 24 : toSurfaceH * 0.88;
      const cW = vw.cosR ?? 1, sW = vw.sinR ?? 0;

      const addLocalSeg = (x0, y0, z0, x1, y1, z1, r0, r1) => {
        pushWoodCapsule(
          ox + rotOffX(x0 * sc, z0 * sc, cW, sW), oy + y0 * sc, oz + rotOffZ(x0 * sc, z0 * sc, cW, sW),
          ox + rotOffX(x1 * sc, z1 * sc, cW, sW), oy + y1 * sc, oz + rotOffZ(x1 * sc, z1 * sc, cW, sW),
          r0 * sc, r1 * sc, 1, vIdx
        );
      };

      // 《星河花樹》花樹流木：用 config.js 骨架沿曲線的取樣點（和繪製、攀爬同一條曲線），相鄰兩點一顆錐形膠囊
      if (vw.form === 'tree' && App.getBlossomTreeSkeleton) {
        const tree = App.getBlossomTreeSkeleton(vw);
        for (let b = 0; b < tree.branches.length; b++) {
          const smp = tree.branches[b].samples;
          if (!smp) continue;
          for (let k = 0; k + 1 < smp.length; k++) {
            const a = smp[k], c = smp[k + 1];
            addLocalSeg(a[0], a[1], a[2], c[0], c[1], c[2], a[3] * 0.92, c[3] * 0.92);
          }
        }
        continue;
      }

      // 主斜幹 3 段錐形膠囊
      addLocalSeg(-42 * dir, -10, -24, -8 * dir, mainTopH * 0.36, 12, 13.5, 9.6);
      addLocalSeg(-8 * dir, mainTopH * 0.36, 12, 46 * dir, mainTopH * 0.72, 2, 9.6, 5.6);
      addLocalSeg(46 * dir, mainTopH * 0.72, 2, 96 * dir, mainTopH, -22, 5.6, 2.4);

      // 探向中央白砂溪谷上方的懸空橫枝 2 段
      addLocalSeg(16 * dir, mainTopH * 0.44, 14, 68 * dir, mainTopH * 0.48, 42, 6.8, 4.2);
      addLocalSeg(68 * dir, mainTopH * 0.48, 42, 118 * dir, mainTopH * 0.56, 28, 4.2, 1.5);

      // 衝向後上方的風化分枝 2 段
      addLocalSeg(-12 * dir, mainTopH * 0.32, 6, -28 * dir, mainTopH * 0.68, -32, 8.0, 4.5);
      addLocalSeg(-28 * dir, mainTopH * 0.68, -32, -6 * dir, mainTopH * 0.98, -54, 4.5, 1.6);

      // 前後抓地盤根爪根 3 段
      addLocalSeg(-18 * dir, 18, 10, 24 * dir, 2, 46, 7.4, 4.6);
      addLocalSeg(24 * dir, 2, 46, 52 * dir, -14, 68, 4.6, 1.8);
      addLocalSeg(-28 * dir, 14, -8, -64 * dir, -8, 38, 6.6, 2.0);
    }

    // 2. 玩家可自由擺放的 3D 枝狀老流木（wood）與盤根莫絲樹洞（cave）
    const decors = state.decorations || [];
    for (let i = 0; i < decors.length; i++) {
      const d = decors[i];
      if (d.type !== 'wood' && d.type !== 'cave') continue;
      const sc = d.scale || 1.0;
      const flip = d.flip || 1;
      const ox = d.x;
      const oy = -(d.y - (d.settleY || 0));
      const oz = App.getDecorZ(d);
      const cD = Math.cos(d.rot || 0), sD = Math.sin(d.rot || 0);

      if (d.type === 'wood') {
        const addW = (x0, y0, z0, x1, y1, z1, r0, r1) => {
          pushWoodCapsule(
            ox + rotOffX(x0 * flip * sc, z0 * sc, cD, sD), oy + y0 * sc, oz + rotOffZ(x0 * flip * sc, z0 * sc, cD, sD),
            ox + rotOffX(x1 * flip * sc, z1 * sc, cD, sD), oy + y1 * sc, oz + rotOffZ(x1 * flip * sc, z1 * sc, cD, sD),
            r0 * sc, r1 * sc, 2, d.id
          );
        };
        // 主幹 3 段 + 上分岔 2 段 + 根部支撐 1 段
        addW(-64, -6, 4, -24, 16, -2, 10.6, 8.2);
        addW(-24, 16, -2, 24, 42, -5, 8.2, 5.6);
        addW(24, 42, -5, 68, 68, 2, 5.6, 3.2);
        addW(-14, 22, -1, -6, 52, 6, 5.6, 3.6);
        addW(-6, 52, 6, 6, 84, 10, 3.6, 1.8);
        addW(-42, 6, 2, -58, -4, 16, 5.4, 2.0);
      } else if (d.type === 'cave') {
        const addC = (x0, y0, z0, x1, y1, z1, r0, r1) => {
          pushWoodCapsule(
            ox + rotOffX(x0 * flip * sc, z0 * sc, cD, sD), oy + y0 * sc, oz + rotOffZ(x0 * flip * sc, z0 * sc, cD, sD),
            ox + rotOffX(x1 * flip * sc, z1 * sc, cD, sD), oy + y1 * sc, oz + rotOffZ(x1 * flip * sc, z1 * sc, cD, sD),
            r0 * sc, r1 * sc, 3, d.id
          );
        };
        // 盤根拱門頂部與左右拱柱（保留下方樹洞內部空間供米蝦躲藏！）
        addC(-52, -3, 6, -24, 30, 4, 7.2, 6.4);
        addC(-24, 30, 4, 10, 41, 2, 6.4, 6.2);
        addC(10, 41, 2, 42, 24, 4, 6.2, 5.8);
        addC(42, 24, 4, 54, -4, 8, 5.8, 5.0);
      }
    }
  }

  // ============================================================================
  // Narrow Phase 窄域幾何求交（全程複用 out 結構，零 GC）
  // ============================================================================

  // 1. Sphere vs Sphere
  function intersectSphereSphere(ax, ay, az, ar, bx, by, bz, br, out = _hitOut) {
    const dx = ax - bx;
    const dy = ay - by;
    const dz = az - bz;
    const rSum = ar + br;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= rSum * rSum) {
      out.hit = false;
      out.depth = 0;
      return out;
    }
    const dist = Math.sqrt(distSq);
    if (dist > 1e-5) {
      const inv = 1 / dist;
      out.normal[0] = dx * inv;
      out.normal[1] = dy * inv;
      out.normal[2] = dz * inv;
    } else {
      out.normal[0] = 1;
      out.normal[1] = 0;
      out.normal[2] = 0;
    }
    out.hit = true;
    out.depth = rSum - dist;
    return out;
  }

  // 2. Sphere vs 3D Tapered Capsule（3D 漸縮沉木枝幹／樹根膠囊精確求交！）
  function intersectSphereTaperedCapsule(sx, sy, sz, sr, ax, ay, az, bx, by, bz, rA, rB, out = _hitOut) {
    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const abLenSq = abx * abx + aby * aby + abz * abz;
    let t = 0;
    if (abLenSq > 1e-6) {
      t = ((sx - ax) * abx + (sy - ay) * aby + (sz - az) * abz) / abLenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const cz = az + abz * t;
    const capR = rA + (rB - rA) * t;
    const rSum = sr + capR;

    const dx = sx - cx;
    const dy = sy - cy;
    const dz = sz - cz;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= rSum * rSum) {
      out.hit = false;
      out.depth = 0;
      return out;
    }
    const dist = Math.sqrt(distSq);
    if (dist > 1e-5) {
      const inv = 1 / dist;
      out.normal[0] = dx * inv;
      out.normal[1] = dy * inv;
      out.normal[2] = dz * inv;
    } else {
      out.normal[0] = 0;
      out.normal[1] = 1;
      out.normal[2] = 0;
    }
    out.hit = true;
    out.depth = rSum - dist;
    return out;
  }

  // 3. Sphere vs 3D Ellipsoid（青龍石山岳、青龍添石、小榕石）
  function intersectSphereEllipsoid(sx, sy, sz, sr, ex, ey, ez, rx, ry, rz, out = _hitOut, cosR = 1, sinR = 0) {
    const irx = 1 / Math.max(1, rx + sr);
    const iry = 1 / Math.max(1, ry + sr);
    const irz = 1 / Math.max(1, rz + sr);
    // 換到橢球的局部座標（橢球可水平旋轉）
    const wdx = sx - ex, wdz = sz - ez;
    const qx = (wdx * cosR - wdz * sinR) * irx;
    const qy = (sy - ey) * iry;
    const qz = (wdx * sinR + wdz * cosR) * irz;
    const qLenSq = qx * qx + qy * qy + qz * qz;
    if (qLenSq >= 1.0) {
      out.hit = false;
      out.depth = 0;
      return out;
    }

    const gx = qx * irx;
    const gy = qy * iry;
    const gz = qz * irz;
    const gLen = Math.hypot(gx, gy, gz);
    if (gLen > 1e-6) {
      // 法線轉回世界座標
      const nlx = gx / gLen, nlz = gz / gLen;
      out.normal[0] = nlx * cosR + nlz * sinR;
      out.normal[1] = gy / gLen;
      out.normal[2] = -nlx * sinR + nlz * cosR;
    } else {
      out.normal[0] = 0;
      out.normal[1] = 1;
      out.normal[2] = 0;
    }

    const qLen = Math.sqrt(qLenSq);
    const avgR = (rx + ry + rz) * 0.3333 + sr;
    out.hit = true;
    out.depth = (1.0 - qLen) * Math.min(rx + sr, avgR);
    return out;
  }

  // 4. Sphere vs Vertical Cylinder
  function intersectSphereCylinderY(sx, sy, sz, sr, cx, cyMin, cyMax, cz, cr, out = _hitOut) {
    if (sy + sr < cyMin || sy - sr > cyMax) {
      out.hit = false;
      out.depth = 0;
      return out;
    }
    const dx = sx - cx;
    const dz = sz - cz;
    const rSum = sr + cr;
    const distSq = dx * dx + dz * dz;
    if (distSq >= rSum * rSum) {
      out.hit = false;
      out.depth = 0;
      return out;
    }
    const dist = Math.sqrt(distSq);
    if (dist > 1e-5) {
      out.normal[0] = dx / dist;
      out.normal[1] = 0;
      out.normal[2] = dz / dist;
    } else {
      out.normal[0] = -1;
      out.normal[1] = 0;
      out.normal[2] = 0;
    }
    out.hit = true;
    out.depth = rSum - dist;
    return out;
  }

  // 5. Sphere vs Hollow Annular Glass Dish（超白玻璃餵食皿：中空環壁 + 皿底）
  function intersectSphereHollowDish(sx, sy, sz, sr, dxCenter, dishBaseY3D, dzCenter, ringR = 35.2, wallHalfT = 1.8, wallH = 9.8, out = _hitOut) {
    const rx = sx - dxCenter;
    const rz = sz - dzCenter;
    const radialDist = Math.hypot(rx, rz);

    if (radialDist > 1e-4) {
      const clampedWallY = Math.max(dishBaseY3D + 1.2, Math.min(dishBaseY3D + wallH, sy));
      const dRadial = radialDist - ringR;
      const dVert = sy - clampedWallY;
      const tubeHitR = wallHalfT + sr;
      const distTubeSq = dRadial * dRadial + dVert * dVert;

      if (distTubeSq < tubeHitR * tubeHitR) {
        const distTube = Math.sqrt(distTubeSq);
        const ux = rx / radialDist;
        const uz = rz / radialDist;
        if (distTube > 1e-5) {
          const nRad = dRadial / distTube;
          const nY = dVert / distTube;
          out.normal[0] = ux * nRad;
          out.normal[1] = nY;
          out.normal[2] = uz * nRad;
        } else {
          out.normal[0] = ux;
          out.normal[1] = 0;
          out.normal[2] = uz;
        }
        out.hit = true;
        out.depth = tubeHitR - distTube;
        return out;
      }
    }

    if (radialDist < ringR + wallHalfT) {
      const plateCenterY = dishBaseY3D + 0.9;
      const plateHalfT = 0.95 + sr;
      const dyPlate = sy - plateCenterY;
      if (Math.abs(dyPlate) < plateHalfT) {
        out.normal[0] = 0;
        out.normal[1] = dyPlate >= 0 ? 1 : -1;
        out.normal[2] = 0;
        out.hit = true;
        out.depth = plateHalfT - Math.abs(dyPlate);
        return out;
      }
    }

    out.hit = false;
    out.depth = 0;
    return out;
  }

  // 6. 3D Ray vs Rimless Crystal Glass Tank AABB（Slab Method，供玩家點擊任一面超白玻璃壁精準激發 3D 震波！）
  function intersectRayTankGlassBox(ox, oy, oz, dx, dy, dz, out = _rayHitOut) {
    const xMin = state.tankLeft;
    const xMax = state.tankRight;
    const halfZ = state.halfDepth || 220;
    const zMin = -halfZ;
    const zMax = halfZ;
    const yMin = -state.tankBottom;
    const yMax = -state.tankTop;

    let tMin = -Infinity;
    let tMax = Infinity;
    let enterAxis = 0; // 0:X, 1:Y, 2:Z
    let enterSign = 1;

    // X slabs
    if (Math.abs(dx) < 1e-6) {
      if (ox < xMin || ox > xMax) { out.hit = false; return out; }
    } else {
      const invX = 1 / dx;
      let t1 = (xMin - ox) * invX;
      let t2 = (xMax - ox) * invX;
      let sgn = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sgn = 1; }
      if (t1 > tMin) { tMin = t1; enterAxis = 0; enterSign = sgn; }
      if (t2 < tMax) tMax = t2;
    }

    // Y slabs
    if (Math.abs(dy) < 1e-6) {
      if (oy < yMin || oy > yMax) { out.hit = false; return out; }
    } else {
      const invY = 1 / dy;
      let t1 = (yMin - oy) * invY;
      let t2 = (yMax - oy) * invY;
      let sgn = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sgn = 1; }
      if (t1 > tMin) { tMin = t1; enterAxis = 1; enterSign = sgn; }
      if (t2 < tMax) tMax = t2;
    }

    // Z slabs
    if (Math.abs(dz) < 1e-6) {
      if (oz < zMin || oz > zMax) { out.hit = false; return out; }
    } else {
      const invZ = 1 / dz;
      let t1 = (zMin - oz) * invZ;
      let t2 = (zMax - oz) * invZ;
      let sgn = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sgn = 1; }
      if (t1 > tMin) { tMin = t1; enterAxis = 2; enterSign = sgn; }
      if (t2 < tMax) tMax = t2;
    }

    if (tMax < 0 || tMin > tMax) {
      out.hit = false;
      return out;
    }

    // 若鏡頭在魚缸外，取入射玻璃壁 tMin；若鏡頭已潛入水底，取視線前方的出射玻璃壁 tMax！
    const camInside = tMin < 0;
    const tHit = camInside ? tMax : tMin;
    if (tHit <= 0) { out.hit = false; return out; }

    const hx = ox + dx * tHit;
    const hy = oy + dy * tHit;
    const hz = oz + dz * tHit;

    out.hit = true;
    out.x = hx;
    out.y2d = -hy;
    out.z = hz;

    if (!camInside) {
      out.nx = enterAxis === 0 ? enterSign : 0;
      out.ny = enterAxis === 1 ? enterSign : 0;
      out.nz = enterAxis === 2 ? enterSign : 0;
    } else {
      // 水下由內往外點玻璃壁時，依最貼近哪一面決定壁面法線
      const dL = Math.abs(hx - xMin), dR = Math.abs(hx - xMax);
      const dB = Math.abs(hz - zMin), dF = Math.abs(hz - zMax);
      const minD = Math.min(dL, dR, dB, dF);
      out.nx = minD === dL ? 1 : (minD === dR ? -1 : 0);
      out.ny = 0;
      out.nz = minD === dB ? 1 : (minD === dF ? -1 : 0);
    }

    if (Math.abs(out.nx) > 0.5) out.face = out.nx < 0 ? 'left' : 'right';
    else if (Math.abs(out.ny) > 0.5) out.face = out.ny > 0 ? 'top' : 'bottom';
    else out.face = out.nz > 0 ? 'front' : 'back';

    return out;
  }

  // 7. 具向蝦身膠囊 vs 六面超白玻璃缸壁約束（確保蝦頭劍鼻、長觸鬚與尾扇絕不穿出四面玻璃壁外！）
  function resolveTankGlassForShrimp(s) {
    const halfZ = state.halfDepth || 220;
    const sc = (s.scale || 1.0) * 0.66;
    const halfLen = 14.2 * sc; // 含額角與尾扇之半身長
    const bodyRad = 3.2 * sc;

    // 依米蝦當前 3D 朝向 yaw 計算在 X 與 Z 軸上的真實投影半徑！
    const absCosY = Math.abs(Math.cos(s.yaw || 0));
    const absSinY = Math.abs(Math.sin(s.yaw || 0));
    const extX = absCosY * halfLen + bodyRad + GLASS_INNER_MARGIN;
    const extZ = absSinY * halfLen + bodyRad + GLASS_INNER_MARGIN;

    const minX = state.tankLeft + extX;
    const maxX = state.tankRight - extX;
    const minZ = -halfZ + extZ;
    const maxZ = halfZ - extZ;

    let hitWallX = 0; // -1: 撞左玻璃, +1: 撞右玻璃
    let hitWallZ = 0; // -1: 撞後玻璃, +1: 撞前玻璃

    if (s.x < minX) { s.x = minX; hitWallX = -1; }
    else if (s.x > maxX) { s.x = maxX; hitWallX = 1; }

    if (s.zDepth < minZ) { s.zDepth = minZ; hitWallZ = -1; }
    else if (s.zDepth > maxZ) { s.zDepth = maxZ; hitWallZ = 1; }

    // 撞擊超白玻璃壁時的真實物理反應：彈射減速反彈／巡游沿玻璃內壁切線優雅轉向滑行！
    if (hitWallX !== 0) {
      if (s.behavior === 'dash') {
        if (s.vx * hitWallX > 0) s.vx *= -0.24;
      } else if (s.behavior === 'swim' || s.behavior === 'walk') {
        s.facing = hitWallX < 0 ? 1 : -1;
        if (s.behavior === 'swim') {
          s.targetX = Math.max(minX + 12, Math.min(maxX - 12, s.x - hitWallX * 65));
        } else {
          s.targetX = s.x - hitWallX * (45 + Math.random() * 60);
        }
      }
    }

    if (hitWallZ !== 0) {
      if (s.behavior === 'dash' && typeof s.vz === 'number') {
        if (s.vz * hitWallZ > 0) s.vz *= -0.24;
      } else if (s.behavior === 'swim' || s.behavior === 'walk') {
        s.homeZ = Math.max(minZ + 10, Math.min(maxZ - 10, s.zDepth - hitWallZ * 55));
        // 若幾乎垂直撞向前／後超白玻璃，自動將視線順著玻璃平面偏轉滑行
        if (absSinY > 0.65 && s.customYaw !== null) {
          s.customYaw = s.facing === 1 ? 0 : Math.PI;
        }
      }
    }

    // 考慮四面玻璃壁毛細現象彎月面（Meniscus）與水面邊界、缸底玻璃板
    const dWall = Math.min(s.x - state.tankLeft, state.tankRight - s.x, s.zDepth - (-halfZ), halfZ - s.zDepth);
    const meniscusOffset = 2.6 * Math.exp(-Math.max(0, dWall) / 12);
    const waterTopY2D = state.tankTop + (state.tankBottom - state.tankTop) * 0.082 - meniscusOffset;
    const maxBottomY2D = Math.min(state.tankBottom - GLASS_INNER_MARGIN, App.getSubstrateY(s.x, s.zDepth) - 2);

    if (s.y < waterTopY2D) {
      s.y = waterTopY2D;
      if (s.vy < 0) s.vy *= -0.25;
    } else if (s.y > maxBottomY2D) {
      s.y = maxBottomY2D;
      if (s.vy > 0) s.vy = 0;
    }

    return hitWallX !== 0 || hitWallZ !== 0;
  }

  // 計算底床 3D 接觸面法線傾角
  function computeTerrainSlopeAngles(x, z, sampleSpan = 16, out = _slopeOut) {
    if (typeof App.getSubstrateY !== 'function') {
      out.tiltX = 0;
      out.tiltZ = 0;
      return out;
    }
    const hL = -App.getSubstrateY(x - sampleSpan, z);
    const hR = -App.getSubstrateY(x + sampleSpan, z);
    const hB = -App.getSubstrateY(x, z - sampleSpan);
    const hF = -App.getSubstrateY(x, z + sampleSpan);
    const dhdx = (hR - hL) / (2 * sampleSpan);
    const dhdz = (hF - hB) / (2 * sampleSpan);
    out.tiltZ = Math.max(-0.24, Math.min(0.24, Math.atan(dhdx) * 0.78));
    out.tiltX = Math.max(-0.22, Math.min(0.22, -Math.atan(dhdz) * 0.78));
    return out;
  }

  // 世界座標 <-> 餵食皿局部座標（皿身旋轉為 Euler XYZ = Rx(tiltX)·Rz(tiltZ)）
  const _trayLocal = { x: 0, y: 0, z: 0 };
  const _trayNormal = { x: 0, y: 0, z: 0 };
  function trayWorldToLocal(px, py, pz, cx, cy, cz, cX, sX, cZ, sZ, out = _trayLocal) {
    const x = px - cx, y = py - cy, z = pz - cz;
    const y1 = y * cX + z * sX;      // Rx^T
    const z1 = -y * sX + z * cX;
    out.x = x * cZ + y1 * sZ;        // Rz^T
    out.y = -x * sZ + y1 * cZ;
    out.z = z1;
    return out;
  }
  function trayLocalDirToWorld(nx, ny, nz, cX, sX, cZ, sZ, out = _trayNormal) {
    const x1 = nx * cZ - ny * sZ;    // Rz
    const y1 = nx * sZ + ny * cZ;
    out.x = x1;                      // Rx
    out.y = y1 * cX - nz * sX;
    out.z = y1 * sX + nz * cX;
    return out;
  }

  // ========================================================================
  // 餵食皿貼地姿態：以皿底整個圓形足跡取樣地形，擬合傾斜平面，
  // 再把皿底抬到「任何一點都不會被底砂蓋過」的高度（避免黑土／白砂穿出皿底）
  // ========================================================================
  const TRAY_SINK = 0.6; // 皿底微微嵌入底砂的深度，看起來自然落地
  const _trayRings = [0, 8, 16, 24, 30, 33, 35.5];
  const _trayDirs = 16;
  // 預配置取樣緩衝（每點 dx, dz, h, r）：fitTrayPose 會在固定步長內被呼叫，不可每次配置新陣列
  const _traySamples = new Float32Array((1 + (_trayRings.length - 1) * _trayDirs) * 4);
  const _trayFitKey = { x: NaN, z: NaN, style: '', tl: NaN, tr: NaN, hz: NaN };
  // 皿外底在半徑 r 處的局部高度（對應 createFeedingTrayMesh 的 Lathe 輪廓）
  function trayUndersideAt(r) {
    if (r <= 30) return (r / 30) * 0.5;
    if (r <= 35) return 0.5 + ((r - 30) / 5) * 2.7;
    return 3.2 + ((Math.min(r, 37) - 35) / 2) * 6.3;
  }

  function fitTrayPose(tray) {
    if (!tray || typeof App.getSubstrateY !== 'function') return;
    const cx = tray.x;
    const cz = typeof tray.z === 'number' ? tray.z : 114;
    const hz = state.halfDepth || 220;
    // 位置與地形都沒變時沿用上次結果（此函式也會在每個物理步長被呼叫）
    const K = _trayFitKey;
    if (K.x === cx && K.z === cz && K.style === state.layoutStyle && K.tl === state.tankLeft &&
        K.tr === state.tankRight && K.hz === hz && typeof tray.y === 'number') {
      return;
    }
    K.x = cx; K.z = cz; K.style = state.layoutStyle; K.tl = state.tankLeft; K.tr = state.tankRight; K.hz = hz;
    const samples = _traySamples;
    let n4 = 0;
    let sumH = 0;
    for (let ri = 0; ri < _trayRings.length; ri++) {
      const r = _trayRings[ri];
      const n = r === 0 ? 1 : _trayDirs;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + ri * 0.21;
        const dx = r * Math.cos(a);
        const dz = r * Math.sin(a);
        const sz = Math.max(-hz, Math.min(hz, cz + dz));
        const h = -App.getSubstrateY(cx + dx, sz);
        samples[n4] = dx; samples[n4 + 1] = dz; samples[n4 + 2] = h; samples[n4 + 3] = r;
        n4 += 4;
        sumH += h;
      }
    }
    const count = n4 / 4;
    const meanH = sumH / count;
    // 對稱取樣：最小平方平面斜率可直接分開求
    let sxx = 0, szz = 0, sxh = 0, szh = 0;
    for (let i = 0; i < n4; i += 4) {
      const dx = samples[i], dz = samples[i + 1], dh = samples[i + 2] - meanH;
      sxx += dx * dx; szz += dz * dz; sxh += dx * dh; szh += dz * dh;
    }
    const slopeX = sxx > 1e-6 ? sxh / sxx : 0;
    const slopeZ = szz > 1e-6 ? szh / szz : 0;
    const tiltZ = Math.max(-0.32, Math.min(0.32, Math.atan(slopeX)));
    const tiltX = Math.max(-0.32, Math.min(0.32, -Math.atan(slopeZ)));
    // 與 Three.js／Cannon 旋轉後皿底實際高度一致（繞 Z 傾斜 -> dx·sin，繞 X 傾斜 -> -dz·sin）
    const aX = Math.sin(tiltZ);
    const aZ = -Math.sin(tiltX);

    // 找出皿底必須抬到的最低高度：每個取樣點的皿外底都要高於（地形 - 微嵌深度）
    let base3D = -Infinity;
    for (let i = 0; i < n4; i += 4) {
      const dx = samples[i], dz = samples[i + 1], h = samples[i + 2], r = samples[i + 3];
      const need = h - TRAY_SINK - aX * dx - aZ * dz - trayUndersideAt(r);
      if (need > base3D) base3D = need;
    }

    tray.tiltX = tiltX;
    tray.tiltZ = tiltZ;
    // 渲染與物理都以 base3D = -(tray.y - settleY) - 2 擺放皿身
    tray.y = -base3D - 2;
  }

  // 造景／食盤放下後的水下緩降落底（stepHardscapeSettling 每步呼叫）；回傳是否有沉木仍在沉降
  const SETTLE_GRAV = 220;
  function settleHardscapeItem(obj, oz, isTray, dt) {
    if (!obj) return false;
    // 餵食皿的傾斜由 fitTrayPose 依整個皿底足跡擬合，這裡不可再用單點坡度覆蓋
    if (!isTray) {
      const slopes = computeTerrainSlopeAngles(obj.x, oz, 14, _slopeOut);
      obj.tiltX = slopes.tiltX;
      obj.tiltZ = slopes.tiltZ;
    }
    let woodSettling = false;
    if ((obj.settleY || 0) > 0.01 || (obj.settleVy || 0) > 0.01) {
      // 沉木具較高水阻緩沉感，青龍石則沉穩紮實落底
      const gravMul = obj.type === 'wood' || obj.type === 'cave' ? 0.72 : 1.0;
      obj.settleVy = Math.min(115, (obj.settleVy || 0) + SETTLE_GRAV * gravMul * dt);
      obj.settleY = (obj.settleY || 0) - obj.settleVy * dt;
      if (obj.type === 'wood' || obj.type === 'cave') woodSettling = true;
      if (obj.settleY <= 0) {
        obj.settleY = 0;
        obj.settleVy = 0;
        // 落底瞬間的揚沙粒子（只在落地當下觸發一次）
        const onSand = typeof App.getSandMix === 'function' && App.getSandMix(obj.x, oz) > 0.4;
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + Math.random() * 0.5;
          const r = isTray ? 32 : (obj.type === 'wood' ? 28 : 20);
          state.particles.push({
            x: obj.x + Math.cos(ang) * r,
            y: obj.y - 1,
            z: oz + Math.sin(ang) * r,
            vx: Math.cos(ang) * (16 + Math.random() * 14),
            vy: -8 - Math.random() * 12,
            r: 1.3 + Math.random() * 1.1,
            life: 0.55,
            maxLife: 0.55,
            color: onSand ? 'rgba(235, 228, 212, 0.72)' : 'rgba(94, 82, 68, 0.68)'
          });
        }
      }
    }
    return woodSettling;
  }

  // 圓盤（中心 x,z、半徑 R）是否壓到任何黑岩的實際足跡
  function blackRockOverlap(x, z, R) {
    const rocks = state.rocks || [];
    for (let i = 0; i < rocks.length; i++) {
      const rk = rocks[i];
      if (!rk.field) continue;
      const dx = x - rk.x, dz = z - rk.z;
      const lim = rk.field.maxRim + R;
      if (dx * dx + dz * dz > lim * lim) continue;
      const ang = Math.atan2(dx * rk.sinR + dz * rk.cosR, dx * rk.cosR - dz * rk.sinR);
      const minSep = App.BlackRock.rimRadius(rk.field, ang) + R + 1;
      if (dx * dx + dz * dz < minSep * minSep) return true;
    }
    return false;
  }

  // 由近到遠繞放下點搜尋：第一個「完整解算後不壓岩」的位置即為結果
  function spiralFindClear(engine, kind, decor, cx, cz, R, out) {
    const sx = out.x, sz = out.z;
    for (let rad = 10; rad <= 420; rad += 10) {
      const steps = Math.max(12, Math.round(rad / 6));
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const px = cx + Math.cos(a) * rad, pz = cz + Math.sin(a) * rad;
        if (kind === 'tray') engine._resolveTrayCore(px, pz, out);
        else engine._resolveDecorCore(decor, px, pz, out);
        if (!blackRockOverlap(out.x, out.z, R)) return out;
      }
    }
    out.x = sx;
    out.z = sz;
    return out;
  }

  function getDecorFootprintRadius(d) {
    const sc = d.scale || 1.0;
    if (d.type === 'wood') return 38 * sc;
    if (d.type === 'cave') return 38 * sc;
    if (d.type === 'seiryu') return 26 * sc;
    if (d.type === 'shell') return 21 * sc;
    if (d.type === 'moss' || d.type === 'riccia') return 24 * sc;
    return 14 * sc;
  }

  // 旋轉過的造景：四個方向都用最大的那個半徑（保守估計，絕不穿出玻璃）
  function getDecorGlassExtents(d, out = _extOut) {
    getDecorGlassExtentsRaw(d, out);
    if (d.rot) {
      const m = Math.max(out.leftR, out.rightR, out.backR, out.frontR);
      out.leftR = m;
      out.rightR = m;
      out.backR = m;
      out.frontR = m;
    }
    return out;
  }

  // 計算造景（特別是長枝沉木 wood 與盤根樹洞 cave）考慮左右翻轉（flip）後的真實四向玻璃防穿出半徑！
  function getDecorGlassExtentsRaw(d, out = _extOut) {
    const sc = d.scale || 1.0;
    const flip = d.flip || 1;
    if (d.type === 'wood') {
      // createWoodMesh 主幹橫跨 localX: [-68 .. +71] * flip * sc, localZ: [-10 .. +20] * sc
      out.leftR  = (flip === 1 ? 68 : 72) * sc + GLASS_INNER_MARGIN + 3;
      out.rightR = (flip === 1 ? 72 : 68) * sc + GLASS_INNER_MARGIN + 3;
      out.backR  = 16 * sc + GLASS_INNER_MARGIN + 3;
      out.frontR = 22 * sc + GLASS_INNER_MARGIN + 3;
      return out;
    }
    if (d.type === 'cave') {
      out.leftR  = 60 * sc + GLASS_INNER_MARGIN + 3;
      out.rightR = 62 * sc + GLASS_INNER_MARGIN + 3;
      out.backR  = 24 * sc + GLASS_INNER_MARGIN + 3;
      out.frontR = 30 * sc + GLASS_INNER_MARGIN + 3;
      return out;
    }
    if (d.type === 'moss') {
      out.leftR = 66 * sc; out.rightR = 66 * sc; out.backR = 34 * sc; out.frontR = 34 * sc;
      return out;
    }
    const r = Math.max(24, getDecorFootprintRadius(d) + 6);
    out.leftR = r; out.rightR = r; out.backR = r; out.frontR = r;
    return out;
  }

  // Column-Major Float32Array(16) TRS 矩陣寫入器（Translation 位於 12, 13, 14）
  function writeTRSMat4(out16, offset, tx, ty, tz, qx, qy, qz, qw, sx, sy, sz) {
    const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
    const xx = qx * x2, xy = qx * y2, xz = qx * z2;
    const yy = qy * y2, yz = qy * z2, zz = qz * z2;
    const wx = qw * x2, wy = qw * y2, wz = qw * z2;

    out16[offset + 0]  = (1 - (yy + zz)) * sx;
    out16[offset + 1]  = (xy + wz) * sx;
    out16[offset + 2]  = (xz - wy) * sx;
    out16[offset + 3]  = 0;

    out16[offset + 4]  = (xy - wz) * sy;
    out16[offset + 5]  = (1 - (xx + zz)) * sy;
    out16[offset + 6]  = (yz + wx) * sy;
    out16[offset + 7]  = 0;

    out16[offset + 8]  = (xz + wy) * sz;
    out16[offset + 9]  = (yz - wx) * sz;
    out16[offset + 10] = (1 - (xx + yy)) * sz;
    out16[offset + 11] = 0;

    out16[offset + 12] = tx;
    out16[offset + 13] = ty;
    out16[offset + 14] = tz;
    out16[offset + 15] = 1;
  }

  App.PhysicsEngine = {
    FIXED_DT,
    MAX_FRAME_DT,
    fitTrayPose,
    intersectSphereBlackRock,
    MAX_SUBSTEPS,
    writeTRSMat4,
    intersectSphereSphere,
    intersectSphereTaperedCapsule,
    intersectSphereEllipsoid,
    intersectSphereCylinderY,
    intersectSphereHollowDish,
    intersectRayTankGlassBox,
    resolveTankGlassForShrimp,
    computeTerrainSlopeAngles,
    getDecorFootprintRadius,
    rebuildWoodCapsules,

    enabled: false,
    world: null,
    glassMat: null,
    stoneMat: null,
    woodMat: null,
    pelletMat: null,
    floorBody: null,
    walls: { left: null, right: null, back: null, front: null },
    trayBody: null,
    staticRockBodies: [],
    decorStoneBodies: new Map(),
    lastTrayPos: { x: 0, y: 0, z: 28 },
    trayRingRadius: 35.2,
    pelletRadius: 3.3,

    init() {
      if (typeof CANNON === 'undefined') {
        rebuildWoodCapsules();
        return;
      }
      try {
        this.world = new CANNON.World();
        this.world.gravity.set(0, -102, 0);
        this.world.broadphase = new CANNON.NaiveBroadphase();
        this.world.solver.iterations = 12;
        this.world.allowSleep = true;

        this.glassMat = new CANNON.Material('adaGlass');
        this.stoneMat = new CANNON.Material('seiryuStone');
        this.woodMat = new CANNON.Material('bogWood');
        this.pelletMat = new CANNON.Material('shrimpPellet');

        this.world.addContactMaterial(new CANNON.ContactMaterial(this.glassMat, this.pelletMat, {
          friction: 0.24,
          restitution: 0.14
        }));
        this.world.addContactMaterial(new CANNON.ContactMaterial(this.stoneMat, this.pelletMat, {
          friction: 0.36,
          restitution: 0.20
        }));
        this.world.addContactMaterial(new CANNON.ContactMaterial(this.woodMat, this.pelletMat, {
          friction: 0.42,
          restitution: 0.14
        }));
        this.world.addContactMaterial(new CANNON.ContactMaterial(this.pelletMat, this.pelletMat, {
          friction: 0.34,
          restitution: 0.18
        }));

        this.floorBody = new CANNON.Body({ mass: 0, material: this.glassMat });
        this.floorBody.addShape(new CANNON.Plane());
        this.floorBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
        this.world.addBody(this.floorBody);

        this.walls.left = new CANNON.Body({ mass: 0, material: this.glassMat });
        this.walls.left.addShape(new CANNON.Plane());
        this.walls.left.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), Math.PI / 2);
        this.world.addBody(this.walls.left);

        this.walls.right = new CANNON.Body({ mass: 0, material: this.glassMat });
        this.walls.right.addShape(new CANNON.Plane());
        this.walls.right.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -Math.PI / 2);
        this.world.addBody(this.walls.right);

        this.walls.back = new CANNON.Body({ mass: 0, material: this.glassMat });
        this.walls.back.addShape(new CANNON.Plane());
        this.world.addBody(this.walls.back);

        this.walls.front = new CANNON.Body({ mass: 0, material: this.glassMat });
        this.walls.front.addShape(new CANNON.Plane());
        this.walls.front.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), Math.PI);
        this.world.addBody(this.walls.front);

        this.trayBody = this.createTrayColliderBody();
        this.world.addBody(this.trayBody);

        this.enabled = true;
        this.syncBounds();
        this.syncTray(true);
      } catch (_) {
        this.enabled = false;
        rebuildWoodCapsules();
      }
    },

    createTrayColliderBody() {
      const body = new CANNON.Body({ mass: 0, material: this.glassMat });
      const baseHalf = new CANNON.Vec3(25.2, 1.4, 25.2);
      for (let i = 0; i < 4; i++) {
        const q = new CANNON.Quaternion();
        q.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), (i * Math.PI) / 8);
        body.addShape(new CANNON.Box(baseHalf), new CANNON.Vec3(0, 0.4, 0), q);
      }
      const segments = 16;
      const ringR = this.trayRingRadius;
      const wallShape = new CANNON.Box(new CANNON.Vec3(2.2, 5.4, 7.4));
      for (let i = 0; i < segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        const q = new CANNON.Quaternion();
        q.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -theta);
        body.addShape(wallShape, new CANNON.Vec3(Math.cos(theta) * ringR, 6.2, Math.sin(theta) * ringR), q);
      }
      return body;
    },

    removeBodySafe(body) {
      if (!this.world || !body) return;
      if (typeof this.world.removeBody === 'function') this.world.removeBody(body);
      else if (typeof this.world.remove === 'function') this.world.remove(body);
    },

    syncStaticRocks() {
      rebuildWoodCapsules();
      if (!this.enabled || !this.world) return;
      for (let i = 0; i < this.staticRockBodies.length; i++) {
        this.removeBodySafe(this.staticRockBodies[i]);
      }
      this.staticRockBodies.length = 0;

      const rocks = state.rocks || [];
      for (let i = 0; i < rocks.length; i++) {
        const rk = rocks[i];
        // 黑岩不放粗略球體：飼料在 step() 內以實際高度場校正（intersectSphereBlackRock）
        if (rk.field) continue;
        const rz = rk.rz || (rk.rx * 0.85);
        const body = new CANNON.Body({ mass: 0, material: this.stoneMat });
        const coreR = Math.min(rk.rx, rk.ry, rz) * 0.76;
        body.addShape(new CANNON.Sphere(Math.max(8, coreR)));
        body.position.set(rk.x, -rk.y, rk.z || 0);
        this.world.addBody(body);
        this.staticRockBodies.push(body);
      }
    },

    syncDecorStoneBodies() {
      rebuildWoodCapsules();
      if (!this.enabled || !this.world) return;
      const decors = state.decorations || [];
      let seenCount = 0;
      for (let i = 0; i < decors.length; i++) {
        const d = decors[i];
        if (d.type !== 'seiryu' && d.type !== 'shell') continue;
        seenCount++;
        const dz = App.getDecorZ(d);
        const settleOff = d.settleY || 0;
        const rad = (d.type === 'seiryu' ? 21 : 16) * (d.scale || 1);
        const yOff = (d.type === 'seiryu' ? 12 : 7) * (d.scale || 1);
        let body = this.decorStoneBodies.get(d.id);
        if (!body) {
          body = new CANNON.Body({ mass: 0, material: this.stoneMat });
          body.addShape(new CANNON.Sphere(rad));
          this.world.addBody(body);
          this.decorStoneBodies.set(d.id, body);
        } else if (body.shapes[0] && Math.abs(body.shapes[0].radius - rad) > 0.5) {
          body.shapes[0].radius = rad;
          body.updateBoundingRadius();
        }
        body.position.set(d.x, -(d.y - settleOff) + yOff, dz);
        body.aabbNeedsUpdate = true;
      }

      if (this.decorStoneBodies.size !== seenCount) {
        for (const [id, body] of this.decorStoneBodies.entries()) {
          const stillExists = decors.some((d) => d.id === id && (d.type === 'seiryu' || d.type === 'shell'));
          if (!stillExists) {
            this.removeBodySafe(body);
            this.decorStoneBodies.delete(id);
          }
        }
      }
    },

    syncBounds() {
      rebuildWoodCapsules();
      if (!this.enabled || !this.world) return;
      // 精確對齊四面無邊框超白玻璃內表面
      const wallZ = Math.max(70, (state.halfDepth || 220) - GLASS_INNER_MARGIN);
      this.floorBody.position.set(state.width * 0.5, -(state.tankBottom - GLASS_INNER_MARGIN), 0);
      this.walls.left.position.set(state.tankLeft + GLASS_INNER_MARGIN, -state.height * 0.5, 0);
      this.walls.right.position.set(state.tankRight - GLASS_INNER_MARGIN, -state.height * 0.5, 0);
      this.walls.back.position.set(state.width * 0.5, -state.height * 0.5, -wallZ);
      this.walls.front.position.set(state.width * 0.5, -state.height * 0.5, wallZ);
      this.floorBody.aabbNeedsUpdate = true;
      this.walls.left.aabbNeedsUpdate = true;
      this.walls.right.aabbNeedsUpdate = true;
      this.walls.back.aabbNeedsUpdate = true;
      this.walls.front.aabbNeedsUpdate = true;
      this.syncStaticRocks();
    },

    syncTray(forceInit = false) {
      const tray = state.feedingTray;
      const tz = typeof tray.z === 'number' ? tray.z : 114;
      fitTrayPose(tray);

      if (!this.enabled || !this.trayBody) return;
      const tx = tray.x;
      const ty = -(tray.y - (tray.settleY || 0)) - 2;

      if (forceInit) {
        this.trayBody.position.set(tx, ty, tz);
        this.trayBody.quaternion.setFromEuler(tray.tiltX, 0, tray.tiltZ, 'XYZ');
        this.trayBody.aabbNeedsUpdate = true;
        this.lastTrayPos.x = tx;
        this.lastTrayPos.y = ty;
        this.lastTrayPos.z = tz;
        return;
      }

      const dx = tx - this.lastTrayPos.x;
      const dy = ty - this.lastTrayPos.y;
      const dz = tz - this.lastTrayPos.z;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001 || Math.abs(dz) > 0.001) {
        this.trayBody.position.set(tx, ty, tz);
        this.trayBody.quaternion.setFromEuler(tray.tiltX, 0, tray.tiltZ, 'XYZ');
        this.trayBody.aabbNeedsUpdate = true;
        for (const p of state.pellets) {
          if (!p.body) continue;
          const relX = p.body.position.x - this.lastTrayPos.x;
          const relZ = p.body.position.z - this.lastTrayPos.z;
          const relY = p.body.position.y - this.lastTrayPos.y;
          const rad = Math.hypot(relX, relZ);
          if (rad < this.trayRingRadius + 3 && relY > -4 && relY < 22) {
            p.body.position.x += dx;
            p.body.position.y += dy;
            p.body.position.z += dz;
            p.body.velocity.x -= Math.max(-24, Math.min(24, dx * 3.0));
            p.body.velocity.z -= Math.max(-24, Math.min(24, dz * 3.0));
            p.body.wakeUp();
            p.prevX = p.body.position.x;
            p.prevY3d = p.body.position.y;
            p.prevZ3d = p.body.position.z;
          } else if (rad < this.trayRingRadius + 14 && Math.abs(relY) < 14) {
            p.body.wakeUp();
          }
        }
        this.lastTrayPos.x = tx;
        this.lastTrayPos.y = ty;
        this.lastTrayPos.z = tz;
      }
    },

    // ========================================================================
    // 造景防穿模規範：玻璃餵食皿 vs 四面玻璃缸壁／主景石頭／主景沉木根基／玩家沉木與石頭
    // ========================================================================
    // 擺放結果若仍壓到黑岩（岩山很擠時，推離一顆會撞上另一顆或玻璃），
    // 就從使用者放下的位置往外螺旋搜尋最近的空位
    resolveTrayPlacement(candX, candZ, out = _placeOut) {
      this._resolveTrayCore(candX, candZ, out);
      if (!blackRockOverlap(out.x, out.z, 37.8)) return out;
      return spiralFindClear(this, 'tray', null, candX, candZ, 37.8, out);
    },

    // 自由造景：主景石、黑岩、大流木、水草叢的擺放
    //   - 不穿出玻璃、不壓在餵食皿上
    //   - 石頭、流木之間可以互相倚靠，但不能整顆陷進另一顆（中心距離至少兩者半徑和的 45%）
    //   - 水草叢只限制在玻璃內，可以和其他東西重疊
    // 編輯造景時石頭被拖到蝦身上：把被壓在石面下的蝦直接抬到石面（之後由每步的三球膠囊碰撞接手）
    // 拖曳中石頭一格可能移動數十單位，只靠每步推出會有幾格陷在石頭裡；抬到落腳高度就不會
    liftShrimpsOntoRock(rock) {
      if (!rock) return;
      const R = App.getHardscapeRadius(rock, 'rock') + 26;
      const list = state.shrimps;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const dx = s.x - rock.x;
        const dz = s.zDepth - rock.z;
        if (dx * dx + dz * dz > R * R) continue;
        const perch = App.getPerchY(s.x, s.zDepth);
        if (s.y <= perch + 0.5) continue; // 2D 座標 y 越大越低：比落腳高度低才是壓在石面下
        s.y = perch;
        s.woodDecorId = null;
        s.woodTarget = null;
        s.woodUnder = false;
        s.caveDecorId = null;
        s.mossDecorId = null;
        s.plantTarget = null;
        s.customYaw = null;
        s.isInverted = false;
        s.behavior = 'swim';
        s.targetX = s.x;
        s.targetY = perch;
        s.stateTimer = 1.2;
        if (typeof s.syncPrevPose === 'function') s.syncPrevPose();
      }
    },

    resolveHardscapePlacement(kind, obj, candX, candZ, out = _placeOut) {
      const halfZ = state.halfDepth || 220;
      const isPlant = kind === 'plant';
      const selfR = isPlant ? 12 : App.getHardscapeRadius(obj, kind);
      const glassR = isPlant ? 14 : Math.max(16, selfR * 0.55) + GLASS_INNER_MARGIN;
      const minX = state.tankLeft + glassR;
      const maxX = Math.max(minX + 4, state.tankRight - glassR);
      const minZ = -halfZ + glassR;
      const maxZ = Math.max(minZ + 4, halfZ - glassR);
      let x = Math.max(minX, Math.min(maxX, candX));
      let z = Math.max(minZ, Math.min(maxZ, candZ));

      if (!isPlant) {
        const pushFrom = (ox, oz, minSep) => {
          const dx = x - ox, dz = z - oz;
          const dist = Math.hypot(dx, dz);
          if (dist >= minSep) return;
          if (dist > 1e-4) {
            x += (dx / dist) * (minSep - dist);
            z += (dz / dist) * (minSep - dist);
          } else {
            z += minSep;
          }
        };
        for (let iter = 0; iter < 4; iter++) {
          const tray = state.feedingTray;
          pushFrom(tray.x, typeof tray.z === 'number' ? tray.z : 114, 37.8 + selfR * 0.8);
          const rocks = state.rocks || [];
          for (let i = 0; i < rocks.length; i++) {
            const rk = rocks[i];
            if (rk === obj) continue;
            pushFrom(rk.x, rk.z || 0, (selfR + App.getHardscapeRadius(rk, 'rock')) * 0.45);
          }
          const vWoods = state.valleyWoods || [];
          for (let i = 0; i < vWoods.length; i++) {
            const vw = vWoods[i];
            if (vw === obj) continue;
            pushFrom(vw.x, vw.z || 0, (selfR + App.getHardscapeRadius(vw, 'wood')) * 0.45);
          }
          const decors = state.decorations || [];
          for (let i = 0; i < decors.length; i++) {
            const d = decors[i];
            if (d.type !== 'wood' && d.type !== 'cave' && d.type !== 'seiryu' && d.type !== 'shell') continue;
            pushFrom(d.x, App.getDecorZ(d), (selfR + getDecorFootprintRadius(d)) * 0.6);
          }
          x = Math.max(minX, Math.min(maxX, x));
          z = Math.max(minZ, Math.min(maxZ, z));
        }
      }
      out.x = x;
      out.z = z;
      return out;
    },

    resolveDecorPlacement(decor, candX, candZ, out = _placeOut) {
      this._resolveDecorCore(decor, candX, candZ, out);
      const selfR = getDecorFootprintRadius(decor);
      if (!blackRockOverlap(out.x, out.z, selfR)) return out;
      return spiralFindClear(this, 'decor', decor, candX, candZ, selfR, out);
    },

    _resolveTrayCore(candX, candZ, out = _placeOut) {
      const trayR = 37.8;
      const minX = state.tankLeft + trayR + GLASS_INNER_MARGIN + 2;
      const maxX = state.tankRight - trayR - GLASS_INNER_MARGIN - 2;
      const maxZ = Math.max(50, (state.halfDepth || 220) - trayR - GLASS_INNER_MARGIN - 2);

      let x = Math.max(minX, Math.min(maxX, candX));
      let z = Math.max(-maxZ, Math.min(maxZ, candZ));

      for (let iter = 0; iter < 3; iter++) {
        // 1. 主景青龍石群
        const rocks = state.rocks || [];
        for (let i = 0; i < rocks.length; i++) {
          const rk = rocks[i];
          if (rk.field) {
            // 黑岩：以實際足跡外緣（依方位角）推開
            const dxb = x - rk.x, dzb = z - rk.z;
            const distB = Math.hypot(dxb, dzb);
            const angLocal = Math.atan2(dxb * rk.sinR + dzb * rk.cosR, dxb * rk.cosR - dzb * rk.sinR);
            const minSepB = App.BlackRock.rimRadius(rk.field, angLocal) + trayR + 2;
            if (distB < minSepB) {
              if (distB > 1e-4) {
                x += (dxb / distB) * (minSepB - distB);
                z += (dzb / distB) * (minSepB - distB);
              } else {
                z += minSepB;
              }
            }
            continue;
          }
          const rx = rk.rx * 0.72 + trayR;
          const rz = (rk.rz || rk.rx * 0.82) * 0.72 + trayR;
          // 在石頭局部座標推開，再轉回世界座標（石頭可水平旋轉）
          const cR = rk.cosR ?? 1, sR = rk.sinR ?? 0;
          const wdx = x - rk.x, wdz = z - (rk.z || 0);
          const dx = wdx * cR - wdz * sR;
          const dz = wdx * sR + wdz * cR;
          const normDistSq = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
          if (normDistSq < 1.0) {
            const normDist = Math.sqrt(normDistSq);
            if (normDist > 1e-4) {
              const push = (1.0 / normDist) - 1.0;
              x += rotOffX(dx * push, dz * push, cR, sR);
              z += rotOffZ(dx * push, dz * push, cR, sR);
            } else {
              x += rotOffX(0, rz, cR, sR);
              z += rotOffZ(0, rz, cR, sR);
            }
          }
        }

        // 2. 主景 3D 破水杜鵑沉木根基與前爪根（state.valleyWoods）
        const vWoods = state.valleyWoods || [];
        for (let i = 0; i < vWoods.length; i++) {
          const vw = vWoods[i];
          const dir = vw.side === 'left' ? 1 : -1;
          const sc = vw.scale || 1.0;
          // 根基核心與延伸前爪根接觸圈（跟著流木旋轉）
          const cW = vw.cosR ?? 1, sW = vw.sinR ?? 0;
          const anchors = [
            [vw.x + rotOffX(-16 * dir * sc, -4 * sc, cW, sW), (vw.z || 0) + rotOffZ(-16 * dir * sc, -4 * sc, cW, sW), 28 * sc],
            [vw.x + rotOffX(28 * dir * sc, 48 * sc, cW, sW), (vw.z || 0) + rotOffZ(28 * dir * sc, 48 * sc, cW, sW), 20 * sc]
          ];
          for (let a = 0; a < anchors.length; a++) {
            const minSep = trayR + anchors[a][2];
            const dx = x - anchors[a][0];
            const dz = z - anchors[a][1];
            const dist = Math.hypot(dx, dz);
            if (dist < minSep && dist > 1e-4) {
              x += (dx / dist) * (minSep - dist);
              z += (dz / dist) * (minSep - dist);
            }
          }
        }

        // 3. 玩家硬景觀（沉木 wood、盤根樹洞 cave、青龍添石 seiryu、小榕石 shell 等）
        const decors = state.decorations || [];
        for (let i = 0; i < decors.length; i++) {
          const d = decors[i];
          if (d.type === 'plant' || d.type === 'redPlant' || d.type === 'javaFern') continue;
          const dZ = App.getDecorZ(d);
          const minSep = trayR + getDecorFootprintRadius(d);
          const dx = x - d.x;
          const dz = z - dZ;
          const dist = Math.hypot(dx, dz);
          if (dist < minSep) {
            if (dist > 1e-4) {
              const pen = minSep - dist;
              x += (dx / dist) * pen;
              z += (dz / dist) * pen;
            } else {
              x += minSep;
            }
          }
        }

        // 4. 百合管進水網筒
        if (state.lilyPipe) {
          const minSep = trayR + 20;
          const dx = x - state.lilyPipe.x;
          const dz = z - (state.lilyPipe.z || -96);
          const dist = Math.hypot(dx, dz);
          if (dist < minSep && dist > 1e-4) {
            x += (dx / dist) * (minSep - dist);
            z += (dz / dist) * (minSep - dist);
          }
        }

        x = Math.max(minX, Math.min(maxX, x));
        z = Math.max(-maxZ, Math.min(maxZ, z));
      }

      out.x = x;
      out.z = z;
      return out;
    },

    // ========================================================================
    // 造景防穿模規範：沉木／石頭／樹洞 vs 四面超白玻璃缸壁／餵食皿／主景沉木與石峰
    // ========================================================================
    _resolveDecorCore(decor, candX, candZ, out = _placeOut) {
      const isHard = decor.type === 'wood' || decor.type === 'cave' || decor.type === 'seiryu' || decor.type === 'shell';
      const selfR = getDecorFootprintRadius(decor);
      const ext = getDecorGlassExtents(decor, _extOut);
      const halfZ = state.halfDepth || 220;

      // 嚴格防止長枝沉木、盤根樹洞或青龍石穿出左、右、前、後四面超白玻璃缸壁！
      const minX = state.tankLeft + ext.leftR;
      const maxX = Math.max(minX + 4, state.tankRight - ext.rightR);
      const minZ = -halfZ + ext.backR;
      const maxZ = Math.max(minZ + 4, halfZ - ext.frontR);

      let x = Math.max(minX, Math.min(maxX, candX));
      let z = Math.max(minZ, Math.min(maxZ, candZ));

      for (let iter = 0; iter < 3; iter++) {
        // 1. 不可壓在玻璃餵食皿上
        const tray = state.feedingTray;
        const trayZ = typeof tray.z === 'number' ? tray.z : 114;
        const traySep = 37.8 + selfR;
        const tdx = x - tray.x;
        const tdz = z - trayZ;
        const tDist = Math.hypot(tdx, tdz);
        if (tDist < traySep) {
          if (tDist > 1e-4) {
            const pen = traySep - tDist;
            x += (tdx / tDist) * pen;
            z += (tdz / tDist) * pen;
          } else {
            x += traySep;
          }
        }

        if (isHard) {
          // 2. 對主景青龍石峰防穿模
          const rocks = state.rocks || [];
          for (let i = 0; i < rocks.length; i++) {
            const rk = rocks[i];
            if (rk.field) {
              const dxb = x - rk.x, dzb = z - rk.z;
              const distB = Math.hypot(dxb, dzb);
              const angLocal = Math.atan2(dxb * rk.sinR + dzb * rk.cosR, dxb * rk.cosR - dzb * rk.sinR);
              const minSepB = App.BlackRock.rimRadius(rk.field, angLocal) + selfR + 2;
              if (distB < minSepB) {
                if (distB > 1e-4) {
                  x += (dxb / distB) * (minSepB - distB);
                  z += (dzb / distB) * (minSepB - distB);
                } else {
                  z += minSepB;
                }
              }
              continue;
            }
            const rx = rk.rx * 0.68 + selfR;
            const rz = (rk.rz || rk.rx * 0.82) * 0.68 + selfR;
            const cR = rk.cosR ?? 1, sR = rk.sinR ?? 0;
            const wdx = x - rk.x, wdz = z - (rk.z || 0);
            const dx = wdx * cR - wdz * sR;
            const dz = wdx * sR + wdz * cR;
            const normSq = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
            if (normSq < 1.0) {
              const nd = Math.sqrt(normSq);
              if (nd > 1e-4) {
                const push = (1.0 / nd) - 1.0;
                x += rotOffX(dx * push, dz * push, cR, sR);
                z += rotOffZ(dx * push, dz * push, cR, sR);
              } else {
                x += rotOffX(0, rz, cR, sR);
                z += rotOffZ(0, rz, cR, sR);
              }
            }
          }

          // 3. 對主景 3D 破水杜鵑沉木根基防穿模（避免新增流木或石頭插進主沉木樹頭！）
          const vWoods = state.valleyWoods || [];
          for (let i = 0; i < vWoods.length; i++) {
            const vw = vWoods[i];
            const dir = vw.side === 'left' ? 1 : -1;
            const sc = vw.scale || 1.0;
            const wx0 = vw.x + rotOffX(-12 * dir * sc, 0, vw.cosR ?? 1, vw.sinR ?? 0);
            const wz0 = (vw.z || 0) + rotOffZ(-12 * dir * sc, 0, vw.cosR ?? 1, vw.sinR ?? 0);
            const minSep = selfR + 26 * sc;
            const dx = x - wx0;
            const dz = z - wz0;
            const dist = Math.hypot(dx, dz);
            if (dist < minSep && dist > 1e-4) {
              x += (dx / dist) * (minSep - dist);
              z += (dz / dist) * (minSep - dist);
            }
          }

          // 4. 玩家沉木、石頭、樹洞彼此剛體排斥
          const decors = state.decorations || [];
          for (let i = 0; i < decors.length; i++) {
            const other = decors[i];
            if (other.id === decor.id) continue;
            if (other.type === 'plant' || other.type === 'redPlant' || other.type === 'javaFern') continue;
            const oz = App.getDecorZ(other);
            const minSep = selfR + getDecorFootprintRadius(other) * 0.90;
            const dx = x - other.x;
            const dz = z - oz;
            const dist = Math.hypot(dx, dz);
            if (dist < minSep) {
              if (dist > 1e-4) {
                const pen = minSep - dist;
                x += (dx / dist) * pen;
                z += (dz / dist) * pen;
              } else {
                x += minSep;
              }
            }
          }
        }

        x = Math.max(minX, Math.min(maxX, x));
        z = Math.max(minZ, Math.min(maxZ, z));
      }

      out.x = x;
      out.z = z;
      return out;
    },

    triggerHardscapeDrop(targetObj, radius = 34) {
      if (!targetObj) return;
      targetObj.settleY = Math.max(targetObj.settleY || 0, 14);
      targetObj.settleVy = 0;
      rebuildWoodCapsules();

      const ox = targetObj.x;
      const oz = typeof targetObj.z === 'number' ? targetObj.z : (state.feedingTray.z || 114);
      const oy = targetObj.y;

      for (let i = 0; i < state.shrimps.length; i++) {
        const s = state.shrimps[i];
        const dx = s.x - ox;
        const dz = s.zDepth - oz;
        const distXZ = Math.hypot(dx, dz);
        if (distXZ < radius + 14 && Math.abs(s.y - oy) < 36) {
          const pushR = radius + 18;
          if (distXZ > 1e-3) {
            s.x += (dx / distXZ) * (pushR - distXZ);
            s.zDepth += (dz / distXZ) * (pushR - distXZ);
          } else {
            s.x += pushR;
          }
          s.startleFrom(ox, oy, oz);
        }
      }
    },

    stepHardscapeSettling(dt) {
      // 每個固定步長都會呼叫：不在這裡建立閉包或暫存物件（見 settleHardscapeItem）
      let anyWoodSettling = false;
      const tray = state.feedingTray;
      if (settleHardscapeItem(tray, typeof tray.z === 'number' ? tray.z : 114, true, dt)) anyWoodSettling = true;

      const decors = state.decorations || [];
      for (let i = 0; i < decors.length; i++) {
        const d = decors[i];
        if (settleHardscapeItem(d, App.getDecorZ(d), false, dt)) anyWoodSettling = true;
      }
      if (anyWoodSettling) rebuildWoodCapsules();
    },

    spawnPelletBody(pellet, spawnZ = 20) {
      if (!this.enabled || !this.world) return null;
      const body = new CANNON.Body({
        mass: 1.0,
        material: this.pelletMat,
        linearDamping: 0.68,
        angularDamping: 0.66,
        sleepSpeedLimit: 1.4,
        sleepTimeLimit: 0.6
      });
      body.addShape(new CANNON.Sphere(this.pelletRadius));
      body.position.set(pellet.x, -pellet.y, spawnZ);
      body.velocity.set((Math.random() - 0.5) * 9, -(pellet.vy || 12), (Math.random() - 0.5) * 9);
      body.angularVelocity.set((Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.2);
      this.world.addBody(body);
      pellet.body = body;
      pellet.y3d = body.position.y;
      pellet.z3d = body.position.z;
      pellet.prevX = pellet.x;
      pellet.prevY3d = pellet.y3d;
      pellet.prevZ3d = pellet.z3d;
      pellet.quat = body.quaternion;
      return body;
    },

    removePelletBody(pellet) {
      if (!pellet || !pellet.body) return;
      this.removeBodySafe(pellet.body);
      pellet.body = null;
    },

    clearPellets() {
      for (const p of state.pellets) this.removePelletBody(p);
    },

    // 真 3D 敲擊超白玻璃壁震波衝量（支援前／後／左／右任一面玻璃向缸內傳遞壓力波！）
    applyWaterWaveImpulse(tapX, tapY, tapZ = 18, strength = 1.0) {
      const tapY3D = -tapY;
      for (const p of state.pellets) {
        const b = p.body;
        const px = b ? b.position.x : p.x;
        const py = b ? b.position.y : (p.y3d ?? (-p.y + 1));
        const pz = b ? b.position.z : (p.z3d ?? 114);
        const dx = px - tapX;
        const dy = py - tapY3D;
        const dz = pz - tapZ;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > 340) continue;
        const falloff = (1 - dist / 340) * strength;
        const inv = dist > 1 ? 1 / dist : 0;
        const ix = (dx * inv * 44 + (Math.random() - 0.5) * 12) * falloff;
        const iy = Math.min(11, 7.5 * falloff);
        const iz = (dz * inv * 44 + (Math.random() - 0.5) * 12) * falloff;
        if (b) {
          b.wakeUp();
          b.velocity.x += ix;
          b.velocity.y += iy;
          b.velocity.z += iz;
        } else {
          p.vx3d = (p.vx3d || 0) + ix;
          p.vy3d = (p.vy3d || 0) + iy;
          p.vz3d = (p.vz3d || 0) + iz;
        }
      }
    },

    // ========================================================================
    // 沉底蝦糧完整 3D 物理步進：玻璃餵食皿 + 3D 沉木枝幹膠囊 + 石頭橢球 + 起伏底床 + 四面超白玻璃壁
    // ========================================================================
    step(fixedDt = FIXED_DT) {
      this.stepHardscapeSettling(fixedDt);

      const tray = state.feedingTray;
      const trayX = tray.x;
      const trayZ = typeof tray.z === 'number' ? tray.z : 114;
      const trayBaseY3D = -(tray.y - (tray.settleY || 0)) - 2;

      if (this.enabled && this.world) {
        this.syncTray(false);
        this.syncDecorStoneBodies();

        const rimTopY = trayBaseY3D + 13.5;
        for (let pi = 0; pi < state.pellets.length; pi++) {
          const p = state.pellets[pi];
          if (!p.body) this.spawnPelletBody(p, trayZ + (p.trayOffsetZ || 0));
          const b = p.body;
          if (!b) continue;

          if (b.position.y > rimTopY && Math.hypot(b.position.x - trayX, b.position.z - trayZ) < 62) {
            b.wakeUp();
            b.force.x += (trayX + (p.trayOffsetX || 0) - b.position.x) * 4.2;
            b.force.z += (trayZ + (p.trayOffsetZ || 0) - b.position.z) * 4.2;
          } else if (state.flowOn) {
            const waveT = state.time * 2.1 + (p.seed || 0);
            b.force.x += Math.sin(waveT) * 16 + 6 * Math.cos(state.time * 0.95);
            b.force.z += Math.cos(waveT * 0.88 + 1.3) * 14;
          }
        }

        this.world.step(fixedDt);
      } else {
        if (_woodCapCount === 0) rebuildWoodCapsules();
        for (let pi = 0; pi < state.pellets.length; pi++) {
          const p = state.pellets[pi];
          if (typeof p.y3d !== 'number') p.y3d = -p.y + 1;
          if (typeof p.z3d !== 'number') p.z3d = trayZ + (p.trayOffsetZ || 0);
          p.vx3d = (p.vx3d || 0) * Math.pow(0.45, fixedDt);
          p.vz3d = (p.vz3d || 0) * Math.pow(0.45, fixedDt);
          p.vy3d = Math.max(-52, (p.vy3d || -14) - 42 * fixedDt);
          p.x += p.vx3d * fixedDt;
          p.y3d += p.vy3d * fixedDt;
          p.z3d += p.vz3d * fixedDt;
        }
      }

      const pr = this.pelletRadius;
      const minX = state.tankLeft + GLASS_INNER_MARGIN + pr;
      const maxX = state.tankRight - GLASS_INNER_MARGIN - pr;
      const wallZ = Math.max(70, (state.halfDepth || 220) - GLASS_INNER_MARGIN - pr);
      const rocks = state.rocks || [];
      const decors = state.decorations || [];

      for (let i = 0; i < state.pellets.length; i++) {
        const p = state.pellets[i];
        const b = p.body;
        let px = b ? b.position.x : p.x;
        let py = b ? b.position.y : p.y3d;
        let pz = b ? b.position.z : p.z3d;
        let vx = b ? b.velocity.x : (p.vx3d || 0);
        let vy = b ? b.velocity.y : (p.vy3d || 0);
        let vz = b ? b.velocity.z : (p.vz3d || 0);

        // (1) 中空環形玻璃餵食皿碰撞
        const dishHit = intersectSphereHollowDish(px, py, pz, pr, trayX, trayBaseY3D, trayZ, this.trayRingRadius, 1.9, 9.8, _hitOut);
        if (dishHit.hit && dishHit.depth > 0.02) {
          const nx = dishHit.normal[0], ny = dishHit.normal[1], nz = dishHit.normal[2];
          px += nx * dishHit.depth;
          py += ny * dishHit.depth;
          pz += nz * dishHit.depth;
          const vn = vx * nx + vy * ny + vz * nz;
          if (vn < 0) {
            vx -= 1.15 * vn * nx;
            vy -= 1.15 * vn * ny;
            vz -= 1.15 * vn * nz;
          }
        }

        // (2) 全缸 3D 沉木枝幹錐形膠囊碰撞（落於沉木枝幹上會真實反彈並順圓木弧面滑落溪谷！）
        for (let wIdx = 0; wIdx < _woodCapCount; wIdx++) {
          const base = wIdx * 8;
          const wHit = intersectSphereTaperedCapsule(
            px, py, pz, pr,
            _woodCaps[base], _woodCaps[base + 1], _woodCaps[base + 2],
            _woodCaps[base + 3], _woodCaps[base + 4], _woodCaps[base + 5],
            _woodCaps[base + 6], _woodCaps[base + 7],
            _hitOut
          );
          if (wHit.hit && wHit.depth > 0.02) {
            const nx = wHit.normal[0], ny = wHit.normal[1], nz = wHit.normal[2];
            px += nx * wHit.depth;
            py += ny * wHit.depth;
            pz += nz * wHit.depth;
            const vn = vx * nx + vy * ny + vz * nz;
            if (vn < 0) {
              vx -= 1.14 * vn * nx;
              vy -= 1.14 * vn * ny;
              vz -= 1.14 * vn * nz;
            }
          }
        }

        // (3) 全缸 3D 石頭精準包絡橢球碰撞（主景青龍石峰 + 側翼副石 + 青龍添石 + 小榕青龍石）
        for (let sIdx = 0; sIdx < _stoneEllipCount; sIdx++) {
          const sb = sIdx * ELLIP_STRIDE;
          const rHit = intersectSphereEllipsoid(
            px, py, pz, pr,
            _stoneEllips[sb], _stoneEllips[sb + 1], _stoneEllips[sb + 2],
            _stoneEllips[sb + 3], _stoneEllips[sb + 4], _stoneEllips[sb + 5],
            _hitOut, _stoneEllips[sb + 6], _stoneEllips[sb + 7]
          );
          if (rHit.hit && rHit.depth > 0.01) {
            const nx = rHit.normal[0], ny = rHit.normal[1], nz = rHit.normal[2];
            px += nx * rHit.depth;
            py += ny * rHit.depth;
            pz += nz * rHit.depth;
            const vn = vx * nx + vy * ny + vz * nz;
            if (vn < 0) {
              vx -= 1.18 * vn * nx;
              vy -= 1.18 * vn * ny;
              vz -= 1.18 * vn * nz;
            }
          }
        }
        for (let bIdx = 0; bIdx < _blackRockCount; bIdx++) {
          const rHit = intersectSphereBlackRock(px, py, pz, pr, _blackRocks[bIdx], _hitOut);
          if (rHit.hit && rHit.depth > 0.01) {
            const nx = rHit.normal[0], ny = rHit.normal[1], nz = rHit.normal[2];
            px += nx * rHit.depth;
            py += ny * rHit.depth;
            pz += nz * rHit.depth;
            const vn = vx * nx + vy * ny + vz * nz;
            if (vn < 0) {
              vx -= 1.18 * vn * nx;
              vy -= 1.18 * vn * ny;
              vz -= 1.18 * vn * nz;
            }
          }
        }

        // (4) 起伏底床高度場
        const inDishRadius = Math.hypot(px - trayX, pz - trayZ) < this.trayRingRadius - 1.0;
        const terrainTopY3D = inDishRadius
          ? (trayBaseY3D + 1.8 + pr)
          : (-App.getSubstrateY(px, pz) + pr - 0.4);
        if (py < terrainTopY3D) {
          py = terrainTopY3D;
          if (vy < 0) vy *= -0.12;
          if (!inDishRadius) {
            const sl = computeTerrainSlopeAngles(px, pz, 10, _slopeOut);
            vx -= Math.sin(sl.tiltZ) * 26 * fixedDt;
            vz += Math.sin(sl.tiltX) * 26 * fixedDt;
            vx *= 0.88;
            vz *= 0.88;
          }
        }

        // (5) 四面超白玻璃內表面防穿牆反彈
        if (px < minX) { px = minX; if (vx < 0) vx *= -0.24; }
        else if (px > maxX) { px = maxX; if (vx > 0) vx *= -0.24; }
        if (pz < -wallZ) { pz = -wallZ; if (vz < 0) vz *= -0.24; }
        else if (pz > wallZ) { pz = wallZ; if (vz > 0) vz *= -0.24; }

        if (b) {
          b.position.set(px, py, pz);
          b.velocity.set(vx, vy, vz);
          if (p.settled && !state.flowOn && (vx * vx + vy * vy + vz * vz) < 1.6) {
            b.velocity.set(0, 0, 0);
            b.angularVelocity.scale(0.5, b.angularVelocity);
          }
          p.quat = b.quaternion;
        } else {
          p.vx3d = vx;
          p.vy3d = vy;
          p.vz3d = vz;
        }

        p.x = px;
        p.y3d = py;
        p.z3d = pz;
        p.y = -py + 1;
      }

      return true;
    },

    // ========================================================================
    // 觀賞蝦與氧氣泡對「六面玻璃缸壁＋3D 沉木枝幹＋全缸石頭＋玻璃餵食皿」防穿模管線
    // ========================================================================
    stepShrimpCollisions() {
      const shrimps = state.shrimps;
      const count = shrimps.length;

      const tray = state.feedingTray;
      const trayX = tray.x;
      const trayZ = typeof tray.z === 'number' ? tray.z : 114;
      const trayBaseY3D = -(tray.y - (tray.settleY || 0)) - 2;
      const trayCX = Math.cos(tray.tiltX || 0), traySX = Math.sin(tray.tiltX || 0);
      const trayCZ = Math.cos(tray.tiltZ || 0), traySZ = Math.sin(tray.tiltZ || 0);
      const rocks = state.rocks || [];
      const decors = state.decorations || [];
      const halfZ = state.halfDepth || 220;
      const bubMinX = state.tankLeft + GLASS_INNER_MARGIN + 1.5;
      const bubMaxX = state.tankRight - GLASS_INNER_MARGIN - 1.5;
      const bubMaxZ = halfZ - GLASS_INNER_MARGIN - 1.5;

      // 1. 氧氣泡對「玻璃餵食皿底 + 3D 沉木懸空枝幹腹面 + 青龍石腹 + 四面玻璃缸壁」物理繞流！
      const bubbles = state.bubbles || [];
      for (let b = 0; b < bubbles.length; b++) {
        const bub = bubbles[b];
        let bx = bub.x;
        const by3 = -bub.y;
        let bz = bub.z || -16;
        const br = bub.r || 1.0;

        // 玻璃餵食皿底繞流
        const dDish = Math.hypot(bx - trayX, bz - trayZ);
        if (dDish < this.trayRingRadius + 2.5 && by3 > trayBaseY3D - 3.5 && by3 < trayBaseY3D + 3.0) {
          const pushR = this.trayRingRadius + 3.0;
          if (dDish > 1e-3) {
            bx = trayX + ((bx - trayX) / dDish) * pushR;
            bz = trayZ + ((bz - trayZ) / dDish) * pushR;
          } else {
            bx = trayX + pushR;
          }
        }

        // 3D 沉木枝幹腹面繞流：氣泡撞到斜向沉木下緣時，貼著樹皮向側上方滑出！
        for (let wIdx = 0; wIdx < _woodCapCount; wIdx++) {
          const base = wIdx * 8;
          const wHit = intersectSphereTaperedCapsule(
            bx, by3, bz, br,
            _woodCaps[base], _woodCaps[base + 1], _woodCaps[base + 2],
            _woodCaps[base + 3], _woodCaps[base + 4], _woodCaps[base + 5],
            _woodCaps[base + 6], _woodCaps[base + 7],
            _hitOut
          );
          if (wHit.hit && wHit.depth > 0.04) {
            const nx = wHit.normal[0], nz = wHit.normal[2];
            const hLen = Math.hypot(nx, nz);
            if (hLen > 1e-3) {
              bx += (nx / hLen) * (wHit.depth + 0.35);
              bz += (nz / hLen) * (wHit.depth + 0.35);
            } else {
              bz += wHit.depth + 0.5;
            }
          }
        }

        // 青龍石與添石繞流
        for (let sIdx = 0; sIdx < _stoneEllipCount; sIdx++) {
          const sb = sIdx * ELLIP_STRIDE;
          const hit = intersectSphereEllipsoid(
            bx, by3, bz, br,
            _stoneEllips[sb], _stoneEllips[sb + 1], _stoneEllips[sb + 2],
            _stoneEllips[sb + 3], _stoneEllips[sb + 4], _stoneEllips[sb + 5],
            _hitOut, _stoneEllips[sb + 6], _stoneEllips[sb + 7]
          );
          if (hit.hit && hit.depth > 0.04) {
            const nx = hit.normal[0], nz = hit.normal[2];
            const hLen = Math.hypot(nx, nz);
            if (hLen > 1e-3) {
              bx += (nx / hLen) * (hit.depth + 0.3);
              bz += (nz / hLen) * (hit.depth + 0.3);
            } else {
              bz += hit.depth + 0.4;
            }
          }
        }
        for (let bIdx = 0; bIdx < _blackRockCount; bIdx++) {
          const hit = intersectSphereBlackRock(bx, by3, bz, br, _blackRocks[bIdx], _hitOut);
          if (hit.hit && hit.depth > 0.04) {
            const nx = hit.normal[0], nz = hit.normal[2];
            const hLen = Math.hypot(nx, nz);
            if (hLen > 1e-3) {
              bx += (nx / hLen) * (hit.depth + 0.3);
              bz += (nz / hLen) * (hit.depth + 0.3);
            } else {
              // 被岩簷蓋住：水平推到岩外，讓氣泡沿岩壁上升
              bx += hit.depth + 0.4;
            }
          }
        }

        // 四面超白玻璃內壁邊界約束
        bub.x = Math.max(bubMinX, Math.min(bubMaxX, bx));
        bub.z = Math.max(-bubMaxZ, Math.min(bubMaxZ, bz));
      }

      if (count === 0) return;

      const SLOP = 0.25;
      const PERCENT = 0.48;
      const RESTITUTION = 0.06;

      // 2. Broad Phase — 米蝦 SpatialHashGrid3D
      SpatialGrid.clear();
      for (let i = 0; i < count; i++) {
        const s = shrimps[i];
        SpatialGrid.insert(i, s.x, -s.y + 1.4, s.zDepth);
      }

      // 3. 米蝦彼此交會柔性避讓
      for (let i = 0; i < count; i++) {
        const a = shrimps[i];
        if (a.behavior === 'pelletGraze' || (a.behavior === 'caveHangout' && a.cavePart === 'inside')) continue;

        const ax = a.x, ay = -a.y + 1.4, az = a.zDepth;
        const ar = 6.2 * a.scale * 0.66;
        const baseCX = SpatialGrid.cellX[i];
        const baseCY = SpatialGrid.cellY[i];
        const baseCZ = SpatialGrid.cellZ[i];

        for (let dz = -1; dz <= 1; dz++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const bucket = SpatialGrid.hashCoords(baseCX + dx, baseCY + dy, baseCZ + dz);
              let j = SpatialGrid.heads[bucket];
              while (j !== -1) {
                if (j > i) {
                  const b = shrimps[j];
                  if (b.behavior !== 'pelletGraze' && !(b.behavior === 'caveHangout' && b.cavePart === 'inside')) {
                    const br = 6.2 * b.scale * 0.66;
                    const hit = intersectSphereSphere(ax, ay, az, ar, b.x, -b.y + 1.4, b.zDepth, br, _hitOut);
                    if (hit.hit && hit.depth > SLOP) {
                      const corr = (hit.depth - SLOP) * 0.36;
                      const nx = hit.normal[0], ny = hit.normal[1], nz = hit.normal[2];
                      const aFree = (a.behavior === 'swim' || a.behavior === 'dash' || a.behavior === 'walk' || a.behavior === 'graze') ? 0.5 : 0.15;
                      const bFree = (b.behavior === 'swim' || b.behavior === 'dash' || b.behavior === 'walk' || b.behavior === 'graze') ? 0.5 : 0.15;

                      a.x += nx * corr * aFree;
                      a.y -= ny * corr * aFree * 0.5;
                      a.zDepth += nz * corr * aFree;

                      b.x -= nx * corr * bFree;
                      b.y += ny * corr * bFree * 0.5;
                      b.zDepth -= nz * corr * bFree;
                    }
                  }
                }
                j = SpatialGrid.next[j];
              }
            }
          }
        }
      }

      // 4. 米蝦對「玻璃餵食皿壁 + 3D 沉木錐形膠囊 + 全缸石頭 + 百合管 + 六面超白玻璃缸壁」防穿模滑動
      const lp = state.lilyPipe;
      const minX = state.tankLeft + 22;
      const maxX = state.tankRight - 22;
      const maxZ = Math.max(70, halfZ - 14);

      // 每步即時更新零配置石頭包絡表（僅數十個純浮點寫入，確保拖曳／縮放石頭當幀即 100% 防穿模！）
      rebuildStoneEllipsoids();

      for (let i = 0; i < count; i++) {
        const s = shrimps[i];
        const isFreeFlight = s.behavior === 'swim' || s.behavior === 'dash' || Boolean(s.isMidWaterApproach);
        const isGroundRoam = s.behavior === 'walk' || s.behavior === 'graze' || s.behavior === 'seek' || s.behavior === 'pelletGraze';
        const sc = (s.scale || 1.0) * 0.66;
        const sr = 5.4 * sc;

        if (isFreeFlight || isGroundRoam) {
          let sx = s.x;
          let sy = -s.y + 1.4;
          let sz = s.zDepth;

          // (A) 中空環形玻璃餵食皿防穿模（依傾斜後的皿身計算，蝦頭／軀幹／蝦尾三點檢測）
          if (Math.hypot(sx - trayX, sz - trayZ) < 46 + 10 * sc) {
            const dishSpan = 9.2 * sc;
            const yawC = Math.cos(s.yaw || 0);
            const yawS = -Math.sin(s.yaw || 0);

            if (!isFreeFlight && typeof App.getTrayWalkSurface3D === 'function') {
              // 底棲爬行（walk／graze／seek／pelletGraze）：身體任一段下方若是皿緣或皿壁，
              // 就把整隻蝦抬到該處表面之上 -> 自然「爬上皿緣再翻進／翻出」，不會穿過皿壁
              // 體型越大，身體離皿面需要越多間隙（網球蝦約為米蝦兩倍大）
              const clearY = App.TRAY_PERCH_OFFSET + 1.4 + Math.max(0, sc - 0.66) * 3.2;
              const bodyHalfW = 2.2 * sc;
              let needY = -Infinity;
              for (let k = -1; k <= 1; k += 0.5) {
                const cx = sx + yawC * (k * dishSpan);
                const cz = sz + yawS * (k * dishSpan);
                // 沿蝦身五點 × 每點前後左右取樣，涵蓋整個身體寬度
                for (let q = 0; q < 5; q++) {
                  const ox = q === 1 ? bodyHalfW : (q === 2 ? -bodyHalfW : 0);
                  const oz = q === 3 ? bodyHalfW : (q === 4 ? -bodyHalfW : 0);
                  const top = App.getTrayWalkSurface3D(cx + ox, cz + oz);
                  if (top > needY) needY = top;
                }
              }
              if (needY > -Infinity && sy < needY + clearY) sy = needY + clearY;
            } else {
              let reflected = false;
              const dishProbeR = 3.8 * sc;
              for (let pass = 0; pass < 2; pass++) {
                for (let k = -1; k <= 1; k++) {
                  const px = sx + yawC * (k * dishSpan);
                  const pz = sz + yawS * (k * dishSpan);
                  if (Math.hypot(px - trayX, pz - trayZ) > 44) continue;
                  const L = trayWorldToLocal(px, sy, pz, trayX, trayBaseY3D, trayZ, trayCX, traySX, trayCZ, traySZ);
                  const dishHit = intersectSphereHollowDish(L.x, L.y, L.z, dishProbeR, 0, 0, 0, this.trayRingRadius, 2.0, 9.8, _hitOut);
                  if (!dishHit.hit || dishHit.depth <= SLOP) continue;
                  const corr = dishHit.depth;
                  const n = trayLocalDirToWorld(dishHit.normal[0], dishHit.normal[1], dishHit.normal[2], trayCX, traySX, trayCZ, traySZ);
                  sx += n.x * corr;
                  sy += n.y * corr;
                  sz += n.z * corr;
                  if (!reflected) {
                    reflected = true;
                    if (s.behavior === 'dash') {
                      const vn = s.vx * n.x + (-s.vy) * n.y + (s.vz || 0) * n.z;
                      if (vn < 0) {
                        s.vx -= (1 + RESTITUTION) * vn * n.x;
                        s.vy += (1 + RESTITUTION) * vn * n.y;
                        if (typeof s.vz === 'number') s.vz -= (1 + RESTITUTION) * vn * n.z;
                      }
                    } else if (s.behavior === 'swim') {
                      s.targetX = Math.max(minX, Math.min(maxX, s.targetX + n.x * corr * 1.8));
                      s.homeZ = Math.max(-maxZ, Math.min(maxZ, s.homeZ + n.z * corr * 1.8));
                    }
                  }
                }
              }
            }
          }

          // (B) 對全缸 3D 沉木枝幹錐形膠囊防穿模切面滑動（排除正主動攀爬的目標沉木）
          // 還在游向枝幹（isMidWaterApproach）時不排除：目標流木照樣擋住，蝦會繞過樹幹，不會從背面直接穿過去
          const attached = s.behavior === 'woodClimb' && !s.isMidWaterApproach;
          const climbingValleyIdx = (attached && s.woodTarget && s.woodTarget.kind === 'valley') ? s.woodTarget.woodIdx : -1;
          const climbingDecorWoodId = (attached && s.woodDecorId) ? s.woodDecorId : -1;
          const climbingCaveId = (s.behavior === 'caveHangout' && s.caveDecorId) ? s.caveDecorId : -1;

          for (let wIdx = 0; wIdx < _woodCapCount; wIdx++) {
            const kind = _woodMetaKind[wIdx];
            const oid = _woodMetaId[wIdx];
            if (kind === 1 && oid === climbingValleyIdx) continue;
            if (kind === 2 && oid === climbingDecorWoodId) continue;
            if (kind === 3 && oid === climbingCaveId) continue;

            const base = wIdx * 8;
            const wHit = intersectSphereTaperedCapsule(
              sx, sy, sz, sr,
              _woodCaps[base], _woodCaps[base + 1], _woodCaps[base + 2],
              _woodCaps[base + 3], _woodCaps[base + 4], _woodCaps[base + 5],
              _woodCaps[base + 6], _woodCaps[base + 7],
              _hitOut
            );
            if (wHit.hit && wHit.depth > 0.05) {
              const corr = wHit.depth * 0.92;
              const nx = wHit.normal[0], ny = wHit.normal[1], nz = wHit.normal[2];
              sx += nx * corr;
              if (isFreeFlight) sy += ny * corr;
              sz += nz * corr;

              if (s.behavior === 'dash') {
                const vn = s.vx * nx + (-s.vy) * ny + (s.vz || 0) * nz;
                if (vn < 0) {
                  s.vx -= (1 + RESTITUTION) * vn * nx;
                  s.vy += (1 + RESTITUTION) * vn * ny;
                  if (typeof s.vz === 'number') s.vz -= (1 + RESTITUTION) * vn * nz;
                }
              } else if (s.behavior === 'swim') {
                s.targetX = Math.max(minX, Math.min(maxX, s.targetX + nx * corr * 1.8));
                s.homeZ = Math.max(-maxZ, Math.min(maxZ, s.homeZ + nz * corr * 1.8));
              } else if (s.behavior === 'walk') {
                s.homeZ = Math.max(-maxZ, Math.min(maxZ, sz + (nz >= 0 ? 16 : -16) * corr * 0.3));
              }
            }
          }

          // (C) 百合管不鏽鋼進水網筒圓柱側滑
          if (isFreeFlight && lp && s.behavior !== 'spongeGraze') {
            const lpY3D = -lp.y;
            const halfH = (lp.height || 72) * 0.5;
            const hit = intersectSphereCylinderY(
              sx, sy, sz, sr,
              lp.x, lpY3D - halfH, lpY3D + halfH, lp.z || -96, (lp.radius || 16) + 2.0,
              _hitOut
            );
            if (hit.hit && hit.depth > 0.05) {
              sx += hit.normal[0] * hit.depth;
              sz += hit.normal[2] * hit.depth;
            }
          }

          s.x = sx;
          s.zDepth = sz;
          s.y = -(sy - 1.4);
        }

        // ====================================================================
        // (D) 全狀態「蝦身頭、胸、尾三球膠囊 vs 全缸所有石頭」100% 硬性零穿模解算＋智慧繞石導航！
        //     涵蓋 swim、dash、approach、walk、graze、seek 等全部狀態，徹底根除蝦頭／蝦尾穿石 Bug！
        // ====================================================================
        const cosY = Math.cos(s.yaw || 0);
        const sinY = -Math.sin(s.yaw || 0); // Three.js Y 軸旋轉下 +X 朝向 (cosY, 0, -sin(yaw))
        const bodyHalfSpan = 9.2 * sc;
        const probeR = 4.6 * sc;

        // 雙次迭代鬆弛（確保夾在兩顆相鄰青龍石縫間亦能 100% 完全推出岩面外）
        for (let pass = 0; pass < 2; pass++) {
          let sx = s.x;
          let sy = -s.y + 1.4;
          let sz = s.zDepth;

          // 前 _stoneEllipCount 個為石頭橢球，其後為黑岩高度場（同一套三球膠囊與繞石導航）
          const colliderCount = _stoneEllipCount + _blackRockCount;
          for (let sIdx = 0; sIdx < colliderCount; sIdx++) {
            const isBlack = sIdx >= _stoneEllipCount;
            const bRock = isBlack ? _blackRocks[sIdx - _stoneEllipCount] : null;
            let ex, ey, ez, erx = 0, ery = 0, erz = 0, ec = 1, es = 0;
            if (isBlack) {
              ex = bRock.x;
              ez = bRock.z;
              ey = -bRock.baseY;
              ery = bRock.field.maxY;      // 岩頂（供繞越時抬升航點）
              const maxRb = bRock.field.maxRim + bodyHalfSpan + probeR + 2;
              if (Math.abs(sx - ex) > maxRb || Math.abs(sz - ez) > maxRb) continue;
              if (sy - probeR > ey + ery + 2 || sy + probeR < ey - 2) continue;
            } else {
              const sb = sIdx * ELLIP_STRIDE;
              ex = _stoneEllips[sb + 0];
              ey = _stoneEllips[sb + 1];
              ez = _stoneEllips[sb + 2];
              erx = _stoneEllips[sb + 3];
              ery = _stoneEllips[sb + 4];
              erz = _stoneEllips[sb + 5];
              ec = _stoneEllips[sb + 6];
              es = _stoneEllips[sb + 7];

              // 快速廣域距離剔除
              const maxR = Math.max(erx, ery, erz) + bodyHalfSpan + probeR + 2;
              if (Math.abs(sx - ex) > maxR || Math.abs(sy - ey) > maxR || Math.abs(sz - ez) > maxR) continue;
            }

            // 沿蝦身軸向檢測 3 顆球體：0 = 軀幹中心, +1 = 蝦頭額角端, -1 = 蝦腹尾扇端
            for (let k = -1; k <= 1; k++) {
              const px = sx + cosY * (k * bodyHalfSpan);
              const py = sy;
              const pz = sz + sinY * (k * bodyHalfSpan);
              const hit = isBlack
                ? intersectSphereBlackRock(px, py, pz, probeR, bRock, _hitOut)
                : intersectSphereEllipsoid(px, py, pz, probeR, ex, ey, ez, erx, ery, erz, _hitOut, ec, es);
              if (!hit.hit || hit.depth <= 0.01) continue;

              const nx = hit.normal[0];
              const ny = hit.normal[1];
              const nz = hit.normal[2];
              const fullDepth = hit.depth + 0.08; // 100% 硬性無穿透投影

              if (isGroundRoam && ny < 0.58) {
                // 地面爬行（walk / graze / seek）撞上陡峭石壁側面：沿石頭水平外切面平滑繞開，絕不穿過石腹！
                const hLen = Math.hypot(nx, nz);
                if (hLen > 1e-3) {
                  const hnx = nx / hLen;
                  const hnz = nz / hLen;
                  sx += hnx * fullDepth * 1.08;
                  sz += hnz * fullDepth * 1.08;

                  // 切向量 (-hnz, hnx) 輔助引導爬行米蝦順暢繞過石側
                  if (pass === 0 && k >= 0 && (s.behavior === 'walk' || s.behavior === 'seek')) {
                    const goalX = s.behavior === 'seek' && s.targetPellet ? s.targetPellet.x : s.targetX;
                    const goalZ = s.behavior === 'seek' ? trayZ : s.homeZ;
                    const toGoalX = goalX - sx;
                    const toGoalZ = goalZ - sz;
                    const tangSign = (-hnz * toGoalX + hnx * toGoalZ) >= 0 ? 1 : -1;
                    sx += (-hnz * tangSign) * 1.35;
                    sz += (hnx * tangSign) * 1.35;
                    if (s.behavior === 'walk') {
                      s.homeZ = Math.max(-maxZ, Math.min(maxZ, sz + hnz * 22));
                    }
                  }
                } else {
                  sy += fullDepth;
                }
              } else {
                // 水中自由游動／彈射／或位於岩石緩坡頂面：沿 3D 真實岩面外法線 100% 推出石外！
                sx += nx * fullDepth;
                sy += (ny >= 0 ? ny : ny * 0.45) * fullDepth;
                sz += nz * fullDepth;

                if (pass === 0) {
                  if (s.behavior === 'dash') {
                    const vn = s.vx * nx + (-s.vy) * ny + (s.vz || 0) * nz;
                    if (vn < 0) {
                      const jImp = -(1 + RESTITUTION) * vn;
                      s.vx += jImp * nx;
                      s.vy -= jImp * ny;
                      if (typeof s.vz === 'number') s.vz += jImp * nz;
                    }
                  } else if (isFreeFlight) {
                    // 智慧繞石導航：若游動目標被青龍石擋在後方，自動將航點沿岩壁切線與上方抬升繞越！
                    const goalZ = s.homeZ;
                    const toGoalX = s.targetX - sx;
                    const toGoalZ = goalZ - sz;
                    const intoRock = toGoalX * nx + toGoalZ * nz;
                    if (intoRock < 0) {
                      const hLen = Math.max(1e-3, Math.hypot(nx, nz));
                      const hnx = nx / hLen, hnz = nz / hLen;
                      const tangSign = (-hnz * toGoalX + hnx * toGoalZ) >= 0 ? 1 : -1;
                      sx += (-hnz * tangSign) * 1.4;
                      sz += (hnx * tangSign) * 1.4;
                      sy += 0.9; // 微幅上浮越過石肩
                      if (s.behavior === 'swim') {
                        s.targetX = Math.max(minX, Math.min(maxX, s.targetX + (-hnz * tangSign) * 26 + nx * 14));
                        s.homeZ = Math.max(-maxZ, Math.min(maxZ, s.homeZ + (hnx * tangSign) * 26 + nz * 14));
                        const rockApex2D = -(ey + ery) - 8;
                        if (s.targetY > rockApex2D && !s.swimLanding) {
                          s.targetY = Math.max(state.tankTop + 38, rockApex2D);
                        }
                      }
                    }
                  }
                }
              }
            }
          }

          s.x = sx;
          s.zDepth = sz;
          s.y = -(sy - 1.4);
        }

        // (E) 對全缸每一隻米蝦執行具向六面超白玻璃缸壁防穿出約束！
        resolveTankGlassForShrimp(s);

        // (F) 黑岩最終保險（放在玻璃約束之後，避免玻璃把蝦推回岩內）：兩回合後若蝦身仍有任何一段卡在黑岩內（常見於兩顆岩石夾縫，推出一顆又撞進另一顆），
        //      且上一步的位置是乾淨的，就退回上一步位置（等同被岩壁擋住），保證 100% 不穿岩
        if (_blackRockCount > 0 && typeof s.prevX === 'number') {
          const stuckNow = blackRockBodyDepth(s.x, -s.y + 1.4, s.zDepth, cosY, sinY, bodyHalfSpan, probeR);
          if (stuckNow > 1.0) {
            const cpy = Math.cos(typeof s.prevYaw === 'number' ? s.prevYaw : (s.yaw || 0));
            const spy = -Math.sin(typeof s.prevYaw === 'number' ? s.prevYaw : (s.yaw || 0));
            const stuckPrev = blackRockBodyDepth(s.prevX, -s.prevY + 1.4, s.prevZ, cpy, spy, bodyHalfSpan, probeR);
            if (stuckPrev <= 1.0) {
              s.x = s.prevX;
              s.y = s.prevY;
              s.zDepth = s.prevZ;
              if (typeof s.prevYaw === 'number') s.yaw = s.prevYaw;
            } else {
              // 上一步也卡著：蝦身卡在比身長還窄的岩縫。先試著把蝦身轉向順著岩縫，
              // 都不行就往上抬到能完全脫離（等同爬上岩縫頂）
              const syNow = -s.y + 1.4;
              let freed = false;
              for (let ai = 0; ai < WEDGE_TURNS.length && !freed; ai++) {
                const yawTry = (s.yaw || 0) + WEDGE_TURNS[ai];
                const cty = Math.cos(yawTry), sty = -Math.sin(yawTry);
                if (blackRockBodyDepth(s.x, syNow, s.zDepth, cty, sty, bodyHalfSpan, probeR) <= 1.0) {
                  s.yaw = yawTry;
                  if (typeof s.prevYaw === 'number') s.prevYaw = yawTry;
                  freed = true;
                }
              }
              for (let lift = 2; lift <= 420 && !freed; lift += 3) {
                if (blackRockBodyDepth(s.x, syNow + lift, s.zDepth, cosY, sinY, bodyHalfSpan, probeR) <= 1.0) {
                  s.y -= lift;
                  freed = true;
                }
              }
            }
          }
        }

      }
    },

    // 內建物理與幾何碰撞診斷驗證
    runDiagnostics() {
      const sHit = intersectSphereSphere(0, 0, 0, 5, 6, 0, 0, 5, _hitOut);
      const sphereOk = sHit.hit === true && Math.abs(sHit.depth - 4) < 1e-4 && Math.abs(sHit.normal[0] + 1) < 1e-4;

      const eHit = intersectSphereEllipsoid(12, 0, 0, 3, 0, 0, 0, 10, 20, 10, _hitOut);
      const ellipOk = eHit.hit === true && eHit.depth > 0.9 && eHit.normal[0] > 0.99;

      // 兩次檢測共用 _hitOut，需先複製結果再做第二次檢測
      const _w = intersectSphereHollowDish(38.0, 5.0, 0, 2.0, 0, 0, 0, 35.2, 1.8, 9.8, _hitOut);
      const dishWallHit = { hit: _w.hit, normal: [_w.normal[0], _w.normal[1], _w.normal[2]] };
      const dishOpenTop = intersectSphereHollowDish(0, 8.0, 0, 2.0, 0, 0, 0, 35.2, 1.8, 9.8, _hitOut);
      const dishOk = dishWallHit.hit === true && dishWallHit.normal[0] > 0.95 && dishOpenTop.hit === false;

      // 驗證 3D 沉木錐形膠囊求交 (t=0.5 處半徑 = (10 + 4)*0.5 = 7, 球心距離 8, 球半徑 3 -> depth = 2, normal = +Y)
      const capHit = intersectSphereTaperedCapsule(50, 8, 0, 3, 0, 0, 0, 100, 0, 0, 10, 4, _hitOut);
      const woodCapsuleOk = capHit.hit === true && Math.abs(capHit.depth - 2.0) < 1e-4 && capHit.normal[1] > 0.99;

      // 驗證六面玻璃缸 3D 射線求交（從正面 Z=600 射向魚缸中心，應命中 front 玻璃壁 z = halfDepth）
      const hz = state.halfDepth || 220;
      const cx = (state.tankLeft + state.tankRight) * 0.5;
      const cy3 = -((state.tankTop + state.tankBottom) * 0.5);
      const rayHit = intersectRayTankGlassBox(cx, cy3, hz + 300, 0, 0, -1, _rayHitOut);
      const glassBoxOk = rayHit.hit === true && rayHit.face === 'front' && Math.abs(rayHit.z - hz) < 1e-3;

      const m = new Float32Array(16);
      writeTRSMat4(m, 0, 120, -340, 55, 0, 0, 0, 1, 2, 3, 4);
      const matOk = m[12] === 120 && m[13] === -340 && m[14] === 55 && m[0] === 2 && m[5] === 3 && m[10] === 4 && m[15] === 1;

      SpatialGrid.clear();
      SpatialGrid.insert(0, 10, 20, 30);
      SpatialGrid.insert(1, 14, 21, 29);
      const b = SpatialGrid.hashCoords(SpatialGrid.cellX[0], SpatialGrid.cellY[0], SpatialGrid.cellZ[0]);
      const gridOk = SpatialGrid.heads[b] === 1 && SpatialGrid.next[1] === 0;

      return {
        allPassed: sphereOk && ellipOk && dishOk && woodCapsuleOk && glassBoxOk && matOk && gridOk,
        sphereOk,
        ellipOk,
        dishOk,
        woodCapsuleOk,
        glassBoxOk,
        matOk,
        gridOk
      };
    }
  };
})();
