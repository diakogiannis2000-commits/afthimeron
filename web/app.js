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
  app.innerHTML = `<div class="seg" role="group" style="max-width:520px">${[['pending','Υπό έλεγχο'],['approved','Εγκεκριμένοι'],['rejected','Για διόρθωση']].map(([k, t]) => `<button type="button" data-f="${k}" aria-pressed="${k === adminFilter}">${t}</button>`).join('')}</div><div id="al" class="list"><p class="note">Φόρτωση…</p></div>`;
  app.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { adminFilter = b.dataset.f; adminView(); });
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

// ---------- Εκκίνηση ----------
$('out').onclick = async () => { await sb.auth.signOut(); };
sb.auth.onAuthStateChange((ev) => {
  if (ev === 'PASSWORD_RECOVERY') return setTimeout(newPasswordView, 0);
  if (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') { editing = false; setTimeout(route, 0); }
});
}
