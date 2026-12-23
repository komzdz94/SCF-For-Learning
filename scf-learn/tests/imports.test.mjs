import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
const require=createRequire(import.meta.url);
require('../static/practice.js');
const {analyze,readCSV,pdfTable,sectionOf}=require('../static/imports.js');
const data=require('../data/scf_dz.json');
const codes=new Set(data.classes.flatMap(c=>c.accounts.map(a=>a.code)));
const parse=(csv,kind='balance')=>analyze(readCSV(csv),kind,c=>codes.has(c));

test('SCF sections and bilingual account columns',()=>{
  for(const code of codes)assert.equal(sectionOf(code),Number(code[0])<=5?'balance':'income');
  const result=parse('\uFEFFرقم الحساب;مدين;دائن\r\n٥١٢;١٢٣٤٫٥٠;\r\n101;;1 234,50');
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.rows,[{c:'512',s:'d',v:1234.5},{c:'101',s:'c',v:1234.5}]);
  const t=parse('Compte,Libellé,Débit,Crédit\n600,"A, B","1,200.00",\n700,Ventes,,2200','income');
  assert.deepEqual(t.rows,[{c:'600',s:'d',v:1200},{c:'700',s:'c',v:2200}]);
  assert.deepEqual(t.errors,[]);
});
test('Account, side, value notation',()=>{
  const r=parse('Account\tSide\tAmount\n600\tDebit\t100\n700\tCredit\t120','income');
  assert.equal(r.rows.length,2);
  assert.equal(r.rows[1].s,'c');
  assert.equal(parse('الحساب;الجهة;المبلغ\n101;دائن;5').rows[0].s,'c');
});
test('Reject mixed sections, missing or duplicate codes and bad amounts',()=>{
  const content='Compte;Débit;Crédit\n';
  for(const row of ['700;0;12','999;50;0','101;-1;0','411;1;1','512;;','512;11;0\n512;13;0','101;10x;0','101;=3+1;0']){
    assert.ok(parse(content+row).errors.length,row);
  }
  assert.match(parse(content+'411;99;0','income').errors[0],/الميزانية/);
  assert.match(parse(content+'101;0;100\n700;0;60').errors[0],/حساب النتائج/);
  assert.throws(()=>parse(content+'101;0;0'));
  assert.throws(()=>parse('Compte;Debit;Credit;Credit\n101;0;40;50'));
  assert.throws(()=>parse('Bilan\n'+content+'700;0;1','income'));
  assert.throws(()=>parse('Compte;Debit;Credit\n"512;1;0'));
});
test('Text PDF positions preserve empty cells, including RTL columns',()=>{
  const token=(str,x,y)=>({str,width:32,transform:[1,0,0,1,x,y]});
  const m=pdfTable([[token('رقم الحساب',400,90),token('مدين',260,90),token('دائن',60,90),
    token('512',400,70),token('140',260,70),token('101',400,50),token('140',60,50)]]);
  const result=analyze(m,'balance',c=>codes.has(c));
  assert.equal(result.errors.length,0);
  assert.equal(result.rows[1].s,'c');
  assert.throws(()=>pdfTable([[]]),/المسح/);
  const first=[token('Compte',10,90),token('Debit',160,90),token('Credit',300,90),token('512',10,70),token('100',160,70)];
  assert.throws(()=>pdfTable([first,[token('101',10,50),token('100',300,50)]]),/عناوين/);
  assert.throws(()=>pdfTable([first,[]]),/الصفحة 2/);
  assert.throws(()=>pdfTable([[...first,token('101',10,50),token('100',230,50)]]),/عمودين/);
});
test('Refuse shifted CSV amounts instead of silently truncating thousands',()=>{
  for(const row of ['512,1,000,','101,,2,000','512,12,0,27'])
    assert.match(parse('Compte,Debit,Credit\n'+row).errors[0],/أعمدة|الأعمدة/);
  assert.equal(parse('Compte,Debit,Credit\n101,,"2,000"').rows[0].v,2000);
  assert.throws(()=>parse('Compte;Side;Amount;Credit\n512;d;100;0'));
});
