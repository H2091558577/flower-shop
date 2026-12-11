echo "== log files =="
ls -l /opt/litemall/logs/
echo "== grep No mapping =="
grep -h "No mapping\|404\|Whitelabel" /opt/litemall/logs/*.log 2>/dev/null | tail -n 20
echo "== journal for 06:36..06:40 =="
journalctl -u litemall --since "06:36" --until "06:41" --no-pager -n 200 2>/dev/null