'use strict';
const $=q=>document.querySelector(q);
const $$=q=>Array.from(document.querySelectorAll(q));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(t,dateStyle='full')=>{
 const d=new Date(t), now=new Date();
 const time=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
 const md=(d.getFullYear()!==now.getFullYear()?d.getFullYear()+' 年 ':'')+(d.getMonth()+1)+' 月 '+d.getDate()+' 日';
 return dateStyle==='day'?md+'  星期'+'日一二三四五六'[d.getDay()]: (dateStyle==='compact'&&d.toDateString()===now.toDateString()?'今天':md)+' '+time;
};
function localTime(t){
 if(!t)return '';
 const d=new Date(t);return new Date(t-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
const showIcon=(name,theme='jade',size=21)=>'<span class="tile '+theme+'">'+ic(name,size)+'</span>';
const button=(act,label,icon='',cl='secondary',id='',extra='')=>'<button class="btn '+cl+'" type="button" data-do="'+act+'" data-id="'+esc(id)+'" '+extra+'>'+(icon?ic(icon,17):'')+esc(label)+'</button>';
const mini=(act,title,name,id='')=>'<button class="square" type="button" title="'+esc(title)+'" aria-label="'+esc(title)+'" data-do="'+act+'" data-id="'+esc(id)+'">'+ic(name)+'</button>';
const arrow=(act,str,id='',cl='')=>'<button type="button" data-do="'+act+'" data-id="'+esc(id)+'" class="link '+cl+'">'+esc(str)+ic('next',15)+'</button>';
const statusPill=st=>'<span class="pill '+st+'"><i></i>'+esc(LABELS[st]||st)+'</span>';
const empty=(name,title,text,act='')=>'<div class="empty">'+showIcon(name)+'<h3>'+esc(title)+'</h3><p>'+esc(text)+'</p>'+act+'</div>';
const bridge=window.chrome?.webview;
const pendingCalls=new Map();let serial=0;
function call(cmd,data={}){
 return new Promise((resolve,reject)=>{
  if(!bridge){reject(Error('请在应时桌面版中打开。'));return;}
  const id=++serial;
  const timer=setTimeout(()=>{pendingCalls.delete(id);reject(Error('等待时间较长，请稍后重试。'))},cmd==='analyze'?240000:120000);
  pendingCalls.set(id,{resolve,reject,timer});bridge.postMessage({id,cmd,...data});
 });
}
let info={}, state=defaults(), page='home', tab='ready', filter='all', term='', source='', draft='', result=null, ready=false;
let modal=null, editing=null, trial=null, dialogBack=null, loading=0, historyText='', restoring=null, queuedCapture=null;
let processing=0, pipeline=Promise.resolve(), writing=Promise.resolve(), revision=0, savedRev=0, saveProblem=false, undoVersion=0;
const findItem=id=>state.items.find(t=>t.id===id);
const getMsg=id=>state.messages.find(t=>t.id===id);
function tell(message,action,callback,problem=false){
 const host=$('#dialog').open?($('#dialog .dialog-toasts')||$('#dialog').appendChild(Object.assign(document.createElement('div'),{className:'dialog-toasts'}))):$('#toasts');
 if(!action||!callback)for(const child of [...host.children])if(!child.querySelector('button'))child.remove();
 const el=document.createElement('div');el.className='toast'+(problem?' warning':'');
 el.innerHTML=ic(problem?'help':'check',17)+'<span>'+esc(message)+'</span>';
 if(action){let b=document.createElement('button');b.textContent=action;b.onclick=()=>{el.remove();callback?.()};el.append(b);}
 host.append(el);while(host.childElementCount>1)host.firstElementChild.remove();
 setTimeout(()=>el.remove(),problem||action?7500:3300);
}
function fail(e){tell(e?.message||String(e),null,null,true)}
window.addEventListener('unhandledrejection',e=>{e.preventDefault();fail(e.reason)});
function persist(){
 if(!ready)return Promise.resolve();
 const txt=JSON.stringify(state),n=++revision;
 writing=writing.catch(()=>{}).then(async()=>{
  await call('save',{text:txt});savedRev=n;
  if(saveProblem){saveProblem=false;renderNav();}
 }).catch(err=>{
  saveProblem=true;renderNav();tell(err.message,'重试',persist,true);
 });
 return writing;
}
function backupUndo(note,perform){
 const before=JSON.stringify(state);
 perform();const oldVersion=++undoVersion;persist();const k=revision;draw();
 tell(note,'撤销',()=>{
  if(oldVersion!==undoVersion||k!==revision){tell('数据已更新，无法撤销这次操作。');return;}
  state=JSON.parse(before);persist();draw();
 });
}
function readDraft(){
 const box=$('#draft');if(box)draft=box.value;
}
function go(where){
 page=where;filter='all';term='';historyText='';draw(true);
}
function renderNav(){
 const count=state.items.filter(t=>t.status==='ready'||t.status==='review').length;
 function nav(target,title,image,badge=''){
  return '<button type="button" title="'+title+'" aria-label="'+title+'" data-do="nav" data-id="'+target+'" class="navline '+(target===page?'current':'')+'" '+(page===target?'aria-current="page"':'')+'>'+ic(image,19)+'<span>'+title+'</span>'+badge+'</button>';
 }
 $('#rail').innerHTML='<button class="logo" aria-label="应时工作台" data-do="nav" data-id="home">'+brand+'<strong>应时</strong></button>'+
  '<button class="add-task" type="button" data-do="new" title="新建提醒 (Ctrl + N)" aria-label="新建提醒">'+ic('plus',18)+'<span>新建提醒</span><kbd aria-hidden="true">Ctrl N</kbd></button>'+
  '<div class="navgroup">'+nav('home','工作台','home',count?'<b>'+count+'</b>':'')+nav('all','提醒库','bell')+nav('history','消息记录','history')+
  nav('inbox','投递箱','inbox',state.prefs.inbox?'<i class="live-dot"></i>':'')+'</div>'+
  '<div class="grow"></div><div class="navgroup"><button type="button" class="navline" title="使用指南" aria-label="使用指南" data-do="guide">'+ic('book',19)+'<span>使用指南</span></button>'+nav('prefs','设置','gear')+'</div>'+
  '<button type="button" class="engine" aria-label="本地模型与隐私" title="本地模型与隐私" data-do="'+(saveProblem?'retry':'privacy')+'"><i class="live-dot '+(saveProblem?'bad':'')+'"></i><span>'+(saveProblem?'保存失败 · 重试':ready?'本地运行':'正在启动')+'</span>'+ic('shield',16)+'</button>';
}
function header(title,meta='',actions=''){
 return '<header><div class="header-title"><h1>'+esc(title)+'</h1>'+(meta?'<span>'+esc(meta)+'</span>':'')+'</div>'+actions+'</header>';
}
function composer(){
 return '<section class="composer" aria-label="分析新消息"><div class="compose-inner">'+
 '<div class="compose-head"><h2>消息分析</h2><span class="input-source">'+(source?esc(source):'')+'</span></div>'+
 '<div class="compose-body"><textarea id="draft" rows="3" maxlength="14000" autocomplete="off" spellcheck="false" aria-label="新消息" placeholder="粘贴消息、会议记录，或将截图拖到这里…">'+esc(draft)+'</textarea>'+mini('clearDraft','清空输入','cross')+'</div>'+
 '<div class="compose-foot"><div class="tools">'+button('pick','导入文件','clip','tool')+'<em></em>'+button('paste','粘贴','clipboard','tool')+'</div>'+
 '<button type="button" class="btn primary analyze" data-do="analyze" aria-keyshortcuts="Control+Enter" title="Ctrl + Enter">'+(processing?'<i class="spin"></i>分析中':'分析消息')+'</button></div></div></section>';
}
function examples(){
 return '<section class="starter"><div class="section-title"><h2>提醒示例</h2>'+arrow('guide','使用指南')+'</div>'+
 '<div class="sample-list">'+EXAMPLES.map((x,i)=>
 '<button class="sample" type="button" data-do="trial" data-id="'+i+'">'+showIcon(x.icon,x.color)+
 '<span class="sample-desc"><span>'+esc(x.when)+'</span>'+ic('arrow',16)+'<b>'+esc(x.action)+'</b></span><span class="sample-cta">试一试 '+ic('next',15)+'</span></button>').join('')+'</div></section>';
}
function brief(){
 if(!result)return '';
 const {message:m,triggered,ideas=[],empty:noCues}=result;
 const matches=msgSummary(m.hits),quiet=matches.length===0;
 const top=m.hits[0];let title=quiet?(noCues?'还没有等待中的提醒':'暂时没有触发提醒'):'发现 '+matches.length+' 条相关提醒';
 if(!quiet&&!triggered.length)title='相关提醒已在待确认中';
 let why=quiet?(noCues?'可以把这条消息设为条件，等类似的消息再次出现。':top?.why||'没有找到对应的条件，已有提醒会继续等待。'):(matches.some(x=>x.previous)?'检测到前后不一致，已移入待确认。':('已放入'+(matches.some(x=>x.state==='ready')?(matches.some(x=>x.state==='review')?'待处理和待确认':'待处理'):'待确认')+'。可点开提醒查看原文。'));
 if(ideas.length&&quiet){title='发现 '+ideas.length+' 条可以保存的约定';why='核对条件和行动后，才会开始等待。';}
 return '<div class="notice '+(quiet&&!ideas.length?'muted':'')+'"><div class="notice-line">'+ic(quiet?'time':'spark',19)+'<div class="grow"><b>'+esc(title)+'</b><span>'+esc(why)+'</span></div>'+arrow('receipt','查看结果')+mini('closeInputResult','关闭','cross')+'</div>'+
 (ideas.length?'<button type="button" class="idea" data-do="takeIdea">'+ic('plus',15)+(ideas.length===1?'建为提醒 · '+esc(ideas[0].action):'查看并选择 '+ideas.length+' 条提醒')+ic('next',14)+'</button>':'')+'</div>';
}
function listBar(){
 const visible=state.items.filter(t=>!['paused','done'].includes(t.status));
 const choices=['ready','review','waiting']; const tally=k=>visible.filter(t=>sectionOf(t)===k).length;
 return '<section class="work-list"><div class="section-title"><div class="tabs">'+choices.map(k=>'<button class="tab '+(tab===k?'sel':'')+'" data-do="tab" data-id="'+k+'">'+LABELS[k]+'<b>'+tally(k)+'</b></button>').join('')+'</div>'+arrow('nav','全部提醒','all')+'</div>'+
 (tally(tab)?'<div class="records">'+visible.filter(t=>sectionOf(t)===tab).sort((a,b)=>b.changed-a.changed).map(t=>row(t)).join('')+'</div>':
 tab==='ready'?empty('check','眼下没有待办',tally('waiting')?'有新消息时，分析一下就能检查正在等待的提醒。':'先记下一件要等条件满足后才做的事。',tally('waiting')?arrow('tab','查看等待中的提醒','waiting'):button('new','新建提醒','plus')):
 tab==='review'?empty('eye','没有待确认的消息','含义相近、证据不足的消息会放在这里，由你判断。'):
 empty('time','没有正在等待的提醒','为未来的一件事设定触发条件。',button('new','新建提醒','plus')))+'</section>';
}
function row(t,library=false){
 const [symbolName,theme]=symbol(t);
 const activeHit=['ready','review'].includes(t.status);
 const details=activeHit&&t.hit?'<div class="detail-quote">'+(t.hit.state==='time'?ic('clock',15)+'到了兜底时间，请检查进展':ic('chat',15)+'<span>'+(t.hit.previous?'可能有更正 · ':'')+esc(t.hit.evidence)+'</span>')+'</div>':'';
 const ctl=library?statusPill(t.status)+ic('next',16):t.status==='ready'?button('complete','完成','check','secondary small',t.id):
 t.status==='review'?button('inspect','核实消息','eye','secondary small',t.id):t.status==='sleep'?'<span class="tiny">'+fmt(t.snoozed,'compact')+' 再提醒</span>'+ic('next',17):ic('next',17);
 return '<article class="record '+t.status+'" data-do="inspect" data-id="'+t.id+'" tabindex="0" role="button" aria-label="查看提醒 '+esc(t.action)+'">'+showIcon(symbolName,theme)+'<div class="record-title"><h3>'+esc(t.action)+(t.repeat?ic('repeat',14):'')+'</h3>'+
 '<p>当'+esc(t.when.replace(/了$/,''))+'时'+(t.anchor?' · '+esc(t.anchor):'')+(t.deadline&&active(t)?' · '+fmt(t.deadline,'compact')+' 检查':'')+'</p>'+details+'</div><div class="row-end">'+ctl+'</div></article>';
}
// Use local dates so deadlines stay on the user's calendar day.
const dayKey=t=>localTime(t).slice(0,10);
let pickedDay='',lastToday=dayKey(Date.now());
function planTime(key){
 const start=new Date(key+'T09:00');
 if(start.getTime()<=Date.now()){
  const next=new Date();
  next.setHours(next.getHours()+1,0,0,0);
  return dayKey(next)===key?next.getTime():0;
 }
 return start.getTime();
}
function calendar(){
 const today=dayKey(Date.now()),key=pickedDay||today;
 const date=new Date(key+'T12:00'),year=date.getFullYear(),month=date.getMonth();
 const offset=(new Date(year,month,1).getDay()+6)%7;
 const length=new Date(year,month+1,0).getDate();
 const appointments=state.items.map(t=>({t,time:t.status==='sleep'?t.snoozed:active(t)?t.deadline:0}))
  .filter(a=>a.time).sort((a,b)=>a.time-b.time);
 const byDay=new Map();
 for(const a of appointments){
  const d=dayKey(a.time);
  if(!byDay.has(d))byDay.set(d,[]);
  byDay.get(d).push(a);
 }
 const agenda=byDay.get(key)||[];
 const cells=Array.from({length:length},(_,i)=>{
  const d=dayKey(new Date(year,month,i+1,12)),n=byDay.get(d)?.length||0;
  return '<button type="button" class="day '+(d===today?'today ':'')+(n?'marked':'')+'" aria-label="'+d+'，'+n+' 项" tabindex="'+(d===key?0:-1)+'" aria-pressed="'+(d===key)+'" data-do="day" data-id="'+d+'">'+(i+1)+'</button>';
 }).join('');
 const stamp=planTime(key);
 return '<div class="print"><div class="leaf"><strong>'+String(date.getDate()).padStart(2,'0')+'</strong><span>星期'+'日一二三四五六'[date.getDay()]+'</span></div></div>'+
 '<div class="month-nav"><b>'+year+' 年 '+(month+1)+' 月</b><div class="grow"></div>'+mini('month','上个月','prev','-1')+'<button class="back-today" data-do="day" data-id="'+today+'">今天</button>'+mini('month','下个月','next','1')+'</div>'+
 '<div class="month-grid">'+Array.from('一二三四五六日',v=>'<span>'+v+'</span>').join('')+'<i></i>'.repeat(offset)+cells+'</div>'+
 '<div class="agenda-title"><b>'+(key===today?'今天':(month+1)+' 月 '+date.getDate()+' 日')+'的安排</b><div class="grow"></div>'+
 (stamp>Date.now()?mini('plan','新建提醒，预填当天 '+localTime(stamp).slice(11,16),'plus',key):'')+'</div>'+
 (agenda.length?agenda.map(({t,time})=>'<button class="appointment" data-do="inspect" data-id="'+t.id+'"><time>'+localTime(time).slice(11,16)+'</time><span>'+esc(t.action)+'<small>'+(t.status==='sleep'?'稍后提醒':'兜底检查')+'</small></span></button>').join(''):
 '<p class="no-plans">没有定时安排</p>');
}
function refreshCalendar(focus=false){
 const pane=$('#calendar');
 if(!pane)return;
 pane.innerHTML=calendar();
 if(focus)pane.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
}
function home(){
 return '<div class="desk"><div class="journal">'+header('工作台',fmt(Date.now(),'day'))+composer()+brief()+
 (state.items.length?listBar():examples())+'</div><aside id="calendar" aria-label="定时安排">'+calendar()+'</aside></div>';
}
function searchbar(placeholder,value=''){
 return '<label class="search">'+ic('search',18)+'<input id="search" maxlength="140" placeholder="'+placeholder+'" aria-label="'+placeholder+'" value="'+esc(value)+'"></label>';
}
function libraryRows(){
 const keyword=term.trim().toLowerCase();
 const items=state.items.filter(t=>(filter==='all'||filter===t.status||filter==='waiting'&&t.status==='sleep')&&[t.action,t.when,t.anchor,t.note,t.hit?.evidence,...t.aliases].some(v=>v?.toLowerCase().includes(keyword))).sort((a,b)=>b.changed-a.changed);
 return items.length?'<div class="records">'+items.map(t=>row(t,true)).join('')+'</div>':keyword?empty('search','没找到相关提醒','试试条件、行动或备注中的其他字词。'):empty('bell',filter==='all'?'还没有提醒':'这里还没有提醒','先写下等什么消息，以及到时要做的事。',button('new','新建提醒','plus'));
}
function library(){
 return header('提醒库',state.items.length+' 条提醒')+'<div class="toolbar"><div class="filters">'+['all','waiting','ready','review','paused','done'].map(k=>'<button data-do="filter" data-id="'+k+'" class="'+(filter===k?'selected':'')+'">'+(k==='all'?'全部':LABELS[k])+'</button>').join('')+'</div>'+searchbar('搜索提醒',term)+'</div><div id="rows">'+libraryRows()+'</div>';
}
function historyRows(){
 const needle=historyText.trim().toLowerCase();
 const list=state.messages.filter(m=>(m.source+' '+m.text+' '+m.hits.map(x=>x.action+' '+x.when).join(' ')).toLowerCase().includes(needle));
 if(!list.length)return empty(needle?'search':'history',needle?'没有符合条件的记录':'还没有消息记录',needle?'试试别的字词。':state.prefs.history?'你分析过的消息和当时的判断会保留在这里。':'你已关闭消息记录，新的消息不会保留在这里。',needle?'':button('nav','回工作台','home','secondary','home'));
 return '<div class="history">'+list.map(m=>{
   const hits=msgSummary(m.hits);return '<article role="button" tabindex="0" class="message" data-do="openMessage" data-id="'+m.id+'"><div class="meta">'+ic('chat',16)+'<b>'+esc(m.source)+'</b><span>·</span><span>'+fmt(m.time,'compact')+'</span><div class="grow"></div>'+(hits.length?'<span class="count">'+hits.length+' 条相关提醒</span>':'<span>未触发</span>')+ic('next',17)+'</div><p>'+esc(m.text)+'</p></article>';
 }).join('')+'</div>';
}
function historyPage(){
 return header('消息记录',state.messages.length+' 条',searchbar('搜索消息与来源',historyText))+
 '<div class="section-title historyhead"><span class="tip">'+ic('lock',15)+(state.prefs.history?'本机保留最近 120 条，记录较长时会提前清理。':'新消息记录已关闭。')+'</span>'+(state.messages.length?button('clearHistory','清空记录','trash','tool danger'):'')+'</div><div id="rows">'+historyRows()+'</div>';
}
const toggle=(key,title,info)=>'<button role="switch" aria-checked="'+state.prefs[key]+'" class="pref-row" data-do="toggle" data-id="'+key+'"><span class="grow"><b>'+esc(title)+'</b><small>'+esc(info)+'</small></span><span class="toggle '+(state.prefs[key]?'on':'')+'"></span></button>';
const prefLink=(act,title,desc,icon,cl='')=>'<button class="pref-row '+cl+'" data-do="'+act+'">'+ic(icon,19)+'<span class="grow"><b>'+esc(title)+'</b><small>'+esc(desc)+'</small></span>'+ic('next',17)+'</button>';
function inboxPage(){
 return header('投递箱','',button('folder','打开文件夹','folder','primary'))+
 '<section class="page-intro"><h2>自动接收文件</h2><p>开启后，运行中的应时只分析新放入的文件，跳过已有文件和子文件夹。</p></section>'+
 '<h3 class="group-title">接收消息</h3><div class="card">'+toggle('inbox','自动分析新文件','只处理开启后新放入或更名的文件。原文件会保留在文件夹中。')+
 '<div class="pref-row folderpath">'+ic('folder',20)+'<span class="grow"><b>本机投递箱</b><small>'+esc(info.inboxPath)+'</small></span>'+button('copyPath','复制路径','copy','secondary small')+'</div></div>'+
 '<h3 class="group-title">后台提醒</h3><div class="card">'+toggle('tray','关闭窗口后留在托盘','保持应时运行，以便继续接收文件和检查兜底时间。')+
 toggle('notify','有新待办时显示桌面通知','应时在后台时只提示有新进展，不展示原文。通知受 Windows 设置影响。')+'</div>'+
 '<div class="hintbox">'+ic('file',18)+'<span>支持 TXT、MD、CSV、SRT、LOG、DOCX、PNG、JPG、BMP 和 WebP。单文件不超过 10 MB、14,000 字、180 段。若想先校对识别结果，请在工作台导入。</span></div>';
}
function preferences(){
 return header('设置','',button('privacy','关于应时','shield','secondary'))+
 '<h3 class="group-title first">使用习惯</h3><div class="card">'+
 toggle('hotkey','用 Ctrl + Alt + Y 带入剪贴板','按下快捷键时才读取一次，打开工作台预览，不会自动分析。')+
 toggle('tray','关闭窗口后留在托盘','开启后，可在托盘菜单里彻底退出。不会开机自启。')+
 toggle('notify','桌面通知','应时在后台时提醒你查看新待办或待确认的消息。')+prefLink('inbox','本地投递箱',state.prefs.inbox?'已开启新文件分析。':'未开启。可以指定投递箱作为离线消息入口。','inbox')+'</div>'+
 '<h3 class="group-title">记录与备份</h3><div class="card">'+toggle('history','保存消息记录','关闭后仍会保留提醒卡片上的触发原句、补充说法和误报反馈。')+
 prefLink('backup','导出备份','保存为可阅读的 JSON 文件，包含提醒、原文和记录，请妥善保管。','download')+
 prefLink('restore','从备份恢复','恢复前可以确认条数。恢复后沿用当前设备设置。','upload')+
 prefLink('resetAll','清除本机记录','清空应时里的提醒、消息、反馈及偏好。不会删除投递箱文件和导出的备份。','trash','danger')+'</div>'+
 '<div class="endbar"><span>应时　v1.1.0　·　Windows x64</span>'+button('quit','退出应时','power','tool')+'</div>';
}
function draw(top=false) {
 const main=$('#main'),prev=main.scrollTop;renderNav();
 const views={home,all:library,history:historyPage,inbox:inboxPage,prefs:preferences};
 main.innerHTML='<div class="wrap '+page+'">'+views[page]()+'</div>';
 main.scrollTop=top?0:prev;syncComposer();
}
function syncComposer(){
 const field=$('#draft');if(!field)return;
 $('.compose-body').classList.toggle('filled',!!field.value);
 $('.analyze').disabled=processing>0;
 $('.analyze').innerHTML=processing?'<i class="spin"></i>分析中':'分析消息';
 $('.input-source').textContent=source;
}
function selectTab(){
 tab=state.items.some(t=>t.status==='ready')?'ready':state.items.some(t=>t.status==='review')?'review':'waiting';
}
function hide(){
 $('#dialog').close();modal=null;editing=null;trial=null;restoring=null;dialogBack=null;
}
function popup(title,body,footer='',type='common',extra=''){
 const d=$('#dialog');modal=type;d.className=type;
 d.innerHTML='<div class="modal-head"><div><h2 id="modal-title">'+esc(title)+'</h2>'+extra+'</div>'+mini('close','关闭','cross')+'</div><div class="modal-body">'+body+'</div>'+(footer?'<div class="modal-foot">'+footer+'</div>':'');
 if(!d.open)d.showModal();
 d.querySelector('.modal-body').scrollTop=0;
 const first=d.querySelector('[data-focus]')||d.querySelector('.modal-head .square');
 first?.focus({preventScroll:true});
}
function confirmbox(title,text,action,label='确定',destructive=false){
 popup(title,'<p class="copytext">'+esc(text)+'</p>',button('close','取消')+'<button data-do="confirm" class="btn '+(destructive?'red':'primary')+'">'+esc(label)+'</button>','confirm');
 dialogBack=action;
}
function guide(){
 popup('使用指南','<div class="guide">'+[
 ['写下要等的事','点“新建提醒”，写下条件和行动，例如“客户确认初稿”与“发报价单”。也可以把含有多条约定的纪要贴到工作台，分析后选择要保存的提醒。'],
 ['安排检查时间','在工作台月历选择日期，点安排旁边的加号。可以修改预填的兜底时间。日期下的小圆点表示有兜底检查或稍后提醒。'],
 ['把新消息交给应时','在工作台粘贴文字或截图，确认内容后点“分析消息”。也可以启用投递箱，只自动分析放入该文件夹的新文件。'],
 ['看到原文再行动','符合条件的提醒进入待处理。不确定的放进待确认。误报可以继续等，也可以把正确的说法加入条件。应时不会代你发消息或付款。']
 ].map((p,i)=>'<div><b>'+(i+1)+'</b><section><h3>'+p[0]+'</h3><p>'+p[1]+'</p></section></div>').join('')+
 '</div><div class="hintbox">'+ic('clock',17)+'<span>Ctrl + N 新建提醒　·　Ctrl + Enter 提交　·　Esc 关闭弹窗。应时退出后不再处理文件，过期的兜底时间会在下次启动时检查。</span></div>',button('trial','试个例子','play','secondary','0')+button('new','新建提醒','plus','primary'),'guide-modal');
}
function privacy(){
 popup('关于应时','<div class="aboutlogo">'+brand+'<div><b>应时</b><p>本地事件提醒　·　1.1.0</p></div></div>'+
 '<div class="prose"><h3>怎么判断</h3><p>BGE-small-zh-v1.5 比较句意，MiniLMv2 进行文本推断，再结合动作、否定、时间和你设置的限定词筛选。模型可能理解错人物、反讽或上下文，请核对触发原文。</p>'+
 '<h3>本机处理</h3><p>模型已随程序安装，使用 CPU 计算。截图由 Windows OCR 识别（'+esc(info.ocr||'没有可用的语言包')+'），只保留提取的文字。应时不直接连接微信或邮箱，不录屏，也不会常驻读取剪贴板。</p>'+
 '<h3>数据由你管理</h3><p>记录经 Windows DPAPI 按当前账户加密，保存在 %LOCALAPPDATA%\\Yingshi。使用相同账户的其他进程仍可能读取。投递箱里的文件和导出的 JSON 不受这层保护。</p></div>',button('close','知道了','','primary'),'privacy');
}
function openEditor(data={}){
 editing=data.id||'';
 const x=editing?findItem(editing):data;
 const expand=x.aliases?.length||x.anchor||x.deadline||x.note||x.repeat||x.excluded?.length;
 popup(editing?'编辑提醒':'新建提醒',
 '<form id="editor" autocomplete="off">'+
 (!editing?'<div class="quickline">'+ic('note',17)+'<input id="quick" aria-label="一句话拆分" maxlength="290" placeholder="试试一句话：等客户确认初稿后，提醒我发报价单"><button type="button" data-do="parse">拆分</button></div>':'')+
 '<div class="fields"><label><span><b>当什么发生时</b><em>触发条件</em></span><input data-focus type="text" id="when" maxlength="140" required placeholder="例如，客户确认初稿" value="'+esc(x.when)+'"></label>'+
 '<label><span><b>提醒我</b><em>要做的事</em></span><input id="action" maxlength="140" required placeholder="例如，发报价单给客户" value="'+esc(x.action)+'"></label></div>'+
 '<details class="extras" '+(expand?'open':'')+'><summary>更多选项<span>限定词、其他说法、兜底时间</span>'+ic('down',16)+'</summary><div class="fields">'+
 '<label><span>必须出现的词<em>同一段中须全部出现，用逗号分隔</em></span><input id="anchor" maxlength="100" placeholder="如项目名或客户姓名，可留空" value="'+esc(x.anchor)+'"></label>'+
 '<label><span>其他说法<em>一行一句，最多 5 句</em></span><textarea id="aliases" rows="2" maxlength="900" placeholder="例：就用第二版，直接定稿">'+esc((x.aliases||[]).join('\n'))+'</textarea></label>'+
 '<label><span>备注或预写回复<em>仅供自己查看和复制</em></span><textarea id="note" rows="3" maxlength="1500" placeholder="可附上联系信息、资料位置或待发文字">'+esc(x.note)+'</textarea></label>'+
 '<label><span>兜底时间<em>即使还没收到消息，也提醒我检查一次</em></span><input type="datetime-local" id="deadline" value="'+localTime(x.deadline)+'"></label>'+
 '<label class="checkbox"><input type="checkbox" id="repeat" '+(x.repeat?'checked':'')+'>每次完成后，继续等下一条符合条件的消息</label>'+
 (x.excluded?.length?'<label class="checkbox"><input type="checkbox" id="forget">重置这条提醒的 '+x.excluded.length+' 条误报反馈</label>':'')+
 '</div></details><div class="inline-error" role="alert"></div>'+
 (editing&&x.status!=='waiting'?'<p class="fine">修改触发条件后，这条提醒将重新进入等待。</p>':'')+'</form>',
 button('close','取消')+button('saveItem',editing?'保存修改':'创建提醒','check','primary'),'editor');
}
function parseQuick(){
 const parsed=parseSentence($('#quick').value);
 if(!parsed){$('.inline-error').textContent='没能拆分。试试“等……后，提醒我……”或直接填写下面两个框。';return;}
 $('#when').value=parsed.when;$('#action').value=parsed.action;$('.inline-error').textContent='';$('#action').focus();
}
function capReached(except=''){return state.items.filter(t=>active(t)&&t.id!==except).length>=250}
async function saveItem(){
 if($('#quick')?.value.trim()&&!$('#when').value.trim()&&!$('#action').value.trim())parseQuick();
 const data={when:$('#when').value.trim(),action:$('#action').value.trim(),anchor:$('#anchor').value.trim(),aliases:$('#aliases').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),note:$('#note').value.trim(),repeat:$('#repeat').checked,deadline:Date.parse($('#deadline').value)||0};
 const error=msg=>{$('.inline-error').textContent=msg;};
 if(!data.when||data.when.replace(/[\p{P}\p{Z}]/gu,'').length<2)return error('触发条件请至少写两个字。');
 if(!data.action)return error('请写下到时需要做的事。');
 if(data.aliases.length>5||data.aliases.some(x=>x.length>175||x.length<2))return error('最多补充 5 句，每句 2 到 175 字。');
 if(!editing&&state.items.length>=2000)return error('提醒数量已达上限，请先整理已完成的记录。');
 const item=findItem(editing);
 const changed=!item||item.when!==data.when||item.anchor!==data.anchor||item.aliases.join('\n')!==data.aliases.join('\n');
 if(changed&&capReached(editing))return error('同时等待的提醒最多 250 条。请先完成或暂停一些。');
 if(data.deadline&&data.deadline<=Date.now()&&data.deadline!==item?.deadline)return error('请选一个未来的时间，或清空兜底时间。');
 if(state.items.some(t=>t.id!==editing&&t.when===data.when&&t.action===data.action&&t.anchor===data.anchor&&t.status!=='done'))return error('已经有相同的提醒了，可在提醒库修改。');
 if(item) {
  Object.assign(item,data,{changed:Date.now()});
  if(changed){changeItem(item,'reopen');item.excluded=[];}
  if($('#forget')?.checked)item.excluded=[];
 } else state.items.unshift(makeItem(data));
 const previous=!!editing;hide();result=null;
 if(!previous||changed)tab='waiting';
 if(page!=='all')page='home';filter='all';term='';draw(true);
 await persist();if(!saveProblem)tell(previous?'已保存修改':'已加入等待');
}
function scoreInfo(d){
 if(!d||d.state==='time')return '';
 const sim=d.similarity==null?'—':d.similarity.toFixed(3);
 const nli=d.entailment==null?'未执行':d.entailment.toFixed(3);
 return '<details class="explain"><summary>'+ic('spark',15)+'查看判断依据'+ic('down',15)+'</summary><p>'+esc(d.why)+'</p>'+
 (d.via?'<p>匹配到补充说法「'+esc(d.via)+'」</p>':'')+
 '<div class="metrics"><span>语义相似度 <b>'+sim+'</b></span><span>文本支持分 <b>'+nli+'</b></span></div><small>分数用于筛选候选，不能当作准确率。还会检查否定、问句和事件阶段。</small></details>';
}
function showTrial(i,run=true){
 const x=EXAMPLES[i]||EXAMPLES[0];trial={i,x};
 popup('体验事件提醒','<div class="trial-intro">'+showIcon(x.icon,x.color)+'<div><span>当'+esc(x.when.replace(/了$/,''))+'时</span><h3>提醒我'+esc(x.action)+'</h3></div></div>'+
 '<div class="trial-label"><b>新收到的消息</b><span>可改写后再试</span></div><textarea id="example-text" maxlength="1600" rows="3">'+esc(x.message)+'</textarea>'+
 '<div class="trial-tools">'+button('sampleMsg','试试未发生','','tool','','data-kind="alt"')+button('sampleMsg','恢复原句','','tool','','data-kind="message"')+button('trialRun','重新分析','refresh','secondary small')+'</div><div id="trial-result"></div>'+
 '<p class="fine">'+ic('lock',14)+'本机模型实时判断。试用消息不会写入个人记录。</p>',
 button('nextExample','下个例子')+button('useExample','用这条提醒','plus','primary'),'trial');
 if(run)runTrial();
}
async function runTrial(){
 const t=trial; if(!t||!$('#example-text'))return;
 const box=$('#trial-result'),content=$('#example-text').value.trim(),run=++serial;t.run=run;
 if(content.length<2){box.innerHTML='<p class="inline-error">请填入一条消息。</p>';return;}
 box.innerHTML='<div class="readout"><i class="spin"></i>正在本机判断…</div>';
 try{
  const [d]=await call('analyze',{rules:[cueFor({...t.x,id:'demo'})],text:content});
  if(trial!==t||run!==t.run||!box.isConnected)return;
  const s=d?.state||'held';const label=s==='ready'?'可以行动了':s==='review'?'需要你核实':'继续等待';
  box.innerHTML='<div class="verdict '+s+'">'+ic(s==='ready'?'check':s==='held'?'time':'eye',19)+'<div><b>'+label+' · '+esc(t.x.action)+'</b><p>'+esc(d?.why||'这段话没有足够的触发证据。')+'</p></div></div>'+scoreInfo(d);
 }catch(e){box.innerHTML='<p class="inline-error">'+esc(e.message)+'</p>';}
}
function probe(id){
 const t=findItem(id);if(!t)return;
 trial={i:-1,x:t,custom:true};
 popup('测试提醒条件','<div class="trial-intro">'+showIcon(...symbol(t))+'<div><span>当'+esc(t.when.replace(/了$/,''))+'时</span><h3>提醒我'+esc(t.action)+'</h3></div></div>'+
  (t.anchor?'<p class="fine">必须出现的词　'+esc(t.anchor)+'</p>':'')+
  '<div class="trial-label"><b>模拟收到一条消息</b><span>Ctrl + Enter 测试</span></div><textarea id="example-text" data-focus maxlength="1600" rows="3" placeholder="粘贴或写一条消息，看看这条提醒会不会触发。"></textarea>'+
  '<div id="trial-result"></div><p class="fine">'+ic('lock',14)+'测试包含限定词、补充说法和误报反馈。不会写入记录或改变提醒状态。</p>',
  button('inspect','返回详情','prev','secondary',id)+button('trialRun','测试条件','spark','primary'),'trial');
}
function inspect(id){
 const t=findItem(id);if(!t)return;
 const h=t.hit;
 const [i,c]=symbol(t);
 const body='<div class="detail-head">'+showIcon(i,c)+'<div><h3>'+esc(t.action)+'</h3><p>当'+esc(t.when.replace(/了$/,''))+'时</p></div>'+statusPill(t.status)+'</div>'+
 (h?.previous?'<div class="change-alert">'+ic('history',17)+'<div><b>新消息可能更正了之前的结论</b><p>此前 · '+fmt(h.previousAt,'compact')+'</p><blockquote>'+esc(h.previous)+'</blockquote></div></div>':'')+
 (h?'<div class="evidence"><div class="meta">'+ic(h.state==='time'?'clock':'chat',16)+'<b>'+esc(h.source)+'</b><span>'+esc(fmt(h.time,'compact'))+'</span></div>'+
 '<blockquote>'+esc(h.state==='time'?h.why:h.evidence)+'</blockquote>'+(h.state==='time'&&h.evidence?'<p class="fine">之前待确认的原文　'+esc(h.evidence)+'</p>':'')+
 (getMsg(h.msg)?arrow('openMessage','查看完整消息',h.msg):'')+'</div>'+scoreInfo(h):'')+
 (t.note?'<div class="note"><div><b>备注或预写回复</b>'+mini('copyNote','复制备注','copy',id)+'</div><p>'+esc(t.note)+'</p></div>':'')+
 '<div class="facts">'+[
 ['必须出现',t.anchor],['其他说法',t.aliases.join(' / ')],['再次提醒',t.status==='sleep'?fmt(t.snoozed):''],
 ['兜底时间',t.deadline?fmt(t.deadline):''],['完成方式',t.repeat?'每次完成后继续等待'+(t.count?' · 已完成 '+t.count+' 次':''):''],['创建于',fmt(t.created)]
 ].filter(a=>a[1]).map(a=>'<p><span>'+a[0]+'</span><b>'+esc(a[1])+'</b></p>').join('')+'</div>'+
 '<div class="minor-actions">'+button('edit','编辑','edit','tool',id)+button('probe','测试条件','spark','tool',id)+button('copyAction','复制任务','copy','tool',id)+
 (t.status==='ready'?button('later','1 小时后','clock','tool',id):'')+
 (t.status==='review'&&!h?.previous?button('teach','记住此说法','plus','tool',id):'')+'<div class="grow"></div>'+mini('remove','删除提醒','trash',id)+'</div>';
 const foot={
  waiting:button('pause','暂停','pause','secondary',id)+button('complete','已完成','check','primary',id),
  ready:button('ignore',h?.state==='time'?'继续等待':'误报，继续等','','secondary',id)+button('complete','标记完成','check','primary',id),
  review:button('ignore',h?.previous?'按更正继续等':'不符合，继续等','','secondary',id)+button('accept',h?.previous?'保留原待办':'符合，转为待办','check','primary',id),
  paused:button('reopen','恢复等待','play','primary',id),done:button('reopen','重新等待','repeat','primary',id),
  sleep:button('wake','现在提醒','bell','primary',id)+button('complete','已完成','check','secondary',id)
 };
 popup('提醒详情',body,foot[t.status],'inspect');
}
function openIdeas(ideas){
 if(!ideas.length){tell('可用的提醒都已保存。');return;}
 if(ideas.length===1){openEditor(ideas[0]);return;}
 const rows=ideas.map((x,i)=>'<section class="idea-row"><label class="checkbox"><input type="checkbox" checked aria-label="保存第 '+(i+1)+' 条提醒"><b>提醒 '+(i+1)+'</b></label>'+
  '<label><span>当</span><input maxlength="140" value="'+esc(x.when)+'" aria-label="触发条件 '+(i+1)+'"></label><label><span>提醒我</span><input maxlength="140" value="'+esc(x.action)+'" aria-label="行动 '+(i+1)+'"></label></section>').join('');
 popup('挑选要记住的约定','<p class="copytext">按句式提取，最多显示 10 条。请先核对每个条件和行动。</p>'+rows+'<div class="inline-error" role="alert"></div>',button('close','取消')+button('chooseIdeas','保存勾选的提醒','check','primary'),'ideas');
}
function saveIdeas(){
 const items=[],present=new Set(state.items.filter(t=>t.status!=='done').map(t=>t.when+'|'+t.action));
 const error=s=>{const el=$('.inline-error');el.textContent=s;el.scrollIntoView({block:'nearest'});};
 for(const row of $$('.idea-row')){
  const [check,c,a]=row.querySelectorAll('input');
  if(!check.checked)continue;
  const when=c.value.trim(),action=a.value.trim();
  if(when.length<2||!action)return error('请补全所选提醒的条件和行动。');
  const key=when+'|'+action;if(present.has(key))return error('有重复的提醒，请取消勾选或编辑。');
  present.add(key);items.push(makeItem({when,action}));
 }
 if(!items.length)return error('请至少勾选一条提醒。');
 if(state.items.length+items.length>2000||state.items.filter(active).length+items.length>250)return error('可同时等待 250 条提醒，请先整理提醒库。');
 hide();result=null;tab='waiting';page='home';
 backupUndo('已保存 '+items.length+' 条提醒',()=>state.items.unshift(...items));
}
function showMessage(m){
 if(!m)return;
 const hits=m.hits,ideas=commitments(m.text,state.items);
 popup('分析结果','<div class="meta">'+ic('chat',16)+'<b>'+esc(m.source)+'</b><span>'+fmt(m.time)+'</span></div><div class="fulltext">'+esc(m.text)+'</div>'+
 (hits.length?'<div class="trial-label"><b>当时的判断</b><span>仅展示最相关的未触发项</span></div>'+hits.map(h=>'<section class="judgment"><div><b>'+esc(h.action)+'</b>'+statusPill(h.state)+'</div><span>当'+esc(h.when.replace(/了$/,''))+'时</span><p>'+esc(h.why)+'</p>'+(findItem(h.id)?arrow('inspect','查看当前提醒',h.id):'')+'</section>').join(''):'<p class="copytext">分析时没有可匹配的提醒。</p>'),
 (getMsg(m.id)?button('removeMessage','删除记录','trash','tool danger',m.id)+'<div class="grow"></div>':'')+ (ideas.length?button('scanIdeas','提取约定 ('+ideas.length+')','spark','secondary',m.id):button('toCue','设为条件','plus','secondary',m.id))+button('reuse','带回工作台','arrow','primary',m.id),'message-dialog');
}
function queueScan(text,origin,automatic=false){
 if(!ready||!text?.trim())return;
 if(text.trim().length<2){tell('请再多写一点消息内容。');return;}
 if(text.length>14000){fail(Error('一次最多分析 14,000 字。'));return;}
 processing++;syncComposer();
 pipeline=pipeline.then(async()=>{
  if(automatic&&!state.prefs.inbox)return;
  let results=[],rules=[];
  for(let attempt=0;attempt<3;attempt++){
   rules=rulesFor(state);
   if(rules.length)results=await call('analyze',{text,rules});else results=[];
   if(JSON.stringify(rules)===JSON.stringify(rulesFor(state)))break;
   if(attempt===2)throw Error('等待中的提醒有变化，请重新分析。');
  }
  if(automatic&&!state.prefs.inbox)return;
  readDraft();
  const receipt=applyMessage(state,text.trim(),origin,results);
  const triggered=receipt.triggered.map(findItem).filter(Boolean);
  const ideas=commitments(text,state.items);
  if(!automatic||page==='home')result={...receipt,empty:rules.length===0,ideas};
  if(!automatic&&draft.trim()===text.trim()){draft='';source='';}
  if(triggered.length){
   const confirmed=triggered.some(t=>t.status==='ready');
   tab=confirmed?'ready':'review';
   if(automatic)tell('投递箱收到新消息，发现 '+triggered.length+' 条提醒。','查看',()=>go('home'));
   if(state.prefs.notify)call('alert',{confirmed}).catch(()=>{});
  }else if(automatic)tell('已分析 '+origin);
  if(automatic&&page==='all')term=$('#search')?.value||term;
  draw(!automatic&&page==='home');
  await persist();
 }).catch(fail).finally(()=>{processing--;syncComposer()});
 return pipeline;
}
async function configure(){
 const pref=state.prefs;const got=await call('settings',pref);
 if(pref.hotkey&&!got.hotkey){pref.hotkey=false;tell('Ctrl + Alt + Y 已被占用，未启用快捷键。',null,null,true);}
 if(pref.inbox&&!got.inbox){pref.inbox=false;tell('投递箱暂不可用。',null,null,true);}
}
async function togglePref(k){
 if(!Object.hasOwn(state.prefs,k))return;
 const old=state.prefs[k];state.prefs[k]=!old;
 try{await configure();await persist();draw();}
 catch(e){state.prefs[k]=old;draw();throw e;}
}
function updateTask(id,op){
 const t=findItem(id);if(!t)return;
 if((['ignore','reopen'].includes(op)||op==='complete'&&t.repeat)&&capReached(id)){tell('等待中的提醒已达上限。');return;}
 const msg={complete:t.repeat?'已完成，继续等待下一次':'已标记完成',ignore:t.hit?.state==='time'||t.hit?.previous?'已恢复等待':'会忽略相同的消息，继续等待',pause:'已暂停提醒',reopen:'已恢复等待',wake:'已转到待处理',later:'将在 1 小时后再次提醒',accept:'已加入待处理',teach:'已记住这句说法，并转到待处理'};
 if($('#dialog').open)hide();
 result=null;
 if(op==='teach'&&t.hit)t.excluded=t.excluded.filter(x=>x!==t.hit.evidence);
 backupUndo(msg[op],()=>{changeItem(t,op);if(['ready','waiting','review','sleep'].includes(t.status))tab=sectionOf(t);else selectTab()});
}
function putText(text,name,replace=false){
 if(!ready)return;
 if(!text||text.length>14000){fail(Error('请使用不超过 14,000 字的消息。'));return;}
 if($('#dialog').open){queuedCapture={text,name};tell('先完成当前操作，再带入消息。');return;}
 readDraft();
 if(!replace&&draft.trim()&&draft!==text){
  confirmbox('替换输入内容？','工作台还有未分析的文字，替换后无法恢复。',()=>putText(text,name,true),'替换');return;
 }
 draft=text;source=name;result=null;go('home');$('#draft').focus();$('#draft').setSelectionRange(0,0);
}
async function importFile(f){
 if(!f||!ready)return;
 if(f.size>10485760)throw Error('单文件不超过 10 MB。');
 if(!/\.(?:txt|md|csv|srt|log|docx|png|jpe?g|bmp|webp)$/i.test(f.name))throw Error('支持文字文件、DOCX 和常见截图格式。');
 const request=++loading;
 const data=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(Error('文件读取失败。'));
  reader.onload=()=>resolve(String(reader.result).split(',')[1]);
  reader.readAsDataURL(f);
 });
 if(request!==loading)return;
 const text=await call('extract',{name:f.name,data});
 if(request!==loading)return;
 putText(text,f.name==='image.png'?'粘贴的截图':f.name);
 if(/\.(png|jpe?g|bmp|webp)$/i.test(f.name))tell('文字已识别，核对后再分析。');
}
async function restoreFile(f){
 if(!f)return;
 if(f.size>36000000)throw Error('这份备份过大，无法恢复。');
 let parsed;
 try{parsed=normalize(JSON.parse(await f.text()),true);}catch(e){throw Error('无法恢复，请选择有效的应时 JSON 备份。');}
 if(JSON.stringify(parsed).length>11800000)throw Error('内容过多，无法载入。');
 confirmbox('用备份替换当前记录？','备份中有 '+parsed.items.length+' 条提醒、'+parsed.messages.length+' 条消息。恢复后现有记录将被替换，建议先导出当前备份。',async()=>{
  await pipeline;
  parsed.prefs=state.prefs;state=parsed;result=null;await persist();await call('clearCache');selectTab();go('home');if(!saveProblem)tell('已恢复备份。');
 },'恢复备份',true);
}
function forgetHistory(id){
 if(id)state.messages=state.messages.filter(m=>m.id!==id);else state.messages=[];
 result=null;persist();call('clearCache').catch(()=>{});draw();tell(id?'已删除消息记录':'已清空消息记录');
}
async function act(action,id='',node){
 const t=findItem(id);
 if(!ready&&action!=='reload')return;
 switch(action){
  case 'day':pickedDay=id===dayKey(Date.now())?'':id;refreshCalendar(true);return;
  case 'month':{
   const d=new Date((pickedDay||dayKey(Date.now()))+'T12:00');
   d.setMonth(d.getMonth()+Number(id),1);
   if(d.getFullYear()<1000||d.getFullYear()>2999)return;
   pickedDay=dayKey(d);refreshCalendar();
   $('#calendar [data-do="month"][data-id="'+id+'"]').focus({preventScroll:true});
   return;
  }
  case 'plan':openEditor({deadline:planTime(id)});return;
  case 'nav':go(id);return;
  case 'new':openEditor();return;
  case 'edit':if(t)openEditor(t);return;
  case 'saveItem':await saveItem();return;
  case 'parse':parseQuick();return;
  case 'inspect':inspect(id);return;
  case 'probe':probe(id);return;
  case 'guide':guide();return;
  case 'privacy':privacy();return;
  case 'inbox':go('inbox');return;
  case 'close':hide();return;
  case 'confirm':{const fn=dialogBack;hide();if(fn)await fn();return;}
  case 'tab':tab=id;draw();return;
  case 'filter':filter=id;draw();return;
  case 'retry':await persist();return;
  case 'clearDraft':draft='';source='';$('#draft').value='';syncComposer();$('#draft').focus();return;
  case 'analyze':
    if(processing)return;readDraft();
    if(!draft.trim()){$('#draft').focus();tell('先粘贴一条消息，或导入截图。');return;}
    await queueScan(draft.trim(),source||'手动输入');return;
  case 'pick':$('#pick').click();return;
  case 'paste':{const a=await call('clipboard');putText(a.text,a.name);return;}
  case 'trial':showTrial(Number(id)||0);return;
  case 'trialRun':await runTrial();return;
  case 'sampleMsg':$('#example-text').value=trial.x[node.dataset.kind];await runTrial();return;
  case 'nextExample':showTrial((trial.i+1)%EXAMPLES.length);return;
  case 'useExample':openEditor(trial.x);return;
  case 'takeIdea':if(result?.ideas?.length)openIdeas(result.ideas);return;
  case 'chooseIdeas':saveIdeas();return;
  case 'scanIdeas':{const m=getMsg(id)||(result?.message.id===id?result.message:null);if(m)openIdeas(commitments(m.text,state.items));return;}
  case 'closeInputResult':result=null;draw();return;
  case 'receipt':showMessage(result?.message);return;
  case 'openMessage':showMessage(getMsg(id));return;
  case 'reuse':case 'toCue':{
    const m=getMsg(id)||(result?.message.id===id?result.message:null);if(!m)return;
    hide();
    if(action==='toCue')openEditor(parseSentence(m.text)||{when:short(m.text.split('\n')[0],140)});
    else putText(m.text,m.source);return;
  }
  case 'removeMessage':case 'clearHistory':confirmbox(action==='clearHistory'?'清空所有消息记录？':'删除这条消息记录？','提醒中的触发原句、补充说法及误报反馈仍会保留。',()=>forgetHistory(id),'确认删除',true);return;
  case 'complete':case 'teach':case 'ignore':case 'pause':case 'reopen':case 'later':case 'wake':case 'accept':updateTask(id,action);return;
  case 'remove':
    if(t)confirmbox('删除这条提醒？','“'+t.action+'”将从提醒库移除。已有的历史消息不会被删除。',()=>{
     backupUndo('已移除提醒',()=>{state.items=state.items.filter(x=>x.id!==id);selectTab();result=null;});
    },'删除提醒',true);return;
  case 'copyNote':case 'copyAction':case 'copyPath':
   await call('copy',{text:action==='copyPath'?info.inboxPath:action==='copyNote'?t.note:t.action});tell('已复制到剪贴板');return;
  case 'toggle':await togglePref(id);return;
  case 'folder':await call('folder');return;
  case 'backup':if(await call('backup',{text:JSON.stringify({...state,prefs:undefined},null,2)}))tell('备份已导出。请妥善保管。');return;
  case 'restore':$('#restore').click();return;
  case 'resetAll':confirmbox('清空应时的全部记录？','所有提醒、消息、反馈和设置都会被清空，此操作无法撤销。投递箱原文件和导出的备份仍然保留。',async()=>{
     await pipeline;state=defaults();draft='';source='';result=null;queuedCapture=null;await configure();await call('clearCache');await persist();go('home');if(!saveProblem)tell('本机记录已清空。');
   },'清空记录',true);return;
  case 'quit':await call('quit');return;
 }
}
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-do]');if(!target||target.disabled)return;
 act(target.dataset.do,target.dataset.id||'',target).catch(fail);
});
document.addEventListener('input',e=>{
 switch(e.target.id){
  case 'draft':draft=e.target.value;if(!draft)source='';syncComposer();break;
  case 'search':
   if(page==='history'){historyText=e.target.value;$('#rows').innerHTML=historyRows();}
   else{term=e.target.value;$('#rows').innerHTML=libraryRows();}break;
  case 'example-text':if(trial){trial.run=0;$('#trial-result').innerHTML=trial.custom?'':'<p class="fine">点“重新分析”查看改写后的判断。</p>';}break;
  case 'when':case 'action':if($('.inline-error'))$('.inline-error').textContent='';break;
 }
});
document.addEventListener('submit',e=>{e.preventDefault();if(modal==='editor')saveItem().catch(fail)});
document.addEventListener('keydown',e=>{
 if(!ready||e.isComposing)return;
 if(e.target.matches('.day')&&!modal){
  const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
  if(step){
   e.preventDefault();
   const d=new Date(e.target.dataset.id+'T12:00');
   d.setDate(d.getDate()+step);
   if(d.getFullYear()>=1000&&d.getFullYear()<3000)act('day',dayKey(d)).catch(fail);
   return;
  }
 }
 const mod=e.ctrlKey||e.metaKey;
 if((e.key==='Enter'||e.key===' ')&&e.target.matches('article[data-do]')){e.preventDefault();e.target.click();return;}
 if(mod&&e.key==='Enter'){e.preventDefault();if(modal==='editor')act('saveItem').catch(fail);else if(modal==='ideas')saveIdeas();else if(modal==='trial')act('trialRun').catch(fail);else if(!modal&&page==='home')act('analyze').catch(fail);return;}
 if(mod&&e.key.toLowerCase()==='n'&&!modal){e.preventDefault();openEditor();}
 if(e.key==='Enter'&&e.target.id==='quick'){e.preventDefault();parseQuick();}
 if(mod&&e.key.toLowerCase()==='f'&&$('#search')&&!modal){e.preventDefault();$('#search').select();}
});
$('#dialog').addEventListener('cancel',e=>{e.preventDefault();hide()});
$('#dialog').addEventListener('close',()=>{
 if(queuedCapture&&!modal){const m=queuedCapture;queuedCapture=null;putText(m.text,m.name);}
});
document.addEventListener('paste',e=>{
 if(!ready||modal)return;
 const f=e.clipboardData?.files?.[0];if(f){e.preventDefault();importFile(f).catch(fail);return;}
 if(e.target.id==='draft'){
  const val=e.clipboardData.getData('text/plain');
  if(val.length+e.target.value.length-e.target.selectionEnd+e.target.selectionStart>14000){e.preventDefault();fail(Error('内容太长，请分段粘贴。'));return;}
  if(!e.target.value)source='粘贴的文字';return;
 }
 if(page==='home'&&!e.target.closest('input,textarea')){
  const text=e.clipboardData?.getData('text/plain');if(text){e.preventDefault();putText(text,'粘贴的文字');}
 }
});
const drop=$('#dropzone');drop.innerHTML='<div>'+ic('inbox',38)+'松开以导入消息文件</div>';
let depths=0;
window.addEventListener('dragenter',e=>{if(!modal&&e.dataTransfer.types.includes('Files')){e.preventDefault();depths++;drop.hidden=false}});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('dragleave',()=>{if(--depths<=0){drop.hidden=true;depths=0}});
window.addEventListener('drop',e=>{
 e.preventDefault();drop.hidden=true;depths=0;if(modal)return;
 if(e.dataTransfer.files.length>1){fail(Error('一次导入一个文件。批量处理可使用投递箱。'));return;}
 if(e.dataTransfer.files.length)importFile(e.dataTransfer.files[0]).catch(fail);
 else if(e.dataTransfer.getData('text/plain'))putText(e.dataTransfer.getData('text/plain'),'拖入的文字');
});
$('#pick').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';importFile(f).catch(fail)});
$('#restore').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';restoreFile(f).catch(fail)});
function checkTimes(){
 if(!ready)return;
 const today=dayKey(Date.now());
 if(today!==lastToday){lastToday=today;refreshCalendar()}
 else if($('#calendar')&&!pickedDay){
  const stamp=planTime(today),add=$('.agenda-title .square');
  if(add&&stamp)add.title=add.ariaLabel='新建提醒，预填当天 '+localTime(stamp).slice(11,16);
  else if(add)add.remove();
 }
 const changes=dueNow(state);
 if(changes.length){
  tab='ready';persist();draw();tell('有 '+changes.length+' 条提醒到了检查时间。','查看',()=>go('home'));call('alert',{confirmed:true}).catch(()=>{});
 }else if(page==='home'&&$('header .header-title span'))$('header .header-title span').textContent=fmt(Date.now(),'day');
}
async function native(e){
 const d=e.data;
 if(d.reply){
  const entry=pendingCalls.get(d.reply);if(!entry)return;pendingCalls.delete(d.reply);clearTimeout(entry.timer);
  d.ok?entry.resolve(d.value):entry.reject(Error(d.error||'操作失败。'));return;
 }
 switch(d.evt){
  case 'capture':putText(d.value.text,d.value.name);break;
  case 'clock':checkTimes();break;
  case 'notice':tell(d.message,null,null,true);break;
  case 'inboxError':state.prefs.inbox=false;persist();draw();fail(Error(d.message));break;
  case 'incoming':if(state.prefs.inbox)await queueScan(d.text,'投递箱 · '+d.name,true);break;
  case 'closing':
    await pipeline;await writing;
    if(revision>savedRev)await persist();
    if(!saveProblem){await call('bye');}
    else {await call('cancelBye');fail(Error('记录还没有保存。可先将记录导出到其他磁盘。'));}
    break;
 }
}
async function start(){
 if(!bridge)throw Error('请双击应时.exe 启动。');
 bridge.addEventListener('message',e=>native(e).catch(fail));
 renderNav();info=await call('load');
 if(info.state)state=normalize(JSON.parse(info.state));
 info.state='';
 await call('ready');ready=true;
 selectTab();draw();
 try{await configure();}catch(e){state.prefs.inbox=false;fail(e);}
 checkTimes();
}
start().catch(e=>{
 $('#main').innerHTML='<section class="empty"><h2>未能启动应时</h2><p>'+esc(e.message)+'</p><p>请确认程序文件完整后重新打开。已有记录不会被覆盖。</p></section>';
});
