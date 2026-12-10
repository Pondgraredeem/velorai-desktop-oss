// Render account data as text only. No credentials, HTML or external images.
function renderProfile(button,profile,signed,en){
 const signature=JSON.stringify([profile,signed,en])
 if(button.__veloraiView===signature)return
 button.__veloraiView=signature
 const data=profile?.data,plan=data?.plan
 const fmt=new Intl.NumberFormat(en?'en-US':'ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})
 const money=n=>'$'+fmt.format(n)
 const label=(ru,english)=>en?english:ru
 const line=(parent,cls,text)=>{
  const el=document.createElement('span');el.className='vlr-'+cls
  if(text!==undefined)el.textContent=text
  parent.append(el);return el
 }
 button.replaceChildren()
 const head=line(button,'head')
 line(head,'avatar',data?Array.from(data.username)[0].toUpperCase():'V')
 line(head,'name',data?.username||'Velorai')
 line(head,'more','···')
 const details=line(button,'details')
 const hints=[]
 if(data){
  const cash=line(details,'line')
  line(cash,'muted',label('Баланс','Balance'))
  line(cash,'money',money(data.balance))
  if(data.available!==data.balance){
   const free=line(details,'line')
   line(free,'muted',label('Доступно','Available'))
   line(free,'money',money(data.available))
  }
  if(plan){
   const sub=line(details,'line')
   line(sub,'plan',plan.name)
   line(sub,'amount',label('Осталось ','Left ')+money(plan.available)+' / '+money(plan.credits))
   const pct=plan.credits>0?Math.min(100,Math.max(0,100*plan.available/plan.credits)):0
   const track=line(details,'track')
   const fill=line(track,'fill');fill.style.width=pct+'%'
   track.setAttribute('aria-hidden','true')
   hints.push(label('Остаток подписки','Plan remaining')+' '+money(plan.available)+' ('+Math.round(pct)+'%)')
   if(plan.endsAt&&Number.isFinite(Date.parse(plan.endsAt)))hints.push(label('До ','Until ')+new Date(plan.endsAt).toLocaleString(en?'en-US':'ru-RU'))
  }else line(details,'muted',label('Без подписки','No subscription'))
 }
 if(!signed)line(details,'hint',label('Войти в Velorai','Sign in to Velorai'))
 else if(profile?.stale)line(details,'hint',data?label('Данные устарели','Out of date'):label('Баланс недоступен','Balance unavailable'))
 else if(!data)line(details,'muted',label('Обновляем баланс…','Loading balance…'))
 if(profile?.asOf)hints.push(label('Обновлено ','Updated ')+new Date(profile.asOf).toLocaleTimeString(en?'en-US':'ru-RU'))
 const description=[data?.username||'Velorai',details.innerText,...hints,label('Открыть меню аккаунта','Open account menu')].filter(Boolean).join('\n')
 button.title=description
 button.setAttribute('aria-label',description)
 button.setAttribute('aria-haspopup','menu')
}
