// Tesseract 的 worker 進入點（classic worker）
// LSTM 專用的辨識核心不認得模型檔裡給舊引擎用的參數，載入時會對每個參數印一行
// "Warning: Parameter not found: …"；自動版面分析（直排）則會印 "Estimating resolution as …"。
// 這些訊息不影響結果，這裡只過濾掉這兩種，其他錯誤照常顯示。
const NOISE = ['Warning: Parameter not found', 'Estimating resolution as'];
const originalError = console.error.bind(console);
console.error = (...args) => {
  if (typeof args[0] === 'string' && NOISE.some((n) => args[0].startsWith(n))) return;
  originalError(...args);
};

importScripts('../vendor/tesseract/worker.min.js');
