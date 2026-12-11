Set-Location "D:\桌面\litemall"
$mysqldump = "D:\phpstudy_pro\Extensions\MySQL5.7.26\bin\mysqldump.exe"
$out = Join-Path (Get-Location) ".deploy-tmp\litemall_local.sql"
& $mysqldump --host=127.0.0.1 --user=root --password=root --default-character-set=utf8mb4 --single-transaction --quick --hex-blob --routines --events --triggers --set-gtid-purged=OFF --result-file="$out" --databases litemall 2>$null
Write-Output ("local dump exit=$LASTEXITCODE size=" + (Get-Item "$out").Length)
scp -o StrictHostKeyChecking=no "$out" root@10.253.248.50:/opt/litemall/sql/ 2>$null
Write-Output "scp=$LASTEXITCODE"
ssh -o StrictHostKeyChecking=no root@10.253.248.50 "mysql -uroot -proot -e 'DROP DATABASE IF EXISTS litemall;' 2>/dev/null; mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_local.sql 2>/dev/null && echo IMPORT_RC_OK || echo IMPORT_RC_FAIL"
