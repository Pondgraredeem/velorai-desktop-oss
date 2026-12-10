Unicode true
!include "MUI2.nsh"
!system 'payload\runtime\dependencies\node\bin\node.exe -e "const p=process.cwd()+\"/payload/app\";import(\"./payload/app/lib/tree.js\").then(m=>{const r=m.readDesktopRuntime(p);return m.writeDesktopRuntimeAsync(p,r.release,r.sharedPackages.map(x=>x.name))})"' = 0
!include "x64.nsh"
Name "Velorai Desktop Beta"
OutFile "Velorai-Desktop-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Velorai Desktop Beta"
RequestExecutionLevel user
SetCompressor zlib

SetDatablockOptimize off
CRCCheck force
ShowInstDetails nevershow
ShowUninstDetails nevershow
VIProductVersion "0.2.3.4"
VIAddVersionKey "ProductName" "Velorai Desktop Beta"
VIAddVersionKey "FileDescription" "Velorai Desktop Beta Setup"
VIAddVersionKey "FileVersion" "0.2.3-alpha.4"
VIAddVersionKey "LegalCopyright" "Velorai and contributors"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\VeloraiDesktopBeta"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Velorai Desktop.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Russian"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Windows x64 is required."
    Abort
  ${EndIf}
  System::Call 'kernel32::GetUserDefaultUILanguage() i.r0'
  IntOp $0 $0 & 1023
  StrCmp $0 25 0 +2
  StrCpy $LANGUAGE 1049
FunctionEnd
Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "payload\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\Velorai Desktop Beta.lnk" "$INSTDIR\Velorai Desktop.exe"
  CreateShortcut "$SMPROGRAMS\Velorai Desktop Beta.lnk" "$INSTDIR\Velorai Desktop.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Velorai Desktop Beta"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Velorai Desktop.exe"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "0.2.3-alpha.4"
  WriteRegStr HKCU "${KEY}" "Publisher" "Velorai"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  !include "remove.nsh"
  Delete "$DESKTOP\Velorai Desktop Beta.lnk"
  Delete "$SMPROGRAMS\Velorai Desktop Beta.lnk"
  DeleteRegKey HKCU "${KEY}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
