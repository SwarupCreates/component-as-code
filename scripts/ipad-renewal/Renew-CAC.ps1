param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$ipa=Join-Path $PSScriptRoot 'CAC-0.2.0-nightly.9-ipad-unsigned.ipa'
if(!(Test-Path -LiteralPath $ipa)){
    Invoke-WebRequest -Uri 'https://github.com/SwarupCreates/component-as-code/releases/download/v0.2.0-nightly.9/CAC-0.2.0-nightly.9-ipad-unsigned.ipa' -OutFile $ipa
}
$bridge=Join-Path $PSScriptRoot 'apple-local.py'
if((Get-FileHash $ipa).Hash -ne '4f715b498cbf894e1aa8265a1d01b286b4c3e7caf20564ff6b8706c3278e5b62'){ throw 'Unsigned IPA checksum mismatch' }
if((Get-Service 'Apple Mobile Device Service').Status -ne 'Running'){throw 'Start Apple Mobile Device Service'}
$linuxBridge=wsl.exe -d Ubuntu -e wslpath -a $bridge
$linuxIpa=wsl.exe -d Ubuntu -e wslpath -a $ipa
$xtool=wsl.exe -d Ubuntu -e bash -lc 'echo ~/.local/bin/xtool'
function Invoke-CacDevice {
    wsl.exe -d Ubuntu -e python3 $linuxBridge @args
    if($LASTEXITCODE){throw 'Device command failed. Keep the iPad unlocked, connected to Windows and trusted.'}
}
$devices=@(Invoke-CacDevice idevice_id -l)
if($devices.Count -ne 1 -or (Invoke-CacDevice ideviceinfo -s -k ProductType) -notlike 'iPad*'){throw 'Connect only the iPad and unlock it. Do not attach USB to WSL.'}
Invoke-CacDevice idevicepair validate |Out-Null
wsl.exe -d Ubuntu -e bash -lc '~/.local/bin/xtool auth status 2>&1 |grep -q "Logged in"'
if($LASTEXITCODE){throw 'Sign into the original personal team in Ubuntu with ~/.local/bin/xtool auth login --mode password'}
Write-Host 'IPA hash, iPad pairing and saved xtool sign-in verified.'
if(!$CheckOnly){
    if((Read-Host 'Install Nightly.9 with the same team? Confirm backups and verify this is not a downgrade. Type INSTALL') -cne 'INSTALL'){return}
    Invoke-CacDevice $xtool install --usb $linuxIpa
    Write-Host 'Open Component as Code and confirm your existing projects.'
}
