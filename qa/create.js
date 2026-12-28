clickDo('saveItem');await writing;
qassert(state.items.length===1,'save example');
clickDo('new');input('#quick','等收到尾款后，提醒我发开票信息');clickDo('parse');
qassert($('#when').value==='收到尾款'&&$('#action').value==='发开票信息','split');clickDo('saveItem');await writing;
clickDo('new');input('#when','测试通过');input('#action','发布小程序');input('#note','不要遗漏发布说明。');clickDo('saveItem');await writing;
qassert(state.items.length===3&&tab==='waiting','create reminders');
return [state.items.map(x=>x.when),sized()];
