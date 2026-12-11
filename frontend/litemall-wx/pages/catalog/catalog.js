var util = require('../../utils/util.js');
var api = require('../../config/api.js');

Page({
  data: {
    // 左侧：大分类 + 其小分类。后端 allList 的 key 是字符串ID，
    // WXML 里用 item.id（数字）去索引对象并不可靠，所以在 JS 里先拼成数组，
    // 结构与网页版客户端的「鲜花类目」侧栏一致。
    navList: [],
    currentId: '',
    currentName: '全部鲜花',
    // 右侧：直接展示该分类下的鲜花，不再需要点进二级页面
    goodsList: [],
    page: 1,
    limit: 10,
    pages: 1,
    total: 0,
    loading: false,
    finished: false,
    goodsCount: 0
  },
  onLoad: function (options) {
    this.getCatalog();
    this.getGoodsList(true);
  },
  onPullDownRefresh() {
    // getGoodsList 是异步的，必须等它回来再 stopPullDownRefresh，
    // 否则下拉动画会在数据到达前就收起，看起来像没刷新。
    this.getCatalog();
    var that = this;
    this.getGoodsList(true).then(function () {
      wx.stopPullDownRefresh();
    }).catch(function () {
      wx.stopPullDownRefresh();
    });
  },
  // 触底加载下一页
  onReachBottom() {
    if (this.data.loading || this.data.finished) {
      return;
    }
    this.getGoodsList(false);
  },
  getCatalog: function () {
    let that = this;
    util.request(api.CatalogAll).then(function (res) {
      var d = res.data || {};
      var l1 = d.categoryList || [];
      var all = d.allList || {};
      // 组装成 [{ id, name, children: [...] }]，模板直接遍历数组
      var navList = l1.map(function (c) {
        var children = all[String(c.id)] || all[c.id] || [];
        return {
          id: c.id,
          name: c.name,
          children: (children || []).map(function (s) {
            return { id: s.id, name: s.name };
          })
        };
      });
      that.setData({ navList: navList });
    });
  },
  getGoodsList: function (reset) {
    let that = this;
    var page = reset ? 1 : that.data.page + 1;
    if (!reset && page > that.data.pages) {
      that.setData({ finished: true });
      return Promise.resolve();
    }

    that.setData({ loading: true });
    if (reset) {
      wx.showLoading({ title: '加载中...' });
    }

    var params = { page: page, limit: that.data.limit };
    if (that.data.currentId) {
      params.categoryId = that.data.currentId;
    }

    // 返回 Promise，供下拉刷新等调用方判断「数据已到位」
    return util.request(api.GoodsList, params).then(function (res) {
      var d = res.data || {};
      var list = d.list || [];
      that.setData({
        goodsList: reset ? list : that.data.goodsList.concat(list),
        page: d.page || page,
        pages: d.pages || 1,
        total: d.total || 0,
        finished: (d.page || page) >= (d.pages || 1),
        loading: false
      });
      if (reset) {
        wx.hideLoading();
        // 切换分类后回到顶部，避免停留在上一页的滚动位置
        wx.pageScrollTo({ scrollTop: 0, duration: 200 });
        that.getGoodsCount();
      }
    }).catch(function () {
      that.setData({ loading: false });
      if (reset) {
        wx.hideLoading();
      }
    });
  },
  // 顶部搜索框文案用的鲜花总数（与分类无关，只在进入页面时取一次）
  getGoodsCount: function () {
    let that = this;
    return util.request(api.GoodsCount).then(function (res) {
      that.setData({ goodsCount: res.data });
    });
  },
  // 点击左侧大分类或其小分类：右侧立即换成该分类的花
  switchCate: function (event) {
    // 「全部鲜花」的 data-id 为空，小程序 dataset 可能给到 undefined，统一成 ''
    var id = event.currentTarget.dataset.id;
    id = (id === undefined || id === null) ? '' : id;
    var name = event.currentTarget.dataset.name || '全部鲜花';
    if (String(this.data.currentId) === String(id)) {
      return false;
    }
    this.setData({
      currentId: id,
      currentName: name,
      goodsList: [],
      page: 1,
      pages: 1,
      total: 0,
      finished: false
    });
    this.getGoodsList(true);
  },
  goGoodsDetail: function (event) {
    var id = event.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/goods/goods?id=' + id });
  },
  goSearch: function () {
    wx.navigateTo({ url: '/pages/search/search' });
  },
  onReady: function () {},
  onShow: function () {},
  onHide: function () {},
  onUnload: function () {}
})
