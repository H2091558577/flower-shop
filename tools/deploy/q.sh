cat > /tmp/q.sql <<'SQL'
USE litemall;
SELECT 'log_rows' AS k, COUNT(*) AS v FROM litemall_log
UNION ALL SELECT 'admin_rows', COUNT(*) FROM litemall_admin
UNION ALL SELECT 'order_rows', COUNT(*) FROM litemall_order;
SELECT id, admin_id, ip, time FROM litemall_log ORDER BY id DESC LIMIT 3;
SELECT id, username, last_login_ip, last_login_time FROM litemall_admin;
SQL
mysql -uroot -proot --default-character-set=utf8mb4 -N -B < /tmp/q.sql 2>/dev/null