// 圖片資料夾：收集檔案、過濾圖片、排序、解碼成畫布

const IMAGE_EXT = /\.(jpe?g|jfif|png|webp|gif|bmp|avif|tiff?|heic|heif|svg)$/i;
const collator = new Intl.Collator('zh-Hant-TW', { numeric: true, sensitivity: 'base' });

/** 隱藏檔（.DS_Store、macOS 在隨身碟上產生的 ._IMG.jpg）不算 */
const isHidden = (path) => path.split('/').some((part) => part.startsWith('.'));

export function isImageFile(file) {
  return file.type.startsWith('image/') || IMAGE_EXT.test(file.name);
}

/**
 * 把檔案清單整理成 { images, skipped }。
 * 每個項目是 { file, path }，path 是相對於所選資料夾的路徑（有子資料夾時會帶資料夾名稱）。
 */
export function collect(items) {
  const images = [];
  let skipped = 0;
  for (const it of items) {
    if (isHidden(it.path)) continue;
    if (isImageFile(it.file)) images.push(it);
    else skipped++;
  }
  return { images, skipped };
}

/** 依路徑逐層比較：數字照大小排（2 在 10 前面），同一個資料夾的檔案排在一起 */
function comparePath(a, b) {
  const pa = a.split('/');
  const pb = b.split('/');
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    // 同一層：檔案排在子資料夾前面
    const aIsFile = i === pa.length - 1;
    const bIsFile = i === pb.length - 1;
    if (aIsFile !== bIsFile && pa[i] !== pb[i]) return aIsFile ? -1 : 1;
    const c = collator.compare(pa[i], pb[i]);
    if (c) return c;
  }
  return pa.length - pb.length;
}

export function sortItems(items, by = 'name') {
  const arr = [...items];
  if (by === 'mtime') {
    arr.sort((a, b) => a.file.lastModified - b.file.lastModified || comparePath(a.path, b.path));
  } else {
    arr.sort((a, b) => comparePath(a.path, b.path));
  }
  return arr;
}

/** 從 <input type="file" webkitdirectory> 或多選圖片取得項目，並去掉最上層的資料夾名稱 */
export function itemsFromInput(fileList) {
  const files = [...fileList];
  const rel = files.map((f) => f.webkitRelativePath || f.name);
  const top = rel[0]?.includes('/') ? rel[0].split('/')[0] : '';
  const sameTop = top && rel.every((p) => p.startsWith(`${top}/`));
  return {
    name: sameTop ? top : '',
    items: files.map((file, i) => ({ file, path: sameTop ? rel[i].slice(top.length + 1) : rel[i] })),
  };
}

/**
 * 拖放：必須在 drop 事件「當下」同步取出 entry，事件結束後 DataTransfer 就不能再讀。
 * 回傳一個非同步函式，之後再慢慢走訪資料夾。
 */
export function captureDrop(dataTransfer) {
  const entries = [...(dataTransfer.items || [])]
    .filter((i) => i.kind === 'file')
    .map((i) => i.webkitGetAsEntry?.())
    .filter(Boolean);
  const files = [...dataTransfer.files];
  const hasFolder = entries.some((e) => e.isDirectory);

  async function read() {
    if (!entries.length) return { name: '', items: files.map((file) => ({ file, path: file.name })) };
    const items = [];
    for (const entry of entries) await walk(entry, items, entries.length === 1 && entry.isDirectory ? `${entry.fullPath}/` : '/');
    const name = entries.length === 1 && entries[0].isDirectory ? entries[0].name : '';
    return { name, items };
  }
  return { hasFolder, files, read };
}

function readBatch(reader) {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

async function walk(entry, out, base) {
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    const path = entry.fullPath.startsWith(base) ? entry.fullPath.slice(base.length) : entry.fullPath.replace(/^\//, '');
    out.push({ file, path });
  } else if (entry.isDirectory) {
    const reader = entry.createReader();
    // readEntries 一次最多回傳 100 筆，要一直讀到空陣列為止
    for (let batch = await readBatch(reader); batch.length; batch = await readBatch(reader)) {
      for (const child of batch) await walk(child, out, base);
    }
  }
}

/** 解碼圖片（依 EXIF 轉正），畫到畫布上；透明背景墊白，避免被當成黑底 */
export async function drawImageFile(file, canvas, maxSide = 4096) {
  let source;
  let release = () => {};
  try {
    source = await createImageBitmap(file);
    release = () => source.close();
  } catch {
    // createImageBitmap 不支援的格式（例如 SVG、Safari 的 HEIC）改用 <img> 解碼
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      URL.revokeObjectURL(url);
      throw new Error('無法讀取這張圖片');
    }
    source = img;
    release = () => URL.revokeObjectURL(url);
  }
  const w = source.width || source.naturalWidth;
  const h = source.height || source.naturalHeight;
  if (!w || !h) { release(); throw new Error('無法讀取這張圖片'); }
  const scale = Math.min(1, maxSide / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  // 之後會反覆讀取像素（偵測對話框、逐欄辨識），第一次取得 context 時就要標明
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  release();
  return canvas;
}
