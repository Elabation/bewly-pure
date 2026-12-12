const INDEX="21c44acddd3f78c043a7.json";
let catalogPromise;
const normalizeText = value => value.normalize('NFKC').toLowerCase().replace(/\p{M}{3,}/gu,'');
function catalog(){
  if(!catalogPromise) catalogPromise = fetch(INDEX)
    .then(r => { if(!r.ok) throw Error('搜索索引加载失败，请重试'); return r.json(); })
    .then(rows => rows.map(row => ({row,text:normalizeText([row[0],row[1],row[2]].join(' '))})))
    .catch(error => {catalogPromise=null;throw error;});
  return catalogPromise;
}
onmessage=async({data})=>{
  try{
    const entries=await catalog();
    const terms=normalizeText(data.query||'').trim().split(/\s+/);
    const ids=data.ids ? new Set(data.ids) : null;
    const matches=entries.filter(({row,text})=>{
      if(ids && !ids.has(row[0])) return false;
      if(data.day && row[data.dayField]!==data.day) return false;
      const sec=Number(row[4]);
      if(data.length==='short' && !(sec>0 && sec<300)) return false;
      if(data.length==='mid' && !(sec>=300 && sec<600)) return false;
      if(data.length==='long' && !(sec>=600)) return false;
      return terms.every(word=>text.includes(word));
    });
    const order=data.order;
    if(order==='pubdate') matches.sort((a,b)=>(b.row[5]||0)-(a.row[5]||0));
    if(order==='shortest'||order==='longest'){
      const dir=order==='shortest'?1:-1;
      matches.sort((a,b)=>dir*(a.row[4]-b.row[4]));
    }
    const size=data.pageSize||24;
    const offset=Math.min(data.offset||0,Math.max(0,Math.ceil(matches.length/size)-1)*size);
    postMessage({id:data.id,total:matches.length,offset,rows:matches.slice(offset,offset+size).map(x=>x.row)});
  }catch(e){postMessage({id:data.id,error:e.message});}
};
