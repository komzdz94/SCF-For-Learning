(function(root){
'use strict';
const digits = value => String(value)
  .replace(/[٠-٩]/g, c => c.charCodeAt(0)-1632)
  .replace(/[۰-۹]/g, c => c.charCodeAt(0)-1776);

function amount(raw) {
  const s = digits(raw).trim().replace(/٫/g,'.').replace(/٬/g,',');
  if (!s) return {v:0};
  if (/^[-−]/.test(s)) return {v:0,error:'المبلغ يجب أن يكون موجبًا'};
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?|\.\d{1,2})$/.test(s))
    return {v:0,error:'اكتب مبلغاً بخانتين عشريتين على الأكثر، مثل 1,250.50'};
  const v = Number(s.replace(/,/g,''));
  if (!Number.isSafeInteger(Math.round(v*100))) return {v:0,error:'المبلغ كبير جداً'};
  return {v};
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
  for (const row of lines) {
    const cents=Math.round(row.v*100);
    if (row.s==='d') debit+=cents;
    else credit+=cents;
  }
  const invalid=lines.some(l=>l.error || l.accountError || (!l.c && l.v)) ||
    !Number.isSafeInteger(debit) || !Number.isSafeInteger(credit);
  const empty=!debit && !credit;
  const balanced=!invalid && !empty && debit===credit;
  return {debit,credit,invalid,empty,balanced,correct:balanced && !!solution && key(lines)===key(solution)};
}
root.SCFPractice={digits,amount,evaluate};
if(typeof module!=='undefined' && module.exports) module.exports=root.SCFPractice;
})(typeof window!=='undefined'?window:globalThis);
