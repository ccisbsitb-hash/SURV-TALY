let db, role, me, surveys = [];
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], main = $('main');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({data, error}) => { if (error) { alert(/column|schema cache/.test(error.message) && /flagged|note|target/.test(error.message) ? 'This feature needs the latest database update. Run schema-update.sql once in Supabase (SQL Editor), then try again.' : error.message); throw error } return data };
const canScan = () => role === 'admin' || role === 'encoder';
const TYPES = ['single','multi','yesno','rating','likert','text'];
const PRESET = {yesno:['Yes','No'], rating:['1','2','3','4','5'], likert:['Strongly disagree','Disagree','Neutral','Agree','Strongly agree']};
const MARKS = [[50,50],[950,50],[950,1364],[50,1364]];
const pos = (q,i,j) => [90 + j * 840 / q.choices.length, 345 + i * 100];
const pad = n => String(n).padStart(2, '0');
const day = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())}` };
const when = d => new Date(d).toLocaleString();

function toast(msg, act) {
  const t = document.createElement('div'); t.className = 'toast'; t.append(msg);
  if (act) { const b = document.createElement('button'); b.textContent = act[0]; b.onclick = () => { t.remove(); act[1]() }; t.append(b) }
  document.body.append(t); setTimeout(() => t.remove(), act ? 8000 : 2600);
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
  const {data:{session}} = await db.auth.getSession();
  if (!session) return login();
  const prof = await db.from('profiles').select('role').eq('id', session.user.id).maybeSingle();
  if (!prof.data) { await db.auth.signOut(); return main.textContent = 'Account has no profile. Run schema.sql and the backfill line in README, then reload. ' + (prof.error?.message || '') }
  role = prof.data.role; me = {id:session.user.id, email:session.user.email};
  const pages = {Dashboard:dashboard, Results:results, ...(['admin','encoder','verifier'].includes(role) && {Verify:verify}), ...(canScan() && {Scan:scan}), ...(role === 'admin' && {Surveys:manage, Users:users, Activity:activity}), Account:account};
  $('nav').innerHTML = [...Object.keys(pages), 'Log out'].map(n => `<button>${n}</button>`).join('');
  const go = async name => {
    $$('nav button').forEach(b => b.classList.toggle('on', b.textContent === name));
    if (name === 'Log out') { await db.auth.signOut(); location.reload() }
    else { main.textContent = 'Loading…'; try { await pages[name]() } catch (e) { main.innerHTML = `<section class="flag">Something went wrong: ${esc(e.message || e)}</section>` } }
  };
  $('nav').onclick = e => { const b = e.target.closest('button'); if (b) go(b.textContent) };
  go('Dashboard');
}
function login() {
  main.innerHTML = `<section class="login"><img src="logo.png" alt="Survey Tally System"><h2>Log in</h2><input id="em" type="email" placeholder="Email"> <input id="pw" type="password" placeholder="Password"> <button id="in">Log in</button> <button id="up">Create account</button><p><a href="#" id="fp">Forgot password?</a></p></section>`;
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
async function load() { surveys = ok(await db.from('surveys').select('*').order('created_at', {ascending:false})) }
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
    const people = await db.from('profiles').select('id,email'), names = Object.fromEntries((people.data || []).map(p => [p.id, p.email]));
    const by = {}; all.forEach(r => { const k = r.verified_by || 'unknown'; by[k] = (by[k] || 0) + 1 });
    const list = Object.entries(by).sort((a,b) => b[1] - a[1]);
    crew = `<section><h3>Sheets saved by each person</h3>${list.map(([k,n]) => `<div>${esc(names[k] || 'Unknown user')}: <b>${n}</b><div class="progress"><i style="width:${n / list[0][1] * 100}%"></i></div></div>`).join('') || 'Nothing yet.'}</section>`;
  }
  main.innerHTML = `<h2>Dashboard</h2><div class="stats n6">${[['Surveys', surveys.filter(x => !x.archived).length, 'survey'], ['Saved responses', all.length, 'database'], ['Saved today', all.filter(r => day(r.created_at) === today).length, 'calendar'], ['Last 7 days', perDay.slice(7).reduce((a,b) => a + b, 0), 'history'], ['Partly scanned', partial, 'alert'], ['Flagged', all.filter(r => r.flagged).length, 'flag']].map(([k,v,i]) => `<section><span class="ico">${ic(i, 22)}</span><b>${v}</b><span class="l">${k}</span></section>`).join('')}</div>
  <section><h3>Last 14 days</h3><div class="spark">${perDay.map((n,k) => `<div title="${days[k]}: ${n}"><i style="height:${n / peak * 100}%"></i><small>${days[k].slice(8)}</small></div>`).join('')}</div></section>
  <section><h3>Responses per survey</h3>${surveys.map(x => { const n = count(x.id), tg = x.target; return `<div><b>${esc(x.title)}</b> <span class="muted">${n}${tg ? ` of ${tg} (${Math.min(100, Math.round(n / tg * 100))}%)` : ''}</span><div class="progress"><i class="${tg && n >= tg ? 'done' : ''}" style="width:${tg ? Math.min(100, n / tg * 100) : n / top * 100}%"></i></div></div>` }).join('') || `<div class="empty">${ic('inbox', 40)}No surveys yet.</div>`}</section>${crew}
  <section><h3>Recently saved</h3>${all.slice(-6).reverse().map(r => `<div class="log"><b>${esc(r.sheet_id)}</b> <span class="muted">${esc(surveys.find(x => x.id === r.survey_id)?.title || '')} · ${when(r.created_at)}</span>${r.answers.includes(null) ? ' <span class="chip warn">Partly scanned</span>' : ''}${r.flagged ? ' <span class="chip bad">Flagged</span>' : ''}</div>`).join('') || '<span class="muted">Nothing yet.</span>'}</section>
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
async function account() {
  main.innerHTML = `<section><h2>My account</h2><p>${esc(me.email)} <span class="chip">${esc(role)}</span></p><h3>Appearance</h3><div class="tabs" id="th">${[['auto','Phone setting'],['light','Light'],['dark','Dark']].map(([v,t]) => `<button data-v="${v}" class="${THEME.get() === v ? 'on' : ''}">${t}</button>`).join('')}</div><h3>Text size</h3><div class="tabs" id="fs">${[['small','Small'],['normal','Normal'],['large','Large']].map(([v,t]) => `<button data-v="${v}" class="${FONT.get() === v ? 'on' : ''}">${t}</button>`).join('')}</div>${canScan() ? `<h3>Scan sound</h3><div class="tabs" id="sd">${[['on','Beep and vibrate'],['off','Silent']].map(([v,t]) => `<button data-v="${v}" class="${SOUND.get() === v ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}<div id="mine"></div><h3>Change password</h3><input id="p1" type="password" placeholder="New password"> <input id="p2" type="password" placeholder="Type it again"> <button id="pp">Change password</button></section>`;
  $('#th').onclick = e => { const b = e.target.closest('button'); if (!b) return; THEME.set(b.dataset.v); $$('#th button').forEach(x => x.classList.toggle('on', x === b)) };
  $('#fs').onclick = e => { const b = e.target.closest('button'); if (!b) return; FONT.set(b.dataset.v); $$('#fs button').forEach(x => x.classList.toggle('on', x === b)) };
  if ($('#sd')) $('#sd').onclick = e => { const b = e.target.closest('button'); if (!b) return; SOUND.set(b.dataset.v); $$('#sd button').forEach(x => x.classList.toggle('on', x === b)) };
  if (canScan()) {
    const mid = new Date(); mid.setHours(0,0,0,0);
    const [a, b] = await Promise.all([db.from('responses').select('id', {count:'exact', head:true}).eq('verified_by', me.id), db.from('responses').select('id', {count:'exact', head:true}).eq('verified_by', me.id).gte('created_at', mid.toISOString())]);
    if ($('#mine')) $('#mine').innerHTML = `<h3>My work</h3><p>You saved <b>${a.count || 0}</b> sheet(s) in total, <b>${b.count || 0}</b> today.</p>`;
  }
  $('#pp').onclick = async () => {
    if ($('#p1').value.length < 6) return alert('Use at least 6 characters.');
    if ($('#p1').value !== $('#p2').value) return alert('The two passwords do not match.');
    ok(await db.auth.updateUser({password:$('#p1').value})); $('#p1').value = $('#p2').value = ''; toast('Password changed');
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

const TEMPLATES = {
  'Community needs': ['Community needs survey', `single | Which service does your household need most? | Health; Education; Livelihood; Water; Roads
yesno | Does your household have access to clean drinking water?
likert | The barangay responds quickly to concerns.
rating | How would you rate peace and order in your area?
multi | Which programs have you joined? | Feeding; Skills training; Clean-up drive; None
text | What is the biggest problem in your area?`],
  'Customer satisfaction': ['Customer satisfaction', `rating | Overall, how satisfied are you with our service?
likert | The staff were helpful and polite.
yesno | Was your concern solved today?
single | How did you hear about us? | Friend; Social media; Poster; Other
text | How can we improve?`],
  'Household profile': ['Household profile', `single | Age group | Under 18; 18-29; 30-44; 45-59; 60 and above
single | Sex | Female; Male; Prefer not to say
single | Employment | Employed; Self-employed; Student; Unemployed; Retired
single | Household size | 1-2; 3-4; 5-6; 7 or more
yesno | Do you own your home?`],
  'Event feedback': ['Event feedback', `rating | How would you rate the event?
yesno | Would you attend again?
multi | What did you like? | Program; Food; Venue; Speakers; Activities
text | Any suggestions?`]
};
async function manage(edit) {
  await load();
  const counts = {};
  await Promise.all(surveys.map(async s => { const r = await db.from('responses').select('id', {count:'exact', head:true}).eq('survey_id', s.id); counts[s.id] = r.count || 0 }));
  const cur = surveys.find(x => x.id === edit);
  main.innerHTML = `<section><h2>${cur ? 'Edit survey' : 'New survey'}</h2>${cur ? '' : `<select id="tp"><option value="">Start from a ready-made template…</option>${Object.keys(TEMPLATES).map(k => `<option>${k}</option>`).join('')}</select>`}<input id="t" placeholder="Title" value="${esc(cur?.title)}"> <input id="l" placeholder="Location" value="${esc(cur?.location)}"> <input id="tg" type="number" min="1" placeholder="Target responses (optional)" value="${cur?.target || ''}"><textarea id="d" placeholder="Instructions">${esc(cur?.description)}</textarea>
  <p>One question per line, no limit: type | question | choice; choice<br>Types: single, multi, yesno, rating, likert, text. Up to 6 short choices. Do not use the | sign inside a question.</p>
  <textarea id="q" rows="8" placeholder="single | Preferred community service? | Healthcare; Education; Other&#10;yesno | Do you live here?">${esc(cur ? toLines(cur.questions) : '')}</textarea>
  ${cur ? `<p class="muted">${counts[cur.id]} saved response(s). Fixing a typo in a question or choice is always safe. Adding questions at the END is safe. Changing the order, type or number of choices of existing questions can mix up saved answers.</p><button id="save">Save changes</button> <button id="cancel" class="ghost">Cancel</button>` : '<button id="save">Save survey</button>'}</section>`
  + (cur ? '' : `<section><h3>Backup and restore</h3><p class="muted">Backups are made in Results (Backup everything). Restoring puts the surveys and responses from a backup file back. Items with the same ID are replaced.</p><label>Restore from a backup file (.json) <input id="rs" type="file" accept=".json,application/json"></label></section>`)
  + (cur ? '' : surveys.map(s => `<section><b>${esc(s.title)}</b> ${s.archived ? '(archived)' : ''}<br><small class="muted">${esc(s.location || '')} ${s.location ? '· ' : ''}${s.questions.length} question(s) · ${counts[s.id]} response(s)${s.target ? ` · target ${s.target}` : ''}</small>${s.target ? `<div class="progress"><i class="${counts[s.id] >= s.target ? 'done' : ''}" style="width:${Math.min(100, counts[s.id] / s.target * 100)}%"></i></div>` : '<br>'}<input type="number" value="1" min="1" max="500" aria-label="Number of sheets"> <button data-p="${s.id}">Print sheets</button> <button data-e="${s.id}">Edit</button> <button data-c="${s.id}">Duplicate</button> <button data-a="${s.id}">${s.archived ? 'Restore' : 'Archive'}</button> <button data-d="${s.id}" class="danger">Delete</button></section>`).join(''));
  if ($('#tp')) $('#tp').onchange = () => {
    const t = TEMPLATES[$('#tp').value]; if (!t) return;
    if ($('#q').value.trim() && !confirm('Replace the questions already typed here?')) return ($('#tp').value = '');
    $('#q').value = t[1]; $('#q').rows = 8; if (!$('#t').value) $('#t').value = t[0];
  };
  if ($('#rs')) $('#rs').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let d; try { d = JSON.parse(await f.text()) } catch { return alert('That is not a valid backup file.') }
    if (!Array.isArray(d.surveys) || !Array.isArray(d.responses)) return alert('That file does not look like a Survey Tally backup.');
    if (!confirm(`Restore ${d.surveys.length} survey(s) and ${d.responses.length} response(s) from this backup? Items with the same ID will be replaced.`)) return;
    if (d.surveys.length) ok(await db.from('surveys').upsert(d.surveys, {onConflict:'id'}));
    for (let i = 0; i < d.responses.length; i += 200) ok(await db.from('responses').upsert(d.responses.slice(i, i + 200), {onConflict:'sheet_id'}));
    audit('Restored backup', `${d.surveys.length} surveys, ${d.responses.length} responses (${f.name})`); toast('Backup restored'); manage();
  };
  $('#save').onclick = async () => {
    const p = parseQuestions($('#q').value);
    if (!$('#t').value.trim()) return alert('Please type a title.');
    if (p.error) return alert(p.error);
    const row = {title:$('#t').value.trim(), location:$('#l').value.trim(), description:$('#d').value, questions:p.questions};
    if ($('#tg').value || cur?.target) row.target = +$('#tg').value || null;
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
    ok(await db.from('surveys').insert({title:s.title + ' (copy)', location:s.location, description:s.description, questions:s.questions, ...(s.target ? {target:s.target} : {})}));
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
  if (!audio || SOUND.get() === 'off') return;
  tones.forEach((f,i) => { const o = audio.createOscillator(), t = audio.currentTime + i*.18; o.frequency.value = f; o.connect(audio.destination); o.start(t); o.stop(t + .15) });
  navigator.vibrate?.(150);
}
async function scan() {
  await load();
  main.innerHTML = `<section><h2>Scan a sheet</h2><p>Lay the page flat in good light, upright, with all four black squares visible.</p>
  <select id="s">${options(surveys.filter(s => !s.archived))}</select><label>Take photo <input type="file" accept="image/*" capture="environment"></label><label>From gallery <input type="file" accept="image/*"></label><button id="hand" class="ghost">Scan not working? Type the answers in by hand</button></section><div id="v"></div>`;
  $('#hand').onclick = () => { const s = surveys.find(x => x.id === $('#s').value); if (s) openEditor(s, null, $('#v'), () => toast('Saved. Ready for the next sheet.')) };
  $('#s').insertAdjacentHTML('afterend', '<label>Page (used only if the QR is not read) <input id="pg" type="number" min="1" value="1"></label>');
  main.querySelectorAll('input[type=file]').forEach(f => f.onclick = () => { audio ||= new AudioContext(); audio.resume() });
  main.querySelectorAll('input[type=file]').forEach(f => f.onchange = () => { if (f.files[0]) read(f.files[0]); f.value = '' });
}
function solve(A) {
  for (let i = 0; i < 8; i++) {
    let p = i; for (let r = i+1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i],A[p]] = [A[p],A[i]];
    for (let r = 0; r < 8; r++) if (r !== i) { const f = A[r][i] / A[i][i]; A[r] = A[r].map((v,k) => v - f * A[i][k]) }
  }
  return A.map((r,i) => r[8] / r[i]);
}
function corners(g, w, h) {
  let sum = 0; for (const v of g) sum += v;
  const t = sum / g.length * .55, seen = new Uint8Array(g.length), found = [];
  for (let s = 0; s < g.length; s++) {
    if (seen[s] || g[s] > t) continue;
    const st = [s]; seen[s] = 1;
    let n = 0, sx = 0, sy = 0, a = w, b = 0, c = h, d = 0;
    while (st.length) {
      const p = st.pop(), x = p % w, y = p / w | 0;
      n++; sx += x; sy += y; a = Math.min(a,x); b = Math.max(b,x); c = Math.min(c,y); d = Math.max(d,y);
      for (const q of [x > 0 ? p-1 : -1, x < w-1 ? p+1 : -1, p-w, p+w])
        if (q >= 0 && q < g.length && !seen[q] && g[q] <= t) { seen[q] = 1; st.push(q) }
    }
    const bw = b-a+1, bh = d-c+1;
    if (n > g.length * .0001 && n < g.length * .01 && bw/bh > .7 && bw/bh < 1.4 && n/(bw*bh) > .7) found.push([sx/n, sy/n]);
  }
  if (found.length < 4) return null;
  const pick = [[0,0],[w,0],[w,h],[0,h]].map(([x,y]) => found.reduce((m,p) => Math.hypot(p[0]-x,p[1]-y) < Math.hypot(m[0]-x,m[1]-y) ? p : m));
  return new Set(pick).size === 4 ? pick : null;
}
async function read(file, auto) {
  const img = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'), w = cv.width = img.width*k | 0, h = cv.height = img.height*k | 0;
  const cx = cv.getContext('2d'); cx.drawImage(img,0,0,w,h);
  const px = cx.getImageData(0,0,w,h), g = new Uint8Array(w*h);
  for (let i = 0; i < g.length; i++) g[i] = px.data[i*4]*.3 + px.data[i*4+1]*.59 + px.data[i*4+2]*.11;
  const code = jsQR(px.data,w,h);
  const [surveyId, sheetId, pg] = code ? code.data.split('|') : [$('#s').value, ''];
  const s = surveys.find(x => x.id === surveyId && !x.archived);
  const pts = corners(g,w,h);
  if (!s || !pts) return beep(220,180), auto || alert('Could not read the sheet. Retake it flat, sharp, with all four squares visible.'), 'fail';
  $('#s').value = s.id;
  const p = code ? +(pg || 0) : $('#pg').value - 1, base = p*10, part = s.questions.slice(base, base+10);
  if (!part.length) return alert('Wrong page number.');
  if (sheetId) {
    const old = await findSheet(sheetId);
    if (isDuplicate(old, s, base, part.length)) {
      reportDuplicate(sheetId, p, old);
      if (auto || !confirm(`Duplicate questionnaire ID ${sheetId}: this page was already saved ${when(old.created_at)}. Open it anyway to replace it?`)) return 'dup';
    }
  }
  const H = solve(MARKS.flatMap(([x,y],i) => { const [u,v] = pts[i]; return [[x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]] }));
  const at = (x,y) => { const z = H[6]*x + H[7]*y + 1; return g[Math.round((H[3]*x+H[4]*y+H[5])/z)*w + Math.round((H[0]*x+H[1]*y+H[2])/z)] ?? 255 };
  const fill = (X,Y) => {
    const around = []; for (let x = -30; x <= 30; x += 5) for (let y = -30; y <= 30; y += 5) around.push(at(X+x,Y+y));
    const paper = around.sort((a,b) => a-b)[around.length*.85 | 0];
    let n = 0, dark = 0;
    for (let x = -11; x <= 11; x += 2) for (let y = -11; y <= 11; y += 2) if (x*x+y*y <= 121) { n++; if (at(X+x,Y+y) < paper*.65) dark++ }
    return dark/n;
  };
  const warp = (x0,y0,W,H) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x2 = c.getContext('2d'), d = x2.createImageData(W,H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const n = (y*W+x)*4; d.data.fill(at(x0+x, y0+y), n, n+3); d.data[n+3] = 255 }
    x2.putImageData(d,0,0); return c.toDataURL();
  };
  beep(880,1320);
  $('#v').innerHTML = `<section><h2>Verify answers</h2><p id="sum"></p><button id="only">Show flagged only</button> <button id="again">Rescan</button><br><img src="${cv.toDataURL('image/jpeg',.7)}" alt="Scanned sheet"><label>Sheet ID <input id="sid" value="${esc(sheetId)}"></label></section>`
  + part.map((q,i) => {
    if (q.type === 'text') return `<section class="flag">${base+i+1}. ${esc(q.text)}<br><img data-crop="${i}" alt="Written answer from the sheet"><textarea data-q="${i}" placeholder="Check or type the written answer"></textarea></section>`;
    const f = q.choices.map((_,j) => fill(...pos(q,i,j))), marked = f.filter(v => v > .45).length;
    const unsure = f.some(v => v > .18 && v <= .45), issue = unsure ? 'Unclear mark' : !marked ? 'Unanswered' : q.type !== 'multi' && marked > 1 ? 'More than one mark' : '';
    return `<section class="${issue ? 'flag' : ''}">${base+i+1}. ${esc(q.text)} <b>${issue}</b> <small>Confidence: ${unsure || issue ? 'Low' : f.every(v => v > .6 || v < .08) ? 'High' : 'Medium'}</small><br><img src="${warp(60,322+i*100,900,46)}" alt="Answer row from the sheet">${q.choices.map((c,j) => `<label><input type="checkbox" data-q="${i}" value="${j}" ${f[j] > .45 ? 'checked' : ''}>${esc(c)} (${Math.round(f[j]*100)}% shaded)</label>`).join('')}</section>`;
  }).join('') + '<button id="ok">Confirm and save</button>';
  readText({questions:part}, at);
  const flagged = part.filter((q,i) => q.type !== 'text' && $(`input[data-q="${i}"]`).closest('section').classList.contains('flag')).length;
  $('#sum').textContent = `${flagged} marked question(s) need checking. Also check all written answers.`;
  let only = false;
  $('#only').onclick = () => {
    only = !only; $('#only').textContent = only ? 'Show all' : 'Show flagged only';
    document.querySelectorAll('#v section').forEach((el,i) => el.hidden = only && i > 0 && !el.classList.contains('flag'));
  };
  $('#again').onclick = () => { $('#v').innerHTML = ''; scrollTo(0,0) };
  const clean = () => !flagged && sheetId && !part.some(q => q.type === 'text');
  $('#ok').onclick = async () => {
    const answers = part.map((q,i) => q.type === 'text' ? $(`textarea[data-q="${i}"]`).value.trim() : [...document.querySelectorAll(`input[data-q="${i}"]:checked`)].map(x => +x.value));
    if (part.some((q,i) => !['multi','text'].includes(q.type) && answers[i].length > 1)) return alert('Keep only one answer on single-answer questions.');
    const id = $('#sid').value.trim(); if (!id) return alert('Enter the sheet ID.');
    const old = ok(await db.from('responses').select('survey_id,answers,created_at').eq('sheet_id',id).maybeSingle());
    if (old && old.survey_id !== s.id) return reportDuplicate(id, p, old), alert('Duplicate: this sheet ID belongs to another survey.');
    if (old && old.answers.slice(base, base+part.length).some(a => a != null) && !confirm(`Duplicate questionnaire ID ${id}: this page is already saved. Replace its answers?`)) return;
    const all = s.questions.map((_,i) => i >= base && i < base+part.length ? answers[i-base] : old?.answers[i] ?? null);
    if (flagged && !confirm(`${flagged} question(s) were flagged. Have you checked them?`)) return;
    $('#ok').disabled = true;
    const path = `${s.id}/${id}-p${p+1}.jpg`, blob = await new Promise(r => cv.toBlob(r,'image/jpeg',.8));
    const up = await db.storage.from('scans').upload(path, blob, {upsert:true});
    const res = up.error ? up : await db.from('responses').upsert({survey_id:s.id, sheet_id:id, answers:all, image_path:path}, {onConflict:'sheet_id'});
    if (res.error) { $('#ok').disabled = false; return alert(res.error.message) }
    beep(660,880,1100);
    $('#v').innerHTML = `<section>${all.includes(null) ? `Page ${p+1} saved. Scan page ${all.indexOf(null)/10+1 | 0} of this sheet.` : 'Complete. Scan the next sheet.'}</section>`;
    onSaved(id, p);
  };
  if (auto && clean()) { await $('#ok').onclick(); return 'saved' }
  return 'review';
}
const ocrLib = () => window.Tesseract ? Promise.resolve() : new Promise((done, fail) => {
  const e = document.createElement('script');
  e.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  e.onload = done; e.onerror = fail; document.head.append(e);
});
async function readText(s, at) {
  const jobs = s.questions.map((q,i) => {
    if (q.type !== 'text') return null;
    const top = 316 + i*100, c = document.createElement('canvas'), W = 830, h = 40;
    c.width = W*2 + 40; c.height = h*2 + 40;
    const x2 = c.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0,0,c.width,c.height);
    const v = [];
    for (let y = 0; y < h*2; y++) for (let x = 0; x < W*2; x++) v.push(at(90 + x/2, top + y/2));
    const paper = [...v].sort((a,b) => a-b)[v.length*.9 | 0];
    let dark = 0; x2.fillStyle = '#000';
    v.forEach((p,n) => { if (p < paper*.7) { dark++; x2.fillRect(20 + n % (W*2), 20 + (n / (W*2) | 0), 1, 1) } });
    $(`img[data-crop="${i}"]`).src = c.toDataURL();
    return dark / v.length > .003 ? {c, box:$(`textarea[data-q="${i}"]`)} : null;
  }).filter(Boolean);
  if (!jobs.length) return;
  const btn = $('#ok'); btn.disabled = true; btn.textContent = 'Reading written answers…';
  try {
    await ocrLib();
    const w = await Tesseract.createWorker('eng');
    await w.setParameters({tessedit_pageseg_mode:'7'});
    for (const j of jobs) { const {data} = await w.recognize(j.c); if (!j.box.value) j.box.value = data.text.trim() }
    await w.terminate();
  } catch { alert('Could not read the written answers. Please type them.') }
  btn.disabled = false; btn.textContent = 'Confirm and save';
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
    ${isNew ? '' : `<div id="ex"><label><input type="checkbox" id="eflag" ${r.flagged ? 'checked' : ''}>Flag this response for review</label><label>Note <textarea id="enote" rows="2" placeholder="Optional note, for example: handwriting unclear">${esc(r.note)}</textarea></label></div>`}
    <div class="row">${mode === 'edit' ? '<button id="esave">Save</button>' : ''}<button id="ecancel" class="ghost">${mode === 'edit' ? 'Cancel' : 'Close'}</button></div></section>`;
  if (mode === 'view') $$('#ef input,#ef textarea,#ex input,#ex textarea').forEach(e => e.disabled = true);
  host.scrollIntoView({behavior:'smooth', block:'start'});
  $('#ecancel').onclick = () => { host.innerHTML = '' };
  if (r && role === 'admin') db.from('audit_log').select('*').ilike('detail', `%sheet ${r.sheet_id}%`).order('created_at', {ascending:false}).limit(10).then(h => {
    if (h.error || !h.data?.length || !$('#ex')) return;
    $('#ex').insertAdjacentHTML('afterend', `<details><summary>History (${h.data.length})</summary>${h.data.map(a => `<div class="log"><b>${esc(a.action)}</b> <small class="muted">${esc(a.actor_email || '')} · ${when(a.created_at)}</small><pre>${esc((a.detail || '').split('\n').slice(1).join('\n'))}</pre></div>`).join('')}</details>`);
  });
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
        const d = diffText(sv, old, answers), extra = {}, note = $('#enote').value.trim();
        if ($('#eflag').checked !== !!r.flagged) extra.flagged = $('#eflag').checked;
        if (note !== (r.note || '')) extra.note = note || null;
        if (!d && !Object.keys(extra).length) { toast('No changes to save'); return }
        const upd = ok(await db.from('responses').update({answers, ...extra}).eq('id', r.id).select());
        if (!upd.length) return alert('Not allowed. Only an admin can edit saved answers.');
        audit('Edited response', `${sv.title} / sheet ${r.sheet_id}\n${[d, 'flagged' in extra ? (extra.flagged ? 'Flagged for review' : 'Flag removed') : '', 'note' in extra ? `Note: ${extra.note || '(removed)'}` : ''].filter(Boolean).join('\n')}`); toast('Saved');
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
const COLORS = ['#1746a2','#e07a1f','#2a9d6f','#c2415b','#7c5cc4','#8a8f98'];
function donut(t) {
  let at = 0;
  const stops = t.lines.map((l,i) => { const from = at; at += t.votes ? l.Votes / t.votes * 100 : 0; return `${COLORS[i]} ${from}% ${at}%` });
  return `<section><b>${t.n}. ${esc(t.q.text)}</b><div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-top:8px"><div role="img" aria-label="Doughnut chart" style="width:140px;height:140px;border-radius:50%;background:${t.votes ? `conic-gradient(${stops})` : '#dde2ea'};-webkit-mask:radial-gradient(circle,#0000 38%,#000 39%);mask:radial-gradient(circle,#0000 38%,#000 39%)"></div>
  <div>${t.lines.map((l,i) => `<div><span style="color:${COLORS[i]}">&#9632;</span> ${esc(l.Answer)}: ${l.Votes} (${l.Percentage}%)</div>`).join('')}<small class="muted">Unanswered: ${t.none}${t.avg ? `, average: ${t.avg}` : ''}</small></div></div></section>`;
}
const STOP = new Set('the a an and or of to in is it i we you he she they for on at with as are was be this that my our not no yes have has had but'.split(' '));
function topWords(list) {
  const n = {}; list.join(' ').toLowerCase().match(/[\p{L}']{3,}/gu)?.forEach(w => { if (!STOP.has(w)) n[w] = (n[w] || 0) + 1 });
  return Object.entries(n).sort((a,b) => b[1] - a[1]).slice(0, 12);
}

/* ---------- Results ---------- */
async function results() {
  await load();
  let rows = [], sv, tab = 'sum', pg = 0, cmp = [0, 1], sel = new Set(), flt = 'all', lastQ = '', srt = 'new', chart = 'bars', af = null;
  main.innerHTML = `<section><h2>Results</h2><select id="s">${options(surveys)}</select>
  <div class="chips" id="qd">${[['today','Today'],['7','Last 7 days'],['30','Last 30 days'],['all','All time']].map(([k,v]) => `<button data-q="${k}">${v}</button>`).join('')}</div>
  <div class="row"><label>From <input type="date" id="f"></label><label>To <input type="date" id="t"></label></div>
  <div class="row"><select id="fq" aria-label="Filter by answer"></select><select id="fa" aria-label="Answer" hidden></select></div><small class="muted" id="fc"></small>
  <div class="row"><button id="x">Export to Excel</button><button id="csv">Export CSV</button>${role === 'admin' ? '<button id="bk">Backup everything (JSON)</button>' : ''}${canScan() ? '<button id="add" class="ghost">+ Type in a response</button>' : ''}<button id="rf2" class="ghost">Refresh</button><button id="sh" class="ghost">Share summary</button><button id="pr" class="ghost">Print report</button></div></section>
  <div class="tabs">${[['sum','Summary'],['list','Responses'],['cmp','Compare']].map(([k,v]) => `<button data-t="${k}">${v}</button>`).join('')}</div><div id="ed"></div><div id="r"></div>`;
  const view = () => rows.filter(r => (!$('#f').value || day(r.created_at) >= $('#f').value) && (!$('#t').value || day(r.created_at) <= $('#t').value) && (!af || r.answers[af.q]?.includes?.(af.a)));
  const fillFilter = () => {
    af = null; $('#fa').hidden = true;
    $('#fq').innerHTML = '<option value="">No answer filter</option>' + (sv?.questions || []).map((q,i) => q.type === 'text' ? '' : `<option value="${i}">Only people who answered Q${i+1}: ${esc(q.text.slice(0, 40))}</option>`).join('');
  };
  const reload = async () => { const was = sv; sv = surveys.find(x => x.id === $('#s').value); if (sv !== was && !(was && sv && was.id === sv.id)) fillFilter(); rows = sv ? await allResponses(sv.id) : []; sel = new Set([...sel].filter(id => rows.some(r => r.id === id))); draw() };
  const draw = () => {
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    if (!sv) return $('#r').innerHTML = '<section>No surveys yet.</section>';
    const list = view(); $('#fc').textContent = af || $('#f').value || $('#t').value ? `Showing ${list.length} of ${rows.length} response(s) with the filters above.` : '';
    $('#r').innerHTML = tab === 'sum' ? summary(list) : tab === 'list' ? responsesTab(list) : compareTab(list);
  };
  const summary = list => {
    const t = tally(sv, list), done = list.filter(r => !r.answers.includes(null)).length, fl = list.filter(r => r.flagged).length;
    const worst = t.map(x => ({n:x.n, q:x.q.text, pct:list.length ? Math.round(x.none / list.length * 100) : 0})).filter(x => x.pct >= 20).sort((a,b) => b.pct - a.pct).slice(0, 3);
    const cards = [['Respondents', list.length, 'users'], ['Complete', done, 'check'], ['Partly scanned', list.length - done, 'alert'], ...(fl ? [['Flagged', fl, 'flag']] : [])];
    return `<div class="stats n${cards.length}">${cards.map(([k,v,i]) => `<section><span class="ico">${ic(i, 22)}</span><b>${v}</b><span class="l">${k}</span></section>`).join('')}</div>`
    + (worst.length ? `<section class="flag"><h3>${ic('alert')} Check these questions</h3><p class="muted">Many people left these blank. The paper may be hard to read, or the question unclear.</p>${worst.map(x => `<div>${x.n}. ${esc(x.q)} <span class="chip warn">${x.pct}% blank</span></div>`).join('')}</section>` : '')
    + (list.length ? '' : `<section class="empty">${ic('inbox', 40)}No responses for this survey${$('#f').value || $('#t').value ? ' in these dates' : ' yet'}.</section>`)
    + `<div class="chips">${[['bars','Bars'],['pie','Doughnut']].map(([k,v]) => `<button data-ch="${k}" class="${chart === k ? 'on' : ''}">${v}</button>`).join('')}</div>`
    + t.map(x => { const mx = Math.max(0, ...x.lines.map(y => y.Votes)); if (chart === 'pie' && x.q.type !== 'text') return donut(x); return `<section><b>${x.n}. ${esc(x.q.text)}</b>${x.lines.map(l => `<div>${esc(l.Answer)}: ${l.Votes} (${l.Percentage}%)${mx && l.Votes === mx && x.q.type !== 'multi' ? ' <span class="chip ok">Top</span>' : ''}<div class="bar ${mx && l.Votes === mx ? 'top' : ''}" style="width:${l.Percentage}%"></div></div>`).join('')}<small>Unanswered: ${x.none}${x.avg ? `, average: ${x.avg}` : ''}${x.q.type === 'multi' ? `, multiple answers: ${x.multiple}` : ''}</small>
      ${x.texts.length ? `<p class="muted">Common words: ${topWords(x.texts).map(([w,n]) => `${esc(w)} (${n})`).join(', ') || '—'}</p><details><summary>${x.texts.length} written answer(s)</summary>${x.texts.map(v => `<p>${esc(v)}</p>`).join('')}</details>` : ''}</section>` }).join('');
  };
  const responsesTab = list => {
    const f = ($('#rq')?.value ?? lastQ).trim().toLowerCase(); lastQ = f;
    const hay = r => r.sheet_id.toLowerCase() + ' ' + sv.questions.map((q,i) => { const a = r.answers[i]; return a == null ? '' : q.type === 'text' ? String(a) : a.map(j => q.choices[j]).join(' ') }).join(' ').toLowerCase();
    const m = list.filter(r => (!f || hay(r).includes(f)) && (flt === 'all' || (flt === 'flagged' ? r.flagged : flt === 'partial' ? r.answers.includes(null) : !r.answers.includes(null))));
    if (srt === 'new') m.reverse(); else if (srt === 'sheet') m.sort((a,b) => a.sheet_id.localeCompare(b.sheet_id, undefined, {numeric:true}));
    const pages = Math.max(1, Math.ceil(m.length / 25)); pg = Math.min(pg, pages - 1);
    const vis = m.slice(pg*25, pg*25 + 25), admin = role === 'admin';
    return `<section><div class="row"><input id="rq" placeholder="Search sheet ID or answer" value="${esc(f)}"><select id="rs2" aria-label="Sort">${[['new','Newest first'],['old','Oldest first'],['sheet','Sheet ID']].map(([v,t]) => `<option value="${v}" ${v === srt ? 'selected' : ''}>${t}</option>`).join('')}</select><select id="rf" aria-label="Show">${[['all','All'],['complete','Complete'],['partial','Partly scanned'],['flagged','Flagged']].map(([v,t]) => `<option value="${v}" ${v === flt ? 'selected' : ''}>${t}</option>`).join('')}</select><small class="muted">${m.length} response(s)</small></div>
    ${vis.length ? `<div class="tbl"><table><tr><th><input type="checkbox" id="sa" aria-label="Select all on this page" ${vis.every(r => sel.has(r.id)) ? 'checked' : ''}></th><th>Sheet</th><th>Saved</th><th>Status</th><th>First answers</th><th></th></tr>${vis.map(r => `<tr class="${sel.has(r.id) ? 'sel' : ''}"><td><input type="checkbox" data-k="${r.id}" ${sel.has(r.id) ? 'checked' : ''} aria-label="Select"></td><td>${esc(r.sheet_id)}</td><td>${when(r.created_at)}</td><td><span class="chip ${r.answers.includes(null) ? 'warn' : 'ok'}">${r.answers.includes(null) ? 'Partly scanned' : 'Complete'}</span>${r.flagged ? ' <span class="chip bad">Flagged</span>' : ''}${r.note ? ` <span title="${esc(r.note)}">${ic('note', 16)}</span>` : ''}</td><td class="clip">${sv.questions.slice(0,2).map((q,i) => esc(show(q, r.answers[i]))).join(' · ')}</td>
      <td><button data-o="${r.id}" class="${admin ? '' : 'ghost'}">${admin ? 'Edit' : 'View'}</button>${admin ? ` <button data-del="${r.id}" class="danger">Delete</button>` : ''}</td></tr>`).join('')}</table></div>` : `<div class="empty">${ic('inbox', 40)}No responses here.</div>`}
    <div class="row"><button data-pg="-1" ${pg ? '' : 'disabled'}>Previous</button><span>Page ${pg+1} of ${pages}</span><button data-pg="1" ${pg < pages-1 ? '' : 'disabled'}>Next</button></div></section>
    ${sel.size ? `<div class="sticky-bar"><b>${sel.size} selected</b><button data-bulk="csv" class="ghost">Export CSV</button>${canScan() ? '<button data-bulk="flag" class="ghost">Flag</button>' : ''}${admin ? '<button data-bulk="del" class="danger">Delete</button>' : ''}<button data-bulk="clear" class="ghost">Close</button></div>` : ''}`;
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
  $('#s').onchange = () => { $('#ed').innerHTML = ''; pg = 0; sel.clear(); reload() };
  ['f','t'].forEach(id => $('#' + id).onchange = () => { pg = 0; draw() });
  $('#r').oninput = e => { if (e.target.id === 'rq') { pg = 0; draw(); const q = $('#rq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length) } };
  $('#r').onchange = e => {
    const t = e.target;
    if (t.id === 'c1') cmp[0] = +t.value; if (t.id === 'c2') cmp[1] = +t.value;
    if (t.id === 'rf') { flt = t.value; pg = 0 }
    if (t.id === 'rs2') { srt = t.value; pg = 0 }
    if (t.dataset.k) t.checked ? sel.add(t.dataset.k) : sel.delete(t.dataset.k);
    if (t.id === 'sa') $$('[data-k]').forEach(c => t.checked ? sel.add(c.dataset.k) : sel.delete(c.dataset.k));
    if (/^c[12]$|^rf$|^rs2$|^sa$/.test(t.id) || t.dataset.k) draw();
  };
  const undoable = (what, removed) => toast(what, ['Undo', async () => {
    ok(await db.from('responses').insert(removed)); audit('Restored deleted response(s)', removed.map(r => r.sheet_id).join(', ')); toast('Restored'); reload();
  }]);
  $('#r').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pg) { pg += +b.dataset.pg; draw(); return scrollTo(0,0) }
    if (b.dataset.ch) { chart = b.dataset.ch; return draw() }
    if (b.dataset.bulk) {
      const picked = rows.filter(r => sel.has(r.id)), ids = picked.map(r => r.id), what = b.dataset.bulk;
      if (what === 'clear') { sel.clear(); return draw() }
      if (what === 'csv') return csv(sv, picked);
      if (what === 'flag') {
        ok(await db.from('responses').update({flagged:true}).in('id', ids).select());
        audit('Flagged responses', picked.map(r => r.sheet_id).join(', ')); toast(`${ids.length} flagged`); sel.clear(); return reload();
      }
      if (!confirm(`Delete ${ids.length} selected response(s)? You can undo right after.`)) return;
      ok(await db.from('responses').delete().in('id', ids));
      audit('Deleted responses', `${sv.title}\n${picked.map(r => r.sheet_id).join(', ')}`); sel.clear(); undoable(`${ids.length} deleted`, picked); return reload();
    }
    const r = rows.find(x => x.id === (b.dataset.o || b.dataset.del)); if (!r) return;
    if (b.dataset.o) return openEditor(sv, r, $('#ed'), reload, role === 'admin' ? 'edit' : 'view');
    if (!confirm(`Delete the response for sheet ${r.sheet_id}?`)) return;
    ok(await db.from('responses').delete().eq('id', r.id));
    audit('Deleted response', `${sv.title} / sheet ${r.sheet_id}\n${sv.questions.map((q,i) => `Q${i+1}: ${show(q, r.answers[i])}`).join('\n')}`);
    undoable('Deleted', [r]); reload();
  };
  $('#qd').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const k = b.dataset.q, d = new Date();
    $('#t').value = k === 'all' ? '' : day(d); if (k === '7' || k === '30') d.setDate(d.getDate() - (+k - 1));
    $('#f').value = k === 'all' ? '' : day(d); pg = 0; draw();
  };
  $('#fq').onchange = () => {
    const i = $('#fq').value; pg = 0;
    if (i === '') { af = null; $('#fa').hidden = true; return draw() }
    const q = sv.questions[+i]; $('#fa').innerHTML = q.choices.map((c,j) => `<option value="${j}">${esc(c)}</option>`).join(''); $('#fa').hidden = false; af = {q:+i, a:0}; draw();
  };
  $('#fa').onchange = () => { af.a = +$('#fa').value; pg = 0; draw() };
  $('#rf2').onclick = async () => { await reload(); toast('Updated') };
  $('#sh').onclick = () => sv && shareText(sv.title, summaryText(sv, view()));
  $('#pr').onclick = () => {
    if (!sv) return;
    if (window.Capacitor?.isNativePlatform()) return alert('Printing works from a computer. On the phone, use Share summary or Export.');
    const list = view(), t = tally(sv, list);
    $('#print').innerHTML = `<div class="report"><h2>${esc(sv.title)}</h2><p>${esc(sv.location || '')}<br>${list.length} respondent(s) · ${when(new Date())}</p>${t.map(x => `<h3>${x.n}. ${esc(x.q.text)}</h3>${x.q.type === 'text' ? `<p>${x.texts.length} written answer(s)</p>` : x.lines.map(l => `<div>${esc(l.Answer)}: ${l.Votes} (${l.Percentage}%)<div class="bar" style="width:${l.Percentage}%"></div></div>`).join('')}`).join('')}</div>`;
    setTimeout(() => print(), 200);
  };
  $('#x').onclick = () => sv && excel(sv, view(), tally(sv, view()));
  $('#csv').onclick = () => sv && csv(sv, view());
  if ($('#bk')) $('#bk').onclick = async () => {
    const rs = await allResponses(); audit('Downloaded backup', `${surveys.length} surveys, ${rs.length} responses`);
    saveFile(`survey-backup-${day(new Date())}.json`, JSON.stringify({exported:new Date().toISOString(), surveys, responses:rs}, null, 1), 'application/json');
  };
  if ($('#add')) $('#add').onclick = () => sv && openEditor(sv, null, $('#ed'), reload);
  reload();
}
function summaryText(s, list) {
  return `${s.title}\n${list.length} respondent(s), ${when(new Date())}\n\n` + tally(s, list).map(x => `${x.n}. ${x.q.text}\n` + (x.q.type === 'text' ? `   ${x.texts.length} written answer(s)` : x.lines.map(l => `   ${l.Answer}: ${l.Votes} (${l.Percentage}%)`).join('\n'))).join('\n\n');
}
async function shareText(title, text) {
  try {
    const C = window.Capacitor;
    if (C?.isNativePlatform()) return await C.Plugins.Share.share({title, text});
    if (navigator.share) return await navigator.share({title, text});
    await navigator.clipboard.writeText(text); toast('Summary copied. Paste it anywhere.');
  } catch (e) { if (e?.name !== 'AbortError') alert('Could not share: ' + (e.message || e)) }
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
  add('Tally Summary', [['No.','Question','Answer','Votes','Percentage'], ...t.flatMap(x => x.lines.map(l => [x.n, x.q.text, l.Answer, l.Votes, l.Percentage]))]);
  add('Overall', [['Item','Value'], ['Total respondents', rows.length], ['Total votes', t.reduce((a,x) => a + x.votes, 0)], ['Unanswered', t.reduce((a,x) => a + x.none, 0)]]);
  t.forEach(x => add('Q' + x.n, [[x.q.text,'Votes','Percentage'], ...(x.q.type === 'text' ? x.texts.map(v => [v]) : x.lines.map(l => [l.Answer, l.Votes, l.Percentage])), ['TOTAL VOTES', x.votes], ['Unanswered', x.none]]));
  const name = 'survey-results.xlsx';
  if (!window.Capacitor?.isNativePlatform()) return XLSX.writeFile(wb, name);
  saveFile(name, XLSX.write(wb, {bookType:'xlsx', type:'base64'}), 'application/octet-stream', true);
}
