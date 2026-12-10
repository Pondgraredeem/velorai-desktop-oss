import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {customizeClient} from './customize-client.mjs'
const deps='node_modules/@deepseek-ai',web=deps+'/dsh-web-frontend/dist'
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#171719"/><path fill="#ff8654" d="M4 6h5l7 13 7-13h5L16 28z"/><path fill="#ffb08c" d="M12.5 6h7L16 13z"/></svg>'
function transform(file,fn){
 const old=fs.readFileSync(file,'utf8'),next=fn(old)
 if(next!==old)fs.writeFileSync(file,next)
}
const title=s=>s.replaceAll('DeepSeek Harness','Velorai Desktop')
export async function brand(){
 customizeClient()
 // Only packaged UI resources are changed. Keep upstream sources, identities,
 // model IDs, auth origins, plugin manifests and license notices intact.
 for(const name of ['main.js','welcome/welcome.js','preload-app.cjs','preload-welcome.cjs','preload-update-dialog.cjs','preload-mandatory.cjs'])
  transform('lib/'+name,title)
 for(const file of fs.readdirSync('renderer').filter(n=>/\.(html|js)$/.test(n)))transform('renderer/'+file,title)
 const dialog='renderer/update-dialog.js'
 const hook="document.getElementById('title').textContent = state.message"
 transform(dialog,s=>{
  if(!s.includes(hook))throw Error('Review desktop dialog rendering')
  if(s.includes('function renderVeloraiAbout('))return s
  return fs.readFileSync('landscape.js','utf8')+'\n'+fs.readFileSync('about.js','utf8')+'\n'+s.replace(hook,hook+'\n  renderVeloraiAbout(state)')
 })
 fs.copyFileSync('about.css','renderer/velorai-about.css')
 transform('renderer/update-dialog.html',s=>s.includes('velorai-about.css')?s:s.replace('</head>','<link rel="stylesheet" href="velorai-about.css">\n  </head>'))
 fs.writeFileSync('renderer/velorai-mark.svg',svg)
 transform(web+'/index.html',s=>title(s).replace('content="DSH"','content="Velorai"'))
 transform(web+'/manifest.webmanifest',s=>title(s).replaceAll('"DSH"','"Velorai"'))
 for(const file of fs.readdirSync(web+'/assets').filter(n=>/^index-.*\.js$/.test(n)))
  transform(web+'/assets/'+file,s=>s.replace('.wordmark,"HARNESS"','.wordmark,"VELORAI"'))
 for(const pkg of ['client-ui-layout','client-remote-connection','client-ui-sidebar-documentpreview','client-ui-plugin-manager','client-ui-settings-models','experimental-liveshare','cua']){
  const file=deps+'/dsh-'+pkg+'/lib/client.js'
  if(fs.existsSync(file))transform(file,title)
 }
 // Provider sign-in is distinct from Velorai. Keep its identity accurate.
 transform(deps+'/dsh-client-ui-settings-account/lib/client.js',s=>s.replaceAll('DeepSeek Harness','DeepSeek')
  .replace('IconEllipsisOutlineMedium,{size:14}),wide&&','IconSettingsOutlineRegular,{size:16}),wide&&')
  .replace('"data-signed-out":!signedIn,"aria-label":t(`menu`),"aria-haspopup":`menu`,"aria-expanded":open,onClick:()=>{setOpen(value=>!value)}',
   '"data-signed-out":!signedIn,"aria-label":t(signedIn?`menu`:`settings`),"aria-haspopup":signedIn?`menu`:undefined,"aria-expanded":signedIn?open:undefined,onClick:()=>{if(!signedIn){openSettings();return}setOpen(value=>!value)}')
  .replace('signedIn?label:t(`more`)','signedIn?label:t(`settings`)'))
 for(const file of ['favicon.svg','favicon-dark.svg'])fs.writeFileSync(web+'/'+file,svg)
 const sizes=[16,24,32,48,64,128,256],header=Buffer.alloc(6+16*sizes.length),images=[]
 header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4)
 let offset=header.length
 for(const [i,size] of sizes.entries()){
  const png=await sharp(Buffer.from(svg),{density:768}).resize(size,size).png().toBuffer()
  const pos=6+16*i
  header[pos]=header[pos+1]=size%256
  header.writeUInt16LE(1,pos+4);header.writeUInt16LE(32,pos+6)
  header.writeUInt32LE(png.length,pos+8);header.writeUInt32LE(offset,pos+12)
  images.push(png);offset+=png.length
 }
 for(const name of ['icon.png','icon-windows.png'])fs.writeFileSync(path.join('resources',name),images.at(-1))
 fs.writeFileSync('resources/tray-windows.ico',Buffer.concat([header,...images]))
}
