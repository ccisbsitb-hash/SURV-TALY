/* ---------- v19: 50 more features ----------
   Loaded LAST and starts the app. No database update needed: everything uses the existing tables,
   and the extras that only help one person (notes, tags, starred quotes, to-do list) stay on the device. */

APP_VERSION = 19;
Object.assign(UI, {
  note:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  tag:'<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  fire:'<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 2-5 5-5 8 0 4 3 7 7 7z"/>',
  trophy:'<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
  dice:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/><circle cx="8.5" cy="15.5" r="1"/>',
  calc:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/>',
  dl:'<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  ul:'<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
  quote:'<path d="M7 7h4v4c0 3-2 5-4 6M15 7h4v4c0 3-2 5-4 6"/>',
  grid:'<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  top:'<path d="M12 19V5M5 12l7-7 7 7"/>'
});

/* ----- small helpers ----- */
const LS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
const setLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };
const DEVICE_KEYS = ['pins', 'views', 'qlib', 'notes19', 'tags19', 'quotes19', 'recent19', 'todo19', 'lookups19', 'missingForm', 'annHide'];
const svTitle = id => surveys.find(s => s.id === id)?.title || '';
const tsv = rows => rows.map(r => r.map(v => String(v ?? '').replace(/[\t\n\r]+/g, ' ')).join('\t')).join('\n');
const fmtDay = d => { d = new Date(d); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` };
const daysAgo = n => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d };
const printHtml = html => {
  if (window.Capacitor?.isNativePlatform()) return alert('Print from a computer, or take screenshots.');
  $('#print').innerHTML = html; setTimeout(() => print(), 200);
};
const noMotion = () => !pref('motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ===== 1. Message history: every message the app showed, for when one disappeared too fast ===== */
const toastLog = [];
const baseToast19 = toast;
toast = function (msg, kind) { toastLog.unshift({msg:String(msg), kind:kind || 'ok', at:new Date()}); toastLog.length = Math.min(toastLog.length, 40); return baseToast19(msg, kind) };
function messageHistory() {
  modal('Recent messages', toastLog.length ? `<ul class="mlog">${toastLog.map(t => `<li class="${esc(t.kind)}"><span>${esc(t.msg)}</span><small class="muted">${ago(t.at)}</small></li>`).join('')}</ul>` : `<div class="empty">${svgI('bell')}<p>No messages yet in this session.</p></div>`);
}

/* ===== 2. Back to top button on long pages ===== */
document.body.insertAdjacentHTML('beforeend', `<button class="totop" id="totop" title="Back to top" aria-label="Back to top" hidden>${svgI('top')}</button>`);
addEventListener('scroll', () => { $('#totop').hidden = scrollY < 700 }, {passive:true});
$('#totop').onclick = () => scrollTo({top:0, behavior:noMotion() ? 'auto' : 'smooth'});

/* ===== 3. Text size shortcuts: Alt + and Alt − (also in Ctrl+K) ===== */
const SIZES = ['normal', 'large', 'xl'];
function textSize(step) {
  const i = Math.max(0, Math.min(2, SIZES.indexOf(pref('size')) + step));
  setPref('size', SIZES[i]); toast(['Normal text', 'Large text', 'Extra large text'][i], 'info');
}
document.addEventListener('keydown', e => {
  if (!e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === '=' || e.key === '+') { e.preventDefault(); textSize(1) }
  if (e.key === '-' || e.key === '_') { e.preventDefault(); textSize(-1) }
});

/* ===== 4. Sample size calculator ===== */
function sampleSize() {
  const m = modal('How many people should we ask?', `<p class="muted"><small>Works out how many answers you need so the results represent the whole community. Use the number of households if you ask one person per house.</small></p>
    <div class="row"><label>People or households in the area <input id="ssN" type="number" min="1" max="10000000" placeholder="e.g. 1250" autofocus></label></div>
    <div class="row"><label>Margin of error <select id="ssE"><option value="3">±3% (very exact)</option><option value="5" selected>±5% (usual)</option><option value="7">±7%</option><option value="10">±10% (rough)</option></select></label>
    <label>Confidence <select id="ssZ"><option value="1.645">90%</option><option value="1.96" selected>95% (usual)</option><option value="2.576">99%</option></select></label></div>
    <div id="ssOut" class="ssout" aria-live="polite"></div>`);
  const calc = () => {
    const N = Math.floor(+$('#ssN').value), e = +$('#ssE').value / 100, z = +$('#ssZ').value;
    if (!(N >= 1)) return $('#ssOut').innerHTML = '<p class="muted">Type how many people or households live in the area.</p>';
    const n0 = z * z * .25 / (e * e), n = Math.ceil(n0 / (1 + (n0 - 1) / N));
    $('#ssOut').innerHTML = `<b>${n.toLocaleString()}</b><span>answers needed${n >= N ? ' (ask everyone)' : ` · ${pct(n, N)}% of ${N.toLocaleString()}`}</span><small class="muted">Add about 10% more (${Math.ceil(n * 1.1).toLocaleString()}) in case some sheets cannot be used.</small>`;
  };
  m.querySelectorAll('input,select').forEach(x => x.oninput = calc); calc();
}

/* ===== 5. Random household picker (simple random or every k-th house) ===== */
function housePicker() {
  const m = modal('Pick households at random', `<p class="muted"><small>Fair sampling: number the houses on your list or map from 1, then let the app choose which to visit.</small></p>
    <div class="row"><label>Houses on the list <input id="hpN" type="number" min="1" max="100000" placeholder="e.g. 480" autofocus></label><label>How many to visit <input id="hpK" type="number" min="1" max="5000" placeholder="e.g. 120"></label></div>
    <div class="row"><label>Method <select id="hpM"><option value="rand">Simple random</option><option value="sys">Every k-th house (random start)</option></select></label><button id="hpGo">${svgI('dice')}Pick</button></div>
    <div id="hpOut" aria-live="polite"></div>`);
  $('#hpGo').onclick = () => {
    const N = Math.floor(+$('#hpN').value), K = Math.floor(+$('#hpK').value);
    if (!(N >= 1) || !(K >= 1)) return toast('Type both numbers first', 'info');
    if (K > N) return toast('You cannot visit more houses than are on the list', 'bad');
    let list;
    if ($('#hpM').value === 'sys') { const step = N / K, start = Math.random() * step; list = Array.from({length:K}, (_, i) => Math.floor(start + i * step) + 1) }
    else { const a = Array.from({length:N}, (_, i) => i + 1); for (let i = 0; i < K; i++) { const j = i + Math.floor(Math.random() * (N - i)); [a[i], a[j]] = [a[j], a[i]] } list = a.slice(0, K).sort((x, y) => x - y) }
    $('#hpOut').innerHTML = `<p><b>${K}</b> house(s) out of ${N}${$('#hpM').value === 'sys' ? `, about every ${(N / K).toFixed(1)}` : ''}:</p><div class="hplist">${list.map(n => `<span>${n}</span>`).join('')}</div>
      <div class="row"><button class="ghost" id="hpCopy">${svgI('copy')}Copy</button><button class="ghost" id="hpPrint">${svgI('print')}Print</button></div>`;
    $('#hpCopy').onclick = async () => toast(await copyText(`Houses to visit (${K} of ${N}): ${list.join(', ')}`) ? 'List copied' : 'Could not copy');
    $('#hpPrint').onclick = () => { m.close(); printHtml(`<div class="report"><h1>Houses to visit</h1><p class="rsub">${esc(orgName())} · ${K} of ${N} · ${when(new Date())}</p><div class="hplist print">${list.map(n => `<span>☐ ${n}</span>`).join('')}</div></div>`) };
  };
}

/* ===== 6. Help and questions ===== */
const FAQ = [
  ['How do I print sheets with numbers?', 'Surveys > the survey > Print sheets. Tick "Number the sheets" and type a prefix such as Purok1-. Each sheet gets its own ID and QR code.'],
  ['A sheet would not scan. What now?', 'Lay it flat in good light with all four corner boxes showing. If it still fails, use Results > Type in a response to type the answers by hand.'],
  ['I scanned without internet. Are the sheets lost?', 'No. They wait on this phone in the outbox and are sent when the internet is back. The top bar shows how many are waiting.'],
  ['Which sheets have not been scanned yet?', 'Verify > "Which numbered sheets are missing?". Type the prefix and the numbers you printed.'],
  ['How do I share the survey online?', 'Surveys > the survey > Share. Send the link or show the QR code. Turn on "Live results" to let people see the totals.'],
  ['How many people should we ask?', 'Open Tools > Sample size on the Dashboard. For most barangays, about 300 to 400 households gives results within ±5%.'],
  ['Can I see answers of one group only?', 'Results > Dates and filters > "Only people who answered". Or open the Groups tab to compare every group at once.'],
  ['How do I show results at a meeting?', 'Results > Present. Use the arrow keys or swipe, and Auto to let it play by itself.'],
  ['Someone left. How do I remove their access?', 'An admin opens Users and changes their role to Viewer. They can also use Account > Sign out on all devices on their own account.'],
  ['How do I move my settings to a new phone?', 'Settings > This device > Export my device data, then Import on the new phone. Pins, saved views, notes and your question library move with it.'],
  ['What do the scores mean?', 'Results > Scores turns each rating and agree/disagree question into a 0 to 100 score: 0 if everyone chose the lowest answer, 100 if everyone chose the highest. 75 or more is Good, 50 to 74 Fair, below 50 Needs work.'],
  ['Where is the backup?', 'Admins: Results > Export and tools > Backup everything. Keep the file somewhere safe; Restore can bring it back.']
];
function helpCenter() {
  modal('Help', `<label class="searchbox">${svgI('search')}<input id="hq" placeholder="Search the help" aria-label="Search the help" autofocus></label><div id="hl" class="faq"></div>
    <p class="muted"><small>More: press <b>?</b> for keyboard shortcuts, or Ctrl+K to find any page or survey.</small></p>`);
  const draw = () => { const f = $('#hq').value.trim().toLowerCase(), L = FAQ.filter(([q, a]) => (q + ' ' + a).toLowerCase().includes(f));
    $('#hl').innerHTML = L.map(([q, a]) => `<details ${f ? 'open' : ''}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('') || `<div class="empty">${svgI('help')}<p>Nothing matches. Ask your admin.</p></div>` };
  $('#hq').oninput = draw; draw();
}

/* ===== Dashboard: 7. activity calendar, 8. streak, 9. top encoders, 10. quiet surveys, 11. continue where you left off,
         12. tip of the day, 13. today's report, 14. this week's report, 15. to-do list, 16. tools card, 17. confetti ===== */
const TIPS = [
  'Press Ctrl+K (or the search button) to jump to any page or survey.',
  'Star a survey to keep it at the top of every list.',
  'Results > Present shows the results in big print for barangay meetings.',
  'Scan in good light with the whole sheet showing: it reads faster.',
  'Save your favourite Results filters as a view, so they are one tap away.',
  'Verify > Missing sheets tells you which numbered sheets were never scanned.',
  'Results > Scores ranks services from best to worst at a glance.',
  'Use Alt + and Alt − to make the text bigger or smaller.',
  'Results > Comments lets you search every written answer and star the best quotes.',
  'Tools > Household picker chooses houses at random so the survey is fair.'
];
const streakOf = rows => {
  const days = new Set(rows.map(r => day(r.created_at))); let n = 0, d = daysAgo(0);
  if (!days.has(day(d))) d = daysAgo(1);                         // today not started yet: count from yesterday
  while (days.has(day(d))) { n++; d.setDate(d.getDate() - 1) }
  return n;
};
function reportText(all, from, label) {
  const R = all.filter(r => new Date(r.created_at) >= from), by = {};
  R.forEach(r => by[r.survey_id] = (by[r.survey_id] || 0) + 1);
  const lines = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id, n]) => { const s = surveys.find(x => x.id === id), tot = all.filter(r => r.survey_id === id).length;
    return `- ${s?.title || 'Deleted survey'}: ${n}${s?.target ? ` (total ${tot} of ${s.target}, ${pct(tot, s.target)}%)` : ` (total ${tot})`}` });
  const online = R.filter(r => r.source === 'online').length;
  return `${orgName()}: ${label}, ${fmtDay(new Date())}\n${R.length} answer sheet(s) saved\n${lines.join('\n')}${R.length ? `\nPaper ${R.length - online} · Online ${online}` : ''}`;
}
async function teamNames() {
  try { const r = await db.from('profiles').select('id,email'); return Object.fromEntries((r.data || []).map(p => [p.id, p.email])) } catch { return {} }
}
function confetti() {
  if (noMotion()) return;
  const c = document.createElement('div'); c.className = 'confetti'; c.setAttribute('aria-hidden', 'true');
  c.innerHTML = Array.from({length:60}, (_, i) => `<i style="left:${Math.random() * 100}%;background:var(--c${i % 6 + 1});animation-delay:${Math.random() * .6}s;--dx:${(Math.random() - .5) * 160}px;--r:${Math.random() * 720}deg"></i>`).join('');
  document.body.append(c); setTimeout(() => c.remove(), 3200);
}
const baseDashboard19 = dashboard;
dashboard = async function () {
  await baseDashboard19();
  const all = window.dashAll || []; if (!$('.hero2')) return;
  // 7. Activity calendar: last 12 weeks, one square per day
  const start = daysAgo(83 + daysAgo(0).getDay()), cnt = {}; all.forEach(r => { const k = day(r.created_at); cnt[k] = (cnt[k] || 0) + 1 });
  const cells = []; for (let d = new Date(start); d <= daysAgo(0); d.setDate(d.getDate() + 1)) cells.push([day(d), cnt[day(d)] || 0, new Date(d)]);
  const peak = Math.max(1, ...cells.map(c => c[1])), lvl = n => n ? Math.min(4, Math.ceil(n / peak * 4)) : 0, active = cells.filter(c => c[1]).length;
  // 8. Streak, 9. Top encoders this week
  const streak = streakOf(all), week = all.filter(r => new Date(r.created_at) >= daysAgo(6)), byU = {};
  week.forEach(r => { if (r.verified_by) byU[r.verified_by] = (byU[r.verified_by] || 0) + 1 });
  const names = Object.keys(byU).length ? await teamNames() : {}, top = Object.entries(byU).sort((a, b) => b[1] - a[1]).slice(0, 5), topMax = Math.max(1, ...top.map(t => t[1]));
  // 10. Quiet surveys: active surveys with no new answer for 7+ days
  const last = {}; all.forEach(r => { if (!last[r.survey_id] || r.created_at > last[r.survey_id]) last[r.survey_id] = r.created_at });
  const quiet = surveys.filter(s => !s.archived && last[s.id] && new Date(last[s.id]) < daysAgo(7) && !(s.target && all.filter(r => r.survey_id === s.id).length >= s.target));
  // 11. Continue where you left off
  const recent = LS('recent19', []).filter(id => surveys.some(s => s.id === id)).slice(0, 3);
  const tip = TIPS[Math.floor(Date.now() / 864e5) % TIPS.length], todo = LS('todo19', []);
  main.insertAdjacentHTML('beforeend', `<div class="d19">
    <section class="cal19"><div class="sec-head"><h3>${svgI('cal')}Last 12 weeks</h3><span class="muted"><small>${active} day(s) with answers</small></span></div>
      <div class="calgrid" role="img" aria-label="Answers per day for the last 12 weeks">${cells.map(([k, n, d]) => `<i class="l${lvl(n)}" data-v="${n} answer(s)" data-l="${d.getDate()} ${MON[d.getMonth()]}"></i>`).join('')}</div>
      <div class="callegend muted"><small>Less</small>${[0, 1, 2, 3, 4].map(l => `<i class="l${l}"></i>`).join('')}<small>More</small></div>
      <details><summary class="muted"><small>Show as table</small></summary><div class="tbl"><table><tr><th>Day</th><th>Answers</th></tr>${cells.filter(c => c[1]).reverse().map(([k, n]) => `<tr><td>${k}</td><td>${n}</td></tr>`).join('')}</table></div></details></section>
    <section class="streak"><div class="streak-n">${svgI('fire')}<b>${streak}</b></div><div><b>${streak === 1 ? 'day' : 'days'} in a row</b><p class="muted"><small>${streak ? 'with at least one sheet saved. Keep it going!' : 'No sheet saved today or yesterday yet.'}</small></p></div></section>
    <section><div class="sec-head"><h3>${svgI('trophy')}Top this week</h3></div>${top.length ? `<ol class="lead">${top.map(([id, n], i) => `<li><span class="av">${esc(initials(names[id] || (id === me.id ? me.email : '?')))}</span><span class="lead-n">${id === me.id ? 'You' : esc(nameOf(names[id]) || 'Team member')}</span><span class="lead-b"><i style="width:${n / topMax * 100}%"></i></span><b>${n}</b></li>`).join('')}</ol>` : '<p class="muted">No scanned or checked sheets in the last 7 days.</p>'}</section>
    ${quiet.length ? `<section class="flag notice"><div class="notice-i">${svgI('warn')}</div><div><b>Needs attention</b><p class="muted"><small>No new answers for a week:</small></p>${quiet.map(s => `<p><button class="linkish" data-open19="${s.id}">${esc(s.title)}</button> <small class="muted">last ${ago(last[s.id])}</small></p>`).join('')}</div></section>` : ''}
    ${recent.length ? `<section><div class="sec-head"><h3>${svgI('clock')}Continue where you left off</h3></div><div class="chips">${recent.map(id => `<button class="ghost" data-open19="${id}">${svgI('chart')}${esc(svTitle(id))}</button>`).join('')}</div></section>` : ''}
    <section><div class="sec-head"><h3>${svgI('copy')}Quick report</h3></div><p class="muted"><small>Copy a short report for your group chat.</small></p><div class="row"><button class="ghost" id="rpToday">Today</button><button class="ghost" id="rpWeek">This week</button></div></section>
    <section class="todo"><div class="sec-head"><h3>${svgI('check')}My to-do list</h3><small class="muted">on this device</small></div><form id="tdForm" class="row"><input id="tdIn" maxlength="120" placeholder="Add a task, e.g. Print 50 sheets for Purok 2" aria-label="New task"><button>${svgI('plus')}Add</button></form><ul id="tdList"></ul></section>
    <section><div class="sec-head"><h3>${svgI('calc')}Tools</h3></div><div class="tools19"><button class="ghost" data-tool="ss">${svgI('calc')}Sample size</button><button class="ghost" data-tool="hp">${svgI('dice')}Household picker</button><button class="ghost" data-tool="help">${svgI('help')}Help</button><button class="ghost" data-tool="msg">${svgI('bell')}Recent messages</button></div></section>
    <section class="tip"><b>${svgI('spark')}Tip of the day</b><p>${esc(tip)}</p></section></div>`);
  $$('[data-open19]').forEach(b => b.onclick = () => openResults(b.dataset.open19));
  $('#rpToday').onclick = async () => toast(await copyText(reportText(all, daysAgo(0), 'today')) ? "Today's report copied" : 'Could not copy');
  $('#rpWeek').onclick = async () => toast(await copyText(reportText(all, daysAgo(6), 'last 7 days')) ? "This week's report copied" : 'Could not copy');
  $$('[data-tool]').forEach(b => b.onclick = {ss:sampleSize, hp:housePicker, help:helpCenter, msg:messageHistory}[b.dataset.tool]);
  // 15. To-do list
  const drawTodo = () => { const L = LS('todo19', []); $('#tdList').innerHTML = L.map((t, i) => `<li class="${t.done ? 'done' : ''}"><label><input type="checkbox" data-td="${i}" ${t.done ? 'checked' : ''}><span data-notr></span></label><button class="ghost icon" data-tdx="${i}" aria-label="Delete task" title="Delete">${svgI('x')}</button></li>`).join('') || '<li class="muted"><small>Nothing to do. Nice!</small></li>';
    $$('#tdList li span').forEach((s, i) => s.textContent = L[i]?.text || '') };
  $('#tdForm').onsubmit = e => { e.preventDefault(); const v = $('#tdIn').value.trim(); if (!v) return; setLS('todo19', [...LS('todo19', []), {text:v, done:false}].slice(-50)); $('#tdIn').value = ''; drawTodo() };
  $('#tdList').onclick = e => { const L = LS('todo19', []), c = e.target.closest('[data-td]'), x = e.target.closest('[data-tdx]');
    if (c) { L[+c.dataset.td].done = c.checked; setLS('todo19', L); drawTodo() }
    if (x) { L.splice(+x.dataset.tdx, 1); setLS('todo19', L); drawTodo() } };
  drawTodo();
  // 17. Confetti the first time a survey reaches its target
  surveys.forEach(s => { if (s.target && all.filter(r => r.survey_id === s.id).length >= s.target && !localStorage.getItem('conf:' + s.id)) { try { localStorage.setItem('conf:' + s.id, 1) } catch {} setTimeout(confetti, 500) } });
};

/* ===== Surveys page: 18. private notes, 19. colour tags, 20. filter by tag, 21. export questionnaire,
         22. import questionnaire, 23. interviewer script; question editor: 24. time estimate, 25. repeated question check,
         26. long question check, 27. ready-made choice sets ===== */
const TAGC = [['c1', 'Blue'], ['c2', 'Orange'], ['c3', 'Green'], ['c4', 'Yellow'], ['c5', 'Pink'], ['c6', 'Dark green']];
function noteEditor(s, after) {
  const N = LS('notes19', {}), m = modal(`Notes: ${s.title}`, `<p class="muted"><small>Private notes for yourself, kept on this device only (for example: who has the printed sheets, what to fix next time).</small></p>
    <textarea id="nt" rows="6" maxlength="2000" autofocus></textarea><div class="row"><button id="ntSave">Save notes</button><button class="ghost" data-x>Cancel</button></div>`);
  $('#nt').value = N[s.id] || '';
  $('#ntSave').onclick = () => { const v = $('#nt').value.trim(), M = LS('notes19', {}); if (v) M[s.id] = v; else delete M[s.id]; setLS('notes19', M); m.close(); toast(v ? 'Notes saved' : 'Notes removed'); after() };
}
function tagEditor(s, after) {
  const T = LS('tags19', {}), cur = T[s.id] || {}, m = modal(`Tag: ${s.title}`, `<p class="muted"><small>A coloured label to group your surveys, for example "2026", "Health" or "Purok 3". Kept on this device.</small></p>
    <label>Label <input id="tgT" maxlength="20" placeholder="e.g. Health" value="${esc(cur.t || '')}" autofocus></label>
    <div class="tagpick" role="radiogroup" aria-label="Colour">${TAGC.map(([c, n], i) => `<label><input type="radio" name="tgc" value="${c}" ${(cur.c || 'c1') === c ? 'checked' : ''}><i class="tagdot" style="background:var(--${c})"></i>${n}</label>`).join('')}</div>
    <div class="row"><button id="tgSave">Save tag</button>${cur.t ? '<button class="ghost danger-i" id="tgDel">Remove tag</button>' : ''}<button class="ghost" data-x>Cancel</button></div>`);
  const save = v => { const M = LS('tags19', {}); if (v) M[s.id] = v; else delete M[s.id]; setLS('tags19', M); m.close(); after() };
  $('#tgSave').onclick = () => { const t = $('#tgT').value.trim(); if (!t) return toast('Type a label first', 'info'); save({t, c:$('[name=tgc]:checked').value}) };
  if ($('#tgDel')) $('#tgDel').onclick = () => save(null);
}
const fileName = t => (t || 'survey').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 50) || 'survey';
function exportQuestionnaire(s) {
  saveFile(`${fileName(s.title)}.survey.json`, JSON.stringify({app:'survey-tally', kind:'questionnaire', version:1, title:s.title, location:s.location || '', description:s.description || '', questions:s.questions}, null, 1), 'application/json');
  toast('Questionnaire file saved. Send it to another barangay to use the same questions.');
}
function readQuestionnaire(text) {
  const d = JSON.parse(text);
  if (!d || !Array.isArray(d.questions) || !d.questions.length || d.questions.length > 200) throw new Error('bad');
  d.questions.forEach(q => { if (!TYPES.includes(q?.type) || typeof q.text !== 'string' || !Array.isArray(q.choices) || q.choices.some(c => typeof c !== 'string')) throw new Error('bad') });
  return {title:String(d.title || '').slice(0, 200), location:String(d.location || '').slice(0, 200), description:String(d.description || '').slice(0, 2000), questions:d.questions};
}
function interviewScript(s) {
  const Q = s.questions;
  printHtml(`<div class="report iscript"><h1>${esc(s.title)}</h1><p class="rsub">Interviewer script · ${esc(orgName())}${s.location ? ' · ' + esc(s.location) : ''}</p>
    <p class="say">“Good day! We are doing a short survey for the barangay${s.location ? ' in ' + esc(s.location) : ''}. It takes about ${estimate(Q).min} minute(s). Your answers are confidential. May I ask you a few questions?”</p>
    ${s.description ? `<p><i>${esc(s.description)}</i></p>` : ''}<p>Respondent / sheet ID: ________________ &nbsp; Date: ____________ &nbsp; Interviewer: ________________</p>
    <ol>${Q.map((q, i) => `<li><b>${esc(q.text)}</b>${q.showIf && Q[q.showIf.q] ? `<em>Ask only if question ${q.showIf.q + 1} is “${esc(Q[q.showIf.q].choices[q.showIf.c] || '')}”. Otherwise skip.</em>` : ''}
      <em>${q.type === 'text' ? 'Write their answer in their own words.' : q.type === 'multi' ? 'Read all the choices. They may pick several.' : 'Read the choices, then mark one.'}</em>
      ${q.type === 'text' ? '<div class="wline"></div><div class="wline"></div>' : `<ul>${q.choices.map(c => `<li>☐ ${esc(c)}</li>`).join('')}</ul>`}</li>`).join('')}</ol>
    <p class="say">“Thank you for your time!”</p></div>`);
}
function estimate(Q) {
  const sec = Q.reduce((a, q) => a + (q.type === 'text' ? 30 : q.type === 'multi' ? 14 : 8) + String(q.text || '').split(/\s+/).length * .35, 0);
  return {sec, min:Math.max(1, Math.round(sec / 60))};
}
const CHOICE_SETS = [
  ['How often', ['Never', 'Rarely', 'Sometimes', 'Often', 'Always']],
  ['Satisfaction', ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied']],
  ['Quality', ['Very poor', 'Poor', 'Fair', 'Good', 'Excellent']],
  ['Importance', ['Not important', 'Somewhat important', 'Very important']],
  ['Yes / No / Not sure', ['Yes', 'No', 'Not sure']],
  ['Agree / Not sure / Disagree', ['Agree', 'Not sure', 'Disagree']],
  ['Better / Same / Worse', ['Better', 'About the same', 'Worse']]
];
function builderExtras() {
  const host = $('.qb'), ta = $('#q'); if (!host || !ta || host.querySelector('.qb-meta')) return;
  host.insertAdjacentHTML('beforeend', '<div class="qb-meta" aria-live="polite"></div>');
  const meta = () => {
    const Q = looseParse(ta.value).filter(q => q.text.trim()); if (!Q.length) return host.querySelector('.qb-meta').innerHTML = '';
    const e = estimate(Q), norm = t => t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').replace(/\s+/g, ' ').trim(), seen = {}, warn = [];
    Q.forEach((q, i) => { const k = norm(q.text); if (seen[k] != null) warn.push(`Questions ${seen[k] + 1} and ${i + 1} are the same.`); else seen[k] = i;
      const w = q.text.trim().split(/\s+/).length; if (w > 25) warn.push(`Question ${i + 1} is long (${w} words). Shorter questions are easier to read aloud.`) });
    host.querySelector('.qb-meta').innerHTML = `<span>${svgI('clock')}About ${e.min} minute(s) to answer · ${Q.length} question(s) · ${Math.ceil(Q.length / 10)} printed page(s)</span>${warn.map(w => `<span class="qb-warn">${svgI('warn')}${esc(w)}</span>`).join('')}`;
  };
  const sets = () => $$('#qbl .qb-q').forEach(q => {
    const t = q.querySelector('[data-f="type"]')?.value, ch = q.querySelector('.qb-ch');
    if (!ch || !['single', 'multi'].includes(t) || q.querySelector('.qb-cset')) return;
    ch.insertAdjacentHTML('afterend', `<label class="qb-cset"><span class="muted"><small>Use ready-made choices</small></span><select data-cset aria-label="Use ready-made choices"><option value="">Choose…</option>${CHOICE_SETS.map(([n, c], i) => `<option value="${i}">${esc(n)}: ${esc(c.join(', '))}</option>`).join('')}</select></label>`);
  });
  const upd = () => setTimeout(() => { meta(); sets() });
  new MutationObserver(upd).observe($('#qbl'), {childList:true});
  host.addEventListener('input', upd); ta.addEventListener('input', upd); upd();
  host.addEventListener('change', e => {
    const s = e.target.closest('[data-cset]'); if (!s || s.value === '') return;
    const i = +s.closest('.qb-q').dataset.i, Q = looseParse(ta.value);
    if (!Q[i]) return;
    Q[i].choices = [...CHOICE_SETS[+s.value][1]];
    Q.forEach(x => { if (x.cond?.p === Q[i] && x.cond.c >= Q[i].choices.length) delete x.cond });
    ta.value = builderText(Q); toast('Choices replaced', 'info');
  });
}
const baseManage19 = manage;
manage = async function (edit) {
  await baseManage19(edit);
  builderExtras();
  if (edit) return;
  // 22. Import a questionnaire file into the new-survey form
  const form = main.querySelector('section.newform') || main.querySelector('section');
  form?.querySelector('h2')?.insertAdjacentHTML('afterend', `<p class="row imp19"><button class="ghost" id="qimp">${svgI('ul')}Import a questionnaire file</button><input type="file" id="qimpf" accept=".json,application/json" hidden><small class="muted">A .survey.json file exported from another Survey Tally.</small></p>`);
  if ($('#qimp')) { $('#qimp').onclick = e => { e.preventDefault(); $('#qimpf').click() };
    $('#qimpf').onchange = async () => {
      const f = $('#qimpf').files[0]; $('#qimpf').value = ''; if (!f) return;
      let d; try { if (f.size > 500000) throw 0; d = readQuestionnaire(await f.text()) } catch { return alert('This is not a questionnaire file from Survey Tally.') }
      if ($('#q').value.trim() && !confirm('Replace the questions you typed with the ones in the file?')) return;
      form.classList.remove('collapsed'); $('#t').value = d.title; if ($('#l')) $('#l').value = d.location; if ($('#d')) $('#d').value = d.description;
      $('#q').value = toLines(d.questions); $('#q').dispatchEvent(new Event('input', {bubbles:true}));
      toast(`${d.questions.length} question(s) imported. Check them, then press Save survey.`);
    };
  }
  const cards = $$('.scard'); if (!cards.length) return;
  const paint = () => {
    const N = LS('notes19', {}), T = LS('tags19', {});
    cards.forEach(c => {
      const id = c.querySelector('[data-p]')?.dataset.p, chips = c.querySelector('.sc-chips'); if (!id || !chips) return;
      c.querySelectorAll('.tag19,.note19').forEach(x => x.remove());
      c.dataset.tag = T[id]?.t || '';
      if (T[id]) chips.insertAdjacentHTML('afterbegin', `<span class="badge tag19" data-notr><i class="tagdot" style="background:var(--${esc(T[id].c)})"></i>${esc(T[id].t)}</span>`);
      if (N[id]) { chips.insertAdjacentHTML('afterend', `<p class="note19">${svgI('note')}<span data-notr></span></p>`); c.querySelector('.note19 span').textContent = N[id].length > 140 ? N[id].slice(0, 140) + '…' : N[id] }
    });
    // 20. Tag filter chips
    const tags = [...new Set(Object.entries(T).filter(([id]) => surveys.some(s => s.id === id)).map(([, v]) => v.t))].sort();
    $('.tagbar')?.remove();
    if (tags.length) $('.listbar')?.insertAdjacentHTML('beforeend', `<div class="tagbar" role="group" aria-label="Filter by tag"><span class="muted"><small>${svgI('tag')}Tags:</small></span><button class="ghost small on" data-tagf="">All</button>${tags.map(t => `<button class="ghost small" data-notr data-tagf="${esc(t)}">${esc(t)}</button>`).join('')}</div>`);
  };
  const applyTag = () => { const t = $('[data-tagf].on')?.dataset.tagf || ''; if (t) cards.forEach(c => { if (c.dataset.tag !== t) c.hidden = true }); if ($('#snone')) $('#snone').hidden = cards.some(c => !c.hidden) };
  const refilter = () => { $('#sfind')?.dispatchEvent(new Event('input')); applyTag() };
  paint();
  $('#sfind')?.addEventListener('input', () => applyTag());
  $$('[data-sf]').forEach(b => b.addEventListener('click', () => applyTag()));
  window.tagClick19 = b => { $$('[data-tagf]').forEach(x => x.classList.toggle('on', x === b)); refilter() };
  // Extra items in each survey's "More…" menu
  cards.forEach(c => {
    const s = surveys.find(x => x.id === c.querySelector('[data-p]')?.dataset.p), menu = c.querySelector('.kebab .menu'); if (!s || !menu) return;
    const add = (icon, label, fn) => { const b = document.createElement('button'); b.className = 'ghost'; b.innerHTML = svgI(icon) + label; b.onclick = e => { e.preventDefault(); c.querySelector('.kebab').open = false; fn() }; menu.append(b) };
    add('note', 'Notes', () => noteEditor(s, () => { paint(); applyTag() }));
    add('tag', 'Tag', () => tagEditor(s, () => { paint(); refilter() }));
    add('dl', 'Export questionnaire', () => exportQuestionnaire(s));
    add('print', 'Interviewer script', () => interviewScript(s));
  });
};

document.addEventListener('click', e => { const b = e.target.closest('[data-tagf]'); if (b && $('.scard')) window.tagClick19?.(b) });
['change', 'input', 'click'].forEach(ev => document.addEventListener(ev, () => { if ($('#fchips')) setTimeout(() => window.chipsDraw19?.(), 30) }));

/* ===== Scan: 28. pace per hour, 29. milestone cheers ===== */
const baseRenderLog19 = renderLog;
renderLog = function () {
  baseRenderLog19();
  const el = $('#log'); if (!el) return;
  session.forEach(x => x.at ||= Date.now());
  const good = session.filter(x => x.cls === 'good'); if (!good.length) return;
  const first = Math.min(...good.map(x => x.at)), mins = Math.max(1, Math.round((Date.now() - first) / 6e4)), perH = good.length < 3 || Date.now() - first < 3e5 ? null : Math.round(good.length / Math.max(1 / 60, (Date.now() - first) / 36e5));
  el.insertAdjacentHTML('afterbegin', `<p class="pace muted"><small>${svgI('bolt')}${good.length} saved in ${mins} min${perH ? ` · about ${perH} per hour` : ''}</small></p>`);
  const M = [10, 25, 50, 100, 200, 500]; session.cheered ||= new Set();
  M.forEach(m => { if (good.length >= m && !session.cheered.has(m)) { session.cheered.add(m); if (good.length === m) toast(`${m} sheets this session. Great work!`) } });
};

/* ===== Verify: 30. recent look-ups, 31. possible double scans, 32. random spot-check, 33. print the missing list ===== */
const baseVerify19 = verify;
verify = async function () {
  await baseVerify19();
  const first = main.querySelector('section'); if (!first) return;
  const drawRecent = () => { const L = LS('lookups19', []); $('.recent19')?.remove(); if (L.length) first.insertAdjacentHTML('beforeend', `<div class="chips recent19"><span class="muted"><small>Recent:</small></span>${L.map(id => `<button class="ghost small" data-rl="${esc(id)}">${esc(id)}</button>`).join('')}</div>`) };
  drawRecent();
  $('#go')?.addEventListener('click', () => { const v = $('#vid').value.trim(); if (!v) return; setLS('lookups19', [v, ...LS('lookups19', []).filter(x => x !== v)].slice(0, 8)); drawRecent() });
  first.addEventListener('click', e => { const b = e.target.closest('[data-rl]'); if (b) { $('#vid').value = b.dataset.rl; $('#go').click() } });
  ($('#msec') || first).insertAdjacentHTML('afterend', `<section id="vq"><div class="sec-head"><h3>${svgI('ok')}Quality checks</h3></div>
    <p class="muted"><small>Catch mistakes before you report: sheets that may have been scanned twice under different IDs, and a random set of sheets to compare against the paper.</small></p>
    <div class="row"><button class="ghost" id="dupq">${svgI('copy')}Find possible double scans</button><button class="ghost" id="spot">${svgI('dice')}Pick 5 sheets to re-check</button></div><div id="vqout"></div></section>`);
  const paper = async () => (await allResponses()).filter(r => r.source !== 'online');
  const chipsOf = ids => ids.map(id => `<button class="ghost small" data-chk="${esc(id)}">${esc(id)}</button>`).join('');
  $('#vq').addEventListener('click', e => { const b = e.target.closest('[data-chk]'); if (b) { $('#vid').value = b.dataset.chk; $('#go').click(); scrollTo({top:0, behavior:'smooth'}) } });
  $('#dupq').onclick = async () => {
    const rows = await paper(), g = {};
    rows.forEach(r => { const filled = r.answers.filter(a => a != null && !(Array.isArray(a) && !a.length) && a !== '').length; if (filled < 4) return; const k = r.survey_id + '|' + JSON.stringify(r.answers); (g[k] ||= []).push(r.sheet_id) });
    const groups = Object.entries(g).filter(([, v]) => v.length > 1);
    $('#vqout').innerHTML = groups.length ? `<p>${groups.length} group(s) of sheets have exactly the same answers. They may be the same paper scanned twice, or simply people who answered alike. Open them to check.</p>${groups.slice(0, 30).map(([k, v]) => `<div class="dupg"><small class="muted">${esc(svTitle(k.split('|')[0]))}</small><div class="chips">${chipsOf(v)}</div></div>`).join('')}`
      : `<p class="summary allgood">No two paper sheets have exactly the same answers.</p>`;
  };
  $('#spot').onclick = async () => {
    const rows = await paper(); if (!rows.length) return $('#vqout').innerHTML = '<p class="muted">No paper sheets yet.</p>';
    const a = [...rows]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
    const pick = a.slice(0, 5).map(r => r.sheet_id);
    $('#vqout').innerHTML = `<p>Find these papers and compare them with what was saved. If most match, you can trust the scanning.</p><div class="chips">${chipsOf(pick)}</div><div class="row"><button class="ghost" id="spotCopy">${svgI('copy')}Copy the list</button></div>`;
    $('#spotCopy').onclick = async () => toast(await copyText('Sheets to re-check: ' + pick.join(', ')) ? 'List copied' : 'Could not copy');
  };
  // 33. Print the missing list
  const out = $('#mout'); if (out) new MutationObserver(() => {
    if (!$('#mcopy') || $('#mprint')) return;
    $('#mcopy').insertAdjacentHTML('afterend', `<button class="ghost" id="mprint">${svgI('print')}Print the missing list</button>`);
    $('#mprint').onclick = () => { const L = $$('.mchips .badge').map(b => b.textContent);
      printHtml(`<div class="report"><h1>Sheets not scanned yet</h1><p class="rsub">${esc(orgName())} · ${when(new Date())} · ${esc($('.mstats')?.innerText.replace(/\s+/g, ' ') || '')}</p><ul class="mprint">${L.map(t => `<li>☐ ${esc(t)}</li>`).join('')}</ul></div>`) };
  }).observe(out, {childList:true});
};

/* ===== Results: 34. Comments tab, 35. highlight search words, 36. star quotes, 37. copy starred quotes,
         38. Scores tab, 39. Good / Fair / Needs work, 40. "improve first" list, 41. Groups tab,
         42. copy tables for Excel, 43. jump to question, 44. copy one question's table, 45. active filter chips,
         46. [ and ] keys to switch survey, (recent surveys for the Dashboard) ===== */
function xtab(key, label, icon, build, after) {
  const tabs = $('.tabs'); if (!tabs) return;
  tabs.querySelector('[data-ins]')?.insertAdjacentHTML('beforebegin', `<button data-x19="${key}" data-xtab="${key}">${svgI(icon)}${label}</button>`);
  const on = () => window.resTab === key;
  const render = async () => {
    const v = await currentView(); if (!on()) return;
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.x19 === key));
    $('#r').innerHTML = `<div data-x19v="${key}">${v ? build(v) : '<section>No surveys yet.</section>'}</div>`;
    if (v) after?.(v);
  };
  tabs.addEventListener('click', e => { if (e.target.closest('button') && on()) render() });
  new MutationObserver(() => { if (on() && !$(`#r [data-x19v="${key}"]`)) render() }).observe($('#r'), {childList:true});
}
const ORDERED = ['rating', 'likert'];
const scoreOf = x => { const k = x.lines.length - 1, n = x.lines.reduce((a, l) => a + l.Votes, 0); return n && k ? Math.round(x.lines.reduce((a, l, j) => a + l.Votes * j / k, 0) / n * 100) : null };
const grade = s => s >= 75 ? ['good', 'Good'] : s >= 50 ? ['fair', 'Fair'] : ['bad', 'Needs work'];
const quotes = id => LS('quotes19', {})[id] || [];
const hl = (text, q) => { const t = esc(text); if (!q) return t; const e = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return t.replace(new RegExp(e, 'gi'), m => `<mark>${m}</mark>`) };
function commentsView({sv, rows}) {
  const qs = sv.questions.map((q, i) => [q, i]).filter(([q]) => q.type === 'text');
  if (!qs.length) return `<section><div class="empty">${svgI('quote')}<p>This survey has no written-answer questions.</p></div></section>`;
  const S = quotes(sv.id);
  return `<section><div class="sec-head"><h3>${svgI('quote')}Written answers</h3><div class="row"><button class="ghost" id="qcopy">${svgI('star')}Copy starred quotes (${S.length})</button></div></div>
    <label class="searchbox">${svgI('search')}<input id="cfind" placeholder="Search the written answers, e.g. lights" aria-label="Search the written answers"></label>
    <div class="row"><label><input type="checkbox" id="conly"> Starred only</label><small class="muted" id="ccount"></small></div></section>`
    + qs.map(([q, i]) => { const L = rows.map(r => [r.sheet_id, r.answers[i]]).filter(([, a]) => typeof a === 'string' && a.trim());
      return `<section><b class="qtitle"><span class="qn">${i + 1}</span>${esc(q.text)}</b><p class="muted"><small>${L.length} written answer(s)</small></p><ul class="clist">${L.map(([id, a]) => `<li data-text="${esc(a.trim())}"><button class="star ${S.includes(a.trim()) ? 'on' : ''}" data-star aria-pressed="${S.includes(a.trim())}" title="Star this quote" aria-label="Star this quote">${svgI('star')}</button><span class="ct" data-notr>${esc(a.trim())}</span><small class="muted">${esc(id)}</small></li>`).join('') || '<li class="muted">No written answers yet.</li>'}</ul></section>`; }).join('');
}
function commentsAfter({sv}) {
  const f = () => { const q = $('#cfind').value.trim(), only = $('#conly').checked, S = quotes(sv.id); let n = 0, all = 0;
    $$('.clist li[data-text]').forEach(li => { all++; const t = li.dataset.text, v = (!q || t.toLowerCase().includes(q.toLowerCase())) && (!only || S.includes(t)); li.hidden = !v; n += v; if (v) li.querySelector('.ct').innerHTML = hl(t, q) });
    $('#ccount').textContent = `${n} of ${all} shown` };
  $('#cfind').oninput = f; $('#conly').onchange = f; f();
  $('#r [data-x19v]').addEventListener('click', e => {
    const b = e.target.closest('[data-star]'); if (!b) return;
    const t = b.closest('li').dataset.text, M = LS('quotes19', {}), L = M[sv.id] || [], on = !L.includes(t);
    M[sv.id] = on ? [...L, t] : L.filter(x => x !== t); setLS('quotes19', M);
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); $('#qcopy').innerHTML = `${svgI('star')}Copy starred quotes (${M[sv.id].length})`;
  });
  $('#qcopy').onclick = async () => { const L = quotes(sv.id); if (!L.length) return toast('Star some answers first', 'info'); toast(await copyText(`What people said about “${sv.title}”:\n${L.map(t => `• “${t}”`).join('\n')}`) ? 'Quotes copied' : 'Could not copy') };
}
function scoresView({sv, t}) {
  const S = t.filter(x => ORDERED.includes(x.q.type)).map(x => ({x, s:scoreOf(x), n:x.lines.reduce((a, l) => a + l.Votes, 0)})).filter(o => o.s != null);
  if (!S.length) return `<section><div class="empty">${svgI('chart')}<p>Scores need rating (1 to 5) or agree/disagree questions with answers.</p></div></section>`;
  const sorted = [...S].sort((a, b) => b.s - a.s), low = [...S].sort((a, b) => a.s - b.s).filter(o => o.s < 75).slice(0, 3), avg = Math.round(S.reduce((a, o) => a + o.s, 0) / S.length), [gc, gl] = grade(avg);
  return `<div class="kpis"><section class="kpi"><div class="kpi-i">${svgI('star')}</div><div><small>Overall score</small><b>${avg}</b><span class="g19 ${gc}">${gl}</span></div></section>
      <section class="kpi"><div class="kpi-i">${svgI('up')}</div><div><small>Best</small><b>${sorted[0].s}</b><span class="muted clip">${esc(sorted[0].x.q.text)}</span></div></section>
      <section class="kpi"><div class="kpi-i">${svgI('down')}</div><div><small>Lowest</small><b>${sorted.at(-1).s}</b><span class="muted clip">${esc(sorted.at(-1).x.q.text)}</span></div></section></div>
    ${low.length ? `<section class="flag notice"><div class="notice-i">${svgI('warn')}</div><div><b>Improve these first</b><ol class="imp">${low.map(o => `<li>${esc(o.x.q.text)} <span class="g19 ${grade(o.s)[0]}">score ${o.s}</span></li>`).join('')}</ol></div></section>` : `<section class="summary allgood">Every score is 75 or more. Well done!</section>`}
    <section><div class="sec-head"><h3>Scores from 0 to 100</h3><span class="muted"><small>0 = everyone chose the lowest answer, 100 = everyone the highest</small></span></div>
      <div class="scores">${sorted.map(o => { const [c, l] = grade(o.s); return `<div class="sc-r"><span class="sc-q"><span class="qn">${o.x.n}</span>${esc(o.x.q.text)}</span><span class="sc-bar"><i class="${c}" style="width:${o.s}%" data-v="${o.s} of 100" data-l="${esc(o.x.q.text)}"></i></span><b>${o.s}</b><span class="g19 ${c}">${l}</span><small class="muted">${o.n} answer(s)</small></div>` }).join('')}</div>
      <p class="muted"><small>Good: 75 or more · Fair: 50 to 74 · Needs work: below 50</small></p>
      <details><summary class="muted"><small>Show as table</small></summary><div class="tbl"><table><tr><th>Question</th><th>Score</th><th>Rating</th><th>Answers</th></tr>${sorted.map(o => `<tr><td>${o.x.n}. ${esc(o.x.q.text)}</td><td>${o.s}</td><td>${grade(o.s)[1]}</td><td>${o.n}</td></tr>`).join('')}</table></div></details></section>`;
}
let groupBy = null;
function groupsView({sv, rows}) {
  const ch = sv.questions.map((q, i) => [q, i]).filter(([q]) => q.type !== 'text');
  if (ch.length < 2) return `<section><div class="empty">${svgI('grid')}<p>Groups need at least two choice questions.</p></div></section>`;
  if (groupBy == null || !ch.some(([, i]) => i === groupBy) || groupBy >= sv.questions.length) groupBy = (ch.find(([q]) => q.type === 'single') || ch[0])[1];
  const G = sv.questions[groupBy], groups = G.choices.map((c, j) => ({c, rows:rows.filter(r => Array.isArray(r.answers[groupBy]) && r.answers[groupBy].includes(j))})), T = groups.map(g => tally(sv, g.rows));
  const head = `<section><div class="sec-head"><h3>${svgI('grid')}Compare groups</h3></div><p class="muted"><small>See how each group answered every other question, for example by age group or purok. Shows the most common answer and its share in each group.</small></p>
    <label>Group people by <select id="gby">${ch.map(([q, i]) => `<option value="${i}" ${i === groupBy ? 'selected' : ''}>${i + 1}. ${esc(q.text.slice(0, 70))}</option>`).join('')}</select></label></section>`;
  return head + `<section><div class="tbl gtbl"><table><tr><th>Question</th>${groups.map(g => `<th>${esc(g.c)}<small>${g.rows.length} people</small></th>`).join('')}</tr>
    ${ch.filter(([, i]) => i !== groupBy).map(([q, i]) => `<tr><td><span class="qn">${i + 1}</span>${esc(q.text)}</td>${T.map(t => { const x = t[i]; if (!x?.base) return '<td class="muted">—</td>';
      const best = x.lines.reduce((a, l) => l.Votes > a.Votes ? l : a, x.lines[0]), sc = ORDERED.includes(q.type) ? scoreOf(x) : null;
      return `<td><b>${esc(best.Answer)}</b><small>${best.Percentage}%${sc != null ? ` · score ${sc}` : ''}</small></td>` }).join('')}</tr>`).join('')}</table></div>
    ${groups.some(g => g.rows.length && g.rows.length < 30) ? '<p class="muted"><small>Groups with fewer than 30 people can change a lot by chance.</small></p>' : ''}</section>`;
}
const recentSurvey = id => { if (id) setLS('recent19', [id, ...LS('recent19', []).filter(x => x !== id)].slice(0, 6)) };
const baseResults19 = results;
results = async function () {
  await baseResults19();
  if (!$('#flt')) return;
  recentSurvey($('#s').value); $('#s').addEventListener('change', () => recentSurvey($('#s').value));
  xtab('cmt', 'Comments', 'quote', commentsView, commentsAfter);
  xtab('sco', 'Scores', 'star', scoresView);
  xtab('grp', 'Groups', 'grid', groupsView);
  $('#r').addEventListener('change', e => { if (e.target.id === 'gby') { groupBy = +e.target.value; $('#r').innerHTML = '' } });   // the tab re-renders itself
  // 42. Copy every table for Excel
  $('#cps')?.insertAdjacentHTML('afterend', `<button id="ctab" class="ghost">${svgI('copy')}Copy tables for Excel</button>`);
  $('#ctab').onclick = async () => { const v = await currentView(); if (!v) return;
    const rows = [['Question', 'Answer', 'Votes', 'Percent']]; v.t.forEach(x => { if (x.q.type === 'text') return; x.lines.forEach((l, j) => rows.push([j ? '' : `${x.n}. ${x.q.text}`, l.Answer, l.Votes, l.Percentage + '%'])); rows.push([]) });
    toast(await copyText(tsv(rows)) ? 'Copied. Paste into Excel or Google Sheets.' : 'Could not copy') };
  // 43/44. Summary tab: jump to a question, copy one question's table
  new MutationObserver(() => {
    if (window.resTab || !$('#r > .stats') || $('#r .jump19')) return;
    const secs = $$('#r > section').filter(s => /^\d+\. /.test(s.querySelector(':scope > b')?.textContent || ''));
    secs.forEach(s => { s.id = 'q19-' + parseInt(s.querySelector(':scope > b').textContent); if (!s.querySelector(':scope > div')) return;
      s.querySelector(':scope > b').insertAdjacentHTML('afterend', `<button class="ghost small qc19" data-qc="${parseInt(s.querySelector(':scope > b').textContent)}" title="Copy this table for Excel">${svgI('copy')}Copy</button>`) });
    if (secs.length > 3) $('#r > .stats').insertAdjacentHTML('afterend', `<div class="jump19 row"><label>Jump to question <select id="jq"><option value="">Choose…</option>${secs.map(s => `<option value="${s.id}">${esc(s.querySelector(':scope > b').textContent.slice(0, 80))}</option>`).join('')}</select></label></div>`);
  }).observe($('#r'), {childList:true});
  $('#r').addEventListener('change', e => { if (e.target.id === 'jq' && e.target.value) { $('#' + e.target.value)?.scrollIntoView({behavior:noMotion() ? 'auto' : 'smooth', block:'start'}); e.target.value = '' } });
  $('#r').addEventListener('click', async e => { const b = e.target.closest('[data-qc]'); if (!b) return; const v = await currentView(), x = v?.t.find(y => y.n === +b.dataset.qc); if (!x) return;
    toast(await copyText(tsv([[`${x.n}. ${x.q.text}`, 'Votes', 'Percent'], ...x.lines.map(l => [l.Answer, l.Votes, l.Percentage + '%'])])) ? 'Table copied' : 'Could not copy') });
  // 45. Active filter chips with "Clear all"
  $('#flt').insertAdjacentHTML('afterend', '<div class="fchips" id="fchips" aria-live="polite"></div>');
  const chipsDraw = () => {
    if (!$('#fchips') || !$('#f') || !$('#src')) return;
    const c = [], src = $('#src'), fq = $('#fq'), fa = $('#fa');
    if ($('#f').value || $('#t').value) c.push(['dates', `${$('#f').value || '…'} to ${$('#t').value || 'today'}`]);
    if (src.value) c.push(['src', src.selectedOptions[0].textContent]);
    if (fq.value !== '' && !$('#fal').hidden && fa.value !== '') c.push(['ans', `Q${+fq.value + 1} = ${fa.selectedOptions[0]?.textContent || ''}`]);
    $('#fchips').innerHTML = c.length ? `<span class="muted"><small>Filters on:</small></span>${c.map(([k, t]) => `<button class="badge fchip" data-fx="${k}" title="Remove this filter" aria-label="Remove filter: ${esc(t)}">${esc(t)}${svgI('x')}</button>`).join('')}${c.length > 1 ? '<button class="ghost small" data-fx="all">Clear all</button>' : ''}` : '';
  };
  const clear = k => {
    if (k === 'dates' || k === 'all') { $('#f').value = $('#t').value = '' }
    if (k === 'src' || k === 'all') $('#src').value = '';
    if (k === 'ans' || k === 'all') { $('#fq').value = ''; $('#fq').dispatchEvent(new Event('change', {bubbles:true})) }
    $('#f').dispatchEvent(new Event('change', {bubbles:true})); $('#src').dispatchEvent(new Event('change', {bubbles:true})); chipsDraw();
  };
  $('#fchips').onclick = e => { const b = e.target.closest('[data-fx]'); if (b) clear(b.dataset.fx) };
  window.chipsDraw19 = chipsDraw;
  chipsDraw();
};
document.addEventListener('keydown', e => {                           // 46. [ and ] switch survey on the Results page
  if ((e.key !== '[' && e.key !== ']') || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable || $('.modal-back,.present')) return;
  const s = $('#s'); if (!s || !$('#flt')) return;
  const i = s.selectedIndex + (e.key === ']' ? 1 : -1); if (i < 0 || i >= s.options.length) return;
  s.selectedIndex = i; s.dispatchEvent(new Event('change', {bubbles:true})); toast(s.selectedOptions[0].textContent, 'info');
});

/* ===== Team: 47. sheets per person this week, 48. inactive people, 49. filter the log by person, 50. my stats ===== */
const baseUsers19 = users;
users = async function () {
  await baseUsers19();
  if (!$('#ul')) return;
  const all = await allResponses(), wk = daysAgo(6), mo = daysAgo(29), W = {}, M = {};
  all.forEach(r => { if (!r.verified_by) return; const d = new Date(r.created_at); if (d >= wk) W[r.verified_by] = (W[r.verified_by] || 0) + 1; if (d >= mo) M[r.verified_by] = (M[r.verified_by] || 0) + 1 });
  const paint = () => $$('#ul select[data-id]').forEach(s => {
    const l = s.closest('label'); if (!l || l.querySelector('.u19')) return;
    const id = s.dataset.id, idle = ['encoder', 'admin'].includes(s.value) && !M[id];
    s.insertAdjacentHTML('beforebegin', `<span class="u19">${W[id] ? `<span class="badge">${W[id]} this week</span>` : ''}${idle ? '<span class="badge warn">No sheets in 30 days</span>' : ''}</span>`);
  });
  paint(); new MutationObserver(paint).observe($('#ul'), {childList:true});
  const idleN = $$('#ul .u19 .warn').length;
  $('.rolechips')?.insertAdjacentHTML('beforeend', `<span class="badge">${Object.keys(W).length} active this week</span>${idleN ? `<span class="badge warn">${idleN} inactive for 30 days</span>` : ''}`);
};
const baseActivity19 = activity;
activity = async function () {
  await baseActivity19();
  const logs = $$('.log'); if (!logs.length || !$('#aact')) return;
  logs.forEach(l => l.dataset.who = (l.querySelector('small')?.textContent || '').split(' · ')[0].trim());
  const who = [...new Set(logs.map(l => l.dataset.who).filter(Boolean))].sort();
  $('#aact').insertAdjacentHTML('afterend', `<select id="aper" aria-label="Person"><option value="">Everyone</option>${who.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join('')}</select>`);
  const apply = () => { const w = $('#aper').value; if (!w) return; let n = 0; logs.forEach(l => { if (l.dataset.who !== w) l.hidden = true; n += !l.hidden }); if ($('#acount')) $('#acount').textContent = `${n} shown` };
  $('#afind').addEventListener('input', apply); $('#aact').addEventListener('change', apply);
  $('#aper').onchange = () => { $('#afind').dispatchEvent(new Event('input')) };
};
const baseAccount19 = account;
account = function () {
  baseAccount19();
  const at = $('.acct')?.closest('section'); if (!at) return;
  at.insertAdjacentHTML('afterend', `<section id="mystats"><div class="sec-head"><h3>${svgI('trophy')}My work</h3></div><p class="muted">Counting…</p></section>`);
  allResponses().then(all => {
    const R = all.filter(r => r.verified_by === me.id), by = {}; R.forEach(r => { const k = day(r.created_at); by[k] = (by[k] || 0) + 1 });
    const best = Object.entries(by).sort((a, b) => b[1] - a[1])[0], wk = R.filter(r => new Date(r.created_at) >= daysAgo(6)).length;
    if (!$('#mystats')) return;
    $('#mystats').innerHTML = `<div class="sec-head"><h3>${svgI('trophy')}My work</h3></div>${R.length ? `<div class="mstats"><div><b>${R.length}</b><small>sheets in total</small></div><div><b>${wk}</b><small>in the last 7 days</small></div><div><b>${best[1]}</b><small>best day (${fmtDay(best[0])})</small></div><div><b>${streakOf(R)}</b><small>days in a row</small></div></div>
      <p class="muted"><small>Sheets you scanned, typed or checked. First one on ${fmtDay(R[0].created_at)}.</small></p>` : '<p class="muted">You have not scanned or checked any sheets yet.</p>'}`;
  });
};

/* ===== Settings > This device: 51. export device data, 52. import device data, 53. storage used ===== */
const baseSettings19 = settings;
settings = async function () {
  await baseSettings19();
  const about = [...$$('main section')].pop(); if (!about) return;
  about.insertAdjacentHTML('beforebegin', `<section id="dev19"><h3>${svgI('cam')}This device</h3><p class="muted">Pins, saved views, notes, tags, starred quotes, your to-do list, question library and settings are kept on this phone or computer. Move them to a new one here.</p>
    <div class="row"><button class="ghost" id="dxp">${svgI('dl')}Export my device data</button><button class="ghost" id="dim">${svgI('ul')}Import device data</button><input type="file" id="dimf" accept=".json,application/json" hidden></div><p class="muted"><small id="dsz">Checking storage…</small></p></section>`);
  $('#dxp').onclick = () => {
    const data = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('pref:') || DEVICE_KEYS.includes(k)) data[k] = localStorage.getItem(k) }
    saveFile(`survey-tally-device-${day(new Date())}.json`, JSON.stringify({app:'survey-tally', kind:'device', version:1, data}), 'application/json'); toast('Device data saved');
  };
  $('#dim').onclick = () => $('#dimf').click();
  $('#dimf').onchange = async () => {
    const f = $('#dimf').files[0]; $('#dimf').value = ''; if (!f) return;
    let d; try { d = JSON.parse(await f.text()); if (d?.kind !== 'device' || typeof d.data !== 'object') throw 0 } catch { return alert('This is not a device data file from Survey Tally.') }
    const keys = Object.keys(d.data).filter(k => (k.startsWith('pref:') || DEVICE_KEYS.includes(k)) && typeof d.data[k] === 'string' && d.data[k].length < 500000);
    if (!confirm(`Bring in ${keys.length} saved item(s)? Your pins, views, notes and settings on this device will be replaced by the ones in the file.`)) return;
    keys.forEach(k => { try { localStorage.setItem(k, d.data[k]) } catch {} });
    applyPrefs(); toast('Device data imported'); goPage('Settings');
  };
  try { const e = await navigator.storage?.estimate?.(); $('#dsz').textContent = e ? `This app uses about ${(e.usage / 1048576).toFixed(1)} MB on this device.` : '' } catch { $('#dsz').textContent = '' }
};

/* ----- Search palette extras ----- */
window.PALETTE_EXTRA = [...(window.PALETTE_EXTRA || []),
  {g:'Tools', label:'Sample size calculator', icon:'calc', run:sampleSize},
  {g:'Tools', label:'Pick households at random', icon:'dice', run:housePicker},
  {g:'Tools', label:'Help', icon:'help', run:helpCenter},
  {g:'Tools', label:'Recent messages', icon:'bell', run:messageHistory},
  {g:'Tools', label:'Bigger text', icon:'plus', run:() => textSize(1)},
  {g:'Tools', label:'Smaller text', icon:'expand', run:() => textSize(-1)},
  {g:'Actions', label:'Scores: what to improve first', icon:'star', run:async () => { goPage('Results'); (await waitFor('[data-x19="sco"]'))?.click() }},
  {g:'Actions', label:'Search written answers', icon:'quote', run:async () => { goPage('Results'); (await waitFor('[data-x19="cmt"]'))?.click(); (await waitFor('#cfind'))?.focus() }},
  {g:'Actions', label:'Compare groups', icon:'grid', run:async () => { goPage('Results'); (await waitFor('[data-x19="grp"]'))?.click() }},
  {g:'Actions', label:'Find possible double scans', icon:'copy', when:() => $('nav button[data-n="Verify"]'), run:async () => { goPage('Verify'); (await waitFor('#dupq'))?.click(); $('#vq')?.scrollIntoView({behavior:'smooth'}) }}
];

/* ----- What's new ----- */
whatsNew = function () {
  try { localStorage.setItem('seenVersion', APP_VERSION) } catch {}
  const f = (i, t, d) => `<li><span class="wn-i">${svgI(i)}</span><div><b>${t}</b><p class="muted">${d}</p></div></li>`;
  modal(`What's new in version ${APP_VERSION}`, `<ul class="wn">
    ${f('star', 'Results: Scores, Groups and Comments', 'Scores rank services from 0 to 100 and say what to improve first. Groups compares age groups or puroks side by side. Comments lets you search written answers and star the best quotes.')}
    ${f('cal', 'Dashboard', 'A 12-week activity calendar, your streak, the top encoders this week, surveys that went quiet, a quick report to copy, a to-do list and a tip of the day.')}
    ${f('calc', 'Tools', 'Sample size calculator, random household picker, help, and a list of recent messages.')}
    ${f('tag', 'Surveys', 'Private notes and colour tags, questionnaire files to share with other barangays, and an interviewer script. The question editor shows the answering time, warns about repeated or long questions, and has ready-made choices.')}
    ${f('ok', 'Scanning and checking', 'Scan speed per hour, cheers at 10, 25 and 50 sheets, recent look-ups, double-scan finder, random spot-check and a printable missing list.')}
    ${f('users', 'Team and device', 'Sheets per person this week, inactive people, your own stats, filter the log by person, and move your settings to a new phone.')}
  </ul><p class="muted"><small>Also: active filter chips, copy tables for Excel, jump to a question, [ and ] to switch survey, Alt + and Alt − for text size, and a back-to-top button.</small></p><button id="wnok" autofocus>Got it</button>`, 'wnmodal');
  $('#wnok').onclick = () => $('.modal-back')?.close();
};
// The app is started at the end of pro.js (v20), after every module has loaded.
