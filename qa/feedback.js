clickDo('ignore',$('#dialog')); await writing; qassert(state.items[2].status==='waiting'&&state.items[2].excluded.length,'ignore');
await queueScan('客户回复：初稿已确认，按这个走。','repeat');qassert(state.items[2].status==='waiting','ignored exact statement fired');
await queueScan('这版没问题，按这个走。','manual');qassert(state.items[2].status==='review','expected review, got '+state.items[2].status);
btn('.record.review');clickDo('teach',$('#dialog'));await writing;qassert(state.items[2].aliases.length===1&&state.items[2].status==='ready','feedback failure');
btn('.record.ready');clickDo('later',$('#dialog'));qassert(state.items[2].status==='sleep','snooze failure');changeItem(state.items[2],'wake');selectTab();draw();
clickDo('complete');qassert(state.items[2].status==='done','mark complete');
await writing;go('all');return [state.items.map(t=>t.status),state.messages.length,sized()]
