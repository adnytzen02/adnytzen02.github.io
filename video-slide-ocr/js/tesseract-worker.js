// Tesseract 的 worker 進入點（classic worker）
// LSTM 專用的辨識核心不認得模型檔裡給舊引擎用的參數，載入時會對每個參數印一行
// "Warning: Parameter not found: …"。這些警告不影響結果，這裡只過濾掉這一種訊息，其他錯誤照常顯示。
const originalError = console.error.bind(console);
console.error = (...args) => {
  if (typeof args[0] === 'string' && args[0].startsWith('Warning: Parameter not found')) return;
  originalError(...args);
};

importScripts('../vendor/tesseract/worker.min.js');
