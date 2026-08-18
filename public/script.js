// TuntutBB frontend logic
// Handles: dynamic checklist rows with camera capture, form submission,
// records listing, and move-in vs move-out comparison.

const DEFAULT_ITEMS = [
  'Wall', 'Floor', 'Ceiling', 'Door & Lock', 'Window',
  'Lights', 'Fan / AC', 'Kitchen', 'Bathroom', 'Electrical Outlets'
];

let photoFiles = []; // holds actual File objects in submission order

// ---------- Checklist form page ----------
function initChecklistForm() {
  const body = document.getElementById('items-body');
  if (!body) return;

  DEFAULT_ITEMS.forEach((name, i) => addItemRow(name, i));

  const typeSelect = document.getElementById('type-select');
  typeSelect.addEventListener('change', async () => {
    const wrap = document.getElementById('linked-record-wrap');
    if (typeSelect.value === 'move-out') {
      wrap.style.display = 'block';
      await populateMoveInOptions();
    } else {
      wrap.style.display = 'none';
    }
  });

  document.getElementById('checklist-form').addEventListener('submit', submitChecklist);
}

function addItemRow(name, index) {
  const body = document.getElementById('items-body');
  const row = document.createElement('tr');
  row.dataset.index = index;
  row.innerHTML = `
    <td>${name}</td>
    <td>
      <div class="condition-radios">
        <label><input type="radio" name="cond-${index}" value="Good" checked> Good</label>
        <label><input type="radio" name="cond-${index}" value="Fair"> Fair</label>
        <label><input type="radio" name="cond-${index}" value="Poor"> Poor</label>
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
    'existingIssues', 'notes', 'linkedRecordId'];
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
      msgArea.innerHTML = `<div class="msg success">Checklist submitted and logged. Record ID: ${data.record.id}</div>`;
      form.reset();
      photoFiles = [];
      document.querySelectorAll('.photo-preview-wrap').forEach(el => el.innerHTML = '');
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
          <span class="tag ${r.type}">${r.type}</span>
          <strong style="margin-left:8px;">${r.unit || 'Unit'}</strong>
          <div style="font-size:12px;color:#666;">${r.propertyAddress} · ${r.tenantName} · ${new Date(r.createdAt).toLocaleString()}</div>
        </div>
        <div>
          ${r.type === 'move-out' && r.linkedRecordId ? `<button class="btn secondary" onclick="loadComparison('${r.id}')">Compare</button>` : ''}
        </div>
      </div>
    `).join('');
  } catch (err) {
    listEl.innerHTML = `<div class="msg error">Failed to load records: ${err.message}</div>`;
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
          <thead><tr><th>Item</th><th>Move-in</th><th>Move-out</th><th>Status</th></tr></thead>
          <tbody>
            ${data.comparison.map(c => `
              <tr class="${c.changed ? 'compare-changed' : 'compare-same'}">
                <td>${c.item}</td>
                <td>${c.moveInCondition}</td>
                <td>${c.moveOutCondition}</td>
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

document.addEventListener('DOMContentLoaded', initChecklistForm);
