cd /opt/litemall/app
ls *.bak-20261119-134308
unzip -l litemall-all-0.1.0-exec.jar "BOOT-INF/classes/*" 2>/dev/null | awk "{print \$4}" | grep -E "\.class$" | sort > /tmp/new-classes.txt
unzip -l litemall-all-0.1.0-exec.jar.bak-20261119-134308 "BOOT-INF/classes/*" 2>/dev/null | awk "{print \$4}" | grep -E "\.class$" | sort > /tmp/old-classes.txt
echo "new_classes=$(wc -l < /tmp/new-classes.txt) old_classes=$(wc -l < /tmp/old-classes.txt)"
echo "--- 新增的类 ---"
comm -23 /tmp/new-classes.txt /tmp/old-classes.txt
echo "--- 删除的类 ---"
comm -13 /tmp/new-classes.txt /tmp/old-classes.txt
echo "--- 静态资源数量 ---"
unzip -l litemall-all-0.1.0-exec.jar "BOOT-INF/classes/static/*" 2>/dev/null | tail -n 1
unzip -l litemall-all-0.1.0-exec.jar.bak-20261119-134308 "BOOT-INF/classes/static/*" 2>/dev/null | tail -n 1
echo JARDIFF_DONE
