// Kredensial Supabase
const SUPABASE_URL = 'https://lwwtypywbveqszwbbrxh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_1PFE4O0EfJTgHPqbPjjTdA_f4pFRMc1';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let allBillingRows = [];
let allArInvoices = [];
let allArPayments = [];
let arLoadError = '';
let editingPlanId = null;
let activeDocumentStatus = null;
let activeArPaymentInvoiceId = null;
let activeArEditInvoiceId = null;
let selectedBillingMonth = getJakartaMonth();
let currentJakartaDate = getJakartaDate();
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
  await loadArData();
  renderSelectedBillingMonth();
  renderArMonitoring();
}

async function loadArData() {
  try {
    const [invoiceResult, paymentResult] = await Promise.all([
      supabaseClient.from('ar_invoices').select('*').order('invoice_date', { ascending: false }),
      supabaseClient.from('ar_payments').select('*').order('payment_date', { ascending: false })
    ]);

    if (invoiceResult.error || paymentResult.error) {
      arLoadError = invoiceResult.error?.message || paymentResult.error?.message || 'Data Monitoring AR gagal dimuat.';
      allArInvoices = [];
      allArPayments = [];
      return;
    }

    allArInvoices = invoiceResult.data || [];
    allArPayments = paymentResult.data || [];
    arLoadError = '';
  } catch (error) {
    arLoadError = `Koneksi gagal saat memuat Monitoring AR: ${error.message}`;
    allArInvoices = [];
    allArPayments = [];
  }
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

/**
 * Format string input nominal ke standar Indonesia (pemisah ribuan titik, desimal koma maks 2 digit).
 */
function formatNominalString(rawValue) {
  const cleaned = String(rawValue ?? '').replace(/[^\d,]/g, '');
  if (!cleaned) return '';

  const commaIndex = cleaned.indexOf(',');
  const hasComma = commaIndex !== -1;
  let intPart = hasComma ? cleaned.slice(0, commaIndex) : cleaned;
  const decimalPart = hasComma ? cleaned.slice(commaIndex + 1).replace(/,/g, '').slice(0, 2) : '';

  if (intPart.length > 1) {
    intPart = intPart.replace(/^0+/, '') || '0';
  } else if (!intPart && hasComma) {
    intPart = '0';
  }

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return hasComma ? `${formattedInt},${decimalPart}` : formattedInt;
}

/**
 * Format angka menjadi string nominal berpemisah ribuan untuk ditampilkan di input.
 */
function formatNominalValue(value) {
  if (value === null || value === undefined || value === '') return '';
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  const rounded = Math.round(num * 100) / 100;
  return formatNominalString(String(rounded).replace('.', ','));
}

/**
 * Mengubah string nominal berpemisah ribuan (misal "1.000.000.000,50") menjadi Number.
 */
function parseNominalInput(value) {
  const cleaned = String(value ?? '').trim().replace(/\./g, '').replace(',', '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Memasang auto-format pemisah ribuan saat pengguna mengetik di input nominal.
 */
function attachNominalInputFormatter(inputElement) {
  if (!inputElement) return;
  inputElement.addEventListener('input', () => {
    const raw = inputElement.value;
    const cursor = inputElement.selectionStart ?? raw.length;
    let meaningfulBefore = 0;
    let seenComma = false;
    for (let i = 0; i < cursor; i += 1) {
      const ch = raw[i];
      if (ch >= '0' && ch <= '9') {
        meaningfulBefore += 1;
      } else if (ch === ',' && !seenComma) {
        meaningfulBefore += 1;
        seenComma = true;
      }
    }

    const formatted = formatNominalString(raw);
    inputElement.value = formatted;

    if (document.activeElement === inputElement) {
      let newCursor = 0;
      let count = 0;
      while (newCursor < formatted.length && count < meaningfulBefore) {
        const ch = formatted[newCursor];
        if ((ch >= '0' && ch <= '9') || ch === ',') {
          count += 1;
        }
        newCursor += 1;
      }
      inputElement.setSelectionRange(newCursor, newCursor);
    }
  });
}

function formatArDate(dateValue) {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(`${dateValue}T00:00:00Z`));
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
  const actualAmount = allArInvoices
    .filter((invoice) => {
      if (invoice.invoice_date?.slice(0, 7) !== selectedBillingMonth) return false;
      const plan = allBillingRows.find((row) =>
        Number(row.id) === Number(invoice.billing_monitoring_id)
      );
      return plan && (
        selectedBillingRegion === 'all' || plan.order_region === selectedBillingRegion
      );
    })
    .reduce((sum, invoice) => sum + (Number(invoice.invoice_amount) || 0), 0);
  document.getElementById('totalPlanAmount').textContent = formatCurrency(amount);
  document.getElementById('totalActualAmount').textContent =
    arLoadError ? '—' : formatCurrency(actualAmount);
  updatePlanAmountTrend(amount);
  renderMonthlyTrendChart();
  renderTopCustomersChart();
  renderTopPaymentsChart(rows);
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
    { key: 'actual', label: 'Actual', field: 'invoice_amount' }
  ];
  const regionNames = selectedBillingRegion === 'all'
    ? [...BILLING_REGIONS]
    : [selectedBillingRegion];
  if (selectedBillingRegion === 'all' && allBillingRows.some((row) => !BILLING_REGIONS.includes(row.order_region))) {
    regionNames.push('Lainnya');
  }
  const totalsByRegion = new Map(regionNames.map((region) => [region, new Map()]));
  monthlyRows.forEach((row) => {
    const region = BILLING_REGIONS.includes(row.order_region) ? row.order_region : 'Lainnya';
    const monthTotals = totalsByRegion.get(region);
    if (!monthTotals) return;
    const month = getRowBillingMonth(row);
    const amounts = monthTotals.get(month) || { plan: 0, actual: 0, units: 0 };
    amounts.plan += Number(row.total_price_inc_ppn) || 0;
    amounts.units += Number(row.unit_quantity) || 0;
    monthTotals.set(month, amounts);
  });
  allArInvoices.forEach((invoice) => {
    const planRow = allBillingRows.find((row) => Number(row.id) === Number(invoice.billing_monitoring_id));
    if (!planRow || !invoice.invoice_date) return;
    const region = BILLING_REGIONS.includes(planRow.order_region) ? planRow.order_region : 'Lainnya';
    const monthTotals = totalsByRegion.get(region);
    if (!monthTotals) return;
    const month = invoice.invoice_date.slice(0, 7);
    const amounts = monthTotals.get(month) || { plan: 0, actual: 0, units: 0 };
    amounts.actual += Number(invoice.invoice_amount) || 0;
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
  const renderRegionLegend = () => regionNames.map((region) => {
    const regionSeries = series.filter((item) => item.region === region);
    const planPoints = regionSeries.find((item) => item.metric.key === 'plan').points;
    const actualPoints = regionSeries.find((item) => item.metric.key === 'actual').points;
    const planAmount = planPoints[planPoints.length - 1].amount;
    const actualAmount = actualPoints[actualPoints.length - 1].amount;
    const actualDisplay = arLoadError ? '—' : formatCompactCurrency(actualAmount);
    const unitQuantity = totalsByRegion.get(region).get(selectedBillingMonth)?.units || 0;
    const color = BILLING_REGION_COLORS[region];
    return `
      <div class="trend-region-legend" title="${escapeHtml(region)} — Plan ${escapeHtml(formatCurrency(planAmount))}; Actual ${arLoadError ? 'gagal dimuat' : escapeHtml(formatCurrency(actualAmount))}; Unit ${escapeHtml(String(unitQuantity))}">
        <strong class="trend-region-name"><span style="background-color:${color}" aria-hidden="true"></span>${escapeHtml(region)}</strong>
        <span class="trend-region-value"><span class="trend-legend-swatch" style="--series-color:${color}" aria-hidden="true"></span><span>Plan</span><strong>${escapeHtml(formatCompactCurrency(planAmount))}</strong></span>
        <span class="trend-region-value"><span class="trend-legend-swatch trend-legend-swatch-actual" style="--series-color:${color}" aria-hidden="true"></span><span>Actual</span><strong>${escapeHtml(actualDisplay)}</strong></span>
        <span class="trend-region-value"><span class="trend-region-unit-marker" aria-hidden="true"></span><span>Jumlah Unit</span><strong>${escapeHtml(new Intl.NumberFormat('id-ID').format(unitQuantity))} unit</strong></span>
      </div>
    `;
  }).join('');
  const maximum = Math.max(...series.flatMap((item) => item.points.map((point) => point.amount)));
  const chartDescription = selectedBillingRegion === 'all'
    ? 'Tren Plan dan Actual per wilayah'
    : `Tren Plan dan Actual wilayah ${selectedBillingRegion}`;
  document.getElementById('monthlyTrendDescription').textContent = arLoadError
    ? `${chartDescription} selama 12 bulan hingga periode yang dipilih. Data Actual AR gagal dimuat.`
    : `${chartDescription} selama 12 bulan hingga periode yang dipilih.`;
  if (maximum <= 0) {
    legend.innerHTML = renderRegionLegend();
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
    if (arLoadError && item.metric.key === 'actual') return '';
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
  legend.innerHTML = renderRegionLegend();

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

function renderTopCustomersChart() {
  const container = document.getElementById('topCustomersChart');
  const summaryEl = document.getElementById('topCustomersSummary');
  const descriptionEl = document.getElementById('topCustomersDescription');
  if (!container || !summaryEl || !descriptionEl) return;

  const selectedYear = selectedBillingMonth.slice(0, 4);
  const yearlyRows = getSelectedRegionRows(
    getPlanRows().filter((row) => getRowBillingMonth(row).slice(0, 4) === selectedYear)
  );

  const regionLabel = selectedBillingRegion === 'all'
    ? 'semua wilayah'
    : `wilayah ${selectedBillingRegion}`;
  descriptionEl.textContent =
    `10 customer dengan total pembelian terbesar dalam Tahun ${selectedYear} (${regionLabel}).`;

  const customerMap = new Map();
  yearlyRows.forEach((row) => {
    const rawName = String(row.customer || '').trim().replace(/\s+/g, ' ');
    const displayName = rawName || 'Tanpa Nama Customer';
    const key = displayName.toLowerCase();
    const amount = Number(row.total_price_inc_ppn) || 0;
    const units = Number(row.unit_quantity) || 0;

    const existing = customerMap.get(key) || {
      name: displayName,
      totalAmount: 0,
      totalUnits: 0,
      orderCount: 0
    };
    existing.totalAmount += amount;
    existing.totalUnits += units;
    existing.orderCount += 1;
    customerMap.set(key, existing);
  });

  const topCustomers = Array.from(customerMap.values())
    .filter((item) => item.totalAmount > 0)
    .sort((a, b) =>
      b.totalAmount - a.totalAmount ||
      b.totalUnits - a.totalUnits ||
      b.orderCount - a.orderCount ||
      a.name.localeCompare(b.name, 'id-ID')
    )
    .slice(0, 10);

  if (topCustomers.length === 0) {
    summaryEl.innerHTML = '';
    container.innerHTML = `<p class="chart-empty">Belum ada data pembelian customer pada tahun ${escapeHtml(selectedYear)} (${escapeHtml(regionLabel)}).</p>`;
    return;
  }

  const maxAmount = topCustomers[0].totalAmount;
  const topTotalAmount = topCustomers.reduce((sum, item) => sum + item.totalAmount, 0);
  const numberFormat = new Intl.NumberFormat('id-ID');

  summaryEl.innerHTML = `
    <span class="top-customers-badge">Top ${topCustomers.length} Customer</span>
    <span class="top-customers-total">Total: <strong>${escapeHtml(formatCurrency(topTotalAmount))}</strong></span>
  `;

  const barsMarkup = topCustomers.map((item, index) => {
    const rank = index + 1;
    const widthPct = Math.max((item.totalAmount / maxAmount) * 100, 2);
    const rankClass = rank <= 3 ? ` top-customer-rank-top top-customer-rank-${rank}` : '';
    const tooltipText = `${item.name} — Total Pembelian: ${formatCurrency(item.totalAmount)} (${numberFormat.format(item.orderCount)} pemesanan, ${numberFormat.format(item.totalUnits)} unit)`;

    return `
      <div class="top-customer-row" title="${escapeHtml(tooltipText)}">
        <span class="top-customer-rank${rankClass}">${rank}</span>
        <div class="top-customer-info">
          <span class="top-customer-name">${escapeHtml(item.name)}</span>
          <span class="top-customer-meta">${escapeHtml(numberFormat.format(item.orderCount))} pemesanan · ${escapeHtml(numberFormat.format(item.totalUnits))} unit</span>
        </div>
        <div class="top-customer-bar-wrap">
          <div class="top-customer-bar-track" role="progressbar" aria-valuenow="${Math.round(widthPct)}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(item.name)}: ${escapeHtml(formatCurrency(item.totalAmount))}">
            <div class="top-customer-bar-fill${rank === 1 ? ' is-leader' : ''}" style="width: ${widthPct.toFixed(2)}%"></div>
          </div>
          <span class="top-customer-amount">${escapeHtml(formatCurrency(item.totalAmount))}</span>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `<div class="top-customers-list" role="list" aria-label="Diagram batang 10 customer terbesar">${barsMarkup}</div>`;
}

function renderRankedBarRows(items, { maxValue, valueFormatter, metaFormatter, tooltipFormatter, ariaLabel }) {
  const rowsMarkup = items.map((item, index) => {
    const rank = index + 1;
    const widthPct = maxValue > 0 ? Math.max((item.barValue / maxValue) * 100, 2) : 0;
    const rankClass = rank <= 3 ? ` top-customer-rank-top top-customer-rank-${rank}` : '';
    const valueText = valueFormatter(item);
    const metaText = metaFormatter(item);
    const tooltipText = tooltipFormatter(item);

    return `
      <div class="top-customer-row" role="listitem" title="${escapeHtml(tooltipText)}">
        <span class="top-customer-rank${rankClass}">${rank}</span>
        <div class="top-customer-info">
          <span class="top-customer-name">${escapeHtml(item.label)}</span>
          <span class="top-customer-meta">${escapeHtml(metaText)}</span>
        </div>
        <div class="top-customer-bar-wrap">
          <div class="top-customer-bar-track" role="progressbar" aria-valuenow="${Math.round(widthPct)}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(item.label)}: ${escapeHtml(valueText)}">
            <div class="top-customer-bar-fill${rank === 1 ? ' is-leader' : ''}" style="width: ${widthPct.toFixed(2)}%"></div>
          </div>
          <span class="top-customer-amount top-customer-amount-compact">${escapeHtml(valueText)}</span>
        </div>
      </div>
    `;
  }).join('');

  return `<div class="top-customers-list" role="list" aria-label="${escapeHtml(ariaLabel)}">${rowsMarkup}</div>`;
}

function renderTopPaymentsChart(rows) {
  const container = document.getElementById('topPaymentsChart');
  const summaryEl = document.getElementById('topPaymentsSummary');
  const descriptionEl = document.getElementById('topPaymentsDescription');
  if (!container || !summaryEl || !descriptionEl) return;

  const regionLabel = selectedBillingRegion === 'all'
    ? 'semua wilayah'
    : `wilayah ${selectedBillingRegion}`;
  descriptionEl.textContent =
    `Metode payment (Cash/Credit) & perusahaan payment terbanyak pada ${formatBillingMonth(selectedBillingMonth)} (${regionLabel}).`;

  const methodLabels = {
    CBD: 'Cash (CBD)',
    FINANCING: 'Credit (Financing)'
  };

  const methodMap = new Map();
  const companyMap = new Map();
  let totalPaymentCount = 0;

  rows.forEach((row) => {
    const rawType = String(row.payment_type || '').trim().toUpperCase();
    const amount = Number(row.total_price_inc_ppn) || 0;

    if (rawType) {
      totalPaymentCount += 1;
      const label = methodLabels[rawType] || rawType;
      const existing = methodMap.get(rawType) || { label, count: 0, totalAmount: 0 };
      existing.count += 1;
      existing.totalAmount += amount;
      methodMap.set(rawType, existing);
    }

    const rawCompany = String(row.financing_company || '').trim();
    if (rawCompany) {
      const key = rawCompany.toUpperCase();
      const existingCompany = companyMap.get(key) || { label: rawCompany, count: 0, totalAmount: 0 };
      existingCompany.count += 1;
      existingCompany.totalAmount += amount;
      companyMap.set(key, existingCompany);
    }
  });

  const topMethods = Array.from(methodMap.values())
    .sort((a, b) => b.count - a.count || b.totalAmount - a.totalAmount || a.label.localeCompare(b.label, 'id-ID'))
    .map((item) => ({ ...item, barValue: item.count }));

  const topCompanies = Array.from(companyMap.values())
    .sort((a, b) => b.count - a.count || b.totalAmount - a.totalAmount || a.label.localeCompare(b.label, 'id-ID'))
    .slice(0, 10)
    .map((item) => ({ ...item, barValue: item.count }));

  if (topMethods.length === 0 && topCompanies.length === 0) {
    summaryEl.innerHTML = '';
    container.innerHTML = '<p class="chart-empty">Belum ada data metode payment pada periode dan wilayah ini.</p>';
    return;
  }

  const numberFormat = new Intl.NumberFormat('id-ID');
  summaryEl.innerHTML = `
    <span class="top-customers-badge">${escapeHtml(numberFormat.format(totalPaymentCount))} Transaksi</span>
    <span class="top-customers-total">Leasing/Bank: <strong>${escapeHtml(numberFormat.format(topCompanies.length))}</strong></span>
  `;

  const methodSection = topMethods.length > 0
    ? renderRankedBarRows(topMethods, {
        maxValue: topMethods[0].count,
        valueFormatter: (item) => `${numberFormat.format(item.count)}x`,
        metaFormatter: (item) => {
          const pct = totalPaymentCount > 0 ? Math.round((item.count / totalPaymentCount) * 100) : 0;
          return `${pct}% transaksi · ${formatCompactCurrency(item.totalAmount)}`;
        },
        tooltipFormatter: (item) => `${item.label} — ${numberFormat.format(item.count)} transaksi (${formatCurrency(item.totalAmount)})`,
        ariaLabel: 'Diagram batang metode payment terbanyak'
      })
    : '<p class="chart-empty chart-empty-compact">Belum ada data metode payment (Cash/Credit).</p>';

  const companySection = topCompanies.length > 0
    ? renderRankedBarRows(topCompanies, {
        maxValue: topCompanies[0].count,
        valueFormatter: (item) => `${numberFormat.format(item.count)}x`,
        metaFormatter: (item) => `${numberFormat.format(item.count)} pembiayaan · ${formatCompactCurrency(item.totalAmount)}`,
        tooltipFormatter: (item) => `${item.label} — ${numberFormat.format(item.count)} transaksi (${formatCurrency(item.totalAmount)})`,
        ariaLabel: 'Diagram batang perusahaan payment terbanyak'
      })
    : '<p class="chart-empty chart-empty-compact">Belum ada data perusahaan payment (Credit/Financing) pada periode ini.</p>';

  container.innerHTML = `
    <div class="payment-insight-sections">
      <div class="payment-insight-group">
        <h3 class="payment-insight-heading">Metode Payment (Cash / Credit)</h3>
        ${methodSection}
      </div>
      <div class="payment-insight-group">
        <h3 class="payment-insight-heading">Top Perusahaan Payment (Financing / Bank)</h3>
        ${companySection}
      </div>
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
      ['Nomor Billing lama (belum dimigrasi)', row.billing_number],
      ['Actual Amount lama (tidak masuk Monitoring AR)', formatCurrency(row.actual_amount)]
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
      <td>${getPlanInvoiceCount(row.id)} / ${Number(row.unit_quantity) || 0} unit</td>
      <td><span class="status-pill ${isDealRecord(row) ? 'pill-complete' : 'pill-pending'}">${isDealRecord(row) ? 'Deal' : 'Menunggu Deal'}</span></td>
      <td><button class="btn-detail" onclick="editPlanBilling(${Number(row.id)})">Edit</button></td>
    `;
    tbody.appendChild(tr);
  });
}

function getPlanInvoiceCount(planId) {
  return allArInvoices.filter((invoice) =>
    Number(invoice.billing_monitoring_id) === Number(planId)
  ).length;
}

function getNextArUnitNumber(planId, quantity) {
  const invoicedUnits = new Set(allArInvoices
    .filter((invoice) => Number(invoice.billing_monitoring_id) === Number(planId))
    .map((invoice) => Number(invoice.unit_number)));
  for (let unitNumber = 1; unitNumber <= quantity; unitNumber++) {
    if (!invoicedUnits.has(unitNumber)) return unitNumber;
  }
  return null;
}

function getArPaymentTotal(invoiceId) {
  return allArPayments
    .filter((payment) => Number(payment.invoice_id) === Number(invoiceId))
    .reduce((sum, payment) => sum + Math.round((Number(payment.amount) || 0) * 100), 0) / 100;
}

function getArOutstanding(invoice) {
  const invoiceCents = Math.round((Number(invoice.invoice_amount) || 0) * 100);
  const paidCents = Math.round(getArPaymentTotal(invoice.id) * 100);
  return Math.max(0, invoiceCents - paidCents) / 100;
}

function getArAgeDays(invoiceDate) {
  const [year, month, day] = invoiceDate.split('-').map(Number);
  const [todayYear, todayMonth, todayDay] = getJakartaDate().split('-').map(Number);
  const invoiceDay = Date.UTC(year, month - 1, day);
  const today = Date.UTC(todayYear, todayMonth - 1, todayDay);
  return Math.max(1, Math.floor((today - invoiceDay) / 86400000) + 1);
}

function getArAgingLabel(days) {
  if (days <= 30) return '1–30 Hari';
  if (days <= 60) return '31–60 Hari';
  if (days <= 90) return '61–90 Hari';
  return '>90 Hari';
}

function populateArPlanSelect() {
  const select = document.getElementById('arPlanSelect');
  if (!select) return;
  const selectedPlanId = select.value;
  select.replaceChildren(new Option('Pilih Plan Billing', ''));

  allBillingRows
    .filter((row) => row.deal_status !== 'NO_DEAL')
    .forEach((row) => {
      const quantity = Number(row.unit_quantity) || 0;
      const invoiceCount = getPlanInvoiceCount(row.id);
      if (quantity <= invoiceCount) return;
      const refLabel = row.contract_no
        ? ` · ${row.contract_no}`
        : row.sas_no
          ? ` · ${row.sas_no}`
          : '';
      const option = new Option(
        `${row.customer || 'Tanpa Customer'} — ${row.model || 'Tanpa Model'}${refLabel} (${invoiceCount}/${quantity} unit ditagih)`,
        String(row.id)
      );
      select.add(option);
    });

  if ([...select.options].some((option) => option.value === selectedPlanId)) {
    select.value = selectedPlanId;
  }
  updateArInvoicePreview();
}

function updateArInvoicePreview() {
  const planId = Number(document.getElementById('arPlanSelect').value);
  const row = allBillingRows.find((item) => Number(item.id) === planId);
  const unitLabel = document.getElementById('arInvoiceUnitLabel');
  const amountInput = document.getElementById('arInvoiceAmount');
  if (!row) {
    unitLabel.textContent = 'Pilih Plan Billing terlebih dahulu';
    amountInput.value = '';
    return;
  }

  const quantity = Number(row.unit_quantity) || 0;
  const unitNumber = getNextArUnitNumber(row.id, quantity);
  if (!unitNumber) {
    unitLabel.textContent = 'Semua unit pada Plan Billing ini sudah memiliki invoice';
    amountInput.value = '';
    return;
  }

  unitLabel.textContent = `Unit ${unitNumber} dari ${quantity}`;
  const unitAmount = Number(row.unit_price_inc_ppn) ||
    (Number(row.total_price_inc_ppn) || 0) / quantity;
  amountInput.value = unitAmount > 0 ? formatNominalValue(unitAmount) : '';
}

function renderArMonitoring({ preserveForm = false } = {}) {
  const feedback = document.getElementById('arLoadFeedback');
  const tbody = document.getElementById('arInvoiceTableBody');
  if (!feedback || !tbody) return;

  if (!preserveForm) populateArPlanSelect();
  feedback.hidden = !arLoadError;
  feedback.classList.toggle('ar-feedback-error', Boolean(arLoadError));
  feedback.textContent = arLoadError
    ? `Monitoring AR gagal dimuat. Pastikan monitoring AR.sql sudah dijalankan dan akses Supabase diizinkan. Detail: ${arLoadError}`
    : '';

  if (arLoadError) {
    ['arOutstandingTotal', 'arAge0to30', 'arAge31to60', 'arAge61to90', 'arAgeOver90']
      .forEach((id) => { document.getElementById(id).textContent = '—'; });
    tbody.innerHTML = `<tr><td colspan="8" class="loading-cell">Gagal memuat data Monitoring AR: ${escapeHtml(arLoadError)}</td></tr>`;
    return;
  }

  const totals = {
    outstanding: 0,
    '1–30 Hari': 0,
    '31–60 Hari': 0,
    '61–90 Hari': 0,
    '>90 Hari': 0
  };
  allArInvoices.forEach((invoice) => {
    const outstanding = getArOutstanding(invoice);
    if (outstanding <= 0) return;
    const ageLabel = getArAgingLabel(getArAgeDays(invoice.invoice_date));
    totals.outstanding += outstanding;
    totals[ageLabel] += outstanding;
  });
  document.getElementById('arOutstandingTotal').textContent = formatCurrency(totals.outstanding);
  document.getElementById('arAge0to30').textContent = formatCurrency(totals['1–30 Hari']);
  document.getElementById('arAge31to60').textContent = formatCurrency(totals['31–60 Hari']);
  document.getElementById('arAge61to90').textContent = formatCurrency(totals['61–90 Hari']);
  document.getElementById('arAgeOver90').textContent = formatCurrency(totals['>90 Hari']);

  if (allArInvoices.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="loading-cell">Belum ada invoice AR. Catat invoice per unit setelah nomor billing terbit.</td></tr>';
    return;
  }

  tbody.innerHTML = allArInvoices.map((invoice) => {
    const plan = allBillingRows.find((row) => Number(row.id) === Number(invoice.billing_monitoring_id));
    const paidAmount = getArPaymentTotal(invoice.id);
    const outstanding = getArOutstanding(invoice);
    const ageDays = getArAgeDays(invoice.invoice_date);
    const ageLabel = outstanding > 0 ? `${ageDays} Hari` : 'Lunas';
    const agePillClass = outstanding <= 0
      ? 'pill-complete'
      : ageDays > 30
        ? 'pill-incomplete'
        : 'pill-pending';
    const invoicePayments = allArPayments
      .filter((payment) => Number(payment.invoice_id) === Number(invoice.id))
      .sort((left, right) => right.payment_date.localeCompare(left.payment_date));
    const paymentHistory = invoicePayments.slice(0, 2).map((payment) =>
      `${formatArDate(payment.payment_date)}: ${formatCurrency(payment.amount)}`
    );
    if (invoicePayments.length > paymentHistory.length) {
      paymentHistory.push(`+${invoicePayments.length - paymentHistory.length} pembayaran lainnya`);
    }
    return `
      <tr data-ar-invoice-id="${Number(invoice.id)}">
        <td>${escapeHtml(invoice.billing_number)}</td>
        <td>${escapeHtml(plan?.customer || 'Plan tidak ditemukan')}<small class="table-subtext">${escapeHtml(plan?.model || '')} — Unit ${Number(invoice.unit_number)}</small></td>
        <td>${escapeHtml(formatArDate(invoice.invoice_date))}</td>
        <td>${formatCurrency(invoice.invoice_amount)}</td>
        <td>${formatCurrency(paidAmount)}${paymentHistory.length ? `<small class="table-subtext">${paymentHistory.map(escapeHtml).join('<br>')}</small>` : ''}</td>
        <td>${formatCurrency(outstanding)}</td>
        <td><span class="status-pill ${agePillClass}">${escapeHtml(ageLabel)}</span></td>
        <td>
          <div class="action-group ar-row-actions">
            <button type="button" class="btn-detail" ${outstanding <= 0 ? 'disabled' : ''} onclick="openArPaymentDialog(${Number(invoice.id)})">${outstanding > 0 ? 'Catat Pembayaran' : 'Lunas'}</button>
            <button type="button" class="btn-detail" onclick="openArEditDialog(${Number(invoice.id)})">Edit</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function showArInvoiceFeedback(message, type = 'info') {
  const feedback = document.getElementById('arInvoiceFeedback');
  feedback.style.display = 'block';
  feedback.style.backgroundColor = type === 'success' ? '#DCFCE7' : type === 'error' ? '#FEE2E2' : '#FEF3C7';
  feedback.style.color = type === 'success' ? '#15803D' : type === 'error' ? '#B91C1C' : '#92400E';
  feedback.textContent = message;
  feedback.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function saveArInvoice() {
  const form = document.getElementById('arInvoiceForm');
  if (!form.reportValidity()) {
    showArInvoiceFeedback('Lengkapi Plan Billing, nomor billing, tanggal terbit, dan nominal invoice.', 'error');
    return;
  }
  if (arLoadError) {
    showArInvoiceFeedback(`Data Monitoring AR belum dapat dimuat: ${arLoadError}`, 'error');
    return;
  }

  const planId = Number(document.getElementById('arPlanSelect').value);
  const plan = allBillingRows.find((row) => Number(row.id) === planId);
  const billingNumber = document.getElementById('arInvoiceNumber').value.trim();
  const invoiceDate = document.getElementById('arInvoiceDate').value;
  const invoiceAmount = parseNominalInput(document.getElementById('arInvoiceAmount').value);
  if (!plan || plan.deal_status === 'NO_DEAL') {
    showArInvoiceFeedback('Pilih Plan Billing yang masih aktif.', 'error');
    return;
  }
  if (!billingNumber || !invoiceDate || invoiceDate > getJakartaDate() || !Number.isFinite(invoiceAmount) ||
    invoiceAmount <= 0 || Math.round(invoiceAmount * 100) / 100 !== invoiceAmount) {
    showArInvoiceFeedback('Nomor billing, tanggal invoice (tidak boleh di masa depan), dan nominal harus valid (maksimal dua angka desimal).', 'error');
    return;
  }

  const normalizedBillingNumber = billingNumber.toLocaleLowerCase();
  if (allArInvoices.some((invoice) => String(invoice.billing_number || '').trim().toLocaleLowerCase() === normalizedBillingNumber)) {
    showArInvoiceFeedback(`Nomor billing "${billingNumber}" sudah digunakan pada Monitoring AR. Gunakan nomor billing yang berbeda.`, 'error');
    return;
  }
  if (allBillingRows.some((row) => String(row.billing_number || '').trim().toLocaleLowerCase() === normalizedBillingNumber)) {
    showArInvoiceFeedback(`Nomor billing "${billingNumber}" sudah tercatat pada data Plan Billing lama. Gunakan nomor billing yang berbeda.`, 'error');
    return;
  }

  const unitNumber = getNextArUnitNumber(plan.id, Number(plan.unit_quantity) || 0);
  if (!unitNumber) {
    showArInvoiceFeedback('Semua unit pada Plan Billing ini sudah memiliki invoice.', 'error');
    return;
  }

  const saveButton = document.getElementById('arInvoiceSaveButton');
  saveButton.disabled = true;
  saveButton.textContent = 'Menyimpan...';
  showArInvoiceFeedback('Sedang menyimpan invoice...', 'info');
  let result;
  try {
    result = await supabaseClient.rpc('record_ar_invoice', {
      p_billing_monitoring_id: plan.id,
      p_billing_number: billingNumber,
      p_invoice_date: invoiceDate,
      p_invoice_amount: invoiceAmount
    });
  } catch (error) {
    saveButton.disabled = false;
    saveButton.textContent = 'Simpan Invoice';
    showArInvoiceFeedback(`Koneksi gagal saat menyimpan invoice: ${error.message}`, 'error');
    return;
  }
  saveButton.disabled = false;
  saveButton.textContent = 'Simpan Invoice';
  if (result.error) {
    const isDuplicateBilling =
      result.error.code === '23505' ||
      String(result.error.message || '').includes('ar_invoices_billing_number_ci_key');
    showArInvoiceFeedback(
      isDuplicateBilling
        ? `Nomor billing "${billingNumber}" sudah digunakan pada Monitoring AR. Gunakan nomor billing yang berbeda.`
        : `Gagal menyimpan invoice: ${result.error.message}`,
      'error'
    );
    return;
  }
  const savedInvoice = Array.isArray(result.data) ? result.data[0] : result.data;

  document.getElementById('arInvoiceForm').reset();
  document.getElementById('arInvoiceDate').value = getJakartaDate();
  document.getElementById('arInvoiceDate').max = getJakartaDate();
  await loadArData();
  renderSelectedBillingMonth();
  renderArMonitoring();
  if (arLoadError) {
    showArInvoiceFeedback(`Invoice tersimpan, tetapi daftar AR gagal dimuat. Muat ulang halaman untuk memastikan hasilnya. Detail: ${arLoadError}`, 'info');
    return;
  }

  const savedInvoiceId = Number(savedInvoice?.invoice_id ?? savedInvoice?.id);
  const savedInvoiceRecord = allArInvoices.find((invoice) =>
    (savedInvoiceId && Number(invoice.id) === savedInvoiceId) ||
    invoice.billing_number.trim().toLocaleLowerCase() === billingNumber.toLocaleLowerCase()
  );
  if (!savedInvoiceRecord) {
    showArInvoiceFeedback(
      'Invoice berhasil disimpan, tetapi aplikasi tidak dapat membacanya kembali. Periksa policy SELECT/RLS pada tabel AR dengan menjalankan ulang monitoring AR.sql. Jangan simpan ulang invoice ini.',
      'error'
    );
    return;
  }

  showArInvoiceFeedback(`Invoice ${billingNumber} untuk unit ${savedInvoiceRecord.unit_number} berhasil dicatat.`, 'success');
  document.querySelector(`[data-ar-invoice-id="${Number(savedInvoiceRecord.id)}"]`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function openArPaymentDialog(invoiceId) {
  const invoice = allArInvoices.find((item) => Number(item.id) === Number(invoiceId));
  if (!invoice) {
    alert('Invoice AR tidak ditemukan. Muat ulang data dan coba kembali.');
    return;
  }
  const outstanding = getArOutstanding(invoice);
  if (outstanding <= 0) return;

  activeArPaymentInvoiceId = invoice.id;
  document.getElementById('arPaymentForm').reset();
  document.getElementById('arPaymentDate').value = getJakartaDate();
  document.getElementById('arPaymentDate').min = invoice.invoice_date;
  document.getElementById('arPaymentDate').max = getJakartaDate();
  document.getElementById('arPaymentDescription').textContent =
    `Nomor billing ${invoice.billing_number} — sisa piutang ${formatCurrency(outstanding)}.`;
  document.getElementById('arPaymentFeedback').hidden = true;
  document.getElementById('arPaymentDialog').showModal();
}

function closeArPaymentDialog() {
  document.getElementById('arPaymentDialog').close();
  activeArPaymentInvoiceId = null;
}

async function saveArPayment() {
  const form = document.getElementById('arPaymentForm');
  if (!form.reportValidity()) return;
  const invoice = allArInvoices.find((item) => Number(item.id) === Number(activeArPaymentInvoiceId));
  if (!invoice) {
    document.getElementById('arPaymentFeedback').textContent = 'Invoice AR tidak ditemukan. Muat ulang data dan coba kembali.';
    document.getElementById('arPaymentFeedback').hidden = false;
    return;
  }

  const paymentDate = document.getElementById('arPaymentDate').value;
  const amount = parseNominalInput(document.getElementById('arPaymentAmount').value);
  if (!paymentDate || paymentDate < invoice.invoice_date || paymentDate > getJakartaDate() || !Number.isFinite(amount) || amount <= 0 ||
    Math.round(amount * 100) / 100 !== amount || amount > getArOutstanding(invoice)) {
    const feedback = document.getElementById('arPaymentFeedback');
    feedback.textContent = `Tanggal pembayaran harus valid. Nominal tidak boleh melebihi sisa ${formatCurrency(getArOutstanding(invoice))}.`;
    feedback.hidden = false;
    return;
  }

  const saveButton = document.getElementById('arPaymentSaveButton');
  const feedback = document.getElementById('arPaymentFeedback');
  saveButton.disabled = true;
  let result;
  try {
    result = await supabaseClient.rpc('record_ar_payment', {
      p_invoice_id: invoice.id,
      p_payment_date: paymentDate,
      p_amount: amount,
      p_notes: document.getElementById('arPaymentNotes').value.trim() || null
    });
  } catch (error) {
    saveButton.disabled = false;
    feedback.textContent = `Koneksi gagal saat menyimpan pembayaran: ${error.message}`;
    feedback.hidden = false;
    return;
  }
  saveButton.disabled = false;
  if (result.error) {
    feedback.textContent = `Gagal menyimpan pembayaran: ${result.error.message}`;
    feedback.hidden = false;
    return;
  }

  closeArPaymentDialog();
  await loadArData();
  renderSelectedBillingMonth();
  renderArMonitoring();
}

function isMissingRpcError(error, functionName) {
  const message = String(error?.message || '');
  return error?.code === 'PGRST202' ||
    (message.includes(functionName) && message.toLowerCase().includes('could not find'));
}

function openArEditDialog(invoiceId) {
  const invoice = allArInvoices.find((item) => Number(item.id) === Number(invoiceId));
  if (!invoice) {
    alert('Invoice AR tidak ditemukan. Muat ulang data dan coba kembali.');
    return;
  }
  const plan = allBillingRows.find((row) => Number(row.id) === Number(invoice.billing_monitoring_id));
  const paidAmount = getArPaymentTotal(invoice.id);

  activeArEditInvoiceId = invoice.id;
  document.getElementById('arInvoiceEditForm').reset();
  document.getElementById('arEditInvoiceNumber').value = invoice.billing_number || '';
  document.getElementById('arEditInvoiceDate').value = invoice.invoice_date || getJakartaDate();
  document.getElementById('arEditInvoiceDate').max = getJakartaDate();
  document.getElementById('arEditInvoiceAmount').value = formatNominalValue(invoice.invoice_amount);
  document.getElementById('arInvoiceEditDescription').textContent =
    `${plan?.customer || 'Tanpa Customer'} — Unit ${Number(invoice.unit_number)}${paidAmount > 0 ? ` (sudah dibayar ${formatCurrency(paidAmount)})` : ''}.`;
  document.getElementById('arInvoiceEditFeedback').hidden = true;
  document.getElementById('arInvoiceEditSaveButton').disabled = false;
  document.getElementById('arInvoiceEditDialog').showModal();
  document.getElementById('arEditInvoiceNumber').focus();
}

function closeArEditDialog() {
  document.getElementById('arInvoiceEditDialog').close();
  activeArEditInvoiceId = null;
}

async function saveArInvoiceEdit() {
  const form = document.getElementById('arInvoiceEditForm');
  if (!form.reportValidity()) return;
  const feedback = document.getElementById('arInvoiceEditFeedback');
  const invoice = allArInvoices.find((item) => Number(item.id) === Number(activeArEditInvoiceId));
  if (!invoice) {
    feedback.textContent = 'Invoice AR tidak ditemukan. Tutup dialog lalu muat ulang data.';
    feedback.hidden = false;
    return;
  }

  const billingNumber = document.getElementById('arEditInvoiceNumber').value.trim();
  const invoiceDate = document.getElementById('arEditInvoiceDate').value;
  const invoiceAmount = parseNominalInput(document.getElementById('arEditInvoiceAmount').value);
  if (!billingNumber || !invoiceDate || invoiceDate > getJakartaDate() || !Number.isFinite(invoiceAmount) ||
    invoiceAmount <= 0 || Math.round(invoiceAmount * 100) / 100 !== invoiceAmount) {
    feedback.textContent = 'Nomor billing, tanggal terbit (tidak boleh di masa depan), dan nominal harus valid (maksimal dua angka desimal).';
    feedback.hidden = false;
    return;
  }

  const normalizedBillingNumber = billingNumber.toLocaleLowerCase();
  if (allArInvoices.some((item) =>
    Number(item.id) !== Number(invoice.id) &&
    String(item.billing_number || '').trim().toLocaleLowerCase() === normalizedBillingNumber
  )) {
    feedback.textContent = `Nomor billing "${billingNumber}" sudah digunakan pada Monitoring AR. Gunakan nomor billing yang berbeda.`;
    feedback.hidden = false;
    return;
  }
  if (allBillingRows.some((row) => String(row.billing_number || '').trim().toLocaleLowerCase() === normalizedBillingNumber)) {
    feedback.textContent = `Nomor billing "${billingNumber}" sudah tercatat pada data Plan Billing lama. Gunakan nomor billing yang berbeda.`;
    feedback.hidden = false;
    return;
  }

  const paidAmount = getArPaymentTotal(invoice.id);
  if (invoiceAmount < paidAmount) {
    feedback.textContent = `Nominal invoice tidak boleh kurang dari total pembayaran yang sudah tercatat (${formatCurrency(paidAmount)}).`;
    feedback.hidden = false;
    return;
  }

  const earliestPaymentDate = allArPayments
    .filter((payment) => Number(payment.invoice_id) === Number(invoice.id))
    .map((payment) => payment.payment_date)
    .sort()[0];
  if (earliestPaymentDate && invoiceDate > earliestPaymentDate) {
    feedback.textContent = `Tanggal terbit tidak boleh setelah tanggal pembayaran pertama (${formatArDate(earliestPaymentDate)}).`;
    feedback.hidden = false;
    return;
  }

  const saveButton = document.getElementById('arInvoiceEditSaveButton');
  saveButton.disabled = true;
  saveButton.textContent = 'Menyimpan...';
  let result;
  try {
    result = await supabaseClient.rpc('update_ar_invoice', {
      p_invoice_id: invoice.id,
      p_billing_number: billingNumber,
      p_invoice_date: invoiceDate,
      p_invoice_amount: invoiceAmount
    });
  } catch (error) {
    saveButton.disabled = false;
    saveButton.textContent = 'Simpan Perubahan';
    feedback.textContent = `Koneksi gagal saat mengubah invoice: ${error.message}`;
    feedback.hidden = false;
    return;
  }
  saveButton.disabled = false;
  saveButton.textContent = 'Simpan Perubahan';

  if (result.error) {
    const isDuplicateBilling =
      result.error.code === '23505' ||
      String(result.error.message || '').includes('ar_invoices_billing_number_ci_key');
    if (isMissingRpcError(result.error, 'update_ar_invoice')) {
      feedback.textContent = 'Fitur ubah invoice membutuhkan pembaruan database. Jalankan ulang file "monitoring AR.sql" di Supabase SQL Editor lalu coba kembali.';
    } else if (isDuplicateBilling) {
      feedback.textContent = `Nomor billing "${billingNumber}" sudah digunakan pada Monitoring AR. Gunakan nomor billing yang berbeda.`;
    } else {
      feedback.textContent = `Gagal mengubah invoice: ${result.error.message}`;
    }
    feedback.hidden = false;
    return;
  }

  closeArEditDialog();
  await loadArData();
  renderSelectedBillingMonth();
  renderArMonitoring();
  showArInvoiceFeedback(`Invoice ${billingNumber} berhasil diperbarui.`, 'success');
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
    'planMutasi'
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
  const unitPrice = parseNominalInput(document.getElementById('planUnitPrice').value);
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
  document.getElementById('planUnitPrice').value = formatNominalValue(row.unit_price_ex_ppn ?? row.unit_price_inc_ppn ?? '');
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
  const unitPrice = parseNominalInput(document.getElementById('planUnitPrice').value);
  if (!Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(unitPrice) || unitPrice < 0) {
    showPlanFeedback('Jumlah unit dan harga per unit harus berupa angka yang valid.', 'error');
    return;
  }
  const subtotal = quantity * unitPrice;
  const unitPriceIncPpn = Math.round(unitPrice * 1.11 * 100) / 100;
  const totalPriceIncPpn = Math.round(subtotal * 1.11 * 100) / 100;
  const existingRow = editingPlanId
    ? allBillingRows.find((row) => Number(row.id) === Number(editingPlanId))
    : null;
  const maxBilledUnitNumber = existingRow
    ? allArInvoices
      .filter((invoice) => Number(invoice.billing_monitoring_id) === Number(existingRow.id))
      .reduce((maximum, invoice) => Math.max(maximum, Number(invoice.unit_number) || 0), 0)
    : 0;
  if (quantity < maxBilledUnitNumber) {
    showPlanFeedback(`Jumlah unit tidak boleh kurang dari unit yang sudah ditagih (${maxBilledUnitNumber}).`, 'error');
    return;
  }
  const contractNumber = document.getElementById('planContract').value.trim();
  const sasNumber = document.getElementById('planSas').value.trim();
  const customerCode = document.getElementById('planCustomerCode').value.trim();
  const paymentType = document.getElementById('planPaymentType').value;
  const top = document.getElementById('planTop').value.trim();
  const financingCompany = document.getElementById('planFinancingCompany').value;
  const alokasiStatus = document.getElementById('planAlokasi').value;
  const mutasiStatus = document.getElementById('planMutasi').value;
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
    billing_month: existingRow
      ? existingRow.billing_month || `${getRowBillingMonth(existingRow)}-01`
      : `${selectedBillingMonth}-01`,
    alokasi_status: alokasiStatus || null,
    mutasi_status: mutasiStatus || null,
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

  const relatedInvoices = allArInvoices.filter((invoice) =>
    Number(invoice.billing_monitoring_id) === Number(row.id)
  );
  const invoiceCount = relatedInvoices.length;
  const relatedInvoiceIds = new Set(relatedInvoices.map((invoice) => Number(invoice.id)));
  const paymentCount = allArPayments.filter((payment) =>
    relatedInvoiceIds.has(Number(payment.invoice_id))
  ).length;
  const arWarning = invoiceCount > 0
    ? ` Sebanyak ${invoiceCount} invoice di Monitoring AR${paymentCount > 0 ? ` dan ${paymentCount} riwayat pembayaran terkait` : ''} juga akan ikut dihapus permanen.`
    : '';

  const confirmed = window.confirm(
    `Hapus pesanan ${row.customer || getRecordLabel(row)} karena dibatalkan/tidak jadi deal? Data dan dokumen terkait akan dihapus permanen.${arWarning}`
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
    const detail = result.error.details ? `\nDetail: ${result.error.details}` : '';
    const isArInvoiceConstraint =
      result.error.code === '23503' ||
      String(result.error.message || '').includes('ar_invoices_billing_monitoring_id_fkey');
    if (isArInvoiceConstraint) {
      alert(
        `Gagal menghapus data ${row.customer || getRecordLabel(row)} karena aturan database Monitoring AR belum diperbarui (masih memblokir hapus). Jalankan SQL pembaruan "monitoring AR.sql" di Supabase SQL Editor lalu coba kembali.\n\nError: ${result.error.message}${detail}`
      );
      await loadBillingData();
      return false;
    }
    alert(`Gagal menghapus data: ${result.error.message}${detail}`);
    return false;
  }
  if (!result.data?.length) {
    alert('Data tidak terhapus. Data mungkin sudah berubah atau akun tidak memiliki izin hapus.');
    await loadBillingData();
    return false;
  }

  if (Number(editingPlanId) === Number(row.id)) {
    resetPlanBillingForm();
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
    'Alokasi', 'Mutasi', 'Nomor Billing Lama (belum dimigrasi)', 'Jumlah Unit',
    'Harga per Unit (Ex. PPN)', 'PPN 11%', 'Harga per Unit (Inc. PPN)',
    'Total Plan (Inc. PPN)', 'Actual Amount Lama (belum dimigrasi)',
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
const arPaymentDialog = document.getElementById('arPaymentDialog');
arPaymentDialog.addEventListener('click', (event) => {
  if (event.target === arPaymentDialog) closeArPaymentDialog();
});
const arInvoiceEditDialog = document.getElementById('arInvoiceEditDialog');
arInvoiceEditDialog.addEventListener('click', (event) => {
  if (event.target === arInvoiceEditDialog) closeArEditDialog();
});
document.getElementById('dashboardBillingMonth').value = selectedBillingMonth;
document.getElementById('dashboardBillingRegion').value = selectedBillingRegion;
document.getElementById('planBillingMonth').value = selectedBillingMonth;
document.getElementById('planBillingMonthLabel').textContent = formatBillingMonth(selectedBillingMonth);
document.getElementById('arInvoiceDate').value = getJakartaDate();
document.getElementById('arInvoiceDate').max = getJakartaDate();
['planUnitPrice', 'arInvoiceAmount', 'arPaymentAmount', 'arEditInvoiceAmount'].forEach((id) => {
  attachNominalInputFormatter(document.getElementById(id));
});
document.getElementById('planBillingForm').addEventListener('input', () => {
  planFormHasUnsavedChanges = true;
});
document.getElementById('planBillingForm').addEventListener('change', () => {
  planFormHasUnsavedChanges = true;
});
function refreshArAgingIfDateChanged() {
  const today = getJakartaDate();
  if (today === currentJakartaDate) return;

  currentJakartaDate = today;
  const arInvoiceDateInput = document.getElementById('arInvoiceDate');
  if (arInvoiceDateInput) {
    arInvoiceDateInput.max = today;
    if (!arInvoiceDateInput.value) arInvoiceDateInput.value = today;
  }
  const arEditDateInput = document.getElementById('arEditInvoiceDate');
  if (arEditDateInput) {
    arEditDateInput.max = today;
  }
  renderArMonitoring({ preserveForm: true });
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    refreshCurrentBillingMonth();
    refreshArAgingIfDateChanged();
  }
});
window.setInterval(() => {
  refreshCurrentBillingMonth();
  refreshArAgingIfDateChanged();
}, 60000);
updatePlanDealFields();
updatePlanPricePreview();
loadBillingData();