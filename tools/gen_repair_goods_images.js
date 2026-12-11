/* ============================================================
   生成"修复图片地址"的 SQL
   tools/repair_goods_images.sql

   背景：
     flower_data.sql 里鲜花、轮播图、品牌、专题、类目图标的图片都是随项目发布的
     本地插画（/flower/xxx.jpg），但早期导进数据库的那份数据把这些字段写成了
     外部图床链接（oss.huawa.com、p*.ssl.qhimgs1.com、img*.sixflower.com …），
     这些链接现在都打不开了，网页版客户端就出现"部分图片不显示"。
     本脚本按照 flower_data.sql 里的正确数据，把数据库中的图片地址改回本地路径。

   用法（幂等，可重复执行）：
     mysql -h127.0.0.1 -uroot -proot --default-character-set=utf8mb4 litemall < tools/repair_goods_images.sql

   生成方式：node tools/gen_repair_goods_images.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dataFile = path.join(root, 'backend', 'litemall-db', 'sql', 'flower_data.sql');
const outFile = path.join(root, 'tools', 'repair_goods_images.sql');

const sql = fs.readFileSync(dataFile, 'utf8');

/** 从 INSERT 语句的 VALUES(...),(...) 里取出每一行的字段（按逗号切分，忽略引号内的逗号） */
function parseRows(text, startIndex) {
  const rows = [];
  let i = startIndex;
  while (i < text.length) {
    while (i < text.length && text[i] !== '(' && text[i] !== ';') i++;
    if (i >= text.length || text[i] === ';') break;
    i++; // 跳过 '('
    const fields = [];
    let cur = '';
    let quote = null;
    for (; i < text.length; i++) {
      const ch = text[i];
      if (quote) {
        if (ch === quote) {
          if (text[i + 1] === quote) { cur += quote; i++; continue; }
          quote = null;
          continue;
        }
        cur += ch;
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (ch === ',') { fields.push(cur); cur = ''; continue; }
      if (ch === ')') { fields.push(cur); i++; break; }
      cur += ch;
    }
    rows.push(fields);
  }
  return rows;
}

function section(insertHead) {
  const idx = sql.indexOf(insertHead);
  if (idx < 0) throw new Error('没有找到：' + insertHead);
  const valuesIdx = sql.indexOf('VALUES', idx) + 'VALUES'.length;
  return parseRows(sql, valuesIdx);
}

function esc(s) { return String(s).replace(/'/g, "''"); }

/* 每张表：表名、INSERT 前缀、需要修复的"列 -> 取值所在下标" */
const TABLES = [
  {
    table: 'litemall_goods',
    insert: 'INSERT INTO litemall_goods ',
    columns: [
      { name: 'pic_url', index: 10 },
      { name: 'gallery', index: 5 }
    ]
  },
  {
    table: 'litemall_goods_product',
    insert: 'INSERT INTO litemall_goods_product ',
    columns: [{ name: 'url', index: 5 }]
  },
  {
    table: 'litemall_ad',
    insert: 'INSERT INTO litemall_ad ',
    columns: [{ name: 'url', index: 3 }]
  },
  {
    table: 'litemall_brand',
    insert: 'INSERT INTO litemall_brand ',
    columns: [{ name: 'pic_url', index: 3 }]
  },
  {
    table: 'litemall_topic',
    insert: 'INSERT INTO litemall_topic ',
    columns: [{ name: 'pic_url', index: 6 }]
  },
  {
    table: 'litemall_category',
    insert: 'INSERT INTO litemall_category ',
    columns: [
      { name: 'icon_url', index: 5 },
      { name: 'pic_url', index: 6 }
    ]
  }
];

const lines = [];
lines.push('-- ============================================================');
lines.push('-- 修复图片地址：把外链图床改回随项目发布的本地插画 /flower/xxx.jpg');
lines.push('-- 由 tools/gen_repair_goods_images.js 依据 flower_data.sql 自动生成');
lines.push('-- 幂等：可重复执行');
lines.push('-- 用法：');
lines.push('--   mysql -h127.0.0.1 -uroot -proot --default-character-set=utf8mb4 litemall < tools/repair_goods_images.sql');
lines.push('-- ============================================================');
lines.push('');

const summary = [];

TABLES.forEach(function (cfg, tableIndex) {
  const rows = section(cfg.insert);
  const parsed = [];
  for (const r of rows) {
    const id = (r[0] || '').trim();
    if (!id || !/^\d+$/.test(id)) continue;
    parsed.push({ id, fields: r });
  }
  if (!parsed.length) return;

  summary.push(cfg.table + '=' + parsed.length);
  lines.push('-- ' + (tableIndex + 1) + '. ' + cfg.table);

  cfg.columns.forEach(function (col) {
    const cases = [];
    const ids = [];
    for (const p of parsed) {
      const value = (p.fields[col.index] || '').trim();
      if (!value) continue;
      ids.push(p.id);
      cases.push("  WHEN " + p.id + " THEN '" + esc(value) + "'");
    }
    if (!ids.length) return;
    lines.push('UPDATE ' + cfg.table + ' SET ' + col.name + ' = CASE id');
    cases.forEach(function (c) { lines.push(c); });
    lines.push('  ELSE ' + col.name + ' END');
    lines.push('WHERE id IN (' + ids.join(',') + ');');
  });
  lines.push('');
});

lines.push('-- 把历史遗留的"写死端口"绝对地址改回相对路径');
lines.push("-- （后台上传图片时若对象存储地址写成 http://localhost:8080/...，而服务实际在 8081，");
lines.push('--   这些图片全部打不开，表现为「鲜花编辑里换了图，保存后还是不显示」）');
const PREFIX_FIX = [
  ['litemall_storage', 'url'],
  ['litemall_goods', 'pic_url'],
  ['litemall_goods', 'gallery'],
  ['litemall_goods_product', 'url'],
  ['litemall_ad', 'url'],
  ['litemall_brand', 'pic_url'],
  ['litemall_topic', 'pic_url'],
  ['litemall_category', 'icon_url'],
  ['litemall_category', 'pic_url'],
  ['litemall_cart', 'pic_url'],
  ['litemall_order_goods', 'pic_url']
];
PREFIX_FIX.forEach(function (item) {
  lines.push("UPDATE " + item[0] + " SET " + item[1] + " = REPLACE(REPLACE(" + item[1] +
    ", 'http://localhost:8080', ''), 'http://127.0.0.1:8080', '') WHERE " + item[1] + " LIKE '%localhost:8080%' OR " + item[1] + " LIKE '%127.0.0.1:8080%';");
});
lines.push('');
lines.push('-- 购物车、订单商品里已经保存的图片地址也一起纠正，避免历史订单仍显示空图');
lines.push("UPDATE litemall_cart c JOIN litemall_goods g ON c.goods_id = g.id SET c.pic_url = g.pic_url");
lines.push("WHERE c.pic_url IS NULL OR c.pic_url NOT LIKE '/flower/%';");
lines.push("UPDATE litemall_order_goods og JOIN litemall_goods g ON og.goods_id = g.id SET og.pic_url = g.pic_url");
lines.push("WHERE og.pic_url IS NULL OR og.pic_url NOT LIKE '/flower/%';");
lines.push('');

fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
console.log(summary.join(' '));
console.log('written: ' + outFile);
