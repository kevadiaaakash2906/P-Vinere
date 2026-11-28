/* ============================================
   P-VINÉRE — Courier Charges (tab, KPIs, panel)
   Self-contained: state, filters, table, cards, pagination,
   create / edit / hold-to-delete. Hooks into app.js via
   window.* functions (doFetchCourier, renderCourierView, ...).
   ============================================ */

var COURIER_CURRENCY = '\u20b9';   // INR

var COURIER_KEYS = {
  sr: 'Sr. No.', date: 'Date', courier: 'Courier', tracking: 'Tracking No.',
  memoNo: 'Memo No.', amount: 'Amount', notes: 'Notes'
};

var COURIER = [];
var editingCourierId = null;

/* ============ FETCH ============ */
async function doFetchCourier() {
  try {
    var result = await window.fetchCourier();
    COURIER = result.rows.map(normalizeRow);
    window.COURIER = COURIER;
  } catch (err) {
    console.error('Fetch courier failed', err);
    showToast('Failed to load courier charges', 'error');
  }
}

/* ============ FILTER ============ */
function getFilteredCourier() {
  var rows = [...COURIER];
  var q = window.currentSearchQuery || '';
  if (q) {
    rows = rows.filter(function(r) {
      return Object.values(r).some(function(v) { return String(v).toLowerCase().includes(q); });
    });
  }
  var company = $('filterCourierName').value;
  if (company) rows = rows.filter(function(r) { return (r[COURIER_KEYS.courier] || '') === company; });
  return rows;
}

/* ============ KPIs ============ */
function renderCourierKPIs() {
  var K = COURIER_KEYS;
  var total = COURIER.reduce(function(s, r) { return s + (parseFloat(r[K.amount]) || 0); }, 0);

  var now = new Date();
  var ym = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  var thisMonth = COURIER.reduce(function(s, r) {
    return String(r[K.date] || '').slice(0, 7) === ym ? s + (parseFloat(r[K.amount]) || 0) : s;
  }, 0);

  var byCourier = {};
  COURIER.forEach(function(r) {
    var c = r[K.courier] || 'Other';
    byCourier[c] = (byCourier[c] || 0) + (parseFloat(r[K.amount]) || 0);
  });
  var top = Object.keys(byCourier).sort(function(a, b) { return byCourier[b] - byCourier[a]; })[0] || '\u2014';

  $('courierKpiGrid').innerHTML =
    '<div class="kpi-card"><div class="kpi-label">Total Courier Charges</div>' +
    '<div class="kpi-value">' + COURIER_CURRENCY + fmtMoney(total) + '</div>' +
    '<div class="kpi-sub">all time</div></div>' +
    '<div class="kpi-card"><div class="kpi-label">This Month</div>' +
    '<div class="kpi-value">' + COURIER_CURRENCY + fmtMoney(thisMonth) + '</div>' +
    '<div class="kpi-sub">current month spend</div></div>' +
    '<div class="kpi-card"><div class="kpi-label">Shipments</div>' +
    '<div class="kpi-value">' + COURIER.length + '</div>' +
    '<div class="kpi-sub">courier entries</div></div>' +
    '<div class="kpi-card"><div class="kpi-label">Top Courier</div>' +
    '<div class="kpi-value">' + escapeHtml(top) + '</div>' +
    '<div class="kpi-sub">highest spend</div></div>';
}

/* ============ TABLE + CARDS ============ */
function renderCourierTable() {
  var tbody = $('courierTbody');
  var filtered = getFilteredCourier();
  var start = (currentPage - 1) * PAGE_SIZE;
  var pageRows = filtered.slice(start, start + PAGE_SIZE);
  var K = COURIER_KEYS;
  var q = window.currentSearchQuery || '';

  if (!pageRows.length) {
    var msg = q ? 'No courier charges match "' + escapeHtml(q) + '"' : 'No courier charges found';
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--text-dim)">' + msg + '</td></tr>';
    renderCourierCards([]);
    return;
  }

  tbody.innerHTML = pageRows.map(function(r) {
    var amount = parseFloat(r[K.amount]) || 0;
    return '<tr data-id="' + r._id + '" style="cursor:pointer">' +
      '<td class="num">' + r[K.sr] + '</td>' +
      '<td>' + fmtDate(r[K.date]) + '</td>' +
      '<td><span class="type-badge" style="background:var(--md-surface-variant);color:var(--md-on-surface);">' + escapeHtml(r[K.courier] || 'Other') + '</span></td>' +
      '<td>' + highlightText(r[K.tracking] || '', q) + '</td>' +
      '<td>' + highlightText(r[K.memoNo] || '', q) + '</td>' +
      '<td>' + highlightText(r[K.notes] || '', q) + '</td>' +
      '<td class="num">' + COURIER_CURRENCY + fmtMoney(amount) + '</td>' +
      '</tr>';
  }).join('');

  tbody.querySelectorAll('tr[data-id]').forEach(function(tr) {
    tr.addEventListener('click', function() {
      if (window.openCourierPanel) window.openCourierPanel(tr.dataset.id);
    });
  });

  renderCourierCards(pageRows);
}

function renderCourierCards(rows) {
  var container = $('courierCardList');
  var K = COURIER_KEYS;
  var q = window.currentSearchQuery || '';

  if (!rows.length) {
    var msg = q ? 'No courier charges match "' + escapeHtml(q) + '"' : 'No courier charges found';
    container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-dim);font-size:calc(14px * var(--font-scale) / 100);">' + msg + '</div>';
    return;
  }

  container.innerHTML = rows.map(function(r) {
    var amount = parseFloat(r[K.amount]) || 0;
    var meta = [r[K.tracking], r[K.memoNo] ? 'Memo ' + r[K.memoNo] : '', fmtDate(r[K.date])]
      .filter(Boolean).map(escapeHtml).join(' \u00b7 ');
    return '<div class="order-card courier-card" data-id="' + r._id + '">' +
      '<div class="card-header">' +
      '<div class="card-header-left">' +
      '<span class="card-title">' + escapeHtml(r[K.courier] || 'Other') + '</span>' +
      '<span class="card-meta">' + meta + '</span>' +
      '</div>' +
      '<div class="card-header-right">' +
      '<span class="card-sr-badge">#' + r[K.sr] + '</span>' +
      '<span class="card-value">' + COURIER_CURRENCY + fmtMoney(amount) + '</span>' +
      '</div>' +
      '</div>' +
      '<div class="card-actions" onclick="event.stopPropagation();if(ROLE!==\'customer\'&&window.openCourierPanel)window.openCourierPanel(String(\'' + r._id + '\'))">Open</div>' +
      '</div>';
  }).join('');

  container.querySelectorAll('.courier-card').forEach(function(card) {
    card.addEventListener('click', function() {
      if (ROLE === 'customer') {
        showToast('View only \u2014 you do not have permission to edit courier charges', 'warning');
        return;
      }
      if (window.openCourierPanel) window.openCourierPanel(card.dataset.id);
    });
    setupCardSwipe(card);
  });
}

function renderCourierPagination() {
  var filtered = getFilteredCourier();
  var totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
  $('courierPaginationBar').innerHTML =
    '<button ' + (currentPage <= 1 ? 'disabled' : '') + ' onclick="window.changeCourierPage(1)">First</button>' +
    '<button ' + (currentPage <= 1 ? 'disabled' : '') + ' onclick="window.changeCourierPage(' + (currentPage - 1) + ')">Prev</button>' +
    '<span class="page-info">Page ' + currentPage + ' of ' + totalPages + '</span>' +
    '<button ' + (currentPage >= totalPages ? 'disabled' : '') + ' onclick="window.changeCourierPage(' + (currentPage + 1) + ')">Next</button>' +
    '<button ' + (currentPage >= totalPages ? 'disabled' : '') + ' onclick="window.changeCourierPage(' + totalPages + ')">Last</button>';
}

window.changeCourierPage = function(p) { currentPage = p; renderCourierTable(); renderCourierPagination(); };

/* ============ PANEL ============ */
window.openCourierPanel = function(id) {
  if (ROLE === 'customer') {
    showToast('View only \u2014 you do not have permission to edit courier charges', 'warning');
    return;
  }
  editingCourierId = id || null;
  resetCourierPanel();

  if (id) {
    var row = COURIER.find(function(r) { return r._id === id; });
    if (!row) return;
    $('courierPanelTitle').textContent = 'Edit Courier Charge #' + row[COURIER_KEYS.sr];
    $('c_date').value = row[COURIER_KEYS.date] || '';
    $('c_courier').value = row[COURIER_KEYS.courier] || 'DHL';
    $('c_tracking').value = row[COURIER_KEYS.tracking] || '';
    $('c_memoNo').value = row[COURIER_KEYS.memoNo] || '';
    $('c_amount').value = row[COURIER_KEYS.amount] || '';
    $('c_notes').value = row[COURIER_KEYS.notes] || '';
    $('deleteCourierBtn').style.display = (ROLE === 'staff') ? 'inline-flex' : 'none';
  } else {
    $('courierPanelTitle').textContent = 'New Courier Charge';
    $('c_date').value = new Date().toISOString().split('T')[0];
    $('deleteCourierBtn').style.display = 'none';
  }

  $('courierOverlay').style.display = 'block';
  $('courierPanel').classList.add('open');
  document.body.classList.add('panel-open');
};

function resetCourierPanel() {
  ['c_date','c_tracking','c_memoNo','c_amount','c_notes'].forEach(function(id) { $(id).value = ''; });
  $('c_courier').value = 'DHL';
  $('courierSaveMsg').textContent = '';
  document.querySelectorAll('[id^="err_c_"]').forEach(function(el) { el.textContent = ''; });
}

function closeCourierPanel() {
  $('courierPanel').classList.remove('open');
  $('courierOverlay').style.display = 'none';
  editingCourierId = null;
  document.body.classList.remove('panel-open');
}
window.closeCourierPanel = closeCourierPanel;

$('closeCourierPanel').addEventListener('click', closeCourierPanel);
$('courierOverlay').addEventListener('click', closeCourierPanel);

/* ============ SAVE ============ */
$('saveCourierBtn').addEventListener('click', async function() {
  if (ROLE === 'customer') return;

  document.querySelectorAll('[id^="err_c_"]').forEach(function(el) { el.textContent = ''; });

  var valid = true;
  if (!$('c_courier').value) { $('err_c_courier').textContent = 'Required'; valid = false; }
  if (!$('c_amount').value.trim() || isNaN(parseFloat($('c_amount').value)) || parseFloat($('c_amount').value) < 0) {
    $('err_c_amount').textContent = 'Enter valid amount'; valid = false;
  }
  if (!$('c_date').value) { $('err_c_date').textContent = 'Required'; valid = false; }

  if (!valid) {
    $('courierSaveMsg').textContent = 'Please fix the highlighted fields.';
    showToast('Please fix the highlighted fields before saving.', 'warning');
    return;
  }

  $('courierSaveMsg').textContent = '';

  var K = COURIER_KEYS;
  var data = {};
  data[K.date] = $('c_date').value;
  data[K.courier] = $('c_courier').value;
  data[K.tracking] = $('c_tracking').value.trim();
  data[K.memoNo] = $('c_memoNo').value.trim();
  data[K.amount] = parseFloat($('c_amount').value).toString();
  data[K.notes] = $('c_notes').value.trim();

  try {
    if (editingCourierId) {
      var existing = COURIER.find(function(r) { return r._id === editingCourierId; });
      data[K.sr] = existing[K.sr];
      await window.updateCourier(editingCourierId, data);
      showToast('Courier charge #' + data[K.sr] + ' updated successfully', 'success');
    } else {
      var nextSr = COURIER.length > 0 ? Math.max.apply(null, COURIER.map(function(r) { return parseInt(r[K.sr]) || 0; })) + 1 : 1;
      data[K.sr] = nextSr.toString();
      await window.addCourier(data);
      showToast('Courier charge #' + nextSr + ' created successfully', 'success');
    }
    closeCourierPanel();
    await doFetchCourier();
    renderAll();
  } catch (err) {
    console.error(err);
    $('courierSaveMsg').textContent = 'Error saving. Try again.';
    showToast('Failed to save courier charge. Please try again.', 'error');
  }
});

/* ============ DELETE (staff only, hold 3s) ============ */
var deleteCourierTimer = null;
var deleteCourierProgress = 0;

function startDeleteCourierTimer() {
  if (!editingCourierId || ROLE !== 'staff') return;
  var btn = $('deleteCourierBtn');
  btn.classList.add('deleting');
  deleteCourierProgress = 0;

  deleteCourierTimer = setInterval(function() {
    deleteCourierProgress += 50;
    var pct = (deleteCourierProgress / 3000) * 100;
    btn.style.setProperty('--delete-progress', pct + '%');

    if (deleteCourierProgress >= 3000) {
      clearInterval(deleteCourierTimer);
      deleteCourierTimer = null;
      btn.classList.remove('deleting');
      doDeleteCourier();
    }
  }, 50);
}

function cancelDeleteCourierTimer() {
  if (deleteCourierTimer) {
    clearInterval(deleteCourierTimer);
    deleteCourierTimer = null;
  }
  var btn = $('deleteCourierBtn');
  btn.classList.remove('deleting');
  btn.style.setProperty('--delete-progress', '0%');
}

async function renumberCourierAfterDelete(deletedSr) {
  var K = COURIER_KEYS;
  var toUpdate = COURIER.filter(function(r) {
    return parseInt(r[K.sr]) > parseInt(deletedSr);
  }).sort(function(a, b) {
    return parseInt(a[K.sr]) - parseInt(b[K.sr]);
  });
  for (var i = 0; i < toUpdate.length; i++) {
    var r = toUpdate[i];
    var oldSr = r[K.sr];
    var newSr = (parseInt(oldSr) - 1).toString();
    var oldId = r._id;
    var newId = 'courier_' + newSr;

    var data = {};
    for (var k in r) { if (k !== '_id') data[k] = r[k]; }
    data[K.sr] = newSr;

    try {
      await window.addCourier(data, newId);
      await window.deleteCourier(oldId, oldSr);
    } catch (e) {
      console.error('Renumber failed for courier', oldId, '\u2192', newId, e);
    }
  }
}

async function doDeleteCourier() {
  if (!editingCourierId) return;
  var row = COURIER.find(function(r) { return r._id === editingCourierId; });
  var srNo = row ? row[COURIER_KEYS.sr] : '';

  try {
    await window.deleteCourier(editingCourierId, srNo);
    COURIER = COURIER.filter(function(r) { return r._id !== editingCourierId; });
    window.COURIER = COURIER;

    if (srNo) await renumberCourierAfterDelete(srNo);

    showToast('Courier charge deleted', 'success');
    closeCourierPanel();
    await doFetchCourier();
    renderAll();
  } catch (err) {
    console.error(err);
    showToast('Failed to delete courier charge', 'error');
  }
}

$('deleteCourierBtn').addEventListener('mousedown', startDeleteCourierTimer);
$('deleteCourierBtn').addEventListener('touchstart', startDeleteCourierTimer);
$('deleteCourierBtn').addEventListener('mouseup', cancelDeleteCourierTimer);
$('deleteCourierBtn').addEventListener('mouseleave', cancelDeleteCourierTimer);
$('deleteCourierBtn').addEventListener('touchend', cancelDeleteCourierTimer);

/* ============ FILTER WIRING + EXPOSE ============ */
$('filterCourierName').addEventListener('change', function() { window.currentPage = 1; renderAll(); });

window.COURIER = COURIER;
window.COURIER_KEYS = COURIER_KEYS;
window.doFetchCourier = doFetchCourier;
window.getFilteredCourier = getFilteredCourier;
window.renderCourierKPIs = renderCourierKPIs;
window.renderCourierTable = renderCourierTable;
window.renderCourierCards = renderCourierCards;
window.renderCourierPagination = renderCourierPagination;
