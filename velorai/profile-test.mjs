import test from 'node:test'
import assert from 'node:assert/strict'
import {profileCache,summary} from './profile.mjs'
const a={username:'demo',balance:500,available:450,prepaid:{balance:12,available:10},subscription:{current:{name:'Power',credits:75,available:0}}}
test('prepaid stays separate, exhausted subscription stays visible',()=>{
 assert.deepEqual(summary({account:a}),{username:'demo',balance:12,available:10,plan:{name:'Power',credits:75,available:0,endsAt:null}})
 assert.equal(summary({account:{...a,subscription:{current:null}}}).plan,null)
 assert.throws(()=>summary({account:{...a,prepaid:{}}}))
})
test('coalesce requests, retain stale values, clear after logout',async t=>{
 t.mock.timers.enable({apis:['Date'],now:100000})
 let calls=0
 const cache=profileCache(async()=>{if(++calls>1)throw Error();return {account:a}})
 await Promise.all([cache.read(),cache.read()])
 assert.equal(calls,1)
 t.mock.timers.tick(45000)
 const stale=await cache.read()
 assert.equal(stale.data.balance,12);assert.equal(stale.stale,true)
 cache.clear();assert.equal((await cache.read()).data,undefined)
})
test('ignore results from previous login',async()=>{
 let resolve
 const cache=profileCache(()=>new Promise(r=>resolve=r))
 const pending=cache.read();cache.clear();resolve({account:a})
 assert.equal(await pending,null)
})
