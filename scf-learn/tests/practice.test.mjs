import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {amount,evaluate}=require('../static/practice.js');
const data=require('../data/scf_dz.json');

test('Arabic, decimal and invalid amounts',()=>{
  for(const v of ['١٬٢٣٤٫٥٠','۱۲۳۴٫۵','1,234.50'])assert.equal(amount(v).v,1234.50);
  for(const v of ['-42','−٤','5.431','1,2','33abc','Infinity'])assert.ok(amount(v).error);
  assert.equal(evaluate([{s:'d',...amount('-1')}]).invalid,true);
  assert.equal(evaluate([]).empty,true);
  assert.equal(evaluate([]).balanced,false);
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
