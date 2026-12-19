// 文字整理：去掉中文字間的空格、刪雜訊行、比對相似度

const CJK = '\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff';
const CJK_PUNCT = '\\u3001-\\u303f\\uff01-\\uff60\\uffe0-\\uffee';
const CJK_CHAR = `[${CJK}${CJK_PUNCT}]`;

// 「資 料 結 構」→「資料結構」：只拿掉兩個中文字（或全形標點）之間的空白
const CJK_GAP = new RegExp(`(${CJK_CHAR})[ \\t\\u3000]+(?=${CJK_CHAR})`, 'g');
const VALID = new RegExp(`[${CJK}A-Za-z0-9]`, 'g');
// XML 不允許的控制字元（Tesseract 偶爾會輸出換頁符號 \f）
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

// 中文字後面的半形標點（Tesseract 常把「，」認成 " , "、句尾「。」認成 "."）換成全形；
// 只處理後面接中文字或行尾的情況，英文句子不受影響
const HALF_PUNCT = new RegExp(`([${CJK}])\\s*([,;:!?.])\\s*(?=[${CJK}]|$)`, 'g');
const FULL = { ',': '，', ';': '；', ':': '：', '!': '！', '?': '？', '.': '。' };

export function removeCjkSpaces(line) {
  // 跑兩次：重疊的情況（字 字 字）第一次只會處理一半
  return line
    .replace(HALF_PUNCT, (_, a, p) => a + FULL[p])
    .replace(CJK_GAP, '$1')
    .replace(CJK_GAP, '$1');
}

/** 這一行是不是有意義的文字（不是雜訊） */
function isMeaningful(line, vertical) {
  const compact = line.replace(/\s/g, '');
  if (!compact) return false;
  const valid = (compact.match(VALID) || []).length;
  // 直排：一欄可能只有句尾的一個字（例如「了」「人。」），有一個中文字就保留
  if (vertical && (compact.match(CJK_ONLY) || []).length >= 1) return valid / compact.length >= 0.5;
  return valid >= 2 && valid / compact.length >= 0.5;
}

/** 整理 Tesseract 的原始輸出 */
export function cleanText(raw, vertical = false) {
  return raw
    .replace(CONTROL, '')
    .split(/\r?\n/)
    .map((l) => removeCjkSpaces(l).replace(/[ \t]+/g, ' ').trim())
    .filter((l) => isMeaningful(l, vertical))
    .join('\n');
}

const height = (b) => b.y1 - b.y0;
const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/**
 * 去掉「幽靈行」：粗體大標題常被多切出一條低信心的雜訊行，位置和真正的標題重疊。
 * 和另一行垂直重疊超過一半、左右也重疊、而且信心比較低，就丟掉。
 * 只適用橫排：直排時相鄰的欄本來就上下重疊、左右相貼，套用會把正常的欄刪掉。
 */
export function dropGhostLines(lines) {
  return lines.filter((a) => !lines.some((b) => b !== a
    && b.conf > a.conf
    && overlap(a.bbox.x0, a.bbox.x1, b.bbox.x0, b.bbox.x1) > 0
    && overlap(a.bbox.y0, a.bbox.y1, b.bbox.y0, b.bbox.y1) >= 0.5 * height(a.bbox)));
}

/**
 * 對話框的文字：直排時每一欄是同一段話的換行，接成一行；橫排保留換行。
 * 框已經確認是對話框，所以不做「雜訊行」過濾，只整理空格與標點
 */
export function boxText(raw, vertical) {
  const lines = raw
    .replace(CONTROL, '')
    .split(/\r?\n/)
    .map((l) => removeCjkSpaces(l).replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);
  let text = removeCjkSpaces(lines.join(vertical ? '' : '\n'));
  if (vertical) {
    // 直排的破折號「——」是一條直線，常被認成「|」或「||」
    text = text.replace(/[|｜]+/g, '——');
    // 直排的頓號「、」常被認成彎引號；直排中文不會用彎引號，夾在中文字之間的換回「、」
    text = text.replace(new RegExp(`([${CJK}])[“”„‟〝〞"](?=[${CJK}])`, 'g'), '$1、');
    // 直排的刪節號「︙」常被認成冒號或分號；只在框的開頭、結尾或右引號前面換回「…」
    text = text.replace(/^[:：;；]+/, '…').replace(/[:：;；]+(?=[』」）)]*$)/, '…');
  }
  return text;
}

const CJK_ONLY = new RegExp(`[${CJK}]`, 'g');
const CJK_MARKS = new RegExp(`[${CJK_PUNCT}…‧・]`, 'g');

/**
 * 這個框的辨識結果可不可信：
 * - 信心至少 60；只有一兩個字的短框（「啊！」）要 85 以上，避免線條被認成單字
 * - 例外：8 個中文字以上、幾乎沒有符號的長段落，信心 40 以上就保留。
 *   特殊字型（很粗的圓體、手寫風）信心常常偏低，但內容大致正確，有錯字總比整段消失好；
 *   線條被誤認成的雜訊通常很短，不會因此混進來
 * - 大部分是文字或全形標點，不是線條被認成的 \ / | < > 這類符號
 * - 直排中文裡夾著英文字母，通常是線條被認錯
 */
export function isTrustworthyBox(text, conf, vertical) {
  const compact = text.replace(/\s/g, '');
  if (!compact) return false;
  const valid = (compact.match(VALID) || []).length;
  const marks = (compact.match(CJK_MARKS) || []).length;
  const cjk = (compact.match(CJK_ONLY) || []).length;
  if (!valid) return false;
  if ((valid + marks) / compact.length < 0.7) return false;
  if (vertical && cjk / valid < 0.6) return false;
  const longChinese = cjk >= 8 && (cjk + marks) / compact.length >= 0.85;
  return conf >= (valid <= 2 ? 85 : longChinese ? 40 : 60);
}

/** 辨識結果（逐行）→ 整理好的文字 */
export function linesToText(lines, vertical = false) {
  const kept = vertical ? lines : dropGhostLines(lines);
  return cleanText(kept.map((l) => l.text).join('\n'), vertical);
}

/** 去掉空白後的長度，用來比較哪個版本比較完整 */
export function compactLength(text) {
  return text.replace(/\s/g, '').length;
}

function bigrams(text) {
  const s = text.replace(/\s/g, '').toLowerCase();
  const set = new Set();
  if (s.length === 1) set.add(s);
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}

/**
 * 兩段文字的相似度（0～1）：切成兩個字一組，用 Dice 係數比較。
 * 只多出幾行（項目逐條出現）會很接近 1；完全不同的投影片接近 0。
 */
export function similarity(a, b) {
  const A = bigrams(a);
  const B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let common = 0;
  for (const g of A) if (B.has(g)) common++;
  return (2 * common) / (A.size + B.size);
}

export const SAME_PAGE = 0.8;
