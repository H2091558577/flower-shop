echo "== 修复脚本 =="
ls -l /opt/litemall/src/tools/ | grep -i sql
echo "== 图片地址统计 =="
cat > /tmp/img.sql <<SQL
USE litemall;
SELECT "goods_/flower/" AS k, COUNT(*) AS n FROM litemall_goods WHERE pic_url LIKE "/flower/%"
UNION ALL SELECT "goods_/wx/image/", COUNT(*) FROM litemall_goods WHERE pic_url LIKE "/wx/image/%"
UNION ALL SELECT "image_rows", COUNT(*) FROM litemall_image;
SQL
mysql -uroot -proot --default-character-set=utf8mb4 -N -B < /tmp/img.sql 2>/dev/null
echo IMGCHECK_OK
