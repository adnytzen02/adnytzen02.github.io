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

  if (!panel || !orbBtn) return;

  // 雙擊 index.html（file://）開啟時，YouTube 不允許嵌入播放（沒有來源網址）。
  // 這時改為在 YouTube 新分頁播放清單，水族箱頁面本身仍維持免伺服器執行。
  const IS_FILE = location.protocol === 'file:';
  if (IS_FILE) {
    const note = document.createElement('div');
    note.className = 'music-file-note';
    note.textContent = '目前是直接雙擊 index.html 開啟，YouTube 不允許在這種頁面裡播放，按播放會改在 YouTube 新分頁開啟。'
      + '放到 GitHub Pages 等網站上開啟時，就能在水族箱頁面裡直接播放。';
    panel.insertBefore(note, panel.children[1] || null);
    volInput.disabled = true;
    volInput.title = '新分頁播放時請在 YouTube 調整音量';
  }

  const store = {
    items: [],
    mode: 'loopAll',
    volume: 60,
    index: -1
  };

  let player = null;
  let playerReady = false;
  let apiLoading = false;
  let pendingPlay = null;
  let isPlaying = false;
  let isOpen = false;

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

  // ---------- 畫面 ----------
  function render() {
    listEl.textContent = '';
    emptyEl.style.display = store.items.length ? 'none' : 'block';

    store.items.forEach((item, i) => {
      const li = document.createElement('li');
      li.className = 'music-item' + (i === store.index ? ' current' : '');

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
      up.textContent = '↑';
      up.disabled = i === 0;
      up.addEventListener('click', () => moveItem(i, -1));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'music-item-act danger';
      del.title = '從清單移除';
      del.textContent = '×';
      del.addEventListener('click', () => removeItem(i));

      li.append(playIt, up, del);
      listEl.append(li);
    });

    const cur = store.items[store.index];
    nowTitleEl.textContent = cur ? itemLabel(cur) : '尚未播放';
    playBtn.textContent = isPlaying ? '❚❚' : '▶';
    playBtn.title = isPlaying ? '暫停' : '播放';
    modeBtn.textContent = MODE_LABEL[store.mode];
    const hasItems = store.items.length > 0;
    prevBtn.disabled = !hasItems;
    playBtn.disabled = !hasItems;
    nextBtn.disabled = !hasItems;
    orbBtn.classList.toggle('playing', isPlaying);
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
    miniPlayer.classList.remove('visible');
    render();
  }

  function onPlayerState(evt) {
    const S = YT.PlayerState;
    if (evt.data === S.PLAYING) {
      isPlaying = true;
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
    render();
  }

  function close() {
    isOpen = false;
    panel.classList.remove('visible');
    orbBtn.classList.remove('active');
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
  miniStopBtn.addEventListener('click', stop);

  // 面板內的滾輪與按鍵不要傳到水族箱（避免縮放鏡頭或觸發 WASD 飛行）
  panel.addEventListener('wheel', (evt) => evt.stopPropagation(), { passive: true });
  panel.addEventListener('keydown', (evt) => evt.stopPropagation());
  miniPlayer.addEventListener('wheel', (evt) => evt.stopPropagation(), { passive: true });

  load();
  volInput.value = String(store.volume);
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
