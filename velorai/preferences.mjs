import fs from 'node:fs'
import path from 'node:path'
import {parseDocument,isSeq} from 'yaml'
const read=source=>{
 const doc=parseDocument(source)
 if(doc.errors.length||!isSeq(doc.contents))throw Error('Invalid desktop preferences')
 return doc
}
export function managedCatalog(home){
 try{
  const doc=read(fs.readFileSync(path.join(home,'cordis.patch.yml'),'utf8'))
  const provider=doc.contents.items.findLast(i=>i.get?.('id')==='llm-pi-ai')?.getIn(['config','providers','velorai'])
  if(provider?.get('apiKeyEnv')!=='VELORAI_SESSION')return []
  return provider.get('models').items.map(m=>({
   id:String(m.get('id')),name:String(m.get('name')),context:Number(m.get('contextWindow')),
   images:m.get('input')?.toJSON().includes('image')===true
  }))
 }catch{return []}
}
// The native editor writes the desktop layer. Home overrides always win, so
// move only the defaults installed by Velorai. Preserve existing profile choices.
export function desktopPreferences(home,write,language){
 const globalFile=path.join(home,'cordis.patch.yml')
 const source=fs.readFileSync(globalFile,'utf8')
 if(!source.includes('# Velorai managed defaults.'))return
 const global=read(source)
 const file=path.join(home,'profiles','desktop','cordis.patch.yml')
 const previous=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'[]'
 const doc=read(previous)
 let changed=false
 for(const item of [...global.contents.items]){
  const id=item.get?.('id')
  if(!['ui-theme','locale','agent-default-model'].includes(id))continue
  if(!doc.contents.items.some(row=>row.get?.('id')===id))doc.contents.add(item.clone())
  global.contents.items.splice(global.contents.items.indexOf(item),1)
  changed=true
 }
 if(language){
  const i=doc.contents.items.findLastIndex(row=>row.get?.('id')==='locale')
  if(i<0)doc.contents.add({id:'locale',config:{preference:language}})
  else doc.setIn([i,'config','preference'],language)
 }
 if(!changed&&!language)return
 doc.contents.flow=false
 fs.mkdirSync(path.dirname(file),{recursive:true})
 const next=doc.toString({lineWidth:0})
 if(next!==previous)write(file,next)
 if(changed){
  let rest=global.toString({lineWidth:0})
  if(!rest.includes('# Velorai managed defaults.'))rest='# Velorai managed defaults. Personal overrides belong in profiles/desktop/cordis.patch.yml\n'+rest
  read(rest)
  if(source.includes('!!js')&&!rest.includes('!!js'))throw Error('Missing runtime expression')
  if(!fs.existsSync(globalFile+'.before-preferences'))fs.writeFileSync(globalFile+'.before-preferences',source,{flag:'wx',mode:0o600})
  write(globalFile,rest)
 }
}
