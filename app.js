// Kredensial Supabase
const SUPABASE_URL = 'https://lwwtypywbveqszwbbrxh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_1PFE4O0EfJTgHPqbPjjTdA_f4pFRMc1';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let allBillingRows = [];
let editingPlanId = null;
let activeDocumentStatus = null;
let selectedBillingMonth = getJakartaMonth();
let followsCurrentBillingMonth = true;
let planFormHasUnsavedChanges = false;

const BILLING_DOCUMENTS = [
  { key: 'utj_url', statusKey: 'utj_status', label: 'UTJ' },
  { key: 'dp_url', statusKey: 'dp_status', label: 'DP' },
  { key: 'pelunasan_po_url', statusKey: 'pelunasan_po_status', label: 'PELUNASAN/PO' },
  { key: 'rs_url', statusKey: 'rs_status', label: 'RS' },
  { key: 'inject_support_url', statusKey: 'inject_support_status', label: 'INJECT SUPPORT' },
  { key: 'sign_pjb_bast_url', statusKey: 'sign_pjb_bast_status', label: 'SIGN PJB BAST' },
  { key: 'bast_url', statusKey: 'bast_status', label: 'BAST' },
  { key: 'cetak_invoice_url', statusKey: 'cetak_invoice_status', label: 'CETAK INVOICE' },
  { key: 'penagihan_leasing_bank_url', statusKey: 'penagihan_leasing_bank_status', label: 'PENAGIHAN LEASING/BANK' },
  { key: 'ar_clear_url', statusKey: 'ar_clear_status', label: 'AR CLEAR' },
  { key: 'penyerahan_invoice_url', statusKey: 'penyerahan_invoice_status', label: 'PENYERAHAN INVOICE' }
];

const BILLING_REGIONS = ['Sorong', 'Ambon', 'Manokwari'];
const BILLING_REGION_COLORS = {
  Sorong: '#2563EB',
  Ambon: '#0F9D8A',
  Manokwari: '#8B5CF6',
  Lainnya: '#64748B'
};
let selectedBillingRegion = 'all';

// 1. Navigasi Antar Menu Sidebar
function switchView(viewName) {
  document.querySelectorAll('.view-section').forEach((el) => el.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach((btn) => btn.classList.remove('active'));

  const targetView = document.getElementById(`view-${viewName}`);
  const targetNav = document.querySelector(`.nav-item[data-view="${viewName}"]`);

  if (targetView) targetView.classList.add('active');
  if (targetNav) targetNav.classList.add('active');
}

// 2. Muat Data dari Supabase
async function loadBillingData() {
  const { data, error } = await supabaseClient
    .from('billing_monitoring')
    .select('*')
    .order('id', { ascending: true });

  if (error) {
    document.getElementById('billingTableBody').innerHTML =
      `<tr><td colspan="6" class="loading-cell">Gagal memuat data: ${escapeHtml(error.message)}</td></tr>`;
    document.getElementById('planBillingTableBody').innerHTML =
      `<tr><td colspan="9" class="loading-cell">Gagal memuat data: ${escapeHtml(error.message)}</td></tr>`;
    return;
  }

  allBillingRows = data || [];
  renderSelectedBillingMonth();
}

function getPlanRows() {
  return allBillingRows.filter((row) =>
    row.deal_status === 'PENDING' || row.deal_status === 'DEAL' || hasDealEvidence(row)
  );
}

function getRowBillingMonth(row) {
  return row.billing_month ? row.billing_month.slice(0, 7) : selectedBillingMonth;
}

function getSelectedPlanRows(rows = getPlanRows()) {
  return rows.filter((row) => getRowBillingMonth(row) === selectedBillingMonth);
}

function shiftBillingMonth(month, offset) {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber - 1 + offset, 1)).toISOString().slice(0, 7);
}

function formatBillingMonth(month, options = { month: 'long', year: 'numeric' }) {
  return new Intl.DateTimeFormat('id-ID', { ...options, timeZone: 'UTC' })
    .format(new Date(`${month}-01T00:00:00Z`));
}

function setBillingMonth(month, followCurrentMonth = month === getJakartaMonth()) {
  const parsedMonth = new Date(`${month}-01T00:00:00Z`);
  if (!/^\d{4}-\d{2}$/.test(month) || !Number.isFinite(parsedMonth.getTime())) {
    alert('Pilih periode Plan Billing yang valid.');
    return;
  }

  selectedBillingMonth = month;
  followsCurrentBillingMonth = followCurrentMonth;
  document.getElementById('dashboardBillingMonth').value = month;
  document.getElementById('planBillingMonth').value = month;
  document.getElementById('planBillingMonthLabel').textContent = formatBillingMonth(month);
  renderSelectedBillingMonth();
}

function refreshCurrentBillingMonth() {
  const currentMonth = getJakartaMonth();
  if (
    !followsCurrentBillingMonth ||
    currentMonth === selectedBillingMonth ||
    editingPlanId ||
    planFormHasUnsavedChanges
  ) return;

  setBillingMonth(currentMonth, true);
}

function renderSelectedBillingMonth() {
  const monthlyRows = getSelectedPlanRows();
  const selectedRows = getSelectedRegionRows(monthlyRows);
  updateSummaryCards(selectedRows);
  applyFilters();
  renderMatrixTable(selectedRows.filter(isDealRecord));
  renderPlanBillingTable(monthlyRows);
}

function getSelectedRegionRows(rows) {
  return selectedBillingRegion === 'all'
    ? rows
    : rows.filter((row) => row.order_region === selectedBillingRegion);
}

function setBillingRegion(region) {
  if (region !== 'all' && !BILLING_REGIONS.includes(region)) {
    alert('Pilih wilayah pemesanan yang valid.');
    return;
  }

  selectedBillingRegion = region;
  document.getElementById('dashboardBillingRegion').value = region;
  renderSelectedBillingMonth();
}

function isDealRecord(row) {
  return row.deal_status === 'DEAL' || (!row.deal_status && hasDealEvidence(row));
}

function hasDealEvidence(row) {
  return Boolean(
    String(row.contract_no || '').trim() ||
    BILLING_DOCUMENTS.some((document) =>
      row[document.key] || (row[document.statusKey] && row[document.statusKey] !== 'PENDING')
    )
  );
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function getRecordLabel(row) {
  return row.contract_no || row.sas_no || row.no_po || `Data #${row.id}`;
}

function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
}

function getJakartaDate() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getJakartaMonth() {
  return getJakartaDate().slice(0, 7);
}

function getDaysUntilJakartaDate(dateValue) {
  const [year, month, day] = dateValue.split('-').map(Number);
  const [todayYear, todayMonth, todayDay] = getJakartaDate().split('-').map(Number);
  const targetDay = Date.UTC(year, month - 1, day);
  const today = Date.UTC(todayYear, todayMonth - 1, todayDay);
  return Math.round((targetDay - today) / 86400000);
}

// 3. Hitung Kategori Kelengkapan Dokumen Billing
function getRowCategory(row) {
  const count = BILLING_DOCUMENTS.filter((document) => row[document.statusKey] === 'CONFIRMED').length;
  if (count === BILLING_DOCUMENTS.length) return 'complete';
  if (BILLING_DOCUMENTS.some((document) =>
    row[document.statusKey] === 'CONFIRMED' || row[document.statusKey] === 'IN_PROGRESS'
  )) return 'progress';
  return 'incomplete';
}

// 4. Update Ringkasan Plan Billing
function updateSummaryCards(rows) {
  const total = rows.length;
  const dealRows = rows.filter(isDealRecord);
  let complete = 0;
  let progress = 0;
  let incomplete = 0;

  dealRows.forEach((row) => {
    const cat = getRowCategory(row);
    if (cat === 'complete') complete++;
    else if (cat === 'progress') progress++;
    else incomplete++;
  });

  const pct = (val) => (dealRows.length === 0 ? 0 : Math.round((val / dealRows.length) * 100));

  document.getElementById('totalCount').textContent = total;
  document.getElementById('readyCount').textContent = complete;
  document.getElementById('progressCount').textContent = progress;
  document.getElementById('incompleteCount').textContent = incomplete;

  document.getElementById('readyPercent').textContent = `${pct(complete)}% dari deal`;
  document.getElementById('progressPercent').textContent = `${pct(progress)}% dari deal`;
  document.getElementById('incompletePercent').textContent = `${pct(incomplete)}% dari deal`;
  document.getElementById('notifBadgeCount').textContent = progress + incomplete;
  const amount = rows.reduce((sum, row) => sum + (Number(row.total_price_inc_ppn) || 0), 0);
  const unitQuantity = rows.reduce((sum, row) => sum + (Number(row.unit_quantity) || 0), 0);
  const actualAmount = rows.reduce((sum, row) => sum + (Number(row.actual_amount) || 0), 0);
  document.getElementById('totalPlanAmount').textContent = formatCurrency(amount);
  document.getElementById('totalPlanQuantity').textContent =
    `${new Intl.NumberFormat('id-ID').format(unitQuantity)} unit direncanakan bulan ini`;
  document.getElementById('totalActualAmount').textContent = formatCurrency(actualAmount);
  updatePlanAmountTrend(amount);
  renderMonthlyTrendChart();
}

function updatePlanAmountTrend(currentAmount) {
  const previousMonth = shiftBillingMonth(selectedBillingMonth, -1);
  const previousRows = getSelectedRegionRows(getPlanRows()
    .filter((row) => getRowBillingMonth(row) === previousMonth));
  const previousAmount = previousRows
    .reduce((sum, row) => sum + (Number(row.total_price_inc_ppn) || 0), 0);
  const trend = document.getElementById('planAmountTrend');
  trend.classList.remove('trend-up', 'trend-down', 'trend-neutral');

  if (previousRows.length === 0) {
    trend.textContent = 'Belum ada data bulan sebelumnya';
    trend.classList.add('trend-neutral');
    return;
  }
  if (currentAmount === previousAmount) {
    trend.textContent = `Sama dengan bulan lalu (${formatCurrency(previousAmount)})`;
    trend.classList.add('trend-neutral');
    return;
  }
  if (previousAmount === 0) {
    trend.textContent = currentAmount > 0
      ? `Naik dari ${formatCurrency(previousAmount)} bulan lalu`
      : `Turun dari ${formatCurrency(previousAmount)} bulan lalu`;
  } else {
    const change = Math.round(((currentAmount - previousAmount) / previousAmount) * 100);
    trend.textContent = `${change > 0 ? '↑ Naik' : '↓ Turun'} ${Math.abs(change)}% dari bulan lalu`;
  }
  trend.classList.add(currentAmount > previousAmount ? 'trend-up' : 'trend-down');
}

function formatCompactCurrency(value) {
  return `Rp${new Intl.NumberFormat('id-ID', {
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(value)}`;
}

function renderMonthlyTrendChart() {
  const container = document.getElementById('monthlyTrendChart');
  const legend = document.getElementById('monthlyTrendLegend');
  const monthlyRows = getPlanRows();
  const metrics = [
    { key: 'plan', label: 'Plan', field: 'total_price_inc_ppn' },
    { key: 'actual', label: 'Actual', field: 'actual_amount' }
  ];
  const regionNames = selectedBillingRegion === 'all'
    ? [...BILLING_REGIONS]
    : [selectedBillingRegion];
  if (selectedBillingRegion === 'all' && monthlyRows.some((row) => !BILLING_REGIONS.includes(row.order_region))) {
    regionNames.push('Lainnya');
  }
  const totalsByRegion = new Map(regionNames.map((region) => [region, new Map()]));
  monthlyRows.forEach((row) => {
    const region = BILLING_REGIONS.includes(row.order_region) ? row.order_region : 'Lainnya';
    const monthTotals = totalsByRegion.get(region);
    if (!monthTotals) return;
    const month = getRowBillingMonth(row);
    const amounts = monthTotals.get(month) || { plan: 0, actual: 0 };
    amounts.plan += Number(row.total_price_inc_ppn) || 0;
    amounts.actual += Number(row.actual_amount) || 0;
    monthTotals.set(month, amounts);
  });

  const series = regionNames.flatMap((region) => metrics.map((metric) => ({
    region,
    metric,
    points: Array.from({ length: 12 }, (_, index) => {
      const month = shiftBillingMonth(selectedBillingMonth, index - 11);
      return { month, amount: totalsByRegion.get(region).get(month)?.[metric.key] || 0 };
    })
  })));
  const maximum = Math.max(...series.flatMap((item) => item.points.map((point) => point.amount)));
  const chartDescription = selectedBillingRegion === 'all'
    ? 'Tren Plan dan Actual per wilayah'
    : `Tren Plan dan Actual wilayah ${selectedBillingRegion}`;
  document.getElementById('monthlyTrendDescription').textContent =
    `${chartDescription} selama 12 bulan hingga periode yang dipilih.`;
  if (maximum <= 0) {
    legend.innerHTML = '';
    container.innerHTML = '<p class="chart-empty">Belum ada nilai Plan Billing atau Actual Amount pada rentang 12 bulan ini.</p>';
    return;
  }

  const width = 760;
  const height = 270;
  const padding = { top: 16, right: 20, bottom: 46, left: 68 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const gridLines = Array.from({ length: 5 }, (_, index) => {
    const value = maximum * (4 - index) / 4;
    const y = padding.top + index * plotHeight / 4;
    return `
      <line class="trend-grid-line" x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" />
      <text class="trend-axis-label" x="${padding.left - 10}" y="${y + 4}" text-anchor="end">${escapeHtml(formatCompactCurrency(value))}</text>
    `;
  }).join('');
  const monthLabels = series[0].points.map((point, index) => {
    const x = padding.left + index * plotWidth / (series[0].points.length - 1);
    const anchor = index === 0 ? 'start' : index === series[0].points.length - 1 ? 'end' : 'middle';
    return `<text class="trend-month-label" x="${x}" y="${height - 16}" text-anchor="${anchor}">${escapeHtml(formatBillingMonth(point.month, { month: 'short' }))}</text>`;
  }).join('');
  const seriesMarkup = series.map((item) => {
    const color = BILLING_REGION_COLORS[item.region];
    const coordinates = item.points.map((point, index) => ({
      ...point,
      x: padding.left + index * plotWidth / (item.points.length - 1),
      y: padding.top + plotHeight - point.amount / maximum * plotHeight
    }));
    const line = coordinates.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ');
    const dataPoints = coordinates.map((point) =>
      `<circle class="trend-point" cx="${point.x}" cy="${point.y}" r="3.5" style="stroke:${color}"><title>${escapeHtml(item.region)} — ${item.metric.label} — ${escapeHtml(formatBillingMonth(point.month))}: ${escapeHtml(formatCurrency(point.amount))}</title></circle>`
    ).join('');
    const actualClass = item.metric.key === 'actual' ? ' trend-line-actual' : '';
    return `<path class="trend-line${actualClass}" d="${line}" style="stroke:${color}" />${dataPoints}`;
  }).join('');
  legend.innerHTML = regionNames.map((region) => {
    const regionSeries = series.filter((item) => item.region === region);
    const planPoints = regionSeries.find((item) => item.metric.key === 'plan').points;
    const actualPoints = regionSeries.find((item) => item.metric.key === 'actual').points;
    const planAmount = planPoints[planPoints.length - 1].amount;
    const actualAmount = actualPoints[actualPoints.length - 1].amount;
    const color = BILLING_REGION_COLORS[region];
    return `
      <div class="trend-region-legend" title="${escapeHtml(region)} — Plan ${escapeHtml(formatCurrency(planAmount))}; Actual ${escapeHtml(formatCurrency(actualAmount))}">
        <strong class="trend-region-name"><span style="background-color:${color}" aria-hidden="true"></span>${escapeHtml(region)}</strong>
        <span class="trend-region-value"><span class="trend-legend-swatch" style="--series-color:${color}" aria-hidden="true"></span><span>Plan</span><strong>${escapeHtml(formatCompactCurrency(planAmount))}</strong></span>
        <span class="trend-region-value"><span class="trend-legend-swatch trend-legend-swatch-actual" style="--series-color:${color}" aria-hidden="true"></span><span>Actual</span><strong>${escapeHtml(formatCompactCurrency(actualAmount))}</strong></span>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="monthly-trend-scroll">
      <svg class="monthly-trend-svg" viewBox="0 0 ${width} ${height}" role="img"
        aria-label="${escapeHtml(chartDescription)} selama 12 bulan hingga ${escapeHtml(formatBillingMonth(selectedBillingMonth))}">
        <title>${escapeHtml(chartDescription)}</title>
        ${gridLines}
        ${seriesMarkup}
        ${monthLabels}
      </svg>
    </div>
  `;
}

// 5. Filter & Pencarian Plan Billing
function filterByStatus(statusValue) {
  switchView('dashboard');
  document.getElementById('statusFilter').value = statusValue;
  applyFilters();
}

function applyFilters() {
  const keyword = document.getElementById('searchInput').value.toLowerCase().trim();
  const statusFilter = document.getElementById('statusFilter').value;

  const filtered = getSelectedRegionRows(getSelectedPlanRows()).filter((row) => {
    const matchText =
      [row.contract_no, row.sas_no, row.customer, row.customer_code, row.model, row.material_number, row.order_region]
        .some((value) => String(value || '').toLowerCase().includes(keyword));

    const cat = getRowCategory(row);
    const matchStatus = statusFilter === 'all' || (isDealRecord(row) && cat === statusFilter);

    return matchText && matchStatus;
  });

  renderDashboardTable(filtered);
}

// 6. Render Tabel Plan Billing di Dashboard
function renderDashboardTable(rows) {
  const tbody = document.getElementById('billingTableBody');
  tbody.innerHTML = '';

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="loading-cell">Belum ada Plan Billing yang sesuai. Tambahkan data melalui menu Plan Billing.</td></tr>`;
    return;
  }

  rows.forEach((row) => {
    const isDeal = isDealRecord(row);
    const cat = getRowCategory(row);
    const docs = BILLING_DOCUMENTS;
    const confirmedCount = docs.filter((doc) => row[doc.statusKey] === 'CONFIRMED').length;
    const categoryClass = cat === 'complete' ? 'pill-complete' : cat === 'progress' ? 'pill-progress' : 'pill-incomplete';
    const rowId = Number(row.id);
    const currentDealStatus = isDeal ? 'DEAL' : 'PENDING';
    const dealStatusCell = `<select class="form-control dashboard-status-select dashboard-status-${currentDealStatus.toLowerCase()}" aria-label="Status deal ${escapeHtml(row.customer || '')}"
        data-previous-status="${currentDealStatus}" onchange="handleDashboardStatusChange(this, ${rowId})">
        <option value="PENDING" ${currentDealStatus === 'PENDING' ? 'selected' : ''}>Menunggu Deal</option>
        <option value="DEAL" ${currentDealStatus === 'DEAL' ? 'selected' : ''}>Deal</option>
        <option value="NO_DEAL">Tidak Jadi Deal</option>
      </select>`;
    const documentStatusCell = isDeal
      ? `<span class="status-pill ${categoryClass} dashboard-document-count">${confirmedCount}/${docs.length} dikonfirmasi</span>`
      : '—';
    const detailItems = [
      ['Nomor Contract', row.contract_no],
      ['Nomor SAS', row.sas_no],
      ['Code Customer', row.customer_code],
      ['Pembayaran', row.payment_type === 'FINANCING' ? `Credit${row.term_of_payment ? ` | ${row.term_of_payment}` : ''}` : row.payment_type === 'CBD' ? 'Cash (CBD)' : null],
      ...(row.payment_type === 'FINANCING' ? [['Financing Company', row.financing_company]] : []),
      ['Term of Delivery (TOD)', row.term_of_delivery],
      ['Wilayah Pemesanan', row.order_region],
      ['Alokasi', row.alokasi_status],
      ['Mutasi', row.mutasi_status],
      ['Nomor Billing', row.billing_number],
      ['Actual Amount (pembayaran diterima)', formatCurrency(row.actual_amount)]
    ];
    const detailsCell = isDeal
      ? `<button type="button" class="dashboard-detail-toggle" data-deal-toggle="${rowId}"
          aria-expanded="false" aria-controls="deal-details-${rowId}" onclick="toggleDashboardDealDetails(${rowId})">
          Lihat detail <span class="dashboard-detail-caret" aria-hidden="true">▾</span>
        </button>`
      : '—';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(row.customer || '-')}</td>
      <td>${escapeHtml(row.model || '-')}<small class="table-subtext">${escapeHtml(row.material_number || '')}</small></td>
      <td>${row.total_price_inc_ppn != null ? formatCurrency(row.total_price_inc_ppn) : '-'}<small class="table-subtext">${Number(row.unit_quantity) || 0} unit</small></td>
      <td>${dealStatusCell}</td>
      <td>${documentStatusCell}</td>
      <td>${detailsCell}</td>
    `;
    tbody.appendChild(tr);

    if (isDeal) {
      const detailsRow = document.createElement('tr');
      detailsRow.id = `deal-details-${rowId}`;
      detailsRow.className = 'dashboard-deal-details-row';
      detailsRow.hidden = true;
      detailsRow.innerHTML = `<td colspan="6"><div class="dashboard-deal-details">${
        detailItems.map(([label, value]) => `
          <div class="dashboard-deal-detail-item">
            <span>${escapeHtml(label)}</span>
            <strong>${escapeHtml(value || '-')}</strong>
          </div>
        `).join('')
      }</div></td>`;
      tbody.appendChild(detailsRow);
    }
  });
}

function toggleDashboardDealDetails(rowId) {
  const detailsRow = document.getElementById(`deal-details-${rowId}`);
  const toggle = document.querySelector(`[data-deal-toggle="${rowId}"]`);
  if (!detailsRow || !toggle) return;

  detailsRow.hidden = !detailsRow.hidden;
  toggle.setAttribute('aria-expanded', String(!detailsRow.hidden));
}

function openDocumentStatusDialog(rowId, statusKey) {
  const row = allBillingRows.find((item) => Number(item.id) === Number(rowId));
  const billingDocument = BILLING_DOCUMENTS.find((item) => item.statusKey === statusKey);
  if (!row || !billingDocument) {
    alert('Data dokumen tidak ditemukan. Muat ulang halaman dan coba kembali.');
    return;
  }

  activeDocumentStatus = { rowId: row.id, statusKey: billingDocument.statusKey };
  document.getElementById('documentStatusTitle').textContent = `Status Dokumen ${billingDocument.label}`;
  document.getElementById('documentStatusDescription').textContent = `${row.customer || '-'} — ${getRecordLabel(row)}`;
  document.getElementById('documentStatusSelect').value = row[billingDocument.statusKey] || 'PENDING';
  document.getElementById('documentStatusFeedback').hidden = true;
  document.getElementById('documentStatusSaveButton').disabled = false;
  document.getElementById('documentStatusDialog').showModal();
  document.getElementById('documentStatusSelect').focus();
}

function closeDocumentStatusDialog() {
  document.getElementById('documentStatusDialog').close();
  activeDocumentStatus = null;
}

function showDocumentStatusFeedback(message, type = 'error') {
  const feedback = document.getElementById('documentStatusFeedback');
  feedback.textContent = message;
  feedback.dataset.type = type;
  feedback.hidden = false;
}

async function saveDocumentStatus() {
  const activeStatus = activeDocumentStatus;
  const row = allBillingRows.find((item) => Number(item.id) === Number(activeStatus?.rowId));
  const billingDocument = BILLING_DOCUMENTS.find((item) => item.statusKey === activeStatus?.statusKey);
  const nextStatus = document.getElementById('documentStatusSelect').value;
  if (!row || !billingDocument || !['PENDING', 'CONFIRMED', 'IN_PROGRESS'].includes(nextStatus)) {
    showDocumentStatusFeedback('Status dokumen tidak valid. Tutup lalu buka kembali dialog.');
    return;
  }

  const saveButton = document.getElementById('documentStatusSaveButton');
  saveButton.disabled = true;
  saveButton.textContent = 'Simpan...';
  let result;
  try {
    result = await supabaseClient
      .from('billing_monitoring')
      .update({ [billingDocument.statusKey]: nextStatus })
      .eq('id', row.id)
      .select('id');
  } catch (error) {
    showDocumentStatusFeedback(`Koneksi gagal saat memperbarui status dokumen: ${error.message}`);
    saveButton.disabled = false;
    saveButton.textContent = 'Simpan Status';
    return;
  }

  if (result.error || !result.data?.length) {
    showDocumentStatusFeedback(result.error
      ? `Gagal memperbarui status dokumen: ${result.error.message}`
      : 'Status dokumen tidak tersimpan. Periksa izin akses dan coba kembali.');
    saveButton.disabled = false;
    saveButton.textContent = 'Simpan Status';
    return;
  }

  row[billingDocument.statusKey] = nextStatus;
  activeDocumentStatus = null;
  document.getElementById('documentStatusDialog').close();
  renderSelectedBillingMonth();
}

function renderPlanBillingTable(rows) {
  const tbody = document.getElementById('planBillingTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="loading-cell">Belum ada data Plan Billing. Isi formulir di atas untuk menambahkan data.</td></tr>';
    return;
  }

  rows.forEach((row) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(row.customer || '-')}</td>
      <td>${escapeHtml(row.model || '-')}<small class="table-subtext">${escapeHtml(row.material_number || '')}</small></td>
      <td>${escapeHtml(row.term_of_delivery || '-')}</td>
      <td>${escapeHtml(row.order_region || '-')}</td>
      <td>${Number(row.unit_quantity) || 0}</td>
      <td>${row.total_price_inc_ppn != null ? formatCurrency(row.total_price_inc_ppn) : '-'}</td>
      <td>${formatCurrency(row.actual_amount)}</td>
      <td><span class="status-pill ${isDealRecord(row) ? 'pill-complete' : 'pill-pending'}">${isDealRecord(row) ? 'Deal' : 'Menunggu Deal'}</span></td>
      <td><button class="btn-detail" onclick="editPlanBilling(${Number(row.id)})">Edit</button></td>
    `;
    tbody.appendChild(tr);
  });
}

// 7. Render Tabel Matrix di Menu Data Monitoring
function renderMatrixTable(rows) {
  const tbody = document.getElementById('matrixTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  rows.forEach((row) => {
    const missingDocuments = BILLING_DOCUMENTS.filter((document) => row[document.statusKey] !== 'CONFIRMED');
    const hasPicEmail = Boolean(row.pic_email && row.pic_email !== '-');
    const daysUntilDue = row.clear_due_date ? getDaysUntilJakartaDate(row.clear_due_date) : null;
    const reminderStatus = !missingDocuments.length
      ? 'Dokumen lengkap — email otomatis tidak dikirim'
      : !hasPicEmail
        ? 'Email PIC belum diisi'
        : !row.clear_due_date
          ? 'Atur tenggat untuk mengaktifkan email otomatis'
          : row.clear_reminder_sent_for === row.clear_due_date
            ? 'Pengingat otomatis H-2 sudah terkirim'
            : daysUntilDue < 2
              ? 'H-2 sudah terlewat — tidak ada pengingat otomatis'
              : 'Email otomatis H-2 jika dokumen belum lengkap';
    const documentTags = BILLING_DOCUMENTS.map((document) => {
      const status = row[document.statusKey] || 'PENDING';
      const statusLabel = status === 'CONFIRMED'
        ? 'Sudah dikonfirmasi'
        : status === 'IN_PROGRESS' ? 'Dalam proses' : 'Belum dikonfirmasi';
      const statusClass = status === 'CONFIRMED'
        ? 'mini-ok'
        : status === 'IN_PROGRESS' ? 'mini-progress' : 'mini-miss';
      return `
        <button type="button" class="mini-tag ${statusClass}" data-document-status="${document.statusKey}"
          title="${escapeHtml(document.label)}: ${statusLabel}"
          aria-label="Ubah status ${escapeHtml(document.label)}: ${statusLabel}">${escapeHtml(document.label)}</button>
      `;
    }).join('');
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(getRecordLabel(row))}</strong></td>
      <td>${escapeHtml(row.customer || '-')}</td>
      <td>${escapeHtml(row.model || '-')}<small class="table-subtext">${escapeHtml(row.order_region || '-')}</small></td>
      <td><div class="matrix-document-list">${documentTags}</div></td>
      <td>
        <div class="reminder-cell">
          <div class="clear-deadline-editor">
            <input type="date" class="form-control deadline-date" data-clear-deadline
              value="${escapeHtml(row.clear_due_date || '')}" min="${getJakartaDate()}"
              aria-label="Tenggat clear ${escapeHtml(row.customer || '')}" />
            <button type="button" class="btn-detail" data-save-deadline>
              ${row.clear_due_date ? 'Perpanjang Tenggat' : 'Atur Tenggat'}
            </button>
          </div>
          <small class="deadline-feedback" data-deadline-feedback role="status"></small>
          <span class="reminder-status">${escapeHtml(reminderStatus)}</span>
        </div>
      </td>
    `;
    const deadlineButton = tr.querySelector('[data-save-deadline]');
    deadlineButton.addEventListener('click', () => {
      saveClearDeadline(row.id, tr.querySelector('[data-clear-deadline]'), deadlineButton);
    });
    tr.querySelectorAll('[data-document-status]').forEach((button) => {
      button.addEventListener('click', () => openDocumentStatusDialog(row.id, button.dataset.documentStatus));
    });
    tbody.appendChild(tr);
  });
}

async function saveClearDeadline(rowId, dateInput, saveButton) {
  const row = allBillingRows.find((item) => Number(item.id) === Number(rowId));
  const feedback = saveButton.closest('td').querySelector('[data-deadline-feedback]');
  const nextDate = dateInput.value;
  const parsedDate = new Date(`${nextDate}T00:00:00Z`);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(nextDate) &&
    Number.isFinite(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === nextDate;

  if (!row || !validDate || nextDate < getJakartaDate()) {
    feedback.textContent = 'Pilih tanggal tenggat hari ini atau setelahnya.';
    feedback.dataset.type = 'error';
    return;
  }
  if (row.clear_due_date && nextDate <= row.clear_due_date) {
    feedback.textContent = 'Tanggal perpanjangan harus setelah tenggat sebelumnya.';
    feedback.dataset.type = 'error';
    return;
  }

  saveButton.disabled = true;
  feedback.textContent = 'Menyimpan tenggat...';
  feedback.dataset.type = 'info';
  let result;
  try {
    result = await supabaseClient
      .from('billing_monitoring')
      .update({ clear_due_date: nextDate })
      .eq('id', row.id)
      .select('id');
  } catch (error) {
    feedback.textContent = `Koneksi gagal saat menyimpan tenggat: ${error.message}`;
    feedback.dataset.type = 'error';
    saveButton.disabled = false;
    return;
  }

  if (result.error || !result.data?.length) {
    feedback.textContent = result.error
      ? `Gagal menyimpan tenggat: ${result.error.message}`
      : 'Tenggat tidak tersimpan. Periksa izin akses dan coba kembali.';
    feedback.dataset.type = 'error';
    saveButton.disabled = false;
    return;
  }

  await loadBillingData();
}

// 8. Input dan Perubahan Data Deal
function updatePlanDealFields() {
  const isFinancing = document.getElementById('planPaymentType').value === 'FINANCING';
  const topInput = document.getElementById('planTop');
  const financingInput = document.getElementById('planFinancingCompany');
  const dealFieldIds = [
    'planSas',
    'planCustomerCode',
    'planPaymentType',
    'planTop',
    'planFinancingCompany',
    'planAlokasi',
    'planMutasi',
    'planBillingNumber'
  ];

  document.getElementById('planTopGroup').hidden = !isFinancing;
  document.getElementById('planFinancingGroup').hidden = !isFinancing;
  dealFieldIds.forEach((id) => {
    document.getElementById(id).disabled = false;
  });
  topInput.required = isFinancing;
  financingInput.required = isFinancing;
  if (!isFinancing) {
    topInput.value = '';
    financingInput.value = '';
  }
}

function updatePlanPricePreview() {
  const quantity = Number(document.getElementById('planQuantity').value);
  const unitPrice = Number(document.getElementById('planUnitPrice').value);
  const subtotal = Number.isFinite(quantity) && Number.isFinite(unitPrice) ? quantity * unitPrice : 0;
  const ppn = Math.round(subtotal * 0.11 * 100) / 100;
  const total = subtotal + ppn;
  document.getElementById('planSubtotal').textContent = formatCurrency(subtotal);
  document.getElementById('planPpnAmount').textContent = formatCurrency(ppn);
  document.getElementById('planTotalPrice').textContent = formatCurrency(total);
}

function showPlanFeedback(message, type = 'info') {
  const feedback = document.getElementById('planBillingFeedback');
  feedback.style.display = 'block';
  feedback.style.backgroundColor = type === 'success' ? '#DCFCE7' : type === 'error' ? '#FEE2E2' : '#FEF3C7';
  feedback.style.color = type === 'success' ? '#15803D' : type === 'error' ? '#B91C1C' : '#92400E';
  feedback.textContent = message;
}

function resetPlanBillingForm() {
  document.getElementById('planBillingForm').reset();
  document.getElementById('planBillingId').value = '';
  document.getElementById('planBillingMonth').disabled = false;
  document.getElementById('planBillingMonth').value = selectedBillingMonth;
  document.getElementById('planQuantity').value = '1';
  document.getElementById('planActualAmount').value = '0';
  document.getElementById('planSaveButton').textContent = 'Simpan Plan Billing';
  document.getElementById('planCancelEdit').hidden = true;
  editingPlanId = null;
  planFormHasUnsavedChanges = false;
  updatePlanDealFields();
  updatePlanPricePreview();
  refreshCurrentBillingMonth();
}

function editPlanBilling(rowId) {
  const row = allBillingRows.find((item) => Number(item.id) === Number(rowId));
  if (!row) return;

  editingPlanId = row.id;
  setBillingMonth(getRowBillingMonth(row), followsCurrentBillingMonth);
  document.getElementById('planBillingId').value = row.id;
  document.getElementById('planBillingMonth').disabled = true;
  document.getElementById('planCustomer').value = row.customer || '';
  document.getElementById('planModel').value = row.model || '';
  document.getElementById('planMaterialNumber').value = row.material_number || '';
  document.getElementById('planTod').value = row.term_of_delivery || '';
  document.getElementById('planRegion').value = row.order_region || '';
  document.getElementById('planQuantity').value = row.unit_quantity || 1;
  document.getElementById('planUnitPrice').value = row.unit_price_ex_ppn ?? row.unit_price_inc_ppn ?? '';
  document.getElementById('planActualAmount').value = row.actual_amount ?? 0;
  document.getElementById('planPicDept').value = row.pic_dept === '-' ? '' : row.pic_dept || '';
  document.getElementById('planPicEmail').value = row.pic_email === '-' ? '' : row.pic_email || '';
  document.getElementById('planContract').value = row.contract_no || '';
  document.getElementById('planSas').value = row.sas_no || '';
  document.getElementById('planCustomerCode').value = row.customer_code || '';
  document.getElementById('planPaymentType').value = row.payment_type || '';
  document.getElementById('planTop').value = row.payment_type === 'FINANCING' ? row.term_of_payment || '' : '';
  document.getElementById('planFinancingCompany').value = row.financing_company || '';
  document.getElementById('planAlokasi').value = row.alokasi_status || '';
  document.getElementById('planMutasi').value = row.mutasi_status || '';
  document.getElementById('planBillingNumber').value = row.billing_number || '';
  document.getElementById('planSaveButton').textContent = 'Simpan Perubahan';
  document.getElementById('planCancelEdit').hidden = false;
  updatePlanDealFields();
  updatePlanPricePreview();
  switchView('plan-billing');
  document.getElementById(isDealRecord(row) ? 'planContract' : 'planCustomer').focus();
}

async function savePlanBilling() {
  if (!editingPlanId && followsCurrentBillingMonth && selectedBillingMonth !== getJakartaMonth()) {
    setBillingMonth(getJakartaMonth(), true);
    showPlanFeedback('Bulan saat ini sudah berganti. Periode telah diperbarui; periksa kembali sebelum menyimpan.', 'info');
    return;
  }

  const form = document.getElementById('planBillingForm');
  if (!form.reportValidity()) return;

  const requiredTextFields = [
    'planCustomer',
    'planModel',
    'planMaterialNumber',
    'planTod',
    'planRegion'
  ];
  if (requiredTextFields.some((id) => !document.getElementById(id).value.trim())) {
    showPlanFeedback('Lengkapi semua kolom wajib dengan nilai yang valid.', 'error');
    return;
  }

  const quantity = Number(document.getElementById('planQuantity').value);
  const unitPrice = Number(document.getElementById('planUnitPrice').value);
  if (!Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(unitPrice) || unitPrice < 0) {
    showPlanFeedback('Jumlah unit dan harga per unit harus berupa angka yang valid.', 'error');
    return;
  }
  const actualAmount = Number(document.getElementById('planActualAmount').value);
  if (!Number.isFinite(actualAmount) || actualAmount < 0) {
    showPlanFeedback('Actual Amount harus berupa angka nol atau lebih.', 'error');
    return;
  }

  const subtotal = quantity * unitPrice;
  const unitPriceIncPpn = Math.round(unitPrice * 1.11 * 100) / 100;
  const totalPriceIncPpn = Math.round(subtotal * 1.11 * 100) / 100;
  const existingRow = editingPlanId
    ? allBillingRows.find((row) => Number(row.id) === Number(editingPlanId))
    : null;
  const contractNumber = document.getElementById('planContract').value.trim();
  const sasNumber = document.getElementById('planSas').value.trim();
  const customerCode = document.getElementById('planCustomerCode').value.trim();
  const paymentType = document.getElementById('planPaymentType').value;
  const top = document.getElementById('planTop').value.trim();
  const financingCompany = document.getElementById('planFinancingCompany').value;
  const alokasiStatus = document.getElementById('planAlokasi').value;
  const mutasiStatus = document.getElementById('planMutasi').value;
  const billingNumber = document.getElementById('planBillingNumber').value.trim();
  if (paymentType === 'FINANCING' && (!top || !financingCompany)) {
    showPlanFeedback('Lengkapi Rincian TOP dan Financing Company untuk pembayaran Credit.', 'error');
    return;
  }
  const planData = {
    no_po: existingRow?.no_po || `PLAN-${crypto.randomUUID()}`,
    ...Object.fromEntries(BILLING_DOCUMENTS.map((document) => [document.key, existingRow?.[document.key] || null])),
    ...Object.fromEntries(BILLING_DOCUMENTS.map((document) => [
      document.statusKey,
      existingRow?.[document.statusKey] || 'PENDING'
    ])),
    contract_no: contractNumber || null,
    sas_no: sasNumber || null,
    customer: document.getElementById('planCustomer').value.trim(),
    customer_code: customerCode || null,
    model: document.getElementById('planModel').value.trim(),
    material_number: document.getElementById('planMaterialNumber').value.trim(),
    payment_type: paymentType || null,
    term_of_payment: paymentType === 'CBD' ? 'CBD' : paymentType === 'FINANCING' ? top : null,
    financing_company: paymentType === 'FINANCING' ? financingCompany : null,
    term_of_delivery: document.getElementById('planTod').value.trim(),
    order_region: document.getElementById('planRegion').value,
    unit_quantity: quantity,
    unit_price_ex_ppn: unitPrice,
    unit_price_inc_ppn: unitPriceIncPpn,
    total_price_inc_ppn: totalPriceIncPpn,
    actual_amount: actualAmount,
    billing_month: existingRow
      ? existingRow.billing_month || `${getRowBillingMonth(existingRow)}-01`
      : `${selectedBillingMonth}-01`,
    alokasi_status: alokasiStatus || null,
    mutasi_status: mutasiStatus || null,
    billing_number: billingNumber || null,
    deal_status: existingRow?.deal_status || 'PENDING',
    pic_dept: document.getElementById('planPicDept').value.trim() || '-',
    pic_email: document.getElementById('planPicEmail').value.trim() || '-'
  };

  document.getElementById('planSaveButton').disabled = true;
  showPlanFeedback(editingPlanId ? 'Memperbarui Plan Billing...' : 'Menyimpan Plan Billing...', 'info');
  let result;
  try {
    result = editingPlanId
      ? await supabaseClient.from('billing_monitoring').update(planData).eq('id', editingPlanId)
      : await supabaseClient.from('billing_monitoring').insert([planData]);
  } catch (error) {
    document.getElementById('planSaveButton').disabled = false;
    showPlanFeedback(`Koneksi gagal saat menyimpan Plan Billing: ${error.message}`, 'error');
    return;
  }
  document.getElementById('planSaveButton').disabled = false;

  if (result.error) {
    showPlanFeedback(`Gagal menyimpan Plan Billing: ${result.error.message}`, 'error');
    return;
  }

  const message = editingPlanId ? 'Plan Billing berhasil diperbarui.' : 'Plan Billing berhasil ditambahkan.';
  resetPlanBillingForm();
  showPlanFeedback(message, 'success');
  await loadBillingData();
}

async function handleDashboardStatusChange(select, rowId) {
  const nextStatus = select.value;
  const previousStatus = select.dataset.previousStatus;
  select.classList.remove(`dashboard-status-${previousStatus.toLowerCase()}`);
  select.classList.add(`dashboard-status-${nextStatus.toLowerCase()}`);
  select.disabled = true;

  const succeeded = nextStatus === 'NO_DEAL'
    ? await deleteNoDeal(rowId)
    : ['PENDING', 'DEAL'].includes(nextStatus)
      ? await updateDashboardDealStatus(rowId, nextStatus)
      : false;

  if (!succeeded) {
    select.value = previousStatus;
    select.classList.remove(`dashboard-status-${nextStatus.toLowerCase()}`);
    select.classList.add(`dashboard-status-${previousStatus.toLowerCase()}`);
    select.disabled = false;
    return;
  }

  if (nextStatus !== 'NO_DEAL') select.dataset.previousStatus = nextStatus;
}

async function updateDashboardDealStatus(rowId, nextStatus) {
  const row = allBillingRows.find((item) => Number(item.id) === Number(rowId));
  if (!row) return false;
  const wasDeal = isDealRecord(row);

  let result;
  try {
    result = await supabaseClient
      .from('billing_monitoring')
      .update({ deal_status: nextStatus })
      .eq('id', row.id)
      .select('id');
  } catch (error) {
    alert(`Koneksi gagal saat mengubah status deal: ${error.message}`);
    return false;
  }

  if (result.error) {
    alert(`Gagal mengubah status deal: ${result.error.message}`);
    return false;
  }
  if (!result.data?.length) {
    alert('Status deal tidak berubah. Periksa izin akses dan coba kembali.');
    return false;
  }

  row.deal_status = nextStatus;
  await loadBillingData();
  if (nextStatus === 'DEAL' && !wasDeal) editPlanBilling(row.id);
  return true;
}

function getBillingDocStoragePath(publicUrl) {
  if (!publicUrl) return null;

  try {
    const parsedUrl = new URL(publicUrl);
    const projectOrigin = new URL(SUPABASE_URL).origin;
    const bucketPrefix = '/storage/v1/object/public/billing_docs/';
    if (parsedUrl.origin !== projectOrigin || !parsedUrl.pathname.includes(bucketPrefix)) return null;

    const encodedPath = parsedUrl.pathname.split(bucketPrefix)[1];
    return encodedPath.split('/').map((part) => decodeURIComponent(part)).join('/');
  } catch {
    return null;
  }
}

async function deleteNoDeal(rowId) {
  const row = allBillingRows.find((item) => Number(item.id) === Number(rowId));
  if (!row) return false;

  const confirmed = window.confirm(
    `Hapus pesanan ${row.customer || getRecordLabel(row)} karena dibatalkan/tidak jadi deal? Data dan dokumen terkait akan dihapus permanen.`
  );
  if (!confirmed) return false;

  let result;
  try {
    result = await supabaseClient.from('billing_monitoring').delete().eq('id', row.id).select('id');
  } catch (error) {
    alert(`Koneksi gagal saat menghapus data: ${error.message}`);
    return false;
  }
  if (result.error) {
    alert(`Gagal menghapus data: ${result.error.message}`);
    return false;
  }
  if (!result.data?.length) {
    alert('Data tidak terhapus. Data mungkin sudah berubah atau akun tidak memiliki izin hapus.');
    await loadBillingData();
    return false;
  }

  const documentUrls = BILLING_DOCUMENTS.map((document) => row[document.key]).filter(Boolean);
  const storagePaths = documentUrls.map(getBillingDocStoragePath).filter(Boolean);
  let storageError = null;
  if (storagePaths.length) {
    try {
      const result = await supabaseClient.storage.from('billing_docs').remove(storagePaths);
      storageError = result.error;
    } catch (error) {
      storageError = error;
    }
  }

  await loadBillingData();
  if (storageError || storagePaths.length !== documentUrls.length) {
    const reason = storageError?.message || 'sebagian URL dokumen tidak dikenali sebagai file di bucket billing_docs';
    alert(`Data pesanan sudah dihapus, tetapi sebagian file di Storage mungkin masih tersimpan: ${reason}`);
  }
  return true;
}

// 10. Export CSV
function exportToCSV() {
  const headers = [
    'Bulan Plan Billing', 'Contract', 'SAS', 'Customer', 'Code Customer', 'Model', 'Material Number',
    'Payment Type', 'TOP', 'Financing Company', 'TOD', 'Wilayah Pemesanan',
    'Alokasi', 'Mutasi', 'Nomor Billing', 'Jumlah Unit',
    'Harga per Unit (Ex. PPN)', 'PPN 11%', 'Harga per Unit (Inc. PPN)',
    'Total Plan (Inc. PPN)', 'Actual Amount (pembayaran diterima)',
    ...BILLING_DOCUMENTS.map((document) => `Status ${document.label}`),
    'Kategori/Deal'
  ];
  const csvRows = [headers.join(',')];

  getSelectedRegionRows(getSelectedPlanRows()).forEach((r) => {
    const cat = getRowCategory(r);
    const label = !isDealRecord(r)
      ? 'Menunggu Deal'
      : cat === 'complete' ? 'Sangat Lengkap' : cat === 'progress' ? 'Cukup Lengkap' : 'Belum Lengkap';
    csvRows.push([
      r.billing_month || `${getRowBillingMonth(r)}-01`,
      r.contract_no,
      r.sas_no || '',
      r.customer,
      r.customer_code,
      r.model,
      r.material_number,
      r.payment_type,
      r.term_of_payment,
      r.financing_company || '',
      r.term_of_delivery,
      r.order_region,
      r.alokasi_status,
      r.mutasi_status,
      r.billing_number,
      r.unit_quantity,
      r.unit_price_ex_ppn,
      Math.round(Number(r.unit_price_ex_ppn) * Number(r.unit_quantity) * 0.11 * 100) / 100,
      r.unit_price_inc_ppn,
      r.total_price_inc_ppn,
      r.actual_amount,
      ...BILLING_DOCUMENTS.map((document) => {
        const status = r[document.statusKey] || 'PENDING';
        return status === 'CONFIRMED' ? 'Sudah dikonfirmasi' : status === 'IN_PROGRESS' ? 'Dalam proses' : 'Belum dikonfirmasi';
      }),
      label
    ].map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','));
  });

  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  const regionSuffix = selectedBillingRegion === 'all' ? 'Semua_Wilayah' : selectedBillingRegion;
  link.download = `Laporan_Monitoring_Dokumen_${selectedBillingMonth}_${regionSuffix}.csv`;
  link.click();
}

// Inisialisasi Awal
const documentStatusDialog = document.getElementById('documentStatusDialog');
documentStatusDialog.addEventListener('click', (event) => {
  if (event.target === documentStatusDialog) closeDocumentStatusDialog();
});
document.getElementById('dashboardBillingMonth').value = selectedBillingMonth;
document.getElementById('dashboardBillingRegion').value = selectedBillingRegion;
document.getElementById('planBillingMonth').value = selectedBillingMonth;
document.getElementById('planBillingMonthLabel').textContent = formatBillingMonth(selectedBillingMonth);
document.getElementById('planBillingForm').addEventListener('input', () => {
  planFormHasUnsavedChanges = true;
});
document.getElementById('planBillingForm').addEventListener('change', () => {
  planFormHasUnsavedChanges = true;
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshCurrentBillingMonth();
});
window.setInterval(refreshCurrentBillingMonth, 60000);
updatePlanDealFields();
updatePlanPricePreview();
loadBillingData();