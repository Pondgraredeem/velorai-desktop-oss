#requires -Version 7.4
param([switch]$Initialize, [string]$Directory)
$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'VeloraiReleaseSigning'
$secret=Join-Path $root 'windows-beta-v1.dpapi'
$public=Join-Path $PSScriptRoot '../update-key.pem'
$rsa=[System.Security.Cryptography.RSA]::Create(3072)
try {
 if ($Initialize) {
  if ((Test-Path $public) -or (Test-Path $secret)) { throw 'Refusing to overwrite the signing key' }
  New-Item -ItemType Directory -Force $root | Out-Null
  $sealed=[Security.Cryptography.ProtectedData]::Protect($rsa.ExportPkcs8PrivateKey(),$null,'CurrentUser')
  [IO.File]::WriteAllBytes($secret,$sealed)
  [IO.File]::WriteAllText($public,$rsa.ExportSubjectPublicKeyInfoPem())
  return
 }
 $raw=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($secret),$null,'CurrentUser')
 $n=0
 $rsa.ImportPkcs8PrivateKey($raw,[ref]$n)
 if ($rsa.ExportSubjectPublicKeyInfoPem().Trim() -cne [IO.File]::ReadAllText($public).Trim()) { throw 'Unexpected signer' }
 $version=[IO.File]::ReadAllText((Join-Path $PSScriptRoot '../desktop-version.txt')).Trim()
 $exe=Get-Item -LiteralPath (Join-Path $Directory 'Velorai-Desktop-Setup-x64.exe')
 if (!$exe.VersionInfo.ProductVersion -or $exe.VersionInfo.ProductVersion -cne $version) {throw 'Installer version mismatch'}
 $hash=(Get-FileHash -LiteralPath $exe.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
 $message="velorai-win-x64-v1\n$version\n$($exe.Length)\n$hash".Replace('\n',[string][char]10)
 $sig=$rsa.SignData([Text.Encoding]::UTF8.GetBytes($message),[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pss)
 $json=[ordered]@{version=$version;bytes=$exe.Length;sha256=$hash;signature=[Convert]::ToBase64String($sig)}|ConvertTo-Json
 [IO.File]::WriteAllText((Join-Path $exe.DirectoryName 'velorai-win-x64.json'),$json)
 [IO.File]::WriteAllText((Join-Path $exe.DirectoryName 'SHA256SUMS.txt'),"$hash  $($exe.Name)")
} finally { $rsa.Dispose() }
