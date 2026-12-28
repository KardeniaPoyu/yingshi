clickDo('ignore',$('#dialog'));await writing;qassert(state.items[1].status==='waiting','did not reopen');
await queueScan('项目尾款刚刚到账了。','财务');qassert(state.items[1].status==='ready','did not re-trigger');
clickDo('complete');await writing;return [state.items.map(t=>t.status),sized()];
