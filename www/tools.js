/* ---------- Extra tools: data quality, margin of error, copyable summary, coded export, delete all ---------- */

/* ----- Margin of error (95% confidence). Needs the size of the community for the best estimate. ----- */
const popOf = sv => { try { return +localStorage.getItem('pop:' + sv.id) || 0 } catch { return 0 } };
const moeOf = (n, N) => {
  if (!n) return null;
  if (N && n >= N) return 0;
  return 1.96 * Math.sqrt(.25 / n) * (N > 1 ? Math.sqrt((N - n) / (N - 1)) : 1) * 100;
};
function moeCard(sv, list) {
  const N = popOf(sv), m = moeOf(list.length, N);
  return `<section><h3>Margin of error</h3><label>How many people or households are in your community? <input id="pop" type="number" min="1" value="${N || ''}" placeholder="Optional"></label>
    <p>${m === null ? 'No answers yet.' : `With ${list.length} answer(s)${N ? ` out of ${N}` : ''}, results are within about <b>±${m.toFixed(1)}%</b> (95% confidence).`}</p>
    <p class="muted"><small>This is only reliable if the people who answered were chosen fairly (for example at random), not just those who volunteered.</small></p></section>`;
}

/* ----- Short text summary, ready to paste into Messenger or Facebook ----- */
function summaryText(sv, list, t) {
  const m = moeOf(list.length, popOf(sv));
  const lines = [`📊 ${sv.title}`, `${list.length} respondent(s)${m ? ` · margin of error ±${m.toFixed(1)}%` : ''}`];
  t.forEach(x => {
    if (x.q.type === 'text') return;
    lines.push('', `${x.n}. ${x.q.text}`);
    [...x.lines].sort((a, b) => b.Votes - a.Votes).slice(0, 3).forEach(l => lines.push(`• ${l.Answer}: ${l.Percentage}%`));
    if (x.avg) lines.push(`Average: ${x.avg}`);
  });
  lines.push('', `— ${orgName()}, ${day(new Date())}`);
  return lines.join('\n');
}

/* ----- Coded export for analysis programs (SPSS, Stata, R, Excel pivot tables) ----- */
const codebookRows = sv => [['Variable', 'Question', 'Type', 'Code', 'Meaning'], ...sv.questions.flatMap((q, i) =>
  q.type === 'text' ? [[`Q${i + 1}`, q.text, 'text', '', 'Free text']]
  : q.type === 'multi' ? q.choices.map((c, j) => [`Q${i + 1}_${j + 1}`, q.text, 'multiple choice', '1 = chosen, 0 = not chosen', c])
  : q.choices.map((c, j) => [`Q${i + 1}`, q.text, q.type, j + 1, c]))];
function codedCsv(sv, rows) {
  const head = ['ID', 'Questionnaire', 'Submitted', 'Source'], cols = [];
  sv.questions.forEach((q, i) => {
    if (q.type === 'text') { head.push(`Q${i + 1}`); cols.push(r => r.answers[i] ?? '') }
    else if (q.type === 'multi') q.choices.forEach((_, j) => { head.push(`Q${i + 1}_${j + 1}`); cols.push(r => Array.isArray(r.answers[i]) ? +r.answers[i].includes(j) : '') });
    else { head.push(`Q${i + 1}`); cols.push(r => Array.isArray(r.answers[i]) && r.answers[i].length ? r.answers[i][0] + 1 : '') }
  });
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [head, ...rows.map(r => [r.id, r.sheet_id, new Date(r.created_at).toISOString(), sourceOf(r), ...cols.map(f => f(r))])];
  saveFile('survey-coded.csv', '\ufeff' + lines.map(l => l.map(q).join(',')).join('\r\n'), 'text/csv');
  saveFile('survey-codebook.csv', '\ufeff' + codebookRows(sv).map(l => l.map(q).join(',')).join('\r\n'), 'text/csv');
}

/* ----- Data quality checks ----- */
function qualityTab(sv, list) {
  const Q = sv.questions, choiceIdx = Q.map((q, i) => i).filter(i => Q[i].type !== 'text'), scaleIdx = Q.map((q, i) => i).filter(i => ['rating', 'likert'].includes(Q[i].type));
  const answered = (r, i) => Array.isArray(r.answers[i]) && r.answers[i].length > 0;
  const checks = [];
  checks.push(['Incomplete sheets', 'Some pages of these sheets were never scanned.', list.filter(r => r.answers.includes(null))]);
  checks.push(['Mostly blank', 'More than half of the multiple-choice questions have no answer.', list.filter(r => { const ci = choiceIdx.filter(i => askedQ(Q, i, r.answers)); return ci.length && ci.filter(i => !answered(r, i)).length > ci.length / 2 && !r.answers.includes(null) })]);
  checks.push(['Same rating every time', 'Every rating or agree/disagree question has the same answer. Could be real, or someone not reading.', scaleIdx.length >= 4 ? list.filter(r => scaleIdx.every(i => answered(r, i)) && new Set(scaleIdx.map(i => r.answers[i][0])).size === 1) : []]);
  const groups = {}; if (Q.length >= 5) list.forEach(r => { if (!r.answers.includes(null) && choiceIdx.filter(i => answered(r, i)).length >= 3) (groups[JSON.stringify(r.answers)] ||= []).push(r) });
  checks.push(['Identical answers', 'These sheets have exactly the same answers as another sheet. Could be a sheet entered twice.', Object.values(groups).filter(g => g.length > 1).flat()]);
  const online = list.filter(r => r.source === 'online').sort((a, b) => new Date(a.created_at) - new Date(b.created_at)), burst = new Set();
  online.forEach((r, k) => { const w = online.filter(o => { const d = new Date(o.created_at) - new Date(r.created_at); return d >= 0 && d < 60000 }); if (w.length >= 6) w.forEach(o => burst.add(o)) });
  checks.push(['Burst of online answers', 'Six or more online answers arrived within one minute. Could be a group answering together, or spam.', [...burst]]);
  const bad = checks.filter(c => c[2].length);
  return `<section><h3>Data quality</h3><p class="muted">Checked ${list.length} response(s). These are warnings to look at, not proof of a problem.</p>
    ${bad.length ? '' : '<p class="summary allgood">No problems found.</p>'}</section>` + bad.map(([title, why, rs]) => `<section class="flag"><b>${title}</b> <span class="badge warn">${rs.length}</span><p class="muted">${why}</p>
    ${rs.slice(0, 12).map(r => `<button class="ghost" data-o="${r.id}">${esc(r.sheet_id)}</button>`).join(' ')}${rs.length > 12 ? ` <small class="muted">and ${rs.length - 12} more</small>` : ''}</section>`).join('');
}

/* ----- Delete every answer of a survey (with a backup first) ----- */
function deleteAllAnswers(sv, rows, after) {
  const box = $('#ed');
  box.innerHTML = `<section class="flag"><h3>Delete all answers</h3><p>This permanently removes <b>${rows.length}</b> response(s) of “${esc(sv.title)}”. A backup file downloads first, and you can bring it back later with <i>Restore backup</i>.</p>
    <label>Type the survey title to confirm <input id="dtitle" autocomplete="off" placeholder="${esc(sv.title)}"></label><button id="dgo" class="danger" disabled>Delete all ${rows.length} answers</button> <button id="dno" class="ghost">Cancel</button></section>`;
  box.scrollIntoView({behavior:'smooth'});
  $('#dtitle').oninput = e => $('#dgo').disabled = e.target.value.trim() !== sv.title.trim();
  $('#dno').onclick = () => box.innerHTML = '';
  $('#dgo').onclick = async () => {
    $('#dgo').disabled = true;
    saveFile(`backup-before-delete-${day(new Date())}.json`, JSON.stringify({exported:new Date().toISOString(), surveys:[sv], responses:rows}, null, 1), 'application/json');
    const r = await db.from('responses').delete().eq('survey_id', sv.id);
    if (r.error) { $('#dgo').disabled = false; return alert(r.error.message) }
    audit('Deleted all responses', `${sv.title} (${rows.length} responses)`); toast('All answers deleted'); box.innerHTML = ''; after();
  };
}
