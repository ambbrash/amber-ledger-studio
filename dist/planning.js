const dayMilliseconds = 86400000;
const dateGap = (a,b) => Math.round((Date.parse(a)-Date.parse(b))/dayMilliseconds);
const merchantKey = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const shiftMonth = (value,offset) => {
  const [year,index] = value.split('-').map(Number);
  return isoDate(new Date(year,index-1+offset,1)).slice(0,7);
};
const usd = cents => (cents/100).toFixed(2);
const cents = value => Math.round(Number(value)*100);
const spendingIn = (rows,category) => rows.reduce((sum,row) => {
  if (row.type !== 'expense' || row.transfer) return sum;
  return sum + (row.splits ? row.splits.filter(item => item.category === category).reduce((n,item) => n+item.amount,0) : row.category === category ? row.amount : 0);
},0);
const ruleFor = label => (state.rules || []).find(rule => merchantKey(label).includes(merchantKey(rule.merchant)));
const panelView = (title,body,tools='') => '<section class="panel feature-panel"><div class="section-head"><h2>'+title+'</h2>'+tools+'</div><div class="feature-body">'+body+'</div></section>';
const itemView = (title,details,tools='') => '<div class="feature-item"><div><strong>'+encode(title)+'</strong><small>'+encode(details)+'</small></div><div class="controls">'+tools+'</div></div>';
const itemButton = (title,operation,id) => '<button type="button" data-feature="'+operation+'" data-id="'+encode(id)+'">'+title+'</button>';
const progressBar = (amount,target) => '<div class="track" role="progressbar" aria-label="Progress" aria-valuenow="'+Math.max(0,Math.round(amount/target*100))+'" aria-valuemax="'+Math.max(100,Math.round(amount/target*100))+'"><i style="width:'+Math.max(0,Math.min(100,amount/target*100))+'%"></i></div>';
const amountField = (label,key,value,minimum='0.00') => field(label,key,value,'number','step="0.01" min="'+minimum+'" max="999999999" required');
const categoryOptions = () => categories.map(value => [value,value]);
const labeledCheck = (label,key,value) => '<label class="feature-check"><input type="checkbox" name="'+key+'"'+(value?' checked':'')+'> '+label+'</label>';
const featureLinks = () => '<div class="feature-links"><a class="button" href="#reports/budget">Budgets &amp; goals</a><a class="button" href="#reports/bills">Bills &amp; subscriptions</a><a class="button" href="#reports/worth">Net worth</a></div>';

async function changeRecord(key,record,message) {
  const items = state[key] || [];
  if (await save({...state,[key]:[...items.filter(item => item.id !== record.id),record]},message)) drawer.close();
}
async function removeRecord(key,id,message) {
  if (await save({...state,[key]:(state[key] || []).filter(item => item.id !== id)},message)) drawer.close();
}
function removeControl(key,id,label) {
  return itemButton(label,'remove-'+key,id);
}
function bindDelete(key,record,message) {
  if (!record) return;
  editor.querySelector('[data-feature]')?.addEventListener('click',() => openEditor('Remove entry','<p>Remove this entry?</p>','Remove',() => removeRecord(key,record.id,message),{destructive:true}));
}
function budgetMonth() { return period || month; }
function budgetTotals(budget,selected) {
  const current = spendingIn(state.transactions.filter(row => row.date.startsWith(selected)),budget.category);
  let carry = 0;
  if (budget.rollover) {
    const spending = new Map();
    for (const row of state.transactions) {
      const key = row.date.slice(0,7);
      if (key < budget.start || key >= selected) continue;
      spending.set(key,(spending.get(key) || 0)+spendingIn([row],budget.category));
    }
    for (let key = budget.start; key < selected; key = shiftMonth(key,1)) {
      carry = Math.max(0,carry+budget.amount-(spending.get(key) || 0));
    }
  }
  return {current,carry,available:budget.amount+carry};
}
function budgetView() {
  const selected = budgetMonth();
  const budgets = (state.budgets || []).filter(item => item.start <= selected);
  return '<div class="toolbar"><label class="controls">Budget month <input id="budget-month" type="month" value="'+selected+'"></label></div>'+panelView('Category budgets',budgets.map(budget => {
    const {current,carry,available} = budgetTotals(budget,selected);
    const left = available-current;
    return itemView(budget.category,money(current)+' of '+money(available)+' spent · '+money(Math.abs(left))+(left < 0 ? ' over' : ' left')+(carry ? ' · '+money(carry)+' rolled over' : ''),itemButton('Edit','budget',budget.id))+progressBar(current,available);
  }).join('') || '<p>Set a limit to track spending in a category.</p>',itemButton('Add budget','budget',''))+
  panelView('Savings and payoff goals',(state.goals || []).map(goal =>
    itemView(goal.name,money(goal.progress)+' of '+money(goal.target)+(goal.due ? ' · '+dateText(goal.due) : ''),itemButton('Update','goal',goal.id))+progressBar(goal.progress,goal.target)
  ).join('') || '<p>Set a target and update your progress as you go.</p>',itemButton('Add goal','goal',''));
}
function budgetEditor(budget) {
  openEditor(budget ? 'Edit category budget' : 'Add category budget',
    select('Category','category',categoryOptions(),budget?.category || categories[1])+amountField('Monthly limit (USD)','amount',budget ? usd(budget.amount) : '','0.01')+
    field('Starting month','start',budget?.start || budgetMonth(),'month','required')+labeledCheck('Roll unused budget into the next month','rollover',budget?.rollover),
    'Save budget',values => {
      const duplicate = (state.budgets || []).find(item => item.category === values.category && item.id !== budget?.id);
      if (duplicate) { editor.querySelector('[name=category]').setCustomValidity('This category already has a budget.'); editor.reportValidity(); return; }
      return changeRecord('budgets',{...values,rollover:Boolean(values.rollover),id:budget?.id || crypto.randomUUID(),amount:cents(values.amount)},'Budget saved');
    },{symbol:'wallet',extra:budget ? removeControl('budgets',budget.id,'Remove') : ''});
  editor.querySelector('[name=category]').onchange = event => event.target.setCustomValidity('');
  bindDelete('budgets',budget,'Budget removed');
}
function goalEditor(goal) {
  openEditor(goal ? 'Update goal' : 'Add goal',field('Goal name','name',goal?.name,'text','required maxlength="80"')+
    amountField('Target (USD)','target',goal ? usd(goal.target) : '','0.01')+amountField('Progress (USD)','progress',goal ? usd(goal.progress) : '0.00')+
    field('Target date','due',goal?.due,'date'),'Save goal',values => changeRecord('goals',{
      ...values,id:goal?.id || crypto.randomUUID(),target:cents(values.target),progress:cents(values.progress)
    },'Goal saved'),{symbol:'trend',extra:goal ? removeControl('goals',goal.id,'Remove') : ''});
  bindDelete('goals',goal,'Goal removed');
}

function billSuggestions() {
  const groups = new Map();
  const tracked = new Set((state.bills || []).map(item => merchantKey(item.name)));
  for (const row of sorted(state.transactions)) {
    const key = merchantKey(row.description);
    if (!key || tracked.has(key) || row.type !== 'expense' || row.transfer) continue;
    const group = groups.get(key) || [];
    if (!group.some(item => item.date === row.date)) group.push(row);
    groups.set(key,group);
  }
  return [...groups.values()].filter(rows => rows.length >= 2 && dateGap(rows[0].date,rows[1].date) >= 24 && dateGap(rows[0].date,rows[1].date) <= 37).map(rows => rows[0]);
}
function billDates(bill,selected) {
  if (!bill.next || selected < bill.next.slice(0,7)) return [];
  const day = Number(bill.next.slice(-2));
  const [year,index] = selected.split('-').map(Number);
  if (bill.cadence === 'yearly' && selected.slice(-2) !== bill.next.slice(5,7)) return [];
  const result = selected+'-'+String(Math.min(day,new Date(year,index,0).getDate())).padStart(2,'0');
  return result < bill.next ? [] : [result];
}
function billPrice(bill) {
  return sorted(state.transactions.filter(row => row.type === 'expense' && !row.transfer && merchantKey(row.description) === merchantKey(bill.name)))[0]?.amount;
}
function billsView() {
  return panelView('Tracked bills',(state.bills || []).map(bill => {
    const price = billPrice(bill);
    const change = price != null && price !== bill.amount ? ' · Last charge '+money(price) : '';
    return itemView(bill.name,money(bill.amount)+' · '+bill.cadence+' · starts '+dateText(bill.next)+change,itemButton('Edit','bill',bill.id));
  }).join('') || '<p>Add a bill to see its expected dates on the ledger calendar.</p>',itemButton('Add bill','bill',''))+
  panelView('Suggested subscriptions',billSuggestions().map(row => itemView(row.description,'Recent monthly charge '+money(row.amount),itemButton('Track','suggest-bill',row.id))).join('') || '<p>Monthly patterns appear here once enough transactions are available.</p>');
}
function billEditor(bill,suggestion) {
  const date = suggestion?.date;
  const firstDue = date ? billDates({next:date,cadence:'monthly'},shiftMonth(date.slice(0,7),1))[0] : isoDate(new Date());
  openEditor(bill ? 'Edit bill' : 'Track bill',field('Bill or subscription','name',bill?.name || suggestion?.description,'text','required maxlength="100"')+
    amountField('Expected charge (USD)','amount',bill ? usd(bill.amount) : suggestion ? usd(suggestion.amount) : '','0.01')+
    field('First expected date','next',bill?.next || firstDue,'date','required')+
    select('Repeats','cadence',[['monthly','Monthly'],['yearly','Yearly']],bill?.cadence || 'monthly'),
    'Save bill',values => changeRecord('bills',{...values,id:bill?.id || crypto.randomUUID(),amount:cents(values.amount)},'Bill saved'),
    {symbol:'calendar',extra:bill ? removeControl('bills',bill.id,'Remove') : ''});
  bindDelete('bills',bill,'Bill removed');
}
function worthTotals() {
  const balances = state.accounts.map(account => balance(account));
  return {assets:balances.reduce((sum,value)=>sum+Math.max(0,value),0),debts:-balances.reduce((sum,value)=>sum+Math.min(0,value),0)};
}
function worthView() {
  const {assets,debts} = worthTotals();
  const snapshots = [...(state.snapshots || [])].sort((a,b) => b.id.localeCompare(a.id));
  return '<section class="summary">'+metric('Net worth',assets-debts,'bank','main')+metric('Assets',assets,'trend','income')+metric('Debts',debts,'wallet','expense')+'</section>'+
    panelView('Balance history',snapshots.map((item,index) => {
      const change = snapshots[index+1] ? (item.assets-item.debts)-(snapshots[index+1].assets-snapshots[index+1].debts) : null;
      return itemView(monthText(item.id),money(item.assets-item.debts)+' net worth · '+money(item.assets)+' assets · '+money(item.debts)+' debts'+(change===null ? '' : ' · '+(change>=0?'+':'')+money(change)+' change'));
    }).join('') || '<p>Save a monthly snapshot to track changes in your balances.</p>',itemButton('Save snapshot','snapshot',''))+
    panelView('Accounts and balances',state.accounts.map(account => itemView(account.name,money(balance(account)))).join('') || '<p>Add your assets and debts as accounts.</p>');
}
function snapshotEditor() {
  const {assets,debts} = worthTotals();
  openEditor('Save net worth snapshot',field('Month','date',month,'month','required')+
    amountField('Assets (USD)','assets',usd(assets))+amountField('Debts (USD)','debts',usd(debts))+
    '<p>Saving the same month replaces its previous snapshot.</p>','Save snapshot',
    values => changeRecord('snapshots',{id:values.date,assets:cents(values.assets),debts:cents(values.debts)},'Snapshot saved'),{symbol:'bank'});
}

function receiptMatches(draft) {
  const merchant = merchantKey(draft.receipt.merchant || draft.description);
  return sorted(state.transactions).filter(row => !row.transfer && !row.receipt && row.type === draft.type &&
    draft.amount > 0 && row.amount === draft.amount && draft.date && Math.abs(dateGap(row.date,draft.date)) <= 7
  ).map(row => ({row,merchantMatch:Boolean(merchant && merchantKey(row.description) && (merchantKey(row.description).includes(merchant) || merchant.includes(merchantKey(row.description))))}))
    .sort((a,b) => Number(b.merchantMatch)-Number(a.merchantMatch) || Math.abs(dateGap(a.row.date,draft.date))-Math.abs(dateGap(b.row.date,draft.date)));
}
function receiptInboxView() {
  const drafts = state.receiptInbox || [];
  return panelView('Receipt review',drafts.length ? drafts.map(draft => {
    const matches = receiptMatches(draft);
    return itemView(draft.description || 'Unidentified receipt',
      [draft.date && dateText(draft.date), draft.amount ? money(draft.amount) : 'Amount needs review', matches.length ? matches.length+' possible '+(matches.length===1?'match':'matches') : 'Waiting for a matching transaction'].filter(Boolean).join(' · '),
      itemButton('Review','review-receipt',draft.id));
  }).join('') : '<p>Save a scan for later to match it here after importing your statement.</p>');
}
function receiptReview(draft) {
  const matches = receiptMatches(draft);
  openEditor('Review receipt','<div class="receipt-preview">'+receiptDetails(draft.receipt)+'</div>'+
    (matches.length ? select('Possible match','target',matches.map(({row,merchantMatch}) => [row.id,
      row.description+' · '+dateText(row.date)+' · '+accountName(row.account)+(merchantMatch?' · merchant match':'')]),matches[0].row.id) :
      '<p>No matching transaction yet. You can create one now or leave the receipt in review.</p>'),
    matches.length ? 'Attach to transaction' : 'Create transaction',async values => {
      if (!matches.length) { transactionEditor(null,false,draft); return; }
      if (await save({...state,receiptInbox:state.receiptInbox.filter(item=>item.id!==draft.id),
        transactions:state.transactions.map(row=>row.id===values.target?{...row,receipt:draft.receipt}:row)},'Receipt attached')) drawer.close();
    },{symbol:'receipt',extra:itemButton('Discard','discard-receipt',draft.id)+(matches.length ? itemButton('Create new','create-receipt',draft.id) : '')});
  editor.querySelector('[data-feature="create-receipt"]')?.addEventListener('click',()=>transactionEditor(null,false,draft));
  editor.querySelector('[data-feature="discard-receipt"]').onclick = () => openEditor('Discard receipt','<p>Remove this pending receipt from review?</p>','Discard',()=>removeRecord('receiptInbox',draft.id,'Receipt discarded'),{destructive:true});
}
function merchantRuleEditor(rule) {
  openEditor(rule ? 'Edit merchant rule' : 'Add merchant rule',field('Merchant name contains','merchant',rule?.merchant,'text','required maxlength="100"')+
    select('Assign category','category',categoryOptions(),rule?.category || 'Other')+
    '<p>Rules apply to future imports and scanned receipts.</p>','Save rule',values => {
      if (!merchantKey(values.merchant)) { notify('Enter a merchant name.'); return; }
      return changeRecord('rules',{...values,id:rule?.id || crypto.randomUUID()},'Merchant rule saved');
    },{symbol:'settings',extra:rule ? removeControl('rules',rule.id,'Remove') : ''});
  bindDelete('rules',rule,'Rule removed');
}
function rulesView() {
  return panelView('Merchant rules',(state.rules || []).map(rule=>itemView(rule.merchant,'Assign to '+rule.category,itemButton('Edit','rule',rule.id))).join('') ||
    '<p>Automatically categorize imported and scanned purchases that match a merchant name.</p>',itemButton('Add rule','rule',''));
}
function splitEditor(row) {
  const original = row.splits || [{category:row.category,amount:row.amount}];
  const pair = (item,index) => '<div class="form-grid split-pair">'+select('Category','category'+index,categoryOptions(),item.category)+amountField('Amount (USD)','amount'+index,item.amount ? usd(item.amount) : '','0.01')+'</div>';
  openEditor('Split transaction','<p>Divide '+money(row.amount)+' across categories.</p><div id="split-rows">'+original.map(pair).join('')+
    (original.length===1 ? pair({category:categories.find(name=>name!==row.category),amount:0},1) : '')+'</div><button type="button" id="add-split">Add category</button><p id="split-error" role="status"></p>',
    'Save split',async values => {
      const pairs = [...editor.querySelectorAll('.split-pair')];
      const splits = pairs.map((_,index) => ({category:values['category'+index],amount:cents(values['amount'+index])}));
      if (splits.reduce((sum,item)=>sum+item.amount,0)!==row.amount) { $('#split-error').textContent='Split amounts must add up to '+money(row.amount)+'.'; return; }
      if (await save({...state,transactions:state.transactions.map(item=>item.id===row.id?{...item,splits}:item)},'Split saved')) drawer.close();
    },{symbol:'list',extra:row.splits?'<button type="button" id="clear-split" class="quiet">Remove split</button>':''});
  $('#add-split').onclick = () => $('#split-rows').insertAdjacentHTML('beforeend',pair({category:'Other',amount:0},editor.querySelectorAll('.split-pair').length));
  if ($('#clear-split')) $('#clear-split').onclick = async () => {
    if (await save({...state,transactions:state.transactions.map(item=>item.id===row.id?{...item,splits:undefined}:item)},'Split removed')) drawer.close();
  };
}
function transferEditor(row) {
  const candidates = sorted(state.transactions.filter(item => item.amount===row.amount && item.account!==row.account && item.type!==row.type && !item.transfer && !item.splits && Math.abs(dateGap(item.date,row.date))<=7));
  const details = row.transfer ? '<p>Unlinking restores both entries to spending and income reports.</p>' :
    candidates.length ? select('Other side of transfer','target',candidates.map(item=>[item.id,item.description+' · '+accountName(item.account)+' · '+dateText(item.date)]),candidates[0].id) :
      '<p>There are no opposite entries with the same amount in another account within seven days. Add or import the other side first.</p>';
  openEditor(row.transfer ? 'Unlink transfer' : 'Link transfer',details,
    row.transfer ? 'Unlink' : candidates.length ? 'Link transfer' : 'Done',async values => {
      if (!row.transfer && !candidates.length) { drawer.close(); return; }
      const transactions = state.transactions.map(item => {
        if (row.transfer) return item.transfer===row.transfer ? {...item,transfer:undefined} : item;
        if (item.id===row.id || item.id===values.target) return {...item,transfer:row.id};
        return item;
      });
      if (await save({...state,transactions},row.transfer ? 'Transfer unlinked' : 'Transfer linked')) drawer.close();
    },{symbol:'bank'});
}
function transactionTools(row) {
  return '<div class="controls transaction-tools">'+
    (!row.transfer && row.type==='expense' ? itemButton(row.splits?'Edit split':'Split categories','split',row.id) : '')+
    (!row.splits ? itemButton(row.transfer?'Unlink transfer':'Link transfer','transfer',row.id) : '')+'</div>';
}
function featureAction(button) {
  const find = key => (state[key] || []).find(item=>item.id===button.dataset.id);
  const row = () => find('transactions');
  const actions = {
    budget:()=>budgetEditor(find('budgets')),goal:()=>goalEditor(find('goals')),bill:()=>billEditor(find('bills')),
    'suggest-bill':()=>billEditor(null,row()),snapshot:snapshotEditor,rule:()=>merchantRuleEditor(find('rules')),
    'review-receipt':()=>{ const draft=find('receiptInbox'); if(draft) receiptReview(draft); },
    split:()=>{ if(row()) splitEditor(row()); },transfer:()=>{ if(row()) transferEditor(row()); }
  };
  actions[button.dataset.feature]?.();
}
