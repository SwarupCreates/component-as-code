param([Parameter(Mandatory)][long]$Run,[long]$PublishedRun)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$repo='SwarupCreates/component-as-code'
$sha=git rev-parse HEAD
$version=(Get-Content package.json -Raw|ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+-nightly\.\d+$'){throw 'Nightly only'}
function Assert-CacRun([long]$Id,[string]$Workflow,[string]$Trigger){
    $job=gh api "repos/$repo/actions/runs/$Id"|ConvertFrom-Json
    if($job.conclusion -ne 'success' -or $job.event -ne $Trigger -or $job.path -ne ".github/workflows/$Workflow.yml" -or
       $job.head_sha -ne $sha -or $job.head_branch -ne 'feature/firstcommit-v1.0' -or $job.head_repository.full_name -ne $repo){throw "Wrong source or unsuccessful run $Id"}
}
Assert-CacRun $Run mobile push
git diff --exit-code HEAD -- src src-tauri scripts package.json
$root="$PWD/mobile-output/$sha"
$out="$root/delivery"
New-Item -ItemType Directory -Force $out | Out-Null
$assets=@()
foreach($target in 'arm64','x86_64','ipad'){
    $name=if($target -eq 'ipad'){'ipad-unsigned'}else{"android-$target-unsigned"}
    $dir="$root/$name"
    gh run download $Run -R $repo -n $name -D $dir
    $meta=Get-Content "$dir/revision.json" -Raw|ConvertFrom-Json
    if($meta.revision -ne $sha -or $meta.dirty -ne $false -or $meta.signed -ne $false){throw 'Unexpected artifact metadata'}
    $file=if($target -eq 'ipad'){"CAC-$version-ipad-unsigned.ipa"}else{'app-universal-release-unsigned.apk'}
    if((Get-FileHash "$dir/$file").Hash -ne ((Get-Content "$dir/SHA256SUMS") -split ' ')[0]){throw "Checksum failure $name"}
    if($target -eq 'ipad'){
        $entries=tar -tf "$dir/$file"
        if($entries -match 'embedded.mobileprovision|_CodeSignature' -or $entries -notcontains 'Payload/CAC.app/Web/index.html'){throw 'Expected unsigned iPad bundle'}
        Copy-Item "$dir/$file" $out
    }else{
        $abi=if($target -eq 'arm64'){'arm64-v8a'}else{'x86_64'}
        $info=& "$env:ANDROID_HOME/build-tools/36.0.0/aapt.exe" dump badging "$dir/$file"
        if($info -notcontains "native-code: '$abi'"){throw 'Wrong ABI'}
        & ./scripts/sign-android.ps1 -Apk "$dir/$file"
        $file="CAC-$version-$target.apk"
        Copy-Item "mobile-output/android/$file" $out
    }
    $assets+="$out/$file"
}
@{sha=$sha;version=$version;run=$Run;dirty=$false;ipad='unsigned - personal provisioning required'}|ConvertTo-Json|Set-Content "$out/mobile-revision.json"
$assets+="$out/mobile-revision.json"
$assets|ForEach-Object {"$((Get-FileHash $_).Hash.ToLower())  $(Split-Path -Leaf $_)"}|Set-Content "$out/MOBILE-SHA256SUMS.txt" -Encoding ascii
$assets+="$out/MOBILE-SHA256SUMS.txt"
if($PublishedRun){
    if($version -ne '0.2.0-nightly.9'){throw 'REL-06 publishes mobile assets through windows.yml only.'}
    Assert-CacRun $PublishedRun windows workflow_dispatch
    $tag="v$version"
    $release=gh api "repos/$repo/releases/tags/$tag"|ConvertFrom-Json
    if(!$release.prerelease -or $release.draft -or (gh api "repos/$repo/commits/$tag" --jq .sha) -ne $sha){throw 'Release mismatch'}
    foreach($asset in $assets){
        $leaf=Split-Path -Leaf $asset
        $existing=$release.assets|Where-Object name -eq $leaf
        if($existing){
            if($existing.digest -ne "sha256:$((Get-FileHash $asset).Hash)"){throw "Refusing to overwrite $leaf"}
        }else{gh release upload $tag $asset -R $repo}
    }
    $published=gh api "repos/$repo/releases/tags/$tag"|ConvertFrom-Json
    foreach($asset in $assets){
        $leaf=Split-Path -Leaf $asset
        if(($published.assets|Where-Object name -eq $leaf).digest -ne "sha256:$((Get-FileHash $asset).Hash)"){throw "Published hash mismatch $leaf"}
    }
}
