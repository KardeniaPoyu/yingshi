'use strict';
const LABELS = {waiting:'等待中',ready:'待处理',review:'待确认',done:'已完成',paused:'已暂停',sleep:'稍后提醒',held:'继续等待'};
const EXAMPLES = [
 {when:'客户确认初稿',action:'把报价单发给客户',icon:'brush',color:'jade',message:'客户回复：初稿看过了，这版没问题，按这个走。',alt:'客户说初稿还没确认，明天开完会再定。',unclear:'这版没问题，按这个走。'},
 {when:'收到尾款',action:'给财务发开票信息',icon:'wallet',color:'gold',message:'财务通知：项目尾款已到账，请查收。',alt:'定金已到账，尾款还没付。',unclear:'剩下的钱打到公司账户了。'},
 {when:'快递送达',action:'下班顺路去驿站取件',icon:'box',color:'blue',message:'顺丰快递已到驿站，请凭取件码取件。',alt:'您的快递已发货，预计明天送达。',unclear:'包裹有了新进展。'}
];
const defaults=()=>({schema:1,items:[],messages:[],prefs:{inbox:false,hotkey:false,tray:false,notify:false,history:true}});
const uuid=()=>crypto.randomUUID().replaceAll('-','');
const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x)?x:uuid();
const short=(x,n=88)=>Array.from(String(x??'')).slice(0,n).join('');
const clean=(v,n)=>typeof v==='string'?short(v.trim(),n):'';
const unique=(v,n,l=175)=>Array.isArray(v)?Array.from(new Set(v.map(x=>clean(x,l)).filter(Boolean))).slice(0,n):[];
const epoch=(t,fallback=0)=>Number.isFinite(t)&&t>0&&t<32503680000000?Math.round(t):fallback;
function parseSentence(raw){
 const s=String(raw??'').trim().replace(/[。!！]+$/,'').replace(/^(请)?(帮我|替我)?(记一下|记住|设个提醒|加一条提醒)[：:，,\s]*/,'');
 const match=s.match(/^(.{2,135}?)(?:(?:以|之)?[后时][，, ]*|[，, ]+)(?:就|再|就再|请|记得|可以|麻烦|先)?(?:提醒我|通知我|记得要|记得|别忘了|帮我|我们就|我就|我得|我要|我会)?[：:，,\s]*(.{2,140})$/u);
 const direct=s.match(/^(.{2,140}?)(?:的时候|的时候就|之后|以后|[后时了])?[，, ]*(?:再|就|请)?(?:记得)?(?:提醒我|通知我|我就|别忘了)[：:，,\s]*(.{2,140})$/u);
 const english=s.match(/^(?:when|once|after)\s+(.{2,135}?)[,，]\s*(?:please\s+)?(?:remind me to\s+)?(.{2,140})$/iu);
 const pair=english||direct||match;
 if(!pair)return null;
 if(!direct&&!english&&!/^(?:等|当|如果|一旦|下次|要是|收到|看到|拿到)/.test(s)&&!/(?:之后|以后|[后时][，, ]*(?:就|再|请|把|记得|给|去|安排|发|帮我)|[，, ](?:我会|记得|我得|我要|我们就|再|就))/.test(s))return null;
 let when=pair[1].trim().replace(/^(?:要是|如果|一旦|等到|当|等|下次|到时候)/,'').replace(/(?:的时候|以后|之后|的时候就|[后时，,])$/,'').trim();
 let action=pair[2].replace(/^[，, ]*(?:请|就|再|记得)*(?:提醒我|通知我|我就|我会|我们就|我要|别忘了|记得)?[：:，,\s]*/,'').trim();
 if(!when||when.length<2||action.length<2)return null;
 return {when,action};
}
function cueFor(t){
 return {id:t.id,when:t.when,anchor:t.anchor||'',aliases:t.aliases||[],excluded:t.excluded||[]};
}
function makeItem(fields){
 const t=Date.now();
 return {id:uuid(),status:'waiting',when:fields.when.trim(),action:fields.action.trim(),anchor:fields.anchor?.trim()||'',aliases:unique(fields.aliases,5),note:fields.note?.trim()||'',repeat:!!fields.repeat,
  created:t,changed:t,deadline:fields.deadline||0,snoozed:0,hit:null,excluded:[],count:0};
}
function serialHit(h){
 if(!h||typeof h!=='object')return null;
 const numeric=v=>Number.isFinite(v)?Math.min(1,Math.max(-1,v)):null;
 return {id:safeId(h.id),state:['ready','review','held','time'].includes(h.state)?h.state:'held',why:clean(h.why,160),evidence:clean(h.evidence,360),previous:clean(h.previous,360),previousAt:epoch(h.previousAt),via:clean(h.via,180),similarity:numeric(h.similarity),entailment:numeric(h.entailment),contradiction:numeric(h.contradiction),time:epoch(h.time),source:clean(h.source,160),msg:h.msg?safeId(h.msg):'',action:clean(h.action,140),when:clean(h.when,140)};
}
function normalize(data,restore=false){
 if(!data||data.schema!==1||!Array.isArray(data.items)||!Array.isArray(data.messages))throw Error('这不是有效的应时备份。');
 if(data.items.length>2000||data.messages.length>200)throw Error('备份里的记录过多。');
 const out=defaults(),seen=new Set();
 for(const t of data.items) {
  if(!t||!clean(t.when,140)||!clean(t.action,140))throw Error('备份里有缺少条件或行动的提醒。');
  const item=makeItem({when:clean(t.when,140),action:clean(t.action,140),anchor:clean(t.anchor,100),aliases:unique(t.aliases,5),repeat:t.repeat===true,note:clean(t.note,1500)});
  item.id=safeId(t.id);
  if(seen.has(item.id))throw Error('备份中有重复的提醒。');seen.add(item.id);
  item.created=epoch(t.created,item.created);item.changed=epoch(t.changed,item.created);
  item.status=['waiting','ready','review','done','paused','sleep'].includes(t.status)?t.status:'waiting';
  item.hit=serialHit(t.hit);item.deadline=epoch(t.deadline);item.snoozed=epoch(t.snoozed);
  item.excluded=unique(t.excluded,8,360);
  item.count=Number.isSafeInteger(t.count)&&t.count>=0?t.count:0;
  out.items.push(item);
 }
 for(const m of data.messages){
  if(!m||!clean(m.text,14000))continue;
  const id=safeId(m.id);if(seen.has(id))throw Error('备份中有重复的消息。');seen.add(id);
  out.messages.push({id,text:clean(m.text,14000),time:epoch(m.time,Date.now()),source:clean(m.source,160)||'手动输入',hits:Array.isArray(m.hits)?m.hits.slice(0,250).map(serialHit).filter(Boolean):[]});
 }
 if(!restore)for(const k of Object.keys(out.prefs))if(typeof data.prefs?.[k]==='boolean')out.prefs[k]=data.prefs[k];
 if(out.items.filter(t=>active(t)).length>250)throw Error('等待中的提醒不能超过 250 条。');
 return out;
}
const active=t=>['waiting','review'].includes(t.status);
const sectionOf=t=>['ready','review'].includes(t.status)?t.status:'waiting';
const msgSummary=h=> h.filter(x=>x.state==='ready'||x.state==='review');
function watchingPrior(t) {
 return ['ready','sleep'].includes(t.status)&&!!t.hit&&t.hit.state!=='time';
}
function rulesFor(state){
 const cues=state.items.filter(active);
 const prior=state.items.filter(watchingPrior).sort((a,b)=>b.changed-a.changed).slice(0,Math.max(0,250-cues.length));
 return cues.concat(prior).map(cueFor);
}
function applyMessage(state,text,source,results,now=Date.now()){
 const m={id:uuid(),text,source,time:now,hits:[]}; const triggered=[];
 for(const hit of results){
  const t=state.items.find(x=>x.id===hit.id);
  if(!t)continue;
  const d={...hit,time:now,source,msg:m.id,action:t.action,when:t.when};
  if(watchingPrior(t)){
   if(!hit.recheck||hit.state!=='held'||t.hit.evidence===hit.evidence)continue;
   d.state='review';d.previous=t.hit.evidence;d.previousAt=t.hit.time;
   d.why='新消息与此前的触发原文可能矛盾，请重新确认后再行动。';
   t.snoozed=0;
  }else if(!active(t))continue;
  if(d.state!=='held'||m.hits.length<3)m.hits.push(d);
  if(d.state==='held'||(d.state==='review'&&t.status==='review'))continue;
  t.status=d.state;t.hit=d;t.changed=now;
  triggered.push(t.id);
 }
 if(state.prefs.history){
  state.messages.unshift(m);state.messages=state.messages.slice(0,120);
  let budget=0;state.messages=state.messages.filter(m=>{budget+=JSON.stringify(m).length;return budget<=3200000});
 }
 return {message:m,triggered};
}
function dueNow(state,now=Date.now()){
 const changed=[];
 for(const t of state.items){
  if(t.status==='sleep'&&t.snoozed<=now){t.status='ready';t.snoozed=0;t.changed=now;changed.push(t.id);continue;}
  if(active(t)&&t.deadline>0&&t.deadline<=now){
   const quote=t.hit?.evidence||'';
   t.hit={id:t.id,state:'time',time:now,source:'兜底时间',evidence:quote,action:t.action,when:t.when,why:'到了你设置的检查时间，事件是否发生仍需核实。'};
   t.status='ready';t.deadline=0;t.changed=now;changed.push(t.id);
  }
 }
 return changed;
}
function changeItem(t,op,now=Date.now()){
 switch(op){
  case 'complete':
   t.count++;t.status=t.repeat?'waiting':'done';t.deadline=0;t.snoozed=0;
   if(t.repeat)t.hit=null;
   break;
  case 'accept':
   if(t.hit)t.hit.why=t.hit.previous?'你已核对两条消息，决定保留待办。':'你已确认这条消息符合条件。';
   t.status='ready';break;
  case 'teach':
   if(!t.hit?.previous&&t.hit?.evidence)t.aliases=unique([t.hit.evidence,...t.aliases],5);
   t.status='ready';if(t.hit)t.hit.why='你已确认，并补充了这条说法。';break;
  case 'ignore':
   if(t.hit?.evidence&&t.hit.state!=='time')t.excluded=unique([t.hit.evidence,...t.excluded],8,360);
   t.hit=null;t.status='waiting';t.snoozed=0;break;
  case 'pause':t.status='paused';break;
  case 'reopen':t.status='waiting';t.hit=null;t.snoozed=0;break;
  case 'wake':t.status='ready';t.snoozed=0;break;
  case 'later':t.status='sleep';t.snoozed=now+3600000;break;
  case 'reset':t.excluded=[];break;
 }
 t.changed=now;
}
function symbol(t){
 const q=t.when+t.action;
 if(/机票|出差|航班|飞机/.test(q))return ['plane','blue'];
 if(/到账|尾款|款项|发票|报价单已|财务|钱|付款|报销|工资|退款/.test(q))return ['wallet','gold'];
 if(/合同|签字|协议|文件|文档/.test(q))return ['file','blue'];
 if(/快递|取件|驿站|包裹|收货/.test(q))return ['box','blue'];
 if(/稿|设计|绘画|海报|画|定版/.test(q))return ['brush','jade'];
 if(/会议|开会|约|日程/.test(q))return ['calendar','gold'];
 if(/回复|私信|消息|短信|发来/.test(q))return ['chat','jade'];
 return ['bell','jade'];
}

// A conservative, editable extraction pass. Suggested commitments never become active without a click.
function commitments(text,items=[]){
 const snippets=text.split(/[\n。；;！？!?]+/u);
 const present=new Set(items.filter(t=>t.status!=='done').map(x=>x.when+'|'+x.action));
 const ideas=[];
 for(let raw of snippets){
  raw=raw.replace(/^(?:\s|[-*•·]|\d+[.)、]+)+/,'').trim().replace(/^(?:[\u3400-\u9fffA-Za-z0-9_]{1,8}[:：])\s*/u,'');
  if(raw.length<5||raw.length>285)continue;
  if(!/提醒我|通知我|别忘了|记得|等.+(?:后|再|就|，|,)|(?:当|如果|一旦|要是|下次).{2,50}[，,]|[后时]再|[后时][，,](?:请|再|就|我会|我来|我得|我们|麻烦)|^(?:when|once|after)\s/iu.test(raw))continue;
  if(/不用提醒|别再提醒|不需要提醒|取消提醒|不要提醒|不用再|不要再|不用通知/.test(raw))continue;
  const pair=parseSentence(raw);
  if(!pair)continue;
  pair.when=pair.when.replace(/的时候$|的话$/,'');
  pair.action=pair.action.replace(/^(?:请你|请|我们就|我们再|我来|我就|我会|再)(?=.{2})/,'');
  const key=pair.when+'|'+pair.action;
  if(pair.when.length<2||pair.action.length<2||present.has(key))continue;
  present.add(key);ideas.push(pair);
  if(ideas.length>=10)break;
 }
 return ideas;
}
