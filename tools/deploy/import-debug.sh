echo "== schemas =="
mysql -uroot -proot -N -B -e "SHOW DATABASES;" 2>/dev/null
echo "== import again, show errors =="
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_local_dump.sql; echo "import_exit=$?"
echo "== tables =="
mysql -uroot -proot -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='litemall';" 2>/dev/null