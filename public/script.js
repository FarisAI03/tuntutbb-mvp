// TuntutBB frontend logic
// Handles: dynamic checklist rows with camera capture, form submission,
// records listing, and move-in vs move-out comparison.

const DEFAULT_ITEMS = ['Wall', 'Ceiling', 'Door & Lock', 'Kitchen Cabinet'];

// Maps a condition value to its 3-level colour tag class (good/fair/poor)
function conditionTagClass(condition) {
  if (condition === 'Good') return 'good';
  if (condition === 'Fair') return 'fair';
  return 'poor';
}

// Real, specific photos hotlinked from Wikimedia Commons (public domain / CC-licensed),
// not randomized — same photo every time so the demo stays consistent.
// No ?width= param: some hotlink paths fail to generate thumbs on the fly, so we
// pull the original and let CSS (object-fit) handle the sizing instead.
function commonsFilePath(filename) {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}`;
}

// Actual photo of a Malaysian terrace-style rental house (Rasa, Selangor)
function houseImageUrl() {
  return commonsFilePath('Terrace houses in Rasa, Selangor.jpg');
}

// Actual photos of real furniture/fixtures matching each checklist item —
// used as a stand-in whenever the tenant/landlord hasn't attached their own photo yet
const ITEM_PHOTOS = {
  'Wall': commonsFilePath('Peeling paint 1.jpg'),
  'Ceiling': commonsFilePath('Ceiling and glass.jpg'),
  'Door & Lock': commonsFilePath('Broken door lock.JPG'),
  'Kitchen Cabinet': commonsFilePath('Base Cabinet with Interior Drawers.jpg')
};
function itemImageUrl(itemName) {
  return ITEM_PHOTOS[itemName] || commonsFilePath('Base Cabinet with Interior Drawers.jpg');
}

let photoFiles = []; // holds actual File objects in submission order
let damageRates = []; // loaded from /api/checklists/meta/damage-rates

// ---------- Checklist form page ----------
function initChecklistForm() {
  const body = document.getElementById('items-body');
  if (!body) return;

  // Gate the form behind Terms & Conditions acceptance — shown as a floating modal
  // with the checklist blurred behind it, instead of navigating to a separate page
  const container = document.querySelector('.container');
  const overlay = document.getElementById('terms-modal-overlay');
  const checkbox = document.getElementById('modal-agree-checkbox');
  const continueBtn = document.getElementById('modal-continue-btn');
  const closeBtn = document.getElementById('modal-close-btn');
  const viewBtn = document.getElementById('view-terms-btn');
  const statusEl = document.getElementById('terms-status');

  function isAgreed() {
    return sessionStorage.getItem('tuntutbb_agreed_terms') === 'true';
  }

  function updateStatus() {
    statusEl.textContent = isAgreed() ? '✓ Terms accepted' : 'Not yet accepted — required before you can submit';
    statusEl.style.color = isAgreed() ? '#0F6E56' : '#A32D2D';
    document.getElementById('agreed-terms-field').value = isAgreed() ? 'true' : 'false';
  }

  // mode 'gate' = must accept before using the form (no close button, checklist blurred)
  // mode 'review' = reopened voluntarily to re-read the terms (close button shown)
  function openTermsModal(mode) {
    overlay.style.display = 'flex';
    container.classList.add('blurred-behind-modal');
    closeBtn.style.display = mode === 'review' ? 'block' : 'none';
    checkbox.checked = isAgreed();
    continueBtn.disabled = !checkbox.checked;
    loadRatesTable();
  }

  function closeTermsModal() {
    overlay.style.display = 'none';
    container.classList.remove('blurred-behind-modal');
  }

  if (!isAgreed()) {
    openTermsModal('gate');
  }
  updateStatus();

  checkbox.addEventListener('change', () => { continueBtn.disabled = !checkbox.checked; });
  continueBtn.addEventListener('click', () => {
    if (!checkbox.checked) return;
    sessionStorage.setItem('tuntutbb_agreed_terms', 'true');
    updateStatus();
    closeTermsModal();
  });
  closeBtn.addEventListener('click', closeTermsModal);
  viewBtn.addEventListener('click', () => openTermsModal(isAgreed() ? 'review' : 'gate'));

  DEFAULT_ITEMS.forEach((name, i) => addItemRow(name, i));
  loadDamageRates();

  const typeSelect = document.getElementById('type-select');
  typeSelect.addEventListener('change', async () => {
    const wrap = document.getElementById('linked-record-wrap');
    const hint = document.getElementById('condition-report-hint');
    wrap.style.display = 'none';
    hint.style.display = 'none';
    if (typeSelect.value === 'move-out') {
      wrap.style.display = 'block';
      await populateMoveInOptions();
    } else if (typeSelect.value === 'condition-report') {
      hint.style.display = 'block';
    }
  });

  document.getElementById('checklist-form').addEventListener('submit', submitChecklist);
}

async function loadDamageRates() {
  try {
    const res = await fetch('/api/checklists/meta/damage-rates');
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    const data = await res.json();
    damageRates = data.rates || [];
  } catch (err) {
    console.error('Failed to load damage rates', err);
  }
}

// Recalculates the estimated deduction preview whenever a condition radio changes
function updateDeductionPreview() {
  const preview = document.getElementById('deduction-preview');
  const breakdownEl = document.getElementById('deduction-breakdown');
  const totalEl = document.getElementById('deduction-total');
  if (!preview) return;

  let total = 0;
  const rows = [];
  DEFAULT_ITEMS.forEach((name, index) => {
    const checked = document.querySelector(`input[name=cond-${index}]:checked`);
    if (!checked || checked.value === 'Good') return;
    const rate = damageRates.find(r => r.item === name);
    if (!rate) return;
    const cost = checked.value === 'Fair' ? rate.fairCost : rate.poorCost;
    total += cost;
    rows.push(`<div>${name} (${checked.value}) — MYR ${cost}</div>`);
  });

  if (rows.length === 0) {
    preview.style.display = 'none';
    return;
  }
  preview.style.display = 'block';
  breakdownEl.innerHTML = rows.join('');
  totalEl.textContent = total;
}

function addItemRow(name, index) {
  const body = document.getElementById('items-body');
  const row = document.createElement('tr');
  row.dataset.index = index;
  row.innerHTML = `
    <td>${name}</td>
    <td>
      <div class="condition-radios">
        <label class="cond-good"><input type="radio" name="cond-${index}" value="Good" checked onchange="updateDeductionPreview()"> Good</label>
        <label class="cond-fair"><input type="radio" name="cond-${index}" value="Fair" onchange="updateDeductionPreview()"> Fair</label>
        <label class="cond-poor"><input type="radio" name="cond-${index}" value="Poor" onchange="updateDeductionPreview()"> Poor</label>
      </div>
    </td>
    <td><input type="text" class="remark-input" placeholder="Remarks"></td>
    <td>
      <label class="photo-btn">
        <i class="ti ti-camera"></i> Add photo
        <input type="file" accept="image/*" capture="environment" onchange="handlePhotoSelect(event, ${index})">
      </label>
      <div class="photo-preview-wrap"></div>
    </td>
  `;
  body.appendChild(row);
}

function handlePhotoSelect(event, index) {
  const file = event.target.files[0];
  if (!file) return;
  const row = document.querySelector(`tr[data-index="${index}"]`);
  const previewWrap = row.querySelector('.photo-preview-wrap');

  // Store file with its item index so the backend can match photo to item
  const fileIndex = photoFiles.length;
  photoFiles.push({ file, itemIndex: index, fileIndex });

  const url = URL.createObjectURL(file);
  previewWrap.innerHTML = `<img src="${url}" class="photo-preview" alt="Preview">`;
}

async function populateMoveInOptions() {
  const select = document.getElementById('linked-record-select');
  select.innerHTML = '<option value="">Select the move-in record for this unit</option>';
  try {
    const res = await fetch('/api/checklists?propertyAddress=' + encodeURIComponent(document.querySelector('[name=propertyAddress]').value));
    const records = await res.json();
    records.filter(r => r.type === 'move-in').forEach(r => {
      const opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = `${r.unit} — ${r.tenantName} — ${new Date(r.createdAt).toLocaleDateString()}`;
      select.appendChild(opt);
    });
  } catch (err) {
    console.error('Failed to load move-in records', err);
  }
}

async function submitChecklist(e) {
  e.preventDefault();
  const form = e.target;
  const formData = new FormData();

  const fields = ['propertyAddress', 'unit', 'type', 'landlordName', 'landlordPhone',
    'landlordEmail', 'tenantName', 'tenantPhone', 'tenantEmail', 'overallCondition',
    'existingIssues', 'notes', 'linkedRecordId', 'agreedTerms'];
  fields.forEach(f => {
    const el = form.querySelector(`[name=${f}]`);
    if (el) formData.append(f, el.value);
  });

  // Build items array with photoIndex pointing into the uploaded files order
  const items = DEFAULT_ITEMS.map((name, index) => {
    const row = document.querySelector(`tr[data-index="${index}"]`);
    const condition = row.querySelector(`input[name=cond-${index}]:checked`).value;
    const remark = row.querySelector('.remark-input').value;
    const photoEntry = photoFiles.find(p => p.itemIndex === index);
    return {
      name,
      condition,
      remark,
      photoIndex: photoEntry ? photoEntry.fileIndex : null
    };
  });
  formData.append('items', JSON.stringify(items));

  // Append photo files in fileIndex order
  photoFiles.sort((a, b) => a.fileIndex - b.fileIndex).forEach(p => {
    formData.append('photos', p.file);
  });

  const msgArea = document.getElementById('msg-area');
  try {
    const res = await fetch('/api/checklists', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.success) {
      const r = data.record;
      let extra = `Estimated deduction: MYR ${r.estimatedDeduction}.`;
      if (r.type === 'condition-report') {
        extra += r.needsMaintenance ? ' Maintenance recommended before next tenant.' : ' No maintenance flagged.';
      }
      msgArea.innerHTML = `<div class="msg success">Checklist submitted and logged. Record ID: ${r.id}<br>${extra}</div>`;
      form.reset();
      photoFiles = [];
      document.querySelectorAll('.photo-preview-wrap').forEach(el => el.innerHTML = '');
      document.getElementById('agreed-terms-field').value = sessionStorage.getItem('tuntutbb_agreed_terms') === 'true' ? 'true' : 'false';
      updateDeductionPreview();
    } else {
      msgArea.innerHTML = `<div class="msg error">${data.error || 'Submission failed'}</div>`;
    }
  } catch (err) {
    msgArea.innerHTML = `<div class="msg error">Network error: ${err.message}</div>`;
  }
  window.scrollTo(0, 0);
}

// ---------- Records list page ----------
async function loadRecordsList() {
  const listEl = document.getElementById('records-list');
  try {
    const res = await fetch('/api/checklists');
    const records = await res.json();
    if (records.length === 0) {
      listEl.innerHTML = '<p style="color:#666;font-size:14px;">No checklists submitted yet.</p>';
      return;
    }
    listEl.innerHTML = records.map(r => `
      <div class="record-row">
        <div>
          <span class="tag ${r.type === 'condition-report' ? 'move-out' : r.type}">${r.type.replace('-', ' ')}</span>
          <strong style="margin-left:8px;">${r.unit || 'Unit'}</strong>
          ${r.needsMaintenance ? '<span class="tag move-out" style="margin-left:4px;">Maintenance needed</span>' : ''}
          <div style="font-size:12px;color:#666;">${r.propertyAddress} · ${r.tenantName || 'Landlord check'} · ${new Date(r.createdAt).toLocaleString()}</div>
          <div class="deduction-highlight ${r.estimatedDeduction ? 'has-value' : ''}">Estimated deduction: MYR ${r.estimatedDeduction || 0}</div>
        </div>
        <div class="record-actions">
          <button class="btn secondary" onclick="window.location.href='summary.html?id=${r.id}'">Summary</button>
          <button class="btn secondary" onclick="viewHistoryFor('${r.propertyAddress}', '${r.unit}')">History</button>
          ${r.type === 'move-out' && r.linkedRecordId ? `<button class="btn secondary" onclick="loadComparison('${r.id}')">Compare</button>` : '<span style="width:88px;display:inline-block;"></span>'}
        </div>
      </div>
    `).join('');
  } catch (err) {
    listEl.innerHTML = `<div class="msg error">Failed to load records: ${err.message}</div>`;
  }
}

// ---------- Record summary page (condition breakdown donut) ----------
// Three modes: no params = unit picker; propertyAddress+unit = landlord aggregate view; id = single-record breakdown
async function loadSummaryPage() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const propertyAddress = params.get('propertyAddress');
  const unit = params.get('unit');
  const body = document.getElementById('summary-body');
  const titleEl = document.getElementById('summary-title');
  if (!body) return;

  if (id) return loadRecordSummary(id, body, titleEl);
  if (propertyAddress && unit) return loadUnitSummary(propertyAddress, unit, body, titleEl);
  return loadSummaryPicker(body, titleEl);
}

// Mode 1: no params — landlord picks which house/unit to view
async function loadSummaryPicker(body, titleEl) {
  titleEl.textContent = 'Summary — pick a unit';
  body.innerHTML = '<p style="color:#666;font-size:14px;">Loading units...</p>';
  try {
    const res = await fetch('/api/checklists');
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    const records = await res.json();

    // Group by unique property+unit, keep the latest record's info for the preview line
    const unitsMap = {};
    records.forEach(r => {
      const key = `${r.propertyAddress}|||${r.unit}`;
      if (!unitsMap[key] || new Date(r.createdAt) > new Date(unitsMap[key].createdAt)) {
        unitsMap[key] = r;
      }
    });
    const units = Object.values(unitsMap);

    if (units.length === 0) {
      body.innerHTML = '<div class="card"><p style="color:#666;font-size:14px;">No checklists submitted yet.</p></div>';
      return;
    }

    body.innerHTML = `<div class="card">
      <h2><span class="badge">U</span> Choose a unit</h2>
      ${units.map(r => `
        <div class="record-row" style="cursor:pointer;" onclick="window.location.href='summary.html?propertyAddress=${encodeURIComponent(r.propertyAddress)}&unit=${encodeURIComponent(r.unit)}'">
          <div>
            <strong>${r.unit}</strong>
            <div style="font-size:12px;color:#666;">${r.propertyAddress}</div>
            <div style="font-size:12px;color:#666;">Latest: ${r.type.replace('-', ' ')} · ${new Date(r.createdAt).toLocaleDateString()}</div>
          </div>
          ${r.needsMaintenance ? '<span class="tag move-out">Maintenance needed</span>' : ''}
        </div>
      `).join('')}
    </div>`;
  } catch (err) {
    body.innerHTML = `<div class="msg error">Failed to load units: ${err.message}</div>`;
  }
}

// Mode 2: propertyAddress + unit — aggregated landlord view across every record for that unit
async function loadUnitSummary(propertyAddress, unit, body, titleEl) {
  titleEl.textContent = `${unit} — landlord summary`;
  body.innerHTML = '<p style="color:#666;font-size:14px;">Loading unit summary...</p>';
  try {
    const res = await fetch(`/api/checklists?propertyAddress=${encodeURIComponent(propertyAddress)}&unit=${encodeURIComponent(unit)}`);
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    const records = await res.json(); // already sorted newest first by the API
    if (records.length === 0) {
      body.innerHTML = '<div class="card"><p style="color:#666;font-size:14px;">No records found for this unit.</p></div>';
      return;
    }

    const latest = records[0];
    const totalDeduction = records.reduce((sum, r) => sum + (r.estimatedDeduction || 0), 0);
    const anyMaintenance = records.some(r => r.needsMaintenance);

    const total = latest.items.length;
    const good = latest.items.filter(i => i.condition === 'Good').length;
    const fair = latest.items.filter(i => i.condition === 'Fair').length;
    const poor = latest.items.filter(i => i.condition === 'Poor').length;
    const pct = n => total ? Math.round((n / total) * 100) : 0;
    const goodDeg = (good / total) * 360;
    const fairDeg = (fair / total) * 360;
    const gradient = `conic-gradient(#1E9E5A 0deg ${goodDeg}deg, #E0A429 ${goodDeg}deg ${goodDeg + fairDeg}deg, #A32D2D ${goodDeg + fairDeg}deg 360deg)`;

    body.innerHTML = `
      <p style="font-size:13px;"><a href="summary.html">&larr; Back to unit picker</a></p>
      <div class="card">
        <div class="house-photo-wrap">
          <img src="${houseImageUrl(propertyAddress)}" alt="Example photo of ${unit}, ${propertyAddress}" onerror="this.closest('.house-photo-wrap').style.display='none'">
        </div>
        <div class="house-photo-caption">Example photo for this location — replace with the unit's own photo when available</div>
        <h2><span class="badge">U</span> ${unit} — ${propertyAddress}</h2>
        <div class="summary-top">
          <div class="donut" style="background:${gradient};">
            <div class="donut-inner"><div class="num">${total}</div><div class="lbl">Latest items</div></div>
          </div>
          <div class="stat-pills">
            <div class="stat-pill"><span class="dot good"></span> Good ${good} (${pct(good)}%)</div>
            <div class="stat-pill"><span class="dot fair"></span> Fair ${fair} (${pct(fair)}%)</div>
            <div class="stat-pill"><span class="dot poor"></span> Poor ${poor} (${pct(poor)}%)</div>
          </div>
        </div>
        <p style="font-size:12px;color:#666;margin-top:8px;">Based on the most recent record: ${latest.type.replace('-', ' ')}, ${new Date(latest.createdAt).toLocaleDateString()}</p>
      </div>

      <div class="card">
        <h2><span class="badge">$</span> Deposit history</h2>
        <p style="font-size:13px;color:#666;">Total estimated deductions logged across all records for this unit</p>
        <p style="font-size:22px;font-weight:700;margin:6px 0 0;">MYR ${totalDeduction}</p>
        ${anyMaintenance ? '<div class="msg error" style="margin-top:10px;">Maintenance flagged in at least one record</div>' : ''}
      </div>

      <div class="card">
        <h2><span class="badge">R</span> All records for this unit</h2>
        ${records.map(r => `
          <div class="record-row">
            <div>
              <span class="tag ${r.type === 'condition-report' ? 'move-out' : r.type}">${r.type.replace('-', ' ')}</span>
              <div style="font-size:13px;margin-top:4px;">${new Date(r.createdAt).toLocaleString()} · MYR ${r.estimatedDeduction || 0}</div>
            </div>
            <div class="record-actions">
              <button class="btn secondary" onclick="window.location.href='summary.html?id=${r.id}'">Details</button>
            </div>
          </div>
        `).join('')}
      </div>
      <button class="btn secondary" style="width:100%;padding:12px;" onclick="viewHistoryFor('${propertyAddress}', '${unit}')">View full history timeline</button>
    `;
  } catch (err) {
    body.innerHTML = `<div class="msg error">Failed to load unit summary: ${err.message}</div>`;
  }
}

// Mode 3: single record id — full item-by-item breakdown (unchanged from before)
async function loadRecordSummary(id, body, titleEl) {
  try {
    const res = await fetch(`/api/checklists/${id}`);
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    const r = await res.json();

    titleEl.textContent = `${r.unit} — ${r.type.replace('-', ' ')} summary`;

    const total = r.items.length;
    const good = r.items.filter(i => i.condition === 'Good').length;
    const fair = r.items.filter(i => i.condition === 'Fair').length;
    const poor = r.items.filter(i => i.condition === 'Poor').length;
    const withPhoto = r.items.filter(i => i.photo).length;
    const pct = n => total ? Math.round((n / total) * 100) : 0;

    // Build a conic-gradient donut: good (green) -> fair (amber) -> poor (red)
    const goodDeg = (good / total) * 360;
    const fairDeg = (fair / total) * 360;
    const gradient = `conic-gradient(#1E9E5A 0deg ${goodDeg}deg, #E0A429 ${goodDeg}deg ${goodDeg + fairDeg}deg, #A32D2D ${goodDeg + fairDeg}deg 360deg)`;

    body.innerHTML = `
      <p style="font-size:13px;"><a href="summary.html?propertyAddress=${encodeURIComponent(r.propertyAddress)}&unit=${encodeURIComponent(r.unit)}">&larr; Back to ${r.unit} summary</a></p>
      <div class="card">
        <div class="house-photo-wrap">
          <img src="${houseImageUrl(r.propertyAddress)}" alt="Example photo of ${r.unit}, ${r.propertyAddress}" onerror="this.closest('.house-photo-wrap').style.display='none'">
        </div>
        <div class="house-photo-caption">Example photo for this location — replace with the unit's own photo when available</div>
        <h2><span class="badge">O</span> Overall condition</h2>
        <div class="summary-top">
          <div class="donut" style="background:${gradient};">
            <div class="donut-inner"><div class="num">${total}</div><div class="lbl">Total items</div></div>
          </div>
          <div class="stat-pills">
            <div class="stat-pill"><span class="dot good"></span> Good ${good} (${pct(good)}%)</div>
            <div class="stat-pill"><span class="dot fair"></span> Fair ${fair} (${pct(fair)}%)</div>
            <div class="stat-pill"><span class="dot poor"></span> Poor ${poor} (${pct(poor)}%)</div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2><span class="badge">P</span> Completion progress</h2>
        <div style="font-size:13px;color:#666;">${withPhoto} of ${total} items photographed</div>
        <div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:${pct(withPhoto)}%;"></div></div>
      </div>

      <div class="card">
        <h2><span class="badge">D</span> Deposit impact</h2>
        <div style="font-size:13px;color:#666;">Estimated deduction based on the agreed cost schedule</div>
        <p style="font-size:22px;font-weight:700;margin:6px 0 0;">MYR ${r.estimatedDeduction}</p>
        ${r.deductionBreakdown.length ? '<div style="font-size:13px;margin-top:6px;">' + r.deductionBreakdown.map(d => `${d.item} (${d.condition}) — MYR ${d.cost}`).join('<br>') + '</div>' : ''}
        ${r.needsMaintenance ? '<div class="msg error" style="margin-top:10px;">Maintenance recommended</div>' : ''}
      </div>

      <div class="card">
        <h2><span class="badge">I</span> Item-by-item detail</h2>
        ${r.items.map(i => `
          <div class="record-row">
            <div>
              <span class="tag ${conditionTagClass(i.condition)}">${i.condition}</span>
              <strong style="margin-left:8px;">${i.name}</strong>
              <div style="font-size:12px;color:#666;">${i.remark || 'No remarks'}</div>
              ${!i.photo ? '<div style="font-size:11px;color:#999;margin-top:2px;">Example photo shown — no photo attached to this item</div>' : ''}
            </div>
            <a href="${i.photo || itemImageUrl(i.name)}" target="_blank" rel="noopener">
              <img src="${i.photo || itemImageUrl(i.name)}" class="item-photo" alt="${i.name} condition photo" onerror="this.style.display='none'">
            </a>
          </div>
        `).join('')}
      </div>

      <button class="btn secondary" style="width:100%;padding:12px;" onclick="window.print()">Print / save as PDF</button>
    `;
  } catch (err) {
    body.innerHTML = `<div class="msg error">Failed to load summary: ${err.message}</div>`;
  }
}

async function loadComparison(id) {
  const section = document.getElementById('compare-section');
  section.innerHTML = '<p style="color:#666;">Loading comparison...</p>';
  try {
    const res = await fetch(`/api/checklists/${id}/compare`);
    const data = await res.json();
    if (data.error) {
      section.innerHTML = `<div class="msg error">${data.error}</div>`;
      return;
    }
    section.innerHTML = `
      <div class="card">
        <h2>Move-in vs move-out comparison</h2>
        <table class="checklist-table">
          <thead><tr><th>Item</th><th>Move-in</th><th>Move-out</th><th>Photo</th><th>Status</th></tr></thead>
          <tbody>
            ${data.comparison.map(c => `
              <tr class="${c.changed ? 'compare-changed' : 'compare-same'}">
                <td>${c.item}</td>
                <td><span class="tag ${conditionTagClass(c.moveInCondition)}">${c.moveInCondition}</span></td>
                <td><span class="tag ${conditionTagClass(c.moveOutCondition)}">${c.moveOutCondition}</span></td>
                <td><a href="${c.moveOutPhoto || itemImageUrl(c.item)}" target="_blank" rel="noopener"><img src="${c.moveOutPhoto || itemImageUrl(c.item)}" class="item-photo" style="width:40px;height:40px;" alt="${c.item} photo" onerror="this.style.display='none'"></a></td>
                <td>${c.changed ? 'Changed' : 'No change'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    section.innerHTML = `<div class="msg error">Failed to load comparison: ${err.message}</div>`;
  }
}

// ---------- Terms & Conditions page ----------
async function loadRatesTable() {
  const tbody = document.querySelector('#rates-table tbody');
  if (!tbody) return;
  try {
    const res = await fetch('/api/checklists/meta/damage-rates');
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Server responded ${res.status}: ${text.slice(0, 100)}`);
    }
    const data = await res.json();
    tbody.innerHTML = data.rates.map(r => `
      <tr><td>${r.item}</td><td>MYR ${r.fairCost}</td><td>MYR ${r.poorCost}</td></tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="3" style="color:#A32D2D;">Failed to load rates: ${err.message}. This usually means the site is deployed as a static-only host with no backend running — check that your hosting platform is running "npm start" as a live server, not just serving the public/ files.</td></tr>`;
  }
}

// ---------- History timeline page ----------
function viewHistoryFor(propertyAddress, unit) {
  window.location.href = `history.html?propertyAddress=${encodeURIComponent(propertyAddress)}&unit=${encodeURIComponent(unit)}`;
}

let historyEventsCache = [];
let historyFilter = 'all';

async function loadHistoryPage() {
  const params = new URLSearchParams(window.location.search);
  const propertyAddress = params.get('propertyAddress');
  const unit = params.get('unit');
  const titleEl = document.getElementById('history-title');
  const listEl = document.getElementById('history-list');
  if (!listEl) return;

  if (!propertyAddress || !unit) {
    listEl.innerHTML = '<p style="color:#666;font-size:14px;">Pick a unit from the Records page to view its history, or provide a property address and unit.</p>';
    return;
  }

  titleEl.textContent = `History for ${unit} — ${propertyAddress}`;
  try {
    const res = await fetch(`/api/checklists/meta/history?propertyAddress=${encodeURIComponent(propertyAddress)}&unit=${encodeURIComponent(unit)}`);
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    historyEventsCache = await res.json();
    renderHistoryFilterTabs();
    renderHistoryEvents();
  } catch (err) {
    listEl.innerHTML = `<div class="msg error">Failed to load history: ${err.message}</div>`;
  }
}

function renderHistoryFilterTabs() {
  const tabsEl = document.getElementById('history-tabs');
  if (!tabsEl) return;
  const tabs = [
    { key: 'all', label: 'All' },
    { key: 'move-in', label: 'Move-In' },
    { key: 'move-out', label: 'Move-Out' },
    { key: 'condition-report', label: 'Condition report' }
  ];
  tabsEl.innerHTML = tabs.map(t => `
    <div class="filter-tab ${historyFilter === t.key ? 'active' : ''}" onclick="setHistoryFilter('${t.key}')">${t.label}</div>
  `).join('');
}

function setHistoryFilter(key) {
  historyFilter = key;
  renderHistoryFilterTabs();
  renderHistoryEvents();
}

function renderHistoryEvents() {
  const listEl = document.getElementById('history-list');
  let events = historyEventsCache;
  if (historyFilter !== 'all') {
    // "issue" entries belong to whichever record type they came from — keep them alongside a matching filter by checking recordId's parent type via summary text fallback isn't ideal,
    // so for simplicity, group filtering applies to top-level submission types; issues always show under "All".
    events = events.filter(e => e.type === historyFilter);
  }

  if (events.length === 0) {
    listEl.innerHTML = '<p style="color:#666;font-size:14px;">No history yet for this filter.</p>';
    return;
  }

  // Group consecutive events by their submission type for section labels (matches the mockup's grouped list)
  const groups = {};
  events.forEach(e => {
    const groupKey = e.type === 'issue' ? 'Flagged issues' : e.type.replace('-', ' ');
    if (!groups[groupKey]) groups[groupKey] = [];
    groups[groupKey].push(e);
  });

  listEl.innerHTML = Object.entries(groups).map(([label, evts]) => `
    <div class="history-group-label">${label}</div>
    ${evts.map(e => `
      <div class="record-row">
        <div>
          <div style="font-size:13px;">${e.summary}</div>
          <div style="font-size:11px;color:#999;">${new Date(e.date).toLocaleString()}</div>
        </div>
        ${e.photo ? `<img src="${e.photo}" class="photo-preview" style="width:44px;height:44px;">` : ''}
      </div>
    `).join('')}
  `).join('');
}

document.addEventListener('DOMContentLoaded', initChecklistForm);
