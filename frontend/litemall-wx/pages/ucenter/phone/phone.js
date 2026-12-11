var util = require('../../../utils/util.js');
var check = require('../../../utils/check.js');
var api = require('../../../config/api.js');

Page({
  data: {
    currentMobile: '',
    mobile: '',
    password: '',
    submitting: false
  },

  onLoad: function(options) {
    var userInfo = wx.getStorageSync('userInfo') || {};
    this.setData({
      currentMobile: userInfo.mobile || ''
    });
    // 拉一次最新手机号，避免本地缓存过期
    var that = this;
    util.request(api.AuthInfo).then(function(res) {
      if (res.errno === 0 && res.data) {
        that.setData({
          currentMobile: res.data.mobile || ''
        });
      }
    }).catch(function() {});
  },

  bindMobileInput: function(e) {
    this.setData({
      mobile: e.detail.value
    });
  },

  bindPasswordInput: function(e) {
    this.setData({
      password: e.detail.value
    });
  },

  submit: function() {
    var that = this;
    var mobile = (that.data.mobile || '').trim();
    var password = that.data.password || '';

    if (!check.isValidPhone(mobile)) {
      util.showErrorToast('手机号格式不对，请填 11 位手机号');
      return false;
    }
    if (mobile === that.data.currentMobile) {
      util.showErrorToast('新手机号和当前手机号相同');
      return false;
    }
    if (!password) {
      util.showErrorToast('请输入登录密码');
      return false;
    }
    if (that.data.submitting) {
      return false;
    }

    that.setData({ submitting: true });
    // 演示环境没有短信服务，这里用「登录密码」校验身份后直接换绑
    util.request(api.AuthUpdateMobile, {
      mobile: mobile,
      password: password
    }, 'POST').then(function(res) {
      that.setData({ submitting: false });
      if (res.errno === 0) {
        var userInfo = wx.getStorageSync('userInfo') || {};
        userInfo.mobile = mobile;
        wx.setStorageSync('userInfo', userInfo);
        that.setData({
          currentMobile: mobile,
          mobile: '',
          password: ''
        });
        wx.showToast({
          title: '手机号已更新',
          icon: 'success',
          duration: 1200
        });
        setTimeout(function() {
          wx.navigateBack({ delta: 1 });
        }, 900);
      } else {
        util.showErrorToast(res.errmsg || '更换手机号失败');
      }
    }).catch(function() {
      that.setData({ submitting: false });
      util.showErrorToast('网络异常，请稍后重试');
    });
  }
})
