# Aegis SCM Windows Target Simulation Profile
$env:OS = "Windows_NT"
$env:COMPUTERNAME = "AEGIS-WIN-SRV01"
$env:SystemRoot = "C:\Windows"
$env:windir = "C:\Windows"
$env:PROCESSOR_ARCHITECTURE = "AMD64"

# Set-ExecutionPolicy mock
function Get-ExecutionPolicy {
    return [Microsoft.PowerShell.ExecutionPolicy]::RemoteSigned
}

# Windows Defender status mock
function Get-MpComputerStatus {
    [PSCustomObject]@{
        AntivirusEnabled = $true
        RealTimeProtectionEnabled = $true
        IoavProtectionEnabled = $true
        BehaviorMonitorEnabled = $true
        AntivirusSignatureLastUpdated = (Get-Date)
        QuickScanStartTime = (Get-Date).AddDays(-1)
    }
}

# Windows Feature mock
function Get-WindowsFeature {
    param([string]$Name = "*")
    @([PSCustomObject]@{
        Name = "Telnet-Client"
        Installed = $false
    },
    [PSCustomObject]@{
        Name = "SMB1Protocol"
        Installed = $false
    })
}
