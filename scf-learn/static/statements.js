(function (root) {
'use strict';
// محرك القوائم المالية: دوال خالصة بلا DOM، المبالغ بالسنتيم (أعداد صحيحة).
// الشكل نفسه (البنود وترتيبها وقواعد الربط بالحسابات) يأتي من بيانات ST، لا من هذا الكود.
const cents = v => Math.round(Number(v) * 100);

// سبب عدم التصنيف: أطول رمز في group_accounts يبدأ به رمز الحساب
const groupReason = (ga, code) => { const k = Object.keys(ga).filter(x => code.startsWith(x)).sort((a, b) => b.length - a.length)[0]; return k && ga[k]; };

function buildStatements(ST, tb) {
  const net = new Map(); // رمز الحساب -> (مدين - دائن)
  let D = 0, K = 0;
  for (const l of tb) {
    const v = cents(l.v);
    if (l.s === 'd') D += v; else K += v;
    net.set(l.c, (net.get(l.c) || 0) + (l.s === 'd' ? v : -v));
  }
  const used = new Set(), warnings = [];
  const hasActivity = [...net].some(([code, amount]) => /^[67]/.test(code) && amount !== 0);

  // مجموع ما تلتقطه القواعد: a = بادئة الحساب، n = الجهة الطبيعية، split = خذ الجزء الواقع في هذه الجهة فقط
  const take = (rules = []) => rules.reduce((sum, r) => {
    for (const [code, n] of net) {
      if (!code.startsWith(r.a) || n === 0 || (r.x || []).some(x => code.startsWith(x))) continue;
      let v = r.n === 'd' ? n : -n;
      if(r.split && v<=0)continue;
      used.add(code);
      if (r.split) v = Math.max(v, 0);
      else if (v < 0 && !r.signed && !(r.rev || []).some(x => code.startsWith(x))) warnings.push({ code, reason: 'رصيد في الجهة المعاكسة للطبيعي' });
      sum += (r.sign || 1) * v;
    }
    return sum;
  }, 0);

  const run = (layout, refs = {}) => {
    const rows = [], by = {};
    const multi = layout.cols.length > 1;
    for (const L of layout.lines) {
      const r = { id: L.id, kind: L.kind, fr: L.fr, ar: L.ar, lvl: L.lvl || 0, presentation: L.presentation };
      if (L.kind === 'item') {
        r.covered = !!(L.rules || L.ref);
        if (multi) { r.brut = take(L.rules); r.amort = take(L.amort); r.net = r.brut - r.amort; }
        else if (L.closed_rules && !hasActivity) r.val = take(L.closed_rules);
        else r.val = L.ref ? refs[L.ref].val : take(L.rules);
      } else if (L.kind === 'sum') {
        for (const c of layout.cols) r[c] = L.of.reduce((t, id) => t + by[id][c], 0);
      } else if (L.kind === 'calc') {
        r.val = L.terms.reduce((t, x) => t + (x[0] === '-' ? -1 : 1) * by[x.slice(1)].val, 0);
      }
      by[L.id] = r; rows.push(r);
    }
    return { rows, by };
  };

  const tcr = run(ST.tcr);
  const actif = run(ST.bilan_actif);
  const passif = run(ST.bilan_passif, tcr.by);

  const unmapped = [...net].filter(([c, n]) => n !== 0 && !used.has(c))
    .map(([code]) => ({ code, reason: groupReason(ST.group_accounts || {}, code) || 'لا يوجد له بند في الشكل الرسمي المعتمد هنا' }));
  const A = actif.by.a_total.net, P = passif.by.p_total.val;
  return {
    tcr, actif, passif, unmapped, warnings, hasActivity,
    totals: { D, K }, assets: A, liabilities: P, result: tcr.by.x_net.val,
    checks: { tbBalanced: D === K, bilanBalanced: A === P, complete: unmapped.length === 0 },
  };
}

root.SCFEngine = { buildStatements };
if (typeof module !== 'undefined' && module.exports) module.exports = { buildStatements };
})(typeof window !== 'undefined' ? window : globalThis);
