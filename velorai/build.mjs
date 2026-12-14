import {build} from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
process.chdir(import.meta.dirname)
const src=path.resolve(process.argv[2]||'..'),d=src+'/apps/desktop',h=d+'-host',host='node_modules/@deepseek-ai/dsh-desktop-host'
const copy=(a,b)=>fs.cpSync(a,b,{recursive:true})
const version=JSON.parse(fs.readFileSync('package.json')).version
if(JSON.parse(fs.readFileSync(h+'/package.json')).version!==version)throw Error('Wrong DSH version')
copy(src+'/LICENSE','LICENSE-DeepSeek')
for(const t of ['renderer','resources','scripts/node-bin'])if(fs.existsSync(d+'/'+t))copy(d+'/'+t,t)
for(const t of ['package.json','cordis.patch.yml'])copy(h+'/'+t,host+'/'+t)
// Mount the bundled connectors UI alongside the existing global MCP manager.
fs.appendFileSync(host+'/cordis.patch.yml','\n'+fs.readFileSync('node_modules/@deepseek-ai/dsh-client-ui-connectors/cordis.patch.yml','utf8'))
const base={bundle:true,platform:'node',format:'esm',target:'es2024',external:['electron'],nodePaths:[path.resolve('node_modules')],define:{'process.env.DSH_CLIENT_VERSION':JSON.stringify(version)},logLimit:5}
const entries=(dir,...names)=>names.map(n=>dir+'/src/'+n+'.ts')
// The upstream tsconfig resolves these imports to source files even with
// packages:external. The host and live config editor need one boot registry.
const sharedBoot={name:'shared-boot',setup(ctx){
 ctx.onResolve({filter:/^@deepseek-ai\/(dsh-app-boot|dsh\/profile-boot|cordis)$/},args=>({path:args.path,external:true}))
}}
await build({...base,plugins:[sharedBoot],packages:'external',entryPoints:entries(h,'index','cli'),outdir:host+'/lib'})
if(fs.readFileSync(host+'/lib/index.js','utf8').includes('bootstrapIncludes'))throw Error('Desktop bundled a second profile registry')
// Keep native single-instance ownership and protocol registration before onboarding.
const welcomeGate={name:'velorai-welcome',setup(ctx){
 ctx.onLoad({filter:/locale[.]ts$/},({path:file})=>{
  if(path.resolve(file)!==path.resolve(d,'src/locale.ts'))return
  return {loader:'ts',contents:fs.readFileSync(file,'utf8')
   .replace("aboutMenu: 'О DeepSeek Harness'","aboutMenu: 'О программе'")
   .replace("edit: 'Редактировать'","edit: 'Правка'")
   .replace("reloadPageMenu: 'Обновить страницу'","reloadPageMenu: 'Обновить окно'")
   .replace("restartAppHostMenu: 'Перезапустите приложение и хост.'","restartAppHostMenu: 'Перезапустить Velorai Desktop'")}
 })
 ctx.onLoad({filter:/main[.]ts$/},({path:file})=>{
  if(path.resolve(file)!==path.resolve(d,'src/main.ts'))return
  let source=fs.readFileSync(file,'utf8')
  if(process.platform==='darwin'){
   // Our unarchived .app uses Resources/app as its runtime, not an upstream ASAR.
   for(const [from,to] of [
    ["join(app.getAppPath(), 'dsh')","app.getAppPath()"],
    ["join(process.resourcesPath, 'app.asar.unpacked')","app.getAppPath()"],
    ["if (app.isPackaged || process.env.DSH_DESKTOP_DEV_APP === '1') app.setAsDefaultProtocolClient('dsh')","// Do not take over another application's protocol."],
   ]){
    if(source.split(from).length!==2)throw Error('Review macOS bundle layout: '+from)
    source=source.replace(from,to)
   }
  }
  const anchor='app.whenReady().then(main)'
  if(source.split(anchor).length!==2)throw Error('Review the updated Desktop startup entry')
  const start=source.indexOf('    await ordinaryMessageBox({ type: \'info\', title: locale.messages.aboutMenu')
  const end=source.indexOf('\n  }',start)
  const menu=source.indexOf('    { label: currentDesktopLocale().messages.checkUpdatesMenu')
  const after=source.indexOf('    ...development ? [',menu)
  if(start<0||end<start||menu<end||after<menu)throw Error('Review Desktop About and application menu')
  // The upstream CLI installer and updater target a different distribution.
  const customized=source.slice(0,start)+`
    const {id,messages}=currentDesktopLocale()
    const ru=id.startsWith('ru')
    const result=await ordinaryMessageBox({type:'info',title:messages.aboutMenu,
      message:'Velorai Desktop',detail:(ru?'Версия ':'Version ')+app.getVersion(),
      buttons:ru?['Закрыть','Сайт Velorai ↗']:['Close','Velorai website ↗'],cancelId:0})
    if(result.response===1)await shell.openExternal('https://velorai.lol/')`+source.slice(end,menu)+source.slice(after)
  return {loader:'ts',contents:customized.replace(anchor,'app.whenReady().then(async()=>{if(await globalThis.veloraiFirstRun())await main()})')}
 })
}}
await build({...base,plugins:[welcomeGate],packages:'external',entryPoints:entries(d,'main','operation-report-worker','command-manager-entry'),outdir:'lib'})
await build({...base,entryPoints:entries(d,...['app','welcome','platform-account','mandatory','update-dialog'].map(n=>'preload-'+n)),format:'cjs',outExtension:{'.js':'.cjs'},outdir:'lib'})
await build({...base,entryPoints:[d+'/src/client/welcome.tsx'],platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},loader:{'.woff2':'file','.svg':'file','.png':'file'},outfile:'lib/welcome/welcome.js'})
copy(src+'/packages/client/ui-theme/src/styles','lib/welcome')

for(const file of ['profile-view.cjs','landscape.js','settings-view.cjs','brand.cjs'])
 fs.appendFileSync('lib/preload-app.cjs','\n'+fs.readFileSync(file,'utf8')+'\n')
await (await import('./build-brand.mjs')).brand()
const drag='node_modules/@deepseek-ai/dsh-util-file-drag'
copy(src+'/packages/util/file-drag/package.json',drag+'/package.json')
await build({...base,packages:'external',entryPoints:[src+'/packages/util/file-drag/src/index.ts'],outfile:drag+'/lib/index.js'})
await build({...base,packages:'external',entryPoints:[d+'/src/runtime-tree.ts'],outfile:'lib/tree.js'})
const pnpmVersion='11.28.5'
const shared=fs.readdirSync('node_modules/@deepseek-ai').filter(n=>fs.existsSync('node_modules/@deepseek-ai/'+n+'/package.json')).map(n=>'@deepseek-ai/'+n)
// macOS records the final inventory after removing npm links and the Electron framework.
if(process.platform!=='darwin')await (await import('./lib/tree.js')).writeDesktopRuntimeAsync(process.cwd(),{schemaVersion:1,version,hostProtocolVersion:5,nodeVersion:process.versions.node,pnpmVersion},shared)
