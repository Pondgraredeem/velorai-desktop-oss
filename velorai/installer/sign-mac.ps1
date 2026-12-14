#requires -Version 7.4
param([Parameter(Mandatory)][string]$Directory)
$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'VeloraiReleaseSigning'
$secret=Join-Path $root 'windows-beta-v1.dpapi'
$public=Join-Path $PSScriptRoot '../update-key.pem'
$rsa=[System.Security.Cryptography.RSA]::Create(3072)
try {

 $raw=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($secret),$null,'CurrentUser')
 $n=0
 $rsa.ImportPkcs8PrivateKey($raw,[ref]$n)
 if ($rsa.ExportSubjectPublicKeyInfoPem().Trim() -cne [IO.File]::ReadAllText($public).Trim()) { throw 'Unexpected signer' }
 $version=[IO.File]::ReadAllText((Join-Path $PSScriptRoot '../mac-version.txt')).Trim()
 if ($version -cnotmatch '^\d+\.\d+\.\d+-(alpha|beta|rc)\.\d+$') {throw 'Mac version mismatch'}
 foreach ($arch in @('arm64','x64')) {
  $name="Velorai-Desktop-$version-mac-$arch.dmg"
  $dmg=Get-Item -LiteralPath (Join-Path $Directory $name)
  $hash=(Get-FileHash -LiteralPath $dmg.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  if ((Get-Content -LiteralPath ($dmg.FullName+'.sha256') -Raw).Trim() -cne "$hash  $name") {throw 'Digest mismatch'}
  $message="velorai-mac-$arch-v1`n$version`n$($dmg.Length)`n$hash"
  $sig=$rsa.SignData([Text.Encoding]::UTF8.GetBytes($message),[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pss)
  $json=[ordered]@{version=$version;bytes=$dmg.Length;sha256=$hash;signature=[Convert]::ToBase64String($sig)}|ConvertTo-Json
  [IO.File]::WriteAllText((Join-Path $dmg.DirectoryName "velorai-mac-$arch.json"),$json)
 }
} finally {
 if ($raw) { [Array]::Clear($raw) }
 $rsa.Dispose()
}
