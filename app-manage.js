// ─────────── Manage ───────────
function viewManage() {
  var items = [['live', 'Live & Team'], ['staff', 'Staff'], ['requests', 'Fix Requests'], ['export', 'Export / Payroll']];
  if (isAdm()) items = items.concat([['locations', 'Locations'], ['positions', 'Departments & Positions'], ['links', 'Links'], ['help', 'Help']]);
  if (isAdmin()) items = items.concat([['audit', 'Audit Log'], ['data', 'Data'], ['settings', 'Settings']]);
  var PO = { audit: 1, data: 1, settings: 1 };
  $('#view').innerHTML = '<div class="mg"><div class="side">' + items.map(function (i) { return (i[0] === 'audit' ? '<div class="sidelbl">President only section</div>' : '') + '<button data-m="' + i[0] + '" class="' + (PO[i[0]] ? 'po ' : '') + (S.mtab === i[0] ? 'on' : '') + '">' + i[1] + (i[0] === 'requests' ? '<span class="cnt hidden" id="rqc"></span>' : '') + '</button>'; }).join('') +
    '</div><div id="mv"></div></div>';
  $$('.side button').forEach(function (b) { b.onclick = function () { S.mtab = b.dataset.m; S.detail = null; viewManage(); }; });
  call('listRequests', {}).then(function (r) { var c = $('#rqc'); if (c && r.length) { c.textContent = r.length; c.classList.remove('hidden'); } }).catch(function () {});
  if (S.detail) return mStaffDetail(S.detail);
  ({ live: mLive, staff: mStaff, requests: mRequests, export: mExport, locations: mLocations, positions: mPositions, links: mLinks, help: mHelp, settings: mSettings, audit: mAudit, data: mData }[S.mtab] || mLive)();
}
var PROFILE_HINT = '<div class="hint"><span>👆</span><span><b>Tap a name to open their profile.</b> From there you can clock them in or out, add or fix punches, edit their profile, reset their login or deactivate them.</span></div>';
var POS = null;
function wtHelp(wt) {
  return { 'Hourly (W-2)': 'Paid by the hour. Overtime after the weekly threshold is flagged.', 'Salary': 'Still clocks in. Weekly target of 40 h, no overtime.', 'Contractor (1099)': 'Paid their hourly or set rate. Weekly target of 40 h, no overtime.' }[wt] || '';
}
function mv(html) { var m = $('#mv'); if (!m) throw new Error('STALE'); m.innerHTML = html; }
function openDetail(id) { S.detail = id; viewManage(); window.scrollTo(0, 0); }

function mLive() {
  mv('<div class="loading"><span class="spin"></span></div>');
  var load = function () {
    call('team').then(function (t) {
      if (S.mtab !== 'live' || S.detail || !$('#mv')) return;
      var on = t.people.filter(function (p) { return p.state !== 'off'; });
      var ot = t.people.filter(function (p) { return p.overtime > 0; });
      var near = t.people.filter(function (p) { return p.nearOvertime; });
      var flagged = t.people.filter(function (p) { return p.longOpen || p.weekFlags['Missing clock-out'] || p.weekFlags['Off-site']; });
      mv('<div class="kpis" style="margin-bottom:14px">' +
        '<div class="kpi"><div class="v">' + on.length + '</div><div class="l">On the clock now</div></div>' +
        '<div class="kpi"><div class="v">' + hrs(t.people.reduce(function (a, p) { return a + p.thisWeek; }, 0)) + '</div><div class="l">Team hours this week</div></div>' +
        '<div class="kpi"><div class="v" style="color:' + (ot.length ? 'var(--red)' : 'inherit') + '">' + ot.length + '</div><div class="l">In overtime</div></div>' +
        '<div class="kpi"><div class="v" style="color:' + (near.length ? 'var(--amber)' : 'inherit') + '">' + near.length + '</div><div class="l">Within 4h of ' + t.otThreshold + 'h</div></div>' +
        '<div class="kpi"><div class="v">' + flagged.length + '</div><div class="l">Need a look</div></div></div>' +
        '<div class="card"><div class="row" style="margin-bottom:10px"><h3 class="grow" style="margin:0">On the clock right now</h3><button class="btn sec sm" id="rf">Refresh</button></div>' +
        (on.length ? '<div class="livegrid">' + on.map(function (p) {
          return '<div class="livecard" data-id="' + p.id + '"><div class="person"><div class="av">' + initials(p.name) + '</div><div class="grow"><div class="b">' + esc(p.name) + '</div><div class="muted tiny">' + esc(p.position || p.department) + '</div></div></div>' +
            '<div style="margin:8px 0 4px">' + stateChip(p.state) + ' <span class="b">' + dur(Date.now() - new Date(p.shiftStart || p.since).getTime()) + '</span></div>' +
            '<div class="muted tiny">' + (p.lastOnSite ? '📍 ' : '⚠️ ') + esc(p.lastPlace) + '</div>' + (p.longOpen ? '<span class="badge bg-r">Long shift</span>' : '') +
            '<div class="tiny b" style="color:var(--ink2);margin-top:8px">Open profile ›</div></div>';
        }).join('') + '</div>' : '<div class="muted small">Nobody is clocked in.</div>') + '</div>' +
        '<div class="card"><h3>Team — week of ' + fmtDate(t.weekStart, { weekday: undefined }) + '</h3>' + PROFILE_HINT + '<div class="tscroll"><table class="t"><thead><tr><th>Name</th><th>Status</th><th class="right">This week</th><th class="right">Last week</th><th>Flags</th><th></th></tr></thead><tbody>' +
        t.people.map(function (p) {
          var f = [];
          if (p.overtime > 0) f.push('<span class="badge bg-r">OT ' + hrs(p.overtime) + 'h</span>');
          else if (p.nearOvertime) f.push('<span class="badge bg-a">Near OT</span>');
          Object.keys(p.weekFlags).forEach(function (k) { if (k !== 'On the clock') f.push(flagBadges([k + ' ×' + p.weekFlags[k]]).replace('bg-x', k === 'Off-site' ? 'bg-a' : k === 'Edited' ? 'bg-b' : /Missing|Long/.test(k) ? 'bg-r' : 'bg-x')); });
          if (p.openRequests) f.push('<span class="badge bg-b">' + p.openRequests + ' request</span>');
          return '<tr class="click" data-id="' + p.id + '"><td><div class="person"><div class="av">' + initials(p.name) + '</div><div><div class="b pname">' + esc(p.name) + (p.isSelf ? ' <span class="muted tiny">(you)</span>' : '') + '</div><div class="muted tiny">' + esc([p.position, p.department].filter(Boolean).join(' · ')) + (p.otEligible ? '' : ' · ' + esc(p.workerType)) + '</div></div></div></td>' +
            '<td>' + stateChip(p.state) + '</td><td class="right b">' + hrs(p.thisWeek) + '</td><td class="right">' + hrs(p.lastWeek) + '</td><td>' + (f.join('') || '<span class="muted tiny">—</span>') + '</td><td class="right"><span class="chev" aria-hidden="true">›</span></td></tr>';
        }).join('') + '</tbody></table></div></div>');
      $$('[data-id]', $('#mv')).forEach(function (el) { el.onclick = function () { openDetail(el.dataset.id); }; });
      $('#rf').onclick = load;
    }).catch(fail);
  };
  load();
  clearInterval(LIVE_REFRESH); LIVE_REFRESH = setInterval(load, 60000);
}

function mStaffDetail(id) {
  mv('<div class="loading"><span class="spin"></span></div>');
  var range = S.drange || rangeFor('30');
  call('staffDetail', { staffId: id, from: range[0], to: range[1] }).then(function (d) {
    var p = d.profile, st = d.state.state, s = d.stats;
    var acts = [];
    if (d.canEdit && p.canClock && p.status === 'Active') {
      if (st === 'off') acts.push('<button class="btn green sm" data-act="IN">Clock them in</button>');
      else acts.push('<button class="btn red sm" data-act="OUT">Clock them out</button>');
      acts.push('<button class="btn sec sm" id="addp">+ Add punch</button>');
    }
    if (d.canManageProfile) {
      acts.push('<button class="btn sec sm" id="edp">Edit profile</button>');
      acts.push('<button class="btn sec sm" id="rst">Reset login</button>');
      if (p.id !== S.me.profile.id) acts.push(p.status === 'Active' ? '<button class="btn sec sm" id="deact" style="color:var(--red)">Deactivate</button>' : '<button class="btn gold sm" id="react">Reactivate</button>');
      acts.push('<button class="btn ghost sm" id="slog">Status history</button>');
    }
    acts.push('<button class="btn ghost sm" id="expme">Export their hours</button>');
    if (isAdmin() && p.workerType === 'Contractor (1099)') acts.push('<button class="btn ghost sm" id="invme">Stored invoices</button>');
    var wmax = Math.max(8, Math.max.apply(null, d.weeks.map(function (w) { return w.total; })));
    var wks = d.weeks.slice().reverse();
    mv('<button class="btn ghost" id="back" style="padding-left:0">← Back</button>' +
      (p.role === 'admin' ? '<div class="pres"><div class="crown">👑</div><div><b>President Admin</b><span>Top-level account · full control of DL6 Time Clock · the only account that can grant Admin access</span></div></div>' : '') +
      '<div class="card"' + (p.role === 'admin' ? ' style="border:2px solid #EC1E25"' : '') + '><div class="person" style="align-items:flex-start"><div class="av" style="width:48px;height:48px;font-size:16px">' + initials(p.name) + '</div><div class="grow">' +
      '<div style="font-size:20px;font-weight:800">' + esc(p.name) + ' ' + (p.status !== 'Active' ? '<span class="badge bg-r">Inactive</span>' : '') + '</div>' +
      '<div class="muted small">' + esc([p.position, p.department].filter(Boolean).join(' · ')) + '</div>' +
      '<div class="small" style="margin-top:6px">' + [p.email ? '✉️ <a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '', p.phone ? '📞 <a href="tel:' + esc(p.phone) + '">' + esc(p.phone) + '</a>' : '', d.reportsToName ? 'Reports to ' + esc(d.reportsToName) : ''].filter(Boolean).join(' &nbsp; ') + '</div>' +
      '<div style="margin-top:6px"><span class="badge ' + (p.role === 'admin' ? 'bg-r' : p.adminAccess ? 'bg-b' : 'bg-x') + '">' + esc(roleLabel(p)) + '</span><span class="badge bg-x">' + esc(p.workerType) + '</span>' + (p.workerType !== 'Hourly (W-2)' ? '<span class="badge bg-b">Target ' + ((d.weeks[0] && d.weeks[0].targetHours) || 40) + 'h/week · no OT</span>' : '') + (p.pin ? '<span class="badge bg-x">PIN ' + esc(p.pin) + '</span>' : '') + (p.role === 'manager' && p.canEditOwnTime ? '<span class="badge bg-b">Can edit own time</span>' : '') + '</div>' +
      (p.notes ? '<div class="muted tiny" style="margin-top:6px">📝 ' + esc(p.notes) + '</div>' : '') +
      '</div><div>' + stateChip(st, d.state.since) + '</div></div>' +
      (acts.length ? '<div class="row" style="margin-top:14px">' + acts.join('') + '</div>' : '') + '</div>' +
      '<div class="kpis" style="margin-bottom:14px">' +
      '<div class="kpi"><div class="v">' + hrs(s.thisWeek) + '</div><div class="l">This week</div></div>' +
      '<div class="kpi"><div class="v">' + hrs(s.lastWeek) + '</div><div class="l">Last week</div></div>' +
      '<div class="kpi"><div class="v">' + hrs(s.avgWeek4) + '</div><div class="l">4-week average</div></div>' +
      '<div class="kpi"><div class="v">' + hrs(s.avgShift) + '</div><div class="l">Avg shift (30 days)</div></div>' +
      '<div class="kpi"><div class="v">' + s.shifts30 + '</div><div class="l">Shifts (30 days)</div></div>' +
      '<div class="kpi"><div class="v" style="color:' + (s.offSite30 ? 'var(--amber)' : 'inherit') + '">' + s.offSite30 + '</div><div class="l">Off-site shifts (30d)</div></div>' +
      '<div class="kpi"><div class="v" style="color:' + (s.missing30 ? 'var(--red)' : 'inherit') + '">' + s.missing30 + '</div><div class="l">Missed punches (30d)</div></div>' +
      '<div class="kpi"><div class="v">' + s.edited30 + '</div><div class="l">Edited shifts (30d)</div></div></div>' +
      '<div class="card"><h3>Last 8 weeks</h3><div class="bars" style="grid-template-columns:repeat(8,1fr)">' + wks.map(function (w) { return '<div class="bar' + (w.overtime > 0 ? '" style="background:var(--red);height:' : '" style="height:') + Math.max(2, w.total / wmax * 100) + '%" title="' + hrs(w.total) + 'h"></div>'; }).join('') + '</div>' +
      '<div class="barlbl" style="grid-template-columns:repeat(8,1fr)">' + wks.map(function (w) { return '<div><b>' + hrs(w.total) + '</b>' + fmtDate(w.weekStart, { weekday: undefined }) + '</div>'; }).join('') + '</div></div>' +
      '<div class="card"><h3>Shifts</h3>' + rangePicker('dr', S.drangeKey || '30') + '<div id="dsh">' + historyBlock({ shifts: d.shifts, weeks: d.weeks }, d.canEdit) + '</div></div>' +
      '<div class="card"><h3>Time changes</h3><p class="muted small" style="margin-top:0">Every punch someone added, changed or removed for ' + esc(p.firstName) + ', newest first.' + (p.canEditOwnTime && p.role !== 'admin' ? ' <b>' + esc(p.firstName) + ' can edit their own time</b>, so their own changes show here too.' : '') + '</p><div id="tchg"><div class="loading"><span class="spin"></span></div></div></div>');
    call('timeChanges', { staffId: id }).then(function (rows) {
      var el = $('#tchg'); if (!el) return;
      el.innerHTML = rows.length ? rows.map(function (r) {
        return '<div class="prow"><div class="grow"><div class="b">' + esc(r.action) + ' · ' + esc(r.details) + (r.bySelf ? ' <span class="badge bg-a">Self-edit</span>' : '') + '</div><div class="muted tiny">' + esc(r.ts) + ' by ' + esc(r.actorName) + (r.reason ? ' — “' + esc(r.reason) + '”' : '') + '</div></div></div>';
      }).join('') : '<div class="empty">No punch changes yet.</div>';
    }).catch(function () {});
    $('#back').onclick = function () { S.detail = null; S.drange = null; S.drangeKey = null; viewManage(); };
    bindRange('dr', function (f, t) { S.drange = [f, t]; S.drangeKey = $('#dr').value; mStaffDetail(id); });
    $$('[data-act]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm((b.dataset.act === 'IN' ? 'Clock in ' : 'Clock out ') + p.firstName + ' now?')) return;
        busy(b, true);
        getLoc(true).then(function (loc) { var x = { type: b.dataset.act, forStaffId: id, reason: 'Manager punch' }; if (loc) { x.lat = loc.lat; x.lng = loc.lng; x.acc = loc.acc; } return call('punch', x); })
          .then(function () { toast('Done'); mStaffDetail(id); }).catch(function (e) { busy(b, false); fail(e); });
      };
    });
    if ($('#addp')) $('#addp').onclick = function () { punchEditor(id, null); };
    $$('[data-edit]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); punchEditor(id, { id: b.dataset.edit, ts: b.dataset.ts, type: b.dataset.type }); }; });
    $$('[data-del]').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        askReason('Remove this punch?', '<p class="muted small" style="margin-top:0">It will be hidden from hours but kept in the audit log.</p>', function (v) {
          call('deletePunch', { punchId: b.dataset.del, reason: v.reason }).then(function () { closeModal(); toast('Punch removed'); mStaffDetail(id); }).catch(function (e) { fail(e); busy($('#mdft .btn:last-child'), false); });
        });
      };
    });
    if ($('#edp')) $('#edp').onclick = function () { staffForm(p); };
    if ($('#invme')) $('#invme').onclick = function () { S.invFor = id; S.detail = null; S.mtab = 'data'; viewManage(); };
    if ($('#expme')) $('#expme').onclick = function () { S.exportFor = id; S.detail = null; S.mtab = 'export'; viewManage(); };
    if ($('#rst')) $('#rst').onclick = function () { resetLogin(p); };
    if ($('#deact')) $('#deact').onclick = function () { deactivate(p); };
    if ($('#react')) $('#react').onclick = function () { reactivate(p); };
    if ($('#slog')) $('#slog').onclick = function () {
      call('statusLog', { staffId: id }).then(function (rows) {
        modal('Status history — ' + p.name, rows.length ? rows.map(function (r) { return '<div class="prow"><div class="grow"><div class="b">' + esc(r.action) + ' · ' + esc(r.reason) + '</div><div class="muted tiny">' + esc(r.ts) + ' by ' + esc(r.byName) + (r.notes ? ' — ' + esc(r.notes) : '') + '</div></div></div>'; }).join('') : '<div class="muted">No history yet.</div>');
      }).catch(fail);
    };
  }).catch(fail);
}

function punchEditor(staffId, p, onDone) {
  var types = Object.keys(TYPE).map(function (k) { return '<option value="' + k + '"' + (p && p.type === k ? ' selected' : '') + '>' + TYPE[k] + '</option>'; }).join('');
  askReason(p ? 'Edit punch' : 'Add a punch',
    '<label class="f"><span>Type</span><select class="in" name="type">' + types + '</select></label>' +
    '<label class="f"><span>Date & time</span><input class="in" type="datetime-local" name="time" value="' + localInput(p ? p.ts : null) + '"></label>' +
    '<label class="f"><span>Note (optional)</span><input class="in" name="note"></label>',
    function (v) {
      var req = p ? call('editPunch', { punchId: p.id, time: v.time, type: v.type, note: v.note || undefined, reason: v.reason }) : call('addPunch', { staffId: staffId, time: v.time, type: v.type, note: v.note, reason: v.reason });
      req.then(function () { closeModal(); toast('Saved'); (onDone || function () { mStaffDetail(staffId); })(); }).catch(function (e) { fail(e); busy($('#mdft .btn:last-child'), false); });
    });
}

// ─────────── Staff list & forms ───────────
var STAFF_META = null;
function mStaff() {
  mv('<div class="loading"><span class="spin"></span></div>');
  call('listStaff').then(function (r) {
    STAFF_META = r;
    var show = S.staffFilter || 'Active';
    var draw = function () {
      var q = ($('#sq') && $('#sq').value || '').toLowerCase();
      var rows = r.staff.filter(function (s) { return (show === 'All' || s.status === show) && (!q || (s.name + ' ' + s.department + ' ' + s.position + ' ' + s.email).toLowerCase().indexOf(q) >= 0); });
      $('#stbl').innerHTML = rows.length ? rows.map(function (s) {
        return '<tr class="click" data-id="' + s.id + '"><td><div class="person"><div class="av">' + initials(s.name) + '</div><div><div class="b pname">' + esc(s.name) + '</div><div class="muted tiny">' + esc(s.email || '') + '</div></div></div></td><td>' + esc(s.department) + '<div class="muted tiny">' + esc(s.position) + '</div></td><td>' + esc(roleLabel(s)) + '<div class="muted tiny">' + esc(s.workerType) + '</div></td><td>' + esc(s.reportsToName || '—') + '</td><td>' + (s.status === 'Active' ? '<span class="badge bg-g">Active</span>' : '<span class="badge bg-r">Inactive</span>') + '</td><td class="right"><span class="chev" aria-hidden="true">›</span></td></tr>';
      }).join('') : '<tr><td colspan="6" class="empty">No one matches.</td></tr>';
      $$('#stbl [data-id]').forEach(function (el) { el.onclick = function () { openDetail(el.dataset.id); }; });
    };
    mv('<div class="card"><div class="row" style="margin-bottom:12px"><h3 class="grow" style="margin:0">Staff</h3>' + (r.canAdd ? '<button class="btn gold" id="addst">+ Add staff</button>' : '') + '</div>' +
      '<div class="row" style="margin-bottom:10px"><input class="in grow" id="sq" placeholder="Search name, department, position…"><select class="in" id="sf" style="width:auto"><option>Active</option><option>Inactive</option><option>All</option></select></div>' +
      PROFILE_HINT + '<div class="tscroll"><table class="t"><thead><tr><th>Name</th><th>Department</th><th>Role</th><th>Reports to</th><th>Status</th><th></th></tr></thead><tbody id="stbl"></tbody></table></div></div>');
    $('#sf').value = show;
    $('#sf').onchange = function () { show = S.staffFilter = this.value; draw(); };
    $('#sq').oninput = draw;
    if ($('#addst')) $('#addst').onclick = function () { staffForm(null); };
    draw();
  }).catch(fail);
}

function staffForm(p) {
  var go = function (meta) {
    var isNew = !p; p = p || { role: 'staff', workerType: 'Hourly (W-2)', canClock: true, reportsTo: '' };
    var isPres = p.role === 'admin';
    var roleOpts = '<option value="staff"' + (p.role === 'staff' ? ' selected' : '') + '>Staff — clocks in</option><option value="manager"' + (p.role === 'manager' ? ' selected' : '') + '>Manager — oversees staff</option>';
    var spots = meta.adminCount + ' of ' + meta.maxAdmins + ' Admin spots used';
    var roleBlock = isPres
      ? '<div class="rolebox"><b>Role: President Admin</b><div class="muted tiny">Top-level account. This role can’t be changed here.</div></div>'
      : '<div class="rolebox"><label class="f" style="margin:0"><span>Role — choose this first</span><select class="in" name="role" id="sfrole"' + (meta.canChangeRoles ? '' : ' disabled') + '>' + roleOpts + '</select></label>' +
        (meta.canChangeRoles ? '' : '<div class="muted tiny" style="margin-top:6px">Only Admins and the President Admin can change roles.</div>') +
        (isAdmin() ? '<label class="chk" id="sfadm" style="margin:10px 0 0' + (p.role === 'manager' ? '' : ';display:none') + '"><input type="checkbox" name="adminAccess"' + (p.adminAccess ? ' checked' : '') + '><span><b>Admin access</b><br><span class="muted tiny">Lets this manager add staff and managers, and see Locations, Departments & Positions and Links. Only you can grant it. ' + spots + '.</span></span></label>' : '') + '</div>';
    var opt = function (arr, val, lab) { return arr.map(function (a) { var v = typeof a === 'string' ? a : a.id, l = typeof a === 'string' ? (lab ? lab(a) : a) : a.name; return '<option value="' + esc(v) + '"' + (v === val ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join(''); };
    modal(isNew ? 'Add staff member' : 'Edit ' + p.name,
      roleBlock + '<div class="grid2"><label class="f"><span>First name *</span><input class="in" name="firstName" value="' + esc(p.firstName || '') + '"></label>' +
      '<label class="f"><span>Last name *</span><input class="in" name="lastName" value="' + esc(p.lastName || '') + '"></label>' +
      '<label class="f"><span>Work email</span><input class="in" type="email" name="email" value="' + esc(p.email || '') + '"></label>' +
      '<label class="f"><span>Phone</span><input class="in" type="tel" name="phone" value="' + esc(p.phone || '') + '"></label>' +
      '<label class="f"><span>Department</span><select class="in" name="department" id="sfdep">' + depOptions(p.department) + '</select></label>' +
      '<label class="f"><span>Position</span><select class="in" name="position" id="sfpos">' + posOptions(p.department, p.position) + '</select></label>' +
      (isPres ? '' : '<label class="f"><span>Reports to *</span><select class="in" name="reportsTo" id="sfrep">' + repOptions(meta, p.role, p.reportsTo, p.id) + '</select></label>') +
      '<label class="f"><span>Home location</span><select class="in" name="homeLocationId"><option value="">— None / travels —</option>' + opt(meta.locations, p.homeLocationId) + '</select></label>' +
      '<label class="f"><span>Worker type</span><select class="in" name="workerType" id="sfwt">' + opt(meta.workerTypes, p.workerType) + '</select><div class="wthelp" id="sfwth" style="margin:6px 0 0">' + esc(wtHelp(p.workerType)) + '</div></label>' +
      '<label class="f"><span>Start date</span><input class="in" type="date" name="startDate" value="' + esc(p.startDate || todayYmd()) + '"></label></div>' +
      '<label class="chk"><input type="checkbox" name="canClock"' + (p.canClock ? ' checked' : '') + '><span>Clocks in and out<br><span class="muted tiny">Turn off for managers who only oversee time.</span></span></label>' +
      (isAdm() && !isPres ? '<label class="chk" id="sfcet"><input type="checkbox" name="canEditOwnTime"' + (p.canEditOwnTime ? ' checked' : '') + '><span>Can edit their own time<br><span class="muted tiny">They can add, change or remove their own punches without manager approval. Their manager still sees every change under Time changes. Off unless you turn it on.</span></span></label>' : '') +
      (isAdm() ? '<label class="chk" id="sfinv"><input type="checkbox" name="invoiceTool"' + ((p.workerType === 'Contractor (1099)' ? p.invoiceTool : true) ? ' checked' : '') + '><span>Invoice tool<br><span class="muted tiny">Adds an Invoices tab so this contractor can make and download PDF invoices from their hours. On by default for 1099 contractors.</span></span></label>' : '') +
      '<label class="f"><span>Notes</span><textarea class="in" name="notes" rows="2">' + esc(p.notes || '') + '</textarea></label>' +
      '<p class="muted tiny">Changing someone to <b>Manager</b> keeps all their hours and history. Then set <b>Reports to</b> on the people they’ll oversee. Changing a manager back to Staff moves their people up to that manager’s own manager.' + (isAdmin() ? ' Edit the department and position lists in <b>Departments & Positions</b>.' : '') + '</p>' +
      (isNew ? '<p class="muted tiny">A PIN and password are created automatically and shown once after you save.</p>' : ''),
      [{ label: 'Cancel', cls: 'sec' }, {
        label: isNew ? 'Create profile' : 'Save', cls: 'gold', onClick: function (btn) {
          var v = formVals($('#mdb')); if (!isNew) v.id = p.id;
          busy(btn, true);
          call('saveStaff', v).then(function (r) {
            if (isNew) showCreds(r.staff.name, r.pin, r.password, true);
            else { closeModal(); toast('Profile saved' + (r.movedReports && r.movedReports.length ? ' · ' + r.movedReports.length + ' of their people moved up to their manager' : '')); }
            if (S.detail) mStaffDetail(S.detail); else mStaff();
          }).catch(function (e) { busy(btn, false); fail(e); });
        }
      }]);
  };
  var bindForm = function () {
    var dep = $('#sfdep'), pos = $('#sfpos'), wt = $('#sfwt'), role = $('#sfrole');
    // 1099 options: invoice tool for any contractor; self-edit for contractor staff (the President can also give it to managers)
    var opts = function () {
      var c = wt && wt.value === 'Contractor (1099)', r = role ? role.value : (p && p.role);
      if ($('#sfinv')) $('#sfinv').style.display = c ? '' : 'none';
      if ($('#sfcet')) $('#sfcet').style.display = (isAdmin() && r === 'manager') || (c && r === 'staff') ? '' : 'none';
    };
    opts();
    if (role) role.onchange = function () {
      var rep = $('#sfrep'); if (rep) rep.innerHTML = repOptions(STAFF_META, role.value, rep.value, p && p.id);
      if ($('#sfadm')) $('#sfadm').style.display = role.value === 'manager' ? '' : 'none';
      opts();
    };
    if (dep) dep.onchange = function () { pos.innerHTML = posOptions(dep.value, ''); };
    if (wt) wt.onchange = function () { $('#sfwth').textContent = wtHelp(wt.value); opts(); };
  };
  Promise.all([STAFF_META || call('listStaff'), POS || call('getPositions')]).then(function (r) { STAFF_META = r[0]; POS = r[1]; go(STAFF_META); bindForm(); }).catch(fail);
}

// Staff report to a manager (Admins are managers too); managers report to the President Admin or an Admin.
function repOptions(meta, role, cur, selfId) {
  var list = meta.managers.filter(function (m) {
    if (m.id === selfId) return false;
    return role === 'manager' ? (m.role === 'admin' || m.adminAccess) : m.role === 'manager';
  });
  var lab = function (m) { return m.role === 'admin' ? '👑 ' + m.name + (/president/i.test(m.name) ? '' : ' (President Admin)') : m.name + (m.adminAccess ? ' (Admin)' : ' (Manager)'); };
  var has = list.some(function (m) { return m.id === cur; });
  return '<option value="">— Choose ' + (role === 'manager' ? 'an Admin or the President' : 'a manager') + ' —</option>' + list.map(function (m) { return '<option value="' + esc(m.id) + '"' + (m.id === cur ? ' selected' : '') + '>' + esc(lab(m)) + '</option>'; }).join('') +
    (cur && !has ? '<option value="' + esc(cur) + '" selected>' + esc(((meta.staff.filter(function (s) { return s.id === cur; })[0] || {}).name || 'Current') + ' — not allowed, please change') + '</option>' : '');
}

function depOptions(cur) {
  var deps = Object.keys(POS || {}).sort();
  if (cur && deps.indexOf(cur) < 0) deps.unshift(cur);
  return '<option value="">— Choose —</option>' + deps.map(function (d) { return '<option value="' + esc(d) + '"' + (d === cur ? ' selected' : '') + '>' + esc(d) + '</option>'; }).join('');
}
function posOptions(dep, cur) {
  if (!dep) return '<option value="">Choose a department first</option>';
  var ps = ((POS || {})[dep] || []).slice();
  if (cur && ps.indexOf(cur) < 0) ps.unshift(cur);
  return '<option value="">— Choose —</option>' + ps.map(function (x) { return '<option value="' + esc(x) + '"' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
}

// ─────────── Admin: departments & positions ───────────
function mPositions() {
  mv('<div class="loading"><span class="spin"></span></div>');
  call('getPositions').then(function (g) {
    var dirty = false;
    var draw = function () {
      mv('<div class="card narrow" style="margin:0"><h3>Departments & positions</h3><p class="muted small" style="margin-top:0">These fill the Department and Position dropdowns when anyone adds or edits staff. Changing the list doesn’t change anyone’s current profile.</p>' +
        Object.keys(g).sort().map(function (d) {
          return '<div class="shift"><div class="row"><b class="grow">' + esc(d) + '</b><button class="btn ghost sm" style="color:var(--red)" data-deld="' + esc(d) + '">Remove department</button></div>' +
            '<div style="margin:8px 0">' + (g[d].length ? g[d].map(function (p, i) { return '<span class="badge bg-x" style="font-size:13px;padding:5px 10px;margin:3px">' + esc(p) + ' <button class="btn ghost sm" style="padding:0 0 0 6px;color:var(--red)" data-delp="' + i + '" data-dep="' + esc(d) + '" aria-label="Remove ' + esc(p) + '">×</button></span>'; }).join('') : '<span class="muted tiny">No positions yet</span>') + '</div>' +
            '<div class="row"><input class="in grow" placeholder="Add a position to ' + esc(d) + '"><button class="btn sec sm" data-addp="' + esc(d) + '">Add</button></div></div>';
        }).join('') +
        '<div class="row" style="margin-top:12px"><input class="in grow" id="newd" placeholder="New department name"><button class="btn sec" id="addd">Add department</button></div>' +
        '<div class="row" style="margin-top:16px"><span class="muted tiny grow">' + (dirty ? 'You have unsaved changes.' : '') + '</span><button class="btn gold" id="savep">Save changes</button></div></div>');
      var ch = function () { dirty = true; draw(); };
      $$('[data-deld]').forEach(function (b) { b.onclick = function () { if (!confirm('Remove the ' + b.dataset.deld + ' department and its positions from the list?')) return; delete g[b.dataset.deld]; ch(); }; });
      $$('[data-delp]').forEach(function (b) { b.onclick = function () { g[b.dataset.dep].splice(+b.dataset.delp, 1); ch(); }; });
      $$('[data-addp]').forEach(function (b) { b.onclick = function () { var v = b.parentNode.querySelector('input').value.trim(); if (!v) return; if (g[b.dataset.addp].indexOf(v) < 0) g[b.dataset.addp].push(v); ch(); }; });
      $('#addd').onclick = function () { var v = $('#newd').value.trim(); if (!v) return; if (!g[v]) g[v] = []; ch(); };
      $('#savep').onclick = function () { var b = this; busy(b, true); call('savePositions', { groups: g }).then(function (r) { g = r; POS = r; dirty = false; draw(); toast('Saved'); }).catch(function (e) { busy(b, false); fail(e); }); };
    };
    draw();
  }).catch(fail);
}

function appUrl() { return APP_URL; }
function showCreds(name, pin, pw, isNew) {
  var url = appUrl();
  var text = 'Hi ' + name.split(' ')[0] + '! Your DL6 Time Clock login:\n' + (url ? 'Link: ' + url + '\n' : '') + 'PIN: ' + pin + '\n' + (pw ? 'Password: ' + pw + '\n' : '') + 'Save the link to your home screen so it opens like an app.';
  modal(isNew ? 'Profile created ✅' : 'New login',
    '<p class="muted small" style="margin-top:0">Share this with ' + esc(name) + ' now — the password can\'t be shown again (you can always reset it).</p>' +
    '<div class="cred">Name: <b>' + esc(name) + '</b><br>PIN: <b>' + esc(pin) + '</b>' + (pw ? '<br>Password: <b>' + esc(pw) + '</b>' : '') + '</div>',
    [{ label: 'Copy message', cls: 'sec', onClick: function (b) { copyText(text); b.textContent = 'Copied ✓'; } }, { label: 'Done', cls: 'gold' }]);
}
function copyText(t) {
  try { navigator.clipboard.writeText(t).catch(function () { fallbackCopy(t); }); } catch (e) { fallbackCopy(t); }
}
function fallbackCopy(t) { var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} a.remove(); }

function resetLogin(p) {
  modal('Reset login for ' + p.name, '<p class="muted small" style="margin-top:0">This signs them out everywhere and creates new credentials.</p>' +
    '<label class="f"><span>What to reset</span><select class="in" name="which"><option value="password">Password only (keep PIN ' + esc(p.pin || '') + ')</option><option value="pin">PIN only</option><option value="both">PIN and password</option></select></label>',
    [{ label: 'Cancel', cls: 'sec' }, {
      label: 'Reset', cls: 'gold', onClick: function (btn) {
        busy(btn, true);
        call('resetCredentials', { staffId: p.id, which: formVals($('#mdb')).which }).then(function (r) { showCreds(p.name, r.pin, r.password, false); }).catch(function (e) { busy(btn, false); fail(e); });
      }
    }]);
}
function deactivate(p) {
  modal('Deactivate ' + p.name, '<p class="muted small" style="margin-top:0">They won\'t be able to sign in. All their history is kept, and you can reactivate them any time. If they\'re on the clock, they\'ll be clocked out now.</p>' +
    '<label class="f"><span>Reason</span><select class="in" name="reason"><option>End of season</option><option>Contract ended</option><option>Resigned</option><option>Terminated</option><option>Leave of absence</option><option>Other</option></select></label>' +
    '<label class="f"><span>Last day</span><input class="in" type="date" name="endDate" value="' + todayYmd() + '"></label>' +
    '<label class="f"><span>Notes</span><textarea class="in" name="notes" rows="3" placeholder="e.g. Great season — eligible to return in the fall"></textarea></label>',
    [{ label: 'Cancel', cls: 'sec' }, {
      label: 'Deactivate', cls: 'red', onClick: function (btn) {
        var v = formVals($('#mdb')); v.staffId = p.id; v.active = false; busy(btn, true);
        call('setStatus', v).then(function (r) { closeModal(); toast(p.name + ' deactivated' + (r && r.movedReports && r.movedReports.length ? ' · ' + r.movedReports.length + ' of their people moved up to their manager' : '')); mStaffDetail(p.id); }).catch(function (e) { busy(btn, false); fail(e); });
      }
    }]);
}
function reactivate(p) {
  modal('Reactivate ' + p.name, '<label class="f"><span>Reason</span><select class="in" name="reason"><option>Returning for new season</option><option>Rehired</option><option>Back from leave</option><option>Other</option></select></label>' +
    '<label class="f"><span>Notes</span><textarea class="in" name="notes" rows="2"></textarea></label>' +
    '<label class="chk"><input type="checkbox" name="newCredentials" checked><span>Issue a new PIN and password</span></label>',
    [{ label: 'Cancel', cls: 'sec' }, {
      label: 'Reactivate', cls: 'gold', onClick: function (btn) {
        var v = formVals($('#mdb')); v.staffId = p.id; v.active = true; busy(btn, true);
        call('setStatus', v).then(function (r) {
          if (r.credentials) showCreds(p.name, r.credentials.pin, r.credentials.password, false); else { closeModal(); toast('Reactivated'); }
          mStaffDetail(p.id);
        }).catch(function (e) { busy(btn, false); fail(e); });
      }
    }]);
}

// ─────────── Requests ───────────
function mRequests() {
  mv('<div class="loading"><span class="spin"></span></div>');
  var all = !!S.reqAll;
  call('listRequests', { all: all }).then(function (rows) {
    mv('<div class="card"><div class="row" style="margin-bottom:10px"><h3 class="grow" style="margin:0">Fix requests</h3><label class="chk" style="margin:0"><input type="checkbox" id="ra"' + (all ? ' checked' : '') + '><span class="small">Show resolved</span></label></div>' +
      (rows.length ? rows.map(function (q) {
        return '<div class="shift"><div class="row"><div class="grow"><div class="b">' + esc(q.staffName) + '</div><div class="small">' + esc(q.note) + '</div><div class="muted tiny">Sent ' + esc(q.createdAt) + (q.punchType ? ' · wants ' + TYPE[q.punchType] : '') + (q.requestedTime ? ' at ' + esc(q.requestedTime.replace('T', ' ')) : '') + (q.resolvedBy ? ' · ' + esc(q.status) + ' by ' + esc(q.resolvedBy) + (q.resolution ? ' — ' + esc(q.resolution) : '') : '') + '</div>' + (+q.disputes ? '<span class="badge bg-a">Disputed ×' + q.disputes + '</span>' : '') + '</div>' +
          (q.status === 'Open' ? '<button class="btn gold sm" data-ok="' + q.id + '">Review</button>' : '<span class="badge ' + (q.status === 'Approved' ? 'bg-g' : 'bg-r') + '">' + q.status + '</span>') + '</div>' + (all ? threadHtml(q) : '') + '</div>';
      }).join('') : '<div class="empty">No ' + (all ? '' : 'open ') + 'requests. 🎉</div>') + '</div>');
    $('#ra').onchange = function () { S.reqAll = this.checked; mRequests(); };
    $$('[data-ok]').forEach(function (b) {
      b.onclick = function () {
        var q = rows.filter(function (x) { return x.id === b.dataset.ok; })[0];
        var types = '<option value="">Don\'t add a punch</option>' + Object.keys(TYPE).map(function (k) { return '<option value="' + k + '"' + (q.punchType === k ? ' selected' : '') + '>' + TYPE[k] + '</option>'; }).join('');
        modal('Review request — ' + q.staffName, '<p style="margin-top:0">' + esc(q.note) + '</p>' + threadHtml(q) + '<div style="height:12px"></div>' +
          '<label class="f"><span>Add this punch when approving</span><select class="in" name="punchType">' + types + '</select></label>' +
          '<label class="f"><span>Time</span><input class="in" type="datetime-local" name="time" value="' + esc(q.requestedTime || localInput()) + '"></label>' +
          '<label class="f"><span>Comment to ' + esc(q.staffName.split(' ')[0]) + ' (required to decline)</span><textarea class="in" name="resolution" rows="2" placeholder="e.g. Confirmed with you, added your 8:00 AM clock-in"></textarea></label>' +
          '<p class="muted tiny">Not ready to decide? Tap <b>Keep pending</b> and come back after you talk to them. Need to fix something else, like a wrong clock-out? Approve without a punch, then edit their shift from their profile.</p>',
          [{ label: 'Keep pending', cls: 'sec' },
          { label: 'Decline', cls: 'sec', onClick: function (x) { var v = formVals($('#mdb')); if (!v.resolution.trim()) return toast('Add a comment so they know why it was declined', true); busy(x, true); call('resolveRequest', { id: q.id, approve: false, resolution: v.resolution }).then(function () { closeModal(); toast('Declined'); mRequests(); }).catch(function (e) { busy(x, false); fail(e); }); } },
          { label: 'Approve', cls: 'gold', onClick: function (x) { var v = formVals($('#mdb')); busy(x, true); call('resolveRequest', { id: q.id, approve: true, punchType: v.punchType, time: v.time, resolution: v.resolution }).then(function () { closeModal(); toast('Approved'); mRequests(); }).catch(function (e) { busy(x, false); fail(e); }); } }]);
      };
    });
  }).catch(fail);
}

// ─────────── Export ───────────
function mExport() {
  mv('<div class="card narrow" style="margin:0"><h3>Export hours</h3><p class="muted small" style="margin-top:0">Downloads a CSV file that opens in Excel or Google Sheets.</p>' +
    rangePicker('er', 'last') +
    '<label class="f"><span>Report</span><select class="in" id="ek"><option value="payroll">Payroll summary — one row per person per week (regular / OT)</option><option value="shifts">Shift detail — one row per shift</option><option value="punches">Raw punches — every punch with location</option></select></label>' +
    '<label class="f"><span>Who</span><select class="in" id="ep"><option value="">Everyone ' + (isAdmin() ? 'in the system' : 'I oversee') + '</option></select></label>' +
    '<label class="chk"><input type="checkbox" id="ei"><span>Include inactive staff</span></label>' +
    '<div class="row"><span class="muted small grow" id="erng"></span><button class="btn gold" id="ego">Download CSV</button></div></div>');
  var rng = rangeFor('last');
  var show = function () { $('#erng').textContent = fmtDate(rng[0]) + ' → ' + fmtDate(rng[1]); };
  bindRange('er', function (f, t) { rng = [f, t]; show(); });
  show();
  var fillPeople = function (m) {
    var sel = $('#ep'); if (!sel) return;
    sel.innerHTML += m.staff.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + (s.status !== 'Active' ? ' (inactive)' : '') + '</option>'; }).join('');
    if (S.exportFor) { sel.value = S.exportFor; S.exportFor = null; }
  };
  if (STAFF_META) fillPeople(STAFF_META); else call('listStaff').then(function (m) { STAFF_META = m; fillPeople(m); }).catch(function () {});
  $('#ego').onclick = function () {
    var b = this; busy(b, true);
    var who = $('#ep').value;
    call('exportData', { from: rng[0], to: rng[1], kind: $('#ek').value, includeInactive: $('#ei').checked || !!who, staffIds: who ? [who] : [] }).then(function (r) {
      busy(b, false);
      if (!r.rows.length) return toast('No hours in that range', true);
      downloadCsv(r.filename, r.headers, r.rows);
    }).catch(function (e) { busy(b, false); fail(e); });
  };
}
function downloadCsv(name, headers, rows) {
  var q = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var csv = [headers].concat(rows).map(function (r) { return r.map(q).join(','); }).join('\r\n');
  try {
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    toast('Downloaded ' + rows.length + ' rows');
  } catch (e) {
    modal('Copy your export', '<p class="muted small">Your browser blocked the download. Copy this and paste it into a spreadsheet.</p><textarea class="in" rows="10">' + esc(csv) + '</textarea>');
  }
}

// ─────────── Admin: locations ───────────
function mLocations() {
  mv('<div class="loading"><span class="spin"></span></div>');
  call('listLocations').then(function (locs) {
    mv('<div class="card"><div class="row" style="margin-bottom:10px"><h3 class="grow" style="margin:0">Locations</h3><button class="btn gold" id="addl">+ Add location</button></div>' +
      '<p class="muted small" style="margin-top:0">Punches within a location\'s radius are marked <span class="badge bg-g">On site</span>. Anything else still saves, flagged <span class="badge bg-a">Off-site</span> with the estimated address.</p>' +
      (locs.length ? '<table class="t"><thead><tr><th>Name</th><th>Address</th><th class="right">Radius</th><th></th></tr></thead><tbody>' + locs.map(function (l) {
        return '<tr><td class="b">' + esc(l.name) + (l.active ? '' : ' <span class="badge bg-x">Inactive</span>') + '</td><td class="small">' + esc(l.address) + '<div><a class="tiny" target="_blank" href="https://maps.google.com/?q=' + l.lat + ',' + l.lng + '">View on map</a></div></td><td class="right">' + l.radiusM + ' m</td><td class="right"><button class="btn ghost sm" data-l="' + l.id + '">Edit</button></td></tr>';
      }).join('') + '</tbody></table>' : '<div class="empty">No locations yet. Add your gyms, offices and game venues.</div>') + '</div>');
    $('#addl').onclick = function () { locForm(null); };
    $$('[data-l]').forEach(function (b) { b.onclick = function () { locForm(locs.filter(function (l) { return l.id === b.dataset.l; })[0]); }; });
  }).catch(fail);
}
function locForm(l) {
  var isNew = !l; l = l || { radiusM: 300, active: true };
  var here = null;
  modal(isNew ? 'Add location' : 'Edit ' + l.name,
    '<label class="f"><span>Name</span><input class="in" name="name" value="' + esc(l.name || '') + '" placeholder="DL6 Sports — Piedmont"></label>' +
    '<label class="f"><span>Address</span><input class="in" name="address" value="' + esc(l.address || '') + '" placeholder="Street, city, SC"></label>' +
    '<div class="row" style="margin:-4px 0 12px"><button class="btn sec sm" id="usehere" type="button">📍 Use my current location instead</button><span class="muted tiny" id="herel"></span></div>' +
    '<label class="f"><span>Radius (meters) — how close counts as "on site"</span><input class="in" type="number" name="radiusM" value="' + esc(l.radiusM) + '" min="50" max="5000"></label>' +
    (isNew ? '' : '<label class="chk"><input type="checkbox" name="active"' + (l.active ? ' checked' : '') + '><span>Active</span></label>'),
    [{ label: 'Cancel', cls: 'sec' }, {
      label: 'Save', cls: 'gold', onClick: function (btn) {
        var v = formVals($('#mdb')); if (!isNew) v.id = l.id;
        if (here) { v.lat = here.lat; v.lng = here.lng; v.address = ''; }
        else if (!isNew && v.address === l.address) { v.lat = l.lat; v.lng = l.lng; }
        busy(btn, true);
        call('saveLocation', v).then(function () { closeModal(); toast('Location saved'); mLocations(); }).catch(function (e) { busy(btn, false); fail(e); });
      }
    }]);
  $('#usehere').onclick = function () {
    $('#herel').innerHTML = '<span class="spin"></span>';
    getLoc(true).then(function (loc) { if (!loc) { $('#herel').textContent = S.locErr || 'No location'; return; } here = loc; $('#herel').textContent = 'Got it (±' + Math.round(loc.acc) + ' m). Address will be looked up.'; });
  };
}

// ─────────── Admin: settings / audit / data ───────────
var SET_LBL = { orgName: 'Organization name', timezone: 'Time zone', overtimeHours: 'Overtime threshold (hours/week)', lunchPaid: 'Lunch is paid', breakPaid: 'Breaks are paid', longShiftHours: 'Long-shift alert (hours)', defaultRadiusM: 'Default location radius (m)', sessionHours: 'Sign-in length (hours)', rememberDays: '"Keep me signed in" length (days)', targetHours: 'Weekly hour target (Salary & 1099)', maxAdmins: 'Most Admins allowed', weekStart: 'Work week starts on', helpEmail: 'Help requests go to (email)',
  sopPresident: 'Manual link: President Admin', sopAdmin: 'Manual link: Admins', sopManager: 'Manual link: Managers', sopStaff: 'Manual link: Staff' };
function mSettings() {
  mv('<div class="loading"><span class="spin"></span></div>');
  call('getSettings').then(function (rows) {
    var ws = rows.filter(function (r) { return r.key === 'weekStart'; })[0], was = ws ? ws.value : 'MON';
    if (ws) { rows = rows.filter(function (r) { return r !== ws; }); var at = rows.map(function (r) { return r.key; }).indexOf('overtimeHours'); rows.splice(at + 1, 0, ws); }
    mv('<div class="card narrow" style="margin:0"><h3>Settings</h3>' + rows.map(function (r) {
      if (r.key === 'weekStart') return '<label class="f"><span>' + esc(SET_LBL.weekStart) + ' <span class="muted" style="font-weight:400">— Sets “This week”, weekly totals, overtime, exports and 1099 invoice weeks for everyone. Monday is the default.</span></span><select class="in" name="weekStart">' +
        '<option value="MON"' + (r.value !== 'SUN' ? ' selected' : '') + '>Monday (Monday–Sunday) · default</option><option value="SUN"' + (r.value === 'SUN' ? ' selected' : '') + '>Sunday (Sunday–Saturday)</option></select></label>';
      var isBool = r.value === 'true' || r.value === 'false';
      return isBool ? '<label class="chk"><input type="checkbox" name="' + esc(r.key) + '"' + (r.value === 'true' ? ' checked' : '') + '><span><b>' + esc(SET_LBL[r.key] || r.key) + '</b><br><span class="muted tiny">' + esc(r.description) + '</span></span></label>'
        : '<label class="f"><span>' + esc(SET_LBL[r.key] || r.key) + ' <span class="muted" style="font-weight:400">— ' + esc(r.description) + '</span></span><input class="in" name="' + esc(r.key) + '" value="' + esc(r.value) + '"></label>';
    }).join('') + '<button class="btn gold" id="svs">Save settings</button></div>');
    $('#svs').onclick = function () {
      var v = formVals($('#mv')); Object.keys(v).forEach(function (k) { if (typeof v[k] === 'boolean') v[k] = v[k] ? 'true' : 'false'; });
      if (v.weekStart && v.weekStart !== (was === 'SUN' ? 'SUN' : 'MON') && !confirm('Change the work week to ' + (v.weekStart === 'SUN' ? 'Sunday–Saturday' : 'Monday–Sunday') + '?\n\nEvery week in the app, including past weeks, will be grouped this way: weekly totals, overtime, payroll exports and 1099 invoice weeks. Best done at the start of a pay period.')) return;
      var b = this; busy(b, true);
      call('saveSettings', v).then(function () { busy(b, false); toast('Settings saved'); if (v.weekStart) { S.cfg.weekStart = v.weekStart; if (S.me.settings) S.me.settings.weekStart = v.weekStart; } }).catch(function (e) { busy(b, false); fail(e); });
    };
  }).catch(fail);
}
function mAudit() {
  mv('<div class="loading"><span class="spin"></span></div>');
  call('audit', { limit: 300 }).then(function (rows) {
    mv('<div class="card"><h3>Audit log <span class="muted small" style="font-weight:400">— last 300 changes</span></h3><div class="tscroll"><table class="t"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>For</th><th>Details</th><th>Reason</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) { return '<tr><td class="tiny" style="white-space:nowrap">' + esc(r.ts) + '</td><td class="small">' + esc(r.actorName) + '</td><td class="small b">' + esc(r.action) + '</td><td class="small">' + esc(r.targetName) + '</td><td class="tiny">' + esc(r.details) + '</td><td class="tiny">' + esc(r.reason) + '</td></tr>'; }).join('') : '<tr><td colspan="6" class="empty">Nothing yet.</td></tr>') +
      '</tbody></table></div></div>');
  }).catch(fail);
}
function mLinks() {
  mv('<div class="loading"><span class="spin"></span></div>');
  call('linksInfo').then(function (d) {
    mv('<div class="card narrow" style="margin:0"><h3>Links</h3><p class="muted small" style="margin-top:0">Share these to get people into the time clock.</p>' +
      '<label class="f"><span>App link — share with staff (they can save it to their phone’s home screen)</span><div class="row"><input class="in grow" readonly value="' + esc(d.appUrl) + '"><button class="btn sec sm" data-cp="' + esc(d.appUrl) + '">Copy</button></div></label>' +
      '<label class="f"><span>Kiosk link — for shared iPads / computers at a site (signs out after each punch)</span><div class="row"><input class="in grow" readonly value="' + esc(d.kioskUrl) + '"><button class="btn sec sm" data-cp="' + esc(d.kioskUrl) + '">Copy</button></div></label></div>');
    $$('[data-cp]').forEach(function (b) { b.onclick = function () { copyText(b.dataset.cp); b.textContent = 'Copied ✓'; }; });
  }).catch(fail);
}

// ─────────── Help (Admins + President Admin) ───────────
function deviceName() {
  var u = navigator.userAgent, d = /iPad|Macintosh/.test(u) && 'ontouchend' in document ? 'iPad' : /iPhone/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows computer' : /Mac/.test(u) ? 'Mac' : 'Other';
  var b = /CriOS|Chrome/.test(u) && !/Edg/.test(u) ? 'Chrome' : /Edg/.test(u) ? 'Edge' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Safari/.test(u) ? 'Safari' : 'browser';
  var app = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone ? ' · home-screen app' : '';
  return d + ' · ' + b + app;
}

function mHelp() {
  mv('<div class="loading"><span class="spin"></span></div>');
  call('helpInfo').then(function (h) {
    var p = S.me.profile;
    var sel = function (name, opts) { return '<select class="in" name="' + name + '">' + opts.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select>'; };
    mv('<div class="card narrow" style="margin:0"><h3>Ask for help or send a suggestion</h3>' +
      '<p class="muted small" style="margin-top:0">Use this for problems you run into, issues a manager or staff member reports to you, or ideas for changes. When you’re done, open it in your email app, or copy it and send it from anywhere. It goes to <b>' + esc(h.email) + '</b>.</p>' +
      '<form id="hf"><div class="grid2">' +
      '<label class="f"><span>What is this about?</span>' + sel('type', ['Something isn’t working', 'Issue reported by a manager or staff member', 'Suggestion or change request', 'Question']) + '</label>' +
      '<label class="f"><span>How urgent?</span>' + sel('urgency', ['Normal – this week', 'Low – whenever there’s time', 'High – affecting work today', 'Urgent – people can’t clock in']) + '</label>' +
      '<label class="f"><span>Where in the app?</span>' + sel('area', ['Clock in / out', 'My Hours / History', 'Fix requests', 'Staff profiles & logins', 'Live & Team', 'Export / Payroll', 'Invoices (1099)', 'Locations / GPS', 'Departments & Positions', 'Settings', 'Other / not sure']) + '</label>' +
      '<label class="f"><span>Who reported it or is affected? (optional)</span><input class="in" name="who" placeholder="e.g. Coach Mike, all front desk staff"></label></div>' +
      '<label class="f"><span>Short title *</span><input class="in" name="title" placeholder="e.g. Clock-in button spins on the front desk iPad"></label>' +
      '<label class="f"><span>What happened? *</span><textarea class="in" name="details" rows="4" placeholder="What you saw, and what you expected to happen instead"></textarea></label>' +
      '<label class="f"><span>Steps to see it again (optional)</span><textarea class="in" name="steps" rows="3" placeholder="1. Open… 2. Tap… 3. …"></textarea></label>' +
      '<div class="grid2"><label class="f"><span>Device</span><input class="in" name="device" value="' + esc(deviceName()) + '"></label>' +
      '<label class="f"><span>Best way to reach you</span><input class="in" name="contact" value="' + esc([p.email, p.phone].filter(Boolean).join(' · ')) + '"></label></div>' +
      '<p class="muted tiny">Screenshots help a lot: attach them in the email after it opens.</p>' +
      '<div class="row" style="gap:8px"><button class="btn gold" type="button" id="hmail">Open in my email app</button><button class="btn sec" type="button" id="hcopy">Copy request</button></div></form></div>' +
      '<div class="card narrow" style="margin:16px 0 0"><h3>User manuals</h3><p class="muted small" style="margin-top:0">Step-by-step guides with screenshots for each type of user. Open them, or copy a link to share with any manager or staff member.</p>' +
      h.manuals.filter(function (m) { return isAdmin() || m.key !== 'sopPresident'; }).map(function (m) {
        return '<div class="prow"><div class="grow"><div class="b">' + esc(m.title) + '</div><div class="muted tiny">For ' + esc(m.who) + '</div></div>' +
          (m.url ? '<a class="btn sec sm" style="text-decoration:none" target="_blank" rel="noopener" href="' + esc(m.url) + '">Open ↗</a><button class="btn ghost sm" data-cp="' + esc(m.url) + '">Copy link</button>'
            : '<span class="badge bg-x">Coming soon</span>') + '</div>';
      }).join('') +
      (isAdmin() ? '<p class="muted tiny" style="margin-bottom:0">When a manual is ready in Notion, paste its link in <b>Settings</b> (“Manual link: …”) and it shows up here for every Admin.</p>' : '') + '</div>');
    $$('[data-cp]').forEach(function (b) { b.onclick = function () { copyText(b.dataset.cp); b.textContent = 'Copied ✓'; }; });
    var build = function () {
      var v = formVals($('#hf'));
      if (!v.title.trim() || !v.details.trim()) { toast('Please add a short title and what happened', true); return null; }
      var subject = '[DL6 Time Clock] ' + v.type + ': ' + v.title.trim();
      var body = [
        'DL6 Time Clock — help request', '',
        'Type: ' + v.type, 'Urgency: ' + v.urgency, 'Where in the app: ' + v.area,
        v.who.trim() ? 'Reported by / affects: ' + v.who.trim() : '', '',
        'What happened:', v.details.trim(), '',
        v.steps.trim() ? 'Steps to see it again:\n' + v.steps.trim() + '\n' : '',
        '— Sent by: ' + p.name + ' (' + roleLabel(S.me) + (p.position ? ', ' + p.position : '') + ')',
        'Reach me at: ' + (v.contact.trim() || '—'),
        'Device: ' + v.device, 'App version: Ver. ' + APP_VERSION + ' (build ' + BUILD + ')',
        'Sent: ' + new Date().toLocaleString('en-US', { timeZone: S.cfg.timezone })
      ].filter(function (l, i, a) { return l !== '' || a[i - 1] !== ''; }).join('\n');
      return { subject: subject, body: body };
    };
    $('#hmail').onclick = function () {
      var r = build(); if (!r) return;
      location.href = 'mailto:' + encodeURIComponent(h.email) + '?subject=' + encodeURIComponent(r.subject) + '&body=' + encodeURIComponent(r.body);
      toast('Opening your email app… If nothing opens, use Copy request instead.');
    };
    $('#hcopy').onclick = function () {
      var r = build(); if (!r) return;
      copyText('To: ' + h.email + '\nSubject: ' + r.subject + '\n\n' + r.body);
      this.textContent = 'Copied ✓'; toast('Copied. Paste it into any email or message to ' + h.email);
    };
  }).catch(fail);
}

function mData() {
  mv('<div class="loading"><span class="spin"></span></div>');
  call('adminInfo').then(function (d) {
    d.appUrl = APP_URL;
    var kiosk = APP_URL + '?mode=kiosk';
    mv('<div class="card narrow" style="margin:0"><h3>Data</h3>' +
      '<div class="kpis" style="margin-bottom:14px"><div class="kpi"><div class="v">' + d.counts.staff + '</div><div class="l">Active profiles</div></div><div class="kpi"><div class="v">' + d.counts.punches + '</div><div class="l">Punches recorded</div></div><div class="kpi"><div class="v">' + d.counts.locations + '</div><div class="l">Locations</div></div></div>' +
      '<label class="f"><span>Main data sheet (every punch, profile and change)</span><a class="btn sec block" style="text-decoration:none;display:block;text-align:center" target="_blank" href="' + esc(d.sheetUrl) + '">Open the Google Sheet ↗</a></label>' +
      '<p class="muted tiny">The app and kiosk links are under <b>Links</b>.</p></div>' +
      '<div class="card narrow" style="margin:16px 0 0"><h3>Contractor invoices</h3><p class="muted small" style="margin-top:0">Invoices 1099 contractors made in the app. Only you can see these. Pick a contractor to download their invoices; for someone who no longer works with DL6 you can delete them to free up storage.</p><div id="invadm"></div></div>');
    presInvoices($('#invadm'));
    $$('[data-cp]').forEach(function (b) { b.onclick = function () { copyText(b.dataset.cp); b.textContent = 'Copied ✓'; }; });
  }).catch(fail);
}

boot();

if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('sw.js'); } catch (e) {} }
