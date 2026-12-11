/* ============================================================
   把爬到的图片文件名写回 flower_data.sql
   （这样以后重新导入数据库，也是爬到的真实鲜花照片）

   规则（每家鲜花都有 3 张按名字爬到的照片）：
     pic_url      -> /flower/goods_001.jpg
     gallery      -> ["/flower/goods_001.jpg","/flower/goods_001_b.jpg","/flower/goods_001_c.jpg"]
     3 个规格货品  -> 标准版 = goods_001.jpg，豪华版 = goods_001_b.jpg，尊享版 = goods_001_c.jpg
     轮播 / 品牌 / 专题 -> banner_N.jpg / brand_N.jpg / topic_N.jpg

   用法：node tools/patch_flower_data_images.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dataFile = path.join(root, 'backend', 'litemall-db', 'sql', 'flower_data.sql');

let sql = fs.readFileSync(dataFile, 'utf8');

/** 解析 (v1,v2,...),(...) 行，返回每行字段的 { value, start, end }（start/end 为内容在全文中的位置） */
function parseRowsWithOffsets(text, startIndex) {
  const rows = [];
  let i = startIndex;
  while (i < text.length) {
    while (i < text.length && text[i] !== '(') {
      if (text[i] === ';') return rows;
      i++;
    }
    if (i >= text.length) break;
    i++; // 跳过 '('
    const fields = [];
    while (i < text.length) {
      // 跳过空白
      while (i < text.length && /\s/.test(text[i])) i++;
      if (text[i] === "'" || text[i] === '"') {
        const q = text[i];
        const start = i + 1;
        i++;
        let buf = '';
        while (i < text.length) {
          if (text[i] === q) {
            if (text[i + 1] === q) { buf += q; i += 2; continue; } // 两个引号 = 一个转义引号
            break;
          }
          buf += text[i];
          i++;
        }
        fields.push({ value: buf, start, end: i }); // end 指向结束引号，替换时保留引号
        i++; // 跳过结束引号
      } else {
        const start = i;
        while (i < text.length && text[i] !== ',' && text[i] !== ')') i++;
        fields.push({ value: text.slice(start, i).trim(), start, end: i });
      }
      if (text[i] === ',') { i++; continue; }
      if (text[i] === ')') { i++; break; }
      i++;
    }
    rows.push(fields);
  }
  return rows;
}

function sectionRows(insertHead) {
  const idx = sql.indexOf(insertHead);
  if (idx < 0) throw new Error('没有找到：' + insertHead);
  const valuesIdx = sql.indexOf('VALUES', idx) + 'VALUES'.length;
  return parseRowsWithOffsets(sql, valuesIdx);
}

const replacements = [];
function replace(row, colIndex, newValue) {
  const f = row[colIndex];
  if (!f) return;
  replacements.push({ start: f.start, end: f.end, text: newValue });
}

function pad3(n) { return String(n).padStart(3, '0'); }

/* ---------- 鲜花：主图 + 图集 ---------- */
const goodsRows = sectionRows('INSERT INTO litemall_goods ');
const goodsIds = [];
for (const row of goodsRows) {
  const id = (row[0] || {}).value;
  if (!id || !/^\d+$/.test(String(id))) continue;
  const gid = Number(id);
  goodsIds.push(gid);
  const p = 'goods_' + pad3(gid);
  replace(row, 10, '/flower/' + p + '.jpg');
  replace(row, 5, JSON.stringify([
    '/flower/' + p + '.jpg',
    '/flower/' + p + '_b.jpg',
    '/flower/' + p + '_c.jpg'
  ]));
}

/* ---------- 规格货品：按所属鲜花 + 规格顺序分配 3 张图 ---------- */
const productRows = sectionRows('INSERT INTO litemall_goods_product ');
const perGoodsCounter = new Map();
const suffix = ['', '_b', '_c'];
for (const row of productRows) {
  const pid = (row[0] || {}).value;
  const gidRaw = (row[1] || {}).value;
  if (!pid || !gidRaw || !/^\d+$/.test(String(pid))) continue;
  const gid = Number(gidRaw);
  const n = perGoodsCounter.get(gid) || 0;
  perGoodsCounter.set(gid, n + 1);
  const p = 'goods_' + pad3(gid) + (suffix[n] || '');
  replace(row, 5, '/flower/' + p + '.jpg');
}

/* ---------- 轮播 / 品牌 / 专题 ---------- */
const adRows = sectionRows('INSERT INTO litemall_ad ');
for (const row of adRows) {
  const id = (row[0] || {}).value;
  if (!id || !/^\d+$/.test(String(id))) continue;
  replace(row, 3, '/flower/banner_' + Number(id) + '.jpg');
}

const brandRows = sectionRows('INSERT INTO litemall_brand ');
for (const row of brandRows) {
  const id = (row[0] || {}).value;
  if (!id || !/^\d+$/.test(String(id))) continue;
  replace(row, 3, '/flower/brand_' + Number(id) + '.jpg');
}

const topicRows = sectionRows('INSERT INTO litemall_topic ');
for (const row of topicRows) {
  const id = (row[0] || {}).value;
  if (!id || !/^\d+$/.test(String(id))) continue;
  replace(row, 6, '/flower/topic_' + Number(id) + '.jpg');
}

/* ---------- 从后往前替换，保证偏移量有效 ---------- */
replacements.sort((a, b) => b.start - a.start);
let out = sql;
for (const r of replacements) {
  out = out.slice(0, r.start) + r.text + out.slice(r.end);
}

fs.writeFileSync(dataFile, out, 'utf8');
console.log('鲜花 ' + goodsIds.length + '，货品 ' + productRows.length +
  '，轮播 ' + adRows.length + '，品牌 ' + brandRows.length + '，专题 ' + topicRows.length +
  '；共替换 ' + replacements.length + ' 处 -> ' + dataFile);
