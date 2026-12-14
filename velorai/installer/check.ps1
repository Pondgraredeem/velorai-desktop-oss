param([Parameter(Mandatory)][string]$Build)
$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:VLR_RUNNER -ne 'github-hosted') {
    throw 'This installation test is for disposable GitHub-hosted Windows runners only.'
}
$dest=Join-Path $env:LOCALAPPDATA 'Programs\Velorai Desktop Beta'
if (Test-Path -LiteralPath $dest) { throw 'Existing installation' }
$exe=Join-Path $Build 'Velorai-Desktop-Setup-x64.exe'
$p=Start-Process -FilePath $exe -ArgumentList '/S' -Wait -PassThru -WindowStyle Hidden
if ($p.ExitCode -ne 0) { throw 'Installation failed' }
if (Test-Path "$dest\web-enabled") { throw 'Unexpected web access on a fresh silent install' }
Set-Content -LiteralPath "$dest\web-enabled" -Value ''
Set-Content -LiteralPath "$dest\app\updates.mjs" -Value 'old fixture'
$lock=[IO.File]::OpenRead("$dest\engine\electron.exe")
try {
    $locked=Start-Process -FilePath $exe -ArgumentList "/S /AUTOUPDATE /WAITPID=$($p.Id)" -Wait -PassThru -WindowStyle Hidden
    if ($locked.ExitCode -ne 13) { throw 'A locked installation must stay intact' }
} finally { $lock.Dispose() }
$upgrade=Start-Process -FilePath $exe -ArgumentList "/S /AUTOUPDATE /WAITPID=$($locked.Id)" -Wait -PassThru -WindowStyle Hidden
if ($upgrade.ExitCode -ne 0 -or !(Test-Path "$dest\web-enabled")) {throw 'Upgrade or web preference check failed'}
if ((Get-FileHash "$dest\app\updates.mjs").Hash -ne (Get-FileHash "$Build\payload\app\updates.mjs").Hash) {throw 'Update was not applied'}
Push-Location $dest
try {
    & './runtime/dependencies/node/bin/node.exe' --input-type=module -e "import * as t from './app/lib/tree.js'; import path from 'node:path'; const p=path.resolve('app'); await t.verifyDesktopRuntime(p,t.readDesktopRuntime(p).release.version)"
    if ($LASTEXITCODE) { throw 'Installed file inventory mismatch' }
    $launch=Start-Process -FilePath "$dest\Velorai Desktop.exe" -PassThru -WindowStyle Hidden
    if (!$launch.WaitForExit(30000) -or $launch.ExitCode) { throw 'Launcher failed' }
    $until=(Get-Date).AddSeconds(50)
    do {
        Start-Sleep -Seconds 1
        $win=Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$dest\engine\electron.exe" -and $_.MainWindowTitle -like '*Velorai*' }
    } until ($win -or (Get-Date) -gt $until)
    if (!$win) { throw 'First-run window did not appear' }
    $null=$win.CloseMainWindow()
    if (!$win.WaitForExit(15000)) { throw 'App did not close' }
    Set-Content keep.txt 'Unrelated file'
} finally { Pop-Location }
$p=Start-Process -FilePath "$dest\Uninstall.exe" -ArgumentList '/S' -Wait -PassThru -WindowStyle Hidden
if ($p.ExitCode -or (Test-Path "$dest\Velorai Desktop.exe") -or !(Test-Path "$dest\keep.txt")) { throw 'Uninstall check failed' }
