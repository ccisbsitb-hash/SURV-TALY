/* ---------- Word (.docx) import, continuous scanning, duplicate IDs ---------- */
const lib = (name, src) => window[name] ? Promise.resolve() : new Promise((done, fail) => {
  const e = document.createElement('script'); e.src = src; e.onload = done; e.onerror = () => fail(Error('Check your internet connection.')); document.head.append(e);
});

// Turns Word content into the editable "type | question | choice; choice" lines.
const BOX = /[☐☑☒□■○◯●❑❒]|\(\s*\)|\[\s*\]|_{2,}(?=\s*\S)/;
const clean = t => t.replace(/\|/g, '/').replace(/_{2,}/g, '').replace(/\s+/g, ' ').trim();
function docxToLines(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html'), qs = [];
  doc.querySelectorAll('input[type=checkbox]').forEach(x => x.replaceWith('☐ '));
  let q = null;
  const add = text => qs.push(q = {text:clean(text.replace(/^\s*(\d+|[ivx]+)[.)]\s*/i, '')), choices:[]});
  const choice = c => { c = clean(c.replace(/^\s*[a-h][.)]\s+/i, '').replace(/[;,]+\s*$/, '').replace(/;/g, ',')); if (c && q) q.choices.push(c) };
  const line = (raw, depth) => {
    const t = raw.trim(); if (!t) return;
    if (BOX.test(t)) {
      const [head, ...rest] = t.split(new RegExp(BOX.source, 'g'));
      if (head.trim()) /[?:]\s*$|^\d+[.)]/.test(head.trim()) ? add(head) : choice(head);
      rest.forEach(choice);
    } else if (q && (depth > 1 || /^[a-h][.)]\s+/i.test(t))) choice(t);
    else if (/^\d+[.)]\s*\S|\?\s*(\(.*\))?$|:\s*_*$|_{3,}$/.test(t) || depth === 1) add(t);
    else if (q && t.length < 60) choice(t);
  };
  const walk = el => {
    for (const n of el.children) {
      if (n.tagName === 'TABLE') {
        const rows = [...n.rows].map(r => [...r.cells].map(c => clean(c.textContent)));
        const head = rows[0]?.slice(1) || [];
        if (head.length >= 2 && head.every(Boolean) && rows.slice(1).every(r => r.slice(1).every(c => !c.replace(new RegExp(BOX.source, 'g'), '').trim() || /^\d$/.test(c))))
          rows.slice(1).forEach(r => { if (r[0]) { add(r[0]); q.choices = [...head]; q.grid = true } });
        else [...n.rows].forEach(r => [...r.cells].forEach(c => c.children.length ? walk(c) : line(c.textContent, 0)));
        q = null;
      } else if (n.tagName === 'OL' || n.tagName === 'UL') {
        for (const li of n.children) {
          let depth = 1; for (let p = li.parentElement.parentElement; p && p.tagName === 'LI'; p = p.parentElement.parentElement) depth++;
          line([...li.childNodes].filter(c => !/^(OL|UL)$/.test(c.nodeName)).map(c => c.textContent).join(''), depth);
          walk(li);
        }
      } else if (/^(P|H\d)$/.test(n.tagName)) {
        n.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
        n.textContent.split('\n').forEach(t => line(t, 0));
      }
    }
  };
  walk(doc.body);
  return qs.filter(x => x.text && (x.choices.length || /\?|:|\w/.test(x.text))).map(x => {
    const c = x.choices, low = c.join(' ').toLowerCase();
    const type = c.length < 2 ? 'text' : /^yes no$/.test(low) ? 'yesno' : x.grid || /agree|satisf/.test(low) ? (c.length === 5 && /agree/.test(low) ? 'likert' : 'single') : /all that apply|check all|select all/i.test(x.text) ? 'multi' : 'single';
    return [type, x.text, type === 'text' || PRESET[type] ? '' : c.join('; ')].filter(Boolean).join(' | ');
  });
}


/* ---------- Survey builder extras: templates, Word import, preview ---------- */
const TEMPLATES = {
  'Barangay / community needs': {title:'Community Needs Survey', description:'Shade one circle per question. Your answers help us plan services.', lines:[
    'single | Age group | Under 18; 18-29; 30-44; 45-59; 60 and above',
    'single | Gender | Female; Male; Prefer not to say',
    'single | Which service needs the most improvement? | Health; Education; Roads; Peace and order; Livelihood; Other',
    'multi | Which programs have you joined this year? (check all that apply) | Health mission; Feeding; Clean-up drive; Livelihood training; None',
    'likert | I feel safe in my neighborhood.',
    'likert | Barangay officials are approachable.',
    'rating | Overall, how would you rate barangay services?',
    'yesno | Do you know where to report a complaint?',
    'single | How do you prefer to receive announcements? | Text message; Facebook; Posters; Word of mouth',
    'text | What is one thing we should fix first?']},
  'Service satisfaction': {title:'Service Satisfaction Survey', description:'Shade one circle per question.', lines:[
    'single | Which service did you avail today? | Permit; Clearance; Certificate; Payment; Other',
    'single | How long did you wait? | Under 15 minutes; 15-30 minutes; 30-60 minutes; Over 1 hour',
    'likert | The staff were courteous.',
    'likert | The process was easy to understand.',
    'likert | The waiting area was clean and comfortable.',
    'rating | Overall satisfaction',
    'yesno | Would you recommend this office to others?',
    'text | How can we serve you better?']},
  'Event feedback': {title:'Event Feedback', description:'Tell us how we did.', lines:[
    'rating | How would you rate the event overall?',
    'likert | The program was well organized.',
    'likert | The venue was comfortable.',
    'single | How did you hear about the event? | Facebook; Friends; Poster; Other',
    'yesno | Would you attend again?',
    'text | What should we improve?']},
  'Customer feedback': {title:'Customer Feedback', description:'Shade one circle per question.', lines:[
    'single | How often do you buy from us? | First time; Monthly; Weekly; Daily',
    'likert | The products are good value for money.',
    'likert | Staff are helpful.',
    'rating | How likely are you to recommend us?',
    'multi | What do you like most? (check all that apply) | Price; Quality; Service; Location',
    'text | Anything else you want to tell us?']},
  'Health program feedback': {title:'Health Program Feedback', description:'Shade one circle per question.', lines:[
    'single | Which service did you use? | Check-up; Vaccination; Prenatal care; Medicine; Other',
    'likert | The health workers treated me with respect.',
    'likert | I received the service I needed.',
    'single | How long did you wait? | Under 15 minutes; 15-30 minutes; 30-60 minutes; Over 1 hour',
    'yesno | Was the medicine or service free of charge?',
    'rating | Overall, how satisfied are you?',
    'text | What can we do better?']},
  'School / student satisfaction': {title:'Student Satisfaction Survey', description:'Shade one circle per question.', lines:[
    'single | Grade or year level | Grade 7-8; Grade 9-10; Grade 11-12; College',
    'likert | My teachers explain lessons clearly.',
    'likert | I feel safe at school.',
    'likert | The school facilities are in good condition.',
    'multi | Which subjects do you need more help with? | Math; Science; English; Filipino; Technology',
    'rating | Overall, how would you rate your school?',
    'text | One thing you would change?']},
  'Livelihood training evaluation': {title:'Livelihood Training Evaluation', description:'Shade one circle per question.', lines:[
    'single | Which training did you attend? | Food processing; Sewing; Farming; Computer; Other',
    'likert | The trainer explained clearly.',
    'likert | The materials were enough.',
    'likert | I can use what I learned to earn income.',
    'yesno | Would you join another training?',
    'rating | Overall rating of the training',
    'text | What other training do you want?']},
  'Disaster preparedness': {title:'Disaster Preparedness Survey', description:'Shade one circle per question.', lines:[
    'multi | Which hazards affect your home? (check all that apply) | Flood; Typhoon; Earthquake; Landslide; Fire',
    'yesno | Does your family have an emergency plan?',
    'yesno | Do you have a go-bag ready?',
    'yesno | Do you know your nearest evacuation center?',
    'single | How do you receive warnings? | Text message; Radio; Facebook; Barangay announcement; Neighbors',
    'likert | I trust the barangay early warning system.',
    'text | What help do you need to be better prepared?']}
};
const baseManage = manage;
manage = async function (edit) {
  await baseManage(edit);
  if (!$('#q')) return;
  $('#q').insertAdjacentHTML('beforebegin', `<details class="flat" style="margin:6px 0 10px"><summary>${icon('wand', 16)} Quick start: ready-made templates</summary>
    <div class="row" style="margin-top:8px"><select id="tp"><option value="">Choose a template…</option>${Object.keys(TEMPLATES).map(k => `<option>${esc(k)}</option>`).join('')}</select><button id="tpuse" class="ghost sm">Use template</button></div>
  </details>
    <label>Import questions from a Word file (.docx) <input id="dx" type="file" accept=".docx"></label><p id="dxm" class="muted"></p>`);
  const fill = (lines, title, desc) => {
    if ($('#q').value.trim() && !confirm('Replace the questions already typed here?')) return false;
    $('#q').value = lines.join('\n'); $('#q').rows = Math.min(20, lines.length + 2);
    if (title && !$('#t').value) $('#t').value = title; if (desc && !$('#d').value) $('#d').value = desc; return true;
  };
  $('#dx').closest('label').insertAdjacentHTML('beforebegin', `<div class="row" style="margin:6px 0"><button id="dsx" class="ghost sm">${icon('download', 16)} Save design file</button></div><label>Load a survey design file (.json) <input id="dsf" type="file" accept=".json,application/json"></label>`);
  $('#dsx').onclick = () => {
    const p = parseQuestions($('#q').value); if (p.error) return alert(p.error);
    saveFile((($('#t').value || 'survey-design').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'survey-design') + '.json', JSON.stringify({kind:'survey-design', version:1, title:$('#t').value, location:$('#l')?.value || '', description:$('#d').value, lines:$('#q').value.split('\n').filter(x => x.trim())}, null, 1), 'application/json');
  };
  $('#dsf').onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return; let d;
    try { d = JSON.parse(await file.text()) } catch { return alert('That is not a valid design file.') }
    if (d.kind !== 'survey-design' || !Array.isArray(d.lines)) return alert('That is not a Survey Tally design file.');
    const p = parseQuestions(d.lines.join('\n')); if (p.error) return alert('This design has a problem: ' + p.error);
    if (!fill(d.lines, d.title, d.description)) return; if (d.location && $('#l') && !$('#l').value) $('#l').value = d.location;
    toast(`Design loaded: ${p.questions.length} question(s).`, 'good');
  };
  $('#tpuse').onclick = () => { const t = TEMPLATES[$('#tp').value]; if (t && fill(t.lines, t.title, t.description)) toast('Template added. Edit anything you like.', 'good') };
  $('#save').insertAdjacentHTML('afterend', ` <button id="pv" class="ghost">${icon('print', 16)} Preview sheet</button><div id="preview"></div>`);
  $('#dx').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      $('#dxm').textContent = 'Reading the file…';
      await lib('mammoth', 'vendor/mammoth.browser.min.js');
      const {value} = await mammoth.convertToHtml({arrayBuffer:await f.arrayBuffer()}), lines = docxToLines(value);
      if (!lines.length) return $('#dxm').textContent = 'No questions found. Number the questions and put choices under each one.';
      if (!fill(lines, f.name.replace(/\.docx$/i, ''))) return;
      const p = parseQuestions($('#q').value);
      $('#dxm').textContent = `${lines.length} question(s) imported. Check each line before saving.` + (p.error ? ` Fix this first: ${p.error}` : '');
    } catch (x) { $('#dxm').textContent = 'Could not read that file. ' + x.message }
    e.target.value = '';
  };
  $('#pv').onclick = () => {
    const p = parseQuestions($('#q').value); if (p.error) return alert(p.error);
    $('#preview').innerHTML = sheet({id:'preview', title:$('#t').value, description:$('#d').value, questions:p.questions});
  };
  $('#pv').insertAdjacentHTML('afterend', ` <button id="lt" class="ghost">${icon('ok', 16)} Check survey</button><div id="lint"></div>`);
  $('#lt').onclick = () => {
    const p = parseQuestions($('#q').value); if (p.error) return $('#lint').innerHTML = `<section class="flag">${esc(p.error)}</section>`;
    const qs = p.questions, warn = [], good = [], pages = Math.ceil(qs.length / 10), norm = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    (pages > 1 ? warn : good).push(`${qs.length} question(s) = ${pages} page(s) per person.${pages > 1 ? ' Each page is a separate sheet to scan.' : ''}`);
    const long = qs.filter(q => q.text.length > 110).length; if (long) warn.push(`${long} question(s) are over 110 characters and may wrap on the sheet. Shorten them.`);
    const seen = new Set(), dup = qs.filter(q => seen.size === seen.add(norm(q.text)).size).length; if (dup) warn.push(`${dup} question(s) are repeated. Remove or reword them.`);
    const tx = qs.filter(q => q.type === 'text').length; if (tx > 2) warn.push(`${tx} written-answer questions. Handwriting is slow to read; try to keep it to 1 or 2.`);
    qs.forEach((q, i) => { if (q.type === 'multi' && !/all that apply|check all|select all|more than one|pili/i.test(q.text)) warn.push(`Q${i + 1} allows several answers. Add "(check all that apply)" so people know.`);
      if (q.choices.length !== new Set(q.choices.map(norm)).size) warn.push(`Q${i + 1} has choices that look the same.`) });
    if (!$('#t').value.trim()) warn.push('Add a title.'); if (!$('#d').value.trim()) warn.push('Add one instruction line, e.g. "Shade one circle per question."');
    if (!warn.length) good.push('No problems found.');
    $('#lint').innerHTML = `<section>${good.map(g => `<p><span class="chip ok">${icon('check', 14)}</span> ${esc(g)}</p>`).join('')}${warn.map(w => `<p><span class="chip warn">${icon('alert', 14)}</span> ${esc(w)}</p>`).join('')}</section>`;
  };
  /* keep a draft of a new survey so nothing is lost */
  if (!edit) {
    let d = null; try { d = JSON.parse(localStorage.getItem('draft_survey') || 'null') } catch {}
    if (d && surveys.some(x => x.title === d.t && new Date(x.created_at) >= new Date(d.at))) { localStorage.removeItem('draft_survey'); d = null }
    if (d && (d.q || d.t) && !$('#q').value && !$('#t').value) {
      $('#q').insertAdjacentHTML('beforebegin', `<div class="banner" id="drb"><span>Unsaved draft from ${esc(when(d.at))}.</span><span><button class="sm" id="drr">Restore</button> <button class="sm ghost" id="drx">Discard</button></span></div>`);
      $('#drr').onclick = () => { $('#t').value = d.t; if ($('#l')) $('#l').value = d.l || ''; $('#d').value = d.d; $('#q').value = d.q; $('#drb').remove() };
      $('#drx').onclick = () => { localStorage.removeItem('draft_survey'); $('#drb').remove() };
    }
    const keep = () => { try { localStorage.setItem('draft_survey', JSON.stringify({t:$('#t').value, l:$('#l')?.value || '', d:$('#d').value, q:$('#q').value, at:new Date().toISOString()})) } catch {} };
    ['t', 'l', 'd', 'q'].forEach(id => $('#' + id)?.addEventListener('input', keep));
  }
};

start();
