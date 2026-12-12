/* Icon set: simple outline icons (24px grid). Replaces the old emoji. Also handles dark mode. */
const ICO = {
  home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  chart:'<path d="M3 3v18h18"/><path d="M8 17v-6"/><path d="M13 17V7"/><path d="M18 17v-9"/>',
  verify:'<path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  scan:'<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M7 12h10"/>',
  survey:'<rect x="5" y="4.5" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="M9 11h6M9 15h4"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.3c2.2.7 3.5 2.6 3.5 5.7"/>',
  history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  logout:'<path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4"/><path d="m16 8 4 4-4 4M20 12H9"/>',
  login:'<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="m10 8-4 4 4 4M6 12h11"/>',
  pencil:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  printer:'<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  camera:'<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  sheet:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6M12 11v8"/>',
  file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  database:'<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/>',
  refresh:'<path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v5h-5"/>',
  key:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
  archive:'<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  flag:'<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  left:'<path d="m15 5-7 7 7 7"/>', right:'<path d="m9 5 7 7-7 7"/>',
  moon:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  share:'<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r=".8"/>',
  inbox:'<path d="m3 13 3-8h12l3 8"/><path d="M3 13v6h18v-6h-5l-1 2H9l-1-2z"/>',
  alert:'<path d="M12 3 2.5 20h19z"/><path d="M12 10v5M12 17.5v.5"/>',
  calendar:'<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  note:'<path d="M5 4h14v12l-5 5H5z"/><path d="M14 21v-5h5M8.5 9h7M8.5 13h4"/>',
  trophy:'<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1.5A3.5 3.5 0 0 0 8 11M16 6h4v1.5a3.5 3.5 0 0 1-4 3.5M12 14v4M8.5 21h7"/>'
};
const ic = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n] || ''}</svg>`;

/* Theme: follows the phone unless the user picks Light or Dark in Account */
const THEME = {
  get() { try { return localStorage.getItem('theme') || 'auto' } catch { return 'auto' } },
  set(v) { try { localStorage.setItem('theme', v) } catch {} THEME.apply() },
  apply() { const t = THEME.get(); if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t }
};
THEME.apply();
const pref = (k, d) => ({ get() { try { return localStorage.getItem(k) || d } catch { return d } }, set(v) { try { localStorage.setItem(k, v) } catch {} this.apply?.() } });
const FONT = Object.assign(pref('fs', 'normal'), { apply() { document.documentElement.style.setProperty('--fs', {small:'14px', normal:'16px', large:'19px'}[this.get()]) } });
const SOUND = pref('sound', 'on');
FONT.apply();

/* Icons for the main menu */
const NAVICON = {Dashboard:'home', Results:'chart', Verify:'verify', Scan:'scan', Surveys:'survey', Users:'users', Activity:'history', Account:'user', 'Log out':'logout'};
function decorateNav() {
  document.querySelectorAll('nav button:not([data-ic])').forEach(b => {
    const n = b.textContent; b.dataset.ic = 1; b.setAttribute('aria-label', n);
    b.innerHTML = ic(NAVICON[n] || 'home', 22) + `<span>${n}</span>`;
  });
}
/* Icons for buttons elsewhere, matched by their wording */
const BTNICON = [[/^Export to Excel/,'sheet'],[/^Export CSV/,'file'],[/^Backup/,'database'],[/^\+ Type in|Type the answers/,'pencil'],[/^Edit/,'pencil'],[/^View$/,'eye'],[/^Delete|^Remove/,'trash'],[/^Duplicate/,'copy'],
  [/^Archive/,'archive'],[/^Restore/,'undo'],[/^Print/,'printer'],[/^Save|^Confirm/,'check'],[/^Cancel|^Close/,'x'],[/^Start continuous/,'camera'],[/^Stop scanning/,'x'],[/^Check$/,'search'],[/^Rescan/,'refresh'],
  [/^Change password/,'key'],[/^New survey/,'plus'],[/^Scan sheets/,'scan'],[/^View results/,'chart'],[/^Preview/,'eye'],[/^Show flagged/,'flag'],[/^Previous/,'left'],[/^Next/,'right'],[/^Log in/,'login'],
  [/^Refresh/,'refresh'],[/^Share/,'share'],[/^Copy/,'copy'],[/^Undo/,'undo'],[/^Flag/,'flag'],[/^Use (light|dark|phone)/,'sun']];
let busyIcons = false;
function decorate() {
  if (busyIcons) return; busyIcons = true;
  requestAnimationFrame(() => {
    decorateNav();
    document.querySelectorAll('main button:not([data-ic]):not(.tabs button),.hero button:not([data-ic]),.toast button:not([data-ic])').forEach(b => {
      const t = b.textContent.trim(), hit = BTNICON.find(([re]) => re.test(t)); b.dataset.ic = 1;
      if (hit && !b.querySelector('svg')) b.insertAdjacentHTML('afterbegin', ic(hit[1], 18));
    });
    busyIcons = false;
  });
}
new MutationObserver(decorate).observe(document.body, {childList:true, subtree:true});
