var util = require('./util.js');
var api = require('../config/api.js');

/**
 * 订单支付
 *
 * 优先走后端 prepay（微信支付）：拿到支付参数后拉起 wx.requestPayment。
 * 演示环境下没有真实的微信商户号，会员也没有 weixin_openid，prepay 必然失败，
 * 此时自动回退到后端的模拟支付接口 /wx/order/mockpay，
 * 保证订单能从「未付款」正常流转到「已付款」，不再出现"点了没反应"。
 *
 * @param {Number|String} orderId 订单ID
 * @param {Object} options { success: function(source), fail: function(msg) }
 */
function payOrder(orderId, options) {
  options = options || {};
  var onSuccess = options.success || function () {};
  var onFail = options.fail || function () {};

  util.request(api.OrderPrepay, {
    orderId: orderId
  }, 'POST').then(function (res) {
    if (res.errno === 0 && res.data && res.data.packageValue) {
      wx.requestPayment({
        'timeStamp': res.data.timeStamp,
        'nonceStr': res.data.nonceStr,
        'package': res.data.packageValue,
        'signType': res.data.signType,
        'paySign': res.data.paySign,
        'success': function () {
          onSuccess('wxpay');
        },
        'fail': function () {
          onFail('支付已取消');
        }
      });
      return;
    }
    mockPay(orderId, onSuccess, onFail);
  }).catch(function () {
    mockPay(orderId, onSuccess, onFail);
  });
}

function mockPay(orderId, onSuccess, onFail) {
  util.request(api.OrderMockPay, {
    orderId: orderId
  }, 'POST').then(function (res) {
    if (res.errno === 0) {
      wx.showToast({
        title: '演示环境：模拟支付成功',
        icon: 'none',
        duration: 1500
      });
      setTimeout(function () {
        onSuccess('mock');
      }, 600);
    } else {
      onFail(res.errmsg || '支付失败');
    }
  }).catch(function () {
    onFail('支付失败');
  });
}

module.exports = {
  payOrder: payOrder
};
