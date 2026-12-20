/* ---------- v20: 60 more features ----------
   Loaded LAST and starts the app. No database update needed: the team daily goal is one more row
   in the app_settings table (from v7); everything else uses existing data or stays on the device. */

APP_VERSION = 20;
Object.assign(UI, {
  focus:'<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/>',
  speak:'<path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  target:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  sort:'<path d="M3 6h13M3 12h9M3 18h5M17 8v12M14 17l3 3 3-3"/>',
  rows:'<path d="M3 5h18M3 12h18M3 19h18"/>',
  wifi:'<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0M12 20h.01"/>',
  smile:'<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  layers:'<path d="M12 2l10 6-10 6L2 8z"/><path d="M2 14l10 6 10-6"/>'
});
DEVICE_KEYS.push('anotes20', 'dhide20', 'ssort20', 'scomp20');
const csvOf = rows => '\ufeff' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
const norm20 = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').replace(/\s+/g, ' ').trim();
const today20 = () => day(new Date());
let speaking = false;
function speak(text) {                                              // read text aloud with the phone's own voice
  if (!('speechSynthesis' in window)) return toast('This device cannot read aloud', 'bad');
  speechSynthesis.cancel();
  if (speaking) { speaking = false; return toast('Stopped reading', 'info') }
  const u = new SpeechSynthesisUtterance(text); u.lang = pref('lang') === 'fil' ? 'fil-PH' : 'en-US'; u.rate = .95;
  u.onend = u.onerror = () => { speaking = false }; speaking = true; speechSynthesis.speak(u);
  toast('Reading aloud. Press again to stop.', 'info');
}

/* ===== App-wide: 1. (see Dashboard: week vs week), 2. quick to-do (Alt+N), 3. reopen on the last page, 4. focus mode (Alt+F),
         5-8. language, colour, contrast and spacing in Ctrl+K, 9. updated shortcut list ===== */
function quickTodo() {
  const m = modal('Add to my to-do list', `<form id="qtF" class="row"><input id="qtI" maxlength="120" placeholder="e.g. Call the Purok 5 leader" aria-label="New task" autofocus><button>${svgI('plus')}Add</button></form>`);
  $('#qtF').onsubmit = e => { e.preventDefault(); const v = $('#qtI').value.trim(); if (!v) return; setLS('todo19', [...LS('todo19', []), {text:v, done:false}].slice(-50)); m.close(); toast('Added to your to-do list (Dashboard)') };
}
document.addEventListener('click', e => {
  const b = e.target.closest('nav button[data-n]'); if (!b || ['More', 'Log out'].includes(b.dataset.n)) return;
  if (window.dirty20 && $('#q') && !confirm('You have unsaved changes to this survey. Leave without saving?')) { e.preventDefault(); e.stopImmediatePropagation(); return }
  window.dirty20 = false; try { localStorage.setItem('lastPage20', b.dataset.n) } catch {}
}, true);
function focusMode(on = !document.body.classList.contains('focus20')) {
  document.body.classList.toggle('focus20', on);
  if (on && !$('#unfocus')) document.body.insertAdjacentHTML('beforeend', `<button id="unfocus" class="ghost">${svgI('focus')}Exit focus mode</button>`);
  if ($('#unfocus')) { $('#unfocus').hidden = !on; $('#unfocus').onclick = () => focusMode(false) }
  toast(on ? 'Focus mode: menu hidden. Press Alt+F to bring it back.' : 'Menu shown', 'info');
}
document.addEventListener('keydown', e => {
  if (!e.altKey || e.ctrlKey || e.metaKey || typeof me === 'undefined' || !me) return;
  const k = e.key.toLowerCase();
  if (k === 'f') { e.preventDefault(); focusMode() }
  if (k === 'n') { e.preventDefault(); quickTodo() }
});
const ACCENTS = ['blue', 'green', 'purple', 'orange', 'red'];
const baseShortcuts20 = shortcuts;
shortcuts = function () {
  baseShortcuts20();
  const k = (keys, what) => `<tr><td>${keys.map(x => `<kbd>${x}</kbd>`).join(' ')}</td><td>${what}</td></tr>`;
  $('table.keys')?.insertAdjacentHTML('beforeend', k(['[', ']'], 'Previous / next survey (Results)') + k(['←', '→'], 'Previous / next sheet (Results > Sheets)') + k(['Alt', '+'], 'Bigger text') + k(['Alt', '−'], 'Smaller text') + k(['Alt', 'F'], 'Focus mode: hide the menu') + k(['Alt', 'N'], 'Add to my to-do list') + k(['Ctrl', 'Z'], 'Undo in the question editor'));
};

/* ===== Dashboard: 10. new since your last visit, 11. today by hour, 12. closing soon, 13. quote of the week,
         14. team daily goal (admins set it), 15. goal reached message, 16. customise the dashboard ===== */
const CARDS = [['new', 'New since your last visit'], ['week', 'Last 7 days vs the week before'], ['goal', 'Team goal for today'], ['hour', 'Today by hour'], ['closing', 'Closing soon'], ['quote', 'Quote of the week'],
  ['cal', 'Last 12 weeks'], ['streak', 'Days in a row'], ['top', 'Top this week'], ['quiet', 'Needs attention'], ['recent', 'Continue where you left off'],
  ['report', 'Quick report'], ['todo', 'My to-do list'], ['tools', 'Tools'], ['tip', 'Tip of the day']];
function customiseDash() {
  const H = LS('dhide20', []), m = modal('Customise the dashboard', `<p class="muted"><small>Choose the cards to show on this device.</small></p><div class="cust">${CARDS.map(([k, n]) => `<label><input type="checkbox" value="${k}" ${H.includes(k) ? '' : 'checked'}> ${n}</label>`).join('')}</div>
    <div class="row"><button id="cuSave">Save</button><button class="ghost" id="cuAll">Show all</button></div>`);
  $('#cuAll').onclick = () => m.querySelectorAll('.cust input').forEach(i => i.checked = true);
  $('#cuSave').onclick = () => { setLS('dhide20', [...m.querySelectorAll('.cust input')].filter(i => !i.checked).map(i => i.value)); m.close(); goPage('Dashboard') };
}
function goalEditor() {
  const m = modal('Team goal for today', `<p class="muted"><small>How many answer sheets the whole team should save each day. Everyone sees the progress on the Dashboard. 0 turns it off.</small></p>
    <label>Sheets per day <input id="dgN" type="number" min="0" max="10000" value="${+orgCfg.daily_goal || ''}" autofocus></label><div class="row"><button id="dgSave">Save</button><button class="ghost" data-x>Cancel</button></div>`);
  $('#dgSave').onclick = async () => {
    const n = Math.max(0, Math.min(10000, Math.floor(+$('#dgN').value || 0)));
    try { ok(await db.from('app_settings').upsert([{key:'daily_goal', value:String(n), updated_at:new Date().toISOString()}], {onConflict:'key'})) } catch { return }
    audit('Set team daily goal', String(n)); await loadOrg(); m.close(); toast(n ? `Team goal: ${n} sheets a day` : 'Team goal turned off'); goPage('Dashboard');
  };
}
const baseDashboard20 = dashboard;
dashboard = async function () {
  await baseDashboard20();
  const all = window.dashAll || [], d19 = $('.d19'); if (!d19) return;
  const tag = (el, k) => el && (el.dataset.card = k);
  tag($('.cal19'), 'cal'); tag($('.d19 .streak'), 'streak'); tag($('.d19 .lead')?.closest('section') || $$('.d19 > section')[2], 'top'); tag($('.d19 > .flag'), 'quiet');
  tag($('.d19 [data-open19]')?.closest('section:not(.flag)'), 'recent'); tag($('#rpToday')?.closest('section'), 'report'); tag($('.d19 .todo'), 'todo'); tag($('.tools19')?.closest('section'), 'tools'); tag($('.d19 .tip'), 'tip');
  const T = today20(), seen = localStorage.getItem('lastSeen20'), fresh = seen ? all.filter(r => r.created_at > seen) : [];
  try { localStorage.setItem('lastSeen20', new Date().toISOString()) } catch {}
  const todayRows = all.filter(r => day(r.created_at) === T), goal = +orgCfg.daily_goal || 0;
  const wkA = all.filter(r => new Date(r.created_at) >= daysAgo(6)).length, wkB = all.filter(r => new Date(r.created_at) >= daysAgo(13) && new Date(r.created_at) < daysAgo(6)).length, wkC = {};
  all.filter(r => new Date(r.created_at) >= daysAgo(6)).forEach(r => wkC[r.survey_id] = (wkC[r.survey_id] || 0) + 1); const wkTop = Object.entries(wkC).sort((a, b) => b[1] - a[1])[0];
  const hours = Array.from({length:16}, (_, i) => i + 6), byH = hours.map(h => todayRows.filter(r => new Date(r.created_at).getHours() === h).length), hMax = Math.max(1, ...byH);
  const soon = surveys.filter(s => !s.archived && s.closes_at && new Date(s.closes_at) > new Date() && new Date(s.closes_at) - Date.now() < 14 * 864e5);
  const Q = Object.entries(LS('quotes19', {})).flatMap(([id, L]) => L.map(t => [id, t])).filter(([id]) => surveys.some(s => s.id === id));
  const quote = Q.length ? Q[Math.floor(Date.now() / 6048e5) % Q.length] : null;
  d19.insertAdjacentHTML('afterbegin', `
    ${fresh.length ? `<section data-card="new" class="new20"><b>${svgI('bell')}${fresh.length} new answer sheet(s) since your last visit</b><span class="muted"><small>${ago(seen)}</small></span></section>` : ''}
    ${goal || role === 'admin' ? `<section data-card="goal"><div class="sec-head"><h3>${svgI('target')}Team goal for today</h3>${role === 'admin' ? `<button class="ghost small" id="dgEdit">${goal ? 'Change' : 'Set a goal'}</button>` : ''}</div>
      ${goal ? `<p class="goal20"><b>${todayRows.length}</b> of ${goal} sheets</p><div class="meter big" role="progressbar" aria-valuenow="${pct(todayRows.length, goal)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100, pct(todayRows.length, goal))}%"></i></div><p class="muted"><small>${todayRows.length >= goal ? 'Goal reached. Great teamwork!' : `${goal - todayRows.length} more to go.`}</small></p>` : '<p class="muted"><small>Set how many sheets the team should save each day.</small></p>'}</section>` : ''}
    <section data-card="week" class="week20"><div class="sec-head"><h3>${svgI('chart')}Last 7 days vs the week before</h3></div><div class="wk20"><div><small class="muted">Last 7 days</small><b>${wkA}</b></div><div><small class="muted">Week before</small><b>${wkB}</b></div><div>${wkB ? `<span class="delta ${wkA >= wkB ? 'up' : 'down'}">${svgI(wkA >= wkB ? 'up' : 'down')}${wkA >= wkB ? '+' : ''}${pct(wkA - wkB, wkB)}%</span>` : '<span class="delta flat">new</span>'}</div></div>${wkTop ? `<p class="muted"><small>Busiest survey: ${esc(svTitle(wkTop[0]))} (${wkTop[1]})</small></p>` : ''}</section>
    <section data-card="hour"><div class="sec-head"><h3>${svgI('clock')}Today by hour</h3><span class="muted"><small>${todayRows.length} today</small></span></div>
      <div class="hours20" role="img" aria-label="Sheets saved today by hour">${hours.map((h, i) => `<div><i style="height:${byH[i] / hMax * 100}%" data-v="${byH[i]} sheet(s)" data-l="${h}:00 to ${h}:59"></i><small>${h % 3 ? '' : (h % 12 || 12) + (h < 12 ? 'a' : 'p')}</small></div>`).join('')}</div></section>
    ${soon.length ? `<section data-card="closing"><div class="sec-head"><h3>${svgI('cal')}Closing soon</h3></div>${soon.map(s => { const d = Math.ceil((new Date(s.closes_at) - Date.now()) / 864e5); return `<p class="close20"><button class="linkish" data-open19="${s.id}">${esc(s.title)}</button><span class="badge warn">closes in ${d} day(s)</span></p>` }).join('')}</section>` : ''}
    ${quote ? `<section data-card="quote" class="quote20"><b>${svgI('quote')}Quote of the week</b><blockquote data-notr></blockquote><small class="muted">${esc(svTitle(quote[0]))}</small></section>` : ''}`);
  if (quote) $('.quote20 blockquote').textContent = `“${quote[1]}”`;
  $$('.d19 [data-open19]').forEach(b => b.onclick = () => openResults(b.dataset.open19));
  if ($('#dgEdit')) $('#dgEdit').onclick = goalEditor;
  if (goal && todayRows.length >= goal && localStorage.getItem('goalDay20') !== T) { try { localStorage.setItem('goalDay20', T) } catch {} setTimeout(() => { toast(`Team goal of ${goal} sheets reached today!`); confetti() }, 700) }
  d19.insertAdjacentHTML('afterend', `<div class="row cust20"><button class="ghost small" id="custD">${svgI('layers')}Customise the dashboard</button></div>`);
  $('#custD').onclick = customiseDash;
  const H = LS('dhide20', []); $$('.d19 [data-card]').forEach(c => c.hidden = H.includes(c.dataset.card));
};

/* ===== Surveys: 17. sort, 18. compact list, 19. copy questions as text, 20. readiness check, 21. read aloud;
         editor: 22. copy a question from another survey, 23. search questions, 24. draft saved automatically, 25. warning before leaving ===== */
const asText = s => `${s.title}${s.location ? ` (${s.location})` : ''}\n\n` + s.questions.map((q, i) => `${i + 1}. ${q.text}${q.showIf && s.questions[q.showIf.q] ? ` [only if ${q.showIf.q + 1} = ${s.questions[q.showIf.q].choices[q.showIf.c]}]` : ''}${q.type === 'multi' ? ' (you may choose several)' : ''}\n` + (q.type === 'text' ? '   ______________________\n' : q.choices.map((c, j) => `   ${'abcdefghij'[j]}) ${c}\n`).join(''))).join('\n');
function readiness(s, n) {
  const Q = s.questions, dup = Q.some((q, i) => Q.findIndex(x => norm20(x.text) === norm20(q.text)) !== i), long = Q.filter(q => q.text.trim().split(/\s+/).length > 25).length, closed = s.closes_at && new Date(s.closes_at) < new Date();
  const C = [[!!s.title?.trim(), 'Has a title'], [!!s.location?.trim(), 'Has a location', 'Add the place, for example the purok, so printed sheets show it.'], [!!s.description?.trim(), 'Has instructions', 'A line such as "Shade one circle per question" helps people answer.'],
    [Q.length >= 3, 'Has at least 3 questions'], [Q.length <= 30, 'Not too long (30 questions or fewer)', 'Long surveys tire people out; answers get careless.'], [!dup, 'No repeated questions'], [!long, 'No very long questions', `${long} question(s) have more than 25 words.`],
    [Q.some(q => q.type === 'text'), 'Asks for suggestions in writing', 'A written-answer question at the end catches ideas you did not think of.'], [!!s.target, 'Has a target number of answers', 'Set a target so the Dashboard can show progress and a finish date.'], [!closed, 'Still open', 'The closing date has passed.']];
  const good = C.filter(c => c[0]).length;
  modal(`Ready check: ${s.title}`, `<p><b>${good} of ${C.length}</b> checks passed${n != null ? ` · ${n} answer(s) so far` : ''}.</p><ul class="ready20">${C.map(([ok_, t, tip]) => `<li class="${ok_ ? 'ok' : 'no'}">${svgI(ok_ ? 'check' : 'warn')}<div><b>${t}</b>${!ok_ && tip ? `<small class="muted">${tip}</small>` : ''}</div></li>`).join('')}</ul>`);
}
function otherQuestions() {
  const cur = $('#t')?.value, list = surveys.flatMap(s => s.questions.map((q, i) => ({s, q, i})));
  const m = modal('Copy a question from another survey', `<label class="searchbox">${svgI('search')}<input id="oqF" placeholder="Search questions" aria-label="Search questions" autofocus></label><div id="oqL" class="liblist"></div><div class="row"><button id="oqAdd">Add selected</button><button class="ghost" data-x>Cancel</button></div>`);
  const draw = () => { const f = norm20($('#oqF').value);
    $('#oqL').innerHTML = list.map((o, k) => [o, k]).filter(([o]) => !f || norm20(o.q.text + ' ' + o.s.title).includes(f)).slice(0, 150).map(([o, k]) => `<div class="libitem"><label><input type="checkbox" value="${k}"><span><b>${esc(o.q.text)}</b><small class="muted">${esc(TLABEL[o.q.type] || o.q.type)} · ${esc(o.s.title)}</small></span></label></div>`).join('') || `<div class="empty">${svgI('search')}<p>Nothing matches.</p></div>` };
  $('#oqF').oninput = draw; draw();
  $('#oqAdd').onclick = () => { const pick = [...m.querySelectorAll('#oqL input:checked')].map(i => list[+i.value]); if (!pick.length) return toast('Tick at least one question', 'info');
    const ta = $('#q'); ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + toLines(pick.map(o => ({type:o.q.type, text:o.q.text, choices:[...o.q.choices]}))); ta.dispatchEvent(new Event('input', {bubbles:true}));
    m.close(); toast(`${pick.length} question(s) added`) };
}
function builderExtras20() {
  const host = $('.qb'); if (!host || host.querySelector('#qbfind')) return;
  host.querySelector('.qb-bar')?.insertAdjacentHTML('afterend', `<div class="row qbtools20"><label class="searchbox">${svgI('search')}<input id="qbfind" placeholder="Find a question" aria-label="Find a question"></label><small class="muted" id="qbfn"></small></div>`);
  $('#qbadd')?.insertAdjacentHTML('beforeend', `<button class="ghost" id="qbother">${svgI('copy')}From another survey</button>`);
  $('#qbother').onclick = e => { e.preventDefault(); otherQuestions() };
  const find = () => { const f = norm20($('#qbfind').value); let n = 0, all = 0;
    $$('#qbl .qb-q').forEach(q => { all++; const t = norm20([...q.querySelectorAll('input')].map(i => i.value).join(' ')), v = !f || t.includes(f); q.hidden = !v; n += v });
    $$('#qbl .qb-page').forEach(p => p.hidden = !!f); $('#qbfn').textContent = f ? `${n} of ${all}` : '' };
  $('#qbfind').oninput = find; $('#qbfind').onkeydown = e => { if (e.key === 'Enter') e.preventDefault() };
  new MutationObserver(() => { if ($('#qbfind')?.value) find() }).observe($('#qbl'), {childList:true});
}
const baseManage20 = manage;
manage = async function (edit) {
  await baseManage20(edit);
  window.dirty20 = false;
  const form = main.querySelector('section.newform') || main.querySelector('section');
  if ($('#q')) {
    builderExtras20();
    form.addEventListener('input', () => { window.dirty20 = true });
    $('#save')?.addEventListener('click', () => { window.dirty20 = false; if (!edit) window.savedDraft20 = true });
  }
  // 24. Draft of a new survey, saved as you type
  if (!edit && $('#q')) {
    const D = LS('draft20', null);
    if (D && window.savedDraft20 && surveys.some(s => s.title === D.t)) { localStorage.removeItem('draft20'); window.savedDraft20 = false }
    else if (D && (D.t || D.q) && !$('#t').value && !$('#q').value.trim()) {
      form.insertAdjacentHTML('beforebegin', `<div class="draft20 notice"><div class="notice-i">${svgI('note')}</div><div><b>Unsaved draft</b><p class="muted"><small>${esc(D.t || 'Untitled')} · ${ago(D.at)}</small></p><div class="row"><button class="small" id="drY">Restore draft</button><button class="ghost small" id="drN">Discard</button></div></div></div>`);
      $('#drY').onclick = e => { e.preventDefault(); form.classList.remove('collapsed'); $('#t').value = D.t || ''; if ($('#l')) $('#l').value = D.l || ''; if ($('#d')) $('#d').value = D.d || ''; $('#q').value = D.q || ''; $('#q').dispatchEvent(new Event('input', {bubbles:true})); $('.draft20').remove(); form.scrollIntoView({behavior:noMotion() ? 'auto' : 'smooth'}); toast('Draft restored') };
      $('#drN').onclick = e => { e.preventDefault(); localStorage.removeItem('draft20'); $('.draft20').remove(); toast('Draft discarded', 'info') };
    }
    let tmr; form.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => { if (!$('#t')) return; const v = {t:$('#t').value, l:$('#l')?.value || '', d:$('#d')?.value || '', q:$('#q').value, at:new Date().toISOString()}; if (v.t.trim() || v.q.trim()) setLS('draft20', v) }, 600) });
  }
  if (edit) return;
  const cards = $$('.scard'); if (!cards.length) return;
  // 17. Sort, 18. compact list
  const counts = {}; (window.dashAll || await allResponses()).forEach(r => counts[r.survey_id] = (counts[r.survey_id] || 0) + 1);
  $('.listbar')?.insertAdjacentHTML('beforeend', `<div class="row sort20"><label>${svgI('sort')}<select id="ssort" aria-label="Sort surveys"><option value="">Pinned first</option><option value="new">Newest first</option><option value="old">Oldest first</option><option value="az">A to Z</option><option value="most">Most answers</option></select></label><button class="ghost small" id="scomp" aria-pressed="false">${svgI('rows')}Compact list</button></div>`);
  const idOf = c => c.querySelector('[data-p]')?.dataset.p, sv = c => surveys.find(s => s.id === idOf(c)) || {};
  const order = [...cards], sortBy = k => {
    const by = {new:(a, b) => (sv(b).created_at || '').localeCompare(sv(a).created_at || ''), old:(a, b) => (sv(a).created_at || '').localeCompare(sv(b).created_at || ''), az:(a, b) => (sv(a).title || '').localeCompare(sv(b).title || ''), most:(a, b) => (counts[idOf(b)] || 0) - (counts[idOf(a)] || 0)}[k];
    const L = by ? [...order].sort(by) : order, anchor = $('#snone') || L.at(-1).nextSibling;
    L.forEach(c => main.insertBefore(c, anchor));
  };
  $('#ssort').value = LS('ssort20', ''); if ($('#ssort').value) sortBy($('#ssort').value);
  $('#ssort').onchange = () => { setLS('ssort20', $('#ssort').value); sortBy($('#ssort').value) };
  const comp = on => { main.classList.toggle('compact20', on); $('#scomp').setAttribute('aria-pressed', on); $('#scomp').classList.toggle('on', on); setLS('scomp20', on) };
  comp(!!LS('scomp20', false)); $('#scomp').onclick = () => comp(!main.classList.contains('compact20'));
  // 19-21. More menu: copy as text, ready check, read aloud
  cards.forEach(c => {
    const s = sv(c), menu = c.querySelector('.kebab .menu'); if (!s.id || !menu) return;
    const add = (icon, label, fn) => { const b = document.createElement('button'); b.className = 'ghost'; b.innerHTML = svgI(icon) + label; b.onclick = e => { e.preventDefault(); c.querySelector('.kebab').open = false; fn() }; menu.append(b) };
    add('check', 'Ready check', () => readiness(s, counts[s.id] || 0));
    add('copy', 'Copy questions as text', async () => toast(await copyText(asText(s)) ? 'Questions copied. Paste them into Messenger or Word.' : 'Could not copy'));
    add('speak', 'Read aloud', () => speak(`${s.title}. ` + s.questions.map((q, i) => `Question ${i + 1}. ${q.text} ${q.type === 'text' ? '' : 'Choices: ' + q.choices.join(', ') + '.'}`).join(' ')));
  });
};
addEventListener('beforeunload', e => { if (window.dirty20 && $('#q')) { e.preventDefault(); e.returnValue = '' } });

/* ===== Scan: 26. copy this session's sheet list, 27. break reminder every 45 minutes ===== */
const baseRenderLog20 = renderLog;
renderLog = function () {
  baseRenderLog20();
  const el = $('#log'); if (!el) return;
  const good = session.filter(x => x.cls === 'good'); if (!good.length) return;
  el.insertAdjacentHTML('beforeend', `<div class="row"><button class="ghost small" id="slist">${svgI('copy')}Copy this session's sheet list</button></div>`);
  $('#slist').onclick = async () => { const ids = [...new Set(good.map(x => x.id))].reverse(); toast(await copyText(`Sheets saved this session (${ids.length}), ${when(new Date())}:\n${ids.join(', ')}`) ? 'Sheet list copied' : 'Could not copy') };
  const first = Math.min(...good.map(x => x.at || Date.now())), blocks = Math.floor((Date.now() - first) / 27e5);
  if (blocks > (session.breaks20 || 0)) { session.breaks20 = blocks; toast(`You have been scanning for ${blocks * 45} minutes. Time for a short break: rest your eyes and stretch.`, 'info') }
};

/* ===== Verify: 28. previous / next sheet, 29. copy the sheet ID, 30. open its results, 31. compare two sheets side by side ===== */
const stepId = (id, k) => { const m = String(id).match(/^(.*?)(\d+)$/); if (!m) return null; const n = +m[2] + k; return n < 0 ? null : m[1] + String(n).padStart(m[2].length, '0') };
async function compareSheets(a, b) {
  const R = ok(await db.from('responses').select('*').in('sheet_id', [a, b]));
  const A = R.find(r => r.sheet_id === a), B = R.find(r => r.sheet_id === b);
  if (!A || !B) return `<p class="muted">${!A && !B ? 'Neither sheet was found.' : `Sheet ${esc(!A ? a : b)} was not found.`}</p>`;
  if (A.survey_id !== B.survey_id) return `<p class="muted">These sheets belong to different surveys: ${esc(svTitle(A.survey_id))} and ${esc(svTitle(B.survey_id))}.</p>`;
  const sv = surveys.find(s => s.id === A.survey_id); if (!sv) return '<p class="muted">The survey of these sheets was deleted.</p>';
  const rows = sv.questions.map((q, i) => [q, show(q, A.answers[i]), show(q, B.answers[i])]), diff = rows.filter(r => r[1] !== r[2]).length;
  return `<p><b>${diff}</b> of ${rows.length} answers differ${diff ? '' : ': these two sheets are identical'}.</p><div class="tbl"><table class="cmp20"><tr><th>Question</th><th>${esc(a)}</th><th>${esc(b)}</th></tr>${rows.map(([q, x, y], i) => `<tr class="${x !== y ? 'diff' : ''}"><td>${i + 1}. ${esc(q.text)}</td><td>${esc(x || '—')}</td><td>${esc(y || '—')}</td></tr>`).join('')}</table></div>`;
}
const baseVerify20 = verify;
verify = async function () {
  await baseVerify20();
  const out = $('#out'); if (!out) return;
  let cur = '';
  $('#go')?.addEventListener('click', () => { cur = $('#vid').value.trim() }, true);
  new MutationObserver(() => {
    if (!cur || !out.firstElementChild || out.querySelector('.vbar20')) return;
    const p = stepId(cur, -1), n = stepId(cur, 1);
    out.insertAdjacentHTML('afterbegin', `<div class="row vbar20"><span class="badge" data-notr>${esc(cur)}</span>${p ? `<button class="ghost small" data-step="${esc(p)}">${svgI('left')}${esc(p)}</button>` : ''}${n ? `<button class="ghost small" data-step="${esc(n)}">${esc(n)}${svgI('right')}</button>` : ''}<button class="ghost small" id="vcopy">${svgI('copy')}Copy ID</button><button class="ghost small" id="vres">${svgI('chart')}Open in Results</button></div>`);
    const id = cur;
    $('#vcopy').onclick = async () => toast(await copyText(id) ? 'Sheet ID copied' : 'Could not copy');
    $('#vres').onclick = async () => { const r = await db.from('responses').select('survey_id').eq('sheet_id', id).maybeSingle(); if (!r.data) return toast('This sheet is not saved yet', 'info'); openResults(r.data.survey_id, id) };
  }).observe(out, {childList:true});
  out.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) { $('#vid').value = b.dataset.step; $('#go').click() } });
  ($('#vq') || out).insertAdjacentHTML('afterend', `<section id="cmp20"><div class="sec-head"><h3>${svgI('layers')}Compare two sheets</h3></div><p class="muted"><small>Put two sheet IDs side by side, for example a possible double scan. Different answers are highlighted.</small></p>
    <div class="row"><input id="ca" placeholder="First sheet ID" aria-label="First sheet ID"><input id="cb" placeholder="Second sheet ID" aria-label="Second sheet ID"><button id="cgo">Compare</button></div><div id="cout"></div></section>`);
  $('#cgo').onclick = async () => { const a = $('#ca').value.trim(), b = $('#cb').value.trim(); if (!a || !b) return toast('Type both sheet IDs', 'info'); if (a === b) return toast('Type two different sheet IDs', 'info');
    $('#cout').innerHTML = '<p class="muted">Checking…</p>'; try { $('#cout').innerHTML = await compareSheets(a, b) } catch { $('#cout').innerHTML = '' } };
  // From the double-scan finder: a "Compare" button for each pair
  const vqo = $('#vqout'); if (vqo) new MutationObserver(() => $$('#vqout .dupg').forEach(g => { if (g.querySelector('[data-cmp]')) return; const ids = [...g.querySelectorAll('[data-chk]')].map(x => x.dataset.chk); if (ids.length > 1) g.querySelector('.chips').insertAdjacentHTML('beforeend', `<button class="ghost small" data-cmp="${esc(ids[0])}|${esc(ids[1])}">${svgI('layers')}Compare</button>`) })).observe(vqo, {childList:true});
};
document.addEventListener('click', e => { const b = e.target.closest('[data-cmp]'); if (!b || !$('#cmp20')) return; const [a, c] = b.dataset.cmp.split('|'); $('#ca').value = a; $('#cb').value = c; $('#cgo').click(); $('#cmp20').scrollIntoView({behavior:noMotion() ? 'auto' : 'smooth'}) });

/* ===== Results: 32. Findings tab (plain sentences), 33. "most people" highlights, 34. popular combinations, 35. copy findings,
         36. print findings, 37. read findings aloud, 38. analysis notes, 39. Sheets tab (one by one), 40. ← → keys, 41. jump to a sheet,
         42. Side by side tab (two surveys), 43. comment mood, 44. filter by mood, 45. longest first, 46. comments CSV,
         47. score change in 30 days, 48. weekly score trend, 49. scores CSV, 50. print scores, 51. groups CSV, 52. print groups,
         53. remember the last tab ===== */
function findingsOf({sv, rows, t}) {
  const F = [];
  t.forEach(x => {
    if (x.q.type === 'text' || !x.base) return;
    const top = x.lines.reduce((a, l) => l.Votes > a.Votes ? l : a, x.lines[0]), p = Math.round(top.Percentage), q = x.q.text.replace(/[?.]\s*$/, '');
    const most = p >= 50 && x.q.type !== 'multi';
    let s = x.q.type === 'yesno' ? `${p}% answered “${top.Answer}” to: ${q}.` : x.q.type === 'multi' ? `The most chosen answer for “${q}” was “${top.Answer}” (${p}%).` : `${p}% chose “${top.Answer}” for “${q}”.`;
    if (ORDERED.includes(x.q.type)) { const sc = scoreOf(x); if (sc != null) s += ` Score ${sc} of 100 (${grade(sc)[1]}).` }
    if (x.conditional) s += ` (Asked of ${x.base} people.)`;
    F.push({n:x.n, s, most});
  });
  const combos = sv.questions.map((q, i) => [q, i]).filter(([q]) => q.type === 'multi').map(([q, i]) => {
    const c = {}; rows.forEach(r => { const a = r.answers[i]; if (Array.isArray(a) && a.length > 1) { const k = [...a].sort((x, y) => x - y).map(j => q.choices[j]).join(' + '); c[k] = (c[k] || 0) + 1 } });
    return {q, i, top:Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3)};
  }).filter(o => o.top.length);
  return {F, combos};
}
function findingsText(v) {
  const {F, combos} = findingsOf(v);
  return `Key findings: ${v.sv.title} (${v.rows.length} respondent(s), ${fmtDay(new Date())})\n\n` + F.map(f => `• ${f.s}`).join('\n')
    + (combos.length ? '\n\nPopular combinations:\n' + combos.map(o => `• ${o.q.text}: ${o.top.map(([k, n]) => `${k} (${n})`).join('; ')}`).join('\n') : '');
}
function findingsView(v) {
  const {F, combos} = findingsOf(v), N = LS('anotes20', {})[v.sv.id] || '';
  if (!F.length) return `<section><div class="empty">${svgI('spark')}<p>No answers to describe yet. Change the filters or wait for answers.</p></div></section>`;
  return `<section><div class="sec-head"><h3>${svgI('spark')}Key findings</h3><div class="row"><button class="ghost small" data-a20="fcopy">${svgI('copy')}Copy</button><button class="ghost small" data-a20="fprint">${svgI('print')}Print</button><button class="ghost small" data-a20="fspeak">${svgI('speak')}Read aloud</button></div></div>
    <p class="muted"><small>Written by the app from the ${v.rows.length} answer(s) that match your filters. Check them before you share.</small></p>
    <ul class="find20">${F.map(f => `<li class="${f.most ? 'most' : ''}">${f.most ? '<span class="badge">Most people</span>' : ''}<span>${esc(f.s)}</span></li>`).join('')}</ul></section>
    ${combos.length ? `<section><h3>${svgI('layers')}Popular combinations</h3><p class="muted"><small>For questions where people could choose several answers: which answers were chosen together most often.</small></p>${combos.map(o => `<p><b>${o.i + 1}. ${esc(o.q.text)}</b></p><ul class="combo20">${o.top.map(([k, n]) => `<li><span>${esc(k)}</span><b>${n}</b></li>`).join('')}</ul>`).join('')}</section>` : ''}
    <section><h3>${svgI('note')}My analysis notes</h3><p class="muted"><small>Your own conclusions and next steps for this survey. Kept on this device; printed with the findings.</small></p><textarea id="anote" rows="4" maxlength="3000" placeholder="e.g. Street lighting is the top concern in every purok. Propose 20 new lights in the next budget."></textarea></section>`;
}
function findingsAfter(v) {
  $('#anote').value = LS('anotes20', {})[v.sv.id] || '';
  $('#anote').oninput = () => { const M = LS('anotes20', {}); if ($('#anote').value.trim()) M[v.sv.id] = $('#anote').value; else delete M[v.sv.id]; setLS('anotes20', M) };
}
let sheetAt = 0, sheetFor = '';
function sheetsView({sv, rows}) {
  if (!rows.length) return `<section><div class="empty">${svgI('file')}<p>No answer sheets match your filters.</p></div></section>`;
  const L = [...rows].reverse(); if (sheetFor !== sv.id + rows.length) { sheetFor = sv.id + rows.length; sheetAt = 0 }
  sheetAt = Math.max(0, Math.min(L.length - 1, sheetAt)); const r = L[sheetAt];
  return `<section class="one20"><div class="sec-head"><h3>${svgI('file')}Sheet ${sheetAt + 1} of ${L.length}</h3><div class="row"><button class="ghost" data-a20="prev" ${sheetAt ? '' : 'disabled'} aria-label="Previous sheet">${svgI('left')}</button><button class="ghost" data-a20="next" ${sheetAt < L.length - 1 ? '' : 'disabled'} aria-label="Next sheet">${svgI('right')}</button></div></div>
    <div class="row"><label class="searchbox">${svgI('search')}<input id="sjump" placeholder="Go to sheet ID" aria-label="Go to sheet ID"></label><small class="muted">Newest first. Use ← and → to flip.</small></div>
    <p class="one-meta"><span class="badge" data-notr>${esc(r.sheet_id)}</span><span>${when(r.created_at)}</span><span>${r.source === 'online' ? 'Online' : 'Paper'}</span><span>${r.answers.includes(null) ? 'Partly scanned' : 'Complete'}</span></p>
    <ol class="one-q">${sv.questions.map((q, i) => { const a = show(q, r.answers[i]); return `<li><span class="muted">${esc(q.text)}</span><b ${q.type === 'text' ? 'data-notr' : ''}>${a ? esc(a) : '<i class="muted">No answer</i>'}</b></li>` }).join('')}</ol></section>`;
}
function sheetsAfter({rows}) {
  if (!$('#sjump')) return;
  $('#sjump').onkeydown = e => { if (e.key !== 'Enter') return; const f = $('#sjump').value.trim().toLowerCase(), L = [...rows].reverse(), i = L.findIndex(r => r.sheet_id.toLowerCase() === f) >= 0 ? L.findIndex(r => r.sheet_id.toLowerCase() === f) : L.findIndex(r => r.sheet_id.toLowerCase().includes(f));
    if (i < 0) return toast('No sheet with that ID matches your filters', 'info'); sheetAt = i; $('#r').innerHTML = '' };
}
let sbsWith = '';
function sbsView({sv}) {
  const others = surveys.filter(s => s.id !== sv.id && s.questions.some(q => sv.questions.some(x => norm20(x.text) === norm20(q.text))));
  if (!others.length) return `<section><div class="empty">${svgI('layers')}<p>No other survey has the same questions. Side by side works when two surveys ask the same question word for word, for example this year and last year.</p></div></section>`;
  if (!others.some(s => s.id === sbsWith)) sbsWith = others[0].id;
  return `<section><div class="sec-head"><h3>${svgI('layers')}Two surveys side by side</h3></div><p class="muted"><small>Compares the questions both surveys ask word for word, for example this year and last year, or two puroks. The other survey uses all its answers.</small></p>
    <label>Compare with <select id="sbsS">${others.map(s => `<option value="${s.id}" ${s.id === sbsWith ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}</select></label></section><div id="sbsOut"><section><p class="muted">Loading…</p></section></div>`;
}
async function sbsAfter({sv, rows, t}) {
  const o = surveys.find(s => s.id === sbsWith); if (!o) return;
  const R = await allResponses(o.id), T2 = tally(o, R); if (!$('#sbsOut')) return;
  const pairs = t.map(x => [x, T2.find(y => norm20(y.q.text) === norm20(x.q.text) && y.q.type === x.q.type)]).filter(([x, y]) => y && x.q.type !== 'text');
  const top = x => x.base ? x.lines.reduce((a, l) => l.Votes > a.Votes ? l : a, x.lines[0]) : null;
  $('#sbsOut').innerHTML = `<section><div class="tbl"><table class="sbs20"><tr><th>Question</th><th>${esc(sv.title)}<small>${rows.length} people</small></th><th>${esc(o.title)}<small>${R.length} people</small></th></tr>
    ${pairs.map(([x, y]) => { const a = top(x), b = top(y), sa = ORDERED.includes(x.q.type) ? scoreOf(x) : null, sb = ORDERED.includes(y.q.type) ? scoreOf(y) : null;
      return `<tr><td>${esc(x.q.text)}</td><td>${a ? `<b>${esc(a.Answer)}</b><small>${a.Percentage}%${sa != null ? ` · score ${sa}` : ''}</small>` : '—'}</td><td>${b ? `<b>${esc(b.Answer)}</b><small>${b.Percentage}%${sb != null ? ` · score ${sb}` : ''}${sa != null && sb != null ? ` <span class="delta ${sa >= sb ? 'up' : 'down'}">${sa - sb > 0 ? '+' : ''}${sa - sb} for ${esc(sv.title.slice(0, 20))}</span>` : ''}</small>` : '—'}</td></tr>` }).join('')}</table></div>
    <p class="muted"><small>${pairs.length} matching question(s).</small></p></section>`;
}
// Comments: mood, filter by mood, longest first, CSV
const MOOD = {pos:/\b(thank|thanks|salamat|good|great|nice|maganda|mabuti|mabait|maayos|malinis|clean|helpful|happy|satisfied|love|ok|okay|ayos)\b/i, neg:/\b(late|slow|dirty|marumi|sira|broken|problem|problema|bad|poor|pangit|mabagal|baha|flood|dark|madilim|noisy|maingay|rude|walang|wala|delay|mahal|corrupt)\b/i, sug:/\b(please|pls|sana|need|needs|fix|ayusin|kulang|more|dagdag|add|should|dapat|improve|request)\b/i};
const moodOf = t => MOOD.neg.test(t) ? 'neg' : MOOD.sug.test(t) ? 'sug' : MOOD.pos.test(t) ? 'pos' : 'neu';
const MOODL = {pos:'Positive', neg:'Complaint', sug:'Suggestion', neu:'Other'};
const baseCommentsAfter20 = commentsAfter;
commentsAfter = function (v) {
  baseCommentsAfter20(v);
  const items = $$('.clist li[data-text]'); if (!items.length) return;
  const cnt = {pos:0, neg:0, sug:0, neu:0};
  items.forEach((li, i) => { const m = moodOf(li.dataset.text); cnt[m]++; li.dataset.mood = m; li.dataset.ord = i; li.querySelector('.ct').insertAdjacentHTML('afterend', `<span class="mood ${m}">${MOODL[m]}</span>`) });
  $('#conly').closest('.row').insertAdjacentHTML('beforeend', `<label>Mood <select id="cmood"><option value="">All</option>${Object.keys(MOODL).map(k => `<option value="${k}">${MOODL[k]} (${cnt[k]})</option>`).join('')}</select></label><label>Order <select id="csort"><option value="">As saved</option><option value="long">Longest first</option></select></label><button class="ghost small" data-a20="ccsv">${svgI('dl')}Download CSV</button>`);
  const apply = () => { const m = $('#cmood').value; if (m) { let n = 0; items.forEach(li => { if (li.dataset.mood !== m) li.hidden = true; n += !li.hidden }); $('#ccount').textContent = `${n} of ${items.length} shown` } };
  $('#cfind').addEventListener('input', apply); $('#conly').addEventListener('change', apply);
  $('#cmood').onchange = () => $('#cfind').dispatchEvent(new Event('input'));
  $('#csort').onchange = () => $$('.clist').forEach(ul => [...ul.querySelectorAll('li[data-text]')].sort((a, b) => $('#csort').value ? b.dataset.text.length - a.dataset.text.length : a.dataset.ord - b.dataset.ord).forEach(li => ul.append(li)));
};
// Scores: change in 30 days, weekly trend, CSV, print
const baseScoresView20 = scoresView;
scoresView = function (v) {
  const html = baseScoresView20(v), qs = v.t.filter(x => ORDERED.includes(x.q.type) && scoreOf(x) != null); if (!qs.length) return html;
  const inR = (r, a, b) => { const d = new Date(r.created_at); return d >= a && d < b }, now = new Date(Date.now() + 864e5);
  const A = tally(v.sv, v.rows.filter(r => inR(r, daysAgo(59), daysAgo(29)))), B = tally(v.sv, v.rows.filter(r => inR(r, daysAgo(29), now)));
  const ch = qs.map(x => { const i = x.n - 1, a = A[i] && scoreOf(A[i]), b = B[i] && scoreOf(B[i]); return {x, a, b} });
  const weeks = Array.from({length:8}, (_, k) => [daysAgo(7 * (8 - k) - 1), daysAgo(7 * (7 - k) - 1)]); weeks[7][1] = now;
  const W = weeks.map(([a, b]) => tally(v.sv, v.rows.filter(r => inR(r, a, b))));
  const cell = s => s == null ? '<td class="muted">—</td>' : `<td class="tr20 ${grade(s)[0]}">${s}</td>`;
  return html + `<section><div class="sec-head"><h3>${svgI('clock')}Change in the last 30 days</h3><div class="row"><button class="ghost small" data-a20="scsv">${svgI('dl')}Download CSV</button><button class="ghost small" data-a20="sprint">${svgI('print')}Print</button></div></div><p class="muted"><small>Last 30 days compared with the 30 days before, using your filters.</small></p>
    <ul class="chg20">${ch.map(({x, a, b}) => `<li><span>${esc(x.q.text)}</span>${a != null && b != null ? `<span>${a} → <b>${b}</b></span><span class="delta ${b > a ? 'up' : b < a ? 'down' : 'flat'}">${b - a > 0 ? '+' : ''}${b - a}</span>` : '<span class="muted"><small>Not enough answers in both periods</small></span>'}</li>`).join('')}</ul></section>
    <section><h3>${svgI('cal')}Weekly scores (last 8 weeks)</h3><div class="tbl"><table class="trend20"><tr><th>Question</th>${weeks.map(([a]) => `<th>${a.getDate()} ${MON[a.getMonth()]}</th>`).join('')}</tr>${qs.map(x => `<tr><td>${x.n}. ${esc(x.q.text)}</td>${W.map(w => cell(w[x.n - 1]?.base ? scoreOf(w[x.n - 1]) : null)).join('')}</tr>`).join('')}</table></div><p class="muted"><small>Each column is the week starting that day. Empty weeks had no answers.</small></p></section>`;
};
const baseGroupsView20 = groupsView;
groupsView = v => baseGroupsView20(v).replace('<div class="tbl gtbl">', `<div class="row"><button class="ghost small" data-a20="gcsv">${svgI('dl')}Download CSV</button><button class="ghost small" data-a20="gprint">${svgI('print')}Print</button></div><div class="tbl gtbl">`);
const tableRows = tbl => [...tbl.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.innerText.replace(/\s+/g, ' ').trim()));
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a20]'); if (!b || !$('#r')) return;
  const a = b.dataset.a20, v = await currentView(); if (!v) return;
  const name = fileName(v.sv.title), view = $('#r [data-x19v]');
  if (a === 'fcopy') toast(await copyText(findingsText(v) + (LS('anotes20', {})[v.sv.id] ? `\n\nNotes:\n${LS('anotes20', {})[v.sv.id]}` : '')) ? 'Findings copied' : 'Could not copy');
  if (a === 'fspeak') speak(findingsOf(v).F.map(f => f.s).join(' '));
  if (a === 'fprint') { const N = LS('anotes20', {})[v.sv.id]; printHtml(`<div class="report"><h1>${esc(v.sv.title)}: key findings</h1><p class="rsub">${esc(orgName())} · ${v.rows.length} respondent(s) · ${when(new Date())}</p><ul>${findingsOf(v).F.map(f => `<li>${esc(f.s)}</li>`).join('')}</ul>${N ? `<h3>Notes</h3><p style="white-space:pre-wrap">${esc(N)}</p>` : ''}</div>`) }
  if (a === 'prev' || a === 'next') { sheetAt += a === 'next' ? 1 : -1; $('#r').innerHTML = '' }
  if (a === 'ccsv') { const rows = [['Question', 'Sheet', 'Answer', 'Mood']]; v.sv.questions.forEach((q, i) => { if (q.type !== 'text') return; v.rows.forEach(r => { const t = r.answers[i]; if (typeof t === 'string' && t.trim()) rows.push([`${i + 1}. ${q.text}`, r.sheet_id, t.trim(), MOODL[moodOf(t)]]) }) }); saveFile(`${name}-comments.csv`, csvOf(rows), 'text/csv') }
  if (a === 'scsv') { const rows = [['Question', 'Score (0-100)', 'Rating', 'Answers']]; v.t.forEach(x => { const s = ORDERED.includes(x.q.type) ? scoreOf(x) : null; if (s != null) rows.push([`${x.n}. ${x.q.text}`, s, grade(s)[1], x.lines.reduce((p, l) => p + l.Votes, 0)]) }); saveFile(`${name}-scores.csv`, csvOf(rows), 'text/csv') }
  if (a === 'gcsv' && $('.gtbl table')) saveFile(`${name}-groups.csv`, csvOf(tableRows($('.gtbl table'))), 'text/csv');
  if ((a === 'sprint' || a === 'gprint') && view) { const c = view.cloneNode(true); c.querySelectorAll('svg,details,button,select,.kpi-i,label').forEach(x => x.remove());
    printHtml(`<div class="report insprint"><h1>${esc(v.sv.title)}: ${a === 'sprint' ? 'scores' : 'groups'}</h1><p class="rsub">${esc(orgName())} · ${v.rows.length} respondent(s) · ${when(new Date())}</p>${c.innerHTML}</div>`) }
});
document.addEventListener('keydown', e => {
  if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || window.resTab !== 'one' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('.modal-back,.present')) return;
  const b = $(`[data-a20="${e.key === 'ArrowRight' ? 'next' : 'prev'}"]`); if (b && !b.disabled) { e.preventDefault(); b.click() }
});
const baseResults20 = results;
results = async function () {
  const hadFind = !!window.pendingFind;
  await baseResults20();
  if (!$('#flt')) return;
  xtab('fnd', 'Findings', 'spark', findingsView, findingsAfter);
  xtab('one', 'Sheets', 'file', sheetsView, sheetsAfter);
  xtab('sbs', 'Side by side', 'layers', sbsView, sbsAfter);
  $('#r').addEventListener('change', e => { if (e.target.id === 'sbsS') { sbsWith = e.target.value; $('#r').innerHTML = '' } });
  $('.tabs').insertAdjacentHTML('afterend', `<button class="ghost present-btn focus-btn" id="rfocus">${svgI('focus')}Focus</button>`);
  $('#rfocus').onclick = () => focusMode();
  // 53. Remember the last tab
  $('.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setLS('rtab20', b.dataset.xtab || b.dataset.t || 'sum') });
  const last = LS('rtab20', 'sum');
  if (last !== 'sum' && !hadFind) waitFor('.tabs button.on', 4000).then(() => { if ($('.tabs button.on')?.dataset.t === 'sum') $(`.tabs [data-xtab="${last}"], .tabs [data-t="${last}"]`)?.click() });
};

/* ===== Team: 54. export users CSV, 55. copy all emails, 56. activity by day, 57. activity summary, 58. deletions highlighted,
         59. account sign-in details ===== */
const baseUsers20 = users;
users = async function () {
  await baseUsers20();
  if (!$('#ul')) return;
  $('.rolechips')?.insertAdjacentHTML('afterend', `<div class="row"><button class="ghost small" id="ucsv">${svgI('dl')}Download list (CSV)</button><button class="ghost small" id="umail">${svgI('copy')}Copy all emails</button></div>`);
  const list = async () => { const r = await db.from('profiles').select('*'); return (r.data || []).sort((a, b) => (a.email || '').localeCompare(b.email || '')) };
  $('#ucsv').onclick = async () => { const L = await list(), W = {}; (await allResponses()).forEach(r => { if (r.verified_by && new Date(r.created_at) >= daysAgo(6)) W[r.verified_by] = (W[r.verified_by] || 0) + 1 });
    saveFile(`users-${today20()}.csv`, csvOf([['Email', 'Role', 'Sheets in the last 7 days'], ...L.map(u => [u.email, u.role, W[u.id] || 0])]), 'text/csv') };
  $('#umail').onclick = async () => { const L = await list(); toast(await copyText(L.map(u => u.email).filter(Boolean).join(', ')) ? `${L.length} email(s) copied` : 'Could not copy') };
};
const baseActivity20 = activity;
activity = async function () {
  await baseActivity20();
  const logs = $$('.log'); if (!logs.length) return;
  const r = await db.from('audit_log').select('action,created_at').order('created_at', {ascending:false}).limit(150); const D = r.data || [];
  if (D.length !== logs.length) return;
  const label = k => k === today20() ? 'Today' : k === day(daysAgo(1)) ? 'Yesterday' : fmtDay(k);
  let prev = ''; logs.forEach((l, i) => { const k = day(D[i].created_at); l.dataset.day = k; if (k !== prev) l.insertAdjacentHTML('beforebegin', `<h4 class="dayh" data-dayh="${k}">${label(k)}</h4>`); prev = k;
    if (/delet|remov|undid/i.test(D[i].action)) l.classList.add('del20') });
  const c = {}; D.forEach(x => c[x.action] = (c[x.action] || 0) + 1);
  $('.actfilter')?.insertAdjacentHTML('afterend', `<div class="chips actsum">${Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `<span class="badge ${/delet|remov/i.test(k) ? 'warn' : ''}">${n} × ${esc(k)}</span>`).join('')}</div>`);
  const heads = () => $$('.dayh').forEach(h => h.hidden = !logs.some(l => l.dataset.day === h.dataset.dayh && !l.hidden));
  ['#afind', '#aact', '#aper'].forEach(s => $(s)?.addEventListener(s === '#afind' ? 'input' : 'change', () => setTimeout(heads)));
};
const baseAccount20 = account;
account = function () {
  baseAccount20();
  const a = $('.acct div'); if (!a || !me) return;
  const last = me.last_sign_in_at, made = me.created_at;
  if (last || made) a.insertAdjacentHTML('beforeend', `<small class="muted">${last ? `Last signed in ${when(last)}` : ''}${last && made ? ' · ' : ''}${made ? `Account since ${fmtDay(made)}` : ''}</small>`);
};

/* ----- Search palette extras: 60. language, colour, contrast and spacing switches (plus the new pages and tools) ----- */
window.PALETTE_EXTRA = [...(window.PALETTE_EXTRA || []),
  {g:'Tools', label:pref('lang') === 'fil' ? 'Switch to English' : 'Switch to Filipino', icon:'globe', run:() => { setPref('lang', pref('lang') === 'fil' ? 'en' : 'fil'); location.reload() }},
  {g:'Tools', label:'Change the colour', icon:'spark', run:() => { const n = ACCENTS[(ACCENTS.indexOf(pref('accent')) + 1) % ACCENTS.length]; setPref('accent', n); toast(`Colour: ${n}`, 'info') }},
  {g:'Tools', label:pref('contrast') ? 'Turn off high contrast' : 'Turn on high contrast', icon:'sun', run:() => { setPref('contrast', !pref('contrast')); toast(pref('contrast') ? 'High contrast on' : 'High contrast off', 'info') }},
  {g:'Tools', label:pref('density') === 'compact' ? 'Comfortable spacing' : 'Compact spacing', icon:'rows', run:() => { setPref('density', pref('density') === 'compact' ? 'comfy' : 'compact'); toast(pref('density') === 'compact' ? 'Compact spacing' : 'Comfortable spacing', 'info') }},
  {g:'Tools', label:'Focus mode (hide the menu)', icon:'focus', run:() => focusMode()},
  {g:'Tools', label:'Add to my to-do list', icon:'plus', run:quickTodo},
  {g:'Actions', label:'Key findings in plain words', icon:'spark', run:async () => { goPage('Results'); (await waitFor('[data-x19="fnd"]'))?.click() }},
  {g:'Actions', label:'Read the sheets one by one', icon:'file', run:async () => { goPage('Results'); (await waitFor('[data-x19="one"]'))?.click() }},
  {g:'Actions', label:'Compare two sheets', icon:'layers', when:() => $('nav button[data-n="Verify"]'), run:async () => { goPage('Verify'); (await waitFor('#cmp20'))?.scrollIntoView({behavior:'smooth'}); setTimeout(() => $('#ca')?.focus(), 300) }},
  {g:'Actions', label:'Customise the dashboard', icon:'layers', run:customiseDash},
  {g:'Actions', label:'Set the team goal for today', icon:'target', when:() => role === 'admin', run:goalEditor}
];

/* ----- What's new ----- */
whatsNew = function () {
  try { localStorage.setItem('seenVersion', APP_VERSION) } catch {}
  const f = (i, t, d) => `<li><span class="wn-i">${svgI(i)}</span><div><b>${t}</b><p class="muted">${d}</p></div></li>`;
  modal(`What's new in version ${APP_VERSION}`, `<ul class="wn">
    ${f('spark', 'Results: Findings, Sheets and Side by side', 'Findings writes the results in plain sentences you can copy, print or hear. Sheets lets you flip through the answer sheets one by one. Side by side compares two surveys, such as this year and last year.')}
    ${f('star', 'More from Scores, Comments and Groups', 'Score change over 30 days and a weekly trend. Comments sorted by mood (complaint, suggestion, positive). Downloads and printing for each.')}
    ${f('target', 'Dashboard', 'Team goal for today (set by an admin), new answers since your last visit, today by hour, surveys closing soon, quote of the week, and choose which cards to show.')}
    ${f('check', 'Surveys', 'Sort and compact list, ready check, copy questions as text, read aloud, copy questions from another survey, find a question, and drafts saved as you type.')}
    ${f('layers', 'Checking and scanning', 'Compare two sheets side by side, previous/next sheet, open a sheet in Results, copy the session list, and a break reminder.')}
    ${f('focus', 'Everywhere', 'Focus mode (Alt+F), quick to-do (Alt+N), the app reopens on your last page, connection messages, and quick switches in Ctrl+K.')}
  </ul><p class="muted"><small>Also: users list download, activity grouped by day, deletions highlighted, and your last sign-in on the Account page.</small></p><button id="wnok" autofocus>Got it</button>`, 'wnmodal');
  $('#wnok').onclick = () => $('.modal-back')?.close();
};

/* ----- Start: reopen on the last page you used ----- */
window.bootApp = (base => () => base().then(async () => { const p = localStorage.getItem('lastPage20'); if (typeof me === 'undefined' || !me || !p || p === 'Dashboard' || !$(`nav button[data-n="${p}"]`)) return;
  await waitFor('#custD', 8000); if ($('nav button.on')?.dataset.n === 'Dashboard') goPage(p) }))(window.bootApp);
bootApp();
