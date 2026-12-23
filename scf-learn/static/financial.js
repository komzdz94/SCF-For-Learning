(function(root){
'use strict';
root.SCFFinancial=function({ST,TB,ALL,X,esc,fmt}){
  const {amount,evaluate,matchAccounts}=root.SCFPractice;
  const {buildStatements}=root.SCFEngine;
  const {sectionOf,labels,analyze,parseFile}=root.SCFImport;
  const $=s=>document.querySelector(s);
  const blank=()=>({c:'',s:'d',v:0});
  const empty=()=>[blank(),{...blank(),s:'c'}];
  const years=[0,1].map(()=>({income:empty(),balance:empty()}));
  const names=['N','N-1'];
  const box=$('#fsBox'),dialog=$('#fsDialog'),body=$('#fsBody');
  let section='income',year=0,preview=[],revision=0;
  const rows=()=>years[year][section];
  const money=c=>c==null?'—':c<0?'('+fmt(-c/100)+')':fmt(c/100);
  const title=()=>labels[section]+' · '+names[year];
  const notice=text=>{
    $('#fsNotice').textContent=text;
    box.querySelector('.undo-delete')?.remove();
  };
  const populated=list=>list.some(r=>r.c||r.v||r.error);
  const sample=kind=>TB.filter(([c])=>sectionOf(c)===kind).map(([c,s,v])=>({c,s,v}));
  const classes=()=>section==='income'?[6,7]:[1,2,3,4,5];
  const storageKey='scf.statements.v1',remember=$('#saveDraft'),draftNote=$('#draftNote');
  let saved=false;
  function restoreDraft(){
    remember.checked=false;
    try{
      const data=JSON.parse(sessionStorage.getItem(storageKey));
      if(!data)return;
      const restored=[0,1].map(i=>Object.fromEntries(['income','balance'].map(kind=>{
        const list=data.years[i][kind];
        if(!Array.isArray(list)||!list.length||list.length>500)throw Error();
        return [kind,list.map(({c,s,raw})=>{
          if(typeof c!=='string'||(c&&(!X(c)||sectionOf(c)!==kind))||
             !['c','d'].includes(s)||typeof raw!=='string')throw Error();
          const parsed=amount(raw);
          return {c,s,...parsed,...(parsed.error?{raw}:{})};
        })];
      })));
      years.splice(0,2,...restored);
      year=data.year===1?1:0;
      remember.checked=true;
      saved=true;
    }catch{
      draftNote.textContent='تعذّر استرجاع الأرصدة من هذا التبويب. احتفظ بنسخة CSV قبل المغادرة.';
    }
  }
  function saveDraft(){
    try{
      saved=false;
      if(remember.checked){
        const data=years.map(y=>Object.fromEntries(Object.entries(y).map(([kind,list])=>
          [kind,list.map(({c,s,v,raw})=>({c,s,raw:raw??(v?String(v):'')}))])));
        sessionStorage.setItem(storageKey,JSON.stringify({years:data,year}));
        saved=true;
        draftNote.textContent='حُفظت الأرصدة في هذا التبويب فقط. معاينة القيد مؤقتة ولا تُحفظ.';
      }else{
        sessionStorage.removeItem(storageKey);
        draftNote.textContent='الأرصدة مؤقتة. فعّل الحفظ أو نزّل CSV لكل قسم وسنة قبل المغادرة.';
      }
    }catch{
      remember.checked=false;
      try{sessionStorage.removeItem(storageKey)}catch{}
      draftNote.textContent='تعذّر تحديث الحفظ في المتصفح. نزّل نسخة CSV قبل المغادرة.';
    }
  }
  restoreDraft();
  remember.onchange=saveDraft;
  const unsaved=()=>!saved&&years.some(y=>populated(y.income)||populated(y.balance));
  const placements=new Map();
  function close(){
    revision++;
    if(dialog.open)dialog.close();
    body.replaceChildren();
  }
  function open(name,html){
    revision++;
    $('#fsDialogTitle').textContent=name;
    body.innerHTML=html;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  $('#fsClose').onclick=close;
  dialog.oncancel=()=>{revision++};
  function describe(l){
    if(!l.c)return '';
    const key=l.c+l.s;
    if(placements.has(key))return placements.get(key);
    const report=buildStatements(ST,[{...l,v:1}]);
    const tables=section==='income'?[['',report.tcr]]:[['الأصول · ',report.actif],['الخصوم · ',report.passif]];
    for(const [place,t] of tables){
      const item=t.rows.find(r=>r.kind==='item'&&(r.val||r.brut||r.amort));
      if(item){
        const label=place+item.ar+(item.amort?' · خصم':'');
        placements.set(key,label);
        return label;
      }
    }
    return 'بلا بند مباشر · اختر حساباً تفصيلياً';
  }
  function rowHTML(l,i){
    const a=X(l.c)?.a;
    return `<div class="row" data-row="${i}">
      <div class="field">
        <button class="account-select" data-pick="${i}" aria-haspopup="dialog" aria-label="${a?'تغيير الحساب '+l.c+' '+a[1]:'اختيار حساب للسطر '+(i+1)}">
          ${a?'<b dir="ltr">'+l.c+'</b><span>'+a[1]+'</span>':'<span>اختر حساباً</span>'}<i aria-hidden="true"></i>
        </button>
        <small class="account-place">${describe(l)}</small>
      </div>
      <select data-f="s" aria-label="جهة الرصيد للسطر ${i+1}">
        <option value="d"${l.s==='d'?' selected':''}>مدين</option>
        <option value="c"${l.s==='c'?' selected':''}>دائن</option>
      </select>
      <div class="field">
        <input data-f="v" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${esc(l.raw??(l.v?fmt(l.v):''))}"
          aria-label="المبلغ للسطر ${i+1}" aria-invalid="${!!l.error}" aria-describedby="fsError${i}">
        <small role="alert" id="fsError${i}">${l.error||''}</small>
      </div>
      <button class="chip remove-row" data-remove="${i}" aria-label="حذف السطر ${i+1}">حذف</button>
    </div>`;
  }
  function render(){
    $('#fsTitle').textContent=section==='balance'?'أرصدة الميزانية':'أرصدة الأعباء والمنتوجات';
    $('#yearNote').textContent=names[year]+' · '+(section==='balance'?'الأصناف 1 إلى 5':'الصنفان 6 و7')+' · بالدينار الجزائري';
    for(const [i,id] of ['#current','#prior'].entries()){
      $(id).classList.toggle('on',year===i);
      $(id).setAttribute('aria-pressed',String(year===i));
    }
    box.innerHTML='<div class="row row-titles" aria-hidden="true"><span>الحساب والبند</span><span>جهة الرصيد</span><span>المبلغ (دج)</span><span>حذف</span></div>'+
      rows().map(rowHTML).join('');
    $('#fsAdd').disabled=rows().length>=500;
    update();
  }
  function chooseYear(n){year=n;notice('');render()}
  function pick(i){
    const entry=rows()[i]||blank();
    open('اختيار حساب · '+title(),`<div class="picker-controls">
      <input id="pickText" type="search" placeholder="رقم الحساب أو اسمه بالعربية أو الفرنسية" aria-label="البحث عن حساب" autocomplete="off">
      <select id="pickClass" aria-label="تصفية حسب الصنف"><option value="">كل الأصناف</option>
      ${classes().map(c=>'<option value="'+c+'">الصنف '+c+'</option>').join('')}</select>
      </div><div id="pickList" class="pick-list"></div>`);
    const search=$('#pickText'),filter=$('#pickClass'),list=$('#pickList');
    function refresh(){
      const options=matchAccounts(ALL.filter(({a})=>sectionOf(a[0])===section&&a[0].startsWith(filter.value)),search.value);
      list.innerHTML=options.map(({a})=>`<button class="pick-item" data-code="${a[0]}" aria-pressed="${a[0]===entry.c}">
        <b>${a[0]}</b><span>${a[1]}<small dir="ltr">${a[2]}</small></span></button>`).join('')||
        '<p class="mut">لا يوجد حساب مطابق في '+labels[section]+'. راجع الرقم أو الصنف.</p>';
      list.scrollTop=0;
    }
    refresh();
    search.oninput=refresh;
    filter.onchange=refresh;
    search.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();list.querySelector('button')?.click()}
      if(e.key==='ArrowDown'){e.preventDefault();list.querySelector('button')?.focus()}
    };
    list.onkeydown=e=>{
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      e.preventDefault();
      if(e.key==='ArrowDown')e.target.nextElementSibling?.focus();
      else (e.target.previousElementSibling||search).focus();
    };
    list.onclick=e=>{
      const option=e.target.closest('[data-code]');
      if(!option)return;
      const code=option.dataset.code;
      if(!rows()[i])rows().push(entry);
      if(entry.c!==code){
        entry.c=code;
        const normal=X(code).a[4];
        if(normal==='دائن'||normal==='مدين')entry.s=normal==='دائن'?'c':'d';
      }
      close();notice('');render();
      box.querySelector('[data-row="'+i+'"] [data-f="v"]').focus();
    };
    search.focus();
  }
  box.onclick=e=>{
    const pickBtn=e.target.closest('[data-pick]'),remove=e.target.closest('[data-remove]');
    if(pickBtn)pick(+pickBtn.dataset.pick);
    if(remove){
      const i=+remove.dataset.remove;
      const [removed]=rows().splice(i,1);
      const last=!rows().length;
      if(!rows().length)rows().push(blank());
      notice('');render();
      if(populated([removed])){
        const undo=document.createElement('button');
        undo.className='chip undo-delete';undo.textContent='تراجع عن حذف السطر '+(i+1);
        undo.onclick=()=>{
          rows().splice(i,last?1:0,removed);notice('');render();
          box.querySelector('[data-pick="'+i+'"]').focus();
        };
        box.insertBefore(undo,box.querySelector('[data-row="'+i+'"]'));
        undo.focus({preventScroll:true});
      }
    }
  };
  box.oninput=({target:t})=>{
    const row=t.closest('[data-row]');
    if(!row)return;
    const entry=rows()[row.dataset.row];
    if(t.dataset.f==='v'){
      const parsed=amount(t.value);
      entry.raw=t.value;
      entry.v=parsed.v;
      entry.error=parsed.error;
      t.setAttribute('aria-invalid',String(!!entry.error));
      t.nextElementSibling.textContent=entry.error||'';
    }else if(t.dataset.f==='s'){
      entry.s=t.value;
      row.querySelector('.account-place').textContent=describe(entry);
    }else return;
    notice('');update();
  };
  box.addEventListener('focusin',e=>{if(e.target.dataset.f==='v')e.target.select()});
  box.addEventListener('focusout',({target:t})=>{
    if(t.dataset.f!=='v')return;
    const entry=rows()[t.closest('[data-row]').dataset.row];
    if(entry&&!entry.error){delete entry.raw;t.value=entry.v?fmt(entry.v):''}
  });
  $('#current').onclick=()=>chooseYear(0);
  $('#prior').onclick=()=>chooseYear(1);
  $('#fsPrint').onclick=()=>window.print();
  $('#fsAdd').onclick=()=>pick(rows().length);
  $('#fsClear').onchange=e=>{
    const target=Number(e.target.value);
    e.target.value='';
    const clear=()=>{
      years[target][section]=empty();
      if(target===0)preview=[];
      close();chooseYear(target);
      notice('تم إفراغ '+title()+'. اختر الحسابات وأدخل الأرصدة يدوياً.');
      box.querySelector('[data-pick]').focus({preventScroll:true});
    };
    if(!populated(years[target][section])&&!(target===0&&preview.length))return clear();
    open('إفراغ '+labels[section]+' · '+names[target],
      '<p>سيتم حذف أرصدة هذا القسم للسنة المحددة فقط، مع الإبقاء على السنة الأخرى والقسم الآخر.'+
      (target===0&&preview.length?' ستُلغى معاينة القيد المؤقتة.':'')+'</p><button class="chip danger" id="confirmClear">تأكيد الإفراغ</button>');
    $('#confirmClear').onclick=clear;
  };
  $('#fsLoad').onclick=()=>{
    const result=buildStatements(ST,sample('income')).result;
    open('حالة تدريبية · '+names[year],`<p>مؤسسة تجارية حققت مبيعات بقيمة ${fmt(TB.find(([c])=>c==='70')[2])} دج. صافي النتيجة ${money(result)} دج.</p>
      <p class="mut">استبدل أرصدة القسمين بمثال متكامل ومتوازن، أو حمّل أرصدة ${labels[section]} فقط. السنة الأخرى محفوظة.${!year&&preview.length?' ستُلغى معاينة القيد.':''}</p>
      <div class="chips dialog-actions"><button class="chip primary" id="loadBoth">تحميل القسمين معاً</button>
      <button class="chip" id="loadOne">تحميل ${labels[section]} فقط</button></div>`);
    function apply(both){
      for(const kind of both?['balance','income']:[section])years[year][kind]=sample(kind);
      if(!year)preview=[];
      close();render();
      notice('تم تحميل الحالة التدريبية في '+(both?'القسمين':labels[section])+' لسنة '+names[year]+'.');
    }
    $('#loadBoth').onclick=()=>apply(true);
    $('#loadOne').onclick=()=>apply(false);
  };

  // Each statement owns its rows. Only the net result flows from income to equity.
  function calculate(index,replacement){
    const data=years[index];
    const list=kind=>replacement&&section===kind?replacement:data[kind];
    const balance=list('balance'),income=list('income');
    const extra=index||replacement?[]:preview;
    const all=section==='income'?[...income,...extra.filter(r=>sectionOf(r.c)==='income')]:[...balance,...income,...extra];
    const valid=all.filter(r=>r.c&&r.v&&!r.error);
    const state=evaluate(all);
    const report=buildStatements(ST,valid);
    const notes=[];
    const hasIncome=report.hasActivity;
    const closed=valid.filter(r=>['120','129'].includes(r.c));
    // Check entered balances separately from the simulated journal movements.
    for(const kind of section==='income'?['income']:['balance','income']){
      const seen=new Set();
      list(kind).forEach((r,i)=>{
        const at=labels[kind]+'، السطر '+(i+1)+' — ';
        if(r.error)notes.push(at+r.error);
        else if(!r.c&&r.v)notes.push(at+'اختر حساباً للمبلغ.');
        else if(r.c&&!r.v)notes.push(at+'أدخل مبلغاً للحساب '+r.c+' أو احذف السطر.');
        if(r.c&&seen.has(r.c))notes.push(at+'الحساب '+r.c+' مكرّر. أدخل رصيده في سطر واحد.');
        if(r.c)seen.add(r.c);
      });
    }
    if(state.invalid&&!notes.length)notes.push('مجموع الأرصدة كبير جداً.');
    if(section==='balance'&&closed.length&&hasIncome)notes.push('لا تجمع 120 أو 129 مع حسابات الأعباء والمنتوجات. استُخدمت النتيجة المحسوبة فقط.');
    if(closed.some(r=>r.c==='120')&&closed.some(r=>r.c==='129'))notes.push('راجع نتيجة الإقفال. اختر الربح أو الخسارة للسنة نفسها.');
    for(const u of report.unmapped)if(!hasIncome||!['120','129'].includes(u.code))notes.push(u.code+' — '+u.reason);
    const invalid=state.invalid||notes.length>0;
    for(const u of report.warnings)notes.push(u.code+' — '+u.reason);
    if(section==='balance'&&!state.empty&&!report.checks.bilanBalanced)
      notes.push('الفرق بين الأصول والخصوم '+money(Math.abs(report.assets-report.liabilities))+' دج.');
    const metrics=section==='balance'?
      [['صافي الأصول',report.assets],['مجموع الخصوم',report.liabilities],[hasIncome?'من حساب النتائج':'نتيجة السنة',report.passif.by.p_resultat.val]]:
      [['المنتوجات',valid.filter(r=>r.c.startsWith('7')).reduce((s,r)=>s+Math.round(r.v*100)*(r.s==='c'?1:-1),0)],
       ['الأعباء',valid.filter(r=>r.c.startsWith('6')).reduce((s,r)=>s+Math.round(r.v*100)*(r.s==='d'?1:-1),0)],
       ['النتيجة الصافية',report.result]];
    return {state,report,notes,metrics,invalid};
  }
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
  function update(){
    if(remember.checked)saveDraft();
    else if(!draftNote.textContent)draftNote.textContent='الأرصدة مؤقتة. فعّل الحفظ أو نزّل CSV لكل قسم وسنة قبل المغادرة.';
    const states=[calculate(0),calculate(1)];
    const {state,metrics,notes,report}=states[year];
    const R=states[0].report,P=states[1].state.empty?null:states[1].report;
    $('#fsSummary').innerHTML=metrics.map(([label,value])=>`<div><small>${label}</small><b dir="ltr">${money(value)}</b></div>`).join('');
    const total=$('#fsTotal');
    total.className='tot '+(notes.length?'bad':state.empty?'':'ok');
    total.textContent=notes.length?notes.join(' · '):state.empty?'اختر حساباً وأدخل المبلغ للبدء.':
      section==='balance'?'الميزانية متوازنة · الأصول = الخصوم':
      report.result===0?'النتيجة الصافية تساوي صفراً':(report.result>0?'ربح صافٍ':'خسارة صافية')+' · '+money(Math.abs(report.result))+' دج';
    const diagnostics=states.flatMap((s,i)=>s.notes.map(t=>names[i]+' · '+t));
    const diag=diagnostics.length?'<div class="tot bad output-warnings">'+diagnostics.join('<br>')+'</div>':'';
    const other=states[1-year];
    const blocked=states.some(s=>s.invalid);
    const tips=[];
    if(other.notes.length)tips.push('راجع السنة '+names[1-year]+' — '+other.notes[0]);
    if(blocked)tips.push('الأرقام مؤقتة. صحّح الأرصدة غير المكتملة للسنتين لتفعيل الطباعة.');
    else if(states.every(s=>s.state.empty))tips.push('تُتاح الطباعة بعد إدخال الأرصدة.');
    if(rows().length>=500)tips.push('بلغت الحد الأقصى وهو 500 سطر.');
    $('#fsHint').textContent=tips.join(' ');
    $('#previewNote').innerHTML=preview.length?'<div class="tot">تشمل أرقام السنة N معاينة القيد المؤقتة. <button data-undo class="chip">إلغاء المعاينة</button></div>':'';
    const details=preview.length?`<div class="tot">معاينة القيد المضاف إلى السنة N · ${preview.map(l=>l.c+' '+(l.s==='d'?'مدين':'دائن')+' '+fmt(l.v)).join('، ')} <button data-undo class="chip">إلغاء المعاينة</button></div>`:'';
    const foot='<p class="why">المبالغ بالدينار الجزائري. القيم السالبة بين قوسين. الشكل من ملحقات قرار 26 جويلية 2008 كما نُقلت في مرجع جامعي. الترجمة تعليمية.</p>';
    const output=section==='balance'?$('#outBil'):$('#outTcr');
    output.innerHTML=details+diag+(section==='income'?table(ST.tcr,R.tcr,P?.tcr):
      table(ST.bilan_actif,R.actif,P?.actif)+table(ST.bilan_passif,R.passif,P?.passif))+foot;
    $('#fsPrint').disabled=blocked||states.every(s=>s.state.empty);
    $('#fsPrint').setAttribute('aria-describedby','fsHint');
    const active=rows().filter(r=>r.c||r.v||r.error);
    const canExport=active.length&&!evaluate(active).invalid&&active.every(r=>r.c&&r.v)&&
      new Set(active.map(r=>r.c)).size===active.length;
    $('#fsExport').disabled=!canExport;
    $('#fsExport').title='الأرصدة المدخلة في '+title()+' فقط، دون معاينة القيد';
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-undo]')){preview=[];update()}
  });
  function downloadCSV(template){
    const source=template?sample(section):rows().filter(r=>r.c&&r.v);
    const data=source.map(r=>[r.c,r.s==='d'?r.v:'',r.s==='c'?r.v:''].join(';'));
    const csv=['رقم الحساب;مدين;دائن',...data].join('\r\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;link.download='SCF-'+(template?'example-':'')+section+'-'+names[year]+'.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  $('#fsExport').onclick=()=>{
    downloadCSV(false);
    notice('يشمل الملف أرصدة '+title()+' المدخلة فقط، دون معاينة القيد.');
  };
  function previewFile(file,parsed){
    const result=$('#fileResult');
    const {rows:loaded,errors,zeroCount}=parsed;
    if(errors.length){
      result.innerHTML=`<div class="tot bad">لم يتم الاستيراد. ${errors.length} سطر غير صالح.</div>
        <ul>${errors.slice(0,12).map(msg=>'<li>'+esc(msg)+'</li>').join('')}</ul>`;
      return;
    }
    const unmapped=buildStatements(ST,loaded).unmapped;
    if(unmapped.length){
      result.innerHTML='<div class="tot bad">لم يتم الاستيراد. لا يمكن إدراج الأرصدة التالية في بنود القائمة.</div><ul>'+
        unmapped.map(u=>'<li>'+u.code+' — '+u.reason+'</li>').join('')+'</ul>';
      return;
    }
    const {metrics,notes}=calculate(year,loaded);
    result.innerHTML=`<p class="import-count">${esc(file.name)} · ${loaded.length} رصيد مطابق لقسم ${labels[section]}${zeroCount?' · أرصدة صفرية مستبعدة '+zeroCount:''}</p>
      <div class="scroll preview-table"><table class="stmt"><thead><tr><th>الحساب</th><th>الجهة</th><th>المبلغ</th></tr></thead>
      <tbody>${loaded.map(l=>`<tr><td>${l.c} · ${X(l.c).a[1]}</td><td>${l.s==='d'?'مدين':'دائن'}</td><td dir="ltr">${fmt(l.v)}</td></tr>`).join('')}</tbody></table></div>
      <p>${metrics.map(([label,v])=>label+' '+money(v)).join(' · ')}</p>
      ${notes.length?'<div class="tot bad">'+notes.join('<br>')+'</div>':''}
      <p class="mut">راجع الأرصدة قبل التأكيد. تُستبدل بيانات ${title()} فقط.${year===0&&preview.length?' ستُلغى معاينة القيد.':''}</p>
      <button class="chip primary" id="applyImport">تأكيد الاستيراد</button>`;
    $('#applyImport').onclick=()=>{
      years[year][section]=loaded;
      if(!year)preview=[];
      close();render();
      notice('تم استيراد '+loaded.length+' رصيد في '+title()+'.');
    };
  }
  $('#fsImport').onclick=()=>{
    open('استيراد أرصدة · '+title(),`<p>اختر جدولاً لسنة واحدة من ${section==='balance'?'الأصناف 1 إلى 5':'الصنفين 6 و7'}.</p>
      <p class="mut">الأعمدة المطلوبة بالعربية أو الفرنسية أو الإنجليزية</p>
      <div class="file-spec">رقم الحساب · مدين · دائن<br>أو رقم الحساب · الجهة · المبلغ</div>
      <p class="mut">Excel ‏(XLSX، أول ورقة ظاهرة) أو CSV بترميز UTF-8${root.SCF_DATA?'':' أو PDF نصّي بجدول واضح'}. الحد 5 ميغابايت. يبقى الملف على جهازك.</p>
      <div class="chips dialog-actions"><button class="chip primary" id="chooseFile">اختيار ملف من الجهاز</button>
        <input id="fsFile" type="file" accept=".csv,.tsv,.txt,.xlsx${root.SCF_DATA?'':',.pdf'}" hidden>
        <button class="chip" id="downloadTemplate">تنزيل نموذج CSV</button></div>
      <div role="status" id="fileResult"></div>`);
    const input=$('#fsFile');
    $('#chooseFile').onclick=()=>input.click();
    $('#downloadTemplate').onclick=()=>downloadCSV(true);
    input.onchange=async()=>{
      const file=input.files[0];
      if(!file)return;
      input.value='';
      const token=++revision;
      $('#fileResult').textContent='جارٍ تحليل الأرصدة…';
      try{
        const matrix=await parseFile(file);
        if(token!==revision||!dialog.open)return;
        previewFile(file,analyze(matrix,section,X));
      }catch(e){
        if(token===revision&&dialog.open)$('#fileResult').textContent='لم يتم الاستيراد. '+e.message;
      }
    };
  };
  return {
    close,
    unsaved,
    switchTo(kind){section=kind;notice('');render()},
    preview(lines){preview=lines.filter(l=>l.v).map(({c,s,v})=>({c,s,v}));year=0}
  };
};
})(window);
