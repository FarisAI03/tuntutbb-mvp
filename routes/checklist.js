// Checklist API routes
// Handles creating, listing, fetching, and comparing move-in / move-out checklists.
// Storage: data/checklists.json (flat JSON file, no external database needed).
// Photos: saved to /uploads, referenced by filename in the JSON record.

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();
const DATA_FILE = path.join(__dirname, '..', 'data', 'checklists.json');
const RATES_FILE = path.join(__dirname, '..', 'data', 'damage-rates.json');
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

// --- Damage rate schedule helpers ---
function readRates() {
  if (!fs.existsSync(RATES_FILE)) return { currency: 'MYR', note: '', rates: [] };
  return JSON.parse(fs.readFileSync(RATES_FILE, 'utf-8'));
}

// Estimate a deposit deduction total for a set of items based on the rate schedule.
// "Good" condition items cost nothing; "Fair"/"Poor" use the matching rate.
function estimateDeduction(items) {
  const { rates } = readRates();
  let total = 0;
  const breakdown = [];
  items.forEach(item => {
    const rate = rates.find(r => r.item === item.name);
    if (!rate) return;
    let cost = 0;
    if (item.condition === 'Fair') cost = rate.fairCost;
    if (item.condition === 'Poor') cost = rate.poorCost;
    if (cost > 0) {
      total += cost;
      breakdown.push({ item: item.name, condition: item.condition, cost });
    }
  });
  return { total, breakdown };
}

// --- Multer setup: accept phone-captured or uploaded photos ---
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${uuidv4()}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8MB per photo
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed'));
    }
    cb(null, true);
  }
});

// --- Helpers for reading/writing the JSON "database" ---
function readData() {
  if (!fs.existsSync(DATA_FILE)) return [];
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  return raw ? JSON.parse(raw) : [];
}

function writeData(records) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(records, null, 2));
}

// --- POST /api/checklists : submit a new move-in or move-out checklist ---
// Accepts multipart/form-data: text fields + up to 20 photos (field name "photos")
router.post('/', upload.array('photos', 20), (req, res) => {
  try {
    const body = req.body;
    const items = body.items ? JSON.parse(body.items) : [];
    const photoFiles = (req.files || []).map(f => f.filename);

    // Distribute uploaded photo filenames back onto their matching items
    // Frontend sends items[i].photoIndex to say which uploaded file belongs to which row
    const itemsWithPhotos = items.map(item => {
      if (item.photoIndex !== undefined && item.photoIndex !== null && photoFiles[item.photoIndex]) {
        return { ...item, photo: `/uploads/${photoFiles[item.photoIndex]}` };
      }
      return { ...item, photo: null };
    });

    // type: move-in, move-out, or condition-report (standalone, landlord-only vacancy check)
    const validTypes = ['move-in', 'move-out', 'condition-report'];
    const type = validTypes.includes(body.type) ? body.type : 'move-in';

    const deduction = estimateDeduction(itemsWithPhotos);
    const needsMaintenance = itemsWithPhotos.some(i => i.condition === 'Poor');

    const record = {
      id: uuidv4(),
      type,
      propertyAddress: body.propertyAddress || '',
      unit: body.unit || '',
      landlordName: body.landlordName || '',
      landlordPhone: body.landlordPhone || '',
      landlordEmail: body.landlordEmail || '',
      tenantName: body.tenantName || '',
      tenantPhone: body.tenantPhone || '',
      tenantEmail: body.tenantEmail || '',
      overallCondition: body.overallCondition || '',
      existingIssues: body.existingIssues || 'no',
      notes: body.notes || '',
      items: itemsWithPhotos,
      linkedRecordId: body.linkedRecordId || null, // links move-out to its move-in
      estimatedDeduction: deduction.total,
      deductionBreakdown: deduction.breakdown,
      needsMaintenance, // true if any item logged as "Poor" — flags unit for upkeep before next tenant
      agreedTerms: body.agreedTerms === 'true',
      createdAt: new Date().toISOString()
    };

    const records = readData();
    records.push(record);
    writeData(records);

    res.status(201).json({ success: true, record });
  } catch (err) {
    console.error(err);
    res.status(400).json({ success: false, error: err.message });
  }
});

// --- GET /api/checklists : list all records (optionally filter by property) ---
router.get('/', (req, res) => {
  const records = readData();
  const { propertyAddress, unit } = req.query;
  let result = records;
  if (propertyAddress) result = result.filter(r => r.propertyAddress === propertyAddress);
  if (unit) result = result.filter(r => r.unit === unit);
  res.json(result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
});

// --- GET /api/checklists/:id : fetch a single record ---
router.get('/:id', (req, res) => {
  const records = readData();
  const record = records.find(r => r.id === req.params.id);
  if (!record) return res.status(404).json({ error: 'Record not found' });
  res.json(record);
});

// --- GET /api/checklists/:id/compare : compare a move-out record against its linked move-in ---
router.get('/:id/compare', (req, res) => {
  const records = readData();
  const record = records.find(r => r.id === req.params.id);
  if (!record) return res.status(404).json({ error: 'Record not found' });
  if (!record.linkedRecordId) return res.status(400).json({ error: 'This record has no linked move-in checklist' });

  const moveIn = records.find(r => r.id === record.linkedRecordId);
  if (!moveIn) return res.status(404).json({ error: 'Linked move-in record not found' });

  const comparison = record.items.map(outItem => {
    const inItem = moveIn.items.find(i => i.name === outItem.name);
    return {
      item: outItem.name,
      moveInCondition: inItem ? inItem.condition : 'N/A',
      moveOutCondition: outItem.condition,
      changed: inItem ? inItem.condition !== outItem.condition : true,
      moveInPhoto: inItem ? inItem.photo : null,
      moveOutPhoto: outItem.photo
    };
  });

  res.json({ moveIn, moveOut: record, comparison });
});

// --- GET /api/checklists/meta/damage-rates : the T&C-referenced cost schedule ---
router.get('/meta/damage-rates', (req, res) => {
  res.json(readRates());
});

// --- GET /api/checklists/meta/history : chronological event timeline for a unit ---
// Flattens every checklist submission for a property+unit into a single timeline,
// so landlord and tenant can see exactly when each issue was first logged.
router.get('/meta/history', (req, res) => {
  const { propertyAddress, unit } = req.query;
  if (!propertyAddress || !unit) {
    return res.status(400).json({ error: 'propertyAddress and unit query params are required' });
  }
  const records = readData()
    .filter(r => r.propertyAddress === propertyAddress && r.unit === unit)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const events = [];
  records.forEach(r => {
    events.push({
      recordId: r.id,
      type: r.type,
      date: r.createdAt,
      summary: `${r.type.replace('-', ' ')} submitted by ${r.tenantName || 'tenant'} — overall: ${r.overallCondition || 'n/a'}`,
      estimatedDeduction: r.estimatedDeduction,
      needsMaintenance: r.needsMaintenance
    });
    // Also surface individual flagged items as their own timeline entries
    r.items.filter(i => i.condition === 'Fair' || i.condition === 'Poor').forEach(i => {
      events.push({
        recordId: r.id,
        type: 'issue',
        date: r.createdAt,
        summary: `${i.name} logged as ${i.condition}${i.remark ? ' — ' + i.remark : ''} (in ${r.type.replace('-', ' ')})`,
        photo: i.photo
      });
    });
  });

  events.sort((a, b) => new Date(a.date) - new Date(b.date));
  res.json(events);
});

module.exports = router;
