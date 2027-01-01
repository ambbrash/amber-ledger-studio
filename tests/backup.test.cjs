const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {parseLedgerBackup}=require('../dist/backup.js');
const image='data:image/jpeg;base64,AA==';
const record={sample:false,accounts:[
  {id:'a',name:'Checking',type:'Checking',opening:10000},{id:'b',name:'Savings',type:'Savings',opening:20000}
],transactions:[
  {id:'x',account:'a',type:'expense',date:'2026-12-01',amount:500,description:'Test',category:'Groceries',notes:'',receipt:{image,items:[{name:'Item',amount:5}],text:'OCR text'}},
  {id:'y',account:'a',type:'expense',date:'2026-12-03',amount:1000,description:'Transfer',category:'Other',transfer:'y'},
  {id:'z',account:'b',type:'income',date:'2026-12-03',amount:1000,description:'Transfer',category:'Other',transfer:'y'},
  {id:'s',account:'a',type:'expense',date:'2026-12-04',amount:200,description:'Split',category:'Other',splits:[{category:'Health',amount:100},{category:'Shopping',amount:100}]}
],budgets:[{id:'budget',category:'Groceries',amount:10000,start:'2026-12',rollover:true}],
goals:[{id:'goal',name:'Goal',target:20000,progress:3000,due:''}],
bills:[{id:'bill',name:'Bill',amount:3000,next:'2026-12-05',cadence:'monthly'}],
rules:[{id:'rule',merchant:'Test',category:'Groceries'}],
snapshots:[{id:'2026-12',assets:30000,debts:0}],
receiptInbox:[{id:'draft',receipt:{image,items:[]},description:'Unmatched'}]};
test('legacy Site backup round trip preserves all records, links, OCR and attachment fields',()=>{
 assert.deepEqual(parseLedgerBackup(JSON.stringify(record)),{state:record,appearance:null});
});
test('portable backup round trip preserves theme/font as well',()=>{
 const appearance={theme:'forest',font:'inter'};
 const envelope={format:'amber-ledger-studio-backup',version:1,state:record,appearance};
 assert.deepEqual(parseLedgerBackup(JSON.stringify(envelope)),{state:record,appearance});
});
test('valid empty ledger allowed, but export status cannot be mistaken for a backup',()=>{
 assert.deepEqual(parseLedgerBackup('{"accounts":[],"transactions":[]}').state,{accounts:[],transactions:[]});
 assert.throws(()=>parseLedgerBackup(fs.readFileSync('migration/data-export-status.json','utf8')));
});
test('reject malformed and orphaned records',()=>{
 assert.throws(()=>parseLedgerBackup('{}'));
 const altered=structuredClone(record); altered.transactions[0].account='missing';
 assert.throws(()=>parseLedgerBackup(JSON.stringify(altered)),/relationship/);
});
test('reject duplicate IDs, unpaired transfers and unsafe receipt URLs',()=>{
 const duplicate=structuredClone(record); duplicate.transactions.push(duplicate.transactions[0]);
 assert.throws(()=>parseLedgerBackup(JSON.stringify(duplicate)),/duplicate/);
 const transfer=structuredClone(record); transfer.transactions.splice(1,1);
 assert.throws(()=>parseLedgerBackup(JSON.stringify(transfer)),/unpaired/);
 const receipt=structuredClone(record); receipt.transactions[0].receipt.image='javascript:alert(1)';
 assert.throws(()=>parseLedgerBackup(JSON.stringify(receipt)),/embedded/);
});
test('all HTML script and stylesheet references are present locally',()=>{
 const html=fs.readFileSync('dist/index.html','utf8');
 for(const [,relative] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) assert.ok(fs.existsSync('dist/'+relative),relative);
 for(const name of ['eng.traineddata.gz','tesseract-core-lstm.wasm.js','worker.min.js','tesseract.min.js']) assert.ok(fs.statSync('dist/ocr/'+name).size>1000);
});
test('backup restoration invokes normal persistence with unchanged record data',async()=>{
 const context={module:{exports:{}},confirm:()=>true,save:async data=>{context.saved=data;return true},appearance:{theme:'blue',font:'geist'},applyAppearance:()=>{},localStorage:{setItem:(k,v)=>{context.preference=JSON.parse(v)}},appearanceKey:'test',render:()=>{},notify:m=>{throw Error(m)}};
 vm.createContext(context);
 vm.runInContext(fs.readFileSync('dist/backup.js','utf8'),context);
 context.text=JSON.stringify({format:'amber-ledger-studio-backup',version:1,state:record,appearance:{theme:'amber',font:'inter'}});
 await vm.runInContext('restoreLedgerFile({text:async()=>text})',context);
 assert.equal(JSON.stringify(context.saved),JSON.stringify(record));
 assert.deepEqual(context.preference,{theme:'amber',font:'inter'});
});
