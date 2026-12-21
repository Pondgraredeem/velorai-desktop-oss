import {app} from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {pipeline} from 'node:stream/promises'
import {once} from 'node:events'

import bundled from './catalog.json' with {type:'json'}
import {isDeepStrictEqual} from 'node:util'
import {parseDocument,isSeq} from 'yaml'
const origin='https://velorai.lol',main='deepseek/deepseek-v4.1-flash-abliterated'
import {key,logout,atomic,installationId} from './account.mjs'
import {desktopProof,installWebDefaults,searchPath,fetchPath,webBody,guideWeb} from './web-tools.mjs'
// The service owns model metadata only. Never accept URLs, credentials, scripts
// or arbitrary provider options from the catalog.
function validateCatalog(data){
 if(!Array.isArray(data)||!data.length||data.length>256)throw Error('Invalid catalog')
 const seen=new Set()
 const models=[]
 for(const m of data){
  if(m?.available===false)continue
  const {id,display_name,context_length,modalities,reasoning_efforts}=m
  if(m.available!==true||m.owned_by!=='velorai'||m.object!=='model'||
     typeof id!=='string'||id.length>160||!/^[-a-zA-Z0-9._]+\/[-a-zA-Z0-9._]+$/.test(id)||seen.has(id)||
     typeof display_name!=='string'||!/^[-a-zA-Z0-9 .+_()/:·]{1,120}$/.test(display_name)||!display_name.trim()||
     !Number.isSafeInteger(context_length)||context_length<1024||context_length>16777216||
     !Array.isArray(modalities)||!modalities.includes('text')||modalities.some(v=>!['text','image'].includes(v))||
     (reasoning_efforts!=null&&(!Array.isArray(reasoning_efforts)||!reasoning_efforts.length||
       reasoning_efforts.some(v=>!['off','minimal','low','medium','high','xhigh','max'].includes(v)))))
   throw Error('Invalid model')
  seen.add(id)
  models.push({id,display_name:display_name+(m.is_new===true?' · NEW':''),context_length,modalities,
    ...(reasoning_efforts?{reasoning_efforts}:{})})
 }
 if(!models.length)throw Error('Empty catalog')
 return models
}
async function loadModels(home){
 const cache=path.join(home,'velorai-models-v1.json')
 try{
  const response=await fetch(origin+'/v1/models',{redirect:'error',credentials:'omit',
   signal:AbortSignal.timeout(3000),headers:{accept:'application/json'}})
  if(!response.ok||!response.body)throw Error('Catalog unavailable')
  let bytes=0
  const chunks=[]
  for await(const part of response.body){
   if((bytes+=part.length)>262144)throw Error('Oversized catalog')
   chunks.push(part)
  }
  const payload=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if(payload.object!=='list')throw Error('Expected model list')
  const models=validateCatalog(payload.data)
  try{
   const next=JSON.stringify(payload.data)
   if(!fs.existsSync(cache)||fs.readFileSync(cache,'utf8')!==next)atomic(cache,next)
  }catch{console.warn('Could not cache Velorai models')}
  return models
 }catch{
  try{return validateCatalog(JSON.parse(fs.readFileSync(cache,'utf8')))}
  catch{return bundled}
 }
}
// Only edit managed provider defaults. Preserve the desktop profile, other
// providers, comments, and the original !!js runtime binding byte for byte.
const retryPolicy={mode:'normal',retryableCodes:['EMPTY_RESPONSE','INVALID_TOOL_ARGUMENTS','RATE_LIMIT','SERVER','TRANSPORT']}
const retryPolicyLine=`retryPolicy: ${JSON.stringify(retryPolicy)}`
function updateModels(file,list){
 const source=fs.readFileSync(file,'utf8')
 if(!source.includes('# Velorai managed defaults.'))return
 function managedProvider(text){
  const doc=parseDocument(text)
  if(doc.errors.length||!isSeq(doc.contents))return
  const provider=doc.contents.items.findLast(i=>i?.get?.('id')==='llm-pi-ai')?.getIn(['config','providers','velorai'])
  if(provider?.get?.('apiKeyEnv')!=='VELORAI_SESSION'||provider.get('baseURL')!=='process.env.VELORAI_LOCAL_URL')return
  return provider
 }
 const provider=managedProvider(source)
 const modelKey=provider?.items.find(pair=>pair.key?.value==='models')?.key
 const node=provider?.get('models')
 if(!isSeq(node)||!modelKey?.range)return
 const [start,end]=node.range
 let next=isDeepStrictEqual(node.toJSON(),list)?source:source.slice(0,start)+JSON.stringify(list)+source.slice(end)
 const migratePolicy=!provider.has('retryPolicy')
 if(migratePolicy){
  const [keyStart]=modelKey.range
  const indent=source.slice(source.lastIndexOf('\n',keyStart-1)+1,keyStart)
  if(!/^ +$/.test(indent))throw Error('Invalid managed provider indentation')
  const newline=source.includes('\r\n')?'\r\n':'\n'
  next=next.slice(0,keyStart)+retryPolicyLine+newline+indent+next.slice(keyStart)
 }
 if(next===source)return
 const updated=managedProvider(next)
 if(!isDeepStrictEqual(updated?.get('models')?.toJSON(),list)||
    (migratePolicy&&!isDeepStrictEqual(updated?.get('retryPolicy')?.toJSON(),retryPolicy)))throw Error('Invalid managed provider patch')
 if(!fs.existsSync(file+'.before-catalog'))fs.writeFileSync(file+'.before-catalog',source,{flag:'wx',mode:0o600})
 atomic(file,next)
}
export async function setup(home,{mock,mockWeb}={}){
 fs.mkdirSync(home,{recursive:true})
 const models=mock?bundled:await loadModels(home)
 const token=randomBytes(32).toString('hex')
 const webToken=randomBytes(32).toString('hex')
 const enabled=!mock||Boolean(mockWeb)
 const server=http.createServer(async(req,res)=>{
  const fail=(status,message)=>res.headersSent?res.destroy():res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify({error:{message}}))
  const web=req.url===searchPath||req.url===fetchPath
  if(req.method!=='POST'||(!web&&req.url!=='/v1/chat/completions')||req.headers.origin||req.headers.authorization!=='Bearer '+(web?webToken:token))return fail(403,'Forbidden')
  if(web&&!enabled)return fail(503,'Velorai web tools are currently unavailable. Try restarting the app.')
  const ctrl=new AbortController()
  res.on('close',()=>ctrl.abort())
  try{
   const chunks=[];let size=0
   for await(const c of req){if((size+=c.length)>(web?12000:33554432))return fail(413,'Request too large');chunks.push(c)}
   const parsed=JSON.parse(Buffer.concat(chunks))
   const body=web?webBody(req.url,parsed):parsed
   if(!web&&!models.some(m=>m.id===body.model))return fail(400,'Unknown Velorai model')
   if(!web&&enabled)guideWeb(body)
   if(mock){if(web)return mockWeb(req.url,body,res);mock(body,res);app.emit('velorai-usage');return}
   const auth=await key().catch(()=>null)
   if(!auth)return fail(401,'Открой Velorai внизу слева и выбери «Войти в Velorai»')
   const raw=JSON.stringify(body)
   const proof=web?desktopProof(installationId(),auth,req.url,raw):{}
   const up=await fetch(origin+req.url,{method:'POST',redirect:'error',signal:ctrl.signal,headers:{authorization:'Bearer '+auth,'content-type':'application/json',...proof},body:raw})
   if(up.status===401&&!web)logout()
   res.writeHead(up.status,{'content-type':up.headers.get('content-type')||'application/json'})
   try{await pipeline(up.body,res)}finally{app.emit('velorai-usage')}
  }catch{fail(502,'Velorai connection failed')}
 })
 server.listen(0,'127.0.0.1');await once(server,'listening');server.unref()
 app.once('will-quit',()=>{server.close();server.closeAllConnections()})
 process.env.VELORAI_SESSION=token
 process.env.VELORAI_LOCAL_URL='http://127.0.0.1:'+server.address().port+'/v1'
 process.env.VELORAI_TOOLS_URL=process.env.VELORAI_LOCAL_URL+'/tools'
 process.env.VELORAI_WEB_SESSION=webToken
 const list=models.map(m=>({id:m.id,name:m.display_name,contextWindow:m.context_length,input:m.modalities,...(m.reasoning_efforts?{reasoningEfforts:Object.fromEntries(m.reasoning_efforts.map(x=>[x,x==='off'?null:x]))}:{})}))
 // New test profiles must never start in the user's real Documents workspace.
 const testDocs=path.join(home,'test-documents')
 if(mock)fs.mkdirSync(testDocs,{recursive:true})
 const patch=`# Velorai managed defaults. Personal overrides belong in profiles/desktop/cordis.patch.yml
- id: ui-theme
  config:
    preference: dark
- id: agent-default-model
  config:
    provider: velorai
    model: ${models.some(m=>m.id===main)?main:models[0].id}
- id: llm-pi-ai
  config:
    providers:
      velorai:
        displayName: Velorai
        api: openai-completions
        apiKeyEnv: VELORAI_SESSION
        baseURL: !!js "process.env.VELORAI_LOCAL_URL"
        ${retryPolicyLine}
        models: ${JSON.stringify(list)}
${mock?'- id: workspace-controller\n  config:\n    documentsDirectory: '+JSON.stringify(testDocs):''}
`
 const p=path.join(home,'cordis.patch.yml')
 if(!fs.existsSync(p))fs.writeFileSync(p,patch,{flag:'wx'})
 else try{updateModels(p,list)}catch{console.warn('Could not update managed Velorai models')}
 if(enabled)installWebDefaults(home,atomic)
}
