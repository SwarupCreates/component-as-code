# Owner-only setup. Use PowerShell 7 on the original signing PC, with transcription disabled.
[CmdletBinding(SupportsShouldProcess,ConfirmImpact='High')]
param([Parameter(Mandatory)][ValidateSet('windows-nightly','windows-release')][string]$Environment)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$repo='SwarupCreates/component-as-code'
$branch=if($Environment -eq 'windows-nightly'){'feature/firstcommit-v1.0'}else{'main'}
$path="repos/$repo/environments/$Environment"
$policy=gh api $path|ConvertFrom-Json
$rules=(gh api "$path/deployment-branch-policies"|ConvertFrom-Json).branch_policies
if($policy.protection_rules.type -notcontains 'required_reviewers' -or
   !$policy.deployment_branch_policy.custom_branch_policies -or
   !($rules|Where-Object {$_.type -eq 'branch' -and $_.name -eq $branch}) -or
   ($rules|Where-Object {$_.type -eq 'branch' -and $_.name -ne $branch})){
    throw 'Review environment protections and restrict signing to the approved branch.'
}
$names=gh secret list --repo $repo --env $Environment --json name --jq '.[].name'
if($names -contains 'CAC_ANDROID_PASS' -or $names -contains 'CAC_ANDROID_P12'){
    throw 'Existing Android secret detected. Review partial setup privately without overwriting keys.'
}
if(!$PSCmdlet.ShouldProcess("$repo / $Environment","Configure existing Android signing identity")){return}
$store=Join-Path $HOME '.cac-android'
$secure=Get-Content "$store/password.dpapi"|ConvertTo-SecureString
try {
    $encoded=[Convert]::ToBase64String([IO.File]::ReadAllBytes("$store/release.p12"))
    $encoded | gh secret set CAC_ANDROID_P12 --repo $repo --env $Environment
    [Net.NetworkCredential]::new('',$secure).Password | gh secret set CAC_ANDROID_PASS --repo $repo --env $Environment
} finally {
    $encoded=$null
    $secure.Dispose()
}
