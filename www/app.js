let db, role, me, surveys = [];
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], main = $('main');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
/* ----- Settings kept on this device ----- */
const PREF_DEFAULTS = {lang:'en', theme:'auto', size:'normal', sound:true, autosave:true, sens:'normal', camera:'environment', paper:'A4', survey:'', accent:'blue', motion:true, contrast:false, vibrate:true, wake:true, rows:'25', range:'all', backup:'7', idle:'0', hold:'normal', datefmt:'local', density:'comfy', font:'default', autocam:false, goal:0, pause:'0', show:'both', order:'written'};
const pref = k => { try { const v = JSON.parse(localStorage.getItem('pref:' + k)); return v ?? PREF_DEFAULTS[k] } catch { return PREF_DEFAULTS[k] } };
const PAPER = {A4:['A4', 297], Letter:['8.5in 11in', 279.4], Legal:['8.5in 14in', 355.6], Long:['8.5in 13in', 330.2]};   // CSS page size, height in mm
function applyPrefs() {
  const h = document.documentElement, dark = pref('theme') === 'dark' || (pref('theme') === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  h.dataset.theme = dark ? 'dark' : 'light'; h.dataset.size = pref('size'); h.dataset.accent = pref('accent'); h.dataset.density = pref('density'); h.dataset.font = pref('font'); h.dataset.motion = pref('motion') ? 'on' : 'off'; h.dataset.contrast = pref('contrast') ? 'high' : 'normal';
  const [size, mm] = PAPER[pref('paper')] || PAPER.A4;
  let st = document.getElementById('paperstyle'); if (!st) { st = document.createElement('style'); st.id = 'paperstyle'; document.head.append(st) }
  st.textContent = `@page{size:${size};margin:8mm}@media print{#print svg{width:auto;max-width:100%;height:calc(${mm}mm - 16mm - 2px);display:block;margin:0 auto;break-after:page;page-break-after:always}#print svg:last-child{break-after:auto;page-break-after:auto}}`;
  ScanLib.setSensitivity(pref('sens'));
}
let idleTimer = null;
function startIdle() {          // optional: sign out a shared phone after a few minutes with no touch
  const go = () => { clearTimeout(idleTimer); const m = +pref('idle'); if (m > 0) idleTimer = setTimeout(async () => { try { await db.auth.signOut() } catch {} location.reload() }, m * 60000) };
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(e => addEventListener(e, go, {passive:true})); go(); window.resetIdle = go;
}
const setPref = (k, v) => { try { localStorage.setItem('pref:' + k, JSON.stringify(v)) } catch {} applyPrefs(); window.resetIdle?.() };
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyPrefs);
applyPrefs();
/* ----- Organization settings (saved in the database by the admin) ----- */
let orgCfg = {}, orgReady = true;
const orgName = () => orgCfg.org_name || 'Survey Tally';
async function loadOrg() {
  const r = await db.from('app_settings').select('key,value');
  if (r.error) { orgReady = !/relation|schema cache|does not exist/i.test(r.error.message); orgCfg = cacheGet('org') || {} }
  else { orgReady = true; orgCfg = Object.fromEntries(r.data.map(x => [x.key, x.value])); cacheSet('org', orgCfg) }
  applyBrand();
}
function applyBrand() {
  const b = document.querySelector('.brand div'); if (b) b.innerHTML = `${esc(orgName())}<small>${esc(orgCfg.org_tagline || 'Scan · Tally · Report')}</small>`;
  document.title = orgName();
}
const isNet = e => !navigator.onLine || /failed to fetch|networkerror|network request failed|load failed|timed? ?out|fetch/i.test(e?.message || String(e ?? ''));
const cacheGet = k => { try { return JSON.parse(localStorage.getItem('cache:' + k)) } catch { return null } };
const cacheSet = (k, v) => { try { localStorage.setItem('cache:' + k, JSON.stringify(v)) } catch {} };
const ok = ({data, error}) => { if (error) { alert(error.message); throw error } return data };
const canScan = () => role === 'admin' || role === 'encoder';
const TYPES = ['single','multi','yesno','rating','likert','text'];
const PRESET = {yesno:['Yes','No'], rating:['1','2','3','4','5'], likert:['Strongly disagree','Disagree','Neutral','Agree','Strongly agree']};
const {MARKS, pos} = ScanLib;
const ICON = {Dashboard:'<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>', Results:'<path d="M18 20V10M12 20V4M6 20v-6"/>', Verify:'<circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/>', Scan:'<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>', Surveys:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>', Users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>', Activity:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', Account:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>', 'Log out':'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', Settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>', More:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>', Keyboard:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M7 15h10"/>', Image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>'};
const ico = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n] || ''}</svg>`;
const pad = n => String(n).padStart(2, '0');
const day = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())}` };
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const when = d => {
  const x = new Date(d), f = pref('datefmt'), t = `${pad(x.getHours())}:${pad(x.getMinutes())}`;
  return f === 'dmy' ? `${pad(x.getDate())}/${pad(x.getMonth()+1)}/${x.getFullYear()} ${t}` : f === 'iso' ? `${day(x)} ${t}` : f === 'long' ? `${x.getDate()} ${MON[x.getMonth()]} ${x.getFullYear()}, ${t}` : x.toLocaleString();
};

function toast(msg) {
  $$('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.append(t); setTimeout(() => t.remove(), 2600);
}
// Best effort: if the audit_log table does not exist yet, the app still works.
async function audit(action, detail = '') {
  try { await db.from('audit_log').insert({action, detail, actor_email: me.email}) } catch {}
}
// Save or share a file (browser download, or the share sheet inside the Android app)
function saveFile(name, data, mime, base64) {
  const C = window.Capacitor;
  if (!C?.isNativePlatform()) {
    const a = document.createElement('a');
    a.href = base64 ? `data:${mime};base64,${data}` : URL.createObjectURL(new Blob([data], {type:mime}));
    a.download = name; document.body.append(a); a.click(); a.remove(); return;
  }
  C.Plugins.Filesystem.writeFile({path:name, data, directory:'CACHE', ...(base64 ? {} : {encoding:'utf8'})})
    .then(f => C.Plugins.Share.share({url:f.uri})).catch(e => alert(e.message));
}
// How an answer reads in plain words
function show(q, a) {
  if (a === null || a === undefined) return 'Not scanned yet';
  if (q.type === 'text') return a || 'No answer';
  return a.map(j => q.choices[j]).join(', ') || 'No answer';
}

async function start() {
  const c = window.CONFIG;
  if (!c || c.url.includes('YOUR')) return main.textContent = 'Setup needed: put your Supabase URL and anon key in www/config.js.';
  db = supabase.createClient(c.url, c.key);
  const qs = new URLSearchParams(location.search);
  if (qs.get('s')) return publicForm(qs.get('s'));
  if (qs.get('r')) return publicResults(qs.get('r'));
  let session = null; try { session = (await db.auth.getSession()).data.session } catch {}
  const saved = cacheGet('profile');
  if (!session && !navigator.onLine && saved) session = {user:{id:saved.id, email:saved.email}};   // opened with no signal: carry on with the saved login
  if (!session) return login();
  let prof = await db.from('profiles').select('role').eq('id', session.user.id).maybeSingle();
  if (prof.error && isNet(prof.error) && saved?.id === session.user.id) prof = {data:{role:saved.role}};
  startIdle();
  if (!prof.data) { await db.auth.signOut(); return main.textContent = 'Account has no profile. Run schema.sql and the backfill line in README, then reload. ' + (prof.error?.message || '') }
  role = prof.data.role; me = {id:session.user.id, email:session.user.email}; cacheSet('profile', {id:me.id, email:me.email, role});
  await loadOrg().catch(() => {});
  const pages = {Dashboard:dashboard, Results:results, ...(['admin','encoder','verifier'].includes(role) && {Verify:verify}), ...(canScan() && {Scan:scan}), ...(role === 'admin' && {Surveys:manage, Users:users, Activity:activity}), Account:account, Settings:settings};
  const names = Object.keys(pages), primary = ['Dashboard','Scan','Verify','Results'].filter(n => names.includes(n)), rest = names.filter(n => !primary.includes(n));
  document.body.classList.remove('guest');
  $('nav').innerHTML = [...primary.map(n => ({n})), ...(rest.length ? [{n:'More', more:1}] : []), ...rest.map(n => ({n, sec:1})), {n:'Log out', sec:1, out:1}]
    .map(({n, more, sec}) => `<button data-n="${n}" class="${more ? 'more' : sec ? 'sec' : ''}">${ico(n)}<span>${n}</span></button>`).join('');
  const go = async name => {
    $('nav').classList.remove('open');
    $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.n === name));
    if (name === 'Log out') { await db.auth.signOut(); location.reload() }
    else { main.onclick = main.onchange = main.oninput = null; main.innerHTML = '<section class="muted">Loading…</section>'; try { await pages[name]() } catch (e) { main.innerHTML = isNet(e) ? '<section class="flag"><b>You are offline.</b><br>Scanning still works: sheets are saved on this phone and uploaded when the internet is back. Other pages need a connection.</section>' : `<section class="flag">Something went wrong: ${esc(e.message || e)}</section>` } scrollTo(0, 0) }
  };
  $('nav').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.n === 'More') return $('nav').classList.toggle('open'); go(b.dataset.n) };
  go('Dashboard');
  addEventListener('keydown', e => {                              // desktop shortcuts: g then a letter, "/" to search, "?" for help
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    const map = {d:'Dashboard', s:'Scan', v:'Verify', r:'Results', u:'Surveys', t:'Settings'};
    if (shortcutG && map[e.key]) { shortcutG = false; return $(`nav button[data-n="${map[e.key]}"]`)?.click() }
    shortcutG = e.key === 'g'; if (shortcutG) setTimeout(() => shortcutG = false, 1200);
    if (e.key === '/') { const q = $('#rq') || $('#fsheet') || $('#us'); if (q) { e.preventDefault(); q.focus() } }
    if (e.key === '?') alert('Keyboard shortcuts\n\ng then d: Dashboard\ng then s: Scan\ng then v: Verify\ng then r: Results\ng then u: Surveys\ng then t: Settings\n/: search\n?: this help');
  });
}
let shortcutG = false;
function login() {
  document.body.classList.add('guest');
  main.innerHTML = `<div class="login-wrap"><section class="login"><img src="logo.png" alt="Survey Tally System"><h2>Welcome back</h2><p class="sub">Log in to scan and tally your surveys.</p><input id="em" type="email" placeholder="Email" autocomplete="username"> <input id="pw" type="password" placeholder="Password" autocomplete="current-password"> <button id="in">Log in</button> <button id="up" class="ghost">Create account</button><p><a href="#" id="fp">Forgot password?</a></p></section></div>`;
  const cred = () => ({email:$('#em').value.trim(), password:$('#pw').value});
  $('#in').onclick = async () => { ok(await db.auth.signInWithPassword(cred())); location.reload() };
  $('#pw').onkeydown = e => { if (e.key === 'Enter') $('#in').click() };
  $('#up').onclick = async () => { const {email, password} = cred();
    if (!email || password.length < 6) return alert('Enter an email and a password of at least 6 characters.');
    const d = ok(await db.auth.signUp({email, password}));
    if (d.session) location.reload(); else alert('Check your email to confirm the account, then log in. If you already signed up, just log in.');
  };
  $('#fp').onclick = async e => { e.preventDefault();
    const email = $('#em').value.trim(); if (!email) return alert('Type your email first, then tap Forgot password.');
    ok(await db.auth.resetPasswordForEmail(email)); alert('If that email has an account, a reset link was sent.');
  };
}
async function load() {
  const r = await db.from('surveys').select('*').order('created_at', {ascending:false});
  if (r.error && isNet(r.error)) { surveys = cacheGet('surveys') || []; return }   // no signal: use the copy saved last time
  surveys = ok(r); cacheSet('surveys', surveys);
}
const options = (list, sel) => list.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.title)}${s.archived ? ' (archived)' : ''}</option>`).join('');
async function allResponses(id) {
  let rows = [];
  for (let from = 0;; from += 1000) {
    let q = db.from('responses').select('*').order('created_at').order('id').range(from, from + 999);
    if (id) q = q.eq('survey_id', id);
    const d = ok(await q); rows = rows.concat(d);
    if (d.length < 1000) return rows;
  }
}

/* ---------- Dashboard ---------- */
async function dashboard() {
  await load();
  const all = await allResponses();
  const count = id => all.filter(r => r.survey_id === id).length, top = Math.max(1, ...surveys.map(x => count(x.id)));
  const today = day(new Date()), days = Array.from({length:14}, (_,k) => { const d = new Date(); d.setDate(d.getDate() - 13 + k); return day(d) });
  const perDay = days.map(d => all.filter(r => day(r.created_at) === d).length), peak = Math.max(1, ...perDay);
  const partial = all.filter(r => r.answers.includes(null)).length;
  let crew = '';
  if (role === 'admin') {
    const people = await db.from('profiles').select('id,email'), names = {online:'Online form (shared link)', ...Object.fromEntries((people.data || []).map(p => [p.id, p.email]))};
    const by = {}; all.forEach(r => { const k = r.source === 'online' ? 'online' : r.verified_by || 'unknown'; by[k] = (by[k] || 0) + 1 });
    const list = Object.entries(by).sort((a,b) => b[1] - a[1]);
    crew = `<section><h3>Sheets saved by each person</h3>${list.map(([k,n]) => `<div>${esc(names[k] || 'Unknown user')}: <b>${n}</b></div>`).join('') || 'Nothing yet.'}</section>`;
  }
  const stale = role === 'admin' && all.length && +pref('backup') > 0 && Date.now() - (+localStorage.getItem('lastBackup') || 0) > +pref('backup') * 864e5 && Date.now() > (+localStorage.getItem('snoozeBackup') || 0);
  main.innerHTML = `<h2>Dashboard</h2>${stale ? '<section class="flag"><b>Back up your data</b><p class="muted">No backup was downloaded in the last ' + pref('backup') + ' days. A backup file lets you restore everything if something goes wrong.</p><div class="row"><button data-go="Results">Go to Results to back up</button><button class="ghost" id="snz">Remind me tomorrow</button></div></section>' : ''}<section class="findbox"><label>Find a sheet <input id="fsheet" placeholder="Type a sheet ID, e.g. Purok1-007, then press Enter" autocomplete="off"></label></section><div class="stats">${[['Surveys', surveys.filter(x => !x.archived).length], ['Saved responses', all.length], ['Saved today', all.filter(r => day(r.created_at) === today).length], ['Last 7 days', perDay.slice(7).reduce((a,b) => a + b, 0)], ['Online answers', all.filter(r => r.source === 'online').length], ['Partly scanned', partial], ['Questions', surveys.reduce((n,x) => n + x.questions.length, 0)]].map(([k,v]) => `<section><b>${v}</b>${k}</section>`).join('')}</div>
  <section><h3>Last 14 days</h3><div class="spark">${perDay.map((n,k) => `<div title="${days[k]}: ${n}"><i style="height:${n / peak * 100}%"></i><small>${days[k].slice(8)}</small></div>`).join('')}</div></section>
  <section><h3>Responses per survey</h3>${surveys.map(x => `<div>${esc(x.title)}: ${count(x.id)}${x.target ? ` of ${x.target} (${Math.min(100, Math.round(count(x.id) / x.target * 100))}%)` : ''}<div class="bar" style="width:${x.target ? Math.min(100, count(x.id) / x.target * 100) : count(x.id) / top * 100}%"></div></div>`).join('') || 'No surveys yet.'}</section>${crew}
  <section><h3>Answers by question</h3><select id="ds">${options(surveys)}</select></section><div id="dc"></div>`;
  const colors = ['#1746a2','#e07a1f','#2a9d6f','#c2415b','#7c5cc4','#8a8f98'];
  const draw = () => {
    const sv = surveys.find(x => x.id === $('#ds').value); if (!sv) return;
    $('#dc').innerHTML = tally(sv, all.filter(r => r.survey_id === sv.id)).filter(t => t.q.type !== 'text').map(t => {
      let at = 0;
      const stops = t.lines.map((l,i) => { const from = at; at += t.votes ? l.Votes / t.votes * 100 : 0; return `${colors[i]} ${from}% ${at}%` });
      return `<section><b>${t.n}. ${esc(t.q.text)}</b><div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-top:8px">
      <div role="img" aria-label="Doughnut chart" style="width:140px;height:140px;border-radius:50%;background:${t.votes ? `conic-gradient(${stops})` : '#dde2ea'};-webkit-mask:radial-gradient(circle,#0000 38%,#000 39%);mask:radial-gradient(circle,#0000 38%,#000 39%)"></div>
      <div>${t.lines.map((l,i) => `<div><span style="color:${colors[i]}">&#9632;</span> ${esc(l.Answer)}: ${l.Votes} (${t.votes ? (l.Votes / t.votes * 100).toFixed(1) : 0}%)</div>`).join('')}</div></div></section>`;
    }).join('');
  };
  $('#ds').onchange = draw; draw();
  if ($('#snz')) $('#snz').onclick = () => { try { localStorage.setItem('snoozeBackup', Date.now() + 864e5) } catch {} $('#snz').closest('section').remove(); toast('OK, I will remind you tomorrow') };
  $('#fsheet').onkeydown = e => { const v = e.target.value.trim(); if (e.key === 'Enter' && v) { window.pendingFind = v; $('nav button[data-n="Results"]').click() } };
}

/* ---------- Users, activity, account ---------- */
async function users() {
  const list = ok(await db.from('profiles').select('*')).sort((a,b) => (a.email || '').localeCompare(b.email || ''));
  main.innerHTML = `<section><h2>Users (${list.length})</h2><input id="us" placeholder="Search by email"><p class="muted">Viewer: look only. Verifier: look up scanned papers. Encoder: scan and save sheets. Admin: everything, including editing.</p><div id="ul"></div></section>`;
  const draw = () => {
    const f = $('#us').value.trim().toLowerCase();
    $('#ul').innerHTML = list.filter(u => (u.email || '').toLowerCase().includes(f)).map(u => `<label>${esc(u.email)}${u.id === me.id ? ' <small class="muted">(you)</small>' : ''} <select data-id="${u.id}" ${u.id === me.id ? 'disabled title="You cannot change your own role"' : ''}>${['viewer','verifier','encoder','admin'].map(r => `<option ${r === u.role ? 'selected' : ''}>${r}</option>`).join('')}</select></label>`).join('') || 'No match.';
  };
  draw(); $('#us').oninput = draw;
  $('#ul').onchange = async e => {
    const s = e.target, u = list.find(x => x.id === s.dataset.id); if (!u) return;
    if (s.value === 'admin' && !confirm(`Make ${u.email} an admin? Admins can edit and delete everything.`)) return draw();
    const d = ok(await db.from('profiles').update({role:s.value}).eq('id', u.id).select());
    if (!d.length) { alert('Not allowed.'); return draw() }
    audit('Changed user role', `${u.email}: ${u.role} → ${s.value}`); u.role = s.value; toast('Role updated');
  };
}
async function activity() {
  const r = await db.from('audit_log').select('*').order('created_at', {ascending:false}).limit(150);
  if (r.error) return main.innerHTML = `<section><h2>Activity</h2>The activity log is not set up yet. Run <b>schema-update.sql</b> once in Supabase (SQL Editor), then open this page again.</section>`;
  main.innerHTML = `<section><h2>Activity log</h2><p class="muted">The last ${r.data.length} changes: who edited, deleted or changed what.</p><button id="alog" class="ghost">Export log (CSV)</button>${r.data.map(a => `<div class="log"><b>${esc(a.action)}</b> <small class="muted">${esc(a.actor_email || '')} · ${when(a.created_at)}</small>${a.detail ? `<pre>${esc(a.detail)}</pre>` : ''}</div>`).join('') || 'Nothing yet.'}</section>`;
  $('#alog').onclick = () => { const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    saveFile(`activity-log-${day(new Date())}.csv`, '\ufeff' + [['When','Who','Action','Details'], ...r.data.map(a => [when(a.created_at), a.actor_email, a.action, a.detail])].map(row => row.map(q).join(',')).join('\r\n'), 'text/csv') };
}
function account() {
  main.innerHTML = `<section><h2>My account</h2><p>${esc(me.email)}<br><small class="muted">Role: ${esc(role)}</small></p><h3>Change password</h3><input id="p1" type="password" placeholder="New password"> <input id="p2" type="password" placeholder="Type it again"> <button id="pp">Change password</button></section>`;
  $('#pp').onclick = async () => {
    if ($('#p1').value.length < 6) return alert('Use at least 6 characters.');
    if ($('#p1').value !== $('#p2').value) return alert('The two passwords do not match.');
    ok(await db.auth.updateUser({password:$('#p1').value})); $('#p1').value = $('#p2').value = ''; toast('Password changed');
  };
}

/* ---------- Surveys (create, edit, duplicate, archive, delete, print) ---------- */
const IF_RE = /\s*\{\s*if\s+(\d+)\s*:\s*([^}]*?)\s*\}\s*$/i;
function parseQuestions(text) {
  const out = [];
  for (const [n, line0] of text.split('\n').map((l,i) => [i+1, l]).filter(([,l]) => l.trim())) {
    let line = line0, cond = null;
    const m = line.match(IF_RE);
    if (m) { cond = {n:+m[1], c:m[2]}; line = line.slice(0, m.index) }
    const [type, qt, c] = line.split('|').map(x => x.trim()), choices = PRESET[type] || (c || '').split(';').map(x => x.trim()).filter(Boolean);
    const bad = !TYPES.includes(type) ? `unknown type "${type}"` : !qt ? 'the question is missing' : type === 'text' ? '' : choices.length < 2 ? 'needs at least 2 choices' : choices.length > 6 ? 'has more than 6 choices' : '';
    if (bad) return {error:`Line ${n}: ${bad}.`};
    const q = {type, text:qt, choices:type === 'text' ? [] : choices};
    if (cond) {
      const me = out.length, pi = cond.n - 1, par = out[pi];
      if (!par || pi >= me) return {error:`Line ${n}: {if ${cond.n}: ...} must point to an EARLIER question.`};
      if (Math.floor(pi / 10) !== Math.floor(me / 10)) return {error:`Line ${n}: the question it depends on must be on the same printed page (questions ${Math.floor(me/10)*10+1}-${Math.floor(me/10)*10+10}).`};
      if (par.type === 'text') return {error:`Line ${n}: a question cannot depend on a text answer.`};
      let ci = /^\d+$/.test(cond.c) ? +cond.c - 1 : par.choices.findIndex(x => x.toLowerCase() === cond.c.toLowerCase());
      if (!(ci >= 0 && ci < par.choices.length)) return {error:`Line ${n}: question ${cond.n} has no choice "${cond.c}".`};
      q.showIf = {q:pi, c:ci};
    }
    out.push(q);
  }
  return out.length ? {questions:out} : {error:'Add at least one question.'};
}
const toLines = qs => qs.map(q => [q.type, q.text, PRESET[q.type] || q.type === 'text' ? '' : q.choices.join('; ')].filter((x,i) => i < 2 || x).join(' | ') + (q.showIf && qs[q.showIf.q] ? ` {if ${q.showIf.q + 1}: ${qs[q.showIf.q].choices[q.showIf.c]}}` : '')).join('\n');
// Is question i asked, given the parent answers (arrays of chosen indexes)? Chains: a hidden parent hides its children.
const askedQ = (qs, i, picks) => { const c = qs[i].showIf; return !c || (askedQ(qs, c.q, picks) && (picks[c.q] || []).includes(c.c)) };

async function manage(edit) {
  await load();
  const counts = {};
  await Promise.all(surveys.map(async s => { const r = await db.from('responses').select('id', {count:'exact', head:true}).eq('survey_id', s.id); counts[s.id] = r.count || 0 }));
  const cur = surveys.find(x => x.id === edit);
  main.innerHTML = `<section><h2>${cur ? 'Edit survey' : 'New survey'}</h2><input id="t" placeholder="Title" value="${esc(cur?.title)}"> <input id="l" placeholder="Location" value="${esc(cur?.location)}"><textarea id="d" placeholder="Instructions">${esc(cur?.description)}</textarea>
  <p>One question per line, no limit: type | question | choice; choice<br>Types: single, multi, yesno, rating, likert, text. Up to 6 short choices. Do not use the | sign inside a question.<br>Skip logic: add {if 2: Yes} at the end of a line to ask it only when question 2 was answered Yes (same page of 10).</p>
  <textarea id="q" rows="8" placeholder="single | Preferred community service? | Healthcare; Education; Other&#10;yesno | Do you live here?">${esc(cur ? toLines(cur.questions) : '')}</textarea>
  ${cur ? `<p class="muted">${counts[cur.id]} saved response(s). Fixing a typo in a question or choice is always safe. Adding questions at the END is safe. Changing the order, type or number of choices of existing questions can mix up saved answers.</p><button id="save">Save changes</button> <button id="cancel" class="ghost">Cancel</button>` : '<button id="save">Save survey</button>'}</section>`
  + (cur ? '' : surveys.map(s => `<section><b>${esc(s.title)}</b> ${s.archived ? '(archived)' : ''} <span class="badge online" ${s.online ? '' : 'hidden'}>Online</span><br><small class="muted">${esc(s.location || '')} ${s.location ? '· ' : ''}${s.questions.length} question(s) · ${counts[s.id]} response(s)</small><br><input type="number" value="1" min="1" max="500" aria-label="Number of sheets"> <button data-p="${s.id}">Print sheets</button><details class="num"><summary>Number the sheets (optional)</summary><div class="row"><label>Prefix <input data-pre-id maxlength="10" placeholder="Purok1-"></label><label>Start at <input data-start type="number" min="0" max="99999" placeholder="1"></label></div><small class="muted">Sheets get IDs like Purok1-001, Purok1-002… Leave empty for random IDs.</small></details>  <button data-sh="${s.id}" class="ghost">Share link</button> <button data-e="${s.id}">Edit</button> <button data-c="${s.id}">Duplicate</button> <button data-a="${s.id}">${s.archived ? 'Restore' : 'Archive'}</button> <button data-d="${s.id}" class="danger">Delete</button></section>`).join(''));
  $('#save').onclick = async () => {
    const p = parseQuestions($('#q').value);
    if (!$('#t').value.trim()) return alert('Please type a title.');
    if (p.error) return alert(p.error);
    const row = {title:$('#t').value.trim(), location:$('#l').value.trim(), description:$('#d').value, questions:p.questions};
    if (!cur) { ok(await db.from('surveys').insert(row)); audit('Created survey', row.title); toast('Survey saved'); return manage() }
    const risky = counts[cur.id] && cur.questions.some((oq,i) => { const nq = p.questions[i]; return !nq || nq.type !== oq.type || nq.choices.length !== oq.choices.length });
    if (risky && !confirm(`This survey has ${counts[cur.id]} saved response(s), and you changed the type or number of choices of existing questions (or removed some). Saved answers may then show the wrong choice. Save anyway?`)) return;
    if (p.questions.length !== cur.questions.length && counts[cur.id] && !confirm('The number of questions changed. Sheets you already printed will not match. Continue?')) return;
    const d = ok(await db.from('surveys').update(row).eq('id', cur.id).select());
    if (!d.length) return alert('Not allowed.');
    audit('Edited survey', `${row.title}\n${toLines(cur.questions) === toLines(row.questions) ? 'Title/details changed' : 'Questions changed'}`); toast('Survey updated'); manage();
  };
  if ($('#cancel')) $('#cancel').onclick = () => manage();
  $$('[data-sh]').forEach(b => b.onclick = () => shareSurvey(surveys.find(x => x.id === b.dataset.sh), b.closest('section')));
  $$('[data-e]').forEach(b => b.onclick = () => { manage(b.dataset.e); scrollTo(0,0) });
  $$('[data-c]').forEach(b => b.onclick = async () => {
    const s = surveys.find(x => x.id === b.dataset.c);
    ok(await db.from('surveys').insert({title:s.title + ' (copy)', location:s.location, description:s.description, questions:s.questions}));
    audit('Duplicated survey', s.title); toast('Duplicated'); manage();
  });
  $$('[data-a]').forEach(b => b.onclick = async () => { const s = surveys.find(x => x.id === b.dataset.a); ok(await db.from('surveys').update({archived:!s.archived}).eq('id', s.id)); audit(s.archived ? 'Restored survey' : 'Archived survey', s.title); manage() });
  $$('[data-d]').forEach(b => b.onclick = async () => {
    const s = surveys.find(x => x.id === b.dataset.d);
    if (!confirm(`Delete "${s.title}" and its ${counts[s.id]} saved response(s)? This cannot be undone.`)) return;
    if (counts[s.id] && prompt('Type DELETE to confirm.') !== 'DELETE') return;
    ok(await db.from('surveys').delete().eq('id', s.id)); audit('Deleted survey', `${s.title} (${counts[s.id]} responses)`); manage();
  });
  $$('[data-p]').forEach(b => b.onclick = async () => {
    if (window.Capacitor?.isNativePlatform()) return alert('Print sheets from a computer: open www/index.html in Chrome.');
    const s = surveys.find(x => x.id === b.dataset.p), card = b.parentNode, n = Math.max(1, Math.min(500, +card.querySelector('input').value || 1));
    const pre = card.querySelector('[data-pre-id]').value.trim(), st = card.querySelector('[data-start]').value.trim();
    let ids = null;
    if (pre || st) {
      if (!/^[\w.\-]{0,10}$/.test(pre)) return alert('The prefix can only use letters, numbers, dash, dot and underscore (up to 10 characters).');
      const first = st === '' ? 1 : Math.floor(+st); if (!(first >= 0)) return alert('Start number must be 0 or more.');
      ids = Array.from({length:n}, (_, i) => pre + String(first + i).padStart(3, '0'));
      const used = await db.from('responses').select('sheet_id').in('sheet_id', ids);
      if (!used.error && used.data.length && !confirm(`${used.data.length} of these numbers already have saved answers (for example ${used.data[0].sheet_id}). Print anyway?`)) return;
    }
    $('#print').innerHTML = Array.from({length:n}, (_, i) => sheet(s, ids?.[i])).join('');
    setTimeout(() => print(), 200);
  });
}
function sheet(s, given) {
  const sid = given || crypto.randomUUID().slice(0,8), total = Math.ceil(s.questions.length / 10);
  return Array.from({length:total}, (_,p) => page(s,sid,p,total)).join('');
}
function page(s, sid, p, total) {
  const qr = qrcode(0,'M');
  qr.addData(s.id + '|' + sid + '|' + p); qr.make();
  const text = (x,y,t,z=18) => `<text x="${x}" y="${y}" font-size="${z}" font-family="Arial">${esc(t)}</text>`;
  return `<svg viewBox="0 0 1000 1414">${MARKS.map(([x,y]) => `<rect x="${x-20}" y="${y-20}" width="40" height="40"/>`).join('')}
  <image href="${qr.createDataURL(4,8)}" x="750" y="90" width="170" height="170"/>${text(70,130,s.title,28)}${text(70,170,(s.description || 'Shade circles completely.').slice(0,70))}${text(70,210,`Sheet ID: ${sid}   Page ${p+1} of ${total}`)}
  ${s.questions.slice(p*10, p*10+10).map((q,i) => text(70,305+i*100,`${p*10+i+1}. ${q.text}`.slice(0,90)) + (q.showIf ? text(90,325+i*100,`Answer only if Q${q.showIf.q+1} = ${s.questions[q.showIf.q].choices[q.showIf.c]}`.slice(0,70),13).replace('<text','<text fill="#555" font-style="italic"') : '') + (q.type === 'text' ? `<path d="M90 ${360+i*100}H920" stroke="#000"/>` : q.choices.map((c,j) => { const [x,y] = pos(q,i,j); return `<circle cx="${x}" cy="${y}" r="16" fill="none" stroke="#000" stroke-width="2"/>` + text(x+22,y+5,c,q.choices.length > 4 ? 13 : 17) }).join(''))).join('')}</svg>`;
}
let audio;
function beep(...tones) {
  if (pref('vibrate')) navigator.vibrate?.(150);
  if (!audio || !pref('sound')) return;
  tones.forEach((f,i) => { const o = audio.createOscillator(), t = audio.currentTime + i*.18; o.frequency.value = f; o.connect(audio.destination); o.start(t); o.stop(t + .15) });
}
/* ---------- Editing answers (admin) and typing in a response by hand ---------- */
async function scanImages(sv, r) {
  const paths = new Set([r.image_path, ...Array.from({length:Math.ceil(sv.questions.length / 10)}, (_,k) => `${sv.id}/${r.sheet_id}-p${k+1}.jpg`)].filter(Boolean));
  const res = await Promise.all([...paths].map(x => db.storage.from('scans').createSignedUrl(x, 600)));
  return res.filter(x => x.data).map(x => x.data.signedUrl);
}
function answerForm(sv, answers, uid) {
  return sv.questions.map((q,i) => {
    const a = answers[i], head = `<b>${i+1}. ${esc(q.text)}</b>${a === null ? ' <small class="muted">(this page was not scanned yet)</small>' : ''}`;
    if (q.type === 'text') return `<div class="qrow">${head}<textarea data-e="${i}" rows="2">${esc(Array.isArray(a) ? '' : a)}</textarea></div>`;
    const multi = q.type === 'multi', kind = multi ? 'checkbox' : 'radio', name = `e${uid}_${i}`;
    return `<div class="qrow">${head}<div>${q.choices.map((c,j) => `<label><input type="${kind}" name="${name}" data-e="${i}" value="${j}" ${a?.includes(j) ? 'checked' : ''}>${esc(c)}</label>`).join('')}${multi ? '' : `<label><input type="radio" name="${name}" data-e="${i}" value="" ${Array.isArray(a) && !a.length ? 'checked' : ''}>No answer</label>`}</div></div>`;
  }).join('');
}
function readForm(sv, root, old) {
  return sv.questions.map((q,i) => {
    if (q.type === 'text') return root.querySelector(`textarea[data-e="${i}"]`).value.trim() || (old?.[i] === null ? null : '');
    const on = [...root.querySelectorAll(`[data-e="${i}"]:checked`)];
    if (!on.length && old?.[i] === null) return null;
    return on.map(x => x.value).filter(v => v !== '').map(Number);
  });
}
function diffText(sv, a, b) {
  return sv.questions.map((q,i) => JSON.stringify(a[i] ?? null) === JSON.stringify(b[i] ?? null) ? '' : `Q${i+1}: ${show(q, a[i] ?? null)} → ${show(q, b[i] ?? null)}`).filter(Boolean).join('\n');
}
// r = saved response (edit or view), or null to type in a new one. mode: 'edit' | 'view'
async function openEditor(sv, r, host, after, mode = 'edit') {
  const isNew = !r, uid = Math.random().toString(36).slice(2, 7), old = r?.answers;
  const urls = r ? await scanImages(sv, r) : [];
  host.innerHTML = `<section class="edit"><h3>${isNew ? 'Type in a response' : mode === 'view' ? 'Response ' + esc(r.sheet_id) : 'Edit answers'}</h3>
    <p class="muted">${esc(sv.title)}${r ? ` · saved ${when(r.created_at)}` : ''}</p>
    <label>Sheet ID <input id="esid" value="${esc(r?.sheet_id ?? crypto.randomUUID().slice(0, 8))}" ${isNew ? '' : 'disabled'}></label>
    ${urls.length ? `<details ${mode === 'edit' ? 'open' : ''}><summary>Scanned paper (${urls.length})</summary>${urls.map(u => `<img src="${esc(u)}" alt="Scanned paper">`).join('')}</details>` : ''}
    <div id="ef">${answerForm(sv, old || sv.questions.map(q => q.type === 'text' ? '' : []), uid)}</div>
    <div class="row">${mode === 'edit' ? '<button id="esave">Save</button>' : ''}<button id="ecancel" class="ghost">${mode === 'edit' ? 'Cancel' : 'Close'}</button></div></section>`;
  if (mode === 'view') $$('#ef input,#ef textarea').forEach(e => e.disabled = true);
  host.scrollIntoView({behavior:'smooth', block:'start'});
  $('#ecancel').onclick = () => { host.innerHTML = '' };
  if (mode !== 'edit') return;
  $('#esave').onclick = async () => {
    const answers = readForm(sv, $('#ef'), old), id = $('#esid').value.trim();
    if (!id) return alert('Enter the sheet ID.');
    $('#esave').disabled = true;
    try {
      if (isNew) {
        const dup = ok(await db.from('responses').select('survey_id').eq('sheet_id', id).maybeSingle());
        if (dup && dup.survey_id !== sv.id) return alert('This sheet ID belongs to another survey.');
        if (dup && !confirm('This sheet ID is already saved. Replace its answers?')) return;
        ok(await db.from('responses').upsert({survey_id:sv.id, sheet_id:id, answers}, {onConflict:'sheet_id'}));
        audit('Typed in a response', `${sv.title} / sheet ${id}`); toast('Saved');
      } else {
        const d = diffText(sv, old, answers);
        if (!d) { toast('No changes to save'); return }
        const upd = ok(await db.from('responses').update({answers}).eq('id', r.id).select());
        if (!upd.length) return alert('Not allowed. Only an admin can edit saved answers.');
        audit('Edited response', `${sv.title} / sheet ${r.sheet_id}\n${d}`); toast('Answers updated');
      }
      host.innerHTML = ''; after?.();
    } finally { const b = $('#esave'); if (b) b.disabled = false }
  };
}

/* ---------- Verify ---------- */
async function verify() {
  await load();
  const rows = (await allResponses()).filter(r => r.source !== 'online');
  main.innerHTML = `<section><h2>Verify a paper</h2><input id="vid" placeholder="Sheet ID"> <button id="go">Check</button><label>Or take a photo of its QR code <input id="vf" type="file" accept="image/*" capture="environment"></label></section><div id="out"></div>
  <section><h3>Scanned papers (${rows.length})</h3><input id="vs" placeholder="Filter by sheet ID"><div id="vl"></div></section>`;
  const list = () => {
    const f = $('#vs').value.trim().toLowerCase(), m = rows.filter(r => r.sheet_id.toLowerCase().includes(f));
    $('#vl').innerHTML = m.slice(-100).reverse().map(r => `<button data-s="${esc(r.sheet_id)}">${esc(r.sheet_id)}</button> `).join('') || 'None.';
    if (m.length > 100) $('#vl').insertAdjacentHTML('beforeend', `<p class="muted">Showing the newest 100 of ${m.length}. Type to narrow down.</p>`);
  };
  list(); $('#vs').oninput = list;
  const check = async id => {
    if (!id) return;
    $('#vid').value = id;
    const r = ok(await db.from('responses').select('*').eq('sheet_id', id).maybeSingle());
    if (!r) { beep(220,180); return $('#out').innerHTML = `<section class="flag"><h3 style="color:#b42318">Not yet scanned</h3>No saved answers for sheet ${esc(id)}.</section>` }
    const sv = surveys.find(x => x.id === r.survey_id), imgs = await scanImages(sv, r);
    beep(880,1320);
    $('#out').innerHTML = `<section><h3 style="color:#17734a">${r.answers.includes(null) ? 'Partly scanned' : 'Already scanned'}</h3><p>${esc(sv.title)}<br>Sheet ${esc(id)}, saved ${when(r.created_at)}</p>
    ${sv.questions.map((q,i) => `<p>${i+1}. ${esc(q.text)}<br><b>${esc(show(q, r.answers[i]))}</b></p>`).join('')}
    ${role === 'admin' ? '<button id="ve">Edit answers</button>' : ''}
    ${imgs.map(x => `<img src="${esc(x)}" alt="Scanned paper">`).join('')}</section><div id="ved"></div>`;
    if ($('#ve')) $('#ve').onclick = () => openEditor(sv, r, $('#ved'), () => check(id));
  };
  const sound = () => { audio ||= new AudioContext(); audio.resume() };
  $('#vf').onclick = sound;
  $('#go').onclick = () => { sound(); check($('#vid').value.trim()) };
  $('#vid').onkeydown = e => { if (e.key === 'Enter') $('#go').click() };
  $('#vl').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { sound(); check(b.dataset.s); scrollTo(0,0) } };
  $('#vf').onchange = async () => {
    const f = $('#vf').files[0]; if (!f) return;
    const img = await createImageBitmap(f), k = Math.min(1, 1400 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'), w = c.width = img.width*k | 0, h = c.height = img.height*k | 0, x = c.getContext('2d');
    x.drawImage(img,0,0,w,h);
    const code = jsQR(x.getImageData(0,0,w,h).data, w, h);
    $('#vf').value = '';
    if (code) check(code.data.split('|')[1]); else { beep(220,180); alert('QR code not read. Retake it closer, or type the Sheet ID.') }
  };
}
function tally(s, rows) {
  return s.questions.map((q,i) => {
    const asked = q.showIf ? rows.filter(r => askedQ(s.questions, i, r.answers)) : rows, base = asked.length;
    const a = asked.map(r => r.answers[i]), none = a.filter(x => !x || !x.length).length;
    const lines = q.choices.map((c,j) => { const v = q.type === 'text' ? 0 : a.filter(x => x?.includes(j)).length; return {Answer:c, Votes:v, Percentage: base ? +(v/base*100).toFixed(1) : 0} });
    const votes = lines.reduce((t,l) => t + l.Votes, 0);
    const avg = ['rating','likert'].includes(q.type) && votes ? (lines.reduce((t,l,j) => t + l.Votes*(j+1), 0) / votes).toFixed(2) : '';
    return {n:i+1, q, lines, votes, none, avg, base, conditional:!!q.showIf, multiple:a.filter(x => Array.isArray(x) && x.length > 1).length, texts:q.type === 'text' ? a.filter(Boolean) : []};
  });
}
const STOP = new Set('the a an and or of to in is it i we you he she they for on at with as are was be this that my our not no yes have has had but'.split(' '));
function topWords(list) {
  const n = {}; list.join(' ').toLowerCase().match(/[\p{L}']{3,}/gu)?.forEach(w => { if (!STOP.has(w)) n[w] = (n[w] || 0) + 1 });
  return Object.entries(n).sort((a,b) => b[1] - a[1]).slice(0, 12);
}

/* ---------- Results ---------- */
async function results() {
  await load();
  let rows = [], rstat = '', rsort = 'new', sv, tab = 'sum', pg = 0, cmp = [0, 1], flt = {q:'', j:''};
  main.innerHTML = `<section><h2>Results</h2><select id="s">${options(surveys, pref('survey'))}</select>
  <details class="filters" id="flt"><summary>Dates and filters</summary><div class="row presets"><span class="muted"><small>Quick dates:</small></span><button class="ghost" data-pre="all">All time</button><button class="ghost" data-pre="today">Today</button><button class="ghost" data-pre="7">Last 7 days</button><button class="ghost" data-pre="30">Last 30 days</button><button class="ghost" data-pre="month">This month</button></div>
  <div class="row"><label>From <input type="date" id="f"></label><label>To <input type="date" id="t"></label><label>Source <select id="src"><option value="">All answers</option><option value="paper">Paper (scanned or typed)</option><option value="online">Online (shared link)</option></select></label></div>
  <div class="row"><label>Only people who answered <select id="fq"></select></label><label id="fal" hidden>with this answer <select id="fa"></select></label></div>
  </details><details class="filters" id="exp"><summary>Export and tools</summary><div class="row"><button id="x">Export to Excel</button><button id="csv">Export CSV</button><button id="coded" class="ghost">Export for analysis</button><button id="rep" class="ghost">Print report</button><button id="wtx" class="ghost">Export written answers</button><button id="cps" class="ghost">Copy summary</button>${role === 'admin' ? '<button id="bk">Backup everything (JSON)</button><button id="rs" class="ghost">Restore backup</button><button id="dall" class="danger">Delete all answers…</button><input type="file" id="rsf" accept=".json,application/json" hidden>' : ''}${canScan() ? '<button id="add" class="ghost">+ Type in a response</button>' : ''}</div></section></details>
  <div class="tabs">${[['sum','Summary'],['list','Responses'],['cmp','Compare'],['qual','Quality']].map(([k,v]) => `<button data-t="${k}">${v}</button>`).join('')}</div><div id="ed"></div><div id="r"></div>`;
  if (innerWidth >= 800) $('#flt').open = true;
  const find = window.pendingFind; window.pendingFind = null; if (find) tab = 'list';
  const view = () => rows.filter(r => (!$('#f').value || day(r.created_at) >= $('#f').value) && (!$('#t').value || day(r.created_at) <= $('#t').value) && (!$('#src').value || ($('#src').value === 'online') === (r.source === 'online')) && (flt.q === '' || flt.j === '' || (Array.isArray(r.answers[+flt.q]) && r.answers[+flt.q].includes(+flt.j))));
  const reload = async () => {
    sv = surveys.find(x => x.id === $('#s').value); rows = sv ? await allResponses(sv.id) : [];
    flt = {q:'', j:''}; $('#fal').hidden = true;
    $('#fq').innerHTML = '<option value="">Anyone (no filter)</option>' + (sv ? sv.questions.map((q,i) => q.type === 'text' ? '' : `<option value="${i}">${i + 1}. ${esc(q.text.slice(0, 60))}</option>`).join('') : '');
    draw();
  };
  const draw = () => {
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    if (!sv) return $('#r').innerHTML = '<section>No surveys yet.</section>';
    const list = view(); $('#r').innerHTML = tab === 'sum' ? summary(list) : tab === 'list' ? responsesTab(list) : tab === 'qual' ? qualityTab(sv, list) : compareTab(list);
  };
  const summary = list => {
    const t = tally(sv, list), done = list.filter(r => !r.answers.includes(null)).length;
    const days = Array.from({length:14}, (_,k) => { const d = new Date(); d.setDate(d.getDate() - 13 + k); return day(d) }), per = days.map(d => list.filter(r => day(r.created_at) === d).length), peak = Math.max(1, ...per);
    return `<div class="stats"><section><b>${list.length}</b>Respondents</section><section><b>${done}</b>Complete</section><section><b>${list.length - done}</b>Partly scanned</section>${sv.target ? `<section><b>${Math.min(100, Math.round(rows.length / sv.target * 100))}%</b>of target (${rows.length} of ${sv.target})</section>` : ''}</div>`
    + (list.length ? `<section><h3>Answers per day (last 14 days)</h3><div class="spark">${per.map((n,k) => `<div title="${days[k]}: ${n}"><i style="height:${n / peak * 100}%"></i><small>${days[k].slice(8)}</small></div>`).join('')}</div></section>` : '')
    + moeCard(sv, list)
    + t.map(x => `<section><b>${x.n}. ${esc(x.q.text)}</b>${(pref('order') === 'votes' ? [...x.lines].sort((p, q) => q.Votes - p.Votes) : x.lines).map(l => `<div class="${x.votes && l.Votes === Math.max(...x.lines.map(z => z.Votes)) ? 'topans' : ''}">${esc(l.Answer)}: ${pref('show') === 'count' ? l.Votes : pref('show') === 'pct' ? l.Percentage + '%' : `${l.Votes} (${l.Percentage}%)`}<div class="bar" style="width:${l.Percentage}%"></div></div>`).join('')}<small>${x.conditional ? `Asked of ${x.base} respondent(s) (skip logic). ` : ''}Unanswered: ${x.none}${x.avg ? `, average: ${x.avg}` : ''}${x.q.type === 'multi' ? `, multiple answers: ${x.multiple}` : ''}</small>
      ${x.texts.length ? `<p class="muted">Common words: ${topWords(x.texts).map(([w,n]) => `${esc(w)} (${n})`).join(', ') || '—'}</p><details><summary>${x.texts.length} written answer(s)</summary>${x.texts.map(v => `<p>${esc(v)}</p>`).join('')}</details>` : ''}</section>`).join('');
  };
  const PER = +pref('rows') || 25, responsesTab = list => {
    const f = ($('#rq')?.value || '').trim().toLowerCase(), m = list.filter(r => r.sheet_id.toLowerCase().includes(f) || r.answers.some(a => typeof a === 'string' && a.toLowerCase().includes(f))).filter(r => !rstat || (rstat === 'part') === r.answers.includes(null)); if (rsort === 'new') m.reverse(); else if (rsort === 'id') m.sort((p, q) => p.sheet_id.localeCompare(q.sheet_id, undefined, {numeric:true}));
    const pages = Math.max(1, Math.ceil(m.length / PER)); pg = Math.min(pg, pages - 1);
    return `<section><input id="rq" placeholder="Search by sheet ID or written answer" value="${esc(f)}"> <small class="muted">${m.length} response(s)</small>
    <div class="row"><label>Show <select id="rstat"><option value="">All</option><option value="part" ${rstat === 'part' ? 'selected' : ''}>Partly scanned only</option><option value="full" ${rstat === 'full' ? 'selected' : ''}>Complete only</option></select></label><label>Order <select id="rsort"><option value="new">Newest first</option><option value="old" ${rsort === 'old' ? 'selected' : ''}>Oldest first</option><option value="id" ${rsort === 'id' ? 'selected' : ''}>By sheet ID</option></select></label></div>
    <div class="tbl"><table><tr><th>Sheet</th><th>Saved</th><th>Source</th><th>Status</th><th>First answers</th><th></th></tr>${m.slice(pg*PER, pg*PER+PER).map(r => `<tr><td>${esc(r.sheet_id)}</td><td>${when(r.created_at)}</td><td>${r.source === 'online' ? 'Online' : 'Paper'}</td><td>${r.answers.includes(null) ? 'Partly scanned' : 'Complete'}</td><td class="clip">${sv.questions.slice(0,2).map((q,i) => esc(show(q, r.answers[i]))).join(' · ')}</td>
      <td><button data-o="${r.id}" class="${role === 'admin' ? '' : 'ghost'}">${role === 'admin' ? 'Edit' : 'View'}</button>${role === 'admin' ? ` <button data-del="${r.id}" class="danger">Delete</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6">No responses.</td></tr>'}</table></div>
    <div class="row"><button data-pg="-1" ${pg ? '' : 'disabled'}>Previous</button><span>Page ${pg+1} of ${pages}</span><button data-pg="1" ${pg < pages-1 ? '' : 'disabled'}>Next</button></div></section>`;
  };
  const compareTab = list => {
    const ix = sv.questions.map((q,i) => i).filter(i => sv.questions[i].type !== 'text');
    if (!ix.length) return '<section>This survey has no choice questions to compare.</section>';
    const [a, b] = cmp.map(k => ix.includes(k) ? k : ix[0]), A = sv.questions[a], B = sv.questions[b];
    const grid = A.choices.map(() => B.choices.map(() => 0)), tot = A.choices.map(() => 0);
    list.forEach(r => { const x = r.answers[a], y = r.answers[b]; if (!Array.isArray(x) || !Array.isArray(y)) return; x.forEach(i => { tot[i]++; y.forEach(j => grid[i][j]++) }) });
    const pick = (id, sel) => `<select id="${id}">${ix.map(i => `<option value="${i}" ${i === sel ? 'selected' : ''}>${i+1}. ${esc(sv.questions[i].text.slice(0, 60))}</option>`).join('')}</select>`;
    return `<section><h3>Compare two questions</h3><p class="muted">How did people who chose each answer in the first question answer the second one?</p>${pick('c1', a)}<br>${pick('c2', b)}
    <div class="tbl"><table><tr><th></th>${B.choices.map(c => `<th>${esc(c)}</th>`).join('')}<th>Total</th></tr>${A.choices.map((c,i) => `<tr><th>${esc(c)}</th>${B.choices.map((_,j) => `<td>${grid[i][j]}${tot[i] ? ` <small class="muted">(${(grid[i][j]/tot[i]*100).toFixed(0)}%)</small>` : ''}</td>`).join('')}<td><b>${tot[i]}</b></td></tr>`).join('')}</table></div></section>`;
  };
  $$('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; pg = 0; draw() });
  $('#s').onchange = () => { $('#ed').innerHTML = ''; pg = 0; reload() };
  ['f','t','src'].forEach(id => $('#' + id).onchange = () => { pg = 0; draw() });
  $('#fq').onchange = e => {
    flt = {q:e.target.value, j:''}; const q = sv.questions[+flt.q]; $('#fal').hidden = !q;
    if (q) $('#fa').innerHTML = '<option value="">Choose an answer…</option>' + q.choices.map((c,j) => `<option value="${j}">${esc(c)}</option>`).join('');
    pg = 0; draw();
  };
  $('#fa').onchange = e => { flt.j = e.target.value; pg = 0; draw() };
  $('#rep').onclick = () => { if (!sv) return; const list = view(), q = sv.questions[+flt.q];
    const note = [$('#f').value && `from ${$('#f').value}`, $('#t').value && `to ${$('#t').value}`, $('#src').value && `source: ${$('#src').value}`, q && flt.j !== '' && `only people who answered "${q.choices[+flt.j]}" to question ${+flt.q + 1}`].filter(Boolean).join(' · ');
    printReport(sv, list, tally(sv, list), note) };
  if ($('#rs')) { $('#rs').onclick = () => $('#rsf').click(); $('#rsf').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) restoreBackup(f, async () => { await load(); $('#s').innerHTML = options(surveys); reload() }) } }
  $('#r').oninput = e => { if (e.target.id === 'rstat' || e.target.id === 'rsort') { if (e.target.id === 'rstat') rstat = e.target.value; else rsort = e.target.value; pg = 0; return draw() } if (e.target.id === 'rq') { pg = 0; draw(); const q = $('#rq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length) } };
  $('#r').onchange = e => { if (e.target.id === 'pop') { try { localStorage.setItem('pop:' + sv.id, Math.max(0, Math.floor(+e.target.value || 0))) } catch {} return draw() } if (e.target.id === 'c1') cmp[0] = +e.target.value; if (e.target.id === 'c2') cmp[1] = +e.target.value; if (/^c[12]$/.test(e.target.id)) draw() };
  $('#r').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pg) { pg += +b.dataset.pg; draw(); return scrollTo(0,0) }
    const r = rows.find(x => x.id === (b.dataset.o || b.dataset.del)); if (!r) return;
    if (b.dataset.o) return openEditor(sv, r, $('#ed'), reload, role === 'admin' ? 'edit' : 'view');
    if (!confirm(`Delete the response for sheet ${r.sheet_id}? This cannot be undone.`)) return;
    ok(await db.from('responses').delete().eq('id', r.id));
    audit('Deleted response', `${sv.title} / sheet ${r.sheet_id}\n${sv.questions.map((q,i) => `Q${i+1}: ${show(q, r.answers[i])}`).join('\n')}`);
    toast('Deleted'); reload();
  };
  $('#x').onclick = () => sv && excel(sv, view(), tally(sv, view()));
  $('#csv').onclick = () => sv && csv(sv, view());
  $('#wtx').onclick = () => {
    if (!sv) return; const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"', out = [['Sheet ID', 'Date', 'Question', 'Answer']];
    view().forEach(r => sv.questions.forEach((q, i) => { if (q.type === 'text' && typeof r.answers[i] === 'string' && r.answers[i].trim()) out.push([r.sheet_id, day(r.created_at), `${i + 1}. ${q.text}`, r.answers[i].trim()]) }));
    if (out.length === 1) return toast('There are no written answers in this selection');
    saveFile('written-answers.csv', '\ufeff' + out.map(l => l.map(cell).join(',')).join('\r\n'), 'text/csv'); toast(`${out.length - 1} written answer(s) exported`);
  };
  $('#coded').onclick = () => sv && codedCsv(sv, view());
  $('#cps').onclick = async () => { if (!sv) return; const list = view(); toast(await copyText(summaryText(sv, list, tally(sv, list))) ? 'Summary copied. Paste it into Messenger or Facebook.' : 'Could not copy') };
  if ($('#dall')) $('#dall').onclick = () => sv && deleteAllAnswers(sv, rows, reload);
  const startRange = () => { const r = pref('range'); if (r && r !== 'all') $(`[data-pre="${r}"]`)?.click() };
  $$('[data-pre]').forEach(b => b.onclick = () => {
    const d = new Date(), v = b.dataset.pre, back = n => { const x = new Date(); x.setDate(x.getDate() - n); return day(x) };
    $('#f').value = v === 'all' ? '' : v === 'today' ? day(d) : v === 'month' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01` : back(+v - 1);
    $('#t').value = v === 'all' ? '' : day(d); pg = 0; draw();
  });
  if ($('#bk')) $('#bk').onclick = async () => {
    const rs = await allResponses(); audit('Downloaded backup', `${surveys.length} surveys, ${rs.length} responses`);
    saveFile(`survey-backup-${day(new Date())}.json`, JSON.stringify({exported:new Date().toISOString(), surveys, responses:rs}, null, 1), 'application/json');
    try { localStorage.setItem('lastBackup', Date.now()) } catch {}
  };
  if ($('#add')) $('#add').onclick = () => sv && openEditor(sv, null, $('#ed'), reload);
  reload().then(startRange).then(() => { if (find) { draw(); $('#rq').value = find; draw(); $('#r').scrollIntoView() } });
}
const statusOf = r => r.source === 'online' ? 'Online' : r.answers.includes(null) ? 'Partial' : 'Verified';
const sourceOf = r => r.source === 'online' ? 'Online' : 'Paper';
const cells = (s, r) => s.questions.map((q,i) => q.type === 'text' ? r.answers[i] ?? '' : (r.answers[i] || []).map(j => q.choices[j]).join('; '));
function csv(s, rows) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Respondent ID','Questionnaire ID','Survey','Submitted','Source','Status', ...s.questions.map((x,i) => `Q${i+1}. ${x.text}`)], ...rows.map(r => [r.id, r.sheet_id, s.title, when(r.created_at), sourceOf(r), statusOf(r), ...cells(s, r)])];
  saveFile('survey-results.csv', '﻿' + lines.map(l => l.map(q).join(',')).join('\r\n'), 'text/csv');
}
function excel(s, rows, t) {
  const wb = XLSX.utils.book_new();
  const add = (name, data) => { const ws = XLSX.utils.aoa_to_sheet(data); ws['!cols'] = data[0].map(() => ({wch:24})); XLSX.utils.book_append_sheet(wb, ws, name) };
  add('Responses', [['Respondent ID','Questionnaire ID','Survey','Submitted','Source','Status', ...s.questions.map((q,i) => `Q${i+1}. ${q.text}`)],
    ...rows.map(r => [r.id, r.sheet_id, s.title, when(r.created_at), sourceOf(r), statusOf(r), ...cells(s, r)])]);
  add('Tally Summary', [['No.','Question','Answer','Votes','Percentage'], ...t.flatMap(x => x.lines.map(l => [x.n, x.q.text, l.Answer, l.Votes, l.Percentage]))]);
  add('Codebook', codebookRows(s));
  add('Overall', [['Item','Value'], ['Total respondents', rows.length], ['Total votes', t.reduce((a,x) => a + x.votes, 0)], ['Unanswered', t.reduce((a,x) => a + x.none, 0)]]);
  t.forEach(x => add('Q' + x.n, [[x.q.text,'Votes','Percentage'], ...(x.q.type === 'text' ? x.texts.map(v => [v]) : x.lines.map(l => [l.Answer, l.Votes, l.Percentage])), ['TOTAL VOTES', x.votes], ['Unanswered', x.none], ...(x.conditional ? [['Asked of (skip logic)', x.base]] : [])]));
  const name = 'survey-results.xlsx';
  if (!window.Capacitor?.isNativePlatform()) return XLSX.writeFile(wb, name);
  saveFile(name, XLSX.write(wb, {bookType:'xlsx', type:'base64'}), 'application/octet-stream', true);
}
