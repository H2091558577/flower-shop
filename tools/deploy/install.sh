set -e
echo "===== 1. install JDK 11 ====="
yum install -y java-11-openjdk java-11-openjdk-devel >/tmp/yum-java.log 2>&1 || { tail -20 /tmp/yum-java.log; exit 1; }
java -version 2>&1 || true

echo "===== 2. install MySQL 5.7 repo ====="
yum install -y https://repo.mysql.com/mysql57-community-release-el7-11.noarch.rpm >/tmp/yum-mysqlrepo.log 2>&1 || { tail -20 /tmp/yum-mysqlrepo.log; exit 1; }
sed -i 's/^enabled=1/enabled=0/' /etc/yum.repos.d/mysql-community.repo
sed -i '/^\[mysql57-community\]/,/^\[/ s/^enabled=0/enabled=1/' /etc/yum.repos.d/mysql-community.repo
echo "--- enabled mysql repos ---"
grep -A3 'mysql57-community\]' /etc/yum.repos.d/mysql-community.repo | head -n 5

echo "===== 3. install mysql-community-server ====="
yum install -y mysql-community-server >/tmp/yum-mysql.log 2>&1 || { tail -30 /tmp/yum-mysql.log; exit 1; }
mysqld --version || true
echo INSTALL_DONE