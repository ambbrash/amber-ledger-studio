const paths = {
  camera:'<path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="3"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 17 5-5 4 4 3-3 6 6"/><circle cx="15" cy="9" r="1"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  scan:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M7 12h10M9 8h6m-6 8h6"/>',
  receipt:'<path d="M6 3v18l3-2 3 2 3-2 3 2V3l-3 2-3-2-3 2-3-2Zm3 6h6m-6 4h6"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/>',
  bank:'<path d="m3 9 9-5 9 5H3Zm2 11h14M7 12v5m5-5v5m5-5v5"/>',
  chart:'<path d="M4 4v16h16M8 16v-4m5 4V8m5 8V5"/>',
  settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="#fffefa"/><circle cx="15" cy="17" r="2" fill="#fffefa"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
  down:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  up:'<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  trend:'<path d="m4 16 6-6 4 4 6-8m-5 0h5v5"/>',
  wallet:'<path d="M4 6h16v13H4zM4 10h16m-5 5h2"/>',
  filter:'<path d="M4 6h16M7 12h10m-7 6h4"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
const $ = selector => document.querySelector(selector);
const encode = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value / 100);
const signed = transaction => (transaction.type === 'income' ? '+' : '−') + money(transaction.amount);
const isoDate = date => new Date(date.getTime() - date.getTimezoneOffset()*60000).toISOString().slice(0,10);
const now = new Date();
const month = isoDate(now).slice(0,7);
const dateText = value => new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'}).format(new Date(value+'T12:00:00'));
const monthText = value => new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric'}).format(new Date(value+'-01T12:00:00'));
const categories = ['Pay & income','Groceries','Dining','Bills','Shopping','Fuel','Health','Subscriptions','Other'];
const key = 'amber-ledger-studio-v1';
const fixture = [
  ['Payroll','income',240000,'checking','Pay & income',1],
  ['Greenway Market','expense',8642,'checking','Groceries',2],
  ['Monthly rent','expense',125000,'checking','Bills',2],
  ['Northline Coffee','expense',1240,'checking','Dining',3],
  ['City Fuel','expense',4900,'card','Fuel',3],
  ['Mobile plan','expense',4500,'card','Bills',4],
  ['Bookshop','expense',3250,'card','Shopping',4],
  ['Neighborhood Grocery','expense',5682,'checking','Groceries',5]
];
function seed() {
  return {
    sample: true,
    accounts: [
      {id:'checking',name:'Everyday Checking',type:'Checking',opening:164000},
      {id:'savings',name:'Reserve Savings',type:'Savings',opening:320000},
      {id:'card',name:'Credit Card',type:'Credit card',opening:0}
    ],
    transactions: fixture.map(([description,type,amount,account,category,day],index) => ({
      id:'example-'+index,description,type,amount,account,category,date:month+'-'+String(Math.min(now.getDate(),day)).padStart(2,'0'),notes:''
    }))
  };
}
let state;
try { state = JSON.parse(localStorage.getItem(key)) || seed(); }
catch { state = seed(); }
let database;
let saving = false;
let revision = 0;
function openDatabase() {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open(key+'-records',1);
    request.onupgradeneeded = () => request.result.createObjectStore('ledger');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
const ready = (async () => {
  try {
    database = await openDatabase();
    const saved = await new Promise((resolve,reject) => {
      const request = database.transaction('ledger').objectStore('ledger').get('current');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (saved) {
      state = saved.state;
      revision = saved.revision;
    }
  } catch {
    database = undefined;
  }
})();
let period = month;
let calendarMonth = month;
let selectedDay = '';
let workspaceMode = 'all';
let calendarOpen = false;
let filters = {query:'',account:'',category:'',type:''};
let expandedFilters = false;
let toastTimer;
const pages = [['overview','Overview','grid'],['activity','Activity','list'],['accounts','Accounts','bank'],['reports','Reports','chart'],['receipts','Receipts','receipt'],['settings','Settings','settings']];
const sorted = rows => [...rows].sort((a,b) => b.date.localeCompare(a.date));
const accountName = id => state.accounts.find(account => account.id === id)?.name ?? 'Unknown account';
const net = rows => rows.reduce((sum,row) => sum + (row.type === 'income' ? row.amount : -row.amount),0);
const total = (rows,type) => rows.filter(row => row.type === type && !row.transfer).reduce((sum,row) => sum+row.amount,0);
const balance = account => account.opening + net(state.transactions.filter(row => row.account === account.id));
const page = () => {
  const [name,id] = location.hash.slice(1).split('/');
  return [pages.some(item => item[0] === name) ? name : 'overview',id];
};
function notify(message) {
  const inline = $('#drawer')?.open && $('#editor-notice');
  if (inline) inline.textContent = message;
  $('#toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').textContent = '',3500);
}
async function save(next,message) {
  if (saving) return false;
  saving = true;
  try {
    if (!database) {
      if (next.transactions.some(row => row.receipt) || next.receiptInbox?.length) throw new Error('Receipt storage is unavailable in this browser.');
      localStorage.setItem(key,JSON.stringify(next));
    } else {
      await new Promise((resolve,reject) => {
        const transaction = database.transaction('ledger','readwrite');
        const store = transaction.objectStore('ledger');
        const prior = store.get('current');
        let conflict = false;
        prior.onsuccess = () => {
          if ((prior.result?.revision ?? 0) !== revision) {
            conflict = true;
            transaction.abort();
          } else store.put({state:next,revision:revision+1},'current');
        };
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(new Error(conflict ? 'The ledger changed in another tab. Reload before saving.' : 'This device could not save the change.'));
      });
      revision++;
    }
    state = next;
    render();
    notify(message);
    return true;
  } catch (error) {
    notify(error.message);
    return false;
  } finally { saving = false; }
}
function option(value,label,selected) {
  return '<option value="'+encode(value)+'"'+(value === selected ? ' selected' : '')+'>'+encode(label)+'</option>';
}
function toolbar(actions = '') {
  const months = [...new Set([month,...state.transactions.map(row => row.date.slice(0,7)),...(state.budgets || []).map(item=>item.start),period])].filter(Boolean).sort().reverse();
  return '<div class="toolbar"><div class="controls"><select id="period" aria-label="Date range">'+option('','All dates',period)+months.map(value => option(value,monthText(value),period)).join('')+'</select>'+(state.sample ? '<span class="chip">Sample data</span>' : '')+'</div><div class="controls">'+actions+'</div></div>';
}
function action(label,name,symbol) {
  return '<button type="button" data-action="'+name+'">'+(symbol ? icon(symbol) : '')+label+'</button>';
}
const exportButton = () => action('Export CSV','export','down');
const importButton = () => action('Import CSV','import','up');
function metrics(rows,account) {
  const amount = account ? balance(account) : state.accounts.reduce((sum,item) => sum+balance(item),0);
  return '<section class="summary" aria-label="Balance summary">'+
    metric(account ? 'Current balance' : 'Total balance',amount,'bank','main')+
    metric('Income',total(rows,'income'),'trend','income')+
    metric('Spending',total(rows,'expense'),'wallet','expense')+'</section>';
}
function metric(label,amount,symbol,style) {
  return '<div class="metric '+(style === 'main' ? 'main' : '')+'"><span class="metric-label">'+icon(symbol)+label+'</span><strong class="number '+style+'">'+money(amount)+'</strong></div>';
}
function register(rows,{recent=false,account=false} = {}) {
  return '<section class="panel"><div class="section-head"><h2>'+(recent ? 'Recent transactions' : 'Transactions')+'</h2>'+
    (recent ? '<a class="button quiet" href="#activity">View all</a>' : '<span id="entry-count" class="muted"></span>')+'</div>'+
    (recent ? '' : filterBar(account))+'<div id="register-rows">'+table(recent ? sorted(rows).slice(0,5) : filtered(rows))+'</div></section>';
}
function filterBar(account) {
  return '<div class="filter-bar"><div class="controls"><label class="search">'+icon('search')+
    '<input type="search" id="query" aria-label="Search transactions" placeholder="Search transactions" value="'+encode(filters.query)+'"></label>'+
    '<button id="toggle-filters" type="button" aria-expanded="'+expandedFilters+'" aria-controls="extra-filters">'+icon('filter')+' Filters</button></div>'+
    '<div class="controls" id="extra-filters" '+(expandedFilters ? '' : 'hidden')+' style="margin-top:8px">'+
    (account ? '' : '<select data-filter="account" aria-label="Account">'+option('','All accounts',filters.account)+state.accounts.map(item => option(item.id,item.name,filters.account)).join('')+'</select>')+
    '<select data-filter="category" aria-label="Category">'+option('','All categories',filters.category)+categories.map(item => option(item,item,filters.category)).join('')+'</select>'+
    '<select data-filter="type" aria-label="Transaction type">'+option('','All types',filters.type)+option('income','Income',filters.type)+option('expense','Expense',filters.type)+option('transfer','Transfer',filters.type)+'</select></div></div>';
}
function filtered(rows) {
  const query = filters.query.trim().toLowerCase();
  return sorted(rows.filter(row =>
    (!filters.account || row.account === filters.account) &&
    (!filters.category || row.category === filters.category || row.splits?.some(item=>item.category===filters.category)) &&
    (!filters.type || (filters.type === 'transfer' ? Boolean(row.transfer) : !row.transfer && row.type === filters.type)) &&
    [row.description,row.notes,row.category,accountName(row.account)].some(value => value.toLowerCase().includes(query))
  ));
}
function table(rows) {
  if (!rows.length) return '<div class="empty"><strong>No transactions in this view</strong><p>Try a different date range or add an entry.</p>'+action('Add transaction','add','plus')+'</div>';
  return '<table class="table"><thead><tr><th scope="col">Description</th><th scope="col">Date</th><th scope="col">Account</th><th scope="col">Category</th><th scope="col">Amount</th></tr></thead><tbody>'+
    rows.map(row => '<tr><td><button class="row-button" data-edit="'+encode(row.id)+'">'+encode(row.description)+(row.receipt ? '<span class="receipt-badge" aria-label="Receipt attached">'+icon('receipt')+'</span>' : '')+'</button><span class="mobile-meta">'+dateText(row.date)+' · '+encode(row.transfer ? 'Transfer' : row.splits ? 'Split' : row.category)+'</span></td>'+
    '<td class="desktop-cell muted">'+dateText(row.date)+'</td><td class="desktop-cell">'+encode(accountName(row.account))+'</td><td class="desktop-cell"><span class="chip">'+encode(row.transfer ? 'Transfer' : row.splits ? 'Split' : row.category)+'</span></td>'+
    '<td class="number '+row.type+'"><strong>'+signed(row)+'</strong></td></tr>').join('')+'</tbody></table>';
}
function spendingBreakdown(spending) {
  if (!spending.length) return '<p>No spending in this period.</p>';
  const sum = spending.reduce((total,[,amount]) => total+amount,0);
  let cursor = 0;
  const slices = spending.map(([name,amount],index) => {
    const start = cursor;
    cursor += amount;
    return {
      name,amount,
      share:amount/sum*100,
      color:'var(--chart-'+(categories.indexOf(name)+1)+')',
      start:start/sum*100,
      end:index === spending.length-1 ? 100 : cursor/sum*100
    };
  });
  const stops = slices.map(slice=>slice.color+' '+slice.start+'% '+slice.end+'%').join(',');
  return '<div class="spending-breakdown">'+
    '<div class="spending-donut" style="--spending-ring:conic-gradient('+stops+')"><div class="spending-donut-core">'+
      '<span>Total spending</span><strong class="number">'+money(sum)+'</strong></div></div>'+
    '<ul class="spending-legend">'+slices.map(({name,amount,share,color}) => {
      const percent = share < 0.1 ? '&lt;0.1%' : share.toLocaleString('en-US',{maximumFractionDigits:1})+'%';
      return '<li class="barline" style="--category-color:'+color+'"><a href="#activity/'+encodeURIComponent(name)+'">'+
        '<span class="category-swatch" aria-hidden="true"></span>'+encode(name)+'</a><span class="category-value"><strong class="number">'+
        money(amount)+'</strong><span class="category-share">'+percent+'</span></span>'+
        '<div class="track" aria-hidden="true"><i style="width:'+amount/spending[0][1]*100+'%"></i></div></li>';
    }).join('')+'</ul></div>';
}
function reportPanels(rows) {
  const spending = categories.map(category => [category,spendingIn(rows,category)]).filter(([,amount]) => amount).sort((a,b) => b[1]-a[1]);
  const end = new Date((period || month)+'-01T12:00:00');
  const series = Array.from({length:6},(_,index) => {
    const date = new Date(end.getFullYear(),end.getMonth()-5+index,1);
    const entries = state.transactions.filter(row => row.date.startsWith(isoDate(date).slice(0,7)));
    return {label:date.toLocaleDateString('en-US',{month:'short'}),income:total(entries,'income'),expense:total(entries,'expense')};
  });
  const last = series.at(-1), prior = series.at(-2);
  const movement = (last.income-last.expense)-(prior.income-prior.expense);
  const comparison = '<p class="flow-comparison">'+last.label+' net '+money(last.income-last.expense)+' · '+(movement>=0?'+':'')+money(movement)+' vs '+prior.label+'</p>';
  const max = Math.max(1,...series.flatMap(item => [item.income,item.expense]));
  return '<div class="reports"><section class="panel"><div class="section-head"><h2>Spending by category</h2></div><div class="report-body">'+
    spendingBreakdown(spending)+
    '</div></section><section class="panel"><div class="section-head"><h2>Cash flow</h2></div><div class="report-body"><div class="legend"><span><i></i>Income</span><span><i></i>Spending</span></div><div class="chart">'+
    series.map(item => '<div class="chart-month" role="img" aria-label="'+item.label+', income '+money(item.income)+', spending '+money(item.expense)+'" title="'+item.label+' · '+money(item.income)+' income · '+money(item.expense)+' spending"><div class="chart-bars"><i style="height:'+item.income/max*100+'%"></i><i style="height:'+item.expense/max*100+'%"></i></div>'+item.label+'</div>').join('')+
    '</div>'+comparison+'</div></section></div>';
}
function receiptDetails(receipt) {
  const amounts = [['Subtotal',receipt.subtotal],['Tax',receipt.tax],['Tip',receipt.tip],['Total',receipt.total]]
    .filter(([,amount]) => Number.isFinite(amount))
    .map(([label,amount]) => '<div><dt>'+label+'</dt><dd>'+money(Math.round(amount*100))+'</dd></div>').join('');
  const metadata = [['Receipt reference',receipt.reference],['Payment method',receipt.payment]]
    .filter(([,value]) => value)
    .map(([label,value]) => '<div><dt>'+label+'</dt><dd>'+encode(value)+'</dd></div>').join('');
  const summary = amounts+metadata;
  const items = (receipt.items || []).map(item => '<li><span>'+encode(item.name)+'</span><span>'+money(Math.round(item.amount*100))+'</span></li>').join('');
  return '<details><summary>View receipt photo and scan</summary><div class="receipt-inspect"><img alt="Attached receipt" src="'+encode(receipt.image)+'"><a class="button" download="receipt.jpg" href="'+encode(receipt.image)+'">Download photo</a>'+
    (summary ? '<dl>'+summary+'</dl>' : '')+(items ? '<ul>'+items+'</ul>' : '')+
    (receipt.text?.trim() ? '<details><summary>Read full OCR text</summary><pre>'+encode(receipt.text)+'</pre></details>' : '')+'</div></details>';
}
function workspace() {
  const [year,monthNumber] = calendarMonth.split('-').map(Number);
  const first = new Date(year,monthNumber-1,1);
  const offset = (first.getDay()+6)%7;
  const days = new Date(year,monthNumber,0).getDate();
  const monthRows = state.transactions.filter(row => row.date.startsWith(calendarMonth));
  const dayRows = selectedDay ? monthRows.filter(row => row.date === selectedDay) : monthRows;
  const modes = [['all','All activity','layers'],['missing','Without receipt','scan'],['attached','With receipt','receipt']];
  const matchMode = (row,mode) => mode === 'all' || Boolean(row.receipt) === (mode === 'attached');
  const currentRows = dayRows.filter(row => matchMode(row,workspaceMode));
  const dayLabel = selectedDay ? dateText(selectedDay) : monthText(calendarMonth);
  const balanceTotal = state.accounts.reduce((sum,account) => sum+balance(account),0);
  const due = (state.bills || []).flatMap(bill=>billDates(bill,calendarMonth).map(date=>({bill,date})));
  const dayButtons = Array.from({length:days},(_,index) => {
    const date = calendarMonth+'-'+String(index+1).padStart(2,'0');
    const active = monthRows.some(row => row.date === date);
    const billsDue = due.some(item=>item.date===date);
    return '<button type="button" class="calendar-day'+(active || billsDue ? ' has-activity' : '')+(billsDue ? ' has-bill' : '')+'" data-day="'+date+'" aria-label="'+dateText(date)+(active ? ', has transactions' : '')+(billsDue ? ', bill due' : '')+'" aria-pressed="'+(date === selectedDay)+'"'+(date === isoDate(new Date()) ? ' aria-current="date"' : '')+'>'+(index+1)+'</button>';
  }).join('');
  const groups = [['expense','Spending','wallet'],['income','Income','trend'],['transfer','Transfers','bank']];
  return '<div class="ledger-workspace"><section class="planner-pane"><div class="pane-heading"><h2>Ledger planner</h2></div><div class="workspace-modes">'+
    modes.map(([mode,label,symbol]) => '<button type="button" data-mode="'+mode+'" aria-pressed="'+(workspaceMode === mode)+'">'+icon(symbol)+'<span>'+label+'</span><small>'+dayRows.filter(row => matchMode(row,mode)).length+'</small>'+icon('chevron')+'</button>').join('')+
    '</div><section class="planner-balance"><span class="balance-symbol">'+icon('bank')+'</span><div><span class="muted">Total balance</span><strong class="number">'+money(balanceTotal)+'</strong><small>'+state.accounts.length+' '+(state.accounts.length === 1 ? 'account' : 'accounts')+'</small></div></section>'+
    '<div class="calendar-section'+(calendarOpen ? ' calendar-open' : '')+'"><button class="calendar-toggle" type="button" data-action="toggle-calendar" aria-expanded="'+calendarOpen+'">'+icon('calendar')+' '+dayLabel+' '+icon('chevron')+'</button>'+
    '<div class="calendar-layout"><div class="calendar-heading"><strong>'+monthText(calendarMonth)+'</strong><div><button class="calendar-prev" type="button" data-shift="-1" aria-label="Previous month">'+icon('chevron')+'</button><button type="button" data-shift="1" aria-label="Next month">'+icon('chevron')+'</button></div></div>'+
    '<div class="calendar-grid">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => '<span>'+day+'</span>').join('')+'<span aria-hidden="true"></span>'.repeat(offset)+dayButtons+'</div>'+
    '<button class="month-reset" data-action="reset-day" type="button"'+(!selectedDay ? ' disabled' : '')+'>Show entire month</button></div></div></section>'+
    '<section class="activity-pane"><div class="pane-heading"><div><h2>Transactions</h2><small>'+dayLabel+'</small></div>'+ (state.sample ? '<span class="chip">Sample data</span>' : '')+'</div>'+
    '<div class="workspace-capture">'+action('Scan receipt','scan','scan')+action('Add transaction','add','plus')+'</div>'+
    groups.map(([type,label,symbol]) => {
      const entries = sorted(currentRows.filter(row => type==='transfer' ? Boolean(row.transfer) : !row.transfer && row.type === type));
      if (type==='transfer' && !entries.length) return '';
      return '<details class="activity-group"'+(entries.length ? ' open' : '')+'><summary>'+icon('chevron')+'<span>'+label+'</span><small>'+entries.length+'</small><strong class="number">'+(type==='transfer' ? '' : money(total(entries,type)))+'</strong></summary>'+
        (entries.length ? entries.map(row => '<button class="activity-entry" type="button" data-edit="'+encode(row.id)+'"><span class="entry-icon">'+icon(row.receipt ? 'receipt' : symbol)+'</span><span class="entry-label"><strong>'+encode(row.description)+'</strong><small>'+encode(row.category)+' · '+dateText(row.date)+'</small></span><strong class="number '+type+'">'+signed(row)+'</strong></button>').join('') : '<p class="group-empty">No '+label.toLowerCase()+' transactions in this view.</p>')+'</details>';
    }).join('')+(due.some(item=>!selectedDay || item.date===selectedDay) ? '<div class="feature-due"><h3>Bills due</h3>'+due.filter(item=>!selectedDay || item.date===selectedDay).sort((a,b)=>a.date.localeCompare(b.date)).map(({bill,date})=>itemView(bill.name,dateText(date)+' · '+money(bill.amount))).join('')+'</div>' : '')+'<div class="workspace-links"><a class="button quiet" href="#activity">Open full register</a>'+action('Export CSV','export-workspace','down')+'</div></section></div>';
}
function receiptLibrary() {
  const rows = sorted(state.transactions.filter(row => row.receipt));
  return receiptInboxView()+'<section class="panel"><div class="section-head"><h2>Saved receipts</h2><span class="muted">'+rows.length+'</span></div>'+
    (rows.length ? table(rows) : '<div class="empty"><strong>No receipts yet</strong><p>Scan a receipt or attach one to a transaction.</p>'+action('Scan a receipt','scan','scan')+'</div>')+'</section>';
}
function visibleRows(account) {
  return state.transactions.filter(row => (!period || row.date.startsWith(period)) && (!account || row.account === account.id));
}
function updateRegister(rows) {
  const result = filtered(rows);
  $('#register-rows').innerHTML = table(result);
  $('#entry-count').textContent = result.length + (result.length === 1 ? ' entry' : ' entries');
}
function render() {
  const [name,id] = page();
  const account = name === 'accounts' ? state.accounts.find(item => item.id === id) : null;
  const label = pages.find(item => item[0] === name)[1];
  const rows = visibleRows(account);
  const reportTitles = {budget:'Budgets & goals',bills:'Bills & subscriptions',worth:'Net worth'};
  document.querySelector('.header-actions').hidden = name === 'overview';
  document.querySelector('nav').innerHTML = pages.map(([route,title,symbol]) =>
    '<a href="#'+route+'" aria-label="'+title+'" title="'+title+'"'+(route === name ? ' aria-current="page"' : '')+'>'+icon(symbol)+'<span>'+title+'</span></a>').join('');
  $('#crumb').textContent = label;
  $('#title').textContent = account?.name ?? (name==='reports' && Object.hasOwn(reportTitles,id) ? reportTitles[id] : name === 'activity' ? 'All transactions' : label);
  const accountRows = state.accounts.map(item => '<div class="account-row"><div><a href="#accounts/'+encode(item.id)+'">'+encode(item.name)+'</a><small>'+encode(item.type)+'</small></div><strong class="number">'+money(balance(item))+'</strong></div>').join('');
  const views = {
    overview: () => workspace()+featureLinks(),
    activity: () => toolbar(importButton()+exportButton())+register(rows),
    accounts: () => account ? toolbar(action('Edit account','edit-account')+importButton()+exportButton())+metrics(rows,account)+register(rows,{account:true}) :
      '<div class="toolbar">'+action('Add account','new-account','plus')+'</div><div class="panel">'+(accountRows || '<div class="empty">Add an account to start tracking transactions.</div>')+'</div>',
    reports: () => featureLinks()+(id==='budget' ? budgetView() : id==='bills' ? billsView() : id==='worth' ? worthView() : toolbar(exportButton())+metrics(rows)+reportPanels(rows)),
    receipts: () => receiptLibrary(),
    settings: () => appearanceSettings()+rulesView()+'<section class="panel settings"><h2>Ledger data</h2><p>Transactions and accounts are saved in this browser.</p><div class="controls">'+action('Download backup','backup','down')+action('Restore backup','restore','up')+exportButton()+'</div></section>'+
      (state.sample ? '<section class="panel settings"><h2>Sample data</h2><p>Remove the example entries and accounts to start your own ledger.</p>'+action('Remove sample data','clear')+'</section>' : '')
  };
  $('#content').innerHTML = views[name]();
  bindAppearanceSettings();
  $('#budget-month')?.addEventListener('change',event => {
    if (event.target.value) { period=event.target.value; render(); $('#budget-month')?.focus(); }
  });
  $('#period')?.addEventListener('change',event => { period = event.target.value; render(); $('#period')?.focus(); });
  if ($('#query')) {
    updateRegister(rows);
    $('#query').addEventListener('input',event => { filters.query = event.target.value; updateRegister(rows); });
    document.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('change',() => {
      filters[el.dataset.filter] = el.value;
      updateRegister(rows);
    }));
    $('#toggle-filters').addEventListener('click',event => {
      expandedFilters = !expandedFilters;
      event.currentTarget.setAttribute('aria-expanded',expandedFilters);
      $('#extra-filters').hidden = !expandedFilters;
    });
  }
}
const drawer = $('#drawer');
const editor = $('#editor');
function openEditor(title,fields,submit,onSubmit,{extra='',symbol='list',destructive=false} = {}) {
  editor.innerHTML = '<div class="editor-head"><span class="editor-icon">'+icon(symbol)+'</span><h2 id="drawer-title">'+title+'</h2><button type="button" class="editor-close" aria-label="Close" data-close autofocus>'+icon('close')+'</button></div>'+
    '<div class="editor-body">'+fields+'<p id="editor-notice" role="status"></p></div>'+
    '<div class="form-actions">'+extra+'<div class="editor-action-group"><button type="button" class="editor-cancel" data-close>Cancel</button><button class="'+(destructive ? 'editor-destructive' : 'primary')+'" type="submit">'+submit+'</button></div></div>';
  drawer.setAttribute('aria-labelledby','drawer-title');
  editor.querySelectorAll('[data-close]').forEach(button => button.onclick = () => drawer.close());
  editor.onsubmit = event => {
    event.preventDefault();
    onSubmit(Object.fromEntries(new FormData(editor)));
  };
  if (!drawer.open) drawer.showModal();
  else editor.querySelector('[autofocus]').focus();
}
function field(label,name,value,type='text',attrs='') {
  return '<label class="field">'+label+'<input name="'+name+'" type="'+type+'" value="'+encode(value)+'" '+attrs+'></label>';
}
function select(label,name,choices,selected) {
  return '<label class="field">'+label+'<select name="'+name+'" required>'+choices.map(([value,title]) => option(value,title,selected)).join('')+'</select></label>';
}
function transactionEditor(row,scanFirst=false,draft=null) {
  if (!state.accounts.length) {
    accountEditor(null,true,scanFirst,draft);
    return;
  }
  const [route,accountId] = page();
  const defaultAccount = route === 'accounts' && state.accounts.some(item => item.id === accountId) ? accountId : state.accounts[0].id;
  let receipt = row?.receipt || draft?.receipt || null;
  let scanning = false;
  const fields = '<section id="receipt-editor" class="receipt-editor" aria-label="Receipt photo"></section><section class="editor-section" aria-labelledby="editor-section-title"><h3 id="editor-section-title">Transaction details</h3>'+field('Description','description',row?.description || draft?.description,'text','required maxlength="140"')+
    '<div class="form-grid">'+field('Amount (USD)','amount',row ? usd(row.amount) : draft?.amount ? usd(draft.amount) : '','number','min="0.01" max="999999999" step="0.01" required')+
    field('Date','date',row?.date || draft?.date || isoDate(new Date()),'date','required')+'</div>'+
    '<div class="form-grid">'+select('Type','type',[['expense','Expense'],['income','Income']],row?.type || draft?.type || 'expense')+
    select('Account','account',state.accounts.map(item => [item.id,item.name]),row?.account || defaultAccount)+'</div>'+
    select('Category','category',categories.map(item => [item,item]),row?.category || draft?.category || 'Other')+
    '<label class="field"><span class="editor-label">Notes <span>Optional</span></span><textarea name="notes" rows="2" maxlength="2000">'+encode(row?.notes)+'</textarea></label>'+(row ? transactionTools(row) : '')+'</section>';
  openEditor(row ? 'Edit transaction' : 'Add transaction',fields,row ? 'Save changes' : 'Add transaction',async values => {
    if (scanning) return;
    if (!values.description.trim()) { editor.description.focus(); return; }
    const amount = cents(values.amount);
    if (row?.splits && amount!==row.amount) { notify('Remove the category split before changing the amount.'); return; }
    if (row?.transfer && (amount!==row.amount || values.account!==row.account || values.type!==row.type)) {
      notify('Unlink the transfer before changing its account, type, or amount.');
      return;
    }
    const entry = {...row,...values,id:row?.id || crypto.randomUUID(),description:values.description.trim(),amount,receipt};
    const transactions = row ? state.transactions.map(item => item.id === row.id ? entry : item) : [...state.transactions,entry];
    if (await save({...state,transactions,receiptInbox:(state.receiptInbox || []).filter(item=>item.id!==draft?.id)},row ? 'Transaction updated' : 'Transaction added')) drawer.close();
  },{symbol:scanFirst ? 'scan' : 'list',extra:row ? '<button type="button" id="remove-entry" class="quiet danger">Delete</button>' : ''});
  editor.querySelectorAll('.transaction-tools [data-feature]').forEach(button=>button.onclick=()=>featureAction(button));
  const receiptEditor = $('#receipt-editor');
  const controls = '<div class="receipt-title"><span class="receipt-tile">'+icon('scan')+'</span><div><strong>Receipt photo</strong><small>Scan to fill transaction details.</small></div></div>'+
    '<div class="receipt-actions"><button type="button" data-pick="camera">'+icon('camera')+' Take photo</button><button type="button" data-pick="file">'+icon('image')+' Choose image</button></div>'+
    '<input hidden type="file" accept="image/*" data-photo="camera" capture="environment"><input hidden type="file" accept="image/*" data-photo="file">'+
    '<p class="scan-status" role="status"></p><div class="receipt-preview"></div>';
  receiptEditor.innerHTML = controls;
  const status = receiptEditor.querySelector('.scan-status');
  const preview = receiptEditor.querySelector('.receipt-preview');
  function draftValues() {
    const values = Object.fromEntries(new FormData(editor));
    return {id:draft?.id || crypto.randomUUID(),receipt,description:values.description.trim(),amount:cents(values.amount)||0,date:values.date,type:values.type,category:values.category};
  }
  function showReceipt() {
    preview.innerHTML = receipt ? receiptDetails(receipt)+'<div class="controls">'+(!scanning ? '<button type="button" data-rescan>Rescan photo</button>' : '')+(!row && !draft ? '<button type="button" data-save-receipt>Save for review</button>' : '')+'<button type="button" class="quiet danger" data-remove-photo>Remove receipt</button></div>' : '';
    const retry = preview.querySelector('[data-rescan]');
    retry?.addEventListener('click',() => readReceipt(() => receipt.image));
    const reviewButton = preview.querySelector('[data-save-receipt]');
    if (reviewButton && receiptMatches(draftValues()).length) reviewButton.textContent = 'Review possible matches';
    reviewButton?.addEventListener('click',async () => {
      if (scanning) return;
      const pending = draftValues();
      if (await save({...state,receiptInbox:[...(state.receiptInbox || []),pending]},'Receipt saved for review')) {
        location.hash = '#receipts';
        if (receiptMatches(pending).length) receiptReview(pending);
        else drawer.close();
      }
    });
    preview.querySelector('[data-remove-photo]')?.addEventListener('click',() => {
      receipt = null;
      status.textContent = 'Receipt removed from this draft.';
      showReceipt();
    });
  }
  showReceipt();
  receiptEditor.querySelectorAll('[data-pick]').forEach(button => button.onclick = () => receiptEditor.querySelector('[data-photo="'+button.dataset.pick+'"]').click());
  receiptEditor.querySelectorAll('[data-photo]').forEach(input => input.onchange = () => {
    const file = input.files[0];
    input.value = '';
    if (file) readReceipt(() => Receipt.photo(file),true);
  });
  async function readReceipt(getImage,replacing=false) {
    if (scanning) return;
    scanning = true;
    const submit = editor.querySelector('[type=submit]');
    const picks = [...receiptEditor.querySelectorAll('[data-pick]')];
    [submit,...picks].forEach(button => button.disabled = true);
    status.textContent = replacing ? 'Preparing photo…' : 'Reading receipt…';
    let prepared = false;
    try {
      const image = await getImage();
      prepared = true;
      if (!receiptEditor.isConnected || !drawer.open) return;
      if (replacing) receipt = {image,text:'',items:[]};
      showReceipt();
      status.textContent = 'Reading receipt…';
      const data = await Receipt.scan(image,progress => {
        if (progress.status === 'recognizing text') status.textContent = (progress.pass === 2 ? 'Checking another layout… ' : 'Reading receipt… ')+Math.round(progress.progress*100)+'%';
      },state.transactions);
      if (!receiptEditor.isConnected || !drawer.open || receipt?.image !== image) return;
      const details = data.details;
      details.category = ruleFor(details.merchant)?.category || details.category;
      receipt = {...details,image,confidence:data.confidence};
      const set = (name,value) => editor.elements.namedItem(name).value = value;
      if (details.merchant) set('description',details.merchant);
      if (details.date) set('date',details.date);
      if (details.total) set('amount',Math.abs(details.total).toFixed(2));
      if (details.total || details.type === 'income') set('type',details.type);
      if (details.category !== 'Other' || !row) set('category',details.category);
      const review = {
        description:!details.merchant,
        date:!details.date,
        amount:!details.total || details.totalSource === 'card',
        category:details.category === 'Other'
      };
      const reviewLabels = {description:'merchant',date:'date',amount:'amount',category:'category'};
      const needed = Object.keys(review).filter(name=>review[name]);
      status.id = 'scan-note';
      status.textContent = needed.length ? 'Check the '+needed.map(name=>reviewLabels[name]).join(', ')+'.' : 'Receipt scanned. Review the details before saving.';
      for (const name of Object.keys(review)) {
        const input = editor.elements.namedItem(name);
        input.classList.toggle('review-field',review[name]);
        if (review[name]) input.setAttribute('aria-describedby','scan-note');
        else input.removeAttribute('aria-describedby');
      }
      if (!row && !draft && receiptMatches(draftValues()).length) status.textContent += ' A possible match is available in receipt review.';
    } catch (error) {
      status.textContent = prepared ? 'Could not read this photo. You can enter the details manually or try another image.' : 'Could not open this image. Try a JPEG or PNG.';
    } finally {
      scanning = false;
      [submit,...picks].forEach(button => button.disabled = false);
      if (receiptEditor.isConnected && drawer.open) showReceipt();
    }
  }
  if (scanFirst) receiptEditor.querySelector('[data-photo="camera"]').click();
  if (row) $('#remove-entry').onclick = () => openEditor('Delete transaction','<p>Delete '+encode(row.description)+' from this device?</p>','Delete transaction',async () => {
    if (await save({...state,transactions:state.transactions.filter(item => item.id !== row.id).map(item=>row.transfer && item.transfer===row.transfer ? {...item,transfer:undefined} : item)},'Transaction deleted')) drawer.close();
  },{destructive:true});
}
function accountEditor(account,continueToEntry=false,scanFirst=false,draft=null) {
  const types = ['Checking','Savings','Investment','Property','Credit card','Loan','Cash','Other'];
  const fields = '<section class="editor-section" aria-labelledby="editor-section-title"><h3 id="editor-section-title">Account details</h3>'+field('Account name','name',account?.name,'text','required maxlength="80"')+
    select('Account type','type',types.map(item => [item,item]),account?.type || 'Checking')+
    field('Opening balance (USD)','opening',account ? (account.opening/100).toFixed(2) : '0.00','number','step="0.01" required')+'<small>Enter money owed as a negative balance.</small></section>';
  openEditor(account ? 'Edit account' : 'Add account',fields,account ? 'Save changes' : 'Add account',async values => {
    if (!values.name.trim()) { editor.elements.namedItem('name').focus(); return; }
    const entry = {...values,id:account?.id || crypto.randomUUID(),name:values.name.trim(),opening:Math.round(Number(values.opening)*100)};
    const accounts = account ? state.accounts.map(item => item.id === account.id ? entry : item) : [...state.accounts,entry];
    if (await save({...state,accounts},account ? 'Account updated' : 'Account added')) {
      if (continueToEntry) transactionEditor(null,scanFirst,draft);
      else drawer.close();
    }
  },{symbol:'bank'});
}
function download(name,type,contents) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([contents],{type}));
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
const csvCell = value => '"'+String(value).replaceAll('"','""')+'"';
function csvExport(rows) {
  const lines = [['description','date','amount','type','account','category','notes'],
    ...sorted(rows).map(row => [row.description,row.date,(row.amount/100).toFixed(2),row.type,accountName(row.account),row.category,row.notes])];
  download('amber-ledger.csv','text/csv;charset=utf-8',lines.map(line => line.map(csvCell).join(',')).join('\r\n'));
}
function parseCsv(text) {
  const rows = [];
  let row = [], value = '', quoted = false;
  for (let index=0; index<text.length; index++) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index+1] === '"') { value += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\n')) {
      row.push(value); value = '';
      if (char === '\n') { rows.push(row); row = []; }
    } else if (quoted || char !== '\r') value += char;
  }
  if (quoted) throw new Error('A quoted field is incomplete.');
  if (row.length || value) rows.push([...row,value]);
  return rows.filter(line => line.some(cell => cell.trim()));
}
function currentAccount() {
  const [name,id] = page();
  return name === 'accounts' ? state.accounts.find(item => item.id === id) : undefined;
}
$('#import').addEventListener('change',async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try { await mapImport(file);
  } catch(error) { notify(error.message); }
});
$('#content').addEventListener('click',event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.feature) { featureAction(button); return; }
  if (button.dataset.edit) {
    const row = state.transactions.find(item => item.id === button.dataset.edit);
    if (row) transactionEditor(row);
    return;
  }
  if (button.dataset.mode || button.dataset.day || button.dataset.shift) {
    if (button.dataset.mode) workspaceMode = button.dataset.mode;
    if (button.dataset.day) selectedDay = selectedDay === button.dataset.day ? '' : button.dataset.day;
    if (button.dataset.shift) {
      const [year,current] = calendarMonth.split('-').map(Number);
      calendarMonth = isoDate(new Date(year,current-1+Number(button.dataset.shift),1)).slice(0,7);
      selectedDay = '';
    }
    render();
    const attribute = ['mode','day','shift'].find(name => button.dataset[name]);
    document.querySelector('[data-'+attribute+'="'+button.dataset[attribute]+'"]')?.focus({preventScroll:true});
    return;
  }
  const actions = {
    'toggle-calendar': () => {
      calendarOpen = !calendarOpen;
      render();
      document.querySelector('.calendar-toggle')?.focus({preventScroll:true});
    },
    'reset-day': () => { selectedDay = ''; render(); },
    'export-workspace': () => csvExport(state.transactions.filter(row =>
      row.date.startsWith(selectedDay || calendarMonth) &&
      (workspaceMode === 'all' || Boolean(row.receipt) === (workspaceMode === 'attached')))),
    add: () => transactionEditor(),
    scan: () => transactionEditor(null,true),
    'new-account': () => accountEditor(),
    'edit-account': () => accountEditor(currentAccount()),
    import: () => $('#import').click(),
    export: () => {
      const rows = visibleRows(currentAccount());
      csvExport($('#query') ? filtered(rows) : rows);
    },
    backup: downloadPortableBackup,
    restore: () => $('#restore').click(),
    clear: () => openEditor('Remove sample data','<p>Remove the example transactions and any sample accounts with no personal entries?</p>','Remove sample data',async () => {
      const removedTransfers = new Set(state.transactions.filter(item=>item.id.startsWith('example-') && item.transfer).map(item=>item.transfer));
      const transactions = state.transactions.filter(item => !item.id.startsWith('example-')).map(item=>removedTransfers.has(item.transfer) ? {...item,transfer:undefined} : item);
      const sampleAccounts = seed().accounts;
      const accounts = state.accounts.filter(item => !sampleAccounts.some(sample => sample.id === item.id && sample.name === item.name && sample.type === item.type && sample.opening === item.opening) || transactions.some(row => row.account === item.id));
      if (await save({...state,sample:false,accounts,transactions},'Sample data removed')) drawer.close();
    },{destructive:true})
  };
  actions[button.dataset.action]?.();
});
$('#restore').addEventListener('change',async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file) await restoreLedgerFile(file);
});
$('#add').onclick = () => transactionEditor();
$('#scan').onclick = () => transactionEditor(null,true);
function renderRoute() {
  const [route,category] = page();
  if (route==='activity' && category) {
    const match = categories.find(name=>encodeURIComponent(name)===category);
    if (match) { filters.category=match; filters.type='expense'; expandedFilters=true; }
  }
  render();
}
window.addEventListener('hashchange',() => {
  filters = {query:'',account:'',category:'',type:''};
  expandedFilters = false;
  renderRoute();
  window.scrollTo(0,0);
});
ready.then(renderRoute);
