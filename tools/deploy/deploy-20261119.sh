set -e
ts=$(date +%Y%m%d-%H%M%S)
echo "== 1. 备份 VM 现有库 + jar =="
mysqldump -uroot -proot --default-character-set=utf8mb4 --single-transaction --quick --databases litemall > /opt/litemall/sql/backup-before-20261119-$ts.sql 2>/dev/null
cp -a /opt/litemall/app/litemall-all-0.1.0-exec.jar /opt/litemall/app/litemall-all-0.1.0-exec.jar.bak-$ts
ls -lh /opt/litemall/sql/backup-before-20261119-$ts.sql /opt/litemall/app/litemall-all-0.1.0-exec.jar.bak-$ts

echo "== 2. 替换 jar =="
mv /opt/litemall/app/litemall-all-0.1.0-exec.jar.new /opt/litemall/app/litemall-all-0.1.0-exec.jar
ls -lh /opt/litemall/app/litemall-all-0.1.0-exec.jar

echo "== 3. 替换源码 =="
mv /opt/litemall/src /opt/litemall/src-old-$ts
mkdir -p /opt/litemall/src
tar -xzf /opt/litemall/litemall-src.tar.gz -C /opt/litemall/src
echo "src files: $(find /opt/litemall/src -type f | wc -l)"

echo "== 4. 导入本机数据库 =="
mysql -uroot -proot -e "DROP DATABASE IF EXISTS litemall;" 2>/dev/null
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_local_20261119.sql 2>/dev/null
echo import_done
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/counts.sql 2>/dev/null > /tmp/vm-counts-20261119.txt
echo "tables=$(wc -l < /tmp/vm-counts-20261119.txt)"
awk -F"\t" "{s+=\$2} END {print \"rows=\" s}" /tmp/vm-counts-20261119.txt

echo "== 5. 校验和（导入后立刻算，未做任何登录测试）=="
mysql -uroot -proot --default-character-set=utf8mb4 -N -B litemall < /opt/litemall/sql/checksum.sql 2>/dev/null > /tmp/vm-checksum-20261119.txt
echo "checksum_lines=$(wc -l < /tmp/vm-checksum-20261119.txt)"

echo "== 6. 重启服务 =="
systemctl restart litemall
for i in $(seq 1 60); do if ss -lntp 2>/dev/null | grep -q ":8081"; then echo "listening after ${i}x2s"; break; fi; sleep 2; done
systemctl is-active litemall
echo "== 7. HTTP =="
curl -s -o /dev/null -w "home=%{http_code} " http://127.0.0.1:8081/
curl -s -o /dev/null -w "admin=%{http_code} " http://127.0.0.1:8081/admin/
curl -s -o /dev/null -w "image=%{http_code}\n" http://127.0.0.1:8081/wx/image/9
echo DEPLOY_DONE_$ts
