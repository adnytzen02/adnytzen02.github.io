// 匯出：TXT、Markdown、Word（.docx）

import { createZip } from './zip.js?v=6';

/** 秒數 → 時間標記；影片超過一小時就顯示時:分:秒 */
export function formatTime(sec, long = false) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return long || h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 檔名只留文字、數字、空白和 . _ -，避免存檔時出問題 */
export function safeBaseName(fileName) {
  const base = fileName.replace(/\.[^.]+$/, '');
  return base.replace(/[^\p{L}\p{N} ._-]+/gu, '-').replace(/-+/g, '-').trim() || '影片';
}

function lines(text) {
  return text.split('\n').map((l) => l.trimEnd()).filter(Boolean);
}

/**
 * 每一段的標籤：影片是「第 N 頁（時間）」，圖片是「第 N 張（檔名）」
 * meta.sourceLines：檔案開頭說明來源的幾行文字
 */
export function segLabel(s, i, meta) {
  const n = i + 1;
  if (s.kind === 'image') {
    return { heading: `第 ${n} 張（${s.path}）`, tag: `[${s.path}] 第 ${n} 張`, alt: `第 ${n} 張圖片（${s.path}）` };
  }
  const t = formatTime(s.time, meta.long);
  return { heading: `第 ${n} 頁（${t}）`, tag: `[${t}] 第 ${n} 頁`, alt: `第 ${n} 頁截圖（${t}）` };
}

// ---------- TXT ----------
export function toTxt(segments, meta) {
  const head = [meta.title, ...meta.sourceLines, `擷取日期：${today()}`, ''];
  const body = segments.map((s, i) => `${segLabel(s, i, meta).tag}\n${s.text.trim()}\n`);
  return head.concat(body).join('\n');
}

// ---------- Markdown ----------
function mdLine(line) {
  // 行首的 # 會被當成標題，跳脫掉；行尾兩個空白 = 換行
  return line.replace(/^(\s*)#/, '$1\\#') + '  ';
}

export function toMarkdown(segments, meta) {
  const out = [`# ${meta.title}`, '', ...meta.sourceLines.map((l) => `- ${l}`), `- 擷取日期：${today()}`, ''];
  segments.forEach((s, i) => {
    out.push(`## ${segLabel(s, i, meta).heading}`, '');
    const ls = lines(s.text);
    if (ls.length) out.push(...ls.map(mdLine));
    out.push('');
  });
  return out.join('\n');
}

// ---------- Word ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const EMU_PER_PX = 9525;           // 96 dpi
const CONTENT_WIDTH_EMU = 5731510; // A4 扣掉左右各 2.54 cm 的邊界

function run(text) {
  return `<w:r><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function para(text, style) {
  const pPr = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : '';
  return `<w:p>${pPr}${text ? run(text) : ''}</w:p>`;
}

function imagePara(rid, n, img, descr) {
  let cx = img.width * EMU_PER_PX;
  let cy = img.height * EMU_PER_PX;
  if (cx > CONTENT_WIDTH_EMU) {
    cy = Math.round(cy * (CONTENT_WIDTH_EMU / cx));
    cx = CONTENT_WIDTH_EMU;
  }
  return `<w:p><w:pPr><w:pStyle w:val="Shot"/></w:pPr><w:r><w:drawing>
<wp:inline distT="0" distB="0" distL="0" distR="0">
<wp:extent cx="${cx}" cy="${cy}"/>
<wp:docPr id="${n}" name="圖片 ${n}" descr="${esc(descr)}"/>
<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>
<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
<pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="slide${n}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr>
<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="6350"><a:solidFill><a:srgbClr val="D3D9E2"/></a:solidFill></a:ln></pic:spPr>
</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Default Extension="jpeg" ContentType="image/jpeg"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

const APP = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>投影片文字擷取</Application></Properties>`;

// 字型：中文用微軟正黑體，英數用 Calibri
const FONTS = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="微軟正黑體" w:cs="Calibri"/>';

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults>
<w:rPrDefault><w:rPr>${FONTS}<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:eastAsia="zh-TW"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault>
</w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
<w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="172131"/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Meta"><w:name w:val="Meta"/><w:basedOn w:val="Normal"/>
<w:pPr><w:spacing w:after="40"/></w:pPr><w:rPr><w:color w:val="4A5668"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
<w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>
<w:rPr><w:b/><w:color w:val="2A43A6"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Shot"><w:name w:val="Picture"/><w:basedOn w:val="Normal"/>
<w:pPr><w:keepNext/><w:spacing w:after="160"/></w:pPr></w:style>
</w:styles>`;

function coreXml(title) {
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${esc(title)}</dc:title>
<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>
</cp:coreProperties>`;
}

/**
 * 產生 .docx：document.xml 是內文、styles.xml 是字型與標題樣式、截圖放在 word/media/
 * @returns {Promise<Blob>}
 */
export async function toDocx(segments, meta, withImages) {
  const rels = ['<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'];
  const media = [];
  const body = [
    para(meta.title, 'Title'),
    ...meta.sourceLines.map((l) => para(l, 'Meta')),
    para(`擷取日期：${today()}`, 'Meta'),
  ];

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const n = i + 1;
    const label = segLabel(s, i, meta);
    body.push(para(label.heading, 'Heading1'));
    if (withImages && s.image) {
      const rid = `rIdImg${n}`;
      const name = `slide${n}.jpeg`;
      rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`);
      media.push({ name: `word/media/${name}`, data: new Uint8Array(await s.image.blob.arrayBuffer()) });
      body.push(imagePara(rid, n, s.image, label.alt));
    }
    const ls = lines(s.text);
    for (const l of ls) body.push(para(l));
    if (!ls.length) body.push(para(''));
  }

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
<w:body>
${body.join('\n')}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>
</w:body>
</w:document>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${rels.join('\n')}
</Relationships>`;

  return createZip([
    { name: '[Content_Types].xml', data: CONTENT_TYPES },
    { name: '_rels/.rels', data: ROOT_RELS },
    { name: 'docProps/core.xml', data: coreXml(meta.title) },
    { name: 'docProps/app.xml', data: APP },
    { name: 'word/document.xml', data: document },
    { name: 'word/styles.xml', data: STYLES },
    { name: 'word/_rels/document.xml.rels', data: docRels },
    ...media,
  ], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

/** 觸發下載；TXT 加上 BOM，讓舊版 Windows 記事本也能正確顯示中文 */
export function download(blobOrText, fileName, { type = 'text/plain;charset=utf-8', bom = false } = {}) {
  const blob = blobOrText instanceof Blob ? blobOrText : new Blob([(bom ? '﻿' : '') + blobOrText], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
