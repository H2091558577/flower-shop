echo "== 网络配置文件时间 =="
stat -c '%y  %n' /etc/sysconfig/network-scripts/ifcfg-ens33 /etc/sysconfig/network-scripts/ifcfg-Wired_connection_1 /etc/sysconfig/network-scripts/ifcfg-lo
echo "== ifcfg 内容（十六进制看引号）=="
grep -n IPADDR /etc/sysconfig/network-scripts/ifcfg-ens33 | od -c | head -n 4
echo "== NM keyfile =="
cat /etc/sysconfig/network-scripts/ifcfg-Wired_connection_1 2>/dev/null | head -n 20
echo "== 数据库行数 =="
mysql -uroot -proot -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null | wc -l
mysql -uroot -proot -N -B litemall -e "SELECT COUNT(*) AS orders FROM litemall_order" 2>/dev/null
echo "== 服务 =="
systemctl is-active mysqld litemall
echo "== unit 里的 IP =="
grep -o '192\.168\.[0-9]*\.[0-9]*' /etc/systemd/system/litemall.service | sort -u
# end
