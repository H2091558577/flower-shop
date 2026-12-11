#!/bin/bash
echo "--- local phpStudy ---"
& "D:\phpstudy_pro\Extensions\MySQL5.7.26\bin\mysql.exe" -h127.0.0.1 -uroot -proot -N -B litemall -e "SELECT 'groupon', COUNT(*) FROM litemall_groupon UNION ALL SELECT 'order', COUNT(*) FROM litemall_order WHERE deleted=0 UNION ALL SELECT 'coupon_user', COUNT(*) FROM litemall_coupon_user;" 2>$null
