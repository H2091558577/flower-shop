echo "== VM 时间/运行 =="
date
uptime
echo "== 服务 =="
systemctl is-active mysqld litemall
ss -lntp | grep 8081
echo "== 现有部署 =="
ls -lh /opt/litemall/app/
ls -d /opt/litemall/src* 2>/dev/null
echo "== 数据库 =="
mysql -uroot -proot -N -B -e "SELECT CONCAT(\"tables=\", COUNT(*)) FROM information_schema.tables WHERE table_schema=\"litemall\"" 2>/dev/null
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"orders=\", COUNT(*), \" images=\", (SELECT COUNT(*) FROM litemall_image)) FROM litemall_order" 2>/dev/null
echo "== 磁盘 =="
df -h / | tail -n 1
echo VMSTATE_OK
