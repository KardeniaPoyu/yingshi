const rules=Array.from({length:42},(_,i)=>({when:['用户反馈','需求更新','拿到样品','确定出差时间','合同到期','快递签收','测试结果'][i%7]+(100+i),id:'t'+i}));
rules.push({when:'客户确认初稿',id:'goal'});
const lines=Array.from({length:30},(_,i)=>'项目组'+i+'今天讨论了设计与数据，明天开会。');
lines.push('客户确认初稿了，请安排下一步。');const before=performance.now();const results=await call('analyze',{rules,text:lines.join('\n')});
qassert(results.find(x=>x.id==='goal')?.state==='ready','missing target');
return {duration:Math.round(performance.now()-before),ready:results.filter(x=>x.state==='ready').map(x=>x.id),review:results.filter(x=>x.state==='review').length}
