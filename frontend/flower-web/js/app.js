/* ============================================================
   花语鲜花商城 · 网页版客户端（原生 JS 单页应用，无需构建）
   鲜花订购与管理系统 —— 用户端网页版
   功能：首页 / 鲜花分类 / 搜索 / 详情 / 购物车 / 结算下单 /
        订单管理 / 收货地址 / 优惠券 / 会员中心
   ============================================================ */
(function () {
  'use strict';

  var API = window.API;

  /* ---------------------------------------------------------- 基础工具 */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(v) { return Number(v || 0).toFixed(2); }
  function img(url, fallback) {
    return esc(url || fallback || '/flower/goods_001.jpg');
  }

  var FALLBACK_IMG = '/flower/goods_001.jpg';

  /* 鲜花图片统一出口：外链图片失效、数据库图片路径变动时自动退回本地插画，
     避免详情页 / 购物车 / 订单里出现空白图片框 */
  function imgTag(url, alt, cls, fallback) {
    var src = img(url, fallback || FALLBACK_IMG);
    return '<img'
      + (cls ? ' class="' + cls + '"' : '')
      + ' src="' + src + '" alt="' + esc(alt || '') + '"'
      + ' onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'">';
  }

  /* 手机号：1 开头的 11 位数字，第 2 位 3-9（与后端校验保持一致） */
  function isMobile(v) { return /^1[3-9]\d{9}$/.test(String(v || '').trim()); }

  /* 兼容各浏览器解析后端返回的 "yyyy-MM-dd HH:mm:ss" */
  function toDate(s) {
    if (!s) return null;
    var d = new Date(String(s).replace(/-/g, '/'));
    return isNaN(d.getTime()) ? null : d;
  }

  /* gallery / specifications 这类字段，后端既可能返回 JSON 字符串，
     也可能（经过类型处理器后）直接返回数组，这里统一成数组 */
  function jsonArray(v) {
    if (Array.isArray(v)) return v.slice();
    if (!v) return [];
    try {
      var arr = JSON.parse(v);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function specText(v) {
    return jsonArray(v).join(' / ');
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2000);
  }

  function go(hash) {
    if (location.hash === hash) {
      route();
    } else {
      location.hash = hash;
    }
  }

  function needLogin() {
    if (API.token.get()) return false;
    toast('请先登录');
    go('#/login?redirect=' + encodeURIComponent(location.hash || '#/'));
    return true;
  }

  /* token 过期（errno 501）时的统一善后：
     以前各页面 catch 到 unlogin 直接 return，页面永远停在「花艺师正在准备…」，
     既不提示也不跳登录页，用户以为网站卡死。 */
  function unloginToLogin() {
    API.token.set('', null);
    state.cartCount = 0;
    state.checkout = null;
    state.detail = null;
    state.groupon = null;
    renderShell();
    toast('登录已过期，请重新登录');
    go('#/login?redirect=' + encodeURIComponent(location.hash || '#/'));
  }

  function parseHash() {
    var raw = (location.hash || '#/').replace(/^#/, '');
    var idx = raw.indexOf('?');
    var path = idx >= 0 ? raw.slice(0, idx) : raw;
    var query = {};
    if (idx >= 0) {
      raw.slice(idx + 1).split('&').forEach(function (kv) {
        if (!kv) return;
        var p = kv.split('=');
        query[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
      });
    }
    if (!path) path = '/';
    return { path: path, query: query };
  }

  function loading() { $('#main').innerHTML = '<div class="loading">花艺师正在准备…</div>'; }
  function empty(text, extra) {
    return '<div class="empty">' + esc(text) + (extra || '') + '</div>';
  }

  var state = {
    cartCount: 0,
    catalogAll: null,
    checkout: null,
    detail: null,
    heroTotal: 0,
    loginRedirect: '#/',
    /* 地址表单当前选中的省 / 市 / 区县编码（6 位） */
    addrRegion: { province: '', city: '', county: '' },
    /* 拼团下单上下文：从「去开团 / 去参团」进入结算页时带上规则与团ID */
    groupon: null,
    /* 团购规则缓存：拼团弹层按 rulesId 反查成团人数与立减金额 */
    grouponRules: null,
    /* 正在拼团的团缓存：拼团弹层按团ID反查已有几人 */
    grouponTeams: null,
    /* 评价弹层当前选中的星级 */
    commentStar: 5
  };

  /* ---------------------------------------------------------- 顶栏 / 底部导航 */
  function renderShell() {
    var user = API.token.user();
    /* 搜索框关键词直接从当前地址取。
       以前读的是 state.keyword，但全文件从来没有人给它赋过值，
       导致搜索出结果后搜索框永远是空的（每次重渲染都会被清空）。 */
    var hk = parseHash();
    var keyword = (hk.path === '/goods' && hk.query.keyword) ? hk.query.keyword : '';
    $('#header').innerHTML = ''
      + '<div class="header-inner">'
      + '  <a class="logo" href="#/">'
      + '    <img src="/flower/logo.png" alt="花语鲜花商城">'
      + '    <div><div class="name">花语鲜花商城</div><div class="slogan">鲜花订购与管理系统</div></div>'
      + '  </a>'
      + '  <nav class="header-nav">'
      + '    <a href="#/" data-nav="/">首页</a>'
      + '    <a href="#/goods" data-nav="/goods">全部鲜花</a>'
      + '    <a href="#/groupon" data-nav="/groupon">拼团专区</a>'
      + '    <a href="#/coupon" data-nav="/coupon">优惠券</a>'
      + '    <a href="#/about" data-nav="/about">花店介绍</a>'
      + '  </nav>'
      + '  <form class="header-search" data-act="search-form">'
      + '    <input name="keyword" type="search" placeholder="搜索玫瑰 / 百合 / 生日花束…" value="' + esc(keyword) + '">'
      + '    <button type="submit">搜索</button>'
      + '  </form>'
      + '  <div class="header-actions">'
      + '    <a href="#/cart"><span>🛒</span><span class="text">购物车</span><span class="badge" id="cart-badge" hidden>0</span></a>'
      + (user
        ? '<a href="#/me"><span>👤</span><span class="text">' + esc(user.nickName || '我的') + '</span></a>'
        : '<a href="#/login"><span>👤</span><span class="text">登录</span></a>')
      + '  </div>'
      + '</div>';

    $('#mobile-nav').innerHTML = ''
      + '<a href="#/" data-nav="/"><span class="ico">🏠</span>首页</a>'
      + '<a href="#/goods" data-nav="/goods"><span class="ico">💐</span>分类</a>'
      + '<a href="#/cart" data-nav="/cart"><span class="ico">🛒</span>购物车</a>'
      + '<a href="#/orders" data-nav="/orders"><span class="ico">📦</span>订单</a>'
      + '<a href="#/me" data-nav="/me"><span class="ico">👤</span>我的</a>';

    updateBadge();
  }

  function updateBadge() {
    var b = $('#cart-badge');
    if (!b) return;
    if (state.cartCount > 0) {
      b.hidden = false;
      b.textContent = state.cartCount > 99 ? '99+' : state.cartCount;
    } else {
      b.hidden = true;
    }
  }

  function syncCart() {
    if (!API.token.get()) { state.cartCount = 0; updateBadge(); return Promise.resolve(); }
    return API.cartCount().then(function (n) {
      state.cartCount = Number(n || 0);
      updateBadge();
    }).catch(function () { /* 未登录或接口异常时忽略 */ });
  }

  function markNav(path) {
    $$('[data-nav]').forEach(function (a) {
      var target = a.getAttribute('data-nav');
      var on = (target === '/')
        ? (path === '/')
        : (path === target || path.indexOf(target + '/') === 0);
      a.classList.toggle('on', on);
      a.classList.toggle('active', on && !!a.parentNode.classList.contains('header-nav'));
    });
  }

  /* ---------------------------------------------------------- 通用片段 */
  function goodsCard(g) {
    return ''
      + '<a class="goods-card" href="#/detail/' + g.id + '">'
      + '  <div class="thumb">'
      + imgTag(g.picUrl, g.name)
      + (g.isNew ? '<span class="tag">新花</span>' : (g.isHot ? '<span class="tag">热销</span>' : ''))
      + '  </div>'
      + '  <div class="body">'
      + '    <div class="title">' + esc(g.name) + '</div>'
      + '    <div class="brief">' + esc(g.brief || '') + '</div>'
      + '    <div class="price-row">'
      + '      <span class="price"><small>¥</small>' + money(g.retailPrice) + '</span>'
      + (Number(g.counterPrice) > Number(g.retailPrice)
        ? '<span class="origin">¥' + money(g.counterPrice) + '</span>' : '')
      + '    </div>'
      + '  </div>'
      + '</a>';
  }

  function goodsGrid(list) {
    if (!list || !list.length) return empty('暂无鲜花，换个类目看看吧～');
    return '<div class="goods-grid">' + list.map(goodsCard).join('') + '</div>';
  }

  function sectionHead(title, sub, moreText, moreHref) {
    return '<div class="section-head"><h2>' + esc(title) + '</h2>'
      + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '')
      + (moreHref ? '<a class="more" href="' + moreHref + '">' + esc(moreText || '查看更多') + ' →</a>' : '')
      + '</div>';
  }

  /* ---------------------------------------------------------- 首页 */
  var heroTimer = null;
  var heroIndex = 0;

  function viewHome() {
    loading();
    var seq = routeSeq;
    return API.home().then(function (d) {
      var banners = d.banner || [];
      var channels = d.channel || [];
      var coupons = d.couponList || [];
      var hot = d.hotGoodsList || [];
      var news = d.newGoodsList || [];
      var grouponRules = d.grouponList || [];
      var brands = d.brandList || [];
      var topics = d.topicList || [];
      var floors = d.floorGoodsList || [];

      var html = '';
      /* 轮播：点圆点 / 左右箭头 / 手机上左右滑动都能切换，悬停时暂停自动播放 */
      html += '<div class="hero" id="hero">';
      banners.forEach(function (b, i) {
        html += '<a class="hero-slide' + (i === 0 ? ' active' : '') + '" href="' + (b.link ? '#/detail/' + b.link : '#/goods') + '">'
          + '<img src="' + img(b.url) + '" alt="' + esc(b.name) + '"></a>';
      });
      if (banners.length > 1) {
        html += '<button class="hero-arrow prev" type="button" data-act="hero-prev" aria-label="上一张">‹</button>'
          + '<button class="hero-arrow next" type="button" data-act="hero-next" aria-label="下一张">›</button>';
      }
      html += '<div class="hero-dots">' + banners.map(function (b, i) {
        return '<span class="' + (i === 0 ? 'on' : '') + '" data-act="hero-dot" data-i="' + i + '" title="' + esc(b.name) + '"></span>';
      }).join('') + '</div></div>';

      /* 配送承诺：4 项平铺整行（原来是 8 列栅格，4 项只占左边一半） */
      html += '<div class="channels channels-4" style="margin-top:16px">';
      html += '<div class="channel"><img src="/flower/icon_1.png" alt=""><span>同城2小时达</span></div>';
      html += '<div class="channel"><img src="/flower/icon_2.png" alt=""><span>花材当日直采</span></div>';
      html += '<div class="channel"><img src="/flower/icon_3.png" alt=""><span>花艺师手作</span></div>';
      html += '<div class="channel"><img src="/flower/icon_4.png" alt=""><span>免费贺卡</span></div>';
      html += '</div>';

      /* 类目入口 */
      html += '<div class="section">' + sectionHead('鲜花分类', '按花材与场景挑选') ;
      html += '<div class="channels">' + channels.map(function (c) {
        return '<a class="channel" href="#/goods?categoryId=' + c.id + '">'
          + '<img src="' + img(c.iconUrl, '/flower/icon_1.png') + '" alt="' + esc(c.name) + '">'
          + '<span>' + esc(c.name) + '</span></a>';
      }).join('') + '</div></div>';

      /* 优惠券 */
      if (coupons.length) {
        html += '<div class="section">' + sectionHead('领券中心', '领取后下单立减', '全部优惠券', '#/coupon');
        html += '<div class="coupon-strip">' + coupons.map(function (c) {
          return '<div class="coupon-card">'
            + '<div class="amount">' + money(c.discount) + '<small>元</small></div>'
            + '<div class="info"><b>' + esc(c.name) + '</b><span>满 ' + money(c.min) + ' 元可用 · ' + esc(c.tag || '') + '</span></div>'
            + '<button data-act="receive-coupon" data-id="' + c.id + '">领取</button>'
            + '</div>';
        }).join('') + '</div></div>';
      }

      /* 人气推荐 */
      if (hot.length) {
        html += '<div class="section">' + sectionHead('人气鲜花', '花友回购榜', '更多热销', '#/goods?isHot=1');
        html += goodsGrid(hot.slice(0, 8)) + '</div>';
      }

      /* 新品 */
      if (news.length) {
        html += '<div class="section">' + sectionHead('本周新花', '每周一上新', '更多新品', '#/goods?isNew=1');
        html += goodsGrid(news.slice(0, 8)) + '</div>';
      }

      /* 拼团专区：首页直接露出可拼的鲜花（进行中的团在拼团页展示） */
      if (grouponRules.length) {
        html += '<div class="section">' + sectionHead('鲜花拼团', '凑满人数即成团，超时自动退款', '去拼团专区', '#/groupon');
        html += '<div class="groupon-grid">' + grouponRules.slice(0, 4).map(grouponCard).join('') + '</div></div>';
      }

      /* 花艺品牌 */
      if (brands.length) {
        html += '<div class="section">' + sectionHead('花艺品牌', '城中花坊联合出品');
        html += '<div class="brand-grid">' + brands.map(function (b) {
          return '<a class="brand-card" href="#/goods?brandId=' + b.id + '">'
            + '<img src="' + img(b.picUrl, '/flower/brand_1.jpg') + '" alt="' + esc(b.name) + '">'
            + '<b>' + esc(b.name) + '</b><span>' + esc(b.desc || '') + '</span>'
            + '<span class="floor">¥' + money(b.floorPrice) + ' 起</span></a>';
        }).join('') + '</div></div>';
      }

      /* 专题 */
      if (topics.length) {
        html += '<div class="section">' + sectionHead('花艺专题', '送给对的人');
        html += '<div class="topic-grid">' + topics.map(function (t) {
          return '<a class="topic-card" href="#/topic/' + t.id + '">'
            + '<img src="' + img(t.picUrl, '/flower/topic_1.jpg') + '" alt="' + esc(t.title) + '">'
            + '<div class="cap"><b>' + esc(t.title) + '</b><span>' + esc(t.subtitle || '') + '</span></div></a>';
        }).join('') + '</div></div>';
      }

      /* 分类楼层 */
      floors.forEach(function (f) {
        if (!f.goodsList || !f.goodsList.length) return;
        html += '<div class="section">' + sectionHead(f.name, '', '查看全部', '#/goods?categoryId=' + f.id);
        html += goodsGrid(f.goodsList.slice(0, 4)) + '</div>';
      });

      if (seq !== routeSeq) return;   /* 页面已切走，丢弃这次的慢响应 */
      $('#main').innerHTML = html;
      heroIndex = 0;
      startHero(banners.length);
      bindHero();
    }).catch(function (e) {
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('首页加载失败：' + e.message);
    });
  }

  /* 自动播放：每 4 秒切下一张（由 heroIndex 统一记录当前位置） */
  function startHero(total) {
    clearInterval(heroTimer);
    state.heroTotal = total || 0;
    if (state.heroTotal <= 1) return;
    heroTimer = setInterval(function () { heroGo(heroIndex + 1); }, 4000);
  }

  /* 切换到第 i 张（i 会自动取模，支持前后越界） */
  function heroGo(i) {
    var total = state.heroTotal || $$('.hero-slide').length;
    if (!total) return heroIndex;
    heroIndex = ((i % total) + total) % total;
    heroDot(heroIndex);
    return heroIndex;
  }

  function heroDot(i) {
    $$('.hero-slide').forEach(function (el, k) { el.classList.toggle('active', k === i); });
    $$('.hero-dots span').forEach(function (el, k) { el.classList.toggle('on', k === i); });
  }

  /* 悬停暂停 + 手机端左右滑动切换 */
  function bindHero() {
    var hero = $('#hero');
    if (!hero) return;
    hero.addEventListener('mouseenter', function () { clearInterval(heroTimer); });
    hero.addEventListener('mouseleave', function () { startHero(state.heroTotal || 0); });

    var startX = 0;
    var startY = 0;
    hero.addEventListener('touchstart', function (e) {
      if (!e.touches || !e.touches.length) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      clearInterval(heroTimer);
    }, { passive: true });
    hero.addEventListener('touchend', function (e) {
      var t = (e.changedTouches && e.changedTouches[0]) || null;
      if (!t) return;
      var dx = t.clientX - startX;
      var dy = t.clientY - startY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        heroGo(heroIndex + (dx < 0 ? 1 : -1));
      }
      startHero(state.heroTotal || 0);
    }, { passive: true });
  }

  /* ---------------------------------------------------------- 鲜花列表 / 分类 */
  function loadCatalogAll() {
    if (state.catalogAll) return Promise.resolve(state.catalogAll);
    return API.catalogAll().then(function (d) {
      state.catalogAll = d;
      return d;
    }).catch(function () { return {}; });
  }

  function viewGoodsList(q) {
    loading();
    var seq = routeSeq;
    var page = Number(q.page || 1);
    var params = {
      categoryId: q.categoryId || '',
      brandId: q.brandId || '',
      keyword: q.keyword || '',
      isNew: q.isNew || '',
      isHot: q.isHot || '',
      page: page,
      limit: 12,
      sort: q.sort || 'default',
      order: q.order || 'desc'
    };
    /* 后端排序只接受数据库字段（add_time / retail_price），综合排序时不传参 */
    if (!params.sort || params.sort === 'default') {
      delete params.sort;
      delete params.order;
    }

    return Promise.all([loadCatalogAll(), API.goodsList(params)]).then(function (res) {
      var all = res[0] || {};
      var data = res[1] || {};
      var list = data.list || [];
      var total = data.total || 0;
      var pages = data.pages || 1;
      var l1List = (all.categoryList || []);
      var allList = (all.allList || {});
      var currentIds = {}; /* L1/L2 选中态 */
      if (params.categoryId) currentIds[String(params.categoryId)] = true;
      /* 若选中的是二级类目，其父类目也高亮 */
      l1List.forEach(function (c1) {
        var children = allList[String(c1.id)] || [];
        children.forEach(function (c2) { if (String(c2.id) === String(params.categoryId)) currentIds[String(c1.id)] = true; });
      });

      var html = '';
      html += '<div class="crumb"><a href="#/">首页</a> / ' + (params.keyword ? '搜索：' + esc(params.keyword) : (params.isNew ? '新品首发' : (params.isHot ? '人气鲜花' : '全部鲜花'))) + '</div>';
      html += '<div class="list-layout">';

      /* 左侧分类 */
      html += '<aside class="side-card"><h3>鲜花类目</h3>';
      html += '<div class="side-group"><a href="#/goods" class="' + (!params.categoryId && !params.isNew && !params.isHot && !params.keyword ? 'on' : '') + '">全部鲜花</a></div>';
      l1List.forEach(function (c1) {
        var children = allList[String(c1.id)] || [];
        var on = !!currentIds[String(c1.id)];
        html += '<div class="side-group">'
          + '<a class="' + (on ? 'on' : '') + '" href="#/goods?categoryId=' + c1.id + '">' + esc(c1.name) + '</a>'
          + (children.length ? '<div class="children">' + children.map(function (c2) {
            return '<a class="' + (String(c2.id) === String(params.categoryId) ? 'on' : '') + '" href="#/goods?categoryId=' + c2.id + '">' + esc(c2.name) + '</a>';
          }).join('') + '</div>' : '')
          + '</div>';
      });
      html += '<div class="side-group"><a class="' + (params.isNew ? 'on' : '') + '" href="#/goods?isNew=1">新品首发</a>'
        + '<a class="' + (params.isHot ? 'on' : '') + '" href="#/goods?isHot=1">人气热销</a></div>';
      html += '</aside>';

      /* 右侧列表 */
      html += '<section>';
      html += '<div class="list-toolbar">';
      var sorts = [
        { k: 'default', t: '综合排序' },
        { k: 'retail_price', o: 'asc', t: '价格从低到高' },
        { k: 'retail_price', o: 'desc', t: '价格从高到低' },
        { k: 'add_time', o: 'desc', t: '最新上架' }
      ];
      sorts.forEach(function (s) {
        var on = (params.sort === s.k) && ((s.o || '') === (params.order || 'desc'));
        /* 综合排序：sort==='default' 时上面已把 sort/order 从 params 删掉，
           原来的判断条件永远不成立，默认排序永远不高亮 */
        if (s.k === 'default' && !params.sort) on = true;
        html += '<button class="chip' + (on ? ' on' : '') + '" data-act="sort" data-sort="' + s.k + '" data-order="' + (s.o || 'desc') + '">' + s.t + '</button>';
      });
      html += '<span class="count">共 ' + total + ' 款鲜花</span></div>';

      html += goodsGrid(list);

      if (pages > 1) {
        html += '<div class="pager">';
        for (var i = 1; i <= pages && i <= 12; i++) {
          var href = '#/goods?' + Object.keys(params).filter(function (k) {
            return params[k] !== '' && k !== 'page' && k !== 'limit';
          }).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
          href += (href.indexOf('?') >= 0 ? '&' : '?') + 'page=' + i;
          html += '<button class="' + (i === page ? 'on' : '') + '" data-act="goto" data-url="' + href + '">' + i + '</button>';
        }
        html += '</div>';
      }
      html += '</section></div>';

      if (seq !== routeSeq) return;
      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 鲜花详情 */
  function viewDetail(id) {
    loading();
    var seq = routeSeq;
    state.detail = { spec: {}, number: 1, product: null };
    return API.goodsDetail(id).then(function (d) {
      var g = d.info;
      /* 图集：后端返回的是数组（以前按 JSON 字符串解析，解析失败就只剩一张主图，
         详情页的多图和缩略图因此一直显示不出来） */
      var gallery = jsonArray(g.gallery);
      if (!gallery.length) gallery = [g.picUrl];
      var specs = d.specificationList || [];
      var products = d.productList || [];
      var attrs = d.attribute || [];
      var issues = d.issue || [];
      var comment = d.comment || { count: 0, data: [] };
      /* 拼团规则：后端字段名是 groupon，返回该商品当前有效的团购规则数组 */
      var gp = (d.groupon || [])[0] || null;
      state.detail.groupon = gp;
      state.detail.goods = g;
      state.detail.products = products;
      state.detail.specs = specs;

      /* 默认选中第一个可用规格 */
      var firstVals = specs.map(function (s) { return s.valueList[0].value; });
      state.detail.spec = {};
      specs.forEach(function (s, i) { state.detail.spec[s.name] = firstVals[i]; });
      state.detail.product = pickProduct();

      var html = '';
      html += '<div class="crumb"><a href="#/">首页</a> / <a href="#/goods?categoryId=' + g.categoryId + '">鲜花</a> / ' + esc(g.name) + '</div>';
      html += '<div class="detail-layout">';

      /* 图：每款规格（标准版 / 豪华版 / 尊享版）都有自己的图片，
         切换规格时主图跟着变；图片失效时退回本地插画 */
      html += '<div><div class="gallery-main"><img id="main-img" src="' + img(gallery[0]) + '" alt="' + esc(g.name) + '"'
        + ' onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'"></div>';
      if (gallery.length > 1) {
        html += '<div class="gallery-thumbs">' + gallery.slice(0, 5).map(function (u, i) {
          return '<img class="' + (i === 0 ? 'on' : '') + '" src="' + img(u) + '" data-act="thumb" data-src="' + esc(u) + '"'
            + ' onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\'">';
        }).join('') + '</div>';
      }
      html += '</div>';

      /* 信息 */
      html += '<div>';
      html += '<h1 class="detail-title">' + esc(g.name) + '</h1>';
      html += '<div class="detail-brief">' + esc(g.brief || '') + ' · 单位：' + esc(g.unit || '束') + '</div>';
      html += '<div class="price-box" id="price-box">'
        + '<span class="now"><small>¥</small>' + money(g.retailPrice) + '</span>'
        + (Number(g.counterPrice) > Number(g.retailPrice) ? '<span class="old">¥' + money(g.counterPrice) + '</span>' : '')
        /* 已售数量取订单里的真实销量（原来的数字是写死的，下单后不会变） */
        + '<span class="sold">' + (Number(d.sold || 0) > 0 ? '已售 ' + Number(d.sold) + ' 束' : '新品上架') + '</span>'
        + '</div>';

      specs.forEach(function (s) {
        html += '<div class="opt-row"><div class="label">' + esc(s.name) + '</div><div class="opts">';
        s.valueList.forEach(function (v, i) {
          html += '<button class="opt' + (i === 0 ? ' on' : '') + '" data-act="spec" data-name="' + esc(s.name) + '" data-value="' + esc(v.value) + '">'
            + esc(v.value) + '</button>';
        });
        html += '</div></div>';
      });

      html += '<div class="opt-row"><div class="label">数量</div><div class="opts">'
        + '<div class="qty"><button data-act="num" data-v="-1">−</button>'
        /* 数量允许直接输入（原来带 readonly 只能点加减） */
        + '<input id="num-input" type="number" min="1" step="1" inputmode="numeric" value="1">'
        + '<button data-act="num" data-v="1">+</button></div>'
        + '<span class="stock" id="stock-tip" style="font-size:12px;color:#7c6b72;line-height:32px"></span>'
        + '</div></div>';

      html += '<div class="detail-actions">'
        + '<button class="btn ghost" data-act="add-cart">加入购物车</button>'
        + '<button class="btn" data-act="buy-now">立即购买</button>'
        + '</div>';

      /* 拼团入口：这束花有进行中的团购活动时才显示 */
      if (gp) {
        var gpPrice = money(Number(g.retailPrice) - Number(gp.discount || 0));
        html += '<div class="groupon-banner" style="margin-top:14px;background:linear-gradient(120deg,#c2456a,#e88fa6)">'
          + '<b>🌸 ' + (Number(gp.discountMember) || 2) + ' 人拼团</b>'
          + '<span>拼团价 ¥' + gpPrice + '（立省 ¥' + money(gp.discount) + '）· ' + esc(expireText(gp.expireTime)) + '</span>'
          + '<button class="btn sm" data-act="start-team" data-goods="' + g.id + '" data-rules="' + (gp.id || 0) + '">我要开团</button>'
          + '</div>';
      }

      html += '</div></div>';

      /* 详情 / 参数 / 评价 */
      html += '<div class="tabs">'
        + '<button class="on" data-act="tab" data-tab="0">花语详情</button>'
        + '<button data-act="tab" data-tab="1">商品参数</button>'
        + '<button data-act="tab" data-tab="2">用户评价（' + (comment.count || 0) + '）</button>'
        + '</div>';

      html += '<div class="tab-panel" id="tab-0">' + (g.detail || '<p>暂无详情</p>') + '</div>';

      var attrHtml = '<table class="attr-table">';
      attrs.forEach(function (a) {
        attrHtml += '<tr><td>' + esc(a.attribute) + '</td><td>' + esc(a.value) + '</td></tr>';
      });
      attrHtml += '</table>';
      if (issues.length) {
        attrHtml += '<h4 style="margin:20px 0 10px;font-size:14px">常见问题</h4>';
        issues.forEach(function (it) {
          attrHtml += '<p style="font-size:13px;color:#7c6b72;line-height:1.8"><b style="color:#43333a">Q：</b>'
            + esc(it.question) + '<br><b style="color:#43333a">A：</b>' + esc(it.answer) + '</p>';
        });
      }
      html += '<div class="tab-panel" id="tab-1" hidden>' + attrHtml + '</div>';

      var cm = comment.data || [];
      var cmHtml = cm.length ? cm.map(function (c) {
        var who = c.nickname ? c.nickname : '花友';
        var pics = c.picList || c.picUrls || [];
        var picsHtml = pics.length ? '<div class="comment-imgs">' + pics.map(function (u) {
          return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + imgTag(u, '买家晒图') + '</a>';
        }).join('') + '</div>' : '';
        /* 评价按订单提交，这里列出这一单实际买了哪些花 */
        var og = c.orderGoods || [];
        var ogHtml = og.length ? '<div class="comment-goods-list">'
          + '<span class="lbl">购买：</span>'
          + og.map(function (g) {
            return '<a class="cg" href="#/detail/' + g.goodsId + '">'
              + imgTag(g.picUrl, g.goodsName) + '<i>' + esc(g.goodsName) + (Number(g.number) > 1 ? ' ×' + g.number : '') + '</i></a>';
          }).join('') + '</div>' : '';
        return '<div class="comment-item">'
          + '<div class="who"><span class="avatar">' + esc(who.slice(0, 1)) + '</span>'
          + esc(who) + (Number(c.star) > 0 ? '<span class="star">' + '★'.repeat(Number(c.star)) + '</span>' : '')
          + '<span style="margin-left:auto">' + esc((c.addTime || '').slice(0, 10)) + '</span></div>'
          + '<p>' + esc(c.content) + '</p>'
          + ogHtml
          + picsHtml
          + (c.adminContent ? '<div class="admin">花艺师回复：' + esc(c.adminContent) + '</div>' : '')
          + '</div>';
      }).join('') : '<div class="empty">还没有评价，快来做第一个花友～</div>';
      html += '<div class="tab-panel" id="tab-2" hidden>' + cmHtml + '</div>';

      /* 相关推荐 */
      if (seq !== routeSeq) return;
      $('#main').innerHTML = html;
      updateStockTip();

      return API.goodsRelated(id).then(function (r) {
        if (seq !== routeSeq) return;
        var rel = (r.list || []).filter(function (x) { return String(x.id) !== String(id); });
        if (rel.length) {
          var box = document.createElement('div');
          box.className = 'section';
          box.innerHTML = sectionHead('看了又看', '同款花材推荐') + goodsGrid(rel.slice(0, 4));
          $('#main').appendChild(box);
        }
      }).catch(function () { });
    }).catch(function (e) {
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('鲜花详情加载失败：' + e.message);
    });
  }

  function pickProduct() {
    var d = state.detail;
    var chosen = Object.keys(d.spec).map(function (k) { return d.spec[k]; }).sort();
    var hit = null;
    /* 注意：货品列表挂在 state.detail.products 上（viewDetail 里赋的值），
       这里必须读 products；早先误读 d.productList（永远 undefined），
       导致 pickProduct() 恒为 null —— 于是"加入购物车 / 立即购买"只会弹
       「请选择鲜花规格」，永远进不了结算页，表现为无法下单。 */
    var products = d.products || d.productList || [];
    products.forEach(function (p) {
      var vals = (p.specifications || []).slice().sort();
      if (vals.length === chosen.length && vals.every(function (v, i) { return v === chosen[i]; })) hit = p;
    });
    return hit || products[0] || null;
  }

  function updateStockTip() {
    var p = state.detail && state.detail.product;
    var tip = $('#stock-tip');
    if (tip && p) tip.textContent = '库存 ' + p.number + ' 件 · ¥' + money(p.price);
    updatePriceBox();
    updateSpecImage();
    clampNumberInput();
  }

  /* 切换规格时同步主图：每个货品（规格）都有自己的 url */
  function updateSpecImage() {
    var p = state.detail && state.detail.product;
    var main = $('#main-img');
    if (!p || !main) return;
    var url = p.url || (state.detail.goods && state.detail.goods.picUrl);
    if (!url || main.getAttribute('src') === url) return;
    main.setAttribute('src', url);
    /* 缩略图里如果有这张图，就把选中态移过去 */
    $$('.gallery-thumbs img').forEach(function (x) {
      x.classList.toggle('on', x.getAttribute('data-src') === url);
    });
  }

  /* 手输数量后做一次边界修正：必须是不小于 1 的整数，且不超过库存 */
  function clampNumberInput() {
    var input = $('#num-input');
    if (!input) return;
    var max = (state.detail && state.detail.product) ? Number(state.detail.product.number) : 99;
    var v = parseInt(input.value, 10);
    if (isNaN(v) || v < 1) v = 1;
    if (max <= 0) {
      /* 售罄规格：静默保持 1，加购 / 立即购买处统一提示售罄，
         不在这里弹「库存仅剩 0 件」这种自相矛盾的文案 */
      input.value = 1;
      return;
    }
    if (v > max) {
      v = max;
      toast('库存仅剩 ' + max + ' 件');
    }
    input.value = v;
  }

  /* 切换规格后同步价格：每个货品（规格）自带价格（优惠价），
     原价仍展示商品的 counterPrice 市场价。 */
  function updatePriceBox() {
    var d = state.detail;
    var p = d && d.product;
    var box = $('#price-box');
    if (!p || !box) return;
    var now = $('.now', box);
    var old = $('.old', box);
    if (now) now.innerHTML = '<small>¥</small>' + money(p.price);
    var market = d.goods ? Number(d.goods.counterPrice) : 0;
    if (old) {
      if (market > Number(p.price)) {
        old.textContent = '¥' + money(market);
        old.hidden = false;
      } else {
        old.textContent = '';
        old.hidden = true;
      }
    }
  }

  /* ---------------------------------------------------------- 购物车 */
  function viewCart() {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    API.cartIndex().then(function (d) {
      if (seq !== routeSeq) return;
      var list = d.cartList || [];
      var total = d.cartTotal || {};
      if (!list.length) {
        $('#main').innerHTML = empty('购物车还是空的，去挑一束鲜花吧～',
          '<div style="margin-top:18px"><a class="btn" href="#/goods">去逛逛</a></div>');
        return;
      }
      var html = '<div class="section-head"><h2>我的购物车</h2><span class="sub">共 ' + (total.goodsCount || 0) + ' 件</span></div>';
      html += '<div class="cart-layout"><div class="cart-table">';
      list.forEach(function (c) {
        var spec = specText(c.specifications);
        html += '<div class="cart-row">'
          + '<input class="checkbox" type="checkbox" data-act="cart-check" data-id="' + c.id + '" data-product="' + c.productId + '" ' + (c.checked ? 'checked' : '') + '>'
          + '<a href="#/detail/' + c.goodsId + '">' + imgTag(c.picUrl, c.goodsName, 'thumb') + '</a>'
          + '<div class="info"><a class="name" href="#/detail/' + c.goodsId + '">' + esc(c.goodsName) + '</a>'
          + '<div class="spec">' + esc(spec) + '</div></div>'
          + '<div class="price">¥' + money(c.price) + '</div>'
          + '<div class="qty"><button data-act="cart-num" data-v="-1" data-id="' + c.id + '" data-goods="' + c.goodsId + '" data-product="' + c.productId + '" data-number="' + c.number + '">−</button>'
          + '<input class="cart-qty" type="number" min="1" step="1" inputmode="numeric" value="' + c.number + '" data-id="' + c.id + '" data-goods="' + c.goodsId + '" data-product="' + c.productId + '">'
          + '<button data-act="cart-num" data-v="1" data-id="' + c.id + '" data-goods="' + c.goodsId + '" data-product="' + c.productId + '" data-number="' + c.number + '">+</button></div>'
          + '<button class="del" data-act="cart-del" data-id="' + c.id + '" data-product="' + c.productId + '">删除</button>'
          + '</div>';
      });
      html += '</div>';

      html += '<div class="summary"><h3>结算信息</h3>'
        + '<div class="line"><span>已选商品</span><span>' + (total.checkedGoodsCount || 0) + ' 件</span></div>'
        + '<div class="line"><span>商品合计</span><span>¥' + money(total.checkedGoodsAmount) + '</span></div>'
        + '<div class="line"><span>配送费</span><span>' + (Number(total.checkedGoodsAmount) >= 99 ? '免运费' : '¥12.00') + '</span></div>'
        + '<div class="line total"><span>应付总额</span><b>¥' + money(Number(total.checkedGoodsAmount) + (Number(total.checkedGoodsAmount) >= 99 || Number(total.checkedGoodsAmount) === 0 ? 0 : 12)) + '</b></div>'
        + '<button class="btn" data-act="checkout-cart" ' + (total.checkedGoodsCount > 0 ? '' : 'disabled') + '>去结算</button>'
        + '</div></div>';
      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('购物车加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 结算 */
  function viewCheckout(q) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var prev = state.checkout || {};
    /* 拼团下单：开团 / 参团时写入的上下文优先，它自带本次要结算的那条购物车记录 */
    var gp = state.groupon || null;
    var cartId = Number((gp && gp.cartId) || q.cartId || prev.cartId || 0);
    var st = {
      cartId: cartId,
      /* 地址与优惠券要跨「普通下单 / 拼团下单」保留：以前 gp 存在时 same 恒为 false，
         prev.addressId 被直接丢弃，于是拼团结算页每次回到「未选地址」，
         用户在 #/address 里点了「选择」也像没生效一样。 */
      addressId: Number(q.addressId || prev.addressId || 0) || 0,
      couponId: prev.couponId !== undefined ? prev.couponId : -1,
      userCouponId: prev.userCouponId !== undefined ? prev.userCouponId : -1,
      /* 已选券名称：只用于结算页把「用了哪张券」显示清楚 */
      couponName: prev.couponName || '',
      grouponRulesId: gp ? Number(gp.rulesId || 0) : 0,
      grouponLinkId: gp ? Number(gp.linkId || 0) : 0
    };
    state.checkout = st;

    function fetchSummary() {
      return API.checkout({
        cartId: st.cartId,
        addressId: st.addressId,
        couponId: st.couponId,
        userCouponId: st.userCouponId,
        grouponRulesId: st.grouponRulesId
      }).then(function (d) {
        state.checkout.data = d;
        return d;
      });
    }

    /* 没选过地址、且账户里没有设为默认的地址时，后端返回 checkedAddress.id = 0，
       页面就显示「还没有收货地址」——其实地址是有的，只是没有默认标记。
       这里先取地址列表兜一个（优先默认，其次第一个），让结算页一进来就有可选中的地址，
       拼团入口也不会因为上下文被重建而看起来「选不了地址」。 */
    function resolveDefaultAddress() {
      if (st.addressId > 0) return Promise.resolve(st.addressId);
      return API.addressList().then(function (r) {
        var list = (r && r.list) || [];
        if (!list.length) return 0;
        var pick = null;
        list.forEach(function (a) { if (!pick && a.isDefault) pick = a; });
        if (!pick) pick = list[0];
        st.addressId = Number(pick.id) || 0;
        return st.addressId;
      }).catch(function () { return 0; });
    }

    resolveDefaultAddress().then(function () {
      return fetchSummary();
    }).then(function (d) {
      if (seq !== routeSeq) return;
      var goods = d.checkedGoodsList || [];
      if (!goods.length) {
        $('#main').innerHTML = empty('没有待结算的鲜花，请先选择商品～');
        return;
      }
      var addr = d.checkedAddress || {};
      var hasAddr = addr.id && addr.id !== 0;

      var html = '<div class="crumb"><a href="#/cart">购物车</a> / 确认订单</div>';
      html += '<h2 style="font-size:20px;margin:0 0 16px">确认订单</h2>';
      html += '<div class="cart-layout"><div>';

      /* 地址 */
      html += '<div class="checkout-block"><h3>收货信息</h3>';
      if (hasAddr) {
        html += '<div class="addr-card"><div>'
          + '<div class="who">' + esc(addr.name) + ' &nbsp; ' + esc(addr.tel) + '</div>'
          + '<div class="where">' + esc(addr.province || '') + esc(addr.city || '') + esc(addr.county || '') + ' ' + esc(addr.addressDetail || '') + '</div>'
          + '</div><div class="op"><button class="btn gray sm" data-act="pick-address">更换地址</button></div></div>';
      } else {
        html += '<div class="addr-card"><div class="addr-empty">还没有收货地址，鲜花需要送达到您手上～</div>'
          + '<div class="op"><button class="btn sm" data-act="pick-address">选择地址</button></div></div>';
      }
      html += '</div>';

      /* 商品 */
      html += '<div class="checkout-block"><h3>鲜花清单</h3>';
      goods.forEach(function (c) {
        var spec = specText(c.specifications);
        html += '<div class="goods-mini">' + imgTag(c.picUrl, c.goodsName)
          + '<div class="info"><b>' + esc(c.goodsName) + '</b><span>' + esc(spec) + ' × ' + c.number + '</span></div>'
          + '<div class="right"><b>¥' + money(Number(c.price) * Number(c.number)) + '</b></div></div>';
      });
      html += '</div>';

      /* 备注 */
      var couponUsed = Number(d.couponPrice) > 0;
      var couponCount = Number(d.availableCouponLength || 0);
      var couponText;
      if (couponUsed) {
        couponText = '已使用' + (st.couponName ? '：' + esc(st.couponName) : '优惠券') + ' · 抵扣 ¥' + money(d.couponPrice);
      } else if (couponCount > 0) {
        couponText = '未使用优惠券 · 有 ' + couponCount + ' 张可用';
      } else {
        couponText = '暂无可用优惠券';
      }
      html += '<div class="checkout-block"><h3>订单备注</h3>'
        + '<div class="field"><textarea id="order-message" placeholder="期望送达时间、贺卡内容等（选填）"></textarea></div>'
        + '<div class="check-line" style="align-items:flex-start;gap:10px">'
        + '<label style="width:80px;flex:none">优惠券</label>'
        + '<div id="coupon-line" style="flex:1;font-size:13px;line-height:1.9;color:' + (couponUsed ? '#c2456a' : '#7c6b72') + '">' + couponText + '</div>'
        + '<button class="btn gray sm" data-act="pick-coupon">' + (couponUsed ? '更换' : (couponCount > 0 ? '选择' : '查看')) + '</button>'
        + '</div></div>';

      html += '</div>';

      /* 汇总 */
      html += '<div class="summary"><h3>应付金额</h3>'
        + '<div class="line"><span>商品合计</span><span>¥' + money(d.goodsTotalPrice) + '</span></div>'
        + '<div class="line"><span>配送费</span><span>¥' + money(d.freightPrice) + '</span></div>'
        + '<div class="line"><span>优惠券</span><span id="coupon-amount">- ¥' + money(d.couponPrice) + '</span></div>'
        + (Number(d.grouponPrice) > 0 ? '<div class="line" style="color:#c2456a"><span>拼团优惠</span><span>- ¥' + money(d.grouponPrice) + '</span></div>' : '')
        + '<div class="line total"><span>实付金额</span><b id="actual-price">¥' + money(d.actualPrice) + '</b></div>'
        + '<button class="btn" data-act="submit-order">提交订单</button>'
        + (Number(st.grouponRulesId) > 0
          ? '<div style="margin-top:10px;font-size:12px;color:#c2456a;line-height:1.7">🌸 拼团订单：支付成功后记得分享给花友凑人，超时未成团款项原路退回。可在「我的拼团」查看进度。</div>'
          : '<div style="margin-top:10px;font-size:12px;color:#a99b9f;line-height:1.7">同城 2 小时专车送达，满 99 元免配送费。提交后可在"我的订单"中完成支付。</div>')
        + '</div></div>';

      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('结算信息加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 我的订单 */
  var ORDER_TABS = [
    { v: 0, t: '全部订单' },
    { v: 1, t: '待付款' },
    { v: 2, t: '待发货' },
    { v: 3, t: '待收货' },
    { v: 4, t: '待评价' }
  ];

  function viewOrders(q) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var showType = Number(q.showType || 0);
    /* 分页：以前写死 page:1&limit:20，第 21 条以后的订单在界面上永远看不到 */
    var page = Number(q.page || 1);
    if (!(page >= 1) || isNaN(page)) page = 1;
    API.orderList({ showType: showType, page: page, limit: 10 }).then(function (d) {
      if (seq !== routeSeq) return;
      var list = d.list || [];
      var pages = Number(d.pages || 1) || 1;
      var html = '<div class="section-head"><h2>我的订单</h2></div>';
      html += '<div class="tabbar">' + ORDER_TABS.map(function (t) {
        return '<button class="' + (t.v === showType ? 'on' : '') + '" data-act="goto" data-url="#/orders?showType=' + t.v + '">' + t.t + '</button>';
      }).join('') + '</div>';

      if (!list.length) {
        html += empty('暂无订单，去挑一束鲜花吧～');
      } else {
        list.forEach(function (o) {
          var gs = o.goodsList || [];
          html += '<div class="order-card">'
            + '<div class="order-head"><span>订单号：' + esc(o.orderSn) + '</span>'
            /* 下单时间：后端已返回 addTime，原来这里取不到值，列表时间是空白的 */
            + '<span>下单时间：' + esc(String(o.addTime || '').slice(0, 16) || '—') + '</span>'
            + '<span class="status">' + esc(o.orderStatusText) + '</span></div>';
          gs.forEach(function (g) {
            /* 行金额显示小计（单价 × 数量），与底部「商品合计」对得上；
               以前直接显示单价，多件时看着像金额算错 */
            html += '<div class="order-goods">' + imgTag(g.picUrl, g.goodsName)
              + '<div class="t"><b>' + esc(g.goodsName) + '</b><span>规格：' + esc(specText(g.specifications) || '默认规格') + ' · 单价 ¥' + money(g.price) + ' × ' + g.number + '</span></div>'
              + '<div style="font-size:15px;color:#c2456a;font-weight:700">¥' + money(Number(g.price) * Number(g.number)) + '</div></div>';
          });

          /* 拼团订单：显示成团进度，未成团时给出「邀人凑团」入口 */
          if (o.isGroupin && Number(o.grouponNeedCount) > 0) {
            var joined = Number(o.grouponJoinedCount || 1);
            var need = Number(o.grouponNeedCount);
            var gStatus = Number(o.grouponStatus);
            var gDone = gStatus === 2 || joined >= need;
            var gTag = gStatus === 3 ? '<span class="status-tag fail">已作废</span>'
              : (gDone ? '<span class="status-tag done">已成团</span>'
                : '<span class="status-tag doing">拼团中 ' + joined + '/' + need + '</span>');
            html += '<div style="margin:0 16px;padding:10px 12px;background:var(--rose-paper);border-radius:10px">'
              + '<div style="font-size:13px"><b>拼团订单</b> ' + gTag + '</div>'
              + '<div style="font-size:12px;color:#7c6b72;margin-top:5px">'
              + (gStatus === 3 ? '该席已退款作废，不再占用成团名额'
                : (gDone ? '人数已满，花艺师正在备花' : '还差 ' + (need - joined) + ' 人成团，邀请花友一起拼更划算'))
              + '</div>'
              + '<div class="progress"><i style="width:' + Math.min(100, Math.round(joined / need * 100)) + '%"></i></div>'
              + (!gDone && gStatus !== 3 ? '<div style="margin-top:8px"><button class="btn sm" data-act="goto" data-url="#/groupon?join=' + o.grouponLinkId + '">邀人凑团</button></div>' : '')
              + '</div>';
          }

          /* 退款状态：申请中 / 已退款，把金额与原因摆出来，用户不用再猜 */
          if (Number(o.orderStatus) === 202 || Number(o.orderStatus) === 203 || Number(o.refundAmount) > 0) {
            var rDoing = Number(o.orderStatus) === 202;
            html += '<div style="padding:8px 16px 0;font-size:12px;color:#8a6a2f">'
              + (rDoing ? '<span class="status-tag doing">退款审核中</span>' : '<span class="status-tag done">已退款</span>')
              + ' 退款金额 ¥' + money(o.refundAmount || o.actualPrice)
              + (o.refundTime ? ' · 申请于 ' + esc(String(o.refundTime).slice(0, 16)) : '')
              + (o.refundContent ? ' · ' + esc(o.refundContent) : '')
              + '</div>';
          }

          var ho = o.handleOption || {};
          html += '<div class="order-foot"><span class="sum">实付金额 <b>¥' + money(o.actualPrice) + '</b></span>';
          if (ho.pay) html += '<button class="btn sm" data-act="order-pay" data-id="' + o.id + '">立即支付</button>';
          if (ho.cancel) html += '<button class="btn gray sm" data-act="order-cancel" data-id="' + o.id + '">取消订单</button>';
          /* 退款：已付款未发货（handleOption.refund） */
          if (ho.refund) html += '<button class="btn gray sm" data-act="ask-refund" data-id="' + o.id + '" data-price="' + money(o.actualPrice) + '">申请退款</button>';
          if (ho.confirm) html += '<button class="btn sm" data-act="order-confirm" data-id="' + o.id + '">确认收货</button>';
          /* 评价 / 售后：已收货订单 */
          if (ho.comment) html += '<button class="btn sm" data-act="goto" data-url="#/comments?showType=1">去评价</button>';
          if (ho.aftersale) html += '<button class="btn gray sm" data-act="ask-aftersale" data-id="' + o.id + '" data-price="' + money(o.actualPrice) + '">申请售后</button>';
          if (ho.delete) html += '<button class="btn gray sm" data-act="order-delete" data-id="' + o.id + '">删除订单</button>';
          html += '<button class="btn ghost sm" data-act="goto" data-url="#/order/' + o.id + '">订单详情</button>';
          html += '</div></div>';
        });
      }

      if (pages > 1) {
        html += '<div class="pager">';
        for (var pi = 1; pi <= pages && pi <= 12; pi++) {
          html += '<button class="' + (pi === page ? 'on' : '') + '" data-act="goto" data-url="#/orders?showType=' + showType + '&page=' + pi + '">' + pi + '</button>';
        }
        html += '</div>';
      }
      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('订单加载失败：' + e.message);
    });
  }

  function viewOrderDetail(id) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    API.orderDetail(id).then(function (d) {
      if (seq !== routeSeq) return;
      var o = d.orderInfo || {};
      var goods = d.orderGoods || [];
      var ho = o.handleOption || {};
      var html = '<div class="crumb"><a href="#/orders">我的订单</a> / 订单详情</div>';
      html += '<div class="checkout-block"><h3>' + esc(o.orderStatusText) + '</h3>'
        + '<div class="line" style="font-size:13px;color:#7c6b72;line-height:2">'
        + '订单号：' + esc(o.orderSn) + '<br>下单时间：' + esc(o.addTime || '—')
        + (o.payTime ? '<br>支付时间：' + esc(o.payTime) : '')
        + (o.shipTime ? '<br>发货时间：' + esc(o.shipTime) : '')
        + (o.confirmTime ? '<br>收货时间：' + esc(o.confirmTime) : '')
        + (o.endTime ? '<br>完成时间：' + esc(o.endTime) : '')
        + '</div></div>';

      html += '<div class="checkout-block"><h3>收货信息</h3>'
        + '<div class="who" style="font-size:15px;font-weight:600">' + esc(o.consignee) + ' &nbsp; ' + esc(o.mobile) + '</div>'
        + '<div class="where" style="margin-top:6px;font-size:13px;color:#7c6b72">' + esc(o.address) + '</div>'
        + (o.message ? '<div style="margin-top:8px;font-size:13px;color:#7c6b72">备注：' + esc(o.message) + '</div>' : '')
        + '</div>';

      html += '<div class="checkout-block"><h3>鲜花清单</h3>';
      goods.forEach(function (g) {
        /* 右侧显示行小计（单价 × 数量），与「商品合计」一致；单价标在规格里 */
        html += '<div class="goods-mini">' + imgTag(g.picUrl, g.goodsName)
          + '<div class="info"><b>' + esc(g.goodsName) + '</b><span>规格：' + esc(specText(g.specifications) || '默认规格') + ' · 单价 ¥' + money(g.price) + ' × ' + g.number + '</span></div>'
          + '<div class="right"><b>¥' + money(Number(g.price) * Number(g.number)) + '</b></div></div>';
      });
      html += '<div class="line" style="display:flex;justify-content:space-between;padding:8px 0;font-size:13px;color:#7c6b72"><span>商品合计</span><span>¥' + money(o.goodsPrice) + '</span></div>'
        + '<div class="line" style="display:flex;justify-content:space-between;padding:8px 0;font-size:13px;color:#7c6b72"><span>配送费</span><span>¥' + money(o.freightPrice) + '</span></div>'
        + '<div class="line" style="display:flex;justify-content:space-between;padding:8px 0;font-size:13px;color:#7c6b72"><span>优惠券</span><span>- ¥' + money(o.couponPrice) + '</span></div>'
        + (Number(o.grouponPrice) > 0 ? '<div class="line" style="display:flex;justify-content:space-between;padding:8px 0;font-size:13px;color:#c2456a"><span>拼团优惠</span><span>- ¥' + money(o.grouponPrice) + '</span></div>' : '')
        + '<div class="line" style="display:flex;justify-content:space-between;padding:10px 0;font-size:15px"><span>实付金额</span><b style="color:#c2456a;font-size:20px">¥' + money(o.actualPrice) + '</b></div>'
        + '</div>';

      /* 退款进度：申请中 / 已退款，把金额、时间与说明显示出来 */
      if (Number(o.orderStatus) === 202 || Number(o.orderStatus) === 203 || Number(o.refundAmount) > 0) {
        html += '<div class="checkout-block"><h3>退款信息</h3><div class="refund-info">'
          + (Number(o.orderStatus) === 202
            ? '<span class="status-tag doing">退款审核中</span> 花店已收到申请，财务将在 1 个工作日内完成退款'
            : '<span class="status-tag done">已退款</span> 款项将按原支付方式退回')
          + '<br>退款金额：<b>¥' + money(o.refundAmount || o.actualPrice) + '</b>'
          + (o.refundTime ? '<br>申请时间：' + esc(String(o.refundTime).slice(0, 19)) : '')
          + (o.refundContent ? '<br>退款说明：' + esc(o.refundContent) : '')
          + '</div></div>';
      }

      html += '<div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">';
      if (ho.pay) html += '<button class="btn" data-act="order-pay" data-id="' + o.id + '">立即支付</button>';
      if (ho.cancel) html += '<button class="btn gray" data-act="order-cancel" data-id="' + o.id + '">取消订单</button>';
      if (ho.refund) html += '<button class="btn gray" data-act="ask-refund" data-id="' + o.id + '" data-price="' + money(o.actualPrice) + '">申请退款</button>';
      if (ho.confirm) html += '<button class="btn" data-act="order-confirm" data-id="' + o.id + '">确认收货</button>';
      if (ho.comment) html += '<button class="btn ghost" data-act="goto" data-url="#/comments?showType=1&orderId=' + o.id + '">去评价</button>';
      if (ho.aftersale) html += '<button class="btn gray" data-act="ask-aftersale" data-id="' + o.id + '" data-price="' + money(o.actualPrice) + '">申请售后</button>';
      if (ho.delete) html += '<button class="btn gray" data-act="order-delete" data-id="' + o.id + '">删除订单</button>';
      html += '</div>';

      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('订单详情加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 登录 / 注册 */
  function viewLogin(q) {
    state.loginRedirect = q.redirect || state.loginRedirect || '#/';
    var tab = q.tab === 'register' ? 'register' : 'login';

    var html = '<div class="auth-wrap">';
    /* 登录 / 注册 两个页签 */
    html += '<div class="auth-tabs">'
      + '<button class="' + (tab === 'login' ? 'on' : '') + '" data-act="auth-tab" data-tab="login">登录</button>'
      + '<button class="' + (tab === 'register' ? 'on' : '') + '" data-act="auth-tab" data-tab="register">注册</button>'
      + '</div>';

    if (tab === 'register') {
      html += '<h1>注册花语账号</h1>'
        + '<div class="tip">演示环境免短信验证：填账号 + 密码即可，注册成功自动登录</div>'
        + '<form data-act="register-form">'
        + '  <div class="field"><label>账号 *</label><input name="username" maxlength="20" placeholder="3-20 位字母、数字或下划线" autocomplete="username"></div>'
        + '  <div class="field"><label>密码 *</label><input name="password" type="password" maxlength="20" placeholder="6-20 位" autocomplete="new-password"></div>'
        + '  <div class="field"><label>确认密码 *</label><input name="password2" type="password" maxlength="20" placeholder="再输入一次密码" autocomplete="new-password"></div>'
        + '  <div class="form-row">'
        + '    <div class="field"><label>昵称（选填）</label><input name="nickname" maxlength="20" placeholder="如：花小仙"></div>'
        + '    <div class="field"><label>手机号（选填）</label><input name="mobile" maxlength="11" inputmode="numeric" placeholder="11 位手机号"></div>'
        + '  </div>'
        + '  <button class="btn" type="submit">注册并登录</button>'
        + ' </form>'
        + '<div class="auth-switch">已有账号？<a href="#/login" data-act="auth-tab" data-tab="login">去登录</a></div>';
    } else {
      html += '<h1>登录花语</h1>'
        + '<div class="tip">登录后可加购、下单、查看订单与地址</div>'
        + '<form data-act="login-form">'
        + '  <div class="field"><label>账号</label><input name="username" placeholder="请输入账号" autocomplete="username"></div>'
        + '  <div class="field"><label>密码</label><input name="password" type="password" placeholder="请输入密码" autocomplete="current-password"></div>'
        + '  <button class="btn" type="submit">登录</button>'
        + ' </form>'
        + '<div class="auth-switch">还没有账号？<a href="#/login?tab=register" data-act="auth-tab" data-tab="register">立即注册</a></div>'
        + '<div class="demo-accounts">'
        + '  <b>演示账号（密码均为 123456）</b><br>'
        + '  flower01（花小仙） · flower02（花小主） · flower03（花满楼）'
        + '</div>';
    }
    html += '</div>';
    $('#main').innerHTML = html;
  }

  /* ---------------------------------------------------------- 会员中心 */
  function viewMe() {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var user = API.token.user() || {};
    Promise.all([
      API.userIndex(),
      API.userInfo().catch(function () { return {}; })
    ]).then(function (res) {
      if (seq !== routeSeq) return;
      var o = (res[0] || {}).order || {};
      var info = res[1] || {};
      var genderText = Number(info.gender) === 1 ? '男' : (Number(info.gender) === 2 ? '女' : '保密');
      var html = '';
      html += '<div class="me-head"><div class="avatar">' + esc((info.nickName || user.nickName || '花').slice(0, 1)) + '</div>'
        + '<div><div class="nick">' + esc(info.nickName || user.nickName || '花友') + '</div>'
        + '<div class="mobile">欢迎回到花语鲜花商城</div></div>'
        + '<button class="btn ghost sm" style="margin-left:auto" data-act="goto" data-url="#/profile">修改个人信息</button></div>';

      html += '<div class="me-orders">'
        + '<a href="#/orders?showType=1"><b>' + (o.unpaid || 0) + '</b><span>待付款</span></a>'
        + '<a href="#/orders?showType=2"><b>' + (o.unship || 0) + '</b><span>待发货</span></a>'
        + '<a href="#/orders?showType=3"><b>' + (o.unrecv || 0) + '</b><span>待收货</span></a>'
        + '<a href="#/comments?showType=1"><b>' + (o.uncomment || 0) + '</b><span>待评价</span></a>'
        + '</div>';

      html += '<div class="me-links">'
        + '<a href="#/orders">全部订单</a>'
        + '<a href="#/groupon">拼团专区</a>'
        + '<a href="#/my-groupon">我的拼团</a>'
        + '<a href="#/comments">我的评价</a>'
        + '<a href="#/refund">退款记录</a>'
        + '<a href="#/aftersale">售后记录</a>'
        + '<a href="#/address">收货地址</a>'
        + '<a href="#/coupon">我的优惠券</a>'
        + '<a href="#/about">配送与养护</a>'
        + '</div>';

      html += '<div class="checkout-block" style="margin-top:16px"><h3>账号信息</h3>'
        + '<div style="font-size:13px;color:#7c6b72;line-height:2">'
        /* 「账号」是登录用的 username，和昵称 nickName 不是一回事 */
        + '账号：' + esc(info.username || user.username || '-') + '<br>'
        + '昵称：' + esc(info.nickName || user.nickName || '未设置') + '<br>'
        + '手机号：' + esc(info.mobile || '未绑定') + '<br>'
        + '性别：' + genderText + '<br>'
        + '花语商城会员 · 登录态有效期 7 天</div>'
        + '<button class="btn gray sm" style="margin-top:12px" data-act="logout">退出登录</button>'
        + '</div>';

      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('会员信息加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 修改个人信息 */
  function viewProfile() {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var user = API.token.user() || {};
    API.userInfo().then(function (d) {
      if (seq !== routeSeq) return;
      d = d || {};
      var gender = (d.gender === null || d.gender === undefined) ? 0 : Number(d.gender);
      $('#main').innerHTML = ''
        + '<div class="section-head"><h2>修改个人信息</h2><span class="sub">昵称、性别可以自己改</span></div>'
        + '<div class="auth-wrap" style="max-width:560px;margin:0">'
        + ' <form data-act="profile-form">'
        + '  <div class="field"><label>昵称</label><input name="nickname" maxlength="20" value="' + esc(d.nickName || '') + '" placeholder="给自己取个花名"></div>'
        + '  <div class="field"><label>性别</label><div class="radio-row">'
        + '    <label><input type="radio" name="gender" value="1" ' + (gender === 1 ? 'checked' : '') + '> 男</label>'
        + '    <label><input type="radio" name="gender" value="0" ' + (gender === 0 ? 'checked' : '') + '> 保密</label>'
        + '    <label><input type="radio" name="gender" value="2" ' + (gender === 2 ? 'checked' : '') + '> 女</label>'
        + '  </div></div>'
        + '  <div class="field"><label>手机号</label><input name="mobile" value="' + esc(d.mobile || '') + '" readonly placeholder="未绑定手机号"></div>'
        /* 「账号」显示登录账号 username（只读），不能拿昵称顶替 */
        + '  <div class="field"><label>账号</label><input value="' + esc(d.username || user.username || '') + '" readonly placeholder="登录账号"></div>'
        + '  <div class="form-tip">账号是登录用的用户名，不能修改；昵称才会显示在顶栏和评价里。<br>手机号如需变更，请在小程序端「重置手机号」中通过短信验证修改。</div>'
        + '  <button class="btn" type="submit" style="margin-top:16px">保存修改</button>'
        + ' </form></div>';
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('个人信息加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 收货地址 */
  /* 省市区数据来自 js/area.js，与小程序端 frontend/litemall-wx/utils/area.js 同一份数据 */
  var AREA = window.AREA || null;

  function areaProvinces() { return AREA ? AREA.provinces() : []; }
  function areaCities(provinceCode) { return AREA ? AREA.cities(provinceCode) : []; }
  function areaCounties(cityCode) { return AREA ? AREA.counties(cityCode) : []; }
  function areaMatch(province, city, county) { return AREA ? AREA.match(province, city, county) : ''; }

  /* 440106 -> { province: '440000', city: '440100', county: '440106' } */
  function areaCodes(code) {
    var s = String(code || '');
    if (s.length !== 6 || !/^\d{6}$/.test(s)) return { province: '', city: '', county: '' };
    return { province: s.slice(0, 2) + '0000', city: s.slice(0, 4) + '00', county: s };
  }

  function regionOptions(list, selected, placeholder) {
    var html = '<option value="">' + esc(placeholder) + '</option>';
    (list || []).forEach(function (r) {
      html += '<option value="' + esc(r.code) + '"'
        + (String(r.code) === String(selected) ? ' selected' : '') + '>' + esc(r.name) + '</option>';
    });
    return html;
  }

  function areaName(list, code) {
    var name = '';
    (list || []).forEach(function (r) { if (String(r.code) === String(code)) name = r.name; });
    return name;
  }

  /* 按 state.addrRegion 重新渲染三个下拉框 */
  function renderRegionSelects() {
    var r = state.addrRegion || {};
    var p = $('[data-act="addr-province"]');
    var c = $('[data-act="addr-city"]');
    var t = $('[data-act="addr-county"]');
    if (p) p.innerHTML = regionOptions(areaProvinces(), r.province, '请选择省份');
    if (c) c.innerHTML = regionOptions(r.province ? areaCities(r.province) : [], r.city, '请选择城市');
    if (t) t.innerHTML = regionOptions(r.city ? areaCounties(r.city) : [], r.county, '请选择区 / 县');
  }

  /* 把当前选中的省市区写进表单（下拉选择与手动填写用同一套字段名） */
  function syncRegionToForm() {
    var form = $('form[data-act="address-form"]');
    if (!form || !form.province) return;
    var mode = form.getAttribute('data-region-mode') || 'select';
    var codeEl = form.areaCode;
    if (mode === 'select') {
      var r = state.addrRegion || {};
      form.province.value = areaName(areaProvinces(), r.province);
      form.city.value = areaName(areaCities(r.province), r.city);
      form.county.value = areaName(areaCounties(r.city), r.county);
      if (codeEl) codeEl.value = r.county || '';
    } else {
      /* 手动填写：能对上标准库就写真实编码；对不上就给 0。
         不能再保留上一次的旧编码——改了城市名却留着旧区县码，
         会把「名称 / 编码」矛盾的地址入库，下次编辑还会定位到错误的省市。 */
      var matched = areaMatch(form.province.value.trim(), form.city.value.trim(), form.county.value.trim());
      if (codeEl) codeEl.value = matched || '0';
    }
  }

  function viewAddress(q) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var from = q.from || '';
    API.addressList().then(function (d) {
      if (seq !== routeSeq) return;
      var list = d.list || [];
      /* 结算流程里（含拼团结单）标出当前已选中的那条，避免用户选完回来没反馈、
         以为「点了没反应」 */
      var currentId = state.checkout ? Number(state.checkout.addressId || 0) : 0;
      var html = '<div class="section-head"><h2>收货地址</h2>'
        + '<a class="more" href="#/address-edit' + (from ? '?from=' + from : '') + '">+ 新增地址</a></div>';
      if (!list.length) {
        html += empty('还没有收货地址，添加一个吧～');
      } else {
        list.forEach(function (a) {
          var on = from === 'checkout' && Number(a.id) === currentId;
          html += '<div class="checkout-block"' + (on ? ' style="border-color:#c2456a;background:var(--rose-paper)"' : '') + '><div class="addr-card"><div>'
            + '<div class="who">' + esc(a.name) + ' &nbsp; ' + esc(a.tel)
            + (a.isDefault ? ' <span style="font-size:11px;color:#c2456a">默认</span>' : '')
            + (on ? ' <span class="status-tag rose">当前使用</span>' : '') + '</div>'
            + '<div class="where">' + esc(a.province || '') + esc(a.city || '') + esc(a.county || '') + ' ' + esc(a.addressDetail || '') + '</div>'
            + '</div><div class="op" style="display:flex;gap:8px">'
            + (from === 'checkout' ? '<button class="btn sm" data-act="use-address" data-id="' + a.id + '">' + (on ? '已选择' : '选择') + '</button>' : '')
            + '<button class="btn ghost sm" data-act="goto" data-url="#/address-edit?id=' + a.id + (from ? '&from=' + from : '') + '">编辑</button>'
            + '<button class="btn gray sm" data-act="addr-del" data-id="' + a.id + '">删除</button>'
            + '</div></div></div>';
        });
      }
      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('地址加载失败：' + e.message);
    });
  }

  function viewAddressEdit(q) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var id = Number(q.id || 0);
    var from = q.from || '';
    var fill = function (a) {
      if (seq !== routeSeq) return;
      a = a || {};
      /* 省市区：优先用下拉选择（数据与小程序同一份）；
         老数据或海外地址不在标准库里时，退回到手动填写 */
      var code = areaMatch(a.province, a.city, a.county) || a.areaCode || '';
      var picked = code ? areaCodes(code) : { province: '', city: '', county: '' };
      var inList = !!(picked.province);
      var manual = id > 0 && !inList && !!(a.province || a.city || a.county);
      state.addrRegion = inList ? picked : { province: '', city: '', county: '' };

      $('#main').innerHTML = ''
        + '<div class="section-head"><h2>' + (id ? '编辑地址' : '新增地址') + '</h2></div>'
        + '<div class="auth-wrap" style="max-width:600px;margin:0">'
        + ' <form data-act="address-form" data-id="' + id + '" data-from="' + esc(from) + '" data-region-mode="' + (manual ? 'manual' : 'select') + '">'
        + '  <div class="form-row">'
        + '    <div class="field"><label>收货人</label><input name="name" value="' + esc(a.name || '') + '" placeholder="收货人姓名" maxlength="20"></div>'
        + '    <div class="field"><label>手机号</label><input name="mobile" type="tel" inputmode="numeric" maxlength="11" value="' + esc(a.tel || '') + '" placeholder="11 位手机号"></div>'
        + '  </div>'
        + '  <div class="field"><div class="field-head"><label>所在地区</label>'
        + '    <button type="button" class="link" data-act="addr-region-mode">' + (manual ? '改为下拉选择' : '手动填写') + '</button>'
        + '  </div>'
        + '  <div class="region-select" id="region-select"' + (manual ? ' hidden' : '') + '>'
        + '    <select data-act="addr-province">' + regionOptions(areaProvinces(), picked.province, '请选择省份') + '</select>'
        + '    <select data-act="addr-city">' + regionOptions(picked.province ? areaCities(picked.province) : [], picked.city, '请选择城市') + '</select>'
        + '    <select data-act="addr-county">' + regionOptions(picked.city ? areaCounties(picked.city) : [], picked.county, '请选择区 / 县') + '</select>'
        + '  </div>'
        + '  <div class="form-row" id="region-manual"' + (manual ? '' : ' hidden') + '>'
        + '    <div class="field"><input name="province" value="' + esc(a.province || '') + '" placeholder="省，如：广东省"></div>'
        + '    <div class="field"><input name="city" value="' + esc(a.city || '') + '" placeholder="市，如：广州市"></div>'
        + '    <div class="field"><input name="county" value="' + esc(a.county || '') + '" placeholder="区 / 县，如：天河区"></div>'
        + '  </div>'
        + '  </div>'
        + '  <input type="hidden" name="areaCode" value="' + esc(a.areaCode || '') + '">'
        + '  <div class="field"><label>详细地址</label><textarea name="addressDetail" placeholder="街道、门牌号、楼层等">' + esc(a.addressDetail || '') + '</textarea></div>'
        + '  <div class="check-line"><input type="checkbox" name="isDefault" ' + (a.isDefault ? 'checked' : '') + '> 设为默认收货地址</div>'
        + '  <button class="btn" type="submit" style="margin-top:16px">保存地址</button>'
        + ' </form></div>';

      syncRegionToForm();
    };
    if (id) {
      API.addressDetail(id).then(fill).catch(function (e) {
        if (e.unlogin) { unloginToLogin(); return; }
        $('#main').innerHTML = empty('地址加载失败：' + e.message);
      });
    } else {
      fill({});
    }
  }

  /* ---------------------------------------------------------- 优惠券 */
  function viewCoupon() {
    loading();
    var seq = routeSeq;
    var logged = !!API.token.get();
    Promise.all([
      API.couponList({ page: 1, limit: 20 }),
      logged ? API.couponMylist({ page: 1, limit: 50 }).catch(function () { return { list: [] }; }) : Promise.resolve({ list: [] })
    ]).then(function (res) {
      if (seq !== routeSeq) return;
      var all = res[0].list || [];
      var mine = res[1].list || [];

      /* 已经领取过的券（含已使用 / 已过期）不再出现在领券中心 */
      var received = {};
      mine.forEach(function (c) {
        var cid = Number(c.cid || 0);
        if (cid) received[cid] = true;
      });
      var claimable = all.filter(function (c) { return !received[Number(c.id)]; });
      var claimedCount = all.length - claimable.length;

      var html = '<div class="section-head"><h2>领券中心</h2>'
        + '<span class="sub">下单自动抵扣'
        + (logged && claimedCount > 0 ? ' · 已领取 ' + claimedCount + ' 张' : '')
        + '</span></div>';
      if (!claimable.length) {
        html += empty(logged
          ? '领券中心的优惠券你都领过啦，去下面「我的优惠券」看看～'
          : '暂时没有可领取的优惠券，过几天再来看看～');
      } else {
        html += '<div class="coupon-strip" style="grid-template-columns:repeat(2,1fr)">';
        claimable.forEach(function (c) {
          html += '<div class="coupon-card">'
            + '<div class="amount">' + money(c.discount) + '<small>元</small></div>'
            + '<div class="info"><b>' + esc(c.name) + '</b><span>满 ' + money(c.min) + ' 元可用 · ' + esc(c.desc || '') + '</span></div>'
            + '<button data-act="receive-coupon" data-id="' + c.id + '">领取</button></div>';
        });
        html += '</div>';
      }

      if (logged) {
        /* 我的优惠券：按状态分成「可使用 / 已使用 / 已过期」三组。
           原来把用过的券也当成可用的列出来，用户会以为还剩一张，
           真实下单时却抵扣不了。 */
        var usable = [];
        var used = [];
        var expired = [];
        mine.forEach(function (c) {
          var st = (c.status === undefined || c.status === null) ? 0 : Number(c.status);
          var outOfDate = !!c.expired || (c.endTime && toDate(c.endTime) < new Date());
          if (st === 1) {
            used.push(c);
          } else if (st === 2 || st === 3 || outOfDate) {
            expired.push(c);
          } else {
            usable.push(c);
          }
        });

        html += '<div class="section-head" style="margin-top:28px"><h2>我的优惠券</h2>'
          + '<span class="sub">可使用 ' + usable.length + ' 张'
          + (used.length ? ' · 已使用 ' + used.length + ' 张' : '')
          + (expired.length ? ' · 已过期 ' + expired.length + ' 张' : '')
          + '</span></div>';

        if (!mine.length) {
          html += empty('还没有领取优惠券');
        } else if (!usable.length) {
          html += empty('暂时没有可用的优惠券，去上面领一张吧～');
        } else {
          html += '<div class="coupon-strip" style="grid-template-columns:repeat(2,1fr)">';
          usable.forEach(function (c) {
            html += '<div class="coupon-card">'
              + '<div class="amount">' + money(c.discount) + '<small>元</small></div>'
              + '<div class="info"><b>' + esc(c.name) + '</b><span>满 ' + money(c.min) + ' 元可用 · 有效期至 '
              + esc((c.endTime || '').slice(0, 10)) + '</span></div>'
              + '<button class="btn ghost sm" data-act="goto" data-url="#/goods">去使用</button></div>';
          });
          html += '</div>';
        }

        if (used.length || expired.length) {
          html += '<div class="coupon-strip" style="margin-top:14px;grid-template-columns:repeat(2,1fr)">';
          used.concat(expired).forEach(function (c) {
            var isExpired = expired.indexOf(c) >= 0;
            html += '<div class="coupon-card off">'
              + '<div class="amount">' + money(c.discount) + '<small>元</small></div>'
              + '<div class="info"><b>' + esc(c.name) + '</b><span>满 ' + money(c.min) + ' 元可用 · '
              + (isExpired ? '已过期' : '已使用') + '</span></div>'
              + '<span class="flag">' + (isExpired ? '已过期' : '已使用') + '</span></div>';
          });
          html += '</div>';
        }
      }
      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('优惠券加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 专题 */
  function viewTopic(id) {
    loading();
    var seq = routeSeq;
    API.topicDetail(id).then(function (d) {
      if (seq !== routeSeq) return;
      var t = d.topic || {};
      var goods = d.goods || [];
      $('#main').innerHTML = ''
        + '<div class="crumb"><a href="#/">首页</a> / 花艺专题</div>'
        + '<div class="detail-layout" style="grid-template-columns:320px 1fr">'
        + '  <img src="' + img(t.picUrl) + '" alt="" style="width:100%;border-radius:12px;object-fit:cover">'
        + '  <div><h1 class="detail-title">' + esc(t.title) + '</h1>'
        + '  <div class="detail-brief">' + esc(t.subtitle || '') + ' · 阅读 ' + esc(t.readCount || '') + '</div>'
        + '  <p style="line-height:2;font-size:14px;color:#57454d">' + esc(t.content || '') + '</p></div>'
        + '</div>'
        + '<div class="section">' + sectionHead('专题花礼', '一起打包送出去') + goodsGrid(goods) + '</div>';
    }).catch(function (e) {
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('专题加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 关于 */
  function viewAbout() {
    $('#main').innerHTML = ''
      + '<div class="crumb"><a href="#/">首页</a> / 花店介绍</div>'
      + '<div class="detail-layout" style="grid-template-columns:1fr 1fr">'
      + '  <img src="/flower/banner_1.jpg" alt="花语鲜花商城" style="width:100%;border-radius:12px">'
      + '  <div>'
      + '    <h1 class="detail-title">花语鲜花商城</h1>'
      + '    <p style="line-height:2;font-size:14px;color:#57454d">'
      + '      花语鲜花商城是「鲜花订购与管理系统」的用户端网页版，支持鲜花浏览、鲜花预订、'
      + '      在线购买、购物车、地址管理、优惠券与订单跟踪等功能，与微信小程序端共用同一套后端服务。'
      + '    </p>'
      + '    <h3 style="margin:18px 0 8px;font-size:15px">配送说明</h3>'
      + '    <p style="line-height:2;font-size:13px;color:#7c6b72">同城订单由花艺师专车配送，2 小时内送达；'
      + '外地订单使用顺丰冷链，一般次日达。满 99 元免配送费，不满 99 元收取 12 元配送费。</p>'
      + '    <h3 style="margin:18px 0 8px;font-size:15px">鲜花养护</h3>'
      + '    <p style="line-height:2;font-size:13px;color:#7c6b72">收到鲜花后斜剪根部 2cm，去掉浸水叶片，每日换水并清洗花瓶；'
      + '避免阳光直射、空调风口，也不要与水果放在一起，花期可延长至 5-7 天。</p>'
      + '  </div>'
      + '</div>';
  }

  /* ---------------------------------------------------------- 拼团专区 */
  function expireText(t) {
    var d = toDate(t);
    if (!d) return '';
    var ms = d.getTime() - Date.now();
    if (ms <= 0) return '已结束';
    var min = Math.floor(ms / 60000);
    var day = Math.floor(min / 1440);
    var hour = Math.floor((min % 1440) / 60);
    if (day > 0) return '剩 ' + day + ' 天 ' + hour + ' 小时';
    if (hour > 0) return '剩 ' + hour + ' 小时';
    return '剩 ' + min + ' 分钟';
  }

  /* 团购规则卡：grouponList 返回的 id 是商品ID，rulesId 才是团购规则ID */
  function grouponCard(g) {
    return '<div class="goods-card groupon-card" style="display:block">'
      + '  <span class="gp-tag">拼团价</span>'
      + '  <a class="thumb" href="#/detail/' + g.id + '">' + imgTag(g.picUrl, g.name) + '</a>'
      + '  <div class="body">'
      + '    <a class="title" href="#/detail/' + g.id + '" style="display:block">' + esc(g.name) + '</a>'
      + '    <div class="brief">' + esc(g.brief || '') + '</div>'
      + '    <div class="price-row">'
      + '      <span class="price"><small>¥</small>' + money(g.grouponPrice) + '</span>'
      + '      <span class="origin">¥' + money(g.retailPrice) + '</span>'
      + '    </div>'
      + '    <div class="gp-cond"><b>' + (Number(g.grouponMember) || 2) + '人成团</b>'
      + '      <span>立减 ¥' + money(g.grouponDiscount) + '</span>'
      + '      <em>' + esc(expireText(g.expireTime)) + '</em></div>'
      + '    <button class="btn sm" style="width:100%;margin-top:10px" data-act="start-team"'
      + ' data-goods="' + g.id + '" data-rules="' + Number(g.rulesId || 0) + '">我要开团</button>'
      + '  </div>'
      + '</div>';
  }

  /* 正在拼团的团：可直接去参团，无需自己开团 */
  function teamRow(t) {
    var joined = Number(t.joinerCount || 1);
    var need = Number(t.discountMember || 2);
    var left = Math.max(need - joined, 0);
    var avatars = '';
    for (var i = 0; i < Math.min(joined, 4); i++) {
      avatars += '<span class="av">' + (i === 0 ? esc(String(t.creator || '花').slice(0, 1)) : '+') + '</span>';
    }
    return '<div class="team-row">'
      + imgTag(t.picUrl, t.goodsName)
      + '<div class="info">'
      + '  <b>' + esc(t.goodsName) + '</b>'
      + '  <div class="sub">团长 ' + esc(t.creator || '花友') + ' · ' + esc(expireText(t.expireTime)) + '</div>'
      + '  <div class="joiners">' + avatars
      + '    <span class="tip' + (left === 0 ? ' ok' : '') + '">' + (left === 0 ? '即将成团' : '还差 ' + left + ' 人') + '</span></div>'
      + '  <div class="progress"><i style="width:' + Math.min(100, Math.round(joined / need * 100)) + '%"></i></div>'
      + '</div>'
      + '<div class="price"><div class="now">¥' + money(t.grouponPrice) + '</div><div class="old">¥' + money(t.retailPrice) + '</div></div>'
      + '<div class="act"><button class="btn sm" data-act="join-team" data-id="' + t.id + '" data-rules="' + t.rulesId + '" data-goods="' + t.goodsId + '">去参团</button></div>'
      + '</div>';
  }

  function viewGroupon(q) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    Promise.all([
      API.grouponList({ page: 1, limit: 20 }).catch(function () { return { list: [] }; }),
      API.grouponOngoing({ page: 1, limit: 10 }).catch(function () { return { list: [] }; })
    ]).then(function (res) {
      if (seq !== routeSeq) return;
      var rules = (res[0] || {}).list || [];
      var teams = (res[1] || {}).list || [];
      /* 缓存规则与进行中的团，供「拼团详情」弹层按 rulesId / 团ID 反查人数 */
      state.grouponRules = rules;
      state.grouponTeams = teams;

      var html = '<div class="section-head"><h2>拼团专区</h2><span class="sub">邀上花友一起拼，凑满人数即成团</span></div>';
      html += '<div class="groupon-banner">'
        + '<b>🌸 鲜花拼团</b>'
        + '<span>开团后分享给花友，凑满人数即成团；超时未成团，款项原路退回。</span>'
        + '<button class="btn sm" data-act="goto" data-url="#/my-groupon">我的拼团</button>'
        + '</div>';

      html += '<div class="section">' + sectionHead('正在拼团', '点「去参团」直接加入别人的团');
      html += teams.length ? teams.map(teamRow).join('') : empty('暂时没有进行中的团，你可以自己开一个～');
      html += '</div>';

      html += '<div class="section">' + sectionHead('可拼团的鲜花', '开团即享拼团价');
      html += rules.length
        ? '<div class="groupon-grid">' + rules.map(grouponCard).join('') + '</div>'
        : empty('暂无拼团活动，后台「团购管理」上架活动后即可在此拼团');
      html += '</div>';

      $('#main').innerHTML = html;

      /* #/groupon?join=123 —— 从订单页「邀人凑团」跳过来，直接弹出这个团 */
      if (q && q.join) openTeamDialog(Number(q.join));
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('拼团列表加载失败：' + e.message);
    });
  }

  /* 从缓存的团购规则里按 rulesId 找一条（拼团页加载时会填充 state.grouponRules） */
  function findGrouponRule(rulesId) {
    var hit = null;
    (state.grouponRules || []).forEach(function (x) { if (Number(x.rulesId) === Number(rulesId)) hit = x; });
    return hit;
  }

  /* 从缓存的「正在拼团」列表里按团ID找一条，用于看别人的团时取人数 */
  function findOngoingTeam(grouponId) {
    var hit = null;
    (state.grouponTeams || []).forEach(function (x) { if (Number(x.id) === Number(grouponId)) hit = x; });
    return hit;
  }

  /* 团详情弹层。join 接口只返回 groupon + goods，没有成团人数；
     detail 接口才有 rules 与已参团成员，所以两个都取，detail 失败时退回列表缓存兜底。 */
  function openTeamDialog(grouponId) {
    if (needLogin()) return;
    Promise.all([
      API.grouponJoin(grouponId),
      API.grouponDetail(grouponId).catch(function () { return null; })
    ]).then(function (res) {
      var d = res[0] || {};
      var detail = res[1] || {};
      var g = d.groupon || {};
      var goods = d.goods || {};
      /* detail 只能看自己的团；看别人的团时用列表缓存里的规则兜底 */
      var rules = detail.rules || findGrouponRule(g.rulesId) || {};
      var member = Math.max(Number(rules.discountMember || rules.grouponMember || 2), 2);
      var discount = Number(rules.discount != null ? rules.discount : (rules.grouponDiscount || 0));
      var joiners = detail.joiners || [];
      /* joinerCount 由后端给出（含团长）；没有 detail 权限时退回正在拼团列表的人数 */
      var joined = Number(detail.joinerCount || joiners.length || 0);
      if (!joined) {
        var t = findOngoingTeam(grouponId);
        joined = t ? Number(t.joinerCount || 1) : 1;
      }
      joined = Math.min(Math.max(joined, 1), member);
      var left = Math.max(member - joined, 0);
      var gp = money(Number(goods.retailPrice || 0) - discount);

      var avatars = '';
      for (var i = 0; i < joined; i++) {
        var who = joiners[i] || {};
        avatars += '<span class="av">' + esc(String(who.nickname || '花友').slice(0, 1)) + '</span>';
      }
      for (var j = joined; j < member; j++) { avatars += '<span class="av" style="background:#f4eef0;color:#c9b8bd">?</span>'; }

      var html = '<div class="modal-box"><h3>拼团详情</h3>'
        + '<div class="team-head"><div class="avatar">' + esc(String(goods.name || '花').slice(0, 1)) + '</div>'
        + '<div class="who"><b>' + esc(goods.name || '') + '</b>'
        + '<div>' + member + ' 人成团 · 拼团价 ¥' + gp + '（原价 ¥' + money(goods.retailPrice) + '，立减 ¥' + money(discount) + '）</div></div></div>'
        + '<div class="joiners" style="margin-bottom:10px">' + avatars
        + '<span class="tip' + (left === 0 ? ' ok' : '') + '">' + (left === 0 ? '人数已满' : '还差 ' + left + ' 人成团') + '</span></div>'
        + '<div class="progress" style="max-width:none;margin-bottom:12px"><i style="width:' + Math.min(100, Math.round(joined / member * 100)) + '%"></i></div>'
        + '<div class="refund-info">拼团编号 ' + grouponId
        + (rules.expireTime ? ' · ' + esc(expireText(rules.expireTime)) : '')
        + '<br>加入后请尽快完成支付；超时未成团，款项原路退回。</div>';

      html += left > 0
        ? '<button class="btn" style="width:100%" data-act="confirm-join" data-id="' + grouponId
        + '" data-rules="' + (g.rulesId || 0) + '" data-goods="' + (goods.id || 0) + '">我要参团</button>'
        : '<div class="refund-tip">这个团已经满员啦，你可以自己开一个团。</div>'
        + '<button class="btn" style="width:100%" data-act="start-team" data-goods="' + (goods.id || 0) + '" data-rules="' + (g.rulesId || 0) + '">我自己开团</button>';

      html += '<button class="btn gray" style="width:100%;margin-top:8px" data-act="close-modal">先看看</button></div>';
      var modal = $('#modal');
      modal.innerHTML = html;
      modal.hidden = false;
    }).catch(function (err) { toast(err.message); });
  }

  /* 开团 / 参团 → 写入拼团上下文并进入结算页。
     后端按 cartId 结算，且 fastadd 必须给一个真实规格（productId），
     所以这里先拉一次商品详情，取第一个有库存的规格单独加入购物车。 */
  function startGrouponOrder(goodsId, rulesId, linkId) {
    if (needLogin()) return;
    var gid = Number(goodsId);
    API.goodsDetail(gid).then(function (d) {
      var products = (d && d.productList) || [];
      var pick = null;
      for (var i = 0; i < products.length; i++) {
        if (Number(products[i].number) > 0) { pick = products[i]; break; }
      }
      if (!pick) { toast('这束鲜花的规格都已售罄，换个规格试试'); return; }
      return API.cartFastAdd({ goodsId: gid, productId: pick.id, number: 1 }).then(function (cartId) {
        syncCart();
        /* 这里不能把 state.checkout 整个清掉：以前连同 addressId 一起丢了，
           于是从拼团进结算页永远显示「还没有收货地址」，用户在 #/address 里
           点了「选择」也会被下一次重渲染抹掉，看起来就像团购没法选地址。
           只丢掉上一条订单的 cartId / 优惠券（券与新购物车不匹配），地址留着。 */
        var keepAddr = state.checkout ? Number(state.checkout.addressId || 0) : 0;
        state.checkout = keepAddr > 0 ? { addressId: keepAddr } : null;
        state.groupon = { cartId: Number(cartId), rulesId: Number(rulesId || 0), linkId: Number(linkId || 0) };
        go('#/checkout');
        toast(Number(linkId) > 0 ? '已加入该团，请完成支付' : '开团成功，请完成支付');
      });
    }).catch(function (err) {
      if (err.unlogin) { unloginToLogin(); return; }
      toast(err.message || '加入购物车失败');
    });
  }

  /* ---------------------------------------------------------- 我的拼团 */
  function viewMyGroupon(q) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var showType = Number(q.showType || 0);
    Promise.all([
      API.grouponMy(0).catch(function () { return { list: [] }; }),
      API.grouponMy(1).catch(function () { return { list: [] }; })
    ]).then(function (res) {
      if (seq !== routeSeq) return;
      var created = ((res[0] || {}).list) || [];
      var joined = ((res[1] || {}).list) || [];
      var list = showType === 1 ? joined : created;

      var html = '<div class="crumb"><a href="#/me">会员中心</a> / 我的拼团</div>';
      html += '<div class="section-head"><h2>我的拼团</h2><span class="sub">开过的团和参与的团</span></div>';
      html += '<div class="tabbar">'
        + '<button class="' + (showType === 0 ? 'on' : '') + '" data-act="goto" data-url="#/my-groupon?showType=0">我发起的（' + created.length + '）</button>'
        + '<button class="' + (showType === 1 ? 'on' : '') + '" data-act="goto" data-url="#/my-groupon?showType=1">我参与的（' + joined.length + '）</button>'
        + '<button data-act="goto" data-url="#/groupon">继续拼团</button>'
        + '</div>';

      if (!list.length) {
        html += empty(showType === 1 ? '还没有参与过拼团，去拼团专区看看～' : '还没有开过团，去开一个团邀请花友吧～');
      } else {
        list.forEach(function (t) {
          var rules = t.rules || {};
          var need = Number(t.needCount || rules.discountMember || 2);
          var joinedNum = Number(t.joinerCount || 1);
          var st = Number(t.grouponStatus);
          var done = st === 2 || joinedNum >= need;
          var tag = st === 3 ? '<span class="status-tag fail">已作废</span>'
            : (st === 0 ? '<span class="status-tag">待支付</span>'
              : (done ? '<span class="status-tag done">已成团</span>' : '<span class="status-tag doing">拼团中</span>'));
          html += '<div class="team-row">'
            + imgTag(t.picUrl, t.goodsName)
            + '<div class="info">'
            + '  <b>' + esc(t.goodsName || '') + ' ' + tag + '</b>'
            + '  <div class="sub">订单号 ' + esc(t.orderSn || '') + ' · 团长 ' + esc(t.creator || '我') + ' · ' + esc(expireText(t.expireTime || rules.expireTime)) + '</div>'
            + '  <div class="progress"><i style="width:' + Math.min(100, Math.round(joinedNum / need * 100)) + '%"></i></div>'
            + '  <div class="sub" style="margin-top:5px">' + joinedNum + '/' + need + ' 人'
            + (!done && st !== 3 && st !== 0 ? '，还差 ' + (need - joinedNum) + ' 人成团' : '') + '</div>'
            + '</div>'
            + '<div class="price"><div class="now">¥' + money(t.actualPrice) + '</div><div class="old">' + esc(t.orderStatusText || '') + '</div></div>'
            + '<div class="act">'
            + (!done && st !== 3 ? '<button class="btn sm" data-act="goto" data-url="#/groupon?join=' + t.id + '">邀人凑团</button><br>' : '')
            + '<button class="btn ghost sm" data-act="goto" data-url="#/order/' + t.orderId + '">查看订单</button>'
            + '</div></div>';
        });
      }

      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('我的拼团加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 退款 / 售后 */
  var REFUND_REASONS = ['信息填写错误（地址 / 电话 / 时间）', '临时有事，不需要了', '配送时间太久', '花材与描述不符', '其他原因'];
  var AFTERSALE_TYPES = [
    { v: 1, t: '不退货退款', d: '鲜花已收到但不满意，无需退回，直接退款' },
    { v: 2, t: '退货退款', d: '把花退回花店，验收后退款' },
    { v: 0, t: '未收货退款', d: '显示已送达但没有收到花' }
  ];
  var AFTERSALE_STATUS = {
    1: ['已申请，待审核', 'doing'], 2: ['审核通过，待退款', 'doing'],
    3: ['退款成功', 'done'], 4: ['审核不通过', 'fail'], 5: ['已取消', '']
  };

  /* 申请退款弹层：待发货订单整单退款 */
  function openRefundDialog(orderId, amount) {
    var opts = REFUND_REASONS.map(function (r, i) {
      return '<label class="pick-item' + (i === 0 ? ' on' : '') + '" data-act="pick-radio" data-group="refund-reasons"><input type="radio" name="refund-reason" value="' + esc(r) + '"'
        + (i === 0 ? ' checked' : '') + '> ' + esc(r) + '</label>';
    }).join('');
    var html = '<div class="modal-box"><h3>申请退款</h3>'
      + '<div class="refund-tip">当前订单实付 <b>¥' + money(amount) + '</b>。提交后订单转为「退款中」，'
      + '花店在后台确认退款后款项按原支付方式退回，库存与优惠券同时返还。</div>'
      + '<div class="field"><label>退款金额</label><input value="¥' + money(amount) + '（整单全额）" readonly></div>'
      + '<div class="field"><label>退款原因</label></div>'
      + '<div class="pick-list" id="refund-reasons">' + opts + '</div>'
      + '<div class="field"><label>补充说明</label><textarea id="refund-note" maxlength="50" placeholder="选填，告诉我们具体情况"></textarea></div>'
      + '<button class="btn" style="width:100%" data-act="submit-refund" data-id="' + orderId + '">提交退款申请</button>'
      + '<button class="btn gray" style="width:100%;margin-top:8px" data-act="close-modal">取消</button>'
      + '</div>';
    var modal = $('#modal');
    modal.innerHTML = html;
    modal.hidden = false;
    $$('input[name="refund-reason"]', modal).forEach(function (r) {
      r.addEventListener('change', function () {
        $$('.pick-item', $('#refund-reasons')).forEach(function (x) { x.classList.toggle('on', r.checked && x.contains(r)); });
      });
    });
  }

  /* 申请售后弹层：已收货订单 */
  function openAftersaleDialog(orderId, amount) {
    var types = AFTERSALE_TYPES.map(function (t, i) {
      return '<label class="pick-item' + (i === 0 ? ' on' : '') + '" data-act="pick-radio" data-group="as-types"><input type="radio" name="as-type" value="' + t.v + '"'
        + (i === 0 ? ' checked' : '') + '><span><b>' + t.t + '</b><small>' + t.d + '</small></span></label>';
    }).join('');
    /* 后端限制：可退金额上限 = 实付 - 配送费 */
    var max = Math.max(Number(amount) - 12, 0.01).toFixed(2);
    var html = '<div class="modal-box"><h3>申请售后</h3>'
      + '<div class="refund-tip">已收货订单可申请售后退款，单个订单只能申请一次。'
      + '本次最多可退 <b>¥' + max + '</b>（实付扣除 ¥12 配送费），提交后由花店审核。</div>'
      + '<div class="field"><label>售后类型</label></div>'
      + '<div class="pick-list" id="as-types">' + types + '</div>'
      + '<div class="field"><label>退款金额（元）</label><input id="as-amount" type="number" min="0.01" max="' + max + '" step="0.01" value="' + max + '"></div>'
      + '<div class="field"><label>问题描述</label><textarea id="as-reason" maxlength="200" placeholder="例如：花头有损伤 / 少发一支百合（必填）"></textarea></div>'
      + '<button class="btn" style="width:100%" data-act="submit-aftersale" data-id="' + orderId + '" data-max="' + max + '">提交售后申请</button>'
      + '<button class="btn gray" style="width:100%;margin-top:8px" data-act="goto" data-url="#/aftersale">查看售后记录</button>'
      + '<button class="btn gray" style="width:100%;margin-top:8px" data-act="close-modal">取消</button>'
      + '</div>';
    var modal = $('#modal');
    modal.innerHTML = html;
    modal.hidden = false;
    $$('input[name="as-type"]', modal).forEach(function (r) {
      r.addEventListener('change', function () {
        $$('.pick-item', $('#as-types')).forEach(function (x) { x.classList.toggle('on', r.checked && x.contains(r)); });
      });
    });
  }

  /* 退款记录页 */
  function viewRefund(q) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var tab = q.tab === 'done' ? 'done' : 'doing';
    API.orderList({ showType: 0, page: 1, limit: 60 }).then(function (d) {
      if (seq !== routeSeq) return;
      var all = (d.list || []).filter(function (o) {
        var s = Number(o.orderStatus);
        return s === 202 || s === 203 || Number(o.refundAmount) > 0;
      });
      var list = all.filter(function (o) {
        return tab === 'done' ? Number(o.orderStatus) !== 202 : Number(o.orderStatus) === 202;
      });

      var html = '<div class="crumb"><a href="#/orders">我的订单</a> / 退款记录</div>';
      html += '<div class="section-head"><h2>退款记录</h2><span class="sub">共 ' + all.length + ' 笔退款申请</span></div>';
      html += '<div class="tabbar">'
        + '<button class="' + (tab === 'doing' ? 'on' : '') + '" data-act="goto" data-url="#/refund?tab=doing">退款中</button>'
        + '<button class="' + (tab === 'done' ? 'on' : '') + '" data-act="goto" data-url="#/refund?tab=done">已退款</button>'
        + '<button data-act="goto" data-url="#/aftersale">售后记录</button>'
        + '</div>';

      if (!list.length) {
        html += empty(tab === 'doing' ? '没有正在处理的退款申请' : '还没有已完成的退款');
      } else {
        list.forEach(function (o) {
          var doing = Number(o.orderStatus) === 202;
          var gs = o.goodsList || [];
          html += '<div class="order-card">'
            + '<div class="order-head"><span>订单号：' + esc(o.orderSn) + '</span>'
            + '<span>实付 ¥' + money(o.actualPrice) + '</span>'
            + '<span class="status">' + (doing ? '退款审核中' : '已退款') + '</span></div>';
          gs.slice(0, 3).forEach(function (g) {
            html += '<div class="order-goods">' + imgTag(g.picUrl, g.goodsName)
              + '<div class="t"><b>' + esc(g.goodsName) + '</b><span>× ' + g.number + '</span></div>'
              + '<div style="font-size:14px;color:#c2456a;font-weight:700">¥' + money(Number(g.price) * Number(g.number)) + '</div></div>';
          });
          if (gs.length > 3) html += '<div style="padding:0 16px;font-size:12px;color:#7c6b72">等 ' + gs.length + ' 件商品</div>';
          html += '<div class="refund-info" style="margin:12px 16px 0">退款金额 <b>¥' + money(o.refundAmount || o.actualPrice) + '</b>'
            + (o.refundTime ? ' · 申请于 ' + esc(String(o.refundTime).slice(0, 16)) : '')
            + (o.refundContent ? '<br>退款说明：' + esc(o.refundContent) : '')
            + (doing ? '<br>花店将在 1 个工作日内处理，可在订单详情查看进度' : '<br>款项已按原支付方式退回，请注意查收')
            + '</div>';
          html += '<div class="order-foot"><span class="sum"></span>'
            + '<button class="btn ghost sm" data-act="goto" data-url="#/order/' + o.id + '">订单详情</button></div></div>';
        });
      }
      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('退款记录加载失败：' + e.message);
    });
  }

  /* 售后记录页 */
  function viewAftersale(q) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var statusMap = { all: '', request: 1, recept: 2, refund: 3, reject: 4 };
    var tab = q.tab || 'all';
    var st = statusMap[tab] === undefined ? '' : statusMap[tab];
    var params = { page: 1, limit: 30 };
    if (st !== '') params.status = st;
    /* 「全部」页签不传 status：后端已改为可选参数；
       若碰到未升级的旧包（status 必填会返回 402），逐个状态合并兜底。 */
    var loadAll = st === ''
      ? Promise.all([1, 2, 3, 4, 5].map(function (s) {
        return API.aftersaleList({ status: s, page: 1, limit: 30 })
          .then(function (r) { return (r && r.list) || []; })
          .catch(function () { return []; });
      })).then(function (chunks) {
        var merged = [];
        chunks.forEach(function (c) { c.forEach(function (x) { merged.push(x); }); });
        merged.sort(function (a, b) {
          return String((b.aftersale || {}).addTime || '').localeCompare(String((a.aftersale || {}).addTime || ''));
        });
        return { list: merged };
      })
      : API.aftersaleList(params);

    loadAll.then(function (d) {
      if (seq !== routeSeq) return;
      var list = d.list || [];
      var tabs = [['all', '全部'], ['request', '待审核'], ['recept', '待退款'], ['refund', '已退款'], ['reject', '已拒绝']];

      var html = '<div class="crumb"><a href="#/orders">我的订单</a> / 售后记录</div>';
      html += '<div class="section-head"><h2>售后记录</h2><span class="sub">已收货订单可申请售后退款</span></div>';
      html += '<div class="tabbar">' + tabs.map(function (t) {
        return '<button class="' + (tab === t[0] ? 'on' : '') + '" data-act="goto" data-url="#/aftersale?tab=' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '<button data-act="goto" data-url="#/refund">退款记录</button></div>';

      if (!list.length) {
        html += empty('暂无售后记录');
      } else {
        list.forEach(function (row) {
          var a = row.aftersale || {};
          var info = AFTERSALE_STATUS[Number(a.status)] || ['处理中', 'doing'];
          var gs = row.goodsList || [];
          var typeName = '';
          AFTERSALE_TYPES.forEach(function (t) { if (String(t.v) === String(a.type)) typeName = t.t; });
          html += '<div class="order-card">'
            + '<div class="order-head"><span>售后号：' + esc(a.aftersaleSn || '—') + '</span>'
            + '<span>订单号：' + esc(row.orderSn || a.orderId || '') + '</span>'
            + '<span class="status">' + esc(info[0]) + '</span></div>';
          gs.slice(0, 3).forEach(function (g) {
            html += '<div class="order-goods">' + imgTag(g.picUrl, g.goodsName)
              + '<div class="t"><b>' + esc(g.goodsName) + '</b><span>× ' + g.number + '</span></div></div>';
          });
          html += '<div class="refund-info" style="margin:12px 16px 0">'
            + '售后类型：' + esc(typeName || '—') + ' · 退款金额 <b>¥' + money(a.amount) + '</b>'
            + (row.orderStatusText ? ' · 订单状态：' + esc(row.orderStatusText) : '')
            + '<br>问题描述：' + esc(a.reason || '—')
            + (a.addTime ? '<br>申请时间：' + esc(String(a.addTime).slice(0, 19)) : '')
            + (a.handleTime ? '<br>处理时间：' + esc(String(a.handleTime).slice(0, 19)) : '')
            + (a.comment ? '<br>花店回复：' + esc(a.comment) : '')
            + '</div>';
          html += '<div class="order-foot"><span class="sum"></span>';
          /* 仅「已申请，待审核」（status=1）时用户可取消 */
          if (Number(a.status) === 1) html += '<button class="btn gray sm" data-act="cancel-aftersale" data-id="' + a.id + '">取消申请</button>';
          if (a.orderId) html += '<button class="btn ghost sm" data-act="goto" data-url="#/order/' + a.orderId + '">查看订单</button>';
          html += '</div></div>';
        });
      }
      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('售后记录加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 评价 */
  var STAR_WORDS = ['', '很不满意', '不满意', '一般', '满意', '非常满意'];

  function starPickHtml(v) {
    var s = '';
    for (var i = 1; i <= 5; i++) {
      s += '<span class="' + (i <= v ? 'on' : '') + '" data-act="star-pick" data-v="' + i + '">★</span>';
    }
    return '<div class="star-pick">' + s + '<span class="txt">' + esc(STAR_WORDS[v] || '') + '</span></div>';
  }

  /* 评价弹层：一个订单一条评价，把这一单买的花全部列出来 */
  function openCommentDialog(order) {
    state.commentStar = 5;
    var goods = order.goods || [];
    var listHtml = goods.map(function (g) {
      return '<div class="goods-mini">' + imgTag(g.pic, g.name)
        + '<div class="info"><b>' + esc(g.name) + '</b>'
        + '<span>' + esc(g.spec || '默认规格') + ' × ' + g.num + '</span></div></div>';
    }).join('');
    if (!listHtml) {
      listHtml = '<div class="goods-mini">' + imgTag(order.pic, order.name)
        + '<div class="info"><b>' + esc(order.name) + '</b>'
        + '<span>' + esc(order.spec || '默认规格') + ' × ' + order.num + '</span></div></div>';
    }

    var html = '<div class="modal-box"><h3>评价这笔订单</h3>'
      + '<div class="refund-info">订单号 <b>' + esc(order.sn || '') + '</b> · 共 ' + (goods.length || 1) + ' 种鲜花'
      + '<br>一个订单写一条评价即可，下面的鲜花都会一起展示。</div>'
      + '<div style="max-height:180px;overflow:auto;margin-bottom:6px">' + listHtml + '</div>'
      + '<div class="field" style="margin-top:14px"><label>整体评分</label><div id="star-box">' + starPickHtml(5) + '</div></div>'
      + '<div class="field"><label>评价内容</label>'
      + '<textarea id="comment-content" maxlength="200" placeholder="花新鲜吗？包装好看吗？配送准时吗？说说你这单的整体感受～"></textarea></div>'
      + '<div class="form-tip">好花值得分享：这条评价会显示在订单里每束鲜花的详情页「用户评价」中。</div>'
      + '<button class="btn" style="width:100%;margin-top:12px" data-act="submit-comment"'
      + ' data-order="' + order.orderId + '" data-og="' + (order.og || '') + '" data-goods="' + (order.goodsId || '') + '">发布评价</button>'
      + '<button class="btn gray" style="width:100%;margin-top:8px" data-act="close-modal">稍后再说</button>'
      + '</div>';
    var modal = $('#modal');
    modal.innerHTML = html;
    modal.hidden = false;
  }

  /* 我的评价：待评价 / 已评价，数据来自 /wx/order/mycomment */
  function viewComments(q) {
    if (needLogin()) return;
    loading();
    var seq = routeSeq;
    var showType = Number(q.showType || 0);
    var page = Number(q.page || 1);
    if (!(page >= 1) || isNaN(page)) page = 1;
    var onlyOrder = q.orderId ? String(q.orderId) : '';

    API.orderMyComment({ showType: showType, page: page, limit: 10 }).then(function (d) {
      if (seq !== routeSeq) return;
      var list = d.list || [];
      var pages = Number(d.pages || 1) || 1;
      if (onlyOrder) list = list.filter(function (o) { return String(o.orderId) === onlyOrder; });

      var tabs = [[0, '全部'], [1, '待评价'], [2, '已评价']];
      var html = '<div class="crumb"><a href="#/me">会员中心</a> / 我的评价</div>';
      html += '<div class="section-head"><h2>我的评价</h2><span class="sub">确认收货后可以给鲜花打分、写感受</span></div>';
      html += '<div class="tabbar">' + tabs.map(function (t) {
        return '<button class="' + (t[0] === showType ? 'on' : '') + '" data-act="goto" data-url="#/comments?showType=' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div>';

      if (!list.length) {
        html += empty(showType === 1 ? '暂无待评价的鲜花，确认收货后就可以评价啦～'
          : (showType === 2 ? '还没有发表过评价，去「待评价」看看～' : '暂无可评价的订单'));
      } else {
        list.forEach(function (row) {
          var items = row.goodsList || [];
          /* 一个订单一条评价：状态与按钮都按整单判定，不再逐商品显示 */
          var done = !!row.commented || Number(row.pendingCount || 0) === 0;
          var cm = row.comment || null;
          var first = items[0] || {};
          html += '<div class="order-card">'
            + '<div class="order-head"><span>订单号：' + esc(row.orderSn) + '</span>'
            + '<span>收货时间：' + esc(String(row.confirmTime || row.addTime || '').slice(0, 16) || '—') + '</span>'
            + '<span class="status">' + (done ? '已评价' : '待评价') + '</span></div>';

          items.forEach(function (g) {
            html += '<div class="comment-goods">' + imgTag(g.picUrl, g.goodsName)
              + '<div class="info"><b>' + esc(g.goodsName) + '</b>'
              + '<span>' + esc(specText(g.specifications) || '默认规格') + ' × ' + g.number + '</span></div>'
              + '<div class="act"><a class="btn ghost sm" href="#/detail/' + g.goodsId + '">查看商品</a></div></div>';
          });

          if (done && cm) {
            html += '<div class="refund-info" style="margin:12px 16px 0">'
              + '<span class="star">' + '★'.repeat(Number(cm.star || 0)) + '</span> '
              + esc(String(cm.addTime || '').slice(0, 16))
              + '<br>' + esc(cm.content || '')
              + (cm.adminContent ? '<br>花店回复：' + esc(cm.adminContent) : '')
              + '</div>';
          }

          html += '<div class="order-foot"><span class="sum">本单共 ' + items.length + ' 种鲜花'
            + (done ? ' · 已评价' : ' · 还没评价') + '</span>';
          if (!done) {
            html += '<button class="btn sm" data-act="open-comment"'
              + ' data-order="' + row.orderId + '" data-sn="' + esc(row.orderSn || '') + '"'
              + ' data-og="' + (first.orderGoodsId || '') + '" data-goods="' + (first.goodsId || '') + '"'
              + ' data-items=\'' + encodeURIComponent(JSON.stringify(items.map(function (g) {
                return { name: g.goodsName, pic: g.picUrl, num: g.number, spec: specText(g.specifications) };
              }))) + '\'>'
              + '去评价</button>';
          } else {
            html += '<button class="btn gray sm" data-act="goto" data-url="#/order/' + row.orderId + '">查看订单</button>';
          }
          html += '</div></div>';
        });
      }

      if (pages > 1 && !onlyOrder) {
        html += '<div class="pager">';
        for (var pi = 1; pi <= pages && pi <= 12; pi++) {
          html += '<button class="' + (pi === page ? 'on' : '') + '" data-act="goto" data-url="#/comments?showType=' + showType + '&page=' + pi + '">' + pi + '</button>';
        }
        html += '</div>';
      }
      $('#main').innerHTML = html;
    }).catch(function (e) {
      if (e.unlogin) { unloginToLogin(); return; }
      if (seq !== routeSeq) return;
      $('#main').innerHTML = empty('评价列表加载失败：' + e.message);
    });
  }

  /* ---------------------------------------------------------- 路由 */
  var ROUTES = [
    { re: /^\/$/, view: function () { return viewHome(); } },
    { re: /^\/goods$/, view: function (m, q) { return viewGoodsList(q); } },
    { re: /^\/detail\/(\d+)$/, view: function (m) { return viewDetail(m[1]); } },
    { re: /^\/cart$/, view: function () { return viewCart(); } },
    { re: /^\/checkout$/, view: function (m, q) { return viewCheckout(q); } },
    { re: /^\/orders$/, view: function (m, q) { return viewOrders(q); } },
    { re: /^\/order\/(\d+)$/, view: function (m) { return viewOrderDetail(m[1]); } },
    { re: /^\/login$/, view: function (m, q) { return viewLogin(q); } },
    { re: /^\/me$/, view: function () { return viewMe(); } },
    { re: /^\/profile$/, view: function () { return viewProfile(); } },
    { re: /^\/address$/, view: function (m, q) { return viewAddress(q); } },
    { re: /^\/address-edit$/, view: function (m, q) { return viewAddressEdit(q); } },
    { re: /^\/coupon$/, view: function () { return viewCoupon(); } },
    { re: /^\/groupon$/, view: function (m, q) { return viewGroupon(q); } },
    { re: /^\/my-groupon$/, view: function (m, q) { return viewMyGroupon(q); } },
    { re: /^\/refund$/, view: function (m, q) { return viewRefund(q); } },
    { re: /^\/aftersale$/, view: function (m, q) { return viewAftersale(q); } },
    { re: /^\/comments$/, view: function (m, q) { return viewComments(q); } },
    { re: /^\/topic\/(\d+)$/, view: function (m) { return viewTopic(m[1]); } },
    { re: /^\/about$/, view: function () { return viewAbout(); } }
  ];

  /* 路由代际号：每次 hash 变化 +1。
     各 view 在发起请求前记住房号，异步回调写 DOM 前核对——
     否则上一个页面的慢响应会把新页面整页覆盖（URL 是订单页、内容却是首页）。 */
  var routeSeq = 0;

  function route() {
    clearInterval(heroTimer);
    routeSeq++;
    var h = parseHash();
    renderShell();
    markNav(h.path);
    for (var i = 0; i < ROUTES.length; i++) {
      var m = h.path.match(ROUTES[i].re);
      if (m) {
        ROUTES[i].view(m, h.query);
        return;
      }
    }
    $('#main').innerHTML = empty('页面走丢了，回<a href="#/">首页</a>看看～');
  }

  /* ---------------------------------------------------------- 交互事件 */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');

    /* 轮播 */
    if (act === 'hero-dot') {
      heroGo(Number(el.getAttribute('data-i')));
      startHero(state.heroTotal || 0);
      return;
    }

    /* 登录 / 注册 页签切换 */
    if (act === 'auth-tab') {
      var tabName = el.getAttribute('data-tab') === 'register' ? 'register' : 'login';
      var parts = [];
      if (tabName === 'register') parts.push('tab=register');
      if (state.loginRedirect && state.loginRedirect !== '#/') parts.push('redirect=' + encodeURIComponent(state.loginRedirect));
      go('#/login' + (parts.length ? '?' + parts.join('&') : ''));
      return;
    }

    /* 轮播：左右箭头 */
    if (act === 'hero-prev') { heroGo(heroIndex - 1); startHero(state.heroTotal || 0); return; }
    if (act === 'hero-next') { heroGo(heroIndex + 1); startHero(state.heroTotal || 0); return; }

    /* 排序 / 跳转 */
    if (act === 'goto') {
      go(el.getAttribute('data-url'));
      return;
    }
    if (act === 'sort') {
      var h = parseHash();
      var q = h.query;
      q.sort = el.getAttribute('data-sort');
      q.order = el.getAttribute('data-order');
      q.page = 1;
      go('#/goods?' + Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&'));
      return;
    }

    /* 详情：切换主图 / 规格 / 数量 */
    if (act === 'thumb') {
      $('#main-img').src = el.getAttribute('data-src');
      $$('.gallery-thumbs img').forEach(function (x) { x.classList.toggle('on', x === el); });
      return;
    }
    if (act === 'spec') {
      var name = el.getAttribute('data-name');
      state.detail.spec[name] = el.getAttribute('data-value');
      var row = el.closest('.opts');
      $$('.opt', row).forEach(function (x) { x.classList.toggle('on', x === el); });
      state.detail.product = pickProduct();
      updateStockTip();
      return;
    }
    if (act === 'num') {
      var input = $('#num-input');
      var max = state.detail.product ? Number(state.detail.product.number) : 99;
      /* 已售罄（库存 0）时不要再把 0 写进输入框——之前点和号会显示数量 0，
         再提交时 clamp 又提示「库存仅剩 0 件」，前后提示自相矛盾 */
      if (!(max > 0)) { toast('该规格已售罄'); return; }
      var v = Number(input.value) + Number(el.getAttribute('data-v'));
      if (v < 1) v = 1;
      if (v > max) { v = max; toast('库存仅剩 ' + max + ' 件'); }
      input.value = v;
      return;
    }
    if (act === 'tab') {
      var idx = el.getAttribute('data-tab');
      $$('.tabs button').forEach(function (x) { x.classList.toggle('on', x === el); });
      [0, 1, 2].forEach(function (k) { var p = $('#tab-' + k); if (p) p.hidden = String(k) !== idx; });
      return;
    }

    /* 加入购物车 / 立即购买 */
    if (act === 'add-cart' || act === 'buy-now') {
      if (needLogin()) return;
      var d = state.detail;
      var p = d.product;
      if (!p) { toast('请选择鲜花规格'); return; }
      /* 售罄规格直接挡住，不要等到后端报「库存不足」才有反馈 */
      if (!(Number(p.number) > 0)) { toast('该规格已售罄，换一个规格试试'); return; }
      /* 手输的数量可能为空或超出库存，先修正一次再提交 */
      clampNumberInput();
      var num = Number(($('#num-input') || {}).value || 1);
      if (!num || num < 1) { toast('请输入正确的数量'); return; }
      var body = { goodsId: d.goods.id, productId: p.id, number: num };
      var done = function () {
        syncCart();
        if (act === 'buy-now') return null;
        toast('已加入购物车');
        return null;
      };
      if (act === 'add-cart') {
        API.cartAdd(body).then(done).catch(function (err) { toast(err.message); });
      } else {
        /* 立即购买：fastadd 会用本次数量覆盖购物车里的同规格数量，
           所以这里必须同步一次角标，否则角标和购物车里的数字对不上 */
        API.cartFastAdd(body).then(function (cartId) {
          syncCart();
          /* 普通下单要把拼团上下文清掉，否则会沿用上一次的团购规则价格 */
          state.groupon = null;
          go('#/checkout?cartId=' + cartId);
        }).catch(function (err) { toast(err.message); });
      }
      return;
    }

    /* 购物车操作 */
    if (act === 'cart-num') {
      var id = el.getAttribute('data-id');
      var goodsId = el.getAttribute('data-goods');
      var productId = el.getAttribute('data-product');
      var number = Number(el.getAttribute('data-number')) + Number(el.getAttribute('data-v'));
      if (number < 1) return;
      API.cartUpdate({ id: Number(id), goodsId: Number(goodsId), productId: Number(productId), number: number })
        .then(function () { viewCart(); syncCart(); })
        .catch(function (err) { toast(err.message); });
      return;
    }
    if (act === 'cart-del') {
      if (!confirm('确定删除这束鲜花吗？')) return;
      API.cartDelete({ productIds: [Number(el.getAttribute('data-product'))] })
        .then(function () { viewCart(); syncCart(); toast('已删除'); })
        .catch(function (err) { toast(err.message); });
      return;
    }
    if (act === 'cart-check') {
      API.cartChecked({ productIds: [Number(el.getAttribute('data-product'))], isChecked: el.checked ? 1 : 0 })
        .then(function () { viewCart(); syncCart(); })
        .catch(function (err) { toast(err.message); });
      return;
    }
    if (act === 'checkout-cart') {
      /* 从购物车「去结算」：必须丢掉上一次「立即购买」残留在结算页状态里的 cartId，
         也要丢掉拼团上下文，否则后端只结算那一条 fastadd 记录 / 误按拼团价下单，
         购物车里勾选的其它商品全被忽略。 */
      state.checkout = null;
      state.groupon = null;
      go('#/checkout');
      return;
    }

    /* 结算页 */
    if (act === 'new-address') { go('#/address-edit?from=checkout'); return; }
    if (act === 'pick-address') { go('#/address?from=checkout'); return; }
    if (act === 'use-address') {
      var ck = state.checkout;
      if (ck) ck.addressId = Number(el.getAttribute('data-id'));
      go('#/checkout');
      return;
    }
    if (act === 'pick-coupon') { openCouponPicker(); return; }
    if (act === 'coupon-unavailable') {
      toast('该券需满 ¥' + money(el.getAttribute('data-min')) + ' 才能使用');
      return;
    }
    if (act === 'coupon-center') { closeModal(); go('#/coupon'); return; }
    if (act === 'choose-coupon') {
      var ck2 = state.checkout;
      ck2.couponId = Number(el.getAttribute('data-cid') || -1);
      ck2.userCouponId = Number(el.getAttribute('data-id') || -1);
      ck2.couponName = ck2.userCouponId > 0 ? (el.getAttribute('data-name') || '') : '';
      closeModal();
      go('#/checkout');
      return;
    }
    if (act === 'close-modal') { closeModal(); return; }
    if (act === 'submit-order') { submitOrder(); return; }

    /* 弹层里的单选块：点 label 时高亮会跟着走（浏览器随后触发 change，
       但这里先切一次，避免只点到文字区域时高亮不刷新） */
    if (act === 'pick-radio') {
      var group = el.getAttribute('data-group');
      var box = $('#' + group);
      if (box) {
        $$('.pick-item', box).forEach(function (x) { x.classList.toggle('on', x === el); });
        var radio = $('input', el);
        if (radio) radio.checked = true;
      }
      return;
    }

    /* 订单操作 */
    if (act === 'order-pay') {
      API.orderMockPay({ orderId: Number(el.getAttribute('data-id')) })
        .then(function () { toast('支付成功（演示环境模拟支付）'); route(); })
        .catch(function (err) { toast(err.message); });
      return;
    }
    if (act === 'order-cancel') {
      if (!confirm('确定取消这个订单吗？')) return;
      API.orderCancel({ orderId: Number(el.getAttribute('data-id')) })
        .then(function () { toast('订单已取消'); route(); })
        .catch(function (err) { toast(err.message); });
      return;
    }
    if (act === 'order-confirm') {
      API.orderConfirm({ orderId: Number(el.getAttribute('data-id')) })
        .then(function () { toast('已确认收货'); route(); })
        .catch(function (err) { toast(err.message); });
      return;
    }
    if (act === 'order-delete') {
      if (!confirm('确定删除这个订单吗？')) return;
      API.orderDelete({ orderId: Number(el.getAttribute('data-id')) })
        .then(function () { toast('订单已删除'); route(); })
        .catch(function (err) { toast(err.message); });
      return;
    }

    /* 申请退款（待发货） */
    if (act === 'ask-refund') {
      openRefundDialog(Number(el.getAttribute('data-id')), el.getAttribute('data-price'));
      return;
    }
    if (act === 'submit-refund') {
      var rid = Number(el.getAttribute('data-id'));
      var reason = ($('#refund-reasons input:checked') || {}).value || '';
      var note = (($('#refund-note') || {}).value || '').trim();
      var rtext = reason + (note ? '：' + note : '');
      el.disabled = true;
      API.orderRefund({ orderId: rid, reason: rtext || '用户申请退款' }).then(function () {
        closeModal();
        toast('退款申请已提交，花店将在 1 个工作日内处理');
        route();
      }).catch(function (err) {
        el.disabled = false;
        if (err.unlogin) { unloginToLogin(); return; }
        toast(err.message || '退款申请提交失败');
      });
      return;
    }

    /* 申请售后（已收货） */
    if (act === 'ask-aftersale') {
      openAftersaleDialog(Number(el.getAttribute('data-id')), el.getAttribute('data-price'));
      return;
    }
    if (act === 'submit-aftersale') {
      var aid = Number(el.getAttribute('data-id'));
      var atype = ($('#as-types input:checked') || {}).value;
      var aamount = Number(($('#as-amount') || {}).value || 0);
      var areason = (($('#as-reason') || {}).value || '').trim();
      var amax = Number(el.getAttribute('data-max') || 0);
      if (atype === undefined) { toast('请选择售后类型'); return; }
      if (!(aamount > 0)) { toast('请输入退款金额'); return; }
      if (aamount > amax) { toast('退款金额不能超过 ¥' + money(amax)); return; }
      if (!areason) { toast('请填写问题描述'); return; }
      el.disabled = true;
      API.aftersaleSubmit({ orderId: aid, type: Number(atype), amount: aamount, reason: areason })
        .then(function () {
          closeModal();
          toast('售后申请已提交，请在「售后记录」查看进度');
          go('#/aftersale');
        }).catch(function (err) {
          el.disabled = false;
          if (err.unlogin) { unloginToLogin(); return; }
          toast(err.message || '售后申请提交失败');
        });
      return;
    }
    if (act === 'cancel-aftersale') {
      if (!confirm('确定取消这次售后申请吗？')) return;
      API.aftersaleCancel({ id: Number(el.getAttribute('data-id')) })
        .then(function () { toast('售后申请已取消'); viewAftersale(parseHash().query); })
        .catch(function (err) { toast(err.message); });
      return;
    }

    /* 拼团：开团 / 参团 */
    if (act === 'start-team') {
      startGrouponOrder(el.getAttribute('data-goods'), el.getAttribute('data-rules'), 0);
      return;
    }
    if (act === 'join-team') {
      /* 先看团详情（团长、还差几人），确认后再下单，避免误点直接进结算页 */
      openTeamDialog(Number(el.getAttribute('data-id')));
      return;
    }
    if (act === 'confirm-join') {
      closeModal();
      startGrouponOrder(el.getAttribute('data-goods'), el.getAttribute('data-rules'), el.getAttribute('data-id'));
      return;
    }

    /* 评价：以订单为主体 */
    if (act === 'open-comment') {
      var goodsList = [];
      try {
        goodsList = JSON.parse(decodeURIComponent(el.getAttribute('data-items') || ''));
      } catch (e) { goodsList = []; }
      openCommentDialog({
        orderId: el.getAttribute('data-order'),
        sn: el.getAttribute('data-sn'),
        og: el.getAttribute('data-og'),
        goodsId: el.getAttribute('data-goods'),
        goods: goodsList
      });
      return;
    }
    if (act === 'star-pick') {
      var v = Number(el.getAttribute('data-v'));
      state.commentStar = v;
      var box = $('#star-box');
      if (box) box.innerHTML = starPickHtml(v);
      return;
    }
    if (act === 'submit-comment') {
      var content = (($('#comment-content') || {}).value || '').trim();
      if (!content) { toast('说两句评价内容吧～'); return; }
      var oid = Number(el.getAttribute('data-order'));
      var ogId = Number(el.getAttribute('data-og'));
      var goodsId = Number(el.getAttribute('data-goods'));
      var star = Number(state.commentStar || 5);
      var body = { content: content, star: star, hasPicture: false, picUrls: [] };
      el.disabled = true;
      var ok = function () {
        closeModal();
        toast('评价成功，这笔订单已标记为已评价');
        viewComments(parseHash().query);
      };
      /* 按订单提交（一单一条）。老接口参数 orderGoodsId 仍保留兼容，
         后端会据此反查订单；若本单已被评价过则退回普通商品评价。 */
      var payload = oid > 0 ? Object.assign({ orderId: oid }, body) : Object.assign({ orderGoodsId: ogId }, body);
      API.orderComment(payload)
        .then(ok)
        .catch(function (err) {
          if (err.unlogin) { unloginToLogin(); return; }
          if (err.errno === 726 /* ORDER_COMMENTED */) {
            return API.commentPost(Object.assign({ type: 0, valueId: goodsId }, body)).then(ok);
          }
          el.disabled = false;
          toast(err.message || '评价提交失败');
        });
      return;
    }

    /* 地址 */
    if (act === 'addr-del') {
      if (!confirm('确定删除这个地址吗？')) return;
      API.addressDelete({ id: Number(el.getAttribute('data-id')) })
        .then(function () { toast('地址已删除'); route(); })
        .catch(function (err) { toast(err.message); });
      return;
    }
    /* 省市区：下拉选择 <-> 手动填写 互相切换 */
    if (act === 'addr-region-mode') {
      var addrForm = $('form[data-act="address-form"]');
      if (!addrForm) return;
      var mode = addrForm.getAttribute('data-region-mode') === 'manual' ? 'select' : 'manual';
      addrForm.setAttribute('data-region-mode', mode);
      var boxSelect = $('#region-select');
      var boxManual = $('#region-manual');
      if (boxSelect) boxSelect.hidden = (mode === 'manual');
      if (boxManual) boxManual.hidden = (mode !== 'manual');
      el.textContent = mode === 'manual' ? '改为下拉选择' : '手动填写';
      if (mode === 'select') {
        /* 从手写的省市区名字反查编码，尽量把下拉框定位到已有地址 */
        var hitCode = areaMatch(addrForm.province.value.trim(), addrForm.city.value.trim(), addrForm.county.value.trim());
        state.addrRegion = hitCode ? areaCodes(hitCode) : { province: '', city: '', county: '' };
        renderRegionSelects();
      }
      syncRegionToForm();
      return;
    }

    /* 优惠券领取 */
    if (act === 'receive-coupon') {
      if (needLogin()) return;
      API.couponReceive({ couponId: Number(el.getAttribute('data-id')) })
        .then(function () {
          toast('领取成功，去下单吧～');
          /* 领完的券不再出现在领券中心，直接刷新页面 */
          if ((location.hash || '').indexOf('#/coupon') === 0) {
            viewCoupon();
          }
        })
        .catch(function (err) { toast(err.message); });
      return;
    }

    /* 退出 */
    if (act === 'logout') {
      API.logout().catch(function () { });
      API.token.set('', null);
      state.cartCount = 0;
      /* 结算页 / 详情页的内存状态一并清掉，
         否则换个账号登录会复用上一个账号的 cartId、地址、优惠券 */
      state.checkout = null;
      state.detail = null;
      state.groupon = null;
      toast('已退出登录');
      go('#/');
      return;
    }
  });

  /* 表单提交 */
  document.addEventListener('submit', function (e) {
    var form = e.target;
    var act = form.getAttribute('data-act');
    if (!act) return;
    e.preventDefault();

    if (act === 'search-form') {
      var kw = form.keyword.value.trim();
      if (!kw) return;
      go('#/goods?keyword=' + encodeURIComponent(kw));
      return;
    }

    if (act === 'login-form') {
      var username = form.username.value.trim();
      var password = form.password.value;
      if (!username || !password) { toast('请输入账号和密码'); return; }
      API.login(username, password).then(function (d) {
        API.token.set(d.token, d.userInfo);
        toast('登录成功，欢迎回来');
        syncCart();
        /* 登录接口返回的 nickName 有可能还是账号名（历史行为），
           拉一次 /wx/auth/info 把真实昵称同步进本地用户信息，顶栏才不会一直显示账号 */
        API.userInfo().then(function (info) {
          var u = API.token.user() || {};
          if (info && info.nickName) { u.nickName = info.nickName; }
          if (info && info.username) { u.username = info.username; }
          API.token.set(API.token.get(), u);
          renderShell();
        }).catch(function () { });
        var redir = state.loginRedirect || '#/';
        state.loginRedirect = '#/';   /* 跳转用一次就作废，避免下次登录被带到旧目标页 */
        go(redir);
      }).catch(function (err) {
        toast(err.message || '登录失败');
      });
      return;
    }

    /* 注册 */
    if (act === 'register-form') {
      var rUser = form.username.value.trim();
      var rPwd = form.password.value;
      var rPwd2 = form.password2.value;
      var rNick = form.nickname.value.trim();
      var rMobile = form.mobile.value.trim();
      if (!rUser) { toast('请填写账号'); form.username.focus(); return; }
      if (!/^[A-Za-z0-9_]{3,20}$/.test(rUser)) { toast('账号需 3-20 位字母、数字或下划线'); form.username.focus(); return; }
      if (!rPwd || rPwd.length < 6) { toast('密码至少 6 位'); form.password.focus(); return; }
      if (rPwd !== rPwd2) { toast('两次输入的密码不一致'); form.password2.focus(); return; }
      if (rMobile && !isMobile(rMobile)) { toast('手机号格式不正确，请输入 11 位手机号'); form.mobile.focus(); return; }
      API.register({ username: rUser, password: rPwd, nickname: rNick, mobile: rMobile }).then(function (d) {
        API.token.set(d.token, d.userInfo);
        toast('注册成功，已自动登录');
        syncCart();
        var redir = state.loginRedirect || '#/';
        state.loginRedirect = '#/';   /* 同登录：redirect 用一次即作废 */
        go(redir);
      }).catch(function (err) {
        toast(err.message || '注册失败');
      });
      return;
    }

    if (act === 'address-form') {
      var id = Number(form.getAttribute('data-id') || 0);
      var from = form.getAttribute('data-from') || '';
      /* 先把手写/下拉的省市区同步成统一字段 */
      syncRegionToForm();
      var body = {
        id: id || undefined,
        name: form.name.value.trim(),
        tel: form.mobile.value.trim(),
        province: form.province.value.trim(),
        city: form.city.value.trim(),
        county: form.county.value.trim(),
        areaCode: form.areaCode.value.trim(),
        addressDetail: form.addressDetail.value.trim(),
        isDefault: form.isDefault.checked ? 1 : 0
      };
      /* 逐项校验，尽量告诉用户到底哪里填错了（尤其是手机号位数） */
      if (!body.name) { toast('请填写收货人姓名'); form.name.focus(); return; }
      if (!body.tel) { toast('请填写手机号'); form.mobile.focus(); return; }
      if (!isMobile(body.tel)) { toast('手机号格式不正确，请输入 11 位手机号'); form.mobile.focus(); return; }
      if (!body.province || !body.city || !body.county) { toast('请选择省 / 市 / 区县'); return; }
      if (!body.areaCode) { toast('请选择省 / 市 / 区县'); return; }
      if (!body.addressDetail) { toast('请填写详细地址（街道、门牌号）'); form.addressDetail.focus(); return; }
      API.addressSave(body).then(function (savedId) {
        toast('地址已保存');
        if (from === 'checkout') {
          /* 在结算流程里新增/修改地址后，直接带着这条地址回到结算页 */
          var ck = state.checkout || (state.checkout = {});
          if (Number(savedId) > 0) ck.addressId = Number(savedId);
          go('#/checkout');
        } else {
          go('#/address');
        }
      }).catch(function (err) { toast(err.message || '地址保存失败'); });
      return;
    }

    if (act === 'profile-form') {
      var nickname = form.nickname.value.trim();
      if (!nickname) { toast('请填写昵称'); form.nickname.focus(); return; }
      var gender = 0;
      $$('input[name="gender"]', form).forEach(function (r) { if (r.checked) gender = Number(r.value); });
      API.updateProfile({ nickname: nickname, gender: gender }).then(function () {
        var u = API.token.user() || {};
        u.nickName = nickname;
        u.gender = gender;
        API.token.set(API.token.get(), u);
        toast('个人信息已更新');
        renderShell();
        go('#/me');
      }).catch(function (err) { toast(err.message || '保存失败'); });
      return;
    }
  });

  /* 下拉框 / 数量输入框：change 事件（省市区联动、购物车数量手输） */
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var act = t.getAttribute('data-act');

    if (act === 'addr-province') {
      state.addrRegion = { province: t.value, city: '', county: '' };
      renderRegionSelects();
      syncRegionToForm();
      return;
    }
    if (act === 'addr-city') {
      state.addrRegion.city = t.value;
      state.addrRegion.county = '';
      renderRegionSelects();
      syncRegionToForm();
      return;
    }
    if (act === 'addr-county') {
      state.addrRegion.county = t.value;
      syncRegionToForm();
      return;
    }

    /* 购物车数量允许直接输入，失焦后提交 */
    if (t.classList && t.classList.contains('cart-qty')) {
      var num = parseInt(t.value, 10);
      if (isNaN(num) || num < 1) num = 1;
      t.value = num;
      API.cartUpdate({
        id: Number(t.getAttribute('data-id')),
        goodsId: Number(t.getAttribute('data-goods')),
        productId: Number(t.getAttribute('data-product')),
        number: num
      }).then(function () { viewCart(); syncCart(); })
        .catch(function (err) { toast(err.message); viewCart(); });
      return;
    }
  });

  /* 输入框：只允许数字（数量），以及手动填写省市区时同步编码 */
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.id === 'num-input' || (t.classList && t.classList.contains('cart-qty'))) {
      var v = String(t.value).replace(/[^\d]/g, '');
      if (v !== t.value) t.value = v;
      return;
    }
    if (t.name === 'province' || t.name === 'city' || t.name === 'county') {
      var af = $('form[data-act="address-form"]');
      if (af && af.getAttribute('data-region-mode') === 'manual') syncRegionToForm();
    }
  });

  /* 商品详情的数量输入框：失焦时做一次边界修正 */
  document.addEventListener('blur', function (e) {
    if (e.target && e.target.id === 'num-input') clampNumberInput();
  }, true);

  /* ---------------------------------------------------------- 结算相关辅助 */
  /* 优惠券选择弹层：可选 / 不可选都给反馈，并标出当前已选的那张 */
  function openCouponPicker() {
    var ck = state.checkout;
    if (!ck) return;
    API.couponSelect({ cartId: ck.cartId, grouponRulesId: Number(ck.grouponRulesId || 0) }).then(function (d) {
      var list = d.list || [];
      var current = Number(ck.userCouponId || -1);
      var html = '<div class="modal-box"><h3>选择优惠券</h3>';
      html += '<div class="coupon-pick' + (current <= 0 ? ' on' : '') + '"'
        + ' data-act="choose-coupon" data-id="-1" data-cid="-1">'
        + '<div class="i"><b>不使用优惠券</b><span>按订单原价支付</span></div>'
        + (current <= 0 ? '<em class="picked">已选</em>' : '')
        + '</div>';
      if (!list.length) {
        html += '<div class="empty" style="padding:20px 0">还没有领取过优惠券，去领券中心看看～</div>';
      }
      list.forEach(function (c) {
        var on = Number(c.id) === current;
        var attrs = c.available
          ? ' data-act="choose-coupon" data-id="' + c.id + '" data-cid="' + c.cid + '" data-name="' + esc(c.name) + '"'
          : ' data-act="coupon-unavailable" data-min="' + money(c.min) + '"';
        html += '<div class="coupon-pick' + (c.available ? '' : ' disabled') + (on ? ' on' : '') + '"' + attrs + '>'
          + '<div class="a">' + money(c.discount) + '</div>'
          + '<div class="i"><b>' + esc(c.name) + '</b><span>满 ' + money(c.min) + ' 元可用 · '
          + (c.available ? '可用' : '不可用（订单金额未满）') + '</span></div>'
          + (on ? '<em class="picked">已选</em>' : '')
          + '</div>';
      });
      html += '<button class="btn gray" style="width:100%;margin-top:8px" data-act="coupon-center">去领券中心</button>';
      html += '<button class="btn gray" style="width:100%;margin-top:8px" data-act="close-modal">关闭</button></div>';
      var modal = $('#modal');
      modal.innerHTML = html;
      modal.hidden = false;
    }).catch(function (err) {
      toast(err.message);
    });
  }

  function closeModal() {
    var modal = $('#modal');
    modal.hidden = true;
    modal.innerHTML = '';
  }

  function submitOrder() {
    var ck = state.checkout;
    if (!ck || !ck.data) return;
    var addr = ck.data.checkedAddress || {};
    if (!addr.id) { toast('请先选择或新增收货地址'); return; }
    var msgEl = $('#order-message');
    var body = {
      cartId: ck.cartId,
      addressId: addr.id,
      couponId: ck.couponId,
      userCouponId: ck.userCouponId,
      message: msgEl ? msgEl.value.trim() : '',
      grouponRulesId: Number(ck.grouponRulesId || 0),
      grouponLinkId: Number(ck.grouponLinkId || 0)
    };
    API.orderSubmit(body).then(function (d) {
      var linkId = (typeof d === 'object' && d !== null) ? Number(d.grouponLinkId || 0) : 0;
      state.checkout = null;
      state.groupon = null;
      syncCart();
      toast(body.grouponRulesId > 0 ? '拼团下单成功，快邀请花友凑人吧！' : '订单提交成功，请完成支付');
      var orderId = (typeof d === 'object' && d !== null) ? (d.orderId || d.id) : d;
      if (orderId) {
        go('#/order/' + orderId);
      } else if (linkId) {
        go('#/my-groupon');
      } else {
        go('#/orders?showType=1');
      }
    }).catch(function (err) {
      toast(err.message || '下单失败');
    });
  }

  /* ---------------------------------------------------------- 启动 */
  window.addEventListener('hashchange', route);
  window.addEventListener('DOMContentLoaded', function () {
    route();
    syncCart();
  });
  if (document.readyState !== 'loading') {
    route();
    syncCart();
  }
})();
