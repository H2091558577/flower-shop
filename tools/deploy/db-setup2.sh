set -e
echo "== append server settings to /etc/my.cnf =="
grep -q 'litemall-managed' /etc/my.cnf || cat >>/etc/my.cnf <<'EOF'

# ---- litemall-managed (utf8mb4 + 兼容 SQL 模式) ----
[mysqld]
character-set-server=utf8mb4
collation-server=utf8mb4_unicode_ci
skip-character-set-client-handshake
sql_mode=STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION
max_connections=300
innodb_buffer_pool_size=256M
EOF
rm -f /etc/my.cnf.d/litemall.cnf
systemctl restart mysqld
for i in $(seq 1 30); do mysqladmin -uroot -proot ping >/dev/null 2>&1 && break; sleep 2; done
printf 'SHOW VARIABLES LIKE "character_set_server";\nSHOW VARIABLES LIKE "collation_server";\n' > /tmp/check.sql
mysql -uroot -proot < /tmp/check.sql 2>/dev/null
echo CHARSET_OK

echo "== import database =="
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_schema.sql 2>/dev/null
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/litemall_table.sql 2>/dev/null
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/flower_data.sql 2>/dev/null

echo "== verify =="
cat > /tmp/verify.sql <<'SQL'
USE litemall;
SELECT COUNT(*) AS tables_total FROM information_schema.tables WHERE table_schema='litemall';
SELECT COUNT(*) AS goods FROM litemall_goods;
SELECT COUNT(*) AS category FROM litemall_category;
SELECT COUNT(*) AS products FROM litemall_goods_product;
SELECT COUNT(*) AS admins FROM litemall_admin;
SELECT id, username FROM litemall_admin LIMIT 5;
SELECT id, name FROM litemall_goods LIMIT 3;
SQL
mysql -uroot -proot < /tmp/verify.sql 2>/dev/null
echo DB_IMPORT_OK