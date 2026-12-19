// 投影片文字擷取：主流程與介面
// 兩種來源：影片（偵測換頁後辨識）、圖片資料夾（依順序逐張辨識）。結果列表、進度與匯出共用。

// 匯入路徑都帶版本號（和 index.html 相同），重新部署後瀏覽器一定會一起換成新檔案
import { SENSITIVITY, once, seekTo, createDiffer, changeRatio, grabFrame, makeSnapshot } from './capture.js?v=6';
import { getWorker, preprocess, recognize, refineLines, recognizeBoxes, currentIsVertical, isVertical, IMAGE_MAX_WIDTH } from './ocr.js?v=6';
import { linesToText, dropGhostLines, boxText, isTrustworthyBox, similarity, compactLength, SAME_PAGE } from './text.js?v=6';
import { findBubbles } from './bubbles.js?v=6';
import { formatTime, safeBaseName, toTxt, toMarkdown, toDocx, download } from './export.js?v=6';
import { collect, sortItems, itemsFromInput, captureDrop, drawImageFile, isImageFile } from './folder.js?v=6';

const SETTLE_STEP = 0.4;  // 偵測到換頁後，往後多看幾次確認轉場結束
const SETTLE_TRIES = 2;
const VIDEO_EXT = /\.(mp4|m4v|webm|mov|mkv|ogv|ogg|avi)$/i;

const $ = (id) => document.getElementById(id);
const els = {
  sourceSwitch: $('source-switch'),
  // 影片
  stage: $('stage'),
  dropzone: $('dropzone'),
  video: $('video'),
  fileInput: $('file-input'),
  pickBtn: $('pick-btn'),
  changeBtn: $('change-btn'),
  fileBar: $('file-bar'),
  fileName: $('file-name'),
  fileDuration: $('file-duration'),
  // 圖片資料夾
  imageStage: $('image-stage'),
  imageDropzone: $('image-dropzone'),
  imagePreview: $('image-preview'),
  folderInput: $('folder-input'),
  imagesInput: $('images-input'),
  pickFolderBtn: $('pick-folder-btn'),
  pickImagesBtn: $('pick-images-btn'),
  changeFolderBtn: $('change-folder-btn'),
  folderBar: $('folder-bar'),
  folderName: $('folder-name'),
  folderCount: $('folder-count'),
  orderDetails: $('order-details'),
  orderList: $('order-list'),
  // 進度
  timeline: $('timeline'),
  track: $('timeline-track'),
  scanned: $('timeline-scanned'),
  ticks: $('timeline-ticks'),
  head: $('timeline-head'),
  timelineStart: $('timeline-start'),
  timelineEnd: $('timeline-end'),
  progressText: $('progress-text'),
  // 設定
  form: $('settings'),
  interval: $('interval'),
  order: $('order'),
  langs: $('langs'),
  bubbles: $('bubbles'),
  verticalHint: $('vertical-hint'),
  withImages: $('with-images'),
  startBtn: $('start-btn'),
  startHelp: $('start-help'),
  status: $('status'),
  // 結果
  resultsTitle: $('results-title'),
  resultsCount: $('results-count'),
  resultsEmpty: $('results-empty'),
  list: $('seg-list'),
  copyBtn: $('copy-btn'),
  txtBtn: $('txt-btn'),
  mdBtn: $('md-btn'),
  docxBtn: $('docx-btn'),
  toast: $('toast'),
  toastText: $('toast-text'),
  toastAction: $('toast-action'),
};

const state = {
  mode: 'video',                                  // 'video' | 'images'
  video: { file: null, url: null, duration: 0 },
  images: { name: '', items: [], skipped: 0, previewUrl: null },
  // 影片段落：{ kind: 'video', time, raw, ... }；圖片段落：{ kind: 'image', path, ... }
  segments: [],
  nextId: 1,
  running: false,
  scanning: false,
  stopRequested: false,
  lastDeleted: null,
  resultMeta: null,  // 目前結果屬於哪個來源（換來源後結果仍保留，可以匯出）
};

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const isLong = () => state.video.duration >= 3600;
const fmt = (t) => formatTime(t, isLong());
const fmtSeg = (t) => formatTime(t, state.resultMeta?.long ?? isLong());
const resultsMatchVideo = () => state.resultMeta?.kind === 'video' && state.resultMeta.source === state.video.file;
const unit = () => (state.resultMeta?.kind === 'images' ? '張' : '頁');
const hasSource = () => (state.mode === 'video' ? state.video.duration > 0 : state.images.items.length > 0);

// ---------- 狀態訊息 ----------
function setStatus(text, tone) {
  els.status.textContent = text;
  if (tone) els.status.dataset.tone = tone;
  else delete els.status.dataset.tone;
}

let toastTimer = 0;
function showToast(text, actionLabel, onAction, duration = 3000) {
  clearTimeout(toastTimer);
  els.toastText.textContent = text;
  els.toast.hidden = false;
  if (actionLabel) {
    els.toastAction.textContent = actionLabel;
    els.toastAction.hidden = false;
    els.toastAction.onclick = () => { hideToast(); onAction(); };
  } else {
    els.toastAction.hidden = true;
    els.toastAction.onclick = null;
  }
  const schedule = () => {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      // 鍵盤焦點或滑鼠在提示上時先不要收起來
      if (els.toast.matches(':hover, :focus-within')) schedule();
      else hideToast();
    }, duration);
  };
  schedule();
}
function hideToast() {
  clearTimeout(toastTimer);
  els.toast.hidden = true;
}

// ---------- 來源切換 ----------
function applyMode(mode) {
  state.mode = mode;
  document.body.dataset.mode = mode;
  for (const r of els.sourceSwitch.querySelectorAll('input')) r.checked = r.value === mode;
  refreshTimeline();
  updateStartButton();
  updateStartHelp();
}

els.sourceSwitch.addEventListener('change', (e) => {
  if (state.running) return;
  applyMode(e.target.value);
  setStatus('');
});

function updateStartButton() {
  if (!state.running) els.startBtn.disabled = !hasSource();
}

// ---------- 進度條（影片用時間、圖片用張數） ----------
function setProgressPct(pct, valueText) {
  const p = Math.max(0, Math.min(100, pct));
  els.scanned.style.width = `${p}%`;
  els.head.style.left = `${p}%`;
  els.track.setAttribute('aria-valuenow', String(Math.round(p)));
  els.track.setAttribute('aria-valuetext', valueText);
}

function setVideoProgress(t) {
  const d = state.video.duration;
  setProgressPct(d ? (t / d) * 100 : 0, `已檢查到 ${fmt(t)}，共 ${fmt(d)}`);
}

function setImageProgress(done) {
  const n = state.images.items.length;
  setProgressPct(n ? (done / n) * 100 : 0, `已辨識 ${done} 張，共 ${n} 張`);
}

/** 依目前來源更新進度條的顯示與兩端標籤 */
function refreshTimeline() {
  if (state.mode === 'video') {
    els.timeline.hidden = !state.video.duration;
    els.timeline.setAttribute('aria-label', '影片檢查進度');
    els.timelineStart.textContent = '0:00';
    els.timelineEnd.textContent = fmt(state.video.duration);
    setVideoProgress(resultsMatchVideo() && !state.running ? state.video.duration : 0);
  } else {
    const n = state.images.items.length;
    els.timeline.hidden = !n;
    els.timelineStart.textContent = '第 1 張';
    els.timelineEnd.textContent = `第 ${n} 張`;
    const done = state.resultMeta?.kind === 'images' && state.resultMeta.source === state.images && !state.running ? n : 0;
    setImageProgress(done);
  }
  els.track.setAttribute('aria-label', state.mode === 'video' ? '影片檢查進度' : '圖片辨識進度');
  if (!state.running) els.progressText.textContent = '';
  renderTicks();
}

function renderTicks(newId) {
  if (state.mode !== 'video' || !resultsMatchVideo() || !state.video.duration) { els.ticks.replaceChildren(); return; }
  els.ticks.replaceChildren(...state.segments.map((s, i) => {
    // 用 span：時間軸是進度條（progressbar），裡面不能放按鈕；鍵盤使用者用結果列表裡的時間按鈕
    const b = document.createElement('span');
    b.className = 'tick' + (s.id === newId && !reduceMotion.matches ? ' tick--new' : '');
    // 夾在兩端留 8px，第一頁（0:00）的標記才不會被切掉
    b.style.left = `clamp(8px, ${(s.time / state.video.duration) * 100}%, calc(100% - 8px))`;
    b.title = `第 ${i + 1} 頁，${fmtSeg(s.time)}`;
    b.setAttribute('aria-hidden', 'true');
    b.addEventListener('click', () => focusRow(s.id));
    return b;
  }));
}

// ---------- 載入影片 ----------
function resetVideo() {
  const v = state.video;
  if (v.url) URL.revokeObjectURL(v.url);
  v.url = null; // 先清掉，下面移除 src 時才不會被當成錯誤
  v.file = null;
  v.duration = 0;
  els.video.removeAttribute('src');
  els.video.load();
  els.video.hidden = true;
  els.dropzone.hidden = false;
  els.stage.dataset.state = 'empty';
  els.fileBar.hidden = true;
  refreshTimeline();
  updateStartButton();
  updateStartHelp();
  syncTimeButtons();
}

function loadVideo(file) {
  if (!file || state.running) return;
  if (!file.type.startsWith('video/') && !VIDEO_EXT.test(file.name)) {
    setStatus(`「${file.name}」不是影片檔。請選擇 MP4、WebM 等影片。`, 'error');
    return;
  }
  const v = state.video;
  if (v.url) URL.revokeObjectURL(v.url);
  v.file = file;
  v.url = URL.createObjectURL(file); // 影片只在本機，不會上傳
  v.duration = 0;

  els.dropzone.hidden = true;
  els.video.hidden = false;
  els.video.controls = true;
  els.stage.dataset.state = 'loaded';
  updateStartButton();
  setStatus('正在讀取影片…');
  els.video.src = v.url;
}

/** MediaRecorder 錄的 WebM 常常沒有長度資訊，跳到最後讓瀏覽器算出來 */
async function ensureDuration(video) {
  if (Number.isFinite(video.duration)) return video.duration;
  const changed = once(video, 'durationchange', 8000);
  video.currentTime = 1e101;
  await changed;
  await seekTo(video, 0);
  return Number.isFinite(video.duration) ? video.duration : 0;
}

els.video.addEventListener('loadedmetadata', async () => {
  const v = els.video;
  if (!v.videoWidth) {
    setStatus('讀得到這個檔案，但瀏覽器無法顯示它的畫面。請先轉成 MP4（H.264）再試一次。', 'error');
    resetVideo();
    return;
  }
  const duration = await ensureDuration(v);
  if (!duration) {
    setStatus('無法取得影片長度。請先轉成 MP4（H.264）再試一次。', 'error');
    resetVideo();
    return;
  }
  state.video.duration = duration;
  els.fileName.textContent = state.video.file.name;
  els.fileDuration.textContent = `長度 ${fmt(duration)}，${v.videoWidth}×${v.videoHeight}`;
  els.fileBar.hidden = false;
  refreshTimeline();
  syncTimeButtons();
  updateStartButton();
  updateStartHelp();
  setStatus(state.segments.length
    ? '影片已載入。下面是之前的結果，仍然可以匯出；按「開始擷取」會換成這支影片的結果。'
    : '影片已載入，確認設定後按「開始擷取」。');
});

els.video.addEventListener('error', () => {
  if (!state.video.url) return;
  setStatus('瀏覽器無法播放這個影片格式。請先轉成 MP4（H.264）再試一次。', 'error');
  resetVideo();
});

els.pickBtn.addEventListener('click', () => els.fileInput.click());
els.changeBtn.addEventListener('click', () => els.fileInput.click());
els.fileInput.addEventListener('change', () => {
  loadVideo(els.fileInput.files[0]);
  els.fileInput.value = ''; // 讓同一個檔案可以再選一次
});

// ---------- 載入圖片資料夾 ----------
function setPreview(file) {
  if (state.images.previewUrl) URL.revokeObjectURL(state.images.previewUrl);
  state.images.previewUrl = file ? URL.createObjectURL(file) : null;
  els.imagePreview.hidden = !file;
  els.imageDropzone.hidden = !!file;
  els.imageStage.dataset.state = file ? 'loaded' : 'empty';
  if (file) els.imagePreview.src = state.images.previewUrl;
  else els.imagePreview.removeAttribute('src');
}

function renderOrderList() {
  const frag = document.createDocumentFragment();
  for (const it of state.images.items) {
    const li = document.createElement('li');
    li.textContent = it.path;
    frag.append(li);
  }
  els.orderList.replaceChildren(frag);
  els.orderDetails.querySelector('summary').textContent = `查看辨識順序（${state.images.items.length} 張）`;
}

function loadImages({ name, items }) {
  if (state.running) return;
  const { images, skipped } = collect(items);
  if (!images.length) {
    setStatus(items.length
      ? `選到的 ${items.length} 個檔案裡沒有圖片。請選擇放了 JPG、PNG 等圖片的資料夾。`
      : '這個資料夾是空的。', 'error');
    return;
  }
  const img = state.images;
  img.name = name || '已選擇的圖片';
  img.items = sortItems(images, els.order.value);
  img.skipped = skipped;

  els.folderName.textContent = img.name;
  els.folderCount.textContent = `${img.items.length} 張圖片`;
  els.folderBar.hidden = false;
  els.orderDetails.hidden = false;
  renderOrderList();
  setPreview(img.items[0].file);
  els.imagePreview.alt = `第一張圖片：${img.items[0].path}`;
  refreshTimeline();
  updateStartButton();
  updateStartHelp();

  const first = img.items[0].path;
  const last = img.items.at(-1).path;
  const skipNote = skipped ? `已略過 ${skipped} 個不是圖片的檔案。` : '';
  setStatus(`已載入 ${img.items.length} 張圖片，從「${first}」到「${last}」。${skipNote}確認順序後按「開始擷取」。`);
}

els.order.addEventListener('change', () => {
  const img = state.images;
  if (!img.items.length) return;
  img.items = sortItems(img.items, els.order.value);
  renderOrderList();
  setPreview(img.items[0].file);
  els.imagePreview.alt = `第一張圖片：${img.items[0].path}`;
});

els.pickFolderBtn.addEventListener('click', () => els.folderInput.click());
els.changeFolderBtn.addEventListener('click', () => els.folderInput.click());
els.pickImagesBtn.addEventListener('click', () => els.imagesInput.click());
for (const input of [els.folderInput, els.imagesInput]) {
  input.addEventListener('change', () => {
    if (input.files.length) loadImages(itemsFromInput(input.files));
    input.value = '';
  });
}

// ---------- 拖放 ----------
// 影片舞台：拖進影片就載入；拖進資料夾或圖片就自動切到圖片模式
// 頁面其他地方擋掉，避免瀏覽器直接開啟檔案
function setupDrop(stage, onDrop) {
  let depth = 0;
  const restore = () => {
    if (stage.dataset.prev) stage.dataset.state = stage.dataset.prev;
    delete stage.dataset.prev;
  };
  stage.addEventListener('dragenter', (e) => {
    e.preventDefault();
    if (state.running) return;
    depth++;
    stage.dataset.prev ??= stage.dataset.state;
    stage.dataset.state = 'drag';
  });
  stage.addEventListener('dragover', (e) => e.preventDefault());
  stage.addEventListener('dragleave', () => {
    if (--depth > 0) return;
    restore();
  });
  stage.addEventListener('drop', (e) => {
    e.preventDefault();
    depth = 0;
    restore();
    if (state.running) return;
    onDrop(captureDrop(e.dataTransfer)); // 一定要在事件當下取出 entry
  });
}

async function dropImages(drop) {
  setStatus('正在讀取資料夾…');
  try {
    loadImages(await drop.read());
  } catch (err) {
    console.error(err);
    setStatus('讀取資料夾失敗。請改用「選擇資料夾」按鈕。', 'error');
  }
}

setupDrop(els.stage, (drop) => {
  const onlyImages = drop.files.length > 0 && drop.files.every(isImageFile);
  if (drop.hasFolder || onlyImages) {
    applyMode('images');
    dropImages(drop);
  } else {
    loadVideo(drop.files[0]);
  }
});
setupDrop(els.imageStage, (drop) => dropImages(drop));
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

// ---------- 結果列表 ----------
function autoResize(ta) {
  ta.style.height = 'auto';
  ta.style.height = `${ta.scrollHeight + 2}px`;
}

function createRow(seg) {
  const li = document.createElement('li');
  li.className = 'seg';
  li.id = `seg-${seg.id}`;
  const source = seg.kind === 'image'
    ? '<span class="seg__file"></span>'
    : '<button type="button" class="seg__time"></button>';
  li.innerHTML = `
    <figure class="seg__shot"><img decoding="async" loading="lazy" alt=""></figure>
    <div class="seg__body">
      <div class="seg__head">
        <h3 class="seg__title"></h3>
        ${source}
        <button type="button" class="btn btn--quiet btn--small seg__del">刪除</button>
      </div>
      <label class="visually-hidden" for="seg-text-${seg.id}"></label>
      <textarea class="seg__text" id="seg-text-${seg.id}" rows="3" spellcheck="false"></textarea>
    </div>`;
  const ta = li.querySelector('textarea');
  ta.value = seg.text;
  if (seg.boxes) ta.placeholder = '沒有找到可以辨識的對話框';
  else if (seg.kind === 'image') ta.placeholder = '這張圖片沒有辨識到文字';
  ta.addEventListener('input', () => {
    seg.text = ta.value;
    seg.edited = true;
    autoResize(ta);
  });
  if (seg.kind === 'image') {
    li.querySelector('.seg__file').textContent = seg.path;
  } else {
    const timeBtn = li.querySelector('.seg__time');
    timeBtn.addEventListener('click', () => {
      if (state.running || !resultsMatchVideo()) return;
      applyMode('video');
      els.video.currentTime = seg.time;
      els.stage.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center' });
    });
    timeBtn.disabled = state.running || !resultsMatchVideo();
  }
  li.querySelector('.seg__del').addEventListener('click', () => deleteSegment(seg.id));
  setRowImage(li, seg);
  return li;
}

/** 時間按鈕只有在結果屬於目前影片、而且沒在處理時才能用 */
function syncTimeButtons() {
  const off = state.running || !resultsMatchVideo();
  for (const b of els.list.querySelectorAll('.seg__time')) {
    b.disabled = off;
    if (!state.running && !resultsMatchVideo()) b.title = '這是之前那支影片的時間';
    else b.removeAttribute('title');
  }
}

function setRowImage(li, seg) {
  const img = li.querySelector('img');
  img.src = seg.image.url;
  img.width = seg.image.width;
  img.height = seg.image.height;
  renderMarks(li, seg);
}

/** 對話框模式：在縮圖上畫出每個框與閱讀順序（純裝飾，文字已經在旁邊的文字框裡） */
function renderMarks(li, seg) {
  const fig = li.querySelector('.seg__shot');
  fig.querySelectorAll('.box-mark').forEach((m) => m.remove());
  (seg.boxes || []).forEach((b, i) => {
    const m = document.createElement('div');
    m.className = 'box-mark';
    m.setAttribute('aria-hidden', 'true');
    m.style.cssText = `left:${b.x * 100}%;top:${b.y * 100}%;width:${b.w * 100}%;height:${b.h * 100}%`;
    const n = document.createElement('span');
    n.textContent = String(i + 1);
    m.append(n);
    fig.append(m);
  });
}

/** 依目前順序更新「第 N 頁／張」與各種無障礙標籤 */
function renumber() {
  state.segments.forEach((seg, i) => {
    const li = $(`seg-${seg.id}`);
    if (!li) return;
    const n = i + 1;
    const u = seg.kind === 'image' ? '張' : '頁';
    li.querySelector('.seg__title').textContent = `第 ${n} ${u}`;
    li.querySelector('.seg__del').setAttribute('aria-label', `刪除第 ${n} ${u}`);
    li.querySelector('label').textContent = `第 ${n} ${u}的文字`;
    const marks = seg.boxes?.length ? `，標出 ${seg.boxes.length} 個對話框` : '';
    if (seg.kind === 'image') {
      li.querySelector('img').alt = `第 ${n} 張圖片：${seg.path}${marks}`;
    } else {
      const time = fmtSeg(seg.time);
      const timeBtn = li.querySelector('.seg__time');
      timeBtn.textContent = time;
      timeBtn.setAttribute('aria-label', `播放位置跳到 ${time}（第 ${n} 頁）`);
      li.querySelector('img').alt = `第 ${n} 頁截圖，影片 ${time}${marks}`;
    }
  });
  const n = state.segments.length;
  els.resultsCount.textContent = n ? `${n} ${unit()}` : '';
  els.resultsEmpty.hidden = n > 0;
  for (const b of [els.copyBtn, els.txtBtn, els.mdBtn, els.docxBtn]) b.disabled = n === 0;
  updateStartHelp();
}

function focusRow(id) {
  const li = $(`seg-${id}`);
  if (!li) return;
  li.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
  li.querySelector('textarea').focus({ preventScroll: true });
}

function deleteSegment(id) {
  const idx = state.segments.findIndex((s) => s.id === id);
  if (idx < 0) return;
  const [seg] = state.segments.splice(idx, 1);
  const li = $(`seg-${id}`);
  const neighbor = li.nextElementSibling || li.previousElementSibling;
  li.remove();
  if (state.lastDeleted) URL.revokeObjectURL(state.lastDeleted.seg.image.url);
  state.lastDeleted = { seg, idx, li };
  renumber();
  renderTicks();
  (neighbor ? neighbor.querySelector('.seg__del') : els.resultsTitle).focus();
  showToast(`已刪除第 ${idx + 1} ${unit()}`, '復原', undoDelete, 10000);
}

function undoDelete() {
  const d = state.lastDeleted;
  if (!d) return;
  state.lastDeleted = null;
  const idx = Math.min(d.idx, state.segments.length);
  state.segments.splice(idx, 0, d.seg);
  els.list.insertBefore(d.li, els.list.children[idx] || null);
  renumber();
  renderTicks();
  autoResize(d.li.querySelector('textarea'));
  d.li.querySelector('textarea').focus();
  showToast(`已復原第 ${idx + 1} ${unit()}`);
}

function clearResults() {
  for (const s of state.segments) URL.revokeObjectURL(s.image.url);
  if (state.lastDeleted) URL.revokeObjectURL(state.lastDeleted.seg.image.url);
  state.segments = [];
  state.lastDeleted = null;
  els.list.replaceChildren();
  hideToast();
  renumber();
  renderTicks();
}

async function snapshot(frame) {
  const shot = await makeSnapshot(frame);
  return { ...shot, url: URL.createObjectURL(shot.blob) };
}

function appendSegment(seg) {
  state.segments.push(seg);
  const li = createRow(seg);
  els.list.append(li);
  renumber();
  autoResize(li.querySelector('textarea'));
  renderTicks(seg.id);
}

/** 影片的辨識結果：和上一頁很像就合併（保留較完整的版本），否則新增一頁 */
async function addOrMerge(time, text, frame, boxes = null) {
  const last = state.segments.at(-1);
  if (last && similarity(last.raw, text) >= SAME_PAGE) {
    if (compactLength(text) <= compactLength(last.raw)) return;
    // 項目逐條出現：新的比較長，用新的取代舊的（時間保留這頁第一次出現的時間）
    last.raw = text;
    last.boxes = boxes;
    URL.revokeObjectURL(last.image.url);
    last.image = await snapshot(frame);
    const li = $(`seg-${last.id}`);
    if (li) {
      setRowImage(li, last);
      if (!last.edited) {
        last.text = text;
        const ta = li.querySelector('textarea');
        ta.value = text;
        autoResize(ta);
      }
      li.classList.remove('seg--updated');
      void li.offsetWidth; // 重新觸發提示動畫
      li.classList.add('seg--updated');
    }
    return;
  }
  appendSegment({ id: state.nextId++, kind: 'video', time, raw: text, text, boxes, edited: false, image: await snapshot(frame) });
}

// ---------- 主流程 ----------
function updateStartHelp() {
  if (state.running) {
    els.startHelp.textContent = '處理期間請不要關閉這個分頁。';
  } else if (!hasSource()) {
    els.startHelp.textContent = state.mode === 'video' ? '先選一支影片。' : '先選一個圖片資料夾。';
  } else if (state.segments.length) {
    els.startHelp.textContent = '重新擷取會取代目前的結果。';
  } else {
    els.startHelp.textContent = '';
  }
  els.startHelp.hidden = !els.startHelp.textContent;
}

function onBeforeUnload(e) {
  e.preventDefault();
  e.returnValue = '';
}

function setRunning(on) {
  state.running = on;
  state.stopRequested = false;
  els.startBtn.disabled = false;
  els.startBtn.textContent = on ? '停止' : '開始擷取';
  els.startBtn.classList.toggle('btn--primary', !on);
  els.startBtn.classList.toggle('btn--stop', on);
  for (const el of els.form.querySelectorAll('select, input[type="radio"], #bubbles')) el.disabled = on;
  for (const el of els.sourceSwitch.querySelectorAll('input')) el.disabled = on;
  for (const b of [els.changeBtn, els.changeFolderBtn, els.pickFolderBtn, els.pickImagesBtn]) b.disabled = on;
  els.video.controls = !on;
  syncTimeButtons();
  if (on) {
    els.timeline.dataset.running = '';
    window.addEventListener('beforeunload', onBeforeUnload);
  } else {
    delete els.timeline.dataset.running;
    window.removeEventListener('beforeunload', onBeforeUnload);
  }
  updateStartHelp();
}

const OCR_STAGES = {
  'loading tesseract core': '載入辨識程式',
  'loading language traineddata': '載入語言模型',
  'initializing api': '初始化',
};
function onOcrProgress(m) {
  const label = OCR_STAGES[m.status];
  if (label && !state.scanning) {
    els.progressText.textContent = `${label} ${Math.round((m.progress || 0) * 100)}%`;
  }
}

async function loadOcr() {
  setStatus('正在載入辨識程式和模型。第一次使用約需下載 9 MB，之後瀏覽器會記住。');
  try {
    await getWorker(els.langs.value, onOcrProgress);
  } catch (err) {
    throw new Error(`辨識模型載入失敗（${err?.message || err}）。請確認網路連線後重新整理頁面`);
  }
}

/** 辨識 → 去掉幽靈行 → 低信心的行再辨識一次 → 整理文字 */
async function ocrText(canvas) {
  const vertical = currentIsVertical();
  const raw = await recognize(canvas);
  const lines = vertical ? raw : dropGhostLines(raw); // 幽靈行過濾只適用橫排
  return linesToText(await refineLines(canvas, lines), vertical);
}

/**
 * 依設定辨識一張畫面：整頁辨識，或只辨識對話框。
 * 對話框模式回傳的 boxes 是相對於畫面的比例座標（0～1），給縮圖畫標記用
 */
async function ocrFrame(frame, ocrCanvas, options) {
  if (!els.bubbles.checked) return { text: await ocrText(preprocess(frame, ocrCanvas, options)), boxes: null };
  const vertical = currentIsVertical();
  const kept = [];
  for (const r of await recognizeBoxes(frame, findBubbles(frame))) {
    const text = boxText(r.text, vertical);
    if (isTrustworthyBox(text, r.conf, vertical)) kept.push({ text, box: r.box });
  }
  return {
    // 直排每個框接成一行；橫排的框本身可能有多行，框和框之間空一行
    text: kept.map((k) => k.text).join(vertical ? '\n' : '\n\n'),
    boxes: kept.map(({ box }) => ({
      x: box.x / frame.width, y: box.y / frame.height, w: box.w / frame.width, h: box.h / frame.height,
    })),
  };
}

/** 這次用的辨識方式與語言，寫進完成訊息和匯出檔，一看就知道跑的是哪一種 */
function modeLabel() {
  const mode = els.bubbles.checked ? '只辨識對話框' : '整頁辨識';
  return `${mode}，${els.langs.selectedOptions[0].textContent}`;
}

/** 選了直排、卻沒勾「只辨識對話框」時提醒（漫畫整頁直排會漏很多字） */
function updateVerticalHint() {
  els.verticalHint.hidden = !(isVertical(els.langs.value) && !els.bubbles.checked);
}
els.langs.addEventListener('change', updateVerticalHint);

// 勾選「只辨識對話框」時，橫排中文自動換成對應的直排（漫畫多半是直排）
const VERTICAL_OF = { 'chi_tra+eng': 'chi_tra_vert', chi_tra: 'chi_tra_vert', 'chi_sim+eng': 'chi_sim_vert' };
els.bubbles.addEventListener('change', () => {
  updateVerticalHint();
  const v = els.bubbles.checked && VERTICAL_OF[els.langs.value];
  if (!v) return;
  els.langs.value = v;
  updateVerticalHint();
  showToast(`辨識語言已改成「${els.langs.selectedOptions[0].textContent}」；對話框是橫排的話可以再改回來`, null, null, 6000);
});

async function runVideo() {
  const interval = Number(els.interval.value);
  const threshold = SENSITIVITY[els.form.elements.sensitivity.value] ?? SENSITIVITY.mid;
  const video = els.video;
  const duration = state.video.duration;

  clearResults();
  state.resultMeta = videoMeta();
  setRunning(true);
  refreshTimeline();
  video.pause();

  try {
    await loadOcr();
    state.scanning = true;
    setStatus('正在檢查影片…');
    const differ = createDiffer();
    const frame = document.createElement('canvas');
    const ocrCanvas = document.createElement('canvas');
    const end = Math.max(0, duration - 0.05);
    const times = [];
    for (let i = 0; i * interval <= end; i++) times.push(i * interval);

    let ref = null; // 上一次「真正辨識過」的畫面
    let ocrCount = 0;
    const report = (t) => {
      els.progressText.textContent = `已檢查 ${fmt(t)}／${fmt(duration)}，找到 ${state.segments.length} 頁`;
    };
    for (const t of times) {
      if (state.stopRequested) break;
      await seekTo(video, t);
      let gray = differ.sample(video);
      setVideoProgress(t);
      report(t);

      if (ref && changeRatio(ref, gray) < threshold) continue;

      // 有變化：往後多看一點，避免截到轉場動畫的中間
      for (let k = 1; k <= SETTLE_TRIES; k++) {
        const t2 = t + SETTLE_STEP * k;
        if (t2 > end) break;
        await seekTo(video, t2);
        const g2 = differ.sample(video);
        const moving = changeRatio(gray, g2) >= threshold;
        gray = g2;
        if (!moving) break;
      }
      // 穩定後其實跟上一頁一樣（例如只是閃一下）就跳過
      if (ref && changeRatio(ref, gray) < threshold) continue;
      ref = gray;

      grabFrame(video, frame);
      const { text, boxes } = await ocrFrame(frame, ocrCanvas);
      ocrCount++;
      if (text) await addOrMerge(t, text, frame, boxes);
      report(t);
    }

    const n = state.segments.length;
    if (state.stopRequested) {
      setStatus(`已停止。目前找到 ${n} 頁，仍然可以修改和匯出。`);
    } else {
      setVideoProgress(duration);
      els.progressText.textContent = `檢查完畢：看了 ${times.length} 個畫面，辨識其中 ${ocrCount} 個，整理成 ${n} 頁`;
      setStatus(n
        ? `完成，找到 ${n} 頁投影片（${modeLabel()}）。可以直接修改下面的文字，再匯出。`
        : '完成，但沒有辨識到文字。可以把靈敏度調高或縮短截圖間隔再試一次。');
    }
  } catch (err) {
    console.error(err);
    setStatus(`${err?.message || err}。`, 'error');
  } finally {
    state.scanning = false;
    setRunning(false);
  }
}

/** 圖片資料夾：依排好的順序逐張辨識，每張一段，不合併 */
async function runImages() {
  const items = state.images.items;
  const total = items.length;

  clearResults();
  state.resultMeta = imagesMeta();
  setRunning(true);
  refreshTimeline();

  const failed = [];
  let withText = 0;
  let boxCount = 0;
  try {
    await loadOcr();
    state.scanning = true;
    setStatus('正在依序辨識圖片…');
    const frame = document.createElement('canvas');
    const ocrCanvas = document.createElement('canvas');

    for (let i = 0; i < total; i++) {
      if (state.stopRequested) break;
      const { file, path } = items[i];
      els.progressText.textContent = `第 ${i + 1}／${total} 張：${path}`;
      setPreview(file);
      els.imagePreview.alt = `正在辨識第 ${i + 1} 張：${path}`;

      try {
        await drawImageFile(file, frame);
      } catch {
        failed.push(path);
        setImageProgress(i + 1);
        continue;
      }
      const { text, boxes } = await ocrFrame(frame, ocrCanvas, { maxWidth: IMAGE_MAX_WIDTH });
      if (text) withText++;
      boxCount += boxes?.length || 0;
      appendSegment({ id: state.nextId++, kind: 'image', path, raw: text, text, boxes, edited: false, image: await snapshot(frame) });
      setImageProgress(i + 1);
    }

    const n = state.segments.length;
    const empty = n - withText;
    // 匯出檔開頭的來源說明以實際辨識結果為準
    const orderLabel = els.order.value === 'mtime' ? '修改時間' : '檔名';
    state.resultMeta.sourceLines = [
      `來源資料夾：${state.images.name}`,
      `依${orderLabel}排序，辨識 ${n} 張圖片${failed.length ? `（無法讀取：${failed.join('、')}）` : ''}`,
      `辨識方式：${modeLabel()}${els.bubbles.checked ? `，共 ${boxCount} 個對話框` : ''}`,
    ];
    const notes = [];
    if (empty) notes.push(`其中 ${empty} 張${els.bubbles.checked ? '沒有找到對話框' : '沒有辨識到文字'}`);
    if (failed.length) {
      const names = failed.slice(0, 3).join('、') + (failed.length > 3 ? ` 等 ${failed.length} 張` : '');
      notes.push(`${names} 無法讀取（瀏覽器不支援這種圖片格式），已略過`);
    }
    const noteText = notes.length ? `${notes.join('；')}。` : '';
    if (state.stopRequested) {
      setStatus(`已停止。辨識了 ${n} 張，仍然可以修改和匯出。${noteText}`);
    } else {
      els.progressText.textContent = `辨識完畢：共 ${total} 張圖片`;
      const boxNote = els.bubbles.checked ? `，共 ${boxCount} 個對話框` : '';
      setStatus(`完成，辨識了 ${n} 張圖片（${modeLabel()}）${boxNote}。${noteText}可以直接修改下面的文字，再匯出。`);
    }
  } catch (err) {
    console.error(err);
    setStatus(`${err?.message || err}。`, 'error');
  } finally {
    state.scanning = false;
    setRunning(false);
  }
}

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (state.running) {
    state.stopRequested = true;
    els.startBtn.disabled = true;
    els.startBtn.textContent = '正在停止…';
    return;
  }
  if (!hasSource()) return;
  if (state.mode === 'video') runVideo();
  else runImages();
});

// ---------- 匯出 ----------
function videoMeta() {
  const file = state.video.file;
  const base = safeBaseName(file?.name || '影片');
  return {
    kind: 'video', source: file, long: isLong(), base,
    title: `${base} 投影片文字`, suffix: '投影片文字',
    sourceLines: [`來源影片：${file?.name || ''}`, `辨識方式：${modeLabel()}`],
  };
}

function imagesMeta() {
  const img = state.images;
  const base = safeBaseName(img.name || '圖片');
  return {
    kind: 'images', source: img, long: false, base,
    title: `${img.name || '圖片'} 圖片文字`, suffix: '圖片文字',
    sourceLines: [`來源資料夾：${img.name}`, `共 ${img.items.length} 張圖片，依${els.order.value === 'mtime' ? '修改時間' : '檔名'}排序`],
  };
}

const exportMeta = () => state.resultMeta || videoMeta();

els.txtBtn.addEventListener('click', () => {
  const meta = exportMeta();
  download(toTxt(state.segments, meta), `${meta.base}_${meta.suffix}.txt`, { bom: true });
});

els.mdBtn.addEventListener('click', () => {
  const meta = exportMeta();
  download(toMarkdown(state.segments, meta), `${meta.base}_${meta.suffix}.md`, { type: 'text/markdown;charset=utf-8' });
});

els.docxBtn.addEventListener('click', async () => {
  const meta = exportMeta();
  els.docxBtn.disabled = true;
  try {
    const blob = await toDocx(state.segments, meta, els.withImages.checked);
    download(blob, `${meta.base}_${meta.suffix}.docx`);
  } catch (err) {
    console.error(err);
    showToast('Word 檔產生失敗，請改用 TXT 或 Markdown 匯出。');
  } finally {
    els.docxBtn.disabled = state.segments.length === 0;
  }
});

els.copyBtn.addEventListener('click', async () => {
  const text = toTxt(state.segments, exportMeta());
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // 舊瀏覽器或沒有剪貼簿權限：用隱藏文字框複製
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'visually-hidden';
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    els.copyBtn.focus();
  }
  showToast('已複製全部文字');
});

// 視窗寬度改變時，重新調整文字框高度
let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => els.list.querySelectorAll('textarea').forEach(autoResize), 150);
});

els.resultsTitle.tabIndex = -1;
updateVerticalHint();
renumber();
resetVideo();
applyMode(document.querySelector('input[name="source"]:checked')?.value || 'video');
