let db, role, me, surveys = [];
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], main = $('main');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({data, error}) => { if (error) { alert(error.message); throw error } return data };
const canScan = () => role === 'admin' || role === 'encoder';
const TYPES = ['single','multi','yesno','rating','likert','text'];
const PRESET = {yesno:['Yes','No'], rating:['1','2','3','4','5'], likert:['Strongly disagree','Disagree','Neutral','Agree','Strongly agree']};
const MARKS = [[50,50],[950,50],[950,1364],[50,1364]];
const pos = (q,i,j) => [90 + j * 840 / q.choices.length, 345 + i * 100];
const pad = n => String(n).padStart(2, '0');
const day = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())}` };
const when = d => new Date(d).toLocaleString();

function toast(msg, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind;
  t.innerHTML = (kind === 'error' ? icon('alert', 18) : kind === 'good' ? icon('ok', 18) : '') + `<span>${esc(msg)}</span>`;
  document.body.append(t); setTimeout(() => t.remove(), 2400 + String(msg).length * 40);
}
// Plain alert() boxes look old and block the screen: show them as a toast instead.
window.alert = m => toast(String(m), /not |cannot|could not|wrong|enter |keep |at least|duplicate|fail|error|denied|invalid/i.test(m) ? 'error' : '');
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

const NAV = {Dashboard:['home','Home'], Results:['chart','Results'], Verify:['verify','Verify'], Scan:['scan','Scan'], Surveys:['survey','Surveys'], Users:['users','Users'], Activity:['activity','Activity'], Account:['user','Account']};
async function start() {
  const c = window.CONFIG;
  if (!c || c.url.includes('YOUR')) return main.textContent = 'Setup needed: put your Supabase URL and anon key in www/config.js.';
  db = supabase.createClient(c.url, c.key);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
  const {data:{session}} = await db.auth.getSession();
  if (!session) return login();
  const prof = await db.from('profiles').select('role').eq('id', session.user.id).maybeSingle();
  const cachedRole = localStorage.getItem('role_' + session.user.id), found = prof.data?.role || (prof.error && isOfflineError(prof.error) ? cachedRole : null);
  if (!found) { await db.auth.signOut(); return main.textContent = 'Account has no profile. Run schema.sql and the backfill line in README, then reload. ' + (prof.error?.message || '') }
  role = found; me = {id:session.user.id, email:session.user.email}; try { localStorage.setItem('role_' + me.id, role) } catch {}
  const pages = {Dashboard:dashboard, Results:results, ...(['admin','encoder','verifier'].includes(role) && {Verify:verify}), ...(canScan() && {Scan:scan}), ...(role === 'admin' && {Surveys:manage, Users:users, Activity:activity}), Account:account};
  const names = Object.keys(pages), primary = ['Dashboard', 'Results', 'Scan', names.includes('Verify') ? 'Verify' : 'Surveys'].filter(n => pages[n]);
  const more = names.filter(n => !primary.includes(n));
  const btn = n => `<button data-n="${n}" class="${n === 'Scan' ? 'scan-fab' : ''} ${primary.includes(n) ? '' : 'hide-m'}">${icon(NAV[n][0], 22)}<span>${NAV[n][1]}</span></button>`;
  const ORDER = ['Dashboard','Scan','Verify','Results','Surveys','Users','Activity','Account'];
  $('nav').innerHTML = names.sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y)).map(btn).join('')
    + `<button class="more" data-n="__more">${icon('more', 22)}<span>More</span></button><button class="desk" data-theme-btn data-label data-n="__theme"></button><button class="desk" data-n="Log out">${icon('logout', 22)}<span>Log out</span></button>`;
  // phones: order Home, Results, Scan (big button), Verify/Surveys, More
  const order = ['Dashboard', 'Results', 'Scan', primary[3]]; order.forEach((n, i) => { const b = $(`nav [data-n="${n}"]`); if (b) b.style.order = i });
  $('nav .more').style.order = 9;
  $('.who').innerHTML = `<b>${esc(me.email)}</b>${esc(role)}`;
  setTheme(document.documentElement.dataset.theme);
  const out = async () => { await db.auth.signOut(); location.reload() };
  const go = async name => {
    if (typeof stopCamera === 'function') stopCamera();
    $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.n === name));
    document.body.classList.remove('report'); scrollTo(0, 0);
    main.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
    try { await pages[name]() } catch (e) { main.innerHTML = `<section class="flag">Something went wrong: ${esc(e.message || e)}</section>` }
  };
  $('nav').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const n = b.dataset.n;
    if (n === 'Log out') return out();
    if (n === '__theme') return toggleTheme();
    if (n === '__more') return sheetMenu([...more.map(m => ({icon:NAV[m][0], label:NAV[m][1], run:() => go(m)})), {icon:'moon', label:'Dark / light mode', run:toggleTheme}, {icon:'logout', label:'Log out', run:out}]);
    go(n);
  };
  let idle; window.armLock = () => { clearTimeout(idle); const m = +localStorage.getItem('lock') || 0; if (m) idle = setTimeout(async () => { await db.auth.signOut(); location.reload() }, m * 60000) };
  ['click', 'keydown', 'touchstart', 'scroll'].forEach(e => addEventListener(e, window.armLock, {passive:true})); window.armLock();
  syncQueue(true); go(!navigator.onLine && pages.Scan ? 'Scan' : 'Dashboard');
}
function login() {
  document.body.classList.add('anon');
  main.innerHTML = `<section class="login"><img src="logo.svg" alt="Survey Tally"><h2>Survey Tally</h2><p class="muted">Sign in to scan, verify and tally survey sheets.</p><input id="em" type="email" placeholder="Email" autocomplete="username"> <input id="pw" type="password" placeholder="Password" autocomplete="current-password"> <button id="in">Log in</button> <button id="up" class="ghost">Create account</button><p><a href="#" id="fp">Forgot password?</a></p><button data-theme-btn class="ghost sm" style="width:auto" aria-label="Dark or light mode"></button></section>`;
  setTheme(document.documentElement.dataset.theme);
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
let offlineNoted = false;
async function load() {
  const r = await db.from('surveys').select('*').order('created_at', {ascending:false});
  if (!r.error) { surveys = r.data; try { localStorage.setItem('surveys_cache', JSON.stringify(surveys)) } catch {} return }
  const cached = localStorage.getItem('surveys_cache');
  if (cached && isOfflineError(r.error)) { surveys = JSON.parse(cached); if (!offlineNoted) { offlineNoted = true; toast('No internet: using the surveys saved on this phone.') } return }
  alert(r.error.message); throw r.error;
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
  const all = await allResponses(), waiting = await Queue.count();
  const count = id => all.filter(r => r.survey_id === id).length, top = Math.max(1, ...surveys.map(x => count(x.id)));
  const today = day(new Date()), days = Array.from({length:14}, (_,k) => { const d = new Date(); d.setDate(d.getDate() - 13 + k); return day(d) });
  const perDay = days.map(d => all.filter(r => day(r.created_at) === d).length), peak = Math.max(1, ...perDay);
  const partial = all.filter(r => r.answers.includes(null)).length, week = perDay.slice(7).reduce((a,b) => a + b, 0), before = perDay.slice(0, 7).reduce((a,b) => a + b, 0);
  let crew = '';
  if (role === 'admin') {
    const people = await db.from('profiles').select('id,email'), names = Object.fromEntries((people.data || []).map(p => [p.id, p.email]));
    const by = {}; all.forEach(r => { const k = r.verified_by || 'unknown'; by[k] = (by[k] || 0) + 1 });
    const list = Object.entries(by).sort((a,b) => b[1] - a[1]), mx = Math.max(1, ...list.map(x => x[1]));
    crew = `<section><h3>Sheets saved by each person</h3>${list.map(([k,n]) => `<div class="row" style="justify-content:space-between"><span>${esc(names[k] || 'Unknown user')}</span><b>${n}</b></div><div class="track"><div class="bar" style="width:${n / mx * 100}%"></div></div>`).join('') || '<div class="empty">Nothing yet.</div>'}</section>`;
  }
  const hr = new Date().getHours(), hi = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const acts = [canScan() && ['Scan', 'Scan sheets', 'scan'], role === 'admin' && ['Surveys', 'New survey', 'plus'], ['Results', 'View results', 'chart']].filter(Boolean);
  const kpi = [['Surveys', surveys.filter(x => !x.archived).length, 'survey'], ['Saved responses', all.length, 'ok'], ['Saved today', all.filter(r => day(r.created_at) === today).length, 'zap'], ['Last 7 days', week + (before ? ` <small class="${week >= before ? 'good' : 'dup'}">${week >= before ? '▲' : '▼'} ${Math.abs(Math.round((week - before) / before * 100))}%</small>` : ''), 'chart'], ['Partly scanned', partial, 'warn']];
  const recent = all.slice(-6).reverse();
  main.innerHTML = `${waiting ? `<div class="banner"><span>${icon('offline')} ${waiting} sheet(s) are saved on this phone and not uploaded yet.</span><button id="syncnow" class="sm">${icon('sync', 16)} Upload now</button></div>` : ''}
  <section class="hero"><h2>${hi}!</h2><p>${esc(me.email)} · ${esc(role)}</p>${acts.map(([n,t,i], k) => `<button class="${k ? 'glass' : ''}" data-go="${n}">${icon(i, 18)} ${t}</button>`).join('')}<button class="glass" id="rpt">${icon('copy', 18)} Copy today's report</button></section>
  <div class="stats">${kpi.map(([k,v,i]) => `<section class="kpi">${icon(i, 18)}<b>${v}</b>${k}</section>`).join('')}</div>
  <div class="grid2"><section><h3>Last 14 days</h3><div class="spark">${perDay.map((n,k) => `<div title="${days[k]}: ${n}"><small>${n || ''}</small><i style="height:${n / peak * 100}%"></i><small>${days[k].slice(8)}</small></div>`).join('')}</div></section>
  <section><h3>Latest sheets</h3>${recent.map(r => { const sv = surveys.find(x => x.id === r.survey_id); return `<div class="log row" style="justify-content:space-between"><span><b>${esc(r.sheet_id)}</b><br><small class="muted">${esc(sv?.title || '')}</small></span><span class="chip ${r.answers.includes(null) ? 'warn' : 'ok'}">${r.answers.includes(null) ? 'Partial' : 'Complete'}</span></div>` }).join('') || `<div class="empty">${icon('scan')}No sheets yet.<br>Scan your first one.</div>`}</section></div>
  <section><h3>Responses per survey</h3>${surveys.map(x => `<div class="row" style="justify-content:space-between"><span>${esc(x.title)}${x.archived ? ' <small class="muted">(archived)</small>' : ''}</span><b>${count(x.id)}</b></div><div class="track"><div class="bar" style="width:${count(x.id) / top * 100}%"></div></div>`).join('') || '<div class="empty">No surveys yet.</div>'}</section>${crew}
  <section><div class="row" style="justify-content:space-between"><h3 style="margin:0">Answers by question</h3><select id="ds">${options(surveys)}</select></div></section><div id="dc"></div>
  <div class="grid2"><section><h3>${icon('search')} Find a sheet</h3><div class="row"><input id="fs" placeholder="Sheet ID" style="flex:1"><button id="fsb">Find</button></div><div id="fsr"></div></section>
  <section><h3>${icon('bulb')} How many sheets do I need?</h3><div class="row"><label>People in the community <input id="sp" type="number" min="1" placeholder="e.g. 5000" style="width:130px"></label></div><div class="row"><label>Confidence <select id="sc"><option value="1.645">90%</option><option value="1.96" selected>95%</option><option value="2.576">99%</option></select></label><label>Margin of error <select id="sm"><option value="3">±3%</option><option value="5" selected>±5%</option><option value="7">±7%</option><option value="10">±10%</option></select></label></div><div id="sr" class="muted"></div></section></div>`;
  $('#rpt').onclick = async () => {
    const td = all.filter(r => day(r.created_at) === today), lines = surveys.filter(x => count(x.id)).map(x => `- ${x.title}: ${td.filter(r => r.survey_id === x.id).length} today, ${count(x.id)} in total`);
    const text = `Survey Tally report, ${today}\nSheets saved today: ${td.length}\nSheets saved in total: ${all.length}\n${lines.join('\n')}`;
    if (navigator.share) return navigator.share({title:'Survey Tally report', text}).catch(() => {});
    try { await navigator.clipboard.writeText(text) } catch { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove() }
    toast('Report copied. Paste it in a message.', 'good');
  };
  const calc = () => {
    const z = +$('#sc').value, e = +$('#sm').value / 100, N = +$('#sp').value, n0 = z * z * .25 / (e * e), need = Math.ceil(N > 0 ? n0 / (1 + (n0 - 1) / N) : n0);
    const have = Math.max(0, ...surveys.map(x => count(x.id)));
    $('#sr').innerHTML = `<b style="font-size:22px;color:var(--ink)">${need}</b> completed sheets${N > 0 ? '' : ' (very large community)'}.<div class="goal"><i style="width:${Math.min(100, have / need * 100)}%"></i></div>Your best survey has ${have} (${Math.min(100, Math.round(have / need * 100))}%).`;
  };
  ['sp', 'sc', 'sm'].forEach(id => $('#' + id).oninput = calc); calc();
  $('#fsb').onclick = async () => {
    const v = $('#fs').value.trim(); if (!v) return;
    const r = await db.from('responses').select('*').eq('sheet_id', v).maybeSingle(), sv = r.data && surveys.find(x => x.id === r.data.survey_id);
    $('#fsr').innerHTML = r.data && sv ? `<p><b>${esc(sv.title)}</b><br><small class="muted">Saved ${when(r.data.created_at)} · ${r.data.answers.includes(null) ? 'partly scanned' : 'complete'}</small></p><div id="fsh"></div>` : '<p class="muted">No sheet with that ID.</p>';
    if (r.data && sv) openEditor(sv, r.data, $('#fsh'), () => dashboard(), role === 'admin' ? 'edit' : 'view');
  };
  $('#fs').onkeydown = e => { if (e.key === 'Enter') $('#fsb').click() };
  $$('[data-go]').forEach(b => b.onclick = () => $(`nav [data-n="${b.dataset.go}"]`).click());
  if ($('#syncnow')) $('#syncnow').onclick = async () => { await syncQueue(); dashboard() };
  const colors = ['var(--c1)','var(--c2)','var(--c3)','var(--c4)','var(--c5)','var(--c6)'];
  const draw = () => {
    const sv = surveys.find(x => x.id === $('#ds').value); if (!sv) return;
    $('#dc').innerHTML = tally(sv, all.filter(r => r.survey_id === sv.id)).filter(t => t.q.type !== 'text').map(t => {
      let at = 0;
      const stops = t.lines.map((l,i) => { const from = at; at += t.votes ? l.Votes / t.votes * 100 : 0; return `${colors[i]} ${from}% ${at}%` });
      return `<section><b>${t.n}. ${esc(t.q.text)}</b><div style="display:flex;flex-wrap:wrap;gap:20px;align-items:center;margin-top:10px">
      <div class="donut" role="img" aria-label="Doughnut chart" style="background:${t.votes ? `conic-gradient(${stops})` : 'var(--line)'}"></div>
      <div class="legend">${t.lines.map((l,i) => `<div><i style="background:${colors[i]}"></i>${esc(l.Answer)}: <b>${l.Votes}</b> <small class="muted">(${t.votes ? (l.Votes / t.votes * 100).toFixed(1) : 0}%)</small></div>`).join('')}</div></div></section>`;
    }).join('');
  };
  $('#ds').onchange = draw; draw();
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
  main.innerHTML = `<section><h2>Activity log</h2><p class="muted">The last ${r.data.length} changes: who edited, deleted or changed what.</p>${r.data.map(a => `<div class="log"><b>${esc(a.action)}</b> <small class="muted">${esc(a.actor_email || '')} · ${when(a.created_at)}</small>${a.detail ? `<pre>${esc(a.detail)}</pre>` : ''}</div>`).join('') || 'Nothing yet.'}</section>`;
}
const seg = (key, opts, def) => `<span class="seg" data-key="${key}">${opts.map(([l, v]) => `<button data-v="${v}" class="${(localStorage.getItem(key) ?? def) === v ? 'on' : ''}">${l}</button>`).join('')}</span>`;
function account() {
  main.innerHTML = `<div class="page-head"><div><h2>My account</h2><p>${esc(me.email)} <span class="chip">${esc(role)}</span></p></div></div>
  <section><h3>Appearance and sounds</h3>
    <div class="switch"><span>Dark mode</span><button class="ghost sm" data-theme-btn></button></div>
    <div class="switch"><span>Text size</span><span class="seg" id="fsz">${[[13, 'A-'], [15, 'A'], [17, 'A+'], [19, 'A++']].map(([n, t]) => `<button data-n="${n}" class="${(+localStorage.getItem('fs') || 15) === n ? 'on' : ''}">${t}</button>`).join('')}</span></div>
    <div class="switch"><span>High contrast</span>${seg('contrast', [['Off', '0'], ['On', '1']], '0')}</div>
    <div class="switch"><span>Beep when scanning</span><span class="seg" data-key="mute">${['On', 'Off'].map((t, i) => `<button data-v="${i ? '1' : '0'}" class="${(localStorage.getItem('mute') === '1') === !!i ? 'on' : ''}">${t}</button>`).join('')}</span></div>
    <div class="switch"><span>Vibrate when scanning</span><span class="seg" data-key="novib">${['On', 'Off'].map((t, i) => `<button data-v="${i ? '1' : '0'}" class="${(localStorage.getItem('novib') === '1') === !!i ? 'on' : ''}">${t}</button>`).join('')}</span></div></section>
  <section><h3>Scanner, language and security</h3>
    <div class="switch"><span>Language</span>${seg('lang', [['English', 'en'], ['Filipino', 'fil']], 'en')}</div>
    <div class="switch"><span>Mark sensitivity</span>${seg('sens', [['Strict', 'strict'], ['Normal', 'normal'], ['Sensitive', 'sensitive']], 'normal')}</div>
    <p class="muted"><small>Choose Sensitive if people use light pencil. It may react more to smudges. Check flagged answers either way.</small></p>
    <div class="switch"><span>Auto-save clean sheets</span>${seg('noauto', [['On', '0'], ['Off', '1']], '0')}</div>
    <div class="switch"><span>Lock after being idle</span>${seg('lock', [['Off', '0'], ['5 min', '5'], ['15 min', '15'], ['30 min', '30']], '0')}</div>
    ${installEv ? `<button id="inst">${icon('download', 16)} Install on this device</button>` : ''}</section>
  <section><h3>Change password</h3><input id="p1" type="password" placeholder="New password" autocomplete="new-password"> <input id="p2" type="password" placeholder="Type it again" autocomplete="new-password"><br><button id="pp">Change password</button></section>
  <section><h3>This device</h3><p class="muted" id="qs">Checking…</p></section>
  <section class="help"><h3>${icon('bulb')} Tips for accurate scanning</h3>
    <details><summary>Taking a good photo</summary><ul><li>Lay the page flat on a table, in daylight or a bright room.</li><li>All four black squares must be inside the picture. Fill the screen with the page.</li><li>Avoid shadows from your hand or phone. Use the flashlight button in live mode if it is dim.</li><li>Hold still for about a second. The frame turns green when the sheet is locked.</li></ul></details>
    <details><summary>Shading the circles</summary><ul><li>Shade the whole circle with a dark pen or soft pencil (2B).</li><li>Light ticks and faint pencil are flagged so you can check them.</li><li>If a mistake is made, use a fresh sheet or fix the answer on the Verify screen.</li></ul></details>
    <details><summary>No internet?</summary><ul><li>Keep scanning. Sheets are saved on the phone and upload by themselves when you are online again.</li><li>Dashboard and Scan show how many are waiting.</li></ul></details>
    <details><summary>What do the colors mean?</summary><ul><li><b>Clear</b>: the mark is dark and no other circle is marked.</li><li><b>Check</b> or <b>Light mark</b>: probably right, please look.</li><li><b>More than one mark</b> or <b>Unclear</b>: needs your decision.</li></ul></details></section>`;
  setTheme(document.documentElement.dataset.theme);
  $('#fsz').onclick = e => { const b = e.target.closest('button'); if (!b) return; setSize(+b.dataset.n); $$('#fsz button').forEach(x => x.classList.toggle('on', x === b)) };
  $$('.seg[data-key]').forEach(g => g.onclick = e => { const b = e.target.closest('button'); if (!b) return; localStorage.setItem(g.dataset.key, b.dataset.v); [...g.children].forEach(x => x.classList.toggle('on', x === b)); const k = g.dataset.key, v = b.dataset.v;
    if (k === 'mute' && v === '0') beep(880);
    if (k === 'sens') Scanner.setSensitivity(v);
    if (k === 'lock') window.armLock?.();
    if (k === 'contrast') { if (v === '1') document.documentElement.dataset.contrast = 'high'; else delete document.documentElement.dataset.contrast }
    if (k === 'lang') { setLang(v); account() } });
  if ($('#inst')) $('#inst').onclick = () => { installEv.prompt(); installEv = null; $('#inst').remove() };
  Queue.count().then(n => $('#qs').textContent = n ? `${n} scanned sheet(s) are waiting to upload.` : 'Nothing is waiting to upload.');
  $('#pp').onclick = async () => {
    if ($('#p1').value.length < 6) return alert('Use at least 6 characters.');
    if ($('#p1').value !== $('#p2').value) return alert('The two passwords do not match.');
    ok(await db.auth.updateUser({password:$('#p1').value})); $('#p1').value = $('#p2').value = ''; toast('Password changed', 'good');
  };
}

/* ---------- Surveys (create, edit, duplicate, archive, delete, print) ---------- */
function parseQuestions(text) {
  const out = [];
  for (const [n, line] of text.split('\n').map((l,i) => [i+1, l]).filter(([,l]) => l.trim())) {
    const [type, qt, c] = line.split('|').map(x => x.trim()), choices = PRESET[type] || (c || '').split(';').map(x => x.trim()).filter(Boolean);
    const bad = !TYPES.includes(type) ? `unknown type "${type}"` : !qt ? 'the question is missing' : type === 'text' ? '' : choices.length < 2 ? 'needs at least 2 choices' : choices.length > 6 ? 'has more than 6 choices' : '';
    if (bad) return {error:`Line ${n}: ${bad}.`};
    out.push({type, text:qt, choices:type === 'text' ? [] : choices});
  }
  return out.length ? {questions:out} : {error:'Add at least one question.'};
}
const toLines = qs => qs.map(q => [q.type, q.text, PRESET[q.type] || q.type === 'text' ? '' : q.choices.join('; ')].filter((x,i) => i < 2 || x).join(' | ')).join('\n');

async function manage(edit) {
  await load();
  const counts = {};
  await Promise.all(surveys.map(async s => { const r = await db.from('responses').select('id', {count:'exact', head:true}).eq('survey_id', s.id); counts[s.id] = r.count || 0 }));
  const cur = surveys.find(x => x.id === edit);
  main.innerHTML = `<section><h2>${cur ? 'Edit survey' : 'New survey'}</h2><input id="t" placeholder="Title" value="${esc(cur?.title)}"> <input id="l" placeholder="Location" value="${esc(cur?.location)}"><textarea id="d" placeholder="Instructions">${esc(cur?.description)}</textarea>
  <p>One question per line, no limit: type | question | choice; choice<br>Types: single, multi, yesno, rating, likert, text. Up to 6 short choices. Do not use the | sign inside a question.</p>
  <textarea id="q" rows="8" placeholder="single | Preferred community service? | Healthcare; Education; Other&#10;yesno | Do you live here?">${esc(cur ? toLines(cur.questions) : '')}</textarea>
  ${cur ? `<p class="muted">${counts[cur.id]} saved response(s). Fixing a typo in a question or choice is always safe. Adding questions at the END is safe. Changing the order, type or number of choices of existing questions can mix up saved answers.</p><button id="save">Save changes</button> <button id="cancel" class="ghost">Cancel</button>` : '<button id="save">Save survey</button>'}</section>`
  + (cur ? '' : surveys.map(s => `<section><b>${esc(s.title)}</b> ${s.archived ? '(archived)' : ''}<br><small class="muted">${esc(s.location || '')} ${s.location ? '· ' : ''}${s.questions.length} question(s) · ${counts[s.id]} response(s)</small><br><input type="number" value="1" min="1" max="500" aria-label="Number of sheets"> <button data-p="${s.id}">Print sheets</button> <button data-e="${s.id}">Edit</button> <button data-c="${s.id}">Duplicate</button> <button data-a="${s.id}">${s.archived ? 'Restore' : 'Archive'}</button> <button data-d="${s.id}" class="danger">Delete</button></section>`).join(''));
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
  $$('[data-p]').forEach(b => b.onclick = () => {
    if (window.Capacitor?.isNativePlatform()) return alert('Print sheets from a computer: open www/index.html in Chrome.');
    const s = surveys.find(x => x.id === b.dataset.p);
    $('#print').innerHTML = Array.from({length:+b.parentNode.querySelector('input').value}, () => sheet(s)).join('');
    setTimeout(() => print(), 200);
  });
}
function sheet(s) {
  const sid = crypto.randomUUID().slice(0,8), total = Math.ceil(s.questions.length / 10);
  return Array.from({length:total}, (_,p) => page(s,sid,p,total)).join('');
}
function page(s, sid, p, total) {
  const qr = qrcode(0,'M');
  qr.addData(s.id + '|' + sid + '|' + p); qr.make();
  const text = (x,y,t,z=18) => `<text x="${x}" y="${y}" font-size="${z}" font-family="Arial">${esc(t)}</text>`;
  return `<svg viewBox="0 0 1000 1414">${MARKS.map(([x,y]) => `<rect x="${x-20}" y="${y-20}" width="40" height="40"/>`).join('')}
  <image href="${qr.createDataURL(4,8)}" x="750" y="90" width="170" height="170"/>${text(70,130,s.title,28)}${text(70,170,(s.description || 'Shade circles completely.').slice(0,70))}${text(70,210,`Sheet ID: ${sid}   Page ${p+1} of ${total}`)}
  ${s.questions.slice(p*10, p*10+10).map((q,i) => text(70,305+i*100,`${p*10+i+1}. ${q.text}`.slice(0,90)) + (q.type === 'text' ? `<path d="M90 ${360+i*100}H920" stroke="#000"/>` : q.choices.map((c,j) => { const [x,y] = pos(q,i,j); return `<circle cx="${x}" cy="${y}" r="16" fill="none" stroke="#000" stroke-width="2"/>` + text(x+22,y+5,c,q.choices.length > 4 ? 13 : 17) }).join(''))).join('')}</svg>`;
}
let audio;
function beep(...tones) {
  if (localStorage.getItem('mute') === '1') return;
  if (!audio) return;
  tones.forEach((f,i) => { const o = audio.createOscillator(), t = audio.currentTime + i*.18; o.frequency.value = f; o.connect(audio.destination); o.start(t); o.stop(t + .15) });
  navigator.vibrate?.(150);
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
  const rows = await allResponses();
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
    const a = rows.map(r => r.answers[i]), none = a.filter(x => !x || !x.length).length;
    const lines = q.choices.map((c,j) => { const v = q.type === 'text' ? 0 : a.filter(x => x?.includes(j)).length; return {Answer:c, Votes:v, Percentage: rows.length ? +(v/rows.length*100).toFixed(1) : 0} });
    const votes = lines.reduce((t,l) => t + l.Votes, 0);
    const avg = ['rating','likert'].includes(q.type) && votes ? (lines.reduce((t,l,j) => t + l.Votes*(j+1), 0) / votes).toFixed(2) : '';
    return {n:i+1, q, lines, votes, none, avg, multiple:a.filter(x => Array.isArray(x) && x.length > 1).length, texts:q.type === 'text' ? a.filter(Boolean) : []};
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
  let rows = [], sv, tab = 'sum', pg = 0, cmp = [0, 1], flt = {q:'', c:''}, style = 'bars', grp = 0, sortv = false, tq = '';
  main.innerHTML = `<div class="page-head noprint"><div><h2>Results</h2><p id="rsub" class="muted"></p></div></div><section class="noprint"><select id="s" style="width:100%">${options(surveys)}</select>
  <div class="row"><label>From <input type="date" id="f"></label><label>To <input type="date" id="t"></label>${[['all','All time'],['1','Today'],['7','7 days'],['30','30 days']].map(([p,t]) => `<button class="ghost sm" data-p="${p}">${t}</button>`).join('')}</div>
  <div class="row"><label>Only people who answered <select id="fq"></select></label><select id="fc" hidden></select></div>
  <div class="row"><button id="x" class="sm">${icon('sheet', 16)} Excel</button><button id="csv" class="ghost sm">${icon('download', 16)} CSV</button>${window.Capacitor?.isNativePlatform() ? '' : `<button id="rep" class="ghost sm">${icon('print', 16)} Print report</button>`}${role === 'admin' ? `<button id="bk" class="ghost sm">${icon('archive', 16)} Backup (JSON)</button><button id="rs" class="ghost sm">${icon('upload', 16)} Restore</button><input id="rsf" type="file" accept=".json,application/json" hidden>` : ''}${canScan() ? `<button id="add" class="ghost sm">${icon('plus', 16)} Type in a response</button>` : ''}</div></section>
  <div class="tabs noprint">${[['sum','Summary'],['list','Responses'],['cmp','Compare'],['split','Break down'],['text','Written'],['quality','Quality'],['gaps','To finish']].map(([k,v]) => `<button data-t="${k}">${v}</button>`).join('')}</div><div id="ed"></div><div id="r"></div>`;
  const view = () => rows.filter(r => (!$('#f').value || day(r.created_at) >= $('#f').value) && (!$('#t').value || day(r.created_at) <= $('#t').value) && (flt.q === '' || (Array.isArray(r.answers[flt.q]) && r.answers[flt.q].includes(+flt.c))));
  const reload = async () => {
    sv = surveys.find(x => x.id === $('#s').value); rows = sv ? await allResponses(sv.id) : [];
    flt = {q:'', c:''}; $('#fc').hidden = true;
    $('#fq').innerHTML = '<option value="">(everyone)</option>' + (sv ? sv.questions.map((q, i) => q.type === 'text' ? '' : `<option value="${i}">${i + 1}. ${esc(q.text.slice(0, 50))}</option>`).join('') : '');
    draw();
  };
  const draw = () => {
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    if (!sv) return $('#r').innerHTML = '<section>No surveys yet.</section>';
    const list = view(); $('#r').innerHTML = tab === 'sum' ? summary(list) : tab === 'list' ? responsesTab(list) : tab === 'gaps' ? gapsTab(list) : tab === 'split' ? splitTab(list) : tab === 'text' ? textTab(list) : tab === 'quality' ? qualityTab(list) : compareTab(list);
  };
  const COLORS = ['var(--c1)','var(--c2)','var(--c3)','var(--c4)','var(--c5)','var(--c6)'];
  const findings = (t, n) => {
    const out = [];
    if (n && n < 30) out.push(`Small sample: only ${n} response(s). Treat the percentages as rough.`);
    t.forEach(x => {
      if (x.q.type === 'text') return;
      if (x.votes) {
        const sorted = x.lines.slice().sort((a, b) => b.Votes - a.Votes), top = sorted[0], tied = sorted.filter(l => l.Votes === top.Votes);
        out.push(['rating', 'likert'].includes(x.q.type) ? `Q${x.n} (${x.q.text}): average ${x.avg} out of ${x.q.choices.length}.`
          : `Q${x.n} (${x.q.text}): ${tied.length > 1 ? 'tie between ' + tied.map(l => l.Answer).join(' and ') : '"' + top.Answer + '" is the top answer'} at ${top.Percentage}% (${top.Votes} of ${n}).`);
      }
      if (n && x.none / n > 0.2) out.push(`Q${x.n} was skipped by ${Math.round(x.none / n * 100)}% of sheets. The question may be unclear.`);
    });
    t.filter(x => x.texts.length).forEach(x => { const w = topWords(x.texts).slice(0, 3).map(a => a[0]); if (w.length) out.push(`Q${x.n} written answers mention most: ${w.join(', ')}.`) });
    return out;
  };
  const donutHTML = x => { let at = 0; const stops = x.lines.map((l, i) => { const from = at; at += x.votes ? l.Votes / x.votes * 100 : 0; return `${COLORS[i]} ${from}% ${at}%` });
    return `<div style="display:flex;flex-wrap:wrap;gap:20px;align-items:center;margin-top:10px"><div class="donut" role="img" aria-label="Doughnut chart" style="background:${x.votes ? `conic-gradient(${stops})` : 'var(--line)'}"></div><div class="legend">${x.lines.map((l, i) => `<div><i style="background:${COLORS[i]}"></i>${esc(l.Answer)}: <b>${l.Votes}</b> <small class="muted">(${l.Percentage}%)</small></div>`).join('')}</div></div>` };
  const cloud = words => { const mx = Math.max(1, ...words.map(w => w[1])); return `<p>${words.map(([w, n]) => `<span class="chip" style="font-size:${12 + Math.round(n / mx * 9)}px">${esc(w)} · ${n}</span>`).join(' ')}</p>` };
  const summary = list => {
    const t = tally(sv, list), done = list.filter(r => !r.answers.includes(null)).length, n = list.length;
    if (sortv) t.forEach(x => { if (!['text', 'rating', 'likert'].includes(x.q.type)) x.lines.sort((a, b) => b.Votes - a.Votes) });
    const scaleQs = t.filter(x => ['likert', 'rating'].includes(x.q.type) && x.votes && x.avg);
    const index = scaleQs.length ? Math.round(scaleQs.reduce((a, x) => a + (+x.avg - 1) / Math.max(1, x.q.choices.length - 1), 0) / scaleQs.length * 100) : null;
    const top2 = x => ['likert', 'rating'].includes(x.q.type) && x.votes && x.lines.length >= 3 ? Math.round((x.lines[x.lines.length - 1].Votes + x.lines[x.lines.length - 2].Votes) / x.votes * 100) : null;
    const fnd = findings(t, n); if (index !== null) fnd.unshift(`Satisfaction index: ${index}% across ${scaleQs.length} scale question(s). (0% = lowest choice, 100% = highest choice.)`);
    const perDay = {}; list.forEach(r => { const d = day(r.created_at); perDay[d] = (perDay[d] || 0) + 1 });
    const dk = Object.keys(perDay).sort().slice(-21), pk = Math.max(1, ...dk.map(d => perDay[d]));
    $('#rsub').textContent = `${sv.title}${sv.location ? ' · ' + sv.location : ''}`;
    return `<div class="print-only"><h2>${esc(sv.title)}</h2><p>${esc(sv.location || '')} · ${n} respondents · ${new Date().toLocaleDateString()}</p></div>
    <div class="stats"><section class="kpi">${icon('users', 18)}<b>${n}</b>Respondents</section><section class="kpi">${icon('ok', 18)}<b>${done}</b>Complete</section><section class="kpi">${icon('warn', 18)}<b>${n - done}</b>Partly scanned</section>${n ? `<section class="kpi">${icon('bulb', 18)}<b>±${(98 / Math.sqrt(n)).toFixed(1)}%</b>Margin of error*</section>` : ''}${index !== null ? `<section class="kpi">${icon('ok', 18)}<b>${index}%</b>Satisfaction index</section>` : ''}</div>
    ${flt.q !== '' ? `<p><span class="chip">Showing only: Q${+flt.q + 1} = ${esc(sv.questions[flt.q].choices[flt.c])}</span></p>` : ''}
    ${fnd.length ? `<section class="insight"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${icon('bulb')} Quick findings</h3><span class="noprint"><button id="cp" class="ghost sm">${icon('copy', 16)} Copy</button> <button id="shr" class="ghost sm">${icon('upload', 16)} Share</button></span></div><ul>${fnd.map(f => `<li>${esc(f)}</li>`).join('')}</ul><small class="muted">Made automatically from the tallies, on your phone.</small></section>` : ''}
    ${dk.length > 1 ? `<section><h3>Sheets saved per day</h3><div class="spark">${dk.map(d => `<div title="${d}: ${perDay[d]}"><small>${perDay[d]}</small><i style="height:${perDay[d] / pk * 100}%"></i><small>${d.slice(5)}</small></div>`).join('')}</div></section>` : ''}
    <div class="row noprint"><span class="muted">Chart:</span><button class="ghost sm" data-style="bars" ${style === 'bars' ? 'disabled' : ''}>Bars</button><button class="ghost sm" data-style="donut" ${style === 'donut' ? 'disabled' : ''}>Doughnut</button><label><input type="checkbox" id="srt" ${sortv ? 'checked' : ''}>Most votes first</label></div>`
    + t.map(x => { const lead = x.lines.length && x.votes ? x.lines.reduce((a, l) => l.Votes > a.Votes ? l : a) : null;
      return `<section><div class="row" style="justify-content:space-between;align-items:flex-start"><b>${x.n}. ${esc(x.q.text)}</b>${lead ? `<span class="chip">Top: ${esc(lead.Answer)}</span>` : ''}${top2(x) !== null ? `<span class="chip ok">Top 2 choices: ${top2(x)}%</span>` : ''}${x.q.type !== 'text' && x.votes ? `<button class="ghost sm noprint" data-png="${x.n - 1}" aria-label="Download chart as picture">${icon('image', 16)} PNG</button>` : ''}</div>${style === 'donut' && x.q.type !== 'text' ? donutHTML(x) : x.lines.map((l,i) => `<div style="margin-top:8px"><div class="row" style="justify-content:space-between"><span>${esc(l.Answer)}</span><span><b>${l.Votes}</b> <small class="muted">${l.Percentage}%</small></span></div><div class="track"><div class="bar" style="width:${l.Percentage}%;background:${COLORS[i]}"></div></div></div>`).join('')}<small class="muted">Unanswered: ${x.none}${x.avg ? `, average: ${x.avg}` : ''}${x.q.type === 'multi' ? `, multiple answers: ${x.multiple}` : ''}</small>
      ${x.texts.length ? `${cloud(topWords(x.texts))}<details><summary>${x.texts.length} written answer(s)</summary>${x.texts.map(v => `<p>${esc(v)}</p>`).join('')}</details>` : ''}</section>` }).join('')
    + (n ? '<small class="muted">*Margin of error assumes respondents were picked at random. Treat it as a rough guide.</small>' : '');
  };
  const chartPNG = (x, n) => {
    const W = 1080, pad = 56, lines = x.lines, rowH = 78, c = document.createElement('canvas'), g0 = c.getContext('2d');
    g0.font = '700 40px Inter, sans-serif'; const words = String(x.q.text).split(' '), wrap = []; let cur = '';
    words.forEach(w => { if (g0.measureText(cur + ' ' + w).width > W - pad * 2 && cur) { wrap.push(cur); cur = w } else cur = (cur + ' ' + w).trim() }); wrap.push(cur);
    const head = 130, H = head + 40 + wrap.length * 52 + lines.length * rowH + 110; c.width = W; c.height = H; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#041d4f'; g.fillRect(0, 0, W, head);
    g.fillStyle = '#fff'; g.font = '700 34px Inter, sans-serif'; g.fillText(String(sv.title).slice(0, 48), pad, 62); g.font = '400 24px Inter, sans-serif'; g.fillStyle = '#b9c9ee'; g.fillText(`${sv.location ? sv.location + ' · ' : ''}${n} respondents`, pad, 100);
    g.fillStyle = '#0b1b3f'; g.font = '700 40px Inter, sans-serif'; let y = head + 70; wrap.forEach(l => { g.fillText(l, pad, y); y += 52 }); y += 6;
    const mx = 100;
    lines.forEach((l, i) => { g.fillStyle = '#0b1b3f'; g.font = '500 28px Inter, sans-serif'; g.fillText(String(l.Answer).slice(0, 40), pad, y + 24); g.fillStyle = '#e8eef9'; g.fillRect(pad, y + 36, W - pad * 2 - 150, 22);
      g.fillStyle = ['#2563eb', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6', '#94a3b8'][i % 6]; g.fillRect(pad, y + 36, (l.Percentage > 0 ? Math.max(4, (W - pad * 2 - 150) * l.Percentage / mx) : 0), 22);
      g.fillStyle = '#0b1b3f'; g.font = '700 28px Inter, sans-serif'; g.fillText(`${l.Percentage}%`, W - pad - 130, y + 58); y += rowH });
    g.fillStyle = '#5d6e91'; g.font = '400 22px Inter, sans-serif'; g.fillText(`Survey Tally · ${new Date().toLocaleDateString()} · ${x.votes} answers`, pad, H - 40);
    return c.toDataURL('image/png').split(',')[1];
  };
  const splitTab = list => {
    const ix = sv.questions.map((q, i) => i).filter(i => sv.questions[i].type !== 'text');
    if (ix.length < 2) return '<section>This needs at least two choice questions.</section>';
    const g = ix.includes(grp) ? grp : ix[0], G = sv.questions[g], groups = G.choices.map((c, j) => list.filter(r => Array.isArray(r.answers[g]) && r.answers[g].includes(j)));
    return `<section><h3>Break down every question by</h3><select id="gq">${ix.map(i => `<option value="${i}" ${i === g ? 'selected' : ''}>${i + 1}. ${esc(sv.questions[i].text.slice(0, 60))}</option>`).join('')}</select><p class="muted">Each cell shows how many people in that group chose the answer, and their share of the group.</p></section>`
    + ix.filter(i => i !== g).map(i => { const Q = sv.questions[i]; return `<section><b>${i + 1}. ${esc(Q.text)}</b><div class="tbl"><table><tr><th></th>${G.choices.map((c, j) => `<th>${esc(c)}<br><small class="muted">n=${groups[j].length}</small></th>`).join('')}</tr>${Q.choices.map((c, k) => `<tr><th>${esc(c)}</th>${groups.map(gr => { const n = gr.filter(r => Array.isArray(r.answers[i]) && r.answers[i].includes(k)).length; return `<td>${n}${gr.length ? ` <small class="muted">(${Math.round(n / gr.length * 100)}%)</small>` : ''}</td>` }).join('')}</tr>`).join('')}</table></div></section>` }).join('');
  };
  const textTab = list => {
    const ix = sv.questions.map((q, i) => i).filter(i => sv.questions[i].type === 'text');
    if (!ix.length) return '<section>This survey has no written-answer questions.</section>';
    const items = list.flatMap(r => ix.map(i => ({r, i, v:r.answers[i]})).filter(x => x.v)), q = tq.toLowerCase(), m = items.filter(x => !q || String(x.v).toLowerCase().includes(q) || x.r.sheet_id.toLowerCase().includes(q));
    return `<section><input id="tq" placeholder="Search written answers" value="${esc(tq)}" style="width:100%"> <small class="muted">${m.length} of ${items.length}</small> <button id="wcsv" class="ghost sm">${icon('download', 16)} CSV</button>${m.slice(0, 200).map(x => `<div class="log"><small class="muted">Q${x.i + 1} · sheet ${esc(x.r.sheet_id)}</small><br>${esc(x.v)}</div>`).join('') || '<div class="empty">Nothing found.</div>'}${m.length > 200 ? '<small class="muted">Showing the first 200. Search to narrow down.</small>' : ''}</section>`;
  };
  const qualityTab = list => {
    const scale = sv.questions.map((q, i) => i).filter(i => ['likert', 'rating'].includes(sv.questions[i].type)), issues = [], seen = {};
    list.forEach(r => {
      const ch = sv.questions.map((q, i) => q.type === 'text' ? null : r.answers[i]).filter(Array.isArray), sc = scale.map(i => r.answers[i]).filter(a => Array.isArray(a) && a.length === 1);
      if (ch.length && ch.every(a => !a.length)) issues.push([r, 'No circle was shaded on the scanned pages']);
      if (sc.length >= 4 && sc.every(a => a[0] === sc[0][0])) issues.push([r, `Same answer on all ${sc.length} scale questions (straight-lining)`]);
      if (ch.filter(a => a.length).length >= 8) (seen[JSON.stringify(sv.questions.map((q, i) => q.type === 'text' ? null : r.answers[i]))] ||= []).push(r);
    });
    Object.values(seen).filter(g => g.length > 1).forEach(g => g.forEach(r => issues.push([r, `Identical answers to ${g.length - 1} other sheet(s): ${g.filter(x => x !== r).map(x => x.sheet_id).slice(0, 3).join(', ')}. Possible copied sheet.`])));
    return `<section><h3>Quality check</h3><p class="muted">Things worth a second look. They are hints, not proof of a problem.</p>${issues.length ? `<div class="tbl"><table><tr><th>Sheet</th><th>Why</th><th></th></tr>${issues.map(([r, why]) => `<tr><td>${esc(r.sheet_id)}</td><td>${esc(why)}</td><td><button class="ghost sm" data-o="${r.id}">${role === 'admin' ? 'Edit' : 'View'}</button></td></tr>`).join('')}</table></div>` : `<div class="empty">${icon('ok')}Nothing suspicious found.</div>`}</section>`;
  };
  const gapsTab = list => {
    const pages = Math.ceil(sv.questions.length / 10), gaps = list.map(r => ({r, miss:Array.from({length:pages}, (_, p) => p).filter(p => r.answers.slice(p * 10, p * 10 + 10).some(a => a === null)).map(p => p + 1)})).filter(g => g.miss.length);
    return `<section><h3>Sheets still missing a page</h3>${gaps.length ? `<p class="muted">${gaps.length} sheet(s). Scan the missing page, then it drops off this list.</p><div class="tbl"><table><tr><th>Sheet</th><th>Saved</th><th>Missing page</th><th></th></tr>${gaps.map(g => `<tr><td>${esc(g.r.sheet_id)}</td><td>${when(g.r.created_at)}</td><td>${g.miss.join(', ')}</td><td><button class="ghost sm" data-o="${g.r.id}">${role === 'admin' ? 'Edit' : 'View'}</button></td></tr>`).join('')}</table></div>` : `<div class="empty">${icon('ok')}Every saved sheet is complete.</div>`}</section>`;
  };
  const responsesTab = list => {
    const f = ($('#rq')?.value || '').trim().toLowerCase(), m = list.filter(r => r.sheet_id.toLowerCase().includes(f)).reverse();
    const pages = Math.max(1, Math.ceil(m.length / 25)); pg = Math.min(pg, pages - 1);
    return `<section><input id="rq" placeholder="Search by sheet ID" value="${esc(f)}"> <small class="muted">${m.length} response(s)</small>
    <div class="tbl"><table><tr><th>Sheet</th><th>Saved</th><th>Status</th><th>First answers</th><th></th></tr>${m.slice(pg*25, pg*25+25).map(r => `<tr><td>${esc(r.sheet_id)}</td><td>${when(r.created_at)}</td><td>${r.answers.includes(null) ? 'Partly scanned' : 'Complete'}</td><td class="clip">${sv.questions.slice(0,2).map((q,i) => esc(show(q, r.answers[i]))).join(' · ')}</td>
      <td><button data-o="${r.id}" class="${role === 'admin' ? '' : 'ghost'}">${role === 'admin' ? 'Edit' : 'View'}</button>${role === 'admin' ? ` <button data-del="${r.id}" class="danger">Delete</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5">No responses.</td></tr>'}</table></div>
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
  ['f','t'].forEach(id => $('#' + id).onchange = () => { pg = 0; draw() });
  $('#r').oninput = e => { if (e.target.id === 'rq') { pg = 0; draw(); const q = $('#rq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length) } };
  $('#r').onchange = e => { if (e.target.id === 'c1') cmp[0] = +e.target.value; if (e.target.id === 'c2') cmp[1] = +e.target.value; if (/^c[12]$/.test(e.target.id)) draw() };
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
  if ($('#bk')) $('#bk').onclick = async () => {
    const rs = await allResponses(); audit('Downloaded backup', `${surveys.length} surveys, ${rs.length} responses`);
    saveFile(`survey-backup-${day(new Date())}.json`, JSON.stringify({exported:new Date().toISOString(), surveys, responses:rs}, null, 1), 'application/json');
  };
  if ($('#add')) $('#add').onclick = () => sv && openEditor(sv, null, $('#ed'), reload);
  $$('[data-p]').forEach(b => b.onclick = () => { const p = b.dataset.p; if (p === 'all') $('#f').value = $('#t').value = ''; else { const d = new Date(); $('#t').value = day(d); d.setDate(d.getDate() - (+p - 1)); $('#f').value = day(d) } pg = 0; draw() });
  $('#fq').onchange = () => { flt = {q:$('#fq').value, c:'0'}; const q = sv.questions[flt.q]; $('#fc').hidden = flt.q === ''; if (q) $('#fc').innerHTML = q.choices.map((c, j) => `<option value="${j}">${esc(c)}</option>`).join(''); pg = 0; draw() };
  $('#fc').onchange = () => { flt.c = $('#fc').value; pg = 0; draw() };
  $('#r').addEventListener('change', e => { if (e.target.id === 'srt') { sortv = e.target.checked; draw() } if (e.target.id === 'gq') { grp = +e.target.value; draw() } });
  $('#r').addEventListener('input', e => { if (e.target.id === 'tq') { tq = e.target.value; draw(); const q = $('#tq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length) } });
  $('#r').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.style) { style = b.dataset.style; return draw() }
    if (b.dataset.png) { const li = view(), x = tally(sv, li)[+b.dataset.png]; return saveFile(`q${x.n}-chart.png`, chartPNG(x, li.length), 'image/png', true) }
    if (b.id === 'wcsv') { const ix = sv.questions.map((q, i) => i).filter(i => sv.questions[i].type === 'text'), q = v => `"${String(v).replace(/"/g, '""')}"`;
      return saveFile('written-answers.csv', '\ufeff' + [['Sheet ID', 'Question', 'Answer'], ...view().flatMap(r => ix.filter(i => r.answers[i]).map(i => [r.sheet_id, sv.questions[i].text, r.answers[i]]))].map(r => r.map(q).join(',')).join('\r\n'), 'text/csv') }
    if (b.id === 'cp' || b.id === 'shr') {
      const text = `${sv.title}\n${view().length} respondents\n\n` + [...$('#r .insight li')].map(li => '- ' + li.textContent).join('\n');
      if (b.id === 'shr' && navigator.share) return navigator.share({title:sv.title, text}).catch(() => {});
      try { await navigator.clipboard.writeText(text) } catch { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove() }
      toast('Copied', 'good');
    }
  });
  if ($('#rs')) { $('#rs').onclick = () => $('#rsf').click(); $('#rsf').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; let d;
    try { d = JSON.parse(await f.text()) } catch { return alert('That is not a valid backup file.') }
    if (!Array.isArray(d.surveys) || !Array.isArray(d.responses)) return alert('That is not a Survey Tally backup.');
    if (!confirm(`Restore ${d.surveys.length} survey(s) and ${d.responses.length} response(s)? Items with the same ID are overwritten. Nothing is deleted.`)) return;
    try {
      for (let i = 0; i < d.surveys.length; i += 50) ok(await db.from('surveys').upsert(d.surveys.slice(i, i + 50), {onConflict:'id'}));
      for (let i = 0; i < d.responses.length; i += 100) ok(await db.from('responses').upsert(d.responses.slice(i, i + 100), {onConflict:'sheet_id'}));
    } catch (x) { return alert('Restore stopped: ' + (x.message || x)) }
    audit('Restored backup', `${d.surveys.length} surveys, ${d.responses.length} responses`); toast('Backup restored', 'good'); setTimeout(() => $('nav .on')?.click(), 300);
  } }
  if ($('#rep')) $('#rep').onclick = () => { tab = 'sum'; draw(); document.body.classList.add('report'); setTimeout(() => { print(); document.body.classList.remove('report') }, 250) };
  reload();
}
const statusOf = r => r.answers.includes(null) ? 'Partial' : 'Verified';
const cells = (s, r) => s.questions.map((q,i) => q.type === 'text' ? r.answers[i] ?? '' : (r.answers[i] || []).map(j => q.choices[j]).join('; '));
function csv(s, rows) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Respondent ID','Questionnaire ID','Survey','Submitted','Status', ...s.questions.map((x,i) => `Q${i+1}. ${x.text}`)], ...rows.map(r => [r.id, r.sheet_id, s.title, when(r.created_at), statusOf(r), ...cells(s, r)])];
  saveFile('survey-results.csv', '﻿' + lines.map(l => l.map(q).join(',')).join('\r\n'), 'text/csv');
}
function excel(s, rows, t) {
  const wb = XLSX.utils.book_new();
  const add = (name, data) => { const ws = XLSX.utils.aoa_to_sheet(data); ws['!cols'] = data[0].map(() => ({wch:24})); XLSX.utils.book_append_sheet(wb, ws, name) };
  add('Responses', [['Respondent ID','Questionnaire ID','Survey','Submitted','Status', ...s.questions.map((q,i) => `Q${i+1}. ${q.text}`)],
    ...rows.map(r => [r.id, r.sheet_id, s.title, when(r.created_at), statusOf(r), ...cells(s, r)])]);
  add('Codebook', [['No.','Question','Type','Choices (number = choice)'], ...s.questions.map((q,i) => [i+1, q.text, q.type, q.choices.map((c,j) => `${j+1} = ${c}`).join('; ')])]);
  add('Tally Summary', [['No.','Question','Answer','Votes','Percentage'], ...t.flatMap(x => x.lines.map(l => [x.n, x.q.text, l.Answer, l.Votes, l.Percentage]))]);
  add('Overall', [['Item','Value'], ['Total respondents', rows.length], ['Total votes', t.reduce((a,x) => a + x.votes, 0)], ['Unanswered', t.reduce((a,x) => a + x.none, 0)]]);
  t.forEach(x => add('Q' + x.n, [[x.q.text,'Votes','Percentage'], ...(x.q.type === 'text' ? x.texts.map(v => [v]) : x.lines.map(l => [l.Answer, l.Votes, l.Percentage])), ['TOTAL VOTES', x.votes], ['Unanswered', x.none]]));
  const name = 'survey-results.xlsx';
  if (!window.Capacitor?.isNativePlatform()) return XLSX.writeFile(wb, name);
  saveFile(name, XLSX.write(wb, {bookType:'xlsx', type:'base64'}), 'application/octet-stream', true);
}
