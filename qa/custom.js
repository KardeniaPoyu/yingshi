const before=JSON.stringify(state); const task=state.items[2];inspect(task.id);clickDo('probe',$('#dialog'));qassert(modal==='trial','probe');
input('#example-text','客户反馈：初稿还没确认，过两天再说。');clickDo('trialRun');await until(()=>$('.verdict'),'probe positive');qassert($('.verdict.held'),'should not fire');
input('#example-text','客户刚确认初稿了。');clickDo('trialRun');await until(()=>$('.verdict'),'probe again');qassert($('.verdict.ready'),'should fire');qassert(before===JSON.stringify(state),'dry run changed data');return [$('.verdict').innerText,sized()]
