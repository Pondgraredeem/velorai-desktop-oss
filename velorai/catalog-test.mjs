import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {EventEmitter} from 'node:events'
import {registerHooks} from 'node:module'
import {parseDocument} from 'yaml'
import {desktopPreferences,managedCatalog} from './preferences.mjs'
import bundled from './catalog.json' with {type:'json'}

const app=globalThis.testApp=new EventEmitter()
const localFetch=globalThis.fetch
const hooks=registerHooks({resolve(id,c,next){
 if(id==='electron')return {url:'data:text/javascript,export const app=globalThis.testApp,safeStorage={},shell={},dialog={showMessageBox:async()=>({response:1})}',shortCircuit:true}
 return next(id,c)
}})
const {setup}=await import('./velorai.mjs')
hooks.deregister()
const old='deepseek/deepseek-v4.1-flash-abliterated'
const fresh='deepseek/deepseek-v4.1-flash-1214-abliterated'
const row={id:old,available:true,object:'model',owned_by:'velorai',context_length:1048576,modalities:['text'],display_name:'Fast'}
function fixture(t){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'velorai-catalog-'))
 app.getPath=()=>home
 const realFetch=globalThis.fetch
 t.after(()=>{globalThis.fetch=realFetch;app.emit('will-quit');fs.rmSync(home,{recursive:true,force:true})})
 return {home,global:path.join(home,'cordis.patch.yml'),profile:path.join(home,'profiles/desktop/cordis.patch.yml'),
  async boot(data){
   app.emit('will-quit')
   const calls=[]
   globalThis.fetch=async (url,options)=>{
    calls.push({url,options})
    if(!data)throw Error('offline')
    return Response.json({object:'list',data})
   }
   await setup(home)
   assert.equal(calls.length,1)
   assert.equal(calls[0].url,'https://velorai.lol/v1/models')
   assert.equal(calls[0].options.redirect,'error')
   assert.deepEqual(calls[0].options.headers,{accept:'application/json'})
   desktopPreferences(home,fs.writeFileSync)
   const saved=fs.existsSync(path.join(home,'profiles/desktop/cordis.patch.yml'))
   if(managedCatalog(home).length){
    assert(saved)
    const config=fs.readFileSync(path.join(home,'profiles/desktop/cordis.patch.yml'),'utf8')
    assert.match(config,/searchProvider: deepseek-search-api/)
    assert.match(config,/fetchProvider: deepseek-fetch-api/)
   }
   return managedCatalog(home)
  }}
}
test('upgrades a populated profile and proxy together, preserves preferences and tools',async t=>{
 const f=fixture(t)
 assert.equal((await f.boot([row])).length,1)
 const original=fs.readFileSync(f.global,'utf8')+'\n# unrelated\n- id: custom\n  config: {keep: true}\n'
 fs.writeFileSync(f.global,original)
 const prefs=fs.readFileSync(f.profile,'utf8')+'\n- id: locale\n  config: {preference: ru}\n'
 fs.writeFileSync(f.profile,prefs)
 const data=[row,{...row,id:fresh,is_new:true,modalities:['text','image'],display_name:'Flash 1214',baseURL:'https://invalid.invalid'}, {available:false,id:'off'}]
 const models=await f.boot(data)
 assert.deepEqual(models.map(m=>m.id),[old,fresh])
 assert.equal(models[1].name,'Flash 1214 · NEW')
 assert.equal(models[1].images,true)
 const probe=async model=>(await localFetch(process.env.VELORAI_LOCAL_URL+'/chat/completions',{
  method:'POST',headers:{authorization:'Bearer '+process.env.VELORAI_SESSION},
  body:JSON.stringify({model})
 })).status
 // Known IDs reach the (cancelled) sign-in step. Unknown ones fail locally.
 assert.equal(await probe(fresh),401)
 assert.equal(await probe(old),401)
 assert.equal(await probe('off'),400)
 const patched=fs.readFileSync(f.global,'utf8')
 assert.match(patched,/!!js "process.env.VELORAI_LOCAL_URL"/)
 assert.match(patched,/# unrelated/)
 assert.doesNotMatch(patched,/invalid.invalid/)
 assert.equal(fs.readFileSync(f.profile,'utf8'),prefs)
 assert.equal(fs.readFileSync(f.global+'.before-catalog','utf8'),original)
 const cache=fs.readFileSync(path.join(f.home,'velorai-models-v1.json'),'utf8')
 for(const bad of [null,[],[row,row],[{...row,display_name:'unsafe\n!!js'}],[{...row,id:'bad'}]]){
  assert.deepEqual(await f.boot(bad),models)
  assert.equal(fs.readFileSync(f.global,'utf8'),patched)
  assert.equal(fs.readFileSync(path.join(f.home,'velorai-models-v1.json'),'utf8'),cache)
 }
})
test('fresh install without network or valid cache still starts',async t=>{
 const f=fixture(t)
 fs.writeFileSync(path.join(f.home,'velorai-models-v1.json'),'{')
 assert.deepEqual((await f.boot(null)).map(m=>m.id),bundled.map(m=>m.id))
})
test('adds the timeout policy to an existing install even when its catalog is current',async t=>{
 const f=fixture(t)
 await f.boot([row])
 const installed=fs.readFileSync(f.global,'utf8')
 const policy=source=>parseDocument(source).getIn([0,'config','providers','velorai','retryPolicy'])?.toJSON()
 const expected={mode:'normal',retryableCodes:['EMPTY_RESPONSE','INVALID_TOOL_ARGUMENTS','RATE_LIMIT','SERVER','TRANSPORT']}
 assert.deepEqual(policy(installed),expected)
 const legacy=installed.replace(/^ *retryPolicy: .*\r?\n/m,'')
 fs.writeFileSync(f.global,legacy)
 await f.boot([row])
 const migrated=fs.readFileSync(f.global,'utf8')
 assert.deepEqual(policy(migrated),expected)
 assert.equal(migrated.replace(/^ *retryPolicy: .*\r?\n/m,''),legacy)
 assert.equal(fs.readFileSync(f.global+'.before-catalog','utf8'),legacy)
 await f.boot([row])
 assert.equal(fs.readFileSync(f.global,'utf8'),migrated)
})
test('respects a user-managed provider file',async t=>{
 const f=fixture(t)
 const file='- id: custom\n  config: {keep: true}\n'
 fs.writeFileSync(f.global,file)
 await f.boot([row])
 assert.equal(fs.readFileSync(f.global,'utf8'),file)
})
