/* Filipino (Tagalog) screen text. Switch in Account > Language. Only fixed labels are translated;
   your own survey titles, questions and answers are never changed. */
(function () {
  const D = {
    // navigation
    'Home':'Home','Scan':'I-scan','Verify':'I-verify','Results':'Resulta','Surveys':'Mga Survey','Users':'Mga User','Activity':'Aktibidad','Account':'Account','More':'Iba pa','Log out':'Mag-log out','Dark / light mode':'Madilim / maliwanag','Dark mode':'Madilim na mode','Light mode':'Maliwanag na mode','Close':'Isara',
    'Scan. Verify. Tally.':'I-scan. I-verify. Bilangin.',
    // login
    'Sign in to scan, verify and tally survey sheets.':'Mag-sign in para mag-scan, mag-verify at magbilang ng survey sheets.','Log in':'Mag-log in','Create account':'Gumawa ng account','Forgot password?':'Nakalimutan ang password?','Email':'Email','Password':'Password',
    // dashboard
    'Scan sheets':'I-scan ang mga sheet','New survey':'Bagong survey','View results':'Tingnan ang resulta','Saved responses':'Mga na-save na sagot','Saved today':'Na-save ngayon','Last 7 days':'Nakaraang 7 araw','Last 14 days':'Nakaraang 14 araw','Partly scanned':'Kulang pa ang na-scan','Latest sheets':'Pinakabagong sheets','Responses per survey':'Sagot kada survey','Sheets saved by each person':'Sheets na na-save ng bawat tao','Answers by question':'Mga sagot kada tanong','Find a sheet':'Maghanap ng sheet','Find':'Hanapin','Sheet ID':'Sheet ID','How many sheets do I need?':'Ilang sheets ang kailangan ko?','People in the community':'Bilang ng tao sa komunidad','Confidence':'Kumpiyansa','Margin of error':'Margin of error','Partial':'Kulang','No sheets yet.':'Wala pang sheets.','No surveys yet.':'Wala pang survey.','Nothing yet.':'Wala pa.','Upload now':'I-upload ngayon','Good morning!':'Magandang umaga!','Good afternoon!':'Magandang hapon!','Good evening!':'Magandang gabi!',
    // scan
    'Scan sheets ':'I-scan ang mga sheet','Flat page, good light, all four black squares in view.':'Patag na papel, maliwanag, kita ang apat na itim na parisukat.','Survey':'Survey','Page':'Page','Goal':'Target','The page number is only used when a QR code cannot be read.':'Gagamitin lang ang page number kapag hindi mabasa ang QR code.','Start live scanning':'Simulan ang live scan','Stop scanning':'Itigil ang pag-scan','Type answers by hand':'I-type ang mga sagot','Take a photo':'Kumuha ng litrato','Or choose photos from the gallery (many allowed)':'O pumili ng litrato sa gallery (maraming pwede)','This session':'Ngayong session','Undo last save':'I-undo ang huling save','Undo':'I-undo','Download list':'I-download ang listahan','Nothing scanned yet.':'Wala pang na-scan.','Check the answers':'Tingnan ang mga sagot','Flagged only':'Yung may duda lang','Show all':'Ipakita lahat','Rescan':'I-scan ulit','Confirm and save':'Kumpirmahin at i-save','Straightened page':'Itinuwid na page','Sharp photo':'Malinaw ang litrato','Blurry: retake for best accuracy':'Malabo: ulitin para mas tumpak','Good light':'Maliwanag','Low contrast: add light':'Madilim: dagdagan ang ilaw','QR read':'Nabasa ang QR','Page turned the right way':'Tama ang ikot ng page','Could not confirm the page direction':'Hindi makumpirma ang ikot ng page','Looking for a sheet…':'Naghahanap ng sheet…','Hold still…':'Huwag gumalaw…','Already handled. Show the next sheet.':'Na-scan na ito. Ipakita ang susunod.','Move closer so all four black squares are in view.':'Lumapit para kita ang apat na itim na parisukat.','Clear':'Malinaw','Check':'Tingnan','Light mark':'Mahinang kulay','Unclear mark':'Hindi malinaw na marka','More than one mark':'Higit sa isang marka','Unanswered':'Walang sagot','Capturing…':'Kumukuha…','Sheet saved':'Na-save ang sheet',
    // results
    'From':'Mula','To':'Hanggang','All time':'Lahat ng panahon','Today':'Ngayon','7 days':'7 araw','30 days':'30 araw','Only people who answered':'Mga sumagot lang ng','(everyone)':'(lahat)','Excel':'Excel','CSV':'CSV','Print report':'I-print ang ulat','Backup (JSON)':'Backup (JSON)','Restore':'Ibalik (Restore)','Type in a response':'Mag-type ng sagot','Summary':'Buod','Responses':'Mga sagot','Compare':'Ihambing','Break down':'Hatiin','Written':'Sulat-kamay','Quality':'Kalidad','To finish':'Kulang pa','Respondents':'Mga sumagot','Margin of error*':'Margin of error*','Quick findings':'Mabilis na buod','Copy':'Kopyahin','Share':'Ibahagi','Sheets saved per day':'Sheets na na-save kada araw','Chart:':'Chart:','Bars':'Bar','Doughnut':'Doughnut','Most votes first':'Pinakamarami muna','Quality check':'Pagsusuri ng kalidad','Nothing suspicious found.':'Walang kahina-hinala.','Every saved sheet is complete.':'Kumpleto lahat ng na-save na sheet.','Sheets still missing a page':'Mga sheet na kulang ng page','Search written answers':'Maghanap sa mga sulat-kamay na sagot','Search by sheet ID':'Hanapin gamit ang sheet ID','No responses.':'Walang sagot.','Saved':'Na-save','Status':'Status','First answers':'Unang mga sagot','Complete':'Kumpleto','Previous':'Nakaraan','Next':'Susunod','Edit':'I-edit','View':'Tingnan','Delete':'Burahin','Deleted':'Nabura','Total':'Kabuuan','Copied':'Nakopya','Missing page':'Kulang na page','Why':'Dahilan','Sheet':'Sheet','Break down every question by':'Hatiin ang bawat tanong ayon sa','Compare two questions':'Ihambing ang dalawang tanong',
    // account
    'My account':'Aking account','Appearance and sounds':'Itsura at tunog','Text size':'Laki ng letra','Beep when scanning':'Tunog kapag nag-scan','Vibrate when scanning':'Vibrate kapag nag-scan','On':'Bukas','Off':'Patay','Scanner, language and security':'Scanner, wika at seguridad','Language':'Wika','Mark sensitivity':'Sensitibo ng marka','Strict':'Mahigpit','Normal':'Normal','Sensitive':'Sensitibo','Auto-save clean sheets':'Auto-save ng malilinis na sheet','Lock after being idle':'I-lock kapag walang gamit','Install on this device':'I-install sa device na ito','Change password':'Palitan ang password','New password':'Bagong password','Type it again':'I-type ulit','This device':'Device na ito','Tips for accurate scanning':'Mga tip para sa tumpak na pag-scan','Taking a good photo':'Pagkuha ng magandang litrato','Shading the circles':'Pagkulay ng mga bilog','No internet?':'Walang internet?','What do the colors mean?':'Ano ang ibig sabihin ng mga kulay?','Password changed':'Napalitan ang password',
    // surveys builder
    'Edit survey':'I-edit ang survey','Title':'Pamagat','Location':'Lugar','Preview sheet':'Silipin ang sheet','Check survey':'Suriin ang survey','Use template':'Gamitin ang template','Choose a template…':'Pumili ng template…','Quick start: ready-made templates':'Mabilis na simula: handang template','Import questions from a Word file (.docx)':'Mag-import ng tanong mula sa Word (.docx)','Restore':'Ibalik (Restore)','Restore ':'Ibalik',
    // alerts / toasts
    'No internet: using the surveys saved on this phone.':'Walang internet: gamit ang mga survey na naka-save sa phone.','No internet yet.':'Wala pang internet.','Nothing to undo.':'Walang i-u-undo.','Undone. You can scan that sheet again.':'Na-undo na. Pwede mo ulit i-scan ang sheet.','Nothing scanned yet.':'Wala pang na-scan.','Use at least 6 characters.':'Gumamit ng hindi bababa sa 6 na character.','The two passwords do not match.':'Hindi magkatugma ang dalawang password.','Enter the sheet ID.':'Ilagay ang sheet ID.','Keep only one answer on single-answer questions.':'Isa lang ang sagot sa mga tanong na isang sagot lang.','That is not a valid backup file.':'Hindi ito wastong backup file.','Backup restored':'Naibalik ang backup','Please type a title.':'Pakilagay ang pamagat.','Template added. Edit anything you like.':'Naidagdag ang template. I-edit ayon sa gusto mo.'
  };
  const R = [
    [/^(\d+) saved$/, n => `${n} na-save`], [/^(\d+) problem\(s\)$/, n => `${n} problema`], [/^(\d+) sheets\/hour$/, n => `${n} sheets/oras`],
    [/^(\d+) response\(s\)$/, n => `${n} sagot`], [/^(\d+) question\(s\) need a look\. Check written answers too\.$/, n => `${n} tanong ang kailangang tingnan. Tingnan din ang mga sulat-kamay.`],
    [/^All marks look clear\.$/, () => 'Malinaw ang lahat ng marka.'], [/^Goal reached: (\d+) sheets!$/, n => `Naabot ang target: ${n} sheets!`],
    [/^Duplicate ID (.+)$/, id => `Duplicate na ID ${id}`], [/^Page (\d+) of (\d+)$/, (a, b) => `Page ${a} ng ${b}`],
    [/^Unanswered: (\d+)(.*)$/, (n, rest) => `Walang sagot: ${n}${rest.replace(', average: ', ', average: ').replace(', multiple answers: ', ', maraming sagot: ')}`],
    [/^Top: (.+)$/, a => `Pinakamarami: ${a}`], [/^Showing only: (.+)$/, a => `Ipinapakita lang: ${a}`],
    [/^(\d+) written answer\(s\)$/, n => `${n} sulat-kamay na sagot`], [/^(\d+) of (\d+) sheets(.*)$/, (a, b, r) => `${a} ng ${b} sheets${r.replace('goal reached!', 'naabot ang target!')}`],
    [/^(\d+) sheet\(s\) are saved on this phone and not uploaded yet\.$/, n => `${n} sheet ang naka-save sa phone at hindi pa na-upload.`],
    [/^(\d+) sheet\(s\) saved on this phone, waiting to upload\.$/, n => `${n} sheet ang naka-save sa phone, naghihintay ma-upload.`],
  ];
  let lang = (() => { try { return localStorage.getItem('lang') || 'en' } catch { return 'en' } })();
  const tr = s => { const t = s.trim(); if (!t) return null; if (Object.hasOwn(D, t)) return s.replace(t, D[t]); for (const [re, f] of R) { const m = t.match(re); if (m) return s.replace(t, f(...m.slice(1))) } return null };
  const ATTR = ['placeholder', 'aria-label', 'title'];
  function text(n) {
    if (lang === 'fil') { if (n.__en === undefined) { const o = tr(n.nodeValue); if (o !== null && o !== n.nodeValue) { n.__en = n.nodeValue; n.nodeValue = o } } }
    else if (n.__en !== undefined) { n.nodeValue = n.__en; n.__en = undefined }
  }
  function elem(e) {
    for (const a of ATTR) {
      if (!e.hasAttribute(a)) continue; const k = 'data-en-' + a;
      if (lang === 'fil') { if (!e.hasAttribute(k)) { const o = tr(e.getAttribute(a)); if (o !== null) { e.setAttribute(k, e.getAttribute(a)); e.setAttribute(a, o) } } }
      else if (e.hasAttribute(k)) { e.setAttribute(a, e.getAttribute(k)); e.removeAttribute(k) }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA)$/.test(root.tagName)) return;
    elem(root);
    const w = document.createTreeWalker(root, 5, {acceptNode: n => n.nodeType === 1 && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.tagName) ? 2 : 1});
    for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? text(n) : elem(n);
  }
  new MutationObserver(ms => { for (const m of ms) { m.addedNodes.forEach(walk); if (m.type === 'characterData' && lang === 'fil') text(m.target) } }).observe(document.body, {childList: true, subtree: true, characterData: true});
  window.setLang = l => { lang = l === 'fil' ? 'fil' : 'en'; try { localStorage.setItem('lang', lang) } catch {} document.documentElement.lang = lang === 'fil' ? 'fil' : 'en'; walk(document.body) };
  window.setLang(lang);
})();
