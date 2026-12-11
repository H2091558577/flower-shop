Set-Location (Get-Location).Path
$mysql = "D:\phpstudy_pro\Extensions\MySQL5.7.26\bin\mysql.exe"
$sql = "SELECT 'goods', COUNT(*) FROM litemall_goods WHERE deleted=0 UNION ALL SELECT 'order', COUNT(*) FROM litemall_order WHERE deleted=0 UNION ALL SELECT 'order_goods', COUNT(*) FROM litemall_order_goods WHERE deleted=0 UNION ALL SELECT 'user', COUNT(*) FROM litemall_user WHERE deleted=0 UNION ALL SELECT 'groupon', COUNT(*) FROM litemall_groupon UNION ALL SELECT 'coupon', COUNT(*) FROM litemall_coupon WHERE deleted=0 UNION ALL SELECT 'coupon_user', COUNT(*) FROM litemall_coupon_user UNION ALL SELECT 'image', COUNT(*) FROM litemall_image UNION ALL SELECT 'cart', COUNT(*) FROM litemall_cart UNION ALL SELECT 'admin', COUNT(*) FROM litemall_admin WHERE deleted=0;"
Write-Output "--- LOCAL ---"
& $mysql -h127.0.0.1 -uroot -proot -N -B litemall -e $sql 2>$null
Write-Output "--- VM ---"
ssh -o StrictHostKeyChecking=no root@10.253.248.50 "mysql -uroot -proot -N -B litemall -e '$sql' 2>/dev/null" 2>$null
