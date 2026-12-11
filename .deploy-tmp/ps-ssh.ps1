function Connect-LitemallVM {
    $pw = ConvertTo-SecureString "toor" -AsPlainText -Force
    $cred = New-Object System.Management.Automation.PSCredential("root", $pw)
    $session = New-PSSession -ComputerName 10.253.248.50 -Credential $cred
    return $session
}
