param([Parameter(Mandatory)][string]$Apk,[switch]$InitializeKey)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$tools="$env:ANDROID_HOME/build-tools/36.0.0"
$store="$HOME/.cac-android"
$key="$store/release.p12"
$password="$store/password.dpapi"
$version=(Get-Content package.json -Raw|ConvertFrom-Json).version
$out="$PWD/mobile-output/android"
New-Item -ItemType Directory -Force $out|Out-Null
if($InitializeKey){
    New-Item -ItemType Directory $store|Out-Null
    $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    icacls.exe $store /inheritance:r /grant:r "*${sid}:(OI)(CI)F" | Out-Null
    $secret=[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(36))
    ConvertTo-SecureString $secret -AsPlainText -Force | ConvertFrom-SecureString | Set-Content $password
}
try {
    $secure=Get-Content $password|ConvertTo-SecureString
    $env:CAC_ANDROID_PASS=[Net.NetworkCredential]::new('',$secure).Password
    if($InitializeKey){
        keytool.exe -genkeypair -keystore $key -storetype PKCS12 -storepass:env CAC_ANDROID_PASS -alias cac -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Component as Code"
    }
    $info=& "$tools/aapt.exe" dump badging $Apk
    if($info[0] -notlike "*name='com.swarupcreates.componentascode'*versionName='$version'*"){throw $info[0]}
    $abi=if($info -contains "native-code: 'arm64-v8a'"){'arm64'}elseif($info -contains "native-code: 'x86_64'"){'x86_64'}else{throw 'Expected single ABI'}
    $file="$out/CAC-$version-$abi.apk"
    & "$tools/zipalign.exe" -P 16 -f 4 $Apk "$out/aligned.tmp"
    & "$tools/apksigner.bat" sign --ks $key --ks-pass env:CAC_ANDROID_PASS --out $file "$out/aligned.tmp"
    & "$tools/apksigner.bat" verify --verbose --print-certs $file
    & "$tools/zipalign.exe" -c -P 16 4 $file
    $hash=(Get-FileHash $file).Hash.ToLower()
    "$hash  $(Split-Path -Leaf $file)"|Set-Content "$file.sha256" -Encoding ascii
    $info[0]
    $hash
} finally { Remove-Item Env:CAC_ANDROID_PASS -ErrorAction SilentlyContinue }
