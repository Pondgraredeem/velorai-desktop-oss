// Enhance the native settings shell without replacing its forms or event handlers.
function veloraiSettings(en,profile,signed,accountMenu,catalog) {
 const panel=document.querySelector('[data-shortcut-modal="settings"]')
 if(!panel)return
 const label=(ru,english)=>en?english:ru
 const nav=panel.querySelector('nav')
 if(nav){
  let account=nav.querySelector('.vlr-settings-account')
  if(!account){
   account=document.createElement('button')
   account.type='button';account.className='vlr-settings-account'
   account.innerHTML='<strong></strong><span></span>'
   account.setAttribute('aria-haspopup','menu')
   nav.append(account)
  }
  account.onclick=e=>{if(e.isTrusted)accountMenu()}
  const name=profile?.data?.username||'Velorai'
  const action=signed?label('Меню аккаунта','Account menu'):label('Войти в Velorai','Sign in to Velorai')
  if(account.firstChild.textContent!==name)account.firstChild.textContent=name
  if(account.lastChild.textContent!==action)account.lastChild.textContent=action
 }
 const general=panel.querySelector('[data-slot="settings.general.group"]')?.closest('section')?.parentElement
 if(general){
  let search=general.querySelector('.vlr-filter')
  if(!search){
   search=document.createElement('div');search.className='vlr-filter'
   search.innerHTML='<input type="search" autocomplete="off" spellcheck="false"><span role="status" hidden></span>'
   general.querySelector('h2').after(search)
   search.oninput=()=>filterSettings(general,search)
   search.onkeydown=e=>{
    if(e.key==='Escape'&&search.firstChild.value){
     e.stopPropagation();e.preventDefault();search.firstChild.value='';filterSettings(general,search)
    }
   }
  }
  const hint=label('Поиск в общих настройках','Search general settings')
  if(search.firstChild.placeholder!==hint){
   search.firstChild.placeholder=hint;search.firstChild.setAttribute('aria-label',hint)
   search.lastChild.textContent=label('Ничего не найдено. Попробуйте другой запрос.','No matches. Try another search.')
  }
  filterSettings(general,search)
 }
 const list=panel.querySelector('[data-vlr-provider="velorai"]')?.parentElement
 if(list){
  const managed=list.querySelector('[data-vlr-provider="velorai"]')
  const lang=en?'en':'ru'
  if(catalog.length&&managed.querySelector('.vlr-catalog')?.lang!==lang){
   managed.querySelector('.vlr-catalog')?.remove()
   const table=document.createElement('div')
   table.className='vlr-catalog';table.lang=lang
   for(const model of catalog){
    const row=document.createElement('div')
    const title=document.createElement('span'),meta=document.createElement('small')
    title.textContent=model.name
    const context=new Intl.NumberFormat(en?'en-US':'ru-RU').format(model.context)
    meta.textContent=(model.images?label('Текст и изображения','Text and images'):label('Текст','Text'))+' · '+context
    meta.title=label('Контекст в токенах','Context in tokens')
    row.title=model.id
    row.append(title,meta);table.append(row)
   }
   managed.append(table)
  }
  let toggle=list.parentElement.querySelector('.vlr-other-provider')
  const optional=list.querySelector('[data-vlr-optional="true"]')
  if(optional&&!toggle){
   toggle=document.createElement('button');toggle.type='button';toggle.className='vlr-other-provider'
   toggle.onclick=()=>{list.classList.toggle('vlr-expanded');sync()}
   list.after(toggle)
  }
  function sync(){
   if(!toggle)return
   const expanded=list.classList.contains('vlr-expanded')
   toggle.hidden=!list.querySelector('[data-vlr-optional="true"]')
   toggle.setAttribute('aria-expanded',String(expanded))
   const text=expanded?label('Скрыть прямое подключение','Hide direct connection'):label('Подключить DeepSeek по своему ключу','Connect DeepSeek with your own key')
   if(toggle.textContent!==text)toggle.textContent=text
   list.classList.toggle('vlr-folded',!expanded)
  }
  sync()
 }
}
function filterSettings(general,search){
 const words=search.firstChild.value.trim().toLowerCase().replaceAll('ё','е').split(/\s+/).filter(Boolean)
 let count=0
 for(const group of general.querySelectorAll(':scope > section')){
  const heading=group.querySelector('h3')?.textContent||''
  let hits=0
  for(const row of group.querySelectorAll('[data-slot$=".item"] > [data-slot-item]')){
   const text=(heading+' '+row.textContent).toLowerCase().replaceAll('ё','е')
   const match=words.every(word=>text.includes(word))
   row.classList.toggle('vlr-filtered',!match)
   if(match&&row.childElementCount)hits++
  }
  group.classList.toggle('vlr-filtered',!!words.length&&!hits)
  count+=hits
 }
 search.lastChild.hidden=!words.length||count>0
}
