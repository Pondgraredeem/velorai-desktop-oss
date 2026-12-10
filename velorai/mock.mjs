export function mock(body,res){
 const c={id:'chatcmpl-local',object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),model:body.model}
 res.writeHead(200,{'content-type':'text/event-stream'})
 const chunk=(choices,usage)=>res.write('data: '+JSON.stringify({...c,choices,usage})+'\n\n')
 if(process.env.VLR_TEST_WEB==='1'&&JSON.stringify(body.messages).includes('CHECK_WEB_TOOLS')){
  const names=body.tools?.map(t=>t.function?.name)??[]
  const results=body.messages.filter(m=>m.role==='tool'),seen=JSON.stringify(results)
  const name=results.length?'web_fetch':'web_search'
  const args=results.length?{url:'https://example.org/'}:{queries:['Velorai test']}
  if(names.includes(name)&&(!results.length||results.length===1&&seen.includes('WEB_RESULT_319'))){
   chunk([{index:0,delta:{role:'assistant',tool_calls:[{index:0,id:'call_'+name,type:'function',function:{name,arguments:JSON.stringify(args)}}]},finish_reason:null}])
   chunk([{index:0,delta:{},finish_reason:'tool_calls'}])
  }else{
   const content=seen.includes('WEB_PAGE_812')&&seen.includes('WEB_RESULT_319')?'WEB_FLOW_OK':JSON.stringify({names:names.filter(n=>n?.includes('web')),seen:seen.slice(-450)})
   chunk([{index:0,delta:{role:'assistant',content},finish_reason:'stop'}])
  }
  chunk([],{prompt_tokens:100,completion_tokens:20,total_tokens:120})
  res.end('data: [DONE]\n\n')
  return
 }
 if(process.env.VLR_TEST_MCP==='1'&&JSON.stringify(body.messages).includes('CHECK_BROWSER_MCP')){
  const name=body.tools?.find(x=>x.function?.name.endsWith('playwright__browser_tabs'))?.function.name
  const result=body.messages.findLast(x=>x.role==='tool')
  if(name&&!result){
   chunk([{index:0,delta:{role:'assistant',tool_calls:[{index:0,id:'call_test_tabs',type:'function',function:{name,arguments:'{"action":"list"}'}}]},finish_reason:null}])
   chunk([{index:0,delta:{},finish_reason:'tool_calls'}])
  }else{
   const content=!name?'Playwright MCP':/about:blank|open tabs|no tabs|new tab/i.test(JSON.stringify(result.content))?'BROWSER_TOOL_OK':'BROWSER_TOOL_UNEXPECTED'
   chunk([{index:0,delta:{role:'assistant',content},finish_reason:null}])
   chunk([{index:0,delta:{},finish_reason:'stop'}])
  }
  chunk([],{prompt_tokens:100,completion_tokens:20,total_tokens:120})
  res.end('data: [DONE]\n\n')
  return
 }
 chunk([{index:0,delta:{role:'assistant',content:'LOCAL_'},finish_reason:null}])
 setTimeout(()=>{
  if(res.destroyed)return
  chunk([{index:0,delta:{content:'OK'},finish_reason:null}])
  chunk([{index:0,delta:{},finish_reason:'stop'}])
  chunk([],{prompt_tokens:21000,completion_tokens:24,total_tokens:21024,prompt_tokens_details:{cached_tokens:17430}})
  res.end('data: [DONE]\n\n')
 },250)
}

import {createHash,randomBytes} from 'node:crypto'
let challenge,opened=false,polls=0
export const auth={
 async profile(){return {account:{username:'alex',prepaid:{balance:24.8,available:24.8},subscription:{current:{name:'Power',available:48.25,credits:75}}}}},
 async open(value){
  const url=new URL(value)
  if(url.origin!=='https://velorai.lol'||url.searchParams.get('lang')!==(process.env.VLR_TEST_LANG||'ru')||url.searchParams.get('code')!=='DEMO-1234')throw Error('wrong authorization URL')
  opened=true
 },
 async api(endpoint,data){
  if(endpoint.endsWith('/start')){
   if(data.device_name!=='Velorai Desktop · '+process.platform)throw Error('device')
   challenge=data.code_challenge;opened=false;polls=0
   return {device_code:'local',user_code:'DEMO-1234',expires_in:300}
  }
  if(!opened||data.device_code!=='local'||createHash('sha256').update(data.code_verifier).digest('base64url')!==challenge)throw Error('invalid proof')
  if(++polls<10)return {status:'pending'}
  if(process.env.VLR_TEST_DENY==='1')return {status:'denied'}
  return {status:'authorized',api_key:'vlr_'+randomBytes(32).toString('hex')}
 }
}

export const mockWeb=process.env.VLR_TEST_WEB==='1'?(route,body,res)=>{
 res.setHeader('content-type','application/json')
 if(route.endsWith('/search')&&body.query==='Velorai test'&&!('ori_question' in body))
  return res.end(JSON.stringify({results:[{title:'Reference',url:'https://example.org/',snippet:'WEB_RESULT_319',summary:'WEB_RESULT_319',date:null}]}))
 if(route.endsWith('/fetch')&&body.url==='https://example.org/')
  return res.end(JSON.stringify({title:'Reference',content:'WEB_PAGE_812'}))
 res.writeHead(400);res.end('{}')
}:undefined
