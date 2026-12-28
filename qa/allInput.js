const oldState=JSON.stringify(state);
for(const [name,str] of [['meet.md','会议纪要'],['meet.txt','客户确认初稿'],['test.csv','收款,付款'],['chat.log','我有一张图'],['meeting.srt','会议改期']]){
 await importFile(new File([str],name,{type:'text/plain'}));
 qassert($('#draft').value===str&&source===name,name);clickDo('clearDraft');
}
qassert(oldState===JSON.stringify(state),'imported file persisted before analysis');
const payload=JSON.stringify({...state,prefs:undefined});
await restoreFile(new File([payload],'应时.json',{type:'application/json'}));qassert(modal==='confirm','restore validation');clickDo('confirm',$('#dialog'));await until(()=>page==='home','restore apply');
await writing;
qassert(state.items.length===3&&state.messages.length===3,'backup round-trip');return [state.items.length,state.messages.length];
