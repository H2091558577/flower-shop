var util = require('../../../utils/util.js');
var api = require('../../../config/api.js');
var pay = require('../../../utils/pay.js');

Page({
  data: {
    orderList: [],
    showType: 0,
    page: 1,
    limit: 10,
    totalPages: 1
  },
  onLoad: function(options) {
    // 页面初始化 options为页面跳转所带来的参数
    let that = this
    try {
      var tab = wx.getStorageSync('tab');

      this.setData({
        showType: tab
      });
    } catch (e) {}

  },
  getOrderList() {
    let that = this;
    util.request(api.OrderList, {
      showType: that.data.showType,
      page: that.data.page,
      limit: that.data.limit
    }).then(function(res) {
      if (res.errno === 0) {
        console.log(res.data);
        that.setData({
          orderList: that.data.orderList.concat(res.data.list),
          totalPages: res.data.pages
        });
      }
    });
  },
  onReachBottom() {
    if (this.data.totalPages > this.data.page) {
      this.setData({
        page: this.data.page + 1
      });
      this.getOrderList();
    } else {
      wx.showToast({
        title: '没有更多订单了',
        icon: 'none',
        duration: 2000
      });
      return false;
    }
  },
  switchTab: function(event) {
    let showType = event.currentTarget.dataset.index;
    this.setData({
      orderList: [],
      showType: showType,
      page: 1,
      limit: 10,
      totalPages: 1
    });
    this.getOrderList();
  },
  // 列表页直接"确认收货"（不用点进订单详情）
  confirmOrder: function(event) {
    let that = this;
    let orderId = event.currentTarget.dataset.id;
    wx.showModal({
      title: '',
      content: '确认已经收到这束鲜花了吗？',
      success: function(res) {
        if (!res.confirm) {
          return;
        }
        util.request(api.OrderConfirm, {
          orderId: orderId
        }, 'POST').then(function(res) {
          if (res.errno === 0) {
            wx.showToast({
              title: '确认收货成功'
            });
            that.setData({
              orderList: [],
              page: 1,
              totalPages: 1
            });
            that.getOrderList();
          } else {
            util.showErrorToast(res.errmsg);
          }
        });
      }
    });
  },
  // 列表页直接"去付款"
  payOrder: function(event) {
    let that = this;
    let orderId = event.currentTarget.dataset.id;
    pay.payOrder(orderId, {
      success: function() {
        wx.showToast({
          title: '支付成功',
          icon: 'success'
        });
        that.setData({
          orderList: [],
          page: 1,
          totalPages: 1
        });
        that.getOrderList();
      },
      fail: function(msg) {
        util.showErrorToast(msg || '支付失败');
      }
    });
  },
  // 列表页直接"删除订单"
  deleteOrder: function(event) {
    let that = this;
    let orderId = event.currentTarget.dataset.id;
    wx.showModal({
      title: '',
      content: '确定要删除这个订单吗？',
      success: function(res) {
        if (!res.confirm) {
          return;
        }
        util.request(api.OrderDelete, {
          orderId: orderId
        }, 'POST').then(function(res) {
          if (res.errno === 0) {
            wx.showToast({
              title: '删除成功'
            });
            that.setData({
              orderList: [],
              page: 1,
              totalPages: 1
            });
            that.getOrderList();
          } else {
            util.showErrorToast(res.errmsg);
          }
        });
      }
    });
  },
  onReady: function() {
    // 页面渲染完成
  },
  onShow: function() {
    // 页面显示
    this.getOrderList();
  },
  onHide: function() {
    // 页面隐藏
  },
  onUnload: function() {
    // 页面关闭
  }
})