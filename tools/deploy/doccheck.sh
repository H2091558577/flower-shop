ls -l /opt/litemall/*.md
echo "--- md files ---"
find /opt/litemall -maxdepth 2 -name "*.md" -printf "%TY-%Tm-%Td %TH:%TM  %s  %p\n"
echo "--- grep 43.50 in docs ---"
grep -rl "192.168.43.50" /opt/litemall --include="*.md" 2>/dev/null
echo DONE
