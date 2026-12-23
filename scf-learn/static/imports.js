(function(root){
'use strict';
const {amount,digits,evaluate}=root.SCFPractice;
const MAX_ROWS=500;
const sectionOf=code=>/^[67]/.test(code)?'income':'balance';
const labels={balance:'الميزانية',income:'حساب النتائج'};
const fail=msg=>{throw new Error(msg)};
const clean=s=>digits(s??'').replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g,'').trim();
const normalize=s=>clean(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065fـ]/g,'')
  .replace(/ة/g,'ه').replace(/[\s°º_.:/()\-]/g,'');
const columns={
  code:['رقم الحساب','رمز الحساب','الحساب','حساب','رقم','كود الحساب','code','compte','n° compte','n° de compte','numéro de compte','numéro du compte','code compte','account','account code','account number'],
  debit:['مدين','المدين','رصيد مدين','الرصيد المدين','débit','debit balance','solde débiteur','débiteur'],
  credit:['دائن','الدائن','رصيد دائن','الرصيد الدائن','crédit','credit balance','solde créditeur','créditeur'],
  side:['الجهة','جهة','الجانب','الطرف','sens','side','d/c','nature'],
  value:['المبلغ','مبلغ','الرصيد','montant','amount','solde','balance','value'],
};
const aliases=new Map(Object.entries(columns).flatMap(([key,list])=>list.map(s=>[normalize(s),key])));
const column=s=>aliases.get(normalize(s).replace(/(دج|dzd|da)$/,''));
function header(row){
  const fields=row.map(column);
  const index=Object.fromEntries(fields.map((name,i)=>[name,i]).filter(([k])=>k));
  if(index.code==null)return null;
  if((index.debit!=null&&index.credit!=null)||(index.side!=null&&index.value!=null)){
    if(fields.filter(Boolean).length!==3)
      fail('توجد أعمدة أرصدة متكررة. استورد سنة واحدة في كل مرة.');
    return {...index,width:row.length};
  }
  return null;
}
function readCSV(text){
  const input=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(input.includes('\0'))fail('اختر ملفاً نصياً بترميز UTF-8.');
  const records=input.split('\n').filter(l=>l.trim()).slice(0,15);
  const sep=['\t',';',',','،'].find(s=>records.some(line=>header(line.split(s).map(v=>v.trim().replace(/^"|"$/g,'')))));
  if(!sep)fail('لم أجد أعمدة الحساب والمدين والدائن. نزّل النموذج لمعرفة التنسيق.');
  const rows=[];
  let row=[],cell='',quoted=false;
  for(let i=0;i<=input.length;i++){
    const ch=input[i]??'\n';
    if(ch==='"'&&quoted&&input[i+1]==='"'){cell+='"';i++;continue}
    if(ch==='"'&&(quoted||!cell.trim())){quoted=!quoted;continue}
    if(!quoted&&(ch===sep||ch==='\n')){
      row.push(cell.trim());cell='';
      if(row.length>64)fail('الملف يحتوي على أعمدة كثيرة. احتفظ بأعمدة الأرصدة فقط.');
      if(ch==='\n'){rows.push(row);row=[]}
      if(rows.length>MAX_ROWS+50)fail('الحد الأقصى 500 سطر من الأرصدة.');
    }else cell+=ch;
  }
  if(quoted)fail('علامات التنصيص في الملف غير مكتملة.');
  return rows;
}
function numeric(value){
  let s=clean(value).replace(/\s*(?:DA|DZD|دج)$/i,'').trim();
  if(!s||/^[-—–]$/.test(s))return 0;
  const res=amount(s);
  if(res.error)fail(res.error);
  return res.v;
}
function decodeRow(row,index){
  if(row.length>index.width)
    fail('عدد الخانات يتجاوز عدد الأعمدة. ضع المبلغ الذي يحتوي على فاصلة بين علامتي تنصيص.');
  const c=clean(row[index.code]);
  if(!/^\d{2,}$/.test(c))fail('رقم الحساب غير صالح.');
  if(index.debit!=null){
    const d=numeric(row[index.debit]),k=numeric(row[index.credit]);
    if(d&&k)fail('أدخل الرصيد في جهة واحدة فقط.');
    if(!d&&!k&&!clean(row[index.debit])&&!clean(row[index.credit]))fail('المبلغ مفقود.');
    return {c,s:k?'c':'d',v:d||k};
  }
  const side=normalize(row[index.side]);
  const s=['d','مدين','المدين','debit','debiteur'].includes(side)?'d':
          ['c','دائن','الدائن','credit','crediteur'].map(normalize).includes(side)?'c':'';
  if(!s)fail('الجهة يجب أن تكون مدين أو دائن.');
  if(!clean(row[index.value]))fail('المبلغ مفقود.');
  return {c,s,v:numeric(row[index.value])};
}
function analyze(matrix,section,lookup){
  const rows=[],errors=[],seen=new Set();
  let index,zeroCount=0;
  for(const [i,row] of matrix.entries()){
    if(!row.some(x=>clean(x)))continue;
    const declared=normalize(row.join(' '));
    if(['الميزانية','bilan','bilan actif','bilan passif','حساب النتائج','جدول حساب النتائج','compte de résultat','tcr'].map(normalize).includes(declared)){
      const kind=/^(bilan|الميزاني)/.test(declared)?'balance':'income';
      if(kind!==section)fail('عنوان الوثيقة يخص '+labels[kind]+'، والقسم المفتوح هو '+labels[section]+'.');
      continue;
    }
    const head=header(row);
    if(head){index=head;continue}
    if(!index){
      if(i<10&&!row.some(v=>/^\d{2,}$/.test(clean(v))))continue;
      fail('تعذّر تحديد الأعمدة. استعمل رقم الحساب، مدين، دائن أو رقم الحساب، الجهة، المبلغ.');
    }
    try{
      const entry=decodeRow(row,index);
      if(!lookup(entry.c))fail('الحساب '+entry.c+' غير موجود في الدليل.');
      const target=sectionOf(entry.c);
      if(target!==section)fail('الحساب '+entry.c+' يخصّ '+labels[target]+' وليس '+labels[section]+'.');
      if(!entry.v){zeroCount++;continue}
      if(seen.has(entry.c))fail('الحساب '+entry.c+' مكرّر. اجمع رصيده في سطر واحد.');
      seen.add(entry.c);
      rows.push(entry);
    }catch(e){errors.push('السطر '+(i+1)+' — '+e.message)}
  }
  if(!index)fail('لم أجد جدول أرصدة بعناوين واضحة. جرّب النموذج المتاح.');
  if(rows.length>MAX_ROWS)fail('الحد الأقصى 500 رصيد.');
  if(!rows.length&&!errors.length)fail('الجدول فارغ أو كل أرصدته صفر.');
  if(evaluate(rows).invalid)fail('مجموع الأرصدة أكبر من الحد المسموح.');
  return {rows,errors,zeroCount};
}

// Only read the worksheet, shared strings and workbook metadata, never embedded files.
async function readXLSX(buffer){
  const view=new DataView(buffer),entries=new Map();
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const bad=()=>fail('تعذّرت قراءة ملف Excel. احفظه بصيغة XLSX دون تشفير أو استعمل CSV.');
  if(buffer.byteLength<22)bad();
  let end=buffer.byteLength-22;
  while(end>0&&end>buffer.byteLength-65558&&u32(end)!==0x06054b50)end--;
  if(u32(end)!==0x06054b50||u16(end+10)>500)bad();
  let pos=u32(end+16);
  for(let n=0;n<u16(end+10);n++){
    if(u32(pos)!==0x02014b50)bad();
    const len=u16(pos+28),name=decoder.decode(buffer.slice(pos+46,pos+46+len));
    if(entries.has(name))bad();
    entries.set(name,{method:u16(pos+10),size:u32(pos+20),offset:u32(pos+42)});
    pos+=46+len+u16(pos+30)+u16(pos+32);
  }
  async function xml(name){
    const e=entries.get(name);
    if(!e||u32(e.offset)!==0x04034b50)bad();
    const start=e.offset+30+u16(e.offset+26)+u16(e.offset+28);
    if(start+e.size>buffer.byteLength||![0,8].includes(e.method))bad();
    let stream=new Blob([buffer.slice(start,start+e.size)]).stream();
    if(e.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
    const reader=stream.getReader(),chunks=[];
    let size=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>3*1024*1024){await reader.cancel();fail('ورقة Excel كبيرة جداً. انسخ الأرصدة إلى ملف أصغر.')}
      chunks.push(value);
    }
    const str=await new Blob(chunks).text();
    if(/<!DOCTYPE|<!ENTITY/i.test(str))bad();
    const doc=new DOMParser().parseFromString(str,'application/xml');
    if(doc.querySelector('parsererror'))bad();
    return doc;
  }
  const tags=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
  const texts=node=>tags(node,'t').map(t=>t.textContent).join('');
  const wb=await xml('xl/workbook.xml');
  const sheet=tags(wb,'sheet').find(s=>!['hidden','veryHidden'].includes(s.getAttribute('state')));
  if(!sheet)bad();
  const rid=sheet.getAttribute('r:id')||sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  const link=tags(await xml('xl/_rels/workbook.xml.rels'),'Relationship').find(r=>r.getAttribute('Id')===rid);
  const path=link?.getAttribute('Target')?.replace(/^\/?xl\//,'');
  if(!path||!/^worksheets\/[\w.-]+\.xml$/.test(path))bad();
  const strings=entries.has('xl/sharedStrings.xml')?tags(await xml('xl/sharedStrings.xml'),'si').map(texts):[];
  const rows=tags(await xml('xl/'+path),'row');
  if(rows.length>MAX_ROWS+50)fail('الورقة طويلة جداً. الحد الأقصى 500 رصيد.');
  return rows.map(row=>{
    const cells=[];
    for(const cell of tags(row,'c')){
      const type=cell.getAttribute('t');
      const ref=cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
      const col=ref?[...ref].reduce((a,v)=>a*26+v.charCodeAt(0)-64,0)-1:cells.length;
      if(col>=64)fail('احتفظ بأعمدة الحسابات والأرصدة فقط.');
      if(tags(cell,'f').length)fail('تحتوي الورقة على صيغ. انسخ النتائج كقيم ثابتة قبل الاستيراد.');
      const raw=tags(cell,'v')[0]?.textContent??'';
      cells[col]=type==='s'?strings[Number(raw)]:type==='inlineStr'?texts(cell):raw;
    }
    while(cells.length&&!clean(cells.at(-1)))cells.pop();
    return Array.from(cells,v=>v??'');
  });
}

function pdfTable(pages){
  const matrix=[];
  let found=false;
  for(const [pageIndex,items] of pages.entries()){
    const lines=[];
    const tokens=items.filter(t=>clean(t.str)).map(t=>({s:clean(t.str),x:t.transform[4],y:t.transform[5],w:t.width}));
    tokens.sort((a,b)=>b.y-a.y);
    for(const token of tokens){
      if(!lines.length||Math.abs(lines.at(-1)[0].y-token.y)>3)lines.push([]);
      lines.at(-1).push(token);
    }
    let anchors=null;
    for(const line of lines){
      line.sort((a,b)=>a.x-b.x);
      const spans=[];
      for(const t of line){
        const last=spans.at(-1);
        if(last&&t.x-last.end<4){last.s+=' '+t.s;last.end=Math.max(last.end,t.x+t.w)}
        else spans.push({...t,end:t.x+t.w});
      }
      const values=spans.map(t=>t.s);
      const text=values.join(' ');
      if(header(values)){
        anchors=spans.map(t=>(t.x+t.end)/2);
        matrix.push(values);
        found=true;
        continue;
      }
      if(/^(bilan|tcr|compte de résultat|الميزانية|حساب النتائج)$/i.test(text)){
        matrix.push([text]);
        continue;
      }
      if(!anchors){
        if(values.filter(v=>/^\d/.test(v)).length>=2 || /^\d{2,}[\s;,]+\d/.test(text))
          fail('وجدت أرصدة دون رؤوس أعمدة واضحة. كرّر عناوين الجدول في كل صفحة.');
        continue;
      }
      if(/^(?:page|صفحة)\s*\d+/i.test(text))continue;
      if(!/\d/.test(text))continue;
      const row=anchors.map(()=>'');
      for(const t of spans){
        const distances=anchors.map(x=>Math.abs(x-(t.x+t.end)/2));
        const i=distances.indexOf(Math.min(...distances));
        if(distances.some((d,j)=>j!==i&&Math.abs(d-distances[i])<2))
          fail('موضع المبلغ غير واضح بين عمودين. راجع محاذاة الجدول أو استعمل CSV.');
        row[i]=(row[i]+' '+t.s).trim();
      }
      matrix.push(row);
    }
    if(!anchors&&pages.length>1)
      fail('لا تظهر عناوين الجدول في الصفحة '+(pageIndex+1)+'. كرّر العناوين في كل صفحة لتجنب فقدان أرصدة.');
  }
  if(!found)fail('لم أجد جدولاً نصياً بعناوين الحساب والمدين والدائن. الصور وملفات المسح الضوئي لا تدعم الاستخراج المباشر.');
  return matrix;
}
async function readPDF(buffer){
  if(location.protocol==='file:')fail('افتح المنصة المتصلة لقراءة PDF أو استعمل Excel أو CSV هنا.');
  const dir='/static/pdfjs/';
  const pdfjs=await import(dir+'pdf.mjs').catch(()=>fail('تعذّر تحميل قارئ PDF. جرّب متصفحاً محدثاً أو استعمل Excel أو CSV.'));
  pdfjs.GlobalWorkerOptions.workerSrc=dir+'pdf.worker.mjs';
  const task=pdfjs.getDocument({data:new Uint8Array(buffer),isEvalSupported:false,disableFontFace:true,
    useSystemFonts:false,useWasm:false,isOffscreenCanvasSupported:false,stopAtErrors:true});
  try{
    const pdf=await task.promise;
    if(pdf.numPages>15)fail('اختر ملف PDF فيه 15 صفحة على الأكثر.');
    const pages=[];
    let count=0;
    for(let n=1;n<=pdf.numPages;n++){
      const page=await pdf.getPage(n);
      const data=await page.getTextContent();
      count+=data.items.length;
      if(count>16000)fail('ملف PDF كبير جداً. اختر الصفحات الخاصة بالأرصدة فقط.');
      pages.push(data.items);
      page.cleanup();
    }
    return pdfTable(pages);
  }finally{await task.destroy()}
}
async function parseFile(file){
  if(!file.size||file.size>5*1024*1024)fail('اختر ملفاً غير فارغ لا يتجاوز 5 ميغابايت.');
  const ext=file.name.toLowerCase().split('.').pop();
  const buffer=await file.arrayBuffer();
  try{
    if(ext==='xlsx')return await readXLSX(buffer);
    if(ext==='pdf')return await readPDF(buffer);
    if(['csv','txt','tsv'].includes(ext))return readCSV(new TextDecoder('utf-8',{fatal:true}).decode(buffer));
    fail('اختر PDF نصياً أو Excel بصيغة XLSX أو CSV.');
  }catch(e){
    if(/[\u0600-\u06ff]/.test(e.message))throw e;
    fail('تعذّر تحليل الملف. تأكد من الصيغة ومن عدم وجود تشفير. احفظ CSV بترميز UTF-8.');
  }
}
const api={analyze,parseFile,readCSV,readXLSX,pdfTable,sectionOf,labels};
root.SCFImport=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
