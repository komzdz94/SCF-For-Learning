(function(root){
'use strict';
const MAX_ENTRIES=50,MAX_LINES=500;
const defaultTitle='دفتر اليومية';
const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
function validDate(value){
  if(value==='')return true;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+'T00:00:00Z');
  return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value;
}

// An immutable-by-copy snapshot, never the exercise solution or a live row reference.
function journalSnapshot(lines,lookup,evaluate,description='قيد محاسبي',date=''){
  if(!Array.isArray(lines)||lines.length>MAX_LINES||!validDate(date))return null;
  if(lines.some(r=>!r||!['d','c'].includes(r.s)||typeof r.c!=='string'||
    !Number.isFinite(r.v)||r.v<0||r.v>=2**46||Number(r.v.toFixed(2))!==r.v||r.error||r.accountError||
    (r.c&&(!lookup(r.c)||!r.v))||(!r.c&&r.v)))return null;
  const rows=lines.filter(r=>r.c&&r.v).map(({c,s,v})=>({c,s,v}));
  if(!evaluate(rows).balanced)return null;
  return {description:clean(description,160)||'قيد محاسبي',date,
    lines:[...rows.filter(r=>r.s==='d'),...rows.filter(r=>r.s==='c')]};
}

function createJournalPrint({lookup,evaluate,esc,fmt,getCurrent}){
  const $=s=>document.querySelector(s),dialog=$('#journalDialog'),sheet=$('#journalSheet');
  const output=$('#journalPrintout'),preview=$('#journalPreview'),title=$('#journalSheetTitle');
  const storageKey='scf.journal.sheet.v1';
  let entries=[],draft=null,printSelection=null,storageAvailable=true,focusOrigin=null;
  function snapshot(){
    const {lines,description}=getCurrent();
    return journalSnapshot(lines,lookup,evaluate,description);
  }
  function save(){
    try{sessionStorage.setItem(storageKey,JSON.stringify({title:title.value,entries}));storageAvailable=true}
    catch{storageAvailable=false}
    $('#journalStorage').textContent=storageAvailable?'تُحفظ الورقة في هذا التبويب فقط، دون إرسالها إلى الخادم.':'تبقى الورقة في هذه الصفحة حتى تحديثها.';
  }
  function restore(){
    try{
      const data=JSON.parse(sessionStorage.getItem(storageKey));
      if(!data||!Array.isArray(data.entries))return;
      title.value=clean(data.title,100)||defaultTitle;
      let count=0;
      for(const e of data.entries.slice(0,MAX_ENTRIES)){
        if(!e)continue;
        const item=journalSnapshot(e.lines,lookup,evaluate,e.description,e.date);
        if(!item||count+item.lines.length>MAX_LINES)continue;
        entries.push(item);count+=item.lines.length;
      }
    }catch{storageAvailable=false}
  }
  function docTitle(){return clean(title.value,100)||defaultTitle}
  const dateText=date=>date?date.split('-').reverse().join('/'):'';
  function grid(items){
    return '<table class="journal-grid" aria-label="جدول القيود المحاسبية">'+
      '<colgroup><col class="j-code"><col class="j-code"><col class="j-description"><col class="j-amount"><col class="j-amount"></colgroup>'+
      '<thead><tr><th scope="col">رقم الحساب<br>مدين</th><th scope="col">رقم الحساب<br>دائن</th><th scope="col">البيان</th><th scope="col">مدين</th><th scope="col">دائن</th></tr></thead>'+
      items.map(entry=>{
        let firstDebit=true,firstCredit=true;
        const rows=entry.lines.map(r=>{
          const debit=r.s==='d',prefix=debit?(firstDebit?'من حـ/ ':''):(firstCredit?'إلى حـ/ ':'');
          if(debit)firstDebit=false;else firstCredit=false;
          return `<tr class="journal-line ${debit?'journal-debit':'journal-credit'}"><td dir="ltr">${debit?esc(r.c):''}</td><td dir="ltr">${debit?'':esc(r.c)}</td><td class="journal-account">${prefix}${lookup(r.c).a[1]}</td><td class="journal-number" dir="ltr">${debit?fmt(r.v):''}</td><td class="journal-number" dir="ltr">${debit?'':fmt(r.v)}</td></tr>`;
        }).join('');
        return `<tbody class="journal-entry${entry.lines.length>22?' journal-long-entry':''}">${rows}<tr class="journal-description"><td></td><td></td><th scope="row">${esc(entry.description)}${entry.date?' · <bdi dir="ltr">'+dateText(entry.date)+'</bdi>':''}</th><td></td><td></td></tr></tbody>`;
      }).join('')+'</table>';
  }
  function printDocument(items){
    output.innerHTML=`<header class="journal-print-heading"><h1>${esc(docTitle())}</h1><p>الوحدة: الدينار الجزائري (دج)</p></header>${grid(items)}`;
  }
  function refresh(){
    $('#journalCount').textContent=entries.length+' قيد';
    $('#journalEntries').innerHTML=entries.map((e,i)=>{
      const total=e.lines.filter(r=>r.s==='d').reduce((sum,r)=>sum+Math.round(r.v*100),0);
      return `<li class="journal-saved"><div><strong>${i+1}. ${esc(e.description)}</strong><small>${e.date?dateText(e.date)+' · ':''}${e.lines.length} حساب · <bdi dir="ltr">${fmt(total/100)}</bdi> دج</small></div><button type="button" class="chip" data-journal-remove="${i}" aria-label="حذف القيد ${i+1} من الورقة">حذف</button></li>`;
    }).join('');
    $('#journalEmpty').hidden=entries.length>0;
    $('#journalPrintAll').disabled=!entries.length;
    $('#journalClear').disabled=!entries.length;
    save();
  }
  function currentDraft(){
    if(!draft)return null;
    const description=$('#journalDescription').value.trim();
    if(!description||!$('#journalDate').validity.valid)return null;
    return journalSnapshot(draft.lines,lookup,evaluate,description,$('#journalDate').value);
  }
  function refreshPreview(){
    const item=currentDraft();
    preview.innerHTML=item?grid([item]):'';
    $('#journalPrintNow').disabled=!item;
    $('#journalAdd').disabled=!item||entries.length>=MAX_ENTRIES||
      entries.reduce((n,e)=>n+e.lines.length,0)+(item?.lines.length||0)>MAX_LINES;
    $('#journalLimit').textContent=item&&$('#journalAdd').disabled?'الورقة ممتلئة (50 قيداً أو 500 سطر). اطبعها أو احذف بعض القيود.':'';
  }
  function open(origin){
    draft=snapshot();
    if(!draft)return;
    focusOrigin=origin;
    $('#journalDescription').value=draft.description;
    $('#journalDate').value='';
    refreshPreview();
    dialog.showModal();
    $('#journalDescription').focus();
  }
  function print(items){
    if(!items.length)return;
    printSelection=items;
    printDocument(items);
    try{window.print()}catch{printSelection=null}
  }
  function close(){
    if(dialog.open)dialog.close();
  }
  $('#journalClose').onclick=close;
  dialog.addEventListener('close',()=>{draft=null;preview.replaceChildren();if(focusOrigin?.isConnected)focusOrigin.focus({preventScroll:true})});
  $('#journalDescription').oninput=refreshPreview;
  $('#journalDate').oninput=refreshPreview;
  $('#journalAdd').onclick=()=>{
    const entry=currentDraft();
    if(!entry||$('#journalAdd').disabled)return;
    entries.push(entry);refresh();close();
    $('#journalNotice').textContent='أُضيف القيد إلى ورقة القيود.';
  };
  $('#journalPrintNow').onclick=()=>{
    const entry=currentDraft();
    if(!entry)return;
    close();print([entry]);
  };
  $('#journalPrintAll').onclick=()=>print(entries.slice());
  $('#journalClear').onclick=()=>{
    if(entries.length&&window.confirm('إفراغ ورقة القيود؟ لن تُحذف القيود من المحاكي.')){
      entries=[];refresh();$('#journalNotice').textContent='أُفرغت الورقة.';
    }
  };
  sheet.addEventListener('click',({target})=>{
    const button=target.closest('[data-journal-remove]');
    if(!button)return;
    entries.splice(+button.dataset.journalRemove,1);refresh();
    $('#journalNotice').textContent='حُذف القيد من الورقة.';
    $('#journalPrintAll').focus({preventScroll:true});
  });
  title.addEventListener('input',save);
  window.addEventListener('beforeprint',()=>{
    if($('#v-je').hidden)return;
    const current=snapshot();
    printDocument(printSelection|| (current?[current]:entries));
  });
  window.addEventListener('afterprint',()=>{printSelection=null;output.replaceChildren()});
  restore();refresh();
  return {open,close,canPrint:()=>!!snapshot()};
}
root.SCFJournalPrint={journalSnapshot,createJournalPrint};
if(typeof module!=='undefined'&&module.exports)module.exports=root.SCFJournalPrint;
})(typeof window!=='undefined'?window:globalThis);
