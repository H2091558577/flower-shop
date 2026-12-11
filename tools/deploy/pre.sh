echo "== 上传前：数据库快照（用于证明这次不动库）=="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/checksum.sql 2>/dev/null > /tmp/db-before.txt
mysql -uroot -proot -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null | awk -F'\t' '{s+=$2} END {print "rows_before=" s}' > /tmp/rows-before.txt
cat /tmp/rows-before.txt
echo "== 备份旧 jar 与旧源码 =="
ts=$(date +%Y%m%d-%H%M%S)
cp -a /opt/litemall/app/litemall-all-0.1.0-exec.jar /opt/litemall/app/litemall-all-0.1.0-exec.jar.bak-$ts
ls -lh /opt/litemall/app/
echo SNAPSHOT_OK