import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {parse} from 'yaml'
import {desktopPreferences,managedCatalog} from './preferences.mjs'
test('managed defaults migrate once and preserve existing profile choices and runtime binding',()=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'vlr-pref-'))
 const global=path.join(home,'cordis.patch.yml'),profile=path.join(home,'profiles/desktop/cordis.patch.yml')
 fs.mkdirSync(path.dirname(profile),{recursive:true})
 fs.writeFileSync(profile,'- id: ui-theme\n  config: {preference: light}\n- id: custom\n  config: {keep: true}\n')
 const old='# Velorai managed defaults.\n- id: ui-theme\n  config: {preference: dark}\n- id: locale\n  config: {preference: ru}\n- id: llm-pi-ai\n  config:\n    providers:\n      velorai:\n        apiKeyEnv: VELORAI_SESSION\n        baseURL: !!js "process.env.VELORAI_LOCAL_URL"\n        models: [{id: test, name: Test, input: [text, image], contextWindow: 2000}]\n'
 fs.writeFileSync(global,old)
 desktopPreferences(home,fs.writeFileSync)
 assert.equal(fs.readFileSync(global+'.before-preferences','utf8'),old)
 assert.match(fs.readFileSync(global,'utf8'),/!!js/)
 assert.deepEqual(parse(fs.readFileSync(profile,'utf8')).map(r=>r.config),[{preference:'light'},{keep:true},{preference:'ru'}])
 assert.deepEqual(managedCatalog(home),[{id:'test',name:'Test',context:2000,images:true}])
 desktopPreferences(home,()=>assert.fail('unexpected rewrite'))
 desktopPreferences(home,fs.writeFileSync,'en')
 assert.equal(parse(fs.readFileSync(profile,'utf8')).at(-1).config.preference,'en')
})
