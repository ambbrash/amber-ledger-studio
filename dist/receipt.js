/* Receipt text is processed in the browser. All monetary values are USD. */
(() => {
  const categorySignals = {
    Groceries: /grocery|groceries|supermarket|whole foods|trader joe|aldi|kroger|safeway|produce|avocado|banana|organic milk/,
    Dining: /restaurant|café|cafe|coffee|starbucks|dining|pizza|burger|sandwich|espresso|gratuity|dine.in|takeout/,
    Fuel: /gasoline|diesel|unleaded|gallons|fuel|shell oil|chevron|exxon|sunoco|price\/gal/,
    Health: /pharmacy|walgreens|cvs|prescription|dental|clinic|medical|ibuprofen/,
    Bills: /electric utility|utility bill|water bill|wireless bill|internet service|monthly rent/,
    Shopping: /amazon|target|walmart|costco|home depot|best buy|bookshop|apparel|clothing|hardware/,
    Subscriptions: /netflix|spotify|subscription|membership renewal/
  };
  const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  function dateFrom(lines) {
    const ordered = [...lines.filter(line => /\b(?:purchase|transaction|sale) date\b|^date\b/i.test(line)),...lines];
    for (const line of ordered) {
      if (/\b(?:expiration|expires|valid (?:thru|until)|return by)\b/i.test(line)) continue;
      const normalized = line.replace(/(\d)\s*([/.-])\s*(?=\d)/g,'$1$2');
      const ymd = normalized.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
      const mdy = normalized.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2}|\d{2})\b/);
      const named = normalized.match(/\b(Jan\w*|Feb\w*|Mar\w*|Apr\w*|May|Jun\w*|Jul\w*|Aug\w*|Sep\w*|Oct\w*|Nov\w*|Dec\w*)\.?[\s-]+(\d{1,2})[,\s-]+(20\d{2}|\d{2})\b/i);
      if (!ymd && !mdy && !named) continue;
      let [year,month,day] = ymd ? ymd.slice(1) : mdy ? [mdy[3],mdy[1],mdy[2]] : [named[3],String(months.indexOf(named[1].slice(0,3).toLowerCase())+1),named[2]];
      if (year.length === 2) year = '20'+year;
      if (mdy && !ymd && Number(month)>12) [month,day] = [day,month];
      const date = year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
      if (new Date(date+'T00:00:00Z').toJSON()?.slice(0,10) === date) return date;
    }
    return '';
  }

  // Require cents so an order number, quantity, or card suffix cannot become a total.
  const moneyPattern = /(?:^|[^\w.])((?:-\s*\$?|\$\s*-?)?\s*(?:\d{1,3}(?:,\d{3})+|\d+)\s*[.,]\s*\d{2})(?![\w./-])/g;
  const totalLabel = /\b(?:grand\s+total|(?:amount|balance)\s+(?:paid|due)|(?:transaction|sale|purchase|refund)\s+(?:amount|total)|total\s+(?:paid|due|charged)|t[o0]ta[l1i]|am(?:oun|0un)t)\b/i;
  const excludedTotal = /\b(?:sub\s*[- ]?\s*total|tax(?:es)?|vat|gst|savings|discounts?|items?|points|change|tender(?:ed)?|before|suggested|cash back|cashback)\b/i;
  const cardLabel = /\b(?:visa|mastercard|amex|discover|debit|credit|card|eftpos)\b/i;
  function amountFrom(line) {
    const raw = [...line.matchAll(moneyPattern)].at(-1)?.[1];
    if (!raw) return null;
    const amount = Number(raw.replace(/[$\s]/g,'').replace(/,(?=\d{2}$)/,'.').replaceAll(',',''));
    return Number.isFinite(amount) && Math.abs(amount) < 1000000000 ? amount : null;
  }
  function amountOnLine(line) {
    return amountFrom(line.replace(/\b[Oo](?=[.,]\s*\d{2}\b)/g,'0').replace(/([.,]\s*\d)[Oo]\b/g,'$10'));
  }
  function valueAfterLabel(line,next) {
    const standalone = next && /^(?:USD\s*)?[-$\s]*[\d,.Oo\s]+(?:\s*USD)?$/i.test(next);
    return amountOnLine(line) ?? (standalone ? amountOnLine(next) : null);
  }
  function lineScore(line) {
    return /\b(?:paid|charged|grand|refund|transaction)\b/i.test(line) ? 4 : /\b(?:due|total)\b/i.test(line) ? 3 : 2;
  }
  function chooseTotal(totals,payments) {
    const paid = [...new Set(payments)];
    if (!totals.length) return paid.length === 1 ? {amount:paid[0],source:'card'} : {amount:null,source:''};
    const corroborated = totals.filter(({amount}) => paid.includes(amount));
    const preferred = corroborated.length ? corroborated : totals;
    const best = Math.max(...preferred.map(item=>item.score));
    const candidates = [...new Set(preferred.filter(item=>item.score===best).map(item=>item.amount))];
    return candidates.length === 1 ? {amount:candidates[0],source:corroborated.length ? 'confirmed' : 'labeled'} : {amount:null,source:''};
  }
  const bomgaars = /\b[b8][o0](?:m|rn)g[a4][a4]r[s5]\b/i;
  const cityState = /^[\p{L} .'-]+,?\s+(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)(?:\s+\d{5}(?:-\d{4})?)?$/u;
  const storeFooter = /\bthank\s+you\s+for\s+shopping\s+(?:at\s+|with\s+)?([\p{L}][\p{L}0-9 &'’.-]{2,55})(?:!|$)/iu;
  function merchantFrom(lines,text,lineConfidence) {
    if (bomgaars.test(text)) return 'Bomgaars';
    const footer = lines.map(line => line.match(storeFooter)?.[1]?.trim()).find(value=>value && !/^(?:with us|us|here|today|again|at our store|our store|at|with)$/i.test(value));
    if (footer) return footer;
    const candidates = lines.slice(0,9).filter(line => /\p{L}{2}/u.test(line) && !cityState.test(line) &&
      !/^(?:receipt|tax invoice|invoice|inv\b|welcome|thank you|order|date|tel|phone|transaction|cashier|store\s*#|\d{1,6}\s)|www\.|\b(?:visa|mastercard|amex|street|avenue|subtotal|total|amount due|early bird)\b/i.test(line) &&
      !dateFrom([line]) && amountFrom(line) === null);
    return candidates.find(line => (lineConfidence.get(line.replace(/\s+/g,' ')) ?? 100) >= 60)?.slice(0,140) || '';
  }

  // A tilted receipt can shift printed prices one row down in OCR, or put
  // the whole right-hand column after its labels. Require a unique sum.
  function reconcileSummary(lines) {
    const start = lines.findIndex(line=>/\bsub\s*[- ]?\s*total\b/i.test(line));
    if (start < 0) return null;
    const summary = [];
    for (const line of lines.slice(start,start+20)) {
      if (/\b(?:you saved|thank you|return policy)\b/i.test(line)) break;
      summary.push(line);
    }
    if (!summary.some(line=>/\b(?:sales\s+tax|tax|vat|gst)\b/i.test(line)) ||
        !summary.some(line=>totalLabel.test(line) && !excludedTotal.test(line))) return null;
    const values = summary.flatMap(line => {
      if (/\b(?:you saved|discount|cash\s*back)\b/i.test(line)) return [];
      return Array.from(line.matchAll(moneyPattern),match=>amountOnLine(match[1])).filter(value=>value!==null);
    });
    const matches = new Map();
    for (let index=0; index+2<values.length; index++) {
      const [subtotal,tax,total] = values.slice(index,index+3);
      if (subtotal<=0 || tax<0 || tax>subtotal*.3 || Math.round(subtotal*100)+Math.round(tax*100)!==Math.round(total*100)) continue;
      matches.set([subtotal,tax,total].join('/'),{subtotal,tax,total});
    }
    return matches.size===1 ? matches.values().next().value : null;
  }
  function parse(text,transactions = [],lineConfidence = new Map()) {
    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const merchant = merchantFrom(lines,text,lineConfidence);
    let subtotal = null, tax = null, tip = null;
    const totals = [], payments = [], items = [];
    for (const [index,line] of lines.entries()) {
      const labeledAmount = valueAfterLabel(line,lines[index+1]);
      if (/\bsub\s*[- ]?\s*total\b/i.test(line)) subtotal = labeledAmount ?? subtotal;
      else if (totalLabel.test(line) && !excludedTotal.test(line) && labeledAmount !== null) {
        totals.push({amount:labeledAmount,score:lineScore(line)});
      } else if (/\b(?:tax|vat|gst)\b/i.test(line)) tax = labeledAmount ?? tax;
      else if (/\b(?:tip|gratuity)\b/i.test(line) && !/suggested/i.test(line)) tip = labeledAmount ?? tip;
      else if (cardLabel.test(line) && !/\b(?:change|cash back|balance|savings|refund policy|expir(?:y|ation|es)|card ending)\b/i.test(line)) {
        if (labeledAmount !== null) payments.push(labeledAmount);
      } else if (!/\b(?:reg(?:ular)?\s+pr(?:c|ice)|sale\s+pr(?:c|ice)|rounding|total|cash|you saved)\b/i.test(line)) {
        const price = amountFrom(line);
        const name = line.replace(moneyPattern,'').trim().replace(/\s+tx$/i,'');
        if (price !== null && /[a-z]{2}/i.test(name) && !/\b(?:cash|change|tender|discount|savings|balance|approval|auth)\b/i.test(name)) items.push({name,amount:price});
      }
    }
    const summary = reconcileSummary(lines);
    const explicitlyConfirmed = chooseTotal(totals,payments);
    const useSummary = summary && tip === null && (explicitlyConfirmed.source !== 'confirmed' ||
      explicitlyConfirmed.amount === summary.total);
    const selected = useSummary ? {amount:summary.total,source:'reconciled'} : explicitlyConfirmed;
    if (useSummary) ({subtotal,tax} = summary);
    const total = selected.amount;
    const previouslyUsed = merchant && [...transactions].reverse().find(row => row.receipt?.merchant?.toLowerCase() === merchant.toLowerCase() && row.category !== 'Other')?.category;
    const source = text.toLowerCase();
    const categoryOrder = ['Fuel','Health','Subscriptions','Bills','Groceries','Dining','Shopping'];
    const category = previouslyUsed || (bomgaars.test(merchant) ? 'Shopping' : '') || categoryOrder.find(name => categorySignals[name].test(source)) || 'Other';
    const reference = text.match(/^\s*(?:receipt|invoice|inv|order|transaction)\s*(?:number\b|no\.?|#|:)\s*[:#]?\s*([a-z0-9-]+)/im)?.[1] || '';
    const payment = text.match(/\b(?:visa|mastercard|amex|discover|cash|debit card)\b/i)?.[0] || '';
    return {merchant,date:dateFrom(lines),total,totalSource:selected.source,subtotal,tax,tip,reference,payment,items,text,category,type:total < 0 || /\b(?:refund receipt|return receipt|refund total)\b/i.test(text) ? 'income' : 'expense'};
  }
  let worker;
  let progressListener;
  let scanQueue = Promise.resolve();
  function scan(image,onProgress,transactions = []) {
    const run = scanQueue.then(() => recognize(image,onProgress,transactions));
    scanQueue = run.catch(() => {});
    return run;
  }
  async function recognize(image,onProgress,transactions) {
    let pass = 1;
    progressListener = data => onProgress?.({...data,pass});
    try {
      if (!worker) worker = Tesseract.createWorker('eng',1,{
        workerPath: './ocr/worker.min.js',
        corePath: './ocr/tesseract-core-lstm.wasm.js',
        langPath: './ocr',
        workerBlobURL: false,
        logger: data => progressListener?.(data)
      }).catch(error => { worker = undefined; throw error; });
      const engine = await worker;
      async function read(mode) {
        await engine.setParameters({tessedit_pageseg_mode:mode,preserve_interword_spaces:'1'});
        const {data} = await engine.recognize(image,{rotateAuto:true},{text:true,blocks:true});
        const lines = (data.blocks || []).flatMap(block => block.paragraphs.flatMap(paragraph=>paragraph.lines));
        const confidence = new Map(lines.map(line=>[line.text.trim().replace(/\s+/g,' '),line.confidence]));
        const details = parse(data.text,transactions,confidence);
        return {...data,details};
      }
      const first = await read('6');
      if (first.details.merchant && first.details.date && ['labeled','confirmed','reconciled'].includes(first.details.totalSource) && first.confidence >= 78) return first;
      pass = 2;
      const second = await read('11');
      const score = ({details,confidence}) => (['confirmed','reconciled'].includes(details.totalSource) ? 6 : details.totalSource === 'labeled' ? 4 : details.totalSource ? 2 : 0) +
        Number(Boolean(details.merchant))*2 + Number(Boolean(details.date))*2 + Math.min(details.items.length,5)/5 + confidence/100;
      const [best,alternate] = score(second)>score(first) ? [second,first] : [first,second];
      const a = best.details, b = alternate.details;
      const conflictingTotal = a.total !== null && b.total !== null && a.total !== b.total &&
        a.totalSource === b.totalSource && !['confirmed','reconciled'].includes(a.totalSource);
      return {...best,details:{...a,
        total:conflictingTotal ? null : a.total,
        totalSource:conflictingTotal ? '' : a.totalSource,
        merchant:a.merchant || b.merchant,
        date:a.date || b.date,
        category:a.category !== 'Other' ? a.category : b.category
      }};
    } finally { progressListener = undefined; }
  }
  async function photo(file) {
    if (!file.type.startsWith('image/')) throw new Error('Choose a receipt image.');
    if (file.size > 30 * 1024 * 1024) throw new Error('Choose a photo under 30 MB.');
    const img = new Image();
    const url = URL.createObjectURL(file);
    try {
      img.src = url;
      await img.decode();
      const ratio = Math.min(1,3200/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(img.naturalWidth*ratio));
      canvas.height = Math.max(1,Math.round(img.naturalHeight*ratio));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/jpeg',.9);
    } finally { URL.revokeObjectURL(url); }
  }
  globalThis.Receipt = {parse,scan,photo};
})();
