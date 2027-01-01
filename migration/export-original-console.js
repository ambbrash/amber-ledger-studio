// Optional: run ONLY in the original Ledger Site's browser developer console.
// Reads browser-local data and downloads privately; never transmits it.
// Built-in Settings > Download backup is simpler and recommended for ledger data.
(async () => {
  const key = 'amber-ledger-studio-v1';
  const db = await new Promise((resolve,reject) => {
    const req = indexedDB.open(key+'-records',1);
    req.onupgradeneeded = () => { req.transaction.abort(); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch(()=>null);
  let saved = null;
  if (db) {
    try {
      saved = await new Promise((resolve,reject)=>{
        const req=db.transaction('ledger').objectStore('ledger').get('current');
        req.onsuccess=()=>resolve(req.result?.state);
        req.onerror=()=>reject(req.error);
      });
    } finally { db.close(); }
  }
  if (!saved) saved = JSON.parse(localStorage.getItem(key)||'null');
  if (!saved) throw new Error('No saved ledger in this browser. Use the built-in backup option for unsaved sample data.');
  const appearance = JSON.parse(localStorage.getItem('amber-ledger-appearance')||'{"theme":"blue","font":"geist"}');
  const contents = {format:'amber-ledger-studio-backup',version:1,exportedAt:new Date().toISOString(),state:saved,appearance};
  const url=URL.createObjectURL(new Blob([JSON.stringify(contents,null,2)],{type:'application/json'}));
  const a=document.createElement('a'); a.href=url; a.download='amber-ledger-full-backup.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
})();
