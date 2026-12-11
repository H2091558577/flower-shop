var util = require('../../utils/util.js');
var api = require('../../config/api.js');

var app = getApp();

Page({
  data: {
    couponList: [],
    page: 1,
    limit: 10,
    count: 0,
    scrollTop: 0,
    showPage: false
  },


  /**
   * 生命周期函数--监听页面加载
   */
  onLoad: function (options) {
    this.getCouponList();
  },

  /**
   * 生命周期函数--监听页面初次渲染完成
   */
  onReady: function () {

  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow: function () {
    // 领取后从「我的优惠券」返回时，同步一下已领取状态
    if (this._loaded) {
      this.getCouponList();
    }
    this._loaded = true;
  },

  /**
   * 生命周期函数--监听页面隐藏
   */
  onHide: function () {

  },

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload: function () {

  },

  /**
   * 页面相关事件处理函数--监听用户下拉动作
   */
  onPullDownRefresh: function () {
    this.getCouponList();
    wx.stopPullDownRefresh();
  },

  /**
   * 页面上拉触底事件的处理函数
   */
  onReachBottom: function () {

  },

  /**
   * 用户点击右上角分享
   */
  onShareAppMessage: function () {

  },
  getCouponList: function () {

    let that = this;
    that.setData({
      scrollTop: 0,
      showPage: false,
      couponList: []
    });
    // 页面渲染完成
    wx.showToast({
      title: '加载中...',
      icon: 'loading',
      duration: 2000
    });

    // 同时取「全部可领券」和「我已领取的券」，
    // 已领取的券在领券中心标成「已领取」，不会出现“领过就消失/点进去又提示已领取”的情况
    let listRequest = util.request(api.CouponList, {
      page: that.data.page,
      limit: that.data.limit
    });
    let myRequest = app.globalData.hasLogin
      ? util.request(api.CouponMyList, { page: 1, limit: 100 })
      : Promise.resolve({ errno: -1 });

    Promise.all([listRequest, myRequest]).then(function (results) {
      let listRes = results[0];
      let myRes = results[1];
      if (listRes.errno === 0) {
        let received = {};
        if (myRes && myRes.errno === 0 && myRes.data && myRes.data.list) {
          myRes.data.list.forEach(function (c) {
            received[c.cid || c.couponId] = true;
          });
        }
        let list = (listRes.data.list || []).map(function (c) {
          c.received = !!received[c.id];
          return c;
        });
        that.setData({
          scrollTop: 0,
          couponList: list,
          showPage: true,
          count: listRes.data.total
        });
      } else {
        util.showErrorToast(listRes.errmsg || '优惠券加载失败');
      }
      wx.hideToast();
    }).catch(function () {
      wx.hideToast();
      util.showErrorToast('网络异常，优惠券加载失败');
    });

  },
  getCoupon(e) {
    let coupon = null;
    let couponId = e.currentTarget.dataset.index;
    let list = this.data.couponList || [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].id == couponId) {
        coupon = list[i];
        break;
      }
    }
    if (coupon && coupon.received) {
      wx.showToast({
        title: '已经领取过，可在「我的优惠券」查看',
        icon: 'none',
        duration: 1500
      });
      return;
    }
    if (!app.globalData.hasLogin) {
      wx.navigateTo({
        url: "/pages/auth/login/login"
      });
      return;
    }

    util.request(api.CouponReceive, {
      couponId: couponId
    }, 'POST').then(res => {
      if (res.errno === 0) {
        wx.showToast({
          title: "领取成功"
        });
        // 领取成功后刷新，把这张券标成「已领取」，避免重复点击
        this.getCouponList();
      }
      else {
        util.showErrorToast(res.errmsg);
        // 740 = 已经领取过，同样刷新状态
        if (res.errno === 740) {
          this.getCouponList();
        }
      }
    }).catch(function () {
      util.showErrorToast('网络异常，领取失败');
    })
  },
  nextPage: function (event) {
    var that = this;
    if (this.data.page > that.data.count / that.data.limit) {
      return true;
    }

    that.setData({
      page: that.data.page + 1
    });

    this.getCouponList();

  },
  prevPage: function (event) {
    if (this.data.page <= 1) {
      return false;
    }

    var that = this;
    that.setData({
      page: that.data.page - 1
    });
    this.getCouponList();
  }
})
