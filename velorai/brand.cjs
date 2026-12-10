// App preload only. Keep all Harness panes, controls and permission decisions native.
;(()=>{
 if(location.protocol!=='dsh-app:'||location.hostname!=='app'||window!==window.top)return
 const {ipcRenderer}=require('electron')
 require('electron').contextBridge.exposeInMainWorld('veloraiBrowserMcp',()=>ipcRenderer.sendSync('velorai:browser-mcp'))
 let signed=false,profile=null,revision=0,catalog=[],startupLanguage
 const english=()=>document.documentElement.lang.toLowerCase().startsWith('en')
 const translations=[
  ['Explore project','Explore the project structure, identify the entry points and explain how the pieces fit together. Do not change files yet.'],
  ['Make a plan','Create a step-by-step plan and list the affected files. Wait for my approval.\n\nTask — '],
  ['Review changes','Review the current Git changes. Find potential bugs and suggest tests. Do not edit files.']
 ]
 const actions=[
  ['Изучить проект','Изучи структуру проекта, найди точки входа и объясни, как всё связано. Пока ничего не меняй.','M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m4-6a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm3-1 6 6'],
  ['Составить план','Составь пошаговый план и укажи, какие файлы затронет задача. Дождись моего подтверждения.\n\nЗадача — ','M3 4h6v6H3zM13 6h8m-8 4h5M3 17l2 2 4-5m4 3h8'],
  ['Проверить правки','Проверь текущие изменения Git. Найди возможные ошибки и предложи тесты. Файлы не меняй.','M6 8v13M6 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12 8V8a3 3 0 0 0-3-3h-2m5 17a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z']
 ]
 function welcome(){
  const badge=document.querySelector('[data-slot="conversation.hero.frame"] [class*="_previewBadge"]')
  const stack=badge?.closest('[class*="_composerStack"]')
  for(const bar of document.querySelectorAll('.vlr-actions'))if(bar.parentElement!==stack)bar.remove()
  if(!stack)return
  const heading=badge.closest('[class*="_headline"]')
  if(!heading)return
  const en=english(),lang=en?'en':'ru'
  if(stack.dataset.vlrLanguage!==lang){
   stack.querySelector('.vlr-hero')?.remove()
   stack.querySelector('.vlr-actions')?.remove()
   stack.dataset.vlrLanguage=lang
  }
  let hero=heading.parentElement.querySelector('.vlr-hero')
  if(!hero){
   hero=document.createElement('section');hero.className='vlr-hero'
   hero.innerHTML='<canvas aria-hidden="true"></canvas><h1>Над чем поработаем?</h1><button type="button">Войти через Velorai <span aria-hidden="true">↗</span></button>'
   landscape(hero.querySelector('canvas'))
   if(en){
    hero.querySelector('h1').textContent='What shall we work on?'
    hero.querySelector('button').firstChild.textContent='Sign in to Velorai '
   }
   hero.querySelector('button').onclick=e=>{if(e.isTrusted)ipcRenderer.send('velorai:login')}
   heading.before(hero)
  }
  hero.querySelector('button').hidden=signed
  if(!stack.querySelector('.vlr-actions')){
   const row=document.createElement('div');row.className='vlr-actions'
   for(const [index,action] of actions.entries()){
    const [label,prompt]=en?translations[index]:action,d=action[2]
    const b=document.createElement('button');b.type='button';b.title=prompt
    b.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>'+label
    b.onclick=()=>{
     const input=stack.querySelector('[data-composer-input][contenteditable=true]')
     if(!input)return
     input.focus()
     // Let the native Lexical editor update its own draft and undo history.
     // A synthetic paste carries only this template, leaving the OS clipboard intact.
     window.getSelection().modify('move','forward','documentboundary')
     requestAnimationFrame(()=>{
      if(!input.isConnected||document.activeElement!==input)return
      const data=new DataTransfer()
      data.setData('text/plain',(input.innerText.trim()?'\n\n':'')+prompt)
      input.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}))
     })
    }
    row.append(b)
   }
   stack.append(row)
  }
  const ready=!!stack.querySelector('[data-composer-input][contenteditable=true]')
  for(const b of stack.querySelectorAll('.vlr-actions button'))b.disabled=!ready
 }
 // The native dock owns all measurements and interactive detail panels.
 // Fill only absent readings, including the empty composer on first launch.
 function statsRow(){
  const en=english(),lang=en?'en':'ru'
  for(const dock of document.querySelectorAll('[data-slot="conversation.composer.bar"] [data-composer-dock]')){
   let empty=dock.querySelector(':scope > .vlr-stat-empty')
   if(empty?.lang===lang)continue
   if(!empty){empty=document.createElement('span');empty.className='vlr-stat-empty';dock.append(empty)}
   empty.lang=lang
   empty.title=en?'Figures appear as the model reports usage.':'Показатели появятся, когда модель вернёт статистику.'
   const rows=[
    ['activity','M3 18a10 10 0 1 1 18 0M12 13l5-6M13 13a1 1 0 1 1-2 0 1 1 0 1 1 2 0',en?'Turns: —, steps: —  ·  — tok/s':'Ходов: —, шагов: —  ·  — ток/с'],
    ['usage','M20 5c0 4-16 4-16 0s16-4 16 0v14c0 4-16 4-16 0V5m0 7c0 4 16 4 16 0',en?'— tokens  ·  Cache hit: —':'— токенов  ·  Попадание в кэш: —'],
    ['context','M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9',en?'Context: —':'Контекст: —']
   ]
   empty.replaceChildren(...rows.map(([id,path,label])=>{
    const item=document.createElement('span')
    item.className='vlr-stat-'+id
    item.innerHTML='<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="'+path+'"/></svg>'
    item.append(label)
    return item
   }))
  }
 }
 function mount(){
  const hint=document.querySelector('[data-dsh-boot-spinner] + *')
  if(startupLanguage==='ru'&&hint?.textContent==='Loading plugins…')hint.textContent='Загружаем плагины…'
  welcome()
  statsRow()
  veloraiSettings(english(),profile,signed,()=>ipcRenderer.send('velorai:menu',english()?'en':'ru'),catalog)
  const slot=document.querySelector('[data-slot="sidebar.settings"]')
  if(!slot)return
  if(!document.getElementById('vlr-account')){
   const button=document.createElement('button')
   button.id='vlr-account';button.type='button'
   button.addEventListener('click',e=>{if(e.isTrusted)ipcRenderer.send('velorai:menu',english()?'en':'ru')})
   slot.before(button)
  }
  const account=document.getElementById('vlr-account'),lang=english()?'en':'ru'
  if(account.lang!==lang){
   account.lang=lang
   ipcRenderer.send('velorai:language',lang)
  }
  renderProfile(account,profile,signed,english())
  const check=[...document.querySelectorAll('[role="dialog"] button,dialog button')].find(x=>x.textContent.trim()==='Включить полный доступ')
  const box=check?.closest('[role="dialog"],dialog')
  if(box&&!box.querySelector('.vlr-scope')){
   const title=[...box.querySelectorAll('*')].find(x=>x.textContent.trim()==='Включить полный доступ?')
   if(title){const note=document.createElement('p');note.className='vlr-scope';note.textContent='Разрешение сохранится для этого чата после перезапуска. Сменить права можно под полем сообщения.';title.after(note)}
  }
 }
 window.addEventListener('DOMContentLoaded',()=>{
  const status=value=>{revision++;signed=value;profile=null;mount()}
  const update=value=>{if(value){revision++;profile=value;signed=value.signed;mount()}}
  async function read(){
   const n=revision
   try{const value=await ipcRenderer.invoke('velorai:profile');if(n===revision)update(value)}
   catch{if(n===revision)update({...profile,signed,stale:true})}
  }
  ipcRenderer.on('velorai:signed',(_,value)=>status(value))
  ipcRenderer.on('velorai:profile',(_,value)=>update(value))
  ipcRenderer.invoke('velorai:state').then(value=>{if(!revision){signed=value;mount()}}).catch(()=>{})
  read()
  ipcRenderer.invoke('velorai:startup-language').then(lang=>{startupLanguage=lang;mount()}).catch(()=>{})
  ipcRenderer.invoke('velorai:catalog').then(rows=>{catalog=rows;mount()}).catch(()=>{})
  window.addEventListener('focus',read)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)read()})
  setInterval(()=>{if(!document.hidden)read()},45000)
  let scheduled=false
  new MutationObserver(()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;mount()})}}).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['lang']})
  mount()
 })
})()
