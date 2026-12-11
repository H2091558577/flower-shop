var util = require('../../../utils/util.js');
var api = require('../../../config/api.js');
var app = getApp();

Page({
  data: {
    userInfo: {
      username: '',
      nickName: '',
      avatarUrl: '',
      mobile: '',
      gender: 0
    },
    nickName: '',
    gender: 0,
    saving: false
  },

  onLoad: function(options) {
    this.loadUserInfo();
  },

  onShow: function() {
    // 从「更换手机号」返回时刷新手机号
    if (this._loaded) {
      this.loadUserInfo();
    }
    this._loaded = true;
  },

  loadUserInfo: function() {
    var that = this;
    var cached = wx.getStorageSync('userInfo') || {};
    var gender = cached.gender === undefined || cached.gender === null ? 0 : Number(cached.gender);
    that.setData({
      userInfo: {
        username: cached.username || '',
        nickName: cached.nickName || '',
        avatarUrl: cached.avatarUrl || '',
        mobile: cached.mobile || '',
        gender: gender
      },
      nickName: cached.nickName || '',
      gender: gender
    });

    util.request(api.AuthInfo).then(function(res) {
      if (res.errno === 0 && res.data) {
        var d = res.data;
        var g = d.gender === undefined || d.gender === null ? 0 : Number(d.gender);
        var userInfo = {
          username: d.username || cached.username || '',
          nickName: d.nickName || '',
          avatarUrl: d.avatar || cached.avatarUrl || '',
          mobile: d.mobile || '',
          gender: g
        };
        // 同步本地缓存，个人中心 / 评价页都能拿到最新昵称
        wx.setStorageSync('userInfo', userInfo);
        that.setData({
          userInfo: userInfo,
          nickName: userInfo.nickName,
          gender: g
        });
      }
    }).catch(function() {
      // 用缓存兜底即可
    });
  },

  bindNickNameInput: function(e) {
    this.setData({
      nickName: e.detail.value
    });
  },

  chooseGender: function(e) {
    this.setData({
      gender: Number(e.currentTarget.dataset.value)
    });
  },

  chooseAvatar: function() {
    var that = this;
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: function(res) {
        wx.showLoading({ title: '上传中...' });
        wx.uploadFile({
          url: api.StorageUpload,
          filePath: res.tempFilePaths[0],
          name: 'file',
          success: function(uploadRes) {
            wx.hideLoading();
            try {
              var data = JSON.parse(uploadRes.data);
              if (data.errno === 0) {
                that.setData({
                  'userInfo.avatarUrl': data.data.url
                });
                that.saveProfile(data.data.url);
              } else {
                util.showErrorToast(data.errmsg || '上传失败');
              }
            } catch (e) {
              util.showErrorToast('上传失败');
            }
          },
          fail: function() {
            wx.hideLoading();
            util.showErrorToast('上传失败');
          }
        });
      }
    });
  },

  saveProfile: function(avatar) {
    var that = this;
    if (that.data.saving) {
      return;
    }
    var nickName = (that.data.nickName || '').trim();
    if (!nickName) {
      util.showErrorToast('请填写昵称');
      return;
    }

    that.setData({ saving: true });
    var payload = {
      nickname: nickName,
      gender: that.data.gender
    };
    if (avatar) {
      payload.avatar = avatar;
    }

    util.request(api.AuthProfile, payload, 'POST').then(function(res) {
      that.setData({ saving: false });
      if (res.errno === 0) {
        var userInfo = wx.getStorageSync('userInfo') || {};
        userInfo.nickName = nickName;
        userInfo.gender = that.data.gender;
        if (avatar) {
          userInfo.avatarUrl = avatar;
        }
        wx.setStorageSync('userInfo', userInfo);
        that.setData({ userInfo: userInfo });
        wx.showToast({ title: '保存成功', icon: 'success', duration: 1000 });
        setTimeout(function() {
          wx.navigateBack({ delta: 1 });
        }, 800);
      } else {
        util.showErrorToast(res.errmsg || '保存失败');
      }
    }).catch(function() {
      that.setData({ saving: false });
      util.showErrorToast('网络异常，保存失败');
    });
  },

  submit: function() {
    this.saveProfile('');
  },

  goChangePhone: function() {
    wx.navigateTo({
      url: '/pages/ucenter/phone/phone'
    });
  }
})
