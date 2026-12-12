'use strict';
const BOOT=JSON.parse(document.getElementById('payload').textContent),$=id=>document.getElementById(id);
const PROFILE='craft_resonance_v1',SCHEMA='bili-review-v1',storageKey='bili_review_'+PROFILE;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reasons=new Set(['craft_expression','sentiment_only','effort_only','utility_only','other']);
function validate(d){if(!d||d.schema!==SCHEMA||d.profile_id!==PROFILE||!d.reviews||Array.isArray(d.reviews))throw Error('需要制作/共鸣版本的标注文件');const result=Object.create(null);for(const [b,r] of Object.entries(d.reviews)){if(!/^BV[\da-zA-Z]{10}$/.test(b)||!r||typeof r!=='object')throw Error('标注条目不正确');for(const k of ['craft','resonance'])if(r[k]!=null&&(!Number.isInteger(r[k])||r[k]<0||r[k]>3))throw Error('评分应为0～3');if(r.reason&&!reasons.has(r.reason))throw Error('理由不正确');if(r.watched!=null&&typeof r.watched!=='boolean')throw Error('观看状态不正确');if(r.evidence!=null&&typeof r.evidence!=='string')throw Error('理由需要文字');result[b]={craft:r.craft??null,resonance:r.resonance??null,reason:r.reason??'',evidence:r.evidence??'',watched:r.watched===true};}return result;}
function status(r){if(!r||r.watched!==true)return 'unreviewed';if(!Number.isInteger(r.craft)||!Number.isInteger(r.resonance)||!reasons.has(r.reason)||!r.evidence?.trim())return 'incomplete';return r.craft>=2&&r.resonance>=2&&r.reason==='craft_expression'?'confirmed':'not_fit';}
let activeDay=BOOT.latest_day, calendarFilter=false;
let reviews=Object.create(null),tab='daily',page=0,total=BOOT.streams.daily.count,currentRows=[],query='',token=0,worker,searchTimer,selected,history=[];
try{const s=localStorage.getItem(storageKey);if(s)reviews=validate(JSON.parse(s));}catch(e){$('message').textContent='本地标注未能读取；可重新导入。';}
const unpack=row=>Object.fromEntries(BOOT.fields.map((k,i)=>[k,row[i]]));
const cache=new Map(),pending=new Map();
window.BiliDiscovery={receive(key,rows){const r=pending.get(key);if(r){cache.set(key,rows);if(cache.size>12)cache.delete(cache.keys().next().value);pending.delete(key);r.resolve(rows);}}};
function chunk(file){if(cache.has(file))return Promise.resolve(cache.get(file));if(pending.has(file))return pending.get(file).promise;let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});pending.set(file,{promise,resolve,reject});const script=document.createElement('script');script.src=file;script.dataset.key=file;script.async=true;script.onerror=()=>{pending.delete(file);script.remove();reject(Error('分页面加载失败，请刷新重试'));};script.onload=()=>script.remove();document.head.appendChild(script);return promise;}
const fmt = n => {
  if (n >= 1e8) return (n / 1e8).toFixed(2) + '亿';
  if (n >= 1e4) return (n / 1e4).toFixed(n >= 1e6 ? 0 : 1) + '万';
  return String(n || 0);
};
const date=d=>d?d.slice(0,4)+'.'+d.slice(4,6)+'.'+d.slice(6,8):'日期待补';
const pageSize=BOOT.pageSize || 24;
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const laterKey='bili_shelf_later_v1';
let later=new Set(), toastTimer;
try{
  const ids=JSON.parse(localStorage.getItem(laterKey)||'[]');
  if(Array.isArray(ids)) later=new Set(ids.filter(id=>/^BV[\da-zA-Z]{10}$/.test(id)));
}catch{}
function notify(text){
  const toast=$('toast');
  toast.textContent=text;
  toast.hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toast.hidden=true,2400);
}
function updateLater(){
  $('later-count').textContent=later.size || '';
}
function toggleLater(button){
  const id=button.dataset.later;
  if(later.has(id)) later.delete(id); else later.add(id);
  const added=later.has(id);
  button.setAttribute('aria-pressed',String(added));
  button.title=added?'移出稍后看':'加入稍后看';
  button.setAttribute('aria-label',button.title);
  updateLater();
  try {localStorage.setItem(laterKey, JSON.stringify([...later]));notify(added?'已加入稍后看':'已移出稍后看');}
  catch{notify('浏览器未能保存，稍后看仅在本次打开时有效');}
  if(tab==='later') render();
}
const cleanTitle=value=>String(value).replace(/\p{M}{3,}/gu,'');
const watchUrl=id=>'https://www.bilibili.com/video/'+id;
function coverUrl(record){
  const pic=record.pic||'';
  return /^(https?:\/\/|assets\/(?:selected-)?covers\/BV[0-9A-Za-z]{10}\.webp$)/.test(pic)
    ? pic.replace(/^http:/,'https:') : '';
}
function card(record,index) {
  const {bvid,dur,owner,view,admitted_on:admitted} = record;
  const title=esc(cleanTitle(record.title));
  const saved=status(reviews[bvid])==='confirmed';
  const queued=later.has(bvid), pinLabel=queued?'移出稍后看':'加入稍后看';
  const pic=coverUrl(record);
  const time=Math.floor((dur||0)/60)+':'+String((dur||0)%60).padStart(2,'0');
  const url=watchUrl(bvid);
  const note=admitted?'收录笔记':'记下感受';
  return `<article class="card">
    <div class="frame">
      <a class="cover" href="${url}" target="_blank" rel="noopener noreferrer" aria-label="${title}">
        ${pic ? `<img src="${esc(pic)}" loading="${index<5?'eager':'lazy'}" decoding="async" referrerpolicy="no-referrer" width="480" height="300" alt="">` : icon("film")}
        ${saved ? '<span class="corner">已认可</span>' : ''}
        <span class="views">${icon("film")}${fmt(view)}</span><span class="duration">${time}</span>
      </a>
      <button data-later="${bvid}" aria-pressed="${queued}" title="${pinLabel}" aria-label="${pinLabel}">${icon("pin")}</button>
    </div>
    <a class="card-title" href="${url}" target="_blank" rel="noopener noreferrer" title="${title}">${title}</a>
    <div class="card-meta">
      <span class="owner" title="${esc(owner)}">${esc(owner || "作者见原视频")}</span>
      <button data-review="${bvid}" title="${note}" aria-label="${note} · ${title}">${icon("note")}<span>${admitted?"笔记":note}</span></button>
    </div>
  </article>`;
}
const emptySearch = `<div class="empty search-empty">
  <svg viewBox="0 0 116 82" aria-hidden="true">
    <ellipse cx="56" cy="73" rx="48" ry="6" fill="#21192060"/>
    <path d="M14 26 38 11 104 22 85 36Z" fill="#cbaa85" stroke="#604737" stroke-linejoin="round"/>
    <path d="M85 36 104 22 101 59 82 73Z" fill="#927256" stroke="#604737" stroke-linejoin="round"/>
    <path d="M14 26 85 36 82 73 17 62Z" fill="#b9906b" stroke="#604737" stroke-linejoin="round"/>
    <path d="M52 15 63 17 43 30 32 29Z" fill="#ead2aa" opacity=".75"/>
    <path d="M42 18 93 27" stroke="#73543d" stroke-width=".8"/>
    <path d="M91 41 97 37" stroke="#3b2926" stroke-width="3" stroke-linecap="round"/>
    <text x="50" y="53" text-anchor="middle" transform="rotate(9 50 53)" fill="#4b312a" font-size="9" font-weight="600">完熟マンゴー</text>
  </svg>
  <p role="status">没找到匹配的作品</p>
  <button type="button" data-clear-search>清除筛选</button>
</div>`;


function syncSearchControls(){
  const clear=$('clear-search');
  clear.hidden=!$('search').value;
  $('search-key').hidden=!clear.hidden;
}
function emptyState(){
  if(query||$('length').value) return emptySearch;
  const isLater=tab==='later';
  if(isLater||tab==='saved')return `<div class="empty personal">
    <span class="pair" aria-hidden="true"></span>
    <h3>${isLater?'还没有待看的作品':'还没有认可的作品'}</h3>
    <p>${isLater?'将鼠标移到封面上，点右上角的书签就能留到这里。':'打开作品的笔记，记录你对制作和表达的评价。'}</p>
    <button data-return>浏览作品目录 ${icon('ar')}</button>
  </div>`;
  return '<div class="empty">暂无作品</div>';
}
function show(rows,n){
  currentRows=rows;
  total=n;
  const grid=$('grid');
  grid.innerHTML=rows.map(card).join('')||emptyState();
  const pages=Math.ceil(n/pageSize);
  $('pager').hidden=pages<=1;
  $('page-label').innerHTML=Array.from(new Set([1,page,page+1,page+2,pages]))
    .filter(i=>i>=1&&i<=pages).sort((a,b)=>a-b).map((i,k,list)=>
      (k>0&&list[k-1]<i-1?'<span>…</span>':'')+
      `<button data-page="${i-1}" aria-label="第 ${i} 页" ${i===page+1?'aria-current="page"':''}>${i}</button>`).join('');
  $('prev').disabled=page===0;
  $('next').disabled=page+1>=pages;
  const scoped=calendarFilter||query||$('length').value||$('order').value;
  const titles={daily:BOOT.curated?'全部作品':'当期目录',archive:'全部探索',saved:'我的认可',later:'稍后看'};
  const latest=BOOT.curated && !scoped && tab==='daily' && !page && BOOT.latest_day;
  const header=$('section-title'),sub=$('section-sub');
  header.textContent=calendarFilter?date(activeDay)+' 上架':query?'搜索结果':titles[tab];
  sub.hidden=!latest;
  sub.innerHTML=latest?esc(date(latest).slice(5))+' 新增 '+Number(BOOT.calendar[latest])+' 部'+icon('ar'):'';
  sub.title='只看最近上架的作品';
  $('count').textContent=latest?'':n.toLocaleString()+(BOOT.curated?' 部':' 条');
  $('reset-scope').hidden=!scoped;
  $('catalog-count').textContent=BOOT.curated?BOOT.total:'';
  $('search').placeholder=tab==='saved'?'在我的认可中搜索':tab==='later'?'在稍后看中搜索':calendarFilter?'在当日作品中搜索':'搜索标题、UP 主或 BV 号';
  $('search').setAttribute?.('aria-label',$('search').placeholder);
  syncSearchControls();
  document.querySelectorAll('[data-tab]').forEach(b=>{
    b.classList.toggle('on',b.dataset.tab===tab);
    b.setAttribute?.('aria-pressed',String(b.dataset.tab===tab));
  });

}
let searchResolvers=new Map();
function workerSearch(args){if(location.protocol==='file:')return Promise.reject(Error('全库搜索请使用网页地址，或运行 run_review.ps1。'));if(!worker){worker=new Worker(BOOT.worker);worker.onmessage=({data})=>{const p=searchResolvers.get(data.id);if(!p)return;searchResolvers.delete(data.id);data.error?p.reject(Error(data.error)):p.resolve(data);};worker.onerror=()=>{for(const p of searchResolvers.values())p.reject(Error('搜索加载失败，请刷新重试'));searchResolvers.clear();worker.terminate();worker=null;};}const id=++workerSearch.id;return new Promise((resolve,reject)=>{searchResolvers.set(id,{resolve,reject});worker.postMessage({...args,id});});}workerSearch.id=0;

function searchWithinDay(){
  return tab==='daily'&&(BOOT.curated?calendarFilter:activeDay!==BOOT.latest_day);
}
async function render(){
  const my=++token;
  $('message').textContent='';
  $('grid').setAttribute?.('aria-busy','true');
  try{
    const length=$('length').value,order=$('order').value;
    if(query || length || order || tab==='saved' || tab==='later'){
      const ids=tab==='later'?[...later]:tab==='saved'?Object.keys(reviews).filter(id=>status(reviews[id])==='confirmed'):null;
      if(ids?.length===0){page=0;show([],0);return;}
      const result=await workerSearch({query,ids,length,order,offset:page*pageSize,pageSize,
        day:searchWithinDay()?activeDay:null,dayField:BOOT.fields.indexOf(BOOT.curated?'admitted_on':'first_seen')});
      if(my!==token)return;
      page=result.offset/pageSize;
      show(result.rows.map(unpack),result.total);
      return;
    }
    const stream=BOOT.streams[searchWithinDay()?'day:'+activeDay:tab];
    if(!stream?.count){show([],0);return;}
    const absolute=page*pageSize,index=Math.floor(absolute/BOOT.chunkSize),offset=absolute%BOOT.chunkSize;
    const values=await chunk(stream.chunks[index]);
    if(my!==token)return;
    show(values.slice(offset,Math.min(offset+pageSize,stream.count-absolute+offset)).map(unpack),stream.count);
  }catch(e){
    if(my===token) {
      $('message').textContent=e.message;
      $('grid').innerHTML='<div class="empty"><button data-retry>重新加载</button></div>';
      $('pager').hidden=true;
      $('reset-scope').hidden=false;
    }
  }finally{
    if(my===token) $('grid').setAttribute?.('aria-busy','false');
  }
}

function persist(){
  paintSavedClip();
  try{localStorage.setItem(storageKey,JSON.stringify(documentForExport()));return true;}
  catch{notify('浏览器保存失败，请导出标注备份');return false;}
}
function paintSavedClip(){const node=$('saved-tab');if(node)node.dataset.filled=String(Object.values(reviews).some(r=>status(r)==='confirmed'));}
function documentForExport(){return {schema:SCHEMA,profile_id:PROFILE,catalog_id:BOOT.catalog_id,experiment_id:BOOT.experiment_id,reviews};}
function remember(){history.push(JSON.stringify(reviews));if(history.length>30)history.shift();}

function markTimes(row){
  const note=esc(row.review_note);
  return note.replace(/(^|[^\d:])(\d{1,3}):([0-5]\d)(?![\d:])/g,(all,before,m,s)=>{
    const t=Number(m)*60+Number(s);
    if(t>=row.dur)return all;
    return before+`<a href="${watchUrl(row.bvid)}?t=${t}" target="_blank" rel="noopener noreferrer" title="从 ${m}:${s} 开始观看">${m}:${s}</a>`;
  });
}
function editReview(edit){
  $('review-form').hidden=!edit;
  $('edit-review').textContent=edit?'收起评分':reviews[selected.bvid]?'查看我的标注':'写下评价';
  $('edit-review').setAttribute?.('aria-expanded',String(edit));
}
function openReview(b){
  selected=currentRows.find(r=>r.bvid===b);
  if(!selected)return;
  const r=reviews[b]||{};
  $('review-title').textContent=cleanTitle(selected.title);
  const pic=coverUrl(selected);
  $('note-cover').hidden=!pic;
  if(pic)$('note-cover').src=pic;
  const published=Number(selected.pubdate);
  const upload=published>0 ? new Date((published+28800)*1000).toISOString().slice(0,10).replaceAll('-','.')+' 投稿':'';
  $('note-owner').textContent=[selected.owner,upload,selected.admitted_on?date(selected.admitted_on)+' 上架':''].filter(Boolean).join('  ·  ');
  $('note-watch').href=watchUrl(b);
  $('note-basis').textContent=selected.review_basis||'';
  $('note-text').hidden=!selected.review_note;
  $('review-note').innerHTML=selected.review_note?markTimes(selected):'';
  for(const k of ['craft','resonance','reason','evidence']) $(k).value=r[k]??'';
  $('watched').checked=r.watched===true;
  $('clear-review').hidden=!reviews[b];
  editReview(!selected.review_note);
  $('review-dialog').showModal();
  $('review-dialog').scrollTop=0;
}
$('edit-review').addEventListener('click',()=>{
  editReview($('review-form').hidden);
  if(!$('review-form').hidden) $('craft').focus();
});
$('grid').addEventListener('click',event=>{
  const el=event.target.closest('button');
  if(!el)return;
  if(el.dataset.review) openReview(el.dataset.review);
  if(el.dataset.later) toggleLater(el);
  if(el.hasAttribute('data-clear-search')){ resetInputs();render(); }
  if(el.hasAttribute('data-return')) resetScope('daily');
  if(el.hasAttribute('data-retry')) render();
});
function refreshReview(){
  if(tab==='saved')render();else show(currentRows,total);
}
$('review-form').addEventListener('submit',e=>{
  e.preventDefault();
  if(!$('review-form').reportValidity())return;
  const b=selected.bvid;
  remember();
  reviews[b]={craft:Number($('craft').value),resonance:Number($('resonance').value),reason:$('reason').value,evidence:$('evidence').value,watched:$('watched').checked};
  const success=persist();
  $('review-dialog').close();
  refreshReview();
  if(success) notify(status(reviews[b])==='confirmed'?'已加入我的认可':'已保存标注');
});
$('close-review').addEventListener('click',()=>$('review-dialog').close());
$('clear-review').addEventListener('click',()=>{
  remember();delete reviews[selected.bvid];
  const success=persist();
  $('review-dialog').close();refreshReview();
  if(success)notify('已移除标注，可在页尾撤销');
});
function resetInputs(){
  clearTimeout(searchTimer);
  query=$('search').value=$('length').value=$('order').value='';
  page=0;
  syncSearchControls();
}
function resetScope(next){
  resetInputs();
  tab=next;
  calendarFilter=false;
  if(BOOT.latest_day){
    activeDay=BOOT.latest_day;
    calendarMonth=activeDay.slice(0,6);
  }
  paintCalendar();
  render();
}
function scrollToCatalog(){
  const heroHeight=$('interactive-hero').offsetHeight;
  if(window.scrollY>heroHeight+1) window.scrollTo(0,heroHeight);
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{
  resetScope(b.dataset.tab);
  scrollToCatalog();
}));
$('reset-scope').addEventListener('click',()=>resetScope(tab));
$('section-sub').addEventListener('click',()=>$('calendar-today').click());
function applySearch(){
  clearTimeout(searchTimer);
  query=$('search').value.trim();
  page=0;
  render();
  scrollToCatalog();
}
$('search').addEventListener('input',e=>{
  clearTimeout(searchTimer);
  syncSearchControls();
  if(!e.isComposing)searchTimer=setTimeout(applySearch,170);
});
$('search').addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(e.key==='Enter')applySearch();
  if(e.key==='Escape'){
    if($('search').value)$('clear-search').click();
    else $('search').blur();
  }
});
$('clear-search').addEventListener('click',()=>{
  $('search').value='';
  syncSearchControls();applySearch();$('search').focus();
});
for(const key of ['length','order'])$(key).addEventListener('change',applySearch);
function changePage(step){
  const next=page+step;
  if(next<0||next*pageSize>=total||next===page)return;
  page=next;
  render().then(()=>window.scrollTo(0,0));
}
$('prev').addEventListener('click',()=>changePage(-1));
$('next').addEventListener('click',()=>changePage(1));
$('page-label').addEventListener('click',e=>{
  const b=e.target.closest('[data-page]');
  if(b)changePage(Number(b.dataset.page)-page);
});
document.addEventListener?.('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||$('review-dialog').open||$('listening-room').open)return;
  if(e.target.closest('input,textarea,select,[contenteditable]'))return;
  if(e.key==='/'){
    e.preventDefault();
    if($('bar').getBoundingClientRect().bottom>window.innerHeight) window.scrollTo(0,$('interactive-hero').offsetHeight);
    $('search').focus({preventScroll:true});$('search').select();
  }
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    if(e.target.closest('button,a,summary'))return;
    changePage(e.key==='ArrowRight'?1:-1);
  }
});
$('import-open').addEventListener('click',()=>$('import').click());
$('export').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(documentForExport(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='制作与共鸣标注.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
$('import').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const clean=validate(JSON.parse(await file.text()));remember();Object.assign(reviews,clean);const ok=persist();await render();if(ok)notify('已导入 '+Object.keys(clean).length+' 条标注');}catch(error){notify('导入失败，'+error.message);}e.target.value='';});
$('undo').addEventListener('click',()=>{if(!history.length){notify('暂无可撤销的判断');return;}reviews=Object.assign(Object.create(null),JSON.parse(history.pop()));if(persist())notify('已撤销上次标注');render();});
$('updated').textContent = '页面生成于 ' + BOOT.generated_at.slice(0, 16);
$('collection-note').textContent = BOOT.collection
  ? '最近采集完成于 ' + date(BOOT.collection.finished_at.slice(0, 8)) + '，首次发现候选 ' + BOOT.collection.new_videos + ' 条。'
  : '本期使用已有采集数据。';
if (!BOOT.curated) {
  $('search').setAttribute?.('aria-label', '搜索样本目录');
}
show(BOOT.initial.map(unpack),BOOT.streams.daily.count);
$('archive-tab').hidden=!!BOOT.curated;
updateLater();
paintSavedClip();
