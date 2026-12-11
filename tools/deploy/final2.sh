echo "== 最终状态 =="
systemctl is-active mysqld litemall
ss -lntp | grep 8081
echo "== 页面 =="
curl -s -o /dev/null -w "home=%{http_code} " http://127.0.0.1:8081/
curl -s -o /dev/null -w "admin=%{http_code} " http://127.0.0.1:8081/admin/
curl -s -o /dev/null -w "wx=%{http_code}\n" http://127.0.0.1:8081/wx/home/index
echo "== 文档 =="
grep -c "192.168.43.50" /opt/litemall/VM部署说明.md
echo "== jar / 源码 =="
ls -lh /opt/litemall/app/ | head -n 4
ls -d /opt/litemall/src* 2>/dev/null
echo FINAL_OK
