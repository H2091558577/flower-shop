ts=$(ls -t /tmp/db-before-*.txt | head -n 1 | sed "s#.*db-before-##; s#.txt##")
echo "ts=$ts"
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/checksum.sql 2>/dev/null > /tmp/db-after-final.txt
if diff -q /tmp/db-before-$ts.txt /tmp/db-after-final.txt >/dev/null; then echo "DB_UNCHANGED: 34 张表校验和与部署前一致"; else echo "DB_DIFF:"; diff /tmp/db-before-$ts.txt /tmp/db-after-final.txt; fi
echo "orders=$(mysql -uroot -proot -N -B litemall -e "SELECT COUNT(*) FROM litemall_order" 2>/dev/null)"
echo "goods=$(mysql -uroot -proot -N -B litemall -e "SELECT COUNT(*) FROM litemall_goods" 2>/dev/null)"
echo "tables=$(mysql -uroot -proot -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=(SELECT DATABASE() FROM DUAL)" 2>/dev/null)"
echo "== 服务与监听 =="
systemctl is-active mysqld litemall
ss -lntp | grep 8081
echo "== 本机访问 =="
curl -s -o /dev/null -w "home=%{http_code}\n" http://127.0.0.1:8081/
curl -s -o /dev/null -w "admin=%{http_code}\n" http://127.0.0.1:8081/admin/
curl -s -o /dev/null -w "img=%{http_code}\n" http://127.0.0.1:8081/flower/goods_001.jpg
echo "== jar 内容抽查 =="
grep -c "server.port" /opt/litemall/logs/log.log 2>/dev/null || true
ls -lh /opt/litemall/app/litemall-all-0.1.0-exec.jar
echo CHECKS_DONE
