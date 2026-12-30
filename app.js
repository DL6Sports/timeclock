var API_URL = 'https://script.google.com/macros/s/AKfycbzeZ7zbYjlyaT3bb4yLKZmetix52FjyCw6kmM9IbDHELHMio8saVET13vQjjbghPb6Ecg/exec';
var APP_URL = location.origin + location.pathname;
var MODE = new URLSearchParams(location.search).get('mode') || '';
var KIOSK = MODE === 'kiosk';
var BUILD = '32';
// Version shown to people (login page + header). Change it with every release:
//   BETA 1.0 now → 1.0 at go-live → 1.0.1 for a small change → 1.0.1a for a tiny fix → 1.1 for a new feature → 2.0 for a big update.
var APP_VERSION = 'BETA 1.9.1'; // must match <meta name="build"> in index.html; bump both on every release
var S = { token: null, job: '', me: null, tab: 'clock', mtab: 'live', cfg: { timezone: 'America/New_York', orgName: 'DL6 Sports' }, loc: null, locAt: 0, locErr: '' };
var TICK = null, IDLE = null, LIVE_REFRESH = null;
var LOGO = 'https://www.dl6sports.com/wp-content/themes/sdc-block-theme/assets/images/logo-footer.png';
var PHOTOS = ["https://www.dl6sports.com/wp-content/uploads/2026/11/DL6-Sportsplex-Campus-scaled-e1794865075844.webp", "https://www.dl6sports.com/wp-content/uploads/2026/11/Upstate-SC-Youth-Athletic-Training-scaled.webp", "https://www.dl6sports.com/wp-content/uploads/2026/09/compete-court.webp", "https://www.dl6sports.com/wp-content/uploads/2026/11/DL6-Arcade-Parties-and-Family-Fun-scaled.webp", "https://www.dl6sports.com/wp-content/uploads/2026/09/thomas-jones-e1795144970793.jpg", "https://www.dl6sports.com/wp-content/themes/sdc-block-theme/assets/images/arcade.webp", "https://www.dl6sports.com/wp-content/uploads/2026/09/og-default.jpg", "https://www.dl6sports.com/wp-content/uploads/2026/09/card-play.webp"];
if (KIOSK) document.body.classList.add('kiosk');

// ─────────── Storage (wrapped: may be blocked) ───────────
function store(k, v, persist) { try { (persist ? localStorage : sessionStorage).setItem(k, v); } catch (e) {} }
function load(k) { try { return sessionStorage.getItem(k) || localStorage.getItem(k); } catch (e) { return null; } }
function forget(k) { try { sessionStorage.removeItem(k); localStorage.removeItem(k); } catch (e) {} }

// ─────────── API ───────────
var READ_ONLY = { loginLink: 1, mailSender: 1, config: 1, me: 1, myHistory: 1, myRequests: 1, team: 1, listStaff: 1, staffDetail: 1, listRequests: 1, timeChanges: 1, getPositions: 1,
  invoiceSetup: 1, invoiceDraft: 1, myInvoices: 1, myTrash: 1, getInvoices: 1, invoiceOwners: 1, staffInvoices: 1, linksInfo: 1, adminInfo: 1, statusLog: 1, getPhotos: 1, listProfileRequests: 1, listReminders: 1 };
function call(action, data, tries) {
  tries = tries || 0;
  return new Promise(function (res, rej) {
    var retry = function () {
      if (READ_ONLY[action] && tries < 2) { setTimeout(function () { call(action, data, tries + 1).then(res, rej); }, 1200 * (tries + 1)); return true; }
      return false;
    };
    fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, token: S.token, job: S.job, data: data || {} }) })
      .then(function (resp) { return resp.json(); })
      .then(function (r) {
        if (r && r.ok) return res(r.data);
        var e = (r && r.error) || 'Something went wrong';
        if (e === 'SESSION_EXPIRED') { signOut(true); return rej(new Error('Your session expired. Please sign in again.')); }
        if (e === 'JOB_GONE') { // that extra job was ended: go back to the main job
          setJob(''); rej(new Error('That job is no longer on your profile. You’re back in your main job.'));
          return call('me').then(function (me) { S.me = me; S.tab = 'clock'; renderApp(); }).catch(function () {});
        }
        rej(new Error(e));
      })
      .catch(function () { if (!retry()) rej(new Error('Network error — check your connection and try again.')); });
  });
}

// ─────────── Utils ───────────
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toast(msg, bad) {
  var t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(function () { t.remove(); }, bad ? 4500 : 2600);
}
function fail(e) { if (e && e.message === 'STALE') return; toast(e.message || String(e), true); }
function initials(n) { return String(n || '?').split(' ').map(function (x) { return x[0] || ''; }).join('').slice(0, 2).toUpperCase(); }
function parts(d) {
  var f = new Intl.DateTimeFormat('en-US', { timeZone: S.cfg.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' });
  var o = {}; f.formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
  if (o.hour === '24') o.hour = '00';
  return o;
}
function fmtTime(ts) { if (!ts) return '—'; return new Date(ts).toLocaleTimeString('en-US', { timeZone: S.cfg.timezone, hour: 'numeric', minute: '2-digit' }); }
function fmtDate(ymd, opt) {
  if (!ymd) return '';
  var p = ymd.split('-'); var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
  return d.toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }, opt || {}));
}
function fmtDT(ts) { if (!ts) return '—'; var d = new Date(ts); return d.toLocaleDateString('en-US', { timeZone: S.cfg.timezone, month: 'short', day: 'numeric' }) + ' ' + fmtTime(ts); }
function localInput(ts) { var o = parts(ts ? new Date(ts) : new Date()); return o.year + '-' + o.month + '-' + o.day + 'T' + o.hour + ':' + o.minute; }
function todayYmd() { var o = parts(new Date()); return o.year + '-' + o.month + '-' + o.day; }
function addDays(ymd, n) { var p = ymd.split('-'); var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function weekStartDay() { var w = (S.me && S.me.settings && S.me.settings.weekStart) || (S.cfg && S.cfg.weekStart) || 'MON'; return w === 'SUN' ? 'SUN' : 'MON'; }
function weekLabel() { return weekStartDay() === 'SUN' ? 'Sun–Sat' : 'Mon–Sun'; }
function weekStartYmd() { var o = parts(new Date()); var map = weekStartDay() === 'SUN' ? { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } : { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }; return addDays(todayYmd(), -map[o.weekday]); }
function dur(ms) { ms = Math.max(0, ms); var h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000); return h + 'h ' + (m < 10 ? '0' : '') + m + 'm'; }
function clockDur(ms) { ms = Math.max(0, ms); var h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000); return h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
function hrs(n) { return (Math.round((n || 0) * 100) / 100).toFixed(2); }
var TYPE = { IN: 'Clock in', OUT: 'Clock out', BREAK_START: 'Break start', BREAK_END: 'Break end', LUNCH_START: 'Lunch start', LUNCH_END: 'Lunch end' };
var STATE = { off: 'Clocked out', working: 'On the clock', break: 'On break', lunch: 'At lunch' };
/** What the timer counts from: the shift while working, the break or lunch itself while on one. */
function timerFrom(x) { return new Date((x.state === 'working' && x.shiftStart) || x.since).getTime(); }
function stateChip(s, since) {
  return '<span class="status st-' + s + '"><span class="dot"></span>' + STATE[s] + (since && s !== 'off' ? ' · ' + dur(Date.now() - new Date(since).getTime()) : '') + '</span>';
}
function flagBadges(flags) {
  var cls = { 'Off-site': 'bg-a', 'Edited': 'bg-b', 'Long shift': 'bg-r', 'Missing clock-out': 'bg-r', 'Missing clock-in': 'bg-r', 'No location': 'bg-x', 'On the clock': 'bg-g' };
  return (flags || []).map(function (f) { return '<span class="badge ' + (cls[f] || 'bg-x') + '">' + esc(f) + '</span>'; }).join('');
}
function busy(btn, on) { if (!btn) return; if (on) { btn.dataset.t = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>'; } else { btn.disabled = false; if (btn.dataset.t) btn.innerHTML = btn.dataset.t; } }

// ─────────── Location ───────────
function getLoc(fresh) {
  return new Promise(function (res) {
    if (!fresh && S.loc && Date.now() - S.locAt < 60000) return res(S.loc);
    if (!navigator.geolocation) { S.locErr = 'This device does not share location.'; return res(null); }
    var done = false;
    var t = setTimeout(function () { if (!done) { done = true; res(S.loc || null); } }, 9000);
    navigator.geolocation.getCurrentPosition(function (p) {
      if (done) return; done = true; clearTimeout(t);
      S.loc = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; S.locAt = Date.now(); S.locErr = '';
      res(S.loc); paintLoc();
    }, function (e) {
      if (done) return; done = true; clearTimeout(t);
      S.locErr = e.code === 1 ? 'Location is blocked. Allow location for this site so punches are verified.' : 'Could not get location.';
      res(null); paintLoc();
    }, { enableHighAccuracy: true, timeout: 8500, maximumAge: 30000 });
  });
}
function paintLoc() {
  var el = $('#locline'); if (!el) return;
  if (S.loc) el.innerHTML = '📍 Location ready (±' + Math.round(S.loc.acc) + ' m)';
  else if (S.locErr) el.innerHTML = '⚠️ ' + esc(S.locErr);
  else el.innerHTML = '<span class="spin"></span> Getting your location…';
}

// ─────────── Modal ───────────
function modal(title, body, buttons) {
  closeModal();
  var ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'ov';
  ov.innerHTML = '<div class="md"><h2>' + esc(title) + '</h2><div id="mdb">' + body + '</div><div class="mdft" id="mdft"></div></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
  document.body.appendChild(ov);
  var ft = $('#mdft');
  (buttons || [{ label: 'Close', cls: 'sec' }]).forEach(function (b) {
    var el = document.createElement('button'); el.className = 'btn ' + (b.cls || ''); el.innerHTML = b.label;
    el.onclick = function () { if (b.onClick) { var r = b.onClick(el); if (r !== false && !b.keep) {} } else closeModal(); };
    ft.appendChild(el);
  });
  return ov;
}
function closeModal() { var o = $('#ov'); if (o) o.remove(); }
function formVals(root) {
  var o = {};
  $$('[name]', root).forEach(function (el) { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
  return o;
}
function askReason(title, extra, cb) {
  modal(title, (extra || '') + '<label class="f"><span>Reason for change (required — saved in the audit log)</span><input class="in" name="reason" placeholder="e.g. Forgot to clock out, confirmed with staff"></label>', [
    { label: 'Cancel', cls: 'sec' },
    { label: 'Save', onClick: function (btn) { var v = formVals($('#mdb')); if (!v.reason.trim()) { toast('Please enter a reason', true); return; } busy(btn, true); cb(v, btn); } }
  ]);
}

// ─────────── Boot ───────────
function boot() {
  var k = /^#setup=(\w+)$/.exec(location.hash);
  if (k) { try { history.replaceState(null, '', location.pathname); } catch (e) {} return setupLogin(k[1]); }
  call('config').then(function (c) { S.cfg = c; }).catch(function () {}).then(function () {
    var t = KIOSK ? null : load('dl6_token');
    if (t) {
      S.token = t; S.job = load('dl6_job') || '';
      call('me').then(function (me) { S.me = me; renderApp(); openLink(); }).catch(function (e) { if (S.token && /no longer on your profile/.test(e.message)) return; S.token = null; S.job = ''; forget('dl6_token'); forget('dl6_job'); renderLogin(); });
    } else renderLogin();
  });
}

/** The page behind the link in a login email: see the PIN, choose the password, then go sign in. */
function setupLogin(token) {
  if (S.token) { S.token = null; S.me = null; S.job = ''; forget('dl6_token'); forget('dl6_job'); }
  clearInterval(TICK); clearInterval(LIVE_REFRESH); closeModal(); closeMenu();
  var box = function (h) {
    $('#app').innerHTML = '<div class="login"><div class="collage" aria-hidden="true">' + PHOTOS.map(function (u) { return '<img src="' + u + '" alt="">'; }).join('') + '</div><div class="glow" aria-hidden="true"></div><div class="lwrap"><img class="llogo" src="' + LOGO + '" alt="DL6 Sports"><div class="box">' + h + '</div></div><div class="lver">Ver. ' + esc(APP_VERSION) + '</div></div>';
  };
  box('<div class="loading"><span class="spin"></span></div>');
  call('loginLink', { token: token }).then(function (r) {
    var pin = r.what !== 'password', pw = r.what !== 'pin';
    box('<div style="text-align:center;margin-bottom:16px"><div class="b" style="font-size:20px">Hi ' + esc(r.firstName) + '!</div><div class="muted small">' + (pin && pw ? 'See your PIN and choose your password.' : pin ? 'Here’s your new PIN. Your password is the same as before.' : 'Choose a new password. Your PIN is the same as before.') + '</div></div><form id="sf">' +
      (pin ? '<div style="margin-bottom:16px"><span class="splab">' + (pw ? '1. ' : '') + 'Your PIN</span><button type="button" class="btn sec block" id="spin">Show my PIN</button><div class="spin4 hidden" id="spinv"></div><div class="muted tiny" style="margin-top:4px">The app picks your PIN. Memorize it or save it somewhere private.</div></div>' : '') +
      (pw ? '<input type="text" name="user" autocomplete="username" value="' + (pin ? esc(r.pin) : '') + '" class="hidden" tabindex="-1" aria-hidden="true"><label class="f"><span>' + (pin ? '2. ' : '') + 'Choose a password</span><input class="in" type="password" name="p1" autocomplete="new-password" required></label><label class="f"><span>Type it again</span><input class="in" type="password" name="p2" autocomplete="new-password" required></label><label class="chk"><input type="checkbox" id="spsee"><span>Show password</span></label><div class="muted tiny" style="margin-bottom:12px">At least 8 characters. Don’t use your name or PIN.</div>' : '') +
      '<label class="chk"><input type="checkbox" name="know"><span><b>I know my ' + (pin && pw ? 'PIN and password' : pin ? 'new PIN' : 'new password') + '</b></span></label><div class="err hidden" id="serr" role="alert"></div><button class="btn gold block" id="sbtn" type="submit">' + (pw ? 'Save and go to sign in' : 'Go to sign in') + '</button></form>');
    var seen = !pin, bad = function (m) { var e = $('#serr'); e.textContent = m; e.classList.remove('hidden'); };
    if (pin) $('#spin').onclick = function () { seen = true; this.classList.add('hidden'); $('#spinv').textContent = r.pin; $('#spinv').classList.remove('hidden'); };
    if (pw) $('#spsee').onchange = function () { var t = this.checked ? 'text' : 'password'; $('[name=p1]').type = t; $('[name=p2]').type = t; };
    $('#sf').oninput = function () { $('#serr').classList.add('hidden'); };
    $('#sf').onsubmit = function (e) {
      e.preventDefault(); var v = formVals($('#sf')), b = $('#sbtn');
      if (!seen) return bad('Tap “Show my PIN” first. You need it to sign in.');
      if (pw && v.p1.length < 8) return bad('Use at least 8 characters.');
      if (pw && v.p1 !== v.p2) return bad('The two passwords don’t match.');
      if (!v.know) return bad('Tick the box to confirm. You’ll need ' + (pin && pw ? 'both' : 'it') + ' on the next page.');
      busy(b, true);
      call('finishLogin', { token: token, password: v.p1 }).then(function () { renderLogin('', 'You’re all set. Sign in below. If you use the app from your home screen, open it there.'); }).catch(function (e) { busy(b, false); bad(e.message); });
    };
  }).catch(function (e) {
    box('<div style="text-align:center"><div class="b" style="font-size:20px;margin-bottom:8px">Login link</div><div class="err">' + esc(e.message) + '</div><button class="btn gold block" id="sgo">Go to sign in</button></div>');
    $('#sgo').onclick = function () { renderLogin(); };
  });
}

function renderLogin(msg, good) {
  clearInterval(TICK); clearInterval(LIVE_REFRESH);
  $('#app').innerHTML =
    '<div class="login"><div class="collage" aria-hidden="true">' + PHOTOS.map(function (u) { return '<img src="' + u + '" alt="">'; }).join('') + '</div><div class="glow" aria-hidden="true"></div>' +
    '<div class="lwrap"><img class="llogo" src="' + LOGO + '" alt="DL6 Sports"><div class="tag">Youth Sports + Family Entertainment</div><div class="box">' +
    '<div style="text-align:center;margin-bottom:16px"><div class="b" style="font-size:20px">Time Clock' + (KIOSK ? ' · Kiosk' : '') + '</div><div class="muted small">Sign in with your PIN and password</div></div>' +
    (good ? '<div class="okmsg">' + esc(good) + '</div>' : '') + (msg ? '<div class="err">' + esc(msg) + '</div>' : '') +
    '<form id="lf"><label class="f"><span>PIN</span><input class="in pin" name="pin" inputmode="numeric" pattern="[0-9]*" autocomplete="username" maxlength="6" required></label>' +
    '<label class="f"><span>Password</span><input class="in" type="password" name="password" autocomplete="current-password" required></label>' +
    (KIOSK ? '' : '<label class="chk"><input type="checkbox" name="remember"><span>Keep me signed in on this device<br><span class="muted tiny">Only on your own phone — not on shared devices.</span></span></label>') +
    '<button class="btn gold block" id="lbtn" type="submit">Sign in</button></form>' +
    '<p class="muted tiny" style="margin:14px 0 0;text-align:center">Forgot your PIN or password? Ask your manager to reset it. You’ll get a link by email.</p>' +
    '</div></div><div class="lver">Ver. ' + esc(APP_VERSION) + '</div></div>';
  $('#lf').onsubmit = function (e) {
    e.preventDefault();
    var v = formVals($('#lf')); var btn = $('#lbtn'); busy(btn, true);
    v.kiosk = KIOSK;
    call('login', v).then(function (r) {
      S.token = r.token; S.me = r.me; S.job = '';
      if (!KIOSK) store('dl6_token', r.token, !!v.remember);
      S.tab = 'clock';
      renderApp(); openLink();
    }).catch(function (e) { busy(btn, false); renderLogin(e.message); });
  };
  setTimeout(function () { var p = $('input[name=pin]'); if (p) p.focus(); }, 50);
}

function signOut(silent) {
  var t = S.token;
  S.token = null; S.me = null; S.job = ''; S.photos = {}; forget('dl6_token'); forget('dl6_job'); closeModal(); closeMenu();
  if (t && !silent) { try { fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'logout', token: t }) }); } catch (e) {} }
  renderLogin(silent ? 'Your session ended. Please sign in again.' : '');
}

// ─────────── App shell ───────────
function isMgr() { return S.me && (S.me.role === 'manager' || S.me.role === 'admin'); }
function isAdmin() { return S.me && S.me.role === 'admin'; } // President Admin
function isAdm() { return S.me && (S.me.role === 'admin' || (S.me.role === 'manager' && S.me.adminAccess === true)); } // Admin or President
function roleLabel(p) { return p.role === 'admin' ? 'President Admin' : p.role === 'manager' ? (p.adminAccess ? 'Admin' : 'Manager') : 'Staff'; }

// ─────────── Header menu: Profile, Switch job, Sign out ───────────
function closeMenu() { var m = $('#hmenu'); if (m) m.remove(); var b = $('#mbtn'); if (b) b.setAttribute('aria-expanded', 'false'); }
function openMenu() {
  if ($('#hmenu')) return closeMenu();
  var me = S.me, p = me.profile, el = document.createElement('div');
  el.id = 'hmenu';
  el.innerHTML = '<div class="hm" role="menu"><div class="hmhead">' + av(p) + '<div class="grow"><div class="b">' + esc(p.name) + '</div><div class="muted tiny">' + esc([roleLabel(me), p.position].filter(Boolean).join(' · ')) + '</div></div></div>' +
    (KIOSK ? '' : '<button class="hmi" role="menuitem" id="hmprof">' + ICON.user + '<span class="grow">Profile</span></button><button class="hmi" role="menuitem" id="hmnote">' + ICON.bell + '<span class="grow">Notifications</span>' + (noteCount() ? '<span class="ncnt">' + noteCount() + '</span>' : '') + '</button>') +
    (me.jobs && me.jobs.length > 1 ? '<div class="hmjob"><div class="hmlbl">' + ICON.swap + 'Switch job</div>' + jobPicker('m') + '</div>' : '') +
    '<button class="hmi out" role="menuitem" id="lo">' + ICON.out + '<span class="grow">Sign out</span></button></div>';
  document.body.appendChild(el);
  $('#mbtn').setAttribute('aria-expanded', 'true');
  $('.hm').style.top = ($('.top').getBoundingClientRect().bottom + 6) + 'px';
  el.onclick = function (e) { if (e.target === el) closeMenu(); };
  if ($('#hmprof')) $('#hmprof').onclick = function () { closeMenu(); if (S.tab !== 'profile') S.backTo = S.tab; S.tab = 'profile'; renderApp(); window.scrollTo(0, 0); };
  $('#lo').onclick = function () { signOut(false); };
  if ($('#hmnote')) $('#hmnote').onclick = function () { closeMenu(); if (S.tab !== 'notes') S.backTo = S.tab === 'profile' ? 'clock' : S.tab; S.tab = 'notes'; renderApp(); window.scrollTo(0, 0); };
  bindJobPicker(el);
  var first = $('button', el); if (first) first.focus();
}
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('#hmenu')) { closeMenu(); $('#mbtn').focus(); } });
function svg(d) { return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
var ICON = { bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'), check: svg('<path d="M5 12.5l4.500 4.500L19 7.500"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'), clock: svg('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'), cal: svg('<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>'), pay: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M14.6 11.2c-.5-.7-1.300-1-2.200-1-1.200 0-2.100.600-2.100 1.500 0 2.100 4.500 1 4.500 3.100 0 .900-1 1.600-2.300 1.600-1 0-1.900-.400-2.400-1.100M12.400 9v8.600"/>'), menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'), user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/>'),
  swap: svg('<path d="M4 8h14l-3-3M20 16H6l3 3"/>'), out: svg('<path d="M14 4H6v16h8M10 12h10M17 9l3 3-3 3"/>') };

// Two jobs: a toggle. Three or more: a dropdown.
function jobPicker(k) {
  var js = S.me.jobs || [], tag = function (j) { return j.state !== 'off' ? ' · ' + STATE[j.state] : j.updates ? ' · ' + j.updates + ' update' + (j.updates > 1 ? 's' : '') : ''; };
  if (js.length < 2) return '';
  if (js.length === 2) return '<div class="seg" role="group" aria-label="Switch job">' + js.map(function (j) {
    return '<button type="button" data-job="' + esc(j.id) + '" aria-pressed="' + (j.id === S.me.jobId) + '" class="' + (j.id === S.me.jobId ? 'on' : '') + '">' + esc(j.label) + (tag(j) ? '<small>' + esc(tag(j).slice(3)) + '</small>' : '') + '</button>'; }).join('') + '</div>';
  return '<select class="in" data-jobsel="' + k + '" aria-label="Switch job">' + js.map(function (j) { return '<option value="' + esc(j.id) + '"' + (j.id === S.me.jobId ? ' selected' : '') + '>' + esc(j.label + tag(j)) + '</option>'; }).join('') + '</select>';
}
function bindJobPicker(root) {
  $$('[data-job]', root).forEach(function (b) { b.onclick = function () { switchJob(b.dataset.job, b); }; });
  $$('[data-jobsel]', root).forEach(function (s) { s.onchange = function () { switchJob(s.value, s); }; });
}
function setJob(id) { S.job = id; if (id && !KIOSK) store('dl6_job', id, true); else forget('dl6_job'); }
function switchJob(id, el) {
  if (id === S.me.jobId) return closeMenu();
  var was = S.job; if (el) el.disabled = true;
  setJob(id === S.me.mainId ? '' : id);
  call('me').then(function (me) {
    S.me = me; S.detail = null; S.mtab = 'live'; STAFF_META = null; closeMenu();
    S.tab = 'clock'; renderApp(); window.scrollTo(0, 0);
    toast('Switched to ' + (me.profile.position || me.profile.department || 'your main job'));
  }).catch(function (e) { if (S.job) setJob(was); if (el) el.disabled = false; fail(e); });
}

// ─────────── Headshots ───────────
function pidOf(id) { return String(id || '').split('-J')[0]; }
function av(p, cls) { return '<div class="av' + (cls ? ' ' + cls : '') + '"' + (p.photoV ? ' data-ph="' + esc(pidOf(p.id)) + '" data-phv="' + esc(p.photoV) + '"' : '') + '>' + esc(initials(p.name)) + '</div>'; }
S.photos = {};
var PH_T = null, PH_BUSY = {};
function paintPhotos() {
  var need = {};
  $$('.av[data-ph]').forEach(function (el) {
    var id = el.dataset.ph, v = el.dataset.phv, hit = S.photos[id];
    if (hit && hit.v === v) { if (el.dataset.on !== v && hit.data) { el.dataset.on = v; var im = new Image(); im.alt = ''; im.src = hit.data; el.textContent = ''; el.appendChild(im); } }
    else if (PH_BUSY[id] !== v) { need[id] = v; PH_BUSY[id] = v; }
  });
  var ids = Object.keys(need); if (!ids.length || !S.token) return;
  call('getPhotos', { ids: ids }).then(function (r) { ids.forEach(function (id) { S.photos[id] = { v: need[id], data: r[id] || '' }; delete PH_BUSY[id]; }); paintPhotos(); }).catch(function () { ids.forEach(function (id) { delete PH_BUSY[id]; }); });
}
new MutationObserver(function () { clearTimeout(PH_T); PH_T = setTimeout(paintPhotos, 30); }).observe(document.body, { childList: true, subtree: true });

/** Crops a chosen picture to a small square JPEG and hands it back as text. */
function cropPhoto(f, cb) {
  if (!f) return;
  var url = URL.createObjectURL(f), im = new Image();
  im.onload = function () {
    var n = 240, side = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'), data, q = 0.85; c.width = c.height = n;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
    g.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) * 0.35, side, side, 0, 0, n, n);
    do { data = c.toDataURL('image/jpeg', q); q -= 0.12; } while (data.length > 44000 && q > 0.2);
    URL.revokeObjectURL(url); cb(data);
  };
  im.onerror = function () { toast('That file isn’t a picture this device can open', true); };
  im.src = url;
}
function sendPhoto(id, img) {
  return call('savePhoto', { staffId: id, data: img }).then(function (r) {
    STAFF_META = null; if (img) S.photos[pidOf(id)] = { v: r.photoV, data: img };
    if (S.me && pidOf(id) === S.me.mainId) S.me.profile.photoV = r.photoV;
    return r.photoV;
  });
}
var PHOTO_PICK = '<label class="btn sec sm" style="display:inline-block">Choose or take a photo<input type="file" accept="image/*" id="phfile" class="vh"></label>';
/** The headshot window: pick, preview, save or remove. */
function photoEditor(p, done) {
  var data = null, save = function (btn, img) {
    busy(btn, true);
    sendPhoto(p.id, img).then(function (v) { closeModal(); toast(img ? 'Headshot saved' : 'Headshot removed'); done(v); }).catch(function (e) { busy(btn, false); fail(e); });
  };
  modal('Headshot', '<div style="text-align:center"><div id="phprev">' + av(p, 'xl') + '</div><p class="muted small">A clear photo of the face works best. It’s cropped to a square.</p>' + PHOTO_PICK + '</div>',
    [{ label: 'Cancel', cls: 'sec' }].concat(p.photoV ? [{ label: 'Remove photo', cls: 'sec dangertxt', onClick: function (b) { save(b, ''); } }] : [],
      [{ label: 'Save photo', cls: 'gold', onClick: function (b) { if (!data) return toast('Choose a photo first', true); save(b, data); } }]));
  $('#phfile').onchange = function () { cropPhoto(this.files[0], function (x) { data = x; $('#phprev').innerHTML = '<div class="av xl"><img alt="Preview" src="' + x + '"></div>'; }); };
}

function renderApp() {
  var me = S.me, p = me.profile;
  var tabs = KIOSK ? [] : [['clock', 'Clock'], ['hours', 'My Hours'], ['history', 'History']];
  if (!KIOSK && me.invoiceTool) tabs.push(['invoices', 'Invoices']);
  if (!KIOSK && isMgr()) tabs.push(['manage', (isAdm() ? 'Admin' : 'Manage') + navCount()]);
  closeMenu();
  $('#app').innerHTML =
    '<div class="top' + (me.role === 'admin' ? ' pres-top' : '') + '"><img class="hlogo" src="' + LOGO + '" alt="DL6 Sports"><div><div class="ttl">Time Clock</div><div class="sub"><span class="orgn">' + esc(S.cfg.orgName) + '</span><span class="hver">Ver. ' + esc(APP_VERSION) + '</span></div></div><div class="sp"></div>' + (me.role === 'admin' ? '<button class="prespill" id="presbtn" title="Open Settings">President Admin</button>' : '') +
    '<div class="who">' + esc(p.name) + '<br><span class="tiny" style="opacity:.7">' + (me.role === 'admin' ? esc(p.position || '') : esc(roleLabel(me)) + (p.position ? ' · ' + esc(p.position) : '')) + '</span></div>' +
    '<button class="menubtn" id="mbtn" aria-label="Menu" aria-haspopup="true" aria-expanded="false">' + ICON.menu + '<span class="mcnt hidden" id="mcnt"></span>' + '</button></div>' +
    (tabs.length ? '<div class="nav">' + tabs.map(function (t) { return '<button data-t="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>' : '') +
    '<div class="wrap" id="view"></div>';
  fitNav();
  $('#mbtn').onclick = openMenu; paintNotes();
  if ($('#presbtn')) $('#presbtn').onclick = function () { S.tab = 'manage'; S.mtab = 'settings'; S.detail = null; renderApp(); window.scrollTo(0, 0); };
  $$('.nav button').forEach(function (b) { b.onclick = function () { S.tab = b.dataset.t; renderApp(); }; });
  clearInterval(LIVE_REFRESH);
  if (S.tab === 'clock') viewClock();
  else if (S.tab === 'hours') viewHours();
  else if (S.tab === 'history') viewHistory();
  else if (S.tab === 'manage') viewManage();
  else if (S.tab === 'invoices') viewInvoices();
  else if (S.tab === 'profile') viewProfile();
  else if (S.tab === 'notes') viewNotes();
  if (KIOSK) armIdle();
}

function armIdle() {
  clearTimeout(IDLE);
  IDLE = setTimeout(function () { signOut(false); }, 45000);
  ['click', 'touchstart', 'keydown'].forEach(function (ev) { document.addEventListener(ev, bumpIdle, { passive: true }); });
}
function bumpIdle() { if (!KIOSK || !S.token) return; clearTimeout(IDLE); IDLE = setTimeout(function () { signOut(false); }, 45000); }

// ─────────── Clock view ───────────
function viewClock() {
  var me = S.me;
  var v = $('#view');
  if (!me.canClock) {
    v.innerHTML = '<div class="narrow"><div class="card"><h3>Hi ' + esc(me.profile.firstName) + '</h3><p class="muted">Your profile is set up for managing time, not clocking in. Ask your admin to turn on clocking if you need it.</p>' +
      (isMgr() ? '<button class="btn" onclick="S.tab=\'manage\';renderApp()">Go to ' + (isAdm() ? 'Admin' : 'Manage') + '</button>' : '') + '</div></div>';
    return;
  }
  var elsewhere = (me.jobs || []).filter(function (j) { return j.id !== me.jobId && j.state !== 'off'; })[0];
  var multi = (me.jobs || []).length > 1;
  var st = me.state;
  var bigCls = st === 'off' ? 'in' : st === 'working' ? 'out' : 'brk';
  var bigLbl = st === 'off' ? 'CLOCK IN' : st === 'working' ? 'CLOCK OUT' : st === 'break' ? 'END BREAK' : 'END LUNCH';
  var bigType = st === 'off' ? 'IN' : st === 'working' ? 'OUT' : st === 'break' ? 'BREAK_END' : 'LUNCH_END';
  var o = parts(new Date());
  var tw = me.thisWeek;
  var html = '<div class="narrow">' + (KIOSK ? '' : updatesBanner(me) + profileUpdatesBanner(me) + runsBanner(me.todo && me.todo.runs) + seasonBanner(me.todo && me.todo.seasonal, true)) +
    '<div class="card" style="text-align:center">' +
    '<div class="muted small">' + esc(fmtDate(todayYmd(), { weekday: 'long', month: 'long', day: 'numeric' })) + '</div>' +
    '<div style="font-size:20px;font-weight:800;margin:2px 0 10px">Hi, ' + esc(me.profile.firstName) + '</div>' +
    (multi ? (KIOSK ? '<div class="kjob"><div class="muted small" style="margin-bottom:6px">Which job are you working?</div>' + jobPicker('k') + '</div>' : '<div class="jobtag">' + esc(me.profile.position || me.profile.department) + '</div><br>') : '') +
    stateChip(st) +
    (st !== 'off' ? '<div class="timer" id="tmr">0:00:00</div><div class="muted tiny" id="tmrl"></div>' : '') +
    (elsewhere && st === 'off' ? '<div class="elsew"><b>You’re still clocked in as ' + esc(elsewhere.label) + '.</b><div class="small" style="margin:4px 0 12px">Clock out of that job before you start this one.</div><button class="btn" id="goelse">Switch to ' + esc(elsewhere.label) + '</button></div>' : '<div class="bigwrap"><button class="big ' + bigCls + '" id="bigbtn" data-type="' + bigType + '">' + bigLbl + '<small>' + (st === 'off' ? 'Hold 2 sec to start' : st === 'working' ? 'Hold 2 sec to end shift' : 'Hold 2 sec · back to work') + '</small></button></div>') +
    (st === 'working' ? '<div class="slides">' + slideHtml('BREAK_START', 'Slide to start break ☕', '') + slideHtml('LUNCH_START', 'Slide to start lunch 🍽️', '') + '</div>' : '') +
    (st === 'break' || st === 'lunch' ? '<div class="slides">' + slideHtml('OUT', 'Slide to clock out', 'red') + '</div>' : '') +
    '<div class="loc" id="locline"></div>' +
    '</div>' +
    (KIOSK ? '' :
      '<div class="card"><div class="row"><div class="grow"><div class="muted small">This week (' + weekLabel() + ')</div><div style="font-size:26px;font-weight:800">' + hrs(tw.total) + ' <span class="small muted">hrs</span></div></div>' +
      (tw.otEligible && tw.overOvertime ? '<span class="badge bg-r">Overtime ' + hrs(tw.overtime) + 'h</span>' : tw.nearOvertime ? '<span class="badge bg-a">Close to ' + tw.otThreshold + 'h</span>' : '') +
      '<button class="btn sec sm" onclick="S.tab=\'hours\';renderApp()">Details</button></div></div>') +
    '<div class="card"><h3>Today</h3><div class="small muted" style="margin:-4px 0 8px">' + todayLine(me) + '</div>' + (me.todayPunches.length ? '<ul class="tl">' + me.todayPunches.map(function (p) {
      return '<li><div class="t">' + fmtTime(p.ts) + '</div><div class="grow"><div class="b">' + TYPE[p.type] + '</div><div class="muted tiny">' + esc(p.onSite ? p.locationName : p.address) + (p.onSite ? ' <span class="badge bg-g">On site</span>' : '') + (p.edited ? ' <span class="badge bg-b">Edited</span>' : '') + '</div></div></li>';
    }).join('') + '</ul>' : '<div class="muted small">No punches yet today.</div>') + '</div>' +
    (KIOSK || selfFix(me) ? '' : fixCard()) +
    '</div>';
  v.innerHTML = html;
  paintLoc(); getLoc(false);
  if ($('#goelse')) $('#goelse').onclick = function () { switchJob(elsewhere.id, this); };
  if (KIOSK) bindJobPicker(v);
  bindSeason(v); bindRuns(v);
  var bb = $('#bigbtn'); if (bb) holdify(bb, 2000, function () { punch(bb.dataset.type, bb); });
  $$('.slide[data-p]').forEach(function (s) { slidify(s, function () { punch(s.dataset.p, s); }); });
  if ($('#fixbtn')) $('#fixbtn').onclick = requestFix;
  bindRequestButtons();
  clearInterval(TICK);
  if (st !== 'off') {
    var tick = function () {
      var el = $('#tmr'); if (!el) return clearInterval(TICK);
      var start = timerFrom(me);
      el.textContent = clockDur(Date.now() - start);
      $('#tmrl').textContent = st === 'working' ? 'Shift started ' + fmtTime(me.shiftStart) : STATE[st] + ' since ' + fmtTime(me.since) + (me.shiftStart ? ' · shift started ' + fmtTime(me.shiftStart) : '');
    };
    tick(); TICK = setInterval(tick, 1000);
  }
}

function punch(type, btn) {
  if (type === 'OUT' && !confirm('Clock out now?')) return;
  busy(btn, true);
  getLoc(true).then(function (loc) {
    var d = { type: type, kiosk: KIOSK };
    if (loc) { d.lat = loc.lat; d.lng = loc.lng; d.acc = loc.acc; }
    return call('punch', d);
  }).then(function (r) {
    S.me = r.me;
    var p = r.punch;
    if (KIOSK) return kioskConfirm(p);
    toast(TYPE[p.type] + ' at ' + fmtTime(p.ts) + (p.onSite ? ' · ' + p.locationName : ''));
    renderApp();
  }).catch(function (e) { fail(e); renderApp(); });
}

function todayLine(me) {
  var t = me.todaySummary || { hours: 0, breakMin: 0, lunchMin: 0 };
  return '<b style="color:var(--ink)">' + hrs(t.hours) + ' h</b> paid today' +
    (t.breakMin ? ' · Break ' + t.breakMin + 'm (' + (me.settings.breakPaid ? 'paid' : 'unpaid') + ')' : '') +
    (t.lunchMin ? ' · Lunch ' + t.lunchMin + 'm (' + (me.settings.lunchPaid ? 'paid' : 'unpaid') + ')' : '');
}

function slideHtml(type, label, cls) {
  return '<div class="slide ' + cls + '" data-p="' + type + '" role="button" tabindex="0" aria-label="' + esc(label.replace(/[^\w ]/g, '').trim()) + '"><div class="slide-fill"></div><div class="slide-lbl">' + label + '</div><div class="knob" aria-hidden="true">›››</div></div>';
}

/** Press-and-hold: runs done() after ms of continuous press; a short tap shows a hint. */
function holdify(btn, ms, done) {
  var ring = document.createElement('span'); ring.className = 'ring'; btn.appendChild(ring);
  var t0 = 0, raf = 0;
  function step() {
    var p = Math.min(1, (Date.now() - t0) / ms);
    btn.style.setProperty('--p', (p * 100) + '%');
    if (p >= 1) { t0 = 0; btn.classList.remove('holding'); try { navigator.vibrate && navigator.vibrate(35); } catch (e) {} done(); }
    else raf = requestAnimationFrame(step);
  }
  btn.addEventListener('pointerdown', function (e) { if (btn.disabled) return; e.preventDefault(); t0 = Date.now(); btn.classList.add('holding'); raf = requestAnimationFrame(step); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
    btn.addEventListener(ev, function () {
      if (!t0) return;
      cancelAnimationFrame(raf); btn.classList.remove('holding');
      if (Date.now() - t0 < ms) { btn.style.setProperty('--p', '0%'); if (ev === 'pointerup') toast('Press and hold for 2 seconds'); }
      t0 = 0;
    });
  });
  btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  btn.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (confirm(btn.textContent.replace(/Hold.*/, '').trim() + '?')) done(); } });
  btn.addEventListener('click', function (e) { e.preventDefault(); });
}

/** Slide-to-confirm: drag the knob to the end to run done(). */
function slidify(el, done) {
  var knob = el.querySelector('.knob'), fill = el.querySelector('.slide-fill');
  var x0 = 0, dx = 0, max = 0, active = false;
  function set(v) { knob.style.transform = 'translateX(' + v + 'px)'; fill.style.width = (v + knob.offsetWidth + 10) + 'px'; }
  knob.addEventListener('pointerdown', function (e) { e.preventDefault(); active = true; x0 = e.clientX; dx = 0; max = el.clientWidth - knob.offsetWidth - 10; try { knob.setPointerCapture(e.pointerId); } catch (er) {} knob.style.transition = fill.style.transition = ''; });
  knob.addEventListener('pointermove', function (e) { if (!active) return; dx = Math.max(0, Math.min(max, e.clientX - x0)); set(dx); });
  function end() {
    if (!active) return; active = false;
    if (dx >= max * 0.9) { set(max); try { navigator.vibrate && navigator.vibrate(35); } catch (e) {} done(); }
    else { knob.style.transition = 'transform .2s'; fill.style.transition = 'width .2s'; set(0); }
    dx = 0;
  }
  knob.addEventListener('pointerup', end); knob.addEventListener('pointercancel', end);
  el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(); } });
}

function kioskConfirm(p) {
  var good = p.type === 'IN' || /END/.test(p.type);
  var c = document.createElement('div'); c.className = 'confirm';
  c.style.background = p.type === 'OUT' ? '#b91c1c' : good ? '#15803d' : '#b45309';
  c.innerHTML = '<div><div class="ic">' + (p.type === 'OUT' ? '👋' : '✅') + '</div><h1>' + TYPE[p.type] + '</h1><div style="font-size:20px">' + esc(S.me.profile.name) + ' · ' + fmtTime(p.ts) + '</div><div style="opacity:.85;margin-top:6px">' + esc(p.onSite ? p.locationName : p.address) + '</div><p style="opacity:.7;margin-top:24px">Signing out…</p></div>';
  document.body.appendChild(c);
  setTimeout(function () { c.remove(); signOut(false); }, 3500);
}

function requestFix() {
  modal('Request a time fix', '<p class="muted small" style="margin-top:0">You can\'t change your own time. Tell your manager what happened and they\'ll fix it.</p>' +
    '<label class="f"><span>What happened?</span><select class="in" name="punchType"><option value="IN">I forgot to clock in</option><option value="OUT">I forgot to clock out</option><option value="BREAK_START">I forgot to log a break / lunch</option><option value="">Other / wrong time</option></select></label>' +
    '<label class="f"><span>When should it have been?</span><input class="in" type="datetime-local" name="requestedTime" value="' + localInput() + '"></label>' +
    '<label class="f"><span>Details</span><textarea class="in" name="note" rows="3" placeholder="e.g. Clocked in late — started at the Spartanburg game at 6:00 PM"></textarea></label>',
    [{ label: 'Cancel', cls: 'sec' }, {
      label: 'Send request', onClick: function (btn) {
        var v = formVals($('#mdb')); if (!v.note.trim()) return toast('Please add details', true);
        busy(btn, true);
        call('requestFix', v).then(function () { closeModal(); toast('Request sent to your manager'); }).catch(function (e) { busy(btn, false); fail(e); });
      }
    }]);
}

// ─────────── My hours ───────────
function weekCard(w, title, isCurrent) {
  var max = Math.max(8, Math.max.apply(null, w.days.map(function (d) { return d.hours; })));
  var today = todayYmd();
  return '<div class="card"><div class="row"><div class="grow"><h3 style="margin:0">' + title + '</h3><div class="muted small">' + fmtDate(w.weekStart, { weekday: undefined }) + ' – ' + fmtDate(w.weekEnd, { weekday: undefined }) + '</div></div>' +
    '<div class="right"><div style="font-size:26px;font-weight:800">' + hrs(w.total) + '</div><div class="muted tiny">hours</div></div></div>' +
    '<div class="bars">' + w.days.map(function (d) { return '<div class="bar' + (isCurrent && d.date === today ? ' today' : '') + '" style="height:' + Math.max(2, d.hours / max * 100) + '%" title="' + hrs(d.hours) + 'h"></div>'; }).join('') + '</div>' +
    '<div class="barlbl">' + w.days.map(function (d) { return '<div><b>' + (d.hours ? hrs(d.hours) : '–') + '</b>' + fmtDate(d.date, { month: undefined, day: undefined }) + '</div>'; }).join('') + '</div>' +
    (w.otEligible ? '<div class="row small" style="margin-top:12px"><span class="badge bg-x">Regular ' + hrs(w.regular) + 'h</span><span class="badge ' + (w.overtime > 0 ? 'bg-r' : 'bg-x') + '">Overtime ' + hrs(w.overtime) + 'h</span><span class="muted tiny">Overtime after ' + w.otThreshold + 'h / week' + (w.otherJobHours ? ', all your jobs together (' + hrs(w.allJobsTotal) + 'h)' : '') + '</span></div>'
      : '<div class="row small" style="margin-top:12px"><span class="badge bg-b">Target ' + (w.targetHours || 40) + 'h / week</span><span class="muted tiny">' + esc(w.workerType || '') + ' · no overtime pay</span></div>') +
    '</div>';
}
function viewHours() {
  var me = S.me;
  $('#view').innerHTML = '<div class="narrow"><div class="card"><h3>Today</h3><div class="small">' + todayLine(me) + '</div></div>' + weekCard(me.thisWeek, 'This week', true) + weekCard(me.lastWeek, 'Last week', false) +
    '<p class="muted tiny" style="text-align:center">Paid hours ' + (me.settings.lunchPaid ? 'include' : 'exclude') + ' lunch and ' + (me.settings.breakPaid ? 'include' : 'exclude') + ' breaks.</p>' +
    '<button class="btn sec block" onclick="S.tab=\'history\';renderApp()">See full history</button>' + (selfFix(me) ? '' : fixCard()) + '</div>';
  if ($('#fixbtn')) $('#fixbtn').onclick = requestFix;
}

function threadHtml(q) {
  var t = []; try { t = JSON.parse(q.thread || '[]'); } catch (e) {}
  if (!t.length) return '';
  return '<div class="thread">' + t.map(function (x) {
    return '<div class="tiny"><b>' + esc(x.by) + '</b> · ' + esc(x.action) + ' · <span class="muted">' + esc(x.ts) + '</span>' + (x.note ? '<div class="small">“' + esc(x.note) + '”</div>' : '') + '</div>';
  }).join('') + '</div>';
}

function updatesBanner(me) {
  return (me.requestUpdates || []).map(function (q) {
    var ok = q.status === 'Approved';
    return '<div class="card" style="border-color:' + (ok ? '#86efac' : '#fca5a5') + ';background:' + (ok ? '#f0fdf4' : '#fef2f2') + '">' +
      '<div class="b">' + (ok ? '✅ Your fix request was approved' : '❌ Your fix request was declined') + '</div>' +
      '<div class="small" style="margin:4px 0">“' + esc(q.note) + '”</div>' +
      (q.resolution ? '<div class="small"><b>' + esc(q.resolvedBy) + ':</b> ' + esc(q.resolution) + '</div>' : '') +
      '<div class="row" style="margin-top:10px">' + (ok ? '' : '<button class="btn sec sm" data-disp="' + q.id + '">Dispute</button>') + '<button class="btn sm" data-ack="' + q.id + '">Got it</button></div></div>';
  }).join('');
}

function bindRequestButtons() {
  $$('[data-ack]').forEach(function (b) {
    b.onclick = function () { busy(b, true); call('ackRequest', { id: b.dataset.ack }).then(function () { return call('me'); }).then(function (me) { S.me = me; renderApp(); }).catch(fail); };
  });
  $$('[data-disp]').forEach(function (b) { b.onclick = function () { disputeForm(b.dataset.disp); }; });
  $$('[data-pack]').forEach(function (b) {
    b.onclick = function () { busy(b, true); call('ackProfileRequest', { id: b.dataset.pack }).then(function () { return call('me'); }).then(function (me) { S.me = me; renderApp(); }).catch(function (e) { busy(b, false); fail(e); }); };
  });
  $$('[data-pdisp]').forEach(function (b) { b.onclick = function () { disputeForm(b.dataset.pdisp, true); }; });
}

function profileUpdatesBanner(me) {
  return (me.profileUpdates || []).map(function (q) {
    var ok = q.status === 'Approved';
    return '<div class="card" style="border-color:' + (ok ? '#86efac' : '#fca5a5') + ';background:' + (ok ? '#f0fdf4' : '#fef2f2') + '">' +
      '<div class="b">' + (ok ? '✅ Your profile was updated' : '❌ Your profile change was declined') + '</div>' +
      '<div class="small" style="margin:4px 0">' + esc(q.topic) + ': “' + esc(q.note) + '”</div>' +
      (q.resolution ? '<div class="small"><b>' + esc(q.resolvedBy) + ':</b> ' + esc(q.resolution) + '</div>' : '') +
      '<div class="row" style="margin-top:10px">' + (ok ? '' : '<button class="btn sec sm" data-pdisp="' + q.id + '">Dispute</button>') + '<button class="btn sm" data-pack="' + q.id + '">Got it</button></div></div>';
  }).join('');
}

function endsText(x) { return x.days > 1 ? 'in ' + x.days + ' days' : x.days === 1 ? 'tomorrow' : x.days === 0 ? 'today' : Math.abs(x.days) + ' day' + (x.days === -1 ? '' : 's') + ' ago'; }
/** The red number on the Manage / Admin tab: profile requests waiting plus payroll reports due. */
function navCount() { var t = S.me.todo || {}, n = (t.profile || 0) + (t.runs || []).length; return n ? ' <span class="ncnt" title="Waiting for you">' + n + '</span>' : ''; }
function paintNavCount() { var b = $('.nav [data-t=manage]'); if (!b) return; var o = $('.ncnt', b); if (o) o.remove(); b.insertAdjacentHTML('beforeend', navCount()); var c = $('#exc'), n = ((S.me.todo || {}).runs || []).length; if (c) { c.textContent = n || ''; c.classList.toggle('hidden', !n); } }
function setRuns(list) { if (S.me.todo) S.me.todo.runs = list.filter(function (r) { return r.due; }); paintNavCount(); }
function runWhen(r) { return r.days < 0 ? 'overdue by ' + Math.abs(r.days) + ' day' + (r.days === -1 ? '' : 's') : r.days === 0 ? 'due today' : r.days === 1 ? 'due tomorrow' : 'due in ' + r.days + ' days'; }
function spanText(a) { return fmtDate(a[0], { weekday: undefined }) + ' – ' + fmtDate(a[1], { weekday: undefined }); }
function runsBanner(list) {
  if (!list || !list.length) return '';
  return '<div class="card runs">' + list.map(function (r) { return '<div class="row"><span class="ricon">' + ICON.pay + '</span><div class="grow"><b>' + esc(r.name) + '</b> is ' + runWhen(r) + '<div class="muted small">' + esc((r.who || {}).label || '') + ' · hours for ' + spanText(runRange(r.period, r.dueDate)) + '</div></div><button class="btn sm paybtn" data-run="' + esc(r.id) + '">Open report</button></div>'; }).join('') + '</div>';
}
function bindRuns(root) { $$('[data-run]', root).forEach(function (b) { b.onclick = function () { S.openRun = b.dataset.run; S.tab = 'manage'; S.mtab = 'export'; S.detail = null; renderApp(); window.scrollTo(0, 0); }; }); }
// Dates for a payroll run, worked out from the day it's due.
function ymLast(ym) { return ('0' + new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate()).slice(-2); }
function runRange(period, due) {
  var dow = new Date(due + 'T12:00:00Z').getUTCDay(), ws = addDays(due, -(weekStartDay() === 'SUN' ? dow : (dow + 6) % 7)), ym = due.slice(0, 7), d = +due.slice(8), end = due.slice(8) === ymLast(ym), prev = addDays(ym + '-01', -1);
  if (period === 'this') return [ws, addDays(ws, 6)];
  if (period === '2weeks') return [addDays(ws, -14), addDays(ws, -1)];
  if (period === 'half') return end ? [ym + '-16', due] : d >= 15 ? [ym + '-01', ym + '-15'] : [prev.slice(0, 7) + '-16', prev];
  if (period === 'month') return end ? [ym + '-01', due] : [prev.slice(0, 7) + '-01', prev];
  return [addDays(ws, -7), addDays(ws, -1)];
}
/** Same rule as the server: twice-a-month runs land on fixed days. */
function firstRun(freq, ymd) {
  var ym = ymd.slice(0, 7), d = +ymd.slice(8);
  if (freq === 'half1') return d === 1 ? ymd : d <= 16 ? ym + '-16' : addDays(ym + '-' + ymLast(ym), 1);
  if (freq === 'half15') return d <= 15 ? ym + '-15' : ym + '-' + ymLast(ym);
  return ymd;
}
/** Seasonal people whose planned end date is near or past. Short = the one-line version on the manager's Clock tab. */
function seasonBanner(list, short) {
  if (!list || !list.length) return '';
  if (short) return '<div class="card seas"><div class="row"><div class="grow"><b>⏳ ' + (list.length === 1 ? esc(list[0].name) + '’s season ' + (list[0].days < 0 ? 'ended ' : 'ends ') + endsText(list[0]) : list.length + ' seasonal people are at or near their end date') + '</b></div><button class="btn sec sm" data-seasgo="1">View</button></div></div>';
  return '<div class="card seas"><h3>⏳ Seasonal staff: end dates coming up</h3>' + list.map(function (x) {
    return '<div class="prow"><div class="grow"><b>' + esc(x.name) + '</b> <span class="muted">· ' + esc(x.position) + '</span></div><span class="badge ' + (x.days < 0 ? 'bg-r' : 'bg-a') + '">' + (x.days < 0 ? 'Ended ' : 'Ends ') + endsText(x) + ' · ' + fmtDate(x.date, { weekday: undefined }) + '</span><button class="btn sec sm" data-seas="' + esc(x.id) + '">Open profile</button></div>';
  }).join('') + '<p class="muted tiny" style="margin:8px 0 0">They stay active until someone deactivates them. If they’re staying longer, change the end date on their profile.</p></div>';
}
function bindSeason(root) {
  $$('[data-seasgo]', root).forEach(function (b) { b.onclick = function () { S.tab = 'manage'; S.mtab = 'live'; S.detail = null; renderApp(); window.scrollTo(0, 0); }; });
  $$('[data-seas]', root).forEach(function (b) { b.onclick = function () { openDetail(pidOf(b.dataset.seas), b.dataset.seas); }; });
}

// ─────────── Notifications ───────────
/** What's waiting for this person in any of their jobs. The server sends the list; being clocked in to another job is added here. */
function noteList() {
  var me = S.me, l = (me.notices || []).slice();
  (me.jobs || []).forEach(function (j) { if (j.id !== me.jobId && j.state !== 'off') l.unshift({ id: 'on:' + j.id, kind: 'on', state: 'todo', title: 'You’re still clocked in as ' + j.label, text: STATE[j.state], job: j.id }); });
  return l;
}
function noteCount() { return KIOSK || !S.me ? 0 : noteList().filter(function (n) { return n.state !== 'old'; }).length; }
function paintNotes() { var c = $('#mcnt'), n = noteCount(); if (!c) return; c.textContent = n > 99 ? '99+' : n; c.classList.toggle('hidden', !n); $('#mbtn').setAttribute('aria-label', n ? 'Menu, ' + n + ' notification' + (n > 1 ? 's' : '') : 'Menu'); }
var NOTE_AT = 0;
/** Keeps the numbers fresh without redrawing the screen someone is using. */
function refreshNotes(force) {
  if (!S.token || !S.me || KIOSK || (!force && Date.now() - NOTE_AT < 60000)) return Promise.resolve(); NOTE_AT = Date.now();
  var tok = S.token, job = S.me.jobId;
  return call('me').then(function (me) { if (S.token !== tok || !S.me || S.me.jobId !== job) return; S.me.notices = me.notices; S.me.todo = me.todo; S.me.jobs = me.jobs; paintNotes(); if (isMgr()) paintNavCount(); }).catch(function () {});
}
var NOTE_ICON = { fixwait: 'clock', profwait: 'user', season: 'cal', run: 'pay', on: 'clock' };
function noteWhen(n) {
  if (n.kind === 'run') return runWhen(n.run).replace(/^./, function (c) { return c.toUpperCase(); }) + ' · hours for ' + spanText(runRange(n.run.period, n.run.dueDate));
  if (n.kind === 'season') return (n.days < 0 ? 'Ended ' : 'Ends ') + endsText(n) + ' · ' + fmtDate(n.date);
  return n.when ? fmtDate(String(n.when).slice(0, 10)) + ', ' + clock12(String(n.when).slice(11, 16)) : '';
}
function clock12(t) { var h = +t.slice(0, 2); return t ? (h % 12 || 12) + t.slice(2, 5) + (h < 12 ? ' AM' : ' PM') : ''; }
function viewNotes() {
  var draw = function () {
    if (S.tab !== 'notes' || !$('#view')) return;
    var l = noteList(), sec = function (t, s, sub) {
      var a = l.filter(function (n) { return n.state === s; }); if (!a.length) return '';
      return '<h3 class="nth">' + t + ' <span class="muted small" style="font-weight:500">' + sub + '</span></h3><div class="card nts">' + a.map(function (n) {
        var ans = n.kind === 'fix' || n.kind === 'prof';
        return '<button class="nt ' + (s === 'old' ? 'old' : '') + '" data-n="' + esc(n.id) + '"><span class="nti ' + (ans ? n.ok ? 'g' : 'r' : n.kind === 'run' ? 'p' : 'a') + '">' + ICON[ans ? n.ok ? 'check' : 'x' : NOTE_ICON[n.kind]] + '</span><span class="grow"><b>' + esc(n.title) + '</b>' + (n.jobLabel && n.kind !== 'run' && n.kind !== 'prof' ? ' <span class="badge bg-b">' + esc(n.jobLabel) + '</span>' : '') +
          (n.text ? '<span class="ntx">' + esc(n.text) + '</span>' : '') + '<span class="muted tiny">' + esc(noteWhen(n)) + '</span></span><span class="chev" aria-hidden="true">›</span></button>';
      }).join('') + '</div>';
    };
    var top = sec('To do', 'todo', 'stays here until it’s taken care of') + sec('New', 'new', '');
    $('#view').innerHTML = '<div class="narrow"><button class="btn ghost backbtn" id="ntback">← Back</button><h2 style="margin:0 0 4px">Notifications</h2><p class="muted small" style="margin:0 0 14px">Tap one to go to it.</p>' +
      (top || '<div class="card empty">You’re all caught up. 🎉</div>') + sec('Earlier', 'old', 'last 30 days') + '</div>';
    $('#ntback').onclick = function () { S.tab = S.backTo || 'clock'; renderApp(); window.scrollTo(0, 0); };
    $$('[data-n]').forEach(function (b) { b.onclick = function () { b.disabled = true; openNote(l.filter(function (n) { return n.id === b.dataset.n; })[0]).catch(function (e) { b.disabled = false; fail(e); }); }; });
  };
  draw(); refreshNotes(true).then(draw);
}
/** Goes to where a notification lives, switching job first when it belongs to another one. */
function openNote(n) {
  var go = function () {
    S.focus = n.ref || null; S.detail = null;
    if (n.kind === 'fix') S.tab = 'history';
    else if (n.kind === 'prof') { S.tab = 'profile'; S.backTo = 'clock'; }
    else if (n.kind === 'on') S.tab = 'clock';
    else { S.tab = 'manage'; S.mtab = { fixwait: 'requests', profwait: 'profreq', run: 'export', season: 'staff' }[n.kind]; if (n.kind === 'run') S.openRun = n.ref; if (n.kind === 'season') { S.detail = pidOf(n.ref); S.djob = 'all'; } }
    renderApp(); window.scrollTo(0, 0);
    if (n.state === 'new') call(n.kind === 'fix' ? 'ackRequest' : 'ackProfileRequest', { id: n.ref }).then(function () {
      var drop = function (a) { return (a || []).filter(function (x) { return x.id !== n.ref; }); }; S.me.requestUpdates = drop(S.me.requestUpdates); S.me.profileUpdates = drop(S.me.profileUpdates);
      if (n.kind === 'prof' && S.tab === 'profile') { S.focus = n.ref; viewProfile(); } return refreshNotes(true);
    }).catch(function () {});
  };
  if (!n.job || n.job === S.me.jobId || n.kind === 'prof') { go(); return Promise.resolve(); }
  var was = S.job; setJob(n.job === S.me.mainId ? '' : n.job);
  return call('me').then(function (me) { S.me = me; STAFF_META = null; go(); toast('Switched to ' + (me.profile.position || me.profile.department || 'your main job')); }).catch(function (e) { if (S.job) setJob(was); throw e; });
}
/** Scrolls to the request someone came for and marks it for a moment. */
function focusOn(root) {
  if (!S.focus || !root) return; var el = $('[data-rq="' + S.focus + '"]', root); if (!el) return; S.focus = null;
  window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.pageYOffset - 150)); el.classList.add('flash');
}
/** The button in a reminder email opens the app right on that report. */
var LINK_RUN = new URLSearchParams(location.search).get('run'), LINK_NOTE = new URLSearchParams(location.search).get('note');
function openLink() {
  if (LINK_NOTE && !KIOSK) {
    var nid = LINK_NOTE, hit = noteList().filter(function (x) { return x.id === nid; })[0]; LINK_NOTE = null;
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    if (hit) return openNote(hit).catch(fail);
    S.tab = 'notes'; S.backTo = 'clock'; return renderApp();
  }
  var id = LINK_RUN; if (!id || KIOSK) return; LINK_RUN = null;
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
  var n = noteList().filter(function (x) { return x.kind === 'run' && x.ref === id; })[0];
  if (n) return openNote(n).catch(fail);
  if (isMgr()) { S.openRun = id; S.tab = 'manage'; S.mtab = 'export'; S.detail = null; renderApp(); }
}

// ─────────── My profile (view only; changes go through an Admin) ───────────
function otText(p) { return p.otRate + '× after the weekly limit' + (p.hourlyRate ? ' ($' + (p.hourlyRate * p.otRate).toFixed(2) + '/hour)' : ''); }
function viewProfile() {
  var me = S.me, p = me.profile, pres = isAdmin(), multi = (me.jobs || []).length > 1;
  var row = function (l, v) { return '<div class="pfrow"><dt>' + l + '</dt><dd>' + (v ? esc(v) : '<span class="muted">Not set</span>') + '</dd></div>'; };
  var hourly = p.workerType === 'Hourly (W-2)', con = p.workerType === 'Contractor (1099)';
  $('#view').innerHTML = '<div class="narrow"><button class="btn ghost backbtn" id="pfback">← Back</button>' + profileUpdatesBanner(me) + '<div class="card"><div class="pfhead">' + av(p, 'xl') + '<div class="grow"><div style="font-size:20px;font-weight:800">' + esc(p.name) + '</div><div class="muted small">' + esc([p.position, p.department].filter(Boolean).join(' · ')) + '</div>' +
    '<button class="btn sec sm" id="pfph" style="margin-top:8px">' + (p.photoV ? 'Change or remove headshot' : 'Add a headshot') + '</button></div></div></div>' +
    '<div class="card"><h3>Contact</h3><dl class="pf">' + row('Work email', p.email) + row('Personal email', p.personalEmail) + row('Phone', p.phone) + '</dl></div>' +
    '<div class="card"><h3>' + (multi ? 'This job' : 'Job') + '</h3><dl class="pf">' + row('Role', roleLabel(me)) + row('Department', p.department) + row('Position', p.position) +
    (pres ? '' : row('Reports to', me.reportsToName)) + row('Home location', me.homeLocationName || 'None / travels') + row('Start date', p.startDate ? fmtDate(p.startDate, { weekday: undefined, year: 'numeric' }) : '') + '</dl>' +
    (multi ? '<p class="muted tiny" style="margin:10px 0 0">You have ' + me.jobs.length + ' jobs. To see another one, use <b>Switch job</b> in the menu.</p>' : '') + '</div>' +
    '<div class="card"><h3>Employment</h3><dl class="pf">' + row('Worker type', p.workerType) + row('Work schedule', p.season === 'Seasonal' ? 'Part of year (seasonal)' : 'All year (year-round)') + (p.season === 'Seasonal' ? row('Last day of the season', p.plannedEnd ? fmtDate(p.plannedEnd, { weekday: undefined, year: 'numeric' }) : '') : '') +
    (hourly ? row('Hourly pay', p.hourlyRate ? '$' + Number(p.hourlyRate).toFixed(2) + '/hour' : '') + row('Overtime', otText(p)) : row('Weekly target', (me.thisWeek.targetHours || 40) + ' hours, no overtime')) +
    row('Lunch', p.lunchPaid ? 'Paid' : 'Not paid') + row('Breaks', p.breakPaid ? 'Paid' : 'Not paid') +
    (con ? row('Invoice tool', me.invoiceTool ? 'On' : 'Off') : '') + (me.canEditOwnTime ? row('Own time', 'You can edit your own punches') : '') + '</dl></div>' +
    (pres ? '<button class="btn block" id="pfedit">Edit my profile</button><p class="muted tiny" style="text-align:center">As a President Admin you can change your own profile.</p>'
      : '<div class="card" style="text-align:center"><div class="small muted" style="margin-bottom:10px">Something wrong or out of date?</div><button class="btn block" id="pfreq" style="background:var(--ink2)">Request a change</button><div class="tiny muted" style="margin-top:8px">It goes to every Admin. Whoever gets to it first makes the change or tells you why not.</div></div>') +
    '<div id="pfmine"></div></div>';
  bindRequestButtons();
  $('#pfback').onclick = function () { S.tab = S.backTo || 'clock'; renderApp(); window.scrollTo(0, 0); };
  $('#pfph').onclick = function () { photoEditor(p, function (v) { p.photoV = v; viewProfile(); }); };
  if ($('#pfedit')) $('#pfedit').onclick = function () { S.tab = 'manage'; S.mtab = 'staff'; S.detail = me.mainId; S.openEdit = true; renderApp(); };
  if ($('#pfreq')) $('#pfreq').onclick = requestProfile;
  if (!pres) call('listProfileRequests', { mine: true }).then(function (rows) {
    if (!rows.length || !$('#pfmine')) return;
    $('#pfmine').innerHTML = '<div class="card"><h3>My change requests</h3>' + rows.map(function (q) {
      return '<div class="shift" data-rq="' + esc(q.id) + '"><div class="row"><div class="grow"><div class="b">' + esc(q.topic) + '</div><div class="small">' + esc(q.note) + '</div><div class="muted tiny">Sent ' + esc(q.createdAt) + '</div></div><span class="badge ' + (q.status === 'Approved' ? 'bg-g' : q.status === 'Declined' ? 'bg-r' : 'bg-a') + '">' + (q.status === 'Open' ? 'Waiting on an Admin' : q.status === 'Approved' ? 'Changed' : q.status) + '</span></div>' +
        threadHtml(q) + (q.status === 'Declined' ? '<div class="row" style="margin-top:8px"><button class="btn sec sm" data-pdisp="' + q.id + '">Dispute</button></div>' : '') + '</div>';
    }).join('') + '</div>';
    bindRequestButtons(); focusOn($('#pfmine'));
  }).catch(function () {});
}
function requestProfile() {
  modal('Request a profile change', '<label class="f"><span>What needs to change?</span><select class="in" name="topic">' + ['Name or contact info', 'Department or position', 'Who I report to'].concat(S.me.profile.workerType === 'Hourly (W-2)' ? ['Pay rate'] : [], ['Work schedule (all year or seasonal)', 'Add or remove a job', 'Something else']).map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select></label>' +
    '<label class="f"><span>What should it say? (required)</span><textarea class="in" name="note" rows="4" placeholder="e.g. My new phone number is 864-555-0100"></textarea></label>',
    [{ label: 'Cancel', cls: 'sec' }, { label: 'Send request', onClick: function (btn) {
      var v = formVals($('#mdb')); if (!v.note.trim()) return toast('Please describe the change', true);
      busy(btn, true);
      call('requestProfileChange', v).then(function () { closeModal(); toast('Request sent to the Admins'); viewProfile(); }).catch(function (e) { busy(btn, false); fail(e); });
    } }]);
}

function disputeForm(id, prof) {
  var who = prof ? 'the Admins' : 'your manager';
  modal('Dispute this decision', '<p class="muted small" style="margin-top:0">Tell ' + who + ' why you disagree. Your request goes back to them to review again.</p>' +
    '<label class="f"><span>Your comment (required)</span><textarea class="in" name="note" rows="3"></textarea></label>',
    [{ label: 'Cancel', cls: 'sec' }, {
      label: prof ? 'Send to the Admins' : 'Send to manager', onClick: function (btn) {
        var v = formVals($('#mdb')); if (!v.note.trim()) return toast('Please add a comment', true);
        busy(btn, true);
        call(prof ? 'disputeProfileRequest' : 'disputeRequest', { id: id, note: v.note }).then(function () { closeModal(); toast('Sent back to ' + who); return call('me'); })
          .then(function (me) { S.me = me; renderApp(); }).catch(function (e) { busy(btn, false); fail(e); });
      }
    }]);
}

function fixCard() {
  return '<div class="card" style="text-align:center;margin-top:14px"><div class="small muted" style="margin-bottom:10px">Something wrong with your time?</div>' +
    '<button class="btn block" id="fixbtn" style="background:var(--ink2)">Request a fix</button>' +
    '<div class="tiny muted" style="margin-top:8px">Your manager will review it and fix your hours.</div></div>';
}

// ─────────── History (shared) ───────────
function rangeFor(key) {
  var t = todayYmd(), ws = weekStartYmd();
  switch (key) {
    case 'this': return [ws, addDays(ws, 6)];
    case 'last': return [addDays(ws, -7), addDays(ws, -1)];
    case '30': return [addDays(t, -30), t];
    case '90': return [addDays(t, -90), t];
    case 'year': return [t.slice(0, 4) + '-01-01', t];
    default: return ['2000-01-01', t];
  }
}
function rangePicker(id, def) {
  return '<div class="row" style="margin-bottom:12px"><select class="in" id="' + id + '" style="max-width:220px">' +
    [['this', 'This week'], ['last', 'Last week'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['year', 'This year'], ['all', 'All time'], ['custom', 'Custom…']].map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === def ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('') + '</select><span id="' + id + 'c" class="row hidden"><input class="in" type="date" id="' + id + 'f" style="width:auto"><input class="in" type="date" id="' + id + 't" style="width:auto"><button class="btn sm" id="' + id + 'go">Go</button></span></div>';
}
function bindRange(id, cb) {
  var sel = $('#' + id);
  sel.onchange = function () {
    if (sel.value === 'custom') { $('#' + id + 'c').classList.remove('hidden'); var r = rangeFor('30'); $('#' + id + 'f').value = r[0]; $('#' + id + 't').value = r[1]; }
    else { $('#' + id + 'c').classList.add('hidden'); var r2 = rangeFor(sel.value); cb(r2[0], r2[1]); }
  };
  $('#' + id + 'go').onclick = function () { cb($('#' + id + 'f').value, $('#' + id + 't').value); };
}

function shiftHtml(sh, editable) {
  var t = sh.inTs ? fmtTime(sh.inTs) : '?';
  var o = sh.outTs ? fmtTime(sh.outTs) : sh.open ? 'now' : '?';
  return '<div class="shift"><div class="hd" onclick="this.nextSibling.classList.toggle(\'hidden\')">' +
    '<div class="grow"><div class="b">' + fmtDate(sh.date) + ' <span class="muted" style="font-weight:500">· ' + t + ' – ' + o + '</span></div>' +
    (sh.showJob ? '<span class="badge bg-b">' + esc(sh.jobLabel) + '</span>' : '') + '<div class="muted tiny">' + esc(sh.inPlace || '') + (sh.breakMin ? ' · break ' + sh.breakMin + 'm' : '') + (sh.lunchMin ? ' · lunch ' + sh.lunchMin + 'm' : '') + '</div>' +
    '<div>' + flagBadges(sh.flags) + '</div></div><div class="hrs">' + hrs(sh.hours) + '<div class="muted tiny" style="font-weight:500">hrs</div></div></div>' +
    '<div class="det hidden">' + sh.punches.map(function (p) {
      return '<div class="prow"><div class="pt">' + TYPE[p.type] + '</div><div style="width:70px" class="b">' + fmtTime(p.ts) + '</div><div class="grow muted tiny">' + esc(p.onSite ? p.locationName : p.address) +
        (p.source !== 'self' ? ' · by ' + esc(p.byName) : '') + (p.note ? ' · “' + esc(p.note) + '”' : '') +
        (p.lat ? ' · <a href="https://maps.google.com/?q=' + p.lat + ',' + p.lng + '" target="_blank">map</a>' : '') + '</div>' +
        (editable ? '<button class="btn ghost sm" data-edit="' + p.id + '" data-ts="' + p.ts + '" data-type="' + p.type + '">Edit</button><button class="btn ghost sm" style="color:var(--red)" data-del="' + p.id + '">Remove</button>' : '') + '</div>';
    }).join('') + '</div></div>';
}

function historyBlock(res, editable) {
  if (!res.shifts.length) return '<div class="card empty">No shifts in this range.</div>';
  var byWeek = {};
  res.shifts.forEach(function (s) { (byWeek[s.weekStart] = byWeek[s.weekStart] || []).push(s); });
  var wk = {}; res.weeks.forEach(function (w) { wk[w.weekStart] = w; });
  return Object.keys(byWeek).sort().reverse().map(function (w) {
    var sum = wk[w];
    return '<div class="weekhd"><span>Week of ' + fmtDate(w, { weekday: undefined }) + '</span><span>' + (sum ? hrs(sum.total) + ' hrs' + (sum.overtime > 0 ? ' <span class="badge bg-r">OT ' + hrs(sum.overtime) + '</span>' : '') : '') + '</span></div>' +
      byWeek[w].map(function (s) { return shiftHtml(s, editable && s.canEdit !== false); }).join('');
  }).join('');
}

function viewHistory() {
  var v = $('#view');
  v.innerHTML = '<div class="narrow">' + rangePicker('hr', '30') + '<div id="hl"><div class="loading"><span class="spin"></span></div></div><div id="myreq"></div></div>';
  var mine = S.me.canEditOwnTime === true, last = null;
  var go = function (f, t) {
    last = [f, t];
    $('#hl').innerHTML = '<div class="loading"><span class="spin"></span></div>';
    call('myHistory', { from: f, to: t }).then(function (r) {
      var el = $('#hl'); if (!el) return;
      el.innerHTML = (mine ? '<div class="hint"><span>✏️</span><span>You can fix your own punches: tap ✎ on a punch, or add one. ' + (S.me.role === 'admin' ? '' : 'Your manager sees every change you make.') + ' <button class="btn sm" id="myadd" style="margin-left:6px">+ Add a punch</button></span></div>' : '') + historyBlock(r, mine);
      if (!mine) return;
      var again = function () { go(last[0], last[1]); };
      $('#myadd').onclick = function () { punchEditor(S.me.profile.id, null, again); };
      $$('[data-edit]', el).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); punchEditor(S.me.profile.id, { id: b.dataset.edit, ts: b.dataset.ts, type: b.dataset.type }, again); }; });
      $$('[data-del]', el).forEach(function (b) {
        b.onclick = function (e) {
          e.stopPropagation();
          askReason('Remove this punch?', '<p class="muted small" style="margin-top:0">It will be removed from your hours but kept in the change log.</p>', function (v) {
            call('deletePunch', { punchId: b.dataset.del, reason: v.reason }).then(function () { closeModal(); toast('Punch removed'); again(); }).catch(function (e) { fail(e); busy($('#mdft .btn:last-child'), false); });
          });
        };
      });
    }).catch(fail);
  };
  bindRange('hr', go);
  var r = rangeFor('30'); go(r[0], r[1]);
  call('myRequests').then(function (rows) {
    if (!rows.length) return;
    if (!$('#myreq')) return;
    $('#myreq').innerHTML = '<div class="card" style="margin-top:16px"><h3>My fix requests</h3>' + rows.map(function (q) {
      return '<div class="shift" data-rq="' + esc(q.id) + '"><div class="row"><div class="grow"><div class="b">' + esc(q.note) + '</div><div class="muted tiny">Sent ' + esc(q.createdAt) + '</div></div><span class="badge ' + (q.status === 'Approved' ? 'bg-g' : q.status === 'Declined' ? 'bg-r' : 'bg-a') + '">' + (q.status === 'Open' ? 'Waiting on manager' : q.status) + '</span></div>' +
        threadHtml(q) + (q.status === 'Declined' ? '<div class="row" style="margin-top:8px"><button class="btn sec sm" data-disp="' + q.id + '">Dispute</button></div>' : '') + '</div>';
    }).join('') + '</div>';
    bindRequestButtons(); focusOn($('#myreq'));
  }).catch(function () {});
}


// Admins, and managers allowed to edit their own time, fix their own punches, so they don't need "Request a fix".
function selfFix(me) { return me.role === 'admin' || me.canEditOwnTime === true; }

// ─────────── Always run the newest version (home-screen apps can hold on to old files) ───────────
function checkBuild() {
  fetch('./?build=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (html) {
    var m = html.match(/<meta name="build" content="([^"]+)"/);
    if (!m || m[1] === BUILD) return;
    var k = 'reloadedFor' + m[1];
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) {}
    location.reload();
  }).catch(function () {});
}
checkBuild();
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { checkBuild(); refreshNotes(); } });
setInterval(function () { if (document.visibilityState === 'visible') refreshNotes(); }, 300000);

// Keep the tab bar right under the header, whatever the header's height on this screen.
function fitNav() { var t = $('.top'); if (t) document.documentElement.style.setProperty('--toph', t.offsetHeight + 'px'); }
window.addEventListener('resize', fitNav);
