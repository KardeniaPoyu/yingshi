clickDo('trial');await until(()=>$('.verdict'),'demo');
qassert($('.verdict.ready'),'demo verdict '+$('#trial-result').innerText);
qassert(!state.items.length&&!state.messages.length,'demo polluted records');
return [$('#dialog').innerText,sized()];
