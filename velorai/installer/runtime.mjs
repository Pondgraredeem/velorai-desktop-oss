import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const here=import.meta.dirname, source=path.resolve(here,'../../scripts')
const work=path.resolve(process.argv[2])
const tools=path.join(here,'.velorai-tools')
fs.mkdirSync(tools,{recursive:true})
for (const file of ['npm-platform.ts','primary-runtime/prepare.ts','primary-runtime/lock.json','primary-runtime/prune-python-tests.ts','primary-runtime/smoke.py']) {
  fs.mkdirSync(path.dirname(path.join(tools,file)),{recursive:true})
  fs.copyFileSync(path.join(source,file),path.join(tools,file))
}
const {preparePrimaryRuntime,smokePrimaryRuntime}=await import(pathToFileURL(path.join(tools,'primary-runtime/prepare.ts')))
const {version}=JSON.parse(fs.readFileSync(path.join(here,'../package.json')))
const pkg=JSON.parse(fs.readFileSync(path.join(here,'package-lock.json'))).packages['node_modules/pnpm']
const target=process.platform==='darwin'?'mac-'+process.arch:'win-x64'
if(!['win-x64','mac-arm64','mac-x64'].includes(target))throw Error('Unsupported runtime target')
await preparePrimaryRuntime({target,version,output:work,cache:path.join(work,'downloads'),
  pnpmArchive:{name:'pnpm',version:pkg.version,url:pkg.resolved,integrity:pkg.integrity}})
smokePrimaryRuntime(path.join(work,'primary-runtime'))
