# 投影片文字擷取

把上課或會議影片裡的投影片，或整個資料夾的圖片辨識成文字，匯出 TXT、Markdown 或 Word（.docx）。
這是純靜態網站，所有處理都在瀏覽器裡進行，檔案不會上傳。

- **影片**：每隔幾秒截一張圖，偵測到換頁才辨識，同一頁的內容會合併。
- **只辨識對話框**（漫畫用，影片和圖片都可以勾選）：只讀白底、有框、裡面有字的區塊，一個框一個框辨識，依由上往下、由右往左排列，縮圖上會標出框的位置和順序。
- **圖片資料夾**：依檔名順序（數字照大小排，2 在 10 前面；也可以改成依修改時間）逐張辨識，每張圖片一段。子資料夾也會一起處理，非圖片檔與隱藏檔會略過。辨識程式和模型都放在這個資料夾裡，不依賴外部 CDN。

## 檔案結構

```
video-slide-ocr/
├── index.html               頁面
├── favicon.svg
├── .nojekyll                讓 GitHub Pages 不經過 Jekyll，直接提供檔案
├── assets/                  favicon PNG、apple-touch-icon、Open Graph 圖片
├── css/style.css            全站樣式（含深色模式、減少動態）
├── js/
│   ├── main.js              主流程與介面
│   ├── bubbles.js           對話框偵測（白色區域＋框內文字筆畫）與閱讀順序
│   ├── capture.js           跳到時間點截圖、換頁偵測（160×90 灰階比對）
│   ├── folder.js            圖片資料夾：收集檔案、排序、拖放資料夾、解碼圖片
│   ├── ocr.js               前處理、Tesseract 包裝、低信心行的單行重試
│   ├── tesseract-worker.js  Tesseract worker 進入點（過濾無害警告）
│   ├── text.js              去中文空格、刪雜訊行、相似度比對
│   ├── export.js            TXT / Markdown / Word 匯出
│   └── zip.js               產生 .docx 用的最小 ZIP 打包器
├── vendor/
│   ├── tesseract/           Tesseract.js 7.0.0（ESM 版與 worker）
│   └── tesseract-core/      辨識核心（wasm，依瀏覽器支援度自動選一個）
└── tessdata/                chi_tra、chi_sim、chi_tra_vert、chi_sim_vert、eng 模型（4.0.0_best_int，gzip）
```

## 本機預覽

ES 模組和 Web Worker 不能用 `file://` 開啟，請在這個資料夾裡啟動任一個靜態伺服器：

```bash
python3 -m http.server 8000
# 然後開啟 http://localhost:8000/
```

## 更新網站時（重要）

GitHub Pages 會讓瀏覽器快取檔案約 10 分鐘。如果只換了部分檔案，瀏覽器可能拿到新的 `index.html` 配舊的 JS，功能就會怪怪的。
`index.html` 和 `js/` 裡的檔案路徑都帶有版本號（`?v=5`），**每次修改程式後、部署前**執行：

```bash
python3 tools/bump_version.py
```

它會把所有 `?v=數字` 一起加 1，瀏覽器就會整批載入新檔案。`tools/` 資料夾不影響網站運作，部署時一起上傳或略過都可以。

## 部署到 GitHub Pages

1. 把整個資料夾的內容（包含 `.nojekyll`）放到倉庫根目錄，或 `docs/` 資料夾。
2. 在倉庫的 Settings → Pages 選擇要發布的分支與資料夾。
3. 所有路徑都是相對路徑，放在 `username.github.io/倉庫名稱/` 或使用者頁都可以運作。

部署後建議把 `index.html` 裡的 `og:image` 改成完整網址（例如 `https://帳號.github.io/倉庫名稱/assets/og-image.png`），並加上 `og:url`，社群網站的預覽圖才會正確顯示。

## 使用上的限制

- 影片格式要瀏覽器能播放：MP4（H.264）、WebM 最穩定。HEVC（H.265）在部分瀏覽器無法解碼。
- 圖片格式要瀏覽器能顯示：JPG、PNG、WebP、GIF、BMP。iPhone 的 HEIC 照片只有 Safari 讀得到，其他瀏覽器會列為「無法讀取」並略過。
- 「選擇資料夾」需要桌面版瀏覽器；手機瀏覽器大多不能選資料夾，請改用「選擇圖片」多選。
- 第一次使用要下載約 9 MB 的辨識程式和模型；模型之後存在瀏覽器的 IndexedDB，不會重複下載。
- 直排（chi_tra_vert、chi_sim_vert）使用自動版面分析，可以讀整頁漫畫的直排文字，但不辨識英文；人物和背景線條偶爾會被誤認成字，相鄰對話框的文字也可能被接在同一行。
- 漫畫請用「只辨識對話框」：整頁辨識直排時，Tesseract 的版面分析常把相鄰對話框的字接成一行，也會整欄漏掉（實測一頁漫畫整頁直排只讀到約六成的字，對話框模式幾乎全部讀到）。選了直排卻沒勾對話框時，頁面會提醒。
- 對話框模式會把每個框切成一欄一欄單獨辨識（依字的大小自動縮放），描邊字（白字黑邊）會先還原成實心字；很長的中文段落即使信心偏低也會保留，可能會有錯字。
- 對話框模式只找「白底、框內幾乎只有白和黑」的框：黑底白字的框、壓在圖上沒有底色的字、效果字不會被讀到。
- 對話框的順序是依版面規則排的（分格留白乾淨時先依分格，否則整頁由上往下分列、每列由右往左）；斜的分格、跨好幾列的大格，順序可能和劇情不同，請對照縮圖上的編號。
- 辨識準確度取決於畫質與字的大小。手寫字、藝術字、很小的字容易認錯。

## 更新 Tesseract.js

```bash
npm i tesseract.js @tesseract.js-data/chi_tra @tesseract.js-data/eng @tesseract.js-data/chi_sim @tesseract.js-data/chi_sim_vert @tesseract.js-data/chi_tra_vert
cp node_modules/tesseract.js/dist/{tesseract.esm.min.js,worker.min.js}* vendor/tesseract/
cp node_modules/tesseract.js-core/tesseract-core-{relaxedsimd-lstm,simd-lstm,lstm}.wasm.js vendor/tesseract-core/
cp node_modules/@tesseract.js-data/chi_tra/4.0.0_best_int/chi_tra.traineddata.gz tessdata/
cp node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz tessdata/
# 簡體與直排：@tesseract.js-data/chi_sim、chi_sim_vert、chi_tra_vert，同樣複製 4.0.0_best_int 裡的 .gz
```

## 授權

- [Tesseract.js](https://github.com/naptha/tesseract.js)、tesseract.js-core：Apache License 2.0（授權檔在 `vendor/` 內）
- Tesseract 訓練資料（tessdata）：Apache License 2.0
