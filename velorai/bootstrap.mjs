import {app,Menu,BrowserWindow,ipcMain,shell} from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import {setup} from './velorai.mjs'
import {atomic,configureAccount,connect,logout,setLanguage,loadProfile} from './account.mjs'
import {profileCache} from './profile.mjs'
import {firstRun} from './first-run.mjs'
import {managedCatalog} from './preferences.mjs'
import {attachUpdates} from './updates.mjs'
const test=process.argv.includes('--velorai-local-test')
const root=test?path.resolve(import.meta.dirname,'../tmp/native-'+Number(process.env.VLR_TEST_ID)):path.join(app.getPath('appData'),'Velorai Harness Native')
const runtime=path.join(process.env.LOCALAPPDATA,'Programs','DeepSeek Harness','resources','runtime','primary-runtime')
fs.mkdirSync(root,{recursive:true})
app.setName('Velorai Desktop')
app.setPath('userData',root)
app.setPath('sessionData',root)
for(const k of Object.keys(process.env))if(k.startsWith('DSH_'))delete process.env[k]
Object.assign(process.env,{DSH_HOME:path.join(root,'home'),DSH_TELEMETRY_DISABLED:'1',DSH_DESKTOP_DSH_DIR:import.meta.dirname,DSH_DESKTOP_PRIMARY_RUNTIME_DIR:runtime,DSH_DESKTOP_PNPM_ENTRY:path.join(runtime,'dependencies/pnpm/bin/pnpm.mjs'),DSH_DESKTOP_OPEN_DEVTOOLS:'0'})
const fixture=test?await import('./mock.mjs'):{}
configureAccount('ru',fixture.auth)
globalThis.veloraiFirstRun=async()=>{
 await setup(process.env.DSH_HOME,fixture)
 return firstRun(root,process.env.DSH_HOME)
}
const trusted=wc=>wc.getURL().startsWith('dsh-app://app/')
const css=['brand.css','interface.css'].map(file=>fs.readFileSync(new URL(file,import.meta.url),'utf8')).join('\n')
const mac=process.platform==='darwin'&&app.isPackaged&&['arm64','x64'].includes(process.arch)
const win=process.platform==='win32'&&fs.existsSync(path.resolve(import.meta.dirname,'../Uninstall.exe'))
const updates=!test&&(mac||win)?attachUpdates(app,root,mac?'mac-'+process.arch:'win-x64'):null
const profile=profileCache(loadProfile)
let refreshTimer
async function refresh(){
 const value=await profile.read(true)
 if(value)for(const w of BrowserWindow.getAllWindows())if(trusted(w.webContents))w.webContents.send('velorai:profile',value)
}
app.on('velorai-usage',()=>{
 if(refreshTimer)return
 refreshTimer=setTimeout(()=>{refreshTimer=null;void refresh()},3000)
 refreshTimer.unref()
})
function menu(wc,en){
 const signed=fs.existsSync(path.join(root,'velorai-login.json'))
 Menu.buildFromTemplate([
  ...(updates?updates(en):[{label:'Velorai Desktop',enabled:false}]),
  {type:'separator'},
  {label:en?'Refresh balance':'Обновить баланс',enabled:signed,click:refresh},
  {label:en?'Open dashboard':'Открыть кабинет',enabled:!test,click:()=>void shell.openExternal('https://velorai.lol/')},
  {type:'separator'},
  signed?{label:en?'Sign out on this computer':'Выйти из Velorai на этом ПК',click:logout}:{label:en?'Sign in to Velorai':'Войти в Velorai',enabled:!test,click:login}
 ]).popup({window:BrowserWindow.fromWebContents(wc)})
}
const signedIn=()=>fs.existsSync(path.join(root,'velorai-login.json'))
function notify(){profile.clear();for(const w of BrowserWindow.getAllWindows())if(trusted(w.webContents))w.webContents.send('velorai:signed',signedIn());void refresh()}
async function login(){if(!test){await connect();notify()}}
const own=e=>e.senderFrame===e.sender.mainFrame&&trusted(e.sender)
ipcMain.handle('velorai:state',e=>own(e)&&signedIn())
ipcMain.handle('velorai:startup-language',e=>{
 if(!own(e))return 'en'
 try{return JSON.parse(fs.readFileSync(path.join(root,'onboarding.json'),'utf8')).lang==='ru'?'ru':'en'}
 catch{return 'en'}
})
ipcMain.handle('velorai:catalog',e=>own(e)?managedCatalog(process.env.DSH_HOME):[])
// Fixed executable paths only. The native form still requires explicit consent to run.
ipcMain.on('velorai:browser-mcp',e=>{
 const command=path.join(runtime,'dependencies','node','bin',process.platform==='win32'?'node.exe':'node')
 const cli=path.join(import.meta.dirname,'scripts','browser-mcp','node_modules','@playwright','mcp','cli.js')
 e.returnValue=own(e)&&fs.existsSync(command)&&fs.existsSync(cli)?{command,args:[cli,'--isolated']}:null
})
ipcMain.handle('velorai:profile',e=>own(e)?profile.read():null)
ipcMain.on('velorai:login',e=>{if(own(e))void login()})
app.on('velorai-account',notify)
ipcMain.on('velorai:language',(e,lang)=>{
 if(!own(e)||!['ru','en'].includes(lang))return
 setLanguage(lang)
 try{
  const file=path.join(root,'onboarding.json')
  const saved=JSON.parse(fs.readFileSync(file,'utf8'))
  if(saved.complete&&saved.lang!==lang)atomic(file,JSON.stringify({...saved,lang}))
 }catch{console.warn('Could not save the sign-in language')}
})
ipcMain.on('velorai:menu',(e,lang)=>{if(own(e))menu(e.sender,lang==='en')})
if(process.platform!=='darwin')app.on('browser-window-created',(_,w)=>w.setIcon(path.join(import.meta.dirname,'resources','icon-windows.png')))
app.on('web-contents-created',(_,wc)=>{
 wc.on('dom-ready',()=>{if(trusted(wc))void wc.insertCSS(css)})
 wc.on('page-title-updated',(event,title)=>{if(trusted(wc)){event.preventDefault();BrowserWindow.fromWebContents(wc)?.setTitle(title.replace(/(?:DeepSeek Harness|Velorai Desktop)$/i,'Velorai Desktop'))}})
})
import('./lib/main.js').catch(e=>{console.error(e);app.exit(1)})
