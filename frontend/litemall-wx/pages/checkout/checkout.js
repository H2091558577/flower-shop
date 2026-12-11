var util = require('../../utils/util.js');
var api = require('../../config/api.js');
var pay = require('../../utils/pay.js');

var app = getApp();

Page({
  data: {
    checkedGoodsList: [],
    checkedAddress: {},
    availableCouponLength: 0, // 可用的优惠券数量
    goodsTotalPrice: 0.00, //商品总价
    freightPrice: 0.00, //快递费
    couponPrice: 0.00, //优惠券的价格
    grouponPrice: 0.00, //团购优惠价格
    orderTotalPrice: 0.00, //订单总价
    actualPrice: 0.00, //实际需要支付的总价
    cartId: 0,
    addressId: 0,
    couponId: 0,
    userCouponId: 0,
    message: '',
    grouponLinkId: 0, //参与的团购
    grouponRulesId: 0, //团购规则ID
    isSubmitting: false // 防止重复点击
  },
  onLoad: function(options) {
    // 页面初始化 options为页面跳转所带来的参数
  },

  //获取checkou信息
  getCheckoutInfo: function(retry) {
    let that = this;
    util.request(api.CartCheckout, {
      cartId: that.data.cartId,
      addressId: that.data.addressId,
      couponId: that.data.couponId,
      userCouponId: that.data.userCouponId,
      grouponRulesId: that.data.grouponRulesId
    }).then(function(res) {
      if (res.errno === 0 && res.data) {
        that.setData({
          checkedGoodsList: res.data.checkedGoodsList || [],
          checkedAddress: res.data.checkedAddress || {},
          availableCouponLength: res.data.availableCouponLength,
          actualPrice: res.data.actualPrice,
          couponPrice: res.data.couponPrice,
          grouponPrice: res.data.grouponPrice,
          freightPrice: res.data.freightPrice,
          goodsTotalPrice: res.data.goodsTotalPrice,
          orderTotalPrice: res.data.orderTotalPrice,
          addressId: res.data.addressId,
          couponId: res.data.couponId,
          userCouponId: res.data.userCouponId,
          grouponRulesId: res.data.grouponRulesId,
        });
        wx.hideLoading();
        return;
      }

      // cartId 是「立即购买」时写入的购物车条目 ID。
      // 换账号登录 / 上一单已下单后，这个 ID 可能已经失效（后端返回 401），
      // 此时清掉它并退回「按购物车结算」，避免结算页整页空白。
      if (!retry && that.data.cartId) {
        try {
          wx.setStorageSync('cartId', 0);
        } catch (e) {}
        that.setData({
          cartId: 0
        });
        that.getCheckoutInfo(true);
        return;
      }

      wx.hideLoading();
      util.showErrorToast(res.errmsg || '结算信息加载失败，请返回重试');
    }).catch(function() {
      wx.hideLoading();
      util.showErrorToast('网络异常，结算信息加载失败');
    });
  },
  selectAddress() {
    wx.navigateTo({
      url: '/pages/ucenter/address/address',
    })
  },
  selectCoupon() {
    wx.navigateTo({
      url: '/pages/ucenter/couponSelect/couponSelect',
    })
  },
  bindMessageInput: function(e) {
    this.setData({
      message: e.detail.value
    });
  },
  onReady: function() {
    // 页面渲染完成

  },
  onShow: function() {
    // 页面显示
    wx.showLoading({
      title: '加载中...',
    });
    try {
      // 统一兜底：存储里没有 / 为空 / 为 null 时都按 0 处理
      var cartId = wx.getStorageSync('cartId') || 0;
      var addressId = wx.getStorageSync('addressId') || 0;
      var couponId = wx.getStorageSync('couponId') || 0;
      var userCouponId = wx.getStorageSync('userCouponId') || 0;
      var grouponRulesId = wx.getStorageSync('grouponRulesId') || 0;
      var grouponLinkId = wx.getStorageSync('grouponLinkId') || 0;

      this.setData({
        cartId: cartId,
        addressId: addressId,
        couponId: couponId,
        userCouponId: userCouponId,
        grouponRulesId: grouponRulesId,
        grouponLinkId: grouponLinkId
      });

    } catch (e) {
      // Do something when catch error
      console.log(e);
    }

    this.getCheckoutInfo();
  },
  onHide: function() {
    // 页面隐藏

  },
  onUnload: function() {
    // 页面关闭

  },
  submitOrder: function() {
    // 防止重复点击
    if (this.data.isSubmitting) {
      return false;
    }

    if (this.data.addressId <= 0) {
      util.showErrorToast('请选择收货地址');
      return false;
    }
    if (!this.data.checkedGoodsList || this.data.checkedGoodsList.length <= 0) {
      util.showErrorToast('没有可结算的鲜花，请重新选择');
      return false;
    }

    // 设置提交中状态
    this.setData({
      isSubmitting: true
    });

    // 显示加载提示
    wx.showLoading({
      title: '支付处理中...',
      mask: true
    });

    util.request(api.OrderSubmit, {
      cartId: this.data.cartId,
      addressId: this.data.addressId,
      couponId: this.data.couponId,
      userCouponId: this.data.userCouponId,
      message: this.data.message,
      grouponRulesId: this.data.grouponRulesId,
      grouponLinkId: this.data.grouponLinkId
    }, 'POST').then(res => {
      if (res.errno === 0) {

        // 下单成功，重置 cartId / couponId，避免下次结算还用已经失效的购物车和优惠券
        try {
          wx.setStorageSync('couponId', 0);
          wx.setStorageSync('userCouponId', 0);
          wx.setStorageSync('cartId', 0);
        } catch (error) {

        }

        const orderId = res.data.orderId;
        const grouponLinkId = res.data.grouponLinkId;
        const payed = res.data.payed
        if (payed) {
          wx.hideLoading();
          wx.redirectTo({
            url: '/pages/payResult/payResult?status=1&orderId=' + orderId
          });
          return
        }
        // 先走微信支付，无商户号时自动回退到演示环境的模拟支付
        const that = this;
        pay.payOrder(orderId, {
          success: function () {
            wx.hideLoading();
            if (grouponLinkId) {
              setTimeout(() => {
                wx.redirectTo({
                  url: '/pages/groupon/grouponDetail/grouponDetail?id=' + grouponLinkId
                })
              }, 1000);
            } else {
              wx.redirectTo({
                url: '/pages/payResult/payResult?status=1&orderId=' + orderId
              });
            }
          },
          fail: function (msg) {
            wx.hideLoading();
            that.setData({ isSubmitting: false });
            util.showErrorToast(msg || '支付失败');
            wx.redirectTo({
              url: '/pages/payResult/payResult?status=0&orderId=' + orderId
            });
          }
        });

      } else {
        wx.hideLoading();
        this.setData({ isSubmitting: false });
        util.showErrorToast(res.errmsg);
      }
    }).catch(function() {
      wx.hideLoading();
      this.setData({ isSubmitting: false });
      util.showErrorToast('网络异常，提交订单失败');
    });
  }
});