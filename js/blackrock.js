(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});

  // ===========================================================================
  // 黑岩石頭產生器（Black Rock Generator）
  //   深灰黑、層理分明、邊緣銳利的碎裂岩，用於《黑岩山谷》構圖。
  //   做法：
  //     1. 細分方塊當底模，足跡改成 5–7 邊的不規則多邊形
  //     2. 天際線：峰頂附近高、邊緣保留崖壁；稜脊雜訊 + 台階化（平頂層台、陡峭台階）
  //     3. 越往上越窄並向峰頂偏移，加上垂直裂縫位移
  //     4. 數個隨機「斷裂平面」切掉岩角 -> 平整斷口與銳利稜線
  //     5. 在傾斜、起伏的層理面交界處往內刻窄溝 -> 細層理紋
  //     6. 平面著色 + 每面頂點色（層與層明暗交錯、交界細暗線、風化受光頂面、岩簷下陰影）
  //   位移皆只依座標計算，方塊各面接縫處位移一致，網格不破洞。
  //   回傳 { geometry, layers, height, triangles }
  // ===========================================================================

  function hash3(x, y, z, seed) {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
    return s - Math.floor(s);
  }

  function noise3(x, y, z, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    let out = 0;
    for (let dx = 0; dx <= 1; dx++) {
      for (let dy = 0; dy <= 1; dy++) {
        for (let dz = 0; dz <= 1; dz++) {
          const wgt = (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
          out += wgt * hash3(xi + dx, yi + dy, zi + dz, seed);
        }
      }
    }
    return out * 2 - 1;
  }

  function ridged(x, z, seed) {
    let sum = 0, amp = 0.6, f = 1;
    for (let o = 0; o < 3; o++) {
      sum += (1 - Math.abs(noise3(x * f, 0.37 * o, z * f, seed + o * 7))) * amp;
      amp *= 0.5;
      f *= 2.1;
    }
    return sum;
  }

  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const smooth = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  // 細分方塊（與 THREE.BoxGeometry(2, 1, 2, sx, sy, sz) 平移到 y 0..1 後的頂點順序、三角面繞向完全相同）
  function buildBox(sx, sy, sz) {
    const pos = [];
    const idx = [];
    let base = 0;
    const plane = (u, v, w, udir, vdir, width, height, depth, gx, gy) => {
      const sw = width / gx, sh = height / gy;
      const hw = width / 2, hh = height / 2, hd = depth / 2;
      const gx1 = gx + 1;
      const vec = [0, 0, 0];
      for (let iy = 0; iy <= gy; iy++) {
        const y = iy * sh - hh;
        for (let ix = 0; ix <= gx; ix++) {
          const x = ix * sw - hw;
          vec[u] = x * udir;
          vec[v] = y * vdir;
          vec[w] = hd;
          pos.push(vec[0], vec[1] + 0.5, vec[2]);
        }
      }
      for (let iy = 0; iy < gy; iy++) {
        for (let ix = 0; ix < gx; ix++) {
          const a = base + ix + gx1 * iy;
          const b = base + ix + gx1 * (iy + 1);
          const c = base + (ix + 1) + gx1 * (iy + 1);
          const d = base + (ix + 1) + gx1 * iy;
          idx.push(a, b, d, b, c, d);
        }
      }
      base += (gx + 1) * (gy + 1);
    };
    // 軸索引：x = 0, y = 1, z = 2
    plane(2, 1, 0, -1, -1, 2, 1, 2, sz, sy);   // +x
    plane(2, 1, 0, 1, -1, 2, 1, -2, sz, sy);   // -x
    plane(0, 2, 1, 1, 1, 2, 2, 1, sx, sz);     // +y
    plane(0, 2, 1, 1, -1, 2, 2, -1, sx, sz);   // -y
    plane(0, 1, 2, 1, -1, 2, 1, 2, sx, sy);    // +z
    plane(0, 1, 2, -1, -1, 2, 1, -2, sx, sy);  // -z
    return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
  }

  // 頂面高度場：把每個朝上的三角面投影到 XZ 網格，記錄最高點（岩石視為實心柱）
  //   heights[j * n + i]：格中心 (x, z) 的岩頂高度（0 = 沒有岩石）
  //   rimR[k]：方位角 k 的足跡最外緣半徑（擺放避讓用）
  const HF_N = 56;
  const RIM_BINS = 32;
  function buildHeightField(p, W, D) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = 0;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i] < minX) minX = p[i];
      if (p[i] > maxX) maxX = p[i];
      if (p[i + 2] < minZ) minZ = p[i + 2];
      if (p[i + 2] > maxZ) maxZ = p[i + 2];
      if (p[i + 1] > maxY) maxY = p[i + 1];
    }
    const n = HF_N;
    const cell = Math.max(maxX - minX, maxZ - minZ) / (n - 1) || 1;
    const ox = (minX + maxX) / 2 - cell * (n - 1) / 2;
    const oz = (minZ + maxZ) / 2 - cell * (n - 1) / 2;
    const heights = new Float32Array(n * n);
    for (let t = 0; t < p.length; t += 9) {
      const ax = p[t], ay = p[t + 1], az = p[t + 2];
      const bx = p[t + 3], by = p[t + 4], bz = p[t + 5];
      const cx = p[t + 6], cy = p[t + 7], cz = p[t + 8];
      const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(den) < 1e-9) continue;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - ox) / cell));
      const i1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx, cx) - ox) / cell));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - oz) / cell));
      const j1 = Math.min(n - 1, Math.ceil((Math.max(az, bz, cz) - oz) / cell));
      for (let j = j0; j <= j1; j++) {
        const z = oz + j * cell;
        for (let i = i0; i <= i1; i++) {
          const x = ox + i * cell;
          const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den;
          const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den;
          const l3 = 1 - l1 - l2;
          if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
          const y = l1 * ay + l2 * by + l3 * cy;
          const k = j * n + i;
          if (y > heights[k]) heights[k] = y;
        }
      }
    }
    // 再把每個頂點蓋到最近的格子：比格距還細的尖峰、岩角也不會漏掉（碰撞寧可保守）
    for (let t = 0; t < p.length; t += 3) {
      const i = Math.round((p[t] - ox) / cell);
      const j = Math.round((p[t + 2] - oz) / cell);
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const k = j * n + i;
      if (p[t + 1] > heights[k]) heights[k] = p[t + 1];
    }

    // 足跡外緣：每個方位角取高度 > 1 的格子最遠距離（加半格保守值）
    const rimR = new Float32Array(RIM_BINS);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        if (heights[j * n + i] <= 1) continue;
        const x = ox + i * cell, z = oz + j * cell;
        const r = Math.hypot(x, z) + cell * 0.75;
        const a = Math.atan2(z, x);
        const b = ((Math.round((a / (Math.PI * 2)) * RIM_BINS) % RIM_BINS) + RIM_BINS) % RIM_BINS;
        for (let db = -1; db <= 1; db++) {
          const bb = (b + db + RIM_BINS) % RIM_BINS;
          if (r > rimR[bb]) rimR[bb] = r;
        }
      }
    }
    let maxRim = 0;
    for (let k = 0; k < RIM_BINS; k++) if (rimR[k] > maxRim) maxRim = rimR[k];
    return { n, cell, ox, oz, heights, rimR, rimBins: RIM_BINS, maxRim, maxY };
  }

  // 高度場雙線性取樣（局部座標）；足跡外回傳 0
  function sampleHeight(field, lx, lz) {
    const fx = (lx - field.ox) / field.cell;
    const fz = (lz - field.oz) / field.cell;
    const n = field.n;
    if (fx < 0 || fz < 0 || fx > n - 1 || fz > n - 1) return 0;
    const i = Math.min(n - 2, Math.floor(fx)), j = Math.min(n - 2, Math.floor(fz));
    const h = field.heights;
    const h00 = h[j * n + i], h10 = h[j * n + i + 1], h01 = h[(j + 1) * n + i], h11 = h[(j + 1) * n + i + 1];
    // 取四角最大值（不做線性內插）：黑岩充滿垂直岩壁與台階，內插會把陡壁削成斜坡而低估高度；
    // 寧可在台階邊緣多算半格，也不讓蝦身穿進岩壁
    const a = h00 > h10 ? h00 : h10;
    const b = h01 > h11 ? h01 : h11;
    return a > b ? a : b;
  }

  App.BlackRock = {
    sampleHeight,
    // 足跡外緣半徑（局部方位角）
    rimRadius(field, angle) {
      const b = ((Math.round((angle / (Math.PI * 2)) * field.rimBins) % field.rimBins) + field.rimBins) % field.rimBins;
      return field.rimR[b];
    },
    /**
     * @param {object} o
     *   seed, width, height, depth — 尺寸
     *   layers  — 台階層數（4–12）
     *   jag     — 天際線鋸齒與斷口數量 0–1
     *   peakX   — 峰頂左右偏移（-0.5–0.5，以寬度為單位）
     *   taper   — 越往上越窄的程度 0–1（1 = 尖峰）
     *   dip     — 層理傾角
     *   crack   — 垂直裂縫強度 0–1
     *   ledge   — 層理凹槽深度 0–1
     *   detail  — 網格細緻度倍率（遠景小石可用 0.6 降低面數）
     */
    createGeometry(o = {}) {
      const seed = o.seed ?? 1;
      const W = o.width ?? 60;
      const H = o.height ?? 50;
      const D = o.depth ?? W * 0.7;
      const L = Math.max(3, o.layers ?? 8);
      const jag = o.jag ?? 0.8;
      const peakX = o.peakX ?? 0.12;
      const taper = o.taper ?? 0.7;
      const dip = o.dip ?? 0.08;
      const crack = o.crack ?? 0.7;
      const ledge = o.ledge ?? 0.7;
      const detail = o.detail ?? 1;
      const rand = mulberry32(seed * 7919 + 3);

      const strata = Math.round(L * 2.2);
      const segX = Math.max(8, Math.round((W / 4) * detail));
      const segY = Math.max(18, Math.round(strata * 4 * detail));
      const segZ = Math.max(6, Math.round((D / 4) * detail));
      // 底模：細分方塊（頂點順序與 THREE.BoxGeometry 相同），y 範圍 0..1、x/z 範圍 -1..1
      const box = buildBox(segX, segY, segZ);
      const vCount = box.pos.length / 3;

      // 1. 不規則多邊形足跡
      const nSides = 5 + Math.floor(rand() * 3);
      const polyA = [], polyR = [];
      for (let k = 0; k < nSides; k++) {
        polyA.push(((k + (rand() - 0.5) * 0.6) / nSides) * Math.PI * 2);
        polyR.push(0.78 + rand() * 0.3);
      }
      const polyRadius = (ang) => {
        const a = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        for (let k = 0; k < nSides; k++) {
          const a0 = polyA[k];
          const a1 = k + 1 < nSides ? polyA[k + 1] : polyA[0] + Math.PI * 2;
          let aa = a;
          if (aa < a0) aa += Math.PI * 2;
          if (aa >= a0 && aa <= a1) {
            const p0x = Math.cos(a0) * polyR[k], p0y = Math.sin(a0) * polyR[k];
            const r1 = polyR[(k + 1) % nSides];
            const p1x = Math.cos(a1) * r1, p1y = Math.sin(a1) * r1;
            const dx = Math.cos(aa), dy = Math.sin(aa), ex = p1x - p0x, ey = p1y - p0y;
            const den = dx * ey - dy * ex;
            return Math.abs(den) > 1e-6 ? (p0x * ey - p0y * ex) / den : polyR[k];
          }
        }
        return 1;
      };

      // 2. 天際線（台階化）
      const edgeH = 0.66 - taper * 0.3;
      const peakPow = 0.9 + taper * 1.1;
      const cache = new Map();
      const column = (u, w) => {
        const key = `${u.toFixed(4)}|${w.toFixed(4)}`;
        let c = cache.get(key);
        if (c) return c;
        const m = Math.max(Math.abs(u), Math.abs(w));
        const hyp = Math.hypot(u, w);
        const ang = Math.atan2(w, u);
        const rr = hyp > 1e-6 ? m * polyRadius(ang) : 0;
        const du = Math.cos(ang) * rr, dw = Math.sin(ang) * rr;
        const d = Math.min(1.4, Math.hypot((du - peakX * 2) / (1 + Math.abs(peakX)), dw * 0.9));
        const env = Math.max(0, 1 - Math.pow(d, peakPow));
        let s = edgeH + (1 - edgeH) * env;
        s *= 0.8 + 0.32 * ridged(du * 1.5 + seed * 0.11, dw * 1.5, seed) * jag;
        s = Math.min(1.05, Math.max(0.2, s));
        const q = s * L;
        s = Math.max(0.18, (Math.floor(q) + smooth(0.62, 1, q - Math.floor(q))) / L);
        c = { du, dw, s };
        cache.set(key, c);
        return c;
      };

      // 層理面：帶傾角與起伏，回傳層內相位 0..1
      const strataPhase = (x, y, z) => {
        const tilt = dip * x * 0.5
          + noise3(x * 0.03, 2.2, z * 0.03, seed + 4) * 0.35 / strata
          + noise3(x * 0.12, 7.7, z * 0.12, seed + 14) * 0.12 / strata;
        const ph = (y / H + tilt) * strata;
        return ph - Math.floor(ph);
      };

      // 3. 收窄、偏移、垂直裂縫
      const P = new Float32Array(vCount * 3);
      for (let i = 0; i < vCount; i++) {
        const u = box.pos[i * 3], v = box.pos[i * 3 + 1], w = box.pos[i * 3 + 2];
        const col = column(u, w);
        const y = v * col.s;
        const narrow = 1 - Math.pow(y, 1.4) * taper * 0.45;
        const shift = peakX * Math.pow(y, 1.1) * 0.8;
        let x = col.du * narrow, z = col.dw * narrow;
        const cAmp = crack * 0.06;
        x += noise3(u * 3.1, y * 0.8, w * 3.1, seed + 8) * cAmp;
        z += noise3(u * 3.1 + 17, y * 0.8, w * 3.1 + 5, seed + 8) * cAmp;
        P[i * 3] = (x + shift) * W * 0.5;
        P[i * 3 + 1] = Math.max(0, y) * H;
        P[i * 3 + 2] = z * D * 0.5;
      }

      // 4. 斷裂平面
      const nCuts = 3 + Math.floor(rand() * 3 + jag * 2);
      for (let j = 0; j < nCuts; j++) {
        const a = rand() * Math.PI * 2;
        const ny0 = -0.05 + rand() * 0.75;
        const nl = Math.hypot(Math.cos(a), ny0, Math.sin(a));
        const nx = Math.cos(a) / nl, ny = ny0 / nl, nz = Math.sin(a) / nl;
        let sup = -Infinity;
        for (let i = 0; i < vCount; i++) {
          const dd = P[i * 3] * nx + P[i * 3 + 1] * ny + P[i * 3 + 2] * nz;
          if (dd > sup) sup = dd;
        }
        const dcut = sup * (0.8 + rand() * 0.12);
        for (let i = 0; i < vCount; i++) {
          const dd = P[i * 3] * nx + P[i * 3 + 1] * ny + P[i * 3 + 2] * nz;
          if (dd > dcut) {
            const e = dd - dcut;
            P[i * 3] -= e * nx;
            P[i * 3 + 1] = Math.max(0, P[i * 3 + 1] - e * ny);
            P[i * 3 + 2] -= e * nz;
          }
        }
      }

      // 5. 細層理凹槽 + 碎面雜訊
      let cxm = 0, czm = 0;
      for (let i = 0; i < vCount; i++) { cxm += P[i * 3]; czm += P[i * 3 + 2]; }
      cxm /= vCount;
      czm /= vCount;
      for (let i = 0; i < vCount; i++) {
        let x = P[i * 3];
        const y = P[i * 3 + 1];
        let z = P[i * 3 + 2];
        const ph = strataPhase(x, y, z);
        const edge = Math.min(ph, 1 - ph);
        const mask = smooth(-0.3, 0.4, noise3(x * 0.05, y * 0.05, z * 0.05, seed + 6));
        const groove = Math.exp(-Math.pow(edge / 0.12, 2)) * ledge * mask * Math.min(W, D) * 0.035;
        const rx = x - cxm, rz = z - czm, rl = Math.hypot(rx, rz);
        if (rl > 1e-3 && y > 0.5) {
          x -= (rx / rl) * groove;
          z -= (rz / rl) * groove;
        }
        const f = 0.16;
        x += noise3(x * f, y * f, z * f, seed + 13) * 0.7;
        z += noise3(x * f + 3, y * f, z * f + 3, seed + 13) * 0.7;
        P[i * 3] = x; P[i * 3 + 2] = z;
      }

      // 展開成非索引三角面（平面著色需要每面獨立頂點）
      const idx = box.idx;
      const p = new Float32Array(idx.length * 3);
      for (let t = 0; t < idx.length; t++) {
        const k = idx[t] * 3;
        p[t * 3] = P[k]; p[t * 3 + 1] = P[k + 1]; p[t * 3 + 2] = P[k + 2];
      }
      const count = p.length / 3;

      // 6. 每面頂點色（線性色值）
      const colr = new Float32Array(count * 3);
      for (let i = 0; i < p.length; i += 9) {
        const e1x = p[i + 3] - p[i], e1y = p[i + 4] - p[i + 1], e1z = p[i + 5] - p[i + 2];
        const e2x = p[i + 6] - p[i], e2y = p[i + 7] - p[i + 1], e2z = p[i + 8] - p[i + 2];
        const cnx = e1y * e2z - e1z * e2y, cny = e1z * e2x - e1x * e2z, cnz = e1x * e2y - e1y * e2x;
        const nrm = { y: cny / (Math.hypot(cnx, cny, cnz) || 1) };
        const cx = (p[i] + p[i + 3] + p[i + 6]) / 3, cyy = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, cz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3;
        const cy = cyy / H;
        const mottle = noise3(cx * 0.1, cyy * 0.1, cz * 0.1, seed + 3);
        const ph = strataPhase(cx, cyy, cz);
        const band = (ph < 0.5 ? 1 : 0.86) * (1 + 0.08 * noise3(cx * 0.3, cyy * 0.6, cz * 0.3, seed + 19));
        const line = 1 - 0.45 * Math.exp(-Math.pow(Math.min(ph, 1 - ph) / 0.06, 2));
        const base = (0.052 + mottle * 0.012) * band * line;
        let r = base, g = base * 1.03, bl = base * 1.08;
        if (nrm.y > 0.45) {
          const lift = 0.035 + 0.03 * nrm.y;      // 風化受光頂面
          r += lift; g += lift; bl += lift * 0.98;
        } else if (nrm.y < -0.2) {
          r *= 0.4; g *= 0.4; bl *= 0.45;          // 岩簷下陰影
        }
        if (cy < 0.05) { r *= 0.75; g *= 0.75; bl *= 0.75; }
        for (let vv = 0; vv < 3; vv++) {
          colr[i + vv * 3] = r;
          colr[i + vv * 3 + 1] = g;
          colr[i + vv * 3 + 2] = bl;
        }
      }
      // 依實際網格建立「頂面高度場」與「足跡外緣半徑」：落腳高度、蝦的碰撞、擺放避讓都用它
      const field = buildHeightField(p, W, D);

      let geometry = null;
      if (typeof THREE !== 'undefined') {
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(p, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colr, 3));
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
      }

      // 供碰撞與落腳使用：每層一個水平橢圓（第 3 步會依實際網格校正）
      const layers = [];
      for (let li = 0; li < L; li++) {
        const yy = (li + 0.5) / L;
        const narrow = 1 - Math.pow(yy, 1.4) * taper * 0.45;
        layers.push({
          y0: (li / L) * H,
          y1: ((li + 1) / L) * H,
          cx: peakX * Math.pow(yy, 1.1) * 0.8 * W * 0.5,
          cz: 0,
          rx: narrow * W * 0.5,
          rz: narrow * D * 0.5
        });
      }
      return { geometry, positions: p, colors: colr, field, layers, height: H, triangles: count / 3 };
    },

    // 依構圖中的岩石參數取得（並快取）幾何與高度場；物理、落腳與繪製共用同一份資料
    _cache: new Map(),
    getRockData(rock) {
      const key = `${rock.seed}|${rock.W.toFixed(1)}|${rock.H.toFixed(1)}|${rock.D.toFixed(1)}|${rock.taper}|${rock.peakX}|${rock.dip}|${rock.layers}`;
      let d = this._cache.get(key);
      if (!d) {
        // 大石細緻、小石精簡：整缸 23 顆岩石約 8.5 萬面
        const detail = Math.max(0.26, Math.min(0.5, Math.sqrt(rock.W * rock.H) / 300));
        d = this.createGeometry({
          seed: rock.seed,
          width: rock.W,
          height: rock.H,
          depth: rock.D,
          layers: rock.layers,
          taper: rock.taper,
          peakX: rock.peakX,
          dip: rock.dip,
          jag: rock.jag,
          detail
        });
        if (this._cache.size > 80) {
          for (const v of this._cache.values()) if (v.geometry) v.geometry.dispose();
          this._cache.clear();
        }
        this._cache.set(key, d);
      }
      return d;
    },

    // 世界座標 -> 岩石局部座標（岩石繞 Y 軸旋轉 rot）
    toLocal(rock, x, z, out) {
      const dx = x - rock.x, dz = z - rock.z;
      const c = rock.cosR, s = rock.sinR;
      out.x = dx * c - dz * s;
      out.z = dx * s + dz * c;
      return out;
    },

    getMaterial() {
      if (!this._mat) {
        this._mat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          flatShading: true,
          roughness: 0.82,
          metalness: 0.05
        });
      }
      return this._mat;
    }
  };
})();
