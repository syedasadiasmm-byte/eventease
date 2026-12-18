require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const db = require('./src/db');

db.init();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Bearer-token API, so any origin (e.g. VS Code Live Server on :5500) may call it.
app.use(cors());
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/events', require('./src/routes/events'));
app.use('/api/bookings', require('./src/routes/bookings'));
app.use('/api/admin', require('./src/routes/admin'));
app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));

// Frontend (index.html, style.css, script.js)
app.use(express.static(path.join(__dirname, 'public')));

// Error handler
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON in request.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const server = app.listen(PORT, () => {
  console.log('\n  EventEase is running');
  console.log(`  Open:  http://localhost:${PORT}`);
  console.log('  Admin: admin@gmail.com / admin123');
  console.log('  Organizer: organizer@gmail.com / org123\n');
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  Port ${PORT} is already in use. Close the other program or set PORT=3001 in a .env file.\n`);
  } else {
    console.error(err);
  }
  process.exit(1);
});
