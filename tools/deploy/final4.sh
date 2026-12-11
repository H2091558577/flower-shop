echo "== 最终状态 =="
systemctl is-active mysqld litemall
ss -lntp | grep 8081
echo "== jar 列表 =="
ls -l --time-style=+%m-%d_%H:%M /opt/litemall/app/*.jar
echo "== 数据库（未导入，保持现场）=="
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"orders_total=\", COUNT(*)) FROM litemall_order" 2>/dev/null
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"orders_active=\", COUNT(*)) FROM litemall_order WHERE deleted=0" 2>/dev/null
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"images=\", COUNT(*)) FROM litemall_image" 2>/dev/null
echo "== HTTP =="
curl -s -o /dev/null -w "home=%{http_code} " http://127.0.0.1:8081/
curl -s -o /dev/null -w "admin=%{http_code} " http://127.0.0.1:8081/admin/
curl -s -o /dev/null -w "image=%{http_code}\n" http://127.0.0.1:8081/wx/image/9
echo "== 文档 =="
ls -l --time-style=+%m-%d_%H:%M /opt/litemall/*.md
echo FINAL3_OK
