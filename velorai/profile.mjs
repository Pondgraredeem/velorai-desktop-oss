// Only these presentation fields may leave the main process.
function amount(value){
 if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()===''||!Number.isFinite(Number(value)))throw Error('Missing amount')
 return Number(value)
}
export function summary(payload){
 const a=payload?.account,plan=a?.subscription?.current
 if(typeof a?.username!=='string'||!a.username.trim()||plan===undefined)throw Error('Incomplete account')
 if(plan!==null&&typeof plan.name!=='string')throw Error('Incomplete plan')
 return {username:a.username.trim(),balance:amount(a.prepaid.balance),available:amount(a.prepaid.available),
  plan:plan===null?null:{name:plan.name,available:amount(plan.available),credits:amount(plan.credits),endsAt:plan.endsAt||null}}
}
export function profileCache(load){
 let last=null,pending=null,version=0,checked=0
 return {
  clear(){version++;last=null;pending=null;checked=0},
  async read(force=false){
   if(pending)return pending
   if(Date.now()-checked<(force?2500:30000))return last
   const current=version
   pending=(async()=>{
    let result
    try{
     const payload=await load()
     result=payload?{signed:true,data:summary(payload),asOf:Date.now(),stale:false}:{signed:false}
    }catch{
     result={...(last||{signed:true}),stale:true}
    }
    if(current!==version)return null
    checked=Date.now();last=result;pending=null
    return result
   })()
   return pending
  }
 }
}
