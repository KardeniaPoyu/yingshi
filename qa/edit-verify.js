const t=state.items[1];inspect(t.id);clickDo('edit',$('#dialog'));input('#anchor','东海');input('#note','开会前再确认一次。');input('#aliases','回归测试全绿');clickDo('saveItem');await writing;
qassert(t.status==='waiting'&&t.anchor==='东海'&&t.aliases[0]==='回归测试全绿','edit');
await queueScan('回归测试全绿了。','QA');qassert(t.status==='waiting','missing anchor fired');await queueScan('东海项目，回归测试全绿。','QA');qassert(t.status==='ready','alias did not fire');return [t.status,t.aliases]
