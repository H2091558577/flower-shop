var api = require('../../../config/api.js');
var util = require('../../../utils/util.js');
var user = require('../../../utils/user.js');

var app = getApp();
Page({
  data: {
    canIUseGetUserProfile: false,
    logging: false
  },
  onLoad: function(options) {
    // wx.getUserProfile 在新版基础库上已被回收，只作为「顺便完善资料」的可选项
    if (wx.getUserProfile) {
      this.setData({
        canIUseGetUserProfile: true
      })
    }
  },
  onReady: function() {

  },
  onShow: function() {

  },
  onHide: function() {

  },
  onUnload: function() {

  },

  // 微信直接登录：点击后一定会有动作（获取资料 -> wx.login -> 后端换 token）
  wxLogin: function() {
    var that = this;
    if (that.data.logging) {
      return;
    }
    that.setData({
      logging: true
    });

    var done = function(userInfo) {
      that.doLogin(userInfo);
    };

    // 能拿到用户资料就带上，拿不到（接口已下线 / 用户拒绝）也继续登录，
    // 后端会用 openid 建号，昵称后面还可以在「个人资料」里改
    if (wx.getUserProfile) {
      wx.getUserProfile({
        desc: '用于完善会员资料',
        success: function(res) {
          done(res.userInfo);
        },
        fail: function() {
          done(null);
        }
      });
    } else {
      done(null);
    }
  },

  doLogin: function(userInfo) {
    var that = this;
    var info = userInfo || {
      nickName: '微信用户',
      avatarUrl: '',
      gender: 0
    };

    user.loginByWeixin(info).then(function(res) {
      app.globalData.hasLogin = true;
      that.setData({
        logging: false
      });
      wx.showToast({
        title: '登录成功',
        icon: 'success',
        duration: 800
      });
      setTimeout(function() {
        if (getCurrentPages().length > 1) {
          wx.navigateBack({
            delta: 1
          });
        } else {
          wx.switchTab({
            url: '/pages/ucenter/index/index'
          });
        }
      }, 600);
    }).catch(function(err) {
      app.globalData.hasLogin = false;
      that.setData({
        logging: false
      });
      var msg = (err && err.errmsg) ? err.errmsg : '当前环境未配置微信登录，请使用账号登录';
      wx.showModal({
        title: '微信登录失败',
        content: msg,
        confirmText: '账号登录',
        cancelText: '取消',
        success: function(res) {
          if (res.confirm) {
            that.accountLogin();
          }
        }
      });
    });
  },

  accountLogin: function() {
    wx.navigateTo({
      url: "/pages/auth/accountLogin/accountLogin"
    });
  }
})
