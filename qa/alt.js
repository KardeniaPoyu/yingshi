clickDo('sampleMsg'); await until(()=>$('.verdict'),'negative demo');
qassert($('.verdict.held'),'negative verdict '+$('#trial-result').innerText);
clickDo('useExample');qassert($('#when').value==='客户确认初稿','initial when');return sized();
