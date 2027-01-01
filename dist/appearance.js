const appearanceThemes = {
  blue: {name:'Frost blue',chrome:'#f4f8fb'},
  forest: {name:'Forest green',chrome:'#f4f9f5'},
  lavender: {name:'Soft lavender',chrome:'#f8f5fb'},
  amber: {name:'Warm amber',chrome:'#faf7f0'}
};
const appearanceFonts = {geist:'Geist',inter:'Inter',manrope:'Manrope',outfit:'Outfit'};
const appearanceKey = 'amber-ledger-appearance';
let appearance = {theme:'blue',font:'geist'};
try {
  const saved = JSON.parse(localStorage.getItem(appearanceKey));
  if (saved && Object.hasOwn(appearanceThemes,saved.theme)) appearance.theme = saved.theme;
  if (saved && Object.hasOwn(appearanceFonts,saved.font)) appearance.font = saved.font;
} catch { /* Use defaults if browser storage is unavailable. */ }

function applyAppearance() {
  document.documentElement.dataset.theme = appearance.theme;
  document.documentElement.dataset.font = appearance.font;
  document.querySelector('meta[name="theme-color"]').content = appearanceThemes[appearance.theme].chrome;
}
applyAppearance();

function appearanceSettings() {
  return '<section class="panel settings appearance-panel"><h2>Appearance</h2><div class="appearance-layout"><div class="appearance-controls">'+
    '<label class="field">Color theme<select id="appearance-theme">'+Object.entries(appearanceThemes).map(([key,theme])=>option(key,theme.name,appearance.theme)).join('')+'</select></label>'+
    '<label class="field">Font<select id="appearance-font">'+Object.entries(appearanceFonts).map(([key,label])=>option(key,label,appearance.font)).join('')+'</select></label>'+
    '</div><div class="appearance-preview"><small>Preview</small><strong>Overview</strong><div>Groceries <span class="number">$42.50</span></div></div></div></section>';
}
function bindAppearanceSettings() {
  for (const key of ['theme','font']) {
    const picker = document.getElementById('appearance-'+key);
    if (!picker) continue;
    picker.addEventListener('change',() => {
      if (!Object.hasOwn(key==='theme' ? appearanceThemes : appearanceFonts,picker.value)) return;
      appearance[key] = picker.value;
      applyAppearance();
      try { localStorage.setItem(appearanceKey,JSON.stringify(appearance)); }
      catch { notify('This browser could not save the appearance preference.'); }
    });
  }
}
