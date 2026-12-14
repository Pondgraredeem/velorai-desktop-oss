Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!include "version.nsh"
Var Stage
Var Prior
Var Parent
Var Target

Var LockHandle
!include "nsDialogs.nsh"
Var WebChoice
Var WebAllowed
Name "Velorai Desktop Beta"
OutFile "Velorai-Desktop-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Velorai Desktop Beta"
RequestExecutionLevel user
SetCompressor zlib

SetDatablockOptimize off
CRCCheck force
ShowInstDetails nevershow
ShowUninstDetails nevershow
VIProductVersion "${NUMERIC}"
VIAddVersionKey "ProductName" "Velorai Desktop"
VIAddVersionKey "FileDescription" "Velorai Desktop Beta Setup"
VIAddVersionKey "FileVersion" "${NUMERIC}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Velorai and contributors"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\VeloraiDesktopBeta"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Velorai Desktop.exe"
!insertmacro MUI_PAGE_WELCOME
Page custom PrivacyPage PrivacyLeave
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Russian"
LangString PrivacyTitle ${LANG_ENGLISH} "Your data and web tools"
LangString PrivacyTitle ${LANG_RUSSIAN} "Данные и веб-инструменты"
LangString Notice ${LANG_ENGLISH} "Setup adds shortcuts and an uninstaller for your Windows account. Close Velorai before upgrading.$\r$\n$\r$\nSigning in connects to Velorai. Model requests may include project files and tool results and can incur charges. Optional web tools can send search queries and URLs through Velorai to DeepSeek. Other plugins and commands have their own network access. Automatic updates from GitHub install on exit. You can turn them off in the account menu."
LangString Notice ${LANG_RUSSIAN} "Установщик добавит ярлыки и удаление программы для вашей учётной записи Windows. Перед обновлением закройте Velorai.$\r$\n$\r$\nПри входе приложение подключится к Velorai. Платные запросы к моделям могут содержать файлы проекта и результаты команд. Веб-инструменты могут передавать поисковые запросы и ссылки через Velorai в DeepSeek. Плагины и команды могут выходить в сеть отдельно. Обновления с GitHub устанавливаются при выходе. Их можно отключить в меню аккаунта."
LangString WebLabel ${LANG_ENGLISH} "Allow built-in web search and page fetching"
LangString WebLabel ${LANG_RUSSIAN} "Разрешить встроенный поиск и чтение страниц в интернете"
Function OpenPrivacy
  Pop $0
  ExecShell "open" "https://velorai.lol/privacy"
FunctionEnd
Function PrivacyPage
  !insertmacro MUI_HEADER_TEXT "$(PrivacyTitle)" "Velorai Desktop"
  nsDialogs::Create 1018
  Pop $0
  StrCmp $0 error 0 +2
  Abort
  ${NSD_CreateLabel} 0 0 100% 85u "$(Notice)"
  Pop $0
  ${NSD_CreateLink} 0 90u 100% 14u "https://velorai.lol/privacy"
  Pop $0
  ${NSD_OnClick} $0 OpenPrivacy
  ${NSD_CreateCheckbox} 0 112u 100% 24u "$(WebLabel)"
  Pop $WebChoice
  ${NSD_SetState} $WebChoice $WebAllowed
  nsDialogs::Show
FunctionEnd
Function PrivacyLeave
  ${NSD_GetState} $WebChoice $WebAllowed
FunctionEnd
Function .onInit
  !ifndef TEST_INSTALL
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Velorai Desktop Beta"
  !endif

  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/AUTOUPDATE" $1
  IfErrors manual

  IfFileExists "$INSTDIR\Velorai Desktop.exe" 0 reject
  ClearErrors
  ${GetOptions} $0 "/WAITPID=" $1
  IfErrors reject
  IntCmp $1 0 reject reject +1
  System::Call 'kernel32::OpenProcess(i 0x100000, i 0, i r1) p.r2'
  StrCmp $2 0 manual
  System::Call 'kernel32::WaitForSingleObject(p r2, i 60000) i.r3'
  System::Call 'kernel32::CloseHandle(p r2)'
  IntCmp $3 0 manual reject reject
reject:
  SetErrorLevel 12
  Abort
manual:
  StrCpy $WebAllowed 0
  IfFileExists "$INSTDIR\web-enabled" 0 +2
  StrCpy $WebAllowed 1
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Windows x64 is required."
    Abort
  ${EndIf}
  System::Call 'kernel32::GetUserDefaultUILanguage() i.r0'
  IntOp $0 $0 & 1023
  StrCmp $0 25 0 +2
  StrCpy $LANGUAGE 1049
FunctionEnd
Function CleanKnown
  !include "remove.nsh"
  Delete "$INSTDIR\web-enabled"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
FunctionEnd
Function CheckClosed
  IfFileExists "$INSTDIR\engine\electron.exe" 0 done
  StrCpy $0 "$INSTDIR\engine\electron.exe"
  System::Call 'kernel32::CreateFileW(w r0, i 0x40000000, i 0, p 0, i 3, i 128, p 0) p.r1'
  StrCmp $1 -1 busy
  System::Call 'kernel32::CloseHandle(p r1)'
done:
  Return
busy:
  MessageBox MB_ICONSTOP "Close Velorai Desktop before updating." /SD IDOK
  SetErrorLevel 13
  Abort
FunctionEnd
Function .onInstFailed
  StrCmp $Stage "" done
  StrCpy $INSTDIR $Stage
  Call CleanKnown
done:
FunctionEnd
Section
  SetShellVarContext current
  StrCpy $Target "$INSTDIR"
  ${GetParent} "$Target" $Parent
  CreateDirectory "$Parent"
  !ifdef TEST_INSTALL
    System::Call 'kernel32::CreateMutexW(p 0,i 0,w "Local\VeloraiInstallerTest") p.r0 ?e'
  !else
    System::Call 'kernel32::CreateMutexW(p 0,i 0,w "Local\VeloraiDesktopInstaller") p.r0 ?e'
  !endif
  Pop $1
  StrCpy $LockHandle $0
  StrCmp $LockHandle 0 failed
  StrCmp $1 183 failed
  Call CheckClosed
  ClearErrors
  GetTempFileName $Stage "$Parent"
  IfErrors failed
  Delete "$Stage"
  CreateDirectory "$Stage"
  IfErrors failed
  SetOutPath "$Stage"
  SetOverwrite on
  ClearErrors
  File /r "payload\*"
  IfErrors failed
  IfFileExists "$Stage\app\bootstrap.mjs" 0 failed
  IfFileExists "$Stage\app\updates.mjs" 0 failed
  IfFileExists "$Stage\engine\electron.exe" 0 failed
  IfFileExists "$Stage\Velorai Desktop.exe" 0 failed
  IfFileExists "$Stage\runtime\runtime.json" 0 failed
  ${If} $WebAllowed == 1
    FileOpen $0 "$Stage\web-enabled" w
    FileClose $0
    IfErrors failed
  ${EndIf}
  WriteUninstaller "$Stage\Uninstall.exe"
  IfErrors failed
  SetOutPath "$Parent"
  Call CheckClosed
  IfFileExists "$Target\*.*" 0 commit
  IfFileExists "$Target\Velorai Desktop.exe" 0 empty
  IfFileExists "$Target\app\bootstrap.mjs" 0 failed
  ClearErrors
  GetTempFileName $Prior "$Parent"
  IfErrors failed
  Delete "$Prior"
  Rename "$Target" "$Prior"
  IfErrors failed
  Goto commit
empty:
  ClearErrors
  RMDir "$Target"
  IfErrors failed
commit:
  ClearErrors
  !ifdef TEST_ROLLBACK
    SetErrors
  !else
    Rename "$Stage" "$Target"
  !endif
  IfErrors 0 installed
  StrCmp $Prior "" failed
  Rename "$Prior" "$Target"
failed:
  SetErrorLevel 14
  Abort
installed:
  StrCpy $Stage ""
  StrCmp $Prior "" shortcuts
  StrCpy $INSTDIR "$Prior"
  Call CleanKnown
  StrCpy $INSTDIR "$Target"
shortcuts:
  SetOutPath "$INSTDIR"
  !ifndef TEST_INSTALL
  CreateShortcut "$DESKTOP\Velorai Desktop Beta.lnk" "$INSTDIR\Velorai Desktop.exe"
  CreateShortcut "$SMPROGRAMS\Velorai Desktop Beta.lnk" "$INSTDIR\Velorai Desktop.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Velorai Desktop Beta"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Velorai Desktop.exe"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Velorai"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  !endif
  SetErrorLevel 0
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  !include "remove.nsh"
  !ifndef TEST_INSTALL
  Delete "$DESKTOP\Velorai Desktop Beta.lnk"
  Delete "$SMPROGRAMS\Velorai Desktop Beta.lnk"
  DeleteRegKey HKCU "${KEY}"
  !endif
  Delete "$INSTDIR\web-enabled"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
