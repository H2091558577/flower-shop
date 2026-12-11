/**
 * 手机号校验：1 开头的 11 位数字，第二位 3-9
 * 说明：原来的正则是 /^[1][3,4,5,7,8][0-9]{9}$/，
 * 字符组里写逗号只能匹配"逗号"字符，而且 6/9 号段的号码会被判成不合法，
 * 这里改成和后端一致的正则。
 */
function isValidPhone(str) {
  var myreg = /^1[3-9]\d{9}$/;
  if (!myreg.test(String(str || '').trim())) {
    return false;
  } else {
    return true;
  }
}

module.exports = {
  isValidPhone
}
