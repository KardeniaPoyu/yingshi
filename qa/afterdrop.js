await until(()=>state.messages.some(m=>m.source.includes('投递箱')),'OCR inbox');await pipeline;await writing;
const m=state.messages.find(m=>m.source.includes('投递箱'));qassert(m.text.includes('初稿')&&m.text.includes('尾款'),'OCR failed');qassert(state.items[1].status==='waiting','wrong event');return [m.text,state.items.map(t=>t.status)]
