// 文字辨識：包裝 Tesseract.js，所有檔案都從本站載入（不依賴外部 CDN）

import Tesseract from '../vendor/tesseract/tesseract.esm.min.js';

// 以這支檔案的位置推算網站根目錄，部署在 username.github.io/倉庫名稱/ 也能找到檔案
const ROOT = new URL('../', import.meta.url);
const PATHS = {
  // 自己的 worker 進入點：先過濾無害警告，再載入 Tesseract 的 worker
  workerPath: new URL('js/tesseract-worker.js', ROOT).href,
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

// 對話框：先用 1.5 倍辨識，信心不夠高再試其他倍率，取最好的（實測不同框的最佳倍率不一樣）
const BOX_SCALES = [1.5, 2, 1];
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

/** 裁出一個對話框，四周補白（Tesseract 在文字周圍有留白時比較準），再縮放 */
function cropBox(frame, b, scale) {
  const pad = Math.round(Math.min(b.w, b.h) * 0.12);
  const c = document.createElement('canvas');
  c.width = Math.round((b.w + pad * 2) * scale);
  c.height = Math.round((b.h + pad * 2) * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(frame, b.x, b.y, b.w, b.h, pad * scale, pad * scale, b.w * scale, b.h * scale);
  return c;
}

/**
 * 一個框一個框辨識：直排語言用「單一直排區塊」模式，橫排用「單一區塊」
 * @returns {Promise<{box, text: string, conf: number}[]>}
 */
export async function recognizeBoxes(frame, boxes) {
  if (!worker) throw new Error('辨識程式尚未載入');
  if (!boxes.length) return [];
  await worker.setParameters({ tessedit_pageseg_mode: isVertical(workerLangs) ? PSM_VERT_BLOCK : PSM_PAGE });
  try {
    const results = [];
    for (const box of boxes) {
      let best = null;
      for (const scale of BOX_SCALES) {
        const { data } = await worker.recognize(cropBox(frame, box, scale), {}, { text: true });
        if (!best || data.confidence > best.conf) best = { box, text: data.text || '', conf: data.confidence };
        if (best.conf >= BOX_GOOD_ENOUGH) break;
      }
      results.push(best);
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
