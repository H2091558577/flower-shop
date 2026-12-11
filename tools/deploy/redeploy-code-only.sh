set -e
ts=$(date +%Y%m%d-%H%M%S)
echo "== 1. 数据库基线（本次不导库）=="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/checksum.sql 2>/dev/null > /tmp/db-pre-$ts.txt
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null > /tmp/counts-pre-$ts.txt
echo "tables=$(wc -l < /tmp/counts-pre-$ts.txt)"
echo "== 2. 备份旧 jar + 换新 =="
cp -a /opt/litemall/app/litemall-all-0.1.0-exec.jar /opt/litemall/app/litemall-all-0.1.0-exec.jar.bak-$ts
mv /opt/litemall/app/litemall-all-0.1.0-exec.jar.new /opt/litemall/app/litemall-all-0.1.0-exec.jar
ls -l --time-style=+%m-%d_%H:%M /opt/litemall/app/*.jar
echo "== 3. 替换源码 =="
mv /opt/litemall/src /opt/litemall/src-old-$ts
mkdir -p /opt/litemall/src
tar -xzf /opt/litemall/litemall-src.tar.gz -C /opt/litemall/src
echo "src_files=$(find /opt/litemall/src -type f | wc -l)"
echo "== 4. 重启 =="
systemctl restart litemall
for i in $(seq 1 60); do if ss -lntp 2>/dev/null | grep -q ":8081"; then echo "listening after ${i}x2s"; break; fi; sleep 2; done
systemctl is-active litemall
echo "== 5. 数据库是否被动过 =="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/checksum.sql 2>/dev/null > /tmp/db-post-$ts.txt
if diff -q /tmp/db-pre-$ts.txt /tmp/db-post-$ts.txt >/dev/null; then echo DB_UNCHANGED; else echo DB_CHANGED; diff /tmp/db-pre-$ts.txt /tmp/db-post-$ts.txt; fi
echo "== 6. HTTP =="
curl -s -o /dev/null -w "home=%{http_code} " http://127.0.0.1:8081/
curl -s -o /dev/null -w "admin=%{http_code} " http://127.0.0.1:8081/admin/
curl -s -o /dev/null -w "image=%{http_code}\n" http://127.0.0.1:8081/wx/image/9
echo REDEPLOY_DONE_$ts
