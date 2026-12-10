import {app,BrowserWindow,ipcMain} from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {desktopPreferences} from './preferences.mjs'
import {atomic,authorize,hasLogin,setLanguage} from './account.mjs'

const page=new URL('./welcome.html',import.meta.url)
const validLang=l=>l==='ru'||l==='en'
export async function firstRun(root,home){
 desktopPreferences(home,atomic)
 const file=path.join(root,'onboarding.json')
 let saved={}
 try{saved=JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e}
 let lang=validLang(saved?.lang)?saved.lang:app.getLocale().startsWith('ru')?'ru':'en'
 const ready=saved?.connection==='direct'&&validLang(saved.lang)
 setLanguage(lang)
 if(ready&&saved.complete&&await hasLogin())return true
 let step=ready?3:validLang(saved?.lang)?2:1,attempt,reopen,done=false
 const write=complete=>atomic(file,JSON.stringify({lang,connection:step===3?'direct':null,complete}))
 const win=new BrowserWindow({title:'Velorai Desktop',width:800,height:680,minWidth:510,minHeight:540,backgroundColor:'#151517',autoHideMenuBar:true,show:false,
  webPreferences:{preload:fileURLToPath(new URL('./welcome-preload.cjs',import.meta.url)),contextIsolation:true,sandbox:true,nodeIntegration:false}})
 win.setMenu(null)
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 const focus=()=>{if(win.isDestroyed())return;if(win.isMinimized())win.restore();win.show();win.focus()}
 app.on('second-instance',focus)
 win.once('ready-to-show',focus)
 let resolve
 const result=new Promise(r=>{resolve=r})
 function cancel(){attempt?.abort();attempt=null;reopen=null}
 win.once('closed',()=>{
  cancel();app.off('second-instance',focus);ipcMain.removeHandler('velorai:onboard')
  if(!done){resolve(false);app.quit()}
 })
 const state=async()=>({lang,step,signed:await hasLogin()})
 ipcMain.handle('velorai:onboard',async(e,action,value)=>{
  if(win.isDestroyed()||e.sender!==win.webContents||e.senderFrame!==e.sender.mainFrame||e.senderFrame.url!==page.href||done)throw Error('Unavailable')
  if(action==='state')return state()
  if(action==='back'){cancel();step=Math.max(1,step-1);return state()}
  if(action==='language'&&step===1&&validLang(value)){lang=value;setLanguage(lang);step=2;write(false);return state()}
  if(action==='connection'&&step===2&&value==='direct'){step=3;write(false);return state()}
  if(action==='reopen'&&reopen){await reopen();return {ok:true}}
  if(action!=='login'||step!==3||attempt)throw Error('Invalid selection')
  const ctrl=attempt=new AbortController()
  try{
   desktopPreferences(home,atomic,lang)
   if(!await hasLogin())await authorize({lang,signal:ctrl.signal,showCode:(code,open)=>{
    if(ctrl.signal.aborted)return
    reopen=open;win.webContents.send('velorai:code',code)
   }})
   ctrl.signal.throwIfAborted()
   write(true);done=true
   const closeWhenReady=(_,next)=>{
    if(next===win)return
    next.once('show',()=>{if(!win.isDestroyed())win.destroy();app.off('browser-window-created',closeWhenReady)})
   }
   app.on('browser-window-created',closeWhenReady)
   resolve(true)
   return {ok:true}
  }catch(error){
   return {error:['expired','denied','storage','settings','limit','devices'].includes(error.message)?error.message:'network'}
  }finally{if(attempt===ctrl)cancel()}
 })
 await win.loadURL(page.href)
 return result
}
