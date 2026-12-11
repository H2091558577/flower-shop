set -e
echo "== 导入前 VM 状态 =="
mysql -uroot -proot -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='litemall';" 2>/dev/null

echo "== 备份现有库（便于回滚）=="
ts=$(date +%Y%m%d-%H%M%S)
mysqldump -uroot -proot --default-character-set=utf8mb4 --single-transaction --databases litemall > /opt/litemall/sql/backup-before-local-$ts.sql 2>/dev/null || true
ls -lh /opt/litemall/sql/backup-before-local-$ts.sql

echo "== 导入本地数据 =="
mysql -uroot -proot -e "DROP DATABASE IF EXISTS litemall;" 2>/dev/null
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_local_dump.sql 2>&1 | grep -v "Warning" || true

echo "== 导入后统计 =="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B < /tmp/counts.sql 2>/dev/null > /tmp/vm-counts.txt
cat /tmp/vm-counts.txt
echo "== 表数量 / 总行数 =="
mysql -uroot -proot -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='litemall' AND table_type='BASE TABLE';" 2>/dev/null
awk -F'\t' '{s+=$2} END {print "total_rows=" s}' /tmp/vm-counts.txt
echo "== 字符集校验 =="
mysql -uroot -proot -N -B -e "SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='litemall';" 2>/dev/null
mysql -uroot -proot -N -B -e "USE litemall; SELECT id,name FROM litemall_goods ORDER BY id LIMIT 3;" 2>/dev/null
echo IMPORT_DONE