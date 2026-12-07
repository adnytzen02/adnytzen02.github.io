/* =========================================================
 * 網球蝦（Atyopsis spinipes）專用程序化 3D 模型與動畫
 * - 流線頭胸甲、6 節腹部（關節鏈，可整條彎曲）、尾扇（尾節＋4 片尾肢）
 * - 兩對長觸鬚（第二觸角＋雙分叉的第一觸角）：頂點 Shader 依水流與游動擺動
 * - 3 對抓握步足（第 3 對最粗、帶刺；趾節會彎曲抓握）
 * - 4 把半透明濾食扇：Shader 控制開合，每把各自計時、同側兩把輪流，不會同時收起
 * 只負責外觀；碰撞、行為仍由 physics.js 與 shrimp.js 處理（體型比例與其他蝦相同）
 * 載入順序：ada3d.js 之後、shrimp.js 之前
 * ========================================================= */
(() => {
  const App = window.AdaAquascapeApp;
  if (!App || !App.Ada3DEngine) return;
  const E = App.Ada3DEngine;
  const { state } = App;

  // =========================================================
  // 純陣列建模（不依賴 THREE，可在 Node 測試）
  // =========================================================
  // 截面：x 沿身體、yc 中心高、w 半寬（z）、h 上半高、hb 下半高（側甲往下延伸）
  function buildLoft(sections, N, v0, v1, p = 0.82) {
    const K = sections.length;
    const W = N + 1;
    const vCount = K * W + 2;
    const pos = new Float32Array(vCount * 3);
    const uv = new Float32Array(vCount * 2);
    const triCount = (K - 1) * N * 2 + N * 2;
    const idx = new Uint16Array(triCount * 3);
    for (let k = 0; k < K; k++) {
      const s = sections[k];
      for (let j = 0; j <= N; j++) {
        const th = (j % N) / N * Math.PI * 2;
        const c = Math.cos(th);
        const sn = Math.sin(th);
        const o = (k * W + j) * 3;
        pos[o] = s[0];
        pos[o + 1] = s[1] + (sn >= 0 ? s[3] : s[4]) * Math.sign(sn) * Math.pow(Math.abs(sn), p);
        pos[o + 2] = s[2] * Math.sign(c) * Math.pow(Math.abs(c), p);
        uv[(k * W + j) * 2] = j / N;                       // u：繞一圈（0.25 = 背上）
        uv[(k * W + j) * 2 + 1] = v0 + (v1 - v0) * (k / (K - 1));
      }
    }
    let t = 0;
    for (let k = 0; k < K - 1; k++) {
      for (let j = 0; j < N; j++) {
        const a = k * W + j, b = (k + 1) * W + j, c = (k + 1) * W + j + 1, d = k * W + j + 1;
        idx[t++] = a; idx[t++] = b; idx[t++] = c;
        idx[t++] = a; idx[t++] = c; idx[t++] = d;
      }
    }
    // 兩端封口（中心點扇形；方向與側面相反才會封閉）
    for (const [k, ci] of [[0, K * W], [K - 1, K * W + 1]]) {
      let cx = 0, cy = 0, cz = 0;
      for (let j = 0; j < N; j++) {
        const o = (k * W + j) * 3;
        cx += pos[o]; cy += pos[o + 1]; cz += pos[o + 2];
      }
      pos[ci * 3] = cx / N; pos[ci * 3 + 1] = cy / N; pos[ci * 3 + 2] = cz / N;
      uv[ci * 2] = 0.5; uv[ci * 2 + 1] = k === 0 ? v0 : v1;
      for (let j = 0; j < N; j++) {
        const a = k * W + j, b = k * W + j + 1;
        if (k === 0) { idx[t++] = ci; idx[t++] = a; idx[t++] = b; }
        else { idx[t++] = ci; idx[t++] = b; idx[t++] = a; }
      }
    }
    // 方向檢查：體積為負就整個翻面（法線朝外）
    if (signedVolume(pos, idx) < 0) {
      for (let i = 0; i < idx.length; i += 3) { const tmp = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp; }
    }
    const nrm = seamNormals(pos, idx, K, W);
    return { pos, uv, idx, nrm };
  }

  function signedVolume(pos, idx) {
    let v = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1])
        - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c])
        + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
    }
    return v / 6;
  }

  // 平滑法線：接縫兩側（j=0 與 j=N）一起算，沒有接縫線
  function seamNormals(pos, idx, K, W) {
    const n = new Float32Array(pos.length);
    const weld = (i) => (i < K * W && i % W === W - 1 ? i - (W - 1) : i);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
      const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      for (const q of [a, b, c]) {
        const w = weld(q) * 3;
        n[w] += fx; n[w + 1] += fy; n[w + 2] += fz;
      }
    }
    for (let k = 0; k < K; k++) {
      const s = k * W, e = s + W - 1;
      n[e * 3] = n[s * 3]; n[e * 3 + 1] = n[s * 3 + 1]; n[e * 3 + 2] = n[s * 3 + 2];
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
    return n;
  }

  // 依關鍵截面內插出平滑的一串截面（Catmull-Rom）
  function resample(keys, xs) {
    const out = [];
    for (const x of xs) {
      let i = 0;
      while (i < keys.length - 2 && !(x <= keys[i][0] && x >= keys[i + 1][0])) i++;
      const p1 = keys[i], p2 = keys[i + 1];
      const p0 = keys[Math.max(0, i - 1)], p3 = keys[Math.min(keys.length - 1, i + 2)];
      const t = (p1[0] - x) / (p1[0] - p2[0] || 1);
      const row = [x];
      for (let c = 1; c < 5; c++) {
        const a = p0[c], b = p1[c], d = p2[c], e = p3[c];
        const v = 0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (-a + 3 * b - 3 * d + e) * t * t * t);
        row.push(v);
      }
      out.push(row);
    }
    return out;
  }
  const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * (i / (n - 1)));

  // 濾食扇：M 條剛毛 × K 段，只放屬性（aRay 橫向、aR 沿半徑）；實際形狀由 Shader 依開合程度算出
  function buildFanArrays(M, K) {
    const n = M * K;
    const pos = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2);
    const aRay = new Float32Array(n);
    const aR = new Float32Array(n);
    const idx = new Uint16Array((M - 1) * (K - 1) * 6);
    let t = 0;
    for (let i = 0; i < M; i++) {
      for (let k = 0; k < K; k++) {
        const v = i * K + k;
        const r = i / (M - 1), rr = k / (K - 1);
        aRay[v] = r; aR[v] = rr;
        uv[v * 2] = r; uv[v * 2 + 1] = rr;
        // 給包圍球用的大略位置（張開時的樣子）
        const around = (r - 0.5) * 5.6, cone = 1.05;
        pos[v * 3] = Math.sin(cone) * Math.sin(around) * rr * 4;
        pos[v * 3 + 1] = -Math.cos(cone) * rr * 4;
        pos[v * 3 + 2] = Math.sin(cone) * Math.cos(around) * rr * 4;
      }
    }
    for (let i = 0; i < M - 1; i++) {
      for (let k = 0; k < K - 1; k++) {
        const a = i * K + k, b = (i + 1) * K + k, c = (i + 1) * K + k + 1, d = i * K + k + 1;
        idx[t++] = a; idx[t++] = b; idx[t++] = c;
        idx[t++] = a; idx[t++] = c; idx[t++] = d;
      }
    }
    return { pos, uv, aRay, aR, idx };
  }

  // =========================================================
  // 外形設定（局部座標：+X 朝頭、+Y 朝上、Z 左右；校正真實網球蝦約 6:1 修長流線長高比）
  // =========================================================
  const CARAPACE = [ // x, yc, w, h, hb
    [16.4, 1.84, 0.54, 0.50, 0.48],
    [15.4, 1.64, 1.16, 1.08, 1.12],
    [14.0, 1.44, 1.68, 1.62, 1.72],
    [11.6, 1.24, 1.98, 2.08, 2.20],
    [ 8.4, 1.18, 2.12, 2.32, 2.42],
    [ 5.0, 1.18, 2.10, 2.36, 2.38],
    [ 2.4, 1.16, 2.00, 2.28, 2.24],
    [ 1.1, 1.14, 1.92, 2.20, 2.12]
  ];
  const ABDOMEN = [
    [  2.0,  1.14, 1.86, 2.16, 2.12],
    [ -1.4,  1.16, 1.82, 2.24, 2.48],
    [ -4.5,  0.98, 1.68, 2.10, 2.26],
    [ -7.6,  0.66, 1.46, 1.82, 1.84],
    [-10.4,  0.34, 1.22, 1.48, 1.42],
    [-13.0,  0.06, 0.98, 1.18, 1.10],
    [-16.4, -0.20, 0.74, 0.92, 0.84]
  ];
  // 6 節的前後範圍（前一節蓋住後一節 0.4；第 6 節尾柄修長漸收）
  const SOMITES = [[1.8, -1.2], [-0.8, -4.1], [-3.7, -6.8], [-6.4, -9.4], [-9.0, -11.9], [-11.5, -16.2]];

  // =========================================================
  // 共用資源（所有網球蝦共用；移除單隻蝦時不釋放）
  // =========================================================
  const shared = (o) => { if (o) { o.userData = o.userData || {}; o.userData.shared = true; } return o; };
  const res = {};

  function geoFromLoft(L) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(L.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(L.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(L.uv, 2));
    g.setIndex(new THREE.BufferAttribute(L.idx, 1));
    return shared(g);
  }

  // 甲殼貼圖：u 繞一圈、v 沿身體；縱向木紋、細斑、背中線（淡奶油色）
  function shellTexture() {
    if (res.shellTex) return res.shellTex;
    const W = 512, H = 256;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0.0, '#8d4828');
    grad.addColorStop(0.25, '#5f2816');
    grad.addColorStop(0.5, '#8d4828');
    grad.addColorStop(0.75, '#c99566');
    grad.addColorStop(1.0, '#8d4828');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    let seed = 17;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // 大片斑駁（琥珀／紅褐交融）
    for (let i = 0; i < 40; i++) {
      const x = rnd() * W, y = rnd() * H, r = 12 + rnd() * 40;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      const warm = rnd() < 0.5;
      rg.addColorStop(0, warm ? 'rgba(214, 140, 74, 0.16)' : 'rgba(92, 34, 18, 0.18)');
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = rg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // 縱向木紋線
    for (let i = 0; i < 150; i++) {
      const x0 = rnd() * W;
      const amp = 1 + rnd() * 2.5, f = 0.02 + rnd() * 0.04, ph = rnd() * 6;
      g.strokeStyle = rnd() < 0.7 ? `rgba(58, 22, 10, ${0.12 + rnd() * 0.16})` : `rgba(240, 190, 140, ${0.08 + rnd() * 0.1})`;
      g.lineWidth = 0.6 + rnd() * 1.2;
      g.beginPath();
      for (let y = 0; y <= H; y += 8) {
        const x = x0 + Math.sin(y * f + ph) * amp;
        if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    // 深褐細斑
    for (let i = 0; i < 520; i++) {
      g.fillStyle = `rgba(48, 20, 10, ${0.25 + rnd() * 0.35})`;
      g.beginPath();
      g.arc(rnd() * W, rnd() * H, 0.5 + rnd() * 1.1, 0, Math.PI * 2);
      g.fill();
    }
    // 背中線（u = 0.25）
    const sx = W * 0.25;
    const sg = g.createLinearGradient(sx - 11, 0, sx + 11, 0);
    sg.addColorStop(0, 'rgba(239, 224, 189, 0)');
    sg.addColorStop(0.3, 'rgba(239, 224, 189, 0.92)');
    sg.addColorStop(0.7, 'rgba(239, 224, 189, 0.92)');
    sg.addColorStop(1, 'rgba(239, 224, 189, 0)');
    g.fillStyle = sg;
    g.fillRect(sx - 11, 0, 22, H);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    res.shellTex = shared(tex);
    return tex;
  }

  // 濾食扇剛毛貼圖：x 橫跨扇面、y 沿半徑（上＝根部）；剛毛之間透明
  function fanTexture() {
    if (res.fanTex) return res.fanTex;
    const W = 256, H = 128;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    // 極淡的膜，讓扇面有一點體積
    const mg = g.createLinearGradient(0, 0, 0, H);
    mg.addColorStop(0, 'rgba(232, 214, 180, 0.22)');
    mg.addColorStop(1, 'rgba(255, 255, 255, 0.03)');
    g.fillStyle = mg;
    g.fillRect(0, 0, W, H);
    let seed = 29;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const N = 56;
    g.lineCap = 'round';
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N * W + (rnd() - 0.5) * 1.5;
      const len = H * (0.86 + rnd() * 0.14);
      // 主剛毛（根部淡褐、末端近白並變透明）
      const lg = g.createLinearGradient(0, 0, 0, len);
      lg.addColorStop(0, 'rgba(214, 178, 130, 0.95)');
      lg.addColorStop(0.5, 'rgba(244, 234, 212, 0.9)');
      lg.addColorStop(1, 'rgba(255, 255, 255, 0.4)');
      g.strokeStyle = lg;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + (rnd() - 0.5) * 1.2, len);
      g.stroke();
      // 羽狀小毛
      g.lineWidth = 0.6;
      for (let y = 10; y < len - 4; y += 5) {
        const side = (y / 5) % 2 ? 1 : -1;
        const l = 2 + 3 * Math.sin(Math.PI * y / len);
        g.strokeStyle = `rgba(250, 244, 230, ${0.28 + 0.2 * (1 - y / len)})`;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + side * l, y + l * 1.2);
        g.stroke();
      }
    }
    // 根部關節的顏色
    const rg = g.createLinearGradient(0, 0, 0, 10);
    rg.addColorStop(0, 'rgba(176, 116, 72, 0.95)');
    rg.addColorStop(1, 'rgba(176, 116, 72, 0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, W, 10);
    const tex = new THREE.CanvasTexture(c);
    tex.flipY = false;                 // 畫布上方 = 根部（v = 0）
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    res.fanTex = shared(tex);
    return tex;
  }

  function materials() {
    if (res.mats) return res.mats;
    const shell = new THREE.MeshPhysicalMaterial({
      map: shellTexture(),
      roughness: 0.34,
      clearcoat: 0.72,
      clearcoatRoughness: 0.22
    });
    const tail = new THREE.MeshPhysicalMaterial({
      color: 0xc0805a,
      roughness: 0.4,
      clearcoat: 0.5,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide
    });
    const leg = new THREE.MeshPhysicalMaterial({ color: 0x9a5534, roughness: 0.36, clearcoat: 0.62 });
    const joint = new THREE.MeshPhysicalMaterial({ color: 0xd9a275, roughness: 0.3, clearcoat: 0.7 });
    const spine = new THREE.MeshStandardMaterial({ color: 0x3e1d10, roughness: 0.5 });
    const eyeCore = new THREE.MeshBasicMaterial({ color: 0x110d0a });
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
    res.mats = { shell, tail, leg, joint, spine, eyeCore, glint };
    Object.values(res.mats).forEach(shared);
    return res.mats;
  }

  // 身體幾何（依公母快取：母蝦略寬、腹側甲略深）
  function bodyGeos(isFemale) {
    const key = isFemale ? 'F' : 'M';
    res.body = res.body || {};
    if (res.body[key]) return res.body[key];
    const g = isFemale ? 1.06 : 1.0;
    const tweak = (rows) => rows.map((r) => [r[0], r[1], r[2] * g, r[3], r[4] * g]);
    const N = 24;
    const cara = geoFromLoft(buildLoft(resample(tweak(CARAPACE), lin(16.4, 1.1, 22)), N, 0.0, 0.42));
    const somites = SOMITES.map(([xa, xb], i) => {
      const rows = resample(tweak(ABDOMEN), lin(xa, xb, 7));
      const flare = [0.94, 1.0, 1.0, 1.0, 1.0, 1.0, 1.035];
      const scaled = rows.map((r, k) => [r[0], r[1], r[2] * flare[k], r[3] * flare[k], r[4] * flare[k]]);
      return geoFromLoft(buildLoft(scaled, N, 0.44 + i * 0.075, 0.5 + i * 0.075));
    });
    const rostrum = geoFromLoft(buildLoft(
      lin(15.4, 20.2, 8).map((x) => {
        const t = (x - 15.4) / 4.8;
        return [x, 2.22 - 0.38 * t * t, 0.34 * (1 - t) + 0.03, 0.58 * (1 - t) + 0.05, 0.36 * (1 - t) + 0.04];
      }), 8, 0.0, 0.05, 0.9));
    const telson = geoFromLoft(buildLoft(
      lin(-15.8, -21.8, 9).map((x) => {
        const t = (x + 15.8) / -6.0;
        return [x, -0.20 - 0.38 * t, 0.92 - 0.66 * t, 0.38 - 0.20 * t, 0.32 - 0.16 * t];
      }), 10, 0.92, 1.0, 0.9));
    res.body[key] = { cara, somites, rostrum, telson };
    return res.body[key];
  }

  // 兩對長觸鬚的幾何：第二觸角（長，往後弧過身體）＋第一觸角（雙分叉）
  function antennaGeos() {
    if (res.ant) return res.ant;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const list = [];
    const add = (pts, segs, r0, r1, seed) => {
      const geo = E.createTaperedFilamentGeo(new THREE.CatmullRomCurve3(pts), segs, r0, r1, 5);
      const n = geo.attributes.position.count;
      geo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n).fill(seed), 1));
      list.push(shared(geo));
    };
    [-1, 1].forEach((s, si) => {
      add([V(15.6, 0.95, s * 0.72), V(17.8, 1.15, s * 1.35), V(19.6, 2.6, s * 2.3), V(19.0, 6.2, s * 3.5), V(15.0, 9.2, s * 4.7),
        V(8.0, 10.8, s * 5.8), V(-2.0, 11.4, s * 6.8), V(-12.0, 10.8, s * 7.6), V(-22.0, 9.4, s * 8.2), V(-30.0, 8.0, s * 8.6)], 44, 0.14, 0.030, 0.3 + si * 2.1);
      add([V(15.8, 1.48, s * 0.42), V(18.6, 1.82, s * 0.76), V(21.0, 2.9, s * 1.1), V(23.2, 4.5, s * 1.65)], 16, 0.10, 0.026, 1.1 + si * 1.3);
      add([V(15.8, 1.36, s * 0.44), V(18.6, 1.56, s * 0.86), V(21.2, 1.45, s * 1.62), V(23.6, 1.6, s * 2.4)], 16, 0.095, 0.026, 2.4 + si * 0.9);
    });
    res.ant = list;
    return list;
  }

  function fanGeo() {
    if (res.fanGeo) return res.fanGeo;
    const A = buildFanArrays(25, 7);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(A.pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(A.uv, 2));
    g.setAttribute('aRay', new THREE.BufferAttribute(A.aRay, 1));
    g.setAttribute('aR', new THREE.BufferAttribute(A.aR, 1));
    g.setIndex(new THREE.BufferAttribute(A.idx, 1));
    res.fanGeo = shared(g);
    return g;
  }

  // =========================================================
  // Shader：觸鬚隨水流擺動、濾食扇開合
  // =========================================================
  const ANT_VS = `#include <begin_vertex>
  {
    float tA = uv.x;
    float wA = tA * tA;
    float ph = uTime * 1.7 + uPhase + aSeed;
    vec3 sway = vec3(0.0, sin(ph - tA * 4.5), cos(ph * 0.83 - tA * 3.6 + aSeed)) * (uSway * wA);
    vec3 flowD = uFlow * (wA * (0.85 + 0.15 * sin(ph * 1.3 - tA * 7.0)));
    transformed += sway + flowD;
  }`;
  const FAN_VS = `#include <begin_vertex>
  {
    float op = clamp(uOpen, 0.0, 1.0);
    float cone = mix(0.05, 1.05, op);
    float around = (aRay - 0.5) * mix(0.35, 5.6, op);
    float flutter = sin(uTime * 3.1 + aRay * 9.0 + uPhase) * 0.07 * aR * op;
    float c2 = cone + flutter;
    vec3 dirF = vec3(sin(c2) * sin(around), -cos(c2), sin(c2) * cos(around));
    dirF.y -= aR * aR * 0.18 * op;
    transformed = normalize(dirF) * (aR * uLen * mix(0.9, 1.0, op));
  }`;
  App.TennisShaders = { ANT_VS, FAN_VS }; // 測試用

  function antennaMaterial() {
    const base = E.getWhiskerMaterial();
    if (base.map) shared(base.map);
    const u = {
      uTime: { value: 0 },
      uPhase: { value: 0 },
      uSway: { value: 1.6 },
      uFlow: { value: new THREE.Vector3() }
    };
    const m = new THREE.MeshBasicMaterial({
      map: base.map,
      color: 0xc08560,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'attribute float aSeed;\nuniform float uTime;\nuniform float uPhase;\nuniform float uSway;\nuniform vec3 uFlow;\n'
        + sh.vertexShader.replace('#include <begin_vertex>', ANT_VS);
    };
    m.customProgramCacheKey = () => 'tennisAntenna1';
    m.userData.u = u;
    return m;
  }

  function fanMaterial(len, phase) {
    const u = {
      uOpen: { value: 1 },
      uLen: { value: len },
      uTime: { value: 0 },
      uPhase: { value: phase }
    };
    const m = new THREE.MeshBasicMaterial({
      map: fanTexture(),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'attribute float aRay;\nattribute float aR;\nuniform float uOpen;\nuniform float uLen;\nuniform float uTime;\nuniform float uPhase;\n'
        + sh.vertexShader.replace('#include <begin_vertex>', FAN_VS);
    };
    m.customProgramCacheKey = () => 'tennisFan1';
    m.userData.u = u;
    return m;
  }

  // =========================================================
  // 建立一隻網球蝦
  // =========================================================
  // 濾食扇手臂的姿勢（肩、肘、腕的 rotation.z）
  const POSE = {
    filter: [1.35, 0.75, 0.05],   // 往前舉，迎著水流張開（扇子在頭的前方）
    mouth: [0.55, 2.3, 0.2],      // 收起的扇子送到口器
    sweep: [0.35, 0.18, 0.25],    // 往下掃底床（撿蝦糧、靜水時）
    tuck: [-0.15, 2.5, 0.4]       // 游動時收攏
  };

  E.createTennisShrimpMesh = function createTennisShrimpMesh(shrimp) {
    const isFemale = shrimp.gender === 'F';
    const M = materials();
    const B = bodyGeos(isFemale);
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);
    const contactShadow = new THREE.Mesh(this.shadowDiscGeo, this.shadowDiscMat);
    root.add(contactShadow);

    // 1. 流線頭胸甲與額角
    bodyGroup.add(new THREE.Mesh(B.cara, M.shell));
    bodyGroup.add(new THREE.Mesh(B.rostrum, M.shell));

    // 母蝦背鞍（貼在頭胸甲後背）
    let saddleMesh = null;
    if (isFemale) {
      if (!res.saddleGeo) {
        res.saddleGeo = shared(new THREE.SphereGeometry(1, 16, 10));
      }
      saddleMesh = new THREE.Mesh(res.saddleGeo, this.getOvarianSaddleMaterial('tennis', 0.28));
      saddleMesh.position.set(4.2, 2.72, 0);
      saddleMesh.scale.set(2.8, 0.56, 1.46);
      saddleMesh.visible = false;
      bodyGroup.add(saddleMesh);
    }

    // 2. 6 節腹部：關節鏈（每節一個轉軸，彎曲時整條腹部自然捲起）
    const segPivots = [];
    let parent = bodyGroup;
    let prevX = 0;
    SOMITES.forEach(([xa], i) => {
      const jx = i === 0 ? 1.6 : xa + 0.2;
      const pv = new THREE.Group();
      pv.position.set(jx - prevX, i === 0 ? 0.1 : 0, 0);
      parent.add(pv);
      const m = new THREE.Mesh(B.somites[i], M.shell);
      m.position.set(-jx, -0.1, 0);
      pv.add(m);
      pv.userData.jx = jx;
      segPivots.push(pv);
      parent = pv;
      prevX = jx;
    });
    const abdomenPivot = segPivots[0];
    // 掛在第 i 節上的物件：絕對座標換成該節轉軸的局部座標（轉軸在 (jx, 0.1)）
    const toSeg = (i, x, y, z) => new THREE.Vector3(x - segPivots[i].userData.jx, y - 0.1, z);

    // 3. 尾扇：尾節＋4 片尾肢（掛在第 6 節纖細尾柄末端）
    const tailPivot = new THREE.Group();
    tailPivot.position.copy(toSeg(5, -15.8, -0.20, 0));
    segPivots[5].add(tailPivot);
    const telson = new THREE.Mesh(B.telson, M.shell);
    telson.position.set(15.8, 0.20, 0);
    tailPivot.add(telson);
    if (!res.uropodGeo) {
      res.uropodGeo = [shared(this.createTailBladeGeo(6.0, 1.22, 0.48, false)), shared(this.createTailBladeGeo(6.5, 1.38, 0.54, false))];
    }
    const uropods = [];
    [[-1, -0.26, 0], [1, 0.26, 0], [-1, -0.50, 1], [1, 0.50, 1]].forEach(([side, yaw, g]) => {
      const blade = new THREE.Mesh(res.uropodGeo[g], M.tail);
      blade.position.set(0.12, g ? -0.06 : 0.04, side * 0.34);
      blade.rotation.y = yaw;
      blade.rotation.z = -0.06;
      tailPivot.add(blade);
      uropods.push({ mesh: blade, baseYaw: yaw });
    });

    // 4. 眼柄與烏亮黑曜複眼（收攏至額角基部眼窩、縮小眼球比例）
    if (!res.eyeGeos) {
      const stalk = new THREE.CylinderGeometry(0.28, 0.38, 1.15, 10);
      stalk.rotateX(Math.PI / 2);
      const eyeSphere = new THREE.SphereGeometry(0.70, 16, 12);
      eyeSphere.scale(1.06, 0.96, 0.94);
      res.eyeGeos = {
        stalk: shared(stalk),
        eye: shared(eyeSphere),
        core: shared(new THREE.SphereGeometry(0.42, 10, 8)),
        glint: shared(new THREE.SphereGeometry(0.13, 6, 6))
      };
    }
    const eyeMat = this.getCompoundEyeMaterial();
    [-1, 1].forEach((side) => {
      const stalk = new THREE.Mesh(res.eyeGeos.stalk, M.shell);
      stalk.position.set(14.95, 2.00, side * 0.82);
      stalk.rotation.y = -side * 0.42;
      bodyGroup.add(stalk);
      const eye = new THREE.Mesh(res.eyeGeos.eye, eyeMat);
      eye.position.set(15.46, 2.12, side * 1.34);
      bodyGroup.add(eye);
      const core = new THREE.Mesh(res.eyeGeos.core, M.eyeCore);
      core.position.set(15.52, 2.12, side * 1.44);
      bodyGroup.add(core);
      const gl = new THREE.Mesh(res.eyeGeos.glint, M.glint);
      gl.position.set(15.74, 2.36, side * 1.60);
      bodyGroup.add(gl);
    });

    // 5. 兩對長觸鬚（Shader 擺動）
    const antPivot = new THREE.Group();
    bodyGroup.add(antPivot);
    const antMat = antennaMaterial();
    antMat.userData.u.uPhase.value = shrimp.id * 1.37;
    for (const g of antennaGeos()) {
      const m = new THREE.Mesh(g, antMat);
      m.frustumCulled = false; // Shader 會移動頂點，包圍球不準
      antPivot.add(m);
    }

    // 6. 3 對抓握步足（第 3 對最粗、帶刺）
    if (!res.legGeos) {
      res.legGeos = [];
      [[0.42, 0.33, 4.2, 0.31, 0.2, 5.5], [0.35, 0.28, 4.4, 0.27, 0.17, 5.7], [0.31, 0.25, 4.4, 0.24, 0.15, 5.6]].forEach(([r0, r1, lt, s0, s1, ls]) => {
        const thigh = new THREE.CylinderGeometry(r1, r0, lt, 8);
        thigh.translate(0, -lt / 2, 0);
        const shin = new THREE.CylinderGeometry(s1, s0, ls, 8);
        shin.translate(0, -ls / 2, 0);
        const claw = new THREE.ConeGeometry(s1 * 1.1, 1.5, 6);
        claw.rotateX(Math.PI);
        claw.translate(0, -0.7, 0);
        res.legGeos.push({ thigh: shared(thigh), shin: shared(shin), claw: shared(claw), lt, ls, r0 });
      });
      res.bead = shared(new THREE.SphereGeometry(1, 8, 6));
      const sp = new THREE.ConeGeometry(0.09, 0.55, 5);
      sp.translate(0, 0.27, 0);
      res.spineGeo = shared(sp);
    }
    const legs = [];
    const LEG_DEF = [ // x 位置、髖前後角、膝基準角
      [7.4, 0.35, -0.25],
      [5.2, 0.05, 0.0],
      [3.0, -0.3, 0.2]
    ];
    LEG_DEF.forEach(([lx, hipZ, kneeZ], i) => {
      const G = res.legGeos[i];
      [-1, 1].forEach((side) => {
        const pivot = new THREE.Group();
        pivot.position.set(lx, -1.05, side * 1.46);
        const coxa = new THREE.Mesh(res.bead, M.joint);
        coxa.scale.setScalar(G.r0 * 1.2);
        pivot.add(coxa);
        const hip = new THREE.Group();
        hip.rotation.set(-side * 1.0, 0, hipZ);
        hip.add(new THREE.Mesh(G.thigh, M.leg));
        if (i === 0) {
          // 第 3 對步足長節上的刺
          for (let k = 1; k <= 3; k++) {
            const sp = new THREE.Mesh(res.spineGeo, M.spine);
            sp.position.set(-0.2, -G.lt * k / 4, 0);
            sp.rotation.z = 2.2;
            hip.add(sp);
          }
        }
        const kb = new THREE.Mesh(res.bead, M.joint);
        kb.scale.setScalar(G.r0 * 0.95);
        kb.position.y = -G.lt;
        hip.add(kb);
        const knee = new THREE.Group();
        knee.position.y = -G.lt;
        knee.rotation.set(side * 0.85, 0, kneeZ);
        knee.add(new THREE.Mesh(G.shin, M.leg));
        const dactyl = new THREE.Group();
        dactyl.position.y = -G.ls;
        dactyl.rotation.z = 0.35;
        dactyl.add(new THREE.Mesh(G.claw, M.joint));
        knee.add(dactyl);
        hip.add(knee);
        pivot.add(hip);
        bodyGroup.add(pivot);
        legs.push({ pivot, knee, dactyl, baseKneeZ: kneeZ, idx: i, side });
      });
    });

    // 7. 4 把半透明濾食扇（第 1、2 對步足）
    if (!res.armGeos) {
      const mk = (r0, r1, len) => {
        const g = new THREE.CylinderGeometry(r1, r0, len, 7);
        g.translate(0, -len / 2, 0);
        return shared(g);
      };
      res.armGeos = [
        { up: mk(0.26, 0.21, 3.2), lo: mk(0.2, 0.15, 3.8), ul: 3.2, ll: 3.8, fan: 4.2 },
        { up: mk(0.29, 0.23, 3.4), lo: mk(0.22, 0.16, 4.2), ul: 3.4, ll: 4.2, fan: 4.6 }
      ];
    }
    const fans = [];
    [[11.4, -0.95, 0.84, 0.22], [9.8, -1.12, 1.24, 0.36]].forEach(([ax, ay, az, splay], pair) => {
      const A = res.armGeos[pair];
      [-1, 1].forEach((side) => {
        const shoulder = new THREE.Group();
        shoulder.position.set(ax, ay, side * az);
        shoulder.rotation.x = -side * splay;
        shoulder.add(new THREE.Mesh(A.up, M.leg));
        const eb = new THREE.Mesh(res.bead, M.joint);
        eb.scale.setScalar(0.22);
        eb.position.y = -A.ul;
        shoulder.add(eb);
        const elbow = new THREE.Group();
        elbow.position.y = -A.ul;
        elbow.add(new THREE.Mesh(A.lo, M.leg));
        const wrist = new THREE.Group();
        wrist.position.y = -A.ll;
        const fm = fanMaterial(A.fan, shrimp.id * 0.7 + pair * 1.9 + (side > 0 ? 0.6 : 0));
        const fan = new THREE.Mesh(fanGeo(), fm);
        fan.frustumCulled = false;
        fan.renderOrder = 3.2;
        wrist.add(fan);
        elbow.add(wrist);
        shoulder.add(elbow);
        bodyGroup.add(shoulder);
        const p = POSE.filter;
        fans.push({
          shoulder, elbow, wrist, u: fm.userData.u, pair, side,
          sh: p[0], el: p[1], wr: p[2],
          open: 1, stage: 'open', timer: 0.4 + Math.random() * 2.4, partner: -1
        });
      });
    });
    // 同側的兩把互為搭檔：搭檔張開時才可以收起（輪流）
    fans.forEach((f, i) => { f.partner = fans.findIndex((g, j) => j !== i && g.side === f.side); });

    // 8. 腹下 5 對羽狀泳足
    this.ensurePleopodGeos();
    const pleoMat = this.getFeatheryPleopodMaterial('tennis', this.getPalette('tennis').pleopod);
    const pleopods = [];
    for (let i = 0; i < 5; i++) {
      const [xa, xb] = SOMITES[i];
      const xm = (xa + xb) / 2;
      const row = resample(ABDOMEN, [xm])[0];
      [-1, 1].forEach((side) => {
        const pv = new THREE.Group();
        pv.position.copy(toSeg(i, xm, row[1] - row[4] + 0.9, side * 0.8));
        pv.scale.setScalar(0.95 - i * 0.06);
        const exopod = new THREE.Mesh(this.pleoExopodGeo, pleoMat);
        exopod.rotation.y = side * 0.34;
        exopod.rotation.x = side * 0.2;
        pv.add(exopod);
        const endopod = new THREE.Mesh(this.pleoEndopodGeo, pleoMat);
        endopod.position.set(-0.1, -0.05, -side * 0.06);
        endopod.rotation.z = -0.18;
        pv.add(endopod);
        segPivots[i].add(pv);
        pleopods.push({ pivot: pv, exopod, endopod, idx: i, side });
      });
    }

    // 9. 母蝦抱卵（掛在第 2、3 節下方）
    let eggMesh = null;
    if (isFemale) {
      eggMesh = new THREE.Mesh(this.getEggClutchGeometry(), this.getEggMaterial('tennis'));
      eggMesh.position.copy(toSeg(1, -4.2, -1.55, 0));
      eggMesh.scale.set(1.02, 0.88, 0.86);
      eggMesh.visible = false;
      segPivots[1].add(eggMesh);
    }

    root.userData = {
      saddleMesh,
      eggMesh,
      bodyGroup,
      contactShadow,
      abdomenPivot,
      tailPivot,
      uropods,
      antPivot,
      chelipeds: [],
      legs,
      pleopods,
      isTennis: true,
      tennisRig: { antMat, fans, segPivots }
    };
    return root;
  };

  // =========================================================
  // 每幀動畫
  // =========================================================
  const _q = { inv: null, v: null };
  const HOLD = { filter: [1.1, 3.0], sweep: [0.5, 1.2] };
  // 指數平滑係數（放在外層：每幀每隻蝦不用重新建立函式）
  const easeK = (dt, k) => 1 - Math.exp(-dt * k);

  E.animateTennisRig = function animateTennisRig(mesh, s, dt) {
    const ud = mesh.userData;
    const rig = ud.tennisRig;
    const t = state.time;
    const dash = s.behavior === 'dash';
    const isSwimming = s.behavior === 'swim' || dash || Boolean(s.isMidWaterApproach);
    const pellet = s.behavior === 'pelletGraze';
    const seek = s.behavior === 'seek';
    const perched = s.behavior === 'woodClimb' || s.behavior === 'plantClimb' || s.behavior === 'mossSwarm' || s.behavior === 'caveHangout';
    const flowOn = state.flowOn !== false;

    // 1. 觸鬚：水流方向（世界 -X）換到蝦的局部座標，游動時往後拖
    if (!_q.inv) { _q.inv = new THREE.Quaternion(); _q.v = new THREE.Vector3(); }
    _q.inv.copy(mesh.quaternion).invert();
    _q.v.set(-1, 0, 0).applyQuaternion(_q.inv).multiplyScalar(flowOn ? 3.4 : 0.7);
    _q.v.x -= dash ? 9 : (isSwimming ? 4.5 : 0);
    const au = rig.antMat.userData.u;
    au.uTime.value = t;
    au.uFlow.value.lerp(_q.v, easeK(dt, 4));
    au.uSway.value += ((isSwimming ? 1.0 : (flowOn ? 2.2 : 1.3)) - au.uSway.value) * easeK(dt, 3);
    ud.antPivot.rotation.z = (dash ? 0.3 : (isSwimming ? 0.14 : 0)) + Math.sin(s.antennaPhase) * 0.05;

    // 2. 腹部關節鏈：受驚彈射時整條往下捲，平常微微起伏
    const flex = dash ? 0.17 : (isSwimming ? Math.sin(s.legPhase * 0.5) * 0.035 : Math.sin(t * 2.0 + s.id) * 0.012);
    for (let i = 1; i < rig.segPivots.length; i++) rig.segPivots[i].rotation.z = flex * (0.6 + i * 0.15);
    ud.tailPivot.rotation.z = dash ? 0.5 : Math.sin(s.legPhase * 0.5) * 0.08;
    const spread = dash ? 1.3 : (isSwimming ? 1.12 + Math.sin(s.legPhase * 0.5) * 0.08 : 0.96);
    for (const up of ud.uropods) up.mesh.rotation.y = up.baseYaw * spread;

    // 3. 步足：行走擺動；停棲時趾節彎曲抓握
    const walkAmp = pellet ? 0.06 : (s.behavior === 'graze' ? 0.08 : (isSwimming ? 0.18 : (seek ? 0.28 : 0.3)));
    for (const l of ud.legs) {
      const cyc = s.legPhase + l.idx * 1.25 + (l.side > 0 ? 0 : Math.PI);
      l.pivot.rotation.z = Math.sin(cyc) * walkAmp;
      l.knee.rotation.z = l.baseKneeZ + Math.cos(cyc) * walkAmp * 0.6 - (isSwimming ? 0.3 : 0);
      const grip = perched ? 0.85 : (isSwimming ? 0.15 : 0.35 + Math.max(0, Math.sin(cyc)) * 0.3);
      l.dactyl.rotation.z += (grip - l.dactyl.rotation.z) * easeK(dt, 10);
    }

    // 4. 泳足：由後往前的波浪拍打
    const fanning = s.eggs > 0 && !isSwimming;
    const pf = dash ? 30 : (isSwimming ? 21 : (fanning ? 9.6 : 5.6));
    const pa = dash ? 0.76 : (isSwimming ? 0.64 : (fanning ? 0.44 : 0.18));
    for (const pl of ud.pleopods) {
      const w = t * pf + pl.idx * 0.92 + s.id * 1.3;
      pl.pivot.rotation.z = (isSwimming ? -0.26 : -0.1) + Math.sin(w) * pa;
    }

    // 5. 4 把濾食扇：各自計時，同側兩把輪流收起
    const mode = (isSwimming || seek) ? 'tuck' : ((pellet || !flowOn) ? 'sweep' : 'filter');
    const fans = rig.fans;
    for (const f of fans) {
      const partner = fans[f.partner];
      let target = 1;
      let pose = POSE[mode === 'tuck' ? 'tuck' : mode];
      if (mode === 'tuck') {
        f.stage = 'closed';
        target = 0.04;
      } else {
        f.timer -= dt;
        if (f.stage === 'closed') {
          f.stage = 'opening';
          f.timer = 0.5 + Math.random() * 0.4;
        } else if (f.stage === 'open') {
          if (f.timer <= 0 && partner.stage === 'open' && partner.open > 0.85) {
            f.stage = 'closing';
            f.timer = 0.28;
          }
        } else if (f.stage === 'closing') {
          target = 0;
          if (f.timer <= 0) { f.stage = 'feed'; f.timer = mode === 'sweep' ? 0.3 : 0.45; }
        } else if (f.stage === 'feed') {
          target = 0;
          pose = POSE.mouth;
          if (f.timer <= 0) { f.stage = 'opening'; f.timer = 0.5; }
        } else if (f.stage === 'opening') {
          if (f.timer <= 0) {
            f.stage = 'open';
            const h = HOLD[mode];
            f.timer = h[0] + Math.random() * (h[1] - h[0]);
          }
        }
      }
      // 收扇很快（啪一下收起），張開較慢
      f.open += (target - f.open) * easeK(dt, target < f.open ? 16 : 6);
      f.u.uOpen.value = f.open;
      f.u.uTime.value = t;
      const k = easeK(dt, f.stage === 'feed' ? 9 : 6);
      f.sh += (pose[0] - f.sh) * k;
      f.el += (pose[1] - f.el) * k;
      f.wr += (pose[2] - f.wr) * k;
      const bob = mode === 'filter' ? Math.sin(t * 1.3 + f.pair * 2 + f.side) * 0.04 : 0;
      f.shoulder.rotation.z = f.sh + bob;
      f.elbow.rotation.z = f.el;
      f.wrist.rotation.z = f.wr;
    }
  };

  // 給 Node 測試用的純函式
  App.TennisGeo = { buildLoft, buildFanArrays, resample, lin, signedVolume, CARAPACE, ABDOMEN, SOMITES };
})();
