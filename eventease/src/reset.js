// Run with: npm run reset-db  (deletes all data and restores the demo data)
const db = require('./db');
db.reset();
console.log('Database reset. Demo admin/organizer accounts and sample events restored.');
