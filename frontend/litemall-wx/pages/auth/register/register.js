var api = require('../../../config/api.js');
var util = require('../../../utils/util.js');
var check = require('../../../utils/check.js');

var app = getApp();
Page({
  data: {
    username: '',
    password: '',
    confirmPassword: '',
    mobile: '',
    submitting: false
  },
  onLoad: function(options) {
    // 页面初始化 options为页面跳转所带来的参数
  },
  onReady: function() {

  },
  onShow: function() {

  },
  onHide: function() {

  },
  onUnload: function() {

  },
  startRegister: function() {
    var that = this;
    if (that.data.submitting) {
      return false;
    }

    var username = (that.data.username || '').trim();
    var password = that.data.password || '';
    var mobile = (that.data.mobile || '').trim();

    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
      wx.showModal({
        title: '错误信息',
        content: '账号需要 3-20 位字母、数字或下划线',
        showCancel: false
      });
      return false;
    }

    if (password.length < 6 || password.length > 20) {
      wx.showModal({
        title: '错误信息',
        content: '密码长度需要 6-20 位',
        showCancel: false
      });
      return false;
    }

    if (password != that.data.confirmPassword) {
      wx.showModal({
        title: '错误信息',
        content: '确认密码不一致',
        showCancel: false
      });
      return false;
    }

    // 手机号选填，填了就必须合法
    if (mobile.length > 0 && !check.isValidPhone(mobile)) {
      wx.showModal({
        title: '错误信息',
        content: '手机号格式不对，请填 11 位手机号',
        showCancel: false
      });
      return false;
    }

    that.setData({
      submitting: true
    });

    // 演示环境没有短信服务，注册不再需要验证码，走免验证码注册接口
    util.request(api.AuthRegisterSimple, {
      username: username,
      password: password,
      nickname: username,
      mobile: mobile
    }, 'POST').then(function(res) {
      that.setData({
        submitting: false
      });
      if (res.errno == 0) {
        app.globalData.hasLogin = true;
        wx.setStorageSync('userInfo', res.data.userInfo);
        wx.setStorageSync('token', res.data.token);
        wx.showToast({
          title: '注册成功',
          icon: 'success',
          duration: 1000
        });
        setTimeout(function() {
          wx.switchTab({
            url: '/pages/ucenter/index/index'
          });
        }, 800);
      } else {
        wx.showModal({
          title: '错误信息',
          content: res.errmsg,
          showCancel: false
        });
      }
    }).catch(function() {
      that.setData({
        submitting: false
      });
      wx.showModal({
        title: '错误信息',
        content: '网络异常，注册失败',
        showCancel: false
      });
    });
  },
  bindUsernameInput: function(e) {

    this.setData({
      username: e.detail.value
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
  clearInput: function(e) {
    switch (e.currentTarget.id) {
      case 'clear-username':
        this.setData({
          username: ''
        });
        break;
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
    }
  }
})
