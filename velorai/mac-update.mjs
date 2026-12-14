import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFile,execFileSync,spawnSync} from 'node:child_process'
import {promisify} from 'node:util'
const run=promisify(execFile)
const name='Velorai Desktop.app'
const versionOf=b=>fs.readFileSync(path.join(b,'Contents/Resources/app/desktop-version.txt'),'utf8').trim()
const realDirectory=p=>fs.lstatSync(p).isDirectory()&&fs.realpathSync(p)===p
const codesign='/usr/bin/codesign'
const verifyArgs=b=>['--verify','--deep','--strict',b]
const digest=s=>{
 const id=s.match(/^CDHash=([a-f0-9]+)$/mi)?.[1]
 if(!id||!s.includes('Identifier=lol.velorai.desktop\n'))throw Error('Unexpected app identity')
 return id
}

export function macLocation(app){
 try{
  const bundle=path.resolve(app.getPath('exe'),'../../..')
  const parent=path.dirname(bundle)
  if(!['/Applications',path.join(os.homedir(),'Applications')].includes(parent)||
    path.basename(bundle)!==name||!realDirectory(bundle)||fs.statSync(bundle).uid!==process.getuid())return null
  fs.accessSync(parent,fs.constants.W_OK)
  return bundle
 }catch{return null}
}

// Only called after the target-specific PSS signature and complete DMG hash are verified.
// Keep the staged bundle on the same filesystem as the running app, outside the live tree.
export async function prepareMac(dir,file,bundle,version,arch){
 if(!['arm64','x64'].includes(arch)||!realDirectory(dir)||fs.statSync(dir).uid!==process.getuid()||
    fs.statSync(dir).dev!==fs.statSync(bundle).dev)throw Error('Installation location is not writable')
 fs.chmodSync(dir,0o700)
 const mount=fs.mkdtempSync(path.join(dir,'mount-'))
 const stage=path.join(dir,'pending.app')
 const source=path.join(mount,name)
 let mounted=false
 try{
  await run('/usr/bin/hdiutil',['attach','-nobrowse','-readonly','-mountpoint',mount,file],{timeout:180000})
  mounted=true
  if(!realDirectory(source)||versionOf(source)!==version)throw Error('Wrong app')
  const expected=digest((await run(codesign,['-dv','--verbose=4',source])).stderr)
  const {stdout}=await run('/usr/bin/file',['-b',path.join(source,'Contents/MacOS/Velorai Desktop')])
  if(!stdout.includes(arch==='arm64'?'arm64':'x86_64'))throw Error('Wrong architecture')
  // Only clear our own previous staging slot. Never follow a symlink.
  if(fs.existsSync(stage)){
   if(!realDirectory(stage)||!fs.existsSync(path.join(stage,'Contents/Resources/app/desktop-version.txt')))throw Error('Unexpected staging slot')
   await fs.promises.rm(stage,{recursive:true})
  }
  try{
   await run('/usr/bin/ditto',[source,stage],{timeout:600000})
   await run(codesign,verifyArgs(stage),{timeout:180000})
   if(digest((await run(codesign,['-dv','--verbose=4',stage])).stderr)!==expected)throw Error('Staged copy changed')
   return {stage,expected,version}
  }catch(e){await fs.promises.rm(stage,{force:true,recursive:true});throw e}
 }finally{
  if(mounted)await run('/usr/bin/hdiutil',['detach',mount],{timeout:60000})
  fs.rmdirSync(mount)
 }
}

export function installMac(bundle,{stage,expected,version},current){
 if(!realDirectory(bundle)||!realDirectory(stage)||versionOf(bundle)!==current||versionOf(stage)!==version)
  throw Error('Application changed during update')
 execFileSync(codesign,verifyArgs(stage),{timeout:90000,stdio:'ignore'})
 // codesign writes display information on stderr, even when it succeeds.
 const details=spawnSync(codesign,['-dv','--verbose=4',stage],{encoding:'utf8',timeout:10000})
 if(details.status!==0||digest(details.stderr)!==expected)throw Error('Bundle signature changed')
 execFileSync(path.resolve(import.meta.dirname,'../runtime/bin/velorai-swap'),[bundle,stage],{timeout:10000,stdio:'ignore'})
}
