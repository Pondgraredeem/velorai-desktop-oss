import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {installWebDefaults,webBody,guideWeb,discoverWeb} from './web-tools.mjs'
test('install once and preserve profile and custom web configuration',()=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'velorai-web-'))
 const file=path.join(home,'profiles','desktop','cordis.patch.yml')
 fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(path.join(home,'cordis.patch.yml'),'# Velorai managed defaults.\n[]\n')
 fs.writeFileSync(file,'- id: web\n  config: {fetchProvider: http}\n')
 assert.equal(installWebDefaults(home,fs.writeFileSync),false)
 const previous='- id: locale\n  config: {preference: ru}\n'
 fs.writeFileSync(file,previous)
 assert.equal(installWebDefaults(home,fs.writeFileSync),true)
 assert.equal(fs.readFileSync(file+'.before-web','utf8'),previous)
 const next=fs.readFileSync(file,'utf8')
 assert.match(next,/preference: ru/)
 assert.match(next,/sendOriginalQuestion: false/)
 assert.match(next,/!!js "process.env.VELORAI_TOOLS_URL"/)
 assert.equal(installWebDefaults(home,()=>assert.fail()),false)
})
test('only the query and requested count leave the local relay',()=>{
 assert.deepEqual(webBody('/v1/tools/search',{query:'docs',count:3,ori_question:'private',token:'secret'}),{query:'docs',count:3,need_content:false})
 assert.deepEqual(webBody('/v1/tools/fetch',{url:'https://example.org/',headers:{}}),{url:'https://example.org/'})
 assert.throws(()=>webBody('/v1/balance',{}))
})
test('ordinary chats are unchanged and web chats get citation guidance',()=>{
 const body={messages:[{role:'system',content:'original'}]}
 guideWeb(body)
 assert.equal(body.messages[0].content,'original')
 guideWeb({...body,tools:[{function:{name:'web_search'}}]})
 assert.match(body.messages[0].content,/Cite actual source URLs/)
})
test('older servers and unavailable gateways do not enable web defaults',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response('missing',{status:404}))
 assert.equal(await discoverWeb('https://example.org'),false)
})
