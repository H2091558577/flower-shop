cd /opt/litemall/app
echo "--- 模块 jar 大小对比（新 vs 旧）---"
jar tvf litemall-all-0.1.0-exec.jar 2>/dev/null | grep -E "BOOT-INF/lib/litemall.*\.jar$" | awk "{print \$1, \$8}" | sed "s#BOOT-INF/lib/##" | sort -k2 > /tmp/new-libs.txt
jar tvf litemall-all-0.1.0-exec.jar.bak-20261119-134308 2>/dev/null | grep -E "BOOT-INF/lib/litemall.*\.jar$" | awk "{print \$1, \$8}" | sed "s#BOOT-INF/lib/##" | sort -k2 > /tmp/old-libs.txt
diff /tmp/old-libs.txt /tmp/new-libs.txt || true
echo "--- 静态资源差异（文件名）---"
jar tf litemall-all-0.1.0-exec.jar 2>/dev/null | grep "^BOOT-INF/classes/static/" | sort > /tmp/new-st.txt
jar tf litemall-all-0.1.0-exec.jar.bak-20261119-134308 2>/dev/null | grep "^BOOT-INF/classes/static/" | sort > /tmp/old-st.txt
diff /tmp/old-st.txt /tmp/new-st.txt | head -n 30 || true
echo DIFF3_DONE
