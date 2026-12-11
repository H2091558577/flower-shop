mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"total=\", COUNT(*)) FROM litemall_order" 2>/dev/null
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"deleted=\", deleted, \" n=\", COUNT(*)) FROM litemall_order GROUP BY deleted" 2>/dev/null
mysql -uroot -proot -N -B litemall -e "SELECT CONCAT(\"deleted_flag_rows=\", COUNT(*)) FROM litemall_order WHERE deleted = 1" 2>/dev/null
echo SQL_DONE
