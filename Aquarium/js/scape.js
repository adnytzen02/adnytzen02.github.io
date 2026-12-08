/* =========================================================
 * 自由造景編輯器的介面：造景槽、素材分頁、分享連結、預覽朋友的造景
 * - 造景槽：選單切換、新造景（空白缸）、更名（就地輸入）、複製、還原範本、刪除（按兩次確認）
 * - 分享：目前的造景壓縮成網址代碼 #scape=…（deflate-raw + base64url），不需要伺服器
 * - 預覽：打開分享連結時先預覽，再選「存到我的造景槽」或「不用了」；預覽期間不覆蓋任何造景槽
 * 依賴 main.js 提供的 App.Editor；載入順序：main.js 之後、music.js 之前
 * ========================================================= */
(function () {
  'use strict';

  const App = window.AdaAquascapeApp;
  if (!App) return;

  const $ = (id) => document.getElementById(id);
  const slotSelect = $('scapeSlotSelect');
  const nameInput = $('slotNameInput');
  const newBtn = $('slotNewBtn');
  const renameBtn = $('slotRenameBtn');
  const dupBtn = $('slotDupBtn');
  const shareBtn = $('slotShareBtn');
  const resetBtn = $('slotResetBtn');
  const deleteBtn = $('slotDeleteBtn');
  const sharePanel = $('scapeSharePanel');
  const shareLink = $('scapeShareLink');
  const copyBtn = $('scapeCopyBtn');
  const nativeShareBtn = $('scapeNativeShareBtn');
  const shareHint = $('scapeShareHint');
  const importInput = $('scapeImportInput');
  const importBtn = $('scapeImportBtn');
  const previewBar = $('scapePreviewBar');
  const previewName = $('scapePreviewName');
  const keepBtn = $('scapeKeepBtn');
  const discardBtn = $('scapeDiscardBtn');

  // 舊版 HTML 沒有造景槽介面：只保留解碼功能，不綁定任何按鈕
  const hasUI = Boolean(slotSelect && newBtn && sharePanel && previewBar);

  const BASE_NAME = { valley: '深山溪谷', iwagumi: '青龍石山岳', blackrock: '黑岩山谷', nebula: '星河花樹', blank: '空白缸' };
  const HASH_KEY = 'scape=';
  const MAX_CODE_LEN = 150000; // 網址代碼最長字數
  const MAX_JSON_LEN = 800000; // 解壓後的資料最大位元組

  const toast = (msg, ms) => { if (typeof App.showToast === 'function') App.showToast(msg, ms); };
  const ed = () => App.Editor;

  // =========================================================
  // 分享代碼：{ v, n: 名稱, b: 地基, s: 造景資料 } → JSON → deflate-raw → base64url
  //   代碼格式：「1.xxxx」（壓縮）或「0.xxxx」（瀏覽器不支援壓縮時，直接 base64url）
  // =========================================================
  function b64urlEncode(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64urlDecode(str) {
    const s = str.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(s + '==='.slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function canCompress() {
    if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') return false;
    try {
      new CompressionStream('deflate-raw');
      return true;
    } catch (_) {
      return false;
    }
  }

  async function deflateRaw(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // 解壓時限制大小：惡意的小代碼也不能解成巨大的資料
  async function inflateRaw(bytes) {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_JSON_LEN) {
        try { await reader.cancel(); } catch (_) {}
        throw new Error('too-large');
      }
      chunks.push(value);
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  }

  async function encodeScape(name, base, snap) {
    const json = JSON.stringify({ v: 1, n: String(name || '').slice(0, 24), b: base, s: snap });
    const bytes = new TextEncoder().encode(json);
    if (canCompress()) {
      try {
        return '1.' + b64urlEncode(await deflateRaw(bytes));
      } catch (_) { /* 改用不壓縮 */ }
    }
    return '0.' + b64urlEncode(bytes);
  }

  // 從使用者貼上的文字取出代碼：完整網址、#scape=…，或只有代碼
  function extractCode(text) {
    const t = String(text || '').trim();
    if (!t) return '';
    const at = t.indexOf(HASH_KEY);
    let code = at >= 0 ? t.slice(at + HASH_KEY.length) : t;
    code = code.split(/[&\s]/)[0];
    try { code = decodeURIComponent(code); } catch (_) {}
    return code;
  }

  async function decodeScape(code) {
    if (!code || code.length > MAX_CODE_LEN || !/^[01]\.[A-Za-z0-9_-]+$/.test(code)) throw new Error('format');
    const raw = b64urlDecode(code.slice(2));
    let bytes;
    if (code[0] === '1') {
      if (!canCompress()) throw new Error('no-inflate');
      bytes = await inflateRaw(raw);
    } else {
      if (raw.length > MAX_JSON_LEN) throw new Error('too-large');
      bytes = raw;
    }
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    // 只接受預期的欄位；內容的數值範圍由 main.js／config.js 的清理函式再檢查一次
    if (!obj || typeof obj !== 'object' || !App.SCAPE_BASES.includes(obj.b) || !obj.s || typeof obj.s !== 'object') {
      throw new Error('content');
    }
    const name = typeof obj.n === 'string' && obj.n.trim() ? obj.n.trim().slice(0, 24) : '分享的造景';
    return { name, base: obj.b, snap: obj.s };
  }

  App.ScapeCodec = { encode: encodeScape, decode: decodeScape, extractCode };

  if (!hasUI) {
    App.ScapeUI = { render() {}, boot() {} };
    return;
  }

  // =========================================================
  // 造景槽選單
  // =========================================================
  function slotLabel(sl) {
    const baseName = BASE_NAME[sl.base] || '';
    return sl.name === baseName ? sl.name : `${sl.name}（${baseName}）`;
  }

  let wasPreview = false;
  function render() {
    const E = ed();
    if (!E) return;
    const slots = E.getSlots();
    const preview = E.isPreview();
    slotSelect.textContent = '';
    if (preview) {
      const op = document.createElement('option');
      op.value = '__preview__';
      op.textContent = `預覽中：${E.getPreviewName()}`;
      slotSelect.appendChild(op);
    }
    for (const sl of slots) {
      const op = document.createElement('option');
      op.value = sl.id;
      op.textContent = slotLabel(sl);
      slotSelect.appendChild(op);
    }
    slotSelect.value = preview ? '__preview__' : E.getActiveId();
    // 預覽時不能更名、複製、還原、刪除（還不是自己的造景槽）
    renameBtn.disabled = preview;
    dupBtn.disabled = preview;
    resetBtn.disabled = preview;
    deleteBtn.disabled = preview || slots.length <= 1;
    disarm(resetBtn);
    disarm(deleteBtn);

    previewBar.hidden = !preview;
    document.body.classList.toggle('scape-previewing', preview);
    // 預覽被其他操作結束（切換造景槽、範本按鈕等）：網址上的 #scape= 也一併拿掉
    if (wasPreview && !preview) clearHash();
    wasPreview = preview;
    if (preview) previewName.textContent = `「${E.getPreviewName()}」`;

    // 造景換了：分享面板開著就重新產生連結
    if (!sharePanel.hidden) refreshShareLink();
  }

  slotSelect.addEventListener('change', () => {
    const v = slotSelect.value;
    if (v === '__preview__') return;
    ed().activateSlot(v);
  });

  newBtn.addEventListener('click', () => {
    const sl = ed().newSlot('blank');
    if (sl) toast(`已開新造景「${sl.name}」：從「石材・流木」「水草」分頁放入素材`, 3400);
  });

  dupBtn.addEventListener('click', () => {
    const sl = ed().duplicateSlot(ed().getActiveId());
    if (sl) toast(`已複製成「${sl.name}」`);
  });

  // ---- 更名：選單換成輸入框，Enter 儲存、Esc 取消、離開輸入框也儲存
  let renaming = false;
  function startRename() {
    const sl = ed().getSlots().find((x) => x.id === ed().getActiveId());
    if (!sl) return;
    renaming = true;
    nameInput.value = sl.name;
    slotSelect.hidden = true;
    nameInput.hidden = false;
    renameBtn.disabled = true;
    nameInput.focus();
    nameInput.select();
  }
  function finishRename(save) {
    if (!renaming) return;
    renaming = false;
    const v = nameInput.value.trim();
    if (save && v) ed().renameSlot(ed().getActiveId(), v);
    nameInput.hidden = true;
    slotSelect.hidden = false;
    render();
    renameBtn.focus();
  }
  renameBtn.addEventListener('click', startRename);
  nameInput.addEventListener('keydown', (evt) => {
    if (evt.key === 'Enter') {
      evt.preventDefault();
      finishRename(true);
    } else if (evt.key === 'Escape') {
      evt.preventDefault();
      evt.stopPropagation();
      finishRename(false);
    }
  });
  nameInput.addEventListener('blur', () => finishRename(true));

  // ---- 還原範本、刪除造景：按第一次變成「確定？」，4 秒內再按一次才執行
  const armTimers = new Map();
  function disarm(btn) {
    clearTimeout(armTimers.get(btn));
    armTimers.delete(btn);
    if (btn.dataset.armed) {
      delete btn.dataset.armed;
      btn.querySelector('span').textContent = btn.dataset.label;
      btn.classList.remove('active');
    }
  }
  function armed(btn, confirmText) {
    if (btn.dataset.armed) {
      disarm(btn);
      return true;
    }
    btn.dataset.label = btn.querySelector('span').textContent;
    btn.dataset.armed = '1';
    btn.querySelector('span').textContent = confirmText;
    btn.classList.add('active');
    armTimers.set(btn, setTimeout(() => disarm(btn), 4000));
    return false;
  }
  resetBtn.addEventListener('click', () => {
    const sl = ed().getSlots().find((x) => x.id === ed().getActiveId());
    if (!sl) return;
    if (!armed(resetBtn, '確定還原？')) {
      toast(`再按一次「確定還原？」：「${sl.name}」會回到《${BASE_NAME[sl.base]}》範本，所有編輯都會清掉`, 3600);
      return;
    }
    ed().resetSlot(sl.id);
    toast(`「${sl.name}」已回到範本`);
  });
  resetBtn.addEventListener('blur', () => disarm(resetBtn));
  deleteBtn.addEventListener('click', () => {
    const sl = ed().getSlots().find((x) => x.id === ed().getActiveId());
    if (!sl) return;
    if (!armed(deleteBtn, '確定刪除？')) {
      toast(`再按一次「確定刪除？」：造景「${sl.name}」刪除後無法復原`, 3600);
      return;
    }
    if (ed().deleteSlot(sl.id)) toast(`已刪除造景「${sl.name}」`);
  });
  deleteBtn.addEventListener('blur', () => disarm(deleteBtn));

  // =========================================================
  // 素材分頁（構圖／石材・流木／水草）：方向鍵、Home、End 切換
  // =========================================================
  const tabs = Array.from(document.querySelectorAll('#decorPanel [role="tab"]'));
  function selectTab(tab, focus) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      const pane = $(t.getAttribute('aria-controls'));
      if (pane) pane.hidden = !on;
    }
    if (focus) tab.focus();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t, false));
    t.addEventListener('keydown', (evt) => {
      let j = -1;
      if (evt.key === 'ArrowRight') j = (i + 1) % tabs.length;
      else if (evt.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
      else if (evt.key === 'Home') j = 0;
      else if (evt.key === 'End') j = tabs.length - 1;
      if (j < 0) return;
      evt.preventDefault();
      selectTab(tabs[j], true);
    });
  });

  // =========================================================
  // 分享
  // =========================================================
  const isFileProtocol = location.protocol === 'file:';
  let shareSeq = 0;
  let currentUrl = '';

  function pageBaseUrl() {
    return location.href.split('#')[0];
  }

  async function refreshShareLink() {
    const seq = ++shareSeq;
    const cur = ed().exportCurrent();
    shareLink.value = '產生中…';
    copyBtn.disabled = true;
    try {
      const code = await encodeScape(cur.name, cur.base, cur.snap);
      if (seq !== shareSeq) return;
      currentUrl = `${pageBaseUrl()}#${HASH_KEY}${code}`;
      shareLink.value = currentUrl;
      copyBtn.disabled = false;
      const tips = [`「${cur.name}」的分享連結（${currentUrl.length.toLocaleString()} 字）。朋友打開後會先預覽，再決定要不要存。`];
      if (isFileProtocol) {
        tips.push('目前是直接開啟電腦上的檔案，這個連結只在這台電腦有效；放上 GitHub Pages 後再分享，朋友才打得開。也可以請朋友把連結貼到下方「開啟朋友的造景」。');
      }
      if (currentUrl.length > 8000) tips.push('連結比較長，部分通訊軟體可能會截斷；建議直接傳送整段文字。');
      shareHint.textContent = tips.join(' ');
    } catch (_) {
      if (seq !== shareSeq) return;
      shareLink.value = '';
      shareHint.textContent = '無法產生分享連結，請重新整理頁面後再試一次。';
    }
  }

  function setShareOpen(open) {
    sharePanel.hidden = !open;
    shareBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    shareBtn.classList.toggle('active', open);
    if (open) refreshShareLink();
  }
  shareBtn.addEventListener('click', () => setShareOpen(sharePanel.hidden));
  sharePanel.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape') {
      evt.preventDefault();
      evt.stopPropagation();
      setShareOpen(false);
      shareBtn.focus();
    }
  });

  copyBtn.addEventListener('click', async () => {
    if (!currentUrl) return;
    let ok = false;
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(currentUrl);
        ok = true;
      } catch (_) { /* 改用選取複製 */ }
    }
    if (!ok) {
      shareLink.focus();
      shareLink.select();
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    }
    toast(ok ? '已複製分享連結' : '無法自動複製，連結已選取，請按 Ctrl＋C（手機長按）複製');
  });

  // 手機的系統分享選單（只在 https 網址下提供）
  if (nativeShareBtn && typeof navigator.share === 'function' && /^https?:$/.test(location.protocol)) {
    nativeShareBtn.hidden = false;
    nativeShareBtn.addEventListener('click', async () => {
      if (!currentUrl) return;
      try {
        await navigator.share({ title: '我的水草造景', text: '打開看看我排的水草缸', url: currentUrl });
      } catch (_) { /* 使用者取消 */ }
    });
  }

  // =========================================================
  // 預覽分享的造景
  // =========================================================
  async function previewFromCode(code, source) {
    try {
      const data = await decodeScape(code);
      if (!ed().previewSnapshot(data.name, data.base, data.snap)) throw new Error('apply');
      toast(`正在預覽「${data.name}」：喜歡的話按「存到我的造景槽」`, 4200);
      return true;
    } catch (err) {
      const msg = err && err.message === 'no-inflate'
        ? '這個瀏覽器無法讀取壓縮的造景代碼，請改用最新版 Chrome、Edge、Safari 或 Brave 開啟'
        : '造景代碼無法讀取，請確認連結是否完整複製';
      if (source === 'import') shareHint.textContent = msg;
      toast(msg, 4200);
      return false;
    }
  }

  importBtn.addEventListener('click', async () => {
    const code = extractCode(importInput.value);
    if (!code) {
      shareHint.textContent = '請先貼上朋友給你的分享連結或代碼。';
      importInput.focus();
      return;
    }
    if (await previewFromCode(code, 'import')) {
      importInput.value = '';
      setShareOpen(false);
    }
  });
  importInput.addEventListener('keydown', (evt) => {
    if (evt.key === 'Enter') {
      evt.preventDefault();
      importBtn.click();
    }
  });

  // 網址上的 #scape= 在決定存或不存之後拿掉（重新整理時才不會又進入預覽）
  function clearHash() {
    if (location.hash.indexOf(HASH_KEY) < 0) return;
    try {
      history.replaceState(null, '', pageBaseUrl());
    } catch (_) {
      location.hash = '';
    }
  }

  keepBtn.addEventListener('click', () => {
    const sl = ed().endPreview(true);
    if (sl) {
      clearHash();
      toast(`已存成造景「${sl.name}」`);
    }
  });
  discardBtn.addEventListener('click', () => {
    ed().endPreview(false);
    clearHash();
    toast('已回到你原本的造景');
  });

  function readHashCode() {
    const h = location.hash || '';
    const at = h.indexOf(HASH_KEY);
    return at >= 0 ? extractCode(h.slice(at)) : '';
  }

  // 同一個分頁貼上分享連結時（只改了 #），也要能預覽
  window.addEventListener('hashchange', () => {
    const code = readHashCode();
    if (code) previewFromCode(code, 'hash');
  });

  App.ScapeUI = {
    render,
    // main.js 初始化完成後呼叫：網址帶有分享的造景就先預覽
    boot() {
      render();
      const code = readHashCode();
      if (code) previewFromCode(code, 'hash');
    }
  };
})();
