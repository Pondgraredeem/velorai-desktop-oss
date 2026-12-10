Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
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
VIProductVersion "0.2.3.4"
VIAddVersionKey "ProductName" "Velorai Desktop"
VIAddVersionKey "FileDescription" "Velorai Desktop Beta Setup"
VIAddVersionKey "FileVersion" "0.2.3.4"
VIAddVersionKey "ProductVersion" "0.2.3.4"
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
LangString Notice ${LANG_ENGLISH} "Setup adds shortcuts and an uninstaller for your Windows account. Close Velorai before upgrading.$\r$\n$\r$\nSigning in connects to Velorai. Model requests may include project files and tool results and can incur charges. Optional web tools can send search queries and URLs through Velorai to DeepSeek. Other plugins and commands have their own network access. Uninstalling keeps your profile."
LangString Notice ${LANG_RUSSIAN} "Установщик добавит ярлыки и удаление программы для вашей учётной записи Windows. Перед обновлением закройте Velorai.$\r$\n$\r$\nПри входе приложение подключится к Velorai. Платные запросы к моделям могут содержать файлы проекта и результаты команд. Веб-инструменты могут передавать поисковые запросы и ссылки через Velorai в DeepSeek. Плагины и команды могут выходить в сеть отдельно. При удалении профиль сохранится."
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
Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "payload\*"
  Delete "$INSTDIR\web-enabled"
  ${If} $WebAllowed == 1
    FileOpen $0 "$INSTDIR\web-enabled" w
    FileClose $0
  ${EndIf}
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
  Delete "$INSTDIR\web-enabled"
  DeleteRegKey HKCU "${KEY}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
