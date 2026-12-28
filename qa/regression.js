await queueScan('更正：客户还没确认初稿。','更正');await writing;
qassert(state.items[0].status==='review'&&state.items[0].hit.previous,'no correction');
inspect(state.items[0].id);clickDo('accept',$('#dialog'));await writing;
qassert(state.items[0].status==='ready','manual override');
const expire=state.items[1];expire.deadline=Date.now()-1000;checkTimes();qassert(expire.status==='ready'&&expire.hit.state==='time','fallback');
updateTask(expire.id,'later');expire.snoozed=Date.now()-100;checkTimes();qassert(expire.status==='ready','snooze wake');
expire.repeat=true;updateTask(expire.id,'complete');qassert(expire.status==='waiting'&&expire.count===1&&!expire.hit,'repeat');
updateTask(expire.id,'pause');await queueScan('测试已通过。','测试部门');qassert(expire.status==='paused','paused triggered');updateTask(expire.id,'reopen');
const n=state.messages.length;await togglePref('history');await queueScan('测试已经通过。','测试部门');
qassert(state.messages.length===n,'history optout');qassert(expire.status==='ready','after resume');
await togglePref('history');await writing;
let recovered=normalize(JSON.parse(JSON.stringify(state)));
qassert(recovered.items[0].hit.previous,'lost prior');
qassert(recovered.items.length===state.items.length&&recovered.messages.length===state.messages.length,'recovery');
const raw=JSON.parse(JSON.stringify(state));raw.items[0].action='<svg onload="window.shouldNotRun=1"></svg>';raw.items[0].id='bad" onclick="window.shouldNotRun=1"';
state=normalize(raw);go('all');qassert(!$('#main svg[onload]')&&!$('#main [onclick]'),'render plain text');qassert(!window.shouldNotRun,'text interpreted');state=recovered;draw();return [sized(),state.messages.length,saveProblem]
