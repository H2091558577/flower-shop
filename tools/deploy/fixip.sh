set -e
echo "== 更新 unit 中的 IP =="
cp -a /etc/systemd/system/litemall.service /etc/systemd/system/litemall.service.bak
sed -i "s/192\.168\.100\.50/192.168.43.50/g" /etc/systemd/system/litemall.service
grep -o "http://[0-9.]*:8081[^ ]*" /etc/systemd/system/litemall.service
systemctl daemon-reload
systemctl restart litemall
for i in $(seq 1 60); do if ss -lntp 2>/dev/null | grep -q ":8081"; then echo "listening"; break; fi; sleep 2; done
systemctl is-active litemall
echo "== 当前各业务表行数 =="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null | sort
echo UNIT_DONE
