// Αυθημερόν: σύνδεση, προφίλ, επαλήθευση εμπόρων/οδηγών και πίνακας ελεγκτή, πάνω στο Supabase.
{
const sb = supabase.createClient(AFTH_CONFIG.url, AFTH_CONFIG.key);
const $ = i => document.getElementById(i), app = $('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const flash = t => { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(flash.t); flash.t = setTimeout(() => e.classList.remove('show'), 3000); };
const here = () => location.origin + location.pathname;
const fmtDate = s => s ? new Date(s).toLocaleString('el-GR', {dateStyle:'short', timeStyle:'short'}) : '';

// ---------- Έλεγχοι ----------
const AFM = x => { if (!/^\d{9}$/.test(x)) return false; let t = 0; for (let i = 0; i < 8; i++) t += +x[i] * 2 ** (8 - i); return t % 11 % 10 === +x[8]; };
const fut = x => new Date(x + 'T12:00') > new Date() || 'Έχει λήξει. Ανέβασε έγγραφο σε ισχύ.';
const DOY = ['Α΄ Αθηνών','Δ΄ Αθηνών','ΙΓ΄ Αθηνών','Καλλιθέας','Αμαρουσίου','Πειραιά','Περιστερίου','Αιγάλεω','Γλυφάδας','Χαλανδρίου','Κηφισιάς','Αχαρνών','Ελευσίνας','Παλλήνης','ΚΕΦΟΔΕ Αττικής','Άλλη'];
const AREAS = ['Αθήνα (Κέντρο)','Καλλιθέα','Μαρούσι','Ασπρόπυργος','Πειραιάς','Γλυφάδα','Περιστέρι','Χαλάνδρι','Κηφισιά','Μεταμόρφωση','Νέα Σμύρνη','Αιγάλεω','Μοσχάτο','Ρέντης','Ελληνικό','Κορωπί','Μαγούλα','Χολαργός','Νέα Ιωνία','Μενίδι','Παλλήνη','Ελευσίνα','Άλλη'];
const DOCS = {id_front:'Ταυτότητα, μπροστά', id_back:'Ταυτότητα, πίσω', passport:'Διαβατήριο', selfie:'Selfie με το έγγραφο', licence:'Δίπλωμα, μπροστά', licence_back:'Δίπλωμα, πίσω', registration:'Άδεια κυκλοφορίας', insurance:'Ασφαλιστήριο', criminal_record:'Ποινικό μητρώο'};

const IDTYPES = [['id_card','Δελτίο ταυτότητας'], ['passport','Διαβατήριο'], ['licence','Δίπλωμα οδήγησης']];
const idt = d => d?.id_document_type || 'id_card';
const on = (f, d) => !f.when || f.when(d);
// k = στήλη στη βάση, ή είδος εγγράφου για ty:'file', ή δήλωση για ty:'check'
const VS = {
 merchant: [
  {t:'Επιχείρηση', why:'Η εφαρμογή είναι μόνο για επιχειρήσεις. Ο ΑΦΜ ελέγχεται αμέσως, και ο ελεγκτής επιβεβαιώνει ότι η επωνυμία ταιριάζει.', f:[
   {k:'afm', l:'ΑΦΜ', req:1, ph:'9 ψηφία', v:x => AFM(x) || 'Ο ΑΦΜ δεν είναι έγκυρος'},
   {k:'company_name', l:'Επωνυμία', req:1},
   {k:'doy', l:'ΔΟΥ', ty:'select', req:1, opts:DOY},
   {k:'address', l:'Διεύθυνση καταστήματος ή αποθήκης', req:1, ph:'οδός, αριθμός'},
   {k:'area', l:'Περιοχή', ty:'select', req:1, opts:AREAS},
   {k:'gemi', l:'Αριθμός ΓΕΜΗ'},
   {k:'business_type', l:'Τύπος επιχείρησης', ty:'select', req:1, opts:['Ηλεκτρονικό κατάστημα','Φυσικό κατάστημα','Χονδρική / αποθήκη','Άλλο']}]},
  {t:'Υποβολή', why:'Κάθε δέμα πρέπει να συνοδεύεται από τιμολόγιο ή δελτίο αποστολής. Χωρίς αυτό ο οδηγός δεν μπορεί να το παραλάβει, γιατί μεταφέρει εμπόρευμα χωρίς παραστατικό. Ο έλεγχος του λογαριασμού γίνεται συνήθως την ίδια μέρα. Η σύνδεση κάρτας θα ζητηθεί όταν ενεργοποιηθούν οι πληρωμές.', f:[
   {k:'invoice', l:'Κάθε αποστολή μου θα συνοδεύεται από τιμολόγιο ή δελτίο αποστολής. Αν λείπει, ο οδηγός δεν παραλαμβάνει το δέμα.', ty:'check', req:1},
   {k:'terms', l:'Αποδέχομαι τους όρους χρήσης και την πολιτική απορρήτου', ty:'check', req:1},
   {k:'goods', l:'Δεν θα στέλνω απαγορευμένα, επικίνδυνα ή εύφλεκτα αντικείμενα', ty:'check', req:1}]}],
 driver: [
  {t:'Ταυτότητα', why:'Μπορείς να ταυτοποιηθείς με ταυτότητα, διαβατήριο ή δίπλωμα οδήγησης. Ο ελεγκτής συγκρίνει τη selfie με τη φωτογραφία του εγγράφου, ώστε ο έμπορος να ξέρει ποιος παίρνει το δέμα του. Τα αρχεία μπαίνουν σε ιδιωτικό χώρο και τα βλέπει μόνο ο ελεγκτής.', f:[
   {k:'id_document_type', l:'Με ποιο έγγραφο ταυτοποιείσαι', ty:'select', req:1, opts:IDTYPES},
   {k:'id_front', l:DOCS.id_front, ty:'file', req:1, when:d => idt(d) === 'id_card'},
   {k:'id_back', l:DOCS.id_back, ty:'file', req:1, when:d => idt(d) === 'id_card'},
   {k:'passport', l:'Διαβατήριο, η σελίδα με τη φωτογραφία', ty:'file', req:1, when:d => idt(d) === 'passport'},
   {k:'licence', l:'Δίπλωμα οδήγησης, μπροστά (με τη φωτογραφία)', ty:'file', req:1, when:d => idt(d) === 'licence'},
   {k:'licence_back', l:'Δίπλωμα οδήγησης, πίσω', ty:'file', req:1, when:d => idt(d) === 'licence'},
   {k:'selfie', l:'Selfie κρατώντας το έγγραφο', ty:'file', req:1, cap:'user'},
   {k:'date_of_birth', l:'Ημερομηνία γέννησης', ty:'date', req:1, v:x => (Date.now() - new Date(x + 'T12:00')) / 315576e5 >= 18 || 'Πρέπει να είσαι τουλάχιστον 18'}]},
  {t:'Όχημα', why:'Ο ελεγκτής βλέπει ότι δίπλωμα και ασφάλεια ισχύουν. Αν λήξουν, ο λογαριασμός σταματά αυτόματα να βλέπει προσφορές μέχρι να ανεβάσεις νέα.', f:[
   {k:'licence', l:'Δίπλωμα οδήγησης, μπροστά', ty:'file', req:1, when:d => idt(d) !== 'licence'},
   {k:'licence_expiry', l:'Λήξη διπλώματος', ty:'date', req:1, v:fut},
   {k:'car_make_model', l:'Μάρκα και μοντέλο', req:1, ph:'π.χ. Toyota Yaris'},
   {k:'plate', l:'Πινακίδα', req:1, ph:'π.χ. ΙΚΥ 1234', v:x => /^[A-ZΑ-Ω]{3}[\s-]?\d{3,4}$/i.test(x) || 'Μορφή: 3 γράμματα και 4 ψηφία'},
   {k:'registration', l:'Άδεια κυκλοφορίας', ty:'file', req:1},
   {k:'insurance', l:'Ασφαλιστήριο συμβόλαιο', ty:'file', req:1},
   {k:'insurance_expiry', l:'Λήξη ασφάλειας', ty:'date', req:1, v:fut},
   {k:'capacity', l:'Τι χωράει', ty:'select', req:1, opts:['Μέχρι 3 κούτες (μικρό αυτοκίνητο)','Μέχρι 8 κούτες (μεσαίο / station wagon)','Πολλά κιβώτια (SUV, van)']}]},
  {t:'Φορολογικά', why:'Ο ΑΦΜ χρειάζεται γιατί η αμοιβή σου τιμολογείται. Το IBAN θα το δηλώσεις απευθείας στον πάροχο πληρωμών όταν ενεργοποιηθούν οι πληρωμές· δεν αποθηκεύεται στην εφαρμογή.', f:[
   {k:'afm', l:'ΑΦΜ', req:1, ph:'9 ψηφία', v:x => AFM(x) || 'Ο ΑΦΜ δεν είναι έγκυρος'},
   {k:'doy', l:'ΔΟΥ', ty:'select', req:1, opts:DOY},
   {k:'criminal_record', l:'Απόσπασμα ποινικού μητρώου', ty:'file'}]},
  {t:'Υποβολή', why:'Ο έλεγχος γίνεται συνήθως μέσα σε 24 ώρες. Μόλις εγκριθείς, βλέπεις τις προσφορές.', f:[
   {k:'terms', l:'Αποδέχομαι τους όρους συνεργασίας και την πολιτική απορρήτου', ty:'check', req:1},
   {k:'own', l:'Δηλώνω ότι τα έγγραφα είναι δικά μου και σε ισχύ', ty:'check', req:1},
   {k:'loc', l:'Συμφωνώ να φαίνεται η θέση μου στον έμπορο μόνο όσο κάνω μια κούρσα', ty:'check', req:1}]}]
};
const TABLE = {merchant:'merchants', driver:'drivers'};

// ---------- Κατάσταση ----------
let user = null, profile = null, row = null, docs = {}, step = 0, draft = {}, editing = false, adminFilter = 'pending', busy = false;
const draftKey = () => 'afth-draft-' + user.id;
const saveDraft = () => { try { localStorage.setItem(draftKey(), JSON.stringify({step, draft})); } catch (e) {} };
const loadDraft = () => { try { const d = JSON.parse(localStorage.getItem(draftKey())); if (d) { step = d.step | 0; draft = d.draft || {}; } } catch (e) {} };
const fail = e => { console.error(e); flash(e?.message || 'Κάτι πήγε στραβά. Δοκίμασε ξανά.'); };

// ---------- Ροή ----------
async function route() {
  app.onclick = app.onchange = app.oninput = null;
  const { data: { session } } = await sb.auth.getSession();
  user = session?.user || null;
  $('out').hidden = !user;
  if (!user) { $('who').textContent = 'Αυθημερόν παραδόσεις με αυτοκίνητο για επιχειρήσεις στην Αττική.'; return authView('in'); }
  const p = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (p.error) return fail(p.error);
  profile = p.data;
  if (!profile) { $('who').textContent = user.email; return profileView(); }
  $('who').textContent = `${profile.full_name} · ${{merchant:'Έμπορος', driver:'Οδηγός', admin:'Ελεγκτής'}[profile.role]}`;
  if (profile.role === 'admin') return adminView();
  const [r, d] = await Promise.all([
    sb.from(TABLE[profile.role]).select('*').eq('user_id', user.id).maybeSingle(),
    sb.from('documents').select('kind,storage_path').eq('user_id', user.id)]);
  if (r.error || d.error) return fail(r.error || d.error);
  row = r.data; docs = Object.fromEntries((d.data || []).map(x => [x.kind, x.storage_path]));
  loadDraft();
  if (!row || editing) { if (row && !Object.keys(draft).length) draft = {...row}; return wizard(); }
  const expired = profile.role === 'driver' && (row.licence_expiry < today() || row.insurance_expiry < today());
  if (row.status === 'approved' && !expired) return workView();
  statusView();
}

// ---------- Σύνδεση / εγγραφή ----------
function authView(mode) {
  const up = mode === 'up', reset = mode === 'reset';
  app.innerHTML = `<div class="panel narrow">
   <div class="seg"><button type="button" data-m="in" aria-pressed="${mode === 'in'}">Σύνδεση</button><button type="button" data-m="up" aria-pressed="${up}">Νέος λογαριασμός</button></div>
   <form id="af">
    <label for="em">Email</label><input id="em" type="email" autocomplete="email" required>
    ${reset ? '' : `<label for="pw">Κωδικός</label><input id="pw" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="8" required>${up ? '<p class="note">Τουλάχιστον 8 χαρακτήρες.</p>' : ''}`}
    <div class="err" id="aerr"></div>
    <button class="primary wide">${reset ? 'Στείλε μου σύνδεσμο' : up ? 'Δημιουργία λογαριασμού' : 'Σύνδεση'}</button>
   </form>
   ${mode === 'in' ? '<p class="note"><a href="#" id="forgot">Ξέχασα τον κωδικό μου</a></p>' : ''}
  </div>`;
  app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => authView(b.dataset.m));
  if ($('forgot')) $('forgot').onclick = e => { e.preventDefault(); authView('reset'); };
  $('af').onsubmit = async e => {
    e.preventDefault(); const btn = e.submitter; btn.disabled = true; $('aerr').textContent = '';
    const email = $('em').value.trim(), password = $('pw')?.value;
    let res;
    if (reset) res = await sb.auth.resetPasswordForEmail(email, {redirectTo: here()});
    else if (up) res = await sb.auth.signUp({email, password, options: {emailRedirectTo: here()}});
    else res = await sb.auth.signInWithPassword({email, password});
    btn.disabled = false;
    if (res.error) { $('aerr').textContent = authMsg(res.error); return; }
    if (reset) app.innerHTML = `<div class="panel narrow"><h2>Έλεγξε το email σου</h2><p>Στείλαμε σύνδεσμο στο ${esc(email)} για να ορίσεις νέο κωδικό.</p></div>`;
    else if (up && !res.data.session) app.innerHTML = `<div class="panel narrow"><h2>Έλεγξε το email σου</h2><p>Στείλαμε σύνδεσμο επιβεβαίωσης στο ${esc(email)}. Πάτησέ τον και θα συνδεθείς αυτόματα.</p></div>`;
  };
}
const authMsg = e => ({
  invalid_credentials: 'Λάθος email ή κωδικός.',
  email_not_confirmed: 'Δεν έχεις επιβεβαιώσει ακόμη το email σου. Δες τα εισερχόμενά σου.',
  user_already_exists: 'Υπάρχει ήδη λογαριασμός με αυτό το email.',
  weak_password: 'Ο κωδικός είναι πολύ αδύναμος.',
  over_email_send_rate_limit: 'Στάλθηκαν πολλά email. Δοκίμασε ξανά σε λίγο.',
  email_address_not_authorized: 'Η αποστολή email σε αυτή τη διεύθυνση δεν επιτρέπεται ακόμη (δοκιμαστική λειτουργία).'
}[e.code] || e.message);

function newPasswordView() {
  app.innerHTML = `<div class="panel narrow"><h2>Νέος κωδικός</h2><form id="npf"><label for="np">Νέος κωδικός</label><input id="np" type="password" minlength="8" autocomplete="new-password" required><div class="err" id="nperr"></div><button class="primary wide">Αποθήκευση</button></form></div>`;
  $('npf').onsubmit = async e => { e.preventDefault(); const r = await sb.auth.updateUser({password: $('np').value}); if (r.error) { $('nperr').textContent = authMsg(r.error); return; } flash('Ο κωδικός άλλαξε'); route(); };
}

// ---------- Προφίλ ----------
function profileView() {
  let role = 'merchant';
  app.innerHTML = `<form class="panel narrow" id="pf"><h2>Ποιος είσαι;</h2>
   <div class="seg" role="group"><button type="button" data-r="merchant" aria-pressed="true">Έμπορος</button><button type="button" data-r="driver" aria-pressed="false">Οδηγός</button></div>
   <p class="note" id="rnote">Στέλνω δέματα από την επιχείρησή μου.</p>
   <label for="fn">Ονοματεπώνυμο</label><input id="fn" required autocomplete="name" placeholder="όπως στην ταυτότητα">
   <label for="ph">Κινητό</label><input id="ph" type="tel" required autocomplete="tel" placeholder="69xxxxxxxx">
   <div class="err" id="perr"></div>
   <button class="primary wide">Συνέχεια</button></form>`;
  app.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
    role = b.dataset.r; app.querySelectorAll('[data-r]').forEach(x => x.setAttribute('aria-pressed', x === b));
    $('rnote').textContent = role === 'driver' ? 'Κάνω παραδόσεις με το αυτοκίνητό μου.' : 'Στέλνω δέματα από την επιχείρησή μου.';
  });
  $('pf').onsubmit = async e => {
    e.preventDefault();
    let phone = $('ph').value.replace(/[\s-]/g, '');
    if (/^69\d{8}$/.test(phone)) phone = '+30' + phone;
    if (!/^\+?\d{10,15}$/.test(phone)) { $('perr').textContent = 'Το κινητό δεν είναι σωστό.'; return; }
    const r = await sb.from('profiles').insert({id: user.id, role, full_name: $('fn').value.trim(), phone, email: user.email});
    if (r.error) return fail(r.error);
    route();
  };
}

// ---------- Βήματα επαλήθευσης ----------
function fld(f) {
  if (!on(f, draft)) return '';
  const id = 'v_' + f.k, v = draft[f.k] ?? '', opt = f.req || f.ty === 'check' ? '' : ' <span class="opt">(προαιρετικό)</span>';
  const lb = `<label for="${id}">${esc(f.l)}${opt}</label>`;
  let h;
  if (f.ty === 'file') { const has = docs[f.k]; h = lb + `<div class="up"><input type="file" id="${id}" accept="image/*,application/pdf"${f.cap ? ` capture="${f.cap}"` : ''}><span class="${has ? 'has' : ''}" id="s_${f.k}">${has ? 'Ανέβηκε' : 'Φωτογραφία ή PDF, έως 10 MB'}</span></div>`; }
  else if (f.ty === 'select') h = lb + `<select id="${id}"><option value="">Επίλεξε…</option>${f.opts.map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}"${ov === v ? ' selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`;
  else if (f.ty === 'check') h = `<label class="chk"><input type="checkbox" id="${id}"${v ? ' checked' : ''}><span>${esc(f.l)}</span></label>`;
  else h = lb + `<input id="${id}" type="${f.ty || 'text'}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''} value="${esc(v)}">`;
  return h + `<div class="err" id="e_${f.k}"></div>`;
}

function wizard() {
  if (profile.role === 'driver' && !draft.id_document_type) draft.id_document_type = 'id_card';
  const steps = VS[profile.role], n = steps.length; step = Math.min(step, n - 1); const st = steps[step];
  app.innerHTML = `<div class="g2"><div class="panel">
    <h2>Επαλήθευση ${profile.role === 'driver' ? 'οδηγού' : 'εμπόρου'}</h2>
    ${row?.status === 'rejected' ? `<p class="warn">Χρειάζεται διόρθωση: ${esc(row.reject_reason)}</p>` : ''}
    <ol class="stepper">${steps.map((s, i) => `<li class="${i < step ? 'dn' : i === step ? 'cur' : ''}">${i + 1}. ${s.t}</li>`).join('')}</ol>
    <form id="vf" novalidate>${st.f.map(fld).join('')}
     <div class="nav">${step ? '<button type="button" class="ghost" id="back">Πίσω</button>' : ''}<button class="primary">${step === n - 1 ? 'Υποβολή για έλεγχο' : 'Συνέχεια'}</button></div></form>
   </div><div class="panel"><h3>Γιατί το ζητάμε</h3><p>${st.why}</p><p class="note">Βήμα ${step + 1} από ${n}. Ό,τι γράφεις κρατιέται σε αυτή τη συσκευή μέχρι να το υποβάλεις.</p></div></div>`;
  if ($('back')) $('back').onclick = () => { step--; saveDraft(); wizard(); };
  const vf = $('vf');
  vf.addEventListener('input', e => {
    const f = st.f.find(x => 'v_' + x.k === e.target.id); if (!f || f.ty === 'file') return;
    draft[f.k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; $('e_' + f.k).textContent = ''; saveDraft();
    if (f.k === 'id_document_type') wizard();
  });
  vf.addEventListener('change', async e => {
    const f = st.f.find(x => 'v_' + x.k === e.target.id); if (!f || f.ty !== 'file') return;
    const file = e.target.files[0]; if (!file) return;
    if (file.size > 10e6) { $('e_' + f.k).textContent = 'Το αρχείο είναι πάνω από 10 MB.'; return; }
    $('s_' + f.k).textContent = 'Ανεβαίνει…'; $('s_' + f.k).className = '';
    try { await upload(f.k, file); $('s_' + f.k).textContent = 'Ανέβηκε: ' + file.name; $('s_' + f.k).className = 'has'; $('e_' + f.k).textContent = ''; }
    catch (err) { $('s_' + f.k).textContent = 'Δεν ανέβηκε'; $('e_' + f.k).textContent = err.message; }
  });
  vf.onsubmit = async e => {
    e.preventDefault(); if (busy) return;
    let bad = null;
    st.f.filter(f => on(f, draft)).forEach(f => {
      let v = f.ty === 'file' ? docs[f.k] : draft[f.k]; if (typeof v === 'string') v = v.trim();
      let m = '';
      if (f.req && !v) m = f.ty === 'check' ? 'Απαιτείται' : f.ty === 'file' ? 'Ανέβασε το αρχείο' : 'Υποχρεωτικό';
      else if (v && f.v) { const r = f.v(v); if (r !== true) m = r; }
      $('e_' + f.k).textContent = m; if (m && !bad) bad = f.k;
    });
    if (bad) { $('v_' + bad)?.focus(); return; }
    if (step < n - 1) { step++; saveDraft(); wizard(); scrollTo({top: 0}); return; }
    busy = true; e.submitter.disabled = true;
    try { await submit(); } catch (err) { fail(err); } finally { busy = false; if (e.submitter) e.submitter.disabled = false; }
  };
}

async function upload(kind, file) {
  const ext = ((file.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '')) || 'jpg';
  const path = `${user.id}/${kind}-${Date.now()}.${ext}`;
  const up = await sb.storage.from('documents').upload(path, file, {contentType: file.type || undefined});
  if (up.error) throw up.error;
  const r = await sb.from('documents').upsert({user_id: user.id, kind, storage_path: path, uploaded_at: new Date().toISOString()}, {onConflict: 'user_id,kind'});
  if (r.error) throw r.error;
  if (docs[kind] && docs[kind] !== path) await sb.storage.from('documents').remove([docs[kind]]);  // η παλιά φωτογραφία δεν κρατιέται
  docs[kind] = path;
}

async function submit() {
  const role = profile.role, now = new Date().toISOString();
  const cols = VS[role].flatMap(s => s.f).filter(f => !f.ty || f.ty === 'select' || f.ty === 'date').map(f => f.k);
  const rec = {user_id: user.id, status: 'pending', terms_accepted_at: now};
  cols.forEach(c => rec[c] = typeof draft[c] === 'string' ? (draft[c].trim() || null) : draft[c] ?? null);
  if (role === 'driver') { rec.location_consent_at = now; rec.plate = rec.plate.toUpperCase().replace(/[\s-]/g, ''); }
  const r = await sb.from(TABLE[role]).upsert(rec, {onConflict: 'user_id'});
  if (r.error) throw r.error;
  if (role === 'driver') {
    // σβήνονται μόνο τα έγγραφα που δεν τα ζητά κανένα πεδίο (το δίπλωμα εμφανίζεται σε δύο βήματα)
    const ff = VS.driver.flatMap(s => s.f).filter(f => f.ty === 'file');
    const unused = [...new Set(ff.map(f => f.k))].filter(k => docs[k] && !ff.some(f => f.k === k && on(f, draft)));
    if (unused.length) {
      await sb.storage.from('documents').remove(unused.map(k => docs[k]));
      await sb.from('documents').delete().eq('user_id', user.id).in('kind', unused);
      unused.forEach(k => delete docs[k]);
    }
    await sb.from('documents').update({expires_on: rec.licence_expiry}).eq('user_id', user.id).eq('kind', 'licence');
    await sb.from('documents').update({expires_on: rec.insurance_expiry}).eq('user_id', user.id).eq('kind', 'insurance');
  }
  try { localStorage.removeItem(draftKey()); } catch (e) {}
  draft = {}; step = 0; editing = false;
  flash('Τα στοιχεία στάλθηκαν για έλεγχο');
  route();
}

// ---------- Κατάσταση λογαριασμού ----------
function statusView() {
  const s = row.status, drv = profile.role === 'driver';
  const expired = drv && s === 'approved' && (row.licence_expiry < today() || row.insurance_expiry < today());
  const fields = VS[profile.role].flatMap(x => x.f).filter(f => f.ty !== 'check' && on(f, row));
  const rows = fields.map(f => `<li><span>${esc(f.l)}</span><b>${f.ty === 'file' ? (docs[f.k] ? 'ανέβηκε' : 'δεν δόθηκε') : esc(f.k === 'id_document_type' ? (IDTYPES.find(o => o[0] === idt(row)) || [])[1] : row[f.k] || '—')}</b></li>`).join('');
  app.innerHTML = `<div class="g2"><div class="panel">
    ${s === 'pending' ? `<p class="st">Υπό έλεγχο</p><p>Υποβλήθηκε ${esc(fmtDate(row.submitted_at))}. Ο έλεγχος γίνεται συνήθως μέσα σε 24 ώρες.</p>` : ''}
    ${s === 'approved' && !expired ? `<p class="st" style="color:var(--ok)">Επαληθευμένος λογαριασμός</p><p>${drv ? 'Μπορείς να αποδέχεσαι κούρσες.' : 'Μπορείς να δημοσιεύεις αποστολές.'} Η οθόνη ${drv ? 'προσφορών' : 'αποστολών'} είναι το επόμενο κομμάτι που φτιάχνουμε.</p>` : ''}
    ${expired ? `<p class="st warn">Έληξε έγγραφο</p><p>Το δίπλωμα ή η ασφάλεια έχουν λήξει. Μέχρι να ανεβάσεις νέα, δεν βλέπεις προσφορές.</p>` : ''}
    ${s === 'rejected' ? `<p class="st warn">Χρειάζεται διόρθωση</p><p>${esc(row.reject_reason || '')}</p><div class="nav"><button type="button" class="primary" id="fix">Διόρθωση στοιχείων</button></div>` : ''}
    <ul class="chks">${rows}</ul></div>
   <div class="panel"><h3>Τι γίνεται μετά</h3><p>${s === 'pending' ? 'Ο ελεγκτής βλέπει τα στοιχεία και τα έγγραφά σου και εγκρίνει ή ζητά διόρθωση. Θα δεις το αποτέλεσμα εδώ.' : s === 'rejected' ? 'Διόρθωσε ό,τι ζητήθηκε και υπέβαλέ το ξανά.' : 'Ο λογαριασμός σου είναι ενεργός.'}</p></div></div>`;
  if ($('fix')) $('fix').onclick = () => { editing = true; draft = {...row}; step = 0; wizard(); };
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---------- Πίνακας ελεγκτή ----------
async function adminView() {
  app.innerHTML = `<div class="seg tabs4" role="group" aria-label="Λίστες ελεγκτή">${[['pending','Υπό έλεγχο'],['approved','Εγκεκριμένοι'],['rejected','Για διόρθωση'],['jobs','Αποστολές']].map(([k, t]) => `<button type="button" data-f="${k}" aria-pressed="${k === adminFilter}">${t}</button>`).join('')}</div><div id="al" class="list"><p class="note">Φόρτωση…</p></div>`;
  app.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { adminFilter = b.dataset.f; adminView(); });
  if (adminFilter === 'jobs') return adminJobs();
  const q = t => sb.from(t).select(`*, profile:profiles!${t}_user_id_fkey(full_name,phone,email)`).eq('status', adminFilter).order('submitted_at', {ascending: true});
  const [m, d] = await Promise.all([q('merchants'), q('drivers')]);
  if (m.error || d.error) return fail(m.error || d.error);
  const all = [...m.data.map(x => ({...x, kind: 'merchant'})), ...d.data.map(x => ({...x, kind: 'driver'}))];
  if (!all.length) { $('al').innerHTML = '<div class="panel"><p>Δεν υπάρχει κανείς σε αυτή τη λίστα.</p></div>'; return; }
  const dd = await sb.from('documents').select('user_id,kind,storage_path').in('user_id', all.map(x => x.user_id));
  if (dd.error) return fail(dd.error);
  const paths = dd.data.map(x => x.storage_path);
  const signed = paths.length ? await sb.storage.from('documents').createSignedUrls(paths, 900) : {data: []};
  const urlOf = Object.fromEntries((signed.data || []).map(x => [x.path, x.signedUrl]));
  const docsOf = id => dd.data.filter(x => x.user_id === id);
  $('al').innerHTML = all.map(x => {
    const drv = x.kind === 'driver', p = x.profile || {};
    const warn = [!AFM(x.afm) && 'Ο ΑΦΜ δεν περνά τον έλεγχο',
      drv && x.licence_expiry < today() && 'Το δίπλωμα έχει λήξει',
      drv && x.insurance_expiry < today() && 'Η ασφάλεια έχει λήξει'].filter(Boolean);
    const info = drv
      ? [['Έγγραφο ταυτότητας', (IDTYPES.find(o => o[0] === idt(x)) || [])[1]], ['Γέννηση', x.date_of_birth], ['Όχημα', x.car_make_model], ['Πινακίδα', x.plate], ['Χωράει', x.capacity], ['Λήξη διπλώματος', x.licence_expiry], ['Λήξη ασφάλειας', x.insurance_expiry], ['ΑΦΜ', x.afm], ['ΔΟΥ', x.doy]]
      : [['Επωνυμία', x.company_name], ['ΑΦΜ', x.afm], ['ΔΟΥ', x.doy], ['Διεύθυνση', x.address + ', ' + x.area], ['ΓΕΜΗ', x.gemi], ['Τύπος', x.business_type]];
    return `<article class="panel"><p><span class="badge">${drv ? 'Οδηγός' : 'Έμπορος'}</span></p>
     <h2>${esc(p.full_name)}</h2><p class="note">${esc(p.email)} · ${esc(p.phone)} · υποβλήθηκε ${esc(fmtDate(x.submitted_at))}</p>
     ${warn.length ? `<p class="warn">${warn.map(esc).join('. ')}.</p>` : ''}
     <ul class="chks">${info.map(([a, b]) => `<li><span>${a}</span><b>${esc(b || '—')}</b></li>`).join('')}</ul>
     ${drv ? `<div class="docs">${docsOf(x.user_id).map(dc => { const u = urlOf[dc.storage_path]; const img = !/\.pdf$/i.test(dc.storage_path);
        return `<a href="${esc(u)}" target="_blank" rel="noopener">${img ? `<img src="${esc(u)}" alt="${esc(DOCS[dc.kind])}">` : '<span class="badge">PDF</span>'}${esc(DOCS[dc.kind])}</a>`; }).join('') || '<p class="note">Δεν ανέβηκαν έγγραφα.</p>'}</div>` : ''}
     ${x.status === 'rejected' ? `<p class="note">Λόγος: ${esc(x.reject_reason)}</p>` : ''}
     ${x.status !== 'approved' ? `<label for="rs_${x.user_id}">Λόγος, αν ζητήσεις διόρθωση</label>
     <select id="rs_${x.user_id}">${(drv ? ['Η φωτογραφία της ταυτότητας δεν διαβάζεται','Η selfie δεν ταιριάζει με την ταυτότητα','Το δίπλωμα δεν διαβάζεται','Η ασφάλεια του οχήματος έχει λήξει','Η άδεια κυκλοφορίας δεν ταιριάζει με την πινακίδα'] : ['Τα στοιχεία της επιχείρησης δεν ταιριάζουν με τον ΑΦΜ','Η διεύθυνση δεν είναι πλήρης']).map(o => `<option>${o}</option>`).join('')}</select>
     <div class="nav"><button type="button" class="ghost" data-rej="${x.user_id}" data-t="${x.kind}">Ζήτα διόρθωση</button><button type="button" class="okb" data-ok="${x.user_id}" data-t="${x.kind}">Έγκριση</button></div>` : ''}
    </article>`;
  }).join('');
  $('al').onclick = async e => {
    const b = e.target.closest('[data-ok],[data-rej]'); if (!b) return;
    const id = b.dataset.ok || b.dataset.rej, ok = !!b.dataset.ok;
    b.disabled = true;
    const r = await sb.from(TABLE[b.dataset.t]).update(ok ? {status: 'approved', reject_reason: null} : {status: 'rejected', reject_reason: $('rs_' + id).value}).eq('user_id', id);
    if (r.error) { b.disabled = false; return fail(r.error); }
    flash(ok ? 'Εγκρίθηκε' : 'Ζητήθηκε διόρθωση'); adminView();
  };
}

// ---------- Αποστολές ----------
const COORDS = {'Αθήνα (Κέντρο)':[37.984,23.728],'Καλλιθέα':[37.955,23.702],'Μαρούσι':[38.05,23.806],'Ασπρόπυργος':[38.061,23.589],'Πειραιάς':[37.942,23.646],'Γλυφάδα':[37.862,23.754],'Περιστέρι':[38.013,23.69],'Χαλάνδρι':[38.021,23.8],'Κηφισιά':[38.074,23.811],'Μεταμόρφωση':[38.063,23.759],'Νέα Σμύρνη':[37.946,23.714],'Αιγάλεω':[37.993,23.679],'Μοσχάτο':[37.951,23.68],'Ρέντης':[37.962,23.67],'Ελληνικό':[37.893,23.747],'Κορωπί':[37.899,23.873],'Μαγούλα':[38.08,23.523],'Χολαργός':[38.002,23.799],'Νέα Ιωνία':[38.036,23.757],'Μενίδι':[38.08,23.733],'Παλλήνη':[38.004,23.878],'Ελευσίνα':[38.041,23.542]};
const SIZES = [['S','Μικρό (φάκελος, κουτάκι)',.8],['M','Κούτα μέχρι 20 κιλά',1],['L','Μεγάλη κούτα / 2-3 κούτες',1.35],['XL','Πολλά κιβώτια (γεμίζει πορτμπαγκάζ)',1.8]];
const INV = [['invoice_delivery_note','Τιμολόγιο - δελτίο αποστολής'],['invoice','Τιμολόγιο'],['delivery_note','Δελτίο αποστολής']];
const JST = {open:'Ανοιχτή', accepted:'Αποδεκτή', picked_up:'Παραλήφθηκε', delivered:'Παραδόθηκε', cancelled:'Ακυρώθηκε'};
const STEPS = ['open','accepted','picked_up','delivered'];
const lbl = (arr, v) => (arr.find(x => x[0] === v) || [])[1] || v;
const eur = c => (c / 100).toFixed(2).replace('.', ',') + ' €';
const net = j => Math.round(j.price_cents * (10000 - j.platform_fee_bps) / 10000);
const km = (a, b) => { const p = COORDS[a], q = COORDS[b]; if (!p || !q) return null; const r = Math.PI / 180, dl = (q[0] - p[0]) * r, dn = (q[1] - p[1]) * r, h = Math.sin(dl / 2) ** 2 + Math.cos(p[0] * r) * Math.cos(q[0] * r) * Math.sin(dn / 2) ** 2; return Math.max(3, Math.round(12742 * Math.asin(Math.sqrt(h)) * 1.35)); };
const suggest = (k, s) => Math.round((6 + k * .9) * (SIZES.find(x => x[0] === s) || [0, 0, 1])[2]);
const hhmm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const left = iso => { const m = Math.round((new Date(iso) - new Date()) / 6e4); if (m < 0) return 'έληξε'; return m < 60 ? `σε ${m}λ` : m < 1440 ? `σε ${Math.floor(m / 60)}ώ ${m % 60}λ` : `σε ${Math.floor(m / 1440)} μέρες`; };
const when = iso => { const d = new Date(iso), t = new Date(); return (ymd(d) === ymd(t) ? 'σήμερα ' : d.toLocaleDateString('el-GR', {weekday:'short', day:'numeric', month:'numeric'}) + ' ') + hhmm(d); };

let jobs = [], contacts = {}, rejected = new Set(), pend = {}, recv = {}, urls = {}, chan = null, reloadT = null;

// Φωτογραφίες από κινητό: μικραίνουν πριν ανέβουν (γρηγορότερα στο 4G)
async function shrink(file) {
  if (!file.type.startsWith('image/')) return file;
  try {
    const bmp = await createImageBitmap(file), s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82));
    return blob ? new File([blob], 'photo.jpg', {type: 'image/jpeg'}) : file;
  } catch (e) { return file; }
}
async function putFile(folder, file) {
  if (file.size > 15e6) throw new Error('Το αρχείο είναι πολύ μεγάλο.');
  file = await shrink(file);
  const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/jpeg' ? 'jpg' : ((file.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg');
  const path = `${user.id}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const r = await sb.storage.from('documents').upload(path, file, {contentType: file.type || undefined});
  if (r.error) throw r.error;
  return path;
}
const where = () => new Promise(res => {
  if (!navigator.geolocation) return res([null, null]);
  navigator.geolocation.getCurrentPosition(p => res([p.coords.latitude, p.coords.longitude]), () => res([null, null]), {timeout: 6000, maximumAge: 60000});
});
async function sign(paths) {
  const need = [...new Set(paths.filter(p => p && !urls[p]))];
  if (!need.length) return;
  const r = await sb.storage.from('documents').createSignedUrls(need, 3600);
  (r.data || []).forEach(x => { if (x.signedUrl) urls[x.path] = x.signedUrl; });
}
const thumb = (path, label) => path ? `<a href="${esc(urls[path] || '#')}" target="_blank" rel="noopener">${/\.pdf$/i.test(path) ? '<span class="badge">PDF</span>' : `<img src="${esc(urls[path] || '')}" alt="${esc(label)}">`}${esc(label)}</a>` : '';

async function loadJobs() {
  const drv = profile.role === 'driver';
  const q = drv
    ? sb.from('jobs').select('*').or(`status.eq.open,driver_id.eq.${user.id}`).order('deadline', {ascending: true}).limit(200)
    : sb.from('jobs').select('*').eq('merchant_id', user.id).order('created_at', {ascending: false}).limit(100);
  const [j, c, r] = await Promise.all([q, sb.rpc('job_contacts'), drv ? sb.from('job_rejections').select('job_id') : Promise.resolve({data: []})]);
  if (j.error || c.error || r.error) throw (j.error || c.error || r.error);
  jobs = j.data; contacts = Object.fromEntries(c.data.map(x => [x.job_id, x])); rejected = new Set(r.data.map(x => x.job_id));
  if (!drv) await loadLocs();
  await sign(jobs.flatMap(x => drv ? (x.driver_id === user.id ? [x.invoice_path] : []) : [x.pickup_photo_path, x.proof_photo_path, x.no_invoice_photo_path]));
}

async function workView() {
  try { await loadJobs(); } catch (e) { return fail(e); }
  if (profile.role === 'merchant') merchantView(); else driverView();
  if (!chan) chan = sb.channel('jobs-' + user.id)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'jobs'}, () => { clearTimeout(reloadT); reloadT = setTimeout(refresh, 400); })
    .on('postgres_changes', {event: '*', schema: 'public', table: 'driver_locations'}, onLoc)
    .subscribe();
}
async function refresh() {
  if (!$('jl') && !$('offers')) return;
  try { await loadJobs(); } catch (e) { return; }
  if (profile.role === 'merchant') { const keep = Object.fromEntries(Object.keys(maps).map(id => [id, $('map_' + id)])); $('jl').innerHTML = merchantList();
    Object.entries(keep).forEach(([id, el]) => { const n = $('map_' + id); if (el && n) { n.replaceWith(el); maps[id].map.invalidateSize(); } }); drawMaps(); }
  else driverLists();
}

// ----- Ζωντανή θέση: ο οδηγός στέλνει -----
let watchId = null, lastSent = 0, lastPos = null, wake = null, trackJob = null, trackState = '';
const activeRun = () => jobs.filter(j => j.driver_id === user.id && ['accepted', 'picked_up'].includes(j.status))
  .sort((a, b) => (b.status === 'picked_up') - (a.status === 'picked_up') || new Date(a.deadline) - new Date(b.deadline))[0];
function syncTracking() {
  const act = profile?.role === 'driver' ? activeRun() : null;
  if (act) { trackJob = act.id; if (watchId === null) startTrack(); }
  else stopTrack();
  trackBar();
}
function startTrack() {
  if (!navigator.geolocation) { trackState = 'nogeo'; return; }
  trackState = 'wait';
  watchId = navigator.geolocation.watchPosition(
    p => { lastPos = p; if (trackState !== 'ok') { trackState = 'ok'; trackBar(); } send(); },
    e => { trackState = e.code === 1 ? 'denied' : 'error'; trackBar(); },
    {enableHighAccuracy: true, maximumAge: 5000, timeout: 30000});
  keepAwake();
}
function stopTrack() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null; trackJob = null; lastPos = null; trackState = '';
  if (wake) { wake.release().catch(() => {}); wake = null; }
}
async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch (e) {} }
async function send(force) {
  if (!lastPos || !trackJob) return;
  const now = Date.now(); if (!force && now - lastSent < 8000) return; lastSent = now;
  const c = lastPos.coords;
  const r = await sb.from('driver_locations').upsert({driver_id: user.id, job_id: trackJob, lat: c.latitude, lng: c.longitude,
    heading: Number.isFinite(c.heading) ? c.heading : null, speed_kmh: Number.isFinite(c.speed) ? c.speed * 3.6 : null}, {onConflict: 'driver_id'});
  if (r.error) { trackState = 'error'; trackBar(); }
}
function trackBar() {
  const el = $('trk'); if (!el) return;
  if (!trackJob) { el.innerHTML = ''; return; }
  const m = {
    ok: ['live', 'Ο έμπορος βλέπει τη θέση σου ζωντανά. Κράτα την εφαρμογή ανοιχτή όσο οδηγείς.'],
    wait: ['', 'Περιμένω την τοποθεσία σου… Αν σε ρωτήσει το κινητό, πάτα «Να επιτρέπεται».'],
    denied: ['bad', 'Η τοποθεσία είναι κλειστή για την εφαρμογή. Άνοιξέ την από τις ρυθμίσεις του κινητού (Safari ή Chrome → Τοποθεσία) για να βλέπει ο έμπορος πού είσαι.'],
    error: ['bad', 'Δεν βρίσκω την τοποθεσία σου αυτή τη στιγμή. Θα ξαναδοκιμάσω μόνο του.'],
    nogeo: ['bad', 'Αυτό το κινητό δεν δίνει τοποθεσία στην εφαρμογή.']}[trackState] || ['', ''];
  el.innerHTML = `<div class="trk ${m[0]}"><span class="dot"></span><span>${m[1]}</span></div>`;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && trackJob) { keepAwake(); send(true); } });

// Πλοήγηση: ανοίγει τους χάρτες του κινητού
const navLink = (addr, area) => `<a class="navb" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addr + ', ' + area + ', Αττική')}" target="_blank" rel="noopener">Πλοήγηση</a>`;

// ----- Ζωντανή θέση: ο έμπορος βλέπει -----
let locs = {}, maps = {}, ageT = null;
const carIcon = () => L.divIcon({className: 'car', html: '<span></span>', iconSize: [30, 30], iconAnchor: [15, 15]});
const pinIcon = t => L.divIcon({className: 'pin', html: `<span>${t}</span>`, iconSize: [28, 28], iconAnchor: [14, 14]});
const dist = (a, b) => { const r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r, h = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
async function loadLocs() {
  const r = await sb.from('driver_locations').select('*');
  locs = r.error ? {} : Object.fromEntries(r.data.map(x => [x.driver_id, x]));
}
const mapBox = j => ['accepted', 'picked_up'].includes(j.status) && j.driver_id
  ? `<div class="map" id="map_${j.id}"></div><p class="note" id="mapn_${j.id}"></p>` : '';
function drawMaps() {
  if (typeof L === 'undefined') return;
  Object.keys(maps).forEach(id => { if (!$('map_' + id)) { maps[id].map.remove(); delete maps[id]; } });
  jobs.filter(j => $('map_' + j.id)).forEach(j => {
    const el = $('map_' + j.id);
    if (maps[j.id] && maps[j.id].el !== el) { maps[j.id].map.remove(); delete maps[j.id]; }
    if (!maps[j.id]) {
      const map = L.map(el, {zoomControl: true, attributionControl: true, scrollWheelZoom: false});
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(map);
      const pts = [];
      if (j.pickup_lat) { L.marker([j.pickup_lat, j.pickup_lng], {icon: pinIcon('Α')}).addTo(map).bindTooltip('Παραλαβή (περίπου): ' + j.pickup_area); pts.push([j.pickup_lat, j.pickup_lng]); }
      if (j.dropoff_lat) { L.marker([j.dropoff_lat, j.dropoff_lng], {icon: pinIcon('Β')}).addTo(map).bindTooltip('Παράδοση (περίπου): ' + j.dropoff_area); pts.push([j.dropoff_lat, j.dropoff_lng]); }
      if (pts.length) map.fitBounds(pts, {padding: [30, 30], maxZoom: 13}); else map.setView([37.98, 23.72], 11);
      maps[j.id] = {map, el, car: null, job: j, follow: true};
      map.on('dragstart zoomstart', e => { if (e.originalEvent || e.type === 'dragstart') maps[j.id].follow = false; });
    }
    maps[j.id].job = j;
    placeCar(j.id);
  });
  clearInterval(ageT); ageT = setInterval(() => Object.keys(maps).forEach(note), 15000);
}
function placeCar(id) {
  const m = maps[id]; if (!m) return;
  const l = locs[m.job.driver_id];
  if (l) {
    const ll = [l.lat, l.lng];
    if (!m.car) m.car = L.marker(ll, {icon: carIcon(), zIndexOffset: 1000}).addTo(m.map).bindTooltip('Ο οδηγός');
    else m.car.setLatLng(ll);
    if (m.follow) { const b = L.latLngBounds([ll]); const t = m.job.status === 'picked_up' ? [m.job.dropoff_lat, m.job.dropoff_lng] : [m.job.pickup_lat, m.job.pickup_lng]; if (t[0]) b.extend(t); m.map.fitBounds(b, {padding: [40, 40], maxZoom: 15}); }
  }
  note(id);
}
function note(id) {
  const m = maps[id], el = $('mapn_' + id); if (!m || !el) return;
  const l = locs[m.job.driver_id];
  if (!l) { el.textContent = 'Η θέση του οδηγού θα εμφανιστεί μόλις ανοίξει την εφαρμογή στο κινητό του.'; return; }
  const sec = Math.round((Date.now() - new Date(l.updated_at)) / 1000);
  const ago = sec < 60 ? 'μόλις τώρα' : sec < 3600 ? `πριν ${Math.round(sec / 60)} λεπτά` : 'πριν πάνω από μία ώρα';
  const j = m.job, t = j.status === 'picked_up' ? [j.dropoff_lat, j.dropoff_lng] : [j.pickup_lat, j.pickup_lng];
  const mins = t[0] ? Math.max(1, Math.round(dist([l.lat, l.lng], t) * 1.35 / 25 * 60)) : null;
  el.innerHTML = `Τελευταία θέση ${ago}.${mins ? ` Φτάνει ${j.status === 'picked_up' ? 'στον προορισμό' : 'για παραλαβή'} σε περίπου <b>${mins} ${mins === 1 ? 'λεπτό' : 'λεπτά'}</b> (χοντρική εκτίμηση).` : ''}${sec > 180 ? ' <span class="warn">Ο οδηγός ίσως έχει κλείσει την εφαρμογή.</span>' : ''}`;
}
function onLoc(payload) {
  if (payload.eventType === 'DELETE') { const id = payload.old?.driver_id; if (id) delete locs[id]; }
  else locs[payload.new.driver_id] = payload.new;
  Object.keys(maps).forEach(placeCar);
}
function dropMaps() { Object.values(maps).forEach(m => m.map.remove()); maps = {}; clearInterval(ageT); }

// ----- Έμπορος -----
function merchantView() {
  const d = new Date(Date.now() + 3 * 36e5), opts = a => a.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
  const areas = AREAS.map(a => `<option>${esc(a)}</option>`).join('');
  app.innerHTML = `<div class="g2">
  <form class="panel" id="jf" novalidate><h2>Νέα αποστολή</h2>
   <div class="row2"><div><label for="j_fa">Παραλαβή από</label><select id="j_fa"><option value="">Περιοχή…</option>${areas}</select></div>
    <div><label for="j_ta">Παράδοση σε</label><select id="j_ta"><option value="">Περιοχή…</option>${areas}</select></div></div>
   <label for="j_fd">Διεύθυνση παραλαβής</label><input id="j_fd" placeholder="π.χ. Θησέως 120, ή μεταφορική και κατάστημα">
   <label for="j_td">Διεύθυνση παράδοσης</label><input id="j_td" placeholder="π.χ. Μεταφορική Ερμής, Ασπρόπυργος">
   <div class="row2"><div><label for="j_dd">Ημέρα</label><input id="j_dd" type="date" value="${ymd(d)}" min="${ymd(new Date())}"></div>
    <div><label for="j_dt">Παράδοση έως</label><input id="j_dt" type="time" value="${hhmm(d)}"></div></div>
   <label for="j_sz">Μέγεθος</label><select id="j_sz">${opts(SIZES).replace('value="M"', 'value="M" selected')}</select>
   <div class="row2"><div><label for="j_pr">Αμοιβή (€)</label><input id="j_pr" type="number" min="5" step="1" inputmode="numeric"></div>
    <div><label for="j_ph">Τηλέφωνο παραλαβής</label><input id="j_ph" type="tel" value="${esc(profile.phone)}"></div></div>
   <div class="est" id="j_est">Διάλεξε περιοχές για πρόταση τιμής.</div>
   <fieldset><legend>Παραστατικό</legend>
    <p class="note">Χωρίς τιμολόγιο ή δελτίο αποστολής ο οδηγός δεν παραλαμβάνει το δέμα. Το βλέπει μόνο ο οδηγός που θα αναλάβει την κούρσα.</p>
    <div class="row2"><div><label for="j_it">Είδος</label><select id="j_it">${opts(INV)}</select></div>
     <div><label for="j_in">Αριθμός</label><input id="j_in" placeholder="π.χ. ΤΔΑ 1234"></div></div>
    <label for="j_if">Φωτογραφία ή PDF</label><div class="up"><input type="file" id="j_if" accept="image/*,application/pdf"><span id="j_ifs">Υποχρεωτικό</span></div>
   </fieldset>
   <label for="j_no">Σημειώσεις για τον οδηγό <span class="opt">(προαιρετικό)</span></label><textarea id="j_no" rows="2" placeholder="π.χ. ρωτήστε στο γκισέ για το δέμα"></textarea>
   <div class="err" id="j_err"></div>
   <button class="primary wide">Δημοσίευση αποστολής</button>
  </form>
  <div><h2>Οι αποστολές μου</h2><div class="list" id="jl">${merchantList()}</div></div></div>`;
  const est = () => {
    const k = km($('j_fa').value, $('j_ta').value);
    if (!k) { $('j_est').textContent = 'Διάλεξε περιοχές για πρόταση τιμής.'; return; }
    const p = suggest(k, $('j_sz').value);
    $('j_est').innerHTML = `Απόσταση περίπου <b>${k} χλμ</b>. Προτεινόμενη αμοιβή <b>${p} €</b>.`;
    if (!$('j_pr').dataset.t) $('j_pr').value = p;
  };
  ['j_fa', 'j_ta', 'j_sz'].forEach(i => $(i).onchange = est);
  $('j_pr').oninput = () => $('j_pr').dataset.t = 1;
  $('j_if').onchange = () => { const f = $('j_if').files[0]; $('j_ifs').textContent = f ? 'Επιλέχθηκε: ' + f.name : 'Υποχρεωτικό'; $('j_ifs').className = f ? 'has' : ''; };
  $('jf').onsubmit = async e => {
    e.preventDefault(); if (busy) return;
    const v = i => $(i).value.trim(), file = $('j_if').files[0];
    const dl = new Date(`${v('j_dd')}T${v('j_dt')}`), price = Math.round(+v('j_pr') * 100);
    const msg = !v('j_fa') || !v('j_ta') ? 'Διάλεξε περιοχή παραλαβής και παράδοσης.'
      : !v('j_fd') || !v('j_td') ? 'Συμπλήρωσε τις διευθύνσεις.'
      : isNaN(dl) || dl <= new Date() ? 'Η προθεσμία πρέπει να είναι στο μέλλον.'
      : !(price >= 500) ? 'Η ελάχιστη αμοιβή είναι 5 €.'
      : !v('j_in') ? 'Συμπλήρωσε τον αριθμό του παραστατικού.'
      : !file ? 'Ανέβασε φωτογραφία ή PDF του παραστατικού.' : '';
    $('j_err').textContent = msg; if (msg) return;
    busy = true; e.submitter.disabled = true; e.submitter.textContent = 'Δημοσίευση…';
    try {
      const invoice_path = await putFile('invoices', file);
      const r = await sb.from('jobs').insert({merchant_id: user.id, pickup_area: v('j_fa'), pickup_address: v('j_fd'), dropoff_area: v('j_ta'), dropoff_address: v('j_td'),
        pickup_lat: COORDS[v('j_fa')]?.[0], pickup_lng: COORDS[v('j_fa')]?.[1], dropoff_lat: COORDS[v('j_ta')]?.[0], dropoff_lng: COORDS[v('j_ta')]?.[1],
        deadline: dl.toISOString(), size: v('j_sz'), price_cents: price, contact_phone: v('j_ph') || null, notes: v('j_no') || null,
        invoice_type: v('j_it'), invoice_number: v('j_in'), invoice_path});
      if (r.error) throw r.error;
      flash('Η αποστολή δημοσιεύτηκε. Οι οδηγοί τη βλέπουν τώρα.');
      busy = false; merchantView(); refresh();
    } catch (err) { fail(err); } finally { busy = false; if (e.submitter.isConnected) { e.submitter.disabled = false; e.submitter.textContent = 'Δημοσίευση αποστολής'; } }
  };
  $('jl').onclick = jobAction;
  drawMaps();
}

const steps = j => j.status === 'cancelled' ? '' : `<div class="steps">${STEPS.map((s, i) => `<span class="${i <= STEPS.indexOf(j.status) ? 'on' : ''}">${JST[s]}</span>`).join('')}</div>`;
const head = (j, priceHtml) => `<div class="jh"><div class="route">${esc(j.pickup_area)} → ${esc(j.dropoff_area)}<small>${esc(j.pickup_address)} → ${esc(j.dropoff_address)}</small></div><div class="price">${priceHtml}</div></div>`;
const meta = j => { const k = km(j.pickup_area, j.dropoff_area), open = ['open', 'accepted', 'picked_up'].includes(j.status), lf = left(j.deadline);
  return `<div class="meta"><span>Έως <b>${esc(when(j.deadline))}</b>${open ? ` <span class="${/έληξε|λ$/.test(lf) && !/ώ/.test(lf) ? 'urgent' : ''}">(${lf})</span>` : ''}</span><span>${esc(lbl(SIZES, j.size))}</span>${k ? `<span>περίπου ${k} χλμ</span>` : ''}</div>`; };

function merchantList() {
  if (!jobs.length) return '<div class="empty">Δεν έχεις αποστολές ακόμη. Η πρώτη σου είναι αριστερά.</div>';
  return jobs.map(j => {
    const c = contacts[j.id];
    const who = c ? `<div class="meta"><span>Οδηγός: <b>${esc(c.name)}</b>, ${esc(c.car)} (${esc(c.plate)})</span>${c.phone ? `<span>Τηλ. <b>${esc(c.phone)}</b></span>` : ''}</div>` : '';
    const photos = [thumb(j.pickup_photo_path, 'Στην παραλαβή'), thumb(j.proof_photo_path, 'Στην παράδοση'), thumb(j.no_invoice_photo_path, 'Χωρίς παραστατικό')].join('');
    return `<article class="job">${head(j, eur(j.price_cents))}${meta(j)}
     <div class="meta"><span>${esc(lbl(INV, j.invoice_type))} <b>${esc(j.invoice_number)}</b></span><span class="badge">${JST[j.status]}</span></div>
     ${who}${steps(j)}${mapBox(j)}
     ${j.status === 'delivered' ? `<p class="okt">Παραδόθηκε ${esc(when(j.delivered_at))}. Το παρέλαβε: <b>${esc(j.received_by)}</b>.</p>` : ''}
     ${j.cancel_reason === 'no_invoice' ? '<p class="warn">Ο οδηγός δεν βρήκε παραστατικό στο δέμα και η κούρσα ακυρώθηκε.</p>' : ''}
     ${j.cancel_reason === 'merchant' ? '<p class="note">Την ακύρωσες εσύ.</p>' : ''}
     ${photos ? `<div class="docs">${photos}</div>` : ''}
     ${j.status === 'open' ? `<div class="acts"><button type="button" class="ghost" data-a="up" data-id="${j.id}">+3 € για γρηγορότερη αποδοχή</button><button type="button" class="ghost" data-a="cancel" data-id="${j.id}">Ακύρωση</button></div>` : ''}
    </article>`;
  }).join('');
}

// ----- Οδηγός -----
function driverView() {
  app.innerHTML = `<div id="trk"></div><div class="sum" id="dsum"></div><div class="g2">
   <div><h2>Διαθέσιμες προσφορές</h2><div class="list" id="offers"></div></div>
   <div><h2>Οι κούρσες μου</h2><div class="list" id="runs"></div></div></div>`;
  driverLists();
  app.onclick = jobAction;
  app.onchange = e => {
    const id = e.target.dataset.photo; if (!id) return;
    const f = e.target.files[0]; if (!f) return;
    if (pend[id]?.url) URL.revokeObjectURL(pend[id].url);
    pend[id] = {file: f, url: URL.createObjectURL(f)};
    const pv = $('pv_' + id); if (pv) pv.innerHTML = `<img src="${pend[id].url}" alt="Η φωτογραφία σου">`;
  };
  app.oninput = e => { if (e.target.dataset.recv) recv[e.target.dataset.recv] = e.target.value; };
}
function driverLists() {
  const now = new Date();
  const offers = jobs.filter(j => j.status === 'open' && !rejected.has(j.id) && new Date(j.deadline) > now);
  const mine = jobs.filter(j => j.driver_id === user.id).sort((a, b) => STEPS.indexOf(b.status === 'cancelled' ? 'delivered' : b.status) - STEPS.indexOf(a.status === 'cancelled' ? 'delivered' : a.status) || 0);
  const active = mine.filter(j => ['accepted', 'picked_up'].includes(j.status)), done = mine.filter(j => j.status === 'delivered' && ymd(new Date(j.delivered_at)) === ymd(now));
  $('dsum').innerHTML = `<div><b>${eur(done.reduce((s, j) => s + net(j), 0))}</b>κέρδη σήμερα</div><div><b>${done.length}</b>παραδόσεις σήμερα</div><div><b>${active.length}</b>σε εξέλιξη</div><div><b>${offers.length}</b>νέες προσφορές</div>`;
  $('offers').innerHTML = offers.length ? offers.map(j => `<article class="job">${head(j, `${eur(j.price_cents)}<small>καθαρά ${eur(net(j))}</small>`)}${meta(j)}
    ${j.notes ? `<div class="meta">${esc(j.notes)}</div>` : ''}<div class="meta"><span>Με ${esc(lbl(INV, j.invoice_type).toLowerCase())}</span></div>
    <div class="acts"><button type="button" class="ghost" data-a="rej" data-id="${j.id}">Όχι, ευχαριστώ</button><button type="button" class="okb" data-a="acc" data-id="${j.id}">Αποδοχή</button></div></article>`).join('')
    : '<div class="empty">Καμία νέα προσφορά αυτή τη στιγμή. Θα εμφανιστούν εδώ αμέσως μόλις δημοσιευτούν.</div>';
  $('runs').innerHTML = mine.length ? mine.map(runCard).join('') : '<div class="empty">Αποδέξου μια προσφορά για να ξεκινήσεις.</div>';
  syncTracking();
}
function runCard(j) {
  const c = contacts[j.id] || {}, p = pend[j.id];
  const photo = (lab) => `<label for="ph_${j.id}">${lab}</label><div class="up"><input type="file" id="ph_${j.id}" data-photo="${j.id}" accept="image/*" capture="environment"><span id="pv_${j.id}" class="pv">${p ? `<img src="${p.url}" alt="Η φωτογραφία σου">` : ''}</span></div>`;
  let body = '';
  if (j.status === 'accepted') body = `
    <ol class="todo"><li>Πήγαινε στο <b>${esc(j.pickup_address)}</b>, ${esc(j.pickup_area)}. ${navLink(j.pickup_address, j.pickup_area)}</li>
     <li>Έλεγξε ότι το δέμα έχει <b>${esc(lbl(INV, j.invoice_type).toLowerCase())} αρ. ${esc(j.invoice_number)}</b>${j.invoice_path ? ` (<a href="${esc(urls[j.invoice_path] || '#')}" target="_blank" rel="noopener">δες το</a>)` : ''}.</li>
     <li>Βγάλε φωτογραφία το δέμα μαζί με το παραστατικό.</li></ol>
    ${photo('Φωτογραφία παραλαβής')}
    <div class="acts"><button type="button" class="okb" data-a="pick" data-id="${j.id}">Παρέλαβα το δέμα</button></div>
    <div class="acts"><button type="button" class="ghost" data-a="noinv" data-id="${j.id}">Δεν υπάρχει παραστατικό</button><button type="button" class="ghost" data-a="drop" data-id="${j.id}">Δεν μπορώ τελικά</button></div>`;
  if (j.status === 'picked_up') body = `
    <ol class="todo"><li>Πήγαινε στο <b>${esc(j.dropoff_address)}</b>, ${esc(j.dropoff_area)}, έως <b>${esc(when(j.deadline))}</b>. ${navLink(j.dropoff_address, j.dropoff_area)}</li>
     <li>Άφησε το δέμα και βγάλε φωτογραφία ότι το άφησες και είναι σε καλή κατάσταση.</li></ol>
    ${photo('Φωτογραφία παράδοσης')}
    <label for="rb_${j.id}">Ποιος το παρέλαβε</label><input id="rb_${j.id}" data-recv="${j.id}" value="${esc(recv[j.id] || '')}" placeholder="π.χ. Γιώργος, γκισέ μεταφορικής">
    <div class="acts"><button type="button" class="okb" data-a="done" data-id="${j.id}">Παραδόθηκε</button></div>`;
  if (j.status === 'delivered') body = `<p class="okt">Παραδόθηκε ${esc(when(j.delivered_at))}. Κέρδος ${eur(net(j))}.</p>`;
  if (j.status === 'cancelled') body = `<p class="note">${j.cancel_reason === 'no_invoice' ? 'Ακυρώθηκε: δεν υπήρχε παραστατικό.' : 'Ακυρώθηκε.'}</p>`;
  return `<article class="job">${head(j, j.status === 'cancelled' ? `<s class="mutp">${eur(net(j))}</s><small>δεν πληρώνεται</small>` : `${eur(net(j))}<small>καθαρά</small>`)}${meta(j)}
   ${c.name ? `<div class="meta"><span>${esc(c.company || '')}, ${esc(c.name)}</span>${c.phone ? `<span>Τηλ. <b>${esc(c.phone)}</b></span>` : ''}</div>` : ''}
   ${j.notes ? `<div class="meta">${esc(j.notes)}</div>` : ''}${steps(j)}${body}</article>`;
}

async function jobAction(e) {
  const b = e.target.closest('[data-a]'); if (!b || busy) return;
  const id = +b.dataset.id, a = b.dataset.a, j = jobs.find(x => x.id === id); if (!j) return;
  const needPhoto = ['pick', 'noinv', 'done'].includes(a);
  if (needPhoto && !pend[id]) { flash(a === 'done' ? 'Βγάλε πρώτα φωτογραφία το δέμα εκεί που το άφησες.' : 'Βγάλε πρώτα φωτογραφία το δέμα.'); $('ph_' + id)?.focus(); return; }
  if (a === 'done' && !(recv[id] || '').trim()) { flash('Γράψε ποιος παρέλαβε το δέμα.'); $('rb_' + id)?.focus(); return; }
  busy = true; b.disabled = true; const txt = b.textContent; b.textContent = 'Περίμενε…';
  try {
    let r;
    if (a === 'acc') r = await sb.rpc('accept_job', {p_job: id});
    if (a === 'rej') r = await sb.from('job_rejections').insert({job_id: id, driver_id: user.id});
    if (a === 'drop') r = await sb.rpc('release_job', {p_job: id});
    if (a === 'cancel') r = await sb.rpc('cancel_job', {p_job: id});
    if (a === 'up') r = await sb.rpc('raise_job_price', {p_job: id, p_new_price_cents: j.price_cents + 300});
    if (needPhoto) {
      const [path, [lat, lng]] = await Promise.all([putFile('jobs', pend[id].file), a === 'noinv' ? Promise.resolve([null, null]) : where()]);
      if (a === 'pick') r = await sb.rpc('pick_up_job', {p_job: id, p_photo: path, p_lat: lat, p_lng: lng});
      if (a === 'noinv') r = await sb.rpc('report_missing_invoice', {p_job: id, p_photo: path});
      if (a === 'done') r = await sb.rpc('deliver_job', {p_job: id, p_photo: path, p_received_by: recv[id].trim(), p_lat: lat, p_lng: lng});
    }
    if (r?.error) throw r.error;
    if (needPhoto) { URL.revokeObjectURL(pend[id].url); delete pend[id]; }
    flash({acc: 'Ανέλαβες την κούρσα', rej: 'Η προσφορά κρύφτηκε', drop: 'Η κούρσα επέστρεψε στις προσφορές', cancel: 'Η αποστολή ακυρώθηκε', up: 'Η αμοιβή ανέβηκε 3 €',
      pick: 'Καταγράφηκε η παραλαβή', noinv: 'Η κούρσα ακυρώθηκε. Ενημερώθηκε ο έμπορος.', done: `Παραδόθηκε. +${eur(net(j))}`}[a]);
    busy = false; await refresh();
  } catch (err) { fail(err); } finally { busy = false; if (b.isConnected) { b.disabled = false; b.textContent = txt; } }
}

// ----- Ελεγκτής: όλες οι αποστολές -----
async function adminJobs() {
  const r = await sb.from('jobs').select('*').order('created_at', {ascending: false}).limit(100);
  if (r.error) return fail(r.error);
  await sign(r.data.flatMap(x => [x.invoice_path, x.pickup_photo_path, x.proof_photo_path, x.no_invoice_photo_path]));
  $('al').innerHTML = r.data.length ? r.data.map(j => `<article class="job">${head(j, eur(j.price_cents))}${meta(j)}
    <div class="meta"><span class="badge">${JST[j.status]}</span>${j.cancel_reason === 'no_invoice' ? '<span class="warn">Χωρίς παραστατικό</span>' : ''}${j.received_by ? `<span>Παρέλαβε: <b>${esc(j.received_by)}</b></span>` : ''}</div>
    <div class="docs">${[thumb(j.invoice_path, 'Παραστατικό ' + (j.invoice_number || '')), thumb(j.pickup_photo_path, 'Παραλαβή'), thumb(j.proof_photo_path, 'Παράδοση'), thumb(j.no_invoice_photo_path, 'Χωρίς παραστατικό')].join('')}</div></article>`).join('')
    : '<div class="panel"><p>Δεν υπάρχουν αποστολές ακόμη.</p></div>';
}

// ---------- Εκκίνηση ----------
// Αν έχει βγει νεότερη έκδοση από αυτή που κράτησε το κινητό, φόρτωσέ τη
async function checkVersion() {
  const mine = document.querySelector('meta[name="afth-v"]')?.content;
  if (!mine || mine === 'dev') return;
  try {
    const html = await (await fetch('./?nocache=' + Date.now(), {cache: 'no-store'})).text();
    const live = html.match(/name="afth-v" content="([^"]+)"/)?.[1];
    if (live && live !== mine && sessionStorage.getItem('afth-reloaded') !== live) { sessionStorage.setItem('afth-reloaded', live); location.reload(); }
  } catch (e) {}
}
checkVersion();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !trackJob) checkVersion(); });
$('out').onclick = async () => { stopTrack(); dropMaps(); if (chan) { sb.removeChannel(chan); chan = null; } await sb.auth.signOut(); };
sb.auth.onAuthStateChange((ev, session) => {
  if (ev === 'PASSWORD_RECOVERY') return setTimeout(newPasswordView, 0);
  // Το SIGNED_IN έρχεται και όταν ο χρήστης ξαναγυρνά στην καρτέλα: τότε δεν ξαναφτιάχνουμε την οθόνη (θα χανόταν ό,τι γράφει)
  if (ev === 'SIGNED_IN' && user && session?.user?.id === user.id) return;
  if (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') { editing = false; setTimeout(route, 0); }
});
}
