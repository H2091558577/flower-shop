cat > /tmp/verify.sql <<'SQL'
USE litemall;
SELECT COUNT(*) AS tables_total FROM information_schema.tables WHERE table_schema='litemall';
SELECT COUNT(*) AS goods FROM litemall_goods;
SELECT COUNT(*) AS category FROM litemall_category;
SELECT COUNT(*) AS products FROM litemall_goods_product;
SELECT COUNT(*) AS admins FROM litemall_admin;
SELECT id, name FROM litemall_goods LIMIT 3;
SELECT id, username FROM litemall_admin LIMIT 5;
SQL
mysql -uroot -proot < /tmp/verify.sql 2>/dev/null
echo ---
mysql -uroot -proot -e "SHOW GRANTS FOR 'litemall'@'%';" 2>/dev/null | head -n 3