set -e
echo "== VM 各表行数 =="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /tmp/counts.sql 2>/dev/null > /tmp/vm-counts.txt
cat /tmp/vm-counts.txt
echo "== 表数量 =="
mysql -uroot -proot -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='litemall' AND table_type='BASE TABLE';" 2>/dev/null
awk -F'\t' '{s+=$2} END {print "total_rows=" s}' /tmp/vm-counts.txt
echo "== 字符集 =="
mysql -uroot -proot -N -B -e "SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='litemall';" 2>/dev/null
echo "== 中文与业务数据抽查 =="
mysql -uroot -proot -N -B -e "USE litemall; SELECT id,name FROM litemall_goods ORDER BY id LIMIT 3; SELECT id,order_sn,order_status,actual_price FROM litemall_order ORDER BY id DESC LIMIT 5; SELECT id,username,mobile FROM litemall_user;" 2>/dev/null
echo COUNTS_DONE