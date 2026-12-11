find /opt/litemall -maxdepth 2 -name "*.md" -newermt "2026-11-19 13:40" -printf "%TY-%Tm-%Td %TH:%TM %s  %p\n"
echo "--- 内容抽查 ---"
grep -l "2026-11-19 13:43" /opt/litemall --include="*.md" 2>/dev/null
echo DOC_CHECK_OK
