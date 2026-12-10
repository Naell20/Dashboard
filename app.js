// Kredensial Supabase
const SUPABASE_URL = 'https://lwwtypywbveqszwbbrxh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_1PFE4O0EfJTgHPqbPjjTdA_f4pFRMc1';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let allBillingRows = [];
let editingPlanId = null;

const BILLING_DOCUMENTS = [
  { key: 'utj_url', label: 'UTJ' },
  { key: 'dp_url', label: 'DP' },
  { key: 'pelunasan_po_url', label: 'PELUNASAN/PO' },
  { key: 'rs_url', label: 'RS' },
  { key: 'inject_support_url', label: 'INJECT SUPPORT' },
  { key: 'sign_pjb_bast_url', label: 'SIGN PJB BAST' },
  { key: 'bast_url', label: 'BAST' },
  { key: 'cetak_invoice_url', label: 'CETAK INVOICE' },
  { key: 'penagihan_leasing_bank_url', label: 'PENAGIHAN LEASING/BANK' },
  { key: 'ar_clear_url', label: 'AR CLEAR' },
  { key: 'penyerahan_invoice_url', label: 'PENYERAHAN INVOICE' }
];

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
      `<tr><td colspan="8" class="loading-cell">Gagal memuat data: ${escapeHtml(error.message)}</td></tr>`;
    document.getElementById('planBillingTableBody').innerHTML =
      `<tr><td colspan="8" class="loading-cell">Gagal memuat data: ${escapeHtml(error.message)}</td></tr>`;
    return;
  }

  allBillingRows = data || [];
  const planRows = getPlanRows();
  updateSummaryCards(planRows);
  populateUploadDropdown(planRows);
  applyFilters();
  renderMatrixTable(planRows.filter(isDealRecord));
  renderPlanBillingTable(planRows);
  loadDealDetails();
}

function getPlanRows() {
  return allBillingRows.filter((row) =>
    row.deal_status === 'PENDING' || row.deal_status === 'DEAL' || hasDealEvidence(row)
  );
}

function isDealRecord(row) {
  return row.deal_status === 'DEAL' || (!row.deal_status && hasDealEvidence(row));
}

function hasDealEvidence(row) {
  return Boolean(
    String(row.contract_no || '').trim() ||
    BILLING_DOCUMENTS.some((document) => row[document.key])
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

// 3. Hitung Kategori Kelengkapan Dokumen Billing
function getRowCategory(row) {
  const count = BILLING_DOCUMENTS.filter((document) => row[document.key]).length;
  if (count === BILLING_DOCUMENTS.length) return 'complete';
  if (count > 0) return 'progress';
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

  const filtered = getPlanRows().filter((row) => {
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
    tbody.innerHTML = `<tr><td colspan="8" class="loading-cell">Belum ada Plan Billing yang sesuai. Tambahkan data melalui menu Plan Billing.</td></tr>`;
    return;
  }

  rows.forEach((row) => {
    const isDeal = isDealRecord(row);
    const cat = getRowCategory(row);
    const docs = BILLING_DOCUMENTS;
    const uploadedCount = docs.filter((doc) => row[doc.key]).length;
    const categoryLabel = cat === 'complete' ? 'Lengkap' : cat === 'progress' ? 'Dalam Proses' : 'Belum Lengkap';
    const categoryClass = cat === 'complete' ? 'pill-complete' : cat === 'progress' ? 'pill-progress' : 'pill-incomplete';
    const isFinancing = row.payment_type === 'FINANCING';
    const rowId = Number(row.id);
    const documentItems = isDeal ? docs.map((doc) => {
      const uploaded = Boolean(row[doc.key]);
      return `
        <div class="plan-document-item">
          <span>${escapeHtml(doc.label)}</span>
          <span class="status-pill ${uploaded ? 'pill-complete' : 'pill-incomplete'}">${uploaded ? 'Sudah diunggah' : 'Belum diunggah'}</span>
          ${uploaded
            ? `<button class="btn-detail" onclick="openProjectDetail(${rowId}, '${doc.key}')">Lihat</button>`
            : `<button class="btn-detail" onclick="goToUploadForRow(${rowId}, '${doc.key}')">Upload</button>`}
        </div>`;
    }).join('') : '';
    const adminStatusItems = isDeal ? `
        <div class="plan-document-item">
          <span>ALOKASI</span>
          <span class="status-pill ${row.alokasi_status === 'Sudah' ? 'pill-complete' : row.alokasi_status ? 'pill-progress' : 'pill-incomplete'}">${escapeHtml(row.alokasi_status || 'Belum diisi')}</span>
        </div>
        <div class="plan-document-item">
          <span>MUTASI</span>
          <span class="status-pill ${row.mutasi_status === 'Tidak Perlu' ? 'pill-complete' : row.mutasi_status === 'Perlu' ? 'pill-progress' : 'pill-incomplete'}">${escapeHtml(row.mutasi_status || 'Belum diisi')}</span>
        </div>
        <div class="plan-document-item">
          <span>Nomor Billing</span>
          <span class="status-pill ${row.billing_number ? 'pill-complete' : 'pill-incomplete'}">${escapeHtml(row.billing_number || 'Belum diisi')}</span>
        </div>` : '';
    const statusCell = isDeal
      ? `<button type="button" class="document-status-toggle" data-document-toggle="${rowId}"
          aria-expanded="false" aria-controls="document-status-${rowId}" onclick="toggleDocumentStatus(${rowId})">
          <span class="status-pill ${categoryClass}">${categoryLabel} (${uploadedCount}/${docs.length})</span>
          <span class="document-status-caret" aria-hidden="true">▾</span>
        </button>`
      : `<div class="deal-actions">
          <span class="status-pill pill-pending">Menunggu Deal</span>
          <button type="button" class="btn-deal" onclick="markDealAndGoToUpload(${rowId})">Deal</button>
          <button type="button" class="btn-danger" onclick="deleteNoDeal(${rowId})">Tidak Jadi Deal</button>
        </div>`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(row.contract_no || (isDeal ? 'Contract belum diisi' : 'Belum deal'))}</strong><small class="table-subtext">SAS: ${escapeHtml(row.sas_no || (isDeal ? 'Belum tersedia' : 'Diisi setelah deal'))}</small></td>
      <td>${escapeHtml(row.customer)}<small class="table-subtext">Code: ${escapeHtml(row.customer_code || (isDeal ? 'Belum diisi' : 'Diisi setelah deal'))}</small></td>
      <td>${escapeHtml(row.model)}<small class="table-subtext">${escapeHtml(row.material_number)}</small></td>
      <td>${isDeal ? `${isFinancing ? 'Credit' : 'Cash (CBD)'}<small class="table-subtext">TOP: ${escapeHtml(row.term_of_payment || 'CBD')}</small><small class="table-subtext">${escapeHtml(row.financing_company || 'Tanpa financing company')}</small>` : 'Diisi setelah deal'}</td>
      <td>${escapeHtml(row.term_of_delivery)}</td>
      <td>${escapeHtml(row.order_region || '-')}</td>
      <td>${formatCurrency(row.total_price_inc_ppn)}<small class="table-subtext">${Number(row.unit_quantity) || 0} unit × ${formatCurrency(row.unit_price_inc_ppn)} (Inc. PPN/unit)</small></td>
      <td>${statusCell}</td>
    `;
    tbody.appendChild(tr);

    if (isDeal) {
      const documentsRow = document.createElement('tr');
      documentsRow.id = `document-status-${rowId}`;
      documentsRow.className = 'document-expansion-row';
      documentsRow.hidden = true;
      documentsRow.innerHTML = `<td colspan="8"><div class="document-status-list">${adminStatusItems}${documentItems}</div></td>`;
      tbody.appendChild(documentsRow);
    }
  });
}

function toggleDocumentStatus(rowId) {
  const documentsRow = document.getElementById(`document-status-${rowId}`);
  const toggle = document.querySelector(`[data-document-toggle="${rowId}"]`);
  if (!documentsRow || !toggle) return;

  documentsRow.hidden = !documentsRow.hidden;
  toggle.setAttribute('aria-expanded', String(!documentsRow.hidden));
}

function renderPlanBillingTable(rows) {
  const tbody = document.getElementById('planBillingTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="loading-cell">Belum ada data Plan Billing. Isi formulir di atas untuk menambahkan data.</td></tr>';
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
    const missingDocuments = BILLING_DOCUMENTS.filter((document) => !row[document.key]);
    const uploadedCount = BILLING_DOCUMENTS.length - missingDocuments.length;
    const documentTags = BILLING_DOCUMENTS.map((document) => `
      <span class="mini-tag ${row[document.key] ? 'mini-ok' : 'mini-miss'}">${escapeHtml(document.label)}</span>
    `).join('');
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(getRecordLabel(row))}</strong></td>
      <td>${escapeHtml(row.customer || '-')}</td>
      <td>${escapeHtml(row.model || '-')}<small class="table-subtext">${escapeHtml(row.order_region || '-')}</small></td>
      <td><strong>${uploadedCount}/${BILLING_DOCUMENTS.length}</strong><div class="matrix-document-list">${documentTags}</div></td>
      <td>
        <button class="btn-detail" ${missingDocuments.length === 0 ? 'disabled' : ''} data-reminder>
          ${missingDocuments.length === 0 ? 'Lengkap' : '✉ Ingatkan PIC'}
        </button>
      </td>
    `;
    tr.querySelector('[data-reminder]').addEventListener('click', () => {
      sendReminder(getRecordLabel(row), row.customer || '-', row.pic_email || '', missingDocuments.map((document) => document.label));
    });
    tbody.appendChild(tr);
  });
}

// 8. Input dan Perubahan Data Deal
function updateUploadPaymentFields() {
  const isFinancing = document.getElementById('uploadPaymentType').value === 'FINANCING';
  const topInput = document.getElementById('uploadTop');
  const financingInput = document.getElementById('uploadFinancingCompany');

  document.getElementById('uploadTopGroup').hidden = !isFinancing;
  document.getElementById('uploadFinancingGroup').hidden = !isFinancing;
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
  document.getElementById('planQuantity').value = '1';
  document.getElementById('planSaveButton').textContent = 'Simpan Plan Billing';
  document.getElementById('planCancelEdit').hidden = true;
  editingPlanId = null;
  updatePlanPricePreview();
}

function editPlanBilling(rowId) {
  const row = allBillingRows.find((item) => Number(item.id) === Number(rowId));
  if (!row) return;

  editingPlanId = row.id;
  document.getElementById('planBillingId').value = row.id;
  document.getElementById('planCustomer').value = row.customer || '';
  document.getElementById('planModel').value = row.model || '';
  document.getElementById('planMaterialNumber').value = row.material_number || '';
  document.getElementById('planTod').value = row.term_of_delivery || '';
  document.getElementById('planRegion').value = row.order_region || '';
  document.getElementById('planQuantity').value = row.unit_quantity || 1;
  document.getElementById('planUnitPrice').value = row.unit_price_ex_ppn ?? row.unit_price_inc_ppn ?? '';
  document.getElementById('planPicDept').value = row.pic_dept === '-' ? '' : row.pic_dept || '';
  document.getElementById('planPicEmail').value = row.pic_email === '-' ? '' : row.pic_email || '';
  document.getElementById('planSaveButton').textContent = 'Simpan Perubahan';
  document.getElementById('planCancelEdit').hidden = false;
  updatePlanPricePreview();
  switchView('plan-billing');
  document.getElementById('planCustomer').focus();
}

async function savePlanBilling() {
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

  const subtotal = quantity * unitPrice;
  const unitPriceIncPpn = Math.round(unitPrice * 1.11 * 100) / 100;
  const totalPriceIncPpn = Math.round(subtotal * 1.11 * 100) / 100;
  const existingRow = editingPlanId
    ? allBillingRows.find((row) => Number(row.id) === Number(editingPlanId))
    : null;
  const planData = {
    no_po: existingRow?.no_po || `PLAN-${crypto.randomUUID()}`,
    ...Object.fromEntries(BILLING_DOCUMENTS.map((document) => [document.key, existingRow?.[document.key] || null])),
    contract_no: existingRow?.contract_no || null,
    sas_no: existingRow?.sas_no || null,
    customer: document.getElementById('planCustomer').value.trim(),
    customer_code: existingRow?.customer_code || null,
    model: document.getElementById('planModel').value.trim(),
    material_number: document.getElementById('planMaterialNumber').value.trim(),
    payment_type: existingRow?.payment_type || null,
    term_of_payment: existingRow?.term_of_payment || null,
    financing_company: existingRow?.financing_company || null,
    term_of_delivery: document.getElementById('planTod').value.trim(),
    order_region: document.getElementById('planRegion').value,
    unit_quantity: quantity,
    unit_price_ex_ppn: unitPrice,
    unit_price_inc_ppn: unitPriceIncPpn,
    total_price_inc_ppn: totalPriceIncPpn,
    alokasi_status: existingRow?.alokasi_status || null,
    mutasi_status: existingRow?.mutasi_status || null,
    billing_number: existingRow?.billing_number || null,
    deal_status: existingRow?.deal_status || (isDealRecord(existingRow || {}) ? 'DEAL' : 'PENDING'),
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

function populateUploadDropdown(rows) {
  const select = document.getElementById('uploadPoSelect');
  if (!select) return;

  const selectedId = select.value;
  select.innerHTML = '<option value="">-- Pilih pesanan customer --</option>';
  rows.forEach((row) => {
    const option = document.createElement('option');
    option.value = row.id;
    const stage = isDealRecord(row) ? 'Deal' : 'Menunggu Deal';
    const contract = row.contract_no ? ` — ${row.contract_no}` : '';
    option.textContent = `${row.customer || 'Customer'} — ${row.model || 'Unit'}${contract} (${stage})`;
    select.appendChild(option);
  });

  if (selectedId && rows.some((row) => String(row.id) === selectedId)) {
    select.value = selectedId;
  }
}

function loadDealDetails() {
  const rowId = Number(document.getElementById('uploadPoSelect').value);
  const row = allBillingRows.find((item) => Number(item.id) === rowId);
  const form = document.getElementById('dealDetailsForm');

  form.reset();
  document.getElementById('dealDetailsFeedback').style.display = 'none';
  document.getElementById('uploadContract').value = row?.contract_no || '';
  document.getElementById('uploadSas').value = row?.sas_no || '';
  document.getElementById('uploadCustomerCode').value = row?.customer_code || '';
  document.getElementById('uploadPaymentType').value = row?.payment_type || 'CBD';
  document.getElementById('uploadTop').value = row?.payment_type === 'FINANCING' ? row.term_of_payment || '' : '';
  document.getElementById('uploadFinancingCompany').value = row?.financing_company || '';
  document.getElementById('uploadAlokasi').value = row?.alokasi_status || '';
  document.getElementById('uploadMutasi').value = row?.mutasi_status || '';
  document.getElementById('uploadBillingNumber').value = row?.billing_number || '';
  updateUploadPaymentFields();
}

async function saveDealDetails() {
  const form = document.getElementById('dealDetailsForm');
  if (!form.reportValidity()) return;

  const rowId = Number(document.getElementById('uploadPoSelect').value);
  const row = allBillingRows.find((item) => Number(item.id) === rowId);
  if (!row) {
    showDealFeedback('Pilih pesanan Plan Billing terlebih dahulu.', 'error');
    return;
  }

  const requiredTextFields = ['uploadContract', 'uploadCustomerCode'];
  const paymentType = document.getElementById('uploadPaymentType').value;
  if (paymentType === 'FINANCING') {
    requiredTextFields.push('uploadTop', 'uploadFinancingCompany');
  }
  if (requiredTextFields.some((id) => !document.getElementById(id).value.trim())) {
    showDealFeedback('Lengkapi Contract, Code Customer, dan data Credit yang wajib.', 'error');
    return;
  }

  const updates = {
    contract_no: document.getElementById('uploadContract').value.trim(),
    sas_no: document.getElementById('uploadSas').value.trim() || null,
    customer_code: document.getElementById('uploadCustomerCode').value.trim(),
    payment_type: paymentType,
    term_of_payment: paymentType === 'CBD' ? 'CBD' : document.getElementById('uploadTop').value.trim(),
    financing_company: paymentType === 'CBD' ? null : document.getElementById('uploadFinancingCompany').value,
    alokasi_status: document.getElementById('uploadAlokasi').value || null,
    mutasi_status: document.getElementById('uploadMutasi').value || null,
    billing_number: document.getElementById('uploadBillingNumber').value.trim() || null,
    deal_status: 'DEAL'
  };

  showDealFeedback('Menyimpan data deal...', 'info');
  let result;
  try {
    result = await supabaseClient.from('billing_monitoring').update(updates).eq('id', row.id).select('id');
  } catch (error) {
    showDealFeedback(`Koneksi gagal saat menyimpan data deal: ${error.message}`, 'error');
    return;
  }

  if (result.error) {
    showDealFeedback(`Gagal menyimpan data deal: ${result.error.message}`, 'error');
    return;
  }
  if (!result.data?.length) {
    showDealFeedback('Data deal tidak tersimpan. Periksa izin akses dan coba kembali.', 'error');
    return;
  }

  await loadBillingData();
  showDealFeedback('Data deal berhasil disimpan. Dokumen sekarang dapat diunggah.', 'success');
}

function showDealFeedback(message, type = 'info') {
  const feedback = document.getElementById('dealDetailsFeedback');
  feedback.style.display = 'block';
  feedback.style.backgroundColor = type === 'success' ? '#DCFCE7' : type === 'error' ? '#FEE2E2' : '#FEF3C7';
  feedback.style.color = type === 'success' ? '#15803D' : type === 'error' ? '#B91C1C' : '#92400E';
  feedback.textContent = message;
}

async function markDealAndGoToUpload(rowId) {
  const row = allBillingRows.find((item) => Number(item.id) === Number(rowId));
  if (!row) return;

  let result;
  try {
    result = await supabaseClient
      .from('billing_monitoring')
      .update({ deal_status: 'DEAL' })
      .eq('id', row.id)
      .select('id');
  } catch (error) {
    alert(`Koneksi gagal saat mengubah status deal: ${error.message}`);
    return;
  }

  if (result.error) {
    alert(`Gagal mengubah status deal: ${result.error.message}`);
    return;
  }
  if (!result.data?.length) {
    alert('Status deal tidak berubah. Periksa izin akses dan coba kembali.');
    return;
  }

  await loadBillingData();
  goToUploadForRow(row.id);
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
  if (!row || isDealRecord(row)) return;

  const confirmed = window.confirm(
    `Hapus pesanan ${row.customer || getRecordLabel(row)} karena tidak jadi deal? Data dan dokumen terkait akan dihapus permanen.`
  );
  if (!confirmed) return;

  let result;
  try {
    result = await supabaseClient.from('billing_monitoring').delete().eq('id', row.id).select('id');
  } catch (error) {
    alert(`Koneksi gagal saat menghapus data: ${error.message}`);
    return;
  }
  if (result.error) {
    alert(`Gagal menghapus data: ${result.error.message}`);
    return;
  }
  if (!result.data?.length) {
    alert('Data tidak terhapus. Data mungkin sudah berubah atau akun tidak memiliki izin hapus.');
    await loadBillingData();
    return;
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
}

function goToUploadForRow(rowId, documentKey = 'utj_url') {
  switchView('upload');
  document.getElementById('uploadPoSelect').value = String(rowId);
  document.getElementById('uploadDocTypeSelect').value = documentKey;
  loadDealDetails();
}

function showFeedback(message, type = 'info') {
  const feedback = document.getElementById('uploadStatusBanner');
  if (!feedback) return;
  feedback.style.display = 'block';

  if (type === 'success') {
    feedback.style.backgroundColor = '#DCFCE7';
    feedback.style.color = '#15803D';
  } else if (type === 'error') {
    feedback.style.backgroundColor = '#FEE2E2';
    feedback.style.color = '#B91C1C';
  } else {
    feedback.style.backgroundColor = '#FEF3C7';
    feedback.style.color = '#92400E';
  }
  feedback.textContent = message;
}

// Validasi tujuan upload dokumen
function validateUploadForm() {
  const rowId = Number(document.getElementById('uploadPoSelect').value);
  if (!rowId) {
    alert('Pilih pesanan Plan Billing terlebih dahulu.');
    return null;
  }
  const row = allBillingRows.find((item) => Number(item.id) === rowId);
  if (!row) {
    showFeedback('Data yang dipilih tidak ditemukan. Muat ulang halaman dan coba lagi.', 'error');
    return null;
  }
  if (!isDealRecord(row) || !row.contract_no || !row.customer_code ||
      (row.payment_type === 'FINANCING' && (!row.term_of_payment || !row.financing_company))) {
    showFeedback('Simpan data Deal / Kontrak terlebih dahulu sebelum mengunggah dokumen.', 'error');
    return null;
  }
  return {
    id: row.id,
    noPo: row.contract_no || row.sas_no || row.no_po || row.id,
    customer: row.customer || '-'
  };
}

function triggerDedicatedUpload() {
  const formInfo = validateUploadForm();
  if (!formInfo) return;

  const fileInput = document.getElementById('hiddenFileInput');
  fileInput.value = '';
  fileInput.click();
}

// Drag & Drop File PDF
const dropzone = document.getElementById('dropzoneArea');
if (dropzone) {
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');

    const formInfo = validateUploadForm();
    if (!formInfo) return;

    const file = e.dataTransfer.files[0];
    const columnKey = document.getElementById('uploadDocTypeSelect').value;
    if (file) {
      await processUploadToSupabase(file, formInfo, columnKey);
    }
  });
}

document.getElementById('hiddenFileInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const formInfo = validateUploadForm();
  if (!formInfo) return;

  const columnKey = document.getElementById('uploadDocTypeSelect').value;
  await processUploadToSupabase(file, formInfo, columnKey);
});

// Eksekusi Upload ke Storage dan perbarui baris billing
async function processUploadToSupabase(file, formInfo, columnKey) {
  if (file.type !== 'application/pdf' || file.size > 10 * 1024 * 1024) {
    showFeedback('File harus berformat PDF dan berukuran maksimal 10 MB.', 'error');
    return;
  }
  const document = BILLING_DOCUMENTS.find((item) => item.key === columnKey);
  if (!document) {
    showFeedback('Jenis dokumen tidak valid.', 'error');
    return;
  }

  showFeedback(`Mengunggah ${file.name} untuk ${formInfo.noPo}...`, 'info');

  const cleanDocName = document.label.replace(/[^a-zA-Z0-9-_]/g, '_');
  const safeNoPo = String(formInfo.noPo).replace(/[^a-zA-Z0-9-_]/g, '_');
  const filePath = `${safeNoPo}/${formInfo.id}_${safeNoPo}_${cleanDocName}_${Date.now()}.pdf`;

  // 1. Upload PDF ke Supabase Storage
  let uploadResult;
  try {
    uploadResult = await supabaseClient.storage
      .from('billing_docs')
      .upload(filePath, file, { contentType: 'application/pdf', upsert: true });
  } catch (error) {
    showFeedback(`Koneksi gagal saat mengunggah PDF ke Storage: ${error.message}`, 'error');
    return;
  }

  if (uploadResult.error) {
    showFeedback('Gagal mengunggah PDF ke Storage: ' + uploadResult.error.message, 'error');
    return;
  }

  // 2. Ambil Public URL
  const { data: urlData } = supabaseClient.storage
    .from('billing_docs')
    .getPublicUrl(filePath);

  let updateResult;
  try {
    updateResult = await supabaseClient
      .from('billing_monitoring')
      .update({ [columnKey]: urlData.publicUrl })
      .eq('id', formInfo.id)
      .select('id');
  } catch (error) {
    showFeedback(`Koneksi gagal saat memperbarui database: ${error.message}`, 'error');
    return;
  }

  if (updateResult.error) {
    showFeedback('Gagal memperbarui database: ' + updateResult.error.message, 'error');
    return;
  }
  if (!updateResult.data?.length) {
    showFeedback('Data dokumen tidak diperbarui. Periksa izin akses dan coba kembali.', 'error');
    return;
  }

  showFeedback(`✔ Dokumen ${cleanDocName} untuk ${formInfo.noPo} berhasil diperbarui!`, 'success');
  await loadBillingData();
}

// 9. Modal Detail & Preview PDF Per Project
function openProjectDetail(rowId, initialKey = null) {
  const row = allBillingRows.find((r) => r.id === rowId);
  if (!row) return;

  document.getElementById('modalTitle').textContent = `${getRecordLabel(row)} - ${row.customer || '-'}`;
  document.getElementById('modalSubtitle').textContent = `Model: ${row.model || '-'} | PIC Dept: ${row.pic_dept || '-'}`;

  const docs = BILLING_DOCUMENTS.map((document) => ({
    ...document,
    url: row[document.key]
  }));

  const defaultKey = initialKey || (docs.find((d) => d.url)?.key || docs[0].key);
  const tabsContainer = document.getElementById('modalDocTabs');
  tabsContainer.innerHTML = '';

  docs.forEach((doc) => {
    const btn = document.createElement('button');
    btn.className = `doc-tab-btn ${doc.key === defaultKey ? 'active' : ''}`;
    btn.textContent = `${doc.url ? '✔' : '⏳'} ${doc.label}`;
    btn.dataset.docKey = doc.key;
    btn.onclick = () => selectModalDocTab(row, doc.key);
    tabsContainer.appendChild(btn);
  });

  selectModalDocTab(row, defaultKey);
  document.getElementById('detailModal').style.display = 'block';
}

function selectModalDocTab(row, columnKey) {
  const url = row[columnKey];
  const viewer = document.getElementById('pdfViewer');
  const emptyState = document.getElementById('emptyPdfState');

  document.querySelectorAll('.doc-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.docKey === columnKey);
  });

  if (url) {
    viewer.style.display = 'block';
    emptyState.style.display = 'none';
    viewer.src = url;
  } else {
    viewer.style.display = 'none';
    viewer.src = '';
    emptyState.style.display = 'flex';
    document.getElementById('modalQuickUploadBtn').onclick = () => {
      closeModal();
      goToUploadForRow(row.id);
      document.getElementById('uploadDocTypeSelect').value = columnKey;
    };
  }
}

function closeModal() {
  document.getElementById('detailModal').style.display = 'none';
  document.getElementById('pdfViewer').src = '';
}

// 10. Pengingat Email PIC & Export CSV
function sendReminder(contract, customer, email, missingDocuments) {
  if (!email) {
    alert('Email PIC belum diisi pada Plan Billing.');
    return;
  }
  const subject = encodeURIComponent(`Pengingat Kelengkapan Dokumen Penagihan - ${contract} (${customer})`);
  const body = encodeURIComponent(
    `Halo PIC,\n\nMohon bantuannya untuk segera melengkapi dokumen penagihan berikut:\n` +
    `- Contract: ${contract}\n- Customer: ${customer}\n- Dokumen Kurang: ${missingDocuments.join(', ')}\n\nTerima kasih.`
  );

  window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
}

function exportToCSV() {
  const headers = [
    'Contract', 'SAS', 'Customer', 'Code Customer', 'Model', 'Material Number',
    'Payment Type', 'TOP', 'Financing Company', 'TOD', 'Wilayah Pemesanan',
    'Alokasi', 'Mutasi', 'Nomor Billing', 'Jumlah Unit',
    'Harga per Unit (Ex. PPN)', 'PPN 11%', 'Harga per Unit (Inc. PPN)',
    'Total (Inc. PPN)', ...BILLING_DOCUMENTS.map((document) => `Status ${document.label}`),
    'Kategori/Deal'
  ];
  const csvRows = [headers.join(',')];

  getPlanRows().forEach((r) => {
    const cat = getRowCategory(r);
    const label = !isDealRecord(r)
      ? 'Menunggu Deal'
      : cat === 'complete' ? 'Sangat Lengkap' : cat === 'progress' ? 'Cukup Lengkap' : 'Belum Lengkap';
    csvRows.push([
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
      ...BILLING_DOCUMENTS.map((document) => r[document.key] ? 'Ada' : 'Kosong'),
      label
    ].map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','));
  });

  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Laporan_Monitoring_Dokumen_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
}

// Inisialisasi Awal
updateUploadPaymentFields();
updatePlanPricePreview();
loadBillingData();