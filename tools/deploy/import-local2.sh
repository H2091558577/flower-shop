set -e
ts=$(date +%Y%m%d-%H%M%S)
echo "== 1. 覆盖前 VM 现状 =="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null > /tmp/vm-before-$ts.txt || true
echo "tables_before=$(wc -l < /tmp/vm-before-$ts.txt)"
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"orders_before=\", COUNT(*)) FROM litemall_order" 2>/dev/null

echo "== 2. 备份 VM 现有库 =="
mysqldump -uroot -proot --default-character-set=utf8mb4 --single-transaction --quick --databases litemall > /opt/litemall/sql/backup-before-import-$ts.sql 2>/dev/null
ls -lh /opt/litemall/sql/backup-before-import-$ts.sql

echo "== 3. 导入本机数据库（35 张表，含新的 litemall_image）=="
mysql -uroot -proot -e "DROP DATABASE IF EXISTS litemall;" 2>/dev/null
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_local_20261111.sql 2>/dev/null
echo import_exit=$?

echo "== 4. 导入后统计 =="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null > /tmp/vm-after-$ts.txt
echo "tables_after=$(wc -l < /tmp/vm-after-$ts.txt)"
cat /tmp/vm-after-$ts.txt
echo "== 5. 结构/字符集/中文抽查 =="
mysql -uroot -proot -N -B -e "SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=(SELECT \"litemall\")" 2>/dev/null || true
mysql -uroot -proot -N -B litemall -e "SELECT id,name FROM litemall_goods ORDER BY id LIMIT 2" 2>/dev/null
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"image_rows=\", COUNT(*)) FROM litemall_image" 2>/dev/null
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"storage_rows=\", COUNT(*)) FROM litemall_storage" 2>/dev/null
echo IMPORT_DONE_$ts
