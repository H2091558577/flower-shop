set -e
echo "== probe =="
mysql -uroot -p'Root@12345' -e "SELECT 'ok' AS state;" 2>&1 | tail -n 2
echo "== 5.7 style policy downgrade =="
mysql -uroot -p'Root@12345' -e "SET GLOBAL validate_password_policy=LOW; SET GLOBAL validate_password_length=4; SHOW VARIABLES LIKE 'validate_password%';"
mysql -uroot -p'Root@12345' -e "ALTER USER 'root'@'localhost' IDENTIFIED BY 'root'; FLUSH PRIVILEGES;"
mysql -uroot -proot -e "SELECT VERSION() AS version, @@character_set_server AS cs;" 2>&1 | tail -n 4
echo ROOT_PASSWORD_OK