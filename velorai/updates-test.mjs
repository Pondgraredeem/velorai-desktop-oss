import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign,constants,createHash} from 'node:crypto'
import {EventEmitter} from 'node:events'
import os from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
import {registerHooks,syncBuiltinESMExports} from 'node:module'
import childProcess from 'node:child_process'
import {pathToFileURL} from 'node:url'
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
const moduleURL=pathToFileURL(path.resolve(process.env.VELORAI_TEST_UPDATES||path.join(import.meta.dirname,'updates.mjs'))).href
const macRuns=[]
const hooks=registerHooks({load(url,c,next){
 const r=next(url,c)
 if(url===new URL('./mac-update.mjs',moduleURL).href){
  // The actual disk image and swap are exercised separately on macOS.
  globalThis.testMacRuns=macRuns
  return {...r,source:`
   export const macLocation=app=>app.installDir
   export const prepareMac=async(...args)=>{globalThis.testMacRuns.push(['prepare',...args]);return {stage:'verified'}}
   export const installMac=(...args)=>globalThis.testMacRuns.push(['install',...args])`}
 }
 if(url!==moduleURL)return r
 // Only replace the trust anchor with the disposable test key.
 return {...r,source:r.source.toString().replace("fs.readFileSync(new URL('./update-key.pem',import.meta.url))",JSON.stringify(publicKey.export({type:'spki',format:'pem'})))}
}})
const {checkSignature,newest,download,attachUpdates}=await import(moduleURL)
hooks.deregister()
const binary=Buffer.from('fixture')
const version='0.2.3-alpha.6'
const sha256=createHash('sha256').update(binary).digest('hex')
const signature=sign('sha256',Buffer.from(['velorai-win-x64-v1',version,binary.length,sha256].join('\n')),{key:privateKey,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32}).toString('base64')
const info={version,bytes:binary.length,sha256,signature}
const release={tag_name:'velorai-v'+version,prerelease:true,assets:['Velorai-Desktop-Setup-x64.exe','velorai-win-x64.json'].map(name=>({name,state:'uploaded'}))}
function sandbox(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'velorai-update-test-'))
 const requests=[],launches=[]
 const data={releases:[release],metadata:info,exe:binary}
 const realFetch=globalThis.fetch,realSpawn=childProcess.spawn
 childProcess.spawn=(...args)=>{launches.push(args);return Object.assign(new EventEmitter(),{unref(){}})}
 syncBuiltinESMExports()
 globalThis.fetch=async (url,options)=>{
  requests.push(url.href)
  assert.equal(options.credentials,'omit')
  if(url.hostname==='api.github.com')return Response.json(data.releases)
  if(url.href.endsWith('.json'))return Response.json(data.metadata)
  if(data.redirect&&url.hostname==='github.com')return Response.redirect(data.redirect)
  return new Response(data.exe)
 }
 t.after(()=>{
  globalThis.fetch=realFetch;childProcess.spawn=realSpawn;syncBuiltinESMExports()
  fs.rmSync(dir,{recursive:true,force:true})
 })
 return {dir,requests,launches,data}
}
test('signed metadata pins target, version, byte count and hash',()=>{
 checkSignature(info,version)
 for(const change of [{signature:''},{sha256:'0'.repeat(64)},{version:'9.0.0'},{bytes:99},{bytes:-1}])
  assert.throws(()=>checkSignature({...info,...change},version))
 assert.throws(()=>checkSignature(info,version,version))
 assert.throws(()=>checkSignature(info,version,'1.0.0'))
})
test('newest accepts prerelease, ignores drafts, stale and incomplete releases',async t=>{
 const {data}=sandbox(t)
 data.releases.push({...release,tag_name:'velorai-v0.2.4',draft:true},{...release,tag_name:'velorai-v0.2.5',assets:[]})
 assert.deepEqual((await newest()).info,info)
 assert.equal(await newest(version),null)
 data.metadata={...info,version:'0.3.0'}
 await assert.rejects(newest())
})
test('corrupt/truncated/oversized packages and untrusted redirects are rejected',async t=>{
 const {data,dir}=sandbox(t),r=await newest()
 for(const exe of ['invalid','a','oversized']){
  data.exe=exe
  await assert.rejects(download(dir,r,()=>{}))
  assert.deepEqual(fs.readdirSync(dir),[])
 }
 data.exe=binary;data.redirect='https://invalid.example/file'
 await assert.rejects(download(dir,r,()=>{}))
 data.redirect='https://release-assets.githubusercontent.com/file'
 const file=await download(dir,r,()=>{})
 assert.deepEqual(fs.readFileSync(file),binary)
})
test('deduplicates checks and starts exactly one update only after quit',async t=>{
 const {dir,launches,requests}=sandbox(t)
 const app=Object.assign(new EventEmitter(),{whenReady:()=>new Promise(()=>{})})
 const menu=attachUpdates(app,dir)
 await Promise.all([menu(true)[2].click(),menu(true)[2].click()])
 assert.equal(requests.length,3)
 assert.match(menu(true)[2].label,/installs on exit/)
 assert.equal(launches.length,0)
 app.emit('before-quit');app.emit('will-quit')
 assert.equal(launches.length,0)
 app.emit('quit',{},0);app.emit('quit',{},0)
 assert.equal(launches.length,1)
 assert.equal(launches[0][0],path.join(dir,'updates-v1',sha256+'.exe'))
 assert.deepEqual(launches[0][1],['/S','/AUTOUPDATE','/WAITPID='+process.pid])
})
for(const scenario of ['modified on disk','abnormal exit','opt out','offline']){
 test('never runs installer after '+scenario,async t=>{
  const {dir,launches}=sandbox(t)
  const app=Object.assign(new EventEmitter(),{whenReady:()=>new Promise(()=>{})})
  const menu=attachUpdates(app,dir)
  if(scenario==='offline')globalThis.fetch=async()=>{throw Error('offline')}
  await menu(false)[2].click()
  if(scenario==='modified on disk')fs.writeFileSync(path.join(dir,'updates-v1',sha256+'.exe'),'invalid')
  if(scenario==='opt out')menu(false)[1].click({checked:false})
  app.emit('quit',{},scenario==='abnormal exit'?1:0)
  assert.equal(launches.length,0)
 })
}
for(const arch of ['x64','arm64'])test('Mac '+arch+' only accepts its own signed metadata, DMG and channel',async t=>{
 const {data,dir}=sandbox(t)
 const target='mac-'+arch,tag_name='velorai-mac-v'+version
 const image='Velorai-Desktop-'+version+'-'+target+'.dmg'
 const macInfo={...info,signature:sign('sha256',Buffer.from(['velorai-'+target+'-v1',version,info.bytes,sha256].join('\n')),{key:privateKey,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32}).toString('base64')}
 data.releases.push({tag_name,assets:[image,'velorai-'+target+'.json'].map(name=>({name,state:'uploaded'}))})
 await assert.rejects(newest(undefined,publicKey,target))
 data.metadata=macInfo
 const mac=await newest(undefined,publicKey,target)
 assert(mac.url.endsWith('/'+tag_name+'/'+image))
 assert.throws(()=>checkSignature(macInfo,version,undefined,publicKey,'mac-'+(arch==='arm64'?'x64':'arm64')))
 assert.throws(()=>checkSignature(macInfo,version))
 assert.equal(await newest(version,publicKey,target),null)
 const file=await download(dir,mac,()=>{})
 assert.equal(path.extname(file),'.dmg')
 assert.deepEqual(fs.readFileSync(file),binary)
 const app=Object.assign(new EventEmitter(),{installDir:'/Applications/Velorai Desktop.app',whenReady:()=>new Promise(()=>{})})
 macRuns.length=0
 const menu=attachUpdates(app,dir,target)
 assert.equal(menu(true)[1].checked,true)
 await menu(true)[2].click()
 assert.equal(macRuns.length,1)
 assert.equal(macRuns[0][0],'prepare')
 assert.equal(macRuns[0].at(-1),arch)
 assert.match(menu(true)[2].label,/installs on exit/)
 app.emit('before-quit')
 assert.equal(macRuns.length,1)
 app.emit('quit',{},0)
 assert.deepEqual(macRuns[1].slice(0,3),['install',app.installDir,{stage:'verified'}])
})
test('running from a disk image cannot initiate replacement',t=>{
 const {dir,requests}=sandbox(t)
 const app=new EventEmitter()
 const menu=attachUpdates(app,dir,'mac-arm64')
 assert.match(menu(true)[1].label,/Applications/)
 assert.equal(requests.length,0)
})
