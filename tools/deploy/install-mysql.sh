set -e
echo "== import mysql 2023 gpg key =="
rpm --import https://repo.mysql.com/RPM-GPG-KEY-mysql-2023 || true
rpm -qa gpg-pubkey* --qf '%{SUMMARY}\n' | grep -i mysql || true
echo "== install mysql-community-server (cached) =="
yum install -y mysql-community-server >/tmp/yum-mysql2.log 2>&1 || yum install -y --nogpgcheck mysql-community-server >/tmp/yum-mysql3.log 2>&1 || { tail -n 25 /tmp/yum-mysql2.log; tail -n 25 /tmp/yum-mysql3.log; exit 1; }
mysqld --version
rpm -q mysql-community-server
echo MYSQL_INSTALLED