const importColumns = {
  description:['description','merchant','payee','name','transaction description'],
  date:['date','transaction date','posted date','posting date'],
  amount:['amount','transaction amount','net amount'],
  type:['type','transaction type'],
  account:['account','account name'],
  category:['category'],
  notes:['notes','memo']
};
function importDate(value) {
  const short = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/);
  const date = short ? (short[3].length===2?'20':'')+short[3]+'-'+short[1].padStart(2,'0')+'-'+short[2].padStart(2,'0') : value;
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date+'T00:00:00Z').toJSON()?.slice(0,10)===date ? date : '';
}
function importEntries(lines,mapping) {
  const seen = new Set(state.transactions.map(duplicateKey));
  return lines.map((line,index) => {
    const value = name => mapping[name] === '' ? '' : line[Number(mapping[name])]?.trim() || '';
    const date = importDate(value('date'));
    const raw = value('amount').replace(/[$,\s]/g,'').replace(/^\((.*)\)$/,'-$1');
    const amount = cents(raw);
    const description = value('description');
    const explicitType = value('type').toLowerCase();
    const typeMap = {expense:'expense',debit:'expense',purchase:'expense',income:'income',credit:'income',deposit:'income'};
    const type = Object.hasOwn(typeMap,explicitType) ? typeMap[explicitType] : (mapping.sign==='positive-expense' ? amount>0 : amount<0)?'expense':'income';
    const account = state.accounts.find(item=>item.name.toLowerCase()===value('account').toLowerCase())?.id || mapping.fallback;
    const issue = !date || !description || !/^-?\d+(?:\.\d{1,2})?$/.test(raw) || !Number.isSafeInteger(amount) || !amount || (explicitType && !Object.hasOwn(typeMap,explicitType)) ? 'Check date, description, amount or type' : value('account') && !state.accounts.some(item=>item.name.toLowerCase()===value('account').toLowerCase()) ? 'Unrecognized account' : '';
    const category = ruleFor(description)?.category || categories.find(item=>item.toLowerCase()===value('category').toLowerCase()) || 'Other';
    const entry = {date,description,amount:Math.abs(amount),type,account,category,notes:value('notes')};
    const key = duplicateKey(entry);
    const duplicate = !issue && seen.has(key);
    if (!issue) seen.add(key);
    return {entry,issue,duplicate,index};
  });
}
function duplicateKey(row) {return JSON.stringify([row.date,row.amount,row.type,row.account,merchantKey(row.description)]);}
function importPreview(file,lines,mapping) {
  let rows = importEntries(lines,mapping);
  const valid = rows.filter(item=>!item.issue);
  const bad = rows.length-valid.length;
  const duplicates = valid.filter(item=>item.duplicate).length;
  const content = '<p>'+encode(file.name)+' · '+valid.length+' valid · '+duplicates+' possible duplicates · '+bad+' invalid</p>'+
    (duplicates ? labeledCheck('Include possible duplicates','duplicates',false) : '')+
    '<div class="import-preview">'+rows.slice(0,35).map(item=>itemView(item.entry.description || 'Row '+(item.index+2),
      item.issue || [dateText(item.entry.date),money(item.entry.amount),accountName(item.entry.account),item.entry.category,item.duplicate?'Possible duplicate':''].filter(Boolean).join(' · '))).join('')+
    (rows.length>35?'<p>Showing the first 35 of '+rows.length+' rows.</p>':'')+'</div>';
  openEditor('Preview CSV import',content,'Import transactions',async values => {
    rows = importEntries(lines,mapping);
    const transactions = rows.filter(item=>!item.issue && (values.duplicates || !item.duplicate)).map(({entry})=>({...entry,id:crypto.randomUUID()}));
    if (!transactions.length) { notify('There are no new transactions to import.'); return; }
    if (await save({...state,transactions:[...state.transactions,...transactions]},transactions.length+' transactions imported')) drawer.close();
  },{symbol:'up'});
}
async function mapImport(file) {
  const [head,...lines] = parseCsv((await file.text()).replace(/^\uFEFF/,''));
  if (!head || !lines.length) throw new Error('The CSV needs a header and at least one entry.');
  const fallback = currentAccount() || state.accounts[0];
  if (!fallback) throw new Error('Add an account before importing.');
  const options = head.map((label,index)=>[String(index),label+' (column '+(index+1)+')']);
  const fields = Object.entries(importColumns).map(([name,aliases])=>{
    const found = head.findIndex(label=>aliases.includes(label.trim().toLowerCase()));
    const required = ['description','date','amount'].includes(name);
    return '<label class="field">'+name[0].toUpperCase()+name.slice(1)+' column<select name="'+name+'"'+(required?' required':'')+'>'+
      option('',required?'Choose column':'Skip column',found<0?'':String(found))+options.map(([value,label])=>option(value,label,String(found))).join('')+'</select></label>';
  }).join('');
  openEditor('Map CSV columns',fields+select('Default account','fallback',state.accounts.map(item=>[item.id,item.name]),fallback.id)+
    select('When the CSV has no type','sign',[['negative-expense','Negative amounts are expenses'],['positive-expense','Positive amounts are expenses']],'negative-expense'),
    'Preview import',values=>importPreview(file,lines,values),{symbol:'up'});
}
