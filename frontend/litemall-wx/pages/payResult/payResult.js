var util = require('../../utils/util.js');
var api = require('../../config/api.js');
var pay = require('../../utils/pay.js');

var app = getApp();
Page({
  data: {
    status: false,
    orderId: 0
  },
  onLoad: function(options) {
    // 页面初始化 options为页面跳转所带来的参数
    this.setData({
      orderId: options.orderId,
      status: options.status === '1' ? true : false
    })
  },
  onReady: function() {

  },
  onShow: function() {
    // 页面显示

  },
  onHide: function() {
    // 页面隐藏

  },
  onUnload: function() {
    // 页面关闭

  },
  payOrder() {
    let that = this;
    // 先走微信支付，无商户号时自动回退到演示环境的模拟支付
    pay.payOrder(that.data.orderId, {
      success: function () {
        that.setData({
          status: true
        });
      },
      fail: function (msg) {
        util.showErrorToast(msg || '支付失败');
      }
    });
  }
})