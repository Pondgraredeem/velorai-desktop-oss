const $=s=>document.querySelector(s)
const icons={next:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',open:'M6 18 18 6M7 6h11v11',globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2q-9 10 0 20 9-10 0-20Z',route:'M5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm14 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 6h9a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h9',shield:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6L12 2Zm-4 10 3 3 5-6'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>'
const words={
 ru:{titles:['Выбери язык','Выбери соединение','Войди в Velorai'],intro:['На этом языке откроется приложение. Изменить его можно в настройках.','Сейчас доступно обычное подключение к Velorai.','Подтверди вход в браузере. После этого рабочая область откроется автоматически.'],step:n=>'Шаг '+n+' из 3',next:'Продолжить',back:'Назад',direct:'Обычное',directHint:'Прямое подключение к Velorai',russia:'Для России',regionHint:'Отдельный маршрут для пользователей из РФ',soon:'Скоро',login:'Войти через браузер',info:'Пароль вводится только на velorai.lol. Копировать API-ключ не нужно.',signed:'Ты уже вошёл в Velorai.',launch:'Открыть Velorai',wait:'Открываем браузер…',check:'Сверь код с кодом в браузере и подтверди вход',again:'Открыть браузер ещё раз',loading:'Открываем рабочую область…',retry:'Попробовать снова',expired:'Код истёк. Запроси новый код.',denied:'Вход отклонён. Можно попробовать снова.',network:'Не удалось завершить вход. Проверь интернет и попробуй ещё раз.',storage:'Не удалось сохранить ключ входа в системном хранилище.',settings:'Не удалось сохранить настройки Harness. Проверь файл cordis.patch.yml.'},
 en:{titles:['Choose your language','Choose a connection','Sign in to Velorai'],intro:['You can change the app language later in Settings.','The standard connection is currently available.','Confirm sign-in in your browser. Your workspace will open automatically.'],step:n=>'Step '+n+' of 3',next:'Continue',back:'Back',direct:'Standard',directHint:'Connect directly to Velorai',russia:'For Russia',regionHint:'A separate route for users in Russia',soon:'Coming soon',login:'Sign in with browser',info:'Enter your password only on velorai.lol. No API key to copy.',signed:'You’re already signed in to Velorai.',launch:'Open Velorai',wait:'Opening your browser…',check:'Match this code in your browser before approving',again:'Open browser again',loading:'Opening your workspace…',retry:'Try again',expired:'This code expired. Request a new code.',denied:'Sign-in was declined. You can try again.',network:'Could not complete sign-in. Check your connection and try again.',storage:'Could not save your sign-in key in system storage.',settings:'Could not save Harness settings. Check cordis.patch.yml.'}
}
Object.assign(words.ru,{limit:'Слишком много попыток. Подожди немного и попробуй снова.',devices:'Достигнут лимит устройств. Отключи ненужное устройство в кабинете Velorai и повтори вход.'})
Object.assign(words.en,{limit:'Too many attempts. Wait a moment and try again.',devices:'Device limit reached. Remove an unused device in your Velorai dashboard and try again.'})
let state,busy=false,code='',error='',serial=0,loading=false
const next=$('#next'),back=$('#back'),statusBox=$('#status')
function option(id,glyph,label,hint,selected,disabled=false){
 return '<button class="option" id="'+id+'" aria-pressed="'+selected+'" '+(disabled?'disabled':'')+'><span class="glyph">'+glyph+'</span><span class="copy">'+label+(hint?'<small>'+hint+'</small>':'')+'</span>'+(disabled?'<span class="badge">'+words[state.lang].soon+'</span>':'<span class="dot"></span>')+'</button>'
}
function draw(focus=false){
 const {lang,step,signed}=state,t=words[lang]
 document.documentElement.lang=lang
 $('main').hidden=false
 $('#count').textContent=t.step(step)
 document.querySelectorAll('i').forEach((el,i)=>el.classList.toggle('on',i<step))
 $('h1').textContent=t.titles[step-1]
 $('#intro').textContent=step===3&&signed?t.signed:t.intro[step-1]
 $('#options').innerHTML=step===1?option('en','EN','English','',lang==='en')+option('ru','RU','Русский','',lang==='ru'):
 step===2?option('direct',icon('globe'),t.direct,t.directHint,true)+option('regional',icon('route'),t.russia,t.regionHint,false,true):
 signed?'':'<div class="info">'+icon('shield')+'<span>'+t.info+'</span></div>'
 if(step===1)for(const id of ['ru','en'])$('#'+id).onclick=()=>{state.lang=id;draw();$('#'+id).focus()}
 back.hidden=step===1||loading
 back.innerHTML=icon('back')+t.back
 next.disabled=loading||(busy&&!code)
 next.innerHTML=loading?t.loading:step<3?t.next+icon('next'):signed?t.launch+icon('next'):busy&&!code?t.wait:(error?t.retry:code?t.again:t.login)+icon('open')
 statusBox.className=error?'error':''
 statusBox.textContent=error?t[error]||t.network:code&&!loading?t.check:''
 if(code&&!loading){const el=document.createElement('code');el.textContent=code;statusBox.append(el)}
 if(focus)$('h1').focus()
}
welcome.onCode(value=>{if(busy){code=value;draw()}})
async function move(action,value){
 const n=++serial
 error='';code='';busy=action==='login';draw()
 try{
  const result=await welcome.send(action,value)
  if(n!==serial)return
  if(result.error)error=result.error
  else if(result.ok)loading=true
  else state=result
 }catch{if(n===serial)error=action==='login'?'network':'settings'}
 if(n===serial){busy=false;draw(true)}
}
back.onclick=()=>move('back')
next.onclick=()=>{
 if(code)return welcome.send('reopen').catch(()=>{statusBox.textContent=words[state.lang].network})
 if(!busy&&!loading)move(['','language','connection','login'][state.step],state.step===1?state.lang:'direct')
}
landscape($('canvas'))
welcome.send('state').then(s=>{state=s;draw(true)})
