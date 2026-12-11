cd /opt/litemall/app
echo "== 新旧 jar 的模块大小差异 =="
jar tvf litemall-all-0.1.0-exec.jar 2>/dev/null | grep -E "BOOT-INF/lib/litemall.*\.jar$" | awk "{print \$1, \$8}" | sed "s#BOOT-INF/lib/##" | sort -k2 > /tmp/n.txt
jar tvf litemall-all-0.1.0-exec.jar.bak-20261119-135538 2>/dev/null | grep -E "BOOT-INF/lib/litemall.*\.jar$" | awk "{print \$1, \$8}" | sed "s#BOOT-INF/lib/##" | sort -k2 > /tmp/o.txt
diff /tmp/o.txt /tmp/n.txt || true
echo "== 静态资源条目数 =="
jar tf litemall-all-0.1.0-exec.jar 2>/dev/null | grep -c "^BOOT-INF/classes/static/"
jar tf litemall-all-0.1.0-exec.jar.bak-20261119-135538 2>/dev/null | grep -c "^BOOT-INF/classes/static/"
echo JARDIFF_OK
