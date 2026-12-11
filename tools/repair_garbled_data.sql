-- ============================================================
-- 修复历史乱码数据（收货地址 / 订单收货信息 / 订单备注）
--
-- 背景：tools\test_api.ps1 早期用 Windows PowerShell 5.1 的
--   Invoke-RestMethod -Body (@{...} | ConvertTo-Json) -ContentType 'application/json'
-- 发送中文时，body 被按本地代码页编码，服务端解析后整段中文变成 "?"，
-- 落库后就是 ??? —— 网页版「收货地址」、订单「收货信息」因此显示乱码。
-- 脚本本身已改为发送 UTF-8 字节（JsonBody），本文件只负责把已经写坏的历史数据修回来。
--
-- 用法：mysql -h127.0.0.1 -uroot -proot --default-character-set=utf8mb4 litemall < tools\repair_garbled_data.sql
-- 幂等：WHERE 条件严格匹配 "???"，重复执行无副作用。
-- ============================================================

-- 1. 收货地址（flower01 花小仙 的演示地址）
UPDATE litemall_address
SET name = '花小仙',
    province = '广东省',
    city = '广州市',
    county = '天河区',
    address_detail = '花城大道 88 号 3 栋 602',
    update_time = NOW()
WHERE name = '???' OR province = '???';

-- 2. 订单收货人 / 收货地址（下单时是从上面那条地址复制过来的）
UPDATE litemall_order
SET consignee = '花小仙',
    address = '广东省广州市天河区花城大道 88 号 3 栋 602',
    update_time = NOW()
WHERE consignee = '???';

-- 3. 订单备注（接口自测脚本下单时写入的中文备注）
UPDATE litemall_order
SET message = '请 18:00 后送达，附一张生日贺卡',
    update_time = NOW()
WHERE message LIKE '%?%';
