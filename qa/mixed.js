input('#draft','客户回复：初稿已确认，按这个走。\n尾款还没有到账。\n测试未通过。');clickDo('analyze');await pipeline;await writing;
qassert(state.items.filter(t=>t.status==='ready').length===1&&state.items[2].status==='ready','wrong '+JSON.stringify(state.items.map(t=>t.status)));
qassert(!!$('.record.ready'),'ready visible');qassert(state.messages.length===1,'history');
return [$('#main').innerText,sized()]
