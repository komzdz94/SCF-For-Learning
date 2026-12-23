(async function(){
if(!window.SCFEngine)throw new Error('تعذّر تحميل ملف المحرك (statements.js). افتح الموقع عبر رابطه، وليس كملف محلي. وللعرض بلا خادم استعمل ملف scf-learn-offline.html.');

const content=window.SCF_DATA || await fetch('/api/content',{cache:'no-cache',signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(90000):undefined}).then(r=>{if(!r.ok)throw new Error('الخادم أعاد الحالة '+r.status);return r.json()}).catch(e=>{throw new Error('تعذّر تحميل المحتوى من الخادم. إن فتحتَ الملف مباشرة من الحاسوب فافتح الموقع عبر رابطه، وإن كان الخادم قد نام فانتظر نحو دقيقة ثم أعد تحميل الصفحة. ('+(e&&e.message||e)+')')});
// Keep data interpolated in HTML separate from user-entered field values.
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const safeText=v=>Array.isArray(v)?v.map(safeText):v && typeof v==='object'?
  Object.fromEntries(Object.entries(v).map(([k,x])=>[k,safeText(x)])):typeof v==='string'?esc(v):v;
const {C,OPS,TB,Q,ST}=safeText(content);
for(const k of C)if(!/^#[0-9a-f]{6}$/i.test(k.c))k.c='#65e8d6';
const ls={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const routes={coa:'accounts',je:'simulator','fs-bil':'balance','fs-tcr':'income',lm:'learn'};
let restoring=false;
function navigate(path,replace=false){
  if(restoring||location.hash==='#/'+path)return;
  history[replace?'replaceState':'pushState'](null,'','#/'+path);
}
const $=s=>document.querySelector(s),grid=$('#grid'),accs=$('#accs'),sheet=$('#sheet');
const canHover=matchMedia('(hover:hover)').matches,reduce=matchMedia('(prefers-reduced-motion:reduce)').matches,goTo=el=>el.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'});
let pin=false;
grid.innerHTML=C.map((k,i)=>`<button class="card" style="--c:${k.c}" data-i="${i}"><span class="n">${k.n}</span><b>${k.ar}</b><small>${k.fr}</small><em>${k.a.filter(a=>!a[7]).length} حسابات</em></button>`).join('');
grid.removeAttribute('aria-busy');
const subs=n=>n===1?'حساب فرعي واحد':n===2?'حسابان فرعيان':n<=10?n+' حسابات فرعية':n+' حساباً فرعياً';
const navStack=[];
let shown=-1;
function showClass(i){shown=i;
  document.querySelectorAll('.card').forEach((b,j)=>b.classList.toggle('on',j===i));
  const k=C[i];accs.style.setProperty('--c',k.c);
  accs.innerHTML=`<h2>حسابات الصنف المحدد</h2><p class="mut">الصنف ${k.n}: ${k.ar} · ${k.fr}</p><div class="list">`+
  k.a.map((a,j)=>{if(a[7])return'';const n=k.a.filter(x=>x[7]===a[0]).length;return`<button class="acc" data-i="${i}" data-j="${j}"><b>${a[0]}</b><span>${a[1]}<small>${a[2]}${n?` · ${subs(n)}`:''}</small></span></button>`}).join('')+'</div>';
  document.documentElement.style.setProperty('--p',(k.n/7).toFixed(3));
}
showClass(0);
const crumb=$('#crumb');$('#tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(b)crumb.textContent='مساحة التعلّم  /  '+(b.dataset.v==='coa'?'دليل المحاسبة المالية SCF':(b.dataset.crumb||b.textContent.trim()))});
grid.addEventListener('mouseover',e=>{const b=e.target.closest('.card');if(b&&canHover&&!pin)showClass(+b.dataset.i)});
grid.addEventListener('click',e=>{const b=e.target.closest('.card');if(b){pin=true;showClass(+b.dataset.i);navigate("class/"+C[shown].n);goTo(accs)}});
const where=code=>{const out=[],T={bilan_actif:['a','الميزانية (الأصول)'],bilan_passif:['p','الميزانية (الخصوم)'],tcr:['r','جدول حسابات النتائج']};
 for(const[kind,[t,title]]of Object.entries(T))for(const L of ST[kind].lines)for(const[role,rs]of[['brut',L.rules],['amort',L.amort]])for(const r of rs||[])if(code.startsWith(r.a)&&!(r.x||[]).some(x=>code.startsWith(x)))out.push({t,title,line:L.ar,role,split:r.split?r.n:null});
 return out};
function openAcc(i,j,keepStack){
  if(!keepStack)navStack.length=0;
  pin=true;
  if(!sheet.contains(document.activeElement))lastFocus=document.activeElement;
  const prev=navStack[navStack.length-1];
  const k=C[i],a=k.a[j],w=where(a[0]),types=new Set(w.map(x=>x.t)),box=(t,l)=>`<div class="${types.has(t)?'hit':''}">${l}</div>`;
  const par=a[7]?k.a.find(x=>x[0]===a[7]):null,kids=k.a.map((x,jj)=>[x,jj]).filter(([x])=>x[7]===a[0]);
  const ga=ST.group_accounts||{},gk=Object.keys(ga).filter(x=>a[0].startsWith(x)).sort((p,q)=>q.length-p.length)[0];
  if(['120','129'].includes(a[0])){types.add('p');w.push({title:'الميزانية (الخصوم)',line:'النتيجة الصافية بعد الإقفال، عند غياب أرصدة 6 و7'})}
  const place=w.length?w.map(x=>`<p style="margin:4px 0">${x.title} ← ${x.line}${x.role==='amort'?' (يُخصم)':''}${x.split?` (عند الرصيد ${x.split==='d'?'المدين':'الدائن'})`:''}</p>`).join(''):`<p style="margin-top:8px">${gk?ga[gk]:kids.length?'حساب رئيسي: يُحدَّد بند القوائم بحسب حسابه الفرعي':'لا بند له في الشكل المعتمد هنا، فيظهر كحساب غير مصنَّف'}</p>`;
  sheet.style.setProperty('--c',k.c);sheet.dataset.i=i;sheet.dataset.j=j;
  sheet.innerHTML=`<div class="shead"><button class="back" id="back">${prev?'رجوع إلى الحساب '+C[prev[0]].a[prev[1]][0]:a[7]?'رجوع إلى الحساب '+a[7]:'رجوع إلى القائمة الأساسية'}</button><button class="x" id="close">إغلاق</button></div><div class="fr" style="margin:16px 0 0;direction:rtl">الرئيسية ← الصنف ${k.n}${par?' ← '+par[0]:''} ← ${a[0]}</div><span class="code" style="margin-top:0">${a[0]}</span><h3>${a[1]}</h3><div class="fr">${a[2]}</div>
  <h4>وظيفة الحساب</h4><p>${a[3]||'لا شرح تفصيلي لهذا الحساب بعد. الاسم مأخوذ من مدونة SCF.'}</p>
  <h4>الرصيد الطبيعي</h4><p><span class="bal">${a[4]}</span></p>
  <h4>مكانه في الكشوف المالية</h4><div class="rep">${box('a','الميزانية<br>الأصول')}${box('p','الميزانية<br>الخصوم')}${box('r','جدول<br>حسابات النتائج')}</div>${place}`+
  (kids.length?`<h4>الحسابات الفرعية (${kids.length})</h4><div class="list">${kids.map(([x,jj])=>`<button class="acc" data-i="${i}" data-j="${jj}"><b>${x[0]}</b><span>${x[1]}<small>${x[2]}</small></span></button>`).join('')}</div>`:'')+
  `<h4>مرجع الحساب</h4><p>مدوّنة حسابات النظام المحاسبي المالي الجزائري (SCF)</p>`;
  sheet.classList.add('open');
  sheet.setAttribute('aria-modal','true');
  $('.shell').inert=true;
  sheet.scrollTop=0;
  $('#close').focus({preventScroll:true});
  navigate('account/'+a[0]);
}
accs.addEventListener('click',e=>{
  const b=e.target.closest('.acc');
  if(!b)return;
  accs.querySelectorAll('.acc').forEach(x=>x.classList.toggle('sel',x===b));
  openAcc(+b.dataset.i,+b.dataset.j);
});
let lastFocus=null;
function hideSheet(){
  sheet.classList.remove('open');
  $('.shell').inert=false;
}
function close(){
  if(!sheet.classList.contains('open'))return;
  hideSheet();
  (lastFocus?.isConnected&&lastFocus!==document.body?lastFocus:q).focus({preventScroll:true});
  navigate('class/'+C[shown].n,true);
}
function goBack(){
  const i=+sheet.dataset.i,j=+sheet.dataset.j,k=C[i];
  if(navStack.length){const p=navStack.pop();openAcc(p[0],p[1],true);return}
  const par=k.a[j][7];
  if(par){openAcc(i,k.a.findIndex(x=>x[0]===par),true);return}
  backToList()}
function backToList(){
  const i=+sheet.dataset.i,k=C[i];let t=+sheet.dataset.j;close();
  if(shown!==i)showClass(i);
  while(k.a[t][7])t=k.a.findIndex(x=>x[0]===k.a[t][7]);
  const row=accs.querySelector(`.acc[data-j="${t}"]`);goTo(accs);
  if(row){row.focus({preventScroll:true});row.classList.remove('pulse');void row.offsetWidth;row.classList.add('pulse')}
}
sheet.addEventListener('click',e=>{if(e.target.closest('#close'))close();else if(e.target.closest('#back'))goBack();const b=e.target.closest('.acc');if(b){navStack.push([+sheet.dataset.i,+sheet.dataset.j]);openAcc(+b.dataset.i,+b.dataset.j,true)}});

const ALL=C.flatMap((k,i)=>k.a.map((a,j)=>({i,j,a})));
const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),X=c=>ALL.find(x=>x.a[0]===c);

const {digits,amount,evaluate,matchAccounts,journalAccounts}=window.SCFPractice;
const set=(rows,source)=>rows.splice(0,rows.length,...source.map(([c,s,v])=>({c,s,v})));
const blankRow=(s='d')=>({c:'',s,v:0});
const search=(value,limit=12)=>matchAccounts(ALL,value).slice(0,limit);
function rowH(l,n){
  const id='je-'+n,code=X(l.c)?.a;
  return `<div class="row" data-je-row="${n}">
    <div class="field"><button class="account-select" data-n="${n}" data-f="c" aria-haspopup="dialog" aria-label="${code?'تغيير الحساب '+code[0]+' '+code[1]:'اختيار حساب للسطر '+(n+1)}">
    ${code?'<b dir="ltr">'+code[0]+'</b><span>'+code[1]+'</span>':'<span>اختر حساباً</span>'}<i aria-hidden="true"></i></button></div>
    <select data-n="${n}" data-f="s" aria-label="الجهة للسطر ${n+1}"><option value="d"${l.s==='d'?' selected':''}>مدين</option><option value="c"${l.s==='c'?' selected':''}>دائن</option></select>
    <div class="field"><input type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${esc(l.raw??(l.v?fmt(l.v):''))}" data-n="${n}" data-f="v" aria-label="المبلغ للسطر ${n+1}" aria-describedby="${id}-error" aria-invalid="${!!l.error}">
    <small id="${id}-error" role="alert">${l.error||''}</small></div>
    <button class="chip" data-del="${n}" aria-label="حذف السطر ${n+1}">حذف</button></div>`;
}

const jeDialog=$('#jeDialog'),jeSearch=$('#jeSearch'),jeList=$('#jePickList'),jeClass=$('#jeClass');
let jeTarget=-1,jeScope='related',jeOrigin=null;
const scopePreferences=new Map();
function refreshJEPicker(){
  const exercise=OPS[cur],related=exercise&&jeScope==='related';
  const pool=related?journalAccounts(ALL,exercise):ALL;
  const allowed=[...new Set(pool.map(({a})=>a[0][0]))];
  const filter=jeClass.value;
  jeClass.innerHTML='<option value="">كل الأصناف</option>'+C.filter(k=>allowed.includes(String(k.n))).map(k=>'<option value="'+k.n+'">'+k.n+' · '+k.ar+'</option>').join('');
  jeClass.value=allowed.includes(filter)?filter:'';
  $('#jeScope').hidden=!exercise;
  for(const [scope,id] of [['related','#jeRelated'],['all','#jeAll']]){
    $(id).setAttribute('aria-pressed',String(jeScope===scope));
    $(id).classList.toggle('on',jeScope===scope);
  }
  const matches=matchAccounts(pool.filter(({a})=>!jeClass.value||a[0][0]===jeClass.value),jeSearch.value);
  const selected=lines[jeTarget]?.c;
  $('#jeCount').textContent=matches.length+' حساباً';
  jeList.innerHTML=matches.map(({a})=>`<button class="pick-item" data-code="${a[0]}" aria-pressed="${selected===a[0]}"><b>${a[0]}</b><span>${a[1]}<small dir="ltr">${a[2]}</small></span></button>`).join('')||
    '<p class="mut">لا يوجد حساب مطابق. جرّب تغيير الصنف أو نطاق الحسابات.</p>';
  jeList.scrollTop=0;
}
function openJEPicker(index,origin){
  jeTarget=index;jeOrigin=origin;
  const exercise=OPS[cur],suggested=journalAccounts(ALL,exercise);
  jeScope=!exercise||scopePreferences.get(cur)==='all'||(lines[index]?.c&&!suggested.some(({a})=>a[0]===lines[index].c))?'all':'related';
  $('#jeDialogTitle').textContent='اختيار حساب للسطر '+(index+1);
  $('#jePickerContext').textContent=exercise?exercise[0]+' · اختر من الحسابات المرتبطة بالعملية أو جميع حسابات الدليل.':'قيد حر · جميع حسابات الأصناف 1 إلى 7.';
  jeSearch.value='';jeClass.value='';
  refreshJEPicker();
  jeDialog.showModal();
  jeSearch.focus();
}
function setJEScope(scope){
  jeScope=scope;scopePreferences.set(cur,scope);jeClass.value='';refreshJEPicker();
}
$('#jeRelated').onclick=()=>setJEScope('related');
$('#jeAll').onclick=()=>setJEScope('all');
$('#jeClose').onclick=()=>jeDialog.close();
jeDialog.addEventListener('close',()=>{if(jeOrigin?.isConnected)jeOrigin.focus({preventScroll:true})});
jeSearch.oninput=refreshJEPicker;
jeClass.onchange=refreshJEPicker;
jeSearch.onkeydown=e=>{
  const first=jeList.querySelector('[data-code]');
  if(!first)return;
  if(e.key==='Enter'){
    e.preventDefault();
    if(first.dataset.code===digits(jeSearch.value.trim())||jeList.querySelectorAll('[data-code]').length===1)first.click();
    else first.focus();
  }else if(e.key==='ArrowDown'){e.preventDefault();first.focus()}
};
jeList.onkeydown=e=>{
  if(e.key==='ArrowDown'){e.preventDefault();e.target.nextElementSibling?.focus()}
  if(e.key==='ArrowUp'){e.preventDefault();(e.target.previousElementSibling||jeSearch).focus()}
};
jeList.onclick=e=>{
  const option=e.target.closest('[data-code]');
  if(!option||!X(option.dataset.code))return;
  const i=jeTarget;
  if(!lines[i])lines.push(blankRow());
  lines[i].c=option.dataset.code;
  delete lines[i].accountError;delete lines[i].search;
  // Keep the chosen debit/credit direction and amount when changing accounts.
  jeOrigin=null;jeDialog.close();rJE();
  $('#jeBox [data-je-row="'+i+'"] [data-f="v"]').focus();
};

/* tabs + search */
const fsEditor=$('#fsEditor'),fsSub=$('#fsSub'),fsGroup=$('#fsGroup');
const setGroup=o=>{fsSub.hidden=!o;fsGroup.setAttribute('aria-expanded',String(o))};
$('#tabs').addEventListener('click',e=>{
  if(e.target.closest('#fsGroup')){setGroup(fsSub.hidden);return}
  const b=e.target.closest('[data-v]');if(!b)return;
  const inFs=b.dataset.v.startsWith('fs-');
  document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x===b));
  fsGroup.classList.toggle('has-on',inFs);
  if(jeDialog.open){jeOrigin=null;jeDialog.close()}
  journalPrint.close();
  financial.close();
  if(inFs){
    setGroup(true);
    $('#v-'+b.dataset.v+' .fs-slot').appendChild(fsEditor);
    financial.switchTo(b.dataset.v==='fs-bil'?'balance':'income');
  }
  document.querySelectorAll('.view').forEach(v=>v.hidden=v.id!=='v-'+b.dataset.v);hideSheet();
  closeDrawer();
  navigate(routes[b.dataset.v]);
  if(!restoring)window.scrollTo(0,0);
  document.title=b.getAttribute('aria-label')+' · SCF Learn';
  document.querySelectorAll('#tabs [data-v]').forEach(item=>{
    if(item===b)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  });
});
const q=$('#q'),res=$('#res');
q.addEventListener('input',()=>{const t=q.value.trim();if(!t){res.innerHTML='';return}const r=search(t);res.innerHTML=r.length?r.map(x=>`<button class="acc" style="--c:${C[x.i].c}" data-i="${x.i}" data-j="${x.j}"><b>${x.a[0]}</b><span>${x.a[1]}<small>${x.a[2]}</small></span></button>`).join(''):'<div class="hint">لا توجد نتائج. جرّب رقماً أو جزءاً من الاسم.</div>'});
q.addEventListener('keydown',e=>{
  const first=res.querySelector('button');
  if(e.key==='Enter'&&first){e.preventDefault();first.click()}
  if(e.key==='ArrowDown'&&first){e.preventDefault();first.focus()}
});
res.addEventListener('click',e=>{const b=e.target.closest('.acc');if(!b)return;pin=true;showClass(+b.dataset.i);openAcc(+b.dataset.i,+b.dataset.j)});
/* journal simulator */

const lines=[];
let cur=-1;
const journalPrint=window.SCFJournalPrint.createJournalPrint({
  lookup:X,evaluate,esc,fmt,getCurrent:()=>({lines,description:OPS[cur]?.[0]||'قيد حر'})
});
const attempts=new Map(),beforeSolution=new Map();
const copyLines=()=>lines.map(l=>({...l}));
const blank=()=>{const count=Math.max(2,OPS[cur]?.[2].length||2);lines.splice(0,lines.length,...Array.from({length:count},(_,i)=>blankRow(i===count-1?'c':'d')))};
function explanation(row){
  const a=X(row.c)?.a;
  if(!a)return '';
  if(!['مدين','دائن'].includes(a[4]))return `رصيده الطبيعي «${a[4]}»، لذا يُحدَّد الأثر بحسب الحالة.`;
  const side=row.s==='d'?'مدين':'دائن';
  return `رصيده الطبيعي ${a[4]}، فالتسجيل في ال${side} ${side===a[4]?'يزيد':'ينقص'} رصيده.`;
}
function updateJE(){
  const sol=OPS[cur]?.[2];
  const {debit,credit,invalid,empty,noEffect,balanced,correct}=evaluate(lines,sol);
  const incomplete=lines.some(l=>l.c&&!l.v&&!l.error);
  const ready=balanced&&!incomplete;
  $('#jeBox').querySelectorAll('[data-why]').forEach((node,i)=>node.textContent=explanation(lines[i]));
  const status=invalid?'صحّح المبالغ واختر حساباً لكل مبلغ':incomplete?'أدخل مبلغاً لكل حساب أو احذف السطر':empty?'أدخل المبالغ':noEffect?'لا أثر للقيد. راجع الحسابات المتقابلة':balanced?'القيد متوازن':'غير متوازن، الفرق '+fmt(Math.abs(debit-credit)/100);
  const summary=$('#jeTotal');
  summary.className='tot '+(ready?'ok':invalid||incomplete||!empty?'bad':'');
  summary.textContent=`مدين ${fmt(debit/100)} دج — دائن ${fmt(credit/100)} دج — ${status}`;
  $('#correction').textContent=!sol||!ready?'':correct?'مطابق للحل النموذجي. راجع أثر كل سطر أعلاه.':'القيد متوازن لكنه يختلف عن الحل. راجع أرقام الحسابات والجهات والمبالغ.';
  $('#jePost').disabled=!ready;
  $('#jePrint').disabled=!ready||!journalPrint.canPrint();
}
function rJE(){
  const exercise=OPS[cur];
  $('#jeBox').innerHTML=`<p>${exercise?exercise[1]:'قيد حرّ. اختر الحسابات والجهات وأدخل المبالغ.'}</p>`+
    '<p class="why">'+(exercise?'اضغط على الحساب لاختيار حسابات العملية، أو وسّع البحث إلى جميع الأصناف.':'اضغط على الحساب واختر من الأصناف السبعة.')+'</p>'+
    lines.map((l,i)=>rowH(l,i)+'<p class="why" data-why></p>').join('')+
    `<div class="chips"><button class="chip" id="jeAdd">إضافة سطر</button>
    ${exercise?'<button class="chip" id="jeSol">اعرض الحل النموذجي</button>':''}
    ${beforeSolution.has(cur)?'<button class="chip" id="jeRestore">استرجاع محاولتي</button>':''}
    <button class="chip" id="jeRst">إعادة ضبط</button></div>
    <div class="tot" id="jeTotal" role="status"></div><p id="correction" aria-live="polite"></p>
    <div class="chips journal-editor-actions"><button class="chip" id="jePost">عرض أثر القيد في القوائم</button>
    <button class="chip" id="jePrint" aria-haspopup="dialog">معاينة وطباعة القيد</button></div>
    <p class="mut xs">تُضاف معاينة القيد إلى أرصدة السنة الحالية حتى تُلغيها. التوازن وحده لا يضمن صحة المعالجة.</p>`;
  updateJE();
}
$('#ops').innerHTML=OPS.map((o,n)=>`<button class="chip" data-n="${n}">${n+1}. ${o[0]}</button>`).join('')+'<button class="chip on" data-n="-1">قيد حر</button>';
$('#ops').addEventListener('click',e=>{
  const b=e.target.closest('[data-n]');
  if(!b)return;
  if(cur===+b.dataset.n)return;
  attempts.set(cur,copyLines());
  cur=+b.dataset.n;
  $('#ops').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
  if(attempts.has(cur))lines.splice(0,lines.length,...attempts.get(cur));
  else blank();
  rJE();
});
$('#jeBox').addEventListener('click',({target:t})=>{
  const pick=t.closest('[data-f="c"]'),remove=t.closest('[data-del]');
  if(pick){openJEPicker(+pick.dataset.n,pick);return}
  if(remove){
    const i=+remove.dataset.del;
    lines.splice(i,1);
    if(!lines.length)blank();
    rJE();
    $('#jeBox [data-je-row="'+Math.min(i,lines.length-1)+'"] [data-f="c"]')?.focus();
    return;
  }
  if(t.id==='jeAdd'){openJEPicker(lines.length,t);return}
  else if(t.id==='jeSol'){
    if(!beforeSolution.has(cur))beforeSolution.set(cur,copyLines());
    set(lines,OPS[cur][2]);
  }else if(t.id==='jeRestore'){
    lines.splice(0,lines.length,...beforeSolution.get(cur));
    beforeSolution.delete(cur);
  }else if(t.id==='jeRst'){
    beforeSolution.delete(cur);
    blank();
  }
  else if(t.id==='jePost'){
    financial.preview(lines);
    $('#tabs [data-v="fs-bil"]').click();
    goTo($('#outBil'));
    return;
  }else if(t.id==='jePrint'){
    journalPrint.open(t);
    return;
  }else return;
  rJE();
  ($('#'+t.id)||$('#jeSol'))?.focus();
});
$('#jeBox').addEventListener('focusin',({target:t})=>{if(t.dataset.f==='v')t.select()});
$('#jeBox').addEventListener('input',({target:t})=>{
  const row=lines[t.dataset.n];
  if(!row)return;
  if(t.dataset.f==='v'){
    const result=amount(t.value);
    row.raw=t.value;row.v=result.v;row.error=result.error;
    t.nextElementSibling.textContent=row.error||'';
    t.setAttribute('aria-invalid',String(!!row.error));
  }else if(t.dataset.f==='s')row.s=t.value;
  else return;
  updateJE();
});
$('#jeBox').addEventListener('focusout',({target:t})=>{
  const row=lines[t.dataset.n];
  if(t.dataset.f==='v'&&row&&!row.error){delete row.raw;t.value=row.v?fmt(row.v):''}
});
blank();
rJE();

const financial=window.SCFFinancial({ST,TB,ALL,X,esc,fmt});

/* learning mode: أسئلة مصاغة يدوياً + أسئلة تُولَّد من المدونة كلها (اسم، رقم، وظيفة) */
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const mk=(p,opts,ci,h,e)=>{const ord=shuf(opts.map((_,k)=>k));return[p,ord.map(k=>opts[k]),ord.indexOf(ci),h,e]};
const flat=C.flatMap((k,i)=>k.a.map(a=>({i,k,a})));
const lm={cls:0,count:10,level:'all'};let QS=[],qi=-1,sc=0,ans=-1,answers=[];
function genQ(x,pool,type){
  const {a,k}=x,same=pool.filter(y=>y.k===k&&y.a[0]!==a[0]),near=same.filter(y=>y.a[0].length===a[0].length);
  const pick=(arr,f)=>{const seen=new Set([f(x)]),out=[];for(const y of shuf(arr)){const v=f(y);if(v&&!seen.has(v)){seen.add(v);out.push(v)}if(out.length===3)break}return out};
  const qualifier=flat.some(y=>y!==x&&y.a[1]===a[1])?' من الصنف '+k.n+(a[7]?' (فرعي)':' (رئيسي)'):'';
  const t=type,hint=`الصنف ${k.n}: ${k.ar}`,info=`${a[0]} — ${a[1]} (${a[2]}). ${a[3]||''}`.trim();
  if(t==='name'){const d=pick(same.length>=3?same:pool,y=>y.a[1]);return d.length<3?null:mk(`ما اسم الحساب رقم ${a[0]}؟`,[a[1],...d],0,hint,info)}
  if(t==='code'){const d=pick(near.length>=3?near:same.length>=3?same:pool,y=>y.a[0]);return d.length<3?null:mk(`ما رقم الحساب «${a[1]}»${qualifier}؟`,[a[0],...d],0,hint,info)}
  const d=pick(same.length>=3?same:pool,y=>y.a[3]);return d.length<3?null:mk(`أي وصف يطابق الحساب ${a[0]} («${a[1]}»)؟`,[a[3],...d],0,hint,info)}
function buildQS(){
  const pool=flat.filter(x=>(!lm.cls||x.k.n===lm.cls)&&(lm.level==='all'||!x.a[7])),out=[];
  if(!lm.cls&&lm.level==='all')shuf(Q).slice(0,Math.round(lm.count*.3)).forEach(z=>out.push(mk(z[0],z[1],z[2],z[3],z[4])));
  // Ask about each eligible account before reusing it with a different prompt.
  const deck=pool.map(x=>({x,types:shuf(x.a[3]?.length>20?['name','code','desc']:['name','code'])}));
  for(let turn=0;turn<3&&out.length<lm.count;turn++){
    for(const {x,types} of shuf(deck)){
      if(out.length>=lm.count)break;
      if(!types[turn])continue;
      const z=genQ(x,pool,types[turn]);
      if(z&&!out.some(q=>q[0]===z[0]))out.push(z);
    }
  }
  return shuf(out)}
function rLM(){const b=$('#lmBox');
 if(qi<0){const chip=(on,attr,v,t)=>`<button class="chip${on?' on':''}" ${attr}="${v}">${t}</button>`;
  b.innerHTML=`<h2>اختر المجال</h2><p class="why">الأسئلة تغطي أسماء الحسابات وأرقامها ووظائفها من المدونة كلها، وتُختار عشوائياً في كل جولة، ومعها أسئلة قيود ومفاهيم عند اختيار «كل الأصناف» و«كل الحسابات».</p><h3 class="lmh">الصنف</h3><div class="chips">`+[0,1,2,3,4,5,6,7].map(n=>chip(lm.cls===n,'data-cls',n,n?'الصنف '+n:'كل الأصناف')).join('')+`</div><h3 class="lmh">عدد الأسئلة</h3><div class="chips">`+[5,10,20].map(n=>chip(lm.count===n,'data-cnt',n,n)).join('')+`</div><h3 class="lmh">الحسابات</h3><div class="chips">`+chip(lm.level==='all','data-lvl','all','كل الحسابات')+chip(lm.level==='main','data-lvl','main','الرئيسية فقط (رقمان)')+`</div><div class="lm-go"><button class="chip primary" id="lmStart">ابدأ</button></div>`;return}
 if(qi>=QS.length){
   saveRound(sc,QS.length);
   const review=answers.map((choice,i)=>{
     const [prompt,options,correct,,why]=QS[i];
     if(correct===choice)return '';
     return '<details class="review"><summary>'+prompt+'</summary><p>إجابتك — '+options[choice]+'</p><p>الصحيح — '+options[correct]+'</p><p class="why">'+why+'</p></details>';
   }).join('');
   const resultNote=document.createElement('p');
   resultNote.className='mut';resultNote.id='sync';resultNote.setAttribute('role','status');
   if(!window.SCF_DATA)fetch('/api/attempts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({score:sc,total:QS.length})})
     .then(r=>{if(!r.ok)throw Error();resultNote.textContent='تم تسجيل نتيجة الجولة.'})
     .catch(()=>{resultNote.textContent='تعذّر تسجيل المحاولة على الخادم. نتيجتك ظاهرة هنا.'});
b.innerHTML=`<h2>النتيجة: ${sc} من ${QS.length}</h2><p>${sc===QS.length?'أحسنت.':'راجع بطاقات الحسابات المرتبطة بالأسئلة التي أخطأت فيها، ثم جرّب جولة جديدة.'}</p>${review?'<h3>راجع أخطاءك</h3>'+review:''}<button class="chip" id="lmRs">جولة جديدة</button>`;b.append(resultNote);return}
 const z=QS[qi];b.innerHTML=`<p class="why">السؤال ${qi+1} من ${QS.length} · تدريب على المدونة المحاسبية</p><h2>${z[0]}</h2>`+z[1].map((o,k)=>`<button class="opt${ans<0?'':k===z[2]?' right':k===ans?' wrong':''}" data-k="${k}"${ans<0?'':' disabled'}>${o}${ans>=0&&k===z[2]?' ✓':''}</button>`).join('')+(ans<0?'<button class="chip" id="lmHint">تلميح</button><p class="why" id="hint"></p>':`<div class="tot ${ans===z[2]?'ok':'bad'}">${ans===z[2]?'إجابة صحيحة':'إجابة خاطئة'}: ${z[4]}</div><button class="chip" id="lmNext">${qi+1<QS.length?'السؤال التالي':'عرض النتيجة'}</button>`)}
$('#lmBox').addEventListener('click',e=>{const t=e.target,k=t.closest('[data-k]'),c=t.closest('[data-cls],[data-cnt],[data-lvl]');
 const fa=document.activeElement,sel=fa&&fa.dataset?(fa.id?'#'+fa.id:['cls','cnt','lvl'].map(n=>fa.dataset[n]!=null?`[data-${n}="${fa.dataset[n]}"]`:null).find(Boolean)):null;
 if(c){if(c.dataset.cls!=null)lm.cls=+c.dataset.cls;if(c.dataset.cnt!=null)lm.count=+c.dataset.cnt;if(c.dataset.lvl!=null)lm.level=c.dataset.lvl}
 else if(t.id==='lmStart'){QS=buildQS();answers=[];qi=0;sc=0;ans=-1}
 else if(k&&ans<0){ans=+k.dataset.k;answers.push(ans);if(ans===QS[qi][2])sc++}
 else if(t.id==='lmHint'){$('#hint').textContent=QS[qi][3];return}
 else if(t.id==='lmNext'){qi++;ans=-1}
 else if(t.id==='lmRs'){qi=-1;sc=0;ans=-1}
 else return;
 rLM();
 const heading=$('#lmBox h2');
 heading.tabIndex=-1;
 const target=$('#lmNext')||(sel&&$('#lmBox').querySelector(sel))||heading;
 target.focus({preventScroll:true});
 if(!c)goTo(k?$('#lmBox .tot'):$('#lmBox'));
});
rLM();

/* الصفحة الرئيسية من شعار SCF + إخفاء الشريط الجانبي والبطاقات */
function goHome(){closeDrawer();$('#tabs [data-v="coa"]').click();q.value='';res.innerHTML='';pin=false;showClass(0);window.scrollTo({top:0,behavior:reduce?'auto':'smooth'})}
$('#home').addEventListener('click',goHome);$('#home2').addEventListener('click',goHome);
document.querySelectorAll('#tabs button').forEach(b=>b.title=b.textContent.trim());
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(document.body.classList.contains('side-open')){setOpen(false);$('#sideToggle').focus()}else if(sheet.classList.contains('open'))close()}});


const panels=[...document.querySelectorAll('.col-side .gl')];panels.forEach(p=>p.title=p.querySelector('h3').textContent);
const mq=matchMedia('(max-width:900px)');
function setOpen(o){document.body.classList.toggle('side-open',o);$('.work').inert=o;const b=$('#sideToggle'),t=o?'إغلاق القائمة':'فتح القائمة';b.setAttribute('aria-expanded',String(o));b.setAttribute('aria-label',t);b.title=t;b.querySelector('span').textContent=o?'إغلاق القائمة':'تصغير القائمة'}
function closeDrawer(){if(document.body.classList.contains('side-open'))setOpen(false)}
const setSide=m=>{document.body.classList.toggle('side-min',m);const b=$('#sideToggle'),t=m?'توسيع الشريط الجانبي':'تصغير الشريط الجانبي';b.setAttribute('aria-expanded',String(!m));b.setAttribute('aria-label',t);b.title=t;ls.set('scf.side',m?'1':'0')};
const setInfo=m=>{document.body.classList.toggle('info-min',m);const b=$('#infoToggle'),t=m?'إظهار البطاقات الجانبية':'إخفاء البطاقات الجانبية';b.setAttribute('aria-expanded',String(!m));b.setAttribute('aria-label',t);b.title=t;b.querySelector('span').textContent=m?'إظهار البطاقات':'إخفاء البطاقات';
  panels.forEach(p=>{if(m){p.tabIndex=0;p.setAttribute('role','button');p.setAttribute('aria-label',p.title)}else{p.removeAttribute('tabindex');p.removeAttribute('role');p.removeAttribute('aria-label')}});ls.set('scf.info',m?'1':'0')};
setSide(ls.get('scf.side')==='1');setInfo(ls.get('scf.info')==='1');
$('#sideToggle').addEventListener('click',()=>{if(mq.matches)setOpen(!document.body.classList.contains('side-open'));else setSide(!document.body.classList.contains('side-min'))});
$('#scrim').addEventListener('click',()=>setOpen(false));
function syncMenu(){setOpen(false);if(!mq.matches)setSide(ls.get('scf.side')==='1')}
syncMenu();
mq.addEventListener('change',syncMenu);
$('#infoToggle').addEventListener('click',()=>setInfo(!document.body.classList.contains('info-min')));
$('.col-side').addEventListener('click',e=>{const p=e.target.closest('.gl');if(p&&document.body.classList.contains('info-min')){setInfo(false);setTimeout(()=>p.scrollIntoView({block:'nearest',behavior:reduce?'auto':'smooth'}),60)}});
$('.col-side').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&document.body.classList.contains('info-min')&&e.target.classList.contains('gl')){e.preventDefault();e.target.click()}});

function applyTheme(light){
  document.documentElement.classList.toggle('light',light);
  $('#theme').textContent=light?'وضع داكن':'وضع فاتح';
  $('#theme').setAttribute('aria-pressed',String(light));
}
applyTheme(ls.get('scf.theme')==='light');
$('#theme').onclick=()=>{
  const light=!document.documentElement.classList.contains('light');
  applyTheme(light);
  ls.set('scf.theme',light?'light':'dark');
};
const tips=[
  'حدّد طبيعة الحساب أولاً، ثم اختر الجهة التي تزيد رصيده.',
  'في البيع بالأجل، ينشأ حق على الزبون قبل دخول المال إلى البنك.',
  'لا تضف الرسم القابل للاسترجاع إلى تكلفة الشراء في تمرين الفاتورة.',
  'قارن صافي التثبيت بقيمته الخام بعد طرح الاهتلاكات وخسائر القيمة.',
  'تحقّق من اختيار الحسابات حتى إذا تساوى مجموع المدين والدائن.',
  'راجع أرصدة الزبائن والمورّدين حسب جهة الرصيد قبل إعداد الميزانية.',
  'بعد الإقفال لا تجمع النتيجة المسجّلة في 120 أو 129 مع أرصدة الأعباء والمنتوجات.'
];
const day=new Date().getDay();
$('.tip').textContent=tips[day];
$('.lesson .num').textContent=String(day+1).padStart(2,'0');
let progress;
try{progress=JSON.parse(ls.get('scf.progress'))}catch{}
if(!progress||!['rounds','score','total'].every(k=>Number.isSafeInteger(progress[k])&&progress[k]>=0)||progress.score>progress.total)
  progress={rounds:0,score:0,total:0};
function showProgress(){
  $('#rounds').textContent=progress.rounds;
  if(progress.total)$('#rounds').closest('section').querySelector('.xs').textContent=
    `${progress.score} إجابة صحيحة من ${progress.total} · ${Math.round(progress.score*100/progress.total)}%`;
}
function saveRound(score,total){
  progress.rounds++;
  progress.score+=score;
  progress.total+=total;
  ls.set('scf.progress',JSON.stringify(progress));
  showProgress();
}
showProgress();
function restoreRoute(){
  hideSheet();
  restoring=true;
  try{
    const path=location.hash.slice(2);
    navStack.length=0;
    const view=Object.keys(routes).find(k=>routes[k]===path)||'coa';
    const account=path.match(/^account\/(\d+)$/);
    const group=path.match(/^class\/([1-7])$/);
    const target=account&&X(account[1]);
    $('#tabs [data-v="'+view+'"]').click();
    if(target){
      pin=true;
      showClass(target.i);
      openAcc(target.i,target.j);
    }else if(group){
      pin=true;
      showClass(Number(group[1])-1);
      goTo(accs);
    }else window.scrollTo(0,0);
  }finally{restoring=false}
}
window.addEventListener('beforeunload',e=>{
  if(financial.unsaved()){
    e.preventDefault();
    e.returnValue=true;
  }
});
window.addEventListener('hashchange',restoreRoute);
if(location.hash)restoreRoute();
})();
