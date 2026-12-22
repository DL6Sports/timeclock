// ─────────── Invoices (Contractor 1099) ───────────
// Tab with three parts: Invoice (build + download PDF), My details (saved once, editable), PDF files (every saved invoice).
var INV = { sub: 'invoice', setup: null, from: null, to: null, number: null, recap: '', draft: null };
var INV_NAVY = [44, 60, 140], INV_GREY = [110, 116, 135], INV_INK = [17, 24, 39];

function money(n) { return '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function ymdAdd(ymd, n) { var p = ymd.split('-'); var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function nl2br(t) { return esc(t || '').replace(/\n/g, '<br>'); }

var LOADED = {};
function loadScript(src) {
  if (LOADED[src]) return LOADED[src];
  return (LOADED[src] = new Promise(function (res, rej) {
    var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { delete LOADED[src]; rej(new Error('Could not load the PDF tool. Check your connection and try again.')); };
    document.head.appendChild(s);
  }));
}

function viewInvoices() {
  var subs = [['invoice', 'Invoice'], ['details', 'My details'], ['files', 'PDF files']];
  $('#view').innerHTML = '<div class="invwrap"><div class="subtabs">' + subs.map(function (t) { return '<button data-s="' + t[0] + '" class="' + (INV.sub === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><div id="iv"><div class="loading"><span class="spin"></span></div></div></div>';
  $$('.subtabs button').forEach(function (b) { b.onclick = function () { INV.sub = b.dataset.s; INV.trashView = false; viewInvoices(); }; });
  (INV.setup ? Promise.resolve(INV.setup) : call('invoiceSetup').then(function (s) { INV.setup = s; return s; })).then(function (s) {
    if (!$('#iv')) return;
    ({ invoice: invInvoice, details: invDetails, files: invFiles }[INV.sub])(s);
  }).catch(fail);
}

// ── Invoice ──
function invInvoice(s) {
  if (!INV.from) { INV.from = s.weekStart; INV.to = ymdAdd(s.weekStart, 6); }
  if (!INV.number) INV.number = s.nextInvoice;
  $('#iv').innerHTML =
    (INV.editing ? '<div class="hint" style="background:#fff1d6;color:#8a4b00"><span>✏️</span><span><b>Editing ' + esc(INV.editing) + '.</b> Change the dates or the weekly recap, then press <b>Save Updated PDF</b> to replace the saved copy. Your name, address, rates and payment info come from <b>My details</b>, so you can change those too. Hours come from your punches; fix those in History if needed.<span class="row" style="margin-top:8px;gap:8px"><button class="btn sm" id="ichg">Change My details</button><button class="btn sec sm" id="inew">Start a new invoice instead</button></span></span></div>' : '') +
    (s.saved ? '' : '<div class="hint"><span>📝</span><span><b>First time here?</b> Fill in <b>My details</b> once (your address, rate and how you get paid). They’ll be saved for every invoice after that. <button class="btn sm" id="godet" style="margin-left:6px">Go to My details</button></span></div>') +
    '<div class="grid3 invdates"><label class="f"><span>From</span><input class="in" type="date" id="ifrom" value="' + INV.from + '"></label>' +
    '<label class="f"><span>To</span><input class="in" type="date" id="ito" value="' + INV.to + '"></label>' +
    '<label class="f inum"><span>Invoice number</span><input class="in" id="inum" value="' + esc(INV.number) + '"></label></div>' +
    '<div class="row" style="margin:-4px 0 14px"><button class="btn sec" id="ithis">This week</button><button class="btn sec" id="ilast">Last week</button><span class="grow"></span><button class="btn" id="ipdf"' + (s.saved ? '' : ' disabled') + '>' + (INV.editing ? 'Save Updated PDF' : 'Save PDF') + '</button></div>' +
    '<label class="f"><span>Weekly recap (prints on the invoice)</span><textarea class="in" id="irecap" rows="4" placeholder="Completed this week:\n- …\nOngoing / next week:\n- …">' + esc(INV.recap) + '</textarea></label>' +
    '<div class="muted small" id="iopen" style="margin:-4px 0 10px"></div>' +
    '<div id="iprev" class="invprev"><div class="loading"><span class="spin"></span></div></div>' +
    '<p class="muted tiny" style="margin-top:10px">Save PDF downloads the invoice and keeps a copy under <b>PDF files</b>. Using the same invoice number again replaces that copy.</p>';
  if ($('#inew')) $('#inew').onclick = function () { INV.editing = null; INV.number = s.nextInvoice; INV.recap = ''; INV.from = s.weekStart; INV.to = ymdAdd(s.weekStart, 6); invInvoice(s); };
  if ($('#godet')) $('#godet').onclick = function () { INV.sub = 'details'; viewInvoices(); };
  if ($('#ichg')) $('#ichg').onclick = function () { INV.sub = 'details'; viewInvoices(); window.scrollTo(0, 0); };
  var refresh = function () {
    INV.from = $('#ifrom').value; INV.to = $('#ito').value; INV.number = $('#inum').value.trim().toUpperCase();
    $('#iprev').innerHTML = '<div class="loading"><span class="spin"></span></div>';
    call('invoiceDraft', { from: INV.from, to: INV.to, number: INV.number, recap: INV.recap }).then(function (inv) {
      INV.draft = inv;
      if (!$('#iprev')) return;
      $('#iprev').innerHTML = invoiceHtml(inv);
      $('#iopen').textContent = inv.open ? 'You’re still clocked in during this period; that shift counts up to right now.' : '';
    }).catch(function (e) { if ($('#iprev')) $('#iprev').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  };
  var t; var later = function () { clearTimeout(t); t = setTimeout(refresh, 450); };
  $('#ifrom').onchange = refresh; $('#ito').onchange = refresh; $('#inum').oninput = later;
  $('#irecap').oninput = function () { INV.recap = this.value; if (INV.draft) { INV.draft.recap = INV.recap; $('#iprev').innerHTML = invoiceHtml(INV.draft); } };
  var week = function (off) { var w = ymdAdd(s.weekStart, off); $('#ifrom').value = w; $('#ito').value = ymdAdd(w, 6); refresh(); };
  $('#ithis').onclick = function () { week(0); };
  $('#ilast').onclick = function () { week(-7); };
  $('#ipdf').onclick = function () {
    var b = this; busy(b, true);
    INV.number = $('#inum').value.trim().toUpperCase();
    var res;
    Promise.all([loadScript('vendor/jspdf.umd.min.js?v=' + BUILD), call('saveInvoice', { from: $('#ifrom').value, to: $('#ito').value, number: INV.number, recap: INV.recap })]).then(function (r) {
      res = r[1];
      // Get the next number BEFORE the PDF opens: on iPad the app pauses while the PDF shows, which used to cut this request off.
      return call('invoiceSetup').catch(function () { return null; });
    }).then(function (s2) {
      INV.number = null; INV.draft = null; INV.editing = null; INV.recap = '';
      INV.setup = s2;
      if (s2 && $('#iv') && INV.sub === 'invoice') { INV.number = s2.nextInvoice; invInvoice(s2); }
      toast(res.replaced ? 'Saved · updated ' + res.invoice.number + ' in PDF files' : 'Saved · ' + res.invoice.number + ' is in PDF files');
      invoicePdf(res.invoice).save(res.invoice.number + '.pdf');
    }).catch(function (e) { busy(b, false); fail(e); });
  };
  refresh();
}

function invoiceHtml(inv) {
  var weekly = inv.payType === 'weekly';
  var rows = inv.days.map(function (d) {
    return '<tr><td>' + esc(d.label) + '</td><td>' + esc(d.dow) + '</td><td>' + (d.ranges ? esc(d.ranges) : '<span class="muted">—</span>') + '</td><td class="right mono' + (d.hours ? '' : ' muted') + '">' + hrs(d.hours) + '</td>' +
      (weekly ? '' : '<td class="right mono">' + money(d.amount) + '</td>') + '</tr>';
  }).join('');
  return '<div class="inv">' +
    '<div class="invhead"><div><div class="invttl">INVOICE</div><div class="b">' + esc(inv.myName) + '</div><div>' + nl2br(inv.myAddress) + '</div></div>' +
    '<div class="right"><div class="lbl">Invoice no.</div><div class="mono">' + esc(inv.number) + '</div><div class="lbl">Date issued</div><div>' + esc(inv.issuedLabel) + '</div>' +
    (inv.terms ? '<div class="lbl">Terms</div><div>' + esc(inv.terms) + '</div>' : '') + '</div></div>' +
    '<div class="grid2" style="margin:22px 0"><div><div class="lbl">Bill to</div><div class="b">' + esc(inv.billTo) + '</div><div>' + nl2br(inv.billAddress) + '</div></div>' +
    '<div><div class="lbl">Service period</div><div>' + esc(inv.periodLabel) + '</div><div>' + esc(inv.service) + '</div></div></div>' +
    '<div class="tscroll"><table class="t invt"><thead><tr><th>Date</th><th>Day</th><th>Time worked</th><th class="right">Hours</th>' + (weekly ? '' : '<th class="right">Amount</th>') + '</tr></thead><tbody>' + rows + '</tbody>' +
    '<tfoot><tr><td colspan="3"><b>Total hours</b></td><td class="right mono"><b>' + hrs(inv.totalHours) + '</b></td>' + (weekly ? '' : '<td></td>') + '</tr>' +
    (weekly ? '<tr><td colspan="3">Weekly rate × ' + inv.weeks + ' week' + (inv.weeks > 1 ? 's' : '') + '</td><td class="right mono">' + money(inv.weeklyRate) + '</td></tr>'
      : '<tr><td colspan="4">Hourly rate</td><td class="right mono">' + money(inv.rate) + '</td></tr>') +
    '<tr class="due"><td colspan="' + (weekly ? 3 : 4) + '">Total due</td><td class="right mono">' + money(inv.total) + '</td></tr></tfoot></table></div>' +
    (inv.recap ? '<div class="lbl" style="margin-top:22px">Weekly recap</div><div class="small">' + nl2br(inv.recap) + '</div>' : '') +
    (inv.payment ? '<div class="lbl" style="margin-top:22px">Payment</div><div class="small">' + nl2br(inv.payment) + '</div>' : '') +
    '</div>';
}

/** Draws the invoice as a real PDF (crisp text, US Letter). Needs vendor/jspdf loaded. */
function invoicePdf(inv) {
  var doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' });
  var W = 612, L = 50, R = W - 50, y = 70, weekly = inv.payType === 'weekly';
  var col = function (c) { doc.setTextColor(c[0], c[1], c[2]); };
  var lbl = function (t, x, yy, align) { doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); col(INV_GREY); doc.text(t.toUpperCase(), x, yy, align ? { align: align } : undefined); };
  var txt = function (t, x, yy, o) { o = o || {}; doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setFontSize(o.size || 10); col(o.color || INV_INK); doc.text(t, x, yy, o.align ? { align: o.align } : undefined); };
  var lines = function (t, width) { return doc.splitTextToSize(String(t || ''), width); };
  var page = function (need) { if (y + need > 742) { doc.addPage(); y = 60; } };

  doc.setFont('helvetica', 'bold'); doc.setFontSize(26); col(INV_NAVY); doc.text('INVOICE', L, y);
  doc.setFillColor(236, 30, 37); doc.rect(L, y + 8, 46, 3, 'F');
  var ly = y + 34;
  txt(inv.myName || '', L, ly, { bold: true, size: 11 }); ly += 15;
  doc.setFontSize(10); lines(inv.myAddress, 300).forEach(function (l) { txt(l, L, ly); ly += 14; });
  var ry = y - 12;
  lbl('Invoice no.', R, ry, 'right'); txt(inv.number, R, ry + 14, { align: 'right', size: 11, bold: true }); ry += 38;
  lbl('Date issued', R, ry, 'right'); txt(inv.issuedLabel, R, ry + 14, { align: 'right' }); ry += 38;
  if (inv.terms) { lbl('Terms', R, ry, 'right'); txt(inv.terms, R, ry + 14, { align: 'right' }); ry += 38; }
  y = Math.max(ly, ry) + 14;

  var by = y, sy = y;
  lbl('Bill to', L, by); by += 15; txt(inv.billTo || '', L, by, { bold: true, size: 11 }); by += 15;
  lines(inv.billAddress, 250).forEach(function (l) { txt(l, L, by); by += 14; });
  lbl('Service period', 330, sy); sy += 15; txt(inv.periodLabel, 330, sy); sy += 14; txt(inv.service, 330, sy, { color: INV_GREY });
  y = Math.max(by, sy) + 22;

  var cH = weekly ? R : 470, cTime = 190, tw = (weekly ? R - 60 : 425) - cTime;
  var head = function () {
    lbl('Date', L, y); lbl('Day', 140, y); lbl('Time worked', cTime, y); lbl('Hours', cH, y, 'right'); if (!weekly) lbl('Amount', R, y, 'right');
    y += 7; doc.setDrawColor(INV_INK[0], INV_INK[1], INV_INK[2]); doc.setLineWidth(1.2); doc.line(L, y, R, y); y += 16;
  };
  head();
  inv.days.forEach(function (d) {
    var tl = d.ranges ? lines(d.ranges, tw) : ['—'];
    var h = Math.max(1, tl.length) * 13 + 9;
    if (y + h > 742) { doc.addPage(); y = 60; head(); }
    txt(d.label, L, y); txt(d.dow, 140, y);
    tl.forEach(function (l, i) { txt(l, cTime, y + i * 13, { color: d.ranges ? INV_INK : INV_GREY }); });
    txt(hrs(d.hours), cH, y, { align: 'right', color: d.hours ? INV_INK : INV_GREY });
    if (!weekly) txt(money(d.amount), R, y, { align: 'right' });
    y += h - 13; doc.setDrawColor(225, 228, 236); doc.setLineWidth(0.6); doc.line(L, y, R, y); y += 13 + 4;
  });
  page(80);
  txt('Total hours', L, y, { bold: true }); txt(hrs(inv.totalHours), cH, y, { align: 'right', bold: true }); y += 20;
  if (weekly) { txt('Weekly rate × ' + inv.weeks + ' week' + (inv.weeks > 1 ? 's' : ''), L, y); txt(money(inv.weeklyRate), R, y, { align: 'right' }); }
  else { txt('Hourly rate', L, y); txt(money(inv.rate), R, y, { align: 'right' }); }
  y += 10; doc.setDrawColor(INV_INK[0], INV_INK[1], INV_INK[2]); doc.setLineWidth(1.2); doc.line(L, y, R, y); y += 20;
  txt('Total due', L, y, { bold: true, size: 13 }); txt(money(inv.total), R, y, { bold: true, size: 13, align: 'right', color: INV_NAVY }); y += 32;

  var block = function (title, body) {
    if (!body) return;
    var ls = lines(body, R - L);
    page(30 + ls.length * 13);
    lbl(title, L, y); y += 15;
    ls.forEach(function (l) { page(14); txt(l, L, y, { size: 9.5 }); y += 13; });
    y += 14;
  };
  block('Weekly recap', inv.recap);
  block('Payment', inv.payment);
  var n = doc.getNumberOfPages();
  for (var i = 1; i <= n; i++) { doc.setPage(i); txt(inv.number + (n > 1 ? ' · page ' + i + ' of ' + n : ''), W / 2, 770, { size: 8, color: INV_GREY, align: 'center' }); }
  return doc;
}

/** Downloads saved invoices: one → its PDF; several → one .zip of PDFs. */
function downloadInvoices(ids, zipName, btn) {
  if (!ids.length) return toast('Pick at least one invoice', true);
  busy(btn, true);
  var libs = [loadScript('vendor/jspdf.umd.min.js?v=' + BUILD)];
  if (ids.length > 1) libs.push(loadScript('vendor/jszip.min.js?v=' + BUILD));
  return Promise.all(libs).then(function () { return call('getInvoices', { ids: ids }); }).then(function (rows) {
    if (rows.length === 1) { invoicePdf(rows[0].invoice).save(rows[0].number + '.pdf'); return; }
    var zip = new window.JSZip();
    rows.forEach(function (r) { zip.file(r.number + '.pdf', invoicePdf(r.invoice).output('arraybuffer')); });
    return zip.generateAsync({ type: 'blob' }).then(function (blob) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = zipName + '.zip';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    });
  }).then(function () { busy(btn, false); }).catch(function (e) { busy(btn, false); fail(e); });
}

/** A table of saved invoices with checkboxes and download buttons. */
function invoiceTable(list, holder, zipName, opt) {
  opt = opt || {};
  if (!list.length) { holder.innerHTML = '<div class="empty">No invoices saved yet.</div>'; return; }
  holder.innerHTML = '<div class="row" style="margin-bottom:10px;gap:8px"><label class="chk" style="margin:0"><input type="checkbox" class="iall"><span>Select all</span></label><span class="grow"></span>' +
    '<button class="btn sm idl">Download selected</button>' + (opt.onDelete ? '<button class="btn sec sm idel" style="color:var(--red)">Delete selected</button>' : '') + '</div>' +
    '<div class="tscroll"><table class="t"><thead><tr><th></th><th>Invoice</th><th>Service period</th><th>Saved</th><th class="right">Hours</th><th class="right">Amount</th><th></th></tr></thead><tbody>' +
    list.map(function (r) {
      return '<tr><td><input type="checkbox" class="isel" value="' + r.id + '"></td><td class="mono b">' + esc(r.number) + (r.deletedAt ? '<div><span class="badge bg-a" style="font-family:inherit">In their trash · ' + r.daysLeft + ' days left</span></div>' : '') + '</td><td>' + fmtDate(r.from, { weekday: undefined }) + ' – ' + fmtDate(r.to, { weekday: undefined }) + '</td><td class="muted small">' + esc(r.createdAt) + '</td>' +
        '<td class="right mono">' + hrs(r.hours) + '</td><td class="right mono">' + money(r.total) + '</td><td class="right" style="white-space:nowrap">' +
        (opt.onEdit ? '<button class="btn ghost sm" data-ed="' + r.id + '">Edit</button> ' : '') + '<button class="btn sec sm" data-one="' + r.id + '">PDF</button>' +
        (opt.onDelete ? ' <button class="btn ghost sm" style="color:var(--red)" data-del1="' + r.id + '">Delete</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>' +
    '<p class="muted tiny" style="margin-bottom:0">' + list.length + ' invoice' + (list.length > 1 ? 's' : '') + ' · ' + money(list.reduce(function (a, r) { return a + r.total; }, 0)) + ' total. Several at once download as one .zip file.</p>';
  var sel = function () { return $$('.isel', holder).filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); };
  var upd = function () {
    var n = sel().length;
    $('.idl', holder).textContent = n ? 'Download selected (' + n + ')' : 'Download selected';
    if ($('.idel', holder)) $('.idel', holder).textContent = n ? 'Delete selected (' + n + ')' : 'Delete selected';
  };
  $('.iall', holder).onchange = function () { var on = this.checked; $$('.isel', holder).forEach(function (c) { c.checked = on; }); upd(); };
  $$('.isel', holder).forEach(function (c) { c.onchange = upd; });
  $('.idl', holder).onclick = function () { downloadInvoices(sel(), zipName, this); };
  $$('[data-one]', holder).forEach(function (b) { b.onclick = function () { downloadInvoices([b.dataset.one], zipName, b); }; });
  if (opt.onEdit) $$('[data-ed]', holder).forEach(function (b) { b.onclick = function () { opt.onEdit(b.dataset.ed, b); }; });
  if (opt.onDelete) {
    $('.idel', holder).onclick = function () { var ids = sel(); if (!ids.length) return toast('Pick at least one invoice', true); opt.onDelete(ids, this); };
    $$('[data-del1]', holder).forEach(function (b) { b.onclick = function () { opt.onDelete([b.dataset.del1], b); }; });
  }
}

// ── PDF files ──
function invFiles() {
  if (INV.trashView) return invTrash();
  $('#iv').innerHTML = '<div class="card"><h3>My PDF invoices</h3><p class="muted small" style="margin-top:0">Every invoice you save is kept here, so you can download it again any time. Need to change one? Tap <b>Edit</b>, make your changes and press Save Updated PDF. It keeps the same number and replaces the saved copy.</p><div id="ifl"><div class="loading"><span class="spin"></span></div></div></div>' +
    '<div class="card trashcard" style="text-align:center"><div class="small muted" style="margin-bottom:10px">Looking for an invoice you deleted?</div>' +
    '<button class="btn block" id="itrbtn" style="background:var(--ink2)">🗑 View Trash</button>' +
    '<div class="tiny muted" style="margin-top:8px">Deleted invoices are kept for 30 days in case you need them back.</div></div>';
  var zip = 'DL6-invoices-' + S.me.profile.name.replace(/\s+/g, '-');
  var edit = function (id, b) {
    busy(b, true);
    call('getInvoices', { ids: [id] }).then(function (rows) {
      var inv = rows[0].invoice;
      INV.editing = inv.number; INV.number = inv.number; INV.from = inv.from; INV.to = inv.to; INV.recap = inv.recap || ''; INV.draft = null;
      INV.sub = 'invoice'; viewInvoices(); window.scrollTo(0, 0);
    }).catch(function (e) { busy(b, false); fail(e); });
  };
  var del = function (ids, b) {
    if (!confirm('Move ' + (ids.length === 1 ? 'this invoice' : ids.length + ' invoices') + ' to Trash? You can restore ' + (ids.length === 1 ? 'it' : 'them') + ' for 30 days.')) return;
    busy(b, true);
    call('deleteInvoices', { ids: ids }).then(function (r) { toast(r.moved + ' invoice' + (r.moved === 1 ? '' : 's') + ' moved to Trash'); INV.setup = null; INV.editing = null; INV.number = null; invFiles(); }).catch(function (e) { busy(b, false); fail(e); });
  };
  call('myInvoices').then(function (list) { if ($('#ifl')) invoiceTable(list, $('#ifl'), zip, { onEdit: edit, onDelete: del }); }).catch(fail);
  $('#itrbtn').onclick = function () { INV.trashView = true; invFiles(); window.scrollTo(0, 0); };
  call('myTrash').then(function (list) { var b = $('#itrbtn'); if (b) b.textContent = '🗑 View Trash' + (list.length ? ' (' + list.length + ')' : ' · empty'); }).catch(function () {});
}

// Trash opens as its own page inside PDF files, with a back arrow.
function invTrash() {
  $('#iv').innerHTML = '<button class="btn ghost sm" id="itrback" style="padding-left:0;margin-bottom:8px">← Back to PDF files</button>' +
    '<div class="card"><h3>🗑 Trash</h3><p class="muted small" style="margin-top:0">Deleted invoices wait here for 30 days in case you need them back. After that they’re removed for good. Restore puts an invoice back in your PDF files.</p><div id="itr"><div class="loading"><span class="spin"></span></div></div></div>';
  $('#itrback').onclick = function () { INV.trashView = false; invFiles(); window.scrollTo(0, 0); };
  call('myTrash').then(function (list) { if ($('#itr')) trashTable(list, $('#itr')); }).catch(fail);
}

function trashTable(list, holder) {
  if (!list.length) { holder.innerHTML = '<div class="empty" style="padding:12px">Trash is empty.</div>'; return; }
  holder.innerHTML = '<div class="row" style="margin-bottom:10px"><label class="chk" style="margin:0"><input type="checkbox" class="tall"><span>Select all</span></label><span class="grow"></span><button class="btn sm trs">Restore selected</button></div>' +
    '<div class="tscroll"><table class="t"><thead><tr><th></th><th>Invoice</th><th>Service period</th><th>Deleted</th><th class="right">Amount</th><th></th></tr></thead><tbody>' +
    list.map(function (r) {
      return '<tr><td><input type="checkbox" class="tsel" value="' + r.id + '"></td><td class="mono b">' + esc(r.number) + '</td><td>' + fmtDate(r.from, { weekday: undefined }) + ' – ' + fmtDate(r.to, { weekday: undefined }) + '</td>' +
        '<td class="small">' + esc(r.deletedAt) + '<div><span class="badge ' + (r.daysLeft <= 5 ? 'bg-r' : 'bg-a') + '">' + (r.daysLeft ? r.daysLeft + ' day' + (r.daysLeft === 1 ? '' : 's') + ' left' : 'Removed tonight') + '</span></div></td>' +
        '<td class="right mono">' + money(r.total) + '</td><td class="right"><button class="btn sec sm" data-rs="' + r.id + '">Restore</button></td></tr>';
    }).join('') + '</tbody></table></div>';
  var sel = function () { return $$('.tsel', holder).filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); };
  var go = function (ids, b) {
    if (!ids.length) return toast('Pick at least one invoice', true);
    busy(b, true);
    call('restoreInvoices', { ids: ids }).then(function (r) { toast(r.restored + ' invoice' + (r.restored === 1 ? '' : 's') + ' restored'); invFiles(); }).catch(function (e) { busy(b, false); fail(e); });
  };
  $('.tall', holder).onchange = function () { var on = this.checked; $$('.tsel', holder).forEach(function (c) { c.checked = on; }); $('.trs', holder).textContent = on ? 'Restore selected (' + sel().length + ')' : 'Restore selected'; };
  $$('.tsel', holder).forEach(function (c) { c.onchange = function () { var n = sel().length; $('.trs', holder).textContent = n ? 'Restore selected (' + n + ')' : 'Restore selected'; }; });
  $('.trs', holder).onclick = function () { go(sel(), this); };
  $$('[data-rs]', holder).forEach(function (b) { b.onclick = function () { go([b.dataset.rs], b); }; });
}

// ── My details ──
function invDetails(s) {
  var d = s.details;
  var f = function (k, label, ph) { return '<label class="f"><span>' + label + '</span><input class="in" name="' + k + '" value="' + esc(d[k] || '') + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>'; };
  var ta = function (k, label, rows, ph) { return '<label class="f"><span>' + label + '</span><textarea class="in" name="' + k + '" rows="' + rows + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>' + esc(d[k] || '') + '</textarea></label>'; };
  $('#iv').innerHTML = (INV.editing ? '<div class="hint" style="background:#fff1d6;color:#8a4b00"><span>✏️</span><span>You’re editing <b>' + esc(INV.editing) + '</b>. Change anything below and press <b>Save my details</b>, then go back and press <b>Save Updated PDF</b>. <button class="btn sm" id="iback" style="margin-left:6px">Back to the invoice</button></span></div>' : '') +
    '<div class="card"><p class="muted small" style="margin-top:0">These details print on every invoice. Fill them in once; they’re saved for next time and you can change them whenever you need. Saved invoices can be opened by you and the President Admin.</p>' +
    '<div class="grid2">' + f('myName', 'Your name or business') + f('billTo', 'Bill to (company)') +
    ta('myAddress', 'Your address, email, phone', 3, 'Street\nCity, State ZIP\nemail · phone') + ta('billAddress', 'Company address / contact', 3, 'Attn: name, title\nStreet\nCity, State ZIP') + '</div>' +
    '<div class="grid3"><label class="f"><span>How you’re paid</span><select class="in" name="payType" id="ipt"><option value="hourly"' + (d.payType !== 'weekly' ? ' selected' : '') + '>By the hour</option><option value="weekly"' + (d.payType === 'weekly' ? ' selected' : '') + '>Weekly rate</option></select></label>' +
    f('weeklyRate', 'Weekly rate (USD)', 'e.g. 290.00') + f('hourlyRate', 'Hourly rate (USD)', 'e.g. 7.25') +
    '<label class="f"><span>Next invoice number</span><input class="in" type="number" min="1" name="nextNumber" value="' + s.nextNumber + '"></label>' +
    '<label class="f"><span>Invoice number prefix</span><input class="in" name="prefix" value="' + esc(s.prefix) + '" placeholder="' + esc(s.defaultPrefix) + '"><span class="muted tiny" style="font-weight:400;display:block;margin-top:4px">Numbers look like ' + esc(s.prefix) + '0001. Change it if you like; clear it to go back to ' + esc(s.defaultPrefix) + '.</span></label>' +
    f('terms', 'Payment terms', 'Due upon receipt') + '</div>' +
    ta('payment', 'Payment instructions / notes on invoice', 4, 'How you’d like to be paid (e.g. direct deposit, Zelle, check)') +
    '<p class="muted tiny" style="margin-top:-4px">The example rates are the U.S. federal minimum wage ($7.25/hour, or $290 for a 40-hour week). Enter your own agreed rate.</p>' +
    '<button class="btn" id="isave">Save my details</button></div>';
  if ($('#iback')) $('#iback').onclick = function () { INV.sub = 'invoice'; viewInvoices(); window.scrollTo(0, 0); };
  $('#isave').onclick = function () {
    var v = formVals($('#iv')), b = this; busy(b, true);
    var nextNumber = v.nextNumber; delete v.nextNumber;
    call('saveInvoiceDetails', { details: v, nextNumber: nextNumber }).then(function (r) {
      INV.setup = r; INV.draft = null; busy(b, false);
      if (INV.editing) { toast('Details saved · go back to the invoice and press Save Updated PDF'); }
      else { INV.number = r.nextInvoice; toast('Details saved'); }
    }).catch(function (e) { busy(b, false); fail(e); });
  };
}

// ── President Admin: stored invoices (Data tab) ──
function presInvoices(holder) {
  holder.innerHTML = '<div class="loading"><span class="spin"></span></div>';
  call('invoiceOwners').then(function (owners) {
    if (!owners.length) { holder.innerHTML = '<div class="empty">No contractor (1099) profiles yet.</div>'; return; }
    var badge = function (o) { return o.status === 'Active' ? '<span class="badge bg-g">Working with DL6</span>' : '<span class="badge bg-r">No longer with DL6' + (o.endDate ? ' · ended ' + esc(fmtDate(o.endDate, { weekday: undefined })) : '') + '</span>'; };
    holder.innerHTML = '<label class="f"><span>Contractor</span><select class="in" id="invwho"><option value="">— Choose a contractor —</option>' +
      owners.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name) + ' · ' + o.count + ' invoice' + (o.count === 1 ? '' : 's') + (o.status === 'Active' ? '' : ' · inactive') + '</option>'; }).join('') + '</select></label><div id="invone"></div>';
    var show = function (id) {
      var box = $('#invone', holder); if (!id) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="loading"><span class="spin"></span></div>';
      call('staffInvoices', { staffId: id }).then(function (r) {
        var o = owners.filter(function (x) { return x.id === id; })[0];
        box.innerHTML = '<div class="row" style="margin:6px 0 12px"><b class="grow">' + esc(r.staff.name) + '</b>' + badge(o) + '</div><div id="invtbl"></div>' +
          (r.staff.status === 'Active'
            ? '<p class="muted tiny">Stored invoices can be deleted once this person is deactivated (no longer working with DL6).</p>'
            : (r.invoices.length ? '<div class="card" style="border-color:#fca5a5;background:#fef2f2;margin-top:14px"><b>Free up storage</b><p class="small" style="margin:6px 0 10px">' + esc(r.staff.name) + ' no longer works with DL6. You can delete all ' + r.invoices.length + ' stored invoice' + (r.invoices.length > 1 ? 's' : '') + '. Download any you want to keep first; this can’t be undone.</p><button class="btn sm" style="background:var(--red)" id="invdel">Delete all ' + r.invoices.length + ' stored invoices</button></div>' : ''));
        invoiceTable(r.invoices, $('#invtbl', box), 'DL6-invoices-' + r.staff.name.replace(/\s+/g, '-'));
        if ($('#invdel', box)) $('#invdel', box).onclick = function () {
          if (!confirm('Delete all ' + r.invoices.length + ' stored invoices for ' + r.staff.name + '? This can’t be undone.')) return;
          var b = this; busy(b, true);
          call('deleteStaffInvoices', { staffId: id }).then(function (x) { toast(x.removed + ' invoice' + (x.removed === 1 ? '' : 's') + ' deleted'); S.invFor = id; presInvoices(holder); }).catch(function (e) { busy(b, false); fail(e); });
        };
      }).catch(fail);
    };
    $('#invwho', holder).onchange = function () { show(this.value); };
    if (S.invFor) { $('#invwho', holder).value = S.invFor; show(S.invFor); S.invFor = null; }
  }).catch(fail);
}
