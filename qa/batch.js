putText('1. 等客户确认初稿后，提醒我发报价单。\n2. 如果尾款到账，就通知财务开票。\n3. 等测试通过后再上线。\n4. 如果尾款到账，就通知财务开票。','客户项目周会.txt');
clickDo('analyze');await pipeline;
qassert(result.ideas.length===3,'proposal '+JSON.stringify(result.ideas));
clickDo('takeIdea');qassert(modal==='ideas','batch missing');
const rows=$$('.idea-row');rows[1].querySelector('[type=checkbox]').click();
rows[0].querySelectorAll('input')[2].value='发新版报价单';
return [rows.length,sized()]
