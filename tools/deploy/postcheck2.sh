echo "== 数据库：部署前后对比 =="
ls -l /tmp/db-before-*.txt /tmp/counts-before-*.txt
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/checksum.sql 2>/dev/null > /tmp/db-after-final.txt
diff /tmp/db-before-20261111-070400.txt /tmp/db-after-final.txt > /tmp/db-diff.txt && echo DB_UNCHANGED || { echo DB_DIFF; cat /tmp/db-diff.txt; }
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null > /tmp/counts-after-final.txt
diff /tmp/counts-before-20261111-070400.txt /tmp/counts-after-final.txt > /tmp/counts-diff.txt && echo COUNTS_UNCHANGED || { echo COUNTS_DIFF; cat /tmp/counts-diff.txt; }
echo "== 服务 =="
systemctl is-active mysqld litemall
ss -lntp | grep 8081
echo "== HTTP =="
curl -s -o /dev/null -w "home=%{http_code} " http://127.0.0.1:8081/
curl -s -o /dev/null -w "admin=%{http_code} " http://127.0.0.1:8081/admin/
curl -s -o /dev/null -w "img=%{http_code}\n" http://127.0.0.1:8081/flower/goods_001.jpg
echo "== 文件 =="
ls -lh /opt/litemall/app/ | head -n 5
echo CHECKS_DONE
