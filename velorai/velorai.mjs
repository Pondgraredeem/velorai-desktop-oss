import {app} from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {pipeline} from 'node:stream/promises'
import {once} from 'node:events'

import models from './catalog.json' with {type:'json'}
const origin='https://velorai.lol',main='deepseek/deepseek-v4.1-flash-abliterated'
import {key,logout,atomic,installationId} from './account.mjs'
import {desktopProof,installWebDefaults,searchPath,fetchPath,webBody,guideWeb} from './web-tools.mjs'
export async function setup(home,{mock,mockWeb,webAllowed=true}={}){
 const token=randomBytes(32).toString('hex')
 const webToken=randomBytes(32).toString('hex')
 const enabled=webAllowed&&(!mock||Boolean(mockWeb))
 const server=http.createServer(async(req,res)=>{
  const fail=(status,message)=>res.headersSent?res.destroy():res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify({error:{message}}))
  const web=req.url===searchPath||req.url===fetchPath
  if(req.method!=='POST'||(!web&&req.url!=='/v1/chat/completions')||req.headers.origin||req.headers.authorization!=='Bearer '+(web?webToken:token))return fail(403,'Forbidden')
  if(web&&!enabled)return fail(503,'Velorai web tools are currently unavailable. Check web access in Velorai Setup.')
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
    model: ${main}
- id: llm-pi-ai
  config:
    providers:
      velorai:
        displayName: Velorai
        api: openai-completions
        apiKeyEnv: VELORAI_SESSION
        baseURL: !!js "process.env.VELORAI_LOCAL_URL"
        models: ${JSON.stringify(list)}
${mock?'- id: workspace-controller\n  config:\n    documentsDirectory: '+JSON.stringify(testDocs):''}
`
 fs.mkdirSync(home,{recursive:true})
 const p=path.join(home,'cordis.patch.yml')
 if(!fs.existsSync(p))fs.writeFileSync(p,patch,{flag:'wx'})
 if(enabled)installWebDefaults(home,atomic)
}
