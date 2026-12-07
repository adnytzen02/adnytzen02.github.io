(() => {
  const App = (window.AdaAquascapeApp = window.AdaAquascapeApp || {});

  // =========================================================
  // YouTube 背景音樂播放清單
  //   - 貼上 YouTube 影片／Shorts／youtu.be／播放清單網址即可加入
  //   - 清單、播放模式與音量存於 localStorage
  //   - 使用 YouTube IFrame Player API（首次播放時才載入）
  // =========================================================
  const STORE_KEY = `${App.STORAGE_KEY || 'ada_lush_aquascape_v3_0'}_music`;
  const MAX_ITEMS = 60;
  const MODES = ['loopAll', 'loopOne', 'shuffle'];
  const MODE_LABEL = { loopAll: '清單循環', loopOne: '單曲循環', shuffle: '隨機播放' };

  const $ = (id) => document.getElementById(id);
  const panel = $('musicPanel');
  const urlInput = $('musicUrlInput');
  const addBtn = $('musicAddBtn');
  const listEl = $('musicList');
  const emptyEl = $('musicEmpty');
  const nowTitleEl = $('musicNowTitle');
  const prevBtn = $('musicPrevBtn');
  const playBtn = $('musicPlayBtn');
  const nextBtn = $('musicNextBtn');
  const modeBtn = $('musicModeBtn');
  const volInput = $('musicVolume');
  const closeBtn = $('musicCloseBtn');
  const miniPlayer = $('musicMiniPlayer');
  const miniStopBtn = $('musicMiniStopBtn');
  const orbBtn = $('musicBtn');
  const tvBtn = $('musicTvBtn');
  const tvIdle = $('tvIdle');
  const tvBackBtn = $('tvBackBtn');
  const playAllBtn = $('musicPlayAllBtn');
  const filterInput = $('musicFilter');
  const countEl = $('musicCount');
  const exportBtn = $('musicExportBtn');
  const importBtn = $('musicImportBtn');
  const importFile = $('musicImportFile');
  const TV_MODES = ['off', 'on'];
  const TV_LABEL = { off: '切到電視牆', on: '回到水族箱' };

  if (!panel || !orbBtn) return;

  // 雙擊 index.html（file://）開啟時，YouTube 不允許嵌入播放（沒有來源網址）。
  // 這時改為在 YouTube 新分頁播放清單，水族箱頁面本身仍維持免伺服器執行。
  const IS_FILE = location.protocol === 'file:';
  if (IS_FILE) {
    const note = document.createElement('div');
    note.className = 'music-file-note';
    note.textContent = '目前是直接雙擊 index.html 開啟，YouTube 不允許在這種頁面裡播放，按播放會改在 YouTube 新分頁開啟。'
      + '放到 GitHub Pages 等網站上開啟時，就能在水族箱頁面裡直接播放。';
    // 放在「加入歌曲」卡片裡、網址欄下方
    const addRow = panel.querySelector('.music-add-row');
    if (addRow && addRow.parentNode) addRow.parentNode.insertBefore(note, addRow.nextSibling);
    else panel.insertBefore(note, panel.children[1] || null);
    volInput.disabled = true;
    volInput.title = '新分頁播放時請在 YouTube 調整音量';
  }

  const store = {
    items: [],
    mode: 'loopAll',
    volume: 60,
    index: -1,
    tv: 'off',     // 目前畫面：off = 水族箱、on = 電視牆
    scheme: null   // 音樂盒的淺／深色：null = 跟隨系統，'light' / 'dark' = 使用者按按鈕選的
  };

  let player = null;
  let playerReady = false;
  let apiLoading = false;
  let pendingPlay = null;
  let isPlaying = false;
  let isOpen = false;
  let stoppedByUser = false;

  function toast(msg, ms) {
    if (typeof App.showToast === 'function') App.showToast(msg, ms);
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (_) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (Array.isArray(p.items)) {
        store.items = p.items
          .filter((it) => it && (typeof it.videoId === 'string' || typeof it.listId === 'string'))
          .slice(0, MAX_ITEMS);
      }
      if (MODES.includes(p.mode)) store.mode = p.mode;
      if (typeof p.volume === 'number') store.volume = Math.max(0, Math.min(100, p.volume));
      if (typeof p.index === 'number') store.index = Math.min(p.index, store.items.length - 1);
      // 舊版存的是 left / right（電視與水族箱並排），一律視為電視牆畫面
      if (p.tv === 'left' || p.tv === 'right') store.tv = 'on';
      else if (TV_MODES.includes(p.tv)) store.tv = p.tv;
      if (p.scheme === 'light' || p.scheme === 'dark') store.scheme = p.scheme;
    } catch (_) {}
  }

  // 解析各種 YouTube 網址格式，回傳 { videoId, listId }
  function parseYouTubeUrl(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return { videoId: raw, listId: null };

    let url;
    try {
      url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch (_) {
      return null;
    }
    const host = url.hostname.replace(/^www\.|^m\./, '');
    const idOk = (s) => (s && /^[A-Za-z0-9_-]{11}$/.test(s) ? s : null);
    let videoId = null;
    const listId = url.searchParams.get('list');

    if (host === 'youtu.be') {
      videoId = idOk(url.pathname.split('/')[1]);
    } else if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts[0] === 'watch') videoId = idOk(url.searchParams.get('v'));
      else if (['shorts', 'embed', 'live', 'v'].includes(parts[0])) videoId = idOk(parts[1]);
    } else {
      return null;
    }

    if (!videoId && !listId) return null;
    // 自動合輯（RD 開頭）無法以清單方式嵌入，僅保留單曲
    const cleanList = listId && !/^RD/.test(listId) ? listId : null;
    if (!videoId && !cleanList) return null;
    return { videoId, listId: videoId ? null : cleanList };
  }

  function fetchTitle(item) {
    const target = item.videoId
      ? `https://www.youtube.com/watch?v=${item.videoId}`
      : `https://www.youtube.com/playlist?list=${item.listId}`;
    fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(target)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.title) {
          item.title = data.title;
          item.author = data.author_name || '';
          save();
          render();
        }
      })
      .catch(() => {});
  }

  function itemLabel(item) {
    if (item.title) return item.title;
    return item.listId ? `播放清單 ${item.listId.slice(0, 10)}…` : `YouTube ${item.videoId}`;
  }

  function setPillLabel(btn, text) {
    if (!btn) return;
    const lbl = btn.querySelector('.btn-label');
    if (lbl) lbl.textContent = text;
    else btn.textContent = text;
  }

  // ---------- 畫面 ----------
  function render() {
    listEl.textContent = '';
    emptyEl.style.display = store.items.length ? 'none' : 'block';

    store.items.forEach((item, i) => {
      const li = document.createElement('li');
      li.className = 'music-item' + (i === store.index ? ' current' : '');

      // 拖曳把手：按住拖曳調整順序；鍵盤用上下方向鍵移動
      const grip = document.createElement('button');
      grip.type = 'button';
      grip.className = 'music-item-grip';
      grip.title = '拖曳調整順序（也可用 ↑↓ 鍵）';
      grip.setAttribute('aria-label', `調整「${itemLabel(item)}」的順序，目前第 ${i + 1} 首，按上下方向鍵移動`);
      grip.innerHTML = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="6" cy="4" r="1.2"/><circle cx="10" cy="4" r="1.2"/><circle cx="6" cy="8" r="1.2"/><circle cx="10" cy="8" r="1.2"/><circle cx="6" cy="12" r="1.2"/><circle cx="10" cy="12" r="1.2"/></svg>';
      grip.addEventListener('pointerdown', (evt) => startDrag(evt, i, li, grip));
      grip.addEventListener('keydown', (evt) => onGripKey(evt, i));

      const playIt = document.createElement('button');
      playIt.type = 'button';
      playIt.className = 'music-item-main';
      playIt.title = '播放這首';
      const idx = document.createElement('span');
      idx.className = 'music-item-idx';
      idx.textContent = i === store.index && isPlaying ? '♪' : String(i + 1);
      const name = document.createElement('span');
      name.className = 'music-item-name';
      name.textContent = itemLabel(item);
      playIt.append(idx, name);
      if (item.listId) {
        const tag = document.createElement('span');
        tag.className = 'music-item-tag';
        tag.textContent = '清單';
        playIt.append(tag);
      }
      playIt.addEventListener('click', () => playIndex(i));

      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'music-item-act';
      up.title = '上移';
      up.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 12.5v-9M4.5 7 8 3.5 11.5 7"/></svg>';
      up.disabled = i === 0;
      up.addEventListener('click', () => moveItem(i, -1));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'music-item-act danger';
      del.title = '從清單移除';
      del.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';
      del.addEventListener('click', () => removeItem(i));

      li.append(grip, playIt, up, del);
      listEl.append(li);
    });

    const cur = store.items[store.index];
    nowTitleEl.textContent = cur ? itemLabel(cur) : '尚未播放';
    playBtn.setAttribute('data-playing', isPlaying ? '1' : '0');
    if (!playBtn.querySelector('svg')) {
      playBtn.textContent = isPlaying ? '❚❚' : '▶';
    }
    playBtn.title = isPlaying ? '暫停' : '播放';
    playBtn.setAttribute('aria-label', isPlaying ? '暫停' : '播放');
    setPillLabel(modeBtn, MODE_LABEL[store.mode]);
    const hasItems = store.items.length > 0;
    prevBtn.disabled = !hasItems;
    playBtn.disabled = !hasItems;
    nextBtn.disabled = !hasItems;
    if (playAllBtn) playAllBtn.disabled = !hasItems;
    if (exportBtn) exportBtn.disabled = !hasItems;
    if (countEl) countEl.textContent = hasItems ? `${store.items.length} 首` : '';
    applyFilter();
    orbBtn.classList.toggle('playing', isPlaying);
    syncTvScreen();
  }

  // 「在清單裡找歌」：只隱藏不符合的項目，不改動清單本身
  function applyFilter() {
    if (!filterInput) return;
    const q = filterInput.value.trim().toLowerCase();
    const lis = listEl.children;
    for (let i = 0; i < lis.length; i++) {
      const item = store.items[i];
      lis[i].hidden = !!q && !(item && itemLabel(item).toLowerCase().includes(q));
      const grip = lis[i].querySelector('.music-item-grip');
      if (grip) {
        grip.disabled = !!q;
        grip.title = q ? '搜尋時無法調整順序，請先清空搜尋' : '拖曳調整順序（也可用 ↑↓ 鍵）';
      }
    }
  }

  // ---------- 電視牆 ----------
  function syncTvScreen() {
    if (tvBtn) {
      setPillLabel(tvBtn, TV_LABEL[store.tv]);
      tvBtn.classList.toggle('active', store.tv !== 'off');
    }
    if (!tvIdle) return;
    if (IS_FILE) {
      tvIdle.textContent = '本機雙擊開啟時，YouTube 不允許在電視牆裡播放（會改開新分頁）。放到 GitHub Pages 等網站上就能在這台電視播放。';
      tvIdle.classList.remove('hidden');
    } else {
      const cur = store.items[store.index];
      tvIdle.textContent = cur ? `電視牆待機中・按播放開始「${itemLabel(cur)}」` : '電視牆待機中・先在播放清單加入 YouTube 網址';
      tvIdle.classList.toggle('hidden', isPlaying || (player && playerReady && store.index >= 0 && !stoppedByUser));
    }
  }

  const tankViewport = $('tankViewport');
  const tunnelFx = $('tunnelFx');
  const REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tvBusyUntil = 0; // 轉場進行中忽略再次切換

  // 播放器已建立、有選中的歌、且不是使用者按了停止 → 這首歌還「在場」（播放或暫停中）
  function hasSession() {
    return !!player && store.index >= 0 && !stoppedByUser;
  }

  // 套用目前畫面：水族箱與電視牆是兩個獨立畫面，不會同時出現
  function applyTv() {
    const on = store.tv === 'on';
    document.body.classList.toggle('tv-on', on);
    // 給 main.js 看：電視牆畫面時暫停 3D 繪製與水族箱快捷鍵
    App.tvScreenOn = on;
    // 水族箱與音樂盒共用同一個 YouTube 播放器（同一個聲源）。
    // 回到水族箱時，只要還有歌在播放或暫停中，就保留播放器（CSS 會把它移到畫面外隱藏，
    // 不用 display:none，避免之後在水族箱按播放時無法繼續）
    if (on || isPlaying || hasSession()) miniPlayer.classList.add('visible');
    else miniPlayer.classList.remove('visible');
    // 水族箱畫面看不到影片：讓鍵盤與螢幕閱讀器也跳過它（inert 不影響播放）
    miniPlayer.inert = !on;
    if (on) miniPlayer.removeAttribute('aria-hidden');
    else miniPlayer.setAttribute('aria-hidden', 'true');
    // 回到水族箱時清掉窄螢幕捲動時加上的位移
    if (!on) {
      miniPlayer.style.transform = '';
      panel.scrollTop = 0;
    }
    syncTvScreen();
  }

  // ---------- 放大隧道轉場 ----------
  //   進入電視牆：水族箱放大、模糊、淡出（衝進隧道），光環由中心湧出；中途換版面，電視與水族箱由小放大浮現
  //   返回水族箱：完全相反——電視縮小淡出、光環收回中心，水族箱由放大狀態縮回原尺寸
  function tunnelTransition(entering, swap) {
    const rings = tunnelFx && tunnelFx.firstElementChild;
    if (REDUCED_MOTION || !tunnelFx || !rings || !tankViewport || typeof tunnelFx.animate !== 'function') {
      swap();
      return;
    }
    const T_OUT = 520;
    const T_IN = 640;
    const ZOOM_IN = 'cubic-bezier(0.55, 0, 0.85, 0.35)';
    const EASE_OUT = 'cubic-bezier(0.16, 0.8, 0.24, 1)';
    const baseOf = (el) => (el.style.transform && el.style.transform !== 'none' ? el.style.transform + ' ' : '');
    const big = { transform: 'scale(2.4)', filter: 'blur(10px)', opacity: 0 };
    const small = { transform: 'scale(0.55)', filter: 'blur(8px)', opacity: 0 };
    const rest = { transform: 'scale(1)', filter: 'blur(0px)', opacity: 1 };
    const withBase = (el, k) => ({ transform: baseOf(el) + k.transform, filter: k.filter, opacity: k.opacity });

    const tvParts = [miniPlayer, panel];
    // 以畫面中心為縮放原點：音樂盒與影片各自是獨立元素，這樣縮放時才會像同一個畫面
    const centerOrigin = (el) => {
      const r = el.getBoundingClientRect();
      el.style.transformOrigin = `${Math.round(window.innerWidth / 2 - r.left)}px ${Math.round(window.innerHeight / 2 - r.top)}px`;
    };
    const outgoing = entering ? [tankViewport] : tvParts;
    const outTo = entering ? big : small;

    tunnelFx.getAnimations().forEach((a) => a.cancel());
    rings.getAnimations().forEach((a) => a.cancel());
    tunnelFx.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T_OUT, easing: 'ease-in', fill: 'forwards' });
    rings.animate(
      entering
        ? [{ transform: 'scale(0.15)' }, { transform: 'scale(1.4)' }]
        : [{ transform: 'scale(4)' }, { transform: 'scale(1.4)' }],
      { duration: T_OUT, easing: ZOOM_IN, fill: 'forwards' }
    );
    outgoing.forEach((el) => {
      centerOrigin(el);
      el.animate([withBase(el, rest), withBase(el, outTo)], { duration: T_OUT, easing: ZOOM_IN, fill: 'forwards' });
    });

    setTimeout(() => {
      // 先結束縮放動畫再換版面：main.js 以 getBoundingClientRect 量水族箱尺寸，殘留的縮放會讓尺寸量錯。
      // 結束前先設為透明，避免隧道中途閃出原尺寸畫面
      const touched = [tankViewport].concat(tvParts);
      outgoing.forEach((el) => {
        el.style.opacity = '0';
        el.getAnimations().forEach((a) => a.cancel());
      });
      swap();
      const incoming = entering ? tvParts : [tankViewport];
      const inFrom = entering ? small : big;
      // 收尾保險：分頁在背景時動畫可能暫停，時間到一定清掉隧道與透明度
      const cleanup = () => {
        tunnelFx.getAnimations().forEach((a) => a.cancel());
        rings.getAnimations().forEach((a) => a.cancel());
        touched.forEach((el) => { el.style.opacity = ''; el.style.transformOrigin = ''; });
      };
      setTimeout(cleanup, T_IN + 250);
      {
        incoming.forEach((el) => {
          el.style.opacity = '';
          centerOrigin(el);
          el.animate([withBase(el, inFrom), withBase(el, rest)], { duration: T_IN, easing: EASE_OUT });
        });
        rings.animate(
          entering
            ? [{ transform: 'scale(1.4)' }, { transform: 'scale(4)' }]
            : [{ transform: 'scale(1.4)' }, { transform: 'scale(0.15)' }],
          { duration: T_IN, easing: EASE_OUT, fill: 'forwards' }
        );
        const fade = tunnelFx.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T_IN, easing: 'ease-out', fill: 'forwards' });
        fade.onfinish = cleanup;
      }
    }, T_OUT);
  }

  // ---------- 清單操作 ----------
  function addFromInput() {
    const parsed = parseYouTubeUrl(urlInput.value);
    if (!parsed) {
      toast('無法辨識這個網址，請貼上 YouTube 影片或播放清單連結');
      urlInput.focus();
      return;
    }
    if (store.items.length >= MAX_ITEMS) {
      toast(`播放清單已達上限（${MAX_ITEMS} 首）`);
      return;
    }
    const dup = store.items.some((it) =>
      (parsed.videoId && it.videoId === parsed.videoId) || (parsed.listId && it.listId === parsed.listId));
    if (dup) {
      toast('這首已經在播放清單裡了');
      urlInput.select();
      return;
    }
    const item = { videoId: parsed.videoId, listId: parsed.listId, title: '', author: '' };
    store.items.push(item);
    urlInput.value = '';
    save();
    render();
    fetchTitle(item);
    toast('已加入播放清單');
    // 清單原本是空的就直接開始播放
    if (store.items.length === 1 && !isPlaying && !IS_FILE) playIndex(0);
  }

  // ---------- 歌單備份：匯出／匯入 ----------
  const EXPORT_FORMAT = 'aqua-music-box-playlist';
  const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
  const LIST_ID_RE = /^[A-Za-z0-9_-]{10,64}$/;

  // 匯出：用 Blob 產生下載連結，本機雙擊開啟（file://）也能用
  function exportPlaylist() {
    if (!store.items.length) {
      toast('清單是空的，沒有可以匯出的歌');
      return;
    }
    const data = {
      format: EXPORT_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      items: store.items.map((it) => ({
        videoId: it.videoId || null,
        listId: it.listId || null,
        title: it.title || '',
        author: it.author || '',
        url: it.videoId
          ? `https://www.youtube.com/watch?v=${it.videoId}`
          : `https://www.youtube.com/playlist?list=${it.listId}`,
      })),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `aqua-music-box-歌單-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(`已匯出 ${store.items.length} 首歌`);
  }

  // 把匯入檔的一筆資料整理成清單項目；網址字串也接受。格式不對就回傳 null
  function toImportItem(raw) {
    if (typeof raw === 'string') {
      const p = parseYouTubeUrl(raw);
      return p ? { videoId: p.videoId, listId: p.listId, title: '', author: '' } : null;
    }
    if (!raw || typeof raw !== 'object') return null;
    let videoId = typeof raw.videoId === 'string' && VIDEO_ID_RE.test(raw.videoId) ? raw.videoId : null;
    let listId = !videoId && typeof raw.listId === 'string' && LIST_ID_RE.test(raw.listId) ? raw.listId : null;
    if (!videoId && !listId && typeof raw.url === 'string') {
      const p = parseYouTubeUrl(raw.url);
      if (p) { videoId = p.videoId; listId = p.listId; }
    }
    if (!videoId && !listId) return null;
    // 標題只當純文字顯示（render 用 textContent），這裡再限制長度
    const clean = (v) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
    return { videoId, listId, title: clean(raw.title), author: clean(raw.author) };
  }

  // 解析檔案內容：本程式匯出的 JSON、單純的陣列，或每行一個網址的文字檔
  function parseImportText(text) {
    const t = text.replace(/^\uFEFF/, '').trim();
    if (!t) return [];
    if (t[0] === '{' || t[0] === '[') {
      let data;
      try { data = JSON.parse(t); } catch (e) { return null; }
      const list = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
      return list ? list.map(toImportItem) : null;
    }
    return t.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map(toImportItem);
  }

  function importPlaylistFile(file) {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast('檔案太大了，歌單備份檔應該不會超過 1 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportText(String(reader.result || ''));
      if (!parsed) {
        toast('讀不懂這個檔案，請選擇從這裡匯出的 JSON，或每行一個 YouTube 網址的文字檔', 4200);
        return;
      }
      let added = 0;
      let dup = 0;
      let bad = 0;
      let full = 0;
      const wasEmpty = store.items.length === 0;
      parsed.forEach((item) => {
        if (!item) { bad++; return; }
        const exists = store.items.some((it) =>
          (item.videoId && it.videoId === item.videoId) || (item.listId && it.listId === item.listId));
        if (exists) { dup++; return; }
        if (store.items.length >= MAX_ITEMS) { full++; return; }
        store.items.push(item);
        added++;
        if (!item.title) fetchTitle(item);
      });
      save();
      render();
      const notes = [];
      if (dup) notes.push(`略過 ${dup} 首重複`);
      if (full) notes.push(`超過上限 ${MAX_ITEMS} 首，有 ${full} 首沒加入`);
      if (bad) notes.push(`${bad} 筆格式不對`);
      toast((added ? `已匯入 ${added} 首` : '沒有匯入新的歌') + (notes.length ? `（${notes.join('、')}）` : ''), 4200);
      if (wasEmpty && added && !isPlaying && !IS_FILE) playIndex(0);
    };
    reader.onerror = () => toast('讀取檔案失敗，請再試一次');
    reader.readAsText(file);
  }

  function removeItem(i) {
    const wasCurrent = i === store.index;
    store.items.splice(i, 1);
    if (i < store.index) store.index--;
    if (wasCurrent) {
      if (store.items.length === 0) {
        stop();
        store.index = -1;
      } else {
        store.index = Math.min(i, store.items.length - 1);
        if (isPlaying) playIndex(store.index);
      }
    }
    save();
    render();
  }

  // 把第 from 首搬到第 to 個位置；正在播放的那首跟著移動，不會中斷
  function reorderItem(from, to) {
    if (from === to || from < 0 || to < 0 || from >= store.items.length || to >= store.items.length) return;
    const [it] = store.items.splice(from, 1);
    store.items.splice(to, 0, it);
    if (store.index === from) store.index = to;
    else if (from < store.index && to >= store.index) store.index--;
    else if (from > store.index && to <= store.index) store.index++;
    save();
    render();
  }

  // 螢幕閱讀器用的狀態播報
  const liveEl = document.createElement('span');
  liveEl.setAttribute('aria-live', 'polite');
  liveEl.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;';
  panel.appendChild(liveEl);
  function announce(msg) {
    liveEl.textContent = '';
    setTimeout(() => { liveEl.textContent = msg; }, 30);
  }

  // 鍵盤：把手上按 ↑／↓ 移動，Home／End 移到最前／最後
  function onGripKey(evt, i) {
    let to = i;
    if (evt.key === 'ArrowUp') to = i - 1;
    else if (evt.key === 'ArrowDown') to = i + 1;
    else if (evt.key === 'Home') to = 0;
    else if (evt.key === 'End') to = store.items.length - 1;
    else return;
    evt.preventDefault();
    to = Math.max(0, Math.min(store.items.length - 1, to));
    if (to === i) return;
    reorderItem(i, to);
    const g = listEl.children[to] && listEl.children[to].querySelector('.music-item-grip');
    if (g) g.focus();
    announce(`已移到第 ${to + 1} 首`);
  }

  // 拖曳：用 pointer 事件，滑鼠、觸控、觸控筆都能用；只有把手能開始拖曳，點歌名照常播放
  let drag = null;
  const contentY = (clientY) => clientY - listEl.getBoundingClientRect().top + listEl.scrollTop;

  function startDrag(evt, i, li, grip) {
    if (evt.pointerType === 'mouse' && evt.button !== 0) return;
    if (grip.disabled || drag) return;
    evt.preventDefault();
    const lis = Array.from(listEl.children);
    const top0 = listEl.getBoundingClientRect().top - listEl.scrollTop;
    // 記下每一列在清單內容中的位置（與捲動無關）
    const boxes = lis.map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top - top0, h: r.height };
    });
    const gap = parseFloat(getComputedStyle(listEl).rowGap) || 0;
    drag = {
      from: i, to: i, li, lis, boxes, grip,
      step: boxes[i].h + gap,
      startY: contentY(evt.clientY),
      lastClientY: evt.clientY,
      pointerId: evt.pointerId,
      raf: 0,
    };
    try { grip.setPointerCapture(evt.pointerId); } catch (e) { /* 部分瀏覽器不支援時照樣可拖 */ }
    li.classList.add('dragging');
    listEl.classList.add('is-sorting');
    grip.addEventListener('pointermove', onDragMove);
    grip.addEventListener('pointerup', onDragEnd);
    grip.addEventListener('pointercancel', onDragCancel);
    window.addEventListener('keydown', onDragKey, true);
    drag.raf = requestAnimationFrame(autoScroll);
  }

  function layoutDrag() {
    const d = drag;
    const dy = contentY(d.lastClientY) - d.startY;
    d.li.style.transform = `translateY(${dy}px)`;
    // 被拖的那一列中心點，決定要插入哪個位置
    const center = d.boxes[d.from].top + d.boxes[d.from].h / 2 + dy;
    let to = d.from;
    for (let j = d.from + 1; j < d.boxes.length; j++) {
      if (center > d.boxes[j].top + d.boxes[j].h / 2) to = j;
    }
    for (let j = d.from - 1; j >= 0; j--) {
      if (center < d.boxes[j].top + d.boxes[j].h / 2) to = j;
    }
    d.to = to;
    // 其他列讓出位置
    d.lis.forEach((el, k) => {
      if (k === d.from) return;
      let shift = 0;
      if (d.from < to && k > d.from && k <= to) shift = -d.step;
      else if (to < d.from && k >= to && k < d.from) shift = d.step;
      el.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  }

  function onDragMove(evt) {
    if (!drag || evt.pointerId !== drag.pointerId) return;
    drag.lastClientY = evt.clientY;
    layoutDrag();
  }

  // 拖到清單上下緣時自動捲動
  function autoScroll() {
    if (!drag) return;
    const r = listEl.getBoundingClientRect();
    const edge = 36;
    let v = 0;
    if (drag.lastClientY < r.top + edge) v = -Math.ceil((r.top + edge - drag.lastClientY) / 4);
    else if (drag.lastClientY > r.bottom - edge) v = Math.ceil((drag.lastClientY - (r.bottom - edge)) / 4);
    if (v) {
      const before = listEl.scrollTop;
      listEl.scrollTop = before + Math.max(-14, Math.min(14, v));
      if (listEl.scrollTop !== before) layoutDrag();
    }
    drag.raf = requestAnimationFrame(autoScroll);
  }

  function endDrag(commit) {
    const d = drag;
    if (!d) return;
    drag = null;
    cancelAnimationFrame(d.raf);
    d.grip.removeEventListener('pointermove', onDragMove);
    d.grip.removeEventListener('pointerup', onDragEnd);
    d.grip.removeEventListener('pointercancel', onDragCancel);
    window.removeEventListener('keydown', onDragKey, true);
    try { d.grip.releasePointerCapture(d.pointerId); } catch (e) { /* 已釋放 */ }
    listEl.classList.remove('is-sorting');
    d.lis.forEach((el) => { el.style.transform = ''; });
    d.li.classList.remove('dragging');
    if (commit && d.to !== d.from) {
      reorderItem(d.from, d.to);
      announce(`已移到第 ${d.to + 1} 首`);
    }
  }
  function onDragEnd(evt) { if (drag && evt.pointerId === drag.pointerId) endDrag(true); }
  function onDragCancel(evt) { if (drag && evt.pointerId === drag.pointerId) endDrag(false); }
  // 拖曳中按 Esc：放棄這次拖曳（不離開音樂盒畫面）
  function onDragKey(evt) {
    if (evt.key !== 'Escape' || !drag) return;
    evt.preventDefault();
    evt.stopPropagation();
    endDrag(false);
  }

  function moveItem(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= store.items.length) return;
    [store.items[i], store.items[j]] = [store.items[j], store.items[i]];
    if (store.index === i) store.index = j;
    else if (store.index === j) store.index = i;
    save();
    render();
  }

  // ---------- 播放器 ----------
  function ensureApi(cb) {
    if (window.YT && window.YT.Player) {
      cb();
      return;
    }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      cb();
    };
    if (apiLoading) return;
    apiLoading = true;
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => {
      apiLoading = false;
      toast('無法載入 YouTube 播放器，請確認網路連線', 3600);
    };
    document.head.appendChild(s);
  }

  function createPlayer(onReady) {
    miniPlayer.classList.add('visible');
    player = new YT.Player('ytPlayerHost', {
      width: '100%',
      height: '100%',
      playerVars: {
        autoplay: 1,
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        origin: location.protocol.startsWith('http') ? location.origin : undefined
      },
      events: {
        onReady: () => {
          playerReady = true;
          player.setVolume(store.volume);
          onReady();
        },
        onStateChange: onPlayerState,
        onError: onPlayerError
      }
    });
  }

  function loadItemIntoPlayer(item) {
    if (item.listId) {
      player.loadPlaylist({ list: item.listId, listType: 'playlist', index: 0 });
    } else {
      player.loadVideoById(item.videoId);
    }
  }

  // file:// 模式：從第 i 首開始，在 YouTube 新分頁播放（影片組成臨時清單；播放清單項目直接開清單）
  function openInYouTubeTab(i) {
    const item = store.items[i];
    if (!item) return;
    let url;
    if (item.listId) {
      url = `https://www.youtube.com/playlist?list=${encodeURIComponent(item.listId)}`;
    } else {
      const ids = [];
      const n = store.items.length;
      for (let k = 0; k < n && ids.length < 50; k++) {
        const it = store.items[(i + k) % n];
        if (it.videoId) ids.push(it.videoId);
      }
      if (store.mode === 'shuffle') {
        for (let k = ids.length - 1; k > 1; k--) {
          const j = 1 + Math.floor(Math.random() * k);
          [ids[k], ids[j]] = [ids[j], ids[k]];
        }
      }
      url = store.mode === 'loopOne'
        ? `https://www.youtube.com/watch?v=${ids[0]}`
        : `https://www.youtube.com/watch_videos?video_ids=${ids.join(',')}`;
    }
    const win = window.open(url, 'adaAquascapeMusic');
    if (!win) {
      toast('瀏覽器擋下了新分頁，請允許此頁面開啟彈出視窗後再按一次', 4200);
    } else {
      toast('已在 YouTube 新分頁播放（本機雙擊開啟時無法在頁面內播放）', 3600);
    }
  }

  function playIndex(i) {
    const item = store.items[i];
    if (!item) return;
    store.index = i;
    save();
    render();
    if (IS_FILE) {
      openInYouTubeTab(i);
      return;
    }
    miniPlayer.classList.add('visible');

    const go = () => loadItemIntoPlayer(item);
    if (player && playerReady) {
      go();
      return;
    }
    pendingPlay = go;
    ensureApi(() => {
      if (player) return;
      createPlayer(() => {
        if (pendingPlay) {
          const fn = pendingPlay;
          pendingPlay = null;
          fn();
        }
      });
    });
  }

  function pickNextIndex(step) {
    const n = store.items.length;
    if (n === 0) return -1;
    if (store.mode === 'shuffle' && n > 1) {
      let r;
      do { r = Math.floor(Math.random() * n); } while (r === store.index);
      return r;
    }
    return ((store.index < 0 ? 0 : store.index + step) % n + n) % n;
  }

  function next() {
    const i = pickNextIndex(1);
    if (i >= 0) playIndex(i);
  }

  function prev() {
    if (IS_FILE) {
      const iPrev = pickNextIndex(-1);
      if (iPrev >= 0) playIndex(iPrev);
      return;
    }
    // 播放超過 3 秒時「上一首」先回到本首開頭
    if (player && playerReady && player.getCurrentTime && player.getCurrentTime() > 3) {
      player.seekTo(0, true);
      return;
    }
    const i = pickNextIndex(-1);
    if (i >= 0) playIndex(i);
  }

  function togglePlay() {
    if (!store.items.length) return;
    if (IS_FILE) {
      playIndex(store.index >= 0 ? store.index : 0);
      return;
    }
    if (!player || !playerReady) {
      playIndex(store.index >= 0 ? store.index : 0);
      return;
    }
    if (isPlaying) player.pauseVideo();
    else player.playVideo();
  }

  function stop() {
    if (player && playerReady) player.stopVideo();
    isPlaying = false;
    stoppedByUser = true;
    // 電視牆模式時電視留在桌上（回到待機畫面），否則收起迷你播放器
    if (store.tv === 'off') miniPlayer.classList.remove('visible');
    render();
  }

  function onPlayerState(evt) {
    const S = YT.PlayerState;
    if (evt.data === S.PLAYING) {
      isPlaying = true;
      stoppedByUser = false;
      miniPlayer.classList.add('visible');
      const cur = store.items[store.index];
      if (cur && !cur.title && cur.videoId && player.getVideoData) {
        const t = player.getVideoData().title;
        if (t) { cur.title = t; save(); }
      }
      render();
    } else if (evt.data === S.PAUSED) {
      isPlaying = false;
      render();
    } else if (evt.data === S.ENDED) {
      isPlaying = false;
      if (store.mode === 'loopOne') {
        const cur = store.items[store.index];
        if (cur && cur.listId) loadItemIntoPlayer(cur);
        else {
          player.seekTo(0, true);
          player.playVideo();
        }
      } else {
        next();
      }
      render();
    }
  }

  function onPlayerError(evt) {
    const code = evt && evt.data;
    const cur = store.items[store.index];
    const name = cur ? itemLabel(cur) : '這首';
    if (code === 101 || code === 150) {
      toast(`「${name}」的上傳者不允許嵌入播放，已跳到下一首`, 3600);
    } else if (code === 100) {
      toast(`「${name}」已被移除或設為私人，已跳到下一首`, 3600);
    } else {
      toast(`「${name}」無法播放（錯誤碼 ${code}），已跳到下一首`, 3600);
    }
    if (store.items.length > 1) next();
    else stop();
  }

  // ---------- 面板開關 ----------
  function open() {
    isOpen = true;
    panel.classList.add('visible');
    orbBtn.classList.add('active');
    orbBtn.setAttribute('aria-expanded', 'true');
    render();
  }

  function close() {
    isOpen = false;
    panel.classList.remove('visible');
    orbBtn.classList.remove('active');
    orbBtn.setAttribute('aria-expanded', 'false');
    if (document.activeElement === urlInput) urlInput.blur();
  }

  // ---------- 事件 ----------
  addBtn.addEventListener('click', addFromInput);
  urlInput.addEventListener('keydown', (evt) => {
    evt.stopPropagation();
    if (evt.key === 'Enter') {
      evt.preventDefault();
      addFromInput();
    } else if (evt.key === 'Escape') {
      close();
    }
  });
  // 貼上網址時自動加入
  urlInput.addEventListener('paste', () => {
    setTimeout(() => {
      if (parseYouTubeUrl(urlInput.value)) addFromInput();
    }, 0);
  });
  prevBtn.addEventListener('click', prev);
  playBtn.addEventListener('click', togglePlay);
  nextBtn.addEventListener('click', next);
  modeBtn.addEventListener('click', () => {
    store.mode = MODES[(MODES.indexOf(store.mode) + 1) % MODES.length];
    save();
    render();
    toast(`播放模式：${MODE_LABEL[store.mode]}`);
  });
  volInput.value = String(store.volume);
  volInput.addEventListener('input', () => {
    store.volume = Number(volInput.value);
    if (player && playerReady) player.setVolume(store.volume);
  });
  volInput.addEventListener('change', save);
  closeBtn.addEventListener('click', close);
  // 切換水族箱／電視牆畫面（含放大隧道轉場）
  function toggleTv() {
    const now = performance.now();
    if (now < tvBusyUntil) return;
    tvBusyUntil = now + 1250;
    const entering = store.tv !== 'on';
    store.tv = entering ? 'on' : 'off';
    save();
    // 電視牆畫面的播放清單固定停靠在電視右側（CSS 控制）；先結束水族箱畫面的彈出狀態，
    // 回到水族箱時面板才不會停在畫面中間
    if (entering && isOpen) close();
    tunnelTransition(entering, applyTv);
    // 焦點移到新畫面的按鈕，鍵盤使用者不會停在被隱藏的元素上
    setTimeout(() => {
      const target = entering ? tvBackBtn : orbBtn;
      if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
    }, 600);
    toast(entering ? '音樂盒畫面：按播放就會在這裡播放，Esc 回到水族箱' : '回到水族箱', 2600);
  }

  if (tvBtn) tvBtn.addEventListener('click', toggleTv);
  if (tvBackBtn) tvBackBtn.addEventListener('click', () => { if (store.tv === 'on') toggleTv(); });
  // ---------- 音樂盒淺／深色 ----------
  // 沒按過按鈕時跟隨系統設定；按過之後記住使用者的選擇
  const schemeBtn = $('musicSchemeBtn');
  const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function currentScheme() {
    return store.scheme || (darkQuery && darkQuery.matches ? 'dark' : 'light');
  }
  function applyScheme() {
    const dark = currentScheme() === 'dark';
    document.body.classList.toggle('mb-dark', dark);
    if (!schemeBtn) return;
    // 按鈕顯示「目前是哪一種」：淺色 ☀、深色 ☾；說明文字再補上按下去會變成什麼
    const hint = dark ? '目前深色，按一下切換成淺色' : '目前淺色，按一下切換成深色';
    schemeBtn.title = hint;
    schemeBtn.setAttribute('aria-label', hint);
    schemeBtn.setAttribute('data-scheme', dark ? 'dark' : 'light');
    const iconHost = schemeBtn.querySelector('.mb-scheme-icon');
    if (iconHost && !iconHost.querySelector('svg')) {
      iconHost.textContent = dark ? '☾' : '☀';
    }
    schemeBtn.querySelector('.mb-scheme-label').textContent = dark ? '深色' : '淺色';
  }
  if (schemeBtn) {
    schemeBtn.addEventListener('click', () => {
      store.scheme = currentScheme() === 'dark' ? 'light' : 'dark';
      save();
      applyScheme();
    });
  }
  if (darkQuery) {
    const onSystemChange = () => { if (!store.scheme) applyScheme(); };
    if (darkQuery.addEventListener) darkQuery.addEventListener('change', onSystemChange);
    else if (darkQuery.addListener) darkQuery.addListener(onSystemChange);
  }
  // 初始套用放在 load() 之後（檔案最下方），才會用到上次存的選擇

  if (exportBtn) exportBtn.addEventListener('click', exportPlaylist);
  if (importBtn && importFile) {
    importBtn.addEventListener('click', () => importFile.click());
    importFile.addEventListener('change', () => {
      importPlaylistFile(importFile.files && importFile.files[0]);
      importFile.value = ''; // 同一個檔案可以再選一次
    });
  }
  if (playAllBtn) playAllBtn.addEventListener('click', () => { if (store.items.length) playIndex(0); });
  if (filterInput) {
    filterInput.addEventListener('input', applyFilter);
    filterInput.addEventListener('keydown', (evt) => {
      // 搜尋欄按 Esc 先清空，不直接離開畫面
      if (evt.key === 'Escape' && filterInput.value) {
        filterInput.value = '';
        applyFilter();
        evt.stopPropagation();
      }
    });
  }
  // 電視牆畫面按 Esc 回到水族箱。整個畫面都在面板裡，面板會擋下按鍵事件，所以在面板上也要接
  const escToTank = (evt) => {
    if (evt.key !== 'Escape' || store.tv !== 'on' || evt.target === urlInput) return;
    toggleTv();
  };
  window.addEventListener('keydown', escToTank);
  panel.addEventListener('keydown', escToTank);
  miniStopBtn.addEventListener('click', stop);

  // 面板內的滾輪與按鍵不要傳到水族箱（避免縮放鏡頭或觸發 WASD 飛行）
  panel.addEventListener('wheel', (evt) => evt.stopPropagation(), { passive: true });
  panel.addEventListener('keydown', (evt) => evt.stopPropagation());
  // 窄螢幕的音樂盒是單欄捲動；影片不在面板裡（節點不可搬移），所以跟著面板的捲動一起移動
  panel.addEventListener('scroll', () => {
    if (store.tv !== 'on') return;
    const y = panel.scrollTop;
    miniPlayer.style.transform = y ? `translateY(${-y}px)` : '';
  }, { passive: true });
  miniPlayer.addEventListener('wheel', (evt) => evt.stopPropagation(), { passive: true });

  load();
  volInput.value = String(store.volume);
  // 開頁時直接套用上次的畫面（電視牆或水族箱）
  applyScheme();
  applyTv();
  render();

  App.MusicPlayer = {
    open,
    close,
    toggle() { if (isOpen) close(); else open(); },
    get isOpen() { return isOpen; },
    get isPlaying() { return isPlaying; },
    parseYouTubeUrl
  };
})();
