var api = require('../config/api.js');
var app = getApp();

function formatTime(date) {
  var year = date.getFullYear()
  var month = date.getMonth() + 1
  var day = date.getDate()

  var hour = date.getHours()
  var minute = date.getMinutes()
  var second = date.getSeconds()


  return [year, month, day].map(formatNumber).join('-') + ' ' + [hour, minute, second].map(formatNumber).join(':')
}

function formatNumber(n) {
  n = n.toString()
  return n[1] ? n : '0' + n
}

/**
 * 后端图片地址使用相对路径（/flower/xxx.jpg），这样网页版、管理后台在
 * 任何 IP / 端口下访问都能正常显示；小程序要求绝对地址，这里统一补上服务器前缀。
 */
var API_ORIGIN = (function () {
  var m = /^(https?:\/\/[^\/]+)/.exec(api.IndexUrl || '');
  return m ? m[1] : '';
})();

var URL_KEYS = ['picUrl', 'url', 'iconUrl', 'avatar', 'avatarUrl', 'shareImage', 'shareUrl',
  'picList', 'picUrls', 'gallery', 'goodsPic', 'image'];

function toAbsolute(v) {
  if (typeof v !== 'string' || !v) {
    return v;
  }
  // JSON 数组字符串（gallery / picUrls 等）
  if (v.charAt(0) === '[') {
    try {
      var arr = JSON.parse(v);
      if (Array.isArray(arr)) {
        return JSON.stringify(arr.map(toAbsolute));
      }
    } catch (e) {
      return v;
    }
  }
  return v.charAt(0) === '/' ? API_ORIGIN + v : v;
}

function fixUrls(obj, depth) {
  depth = depth || 0;
  if (depth > 8 || obj === null || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    // 数组里的字符串同样是图片地址：gallery / picList / specifications 等
    // 后端返回的是 ["/wx/image/9", ...]，这里必须逐项补成绝对地址，
    // 否则 <swiper> / <image> 会把它当成小程序包内的本地路径，图片渲染为空白。
    for (var i = 0; i < obj.length; i++) {
      if (typeof obj[i] === 'string') {
        obj[i] = toAbsolute(obj[i]);
      } else {
        obj[i] = fixUrls(obj[i], depth + 1);
      }
    }
    return obj;
  }
  for (var k in obj) {
    if (!Object.prototype.hasOwnProperty.call(obj, k)) {
      continue;
    }
    var val = obj[k];
    if (URL_KEYS.indexOf(k) >= 0 && (typeof val === 'string')) {
      obj[k] = toAbsolute(val);
    } else if (val && typeof val === 'object') {
      obj[k] = fixUrls(val, depth + 1);
    }
  }
  return obj;
}

/**
 * 封封微信的的request
 */
function request(url, data = {}, method = "GET") {
  return new Promise(function(resolve, reject) {
    wx.request({
      url: url,
      data: data,
      method: method,
      header: {
        'Content-Type': 'application/json',
        'X-Litemall-Token': wx.getStorageSync('token')
      },
      success: function(res) {

        if (res.statusCode == 200) {

          if (res.data.errno == 501) {
            // 清除登录相关内容
            try {
              wx.removeStorageSync('userInfo');
              wx.removeStorageSync('token');
            } catch (e) {
              // Do something when catch error
            }
            if (app && app.globalData) { app.globalData.hasLogin = false; }
            // 切换到登录页面
            wx.navigateTo({
              url: '/pages/auth/login/login'
            });
            // 必须落定 Promise：否则调用方 then/catch 永不执行，
            // 页面的 hideLoading 等不到，跳走以后「加载中…」一直挂在屏幕上
            resolve(res.data);
          } else {
            // 把后端返回的相对图片地址补成绝对地址，页面里就能直接绑定 picUrl
            if (res.data && res.data.data) {
              res.data.data = fixUrls(res.data.data);
            }
            resolve(res.data);
          }
        } else {
          reject(res.errMsg);
        }

      },
      fail: function(err) {
        reject(err)
      }
    })
  });
}

function redirect(url) {

  //判断页面是否需要登录
  if (false) {
    wx.redirectTo({
      url: '/pages/auth/login/login'
    });
    return false;
  } else {
    wx.redirectTo({
      url: url
    });
  }
}

function showErrorToast(msg) {
  wx.showToast({
    title: msg,
    image: '/static/images/icon_error.png'
  })
}

module.exports = {
  formatTime,
  request,
  redirect,
  showErrorToast
}