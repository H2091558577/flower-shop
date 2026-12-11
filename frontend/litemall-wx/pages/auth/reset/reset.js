var api = require('../../../config/api.js');
var check = require('../../../utils/check.js');
var util = require('../../../utils/util.js');

var app = getApp();
Page({
  data: {
    mobile: '',
    captchaCode: '',
    captchaKey: '',
    captchaUrl: '',
    password: '',
    confirmPassword: ''
  },
  onLoad: function(options) {
    // 页面初始化 options为页面跳转所带来的参数
    // 页面渲染完成

  },
  onReady: function() {

  },
  onShow: function() {
    // 页面显示
    this.refreshCaptcha();
  },
  onHide: function() {
    // 页面隐藏

  },
  onUnload: function() {
    // 页面关闭

  },

  refreshCaptcha: function() {
    let that = this;
    const captchaKey = 'captcha_' + Date.now();
    wx.request({
      url: api.AuthCaptchaImage,
      data: { key: captchaKey },
      method: 'GET',
      success: function(res) {
        if (res.data && res.data.errno === 0 && res.data.data && res.data.data.base64) {
          that.setData({
            captchaKey: captchaKey,
            captchaUrl: 'data:image/png;base64,' + res.data.data.base64
          });
        } else {
          util.showErrorToast('验证码加载失败');
        }
      },
      fail: function() {
        util.showErrorToast('验证码加载失败');
      }
    });
  },
  startReset: function() {
    var that = this;

    if (this.data.mobile.length == 0 || this.data.captchaCode.length == 0) {
      wx.showModal({
        title: '错误信息',
        content: '手机号和图片验证码不能为空',
        showCancel: false
      });
      return false;
    }

    if (this.data.password.length < 3) {
      wx.showModal({
        title: '错误信息',
        content: '密码不得少于3位',
        showCancel: false
      });
      return false;
    }

    if (this.data.password != this.data.confirmPassword) {
      wx.showModal({
        title: '错误信息',
        content: '确认密码不一致',
        showCancel: false
      });
      return false;
    }

    wx.request({
      url: api.AuthReset,
      data: {
        mobile: that.data.mobile,
        captchaKey: that.data.captchaKey,
        captchaCode: that.data.captchaCode,
        password: that.data.password
      },
      method: 'POST',
      header: {
        'content-type': 'application/json'
      },
      success: function(res) {
        if (res.data.errno == 0) {
          wx.showToast({
            title: '重置成功',
            icon: 'success'
          });
          setTimeout(function() {
            wx.navigateBack();
          }, 1500);
        } else {
          wx.showModal({
            title: '密码重置失败',
            content: res.data.errmsg,
            showCancel: false
          });
          // 刷新验证码
          that.refreshCaptcha();
          that.setData({
            captchaCode: ''
          });
        }
      }
    });
  },
  bindPasswordInput: function(e) {

    this.setData({
      password: e.detail.value
    });
  },
  bindConfirmPasswordInput: function(e) {

    this.setData({
      confirmPassword: e.detail.value
    });
  },
  bindMobileInput: function(e) {

    this.setData({
      mobile: e.detail.value
    });
  },
  bindCaptchaInput: function(e) {

    this.setData({
      captchaCode: e.detail.value
    });
  },
  clearInput: function(e) {
    switch (e.currentTarget.id) {
      case 'clear-password':
        this.setData({
          password: ''
        });
        break;
      case 'clear-confirm-password':
        this.setData({
          confirmPassword: ''
        });
        break;
      case 'clear-mobile':
        this.setData({
          mobile: ''
        });
        break;
      case 'clear-captcha':
        this.setData({
          captchaCode: ''
        });
        break;
    }
  }
})