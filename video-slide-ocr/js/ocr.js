// 文字辨識：包裝 Tesseract.js，所有檔案都從本站載入（不依賴外部 CDN）

import Tesseract from '../vendor/tesseract/tesseract.esm.min.js';

// 以這支檔案的位置推算網站根目錄，部署在 username.github.io/倉庫名稱/ 也能找到檔案
const ROOT = new URL('../', import.meta.url);
const PATHS = {
  // 自己的 worker 進入點：先過濾無害警告，再載入 Tesseract 的 worker
  workerPath: new URL('js/tesseract-worker.js?v=6', ROOT).href,
  workerBlobURL: false,
  corePath: new URL('vendor/tesseract-core/', ROOT).href,
  langPath: new URL('tessdata', ROOT).href,
};

// 實測：720p 以上的投影片放大反而會認錯大標題，所以只放大低解析度的畫面
const TARGET_WIDTH = 1280; // 小於這個寬度的畫面會放大
const MAX_UPSCALE = 2.5;
const MAX_WIDTH = 1920;    // 2K、4K 影片縮小到 1920 寬，字的大小比較適合辨識，也比較快
// 圖片（手機拍的文件、截圖）字通常比投影片小，允許比較大的寬度
export const IMAGE_MAX_WIDTH = 3000;
const CONTRAST = 1.25;

// 低信心的行（常見於粗體大標題）重新裁出來，用單行模式在幾種字高各辨識一次，取信心最高的
const RETRY_BELOW = 70;
const RETRY_HEIGHTS = [24, 40, 64];
// 版面分析模式：橫排沿用引擎預設的「單一區塊」；直排模型在這個模式下完全讀不出來，
// 實測要用「自動」才能讀整頁（例如漫畫）裡的直排文字
const PSM_PAGE = Tesseract.PSM.SINGLE_BLOCK;
const PSM_AUTO = Tesseract.PSM.AUTO;
const PSM_LINE = Tesseract.PSM.SINGLE_LINE;
const PSM_VERT_BLOCK = Tesseract.PSM.SINGLE_BLOCK_VERT_TEXT;

// 對話框：先量出字有多大，縮放到約 24 px 再辨識（實測字約 20～30 px 時最準；
// 15 px 的小字要放大、50 px 的大字反而要縮小）。信心不夠高時再試稍大、稍小各一次，取最好的
const BOX_TARGET_CHAR = 24;
const BOX_SCALE_STEPS = [1, 1.3, 0.75];
const BOX_GOOD_ENOUGH = 85;

/** 語言代碼含 _vert（chi_tra_vert、chi_sim_vert）就是直排 */
export const isVertical = (langs) => langs.includes('_vert');

let worker = null;
let pagePsm = PSM_PAGE;
let workerLangs = '';
let progressHandler = () => {};

/** 取得（必要時建立）辨識 worker；語言改變時重新建立 */
export async function getWorker(langs, onProgress) {
  progressHandler = onProgress || (() => {});
  if (worker && workerLangs === langs) return worker;
  if (worker) await worker.terminate();
  worker = null;
  const w = await Tesseract.createWorker(langs.split('+'), 1, {
    ...PATHS,
    logger: (m) => progressHandler(m),
    errorHandler: (e) => console.warn('[ocr]', e),
  });
  pagePsm = isVertical(langs) ? PSM_AUTO : PSM_PAGE;
  await w.setParameters({ tessedit_pageseg_mode: pagePsm });
  worker = w;
  workerLangs = langs;
  return worker;
}

/**
 * 前處理：太小的放大、轉灰階、加一點對比。
 * 整體偏暗（深色底投影片）時反白，Tesseract 對「白底黑字」最準。
 */
export function preprocess(frame, out = document.createElement('canvas'), { maxWidth = MAX_WIDTH } = {}) {
  let scale = 1;
  if (frame.width < TARGET_WIDTH) scale = Math.min(MAX_UPSCALE, TARGET_WIDTH / frame.width);
  else if (frame.width > maxWidth) scale = maxWidth / frame.width;

  out.width = Math.round(frame.width * scale);
  out.height = Math.round(frame.height * scale);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(frame, 0, 0, out.width, out.height);

  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    d[i] = y;
    sum += y;
  }
  const invert = sum / (d.length / 4) < 100;
  for (let i = 0; i < d.length; i += 4) {
    let v = (d[i] - 128) * CONTRAST + 128;
    if (invert) v = 255 - v;
    v = v < 0 ? 0 : v > 255 ? 255 : v;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/** 把一行文字裁出來，四周留白，縮放到指定字高 */
function cropLine(canvas, bbox, targetHeight) {
  const h = bbox.y1 - bbox.y0;
  const w = bbox.x1 - bbox.x0;
  if (h < 4 || w < 4) return null;
  const pad = Math.round(h * 0.35);
  const scale = targetHeight / h;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round((w + pad * 2) * scale));
  c.height = Math.max(1, Math.round((h + pad * 2) * scale));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; // 前處理後一定是淺底深字，超出邊界的部分補白
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, bbox.x0 - pad, bbox.y0 - pad, w + pad * 2, h + pad * 2, 0, 0, c.width, c.height);
  return c;
}

/**
 * 第二次機會：信心偏低的行，裁出來用單行模式在不同字高重新辨識，保留信心最高的結果。
 * 只處理少數低信心的行，大部分畫面不會多花時間。
 */
export async function refineLines(canvas, lines) {
  // 直排：單行重試是為橫排設計的，實測對直排幾乎沒有幫助，跳過
  if (isVertical(workerLangs)) return lines;
  const weak = lines.filter((l) => l.conf < RETRY_BELOW && l.text.trim());
  if (!weak.length) return lines;
  await worker.setParameters({ tessedit_pageseg_mode: PSM_LINE });
  try {
    for (const line of weak) {
      for (const height of RETRY_HEIGHTS) {
        const crop = cropLine(canvas, line.bbox, height);
        if (!crop) continue;
        const { data } = await worker.recognize(crop, {}, { text: true });
        const text = (data.text || '').trim();
        if (text && data.confidence > line.conf + 5) {
          line.text = text;
          line.conf = data.confidence;
        }
      }
    }
  } finally {
    await worker.setParameters({ tessedit_pageseg_mode: pagePsm });
  }
  return lines;
}

const OUTLINED_RATIO = 0.4; // 被墨色包住的白 ÷ 墨色；描邊字約 0.9，一般文字約 0.1

/**
 * 描邊字（白色字身、外面一圈粗黑邊）Tesseract 會看成空心字而大量認錯。
 * 從框的邊緣往內算「穿過幾次顏色交界」（0-1 BFS）：背景 0、黑邊 1、字身 2、字裡的空洞 4…
 * 是描邊字的話，把深度 2、6…的白色畫成黑色，其他畫成白色，就還原成一般的實心字（空洞會保留）。
 * @returns {{ canvas, rect, outlined: boolean }} 辨識要用的來源畫布與範圍
 */
function boxSource(frame, b) {
  const W = b.w;
  const H = b.h;
  const { data } = frame.getContext('2d', { willReadFrequently: true }).getImageData(b.x, b.y, W, H);
  const n = W * H;
  const dark = new Uint8Array(n);
  let ink = 0;
  for (let i = 0; i < n; i++) {
    dark[i] = ((data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8) < 128 ? 1 : 0;
    ink += dark[i];
  }
  if (!ink) return { canvas: frame, rect: b, outlined: false };

  const depth = new Int32Array(n).fill(0x7fffffff);
  const dq = new Int32Array(n * 2 + 2);
  let head = n + 1;
  let tail = head;
  const seed = (i) => {
    const d = dark[i];
    if (d < depth[i]) { depth[i] = d; if (d) dq[tail++] = i; else dq[--head] = i; }
  };
  for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
  while (head < tail) {
    const i = dq[head++];
    const x = i % W;
    const neighbors = [x + 1 < W ? i + 1 : -1, x > 0 ? i - 1 : -1, i + W < n ? i + W : -1, i - W >= 0 ? i - W : -1];
    for (const j of neighbors) {
      if (j < 0) continue;
      const cost = dark[i] === dark[j] ? 0 : 1;
      const nd = depth[i] + cost;
      if (nd < depth[j]) { depth[j] = nd; if (cost) dq[tail++] = j; else dq[--head] = j; }
    }
  }
  let enclosedWhite = 0;
  for (let i = 0; i < n; i++) if (!dark[i] && depth[i] >= 2) enclosedWhite++;
  if (enclosedWhite / ink < OUTLINED_RATIO) return { canvas: frame, rect: b, outlined: false };

  const glyphs = document.createElement('canvas');
  glyphs.width = W;
  glyphs.height = H;
  const gctx = glyphs.getContext('2d', { willReadFrequently: true });
  const img = gctx.createImageData(W, H);
  for (let i = 0; i < n; i++) {
    const v = !dark[i] && depth[i] % 4 === 2 ? 0 : 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  gctx.putImageData(img, 0, 0);
  return { canvas: glyphs, rect: { x: 0, y: 0, w: W, h: H }, outlined: true };
}

/** 讀出畫布上某個範圍的灰階 */
function grayOf(canvas, r) {
  const { data } = canvas.getContext('2d', { willReadFrequently: true }).getImageData(r.x, r.y, r.w, r.h);
  const g = new Uint8Array(r.w * r.h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  return g;
}

/**
 * 把框切成一欄一欄（直排）或一行一行（橫排）：墨色投影到和文字行垂直的方向，連續有墨的一段就是一欄。
 * 每欄再把上下（左右）多餘的留白裁掉。比正常欄窄很多的（標音小字、雜點）略過。
 * 直排依由右往左、橫排依由上往下排好。
 */
function splitLines(canvas, r, vertical) {
  const g = grayOf(canvas, r);
  const len = vertical ? r.w : r.h;
  const ink = new Uint32Array(len);
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) if (g[y * r.w + x] < 128) ink[vertical ? x : y]++;
  }
  let runs = [];
  let start = -1;
  for (let k = 0; k <= len; k++) {
    const on = k < len && ink[k] > 0;
    if (on && start < 0) start = k;
    if (!on && start >= 0) { if (k - start >= 3) runs.push([start, k]); start = -1; }
  }
  if (!runs.length) return { lines: [], size: 0 };
  const widths = runs.map(([a, b]) => b - a).sort((a, b) => a - b);
  const size = widths[Math.floor(widths.length / 2)];
  runs = runs.filter(([a, b]) => b - a >= size * 0.45);
  if (vertical) runs.reverse();
  const lines = runs.map(([a, b]) => {
    // 這一欄在另一個方向上有墨的範圍
    let lo = Infinity;
    let hi = -1;
    for (let k = a; k < b; k++) {
      for (let m = 0; m < (vertical ? r.h : r.w); m++) {
        const v = vertical ? g[m * r.w + k] : g[k * r.w + m];
        if (v < 128) { if (m < lo) lo = m; if (m > hi) hi = m; }
      }
    }
    return vertical
      ? { x: r.x + a, y: r.y + lo, w: b - a, h: hi - lo + 1 }
      : { x: r.x + lo, y: r.y + a, w: hi - lo + 1, h: b - a };
  });
  return { lines, size };
}

/** 裁出一欄，四周補白（至少半個字寬，Tesseract 在文字周圍有留白時比較準），再縮放 */
function cropColumn(source, b, scale) {
  const pad = Math.max(8, Math.round(Math.min(b.w, b.h) * 0.5));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round((b.w + pad * 2) * scale));
  c.height = Math.max(1, Math.round((b.h + pad * 2) * scale));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, b.x, b.y, b.w, b.h, pad * scale, pad * scale, b.w * scale, b.h * scale);
  return c;
}

/**
 * 逐欄辨識一個框：讓 Tesseract 自己在框裡切欄時，最右邊或最左邊的欄常常整欄漏掉，
 * 而且漏掉時信心分數反而比較高，所以由我們先切好欄，每欄單獨辨識再接起來。
 * 每欄縮放到字約 24 px（實測 20～30 px 最準），信心不夠高再試稍大、稍小。
 */
async function recognizeByLines(canvas, rect, vertical) {
  const { lines, size } = splitLines(canvas, rect, vertical);
  if (!lines.length) return { text: '', conf: 0 };
  const base = Math.min(3, Math.max(0.35, BOX_TARGET_CHAR / size));
  const texts = [];
  let weighted = 0;
  let total = 0;
  for (const line of lines) {
    let best = null;
    for (const k of BOX_SCALE_STEPS) {
      const { data } = await worker.recognize(cropColumn(canvas, line, base * k), {}, { text: true });
      const text = (data.text || '').replace(/\s+/g, vertical ? '' : ' ').trim();
      if (!best || data.confidence > best.conf) best = { text, conf: data.confidence };
      if (best.conf >= BOX_GOOD_ENOUGH) break;
    }
    if (!best.text) continue;
    texts.push(best.text);
    weighted += best.conf * best.text.length;
    total += best.text.length;
  }
  return { text: texts.join('\n'), conf: total ? weighted / total : 0 };
}

/**
 * 一個框一個框辨識（框內再逐欄）：直排語言用「單一直排區塊」模式，橫排用「單行」
 * @returns {Promise<{box, text: string, conf: number, outlined: boolean}[]>}
 */
export async function recognizeBoxes(frame, boxes) {
  if (!worker) throw new Error('辨識程式尚未載入');
  if (!boxes.length) return [];
  const vertical = isVertical(workerLangs);
  await worker.setParameters({ tessedit_pageseg_mode: vertical ? PSM_VERT_BLOCK : PSM_LINE });
  try {
    const results = [];
    for (const box of boxes) {
      const src = boxSource(frame, box);
      let best = await recognizeByLines(src.canvas, src.rect, vertical);
      // 描邊字還原後效果不好時，用原圖再試一次
      if (src.outlined && best.conf < 60) {
        const alt = await recognizeByLines(frame, box, vertical);
        if (alt.conf > best.conf) best = alt;
      }
      results.push({ box, outlined: src.outlined, ...best });
    }
    return results;
  } finally {
    await worker.setParameters({ tessedit_pageseg_mode: pagePsm });
  }
}

/** 目前載入的語言是不是直排 */
export const currentIsVertical = () => isVertical(workerLangs);

/** 辨識一張畫布，回傳每一行的文字、信心分數與位置 */
export async function recognize(canvas) {
  if (!worker) throw new Error('辨識程式尚未載入');
  const { data } = await worker.recognize(canvas, {}, { text: false, blocks: true });
  const lines = [];
  for (const block of data.blocks || []) {
    for (const para of block.paragraphs) {
      for (const line of para.lines) lines.push({ text: line.text, conf: line.confidence, bbox: line.bbox });
    }
  }
  return lines;
}
