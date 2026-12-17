/* ---------- Survey templates, printable report, backup restore ---------- */
const TEMPLATES = {
  'Barangay services satisfaction': {description:'Please rate our barangay services. Shade one circle for each question.', lines:[
    'likert | The barangay hall staff are helpful and courteous.',
    'rating | How satisfied are you with garbage collection? (1 = very unsatisfied, 5 = very satisfied)',
    'rating | How satisfied are you with road and drainage maintenance?',
    'rating | How satisfied are you with street lighting?',
    'rating | How satisfied are you with peace and order in your area?',
    'yesno | Did you use the barangay health center in the past year?',
    'single | How long did it take to get your barangay document? | Same day; 1-3 days; 4-7 days; More than a week; Have not requested one',
    'multi | Which services need the most improvement? | Garbage collection; Roads and drainage; Street lights; Health services; Peace and order; Livelihood programs',
    'single | How do you prefer to receive barangay announcements? | Facebook page; Text message; Posters; Barangay officials; Other',
    'text | Any suggestion for the barangay?']},
  'Household profile': {description:'Household information survey. Shade one circle unless told otherwise.', lines:[
    'single | Age group of the respondent | 18-24; 25-34; 35-44; 45-59; 60 and above',
    'single | Number of people in the household | 1-2; 3-4; 5-6; 7 or more',
    'single | Main source of income | Employed; Self-employed or business; Farming or fishing; Remittance; No regular income',
    'single | Type of housing | Owned; Rented; Living with relatives; Other',
    'single | Main source of drinking water | Piped water; Deep well or pump; Water refilling station; Bottled water; Other',
    'yesno | Does your household have electricity?',
    'yesno | Does your household have a toilet?',
    'yesno | Does your household have internet access?',
    'multi | Which programs does your household receive? | 4Ps; Senior citizen pension; PhilHealth; Livelihood assistance; None',
    'text | What is your household\'s biggest need right now?']},
  'Event or training feedback': {description:'Thank you for joining! Please tell us what you think.', lines:[
    'rating | Overall, how would you rate this event? (5 is best)',
    'likert | The topics were useful to me.',
    'likert | The speakers explained things clearly.',
    'single | How was the venue and schedule? | Very good; Good; Fair; Poor',
    'yesno | Would you attend another event like this?',
    'single | How did you hear about this event? | Facebook; Text message; Poster; Friend or relative; Barangay officials',
    'text | What did you like best?',
    'text | What can we improve?']},
  'Health and sanitation': {description:'Help us understand health and sanitation needs in our community.', lines:[
    'single | Where does your household usually go for health care? | Barangay health center; Rural health unit; Hospital; Private clinic; Pharmacy or self-care',
    'yesno | Are all children in your household up to date on vaccines?',
    'yesno | Does your household separate biodegradable and non-biodegradable waste?',
    'single | How often is garbage collected in your area? | Daily; 2-3 times a week; Weekly; Rarely; Never',
    'yesno | Is there stagnant water near your home where mosquitoes can breed?',
    'multi | Which health services would you like to have more of? | Free check-ups; Medicines; Dental; Vaccination; Health education; Mental-health support',
    'text | Any health or sanitation concern in your area?']},
  'Disaster preparedness': {description:'Let us know how ready your household is for emergencies.', lines:[
    'multi | Which hazards affect your area? | Flood; Typhoon; Earthquake; Fire; Landslide; Drought',
    'yesno | Do you know your barangay evacuation center?',
    'yesno | Does your household have an emergency go-bag?',
    'yesno | Does your household have a list of emergency contacts?',
    'yesno | Did you join a disaster drill in the past year?',
    'single | How do you usually receive weather or disaster warnings? | Text alerts; Radio; Social media; Barangay announcement; Neighbors',
    'rating | How prepared do you feel for the next disaster? (5 is very prepared)',
    'text | What help does your household need to be better prepared?']}
};

const baseManageT = manage;
manage = async function (edit) {
  await baseManageT(edit);
  if (edit || !$('#t')) return;                                     // templates are only for new surveys
  if (orgCfg.default_instructions && !$('#d').value) $('#d').value = orgCfg.default_instructions;
  $('#t').insertAdjacentHTML('beforebegin', `<label>Start from a template <select id="tpl"><option value="">Blank survey</option>${Object.keys(TEMPLATES).map(k => `<option>${esc(k)}</option>`).join('')}</select></label>`);
  $('#tpl').onchange = e => {
    const t = TEMPLATES[e.target.value]; if (!t) return;
    if (($('#q').value.trim() || $('#t').value.trim()) && !confirm('Replace what you have typed with this template?')) return (e.target.value = '');
    $('#t').value = e.target.value; $('#d').value = orgCfg.default_instructions && !t.description ? orgCfg.default_instructions : t.description; $('#q').value = t.lines.join('\n');
    toast('Template loaded. Edit anything you like, then save.');
  };
};

/* ----- Printable report ----- */
function printReport(sv, rows, t, note) {
  if (window.Capacitor?.isNativePlatform()) return alert('Print the report from a computer, or use Export to Excel.');
  const online = rows.filter(r => r.source === 'online').length, done = rows.filter(r => !r.answers.includes(null)).length;
  $('#print').innerHTML = `<div class="report"><h1>${esc(sv.title)}</h1><p class="rsub">${orgCfg.org_name ? esc(orgCfg.org_name) + ' · ' : ''}${esc(sv.location || '')}${sv.location ? ' · ' : ''}Report made ${when(new Date())}${note ? '<br>' + esc(note) : ''}</p>
    <div class="rstats"><div><b>${rows.length}</b>Respondents</div>${moeOf(rows.length, popOf(sv)) ? `<div><b>±${moeOf(rows.length, popOf(sv)).toFixed(1)}%</b>Margin of error</div>` : ''}<div><b>${done}</b>Complete</div><div><b>${rows.length - online}</b>Paper</div><div><b>${online}</b>Online</div></div>
    ${t.map(x => `<div class="rq"><h3>${x.n}. ${esc(x.q.text)}</h3>${x.q.type === 'text'
      ? `<p class="rsub">${x.texts.length} written answer(s)${x.texts.length ? '. Common words: ' + esc(topWords(x.texts).slice(0, 8).map(([w, n]) => `${w} (${n})`).join(', ')) : ''}</p>${x.texts.slice(0, 15).map(v => `<p class="rtext">“${esc(v)}”</p>`).join('')}${x.texts.length > 15 ? `<p class="rsub">…and ${x.texts.length - 15} more in the Excel export.</p>` : ''}`
      : `${x.lines.map(l => `<div class="rl"><span>${esc(l.Answer)}</span><div class="rb"><i style="width:${l.Percentage}%"></i></div><b>${l.Votes} (${l.Percentage}%)</b></div>`).join('')}<p class="rsub">${x.conditional ? `Asked of ${x.base} (skip logic) · ` : ''}Unanswered: ${x.none}${x.avg ? ` · Average: ${x.avg}` : ''}</p>`}</div>`).join('')}
    <p class="rsub">Generated by Survey Tally.</p></div>`;
  setTimeout(() => print(), 250);
}

/* ----- Restore from a backup file (made with "Backup everything") ----- */
async function restoreBackup(file, after) {
  let d; try { d = JSON.parse(await file.text()) } catch { return alert('That file is not a valid backup.') }
  if (!Array.isArray(d?.surveys) || !Array.isArray(d?.responses)) return alert('That file is not a Survey Tally backup.');
  if (d.surveys.some(s => !s.id || !s.title || !Array.isArray(s.questions)) || d.responses.some(r => !r.survey_id || !r.sheet_id || !Array.isArray(r.answers))) return alert('The backup file looks damaged, so nothing was restored.');
  if (!confirm(`Restore ${d.surveys.length} survey(s) and ${d.responses.length} response(s) from this backup?\n\nItems that already exist are updated to match the backup. Nothing is deleted.`)) return;
  try {
    for (let i = 0; i < d.surveys.length; i += 50) ok(await db.from('surveys').upsert(d.surveys.slice(i, i + 50), {onConflict:'id'}));
    const rows = d.responses.map(({id, ...r}) => r);
    for (let i = 0; i < rows.length; i += 200) ok(await db.from('responses').upsert(rows.slice(i, i + 200), {onConflict:'sheet_id'}));
  } catch { return }                                                  // ok() already showed the error
  audit('Restored backup', `${d.surveys.length} surveys, ${d.responses.length} responses`); toast('Backup restored'); after?.();
}
