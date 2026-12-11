/* ============================================================
   鲜花图片爬虫（第一步：按名字搜索 + 下载原图）

   做什么：
     1. 从运行中的后端读取鲜花 / 轮播 / 品牌 / 专题的**名字**；
     2. 按名字推出"花材关键词"，用 360 图片搜索找图（Bing 会被限流，只作兜底）；
     3. **按结果标题做相关性过滤** + 排除图标/边框/素材等非实拍照（很关键：
        搜"香槟玫瑰花束"会搜出一堆香槟酒，必须用"玫瑰"过滤掉）；
     4. 下载候选原图到 tools/crawl_raw/，校验确实是 JPEG/PNG、尺寸够大、比例合适；
     5. 结果写 tools/crawl_manifest.json，交给 fetch_flower_images.ps1
        裁剪缩放，覆盖到 backend/.../static/flower/ 下。

   用法：
     node tools/crawl_flower_images.js                          # 爬全部
     node tools/crawl_flower_images.js --only goods             # 只爬鲜花
     node tools/crawl_flower_images.js --retry                  # 只补爬没爬满的
     node tools/crawl_flower_images.js --force --only goods     # 重新爬（覆盖已有）
     node tools/crawl_flower_images.js --limit 3                # 只爬前 3 个（调试用）
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const BASE = process.env.LITEMALL_BASE || 'http://127.0.0.1:8081';
const RAW_DIR = path.join(__dirname, 'crawl_raw');
const MANIFEST = path.join(__dirname, 'crawl_manifest.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

/* ---------------------------------------------------------- 名字 -> 搜索词 + 相关性关键词 */
const GOODS_RULES = [
  { re: /永生花音乐盒/, q: ['永生花音乐盒', '永生花 音乐盒 礼物'], kw: ['永生花', '音乐盒'] },
  { re: /永生花玻璃罩/, q: ['永生花玻璃罩', '永生花 玻璃罩 玫瑰'], kw: ['永生花', '玻璃罩'] },
  { re: /永生玫瑰/, q: ['永生玫瑰花礼盒', '永生玫瑰花'], kw: ['永生花', '永生玫瑰'] },
  { re: /多肉拼盘/, q: ['多肉植物组合盆栽', '多肉拼盘'], kw: ['多肉'] },
  { re: /多肉礼盒/, q: ['多肉盆栽礼盒', '多肉组合盆栽'], kw: ['多肉'] },
  { re: /龟背竹/, q: ['龟背竹盆栽', '龟背竹'], kw: ['龟背竹'] },
  { re: /琴叶榕/, q: ['琴叶榕盆栽', '琴叶榕'], kw: ['琴叶榕'] },
  { re: /开业花篮/, q: ['开业花篮'], kw: ['花篮'] },
  { re: /庆典花篮/, q: ['庆典花篮'], kw: ['花篮'] },
  { re: /婚礼拱门/, q: ['婚礼花艺拱门', '婚礼 花门 鲜花'], kw: ['拱门', '花门', '婚礼'] },
  { re: /婚礼桌花/, q: ['婚礼桌花', '婚宴桌花 鲜花'], kw: ['桌花', '婚礼'] },
  { re: /手捧花/, q: ['新娘手捧花', '手捧花 鲜花'], kw: ['手捧花', '捧花'] },
  { re: /向日葵/, q: ['向日葵花束'], kw: ['向日葵'] },
  { re: /康乃馨/, q: ['康乃馨花束'], kw: ['康乃馨'] },
  { re: /母亲节|妈妈我爱你|感恩母亲/, q: ['母亲节康乃馨花束', '母亲节花束'], kw: ['康乃馨', '母亲节'] },
  { re: /教师节|桃李/, q: ['教师节花束', '教师节鲜花花束'], kw: ['教师节', '花束'] },
  { re: /情人节/, q: ['情人节玫瑰花束', '情人节花束'], kw: ['情人节', '玫瑰'] },
  { re: /求婚/, q: ['求婚花束 玫瑰', '求婚鲜花'], kw: ['求婚', '玫瑰'] },
  { re: /小熊|汪汪|萌宠|乐园/, q: ['卡通玩偶花束', '娃娃花束 鲜花'], kw: ['卡通', '玩偶', '娃娃', '花束'] },
  { re: /满天星/, q: ['满天星花束'], kw: ['满天星', '花束'] },
  { re: /百合.*(礼盒|花盒)/, q: ['百合花束 礼盒', '白百合花束 鲜花'], kw: ['百合'] },
  { re: /花盒|礼盒/, q: ['玫瑰花盒 鲜花', '鲜花礼盒 玫瑰'], kw: ['花盒', '礼盒', '玫瑰'] },
  { re: /香槟/, q: ['香槟玫瑰花束', '香槟色玫瑰 花束'], kw: ['玫瑰'] },
  { re: /粉玫瑰/, q: ['粉玫瑰花束', '33枝粉玫瑰花束'], kw: ['玫瑰'] },
  { re: /红玫瑰/, q: ['红玫瑰花束'], kw: ['玫瑰'] },
  { re: /百合/, q: ['百合花束', '百合花盒 鲜花'], kw: ['百合'] },
  { re: /生日/, q: ['生日花束', '生日鲜花花束'], kw: ['花束', '生日'] }
];

/* 结果里必须出现"花"相关词 */
const FLOWER_WORDS = ['玫瑰', '百合', '康乃馨', '向日葵', '满天星', '花束', '鲜花', '花盒',
  '花篮', '手捧', '桌花', '拱门', '花门', '永生花', '多肉', '绿植', '龟背竹', '琴叶榕', '盆栽',
  '花艺', '花店', '插花', 'flowers', 'flower', 'bouquet', 'rose', 'lily', 'carnation'];

/* 不要的东西：图标 / 边框 / 素材 / 线稿之类 */
const BAD_WORDS = ['图标', '边框', '矢量', '剪贴', '简笔', '素材', '模板', '表情', '壁纸',
  '线稿', '涂色', '贴纸', '透明背景', 'png', 'ppt', 'logo', '水印', '海报', '广告',
  '课程', '培训', '招聘', '学校', '课堂', '教室', '背景图', '头像', '地图', '新闻'];

function goodsRule(name) {
  for (const r of GOODS_RULES) {
    if (r.re.test(name)) return r;
  }
  return { q: [name + ' 鲜花'], kw: ['花'] };
}

function adTarget(name) {
  if (/速递|送达/.test(name)) return { q: ['鲜花花束 花店', '鲜花配送'], kw: ['花'] };
  if (/生日/.test(name)) return { q: ['生日花束 花店', '生日鲜花'], kw: ['花'] };
  if (/爱情|表白/.test(name)) return { q: ['玫瑰花束 表白', '红玫瑰花束'], kw: ['玫瑰', '花'] };
  if (/课堂|花艺/.test(name)) return { q: ['花艺师 插花', '花店 插花'], kw: ['花'] };
  return { q: [name + ' 鲜花'], kw: ['花'] };
}

function brandTarget(name, id) {
  const qs = [
    ['花店 门面 鲜花', '花店 装修 鲜花'],
    ['花艺工作室 鲜花', '花店 鲜花 陈列'],
    ['花店 鲜花 陈列', '花店 内景 鲜花'],
    ['花店 橱窗 鲜花', '花店 鲜花']
  ];
  return { q: qs[(id - 1) % qs.length], kw: ['花'] };
}

function topicTarget(title) {
  if (/情人节/.test(title)) return { q: ['情人节玫瑰花束', '情人节鲜花'], kw: ['玫瑰', '花'] };
  if (/生日/.test(title)) return { q: ['生日花束', '生日鲜花'], kw: ['花'] };
  if (/养护|花瓶/.test(title)) return { q: ['鲜花 插花 花瓶', '鲜花养护 花瓶'], kw: ['花'] };
  return { q: [title + ' 鲜花'], kw: ['花'] };
}

/* 每类图片的宽高比偏好 */
const RATIO_PREF = {
  goods: [0.7, 1.45],
  ad: [1.5, 3.2],
  brand: [0.85, 1.8],
  topic: [0.6, 1.25]
};

/* ---------------------------------------------------------- 工具 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decodeEntities(s) {
  return String(s)
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/** 360 图片搜索：返回 [{ url, title, w, h }] */
async function search360(query, pages) {
  const out = [];
  for (let i = 0; i < pages; i++) {
    const url = 'https://image.so.com/j?q=' + encodeURIComponent(query) + '&src=srp&sn=' + (i * 30) + '&pn=30';
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(20000),
        headers: { 'User-Agent': UA, 'Referer': 'https://image.so.com/', 'Accept': 'application/json' }
      });
      if (!res.ok) continue;
      const j = await res.json();
      (j.list || []).forEach((item) => {
        const u = item.thumb || item.img;
        if (!u || !/^https?:\/\//i.test(u)) return;
        out.push({
          url: u,
          title: item.title || '',
          w: Number(item.width) || 0,
          h: Number(item.height) || 0
        });
      });
    } catch (e) { /* 忽略单页失败 */ }
    await sleep(700);
  }
  return out;
}

/** Bing 兜底 */
async function searchBing(query) {
  const out = [];
  try {
    const url = 'https://www.bing.com/images/search?q=' + encodeURIComponent(query) +
      '&first=1&count=60&qft=%2Bfilterui%3Aimagesize-large';
    const res = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' }
    });
    if (!res.ok) return out;
    const html = await res.text();
    const re = /class="iusc"[^>]*?m="(\{[^"]*?\})"/g;
    let m = null;
    while ((m = re.exec(html)) !== null) {
      let o = null;
      try {
        o = JSON.parse(decodeEntities(m[1]));
      } catch (e) { continue; }
      if (!o.murl) continue;
      out.push({ url: o.murl, title: (o.t || '') + ' ' + (o.purl || ''), w: 0, h: 0 });
    }
  } catch (e) { /* ignore */ }
  return out;
}

/** 相关性：标题必须有关键词 + 花相关词，且不含黑名单词 */
function relevant(item, keywords) {
  const title = item.title || '';
  if (!title) return false;
  if (BAD_WORDS.some((k) => title.toLowerCase().indexOf(k) >= 0)) return false;
  const hasTarget = keywords.some((k) => title.indexOf(k) >= 0);
  const hasFlower = FLOWER_WORDS.some((k) => title.toLowerCase().indexOf(k.toLowerCase()) >= 0);
  return hasTarget && hasFlower;
}

/* 嗅探 JPEG / PNG 尺寸 */
function imageInfo(buf) {
  if (buf.length < 24) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { type: 'png', w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let off = 2;
    while (off + 9 < buf.length) {
      if (buf[off] !== 0xff) { off++; continue; }
      const marker = buf[off + 1];
      const len = buf.readUInt16BE(off + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { type: 'jpg', w: buf.readUInt16BE(off + 7), h: buf.readUInt16BE(off + 5) };
      }
      off += 2 + len;
    }
  }
  return null;
}

async function download(url, dest) {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: {
        'User-Agent': UA,
        'Referer': 'https://image.so.com/',
        'Accept': 'image/*,*/*;q=0.8'
      },
      redirect: 'follow'
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 20 * 1024 || buf.length > 12 * 1024 * 1024) return null;
    const info = imageInfo(buf);
    if (!info) return null;
    fs.writeFileSync(dest, buf);
    return { ...info, bytes: buf.length, url };
  } catch (e) {
    return null;
  }
}

async function fetchJson(url) {
  const res = await fetch(BASE + url);
  return res.json();
}

/* ---------------------------------------------------------- 主流程 */
async function main() {
  const argv = process.argv.slice(2);
  const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : 'all';
  const retry = argv.includes('--retry');
  const force = argv.includes('--force');
  const maxArgIdx = argv.indexOf('--max');
  const maxPerTarget = maxArgIdx >= 0 ? Number(argv[maxArgIdx + 1]) : 5;
  const limitIdx = argv.indexOf('--limit');
  const targetLimit = limitIdx >= 0 ? Number(argv[limitIdx + 1]) : 0;
  /* --ids 3,13 只重爬指定的鲜花（配合 --force 使用） */
  const idsIdx = argv.indexOf('--ids');
  const idFilter = idsIdx >= 0 ? String(argv[idsIdx + 1]).split(',').map((s) => Number(s.trim())) : null;

  if (!fs.existsSync(RAW_DIR)) fs.mkdirSync(RAW_DIR, { recursive: true });

  const targets = [];

  if (only === 'all' || only === 'goods') {
    const list = [];
    for (let p = 1; p <= 5; p++) {
      const j = await fetchJson('/wx/goods/list?page=' + p + '&limit=12');
      (j.data.list || []).forEach((g) => list.push(g));
    }
    targets.push(...list.map((g) => {
      const rule = goodsRule(g.name);
      return {
        kind: 'goods',
        id: g.id,
        name: g.name,
        queries: rule.q,
        keywords: rule.kw,
        count: 3,
        dests: [
          'goods_' + String(g.id).padStart(3, '0') + '.jpg',
          'goods_' + String(g.id).padStart(3, '0') + '_b.jpg',
          'goods_' + String(g.id).padStart(3, '0') + '_c.jpg'
        ]
      };
    }));
  }

  if (only === 'all' || only === 'ad') {
    const home = await fetchJson('/wx/home/index');
    (home.data.banner || []).forEach((b) => {
      const t = adTarget(b.name);
      targets.push({ kind: 'ad', id: b.id, name: b.name, queries: t.q, keywords: t.kw, count: 1, dests: ['banner_' + b.id + '.jpg'] });
    });
    (home.data.brandList || []).forEach((b) => {
      const t = brandTarget(b.name, b.id);
      targets.push({ kind: 'brand', id: b.id, name: b.name, queries: t.q, keywords: t.kw, count: 1, dests: ['brand_' + b.id + '.jpg'] });
    });
    (home.data.topicList || []).forEach((t0) => {
      const t = topicTarget(t0.title);
      targets.push({ kind: 'topic', id: t0.id, name: t0.title, queries: t.q, keywords: t.kw, count: 1, dests: ['topic_' + t0.id + '.jpg'] });
    });
  }

  const workTargets0 = idFilter
    ? targets.filter((t) => idFilter.indexOf(t.id) >= 0)
    : (targetLimit > 0 ? targets.slice(0, targetLimit) : targets);
  const workTargets = workTargets0;
  console.log('targets=' + workTargets.length + (force ? '（--force 重新爬）' : ''));

  const manifest = [];
  let ok = 0;
  let fail = 0;
  const usedUrls = new Set();

  let prevByKey = new Map();
  if (fs.existsSync(MANIFEST)) {
    const prev = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    prevByKey = new Map(prev.map((m) => [m.kind + '#' + m.id, m]));
  }

  for (let ti = 0; ti < workTargets.length; ti++) {
    const t = workTargets[ti];
    const need = t.count;
    const pref = RATIO_PREF[t.kind] || [0.5, 2.0];
    const prev = prevByKey.get(t.kind + '#' + t.id);
    const picked = (!force && retry && prev)
      ? prev.files.filter((f) => fs.existsSync(path.join(RAW_DIR, f.file)))
      : [];
    picked.forEach((f) => usedUrls.add(f.url));

    if (!force && picked.length >= need) {
      ok++;
      manifest.push({ ...t, files: picked });
      continue;
    }

    const minSide = t.kind === 'goods' ? 500 : 640;
    const candidates = [];
    for (const q of t.queries) {
      if (candidates.length >= need * 10) break;
      let results = await search360(q, 2);
      if (results.length === 0) {
        results = await searchBing(q);
      }
      const good = results.filter((r) => relevant(r, t.keywords) && !usedUrls.has(r.url) &&
        (!r.w || (r.w >= minSide && r.h >= minSide)));
      console.log(`  [${ti + 1}/${workTargets.length}] ${t.kind}#${t.id} ${t.name} -> 「${q}」 结果 ${results.length}，可用 ${good.length}` +
        (picked.length ? `（已有 ${picked.length}）` : ''));
      const step = Math.max(1, Math.floor(good.length / (need * 8)));
      for (let i = 0; i < good.length; i += step) candidates.push(good[i]);
      await sleep(700);
    }

    for (const strict of [true, false]) {
      for (let ci = 0; ci < candidates.length && picked.length < need && picked.length < maxPerTarget; ci++) {
        const cand = candidates[ci];
        if (usedUrls.has(cand.url)) continue;
        const destName = t.kind + '_' + t.id + '_' + (picked.length + 1) + (cand.url.toLowerCase().includes('.png') ? '.png' : '.jpg');
        const dest = path.join(RAW_DIR, destName);
        const info = await download(cand.url, dest);
        if (!info) continue;
        if (info.w < minSide || info.h < minSide) { fs.unlinkSync(dest); continue; }
        const ratio = info.w / info.h;
        if (strict && (ratio < pref[0] || ratio > pref[1])) { fs.unlinkSync(dest); continue; }
        if (t.kind === 'goods' && (ratio < 0.55 || ratio > 1.9)) { fs.unlinkSync(dest); continue; }
        picked.push({ file: destName, w: info.w, h: info.h, bytes: info.bytes, url: cand.url, title: cand.title });
        usedUrls.add(cand.url);
        console.log(`      + ${destName} ${info.w}x${info.h} ${Math.round(info.bytes / 1024)}KB  ${(cand.title || '').slice(0, 34)}`);
      }
      if (picked.length >= need) break;
    }

    if (!force && picked.length >= need) {
      ok++;
    } else {
      fail++;
      console.log('      ! 只拿到 ' + picked.length + '/' + need + ' 张');
    }
    manifest.push({ ...t, files: picked });
  }

  /* 局部爬取（--ids / --limit）时，把本次没处理的旧清单合并回来 */
  const merged = [];
  const seen = new Set(manifest.map((m) => m.kind + '#' + m.id));
  manifest.forEach((m) => merged.push(m));
  prevByKey.forEach((m, key) => {
    if (!seen.has(key)) {
      merged.push(m);
    }
  });
  merged.sort((a, b) => a.kind.localeCompare(b.kind) || a.id - b.id);

  fs.writeFileSync(MANIFEST, JSON.stringify(merged, null, 2), 'utf8');
  console.log('\n完成：' + ok + ' 个目标取满，' + fail + ' 个不足；清单 -> ' + MANIFEST);
}

main().catch((e) => { console.error('FAILED: ' + e.message); process.exit(1); });
