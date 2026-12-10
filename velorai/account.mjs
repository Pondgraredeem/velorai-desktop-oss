import {app,safeStorage,shell,dialog} from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
const origin='https://velorai.lol'
const file=()=>path.join(app.getPath('userData'),'velorai-login.json')
let pending,epoch=0,language='ru',adapter
export function configureAccount(lang,testAdapter){language=lang;adapter=testAdapter}
export function setLanguage(lang){language=lang==='en'?'en':'ru'}
export function atomic(file,data){
 const temp=file+'.'+randomUUID()+'.tmp'
 fs.writeFileSync(temp,data,{mode:0o600,flag:'wx'})
 fs.renameSync(temp,file)
}
function account(){
 try{return JSON.parse(fs.readFileSync(file(),'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
 const deviceFile=path.join(app.getPath('userData'),'installation-id')
 if(!fs.existsSync(deviceFile))atomic(deviceFile,randomUUID())
 return {device:fs.readFileSync(deviceFile,'utf8').trim()}
}
async function saved(){
 const a=account()
 if(!a.secret)return null
 const key=(await safeStorage.decryptStringAsync(Buffer.from(a.secret,'base64'))).result
 return /^vlr_[a-f0-9]{64}$/i.test(key)?key:null
}
export async function hasLogin(){try{return account().webVersion===1&&!!await saved()}catch{return false}}
export function installationId(){return account().device}
export async function loadProfile(){
 const token=await saved()
 if(!token)return null
 if(adapter)return adapter.profile()
 const response=await fetch(origin+'/api/ide-auth/profile',{method:'POST',redirect:'error',
  headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(12000)})
 if(response.status===401){
  if(await saved()===token)logout()
  return null
 }
 if(!response.ok)throw Error('Profile unavailable')
 return response.json()
}
async function api(endpoint,data,signal){
 if(adapter)return adapter.api(endpoint,data,signal)
 const r=await fetch(origin+endpoint.replace('/api/ide-auth/','/api/desktop/auth/'),{redirect:'error',method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])})
 if(!r.ok){
  if(r.status===410)throw Error('expired')
  if(r.status===429)throw Error('limit')
  if(r.status===400&&(await r.text()).includes('Revoke an unused Desktop device'))throw Error('devices')
  throw Error('network')
 }
 return r.json()
}
export async function authorize({lang=language,signal=new AbortController().signal,showCode=()=>{}}={}){
 const generation=epoch,a=account()
 if(!await safeStorage.isAsyncEncryptionAvailable())throw Error('storage')
 const verifier=randomBytes(32).toString('base64url')
 const d=await api('/api/ide-auth/start',{device_name:'Velorai Desktop · '+process.platform,device_id:a.device,code_challenge:createHash('sha256').update(verifier).digest('base64url')},signal)
 signal.throwIfAborted()
 if(!d.user_code||!d.device_code)throw Error('network')
 const url=origin+'/ide/authorize?client=desktop&lang='+lang+'&code='+encodeURIComponent(d.user_code)
 const open=()=>adapter?adapter.open(url):shell.openExternal(url)
 showCode(d.user_code,open)
 await open()
 const end=Date.now()+Math.min(300,d.expires_in||300)*1000
 while(Date.now()<end&&generation===epoch){
  await sleep(adapter?120:Math.max(3,d.interval||3)*1000,undefined,{signal})
  const t=await api('/api/ide-auth/token',{device_code:d.device_code,code_verifier:verifier},signal)
  if(t.status==='pending')continue
  if(t.status!=='authorized'||!/^vlr_[a-f0-9]{64}$/i.test(t.api_key))throw Error(t.status==='denied'?'denied':'expired')
  a.webVersion=1
  a.secret=(await safeStorage.encryptStringAsync(t.api_key)).toString('base64')
  signal.throwIfAborted()
  if(generation!==epoch)throw Error('cancel')
  atomic(file(),JSON.stringify(a))
  return t.api_key
 }
 throw Error('expired')
}
export function logout(){
 epoch++
 const {device}=account()
 if(device)atomic(path.join(app.getPath('userData'),'installation-id'),device)
 fs.rmSync(file(),{force:true});app.emit('velorai-account')
}
export function key(){
 return pending??=(async()=>{
  const old=await saved().catch(()=>null)
  if(old)return old
  const en=language==='en'
  const choice=await dialog.showMessageBox({type:'question',title:'Velorai',message:en?'Sign in to Velorai in your browser?':'Войти в Velorai через браузер?',buttons:en?['Sign in','Cancel']:['Войти','Отмена'],cancelId:1,defaultId:0})
  if(choice.response!==0)throw Error('cancel')
  return authorize({showCode:code=>void dialog.showMessageBox({title:'Velorai',message:code,detail:en?'Check this code in your browser before approving.':'Перед подтверждением сравни этот код с кодом в браузере.'})})
 })().finally(()=>{pending=undefined})
}
export async function connect(){try{await key()}catch{await dialog.showMessageBox({message:language==='en'?'Sign-in was not completed':'Вход не завершён'})}}
