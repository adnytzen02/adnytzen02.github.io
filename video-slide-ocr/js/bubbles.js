// 對話框偵測：找出畫面裡「白底、裡面有字」的區塊（對話框、旁白框），並依漫畫閱讀順序排好
//
// 做法：
// 1. 縮到約 1200 寬，轉灰階，分成「亮」（紙白）與「暗」（墨線、文字）兩種像素
// 2. 亮像素的連通區域 = 候選區塊；框線會把框內的白和框外隔開，所以每個框內部是一個獨立區域
// 3. 候選區塊要「裡面包著好幾個獨立的暗色小塊」（文字筆畫）才算對話框；
//    插圖裡被線條圍出來的白色區域，線條會碰到區域邊界，不算被包住
// 4. 框內幾乎只有純白和墨色；衣服、臉、背景有大量中間灰階（陰影、網點），用這點排除
// 5. 依分格之間的白色留白把頁面切成分格（XY-cut），分格依由上往下、由右往左排；
//    同一格裡的框再依由上往下、由右往左排。分格之間沒有乾淨留白時，整頁直接照這個規則排

const WORK_WIDTH = 1200;
const LIGHT = 200;  // 灰階 ≥ 這個值算紙白
const DARK = 128;   // 灰階 < 這個值算墨色
const MAX_MID = 0.15; // 框內中間灰階（陰影、網點）最多占多少

/** 連通區域標記（union-find 兩遍掃描），回傳每個區域的外框與面積 */
function label(mask, w, h, eight) {
  const labels = new Int32Array(w * h);
  const parent = [0];
  const find = (x) => {
    while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
    return x;
  };
  const union = (a, b) => {
    a = find(a); b = find(b);
    if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
  };
  let next = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      const left = x > 0 ? labels[i - 1] : 0;
      const up = y > 0 ? labels[i - w] : 0;
      let l = left || up;
      if (eight && y > 0) {
        const ul = x > 0 ? labels[i - w - 1] : 0;
        const ur = x < w - 1 ? labels[i - w + 1] : 0;
        l = l || ul || ur;
        if (l) { if (ul) union(l, ul); if (ur) union(l, ur); }
      }
      if (!l) { l = next++; parent.push(l); }
      if (left) union(l, left);
      if (up) union(l, up);
      labels[i] = l;
    }
  }
  // 第二遍：壓平成連續編號並統計
  const remap = new Int32Array(next);
  let count = 0;
  for (let i = 1; i < next; i++) {
    const r = find(i);
    if (!remap[r]) remap[r] = ++count;
    remap[i] = remap[r];
  }
  const x0 = new Int32Array(count + 1).fill(w);
  const y0 = new Int32Array(count + 1).fill(h);
  const x1 = new Int32Array(count + 1).fill(-1);
  const y1 = new Int32Array(count + 1).fill(-1);
  const area = new Int32Array(count + 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!labels[i]) continue;
      const c = remap[labels[i]];
      labels[i] = c;
      area[c]++;
      if (x < x0[c]) x0[c] = x;
      if (x > x1[c]) x1[c] = x;
      if (y < y0[c]) y0[c] = y;
      if (y > y1[c]) y1[c] = y;
    }
  }
  return { labels, count, x0, y0, x1, y1, area };
}

/** 找出亮像素連通區域中，像對話框的那些（座標是工作尺寸） */
function detect(gray, w, h, log) {
  const light = new Uint8Array(w * h);
  const dark = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    light[i] = gray[i] >= LIGHT ? 1 : 0;
    dark[i] = gray[i] < DARK ? 1 : 0;
  }
  // 紙張的白：亮像素的中位數（掃描檔的紙常常不是純白）；比它暗 22 以上就算中間灰階
  const hist = new Uint32Array(256);
  let lightCount = 0;
  for (let i = 0; i < gray.length; i++) if (light[i]) { hist[gray[i]]++; lightCount++; }
  let paper = 255;
  for (let v = 255, acc = 0; v >= LIGHT; v--) { acc += hist[v]; if (acc >= lightCount / 2) { paper = v; break; } }
  const white = Math.max(LIGHT, Math.min(235, paper - 22));

  const L = label(light, w, h, false);
  const D = label(dark, w, h, true);
  const pageArea = w * h;
  // 最小的框：大約能放下一個字加上框內留白
  const minSide = Math.max(24, Math.round(w * 0.02));

  // 暗色小塊（文字筆畫）的清單
  const strokes = [];
  for (let c = 1; c <= D.count; c++) {
    if (D.area[c] < 3) continue; // 掃描雜點
    strokes.push({ x0: D.x0[c], y0: D.y0[c], x1: D.x1[c], y1: D.y1[c], area: D.area[c] });
  }

  const boxes = [];
  for (let c = 1; c <= L.count; c++) {
    const bw = L.x1[c] - L.x0[c] + 1;
    const bh = L.y1[c] - L.y0[c] + 1;
    const boxArea = bw * bh;
    if (bw < minSide || bh < minSide || L.area[c] < 300) continue;
    if (boxArea > pageArea * 0.25) continue; // 頁面留白、大片白背景
    // 除錯用：記錄每個候選被排除的原因（一般使用不會傳 log）
    const reject = (reason, extra = {}) => log?.push({ x: L.x0[c], y: L.y0[c], w: bw, h: bh, reason, ...extra });

    // 完全落在區塊內部（不碰到邊界）的暗色小塊 = 被包住的文字筆畫
    const bx0 = L.x0[c], by0 = L.y0[c], bx1 = L.x1[c], by1 = L.y1[c];
    let enclosed = 0;
    let enclosedArea = 0;
    let gx0 = Infinity, gy0 = Infinity, gx1 = -1, gy1 = -1;
    for (const s of strokes) {
      if (s.x0 > bx0 && s.y0 > by0 && s.x1 < bx1 && s.y1 < by1) {
        // 筆畫要真的被這個白色區域圍住：筆畫上下左右緊鄰的像素屬於這個區域
        const cx = (s.x0 + s.x1) >> 1;
        const above = s.y0 - 1;
        if (L.labels[above * w + cx] !== c && L.labels[(s.y1 + 1) * w + cx] !== c) continue;
        enclosed++;
        enclosedArea += s.area;
        if (s.x0 < gx0) gx0 = s.x0;
        if (s.y0 < gy0) gy0 = s.y0;
        if (s.x1 > gx1) gx1 = s.x1;
        if (s.y1 > gy1) gy1 = s.y1;
      }
    }
    if (enclosed < 3) { reject('文字筆畫太少', { enclosed }); continue; }
    const inkRatio = enclosedArea / boxArea;
    const solidity = (L.area[c] + enclosedArea) / boxArea;
    if (inkRatio < 0.01 || inkRatio > 0.5 || solidity < 0.55) {
      reject('墨色比例或填滿度不符', { inkRatio: +inkRatio.toFixed(3), solidity: +solidity.toFixed(3), enclosed });
      continue;
    }
    // 文字要占框內一定範圍，避免白衣服上的幾個小斑點
    const spread = ((gx1 - gx0 + 1) * (gy1 - gy0 + 1)) / boxArea;
    if (spread < 0.08) { reject('文字分布太集中', { spread: +spread.toFixed(3) }); continue; }
    let mid = 0;
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const v = gray[y * w + x];
        if (v >= DARK && v < white) mid++;
      }
    }
    if (mid / boxArea > MAX_MID) { reject('中間灰階太多', { mid: +(mid / boxArea).toFixed(3) }); continue; }
    log?.push({ x: bx0, y: by0, w: bw, h: bh, reason: '通過', inkRatio: +inkRatio.toFixed(3), solidity: +solidity.toFixed(3), mid: +(mid / boxArea).toFixed(3), enclosed });
    boxes.push({ x: bx0, y: by0, w: bw, h: bh, strokes: enclosed });
  }

  // 被另一個候選框大致包住的，只留外面那個
  return boxes.filter((a) => !boxes.some((b) => b !== a
    && b.w * b.h > a.w * a.h
    && a.x >= b.x - 2 && a.y >= b.y - 2 && a.x + a.w <= b.x + b.w + 2 && a.y + a.h <= b.y + b.h + 2));
}

// ---------- 分格（XY-cut） ----------

/** 找出某個方向上「整條幾乎都是白的」留白，切成好幾段 */
function splitRegion(light, w, r, horizontal) {
  const len = horizontal ? r.y1 - r.y0 : r.x1 - r.x0;
  const span = horizontal ? r.x1 - r.x0 : r.y1 - r.y0;
  const tolerance = Math.max(2, Math.floor(span * 0.01));
  const gutter = new Uint8Array(len);
  for (let k = 0; k < len; k++) {
    let dark = 0;
    for (let j = 0; j < span; j++) {
      const x = horizontal ? r.x0 + j : r.x0 + k;
      const y = horizontal ? r.y0 + k : r.y0 + j;
      if (!light[y * w + x] && ++dark > tolerance) break;
    }
    gutter[k] = dark <= tolerance ? 1 : 0;
  }
  // 留白至少 3 px；切在留白中間，忽略碰到區域邊緣的留白（那只是外圍空白）
  const pieces = [];
  let start = 0;
  while (start < len && gutter[start]) start++;
  let k = start;
  while (k < len) {
    if (!gutter[k]) { k++; continue; }
    let e = k;
    while (e < len && gutter[e]) e++;
    if (e - k >= 3 && e < len) {
      pieces.push([start, k]);
      start = e;
    }
    k = e;
  }
  let end = len;
  while (end > start && gutter[end - 1]) end--;
  pieces.push([start, end]);
  return pieces
    .filter(([a, b]) => b - a >= 12)
    .map(([a, b]) => (horizontal
      ? { x0: r.x0, x1: r.x1, y0: r.y0 + a, y1: r.y0 + b }
      : { x0: r.x0 + a, x1: r.x0 + b, y0: r.y0, y1: r.y1 }));
}

/** 遞迴切分格：先找橫向留白（由上往下），找不到再找直向留白（由右往左） */
function panels(light, w, r, depth, out) {
  if (depth < 8) {
    const rows = splitRegion(light, w, r, true);
    if (rows.length > 1) { for (const p of rows) panels(light, w, p, depth + 1, out); return; }
    const cols = splitRegion(light, w, r, false);
    if (cols.length > 1) { for (const p of cols.reverse()) panels(light, w, p, depth + 1, out); return; }
  }
  out.push(r);
}

/** 同一格裡：由上往下一列一列取，每列由右往左 */
function orderInPanel(boxes) {
  const rest = [...boxes];
  const out = [];
  while (rest.length) {
    rest.sort((a, b) => a.y - b.y);
    const top = rest[0];
    const row = rest.filter((b) => b.y < top.y + top.h * 0.5);
    row.sort((a, b) => (b.x + b.w) - (a.x + a.w));
    for (const b of row) { out.push(b); rest.splice(rest.indexOf(b), 1); }
  }
  return out;
}

/**
 * 找出畫布上的對話框，依漫畫閱讀順序回傳（座標是原圖尺寸）
 * @returns {{x:number,y:number,w:number,h:number}[]}
 */
export function findBubbles(canvas, { log } = {}) {
  const scale = Math.min(1, WORK_WIDTH / canvas.width);
  const w = Math.max(1, Math.round(canvas.width * scale));
  const h = Math.max(1, Math.round(canvas.height * scale));
  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const gray = new Uint8Array(w * h);
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) {
    gray[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  }

  const boxes = detect(gray, w, h, log);
  if (log) log.scale = scale;
  if (!boxes.length) return [];

  const light = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) light[i] = gray[i] >= LIGHT ? 1 : 0;
  const leaves = [];
  panels(light, w, { x0: 0, y0: 0, x1: w, y1: h }, 0, leaves);

  // 每個框歸到中心點所在的分格；落在留白上的歸到最近的分格
  const groups = leaves.map(() => []);
  for (const b of boxes) {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    let best = 0;
    let bestDist = Infinity;
    leaves.forEach((r, i) => {
      const dx = Math.max(r.x0 - cx, 0, cx - r.x1);
      const dy = Math.max(r.y0 - cy, 0, cy - r.y1);
      const d = dx * dx + dy * dy;
      if (d < bestDist) { bestDist = d; best = i; }
    });
    groups[best].push(b);
  }

  const ordered = groups.flatMap(orderInPanel);
  // 換回原圖座標；框內白色區域往內縮 1 px，避免裁到框線
  return ordered.map((b) => ({
    x: Math.max(0, Math.floor((b.x + 1) / scale)),
    y: Math.max(0, Math.floor((b.y + 1) / scale)),
    w: Math.max(1, Math.floor((b.w - 2) / scale)),
    h: Math.max(1, Math.floor((b.h - 2) / scale)),
  }));
}

/** 測試用：回傳分格，方便畫出來檢查 */
export function debugPanels(canvas) {
  const scale = Math.min(1, WORK_WIDTH / canvas.width);
  const w = Math.round(canvas.width * scale);
  const h = Math.round(canvas.height * scale);
  const work = document.createElement('canvas');
  work.width = w; work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const light = new Uint8Array(w * h);
  for (let i = 0, j = 0; j < light.length; i += 4, j++) {
    light[j] = ((data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8) >= LIGHT ? 1 : 0;
  }
  const out = [];
  panels(light, w, { x0: 0, y0: 0, x1: w, y1: h }, 0, out);
  return out.map((r) => ({ x: r.x0 / scale, y: r.y0 / scale, w: (r.x1 - r.x0) / scale, h: (r.y1 - r.y0) / scale }));
}
