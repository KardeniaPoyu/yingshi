clickDo('chooseIdeas');await writing;
qassert(state.items.length===2&&state.items[0].action==='发新版报价单'&&state.items[1].action==='上线','wrong multi result');
await queueScan('客户：初稿没问题，按这版走。测试还没通过。','微信群节选');await writing;
qassert(state.items[0].status==='ready'&&state.items[1].status==='waiting','wrong batch match');
qassert($('.analyze').innerText==='分析消息'&&!$('.analyze').disabled,'spinner');
return [state.items.map(x=>x.status),sized()]
