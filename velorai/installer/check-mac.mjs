import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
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
const electron=await _electron.launch({executablePath,timeout:60000})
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
}finally{await electron.close()}
