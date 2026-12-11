#!/bin/bash
set -e
ts=$(date +%Y%m%d-%H%M%S)
echo "== 1. 数据库基线快照（证明本次不动库）=="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/checksum.sql 2>/dev/null > /tmp/db-before-$ts.txt
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null > /tmp/counts-before-$ts.txt
echo "tables=$(wc -l < /tmp/counts-before-$ts.txt)  orders=$(mysql -uroot -proot -N -B litemall -e "SELECT COUNT(*) FROM litemall_order" 2>/dev/null)"

echo "== 2. 备份旧版本并以新 jar 替换 =="
cp -a /opt/litemall/app/litemall-all-0.1.0-exec.jar /opt/litemall/app/litemall-all-0.1.0-exec.jar.bak-$ts
mv /opt/litemall/app/litemall-all-0.1.0-exec.jar.new /opt/litemall/app/litemall-all-0.1.0-exec.jar
ls -lh /opt/litemall/app/litemall-all-0.1.0-exec.jar*

echo "== 3. 替换源码目录 =="
mv /opt/litemall/src /opt/litemall/src-old-$ts
mkdir -p /opt/litemall/src
tar -xzf /opt/litemall/litemall-src.tar.gz -C /opt/litemall/src
ls /opt/litemall/src
echo "src_wx_api=$(grep -o "http://192.168.43.50:8081/wx/" /opt/litemall/src/frontend/litemall-wx/config/api.js | head -n 1)"

echo "== 4. 重启服务 =="
systemctl restart litemall
for i in $(seq 1 60); do
  if ss -lntp 2>/dev/null | grep -q ":8081"; then echo "listening after ${i}x2s"; break; fi
  sleep 2
done
systemctl is-active litemall

echo "== 5. 数据库是否被改动 =="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/checksum.sql 2>/dev/null > /tmp/db-after-$ts.txt
if diff -q /tmp/db-before-$ts.txt /tmp/db-after-$ts.txt >/dev/null; then echo "DB_UNCHANGED: 34 张表校验和一致"; else echo "DB_DIFF:"; diff /tmp/db-before-$ts.txt /tmp/db-after-$ts.txt || true; fi
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null > /tmp/counts-after-$ts.txt
echo "rows_before=$(awk -F"\t" "{s+=\$2} END {print s}" /tmp/counts-before-$ts.txt)  rows_after=$(awk -F"\t" "{s+=\$2} END {print s}" /tmp/counts-after-$ts.txt)"
echo DEPLOY_DONE_$ts
