cd /opt/litemall/app
jar tvf litemall-all-0.1.0-exec.jar 2>/dev/null | awk "{print \$1, \$8}" | sort -k2 > /tmp/n-all.txt
jar tvf litemall-all-0.1.0-exec.jar.bak-20261119-135538 2>/dev/null | awk "{print \$1, \$8}" | sort -k2 > /tmp/o-all.txt
echo "--- 大小不同的条目（新 vs 旧）---"
diff /tmp/o-all.txt /tmp/n-all.txt | head -n 40 || true
echo "--- 条目总数 ---"
wc -l < /tmp/n-all.txt
wc -l < /tmp/o-all.txt
echo ENTRIES_OK
