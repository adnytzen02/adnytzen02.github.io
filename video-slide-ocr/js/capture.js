// 影片截圖與換頁偵測

const DIFF_W = 160;
const DIFF_H = 90;
const PIXEL_DIFF = 28; // 灰階差超過這個值，才算這個像素「有變化」

// 靈敏度對應的門檻：有變化的像素比例低於門檻就視為同一個畫面
export const SENSITIVITY = {
  high: 0.0015,
  mid: 0.006,
  low: 0.025,
};

/** 等某個事件觸發（逾時就放棄，回傳 false） */
export function once(target, type, timeout) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => { target.removeEventListener(type, onEvent); resolve(false); }, timeout);
    function onEvent() { clearTimeout(timer); resolve(true); }
    target.addEventListener(type, onEvent, { once: true });
  });
}

/**
 * 跳到指定秒數，等瀏覽器觸發 seeked（畫面已經換到那裡）。
 * 有逾時保護，避免某些影片卡住整個流程。
 */
export async function seekTo(video, t) {
  const seeked = once(video, 'seeked', 8000);
  video.currentTime = t;
  await seeked;
  // 少數瀏覽器 seeked 之後畫面資料還沒好，再等一下 loadeddata
  if (video.readyState < 2) await once(video, 'loadeddata', 3000);
}

/** 建立縮小用的畫布（160×90 灰階），用來比對畫面變化 */
export function createDiffer() {
  const canvas = document.createElement('canvas');
  canvas.width = DIFF_W;
  canvas.height = DIFF_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  return {
    /** 取得目前影片畫面的灰階小圖 */
    sample(video) {
      ctx.drawImage(video, 0, 0, DIFF_W, DIFF_H);
      const { data } = ctx.getImageData(0, 0, DIFF_W, DIFF_H);
      const gray = new Uint8Array(DIFF_W * DIFF_H);
      for (let i = 0, j = 0; j < gray.length; i += 4, j++) {
        gray[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      }
      return gray;
    },
  };
}

/**
 * 計算「明顯變化的像素」占多少比例。
 * 不用整張平均差異：投影片大多是白底，文字只占一小塊，平均值幾乎不會動。
 */
export function changeRatio(a, b) {
  if (!a || !b) return 1;
  let changed = 0;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > PIXEL_DIFF) changed++;
  }
  return changed / a.length;
}

/** 把目前畫面以原始解析度畫到畫布上 */
export function grabFrame(video, canvas = document.createElement('canvas')) {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  // 之後會反覆讀取像素（偵測對話框、逐欄辨識），第一次取得 context 時就要標明
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** 產生截圖（JPEG，寬度最多 1280），給結果列表和 Word 檔使用 */
export function makeSnapshot(frameCanvas, maxWidth = 1280) {
  const scale = Math.min(1, maxWidth / frameCanvas.width);
  const c = document.createElement('canvas');
  c.width = Math.round(frameCanvas.width * scale);
  c.height = Math.round(frameCanvas.height * scale);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(frameCanvas, 0, 0, c.width, c.height);
  return new Promise((resolve) => {
    c.toBlob((blob) => resolve({ blob, width: c.width, height: c.height }), 'image/jpeg', 0.85);
  });
}
