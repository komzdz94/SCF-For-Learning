import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {amount,evaluate,matchAccounts,journalAccounts}=require('../static/practice.js');
const {journalSnapshot}=require('../static/journal-print.js');
const data=require('../data/scf_dz.json');

test('Arabic, decimal and invalid amounts',()=>{
  for(const v of ['١٬٢٣٤٫٥٠','۱۲۳۴٫۵','1,234.50'])assert.equal(amount(v).v,1234.50);
  for(const v of ['-42','−٤','5.431','1,2,3','١٬٢','33abc','Infinity'])assert.ok(amount(v).error);
  for(const v of ['1 234,50','1 234,5','1.234,50','1234,50'])assert.equal(amount(v).v,1234.50);
  assert.equal(evaluate([{s:'d',...amount('-1')}]).invalid,true);
  assert.equal(evaluate([]).empty,true);
  assert.equal(evaluate([]).balanced,false);
});
test('All exact account numbers rank first even with shorter codes and Arabic digits',()=>{
  const accounts=data.classes.flatMap(k=>k.accounts.map(a=>({a:[a.code,a.name_ar,a.name_fr]})));
  for(const {a} of accounts)assert.equal(matchAccounts(accounts,a[0])[0].a[0],a[0]);
  assert.equal(matchAccounts(accounts,'٥١')[0].a[0],'51');
  assert.ok(matchAccounts(accounts,'reserves').length);
  assert.ok(matchAccounts(accounts,'الاراضي').length);
});
test('Reversing the same account without any net movement cannot be posted',()=>{
  const result=evaluate([{c:'512',s:'d',v:25},{c:'512',s:'c',v:25}]);
  assert.equal(result.noEffect,true);
  assert.equal(result.balanced,false);
});
test('Each journal exercise suggests its operation accounts and free mode includes all seven classes',()=>{
  const accounts=data.classes.flatMap(k=>k.accounts.map(a=>({a:[a.code,a.name_ar,a.name_fr]})));
  const sets=new Set();
  for(const e of data.exercises){
    const exercise=[e.title_ar,e.prompt_ar,e.lines.map(l=>[l.account,l.side,l.amount])];
    const related=journalAccounts(accounts,exercise).map(x=>x.a[0]);
    assert.ok(e.lines.every(l=>related.includes(l.account)),e.title_ar);
    assert.ok(related.length>e.lines.length && related.length<accounts.length,e.title_ar);
    assert.ok(!related.includes('101'),e.title_ar);
    sets.add(related.join(','));
  }
  assert.equal(sets.size,data.exercises.length);
  assert.equal(journalAccounts(accounts,null).length,accounts.length);
  assert.deepEqual([...new Set(journalAccounts(accounts,null).map(x=>x.a[0][0]))],['1','2','3','4','5','6','7']);
});
test('Every exercise balances and accepts reordered entries',()=>{
  for(const e of data.exercises){
    const sol=e.lines.map(l=>[l.account,l.side,l.amount]);
    const rows=sol.map(([c,s,v])=>({c,s,v})).reverse();
    assert.equal(evaluate(rows,sol).correct,true);
    rows[0].c='101';
    assert.equal(evaluate(rows,sol).correct,false);
    rows[0].v+=0.01;
    assert.equal(evaluate(rows,sol).balanced,false);
  }
});

test('Journal print snapshot preserves amounts, groups debits first and does not mutate the attempt',()=>{
  const lines=[{c:'401',s:'c',v:59500},{c:'380',s:'d',v:50000},{c:'4456',s:'d',v:9500},{c:'',s:'d',v:0}];
  const lookup=c=>['401','380','4456'].includes(c);
  const entry=journalSnapshot(lines,lookup,evaluate,'شراء بضاعة برسم','2026-12-23');
  assert.deepEqual(entry.lines.map(r=>r.c),['380','4456','401']);
  assert.deepEqual(entry.lines.map(r=>r.v),[50000,9500,59500]);
  assert.equal(lines[0].c,'401');
  assert.equal(entry.description,'شراء بضاعة برسم');
  assert.equal(entry.date,'2026-12-23');
  lines[0].v=1;
  assert.equal(entry.lines[2].v,59500);
  assert.equal(journalSnapshot(lines,lookup,evaluate),null);
});

test('Journal print rejects incomplete, unknown, invalid, zero-effect or invalid-date entries',()=>{
  const lookup=c=>['512','101'].includes(c);
  const lines=[{c:'512',s:'d',v:10},{c:'101',s:'c',v:10}];
  for(const bad of [
    [{c:'512',s:'d',v:10},{c:'',s:'c',v:10}],
    [{c:'512',s:'d',v:10},{c:'101',s:'c',v:10},{c:'101',s:'d',v:0}],
    [{c:'999',s:'d',v:10},{c:'101',s:'c',v:10}],
    [{c:'512',s:'d',v:10,error:'invalid'},{c:'101',s:'c',v:10}],
    [{c:'512',s:'d',v:10},{c:'512',s:'c',v:10}],
    [{c:'512',s:'d',v:1.001},{c:'101',s:'c',v:1.001}]
  ])assert.equal(journalSnapshot(bad,lookup,evaluate),null);
  assert.equal(journalSnapshot(lines,lookup,evaluate,'قيد','2026-02-30'),null);
  assert.ok(journalSnapshot(lines,lookup,evaluate));
});
