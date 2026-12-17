/* ---------- Settings page ---------- */
let installEvent = null;
const v_ok = (k, v) => typeof v === typeof PREF_DEFAULTS[k] ? v : undefined;   // only accept a value of the right kind
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e });

async function settings() {
  const seg = (key, opts) => `<div class="tabs" role="group">${opts.map(([v, l]) => `<button data-pref="${key}" data-v="${v}" class="${String(pref(key)) === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const sw = (key, label, hint) => `<label class="switch"><input type="checkbox" data-ck="${key}" ${pref(key) ? 'checked' : ''}>${label}</label>${hint ? `<p class="muted"><small>${hint}</small></p>` : ''}`;
  await load();
  let queued = 0; try { queued = (await Outbox.all()).length } catch {}
  let used = ''; try { const e = await navigator.storage?.estimate?.(); if (e?.usage) used = `${(e.usage / 1048576).toFixed(1)} MB used by this app on this device.` } catch {}
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const active = surveys.filter(s => !s.archived);
  main.innerHTML = `<h2>Settings</h2>
  <section><h3>Appearance</h3>
    <label>Language</label>${seg('lang', [['en', 'English'], ['fil', 'Filipino']])}
    <label>Theme</label>${seg('theme', [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']])}
    <label>Text size</label>${seg('size', [['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']])}
    <label>Colour</label>${seg('accent', [['blue', 'Blue'], ['green', 'Green'], ['purple', 'Purple'], ['orange', 'Orange'], ['red', 'Red']])}
    <label>Spacing</label>${seg('density', [['comfy', 'Comfortable'], ['compact', 'Compact']])}
    <label>Font</label>${seg('font', [['default', 'Default'], ['system', 'Your phone\'s font'], ['readable', 'Easy to read']])}
    <label>Date and time style</label>${seg('datefmt', [['local', 'Phone default'], ['dmy', '16/12/2026'], ['long', '16 Dec 2026'], ['iso', '2026-12-16']])}
    ${sw('contrast', 'High contrast', 'Stronger borders and text colours, easier to read in bright sunlight.')}
    ${sw('motion', 'Animations', 'Turn off if the app feels slow on an older phone.')}
  </section>
  ${canScan() ? `<section><h3>Scanning</h3>
    ${sw('sound', 'Play a sound when a sheet is read', 'A short beep and vibration tell you a sheet was saved or needs checking.')}
    <label>How long to hold the sheet still</label>
    ${seg('hold', [['fast', 'Fast'], ['normal', 'Normal'], ['careful', 'Careful']])}
    <p class="muted"><small><b>Fast</b> reads as soon as the squares and QR are found. <b>Careful</b> waits longer to avoid blurry reads while you move the sheet.</small></p>
    ${sw('vibrate', 'Vibrate when a sheet is read')}
    ${sw('wake', 'Keep the screen on while the camera is open', 'Stops the phone from locking in the middle of a batch. Uses a little more battery.')}
    ${sw('autocam', 'Start the camera when I open Scan', 'Saves one tap. The phone may still ask for camera permission.')}
    <label>Pause the camera after unreadable tries in a row</label>${seg('pause', [['0', 'Never'], ['3', '3'], ['5', '5'], ['8', '8']])}
    ${sw('autosave', 'Save clean sheets automatically', 'When off, every scanned sheet waits for you to press Confirm, even if all marks are clear.')}
    <label>How dark must a mark be?</label>
    ${seg('sens', [['strict', 'Strict'], ['normal', 'Normal'], ['sensitive', 'Sensitive']])}
    <p class="muted"><small><b>Strict</b> asks you to check more rows. <b>Normal</b> suits pen and firm pencil. <b>Sensitive</b> accepts light pencil and ticks, but may count a faint smudge as an answer, so look closely at the rows it flags. Clearly unclear rows are always flagged for you.</small></p>
    <label>Camera</label>${seg('camera', [['environment', 'Back camera'], ['user', 'Front camera']])}
    <label>Survey to open first</label>
    <select data-sel="survey"><option value="">The newest survey</option>${active.map(s => `<option value="${s.id}" ${pref('survey') === s.id ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}</select>
  </section>` : ''}
  <section><h3>Printing</h3>
    <label>Paper size for sheets and reports</label>
    <select data-sel="paper">${[['A4', 'A4 (210 × 297 mm)'], ['Letter', 'Letter / short bond (8.5 × 11 in)'], ['Legal', 'Legal (8.5 × 14 in)'], ['Long', 'Long bond (8.5 × 13 in)']].map(([v, l]) => `<option value="${v}" ${pref('paper') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <p class="muted"><small>Pick the paper in your printer. Each sheet is scaled to fit one page, and the scanner reads any size.</small></p>
  </section>
  ${role === 'admin' ? `<section><h3>Organization</h3>
    ${orgReady ? '' : '<p class="summary">This needs a one-time database update. Run <b>schema-update-v7.sql</b> in Supabase (SQL Editor), then reload.</p>'}
    <p class="muted"><small>These are saved for everyone who uses this system.</small></p>
    <label>Barangay or organization name <input id="o1" maxlength="80" value="${esc(orgCfg.org_name)}" placeholder="Survey Tally"></label>
    <label>Tagline or contact line <input id="o2" maxlength="120" value="${esc(orgCfg.org_tagline)}" placeholder="Scan · Tally · Report"></label>
    <label>Message at the bottom of public survey pages <textarea id="o3" maxlength="300" placeholder="Questions? Call the barangay hall at ...">${esc(orgCfg.public_note)}</textarea></label>
    <label>Instructions pre-filled for every new survey <textarea id="o4" maxlength="300" placeholder="Shade the circle completely. Use a dark pen or pencil.">${esc(orgCfg.default_instructions)}</textarea></label>
    <button id="osave" ${orgReady ? '' : 'disabled'}>Save organization settings</button>
  </section>` : ''}
  <section><h3>Results</h3>
    <label>Date range shown when you open Results</label>${seg('range', [['all', 'All time'], ['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days']])}
    <label>Show answers in the summary as</label>${seg('show', [['both', 'Count and %'], ['count', 'Count only'], ['pct', '% only']])}
    <label>Order of answers in the summary</label>${seg('order', [['written', 'As written'], ['votes', 'Most votes first']])}
    <p class="muted"><small>The leading answer is marked with a star either way.</small></p>
    <label>Rows per page in the Responses list</label>${seg('rows', [['25', '25'], ['50', '50'], ['100', '100']])}
  </section>
  ${role === 'admin' ? `<section><h3>Safety</h3>
    <label>Remind me to download a backup</label>${seg('backup', [['7', 'Every week'], ['14', 'Every 2 weeks'], ['30', 'Every month'], ['0', 'Never']])}
    <p class="muted"><small>${(() => { const t = +localStorage.getItem('lastBackup'); return t ? 'Last backup downloaded on this device: ' + new Date(t).toLocaleDateString() + '.' : 'No backup has been downloaded on this device yet.' })()}</small></p>
    <label>Sign out automatically when nobody touches the phone</label>${seg('idle', [['0', 'Never'], ['15', '15 min'], ['30', '30 min'], ['60', '1 hour']])}
    <p class="muted"><small>Good for shared phones. Sheets waiting to upload are kept.</small></p>
  </section>` : ''}
  <section><h3>This device</h3>
    ${queued ? `<p><b>${queued}</b> scanned sheet(s) are waiting to upload. <button class="ghost" id="ob">Open upload list</button></p>` : '<p class="muted">Nothing is waiting to upload.</p>'}
    ${installed ? '<p class="good">This app is installed on your device.</p>' : installEvent ? '<button id="inst">Install this app</button>' : ios ? '<p class="muted"><small>To install on iPhone or iPad: tap Share, then <b>Add to Home Screen</b>.</small></p>' : '<p class="muted"><small>To install: open this website in Chrome and choose <b>Install app</b> or <b>Add to Home screen</b>.</small></p>'}
    <p class="muted"><small>${used}</small></p>
    <div class="row"><button class="ghost" id="clr">Clear the saved offline copy</button><button class="ghost" id="rst">Reset these settings</button></div>
    <div class="row"><button class="ghost" id="sexp">Save my settings to a file</button><button class="ghost" id="simp">Load settings from a file</button><input type="file" id="sf" accept=".json,application/json" hidden></div>
    <p class="muted"><small>Handy when you set up a new phone. The file holds only the choices on this page, no survey data.</small></p>
    <p class="muted"><small>The offline copy lets the app open with no signal. It is filled again next time you are online. Sheets waiting to upload are not deleted.</small></p>
  </section>
  <section><h3>Keyboard shortcuts</h3><p class="muted">On a computer: press <b>g</b> then <b>d</b> (Dashboard), <b>s</b> (Scan), <b>v</b> (Verify), <b>r</b> (Results), <b>u</b> (Surveys) or <b>t</b> (Settings). Press <b>/</b> to search and <b>?</b> for help.</p></section>
  <section><h3>About</h3><p class="muted">Signed in as ${esc(me.email)} (${esc(role)}).<br>Survey Tally System, version 17.</p></section>`;
  main.onclick = e => {
    const b = e.target.closest('[data-pref]'); if (!b) return;
    const v = b.dataset.v; setPref(b.dataset.pref, ['sound', 'autosave', 'autocam', 'vibrate', 'wake', 'motion', 'contrast'].includes(b.dataset.pref) ? v === 'true' : v);
    if (b.dataset.pref === 'lang') return location.reload();                  // the screen text is switched when the page loads
    settings();
  };
  main.onchange = e => {
    const t = e.target;
    if (t.dataset.ck) setPref(t.dataset.ck, t.checked);
    if (t.dataset.sel) setPref(t.dataset.sel, t.value);
  };
  if ($('#ob')) $('#ob').onclick = () => { const o = $('#outbox'); if (o && !o.classList.contains('open')) o.querySelector('.pill').click(); o?.scrollIntoView() };
  if ($('#inst')) $('#inst').onclick = async () => { installEvent.prompt(); await installEvent.userChoice; installEvent = null; settings() };
  $('#clr').onclick = () => { if (!confirm('Clear the saved offline copy? You will need internet the next time you open the app.')) return; Object.keys(localStorage).filter(k => k.startsWith('cache:')).forEach(k => localStorage.removeItem(k)); toast('Saved copy cleared') };
  $('#rst').onclick = () => { if (!confirm('Reset theme, text size, scanning and printing settings on this device?')) return; Object.keys(localStorage).filter(k => k.startsWith('pref:')).forEach(k => localStorage.removeItem(k)); applyPrefs(); settings(); toast('Settings reset') };
  $('#sexp').onclick = () => { const o = {}; Object.keys(PREF_DEFAULTS).filter(k => k !== 'survey').forEach(k => o[k] = pref(k)); saveFile('survey-tally-settings.json', JSON.stringify({app:'survey-tally', prefs:o}, null, 2), 'application/json') };
  $('#simp').onclick = () => $('#sf').click();
  $('#sf').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const d = JSON.parse(await f.text()); if (d.app !== 'survey-tally' || !d.prefs) throw 0; Object.entries(d.prefs).filter(([k]) => k in PREF_DEFAULTS && k !== 'survey' && v_ok(k, d.prefs[k]) !== undefined).forEach(([k, v]) => setPref(k, v)) }
    catch { return alert('That is not a settings file from this app.') }
    toast('Settings loaded'); location.reload();
  };
  if ($('#osave')) $('#osave').onclick = async () => {
    const vals = {org_name:$('#o1').value.trim(), org_tagline:$('#o2').value.trim(), public_note:$('#o3').value.trim(), default_instructions:$('#o4').value.trim()};
    const put = Object.entries(vals).filter(([, v]) => v).map(([key, value]) => ({key, value, updated_at:new Date().toISOString()})), del = Object.entries(vals).filter(([, v]) => !v).map(([k]) => k);
    try {
      if (put.length) ok(await db.from('app_settings').upsert(put, {onConflict:'key'}));
      for (const k of del) ok(await db.from('app_settings').delete().eq('key', k));
    } catch { return }
    audit('Changed organization settings', Object.keys(vals).filter(k => vals[k]).join(', ') || 'cleared'); await loadOrg(); toast('Organization settings saved');
  };
}
