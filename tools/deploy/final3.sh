echo "== 最终状态 =="
systemctl is-active mysqld litemall
ss -lntp | grep 8081
curl -s -o /dev/null -w "home=%{http_code} " http://127.0.0.1:8081/
curl -s -o /dev/null -w "admin=%{http_code} " http://127.0.0.1:8081/admin/
curl -s -o /dev/null -w "image=%{http_code}\n" http://127.0.0.1:8081/wx/image/9
echo "== 表数 / 行数 =="
mysql -uroot -proot -N -B -e "SELECT CONCAT(\"tables=\", COUNT(*)) FROM information_schema.tables WHERE table_schema=\"litemall\"" 2>/dev/null
mysql -uroot -proot -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null | awk -F"\t" "{s+=\$2} END {print \"rows=\" s}"
echo "== 备份文件 =="
ls -lh /opt/litemall/sql/*.sql | head -n 12
echo FINAL2_OK
