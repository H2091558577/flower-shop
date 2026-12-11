set -e
echo "== repo checks =="
for u in https://repo.mysql.com/mysql57-community-release-el7-11.noarch.rpm https://mirrors.aliyun.com/mysql/ https://mirrors.aliyun.com/mariadb/yum/ https://mirrors.aliyun.com/mysql/MySQL-5.7/; do
  printf '%s => ' "$u"
  curl -sI -m 10 -o /dev/null -w '%{http_code}\n' "$u" || echo FAIL
done
echo "== yum java =="
yum info java-11-openjdk-headless 2>&1 | head -6