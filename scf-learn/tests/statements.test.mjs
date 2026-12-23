import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { buildStatements } = createRequire(import.meta.url)('../static/statements.js');

const data = JSON.parse(readFileSync(new URL('../data/scf_dz.json', import.meta.url), 'utf8'));
const ST = data.statements;
const tb = data.trial_balance.map(l => ({ c: l.account, s: l.side, v: l.amount }));
const DA = n => n * 100; // دينار -> سنتيم

test('كل حساب مصنّف يؤثر بكامل قيمته مرة واحدة في كل جهة',()=>{
  for(const {accounts} of data.classes)for(const {code} of accounts)for(const s of ['d','c']){
    const r=buildStatements(ST,[{c:code,s,v:123.45}]);
    if(r.unmapped.length)continue;
    assert.equal(r.assets-r.liabilities,s==='d'?12345:-12345,code+':'+s);
  }
});
test('الحركات المتعاكسة في الحساب نفسه لا تلغي نتيجة الإقفال',()=>{
  const r=buildStatements(ST,[{c:'120',s:'c',v:10},{c:'700',s:'d',v:5},{c:'700',s:'c',v:5}]);
  assert.equal(r.hasActivity,false);
  assert.equal(r.passif.by.p_resultat.val,1000);
});

test('الشكل الرسمي: معرّفات فريدة ومراجع صالحة', () => {
  for (const k of ['bilan_actif', 'bilan_passif', 'tcr']) {
    const ids = ST[k].lines.map(l => l.id);
    assert.equal(new Set(ids).size, ids.length, k);
    const seen = new Set();
    for (const L of ST[k].lines) {
      for (const id of L.of || []) assert.ok(seen.has(id), `${k}: ${L.id} -> ${id}`);
      for (const t of L.terms || []) assert.ok(seen.has(t.slice(1)), `${k}: ${L.id} -> ${t}`);
      seen.add(L.id);
    }
  }
});

test('قواعد الربط لا تشير إلى حسابات غير موجودة في المدونة إلا بادئات مشروعة', () => {
  const codes = data.classes.flatMap(k => k.accounts.map(a => a.code));
  for (const k of ['bilan_actif', 'bilan_passif', 'tcr'])
    for (const L of ST[k].lines)
      for (const r of [...(L.rules || []), ...(L.amort || [])])
        assert.ok(codes.some(c => c.startsWith(r.a)), `${L.id}: ${r.a}`);
});

test('ميزان المراجعة التجريبي: القوائم متوازنة والنتيجة 120,000', () => {
  const R = buildStatements(ST, tb);
  assert.ok(R.checks.tbBalanced && R.checks.bilanBalanced && R.checks.complete);
  assert.equal(R.assets, DA(1550000));
  assert.equal(R.liabilities, DA(1550000));
  assert.equal(R.result, DA(120000));
  const t = R.tcr.by, a = R.actif.by, p = R.passif.by;
  assert.equal(t.x_va.val, DA(400000));
  assert.equal(t.x_ebe.val, DA(150000));
  assert.equal(t.x_rf.val, DA(-30000));
  assert.equal(t.x_rao.val, DA(120000));
  assert.equal(a.a_corp.brut, DA(1000000));
  assert.equal(a.a_corp.amort, DA(200000));
  assert.equal(a.a_corp.net, DA(800000));
  assert.equal(a.a_treso.net, DA(200000));
  assert.equal(p.p_capital.val, DA(880000));
  assert.equal(p.p_resultat.val, DA(120000));
});

test('النتيجة الصافية = النتيجة العادية قبل الضرائب + الضرائب (اتساق الجدول)', () => {
  const t = buildStatements(ST, [...tb, { c: '70', s: 'c', v: 10 }, { c: '51', s: 'd', v: 10 }]).tcr.by;
  assert.equal(t.x_rn.val, t.x_rao.val + t.x_ie.val + t.x_id.val);
});

test('إعادة التصنيف حسب الرصيد: 51 دائن -> خزينة الخصوم، 44 مدين -> ضرائب في الأصول', () => {
  const R = buildStatements(ST, [
    { c: '51', s: 'c', v: 500 }, { c: '44', s: 'd', v: 300 }, { c: '101', s: 'c', v: 0 },
    { c: '53', s: 'd', v: 200 }]);
  assert.equal(R.passif.by.p_tresor.val, DA(500));
  assert.equal(R.actif.by.a_treso.net, DA(200));
  assert.equal(R.actif.by.a_imp.net, DA(300));
  assert.equal(R.passif.by.p_imp.val, 0);
});

test('الحسابات المجمِّعة (10 و28 و12) لا تُوضع آلياً وتُعلَّم', () => {
  const R = buildStatements(ST, [{ c: '10', s: 'c', v: 100 }, { c: '28', s: 'c', v: 50 }, { c: '12', s: 'c', v: 5 }, { c: '51', s: 'd', v: 155 }]);
  assert.deepEqual(R.unmapped.map(u => u.code).sort(), ['10', '12', '28']);
  assert.equal(R.checks.complete, false);
  assert.ok(R.unmapped.every(u => u.reason.length > 20));
});

test('الكسور العشرية: 100.10 + 200.20 = 300.30 متوازن', () => {
  const R = buildStatements(ST, [{ c: '51', s: 'd', v: 100.10 }, { c: '53', s: 'd', v: 200.20 }, { c: '101', s: 'c', v: 300.30 }]);
  assert.ok(R.checks.tbBalanced && R.checks.bilanBalanced);
});

test('ميزان غير متوازن يُكشف، والحسابات الفرعية 2813 و2803 تدخل بادئاتها', () => {
  assert.equal(buildStatements(ST, [{ c: '51', s: 'd', v: 100 }, { c: '101', s: 'c', v: 99 }]).checks.tbBalanced, false);
  const R = buildStatements(ST, [{ c: '2183', s: 'd', v: 100 }, { c: '2813', s: 'c', v: 20 }, { c: '2803', s: 'c', v: 10 }, { c: '101', s: 'c', v: 70 }]);
  assert.ok(R.checks.complete && R.checks.bilanBalanced);
  assert.equal(R.actif.by.a_corp.brut, DA(100));
  assert.equal(R.actif.by.a_corp.amort, DA(20));
  assert.equal(R.actif.by.a_incorp.amort, DA(10));
});

test('72 و73: تغير المخزون (موجب أو سالب) والإنتاج المثبّت يدخلان إنتاج السنة بلا تنبيه', () => {
  const up = buildStatements(ST, [{ c: '72', s: 'c', v: 40 }, { c: '73', s: 'c', v: 10 }, { c: '51', s: 'd', v: 50 }]);
  assert.equal(up.tcr.by.x_prod.val, DA(50));
  assert.equal(up.warnings.length, 0);
  const down = buildStatements(ST, [{ c: '72', s: 'd', v: 40 }, { c: '51', s: 'c', v: 40 }]);
  assert.equal(down.tcr.by.x_prod.val, DA(-40));
  assert.equal(down.warnings.length, 0);
  assert.ok(down.checks.complete);
});

const CODES = data.classes.flatMap(k => k.accounts.map(a => a.code));
const hits = (kind, code, key) => ST[kind].lines.flatMap(L => (L[key] || [])
  .filter(r => code.startsWith(r.a) && !(r.x || []).some(x => code.startsWith(x))).map(r => ({ id: L.id, n: r.n, split: !!r.split })));

test('لا ازدواج في الربط: كل حساب يقع في بند واحد على الأكثر لكل جهة', () => {
  for (const code of CODES) for (const kind of ['bilan_actif', 'bilan_passif', 'tcr']) for (const key of ['rules', 'amort']) {
    const h = hits(kind, code, key);
    if (h.length <= 1) continue;
    // يُسمح بقاعدتين فقط إذا كانتا مقسومتين على جهتين مختلفتين
    assert.ok(h.every(x => x.split) && new Set(h.map(x => x.n)).size === h.length, `${kind}.${key}: ${code} -> ${h.map(x => x.id)}`);
  }
});

test('لا حساب في المدونة يقع في ميزانية الأصول والخصوم معاً بنفس الجهة', () => {
  for (const code of CODES) {
    const a = hits('bilan_actif', code, 'rules').filter(x => !x.split || x.n === 'd');
    const p = hits('bilan_passif', code, 'rules').filter(x => !x.split || x.n === 'c');
    // مسموح فقط إذا كانت إحدى القاعدتين مقسومة على جهة والأخرى على الجهة المعاكسة
    if (a.length && p.length) assert.ok(a.every(x => x.split) && p.every(x => x.split), `${code}: ${a.map(x => x.id)} / ${p.map(x => x.id)}`);
  }
});

test('تغطية المدونة: كل حساب إما مربوط أو معلَّم صراحة أو حساب رئيسي', () => {
  const ga = Object.keys(ST.group_accounts), unmappedLeaves = [];
  for (const code of CODES) {
    const mapped = ['bilan_actif', 'bilan_passif', 'tcr'].some(k => ['rules', 'amort'].some(key => hits(k, code, key).length));
    if (mapped || ga.some(g => code.startsWith(g))) continue;
    if (CODES.some(c => c !== code && c.startsWith(code))) continue; // حساب رئيسي
    unmappedLeaves.push(code);
  }
  assert.deepEqual(unmappedLeaves, []);
});

test('حسابات جديدة: خصم الاهتلاك والمؤونة، وإعادة تصنيف 419 و509 و609', () => {
  const R = buildStatements(ST, [
    { c: '2183', s: 'd', v: 1000 }, { c: '2813', s: 'c', v: 100 }, { c: '2918', s: 'c', v: 50 },
    { c: '207', s: 'd', v: 400 }, { c: '2807', s: 'c', v: 40 },
    { c: '419', s: 'c', v: 70 }, { c: '411', s: 'd', v: 300 },
    { c: '609', s: 'c', v: 20 }, { c: '600', s: 'd', v: 120 }, { c: '101', s: 'c', v: 1420 }, { c: '51', s: 'd', v: 0.01 }]);
  const a = R.actif.by, p = R.passif.by, t = R.tcr.by;
  assert.equal(a.a_corp.brut, DA(1000)); assert.equal(a.a_corp.amort, DA(150));
  assert.equal(a.a_goodwill.brut, DA(400)); assert.equal(a.a_goodwill.amort, DA(40));
  assert.equal(a.a_incorp.brut, 0);                       // 207 لا يُحتسب مرتين
  assert.equal(a.a_clients.net, DA(300)); assert.equal(p.p_autres.val, DA(70));
  assert.equal(t.x_achats.val, DA(-100));                 // 600 مدين 120 و609 دائن 20
  assert.equal(R.warnings.length, 0);
});

test('الرسم على المشتريات والخسائر المرحّلة', () => {
  const r=buildStatements(ST,[{c:'4456',s:'d',v:19},{c:'119',s:'d',v:10},{c:'401',s:'c',v:29}]);
  assert.equal(r.actif.by.a_imp.net, DA(19));
  assert.equal(r.passif.by.p_report.val, DA(-10));
  assert.ok(r.checks.bilanBalanced && r.checks.complete);
});
test('احتساب الربح والخسارة بعد الإقفال دون جمع النتيجة مرتين', () => {
  for (const [c,s,sign] of [['120','c',1],['129','d',-1]]) {
    const r=buildStatements(ST,[{c,s,v:15}]);
    assert.equal(r.passif.by.p_resultat.val, DA(15*sign));
    assert.deepEqual(r.unmapped,[]);
  }
  const mixed=buildStatements(ST,[{c:'120',s:'c',v:25},{c:'700',s:'c',v:25}]);
  assert.equal(mixed.passif.by.p_resultat.val, DA(25));
  assert.equal(mixed.unmapped[0].code,'120');
});

test('تفصيل التثبيتات العينية والمؤونات دون ازدواج في المجموع',()=>{
  const r=buildStatements(ST,[
    {c:'211',s:'d',v:100},{c:'213',s:'d',v:200},{c:'2813',s:'c',v:40},
    {c:'218',s:'d',v:50},{c:'2918',s:'c',v:5},{c:'225',s:'d',v:80},{c:'282',s:'c',v:10},
    {c:'21',s:'d',v:1000},{c:'281',s:'c',v:200},{c:'101',s:'c',v:1175}
  ]);
  const a=r.actif.by;
  assert.equal(a.a_land.net,DA(100));
  assert.equal(a.a_buildings.net,DA(160));
  assert.equal(a.a_corp_other.net,DA(45));
  assert.equal(a.a_concession.net,DA(70));
  assert.equal(a.a_corp_pool.net,DA(800));
  assert.equal(a.a_corp.net,DA(1175));
  assert.equal(a.a_total.net,DA(1175));
  assert.ok(r.checks.complete&&r.checks.bilanBalanced);
});

test('الضرائب المؤجلة على الأصل ورأس المال غير المطلوب في بندين مستقلين',()=>{
  const r=buildStatements(ST,[
    {c:'133',s:'d',v:25},{c:'512',s:'d',v:75},
    {c:'101',s:'c',v:150},{c:'109',s:'d',v:50}
  ]);
  assert.equal(r.actif.by.a_deferred_tax.net,DA(25));
  assert.equal(r.passif.by.p_capital.val,DA(150));
  assert.equal(r.passif.by.p_uncalled_capital.val,DA(-50));
  assert.ok(r.checks.complete&&r.checks.bilanBalanced);
});

test('حقوق مانح الامتياز والديون المالية وعلاوات رأس المال وفق بنود الميزانية',()=>{
  const r=buildStatements(ST,[
    {c:'225',s:'d',v:300},{c:'229',s:'c',v:100},{c:'17',s:'c',v:50},
    {c:'104',s:'c',v:25},{c:'105',s:'c',v:10},{c:'101',s:'c',v:115}
  ]);
  assert.equal(r.actif.by.a_concession.brut,DA(300));
  assert.equal(r.passif.by.p_autres_nc.val,DA(100));
  assert.equal(r.passif.by.p_emprunts.val,DA(50));
  assert.equal(r.passif.by.p_reserves.val,DA(25));
  assert.equal(r.passif.by.p_reeval.val,DA(10));
  assert.ok(r.checks.complete&&r.checks.bilanBalanced);
});
