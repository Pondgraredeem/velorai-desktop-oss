import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import http from 'node:http'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
const { _electron }=createRequire(new URL('../scripts/browser-mcp/package.json',import.meta.url))('playwright-core')
const [bundle,arch]=process.argv.slice(2)
assert.equal(process.platform,'darwin')
assert.equal(process.arch,arch)
const resources=path.join(bundle,'Contents/Resources'), app=path.join(resources,'app')
const executablePath=path.join(bundle,'Contents/MacOS/Velorai Desktop')
const tree=await import(pathToFileURL(path.join(app,'lib/tree.js')))
const version=JSON.parse(fs.readFileSync('package.json')).version
await tree.verifyDesktopRuntime(app,version)
assert.equal(execFileSync(path.join(resources,'runtime/primary-runtime/dependencies/node/bin/node'),['-p','process.arch'],{encoding:'utf8'}).trim(),arch)
assert(!/webAllowed|web-enabled|LOCALAPPDATA|node_modules\/electron\/dist/.test(fs.readFileSync(path.join(app,'bootstrap.mjs'),'utf8')))
// Test only on a fresh CI runner. This local fixture is never copied into the app.
if(process.env.GITHUB_ACTIONS!=='true')throw Error('Use an isolated macOS runner')
process.env.VLR_TEST_WEB='1'
process.env.VLR_TEST_LANG='en'
const {mock,auth,mockWeb}=await import('../mock.mjs')
const nonce=randomUUID()
const fixture=http.createServer(async(req,res)=>{
 try{
  if(req.headers['x-test']!==nonce){res.writeHead(403);res.end();return}
  const chunks=[]
  for await(const part of req)chunks.push(part)
  const data=JSON.parse(Buffer.concat(chunks).toString()||'{}')
  console.log("Fixture request",req.url.split("?")[0])
  const json=async value=>{const result=await value;res.setHeader('content-type','application/json');res.end(JSON.stringify(result??{}))}
  if(req.url==='/browser')return await json(auth.open(data.url))
  if(req.url.startsWith('/api/desktop/auth/')){
   let reply=await auth.api(req.url,data)
   // Resolve simulated approval without making ten real three-second polls.
   for(let i=0;i<10&&reply.status==='pending';i++)reply=await auth.api(req.url,data)
   return await json(reply)
  }
  if(req.url==='/api/ide-auth/profile')return await json(auth.profile())
  if(req.url==='/v1/chat/completions')return mock(data,res)
  if(req.url.startsWith('/v1/tools/'))return mockWeb(req.url,data,res)
  res.writeHead(404);res.end()
 }catch(e){console.error('Fixture error',e.message);res.writeHead(500);res.end()}
})
fixture.listen(0,'127.0.0.1')
await once(fixture,'listening')
fixture.unref()
const deadline=setTimeout(()=>{console.error("Mac test timed out");process.exit(1)},210000)
const electron=await _electron.launch({executablePath,timeout:60000})
const scrub=s=>s.replace(/(?:vlr_|Bearer |https?:\/\/)[^\s]+/gi,'[redacted]').slice(-420)
electron.process().stderr.on('data',d=>{const s=String(d);if(/error|fail|missing|invalid|exception|denied/i.test(s)) console.error('Client:',scrub(s))})
electron.on('window',w=>{
 w.on('pageerror',e=>console.error('View:',scrub(e.message)))
 w.on('framenavigated',frame=>{if(frame===w.mainFrame())console.log('Navigation:',w.url().split(/[?#]/)[0].slice(0,95))})
 w.on('console',m=>{if(m.type()==='error')console.error('Console:',scrub(m.text()))})
})
try{
 const page=await electron.firstWindow({timeout:60000})
 page.setDefaultTimeout(25000)
 await page.locator('#ru').click()
 await page.locator('#next').click()
 await page.locator('#direct').waitFor()
 assert(await page.locator('#regional').isDisabled())
 await page.locator('#next').click()
 await page.locator('#options .info').waitFor()
 assert.match(await page.locator('h1').innerText(),/Velorai/)
 const home=await electron.evaluate(({app})=>app.getPath('userData'))
 const config=fs.readFileSync(path.join(home,'home/profiles/desktop/cordis.patch.yml'),'utf8')
 for(const name of ['deepseek-search-api','deepseek-fetch-api'])assert(config.includes(name))
 await page.locator('#back').click()
 await page.locator('#direct').waitFor()
 await page.locator('#back').click()
 await page.locator('#en').click()
 await page.locator('#next').click()
 await page.locator('#direct').waitFor()
 await page.locator('#next').click()
 await page.locator('#options .info').waitFor()
 assert.match(await page.locator('h1').innerText(),/Sign in/)
 console.log('Installed app, RU/EN connection and sign-in screens, web defaults OK',arch)
 // Exercise the packaged UI, native secure storage, host and tools against disposable data.
 await electron.evaluate(({shell,dialog},{origin,nonce})=>{
  dialog.showErrorBox=(title,body)=>console.error("Error box",title,body)
  dialog.showMessageBox=async(...args)=>{const opt=args.at(-1);console.error("Dialog error",opt.message,opt.detail);return {response:opt.cancelId??0}}
  const send=(route,body)=>fetchLocal(origin+route,{method:'POST',headers:{'x-test':nonce},body})
  const fetchLocal=globalThis.fetch
  shell.openExternal=async url=>{
   const response=await send('/browser',JSON.stringify({url}))
   if(!response.ok)throw Error('Authorization URL failed')
  }
  globalThis.fetch=(url,options)=>{
   const target=new URL(url)
   // The renderer loads its actual plugins and RPC from the app's local host.
   if(target.protocol==='http:'&&target.hostname==='127.0.0.1')return fetchLocal(url,options)
   if(target.origin!=='https://velorai.lol')throw Error('Unexpected origin')
   return send(target.pathname,options?.body)
  }
 },{origin:'http://127.0.0.1:'+fixture.address().port,nonce})
 console.log('Opening the simulated sign-in flow')
 await page.locator('#next').click()
 await page.locator('code').waitFor()
 console.log('Approval URL accepted')
 let main
 for(let i=0;i<80;i++){
  main=electron.windows().find(w=>w.url().startsWith('dsh-app://app/'))
  if(main&&await main.locator('[contenteditable=true]').count())break
  if(i%12===5)console.log('Waiting',electron.windows().map(w=>w.url().split(/[?#]/)[0].slice(0,85)))
  await new Promise(resolve=>setTimeout(resolve,1000))
 }
 assert(main,'Main dsh-app page missing')
 console.log('Workspace opened')
 await main.locator('[contenteditable=true]').first().fill('CHECK_WEB_TOOLS',{timeout:6000})
 console.log('Composer ready')
 await main.getByRole('button',{name:/^Send( message)?$/i}).first().click({timeout:15000})
 await main.getByText('WEB_FLOW_OK',{exact:false}).first().waitFor({timeout:60000})
 assert(!fs.readFileSync(path.join(home,'velorai-login.json'),'utf8').includes('vlr_'))
 console.log('Simulated browser approval, encrypted account, workspace, search and fetch OK',arch)
} catch(e){
 console.error('Desktop test failed',e.message.slice(0,320))
 for(const w of electron.windows()) if(!w.isClosed())console.error(w.url().split(/[?#]/)[0].slice(0,85),scrub((await w.locator('body').innerText({timeout:2000}).catch(()=>'' )).slice(-350)))
 throw e
} finally {
 fixture.close()
 await Promise.race([electron.evaluate(({app})=>app.exit(0)).catch(()=>{}),new Promise(resolve=>setTimeout(resolve,3000))])
 clearTimeout(deadline)
 if(electron.process().exitCode===null)electron.process().kill('SIGTERM')
}
console.log('Installed copy check complete')
process.exit(0)
