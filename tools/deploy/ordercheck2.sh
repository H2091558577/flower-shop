cat > /tmp/oq.sql <<SQL
USE litemall;
SELECT deleted, COUNT(*) AS n FROM litemall_order GROUP BY deleted;
SELECT id, order_sn, order_status, deleted FROM litemall_order ORDER BY id DESC LIMIT 6;
SQL
mysql -uroot -proot --default-character-set=utf8mb4 -N -B < /tmp/oq.sql 2>/dev/null
echo ORDER_DONE
