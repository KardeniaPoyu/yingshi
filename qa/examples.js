const out=[];for(let i=0;i<EXAMPLES.length;i++){
 showTrial(i);await until(()=>$('.verdict'),'demo'+i);
 out.push($('.verdict').className);
 clickDo('sampleMsg');await until(()=>$('.verdict'),'neg'+i);
 out.push($('.verdict').className);hide();
}
qassert(out.every((s,i)=>s.endsWith(i%2?'held':'ready')),out.join(','));
return out;
