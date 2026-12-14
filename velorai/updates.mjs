import fs from 'node:fs'
import path from 'node:path'
import {createHash,verify,constants,randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {pipeline} from 'node:stream/promises'
import semver from 'semver'

const repo='Pondgraredeem/velorai-desktop-oss'
const feed='https://api.github.com/repos/'+repo+'/releases?per_page=30'
import {prepareMac,installMac,macLocation} from './mac-update.mjs'
function channel(target){
 if(!['win-x64','mac-arm64','mac-x64'].includes(target))throw Error('Unsupported target')
 const mac=target!=='win-x64'
 return {mac,prefix:mac?'velorai-mac-v':'velorai-v',manifest:'velorai-'+target+'.json',
  installer:v=>mac?'Velorai-Desktop-'+v+'-'+target+'.dmg':'Velorai-Desktop-Setup-x64.exe'}
}
const pinned=fs.readFileSync(new URL('./update-key.pem',import.meta.url))
const current=fs.readFileSync(new URL('./desktop-version.txt',import.meta.url),'utf8').trim()
const origins=new Set(['https://api.github.com','https://github.com','https://release-assets.githubusercontent.com','https://objects.githubusercontent.com'])
const versionOK=v=>typeof v==='string'&&v.length<64&&/^[0-9]+\.[0-9]+\.[0-9]+(?:-(?:alpha|beta|rc)\.[0-9]+)?$/.test(v)&&semver.valid(v)===v
export function checkSignature(m,version,from=current,key=pinned,target='win-x64'){
 channel(target)
 if(!versionOK(version)||!semver.gt(version,from)||m.version!==version||
   !Number.isSafeInteger(m.bytes)||m.bytes<=0||m.bytes>2147483647||
   typeof m.sha256!=='string'||!/^[a-f0-9]{64}$/.test(m.sha256)||typeof m.signature!=='string')throw Error('Invalid release')
 const message=Buffer.from(['velorai-'+target+'-v1',version,m.bytes,m.sha256].join('\n'))
 if(!verify('sha256',message,{key,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32},Buffer.from(m.signature,'base64')))throw Error('Invalid signature')
}
async function request(url,signal){
 for(let redirects=0;redirects<5;redirects++){
  const u=new URL(url)
  if(!origins.has(u.origin)||u.username||u.password)throw Error('Unexpected update origin')
  const r=await fetch(u,{redirect:'manual',signal,credentials:'omit',headers:{'user-agent':'Velorai-Desktop/'+current}})
  if(r.status===200&&r.body)return r
  await r.body?.cancel()
  if(![301,302,303,307,308].includes(r.status)||!r.headers.get('location'))throw Error('Release unavailable')
  url=new URL(r.headers.get('location'),u)
 }
 throw Error('Too many redirects')
}
async function json(url,max){
 const res=await request(url,AbortSignal.timeout(20000))
 let bytes=0
 const chunks=[]
 for await(const part of res.body){
  if((bytes+=part.length)>max)throw Error('Oversized metadata')
  chunks.push(part)
 }
 return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
export async function newest(from=current,key=pinned,target='win-x64'){
 const {prefix,manifest,installer}=channel(target)
 const releases=await json(feed,2097152)
 if(!Array.isArray(releases))throw Error('Missing releases')
 const versions=releases.filter(r=>!r.draft&&r.tag_name?.startsWith(prefix)&&
   [installer(r.tag_name.slice(prefix.length)),manifest].every(name=>r.assets?.some(a=>a.name===name&&a.state==='uploaded')))
   .map(r=>r.tag_name.slice(prefix.length)).filter(v=>versionOK(v)&&semver.gt(v,from)).sort(semver.rcompare)
 if(!versions.length)return null
 const version=versions[0]
 const base='https://github.com/'+repo+'/releases/download/'+prefix+version+'/'
 const info=await json(base+manifest,8192)
 checkSignature(info,version,from,key,target)
 return {info,url:base+installer(version),target}
}
function valid(file,m){
 try{
  const stat=fs.lstatSync(file)
  if(!stat.isFile()||stat.size!==m.bytes)return false
  const hash=createHash('sha256'),buf=Buffer.allocUnsafe(1048576),fd=fs.openSync(file,'r')
  try{for(let n;(n=fs.readSync(fd,buf,0,buf.length,null))>0;)hash.update(buf.subarray(0,n))}
  finally{fs.closeSync(fd)}
  return hash.digest('hex')===m.sha256
 }catch{return false}
}
export async function download(dir,{info,url,target='win-x64'},progress){
 fs.mkdirSync(dir,{recursive:true})
 const file=path.join(dir,info.sha256+(channel(target).mac?'.dmg':'.exe'))
 if(valid(file,info))return file
 const tmp=file+'.'+randomUUID()+'.part'
 const r=await request(url,AbortSignal.timeout(1800000))
 const total=r.headers.get('content-length')
 if(total!==null&&Number(total)!==info.bytes){await r.body.cancel();throw Error('Incorrect size')}
 const hash=createHash('sha256')
 let bytes=0
 const output=fs.createWriteStream(tmp,{flags:'wx',mode:0o600})
 // Windows needs the handle closed even if the pipeline rejects before opening the file.
 const closed=new Promise(resolve=>output.once('close',resolve))
 try{
  await pipeline(r.body,async function*(source){
   for await(const chunk of source){
    bytes+=chunk.length
    if(bytes>info.bytes)throw Error('Oversized installer')
    progress(Math.floor(100*bytes/info.bytes))
    hash.update(chunk)
    yield chunk
   }
  },output)
  await closed
  if(bytes!==info.bytes||hash.digest('hex')!==info.sha256)throw Error('Installer verification failed')
  fs.renameSync(tmp,file)
  return file
 }finally{
  output.destroy()
  await closed
  fs.rmSync(tmp,{force:true})
 }
}
export function attachUpdates(app,root,target='win-x64'){
 const {mac}=channel(target)
 const dir=path.join(root,mac?'updates-v1-'+target:'updates-v1'),disabled=path.join(dir,'disabled')
 const attempt=path.join(dir,'attempt')
 const bundle=mac?macLocation(app):null
 if(mac&&!bundle)return en=>[
  {label:'Velorai Desktop · '+current,enabled:false},
  {label:en?'Move the app to a writable Applications folder for updates':'Для обновлений перенеси приложение в доступную для записи папку «Программы»',enabled:false}
 ]
 let state='idle',progress=0,ready,pending,automatic=!fs.existsSync(disabled)
 let retry=false
 try{
  retry=fs.readFileSync(attempt,'utf8')===current
  fs.unlinkSync(attempt)
 }catch{}
 const check=()=>{
  if(pending)return pending
  state='checking'
  pending=(async()=>{
   try{
    const release=await newest(current,pinned,target)
   if(!release){state='current';ready=null;retry=false;return}
    const {info}=release
    ready=null;state='loading';progress=0
    const file=await download(dir,release,n=>{progress=n})
    if(mac){
     state='preparing'
     const stage=await prepareMac(dir,file,bundle,info.version,target.slice(4))
     ready={stage,info}
    }else ready={file,info}
    state='ready'
   }catch{state=ready?'ready':'error'}
   finally{pending=null}
  })()
  return pending
 }
 const poll=()=>{if(automatic)void check()}
 app.whenReady().then(()=>{
  try{
   for(const name of fs.readdirSync(dir)){
    if(!/^[a-f0-9]{64}\.(?:exe|dmg)(?:\.[a-f0-9-]{36}\.part)?$/.test(name))continue
    const f=path.join(dir,name)
    if(Date.now()-fs.lstatSync(f).mtimeMs>7*86400000)fs.unlinkSync(f)
   }
  }catch{}
  setTimeout(poll,8000).unref()
  setInterval(poll,4*3600000).unref()
 })
 // Only after Electron has accepted a normal quit. Never force a restart.
 app.once('quit',(_e,code)=>{
  if(code!==0||!automatic||!ready)return
  try{
   const {file,info}=ready
   checkSignature(info,info.version,current,pinned,target)
   if(mac){
    fs.writeFileSync(attempt,current)
    installMac(bundle,ready.stage,current)
    return
   }
   if(!valid(file,info))return
   fs.writeFileSync(attempt,current)
   const child=spawn(file,['/S','/AUTOUPDATE','/WAITPID='+process.pid],{
     detached:true,windowsHide:true,stdio:'ignore',cwd:dir})
   child.on('error',()=>{});child.unref()
  }catch{}
 })
 return en=>{
  const label=(ru,eng)=>en?eng:ru
  const status={
   idle:label('Проверить обновления','Check for updates'),
   checking:label('Проверяю обновления…','Checking for updates…'),
   loading:label('Загрузка обновления','Downloading update')+' · '+progress+'%',
   preparing:label('Проверяю приложение…','Verifying app…'),
   ready:(ready?.info.version||'')+(retry?label(' · повтор установки при выходе',' · retry on exit'):label(' · установка при выходе',' · installs on exit')),
   current:label('Установлена последняя версия','Up to date'),
   error:label('Ошибка обновления · повторить','Update failed · retry')
  }
  return [
   {label:'Velorai Desktop · '+current,enabled:false},
   {label:label('Автообновление при выходе','Auto-update on exit'),type:'checkbox',checked:automatic,click:item=>{
    try{
     fs.mkdirSync(dir,{recursive:true})
     if(item.checked)fs.rmSync(disabled,{force:true})
     else fs.writeFileSync(disabled,'1')
     automatic=item.checked
     if(automatic)poll()
    }catch{state='error'}
   }},
   {label:automatic?status[state]:label('Автообновление выключено','Auto-update off'),enabled:automatic&&!pending&&state!=='ready',click:check}]
 }
}
