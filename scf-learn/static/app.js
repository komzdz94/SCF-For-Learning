(async function(){
if(!window.SCFEngine)throw new Error('تعذّر تحميل ملف المحرك (statements.js). افتح الموقع عبر رابطه، وليس كملف محلي. وللعرض بلا خادم استعمل ملف scf-learn-offline.html.');
const {buildStatements}=window.SCFEngine;
const content=window.SCF_DATA || await fetch('/api/content',{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error('الخادم أعاد الحالة '+r.status);return r.json()}).catch(e=>{throw new Error('تعذّر تحميل المحتوى من الخادم. إن فتحتَ الملف مباشرة من الحاسوب فافتح الموقع عبر رابطه، وإن كان الخادم قد نام فانتظر نحو دقيقة ثم أعد تحميل الصفحة. ('+(e&&e.message||e)+')')});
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
showClass(1);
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
function close(){
  if(!sheet.classList.contains('open'))return;
  sheet.classList.remove('open');
  if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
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
  if(row){row.classList.remove('pulse');void row.offsetWidth;row.classList.add('pulse')}
}
sheet.addEventListener('click',e=>{if(e.target.closest('#close'))close();else if(e.target.closest('#back'))goBack();const b=e.target.closest('.acc');if(b){navStack.push([+sheet.dataset.i,+sheet.dataset.j]);openAcc(+b.dataset.i,+b.dataset.j,true)}});

const ALL=C.flatMap((k,i)=>k.a.map((a,j)=>({i,j,a})));
const nz=s=>s.replace(/[\u064B-\u0652]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').toLowerCase();
const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),X=c=>ALL.find(x=>x.a[0]===c);

const {digits,amount,evaluate}=window.SCFPractice;
const set=(rows,source)=>rows.splice(0,rows.length,...source.map(([c,s,v])=>({c,s,v})));
const blankRow=(s='d')=>({c:'',s,v:0});
const search=(value,limit=12)=>{
  const term=nz(digits(value).trim());
  return ALL.filter(({a})=>nz(a.slice(0,3).join(' ')).includes(term)).slice(0,limit);
};
function suggest(value){
  const choices=search(value).map(({a})=>new Option(a[1]+' · '+a[2],a[0]));
  $('#accounts').replaceChildren(...choices);
}
function rowH(l,n,group){
  const id=group+'-'+n;
  const code=X(l.c);
  return `<div class="row">
    <div class="field"><input list="accounts" autocomplete="off" placeholder="رقم الحساب أو اسمه" value="${esc(l.search??l.c)}" data-n="${n}" data-f="c" aria-label="الحساب" aria-describedby="${id}-name" aria-invalid="${!!l.accountError}">
    <small id="${id}-name" class="account-name">${l.accountError||code?.a[1]||''}</small></div>
    <select data-n="${n}" data-f="s" aria-label="الجهة"><option value="d"${l.s==='d'?' selected':''}>مدين</option><option value="c"${l.s==='c'?' selected':''}>دائن</option></select>
    <div class="field"><input type="text" inputmode="decimal" autocomplete="off" value="${esc(l.raw??fmt(l.v))}" data-n="${n}" data-f="v" aria-label="المبلغ" aria-describedby="${id}-error" aria-invalid="${!!l.error}">
    <small id="${id}-error" role="alert">${l.error||''}</small></div>
    <button class="chip" data-del="${n}" aria-label="حذف السطر ${n+1}">حذف</button></div>`;
}
function bind(box,getRows,render,update){
  box.addEventListener('focusin',({target:t})=>{
    if(t.dataset.f==='c'){suggest('');t.select()}
    if(t.dataset.f==='v')t.select();
  });
  box.addEventListener('input',({target:t})=>{
    const row=getRows()[t.dataset.n];
    if(!row)return;
    const name=t.parentElement.querySelector('small');
    if(t.dataset.f==='v'){
      const result=amount(t.value);
      row.raw=t.value;
      row.v=result.v;
      row.error=result.error;
      name.textContent=row.error||'';
      t.setAttribute('aria-invalid',String(!!row.error));
    }else if(t.dataset.f==='c'){
      const code=digits(t.value.trim());
      suggest(code);
      row.search=t.value;
      row.c=X(code)?code:'';
      row.accountError=code && !row.c?'اختر حساباً من الاقتراحات':'';
      name.textContent=row.accountError||X(row.c)?.a[1]||'';
      t.setAttribute('aria-invalid',String(!!row.accountError));
    }else if(t.dataset.f==='s')row.s=t.value;
    else return;
    update();
  });
  box.addEventListener('focusout',({target:t})=>{
    const row=getRows()[t.dataset.n];
    if(!row)return;
    if(t.dataset.f==='v'&&!row.error){
      delete row.raw;
      t.value=fmt(row.v);
    }
    if(t.dataset.f==='c'&&row.c){delete row.search;t.value=row.c}
  });
  box.addEventListener('click',e=>{
    const b=e.target.closest('[data-del]');
    if(!b)return;
    const n=+b.dataset.del;
    getRows().splice(n,1);
    render();
    box.querySelectorAll('[data-f="c"]')[Math.max(0,n-1)]?.focus();
  });
}

/* tabs + search */
const fsEditor=$('#fsEditor'),fsSub=$('#fsSub'),fsGroup=$('#fsGroup');
const setGroup=o=>{fsSub.hidden=!o;fsGroup.setAttribute('aria-expanded',String(o))};
$('#tabs').addEventListener('click',e=>{
  if(e.target.closest('#fsGroup')){setGroup(fsSub.hidden);return}
  const b=e.target.closest('[data-v]');if(!b)return;
  const inFs=b.dataset.v.startsWith('fs-');
  document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x===b));
  fsGroup.classList.toggle('has-on',inFs);
  if(inFs){setGroup(true);$('#v-'+b.dataset.v+' .fs-slot').appendChild(fsEditor)}
  document.querySelectorAll('.view').forEach(v=>v.hidden=v.id!=='v-'+b.dataset.v);sheet.classList.remove('open');
  closeDrawer();
  navigate(routes[b.dataset.v]);
  if(!restoring)window.scrollTo(0,0);
});
const q=$('#q'),res=$('#res');
q.addEventListener('input',()=>{const t=nz(digits(q.value).trim());if(!t){res.innerHTML='';return}const r=search(t);res.innerHTML=r.length?r.map(x=>`<button class="acc" style="--c:${C[x.i].c}" data-i="${x.i}" data-j="${x.j}"><b>${x.a[0]}</b><span>${x.a[1]}<small>${x.a[2]}</small></span></button>`).join(''):'<div class="hint">لا توجد نتائج. جرّب رقماً أو جزءاً من الاسم.</div>'});
res.addEventListener('click',e=>{const b=e.target.closest('.acc');if(!b)return;pin=true;showClass(+b.dataset.i);openAcc(+b.dataset.i,+b.dataset.j)});
/* journal simulator */

const lines=[];
let cur=-1;
const blank=()=>lines.splice(0,lines.length,blankRow(),blankRow('c'));
function explanation(row){
  const a=X(row.c)?.a;
  if(!a)return '';
  if(!['مدين','دائن'].includes(a[4]))return `رصيده الطبيعي «${a[4]}»، لذا يُحدَّد الأثر بحسب الحالة.`;
  const side=row.s==='d'?'مدين':'دائن';
  return `رصيده الطبيعي ${a[4]}، فالتسجيل في ال${side} ${side===a[4]?'يزيد':'ينقص'} رصيده.`;
}
function updateJE(){
  const sol=OPS[cur]?.[2];
  const {debit,credit,invalid,empty,balanced,correct}=evaluate(lines,sol);
  $('#jeBox').querySelectorAll('[data-why]').forEach((node,i)=>node.textContent=explanation(lines[i]));
  const status=invalid?'صحّح المبالغ واختر حساباً لكل مبلغ':empty?'أدخل المبالغ':balanced?'القيد متوازن':'غير متوازن، الفرق '+fmt(Math.abs(debit-credit)/100);
  const summary=$('#jeTotal');
  summary.className='tot '+(balanced?'ok':invalid||!empty?'bad':'');
  summary.textContent=`مدين ${fmt(debit/100)} دج — دائن ${fmt(credit/100)} دج — ${status}`;
  $('#correction').textContent=!sol||!balanced?'':correct?'مطابق للحل النموذجي. راجع أثر كل سطر أعلاه.':'القيد متوازن لكنه يختلف عن الحل. راجع أرقام الحسابات والجهات والمبالغ.';
  $('#jePost').disabled=!balanced;
}
function rJE(){
  const exercise=OPS[cur];
  $('#jeBox').innerHTML=`<p>${exercise?exercise[1]:'قيد حرّ. اختر الحسابات والجهات وأدخل المبالغ.'}</p>`+
    lines.map((l,i)=>rowH(l,i,'je')+'<p class="why" data-why></p>').join('')+
    `<div class="chips"><button class="chip" id="jeAdd">إضافة سطر</button>
    ${exercise?'<button class="chip" id="jeSol">اعرض الحل النموذجي</button>':''}
    <button class="chip" id="jeRst">إعادة ضبط</button></div>
    <div class="tot" id="jeTotal" role="status"></div><p id="correction" aria-live="polite"></p>
    <button class="chip" id="jePost">عرض أثر القيد في القوائم</button>
    <p class="mut xs">تُضاف معاينة القيد إلى أرصدة السنة الحالية حتى تُلغيها. التوازن وحده لا يضمن صحة المعالجة.</p>`;
  updateJE();
}
$('#ops').innerHTML=OPS.map((o,n)=>`<button class="chip" data-n="${n}">${n+1}. ${o[0]}</button>`).join('')+'<button class="chip on" data-n="-1">قيد حر</button>';
$('#ops').addEventListener('click',e=>{
  const b=e.target.closest('[data-n]');
  if(!b)return;
  cur=+b.dataset.n;
  $('#ops').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
  blank();
  rJE();
});
$('#jeBox').addEventListener('click',({target:t})=>{
  if(t.id==='jeAdd')lines.push(blankRow());
  else if(t.id==='jeSol')set(lines,OPS[cur][2]);
  else if(t.id==='jeRst')blank();
  else if(t.id==='jePost'){
    preview=lines.filter(l=>l.v).map(({c,s,v})=>({c,s,v}));
    chooseYear(0);
    $('#tabs [data-v="fs-bil"]').click();
    goTo($('#outBil'));
    return;
  }else return;
  rJE();
  if(t.id==='jeAdd')$('#jeBox').querySelectorAll('[data-f="c"]')[lines.length-1].focus();
  else $('#'+t.id)?.focus();
});
bind($('#jeBox'),()=>lines,rJE,updateJE);
blank();
rJE();

/* financial statements builder */

const years=[[],[]];
let year=0,preview=[];
const yearNames=['N','N-1'];
set(years[0],TB);
function chooseYear(i){
  year=i;
  ['current','prior'].forEach((id,j)=>{
    $('#'+id).setAttribute('aria-pressed',String(i===j));
    $('#'+id).classList.toggle('on',i===j);
  });
  rFS();
}
function rFS(){
  $('#yearNote').textContent='تعديل ميزان السنة '+yearNames[year]+'. أرصدة السنتين مستقلة. المبالغ بالدينار الجزائري.';
  $('#fsBox').innerHTML=years[year].map((l,i)=>rowH(l,i,'fs')).join('')+
    '<div id="fsTotal" class="tot" role="status"></div>';
  updateFS();
}
const money=c=>c==null?'—':c<0?'('+fmt(-c/100)+')':fmt(c/100);
function table(layout,current,prior){
  const assets=layout.cols.length>1;
  return `<div class="scroll"><table class="stmt"><caption>${layout.title_fr}<small>${layout.title_ar}</small></caption>
    <thead><tr><th>Libellé · البند</th>${assets?'<th>Brut</th><th>Amort./Prov.</th><th>Net N</th>':'<th>N</th>'}<th dir="ltr">${assets?'Net ':''}N-1</th></tr></thead><tbody>`+
    current.rows.map(r=>{
      const prev=prior?.by[r.id]?.[assets?'net':'val'];
      const cells=r.kind==='header'?`<td colspan="${layout.cols.length+1}"></td>`:
        [...layout.cols.map(c=>r[c]),prev].map(v=>`<td class="n" dir="ltr">${money(v)}</td>`).join('');
      return `<tr class="k-${r.kind} lv${r.lvl}${r.kind==='item'&&!r.covered?' na':''}"><td>${r.fr}<small>${r.ar}</small></td>${cells}</tr>`;
    }).join('')+'</tbody></table></div>';
}
function updateFS(){
  const inputs=[[...years[0],...preview],years[1]];
  const states=inputs.map(rows=>evaluate(rows));
  const [R,P]=inputs.map((rows,i)=>i===1 && states[i].empty?null:buildStatements(ST,rows.filter(l=>l.c&&!l.error)));
  const state=states[year];
  $('#fsTotal').className='tot '+(state.balanced?'ok':state.invalid||!state.empty?'bad':'');
  $('#fsTotal').textContent=`${yearNames[year]} · مدين ${money(state.debit)} — دائن ${money(state.credit)} · ${state.invalid?'صحّح الحسابات والمبالغ':state.empty?'أدخل الأرصدة':state.balanced?'متوازن':'غير متوازن'}`;
  const notes=[];
  for(const [i,r] of [R,P].entries()){
    const prefix=yearNames[i]+' · ';
    if(states[i].invalid)notes.push(prefix+'يوجد إدخال غير صالح. القوائم غير مكتملة.');
    if(!r)continue;
    if(inputs[i].some(l=>['120','129'].includes(l.c)&&l.v))notes.push(prefix+'رصيد بعد الإقفال. لا يمكن استنتاج تفاصيل حساب النتائج من رصيد النتيجة وحده.');
    if(states[i].empty)notes.push(prefix+'أدخل الأرصدة لعرض النتائج.');
    if(!r.checks.tbBalanced)notes.push(prefix+'ميزان المراجعة غير متوازن، الفرق '+money(Math.abs(r.totals.D-r.totals.K)));
    if(!r.checks.bilanBalanced)notes.push(prefix+'الأصول لا تساوي الخصوم، الفرق '+money(Math.abs(r.assets-r.liabilities)));
    for(const u of [...r.unmapped,...r.warnings])notes.push(prefix+u.code+' — '+u.reason);
  }
  const diag=notes.length?`<div class="tot bad">${notes.join('<br>')}</div>`:'';
  const details=preview.length?`<div class="tot">معاينة القيد المضاف إلى السنة N · ${preview.map(l=>l.c+' '+(l.s==='d'?'مدين':'دائن')+' '+fmt(l.v)).join('، ')} <button data-undo class="chip">إلغاء المعاينة</button></div>`:'';
  const foot='<p class="why">المبالغ بالدينار الجزائري. للتدريب على إعداد القوائم المالية. الشكل من ملحقات قرار 26 جويلية 2008 كما نُقلت في مرجع جامعي. الترجمة غير رسمية. أضف أرصدة N-1 للمقارنة. تُعرض القيم السالبة بين قوسين.</p>';
  const net='النتيجة الصافية للسنة المالية '+money(R.result);
  $('#outTcr').innerHTML=details+diag+table(ST.tcr,R.tcr,P?.tcr)+(notes.length?'':`<div class="tot">${net}</div>`)+foot;
  $('#outBil').innerHTML=details+diag+table(ST.bilan_actif,R.actif,P?.actif)+table(ST.bilan_passif,R.passif,P?.passif)+(notes.length?'':'<div class="tot ok">الأصول = الخصوم</div>')+foot;
  $('#fsPrint').disabled=states.some(s=>s.invalid)||states[0].empty;
}
$('#current').onclick=()=>chooseYear(0);
$('#prior').onclick=()=>chooseYear(1);
$('#fsPrint').onclick=()=>window.print();
$('#fsLoad').onclick=()=>{set(years[year],TB);rFS()};
$('#fsClear').onclick=()=>{
  if(years[year].length&&!confirm('إفراغ أرصدة السنة '+yearNames[year]+'؟'))return;
  years[year]=[];
  rFS();
};
$('#fsAdd').onclick=()=>{
  years[year].push(blankRow());
  rFS();
  $('#fsBox').querySelectorAll('[data-f="c"]')[years[year].length-1].focus();
};
document.addEventListener('click',e=>{
  if(e.target.closest('[data-undo]')){preview=[];updateFS()}
});
bind($('#fsBox'),()=>years[year],rFS,updateFS);
rFS();

/* learning mode: أسئلة مصاغة يدوياً + أسئلة تُولَّد من المدونة كلها (اسم، رقم، وظيفة) */
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const mk=(p,opts,ci,h,e)=>{const ord=shuf(opts.map((_,k)=>k));return[p,ord.map(k=>opts[k]),ord.indexOf(ci),h,e]};
const flat=C.flatMap((k,i)=>k.a.map(a=>({i,k,a})));
const lm={cls:0,count:10,level:'all'};let QS=[],qi=-1,sc=0,ans=-1;
function genQ(x,pool){
  const {a,k}=x,same=pool.filter(y=>y.k===k&&y.a[0]!==a[0]),near=same.filter(y=>y.a[0].length===a[0].length);
  const pick=(arr,f)=>{const seen=new Set([f(x)]),out=[];for(const y of shuf(arr)){const v=f(y);if(v&&!seen.has(v)){seen.add(v);out.push(v)}if(out.length===3)break}return out};
  const types=['name','code'];if(a[3]&&a[3].length>20)types.push('desc');
  const t=types[Math.floor(Math.random()*types.length)],hint=`الصنف ${k.n}: ${k.ar}`,info=`${a[0]} — ${a[1]} (${a[2]}). ${a[3]||''}`.trim();
  if(t==='name'){const d=pick(same.length>=3?same:pool,y=>y.a[1]);return d.length<3?null:mk(`ما اسم الحساب رقم ${a[0]}؟`,[a[1],...d],0,hint,info)}
  if(t==='code'){const d=pick(near.length>=3?near:same.length>=3?same:pool,y=>y.a[0]);return d.length<3?null:mk(`ما رقم الحساب «${a[1]}»؟`,[a[0],...d],0,hint,info)}
  const d=pick(same.length>=3?same:pool,y=>y.a[3]);return d.length<3?null:mk(`أي وصف يطابق الحساب ${a[0]} («${a[1]}»)؟`,[a[3],...d],0,hint,info)}
function buildQS(){
  const pool=flat.filter(x=>(!lm.cls||x.k.n===lm.cls)&&(lm.level==='all'||!x.a[7])),out=[];
  if(!lm.cls)shuf(Q).slice(0,Math.round(lm.count*.3)).forEach(z=>out.push(mk(z[0],z[1],z[2],z[3],z[4])));
  for(const x of shuf(pool)){if(out.length>=lm.count)break;const z=genQ(x,pool.length>=12?pool:flat);if(z)out.push(z)}
  return shuf(out)}
function rLM(){const b=$('#lmBox');
 if(qi<0){const chip=(on,attr,v,t)=>`<button class="chip${on?' on':''}" ${attr}="${v}">${t}</button>`;
  b.innerHTML=`<h2>اختر المجال</h2><p class="why">الأسئلة تغطي أسماء الحسابات وأرقامها ووظائفها من المدونة كلها، وتُختار عشوائياً في كل جولة، ومعها أسئلة قيود ومفاهيم عند اختيار «كل الأصناف».</p><h3 class="lmh">الصنف</h3><div class="chips">`+[0,1,2,3,4,5,6,7].map(n=>chip(lm.cls===n,'data-cls',n,n?'الصنف '+n:'كل الأصناف')).join('')+`</div><h3 class="lmh">عدد الأسئلة</h3><div class="chips">`+[5,10,20].map(n=>chip(lm.count===n,'data-cnt',n,n)).join('')+`</div><h3 class="lmh">الحسابات</h3><div class="chips">`+chip(lm.level==='all','data-lvl','all','كل الحسابات')+chip(lm.level==='main','data-lvl','main','الرئيسية فقط (رقمان)')+`</div><div class="lm-go"><button class="chip primary" id="lmStart">ابدأ</button></div>`;return}
 if(qi>=QS.length){
   saveRound(sc,QS.length);
   if(!window.SCF_DATA)fetch('/api/attempts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({score:sc,total:QS.length})})
     .then(r=>{if(!r.ok)throw Error()})
     .catch(()=>{const note=$('#sync');if(note)note.textContent='تعذّر تسجيل المحاولة على الخادم. نتيجتك ظاهرة هنا.'});
b.innerHTML=`<h2>النتيجة: ${sc} من ${QS.length}</h2><p>${sc===QS.length?'أحسنت.':'راجع بطاقات الحسابات المرتبطة بالأسئلة التي أخطأت فيها، ثم جرّب جولة جديدة.'}</p><p class="mut" id="sync" role="status"></p><button class="chip" id="lmRs">جولة جديدة</button>`;return}
 const z=QS[qi];b.innerHTML=`<p class="why">السؤال ${qi+1} من ${QS.length} · تدريب على المدونة المحاسبية</p><h2>${z[0]}</h2>`+z[1].map((o,k)=>`<button class="opt${ans<0?'':k===z[2]?' right':k===ans?' wrong':''}" data-k="${k}"${ans<0?'':' disabled'}>${o}${ans>=0&&k===z[2]?' ✓':''}</button>`).join('')+(ans<0?'<button class="chip" id="lmHint">تلميح</button><p class="why" id="hint"></p>':`<div class="tot ${ans===z[2]?'ok':'bad'}">${ans===z[2]?'إجابة صحيحة':'إجابة خاطئة'}: ${z[4]}</div><button class="chip" id="lmNext">${qi+1<QS.length?'السؤال التالي':'عرض النتيجة'}</button>`)}
$('#lmBox').addEventListener('click',e=>{const t=e.target,k=t.closest('[data-k]'),c=t.closest('[data-cls],[data-cnt],[data-lvl]');
 const fa=document.activeElement,sel=fa&&fa.dataset?(fa.id?'#'+fa.id:['cls','cnt','lvl'].map(n=>fa.dataset[n]!=null?`[data-${n}="${fa.dataset[n]}"]`:null).find(Boolean)):null;
 if(c){if(c.dataset.cls!=null)lm.cls=+c.dataset.cls;if(c.dataset.cnt!=null)lm.count=+c.dataset.cnt;if(c.dataset.lvl!=null)lm.level=c.dataset.lvl}
 else if(t.id==='lmStart'){QS=buildQS();qi=0;sc=0;ans=-1}
 else if(k&&ans<0){ans=+k.dataset.k;if(ans===QS[qi][2])sc++}
 else if(t.id==='lmHint'){$('#hint').textContent=QS[qi][3];return}
 else if(t.id==='lmNext'){qi++;ans=-1}
 else if(t.id==='lmRs'){qi=-1;sc=0;ans=-1}
 else return;
 rLM();const nx=$('#lmNext'),el=sel&&$('#lmBox').querySelector(sel);(nx||el||$('#lmBox h2')).focus&&((nx||el||$('#lmBox h2')).tabIndex>=-1,(nx||el||$('#lmBox h2')).focus())});
rLM();

/* الصفحة الرئيسية من شعار SCF + إخفاء الشريط الجانبي والبطاقات */
function goHome(){closeDrawer();$('#tabs [data-v="coa"]').click();q.value='';res.innerHTML='';pin=false;showClass(1);window.scrollTo({top:0,behavior:reduce?'auto':'smooth'})}
$('#home').addEventListener('click',goHome);$('#home2').addEventListener('click',goHome);
document.querySelectorAll('#tabs button').forEach(b=>b.title=b.textContent.trim());
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(document.body.classList.contains('side-open'))setOpen(false);else if(sheet.classList.contains('open'))close()}});


const panels=[...document.querySelectorAll('.col-side .gl')];panels.forEach(p=>p.title=p.querySelector('h3').textContent);
const mq=matchMedia('(max-width:900px)');
function setOpen(o){document.body.classList.toggle('side-open',o);const b=$('#sideToggle'),t=o?'إغلاق القائمة':'فتح القائمة';b.setAttribute('aria-expanded',String(o));b.setAttribute('aria-label',t);b.title=t;b.querySelector('span').textContent=o?'إغلاق القائمة':'تصغير القائمة'}
function closeDrawer(){if(document.body.classList.contains('side-open'))setOpen(false)}
const setSide=m=>{document.body.classList.toggle('side-min',m);const b=$('#sideToggle'),t=m?'توسيع الشريط الجانبي':'تصغير الشريط الجانبي';b.setAttribute('aria-expanded',String(!m));b.setAttribute('aria-label',t);b.title=t;ls.set('scf.side',m?'1':'0')};
const setInfo=m=>{document.body.classList.toggle('info-min',m);const b=$('#infoToggle'),t=m?'إظهار البطاقات الجانبية':'إخفاء البطاقات الجانبية';b.setAttribute('aria-expanded',String(!m));b.setAttribute('aria-label',t);b.title=t;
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
  restoring=true;
  try{
    const path=location.hash.slice(2);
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
window.addEventListener('hashchange',restoreRoute);
if(location.hash)restoreRoute();
})();
