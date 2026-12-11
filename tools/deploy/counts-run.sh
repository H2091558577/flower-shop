echo "== counts (with stderr) =="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B < /tmp/counts.sql
echo "exit=$?"