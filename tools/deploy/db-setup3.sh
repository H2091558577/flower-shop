set -e
echo "== persist validate_password policy =="
grep -q 'validate_password_policy' /etc/my.cnf || cat >>/etc/my.cnf <<'EOF'
plugin-load-add=validate_password.so
validate_password_policy=LOW
validate_password_length=4
EOF
systemctl restart mysqld
for i in $(seq 1 30); do mysqladmin -uroot -proot ping >/dev/null 2>&1 && break; sleep 2; done
printf 'SHOW VARIABLES LIKE "validate_password_policy";\n' > /tmp/check2.sql
mysql -uroot -proot < /tmp/check2.sql 2>/dev/null

echo "== import =="
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_schema.sql 2>&1 | grep -v Warning || true
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/litemall_table.sql 2>&1 | grep -v Warning || true
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/flower_data.sql 2>&1 | grep -v Warning || true

echo "== verify =="
mysql -uroot -proot < /tmp/verify.sql 2>/dev/null
echo DB_IMPORT_DONE