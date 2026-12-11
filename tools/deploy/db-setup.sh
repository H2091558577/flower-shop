set -e
echo "== 1. my.cnf (utf8mb4) =="
mkdir -p /etc/my.cnf.d
cat >/etc/my.cnf.d/litemall.cnf <<'EOF'
[mysqld]
character-set-server=utf8mb4
collation-server=utf8mb4_unicode_ci
skip-character-set-client-handshake
# 放宽 ONLY_FULL_GROUP_BY，兼容 litemall 的统计 SQL
sql_mode=STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION
max_connections=300
innodb_buffer_pool_size=256M
EOF
echo "== 2. start mysqld =="
systemctl enable mysqld >/dev/null 2>&1 || true
systemctl start mysqld
for i in $(seq 1 30); do mysqladmin ping >/dev/null 2>&1 && break; sleep 2; done
systemctl is-active mysqld

echo "== 3. reset root password to root =="
TMPPW=$(grep 'temporary password' /var/log/mysqld.log | tail -n 1 | sed 's/.*root@localhost: //')
if [ -n "$TMPPW" ]; then
  mysql -uroot -p"$TMPPW" --connect-expired-password -e "ALTER USER 'root'@'localhost' IDENTIFIED BY 'Root@12345';" 2>/dev/null || true
fi
mysql -uroot -p'Root@12345' -e "SET GLOBAL validate_password.policy=LOW; SET GLOBAL validate_password.length=4;" 2>/dev/null || true
mysql -uroot -p'Root@12345' -e "ALTER USER 'root'@'localhost' IDENTIFIED BY 'root'; FLUSH PRIVILEGES;" 2>/dev/null || true
mysql -uroot -proot -e "SELECT VERSION() AS version, @@character_set_server AS cs, @@sql_mode AS sqlmode\G"
echo ROOT_PASSWORD_OK

echo "== 4. import schema + tables + flower data =="
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_schema.sql
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/litemall_table.sql
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/flower_data.sql

echo "== 5. verify =="
mysql -uroot -proot --default-character-set=utf8mb4 -e "
USE litemall;
SELECT COUNT(*) AS tables_total FROM information_schema.tables WHERE table_schema='litemall';
SELECT COUNT(*) AS goods FROM litemall_goods;
SELECT COUNT(*) AS category FROM litemall_category;
SELECT COUNT(*) AS products FROM litemall_goods_product;
SELECT id,username FROM litemall_admin;
"
echo DB_IMPORT_OK