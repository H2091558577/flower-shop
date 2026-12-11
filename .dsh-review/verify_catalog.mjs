// 模拟小程序分类页的请求序列，验证左侧树 + 右侧分页能跑通。
const B = 'http://127.0.0.1:8081/wx/';
const j = async (p) => (await fetch(B + p)).json();

const ok = (n, c, x = '') => console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  ' + x : ''}`);

// 1) 左侧树（对应 getCatalog）
const cat = await j('catalog/all');
const navList = (cat.data.categoryList || []).map((c) => ({
  id: c.id,
  name: c.name,
  children: ((cat.data.allList || {})[String(c.id)] || []).map((s) => ({ id: s.id, name: s.name })),
}));
ok('左侧树组装成功', navList.length === 8, `L1=${navList.length}`);
ok('每个大分类都带小分类', navList.every((n) => n.children.length > 0),
  `children total=${navList.reduce((s, n) => s + n.children.length, 0)}`);
console.log(`   ${navList[0].name}: ${navList[0].children.map((c) => c.name).join(' / ')}`);

// 2) 默认「全部鲜花」：不传 categoryId
const all = await j('goods/list?page=1&limit=10');
ok('全部鲜花第一页返回10条', (all.data.list || []).length === 10, `total=${all.data.total} pages=${all.data.pages}`);

// 3) 点大分类：应包含其所有子分类的花
for (const n of navList.slice(0, 3)) {
  const r = await j(`goods/list?categoryId=${n.id}&page=1&limit=10`);
  const subTotal = n.children.length; // 仅用于展示
  ok(`大分类「${n.name}」有花`, (r.data.list || []).length > 0,
    `total=${r.data.total} 子类数=${subTotal}`);
}

// 4) 点小分类：只出该子类的花
const child = navList[0].children[0];
const rc = await j(`goods/list?categoryId=${child.id}&page=1&limit=10`);
ok(`小分类「${child.name}」可筛选`, (rc.data.list || []).length > 0, `total=${rc.data.total}`);

// 5) 分页续拉（onReachBottom 的等价调用）
const p2 = await j('goods/list?page=2&limit=10');
ok('第二页与第一页不重复', (p2.data.list || [])[0]?.id !== (all.data.list || [])[0]?.id,
  `p1=${(all.data.list || [])[0]?.id} p2=${(p2.data.list || [])[0]?.id}`);
ok('页码字段可用于判断 finished', p2.data.page === 2 && p2.data.pages > 1, `page=${p2.data.page} pages=${p2.data.pages}`);

// 6) 卡片渲染所需字段齐全
const g = (all.data.list || [])[0] || {};
const need = ['id', 'name', 'brief', 'picUrl', 'retailPrice', 'counterPrice', 'isNew', 'isHot'];
ok('卡片字段齐全', need.every((k) => k in g), need.filter((k) => !(k in g)).join(',') || 'all present');
