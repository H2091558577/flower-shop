/* ============================================================
   把小程序使用的省市区数据（frontend/litemall-wx/utils/area.js）
   转成网页版客户端可以直接 <script> 引入的文件
   frontend/flower-web/js/area.js

   用法：node tools/gen_web_area.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'frontend', 'litemall-wx', 'utils', 'area.js');
const dest = path.join(root, 'frontend', 'flower-web', 'js', 'area.js');

const text = fs.readFileSync(src, 'utf8');

// 取出 "var areaList =" 后面的那个 JSON 对象（用括号配对定位结尾）
const start = text.indexOf('{', text.indexOf('areaList'));
let depth = 0;
let end = -1;
for (let i = start; i < text.length; i++) {
  const ch = text[i];
  if (ch === '{') depth++;
  else if (ch === '}') {
    depth--;
    if (depth === 0) { end = i + 1; break; }
  }
}
if (end < 0) throw new Error('没有找到 areaList 数据块');

const areaList = JSON.parse(text.slice(start, end));
const provinceList = areaList.province_list || {};
const cityList = areaList.city_list || {};
const countyList = areaList.county_list || {};

function toArray(obj) {
  return Object.keys(obj)
    .sort()
    .map(function (code) { return { code: code, name: obj[code] }; });
}

const out = [];
out.push('/* ============================================================');
out.push('   花语鲜花商城 · 网页版客户端 —— 省 / 市 / 区县数据');
out.push('   数据与小程序端 frontend/litemall-wx/utils/area.js 完全一致，');
out.push('   由 tools/gen_web_area.js 自动生成，请不要手工修改。');
out.push('   ============================================================ */');
out.push('(function (global) {');
out.push("  'use strict';");
out.push('');
out.push('  var PROVINCE = ' + JSON.stringify(toArray(provinceList)) + ';');
out.push('');
out.push('  var CITY = ' + JSON.stringify(toArray(cityList)) + ';');
out.push('');
out.push('  var COUNTY = ' + JSON.stringify(toArray(countyList)) + ';');
out.push('');
out.push('  function byPrefix(list, prefix) {');
out.push('    var out = [];');
out.push('    for (var i = 0; i < list.length; i++) {');
out.push('      if (list[i].code.indexOf(prefix) === 0) out.push(list[i]);');
out.push('    }');
out.push('    return out;');
out.push('  }');
out.push('');
out.push('  function find(list, code) {');
out.push('    for (var i = 0; i < list.length; i++) {');
out.push('      if (String(list[i].code) === String(code)) return list[i];');
out.push('    }');
out.push('    return null;');
out.push('  }');
out.push('');
out.push('  global.AREA = {');
out.push('    provinces: function () { return PROVINCE; },');
out.push('    cities: function (provinceCode) { return byPrefix(CITY, String(provinceCode).slice(0, 2)); },');
out.push('    counties: function (cityCode) { return byPrefix(COUNTY, String(cityCode).slice(0, 4)); },');
out.push('    findProvince: function (code) { return find(PROVINCE, code); },');
out.push('    findCity: function (code) { return find(CITY, code); },');
out.push('    findCounty: function (code) { return find(COUNTY, code); },');
out.push('    /** 根据省市区名字反查编码，找不到返回空字符串 */');
out.push('    match: function (province, city, county) {');
out.push('      var p = null;');
out.push('      for (var i = 0; i < PROVINCE.length; i++) {');
out.push('        if (PROVINCE[i].name === province) { p = PROVINCE[i]; break; }');
out.push('      }');
out.push("      if (!p) return '';");
out.push('      var cs = byPrefix(CITY, p.code.slice(0, 2));');
out.push('      var c = null;');
out.push('      for (var j = 0; j < cs.length; j++) {');
out.push('        if (cs[j].name === city) { c = cs[j]; break; }');
out.push('      }');
out.push("      if (!c) return '';");
out.push('      var as = byPrefix(COUNTY, c.code.slice(0, 4));');
out.push('      for (var k = 0; k < as.length; k++) {');
out.push('        if (as[k].name === county) return as[k].code;');
out.push('      }');
out.push("      return '';");
out.push('    }');
out.push('  };');
out.push('})(window);');
out.push('');

fs.writeFileSync(dest, out.join('\n'), 'utf8');

console.log('province=' + PROVINCE_COUNT() + ' city=' + Object.keys(cityList).length +
  ' county=' + Object.keys(countyList).length);
console.log('written: ' + dest);

function PROVINCE_COUNT() { return Object.keys(provinceList).length; }
