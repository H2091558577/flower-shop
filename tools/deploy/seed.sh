set -e
echo "== import base seed (admin/roles/permissions/region) =="
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/litemall_data.sql 2>&1 | grep -v 'Warning' || true
echo "== re-apply flower business data =="
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/flower_data.sql 2>&1 | grep -v 'Warning' || true
echo "== counts =="
cat > /tmp/v.sql <<'SQL'
USE litemall;
SELECT 'admin' AS t, COUNT(*) AS n FROM litemall_admin
UNION ALL SELECT 'role', COUNT(*) FROM litemall_role
UNION ALL SELECT 'permission', COUNT(*) FROM litemall_permission
UNION ALL SELECT 'region', COUNT(*) FROM litemall_region
UNION ALL SELECT 'goods', COUNT(*) FROM litemall_goods
UNION ALL SELECT 'category', COUNT(*) FROM litemall_category
UNION ALL SELECT 'product', COUNT(*) FROM litemall_goods_product
UNION ALL SELECT 'user', COUNT(*) FROM litemall_user
UNION ALL SELECT 'notice', COUNT(*) FROM litemall_notice
UNION ALL SELECT 'ad', COUNT(*) FROM litemall_ad;
SELECT id, username, avatar FROM litemall_admin;
SQL
mysql -uroot -proot < /tmp/v.sql 2>/dev/null
echo SEED_DONE