# -*- coding: utf-8 -*-
"""
生成可靠的 Windows 启动脚本（GBK 编码 + CRLF 换行，双击即可运行）
输出：
  start-backend.cmd    启动后端（管理后台 + 网页版 + 接口，8081）
  start-admin.cmd      可选：管理后台前端热更新调试（9527）
  打开管理后台.cmd      只打开浏览器（服务已在运行时用）
  环境自检.cmd          检查 JDK / jar / 端口 / 数据库
  tools/wait-and-open.ps1   等接口就绪后自动打开浏览器
用法： python tools/gen_cmd.py
"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

WAIT_PS1 = r"""# 等后端接口就绪后自动打开浏览器（由 start-backend.cmd 调用）
param(
    [string]$Url = 'http://localhost:8081/',
    [string]$Probe = 'http://localhost:8081/wx/home/index',
    [int]$TimeoutSec = 120
)

$deadline = (Get-Date).AddSeconds($TimeoutSec)
while ((Get-Date) -lt $deadline) {
    try {
        $r = Invoke-WebRequest -Uri $Probe -UseBasicParsing -TimeoutSec 3
        if ($r.StatusCode -eq 200) {
            Start-Process $Url
            exit 0
        }
    } catch {
        Start-Sleep -Seconds 2
    }
}
exit 1
"""

BACKEND = r"""@echo off
chcp 936 >nul
setlocal
title 鲜花订购与管理系统 - 后端服务(8081)
rem 切到 backend 目录运行：日志 logs/ 与上传目录 storage/ 都会落在 backend 下
cd /d "%~dp0backend"

set "JAR=%~dp0backend\litemall-all\target\litemall-all-0.1.0-exec.jar"

rem ---------- 1. 检查后端程序文件 ----------
if not exist "%JAR%" (
    echo.
    echo [错误] 找不到后端程序文件：
    echo        %JAR%
    echo.
    echo 请先打包（在 backend 目录执行下面这条命令）：
    echo    mvn -o -B -DskipTests -pl litemall-all -am package
    echo.
    pause
    exit /b 1
)

rem ---------- 2. 找 JDK ----------
set "JAVA_EXE="
if exist "E:\java\jdk-11.0.20\bin\java.exe" set "JAVA_EXE=E:\java\jdk-11.0.20\bin\java.exe"
if not defined JAVA_EXE if exist "E:\java\jdk-21.0.10\bin\java.exe" set "JAVA_EXE=E:\java\jdk-21.0.10\bin\java.exe"
if not defined JAVA_EXE if exist "%JAVA_HOME%\bin\java.exe" set "JAVA_EXE=%JAVA_HOME%\bin\java.exe"
if not defined JAVA_EXE for %%j in (java.exe) do if not "%%~$PATH:j"=="" set "JAVA_EXE=%%~$PATH:j"
if not defined JAVA_EXE (
    echo.
    echo [错误] 没有找到 java.exe
    echo        请安装 JDK 11，或用记事本打开本脚本，把 JAVA_EXE 改成你的 java.exe 路径
    echo.
    pause
    exit /b 1
)

rem ---------- 3. 8081 已在监听则不再重复启动 ----------
powershell -NoProfile -ExecutionPolicy Bypass -Command "try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',8081);$c.Close();Write-Output 'open'}catch{Write-Output 'closed'}" > "%TEMP%\flower_port.txt" 2>nul
set "PORT_OPEN="
set /p PORT_OPEN=<"%TEMP%\flower_port.txt"
del "%TEMP%\flower_port.txt" >nul 2>nul

if /i "%PORT_OPEN%"=="open" (
    echo.
    echo [提示] 8081 端口已在监听，服务已经在运行中，无需重复启动。
    echo.
    echo        网页版商城： http://localhost:8081/
    echo        管理后台  ： http://localhost:8081/admin/
    echo.
    echo        马上为你打开网页版商城；如需重启服务，先执行：
    echo            taskkill /f /im java.exe
    echo.
    explorer "http://localhost:8081/"
    pause
    exit /b 0
)

echo ============================================================
echo    鲜花订购与管理系统  Flower Ordering ^& Management
echo ------------------------------------------------------------
echo    网页版商城 :  http://localhost:8081/         ^(首页^)
echo    管理后台   :  http://localhost:8081/admin/   ^(管理系统^)
echo    小程序接口 :  http://localhost:8081/wx/
echo ------------------------------------------------------------
echo    局域网用本机 IP 访问，例如：
echo        网页版  http://192.168.1.10:8081/
echo        管理后台 http://192.168.1.10:8081/admin/
echo    ^(需在防火墙放行 8081 端口^)
echo ------------------------------------------------------------
echo    管理员：admin123 / admin123
echo    会  员：flower01 / 123456
echo ============================================================
echo    正在启动，首次约 10-20 秒；接口就绪后浏览器会自动打开，
echo    也可以手动访问上面的地址。关闭本窗口即停止服务。
echo.

start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0tools\wait-and-open.ps1" -Url "http://localhost:8081/" -Probe "http://localhost:8081/wx/home/index"

"%JAVA_EXE%" -Dfile.encoding=UTF-8 -jar "%JAR%"

echo.
echo 服务已停止。
echo 如果是端口冲突或数据库连不上，请看上面窗口里的报错信息。
pause
"""

ADMIN = r"""@echo off
chcp 936 >nul
setlocal
title 鲜花订购与管理系统 - 管理后台开发模式(9527)
cd /d "%~dp0frontend\litemall-admin"

where node >nul 2>nul
if errorlevel 1 set "PATH=E:\New Folder;%PATH%"
set "NODE_OPTIONS=--openssl-legacy-provider"

if not exist "node_modules" (
    echo [提示] 未检测到 node_modules，正在安装前端依赖（需要联网）...
    call npm install --registry https://registry.npmmirror.com --legacy-peer-deps
)

echo ============================================================
echo   这是【可选】的前端热更新调试模式，只启动 9527 的页面，
echo   接口仍然请求后端 8081，所以请先运行 start-backend.cmd。
echo ------------------------------------------------------------
echo   调试地址： http://localhost:9527
echo   正式验收请直接打开后端地址： http://localhost:8081/
echo ============================================================
echo.

start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0tools\wait-and-open.ps1" -Url "http://localhost:9527/" -Probe "http://localhost:9527/" -TimeoutSec 180

call npm run dev
pause
"""

OPEN_ADMIN = r"""@echo off
chcp 936 >nul
setlocal
title 打开鲜花订购与管理系统
echo 网页版商城： http://localhost:8081/
echo 管理后台  ： http://localhost:8081/admin/
echo.
start "" "http://localhost:8081/"
timeout /t 2 >nul
start "" "http://localhost:8081/admin/"
exit /b 0
"""

CHECK_ENV = r"""@echo off
chcp 936 >nul
setlocal
title 鲜花订购与管理系统 - 环境自检
cd /d "%~dp0"
echo ============================================================
echo    环境自检
echo ============================================================
echo.

echo [1] JDK
set "JAVA_EXE="
if exist "E:\java\jdk-11.0.20\bin\java.exe" set "JAVA_EXE=E:\java\jdk-11.0.20\bin\java.exe"
if not defined JAVA_EXE for %%j in (java.exe) do if not "%%~$PATH:j"=="" set "JAVA_EXE=%%~$PATH:j"
if defined JAVA_EXE (
    echo     路径： %JAVA_EXE%
    "%JAVA_EXE%" -version
) else (
    echo     [错误] 未找到 java.exe
)
echo.

echo [2] 后端程序文件
if exist "backend\litemall-all\target\litemall-all-0.1.0-exec.jar" (
    echo     [OK] backend\litemall-all\target\litemall-all-0.1.0-exec.jar
) else (
    echo     [错误] 缺少 jar，请在 backend 目录执行：
    echo            mvn -o -B -DskipTests -pl litemall-all -am package
)
echo.

echo [3] 前端页面
if exist "frontend\litemall-admin\dist\index.html" (echo     [OK] 管理后台 dist) else (echo     [警告] 缺少前端 dist，需在 frontend\litemall-admin 执行 npm run build)
if exist "frontend\flower-web\index.html" (echo     [OK] 网页版 flower-web) else (echo     [错误] 缺少网页版目录 frontend\flower-web)
if exist "frontend\litemall-wx\app.json" (echo     [OK] 小程序 litemall-wx) else (echo     [警告] 缺少小程序目录)
echo.

echo [4] 端口检查
set "P8081=closed"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',8081);$c.Close();Write-Output 'open'}catch{Write-Output 'closed'}" > "%TEMP%\flower_p1.txt" 2>nul
set /p P8081=<"%TEMP%\flower_p1.txt"
del "%TEMP%\flower_p1.txt" >nul 2>nul
set "P9527=closed"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',9527);$c.Close();Write-Output 'open'}catch{Write-Output 'closed'}" > "%TEMP%\flower_p2.txt" 2>nul
set /p P9527=<"%TEMP%\flower_p2.txt"
del "%TEMP%\flower_p2.txt" >nul 2>nul
set "P3306=closed"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',3306);$c.Close();Write-Output 'open'}catch{Write-Output 'closed'}" > "%TEMP%\flower_p3.txt" 2>nul
set /p P3306=<"%TEMP%\flower_p3.txt"
del "%TEMP%\flower_p3.txt" >nul 2>nul

if /i "%P8081%"=="open" (echo     8081 : 已监听 -^> http://localhost:8081/  ^| 后台 /admin/) else (echo     8081 : 未监听, 请双击 start-backend.cmd 启动)
if /i "%P9527%"=="open" (echo     9527 : 已监听 -^> http://localhost:9527/) else (echo     9527 : 未监听, 前端调试模式未启动)
if /i "%P3306%"=="open" (echo     3306 : 已监听, MySQL 正常) else (echo     3306 : 未监听, MySQL 没有启动!)
echo.

echo [5] 数据库
set "MYSQL=D:\phpstudy_pro\Extensions\MySQL5.7.26\bin\mysql.exe"
if exist "%MYSQL%" (
    "%MYSQL%" -h127.0.0.1 -uroot -proot --default-character-set=gbk -e "select count(*) as 鲜花数量 from litemall.litemall_goods;" 2>nul
    if errorlevel 1 (echo     [错误] 连不上数据库 litemall，请检查 MySQL 是否启动、root/root 是否正确)
) else (
    echo     [警告] 未找到 mysql.exe，跳过数据库检查
)
echo.
echo ============================================================
pause
"""

FILES = {
    "start-backend.cmd": BACKEND,
    "start-admin.cmd": ADMIN,
    "打开管理后台.cmd": OPEN_ADMIN,
    "环境自检.cmd": CHECK_ENV,
}


def write(path, text, encoding, bom=False):
    data = text.replace("\r\n", "\n").replace("\n", "\r\n").encode(encoding)
    if bom:
        data = b"\xef\xbb\xbf" + data
    with open(path, "wb") as f:
        f.write(data)
    return len(data)


def main():
    for name, text in FILES.items():
        size = write(os.path.join(ROOT, name), text, "gbk")
        print("written %-24s %5d bytes (GBK + CRLF)" % (name, size))

    ps1 = os.path.join(ROOT, "tools", "wait-and-open.ps1")
    size = write(ps1, WAIT_PS1, "utf-8", bom=True)
    print("written %-24s %5d bytes (UTF-8 BOM + CRLF)" % ("tools/wait-and-open.ps1", size))


if __name__ == "__main__":
    main()
