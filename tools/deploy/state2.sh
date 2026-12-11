echo "== 服务/端口 =="
systemctl is-active mysqld litemall
ss -lntp | grep 8081
echo "== 表/行 =="
mysql -uroot -proot -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null | awk -F"\t" "{s+=\$2;n++} END {print \"tables=\" n, \"rows=\" s}"
echo "== 关键表 =="
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"orders=\", COUNT(*)) FROM litemall_order WHERE deleted=0" 2>/dev/null
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"images=\", COUNT(*)) FROM litemall_image" 2>/dev/null
echo "== 文件 =="
ls -lh /opt/litemall/app/*.jar /opt/litemall/sql/litemall_local_20261119.sql /opt/litemall/sql/backup-before-20261119-*.sql
ls -d /opt/litemall/src*
systemctl is-enabled litemall mysqld
echo STATE_OK
