import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
if(process.platform!=='darwin'||process.env.GITHUB_ACTIONS!=='true')throw Error('Use isolated Mac CI')
const [work,arch]=process.argv.slice(2)
const root=fs.realpathSync(work)
const bundle=path.join(root,'Velorai Desktop.app')
const previous=path.join(root,'previous.app')
const resources=b=>path.join(b,'Contents/Resources/app')
const read=b=>fs.readFileSync(path.join(resources(b),'desktop-version.txt'),'utf8').trim()
const {prepareMac,installMac}=await import(pathToFileURL(path.join(resources(bundle),'mac-update.mjs')))
const version=read(bundle),old=read(previous)
assert.equal(old,'0.2.3-alpha.5')
assert.notEqual(version,old)
assert(fs.readFileSync(path.join(resources(bundle),'bootstrap.mjs'),'utf8').includes('attachUpdates(app,root,mac?'))
const dir=path.join(root,'sandbox')
fs.mkdirSync(dir,{mode:0o700})
const image=path.join(root,'dist','Velorai-Desktop-'+version+'-mac-'+arch+'.dmg')
const stage=await prepareMac(dir,image,previous,version,arch)
assert.equal(read(previous),old)
assert.throws(()=>installMac(previous,{...stage,expected:'0'.repeat(40)},old))
assert.equal(read(previous),old)
// Use the new installer to swap a real old bundle. Alpha 5 itself has no updater.
installMac(previous,stage,old)
assert.equal(read(previous),version)
assert.equal(read(stage.stage),old)
execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',previous])
console.log('Real DMG verified, wrong digest rejected, atomic replacement and retained previous copy OK',arch)
