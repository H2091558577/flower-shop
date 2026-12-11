set -e
echo "== clean rebuild in documented order =="
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_schema.sql 2>/dev/null
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/litemall_table.sql 2>/dev/null
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/litemall_data.sql 2>/dev/null
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/flower_data.sql 2>/dev/null
echo "== counts =="
mysql -uroot -proot < /tmp/v.sql 2>/dev/null
echo SEED_OK