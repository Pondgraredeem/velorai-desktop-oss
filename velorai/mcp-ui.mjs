import fs from 'node:fs'
import catalog from './mcp-catalog.json' with {type:'json'}

// These functions are embedded in the pinned connector client at build time.
// Use its own React, navigation, validation, credential store and live manager.
function vlrDraft(id){
 const item=vlrPresets.find(x=>x.name===id)
 if(!item)return emptyDraft()
 const {title,ru,en,...fields}=item
 return {...emptyDraft(),...fields,...(item.transport==='stdio'?vlrBrowser():{})}
}
function vlrBrowser(){return vlrBrowser.value??=(window.veloraiBrowserMcp?.()||false)}
function vlrCatalog({state,setView}){
 const h=react.createElement,ru=document.documentElement.lang.startsWith('ru')
 const t=(a,b)=>ru?a:b
 return h('section',{className:'vlr-mcp'},
  h('h3',null,t('Готовые подключения','Server catalog')),
  h('p',null,t('Выберите сервер и проверьте настройки. После сохранения он будет доступен во всех проектах этого профиля. Внешние сервисы получают аргументы вызванных инструментов.','Review a server before saving. Saved servers are shared across projects in this profile. External services receive tool arguments.')),
  h('div',{className:'vlr-mcp-grid'},vlrPresets.map(item=>{
   const existing=state.servers.find(s=>s.name.toLowerCase()===item.name)
   const local=item.transport==='stdio'
   const missing=local&&!existing&&!vlrBrowser()
   return h('button',{key:item.name,type:'button','data-preset':item.name,disabled:missing||state.status!=='ready',
    onClick:()=>setView(existing?{kind:'server',id:existing.id}:{kind:'new',preset:item.name})},
    h('span',{className:'vlr-mcp-top'},h('strong',null,item.title),h('small',null,local?t('На ПК','Local'):item.auth?t('Токен','Token'):t('Без ключа','No key'))),
    h('span',null,t(item.ru,item.en)),
    h('span',{className:'vlr-mcp-action'},missing?t('Нужен модуль браузера','Browser module missing'):(existing?t('Открыть настройки','Manage'):t('Настроить','Set up'))+'  →'))
  })))
}
function vlrHint(id){
 const item=vlrPresets.find(x=>x.name===id)
 if(!item)return null
 const ru=document.documentElement.lang.startsWith('ru')
 const tip=item.name==='github'
  ?(ru?'Выдайте токен только для чтения нужных репозиториев. Проверьте адрес. Токен хранится в локальном файле учётных данных без системного шифрования.':'Limit the token to read access on the repositories you need. Verify the URL. Tokens are saved in a local credentials file without OS encryption.')
  :item.transport==='stdio'
  ?(ru?'Нужен Chrome. Агент сможет читать страницы и выполнять действия на сайтах. Проверьте команду перед запуском. Отдельный профиль браузера не ограничивает доступ процесса к компьютеру.':'Requires Chrome. The agent can read pages and take actions on sites. Review the command. A fresh browser profile does not sandbox the process.')
  :(ru?'При сохранении приложение подключится к этому адресу. Не отправляйте секреты в поисковых запросах.':'Saving connects to this endpoint. Keep secrets out of search queries.')
 return react.createElement('aside',{className:'vlr-mcp-hint'},react.createElement('strong',null,item.title),' · ',tip,' ',ru?'Чтобы проверить связь, откройте сохранённый сервер и нажмите «Проверить подключение».':'Open the saved server to test the connection.')
}

export function installMcpUI(){
 const path='node_modules/@deepseek-ai/dsh-client-ui-connectors/lib/client.js'
 let s=fs.readFileSync(path,'utf8')
 const begin='/* Velorai MCP begin */',end='/* Velorai MCP end */'
 const inject=begin+'const vlrPresets='+JSON.stringify(catalog)+';'+[vlrDraft,vlrBrowser,vlrCatalog,vlrHint].join('\n')+'\n'+end
 const replace=(from,to)=>{
  if(s.split(from).length!==2)throw Error('Review MCP integration: '+from)
  s=s.replace(from,()=>to)
 }
 if(s.includes(begin)){
  if(!s.includes(end))throw Error('Incomplete MCP bundle')
  replace(s.slice(s.indexOf(begin),s.indexOf(end)+end.length),inject)
 }else{
  replace('function viewOf(page)',inject+'function viewOf(page)')
  replace('id:page.slice(7)}:{kind:`new`}', 'id:page.slice(7)}:{kind:`new`,preset:page.slice(4)}')
  replace('openPage(NEW_PAGE)','openPage(view.preset?"new:"+view.preset:NEW_PAGE)')
  replace('initial:open===void 0||raw===void 0?emptyDraft()', 'initial:open===void 0||raw===void 0?vlrDraft(view.preset)')
  replace('children:[notices,(0,react_jsx_runtime.jsx)(ServerDetail','children:[notices,vlrHint(view.preset),(0,react_jsx_runtime.jsx)(ServerDetail')
  replace('onSave},open?.id??``)', 'onSave},open?.id??view.preset??``)')
  // Saved rows keep their original switches, probe, account and delete controls.
  replace('},server.id))}),enabling===null','},server.id))}),react.createElement(vlrCatalog,{state,setView}),enabling===null')
  replace('title:`Коннекторы`,official:`Официальные коннекторы`','title:`MCP`,official:`MCP-серверы`')
  replace('title:`Connectors`,official:`Official connectors`','title:`MCP`,official:`MCP servers`')
  replace('Пользовательские MCP-серверы','Мои серверы')
  replace('Пользовательских серверов пока нет.','Пока нет подключений. Выберите готовый вариант ниже или добавьте свой сервер.')
  replace('setView:setCustomView})})]}),state.status','setView:setCustomView})})]}),custom,state.status')
  replace('(0,react_jsx_runtime.jsx)(`ul`,{className:ConnectorsTab_module_css_default.list','react.createElement("details",{className:"vlr-integrations"},react.createElement("summary",null,document.documentElement.lang.startsWith("ru")?"Другие интеграции · Notion, Linear и ещё 5":"Other integrations · Notion, Linear and 5 more"),(0,react_jsx_runtime.jsx)(`ul`,{className:ConnectorsTab_module_css_default.list')
  replace('}),custom]})}function ConnectorRow','}))]})}function ConnectorRow')
 }
 // Load optional vendor integrations only when requested. Keep their
 // independent inventory errors and retry controls inside that disclosure.
 if(!s.includes('vlrOptionalOpen')){
  replace('const state=props.useConnectors(snapshot=>snapshot);(0,react.useEffect)(()=>{ensure()},[ensure])',
   'const state=props.useConnectors(snapshot=>snapshot);const [vlrOptionalOpen,setOptionalOpen]=react.useState(false);react.useEffect(()=>{if(vlrOptionalOpen)ensure()},[ensure,vlrOptionalOpen])')
  const a=s.indexOf('custom,state.status===`error`?'),b=s.indexOf('react.createElement("details",{className:"vlr-integrations"}',a)
  const c=s.indexOf('(0,react_jsx_runtime.jsx)(`ul`,{className:ConnectorsTab_module_css_default.list',b)
  const d=s.indexOf(')]})}function ConnectorRow',c)
  if(a<0||b<a||c<b||d<c)throw Error('Review optional integrations layout')
  const disclosure=s.slice(b,c).replace('className:"vlr-integrations"','className:"vlr-integrations",open:vlrOptionalOpen,onToggle:e=>setOptionalOpen(e.currentTarget.open)')
  s=s.slice(0,a)+'custom,'+disclosure+s.slice(a+7,b)+'vlrOptionalOpen?'+s.slice(c,d)+':null'+s.slice(d)
 }
 // Electron does not serve these seven plugin artwork URLs on all profiles.
 s=s.replace(/require\.asset\(`plugins\/@deepseek-ai\/dsh-client-ui-connectors\/assets\/([\w-]+\.svg)`\)/g,(_,file)=>
  JSON.stringify('data:image/svg+xml;base64,'+fs.readFileSync(path.replace('client.js','assets/'+file)).toString('base64')))
 fs.writeFileSync(path,s)
}
