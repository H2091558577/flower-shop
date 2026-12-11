set -e
echo "== mysqld start =="
systemctl enable mysqld >/dev/null 2>&1 || true
systemctl start mysqld
sleep 5
systemctl is-active mysqld

echo "== set root password =="
TMPPW=$(grep 'temporary password' /var/log/mysqld.log | tail -n 1 | sed 's/.*root@localhost: //')
if [ -n "$TMPPW" ]; then
  mysql -uroot -p"$TMPPW" --connect-expired-password -e "ALTER USER 'root'@'localhost' IDENTIFIED BY 'Root@12345';" 2>/dev/null
fi
mysql -uroot -p'Root@12345' -e "SET GLOBAL validate_password.policy=LOW; SET GLOBAL validate_password.length=4;" 2>/dev/null || true
mysql -uroot -p'Root@12345' -e "ALTER USER 'root'@'localhost' IDENTIFIED BY 'root'; FLUSH PRIVILEGES;" 2>/dev/null || \
mysql -uroot -proot -e "SELECT 'already' AS state;" 2>/dev/null || true
mysql -uroot -proot -e "SELECT VERSION() AS version, @@character_set_server AS cs;"
echo DB_PASSWORD_OK