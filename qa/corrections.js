const item=state.items[1];qassert(item.status==='ready','需要已有到账待办 '+item.status);
await queueScan('快递今天还没到。','物流');
qassert(item.status==='ready','unrelated negative retracted');
await queueScan('更正：刚才说错了，项目尾款还没到账。','财务');
qassert(item.status==='review'&&item.hit.previous,'earlier claim did not change '+JSON.stringify(item));
qassert(!$('.analyze .spin'),'still busy');
inspect(item.id);
return [item.hit,sized()]
