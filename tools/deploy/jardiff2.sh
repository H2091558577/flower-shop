cd /opt/litemall/app
which unzip jar 2>/dev/null
jar tf litemall-all-0.1.0-exec.jar 2>/dev/null | grep -E "^BOOT-INF/classes/.*\.class$" | sort > /tmp/new-cls.txt
jar tf litemall-all-0.1.0-exec.jar.bak-20261119-134308 2>/dev/null | grep -E "^BOOT-INF/classes/.*\.class$" | sort > /tmp/old-cls.txt
echo "new=$(wc -l < /tmp/new-cls.txt) old=$(wc -l < /tmp/old-cls.txt)"
echo "--- 新增类 ---"
comm -23 /tmp/new-cls.txt /tmp/old-cls.txt
echo "--- 移除类 ---"
comm -13 /tmp/new-cls.txt /tmp/old-cls.txt
echo "--- 静态资源条目数 ---"
jar tf litemall-all-0.1.0-exec.jar 2>/dev/null | grep -c "^BOOT-INF/classes/static/"
jar tf litemall-all-0.1.0-exec.jar.bak-20261119-134308 2>/dev/null | grep -c "^BOOT-INF/classes/static/"
echo DIFF2_DONE
