param([Parameter(Mandatory)][string]$Apk)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$tools="$env:ANDROID_HOME/build-tools/36.0.0"
$store="$HOME/.cac-android"
$key="$store/release.p12"
$password="$store/password.dpapi"
$version=(Get-Content package.json -Raw|ConvertFrom-Json).version
$out="$PWD/mobile-output/android"
New-Item -ItemType Directory -Force $out|Out-Null
try {
    $secure=Get-Content $password|ConvertTo-SecureString
    $env:CAC_ANDROID_PASS=[Net.NetworkCredential]::new('',$secure).Password
    $info=& "$tools/aapt.exe" dump badging $Apk
    if($info[0] -notlike "*name='com.swarupcreates.componentascode'*versionName='$version'*"){throw $info[0]}
    $abi=if($info -contains "native-code: 'arm64-v8a'"){'arm64'}elseif($info -contains "native-code: 'x86_64'"){'x86_64'}else{throw 'Expected single ABI'}
    $file="$out/CAC-$version-$abi.apk"
    & "$tools/zipalign.exe" -P 16 -f 4 $Apk "$out/aligned.tmp"
    & "$tools/apksigner.bat" sign --ks $key --ks-pass env:CAC_ANDROID_PASS --out $file "$out/aligned.tmp"
    $report=& "$tools/apksigner.bat" verify --verbose --print-certs $file
    if($report -notcontains 'Signer #1 certificate SHA-256 digest: 1b26c835c6749904332747c05af0525618bdd90aff8142b6b03798b6d88be421' -or
       $report -notcontains 'Verified using v2 scheme (APK Signature Scheme v2): true' -or
       $report -notcontains 'Verified using v3 scheme (APK Signature Scheme v3): true'){throw 'Unexpected signing identity or missing signature'}
    $report
    & "$tools/zipalign.exe" -c -P 16 4 $file
    $hash=(Get-FileHash $file).Hash.ToLower()
    "$hash  $(Split-Path -Leaf $file)"|Set-Content "$file.sha256" -Encoding ascii
    $info[0]
    $hash
} finally { Remove-Item Env:CAC_ANDROID_PASS -ErrorAction SilentlyContinue }
