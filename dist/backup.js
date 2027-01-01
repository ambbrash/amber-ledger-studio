/* Standalone migration support. No remote requests. */
function parseLedgerBackup(text) {
  const parsed = JSON.parse(text);
  const envelope = parsed?.format === 'amber-ledger-studio-backup';
  if (envelope && parsed.version !== 1) throw new Error('Unsupported backup version.');
  const data = envelope ? parsed.state : parsed;
  const fail = message => { throw new Error('Invalid backup: '+message); };
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const string = v => typeof v === 'string';
  const validDate = v => string(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v));
  const validMonth = v => string(v) && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
  const integer = v => Number.isSafeInteger(v);
  if (!object(data) || !Array.isArray(data.accounts) || !Array.isArray(data.transactions)) fail('accounts and transactions are required.');
  const ids = list => {
    const seen = new Set();
    for (const row of list) {
      if (!object(row) || !string(row.id) || !row.id || seen.has(row.id)) fail('missing or duplicate record ID.');
      seen.add(row.id);
    }
    return seen;
  };
  const accounts = ids(data.accounts);
  ids(data.transactions);
  for (const a of data.accounts) if (!string(a.name) || !string(a.type) || !integer(a.opening)) fail('account fields.');
  const receipt = r => {
    if (!object(r) || !string(r.image) || !/^data:image\/(jpeg|png|webp|gif);base64,/i.test(r.image)) fail('receipt image is not embedded.');
    if (r.items != null && (!Array.isArray(r.items) || r.items.some(i=>!object(i)||!string(i.name)||!Number.isFinite(i.amount)))) fail('receipt items.');
  };
  for (const t of data.transactions) {
    if (!accounts.has(t.account) || !string(t.description) || !validDate(t.date) || !['income','expense'].includes(t.type) || !integer(t.amount) || t.amount < 0 || !string(t.category)) fail('transaction fields or account relationship.');
    if (t.receipt != null) receipt(t.receipt);
    if (t.splits != null && (!Array.isArray(t.splits) || t.splits.some(s=>!object(s)||!string(s.category)||!integer(s.amount)))) fail('split categories.');
  }
  const transfers = new Map();
  for (const t of data.transactions.filter(t=>t.transfer)) {
    if (!string(t.transfer)) fail('transfer ID.');
    const group = transfers.get(t.transfer) || []; group.push(t); transfers.set(t.transfer,group);
  }
  for (const group of transfers.values()) if (group.length !== 2 || group[0].amount !== group[1].amount || group[0].type === group[1].type || group[0].account === group[1].account) fail('unpaired transfer.');
  const types = {
    budgets:r=>string(r.category)&&integer(r.amount)&&r.amount>0&&validMonth(r.start),
    goals:r=>string(r.name)&&integer(r.target)&&r.target>0&&integer(r.progress)&&(!r.due||validDate(r.due)),
    bills:r=>string(r.name)&&integer(r.amount)&&validDate(r.next)&&['monthly','yearly'].includes(r.cadence),
    snapshots:r=>validMonth(r.id)&&integer(r.assets)&&integer(r.debts),
    rules:r=>string(r.merchant)&&string(r.category),
    receiptInbox:r=>{receipt(r.receipt);return true;}
  };
  for (const [name,check] of Object.entries(types)) if (data[name]!=null) {
    if (!Array.isArray(data[name])) fail(name+' must be an array.');
    ids(data[name]); if (!data[name].every(check)) fail(name+' fields.');
  }
  const preferences = envelope ? parsed.appearance : null;
  if (preferences && (!object(preferences) || !['blue','forest','lavender','amber'].includes(preferences.theme) || !['geist','inter','manrope','outfit'].includes(preferences.font))) fail('appearance preferences.');
  return {state:data,appearance:preferences};
}
function downloadPortableBackup() {
  download('amber-ledger-backup.json','application/json',JSON.stringify({
    format:'amber-ledger-studio-backup',version:1,exportedAt:new Date().toISOString(),
    state,appearance:{...appearance}
  },null,2));
}
async function restoreLedgerFile(file) {
  try {
    const restored = parseLedgerBackup(await file.text());
    if (!confirm('Replace this browser’s ledger with '+restored.state.accounts.length+' accounts and '+restored.state.transactions.length+' transactions? Download a backup of any current data first.')) return;
    if (await save(restored.state,'Backup restored')) {
      if (restored.appearance) {
        appearance = {...restored.appearance}; applyAppearance();
        try { localStorage.setItem(appearanceKey,JSON.stringify(appearance)); } catch { notify('Ledger restored; appearance could not be saved.'); }
        render();
      }
    }
  } catch (error) { notify(error.message); }
}
if (typeof module !== 'undefined') module.exports={parseLedgerBackup};
