const f=new File(['这是导入的会议记录。'],'周会.md',{type:'text/plain'});await importFile(f);
qassert($('#draft').value==='这是导入的会议记录。'&&source==='周会.md','file fill');
putText('第二份输入','测试');qassert(modal==='confirm','unsaved draft');
clickDo('close',$('#dialog'));qassert($('#draft').value==='这是导入的会议记录。','lost draft');
putText('第三份输入','测试');clickDo('confirm',$('#dialog'));qassert($('#draft').value==='第三份输入','replace');
go('all');go('home');qassert($('#draft').value==='第三份输入','lost draft on navigation');
clickDo('clearDraft');return [draft,source]
