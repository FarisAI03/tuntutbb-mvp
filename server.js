// TuntutBB MVP server
// Express app serving the frontend, checklist API, and photo uploads.

const express = require('express');
const path = require('path');
const cors = require('cors');
const checklistRoutes = require('./routes/checklist');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve uploaded photos
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Serve frontend
app.use(express.static(path.join(__dirname, 'public')));

// API routes
app.use('/api/checklists', checklistRoutes);

// Health check (useful for hosting platforms)
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`TuntutBB server running at http://localhost:${PORT}`);
});
