(function(root){
'use strict';
const digits = value => String(value)
  .replace(/[٠-٩]/g, c => c.charCodeAt(0)-1632)
  .replace(/[۰-۹]/g, c => c.charCodeAt(0)-1776);

function amount(raw) {
  let s = digits(raw).trim().replace(/٫/g,'.');
  if (!s) return {v:0};
  if (/^[-−]/.test(s)) return {v:0,error:'المبلغ يجب أن يكون موجبًا'};
  // Keep explicit Arabic thousands separators distinct from decimal commas.
  if (/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?$/.test(s)) s=s.replace(/\s/g,'');
  if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(s)) s=s.replaceAll('.','');
  if (/^\d+,\d{1,2}$/.test(s)) s=s.replace(',','.');
  s=s.replace(/٬/g,',');
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?|\.\d{1,2})$/.test(s))
    return {v:0,error:'اكتب مبلغاً بخانتين عشريتين على الأكثر، مثل 1,250.50'};
  const v = Number(s.replace(/,/g,''));
  if (!Number.isSafeInteger(Math.round(v*100)) || v>=2**46) return {v:0,error:'المبلغ كبير جداً'};
  return {v};
}

function normalizeSearch(value){
  return digits(value).normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065fـ]/g,'')
    .replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[’']/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
}
function matchAccounts(accounts,value){
  const term=normalizeSearch(value);
  if(!term)return accounts;
  if(/^\d+$/.test(term))return accounts.filter(({a})=>a[0].startsWith(term))
    .sort((x,y)=>Number(y.a[0]===term)-Number(x.a[0]===term));
  return accounts.filter(({a})=>normalizeSearch(a.slice(0,3).join(' ').replaceAll('&#39;',"'")).includes(term));
}

function evaluate(lines,solution) {
  const key = rows => {
    const sums = new Map();
    for (const row of rows) {
      const [code,side,value] = Array.isArray(row) ? row : [row.c,row.s,row.v];
      const id = code + ':' + side;
      if (value) sums.set(id,(sums.get(id)||0)+Math.round(value*100));
    }
    return JSON.stringify([...sums].sort());
  };
  let debit=0,credit=0;
  const net=new Map();
  for (const row of lines) {
    const cents=Math.round(row.v*100);
    net.set(row.c,(net.get(row.c)||0)+(row.s==='d'?cents:-cents));
    if (row.s==='d') debit+=cents;
    else credit+=cents;
  }
  const invalid=lines.some(l=>l.error || l.accountError || (!l.c && l.v)) ||
    !Number.isSafeInteger(debit) || !Number.isSafeInteger(credit);
  const empty=!debit && !credit;
  const noEffect=!invalid&&!empty&&[...net.values()].every(v=>!v);
  const balanced=!invalid && !empty && !noEffect && debit===credit;
  return {debit,credit,invalid,empty,noEffect,balanced,correct:balanced && !!solution && key(lines)===key(solution)};
}
root.SCFPractice={digits,amount,evaluate,matchAccounts};
if(typeof module!=='undefined' && module.exports) module.exports=root.SCFPractice;
})(typeof window!=='undefined'?window:globalThis);
