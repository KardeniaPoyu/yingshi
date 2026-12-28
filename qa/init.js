window.qassert=(a,t)=>{if(!a)throw new Error(t)};
window.btn=(s,root=document)=>{let el=root.querySelector(s);if(!el)throw new Error("missing "+s);el.click();return el};
window.until=async(f,label)=>{for(let i=0;i<120;i++){if(f())return;await new Promise(res=>setTimeout(res,70))}throw new Error('Timeout '+label)};
window.sized=()=>({width:innerWidth,height:innerHeight,overflow:$$('article,button,.wrap,header,dialog').filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.innerText.slice(0,16)]),main:[$('#main').clientHeight,$('#main').scrollHeight]});
window.input=(s,v)=>{let x=$(s);x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}));};
window.clickDo=(act,parent=document)=>btn('[data-do="'+act+'"]',parent);
return [ready,info.ocr,state.items.length,sized()]
