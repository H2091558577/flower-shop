cat > /tmp/q2.sql <<'SQL'
USE litemall;
SHOW COLUMNS FROM litemall_log;
SHOW COLUMNS FROM litemall_admin;
SQL
mysql -uroot -proot --default-character-set=utf8mb4 -N -B < /tmp/q2.sql