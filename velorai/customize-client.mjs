import fs from 'node:fs'
import {installMcpUI} from './mcp-ui.mjs'

// Keep dictionaries and provider IDs intact. Only the language picker is restricted.
export function customizeClient() {
 installMcpUI()
 const edit=(pkg,changes)=>{
  const file='node_modules/@deepseek-ai/dsh-client-'+pkg+'/lib/client.js'
  let code=fs.readFileSync(file,'utf8')
  for(const [from,to,required] of changes){
   if(code.includes(to)&&!code.includes(from))continue
   if(required&&!code.includes(from)&&!code.includes(to))throw Error('Review '+pkg+' integration: '+from)
   if(to.includes(from)&&code.includes(to))continue
   code=code.replaceAll(from,to)
  }
  fs.writeFileSync(file,code)
 }
 edit('ui-plugin-manager',[['panel:`Плагины`','panel:`Плагины и MCP`'],['panel:`Plugins`','panel:`Plugins & MCP`'],['settingsEntry:`Плагины`','settingsEntry:`Плагины и MCP`'],['settingsEntry:`Plugins`','settingsEntry:`Plugins & MCP`']])
 edit('ui-schedule',[
  ['Задачи автоматизации поиска','Поиск задач'],['"new.action":`Новый`','"new.action":`Создать задачу`'],
  ['"status.active":`Включено`','"status.active":`Активна`'],['Обзор issues','Разбор задач GitHub'],
  ['Делит новые issues на баги, пожелания и вопросы и выделяет дубликаты и те, на которые нужно ответить.','Группирует задачи GitHub по типу, находит дубликаты и отмечает вопросы без ответа.'],
  ['При выходе новой версии DSH проверяет, нужно ли изменить установленные и созданные вами плагины.','Проверяет совместимость ваших плагинов с новой версией движка.']
 ])
 edit('ui-sidebar-right',[['"dock.splitPane":`Сплит`','"dock.splitPane":`Разделить панель`'],['Добавить левый сплит','Открыть слева'],['Добавить правое разделение','Открыть справа'],['Добавить верхнее разделение','Открыть сверху'],['Добавить нижний разрез','Открыть снизу']])
 edit('locale',[['snapshot.locales.map(l=>({id:l.id,label:l.label}))','snapshot.locales.filter(l=>["ru","en"].includes(l.id)).sort((a,b)=>Number(b.id==="ru")-Number(a.id==="ru")).map(l=>({id:l.id,label:l.label}))',true]])
 edit('ui-settings-general',[
  ['const channelBridge=carrier?.protocolVersion===1?carrier.updates?.channels:void 0','const channelBridge=void 0',true],
  ['Версия и обновления','О программе'],['Version and updates','About'],
  ['Текущая версия: {version}.','Velorai Desktop · {version}'],['Current version: {version}','Velorai Desktop · {version}'],
  ['Открыть файл конфигурации','Файл настроек'],['Показать представление кодирования','Инструменты разработки']
 ])
 edit('ui-settings-models',[['row.entry.provider==="deepseek"?"true":undefined,className:','row.entry.provider==="deepseek-official"?"true":undefined,className:'],
  ['Введите ключи API, чтобы использовать модели следующих поставщиков.','Модели Velorai доступны после входа в аккаунт. Выберите модель под полем сообщения. Отдельный ключ нужен только для прямого подключения другого сервиса.'],
  ['Enter your API keys to use models from the following providers.','Sign in to Velorai and select a model below the message box. A separate API key is only needed for a direct connection to another service.'],
  ['children:configured.map(row=>{const target=targetOf(row)','children:[...configured].sort((a,b)=>Number(b.entry.provider==="velorai")-Number(a.entry.provider==="velorai")).map(row=>{const target=targetOf(row)',true],
  ['className:`${ModelsSection_module_css_default[`rowCard`]}','"data-vlr-provider":row.entry.provider,"data-vlr-optional":credentialMissing&&!open&&!row.entry.error&&row.entry.provider==="deepseek-official"?"true":undefined,className:`${ModelsSection_module_css_default[`rowCard`]}',true],
  ['row.entry.declared===true?(0,react_jsx_runtime.jsx)(`span`,{className:ModelsSection_module_css_default[`rowTag`]','row.entry.provider!=="velorai"&&row.entry.declared===true?(0,react_jsx_runtime.jsx)(`span`,{className:ModelsSection_module_css_default[`rowTag`]',true],
  ['Добавить поставщика моделей','Подключить другой сервис']
 ])
 edit('ui-settings-session-log',[
  ['Загрузить журнал сеансов при использовании официальной модели API','Отправлять журналы чатов в DeepSeek'],
  ['Помогите улучшить модели и продукты DeepSeek.','Только для прямого подключения к API DeepSeek. На запросы через Velorai эта настройка не влияет.'],
  ['Upload session log when using the official model API','Share chat logs with DeepSeek'],
  ['Help improve DeepSeek models and products.','Applies to the direct DeepSeek API connection. This setting does not affect requests through Velorai.']
 ])
 edit('ui-action-cards',[
  ['Показывает карточки рекомендаций под ответом с учетом ваших индивидуальных потребностей в DSH','Предлагать следующие действия под ответом.'],
  ['Shows recommendation cards below the answer for what you want from DSH','Suggest next steps below a reply.']
 ])
 edit('ui-shortcuts',[['Редактировать ярлыки','Настроить клавиши'],['Просмотр и редактирование доступных ярлыков и действий ввода','Настройте сочетания клавиш для чата и приложения.'],['Поиск ярлыков','Найти сочетание']])
 edit('ui-theme',[['Влияет только на содержание разговора','Размер текста в чате'],['"appearance.system":`Система`','"appearance.system":`Как в системе`']])
 edit('ui-permission-presets',[['Разрешение сеанса по умолчанию','Доступ в новых чатах'],['Выберите режим разрешений по умолчанию для новых сеансов','Определяет, какие действия агент может выполнять без подтверждения.']])
 for(const pkg of ['ui-workspace','ui-sidebar'])edit(pkg,[
  ['Новая сессия','Новый чат'],['`New Session`','`New chat`'],['`New session`','`New chat`'],['New session in {name}','New chat in {name}'],
  ['Рабочие пространства','Проекты'],['Сеансов пока нет','Здесь появятся ваши чаты'],['Фильтровать сеансы','Поиск по чатам'],['Архивировать все сеансы','Архивировать все чаты']
 ])

 edit('ui-chat',[
  ['Производительность и использование','Статистика под полем ввода'],
  ['Выберите, какой объем информации о производительности и использовании показывать','В подробном режиме видны ходы, шаги, скорость, расход токенов и попадания в кэш.'],
  ['Открыть ссылки на чат в','Где открывать ссылки'],
  ['Выберите, где открывать веб-ссылки','Для ссылок из сообщений агента.'],
  ['Выберите, насколько подробно следует отображать вызовы инструментов.','Сколько информации показывать о действиях агента.'],
  ['Выберите, когда автоматически сворачивать сведения о работе','Уже выполненные шаги можно раскрыть в чате.']
 ])
 edit('ui-conversation',[
  ['Отправлять поведение во время занятости','Отправка во время ответа'],
  ['Что делают кнопки «Ввод» и «Отправить» во время работы агента; Cmd/Ctrl+Enter использует другое поведение.','Выберите действие для Enter, пока агент работает. Ctrl+Enter или ⌘+Enter выполняет второе действие.']
 ])
 edit('ui-settings-general',[['Показывает траекторию, различия в коде и все настройки агента.','Показывать шаги агента, изменения кода и дополнительные режимы работы.']])
 edit('ui-agent-preset',[
  ['Выбирайте инструменты агента и то, как они работают. Используйте стандартный режим для повседневных задач или режим Creator, чтобы расширить возможности DSH.','Выберите режим для новых чатов. В отдельном чате его можно сменить над полем ввода.'],
  ['Choose the agent’s tools and how it works. Use Standard mode for everyday tasks, or Creator mode to add capabilities to DSH.','Choose a default for new chats. You can switch modes above the message box.'],
  ['Новая задача по умолчанию','По умолчанию'],
  ['Установить в качестве новой задачи по умолчанию','Использовать в новых чатах'],
  ['Позвольте агенту помочь мне создать пресет','Создать свой режим с помощью агента'],
  ['Работайте с кодом, файлами и информацией. Подходит для большинства задач, с поиском, редактированием, командами терминала и другими инструментами, доступными по мере необходимости.','Для повседневной работы. Агент ищет по проекту, редактирует файлы и выполняет команды в терминале.'],
  ['Включает все возможности стандартного режима. Лучше подходит для задач, которые вызывают инструменты в пакетном режиме, а затем фильтруют, организуют, дедуплицируют, подсчитывают или суммируют результаты.','Для обработки большого числа результатов. Агент группирует вызовы инструментов, фильтрует данные и подводит итоги.'],
  ['Агент использует терминал и чтение изображений со сжатием контекста. Полезно для тестирования и сравнения его базовой производительности.','Терминал и просмотр изображений. Подходит для простых задач и проверки модели с минимумом инструментов.'],
  ['Настройте DSH через разговор. Позвольте агенту писать плагины, которые добавляют функции или пользовательский интерфейс, или комбинируйте инструменты и подсказки для создания собственного режима.','Опишите, что хотите добавить в Velorai. Агент поможет создать плагин или собрать режим из инструментов и инструкций.']
 ])
 // Replace standalone brand mentions in display copy only. Leave CLI names,
 // environment variables, URLs, file paths and protocol identifiers alone.
 for(const pkg of ['ui-agent-preset','ui-chat','ui-conversation','ui-connectors','ui-creation-recommendations','ui-plugin-manager','ui-plugin-market','ui-remote-connection','locale']){
  const f='node_modules/@deepseek-ai/dsh-client-'+pkg+'/lib/client.js'
  if(!fs.existsSync(f))continue
  const old=fs.readFileSync(f,'utf8')
  const next=old.replace(/\x60([^\x60\n]{1,1800})\x60/g,(whole,copy)=>
   /[a-zа-яё]{2,} /i.test(copy)&&!/[\$\{\}].*=>|https?:|[\\/]|@deepseek-ai|DSH[_-]/.test(copy)
    ?whole.replace(/\bDSH\b/g,'Velorai'):whole)
  if(old!==next)fs.writeFileSync(f,next)
 }
}
