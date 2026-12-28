await until(()=>state.items[1].status==='ready','inbox payment');await writing;
await togglePref('inbox');go('history');qassert(state.messages.length===5,'unexpected messages '+state.messages.length);return [state.items.map(t=>t.status),sized()]
