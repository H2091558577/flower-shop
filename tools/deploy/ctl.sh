set -e
cat >/usr/local/bin/litemall-ctl <<'EOF'
#!/bin/bash
# litemall 快捷运维脚本
B=http://192.168.100.50:8081
case "$1" in
  start|stop|restart|status) systemctl "$1" litemall ;;
  log) journalctl -u litemall -f -n 80 ;;
  db) mysql -uroot -proot litemall ;;
  url) echo "网页版商城: $B/"; echo "管理后台  : $B/admin/"; echo "管理端接口: $B/admin/"; echo "客户端接口: $B/wx/" ;;
  *) echo "用法: litemall-ctl {start|stop|restart|status|log|db|url}" ;;
esac
EOF
chmod +x /usr/local/bin/litemall-ctl
litemall-ctl url
echo CTL_OK