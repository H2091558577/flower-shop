param(
    [Parameter(Mandatory=$true)][ValidateSet("exec","copy")][string]$Mode,
    [string]$Command = "",
    [string]$LocalPath = "",
    [string]$RemotePath = ""
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

if ($Mode -eq "exec") {
    $exe = "C:\WINDOWS\System32\OpenSSH\ssh.exe"
    $argList = @("-o","StrictHostKeyChecking=no","-o","UserKnownHostsFile=NUL",
                 "-o","PubkeyAuthentication=no","-o","NumberOfPasswordPrompts=1",
                 "root@10.253.248.50", $Command)
} else {
    $exe = "C:\WINDOWS\System32\OpenSSH\scp.exe"
    $argList = @("-O","-r","-o","StrictHostKeyChecking=no","-o","UserKnownHostsFile=NUL",
                 "-o","PubkeyAuthentication=no","-o","NumberOfPasswordPrompts=1",
                 $LocalPath, "root@10.253.248.50:$RemotePath")
}

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $exe
$psi.Arguments = ($argList | ForEach-Object { if ($_ -match '[ "]') { '"' + ($_ -replace '"','\"') + '"' } else { $_ } }) -join ' '
$psi.UseShellExecute = $false
$psi.RedirectStandardInput = $true
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError = $true
$psi.CreateNoWindow = $true

$proc = [System.Diagnostics.Process]::Start($psi)
$outReader = $proc.StandardOutput
$errReader = $proc.StandardError
$sbErr = New-Object System.Text.StringBuilder
$outTask = $null

$sw = [System.Diagnostics.Stopwatch]::StartNew()
$passwordSent = $false
while (-not $proc.HasExited) {
    if ($sw.Elapsed.TotalSeconds -gt 900) {
        try { $proc.Kill(); } catch {}
        Write-Error "TIMEOUT after 900s"
        exit 124
    }
    $chunk = ""
    while ($errReader.Peek() -ge 0) {
        $c = $errReader.Read()
        if ($c -eq "`n" -or $c -eq "`r") { break }
        $chunk += [char]$c
    }
    if ($chunk.Length -gt 0) {
        [void]$sbErr.AppendLine($chunk)
        if (-not $passwordSent -and $chunk -imatch 'assword') {
            Start-Sleep -Milliseconds 300
            $proc.StandardInput.Write("toor`n")
            $proc.StandardInput.Flush()
            $passwordSent = $true
        }
        if ($chunk -imatch '(Permission denied|denied for root|Host key verification failed|Connection timed out|Connection refused)') {
            try { $proc.Kill(); } catch {}
            break
        }
    } else {
        Start-Sleep -Milliseconds 150
    }
}

# 读取剩余输出
$stdout = $outReader.ReadToEnd()
$stderrTail = $errReader.ReadToEnd()
if ($stderrTail.Length -gt 0) { [void]$sbErr.Append($stderrTail) }

Write-Output "----STDOUT----"
Write-Output $stdout
if (-not $passwordSent) {
    Write-Output "----STDERR(password prompt not seen)----"
    Write-Output $sbErr.ToString()
}
Write-Output ("EXIT=" + $proc.ExitCode)
exit $proc.ExitCode
