echo "== log files =="
ls -l /opt/litemall/logs/ 2>/dev/null
echo "== journal 06:36-06:39 =="
journalctl -u litemall --since "06:35" --until "06:39" --no-pager 2>/dev/null | tail -n 60