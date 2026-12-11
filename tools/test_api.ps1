# 鲜花订购与管理系统 —— 接口联调自测脚本
# 用法：powershell -ExecutionPolicy Bypass -File tools\test_api.ps1
# 覆盖：会员登录、加购、下单、模拟支付、订单查询、后台登录、鲜花/订单管理、发货

$ErrorActionPreference = 'Continue'
$base = 'http://127.0.0.1:8081'
$pass = 0
$fail = 0

function Check($name, $ok, $detail) {
  if ($ok) {
    $script:pass++
    Write-Output ("[PASS] {0}  {1}" -f $name, $detail)
  } else {
    $script:fail++
    Write-Output ("[FAIL] {0}  {1}" -f $name, $detail)
  }
}

# Windows PowerShell 5.1 的 Invoke-RestMethod 会把字符串 body 按本地/ISO-8859-1 编码，
# 中文会被写成 "?"（库里就是乱码）。这里统一转成 UTF-8 字节再发。
function JsonBody($obj) {
  $json = $obj | ConvertTo-Json -Depth 5 -Compress
  return ,([System.Text.Encoding]::UTF8.GetBytes($json))
}

Write-Output "===== 1. 商城首页接口 ====="
$homeData = Invoke-RestMethod -Uri "$base/wx/home/index" -TimeoutSec 10
# 图片地址两种都可以：/flower/xxx.jpg（随项目发布的文件）或 /wx/image/{id}（图片存在数据库里）
$bannerUrl = $homeData.data.banner[0].url
Check '首页数据' ($homeData.errno -eq 0 -and $homeData.data.banner.Count -gt 0 -and
  ($bannerUrl.StartsWith('/flower/') -or $bannerUrl.StartsWith('/wx/image/'))) `
  ("banner={0} 类目={1} 热销={2} 品牌={3} 专题={4} 优惠券={5}" -f `
    $homeData.data.banner.Count, $homeData.data.channel.Count, $homeData.data.hotGoodsList.Count, `
    $homeData.data.brandList.Count, $homeData.data.topicList.Count, $homeData.data.couponList.Count)

Write-Output ""
Write-Output "===== 2. 会员端：登录 / 加购 / 下单 / 支付 ====="
$login = Invoke-RestMethod -Uri "$base/wx/auth/login" -Method Post -ContentType 'application/json' `
  -Body (@{ username = 'flower01'; password = '123456' } | ConvertTo-Json) -TimeoutSec 10
Check '会员登录' ($login.errno -eq 0) ("账号=flower01 token长度={0}" -f $login.data.token.Length)
$h = @{ 'X-Litemall-Token' = $login.data.token }

$detail = Invoke-RestMethod -Uri "$base/wx/goods/detail?id=1" -TimeoutSec 10
$product = $detail.data.productList[0]
Check '鲜花详情' ($detail.errno -eq 0) ("鲜花={0} 规格数={1} 货品数={2}" -f `
  $detail.data.info.name, $detail.data.specificationList[0].valueList.Count, $detail.data.productList.Count)

$add = Invoke-RestMethod -Uri "$base/wx/cart/add" -Method Post -Headers $h -ContentType 'application/json' `
  -Body (@{ goodsId = 1; productId = $product.id; number = 2 } | ConvertTo-Json) -TimeoutSec 10
Check '加入购物车' ($add.errno -eq 0) ("购物车件数={0}" -f $add.data)

$cart = Invoke-RestMethod -Uri "$base/wx/cart/index" -Headers $h -TimeoutSec 10
Check '购物车列表' ($cart.errno -eq 0 -and $cart.data.cartList.Count -gt 0) `
  ("条目={0} 合计=¥{1}" -f $cart.data.cartList.Count, $cart.data.cartTotal.goodsAmount)

$addr = Invoke-RestMethod -Uri "$base/wx/address/list" -Headers $h -TimeoutSec 10
if ($addr.data.total -eq 0) {
  $saved = Invoke-RestMethod -Uri "$base/wx/address/save" -Method Post -Headers $h -ContentType 'application/json; charset=utf-8' `
    -Body (JsonBody @{ name = '花小仙'; tel = '13800000001'; province = '广东省'; city = '广州市';
              county = '天河区'; areaCode = '440106'; addressDetail = '花城大道 88 号 3 栋 602'; isDefault = 1 }) -TimeoutSec 10
  Check '新增收货地址' ($saved.errno -eq 0) '首次下单自动创建演示地址'
  $addr = Invoke-RestMethod -Uri "$base/wx/address/list" -Headers $h -TimeoutSec 10
} else {
  Check '收货地址列表' ($addr.errno -eq 0) ("地址数={0}" -f $addr.data.total)
}

$checkout = Invoke-RestMethod -Uri "$base/wx/cart/checkout?cartId=0&grouponRulesId=0" -Headers $h -TimeoutSec 10
Check '结算页计算' ($checkout.errno -eq 0) ("商品=¥{0} 运费=¥{1} 应付=¥{2}" -f `
  $checkout.data.goodsTotalPrice, $checkout.data.freightPrice, $checkout.data.actualPrice)

$submit = Invoke-RestMethod -Uri "$base/wx/order/submit" -Method Post -Headers $h -ContentType 'application/json; charset=utf-8' `
  -Body (JsonBody @{ cartId = 0; addressId = $addr.data.list[0].id; couponId = -1; userCouponId = -1;
            message = '请 18:00 后送达，附一张生日贺卡'; grouponRulesId = 0; grouponLinkId = 0 }) -TimeoutSec 10
$orderId = $submit.data.orderId
Check '提交订单' ($submit.errno -eq 0) ("订单ID={0}" -f $orderId)

$od = Invoke-RestMethod -Uri "$base/wx/order/detail?orderId=$orderId" -Headers $h -TimeoutSec 10
Check '订单详情(待付款)' ($od.errno -eq 0 -and $od.data.orderInfo.orderStatusText -eq '未付款') `
  ("状态={0} 实付=¥{1}" -f $od.data.orderInfo.orderStatusText, $od.data.orderInfo.actualPrice)

$pay = Invoke-RestMethod -Uri "$base/wx/order/mockpay" -Method Post -Headers $h -ContentType 'application/json' `
  -Body (@{ orderId = $orderId } | ConvertTo-Json) -TimeoutSec 10
Check '模拟支付' ($pay.errno -eq 0) '演示环境模拟微信支付回调'

$od2 = Invoke-RestMethod -Uri "$base/wx/order/detail?orderId=$orderId" -Headers $h -TimeoutSec 10
Check '订单详情(已付款)' ($od2.errno -eq 0 -and $od2.data.orderInfo.orderStatusText -eq '已付款') `
  ("状态={0}" -f $od2.data.orderInfo.orderStatusText)

Write-Output ""
Write-Output "===== 3. 管理后台：登录 / 鲜花管理 / 订单发货 ====="
$alogin = Invoke-RestMethod -Uri "$base/admin/auth/login" -Method Post -ContentType 'application/json' `
  -Body (@{ username = 'admin123'; password = 'admin123' } | ConvertTo-Json) -TimeoutSec 10
Check '管理员登录' ($alogin.errno -eq 0) ("账号=admin123 token长度={0}" -f $alogin.data.token.Length)
$ah = @{ 'X-Litemall-Admin-Token' = $alogin.data.token }

$goods = Invoke-RestMethod -Uri "$base/admin/goods/list?page=1&limit=5" -Headers $ah -TimeoutSec 10
Check '后台鲜花列表' ($goods.errno -eq 0 -and $goods.data.list.Count -gt 0) `
  ("鲜花总数={0}" -f $goods.data.total)

# 列表里要带每个鲜花的库存合计（后台「鲜花列表 → 库存 / 改库存」用）
$firstGoods = $goods.data.list[0]
$stockKey = [string]$firstGoods.id
$stockTotal = $goods.data.stockMap.($stockKey)
Check '后台鲜花列表返回库存' ($goods.errno -eq 0 -and $null -ne $stockTotal) `
  ("鲜花ID={0} 库存合计={1}" -f $firstGoods.id, $stockTotal)

# 直接改库存（改完再改回去，不影响演示数据）
$detailForStock = Invoke-RestMethod -Uri "$base/admin/goods/detail?id=$($firstGoods.id)" -Headers $ah -TimeoutSec 10
$firstProduct = $detailForStock.data.products[0]
$oldNumber = $firstProduct.number
$newNumber = $oldNumber + 3
$stockBody = "[{`"productId`":$($firstProduct.id),`"number`":$newNumber}]"
$stockUpd = Invoke-RestMethod -Uri "$base/admin/goods/stock" -Method Post -Headers $ah `
  -ContentType 'application/json; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes($stockBody)) -TimeoutSec 10
$stockAfter = (Invoke-RestMethod -Uri "$base/admin/goods/detail?id=$($firstGoods.id)" -Headers $ah -TimeoutSec 10).data.products[0].number
Check '后台直接改库存' ($stockUpd.errno -eq 0 -and $stockAfter -eq $newNumber) `
  ("货品ID={0} 库存 {1} -> {2}" -f $firstProduct.id, $oldNumber, $stockAfter)
# 改回原值
$restoreBody = "[{`"productId`":$($firstProduct.id),`"number`":$oldNumber}]"
Invoke-RestMethod -Uri "$base/admin/goods/stock" -Method Post -Headers $ah `
  -ContentType 'application/json; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes($restoreBody)) -TimeoutSec 10 | Out-Null

$cat = Invoke-RestMethod -Uri "$base/admin/category/list" -Headers $ah -TimeoutSec 10
Check '后台类目列表' ($cat.errno -eq 0) ("类目数={0}" -f $cat.data.total)

$orders = Invoke-RestMethod -Uri "$base/admin/order/list?page=1&limit=5" -Headers $ah -TimeoutSec 10
Check '后台订单列表' ($orders.errno -eq 0 -and $orders.data.list.Count -gt 0) `
  ("订单总数={0}" -f $orders.data.total)

$users = Invoke-RestMethod -Uri "$base/admin/user/list?page=1&limit=5" -Headers $ah -TimeoutSec 10
Check '后台会员列表' ($users.errno -eq 0) ("会员总数={0}" -f $users.data.total)

$ship = Invoke-RestMethod -Uri "$base/admin/order/ship" -Method Post -Headers $ah -ContentType 'application/json; charset=utf-8' `
  -Body (JsonBody @{ orderId = $orderId; shipChannel = '顺丰速运'; shipSn = 'SF20251108001' }) -TimeoutSec 10
Check '后台发货' ($ship.errno -eq 0) ("订单ID={0}" -f $orderId)

$od3 = Invoke-RestMethod -Uri "$base/wx/order/detail?orderId=$orderId" -Headers $h -TimeoutSec 10
Check '小程序端看到已发货' ($od3.errno -eq 0 -and $od3.data.orderInfo.orderStatusText -eq '已发货') `
  ("状态={0}" -f $od3.data.orderInfo.orderStatusText)

$stat = Invoke-RestMethod -Uri "$base/admin/stat/order?page=1&limit=12" -Headers $ah -TimeoutSec 10
Check '订单统计报表' ($stat.errno -eq 0) ("统计行数={0}" -f $stat.data.Columns.Count)

Write-Output ""
Write-Output "===== 4. 静态资源 ====="
foreach ($u in '/', '/admin/', '/admin/index.html', '/js/app.js', '/css/app.css', '/flower/banner_1.jpg', '/flower/goods_001.jpg') {
  try {
    $r = Invoke-WebRequest -Uri "$base$u" -UseBasicParsing -TimeoutSec 10
    Check ("静态资源 " + $u) ($r.StatusCode -eq 200) ("HTTP {0} {1} 字节" -f $r.StatusCode, $r.RawContentLength)
  } catch {
    Check ("静态资源 " + $u) $false $_.Exception.Message
  }
}

Write-Output ""
Write-Output "===== 5. bug.doc 修复回归 ====="
$d5 = Invoke-RestMethod -Uri "$base/wx/goods/detail?id=1" -Headers $h -TimeoutSec 10
Check '鲜花详情返回真实已售数量' ($d5.errno -eq 0 -and $null -ne $d5.data.sold) `
  ("已售={0} 束" -f $d5.data.sold)

$l1 = Invoke-RestMethod -Uri "$base/wx/goods/list?categoryId=1&page=1&limit=5" -TimeoutSec 10
Check '一级类目下能查到鲜花' ($l1.errno -eq 0 -and $l1.data.total -gt 0) `
  ("一级类目=1 鲜花数={0}" -f $l1.data.total)

$badAddr = Invoke-RestMethod -Uri "$base/wx/address/save" -Method Post -Headers $h -ContentType 'application/json; charset=utf-8' `
  -Body (JsonBody @{ name = 'test'; tel = '1380000'; province = 'A'; city = 'B'; county = 'C';
            areaCode = '440106'; addressDetail = 'test road'; isDefault = 0 }) -TimeoutSec 10
Check '手机号位数不对给出具体提示' ($badAddr.errno -eq 401 -and $badAddr.errmsg.Length -gt 0) `
  ("errno={0} errmsg={1}" -f $badAddr.errno, $badAddr.errmsg)

$ol = Invoke-RestMethod -Uri "$base/wx/order/list?showType=0&page=1&limit=1" -Headers $h -TimeoutSec 10
Check '订单列表返回下单时间' ($ol.errno -eq 0 -and $ol.data.list[0].addTime.Length -gt 0) `
  ("下单时间={0}" -f $ol.data.list[0].addTime)

$od4 = Invoke-RestMethod -Uri "$base/wx/order/detail?orderId=$orderId" -Headers $h -TimeoutSec 10
Check '订单详情返回支付/发货时间' ($od4.errno -eq 0 -and $od4.data.orderInfo.payTime) `
  ("支付时间={0} 发货时间={1}" -f $od4.data.orderInfo.payTime, $od4.data.orderInfo.shipTime)

$mine = Invoke-RestMethod -Uri "$base/wx/coupon/mylist?page=1&limit=5" -Headers $h -TimeoutSec 10
if ($mine.errno -eq 0 -and $mine.data.list.Count -gt 0) {
  Check '我的优惠券返回使用状态' ($null -ne $mine.data.list[0].status) `
    ("券={0} status={1} expired={2}" -f $mine.data.list[0].name, $mine.data.list[0].status, $mine.data.list[0].expired)
} else {
  Check '我的优惠券返回使用状态' $false '会员没有优惠券，无法校验'
}

Write-Output ""
Write-Output "===== 6. 登录 / 注册 / 退出 ====="
# 注册接口：重复账号要能识别（用已有账号，避免产生垃圾数据）
$dup = Invoke-RestMethod -Uri "$base/wx/auth/registerSimple" -Method Post `
  -ContentType 'application/json; charset=utf-8' `
  -Body (JsonBody @{ username = 'flower01'; password = '123456' }) -TimeoutSec 10
Check '注册接口校验重复账号' ($dup.errno -eq 704) ("errno={0} errmsg={1}" -f $dup.errno, $dup.errmsg)

# 注册接口：账号太短要给出明确提示
$short = Invoke-RestMethod -Uri "$base/wx/auth/registerSimple" -Method Post `
  -ContentType 'application/json; charset=utf-8' `
  -Body (JsonBody @{ username = 'ab'; password = '123' }) -TimeoutSec 10
Check '注册接口校验账号格式' ($short.errno -eq 401 -and $short.errmsg.Length -gt 0) `
  ("errno={0} errmsg={1}" -f $short.errno, $short.errmsg)

# 账号密码错误要能提示
$wrong = Invoke-RestMethod -Uri "$base/wx/auth/login" -Method Post -ContentType 'application/json' `
  -Body (@{ username = 'flower01'; password = 'wrongpwd' } | ConvertTo-Json) -TimeoutSec 10
Check '密码错误提示' ($wrong.errno -eq 700) ("errno={0} errmsg={1}" -f $wrong.errno, $wrong.errmsg)

# 退出登录接口
$lo = Invoke-RestMethod -Uri "$base/wx/auth/logout" -Method Post -Headers $h -ContentType 'application/json' `
  -Body (@{} | ConvertTo-Json) -TimeoutSec 10
Check '退出登录接口' ($lo.errno -eq 0) '前端退出时会同时清掉 token 与用户信息'

# 个人信息：账号（username）与昵称（nickName）分开返回，网页版「账号」显示登录用户名
$ui = Invoke-RestMethod -Uri "$base/wx/auth/info" -Headers $h -TimeoutSec 10
Check '个人信息区分账号与昵称' ($ui.errno -eq 0 -and $ui.data.username -eq 'flower01' -and $ui.data.nickName -ne $ui.data.username) `
  ("账号={0} 昵称={1}" -f $ui.data.username, $ui.data.nickName)

# 商品详情要带每个规格的库存，小程序端用它显示"库存 N 件"
$gd = Invoke-RestMethod -Uri "$base/wx/goods/detail?id=1" -Headers $h -TimeoutSec 10
$stockOk = $true
foreach ($p in $gd.data.productList) {
  if ($null -eq $p.number) { $stockOk = $false }
}
Check '商品详情返回规格库存' ($gd.errno -eq 0 -and $stockOk -and $gd.data.productList.Count -gt 0) `
  ("规格数={0} 各规格库存={1}" -f $gd.data.productList.Count, (($gd.data.productList | ForEach-Object { $_.number }) -join '/'))

Write-Output ""
Write-Output ("===== 汇总：通过 {0} 项，失败 {1} 项 =====" -f $pass, $fail)
