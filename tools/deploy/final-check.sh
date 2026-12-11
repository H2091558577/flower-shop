echo "== services =="
systemctl is-active mysqld litemall
echo "== db =="
mysql -uroot -proot -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null | awk -F'\t' '{s+=$2; n++} END {printf "tables=%s rows=%s\n", n, s}'
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT('orders=',COUNT(*)) FROM litemall_order;" 2>/dev/null
echo "== http =="
curl -s -o /dev/null -w "home=%{http_code}\n" http://127.0.0.1:8081/
curl -s -o /dev/null -w "admin=%{http_code}\n" http://127.0.0.1:8081/admin/
curl -s http://127.0.0.1:8081/wx/home/index | head -c 60; echo