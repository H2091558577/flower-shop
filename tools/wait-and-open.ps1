# 等后端接口就绪后自动打开浏览器（由 start-backend.cmd 调用）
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
